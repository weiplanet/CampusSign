import assert from "node:assert/strict";
import test from "node:test";
import { toZonedDateTimeLocal, zonedDateTimeLocalToIso } from "../src/lib/campaign-schedule.ts";

test("formats campaign timestamps in their configured timezone", () => {
  assert.equal(toZonedDateTimeLocal("2026-01-15T20:30:00.000Z", "America/Vancouver"), "2026-01-15T12:30");
  assert.equal(toZonedDateTimeLocal("2026-07-15T20:30:00.000Z", "America/Vancouver"), "2026-07-15T13:30");
  assert.equal(toZonedDateTimeLocal("2026-07-15T20:30:00.000Z", "America/Toronto"), "2026-07-15T16:30");
});

test("converts campaign wall time to UTC using the configured timezone", () => {
  assert.equal(zonedDateTimeLocalToIso("2026-01-15T12:30", "America/Vancouver"), "2026-01-15T20:30:00.000Z");
  assert.equal(zonedDateTimeLocalToIso("2026-07-15T13:30", "America/Vancouver"), "2026-07-15T20:30:00.000Z");
  assert.equal(zonedDateTimeLocalToIso("2026-07-15T16:30", "America/Toronto"), "2026-07-15T20:30:00.000Z");
});

test("rejects nonexistent daylight-saving wall times", () => {
  assert.equal(zonedDateTimeLocalToIso("2026-03-08T02:30", "America/Vancouver"), null);
});
