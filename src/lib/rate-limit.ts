import { getCloudflareContext } from "@opennextjs/cloudflare";

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

/** Per-visitor limit from the Workers `ratelimits` binding. Off outside Cloudflare. */
export async function isRateLimited(req: Request): Promise<boolean> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const limiter = (env as { ANALYZE_LIMIT?: Limiter }).ANALYZE_LIMIT;
    if (!limiter) return false;
    return !(await limiter.limit({ key: req.headers.get("cf-connecting-ip") ?? "local" })).success;
  } catch {
    return false;
  }
}
