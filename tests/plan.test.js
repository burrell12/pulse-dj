import test from "node:test";
import assert from "node:assert/strict";
import { arrange, segment, transition, styles } from "../src/plan.js";
const a = {
  id: 1,
  key: "8A",
  energy: 6,
  bpm: 120,
  duration: 120,
  phase: 0,
  peaks: Array.from({ length: 1200 }, (_, i) =>
    i >= 400 && i < 700 ? 0.85 : 0.04,
  ),
};
test("select a loud 25% window on the bar", () => {
  assert.deepEqual(segment(a, 25), { start: 40, end: 70 });
});
test("all lengths fit the track and full preserves intro", () => {
  for (let n of [25, 50, 75, 100]) {
    const x = segment(a, n);
    assert.equal(x.end - x.start, 1.2 * n);
    assert.ok(x.start >= 0 && x.end <= a.duration);
  }
  assert.equal(segment(a, 100).start, 0);
});
test("no tempo or waveform falls back safely", () => {
  assert.deepEqual(segment({ ...a, peaks: [] }, 25), { start: 0, end: 120 });
  assert.ok(Number.isFinite(segment({ ...a, bpm: 0 }).end));
});
test("no repeated ids and compatible before incompatible", () => {
  let b = { ...a, id: 2, key: "2B" },
    c = { ...a, id: 3, bpm: 121, key: "9A" };
  assert.deepEqual(
    arrange(a, [a, b, c, b, c], "Party").map((t) => t.id),
    [3, 2],
  );
});
test("style steers otherwise similar transitions", () => {
  const b = { ...a, id: 2, energy: 3 },
    c = { ...a, id: 3, energy: 9 };
  assert.equal(arrange(a, [b, c], "Chill")[0].id, 2);
  assert.equal(arrange(a, [b, c], "Club")[0].id, 3);
  for (const s of Object.values(styles))
    assert.ok(["Echo", "Drop", "Bass swap", "Smooth"].includes(s.fx));
});
test("wide tempo gaps and missing beats use echo at original pitch and speed", () => {
  assert.equal(transition(120, 124, "Smooth").rate, 120 / 124);
  for (let bpm of [0, 74, 166])
    assert.deepEqual(transition(120, bpm, "Bass swap"), {
      rate: 1,
      fx: "Echo",
      synced: false,
    });
});
