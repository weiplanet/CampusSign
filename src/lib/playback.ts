import { highestUrgency, type Urgency } from "./campaign-content.ts";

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
  /** Live now with a lower priority, for when `items` end. Missing until its migration is applied. */
  nextItems?: PlaybackItem[];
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
  const describe = (items: PlaybackItem[] = []) => items.map((item) => `${item.id}@${item.showsUntil ?? item.endsAt}`).join(",");
  return `${payload.configVersion ?? "none"}:${describe(payload.playlist?.items)}:${describe(payload.playlist?.nextItems)}`;
}

/**
 * Leaves out items that have stopped showing, and moves on to the next priority when none
 * are left. Returns the same payload when nothing changed.
 */
export function withoutEndedItems(payload: ActivePlayerPayload, serverNow: number): ActivePlayerPayload {
  const { playlist } = payload;
  if (!playlist) return payload;
  const { nextItems = [] } = playlist;
  const showing = (item: PlaybackItem) => !(Date.parse(item.showsUntil ?? item.endsAt) <= serverNow);
  const items = playlist.items.filter(showing);
  const waiting = nextItems.filter(showing);
  if (!items.length && waiting.length) {
    const next = highestUrgency(waiting);
    return { ...payload, playlist: { ...playlist, items: next, nextItems: waiting.filter((item) => !next.includes(item)) } };
  }
  if (items.length === playlist.items.length && waiting.length === nextItems.length) return payload;
  return { ...payload, playlist: { ...playlist, items, nextItems: waiting } };
}

function itemMediaUrls({ media }: PlaybackItem): string[] {
  if (!media) return [];
  return [media.url, ...media.pages.map((page) => page.url)].filter((url) => url !== null);
}

export function mediaUrls({ playlist }: ActivePlayerPayload): string[] {
  return [...new Set([...playlist?.items ?? [], ...playlist?.nextItems ?? []].flatMap(itemMediaUrls))];
}

/** What a TV keeps so it can start again without a connection. */
export type SavedPlayback = {
  payload: ActivePlayerPayload;
  /** The server's time minus the TV's own clock, when this was saved. */
  clockOffset: number;
};

/** Leaves out items whose files are not on the TV, because they would show as blank. */
export function withStoredMedia(payload: ActivePlayerPayload, stored: Set<string>): ActivePlayerPayload {
  if (!payload.playlist) return payload;
  const usable = (item: PlaybackItem) => itemMediaUrls(item).every((url) => stored.has(url));
  const { items, nextItems = [] } = payload.playlist;
  return { ...payload, playlist: { ...payload.playlist, items: items.filter(usable), nextItems: nextItems.filter(usable) } };
}

/** What may still show after a restart, going by the TV's clock as there is no server to ask. */
export function resumePlayback({ payload, clockOffset }: SavedPlayback, deviceNow: number): ActivePlayerPayload {
  const now = deviceNow + clockOffset;
  // A clock from before the save was reset by the restart, so nothing says what has ended.
  if (!(now >= Date.parse(payload.serverTime ?? ""))) return { ...payload, playlist: null };
  return withoutEndedItems({ ...payload, serverTime: new Date(now).toISOString() }, now);
}
