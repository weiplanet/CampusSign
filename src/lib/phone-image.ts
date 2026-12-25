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

async function readPicture(original: Response) {
  if (!original.ok || !original.body) throw new Error(`The original picture returned ${original.status}.`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of original.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("The picture file is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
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

  const copy = load().then(readPicture).then((picture) => {
    // One at a time, so many pictures at once cannot use up memory.
    const conversion = lastConversion.then(() => makeSmaller(picture));
    lastConversion = conversion.catch(() => {});
    return conversion;
  });
  copies.set(storagePath, copy);
  // Remember a failure for a while, so a bad picture is not tried again on every visit.
  copy.catch(() => setTimeout(() => {
    if (copies.get(storagePath) === copy) copies.delete(storagePath);
  }, retryAfterMs).unref());
  const oldest = copies.keys().next().value;
  if (copies.size > maxCopies && oldest !== undefined) copies.delete(oldest);
  return copy;
}
