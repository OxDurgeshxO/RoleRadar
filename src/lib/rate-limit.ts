import { createHash } from "node:crypto";
import { logFailure } from "./log";
import { getKV } from "./store";

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

/** Per-visitor limit from the Workers `ratelimits` binding, counted per `scope`. Off outside Cloudflare. */
export async function isRateLimited(req: Request, scope: "analyze" | "parse"): Promise<boolean> {
  let limiter: Limiter | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    limiter = ((await getCloudflareContext({ async: true })).env as { ANALYZE_LIMIT?: Limiter }).ANALYZE_LIMIT;
  } catch {
    return false; // Node: no binding
  }
  if (!limiter) return false;
  try {
    return !(await limiter.limit({ key: `${scope}:${req.headers.get("cf-connecting-ip") ?? "local"}` })).success;
  } catch (err) {
    logFailure("rate limiter failed", err);
    return false;
  }
}

const DEFAULT_DAILY_ANALYSES = 20;
let countedDay = "";
const countedHere = new Map<string, number>();

/** An IPv6 visitor controls a whole /64 block, so only its first four groups identify them. */
function visitorAddress(ip: string): string {
  if (!ip.includes(":")) return ip;
  return [...ip.split("::")[0].split(":"), "0", "0", "0", "0"].slice(0, 4).join(":");
}

/**
 * Counts one analysis for this visitor and returns the daily limit if it is already used up, else null.
 * Keeps one visitor from using up the day's KV writes. Off outside Cloudflare, and when the
 * DAILY_ANALYSIS_LIMIT variable is 0.
 * ponytail: KV cannot count atomically and other locations can see an old count for a minute, so a
 * visitor can go somewhat over. It costs one more KV write per analysis and does not stop many
 * addresses together. For an exact or site-wide limit, use a Durable Object or D1.
 */
export async function dailyLimitReached(req: Request): Promise<number | null> {
  const limit = Number(process.env.DAILY_ANALYSIS_LIMIT ?? DEFAULT_DAILY_ANALYSES);
  const ip = req.headers.get("cf-connecting-ip");
  const kv = await getKV();
  if (!kv || !ip || !(limit > 0)) return null;

  const day = new Date().toISOString().slice(0, 10);
  if (day !== countedDay) {
    countedHere.clear();
    countedDay = day;
  }
  const key = `daily:${day}:${createHash("sha256").update(`${day}:${visitorAddress(ip)}`).digest("base64url")}`;
  try {
    const stored = Number(await kv.get(key)) || 0;
    // This instance's own count covers requests that arrive before KV shows the last write.
    const used = Math.max(stored, countedHere.get(key) ?? 0);
    if (used >= limit) return limit;
    countedHere.set(key, used + 1);
    await kv.put(key, String(used + 1), { expirationTtl: 60 * 60 * 24 });
  } catch (err) {
    logFailure("counting a visitor's daily analyses failed", err); // saving the report reports its own error
  }
  return null;
}
