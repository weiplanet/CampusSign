import assert from "node:assert/strict";
import { demoWorkspace } from "../src/lib/demo-data.ts";

const base = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const health = await fetch(`${base}/api/health`);
assert.deepEqual(await health.json(), { ok: true, mode: "demo" });
const signIn = await fetch(`${base}/sign-in`);
assert.match(await signIn.text(), /Enter demo workspace/, "Start the app without Supabase before testing the demo.");

const screen = "11111111-1111-4111-8111-111111111111";
const active = `/api/player/${screen}/active`;
let cookie = "";
async function request(path, method = "GET", body, expected = 200) {
  const response = await fetch(base + path, {
    method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${result.error ?? response.status}`);
  const change = response.headers.get("set-cookie");
  if (change) {
    assert.match(change, /HttpOnly/i);
    assert.match(change, /Max-Age=3600/i);
    cookie = change.split(";")[0];
  }
  return result;
}

const initial = await request(active);
const [notice, guide] = initial.playlist.items;
assert.deepEqual(notice.variants.map((v) => v.languageCode), ["en", "fr", "zh-Hans"]);
assert.equal(guide.media.pages.length, 2);
for (const page of guide.media.pages) assert.equal((await fetch(base + page.url)).status, 200);
await request("/api/player/unknown/active", "GET", undefined, 404);

const content = {
  title: "Demo test", urgency: "normal", timezone: "America/Vancouver",
  startsAt: notice.startsAt, endsAt: notice.endsAt, displayDurationSeconds: 10,
  copyBlocks: [{ languageCode: "en", languageName: "English", headline: "Garden club", body: "Meet at noon." }],
};
const draft = { content, screenIds: [screen] };
const { campaignId } = await request("/api/campaigns", "POST", draft);
assert.equal((await request(active)).configVersion, initial.configVersion);
const publish = `/api/campaigns/${campaignId}/publish`;
await request(publish, "PATCH", { ...draft, screenIds: ["unknown"] }, 400);
await request(publish, "PATCH", draft);
const published = await request(active);
assert.equal(published.playlist.items[0].campaignId, campaignId);
content.copyBlocks[0].headline = "New headline";
await request(publish, "PATCH", draft);
const edited = await request(active);
assert.notEqual(edited.configVersion, published.configVersion);
assert.equal(edited.playlist.items[0].variants[0].headline, "New headline");

const media = {
  ...content, assetId: guide.media.id, screenIds: [screen], tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  displayDurationSeconds: 75,
};
await request("/api/media-campaigns", "POST", media);
const playlist = (await request(active)).playlist;
assert.equal(playlist.items[0].displayDurationSeconds, 75);
const itemIds = playlist.items.map((item) => item.id).reverse();
const order = `/api/playlists/${playlist.id}/order`;
// Studio must preserve expired and future assignments even though players omit them.
const inactive = demoWorkspace().playlist(screen).map((c) => c.id).filter((id) => !itemIds.includes(id));
await request(order, "PATCH", { itemIds: itemIds.slice(1) }, 409);
await request(order, "PATCH", { itemIds: [...itemIds, ...inactive] });
assert.deepEqual((await request(active)).playlist.items.map((item) => item.id), itemIds);

const campaign = `/api/campaigns/${campaignId}`;
const playing = async () => (await request(active)).playlist.items.map((item) => item.campaignId);
const copy = await request(`${campaign}/duplicate`, "POST");
assert.notEqual(copy.campaignId, campaignId);
assert.ok(!(await playing()).includes(copy.campaignId), "A duplicate must start as a draft");
await request(`${campaign}/take-down`, "POST");
assert.ok(!(await playing()).includes(campaignId), "A campaign that was taken down kept playing");
await request(`${campaign}/take-down`, "POST", undefined, 409);
await request(publish, "PATCH", draft);
assert.ok((await playing()).includes(campaignId));

// A repeat hides the notice on other days, and shows it again on its own day.
const today = new Date().getUTCDay() || 7;
const onDays = (days) => ({ ...draft, content: { ...content, timezone: "UTC", repeat: { days, from: "00:00", until: "23:59" } } });
await request(publish, "PATCH", onDays([today % 7 + 1]));
assert.ok(!(await playing()).includes(campaignId), "A repeating notice played on the wrong day");
// Nothing shows in the last minute of the day.
if (new Date().toISOString().slice(11, 16) < "23:58") {
  await request(publish, "PATCH", onDays([today]));
  assert.ok((await playing()).includes(campaignId), "A repeating notice is missing on its day");
}
await request(publish, "PATCH", onDays([]), 400);
await request(publish, "PATCH", draft);
assert.ok((await playing()).includes(campaignId));
const library = await (await fetch(`${base}/studio/campaigns?view=library`, { headers: { cookie } })).text();
assert.match(library, /Search files by title or campaign/);
assert.match(library, /Used in “/, "The library does not say which campaign uses a file");

// Templates are saved from an announcement, offered in the composer and private to this browser.
const composer = async () => (await fetch(`${base}/studio/campaigns/new`, { headers: { cookie } })).text();
const tenantId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const template = { name: "Garden wording", urgency: "normal", displayDurationSeconds: 10, copyBlocks: content.copyBlocks };
const { templateId } = await request("/api/templates", "POST", { tenantId, template });
await request("/api/templates", "POST", { tenantId, template }, 409);
await request("/api/templates", "POST", { tenantId, template: { ...template, name: " " } }, 400);
assert.match(await composer(), /Garden wording/);
assert.match(await composer(), /Choose screens by campus or tag/);
await request("/api/templates", "DELETE", { tenantId, templateId });
await request("/api/templates", "DELETE", { tenantId, templateId }, 404);
await request("/api/templates", "DELETE", { tenantId, templateId: "ef000000-0000-4000-8000-000000000001" });
const afterDeleting = await composer();
assert.doesNotMatch(afterDeleting, /Garden wording|School closed/);
assert.match(afterDeleting, /Club meeting/);

// A notice reaches one school's phones, without a TV, only when that screen is chosen.
const cedarPhones = "77777777-7777-4777-8777-777777777777";
const phones = async (school, language = "en") => (await fetch(`${base}/s/${school}`, { headers: { cookie, "Accept-Language": language } })).text();
assert.ok(!(await phones("demo-cedar-heights")).includes("New headline"), "A notice reached phones without being chosen");
await request(publish, "PATCH", { ...draft, screenIds: [cedarPhones] });
assert.match(await phones("demo-cedar-heights"), /New headline/);
assert.ok(!(await phones("demo-maple-grove")).includes("New headline"), "A notice reached another school's phones");
assert.match(await phones("demo-cedar-heights", "fr-CA,en;q=0.5"), /Rencontrez vos enseignants/);
assert.match(await phones("demo-cedar-heights", "de"), /Meet your teachers/);
const cedarPage = await phones("demo-cedar-heights");
assert.match(cedarPage, /Friday book exchange/);
for (const file of ["books.png", "guide-1.png", "guide-2.png"]) assert.ok(cedarPage.includes(`/demo/${file}`), `${file} is missing from phones`);
assert.ok(!cedarPage.includes("guide.pdf"), "The original PDF was linked from phones");
assert.match(await phones("demo-maple-grove"), /<video[^>]+art\.mp4/);
assert.equal((await fetch(`${base}/s/other`)).status, 404);
await request(`${campaign}/take-down`, "POST");
assert.ok(!(await phones("demo-cedar-heights")).includes("New headline"), "A notice that was taken down stayed on phones");

// Standby fills a phone page or TV only while nothing else is on it.
const standby = { content: { ...content, urgency: "standby" }, screenIds: [screen, cedarPhones] };
await request(publish, "PATCH", standby);
assert.ok(!(await phones("demo-cedar-heights")).includes("New headline"), "Standby was listed beside a notice");
assert.ok(!(await playing()).includes(campaignId), "Standby played beside a notice");
assert.ok((await request(active)).playlist.nextItems.some((item) => item.campaignId === campaignId), "A TV was not told what is next");
const beforeQuiet = cookie;
for (const id of demoWorkspace().playlist(cedarPhones).map((c) => c.id)) await request(`/api/campaigns/${id}/take-down`, "POST");
assert.match(await phones("demo-cedar-heights"), /New headline/);
for (const id of (await playing())) await request(`/api/campaigns/${id}/take-down`, "POST");
assert.deepEqual(await playing(), [campaignId], "Standby did not fill a quiet screen");
cookie = beforeQuiet;
await request(publish, "PATCH", draft);
// One campaign made here, then one sample campaign and one media campaign.
for (const id of [campaignId, notice.campaignId, guide.campaignId]) {
  await request(`/api/campaigns/${id}`, "DELETE");
  assert.ok(!(await playing()).includes(id), "A deleted campaign kept playing");
  await request(`/api/campaigns/${id}`, "DELETE", undefined, 404);
}

cookie = "";
assert.equal((await request(active)).configVersion, initial.configVersion, "Another visitor saw the changes");
cookie = "campussign-demo-v1=corrupt";
assert.equal((await request(active)).configVersion, initial.configVersion);
console.log("Demo playback, publishing, scheduling, repeats, ordering, take down, deletion, standby, phone pages and browser isolation passed.");
