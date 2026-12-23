import { NextResponse } from "next/server";
import { loadRoles } from "@/db/seed";
import { skillLabel } from "@/lib/skills";
import { logFailure } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const roles = await loadRoles();
    return NextResponse.json({
      roles: roles.map((r) => ({
        name: r.name,
        description: r.description,
        accent: r.accent,
        required_skill_ids: r.required,
        required_skills: r.required.map(skillLabel),
        required_count: r.required.length,
      })),
    });
  } catch (err) {
    logFailure("GET /api/roles failed", err);
    return NextResponse.json({ error: "Could not load roles." }, { status: 500 });
  }
}
