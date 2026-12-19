"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Tag,
} from "lucide-react";
import {
  ComboOffer,
  DiscountRecommendation,
  ProductWithBatches,
} from "@/types/retail";

export default function SmartSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<DiscountRecommendation[]>([]);
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [combos, setCombos] = useState<ComboOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [manualDiscounts, setManualDiscounts] = useState<Record<string, string>>({});
  const [belowCostPrompt, setBelowCostPrompt] = useState<{
    batchId: string;
    productName: string;
    batchNumber: string;
    discountPercent: number;
    warning: string;
  } | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  // Custom Combo Builder state
  const [comboName, setComboName] = useState("");
  const [comboItems, setComboItems] = useState<
    Array<{ productId: string; quantity: number }>
  >([
    { productId: "", quantity: 1 },
    { productId: "", quantity: 1 },
  ]);
  const [comboPrice, setComboPrice] = useState("");
  const [comboNote, setComboNote] = useState("");
  const [savingCombo, setSavingCombo] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sugRes, prodRes, comboRes] = await Promise.all([
        fetch("/api/suggestions"),
        fetch("/api/products"),
        fetch("/api/combos"),
      ]);
      const sugJson = await sugRes.json();
      const prodJson = await prodRes.json();
      const comboJson = await comboRes.json();

      setSuggestions(sugJson.suggestions || []);
      setProducts(prodJson.products || []);
      setCombos(comboJson.combos || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const applyDiscount = async (
    batchId: string,
    discountPercent: number,
    confirmBelowCost = false
  ) => {
    setNotice("");
    setErrorMsg("");
    const res = await fetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batchId,
        discountPercent,
        confirmBelowCost,
      }),
    });
    const json = await res.json();

    if (!res.ok) {
      setErrorMsg(json.error || "Failed to apply discount.");
      return;
    }

    if (json.requiresConfirmation) {
      const matched = suggestions.find((s) => s.batchId === batchId);
      setBelowCostPrompt({
        batchId,
        productName: matched?.productName || "Selected Product",
        batchNumber: matched?.batchNumber || "",
        discountPercent,
        warning: json.warning,
      });
      return;
    }

    if (json.applied) {
      setBelowCostPrompt(null);
      setNotice(
        `Discount applied! Batch selling price updated to ₹${json.batch.sellingPrice}.`
      );
      await loadAll();
    }
  };

  const { regularTotal, mrpTotal, costTotal } = useMemo(() => {
    let reg = 0;
    let mrp = 0;
    let cost = 0;
    for (const line of comboItems) {
      const prod = products.find((p) => p.id === line.productId);
      const qty = Number(line.quantity) || 1;
      const sell = prod?.batches[0]?.sellingPrice ?? 0;
      const itemMrp = prod?.batches[0]?.mrp || sell;
      const itemCost = prod?.batches[0]?.purchasePrice ?? 0;
      reg += sell * qty;
      mrp += itemMrp * qty;
      cost += itemCost * qty;
    }
    return {
      regularTotal: Number(reg.toFixed(2)),
      mrpTotal: Number(mrp.toFixed(2)),
      costTotal: Number(cost.toFixed(2)),
    };
  }, [comboItems, products]);

  const parsedComboPrice = Number(comboPrice);
  const previewSavings =
    comboPrice !== "" && !Number.isNaN(parsedComboPrice)
      ? Number(Math.max(0, regularTotal - parsedComboPrice).toFixed(2))
      : 0;

  const handleCreateCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setNotice("");
    const validItems = comboItems.filter((i) => i.productId && i.quantity > 0);
    if (validItems.length < 2) {
      setErrorMsg("Please select at least 2 products for your combo offer.");
      return;
    }
    const numericComboPrice = Number(comboPrice);
    if (comboPrice === "" || Number.isNaN(numericComboPrice) || numericComboPrice < 0) {
      setErrorMsg("Combo offer price cannot be negative.");
      return;
    }
    if (regularTotal > 0 && numericComboPrice > regularTotal) {
      setErrorMsg("Combo offer price cannot exceed the regular total.");
      return;
    }

    setSavingCombo(true);
    try {
      const res = await fetch("/api/combos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: comboName,
          items: validItems,
          comboPrice: Number(comboPrice),
          note: comboNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to save combo offer.");
        return;
      }

      if (json.requiresConfirmation) {
        const proceed = window.confirm(json.warning);
        if (!proceed) return;
        const confirmRes = await fetch("/api/combos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: comboName,
            items: validItems,
            comboPrice: Number(comboPrice),
            note: comboNote,
            confirmBelowCost: true,
          }),
        });
        const confirmJson = await confirmRes.json();
        if (!confirmRes.ok) {
          setErrorMsg(confirmJson.error || "Failed to save combo offer.");
          return;
        }
        setNotice(`Combo offer "${confirmJson.combo.name}" created (below cost confirmed).`);
      } else {
        setNotice(`Combo offer "${json.combo.name}" created!`);
      }
      setComboName("");
      setComboItems([
        { productId: "", quantity: 1 },
        { productId: "", quantity: 1 },
      ]);
      setComboPrice("");
      setComboNote("");
      await loadAll();
    } finally {
      setSavingCombo(false);
    }
  };

  const handleDeleteCombo = async (id: string) => {
    await fetch(`/api/combos?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-accent-olive" />
          <span>Smart Suggestions &amp; Combo Offers</span>
        </h1>
        <p className="text-sm text-ink-secondary">
          Review clearance discount recommendations or create your own custom product combo offers. Prices never change without your approval.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-status-success-bg border border-status-success/25 text-xs text-status-success flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger/25 text-xs text-status-danger flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {belowCostPrompt && (
        <div className="fixed inset-0 z-50 bg-ink-primary/35 flex items-center justify-center p-4">
          <div className="bg-white border border-border-warm rounded-xl w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-status-danger-bg text-status-danger flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-ink-primary">
                  Below-Cost Discount Warning
                </h3>
                <p className="text-xs font-medium text-accent-olive mt-0.5">
                  {belowCostPrompt.productName}
                  {belowCostPrompt.batchNumber
                    ? ` · Batch ${belowCostPrompt.batchNumber}`
                    : ""}{" "}
                  ({belowCostPrompt.discountPercent}% off)
                </p>
              </div>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed bg-status-danger-bg/60 border border-status-danger/20 rounded-lg p-3">
              {belowCostPrompt.warning}
            </p>
            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setBelowCostPrompt(null)}
                className="retail-btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  applyDiscount(
                    belowCostPrompt.batchId,
                    belowCostPrompt.discountPercent,
                    true
                  )
                }
                className="retail-btn-danger text-xs"
              >
                Confirm Below-Cost Price
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Combo Offer Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="retail-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
              <Tag className="w-4 h-4 text-accent-olive" />
              <span>Create Your Own Combo Offer</span>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Bundle 2 or more products together at a special combo price.
            </p>
          </div>

          <form onSubmit={handleCreateCombo} className="space-y-3.5">
            <div>
              <label className="retail-label">Combo Offer Name *</label>
              <input
                required
                value={comboName}
                onChange={(e) => setComboName(e.target.value)}
                placeholder="e.g. Tea & Biscuits Morning Combo"
                className="retail-input"
              />
            </div>

            <div className="space-y-2">
              <label className="retail-label mb-0">Products in Combo *</label>
              {comboItems.map((line, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    required
                    value={line.productId}
                    onChange={(e) => {
                      const next = [...comboItems];
                      next[idx].productId = e.target.value;
                      setComboItems(next);
                    }}
                    className="retail-input flex-1 text-xs py-2"
                  >
                    <option value="">Select product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Sell ₹{p.batches[0]?.sellingPrice ?? 0} · MRP ₹{p.batches[0]?.mrp ?? 0})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...comboItems];
                      next[idx].quantity = Number(e.target.value);
                      setComboItems(next);
                    }}
                    className="retail-input w-20 text-xs py-2"
                  />
                  {comboItems.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setComboItems(comboItems.filter((_, i) => i !== idx))
                      }
                      className="p-2 text-status-danger hover:bg-status-danger-bg rounded-md"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setComboItems([...comboItems, { productId: "", quantity: 1 }])
                }
                className="retail-btn-secondary py-1.5 px-3 text-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product to Combo
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="retail-label">Combo Offer Price (₹) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min={0}
                  max={regularTotal > 0 ? regularTotal : undefined}
                  value={comboPrice}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setComboPrice("");
                      return;
                    }
                    if (raw.includes("-")) return;
                    const next = Number(raw);
                    if (Number.isNaN(next) || next < 0) return;
                    setComboPrice(
                      regularTotal > 0 && next > regularTotal ? String(regularTotal) : raw
                    );
                  }}
                  placeholder="Enter bundle price"
                  className="retail-input"
                />
              </div>
              <div className="p-3 rounded-lg bg-bg-main border border-border-warm flex flex-col justify-center">
                <p className="text-[11px] text-ink-secondary">
                  MRP Total: <span className="font-semibold text-ink-primary">₹{mrpTotal}</span>
                </p>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  Regular Total: <span className="font-semibold text-ink-primary">₹{regularTotal}</span>
                </p>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  Cost Total: <span className={`font-semibold ${comboPrice !== "" && parsedComboPrice < costTotal ? "text-status-danger" : "text-ink-primary"}`}>₹{costTotal}</span>
                </p>
                <p className="text-xs font-semibold text-status-success mt-0.5">
                  Customer Saves: ₹{previewSavings}
                </p>
              </div>
            </div>

            <div>
              <label className="retail-label">Offer Note (Optional)</label>
              <input
                value={comboNote}
                onChange={(e) => setComboNote(e.target.value)}
                placeholder="e.g. Valid on evening counter purchases"
                className="retail-input"
              />
            </div>

            <button
              type="submit"
              disabled={savingCombo}
              className="retail-btn-primary w-full"
            >
              {savingCombo ? "Saving Combo..." : "Save Combo Offer"}
            </button>
          </form>
        </div>

        {/* Saved Combo Offers */}
        <div className="retail-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-ink-primary">
            Your Custom Combo Offers
          </h2>
          {combos.length === 0 ? (
            <p className="text-xs text-ink-secondary py-6 text-center bg-bg-main rounded-lg border border-border-warm">
              No custom combo offers created yet. Use the form on the left to bundle products.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
              {combos.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-lg bg-bg-main border border-border-warm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">
                        {c.name}
                      </p>
                      <p className="text-xs text-ink-secondary mt-0.5">
                        {c.items
                          .map((i) => `${i.productName} × ${i.quantity}`)
                          .join(" + ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCombo(c.id)}
                      className="p-1.5 text-ink-muted hover:text-status-danger rounded-md"
                      title="Delete combo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1.5 border-t border-border-warm">
                    <span className="text-ink-secondary">
                      Regular: <span className="line-through">₹{c.regularTotal}</span>{" "}
                      → <span className="font-semibold text-accent-olive">Combo: ₹{c.comboPrice}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-status-success-bg text-status-success font-medium">
                      Save ₹{c.savings}
                    </span>
                  </div>
                  {c.note && (
                    <p className="text-[11px] text-ink-secondary">{c.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Clearance Suggestions */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink-primary">
          AI Clearance Discount Suggestions
        </h2>
        {loading ? (
          <div className="retail-card p-8 text-center text-sm text-ink-secondary">
            Analyzing stock and sales velocity...
          </div>
        ) : suggestions.length === 0 ? (
          <div className="retail-card p-8 text-center text-sm text-ink-secondary">
            No near-expiry slow-moving batches need discounting right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {suggestions.map((s) => {
              const customVal =
                manualDiscounts[s.batchId] ?? String(s.suggestedDiscountPercent);
              return (
                <div key={s.id} className="retail-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-base text-ink-primary">
                        {s.productName}
                      </h3>
                      <p className="text-xs text-ink-secondary">
                        Batch {s.batchNumber} · {s.availableQuantity} left · Expires in{" "}
                        <span className="font-semibold text-status-warning">
                          {s.daysRemaining} day{s.daysRemaining === 1 ? "" : "s"}
                        </span>
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-accent-sage-soft text-accent-olive">
                      Suggested: {s.suggestedDiscountPercent}% off
                    </span>
                  </div>

                  <p className="text-xs text-ink-secondary bg-bg-main p-3 rounded-lg border border-border-warm">
                    {s.reason}
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-bg-secondary/60">
                      <p className="text-ink-secondary">Purchase / MRP</p>
                      <p className="font-semibold text-ink-primary mt-0.5">
                        ₹{s.purchasePrice} / ₹{s.mrp}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-bg-secondary/60">
                      <p className="text-ink-secondary">Suggested Price</p>
                      <p className="font-semibold text-accent-olive mt-0.5">
                        ₹{s.suggestedSellingPrice}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-bg-secondary/60">
                      <p className="text-ink-secondary">Loss Avoided</p>
                      <p className="font-semibold text-status-success mt-0.5">
                        ₹{s.potentialLossAvoided}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-border-warm">
                    <button
                      type="button"
                      onClick={() =>
                        applyDiscount(s.batchId, s.suggestedDiscountPercent)
                      }
                      className="retail-btn-primary flex-1"
                    >
                      Apply {s.suggestedDiscountPercent}% AI Offer
                    </button>
                    <div className="flex gap-1.5 flex-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={customVal}
                        onChange={(e) =>
                          setManualDiscounts({
                            ...manualDiscounts,
                            [s.batchId]: e.target.value,
                          })
                        }
                        placeholder="% off"
                        className="retail-input py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const pct = Number(customVal);
                          if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                            setErrorMsg("Enter a manual discount between 0% and 100%.");
                            return;
                          }
                          applyDiscount(s.batchId, pct);
                        }}
                        className="retail-btn-secondary shrink-0 text-xs"
                      >
                        Apply Manual
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
