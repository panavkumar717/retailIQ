"use client";

import { useEffect, useRef, useState } from "react";
import type React from "react";

interface Offset {
  x: number;
  y: number;
}

/**
 * Enables smooth pointer-based dragging for centered modal dialogs from their header handle.
 * Automatically resets position whenever `resetKey` changes (e.g., modal opens/switches item).
 */
export function useDraggableModal(resetKey: string | boolean | null | undefined) {
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const draggingRef = useRef(false);
  const startRef = useRef<{ pointerX: number; pointerY: number; originX: number; originY: number }>({
    pointerX: 0,
    pointerY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    setOffset({ x: 0, y: 0 });
  }, [resetKey]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - startRef.current.pointerX;
      const dy = e.clientY - startRef.current.pointerY;
      const maxX = Math.max(120, window.innerWidth * 0.45);
      const maxY = Math.max(100, window.innerHeight * 0.42);
      setOffset({
        x: Math.max(-maxX, Math.min(maxX, startRef.current.originX + dx)),
        y: Math.max(-maxY, Math.min(maxY, startRef.current.originY + dy)),
      });
    };

    const onPointerUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    // Do not initiate dragging when clicking interactive controls inside the header.
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea")) return;

    draggingRef.current = true;
    setIsDragging(true);
    startRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  return {
    offset,
    isDragging,
    modalStyle: {
      position: "relative",
      left: `${offset.x}px`,
      top: `${offset.y}px`,
    } as React.CSSProperties,
    dragHandleProps: {
      onPointerDown: handlePointerDown,
    },
  };
}
