"""FastAPI gateway for the enterprise customer success platform."""
from __future__ import annotations

import base64
import datetime as dt
import io
import logging
import os
from pathlib import Path
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

try:
    from prometheus_fastapi_instrumentator import Instrumentator
except Exception:  # pragma: no cover - optional dependency in some environments
    Instrumentator = None

from .ai_engine import AiEngine
from .auth import RoleChecker, create_access_token, get_current_user, get_current_user_optional, get_password_hash, verify_password
from .config import get_settings
from .database import (
    AsyncSessionLocal,
    AuditLog,
    Ticket,
    Customer,
    SupportAgent,
    KnowledgeArticle,
    Message,
    Product,
    Order,
    Subscription,
    Warranty,
    Conversation as DbSession,
    User,
    get_db,
    init_db,
)

def parse_id(val: Any) -> int | None:
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None

async def get_customer_for_user(user: User, db: AsyncSession) -> Optional[Customer]:
    if user.role != "customer":
        return None
    if user.customer_id:
        cust = await db.get(Customer, user.customer_id)
        if cust:
            return cust
    res = await db.execute(select(Customer).where(Customer.email == user.username))
    cust = res.scalar_one_or_none()
    if cust:
        user.customer_id = cust.customer_id
        await db.commit()
        return cust
    if user.username == "customer":
        res = await db.execute(select(Customer).order_by(Customer.customer_id))
        cust = res.scalars().first()
        if cust:
            user.customer_id = cust.customer_id
            await db.commit()
            return cust
    return None

from .email_service import send_escalation_notice, send_resolution_email, send_ticket_confirmation
from .langgraph_orchestrator import compiled_graph, rag_manager
from .schemas import (
    AnalyzePayload,
    AuthTokenRequest,
    AuthTokenResponse,
    Channel,
    ConversationTurn,
    HandoffAcceptRequest,
    HealthResponse,
    KnowledgeArticleIn,
    KnowledgeArticleOut,
    SessionCreate,
    TextToSpeechRequest,
    TicketPatch,
    UserProfile,
)
from .voice import synthesize_speech, transcribe_audio

settings = get_settings()
logger = logging.getLogger("nexaassist.gateway")
logging.basicConfig(level=settings.log_level)

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise AI customer success and service automation gateway",
)

cors_origins_env = os.getenv("CORS_ORIGINS", "")
allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
]
if cors_origins_env:
    for origin in cors_origins_env.split(","):
        if origin.strip():
            allowed_origins.append(origin.strip())

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if cors_origins_env == "*" else allowed_origins,
    allow_origin_regex=r"https?://.*" if os.getenv("ALLOW_ALL_ORIGINS", "true").lower() == "true" else r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True if cors_origins_env != "*" else False,
    allow_methods=["*"],
    allow_headers=["*"],
)

if Instrumentator is not None:
    Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)


@app.on_event("startup")
async def startup_event() -> None:
    await init_db()


def _iso(dt_value: dt.datetime | None) -> str:
    return dt_value.isoformat() if dt_value else dt.datetime.utcnow().isoformat()


def _customer_to_dict(customer: Customer) -> dict[str, Any]:
    return {
        "id": str(customer.id),
        "name": customer.name,
        "email": customer.email,
        "company": customer.company,
        "tier": customer.tier,
        "region": customer.region,
        "priority": customer.priority,
        "preferred_channel": customer.preferred_channel,
        "account_state": customer.account_state,
        "created_at": _iso(customer.created_at),
    }


def _article_to_dict(article: KnowledgeArticle) -> dict[str, Any]:
    return {
        "id": str(article.id),
        "title": article.title,
        "category": article.category,
        "summary": article.summary,
        "content": article.content,
        "tags": article.tags,
        "views": article.views,
        "helpful_count": article.helpful_count,
        "unhelpful_count": article.unhelpful_count,
        "created_at": _iso(article.created_at),
    }


def _message_to_dict(message: Message) -> dict[str, Any]:
    return {
        "id": str(message.id),
        "role": message.role,
        "channel": "Chat",
        "content": message.content,
        "intent": message.intent,
        "confidence": message.confidence,
        "sentiment": message.sentiment,
        "timestamp": message.created_at.strftime("%H:%M"),
    }


async def _load_customer_by_session(db: AsyncSession, session_id: int) -> tuple[DbSession | None, Customer | None]:
    result = await db.execute(select(DbSession).where(DbSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        return None, None
    customer = await db.get(Customer, session.customer_id)
    return session, customer


async def _serialize_history(db: AsyncSession, session_id: int) -> list[dict[str, str]]:
    result = await db.execute(select(Message).where(Message.session_id == session_id).order_by(Message.created_at))
    return [{"role": row.role, "content": row.content} for row in result.scalars().all()]


async def _orchestrate_turn(payload: AnalyzePayload, db: AsyncSession) -> dict[str, Any]:
    session_int_id = parse_id(payload.session_id)

    customer: Customer | None = None
    db_session: DbSession | None = None

    if session_int_id:
        db_session, customer = await _load_customer_by_session(db, session_int_id)

    if customer is None:
        if payload.customer_email:
            result = await db.execute(select(Customer).where(Customer.email == payload.customer_email))
            customer = result.scalar_one_or_none()

    if customer is None:
        customer = Customer(
            name=payload.customer_name,
            email=str(payload.customer_email or f"guest-{dt.datetime.utcnow().timestamp():.0f}@nexa.local"),
            company=payload.company or "Unknown",
            tier=payload.tier or "Standard",
            region=payload.region or "Global",
            preferred_channel=payload.channel,
            account_state="Active",
        )
        db.add(customer)
        await db.commit()

    if db_session is None:
        db_session = DbSession(customer_id=customer.id, channel=payload.channel, status="open")
        db.add(db_session)
        await db.commit()

    history = await _serialize_history(db, db_session.id)
    user_message = Message(session_id=db_session.id, role="customer", content=payload.text)
    db.add(user_message)
    await db.commit()

    knowledge_hits = await rag_manager.search(payload.text, limit=3)
    retrieved_context = "\n\n".join(hit.get("text", "") for hit in knowledge_hits if hit.get("text"))

    open_cases_result = await db.execute(select(Ticket).where(Ticket.customer_id == customer.customer_id).order_by(Ticket.created_at.desc()))
    open_cases = [
        {
            "case_number": case.case_number,
            "status": case.status,
            "priority": case.priority,
            "intent": case.intent,
            "summary": case.summary,
        }
        for case in open_cases_result.scalars().all()
    ]

    orders_res = await db.execute(
        select(Order, Product.product_name)
        .outerjoin(Product, Order.product_id == Product.product_id)
        .where(Order.customer_id == customer.customer_id)
    )
    orders_list = [
        {
            "order_id": str(o.order_id),
            "order_number": f"ORD-{o.order_id}",
            "product_name": prod_name or "Unknown Product",
            "purchase_date": str(o.purchase_date),
            "quantity": o.quantity,
            "total_amount": o.total_amount,
            "payment_status": o.payment_status,
            "delivery_status": o.delivery_status,
            "tracking_number": o.tracking_number or "N/A"
        }
        for o, prod_name in orders_res.all()
    ]

    subs_res = await db.execute(select(Subscription).where(Subscription.customer_id == customer.customer_id))
    subs_list = [
        {
            "subscription_id": str(s.subscription_id),
            "plan_name": s.plan_name,
            "start_date": str(s.start_date),
            "expiry_date": str(s.expiry_date),
            "renewal_status": s.renewal_status,
            "amount": s.amount
        }
        for s in subs_res.scalars().all()
    ]

    warr_res = await db.execute(
        select(Warranty, Product.product_name)
        .outerjoin(Product, Warranty.product_id == Product.product_id)
        .where(Warranty.customer_id == customer.customer_id)
    )
    warr_list = [
        {
            "warranty_id": str(w.warranty_id),
            "product_name": prod_name or "Unknown Product",
            "purchase_date": str(w.purchase_date),
            "expiry_date": str(w.expiry_date),
            "claim_status": w.claim_status
        }
        for w, prod_name in warr_res.all()
    ]

    state = {
        "customer_msg": payload.text,
        "history": history,
        "customer_profile": {
            "customer_id": str(customer.customer_id),
            "name": customer.full_name,
            "email": customer.email,
            "company": customer.company or "Personal",
            "tier": customer.tier or "Standard",
            "priority": customer.priority or "Medium priority",
            "preferred_channel": customer.preferred_channel or "Chat",
            "account_state": customer.account_status or "Active",
            "region": customer.region or "Global",
            "orders": orders_list,
            "subscriptions": subs_list,
            "warranties": warr_list,
        },
        "open_cases": open_cases,
        "intent": "",
        "sentiment": "",
        "language": "English",
        "missing_slots": [],
        "retrieved_context": retrieved_context,
        "selected_tool": None,
        "tool_args": None,
        "tool_result": None,
        "response_text": "",
        "needs_handoff": False,
        "handoff_reason": None,
        "confidence": 1.0,
        "session_id": str(db_session.id),
        "channel": payload.channel,
    }

    final_state = await compiled_graph.ainvoke(state)

    assistant_message = Message(
        session_id=db_session.id,
        role="assistant",
        content=final_state.get("response_text", ""),
        intent=final_state.get("intent"),
        confidence=final_state.get("confidence"),
        sentiment=final_state.get("sentiment"),
    )
    db.add(assistant_message)

    audit = AuditLog(
        action="AI_ANALYZE",
        details=f"session={db_session.id} intent={final_state.get('intent')} handoff={final_state.get('needs_handoff')}",
    )
    db.add(audit)
    await db.commit()

    matching_articles = await db.execute(
        select(KnowledgeArticle)
        .where(KnowledgeArticle.category.ilike(f"%{(final_state.get('intent') or 'support').replace('_', ' ')}%"))
        .limit(3)
    )
    articles = [_article_to_dict(article) for article in matching_articles.scalars().all()]

    return {
        "session_id": str(db_session.id),
        "intent": final_state.get("intent") or "technical_support",
        "intent_label": (final_state.get("intent") or "technical_support").replace("_", " ").title(),
        "route_label": "Human handoff" if final_state.get("needs_handoff") else "Automated resolution",
        "status_label": "Escalated" if final_state.get("needs_handoff") else "Resolved",
        "confidence": float(final_state.get("confidence") or 0.85),
        "needs_human": bool(final_state.get("needs_handoff")),
        "missing_fields": final_state.get("missing_slots") or [],
        "knowledge_articles": articles,
        "response": final_state.get("response_text", ""),
        "next_action": final_state.get("handoff_reason") or "Continue the conversation",
        "channel": payload.channel,
        "timestamp": dt.datetime.utcnow().isoformat(),
    }


@app.get("/health", tags=["system"])
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    db_ok = True
    rag_ok = True
    try:
        await db.execute(select(func.count(User.id)))
    except Exception as exc:  # pragma: no cover - operational guard
        logger.exception("Database health check failed: %s", exc)
        db_ok = False

    try:
        rag_manager.client.get_collections()
    except Exception as exc:  # pragma: no cover - operational guard
        logger.exception("RAG health check failed: %s", exc)
        rag_ok = False

    status_value = "ok" if db_ok and rag_ok else "degraded"
    return HealthResponse(
        status=status_value,
        version=settings.app_version,
        timestamp=dt.datetime.utcnow(),
        services={
            "database": db_ok,
            "qdrant": rag_ok,
            "redis": bool(settings.redis_url),
            "llm_gateway": bool(settings.navigate_api_key),
            "voice": True,
        },
    )


@app.post("/api/auth/token", response_model=AuthTokenResponse, tags=["auth"])
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)) -> AuthTokenResponse:
    result = await db.execute(select(User).where(User.username == form_data.username))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect username or password")

    token = create_access_token({"sub": user.username, "role": user.role, "iss": settings.jwt_issuer, "aud": settings.jwt_audience})
    return AuthTokenResponse(access_token=token)


@app.post("/api/auth/register", tags=["auth"])
async def register_user(payload: dict, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    username = payload.get("username")
    password = payload.get("password")
    role = payload.get("role", "customer")
    full_name = payload.get("full_name") or username
    company = payload.get("company") or "Personal"
    if not username or not password:
        raise HTTPException(status_code=400, detail="Username and password are required")
    result = await db.execute(select(User).where(User.username == username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username already taken")

    cust_id = None
    if role == "customer":
        c_res = await db.execute(select(Customer).where(Customer.email == username))
        cust = c_res.scalar_one_or_none()
        if not cust:
            cust = Customer(
                name=full_name,
                email=username,
                company=company,
                tier="Standard",
                region="Global",
                preferred_channel="Chat",
                account_state="Active",
            )
            db.add(cust)
            await db.flush()
        cust_id = cust.customer_id

    new_user = User(
        username=username,
        hashed_password=get_password_hash(password),
        role=role,
        customer_id=cust_id,
        is_active=True
    )
    db.add(new_user)
    await db.commit()
    return {"ok": True, "username": username, "role": role}


@app.get("/api/auth/me", response_model=UserProfile, tags=["auth"])
async def read_current_user(current_user: User = Depends(get_current_user)) -> UserProfile:
    return UserProfile(
        id=str(current_user.id),
        username=current_user.username,
        role=current_user.role,
        is_active=current_user.is_active,
    )


@app.get("/api/customers", tags=["crm"])
async def list_customers(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if cust:
            return {"customers": [_customer_to_dict(cust)]}
        return {"customers": []}
    result = await db.execute(select(Customer).order_by(Customer.name))
    return {"customers": [_customer_to_dict(customer) for customer in result.scalars().all()]}


@app.get("/api/demo/customers", tags=["crm"])
async def list_demo_customers(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if cust:
            return {"customers": [_customer_to_dict(cust)]}
        return {"customers": []}
    result = await db.execute(select(Customer).order_by(Customer.name))
    return {"customers": [_customer_to_dict(customer) for customer in result.scalars().all()]}


@app.get("/api/customers/{customer_id}", tags=["crm"])
async def get_customer(
    customer_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    target_id = parse_id(customer_id)
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if not cust or cust.customer_id != target_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied: Customers can only access their own profile.")
    customer = await db.get(Customer, target_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return _customer_to_dict(customer)


@app.post("/api/customers", tags=["crm"])
async def create_customer(payload: dict[str, Any], db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    customer = Customer(
        name=payload.get("name"),
        email=payload.get("email"),
        company=payload.get("company", "Unknown"),
        tier=payload.get("tier", "Standard"),
        region=payload.get("region", "Global"),
        preferred_channel=payload.get("preferred_channel", "Chat"),
        account_state=payload.get("account_state", "Active"),
    )
    db.add(customer)
    await db.commit()
    await db.refresh(customer)
    return _customer_to_dict(customer)


@app.post("/api/sessions", tags=["conversation"])
async def start_session(payload: SessionCreate, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    customer: Customer | None = None
    if payload.customer_id:
        customer = await db.get(Customer, parse_id(payload.customer_id))
    elif payload.customer_email:
        result = await db.execute(select(Customer).where(Customer.email == payload.customer_email))
        customer = result.scalar_one_or_none()

    if customer is None:
        customer = Customer(
            name="Guest Customer",
            email=f"guest-{dt.datetime.utcnow().timestamp():.0f}@nexa.local",
            company="Unknown",
            tier="Standard",
            region="Global",
            preferred_channel=payload.channel,
            account_state="Active",
        )
        db.add(customer)
        await db.flush()

    session = DbSession(customer_id=customer.id, channel=payload.channel, status="open")
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return {"session_id": str(session.id), "channel": session.channel}


@app.get("/api/sessions/{session_id}/messages", tags=["conversation"])
async def get_messages(
    session_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    sess_id = parse_id(session_id)
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        sess = await db.get(DbSession, sess_id)
        if not sess or not cust or sess.customer_id != cust.customer_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied: Customers can only view their own conversation history.")
    result = await db.execute(select(Message).where(Message.session_id == sess_id).order_by(Message.created_at))
    return {"messages": [_message_to_dict(message) for message in result.scalars().all()]}


@app.post("/api/conversations/analyze", tags=["conversation"])
async def analyze_chat(payload: AnalyzePayload, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await _orchestrate_turn(payload, db)


@app.post("/api/analyze", tags=["conversation"])
async def analyze_legacy(payload: AnalyzePayload, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await _orchestrate_turn(payload, db)


@app.get("/api/knowledge", tags=["knowledge"])
async def get_knowledge(search: Optional[str] = None, category: Optional[str] = None, limit: int = 10, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    query = select(KnowledgeArticle)
    if category:
        query = query.where(KnowledgeArticle.category == category)
    if search:
        query = query.where(
            KnowledgeArticle.title.ilike(f"%{search}%")
            | KnowledgeArticle.content.ilike(f"%{search}%")
            | KnowledgeArticle.tags.ilike(f"%{search}%")
        )
    query = query.limit(limit)
    result = await db.execute(query)
    return {"articles": [_article_to_dict(article) for article in result.scalars().all()]}


@app.get("/api/knowledge/categories", tags=["knowledge"])
async def get_kb_categories(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    result = await db.execute(select(KnowledgeArticle.category, func.count(KnowledgeArticle.id)).group_by(KnowledgeArticle.category))
    return {"categories": [{"name": category, "count": count} for category, count in result.all()]}


@app.post("/api/knowledge", tags=["knowledge"])
async def create_knowledge_article(payload: KnowledgeArticleIn, db: AsyncSession = Depends(get_db), _: User = Depends(RoleChecker(["admin", "manager"]))) -> dict[str, Any]:
    article = KnowledgeArticle(
        title=payload.title,
        category=payload.category,
        summary=payload.summary,
        content=payload.content,
        tags=payload.tags,
    )
    db.add(article)
    await db.commit()
    await db.refresh(article)
    await rag_manager.add_document(str(article.id), article.content, {"title": article.title, "category": article.category, "source": "manual"})
    return _article_to_dict(article)


@app.post("/api/knowledge/upload", tags=["knowledge"])
async def upload_knowledge_document(file: UploadFile = File(...), category: str = "Support", db: AsyncSession = Depends(get_db), _: User = Depends(RoleChecker(["admin", "manager"]))) -> dict[str, Any]:
    content = await file.read()
    text = content.decode("utf-8", errors="ignore")
    if not text.strip():
        raise HTTPException(status_code=400, detail="Uploaded file did not contain readable text")
    article = KnowledgeArticle(
        title=file.filename,
        category=category,
        summary=text[:240],
        content=text,
        tags="uploaded,document",
    )
    db.add(article)
    await db.commit()
    await db.refresh(article)
    await rag_manager.chunk_and_index_document(file.filename, text, category)
    return _article_to_dict(article)


@app.post("/api/knowledge/{article_id}/view", tags=["knowledge"])
async def view_article(article_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    article = await db.get(KnowledgeArticle, parse_id(article_id))
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    article.views += 1
    await db.commit()
    return {"ok": True}


@app.post("/api/knowledge/rate", tags=["knowledge"])
async def rate_article(payload: dict[str, Any], db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    article = await db.get(KnowledgeArticle, parse_id(payload["article_id"]))
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    if payload.get("helpful"):
        article.helpful_count += 1
    else:
        article.unhelpful_count += 1
    await db.commit()
    return {"ok": True}


@app.get("/api/cases", tags=["cases"])
async def list_cases(
    status: Optional[str] = None,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    query = select(Ticket)
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if cust:
            query = query.where(Ticket.customer_id == cust.customer_id)
        else:
            return {"cases": []}
    if status:
        query = query.where(Ticket.status == status)
    result = await db.execute(query.order_by(Ticket.created_at.desc()))
    cases: list[dict[str, Any]] = []
    for case in result.scalars().all():
        customer = await db.get(Customer, case.customer_id)
        agent_name = "—"
        if case.assigned_agent:
            agent = await db.get(SupportAgent, case.assigned_agent)
            agent_name = agent.full_name if agent else "—"
        cases.append(
            {
                "id": str(case.id),
                "case_number": case.case_number,
                "status": case.status,
                "priority": case.priority,
                "intent": case.intent,
                "summary": case.summary,
                "assigned_agent": agent_name,
                "created_at": _iso(case.created_at),
                "updated_at": _iso(case.created_at),
                "customer": {
                    "name": customer.name if customer else "Unknown",
                    "email": customer.email if customer else "Unknown",
                    "company": customer.company if customer else "Unknown",
                    "tier": customer.tier if customer else "Standard",
                },
            }
        )
    return {"cases": cases}


@app.patch("/api/cases/{case_id}", tags=["cases"])
async def patch_case(
    case_id: str,
    payload: TicketPatch,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    case = await db.get(Ticket, parse_id(case_id))
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if not cust or case.customer_id != cust.customer_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied: Customers can only modify their own cases.")
    if payload.status:
        case.status = payload.status
    if payload.assigned_agent and current_user.role in ["admin", "manager", "agent"]:
        agent_res = await db.execute(select(SupportAgent).where(SupportAgent.full_name == payload.assigned_agent))
        agent = agent_res.scalar_one_or_none()
        if not agent:
            agent = SupportAgent(full_name=payload.assigned_agent, role="Agent")
            db.add(agent)
            await db.flush()
        case.assigned_agent = agent.agent_id
    if payload.summary:
        case.summary = payload.summary
    await db.commit()
    return {"ok": True}


@app.get("/api/handoff-queue", tags=["handoff"])
async def get_handoff_queue(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    if current_user and current_user.role == "customer":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied: Customer role cannot view agent handoff queue.")
    result = await db.execute(
        select(Ticket)
        .where(Ticket.status.in_(["escalated", "waiting", "in_progress"]))
        .order_by(Ticket.created_at.desc())
    )
    queue: list[dict[str, Any]] = []
    for entry in result.scalars().all():
        customer = await db.get(Customer, entry.customer_id) if entry.customer_id else None
        agent_name = "—"
        if entry.assigned_agent:
            agent = await db.get(SupportAgent, entry.assigned_agent)
            agent_name = agent.full_name if agent else "—"
        queue.append(
            {
                "id": str(entry.id),
                "case_id": str(entry.id),
                "case_number": entry.case_number,
                "priority": entry.priority or "Medium",
                "intent": entry.category,
                "handoff_reason": entry.subject or "Escalated by AI Orchestrator",
                "context_summary": entry.description,
                "status": entry.status,
                "created_at": _iso(entry.created_at),
                "customer": {
                    "name": customer.name if customer else "Unknown",
                    "email": customer.email if customer else "Unknown",
                    "company": customer.company if customer else "Unknown",
                    "tier": customer.tier if customer else "Standard",
                    "region": customer.region if customer else "Global",
                },
            }
        )
    return {"queue": queue, "total": len(queue)}


@app.post("/api/handoff-queue/{queue_id}/accept", tags=["handoff"])
async def accept_handoff(queue_id: str, payload: HandoffAcceptRequest, db: AsyncSession = Depends(get_db), _: User = Depends(RoleChecker(["admin", "manager", "agent"]))) -> dict[str, Any]:
    ticket = await db.get(Ticket, parse_id(queue_id))
    if not ticket:
        raise HTTPException(status_code=404, detail="Handoff entry not found")
    
    agent_res = await db.execute(select(SupportAgent).where(SupportAgent.full_name == payload.agent_name))
    agent = agent_res.scalar_one_or_none()
    if not agent:
        agent = SupportAgent(full_name=payload.agent_name, role="Agent")
        db.add(agent)
        await db.flush()

    ticket.status = "in_progress"
    ticket.assigned_agent = agent.agent_id
    await db.commit()
    return {"ok": True, "agent_name": payload.agent_name}


@app.get("/api/analytics", tags=["analytics"])
async def get_analytics(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    if current_user and current_user.role == "customer":
        cust = await get_customer_for_user(current_user, db)
        if not cust:
            return {
                "summary": {
                    "total_conversations": 0, "total_messages": 0, "total_customers": 1,
                    "resolved": 0, "escalated": 0, "fcr_percent": 100, "escalation_rate": 0
                },
                "intent_breakdown": [], "channel_breakdown": [], "case_breakdown": [], "recent_cases": []
            }
        cust_id = cust.customer_id
        sessions_res = await db.execute(select(DbSession.id).where(DbSession.customer_id == cust_id))
        sess_ids = [s for s in sessions_res.scalars().all()]
        
        total_conversations = len(sess_ids)
        total_messages = 0
        if sess_ids:
            msg_res = await db.execute(select(func.count(Message.id)).where(Message.session_id.in_(sess_ids)))
            total_messages = msg_res.scalar() or 0
            
        cases_result = await db.execute(select(Ticket).where(Ticket.customer_id == cust_id))
        cases = cases_result.scalars().all()
        resolved = sum(1 for case in cases if case.status == "resolved")
        escalated = sum(1 for case in cases if case.status == "escalated")
        
        intent_rows = await db.execute(
            select(Message.intent, func.count(Message.id))
            .where(Message.intent.isnot(None), Message.session_id.in_(sess_ids))
            .group_by(Message.intent)
        ) if sess_ids else None
        
        channel_rows = await db.execute(
            select(DbSession.channel, func.count(DbSession.id))
            .where(DbSession.customer_id == cust_id)
            .group_by(DbSession.channel)
        )
        status_rows = await db.execute(
            select(Ticket.status, func.count(Ticket.id))
            .where(Ticket.customer_id == cust_id)
            .group_by(Ticket.status)
        )
        recent_cases = [
            {
                "case_number": case.case_number,
                "status": case.status,
                "intent": case.intent,
                "customer_name": cust.name,
                "created_at": _iso(case.created_at),
            }
            for case in cases[:5]
        ]
        return {
            "summary": {
                "total_conversations": total_conversations,
                "total_messages": total_messages,
                "total_customers": 1,
                "resolved": resolved,
                "escalated": escalated,
                "fcr_percent": 100,
                "escalation_rate": int((escalated / len(cases)) * 100) if cases else 0,
            },
            "intent_breakdown": [{"intent": intent, "count": count} for intent, count in (intent_rows.all() if intent_rows else [])],
            "channel_breakdown": [{"channel": channel, "count": count} for channel, count in channel_rows.all()],
            "case_breakdown": [{"status": status_name, "count": count} for status_name, count in status_rows.all()],
            "recent_cases": recent_cases,
        }

    total_conversations = (await db.execute(select(func.count(DbSession.id)))).scalar() or 0
    total_messages = (await db.execute(select(func.count(Message.id)))).scalar() or 0
    total_customers = (await db.execute(select(func.count(Customer.id)))).scalar() or 0
    cases_result = await db.execute(select(Ticket))
    cases = cases_result.scalars().all()
    resolved = sum(1 for case in cases if case.status == "resolved")
    escalated = sum(1 for case in cases if case.status == "escalated")
    intent_rows = await db.execute(select(Message.intent, func.count(Message.id)).where(Message.intent.isnot(None)).group_by(Message.intent))
    channel_rows = await db.execute(select(DbSession.channel, func.count(DbSession.id)).group_by(DbSession.channel))
    status_rows = await db.execute(select(Ticket.status, func.count(Ticket.id)).group_by(Ticket.status))
    recent_cases = []
    for case in cases[:5]:
        customer = await db.get(Customer, case.customer_id)
        recent_cases.append(
            {
                "case_number": case.case_number,
                "status": case.status,
                "intent": case.intent,
                "customer_name": customer.name if customer else "Unknown",
                "created_at": _iso(case.created_at),
            }
        )

    return {
        "summary": {
            "total_conversations": total_conversations,
            "total_messages": total_messages,
            "total_customers": total_customers,
            "resolved": resolved,
            "escalated": escalated,
            "fcr_percent": 78,
            "escalation_rate": int((escalated / len(cases)) * 100) if cases else 0,
        },
        "intent_breakdown": [{"intent": intent, "count": count} for intent, count in intent_rows.all()],
        "channel_breakdown": [{"channel": channel, "count": count} for channel, count in channel_rows.all()],
        "case_breakdown": [{"status": status_name, "count": count} for status_name, count in status_rows.all()],
        "recent_cases": recent_cases,
    }


@app.post("/api/voice/transcribe", tags=["voice"])
async def speech_to_text(audio: UploadFile = File(...)) -> dict[str, Any]:
    transcript = await transcribe_audio(await audio.read(), audio.filename)
    return {"transcript": transcript}


@app.post("/api/voice/process", tags=["voice"])
async def process_voice_pipeline(
    audio: UploadFile = File(...),
    customer_name: Optional[str] = "Guest",
    customer_email: Optional[str] = None,
    session_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    content = await audio.read()
    transcript = await transcribe_audio(content, audio.filename or "recording.wav")
    if not transcript or not transcript.strip():
        raise HTTPException(status_code=400, detail="Could not transcribe audio input")

    payload = AnalyzePayload(
        session_id=session_id,
        customer_name=customer_name or "Guest",
        customer_email=customer_email,
        channel="Voice",
        text=transcript
    )
    analysis = await _orchestrate_turn(payload, db)

    ai_response_text = analysis.get("response", "")
    tts_bytes = await synthesize_speech(ai_response_text)
    tts_b64 = base64.b64encode(tts_bytes).decode("utf-8") if tts_bytes else ""

    return {
        "transcript": transcript,
        "ai_response": ai_response_text,
        "intent": analysis.get("intent"),
        "confidence": analysis.get("confidence"),
        "route": analysis.get("route_label"),
        "status": analysis.get("status_label"),
        "audio_b64": tts_b64,
        "session_id": analysis.get("session_id")
    }


@app.post("/api/chat/upload", tags=["conversation"])
async def upload_chat_file(file: UploadFile = File(...)) -> dict[str, Any]:
    content = await file.read()
    filename = file.filename or "uploaded_file"
    file_ext = os.path.splitext(filename)[1].lower()
    
    text = ""
    if file_ext == ".pdf":
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(content))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to parse PDF: {str(e)}")
    elif file_ext in {".docx", ".doc"}:
        try:
            from docx import Document
            doc = Document(io.BytesIO(content))
            text = "\n".join(paragraph.text for paragraph in doc.paragraphs)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to parse Word document: {str(e)}")
    else:
        # Treat as plain text
        try:
            text = content.decode("utf-8", errors="ignore")
        except Exception:
            raise HTTPException(status_code=400, detail="Unsupported or unreadable file encoding")
            
    if not text.strip():
        raise HTTPException(status_code=400, detail="Uploaded file did not contain readable text")
        
    return {
        "filename": filename,
        "size": len(content),
        "content_preview": text[:500] + ("..." if len(text) > 500 else ""),
        "content": text
    }


@app.post("/api/voice/synthesize", tags=["voice"])
async def text_to_speech(payload: TextToSpeechRequest) -> Response:
    audio_bytes = await synthesize_speech(payload.text)
    return Response(content=audio_bytes, media_type="audio/mpeg")


@app.post("/api/email/send", tags=["communication"])
async def send_email_preview(payload: dict[str, Any]) -> dict[str, Any]:
    message = payload.get("message", "")
    email_type = payload.get("email_type", "confirmation")
    case_number = payload.get("case_number", "UNKNOWN")
    customer_name = payload.get("customer_name", "Customer")
    customer_email = payload.get("to_email", "customer@example.com")
    if email_type == "escalation":
        sent = send_escalation_notice(customer_name, customer_email, case_number, "Manual escalation", message)
    elif email_type == "resolution":
        sent = send_resolution_email(customer_name, customer_email, case_number, message)
    else:
        sent = send_ticket_confirmation(customer_name, customer_email, case_number, message)
    return {"sent": sent, "case_number": case_number, "ai_reply": message}


@app.post("/api/admin/seed", tags=["admin"])
async def seed_catalog(_: User = Depends(RoleChecker(["admin"])), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    await init_db()
    product_count = (await db.execute(select(func.count(Product.id)))).scalar() or 0
    return {"ok": True, "products": product_count}


class _ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: dict[str, WebSocket] = {}

    async def connect(self, session_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections[session_id] = websocket

    def disconnect(self, session_id: str) -> None:
        self.active_connections.pop(session_id, None)


ws_manager = _ConnectionManager()


@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str) -> None:
    await ws_manager.connect(session_id, websocket)
    try:
        while True:
            payload = await websocket.receive_json()
            text = str(payload.get("text", "")).strip()
            if not text:
                await websocket.send_json({"type": "thinking", "message": "Waiting for a message."})
                continue
            await websocket.send_json({"type": "thinking", "message": "Analyzing intent, context, and policy."})
            async with AsyncSessionLocal() as db:
                result = await db.execute(select(DbSession).where(DbSession.id == parse_id(session_id)))
                session = result.scalar_one_or_none()
                if session is None:
                    await websocket.send_json({"type": "error", "message": "Session not found"})
                    break
                customer = await db.get(Customer, session.customer_id)
                if customer is None:
                    await websocket.send_json({"type": "error", "message": "Customer not found"})
                    break
                conversation = payload.get("conversation") or []
                analyze_payload = AnalyzePayload(
                    session_id=session_id,
                    customer_id=str(customer.id),
                    customer_name=customer.name,
                    customer_email=customer.email,
                    company=customer.company,
                    tier=customer.tier,
                    region=customer.region,
                    channel=payload.get("channel", session.channel),
                    text=text,
                    conversation=[ConversationTurn(**turn) for turn in conversation],
                )
                analysis = await _orchestrate_turn(analyze_payload, db)
            await websocket.send_json({"type": "analysis", **analysis})
    except WebSocketDisconnect:
        ws_manager.disconnect(session_id)
    except Exception as exc:  # pragma: no cover - operational guard
        logger.exception("WebSocket error: %s", exc)
        ws_manager.disconnect(session_id)
        try:
            await websocket.send_json({"type": "error", "message": "Internal server error"})
        except Exception:
            pass
