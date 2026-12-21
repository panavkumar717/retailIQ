"use client";

import React, { useEffect, useRef } from "react";
import { MayaState } from "@/hooks/useMayaVoice";

interface MayaSiriEdgeGlowProps {
  state: MayaState;
  audioLevel: number;
}

const EDGE_PALETTE: Array<[number, number, number]> = [
  [56, 189, 248],   // sky cyan
  [99, 102, 241],   // electric indigo
  [168, 85, 247],   // vivid purple
  [236, 72, 153],   // rose pink
  [59, 130, 246],   // luminous blue
];

/**
 * Silky 60fps HTML5 Canvas Apple Intelligence / Siri-style bubbly glowing
 * boundary running smoothly around all 4 edges of the viewport.
 */
export function MayaSiriEdgeGlow({ state, audioLevel }: MayaSiriEdgeGlowProps) {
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

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    let t = 0;
    let smoothLevel = 0;
    let smoothAlpha = 0;
    let last = performance.now();

    const drawEdgeBlob = (
      x: number,
      y: number,
      radius: number,
      color: [number, number, number],
      alpha: number
    ) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`);
      grad.addColorStop(0.45, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha * 0.42})`);
      grad.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const targetLevel = s === "listening" || s === "speaking" ? levelRef.current : s === "thinking" ? 0.3 : 0.1;
      const targetAlpha = s === "closing" ? 0 : 0.85 + smoothLevel * 0.15;
      const speed = s === "thinking" ? 1.55 : s === "speaking" ? 1.25 : 0.85;

      const ease = 1 - Math.exp(-7 * dt);
      smoothLevel += (targetLevel - smoothLevel) * ease;
      smoothAlpha += (targetAlpha - smoothAlpha) * (1 - Math.exp(-5 * dt));
      t += dt * speed;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // Bubbly orbiting light cushions traveling smoothly around all 4 viewport edges
      const baseRadius = Math.max(130, Math.min(w, h) * 0.24) * (1 + smoothLevel * 0.25);
      const count = 10;
      const perimeter = 2 * (w + h);

      for (let i = 0; i < count; i++) {
        const u = ((i / count) + t * 0.045) % 1;
        let d = u * perimeter;
        let x = 0;
        let y = 0;

        if (d < w) {
          x = d;
          y = 0;
        } else if (d < w + h) {
          x = w;
          y = d - w;
        } else if (d < 2 * w + h) {
          x = w - (d - (w + h));
          y = h;
        } else {
          x = 0;
          y = h - (d - (2 * w + h));
        }

        const pulse = 0.85 + Math.sin(t * 2.1 + i * 1.4) * 0.2;
        const color = EDGE_PALETTE[i % EDGE_PALETTE.length];
        drawEdgeBlob(x, y, baseRadius * pulse, color, 0.48 * smoothAlpha);
      }

      // Crisp iridescent thin rim right along the viewport perimeter
      const rim = ctx.createLinearGradient(
        w * (0.5 + Math.sin(t * 0.7) * 0.5),
        0,
        w * (0.5 - Math.sin(t * 0.7) * 0.5),
        h
      );
      rim.addColorStop(0, `rgba(56, 189, 248, ${0.88 * smoothAlpha})`);
      rim.addColorStop(0.32, `rgba(99, 102, 241, ${0.85 * smoothAlpha})`);
      rim.addColorStop(0.66, `rgba(168, 85, 247, ${0.88 * smoothAlpha})`);
      rim.addColorStop(1, `rgba(236, 72, 153, ${0.88 * smoothAlpha})`);

      ctx.strokeStyle = rim;
      ctx.lineWidth = 6 + smoothLevel * 6;
      ctx.strokeRect(0, 0, w, h);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-screen h-screen z-[60] pointer-events-none"
    />
  );
}
