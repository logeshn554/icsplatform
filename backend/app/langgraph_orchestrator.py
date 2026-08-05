"""
NexaAssist — LangGraph Agentic Orchestrator
Connects 8 specialized agents in a state graph to resolve customer queries.
"""
from __future__ import annotations

import json
from typing import Annotated, Any, Dict, List, TypedDict, Union
from uuid import UUID

from langgraph.graph import StateGraph, END
from sqlalchemy import select

from .config import get_settings
from .database import AsyncSessionLocal, Customer, Ticket, Product, KnowledgeArticle, Conversation as DbSession, Order, Subscription, Warranty
from .ai_engine import AiEngine
from .qdrant_rag import QdrantRagManager

settings = get_settings()
ai_engine = AiEngine()

# Initialize RAG manager
rag_manager = QdrantRagManager()


def parse_id(val: Any) -> int | None:
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None

class AgentState(TypedDict):
    """LangGraph Orchestration State."""
    customer_msg: str
    history: List[Dict[str, str]]
    customer_profile: Dict[str, Any]
    open_cases: List[Dict[str, Any]]
    intent: str
    sentiment: str
    language: str
    missing_slots: List[str]
    retrieved_context: str
    selected_tool: Union[str, None]
    tool_args: Union[Dict[str, Any], None]
    tool_result: Union[str, None]
    response_text: str
    needs_handoff: bool
    handoff_reason: Union[str, None]
    confidence: float
    session_id: Union[str, None]
    channel: str

# ── Tool Definitions ──────────────────────────────────────────────────────────
async def execute_crm_lookup(email: str) -> str:
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(Customer).where(Customer.email == email))
        cust = res.scalar_one_or_none()
        if cust:
            return f"CRM Profile: Name: {cust.name}, Email: {cust.email}, Company: {cust.company}, Tier: {cust.tier}, State: {cust.account_state}"
        return "Customer not found in CRM database."

async def execute_order_lookup(
    order_number: str = "",
    customer_id: int | str | None = None,
    customer_email: str | None = None
) -> str:
    import re
    from sqlalchemy import func

    cid = parse_id(customer_id)
    match = re.search(r'\d+', order_number) if order_number else None

    async with AsyncSessionLocal() as db:
        # 1. Specific Order ID provided
        if match:
            order_id = int(match.group())
            res = await db.execute(select(Order).where(Order.order_id == order_id))
            order = res.scalar_one_or_none()
            if not order:
                return f"Order with ID {order_id} not found in the database."
            
            prod_res = await db.execute(select(Product).where(Product.product_id == order.product_id))
            product = prod_res.scalar_one_or_none()
            prod_name = product.product_name if product else "Unknown Product"
            
            cust_res = await db.execute(select(Customer).where(Customer.customer_id == order.customer_id))
            customer = cust_res.scalar_one_or_none()
            cust_name = customer.full_name if customer else "Unknown Customer"

            return (
                f"Order {order_id} Details:\n"
                f"- Customer Name: {cust_name}\n"
                f"- Product purchased: {prod_name}\n"
                f"- Purchase Date: {order.purchase_date}\n"
                f"- Quantity: {order.quantity}\n"
                f"- Total Amount: ${order.total_amount}\n"
                f"- Payment Status: {order.payment_status}\n"
                f"- Delivery Status: {order.delivery_status}\n"
                f"- Tracking Number: {order.tracking_number or 'Not Available'}"
            )
        
        # 2. Check orders by customer if available
        cust = None
        if cid:
            res_cust = await db.execute(select(Customer).where(Customer.customer_id == cid))
            cust = res_cust.scalar_one_or_none()
        if not cust and customer_email:
            res_cust = await db.execute(select(Customer).where(Customer.email == customer_email))
            cust = res_cust.scalar_one_or_none()

        if cust:
            res_orders = await db.execute(
                select(Order, Product.product_name)
                .outerjoin(Product, Order.product_id == Product.product_id)
                .where(Order.customer_id == cust.customer_id)
            )
            rows = res_orders.all()
            if rows:
                lines = [f"SQL DB Query: Found {len(rows)} registered order(s) for customer {cust.full_name} ({cust.email}):"]
                for ord_obj, prod_name in rows:
                    lines.append(
                        f"- Order #{ord_obj.order_id}: {prod_name or 'Product'}, Qty: {ord_obj.quantity}, "
                        f"Total: ${ord_obj.total_amount}, Date: {ord_obj.purchase_date}, "
                        f"Payment: {ord_obj.payment_status}, Delivery: {ord_obj.delivery_status}, "
                        f"Tracking: {ord_obj.tracking_number or 'N/A'}"
                    )
                return "\n".join(lines)
            
        # 3. Query total system registered orders from SQL database
        total_orders_res = await db.execute(select(func.count(Order.order_id)))
        total_count = total_orders_res.scalar() or 0

        all_orders_res = await db.execute(
            select(Order, Product.product_name, Customer.full_name)
            .outerjoin(Product, Order.product_id == Product.product_id)
            .outerjoin(Customer, Order.customer_id == Customer.customer_id)
            .limit(10)
        )
        all_rows = all_orders_res.all()
        summary_lines = [f"SQL DB Query Result: There are currently {total_count} total registered order(s) in the system database."]
        if cust:
            summary_lines.append(f"Note: Customer {cust.full_name} ({cust.email}) currently has 0 orders registered under their profile.")
        if all_rows:
            summary_lines.append("Registered Orders in System SQL Database:")
            for ord_obj, prod_name, cust_name in all_rows:
                summary_lines.append(
                    f"- Order #{ord_obj.order_id}: Customer: {cust_name or 'N/A'}, Product: {prod_name or 'Unknown'}, "
                    f"Amount: ${ord_obj.total_amount}, Status: {ord_obj.delivery_status}"
                )
        return "\n".join(summary_lines)

async def execute_warranty_lookup(order_number: str) -> str:
    import re
    match = re.search(r'\d+', order_number)
    if not match:
        return f"Invalid order reference '{order_number}'. Please provide a valid Order ID (e.g. ORD-1)."
    order_id = int(match.group())
    
    async with AsyncSessionLocal() as db:
        order_res = await db.execute(select(Order).where(Order.order_id == order_id))
        order = order_res.scalar_one_or_none()
        if not order:
            return f"Order with ID {order_id} not found. Cannot retrieve warranty details."
        
        prod_res = await db.execute(select(Product).where(Product.product_id == order.product_id))
        product = prod_res.scalar_one_or_none()
        prod_name = product.product_name if product else "Unknown Product"
        
        warranty_res = await db.execute(
            select(Warranty)
            .where(Warranty.customer_id == order.customer_id)
            .where(Warranty.product_id == order.product_id)
        )
        warranty = warranty_res.scalar_one_or_none()
        if not warranty:
            return f"No warranty coverage found for the product '{prod_name}' associated with Order {order_id}."
            
        return (
            f"Warranty Details for Order {order_id} (Product: {prod_name}):\n"
            f"- Purchase Date: {warranty.purchase_date}\n"
            f"- Expiry Date: {warranty.expiry_date}\n"
            f"- Claim Status: {warranty.claim_status}"
        )

async def execute_pricing_lookup(product_name: str) -> str:
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(Product).where(Product.name.ilike(f"%{product_name}%")))
        prods = res.scalars().all()
        if prods:
            return "\n".join([f"Product: {p.name}, Price: ${p.price}, SKU: {p.sku}, In Stock: {p.stock}" for p in prods])
        return f"No product named '{product_name}' found in our catalog."

async def execute_subscription_update(customer_id: str, action: str) -> str:
    cust_id = parse_id(customer_id)
    if not cust_id:
        return "Invalid customer ID format."
    
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(Subscription).where(Subscription.customer_id == cust_id))
        sub = res.scalar_one_or_none()
        if not sub:
            return f"No active subscription found for Customer {customer_id} to update."
        
        old_status = sub.renewal_status
        if action.lower() == "cancel":
            sub.renewal_status = "Cancelled"
        elif action.lower() == "renew":
            sub.renewal_status = "Active"
        else:
            sub.renewal_status = action.capitalize()
            
        await db.commit()
        return f"Subscription ID {sub.id} for Customer {customer_id} successfully updated from '{old_status}' to '{sub.renewal_status}'."

async def execute_password_reset(email: str) -> str:
    return f"A password reset link and MFA temporary bypass code have been dispatched to {email}."

# ── Agent Nodes ──────────────────────────────────────────────────────────────

async def intent_agent(state: AgentState) -> Dict[str, Any]:
    """Node 1: Intent classification & Sentiment Analysis using secondary LLM."""
    analysis = await ai_engine.classify_intent_and_sentiment(state["customer_msg"])
    return {
        "intent": analysis.get("intent", "technical_support"),
        "sentiment": analysis.get("sentiment", "neutral"),
        "language": analysis.get("language", "English"),
        "confidence": analysis.get("confidence", 0.8)
    }

async def context_agent(state: AgentState) -> Dict[str, Any]:
    """Node 2: Retrieve and inject customer DB profile and active tickets."""
    profile_data = dict(state.get("customer_profile") or {})
    cases_data = list(state.get("open_cases") or [])
    
    async with AsyncSessionLocal() as db:
        cust = None
        sess_id = parse_id(state.get("session_id"))
        if sess_id:
            res_sess = await db.execute(select(DbSession).where(DbSession.id == sess_id))
            sess = res_sess.scalar_one_or_none()
            if sess and sess.customer_id:
                res_cust = await db.execute(select(Customer).where(Customer.customer_id == sess.customer_id))
                cust = res_cust.scalar_one_or_none()

        if not cust and profile_data.get("email"):
            res_cust = await db.execute(select(Customer).where(Customer.email == profile_data.get("email")))
            cust = res_cust.scalar_one_or_none()

        if not cust and profile_data.get("customer_id"):
            cid = parse_id(profile_data.get("customer_id"))
            if cid:
                res_cust = await db.execute(select(Customer).where(Customer.customer_id == cid))
                cust = res_cust.scalar_one_or_none()

        if cust:
            profile_data.update({
                "customer_id": str(cust.customer_id),
                "name": cust.full_name,
                "email": cust.email,
                "company": cust.company or profile_data.get("company", "Unknown"),
                "tier": cust.tier or profile_data.get("tier", "Standard"),
                "priority": cust.priority or profile_data.get("priority", "Medium priority"),
                "preferred_channel": cust.preferred_channel or profile_data.get("preferred_channel", "Chat"),
                "account_state": cust.account_status or "Active"
            })
            
            # Fetch active tickets/cases
            res_cases = await db.execute(select(Ticket).where(Ticket.customer_id == cust.customer_id))
            cases_data = []
            for c in res_cases.scalars().all():
                cases_data.append({
                    "case_id": str(c.ticket_id),
                    "case_number": c.case_number,
                    "status": c.status,
                    "priority": c.priority,
                    "summary": c.summary
                })
            
            # Fetch customer orders with product names
            res_orders = await db.execute(
                select(Order, Product.product_name)
                .outerjoin(Product, Order.product_id == Product.product_id)
                .where(Order.customer_id == cust.customer_id)
            )
            orders_data = []
            for row in res_orders.all():
                ord_obj, prod_name = row
                orders_data.append({
                    "order_id": str(ord_obj.order_id),
                    "order_number": f"ORD-{ord_obj.order_id}",
                    "product_name": prod_name or "Unknown Product",
                    "purchase_date": str(ord_obj.purchase_date),
                    "quantity": ord_obj.quantity,
                    "total_amount": ord_obj.total_amount,
                    "payment_status": ord_obj.payment_status,
                    "delivery_status": ord_obj.delivery_status,
                    "tracking_number": ord_obj.tracking_number or "N/A"
                })
            profile_data["orders"] = orders_data

            # Fetch customer subscriptions
            res_subs = await db.execute(
                select(Subscription)
                .where(Subscription.customer_id == cust.customer_id)
            )
            profile_data["subscriptions"] = [{
                "subscription_id": str(sub.subscription_id),
                "plan_name": sub.plan_name,
                "start_date": str(sub.start_date),
                "expiry_date": str(sub.expiry_date),
                "renewal_status": sub.renewal_status,
                "amount": sub.amount
            } for sub in res_subs.scalars().all()]

            # Fetch customer warranties
            res_warr = await db.execute(
                select(Warranty, Product.product_name)
                .outerjoin(Product, Warranty.product_id == Product.product_id)
                .where(Warranty.customer_id == cust.customer_id)
            )
            profile_data["warranties"] = [{
                "warranty_id": str(warr_obj.warranty_id),
                "product_name": prod_name or "Unknown Product",
                "purchase_date": str(warr_obj.purchase_date),
                "expiry_date": str(warr_obj.expiry_date),
                "claim_status": warr_obj.claim_status
            } for warr_obj, prod_name in res_warr.all()]

    return {
        "customer_profile": profile_data,
        "open_cases": cases_data
    }

async def planner_agent(state: AgentState) -> Dict[str, Any]:
    """Node 3: Plan execution, check for missing slot fields, decide tool requirements."""
    # Let RAG search run beforehand
    retrieved_knowledge = state.get("retrieved_context", "")
    
    reasoning = await ai_engine.run_reasoning_cycle(
        customer_msg=state["customer_msg"],
        chat_history=state["history"],
        customer_profile=state["customer_profile"],
        retrieved_knowledge=retrieved_knowledge,
        open_cases=state["open_cases"]
    )
    
    return {
        "missing_slots": reasoning.get("missing_slots", []),
        "selected_tool": reasoning.get("selected_tool"),
        "tool_args": reasoning.get("tool_args"),
        "response_text": reasoning.get("response_text", ""),
        "needs_handoff": reasoning.get("needs_human_handoff", False),
        "handoff_reason": reasoning.get("handoff_reason")
    }

async def rag_agent(state: AgentState) -> Dict[str, Any]:
    """Node 4: RAG retrieval from Qdrant vector store."""
    search_query = state["customer_msg"]
    results = await rag_manager.search(search_query, limit=2)
    context_str = ""
    if results:
        context_str = "\n\n".join([f"Source: {r.get('source')}\nContent: {r.get('text')}" for r in results])
    
    # Also fetch from SQL knowledge base as fallback/augmentation
    sql_context = []
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(KnowledgeArticle).where(
                KnowledgeArticle.content.ilike(f"%{state['intent']}%") | 
                KnowledgeArticle.tags.ilike(f"%{state['intent']}%")
            ).limit(2)
        )
        for article in res.scalars().all():
            sql_context.append(f"SQL KB [{article.title}]: {article.summary}\n{article.content}")
            
    if sql_context:
        context_str += "\n\n" + "\n\n".join(sql_context)

    return {"retrieved_context": context_str}

async def tool_agent(state: AgentState) -> Dict[str, Any]:
    """Node 5: Execute CRM/Order lookup or actions planned by reasoning engine."""
    tool_name = state["selected_tool"]
    args = state["tool_args"] or {}
    
    if not tool_name:
        return {"tool_result": None}

    result_str = ""
    try:
        if tool_name in ["Order Status", "Order Lookup", "Order Tracking", "Registered Orders"]:
            cust_id = state.get("customer_profile", {}).get("customer_id")
            cust_email = state.get("customer_profile", {}).get("email")
            order_num = args.get("order_number") or args.get("order_id") or args.get("query") or ""
            result_str = await execute_order_lookup(
                order_number=str(order_num),
                customer_id=cust_id,
                customer_email=cust_email
            )
        elif tool_name == "Warranty Lookup":
            result_str = await execute_warranty_lookup(args.get("order_number", ""))
        elif tool_name == "CRM Lookup":
            result_str = await execute_crm_lookup(args.get("email", ""))
        elif tool_name == "Pricing Lookup":
            result_str = await execute_pricing_lookup(args.get("product_name", ""))
        elif tool_name == "Subscription Update":
            result_str = await execute_subscription_update(args.get("customer_id", ""), args.get("action", ""))
        elif tool_name == "Password Reset":
            result_str = await execute_password_reset(args.get("email", ""))
        else:
            result_str = f"Unknown tool execution: {tool_name}"
    except Exception as e:
        result_str = f"Tool failure: {str(e)}"

    return {"tool_result": result_str}

async def policy_agent(state: AgentState) -> Dict[str, Any]:
    """Node 6: Validates interactions against security policies and business rules."""
    needs_escalation = state["needs_handoff"]
    reason = state["handoff_reason"]
    
    # Hardcoded policy triggers
    customer_tier = state["customer_profile"].get("tier", "Standard")
    sentiment = state["sentiment"]
    msg = state["customer_msg"].lower()
    
    # Rule 1: High priority Enterprise customers with negative sentiment escalate instantly
    if customer_tier == "Enterprise" and sentiment == "negative":
        needs_escalation = True
        reason = "Enterprise VIP Customer expressing severe frustration."
    
    # Rule 2: Payment/Credit card info in plain text triggers warning and handoff
    if any(kw in msg for kw in ["credit card", "visa", "mastercard", "stripe", "cvv", "payment info"]):
        needs_escalation = True
        reason = "Potential PCI security risk. Direct human assistance required."

    # Rule 3: Threatening legal action / lawsuits / compliance audits
    if any(kw in msg for kw in ["lawyer", "lawsuit", "legal action", "sue", "gdpr deletion"]):
        needs_escalation = True
        reason = "Legal, regulatory, or policy-related request."

    return {
        "needs_handoff": needs_escalation,
        "handoff_reason": reason
    }

async def response_generator(state: AgentState) -> Dict[str, Any]:
    """Node 7: Wrap up the final response text."""
    # If tool was executed, incorporate tool result into output response
    if state["tool_result"] and not state["needs_handoff"]:
        prompt = (
            f"Here is the result from the lookup: {state['tool_result']}\n\n"
            f"Provide a natural customer support reply using this info to answer: \"{state['customer_msg']}\""
        )
        messages = [
            {"role": "system", "content": "You are a professional customer support representative. Draft a friendly response based on the data provided."},
            {"role": "user", "content": prompt}
        ]
        try:
            generated_text = await ai_engine._post_chat(
                model=settings.model_primary,
                messages=messages,
                temperature=0.3
            )
            return {"response_text": generated_text}
        except:
            return {"response_text": f"Sure, I've run that query. Here is the update: {state['tool_result']}"}

    return {"response_text": state["response_text"]}

async def handoff_agent(state: AgentState) -> Dict[str, Any]:
    """Node 8: Trigger human team escalation & ticket filing."""
    if not state["needs_handoff"]:
        return {}

    summary = await ai_engine.generate_handoff_summary(
        chat_history=state["history"],
        reason=state["handoff_reason"] or "Escalation requested"
    )

    async with AsyncSessionLocal() as db:
        # Resolve customer id
        cust_id = parse_id(state["customer_profile"].get("customer_id"))
        if not cust_id and state["session_id"]:
            # Fallback retrieve from session
            res_sess = await db.execute(select(DbSession).where(DbSession.id == parse_id(state["session_id"])))
            sess = res_sess.scalar_one_or_none()
            if sess:
                cust_id = sess.customer_id

        if cust_id:
            # Create Support Ticket
            new_ticket = Ticket(
                customer_id=cust_id,
                status="escalated",
                priority="High" if state["customer_profile"].get("tier") == "Enterprise" else "Medium",
                category=state["intent"],
                description=summary,
                subject=state["handoff_reason"] or "Escalated by AI Orchestrator"
            )
            db.add(new_ticket)
            await db.flush()

            # Update session status
            if state["session_id"]:
                session_to_update = await db.get(DbSession, parse_id(state["session_id"]))
                if session_to_update:
                    session_to_update.status = "escalated"
                    await db.commit()

            case_num = f"CASE-{new_ticket.id}"

            # Dispatch email alerts
            from .email_service import send_escalation_notice
            send_escalation_notice(
                agent_name="On-Duty Agent",
                agent_email="agents@starkindustries.com",
                case_number=case_num,
                reason=state["handoff_reason"] or "Escalated by AI Orchestrator",
                context=summary
            )
            
            response = (
                "I am transferring this conversation to a live human representative who can assist with "
                f"your request. A ticket has been raised: #{case_num}."
            )
            return {"response_text": response}
            
    return {"response_text": "I'm routing you to a human agent now. Please hold."}

# ── LangGraph Architecture Building ───────────────────────────────────────────

def build_workflow() -> StateGraph:
    workflow = StateGraph(AgentState)

    # 1. Define nodes
    workflow.add_node("intent", intent_agent)
    workflow.add_node("context", context_agent)
    workflow.add_node("rag", rag_agent)
    workflow.add_node("planner", planner_agent)
    workflow.add_node("tool", tool_agent)
    workflow.add_node("policy", policy_agent)
    workflow.add_node("response", response_generator)
    workflow.add_node("handoff", handoff_agent)

    # 2. Add edges & conditions
    # Entry Point: run Intent Agent -> Context Agent -> RAG Agent -> Planner
    workflow.set_entry_point("intent")
    workflow.add_edge("intent", "context")
    workflow.add_edge("context", "rag")
    workflow.add_edge("rag", "planner")

    # Routing from Planner: Either run tool or proceed to policy checking
    def router_after_planning(state: AgentState):
        if state["selected_tool"]:
            return "tool"
        return "policy"

    workflow.add_conditional_edges(
        "planner",
        router_after_planning,
        {
            "tool": "tool",
            "policy": "policy"
        }
    )

    workflow.add_edge("tool", "policy")

    # Routing from Policy: If needs handoff -> go to handoff node, else -> response generator
    def router_after_policy(state: AgentState):
        if state["needs_handoff"]:
            return "handoff"
        return "response"

    workflow.add_conditional_edges(
        "policy",
        router_after_policy,
        {
            "handoff": "handoff",
            "response": "response"
        }
    )

    # End paths
    workflow.add_edge("response", END)
    workflow.add_edge("handoff", END)

    return workflow.compile()

compiled_graph = build_workflow()
