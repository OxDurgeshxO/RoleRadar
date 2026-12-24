import test from "node:test";
import assert from "node:assert/strict";
import { dailyLimitReached } from "../src/lib/rate-limit";

const CONTEXT = Symbol.for("__cloudflare-context__");
const g = globalThis as Record<symbol, unknown>;
const from = (ip: string) => new Request("http://localhost/api/analyze", { headers: { "cf-connecting-ip": ip } });

function useKV(kv: object) {
  g[CONTEXT] = { env: { ANALYSES: kv }, cf: {}, ctx: {} };
}

function memoryKV() {
  const data = new Map<string, string>();
  return {
    data,
    get: async (k: string) => data.get(k) ?? null,
    put: async (k: string, v: string) => void data.set(k, v),
  };
}

test("daily limit: the 21st analysis is refused, other visitors are not affected", async () => {
  const kv = memoryKV();
  useKV(kv);
  try {
    for (let i = 0; i < 20; i++) assert.equal(await dailyLimitReached(from("203.0.113.1")), null);
    assert.equal(await dailyLimitReached(from("203.0.113.1")), 20);
    assert.equal(await dailyLimitReached(from("203.0.113.2")), null);
    assert.ok([...kv.data.keys()].every((k) => !k.includes("203.0.113")), "the address itself is not stored");
  } finally {
    delete g[CONTEXT];
  }
});

test("daily limit: requests sent together are counted even while KV shows an old count", async () => {
  useKV({ get: async () => null, put: async () => {} });
  try {
    const all = await Promise.all(Array.from({ length: 30 }, () => dailyLimitReached(from("203.0.113.3"))));
    assert.equal(all.filter((r) => r === null).length, 20);
  } finally {
    delete g[CONTEXT];
  }
});

test("daily limit: a count from another instance is respected, and IPv6 counts per /64", async () => {
  const kv = memoryKV();
  useKV(kv);
  try {
    await dailyLimitReached(from("2001:db8:1:2:aaaa::1"));
    const [key] = kv.data.keys();
    kv.data.set(key, "20");
    assert.equal(await dailyLimitReached(from("2001:db8:1:2:bbbb:1:2:3")), 20);
    assert.equal(await dailyLimitReached(from("2001:db8:1:3::1")), null);
  } finally {
    delete g[CONTEXT];
  }
});

test("daily limit: a KV failure does not block the visitor, and 0 turns the limit off", async () => {
  const fail = async () => {
    throw new Error("KV is down");
  };
  useKV({ get: fail, put: fail });
  try {
    assert.equal(await dailyLimitReached(from("203.0.113.4")), null);
    process.env.DAILY_ANALYSIS_LIMIT = "0";
    useKV({ get: async () => "999", put: async () => {} });
    assert.equal(await dailyLimitReached(from("203.0.113.5")), null);
  } finally {
    delete process.env.DAILY_ANALYSIS_LIMIT;
    delete g[CONTEXT];
  }
});
