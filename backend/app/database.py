"""
NexaAssist — Database Schema & Connection Pool
Supports PostgreSQL on NeonDB via asyncpg with SQLAlchemy 2.x async engine.
"""
from __future__ import annotations

import datetime
import logging
from typing import AsyncGenerator, Any, List

from sqlalchemy import (
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Float,
    JSON,
    select,
    Date,
    Numeric,
)
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
    relationship,
    synonym,
)
from sqlalchemy.types import TypeDecorator

from .config import get_settings

settings = get_settings()
logger = logging.getLogger("nexaassist.database")


def _create_engine():
    if settings.uses_sqlite:
        return create_async_engine(
            settings.database_url,
            echo=False,
            future=True,
            connect_args={"check_same_thread": False},
        )

    return create_async_engine(
        settings.database_url,
        echo=False,
        future=True,
        pool_size=10,
        max_overflow=20,
    )


engine = _create_engine()

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    expire_on_commit=False,
    class_=AsyncSession,
)


class Base(DeclarativeBase):
    pass


class ARRAY_TEXT(TypeDecorator):
    """Handles PostgreSQL ARRAY(String) and SQLite comma-separated String mapping."""
    impl = String
    cache_ok = True

    def load_dialect_impl(self, dialect):
        from sqlalchemy import ARRAY
        if dialect.name == "postgresql":
            return dialect.type_descriptor(ARRAY(String))
        else:
            return dialect.type_descriptor(String)

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "postgresql":
            if isinstance(value, str):
                return [t.strip() for t in value.split(",") if t.strip()]
            return value
        else:
            if isinstance(value, list):
                return ",".join(value)
            return value

    def process_result_value(self, value, dialect):
        if value is None:
            return []
        if dialect.name == "postgresql":
            return value
        else:
            if isinstance(value, str):
                return [t.strip() for t in value.split(",") if t.strip()]
            return value


class User(Base):
    """Admin dashboard users for authentication."""
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="customer")  # admin, manager, customer
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="SET NULL"), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )


class Customer(Base):
    """Enterprise Customer profile."""
    __tablename__ = "customers"

    customer_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(150), index=True)
    email: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    company: Mapped[str | None] = mapped_column(String(150), index=True, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    account_status: Mapped[str] = mapped_column(String(30), default="Active")
    preferred_language: Mapped[str] = mapped_column(String(20), default="English")
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow
    )

    # UI/AI compatibility fields (preserved as columns to avoid breaking code)
    tier: Mapped[str] = mapped_column(String(20), default="Standard")  # Enterprise, Premium, Business, Standard
    region: Mapped[str] = mapped_column(String(50), default="North America")
    priority: Mapped[str] = mapped_column(String(20), default="Medium priority")
    preferred_channel: Mapped[str] = mapped_column(String(20), default="Chat")

    # Synonyms for backward compatibility
    id = synonym("customer_id")
    name = synonym("full_name")
    account_state = synonym("account_status")

    conversations: Mapped[list[Conversation]] = relationship("Conversation", back_populates="customer", cascade="all, delete-orphan")
    tickets: Mapped[list[Ticket]] = relationship("Ticket", back_populates="customer", cascade="all, delete-orphan")


class Product(Base):
    """Corporate Catalog for product/pricing tool lookups."""
    __tablename__ = "products"

    product_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_name: Mapped[str] = mapped_column(String(150), index=True)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    version: Mapped[str | None] = mapped_column(String(50), nullable=True)
    price: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    release_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    support_status: Mapped[str | None] = mapped_column(String(30), nullable=True)

    # Original fields to avoid breaking search/catalog lookups
    stock: Mapped[int] = mapped_column(Integer, default=100)
    sku: Mapped[str] = mapped_column(String(50), unique=True, index=True)

    id = synonym("product_id")
    name = synonym("product_name")


class Order(Base):
    """Customer product purchases."""
    __tablename__ = "orders"

    order_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    product_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("products.product_id", ondelete="CASCADE"), index=True, nullable=True
    )
    purchase_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    total_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    payment_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    delivery_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    tracking_number: Mapped[str | None] = mapped_column(String(100), nullable=True)

    id = synonym("order_id")


class Subscription(Base):
    """Customer subscription plans."""
    __tablename__ = "subscriptions"

    subscription_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    plan_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    start_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    renewal_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    amount: Mapped[float | None] = mapped_column(Float, nullable=True)

    id = synonym("subscription_id")


class Warranty(Base):
    """Product warranties."""
    __tablename__ = "warranties"

    warranty_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    product_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("products.product_id", ondelete="CASCADE"), index=True, nullable=True
    )
    purchase_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    claim_status: Mapped[str | None] = mapped_column(String(30), nullable=True)

    id = synonym("warranty_id")


class SupportAgent(Base):
    """Customer success / support agents."""
    __tablename__ = "support_agents"

    agent_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    email: Mapped[str | None] = mapped_column(String(150), nullable=True)
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    role: Mapped[str | None] = mapped_column(String(100), nullable=True)
    availability_status: Mapped[str | None] = mapped_column(String(30), nullable=True)

    id = synonym("agent_id")


class Ticket(Base):
    """Support Tickets/Cases (formerly Case)."""
    __tablename__ = "tickets"

    ticket_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    assigned_agent: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("support_agents.agent_id", ondelete="SET NULL"), index=True, nullable=True
    )
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    priority: Mapped[str | None] = mapped_column(String(20), default="Medium")
    status: Mapped[str | None] = mapped_column(String(30), default="open")  # open, in_progress, escalated, resolved, waiting
    subject: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )
    resolved_at: Mapped[datetime.datetime | None] = mapped_column(DateTime, nullable=True)

    # AI Orchestrator adaptation fields
    id = synonym("ticket_id")
    intent = synonym("category")
    summary = synonym("description")

    # Helper case number property
    @property
    def case_number(self) -> str:
        return f"CASE-{self.ticket_id}"

    customer: Mapped[Customer] = relationship("Customer", back_populates="tickets")
    agent: Mapped[SupportAgent | None] = relationship("SupportAgent")


class Conversation(Base):
    """Customer chat / voice / email communication session (formerly Session)."""
    __tablename__ = "conversations"

    conversation_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    channel: Mapped[str] = mapped_column(String(30))  # Chat, Voice, Email, Portal
    started_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )
    ended_at: Mapped[datetime.datetime | None] = mapped_column(DateTime, nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Session adaptation fields
    status: Mapped[str] = mapped_column(String(20), default="open")  # open, waiting, escalated, resolved
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow
    )

    id = synonym("conversation_id")
    created_at = synonym("started_at")

    customer: Mapped[Customer] = relationship("Customer", back_populates="conversations")
    messages: Mapped[list[Message]] = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")


class Message(Base):
    """Conversational messages turn-by-turn."""
    __tablename__ = "messages"

    message_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("conversations.conversation_id", ondelete="CASCADE"), index=True, nullable=True
    )
    sender: Mapped[str] = mapped_column(String(20))  # customer, assistant, system
    message: Mapped[str] = mapped_column(Text)
    timestamp: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    # Classification fields
    intent: Mapped[str | None] = mapped_column(String(50), nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    sentiment: Mapped[str | None] = mapped_column(String(20), nullable=True)

    id = synonym("message_id")
    session_id = synonym("conversation_id")
    role = synonym("sender")
    content = synonym("message")
    created_at = synonym("timestamp")

    conversation: Mapped[Conversation] = relationship("Conversation", back_populates="messages")


class KnowledgeArticle(Base):
    """RAG Document and KB source material (formerly KnowledgeArticle)."""
    __tablename__ = "knowledge_base"

    document_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), index=True)
    category: Mapped[str] = mapped_column(String(100), index=True)
    content: Mapped[str] = mapped_column(Text)
    tags: Mapped[List[str]] = mapped_column(ARRAY_TEXT, nullable=True)
    embedding_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    # RAG/Analytics adaptation fields
    summary: Mapped[str] = mapped_column(Text)
    views: Mapped[int] = mapped_column(Integer, default=0)
    helpful_count: Mapped[int] = mapped_column(Integer, default=0)
    unhelpful_count: Mapped[int] = mapped_column(Integer, default=0)

    id = synonym("document_id")
    created_at = synonym("updated_at")


class FAQ(Base):
    """Frequently Asked Questions."""
    __tablename__ = "faq"

    faq_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(100))

    id = synonym("faq_id")


class WorkflowLog(Base):
    """State graph and agent logic executions."""
    __tablename__ = "workflow_logs"

    workflow_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    detected_intent: Mapped[str | None] = mapped_column(String(100), nullable=True)
    selected_workflow: Mapped[str | None] = mapped_column(String(100), nullable=True)
    action_taken: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str | None] = mapped_column(String(30), default="pending")
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    id = synonym("workflow_id")


class ApiLog(Base):
    """External/internal API logs."""
    __tablename__ = "api_logs"

    api_log_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    api_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    request_payload: Mapped[Any] = mapped_column(JSON, nullable=True)
    response_payload: Mapped[Any] = mapped_column(JSON, nullable=True)
    status_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    id = synonym("api_log_id")


class Notification(Base):
    """Customer system notifications."""
    __tablename__ = "notifications"

    notification_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    title: Mapped[str] = mapped_column(String(255))
    message: Mapped[str] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    id = synonym("notification_id")


class Feedback(Base):
    """Customer satisfaction/feedback reports."""
    __tablename__ = "feedback"

    feedback_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("customers.customer_id", ondelete="CASCADE"), index=True, nullable=True
    )
    conversation_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("conversations.conversation_id", ondelete="CASCADE"), index=True, nullable=True
    )
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitted_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    id = synonym("feedback_id")


class AuditLog(Base):
    """Security audit logs."""
    __tablename__ = "audit_logs"

    audit_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    action: Mapped[str] = mapped_column(String(255))
    resource: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    # Legacy fields
    details: Mapped[str] = mapped_column(Text, default="")
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    id = synonym("audit_id")
    timestamp = synonym("created_at")


class ConversationMemory(Base):
    """Contextual memory stored during a conversation session."""
    __tablename__ = "conversation_memory"

    memory_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("conversations.conversation_id", ondelete="CASCADE"), index=True, nullable=True
    )
    key_name: Mapped[str] = mapped_column(String(100))
    value: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime, default=datetime.datetime.utcnow
    )

    id = synonym("memory_id")


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency to get SQLAlchemy async session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    """Initialize database tables, ensure missing columns exist, and seed sample data."""
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception as exc:
        if settings.is_production:
            raise
        logger.warning("Primary database unavailable, falling back to SQLite for local development: %s", exc)
        await _switch_to_sqlite_fallback()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    # Auto-migrate missing columns for SQLite local dev if needed
    try:
        async with engine.begin() as conn:
            from sqlalchemy import text
            await conn.execute(text("ALTER TABLE users ADD COLUMN customer_id INTEGER REFERENCES customers(customer_id) ON DELETE SET NULL"))
    except Exception:
        pass  # Column already exists

    # Seed data
    await seed_initial_data()


async def _switch_to_sqlite_fallback() -> None:
    """Swap the async engine/sessionmaker to a local SQLite database for dev/test bootstrapping."""
    global engine
    engine = create_async_engine(
        "sqlite+aiosqlite:///./backend/nexaassist.db",
        echo=False,
        future=True,
        connect_args={"check_same_thread": False},
    )
    AsyncSessionLocal.configure(bind=engine)


async def seed_initial_data() -> None:
    """Seed 10 sample records for each core entity table if database is empty."""
    async with AsyncSessionLocal() as db:
        from passlib.context import CryptContext
        pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

        # 1. Seed Customer Profiles (10 samples)
        result_cust = await db.execute(select(Customer).limit(1))
        if not result_cust.scalar():
            customers = [
                Customer(full_name="Sarah Connor", email="sarah.connor@cyberdyne.io", company="Cyberdyne Systems", tier="Enterprise", region="North America", priority="Critical priority", preferred_channel="Voice", account_status="Active"),
                Customer(full_name="Tony Stark", email="tony@starkindustries.com", company="Stark Industries", tier="Premium", region="APAC", priority="High priority", preferred_channel="Chat", account_status="Active"),
                Customer(full_name="Bruce Wayne", email="bruce@waynecorp.com", company="Wayne Enterprises", tier="Business", region="Europe", priority="Medium priority", preferred_channel="Email", account_status="Billing dispute pending"),
                Customer(full_name="Peter Parker", email="peter@dailybugle.com", company="Daily Bugle", tier="Standard", region="North America", priority="Low priority", preferred_channel="Chat", account_status="Active"),
                Customer(full_name="Diana Prince", email="diana@themyscira.gov", company="Themyscira Global", tier="Enterprise", region="Europe", priority="Critical priority", preferred_channel="Portal", account_status="Active"),
                Customer(full_name="Clark Kent", email="clark@dailyplanet.com", company="Daily Planet", tier="Business", region="North America", priority="Medium priority", preferred_channel="Email", account_status="Active"),
                Customer(full_name="Natasha Romanoff", email="natasha@shield.gov", company="SHIELD Operations", tier="Premium", region="Global", priority="High priority", preferred_channel="Voice", account_status="Active"),
                Customer(full_name="Arthur Curry", email="arthur@atlantis.org", company="Atlantis Marine", tier="Standard", region="APAC", priority="Low priority", preferred_channel="Portal", account_status="Active"),
                Customer(full_name="Barry Allen", email="barry@centralcitypd.gov", company="STAR Labs", tier="Enterprise", region="North America", priority="High priority", preferred_channel="Chat", account_status="Active"),
                Customer(full_name="Victor Stone", email="victor@cybertech.com", company="Cybertech Dynamics", tier="Premium", region="Global", priority="Critical priority", preferred_channel="Voice", account_status="Active"),
            ]
            db.add_all(customers)
            await db.flush()

        # Load fresh customer references
        custs = (await db.execute(select(Customer).order_by(Customer.customer_id))).scalars().all()

        # 2. Seed Users (10 samples)
        result_user = await db.execute(select(User).limit(1))
        if not result_user.scalar():
            default_pass = pwd_context.hash("admin123")
            cust_pass = pwd_context.hash("customer123")
            users = [
                User(username="admin", hashed_password=default_pass, role="admin"),
                User(username="manager", hashed_password=default_pass, role="manager"),
                User(username="agent", hashed_password=default_pass, role="agent"),
                User(username="customer", hashed_password=cust_pass, role="customer", customer_id=custs[0].customer_id if custs else None),
                User(username="sarah.connor@cyberdyne.io", hashed_password=cust_pass, role="customer", customer_id=custs[0].customer_id if len(custs) > 0 else None),
                User(username="tony@starkindustries.com", hashed_password=cust_pass, role="customer", customer_id=custs[1].customer_id if len(custs) > 1 else None),
                User(username="bruce@waynecorp.com", hashed_password=cust_pass, role="customer", customer_id=custs[2].customer_id if len(custs) > 2 else None),
                User(username="peter@dailybugle.com", hashed_password=cust_pass, role="customer", customer_id=custs[3].customer_id if len(custs) > 3 else None),
                User(username="diana@themyscira.gov", hashed_password=cust_pass, role="customer", customer_id=custs[4].customer_id if len(custs) > 4 else None),
                User(username="barry@centralcitypd.gov", hashed_password=cust_pass, role="customer", customer_id=custs[8].customer_id if len(custs) > 8 else None),
            ]
            db.add_all(users)

        # 3. Seed Products (10 samples)
        result_prod = await db.execute(select(Product).limit(1))
        if not result_prod.scalar():
            products = [
                Product(product_name="NexaHub Gateway", price=299.00, description="Enterprise IoT gateway for sensor telemetry.", stock=150, sku="GATE-100", category="Hardware"),
                Product(product_name="NexaNode Sensor", price=49.00, description="Wireless multi-variable environment sensor.", stock=500, sku="SENS-05", category="Hardware"),
                Product(product_name="NexaLink Cable Pack", price=19.99, description="High-durability shielding connection set.", stock=200, sku="CABL-01", category="Accessories"),
                Product(product_name="NexaCloud Controller", price=599.00, description="Enterprise edge cloud controller.", stock=80, sku="CTRL-200", category="Cloud Hardware"),
                Product(product_name="NexaVision Camera Pro", price=199.00, description="Ultra-HD AI optical surveillance camera.", stock=120, sku="CAM-4K", category="Security"),
                Product(product_name="NexaPower Backup Unit", price=149.00, description="Smart UPS power supply unit.", stock=95, sku="PWR-1000", category="Power"),
                Product(product_name="NexaShield Firewall", price=899.00, description="Next-Gen 10Gbps hardware security appliance.", stock=40, sku="FW-10G", category="Security"),
                Product(product_name="NexaVoice Terminal", price=129.00, description="VoIP streaming AI voice desk console.", stock=210, sku="VOICE-X", category="Voice"),
                Product(product_name="NexaBadge Panel", price=79.00, description="Biometric RFID door access control panel.", stock=160, sku="ID-RFID", category="Security"),
                Product(product_name="NexaBeacon Pro", price=29.00, description="High-precision BLE indoor location beacon.", stock=600, sku="BCN-BLE", category="Hardware"),
            ]
            db.add_all(products)
            await db.flush()

        prods = (await db.execute(select(Product).order_by(Product.product_id))).scalars().all()

        # 4. Seed Support Agents (10 samples)
        result_agents = await db.execute(select(SupportAgent).limit(1))
        if not result_agents.scalar():
            agents = [
                SupportAgent(full_name="Tony Stark", email="tony@starkindustries.com", department="Engineering", role="Lead Architect", availability_status="Available"),
                SupportAgent(full_name="Bruce Wayne", email="bruce@waynecorp.com", department="Billing", role="Financial Lead", availability_status="Available"),
                SupportAgent(full_name="On-Duty Agent", email="agents@nexaassist.com", department="Operations", role="Tier-1 Support", availability_status="Available"),
                SupportAgent(full_name="Elena Rostova", email="elena@nexaassist.com", department="Technical Support", role="Tier-2 Specialist", availability_status="Busy"),
                SupportAgent(full_name="Marcus Vance", email="marcus@nexaassist.com", department="Customer Success", role="CSM Manager", availability_status="Available"),
                SupportAgent(full_name="Samantha Reed", email="samantha@nexaassist.com", department="Network Escalations", role="Senior Engineer", availability_status="Available"),
                SupportAgent(full_name="Alex Mercer", email="alex@nexaassist.com", department="Security & Compliance", role="Security Auditor", availability_status="Away"),
                SupportAgent(full_name="Maya Lin", email="maya@nexaassist.com", department="Hardware Diagnostics", role="Field Specialist", availability_status="Available"),
                SupportAgent(full_name="David Rossi", email="david@nexaassist.com", department="Account Management", role="Account Executive", availability_status="Available"),
                SupportAgent(full_name="Clara Oswald", email="clara@nexaassist.com", department="SLA & Guarantees", role="SLA Specialist", availability_status="Available"),
            ]
            db.add_all(agents)
            await db.flush()

        agents_list = (await db.execute(select(SupportAgent).order_by(SupportAgent.agent_id))).scalars().all()

        # 5. Seed Knowledge Base Articles (10 samples)
        result_kb = await db.execute(select(KnowledgeArticle).limit(1))
        if not result_kb.scalar():
            articles = [
                KnowledgeArticle(
                    title="Enterprise Support & Service Level Agreement (SLA)",
                    category="Support",
                    summary="Outlines resolution targets and guarantees for Enterprise support customers.",
                    content="Our SLA defines response targets based on ticket priority:\n- Priority 1 (Critical): Response in 15 mins, 24/7 coverage, target resolution in 4 hours.\n- Priority 2 (High): Response in 1 hour, business hours coverage, target resolution in 12 hours.\n- Priority 3 (Medium): Response in 4 hours, target resolution in 3 business days.\n- Priority 4 (Low): Response in 8 hours, target resolution in 5 days.",
                    tags=["sla", "priority", "guarantee", "support", "enterprise"]
                ),
                KnowledgeArticle(
                    title="Pricing & Seat Expansion Policies",
                    category="Pricing",
                    summary="Details pricing tiers, custom plans, billing rules, and volume discounts.",
                    content="NexaAssist tier structure:\n- Starter: $29/seat/month.\n- Business: $79/seat/month.\n- Premium: $129/seat/month.\n- Enterprise: Custom pricing over 100 seats, includes dedicated CSM and SLAs.",
                    tags=["pricing", "seat", "expansion", "billing", "enterprise"]
                ),
                KnowledgeArticle(
                    title="Warranty Lookup & Replacement Eligibility",
                    category="Warranty",
                    summary="Steps to qualify hardware replacements and retrieve warranty status.",
                    content="Products are warrantied for 12 months from shipment.\n1. Must possess a valid Order Number.\n2. Hardware must not show physical abuse or liquid exposure.\nPre-paid RMA labels are issued within 24 hours of approval.",
                    tags=["warranty", "replacement", "eligibility", "rma"]
                ),
                KnowledgeArticle(
                    title="MFA Locked & Account Management Troubleshooting",
                    category="Account Management",
                    summary="Actions for locked customer accounts, password resets, and MFA recovery.",
                    content="Accounts lock after 5 failed logins.\n1. Direct user to Password Reset Page.\n2. In case of lost MFA keys, identity verification with supervisor approval is required.",
                    tags=["mfa", "login", "locked", "password", "reset"]
                ),
                KnowledgeArticle(
                    title="Hardware Setup & Firmware Flashing Guide",
                    category="Hardware",
                    summary="Step-by-step flashing procedures for NexaHub Gateway and Sensor Nodes.",
                    content="1. Connect NexaHub to PoE Ethernet port.\n2. Download firmware v2.4 from Portal.\n3. Hold reset pin for 5s to initiate OTA update.",
                    tags=["hardware", "firmware", "flashing", "gateway", "setup"]
                ),
                KnowledgeArticle(
                    title="API Authentication & Webhook Integration",
                    category="Technical Support",
                    summary="Configuring OAuth2 Bearer tokens and configuring event webhooks.",
                    content="Obtain bearer tokens via POST /api/auth/token using client ID and secret. Webhook notifications are delivered over HTTPS with HMAC SHA-256 signatures.",
                    tags=["api", "webhooks", "oauth", "jwt", "integration"]
                ),
                KnowledgeArticle(
                    title="Voice Pipeline Quality & SIP Trunking Setup",
                    category="Voice",
                    summary="Optimizing latency, jitter buffer, and SIP endpoint configuration.",
                    content="Ensure UDP ports 10000-20000 are unblocked. Recommended audio codec is Opus 16kHz for live Whisper speech transcription.",
                    tags=["voice", "sip", "audio", "whisper", "telephony"]
                ),
                KnowledgeArticle(
                    title="Payment Gateway Discrepancy & Refund Process",
                    category="Billing",
                    summary="Procedure for auditing overcharges, wire transfers, and processing refunds.",
                    content="Refund requests submitted within 30 days of invoice date are processed back to original payment method within 3 to 5 business days.",
                    tags=["billing", "refund", "invoice", "payment", "discrepancy"]
                ),
                KnowledgeArticle(
                    title="Data Privacy & GDPR/PCI Compliance Protocols",
                    category="Security",
                    summary="Data encryption standards, zero-retention options, and PCI DSS isolation.",
                    content="All sensitive payload values containing 16-digit PAN identifiers are automatically redacted prior to LLM model routing. Data stored at rest is AES-256 encrypted.",
                    tags=["security", "gdpr", "pci", "privacy", "compliance"]
                ),
                KnowledgeArticle(
                    title="High-Availability Cluster Deployment Best Practices",
                    category="Troubleshooting",
                    summary="Guidelines for multi-node docker-compose high availability clustering.",
                    content="Run minimum 3 backend container replicas behind Nginx load balancer. Use NeonDB PostgreSQL connection pooling and Qdrant cluster replication factor 2.",
                    tags=["docker", "ha", "high-availability", "cluster", "deployment"]
                ),
            ]
            db.add_all(articles)

        # 6. Seed Tickets / Cases (10 samples)
        result_cases = await db.execute(select(Ticket).limit(1))
        if not result_cases.scalar() and custs:
            tickets = [
                Ticket(customer_id=custs[0].customer_id, category="technical_support", priority="Critical", status="escalated", subject="NexaHub Gateway Offline", description="Gateway lost connection after power outage."),
                Ticket(customer_id=custs[1].customer_id, category="billing", priority="High", status="open", subject="Invoice Discrepancy Q3", description="Billing total does not match discounted enterprise contract."),
                Ticket(customer_id=custs[2].customer_id, category="account_management", priority="Medium", status="in_progress", subject="MFA Lockout Recovery", description="Admin locked out after mobile device upgrade."),
                Ticket(customer_id=custs[3].customer_id, category="troubleshooting", priority="Low", status="resolved", subject="Sensor Calibration Query", description="Clarification on temperature sensor calibration offset."),
                Ticket(customer_id=custs[4].customer_id, category="service_requests", priority="Critical", status="escalated", subject="Emergency SLA Dispatch", description="Requesting emergency technician on-site for datacenter 4."),
                Ticket(customer_id=custs[5].customer_id, category="general_inquiries", priority="Medium", status="open", subject="API Rate Limit Increase", description="Requesting quota expansion to 10,000 req/min for black friday."),
                Ticket(customer_id=custs[6].customer_id, category="warranty", priority="High", status="in_progress", subject="RMA Cable Replacement", description="Defective shielding on cable pack order #1007."),
                Ticket(customer_id=custs[7].customer_id, category="general_inquiries", priority="Low", status="resolved", subject="Portal User Additions", description="Adding 5 sub-users to corporate account portal."),
                Ticket(customer_id=custs[8].customer_id, category="technical_support", priority="High", status="open", subject="Firewall Policy Sync Failure", description="NexaShield failed to pull latest rule definition."),
                Ticket(customer_id=custs[9].customer_id, category="troubleshooting", priority="Critical", status="escalated", subject="Voice Terminal Latency Spike", description="Audio degradation reported during live voice call."),
            ]
            if agents_list:
                for i, t in enumerate(tickets):
                    t.assigned_agent = agents_list[i % len(agents_list)].agent_id
            db.add_all(tickets)

        # 7. Seed Orders (10 samples)
        result_order = await db.execute(select(Order).limit(1))
        if not result_order.scalar() and custs and prods:
            orders = [
                Order(customer_id=custs[0].customer_id, product_id=prods[0].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=30), quantity=3, total_amount=prods[0].price * 3, payment_status="Paid", delivery_status="Delivered", tracking_number="TRK-9001-US"),
                Order(customer_id=custs[1].customer_id, product_id=prods[1].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=25), quantity=10, total_amount=prods[1].price * 10, payment_status="Paid", delivery_status="Delivered", tracking_number="TRK-9002-US"),
                Order(customer_id=custs[2].customer_id, product_id=prods[2].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=20), quantity=2, total_amount=prods[2].price * 2, payment_status="Pending", delivery_status="In Transit", tracking_number="TRK-9003-US"),
                Order(customer_id=custs[3].customer_id, product_id=prods[3].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=18), quantity=1, total_amount=prods[3].price, payment_status="Paid", delivery_status="Delivered", tracking_number="TRK-9004-US"),
                Order(customer_id=custs[4].customer_id, product_id=prods[4].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=15), quantity=4, total_amount=prods[4].price * 4, payment_status="Paid", delivery_status="In Transit", tracking_number="TRK-9005-US"),
                Order(customer_id=custs[5].customer_id, product_id=prods[5].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=12), quantity=2, total_amount=prods[5].price * 2, payment_status="Paid", delivery_status="Delivered", tracking_number="TRK-9006-US"),
                Order(customer_id=custs[6].customer_id, product_id=prods[6].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=10), quantity=1, total_amount=prods[6].price, payment_status="Paid", delivery_status="Delivered", tracking_number="TRK-9007-US"),
                Order(customer_id=custs[7].customer_id, product_id=prods[7].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=8), quantity=5, total_amount=prods[7].price * 5, payment_status="Paid", delivery_status="Processing", tracking_number=None),
                Order(customer_id=custs[8].customer_id, product_id=prods[8].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=5), quantity=3, total_amount=prods[8].price * 3, payment_status="Paid", delivery_status="Processing", tracking_number=None),
                Order(customer_id=custs[9].customer_id, product_id=prods[9].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=2), quantity=20, total_amount=prods[9].price * 20, payment_status="Paid", delivery_status="Shipped", tracking_number="TRK-9010-US"),
            ]
            db.add_all(orders)

        # 8. Seed Subscriptions (10 samples)
        result_sub = await db.execute(select(Subscription).limit(1))
        if not result_sub.scalar() and custs:
            subscriptions = [
                Subscription(customer_id=custs[0].customer_id, plan_name="Enterprise VIP Support", renewal_status="Active", amount=999.99, start_date=datetime.date.today() - datetime.timedelta(days=180), expiry_date=datetime.date.today() + datetime.timedelta(days=185)),
                Subscription(customer_id=custs[1].customer_id, plan_name="Premium AI Copilot", renewal_status="Active", amount=299.99, start_date=datetime.date.today() - datetime.timedelta(days=120), expiry_date=datetime.date.today() + datetime.timedelta(days=245)),
                Subscription(customer_id=custs[2].customer_id, plan_name="Business Support", renewal_status="Pending Renewal", amount=79.99, start_date=datetime.date.today() - datetime.timedelta(days=360), expiry_date=datetime.date.today() + datetime.timedelta(days=5)),
                Subscription(customer_id=custs[3].customer_id, plan_name="Starter Care Plan", renewal_status="Active", amount=29.99, start_date=datetime.date.today() - datetime.timedelta(days=60), expiry_date=datetime.date.today() + datetime.timedelta(days=305)),
                Subscription(customer_id=custs[4].customer_id, plan_name="Enterprise Mission Critical", renewal_status="Active", amount=1499.99, start_date=datetime.date.today() - datetime.timedelta(days=210), expiry_date=datetime.date.today() + datetime.timedelta(days=155)),
                Subscription(customer_id=custs[5].customer_id, plan_name="Business Cloud Tier", renewal_status="Active", amount=129.99, start_date=datetime.date.today() - datetime.timedelta(days=90), expiry_date=datetime.date.today() + datetime.timedelta(days=275)),
                Subscription(customer_id=custs[6].customer_id, plan_name="Premium Voice Channel", renewal_status="Active", amount=399.99, start_date=datetime.date.today() - datetime.timedelta(days=45), expiry_date=datetime.date.today() + datetime.timedelta(days=320)),
                Subscription(customer_id=custs[7].customer_id, plan_name="Standard Portal Support", renewal_status="Active", amount=49.99, start_date=datetime.date.today() - datetime.timedelta(days=150), expiry_date=datetime.date.today() + datetime.timedelta(days=215)),
                Subscription(customer_id=custs[8].customer_id, plan_name="Enterprise Tech SLA", renewal_status="Active", amount=899.99, start_date=datetime.date.today() - datetime.timedelta(days=30), expiry_date=datetime.date.today() + datetime.timedelta(days=335)),
                Subscription(customer_id=custs[9].customer_id, plan_name="Premium Edge Hardware Care", renewal_status="Active", amount=249.99, start_date=datetime.date.today() - datetime.timedelta(days=75), expiry_date=datetime.date.today() + datetime.timedelta(days=290)),
            ]
            db.add_all(subscriptions)

        # 9. Seed Warranties (10 samples)
        result_war = await db.execute(select(Warranty).limit(1))
        if not result_war.scalar() and custs and prods:
            warranties = [
                Warranty(customer_id=custs[0].customer_id, product_id=prods[0].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=30), expiry_date=datetime.date.today() + datetime.timedelta(days=335), claim_status="Active"),
                Warranty(customer_id=custs[1].customer_id, product_id=prods[1].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=25), expiry_date=datetime.date.today() + datetime.timedelta(days=340), claim_status="Active"),
                Warranty(customer_id=custs[2].customer_id, product_id=prods[2].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=20), expiry_date=datetime.date.today() + datetime.timedelta(days=345), claim_status="Claim Under Review"),
                Warranty(customer_id=custs[3].customer_id, product_id=prods[3].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=18), expiry_date=datetime.date.today() + datetime.timedelta(days=347), claim_status="Active"),
                Warranty(customer_id=custs[4].customer_id, product_id=prods[4].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=15), expiry_date=datetime.date.today() + datetime.timedelta(days=350), claim_status="Active"),
                Warranty(customer_id=custs[5].customer_id, product_id=prods[5].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=12), expiry_date=datetime.date.today() + datetime.timedelta(days=353), claim_status="Active"),
                Warranty(customer_id=custs[6].customer_id, product_id=prods[6].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=10), expiry_date=datetime.date.today() + datetime.timedelta(days=355), claim_status="RMA Approved"),
                Warranty(customer_id=custs[7].customer_id, product_id=prods[7].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=8), expiry_date=datetime.date.today() + datetime.timedelta(days=357), claim_status="Active"),
                Warranty(customer_id=custs[8].customer_id, product_id=prods[8].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=5), expiry_date=datetime.date.today() + datetime.timedelta(days=360), claim_status="Active"),
                Warranty(customer_id=custs[9].customer_id, product_id=prods[9].product_id, purchase_date=datetime.date.today() - datetime.timedelta(days=2), expiry_date=datetime.date.today() + datetime.timedelta(days=363), claim_status="Active"),
            ]
            db.add_all(warranties)

        # 10. Seed Conversations & Messages (10 sessions)
        result_conv = await db.execute(select(Conversation).limit(1))
        if not result_conv.scalar() and custs:
            for i in range(10):
                c = custs[i % len(custs)]
                conv = Conversation(customer_id=c.customer_id, channel=c.preferred_channel or "Chat", status="open" if i % 2 == 0 else "resolved")
                db.add(conv)
                await db.flush()
                m1 = Message(session_id=conv.id, role="customer", content=f"Hello, I need assistance regarding my account ({c.email}).", intent="general_inquiries", confidence=0.95, sentiment="neutral")
                m2 = Message(session_id=conv.id, role="assistant", content=f"Hello {c.name}! I am happy to assist you with your {c.company} account. How can I help you today?", intent="general_inquiries", confidence=0.98, sentiment="positive")
                db.add_all([m1, m2])

        # 11. Seed FAQs (10 samples)
        result_faq = await db.execute(select(FAQ).limit(1))
        if not result_faq.scalar():
            faqs = [
                FAQ(question="How do I reset my account password?", answer="Go to the login screen and click 'Reset Password' or contact your administrator.", category="Account Management"),
                FAQ(question="What are your Enterprise support SLA hours?", answer="Enterprise support provides 24/7/365 coverage with 15-minute P1 initial response guarantee.", category="Support"),
                FAQ(question="How do I request a hardware RMA label?", answer="Submit a ticket under Warranty with your order number and serial number to generate a pre-paid label.", category="Warranty"),
                FAQ(question="Where can I find API documentation?", answer="API docs are available at http://localhost:8000/docs or via the Developer Portal.", category="Developer"),
                FAQ(question="What codecs are supported for live voice calls?", answer="We support Opus 16kHz, G.711 u-law, and WebRTC audio streams.", category="Voice"),
                FAQ(question="How is seat licensing calculated?", answer="Licensing is billed monthly based on active assigned operator accounts.", category="Pricing"),
                FAQ(question="Can I configure automated email notifications for escalations?", answer="Yes, enable Email Escalations under Settings -> Notifications.", category="Settings"),
                FAQ(question="How does Qdrant vector retrieval work?", answer="Documents are chunked and converted to 768-dim embeddings using text-embedding-004.", category="RAG"),
                FAQ(question="Is PCI payload redaction enabled by default?", answer="Yes, raw credit card and PAN numbers are redacted prior to model prompt construction.", category="Security"),
                FAQ(question="How do I deploy NexaAssist in Docker?", answer="Run 'docker-compose up --build' from the repository root directory.", category="DevOps"),
            ]
            db.add_all(faqs)

        await db.commit()
