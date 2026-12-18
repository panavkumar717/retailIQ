import { expireDueOrders } from "@/lib/orders";
import { readDatabase, writeDatabase } from "@/lib/store";

const INTERVAL_MS = 60 * 1000;
const g = globalThis as unknown as { __retailiqExpiryTimer?: ReturnType<typeof setInterval> };

export function runExpirySweep(): number {
  try {
    const db = readDatabase();
    const expired = expireDueOrders(db);
    if (expired > 0) {
      writeDatabase(db);
      console.log(`[retailiq] expired ${expired} customer order(s); reservations released`);
    }
    return expired;
  } catch (error) {
    console.error("[retailiq] expiry sweep failed:", error);
    return 0;
  }
}

export function startOrderExpiryScheduler() {
  if (g.__retailiqExpiryTimer) return; // already running (HMR / repeated register)
  runExpirySweep();
  g.__retailiqExpiryTimer = setInterval(runExpirySweep, INTERVAL_MS);
  g.__retailiqExpiryTimer.unref?.();
}
