"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  INTENT_COLORS,
  INTENT_ICONS,
  PRIORITY_COLORS,
  formatDate,
  nexaApi,
  type HandoffQueueEntry,
  type CaseRecord,
} from "@/lib/api";

function NavBar({ active }: { active: string }) {
  const links = [
    { href: "/", label: "Home", icon: "🏠" },
    { href: "/platform", label: "Command Center", icon: "⚡" },
    { href: "/platform/agents", label: "Agents", icon: "👥" },
    { href: "/platform/analytics", label: "Analytics", icon: "📊" },
    { href: "/platform/knowledge", label: "Knowledge", icon: "📚" },
  ];
  return (
    <nav
      className="glass-strong"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "10px 16px",
        borderBottom: "1px solid var(--border)",
        position: "sticky",
        top: 0,
        zIndex: 50,
        flexWrap: "wrap",
      }}
    >
      <div className="gradient-text" style={{ fontWeight: 800, fontSize: 16, marginRight: 16 }}>
        NexaAssist
      </div>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={`nav-item ${active === l.href ? "active" : ""}`} style={{ fontSize: 13 }}>
          <span>{l.icon}</span>
          <span className="hidden sm:inline">{l.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function priorityBadge(priority: string) {
  const color = PRIORITY_COLORS[`${priority.charAt(0).toUpperCase()}${priority.slice(1)} priority`] ?? PRIORITY_COLORS[priority] ?? "#94a3b8";
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 100,
        background: `${color}18`,
        color: color,
        border: `1px solid ${color}30`,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
      }}
    >
      {priority}
    </span>
  );
}

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    waiting: "#f59e0b",
    accepted: "#4f8ef7",
    open: "#f97316",
    in_progress: "#4f8ef7",
    escalated: "#ef4444",
    resolved: "#00d4aa",
  };
  const color = colors[status] ?? "#94a3b8";
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        padding: "3px 10px",
        borderRadius: 100,
        background: `${color}15`,
        color: color,
        border: `1px solid ${color}25`,
      }}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export default function AgentsPage() {
  const [queue, setQueue] = useState<HandoffQueueEntry[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [agentName, setAgentName] = useState("Agent Smith");
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [tab, setTab] = useState<"queue" | "cases">("queue");
  const [filterStatus, setFilterStatus] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [qData, cData] = await Promise.all([
        nexaApi.getHandoffQueue(),
        nexaApi.listCases(filterStatus || undefined),
      ]);
      setQueue(qData.queue);
      setCases(cData.cases);
    } catch {
      // Backend not running — show empty state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filterStatus]);

  async function acceptHandoff(queueId: string) {
    setAcceptingId(queueId);
    try {
      await nexaApi.acceptHandoff(queueId, agentName);
      await load();
    } catch {}
    setAcceptingId(null);
  }

  async function updateCaseStatus(caseId: string, status: string) {
    try {
      await nexaApi.updateCase(caseId, { status });
      await load();
    } catch {}
  }

  return (
    <div style={{ minHeight: "100vh" }}>
      <NavBar active="/platform/agents" />
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "32px 24px" }}>
        
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32, flexWrap: "wrap", gap: 16 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(148,163,184,0.45)", marginBottom: 6 }}>
              Agent Dashboard
            </div>
            <h1 style={{ fontSize: 28, fontWeight: 700 }}>Human Agent Queue</h1>
            <p style={{ color: "rgba(148,163,184,0.65)", marginTop: 6, fontSize: 14 }}>
              Live escalations from AI triage — {queue.filter((q) => q.status === "waiting").length} waiting
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              className="input"
              style={{ padding: "8px 14px", borderRadius: 10, fontSize: 13, width: 180 }}
              placeholder="Your name"
            />
            <button onClick={load} className="btn-ghost" style={{ padding: "8px 16px", borderRadius: 10, fontSize: 13 }}>
              ↻ Refresh
            </button>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 16, marginBottom: 28 }}>
          {[
            { label: "Waiting", value: queue.filter((q) => q.status === "waiting").length, color: "#f59e0b" },
            { label: "Accepted", value: queue.filter((q) => q.status === "accepted").length, color: "#4f8ef7" },
            { label: "Total Cases", value: cases.length, color: "#a78bfa" },
            { label: "Resolved", value: cases.filter((c) => c.status === "resolved").length, color: "#00d4aa" },
            { label: "Escalated", value: cases.filter((c) => c.status === "escalated").length, color: "#ef4444" },
          ].map((s) => (
            <div
              key={s.label}
              className="glass"
              style={{ borderRadius: 16, padding: "20px 20px", textAlign: "center" }}
            >
              <div style={{ fontSize: 32, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 12, color: "rgba(148,163,184,0.6)", marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 4, marginBottom: 20 }}>
          {[
            { key: "queue", label: `Handoff Queue (${queue.length})` },
            { key: "cases", label: `All Cases (${cases.length})` },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as "queue" | "cases")}
              style={{
                padding: "8px 20px",
                borderRadius: 10,
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
                background: tab === t.key ? "rgba(0,212,170,0.12)" : "rgba(255,255,255,0.04)",
                border: `1px solid ${tab === t.key ? "rgba(0,212,170,0.3)" : "var(--border)"}`,
                color: tab === t.key ? "#00d4aa" : "rgba(148,163,184,0.7)",
                transition: "all 0.2s",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Queue Tab */}
        {tab === "queue" && (
          <div>
            {loading ? (
              <div style={{ display: "grid", gap: 12 }}>
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 120, borderRadius: 16 }} />
                ))}
              </div>
            ) : queue.length === 0 ? (
              <div
                className="glass"
                style={{ borderRadius: 20, padding: "60px 40px", textAlign: "center" }}
              >
                <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Queue is clear</div>
                <div style={{ color: "rgba(148,163,184,0.6)", fontSize: 14 }}>
                  No escalations waiting. The AI is handling everything autonomously.
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {queue.map((entry) => {
                  const intentColor = entry.intent ? INTENT_COLORS[entry.intent] ?? "#94a3b8" : "#94a3b8";
                  const elapsed = entry.created_at
                    ? Math.round((Date.now() - new Date(entry.created_at).getTime()) / 60000)
                    : 0;
                  return (
                    <div
                      key={entry.id}
                      className="glass card-hover"
                      style={{ borderRadius: 18, padding: "20px 24px" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
                        <div style={{ flex: 1, minWidth: 200 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                            <div style={{ width: 8, height: 8, borderRadius: "50%", background: entry.status === "waiting" ? "#f59e0b" : "#4f8ef7", flexShrink: 0, boxShadow: `0 0 6px ${entry.status === "waiting" ? "rgba(245,158,11,0.6)" : "rgba(79,142,247,0.6)"}` }} />
                            <span style={{ fontWeight: 700, fontSize: 15 }}>Case #{entry.case_number}</span>
                            {priorityBadge(entry.priority)}
                            {statusBadge(entry.status)}
                            {entry.intent && (
                              <span style={{ fontSize: 11, color: intentColor }}>
                                {INTENT_ICONS[entry.intent] ?? "📋"} {entry.intent.replace(/_/g, " ")}
                              </span>
                            )}
                          </div>
                          {entry.customer && (
                            <div style={{ marginBottom: 8 }}>
                              <span style={{ fontWeight: 600, fontSize: 14 }}>{entry.customer.name}</span>
                              <span style={{ color: "rgba(148,163,184,0.6)", fontSize: 13 }}> · {entry.customer.company} · {entry.customer.tier}</span>
                            </div>
                          )}
                          <div style={{ fontSize: 13, color: "rgba(148,163,184,0.7)", lineHeight: 1.5, maxWidth: 600 }}>
                            <strong style={{ color: "rgba(148,163,184,0.9)" }}>Reason:</strong> {entry.handoff_reason}
                          </div>
                          {entry.context_summary && (
                            <details style={{ marginTop: 10 }}>
                              <summary style={{ fontSize: 12, color: "#4f8ef7", cursor: "pointer" }}>
                                View AI context summary
                              </summary>
                              <div
                                style={{
                                  marginTop: 8,
                                  padding: "12px",
                                  background: "rgba(79,142,247,0.05)",
                                  border: "1px solid rgba(79,142,247,0.15)",
                                  borderRadius: 10,
                                  fontSize: 12,
                                  color: "rgba(148,163,184,0.8)",
                                  lineHeight: 1.6,
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {entry.context_summary}
                              </div>
                            </details>
                          )}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end", flexShrink: 0 }}>
                          <div style={{ fontSize: 12, color: "#f59e0b" }}>
                            ⏱ {elapsed}m ago
                          </div>
                          {entry.status === "waiting" ? (
                            <button
                              onClick={() => acceptHandoff(entry.id)}
                              disabled={acceptingId === entry.id}
                              className="btn-primary"
                              style={{ padding: "8px 20px", borderRadius: 10, fontSize: 13, cursor: acceptingId === entry.id ? "not-allowed" : "pointer" }}
                            >
                              {acceptingId === entry.id ? "Accepting…" : "Accept Case"}
                            </button>
                          ) : (
                            <span style={{ fontSize: 12, color: "#4f8ef7" }}>
                              ✓ Accepted
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Cases Tab */}
        {tab === "cases" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
              {["", "open", "in_progress", "escalated", "resolved"].map((s) => (
                <button
                  key={s}
                  onClick={() => setFilterStatus(s)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 100,
                    fontSize: 12,
                    cursor: "pointer",
                    background: filterStatus === s ? "rgba(79,142,247,0.12)" : "rgba(255,255,255,0.04)",
                    border: `1px solid ${filterStatus === s ? "rgba(79,142,247,0.3)" : "var(--border)"}`,
                    color: filterStatus === s ? "#4f8ef7" : "rgba(148,163,184,0.7)",
                    transition: "all 0.2s",
                  }}
                >
                  {s || "All"}
                </button>
              ))}
            </div>

            {loading ? (
              <div style={{ display: "grid", gap: 10 }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 80, borderRadius: 14 }} />
                ))}
              </div>
            ) : cases.length === 0 ? (
              <div className="glass" style={{ borderRadius: 20, padding: "48px", textAlign: "center" }}>
                <div style={{ fontSize: 32 }}>📭</div>
                <div style={{ marginTop: 12, color: "rgba(148,163,184,0.6)" }}>No cases found</div>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {cases.map((c) => {
                  const intentColor = c.intent ? INTENT_COLORS[c.intent] ?? "#94a3b8" : "#94a3b8";
                  return (
                    <div
                      key={c.id}
                      className="glass card-hover"
                      style={{ borderRadius: 14, padding: "16px 20px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}
                    >
                      <div style={{ minWidth: 100 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>#{c.case_number}</div>
                        <div style={{ fontSize: 11, color: "rgba(148,163,184,0.5)", marginTop: 2 }}>
                          {c.created_at ? formatDate(c.created_at) : "—"}
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: 160 }}>
                        <div style={{ fontWeight: 500, fontSize: 13 }}>{c.customer?.name ?? "Unknown"}</div>
                        <div style={{ fontSize: 12, color: "rgba(148,163,184,0.55)" }}>{c.customer?.company} · {c.customer?.tier}</div>
                      </div>
                      {c.intent && (
                        <span style={{ fontSize: 11, color: intentColor, padding: "3px 10px", borderRadius: 100, background: `${intentColor}15`, border: `1px solid ${intentColor}25` }}>
                          {INTENT_ICONS[c.intent]} {c.intent.replace(/_/g, " ")}
                        </span>
                      )}
                      {statusBadge(c.status)}
                      {c.assigned_agent && (
                        <span style={{ fontSize: 11, color: "rgba(148,163,184,0.6)" }}>👤 {c.assigned_agent}</span>
                      )}
                      <div style={{ display: "flex", gap: 6 }}>
                        {c.status !== "resolved" && (
                          <button
                            onClick={() => updateCaseStatus(c.id, "resolved")}
                            style={{
                              fontSize: 11,
                              padding: "5px 12px",
                              borderRadius: 8,
                              cursor: "pointer",
                              background: "rgba(0,212,170,0.1)",
                              border: "1px solid rgba(0,212,170,0.25)",
                              color: "#00d4aa",
                            }}
                          >
                            ✓ Resolve
                          </button>
                        )}
                        {c.status === "escalated" && (
                          <button
                            onClick={() => updateCaseStatus(c.id, "in_progress")}
                            style={{
                              fontSize: 11,
                              padding: "5px 12px",
                              borderRadius: 8,
                              cursor: "pointer",
                              background: "rgba(79,142,247,0.1)",
                              border: "1px solid rgba(79,142,247,0.25)",
                              color: "#4f8ef7",
                            }}
                          >
                            Pick Up
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
