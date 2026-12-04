import { NextRequest, NextResponse } from "next/server";
import { callGeminiJson } from "@/lib/gemini";

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  twentyfive: 25,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100,
};

function fallbackParseTranscript(raw: string) {
  let normalized = raw.trim().toLowerCase();
  for (const [word, num] of Object.entries(WORD_NUMBERS)) {
    normalized = normalized.replace(new RegExp(`\\b${word}\\b`, "gi"), String(num));
  }

  let quantity: number | null = null;
  let unit: string | null = null;

  const qtyBeforeUnit = normalized.match(
    /\b(\d+)\s*(packets?|packs?|pcs|pieces?|bottles?|bags?|kg|grams?|g|litres?|l|boxes?|loaves?|units?)\b/i
  );
  const qtyAfterLabel = normalized.match(
    /\b(?:quantity|qty|count)\s*(?:is|of|:)?\s*(\d+)\b/i
  );
  const leadingQty = normalized.match(/^(?:add|enter|put|stock)?\s*(\d+)\b/i);

  if (qtyBeforeUnit) {
    quantity = Number(qtyBeforeUnit[1]);
    unit = qtyBeforeUnit[2];
  } else if (qtyAfterLabel) {
    quantity = Number(qtyAfterLabel[1]);
  } else if (leadingQty) {
    quantity = Number(leadingQty[1]);
  }

  const purchaseMatch = normalized.match(
    /(?:purchase|buy|buying|cost)\s*(?:price|rate|amount)?\s*(?:is|of|:|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i
  );
  const sellingMatch = normalized.match(
    /(?:selling|sell|sale)\s*(?:price|rate|amount)?\s*(?:is|of|:|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i
  );
  const mrpMatch = normalized.match(
    /\bmrp\s*(?:is|of|:|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i
  );
  const genericPriceMatch = normalized.match(
    /(?:price|rate|amount|rs\.?|₹)\s*(?:is|of|:)?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rupees|rs)\b/i
  );

  const genericPrice = genericPriceMatch
    ? Number(genericPriceMatch[1] || genericPriceMatch[2])
    : null;

  let cleanedName = normalized
    .replace(/^(add|enter|put|stock|please|i want to add)\s+/i, "")
    .replace(/\b(?:quantity|qty|count)\s*(?:is|of|:)?\s*\d+\b/gi, "")
    .replace(
      /\b\d+\s*(?:packets?|packs?|pcs|pieces?|bottles?|bags?|kg|grams?|g|litres?|l|boxes?|loaves?|units?)?\s*(?:of\s+)?/i,
      ""
    )
    .replace(
      /(?:purchase|buy|buying|cost|selling|sell|sale|mrp|price|rate|amount|expiry|exp|mfd|manufacturing|date).*$/i,
      ""
    )
    .replace(/\b\d+(?:\.\d+)?\s*(?:rupees|rs)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  // Title-case the extracted product name
  const productName = cleanedName
    ? cleanedName.replace(/\b\w/g, (ch) => ch.toUpperCase())
    : null;

  return {
    productName,
    brand: null,
    category: null,
    quantity,
    unit: unit || "packets",
    purchasePrice: purchaseMatch ? Number(purchaseMatch[1]) : null,
    sellingPrice: sellingMatch
      ? Number(sellingMatch[1])
      : genericPrice,
    mrp: mrpMatch ? Number(mrpMatch[1]) : null,
    manufacturingDate: null,
    expiryDate: null,
  };
}

export async function POST(request: NextRequest) {
  try {
    const { transcript, language } = await request.json();

    if (!transcript || typeof transcript !== "string" || !transcript.trim()) {
      return NextResponse.json(
        { error: "Speech transcript is required" },
        { status: 400 }
      );
    }

    const fallback = fallbackParseTranscript(transcript);
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        configured: false,
        extracted: fallback,
        message:
          "Extracted details from your voice input. Please verify the fields before saving.",
      });
    }

    const prompt = `You are a retail inventory assistant for an Indian shopkeeper.
Extract structured product stock entry details from the following spoken text (language: ${language || "en-IN"}).
If the speaker mentions a general price or amount (e.g. "10 rupees" or "amount 50"), map it to sellingPrice.
IMPORTANT: Never guess or invent missing dates. If manufacturingDate or expiryDate is not explicitly mentioned, return null for that field.
Return ONLY valid JSON matching this schema:
{
  "productName": string | null,
  "brand": string | null,
  "category": string | null,
  "quantity": number | null,
  "unit": string | null,
  "purchasePrice": number | null,
  "sellingPrice": number | null,
  "mrp": number | null,
  "manufacturingDate": string | null (YYYY-MM-DD format if mentioned, else null),
  "expiryDate": string | null (YYYY-MM-DD format if mentioned, else null)
}

Spoken text: "${transcript.trim()}"`;

    const result = await callGeminiJson(apiKey, [{ text: prompt }], 0.1);
    if (!result.ok) {
      return NextResponse.json({
        configured: true,
        extracted: fallback,
        fallbackUsed: true,
        message: "Extracted details from your voice input. Please verify the fields below.",
      });
    }

    const ai = (result.data || {}) as Record<string, unknown>;
    const merged = {
      productName: ai.productName ?? fallback.productName,
      brand: ai.brand ?? fallback.brand,
      category: ai.category ?? fallback.category,
      quantity: ai.quantity ?? fallback.quantity,
      unit: ai.unit ?? fallback.unit,
      purchasePrice: ai.purchasePrice ?? fallback.purchasePrice,
      sellingPrice: ai.sellingPrice ?? fallback.sellingPrice,
      mrp: ai.mrp ?? fallback.mrp,
      manufacturingDate: ai.manufacturingDate ?? null,
      expiryDate: ai.expiryDate ?? null,
    };

    return NextResponse.json({
      configured: true,
      extracted: merged,
      model: result.model,
    });
  } catch (error) {
    console.error("POST /api/voice/parse error:", error);
    return NextResponse.json(
      { error: "Failed to parse voice entry" },
      { status: 500 }
    );
  }
}
