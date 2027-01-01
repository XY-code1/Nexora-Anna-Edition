import { useEffect, useRef, useState } from "react";
import type { CandidateDraft } from "../../domain/memory";
import type { homeTopics, TopicRef } from "../../domain/permissions";
import { ChangedAccess } from "../services/insight";
import { converse, previewSelection, type Selection, previewExcerpt, type Exchange } from "../services/chat";
import { MemoryCore } from "./MemoryCore";

type Props = {
  t: (en:string, zh:string) => string;
  tired: boolean;
  close: () => void;
  topics: ReturnType<typeof homeTopics>;
  queue: (candidate: CandidateDraft, target?:TopicRef) => Promise<boolean>;
};

export function Chat({t,tired,close,queue,topics}: Props) {
  const [turns,setTurns] = useState<Exchange[]>([]);
  const [draft,write] = useState("");
  const [ending,end] = useState(false);
  const [excerpt,edit] = useState("");
  const [editing,setEditing] = useState(false);
  const [rows,show] = useState<CandidateDraft[] | null>(null);
  const [cost,meter] = useState<number>();
  const [waiting,wait] = useState(false);
  const [failed,fail] = useState(false);
  const [selection,choose] = useState<Selection>();
  const [changed,mark] = useState(false);
  const sourceLabel = selection?.note.disclosure === "summary" ? t("Summary only","仅摘要") : t("Full text","全文");
  function detach() {
    choose(undefined); setTurns([]); end(false); select(""); setEditing(false);
  }
  async function pick(ref: TopicRef) {
    if (waiting || turns.length) return;
    wait(true); mark(false); fail(false);
    try { choose(await previewSelection(ref)) }
    catch { detach(); mark(true) }
    finally { wait(false) }
  }
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    anchor.current?.scrollIntoView({block:"nearest"});
  },[turns,waiting,ending,rows]);
  function select(text:string) {
    setEditing(true); edit(text); show(null); fail(false); meter(undefined);
  }
  async function submit() {
    if (waiting || !draft.trim()) return;
    wait(true); fail(false); mark(false);
    try {
      const next = await converse(turns,draft,t("en","zh")==="zh",tired,selection);
      setTurns([...turns.slice(-5),next]); write("");
      requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));
    } catch (e) {
      if(e instanceof ChangedAccess) { detach(); mark(true) }
      else fail(true);
    } finally {wait(false)}
  }
  async function preview() {
    if (waiting) return;
    wait(true); fail(false); meter(undefined);
    try { show(await previewExcerpt(excerpt,m=>meter(m.quotaConsumed))) }
    catch { fail(true) } finally { wait(false) }
  }
  return <fieldset className="guide live-chat" disabled={waiting}>
    <div className="row">
      <strong>{t("Temporary chat · Anna", "临时聊天 · Anna")}</strong>
      <button onClick={close}>{t("Clear & leave","清空并离开")}</button>
    </div>
    {changed && <p role="alert">{t("Memory unavailable or changed. Nothing sent. The linked thread was cleared. Refresh Home before selecting again.", "记忆不可用或已变化，未发送，已清除关联对话。请刷新首页再选。")}</p>}
    {selection ? <div className="recall">
      <strong>{t("Included on each send","每次发送都会附带")} · {sourceLabel}</strong>
      <p>{selection.note.text}</p>
      <small>{t("Chat does not edit this memory. Wrap up to propose changes for review.","聊天不会修改记忆。结束时可提议更新，需另行确认。")}</small>
      <button onClick={detach}>{turns.length ? t("Detach & clear thread","解除关联并清空对话") : t("Remove","移除")}</button>
    </div> : !turns.length && <details className="recall">
      <summary>{t("Add one memory · optional","选一条记忆 · 可选")}</summary>
      <p>{t("Preview here. Nothing goes to Anna until Send. Selection ends when you leave.", "先预览，点击发送后才交给 Anna。离开即取消选择。")}</p>
      {!topics.length && <p>{t("No shared memories. Grant access in Memories first.", "暂无可用记忆，请先在记忆库中授权。")}</p>}
      {topics.map(topic=><button key={topic.ref.memoryId} onClick={()=>pick(topic.ref)}>
        {topic.label} · {topic.disclosure==="summary" ? t("Summary","摘要") : t("Full text","全文")}
      </button>)}
    </details>}
    {!turns.length && <h2>{tired ? t("No need to fix anything.","不用急着解决什么。") : t("What’s been on your mind?","最近在想什么？")}</h2>}
    {turns.map(({user,reply,quota},i)=><div key={i}>
      <p className="bubble">{user}</p>
      {selection && <details className="recall">
        <summary>{t("What I shared","本轮发送的记忆")} · {sourceLabel}</summary>
        <p>{selection.note.text}</p>
        <small>{t("You chose this memory for this chat. This shows what was sent, not how the model reasoned.", "你为本次聊天选择了这条记忆。这里只说明发送内容，不代表模型推理。")}</small>
      </details>}
      <div className="insight-answer">{reply}<p className="fine">Host · {quota?.toFixed(6) ?? "—"}</p></div>
    </div>)}
    <div className="signal">
      <MemoryCore passive mood={tired?"tired":"chat"} calm={tired} length={draft.length} busy={waiting} label="" inspire={()=>{}} />
      <span role="status">{waiting ? t("Thinking…","想一想…") : ending ? t("Anything worth keeping?","有什么值得留给以后吗？") : t("Take your time.","慢慢说。")}</span>
    </div>
    {failed && <p role="alert">{t("Couldn’t finish. Your text is still here.","没有完成，输入仍然保留。")}</p>}
    {ending ? <>
      <p className="fine">{t("Pick one of your messages, or let it go. Nothing saved yet.","只选你说过的一句，也可以就此结束。尚未保存。")}</p>
      <div className="chips">
        <button onClick={close}>{t("No, let it go","不用记，结束吧")}</button>
        <button onClick={()=>{end(false);select("");setEditing(false)}}>{t("Keep chatting","继续聊天")}</button>
      </div>
      <div className="excerpt-list">{turns.map(({user},i)=>
        <button key={i} aria-pressed={excerpt===user} onClick={()=>select(user)}>{user}</button>)}</div>
      {editing && <>
        <textarea aria-label={t("Your excerpt","选中的话")} rows={3} maxLength={1200} value={excerpt} onChange={e=>select(e.target.value)}/>
        <p className="fine">{t("Only this text goes to Anna for extraction (8+ characters). Preview uses quota. No APS write.","仅发送此段文字给 Anna 提取（至少 8 个字符）。预览消耗额度，不写入 APS。")}</p>
        {rows===null && <button className="button button-primary" disabled={excerpt.trim().length<8} onClick={preview}>
          {t("Preview memories","预览候选记忆")}
        </button>}
        {cost!==undefined && <p className="fine">Host · {cost.toFixed(6)}</p>}
        {rows?.length===0 && <p>{t("Nothing distinct to keep. You can leave it here.","没有提取到独立的记忆，可以就此结束。")}</p>}
        {rows?.map((row,i)=><article className="panel" key={i}>
          <strong>{row.title}</strong><p>{row.content}</p>
          <p>{t("Summary: ","摘要：")}{row.summary}</p>
          <p className="fine">{t("Only this candidate goes to APS cloud. AI access off. Review before confirming. Chat clears on transfer.","仅此候选进入 APS 云端，默认禁止 AI 读取，需另行审核确认。转入后清空聊天。")}</p>
          {selection && <div className="recall">
            <strong>{t("Did this change?","这条记忆有变化吗？")}</strong>
            <p>{selection.note.text}</p>
            <p>{t("Propose an update for review. The original stays unchanged until you confirm.", "提出更新，人工确认前不会改动原记忆。")}</p>
            <button onClick={()=>void queue(row,selection.ref)}>{t("Propose replacement","提议替换")}</button>
          </div>}
          <button className="button button-primary" onClick={()=>void queue(row)}>{t("Send to review","放入待审核")}</button>
        </article>)}
      </>}
    </> : <>
      <div className="composer">
        <textarea ref={input} aria-label={t("Message","聊天消息")} placeholder={t("Say what you feel…","随便聊聊…")} rows={2} value={draft} maxLength={1200} onChange={e=>write(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void submit()}}}/>
        <div className="tools">
          {turns.length>0 && <button disabled={!!draft.trim()} onClick={()=>{end(true);fail(false)}}>{t("Wrap up","结束聊天")}</button>}
          <button className="button button-primary" disabled={!draft.trim()} onClick={submit}>{t("Send","发送")}</button>
        </div>
      </div>
      <p className="fine">{t("Anna receives this message and up to two prior exchanges. Uses quota (sample: 0.041–0.126 Host units per turn, not a quote). Only a selected memory is included. Last six turns stay on screen only until you leave.","会将本条消息和最近两轮对话发送给 Anna，消耗额度（样本每轮约 0.041–0.126 Host 单位，非报价）。仅附带主动选中的记忆。仅临时显示最近六轮，离开页面即清空。")}</p>
    </>}
    <div ref={anchor}/>
  </fieldset>;
}
