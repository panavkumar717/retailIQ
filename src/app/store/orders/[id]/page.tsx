"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import {
  Store,
  ArrowLeft,
  CheckCircle2,
  Download,
  Printer,
  AlertCircle,
  Clock,
  XCircle,
} from "lucide-react";
import type { OrderView } from "@/lib/orders";
import {
  formatDateOnly,
  formatDateTime,
  loadSavedOrders,
  saveOrderCredential,
} from "@/lib/order-client";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { OrderCountdown } from "@/components/ui/OrderCountdown";

function OrderDetailInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params.id;
  const isNew = searchParams.get("new") === "1";

  const [order, setOrder] = useState<OrderView | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [qrUrl, setQrUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const tokenRef = useRef<string>("");

  const load = useCallback(async () => {
    const token =
      tokenRef.current ||
      searchParams.get("t") ||
      loadSavedOrders().find((o) => o.id === id)?.token ||
      "";
    tokenRef.current = token;
    if (!token) {
      setError("This order link is incomplete. Open the link you received when you placed the order.");
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
        headers: { "x-order-access": token },
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Order not found.");
        return;
      }
      saveOrderCredential({ id, token });
      setOrder(json.order);
      setFetchedAt(Date.now());
      setError("");
    } catch {
      setError("Could not load your order. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [id, searchParams]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while pending so the page reflects pickup / expiry done on the server.
  useEffect(() => {
    if (order?.status !== "PENDING") return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [order?.status, load]);

  useEffect(() => {
    if (order?.qrPayload) {
      QRCode.toDataURL(order.qrPayload, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#162420", light: "#FFFFFF" },
      }).then(setQrUrl);
    } else {
      setQrUrl("");
    }
  }, [order?.qrPayload]);

  const cancelOrder = async () => {
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenRef.current }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Could not cancel the order.");
      await load();
    } finally {
      setCancelling(false);
      setConfirmCancel(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-main text-ink-primary">
      <header className="bg-white border-b border-border-warm print:hidden">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent-sage-soft border border-accent-sage/40 flex items-center justify-center text-accent-olive">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <p className="text-base font-semibold leading-tight">Retail IQ</p>
              <p className="text-[11px] text-ink-secondary">{order?.shopName || "Order pickup"}</p>
            </div>
          </div>
          <Link href="/store/orders" className="retail-btn-secondary">
            <ArrowLeft className="w-4 h-4" />
            <span>My Orders</span>
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {loading && <p className="text-sm text-ink-secondary">Loading your order...</p>}

        {!loading && error && !order && (
          <div className="retail-card p-6 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-status-danger mx-auto" />
            <p className="text-sm text-status-danger">{error}</p>
            <Link href="/store" className="retail-btn-secondary inline-flex">
              Back to store
            </Link>
          </div>
        )}

        {order && (
          <>
            {error && (
              <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger">
                {error}
              </div>
            )}

            {isNew && order.status === "PENDING" && (
              <div className="p-4 rounded-xl bg-status-success-bg border border-status-success/20 flex items-start gap-3 print:hidden">
                <CheckCircle2 className="w-5 h-5 text-status-success shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-status-success">Order successfully placed.</p>
                  <p className="text-xs text-ink-secondary">
                    {order.totalItems} item{order.totalItems === 1 ? "" : "s"} reserved for you.
                    Show the QR code at the shop within 2 hours.
                  </p>
                </div>
              </div>
            )}

            <section className="retail-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-ink-secondary">Order number</p>
                  <h1 className="text-xl font-semibold tracking-wide">{order.id}</h1>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {order.customerName} · placed {formatDateTime(order.createdAt, order.timezone)}
                  </p>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>

              {order.status === "PENDING" && (
                <div className="rounded-xl bg-status-warning-bg border border-status-warning/25 p-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 text-status-warning">
                    <Clock className="w-5 h-5" />
                    <div>
                      <p className="text-xs font-medium">Collect before</p>
                      <p className="text-sm font-semibold">
                        {formatDateTime(order.expiresAt, order.timezone)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-ink-secondary">Time remaining</p>
                    <p className="text-2xl font-semibold tabular-nums">
                      <OrderCountdown
                        expiresAt={order.expiresAt}
                        serverNow={order.serverNow}
                        fetchedAt={fetchedAt}
                        onElapsed={load}
                      />
                    </p>
                  </div>
                </div>
              )}

              {order.status === "COMPLETED" && (
                <div className="rounded-xl bg-status-success-bg border border-status-success/20 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-status-success shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold text-status-success">Pickup confirmed</p>
                    <p className="text-xs text-ink-secondary">
                      You collected this order on {formatDateTime(order.completedAt, order.timezone)}.
                      Thank you for shopping with us!
                    </p>
                  </div>
                </div>
              )}

              {order.status === "EXPIRED" && (
                <div className="rounded-xl bg-status-danger-bg border border-status-danger/25 p-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-status-danger shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold text-status-danger">Collection period ended</p>
                    <p className="text-xs text-ink-secondary">
                      This order was not collected by {formatDateTime(order.expiresAt, order.timezone)}.
                      The reserved products were released and the QR code is no longer valid.
                    </p>
                  </div>
                </div>
              )}

              {order.status === "CANCELLED" && (
                <div className="rounded-xl bg-bg-secondary border border-border-warm p-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-ink-secondary shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold text-ink-primary">Order cancelled</p>
                    <p className="text-xs text-ink-secondary">
                      Cancelled on {formatDateTime(order.cancelledAt, order.timezone)}. Reserved
                      products were released.
                    </p>
                  </div>
                </div>
              )}

              {order.status === "PENDING" && qrUrl && (
                <div className="text-center space-y-3 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrUrl}
                    alt={`Pickup QR code for order ${order.id}`}
                    className="w-56 h-56 sm:w-64 sm:h-64 mx-auto rounded-xl border border-border-warm bg-white p-2"
                  />
                  <p className="text-xs text-ink-secondary">
                    Show this QR code to the shopkeeper when you collect your order.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 print:hidden">
                    <a href={qrUrl} download={`RetailIQ-Order-${order.id}.png`} className="retail-btn-secondary">
                      <Download className="w-4 h-4" />
                      <span>Download QR</span>
                    </a>
                    <button type="button" onClick={() => window.print()} className="retail-btn-secondary">
                      <Printer className="w-4 h-4" />
                      <span>Print QR</span>
                    </button>
                    <a href="#order-details" className="retail-btn-secondary">
                      View order details
                    </a>
                  </div>
                </div>
              )}
            </section>

            <section id="order-details" className="retail-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border-warm bg-bg-secondary/50">
                <h2 className="text-sm font-semibold">Order details</h2>
              </div>
              <div className="divide-y divide-border-warm">
                {order.items.map((item) => (
                  <div key={item.id} className="px-5 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-primary">{item.name}</p>
                      <p className="text-xs text-ink-secondary">
                        {item.quantity} {item.unit} × ₹{item.unitPrice}
                      </p>
                    </div>
                    <p className="text-sm font-semibold shrink-0">₹{item.lineTotal.toFixed(2)}</p>
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 border-t border-border-warm bg-bg-secondary/50 flex justify-between text-sm font-semibold">
                <span>Total ({order.totalItems} items)</span>
                <span>₹{order.totalAmount.toFixed(2)}</span>
              </div>
              <div className="px-5 py-3 text-xs text-ink-secondary border-t border-border-warm">
                {order.collectionStatus}
              </div>
            </section>

            {order.status === "PENDING" && (
              <div className="print:hidden">
                {!confirmCancel ? (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="text-xs text-status-danger underline"
                  >
                    Cancel this order
                  </button>
                ) : (
                  <div className="retail-card p-4 space-y-3">
                    <p className="text-sm">
                      Cancel this order? The reserved products will be released immediately.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={cancelOrder}
                        className="retail-btn-danger"
                      >
                        {cancelling ? "Cancelling..." : "Yes, cancel order"}
                      </button>
                      <button type="button" onClick={() => setConfirmCancel(false)} className="retail-btn-secondary">
                        Keep order
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-ink-muted text-center print:hidden">
              Keep this page&apos;s link private. Anyone with it can view this order.{" "}
              <span className="hidden print:inline">Order {formatDateOnly(order.createdAt)}</span>
            </p>
          </>
        )}
      </main>
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-bg-main p-6 text-sm text-ink-secondary">Loading order...</div>}
    >
      <OrderDetailInner />
    </Suspense>
  );
}
