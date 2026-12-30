import type { AuditEvent, Memory } from "../../domain/memory";

export interface StoreData { schemaVersion: 1; memories: Memory[]; audit: AuditEvent[]; }

const key = { key: "nexora-memory/v1/store", scope: "app" as const };
const empty = (): StoreData => ({ schemaVersion: 1, memories: [], audit: [] });
let preview = empty();
const snapshots = new WeakMap<StoreData, { exists: boolean; etag?: string }>();

export const conflictMessage = "这条记忆已在其他窗口中发生变化，请刷新后重新确认。";
export class StorageConflict extends Error {
  constructor() { super(conflictMessage); }
}
async function conditional(action: () => Promise<unknown>) {
  try { await action(); }
  catch (error) {
    const e = error as { code?: unknown; status?: unknown; message?: unknown } | null;
    if (e?.code === -32023 || e?.code === "PRECONDITION_FAILED" || e?.status === 412 ||
        (typeof e?.message === "string" && /precondition.failed|if_match mismatch/i.test(e.message))) {
      throw new StorageConflict();
    }
    throw error;
  }
}

export async function loadStore(): Promise<StoreData> {
  if (!window.anna) return structuredClone(preview);
  const result = await window.anna.storage.get(key);
  const data = result.exists ? structuredClone(validate(result.value)) : empty();
  snapshots.set(data, { exists: result.exists, etag: result.etag });
  return data;
}

export async function saveStore(data: StoreData) {
  validate(data);
  if (!window.anna) { preview = structuredClone(data); return; }
  const version = snapshots.get(data);
  if (!version || (version.exists && !version.etag)) throw new StorageConflict();
  const storage = window.anna.storage;
  await conditional(() => storage.set({ ...key, value: data, ...(version.etag ? { if_match: version.etag } : {}) }));
  snapshots.delete(data);
}

export async function deleteAll() {
  if (!window.anna) { preview = empty(); return; }
  const version = snapshots.get(await loadStore());
  if (!version?.exists) return;
  if (!version.etag) throw new StorageConflict();
  const storage = window.anna.storage;
  await conditional(() => storage.delete({ ...key, if_match: version.etag }));
}

export function exportJson(data: StoreData) { return JSON.stringify(data, null, 2); }

function validate(value: unknown): StoreData {
  const data = value as Partial<StoreData> | null;
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.memories) || !Array.isArray(data.audit)) {
    throw new Error("Invalid APS store payload");
  }
  return data as StoreData;
}
