import { mediaUrls, playbackSignature, withStoredMedia, type ActivePlayerPayload, type SavedPlayback } from "@/lib/playback";

// public/player-sw.js uses the same names.
const cacheName = "campussign-player";
export const savedPlayerPath = "/player/saved";
const savedPayloadPath = "/player/saved.json";
/** Saving again now and then keeps the clock check recent and retries failed downloads. */
const saveAgainMs = 10 * 60_000;

let saving = false;
let lastSave = { signature: "", at: 0 };

async function download(cache: Cache, url: string) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  await cache.put(url, response);
}

async function storedPaths(cache: Cache) {
  return new Set((await cache.keys()).map(({ url }) => url.slice(window.location.origin.length)));
}

/** Saves the offline player page with its scripts, styles and fonts. Returns their addresses. */
async function savePlayerPage(cache: Cache): Promise<string[]> {
  const response = await fetch(savedPlayerPath, { cache: "no-store" });
  if (!response.ok) throw new Error(`${savedPlayerPath} answered ${response.status}`);
  const assets = [...new Set((await response.clone().text()).match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? [])];
  const stored = await storedPaths(cache);
  await Promise.all(assets.filter((url) => !stored.has(url)).map((url) => download(cache, url)));
  // Last, so the saved page never needs a file that is missing.
  await cache.put(savedPlayerPath, response);
  return assets;
}

/** Keeps what a paired TV needs to start again without a connection. Needs HTTPS or localhost. */
export async function savePlayback(payload: ActivePlayerPayload) {
  if (!("caches" in window) || !("serviceWorker" in navigator) || !payload.serverTime) return;
  const signature = playbackSignature(payload);
  if (saving || (signature === lastSave.signature && performance.now() - lastSave.at < saveAgainMs)) return;
  saving = true;
  lastSave = { signature, at: performance.now() };
  try {
    const clockOffset = Date.parse(payload.serverTime) - Date.now();
    const cache = await caches.open(cacheName);
    const savePayload = async () => {
      const copy: SavedPlayback = { payload: withStoredMedia(payload, await storedPaths(cache)), clockOffset };
      await cache.put(savedPayloadPath, Response.json(copy));
    };
    // First without waiting for new files, so a notice that was taken down is gone at once.
    await savePayload();
    // Limited to the pages a TV opens: /pair and /player.
    await navigator.serviceWorker.register("/player-sw.js", { scope: "/p", updateViaCache: "none" });
    const assets = await savePlayerPage(cache);

    const media = mediaUrls(payload);
    const stored = await storedPaths(cache);
    for (const url of media) {
      if (stored.has(url)) continue;
      // One file that is missing or too large must not stop the others.
      await download(cache, url).catch((error) => console.warn("Not saved for restarts:", error));
    }
    await savePayload();

    const wanted = new Set([savedPayloadPath, savedPlayerPath, ...assets, ...media]);
    for (const path of await storedPaths(cache)) if (!wanted.has(path)) await cache.delete(path, { ignoreVary: true });
  } catch (error) {
    console.error("This TV could not save its notices for restarts.", error);
  } finally {
    saving = false;
  }
}

export async function readSavedPlayback(): Promise<SavedPlayback | null> {
  if (!("caches" in window)) return null;
  const saved = await caches.match(savedPayloadPath, { cacheName });
  return saved ? await saved.json() as SavedPlayback : null;
}

/** For a TV that is no longer paired. */
export async function forgetPlayback() {
  if ("caches" in window) await caches.delete(cacheName);
}
