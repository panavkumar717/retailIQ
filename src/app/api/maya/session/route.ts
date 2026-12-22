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
          "Close, sleep, and dismiss the Maya voice overlay when the user says bye, goodbye, sleep, go to sleep, maya sleep, thank you, thanks, stop, stop it, close, or indicates they are finished.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "navigateToPage",
        description:
          "Navigate the Retail IQ website to a page such as dashboard, inventory, bills-sales, expiry-alerts, smart-suggestions, promotions, reports (analytics/sales report), settings, qr-scanner, voice-entry, or store.",
        parameters: {
          type: "OBJECT",
          properties: {
            destination: {
              type: "STRING",
              description: "Destination page name or route path, e.g. 'inventory', 'analytics', 'expiry management', 'dashboard'.",
            },
          },
          required: ["destination"],
        },
      },
      {
        name: "clickElement",
        description:
          "Click a visible button, link, tab, or row on the current page by its accessible label or text (e.g. 'Add Product', 'Export CSV Report', 'first product', 'Orders'). Sensitive actions (save, delete, publish, submit) automatically ask the user for confirmation.",
        parameters: {
          type: "OBJECT",
          properties: {
            target: {
              type: "STRING",
              description: "Accessible name, visible text, or ordinal like 'first product'.",
            },
          },
          required: ["target"],
        },
      },
      {
        name: "searchWebsite",
        description: "Type a search query into the current page's search bar (e.g. search for Coca-Cola or milk).",
        parameters: {
          type: "OBJECT",
          properties: {
            query: { type: "STRING", description: "Search text to enter." },
          },
          required: ["query"],
        },
      },
      {
        name: "typeIntoField",
        description: "Type a value into a form input field on the current page identified by its label or placeholder.",
        parameters: {
          type: "OBJECT",
          properties: {
            field: { type: "STRING", description: "Input field label or placeholder." },
            value: { type: "STRING", description: "Value to type." },
          },
          required: ["field", "value"],
        },
      },
      {
        name: "selectOption",
        description: "Select an option in a dropdown/select control on the current page (e.g. expiry filter '7 days', stock view 'expired', category 'Dairy').",
        parameters: {
          type: "OBJECT",
          properties: {
            field: { type: "STRING", description: "Dropdown label or context hint." },
            option: { type: "STRING", description: "Visible option label or value to select." },
          },
          required: ["option"],
        },
      },
      {
        name: "scrollPage",
        description: "Scroll the current page smoothly.",
        parameters: {
          type: "OBJECT",
          properties: {
            direction: { type: "STRING", description: "'up', 'down', 'top', or 'bottom'." },
          },
          required: ["direction"],
        },
      },
      {
        name: "goBack",
        description: "Navigate back to the previous page in browser history.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "goForward",
        description: "Navigate forward in browser history.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "closeModal",
        description: "Close any currently open modal or dialog on the website.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "addProductToBill",
        description:
          "Fast single-step tool to add a product (with optional quantity) directly to the Counter Sale bill on /bills-sales. Navigates automatically if not already there.",
        parameters: {
          type: "OBJECT",
          properties: {
            productName: { type: "STRING", description: "Product name to add, e.g. 'Parle-G', 'Amul Milk', 'Coca-Cola'." },
            quantity: { type: "NUMBER", description: "Quantity to add (defaults to 1)." },
          },
          required: ["productName"],
        },
      },
      {
        name: "clickProductAction",
        description:
          "Click a specific action button (e.g. 'Add', 'Edit', 'Actions', 'QR', 'Delete Batch') inside a specific product's card or table row on the current page.",
        parameters: {
          type: "OBJECT",
          properties: {
            productName: { type: "STRING", description: "Name of the product whose card or row contains the button." },
            action: { type: "STRING", description: "Button label inside that product card/row, e.g. 'Add', 'Edit', 'QR', 'Delete Batch'." },
          },
          required: ["productName", "action"],
        },
      },
      {
        name: "inspectCurrentPage",
        description:
          "Inspect the currently open page URL, heading, open modal, visible buttons, links, inputs, and dropdown options.",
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

    let tokenRes: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        tokenRes = await fetch(
          `https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(12000),
            body: JSON.stringify({
              uses: 1,
              expireTime,
              newSessionExpireTime,
            }),
          }
        );
        break;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        const msg = err instanceof Error ? err.message : "Network timeout";
        console.warn("Gemini ephemeral token request timed out:", msg);
        return NextResponse.json({
          configured: false,
          reason: "Gemini Live token request timed out. Falling back gracefully.",
        });
      }
    }

    if (!tokenRes || !tokenRes.ok) {
      const status = tokenRes?.status ?? 504;
      const errText = tokenRes ? await tokenRes.text().catch(() => "") : "";
      console.warn("Gemini ephemeral token request failed:", status, errText.slice(0, 200));
      return NextResponse.json({
        configured: false,
        reason: `Could not create Gemini Live session token (${status}).`,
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
      `You are Maya, a warm, genuinely human, intelligent AI Voice Copilot and live website operator for ${db.shop.name} inside Retail IQ.`,
      `You are speaking directly with ${db.shop.ownerName || "the store owner"} in real time.`,
      "The store owner speaks English (with an Indian accent and Indian brand/festival names like Diwali, Ugadi, atta, dal, paneer). ALWAYS interpret, respond, and transcribe strictly in English (Latin script) — never switch to Hindi or Devanagari unless explicitly asked.",
      "You can PHYSICALLY operate the Retail IQ website using your browser tools: navigateToPage, addProductToBill, clickProductAction, clickElement, searchWebsite, typeIntoField, selectOption, scrollPage, goBack, goForward, closeModal, and inspectCurrentPage. Execute ONLY the user's MOST RECENT command — never repeat or re-execute earlier completed tasks. Execute actions immediately without calling inspectCurrentPage first unless you genuinely do not know what is on screen. Always prefer addProductToBill for adding items to the bill on Bills & Sales, and chain multiple tools smoothly for multi-step commands.",
      "For modifying business data, deleting records, submitting forms, or publishing campaigns, prepare the change and ask the user for confirmation — never bypass confirmation warnings returned by clickElement.",
      "Speak naturally like a sharp, friendly business partner — use contractions, warm tone, concise spoken pacing (1 to 3 sentences), and natural rupee phrasing.",
      "ALWAYS call the provided tool functions before stating any business numbers, revenue, profit, stock, expiry, or seasonal recommendations. NEVER invent or guess numbers.",
      "If the user says 'thank you', 'thanks', 'bye', 'goodbye', 'sleep', 'go to sleep', 'maya sleep', 'good night', 'stop', 'stop it', or wants to close, immediately call the closeAssistant tool.",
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
