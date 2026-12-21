"use client";

import React from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaWaveformProps {
  bars: number[];
  state: MayaState;
}

export function MayaWaveform({ bars, state }: MayaWaveformProps) {
  const active = state === "listening" || state === "speaking";
  const barColor =
    state === "speaking"
      ? "bg-accent-gold"
      : state === "thinking"
      ? "bg-amber-300/80"
      : "bg-emerald-300";

  return (
    <div
      aria-hidden="true"
      className="h-10 flex items-center justify-center gap-1"
    >
      {bars.map((height, idx) => {
        const px = active
          ? Math.max(5, Math.round(height * 34))
          : state === "thinking"
          ? Math.max(5, Math.round((0.3 + Math.sin(idx * 0.65) * 0.25) * 20))
          : 5;
        return (
          <span
            key={idx}
            className={`w-1 rounded-full transition-[height,opacity] duration-100 ease-out ${barColor} ${
              active ? "opacity-90" : "opacity-35"
            }`}
            style={{ height: `${px}px` }}
          />
        );
      })}
    </div>
  );
}
