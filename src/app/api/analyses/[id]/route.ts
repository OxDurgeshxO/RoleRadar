import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { OWNED_COOKIE, parseOwned } from "@/lib/owned";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { analyses } from "@/db/schema";
import { fallbackStore } from "@/lib/store";
import { logDbFailure, logFailure } from "@/lib/log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!parseOwned((await cookies()).get(OWNED_COOKIE)?.value).includes(id)) {
    return NextResponse.json({ error: "Analysis not found." }, { status: 404 });
  }
  let failed = false;
  try {
    await db.delete(analyses).where(eq(analyses.id, id));
  } catch (err) {
    // Without a database this always throws, and KV or memory holds the only copy.
    failed = Boolean(process.env.DATABASE_URL);
    logDbFailure("deleting an analysis from the database failed", err);
  }
  try {
    await fallbackStore.delete(id);
  } catch (err) {
    failed = true;
    logFailure("deleting an analysis from KV failed", err);
  }
  if (failed) {
    return NextResponse.json({ error: "The report could not be deleted. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
