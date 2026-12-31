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
