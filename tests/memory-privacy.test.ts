import { afterEach, expect, it, vi } from "vitest";
import { access, addCandidates, context, deleteAll, exportAll, extractAndSave, list, transition } from "../app/services/memory-api";

function setup() {
  let data: unknown;
  let revision = 0;
  const storage = {
    get: vi.fn(async () => ({ exists: data !== undefined, value: structuredClone(data), etag: data === undefined ? undefined : String(revision) })),
    set: vi.fn(async ({ value, if_match }: { value: unknown; if_match?: string }) => {
      if (if_match !== undefined && (data === undefined || if_match !== String(revision))) throw { status: 412 };
      data = structuredClone(value); revision++;
    }),
    delete: vi.fn(async () => { data = undefined; }),
  };
  const complete = vi.fn();
  vi.stubGlobal("window", { anna: { storage, llm: { complete } } });
  return { storage, complete };
}

afterEach(() => vi.unstubAllGlobals());

it("stores structured candidates without storing the submitted conversation", async () => {
  const { storage, complete } = setup();
  complete.mockResolvedValue({ content: { text: JSON.stringify({ candidates: [{ title: "Python", content: "Python private-keyword", summary: "Python summary" }] }) } });
  await extractAndSave("Synthetic conversation marker ALICE-ONLY-INPUT");
  expect(JSON.stringify(storage.set.mock.calls)).not.toContain("ALICE-ONLY-INPUT");
  expect(await list()).toEqual([expect.objectContaining({ status: "candidate", aiAccess: "denied" })]);
});

it("enforces all disclosure levels and does not match summary-only using hidden text", async () => {
  setup();
  await addCandidates(Array.from({length: 3}, () => ({ title: "Python", content: "Python privatekeyword", summary: "Python summary" })));
  const [record, rejected] = await list();
  await transition(rejected.id, "reject");
  expect(await context("Python")).toEqual([]);
  await transition(record.id, "confirm");
  expect(await context("Python")).toEqual([]);
  await access(record.id, "summary-only");
  expect(await context("privatekeyword")).toEqual([]);
  expect(await context("Python")).toEqual([{ memoryId: record.id, text: "Python summary", disclosure: "summary" }]);
  await access(record.id, "allowed");
  expect(await context("Python")).toEqual([{ memoryId: record.id, text: "Python privatekeyword", disclosure: "full" }]);
  expect(JSON.parse(await exportAll()).memories.map((m: { id: string }) => m.id)).not.toContain(rejected.id);
});

it("rejects an in-flight extraction after deletion instead of restoring data", async () => {
  const { complete, storage } = setup();
  await addCandidates([{title:"Old", content:"Old content", summary:"Old summary"}]);
  complete.mockImplementation(async () => {
    await deleteAll();
    return { content: { text: '{"candidates":[{"title":"New","content":"New content","summary":"New summary"}]}' } };
  });
  await expect(extractAndSave("Synthetic input")).rejects.toThrow();
  storage.set.mockClear();
  expect(await list()).toEqual([]);
  expect(await context("Old")).toEqual([]);
  expect(storage.set).not.toHaveBeenCalled();
});

it("finds authorized summaries when English terms touch Chinese characters", async () => {
  setup();
  await addCandidates([{title:"学习目标", content:"用户正在学习Python", summary:"用户有Python学习计划"}]);
  const [record] = await list();
  await transition(record.id, "confirm");
  await access(record.id, "summary-only");
  expect(await context("Python AI Agent 技术说明")).toEqual([
    {memoryId:record.id,text:"用户有Python学习计划",disclosure:"summary"},
  ]);
});
import {insight,ChangedAccess} from "../app/services/insight";
it("sends just the selected authorized summary, not search terms or other matches",async()=>{
 const {complete}=setup()
 complete.mockResolvedValue({content:{text:"Try a small exercise."}})
 await addCandidates(["alpha","beta"].map(name=>({title:name,content:"hidden detail",summary:"Python "+name})))
 for(const item of await list()){await transition(item.id,"confirm");await access(item.id,"summary-only")}
 const [one,two]=await context("Python")
 await insight("Python privateQuery",one,"discover",false)
 const sent=JSON.stringify(complete.mock.calls)
 expect(sent).toContain(one.text)
 for(const excluded of [two.text,"hidden detail","privateQuery",one.memoryId])expect(sent).not.toContain(excluded)
 expect(await exportAll()).not.toContain("Try a small exercise.")
})
it("blocks model calls after access is revoked or data deleted",async()=>{
 const {complete}=setup()
 await addCandidates([{title:"Goal",content:"Python lessons",summary:"Python"}])
 const [item]=await list()
 await transition(item.id,"confirm");await access(item.id,"allowed")
 const [preview]=await context("Python")
 await access(item.id,"denied")
 await expect(insight("Python",preview,"tiny",true)).rejects.toBeInstanceOf(ChangedAccess)
 await deleteAll()
 await expect(insight("Python",preview,"plan",false)).rejects.toBeInstanceOf(ChangedAccess)
 expect(complete).not.toHaveBeenCalled()
})
it("rechecks the note on follow-up and never persists the exchange",async()=>{
 const {complete}=setup()
 complete.mockResolvedValue({content:{text:"Synthetic reply"}})
 await addCandidates([{title:"Goal",content:"Python hidden",summary:"Python"}])
 const [item]=await list()
 await transition(item.id,"confirm");await access(item.id,"summary-only")
 const [note]=await context("Python")
 const turn={previous:"Previous suggestion",question:"Give an example"}
 await insight("Python",note,"plan",false,turn)
 expect(complete.mock.calls[0][0].messages.slice(-2)).toEqual([{role:"assistant",content:turn.previous},{role:"user",content:turn.question}])
 expect(JSON.stringify(complete.mock.calls)).not.toContain("hidden")
 expect(await exportAll()).not.toMatch(/Previous suggestion|Give an example|Synthetic reply/)
 await access(item.id,"denied")
 await expect(insight("Python",note,"plan",false,turn)).rejects.toBeInstanceOf(ChangedAccess)
 expect(complete).toHaveBeenCalledTimes(1)
})
it("limits tired suggestions and sends just the explicitly referenced reply",async()=>{
 const {complete}=setup()
 complete.mockResolvedValue({content:{text:"One small step"},_meta:{quotaConsumed:0.08}})
 await addCandidates([{title:"Goal",content:"Python withheld",summary:"Python"}])
 const [m]=await list()
 await transition(m.id,"confirm");await access(m.id,"summary-only")
 const [note]=await context("Python")
 const r=await insight("Python",note,"plan",false,{previous:"Selected plan",question:"Recall step 3"},"tired")
 expect(r.quota).toBe(0.08)
 const request=complete.mock.calls[0][0]
 expect(request.maxTokens).toBeLessThan(350)
 expect(request.messages[0].content).toContain("60 seconds")
 expect(request.messages[0].content).toContain("Stay inside this chat")
 expect(request.messages[0].content).toContain("no follow-up question or homework")
 expect(request.messages.slice(1)).toEqual([{role:"user",content:JSON.stringify({note:"Python"})},{role:"assistant",content:"Selected plan"},{role:"user",content:"Recall step 3"}])
 expect(await exportAll()).not.toMatch(/Selected plan|Recall step 3|One small step/)
})
import {homeTopics} from "../domain/permissions";
it("topic cards exclude private fields and unapproved records",async()=>{
 setup()
 await addCandidates(["one","two","three","four","five"].map(x=>({title:"hidden",content:"private "+x,summary:"Python "+x})))
 const [one,two,three,four]=await list()
 for(const m of [one,two,three])await transition(m.id,"confirm")
 await transition(four.id,"reject")
 await access(one.id,"summary-only");await access(two.id,"allowed")
 const rows=await list()
 const tiles=homeTopics(rows)
 expect(tiles.map(x=>x.label).sort()).toEqual(["Python one","private two"])
 expect(homeTopics(rows.map(m=>({...m,aiAccess:"bad" as never})))).toEqual([])
 expect(homeTopics(rows.filter(m=>m.status!=="confirmed").map(m=>({...m,aiAccess:"allowed"})))).toEqual([])
})
it("audits a single selected ID with no model call and blocks stale topic references",async()=>{
 const {complete}=setup()
 await addCandidates([1,2].map(i=>({title:"Hidden",content:"Python detail",summary:"Python "+i})))
 for(const m of await list()){await transition(m.id,"confirm");await access(m.id,"summary-only")}
 const [{ref}]=homeTopics(await list())
 const notes=await context(ref)
 expect(notes).toHaveLength(1)
 expect(notes[0].memoryId).toBe(ref.memoryId)
 expect(JSON.parse(await exportAll()).audit.at(-1).details.returnedIds).toEqual([ref.memoryId])
 expect(complete).not.toHaveBeenCalled()
 await access(ref.memoryId,"allowed")
 expect(await context(ref)).toEqual([])
 await expect(insight(ref,notes[0],"tiny",false)).rejects.toBeInstanceOf(ChangedAccess)
 await access(ref.memoryId,"denied")
 expect(await context(ref)).toEqual([])
 expect(complete).not.toHaveBeenCalled()
})

it("retains the simplified scope across alternatives without replaying a thread",async()=>{
 const {complete}=setup()
 complete.mockResolvedValue({content:{text:"Example"}})
 await addCandidates([{title:"Private",content:"Hidden",summary:"Python"}])
 const [m]=await list()
 await transition(m.id,"confirm"); await access(m.id,"summary-only")
 const [note]=await context("Python")
 await insight("Python",note,"tiny",false,{previous:"Only this",question:"Alternative",action:"another",simple:true},"focused")
 const {messages}=complete.mock.calls[0][0]
 expect(messages[0].content).toContain("30 seconds")
 expect(messages[0].content).not.toContain("15 minutes")
 expect(messages).toHaveLength(4)
 expect(JSON.stringify(messages)).not.toContain("Hidden")
 await insight("Python",note,"company",true,undefined,"tired")
 expect(complete.mock.calls[1][0].messages[0].content).toContain("Companionship only")
 expect(complete.mock.calls[1][0].messages[0].content).not.toContain("tiny illustration")
 await access(m.id,"denied")
 await expect(insight("Python",note,"company",true)).rejects.toBeInstanceOf(ChangedAccess)
 expect(complete).toHaveBeenCalledTimes(2)
})

it("rejects echoed request envelopes without exposing the payload",async()=>{
 const {checkReply}=await import("../app/services/insight")
 expect(()=>checkReply('{"note":"private","result":92}')).toThrow("Unusable model reply")
 expect(()=>checkReply('```json\n{"task":"private"}\n```')).toThrow()
 expect(checkReply(" 0.85 * 100 → 85 ")).toBe("0.85 * 100 → 85")
})

import { converse, previewExcerpt } from "../app/services/chat";
it("limits live chat to two prior exchanges and never touches APS",async()=>{
 const {complete,storage}=setup()
 complete.mockResolvedValue({content:{text:"A quiet evening."},_meta:{quotaConsumed:.04}})
 const history=["expired","second","third"].map(user=>({user,reply:user+" response"}))
 const result=await converse(history,"Today was tiring.",false,true)
 expect(result.quota).toBe(.04)
 expect(complete.mock.calls[0][0].messages.slice(1).map((m:{content:string})=>m.content)).toEqual([
 "second","second response","third","third response","Today was tiring."])
 expect(storage.get).not.toHaveBeenCalled()
 expect(storage.set).not.toHaveBeenCalled()
})
it("previews only edited words; separate handoff creates a private candidate",async()=>{
 const {complete,storage}=setup()
 const edited="I prefer short examples for synthetic Python lessons."
 const row={title:"Learning preference",content:"Prefers brief Python examples",summary:"Brief examples"}
 complete.mockResolvedValue({content:{text:JSON.stringify({candidates:[row,{...row,content:edited}]})}})
 const candidates=await previewExcerpt(edited,()=>{})
 expect(complete.mock.calls[0][0].messages.slice(1)).toEqual([{role:"user",content:edited}])
 expect(candidates).toEqual([row])
 expect(storage.set).not.toHaveBeenCalled()
 await addCandidates(candidates)
 const [item]=await list()
 expect(item).toMatchObject({status:"candidate",aiAccess:"denied"})
 expect(await context("Python")).toEqual([])
 expect(await exportAll()).not.toContain(edited)
})
it("does not write on invalid preview or empty chat",async()=>{
 const {complete,storage}=setup()
 await expect(converse([]," ",false,false)).rejects.toThrow()
 expect(complete).not.toHaveBeenCalled()
 complete.mockResolvedValue({content:{text:"bad JSON"}})
 await expect(previewExcerpt("Synthetic message",()=>{})).rejects.toThrow()
 expect(storage.set).not.toHaveBeenCalled()
})

import {previewSelection} from "../app/services/chat";
import {proposeUpdate,confirmUpdate} from "../app/services/memory-api";
async function linkedFixture(){
 const env=setup()
 env.complete.mockResolvedValue({content:{text:"Brief examples"}})
 await addCandidates([{title:"Hidden name",content:"Private phrase",summary:"Python 2027"}])
 const [m]=await list()
 await transition(m.id,"confirm");await access(m.id,"summary-only")
 const [topic]=homeTopics(await list())
 const link=await previewSelection(topic.ref)
 return {...env,link}
}
const replacement={title:"Updated goal",content:"Study Python for a 2028 project",summary:"Python 2028"}
it("uses just the selected summary and blocks stale or detached history",async()=>{
 const {complete,link}=await linkedFixture()
 const turn=await converse([],"My goal?",false,false,link)
 expect(JSON.stringify(complete.mock.calls)).toContain("Python 2027")
 expect(JSON.stringify(complete.mock.calls)).not.toMatch(/Hidden name|Private phrase/)
 await expect(converse([turn],"more",false,false)).rejects.toBeInstanceOf(ChangedAccess)
 await access(link.ref.memoryId,"denied")
 await expect(converse([turn],"more",false,false,link)).rejects.toBeInstanceOf(ChangedAccess)
 expect(complete).toHaveBeenCalledTimes(1)
})
it("rejecting an update leaves original and access untouched",async()=>{
 const {link}=await linkedFixture()
 const before=(await list())[0]
 const s=await proposeUpdate(link.ref,replacement)
 const proposal=s.memories[1]
 expect(proposal).toMatchObject({status:"candidate",aiAccess:"denied"})
 await expect(transition(proposal.id,"confirm")).rejects.toThrow()
 await transition(proposal.id,"reject")
 expect((await list())[0]).toEqual(before)
})
it("replacement requires explicit approval, keeps identity, resets access and invalidates old sessions",async()=>{
 const {link}=await linkedFixture()
 const s=await proposeUpdate(link.ref,replacement)
 const p=s.memories[1]
 const next=await confirmUpdate(p.id,p.revision,replacement)
 expect(next.memories).toHaveLength(1)
 expect(next.memories[0]).toMatchObject({...replacement,id:link.ref.memoryId,status:"confirmed",aiAccess:"denied"})
 expect(next.audit.some(a=>a.action==="memory.updated")).toBe(true)
 expect(homeTopics(await list())).toEqual([])
 await expect(previewSelection(link.ref)).rejects.toBeInstanceOf(ChangedAccess)
 await access(link.ref.memoryId,"summary-only")
 const fresh=await previewSelection(homeTopics(await list())[0].ref)
 expect(fresh.note.text).toBe("Python 2028")
})
it("refuses a stale proposal after a change in another session",async()=>{
 const {link}=await linkedFixture()
 const p=(await proposeUpdate(link.ref,replacement)).memories[1]
 await access(link.ref.memoryId,"allowed")
 await expect(confirmUpdate(p.id,p.revision,replacement)).rejects.toThrow()
 expect((await list())[0].summary).toBe("Python 2027")
})

import {prepareRead} from "../app/services/chat";
it("overlaps the read with typing but still requires an audited conditional write",async()=>{
 const {storage,link}=await linkedFixture()
 storage.get.mockClear();storage.set.mockClear()
 prepareRead(link);prepareRead(link)
 expect(storage.get).toHaveBeenCalledTimes(1)
 expect(storage.set).not.toHaveBeenCalled()
 await converse([],"What year?",false,false,link)
 expect(storage.get).toHaveBeenCalledTimes(1)
 expect(storage.set).toHaveBeenCalledWith(expect.objectContaining({if_match:expect.any(String)}))
 expect((storage.set.mock.calls[0][0].value as {audit:{action:string}[]}).audit.at(-1)?.action).toBe("context.read")
})
it.each(["revoke","delete"])("blocks stale prefetched access after %s",async mode=>{
 const {complete,link}=await linkedFixture()
 prepareRead(link)
 if(mode==="delete") await deleteAll()
 else await access(link.ref.memoryId,"denied")
 await expect(converse([],"What year?",false,false,link)).rejects.toBeInstanceOf(ChangedAccess)
 expect(complete).not.toHaveBeenCalled()
 if(mode==="delete") expect(await list()).toEqual([])
})
