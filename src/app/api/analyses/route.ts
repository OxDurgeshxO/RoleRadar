import { NextResponse } from "next/server";
import { listOwnAnalyses } from "@/lib/history";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ analyses: await listOwnAnalyses() });
}
