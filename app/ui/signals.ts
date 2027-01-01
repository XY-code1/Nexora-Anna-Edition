import type { AuditEvent } from "../../domain/memory";
import type { homeTopics } from "../../domain/permissions";

type Topics = ReturnType<typeof homeTopics>;
const segmenter = new Intl.Segmenter("zh", {granularity:"word"});
const skip = new Set("not now was just new should also into then long term build using develop doing does did any only please give show tell get will more make first next last they them here there the and for user has are was how can but what where when from with this that have about would could should learning project plan goal want help please year some tell like your need time 用户 学习 计划 项目 目标 什么 如何 可以 我的 一个".split(" "));
function words(text:string) {
  const parts = [...segmenter.segment(text.normalize("NFKC").toLowerCase())];
  return new Set(parts.filter(x=>x.isWordLike).map(x=>x.segment)
    .filter(w=>!skip.has(w) && (/^[a-z]{3,}$/.test(w) || w==="ai" || /^\p{Script=Han}{2,}$/u.test(w))));
}

const themes = [
  /摄影|拍照|相机|\b(camera|photography|photos?)\b/i,
  /编程|写代码|\b(programming|coding|python|javascript)\b/i,
  /音乐|爵士|钢琴|\b(music|piano|jazz)\b/i,
  /慢跑|跑步|马拉松|\b(running|jogging|marathon)\b/i,
];

// Only work with the same owner-facing excerpts as the home screen.
export function recommend(draft:string, topics:Topics) {
  const query=words(draft);
  if (!query.size) return [];
  return topics.flatMap(topic=>{
    const overlap=[...words(topic.label)].filter(x=>query.has(x));
    const related=themes.some(re=>re.test(draft)&&re.test(topic.label))
      && !(/\bpython\b/i.test(draft) && /\bjavascript\b/i.test(topic.label))
      && !(/\bjavascript\b/i.test(draft) && /\bpython\b/i.test(topic.label));
    const score=overlap.length*4 + Number(related);
    overlap.sort((a,b)=>b.length-a.length);
    return score ? [{topic,score,match:overlap[0]}] : [];
  }).sort((a,b)=>b.score-a.score).slice(0,2);
}

export function possibleChange(note:string, message:string) {
  if (/[?？]|\b(if|might|maybe|perhaps|suppose|could|not changing)\b|如果|假设|可能|不变|没改/i.test(message)) return false;
  const oldYears=note.match(/20\d{2}/g)??[];
  const target=message.match(/(?:to|now|for|改为|改到|调整到|推迟到|提前到)\s*(20\d{2})/i)?.[1];
  if (target && oldYears.length)
    return !oldYears.some(y=>y===target) && /\b(now|changed|moved|instead|shifted|postponed)\b|改为|改到|调整到|推迟到|提前到/i.test(message)
      && (oldYears.some(y=>message.includes(y)) || [...words(note)].some(w=>words(message).has(w)));
  const query=words(message);
  return /\b(i now prefer|i no longer|i switched|i renamed)\b|我现在更喜欢|我不再|我改用|我改名/i.test(message)
    && [...words(note)].some(w=>query.has(w));
}

export function milestones(events:AuditEvent[],id:string) {
  return events.filter(e=>e.memoryId===id && e.actor==="user" &&
    (e.action==="memory.confirmed" || e.action==="memory.updated"))
    .map(({id,at,action})=>({id,at,updated:action==="memory.updated"}));
}

// Search only visible user messages, never model replies or storage.
// The suggestion is inert until the owner inserts it into an editable draft.
export function earlierLine(draft:string, turns:readonly {user:string}[]) {
  if (turns.length<3 || draft.includes("“") ||
      !/\b(what|which|recall|remember|remind)\b|什么|之前|还记得|哪[个次]|多少/i.test(draft)) return;
  const keys=(s:string)=>words(s.replace(/\b(re)?name[d]?\b/gi,"name").replace(/改名|叫做|名字/g," 名称 "));
  const query=keys(draft);
  for (const [i,turn] of turns.slice(-6).reverse().entries()) {
    if(turn.user.includes("“")) continue;
    for(const line of turn.user.split(/(?<!\d)\.|\.(?!\d)|[。!?！？\n]/).reverse()) {
      const text=line.trim();
      if(!text || text.length>120 || /^((list|reply|return|give|show|summarize|answer|print|what|which|how|why|can|did|if)\b|什么|请列出|只回答|请回答|仅输出|列出|输出)/i.test(text)) continue;
      const common=[...keys(text)].filter(k=>query.has(k) && !["test","display","real","actual","previous","current","before","earlier","remember","recall","remind","之前","多少","还记得"].includes(k));
      if(!common.length) continue;
      if(i<2 || draft.length+text.length>1150) return;
      return text;
    }
  }
}
