import { checkReply } from "./insight";
import { extractCandidates, type ExtractionMetrics } from "./anna-llm";

export type Exchange = { user: string; reply: string; quota?: number };

export async function converse(history: Exchange[], message: string, zh: boolean, tired: boolean): Promise<Exchange> {
  const user = message.trim();
  if (!window.anna || !user || user.length > 1200) throw Error("Invalid chat request");
  const result = await window.anna.llm.complete({
    messages: [
      {role:"system", content: [
        "Have a natural conversation. Respond directly to the latest message, carrying forward specific details and corrections from this exchange.",
        "No assumed facts or claims about saving or accessing memories. Don't turn feelings into tasks. If tired or venting, listen without advice or questions unless asked.",
        "Avoid generic praise, repetition and lists. Give advice only on request. Never end every turn with a question.",
        tired ? "Keep it gentle, at most two short sentences." : "Use at most 65 words.",
        zh ? "Reply in Chinese." : "Reply in English.",
      ].join(" ")},
      ...history.slice(-2).flatMap(turn => [
        {role:"user" as const, content:turn.user},
        {role:"assistant" as const, content:turn.reply},
      ]),
      {role:"user", content:user},
    ],
    maxTokens: tired ? 160 : 320, temperature: 0.45, thinking:false,
  });
  return {user, reply:checkReply(result.content.text), quota:result._meta?.quotaConsumed};
}

// Only the owner's reviewed excerpt, never an array of turns or an assistant reply.
export async function previewExcerpt(excerpt: string, meter: (m: ExtractionMetrics) => void) {
  const text = excerpt.trim();
  if (!window.anna || text.length < 8 || text.length > 1200) throw Error("Invalid excerpt");
  const rows = await extractCandidates(text, meter);
  return rows.filter(row => ![row.title,row.summary,row.content].some(field =>
    field.toLowerCase().replace(/\s/g,"").includes(text.toLowerCase().replace(/\s/g,""))
  ));
}
