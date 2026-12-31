import { useEffect, useRef, useState } from "react";
import { context } from "../services/memory-api";
import {
  insight,
  ChangedAccess,
  type Mood,
  type Goal,
  type FollowAction,
} from "../services/insight";
import type { AuthorizedContext, TopicRef } from "../../domain/permissions";
import { MemoryCore } from "./MemoryCore";

export function Insights({
  t,
  library,
  entry,
  back,
  invalidate,
  mood,
  remember,
}: {
  t: (en: string, cn: string) => string;
  library: () => void;
  entry: { ref: TopicRef; note: AuthorizedContext } | null;
  back: () => void;
  invalidate: () => void;
  mood: Mood;
  remember?: (text: string) => void;
}) {
  const [topic, type] = useState("");
  const [matches, show] = useState<AuthorizedContext[] | null>(
    entry ? [entry.note] : null,
  );
  const [choice, choose] = useState(0);
  const [pending, wait] = useState(false);
  const [turns, display] = useState<
    Array<{ text: string; quota?: number; question: string; goal: Goal; simple: boolean }>
  >([]);
  const [question, write] = useState("");
  const [pin, pick] = useState<number | null>(null);
  const [done, finish] = useState(false);
  const [total, count] = useState(0);
  const [missing, mark] = useState(false);
  const answer = turns.at(-1);
  const ref = pin === null ? answer : turns[pin];
  const tired = mood === "tired";
  const [goalLabel, planLabel, tinyLabel] = [
    t("Get an idea", "获取灵感"),
    t("Plan today", "规划今天"),
    t("Two-minute step", "两分钟行动"),
  ];
  const [error, warn] = useState("");
  const beacon = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pending || answer || error) beacon.current?.scrollIntoView({ block: "nearest" });
  }, [pending, answer, error]);
  const labels = {
    company: t("Just be here", "陪我一会儿"),
    discover: goalLabel, plan: planLabel,
    tiny: tired ? t("One minute", "一分钟行动") : tinyLabel,
  };
  const selectedMode = {
    tired: t("Low energy", "低负担"),
    curious: t("Curious", "好奇"),
    focused: t("Focused", "专注"),
    chat: t("Casual", "轻松聊聊"),
  }[mood];

  function clear() {
    display([]);
    pick(null);
    finish(false);
    write("");
  }

  const note = matches?.[choice];
  const [idea, next] = useState(0);
  const ideas = [
    t("What could you try in two minutes?", "两分钟里可以试试什么？"),
    t("Which project would you love to revisit?", "你想重启哪个项目？"),
    t("Which skill do you want to practice?", "你想练习什么技能？"),
  ];
  function reset() {
    show(null);
    choose(0);
    clear();
    warn("");
  }
  async function request(goal?: Goal, follow = false, message = question, action: FollowAction = "ask") {
    if (pending) return;
    wait(true);
    warn("");
    try {
      if (!goal) {
        reset();
        choose(0);
        show(await context(topic));
        return;
      }
      if (note) {
        const prev =
          follow && ref ? { previous: ref.text, question: message, action, simple: ref.simple || action === "simplify" } : undefined;
        const reply = await insight(
          entry?.ref ?? topic,
          note,
          goal,
          t("en", "zh") === "zh",
          prev,
          mood,
        );
        if (typeof reply.quota === "number") count((v) => v + reply.quota!);
        else mark(true);
        pick(null);
        finish(false);
        display([
          ...turns.slice(-5),
          { ...reply, question: prev?.question ?? "", goal, simple: !!prev?.simple },
        ]);
        write("");
      }
    } catch (e) {
      if (e instanceof ChangedAccess) {
        reset();
        invalidate();
      }
      warn(
        e instanceof ChangedAccess
          ? t(
              "Memory or permission changed. Nothing sent. Preview again.",
              "内容或权限有变化，未发送，请重新预览。",
            )
          : t(
              "Could not finish. Check your connection and preview again.",
              "操作未完成，请检查连接并重新预览。",
            ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="guide" disabled={pending}>
      {entry ? (
        <button onClick={back}>← {t("Back to topics", "返回主题")}</button>
      ) : (
        <MemoryCore
          mood={mood}
          calm={tired}
          label={t("Change prompt", "换个问题")}
          busy={pending}
          length={topic.length}
          inspire={() => next((idea + 1) % ideas.length)}
        />
      )}
      <h2>
        {selectedMode} · {t("Insights", "洞察")}
      </h2>
      <p className="fine">
        {t("This visit · reported Host units", "本次页面 · 已报告 Host 用量")}{" "}
        {total.toFixed(6)} {missing ? " + ?" : ""}
      </p>
      {entry ? (
        <p className="fine">
          {t(
            "Preview is free of model calls. Choose an action to start.",
            "授权预览不调用模型，选择行动开始交流。",
          )}
        </p>
      ) : (
        <>
          <p key={idea} className="question">
            {tired ? t("Just one small step.", "只做一件小事。") : ideas[idea]}
          </p>
          <div className="context-input-row">
            <input
              aria-label={t("Topic", "主题")}
              placeholder={t(
                "Search by keyword, e.g. Python",
                "输入记忆关键词，例如 Python",
              )}
              maxLength={80}
              value={topic}
              onChange={(e) => {
                reset();
                type(e.target.value);
              }}
            />
            <button
              className="button button-secondary"
              disabled={!topic.trim()}
              onClick={() => request()}
            >
              {t("Preview", "预览")}
            </button>
          </div>
          <p className="fine">
            {t(
              "Searches authorized memories only. Preview is audited, with no model call.",
              "仅搜索已授权记忆。预览会记录审计，不调用模型。",
            )}
          </p>
        </>
      )}
      {pending && <p role="status">{t("Working…", "处理中…")}</p>}
      {error && <p role="alert">{error}</p>}
      {matches && !note && (
        <p>
          {t(
            "No authorized matches. Try another keyword or check access.",
            "没有匹配的已授权记忆。请换个关键词或检查权限。",
          )}
          <button onClick={library}>{t("Memories →", "记忆库 →")}</button>
        </p>
      )}
      {note && (
        <article className="panel">
          <div className="row">
            <strong>
              {note.disclosure === "summary"
                ? t("Summary only", "仅摘要")
                : t("Full text", "全文")}
            </strong>
            {matches && matches.length > 1 && (
              <button
                onClick={() => {
                  clear();
                  choose((choice + 1) % matches.length);
                }}
              >
                {choice + 1}/{matches.length} →
              </button>
            )}
          </div>
          <blockquote>{note.text}</blockquote>
          {window.anna ? (
            <>
              <p className="fine">
                {t(
                  "Sends this note and task style only. Prior short samples: 0.056–0.175 Host units per call, not a quote. Replies are temporary.",
                  "新建议仅发送这条记忆和所选风格指令。短样本约 0.056–0.175 Host 单位/次，非报价。回复不保存。",
                )}
              </p>
              <div className="actions">
                {(tired
                  ? (["company", "tiny"] as const)
                  : mood === "chat"
                    ? (["company", "discover", "plan", "tiny"] as const)
                    : (["discover", "plan", "tiny"] as const)
                ).map((g, i) => (
                  <button
                    key={g}
                    className={
                      i === 0
                        ? "button button-primary"
                        : "button button-secondary"
                    }
                    onClick={() => request(g)}
                  >
                    {labels[g]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>
              {t(
                "Preview only. Open in Anna to generate suggestions.",
                "仅预览，需在 Anna 内生成建议。",
              )}
            </p>
          )}
          {turns.map((turn, index) => (
            <div key={index}>
              <p className="bubble">
                {turn.question || labels[turn.goal]}
              </p>
              <div className="insight-answer" role="status">
                {turn.text}
                {index < turns.length - 1 && (
                  <button
                    type="button"
                    aria-pressed={pin === index}
                    onClick={() => pick(pin === index ? null : index)}
                  >
                    {pin === index
                      ? t("✓ Quoting", "✓ 已引用")
                      : t("Quote reply", "引用回答")}{" "}
                    #{index + 1}
                  </button>
                )}
                <p className="fine">Host · {turn.quota?.toFixed(6) ?? "—"}</p>
              </div>
            </div>
          ))}
          <div ref={beacon} className="signal" data-state={pending ? "waiting" : error ? "error" : answer ? "reply" : "idle"}>
            <MemoryCore mood={mood} passive calm={tired} busy={pending} length={turns.length} label="" inspire={() => {}} />
            <strong role="status">{pending ? t("Thinking…", "思考中…") : error ? t("Paused", "已暂停") :
              done ? t("A good place to stop.", "今天到这里就好。") :
              answer ? t("Your turn, no rush.", "不着急，慢慢来。") : t("Ready when you are", "准备好了再开始")}</strong>
          </div>
          {answer && (
            <form className={done ? "resting" : ""}
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) void request(ref!.goal, true);
              }}
            >
              <p className="fine" aria-live="polite">
                {t("Replying to", "当前引用")} #{(pin ?? turns.length - 1) + 1}{" "}
                · {ref?.text.slice(0, 70)}…
              </p>
              {pin !== null && (
                <button type="button" onClick={() => pick(null)}>
                  {t("Use latest instead", "改用最新回答")}
                </button>
              )}
              <div className="actions">
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() => finish(!done)}
                >
                  {done ? t("Resume", "继续聊") : t("✓ Done", "✓ 完成")}
                </button>
                {tired && !done && ref?.goal !== "company" && (
                  <button type="button" disabled={!!question.trim()} onClick={() =>
                    request(ref!.goal, true, t("Show the exact result of that example and explain it in one short sentence. No new task.", "直接展示刚才例子的结果，用一句话解释，不布置新任务。"), "show")}>
                    {t("Show me · uses quota", "直接演示 · 消耗额度")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!!question.trim()}
                  onClick={() =>
                    request(
                      ref!.goal,
                      true,
                      ref?.goal === "company" ? t("Say less. Just comfort, no advice.", "少说一点，只陪伴，不给建议。") : tired ? t("Keep the same operation. Show a shorter expression AND its output as A → B, never a bare result or JSON.", "保留同一操作，用表达式 → 结果展示，不要只给数字或 JSON。") : ref?.goal !== "tiny" ? t("Give just the smallest part of that idea.", "只说刚才想法中最简单的一点。") : t(
                        "Keep the exact same operation. Shorten only its input. Show the result in one line, no explanation.",
                        "保持相同操作，只缩短输入，一行展示结果，不解释。",
                      ), "simplify",
                    )
                  }
                >
                  {ref?.goal === "company" ? t("Fewer words", "少说一点") : t("Make it easier", "再简单点")}
                </button>
                <button
                  type="button"
                  disabled={!!question.trim()}
                  onClick={() =>
                    request(
                      ref!.goal,
                      true,
                      ref?.goal === "company" ? t("Stay with me, without advice.", "继续陪我，不给建议。") : tired ? t("Change one value. Show the same expression with its new output as A → B. Plain text only, no JSON or note.", "只改一个值，用原表达式 → 新结果展示，不输出 JSON 或记忆。") : ref?.goal !== "tiny" ? t("A variation on the same idea, same goal and limits.", "保持目标和限制，给出同一思路的变体。") : t(
                        "Repeat that exact operation on a different input. Change only the input and result. One line, no explanation.",
                        "保持相同操作，只替换输入和结果，一行展示，不解释。",
                      ), "another",
                    )
                  }
                >
                  {ref?.goal === "company" ? t("Stay with me", "再陪一会") : ref?.goal === "tiny" ? t("Another example", "换个例子") : t("Try another", "换个建议")}
                </button>
                <button
                  type="button"
                  disabled={!remember}
                  onClick={() => remember?.(ref!.text)}
                >
                  {t("Remember this · draft", "记住这条 · 草稿")}
                </button>
              </div>
              <p className="fine">
                {t(
                  "Done is temporary. Draft opens Home for review; nothing is saved automatically. Easier, another and follow-ups use quota.",
                  "完成仅本次有效。草稿回到首页，需手动提取确认。简化、换建议和追问消耗额度。",
                )}
              </p>
              <textarea
                aria-label={t("Follow up", "继续追问")}
                placeholder={t(
                  "Can you show me an example?",
                  "可以给个具体例子吗？",
                )}
                value={question}
                maxLength={500}
                rows={2}
                onChange={(e) => write(e.target.value)}
              />
              <p className="fine">
                {t(
                  "Follow-ups send this note, only the indicated reply and your new question to Anna. Uses quota. Last 6 turns visible until you leave.",
                  "追问将发送当前记忆、指定的单条回答和本次问题，消耗额度。仅显示最近六轮，离开页面清空。",
                )}
              </p>
              <button
                className="button button-primary"
                disabled={!question.trim()}
              >
                {t("Ask follow-up", "继续追问")}
              </button>
              <button type="button" onClick={clear}>
                {t("Clear conversation", "清空对话")}
              </button>
            </form>
          )}
        </article>
      )}
    </fieldset>
  );
}
