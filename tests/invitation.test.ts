import { expect, it } from "vitest";
import { invitation } from "../app/ui/invitation";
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
