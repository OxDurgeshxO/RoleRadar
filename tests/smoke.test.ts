// Runs the built app (`npm run build` first) and walks through what a visitor does.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { ROLE_SEEDS } from "../src/db/roles-data";
import { compareResumes, rolesFromApi } from "../src/lib/comparison";
import { SAMPLE_RESUMES } from "../src/lib/samples";

const PORT = 3199;
const BASE = `http://localhost:${PORT}`;
let server: ChildProcess;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, DATABASE_URL: "", COOKIE_SECRET: "smoke-test-only" },
    stdio: "inherit",
  });
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error("The server stopped. Run `npm run build` first.");
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The server did not start.");
});

after(() => {
  server.kill();
});

const analyze = (text: string) =>
  fetch(`${BASE}/api/analyze`, { method: "POST", body: JSON.stringify({ resume_text: text }) });

test("pages load with the security headers", async () => {
  for (const path of ["/", "/analyze", "/compare", "/history", "/roles", "/api/roles"]) {
    const res = await fetch(BASE + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'.*frame-ancestors 'none'/, path);
    assert.equal(res.headers.get("x-frame-options"), "DENY", path);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", path);
  }
});

test("Compare gives each sample the same scores as the analyzer", async () => {
  const roles = rolesFromApi(await (await fetch(`${BASE}/api/roles`)).json());
  assert.equal(roles.length, ROLE_SEEDS.length);
  for (const sample of SAMPLE_RESUMES) {
    const { result } = await (await analyze(sample.text)).json();
    const compared = compareResumes(sample.text, sample.text, roles);
    const scores = new Map(compared.scoreChanges.map((c) => [c.roleName, c.newScore]));
    for (const role of result.role_analysis) assert.equal(scores.get(role.role_name), role.match_score, role.role_name);
    assert.equal(compared.overallImprovement, 0);
  }
});

test("a report can be created, listed and deleted by its owner only", async () => {
  const created = await analyze(SAMPLE_RESUMES[0].text);
  assert.equal(created.status, 200);
  const { id } = await created.json();
  const cookie = created.headers.getSetCookie()[0].split(";")[0];
  const list = async (headers: Record<string, string>) =>
    ((await (await fetch(`${BASE}/api/analyses`, { headers })).json()).analyses as { id: string }[]).map((a) => a.id);

  assert.deepEqual(await list({ cookie }), [id]);
  assert.deepEqual(await list({}), []);
  assert.match(await (await fetch(`${BASE}/history`, { headers: { cookie } })).text(), new RegExp(id));
  assert.equal((await fetch(`${BASE}/results/${id}`)).status, 200);

  const remove = (headers: Record<string, string>) => fetch(`${BASE}/api/analyses/${id}`, { method: "DELETE", headers });
  assert.equal((await remove({})).status, 404);
  assert.equal((await remove({ cookie })).status, 200);
  assert.deepEqual(await list({ cookie }), []);
});
