"use client";

import { useEffect, useRef, useState } from "react";
import { PlatformShell } from "@/components/platform-shell";
import { nexaApi } from "@/lib/api";

export default function VoicePage() {
  const [transcript, setTranscript] = useState("");
  const [replyText, setReplyText] = useState("Hello, I need help with my billing issue.");
  const [loading, setLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  async function transcribeFile(file: File) {
    setLoading(true);
    try {
      const result = await nexaApi.transcribeAudio(file);
      setTranscript(result.transcript);
      setReplyText(result.transcript || replyText);
    } finally {
      setLoading(false);
    }
  }

  async function synthesize() {
    setLoading(true);
    try {
      const buffer = await nexaApi.synthesizeSpeech(replyText);
      const blob = new Blob([buffer], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      audioRef.current?.pause();
      audioRef.current = new Audio(url);
      await audioRef.current.play().catch(() => undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <PlatformShell
      active="/platform/voice"
      title="Voice Call Studio"
      subtitle="Whisper transcribes customer audio, the orchestrator reasons about the issue, and GPT-4o mini TTS produces the response."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Audio Input</div>
          <label className="glass" style={{ display: "block", padding: 18, borderRadius: 18, borderStyle: "dashed", cursor: "pointer" }}>
            <input type="file" accept="audio/*" className="sr-only" onChange={(event) => event.target.files?.[0] && transcribeFile(event.target.files[0])} />
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Upload a voice note or call recording</div>
            <div style={{ color: "rgba(148,163,184,0.65)", fontSize: 13 }}>Whisper will transcribe the audio into text for downstream analysis.</div>
          </label>

          <div style={{ marginTop: 20 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 10 }}>Transcript</div>
            <div className="glass" style={{ minHeight: 160, borderRadius: 18, padding: 16, lineHeight: 1.7, color: "#e2eaf6" }}>
              {loading ? "Processing audio..." : transcript || "No transcript yet."}
            </div>
          </div>
        </section>

        <section className="glass" style={{ borderRadius: 24, padding: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)", marginBottom: 12 }}>Text to Speech</div>
          <textarea
            className="input"
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            rows={8}
            style={{ width: "100%", borderRadius: 18, padding: 16, resize: "vertical", marginBottom: 16 }}
          />
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <button className="btn-primary" onClick={synthesize} disabled={loading} style={{ padding: "12px 18px", borderRadius: 14 }}>
              {loading ? "Synthesizing..." : "Generate Voice Reply"}
            </button>
            <span style={{ color: "rgba(148,163,184,0.65)", fontSize: 13 }}>The audio response can be played immediately in the browser.</span>
          </div>
          {audioUrl && <audio ref={audioRef} controls src={audioUrl} style={{ width: "100%", marginTop: 18 }} />}
        </section>
      </div>
    </PlatformShell>
  );
}
