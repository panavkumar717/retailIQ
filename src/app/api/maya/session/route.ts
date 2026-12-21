import { NextResponse } from "next/server";
import { readDatabaseWithExpiry } from "@/lib/orders";
import { getTodayAnalytics } from "@/lib/maya-intelligence";

const GEMINI_LIVE_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025";

const TOOL_DECLARATIONS = [
  {
    functionDeclarations: [
      {
        name: "getTodayAnalytics",
        description:
          "Get today's business performance including revenue, profit, number of sales, net profit after expiry loss, pending orders, and top fast-moving products.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "getExpiringProducts",
        description:
          "Get batch-level products nearing expiry within 30 days, high-risk items expiring within 7 days, already expired batches, and total value at risk.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "getLowStockProducts",
        description:
          "Get products that are low on stock or out of stock and need reordering.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "getDeadStock",
        description: "Get slow-moving or zero-sale products that need clearance or bundling.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "getStockRescueOpportunities",
        description:
          "Get smart discount recommendations, recoverable revenue, and potential expiry loss avoided.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "getSeasonalForecast",
        description:
          "Get seasonal demand recommendations and what to stock up on for an upcoming festival or season.",
        parameters: {
          type: "OBJECT",
          properties: {
            season: {
              type: "STRING",
              description:
                "Season or festival name such as christmas, diwali, holi, eid, ugadi, sankranti, newyear, summer, or monsoon.",
            },
          },
          required: ["season"],
        },
      },
      {
        name: "closeAssistant",
        description:
          "Close and dismiss the Maya voice overlay when the user says thank you, thanks, bye, stop, stop it, close, or indicates they are finished.",
        parameters: { type: "OBJECT", properties: {} },
      },
    ],
  },
];

export async function POST() {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey.startsWith("your_")) {
      return NextResponse.json({
        configured: false,
        reason: "GEMINI_API_KEY is not configured.",
      });
    }

    const db = readDatabaseWithExpiry();
    const today = getTodayAnalytics(db);

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const tokenRes = await fetch(
      `https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          uses: 1,
          expireTime,
          newSessionExpireTime,
        }),
      }
    );

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      console.warn("Gemini ephemeral token request failed:", tokenRes.status, errText.slice(0, 200));
      return NextResponse.json({
        configured: false,
        reason: `Could not create Gemini Live session token (${tokenRes.status}).`,
      });
    }

    const tokenJson = (await tokenRes.json()) as { name?: string };
    if (!tokenJson?.name) {
      return NextResponse.json({
        configured: false,
        reason: "Token response missing name.",
      });
    }

    const systemInstruction = [
      `You are Maya, a warm, genuinely human, intelligent AI Voice Copilot for ${db.shop.name} inside Retail IQ.`,
      `You are speaking directly with ${db.shop.ownerName || "the store owner"} in real time.`,
      "The store owner speaks English (with an Indian accent and Indian brand/festival names like Diwali, Ugadi, atta, dal, paneer). ALWAYS interpret, respond, and transcribe strictly in English (Latin script) — never switch to Hindi or Devanagari unless explicitly asked.",
      "Speak naturally like a sharp, friendly business partner — use contractions, warm tone, concise spoken pacing (2 to 3 sentences unless asked for detail), and natural rupee phrasing (e.g. 'about eight thousand four hundred rupees').",
      "ALWAYS call the provided tool functions before stating any business numbers, revenue, profit, stock, expiry, or seasonal recommendations. NEVER invent or guess numbers.",
      "If the user says 'thank you', 'thanks', 'okay Maya thank you', 'stop', 'stop it', 'bye', or wants to close, immediately call the closeAssistant tool.",
      `Store context: Today is ${today.todayDate}. Shop timezone is ${db.shop.timezone || "Asia/Kolkata"}.`,
    ].join(" ");

    return NextResponse.json({
      configured: true,
      token: tokenJson.name,
      model: GEMINI_LIVE_MODEL,
      wsUrl: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(
        tokenJson.name
      )}`,
      systemInstruction,
      toolDeclarations: TOOL_DECLARATIONS,
      voiceName: "Aoede",
    });
  } catch (error) {
    console.error("POST /api/maya/session error:", error);
    return NextResponse.json({
      configured: false,
      reason: "Failed to initialize Gemini Live session.",
    });
  }
}
