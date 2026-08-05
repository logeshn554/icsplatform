"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { nexaApi, type AnalyticsData, INTENT_COLORS, INTENT_ICONS } from "@/lib/api";

function NavBar({ active }: { active: string }) {
  const links = [
    { href: "/", label: "Home", icon: "🏠" },
    { href: "/platform", label: "Command Center", icon: "⚡" },
    { href: "/platform/agents", label: "Agents", icon: "👥" },
    { href: "/platform/analytics", label: "Analytics", icon: "📊" },
    { href: "/platform/knowledge", label: "Knowledge", icon: "📚" },
  ];
  return (
    <nav className="glass-strong" style={{ display: "flex", alignItems: "center", gap: 4, padding: "10px 16px", borderBottom: "1px solid var(--border)", position: "sticky", top: 0, zIndex: 50, flexWrap: "wrap" }}>
      <div className="gradient-text" style={{ fontWeight: 800, fontSize: 16, marginRight: 16 }}>NexaAssist</div>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={`nav-item ${active === l.href ? "active" : ""}`} style={{ fontSize: 13 }}>
          <span>{l.icon}</span>
          <span className="hidden sm:inline">{l.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function StatCard({ label, value, sub, color = "#00d4aa" }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="glass card-hover" style={{ borderRadius: 18, padding: "24px 24px" }}>
      <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.2em", color: "rgba(148,163,184,0.45)", marginBottom: 12 }}>{label}</div>
      <div style={{ fontSize: 40, fontWeight: 800, color, letterSpacing: "-0.02em" }}>{value}</div>
      {sub && <div style={{ fontSize: 13, color: "rgba(148,163,184,0.55)", marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

function BarChart({ data, max, colorFn }: { data: Array<{ label: string; count: number }>; max: number; colorFn?: (label: string) => string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {data.map(({ label, count }) => {
        const pct = max > 0 ? (count / max) * 100 : 0;
        const color = colorFn ? colorFn(label) : "#4f8ef7";
        return (
          <div key={label}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
              <span style={{ color: "#e2eaf6", fontWeight: 500 }}>
                {INTENT_ICONS[label] ?? ""} {label.replace(/_/g, " ")}
              </span>
              <span style={{ color: color, fontWeight: 600 }}>{count}</span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.05)", overflow: "hidden" }}>
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  borderRadius: 4,
                  background: `linear-gradient(90deg, ${color}, ${color}99)`,
                  transition: "width 1s ease",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DonutChart({ data }: { data: Array<{ label: string; count: number; color: string }> }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  if (total === 0) return <div style={{ textAlign: "center", color: "rgba(148,163,184,0.4)", padding: "32px" }}>No data yet</div>;

  const r = 56;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const slices = data.map((d) => {
    const pct = d.count / total;
    const dash = pct * circ;
    const gap = circ - dash;
    const slice = { ...d, dasharray: `${dash} ${gap}`, dashoffset: -offset };
    offset += dash;
    return slice;
  });

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
      <svg width={140} height={140} viewBox="0 0 140 140" style={{ transform: "rotate(-90deg)", flexShrink: 0 }}>
        {slices.map((s, i) => (
          <circle
            key={i}
            cx={70}
            cy={70}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={16}
            strokeDasharray={s.dasharray}
            strokeDashoffset={s.dashoffset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {slices.map((s) => (
          <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: s.color, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: "#e2eaf6" }}>{s.label}</span>
            <span style={{ fontSize: 11, color: "rgba(148,163,184,0.5)", marginLeft: "auto" }}>
              {total > 0 ? Math.round((s.count / total) * 100) : 0}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const CHANNEL_COLORS: Record<string, string> = {
  Voice: "#a78bfa",
  Chat: "#4f8ef7",
  Email: "#f59e0b",
  Portal: "#00d4aa",
};

const STATUS_COLORS: Record<string, string> = {
  open: "#f97316",
  in_progress: "#4f8ef7",
  escalated: "#ef4444",
  resolved: "#00d4aa",
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    nexaApi.getAnalytics()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));

    const interval = setInterval(() => {
      nexaApi.getAnalytics().then(setData).catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const maxIntent = data ? Math.max(...data.intent_breakdown.map((d) => d.count), 1) : 1;

  return (
    <div style={{ minHeight: "100vh" }}>
      <NavBar active="/platform/analytics" />
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "32px 24px" }}>
        
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(148,163,184,0.45)", marginBottom: 6 }}>
            Analytics
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Platform Performance</h1>
          <p style={{ color: "rgba(148,163,184,0.6)", marginTop: 6, fontSize: 14 }}>
            Live metrics from NeonDB — auto-refreshes every 15 seconds
          </p>
        </div>

        {loading ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton" style={{ height: 110, borderRadius: 18 }} />
            ))}
          </div>
        ) : data ? (
          <>
            {/* KPI cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 28 }}>
              <StatCard label="Total Conversations" value={data.summary.total_conversations} sub="All sessions in DB" color="#00d4aa" />
              <StatCard label="Total Messages" value={data.summary.total_messages} sub="Customer + AI turns" color="#4f8ef7" />
              <StatCard label="Customers" value={data.summary.total_customers} sub="Registered profiles" color="#a78bfa" />
              <StatCard label="FCR Rate" value={`${data.summary.fcr_percent}%`} sub="First contact resolution" color="#22c55e" />
              <StatCard label="Escalation Rate" value={`${data.summary.escalation_rate}%`} sub="Routed to human" color="#f59e0b" />
              <StatCard label="Resolved" value={data.summary.resolved} sub="Sessions closed" color="#38bdf8" />
            </div>

            {/* Charts grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20, marginBottom: 24 }}>
              
              {/* Intent breakdown */}
              <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 20 }}>Intent Breakdown</div>
                {data.intent_breakdown.length === 0 ? (
                  <div style={{ textAlign: "center", color: "rgba(148,163,184,0.4)", padding: "32px 0" }}>
                    No intent data yet — start a conversation
                  </div>
                ) : (
                  <BarChart
                    data={data.intent_breakdown.map((d) => ({ label: d.intent, count: d.count }))}
                    max={maxIntent}
                    colorFn={(label) => INTENT_COLORS[label] ?? "#94a3b8"}
                  />
                )}
              </div>

              {/* Channel breakdown */}
              <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 20 }}>Channel Distribution</div>
                {data.channel_breakdown.length === 0 ? (
                  <div style={{ textAlign: "center", color: "rgba(148,163,184,0.4)", padding: "32px 0" }}>No channel data yet</div>
                ) : (
                  <DonutChart
                    data={data.channel_breakdown.map((d) => ({
                      label: d.channel,
                      count: d.count,
                      color: CHANNEL_COLORS[d.channel] ?? "#94a3b8",
                    }))}
                  />
                )}
              </div>

              {/* Case status */}
              <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 20 }}>Case Status</div>
                {data.case_breakdown.length === 0 ? (
                  <div style={{ textAlign: "center", color: "rgba(148,163,184,0.4)", padding: "32px 0" }}>No cases yet</div>
                ) : (
                  <DonutChart
                    data={data.case_breakdown.map((d) => ({
                      label: d.status.replace(/_/g, " "),
                      count: d.count,
                      color: STATUS_COLORS[d.status] ?? "#94a3b8",
                    }))}
                  />
                )}
              </div>
            </div>

            {/* Recent cases */}
            <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 16 }}>Recent Cases</div>
              {data.recent_cases.length === 0 ? (
                <div style={{ textAlign: "center", color: "rgba(148,163,184,0.4)", padding: "24px 0" }}>
                  No cases yet — trigger an escalation from the Command Center
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {data.recent_cases.map((c) => {
                    const intentColor = c.intent ? INTENT_COLORS[c.intent] ?? "#94a3b8" : "#94a3b8";
                    const statusColor = STATUS_COLORS[c.status] ?? "#94a3b8";
                    return (
                      <div
                        key={c.case_number}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 16,
                          padding: "12px 16px",
                          borderRadius: 12,
                          background: "rgba(255,255,255,0.03)",
                          border: "1px solid var(--border)",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 13, minWidth: 100 }}>#{c.case_number}</div>
                        <div style={{ flex: 1, minWidth: 140 }}>
                          <div style={{ fontSize: 13 }}>{c.customer_name}</div>
                        </div>
                        {c.intent && (
                          <span style={{ fontSize: 11, color: intentColor, padding: "2px 8px", borderRadius: 100, background: `${intentColor}15`, border: `1px solid ${intentColor}25` }}>
                            {INTENT_ICONS[c.intent] ?? "📋"} {c.intent.replace(/_/g, " ")}
                          </span>
                        )}
                        <span style={{ fontSize: 11, fontWeight: 600, color: statusColor, padding: "2px 8px", borderRadius: 100, background: `${statusColor}15`, border: `1px solid ${statusColor}25` }}>
                          {c.status.replace(/_/g, " ")}
                        </span>
                        <div style={{ fontSize: 11, color: "rgba(148,163,184,0.45)" }}>
                          {c.created_at ? new Date(c.created_at).toLocaleString() : "—"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="glass" style={{ borderRadius: 20, padding: "60px", textAlign: "center" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📡</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Backend not connected</div>
            <div style={{ color: "rgba(148,163,184,0.6)", fontSize: 14 }}>
              Start the backend with <code style={{ background: "rgba(255,255,255,0.08)", padding: "2px 8px", borderRadius: 6 }}>npm run backend</code> and configure your DATABASE_URL.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
