import { NextRequest, NextResponse } from "next/server";
import { computeSmartSuggestions } from "@/lib/retail-logic";
import { callGeminiJson } from "@/lib/gemini";
import { readDatabase, writeDatabase } from "@/lib/store";
import { DiscountRecommendation } from "@/types/retail";

interface CachedAiSuggestions {
  signature: string;
  expiresAt: number;
  aiPowered: boolean;
  model?: string;
  suggestions: DiscountRecommendation[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let aiCache: CachedAiSuggestions | null = null;

function buildSnapshotSignature(items: DiscountRecommendation[]): string {
  return items
    .map(
      (i) =>
        `${i.batchId}:${i.expiryDate}:${i.availableQuantity}:${i.daysRemaining}:${i.mrp}:${i.sellingPrice}:${i.purchasePrice}:${i.avgDailySales}`
    )
    .join("|");
}

// Non-overlapping ranges keep urgency levels distinct while leaving the
// final discount within each range to Gemini.
function clearanceRange(days: number): [number, number] {
  if (days <= 1) return [30, 55];
  if (days <= 3) return [23, 29];
  if (days <= 7) return [15, 22];
  if (days <= 14) return [9, 14];
  return [3, 8];
}

function buildAiPricingPrompt(items: DiscountRecommendation[]): string {
  const payload = items.map((i) => ({
    batchId: i.batchId,
    productName: i.productName,
    expiryDate: i.expiryDate,
    daysRemaining: i.daysRemaining,
    availableQuantity: i.availableQuantity,
    purchasePrice: i.purchasePrice,
    mrp: i.mrp,
    currentSellingPrice: i.sellingPrice,
    avgDailySales: i.avgDailySales,
    allowedDiscountPercent: clearanceRange(i.daysRemaining),
  }));

  return `You are a retail pricing strategist for an Indian kirana store.
Choose a clearance discount for each batch using its expiry urgency, stock level, sales velocity and margin.

Use the allowedDiscountPercent range supplied for each batch. These ranges are
0–1 days: 30–55%, 2–3 days: 23–29%, 4–7 days: 15–22%,
8–14 days: 9–14%, 15–30 days: 3–8%.
Discounts are percentages off MRP (or current selling price if MRP is unavailable).
Within the range, choose a deeper discount when stock is unlikely to sell
before expiry. Prefer a lower discount when sales are strong and preserve
purchase cost where practical. If a price falls below cost, mention that
in the reason so the store owner can review it. Never recommend selling
expired stock. Give one integer percentage and a concise reason per batch.
Return only JSON in this format
{"decisions":[{"batchId":"...","discountPercent":0,"reason":"..."}]}.

Batches:
${JSON.stringify(payload)}`;
}

function clearanceFailureMessage(status: number): string {
  const detail =
    status === 429 ? "Gemini clearance quota was reached. Check the project's quota or retry later."
    : status === 401 || status === 403 ? "Gemini rejected the clearance key or project access. Check GEMINI_CLEARANCE_API_KEY and its project."
    : status === 404 ? "The configured Gemini models are unavailable for this project."
    : status === 400 ? "Gemini rejected the clearance request."
    : status === 502 ? "The app could not reach Gemini or read its response."
    : status === 503 ? "Gemini is temporarily busy. Retry later."
    : `Gemini clearance failed (HTTP ${status}).`;
  return `${detail} Urgency-based estimates are shown for now.`;
}

export async function GET(request: NextRequest) {
  try {
    const db = readDatabase();
    const baseSuggestions = computeSmartSuggestions(db);
    const forceRefresh = new URL(request.url).searchParams.get("refresh") === "true";

    if (baseSuggestions.length === 0) {
      return NextResponse.json({ suggestions: [], aiPowered: false });
    }

    const apiKey = process.env.GEMINI_CLEARANCE_API_KEY?.trim();
    const signature = buildSnapshotSignature(baseSuggestions);

    if (
      !forceRefresh &&
      aiCache &&
      aiCache.signature === signature &&
      aiCache.expiresAt > Date.now()
    ) {
      return NextResponse.json({
        suggestions: aiCache.suggestions,
        aiPowered: aiCache.aiPowered,
        model: aiCache.model,
        cached: true,
      });
    }

    if (!apiKey) {
      return NextResponse.json({
        suggestions: baseSuggestions,
        aiPowered: false,
        message: "Set GEMINI_CLEARANCE_API_KEY to enable Gemini clearance decisions. Urgency-based estimates are shown for now.",
      });
    }

    const aiResult = await callGeminiJson(
      apiKey,
      [{ text: buildAiPricingPrompt(baseSuggestions) }],
      0.2,
      [
        { name: "gemini-3.5-flash-lite" },
        { name: "gemini-3.8-flash" },
      ]
    );

    if (!aiResult.ok) {
      return NextResponse.json({
        suggestions: baseSuggestions,
        aiPowered: false,
        fallbackUsed: true,
        message: clearanceFailureMessage(aiResult.status),
        status: aiResult.status,
      });
    }

    const parsed = (aiResult.data || {}) as {
      decisions?: Array<{
        batchId?: string;
        discountPercent?: number;
        reason?: string;
      }>;
    };

    const decisionMap = new Map<
      string,
      { discountPercent: number; reason?: string }
    >();

    const batchesById = new Map(baseSuggestions.map((item) => [item.batchId, item]));
    if (Array.isArray(parsed.decisions)) {
      for (const d of parsed.decisions) {
        if (!d?.batchId || typeof d.discountPercent !== "number") continue;
        if (!Number.isFinite(d.discountPercent)) continue;
        const batch = batchesById.get(d.batchId);
        if (!batch) continue;
        const [min, max] = clearanceRange(batch.daysRemaining);
        const discount = Math.round(d.discountPercent);
        if (discount < min || discount > max) continue;
        decisionMap.set(d.batchId, {
          discountPercent: discount,
          reason:
            typeof d.reason === "string" && d.reason.trim()
              ? d.reason.trim().slice(0, 240)
              : undefined,
        });
      }
    }

    const merged = baseSuggestions.map((item) => {
      const aiDecision = decisionMap.get(item.batchId);
      if (!aiDecision) return item;

      const basePrice = item.mrp > 0 ? item.mrp : item.sellingPrice;
      const suggestedSellingPrice = Number(
        (basePrice * (1 - aiDecision.discountPercent / 100)).toFixed(2)
      );
      const belowCostWarning = suggestedSellingPrice < item.purchasePrice;
      const estimatedRevenue = Number(
        (suggestedSellingPrice * item.availableQuantity).toFixed(2)
      );
      const batch = db.batches.find((b) => b.id === item.batchId);
      const status =
        batch && batch.discountPercent >= aiDecision.discountPercent
          ? "applied"
          : "pending";

      return {
        ...item,
        suggestedDiscountPercent: aiDecision.discountPercent,
        suggestedSellingPrice,
        belowCostWarning,
        estimatedRevenue,
        reason: aiDecision.reason || item.reason,
        status,
        aiGenerated: true,
      } satisfies DiscountRecommendation;
    });

    const anyAiApplied = merged.some((m) => m.aiGenerated);
    aiCache = {
      signature,
      expiresAt: Date.now() + CACHE_TTL_MS,
      aiPowered: anyAiApplied,
      model: aiResult.model,
      suggestions: merged,
    };

    return NextResponse.json({
      suggestions: merged,
      aiPowered: anyAiApplied,
      model: aiResult.model,
      ...(decisionMap.size < baseSuggestions.length
        ? { message: anyAiApplied
          ? "Some batches use urgency-based estimates because Gemini returned no usable decision for them."
          : "Gemini returned no usable decisions. Urgency-based estimates are shown." }
        : {}),
    });
  } catch (error) {
    console.error("GET /api/suggestions error:", error);
    return NextResponse.json(
      { error: "Failed to compute smart suggestions" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { batchId, discountPercent, newSellingPrice, confirmBelowCost } =
      (await request.json()) as {
        batchId: string;
        discountPercent?: number;
        newSellingPrice?: number;
        confirmBelowCost?: boolean;
      };

    if (!batchId) {
      return NextResponse.json(
        { error: "Batch ID is required" },
        { status: 400 }
      );
    }

    const db = readDatabase();
    const batch = db.batches.find((b) => b.id === batchId);
    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const basePrice = batch.mrp > 0 ? batch.mrp : batch.sellingPrice;
    let finalPrice = batch.sellingPrice;
    let finalDiscount = 0;

    const parsedSell =
      newSellingPrice !== undefined && newSellingPrice !== null
        ? Number(newSellingPrice)
        : NaN;
    const parsedDiscount =
      discountPercent !== undefined && discountPercent !== null
        ? Number(discountPercent)
        : NaN;

    if (Number.isFinite(parsedSell) && parsedSell >= 0) {
      finalPrice = Number(parsedSell.toFixed(2));
      finalDiscount =
        basePrice > 0
          ? Number(Math.max(0, ((basePrice - finalPrice) / basePrice) * 100).toFixed(2))
          : 0;
    } else if (Number.isFinite(parsedDiscount) && parsedDiscount >= 0 && parsedDiscount <= 100) {
      finalDiscount = Number(parsedDiscount.toFixed(2));
      finalPrice = Number((basePrice * (1 - finalDiscount / 100)).toFixed(2));
    } else {
      return NextResponse.json(
        { error: "Provide a valid discount percentage (0–100%) or selling price." },
        { status: 400 }
      );
    }

    if (batch.mrp > 0 && finalPrice > batch.mrp) {
      return NextResponse.json(
        { error: "Selling price cannot be greater than MRP" },
        { status: 400 }
      );
    }

    if (finalPrice < batch.purchasePrice && !confirmBelowCost) {
      return NextResponse.json(
        {
          requiresConfirmation: true,
          warning: `Warning: New selling price (₹${finalPrice}) is below your purchase price (₹${batch.purchasePrice}). Confirm to apply anyway.`,
          finalPrice,
          finalDiscount,
        },
        { status: 200 }
      );
    }

    batch.sellingPrice = finalPrice;
    batch.discountPercent = finalDiscount;
    aiCache = null;
    writeDatabase(db);

    return NextResponse.json({ applied: true, batch });
  } catch (error) {
    console.error("POST /api/suggestions error:", error);
    return NextResponse.json(
      { error: "Failed to apply discount" },
      { status: 500 }
    );
  }
}
