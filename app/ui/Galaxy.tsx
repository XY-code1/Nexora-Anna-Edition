import { useState } from "react";
import type { Memory } from "../../domain/memory";
import "./galaxy.css";

const positions = [
  [21, 33],
  [69, 19],
  [82, 58],
  [50, 80],
  [17, 69],
  [47, 46],
];
export function Galaxy({
  items,
  t,
  show,
}: {
  items: Memory[];
  t: (en: string, zh: string) => string;
  show: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [demo, setDemo] = useState(false);
  const sample = [
    [
      t("First prototype", "第一个原型"),
      t(
        "I built a tiny tool that turns notes into flashcards.",
        "我做了一个把笔记变成抽认卡的小工具。",
      ),
    ],
    [
      t("Quiet mornings", "安静的早晨"),
      t(
        "I like to sketch before checking messages.",
        "我喜欢先画一会儿画，再看消息。",
      ),
    ],
    [
      t("Python", "学习 Python"),
      t("My next goal is a little weather app.", "下一个目标是做个天气应用。"),
    ],
    [
      t("Night walks", "夜晚散步"),
      t("A walk by the river helps me unwind.", "沿河散步让我放松下来。"),
    ],
    [
      t("Piano", "练琴"),
      t("I learned my first duet this week.", "这周我学会了第一首二重奏。"),
    ],
    [
      t("A new idea", "新灵感"),
      t(
        "What if my journal looked like a constellation?",
        "如果日记看起来像星座呢？",
      ),
    ],
  ].map(([title, content], i) => ({ title, content, id: String(i) }));
  if (!items.length && !demo)
    return (
      <button className="trySky" onClick={() => setDemo(true)}>
        ✧ {t("Explore a sample galaxy", "探索示例星图")} →
      </button>
    );
  const data = items.length ? items : sample;
  const current = Math.min(index, data.length - 1);
  const offset = Math.floor(current / 6) * 6;
  const stars = data.slice(offset, offset + 6);
  const focus = data[current];
  return (
    <section className="galaxy" aria-label={t("Memory galaxy", "记忆星图")}>
      <div className="row">
        <strong>
          {items.length
            ? t("Memory galaxy", "记忆星图")
            : t("Sample galaxy · Fictional", "示例星图 · 虚构内容")}
        </strong>
        <div>
          <button
            aria-label={t("Previous", "上一条")}
            onClick={() => setIndex((current + data.length - 1) % data.length)}
            disabled={data.length === 1}
          >
            ←
          </button>{" "}
          {current + 1} / {data.length}{" "}
          <button
            aria-label={t("Next", "下一条")}
            onClick={() => setIndex((current + 1) % data.length)}
            disabled={data.length === 1}
          >
            →
          </button>
        </div>
      </div>
      <div className="skymap">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <polyline
            points={positions
              .slice(0, stars.length)
              .map((p) => p.join(","))
              .join(" ")}
          />
        </svg>
        {stars.map((m, i) => (
          <button
            key={m.id}
            style={{ left: positions[i][0] + "%", top: positions[i][1] + "%" }}
            aria-pressed={focus.id === m.id}
            onClick={() => setIndex(offset + i)}
            title={m.title}
          >
            <i />
            <span>{m.title}</span>
          </button>
        ))}
      </div>
      <div className="starDetail" key={focus.id} aria-live="polite">
        <strong>{focus.title}</strong>
        <p>{focus.content}</p>
        {items.length ? (
          <button onClick={() => show(focus.id)}>
            {t("Open memory & access", "查看记忆与授权")} →
          </button>
        ) : (
          <button onClick={() => setDemo(false)}>
            {t("Exit sample", "退出示例")}
          </button>
        )}
      </div>
    </section>
  );
}
