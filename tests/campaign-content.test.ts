import assert from "node:assert/strict";
import test from "node:test";
import { createDraftCampaignContent, duplicateCampaignContent, highestUrgency, parseCampaignContent, supportedLanguages, urgencyFrom, type CampaignContent, type SupportedLanguageCode } from "../src/lib/campaign-content.ts";

function filledContent(languageCodes: SupportedLanguageCode[] = ["en"]): CampaignContent {
  return {
    ...createDraftCampaignContent({ timezone: "America/Vancouver", languageCode: "en" }),
    title: "Vancouver campus early closure",
    startsAt: "2026-07-17T18:00:00.000Z",
    endsAt: "2026-07-18T03:00:00.000Z",
    copyBlocks: languageCodes.map((code) => ({
      languageCode: code,
      languageName: supportedLanguages[code],
      headline: "Campus closes at 3 PM",
      body: "Evening classes are moving online. Check your email for your class link.",
    })),
  };
}

test("accepts a bounded single-language campaign draft", () => {
  const content = filledContent();
  assert.deepEqual(parseCampaignContent(content), content);
});

test("keeps a repeat, rejects a broken one, and reads content saved before repeats", () => {
  const repeat = { days: [1, 3], from: "08:00", until: "09:00" };
  assert.deepEqual(parseCampaignContent({ ...filledContent(), repeat }).repeat, repeat);
  assert.throws(() => parseCampaignContent({ ...filledContent(), repeat: { ...repeat, days: [] } }), /repeat is invalid/);
  assert.equal(parseCampaignContent({ ...filledContent(), repeat: undefined }).repeat, null);
});

test("accepts four copy blocks", () => {
  const content = filledContent(["en", "fr", "pa", "zh-Hans"]);
  assert.equal(parseCampaignContent(content).copyBlocks.length, 4);
});

test("rejects unsupported languages", () => {
  const content = filledContent() as unknown as Record<string, unknown>;
  (content.copyBlocks as Array<Record<string, unknown>>)[0].languageCode = "de";
  assert.throws(() => parseCampaignContent(content), /language is unsupported/);
});

test("rejects duplicate language codes", () => {
  const content = filledContent(["en", "en"]);
  assert.throws(() => parseCampaignContent(content), /languages must be unique/);
});

test("rejects an invalid schedule window", () => {
  const content = filledContent();
  content.endsAt = content.startsAt;
  assert.throws(() => parseCampaignContent(content), /end time must follow/);
});

test("rejects screen copy beyond display limits", () => {
  const content = filledContent();
  content.copyBlocks[0].body = "x".repeat(301);
  assert.throws(() => parseCampaignContent(content), /copy exceeds display limits/);
});

test("rejects a campaign without copy blocks", () => {
  const content = filledContent();
  content.copyBlocks = [];
  assert.throws(() => parseCampaignContent(content), /at least one copy block/);
});

test("a duplicate keeps the copy but needs its own dates", () => {
  const original = { ...filledContent(["en", "fr"]), repeat: { days: [1], from: "08:00", until: "09:00" } };
  const copy = duplicateCampaignContent(original);
  assert.equal(copy.title, `Copy of ${original.title}`);
  assert.deepEqual(copy.copyBlocks, original.copyBlocks);
  assert.deepEqual(copy.repeat, original.repeat);
  assert.equal(copy.startsAt, null);
  assert.equal(copy.endsAt, null);
  assert.equal(duplicateCampaignContent(copy).title, copy.title);
});

test("a duplicated title stays within the limit without splitting an emoji", () => {
  const copy = duplicateCampaignContent({ ...filledContent(), title: `${"a".repeat(91)}\u{1F392}` });
  assert.equal(copy.title, `Copy of ${"a".repeat(91)}`);
  assert.doesNotThrow(() => parseCampaignContent(copy));
});

test("standby shows only when nothing else is live", () => {
  const [standby, normal, emergency] = (["standby", "normal", "emergency"] as const).map((urgency) => ({ urgency }));
  assert.deepEqual(highestUrgency([standby, standby]), [standby, standby]);
  assert.deepEqual(highestUrgency([standby, normal, normal]), [normal, normal]);
  assert.deepEqual(highestUrgency([normal, emergency, standby]), [emergency]);
  assert.deepEqual(highestUrgency([]), []);
  assert.equal(parseCampaignContent({ ...filledContent(), urgency: "standby" }).urgency, "standby");
  assert.equal(urgencyFrom("standby"), "standby");
  assert.equal(urgencyFrom("unknown"), "normal");
});
