"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Store, ArrowLeft, AlertCircle, CheckCircle2 } from "lucide-react";

function AuthFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "signin";

  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [fullName, setFullName] = useState("");
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          fullName,
          shopName,
          email,
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Authentication failed.");
        return;
      }

      setSuccess(
        mode === "signup"
          ? "Store account created! Redirecting to your dashboard..."
          : "Signed in! Redirecting to your dashboard..."
      );
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 600);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-main retail-ledger-grid flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-5 animate-fade-in-up">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-accent-amber flex items-center justify-center text-white shadow-sm">
              <Store className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold text-ink-primary tracking-tight">Retail IQ</span>
          </div>
        </div>

        <div className="retail-card p-6 sm:p-7 space-y-5 shadow-elevated">
          <div className="grid grid-cols-2 rounded-lg border border-border-warm bg-bg-secondary p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
              }}
              className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                mode === "signin"
                  ? "bg-white text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                mode === "signup"
                  ? "bg-white text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Sign Up
            </button>
          </div>

          <div>
            <h1 className="text-xl font-semibold text-ink-primary">
              {mode === "signin" ? "Welcome back" : "Create your store account"}
            </h1>
            <p className="text-xs text-ink-secondary mt-1">
              {mode === "signin"
                ? "Sign in to manage your inventory, bills, and expiry alerts."
                : "Set up your shop profile in seconds."}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/25 text-xs text-status-danger flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-lg bg-status-success-bg border border-status-success/25 text-xs text-status-success flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <>
                <div>
                  <label className="retail-label">Your Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Sharma"
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Shop Name *</label>
                  <input
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Annapurna Kirana Store"
                    className="retail-input"
                  />
                </div>
              </>
            )}

            <div>
              <label className="retail-label">Email Address *</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@store.com"
                className="retail-input"
              />
            </div>

            <div>
              <label className="retail-label">Password *</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="retail-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="retail-btn-primary w-full mt-1"
            >
              {loading
                ? "Please wait..."
                : mode === "signin"
                ? "Sign In to Store"
                : "Create Store Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-bg-main flex items-center justify-center text-sm text-ink-secondary">
          Loading...
        </div>
      }
    >
      <AuthFormInner />
    </Suspense>
  );
}
