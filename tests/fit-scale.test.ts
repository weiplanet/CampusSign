import assert from "node:assert/strict";
import test from "node:test";
import { fitScale } from "../src/lib/fit-scale.ts";

test("copy that already fits keeps its full size", () => {
  assert.equal(fitScale(() => true), 1);
});

test("long copy shrinks to just under the largest size that fits", () => {
  const scale = fitScale((candidate) => candidate <= 0.62);
  assert.ok(scale <= 0.62 && scale > 0.6, `got ${scale}`);
});

test("copy that never fits stops at the minimum", () => {
  assert.equal(fitScale(() => false, 0.25), 0.25);
});
