import assert from "node:assert/strict";
import test from "node:test";
import { campaignDisplayState, nextScheduledCampaign, rotationStateLabel, urgencyLabel } from "../src/lib/campaign-display.ts";

const now = new Date("2026-12-14T18:00:00.000Z");

function campaign(id: string, status: "draft" | "approved" | "published" | "expired", startsAt: string | null, endsAt: string | null) {
  return { id, status, startsAt, endsAt };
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
  assert.deepEqual((["normal", "important", "emergency"] as const).map(urgencyLabel), ["Normal", "Important", "Emergency"]);
});

test("every state campaignDisplayState can return has a rotation label", () => {
  for (const key of ["live", "scheduled", "expired"] as const) {
    assert.equal(rotationStateLabel(key).toLowerCase(), key);
  }
});