import test from "node:test";
import assert from "node:assert/strict";
import { transition } from "../src/plan.js";
import {
  transitions,
  timingLabel,
  durationFor,
  envelope,
  faderAt,
} from "../src/transitions.js";

test("Each effect has a bounded, ordered fader that starts on A and ends on B", () => {
  assert.equal(Object.keys(transitions).length, 12);
  for (const [key, meta] of Object.entries(transitions)) {
    for (const span of [0.05, 0.8, 8, 32]) {
      const dur = durationFor(key, 0.5, span);
      assert.ok(dur > 0 && dur <= span);
      assert.equal(Boolean(timingLabel(key)), !!meta.beats);
      const points = envelope(key, dur);
      assert.equal(faderAt(points, -3), 0);
      assert.equal(faderAt(points, dur + 1), 1);
      for (let i = 1; i < points.length; i++)
        assert.ok(points[i][0] > points[i - 1][0]);
      for (let i = 0; i <= 100; i++) {
        const x = faderAt(points, (dur * i) / 100);
        assert.ok(x >= 0 && x <= 1);
      }
    }
  }
});
test("A cut is short, a brake takes one beat, a roll takes one bar and a blend keeps its length", () => {
  for (const beat of [60 / 175, 0.5, 60 / 72]) {
    assert.equal(durationFor("Hard cut", beat, 8), 0.016);
    for (const fx of ["Backspin", "Vinyl brake"])
      assert.equal(durationFor(fx, beat, 8), beat);
    for (const fx of ["Drop", "Beat chop", "Loop roll"])
      assert.equal(durationFor(fx, beat, 8), 4 * beat);
    for (const fx of ["Reverb out", "Bass swap", "Filter sweep"])
      assert.equal(durationFor(fx, beat, 8), 8);
  }
});
test("Beat chop alternates decks; Drop waits three beats", () => {
  const p = envelope("Beat chop", 2);
  assert.deepEqual(
    [0.25, 0.75, 1.25, 1.75].map((t) => faderAt(p, t)),
    [0, 1, 0, 1],
  );
  assert.equal(faderAt(envelope("Drop", 2), 1.75), 0.5);
});
test("A wide tempo gap keeps solo finishes, cuts and reverb at normal speed", () => {
  for (const fx of [
    "Vinyl brake",
    "Loop roll",
    "Backspin",
    "Hard cut",
    "Reverb out",
  ])
    assert.deepEqual(transition(92, 155, fx), { rate: 1, fx, synced: false });
  assert.equal(transition(92, 155, "Beat chop").fx, "Echo");
  assert.equal(transition(92, 94, "Beat chop").synced, true);
});
