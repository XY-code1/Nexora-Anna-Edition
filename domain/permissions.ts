import type { Memory } from "./memory";
export interface AuthorizedContext {
  memoryId: string;
  text: string;
  disclosure: "full" | "summary";
}
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const tokens = (value: string) =>
  new Set(
    [...segmenter.segment(value.toLowerCase())]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment),
  );

export type TopicRef = { memoryId: string; revision: number };
function disclose(m: Memory): AuthorizedContext | null {
  if (
    m.status !== "confirmed" ||
    (m.aiAccess !== "allowed" && m.aiAccess !== "summary-only")
  )
    return null;
  const full = m.aiAccess === "allowed";
  const text = full ? m.content : m.summary;
  if (typeof text !== "string" || !text.trim()) return null;
  return { memoryId: m.id, text, disclosure: full ? "full" : "summary" };
}
// Labels are owner-facing UI, not a model context read. Never use the private title.
export function homeTopics(memories: Memory[]) {
  return memories
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .flatMap((m) => {
      const note = disclose(m);
      if (!note) return [];
      const text = note.text.replace(/\s+/g, " ").trim();
      // Remove boilerplate from long display labels only, never from shared context.
      const label = text.length > 36
        ? text.replace(/^the user (?:has a long-term goal to|plans to|wants to) /i, "")
        : text;
      const words = Array.from(label);
      return [
        {
          ref: { memoryId: m.id, revision: m.revision },
          label: words.slice(0, 36).join("") + (words.length > 36 ? "…" : ""),
          disclosure: note.disclosure,
        },
      ];
    });
}
export function buildMinimumContext(
  memories: Memory[],
  task: string | TopicRef,
  limit = 5,
): AuthorizedContext[] {
  if (limit <= 0) return [];
  if (typeof task !== "string") {
    const m = memories.find(
      (row) => row.id === task.memoryId && row.revision === task.revision,
    );
    const note = m && disclose(m);
    return note ? [note] : [];
  }
  const q = tokens(task);
  return memories
    .flatMap((m) => {
      const note = disclose(m);
      if (!note) return [];
      const score = [...tokens(note.text)].filter((x) => q.has(x)).length;
      return score ? [{ note, score, updated: m.updatedAt }] : [];
    })
    .sort((a, b) => b.score - a.score || b.updated.localeCompare(a.updated))
    .slice(0, limit)
    .map((x) => x.note);
}
