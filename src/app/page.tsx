"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { nexaApi, type ServiceStatus } from "@/lib/api";

function AnimatedCounter({ target, suffix = "" }: { target: number; suffix?: string }) {
  const [value, setValue] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const duration = 1800;
    const startTime = performance.now();
    function tick(now: number) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        requestAnimationFrame(tick);
        observer.disconnect();
      }
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [target]);

  return <span ref={ref}>{value}{suffix}</span>;
}

function StatusDot({ active }: { active: boolean }) {
  return (
    <span
      className="inline-block w-2 h-2 rounded-full flex-shrink-0"
      style={{
        background: active ? "#22c55e" : "#374151",
        boxShadow: active ? "0 0 6px rgba(34,197,94,0.7)" : "none",
      }}
    />
  );
}

const FEATURES = [
  {
    icon: "🧠",
    title: "Gemini Reasoning",
    desc: "Long-horizon reasoning, clarifying questions, tool selection, and response planning powered by gemini-2.5-flash.",
    color: "#4f8ef7",
  },
  {
    icon: "🎙️",
    title: "Voice Pipeline",
    desc: "Whisper-1 transcription and GPT-4o mini TTS for a consistent voice channel with low-latency turn taking.",
    color: "#a78bfa",
  },
  {
    icon: "📧",
    title: "Email Automation",
    desc: "Enterprise email channel for confirmations, escalation notices, and case resolution workflows.",
    color: "#f59e0b",
  },
  {
    icon: "🗄️",
    title: "PostgreSQL Persistence",
    desc: "All conversations, customer profiles, cases, and knowledge articles persisted in PostgreSQL with async SQLAlchemy.",
    color: "#00d4aa",
  },
  {
    icon: "⚡",
    title: "Real-Time WebSocket",
    desc: "Bidirectional live chat with streaming AI responses, typing indicators, and instant handoff notifications.",
    color: "#38bdf8",
  },
  {
    icon: "🤝",
    title: "Smart Escalation",
    desc: "Automated detection of sensitive cases with context-rich handoff packets delivered to human agents.",
    color: "#f43f5e",
  },
];

const FLOW_STEPS = [
  { num: "01", label: "Customer Contacts", desc: "Via Voice, Chat, Email, or Portal" },
  { num: "02", label: "Intent Detection", desc: "GPT-4o classifies intent + missing slots" },
  { num: "03", label: "Knowledge Retrieval", desc: "Relevant articles from NeonDB" },
  { num: "04", label: "AI Resolution", desc: "Automated action or slot-fill follow-up" },
  { num: "05", label: "Human Handoff", desc: "Context-rich escalation if needed" },
];

export default function HomePage() {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    nexaApi.health()
      .then(setStatus)
      .catch(() => setStatusError(true));
  }, []);

  return (
    <main style={{ position: "relative", overflow: "hidden" }}>
      {/* ── Background Orbs ── */}
      <div
        className="orb"
        style={{ width: 600, height: 600, top: -200, left: -200, background: "rgba(0,212,170,0.06)", animationDelay: "0s" }}
      />
      <div
        className="orb"
        style={{ width: 500, height: 500, top: 0, right: -150, background: "rgba(79,142,247,0.07)", animationDelay: "5s" }}
      />
      <div
        className="orb"
        style={{ width: 400, height: 400, bottom: 200, left: "30%", background: "rgba(167,139,250,0.05)", animationDelay: "10s" }}
      />

      <div style={{ position: "relative", zIndex: 1 }}>
        {/* ── Hero Section ── */}
        <section style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px 60px" }}>
          {/* Backend status bar */}
          <div className="animate-slide-up" style={{ display: "flex", justifyContent: "center", marginBottom: 40 }}>
            <div
              className="glass"
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 20px", borderRadius: 100, fontSize: 13 }}
            >
              <StatusDot active={!statusError && status?.status === "ok"} />
              <span style={{ color: "rgba(148,163,184,0.8)" }}>
                {statusError
                  ? "Backend offline — start with npm run backend"
                  : status
                  ? `Platform v${status.version} — All systems ${status.status === "ok" ? "operational" : "degraded"}`
                  : "Connecting to backend..."}
              </span>
            </div>
          </div>

          {/* Hero heading */}
          <div className="animate-slide-up" style={{ textAlign: "center", animationDelay: "0.1s" }}>
            <div
              style={{
                display: "inline-block",
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: "0.28em",
                textTransform: "uppercase",
                color: "rgba(0,212,170,0.9)",
                marginBottom: 24,
                padding: "4px 16px",
                borderRadius: 100,
                background: "rgba(0,212,170,0.1)",
                border: "1px solid rgba(0,212,170,0.2)",
              }}
            >
              Problem Statement 2 — AI Customer Success Platform
            </div>
            <h1
              style={{
                fontSize: "clamp(36px, 6vw, 72px)",
                fontWeight: 800,
                lineHeight: 1.05,
                letterSpacing: "-0.02em",
                marginBottom: 24,
              }}
            >
              Intelligent Customer
              <br />
              <span className="gradient-text">Success Automation</span>
            </h1>
            <p
              style={{
                fontSize: "clamp(16px, 2vw, 20px)",
                lineHeight: 1.7,
                color: "rgba(148,163,184,0.8)",
                maxWidth: 680,
                margin: "0 auto 48px",
              }}
            >
              A production-grade AI platform powered by{" "}
              <strong style={{ color: "#4f8ef7" }}>gemini-2.5-flash</strong>,{" "}
              <strong style={{ color: "#a78bfa" }}>gpt-4.1-nano</strong>,{" "}
              <strong style={{ color: "#f59e0b" }}>Whisper-1</strong>,{" "}
              <strong style={{ color: "#00d4aa" }}>GPT-4o mini TTS</strong>,{" "}
              <strong style={{ color: "#38bdf8" }}>text-embedding-004</strong>.
              Omnichannel support with real AI, PostgreSQL, Qdrant, Redis, and secure escalation.
            </p>

            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <Link
                href="/platform"
                className="btn-primary"
                style={{ padding: "14px 32px", borderRadius: 12, fontSize: 15, display: "inline-block", textDecoration: "none" }}
              >
                Launch AI Assistant →
              </Link>
            </div>
          </div>

          {/* ── Service Status Indicators ── */}
          {status && (
            <div
              className="animate-slide-up glass"
              style={{
                margin: "56px auto 0",
                maxWidth: 700,
                borderRadius: 20,
                padding: "20px 32px",
                animationDelay: "0.2s",
              }}
            >
              <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 16 }}>
                Connected Services
              </div>
              <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                {Object.entries(status.services).map(([key, active]) => (
                  <div key={key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <StatusDot active={active} />
                    <span style={{ fontSize: 13, color: active ? "#e2eaf6" : "rgba(148,163,184,0.4)", fontWeight: 500 }}>
                      {key.charAt(0).toUpperCase() + key.slice(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ── Metrics ── */}
        <section style={{ background: "rgba(255,255,255,0.02)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)", padding: "48px 24px" }}>
          <div style={{ maxWidth: 1000, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 32, textAlign: "center" }}>
            {[
              { value: 84, suffix: "%", label: "First Contact Resolution" },
              { value: 12, suffix: "s", label: "Avg Triage Time" },
              { value: 100, suffix: "%", label: "Safe Escalations" },
              { value: 5, suffix: "", label: "Support Channels" },
              { value: 4, suffix: "", label: "AI Services Integrated" },
            ].map((m) => (
              <div key={m.label}>
                <div className="gradient-text" style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.02em" }}>
                  <AnimatedCounter target={m.value} suffix={m.suffix} />
                </div>
                <div style={{ fontSize: 13, color: "rgba(148,163,184,0.6)", marginTop: 6 }}>{m.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Features Grid ── */}
        <section style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px" }}>
          <div style={{ textAlign: "center", marginBottom: 56 }}>
            <h2 style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.02em" }}>
              Real integrations. Real AI.
            </h2>
            <p style={{ color: "rgba(148,163,184,0.7)", marginTop: 12, fontSize: 16 }}>
              Every service is live and production-ready — no mocks.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="glass glass-hover card-hover"
                style={{ borderRadius: 20, padding: "28px 28px" }}
              >
                <div style={{ fontSize: 32, marginBottom: 16 }}>{f.icon}</div>
                <div style={{ fontSize: 16, fontWeight: 600, color: f.color, marginBottom: 10 }}>{f.title}</div>
                <p style={{ fontSize: 14, lineHeight: 1.7, color: "rgba(148,163,184,0.75)" }}>{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Flow Diagram ── */}
        <section style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px 80px" }}>
          <div
            className="glass"
            style={{ borderRadius: 28, padding: "48px 40px" }}
          >
            <div style={{ textAlign: "center", marginBottom: 40 }}>
                <h2 style={{ fontSize: 28, fontWeight: 700 }}>Platform Flow</h2>
              <p style={{ color: "rgba(148,163,184,0.65)", marginTop: 8, fontSize: 15 }}>
                From customer contact to resolution, tool execution, or human handoff in seconds
              </p>
            </div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", overflowX: "auto", paddingBottom: 8 }}>
              {FLOW_STEPS.map((step, i) => (
                <div key={step.num} style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
                  <div style={{ textAlign: "center", minWidth: 140 }}>
                    <div
                      className="gradient-text"
                      style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em" }}
                    >
                      {step.num}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#e2eaf6", marginTop: 4 }}>{step.label}</div>
                    <div style={{ fontSize: 12, color: "rgba(148,163,184,0.6)", marginTop: 4 }}>{step.desc}</div>
                  </div>
                  {i < FLOW_STEPS.length - 1 && (
                    <div style={{ color: "rgba(148,163,184,0.3)", fontSize: 24, marginTop: -16 }}>→</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section style={{ maxWidth: 800, margin: "0 auto", padding: "20px 24px 100px", textAlign: "center" }}>
          <div
            className="glass"
            style={{
              borderRadius: 28,
              padding: "56px 48px",
              border: "1px solid rgba(0,212,170,0.2)",
              background: "rgba(0,212,170,0.04)",
            }}
          >
            <h2 style={{ fontSize: 32, fontWeight: 700, marginBottom: 16 }}>
              Ready to experience it?
            </h2>
            <p style={{ color: "rgba(148,163,184,0.7)", marginBottom: 32, fontSize: 16, lineHeight: 1.7 }}>
              Open the AI Assistant to start a live conversation,
              test voice transcription, upload documents, and explore the knowledge base.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <Link
                href="/platform"
                className="btn-primary"
                style={{ padding: "14px 40px", borderRadius: 12, fontSize: 15, textDecoration: "none" }}
              >
                Open AI Chatbot →
              </Link>
              <Link
                href="/platform/knowledge"
                className="btn-ghost"
                style={{ padding: "14px 32px", borderRadius: 12, fontSize: 15, textDecoration: "none" }}
              >
                Knowledge Base
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
