import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { expireDueOrders } from "@/lib/orders";
import { readDatabase, writeDatabase } from "@/lib/store";

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  const provided = header.startsWith("Bearer ")
    ? header.slice(7)
    : request.headers.get("x-cron-secret") || "";
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Scheduled expiry endpoint for an external cron (e.g. every minute).
 * Protected by CRON_SECRET (`Authorization: Bearer <secret>` or `x-cron-secret`).
 * Idempotent: running it repeatedly only expires orders that are still PENDING and overdue.
 * (The in-process scheduler in instrumentation.ts runs the same logic every minute.)
 */
export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not configured on the server." }, { status: 503 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = readDatabase();
  const expired = expireDueOrders(db);
  if (expired > 0) writeDatabase(db);
  return NextResponse.json({ expired, ranAt: new Date().toISOString() });
}
