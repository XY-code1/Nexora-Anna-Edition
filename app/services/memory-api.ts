import { extractCandidates, type ExtractionMetrics } from "./anna-llm";
import {audit,confirm,createCandidate,editCandidate,reject,setAccess} from "../../domain/lifecycle"; import {buildMinimumContext,type TopicRef} from "../../domain/permissions"; import type {AccessLevel,CandidateDraft} from "../../domain/memory"; import {deleteAll,exportJson,loadStore,saveStore, StorageConflict} from "./anna-storage";

export async function list(){return (await loadStore()).memories;}
export async function addCandidates(ds:CandidateDraft[], snapshot?:Awaited<ReturnType<typeof loadStore>>){if(!ds.length)return;const s=snapshot??await loadStore(); for(const d of ds){const m=createCandidate(d);s.memories.push(m);s.audit.push(audit(m.id,"candidate.created","system"));} await saveStore(s);return s;}
export async function extractAndSave(conversation:string,onMetrics?:(metrics:ExtractionMetrics)=>void,onCreated?:(ids:string[])=>void){const snapshot=await loadStore();const drafts=await extractCandidates(conversation,onMetrics);const saved=await addCandidates(drafts,snapshot);onCreated?.(saved?saved.memories.slice(-drafts.length).map(m=>m.id):[]);return drafts;}
export async function transition(id:string,action:"confirm"|"reject",patch?:Partial<CandidateDraft>, expectedRevision?:number){const s=await loadStore();const i=s.memories.findIndex(m=>m.id===id);if(i<0)throw Error("Not found");let m=s.memories[i];if(expectedRevision!==undefined && m.revision!==expectedRevision) throw new StorageConflict();if(m.replaces && action==="confirm") throw new Error("Explicit replacement required");if(patch)m=editCandidate(m,patch);m=action==="confirm"?confirm(m):reject(m);s.memories[i]=m;s.audit.push(audit(id,`memory.${action}ed`,"user"));await saveStore(s);return s;}
export async function access(id:string,level:AccessLevel,expectedRevision?:number){const s=await loadStore();const i=s.memories.findIndex(m=>m.id===id);if(i<0)throw Error("Not found");if(expectedRevision!==undefined && s.memories[i].revision!==expectedRevision) throw new StorageConflict();s.memories[i]=setAccess(s.memories[i],level);s.audit.push(audit(id,"access.changed","user",{level}));await saveStore(s);return s;}
export async function context(task:string|TopicRef, snapshot?:Awaited<ReturnType<typeof loadStore>>){const s=snapshot??await loadStore();const result=buildMinimumContext(s.memories,task);if(!s.memories.length)return result;s.audit.push(audit("context","context.read","system",{taskLength:typeof task==="string"?task.length:0,source:typeof task==="string"?"search":"topic",returnedIds:result.map(x=>x.memoryId)}));await saveStore(s);return result;}
export async function exportAll(){const s=await loadStore();return exportJson({...s,memories:s.memories.filter(m=>m.status==="confirmed"||m.status==="candidate").map(({id,title,content,summary,status,aiAccess,createdAt,updatedAt,source,revision,confirmedAt})=>({id,title,content,summary,status,aiAccess,createdAt,updatedAt,source,revision,confirmedAt}))})} export {deleteAll};

export async function proposeUpdate(target: TopicRef, draft: CandidateDraft) {
  const s = await loadStore();
  if (!buildMinimumContext(s.memories,target).length) throw new StorageConflict();
  const candidate = createCandidate({title:draft.title,content:draft.content,summary:draft.summary});
  candidate.replaces = {memoryId:target.memoryId,revision:target.revision};
  s.memories.push(candidate);
  s.audit.push(audit(candidate.id,"candidate.created","user",{replaces:target.memoryId,revision:target.revision}));
  await saveStore(s);
  return s;
}

export async function confirmUpdate(id:string, revision:number, draft:CandidateDraft) {
  const s = await loadStore();
  const proposal = s.memories.find(m=>m.id===id);
  if (!proposal?.replaces || proposal.status!=="candidate" || proposal.revision!==revision ||
      !buildMinimumContext(s.memories,proposal.replaces).length) throw new StorageConflict();
  const old = s.memories.find(m=>m.id===proposal.replaces!.memoryId)!;
  const {title,content,summary} = draft;
  if (![title,content,summary].every(v=>typeof v==="string" && v.trim())) throw Error("Incomplete replacement");
  const reviewed = confirm(editCandidate(proposal,{title,content,summary}));
  Object.assign(old,{title,content,summary,updatedAt:reviewed.updatedAt,confirmedAt:reviewed.confirmedAt,
    aiAccess:"denied",revision:old.revision+1});
  s.memories=s.memories.filter(m=>m.id!==id);
  s.audit.push(audit(id,"memory.confirmed","user",{target:old.id}),
    audit(old.id,"memory.updated","user",{proposal:id,revision:old.revision}),
    audit(old.id,"access.changed","user",{level:"denied"}));
  await saveStore(s);
  return s;
}
