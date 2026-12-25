import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { phoneCopy } from "../src/lib/phone-image.ts";

const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "teal" } });
const reply = (bytes: Buffer) => async () => new Response(new Uint8Array(bytes));

test("large pictures are scaled down for phones and keep their shape", async () => {
  const { format, width, height } = await sharp(await phoneCopy("large", reply(await picture(4000, 2000).png().toBuffer()))).metadata();
  assert.deepEqual([format, width, height], ["webp", 1080, 540]);
});

test("small pictures are not enlarged", async () => {
  assert.equal((await sharp(await phoneCopy("small", reply(await picture(300, 200).png().toBuffer()))).metadata()).width, 300);
});

test("sideways phone photos are turned upright", async () => {
  const photo = await picture(4000, 2000).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const { width, height, orientation } = await sharp(await phoneCopy("photo", reply(photo))).metadata();
  assert.deepEqual([width, height, orientation], [1080, 2160, undefined]);
});

test("a copy is made once, and a failure is tried again", async () => {
  const bytes = await picture(20, 20).png().toBuffer();
  let loads = 0;
  const load = () => { loads += 1; return reply(bytes)(); };
  await Promise.all([phoneCopy("once", load), phoneCopy("once", load)]);
  assert.equal(loads, 1);

  await assert.rejects(phoneCopy("retry", async () => new Response(null, { status: 502 })), /502/);
  await assert.rejects(phoneCopy("retry", reply(Buffer.from("not a picture"))));
  assert.ok(await phoneCopy("retry", load));
});

test("old copies are dropped so memory stays bounded", async () => {
  const bytes = await picture(20, 20).png().toBuffer();
  let loads = 0;
  const load = () => { loads += 1; return reply(bytes)(); };
  await phoneCopy("first", load);
  await Promise.all(Array.from({ length: 100 }, (_, index) => phoneCopy(`later-${index}`, reply(bytes))));
  await phoneCopy("first", load);
  assert.equal(loads, 2);
});
