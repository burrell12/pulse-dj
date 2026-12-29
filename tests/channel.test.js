import test from "node:test";
import assert from "node:assert/strict";
import { wrap, beatLoop, transpose, loopSource } from "../src/channel.js";
test("quantize beat loops and clamp at end", () => {
  let t = { bpm: 120, phase: 0.1, duration: 20 };
  assert.deepEqual(beatLoop(t, 1.3, 4), { start: 1.1, end: 3.1 });
  assert.equal(beatLoop(t, 19, 8).end, 20);
});
test("wrap offsets after several repeat cycles", () => {
  assert.equal(wrap(12.5, { start: 2, end: 4 }), 2.5);
  assert.equal(wrap(2.25, null), 2.25);
});
test("apply loop timings to every stretched layer", () => {
  let d = { base: 1.25, src: {}, others: [{}], loop: { start: 10, end: 15 } };
  loopSource(d);
  assert.deepEqual(d.src, { loop: true, loopStart: 8, loopEnd: 12 });
  assert.deepEqual(d.others[0], d.src);
  d.loop = null;
  loopSource(d);
  assert.equal(d.src.loop, false);
});
test("key shifts wrap around the Camelot ring", () => {
  assert.equal(transpose("8B", 1), "3B");
  assert.equal(transpose("8A", -1), "1A");
  assert.equal(transpose("8A", 12), "8A");
  assert.equal(transpose("?", 2), "?");
});
