import type { Urgency } from "./campaign-content.ts";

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
  urgency: Urgency;
  startsAt: string;
  endsAt: string;
  /** When this showing stops. Missing until its migration is applied. */
  showsUntil?: string | null;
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
  /** The server's clock when this was sent, because a TV's own clock can be wrong. */
  serverTime?: string;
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

/** Leaves out items that have stopped showing. Returns the same payload when there are none. */
export function withoutEndedItems(payload: ActivePlayerPayload, serverNow: number): ActivePlayerPayload {
  if (!payload.playlist) return payload;
  const items = payload.playlist.items.filter((item) => !(Date.parse(item.showsUntil ?? item.endsAt) <= serverNow));
  return items.length === payload.playlist.items.length ? payload : { ...payload, playlist: { ...payload.playlist, items } };
}
