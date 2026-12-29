import test from "node:test";
import assert from "node:assert/strict";
import { OfflineAudioContext } from "node-web-audio-api";
import { Mixer } from "../src/engine.js";
import { transitions } from "../src/transitions.js";

const rate = 44100;
function fixture(seconds = 5) {
  const ctx = new OfflineAudioContext(2, Math.round(rate * seconds), rate);
  const mix = new Mixer(
    () => {},
    (msg) => assert.fail(msg),
    ctx,
  );
  mix.fx.apply({ mode: "Off" });
  mix.bars = 4;
  for (const d of mix.decks) {
    // Independent calibration frequencies on opposite sides make leakage visible.
    d.track = {
      duration: 12,
      id: String(d.i),
      title: "test",
      phase: 0,
      bpm: 120,
      key: "8A",
    };
    d.buf = ctx.createBuffer(2, 12 * rate, rate);
    const a = d.buf.getChannelData(d.i);
    for (let j = 0; j < a.length; j++)
      a[j] = 0.22 * Math.sin((j * 2 * Math.PI * (d.i ? 683 : 241)) / rate);
  }
  mix.start(mix.decks[0]);
  mix.next = mix.decks[1].track;
  return mix;
}
function rms(data, start, seconds = 0.1) {
  const idx = Math.floor(start * rate);
  let sum = 0;
  const n = Math.round(seconds * rate);
  for (let i = idx; i < idx + n; i++) sum += data[i] ** 2;
  return Math.sqrt(sum / n);
}

test("Render every Smart Mix transition, check stereo deck handoff and dry/tail levels", async () => {
  const fingerprints = new Set();
  for (const [fx, meta] of Object.entries(transitions)) {
    const m = fixture(5.5),
      [a, b] = m.decks;
    const first = a.buf.getChannelData(0).slice(0, rate);
    m.smart = { fx, amount: 100, queue: [b.track], history: [] };
    m.bars = 2; // Short test render at 120 BPM.
    await m.schedule(true);
    const p = m.plan;
    assert.equal(p.fx, fx);
    assert.equal(p.start, 0.5);
    assert.equal(b.start, meta.solo ? p.end : p.start);
    if (fx === "Loop roll") assert.equal(p.extras.length, 15);
    if (fx === "Backspin")
      assert.deepEqual(first, a.buf.getChannelData(0).slice(0, rate));
    const buffer = await m.ctx.startRendering(),
      left = buffer.getChannelData(0),
      right = buffer.getChannelData(1);
    assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite), fx);
    assert.ok(
      rms(left, 0.2) > 0.05 && rms(right, 0.2) < 0.00001,
      fx + " starts with A only",
    );
    assert.ok(rms(right, p.end + 0.25) > 0.045, fx + " ends with B");
    const tail = rms(left, p.end + 0.03);
    if (fx === "Echo" || fx === "Reverb out")
      assert.ok(tail > 0.0001, fx + " has an audible tail");
    else assert.ok(tail < 0.00001, fx + " A is silent after the handoff");
    if (meta.solo)
      assert.ok(
        rms(right, p.end - 0.2) < 0.00001,
        fx + " keeps the new intro intact",
      );
    if (fx === "Beat chop") {
      assert.ok(rms(right, 1.1) > 0.05);
      assert.ok(rms(right, 1.6) < 0.00001);
    }
    m.tick();
    assert.equal(m.active, 1);
    assert.equal(m.plan, null);
    assert.equal(m.smart.queue.length, 0);
    // Compare a sparse set of samples to catch two names mapped to the same mix.
    fingerprints.add(
      Array.from({ length: 500 }, (_, i) =>
        left[rate / 2 + 423 * i].toFixed(5),
      ).join(),
    );
  }
  assert.equal(fingerprints.size, Object.keys(transitions).length);
});
test("Canceling a queued roll restores A, with no ghost slices or B playback", async () => {
  const m = fixture(3);
  m.mixFx = "Loop roll";
  await m.schedule(true);
  assert.equal(m.plan.fx, "Loop roll");
  m.cancel();
  assert.equal(m.decks[1].src, null);
  const b = await m.ctx.startRendering();
  for (const time of [0.2, 0.7, 1.65, 2.7]) {
    assert.ok(rms(b.getChannelData(0), time) > 0.08);
    assert.ok(rms(b.getChannelData(1), time) < 0.0001);
  }
});
test("Automatic Pro scheduling uses the outro and respects a change before it starts", async () => {
  const m = fixture(0.2);
  m.mixFx = "Smooth";
  await m.schedule(false);
  assert.equal(m.plan.start, 4);
  m.next = m.plan.to.track;
  m.cancel();
  m.mixFx = "Backspin";
  await m.schedule(false);
  assert.equal(m.plan.start, 11.5);
  assert.equal(m.plan.to.start, 12);
  assert.equal(m.plan.fx, "Backspin");
  await m.ctx.startRendering();
});
