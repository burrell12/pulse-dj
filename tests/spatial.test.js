import { test } from "node:test";
import assert from "node:assert/strict";
import { settings, period, orbit } from "../src/spatial.js";
test("four bars lock to live tempo", () => {
  assert.equal(period(settings(), 120), 8);
  assert.equal(period(settings({ bars: 2 }), 96), 5);
});
test("free motion and unknown BPM use seconds", () => {
  assert.equal(period(settings({ sync: false, seconds: 7 }), 128), 7);
  assert.equal(period(settings(), 0), 10);
});
test("saved parameters stay within control ranges", () => {
  let s = settings({
    mode: "wrong",
    depth: -2,
    seconds: 0,
    bass: 22,
    echo: 101,
  });
  assert.deepEqual(
    [s.mode, s.depth, s.seconds, s.bass, s.echo],
    ["Off", 0, 2, 9, 100],
  );
});
test("unit circles rotate in opposite directions", () => {
  for (let second of [true, false]) {
    let [x, , z] = orbit(0, second),
      [a, , b] = orbit(0.25, second);
    assert.ok(Math.abs(Math.hypot(a, b) - 1) < 1e-6);
    assert.equal(Math.sign(x * b - a * z), second ? -1 : 1);
    assert.ok(Math.abs(orbit(1, second)[0] - x) < 1e-6);
  }
});
