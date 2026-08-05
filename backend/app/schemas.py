"""Shared API schemas for the customer success platform."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, EmailStr, Field


Channel = Literal["Chat", "Voice", "Email", "Portal"]
Intent = Literal[
    "product_information",
    "pricing",
    "subscriptions",
    "billing",
    "account_management",
    "order_tracking",
    "warranty",
    "troubleshooting",
    "service_requests",
    "technical_support",
    "general_inquiries",
    "orders",
    "subscription",
    "refund",
    "complaint",
    "handoff",
]


class SessionCreate(BaseModel):
    customer_id: Optional[str] = None
    customer_email: Optional[str] = None
    channel: Channel = "Chat"


class ConversationTurn(BaseModel):
    role: Literal["assistant", "customer", "system"]
    content: str
    channel: Optional[Channel] = None
    timestamp: Optional[str] = None


class AnalyzePayload(BaseModel):
    session_id: Optional[str] = None
    customer_id: Optional[str] = None
    customer_name: str
    customer_email: Optional[str] = None
    company: Optional[str] = None
    tier: Optional[str] = None
    region: Optional[str] = None
    channel: Channel = "Chat"
    text: str = Field(min_length=1)
    conversation: list[ConversationTurn] = Field(default_factory=list)


class AnalyzeResult(BaseModel):
    session_id: str
    intent: str
    intent_label: str
    route_label: str
    status_label: str
    confidence: float
    needs_human: bool
    missing_fields: list[str]
    knowledge_articles: list[dict[str, Any]]
    response: str
    next_action: str
    channel: Channel
    timestamp: str


class AuthTokenRequest(BaseModel):
    username: str
    password: str


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


class UserProfile(BaseModel):
    id: str
    username: str
    role: str
    is_active: bool


class KnowledgeArticleIn(BaseModel):
    title: str
    category: str
    summary: str
    content: str
    tags: str | None = None


class KnowledgeArticleOut(KnowledgeArticleIn):
    id: str
    views: int = 0
    helpful_count: int = 0
    unhelpful_count: int = 0


class TicketPatch(BaseModel):
    status: Optional[str] = None
    assigned_agent: Optional[str] = None
    summary: Optional[str] = None


class HandoffAcceptRequest(BaseModel):
    agent_name: str


class VoiceTranscriptResponse(BaseModel):
    transcript: str


class TextToSpeechRequest(BaseModel):
    text: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    timestamp: datetime
    services: dict[str, bool]
