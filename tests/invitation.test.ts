import { expect, it } from "vitest";
import { invitation, sharedThread } from "../app/ui/invitation";
import { homeTopics } from "../domain/permissions";
import { createCandidate, confirm, setAccess } from "../domain/lifecycle";
const en = (text: string) => text;
const zh = (_: string, text: string) => text;
it("adapts invitations to energy and interface language without changing the excerpt", () => {
  const label = "用户有Python学习计划及2027年的AI项目目标。";
  expect(invitation(label, "tired", en)).toContain("then rest");
  expect(invitation(label, "focused", zh)).toContain("练习");
  expect(invitation(label, "curious", en)).toContain("Python");
  expect(invitation(label, "chat", zh)).toContain("变化");
});
it("does not infer an invitation from a hidden title or full text", () => {
  const record = confirm(
    createCandidate({
      title: "Python",
      content: "Secret project",
      summary: "A new idea",
    }),
  );
  expect(homeTopics([record])).toEqual([]);
  const [topic] = homeTopics([setAccess(record, "summary-only")]);
  expect(invitation(topic.label, "curious", en)).toBe(
    "What if you tried this idea?",
  );
  expect(JSON.stringify(topic)).not.toMatch(/Python|Secret/);
});

it("links independent visible excerpts without including withheld content", () => {
  const make = (summary: string) => confirm(createCandidate({
    title: "Secret", content: "Hidden Python detail", summary,
  }));
  const a = setAccess(make("Python basics"), "summary-only");
  const b = make("Python loops");
  expect(sharedThread(homeTopics([a,b]))).toBeUndefined();
  expect(sharedThread(homeTopics([a,setAccess(make("Music"),"summary-only")]))).toBeUndefined();
  const link = sharedThread(homeTopics([a,setAccess(b,"summary-only")]));
  expect(link?.word).toBe("Python");
  expect(JSON.stringify(link)).not.toMatch(/Hidden|Secret/);
  expect(sharedThread(homeTopics([a,a]))).toBeUndefined();
});
it("recognizes a common Chinese topic in separate summaries", () => {
  const topics = ["周末摄影", "旅行摄影"].map(summary =>
    setAccess(confirm(createCandidate({title:"Photo", content:"Private", summary})), "summary-only"));
  expect(sharedThread(homeTopics(topics))?.word).toBe("摄影");
});

it("suggests a cross-language theme only from independently visible excerpts",()=>{
 const [a,b]=["Weekend camera walk","周末拍照"].map(summary=>
   setAccess(confirm(createCandidate({title:"Hidden",content:"Secret",summary})),"summary-only"))
 expect(sharedThread(homeTopics([a,b]))?.concept?.zh).toBe("摄影")
 expect(sharedThread(homeTopics([a,setAccess(b,"denied")]))).toBeUndefined()
})
