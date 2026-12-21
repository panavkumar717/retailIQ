"use client";

import React, { useState } from "react";
import { Mic, MicOff, Send, Sparkles, Volume2, X } from "lucide-react";
import { useMayaVoice } from "@/hooks/useMayaVoice";
import { MayaOrb } from "@/components/maya/MayaOrb";
import { MayaWaveform } from "@/components/maya/MayaWaveform";
import { MayaTranscript } from "@/components/maya/MayaTranscript";
import { MayaSiriEdgeGlow } from "@/components/maya/MayaSiriEdgeGlow";

const SUGGESTED_PROMPTS = [
  "How is my business performing today?",
  "Which products are about to expire?",
  "Christmas is coming. What should I stock up on?",
  "Which products are selling slowly?",
  "What should I do to reduce expiry loss?",
];

const STATE_LABELS: Record<string, string> = {
  activating: "Waking Maya…",
  listening: "Listening… speak naturally",
  thinking: "Analysing your store data…",
  speaking: "Speaking · tap orb to interrupt",
  closing: "See you soon",
};

export function MayaAssistant() {
  const {
    state,
    isOpen,
    voiceSupported,
    wakeWordEnabled,
    setWakeWordEnabled,
    userTranscript,
    lastResponse,
    error,
    audioLevel,
    bars,
    openMaya,
    closeMaya,
    startListening,
    interruptSpeaking,
    sendTextQuery,
  } = useMayaVoice();

  const [typedQuery, setTypedQuery] = useState("");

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
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-bg-sidebar/95 text-emerald-200 border border-emerald-400/30 text-[11px] font-medium shadow-elevated">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Say &ldquo;Hey Maya&rdquo;
            </span>
          )}
          <button
            type="button"
            onClick={() => openMaya()}
            aria-label="Open Maya AI Voice Copilot"
            title="Hey Maya — Voice Copilot"
            className="relative w-14 h-14 rounded-full flex items-center justify-center shadow-[0_6px_24px_rgba(22,36,32,0.38)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold focus-visible:ring-offset-2 group transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-emerald-400/35 maya-fab-halo pointer-events-none"
            />
            <span
              className="relative w-14 h-14 rounded-full overflow-hidden border border-white/30 flex items-center justify-center"
              style={{ backgroundColor: "#0E241E" }}
            >
              <span
                aria-hidden="true"
                className="absolute -inset-3 maya-aurora-1 opacity-90"
                style={{
                  background:
                    "conic-gradient(from 0deg, #134E4A, #2DD4BF, #1E5647, #D69E36, #134E4A)",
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

      {/* Full-Screen Spotlight Voice Copilot Overlay + Siri Bubbly Edge Aura */}
      {isOpen && (
        <>
          <MayaSiriEdgeGlow state={state} audioLevel={audioLevel} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Maya AI Voice Copilot"
            className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-4 py-6 sm:p-8 ${
              state === "closing" ? "maya-backdrop-exit" : "maya-backdrop-enter"
            }`}
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(20, 44, 38, 0.72) 0%, rgba(10, 18, 16, 0.84) 76%)",
              backdropFilter: "blur(24px) saturate(135%)",
              WebkitBackdropFilter: "blur(24px) saturate(135%)",
            }}
          >
          {/* Top Bar */}
          <div className="w-full max-w-4xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-accent-gold animate-pulse" />
              <span className="text-sm font-semibold text-white tracking-tight">
                Maya
              </span>
              <span className="text-xs text-ink-inverse-muted hidden sm:inline">
                Retail IQ Voice Copilot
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
                onClick={() => closeMaya(false)}
                aria-label="Close Maya"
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

            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-200/90">
              {STATE_LABELS[state] || "Ready"}
            </p>

            <MayaWaveform bars={bars} state={state} />

            <MayaTranscript
              state={state}
              userTranscript={userTranscript}
              response={lastResponse}
              error={error}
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
