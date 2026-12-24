import { cookies } from "next/headers";
import { desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import { analyses } from "@/db/schema";
import { OWNED_COOKIE, parseOwned } from "./owned";
import { fallbackStore } from "./store";
import { logDbFailure } from "./log";
import type { AnalysisListItem } from "./types";

/** Past analyses of the current visitor only, from the database and the in-memory fallback. */
export async function listOwnAnalyses(): Promise<AnalysisListItem[]> {
  const ids = parseOwned((await cookies()).get(OWNED_COOKIE)?.value);
  if (ids.length === 0) return [];

  let dbRows: {
    id: string;
    createdAt: Date;
    topRole: string;
    topScore: number;
    extractedSkills: string[];
  }[] = [];

  try {
    dbRows = await db
      .select({
        id: analyses.id,
        createdAt: analyses.createdAt,
        topRole: analyses.topRole,
        topScore: analyses.topScore,
        extractedSkills: analyses.extractedSkills,
      })
      .from(analyses)
      .where(inArray(analyses.id, ids))
      .orderBy(desc(analyses.createdAt));
  } catch (err) {
    logDbFailure("reading the history failed", err);
    // Database connection failed — fall through to in-memory store
  }

  const fbRows = await fallbackStore.getMany(ids);
  const seen = new Set<string>();

  return [...dbRows, ...fbRows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .filter((r) => !seen.has(r.id) && seen.add(r.id))
    .map((r) => ({
      id: r.id,
      created_at: r.createdAt.toISOString(),
      top_role: r.topRole,
      top_score: r.topScore,
      skill_count: r.extractedSkills.length,
    }));
}
