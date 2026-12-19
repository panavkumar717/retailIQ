"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Package,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ShieldAlert,
  Download,
  BarChart3,
  Calendar,
  ArrowUpRight,
  Flame,
  Award,
  Layers,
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
import { Sale } from "@/types/retail";

interface ReportsData {
  shop: { name: string };
  summary: {
    totalProducts: number;
    availableStock: number;
    todaysSales: number;
    expiringSoonCount: number;
    expiredCount: number;
    lowStockCount: number;
    totalStockValue: number;
    potentialLossFromExpiry: number;
  };
  analytics: {
    totalRevenue: number;
    costOfGoodsSold: number;
    grossProfit: number;
    totalDiscounts: number;
    expiredStockValue: number;
    potentialExpiryLoss: number;
    fastMoving: Array<{
      productId: string;
      name: string;
      unitsSold: number;
      revenue: number;
      profit: number;
    }>;
    slowMoving: Array<{
      productId: string;
      name: string;
      unitsSold: number;
      revenue: number;
      profit: number;
    }>;
    dailySales: Array<{ date: string; revenue: number; profit: number; loss: number }>;
    monthlySales: Array<{ month: string; revenue: number; profit: number; loss: number }>;
    categorySales: Array<{
      category: string;
      revenue: number;
      profit: number;
      loss: number;
      units: number;
    }>;
  };
  expiryAlerts: Array<{
    batchId: string;
    productName: string;
    batchNumber: string;
    quantity: number;
    unit: string;
    expiryDate: string;
    daysRemaining: number;
    valueAtRisk: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    totalQuantity: number;
    unit: string;
    lowStockThreshold: number;
  }>;
  sales: Sale[];
}

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

function GraphTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload: { revenue: number; profit: number; loss: number } }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border-warm bg-white px-3.5 py-2.5 text-xs shadow-elevated space-y-1">
      <p className="font-semibold text-ink-primary">{label}</p>
      <p className="text-ink-secondary tabular-nums">
        Revenue: <span className="font-semibold text-ink-primary">{fmt(point.revenue)}</span>
      </p>
      <p className="text-status-success tabular-nums">
        Profit: <span className="font-semibold">{fmt(point.profit)}</span>
      </p>
      <p className="text-status-danger tabular-nums">
        Loss: <span className="font-semibold">{fmt(point.loss || 0)}</span>
      </p>
    </div>
  );
}

type ReportTab = "overview" | "velocity" | "risk";

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [reportTab, setReportTab] = useState<ReportTab>("overview");
  const [salesView, setSalesView] = useState<"daily" | "monthly">("daily");
  const [periodMode, setPeriodMode] = useState<"all" | "month" | "day">("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<string>("");

  useEffect(() => {
    fetch("/api/dashboard")
      .then((res) => res.json())
      .then((json: ReportsData) => {
        setData(json);
        const months = Array.from(
          new Set((json.sales || []).map((s) => s.saleDate.slice(0, 7)))
        ).sort();
        const days = Array.from(
          new Set((json.sales || []).map((s) => s.saleDate.slice(0, 10)))
        ).sort();
        if (months.length > 0) setSelectedMonth(months[months.length - 1]);
        if (days.length > 0) setSelectedDay(days[days.length - 1]);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const availableMonths = useMemo(() => {
    if (!data?.sales) return [];
    return Array.from(new Set(data.sales.map((s) => s.saleDate.slice(0, 7))))
      .sort()
      .reverse();
  }, [data]);

  const availableDays = useMemo(() => {
    if (!data?.sales) return [];
    return Array.from(new Set(data.sales.map((s) => s.saleDate.slice(0, 10))))
      .sort()
      .reverse();
  }, [data]);

  const periodAnalytics = useMemo(() => {
    if (!data?.sales) {
      return {
        fastSellingTop3: [],
        maxProfitProducts: [],
        fastSellingProfit: 0,
        maxProfitSum: 0,
        combinedUniqueProfit: 0,
      };
    }

    const filteredSales = data.sales.filter((sale) => {
      if (periodMode === "month" && selectedMonth) {
        return sale.saleDate.slice(0, 7) === selectedMonth;
      }
      if (periodMode === "day" && selectedDay) {
        return sale.saleDate.slice(0, 10) === selectedDay;
      }
      return true;
    });

    const map = new Map<
      string,
      { productId: string; name: string; unitsSold: number; revenue: number; profit: number }
    >();

    for (const sale of filteredSales) {
      for (const item of sale.items) {
        const profit = item.lineTotal - item.purchasePrice * item.quantity;
        const entry = map.get(item.productId) || {
          productId: item.productId,
          name: item.productName,
          unitsSold: 0,
          revenue: 0,
          profit: 0,
        };
        entry.unitsSold += item.quantity;
        entry.revenue = Number((entry.revenue + item.lineTotal).toFixed(2));
        entry.profit = Number((entry.profit + profit).toFixed(2));
        map.set(item.productId, entry);
      }
    }

    const all = Array.from(map.values());
    const fastSellingTop3 = [...all]
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 3);
    const maxProfitProducts = [...all]
      .filter((p) => p.profit > 0)
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 3);

    const fastSellingProfit = Number(
      fastSellingTop3.reduce((s, p) => s + p.profit, 0).toFixed(2)
    );
    const maxProfitSum = Number(
      maxProfitProducts.reduce((s, p) => s + p.profit, 0).toFixed(2)
    );

    const uniqueMap = new Map<string, number>();
    for (const p of [...fastSellingTop3, ...maxProfitProducts]) {
      uniqueMap.set(p.productId, p.profit);
    }
    const combinedUniqueProfit = Number(
      Array.from(uniqueMap.values())
        .reduce((s, v) => s + v, 0)
        .toFixed(2)
    );

    return {
      fastSellingTop3,
      maxProfitProducts,
      fastSellingProfit,
      maxProfitSum,
      combinedUniqueProfit,
    };
  }, [data, periodMode, selectedMonth, selectedDay]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-56 bg-bg-secondary rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="retail-card h-24 animate-pulse bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="retail-card h-72 animate-pulse bg-white" />
          <div className="retail-card h-72 animate-pulse bg-white" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="retail-card p-6 text-sm text-status-danger">
        Unable to load reports and analytics. Please refresh the page.
      </div>
    );
  }

  const { summary, analytics, expiryAlerts, lowStockProducts } = data;
  const expiredBatches = expiryAlerts.filter((a) => a.daysRemaining < 0);
  const nearExpiryProductsCount = new Set(
    expiryAlerts
      .filter((a) => a.daysRemaining >= 0 && a.daysRemaining <= 15)
      .map((a) => a.productName)
  ).size;
  const profitMargin =
    analytics.totalRevenue > 0
      ? Number(((analytics.grossProfit / analytics.totalRevenue) * 100).toFixed(1))
      : 0;
  const netProfitAfterExpiredLoss = Number(
    (analytics.grossProfit - analytics.expiredStockValue).toFixed(2)
  );

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Shop Name", data.shop.name],
      ["Total Products", String(summary.totalProducts)],
      ["Available Stock (Units)", String(summary.availableStock)],
      ["Total Stock Value (INR)", String(summary.totalStockValue)],
      ["Total Revenue (INR)", String(analytics.totalRevenue)],
      ["Cost of Goods Sold (INR)", String(analytics.costOfGoodsSold)],
      ["Gross Profit (INR)", String(analytics.grossProfit)],
      ["Gross Profit Margin (%)", `${profitMargin}%`],
      ["Total Discounts Given (INR)", String(analytics.totalDiscounts)],
      ["Expired Batches Count", String(summary.expiredCount)],
      ["Expired Stock Loss (INR)", String(analytics.expiredStockValue)],
      ["Net Profit After Expired Loss (INR)", String(netProfitAfterExpiredLoss)],
      ["Potential Expiry Loss (INR)", String(analytics.potentialExpiryLoss)],
      ["Low Stock Products", String(summary.lowStockCount)],
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `RetailIQ-Report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    {
      label: "Gross Profit",
      value: fmt(analytics.grossProfit),
      sub: `Revenue ${fmt(analytics.totalRevenue)} · ${profitMargin}% margin`,
      icon: TrendingUp,
      tone: analytics.grossProfit >= 0 ? "success" : "danger",
    },
    {
      label: "Stock Valuation",
      value: fmt(summary.totalStockValue),
      sub: `${summary.totalProducts} products · ${summary.availableStock} units`,
      icon: Package,
      tone: "default",
    },
    {
      label: "Expired Stock Loss",
      value: fmt(analytics.expiredStockValue),
      sub: `${summary.expiredCount} expired batch${summary.expiredCount === 1 ? "" : "es"}`,
      icon: AlertTriangle,
      tone: summary.expiredCount > 0 ? "danger" : "default",
    },
    {
      label: "Near Expiry Risk",
      value: `${nearExpiryProductsCount} items`,
      sub: `${summary.expiringSoonCount} batches · ${fmt(analytics.potentialExpiryLoss)} at risk`,
      icon: ShieldAlert,
      tone: nearExpiryProductsCount > 0 ? "warning" : "default",
    },
  ];

  const chartData =
    salesView === "daily" ? analytics.dailySales : analytics.monthlySales;

  const periodLabel =
    periodMode === "month"
      ? selectedMonth
      : periodMode === "day"
      ? selectedDay
      : "All Time";

  const maxFastUnits = Math.max(
    1,
    ...periodAnalytics.fastSellingTop3.map((i) => i.unitsSold)
  );
  const maxProfitVal = Math.max(
    1,
    ...periodAnalytics.maxProfitProducts.map((i) => i.profit)
  );

  return (
    <div className="space-y-5">
      {/* Header + Segmented View Switcher + CSV Export */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2 tracking-tight">
            <BarChart3 className="w-5 h-5 text-accent-olive" />
            <span>Reports &amp; Analytics</span>
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Financial performance, product velocity, and inventory risk at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-bg-secondary border border-border-warm">
            {(
              [
                { id: "overview", label: "Overview", icon: BarChart3 },
                { id: "velocity", label: "Product Velocity", icon: Flame },
                { id: "risk", label: "Risk & Losses", icon: ShieldAlert },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setReportTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  reportTab === id
                    ? "bg-white text-ink-primary shadow-card"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-accent-olive" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="retail-btn-secondary py-2 px-3.5 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const badgeClass =
            kpi.tone === "danger"
              ? "text-status-danger bg-status-danger-bg"
              : kpi.tone === "warning"
              ? "text-status-warning bg-status-warning-bg"
              : kpi.tone === "success"
              ? "text-status-success bg-status-success-bg"
              : "text-accent-olive bg-accent-sage-soft";

          return (
            <div key={kpi.label} className="retail-card px-4 py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink-secondary uppercase tracking-wide">
                  {kpi.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${badgeClass}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-lg sm:text-xl font-semibold text-ink-primary tabular-nums leading-tight">
                {kpi.value}
              </p>
              <p className="text-[11px] text-ink-secondary truncate">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & CHARTS */}
      {reportTab === "overview" && (
        <div className="space-y-5 animate-fade-in-up">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Revenue, Profit & Loss Trend */}
            <div className="retail-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink-primary">
                    Revenue, Profit &amp; Loss Trend
                  </h2>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-ink-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-accent-olive" />
                      Revenue
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-accent-amber" />
                      Profit
                    </span>
                  </div>
                </div>

                <div className="inline-flex rounded-lg border border-border-warm bg-bg-secondary p-0.5">
                  <button
                    type="button"
                    onClick={() => setSalesView("daily")}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      salesView === "daily"
                        ? "bg-white text-ink-primary shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setSalesView("monthly")}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      salesView === "monthly"
                        ? "bg-white text-ink-primary shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    Monthly
                  </button>
                </div>
              </div>

              <div className="h-64">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-ink-secondary">
                    No sales recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey={salesView === "daily" ? "date" : "month"}
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<GraphTooltip />}
                        cursor={{ fill: "rgba(5, 150, 105, 0.05)" }}
                      />
                      <Bar
                        dataKey="revenue"
                        name="Revenue (₹)"
                        fill="#94A3B8"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="profit"
                        name="Profit (₹)"
                        fill="#059669"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Category-wise Sales & Profit */}
            <div className="retail-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">
                  Category-wise Sales &amp; Profit
                </h2>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-accent-olive" />
                    Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-accent-sage" />
                    Profit
                  </span>
                </div>
              </div>

              <div className="h-64">
                {analytics.categorySales.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-ink-secondary">
                    No category sales data yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.categorySales}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="category"
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<GraphTooltip />}
                        cursor={{ fill: "rgba(5, 150, 105, 0.05)" }}
                      />
                      <Bar
                        dataKey="revenue"
                        name="Revenue (₹)"
                        fill="#94A3B8"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="profit"
                        name="Profit (₹)"
                        fill="#059669"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Financial Summary Strip */}
          <div className="retail-card p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-ink-secondary">Total Revenue</p>
              <p className="text-base font-semibold text-ink-primary tabular-nums mt-0.5">
                {fmt(analytics.totalRevenue)}
              </p>
            </div>
            <div>
              <p className="text-ink-secondary">Cost of Goods Sold</p>
              <p className="text-base font-semibold text-ink-primary tabular-nums mt-0.5">
                {fmt(analytics.costOfGoodsSold)}
              </p>
            </div>
            <div>
              <p className="text-ink-secondary">Discounts Given</p>
              <p className="text-base font-semibold text-accent-amber tabular-nums mt-0.5">
                {fmt(analytics.totalDiscounts)}
              </p>
            </div>
            <div>
              <p className="text-ink-secondary">Net Profit (After Expiry Loss)</p>
              <p
                className={`text-base font-semibold tabular-nums mt-0.5 ${
                  netProfitAfterExpiredLoss >= 0
                    ? "text-status-success"
                    : "text-status-danger"
                }`}
              >
                {fmt(netProfitAfterExpiredLoss)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCT VELOCITY */}
      {reportTab === "velocity" && (
        <div className="space-y-5 animate-fade-in-up">
          {/* Period Filter Bar */}
          <div className="retail-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border-warm pb-3">
              <div>
                <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-accent-olive" />
                  <span>Top Performers ({periodLabel})</span>
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Fastest-moving and highest-profit products for the selected period.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-border-warm bg-bg-secondary p-0.5">
                  {(
                    [
                      { id: "all", label: "All Time" },
                      { id: "month", label: "By Month" },
                      { id: "day", label: "By Day" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPeriodMode(m.id)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        periodMode === m.id
                          ? "bg-white text-ink-primary shadow-sm"
                          : "text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {periodMode === "month" && (
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="retail-input w-36 py-1.5 text-xs"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}

                {periodMode === "day" && (
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="retail-input w-36 py-1.5 text-xs"
                  >
                    {availableDays.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Fast Selling (Top 3) */}
              <div className="p-4 rounded-xl bg-bg-main border border-border-warm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-ink-primary flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-accent-amber" />
                    <span>Fast-Selling (Top 3)</span>
                  </h3>
                  <span className="text-xs font-semibold text-status-success tabular-nums">
                    {fmt(periodAnalytics.fastSellingProfit)} profit
                  </span>
                </div>
                {periodAnalytics.fastSellingTop3.length === 0 ? (
                  <p className="text-xs text-ink-secondary py-4 text-center">
                    No sales in this period.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {periodAnalytics.fastSellingTop3.map((item, idx) => (
                      <div
                        key={item.productId}
                        className="p-3 rounded-lg bg-white border border-border-warm space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-accent-amber-soft text-accent-amber font-bold text-[11px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-ink-primary truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="shrink-0 font-semibold text-status-success tabular-nums">
                            {fmt(item.profit)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
                          <div
                            className="h-full rounded-full bg-accent-amber transition-all duration-500"
                            style={{
                              width: `${Math.round(
                                (item.unitsSold / maxFastUnits) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-ink-secondary tabular-nums">
                          {item.unitsSold} units sold · Revenue {fmt(item.revenue)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Maximum Profit Products */}
              <div className="p-4 rounded-xl bg-bg-main border border-border-warm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-ink-primary flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-accent-olive" />
                    <span>Maximum Profit Products</span>
                  </h3>
                  <span className="text-xs font-semibold text-accent-olive tabular-nums">
                    {fmt(periodAnalytics.maxProfitSum)} profit
                  </span>
                </div>
                {periodAnalytics.maxProfitProducts.length === 0 ? (
                  <p className="text-xs text-ink-secondary py-4 text-center">
                    No profitable sales in this period.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {periodAnalytics.maxProfitProducts.map((item, idx) => (
                      <div
                        key={item.productId}
                        className="p-3 rounded-lg bg-white border border-border-warm space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-accent-sage-soft text-accent-olive font-bold text-[11px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-ink-primary truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="shrink-0 font-semibold text-accent-olive tabular-nums">
                            {fmt(item.profit)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
                          <div
                            className="h-full rounded-full bg-accent-olive transition-all duration-500"
                            style={{
                              width: `${Math.round(
                                (item.profit / maxProfitVal) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-ink-secondary tabular-nums">
                          {item.unitsSold} units sold · Revenue {fmt(item.revenue)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Slow Moving Products */}
          <div className="retail-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                <Layers className="w-4 h-4 text-ink-secondary" />
                <span>Slow-Moving Products</span>
              </h2>
              <span className="text-xs text-ink-secondary tabular-nums">
                {analytics.slowMoving.length} items
              </span>
            </div>
            {analytics.slowMoving.length === 0 ? (
              <p className="text-xs text-ink-secondary">No products available.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {analytics.slowMoving.map((item) => (
                  <div
                    key={item.productId}
                    className="p-3 rounded-xl bg-bg-main/60 border border-border-warm hover:bg-white transition-colors flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-ink-primary truncate pr-2">
                      {item.name}
                    </span>
                    <span className="text-ink-secondary font-medium shrink-0 tabular-nums">
                      {item.unitsSold} sold · {fmt(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RISK & LOSSES */}
      {reportTab === "risk" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-fade-in-up">
          <div className="retail-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-border-warm pb-3">
              <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-status-danger" />
                <span>Expired Products &amp; Loss</span>
              </h2>
              <Link
                href="/expiry-alerts"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-olive hover:underline"
              >
                <span>Manage Expiry</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {expiredBatches.length === 0 ? (
              <p className="text-xs text-ink-secondary py-6 text-center bg-bg-main rounded-xl border border-dashed border-border-warm">
                No expired batches in inventory.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {expiredBatches.map((item) => (
                  <div
                    key={item.batchId}
                    className="p-3.5 rounded-xl bg-status-danger-bg/50 border border-status-danger/20 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary truncate">
                        {item.productName}
                      </p>
                      <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                        Batch {item.batchNumber} · {item.quantity} {item.unit} · Expired{" "}
                        {item.expiryDate}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-status-danger/25 text-xs font-semibold text-status-danger shrink-0 tabular-nums">
                      -{fmt(item.valueAtRisk)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="retail-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-border-warm pb-3">
              <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-status-warning" />
                <span>Low Stock Products</span>
              </h2>
              <Link
                href="/inventory"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-olive hover:underline"
              >
                <span>Restock</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-ink-secondary py-6 text-center bg-bg-main rounded-xl border border-dashed border-border-warm">
                All active products are above their low-stock threshold.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {lowStockProducts.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-bg-main border border-border-warm flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                        Alert threshold: {item.lowStockThreshold} {item.unit}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-status-warning-bg text-status-warning text-xs font-semibold shrink-0 tabular-nums">
                      {item.totalQuantity} {item.unit} left
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
