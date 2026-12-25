import assert from "node:assert/strict";
import test from "node:test";
import { hasEnded, neverShows, nextShowing, repeatFromRow, repeatProblem, showsUntil, toZonedDateTimeLocal, zonedDateTimeLocalToIso } from "../src/lib/campaign-schedule.ts";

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

test("a notice has ended once its end time arrives", () => {
  const now = new Date("2026-07-15T20:30:00.000Z");
  assert.equal(hasEnded("2026-07-15T20:29:59.000Z", now), true);
  assert.equal(hasEnded("2026-07-15T20:30:00.000Z", now), true);
  assert.equal(hasEnded("2026-07-15T20:31:00.000Z", now), false);
  assert.equal(hasEnded(null, now), false);
});

// Monday 14 December to Friday 29 January, 8 to 9 a.m. on Mondays and Wednesdays in Toronto.
const reminder = {
  startsAt: "2026-12-14T05:00:00.000Z", endsAt: "2027-01-29T22:00:00.000Z", timezone: "America/Toronto",
  repeat: { days: [1, 3], from: "08:00", until: "09:00" },
};
const showing = (schedule: Parameters<typeof nextShowing>[0], now: string) => nextShowing(schedule, new Date(now))?.toISOString() ?? null;

test("a repeating notice shows from the first to just before the last minute of its hours", () => {
  assert.equal(showing(reminder, "2026-12-14T12:59:59.000Z"), "2026-12-14T13:00:00.000Z");
  assert.equal(showing(reminder, "2026-12-14T13:00:00.000Z"), "2026-12-14T13:00:00.000Z");
  assert.equal(showing(reminder, "2026-12-14T13:59:59.000Z"), "2026-12-14T13:59:59.000Z");
  assert.equal(showing(reminder, "2026-12-14T14:00:00.000Z"), "2026-12-16T13:00:00.000Z");
  assert.equal(showing(reminder, "2026-12-16T15:00:00.000Z"), "2026-12-21T13:00:00.000Z");
});

test("a repeat stays inside the notice's start and end", () => {
  assert.equal(showing(reminder, "2026-12-01T13:30:00.000Z"), "2026-12-14T13:00:00.000Z");
  assert.equal(showing({ ...reminder, startsAt: "2026-12-14T13:30:00.000Z" }, "2026-12-14T13:00:00.000Z"), "2026-12-14T13:30:00.000Z");
  assert.equal(showing(reminder, "2027-01-27T14:00:00.000Z"), null);
  assert.equal(showing({ ...reminder, repeat: { ...reminder.repeat, days: [1] } }, "2026-12-14T14:00:00.000Z"), "2026-12-21T13:00:00.000Z");
});

test("the weekday and hours are local to the notice, not UTC", () => {
  const sydney = { ...reminder, timezone: "Australia/Sydney", repeat: { days: [2], from: "08:00", until: "09:00" } };
  assert.equal(showing(sydney, "2026-12-14T21:30:00.000Z"), "2026-12-14T21:30:00.000Z");
});

test("a repeat keeps its local hours when clocks change", () => {
  const spring = { ...reminder, startsAt: "2027-03-01T05:00:00.000Z", endsAt: "2027-04-30T04:00:00.000Z", repeat: { days: [1], from: "08:00", until: "09:00" } };
  assert.equal(showing(spring, "2027-03-08T14:00:00.000Z"), "2027-03-15T12:00:00.000Z");
  const skipped = { ...spring, repeat: { days: [7], from: "02:30", until: "04:00" } };
  assert.equal(showing(skipped, "2027-03-13T12:00:00.000Z"), "2027-03-21T06:30:00.000Z");
});

test("a notice whose days never come up is caught before publishing", () => {
  const now = new Date("2026-12-14T14:00:00.000Z");
  const tuesdayToThursday = { ...reminder, startsAt: "2026-12-15T05:00:00.000Z", endsAt: "2026-12-17T05:00:00.000Z" };
  assert.equal(neverShows({ ...tuesdayToThursday, repeat: { ...reminder.repeat, days: [1, 5] } }, now), true);
  assert.equal(neverShows(tuesdayToThursday, now), false);
  assert.equal(neverShows({ ...tuesdayToThursday, repeat: null }, now), false);
  assert.equal(neverShows({ ...reminder, repeat: null, endsAt: "2026-12-14T13:00:00.000Z" }, now), true);
});

test("a repeat needs real days and an end later the same day", () => {
  assert.equal(repeatProblem(null), null);
  assert.equal(repeatProblem(reminder.repeat), null);
  for (const broken of [
    undefined, "weekly", { ...reminder.repeat, days: [] }, { ...reminder.repeat, days: [0] }, { ...reminder.repeat, days: [8] }, { ...reminder.repeat, days: [1, 1] }, { ...reminder.repeat, days: ["1"] },
    { ...reminder.repeat, from: "" }, { ...reminder.repeat, from: "8:00" }, { ...reminder.repeat, until: "24:00" }, { ...reminder.repeat, until: "08:00" }, { ...reminder.repeat, from: "22:00", until: "06:00" },
  ]) assert.ok(repeatProblem(broken), JSON.stringify(broken));
});

test("stored times lose their seconds", () => {
  assert.deepEqual(repeatFromRow({ repeat_days: [1], repeat_from: "08:00:00", repeat_until: "09:30:00" }), { days: [1], from: "08:00", until: "09:30" });
  assert.equal(repeatFromRow({ repeat_days: null, repeat_from: null, repeat_until: null }), null);
});

test("a showing stops at the end of its hours, or at the notice's end if that is sooner", () => {
  const now = new Date("2026-12-14T13:30:00.000Z");
  assert.equal(showsUntil(reminder, now), "2026-12-14T14:00:00.000Z");
  assert.equal(showsUntil({ ...reminder, endsAt: "2026-12-14T13:45:00.000Z" }, now), "2026-12-14T13:45:00.000Z");
  assert.equal(showsUntil({ ...reminder, repeat: null }, now), reminder.endsAt);
});
