"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { nexaApi, type KnowledgeArticle } from "@/lib/api";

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

const CATEGORY_COLORS: Record<string, string> = {
  Pricing: "#4f8ef7",
  "Order Status": "#38bdf8",
  Warranty: "#eab308",
  Subscription: "#00d4aa",
  Support: "#f97316",
  Billing: "#f59e0b",
  "Service Request": "#a78bfa",
  Compliance: "#ef4444",
};

function ArticleCard({
  article,
  onClick,
  selected,
}: {
  article: KnowledgeArticle;
  onClick: () => void;
  selected: boolean;
}) {
  const color = CATEGORY_COLORS[article.category] ?? "#94a3b8";
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%",
        textAlign: "left",
        background: selected ? `${color}0D` : "rgba(255,255,255,0.03)",
        border: `1px solid ${selected ? `${color}40` : "var(--border)"}`,
        borderRadius: 16,
        padding: "16px 18px",
        cursor: "pointer",
        transition: "all 0.2s",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#e2eaf6", lineHeight: 1.4 }}>{article.title}</div>
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: "2px 8px",
            borderRadius: 100,
            background: `${color}18`,
            color: color,
            border: `1px solid ${color}25`,
            flexShrink: 0,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          {article.category}
        </div>
      </div>
      <div style={{ fontSize: 12, color: "rgba(148,163,184,0.65)", lineHeight: 1.55 }}>{article.summary}</div>
      <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
        {article.views !== undefined && (
          <span style={{ fontSize: 11, color: "rgba(148,163,184,0.4)" }}>👁 {article.views} views</span>
        )}
        {article.helpful_count !== undefined && (
          <span style={{ fontSize: 11, color: "rgba(148,163,184,0.4)" }}>👍 {article.helpful_count} helpful</span>
        )}
        {article.tags && (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {article.tags.split(",").slice(0, 3).map((tag) => (
              <span key={tag} style={{ fontSize: 10, padding: "1px 6px", borderRadius: 100, background: "rgba(255,255,255,0.06)", color: "rgba(148,163,184,0.5)" }}>
                #{tag.trim()}
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}

function ArticleDetail({ article, onClose }: { article: KnowledgeArticle; onClose: () => void }) {
  const color = CATEGORY_COLORS[article.category] ?? "#94a3b8";
  const [rated, setRated] = useState<boolean | null>(null);

  async function rate(helpful: boolean) {
    if (rated !== null || !article.id) return;
    setRated(helpful);
    await nexaApi.rateArticle(article.id, helpful).catch(() => {});
  }

  // Render simple markdown-ish content
  function renderContent(text: string) {
    const lines = text.split("\n");
    return lines.map((line, i) => {
      if (line.startsWith("## ")) {
        return <h3 key={i} style={{ fontSize: 16, fontWeight: 700, color: "#e2eaf6", margin: "20px 0 10px" }}>{line.slice(3)}</h3>;
      }
      if (line.startsWith("### ")) {
        return <h4 key={i} style={{ fontSize: 14, fontWeight: 600, color: color, margin: "14px 0 8px" }}>{line.slice(4)}</h4>;
      }
      if (line.startsWith("- ")) {
        return <div key={i} style={{ fontSize: 13, color: "rgba(148,163,184,0.8)", padding: "3px 0 3px 16px", borderLeft: `2px solid ${color}40` }}>{line.slice(2)}</div>;
      }
      if (line.startsWith("**") && line.endsWith("**")) {
        return <div key={i} style={{ fontSize: 13, fontWeight: 600, color: "#e2eaf6", margin: "8px 0 4px" }}>{line.replace(/\*\*/g, "")}</div>;
      }
      if (line.trim() === "") {
        return <div key={i} style={{ height: 8 }} />;
      }
      // Handle inline bold
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      return (
        <div key={i} style={{ fontSize: 13, color: "rgba(148,163,184,0.75)", lineHeight: 1.65 }}>
          {parts.map((part, j) =>
            part.startsWith("**") && part.endsWith("**")
              ? <strong key={j} style={{ color: "#e2eaf6" }}>{part.slice(2, -2)}</strong>
              : part
          )}
        </div>
      );
    });
  }

  return (
    <div
      className="glass animate-slide-right"
      style={{ borderRadius: 20, padding: "28px", height: "100%", overflowY: "auto" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16, gap: 12 }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: "4px 12px",
            borderRadius: 100,
            background: `${color}18`,
            color: color,
            border: `1px solid ${color}25`,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          {article.category}
        </div>
        <button
          onClick={onClose}
          style={{ background: "none", border: "none", color: "rgba(148,163,184,0.5)", cursor: "pointer", fontSize: 18 }}
        >
          ×
        </button>
      </div>
      <h2 style={{ fontSize: 20, fontWeight: 700, color: "#e2eaf6", marginBottom: 16, lineHeight: 1.3 }}>{article.title}</h2>
      <div style={{ padding: "12px 0", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)", marginBottom: 20 }}>
        <p style={{ fontSize: 14, color: "rgba(148,163,184,0.7)", lineHeight: 1.65 }}>{article.summary}</p>
      </div>
      {article.content && (
        <div style={{ marginBottom: 24 }}>
          {renderContent(article.content)}
        </div>
      )}
      {article.tags && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 20 }}>
          {article.tags.split(",").map((tag) => (
            <span key={tag} style={{ fontSize: 11, padding: "3px 10px", borderRadius: 100, background: "rgba(255,255,255,0.06)", color: "rgba(148,163,184,0.6)" }}>
              #{tag.trim()}
            </span>
          ))}
        </div>
      )}
      {/* Helpfulness rating */}
      <div
        style={{
          padding: "16px",
          borderRadius: 14,
          background: "rgba(255,255,255,0.03)",
          border: "1px solid var(--border)",
          textAlign: "center",
        }}
      >
        {rated === null ? (
          <>
            <div style={{ fontSize: 13, color: "rgba(148,163,184,0.6)", marginBottom: 12 }}>Was this article helpful?</div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                onClick={() => rate(true)}
                style={{ padding: "8px 20px", borderRadius: 10, cursor: "pointer", background: "rgba(0,212,170,0.1)", border: "1px solid rgba(0,212,170,0.25)", color: "#00d4aa", fontSize: 13 }}
              >
                👍 Yes
              </button>
              <button
                onClick={() => rate(false)}
                style={{ padding: "8px 20px", borderRadius: 10, cursor: "pointer", background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)", color: "rgba(148,163,184,0.6)", fontSize: 13 }}
              >
                👎 No
              </button>
            </div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: rated ? "#00d4aa" : "rgba(148,163,184,0.6)" }}>
            {rated ? "✓ Thanks for the feedback!" : "Thanks — we'll improve this article."}
          </div>
        )}
      </div>
    </div>
  );
}

export default function KnowledgePage() {
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [categories, setCategories] = useState<Array<{ name: string; count: number }>>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedArticle, setSelectedArticle] = useState<KnowledgeArticle | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadArticles() {
    setLoading(true);
    try {
      const [artData, catData] = await Promise.all([
        nexaApi.getKnowledge({ search, category: selectedCategory }),
        nexaApi.getCategories(),
      ]);
      setArticles(artData.articles);
      setCategories(catData.categories);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { loadArticles(); }, [search, selectedCategory]);

  function openArticle(a: KnowledgeArticle) {
    setSelectedArticle(a);
    if (a.id) {
      nexaApi.viewArticle(a.id).catch(() => {});
    }
  }

  return (
    <div style={{ minHeight: "100vh" }}>
      <NavBar active="/platform/knowledge" />
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "32px 24px" }}>
        
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(148,163,184,0.45)", marginBottom: 6 }}>
            Knowledge Base
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Support Articles</h1>
          <p style={{ color: "rgba(148,163,184,0.6)", marginTop: 6, fontSize: 14 }}>
            {articles.length} articles across {categories.length} categories — auto-surfaces during AI conversations
          </p>
        </div>

        {/* Search & Filters */}
        <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search articles, tags, summaries…"
            className="input"
            style={{ flex: 1, minWidth: 240, padding: "10px 16px", borderRadius: 12, fontSize: 14 }}
          />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[{ name: "", count: articles.length }, ...categories].map((c) => {
              const color = CATEGORY_COLORS[c.name] ?? "#94a3b8";
              return (
                <button
                  key={c.name}
                  onClick={() => setSelectedCategory(c.name)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 100,
                    fontSize: 12,
                    cursor: "pointer",
                    fontWeight: 500,
                    background: selectedCategory === c.name ? `${color}18` : "rgba(255,255,255,0.04)",
                    border: `1px solid ${selectedCategory === c.name ? `${color}35` : "var(--border)"}`,
                    color: selectedCategory === c.name ? color : "rgba(148,163,184,0.7)",
                    transition: "all 0.2s",
                  }}
                >
                  {c.name || "All"} ({c.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout */}
        <div style={{ display: "grid", gridTemplateColumns: selectedArticle ? "1fr 420px" : "1fr", gap: 20 }}>
          {/* Article list */}
          <div>
            {loading ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 130, borderRadius: 16 }} />
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="glass" style={{ borderRadius: 20, padding: "48px", textAlign: "center" }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>🔍</div>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>No articles found</div>
                <div style={{ color: "rgba(148,163,184,0.6)", fontSize: 14 }}>Try a different search or category filter</div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
                {articles.map((a) => (
                  <ArticleCard
                    key={a.id ?? a.title}
                    article={a}
                    selected={selectedArticle?.title === a.title}
                    onClick={() => openArticle(a)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Article detail */}
          {selectedArticle && (
            <div style={{ position: "sticky", top: 72, maxHeight: "calc(100vh - 100px)", overflowY: "auto" }}>
              <ArticleDetail
                article={selectedArticle}
                onClose={() => setSelectedArticle(null)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
