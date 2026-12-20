"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  X,
  Send,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
} from "lucide-react";

interface MatchedItem {
  name: string;
  batchNumber?: string | null;
  quantity?: number | null;
  unit?: string | null;
  sellingPrice?: number | null;
  expiryDate?: string | null;
  status?: string | null;
}

interface AssistantLink {
  label: string;
  href: string;
}

interface UpdateChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

interface PendingUpdate {
  actionType: "update_product" | "update_batch" | "update_shop_settings";
  targetId: string;
  targetLabel: string;
  fields: Record<string, string | number>;
  changes: UpdateChange[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  mode?: "answer" | "confirm_update" | "refused" | "updated" | "error";
  links?: AssistantLink[];
  matchedItems?: MatchedItem[];
  pendingUpdate?: PendingUpdate;
  updateState?: "pending" | "applying" | "confirmed" | "cancelled";
}

const STARTER_PROMPTS = [
  "Which products are expiring soon?",
  "Show low stock items",
  "Today's sales & pending orders",
  "Find Good Day biscuits",
];

export function RetailAssistantWidget() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      mode: "answer",
      text: "Hi! I'm your Retail IQ Assistant. Ask me to locate products, batches, expiry dates, sales, or orders — or request a single-item update (which always waits for your confirmation). I cannot delete records or act on my own.",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: query,
    };

    const historySnapshot = messages
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          history: historySnapshot,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            mode: "error",
            text: json.error || "Could not process that request.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          mode: json.mode || "answer",
          text: json.reply || "Done.",
          links: Array.isArray(json.links) ? json.links : [],
          matchedItems: Array.isArray(json.matchedItems)
            ? json.matchedItems
            : [],
          pendingUpdate: json.pendingUpdate,
          updateState: json.pendingUpdate ? "pending" : undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          mode: "error",
          text: "Network error reaching the Retail IQ Assistant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmUpdate = async (msgId: string, proposal: PendingUpdate) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, updateState: "applying" } : m
      )
    );

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmUpdate: proposal }),
      });
      const json = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === msgId ? { ...m, updateState: "pending" as const } : m
          ),
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            mode: "error",
            text: json.reply || json.error || "Update could not be applied.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId ? { ...m, updateState: "confirmed" as const } : m
        ),
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          mode: "updated",
          text: json.reply,
          links: Array.isArray(json.links) ? json.links : [],
        },
      ]);

      router.refresh();
    } catch {
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId ? { ...m, updateState: "pending" as const } : m
        ),
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          mode: "error",
          text: "Network error while applying update.",
        },
      ]);
    }
  };

  const handleCancelUpdate = (msgId: string) => {
    setMessages((prev) => [
      ...prev.map((m) =>
        m.id === msgId ? { ...m, updateState: "cancelled" as const } : m
      ),
      {
        id: `a_${Date.now()}`,
        role: "assistant",
        mode: "answer",
        text: "Update cancelled. No changes were made to your store data.",
      },
    ]);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Retail IQ AI Assistant"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-bg-sidebar text-white px-4 py-3 shadow-elevated border border-white/15 hover:bg-bg-sidebar-hover transition-all"
        >
          <Sparkles className="w-4 h-4 text-accent-gold" />
          <span className="text-xs font-semibold tracking-wide">
            AI Assistant
          </span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Retail IQ AI Assistant"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[78vh] bg-bg-card border border-border-strong rounded-2xl shadow-elevated flex flex-col overflow-hidden animate-modal-in"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-bg-sidebar text-white border-b border-border-sidebar flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-accent-amber flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">
                  Retail IQ Assistant
                </p>
                <p className="text-[10px] text-ink-inverse-muted flex items-center gap-1 truncate">
                  <ShieldCheck className="w-3 h-3 text-accent-gold shrink-0" />
                  <span>Locate • Info • Confirmed Updates Only</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-lg text-ink-inverse-muted hover:bg-bg-sidebar-hover hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-bg-main/50"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2 ${
                    msg.role === "user"
                      ? "bg-accent-olive text-white rounded-br-sm"
                      : msg.mode === "refused" || msg.mode === "error"
                      ? "bg-status-danger-bg border border-status-danger/25 text-status-danger rounded-bl-sm"
                      : msg.mode === "updated"
                      ? "bg-status-success-bg border border-status-success/25 text-status-success rounded-bl-sm"
                      : "bg-bg-card border border-border-warm text-ink-primary rounded-bl-sm shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.matchedItems && msg.matchedItems.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {msg.matchedItems.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="p-2 rounded-lg bg-bg-main border border-border-warm text-[11px] text-ink-primary flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {item.name}
                            </p>
                            <p className="text-ink-secondary">
                              {item.batchNumber ? `Batch ${item.batchNumber} · ` : ""}
                              {item.quantity !== null && item.quantity !== undefined
                                ? `${item.quantity} ${item.unit || "units"}`
                                : ""}
                              {item.sellingPrice !== null &&
                              item.sellingPrice !== undefined
                                ? ` · ₹${item.sellingPrice}`
                                : ""}
                            </p>
                          </div>
                          {item.expiryDate && (
                            <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-bg-secondary text-ink-secondary border border-border-warm">
                              Exp {item.expiryDate}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.pendingUpdate && (
                    <div className="p-2.5 rounded-lg bg-bg-main border border-border-strong space-y-2 text-ink-primary">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent-amber">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Confirm Update: {msg.pendingUpdate.targetLabel}</span>
                      </div>
                      <div className="space-y-1">
                        {msg.pendingUpdate.changes.map((ch) => (
                          <div
                            key={ch.field}
                            className="text-[11px] flex items-center justify-between gap-2 bg-bg-card px-2 py-1 rounded border border-border-warm"
                          >
                            <span className="font-medium text-ink-secondary">
                              {ch.label}
                            </span>
                            <span className="font-semibold text-ink-primary">
                              {ch.from} → {ch.to}
                            </span>
                          </div>
                        ))}
                      </div>

                      {msg.updateState === "pending" && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmUpdate(msg.id, msg.pendingUpdate!)
                            }
                            className="retail-btn-primary text-[11px] py-1.5 px-3 flex-1"
                          >
                            Confirm Update
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelUpdate(msg.id)}
                            className="retail-btn-secondary text-[11px] py-1.5 px-3"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {msg.updateState === "applying" && (
                        <div className="flex items-center gap-1.5 text-[11px] text-accent-olive font-medium">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Applying confirmed update...</span>
                        </div>
                      )}

                      {msg.updateState === "confirmed" && (
                        <div className="flex items-center gap-1 text-[11px] text-status-success font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirmed &amp; applied</span>
                        </div>
                      )}

                      {msg.updateState === "cancelled" && (
                        <p className="text-[11px] text-ink-secondary italic">
                          Cancelled by user
                        </p>
                      )}
                    </div>
                  )}

                  {msg.links && msg.links.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.links.map((lnk) => (
                        <Link
                          key={lnk.href}
                          href={lnk.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-bg-main border border-border-warm text-[11px] font-medium text-accent-olive hover:border-accent-olive transition-colors"
                        >
                          <span>{lnk.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-xl rounded-bl-sm px-3.5 py-2.5 bg-bg-card border border-border-warm text-xs text-ink-secondary inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-olive" />
                  <span>Searching store data...</span>
                </div>
              </div>
            )}

            {messages.length === 1 && !loading && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-bg-card border border-border-warm text-ink-secondary hover:text-ink-primary hover:border-accent-olive transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3 border-t border-border-warm bg-bg-card space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Locate stock, check expiry, or update a price..."
                className="retail-input text-xs py-2 flex-1"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="retail-btn-primary p-2.5 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] text-ink-muted text-center">
              Safe mode: info lookup &amp; user-confirmed single updates only (no deletes).
            </p>
          </form>
        </div>
      )}
    </>
  );
}
