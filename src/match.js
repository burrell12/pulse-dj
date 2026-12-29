export function harmonic(a, b) {
  const parse = (s) =>
    /^(?:[1-9]|1[012])[AB]$/.test(s) ? [parseInt(s), s.slice(-1)] : null;
  const x = parse(a),
    y = parse(b);
  if (!x || !y) return false;
  const d = Math.abs(x[0] - y[0]);
  return d === 0 || (x[1] === y[1] && (d === 1 || d === 11));
}
export function compatible(a, b) {
  return (
    a.bpm > 0 &&
    Math.abs(b.bpm / a.bpm - 1) <= 0.060000001 &&
    harmonic(a.key, b.key)
  );
}
export function matches(a, tracks, used = []) {
  return tracks
    .filter((t) => t.id !== a.id && compatible(a, t))
    .sort(
      (x, y) =>
        Number(used.includes(x.id)) - Number(used.includes(y.id)) ||
        Math.abs(x.bpm - a.bpm) - Math.abs(y.bpm - a.bpm),
    );
}
