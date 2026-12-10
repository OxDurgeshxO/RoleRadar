import test from "node:test";
import assert from "node:assert/strict";
import { addOwned, parseOwned } from "../src/lib/owned";

const A = "75a3b2a8-23d8-48ae-8f0e-bfa836005fa3";
const B = "11111111-2222-3333-4444-555555555555";

test("owned ids: a visitor with no cookie owns nothing", () => {
  assert.deepEqual(parseOwned(undefined), []);
});

test("owned ids: non-UUID cookie content is ignored", () => {
  assert.deepEqual(parseOwned(`junk.${A}.' OR 1=1`), [A]);
});

test("owned ids: newest first, no duplicates, capped at 24", () => {
  assert.deepEqual(parseOwned(addOwned(addOwned(A, B), A)), [A, B]);
  let v = "";
  for (let i = 0; i < 30; i++) v = addOwned(v, `${String(i).padStart(8, "0")}-0000-0000-0000-000000000000`);
  assert.equal(parseOwned(v).length, 24);
});
