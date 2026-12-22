"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Maximize2, Mic, MicOff, Minimize2, Send, Sparkles, Volume2, X } from "lucide-react";
import { useMayaVoice } from "@/hooks/useMayaVoice";
import { MayaOrb } from "@/components/maya/MayaOrb";
import { MayaWaveform } from "@/components/maya/MayaWaveform";
import { MayaTranscript } from "@/components/maya/MayaTranscript";
import { MayaSiriEdgeGlow } from "@/components/maya/MayaSiriEdgeGlow";
import { MayaTaskPanel } from "@/components/maya/MayaTaskPanel";

const SUGGESTED_PROMPTS = [
  "Open inventory and search for milk",
  "How is my business performing today?",
  "Which products are about to expire?",
  "Open analytics",
  "Christmas is coming. What should I stock up on?",
];

const STATE_LABELS: Record<string, string> = {
  activating: "Waking Maya…",
  listening: "Listening… speak naturally",
  thinking: "Analysing your store data…",
  speaking: "Speaking · tap orb to interrupt",
  closing: "See you soon",
};

export function MayaAssistant() {
  const router = useRouter();
  const {
    state,
    isOpen,
    isDocked,
    setIsDocked,
    voiceSupported,
    liveConnected,
    wakeWordEnabled,
    setWakeWordEnabled,
    userTranscript,
    lastResponse,
    taskSteps,
    pendingApproval,
    approvePendingAction,
    cancelPendingAction,
    error,
    audioLevel,
    bars,
    openMaya,
    closeMaya,
    startListening,
    interruptSpeaking,
    sendTextQuery,
  } = useMayaVoice(router);

  const [typedQuery, setTypedQuery] = useState("");

  // Warm key routes when Maya opens so navigation feels instant.
  useEffect(() => {
    if (!isOpen) return;
    const routes = [
      "/dashboard",
      "/inventory",
      "/bills-sales",
      "/expiry-alerts",
      "/smart-suggestions",
      "/promotions",
      "/reports",
    ];
    for (const r of routes) {
      try {
        router.prefetch(r);
      } catch {
        // Ignore prefetch errors
      }
    }
  }, [isOpen, router]);

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedQuery.trim()) return;
    const q = typedQuery.trim();
    setTypedQuery("");
    void sendTextQuery(q);
  };

  return (
    <>
      {/* Global Floating Maya Trigger */}
      {!isOpen && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 flex items-center gap-2.5">
          {wakeWordEnabled && voiceSupported && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#131730]/95 text-sky-200 border border-indigo-400/35 text-[11px] font-medium shadow-elevated">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              Say &ldquo;Hey Maya&rdquo;
            </span>
          )}
          <button
            type="button"
            onClick={() => openMaya()}
            aria-label="Open Maya AI Voice Copilot"
            title="Hey Maya — Voice Copilot"
            className="relative w-14 h-14 rounded-full flex items-center justify-center shadow-[0_8px_28px_rgba(99,102,241,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 group transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-violet-400/40 maya-fab-halo pointer-events-none"
            />
            <span
              className="relative w-14 h-14 rounded-full overflow-hidden border border-white/35 flex items-center justify-center"
              style={{ backgroundColor: "#141833" }}
            >
              <span
                aria-hidden="true"
                className="absolute -inset-3 maya-aurora-1 opacity-95"
                style={{
                  background:
                    "conic-gradient(from 0deg, #38BDF8, #6366F1, #A855F7, #EC4899, #38BDF8)",
                  filter: "blur(6px)",
                }}
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle at 35% 25%, rgba(255,255,255,0.45) 0%, transparent 55%)",
                }}
              />
              <Sparkles className="relative w-5 h-5 text-white drop-shadow" />
            </span>
          </button>
        </div>
      )}

      {/* Full-Screen Spotlight Voice Copilot Overlay OR Compact Live Automation Dock */}
      {isOpen && isDocked && (
        <>
          <MayaSiriEdgeGlow state={state} audioLevel={audioLevel} />
          <div
            data-maya-ui="true"
            role="dialog"
            aria-label="Maya Automation Dock"
            className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[65] w-[320px] sm:w-[360px] rounded-2xl bg-[#101428]/95 border border-white/20 backdrop-blur-xl shadow-elevated p-3.5 space-y-2.5 animate-fade-in-up"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse shrink-0" />
                <span className="text-xs font-semibold text-white truncate">
                  Maya · {STATE_LABELS[state] || "Active"}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDocked(false)}
                  aria-label="Expand Maya"
                  title="Expand Maya"
                  className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => closeMaya(false)}
                  aria-label="Stop Maya"
                  title="Stop Maya"
                  className="px-2 py-1 rounded-lg bg-red-500/20 border border-red-400/35 text-red-200 hover:bg-red-500/35 text-[11px] font-semibold transition-colors"
                >
                  Stop
                </button>
              </div>
            </div>

            {userTranscript && (
              <p className="text-[11px] text-sky-200/90 truncate">
                &ldquo;{userTranscript}&rdquo;
              </p>
            )}

            <MayaTaskPanel
              steps={taskSteps}
              pendingApproval={pendingApproval}
              onApprove={() => void approvePendingAction()}
              onCancelApproval={cancelPendingAction}
              compact
            />

            <form onSubmit={handleTextSubmit} className="flex items-center gap-1.5">
              <input
                value={typedQuery}
                onChange={(e) => setTypedQuery(e.target.value)}
                placeholder="Next command..."
                className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-300/80 focus:outline-none focus:border-violet-400"
              />
              <button
                type="submit"
                disabled={!typedQuery.trim()}
                aria-label="Send command"
                className="p-1.5 rounded-lg bg-violet-500 hover:bg-violet-600 text-white disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </>
      )}

      {isOpen && !isDocked && (
        <>
          <MayaSiriEdgeGlow state={state} audioLevel={audioLevel} />
          <div
            data-maya-ui="true"
            role="dialog"
            aria-modal="true"
            aria-label="Maya AI Voice Copilot"
            className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-4 py-6 sm:p-8 ${
              state === "closing" ? "maya-backdrop-exit" : "maya-backdrop-enter"
            }`}
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(20, 22, 52, 0.72) 0%, rgba(7, 9, 22, 0.86) 76%)",
              backdropFilter: "blur(26px) saturate(145%)",
              WebkitBackdropFilter: "blur(26px) saturate(145%)",
            }}
          >
          {/* Top Bar */}
          <div className="w-full max-w-4xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${
                  liveConnected ? "bg-sky-400" : "bg-violet-400"
                }`}
              />
              <span className="text-sm font-semibold text-white tracking-tight">
                Maya
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-sky-200 hidden sm:inline">
                {liveConnected ? "Gemini Live Audio" : "Voice Copilot"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {voiceSupported && (
                <button
                  type="button"
                  onClick={() => setWakeWordEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    wakeWordEnabled
                      ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                      : "bg-white/10 border-white/15 text-ink-inverse-muted hover:text-white"
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    {wakeWordEnabled ? '"Hey Maya" On' : 'Enable "Hey Maya"'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsDocked(true)}
                aria-label="Minimize Maya to dock"
                title="View website live"
                className="p-2 rounded-full bg-white/10 border border-white/15 text-white hover:bg-white/20 transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => closeMaya(false)}
                aria-label="Stop Maya"
                className="p-2 rounded-full bg-white/10 border border-white/15 text-white hover:bg-white/20 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Centerpiece: Animated Orb + Waveform + Transcript */}
          <div className="flex-1 w-full max-w-2xl flex flex-col items-center justify-center gap-4 my-4">
            <MayaOrb
              state={state}
              audioLevel={audioLevel}
              onClick={() => {
                if (state === "speaking") {
                  interruptSpeaking();
                } else if (state !== "thinking" && state !== "closing") {
                  startListening();
                }
              }}
            />

            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-200/90">
              {STATE_LABELS[state] || "Ready"}
            </p>

            <MayaWaveform bars={bars} state={state} />

            <MayaTranscript
              state={state}
              userTranscript={userTranscript}
              response={lastResponse}
              error={error}
            />

            <MayaTaskPanel
              steps={taskSteps}
              pendingApproval={pendingApproval}
              onApprove={() => void approvePendingAction()}
              onCancelApproval={cancelPendingAction}
            />

            {!lastResponse && state !== "thinking" && state !== "closing" && (
              <div className="flex flex-wrap justify-center gap-2 pt-2 max-w-xl">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendTextQuery(prompt)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.08] border border-white/15 text-ink-inverse hover:bg-white/[0.16] hover:text-white transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Controls: Mic Button + Type Fallback */}
          <div className="w-full max-w-xl space-y-2">
            <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (state === "speaking") {
                    interruptSpeaking();
                  } else {
                    startListening();
                  }
                }}
                aria-label="Speak to Maya"
                className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center border transition-all ${
                  state === "listening"
                    ? "bg-accent-amber border-accent-gold text-white shadow-[0_0_20px_rgba(200,109,45,0.5)]"
                    : "bg-white/10 border-white/20 text-white hover:bg-white/20"
                }`}
              >
                {voiceSupported ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4 opacity-70" />
                )}
              </button>
              <input
                value={typedQuery}
                onChange={(e) => setTypedQuery(e.target.value)}
                placeholder='Ask Maya anything, or say "Okay Maya, thank you"…'
                className="flex-1 rounded-full bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-white placeholder:text-ink-inverse-muted focus:outline-none focus:border-accent-gold focus:bg-white/15 transition-colors"
              />
              <button
                type="submit"
                disabled={!typedQuery.trim() || state === "thinking"}
                aria-label="Send question to Maya"
                className="shrink-0 w-11 h-11 rounded-full bg-accent-amber text-white flex items-center justify-center hover:bg-accent-amber-hover disabled:opacity-40 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <p className="text-center text-[11px] text-ink-inverse-muted/80">
              Say &ldquo;Okay Maya, thank you&rdquo; to close · Answers use live Retail IQ store data
            </p>
          </div>
          </div>
        </>
      )}
    </>
  );
}
