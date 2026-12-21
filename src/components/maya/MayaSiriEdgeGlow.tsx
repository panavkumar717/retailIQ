"use client";

import React from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaSiriEdgeGlowProps {
  state: MayaState;
  audioLevel: number;
}

/**
 * Apple Siri / Apple Intelligence-style luminous bubbly aura that wraps
 * continuously around all four edges of the viewport while Maya is active.
 */
export function MayaSiriEdgeGlow({ state, audioLevel }: MayaSiriEdgeGlowProps) {
  const isClosing = state === "closing";
  const isThinking = state === "thinking";
  const isSpeaking = state === "speaking";

  const glowIntensity =
    state === "listening"
      ? 0.72 + audioLevel * 0.28
      : state === "speaking"
      ? 0.78 + audioLevel * 0.22
      : state === "thinking"
      ? 0.85
      : 0.65;

  const rimThickness =
    state === "listening" || state === "speaking"
      ? Math.round(10 + audioLevel * 8)
      : 10;

  const gradientPalette = isThinking
    ? "conic-gradient(from 0deg, #1E5647, #D69E36, #F4D58D, #4E8B78, #C86D2D, #D69E36, #1E5647)"
    : isSpeaking
    ? "conic-gradient(from 0deg, #2DD4BF, #D69E36, #C86D2D, #1E5647, #F59E0B, #34D399, #2DD4BF)"
    : "conic-gradient(from 0deg, #2DD4BF, #1E5647, #4E8B78, #D69E36, #10B981, #C86D2D, #2DD4BF)";

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[60] pointer-events-none overflow-hidden ${
        isClosing ? "siri-edge-exit" : "siri-edge-enter"
      }`}
    >
      {/* Crisp multi-color luminous rim wrapping all 4 edges */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: glowIntensity,
          padding: `${rimThickness}px`,
          WebkitMask:
            "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      >
        <div
          className="absolute -inset-[45%] siri-edge-flow"
          style={{
            background: gradientPalette,
            filter: "blur(6px)",
          }}
        />
      </div>

      {/* Soft inner diffused bloom along all 4 boundaries */}
      <div
        className="absolute inset-0 transition-all duration-200"
        style={{
          opacity: glowIntensity * 0.9,
          boxShadow: isThinking
            ? "inset 0 0 42px 6px rgba(214, 158, 54, 0.42), inset 0 0 90px 10px rgba(78, 139, 120, 0.30)"
            : isSpeaking
            ? "inset 0 0 48px 8px rgba(200, 109, 45, 0.36), inset 0 0 96px 12px rgba(45, 212, 191, 0.30)"
            : "inset 0 0 46px 8px rgba(45, 212, 191, 0.34), inset 0 0 96px 12px rgba(214, 158, 54, 0.24)",
        }}
      />

      {/* Organic drifting bubbly glow cushions around the edges */}
      <span
        className="absolute -top-16 -left-12 w-72 h-44 rounded-full siri-blob-a"
        style={{
          background:
            "radial-gradient(circle, rgba(45,212,191,0.52) 0%, rgba(30,86,71,0) 70%)",
          filter: "blur(28px)",
        }}
      />
      <span
        className="absolute -top-14 -right-12 w-80 h-44 rounded-full siri-blob-b"
        style={{
          background:
            "radial-gradient(circle, rgba(214,158,54,0.48) 0%, rgba(200,109,45,0) 72%)",
          filter: "blur(30px)",
        }}
      />
      <span
        className="absolute -bottom-16 left-[12%] w-96 h-48 rounded-full siri-blob-b"
        style={{
          background:
            "radial-gradient(circle, rgba(52,211,153,0.45) 0%, rgba(22,36,32,0) 72%)",
          filter: "blur(32px)",
        }}
      />
      <span
        className="absolute -bottom-16 right-[10%] w-80 h-48 rounded-full siri-blob-a"
        style={{
          background:
            "radial-gradient(circle, rgba(200,109,45,0.46) 0%, rgba(214,158,54,0) 72%)",
          filter: "blur(30px)",
        }}
      />
    </div>
  );
}
