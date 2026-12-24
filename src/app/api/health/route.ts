import { db } from "@/db";
import { analyses } from "@/db/schema";
import { ROLE_SEEDS } from "@/db/roles-data";
import { fallbackStore } from "@/lib/store";
import { logDbFailure } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbConnected = false;
  try {
    // Reads the table, so a database without tables (`npm run db:push` not run) is not reported as working.
    await db.select({ id: analyses.id }).from(analyses).limit(1);
    dbConnected = true;
  } catch (err) {
    logDbFailure("health check: database unreachable or without tables", err);
  }

  return Response.json({
    status: process.env.DATABASE_URL && !dbConnected ? "degraded" : "ok",
    database: {
      connected: dbConnected,
      mode: dbConnected ? "postgresql" : "in-memory-fallback",
    },
    engine: {
      status: "ready",
      roles_count: ROLE_SEEDS.length,
      fallback_analyses_cached: fallbackStore.count(),
      fallback_storage: await fallbackStore.backend(),
    },
  });
}
