"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatCountdown, remainingFromServer } from "@/lib/order-client";

/** Display-only countdown. The backend timestamp stays the source of truth. */
export function OrderCountdown({
  expiresAt,
  serverNow,
  fetchedAt,
  onElapsed,
}: {
  expiresAt: string;
  serverNow: string;
  fetchedAt: number;
  onElapsed?: () => void;
}) {
  const [ms, setMs] = useState(() => remainingFromServer(expiresAt, serverNow, fetchedAt));
  const elapsedRef = useRef(onElapsed);
  useEffect(() => {
    elapsedRef.current = onElapsed;
  });

  useEffect(() => {
    let fired = false;
    const tick = () => {
      const left = remainingFromServer(expiresAt, serverNow, fetchedAt);
      setMs(left);
      if (left <= 0 && !fired) {
        fired = true;
        elapsedRef.current?.();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [expiresAt, serverNow, fetchedAt]);

  return (
    <span className={ms <= 10 * 60 * 1000 ? "text-status-danger" : ""}>
      {ms > 0 ? formatCountdown(ms) : "00:00:00"}
    </span>
  );
}
