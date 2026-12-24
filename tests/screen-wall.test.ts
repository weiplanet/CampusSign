import assert from "node:assert/strict";
import test from "node:test";
import type { Screen } from "../src/lib/demo-data.ts";
import { buildWall, networkSummary, noticeReach, onAirNotices } from "../src/lib/screen-wall.ts";

function screen(name: string, status: Screen["status"], campus = "Vancouver"): Screen {
  return {
    id: name.toLowerCase().replace(/\s/g, "-"),
    name,
    campus,
    location: "Ground floor",
    tags: [],
    orientation: "landscape",
    status,
    lastSeenAt: status === "online" ? new Date().toISOString() : status === "offline" ? new Date(Date.now() - 7_200_000).toISOString() : null,
    timezone: null, phoneSlug: null,
  };
}

function rotation(screenId: string, activeCount: number, scheduledCount = activeCount) {
  return {
    screenId,
    items: Array.from({ length: scheduledCount }, (_, index) => index),
    activeItems: Array.from({ length: activeCount }, (_, index) => index),
    slideCount: activeCount * 2,
    durationSeconds: activeCount * 14,
    nowPlaying: activeCount ? "Reception has moved to Level 2" : null,
  };
}

test("content playing to a dark screen sorts above every other problem", () => {
  const dark = screen("Reception", "offline");
  const quiet = screen("Student lounge", "offline");
  const idle = screen("Atrium", "online");
  const healthy = screen("Main entrance", "online");
  const entries = buildWall(
    [healthy, idle, quiet, dark],
    [rotation(dark.id, 1), rotation(quiet.id, 0, 2), rotation(idle.id, 0), rotation(healthy.id, 1)],
  );
  assert.deepEqual(entries.map((entry) => entry.screen.name), ["Reception", "Student lounge", "Atrium", "Main entrance"]);
});

test("a screen is only flagged unseen when live content meets a dark screen", () => {
  const [playingWhileDark] = buildWall([screen("Reception", "offline")], [rotation("reception", 1)]);
  const [darkWithNothingLive] = buildWall([screen("Reception", "offline")], [rotation("reception", 0, 3)]);
  const [playingAndSeen] = buildWall([screen("Reception", "online")], [rotation("reception", 1)]);
  assert.equal(playingWhileDark.unseen, true);
  assert.equal(darkWithNothingLive.unseen, false);
  assert.equal(playingAndSeen.unseen, false);
});

test("screens with no rotation row at all are not treated as playing", () => {
  const [entry] = buildWall([screen("Atrium", "online")], []);
  assert.equal(entry.playing, false);
  assert.equal(entry.rotation, undefined);
});

test("one notice on three screens is one line, not three", () => {
  const entries = buildWall(
    [screen("Main entrance", "online"), screen("Reception", "online", "Toronto"), screen("Student lounge", "online")],
    [rotation("main-entrance", 1), rotation("reception", 1), rotation("student-lounge", 1)],
  );
  const notices = onAirNotices(entries);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].title, "Reception has moved to Level 2");
  assert.equal(noticeReach(notices[0]), "Main entrance, Reception and 1 more");
});

test("a notice names its one screen and campus, and says when that screen is dark", () => {
  const seen = onAirNotices(buildWall([screen("Main entrance", "online")], [rotation("main-entrance", 1)]));
  const dark = onAirNotices(buildWall([screen("Reception", "offline", "Toronto")], [rotation("reception", 1)]));
  assert.equal(noticeReach(seen[0]), "Main entrance · Vancouver");
  assert.equal(noticeReach(dark[0]), "Reception · Toronto · screen is dark");
});

test("a notice reports how much of its reach has gone dark", () => {
  const entries = buildWall(
    [screen("Main entrance", "online"), screen("Reception", "offline"), screen("Student lounge", "offline")],
    [rotation("main-entrance", 1), rotation("reception", 1), rotation("student-lounge", 1)],
  );
  const [notice] = onAirNotices(entries);
  assert.equal(noticeReach(notice), "Reception, Student lounge and 1 more · 2 of 3 screens are dark");

  const allDark = onAirNotices(buildWall(
    [screen("Reception", "offline"), screen("Student lounge", "offline")],
    [rotation("reception", 1), rotation("student-lounge", 1)],
  ));
  assert.equal(noticeReach(allDark[0]), "Reception and Student lounge · every screen is dark");
});

test("screens with nothing live contribute no notice", () => {
  const entries = buildWall([screen("Atrium", "online")], [rotation("atrium", 0, 2)]);
  assert.deepEqual(onAirNotices(entries), []);
});

test("the summary counts only screens a viewer could actually be reading", () => {
  const entries = buildWall(
    [screen("Main entrance", "online"), screen("Reception", "offline", "Toronto"), screen("Student lounge", "online")],
    [rotation("main-entrance", 1), rotation("reception", 1), rotation("student-lounge", 0)],
  );
  assert.deepEqual(networkSummary(entries), [
    "3 screens across 2 campuses, 1 showing content right now.",
    "One screen is carrying live content that nobody can see.",
  ]);
});

test("the dark-screen sentence is dropped when nothing is wrong", () => {
  const entries = buildWall([screen("Main entrance", "online")], [rotation("main-entrance", 1)]);
  assert.deepEqual(networkSummary(entries), ["1 screen across 1 campus, 1 showing content right now."]);
});

test("an empty estate has nothing to summarize", () => {
  assert.deepEqual(networkSummary(buildWall([], [])), []);
});
