"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { QrCode, X } from "lucide-react";
import type { OrderView } from "@/lib/orders";
import { formatDateOnly, formatDateTime } from "@/lib/order-client";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { OrderCountdown } from "@/components/ui/OrderCountdown";

const FILTERS = ["ALL", "PENDING", "COMPLETED", "EXPIRED", "CANCELLED"] as const;

/** Shopkeeper view of customer orders and reserved stock, shown inside Inventory. */
export function InventoryOrdersSection({ onStockChanged }: { onStockChanged?: () => void }) {
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [stats, setStats] = useState<{
    pending: number;
    completed: number;
    expired: number;
    cancelled: number;
    totalReservedUnits: number;
    unitsAwaitingPickup: number;
  } | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("PENDING");
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, r] = await Promise.all([
        fetch(`/api/orders?status=${filter}`, { cache: "no-store" }),
        fetch("/api/inventory/reservations", { cache: "no-store" }),
      ]);
      const oj = await o.json();
      const rj = await r.json();
      if (!o.ok) throw new Error(oj.error || "Could not load orders");
      setOrders(oj.orders);
      setStats(rj.stats || null);
      setFetchedAt(Date.now());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const cancel = async (order: OrderView) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Could not cancel order");
      setSelected(null);
      await load();
      onStockChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const tile = (label: string, value: number, cls: string) => (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <p className="text-[11px]">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {tile("Pending orders", stats.pending, "bg-status-warning-bg text-status-warning border-status-warning/25")}
          {tile("Completed", stats.completed, "bg-status-success-bg text-status-success border-status-success/20")}
          {tile("Expired", stats.expired, "bg-status-danger-bg text-status-danger border-status-danger/25")}
          {tile("Cancelled", stats.cancelled, "bg-bg-secondary text-ink-secondary border-border-warm")}
          {tile("Total reserved units", stats.totalReservedUnits, "bg-white text-ink-primary border-border-warm")}
          {tile("Units awaiting pickup", stats.unitsAwaitingPickup, "bg-white text-ink-primary border-border-warm")}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                filter === f
                  ? "bg-accent-sage-soft border-accent-olive text-accent-olive"
                  : "bg-white border-border-warm text-ink-secondary"
              }`}
            >
              {f === "ALL" ? "All" : f.charAt(0) + f.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <Link href="/qr-scanner" className="retail-btn-primary">
          <QrCode className="w-4 h-4" />
          <span>Scan Customer QR</span>
        </Link>
      </div>

      {error && <p className="text-xs text-status-danger">{error}</p>}

      {loading ? (
        <div className="retail-card p-8 text-center text-sm text-ink-secondary">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="retail-card p-8 text-center text-sm text-ink-secondary">No orders in this view.</div>
      ) : (
        <div className="retail-card overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[720px]">
            <thead>
              <tr className="bg-bg-secondary/70 border-b border-border-warm text-xs font-medium text-ink-secondary">
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Placed</th>
                <th className="py-3 px-4">Time left</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm">
              {orders.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => setSelected(o)}
                  className="hover:bg-bg-main/70 cursor-pointer"
                >
                  <td className="py-3 px-4 font-medium">{o.id}</td>
                  <td className="py-3 px-4">
                    {o.customerName}
                    <br />
                    <span className="text-xs text-ink-secondary">{o.customerPhone}</span>
                  </td>
                  <td className="py-3 px-4">{o.totalItems}</td>
                  <td className="py-3 px-4">₹{o.totalAmount.toFixed(2)}</td>
                  <td className="py-3 px-4 text-xs text-ink-secondary">
                    {formatDateTime(o.createdAt, o.timezone)}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-xs">
                    {o.status === "PENDING" ? (
                      <OrderCountdown
                        expiresAt={o.expiresAt}
                        serverNow={o.serverNow}
                        fetchedAt={fetchedAt}
                        onElapsed={load}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <OrderStatusBadge status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
          <div className="bg-bg-card rounded-xl border border-border-strong shadow-elevated w-full max-w-lg max-h-[85vh] overflow-y-auto animate-modal-in">
            <div className="px-5 py-4 border-b border-border-warm flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">{selected.id}</h3>
                <p className="text-xs text-ink-secondary">
                  {selected.customerName} · {selected.customerPhone}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <OrderStatusBadge status={selected.status} />
                <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded-lg hover:bg-bg-secondary" aria-label="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-5 space-y-3 text-sm">
              {selected.items.map((i) => (
                <div key={i.id} className="rounded-lg border border-border-warm p-3">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{i.name}</span>
                    <span>₹{i.lineTotal.toFixed(2)}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {i.quantity} {i.unit} × ₹{i.unitPrice}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {i.allocations.map((a) => (
                      <span key={a.reservationId} className="px-2 py-0.5 rounded bg-bg-secondary border border-border-warm text-[11px] text-ink-secondary">
                        Batch {a.batchNumber} · {a.quantity} · exp {formatDateOnly(a.expiryDate)} · {a.status.toLowerCase()}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex justify-between font-semibold pt-1">
                <span>Total</span>
                <span>₹{selected.totalAmount.toFixed(2)}</span>
              </div>
              <p className="text-xs text-ink-secondary">
                Placed {formatDateTime(selected.createdAt, selected.timezone)} · Deadline{" "}
                {formatDateTime(selected.expiresAt, selected.timezone)}
              </p>
              {selected.blockers.length > 0 && (
                <div className="p-3 rounded-lg bg-status-danger-bg text-xs text-status-danger">
                  {selected.blockers.map((b) => (
                    <p key={b}>• {b}</p>
                  ))}
                </div>
              )}
              {selected.status === "PENDING" && (
                <div className="flex gap-2 pt-1">
                  <Link href="/qr-scanner" className="retail-btn-primary flex-1">
                    <QrCode className="w-4 h-4" />
                    <span>Open scanner to hand over</span>
                  </Link>
                  <button type="button" disabled={busy} onClick={() => cancel(selected)} className="retail-btn-danger">
                    Cancel order
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
