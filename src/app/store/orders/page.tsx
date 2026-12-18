"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Store, ArrowLeft, ClipboardList, ChevronRight } from "lucide-react";
import QRCode from "qrcode";
import type { OrderView } from "@/lib/orders";
import { formatDateTime, loadSavedOrders } from "@/lib/order-client";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { OrderCountdown } from "@/components/ui/OrderCountdown";

export default function CustomerOrderHistoryPage() {
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [fetchedAt, setFetchedAt] = useState(0);
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const saved = loadSavedOrders();
    setTokens(Object.fromEntries(saved.map((o) => [o.id, o.token])));
    if (saved.length === 0) {
      setOrders([]);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/orders/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orders: saved }),
      });
      const json = await res.json();
      const list: OrderView[] = json.orders || [];
      setOrders(list);
      setFetchedAt(Date.now());
      const entries = await Promise.all(
        list
          .filter((o) => o.qrPayload)
          .map(
            async (o) =>
              [
                o.id,
                await QRCode.toDataURL(o.qrPayload!, {
                  width: 220,
                  margin: 2,
                  color: { dark: "#292B27", light: "#FFFFFF" },
                }),
              ] as const
          )
      );
      setQrs(Object.fromEntries(entries));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="min-h-screen bg-bg-main text-ink-primary">
      <header className="bg-white border-b border-border-warm">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent-sage-soft border border-accent-sage/40 flex items-center justify-center text-accent-olive">
              <Store className="w-5 h-5" />
            </div>
            <h1 className="text-base font-semibold">My Orders</h1>
          </div>
          <Link href="/store" className="retail-btn-secondary">
            <ArrowLeft className="w-4 h-4" />
            <span>Store</span>
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        {loading ? (
          <p className="text-sm text-ink-secondary">Loading your orders...</p>
        ) : orders.length === 0 ? (
          <div className="retail-card p-8 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-ink-muted mx-auto" />
            <p className="text-sm text-ink-secondary">
              No orders found on this device. Orders you place here will appear in this list.
            </p>
          </div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="retail-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold tracking-wide">{o.id}</p>
                  <p className="text-xs text-ink-secondary">
                    {formatDateTime(o.createdAt, o.timezone)}
                  </p>
                </div>
                <OrderStatusBadge status={o.status} />
              </div>
              <p className="text-xs text-ink-secondary">
                {o.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}
              </p>
              <div className="flex items-center justify-between text-xs">
                <span>{o.totalItems} items</span>
                <span className="font-semibold text-sm">₹{o.totalAmount.toFixed(2)}</span>
              </div>

              {o.status === "PENDING" && (
                <div className="flex items-center gap-4 rounded-lg bg-status-warning-bg border border-status-warning/25 p-3">
                  {qrs[o.id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrs[o.id]} alt={`QR for ${o.id}`} className="w-24 h-24 rounded bg-white p-1" />
                  )}
                  <div className="text-xs space-y-1">
                    <p className="text-ink-secondary">
                      Collect before {formatDateTime(o.expiresAt, o.timezone)}
                    </p>
                    <p className="text-lg font-semibold tabular-nums text-status-warning">
                      <OrderCountdown
                        expiresAt={o.expiresAt}
                        serverNow={o.serverNow}
                        fetchedAt={fetchedAt}
                        onElapsed={load}
                      />
                    </p>
                  </div>
                </div>
              )}
              {o.status === "COMPLETED" && (
                <p className="text-xs text-status-success">
                  Pickup confirmed on {formatDateTime(o.completedAt, o.timezone)}.
                </p>
              )}
              {o.status === "EXPIRED" && (
                <p className="text-xs text-status-danger">
                  The collection period ended and the reserved products were released.
                </p>
              )}
              {o.status === "CANCELLED" && (
                <p className="text-xs text-ink-secondary">This order was cancelled.</p>
              )}

              <Link
                href={`/store/orders/${o.id}?t=${encodeURIComponent(tokens[o.id] || "")}`}
                className="retail-btn-secondary w-full"
              >
                <span>View order details</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          ))
        )}
      </main>
    </div>
  );
}
