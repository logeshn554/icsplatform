"use client";

import { useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform-shell";
import { nexaApi, type AnalyticsData } from "@/lib/api";

export default function AdminPage() {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState("Support");
  const [result, setResult] = useState<string>("");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    nexaApi.getAnalytics().then(setAnalytics).catch(() => undefined);
  }, []);

  async function upload() {
    if (!file) return;
    const article = await nexaApi.uploadKnowledgeArticle(file, category);
    setResult(`Uploaded ${article.title} into ${article.category}`);
  }

  async function seed() {
    const response = await nexaApi.seedAdmin();
    setResult(`Seeded catalog: ${response.products} products available`);
  }

  return (
    <PlatformShell
      active="/platform/admin"
      title="Admin Panel"
      subtitle="Operational controls for knowledge ingestion, platform seeding, and AI usage visibility."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Knowledge Upload</div>
          <input className="input" type="file" accept=".txt,.md,.csv,.json,.pdf,.docx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} style={{ width: "100%", padding: 12, borderRadius: 12, marginBottom: 12 }} />
          <input className="input" value={category} onChange={(event) => setCategory(event.target.value)} style={{ width: "100%", padding: 12, borderRadius: 12, marginBottom: 12 }} />
          <button className="btn-primary" onClick={upload} style={{ padding: "12px 18px", borderRadius: 14 }}>Upload Document</button>
          <div style={{ marginTop: 14, color: "rgba(148,163,184,0.7)" }}>{result || "Upload a policy or manual to index it into the knowledge base."}</div>
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Platform Controls</div>
          <button className="btn-ghost" onClick={seed} style={{ padding: "12px 18px", borderRadius: 14, marginBottom: 14 }}>Seed Sample Data</button>
          <div style={{ display: "grid", gap: 10 }}>
            <div className="glass" style={{ borderRadius: 14, padding: 14 }}>Use this panel for document management and catalog initialization.</div>
            <div className="glass" style={{ borderRadius: 14, padding: 14 }}>All uploads flow through the RAG pipeline and Qdrant index.</div>
          </div>
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24, gridColumn: "1 / -1" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>AI Usage Snapshot</div>
          {analytics ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Conversations: {analytics.summary.total_conversations}</div>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Messages: {analytics.summary.total_messages}</div>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Escalations: {analytics.summary.escalated}</div>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Resolved: {analytics.summary.resolved}</div>
            </div>
          ) : (
            <div style={{ color: "rgba(148,163,184,0.65)" }}>Analytics not loaded.</div>
          )}
        </section>
      </div>
    </PlatformShell>
  );
}
