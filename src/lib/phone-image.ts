import sharp from "sharp";

/** Sharp on a phone, without sending a full-size poster over mobile data. */
const phoneWidth = 1080;
const maxCopies = 100;
const copies = new Map<string, Promise<Buffer<ArrayBuffer>>>();

/**
 * A smaller copy of a stored picture, made the first time a phone asks for it.
 * Check that the picture is still public before every call. Stored files never change,
 * so a copy stays right for as long as it is kept in memory.
 */
export function phoneCopy(storagePath: string, load: () => Promise<Response>) {
  const kept = copies.get(storagePath);
  if (kept) return kept;

  const copy = load().then(async (original) => {
    if (!original.ok) throw new Error(`The original picture returned ${original.status}.`);
    // Phones record a photo's rotation beside it. autoOrient applies it before that note is dropped.
    const small = await sharp(await original.arrayBuffer())
      .autoOrient()
      .resize({ width: phoneWidth, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return Buffer.from(small);
  });
  copies.set(storagePath, copy);
  copy.catch(() => copies.delete(storagePath));
  const oldest = copies.keys().next().value;
  if (copies.size > maxCopies && oldest !== undefined) copies.delete(oldest);
  return copy;
}
