"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Tag,
  Search,
  Clock,
  ShieldCheck,
  TrendingUp,
  Layers,
  ArrowRight,
  Percent,
  Minus,
  PackageCheck,
  RefreshCw,
} from "lucide-react";
import {
  ComboOffer,
  DiscountRecommendation,
  ProductWithBatches,
} from "@/types/retail";
import { AI_COMBO_SUGGESTIONS, AiComboSuggestion } from "@/data/ai-combos";
import { daysUntilExpiry } from "@/lib/retail-logic";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

type ActiveTab = "clearance" | "combos";
type UrgencyFilter = "all" | "3" | "7" | "15";

export default function SmartSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<DiscountRecommendation[]>([]);
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [combos, setCombos] = useState<ComboOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiPowered, setAiPowered] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const [refreshingAi, setRefreshingAi] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("clearance");
  const [search, setSearch] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("all");
  const [manualDiscounts, setManualDiscounts] = useState<Record<string, string>>({});
  const [applyingId, setApplyingId] = useState<string | null>(null);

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
  const [comboSearch, setComboSearch] = useState("");
  const [comboName, setComboName] = useState("");
  const [comboItems, setComboItems] = useState<
    Array<{ productId: string; quantity: number }>
  >([]);
  const [comboPrice, setComboPrice] = useState("");
  const [comboNote, setComboNote] = useState("");
  const [savingCombo, setSavingCombo] = useState(false);
  const [comboPanel, setComboPanel] = useState<"pick" | "ai" | "published">("pick");
  const [showAiCombos, setShowAiCombos] = useState(false);
  const [aiComboLoading, setAiComboLoading] = useState(false);
  const [publishingAiId, setPublishingAiId] = useState<string | null>(null);

  const handleRunAiCombos = () => {
    setComboPanel("ai");
    setAiComboLoading(true);
    setShowAiCombos(false);
    setTimeout(() => {
      setAiComboLoading(false);
      setShowAiCombos(true);
    }, 380);
  };

  const loadAiComboIntoBuilder = (combo: AiComboSuggestion) => {
    setComboName(combo.name);
    setComboItems(combo.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
    setComboPrice(String(combo.comboPrice));
    setComboNote(combo.note);
    setNotice(`Loaded "${combo.name}" into the Bundle Ticket.`);
  };

  const publishAiCombo = async (combo: AiComboSuggestion) => {
    setPublishingAiId(combo.id);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/combos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: combo.name,
          items: combo.items.map((it) => ({ productId: it.productId, quantity: it.quantity })),
          comboPrice: combo.comboPrice,
          note: combo.note,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to publish AI combo.");
        return;
      }
      setNotice(`Published AI combo "${json.combo.name}"!`);
      await loadAll();
    } finally {
      setPublishingAiId(null);
    }
  };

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
      setAiPowered(Boolean(sugJson.aiPowered));
      setAiStatus(sugJson.message || "");
      setProducts(prodJson.products || []);
      setCombos(comboJson.combos || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAiPricing = async () => {
    setRefreshingAi(true);
    setNotice("");
    setErrorMsg("");
    try {
      const res = await fetch("/api/suggestions?refresh=true");
      const json = await res.json();
      setSuggestions(json.suggestions || []);
      setAiPowered(Boolean(json.aiPowered));
      setAiStatus(json.message || "");
      setNotice(
        json.aiPowered
          ? "AI recalculated clearance discounts based on expiry urgency and stock velocity."
          : json.message || "Updated using dynamic urgency-based pricing tiers."
      );
    } catch {
      setErrorMsg("Could not refresh AI suggestions.");
    } finally {
      setRefreshingAi(false);
    }
  };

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
    setApplyingId(batchId);
    try {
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
    } finally {
      setApplyingId(null);
    }
  };

  const filteredSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suggestions.filter((s) => {
      if (urgencyFilter === "3" && s.daysRemaining > 3) return false;
      if (urgencyFilter === "7" && s.daysRemaining > 7) return false;
      if (urgencyFilter === "15" && s.daysRemaining > 15) return false;
      if (!q) return true;
      return (
        s.productName.toLowerCase().includes(q) ||
        s.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [suggestions, search, urgencyFilter]);

  const totalLossAvoided = useMemo(
    () => suggestions.reduce((sum, s) => sum + (s.potentialLossAvoided || 0), 0),
    [suggestions]
  );

  const { regularTotal, mrpTotal } = useMemo(() => {
    let reg = 0;
    let mrp = 0;
    for (const line of comboItems) {
      const prod = products.find((p) => p.id === line.productId);
      const qty = Number(line.quantity) || 1;
      const sell = prod?.batches[0]?.sellingPrice ?? 0;
      const itemMrp = prod?.batches[0]?.mrp || sell;
      reg += sell * qty;
      mrp += itemMrp * qty;
    }
    return {
      regularTotal: Number(reg.toFixed(2)),
      mrpTotal: Number(mrp.toFixed(2)),
    };
  }, [comboItems, products]);

  const parsedComboPrice = Number(comboPrice);
  const previewSavings =
    comboPrice !== "" && !Number.isNaN(parsedComboPrice)
      ? Number(Math.max(0, regularTotal - parsedComboPrice).toFixed(2))
      : 0;

  const selectedComboProducts = useMemo(
    () =>
      comboItems
        .map((line) => {
          const prod = products.find((p) => p.id === line.productId);
          return prod ? { prod, quantity: line.quantity } : null;
        })
        .filter((x): x is { prod: ProductWithBatches; quantity: number } => x !== null),
    [comboItems, products]
  );

  const comboQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of comboItems) {
      if (line.productId) map.set(line.productId, line.quantity);
    }
    return map;
  }, [comboItems]);

  const activeStockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.isArchived || p.deletedAt) {
        map.set(p.id, 0);
        continue;
      }
      const activeQty = (p.batches || [])
        .filter((b) => daysUntilExpiry(b.expiryDate) >= 0)
        .reduce(
          (sum, b) =>
            sum +
            (b.availableQuantity ?? Math.max(0, b.quantity - (b.reservedQuantity || 0))),
          0
        );
      map.set(p.id, activeQty);
    }
    return map;
  }, [products]);

  const filteredComboProducts = useMemo(() => {
    const q = comboSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (p.isArchived || p.deletedAt) return false;
      const activeQty = activeStockMap.get(p.id) ?? 0;
      if (activeQty <= 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, comboSearch, activeStockMap]);

  const addProductToCombo = (productId: string) => {
    const maxQty = activeStockMap.get(productId) ?? 0;
    if (maxQty <= 0) return;
    setErrorMsg("");
    setComboItems((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        if (existing.quantity >= maxQty) return prev;
        return prev.map((i) =>
          i.productId === productId
            ? { ...i, quantity: Math.min(i.quantity + 1, maxQty) }
            : i
        );
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const updateComboQty = (productId: string, nextQty: number) => {
    const maxQty = activeStockMap.get(productId) ?? 0;
    if (nextQty <= 0 || maxQty <= 0) {
      setComboItems((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    const clamped = Math.min(nextQty, maxQty);
    setComboItems((prev) =>
      prev.map((i) =>
        i.productId === productId ? { ...i, quantity: clamped } : i
      )
    );
  };

  const applyBundleDiscountPct = (pct: number) => {
    if (regularTotal <= 0) return;
    const next = Number((regularTotal * (1 - pct / 100)).toFixed(2));
    setComboPrice(String(next));
  };

  const handleCreateCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setNotice("");
    const validItems = comboItems.filter((i) => i.productId && i.quantity > 0);
    if (validItems.length < 2) {
      setErrorMsg("Please select at least 2 products for your combo offer.");
      return;
    }
    for (const line of validItems) {
      const maxQty = activeStockMap.get(line.productId) ?? 0;
      if (line.quantity > maxQty) {
        const prod = products.find((p) => p.id === line.productId);
        setErrorMsg(
          `Quantity for "${prod?.name || "item"}" cannot exceed available active stock (${maxQty}).`
        );
        return;
      }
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

      setNotice(`Combo offer "${json.combo.name}" created!`);
      setComboName("");
      setComboItems([]);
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
    <div className="space-y-5">
      {/* Header + Segmented Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent-olive" />
            <span>Smart Suggestions</span>
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Approval-first AI clearance pricing &amp; custom bundle builder.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-bg-secondary border border-border-warm self-start">
          <button
            type="button"
            onClick={() => setActiveTab("clearance")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              activeTab === "clearance"
                ? "bg-white text-ink-primary shadow-card"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            <Percent className="w-3.5 h-3.5 text-accent-olive" />
            <span>AI Clearance</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeTab === "clearance"
                  ? "bg-accent-sage-soft text-accent-olive"
                  : "bg-white/70 text-ink-secondary"
              }`}
            >
              {suggestions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("combos")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              activeTab === "combos"
                ? "bg-white text-ink-primary shadow-card"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            <Tag className="w-3.5 h-3.5 text-accent-amber" />
            <span>Combo Studio</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeTab === "combos"
                  ? "bg-accent-amber-soft text-accent-amber"
                  : "bg-white/70 text-ink-secondary"
              }`}
            >
              {combos.length}
            </span>
          </button>
        </div>
      </div>

      {/* Compact 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-success-bg text-status-success flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Potential Loss Saved
            </p>
            <p className="text-base sm:text-lg font-semibold text-status-success tabular-nums leading-tight">
              {formatINR(totalLossAvoided)}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-accent-sage-soft text-accent-olive flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Clearance Batches
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary tabular-nums leading-tight">
              {suggestions.length}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-accent-amber-soft text-accent-amber flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Active Combos
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary tabular-nums leading-tight">
              {combos.length}
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-status-success-bg border border-status-success/25 text-xs text-status-success flex items-center gap-2 animate-fade-in-up">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger/25 text-xs text-status-danger flex items-center gap-2 animate-fade-in-up">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Below-Cost Confirmation Modal (transparent backdrop) */}
      {belowCostPrompt && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
          <div className="bg-white border border-border-strong rounded-xl w-full max-w-md p-5 sm:p-6 space-y-4 shadow-elevated animate-modal-in">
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

      {/* TAB 1: AI CLEARANCE */}
      {activeTab === "clearance" && (
        <div className="retail-card p-4 sm:p-5 space-y-4 animate-fade-in-up">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All Recommendations" },
                  { id: "3", label: "≤ 3 Days" },
                  { id: "7", label: "≤ 7 Days" },
                  { id: "15", label: "≤ 15 Days" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUrgencyFilter(f.id)}
                  className={`retail-pill ${
                    urgencyFilter === f.id ? "retail-pill-active" : "retail-pill-idle"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product or batch..."
                  className="retail-input pl-9 py-2 text-xs w-full"
                />
              </div>
              <button
                type="button"
                onClick={refreshAiPricing}
                disabled={refreshingAi || loading}
                className="retail-btn-secondary py-2 px-3 text-xs shrink-0"
                title={aiPowered ? "Recalculate with Gemini AI" : "Run AI Pricing"}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingAi ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">
                  {refreshingAi ? "Thinking..." : aiPowered ? "Refresh AI" : "Run AI"}
                </span>
              </button>
            </div>
          </div>

          {!loading && aiStatus && (
            <p className="text-xs text-ink-secondary bg-bg-secondary/60 rounded-lg px-3 py-2">
              {aiStatus}
            </p>
          )}
          {!loading && aiPowered && (
            <p className="text-xs text-ink-secondary">
              Gemini recommends discounts using expiry, stock and sales velocity. Review each price before applying.
            </p>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-52 rounded-xl bg-bg-secondary/60 animate-pulse"
                />
              ))}
            </div>
          ) : filteredSuggestions.length === 0 ? (
            <div className="py-14 text-center space-y-2 border border-dashed border-border-warm rounded-xl bg-bg-main/40">
              <ShieldCheck className="w-9 h-9 text-accent-olive/50 mx-auto" />
              <p className="text-sm font-medium text-ink-primary">
                All caught up!
              </p>
              <p className="text-xs text-ink-secondary max-w-sm mx-auto">
                No near-expiry slow-moving batches match this filter right now.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSuggestions.map((s) => {
                const rawVal =
                  manualDiscounts[s.batchId] ?? String(s.suggestedDiscountPercent);
                const parsedPct = Number(rawVal);
                const effectivePct =
                  Number.isFinite(parsedPct) && parsedPct >= 0 && parsedPct <= 100
                    ? parsedPct
                    : s.suggestedDiscountPercent;
                const basePrice = s.mrp > 0 ? s.mrp : s.suggestedSellingPrice;
                const previewPrice = Number(
                  (basePrice * (1 - effectivePct / 100)).toFixed(2)
                );
                const isAiMatch = effectivePct === s.suggestedDiscountPercent;
                const isUrgent = s.daysRemaining <= 3;

                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-border-warm bg-bg-main/50 hover:bg-white hover:border-accent-sage hover:shadow-card transition-all duration-200 hover:-translate-y-0.5 p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumbnail
                        name={s.productName}
                        category=""
                        imageUrl={s.imageUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-ink-primary truncate">
                            {s.productName}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                              isUrgent
                                ? "bg-status-danger-bg text-status-danger"
                                : "bg-status-warning-bg text-status-warning"
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {s.daysRemaining}d left
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-secondary mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>
                            Batch <span className="font-mono">{s.batchNumber}</span> ·{" "}
                            {s.availableQuantity} left
                          </span>
                          {s.aiGenerated && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-accent-sage-soft text-accent-olive text-[9px] font-semibold uppercase tracking-wide">
                              <Sparkles className="w-2.5 h-2.5" />
                              AI
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-border-warm/80 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-ink-secondary">
                          MRP → New Price
                        </p>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span className="text-xs text-ink-muted line-through tabular-nums">
                            {formatINR(s.mrp)}
                          </span>
                          <ArrowRight className="w-3 h-3 text-ink-muted" />
                          <span className="text-base font-bold text-accent-olive tabular-nums">
                            {formatINR(previewPrice)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-wide text-ink-secondary">
                          Loss Avoided
                        </p>
                        <p className="text-xs font-semibold text-status-success tabular-nums mt-0.5">
                          +{formatINR(s.potentialLossAvoided)}
                        </p>
                      </div>
                    </div>

                    <p
                      title={s.reason}
                      className="text-[11px] text-ink-secondary line-clamp-3 px-0.5"
                    >
                      {s.reason}
                    </p>

                    <div className="space-y-2.5 pt-2 border-t border-border-warm/80">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {[s.suggestedDiscountPercent, 10, 20, 30]
                            .filter((v, idx, arr) => arr.indexOf(v) === idx)
                            .slice(0, 4)
                            .map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() =>
                                  setManualDiscounts({
                                    ...manualDiscounts,
                                    [s.batchId]: String(pct),
                                  })
                                }
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                  effectivePct === pct
                                    ? "bg-accent-sage-soft border-accent-olive text-accent-olive"
                                    : "bg-white border-border-warm text-ink-secondary hover:bg-bg-secondary"
                                }`}
                              >
                                {pct === s.suggestedDiscountPercent && s.aiGenerated ? `AI ${pct}%` : `${pct}%`}
                              </button>
                            ))}
                        </div>

                        <div className="relative w-16 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={rawVal}
                            onChange={(e) =>
                              setManualDiscounts({
                                ...manualDiscounts,
                                [s.batchId]: e.target.value,
                              })
                            }
                            aria-label="Custom discount percent"
                            className="retail-input py-1 px-2 pr-5 text-xs text-right tabular-nums"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-muted pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={applyingId === s.batchId}
                        onClick={() => {
                          if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
                            setErrorMsg("Enter a discount between 0% and 100%.");
                            return;
                          }
                          applyDiscount(s.batchId, parsedPct);
                        }}
                        className="retail-btn-primary w-full py-2 text-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {applyingId === s.batchId
                            ? "Applying..."
                            : `Apply ${effectivePct}%${isAiMatch ? " AI Offer" : " Discount"}`}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMBO STUDIO — Compact No-Scroll Workspace */}
      {activeTab === "combos" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start animate-fade-in-up">
          {/* Left: Unified Tabbed Workspace (Pick Products / AI Combos / Published) */}
          <div className="lg:col-span-7 xl:col-span-8 retail-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-warm">
              <div className="inline-flex items-center rounded-lg border border-border-warm bg-bg-secondary p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setComboPanel("pick")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    comboPanel === "pick"
                      ? "bg-white text-ink-primary shadow-sm"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  Pick Products ({filteredComboProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setComboPanel("ai")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                    comboPanel === "ai"
                      ? "bg-white text-ink-primary shadow-sm"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-accent-amber" />
                  AI Combos ({AI_COMBO_SUGGESTIONS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setComboPanel("published")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    comboPanel === "published"
                      ? "bg-white text-ink-primary shadow-sm"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  Published ({combos.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {comboPanel === "pick" && (
                  <div className="relative w-44 sm:w-52">
                    <Search className="w-3.5 h-3.5 text-ink-secondary absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={comboSearch}
                      onChange={(e) => setComboSearch(e.target.value)}
                      placeholder="Search products..."
                      className="retail-input pl-8 py-1.5 text-xs w-full"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleRunAiCombos}
                  disabled={aiComboLoading}
                  className="retail-btn-accent py-1.5 px-3 text-xs shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiComboLoading ? "Generating..." : "Run AI"}</span>
                </button>
              </div>
            </div>

            {comboPanel === "ai" && (
              <div className="max-h-[450px] overflow-y-auto pr-1">
                {aiComboLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-36 rounded-xl bg-bg-secondary/70 animate-pulse" />
                    ))}
                  </div>
                ) : !showAiCombos ? (
                  <div className="py-12 text-center space-y-3 border border-dashed border-border-warm rounded-xl">
                    <Sparkles className="w-7 h-7 text-accent-amber mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-ink-primary">
                        Generate Margin-Safe Combos
                      </p>
                      <p className="text-xs text-ink-secondary max-w-sm mx-auto">
                        Click Run AI to view curated bundles built from your current active inventory.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRunAiCombos}
                      className="retail-btn-accent py-2 px-4 text-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Run AI
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {AI_COMBO_SUGGESTIONS.map((combo) => (
                      <div
                        key={combo.id}
                        className="p-3.5 rounded-xl bg-bg-main/70 border border-border-warm hover:bg-white hover:border-accent-olive/50 hover:shadow-card transition-all duration-200 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-amber-soft text-accent-amber border border-accent-amber/20">
                              {combo.tag}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-status-success-bg text-status-success tabular-nums">
                              Save ₹{combo.savings}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-ink-primary leading-snug">
                            {combo.name}
                          </h3>
                          <ul className="space-y-0.5 text-[11px] text-ink-secondary">
                            {combo.items.map((it) => (
                              <li key={it.productId} className="truncate">
                                • {it.quantity} × {it.productName}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2 pt-2 border-t border-border-warm">
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-ink-muted line-through mr-1.5 tabular-nums">
                                ₹{combo.regularTotal}
                              </span>
                              <span className="text-sm font-bold text-accent-olive tabular-nums">
                                ₹{combo.comboPrice}
                              </span>
                            </div>
                            <span className="text-[11px] font-medium text-status-success tabular-nums">
                              Profit ₹{combo.estimatedProfit}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => loadAiComboIntoBuilder(combo)}
                              className="retail-btn-secondary py-1.5 px-2 text-[11px]"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              disabled={publishingAiId === combo.id}
                              onClick={() => void publishAiCombo(combo)}
                              className="retail-btn-primary py-1.5 px-2 text-[11px]"
                            >
                              {publishingAiId === combo.id ? "Saving..." : "Publish"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {comboPanel === "published" && (
              <div className="max-h-[450px] overflow-y-auto pr-1">
                {combos.length === 0 ? (
                  <p className="text-xs text-ink-secondary py-12 text-center bg-bg-main/50 rounded-xl border border-dashed border-border-warm">
                    No combo offers published yet. Pick 2 or more products or run AI to create your first bundle.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {combos.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-xl bg-bg-main/60 border border-border-warm hover:bg-white hover:border-accent-sage hover:shadow-card transition-all duration-200 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink-primary truncate">
                              {c.name}
                            </p>
                            {c.note && (
                              <p className="text-[11px] text-ink-secondary mt-0.5 truncate">
                                {c.note}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteCombo(c.id)}
                            className="p-1.5 text-ink-muted hover:text-status-danger rounded-lg hover:bg-status-danger-bg transition-colors shrink-0"
                            title="Delete combo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {c.items.map((i, idx) => (
                            <span
                              key={`${c.id}-${idx}`}
                              className="px-2 py-0.5 rounded-md bg-white border border-border-warm text-[11px] font-medium text-ink-primary"
                            >
                              {i.productName} ×{i.quantity}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-dashed border-border-strong">
                          <span className="text-ink-secondary tabular-nums">
                            <span className="line-through">{formatINR(c.regularTotal)}</span>{" "}
                            →{" "}
                            <span className="text-sm font-bold text-accent-olive">
                              {formatINR(c.comboPrice)}
                            </span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-status-success-bg text-status-success text-[11px] font-semibold tabular-nums">
                            Save {formatINR(c.savings)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {comboPanel === "pick" && (
              filteredComboProducts.length === 0 ? (
                <div className="py-12 text-center text-xs text-ink-secondary border border-dashed border-border-warm rounded-xl">
                  No products match your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[450px] overflow-y-auto pr-1">
                  {filteredComboProducts.map((p) => {
                    const qty = comboQtyMap.get(p.id) || 0;
                    const activeQty = activeStockMap.get(p.id) ?? 0;
                    const activeBatch =
                      p.batches.find((b) => daysUntilExpiry(b.expiryDate) >= 0) ||
                      p.batches[0];
                    const sell = activeBatch?.sellingPrice ?? 0;
                    const mrp = activeBatch?.mrp ?? sell;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 ${
                          qty > 0
                            ? "border-accent-olive bg-accent-sage-soft/20 shadow-sm"
                            : "border-border-warm bg-bg-main/50 hover:border-accent-sage hover:bg-white hover:shadow-card"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <ProductThumbnail
                            name={p.name}
                            category={p.category}
                            imageUrl={p.imageUrl}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-ink-primary truncate">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-ink-secondary truncate">
                              {p.brand ? `${p.brand} · ` : ""}
                              {p.category}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="text-sm font-bold text-ink-primary tabular-nums">
                                {formatINR(sell)}
                              </span>
                              {mrp > sell && (
                                <span className="text-[11px] text-ink-muted line-through tabular-nums">
                                  {formatINR(mrp)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/80">
                          <span className="text-[11px] text-ink-secondary tabular-nums">
                            {activeQty} {p.unit}
                          </span>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => addProductToCombo(p.id)}
                              disabled={activeQty <= 0}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-olive text-white text-xs font-medium hover:bg-accent-olive-hover disabled:opacity-40 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-lg border border-accent-olive bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() => updateComboQty(p.id, qty - 1)}
                                aria-label={`Decrease ${p.name}`}
                                className="px-2 py-1 text-accent-olive hover:bg-accent-sage-soft/50"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-2.5 text-xs font-semibold text-ink-primary tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateComboQty(p.id, qty + 1)}
                                disabled={qty >= activeQty}
                                aria-label={`Increase ${p.name}`}
                                className="px-2 py-1 text-accent-olive hover:bg-accent-sage-soft/50 disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {/* Right: Voucher / Bundle Ticket Studio */}
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4">
              <div className="retail-card overflow-hidden">
                <div className="bg-bg-sidebar text-white px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-accent-gold" />
                    <span className="text-sm font-semibold">Bundle Ticket</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold text-accent-gold tabular-nums">
                    {selectedComboProducts.length} item
                    {selectedComboProducts.length === 1 ? "" : "s"}
                  </span>
                </div>

                <form onSubmit={handleCreateCombo} className="p-4 sm:p-5 space-y-4">
                  <div>
                    <label className="retail-label">Combo Offer Name *</label>
                    <input
                      required
                      value={comboName}
                      onChange={(e) => setComboName(e.target.value)}
                      placeholder="e.g. Tea & Biscuits Morning Combo"
                      className="retail-input text-xs py-2"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                        Selected Items
                      </span>
                      {selectedComboProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setComboItems([])}
                          className="text-[11px] font-medium text-status-danger hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {selectedComboProducts.length === 0 ? (
                      <div className="py-5 px-3 text-center rounded-lg border border-dashed border-border-warm bg-bg-main/50 text-xs text-ink-secondary">
                        Tap at least 2 products on the left to build your bundle.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {selectedComboProducts.map(({ prod, quantity }) => {
                          const unitPrice = prod.batches[0]?.sellingPrice ?? 0;
                          const maxQty = activeStockMap.get(prod.id) ?? 0;
                          return (
                            <div
                              key={prod.id}
                              className="p-2 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <ProductThumbnail
                                  name={prod.name}
                                  category={prod.category}
                                  imageUrl={prod.imageUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-ink-primary truncate">
                                    {prod.name}
                                  </p>
                                  <p className="text-[10px] text-ink-secondary tabular-nums">
                                    {formatINR(unitPrice)} × {quantity}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <div className="inline-flex items-center rounded-md border border-border-warm bg-white">
                                  <button
                                    type="button"
                                    onClick={() => updateComboQty(prod.id, quantity - 1)}
                                    className="p-1 text-ink-secondary hover:text-ink-primary"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="px-1.5 text-xs font-semibold tabular-nums">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateComboQty(prod.id, quantity + 1)}
                                    disabled={quantity >= maxQty}
                                    className="p-1 text-ink-secondary hover:text-ink-primary disabled:opacity-40"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateComboQty(prod.id, 0)}
                                  aria-label={`Remove ${prod.name}`}
                                  className="p-1 text-ink-muted hover:text-status-danger"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-dashed border-border-strong pt-3 space-y-3">
                    {regularTotal > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-ink-secondary">
                          Quick Bundle Discount
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {[10, 15, 20, 25].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => applyBundleDiscountPct(pct)}
                              className="py-1 rounded-md border border-border-warm bg-bg-main text-[11px] font-semibold text-ink-primary hover:bg-accent-sage-soft hover:border-accent-olive hover:text-accent-olive transition-colors"
                            >
                              {pct}% off
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="retail-label">Bundle Price (₹) *</label>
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
                              regularTotal > 0 && next > regularTotal
                                ? String(regularTotal)
                                : raw
                            );
                          }}
                          placeholder="0.00"
                          className="retail-input py-2 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="retail-label">Note (Optional)</label>
                        <input
                          value={comboNote}
                          onChange={(e) => setComboNote(e.target.value)}
                          placeholder="e.g. Evening deal"
                          className="retail-input py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-bg-secondary/50 border border-border-warm flex items-center justify-between text-xs">
                      <div className="space-y-0.5 text-ink-secondary tabular-nums">
                        <p>
                          Regular:{" "}
                          <span className="line-through">
                            {formatINR(regularTotal)}
                          </span>
                        </p>
                        {previewSavings > 0 && (
                          <p className="font-semibold text-status-success">
                            Customer Saves {formatINR(previewSavings)}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-wide text-ink-secondary">
                          Combo Total
                        </p>
                        <p className="text-lg font-bold text-accent-olive tabular-nums">
                          {comboPrice !== "" ? formatINR(parsedComboPrice || 0) : "—"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingCombo || selectedComboProducts.length < 2}
                      className="retail-btn-primary w-full py-2.5 text-xs"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>
                        {savingCombo ? "Publishing..." : "Publish Combo Offer"}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
        </div>
      )}
    </div>
  );
}
