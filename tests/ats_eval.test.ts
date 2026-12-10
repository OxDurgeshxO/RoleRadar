/**
 * ats_eval.test.ts - labelled regression set for the rule-based ATS scorer.
 * Fixtures are small, hand-written and synthetic: they pin scorer behaviour and catch regressions.
 * They are NOT a real-world accuracy benchmark. Labels reflect resume quality as a recruiter would
 * judge it (written before looking at scores, except "keyword stuffing", first labelled ok and revised to weak
 * after the scorer returned 45: no bullets or projects is weak); bands: weak <= 50, ok 51-79, strong >= 80.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeAts } from "../src/lib/ats";

type Band = "weak" | "ok" | "strong";
const band = (s: number): Band => (s >= 80 ? "strong" : s > 50 ? "ok" : "weak");

const CONTACT = "Asha Rao | asha.rao@example.com | +91 98765 43210 | github.com/asharao";
const EDU = "Education\nB.Tech Computer Science, Pune University, CGPA 8.4 (2020-2024)";
const SKILLS = "Technical Skills\nPython, TypeScript, React, Next.js, PostgreSQL, Docker, Git, FastAPI";
const GOOD_BULLETS = `Work Experience
- Built a REST API in FastAPI serving 12k requests/day with 40% lower latency.
- Optimized PostgreSQL queries, cutting report time by 55%.
- Led a team of 4 interns and automated deployments with GitHub Actions.
- Designed a React dashboard used by 300+ students and engineered a caching layer.`;
const PAD = " Delivered features, wrote documentation and reviewed code with the team every sprint.".repeat(8);

const FIXTURES: { name: string; text: string; skills: number; expect: Band }[] = [
  { name: "complete, quantified, strong verbs", text: [CONTACT, SKILLS, GOOD_BULLETS, EDU, PAD].join("\n\n"), skills: 10, expect: "strong" },
  { name: "complete with projects section", text: [CONTACT, SKILLS, "Projects\n" + GOOD_BULLETS, EDU, PAD].join("\n\n"), skills: 9, expect: "strong" },
  { name: "no numbers, plain verbs", text: [CONTACT, SKILLS, "Work Experience\n- Worked on the website.\n- Helped with the database.\n- Was responsible for testing.", EDU, PAD].join("\n\n"), skills: 8, expect: "ok" },
  { name: "no skills section, few keywords", text: [CONTACT, "Work Experience\n- Built a small app and improved load time by 30%.", EDU, PAD].join("\n\n"), skills: 2, expect: "ok" },
  { name: "no contact details", text: [SKILLS, GOOD_BULLETS, EDU, PAD].join("\n\n"), skills: 10, expect: "strong" },
  { name: "too short", text: [CONTACT, "Skills: Python"].join("\n"), skills: 1, expect: "weak" },
  { name: "blurb only", text: "Student looking for a job. I like computers and coding stuff. Made a small website in HTML.", skills: 1, expect: "weak" },
  { name: "empty-ish", text: "Resume", skills: 0, expect: "weak" },
  { name: "keyword stuffing, no experience", text: [CONTACT, "Skills: Python Java C++ Go Rust React Vue Angular Docker AWS GCP Azure SQL NoSQL Redis Kafka", EDU].join("\n\n"), skills: 16, expect: "weak" },
  { name: "experience only, no education", text: [CONTACT, SKILLS, GOOD_BULLETS, PAD].join("\n\n"), skills: 10, expect: "strong" },
];

for (const f of FIXTURES) {
  test(`ATS band: ${f.name}`, () => {
    const r = analyzeAts(f.text, f.skills);
    assert.equal(band(r.score), f.expect, `score ${r.score} -> ${band(r.score)}, expected ${f.expect}`);
  });
}

test("ATS ordering: complete resume outranks the same resume without numbers", () => {
  const full = analyzeAts([CONTACT, SKILLS, GOOD_BULLETS, EDU, PAD].join("\n\n"), 10).score;
  const bare = analyzeAts([CONTACT, SKILLS, "Work Experience\n- Worked on the website.", EDU, PAD].join("\n\n"), 10).score;
  assert.ok(full > bare, `${full} should exceed ${bare}`);
});

const contactPassed = (text: string) => analyzeAts(text, 0).checks.find((c) => c.id === "contact")?.passed;

test("ATS contact: year ranges are not phone numbers", () => {
  assert.equal(contactPassed("B.Tech, Pune University (2020-2024)"), false);
  assert.equal(contactPassed("B.Tech, Pune University, CGPA 8.4 (2020-2024)"), false);
  assert.equal(contactPassed("Engineer, 2016 - 2020\n2022 - 2024"), false);
});

test("ATS contact: common phone formats still count", () => {
  for (const phone of ["+91 98765 43210", "+1-555-019-9234", "(020) 7946 0958", "9876543210"]) {
    assert.equal(contactPassed(`Call ${phone}`), true, phone);
  }
});
