import test from "node:test";
import assert from "node:assert/strict";
import { compatible, harmonic, matches } from "../src/match.js";
import { analyze, stretch } from "../src/dsp.js";
test("Camelot same, relative, adjacent and wraparound", () => {
  for (let pair of [
    ["8A", "8A"],
    ["8A", "8B"],
    ["7A", "8A"],
    ["1B", "12B"],
  ])
    assert.ok(harmonic(...pair));
  for (let pair of [
    ["?", "?"],
    ["8A", "9B"],
    ["1A", "11A"],
    ["13B", "1B"],
  ])
    assert.ok(!harmonic(...pair));
});
let a = { id: 1, key: "8A", bpm: 100 };
test("six percent is inclusive in both directions", () => {
  for (let bpm of [94, 106]) assert.ok(compatible(a, { ...a, bpm }));
  for (let bpm of [93.9, 106.1, 0]) assert.ok(!compatible(a, { ...a, bpm }));
});
test("skip self and prefer unplayed matches", () => {
  let b = { ...a, id: 2, bpm: 102 },
    c = { ...a, id: 3, bpm: 105 };
  assert.deepEqual(matches(a, [a, b, c], [2]), [c, b]);
});
let sr = 12000;
for (let bpm of [90, 120, 128, 155])
  test("pulse train at " + bpm, () => {
    let x = new Float32Array(sr * 20);
    for (let t = 0.15; t < 20; t += 60 / bpm)
      x.fill(0.9, Math.round(t * sr), Math.round(t * sr) + 100);
    let r = analyze(x, sr);
    assert.ok(Math.abs(r.bpm - bpm) < 0.5, String(r.bpm));
    assert.ok(Math.abs(r.phase - 0.15) < 0.02, String(r.phase));
  });
test("silence has no beat or key", () => {
  let r = analyze(new Float32Array(sr * 2), sr);
  assert.equal(r.bpm, 0);
  assert.equal(r.key, "?");
});
test("stereo pitch lock changes duration and preserves a 440 Hz tone", () => {
  let x = Float32Array.from({ length: sr * 3 }, (_, i) =>
    Math.sin((2 * Math.PI * 440 * i) / sr),
  );
  let [l, r] = stretch([x, x], 1.05, sr);
  assert.equal(l.length, Math.floor(x.length / 1.05));
  assert.deepEqual(l, r);
  let n = 0;
  for (let i = sr; i < sr * 2; i++) if (l[i] < 0 && l[i + 1] >= 0) n++;
  assert.ok(Math.abs(n - 440) < 3, String(n));
});
import { genreOf } from "../src/library.js";
test("reads current and legacy genre tags", () => {
  assert.equal(genreOf({ genres: ["House", "Techno"] }), "House");
  assert.equal(genreOf({ genre: ["Pop"] }), "Pop");
  assert.equal(genreOf({}), "Unknown");
});
