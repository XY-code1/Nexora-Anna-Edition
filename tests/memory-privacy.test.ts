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
