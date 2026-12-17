import assert from "node:assert/strict";
import test from "node:test";
import { parseNewScreenInput } from "../src/lib/new-screen.ts";

test("normalizes a new screen profile", () => {
  const result = parseNewScreenInput({
    name: "  Main entrance  ",
    campus: " Vancouver ",
    location: " North lobby ",
    orientation: "landscape",
    tags: [" Public ", "Entrance", "Public", ""],
  });

  assert.deepEqual(result, {
    data: {
      name: "Main entrance",
      campus: "Vancouver",
      location: "North lobby",
      orientation: "landscape",
      tags: ["Public", "Entrance"],
      timezone: null,
    },
    error: null,
  });
});

test("a screen may carry its own timezone, or none", () => {
  const base = { name: "Reception", campus: "Toronto", location: "", orientation: "portrait" as const, tags: [] };
  assert.equal(parseNewScreenInput({ ...base, timezone: " America/Toronto " }).data?.timezone, "America/Toronto");
  assert.equal(parseNewScreenInput({ ...base, timezone: "" }).data?.timezone, null);
  assert.equal(parseNewScreenInput(base).data?.timezone, null);
});

test("an unusable timezone is rejected rather than stored", () => {
  const base = { name: "Reception", campus: "Toronto", orientation: "portrait" as const };
  assert.equal(
    parseNewScreenInput({ ...base, timezone: "Mars/Olympus" }).error,
    "Enter a timezone such as America/Toronto, or leave it blank to follow the workspace.",
  );
  assert.equal(parseNewScreenInput({ ...base, timezone: "A".repeat(61) }).error, "Enter a timezone such as America/Toronto, or leave it blank to follow the workspace.");
});

test("rejects invalid screen details", () => {
  assert.equal(parseNewScreenInput({ name: "A", campus: "HQ", orientation: "landscape" }).error, "Screen name must be between 2 and 100 characters.");
  assert.equal(parseNewScreenInput({ name: "Lobby", campus: "HQ", orientation: "square" }).error, "Choose a valid screen orientation.");
  assert.equal(parseNewScreenInput({ name: "Lobby", campus: "HQ", orientation: "portrait", tags: Array.from({ length: 11 }, (_, index) => `tag-${index}`) }).error, "Use up to 10 tags, with 30 characters or fewer per tag.");
});
