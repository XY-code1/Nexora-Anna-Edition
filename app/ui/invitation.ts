import type { Mood } from "../services/insight";

type Translate = (english: string, chinese: string) => string;

// Only accept the already filtered excerpt. No model call or private metadata.
export function invitation(label: string, mood: Mood, t: Translate) {
  const python = /\bpython\b/i.test(label);
  const project = /项目|\bprojects?\b/i.test(label);
  const idea = /灵感|想法|创意|\bideas?\b/i.test(label);
  const learning = /学习|练习|\b(learn|learning|study|practice)\b/i.test(label);
  if (mood === "tired") {
    if (python)
      return t("One line of Python, then rest?", "写一行 Python 就休息？");
    if (project) return t("One minute for this project?", "给这个项目一分钟？");
    return t("Just one tiny step?", "要不要只做一件小事？");
  }
  if (mood === "chat")
    return t("What’s changed since then?", "后来有什么变化吗？");
  if (python)
    return mood === "focused"
      ? t("Plan a short Python session?", "安排一小段 Python 练习？")
      : t("What could you build with Python?", "想用 Python 做点什么？");
  if (project)
    return mood === "focused"
      ? t("Pick the next project milestone?", "定下项目的下一步？")
      : t("Ready to revisit this project?", "想接着聊这个项目吗？");
  if (idea) return t("What if you tried this idea?", "要是试试这个想法呢？");
  if (learning) return t("Ready for a little practice?", "想做个小练习吗？");
  return mood === "focused"
    ? t("Turn this into a plan?", "把它变成计划？")
    : t("Explore another angle?", "换个角度看看？");
}

// Compare only the short, policy-filtered labels. Each preview remains independent.
export function sharedThread(topics: ReturnType<typeof import("../../domain/permissions").homeTopics>) {
  const seen = new Map<string, (typeof topics)[number]>();
  for (const topic of topics) {
    const words = topic.label.match(/[a-z][a-z0-9+#-]{3,}|学习|设计|旅行|阅读|运动|摄影|编程|写作|音乐|创业|跑步|健身/gi) ?? [];
    for (const word of words) {
      const key = word.toLowerCase();
      if (/^(this|that|with|from|have|want|would|like|prefer|about|user|their|they|when|plan|will|more|your|need|some|next|into|every|project|learning)$/.test(key)) continue;
      const first = seen.get(key);
      if (!first) seen.set(key, topic);
      else if (first.ref.memoryId !== topic.ref.memoryId && first.label !== topic.label)
        return { word, pair: [first, topic], concept: undefined };
    }
  }
  // Explainable fallback: match different expressions of one theme, never combine disclosures.
  for (const concept of [
    { en: "Photography", zh: "摄影", match: /摄影|相机|拍照|\b(camera|photography|photos?)\b/i },
    { en: "Programming", zh: "编程", match: /编程|写代码|\b(python|javascript|coding|programming)\b/i },
    { en: "Music", zh: "音乐", match: /音乐|吉他|钢琴|爵士|\b(jazz|piano|guitar|music)\b/i },
    { en: "Running", zh: "跑步", match: /跑步|马拉松|慢跑|\b(running|jogging|marathon)\b/i },
  ]) {
    const first = topics.find(t => concept.match.test(t.label));
    if (!first) continue;
    const other = topics.find(t => t.ref.memoryId !== first.ref.memoryId &&
      t.label !== first.label && concept.match.test(t.label));
    if (other) return { word: concept.en, concept, pair: [first, other] };
  }
}
