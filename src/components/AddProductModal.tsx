"use client";

import React, { useState } from "react";
import { GripHorizontal, ImagePlus, X } from "lucide-react";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";
import { validateMfdAndExpiry } from "@/lib/retail-logic";
import { useDraggableModal } from "@/hooks/useDraggableModal";

const CATEGORIES = [
  "Biscuits & Snacks",
  "Dairy & Bakery",
  "Staples",
  "Beverages",
  "Personal Care",
  "Household",
  "Medicines",
  "Other",
];

const INITIAL_FORM = {
  name: "",
  brand: "",
  category: "Biscuits & Snacks",
  unit: "packets",
  lowStockThreshold: 10,
  imageUrl: "",
  barcode: "",
  batchNumber: "",
  quantity: 10,
  purchasePrice: 0,
  sellingPrice: 0,
  mrp: 0,
  manufacturingDate: "",
  expiryDate: "",
};

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(String(reader.result || ""));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = String(reader.result || "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void | Promise<void>;
}

/** Shared modal for adding a new product or incoming stock batch. */
export function AddProductModal({ open, onClose, onSaved }: AddProductModalProps) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const { modalStyle, dragHandleProps, isDragging } = useDraggableModal(open);

  if (!open) return null;

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(form.mrp) > 0 && Number(form.sellingPrice) > Number(form.mrp)) {
      setErrorMsg("Selling price cannot be greater than MRP.");
      return;
    }
    const dateErr = validateMfdAndExpiry(
      form.manufacturingDate,
      form.expiryDate
    );
    if (dateErr) {
      setErrorMsg(dateErr);
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          lowStockThreshold: Number(form.lowStockThreshold),
          quantity: Number(form.quantity),
          purchasePrice: Number(form.purchasePrice),
          sellingPrice: Number(form.sellingPrice),
          mrp: Number(form.mrp),
          source: "IN_MANUAL",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to save product");
      } else {
        setForm(INITIAL_FORM);
        onClose();
        await onSaved?.();
      }
    } catch {
      setErrorMsg("Network error while saving product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
      <div
        style={modalStyle}
        className={`bg-bg-card border border-border-strong rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-elevated animate-modal-in ${
          isDragging ? "select-none" : ""
        }`}
      >
        <div
          {...dragHandleProps}
          title="Drag to move window"
          className="flex items-center justify-between mb-4 pb-2 border-b border-border-warm cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <div className="flex items-center gap-2">
            <GripHorizontal className="w-4 h-4 text-ink-muted shrink-0" />
            <h2 className="text-lg font-semibold text-ink-primary">
              Add Product / New Stock Batch
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-status-danger-bg text-status-danger text-xs">
            {errorMsg}
          </div>
        )}
        <form onSubmit={handleAddProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="retail-label">Product Image</label>
              <div className="flex items-center gap-3">
                <ProductThumbnail
                  name={form.name || "PR"}
                  category={form.category}
                  imageUrl={form.imageUrl}
                  size="lg"
                />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <label className="retail-btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await resizeImageFile(file);
                          setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
                        }}
                      />
                    </label>
                    {form.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, imageUrl: "" })}
                        className="retail-btn-secondary py-1.5 px-3 text-xs"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                    onChange={(e) =>
                      setForm({ ...form, imageUrl: e.target.value })
                    }
                    placeholder="Or paste image URL (https://...)"
                    className="retail-input py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="retail-label">Product Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Good Day Butter Biscuits"
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Brand</label>
              <input
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g. Britannia"
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="retail-input"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="retail-label">Quantity *</label>
              <input
                required
                type="number"
                min={0}
                value={form.quantity}
                onChange={(e) =>
                  setForm({ ...form, quantity: Number(e.target.value) })
                }
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Unit</label>
              <input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="packets / pieces / kg"
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Purchase Price (₹) *</label>
              <input
                required
                type="number"
                step="0.01"
                min={0}
                value={form.purchasePrice}
                onChange={(e) =>
                  setForm({ ...form, purchasePrice: Number(e.target.value) })
                }
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Selling Price (₹) *</label>
              <input
                required
                type="number"
                step="0.01"
                min={0}
                max={form.mrp > 0 ? form.mrp : undefined}
                value={form.sellingPrice}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setForm({
                    ...form,
                    sellingPrice: form.mrp > 0 ? Math.min(next, form.mrp) : next,
                  });
                }}
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">MRP (₹) *</label>
              <input
                required
                type="number"
                step="0.01"
                min={0}
                value={form.mrp}
                onChange={(e) =>
                  setForm({ ...form, mrp: Number(e.target.value) })
                }
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Batch Number</label>
              <input
                value={form.batchNumber}
                onChange={(e) =>
                  setForm({ ...form, batchNumber: e.target.value })
                }
                placeholder="Auto-generated if blank"
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Manufacturing Date</label>
              <input
                type="date"
                max={form.expiryDate || undefined}
                value={form.manufacturingDate}
                onChange={(e) => {
                  const nextMfd = e.target.value;
                  setForm({ ...form, manufacturingDate: nextMfd });
                  setErrorMsg(
                    validateMfdAndExpiry(nextMfd, form.expiryDate) || ""
                  );
                }}
                className="retail-input"
              />
            </div>
            <div>
              <label className="retail-label">Expiry Date</label>
              <input
                type="date"
                min={form.manufacturingDate || undefined}
                value={form.expiryDate}
                onChange={(e) => {
                  const nextExp = e.target.value;
                  setForm({ ...form, expiryDate: nextExp });
                  setErrorMsg(
                    validateMfdAndExpiry(form.manufacturingDate, nextExp) || ""
                  );
                }}
                className="retail-input"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="retail-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="retail-btn-primary"
            >
              {saving ? "Saving..." : "Save to Inventory"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
