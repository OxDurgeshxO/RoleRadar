import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { OWNED_COOKIE, parseOwned } from "@/lib/owned";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { analyses } from "@/db/schema";
import { fallbackStore } from "@/lib/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!parseOwned((await cookies()).get(OWNED_COOKIE)?.value).includes(id)) {
    return NextResponse.json({ error: "Analysis not found." }, { status: 404 });
  }
  let deleted = false;
  try {
    await db.delete(analyses).where(eq(analyses.id, id));
    deleted = true;
  } catch {
    // DB delete failed
  }
  if (await fallbackStore.delete(id)) {
    deleted = true;
  }
  return NextResponse.json({ ok: deleted });
}
