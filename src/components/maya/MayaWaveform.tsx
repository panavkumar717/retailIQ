"use client";

import React from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaWaveformProps {
  bars: number[];
  state: MayaState;
}

export function MayaWaveform({ bars, state }: MayaWaveformProps) {
  const active = state === "listening" || state === "speaking";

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
        const pct = idx / Math.max(1, bars.length - 1);
        const bg =
          pct < 0.35
            ? "from-sky-400 to-indigo-400"
            : pct < 0.7
            ? "from-indigo-400 to-violet-400"
            : "from-violet-400 to-pink-400";
        return (
          <span
            key={idx}
            className={`w-1 rounded-full bg-gradient-to-t ${bg} transition-[height,opacity] duration-100 ease-out ${
              active ? "opacity-95" : "opacity-35"
            }`}
            style={{ height: `${px}px` }}
          />
        );
      })}
    </div>
  );
}
