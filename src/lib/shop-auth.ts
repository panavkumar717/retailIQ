import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { RetailDatabase } from "@/types/retail";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { OrderError } from "@/lib/orders";

/**
 * Returns true when the request comes from a signed-in shopkeeper.
 * - Supabase configured: a valid Supabase session.
 * - Local mode: the `retailiq_session` cookie must reference an existing local user.
 *
 * Customer-facing order APIs never use this; shopkeeper-only order APIs
 * (verify QR, confirm pickup, order lists, reservations) require it so a
 * customer holding their own QR token cannot complete their own pickup.
 */
export async function isShopkeeper(db: RetailDatabase): Promise<boolean> {
  try {
    if (isSupabaseServerConfigured()) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        if (data?.user) return true;
      }
    }
    const raw = (await cookies()).get("retailiq_session")?.value;
    if (!raw) return false;
    const session = JSON.parse(Buffer.from(raw, "base64url").toString("utf-8")) as {
      id?: string;
      email?: string;
    };
    const users = (db as RetailDatabase & { users?: { id: string; email: string }[] }).users || [];
    return users.some((u) => u.id === session.id && u.email === session.email);
  } catch {
    return false;
  }
}

export async function requireShopkeeper(db: RetailDatabase): Promise<void> {
  if (!(await isShopkeeper(db))) {
    throw new OrderError(
      "VALIDATION",
      "Please sign in as the shopkeeper to use this feature.",
      401
    );
  }
}

/** Maps OrderError (and unknown errors) to a JSON response. */
export function orderErrorResponse(error: unknown, fallback: string) {
  if (error instanceof OrderError) {
    return NextResponse.json(
      { error: error.message, code: error.code, details: error.details },
      { status: error.status }
    );
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
