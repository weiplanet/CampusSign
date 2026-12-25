import sharp from "sharp";

/** Sharp on a phone, without sending a full-size poster over mobile data. */
const phoneWidth = 1080;
const maxCopies = 100;
// Anyone with the link can ask for a copy, so an odd or huge file must not tie up the server.
// Pictures over these limits are sent as they are.
const maxBytes = 25 * 1024 * 1024;
const maxPixels = 64_000_000;
const maxSeconds = 10;
const retryAfterMs = 10 * 60 * 1000;

const copies = new Map<string, Promise<Buffer<ArrayBuffer>>>();
let lastConversion: Promise<unknown> = Promise.resolve();

async function readPicture(original: Response, signal: AbortSignal) {
  if (!original.ok || !original.body) throw new Error(`The original picture returned ${original.status}.`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of original.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>(), { signal })) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("The picture file is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Gives up on a stalled download, so it cannot hold up the pictures behind it. */
async function download(load: () => Promise<Response>) {
  const controller = new AbortController();
  const stalled = new Promise<never>((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(controller.signal.reason));
  });
  const timer = setTimeout(() => controller.abort(new Error("The picture took too long to download.")), maxSeconds * 1000);
  try {
    return await Promise.race([load().then((original) => readPicture(original, controller.signal)), stalled]);
  } finally {
    clearTimeout(timer);
  }
}

async function makeSmaller(picture: Buffer) {
  // The stored type is only what the uploader's browser claimed. Read nothing but real JPEG and PNG files.
  if (!["ffd8ff", "89504e"].includes(picture.toString("hex", 0, 3))) throw new Error("The file is not a JPEG or PNG.");
  // Phones record a photo's rotation beside it. autoOrient applies it before that note is dropped.
  const small = await sharp(picture, { limitInputPixels: maxPixels })
    .autoOrient()
    .resize({ width: phoneWidth, withoutEnlargement: true })
    .webp({ quality: 80 })
    .timeout({ seconds: maxSeconds })
    .toBuffer();
  return Buffer.from(small);
}

/**
 * A smaller copy of a stored picture, made the first time a phone asks for it.
 * Check that the picture is still public before every call. Stored files never change,
 * so a copy stays right for as long as it is kept in memory.
 */
export function phoneCopy(storagePath: string, load: () => Promise<Response>) {
  const kept = copies.get(storagePath);
  if (kept) return kept;

  const askedAt = Date.now();
  let started = false;
  // One at a time, download included, so pictures waiting their turn use no memory.
  const copy = lastConversion.then(async () => {
    if (Date.now() - askedAt >= maxSeconds * 1000) throw new Error("Too many pictures are waiting.");
    started = true;
    return makeSmaller(await download(load));
  });
  lastConversion = copy.catch(() => {});
  copies.set(storagePath, copy);
  copy.catch(() => {
    const forget = () => { if (copies.get(storagePath) === copy) copies.delete(storagePath); };
    // Remember a failure for a while, so a bad picture is not tried again on every visit.
    // A picture that never got its turn may be fine, so the next visit can try it.
    if (started) setTimeout(forget, retryAfterMs).unref();
    else forget();
  });
  const oldest = copies.keys().next().value;
  if (copies.size > maxCopies && oldest !== undefined) copies.delete(oldest);
  return copy;
}
