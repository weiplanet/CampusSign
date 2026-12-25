import assert from "node:assert/strict";
import test from "node:test";
import { campaignReach, campaignReachNote } from "../src/lib/campaign-display.ts";

const now = new Date("2026-12-14T18:00:00.000Z");
const live = { status: "published" as const, startsAt: "2026-12-13T18:00:00.000Z", endsAt: "2026-12-20T18:00:00.000Z", timezone: "UTC", repeat: null };
const draft = { status: "draft" as const, startsAt: null, endsAt: null, timezone: "UTC", repeat: null };

const screens = [
  { id: "a", status: "online" as const },
  { id: "b", status: "offline" as const },
  { id: "c", status: "offline" as const },
];

test("a live campaign reports how many of its screens are working", () => {
  assert.deepEqual(campaignReach({ ...live, targetScreenIds: ["a", "b"] }, screens, now), { reaching: 1, dark: 1, targets: 2 });
  assert.deepEqual(campaignReach({ ...live, targetScreenIds: ["b", "c"] }, screens, now), { reaching: 0, dark: 2, targets: 2 });
  assert.deepEqual(campaignReach({ ...live, targetScreenIds: ["a"] }, screens, now), { reaching: 1, dark: 0, targets: 1 });
});

test("reach is not reported for a campaign that is not live", () => {
  assert.equal(campaignReach({ ...draft, targetScreenIds: ["b"] }, screens, now), null);
  assert.equal(campaignReach({ ...live, startsAt: "2026-12-20T18:00:00.000Z", targetScreenIds: ["b"] }, screens, now), null);
});

test("targets the workspace can no longer see are ignored rather than counted dark", () => {
  assert.equal(campaignReach({ ...live, targetScreenIds: ["deleted"] }, screens, now), null);
  assert.deepEqual(campaignReach({ ...live, targetScreenIds: ["a", "deleted"] }, screens, now), { reaching: 1, dark: 0, targets: 1 });
});

test("the note speaks about the audience, not the hardware", () => {
  assert.equal(campaignReachNote(campaignReach({ ...live, targetScreenIds: ["b"] }, screens, now)), "Live, but its screen is dark, so nobody is reading it");
  assert.equal(campaignReachNote(campaignReach({ ...live, targetScreenIds: ["b", "c"] }, screens, now)), "Live, but all 2 screens are dark, so nobody is reading it");
  assert.equal(campaignReachNote(campaignReach({ ...live, targetScreenIds: ["a", "b"] }, screens, now)), "Reaching 1 of 2 screens; one is dark");
});

test("a campaign reaching every screen says nothing", () => {
  assert.equal(campaignReachNote(campaignReach({ ...live, targetScreenIds: ["a"] }, screens, now)), null);
  assert.equal(campaignReachNote(null), null);
});
