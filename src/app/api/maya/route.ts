import { NextRequest, NextResponse } from "next/server";
import { readDatabaseWithExpiry } from "@/lib/orders";
import { analyzeForMaya } from "@/lib/maya-intelligence";
import { callGeminiJson } from "@/lib/gemini";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const query = typeof body?.query === "string" ? body.query.trim() : "";

    if (!query) {
      return NextResponse.json({ error: "Query text is required." }, { status: 400 });
    }

    const db = readDatabaseWithExpiry();
    const analysis = analyzeForMaya(db, query);

    if (analysis.closing || analysis.intent === "greeting") {
      return NextResponse.json({
        intent: analysis.intent,
        closing: analysis.closing,
        title: analysis.title,
        reply: analysis.spokenFallback,
        highlights: analysis.highlights,
        aiEnhanced: false,
      });
    }

    // Use Gemini strictly to phrase a warm, concise spoken reply from our verified server-side facts.
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey && !apiKey.startsWith("your_")) {
      const prompt = [
        "You are Maya, a warm, natural, genuinely human-sounding AI Voice Copilot for an Indian retail store owner inside Retail IQ.",
        "Speak like a helpful, sharp business partner — use natural contractions (you've, that's, I'd), friendly phrasing, and smooth rhythm suited for real spoken conversation.",
        "Answer ONLY using the verified business JSON facts provided below. NEVER invent numbers, products, or prices.",
        "Keep it concise (2 to 3 short spoken sentences, no markdown, no bullet symbols, say rupee amounts naturally like 'about 8,400 rupees').",
        "When appropriate, end with a short natural follow-up offer (like 'Want me to highlight the top three?').",
        `User question: ${query}`,
        `Verified business data: ${JSON.stringify(analysis.facts)}`,
        'Return strict JSON: { "reply": "your natural spoken answer" }',
      ].join("\n");

      const aiRes = await callGeminiJson(apiKey, [{ text: prompt }], 0.2);
      if (aiRes.ok) {
        const maybeReply = (aiRes.data as { reply?: unknown })?.reply;
        if (typeof maybeReply === "string" && maybeReply.trim().length > 0) {
          return NextResponse.json({
            intent: analysis.intent,
            closing: false,
            title: analysis.title,
            reply: maybeReply.trim(),
            highlights: analysis.highlights,
            aiEnhanced: true,
          });
        }
      }
    }

    return NextResponse.json({
      intent: analysis.intent,
      closing: false,
      title: analysis.title,
      reply: analysis.spokenFallback,
      highlights: analysis.highlights,
      aiEnhanced: false,
    });
  } catch (error) {
    console.error("POST /api/maya error:", error);
    return NextResponse.json(
      { error: "Maya could not process your request right now." },
      { status: 500 }
    );
  }
}
