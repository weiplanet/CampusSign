import assert from "node:assert/strict";
import test from "node:test";
import { SCREEN_OFFLINE_AFTER_SECONDS, formatLastSeen, screenStatusFromHeartbeat, screenStatusLabel, screenStatusLine } from "../src/lib/screen-status.ts";

const now = new Date("2026-12-14T18:00:00.000Z");

function secondsAgo(seconds: number) {
  return new Date(now.getTime() - seconds * 1_000).toISOString();
}

test("a screen that polled within the heartbeat window is online", () => {
  assert.equal(screenStatusFromHeartbeat(secondsAgo(5), now), "online");
  assert.equal(screenStatusFromHeartbeat(secondsAgo(SCREEN_OFFLINE_AFTER_SECONDS), now), "online");
});

test("a screen that has missed the heartbeat window is offline", () => {
  assert.equal(screenStatusFromHeartbeat(secondsAgo(SCREEN_OFFLINE_AFTER_SECONDS + 1), now), "offline");
  assert.equal(screenStatusFromHeartbeat(secondsAgo(86_400), now), "offline");
});

test("a screen no player has ever polled for is unpaired, not offline", () => {
  assert.equal(screenStatusFromHeartbeat(null, now), "unpaired");
  assert.equal(formatLastSeen(null, now), "");
  assert.equal(screenStatusLine({ status: "unpaired", lastSeenAt: null }, now), "Waiting for a player");
});

test("elapsed time reads in the largest useful unit", () => {
  assert.equal(formatLastSeen(secondsAgo(5), now), "last seen just now");
  assert.equal(formatLastSeen(secondsAgo(60), now), "last seen 1 minute ago");
  assert.equal(formatLastSeen(secondsAgo(600), now), "last seen 10 minutes ago");
  assert.equal(formatLastSeen(secondsAgo(7_200), now), "last seen 2 hours ago");
  assert.equal(formatLastSeen(secondsAgo(172_800), now), "last seen 2 days ago");
});

test("a clock skewed into the future does not read as a negative age", () => {
  assert.equal(formatLastSeen(new Date(now.getTime() + 30_000).toISOString(), now), "last seen just now");
});

test("status labels are words, not colours", () => {
  assert.equal(screenStatusLabel("online"), "Online");
  assert.equal(screenStatusLabel("offline"), "Offline");
  assert.equal(screenStatusLabel("unpaired"), "Waiting for a player");
});

test("a screen that reported and went quiet keeps its elapsed time", () => {
  assert.equal(screenStatusLine({ status: "offline", lastSeenAt: secondsAgo(7_200) }, now), "Offline · last seen 2 hours ago");
  assert.equal(screenStatusLine({ status: "online", lastSeenAt: secondsAgo(5) }, now), "Online · last seen just now");
});
