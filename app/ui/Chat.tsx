import { useEffect, useRef, useState } from "react";
import type { CandidateDraft } from "../../domain/memory";
import { converse, previewExcerpt, type Exchange } from "../services/chat";
import { MemoryCore } from "./MemoryCore";

type Props = {
  t: (en:string, zh:string) => string;
  tired: boolean;
  close: () => void;
  queue: (candidate: CandidateDraft) => Promise<boolean>;
};

export function Chat({t,tired,close,queue}: Props) {
  const [turns,setTurns] = useState<Exchange[]>([]);
  const [draft,write] = useState("");
  const [ending,end] = useState(false);
  const [excerpt,edit] = useState("");
  const [editing,setEditing] = useState(false);
  const [rows,show] = useState<CandidateDraft[] | null>(null);
  const [cost,meter] = useState<number>();
  const [waiting,wait] = useState(false);
  const [failed,fail] = useState(false);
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
    wait(true); fail(false);
    try {
      const next = await converse(turns,draft,t("en","zh")==="zh",tired);
      setTurns([...turns.slice(-5),next]); write("");
      requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));
    } catch {fail(true)} finally {wait(false)}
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
    {!turns.length && <h2>{tired ? t("No need to fix anything.","不用急着解决什么。") : t("What’s been on your mind?","最近在想什么？")}</h2>}
    {turns.map(({user,reply,quota},i)=><div key={i}>
      <p className="bubble">{user}</p>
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
      <p className="fine">{t("Anna receives this message and up to two prior exchanges. Uses quota (sample: 0.041–0.067 Host units per turn, not a quote). No memory library access. Last six turns stay on screen only until you leave.","会将本条消息和最近两轮对话发送给 Anna，消耗额度（样本每轮约 0.041–0.067 Host 单位，非报价）。不读取记忆库。仅临时显示最近六轮，离开页面即清空。")}</p>
    </>}
    <div ref={anchor}/>
  </fieldset>;
}
