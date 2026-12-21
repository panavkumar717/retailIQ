export interface MayaHighlight {
  label: string;
  value: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface MayaDisplayItem {
  label: string;
  meta: string;
}

export interface MayaResponse {
  intent: string;
  closing: boolean;
  title: string;
  reply: string;
  highlights: MayaHighlight[];
  items?: MayaDisplayItem[];
  aiEnhanced?: boolean;
}

export async function askMaya(query: string): Promise<MayaResponse> {
  const res = await fetch("/api/maya", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || "Maya could not process your request.");
  }
  return json as MayaResponse;
}
