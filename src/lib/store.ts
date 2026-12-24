// Fallback analysis store, used when the database is unavailable.
// Enables RoleRadar to function in zero-database environments
// (local offline dev, preview deployments, Docker without Postgres, Cloudflare Workers).
//
// Two layers:
// - An in-memory LRU map per server instance (always on, fast).
// - Cloudflare KV (binding ANALYSES), when running on Workers. Workers spread requests
//   over many instances, so memory alone loses results between /api/analyze and
//   /results/[id]. KV makes them visible to every instance.

import type { AnalysisReport } from "./types";

export interface FallbackAnalysisRecord {
  id: string;
  createdAt: Date;
  resumeText: string;
  resumeExcerpt: string;
  extractedSkills: string[];
  targetRole: string | null;
  result: AnalysisReport;
  topRole: string;
  topScore: number;
}

/** The subset of the Workers KV API this store uses. */
interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

const KV_PREFIX = "analysis:";
// 30 days. The upload form and the history page tell visitors this, so change them together.
const KV_TTL_SECONDS = 60 * 60 * 24 * 30;

/** The ANALYSES KV binding on Cloudflare Workers, or undefined anywhere else. */
export async function getKV(): Promise<KVLike | undefined> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    return (getCloudflareContext().env as { ANALYSES?: KVLike }).ANALYSES;
  } catch {
    return undefined; // Node (next dev / next start / tests): memory only
  }
}

function revive(json: string): FallbackAnalysisRecord {
  const raw = JSON.parse(json) as Omit<FallbackAnalysisRecord, "createdAt"> & { createdAt: string };
  return { ...raw, createdAt: new Date(raw.createdAt) };
}

class FallbackStore {
  private records = new Map<string, FallbackAnalysisRecord>();
  private maxItems = 100;

  private remember(record: FallbackAnalysisRecord): void {
    if (this.records.size >= this.maxItems) {
      const firstKey = this.records.keys().next().value;
      if (firstKey) this.records.delete(firstKey);
    }
    this.records.set(record.id, record);
  }

  async set(record: FallbackAnalysisRecord): Promise<void> {
    // KV first: if it fails, the caller reports an error and no copy may stay in memory.
    const kv = await getKV();
    if (kv) {
      await kv.put(KV_PREFIX + record.id, JSON.stringify(record), { expirationTtl: KV_TTL_SECONDS });
    }
    this.remember(record);
  }

  async get(id: string): Promise<FallbackAnalysisRecord | undefined> {
    const local = this.records.get(id);
    if (local) return local;
    const kv = await getKV();
    const json = kv ? await kv.get(KV_PREFIX + id) : null;
    if (!json) return undefined;
    const record = revive(json);
    this.remember(record);
    return record;
  }

  /** Records for the given ids, newest first. Ids that are not found are skipped. */
  async getMany(ids: string[]): Promise<FallbackAnalysisRecord[]> {
    const found = await Promise.all(ids.map((id) => this.get(id)));
    return found
      .filter((r): r is FallbackAnalysisRecord => r !== undefined)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async delete(id: string): Promise<boolean> {
    let existed = this.records.delete(id);
    const kv = await getKV();
    if (kv) {
      existed = existed || (await kv.get(KV_PREFIX + id)) !== null;
      await kv.delete(KV_PREFIX + id);
    }
    return existed;
  }

  /** Records held in this instance's memory (KV is not counted). */
  count(): number {
    return this.records.size;
  }

  /** Where records are shared: "cloudflare-kv" on Workers, otherwise "memory". */
  async backend(): Promise<"cloudflare-kv" | "memory"> {
    return (await getKV()) ? "cloudflare-kv" : "memory";
  }
}

// Preserve store across Next.js dev server hot-reloads
const globalForStore = globalThis as unknown as {
  __rolefitFallbackStore?: FallbackStore;
};

export const fallbackStore =
  globalForStore.__rolefitFallbackStore ?? new FallbackStore();

// Set in production too: pages and API routes are separate bundles and must share one store.
globalForStore.__rolefitFallbackStore = fallbackStore;
