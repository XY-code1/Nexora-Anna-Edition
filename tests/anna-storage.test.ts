import { afterEach, expect, it, vi } from "vitest";
import { StorageConflict, deleteAll, loadStore, saveStore } from "../app/services/anna-storage";

afterEach(() => vi.unstubAllGlobals());

function host(etag: string | undefined = "v1", exists = true) {
  const get = vi.fn().mockResolvedValue({ etag, exists, value: { schemaVersion: 1, memories: [], audit: [] } });
  const set = vi.fn().mockResolvedValue({});
  const remove = vi.fn().mockResolvedValue({});
  vi.stubGlobal("window", { anna: { storage: { get, set, delete: remove } } });
  return { get, set, remove };
}

it("writes with the version read from APS and requires a fresh read after save", async () => {
  const { set } = host();
  const data = await loadStore();
  await saveStore(data);
  expect(set).toHaveBeenCalledWith(expect.objectContaining({ scope: "app", if_match: "v1" }));
  await expect(saveStore(data)).rejects.toThrow();
  expect(set).toHaveBeenCalledTimes(1);
});

it("propagates a stale write failure without retry or overwrite", async () => {
  const { set } = host();
  const error = new Error("precondition failed");
  set.mockRejectedValueOnce(error);
  const data = await loadStore();
  await expect(saveStore(data)).rejects.toBeInstanceOf(StorageConflict);
  expect(set).toHaveBeenCalledTimes(1);
});

it("uses the read ETag for delete and propagates conflicts", async () => {
  const { remove } = host();
  remove.mockRejectedValueOnce(new Error("precondition failed"));
  await expect(deleteAll()).rejects.toBeInstanceOf(StorageConflict);
  expect(remove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ scope: "app", if_match: "v1" }));
});

it("does not write or delete an existing value without an ETag", async () => {
  const { get, set, remove } = host();
  get.mockResolvedValue({ exists: true, value: { schemaVersion: 1, memories: [], audit: [] } });
  await expect(saveStore(await loadStore())).rejects.toThrow();
  await expect(deleteAll()).rejects.toThrow();
  expect(set).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});
