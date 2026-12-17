import assert from "node:assert/strict";
import test from "node:test";
import { createDraftCampaignContent, parseCampaignContent, supportedLanguages, type CampaignContent, type SupportedLanguageCode } from "../src/lib/campaign-content.ts";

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
