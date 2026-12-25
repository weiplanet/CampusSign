// Lets a paired TV start again and keep playing without a connection. The network always
// comes first, and the saved copy is used only when the server cannot be reached.
// src/lib/saved-playback.ts fills the cache.
const cacheName = "campussign-player";
const savedPlayer = "/player/saved";
const patienceMs = 10_000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  // TVs start at /pair or at their own player address.
  if (request.mode === "navigate") {
    if (pathname === "/pair" || pathname.startsWith("/player/")) event.respondWith(openPage(request, pathname));
  } else if (pathname.startsWith("/_next/static/") || /^\/api\/player\/[^/]+\/media$/.test(pathname)) {
    event.respondWith(networkFirst(request, async () => ranged(request, await saved(request.url))));
  }
});

function saved(url) {
  return caches.match(url, { cacheName, ignoreVary: true });
}

async function networkFirst(request, fallback) {
  let timer;
  const tooSlow = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("The server did not answer.")), patienceMs); });
  try {
    const response = await Promise.race([fetch(request), tooSlow]);
    return response.status < 500 ? response : await fallback() ?? response;
  } catch {
    return await fallback() ?? Response.error();
  } finally {
    clearTimeout(timer);
  }
}

function openPage(request, pathname) {
  return networkFirst(request, async () => {
    const page = await saved(savedPlayer);
    return page && pathname !== savedPlayer ? Response.redirect(savedPlayer) : page;
  });
}

// Browsers ask for videos in parts.
async function ranged(request, response) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!response || !range) return response;
  const file = await response.blob();
  const start = Number(range[1]);
  const end = range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${file.size}`,
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
    },
  });
}
