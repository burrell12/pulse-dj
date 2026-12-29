import { transitions } from "./transitions.js";
import { harmonic } from "./match.js";
export const styles = {
  Party: { energy: 8, bars: 8, fx: "Bass swap" },
  Chill: { energy: 3, bars: 16, fx: "Smooth" },
  Club: { energy: 9, bars: 4, fx: "Drop" },
  Rap: { energy: 7, bars: 4, fx: "Echo" },
  "R&B": { energy: 5, bars: 8, fx: "Smooth" },
};
// Target a sustained high-energy section. Snap the start to a four-beat grid.
export function segment(t, amount = 100) {
  const { peaks = [], duration, bpm, phase = 0 } = t;
  if (amount === 100 || !peaks.length) return { start: 0, end: duration };
  const n = peaks.length,
    len = Math.max(1, Math.round((n * amount) / 100)),
    sum = [0];
  for (const p of peaks)
    sum.push(sum.at(-1) + Math.sqrt(Math.min(1, Math.abs(p))));
  let best = -Infinity,
    index = 0;
  for (let i = 0; i <= n - len; i++) {
    const score =
      sum[i + len] - sum[i] - 0.025 * len * Math.abs((i + len / 2) / n - 0.53);
    if (score > best) {
      best = score;
      index = i;
    }
  }
  const seconds = (duration * amount) / 100;
  const grid = bpm ? 240 / bpm : 0.1;
  const start = Math.max(
    0,
    Math.min(
      duration - seconds,
      phase + grid * Math.round(((index * duration) / n - phase) / grid),
    ),
  );
  return { start, end: start + seconds };
}
export function nextCost(a, b, style) {
  const delta = a.bpm && b.bpm ? Math.abs(b.bpm / a.bpm - 1) : 1;
  const key = harmonic(a.key, b.key);
  return (
    (delta > 0.060000001 ? 50 : 0) +
    (key ? 0 : 24) +
    Math.min(1, delta) * 100 +
    Math.abs(b.energy - styles[style].energy) * 2 +
    Math.abs(b.energy - a.energy) * 0.6
  );
}
export function arrange(first, pool, style) {
  const rest = [
      ...new Map(
        pool.filter((t) => t.id !== first.id).map((t) => [t.id, t]),
      ).values(),
    ],
    order = [];
  let a = first;
  // Bound planning time for very large crates.
  while (rest.length && order.length < 100) {
    let best = 0,
      cost = Infinity;
    for (let i = 0; i < rest.length; i++) {
      let c = nextCost(a, rest[i], style);
      if (c < cost) {
        cost = c;
        best = i;
      }
    }
    a = rest.splice(best, 1)[0];
    order.push(a);
  }
  return order.concat(rest);
}
export function transition(target, bpm, requested) {
  const ratio = target && bpm ? target / bpm : 0;
  if (!ratio || Math.abs(ratio - 1) > 0.065) {
    const safe =
      transitions[requested]?.solo ||
      requested === "Hard cut" ||
      requested === "Reverb out";
    return { rate: 1, fx: safe ? requested : "Echo", synced: false };
  }
  return { rate: ratio, fx: requested, synced: true };
}
