import type {CandidateDraft} from "../../domain/memory";
const SYSTEM=`Extract 1-5 durable personal memory candidates from the submitted conversation. Do not infer sensitive facts, diagnoses, or unstated preferences. Return ONLY JSON: {"candidates":[{"title":"...","content":"...","summary":"..."}]}. Each item must be supported by the conversation. Keep summary strictly less revealing than content.`;
export interface ExtractionMetrics {
  model?: string;
  elapsedMs: number;
  quotaConsumed?: number;
}

export async function extractCandidates(conversation: string, onMetrics?: (metrics: ExtractionMetrics) => void): Promise<CandidateDraft[]> {
  if (!window.anna) return [{title:"Synthetic preference",content:"The synthetic user prefers concise weekly planning summaries.",summary:"Prefers concise planning summaries."}];
  const started = performance.now();
  const result = await window.anna.llm.complete({
    messages: [{role:"system",content:SYSTEM}, {role:"user",content:conversation}],
    maxTokens: 1200, temperature: 0, thinking: false,
  });
  const quota = result._meta?.quotaConsumed;
  onMetrics?.({
    model: result.model,
    elapsedMs: Math.round(performance.now() - started),
    quotaConsumed: typeof quota === "number" && Number.isFinite(quota) && quota >= 0 ? quota : undefined,
  });
  const raw = result.content.text.trim().replace(/^```json\s*/i, "").replace(/```$/, "");
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.candidates)) throw new Error("Invalid candidate response");
  return data.candidates.slice(0, 5).map((value: unknown) => {
    const item = value as Partial<CandidateDraft> | null;
    if (typeof item?.title !== "string" || typeof item.content !== "string" || typeof item.summary !== "string" ||
        !item.title.trim() || !item.content.trim() || !item.summary.trim()) {
      throw new Error("Invalid candidate fields");
    }
    return { title: item.title.slice(0,120), content: item.content.slice(0,2000), summary: item.summary.slice(0,500) };
  });
}
