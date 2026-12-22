"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, GripHorizontal, Percent, Trash2, X } from "lucide-react";
import { useDraggableModal } from "@/hooks/useDraggableModal";

export interface ExpiryAlertItem {
  batchId: string;
  productId: string;
  productName: string;
  brand: string;
  category: string;
  unit: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  daysRemaining: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp?: number;
  discountPercent?: number;
  reservedQuantity?: number;
  valueAtRisk: number;
}

interface ExpiryBatchEditModalProps {
  item: ExpiryAlertItem | null;
  onClose: () => void;
  onSaved?: () => void | Promise<void>;
}

const QUICK_DISCOUNTS = [10, 20, 30, 50];

export function ExpiryBatchEditModal({
  item,
  onClose,
  onSaved,
}: ExpiryBatchEditModalProps) {
  const [batchNumber, setBatchNumber] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [purchasePrice, setPurchasePrice] = useState("0");
  const [mrp, setMrp] = useState("0");
  const [sellingPrice, setSellingPrice] = useState("0");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [expiryDate, setExpiryDate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!item) return;
    const itemMrp = item.mrp ?? item.sellingPrice;
    const computedDiscount =
      typeof item.discountPercent === "number"
        ? item.discountPercent
        : itemMrp > 0 && item.sellingPrice < itemMrp
        ? Number((((itemMrp - item.sellingPrice) / itemMrp) * 100).toFixed(2))
        : 0;

    setBatchNumber(item.batchNumber);
    setQuantity(String(item.quantity));
    setPurchasePrice(String(item.purchasePrice));
    setMrp(String(itemMrp));
    setSellingPrice(String(item.sellingPrice));
    setDiscountPercent(String(computedDiscount));
    setExpiryDate(item.expiryDate);
    setReason("Expiry clearance price & batch update");
    setConfirmDelete(false);
    setErrorMsg("");
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  const { modalStyle, dragHandleProps, isDragging } = useDraggableModal(item?.batchId ?? null);

  if (!item) return null;

  const mrpNum = Number(mrp) || 0;
  const sellNum = Number(sellingPrice) || 0;
  const purchaseNum = Number(purchasePrice) || 0;
  const qtyNum = Math.max(0, Math.floor(Number(quantity) || 0));
  const reservedQty = item.reservedQuantity ?? 0;

  const handleSellingPriceChange = (val: string) => {
    setSellingPrice(val);
    const nextSell = Number(val);
    if (mrpNum > 0 && !Number.isNaN(nextSell) && nextSell >= 0) {
      const nextDisc =
        nextSell <= mrpNum
          ? Number((((mrpNum - nextSell) / mrpNum) * 100).toFixed(2))
          : 0;
      setDiscountPercent(String(nextDisc));
    }
  };

  const handleMrpChange = (val: string) => {
    setMrp(val);
    const nextMrp = Number(val);
    if (nextMrp > 0 && !Number.isNaN(sellNum) && sellNum >= 0 && sellNum <= nextMrp) {
      const nextDisc = Number((((nextMrp - sellNum) / nextMrp) * 100).toFixed(2));
      setDiscountPercent(String(nextDisc));
    }
  };

  const handleDiscountChange = (val: string) => {
    setDiscountPercent(val);
    const nextDisc = Number(val);
    const basePrice = mrpNum > 0 ? mrpNum : item.sellingPrice;
    if (basePrice > 0 && !Number.isNaN(nextDisc) && nextDisc >= 0 && nextDisc <= 100) {
      if (mrpNum <= 0) setMrp(String(basePrice));
      const nextSell = Number((basePrice * (1 - nextDisc / 100)).toFixed(2));
      setSellingPrice(String(nextSell));
    }
  };

  const applyQuickDiscount = (pct: number) => {
    handleDiscountChange(String(pct));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!batchNumber.trim()) {
      setErrorMsg("Batch number is required.");
      return;
    }
    if (!expiryDate) {
      setErrorMsg("Expiry date is required.");
      return;
    }
    if (mrpNum > 0 && sellNum > mrpNum) {
      setErrorMsg("Selling price cannot be greater than MRP.");
      return;
    }
    if (qtyNum < reservedQty) {
      setErrorMsg(
        `${reservedQty} unit(s) are reserved for pending customer orders. Quantity cannot be lower than ${reservedQty}.`
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/batches/${item.batchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchNumber: batchNumber.trim(),
          quantity: qtyNum,
          purchasePrice: Math.max(0, purchaseNum),
          sellingPrice: Math.max(0, sellNum),
          mrp: Math.max(0, mrpNum),
          discountPercent: Math.max(0, Math.min(100, Number(discountPercent) || 0)),
          expiryDate,
          reason: reason.trim() || "Expiry clearance adjustment",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to update batch.");
      } else {
        onClose();
        await onSaved?.();
      }
    } catch {
      setErrorMsg("Network error while updating batch.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBatch = async () => {
    setDeleting(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/batches/${item.batchId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to delete batch.");
        setConfirmDelete(false);
      } else {
        onClose();
        await onSaved?.();
      }
    } catch {
      setErrorMsg("Network error while deleting batch.");
    } finally {
      setDeleting(false);
    }
  };

  const isBelowCost = sellNum < purchaseNum;
  const marginPerUnit = sellNum - purchaseNum;

  return (
    <div
      className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        style={modalStyle}
        className={`bg-bg-card border border-border-strong rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-elevated animate-modal-in ${
          isDragging ? "select-none" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expiry-edit-modal-title"
      >
        {/* Header — drag handle */}
        <div
          {...dragHandleProps}
          title="Drag to move window"
          className="flex items-start justify-between gap-3 pb-4 border-b border-border-warm cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <GripHorizontal className="w-4 h-4 text-ink-muted shrink-0" />
              <h2
                id="expiry-edit-modal-title"
                className="text-lg font-semibold text-ink-primary"
              >
                {item.productName}
              </h2>
              {item.daysRemaining < 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-status-danger-bg text-status-danger">
                  <AlertTriangle className="w-3 h-3" />
                  Expired ({Math.abs(item.daysRemaining)}d ago)
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                    item.daysRemaining <= 3
                      ? "bg-status-danger-bg text-status-danger"
                      : item.daysRemaining <= 7
                      ? "bg-status-warning-bg text-status-warning"
                      : "bg-bg-secondary text-ink-secondary"
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  {item.daysRemaining} day{item.daysRemaining === 1 ? "" : "s"} left
                </span>
              )}
            </div>
            <p className="text-xs text-ink-secondary mt-1">
              {item.brand ? `${item.brand} · ` : ""}
              {item.category} · Value at risk: ₹{(purchaseNum * qtyNum).toFixed(2)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 mt-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-status-danger-bg border border-status-danger/20 text-xs text-status-danger">
              {errorMsg}
            </div>
          )}

          {/* Quick Discount Presets */}
          <div className="p-3.5 rounded-lg bg-bg-secondary/60 border border-border-warm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 text-accent-olive" />
                Quick Clearance Discount
              </span>
              <span className="text-[11px] text-ink-secondary">
                Calculated from MRP (₹{mrpNum.toFixed(2)})
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_DISCOUNTS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyQuickDiscount(pct)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    Number(discountPercent) === pct
                      ? "bg-accent-olive text-white border-accent-olive"
                      : "bg-white text-ink-primary border-border-warm hover:bg-accent-sage-soft/50"
                  }`}
                >
                  {pct}% Off
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyQuickDiscount(0)}
                className="px-3 py-1 rounded-full text-xs font-medium border border-border-warm bg-white text-ink-secondary hover:text-ink-primary"
              >
                Reset (0%)
              </button>
            </div>
          </div>

          {/* Pricing Fields */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                MRP (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={mrp}
                onChange={(e) => handleMrpChange(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Discount (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={discountPercent}
                onChange={(e) => handleDiscountChange(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Selling Price (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={sellingPrice}
                onChange={(e) => handleSellingPriceChange(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm font-semibold text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Purchase Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>
          </div>

          {isBelowCost ? (
            <div className="p-2.5 rounded-lg bg-status-warning-bg text-status-warning text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Selling price (₹{sellNum.toFixed(2)}) is below purchase cost (₹
                {purchaseNum.toFixed(2)}). Loss of ₹
                {Math.abs(marginPerUnit).toFixed(2)} per {item.unit}.
              </span>
            </div>
          ) : (
            <p className="text-xs text-ink-secondary">
              Estimated margin:{" "}
              <span className="font-medium text-status-success">
                +₹{marginPerUnit.toFixed(2)} per {item.unit}
              </span>
            </p>
          )}

          {/* Batch & Stock Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border-warm">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Batch Number
              </label>
              <input
                type="text"
                required
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Quantity ({item.unit})
              </label>
              <input
                type="number"
                min={reservedQty}
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
              {reservedQty > 0 && (
                <p className="text-[11px] text-status-warning mt-1">
                  {reservedQty} reserved for pending orders
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">
              Adjustment Note (logged if quantity changes)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Clearance discount applied"
              className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-olive/30"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border-warm">
            <div>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={saving || deleting}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-status-danger hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove / Write off Batch</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteBatch}
                    disabled={deleting}
                    className="px-3 py-1.5 rounded-lg bg-status-danger text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {deleting ? "Removing..." : "Confirm Remove"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-border-warm text-xs text-ink-secondary hover:bg-bg-secondary"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={saving || deleting}
                className="retail-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="retail-btn-primary"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
