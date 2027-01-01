import { invitation, sharedThread } from "./invitation";
import {
  homeTopics,
  type TopicRef,
  type AuthorizedContext,
} from "../../domain/permissions";
import type { Mood } from "../services/insight";
import { milestones } from "./signals";
import { Chat } from "./Chat";
import { Insights } from "./Insights";
import { Galaxy } from "./Galaxy";
import { MemoryCore } from "./MemoryCore";
import "./space.css";
import { useEffect, useState, useRef, createContext, useContext } from "react";
import type { AccessLevel, Memory } from "../../domain/memory";
import {
  access,
  addCandidates, proposeUpdate, confirmUpdate,
  extractAndSave,
  context,
  deleteAll,
  exportAll,
  transition,
} from "../services/memory-api";
import { loadStore, StorageConflict, type StoreData } from "../services/anna-storage";
import type { ExtractionMetrics } from "../services/anna-llm";

const Locale = createContext(false);
function useText() {
  const zh = useContext(Locale);
  return (en: string, cn: string) => (zh ? cn : en);
}
export function App() {
  const [zh, setZh] = useState(() => {
    try {
      return localStorage.getItem("nexora-language") === "zh";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.documentElement.lang = zh ? "zh-CN" : "en";
    try {
      localStorage.setItem("nexora-language", zh ? "zh" : "en");
    } catch {
      /* sandbox */
    }
  }, [zh]);
  return (
    <Locale.Provider value={zh}>
      <Space toggle={() => setZh(!zh)} />
    </Locale.Provider>
  );
}

type Page = "chat" | "home" | "library" | "insights" | "privacy" | "inbox";
type Act = (
  id: string,
  action: "confirm" | "reject" | "replace",
  patch?: Partial<Memory>,
  revision?: number,
) => void;
function Space({ toggle }: { toggle: () => void }) {
  const t = useText();
  const [mood, setMood] = useState<Mood>("curious");
  const [rest, setRest] = useState(0);
  const breaks = [
    t("Nothing needs solving right now. We can just be here.", "现在什么都不用解决。就安静待一会儿吧。"),
    t(
      "Let your shoulders drop. Take one slow breath. That’s enough.",
      "放松肩膀，慢慢呼吸一次。这样就够了。",
    ),
    t(
      "Look away from your screen and find one color you like.",
      "把目光从屏幕移开，找一种你喜欢的颜色。",
    ),
    t("Take a sip of water. Nothing else to do.", "喝一口水。今天先到这里。"),
  ];
  const [page, go] = useState<Page>("home");
  const [items, setItems] = useState<Memory[]>([]);
  const [events, setEvents] = useState<StoreData["audit"]>([]);
  function sync(data: StoreData) {
    setItems(data.memories);
    setEvents(data.audit);
  }
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spark, flash] = useState(0);
  const [notice, notify] = useState("");
  const [error, fail] = useState("");
  const [metrics, meter] = useState<ExtractionMetrics | null>(null);
  const [draft, write] = useState("");
  const [turn, setTurn] = useState<{ text: string; ids: string[] } | null>(
    null,
  );
  const [prompt, ask] = useState(-1);
  const [selected, select] = useState("");
  const [capture, setCapture] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const [entry, setEntry] = useState<{
    ref: TopicRef;
    note: AuthorizedContext;
  } | null>(null);
  const [expanded, expand] = useState(false);
  const topics = homeTopics(items);
  const link = sharedThread(topics);
  const featured = topics.length ? topics[rest < 0 ? 0 : rest % topics.length] : undefined;
  const voices = {
    tired: t("Let’s take it slow.", "慢一点也没关系。"),
    curious: t("What caught your eye today?", "今天有什么让你眼前一亮？"),
    focused: t("What’s the one thing that matters right now?", "眼下最值得做的一件事是什么？"),
    chat: t("How’s your day been, really?", "今天过得怎么样？说点心里话吧。"),
  };
  useEffect(() => {
    if (page !== "insights") setEntry(null);
  }, [page]);
  function previewTopic(ref: TopicRef) {
    setPreviewing(true);
    void run(async () => {
      const [note] = await context(ref);
      if (!note) {
        await refresh();
        notify(
          t("Topic changed. Please choose again.", "主题已变化，请重新选择。"),
        );
        return;
      }
      setEntry({ ref, note });
      go("insights");
    }).finally(()=>setPreviewing(false));
  }
  const saved = items.filter((m) => m.status === "confirmed").reverse();
  const pending = items.filter((m) => m.status === "candidate").reverse();
  const active = pending.filter((m) => turn?.ids.includes(m.id));
  const prompts = [
    t("What idea do you want to come back to?", "有什么灵感想留给以后？"),
    t("What made today a little better?", "今天哪一刻让你觉得还不错？"),
    t("What would you tell yourself a year ago?", "你想对一年前的自己说什么？"),
    t(
      "What did you change your mind about lately?",
      "最近你对什么事改变了看法？",
    ),
    t("What tiny win deserves more credit?", "有什么小成就值得好好庆祝？"),
  ];
  function start(i: number) {
    if (mood === "tired") setMood("curious");
    setCapture(true);
    ask(i);
    setTurn(null);
    meter(null);
    go("home");
    requestAnimationFrame(() => input.current?.focus());
  }
  async function refresh() {
    sync(await loadStore());
    setReady(true);
    fail("");
  }
  useEffect(() => {
    refresh().catch(() => fail("load"));
  }, []);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (selected && page === "library")
      document.getElementById(selected)?.scrollIntoView();
  }, [page, selected, turn]);
  async function run(fn: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    fail("");
    notify("");
    try {
      await fn();
      return true;
    } catch (e) {
      fail(e instanceof StorageConflict ? "conflict" : "failed");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function send() {
    if (!ready || draft.trim().length < 8) return;
    void run(async () => {
      meter(null);
      let ids: string[] = [];
      await extractAndSave(draft, meter, (created) => {
        ids = created;
      });
      write("");
      ask(-1);
      setTurn({ text: draft, ids });
      setReady(false);
      await refresh();
    });
  }
  const act: Act = (id, action, patch, revision) =>
    void run(async () => {
      const next = action === "replace"
        ? await confirmUpdate(id, revision!, patch as import("../../domain/memory").CandidateDraft)
        : await transition(id, action, patch, revision);
      sync(next);
      if (action !== "reject") flash((n) => n + 1);
      notify(
        action !== "reject"
          ? t(
              "Saved privately. AI access is off.",
              "已私密保存，未向 AI 授权。",
            )
          : t("Suggestion dismissed.", "已拒绝这条建议。"),
      );
    });
  const cards = (rows: Memory[]) =>
    rows.map((m) => (
      <Candidate key={m.id + ":" + m.revision} m={m} original={saved.find(row=>row.id===m.replaces?.memoryId)} act={act} />
    ));
  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t("Good morning.", "早上好。")
      : hour < 18
        ? t("Good afternoon.", "下午好。")
        : t("Good evening.", "晚上好。");
  const nav = [
    ["home", t("Home", "首页")],
    ["library", t("Memories", "记忆")],
    ["insights", t("Insights", "洞察")],
    ["privacy", t("Privacy", "隐私")],
  ] as const;
  const open = (id: string) => {
    select(id);
    go("library");
  };
  return (
    <main className="app-shell">
      {spark > 0 && (
        <div key={spark} className="burst" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} style={{ transform: "rotate(" + i * 15 + "deg)" }} />
          ))}
        </div>
      )}
      <header className="skybar">
        <button className="wordmark" disabled={busy} onClick={() => {setCapture(false);setTurn(null);ask(-1);go("home")}}>
          <svg
            width="42"
            height="32"
            viewBox="0 0 48 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M24 2 36 16 24 30 12 16Z" />
            <ellipse
              cx="24"
              cy="16"
              rx="22"
              ry="6"
              transform="rotate(-14 24 16)"
            />
          </svg>
          NEXORA <small>Anna Edition</small>
        </button>
        <nav>
          {nav.map(([key, label]) => (
            <button
              disabled={busy}
              key={key}
              aria-current={page === key ? "page" : undefined}
              onClick={() => {
                select("");
                go(key);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <button
          className="lang"
          onClick={toggle}
          aria-label={t("切换中文", "Switch to English")}
        >
          {t("EN / 中文", "中文 / EN")}
        </button>
      </header>
      {notice && (
        <div className="toast" role="status">
          ✦ {notice}
        </div>
      )}
      {error && (
        <div className="issue" role="alert">
          {error === "conflict"
            ? t(
                "Changed in another window. Refresh and check again.",
                "这条记忆已在其他窗口中发生变化，请刷新后重新确认。",
              )
            : t(
                "Could not complete the operation. Refresh before retrying.",
                "操作未完成，请刷新后重试。",
              )}{" "}
          <button disabled={busy} onClick={() => run(refresh)}>
            {t("Refresh", "刷新")}
          </button>
        </div>
      )}
      {previewing && <div className="aps-progress" role="status">{t("Checking access in APS… Nothing sent to AI.", "正在核对 APS 权限…尚未发送给 AI。")}</div>}
      <fieldset className="stage" disabled={busy || !ready}>
        {page === "chat" && (
          <Chat firstVisit={items.length===0} topics={topics} t={t} tired={mood==="tired"} close={()=>go("home")} queue={(candidate,target)=>run(async()=>{
            const next = target ? await proposeUpdate(target,candidate) : await addCandidates([candidate]);
            if (!next) throw Error("Empty candidate");
            sync(next);
            go("inbox");
            notify(t("Ready for review · AI access off", "已放入待审核 · AI 访问已关闭"));
          })}/>
        )}
        {page === "home" && (
          <section className={turn ? "space" : "space sanctuary"}>
            {!turn ? (
              <>
                <MemoryCore
                  busy={busy}
                  mood={mood}
                  calm={mood === "tired"}
                  length={draft.length}
                  label={window.anna ? t("Start a conversation","开始聊天") : t("Try a prompt","试试引导问题")}
                  inspire={() => window.anna ? go("chat") : start((prompt+1)%prompts.length)}
                />
                <p className="hello">{busy ? t("One moment…", "稍等一下…") : draft.trim() ? t("Still a draft · Nothing sent", "仍是草稿 · 尚未发送") : greeting}</p>
                <h1 key={mood + prompt} className="voice" aria-live="polite">
                  {mood === "tired" ? voices.tired : prompts[prompt] ?? voices[mood]}
                </h1>
                {window.anna && ready && !items.length && <p className="welcome-line">{t("Start with a conversation. You decide what stays.", "先聊聊。留下什么，由你决定。")}</p>}
              </>
            ) : (
              <div className="thread">
                <button onClick={() => start(-1)}>
                  ← {t("New thought", "新的想法")}
                </button>
                <p className="bubble">{turn.text}</p>
                <p className="response">
                  <i />
                  {!turn.ids.length
                    ? t(
                        "Nothing to save this time. What else is on your mind?",
                        "这次没有提取到记忆。还想说点什么？",
                      )
                    : active.length
                      ? t("What would you like to keep?", "你想留下什么？")
                      : t(
                          "All caught up. What comes next?",
                          "都处理好了。接下来呢？",
                        )}
                </p>
                {cards(active)}
                {active.length > 0 && (
                  <button onClick={() => start(-1)}>
                    {t("Not now · Keep in inbox", "稍后再看 · 留在待确认")}
                  </button>
                )}
              </div>
            )}
            {!turn && (
              <div className="chips moods">
                {(["tired", "curious", "focused", "chat"] as const).map(
                  (m, i) => (
                    <button
                      key={m}
                      aria-pressed={m === mood}
                      onClick={() => {
                        setMood(m);
                        setRest(0);
                        ask(-1);
                      }}
                    >
                      {
                        [
                          t("☾ I’m tired", "☾ 我累了"),
                          t("Curious", "好奇"),
                          t("Focused", "专注"),
                          t("Just chatting", "随便聊聊"),
                        ][i]
                      }
                    </button>
                  ),
                )}
              </div>
            )}
            {!turn && window.anna && !(mood === "tired" && rest < 0) && (
              <button className="button button-primary begin-chat" onClick={()=>go("chat")}>
                {t("Talk with me →","聊一会儿 →")}
              </button>
            )}
            {!turn && !draft && mood !== "tired" && featured && (
              <div className="whisper">
                <button onClick={() => previewTopic(featured.ref)}>
                  <strong>{invitation(featured.label, mood, t)}</strong>
                  <span>{featured.label}</span>
                  <small>{t("Preview · No AI call →", "预览 · 不调用模型 →")}</small>
                </button>
                {topics.length > 1 && <button onClick={() => setRest((rest + 1) % topics.length)}>
                  {t("Something else", "换个话题")}
                </button>}
              </div>
            )}
            {!turn && mood === "tired" ? (
              <article className="panel rest">
                <p className="fine">
                  {t("Offline pause · No model call", "轻松一下 · 不调用模型")}
                </p>
                <h2 key={rest} aria-live="polite">
                  {rest < 0
                    ? t("That’s enough for today.", "今天这样就很好。")
                    : breaks[rest]}
                </h2>
                {rest >= 0 && topics.length > 0 && (
                  <button className="soft-topic" onClick={() => previewTopic(topics[rest % topics.length].ref)}>
                    <strong>{invitation(topics[rest % topics.length].label, mood, t)}</strong>
                    <span>{topics[rest % topics.length].label}</span>
                    <small>{t("Preview only · No AI call →", "仅预览 · 不调用模型 →")}</small>
                  </button>
                )}
                <div className="chips">
                  {rest >= 0 && (
                    <button onClick={() => setRest(-1)}>
                      {t("Just rest", "安静休息")}
                    </button>
                  )}
                  <button onClick={() => setRest((rest + 1) % breaks.length)}>
                    {t("Try another", "换一个")}
                  </button>
                  <button
                    hidden={rest < 0}
                    onClick={() =>
                      topics.length
                        ? document
                            .getElementById("topic-list")
                            ?.scrollIntoView({ block: "center" })
                        : go("library")
                    }
                  >
                    {topics.length
                      ? t("Choose a topic ↓", "选个主题 ↓")
                      : t("View memories", "查看记忆")}
                  </button>
                </div>
              </article>
            ) : (
              <>
                {!turn && window.anna && <button className="capture-toggle" aria-expanded={capture} onClick={()=>{
                  if (capture) setCapture(false);
                  else start(-1);
                }}>{capture ? t("Close note","收起笔记") : draft ? t("Continue draft","继续草稿") : t("＋ Save a thought instead","＋ 只想记一件事")}</button>}
                <div hidden={!turn && !!window.anna && !capture}>
                <div className="composer">
                  <textarea
                    ref={input}
                    aria-label={t("Your thought", "你的想法")}
                    rows={2}
                    value={draft}
                    placeholder={
                      !window.anna
                        ? t(
                            "Demo only · Try a fictional example",
                            "演示模式 · 请使用虚构示例",
                          )
                        : turn
                          ? t("Share another thought…", "再说点什么…")
                          : t("Tell me anything…", "随便说点什么…")
                    }
                    onChange={(e) => write(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        (e.metaKey || e.ctrlKey) &&
                        !e.nativeEvent.isComposing
                      )
                        send();
                    }}
                  />
                  <div className="tools">
                    <button
                      onClick={() => {
                        write(
                          t(
                            "I prefer a concise summary when I plan my week.",
                            "做每周计划时，我喜欢简洁的摘要。",
                          ),
                        );
                        input.current?.focus();
                      }}
                      disabled={!!draft}
                    >
                      ＋ {t("Try an example", "试用示例")}
                    </button>
                    <span>
                      {busy
                        ? t("Thinking…", "正在整理…")
                        : draft.trim().length < 8 && draft
                          ? t("Min. 8 characters", "至少 8 个字")
                          : t("Find memories", "提取记忆")}
                    </span>
                    <button
                      className="send"
                      aria-label={t("Find memories", "提取记忆")}
                      disabled={draft.trim().length < 8}
                      onClick={send}
                    >
                      ↑
                    </button>
                  </div>
                </div>
                <div className="fine">
                  {window.anna
                    ? t(
                        "Only this message goes to Anna for extraction. Suggestions are saved in APS cloud, not the chat.",
                        "仅本条消息发给 Anna 提取。APS 云端保存候选，不保存原始对话。",
                      )
                    : t(
                        "Demo · Fixed sample results only. No AI or cloud storage.",
                        "演示 · 固定示例结果，不调用 AI 或云存储。",
                      )}
                  {window.anna && draft && (
                    <div>
                      {t(
                        "Uses quota · Short sample: 0.104–0.110 Host units on Gemini 3 Flash Preview. Actual usage varies.",
                        "消耗额度 · Gemini 3 Flash Preview 短样本实测 0.104–0.110 Host 单位，实际用量不定。",
                      )}
                    </div>
                  )}
                  {metrics && (
                    <div>
                      {metrics.model} · {(metrics.elapsedMs / 1000).toFixed(2)}s
                      · {metrics.quotaConsumed ?? "—"} Host
                    </div>
                  )}
                </div>
                {!turn && !draft && (
                  <details className="starters">
                    <summary>{t("Help me get started", "不知道从哪说起？")}</summary>
                  <div className="chips">
                    {[
                      t("Save an idea", "记下灵感"),
                      t("Reflect on today", "回顾今天"),
                      t("Surprise me", "给我惊喜"),
                    ].map((label, i) => (
                      <button
                        key={i}
                        onClick={() => (i === 2 ? go("insights") : start(i))}
                      >
                        {["◇", "☾", "✧"][i]} {label}
                      </button>
                    ))}
                  </div>
                  </details>
                )}
                </div>
              </>
            )}
          </section>
        )}
        {((page === "home" && !turn && (topics.length>1 || pending.length>0 || (topics.length && mood==="tired")) && !(mood === "tired" && rest < 0)) || page === "library") && ready && (
          <div className="resume">
            <div className="row">
              <h2>
                {page === "library"
                  ? t("Memories", "记忆库")
                  : !topics.length ? t("For later","稍后再看") : saved.length
                    ? t("If you feel like it", "有兴致的话，聊聊这些")
                    : t("Your space", "你的空间")}
              </h2>
              <button onClick={() => go("inbox")}>
                {t("Inbox", "待确认")} · {pending.length} →
              </button>
            </div>
            {page === "home" && topics.length>0 && (topics.length>1 || mood==="tired") && (
              <div id="topic-list">
                {link && mood !== "tired" && (
                  <details className="thread-link">
                    <summary>{link.concept ? t("A possible connection", "可能的关联") : t("Two memories mention", "两条记忆都提到了")} “{link.concept ? t(link.concept.en, link.concept.zh) : link.word}”</summary>
                    <p>{t("Choose one to preview. They’re never sent together here.", "选一条单独预览，这里不会合并发送。")}</p>
                    {link.pair.map(({ ref, label }) => (
                      <button key={ref.memoryId} onClick={() => previewTopic(ref)}>{label} →</button>
                    ))}
                  </details>
                )}
                {topics.length > 0 && (
                  <p className="fine">
                    {t(
                      "Preview only · Nothing goes to the model until you choose an action.",
                      "点击仅预览 · 选择行动后才发送给模型。",
                    )}
                  </p>
                )}
                <div className="tiles">
                  {topics
                    .slice(0, expanded ? topics.length : 3)
                    .map(({ ref, label, disclosure }) => (
                      <button
                        key={ref.memoryId}
                        onClick={() => previewTopic(ref)}
                      >
                        <i />
                        <b>
                          {invitation(label, mood, t)}
                          <span className="topic-excerpt">{label}</span>
                          <small>
                            {disclosure === "summary"
                              ? t("Preview summary", "预览摘要")
                              : t("Preview full text", "预览全文")}
                          </small>
                        </b>
                        →
                      </button>
                    ))}
                </div>
                {topics.length > 3 && (
                  <button
                    aria-expanded={expanded}
                    onClick={() => expand(!expanded)}
                  >
                    {expanded
                      ? t("Show less", "收起")
                      : t("All topics", "全部主题")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {page === "inbox" && (
          <>
            <h2>{t("Inbox", "待确认")}</h2>
            {cards(pending)}
            {!pending.length && (
              <button onClick={() => start(0)}>
                {t(
                  "Nothing pending · Capture an idea",
                  "没有待确认项 · 记录灵感",
                )}{" "}
                →
              </button>
            )}
          </>
        )}
        {page === "insights" && (
          <>
            <Insights
              entry={entry}
              back={() => go("home")}
              invalidate={() => {
                setItems([]); setEvents([]);
                setReady(false);
                void run(refresh);
              }}
              t={t}
              mood={mood}
              library={() => open("")}
              remember={
                draft
                  ? undefined
                  : (text) => {
                      write(text);
                      start(-1);
                    }
              }
            />
            {!entry && (
              <>
                <h2>{t("Looking back", "回望")}</h2>
                <article className="panel">
                  <p>
                    {t("Confirmed memories", "已确认记忆")} · {saved.length}
                  </p>
                  {saved.length > 0 && (
                    <>
                      <h2>{saved[saved.length - 1].title}</h2>
                      <p>
                        {t(
                          "Your earliest saved memory. What has changed since then?",
                          "这是你最早保存的记忆。从那时起，什么变了？",
                        )}
                      </p>
                      <button onClick={() => open(saved[saved.length - 1].id)}>
                        {t("Revisit", "重温")} →
                      </button>
                    </>
                  )}
                  <button onClick={() => start(1)}>
                    {t("Reflect on today", "回顾今天")} →
                  </button>
                </article>
              </>
            )}
          </>
        )}
        {page === "library" && ready && (
          <Library events={events}
            items={saved}
            onEmptyAction={() => start(0)}
            onLevel={(id, l, r) =>
              run(async () => {
                sync(await access(id, l, r));
                notify(t("Access updated.", "权限已更新。"));
              })
            }
          />
        )}
        {page === "privacy" && ready && (
          <Privacy
            items={items}
            onDelete={() =>
              run(async () => {
                await deleteAll();
                setItems([]); setEvents([]);
                setMood("curious");
                setRest(0);
                write("");
                setTurn(null);
                meter(null);
                select("");
                notify(t("App data deleted.", "应用数据已删除。"));
              })
            }
          />
        )}
      </fieldset>
    </main>
  );
}

function Candidate({ m, act, original }: { m: Memory; act: Act; original?: Memory }) {
  const t = useText();
  const [edit, setEdit] = useState(false);
  const [draft, set] = useState({
    title: m.title,
    content: m.content,
    summary: m.summary,
  });
  return (
    <article className="memory-card suggestion">
      <span>✦　{t("A memory worth keeping", "值得留住的记忆")}</span>
      {m.replaces && <section className="recall">
        <strong>{t("Replace this entire memory?", "替换整条旧记忆？")}</strong>
        {original && original.revision === m.replaces.revision ? <>
          <h3>{original.title}</h3><p>{original.content}</p><small>{original.summary}</small>
          <p>{t("Review all details below. Anything omitted will be lost. Replacement revokes AI access.", "请核对下方全部新内容。遗漏信息不会保留，替换后关闭 AI 访问。")}</p>
        </> : <p role="alert">{t("Original changed. Reject this proposal and start again.", "原记忆已变化，请拒绝本提议后重新开始。")}</p>}
      </section>}
      {edit ? (
        <div className="form-grid">
          {(["title", "content", "summary"] as const).map((key, i) => (
            <label key={key}>
              {
                [
                  t("Title", "标题"),
                  t("Full text", "全文"),
                  t("Summary for limited access", "授权摘要"),
                ][i]
              }
              <textarea
                rows={i === 1 ? 3 : 1}
                maxLength={[120, 2000, 500][i]}
                value={draft[key]}
                onChange={(e) => set({ ...draft, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          <h2>{draft.title}</h2>
          <p>{draft.content}</p>
          <small>
            {t("Summary", "摘要")} · {draft.summary}
          </small>
        </>
      )}
      <p className="lock">
        {t(
          "Private by default · Future AI access is off",
          "默认私密 · 未授权 AI 后续读取",
        )}
      </p>
      <div className="actions">
        <button
          className="button button-primary"
          disabled={Object.values(draft).some((v) => !v.trim()) || !!(m.replaces && original?.revision !== m.replaces.revision)}
          onClick={() => act(m.id, m.replaces ? "replace" : "confirm", draft, m.revision)}
        >
          {m.replaces ? t("Confirm replacement", "确认替换") : t("Remember this", "记住这件事")}
        </button>
        <button onClick={() => setEdit(!edit)}>
          {edit ? t("Preview", "预览") : t("Edit", "编辑")}
        </button>
        <button onClick={() => act(m.id, "reject", undefined, m.revision)}>
          {t("Reject", "拒绝")}
        </button>
      </div>
    </article>
  );
}
function Library({
  events, items,
  onLevel,
  onEmptyAction,
}: {
  events: StoreData["audit"];
  items: Memory[];
  onLevel: (id: string, level: AccessLevel, expectedRevision?: number) => void;
  onEmptyAction: () => void;
}) {
  const t = useText();
  const [sky, setSky] = useState(true);
  const ACCESS_OPTIONS = [
    {
      value: "allowed",
      label: t("Full text", "允许全文"),
      description: t(
        "Anna can read relevant full content.",
        "Anna 可读取相关全文。",
      ),
    },
    {
      value: "summary-only",
      label: t("Summary", "仅摘要"),
      description: t("Only your summary is shared.", "只分享摘要。"),
    },
    {
      value: "denied",
      label: t("Private", "不允许"),
      description: t("Excluded from AI context.", "不进入 AI 上下文。"),
    },
  ] as const;
  return (
    <section aria-label={t("Memories", "记忆库")}>
      {items.length > 0 && (
        <button
          className="trySky"
          aria-expanded={sky}
          onClick={() => setSky(!sky)}
        >
          {sky ? t("List only", "只看列表") : t("Show galaxy", "显示星图")}
        </button>
      )}
      {sky && (
        <Galaxy
          items={items}
          t={t}
          show={(id) => {
            const el = document.getElementById(id);
            el?.focus();
            el?.scrollIntoView({ block: "start" });
          }}
        />
      )}
      {items.length === 0 ? (
        <EmptyState
          title={t("Your first memory starts here", "还没有已确认的记忆")}
          description={t(
            "Share a thought and choose what to keep.",
            "先提交一段合成对话，并在审核页确认候选记忆。",
          )}
          actionLabel={t("Start writing", "输入对话")}
          onAction={onEmptyAction}
        />
      ) : (
        <div className="card-list">
          {items.map((memory) => (
            <article
              id={memory.id}
              tabIndex={-1}
              className="memory-card library-card"
              key={memory.id}
            >
              <div className="memory-card-header">
                <div>
                  <span className="confirmed-dot" aria-hidden="true" />{" "}
                  <span className="confirmed-label">
                    {t("Confirmed", "已确认")}
                  </span>
                </div>
                <span className="memory-date">
                  {t("Updated ", "更新于 ")}
                  {new Date(memory.updatedAt).toLocaleDateString(
                    t("en", "zh-CN"),
                  )}
                </span>
              </div>
              <h2>{memory.title}</h2>
              <p className="memory-content">{memory.content}</p>
              <div className="summary-box">
                <span>{t("Summary", "最小摘要")}</span>
                <p>{memory.summary}</p>
              </div>
              <Growth events={events} id={memory.id}/>
              <fieldset className="access-fieldset">
                <legend>{t("Anna access", "Anna 访问级别")}</legend>
                <div className="segmented-control">
                  {ACCESS_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={
                        memory.aiAccess === option.value ? "is-selected" : ""
                      }
                      onClick={() =>
                        onLevel(memory.id, option.value, memory.revision)
                      }
                      aria-pressed={memory.aiAccess === option.value}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p>
                  {ACCESS_OPTIONS.find(
                    (option) => option.value === memory.aiAccess,
                  )?.description ??
                    t("Unknown access stays private", "未知权限会按不允许处理")}
                </p>
              </fieldset>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Privacy({
  items,
  onDelete,
}: {
  items: Memory[];
  onDelete: () => Promise<boolean>;
}) {
  const t = useText();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [task, setTask] = useState("");
  const [preview, setPreview] = useState("");
  const [previewPending, setPreviewPending] = useState(false);
  const [previewError, setPreviewError] = useState("");

  async function runPreview() {
    setPreview("");
    setPreviewError("");
    setPreviewPending(true);
    try {
      setPreview(JSON.stringify(await context(task), null, 2));
    } catch (error) {
      setPreviewError(
        error instanceof StorageConflict
          ? t("Refresh and retry.", "请刷新后重试。")
          : t(
              "Preview unavailable. Try again.",
              "无法读取或记录授权预览，请稍后重试。",
            ),
      );
    } finally {
      setPreviewPending(false);
    }
  }
  const confirmedCount = items.filter(
    (item) => item.status === "confirmed",
  ).length;
  const authorizedCount = items.filter(
    (item) =>
      item.status === "confirmed" &&
      (item.aiAccess === "allowed" || item.aiAccess === "summary-only"),
  ).length;

  async function exportData() {
    const blob = new Blob([await exportAll()], { type: "application/json" });
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(blob);
    anchor.download = "nexora-memory-export.json";
    anchor.click();
    URL.revokeObjectURL(anchor.href);
  }

  return (
    <section aria-label={t("Privacy & access", "隐私与授权")}>
      <PageHeading
        kicker="Nexora"
        title={t("Privacy & access", "隐私与授权")}
        description={t(
          "Check what Anna could see without sending it to a model.",
          "查看 APS 数据状态，并在分享给 Anna 前预览最小授权上下文。",
        )}
      />
      <div className="privacy-grid">
        <article className="panel overview-panel">
          <div className="panel-title-row">
            <h2>{t("Anna storage", "APS 数据概览")}</h2>
            <span className="cloud-badge">{t("Cloud", "云端持久化")}</span>
          </div>
          <p className="panel-description">
            {t(
              "Memories, access settings and audit events use app-scoped Anna Persistent Storage.",
              "记忆、访问设置与审计记录存储在 Anna Persistent Storage 的应用隔离空间。",
            )}
          </p>
          <dl className="stats-grid">
            <div>
              <dt>{t("Records", "全部记录")}</dt>
              <dd>{items.length}</dd>
            </div>
            <div>
              <dt>{t("Confirmed", "已确认")}</dt>
              <dd>{confirmedCount}</dd>
            </div>
            <div>
              <dt>{t("Shared", "已授权")}</dt>
              <dd>{authorizedCount}</dd>
            </div>
          </dl>
          <button
            className="button button-secondary"
            type="button"
            onClick={() =>
              exportData().catch(() =>
                setPreviewError(t("Export failed.", "导出失败。")),
              )
            }
          >
            {t("Export JSON", "导出 JSON 数据")}
          </button>
        </article>

        <article className="panel context-panel">
          <h2>{t("Context preview", "最小授权上下文预览")}</h2>
          <p className="panel-description">
            {t(
              "Enter a task to see relevant authorized content.",
              "输入一项任务，查看 Anna 在当前权限下实际可以读取的内容。",
            )}
          </p>
          <label htmlFor="task-input">{t("Task", "当前任务")}</label>
          <div className="context-input-row">
            <input
              disabled={previewPending || deleting}
              id="task-input"
              value={task}
              onChange={(event) => {
                setTask(event.target.value);
                setPreview("");
              }}
              placeholder={t(
                "Plan my Python lessons",
                "例如：帮我规划 Python 学习",
              )}
            />
            <button
              className="button button-primary"
              type="button"
              disabled={deleting || previewPending || !task.trim()}
              onClick={runPreview}
            >
              {previewPending
                ? t("Checking…", "正在生成…")
                : t("Preview", "生成预览")}
            </button>
          </div>
          {previewError && <p role="alert">{previewError}</p>}
          <pre
            className={preview ? "context-preview" : "context-preview is-empty"}
          >
            {preview ||
              t(
                "Private memories are excluded.",
                "尚未生成。未授权的记忆不会出现在这里。",
              )}
          </pre>
        </article>
      </div>

      <article className="danger-zone">
        <div>
          <h2>{t("Delete all data", "删除全部数据")}</h2>
          <p>
            {t(
              "Permanently delete all memories, permissions and audit events for this app.",
              "这会删除此应用在 APS 中保存的全部记忆、权限设置和审计记录。此操作无法撤销。",
            )}
          </p>
        </div>
        <button
          className="button button-danger"
          type="button"
          onClick={() => setConfirmDelete(true)}
          disabled={confirmDelete || previewPending}
        >
          {t("Delete all data", "删除全部数据")}
        </button>
        {confirmDelete && (
          <div role="group" aria-label={t("Confirm deletion", "确认删除")}>
            <p>
              {t(
                "Permanently erase all app data?",
                "确认永久删除此应用的数据？",
              )}
            </p>
            <button
              type="button"
              className="button button-secondary"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
            >
              {t("Cancel", "取消")}
            </button>
            <button
              type="button"
              className="button button-danger"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  if (await onDelete()) setPreview("");
                } finally {
                  setDeleting(false);
                  setConfirmDelete(false);
                }
              }}
            >
              {deleting
                ? t("Deleting…", "正在删除…")
                : t("Delete permanently", "确认永久删除")}
            </button>
          </div>
        )}
      </article>
    </section>
  );
}

function PageHeading({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page-heading">
      <span className="section-kicker">{kicker}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">
        ○
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      <button
        className="button button-secondary"
        type="button"
        onClick={onAction}
      >
        {actionLabel}
      </button>
    </div>
  );
}

function Growth({events,id}:{events:StoreData["audit"];id:string}) {
  const t=useText();
  const trail=milestones(events,id);
  if (!trail.length) return null;
  return <details className="growth">
    <summary>{t("Memory journey","记忆足迹")} · {trail.filter(e=>e.updated).length} {t("updates","次更新")}</summary>
    <ol>{trail.map(step=><li key={step.id}>
      <strong>{step.updated ? t("You approved a change","你确认了更新") : t("You first kept this","你第一次确认")}</strong>
      <time dateTime={step.at}>{new Date(step.at).toLocaleString(t("en","zh-CN"))}</time>
    </li>)}</ol>
    <small>{t("Only confirmed milestones. No older text is stored here.","只展示已确认的节点，这里不保存旧正文。")}</small>
  </details>;
}
