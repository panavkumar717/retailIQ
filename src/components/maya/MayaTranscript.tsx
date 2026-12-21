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

      {response &&
        state !== "activating" &&
        ((response.highlights && response.highlights.length > 0) ||
          (response.items && response.items.length > 0)) && (
          <div className="rounded-2xl bg-white/[0.08] border border-white/15 backdrop-blur-md px-5 py-4 space-y-3 animate-fade-in-up text-left shadow-elevated">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-sky-200">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              <span>{response.title}</span>
            </div>

            {response.highlights.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

            {response.items && response.items.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {response.items.map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-xs"
                  >
                    <span className="font-medium text-white truncate">
                      {item.label}
                    </span>
                    <span className="text-sky-200/90 tabular-nums shrink-0">
                      {item.meta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
    </div>
  );
}
