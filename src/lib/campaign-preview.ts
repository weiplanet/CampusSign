import type { CampaignContent } from "@/lib/campaign-content";
import type { Screen } from "@/lib/demo-data";
import type { ActivePlayerPayload } from "@/lib/playback";

const previewScreen: Screen = {
  id: "campaign-preview",
  name: "Preview display",
  campus: "CampusSign",
  location: "Campaign preview",
  tags: [],
  orientation: "landscape",
  status: "unpaired",
  lastSeenAt: null,
  timezone: null,
  phoneSlug: null,
};

export function buildCampaignPreviewPayload(input: {
  campaignId: string;
  content: CampaignContent;
  screen?: Screen;
}): ActivePlayerPayload {
  const { campaignId, content, screen = previewScreen } = input;

  return {
    screen: {
      id: screen.id,
      name: screen.name,
      campus: screen.campus,
      location: screen.location,
      orientation: screen.orientation,
    },
    configVersion: `preview:${campaignId}`,
    playlist: {
      id: `preview:${campaignId}`,
      name: `${content.title} preview`,
      items: [{
        id: `preview:${campaignId}`,
        campaignId,
        title: content.title,
        urgency: content.urgency,
        startsAt: content.startsAt ?? "",
        endsAt: content.endsAt ?? "",
        displayDurationSeconds: content.displayDurationSeconds,
        media: null,
        variants: content.copyBlocks.map((block) => ({
          id: `preview:${campaignId}:${block.languageCode}`,
          ...block,
          displayDurationSeconds: content.displayDurationSeconds,
        })),
      }],
    },
  };
}
