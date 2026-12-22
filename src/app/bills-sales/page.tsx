"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Search,
  Receipt,
  IndianRupee,
  Banknote,
  Smartphone,
  CreditCard,
  Clock,
  PackageCheck,
  X,
} from "lucide-react";
import { ProductWithBatches, Sale } from "@/types/retail";
import { daysUntilExpiry } from "@/lib/retail-logic";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

interface SellableProduct {
  product: ProductWithBatches;
  sellableQty: number;
  sellingPrice: number;
  mrp: number;
  discountPercent: number;
  earliestDays: number;
}

interface CartLine {
  productId: string;
  quantity: number;
}

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

function isSameLocalDay(isoDate: string, now: Date): boolean {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export default function BillsSalesPage() {
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "UPI" | "Card">("Cash");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [recordingSale, setRecordingSale] = useState(false);
  const [notice, setNotice] = useState<{
    type: "info" | "error" | "success";
    text: string;
  } | null>(null);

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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Only non-expired, in-stock inventory items sorted for counter POS
  const sellableProducts = useMemo<SellableProduct[]>(() => {
    const list: SellableProduct[] = [];
    for (const p of products) {
      if (p.isArchived || p.deletedAt) continue;

      const validBatches = (p.batches || [])
        .filter((b) => {
          const free = b.availableQuantity ?? b.quantity;
          return free > 0 && daysUntilExpiry(b.expiryDate) >= 0;
        })
        .sort(
          (a, b) =>
            new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
        );

      if (validBatches.length === 0) continue;

      const sellableQty = validBatches.reduce(
        (sum, b) => sum + (b.availableQuantity ?? b.quantity),
        0
      );
      const primaryBatch = validBatches[0];
      list.push({
        product: p,
        sellableQty,
        sellingPrice: primaryBatch.sellingPrice,
        mrp: primaryBatch.mrp,
        discountPercent: primaryBatch.discountPercent,
        earliestDays: daysUntilExpiry(primaryBatch.expiryDate),
      });
    }
    return list.sort((a, b) => a.product.name.localeCompare(b.product.name));
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of sellableProducts) {
      if (item.product.category) set.add(item.product.category);
    }
    return ["All", ...Array.from(set).sort()];
  }, [sellableProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sellableProducts.filter((item) => {
      if (categoryFilter !== "All" && item.product.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.product.name.toLowerCase().includes(q) ||
        item.product.brand.toLowerCase().includes(q) ||
        item.product.category.toLowerCase().includes(q) ||
        (item.product.barcode || "").toLowerCase().includes(q)
      );
    });
  }, [sellableProducts, categoryFilter, search]);

  const sellableMap = useMemo(() => {
    const map = new Map<string, SellableProduct>();
    for (const item of sellableProducts) {
      map.set(item.product.id, item);
    }
    return map;
  }, [sellableProducts]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.productId, line.quantity);
    }
    return map;
  }, [cart]);

  // Today's Sales summary
  const todaysSummary = useMemo(() => {
    const now = new Date();
    const todaysSales = sales.filter((s) => isSameLocalDay(s.saleDate, now));
    const revenue = todaysSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const itemsSold = todaysSales.reduce(
      (sum, s) => sum + s.items.reduce((isum, i) => isum + i.quantity, 0),
      0
    );
    const byMethod = {
      Cash: 0,
      UPI: 0,
      Card: 0,
    };
    for (const s of todaysSales) {
      byMethod[s.paymentMethod] = (byMethod[s.paymentMethod] || 0) + s.totalAmount;
    }
    return {
      count: todaysSales.length,
      revenue,
      itemsSold,
      byMethod,
    };
  }, [sales]);

  const addToCart = (productId: string) => {
    const info = sellableMap.get(productId);
    if (!info) return;
    setNotice(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId);
      if (existing) {
        if (existing.quantity >= info.sellableQty) return prev;
        return prev.map((c) =>
          c.productId === productId ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    const info = sellableMap.get(productId);
    const maxQty = info ? info.sellableQty : nextQty;
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.productId === productId
          ? { ...c, quantity: Math.min(nextQty, maxQty) }
          : c
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const billTotals = useMemo(() => {
    let total = 0;
    let mrpTotal = 0;
    let totalUnits = 0;
    for (const line of cart) {
      const info = sellableMap.get(line.productId);
      if (!info) continue;
      total += info.sellingPrice * line.quantity;
      const unitMrp = info.mrp > info.sellingPrice ? info.mrp : info.sellingPrice;
      mrpTotal += unitMrp * line.quantity;
      totalUnits += line.quantity;
    }
    return {
      total,
      savings: Math.max(0, mrpTotal - total),
      totalUnits,
    };
  }, [cart, sellableMap]);

  const handleOpenBillPopup = () => {
    if (cart.length === 0) return;

    for (const line of cart) {
      const info = sellableMap.get(line.productId);
      if (!info || line.quantity > info.sellableQty) {
        setNotice({
          type: "error",
          text: `Requested quantity for "${info?.product.name || "item"}" exceeds available non-expired stock.`,
        });
        return;
      }
    }

    setNotice(null);
    setBillModalOpen(true);
  };

  const handleConfirmBill = async () => {
    if (cart.length === 0) return;

    setRecordingSale(true);
    setNotice(null);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          items: cart,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error || "Failed to create bill" });
        setBillModalOpen(false);
        return;
      }
      setBillModalOpen(false);
      setCart([]);
      setNotice({
        type: "success",
        text: `Bill created (${formatINR(json.sale.totalAmount)} · ${paymentMethod}) and inventory updated.`,
      });
      await loadData();
    } catch {
      setNotice({ type: "error", text: "Network error creating bill." });
      setBillModalOpen(false);
    } finally {
      setRecordingSale(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Compact Today's Sales Section */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary tracking-tight">
            Counter Billing & Sales
          </h1>
          <p className="text-sm text-ink-secondary">
            Tap items from active inventory to build a customer bill. Expired items are automatically hidden.
          </p>
        </div>

        {/* Small Today's Sales Section */}
        <div className="retail-card px-4 py-3 bg-white flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-status-success-bg text-status-success flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
                Today&apos;s Sales
              </p>
              <p className="text-base font-semibold text-ink-primary leading-tight">
                {formatINR(todaysSummary.revenue)}
              </p>
            </div>
          </div>

          <div className="h-7 w-px bg-border-warm hidden sm:block" />

          <div>
            <p className="text-[11px] text-ink-secondary">Bills Today</p>
            <p className="text-sm font-semibold text-ink-primary">
              {todaysSummary.count}
            </p>
          </div>

          <div>
            <p className="text-[11px] text-ink-secondary">Units Sold</p>
            <p className="text-sm font-semibold text-ink-primary">
              {todaysSummary.itemsSold}
            </p>
          </div>

          {todaysSummary.count > 0 && (
            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-ink-secondary">
              {todaysSummary.byMethod.Cash > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-bg-secondary">
                  Cash {formatINR(todaysSummary.byMethod.Cash)}
                </span>
              )}
              {todaysSummary.byMethod.UPI > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-bg-secondary">
                  UPI {formatINR(todaysSummary.byMethod.UPI)}
                </span>
              )}
              {todaysSummary.byMethod.Card > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-bg-secondary">
                  Card {formatINR(todaysSummary.byMethod.Card)}
                </span>
              )}
            </div>
          )}
        </div>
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

      {/* Main POS Split: Left = Inventory Picker, Right = Current Bill */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Inventory Item Grid (scrollable) */}
        <div className="lg:col-span-7 xl:col-span-8 retail-card p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-accent-olive" />
                <span>Available Inventory</span>
                <span className="text-xs font-normal text-ink-secondary">
                  ({filteredProducts.length} items)
                </span>
              </h2>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, brand, barcode..."
                className="retail-input pl-9 py-2 text-xs w-full"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  categoryFilter === cat
                    ? "bg-accent-olive text-white border-accent-olive"
                    : "bg-white text-ink-secondary border-border-warm hover:bg-bg-secondary"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl bg-bg-secondary/60 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-secondary border border-dashed border-border-warm rounded-xl">
              No non-expired in-stock items match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1.5">
              {filteredProducts.map((item) => {
                const { product, sellableQty, sellingPrice, mrp, discountPercent, earliestDays } =
                  item;
                const inCartQty = cartQtyMap.get(product.id) || 0;
                const hasDiscount = mrp > sellingPrice && discountPercent > 0;

                return (
                  <div
                    key={product.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 ${
                      inCartQty > 0
                        ? "border-accent-olive bg-accent-sage-soft/20 shadow-sm"
                        : "border-border-warm bg-bg-main/50 hover:border-accent-sage hover:bg-bg-card hover:shadow-card"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumbnail
                        name={product.name}
                        category={product.category}
                        imageUrl={product.imageUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-primary truncate">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-ink-secondary truncate">
                          {product.brand ? `${product.brand} · ` : ""}
                          {product.category}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-sm font-bold text-ink-primary">
                            {formatINR(sellingPrice)}
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="text-[11px] text-ink-secondary line-through">
                                {formatINR(mrp)}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-accent-sage-soft text-accent-olive text-[10px] font-semibold">
                                -{discountPercent}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/80">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-medium text-ink-secondary">
                          {sellableQty} {product.unit}
                        </span>
                        {earliestDays <= 7 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-status-warning-bg text-status-warning text-[10px] font-medium">
                            <Clock className="w-2.5 h-2.5" />
                            {earliestDays}d
                          </span>
                        )}
                      </div>

                      {inCartQty === 0 ? (
                        <button
                          type="button"
                          onClick={() => addToCart(product.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-olive text-white text-xs font-medium hover:opacity-90 transition-opacity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center rounded-lg border border-accent-olive bg-white overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, inCartQty - 1)}
                            aria-label={`Decrease ${product.name}`}
                            className="px-2 py-1 text-accent-olive hover:bg-accent-sage-soft/50"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold text-ink-primary">
                            {inCartQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, inCartQty + 1)}
                            disabled={inCartQty >= sellableQty}
                            aria-label={`Increase ${product.name}`}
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
          )}
        </div>

        {/* Right Side: Current Bill + Small Sales History */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-4">
          {/* Current Bill (Counter POS) */}
          <div className="retail-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border-warm pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-accent-olive" />
                <h2 className="text-base font-semibold text-ink-primary">
                  Current Bill
                </h2>
                {billTotals.totalUnits > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-accent-sage-soft text-accent-olive text-xs font-semibold">
                    {billTotals.totalUnits} item{billTotals.totalUnits === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-medium text-status-danger hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <Receipt className="w-8 h-8 text-ink-secondary/40 mx-auto" />
                <p className="text-xs font-medium text-ink-primary">
                  No items selected yet
                </p>
                <p className="text-[11px] text-ink-secondary">
                  Click &quot;Add&quot; on any item from inventory to start billing.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {cart.map((line) => {
                  const info = sellableMap.get(line.productId);
                  if (!info) return null;
                  const lineTotal = info.sellingPrice * line.quantity;

                  return (
                    <div
                      key={line.productId}
                      className="p-2.5 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-ink-primary truncate">
                          {info.product.name}
                        </p>
                        <p className="text-[11px] text-ink-secondary">
                          {formatINR(info.sellingPrice)} × {line.quantity}{" "}
                          {info.product.unit}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center rounded-md border border-border-warm bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(line.productId, line.quantity - 1)
                            }
                            className="p-1 text-ink-secondary hover:text-ink-primary"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-xs font-semibold text-ink-primary">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(line.productId, line.quantity + 1)
                            }
                            disabled={line.quantity >= info.sellableQty}
                            className="p-1 text-ink-secondary hover:text-ink-primary disabled:opacity-40"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-xs font-semibold text-ink-primary w-14 text-right">
                          {formatINR(lineTotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeFromCart(line.productId)}
                          aria-label={`Remove ${info.product.name}`}
                          className="p-1 text-ink-secondary hover:text-status-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Payment Method */}
            <div className="space-y-1.5 pt-2 border-t border-border-warm">
              <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
                Payment Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "Cash", icon: Banknote },
                    { id: "UPI", icon: Smartphone },
                    { id: "Card", icon: CreditCard },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      paymentMethod === id
                        ? "bg-accent-sage-soft text-accent-olive border-accent-olive"
                        : "bg-white text-ink-secondary border-border-warm hover:bg-bg-secondary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Totals & Create Bill */}
            <div className="space-y-2 pt-2 border-t border-border-warm">
              {billTotals.savings > 0 && (
                <div className="flex items-center justify-between text-xs text-status-success">
                  <span>Customer Savings</span>
                  <span>-{formatINR(billTotals.savings)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink-primary">
                  Grand Total
                </span>
                <span className="text-lg font-bold text-ink-primary">
                  {formatINR(billTotals.total)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleOpenBillPopup}
                disabled={cart.length === 0 || recordingSale}
                className="retail-btn-primary w-full justify-center py-2.5 text-sm disabled:opacity-50"
              >
                <Receipt className="w-4 h-4" />
                <span>
                  {cart.length > 0
                    ? `Create Bill · ${formatINR(billTotals.total)}`
                    : "Create Bill"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Recent Sales History */}
      <div className="retail-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-accent-olive" />
            <h2 className="text-sm sm:text-base font-semibold text-ink-primary">
              Recent Sales History
            </h2>
          </div>
          <span className="text-xs text-ink-secondary">
            {sales.length} bill{sales.length === 1 ? "" : "s"}
          </span>
        </div>

        {sales.length === 0 ? (
          <p className="text-xs text-ink-secondary py-2">
            No sales recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[260px] overflow-y-auto pr-1.5">
            {sales.slice(0, 30).map((sale) => (
              <div
                key={sale.id}
                className="p-3 rounded-xl bg-bg-main border border-border-warm flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-white border border-border-warm text-[10px] font-semibold text-ink-primary">
                    {sale.paymentMethod}
                  </span>
                  <span className="text-[11px] text-ink-secondary">
                    {new Date(sale.saleDate).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <p className="text-xs font-medium text-ink-primary line-clamp-2">
                  {sale.items
                    .map((i) => `${i.productName} ×${i.quantity}`)
                    .join(", ")}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-border-warm/80">
                  <span className="text-[11px] text-ink-secondary">
                    {sale.source === "customer_order"
                      ? "Customer Order"
                      : sale.source === "bill_scan"
                      ? "Bill Scan"
                      : "Counter Sale"}
                  </span>
                  <div className="text-right">
                    <span className="text-sm font-bold text-ink-primary">
                      {formatINR(sale.totalAmount)}
                    </span>
                    {sale.totalDiscount > 0 && (
                      <p className="text-[10px] text-status-success">
                        Saved {formatINR(sale.totalDiscount)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bill Summary & Confirmation Popup */}
      {billModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
          onClick={() => !recordingSale && setBillModalOpen(false)}
        >
          <div
            className="bg-bg-card border border-border-strong rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-elevated space-y-4 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bill-popup-title"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border-warm">
              <div>
                <h2
                  id="bill-popup-title"
                  className="text-lg font-semibold text-ink-primary flex items-center gap-2"
                >
                  <Receipt className="w-5 h-5 text-accent-olive" />
                  <span>Bill Summary</span>
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  {new Date().toLocaleString()} · Payment: {paymentMethod}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !recordingSale && setBillModalOpen(false)}
                aria-label="Close bill summary"
                className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Added Items Table */}
            <div className="border border-border-warm rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[360px]">
                <thead>
                  <tr className="bg-bg-secondary/70 border-b border-border-warm text-ink-secondary">
                    <th className="py-2 px-3 font-medium">Item</th>
                    <th className="py-2 px-3 font-medium text-center">Qty</th>
                    <th className="py-2 px-3 font-medium text-right">Rate</th>
                    <th className="py-2 px-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm">
                  {cart.map((line) => {
                    const info = sellableMap.get(line.productId);
                    if (!info) return null;
                    return (
                      <tr key={line.productId}>
                        <td className="py-2.5 px-3 font-medium text-ink-primary">
                          {info.product.name}
                          <span className="block text-[11px] font-normal text-ink-secondary">
                            {info.product.brand || info.product.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-ink-primary">
                          {line.quantity} {info.product.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right text-ink-secondary">
                          {formatINR(info.sellingPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-ink-primary">
                          {formatINR(info.sellingPrice * line.quantity)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="p-3.5 rounded-lg bg-bg-secondary/50 border border-border-warm space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-ink-secondary">
                <span>Total Items</span>
                <span>{billTotals.totalUnits} units</span>
              </div>
              <div className="flex items-center justify-between text-ink-secondary">
                <span>Payment Method</span>
                <span className="font-medium text-ink-primary">{paymentMethod}</span>
              </div>
              {billTotals.savings > 0 && (
                <div className="flex items-center justify-between text-status-success">
                  <span>Discount / Savings</span>
                  <span>-{formatINR(billTotals.savings)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-border-warm text-sm font-bold text-ink-primary">
                <span>Total Cost</span>
                <span className="text-base">{formatINR(billTotals.total)}</span>
              </div>
            </div>

            {/* Action Button at the End */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                disabled={recordingSale}
                className="retail-btn-secondary"
              >
                Edit Items
              </button>
              <button
                type="button"
                onClick={handleConfirmBill}
                disabled={recordingSale}
                className="retail-btn-primary"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {recordingSale ? "Updating..." : "Complete Bill & Close"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
