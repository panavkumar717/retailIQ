"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Package,
  Boxes,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ShieldAlert,
  Percent,
  Download,
  BarChart3,
  Wallet,
  Calendar,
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
import { Sale, WriteOffRecord } from "@/types/retail";

interface ReportsData {
  shop: { name: string };
  summary: {
    totalProducts: number;
    physicalStock?: number;
    reservedStock?: number;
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
    netProfit?: number;
    belowCostLoss?: number;
    writeOffLoss?: number;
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
    dailySales: Array<{ date: string; revenue: number; profit: number; loss: number; expiryLoss?: number; belowCostLoss?: number }>;
    monthlySales: Array<{ month: string; revenue: number; profit: number; loss: number; expiryLoss?: number; belowCostLoss?: number }>;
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
  writeOffs?: WriteOffRecord[];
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
    <div className="rounded-lg border border-border-warm bg-white px-3.5 py-2.5 text-xs shadow-sm space-y-1">
      <p className="font-semibold text-ink-primary">{label}</p>
      <p className="text-ink-secondary">
        Revenue: <span className="font-semibold text-ink-primary">{fmt(point.revenue)}</span>
      </p>
      <p className="text-status-success">
        Profit: <span className="font-semibold">{fmt(point.profit)}</span>
      </p>
      <p className="text-status-danger">
        Loss: <span className="font-semibold">{fmt(point.loss || 0)}</span>
      </p>
    </div>
  );
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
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
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
        discounts: 0,
        belowCostLoss: 0,
        expiryLoss: 0,
        netProfit: 0,
      };
    }

    const matchesPeriod = (isoOrDate: string) => {
      if (periodMode === "month" && selectedMonth) {
        return isoOrDate.slice(0, 7) === selectedMonth;
      }
      if (periodMode === "day" && selectedDay) {
        return isoOrDate.slice(0, 10) === selectedDay;
      }
      return true;
    };

    const filteredSales = data.sales.filter((sale) => matchesPeriod(sale.saleDate));

    const map = new Map<
      string,
      { productId: string; name: string; unitsSold: number; revenue: number; profit: number }
    >();

    let revenue = 0;
    let cogs = 0;
    let discounts = 0;
    let belowCostLoss = 0;

    for (const sale of filteredSales) {
      revenue += sale.totalAmount;
      discounts += sale.totalDiscount;
      for (const item of sale.items) {
        const itemCost = item.purchasePrice * item.quantity;
        const profit = item.lineTotal - itemCost;
        cogs += itemCost;
        if (profit < 0) belowCostLoss += Math.abs(profit);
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

    let expiryLoss = 0;
    if (periodMode === "all") {
      expiryLoss = data.analytics.expiredStockValue;
    } else {
      for (const a of data.expiryAlerts || []) {
        if (a.daysRemaining < 0 && a.expiryDate && matchesPeriod(a.expiryDate)) {
          expiryLoss += a.valueAtRisk;
        }
      }
      for (const wo of data.writeOffs || []) {
        const dateKey = wo.expiryDate || wo.writtenOffAt;
        if (matchesPeriod(dateKey)) {
          expiryLoss += wo.totalLoss;
        }
      }
    }

    const grossProfit = Number((revenue - cogs).toFixed(2));
    const roundedExpiryLoss = Number(expiryLoss.toFixed(2));
    const netProfit = Number((grossProfit - roundedExpiryLoss).toFixed(2));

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
      revenue: Number(revenue.toFixed(2)),
      cogs: Number(cogs.toFixed(2)),
      grossProfit,
      discounts: Number(discounts.toFixed(2)),
      belowCostLoss: Number(belowCostLoss.toFixed(2)),
      expiryLoss: roundedExpiryLoss,
      netProfit,
    };
  }, [data, periodMode, selectedMonth, selectedDay]);

  if (loading) {
    return (
      <div className="space-y-5">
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
  const activeRevenue = periodMode === "all" ? analytics.totalRevenue : periodAnalytics.revenue;
  const activeCogs = periodMode === "all" ? analytics.costOfGoodsSold : periodAnalytics.cogs;
  const activeGrossProfit = periodMode === "all" ? analytics.grossProfit : periodAnalytics.grossProfit;
  const activeDiscounts = periodMode === "all" ? analytics.totalDiscounts : periodAnalytics.discounts;
  const activeBelowCostLoss = periodMode === "all" ? (analytics.belowCostLoss ?? 0) : periodAnalytics.belowCostLoss;
  const activeExpiredLoss = periodMode === "all" ? analytics.expiredStockValue : periodAnalytics.expiryLoss;
  const profitMargin =
    activeRevenue > 0
      ? Number(((activeGrossProfit / activeRevenue) * 100).toFixed(1))
      : 0;
  const netProfitAfterExpiredLoss = Number(
    (activeGrossProfit - activeExpiredLoss).toFixed(2)
  );

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Shop Name", data.shop.name],
      ["Period", periodMode === "month" ? selectedMonth : periodMode === "day" ? selectedDay : "All Time"],
      ["Total Products", String(summary.totalProducts)],
      ["Available Stock (Units)", String(summary.availableStock)],
      ["Reserved Stock (Units)", String(summary.reservedStock ?? 0)],
      ["Total Stock Value (INR)", String(summary.totalStockValue)],
      ["Total Revenue (INR)", String(activeRevenue)],
      ["Cost of Goods Sold (INR)", String(activeCogs)],
      ["Gross Profit (INR)", String(activeGrossProfit)],
      ["Gross Profit Margin (%)", `${profitMargin}%`],
      ["Total Discounts Given (INR)", String(activeDiscounts)],
      ["Below-Cost Selling Loss (INR)", String(activeBelowCostLoss)],
      ["Expired Batches Count", String(summary.expiredCount)],
      ["Expired & Write-Off Loss (INR)", String(activeExpiredLoss)],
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
      label: "Total Products",
      value: String(summary.totalProducts),
      sub: `${summary.availableStock} units available`,
      icon: Package,
      tone: "default",
    },
    {
      label: "Total Profit",
      value: fmt(activeGrossProfit),
      sub: `Revenue ${fmt(activeRevenue)} · ${profitMargin}% margin`,
      icon: TrendingUp,
      tone: activeGrossProfit >= 0 ? "success" : "danger",
    },
    {
      label: "Expired & Write-Off Loss",
      value: fmt(activeExpiredLoss),
      sub: `Net P&L ${fmt(netProfitAfterExpiredLoss)}${activeBelowCostLoss > 0 ? ` · Below-cost ${fmt(activeBelowCostLoss)}` : ""}`,
      icon: AlertTriangle,
      tone: activeExpiredLoss > 0 ? "danger" : "default",
    },
    {
      label: "Products Near Expiry",
      value: String(nearExpiryProductsCount),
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-accent-olive" />
            <span>Reports & Analytics</span>
          </h1>
          <p className="text-sm text-ink-secondary">
            Complete overview of store products, profit, expiry losses, and top-performing items.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="retail-btn-secondary self-start"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV Report</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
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
            <div key={kpi.label} className="retail-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-secondary">
                  {kpi.label}
                </span>
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${badgeClass}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-lg sm:text-xl font-semibold text-ink-primary mt-2">
                {kpi.value}
              </p>
              <p className="text-[11px] text-ink-secondary mt-0.5">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Period Filter + Fast Selling (Max 3), Max Profit Products, Combined Total Profit */}
      <div className="retail-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent-olive" />
              <span>Product Profit Breakdown ({periodLabel})</span>
            </h2>
            <p className="text-xs text-ink-secondary">
              Filter by a specific day or month to see top 3 fast-selling products and maximum-profit products.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodMode}
              onChange={(e) =>
                setPeriodMode(e.target.value as "all" | "month" | "day")
              }
              className="retail-input w-32 py-2 text-xs"
            >
              <option value="all">All Time</option>
              <option value="month">By Month</option>
              <option value="day">By Day</option>
            </select>

            {periodMode === "month" && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="retail-input w-36 py-2 text-xs"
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
                className="retail-input w-36 py-2 text-xs"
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
          {/* Fast Selling (Max 3) */}
          <div className="p-4 rounded-xl bg-bg-main border border-border-warm space-y-2.5">
            <h3 className="text-sm font-semibold text-ink-primary">
              Fast-Selling Products (Top 3)
            </h3>
            {periodAnalytics.fastSellingTop3.length === 0 ? (
              <p className="text-xs text-ink-secondary">No sales in this period.</p>
            ) : (
              periodAnalytics.fastSellingTop3.map((item, idx) => (
                <div
                  key={item.productId}
                  className="p-3 rounded-lg bg-white border border-border-warm flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink-primary truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-ink-secondary mt-0.5">
                      {item.unitsSold} units sold · Revenue {fmt(item.revenue)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-status-success">
                    Profit {fmt(item.profit)}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Maximum Profit Giving Products */}
          <div className="p-4 rounded-xl bg-bg-main border border-border-warm space-y-2.5">
            <h3 className="text-sm font-semibold text-ink-primary">
              Maximum Profit Giving Products
            </h3>
            {periodAnalytics.maxProfitProducts.length === 0 ? (
              <p className="text-xs text-ink-secondary">No profitable sales in this period.</p>
            ) : (
              periodAnalytics.maxProfitProducts.map((item, idx) => (
                <div
                  key={item.productId}
                  className="p-3 rounded-lg bg-white border border-border-warm flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink-primary truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-ink-secondary mt-0.5">
                      {item.unitsSold} units sold · Revenue {fmt(item.revenue)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-accent-olive">
                    Profit {fmt(item.profit)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Charts (Hover shows Revenue, Profit, and Loss) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="retail-card p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">
                Revenue, Profit & Loss Trend
              </h2>
              <p className="text-xs text-ink-secondary">
                Hover over any bar to inspect Revenue, Profit, and Loss
              </p>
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD2" vertical={false} />
                  <XAxis
                    dataKey={salesView === "daily" ? "date" : "month"}
                    tick={{ fontSize: 11, fill: "#525B56" }}
                    axisLine={{ stroke: "#E2DDD2" }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#525B56" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<GraphTooltip />} cursor={{ fill: "rgba(30, 86, 71, 0.05)" }} />
                  <Bar dataKey="revenue" name="Revenue (₹)" fill="#1E5647" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="profit" name="Profit (₹)" fill="#C86D2D" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="retail-card p-5">
          <h2 className="text-base font-semibold text-ink-primary mb-1">
            Category-wise Sales, Profit & Loss
          </h2>
          <p className="text-xs text-ink-secondary mb-4">
            Hover over a category to view Revenue, Profit, and Expiry Loss
          </p>
          <div className="h-64">
            {analytics.categorySales.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-ink-secondary">
                No category sales data yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.categorySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD2" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: "#525B56" }}
                    axisLine={{ stroke: "#E2DDD2" }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#525B56" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<GraphTooltip />} cursor={{ fill: "rgba(30, 86, 71, 0.05)" }} />
                  <Bar dataKey="revenue" name="Revenue (₹)" fill="#1E5647" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Expired Products & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="retail-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink-primary">
              Expired Products & Loss
            </h2>
            <Link
              href="/expiry-alerts"
              className="text-xs font-medium text-accent-olive hover:underline"
            >
              Manage Expiry
            </Link>
          </div>
          {expiredBatches.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              No expired batches in inventory.
            </p>
          ) : (
            <div className="space-y-2.5">
              {expiredBatches.map((item) => (
                <div
                  key={item.batchId}
                  className="p-3 rounded-lg bg-status-danger-bg/60 border border-status-danger/20 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-ink-primary">
                      {item.productName}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Batch {item.batchNumber} · {item.quantity} {item.unit} · Expired{" "}
                      {item.expiryDate}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-status-danger shrink-0">
                    Loss: {fmt(item.valueAtRisk)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="retail-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink-primary flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-status-warning" />
              <span>Low Stock Products</span>
            </h2>
            <Link
              href="/inventory"
              className="text-xs font-medium text-accent-olive hover:underline"
            >
              Restock
            </Link>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              All active products are above their low-stock threshold.
            </p>
          ) : (
            <div className="space-y-2.5">
              {lowStockProducts.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-ink-primary">
                      {item.name}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Alert threshold: {item.lowStockThreshold} {item.unit}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-status-warning shrink-0">
                    {item.totalQuantity} {item.unit} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Slow Moving Products */}
      <div className="retail-card p-5">
        <h2 className="text-base font-semibold text-ink-primary mb-3">
          Slow-Moving Products
        </h2>
        {analytics.slowMoving.length === 0 ? (
          <p className="text-xs text-ink-secondary">No products available.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {analytics.slowMoving.map((item) => (
              <div
                key={item.productId}
                className="p-3 rounded-lg bg-bg-main border border-border-warm flex items-center justify-between text-sm"
              >
                <span className="font-medium text-ink-primary truncate pr-2">
                  {item.name}
                </span>
                <span className="text-xs text-ink-secondary font-medium shrink-0">
                  {item.unitsSold} sold · {fmt(item.revenue)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
