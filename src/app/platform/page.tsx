"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHANNEL_ICONS,
  INTENT_COLORS,
  INTENT_ICONS,
  PRIORITY_COLORS,
  TIER_COLORS,
  WS,
  formatTimestamp,
  nexaApi,
  type AnalysisResult,
  type Channel,
  type CustomerProfile,
  type KnowledgeArticle,
  type Message,
  type UserProfile,
} from "@/lib/api";

// ── Thinking Indicator ────────────────────────────────────────────────────────
function ThinkingIndicator() {
  return (
    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 16 }}>
      <div
        style={{
          background: "rgba(0,212,170,0.08)",
          border: "1px solid rgba(0,212,170,0.15)",
          borderRadius: 20,
          padding: "12px 18px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", gap: 5 }}>
          <div className="thinking-dot" />
          <div className="thinking-dot" />
          <div className="thinking-dot" />
        </div>
        <span style={{ fontSize: 12, color: "rgba(0,212,170,0.7)" }}>AI is thinking…</span>
      </div>
    </div>
  );
}

// ── Voice Waveform ────────────────────────────────────────────────────────────
function VoiceWaveform({ active }: { active: boolean }) {
  if (!active) return null;
  const heights = [12, 18, 28, 16, 22, 14, 20];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, height: 32, padding: "0 10px" }}>
      {heights.map((h, i) => (
        <div
          key={i}
          className="wave-bar"
          style={{ height: h, animationDelay: `${i * 0.08}s` }}
        />
      ))}
      <span style={{ fontSize: 12, color: "var(--teal)", marginLeft: 8 }}>Vocalizing…</span>
    </div>
  );
}

// ── Message Bubble ────────────────────────────────────────────────────────────
function MessageBubble({ message }: { message: Message }) {
  const isAssistant = message.role === "assistant";
  const intentColor = message.intent ? INTENT_COLORS[message.intent] ?? "#94a3b8" : undefined;

  return (
    <div
      className="animate-slide-up"
      style={{ display: "flex", justifyContent: isAssistant ? "flex-start" : "flex-end", marginBottom: 18 }}
    >
      <div
        style={{
          maxWidth: "80%",
          background: isAssistant
            ? "rgba(10, 24, 47, 0.4)"
            : "rgba(79, 142, 247, 0.08)",
          border: `1px solid ${isAssistant ? "rgba(255,255,255,0.06)" : "rgba(79,142,247,0.18)"}`,
          borderRadius: isAssistant ? "18px 18px 18px 4px" : "18px 18px 4px 18px",
          padding: "16px 20px",
          boxShadow: isAssistant ? "none" : "0 4px 12px rgba(79,142,247,0.04)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
            fontSize: 11,
            color: "rgba(148,163,184,0.5)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          <span style={{ fontSize: 13 }}>{isAssistant ? "🤖" : "👤"}</span>
          <span style={{ fontWeight: 600, color: isAssistant ? "var(--teal)" : "var(--blue)" }}>
            {isAssistant ? "NexaAssist AI" : "You"}
          </span>
          {message.intent && (
            <span
              style={{
                background: intentColor ? `${intentColor}15` : undefined,
                color: intentColor,
                border: `1px solid ${intentColor}30`,
                padding: "1px 8px",
                borderRadius: 100,
                fontSize: 10,
              }}
            >
              {INTENT_ICONS[message.intent]} {message.intent.replace(/_/g, " ")}
            </span>
          )}
          <span style={{ marginLeft: "auto" }}>{message.timestamp}</span>
        </div>
        <p style={{ fontSize: 14.5, lineHeight: 1.65, color: "#e2eaf6", margin: 0, whiteSpace: "pre-wrap" }}>
          {message.content}
        </p>
        {message.status && (
          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 6 }}>
            <div
              className={`status-dot ${
                message.status === "Escalated"
                  ? "escalated"
                  : message.status === "Resolved"
                  ? "resolved"
                  : "waiting"
              }`}
            />
            <span style={{ fontSize: 11, color: "rgba(148,163,184,0.5)" }}>{message.status}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Confidence Meter ──────────────────────────────────────────────────────────
function ConfidenceMeter({ value }: { value: number }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const fill = circ * (1 - value);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      <svg width={80} height={80} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={40} cy={40} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={7} />
        <circle
          cx={40}
          cy={40}
          r={r}
          fill="none"
          stroke="url(#confGrad)"
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={fill}
          className="confidence-ring"
        />
        <defs>
          <linearGradient id="confGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00d4aa" />
            <stop offset="100%" stopColor="#4f8ef7" />
          </linearGradient>
        </defs>
      </svg>
      <div>
        <div className="gradient-text" style={{ fontSize: 26, fontWeight: 800 }}>
          {Math.round(value * 100)}%
        </div>
        <div style={{ fontSize: 11, color: "rgba(148,163,184,0.5)", marginTop: 1 }}>AI Confidence</div>
      </div>
    </div>
  );
}

// ── Main Page Component ───────────────────────────────────────────────────────
const QUICK_PROMPTS = [
  { icon: "💡", title: "Pro Plan", text: "What features are included in the Pro plan?" },
  { icon: "📦", title: "Delayed Order", text: "My order 8819 is delayed — where is it?" },
  { icon: "🔒", title: "Account Lockout", text: "I can't log into my account, it's locked." },
  { icon: "🔄", title: "Cancellation", text: "Cancel my subscription immediately." },
];

export default function PlatformPage() {
  // Authentication states
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("customer");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Chat & Session states
  const [uploadedFile, setUploadedFile] = useState<{ filename: string; size: number; content: string } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<Channel>("Chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [composer, setComposer] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [useWebSocket, setUseWebSocket] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Layout UI Toggles
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [personaDropdownOpen, setPersonaDropdownOpen] = useState(false);

  // Voice Mode & Call States
  const [voiceMode, setVoiceMode] = useState<"chat" | "call">("chat");
  const [callActive, setCallActive] = useState(false);
  const [callStatus, setCallStatus] = useState<"connecting" | "live" | "ended">("connecting");
  const [callDuration, setCallDuration] = useState(0);
  const [isCallMuted, setIsCallMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [callTranscript, setCallTranscript] = useState<{ sender: "user" | "ai", text: string }[]>([]);

  // VAD & Voice Synthesis states and refs
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [liveTranscriptBuffer, setLiveTranscriptBuffer] = useState("");
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Call Timer Effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (callActive && callStatus === "live") {
      interval = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    return () => clearInterval(interval);
  }, [callActive, callStatus]);

  const formatCallTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Helper to play AI speech out loud via Web Speech Synthesis with echo-suppression
  const speakAiResponse = useCallback((text: string, onEndCallback?: () => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      if (onEndCallback) onEndCallback();
      return;
    }

    // Stop active mic recognition and clear VAD timers immediately so AI voice is not recorded by mic
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setIsAiSpeaking(true);
    setIsRecording(false);

    try {
      window.speechSynthesis.cancel();
    } catch {}

    const cleanText = text.replace(/[*#_`]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find((v) => v.lang.startsWith("en") && (v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Samantha") || v.name.includes("David"))) || voices.find((v) => v.lang.startsWith("en"));
    if (preferredVoice) utterance.voice = preferredVoice;

    let hasEnded = false;
    const done = () => {
      if (hasEnded) return;
      hasEnded = true;
      setIsAiSpeaking(false);
      // Wait 400ms for room audio & speaker decay before invoking callback / resuming listening
      setTimeout(() => {
        if (onEndCallback) onEndCallback();
      }, 400);
    };

    utterance.onend = done;
    utterance.onerror = done;

    window.speechSynthesis.speak(utterance);
  }, []);

  // Process a completed user voice turn after 2 seconds of silence
  const processVoiceTurn = useCallback(async (userText: string) => {
    if (!userText || !userText.trim()) return;

    setCallTranscript((prev) => [...prev, { sender: "user", text: userText }]);
    setLiveTranscriptBuffer("");
    setThinking(true);

    try {
      const result = await nexaApi.analyze({
        session_id: sessionId ?? undefined,
        customer_name: selectedCustomer?.name ?? "Guest",
        customer_email: selectedCustomer?.email || undefined,
        company: selectedCustomer?.company || undefined,
        tier: selectedCustomer?.tier || undefined,
        region: selectedCustomer?.region || undefined,
        channel: "Voice",
        text: userText,
        conversation: messages.map((m) => ({ role: m.role, channel: m.channel, content: m.content })),
      });

      const responseText = result.response || "I have received your request.";
      setCallTranscript((prev) => [...prev, { sender: "ai", text: responseText }]);
      if (typeof handleAnalysisResult === "function") {
        handleAnalysisResult(result);
      }

      // Speak response out loud & resume listening automatically when done
      speakAiResponse(responseText, () => {
        startListeningLoop();
      });
    } catch {
      const fallbackMsg = "I couldn't process that turn. Please try speaking again.";
      setCallTranscript((prev) => [...prev, { sender: "ai", text: fallbackMsg }]);
      speakAiResponse(fallbackMsg, () => {
        startListeningLoop();
      });
    } finally {
      setThinking(false);
    }
  }, [sessionId, selectedCustomer, messages, speakAiResponse]);

  // Continuous speech recognition loop with 2-second silence detection
  const startListeningLoop = useCallback(() => {
    if (typeof window === "undefined" || isCallMuted || isAiSpeaking) return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognitionRef.current = recognition;

    let accumulatedText = "";

    recognition.onstart = () => {
      setIsRecording(true);
    };

    recognition.onresult = (event: any) => {
      let currentInterim = "";
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          accumulatedText += event.results[i][0].transcript + " ";
        } else {
          currentInterim += event.results[i][0].transcript;
        }
      }
      const fullText = (accumulatedText + currentInterim).trim();
      setLiveTranscriptBuffer(fullText);

      // ── 2-SECOND SILENCE VAD TIMER ──
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (fullText.length > 0) {
        silenceTimerRef.current = setTimeout(() => {
          // 2 seconds of silence reached after speech!
          try { recognition.stop(); } catch {}
          setIsRecording(false);
          processVoiceTurn(fullText);
        }, 2000);
      }
    };

    recognition.onerror = () => {
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    try {
      recognition.start();
    } catch {}
  }, [isCallMuted, isAiSpeaking, processVoiceTurn]);

  const stopListeningLoop = useCallback(() => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsRecording(false);
    setIsAiSpeaking(false);
  }, []);

  const endCall = useCallback(() => {
    stopListeningLoop();
    setCallActive(false);
    setCallStatus("ended");
    setLiveTranscriptBuffer("");
  }, [stopListeningLoop]);

  const startDirectCall = () => {
    setCallActive(true);
    setCallStatus("connecting");
    setLiveTranscriptBuffer("");
    setCallTranscript([
      { sender: "ai", text: "Connecting to NexaAssist AI Voice Assistant..." }
    ]);

    setTimeout(() => {
      setCallStatus("live");
      const greeting = "Line active. Connected to NexaAssist AI Voice Assistant. Speak into your mic.";
      setCallTranscript((prev) => [
        ...prev,
        { sender: "ai", text: greeting }
      ]);

      // Speak greeting out loud, then automatically start 2s-silence microphone listening loop!
      speakAiResponse("Hello! Connected to NexaAssist AI Voice Assistant. Speak into your mic.", () => {
        startListeningLoop();
      });
    }, 1200);
  };

  // 1. Check token on mount
  useEffect(() => {
    const t = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (t) {
      setToken(t);
    }
  }, []);

  // 2. Fetch profile when token is set
  useEffect(() => {
    if (!token) {
      setProfile(null);
      return;
    }
    nexaApi.me()
      .then(setProfile)
      .catch(() => {
        // Token expired/invalid
        localStorage.removeItem("token");
        setToken(null);
        setProfile(null);
      });
  }, [token]);

  // 3. Load other preset personas once authenticated
  useEffect(() => {
    if (!token) return;
    const loadPersonas = async () => {
      try {
        const dbData = await nexaApi.listCustomers();
        if (dbData.customers.length > 0) {
          setCustomers(dbData.customers);
        } else {
          throw new Error("No DB customers");
        }
      } catch {
        const demo = await nexaApi.getDemoCustomers();
        setCustomers(demo.customers);
      }
    };
    loadPersonas();
  }, [token]);

  // 4. Initialize chat context using the logged-in user profile (or selected customer)
  useEffect(() => {
    if (profile && !selectedCustomer) {
      const defaultUserPersona: CustomerProfile = {
        id: profile.id,
        name: profile.username,
        email: `${profile.username}@nexa.local`,
        company: "Nexa Corp",
        tier: profile.role === "admin" ? "Enterprise" : "Standard",
        region: "Global",
        preferred_channel: "Chat",
        account_state: "Active",
        priority: profile.role === "admin" ? "High priority" : "Normal priority",
      };
      selectCustomer(defaultUserPersona);
    }
  }, [profile, selectedCustomer]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const res = await nexaApi.login(username, password);
      localStorage.setItem("token", res.access_token);
      setToken(res.access_token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      await nexaApi.register(username, password, role);
      // login automatically after registration
      const res = await nexaApi.login(username, password);
      localStorage.setItem("token", res.access_token);
      setToken(res.access_token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    setToken(null);
    setProfile(null);
    setSelectedCustomer(null);
    setMessages([]);
    setAnalysis(null);
    setSessionId(null);
    setComposer("");
  }

  function selectCustomer(c: CustomerProfile) {
    setSelectedCustomer(c);
    setSelectedChannel(c.preferred_channel as Channel || "Chat");
    setMessages([
      {
        id: "seed",
        role: "assistant",
        channel: c.preferred_channel as Channel || "Chat",
        content: `Hello ${c.name}! I'm NexaAssist, your AI support agent. I see you represent **${c.company}** (Tier: **${c.tier}**, Region: **${c.region}**). How can I help you today?`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setAnalysis(null);
    setSessionId(null);
    setComposer("");
    setPersonaDropdownOpen(false);

    // Create a real session if it's a valid database customer
    if (c.id && !c.id.startsWith("demo-") && c.id !== profile?.id) {
      nexaApi.createSession(c.id, c.preferred_channel as Channel || "Chat")
        .then((s) => setSessionId(s.session_id))
        .catch(() => {});
    }
  }

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  // WebSocket lifecycle
  useEffect(() => {
    if (!useWebSocket || !sessionId) return;
    const sid = sessionId || "guest";
    const ws = new WebSocket(`${WS}/ws/${sid}`);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "thinking") {
        setThinking(true);
      } else if (msg.type === "analysis") {
        setThinking(false);
        handleAnalysisResult(msg as AnalysisResult);
      } else if (msg.type === "audio" && msg.data) {
        playBase64Audio(msg.data);
      }
    };
    return () => ws.close();
  }, [useWebSocket, sessionId]);

  function playBase64Audio(b64: string) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.play().catch(() => {});
  }

  function handleAnalysisResult(result: AnalysisResult) {
    setAnalysis(result);
    if (result.session_id) setSessionId(result.session_id);

    const assistantMsg: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      channel: selectedChannel,
      content: result.response,
      intent: result.intent,
      confidence: result.confidence,
      status: result.status_label,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, assistantMsg]);

    // TTS for voice calls
    if (selectedChannel === "Voice" && result.response) {
      speakAiResponse(result.response);
    }

    if (result.next_prompt) {
      setComposer(result.next_prompt);
    }
  }

  async function submitMessage(text = composer) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const customerMsg: Message = {
      id: crypto.randomUUID(),
      role: "customer",
      channel: selectedChannel,
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, customerMsg]);
    setComposer("");
    setThinking(true);
    setLoading(true);

    const textToSend = uploadedFile
      ? `[Attached File: ${uploadedFile.filename}]\n\nFile Content:\n${uploadedFile.content}\n\nUser Message: ${trimmed}`
      : trimmed;

    setUploadedFile(null);

    // Send via WebSocket if enabled
    if (useWebSocket && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "message",
        text: textToSend,
        customer_name: selectedCustomer?.name ?? "Guest",
        customer_email: selectedCustomer?.email || undefined,
        company: selectedCustomer?.company || undefined,
        tier: selectedCustomer?.tier || undefined,
        region: selectedCustomer?.region || undefined,
        channel: selectedChannel,
        conversation: messages.map((m) => ({ role: m.role, channel: m.channel, content: m.content })),
      }));
      setLoading(false);
      return;
    }

    try {
      const result = await nexaApi.analyze({
        session_id: sessionId ?? undefined,
        customer_name: selectedCustomer?.name ?? "Guest",
        customer_email: selectedCustomer?.email || undefined,
        company: selectedCustomer?.company || undefined,
        tier: selectedCustomer?.tier || undefined,
        region: selectedCustomer?.region || undefined,
        channel: selectedChannel,
        text: textToSend,
        conversation: messages.map((m) => ({ role: m.role, channel: m.channel, content: m.content })),
      });
      handleAnalysisResult(result);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          channel: selectedChannel,
          content: "I am having trouble connecting to the support system. Please try again in a moment, or reach out to a support representative if the issue persists.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setThinking(false);
      setLoading(false);
    }
  }

  async function startVoiceRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        setThinking(true);
        try {
          const { transcript } = await nexaApi.transcribeAudio(blob);
          if (transcript && !transcript.startsWith("[")) {
            setComposer(transcript);
          }
        } catch {
          setComposer("[Voice transcription unavailable]");
        } finally {
          setThinking(false);
        }
      };
      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch {
      alert("Microphone access blocked or setup missing.");
    }
  }

  function stopVoiceRecording() {
    mediaRecorder?.stop();
    setMediaRecorder(null);
    setIsRecording(false);
  }

  const intentColor = analysis?.intent ? INTENT_COLORS[analysis.intent] ?? "#94a3b8" : "#94a3b8";

  // ── RENDER LOGIN SCREEN IF NOT AUTHENTICATED ──
  if (!token) {
    const isCustomerMode = role === "customer";
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden", background: "rgba(4,8,16,0.95)" }}>
        {/* Background Orbs */}
        <div className="orb" style={{ width: 400, height: 400, top: "10%", left: "10%", background: isCustomerMode ? "rgba(0,212,170,0.08)" : "rgba(167,139,250,0.08)" }} />
        <div className="orb" style={{ width: 400, height: 400, bottom: "10%", right: "10%", background: "rgba(79,142,247,0.06)" }} />
        
        <div className="glass-strong animate-slide-up" style={{ width: "100%", maxWidth: 460, padding: "36px 32px", borderRadius: 28, border: "1px solid var(--border)", boxShadow: "0 20px 40px rgba(0,0,0,0.4)", position: "relative", zIndex: 10 }}>
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <h1 className="gradient-text" style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 6 }}>NexaAssist</h1>
            <p style={{ color: "rgba(148,163,184,0.7)", fontSize: 13.5 }}>
              {isRegistering ? "Register your NexaAssist account" : "Choose account type to access the platform"}
            </p>
          </div>

          {/* Role Selector Tabs (Customer vs Admin) */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 4, background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", borderRadius: 16, marginBottom: 20 }}>
            <button
              type="button"
              onClick={() => {
                setRole("customer");
                if (username === "admin") setUsername("");
              }}
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                border: "none",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.2s",
                background: isCustomerMode ? "rgba(0,212,170,0.15)" : "transparent",
                color: isCustomerMode ? "#00d4aa" : "rgba(148,163,184,0.6)",
                boxShadow: isCustomerMode ? "0 0 12px rgba(0,212,170,0.2)" : "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <span>👤</span> Customer Login
            </button>

            <button
              type="button"
              onClick={() => {
                setRole("admin");
                if (!username || username === "customer") setUsername("admin");
              }}
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                border: "none",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.2s",
                background: !isCustomerMode ? "rgba(167,139,250,0.15)" : "transparent",
                color: !isCustomerMode ? "#a78bfa" : "rgba(148,163,184,0.6)",
                boxShadow: !isCustomerMode ? "0 0 12px rgba(167,139,250,0.2)" : "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <span>🛡️</span> Admin / Staff
            </button>
          </div>

          {/* Access Banner */}
          <div style={{
            background: isCustomerMode ? "rgba(0,212,170,0.06)" : "rgba(167,139,250,0.06)",
            border: `1px solid ${isCustomerMode ? "rgba(0,212,170,0.2)" : "rgba(167,139,250,0.2)"}`,
            borderRadius: 14,
            padding: "10px 14px",
            marginBottom: 20,
            fontSize: 12,
            lineHeight: 1.45,
            color: isCustomerMode ? "rgba(0,212,170,0.9)" : "rgba(167,139,250,0.9)",
          }}>
            {isCustomerMode ? (
              <><strong>Customer Portal:</strong> Restricted view. Access your personal profile, chat history, and own support tickets.</>
            ) : (
              <><strong>Admin Console:</strong> Full access. View and manage the entire database, CRM customer list, handoff queue & system analytics.</>
            )}
          </div>

          <form onSubmit={isRegistering ? handleRegister : handleLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {authError && (
              <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", padding: "12px 16px", borderRadius: 12, fontSize: 13, textAlign: "center" }}>
                {authError}
              </div>
            )}
            
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 11, letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)" }}>
                {isCustomerMode ? "Customer Username / Email" : "Administrator Username"}
              </span>
              <input
                className="input"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isCustomerMode ? "alice@company.com" : "admin"}
                style={{ padding: "12px 16px", borderRadius: 12 }}
              />
            </label>

            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 11, letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(148,163,184,0.5)" }}>Password</span>
              <input
                type="password"
                className="input"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                style={{ padding: "12px 16px", borderRadius: 12 }}
              />
            </label>

            {/* Quick Fill Credentials Helper */}
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              {isCustomerMode ? (
                <button
                  type="button"
                  onClick={() => { setUsername("customer"); setPassword("customer123"); }}
                  style={{ fontSize: 11, background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)", color: "rgba(148,163,184,0.8)", padding: "4px 10px", borderRadius: 8, cursor: "pointer" }}
                >
                  ⚡ Fill Sample Customer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setUsername("admin"); setPassword("admin123"); }}
                  style={{ fontSize: 11, background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)", color: "rgba(148,163,184,0.8)", padding: "4px 10px", borderRadius: 8, cursor: "pointer" }}
                >
                  ⚡ Fill Admin Credentials
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="btn-primary"
              style={{
                padding: "14px",
                borderRadius: 12,
                fontSize: 14.5,
                marginTop: 8,
                fontWeight: 600,
                display: "flex",
                justifyContent: "center",
                background: isCustomerMode
                  ? "linear-gradient(135deg, #00d4aa 0%, #00a887 100%)"
                  : "linear-gradient(135deg, #4f8ef7 0%, #7c3aed 100%)"
              }}
            >
              {authLoading ? "Authenticating..." : isRegistering ? `Register as ${isCustomerMode ? "Customer" : "Admin"}` : `Sign In as ${isCustomerMode ? "Customer" : "Admin"}`}
            </button>
          </form>

          <div style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "rgba(148,163,184,0.6)" }}>
            {isRegistering ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => { setIsRegistering(false); setAuthError(""); }}
                  style={{ background: "none", border: "none", color: "#00d4aa", cursor: "pointer", fontWeight: 500, padding: 0 }}
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => { setIsRegistering(true); setAuthError(""); }}
                  style={{ background: "none", border: "none", color: "#00d4aa", cursor: "pointer", fontWeight: 500, padding: 0 }}
                >
                  Create New Account
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ── RENDER MAIN CHAT WORKSPACE IF AUTHENTICATED ──
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "rgba(4,8,16,0.96)", position: "relative", overflow: "hidden" }}>
      {/* Background Glows */}
      <div className="orb" style={{ width: 600, height: 600, top: -150, left: "20%", background: "rgba(0,212,170,0.04)" }} />
      <div className="orb" style={{ width: 500, height: 500, bottom: -100, right: "10%", background: "rgba(79,142,247,0.04)" }} />

      {/* ── TOP NAV ── */}
      <header
        className="glass-strong"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          borderBottom: "1px solid var(--border)",
          position: "sticky",
          top: 0,
          zIndex: 50,
          height: 56,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link href="/" className="gradient-text" style={{ fontWeight: 800, fontSize: 18, textDecoration: "none", letterSpacing: "-0.01em" }}>
            NexaAssist
          </Link>
          <span
            style={{
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: "0.15em",
              color: "rgba(148,163,184,0.4)",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid var(--border)",
              padding: "2px 8px",
              borderRadius: 100,
            }}
          >
            {profile ? `${profile.role} Console` : "Connecting..."}
          </span>
        </div>

        {/* Header Control Center */}
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          
          {/* Channel selector */}
          <div style={{ display: "inline-flex", gap: 4, background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", padding: 3, borderRadius: 100 }}>
            {(["Chat", "Voice"] as Channel[]).map((ch) => (
              <button
                key={ch}
                onClick={() => {
                  setSelectedChannel(ch);
                  if (ch !== "Voice") {
                    setCallActive(false);
                  }
                }}
                style={{
                  padding: "4px 14px",
                  borderRadius: 100,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  background: selectedChannel === ch ? "rgba(0,212,170,0.14)" : "transparent",
                  border: "none",
                  color: selectedChannel === ch ? "var(--teal)" : "rgba(148,163,184,0.6)",
                  transition: "all 0.2s"
                }}
              >
                {CHANNEL_ICONS[ch]} {ch}
              </button>
            ))}
          </div>

          {selectedChannel === "Voice" && (
            <div style={{ display: "inline-flex", gap: 4, background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", padding: 3, borderRadius: 100 }}>
              {[
                { mode: "chat", label: "Chat Voice" },
                { mode: "call", label: "Direct Call" }
              ].map((m) => (
                <button
                  key={m.mode}
                  onClick={() => {
                    setVoiceMode(m.mode as "chat" | "call");
                    if (m.mode === "call") {
                      startDirectCall();
                    } else {
                      setCallActive(false);
                    }
                  }}
                  style={{
                    padding: "4px 14px",
                    borderRadius: 100,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                    background: voiceMode === m.mode ? "rgba(167,139,250,0.14)" : "transparent",
                    border: "none",
                    color: voiceMode === m.mode ? "#a78bfa" : "rgba(148,163,184,0.6)",
                    transition: "all 0.2s"
                  }}
                >
                  {m.mode === "call" ? "📞" : "💬"} {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Persona switcher dropdown container (Optional simulation switcher) */}
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setPersonaDropdownOpen(!personaDropdownOpen)}
              className="btn-ghost"
              style={{
                padding: "6px 14px",
                borderRadius: 100,
                fontSize: 12,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(79, 142, 247, 0.08)",
                borderColor: "rgba(79, 142, 247, 0.2)"
              }}
            >
              <span>👤 {selectedCustomer ? selectedCustomer.name : (profile ? profile.username : "Loading...")}</span>
              <span style={{ fontSize: 9, opacity: 0.6 }}>▼</span>
            </button>
            {personaDropdownOpen && (
              <div className="persona-dropdown animate-slide-up">
                <div style={{ padding: "6px 8px", fontSize: 10, color: "rgba(148,163,184,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Simulate Context Persona
                </div>
                {/* Option to switch back to the main operator account */}
                {profile && (
                  <button
                    className={`persona-option ${selectedCustomer?.id === profile.id ? "active" : ""}`}
                    onClick={() => {
                      const defaultUserPersona: CustomerProfile = {
                        id: profile.id,
                        name: profile.username,
                        email: `${profile.username}@nexa.local`,
                        company: "Nexa Corp",
                        tier: profile.role === "admin" ? "Enterprise" : "Standard",
                        region: "Global",
                        preferred_channel: "Chat",
                        account_state: "Active",
                        priority: profile.role === "admin" ? "High priority" : "Normal priority",
                      };
                      selectCustomer(defaultUserPersona);
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13 }}>👤 {profile.username} (Self)</div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>
                      Logged-In Account · {profile.role}
                    </div>
                  </button>
                )}
                {/* List other preset test personas */}
                {customers.map((c) => (
                  <button
                    key={c.id}
                    className={`persona-option ${selectedCustomer?.id === c.id ? "active" : ""}`}
                    onClick={() => selectCustomer(c)}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>
                      {c.company} · {c.tier} ({c.region})
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* WS toggle */}
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "rgba(148,163,184,0.6)", cursor: "pointer", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", padding: "5px 12px", borderRadius: 100 }}>
            <input
              type="checkbox"
              checked={useWebSocket}
              onChange={(e) => setUseWebSocket(e.target.checked)}
              style={{ accentColor: "#00d4aa", cursor: "pointer" }}
            />
            <span>Live WS</span>
          </label>

          {/* Inspector toggler */}
          <button
            onClick={() => setInspectorOpen(!inspectorOpen)}
            className="btn-ghost"
            style={{
              padding: "6px 14px",
              borderRadius: 100,
              fontSize: 12,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: inspectorOpen ? "rgba(0, 212, 170, 0.12)" : "rgba(255,255,255,0.04)",
              borderColor: inspectorOpen ? "rgba(0, 212, 170, 0.25)" : "var(--border)",
              color: inspectorOpen ? "var(--teal)" : "var(--text)"
            }}
          >
            <span>🔍 Inspector</span>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: (analysis ? "var(--teal)" : "transparent"), border: (analysis ? "none" : "1px solid rgba(148,163,184,0.5)") }} />
          </button>

          {/* Logout button */}
          <button
            onClick={handleLogout}
            style={{
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.2)",
              color: "#ef4444",
              padding: "5px 14px",
              borderRadius: 100,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.2s"
            }}
          >
            Logout
          </button>
        </div>
      </header>

      {/* ── MAIN WORKSPACE ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", height: "calc(100vh - 56px)", width: "100%" }}>
        
        {/* Chat view column */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%", overflowY: "auto", position: "relative" }}>
          
          {selectedChannel === "Voice" && voiceMode === "call" && callActive ? (
            /* RENDER DIRECT VOICE CALL INTERFACE */
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", padding: "40px 20px", height: "100%", background: "radial-gradient(circle at center, rgba(8,24,48,0.95) 0%, rgba(4,8,16,1) 100%)", position: "relative" }}>
              <style>{`
                .pulse-ring {
                  position: absolute;
                  border: 2px solid rgba(0, 212, 170, 0.4);
                  border-radius: 50%;
                  animation: ring-pulse 2.5s infinite ease-out;
                }
                .pulse-ring:nth-child(2) {
                  animation-delay: 0.8s;
                }
                .pulse-ring:nth-child(3) {
                  animation-delay: 1.6s;
                }
                @keyframes ring-pulse {
                  0% {
                    transform: scale(0.6);
                    opacity: 1;
                  }
                  100% {
                    transform: scale(2.2);
                    opacity: 0;
                  }
                }
                .waveform-bar-active {
                  width: 6px;
                  background: linear-gradient(180deg, #00d4aa, #4f8ef7);
                  border-radius: 3px;
                  animation: live-waveform 0.8s ease-in-out infinite alternate;
                }
                @keyframes live-waveform {
                  0% {
                    height: 8px;
                  }
                  100% {
                    height: 60px;
                  }
                }
              `}</style>

              {/* Call Status & Timer */}
              <div style={{ zIndex: 10, textAlign: "center" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: callStatus === "connecting" ? "#f59e0b" : "#00d4aa", animation: "pulse-glow 1.5s infinite" }} />
                  <span style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.15em", color: "rgba(148,163,184,0.6)" }}>
                    {callStatus === "connecting" ? "Call Connecting..." : "Connected - Live AI Call"}
                  </span>
                </div>
                <div className="gradient-text" style={{ fontSize: 44, fontWeight: 800, fontFamily: "monospace" }}>
                  {formatCallTime(callDuration)}
                </div>

                {/* VAD Status Banner */}
                <div style={{ marginTop: 8 }}>
                  {isAiSpeaking ? (
                    <span style={{ fontSize: 12, color: "var(--teal)", background: "rgba(0, 212, 170, 0.12)", padding: "4px 14px", borderRadius: 100, border: "1px solid rgba(0, 212, 170, 0.2)" }}>
                      🔊 AI Assistant Speaking...
                    </span>
                  ) : thinking ? (
                    <span style={{ fontSize: 12, color: "#a78bfa", background: "rgba(167, 139, 250, 0.12)", padding: "4px 14px", borderRadius: 100, border: "1px solid rgba(167, 139, 250, 0.2)" }}>
                      ⚡ AI Reasoning & Responding...
                    </span>
                  ) : isRecording ? (
                    <span style={{ fontSize: 12, color: "#00d4aa", background: "rgba(0, 212, 170, 0.1)", padding: "4px 14px", borderRadius: 100, border: "1px solid rgba(0, 212, 170, 0.2)" }}>
                      🎤 Mic Active — Speak now (Auto-submits after 2s silence)
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, color: "rgba(148,163,184,0.6)", background: "rgba(255,255,255,0.03)", padding: "4px 14px", borderRadius: 100 }}>
                      {isCallMuted ? "🎙️ Microphone Muted" : "Ready for next spoken turn"}
                    </span>
                  )}
                </div>
              </div>

              {/* Concentric glowing orb and waveform animation */}
              <div style={{ position: "relative", width: 300, height: 260, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10 }}>
                {callStatus === "live" && !isCallMuted && (
                  <>
                    <div className="pulse-ring" style={{ width: 240, height: 240 }} />
                    <div className="pulse-ring" style={{ width: 240, height: 240 }} />
                    <div className="pulse-ring" style={{ width: 240, height: 240 }} />
                  </>
                )}
                <div
                  className="glass-strong"
                  style={{
                    width: 130,
                    height: 130,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: isAiSpeaking ? "2px solid #00d4aa" : isRecording ? "2px solid #4f8ef7" : "2px solid rgba(255,255,255,0.1)",
                    boxShadow: isAiSpeaking ? "0 0 50px rgba(0, 212, 170, 0.4)" : isRecording ? "0 0 50px rgba(79, 142, 247, 0.3)" : "0 0 30px rgba(0,0,0,0.5)",
                    position: "relative",
                    zIndex: 20,
                  }}
                >
                  <span style={{ fontSize: 56 }}>🤖</span>
                </div>

                {/* Micro animation waveform overlay around the orb */}
                {(isRecording || isAiSpeaking) && (
                  <div style={{ position: "absolute", bottom: -10, display: "flex", gap: 5, height: 50, alignItems: "center" }}>
                    {[12, 18, 28, 16, 22, 14, 20].map((h, idx) => (
                      <div
                        key={idx}
                        className="waveform-bar-active"
                        style={{
                          animationDelay: `${idx * 0.1}s`,
                          background: isAiSpeaking ? "linear-gradient(180deg, #00d4aa, #38bdf8)" : "linear-gradient(180deg, #4f8ef7, #a78bfa)"
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Live Speech Interim Preview Buffer */}
              {liveTranscriptBuffer && (
                <div style={{ zIndex: 10, maxWidth: 540, textAlign: "center", color: "#38bdf8", fontSize: 13, background: "rgba(56, 189, 248, 0.08)", border: "1px dashed rgba(56, 189, 248, 0.3)", borderRadius: 100, padding: "6px 18px", margin: "-10px 0 10px" }}>
                  💬 Hearing: &ldquo;{liveTranscriptBuffer}&rdquo;
                </div>
              )}

              {/* Scrolling Call Transcript */}
              <div
                className="glass"
                style={{
                  width: "100%",
                  maxWidth: 600,
                  height: 190,
                  borderRadius: 20,
                  padding: "16px 20px",
                  overflowY: "auto",
                  border: "1px solid var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                  zIndex: 10
                }}
              >
                {callTranscript.map((t, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: t.sender === "user" ? "flex-end" : "flex-start",
                      animation: "fade-in 0.3s ease both"
                    }}
                  >
                    <span style={{ fontSize: 10, textTransform: "uppercase", color: t.sender === "user" ? "var(--blue)" : "var(--teal)", fontWeight: 700, marginBottom: 2 }}>
                      {t.sender === "user" ? "You" : "NexaAssist AI"}
                    </span>
                    <div
                      style={{
                        background: t.sender === "user" ? "rgba(79, 142, 247, 0.08)" : "rgba(0, 212, 170, 0.05)",
                        border: `1px solid ${t.sender === "user" ? "rgba(79, 142, 247, 0.15)" : "rgba(0, 212, 170, 0.1)"}`,
                        borderRadius: t.sender === "user" ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
                        padding: "8px 14px",
                        fontSize: 13.5,
                        color: "#e2eaf6",
                        maxWidth: "85%"
                      }}
                    >
                      {t.text}
                    </div>
                  </div>
                ))}
                {thinking && <ThinkingIndicator />}
              </div>

              {/* Call Controls Panel */}
              <div style={{ display: "flex", alignItems: "center", gap: 24, zIndex: 10 }}>
                {/* Mute button */}
                <button
                  onClick={() => {
                    const newMute = !isCallMuted;
                    setIsCallMuted(newMute);
                    if (newMute) {
                      stopListeningLoop();
                    } else if (callStatus === "live" && !isAiSpeaking && !thinking) {
                      startListeningLoop();
                    }
                  }}
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    border: "1px solid var(--border)",
                    background: isCallMuted ? "rgba(239, 68, 68, 0.15)" : "rgba(255, 255, 255, 0.04)",
                    color: isCallMuted ? "var(--red)" : "rgba(148, 163, 184, 0.8)",
                    fontSize: 20,
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                  title={isCallMuted ? "Unmute microphone" : "Mute microphone"}
                >
                  {isCallMuted ? "🎙️❌" : "🎙️"}
                </button>

                {/* Live Mic Status / Trigger Button */}
                <button
                  onClick={() => {
                    if (isRecording) {
                      stopListeningLoop();
                    } else if (!isAiSpeaking && !thinking && !isCallMuted) {
                      startListeningLoop();
                    }
                  }}
                  disabled={callStatus === "connecting" || isCallMuted || isAiSpeaking || thinking}
                  className="btn-primary"
                  style={{
                    width: 74,
                    height: 74,
                    borderRadius: "50%",
                    fontSize: 28,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: callStatus === "connecting" || isCallMuted || isAiSpeaking || thinking ? "not-allowed" : "pointer",
                    background: isRecording ? "var(--grad-primary)" : "rgba(255, 255, 255, 0.06)",
                    boxShadow: isRecording ? "0 0 24px rgba(0, 212, 170, 0.4)" : "none",
                    border: "1px solid var(--border)",
                    transition: "all 0.2s"
                  }}
                  title={isRecording ? "Listening (Auto 2s silence active)" : "Start Listening"}
                >
                  {isRecording ? "🎤" : "🎙️"}
                </button>

                {/* End Call Button */}
                <button
                  onClick={endCall}
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    border: "none",
                    background: "var(--grad-danger)",
                    color: "#fff",
                    fontSize: 20,
                    cursor: "pointer",
                    transition: "all 0.2s",
                    boxShadow: "0 0 20px rgba(239, 68, 68, 0.3)"
                  }}
                  title="End Call"
                >
                  📞❌
                </button>
              </div>
            </div>
          ) : (
            /* STANDARD CHAT WORKSPACE & COMPOSER */
            <>
              <div className="chat-workspace" style={{ padding: "30px 20px 100px" }}>
                
                {/* Header info about the current simulated context */}
                {selectedCustomer && (
                  <div
                    className="glass"
                    style={{
                      alignSelf: "center",
                      padding: "8px 20px",
                      borderRadius: 100,
                      fontSize: 12.5,
                      color: "rgba(148,163,184,0.75)",
                      display: "flex",
                      gap: 12,
                      marginBottom: 32,
                      border: "1px solid var(--border)",
                      alignItems: "center"
                    }}
                  >
                    <span>🏢 <b>{selectedCustomer.company}</b></span>
                    <span style={{ width: 1, height: 12, background: "rgba(255,255,255,0.15)" }} />
                    <span>⭐ Tier: <span style={{ color: TIER_COLORS[selectedCustomer.tier] ?? "var(--teal)" }}>{selectedCustomer.tier}</span></span>
                    <span style={{ width: 1, height: 12, background: "rgba(255,255,255,0.15)" }} />
                    <span>🌐 Region: {selectedCustomer.region}</span>
                  </div>
                )}

                {/* Empty state suggestions */}
                {messages.length <= 1 && (
                  <div style={{ display: "flex", flexDirection: "column", alignSelf: "center", width: "100%", textAlign: "center", padding: "20px 10px 40px", zIndex: 5 }}>
                    <h2 className="gradient-text" style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 12 }}>
                      How can I help you today?
                    </h2>
                    <p style={{ color: "rgba(148,163,184,0.6)", fontSize: 14.5, maxWidth: 480, margin: "0 auto 32px", lineHeight: 1.6 }}>
                      Simulating a live operational gateway powered by LangGraph. Pick a scenario below to begin testing context boundaries.
                    </p>
                    <div className="suggestion-grid">
                      {QUICK_PROMPTS.map((p) => (
                        <button
                          key={p.text}
                          onClick={() => {
                            setComposer(p.text);
                            submitMessage(p.text);
                          }}
                          className="suggestion-card"
                        >
                          <div style={{ fontSize: 16, marginBottom: 8 }}>{p.icon}</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "#e2eaf6", marginBottom: 4 }}>{p.title}</div>
                          <div style={{ fontSize: 11.5, lineHeight: 1.5, color: "rgba(148,163,184,0.5)" }}>{p.text}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Conversation Flow */}
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {messages.map((m) => (
                    <MessageBubble key={m.id} message={m} />
                  ))}
                  {thinking && <ThinkingIndicator />}
                  <div ref={chatEndRef} />
                </div>
              </div>

              {/* ── COMPOSER PILL ── */}
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  padding: "24px 20px",
                  background: "linear-gradient(180deg, transparent 0%, rgba(4,8,16,0.95) 60%)",
                  zIndex: 30,
                }}
              >
                <div style={{ maxWidth: 800, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }}>
                  
                  {/* Extra statuses (Attached files & waveform) */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {selectedChannel === "Voice" && <VoiceWaveform active={isRecording} />}
                    
                    {uploadedFile && (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(0,212,170,0.1)", border: "1px solid rgba(0,212,170,0.2)", borderRadius: 100, padding: "4px 12px" }}>
                        <span style={{ fontSize: 12, color: "#00d4aa" }}>📄 {uploadedFile.filename} ({Math.round(uploadedFile.size / 1024)} KB)</span>
                        <button
                          onClick={() => setUploadedFile(null)}
                          style={{ background: "none", border: "none", color: "#ef4444", fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", padding: 0 }}
                        >
                          ✕
                        </button>
                      </div>
                    )}
                    {uploadingFile && (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)", borderRadius: 100, padding: "4px 12px" }}>
                        <div className="thinking-dot" style={{ width: 5, height: 5 }} />
                        <span style={{ fontSize: 11, color: "rgba(148,163,184,0.6)" }}>Reading attachment...</span>
                      </div>
                    )}
                  </div>

                  {/* Floating Input Pill */}
                  <div
                    className="glass"
                    style={{
                      borderRadius: 24,
                      padding: "6px 10px",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      border: "1px solid rgba(255,255,255,0.08)",
                      boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
                      background: "rgba(8,18,36,0.6)"
                    }}
                  >
                    {/* File Upload Button */}
                    <input
                      type="file"
                      id="chat-file-upload"
                      style={{ display: "none" }}
                      accept=".txt,.pdf,.docx,.doc"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingFile(true);
                        try {
                          const res = await nexaApi.uploadChatFile(file);
                          setUploadedFile(res);
                        } catch (err) {
                          alert(err instanceof Error ? err.message : "Failed to read file contents");
                        } finally {
                          setUploadingFile(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => document.getElementById("chat-file-upload")?.click()}
                      disabled={uploadingFile || loading}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 18,
                        border: "none",
                        background: "rgba(255,255,255,0.04)",
                        color: "rgba(148,163,184,0.8)",
                        fontSize: 16,
                        cursor: "pointer",
                        transition: "all 0.2s",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                      }}
                      title="Attach text file"
                    >
                      📎
                    </button>

                    {/* Main text box */}
                    <input
                      type="text"
                      value={composer}
                      onChange={(e) => setComposer(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          submitMessage();
                        }
                      }}
                      placeholder="Ask a question or request assistance... (Enter to send)"
                      style={{
                        flex: 1,
                        background: "transparent",
                        border: "none",
                        color: "#fff",
                        outline: "none",
                        fontSize: 14.5,
                        padding: "8px 4px",
                      }}
                    />

                    {/* Voice toggle button */}
                    {selectedChannel === "Voice" && (
                      <button
                        onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 18,
                          border: "none",
                          background: isRecording ? "rgba(239,68,68,0.15)" : "rgba(167,139,250,0.1)",
                          color: isRecording ? "#ef4444" : "#a78bfa",
                          fontSize: 16,
                          cursor: "pointer",
                          transition: "all 0.2s",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                        title={isRecording ? "Stop voice" : "Simulate voice"}
                      >
                        {isRecording ? "⏹" : "🎙"}
                      </button>
                    )}

                    {/* Submit button */}
                    <button
                      onClick={() => submitMessage()}
                      disabled={loading || !composer.trim()}
                      className="btn-primary"
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 18,
                        fontSize: 16,
                        opacity: loading || !composer.trim() ? 0.4 : 1,
                        cursor: loading || !composer.trim() ? "not-allowed" : "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "none",
                      }}
                    >
                      {loading ? "⟳" : "→"}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── COLLAPSIBLE DRAWER PANEL ── */}
        <aside className={`inspector-drawer ${inspectorOpen ? "open" : ""}`}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <span style={{ fontSize: 11, letterSpacing: "0.22em", textTransform: "uppercase", color: "var(--teal)", fontWeight: 700 }}>
              AI Copilot Insights
            </span>
            <button
              onClick={() => setInspectorOpen(false)}
              style={{ background: "none", border: "none", color: "rgba(148,163,184,0.6)", fontSize: 16, cursor: "pointer", padding: 4 }}
            >
              ✕
            </button>
          </div>

          {/* Confidence Meter */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", borderRadius: 16, padding: "16px", marginBottom: 16 }}>
            <ConfidenceMeter value={analysis?.confidence ?? 0} />
            <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {[
                { label: "Route", value: analysis?.route_label ?? "—" },
                { label: "Status", value: analysis?.status_label ?? "Idle" },
              ].map((item) => (
                <div key={item.label}>
                  <div style={{ fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.12em", color: "rgba(148,163,184,0.4)" }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: "#e2eaf6", marginTop: 2 }}>{item.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Missing fields */}
          {(analysis?.missing_fields.length ?? 0) > 0 && (
            <div style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 14, padding: "14px", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b", marginBottom: 6 }}>⚠ Missing Slots</div>
              {analysis!.missing_fields.map((f) => (
                <div
                  key={f}
                  style={{
                    fontSize: 11,
                    padding: "4px 8px",
                    borderRadius: 6,
                    background: "rgba(245,158,11,0.12)",
                    color: "rgba(245,158,11,0.9)",
                    marginBottom: 4,
                  }}
                >
                  · {f}
                </div>
              ))}
            </div>
          )}

          {/* Escalation alert */}
          {analysis?.needs_human && (
            <div style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 14, padding: "14px", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#ef4444", marginBottom: 6 }}>🚨 Human Escalation</div>
              <div style={{ fontSize: 11.5, color: "rgba(239,68,68,0.85)", lineHeight: 1.5 }}>
                {analysis.handoff_summary}
              </div>
            </div>
          )}

          {/* Next action */}
          {analysis?.next_action && (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--border)", borderRadius: 14, padding: "14px", marginBottom: 16 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: "rgba(148,163,184,0.4)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 6 }}>
                AI Action Target
              </div>
              <div style={{ fontSize: 12, color: "#e2eaf6", lineHeight: 1.55 }}>{analysis.next_action}</div>
            </div>
          )}

          {/* Knowledge Articles */}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 9.5, letterSpacing: "0.12em", textTransform: "uppercase", color: "rgba(148,163,184,0.4)", marginBottom: 10, fontWeight: 700 }}>
              Qdrant RAG Matches
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(analysis?.knowledge_articles ?? []).slice(0, 3).map((a) => (
                <div
                  key={a.title}
                  style={{
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: "12px",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                  onClick={() => a.id && nexaApi.viewArticle(a.id).catch(() => {})}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: "#e2eaf6", marginBottom: 4 }}>{a.title}</div>
                  <div style={{ fontSize: 10.5, color: "rgba(148,163,184,0.6)", lineHeight: 1.45 }}>{a.summary}</div>
                  <div style={{ fontSize: 9, color: "var(--teal)", marginTop: 6, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {a.category}
                  </div>
                </div>
              ))}
              {(analysis?.knowledge_articles ?? []).length === 0 && (
                <div style={{ fontSize: 11.5, color: "rgba(148,163,184,0.4)", textAlign: "center", padding: "20px 0" }}>
                  No context matches retrieved.
                </div>
              )}
            </div>
          </div>

          {/* Handoff Packet */}
          {selectedCustomer && (
            <div style={{ marginTop: "auto", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border)", borderRadius: 14, padding: "14px" }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: "rgba(148,163,184,0.45)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.12em" }}>
                Simulation Payload
              </div>
              {[
                ["User", selectedCustomer.name],
                ["Company", selectedCustomer.company],
                ["Tier", selectedCustomer.tier],
                ["Region", selectedCustomer.region],
                ["Status", selectedCustomer.account_state],
              ].map(([lbl, val]) => (
                <div key={lbl} style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: 11.5 }}>
                  <span style={{ color: "rgba(148,163,184,0.4)" }}>{lbl}</span>
                  <span style={{ color: "#e2eaf6", fontWeight: 500 }}>{val}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
