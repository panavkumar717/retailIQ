import { NextRequest, NextResponse } from "next/server";
import { readDatabaseWithExpiry } from "@/lib/orders";
import {
  getDeadStock,
  getExpiringProducts,
  getLowStockProducts,
  getSeasonalForecast,
  getStockRescueOpportunities,
  getTodayAnalytics,
} from "@/lib/maya-intelligence";
import { formatCurrency } from "@/lib/retail-logic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name : "";
    const args = (body?.args || {}) as Record<string, unknown>;

    const db = readDatabaseWithExpiry();

    switch (name) {
      case "getTodayAnalytics": {
        const result = getTodayAnalytics(db);
        return NextResponse.json({
          result,
          display: {
            title: "Today's Business Performance",
            highlights: [
              { label: "Today's Revenue", value: formatCurrency(result.todaysRevenue), tone: "success" },
              { label: "Today's Profit", value: formatCurrency(result.todayProfit), tone: result.todayProfit >= 0 ? "success" : "danger" },
              { label: "Net P&L", value: formatCurrency(result.netProfit), tone: result.netProfit >= 0 ? "default" : "danger" },
              { label: "Pickup Orders", value: `${result.pendingPickupOrders} pending`, tone: result.pendingPickupOrders > 0 ? "warning" : "default" },
            ],
            items: result.fastMovingTop3.map((p) => ({
              label: p.name,
              meta: `${p.unitsSold} sold · ${formatCurrency(p.revenue)}`,
            })),
          },
        });
      }
      case "getExpiringProducts": {
        const result = getExpiringProducts(db);
        return NextResponse.json({
          result,
          display: {
            title: "Expiring Products",
            highlights: [
              { label: "At Risk (≤30d)", value: `${result.totalAtRiskCount} batches`, tone: result.totalAtRiskCount > 0 ? "warning" : "success" },
              { label: "High Risk (≤7d)", value: `${result.highRiskCount} batches`, tone: result.highRiskCount > 0 ? "danger" : "success" },
              { label: "Value at Risk", value: formatCurrency(result.totalRiskValue), tone: result.totalRiskValue > 0 ? "danger" : "success" },
              { label: "Expired", value: `${result.alreadyExpiredCount} batches`, tone: result.alreadyExpiredCount > 0 ? "danger" : "default" },
            ],
            items: [...result.topItems, ...result.expiredItems].slice(0, 6).map((it) => ({
              label: it.productName,
              meta:
                it.daysRemaining < 0
                  ? `Expired · ${it.quantity} ${it.unit}`
                  : `${it.daysRemaining}d left · ${it.quantity} ${it.unit} (${formatCurrency(it.valueAtRisk)})`,
            })),
          },
        });
      }
      case "getLowStockProducts": {
        const result = getLowStockProducts(db);
        return NextResponse.json({
          result,
          display: {
            title: "Low Stock & Reorder List",
            highlights: [
              { label: "Need Reorder", value: `${result.count} items`, tone: result.count > 0 ? "warning" : "success" },
            ],
            items: result.items.map((it) => ({
              label: it.name,
              meta: `${it.availableQty} ${it.unit} left (min ${it.threshold})`,
            })),
          },
        });
      }
      case "getDeadStock": {
        const result = getDeadStock(db);
        return NextResponse.json({
          result,
          display: {
            title: "Slow-Moving / Dead Stock",
            highlights: [
              { label: "Slow Items", value: `${result.items.length} products`, tone: result.items.length > 0 ? "warning" : "success" },
            ],
            items: result.items.map((it) => ({
              label: it.name,
              meta: `${it.unitsSold} sold · ${formatCurrency(it.revenue)}`,
            })),
          },
        });
      }
      case "getStockRescueOpportunities": {
        const result = getStockRescueOpportunities(db);
        return NextResponse.json({
          result,
          display: {
            title: "Stock Rescue Opportunities",
            highlights: [
              { label: "Targets", value: `${result.count} batches`, tone: result.count > 0 ? "warning" : "success" },
              { label: "Recoverable", value: formatCurrency(result.totalRecoverable), tone: "success" },
              { label: "Loss Avoided", value: formatCurrency(result.totalLossAvoided), tone: "default" },
            ],
            items: result.topSuggestions.map((s) => ({
              label: s.productName,
              meta: `${s.suggestedDiscountPercent}% off → ₹${s.suggestedSellingPrice} (${s.daysRemaining}d left)`,
            })),
          },
        });
      }
      case "getSeasonalForecast": {
        const season = String(args.season || "christmas").toLowerCase().replace(/\s+/g, "");
        const result = getSeasonalForecast(db, season);
        return NextResponse.json({
          result,
          display: {
            title: `${result.season} Stock Forecast`,
            highlights: [
              { label: "Stock Up", value: `${result.restockSoon.length} items`, tone: result.restockSoon.length > 0 ? "warning" : "success" },
              { label: "Well Stocked", value: `${result.wellStocked.length} items`, tone: "success" },
            ],
            items: result.restockSoon.map((r) => ({
              label: r.name,
              meta: `${r.availableQty} ${r.unit} available — restock soon`,
            })),
          },
        });
      }
      default:
        return NextResponse.json({ error: `Unknown tool: ${name}` }, { status: 400 });
    }
  } catch (error) {
    console.error("POST /api/maya/tool error:", error);
    return NextResponse.json({ error: "Tool execution failed" }, { status: 500 });
  }
}
