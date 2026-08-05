"use client";

import { useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform-shell";
import { nexaApi, type CaseRecord, type HandoffQueueEntry } from "@/lib/api";

export default function TicketsPage() {
  const [queue, setQueue] = useState<HandoffQueueEntry[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [agentName, setAgentName] = useState("Agent Smith");
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [queueResponse, casesResponse] = await Promise.all([nexaApi.getHandoffQueue(), nexaApi.listCases(status || undefined)]);
      setQueue(queueResponse.queue);
      setCases(casesResponse.cases);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [status]);

  return (
    <PlatformShell
      active="/platform/tickets"
      title="Ticket Center"
      subtitle="Track escalations, accept handoffs, and move AI-generated cases through resolution."
    >
      <div style={{ display: "grid", gap: 20 }}>
        <section className="glass" style={{ borderRadius: 24, padding: 20, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)" }}>Agent name</span>
            <input className="input" value={agentName} onChange={(event) => setAgentName(event.target.value)} style={{ padding: "10px 12px", borderRadius: 12 }} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)" }}>Case filter</span>
            <select className="input" value={status} onChange={(event) => setStatus(event.target.value)} style={{ padding: "10px 12px", borderRadius: 12 }}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
          <button className="btn-primary" onClick={() => load()} style={{ padding: "12px 18px", borderRadius: 14, alignSelf: "end" }}>Refresh</button>
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 14 }}>Handoff Queue</div>
          <div style={{ display: "grid", gap: 12 }}>
            {loading ? (
              <div className="skeleton" style={{ height: 120, borderRadius: 18 }} />
            ) : queue.length === 0 ? (
              <div style={{ color: "rgba(148,163,184,0.65)" }}>No waiting handoffs.</div>
            ) : (
              queue.map((entry) => (
                <div key={entry.id} className="glass" style={{ borderRadius: 18, padding: 16, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <strong>Case #{entry.case_number}</strong>
                    <span>{entry.status}</span>
                  </div>
                  <div style={{ color: "rgba(148,163,184,0.7)" }}>{entry.handoff_reason}</div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <span>Customer: {entry.customer?.name}</span>
                    <span>Company: {entry.customer?.company}</span>
                    <span>Priority: {entry.priority}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 14 }}>Cases</div>
          <div style={{ display: "grid", gap: 12 }}>
            {loading ? (
              <div className="skeleton" style={{ height: 120, borderRadius: 18 }} />
            ) : cases.length === 0 ? (
              <div style={{ color: "rgba(148,163,184,0.65)" }}>No cases available.</div>
            ) : (
              cases.map((ticket) => (
                <div key={ticket.id} className="glass" style={{ borderRadius: 18, padding: 16, display: "grid", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <strong>#{ticket.case_number}</strong>
                    <span>{ticket.status}</span>
                  </div>
                  <div>{ticket.summary}</div>
                  <div style={{ color: "rgba(148,163,184,0.65)", fontSize: 13 }}>{ticket.customer?.name} · {ticket.customer?.company}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </PlatformShell>
  );
}
