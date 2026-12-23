import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_SEEDS } from "../src/db/roles-data";
import { runAnalysis } from "../src/lib/pipeline";
import { buildSampleReport } from "../src/lib/sample-report";
import { SAMPLE_RESUMES } from "../src/lib/samples";

test("home page sample: shows what a visitor gets for the same resume", () => {
  const shown = buildSampleReport("ml");
  const { report } = runAnalysis({ resumeText: SAMPLE_RESUMES.find((s) => s.id === "ml")!.text, roles: ROLE_SEEDS });
  assert.equal(shown.roleName, report.recommended_roles[0].role_name);
  assert.equal(shown.score, report.recommended_roles[0].match_score);
  assert.equal(shown.nextWeek?.focus, report.learning_roadmap[0].focus);
  assert.ok(shown.skills.length >= 2 && shown.skills.length <= 4);
});
