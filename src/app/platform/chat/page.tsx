"use client";

import { useMemo, useState } from "react";
import { PlatformShell } from "@/components/platform-shell";
import { nexaApi, type AnalysisResult, type Channel } from "@/lib/api";

const QUICK_PROMPTS = [
  "I need a price quote for the enterprise plan.",
  "My order is delayed and I want a status update.",
  "I forgot my password and MFA is locked.",
  "Please transfer this to a human agent.",
];

export default function ChatPage() {
  const [channel, setChannel] = useState<Channel>("Chat");
  const [customerName, setCustomerName] = useState("Maya Patel");
  const [customerEmail, setCustomerEmail] = useState("maya@northwind.example");
  const [company, setCompany] = useState("Northwind Labs");
  const [tier, setTier] = useState("Enterprise");
  const [region, setRegion] = useState("North America");
  const [composer, setComposer] = useState(QUICK_PROMPTS[0]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<Array<{ role: "assistant" | "customer"; content: string }>>([]);
  const [loading, setLoading] = useState(false);

  const missingFields = useMemo(() => analysis?.missing_fields ?? [], [analysis]);

  async function sendMessage(message = composer) {
    const text = message.trim();
    if (!text || loading) return;
    setLoading(true);
    setHistory((current) => [...current, { role: "customer", content: text }]);
    try {
      const result = await nexaApi.analyze({
        session_id: sessionId,
        customer_name: customerName,
        customer_email: customerEmail,
        company,
        tier,
        region,
        channel,
        text,
        conversation: history.map((turn) => ({ role: turn.role, channel, content: turn.content })),
      });
      setAnalysis(result);
      setSessionId(result.session_id);
      setHistory((current) => [...current, { role: "assistant", content: result.response }]);
      setComposer(result.next_action ? result.next_action : "");
    } catch (error) {
      setHistory((current) => [...current, { role: "assistant", content: error instanceof Error ? error.message : "Unable to reach the backend." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <PlatformShell
      active="/platform/chat"
      title="Chat Operations"
      subtitle="A production-style support console for multi-turn conversation handling, clarifying questions, tool execution, and escalation control."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 20 }}>
        <section className="glass" style={{ borderRadius: 24, padding: 24, minHeight: 680 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginBottom: 20 }}>
            {[
              { label: "Customer", value: customerName, setter: setCustomerName },
              { label: "Email", value: customerEmail, setter: setCustomerEmail },
              { label: "Company", value: company, setter: setCompany },
              { label: "Tier", value: tier, setter: setTier },
            ].map(({ label, value, setter }) => (
              <label key={label} style={{ display: "grid", gap: 6 }}>
                <span style={{ fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)" }}>{label}</span>
                <input
                  className="input"
                  value={value}
                  onChange={(event) => setter(event.target.value)}
                  style={{ padding: "10px 12px", borderRadius: 12 }}
                />
              </label>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
            {(["Chat", "Voice", "Email", "Portal"] as Channel[]).map((entry) => (
              <button
                key={entry}
                onClick={() => setChannel(entry)}
                className={channel === entry ? "btn-primary" : "btn-ghost"}
                style={{ padding: "8px 14px", borderRadius: 999, fontSize: 13 }}
              >
                {entry}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            {QUICK_PROMPTS.map((prompt) => (
              <button key={prompt} className="btn-ghost" onClick={() => setComposer(prompt)} style={{ padding: "8px 12px", borderRadius: 999, fontSize: 12 }}>
                {prompt}
              </button>
            ))}
          </div>

          <textarea
            className="input"
            value={composer}
            onChange={(event) => setComposer(event.target.value)}
            rows={5}
            placeholder="Write the customer message..."
            style={{ width: "100%", borderRadius: 18, padding: 16, resize: "vertical" }}
          />

          <div style={{ display: "flex", gap: 12, marginTop: 14, alignItems: "center" }}>
            <button className="btn-primary" onClick={() => sendMessage()} disabled={loading} style={{ padding: "12px 18px", borderRadius: 14 }}>
              {loading ? "Analyzing..." : "Run Orchestrator"}
            </button>
            <span style={{ color: "rgba(148,163,184,0.65)", fontSize: 13 }}>
              The AI will decide whether to answer, clarify, call a tool, or hand off.
            </span>
          </div>

          <div style={{ marginTop: 20, display: "grid", gap: 12 }}>
            {history.map((message, index) => (
              <div key={`${message.role}-${index}`} className="glass" style={{ padding: 14, borderRadius: 16, background: message.role === "customer" ? "rgba(79,142,247,0.08)" : "rgba(0,212,170,0.08)" }}>
                <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.16em", color: "rgba(148,163,184,0.55)", marginBottom: 6 }}>
                  {message.role}
                </div>
                <div style={{ lineHeight: 1.65, color: "#e2eaf6" }}>{message.content}</div>
              </div>
            ))}
          </div>
        </section>

        <aside style={{ display: "grid", gap: 20 }}>
          <div className="glass" style={{ borderRadius: 24, padding: 24 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 10 }}>Decision Summary</div>
            {analysis ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 6 }}>{analysis.intent_label}</div>
                <div style={{ color: "rgba(148,163,184,0.65)", marginBottom: 10 }}>{analysis.route_label} · {analysis.status_label}</div>
                <div style={{ fontSize: 14, lineHeight: 1.65, color: "rgba(226,234,246,0.92)", marginBottom: 18 }}>{analysis.response}</div>
                <div style={{ display: "grid", gap: 10 }}>
                  <div className="glass" style={{ padding: 12, borderRadius: 14 }}><strong>Confidence:</strong> {Math.round(analysis.confidence * 100)}%</div>
                  <div className="glass" style={{ padding: 12, borderRadius: 14 }}><strong>Next action:</strong> {analysis.next_action}</div>
                  <div className="glass" style={{ padding: 12, borderRadius: 14 }}><strong>Session:</strong> {analysis.session_id}</div>
                  <div className="glass" style={{ padding: 12, borderRadius: 14 }}><strong>Missing fields:</strong> {missingFields.length > 0 ? missingFields.join(", ") : "None"}</div>
                </div>
              </>
            ) : (
              <p style={{ color: "rgba(148,163,184,0.65)", lineHeight: 1.65 }}>Send a message to trigger the LangGraph workflow, knowledge retrieval, and policy gating.</p>
            )}
          </div>

          <div className="glass" style={{ borderRadius: 24, padding: 24 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 10 }}>Customer Context</div>
            <div style={{ display: "grid", gap: 10, fontSize: 14, color: "rgba(226,234,246,0.9)" }}>
              <div>Channel: {channel}</div>
              <div>Tier: {tier}</div>
              <div>Region: {region}</div>
              <div>Company: {company}</div>
              <div>Email: {customerEmail}</div>
            </div>
          </div>
        </aside>
      </div>
    </PlatformShell>
  );
}
