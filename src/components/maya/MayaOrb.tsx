"use client";

import React from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaOrbProps {
  state: MayaState;
  audioLevel: number;
  onClick?: () => void;
}

export function MayaOrb({ state, audioLevel, onClick }: MayaOrbProps) {
  const reactiveScale =
    state === "listening"
      ? 1 + audioLevel * 0.16
      : state === "speaking"
      ? 1 + audioLevel * 0.12
      : 1;

  const isClosing = state === "closing";
  const isThinking = state === "thinking";
  const isSpeaking = state === "speaking";
  const isListening = state === "listening";

  const auraColor = isThinking
    ? "rgba(214, 158, 54, 0.42)"
    : isSpeaking
    ? "rgba(200, 109, 45, 0.36)"
    : "rgba(78, 139, 120, 0.45)";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        isSpeaking
          ? "Interrupt Maya and speak"
          : isListening
          ? "Maya is listening"
          : "Tap to talk to Maya"
      }
      className={`relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center focus:outline-none group ${
        isClosing ? "maya-orb-exit" : "maya-orb-enter"
      }`}
    >
      {/* Expanding ambient outer ripples */}
      {(isListening || isSpeaking || state === "activating") && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-4 rounded-full border border-emerald-300/35 maya-ripple pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute inset-4 rounded-full border border-accent-gold/30 maya-ripple-delayed pointer-events-none"
          />
        </>
      )}

      {/* Soft radial glow halo behind orb */}
      <span
        aria-hidden="true"
        className="absolute -inset-6 rounded-full transition-all duration-500 pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${auraColor} 0%, rgba(22, 36, 32, 0) 68%)`,
          transform: `scale(${reactiveScale * 1.06})`,
        }}
      />

      {/* Outer counter-rotating orbital ring */}
      <span
        aria-hidden="true"
        className={`absolute inset-1 rounded-full border border-white/15 pointer-events-none ${
          isThinking ? "maya-ring-think" : "maya-ring-cw"
        }`}
        style={{
          background: isThinking
            ? "conic-gradient(from 0deg, transparent 0%, rgba(214,158,54,0.75) 22%, transparent 45%)"
            : "conic-gradient(from 0deg, transparent 0%, rgba(125,211,182,0.45) 18%, transparent 35%, rgba(214,158,54,0.35) 65%, transparent 82%)",
          WebkitMask:
            "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))",
          mask:
            "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))",
        }}
      />

      {/* Inner subtle arc ring */}
      <span
        aria-hidden="true"
        className="absolute inset-5 rounded-full pointer-events-none maya-ring-ccw"
        style={{
          background:
            "conic-gradient(from 90deg, transparent 0%, rgba(255,255,255,0.28) 14%, transparent 32%)",
          WebkitMask:
            "radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 0.5px))",
          mask:
            "radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 0.5px))",
        }}
      />

      {/* Main luminous sphere container */}
      <span
        className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-full overflow-hidden shadow-[0_0_50px_rgba(78,139,120,0.45),inset_0_2px_20px_rgba(255,255,255,0.35)] border border-white/25 transition-transform duration-150 ease-out ${
          !isListening && !isSpeaking ? "maya-breathe" : ""
        }`}
        style={{
          transform: `scale(${reactiveScale})`,
          backgroundColor: "#0E241E",
        }}
      >
        {/* Aurora Layer 1 — deep emerald, luminous teal & gold */}
        <span
          aria-hidden="true"
          className="absolute -inset-6 maya-aurora-1 opacity-95"
          style={{
            background: isThinking
              ? "conic-gradient(from 0deg, #1E5647, #D69E36, #4E8B78, #F4D58D, #1E5647)"
              : isSpeaking
              ? "conic-gradient(from 0deg, #1E5647, #C86D2D, #D69E36, #4E8B78, #1E5647)"
              : "conic-gradient(from 0deg, #134E4A, #2DD4BF, #1E5647, #D69E36, #134E4A)",
            filter: "blur(14px)",
          }}
        />

        {/* Aurora Layer 2 — warm ivory & terracotta fluid highlight */}
        <span
          aria-hidden="true"
          className="absolute -inset-4 maya-aurora-2 opacity-75 mix-blend-screen"
          style={{
            background:
              "radial-gradient(circle at 30% 30%, rgba(255,248,231,0.75) 0%, rgba(214,158,54,0.3) 35%, transparent 65%), radial-gradient(circle at 75% 75%, rgba(78,139,120,0.85) 0%, rgba(200,109,45,0.25) 45%, transparent 72%)",
            filter: "blur(10px)",
          }}
        />

        {/* Crisp glass specular dome reflection */}
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 34% 24%, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.08) 28%, transparent 55%), radial-gradient(circle at 50% 105%, rgba(14,36,30,0.55) 0%, transparent 55%)",
          }}
        />

        {/* Subtle inner core shimmer */}
        <span
          aria-hidden="true"
          className="absolute inset-6 rounded-full pointer-events-none transition-opacity duration-300"
          style={{
            background:
              "radial-gradient(circle, rgba(255,252,240,0.55) 0%, transparent 72%)",
            opacity: isSpeaking ? 0.9 : isThinking ? 0.75 : isListening ? 0.55 + audioLevel * 0.4 : 0.45,
          }}
        />
      </span>
    </button>
  );
}
