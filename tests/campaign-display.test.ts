import assert from "node:assert/strict";
import test from "node:test";
import { urgencies } from "../src/lib/campaign-content.ts";
import { campaignDisplayState, formatCampaignTime, formatRepeat, nextScheduledCampaign, rotationStateLabel, urgencyLabel } from "../src/lib/campaign-display.ts";
import type { WeeklyRepeat } from "../src/lib/campaign-schedule.ts";

const now = new Date("2026-12-14T18:00:00.000Z");

function campaign(id: string, status: "draft" | "approved" | "published" | "expired", startsAt: string | null, endsAt: string | null) {
  return { id, status, startsAt, endsAt, timezone: "America/Toronto", repeat: null as WeeklyRepeat | null };
}

const live = campaign("live", "published", "2026-12-13T18:00:00.000Z", "2026-12-20T18:00:00.000Z");
const soon = campaign("soon", "published", "2026-12-15T08:00:00.000Z", "2026-12-16T08:00:00.000Z");
const later = campaign("later", "published", "2026-12-20T08:00:00.000Z", "2026-12-21T08:00:00.000Z");
const expired = campaign("expired", "published", "2026-12-01T08:00:00.000Z", "2026-12-02T08:00:00.000Z");
const draft = campaign("draft", "draft", null, null);

test("state reflects the clock, not just the stored status", () => {
  assert.equal(campaignDisplayState(live, now).label, "Live");
  assert.equal(campaignDisplayState(soon, now).label, "Scheduled");
  assert.equal(campaignDisplayState(expired, now).label, "Expired");
  assert.equal(campaignDisplayState(draft, now).label, "Draft");
});

test("the next scheduled campaign is the one that starts soonest", () => {
  assert.equal(nextScheduledCampaign([later, soon, live], now)?.id, "soon");
});

test("live, expired and draft campaigns are never offered as next up", () => {
  assert.equal(nextScheduledCampaign([live, expired, draft], now), undefined);
});

test("an empty campaign list has no next up", () => {
  assert.equal(nextScheduledCampaign([], now), undefined);
});

// A chip or a select that prints the stored value reads as "live" or "normal";
// every label the interface shows comes from these maps.
test("stored states and priorities are shown as words", () => {
  assert.deepEqual((["live", "scheduled", "expired", "inactive"] as const).map(rotationStateLabel), ["Live", "Scheduled", "Expired", "Inactive"]);
  assert.deepEqual(urgencies.map(urgencyLabel), ["Standby", "Normal", "Important", "Emergency"]);
});

test("every state campaignDisplayState can return has a rotation label", () => {
  for (const key of ["live", "scheduled", "expired"] as const) {
    assert.equal(rotationStateLabel(key).toLowerCase(), key);
  }
});

// `now` is Monday 1 p.m. in Toronto.
test("a repeating campaign is live only on its days and times", () => {
  const repeating = (days: number[], from: string, until: string) => ({ ...live, repeat: { days, from, until } });
  assert.equal(campaignDisplayState(repeating([1], "12:00", "14:00"), now).key, "live");
  assert.equal(campaignDisplayState(repeating([1, 3], "08:00", "09:00"), now).key, "scheduled");
  assert.equal(campaignDisplayState(repeating([1], "08:00", "09:00"), now).key, "expired", "It ends on Sunday, before the next Monday");
  assert.equal(campaignDisplayState({ ...repeating([1], "12:00", "14:00"), status: "draft" }, now).key, "draft");
});

test("next up compares when repeating campaigns show, not when they were set up", () => {
  const friday = { ...live, id: "friday", repeat: { days: [5], from: "08:00", until: "09:00" } };
  assert.equal(nextScheduledCampaign([friday, soon], now)?.id, "soon");
  assert.equal(nextScheduledCampaign([later, friday], now)?.id, "friday");
});

test("a repeat reads as days and hours, with its timezone when that differs", () => {
  const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
  assert.equal(plain(formatRepeat({ days: [3, 1], from: "08:00", until: "13:30" })), "Mon, Wed, 8:00 a.m. – 1:30 p.m.");
  assert.match(formatRepeat({ days: [1, 2, 3, 4, 5], from: "08:00", until: "09:00" }), /^Weekdays, /);
  assert.match(formatRepeat({ days: [1, 2, 3, 4, 5, 6, 7], from: "08:00", until: "09:00" }), /^Every day, /);
  const monday = { ...live, repeat: { days: [1], from: "08:00", until: "09:00" } };
  assert.match(formatCampaignTime(monday, "UTC"), /^Mon, .* \(America\/Toronto\) · /);
  assert.doesNotMatch(formatCampaignTime(monday, "America/Toronto"), /Toronto/);
});
