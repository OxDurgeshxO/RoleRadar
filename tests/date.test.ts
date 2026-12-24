import test from "node:test";
import assert from "node:assert/strict";
import { reportDateTime } from "../src/lib/date";

test("report date: the same text in every time zone", () => {
  const before = process.env.TZ;
  try {
    for (const tz of ["UTC", "Asia/Kolkata", "America/Los_Angeles"]) {
      process.env.TZ = tz;
      assert.equal(reportDateTime("2026-12-31T23:07:00.000Z"), "31 Dec 2026, 23:07 UTC");
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
