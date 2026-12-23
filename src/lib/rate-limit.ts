import { logFailure } from "./log";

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
