import {
  computeDashboardAndAnalytics,
  computeSmartSuggestions,
  daysUntilExpiry,
  enrichProducts,
  formatCurrency,
} from "@/lib/retail-logic";

function localDateKey(isoOrDate: string | Date, timeZone = "Asia/Kolkata"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return String(isoOrDate).slice(0, 10);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
import { getOrderStats, reservedUnitsForBatch } from "@/lib/orders";
import { RetailDatabase } from "@/types/retail";

export type MayaIntent =
  | "closing"
  | "greeting"
  | "today_analytics"
  | "expiring"
  | "low_stock"
  | "dead_stock"
  | "seasonal"
  | "stock_rescue"
  | "inventory_status"
  | "sales_growth"
  | "overview";

export interface MayaHighlight {
  label: string;
  value: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface MayaAnalysisResult {
  intent: MayaIntent;
  closing: boolean;
  spokenFallback: string;
  title: string;
  highlights: MayaHighlight[];
  facts: Record<string, unknown>;
}

const SEASONAL_CATALOG: Record<string, { label: string; keywords: string[]; tip: string }> = {
  christmas: {
    label: "Christmas",
    keywords: ["cake", "chocolate", "biscuit", "cookie", "drink", "juice", "butter", "sugar", "dairy", "bakery", "snack"],
    tip: "Stock up on chocolates, bakery cakes, biscuits, party drinks, and dairy before the holiday rush.",
  },
  diwali: {
    label: "Diwali",
    keywords: ["sweet", "atta", "oil", "ghee", "sugar", "biscuit", "snack", "dry", "tea", "gift", "soap", "staple"],
    tip: "Focus on pantry staples (atta, oil, sugar), festive snacks, biscuits, tea, and giftable packs.",
  },
  holi: {
    label: "Holi",
    keywords: ["drink", "juice", "snack", "namkeen", "soap", "shampoo", "cream", "dairy", "milk", "curd", "sugar"],
    tip: "Prepare cold beverages, snacks, sweets ingredients, and personal care items (soaps, shampoos, creams).",
  },
  eid: {
    label: "Eid",
    keywords: ["milk", "sugar", "atta", "rice", "oil", "ghee", "tea", "beverage", "snack", "biscuit"],
    tip: "Prioritise milk, sugar, staples, rice, tea, and entertaining snacks.",
  },
  ugadi: {
    label: "Ugadi",
    keywords: ["atta", "rice", "oil", "sugar", "jaggery", "staple", "milk", "dairy", "tea"],
    tip: "Stock essential staples, oil, dairy, and traditional cooking ingredients.",
  },
  sankranti: {
    label: "Sankranti",
    keywords: ["sugar", "oil", "rice", "atta", "staple", "snack", "biscuit", "tea"],
    tip: "Ensure healthy stock of staples, cooking oil, rice, and snack packs.",
  },
  newyear: {
    label: "New Year",
    keywords: ["drink", "juice", "soda", "chips", "biscuit", "cake", "chocolate", "snack", "bakery"],
    tip: "Expect higher demand for beverages, snacks, bakery items, and party packs.",
  },
  summer: {
    label: "Summer",
    keywords: ["drink", "juice", "water", "soda", "curd", "milk", "dairy", "soap", "shampoo", "beverage"],
    tip: "Increase cold beverages, dairy products, and refreshing personal care essentials.",
  },
  monsoon: {
    label: "Monsoon",
    keywords: ["tea", "coffee", "biscuit", "snack", "atta", "medicine", "tablet", "syrup", "soap"],
    tip: "Stock up on tea, coffee, biscuits, hot-snack staples, and everyday healthcare items.",
  },
};

export function detectMayaIntent(query: string): { intent: MayaIntent; seasonKey?: string } {
  const q = query.toLowerCase().trim();

  if (
    /\b(thank\s*you|thanks|bye|goodbye|see\s*you|close\s*maya|dismiss|stop\s*listening|that'?s\s*all)\b/.test(
      q
    ) &&
    !/\b(how|what|which|show|tell|give|revenue|profit|expir|stock)\b/.test(q)
  ) {
    return { intent: "closing" };
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening)?\s*(maya)?[!.,\s]*$/.test(q)) {
    return { intent: "greeting" };
  }

  for (const key of Object.keys(SEASONAL_CATALOG)) {
    const normalized = key === "newyear" ? /new\s*year/ : new RegExp(`\\b${key}\\b`);
    if (normalized.test(q)) {
      return { intent: "seasonal", seasonKey: key };
    }
  }
  if (/\b(festival|festive|season|seasonal|holiday|stock\s*up)\b/.test(q)) {
    return { intent: "seasonal", seasonKey: "diwali" };
  }

  if (/\b(expir|spoiling|shelf\s*life|go\s*bad|about\s*to\s*expire|near\s*expiry)\b/.test(q)) {
    return { intent: "expiring" };
  }

  if (/\b(discount|rescue|clear|clearance|loss|save|markdown|bundle|combo|reduce\s*loss|increase\s*sales|boost\s*sales|grow\s*sales)\b/.test(q)) {
    return /\b(increase|boost|grow)\s*sales\b/.test(q)
      ? { intent: "sales_growth" }
      : { intent: "stock_rescue" };
  }

  if (/\b(slow|dead\s*stock|not\s*selling|unsold|least\s*selling|worst\s*selling)\b/.test(q)) {
    return { intent: "dead_stock" };
  }

  if (/\b(low\s*stock|out\s*of\s*stock|running\s*out|running\s*low|reorder|restock|need\s*to\s*buy|shortage)\b/.test(q)) {
    return { intent: "low_stock" };
  }

  if (/\b(revenue|sales|profit|today|performing|performance|earning|income|margin|how\s*is\s*my\s*business)\b/.test(q)) {
    return { intent: "today_analytics" };
  }

  if (/\b(inventory|how\s*many\s*products|stock\s*value|available\s*stock|total\s*stock)\b/.test(q)) {
    return { intent: "inventory_status" };
  }

  return { intent: "overview" };
}

export function getTodayAnalytics(db: RetailDatabase) {
  const { summary, analytics } = computeDashboardAndAnalytics(db);
  const orderStats = getOrderStats(db);
  const tz = db.shop.timezone || "Asia/Kolkata";
  const todayKey = localDateKey(new Date(), tz);
  const todaysSalesList = db.sales.filter((s) => localDateKey(s.saleDate, tz) === todayKey);
  const todayProfit = Number(
    todaysSalesList
      .reduce(
        (sum, s) =>
          sum + s.items.reduce((is, it) => is + (it.lineTotal - it.purchasePrice * it.quantity), 0),
        0
      )
      .toFixed(2)
  );
  return {
    shopName: db.shop.name,
    todayDate: todayKey,
    todaysRevenue: summary.todaysSales,
    todaysOrdersCount: todaysSalesList.length,
    todayProfit,
    totalRevenue: analytics.totalRevenue,
    grossProfit: analytics.grossProfit,
    netProfit: Number((analytics.grossProfit - analytics.expiredStockValue).toFixed(2)),
    expiredLoss: analytics.expiredStockValue,
    pendingPickupOrders: orderStats.pending,
    fastMovingTop3: analytics.fastMoving.slice(0, 3),
  };
}

export function getExpiringProducts(db: RetailDatabase) {
  const items = db.batches
    .filter((b) => b.quantity > 0 && daysUntilExpiry(b.expiryDate) <= 30)
    .map((b) => {
      const prod = db.products.find((p) => p.id === b.productId && !p.isArchived && !p.deletedAt);
      if (!prod) return null;
      const daysRemaining = daysUntilExpiry(b.expiryDate);
      const freeQty = Math.max(0, b.quantity - reservedUnitsForBatch(db, b.id));
      return {
        productName: prod.name,
        category: prod.category,
        batchNumber: b.batchNumber,
        quantity: freeQty,
        unit: prod.unit,
        daysRemaining,
        expiryDate: b.expiryDate,
        valueAtRisk: Number((b.purchasePrice * freeQty).toFixed(2)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const alreadyExpired = items.filter((i) => i.daysRemaining < 0);
  const highRisk = items.filter((i) => i.daysRemaining >= 0 && i.daysRemaining <= 7);
  const upcoming = items.filter((i) => i.daysRemaining > 7);
  const totalRiskValue = Number(
    items.filter((i) => i.daysRemaining >= 0).reduce((s, i) => s + i.valueAtRisk, 0).toFixed(2)
  );

  // Find dominant risk category
  const catRisk = new Map<string, number>();
  for (const it of items.filter((i) => i.daysRemaining >= 0)) {
    catRisk.set(it.category, (catRisk.get(it.category) || 0) + it.valueAtRisk);
  }
  const topRiskCategory = Array.from(catRisk.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";

  return {
    totalAtRiskCount: items.filter((i) => i.daysRemaining >= 0).length,
    highRiskCount: highRisk.length,
    alreadyExpiredCount: alreadyExpired.length,
    upcomingCount: upcoming.length,
    totalRiskValue,
    topRiskCategory,
    topItems: items.filter((i) => i.daysRemaining >= 0).slice(0, 5),
    expiredItems: alreadyExpired.slice(0, 3),
  };
}

export function getLowStockProducts(db: RetailDatabase) {
  const enriched = enrichProducts(
    db.products.filter((p) => !p.isArchived && !p.deletedAt),
    db.batches
  );
  const low = enriched
    .filter((p) => p.status === "low_stock" || p.status === "out_of_stock")
    .map((p) => ({
      name: p.name,
      category: p.category,
      availableQty: p.batches
        .filter((b) => daysUntilExpiry(b.expiryDate) >= 0)
        .reduce((s, b) => s + Math.max(0, b.quantity - reservedUnitsForBatch(db, b.id)), 0),
      threshold: p.lowStockThreshold,
      unit: p.unit,
      status: p.status,
    }))
    .sort((a, b) => a.availableQty - b.availableQty);

  return { count: low.length, items: low.slice(0, 6) };
}

export function getDeadStock(db: RetailDatabase) {
  const { analytics } = computeDashboardAndAnalytics(db);
  return {
    items: analytics.slowMoving.slice(0, 5),
  };
}

export function getStockRescueOpportunities(db: RetailDatabase) {
  const recs = computeSmartSuggestions(db);
  const totalRecoverable = Number(
    recs.reduce((s, r) => s + r.estimatedRevenue, 0).toFixed(2)
  );
  const totalLossAvoided = Number(
    recs.reduce((s, r) => s + r.potentialLossAvoided, 0).toFixed(2)
  );
  return {
    count: recs.length,
    totalRecoverable,
    totalLossAvoided,
    topSuggestions: recs.slice(0, 4).map((r) => ({
      productName: r.productName,
      batchNumber: r.batchNumber,
      daysRemaining: r.daysRemaining,
      suggestedDiscountPercent: r.suggestedDiscountPercent,
      suggestedSellingPrice: r.suggestedSellingPrice,
      potentialLossAvoided: r.potentialLossAvoided,
      belowCostWarning: r.belowCostWarning,
    })),
  };
}

export function getSeasonalForecast(db: RetailDatabase, seasonKey = "christmas") {
  const cfg = SEASONAL_CATALOG[seasonKey] || SEASONAL_CATALOG.christmas;
  const enriched = enrichProducts(
    db.products.filter((p) => !p.isArchived && !p.deletedAt),
    db.batches
  );

  const matched = enriched
    .filter((p) => {
      const text = `${p.name} ${p.category} ${p.brand}`.toLowerCase();
      return cfg.keywords.some((kw) => text.includes(kw));
    })
    .map((p) => {
      const avail = p.batches
        .filter((b) => daysUntilExpiry(b.expiryDate) >= 0)
        .reduce((s, b) => s + Math.max(0, b.quantity - reservedUnitsForBatch(db, b.id)), 0);
      return {
        name: p.name,
        category: p.category,
        availableQty: avail,
        threshold: p.lowStockThreshold,
        unit: p.unit,
        needsStockUp: avail <= Math.max(p.lowStockThreshold * 2, 15),
      };
    });

  const restockSoon = matched.filter((m) => m.needsStockUp);
  const wellStocked = matched.filter((m) => !m.needsStockUp);

  return {
    season: cfg.label,
    tip: cfg.tip,
    matchedCount: matched.length,
    restockSoon: restockSoon.slice(0, 5),
    wellStocked: wellStocked.slice(0, 4),
  };
}

export function analyzeForMaya(db: RetailDatabase, query: string): MayaAnalysisResult {
  const { intent, seasonKey } = detectMayaIntent(query);

  if (intent === "closing") {
    return {
      intent,
      closing: true,
      title: "See you soon",
      spokenFallback: "You're welcome! Just say Hey Maya whenever you need me.",
      highlights: [],
      facts: {},
    };
  }

  if (intent === "greeting") {
    const today = getTodayAnalytics(db);
    return {
      intent,
      closing: false,
      title: `Hello, ${db.shop.ownerName || "there"}`,
      spokenFallback: `Hi! I'm Maya, your Retail IQ voice copilot. So far today you have ${formatCurrency(
        today.todaysRevenue
      )} in sales. Ask me about expiry alerts, slow stock, profits, or upcoming festivals.`,
      highlights: [
        { label: "Today's Sales", value: formatCurrency(today.todaysRevenue), tone: "success" },
        { label: "Pending Orders", value: String(today.pendingPickupOrders), tone: "default" },
      ],
      facts: today,
    };
  }

  if (intent === "today_analytics") {
    const today = getTodayAnalytics(db);
    const topItem = today.fastMovingTop3[0];
    const spoken = `Today, ${today.shopName} has generated ${formatCurrency(
      today.todaysRevenue
    )} across ${today.todaysOrdersCount} counter or pickup sale${
      today.todaysOrdersCount === 1 ? "" : "s"
    }, with ${formatCurrency(today.todayProfit)} in profit. Overall net profit after expiry losses is ${formatCurrency(
      today.netProfit
    )}.${topItem ? ` Your fastest-moving product is ${topItem.name}.` : ""}`;

    return {
      intent,
      closing: false,
      title: "Today's Business Performance",
      spokenFallback: spoken,
      highlights: [
        { label: "Today's Revenue", value: formatCurrency(today.todaysRevenue), tone: "success" },
        { label: "Today's Profit", value: formatCurrency(today.todayProfit), tone: today.todayProfit >= 0 ? "success" : "danger" },
        { label: "Net P&L (All-time)", value: formatCurrency(today.netProfit), tone: today.netProfit >= 0 ? "default" : "danger" },
        { label: "Pickup Orders", value: `${today.pendingPickupOrders} pending`, tone: today.pendingPickupOrders > 0 ? "warning" : "default" },
      ],
      facts: today,
    };
  }

  if (intent === "expiring") {
    const exp = getExpiringProducts(db);
    const spoken =
      exp.totalAtRiskCount === 0 && exp.alreadyExpiredCount === 0
        ? "Great news! You have no products expiring in the next 30 days."
        : `I found ${exp.totalAtRiskCount} batch${
            exp.totalAtRiskCount === 1 ? "" : "es"
          } nearing expiry within 30 days, with ${exp.highRiskCount} at high risk in the next 7 days${
            exp.alreadyExpiredCount > 0 ? ` and ${exp.alreadyExpiredCount} already expired` : ""
          }. Total stock value at risk is ${formatCurrency(exp.totalRiskValue)}.${
            exp.topRiskCategory ? ` ${exp.topRiskCategory} accounts for the largest share of risk.` : ""
          } I recommend creating clearance discounts for your high-risk batches.`;

    return {
      intent,
      closing: false,
      title: "Expiry Risk Analysis",
      spokenFallback: spoken,
      highlights: [
        { label: "At Risk (≤30d)", value: `${exp.totalAtRiskCount} batches`, tone: exp.totalAtRiskCount > 0 ? "warning" : "success" },
        { label: "High Priority (≤7d)", value: `${exp.highRiskCount} batches`, tone: exp.highRiskCount > 0 ? "danger" : "success" },
        { label: "Value at Risk", value: formatCurrency(exp.totalRiskValue), tone: exp.totalRiskValue > 0 ? "danger" : "success" },
        { label: "Already Expired", value: `${exp.alreadyExpiredCount} batches`, tone: exp.alreadyExpiredCount > 0 ? "danger" : "default" },
      ],
      facts: exp,
    };
  }

  if (intent === "low_stock") {
    const low = getLowStockProducts(db);
    const names = low.items
      .slice(0, 3)
      .map((i) => i.name)
      .join(", ");
    const spoken =
      low.count === 0
        ? "All active products are comfortably above their low-stock thresholds right now."
        : `You have ${low.count} product${low.count === 1 ? "" : "s"} running low or out of stock. Top items to reorder are ${names}.`;

    return {
      intent,
      closing: false,
      title: "Low Stock & Reorder Alert",
      spokenFallback: spoken,
      highlights: [
        { label: "Need Reorder", value: `${low.count} items`, tone: low.count > 0 ? "warning" : "success" },
        ...low.items.slice(0, 3).map((it) => ({
          label: it.name,
          value: `${it.availableQty} ${it.unit} left`,
          tone: (it.availableQty === 0 ? "danger" : "warning") as "danger" | "warning",
        })),
      ],
      facts: low,
    };
  }

  if (intent === "dead_stock") {
    const slow = getDeadStock(db);
    const names = slow.items
      .slice(0, 3)
      .map((i) => `${i.name} (${i.unitsSold} sold)`)
      .join(", ");
    const spoken =
      slow.items.length === 0
        ? "I don't have enough product data yet to identify slow-moving stock."
        : `Your slowest-moving products right now are ${names}. Consider bundling them into a combo offer on Smart Suggestions to improve turnover.`;

    return {
      intent,
      closing: false,
      title: "Slow-Moving Stock",
      spokenFallback: spoken,
      highlights: slow.items.slice(0, 4).map((it) => ({
        label: it.name,
        value: `${it.unitsSold} sold`,
        tone: it.unitsSold === 0 ? "warning" : "default",
      })),
      facts: slow,
    };
  }

  if (intent === "seasonal") {
    const fc = getSeasonalForecast(db, seasonKey);
    const restockNames = fc.restockSoon.slice(0, 3).map((r) => r.name).join(", ");
    const stockedNames = fc.wellStocked.slice(0, 2).map((w) => w.name).join(", ");
    const spoken = `For ${fc.season}, ${fc.tip}${
      restockNames ? ` Based on your current inventory, consider stocking up on ${restockNames}.` : ""
    }${stockedNames ? ` You currently have solid stock of ${stockedNames}.` : ""}`;

    return {
      intent,
      closing: false,
      title: `${fc.season} Stock Forecast`,
      spokenFallback: spoken,
      highlights: [
        { label: "Season", value: fc.season, tone: "default" },
        { label: "Stock Up", value: `${fc.restockSoon.length} items`, tone: fc.restockSoon.length > 0 ? "warning" : "success" },
        { label: "Well Stocked", value: `${fc.wellStocked.length} items`, tone: "success" },
      ],
      facts: fc,
    };
  }

  if (intent === "stock_rescue" || intent === "sales_growth") {
    const rescue = getStockRescueOpportunities(db);
    const topRec = rescue.topSuggestions[0];
    const spoken =
      rescue.count === 0
        ? "You currently have no urgent clearance discounts needed. To grow sales, try creating a combo bundle in Smart Suggestions and sharing a festival offer poster."
        : `I found ${rescue.count} stock rescue opportunit${
            rescue.count === 1 ? "y" : "ies"
          } where discounts can recover up to ${formatCurrency(
            rescue.totalRecoverable
          )} and avoid ${formatCurrency(rescue.totalLossAvoided)} in potential expiry loss.${
            topRec
              ? ` Start with ${topRec.productName} at ${topRec.suggestedDiscountPercent}% off (₹${topRec.suggestedSellingPrice}).`
              : ""
          }`;

    return {
      intent,
      closing: false,
      title: intent === "sales_growth" ? "Sales Growth Recommendations" : "Stock Rescue Opportunities",
      spokenFallback: spoken,
      highlights: [
        { label: "Rescue Targets", value: `${rescue.count} batches`, tone: rescue.count > 0 ? "warning" : "success" },
        { label: "Recoverable", value: formatCurrency(rescue.totalRecoverable), tone: "success" },
        { label: "Loss Avoided", value: formatCurrency(rescue.totalLossAvoided), tone: "default" },
      ],
      facts: rescue,
    };
  }

  const { summary, analytics } = computeDashboardAndAnalytics(db);
  const exp = getExpiringProducts(db);
  const spoken = `Your store currently tracks ${summary.totalProducts} active products with ${summary.availableStock} sellable units worth ${formatCurrency(
    summary.totalStockValue
  )}. Today's sales are ${formatCurrency(summary.todaysSales)}, and you have ${exp.highRiskCount} high-risk batches expiring within 7 days.`;

  return {
    intent,
    closing: false,
    title: "Store Snapshot",
    spokenFallback: spoken,
    highlights: [
      { label: "Active Products", value: String(summary.totalProducts), tone: "default" },
      { label: "Sellable Stock", value: `${summary.availableStock} units`, tone: "default" },
      { label: "Stock Value", value: formatCurrency(summary.totalStockValue), tone: "success" },
      { label: "Gross Profit", value: formatCurrency(analytics.grossProfit), tone: "success" },
    ],
    facts: { summary, grossProfit: analytics.grossProfit, highRiskExpiring: exp.highRiskCount },
  };
}
