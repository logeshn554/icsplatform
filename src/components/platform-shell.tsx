"use client";

import Link from "next/link";
import { ReactNode } from "react";

const LINKS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/platform", label: "Dashboard", icon: "⚡" },
  { href: "/platform/chat", label: "Chat", icon: "💬" },
  { href: "/platform/voice", label: "Voice Call", icon: "🎙️" },
  { href: "/platform/knowledge", label: "Knowledge Base", icon: "📚" },
  { href: "/platform/tickets", label: "Ticket Center", icon: "🎫" },
  { href: "/platform/admin", label: "Admin", icon: "🛠️" },
  { href: "/platform/settings", label: "Settings", icon: "⚙️" },
];

export function PlatformShell({ active, title, subtitle, children }: { active: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh" }}>
      <header className="glass-strong" style={{ position: "sticky", top: 0, zIndex: 50, borderBottom: "1px solid var(--border)" }}>
        <div style={{ maxWidth: 1440, margin: "0 auto", padding: "14px 20px", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <div className="gradient-text" style={{ fontWeight: 800, letterSpacing: "-0.02em", marginRight: 8 }}>
            NexaAssist
          </div>
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-item ${active === link.href ? "active" : ""}`}
              style={{ fontSize: 13 }}
            >
              <span>{link.icon}</span>
              <span>{link.label}</span>
            </Link>
          ))}
        </div>
      </header>

      <main style={{ maxWidth: 1440, margin: "0 auto", padding: "28px 20px 72px" }}>
        <section style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(148,163,184,0.45)", marginBottom: 8 }}>
            {title}
          </div>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 800, letterSpacing: "-0.03em", marginBottom: 8 }}>
            {title}
          </h1>
          {subtitle && <p style={{ color: "rgba(148,163,184,0.68)", maxWidth: 760, lineHeight: 1.6 }}>{subtitle}</p>}
        </section>
        {children}
      </main>
    </div>
  );
}
