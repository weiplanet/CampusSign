import assert from "node:assert/strict";
import test from "node:test";
import { findMedia, type MediaKindFilter } from "../src/lib/media-search.ts";

const assets = [
  { title: "École closure poster", kind: "image" as const, campaigns: [] },
  { title: "Guide", kind: "document" as const, campaigns: [{ id: "1", title: "Open house directions" }, { id: "2", title: "Spring fair" }] },
  { title: "Open day", kind: "video" as const, campaigns: [] },
];
const find = (query: string, kind: MediaKindFilter = "all") => findMedia(assets, query, kind).map((asset) => asset.title);

test("an empty search shows every file in order", () => {
  assert.deepEqual(find("  "), ["École closure poster", "Guide", "Open day"]);
});

test("search ignores capitals, accents and word order", () => {
  assert.deepEqual(find("POSTER ecole"), ["École closure poster"]);
});

test("search finds files by any campaign that uses them", () => {
  assert.deepEqual(find("spring"), ["Guide"]);
  assert.deepEqual(find("open"), ["Guide", "Open day"]);
});

test("every word must match, and the type narrows the result", () => {
  assert.deepEqual(find("open missing"), []);
  assert.deepEqual(find("open", "video"), ["Open day"]);
  assert.deepEqual(find("", "document"), ["Guide"]);
});
