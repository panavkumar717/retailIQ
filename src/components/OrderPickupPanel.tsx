"use client";

import React, { useState } from "react";
import { CheckCircle2, AlertCircle, ShieldCheck, PackageCheck } from "lucide-react";
import type { OrderView } from "@/lib/orders";
import { formatDateOnly, formatDateTime } from "@/lib/order-client";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { OrderCountdown } from "@/components/ui/OrderCountdown";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

type Payment = "Cash" | "UPI" | "Card";

/**
 * Shopkeeper pickup verification screen for a scanned customer-order QR.
 * Scanning never completes an order; only the explicit confirm button does.
 */
export function OrderPickupPanel({
  order,
  token,
  fetchedAt,
  onElapsed,
  onDismiss,
  onChanged,
}: {
  order: OrderView;
  token: string;
  fetchedAt: number;
  onElapsed: () => void;
  onDismiss: () => void;
  /** Called after a successful confirm / cancel so the parent can refresh. */
  onChanged?: () => void;
}) {
  const [payment, setPayment] = useState<Payment>("Cash");
  const [confirming, setConfirming] = useState(false);
  const [askConfirm, setAskConfirm] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ message: string; order: OrderView } | null>(null);

  const confirmPickup = async () => {
    setConfirming(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/confirm-pickup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, paymentMethod: payment }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not confirm pickup.");
        setAskConfirm(false);
        if (json.code === "ORDER_EXPIRED" || json.code === "ALREADY_COLLECTED") onElapsed();
        return;
      }
      setResult({ message: json.message, order: json.order });
      onChanged?.();
    } catch {
      setError("Network error. Pickup was not confirmed; please try again.");
    } finally {
      setConfirming(false);
      setAskConfirm(false);
    }
  };

  const cancelOrder = async () => {
    setConfirming(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Could not cancel the order.");
      else {
        onChanged?.();
        onElapsed();
      }
    } finally {
      setConfirming(false);
    }
  };

  if (result) {
    return (
      <div className="retail-card p-5 space-y-3 border-status-success/30">
        <div className="flex items-center gap-2 text-status-success font-semibold text-sm">
          <CheckCircle2 className="w-5 h-5" />
          <span>{result.message}</span>
        </div>
        <p className="text-xs text-ink-secondary">
          Order {result.order.id} · {result.order.customerName} · ₹{result.order.totalAmount.toFixed(2)}{" "}
          ({result.order.paymentMethod}). Stock was deducted and the sale recorded.
        </p>
        <button type="button" onClick={onDismiss} className="retail-btn-primary">
          Scan next code
        </button>
      </div>
    );
  }

  return (
    <div className="retail-card p-5 space-y-5 border-accent-olive/40">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-accent-olive">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="text-base font-semibold text-ink-primary">Customer Order Details</h2>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        <Detail label="Order ID" value={order.id} />
        <Detail label="Customer" value={order.customerName} />
        <Detail label="Mobile" value={order.customerPhone} />
        <Detail label="Placed" value={formatDateTime(order.createdAt, order.timezone)} />
        <Detail label="Collect before" value={formatDateTime(order.expiresAt, order.timezone)} />
        <Detail
          label="Time remaining"
          value={
            <span className="font-semibold tabular-nums">
              <OrderCountdown
                expiresAt={order.expiresAt}
                serverNow={order.serverNow}
                fetchedAt={fetchedAt}
                onElapsed={onElapsed}
              />
            </span>
          }
        />
        <Detail label="Collection status" value={order.collectionStatus} />
        <Detail label="Order total" value={`₹${order.totalAmount.toFixed(2)}`} />
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-2">Product Details</h3>
        <div className="rounded-lg border border-border-warm divide-y divide-border-warm">
          {order.items.map((item) => (
            <div key={item.id} className="p-3 flex gap-3">
              <ProductThumbnail name={item.name} category="" imageUrl={item.imageUrl} size="lg" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex justify-between gap-2">
                  <p className="text-sm font-medium truncate">{item.name}</p>
                  <p className="text-sm font-semibold shrink-0">₹{item.lineTotal.toFixed(2)}</p>
                </div>
                <p className="text-xs text-ink-secondary">
                  {item.brand || "—"} · Qty {item.quantity} {item.unit} × ₹{item.unitPrice}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {item.allocations.map((a) => (
                    <span
                      key={a.reservationId}
                      className="px-2 py-0.5 rounded bg-bg-secondary border border-border-warm text-[11px] text-ink-secondary"
                    >
                      Batch {a.batchNumber} · {a.quantity} pcs · exp {formatDateOnly(a.expiryDate)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
          <div className="p-3 flex justify-between text-sm font-semibold bg-bg-secondary/50">
            <span>Total order value</span>
            <span>₹{order.totalAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {order.blockers.length > 0 && (
        <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger space-y-1">
          <p className="font-semibold">This order cannot be completed right now:</p>
          {order.blockers.map((b) => (
            <p key={b}>• {b}</p>
          ))}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!askConfirm ? (
        <div className="space-y-3">
          <div>
            <label className="retail-label">Payment received via</label>
            <div className="flex gap-2">
              {(["Cash", "UPI", "Card"] as Payment[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPayment(p)}
                  className={`flex-1 py-2 rounded-lg border text-sm font-medium ${
                    payment === p
                      ? "bg-accent-sage-soft border-accent-olive text-accent-olive"
                      : "bg-white border-border-warm text-ink-secondary"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={!order.canConfirm || confirming}
            onClick={() => setAskConfirm(true)}
            className="retail-btn-primary w-full py-3.5 text-base disabled:opacity-50"
          >
            <PackageCheck className="w-5 h-5" />
            <span>CONFIRM CUSTOMER PICKUP</span>
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onDismiss} className="retail-btn-secondary flex-1">
              Cancel / Back (no changes)
            </button>
            {order.blockers.length > 0 && (
              <button
                type="button"
                disabled={confirming}
                onClick={cancelOrder}
                className="retail-btn-danger flex-1"
              >
                Cancel order &amp; release stock
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-lg bg-status-warning-bg border border-status-warning/25 space-y-3">
          <p className="text-sm">
            Confirm that <strong>{order.customerName}</strong> has received all products and paid{" "}
            <strong>₹{order.totalAmount.toFixed(2)}</strong> by {payment}? Stock will be deducted
            and this QR code can no longer be used.
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={confirming} onClick={confirmPickup} className="retail-btn-primary flex-1">
              {confirming ? "Confirming..." : "Yes, products handed over"}
            </button>
            <button type="button" disabled={confirming} onClick={() => setAskConfirm(false)} className="retail-btn-secondary flex-1">
              Go back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 sm:block">
      <p className="text-[11px] text-ink-secondary">{label}</p>
      <p className="text-sm text-ink-primary text-right sm:text-left">{value}</p>
    </div>
  );
}
