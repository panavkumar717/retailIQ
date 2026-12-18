import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { readDatabase, writeDatabase } from "@/lib/store";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

function hashPassword(password: string, salt?: string): string {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, actualSalt, 32).toString("hex");
  return `${actualSalt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function GET() {
  const cookieStore = await cookies();
  const sessionRaw = cookieStore.get("retailiq_session")?.value;
  if (!sessionRaw) {
    return NextResponse.json({ user: null });
  }
  try {
    const parsed = JSON.parse(Buffer.from(sessionRaw, "base64url").toString("utf-8"));
    return NextResponse.json({ user: parsed });
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, email, password, fullName, shopName } = body as {
      action: "signin" | "signup" | "signout";
      email?: string;
      password?: string;
      fullName?: string;
      shopName?: string;
    };

    if (action === "signout") {
      const res = NextResponse.json({ signedOut: true });
      res.cookies.delete("retailiq_session");
      return res;
    }

    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || !password || password.length < 6) {
      return NextResponse.json(
        { error: "Enter a valid email and a password of at least 6 characters." },
        { status: 400 }
      );
    }

    // Use Supabase Auth if configured
    if (isSupabaseServerConfigured()) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        if (action === "signup") {
          const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: { full_name: fullName || "", shop_name: shopName || "" },
            },
          });
          if (error) {
            return NextResponse.json({ error: error.message }, { status: 400 });
          }
          return NextResponse.json({
            user: {
              id: data.user?.id,
              email: cleanEmail,
              fullName: fullName || cleanEmail,
            },
          });
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          if (error) {
            return NextResponse.json({ error: error.message }, { status: 401 });
          }
          return NextResponse.json({
            user: {
              id: data.user?.id,
              email: cleanEmail,
              fullName: data.user?.user_metadata?.full_name || cleanEmail,
            },
          });
        }
      }
    }

    // Local store authentication fallback
    const db = readDatabase() as ReturnType<typeof readDatabase> & {
      users?: StoredUser[];
    };
    if (!Array.isArray(db.users)) {
      db.users = [];
    }

    let userPayload: { id: string; email: string; fullName: string };

    if (action === "signup") {
      if (!fullName || !fullName.trim()) {
        return NextResponse.json(
          { error: "Full name is required to create an account." },
          { status: 400 }
        );
      }
      if (db.users.some((u) => u.email === cleanEmail)) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }
      const newUser: StoredUser = {
        id: `usr_${Date.now()}`,
        fullName: fullName.trim(),
        email: cleanEmail,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(newUser);
      if (shopName && shopName.trim()) {
        db.shop.name = shopName.trim();
      }
      db.shop.ownerName = newUser.fullName;
      writeDatabase(db);
      userPayload = {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
      };
    } else {
      const existing = db.users.find((u) => u.email === cleanEmail);
      if (!existing || !verifyPassword(password, existing.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      userPayload = {
        id: existing.id,
        email: existing.email,
        fullName: existing.fullName,
      };
    }

    const token = Buffer.from(JSON.stringify(userPayload), "utf-8").toString(
      "base64url"
    );
    const res = NextResponse.json({ user: userPayload });
    res.cookies.set("retailiq_session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error("POST /api/auth error:", error);
    return NextResponse.json(
      { error: "Authentication request failed." },
      { status: 500 }
    );
  }
}
