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
        `${i.batchId}:${i.availableQuantity}:${i.daysRemaining}:${i.mrp}:${i.purchasePrice}:${i.avgDailySales}`
    )
    .join("|");
}

function buildAiPricingPrompt(items: DiscountRecommendation[]): string {
  const payload = items.map((i) => ({
    batchId: i.batchId,
    productName: i.productName,
    daysRemaining: i.daysRemaining,
    availableQuantity: i.availableQuantity,
    purchasePrice: i.purchasePrice,
    mrp: i.mrp,
    currentSellingPrice: i.sellingPrice,
    avgDailySales: i.avgDailySales,
  }));

  return `You are a retail pricing strategist for an Indian kirana store.
Analyze the following near-expiry batches and decide an optimal clearance discount percentage for EACH batch.

Rules:
1. Items very close to expiry (1–3 days) MUST receive noticeably steeper discounts (typically 22%–45%) than items farther from expiry (4–7 days: ~14%–22%, 8–14 days: ~9%–14%, 15–30 days: ~4%–8%).
2. Consider availableQuantity vs avgDailySales (higher unsold surplus warrants a slightly steeper discount) and purchasePrice vs mrp (protect margin when expiry is still far away; allow deeper clearance when expiry is 1–2 days away to recover cash).
3. Give each batch a distinct, well-justified percentage (integer between 3 and 55). Do NOT give the same flat percentage to batches with different expiry urgencies.
4. Write one concise, practical sentence in "reason" (max 120 characters) explaining why that discount was chosen.

Return ONLY valid JSON matching this schema:
{
  "decisions": [
    {
      "batchId": string,
      "discountPercent": number,
      "reason": string
    }
  ]
}

Batches:
${JSON.stringify(payload)}`;
}

export async function GET(request: NextRequest) {
  try {
    const db = readDatabase();
    const baseSuggestions = computeSmartSuggestions(db);
    const forceRefresh = new URL(request.url).searchParams.get("refresh") === "true";

    if (baseSuggestions.length === 0) {
      return NextResponse.json({ suggestions: [], aiPowered: false });
    }

    const apiKey = process.env.GEMINI_API_KEY;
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
        message: "GEMINI_API_KEY not configured; using dynamic urgency-based tiers.",
      });
    }

    const aiResult = await callGeminiJson(
      apiKey,
      [{ text: buildAiPricingPrompt(baseSuggestions) }],
      0.2
    );

    if (!aiResult.ok) {
      return NextResponse.json({
        suggestions: baseSuggestions,
        aiPowered: false,
        fallbackUsed: true,
        message: "Gemini was unavailable; using dynamic urgency-based pricing tiers.",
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

    if (Array.isArray(parsed.decisions)) {
      for (const d of parsed.decisions) {
        if (!d?.batchId || typeof d.discountPercent !== "number") continue;
        if (!Number.isFinite(d.discountPercent)) continue;
        const clamped = Math.min(60, Math.max(2, Math.round(d.discountPercent)));
        decisionMap.set(d.batchId, {
          discountPercent: clamped,
          reason:
            typeof d.reason === "string" && d.reason.trim()
              ? d.reason.trim()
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
