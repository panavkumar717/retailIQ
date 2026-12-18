"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  ShoppingBag,
} from "lucide-react";
import {
  ProductWithBatches,
  Sale,
} from "@/types/retail";

export default function BillsSalesPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "UPI" | "Card">("Cash");
  const [notice, setNotice] = useState<{
    type: "info" | "error" | "success";
    text: string;
  } | null>(null);

  // Manual Counter Sale state
  const [manualItems, setManualItems] = useState<
    Array<{ productId: string; quantity: number }>
  >([{ productId: "", quantity: 1 }]);
  const [recordingSale, setRecordingSale] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [prodRes, salesRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/sales"),
      ]);
      const prodJson = await prodRes.json();
      const salesJson = await salesRes.json();
      setProducts(prodJson.products || []);
      setSales(salesJson.sales || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecordManualSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = manualItems.filter((i) => i.productId && i.quantity > 0);
    if (validLines.length === 0) return;

    const requestedByProduct = new Map<string, number>();
    for (const line of validLines) {
      requestedByProduct.set(
        line.productId,
        (requestedByProduct.get(line.productId) || 0) + line.quantity
      );
    }
    for (const [productId, requestedQty] of requestedByProduct) {
      const prod = products.find((p) => p.id === productId);
      if (prod && requestedQty > prod.totalQuantity) {
        setNotice({
          type: "error",
          text: `Quantity for "${prod.name}" (${requestedQty}) exceeds active stock (${prod.totalQuantity} ${prod.unit}).`,
        });
        return;
      }
    }

    setRecordingSale(true);
    setNotice(null);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          items: validLines,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error || "Failed to record sale" });
        return;
      }
      setNotice({
        type: "success",
        text: `Sale recorded (₹${json.sale.totalAmount}) and inventory updated.`,
      });
      setManualItems([{ productId: "", quantity: 1 }]);
      await loadData();
    } catch {
      setNotice({ type: "error", text: "Network error recording sale." });
    } finally {
      setRecordingSale(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary">
          Bills & Sales
        </h1>
        <p className="text-sm text-ink-secondary">
          Record counter sales directly and review your sales history.
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            notice.type === "error"
              ? "bg-status-danger-bg border-status-danger/25 text-status-danger"
              : notice.type === "success"
              ? "bg-status-success-bg border-status-success/25 text-status-success"
              : "bg-status-warning-bg border-status-warning/25 text-status-warning"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Quick Counter Sale */}
      <div className="retail-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-accent-olive" />
            <span>Record Counter Sale</span>
          </h2>
          <form onSubmit={handleRecordManualSale} className="space-y-3">
            {manualItems.map((line, idx) => {
              const selectedProduct = products.find((p) => p.id === line.productId);
              const maxStock = selectedProduct?.totalQuantity;
              return (
              <div key={idx} className="flex gap-2 items-center">
                <select
                  required
                  value={line.productId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const nextProd = products.find((p) => p.id === nextId);
                    const copy = [...manualItems];
                    copy[idx].productId = nextId;
                    if (nextProd && copy[idx].quantity > nextProd.totalQuantity) {
                      copy[idx].quantity = Math.max(1, nextProd.totalQuantity);
                    }
                    setManualItems(copy);
                  }}
                  className="retail-input flex-1"
                >
                  <option value="">Select product...</option>
                  {products
                    .filter((p) => p.totalQuantity > 0)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.totalQuantity} {p.unit} · ₹
                        {p.batches[0]?.sellingPrice ?? 0})
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={maxStock}
                  required
                  value={line.quantity}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const nextQty = Number.isNaN(raw) ? 1 : Math.max(1, Math.floor(raw));
                    const copy = [...manualItems];
                    copy[idx].quantity =
                      maxStock !== undefined ? Math.min(nextQty, maxStock) : nextQty;
                    setManualItems(copy);
                  }}
                  className="retail-input w-24"
                />
                {manualItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setManualItems(manualItems.filter((_, i) => i !== idx))
                    }
                    className="p-2 text-status-danger"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setManualItems([...manualItems, { productId: "", quantity: 1 }])
                }
                className="retail-btn-secondary py-2 px-3 text-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Item
              </button>
              <div className="flex items-center gap-2">
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as "Cash" | "UPI" | "Card")
                  }
                  className="retail-input w-28 py-2 text-xs"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                </select>
                <button
                  type="submit"
                  disabled={recordingSale}
                  className="retail-btn-primary"
                >
                  {recordingSale ? "Saving..." : "Complete Sale"}
                </button>
              </div>
            </div>
          </form>
        </div>

      {/* Sales History */}
      <div className="retail-card p-5">
        <h2 className="text-base font-semibold text-ink-primary mb-3">
          Sales History
        </h2>
        {sales.length === 0 ? (
          <p className="text-xs text-ink-secondary">No sales recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {sales.map((sale) => (
              <div
                key={sale.id}
                className="p-3.5 rounded-lg bg-bg-main border border-border-warm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    {sale.items
                      .map((i) => `${i.productName} × ${i.quantity}`)
                      .join(", ")}
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {new Date(sale.saleDate).toLocaleString()} · {sale.paymentMethod} ·{" "}
                    {sale.source === "bill_scan"
                      ? "Bill Scan"
                      : sale.source === "customer_order"
                      ? `Customer Order ${sale.orderId || ""}`
                      : "Counter Sale"}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-sm font-semibold text-ink-primary">
                    ₹{sale.totalAmount}
                  </p>
                  {sale.totalDiscount > 0 && (
                    <p className="text-xs text-status-success">
                      Saved ₹{sale.totalDiscount}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
