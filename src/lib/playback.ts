export type PlayerVariant = {
  id: string;
  languageCode: string;
  languageName: string;
  headline: string;
  body: string;
  displayDurationSeconds: number;
};

export type PlayerMedia = {
  id: string;
  kind: "image" | "video" | "document";
  mimeType: "image/jpeg" | "image/png" | "video/mp4" | "application/pdf";
  storagePath: string;
  title: string;
  url: string | null;
  pages: PlayerMediaPage[];
};

export type PlayerMediaPage = {
  pageNumber: number;
  storagePath: string;
  width: number;
  height: number;
  url: string | null;
};

export type PlaybackItem = {
  id: string;
  campaignId: string;
  title: string;
  urgency: "normal" | "important" | "emergency";
  startsAt: string;
  endsAt: string;
  displayDurationSeconds: number;
  media: PlayerMedia | null;
  variants: PlayerVariant[];
};

export type PlaybackPlaylist = {
  id: string;
  name: string;
  items: PlaybackItem[];
};

export type ActivePlayerPayload = {
  screenPreview?: boolean;
  screen: { id: string; name: string; campus: string; location: string; orientation: "landscape" | "portrait" };
  configVersion: string | null;
  playlist: PlaybackPlaylist | null;
};

export type PlaybackSlide =
  | { id: string; kind: "media"; campaign: PlaybackItem; page: PlayerMediaPage | null; durationSeconds: number }
  | { id: string; kind: "text"; campaign: PlaybackItem; variant: PlayerVariant; durationSeconds: number };

export function buildPlaybackSlides(playlist: PlaybackPlaylist | null): PlaybackSlide[] {
  if (!playlist) return [];
  const slides: PlaybackSlide[] = [];
  for (const campaign of playlist.items) {
    if (campaign.media) {
      if (campaign.media.kind === "document") {
        for (const page of campaign.media.pages) {
          slides.push({ id: `${campaign.id}:page:${page.pageNumber}`, kind: "media", campaign, page, durationSeconds: campaign.displayDurationSeconds });
        }
      } else {
        slides.push({ id: `${campaign.id}:media`, kind: "media", campaign, page: null, durationSeconds: campaign.displayDurationSeconds });
      }
      continue;
    }
    for (const variant of campaign.variants) {
      slides.push({
        id: `${campaign.id}:${variant.id}`,
        kind: "text",
        campaign,
        variant,
        durationSeconds: variant.displayDurationSeconds,
      });
    }
  }
  return slides;
}

export function playbackSignature(payload: ActivePlayerPayload): string {
  const itemIds = payload.playlist?.items.map((item) => item.id).join(",") ?? "";
  return `${payload.configVersion ?? "none"}:${itemIds}`;
}
