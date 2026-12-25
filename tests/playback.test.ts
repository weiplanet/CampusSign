import assert from "node:assert/strict";
import test from "node:test";
import { buildPlaybackSlides, playbackSignature, withoutEndedItems, type ActivePlayerPayload, type PlaybackPlaylist } from "../src/lib/playback.ts";

const playlist: PlaybackPlaylist = {
  id: "playlist-1",
  name: "Toronto Reception default",
  items: [
    {
      id: "item-welcome",
      campaignId: "campaign-welcome",
      title: "Welcome to our Toronto campus",
      urgency: "normal",
      startsAt: "2026-07-17T00:00:00.000Z",
      endsAt: "2026-07-18T00:00:00.000Z",
      displayDurationSeconds: 10,
      media: null,
      variants: [
        { id: "variant-en", languageCode: "en", languageName: "English", headline: "Welcome", body: "Check in at reception.", displayDurationSeconds: 10 },
        { id: "variant-fr", languageCode: "fr", languageName: "French", headline: "Bienvenue", body: "Présentez-vous à la réception.", displayDurationSeconds: 10 },
      ],
    },
    {
      id: "item-event",
      campaignId: "campaign-event",
      title: "Event 202605",
      urgency: "normal",
      startsAt: "2026-07-17T00:00:00.000Z",
      endsAt: "2026-07-18T00:00:00.000Z",
      displayDurationSeconds: 12,
      media: { id: "asset-event", kind: "image", mimeType: "image/png", storagePath: "tenant/event.png", title: "Event 202605", url: "/media/event", pages: [] },
      variants: [],
    },
  ],
};

test("flattens campaign variants and media into an ordered screen rotation", () => {
  const slides = buildPlaybackSlides(playlist);

  assert.deepEqual(slides.map((slide) => [slide.kind, slide.campaign.title, slide.durationSeconds]), [
    ["text", "Welcome to our Toronto campus", 10],
    ["text", "Welcome to our Toronto campus", 10],
    ["media", "Event 202605", 12],
  ]);
});

test("expands a PDF into ordered replay slides", () => {
  const documentPlaylist: PlaybackPlaylist = {
    ...playlist,
    items: [{
      ...playlist.items[1],
      media: {
        id: "asset-handbook",
        kind: "document",
        mimeType: "application/pdf",
        storagePath: "tenant/handbook/source.pdf",
        title: "Student handbook",
        url: null,
        pages: [
          { pageNumber: 1, storagePath: "tenant/handbook/pages/0001.png", width: 1920, height: 1080, url: "/media/handbook/1" },
          { pageNumber: 2, storagePath: "tenant/handbook/pages/0002.png", width: 1920, height: 1080, url: "/media/handbook/2" },
        ],
      },
    }],
  };

  const slides = buildPlaybackSlides(documentPlaylist);
  assert.deepEqual(slides.map((slide) => [slide.id, slide.durationSeconds]), [
    ["item-event:page:1", 12],
    ["item-event:page:2", 12],
  ]);
});

test("returns no slides without a resolved playlist", () => {
  assert.deepEqual(buildPlaybackSlides(null), []);
});

test("changes the playback signature when the active item set changes", () => {
  const payload = {
    screen: { id: "screen-1", name: "Reception", campus: "Toronto", location: "Ground floor", orientation: "portrait" },
    configVersion: "2026-07-17T12:00:00.000Z",
    playlist,
  } satisfies ActivePlayerPayload;

  assert.notEqual(playbackSignature(payload), playbackSignature({
    ...payload,
    playlist: { ...playlist, items: playlist.items.slice(1) },
  }));
});

test("a display drops each notice when its own showing stops", () => {
  const [welcome, event] = playlist.items;
  const payload: ActivePlayerPayload = {
    screen: { id: "s", name: "Reception", campus: "Toronto", location: "Desk", orientation: "landscape" }, configVersion: "v1",
    playlist: { ...playlist, items: [{ ...welcome, showsUntil: "2026-07-17T13:00:00.000Z" }, event] },
  };
  const shown = (now: string) => withoutEndedItems(payload, Date.parse(now));
  assert.equal(shown("2026-07-17T12:59:59.000Z"), payload, "Nothing ended, so nothing should redraw");
  const later = shown("2026-07-17T13:00:00.000Z");
  assert.deepEqual(later.playlist?.items.map((item) => item.id), ["item-event"], "Without a stop time the overall end applies");
  assert.notEqual(playbackSignature(later), playbackSignature(payload), "The next refresh must be able to restore it");
  assert.deepEqual(shown("2026-07-18T00:00:00.000Z").playlist?.items, []);
  assert.equal(withoutEndedItems({ ...payload, playlist: null }, Date.now()).playlist, null);
});
