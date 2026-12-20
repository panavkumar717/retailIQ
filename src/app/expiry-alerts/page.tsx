"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  AlertTriangle,
  Sparkles,
  Edit3,
  Search,
  IndianRupee,
  ShieldAlert,
  Percent,
  Calendar,
  X,
} from "lucide-react";
import {
  ExpiryAlertItem,
  ExpiryBatchEditModal,
} from "@/components/ExpiryBatchEditModal";
import { ProductThumbnail } from "@/components/ui/ProductThumbnail";

const WINDOWS = [
  { id: "all", label: "All Alerts" },
  { id: "expired", label: "Expired" },
  { id: "3", label: "Within 3 Days" },
  { id: "7", label: "Within 7 Days" },
  { id: "15", label: "Within 15 Days" },
  { id: "30", label: "Within 30 Days" },
];

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export default function ExpiryAlertsPage() {
  const [alerts, setAlerts] = useState<ExpiryAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [windowFilter, setWindowFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [inspectedBatchId, setInspectedBatchId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ExpiryAlertItem | null>(null);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      setAlerts(json.expiryAlerts || []);
    } catch (err) {
      console.error("Failed to load expiry alerts:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (windowFilter === "expired" && a.daysRemaining >= 0) return false;
      if (windowFilter === "3" && (a.daysRemaining < 0 || a.daysRemaining > 3))
        return false;
      if (windowFilter === "7" && (a.daysRemaining < 0 || a.daysRemaining > 7))
        return false;
      if (windowFilter === "15" && (a.daysRemaining < 0 || a.daysRemaining > 15))
        return false;
      if (windowFilter === "30" && (a.daysRemaining < 0 || a.daysRemaining > 30))
        return false;

      if (!q) return true;
      return (
        a.productName.toLowerCase().includes(q) ||
        a.brand.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [alerts, windowFilter, search]);

  const inspectedItem = useMemo(() => {
    if (!inspectedBatchId || filtered.length === 0) return null;
    return filtered.find((a) => a.batchId === inspectedBatchId) || null;
  }, [filtered, inspectedBatchId]);

  const summary = useMemo(() => {
    const totalRiskValue = filtered.reduce((s, a) => s + a.valueAtRisk, 0);
    const expiredCount = alerts.filter((a) => a.daysRemaining < 0).length;
    const criticalCount = alerts.filter(
      (a) => a.daysRemaining >= 0 && a.daysRemaining <= 3
    ).length;
    const weekCount = alerts.filter(
      (a) => a.daysRemaining > 3 && a.daysRemaining <= 7
    ).length;
    const monthCount = alerts.filter(
      (a) => a.daysRemaining > 7 && a.daysRemaining <= 30
    ).length;
    return {
      totalRiskValue,
      expiredCount,
      criticalCount,
      weekCount,
      monthCount,
      totalAll: alerts.length || 1,
    };
  }, [alerts, filtered]);

  return (
    <div className="space-y-5">
      {/* Header + Action Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary tracking-tight">
            Expiry Alerts
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Batch-wise expiry tracking. Tap any batch card to inspect risk or apply clearance discounts.
          </p>
        </div>

        <Link
          href="/smart-suggestions"
          className="retail-btn-primary py-2 px-4 text-xs self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Clearance Discounts</span>
        </Link>
      </div>

      {/* Spacious Risk Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-danger-bg text-status-danger flex items-center justify-center shrink-0">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Value at Risk
            </p>
            <p className="text-base sm:text-lg font-semibold text-status-danger leading-tight tabular-nums truncate">
              {formatINR(summary.totalRiskValue)}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-bg-secondary text-ink-primary flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Batches in View
            </p>
            <p className="text-base sm:text-lg font-semibold text-ink-primary leading-tight tabular-nums">
              {filtered.length}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-danger-bg text-status-danger flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Expired
            </p>
            <p className="text-base sm:text-lg font-semibold text-status-danger leading-tight tabular-nums">
              {summary.expiredCount}
            </p>
          </div>
        </div>

        <div className="retail-card px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-warning-bg text-status-warning flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
              Critical (≤ 3d)
            </p>
            <p className="text-base sm:text-lg font-semibold text-status-warning leading-tight tabular-nums">
              {summary.criticalCount}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Left = Batch Card Grid, Right = Sticky Batch Inspector (appears when clicked) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Expiring Batches Grid */}
        <div
          className={`${
            inspectedItem ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12"
          } retail-card p-4 sm:p-5 space-y-4 transition-all duration-200`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
              <Clock className="w-4 h-4 text-status-warning" />
              <span>Tracked Batches</span>
              <span className="text-xs font-normal text-ink-secondary">
                ({filtered.length} items)
              </span>
            </h2>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, brand, batch..."
                className="retail-input pl-9 py-2 text-xs w-full"
              />
            </div>
          </div>

          {/* Window Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWindowFilter(w.id)}
                className={`retail-pill ${
                  windowFilter === w.id ? "retail-pill-active" : "retail-pill-idle"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          {/* Batch Cards */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-32 rounded-xl bg-bg-secondary/60 animate-pulse"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-secondary border border-dashed border-border-warm rounded-xl">
              No batches found in this expiry window.
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                inspectedItem ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"
              }`}
            >
              {filtered.map((item) => {
                const isSelected = inspectedItem?.batchId === item.batchId;
                const isExpired = item.daysRemaining < 0;
                const isCritical = !isExpired && item.daysRemaining <= 3;

                return (
                  <div
                    key={item.batchId}
                    onClick={() =>
                      setInspectedBatchId((prev) =>
                        prev === item.batchId ? null : item.batchId
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setInspectedBatchId((prev) =>
                          prev === item.batchId ? null : item.batchId
                        );
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect ${item.productName} batch ${item.batchNumber}`}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer text-left ${
                      isSelected
                        ? "border-accent-olive bg-accent-sage-soft/20 shadow-sm"
                        : isExpired
                        ? "border-status-danger/30 bg-status-danger-bg/25 hover:border-status-danger/60 hover:bg-bg-card hover:shadow-card"
                        : "border-border-warm bg-bg-main/50 hover:border-accent-sage hover:bg-bg-card hover:shadow-card"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumbnail
                        name={item.productName}
                        category={item.category}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-primary truncate">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-ink-secondary truncate">
                          {item.brand ? `${item.brand} · ` : ""}
                          Batch {item.batchNumber}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-sm font-bold text-ink-primary tabular-nums">
                            {formatINR(item.sellingPrice)}
                          </span>
                          {typeof item.discountPercent === "number" &&
                            item.discountPercent > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-accent-sage-soft text-accent-olive text-[10px] font-semibold">
                                -{item.discountPercent}%
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-warm/80">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-medium text-ink-secondary tabular-nums">
                          {item.quantity} {item.unit}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            isExpired || isCritical
                              ? "bg-status-danger-bg text-status-danger"
                              : item.daysRemaining <= 7
                              ? "bg-status-warning-bg text-status-warning"
                              : "bg-bg-secondary text-ink-secondary"
                          }`}
                        >
                          {isExpired ? (
                            <>
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Expired
                            </>
                          ) : (
                            `${item.daysRemaining}d left`
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedBatchId(item.batchId);
                          setSelectedItem(item);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent-olive text-white text-xs font-medium hover:bg-accent-olive-hover transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side: Sticky Batch Action Panel (appears when a batch card is clicked) */}
        {inspectedItem && (
          <div className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-4 animate-fade-in-up">
            <div className="retail-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-border-warm pb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-accent-amber" />
                  <h2 className="text-base font-semibold text-ink-primary">
                    Batch Action Panel
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      inspectedItem.daysRemaining < 0 ||
                      inspectedItem.daysRemaining <= 3
                        ? "bg-status-danger-bg text-status-danger"
                        : inspectedItem.daysRemaining <= 7
                        ? "bg-status-warning-bg text-status-warning"
                        : "bg-bg-secondary text-ink-secondary"
                    }`}
                  >
                    {inspectedItem.daysRemaining < 0
                      ? `Expired ${Math.abs(inspectedItem.daysRemaining)}d ago`
                      : `${inspectedItem.daysRemaining} day${
                          inspectedItem.daysRemaining === 1 ? "" : "s"
                        } left`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectedBatchId(null)}
                    aria-label="Close Batch Action Panel"
                    className="p-1 rounded-lg text-ink-secondary hover:bg-bg-secondary hover:text-ink-primary transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div key={inspectedItem.batchId} className="space-y-4 animate-fade-in-up">
                <div className="flex items-start gap-3">
                  <ProductThumbnail
                    name={inspectedItem.productName}
                    category={inspectedItem.category}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-ink-primary truncate">
                      {inspectedItem.productName}
                    </h3>
                    <p className="text-xs text-ink-secondary truncate">
                      {inspectedItem.brand || inspectedItem.category} · Batch{" "}
                      <span className="font-mono font-medium text-ink-primary">
                        {inspectedItem.batchNumber}
                      </span>
                    </p>
                    <p className="text-[11px] text-ink-secondary mt-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>Expiry: {inspectedItem.expiryDate}</span>
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-bg-main border border-border-warm space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Available Stock</span>
                    <span className="font-semibold text-ink-primary tabular-nums">
                      {inspectedItem.quantity} {inspectedItem.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Purchase / Sell</span>
                    <span className="font-semibold text-ink-primary tabular-nums">
                      {formatINR(inspectedItem.purchasePrice)} /{" "}
                      {formatINR(inspectedItem.sellingPrice)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border-warm">
                    <span className="text-ink-secondary font-medium">
                      Purchase Value at Risk
                    </span>
                    <span className="text-sm font-bold text-status-danger tabular-nums">
                      {formatINR(inspectedItem.valueAtRisk)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedItem(inspectedItem)}
                  className="retail-btn-primary w-full py-2.5 text-sm"
                >
                  <Percent className="w-4 h-4" />
                  <span>Edit Batch &amp; Apply Discount</span>
                </button>
              </div>
            </div>

            {/* Compact Urgency Breakdown */}
            <div className="retail-card p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                Expiry Window Breakdown
              </h3>
              <div className="space-y-2.5 text-xs">
                {[
                  {
                    label: "Expired",
                    count: summary.expiredCount,
                    bar: "bg-status-danger",
                    badge: "text-status-danger",
                  },
                  {
                    label: "Critical (≤ 3 days)",
                    count: summary.criticalCount,
                    bar: "bg-accent-amber",
                    badge: "text-status-warning",
                  },
                  {
                    label: "Soon (4–7 days)",
                    count: summary.weekCount,
                    bar: "bg-accent-gold",
                    badge: "text-status-warning",
                  },
                  {
                    label: "Upcoming (8–30 days)",
                    count: summary.monthCount,
                    bar: "bg-accent-sage",
                    badge: "text-accent-olive",
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-secondary">{row.label}</span>
                      <span className={`font-semibold tabular-nums ${row.badge}`}>
                        {row.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${row.bar}`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((row.count / summary.totalAll) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ExpiryBatchEditModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onSaved={loadAlerts}
      />
    </div>
  );
}
