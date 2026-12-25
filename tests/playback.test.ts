import assert from "node:assert/strict";
import test from "node:test";
import { buildPlaybackSlides, mediaUrls, playbackSignature, resumePlayback, withoutEndedItems, withStoredMedia, type ActivePlayerPayload, type PlaybackPlaylist } from "../src/lib/playback.ts";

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

const [welcome, event] = playlist.items;
const layered: ActivePlayerPayload = {
  screen: { id: "s", name: "Reception", campus: "Toronto", location: "Desk", orientation: "landscape" }, configVersion: "v1",
  serverTime: "2026-07-17T12:00:00.000Z",
  playlist: {
    ...playlist,
    items: [{ ...welcome, id: "emergency", urgency: "emergency", endsAt: "2026-07-17T13:00:00.000Z" }],
    nextItems: [
      { ...welcome, id: "standby", urgency: "standby", endsAt: "2026-08-01T00:00:00.000Z" },
      { ...event, endsAt: "2026-07-17T14:00:00.000Z" },
      { ...welcome, id: "ended-meanwhile", urgency: "important", endsAt: "2026-07-17T12:30:00.000Z" },
    ],
  },
};
const names = ({ playlist: shown }: ActivePlayerPayload) => [shown?.items.map((item) => item.id), shown?.nextItems?.map((item) => item.id)];

test("a display without a connection moves on to the next priority", () => {
  const at = (now: string, payload = layered) => withoutEndedItems(payload, Date.parse(now));
  assert.equal(at("2026-07-17T12:29:59.000Z"), layered);
  const normal = at("2026-07-17T13:00:00.000Z");
  assert.deepEqual(names(normal), [["item-event"], ["standby"]]);
  assert.deepEqual(names(at("2026-07-17T14:00:00.000Z", normal)), [["standby"], []]);
  assert.deepEqual(names(at("2026-09-01T00:00:00.000Z", normal)), [[], []]);
  assert.notEqual(playbackSignature(layered), playbackSignature({ ...layered, playlist: { ...layered.playlist!, nextItems: [] } }), "A change behind an emergency must reach the TV");
});

test("a saved copy leaves out items whose files are not on the TV", () => {
  assert.deepEqual(mediaUrls(layered), ["/media/event"]);
  assert.deepEqual(names(withStoredMedia(layered, new Set(["/media/event"]))), names(layered));
  assert.deepEqual(names(withStoredMedia(layered, new Set())), [["emergency"], ["standby", "ended-meanwhile"]]);
});

test("a restarted TV shows only what has not ended, even when its clock is wrong", () => {
  const fiveHoursFast = { payload: layered, clockOffset: -5 * 3_600_000 };
  assert.deepEqual(names(resumePlayback(fiveHoursFast, Date.parse("2026-07-17T17:29:00.000Z")))[0], ["emergency"]);
  const later = resumePlayback(fiveHoursFast, Date.parse("2026-07-17T18:30:00.000Z"));
  assert.deepEqual(names(later)[0], ["item-event"]);
  assert.equal(later.serverTime, "2026-07-17T13:30:00.000Z", "The countdown must continue from the corrected time");
  assert.equal(resumePlayback({ payload: layered, clockOffset: 0 }, 0).playlist, null, "A clock that was reset says nothing about what has ended");
});
