"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { formatDateOnly, formatDateTime } from "@/lib/order-client";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { OrderCountdown } from "@/components/ui/OrderCountdown";

interface ReservationRow {
  id: string;
  orderId: string;
  customerName: string;
  customerPhone: string;
  productName: string;
  reservedQuantity: number;
  batchNumber: string;
  expiryDate: string;
  createdAt: string;
  expiresAt: string;
  status: string;
}

/** Lists the active order reservations for one product (reserved stock != archived stock). */
export function ReservationDetailsModal({
  productId,
  productName,
  onClose,
}: {
  productId: string;
  productName: string;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<ReservationRow[]>([]);
  const [tz, setTz] = useState("Asia/Kolkata");
  const [serverNow, setServerNow] = useState(new Date().toISOString());
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/inventory/reservations?productId=${encodeURIComponent(productId)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load reservations");
        setRows(json.reservations);
        setTz(json.timezone);
        setServerNow(json.serverNow);
        setFetchedAt(Date.now());
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [productId]);

  return (
    <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
      <div className="bg-bg-card rounded-xl border border-border-strong shadow-elevated w-full max-w-4xl max-h-[85vh] flex flex-col animate-modal-in">
        <div className="px-5 py-4 border-b border-border-warm flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">Reservation details</h2>
            <p className="text-xs text-ink-secondary">{productName}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-bg-secondary" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-auto p-5">
          {loading ? (
            <p className="text-sm text-ink-secondary">Loading reservations...</p>
          ) : error ? (
            <p className="text-sm text-status-danger">{error}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-ink-secondary">No active reservations for this product.</p>
          ) : (
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead>
                <tr className="text-ink-secondary border-b border-border-warm">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Batch</th>
                  <th className="py-2 pr-3">Batch expiry</th>
                  <th className="py-2 pr-3">Reserved at</th>
                  <th className="py-2 pr-3">Time left</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-medium">{r.orderId}</td>
                    <td className="py-2.5 pr-3">
                      {r.customerName}
                      <br />
                      <span className="text-ink-secondary">{r.customerPhone}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{r.reservedQuantity}</td>
                    <td className="py-2.5 pr-3">{r.batchNumber}</td>
                    <td className="py-2.5 pr-3">{formatDateOnly(r.expiryDate)}</td>
                    <td className="py-2.5 pr-3">{formatDateTime(r.createdAt, tz)}</td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      <OrderCountdown expiresAt={r.expiresAt} serverNow={serverNow} fetchedAt={fetchedAt} />
                    </td>
                    <td className="py-2.5">
                      <OrderStatusBadge status="PENDING" />
                      <span className="sr-only">{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
