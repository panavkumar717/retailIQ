"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AddProductModal } from "@/components/AddProductModal";
import {
  ExpiryAlertItem,
  ExpiryBatchEditModal,
} from "@/components/ExpiryBatchEditModal";
import {
  Package,
  Boxes,
  IndianRupee,
  Clock,
  AlertTriangle,
  TrendingDown,
  Wallet,
  ShieldAlert,
  QrCode,
  Mic,
  ShoppingBag,
  Plus,
  ArrowRight,
  Sparkles,
  Bell,
  CheckCheck,
  Edit3,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface DashboardData {
  shop: { name: string; ownerName: string };
  orderStats?: {
    pending: number;
    completed: number;
    expired: number;
    cancelled: number;
    totalReservedUnits: number;
    unitsAwaitingPickup: number;
  };
  summary: {
    totalProducts: number;
    availableStock: number;
    physicalStock?: number;
    reservedStock?: number;
    todaysSales: number;
    expiringSoonCount: number;
    expiredCount: number;
    lowStockCount: number;
    totalStockValue: number;
    potentialLossFromExpiry: number;
  };
  analytics: {
    dailySales: Array<{ date: string; revenue: number; profit: number }>;
    monthlySales: Array<{ month: string; revenue: number; profit: number }>;
    dailyStockSummary: Array<{ label: string; stockIn: number; stockOut: number }>;
    weeklyStockSummary: Array<{ label: string; stockIn: number; stockOut: number }>;
    monthlyStockSummary: Array<{ label: string; stockIn: number; stockOut: number }>;
    categoryStock: Array<{ category: string; quantity: number; value: number }>;
  };
  suggestions: Array<{
    id: string;
    productName: string;
    batchNumber: string;
    daysRemaining: number;
    suggestedDiscountPercent: number;
    suggestedSellingPrice: number;
    potentialLossAvoided: number;
  }>;
  expiryAlerts: ExpiryAlertItem[];
  lowStockProducts?: Array<{
    id: string;
    name: string;
    unit: string;
    totalQuantity: number;
    lowStockThreshold: number;
    status: string;
  }>;
  recentMovements: Array<{
    id: string;
    productName: string;
    movementType: string;
    quantityChange: number;
    reason: string;
    createdAt: string;
  }>;
}

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

type NotificationTab = "all" | "expiry" | "stock" | "orders";

interface DashboardNotification {
  id: string;
  category: "expiry" | "stock" | "orders";
  severity: "danger" | "warning" | "info";
  title: string;
  description: string;
  expiryItem?: ExpiryAlertItem;
  href?: string;
}

const READ_NOTIFS_STORAGE_KEY = "retailiq_read_notifications";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [stockMode, setStockMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingExpiryItem, setEditingExpiryItem] = useState<ExpiryAlertItem | null>(
    null
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<NotificationTab>("all");
  const [readIds, setReadIds] = useState<string[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setReadIds(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [notifOpen]);

  const notifications = useMemo<DashboardNotification[]>(() => {
    if (!data) return [];
    const list: DashboardNotification[] = [];

    for (const item of data.expiryAlerts || []) {
      list.push({
        id: `expiry-${item.batchId}-${item.daysRemaining}`,
        category: "expiry",
        severity: item.daysRemaining <= 3 ? "danger" : "warning",
        title:
          item.daysRemaining < 0
            ? `${item.productName} expired (${Math.abs(item.daysRemaining)}d ago)`
            : `${item.productName} expires in ${item.daysRemaining}d`,
        description: `Batch ${item.batchNumber} · ${item.quantity} ${item.unit} · ₹${item.sellingPrice.toFixed(2)} · Risk ${formatINR(item.valueAtRisk)}`,
        expiryItem: item,
      });
    }

    for (const prod of data.lowStockProducts || []) {
      list.push({
        id: `stock-${prod.id}-${prod.totalQuantity}`,
        category: "stock",
        severity: prod.status === "out_of_stock" ? "danger" : "warning",
        title:
          prod.status === "out_of_stock"
            ? `${prod.name} is out of stock`
            : `${prod.name} is running low`,
        description: `${prod.totalQuantity} ${prod.unit} left (threshold: ${prod.lowStockThreshold})`,
        href: "/inventory",
      });
    }

    if (data.orderStats && data.orderStats.pending > 0) {
      list.push({
        id: `orders-pending-${data.orderStats.pending}`,
        category: "orders",
        severity: "info",
        title: `${data.orderStats.pending} pending customer order${
          data.orderStats.pending === 1 ? "" : "s"
        }`,
        description: `${data.orderStats.totalReservedUnits} units awaiting pickup`,
        href: "/inventory",
      });
    }

    if ((data.suggestions || []).length > 0) {
      list.push({
        id: `suggestions-${data.suggestions.length}`,
        category: "expiry",
        severity: "info",
        title: `${data.suggestions.length} clearance discount suggestion${
          data.suggestions.length === 1 ? "" : "s"
        }`,
        description: "Review recommended markdowns to avoid expiry losses",
        href: "/smart-suggestions",
      });
    }

    return list;
  }, [data]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.includes(n.id)).length,
    [notifications, readIds]
  );

  const filteredNotifications = useMemo(
    () =>
      notifTab === "all"
        ? notifications
        : notifications.filter((n) => n.category === notifTab),
    [notifications, notifTab]
  );

  const markRead = (id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-100);
      try {
        window.localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const markAllRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds(allIds);
    try {
      window.localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(allIds));
    } catch {
      // Ignore storage errors
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-bg-secondary rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="retail-card h-24 animate-pulse bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="retail-card p-6 text-sm text-status-danger">
        Could not load dashboard data. Please refresh the page.
      </div>
    );
  }

  const { summary, analytics, expiryAlerts, recentMovements, suggestions } = data;
  const stockSummaryData =
    stockMode === "daily"
      ? analytics.dailyStockSummary || []
      : stockMode === "weekly"
      ? analytics.weeklyStockSummary || []
      : analytics.monthlyStockSummary || [];

  const totalStockIn = stockSummaryData.reduce((s, d) => s + d.stockIn, 0);
  const totalStockOut = stockSummaryData.reduce((s, d) => s + d.stockOut, 0);

  const kpiCards = [
    {
      label: "Total Products",
      value: summary.totalProducts.toString(),
      icon: Package,
      tone: "default",
    },
    {
      label: "Available Stock",
      value: `${summary.availableStock} units${summary.reservedStock ? ` (${summary.reservedStock} res.)` : ""}`,
      icon: Boxes,
      tone: "default",
    },
    {
      label: "Today's Sales",
      value: formatINR(summary.todaysSales),
      icon: IndianRupee,
      tone: "success",
    },
    {
      label: "Total Stock Value",
      value: formatINR(summary.totalStockValue),
      icon: Wallet,
      tone: "default",
    },
    {
      label: "Nearing Expiry",
      value: `${summary.expiringSoonCount} batches`,
      icon: Clock,
      tone: summary.expiringSoonCount > 0 ? "warning" : "default",
    },
    {
      label: "Expired Products",
      value: `${summary.expiredCount} batches`,
      icon: AlertTriangle,
      tone: summary.expiredCount > 0 ? "danger" : "default",
    },
    {
      label: "Low Stock Items",
      value: `${summary.lowStockCount} items`,
      icon: TrendingDown,
      tone: summary.lowStockCount > 0 ? "warning" : "default",
    },
    {
      label: "Potential Expiry Loss",
      value: formatINR(summary.potentialLossFromExpiry),
      icon: ShieldAlert,
      tone: summary.potentialLossFromExpiry > 0 ? "danger" : "default",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary tracking-tight">
            {data.shop.name}
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Welcome back, {data.shop.ownerName}. Here is today&apos;s store overview.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Notifications Bell Button + Panel */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Open notifications"
              aria-expanded={notifOpen}
              className="retail-btn-secondary relative"
            >
              <Bell className="w-4 h-4 text-accent-olive" />
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-status-danger text-white text-[11px] font-semibold">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-4 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px] z-40 bg-white border border-border-warm rounded-xl shadow-xl overflow-hidden">
                <div className="p-3.5 border-b border-border-warm flex items-center justify-between gap-2 bg-bg-secondary/50">
                  <div>
                    <h3 className="text-sm font-semibold text-ink-primary">
                      Store Notifications
                    </h3>
                    <p className="text-[11px] text-ink-secondary">
                      {unreadCount} unread · {notifications.length} active alert
                      {notifications.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-olive hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className="p-1 rounded-md text-ink-secondary hover:bg-bg-secondary"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="px-3 py-2 border-b border-border-warm flex gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "expiry", label: "Expiry" },
                      { id: "stock", label: "Low Stock" },
                      { id: "orders", label: "Orders" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNotifTab(tab.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                        notifTab === tab.id
                          ? "bg-accent-olive text-white"
                          : "bg-bg-secondary text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Notification List */}
                <div className="max-h-96 overflow-y-auto divide-y divide-border-warm">
                  {filteredNotifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-ink-secondary">
                      No notifications in this category.
                    </div>
                  ) : (
                    filteredNotifications.map((n) => {
                      const isUnread = !readIds.includes(n.id);
                      const badgeStyle =
                        n.severity === "danger"
                          ? "bg-status-danger-bg text-status-danger"
                          : n.severity === "warning"
                          ? "bg-status-warning-bg text-status-warning"
                          : "bg-accent-sage-soft text-accent-olive";

                      if (n.expiryItem) {
                        const expiryItem = n.expiryItem;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markRead(n.id);
                              setNotifOpen(false);
                              setEditingExpiryItem(expiryItem);
                            }}
                            className={`w-full text-left p-3.5 hover:bg-bg-main transition-colors flex items-start justify-between gap-3 ${
                              isUnread ? "bg-accent-sage-soft/20" : "bg-white"
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5">
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-status-danger shrink-0" />
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${badgeStyle}`}
                                >
                                  Expiry
                                </span>
                                <p className="text-xs font-semibold text-ink-primary truncate">
                                  {n.title}
                                </p>
                              </div>
                              <p className="text-[11px] text-ink-secondary">
                                {n.description}
                              </p>
                            </div>
                            <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-accent-olive mt-0.5">
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </span>
                          </button>
                        );
                      }

                      return (
                        <Link
                          key={n.id}
                          href={n.href || "/dashboard"}
                          onClick={() => {
                            markRead(n.id);
                            setNotifOpen(false);
                          }}
                          className={`block p-3.5 hover:bg-bg-main transition-colors ${
                            isUnread ? "bg-accent-sage-soft/20" : "bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-accent-olive shrink-0" />
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${badgeStyle}`}
                            >
                              {n.category === "stock" ? "Stock" : "Orders"}
                            </span>
                            <p className="text-xs font-semibold text-ink-primary truncate">
                              {n.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-ink-secondary mt-1">
                            {n.description}
                          </p>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <Link href="/qr-scanner" className="retail-btn-secondary">
            <QrCode className="w-4 h-4 text-accent-olive" />
            <span>Scan QR</span>
          </Link>
          <Link href="/voice-entry" className="retail-btn-secondary">
            <Mic className="w-4 h-4 text-accent-olive" />
            <span>Voice Entry</span>
          </Link>
          <Link href="/bills-sales" className="retail-btn-secondary">
            <ShoppingBag className="w-4 h-4 text-accent-olive" />
            <span>Record Counter Sale</span>
          </Link>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="retail-btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          const iconColor =
            kpi.tone === "danger"
              ? "text-status-danger bg-status-danger-bg border border-status-danger/15"
              : kpi.tone === "warning"
              ? "text-status-warning bg-status-warning-bg border border-status-warning/20"
              : kpi.tone === "success"
              ? "text-status-success bg-status-success-bg border border-status-success/15"
              : "text-accent-olive bg-accent-sage-soft border border-accent-sage/20";

          const topAccent =
            kpi.tone === "danger"
              ? "border-t-2 border-t-status-danger/70"
              : kpi.tone === "warning"
              ? "border-t-2 border-t-accent-amber/70"
              : kpi.tone === "success"
              ? "border-t-2 border-t-status-success/70"
              : "";

          return (
            <div key={kpi.label} className={`retail-card-interactive p-4 ${topAccent}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-secondary">
                  {kpi.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconColor}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-lg sm:text-xl font-bold text-ink-primary tabular-nums mt-2.5 tracking-tight">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Customer Order Reservations */}
      {data.orderStats && (
        <div className="retail-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">Customer Order Reservations</h2>
            <p className="text-xs text-ink-secondary">
              {data.orderStats.pending} pending · {data.orderStats.totalReservedUnits} units awaiting
              pickup · {data.orderStats.completed} completed · {data.orderStats.expired} expired ·{" "}
              {data.orderStats.cancelled} cancelled
            </p>
          </div>
          <Link href="/inventory" className="retail-btn-secondary shrink-0">
            <QrCode className="w-4 h-4 text-accent-olive" />
            <span>Manage orders</span>
          </Link>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Daily / Weekly / Monthly Stock Summary */}
        <div className="retail-card p-5 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">
                Stock Summary ({stockMode === "daily" ? "Daily" : stockMode === "weekly" ? "Weekly" : "Monthly"})
              </h2>
              <p className="text-xs text-ink-secondary">
                Stock received (+{totalStockIn} units) vs stock sold (-{totalStockOut} units)
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-border-warm bg-bg-secondary p-0.5 self-start">
              {(["daily", "weekly", "monthly"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStockMode(mode)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                    stockMode === mode
                      ? "bg-white text-ink-primary shadow-sm"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            {stockSummaryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-ink-secondary">
                No stock movements recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockSummaryData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD2" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#525B56" }}
                    axisLine={{ stroke: "#E2DDD2" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#525B56" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(30, 86, 71, 0.05)" }}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#C9C2B2",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#181D1A",
                      boxShadow: "0 4px 12px rgba(22, 36, 32, 0.08)",
                    }}
                  />
                  <Bar
                    dataKey="stockIn"
                    name="Stock Added (units)"
                    fill="#1E5647"
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="stockOut"
                    name="Stock Sold / Out (units)"
                    fill="#C86D2D"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Stock Overview by Category */}
        <div className="retail-card p-5">
          <h2 className="text-base font-semibold text-ink-primary">
            Stock Overview
          </h2>
          <p className="text-xs text-ink-secondary mb-4">
            Available stock by product category
          </p>
          <div className="space-y-3.5">
            {analytics.categoryStock.length === 0 ? (
              <p className="text-xs text-ink-secondary">No active stock found.</p>
            ) : (
              analytics.categoryStock.map((cat) => {
                const maxQty = Math.max(
                  ...analytics.categoryStock.map((c) => c.quantity),
                  1
                );
                const pct = Math.round((cat.quantity / maxQty) * 100);
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-ink-primary">
                        {cat.category}
                      </span>
                      <span className="text-ink-secondary">
                        {cat.quantity} units · {formatINR(cat.value)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent-olive"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Expiry Alerts, Smart Suggestions, Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Expiry Alerts */}
        <div className="retail-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink-primary">
              Expiry Alerts
            </h2>
            <Link
              href="/expiry-alerts"
              className="text-xs font-medium text-accent-olive hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2.5 flex-1">
            {expiryAlerts.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                No products expiring within 30 days.
              </p>
            ) : (
              expiryAlerts.slice(0, 5).map((item) => (
                <button
                  key={item.batchId}
                  type="button"
                  onClick={() => setEditingExpiryItem(item)}
                  className="w-full text-left p-3 rounded-lg bg-bg-main border border-border-warm hover:border-accent-olive/50 hover:bg-accent-sage-soft/25 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-primary truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Batch {item.batchNumber} · {item.quantity} {item.unit} · ₹
                      {item.sellingPrice.toFixed(2)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${
                      item.daysRemaining < 0
                        ? "bg-status-danger-bg text-status-danger"
                        : item.daysRemaining <= 3
                        ? "bg-status-warning-bg text-status-warning"
                        : "bg-bg-secondary text-ink-secondary"
                    }`}
                  >
                    {item.daysRemaining < 0
                      ? "Expired"
                      : `${item.daysRemaining}d left`}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Smart Suggestions */}
        <div className="retail-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-accent-olive" />
              <h2 className="text-base font-semibold text-ink-primary">
                Smart Suggestions
              </h2>
            </div>
            <Link
              href="/smart-suggestions"
              className="text-xs font-medium text-accent-olive hover:underline inline-flex items-center gap-1"
            >
              Review <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2.5 flex-1">
            {suggestions.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                All stock is moving well. No urgent discount suggestions.
              </p>
            ) : (
              suggestions.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-bg-main border border-border-warm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-ink-primary truncate">
                      {s.productName}
                    </p>
                    <span className="shrink-0 text-xs font-semibold text-accent-olive bg-accent-sage-soft px-2 py-0.5 rounded-full">
                      {s.suggestedDiscountPercent}% off
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary mt-1">
                    Batch {s.batchNumber} · {s.daysRemaining}d left · Avoid{" "}
                    {formatINR(s.potentialLossAvoided)} loss
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="retail-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink-primary">
              Recent Activity
            </h2>
            <Link
              href="/bills-sales"
              className="text-xs font-medium text-accent-olive hover:underline inline-flex items-center gap-1"
            >
              Sales log <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2.5 flex-1">
            {recentMovements.length === 0 ? (
              <p className="text-xs text-ink-secondary">No recent stock movements.</p>
            ) : (
              recentMovements.slice(0, 5).map((mov) => (
                <div
                  key={mov.id}
                  className="p-3 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-primary truncate">
                      {mov.productName}
                    </p>
                    <p className="text-xs text-ink-secondary truncate">
                      {mov.reason}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold ${
                      mov.quantityChange > 0
                        ? "text-status-success"
                        : "text-status-danger"
                    }`}
                  >
                    {mov.quantityChange > 0
                      ? `+${mov.quantityChange}`
                      : mov.quantityChange}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <AddProductModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSaved={loadDashboard}
      />

      <ExpiryBatchEditModal
        item={editingExpiryItem}
        onClose={() => setEditingExpiryItem(null)}
        onSaved={loadDashboard}
      />
    </div>
  );
}
