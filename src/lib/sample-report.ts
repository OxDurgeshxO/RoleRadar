import { ROLE_SEEDS } from "../db/roles-data";
import { runAnalysis } from "./pipeline";
import { SAMPLE_RESUMES } from "./samples";
import type { RoadmapWeek, SkillStatus } from "./types";

/** What the home page card shows: real engine output for one sample resume. */
export interface SampleReport {
  sampleId: string;
  sampleTitle: string;
  roleName: string;
  score: number;
  skills: { label: string; status: SkillStatus }[];
  nextWeek: RoadmapWeek | undefined;
}

export function buildSampleReport(sampleId = "ml"): SampleReport {
  const sample = SAMPLE_RESUMES.find((s) => s.id === sampleId) ?? SAMPLE_RESUMES[0];
  const { report } = runAnalysis({ resumeText: sample.text, roles: ROLE_SEEDS });
  const top = report.role_analysis[0];
  const gaps = [
    ...top.skills_partial.map((label) => ({ label, status: "partial" as const })),
    ...top.skills_missing.map((label) => ({ label, status: "missing" as const })),
  ].slice(0, 2);
  const present = top.skills_present
    .slice(0, 4 - gaps.length)
    .map((label) => ({ label, status: "present" as const }));
  return {
    sampleId: sample.id,
    sampleTitle: sample.title,
    roleName: top.role_name,
    score: top.match_score,
    skills: [...present, ...gaps],
    nextWeek: report.learning_roadmap[0],
  };
}
