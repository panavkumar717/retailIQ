import { NextRequest, NextResponse } from "next/server";
import { callGeminiJson } from "@/lib/gemini";
import { buildLocalPoster } from "@/lib/local-poster";

interface PosterProductInput {
  productName: string;
  originalPrice: number;
  discountPercent: number;
  offerPrice: number;
}

interface GeneratePosterRequest {
  festival: string;
  title?: string;
  message?: string;
  startDate?: string;
  endDate?: string;
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  styleNote?: string;
  theme?: string;
  products?: PosterProductInput[];
  mode?: "full" | "background";
}

interface DiscoveredModel {
  name: string;
  methods: string[];
}

const DEFAULT_GEMINI_IMAGE_MODELS = [
  "gemini-3-pro-image",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
];

const DEFAULT_IMAGEN_MODELS: string[] = [];

function getFestivalArtDirection(festival: string): string {
  const f = festival.toLowerCase();
  if (f.includes("diwali")) {
    return "Rich festive Indian Diwali aesthetic: warm glowing brass diyas, delicate marigold garlands, subtle golden rangoli borders, soft bokeh fairy lights, deep royal emerald/maroon and warm gold accents.";
  }
  if (f.includes("dussehra")) {
    return "Traditional Dussehra festive aesthetic: marigold torans, mango leaves, warm saffron and royal gold geometric accents, crisp celebratory borders.";
  }
  if (f.includes("ugadi")) {
    return "Fresh Ugadi harvest festival aesthetic: green mango leaves, jasmine buds, subtle turmeric gold and warm cream palette, elegant minimal festive border.";
  }
  if (f.includes("sankranti") || f.includes("pongal")) {
    return "Joyful Makar Sankranti aesthetic: colorful minimal paper kites, subtle sugarcane motifs, sunny golden yellow and warm terracotta palette.";
  }
  if (f.includes("christmas")) {
    return "Warm modern Christmas retail aesthetic: minimal evergreen pine sprigs, subtle gold ribbons, soft cream and deep forest green palette with gentle snowflake accents.";
  }
  if (f.includes("new year")) {
    return "Crisp New Year celebration aesthetic: subtle gold confetti sparkles, deep midnight green/navy and champagne gold accents, sleek modern retail flyer layout.";
  }
  if (f.includes("independence")) {
    return "Elegant Indian Independence Day aesthetic: tasteful minimal saffron, white, and deep green ribbon borders, clean editorial retail flyer style.";
  }
  return "Modern, high-converting Indian retail store promotional flyer aesthetic: crisp editorial typography, clean soft cream background, subtle festive confetti/geometric border motifs, emerald green and warm amber highlights.";
}

function buildPosterPrompt(input: GeneratePosterRequest): string {
  const festival = (input.festival || "Special Offer").trim();
  const artDirection = getFestivalArtDirection(festival);

  if (input.mode === "background" || !input.products || input.products.length === 0) {
    return `Create a vertical 4:5 promotional retail poster BACKGROUND for "${festival}" in India.
Style: ${artDirection}
Keep the center bright, clean, and spacious for product text overlay. Do NOT include any text, letters, numbers, prices, or watermarks. ${input.styleNote || ""}`;
  }

  const productLines = input.products
    .map(
      (p, idx) =>
        `${idx + 1}. ${p.productName} — MRP ₹${p.originalPrice}, Offer Price ₹${p.offerPrice} (${p.discountPercent}% OFF)`
    )
    .join("\n");

  return `Design a polished, professional, print-ready vertical (4:5 aspect ratio) retail store promotional poster for "${festival}".
Art direction: ${artDirection}
Selected color theme: ${input.theme || "festival appropriate"}. Use this theme as the primary palette while retaining the occasion's decorative motifs.
${input.styleNote ? `Additional direction: ${input.styleNote}` : ""}

MUST display this exact text cleanly, legibly, and accurately with strong visual hierarchy (NO typos, NO extra fake prices, NO watermarks):
- Badge at top: ${festival.toUpperCase()} SPECIAL
- Store Name: ${input.shopName || "Annapurna Kirana & General Store"}
- Main Headline: ${input.title || `${festival} Special Store Offers`}
${input.message ? `- Tagline: ${input.message}` : ""}

Featured Product Offer Cards (display every selected item exactly once in a neat, evenly spaced card with the product name, strikethrough MRP, bold Offer Price, and a bright % OFF badge). Add attractive illustrations of the relevant groceries beside the cards where space permits. Adjust the grid and poster spacing to fit all items without clipping:
${productLines}

Footer bar at bottom:
- Validity: Offer Valid ${input.startDate || "Today"} to ${input.endDate || "Limited Period"}
- Contact: ${[input.shopAddress, input.shopPhone].filter(Boolean).join(" · ")}

Layout requirements:
- Crisp modern commercial graphic design like a real Blinkit / BigBasket / premium local supermarket festive flyer.
- Balanced margins, sharp readable sans-serif typography, rich color contrast, zero clutter or overlapping text.`;
}

async function discoverImageModels(apiKey: string): Promise<{
  geminiModels: string[];
  imagenModels: string[];
}> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}&pageSize=100`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) {
      return { geminiModels: [], imagenModels: [] };
    }
    const data = await res.json();
    const list: DiscoveredModel[] = (data?.models || []).map(
      (m: { name?: string; supportedGenerationMethods?: string[] }) => ({
        name: (m.name || "").replace(/^models\//, ""),
        methods: m.supportedGenerationMethods || [],
      })
    );

    const geminiModels = list
      .filter(
        (m) =>
          m.methods.includes("generateContent") &&
          /image/i.test(m.name)
      )
      .map((m) => m.name);

    const imagenModels = list
      .filter(
        (m) =>
          m.methods.includes("predict") &&
          /imagen/i.test(m.name)
      )
      .map((m) => m.name);

    return { geminiModels, imagenModels };
  } catch {
    return { geminiModels: [], imagenModels: [] };
  }
}

async function tryGeminiImageModel(
  apiKey: string,
  model: string,
  prompt: string
): Promise<{ ok: true; dataUrl: string } | { ok: false; status: number; error: string }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: "3:4" },
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    return {
      ok: false,
      status: response.status,
      error: `(${model} -> ${response.status}): ${errText.slice(0, 180)}`,
    };
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const imgPart = [...parts].reverse().find(
    (p: { thought?: boolean; inlineData?: { mimeType: string; data: string } }) =>
      !p.thought && p.inlineData?.data && p.inlineData.mimeType?.startsWith("image/")
  );

  if (!imgPart?.inlineData) {
    return {
      ok: false,
      status: 502,
      error: `(${model}): model did not return an image.`,
    };
  }

  return {
    ok: true,
    dataUrl: `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`,
  };
}

async function tryImagenModel(
  apiKey: string,
  model: string,
  prompt: string
): Promise<{ ok: true; dataUrl: string } | { ok: false; status: number; error: string }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: "3:4",
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    return {
      ok: false,
      status: response.status,
      error: `(${model} -> ${response.status}): ${errText.slice(0, 180)}`,
    };
  }

  const data = await response.json();
  const pred = data?.predictions?.[0];
  if (!pred?.bytesBase64Encoded) {
    return {
      ok: false,
      status: 502,
      error: `(${model}): model did not return image bytes.`,
    };
  }

  const mime = pred.mimeType || "image/png";
  return {
    ok: true,
    dataUrl: `data:${mime};base64,${pred.bytesBase64Encoded}`,
  };
}

function buildSvgPosterPrompt(input: GeneratePosterRequest): string {
  const festival = (input.festival || "Special Offer").trim();
  const title = (input.title || `${festival} Special Store Offers`).trim();
  const message = (input.message || "Fresh groceries and festive savings at our store!").trim().slice(0, 90);
  const shopName = (input.shopName || "Annapurna Kirana & General Store").trim();
  const contact = [input.shopAddress, input.shopPhone].filter(Boolean).join(" · ");
  const validity = `Valid: ${input.startDate || "Today"} to ${input.endDate || "Limited Period"}`;
  const products = input.products || [];

  const productData = products.map((p) => ({
    name: p.productName.slice(0, 32),
    mrp: `₹${p.originalPrice}`,
    offer: `₹${p.offerPrice}`,
    off: `${p.discountPercent}% OFF`,
  }));

  return `You are a senior graphic designer creating a stunning, festive Indian retail promotional poster as a valid standalone SVG (viewBox="0 0 900 1120").

Campaign Details:
- Festival / Occasion: "${festival}"
- Store Name: "${shopName}"
- Headline: "${title}"
- Tagline: "${message}"
- Validity: "${validity}"
- Contact: "${contact}"
- Featured Products (display ALL of these accurately in crisp rounded cards):
${JSON.stringify(productData, null, 2)}

Design Requirements:
1. Return a rich, polished, festival-specific color palette (e.g. Diwali = deep royal maroon/indigo/emerald with glowing gold & marigold saffron; Christmas = deep pine green with warm crimson & cream; Ugadi = lush green & turmeric gold; Sankranti = vibrant sky/terracotta/gold; Independence Day = tasteful saffron/white/green; New Year = midnight navy & champagne gold).
2. Include REAL bespoke SVG decorative artwork in the header and borders fitting "${festival}" (e.g. glowing diyas with flames, hanging lanterns, marigold garlands, subtle mandala/rangoli corners, kites, pine branches, sparkles, stars, gold ribbons). Use clean <defs> gradients and opacity so text remains highly legible.
3. Layout inside 900x1120:
   - Header (y=0..290): rich gradient banner, decorative festive illustrations around edges, pill badge "${festival.toUpperCase()} SPECIAL", store name, bold campaign headline, subtle tagline.
   - Body (y=310..970): evenly spaced crisp white rounded offer cards (rx="18") with subtle shadow/border. Each card shows exact product name (left, bold dark), strikethrough MRP (left below), bold Offer Price (right), and colorful "${productData[0]?.off || "OFF"}" pill badge (far right).
   - Footer (y=990..1120): dark matching bar with validity dates and store contact info.
4. CRITICAL: Do NOT include <script>, <foreignObject>, external href/images, or markdown fences. Use font-family="Inter, Segoe UI, Arial, sans-serif". Escape any XML special characters like & as &amp;.
5. Return ONLY valid JSON:
{
  "themeName": string,
  "svg": "<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 900 1120\\" width=\\"900\\" height=\\"1120\\">...</svg>"
}`;
}

function sanitizeSvg(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  const match = trimmed.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  // Remove potentially unsafe tags or inline event handlers
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "");
  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as GeneratePosterRequest;
    const dedicatedKey = process.env.GEMINI_POSTER_API_KEY?.trim();
    const fallbackKey = process.env.GEMINI_API_KEY?.trim();
    const apiKey = dedicatedKey || fallbackKey;

    if (!apiKey) {
      return NextResponse.json({
        configured: false,
        posterUrl: null,
        backgroundUrl: null,
        usedDedicatedKey: false,
        message:
          "GEMINI_POSTER_API_KEY is not configured in .env. Using the built-in template instead. Add GEMINI_POSTER_API_KEY to enable full Gemini-designed posters.",
      });
    }

    const prompt = buildPosterPrompt(body);
    const isFull = body.mode !== "background" && Boolean(body.products?.length);
    const discovered = await discoverImageModels(apiKey);

    const geminiCandidates = Array.from(
      new Set([
        ...DEFAULT_GEMINI_IMAGE_MODELS,
        ...discovered.geminiModels.filter((model) => /^gemini-.*image/i.test(model) && !/preview|experimental|exp-/i.test(model)),
      ])
    ).slice(0, 4);
    const imagenCandidates = Array.from(
      new Set([...discovered.imagenModels, ...DEFAULT_IMAGEN_MODELS])
    );

    let lastStatus = 404;
    let lastError = "No supported image generation model found for this API key.";
    let quotaExceeded = false;
    let quotaFailures = 0;

    for (const model of geminiCandidates) {
      try {
        const result = await tryGeminiImageModel(apiKey, model, prompt);
        if (result.ok) {
          return NextResponse.json({
            configured: true,
            usedDedicatedKey: Boolean(dedicatedKey),
            model,
            posterUrl: isFull ? result.dataUrl : null,
            backgroundUrl: isFull ? null : result.dataUrl,
          });
        }
        lastStatus = result.status;
        quotaExceeded ||= result.status === 429;
        lastError = result.error;
        if (result.status === 429 && ++quotaFailures >= 2) break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error calling Gemini image model.";
      }
    }

    if (quotaExceeded && isFull) {
      const svg = buildLocalPoster(body);
      return NextResponse.json({
        configured: true,
        usedDedicatedKey: Boolean(dedicatedKey),
        format: "svg",
        source: "local",
        status: 429,
        posterUrl: `data:image/svg+xml;base64,${Buffer.from(svg, "utf-8").toString("base64")}`,
        backgroundUrl: null,
        message: "Gemini image quota is unavailable. A locally illustrated poster was created using your campaign details and prices. Enable image-model billing/quota in Google AI Studio for Gemini artwork.",
      });
    }

    for (const model of imagenCandidates) {
      try {
        const result = await tryImagenModel(apiKey, model, prompt);
        if (result.ok) {
          return NextResponse.json({
            configured: true,
            usedDedicatedKey: Boolean(dedicatedKey),
            model,
            posterUrl: isFull ? result.dataUrl : null,
            backgroundUrl: isFull ? null : result.dataUrl,
          });
        }
        lastStatus = result.status;
        quotaExceeded ||= result.status === 429;
        lastError = result.error;
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error calling Imagen model.";
      }
    }

    // Fallback: use Gemini text model to design a rich bespoke SVG poster
    // (works on standard Gemini API keys even when Imagen / Gemini Image is unavailable)
    try {
      const svgResult = await callGeminiJson(
        apiKey,
        [{ text: buildSvgPosterPrompt(body) }],
        0.5
      );
      if (svgResult.ok) {
        const parsed = (svgResult.data || {}) as { svg?: string; themeName?: string };
        const cleanSvg =
          typeof parsed.svg === "string" ? sanitizeSvg(parsed.svg) : null;
        if (cleanSvg) {
          const base64Svg = Buffer.from(cleanSvg, "utf-8").toString("base64");
          return NextResponse.json({
            configured: true,
            usedDedicatedKey: Boolean(dedicatedKey),
            model: svgResult.model,
            format: "svg",
            themeName: parsed.themeName || body.festival,
            posterUrl: `data:image/svg+xml;base64,${base64Svg}`,
            backgroundUrl: null,
          });
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    }

    return NextResponse.json({
      configured: true,
      usedDedicatedKey: Boolean(dedicatedKey),
      posterUrl: null,
      backgroundUrl: null,
      status: lastStatus,
      availableImageModels: [...discovered.geminiModels, ...discovered.imagenModels],
      error:
        quotaExceeded
          ? "Gemini image quota was reached (429). Check the API project's billing and quota, or try again later. Showing the built-in template."
          : `Gemini could not generate a poster. Check the API key's access to Gemini image models. Showing the built-in template. ${lastStatus ? `(Status ${lastStatus})` : ""}`,
    });
  } catch (error) {
    console.error("POST /api/promotions/generate-poster error:", error);
    return NextResponse.json(
      { error: "Failed to generate poster" },
      { status: 500 }
    );
  }
}
