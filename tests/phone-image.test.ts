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

test("a copy is made once", async () => {
  const bytes = await picture(20, 20).png().toBuffer();
  let loads = 0;
  const load = () => { loads += 1; return reply(bytes)(); };
  await Promise.all([phoneCopy("once", load), phoneCopy("once", load)]);
  assert.equal(loads, 1);
});

test("a failure is remembered for ten minutes, then tried again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const bytes = await picture(20, 20).png().toBuffer();
  await assert.rejects(phoneCopy("retry", async () => new Response(null, { status: 502 })), /502/);
  await assert.rejects(phoneCopy("retry", reply(bytes)), /502/);
  t.mock.timers.tick(10 * 60 * 1000);
  assert.ok(await phoneCopy("retry", reply(bytes)));
});

test("other formats, oversized files and huge pictures are refused", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  await assert.rejects(phoneCopy("svg", reply(svg)), /not a JPEG or PNG/);
  await assert.rejects(phoneCopy("gif", reply(await picture(10, 10).gif().toBuffer())), /not a JPEG or PNG/);
  await assert.rejects(phoneCopy("heavy", reply(Buffer.alloc(25 * 1024 * 1024 + 1))), /too large/);
  await assert.rejects(phoneCopy("huge", reply(await picture(10_000, 6_500).png().toBuffer())), /pixel limit/);
  assert.ok(await phoneCopy("after a failure", reply(await picture(20, 20).png().toBuffer())));
});

test("a stalled download is dropped, and pictures behind it do not wait forever", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const bytes = await picture(20, 20).png().toBuffer();
  let behindLoads = 0;
  const load = () => { behindLoads += 1; return reply(bytes)(); };
  const stalled = assert.rejects(phoneCopy("stalled", async () => new Response(new ReadableStream())), /too long to download/);
  const behind = assert.rejects(phoneCopy("behind", load), /waiting/);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(behindLoads, 0, "a waiting picture was downloaded early");
  t.mock.timers.tick(10_000);
  await Promise.all([stalled, behind]);
  assert.ok(await phoneCopy("behind", load));
  await assert.rejects(phoneCopy("stalled", load), /too long to download/);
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
