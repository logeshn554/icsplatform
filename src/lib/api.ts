/**
 * NexaAssist API Client
 * Typed wrappers around the FastAPI backend.
 */

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const WS = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export { API, WS };

// ── Types ──────────────────────────────────────────────────────────────────

export type Channel = "Voice" | "Chat" | "Email" | "Portal";

export type Intent =
  | "product_information"
  | "pricing"
  | "subscriptions"
  | "billing"
  | "account_management"
  | "order_tracking"
  | "warranty"
  | "troubleshooting"
  | "service_requests"
  | "technical_support"
  | "general_inquiries"
  | "orders"
  | "subscription"
  | "refund"
  | "complaint"
  | "handoff";

export interface Message {
  id: string;
  role: "assistant" | "customer" | "system";
  channel: Channel;
  content: string;
  intent?: string;
  confidence?: number;
  status?: string;
  timestamp: string;
  audioData?: string; // base64 MP3 for voice responses
}

export interface KnowledgeArticle {
  id?: string;
  title: string;
  category: string;
  summary: string;
  content?: string;
  tags?: string;
  views?: number;
  helpful_count?: number;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  company: string;
  tier: string;
  region: string;
  priority: string;
  preferred_channel: Channel;
  account_state: string;
  open_case?: string;
  cases?: CaseRecord[];
}

export interface AnalysisResult {
  session_id?: string;
  customer_id?: string;
  intent: Intent;
  intent_label: string;
  route_label: string;
  status_label: string;
  confidence: number;
  needs_human: boolean;
  missing_fields: string[];
  knowledge_articles: KnowledgeArticle[];
  response: string;
  next_action: string;
  next_prompt?: string;
  completed_action?: string;
  handoff_summary?: string;
  channel: Channel;
  timestamp: string;
}

export interface CaseRecord {
  id: string;
  case_number: string;
  status: string;
  priority: string;
  intent?: string;
  summary?: string;
  assigned_agent?: string;
  handoff_summary?: string;
  customer?: {
    name: string;
    email: string;
    company: string;
    tier: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface HandoffQueueEntry {
  id: string;
  case_id: string;
  case_number: string;
  priority: string;
  intent?: string;
  handoff_reason?: string;
  context_summary?: string;
  status: string;
  created_at?: string;
  customer?: {
    name: string;
    email: string;
    company: string;
    tier: string;
    region: string;
  };
}

export interface AnalyticsData {
  summary: {
    total_conversations: number;
    total_messages: number;
    total_customers: number;
    resolved: number;
    escalated: number;
    fcr_percent: number;
    escalation_rate: number;
  };
  intent_breakdown: Array<{ intent: string; count: number }>;
  channel_breakdown: Array<{ channel: string; count: number }>;
  case_breakdown: Array<{ status: string; count: number }>;
  recent_cases: Array<{
    case_number: string;
    status: string;
    intent?: string;
    customer_name: string;
    created_at?: string;
  }>;
}

export interface ServiceStatus {
  status: string;
  version: string;
  services: {
    openai: boolean;
    deepgram: boolean;
    elevenlabs: boolean;
    database: boolean;
    resend: boolean;
  };
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
}

export interface UserProfile {
  id: string;
  username: string;
  role: string;
  is_active: boolean;
}

// ── API Client ────────────────────────────────────────────────────────────────

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API ${path}: ${res.status} — ${err}`);
  }
  return res.json() as Promise<T>;
}

export const nexaApi = {
  // ── Health ────────────────────────────────────────────────────────────────
  health(): Promise<ServiceStatus> {
    return apiFetch("/health");
  },

  login(username: string, password: string): Promise<AuthTokenResponse> {
    const body = new URLSearchParams();
    body.set("username", username);
    body.set("password", password);
    return fetch(`${API}/api/auth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }).then(async (res) => {
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    });
  },

  register(username: string, password: string, role = "agent"): Promise<{ ok: boolean; username: string }> {
    return apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password, role }),
    });
  },

  uploadChatFile(file: File): Promise<{ filename: string; size: number; content_preview: string; content: string }> {
    const body = new FormData();
    body.append("file", file);
    
    const headers: Record<string, string> = {};
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    
    return fetch(`${API}/api/chat/upload`, {
      method: "POST",
      headers,
      body,
    }).then(async (res) => {
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    });
  },

  me(): Promise<UserProfile> {
    return apiFetch("/api/auth/me");
  },

  // ── Customers ──────────────────────────────────────────────────────────────
  listCustomers(): Promise<{ customers: CustomerProfile[] }> {
    return apiFetch("/api/customers");
  },

  getDemoCustomers(): Promise<{ customers: CustomerProfile[] }> {
    return apiFetch("/api/demo/customers");
  },

  getCustomer(id: string): Promise<CustomerProfile> {
    return apiFetch(`/api/customers/${id}`);
  },

  createCustomer(data: {
    name: string;
    email: string;
    company?: string;
    tier?: string;
    region?: string;
    preferred_channel?: Channel;
  }): Promise<{ id: string; name: string }> {
    return apiFetch("/api/customers", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  // ── Sessions ───────────────────────────────────────────────────────────────
  createSession(customerId: string, channel: Channel): Promise<{ session_id: string; channel: string }> {
    return apiFetch("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ customer_id: customerId, channel }),
    });
  },

  getMessages(sessionId: string): Promise<{ messages: Message[] }> {
    return apiFetch(`/api/sessions/${sessionId}/messages`);
  },

  // ── Core Analyze ──────────────────────────────────────────────────────────
  analyze(payload: {
    session_id?: string;
    customer_id?: string;
    customer_name: string;
    customer_email?: string;
    company?: string;
    tier?: string;
    region?: string;
    channel: Channel;
    text: string;
    conversation?: Array<{ role: string; channel: string; content: string }>;
  }): Promise<AnalysisResult> {
    return apiFetch("/api/conversations/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  createConversation(payload: { customer_id?: string; customer_email?: string; channel: Channel }): Promise<{ session_id: string; channel: string }> {
    return apiFetch("/api/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // ── Voice ──────────────────────────────────────────────────────────────────
  transcribeAudio(audioBlob: Blob): Promise<{ transcript: string }> {
    const form = new FormData();
    form.append("audio", audioBlob, "recording.webm");
    return fetch(`${API}/api/voice/transcribe`, { method: "POST", body: form }).then((r) => r.json());
  },

  async synthesizeSpeech(text: string): Promise<ArrayBuffer> {
    const res = await fetch(`${API}/api/voice/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error("TTS unavailable");
    return res.arrayBuffer();
  },

  // ── Email ──────────────────────────────────────────────────────────────────
  sendEmail(payload: {
    to_email: string;
    customer_name: string;
    case_number: string;
    message: string;
    email_type: "confirmation" | "escalation" | "resolution";
  }): Promise<{ sent: boolean; ai_reply: string; case_number: string }> {
    return apiFetch("/api/email/send", { method: "POST", body: JSON.stringify(payload) });
  },

  // ── Knowledge Base ────────────────────────────────────────────────────────
  getKnowledge(params?: {
    search?: string;
    category?: string;
    limit?: number;
  }): Promise<{ articles: KnowledgeArticle[] }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.category) qs.set("category", params.category);
    if (params?.limit) qs.set("limit", String(params.limit));
    return apiFetch(`/api/knowledge?${qs.toString()}`);
  },

  uploadKnowledgeArticle(file: File, category = "Support"): Promise<KnowledgeArticle> {
    const form = new FormData();
    form.append("file", file);
    form.append("category", category);
    return fetch(`${API}/api/knowledge/upload`, { method: "POST", body: form }).then(async (res) => {
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    });
  },

  getCategories(): Promise<{ categories: Array<{ name: string; count: number }> }> {
    return apiFetch("/api/knowledge/categories");
  },

  viewArticle(articleId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/api/knowledge/${articleId}/view`, { method: "POST" });
  },

  rateArticle(articleId: string, helpful: boolean): Promise<{ ok: boolean }> {
    return apiFetch("/api/knowledge/rate", {
      method: "POST",
      body: JSON.stringify({ article_id: articleId, helpful }),
    });
  },

  // ── Cases ─────────────────────────────────────────────────────────────────
  listCases(status?: string): Promise<{ cases: CaseRecord[] }> {
    const qs = status ? `?status=${status}` : "";
    return apiFetch(`/api/cases${qs}`);
  },

  updateCase(caseId: string, update: {
    status?: string;
    assigned_agent?: string;
    summary?: string;
  }): Promise<{ ok: boolean }> {
    return apiFetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
  },

  // ── Handoff Queue ─────────────────────────────────────────────────────────
  getHandoffQueue(): Promise<{ queue: HandoffQueueEntry[]; total: number }> {
    return apiFetch("/api/handoff-queue");
  },

  acceptHandoff(queueId: string, agentName: string): Promise<{ ok: boolean; agent_name: string }> {
    return apiFetch(`/api/handoff-queue/${queueId}/accept`, {
      method: "POST",
      body: JSON.stringify({ agent_name: agentName }),
    });
  },

  // ── Analytics ─────────────────────────────────────────────────────────────
  getAnalytics(): Promise<AnalyticsData> {
    return apiFetch("/api/analytics");
  },

  seedAdmin(): Promise<{ ok: boolean; products: number }> {
    return apiFetch("/api/admin/seed", { method: "POST" });
  },
};

// ── WebSocket Chat ────────────────────────────────────────────────────────────

export type WsMessage =
  | { type: "thinking"; message: string }
  | { type: "analysis"; [key: string]: unknown }
  | { type: "audio"; data: string; mime: string }
  | { type: "handoff_accepted"; queue_id: string; agent_name: string }
  | { type: "pong" };

export function createWebSocket(
  sessionId: string,
  onMessage: (msg: WsMessage) => void,
  onClose?: () => void,
): WebSocket {
  const ws = new WebSocket(`${WS}/ws/${sessionId}`);
  ws.onmessage = (e) => {
    try {
      onMessage(JSON.parse(e.data));
    } catch {}
  };
  ws.onclose = () => onClose?.();
  return ws;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export const INTENT_COLORS: Record<string, string> = {
  product_information: "#38bdf8",
  pricing: "#4f8ef7",
  subscriptions: "#00d4aa",
  billing: "#f59e0b",
  account_management: "#ef4444",
  order_tracking: "#38bdf8",
  warranty: "#eab308",
  troubleshooting: "#f97316",
  service_requests: "#10b981",
  technical_support: "#a78bfa",
  general_inquiries: "#6b7280",
  orders: "#38bdf8",
  subscription: "#00d4aa",
  refund: "#f59e0b",
  complaint: "#ef4444",
  handoff: "#f43f5e",
};

export const INTENT_ICONS: Record<string, string> = {
  product_information: "ℹ️",
  pricing: "💰",
  subscriptions: "🔄",
  billing: "🧾",
  account_management: "🔐",
  order_tracking: "📦",
  warranty: "🛡️",
  troubleshooting: "🔧",
  service_requests: "📅",
  technical_support: "🛠️",
  general_inquiries: "💬",
  orders: "📦",
  subscription: "🔄",
  refund: "↩️",
  complaint: "⚠️",
  handoff: "👤",
};

export const CHANNEL_ICONS: Record<string, string> = {
  Voice: "🎙️",
  Chat: "💬",
  Email: "📧",
  Portal: "🌐",
};

export const TIER_COLORS: Record<string, string> = {
  Enterprise: "#a78bfa",
  Premium: "#f59e0b",
  Business: "#38bdf8",
  Starter: "#6ee7b7",
  Standard: "#94a3b8",
};

export const PRIORITY_COLORS: Record<string, string> = {
  "Critical priority": "#ef4444",
  "High priority": "#f97316",
  "Medium priority": "#eab308",
  "Low priority": "#22c55e",
};

export function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}
