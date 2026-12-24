import test from "node:test";
import assert from "node:assert/strict";
import { logDbFailure, logFailure } from "../src/lib/log";

function capture(run: () => void): string {
  const original = console.error;
  const lines: string[] = [];
  console.error = (...args: unknown[]) => void lines.push(JSON.stringify(args));
  try {
    run();
  } finally {
    console.error = original;
  }
  return lines.join("\n");
}

test("log: keeps the error type and code, never the message", () => {
  // Database errors look like this: the message repeats the query's values.
  const err = new Error("Failed query: insert params: Asha Rao\n    at 12 Hill Road, asha@example.com", {
    cause: Object.assign(new Error("Key (email)=(asha@example.com)"), { code: "ECONNREFUSED" }),
  });
  const out = capture(() => logFailure("saving failed", err));
  assert.match(out, /saving failed/);
  assert.match(out, /ECONNREFUSED/);
  assert.match(out, /log\.test/, "says where it happened");
  assert.doesNotMatch(out, /Asha|asha|Hill Road/);
});

test("log: database failures are silent when no database is configured", () => {
  const saved = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;
    assert.equal(capture(() => logDbFailure("read failed", new Error("x"))), "");
    process.env.DATABASE_URL = "postgres://test.invalid/none";
    assert.match(capture(() => logDbFailure("read failed", new Error("x"))), /read failed/);
  } finally {
    if (saved === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = saved;
  }
});
