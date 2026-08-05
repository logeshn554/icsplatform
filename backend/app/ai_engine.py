"""LLM gateway helpers for intent classification, reasoning, and handoff summaries."""
from __future__ import annotations

import json
import httpx
from typing import Any, Optional

from .config import get_settings

settings = get_settings()

class AiEngine:
    def __init__(self) -> None:
        self.api_key = settings.navigate_api_key
        self.base_url = settings.navigate_api_base
        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

    async def _post_chat(self, model: str, messages: list[dict[str, str]], temperature: float = 0.2, response_format: Optional[dict[str, Any]] = None) -> str:
        """Call the OpenAI-compatible chat completions endpoint."""
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature
        }
        if response_format:
            payload["response_format"] = response_format

        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(
                f"{self.base_url}/chat/completions",
                headers=self.headers,
                json=payload
            )
            if res.status_code == 200:
                data = res.json()
                return data["choices"][0]["message"]["content"]
            else:
                raise Exception(f"AI Gateway returned error status {res.status_code}: {res.text}")

    async def classify_intent_and_sentiment(self, text: str) -> dict[str, Any]:
        """Use gpt-4.1-nano for fast classification and sentiment analysis."""
        system_prompt = (
            "You are a fast intent classifier and sentiment analyzer for a customer success platform. "
            "Classify the message into one of these intents: product_information, pricing, subscriptions, billing, account_management, order_tracking, warranty, troubleshooting, service_requests, technical_support, general_inquiries. "
            "Also return sentiment (positive, neutral, negative), detected language, and a confidence score from 0 to 1. "
            "Return only JSON with keys: intent, sentiment, language, confidence."
        )
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Analyze this customer message: \"{text}\""}
        ]
        try:
            res_content = await self._post_chat(
                model=settings.model_secondary,
                messages=messages,
                temperature=0.1,
                response_format={"type": "json_object"}
            )
            return json.loads(res_content)
        except Exception as e:
            print(f"[Secondary LLM Error] {e}")
            # Fallback intent matching
            lower_text = text.lower()
            intent = "general_inquiries"
            if any(term in lower_text for term in ["price", "cost", "quote", "pricing"]):
                intent = "pricing"
            elif any(term in lower_text for term in ["subscription", "plan", "cancel", "renew", "seat", "membership", "tier"]):
                intent = "subscriptions"
            elif any(term in lower_text for term in ["bill", "invoice", "payment", "charge", "card", "receipt", "stripe"]):
                intent = "billing"
            elif any(term in lower_text for term in ["order", "shipment", "shipping", "track", "delivery", "status"]):
                intent = "order_tracking"
            elif any(term in lower_text for term in ["warranty", "replace", "rma", "defect"]):
                intent = "warranty"
            elif any(term in lower_text for term in ["mfa", "password", "login", "account", "locked", "user", "profile"]):
                intent = "account_management"
            elif any(term in lower_text for term in ["book", "schedule", "service request", "appointment", "maintenance", "repair"]):
                intent = "service_requests"
            elif any(term in lower_text for term in ["error", "bug", "broken", "fail", "issue", "crash", "not working", "trouble", "fix"]):
                intent = "troubleshooting"
            elif any(term in lower_text for term in ["api", "integration", "code", "developer", "sdk", "technical", "setup"]):
                intent = "technical_support"
            elif any(term in lower_text for term in ["info", "product", "features", "details", "specification", "manual", "about"]):
                intent = "product_information"
            return {
                "intent": intent,
                "sentiment": "neutral",
                "language": "English",
                "confidence": 0.5
            }

    async def run_reasoning_cycle(
        self,
        customer_msg: str,
        chat_history: list[dict[str, str]],
        customer_profile: dict[str, Any],
        retrieved_knowledge: str,
        open_cases: list[dict[str, Any]]
    ) -> dict[str, Any]:
        """Use gemini-2.5-flash (Primary LLM) for conversational reasoning, tool selection, RAG, and planning."""
        system_prompt = (
            "You are the NexaAssist primary orchestrator powered by gemini-2.5-flash. "
            "Decide whether to answer, ask a clarifying question, run a tool, search knowledge, or escalate to a human.\n\n"
            "Available tools:\n"
            "- Order Status (checks status by order_number OR queries SQL database for customer/system registered orders and order count when asked about orders)\n"
            "- Warranty Lookup (requires serial_number or order_number)\n"
            "- CRM Lookup (requires email)\n"
            "- Pricing Lookup (requires product_name)\n"
            "- Subscription Update (requires customer_id and action)\n"
            "- Password Reset (requires email)\n"
            "- Knowledge Search (requires query)\n\n"
            "Escalate immediately for fraud, chargeback, legal, payment, repeated MFA failure, low confidence, or angry Enterprise customers.\n"
            "Respond only in JSON with keys: thought_process, missing_slots, selected_tool, tool_args, response_text, needs_human_handoff, handoff_reason."
        )

        formatted_history = "\n".join([f"{msg['role']}: {msg['content']}" for msg in chat_history])
        
        user_prompt = (
            f"Customer Profile:\n{json.dumps(customer_profile, indent=2)}\n\n"
            f"Active Support Tickets:\n{json.dumps(open_cases, indent=2)}\n\n"
            f"RAG Context:\n{retrieved_knowledge}\n\n"
            f"Conversation History:\n{formatted_history}\n\n"
            f"New Customer Message: \"{customer_msg}\"\n\n"
            "Perform your reasoning and generate the JSON response."
        )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ]

        try:
            res_content = await self._post_chat(
                model=settings.model_primary,
                messages=messages,
                temperature=0.2,
                response_format={"type": "json_object"}
            )
            return json.loads(res_content)
        except Exception as e:
            print(f"[Primary LLM Error] {e}")
            return {
                "thought_process": "Fallback due to processing error.",
                "missing_slots": [],
                "selected_tool": None,
                "tool_args": None,
                "response_text": "I hit an internal issue while preparing the response. I am routing this to a human specialist.",
                "needs_human_handoff": True,
                "handoff_reason": f"AI Engine Exception: {str(e)}"
            }

    async def generate_handoff_summary(self, chat_history: list[dict[str, str]], reason: str) -> str:
        """Use gemini-2.5-flash to summarize the conversation context for the human agent."""
        system_prompt = (
            "Create a concise, structured handoff summary for a human support agent. "
            "Highlight the customer's problem, actions attempted by the AI, and why escalation was triggered."
        )
        formatted_history = "\n".join([f"{msg['role']}: {msg['content']}" for msg in chat_history])
        user_prompt = f"Escalation Reason: {reason}\n\nChat History:\n{formatted_history}"
        
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ]

        try:
            return await self._post_chat(
                model=settings.model_primary,
                messages=messages,
                temperature=0.3
            )
        except Exception as e:
            return f"Conversation escalated due to: {reason}. Transcript summary failed."
