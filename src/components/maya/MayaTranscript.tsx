"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { MayaResponse } from "@/services/mayaService";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaTranscriptProps {
  state: MayaState;
  userTranscript: string;
  response: MayaResponse | null;
  error: string;
}

const TONE_STYLES: Record<string, string> = {
  success: "bg-emerald-500/15 border-emerald-400/30 text-emerald-200",
  warning: "bg-amber-500/15 border-amber-400/30 text-amber-200",
  danger: "bg-red-500/15 border-red-400/30 text-red-200",
  default: "bg-white/10 border-white/15 text-ink-inverse",
};

export function MayaTranscript({
  state,
  userTranscript,
  response,
  error,
}: MayaTranscriptProps) {
  return (
    <div className="w-full max-w-xl text-center space-y-3 px-2">
      {userTranscript && (
        <p className="text-sm sm:text-base text-ink-inverse-muted font-medium leading-snug">
          &ldquo;{userTranscript}&rdquo;
        </p>
      )}

      {error && (
        <p className="text-xs sm:text-sm text-red-200 bg-red-500/15 border border-red-400/30 rounded-xl px-4 py-2.5">
          {error}
        </p>
      )}

      {response && state !== "activating" && (
        <div className="rounded-2xl bg-white/[0.08] border border-white/15 backdrop-blur-md px-5 py-4 space-y-3 animate-fade-in-up text-left shadow-elevated">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-accent-gold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{response.title}</span>
            </div>
            {response.aiEnhanced && (
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/20">
                Maya Live
              </span>
            )}
          </div>

          <p className="text-sm sm:text-[15px] text-white leading-relaxed">
            {response.reply}
          </p>

          {response.highlights.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {response.highlights.map((h) => (
                <div
                  key={h.label}
                  className={`rounded-xl border px-3 py-2 ${
                    TONE_STYLES[h.tone || "default"]
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-[0.04em] opacity-75 truncate">
                    {h.label}
                  </p>
                  <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 truncate text-white">
                    {h.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
