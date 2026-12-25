import assert from "node:assert/strict";
import test from "node:test";
import { createDraftCampaignContent } from "../src/lib/campaign-content.ts";
import { applyNoticeTemplate, parseNoticeTemplate } from "../src/lib/notice-templates.ts";

const wording = {
  urgency: "important", displayDurationSeconds: 20,
  copyBlocks: [{ languageCode: "en", languageName: "English", headline: "Early closure", body: "School closes at noon." }],
};

test("a template keeps the wording and drops dates and screens", () => {
  const saved = parseNoticeTemplate({ ...wording, name: "  Early closure ", startsAt: "2026-07-17T18:00:00.000Z", screenIds: ["a"] });
  assert.deepEqual(saved, { ...wording, name: "Early closure" });
});

test("a template needs a name and complete wording", () => {
  assert.throws(() => parseNoticeTemplate({ ...wording, name: "   " }));
  assert.throws(() => parseNoticeTemplate({ ...wording, name: "x".repeat(101) }));
  assert.throws(() => parseNoticeTemplate({ ...wording, name: "Empty", copyBlocks: [{ ...wording.copyBlocks[0], body: "" }] }));
  assert.throws(() => parseNoticeTemplate(null));
});

test("using a template keeps dates that were already chosen", () => {
  const draft = { ...createDraftCampaignContent({ timezone: "America/Vancouver", languageCode: "fr" }), startsAt: "2026-07-17T18:00:00.000Z" };
  const filled = applyNoticeTemplate(draft, { ...parseNoticeTemplate({ ...wording, name: "Early closure" }), id: "t1" });
  assert.deepEqual(filled, { ...draft, ...wording, title: "Early closure" });
});
