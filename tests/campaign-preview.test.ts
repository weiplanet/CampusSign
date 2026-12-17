import assert from "node:assert/strict";
import test from "node:test";
import { createDraftCampaignContent, type CampaignContent } from "../src/lib/campaign-content.ts";
import { buildCampaignPreviewPayload } from "../src/lib/campaign-preview.ts";
import { demoWorkspace } from "../src/lib/demo-data.ts";
import { buildPlaybackSlides } from "../src/lib/playback.ts";

function previewContent(): CampaignContent {
  const draft = createDraftCampaignContent({ timezone: "America/Vancouver", languageCode: "en" });
  return {
    ...draft,
    title: "Vancouver campus early closure",
    copyBlocks: [
      { ...draft.copyBlocks[0], headline: "Campus closes at 3 PM", body: "Evening classes are moving online." },
      { languageCode: "fr", languageName: "French", headline: "Le campus ferme à 15 h", body: "Les cours du soir passent en ligne." },
    ],
  };
}

test("builds a player payload containing every campaign language", () => {
  const { screens: demoScreens } = demoWorkspace();
  const content = previewContent();
  const payload = buildCampaignPreviewPayload({ campaignId: "campaign-1", content, screen: demoScreens[0] });
  const slides = buildPlaybackSlides(payload.playlist);

  assert.equal(payload.screen.id, demoScreens[0].id);
  assert.equal(payload.playlist?.items.length, 1);
  assert.deepEqual(slides.map((slide) => slide.kind === "text" ? slide.variant.languageCode : null), content.copyBlocks.map((block) => block.languageCode));
  assert.ok(slides.every((slide) => slide.durationSeconds === content.displayDurationSeconds));
});

test("uses a neutral display when a campaign has no target screen", () => {
  const payload = buildCampaignPreviewPayload({ campaignId: "campaign-2", content: previewContent() });

  assert.equal(payload.screen.name, "Preview display");
  assert.equal(payload.screen.orientation, "landscape");
});
