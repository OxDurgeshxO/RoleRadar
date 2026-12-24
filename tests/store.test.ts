import test from "node:test";
import assert from "node:assert/strict";
import { fallbackStore, type FallbackAnalysisRecord } from "../src/lib/store";

// Fake Workers KV, exposed the way OpenNext exposes bindings on Cloudflare.
const kvData = new Map<string, string>();
const fakeKV = {
  get: async (k: string) => kvData.get(k) ?? null,
  put: async (k: string, v: string) => void kvData.set(k, v),
  delete: async (k: string) => void kvData.delete(k),
};
const CONTEXT = Symbol.for("__cloudflare-context__");
const g = globalThis as Record<symbol, unknown>;
const clearMemory = () => (fallbackStore as unknown as { records: Map<string, unknown> }).records.clear();

const record = (id: string, ms: number): FallbackAnalysisRecord => ({
  id,
  createdAt: new Date(ms),
  resumeText: "Python TypeScript engineer",
  resumeExcerpt: "Python TypeScript",
  extractedSkills: ["Python", "TypeScript"],
  targetRole: null,
  result: {} as FallbackAnalysisRecord["result"],
  topRole: "Backend Engineer",
  topScore: 80,
});

test("store: without KV it keeps records in memory (Node, tests, next dev)", async () => {
  delete g[CONTEXT];
  clearMemory();
  await fallbackStore.set(record("mem-1", 1000));
  assert.equal((await fallbackStore.get("mem-1"))?.topRole, "Backend Engineer");
  assert.equal(await fallbackStore.backend(), "memory");
  assert.equal(await fallbackStore.delete("mem-1"), true);
  assert.equal(await fallbackStore.get("mem-1"), undefined);
});

test("store: with KV another instance (empty memory) still finds the record", async () => {
  g[CONTEXT] = { env: { ANALYSES: fakeKV }, cf: {}, ctx: {} };
  try {
    clearMemory();
    await fallbackStore.set(record("kv-1", 2000));
    await fallbackStore.set(record("kv-2", 3000));
    clearMemory(); // simulate the next request landing on a different Worker instance

    const got = await fallbackStore.get("kv-1");
    assert.equal(got?.id, "kv-1");
    assert.ok(got?.createdAt instanceof Date, "createdAt is revived as a Date");
    assert.equal(got?.createdAt.getTime(), 2000);
    assert.equal(await fallbackStore.backend(), "cloudflare-kv");

    clearMemory();
    const many = await fallbackStore.getMany(["kv-1", "missing", "kv-2"]);
    assert.deepEqual(many.map((r) => r.id), ["kv-2", "kv-1"], "newest first, missing ids skipped");

    clearMemory();
    assert.equal(await fallbackStore.delete("kv-1"), true, "delete finds a record that is only in KV");
    assert.equal(await fallbackStore.get("kv-1"), undefined);
  } finally {
    delete g[CONTEXT];
  }
});

test("store: a failed KV write is reported and leaves no copy in memory", async () => {
  const put = async () => {
    throw new Error("KV put() limit exceeded for the day.");
  };
  g[CONTEXT] = { env: { ANALYSES: { ...fakeKV, put } }, cf: {}, ctx: {} };
  try {
    clearMemory();
    await assert.rejects(fallbackStore.set(record("kv-full", 4000)));
    assert.equal(fallbackStore.count(), 0);
  } finally {
    delete g[CONTEXT];
  }
});
