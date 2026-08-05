"use client";

import { useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform-shell";
import { nexaApi, type ServiceStatus } from "@/lib/api";

export default function SettingsPage() {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    nexaApi.health().then(setStatus).catch(() => undefined);
  }, []);

  async function login() {
    const response = await nexaApi.login(username, password);
    setToken(response.access_token);
    setMessage("Token generated and ready for bearer authentication.");
  }

  return (
    <PlatformShell
      active="/platform/settings"
      title="Settings"
      subtitle="Security posture, authentication, and backend status for the platform operators."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Authentication</div>
          <input className="input" value={username} onChange={(event) => setUsername(event.target.value)} style={{ width: "100%", padding: 12, borderRadius: 12, marginBottom: 12 }} />
          <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} style={{ width: "100%", padding: 12, borderRadius: 12, marginBottom: 12 }} />
          <button className="btn-primary" onClick={login} style={{ padding: "12px 18px", borderRadius: 14 }}>Generate JWT</button>
          <div style={{ marginTop: 14, color: "rgba(148,163,184,0.7)", lineHeight: 1.6 }}>{message || "Use this panel to mint a bearer token for authenticated endpoints."}</div>
          {token && <textarea readOnly value={token} className="input" rows={6} style={{ width: "100%", marginTop: 14, borderRadius: 16, padding: 14, resize: "vertical" }} />}
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Service Health</div>
          {status ? (
            <div style={{ display: "grid", gap: 12 }}>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Status: {status.status}</div>
              <div className="glass" style={{ borderRadius: 16, padding: 16 }}>Version: {status.version}</div>
              {Object.entries(status.services).map(([name, active]) => (
                <div key={name} className="glass" style={{ borderRadius: 16, padding: 16, display: "flex", justifyContent: "space-between" }}>
                  <span>{name}</span>
                  <span>{active ? "online" : "offline"}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: "rgba(148,163,184,0.65)" }}>Loading health information...</div>
          )}
        </section>
      </div>
    </PlatformShell>
  );
}
