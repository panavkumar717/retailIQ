"use client";

import React, { useEffect, useRef } from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaOrbProps {
  state: MayaState;
  audioLevel: number;
  onClick?: () => void;
}

const LOBES = [
  { rBase: 0.42, fx: 0.9, fy: 1.3, px: 0.0, py: 1.2, color: [56, 189, 248] },   // cyan-blue
  { rBase: 0.46, fx: 1.1, fy: 0.8, px: 2.1, py: 0.4, color: [99, 102, 241] },   // indigo
  { rBase: 0.44, fx: 0.7, fy: 1.5, px: 4.0, py: 2.7, color: [168, 85, 247] },   // vivid violet
  { rBase: 0.38, fx: 1.4, fy: 1.0, px: 1.4, py: 4.2, color: [236, 72, 153] },   // orchid pink
  { rBase: 0.34, fx: 1.2, fy: 1.7, px: 3.1, py: 1.8, color: [59, 130, 246] },   // royal blue
  { rBase: 0.30, fx: 0.8, fy: 1.1, px: 5.1, py: 3.5, color: [196, 181, 253] },  // soft pearl violet
];

export function MayaOrb({ state, audioLevel, onClick }: MayaOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<MayaState>(state);
  const levelRef = useRef<number>(audioLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 260;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let phase = 0;
    let smoothLevel = 0;
    let smoothSpeed = 0.014;
    let smoothRadius = 0.3;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      const targetLevel = s === "listening" || s === "speaking" ? levelRef.current : s === "thinking" ? 0.32 : 0.08;
      const targetSpeed =
        s === "thinking" ? 2.4 : s === "speaking" ? 1.85 : s === "listening" ? 1.35 : s === "activating" ? 1.9 : 0.9;
      const targetRadius =
        s === "closing"
          ? 0.08
          : s === "activating"
          ? 0.34
          : 0.32 + smoothLevel * 0.055;

      // Exponential smoothing for silky 60fps transitions
      const ease = 1 - Math.exp(-8 * dt);
      smoothLevel += (targetLevel - smoothLevel) * ease;
      smoothSpeed += (targetSpeed - smoothSpeed) * (1 - Math.exp(-5 * dt));
      smoothRadius += (targetRadius - smoothRadius) * ease;
      phase += dt * smoothSpeed;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const R = size * smoothRadius;

      // Soft outer radiant bloom
      const halo = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.65);
      if (s === "thinking") {
        halo.addColorStop(0, "rgba(168, 85, 247, 0.42)");
        halo.addColorStop(0.45, "rgba(99, 102, 241, 0.22)");
        halo.addColorStop(1, "rgba(99, 102, 241, 0)");
      } else if (s === "speaking") {
        halo.addColorStop(0, "rgba(236, 72, 153, 0.38)");
        halo.addColorStop(0.42, "rgba(139, 92, 246, 0.25)");
        halo.addColorStop(1, "rgba(56, 189, 248, 0)");
      } else {
        halo.addColorStop(0, "rgba(56, 189, 248, 0.38)");
        halo.addColorStop(0.45, "rgba(129, 140, 248, 0.24)");
        halo.addColorStop(1, "rgba(168, 85, 247, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Clip inside main fluid sphere
      ctx.save();
      ctx.beginPath();
      const wobblePts = 72;
      const wobbleAmp = (s === "listening" || s === "speaking" ? 0.032 + smoothLevel * 0.05 : 0.014) * R;
      for (let i = 0; i <= wobblePts; i++) {
        const angle = (i / wobblePts) * Math.PI * 2;
        const w =
          Math.sin(angle * 3 + phase * 1.9) * wobbleAmp * 0.55 +
          Math.cos(angle * 4 - phase * 1.4) * wobbleAmp * 0.45;
        const rx = cx + Math.cos(angle) * (R + w);
        const ry = cy + Math.sin(angle) * (R + w);
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.clip();

      // Deep luminous indigo-midnight base inside orb
      const base = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.1, cx, cy, R * 1.1);
      base.addColorStop(0, "#1E1B4B");
      base.addColorStop(0.65, "#151936");
      base.addColorStop(1, "#0B1026");
      ctx.fillStyle = base;
      ctx.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6);

      // Additive fluid plasma lobes (Siri / OpenAI liquid light look)
      ctx.globalCompositeOperation = "screen";
      for (const lobe of LOBES) {
        const ox = Math.sin(phase * lobe.fx + lobe.px) * R * (0.36 + smoothLevel * 0.14);
        const oy = Math.cos(phase * lobe.fy + lobe.py) * R * (0.36 + smoothLevel * 0.14);
        const lr = R * (lobe.rBase + 0.42 + smoothLevel * 0.18);
        const [r, g, b] = lobe.color;
        const grad = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, lr);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.88)`);
        grad.addColorStop(0.48, `rgba(${r}, ${g}, ${b}, 0.42)`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, lr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous breathing pearl core
      const coreR = R * (0.34 + smoothLevel * 0.22);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, "rgba(255, 255, 255, 0.72)");
      core.addColorStop(0.45, "rgba(224, 231, 255, 0.28)");
      core.addColorStop(1, "rgba(196, 181, 253, 0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Top-left glass specular highlight
      ctx.globalCompositeOperation = "source-over";
      const spec = ctx.createRadialGradient(cx - R * 0.32, cy - R * 0.36, 2, cx - R * 0.28, cy - R * 0.3, R * 0.65);
      spec.addColorStop(0, "rgba(255, 255, 255, 0.45)");
      spec.addColorStop(0.35, "rgba(255, 255, 255, 0.08)");
      spec.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Delicate glowing outer rim stroke
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= wobblePts; i++) {
        const angle = (i / wobblePts) * Math.PI * 2;
        const w =
          Math.sin(angle * 3 + phase * 1.9) * wobbleAmp * 0.55 +
          Math.cos(angle * 4 - phase * 1.4) * wobbleAmp * 0.45;
        const rx = cx + Math.cos(angle) * (R + w);
        const ry = cy + Math.sin(angle) * (R + w);
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      const rim = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      rim.addColorStop(0, "rgba(186, 230, 253, 0.72)");
      rim.addColorStop(0.5, "rgba(216, 180, 254, 0.55)");
      rim.addColorStop(1, "rgba(249, 168, 212, 0.68)");
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        state === "speaking"
          ? "Interrupt Maya and speak"
          : state === "listening"
          ? "Maya is listening"
          : "Tap to talk to Maya"
      }
      className={`relative w-[260px] h-[260px] flex items-center justify-center focus:outline-none cursor-pointer ${
        state === "closing" ? "maya-orb-exit" : "maya-orb-enter"
      }`}
    >
      <canvas
        ref={canvasRef}
        className="w-[260px] h-[260px] block pointer-events-none"
      />
    </button>
  );
}
