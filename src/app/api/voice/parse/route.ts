import { NextRequest, NextResponse } from "next/server";
import { callGeminiJson } from "@/lib/gemini";
import { isValidIsoDate, validateMfdAndExpiry } from "@/lib/retail-logic";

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

const CATEGORIES = [
  "Biscuits & Snacks",
  "Dairy & Bakery",
  "Staples",
  "Beverages",
  "Personal Care",
  "Household",
  "Medicines",
  "Other",
];

interface ExtractedVoiceItem {
  productName: string | null;
  brand: string | null;
  category: string | null;
  quantity: number | null;
  unit: string | null;
  purchasePrice: number | null;
  sellingPrice: number | null;
  mrp: number | null;
  manufacturingDate: string | null;
  expiryDate: string | null;
  dateError?: string | null;
}

function fallbackParseItems(raw: string): ExtractedVoiceItem[] {
  const segments = raw
    .split(/\s*(?:;|\n|\band\s+(?:also\s+)?(?=(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty)\b))\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length <= 1) {
    return [fallbackParseTranscript(raw)];
  }
  return segments.map((seg) => fallbackParseTranscript(seg));
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function sanitizeExtractedItem(raw: Record<string, unknown>): ExtractedVoiceItem {
  const mfdRaw = typeof raw.manufacturingDate === "string" ? raw.manufacturingDate.trim() : "";
  const expRaw = typeof raw.expiryDate === "string" ? raw.expiryDate.trim() : "";

  const manufacturingDate = mfdRaw && isValidIsoDate(mfdRaw) ? mfdRaw : null;
  let expiryDate = expRaw && isValidIsoDate(expRaw) ? expRaw : null;
  const dateError = validateMfdAndExpiry(manufacturingDate, expiryDate);
  if (dateError && manufacturingDate && expiryDate && expiryDate < manufacturingDate) {
    expiryDate = null;
  }

  const catRaw = typeof raw.category === "string" ? raw.category.trim() : "";
  const category = CATEGORIES.includes(catRaw) ? catRaw : catRaw || null;

  return {
    productName:
      typeof raw.productName === "string" && raw.productName.trim()
        ? raw.productName.trim()
        : null,
    brand:
      typeof raw.brand === "string" && raw.brand.trim()
        ? raw.brand.trim()
        : null,
    category,
    quantity: toFiniteNumber(raw.quantity),
    unit:
      typeof raw.unit === "string" && raw.unit.trim()
        ? raw.unit.trim()
        : "packets",
    purchasePrice: toFiniteNumber(raw.purchasePrice),
    sellingPrice: toFiniteNumber(raw.sellingPrice),
    mrp: toFiniteNumber(raw.mrp),
    manufacturingDate,
    expiryDate,
    dateError,
  };
}

function buildExtractionPrompt(language?: string, transcriptText?: string) {
  const today = new Date().toISOString().slice(0, 10);
  const langHint =
    !language || language === "auto"
      ? "auto-detect the spoken language automatically (could be English, Hindi, Kannada, Tamil, Telugu, Marathi, Malayalam, Bengali, Gujarati, or mixed Hinglish/regional + English)"
      : `language hint: ${language}`;

  const baseInstructions = `You are a fast, accurate multilingual retail inventory assistant for an Indian shopkeeper.
Today's date is ${today}.
Voice input ${langHint}.

Rules:
1. Detect the spoken language and return "detectedLanguage" (human-readable name like "English", "Hindi", "Kannada", "Tamil", "Telugu", "Marathi", or "Hinglish") and "detectedLanguageCode" (BCP-47 tag like "en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN", "mr-IN").
2. MULTIPLE ITEMS: If the speaker mentions multiple products/items in one utterance (e.g. separated by "and", commas, pauses, or separate phrases), extract EVERY product as its own item inside the "items" array in the order spoken. Even if there is only 1 product, return it as a 1-element "items" array.
3. Normalize "productName" and "brand" into clean, properly capitalized English/Roman script for inventory registration even if the speech was in Hindi, Kannada, Tamil, Telugu, Marathi, or mixed language (keeping familiar Indian product names like "Parle-G", "Good Day", "Aashirvaad Atta", "Toor Dal", "Amul Milk").
4. Map "category" to the single best match from: ${CATEGORIES.join(", ")}.
5. Infer "brand" when obvious from a known product name (e.g. "Good Day" -> "Britannia", "Parle-G" -> "Parle", "Amul Milk" -> "Amul", "Maggi" -> "Nestle") or when explicitly stated; otherwise null.
6. If the speaker mentions only one price or general amount (e.g. "10 rupees" or "amount 50"), map it to "sellingPrice".
7. Normalize "unit" to a concise lowercase English unit such as "packets", "pieces", "kg", "grams", "litres", "bottles", "boxes", "units", etc.
8. DATES: Never guess or invent missing dates. Only populate "manufacturingDate" or "expiryDate" as valid YYYY-MM-DD calendar dates if explicitly mentioned (including explicit relative phrases like "manufactured today", "expiry in 6 months", "MFD 10 Dec 2026", "expiry 15 August 2027"); otherwise return null. Ensure any returned date is a real calendar date.`;

  const itemSchema = `{
      "productName": string | null,
      "brand": string | null,
      "category": string | null,
      "quantity": number | null,
      "unit": string | null,
      "purchasePrice": number | null,
      "sellingPrice": number | null,
      "mrp": number | null,
      "manufacturingDate": string | null,
      "expiryDate": string | null
    }`;

  if (transcriptText) {
    return `${baseInstructions}
Return ONLY valid JSON matching this schema:
{
  "detectedLanguage": string,
  "detectedLanguageCode": string | null,
  "items": [
    ${itemSchema}
  ]
}

Spoken text: "${transcriptText}"`;
  }

  return `${baseInstructions}
First transcribe the spoken audio accurately into "transcript" (preserving the spoken words), then extract all items.
Return ONLY valid JSON matching this schema:
{
  "detectedLanguage": string,
  "detectedLanguageCode": string | null,
  "transcript": string,
  "items": [
    ${itemSchema}
  ]
}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { transcript, audioBase64, mimeType, language } = body as {
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };

    const hasTranscript = typeof transcript === "string" && transcript.trim().length > 0;
    const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 0;

    if (!hasTranscript && !hasAudio) {
      return NextResponse.json(
        { error: "Speech transcript or audio recording is required" },
        { status: 400 }
      );
    }

    const cleanedTranscript = hasTranscript ? transcript.trim() : "";
    const fallbackItems = hasTranscript ? fallbackParseItems(cleanedTranscript) : [];
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      if (fallbackItems.length === 0) {
        return NextResponse.json(
          { error: "GEMINI_API_KEY is not configured in .env.local for audio transcription." },
          { status: 500 }
        );
      }
      return NextResponse.json({
        configured: false,
        usedGemini: false,
        detectedLanguage: null,
        detectedLanguageCode: null,
        transcript: cleanedTranscript,
        items: fallbackItems,
        extracted: fallbackItems[0] ?? null,
        message:
          "GEMINI_API_KEY is not set; used basic local parser. Please verify the fields before saving.",
      });
    }

    const parts = hasAudio
      ? [
          {
            inlineData: {
              mimeType: mimeType || "audio/webm",
              data: audioBase64!,
            },
          },
          { text: buildExtractionPrompt(language) },
        ]
      : [{ text: buildExtractionPrompt(language, cleanedTranscript) }];

    const result = await callGeminiJson(apiKey, parts, 0.1);
    if (!result.ok) {
      if (fallbackItems.length > 0) {
        return NextResponse.json({
          configured: true,
          usedGemini: false,
          detectedLanguage: null,
          detectedLanguageCode: null,
          transcript: cleanedTranscript,
          items: fallbackItems,
          extracted: fallbackItems[0] ?? null,
          fallbackUsed: true,
          geminiError: result.error,
          message:
            "Gemini was unavailable, so basic local extraction was used. Please verify the fields below.",
        });
      }
      return NextResponse.json(
        { error: result.error || "Gemini failed to process audio." },
        { status: result.status || 502 }
      );
    }

    const ai = (result.data || {}) as Record<string, unknown>;
    const resolvedTranscript =
      typeof ai.transcript === "string" && ai.transcript.trim()
        ? ai.transcript.trim()
        : cleanedTranscript;
    const detectedLanguage =
      typeof ai.detectedLanguage === "string" && ai.detectedLanguage.trim()
        ? ai.detectedLanguage.trim()
        : null;
    const detectedLanguageCode =
      typeof ai.detectedLanguageCode === "string" && ai.detectedLanguageCode.trim()
        ? ai.detectedLanguageCode.trim()
        : null;

    const rawItems = Array.isArray(ai.items)
      ? ai.items.filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object"
        )
      : ai.productName !== undefined
      ? [ai]
      : [];

    const sanitizedItems =
      rawItems.length > 0
        ? rawItems.map((item) => sanitizeExtractedItem(item))
        : fallbackItems;

    return NextResponse.json({
      configured: true,
      usedGemini: true,
      detectedLanguage,
      detectedLanguageCode,
      transcript: resolvedTranscript,
      items: sanitizedItems,
      extracted: sanitizedItems[0] ?? null,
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
