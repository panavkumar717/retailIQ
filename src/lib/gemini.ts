export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiModelConfig {
  name: string;
  thinkingBudget?: number;
}

const GEMINI_TEXT_MODELS: GeminiModelConfig[] = [
  { name: "gemini-2.5-flash", thinkingBudget: 0 },
  { name: "gemini-2.5-flash-lite" },
  { name: "gemini-2.0-flash" },
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseGeminiJsonText(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const jsonText = fenced ? fenced[1] : trimmed;
  return JSON.parse(jsonText || "{}");
}

export async function callGeminiJson(
  apiKey: string,
  parts: GeminiPart[],
  temperature = 0.1,
  models: GeminiModelConfig[] = GEMINI_TEXT_MODELS
): Promise<{ ok: true; data: unknown; model: string } | { ok: false; status: number; error: string }> {
  let lastStatus = 502;
  let lastError = "Gemini API request failed.";

  for (const modelCfg of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const generationConfig: Record<string, unknown> = {
          responseMimeType: "application/json",
          temperature,
        };
        if (modelCfg.thinkingBudget !== undefined) {
          generationConfig.thinkingConfig = {
            thinkingBudget: modelCfg.thinkingBudget,
          };
        }

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelCfg.name}:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(12000),
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig,
            }),
          }
        );

        if (response.ok) {
          const result = await response.json();
          const responseParts: Array<{ text?: string; thought?: boolean }> =
            result?.candidates?.[0]?.content?.parts || [];
          const rawText = responseParts
            .filter((part) => !part.thought && typeof part.text === "string")
            .map((part) => part.text)
            .join("") || "{}";
          return {
            ok: true,
            data: parseGeminiJsonText(rawText),
            model: modelCfg.name,
          };
        }

        lastStatus = response.status;
        const errText = await response.text();
        lastError = `Gemini API (${modelCfg.name}) returned ${response.status}: ${errText.slice(0, 180)}`;

        // Move to next model immediately on 429; retry once on 503
        if (response.status === 429) {
          break;
        }
        if (response.status === 503) {
          if (attempt === 0) {
            await sleep(350);
            continue;
          }
          break;
        }
        if (response.status === 404 || response.status === 400) {
          break;
        }

        return { ok: false, status: response.status, error: lastError };
      } catch (err) {
        lastStatus = 502;
        lastError = err instanceof Error ? err.message : "Network error calling Gemini API";
        if (attempt === 0) {
          await sleep(500);
        }
      }
    }
  }

  return {
    ok: false,
    status: lastStatus,
    error:
      lastStatus === 429
        ? "Gemini API rate limit reached (429). Please wait 15–30 seconds before trying again, or type/paste your text to extract."
        : lastStatus === 503
        ? "AI service is temporarily busy across available models. Please wait a few seconds and try again, or fill in the fields manually."
        : lastError,
  };
}
