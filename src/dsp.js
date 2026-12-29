// Onset envelope at 200 Hz. Refine the period over several beats.
export function analyze(x, sr) {
  let hop = Math.round(sr / 200),
    hz = sr / hop,
    n = Math.floor(x.length / hop),
    e = new Float32Array(n),
    peaks = Array(1200).fill(0),
    prev = 0,
    total = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) {
      let a = x[j];
      v += a * a;
      let k = Math.floor((j * 1200) / x.length);
      peaks[k] = Math.max(peaks[k], Math.abs(a));
    }
    total += v;
    v = Math.sqrt(v / hop);
    e[i] = Math.max(0, v - prev);
    prev = 0.7 * v + 0.3 * prev;
  }
  function corr(l) {
    let s = 0;
    for (let i = l; i < n; i++) s += e[i] * e[i - l];
    return s / Math.max(1, n - l);
  }
  const scores = Array.from(
    { length: Math.ceil((hz * 60) / 70) * 2 + 4 },
    (_, i) => corr(i),
  );
  const smooth = (i) => scores[i] + 0.88 * (scores[i - 1] + scores[i + 1]);
  let score = 0,
    period = 0;
  for (let i = Math.ceil((hz * 60) / 180); i <= (hz * 60) / 70; i++) {
    let s = (smooth(i) + 0.5 * smooth(2 * i)) * (i < 100 ? 1.1 : 1);
    if (s > score) {
      period = i;
      score = s;
    }
  }
  let best = 0,
    lag = period;
  for (let i = period * 8 - 5; i <= period * 8 + 5 && i < n / 2 && i > 0; i++) {
    let s = corr(i);
    if (s > best) {
      best = s;
      lag = i / 8;
    }
  }
  let bpm = lag ? Math.round((600 * hz) / lag) / 10 : 0;
  if (Math.abs(bpm - Math.round(bpm)) < 0.22) bpm = Math.round(bpm);
  let phase = 0,
    max = 0;
  if (bpm)
    for (let i = 0; i < (60 * hz) / bpm; i++) {
      let s = 0;
      for (let j = i; j < Math.min(n, 120 * hz); j += (hz * 60) / bpm)
        s += e[Math.floor(j)];
      if (s > max) {
        max = s;
        phase = i / hz;
      }
    }
  return {
    bpm,
    phase,
    key: total ? keyOf(x, sr) : "?",
    energy: Math.min(
      10,
      Math.max(
        1,
        Math.round(12 + 3 * Math.log10(Math.sqrt(total / x.length) || 0.0001)),
      ),
    ),
    peaks,
  };
}
// Sampled Hann-window Goertzel chroma and Krumhansl-Schmuckler profiles.
function keyOf(x, sr) {
  const chroma = Array(12).fill(0),
    m = 2048,
    step = Math.max(1, Math.floor(sr / 6000)),
    frame = new Float32Array(m);
  for (let k = 1; k <= 42; k++) {
    let p = Math.floor(((x.length - m * step) * k) / 43);
    if (p < 0) break;
    for (let j = 0; j < m; j++)
      frame[j] = x[p + j * step] * (1 - Math.cos((2 * Math.PI * j) / m));
    for (let note = 36; note < 84; note++) {
      let c =
          2 *
          Math.cos((2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * step) / sr),
        a = 0,
        b = 0;
      for (let j = 0; j < m; j++) {
        let q = frame[j] + c * a - b;
        b = a;
        a = q;
      }
      chroma[note % 12] += Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
    }
  }
  let key = "?",
    best = 0;
  for (let [mode, weights] of [
    [
      "B",
      [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    ],
    [
      "A",
      [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
    ],
  ]) {
    let avg = weights.reduce((a, b) => a + b) / 12,
      norm = Math.sqrt(weights.reduce((a, b) => a + (b - avg) ** 2, 0));
    for (let r = 0; r < 12; r++) {
      let s =
        weights.reduce((a, b, i) => a + (b - avg) * chroma[(i + r) % 12], 0) /
        norm;
      if (s > best) {
        best = s;
        key = ((r * 7 + (mode === "B" ? 7 : 4)) % 12) + 1 + mode;
      }
    }
  }
  return key;
}
// Offline stereo WSOLA. Search a shared offset for both channels.
export function stretch(ch, r, sr) {
  const h = Math.round(0.036 * sr),
    w = Math.round(0.012 * sr),
    len = Math.floor(ch[0].length / r),
    out = ch.map(() => new Float32Array(len));
  for (let p = 0; p < len; p += h) {
    let start = Math.round(p * r),
      best = -Infinity,
      at = start;
    function search(lo, hi, inc, stride) {
      for (let j = Math.max(0, lo); j <= hi && j + h < ch[0].length; j += inc) {
        let xy = 0,
          xx = 1e-9;
        for (let i = 0; i < h && i + p < len; i += stride) {
          let v = ch[0][j + i];
          xy += v * out[0][p + i];
          xx += v * v;
        }
        let s = xy / Math.sqrt(xx);
        if (s > best) {
          best = s;
          at = j;
        }
      }
    }
    if (p) {
      search(start - w, start + w, 6, 16);
      let center = at;
      best = -Infinity;
      search(center - 6, center + 6, 1, 4);
    }
    ch.forEach((x, k) => {
      for (let i = 0; i < 2 * h && p + i < len; i++) {
        let f = p ? Math.min(1, i / h) : 1;
        out[k][p + i] = out[k][p + i] * (1 - f) + (x[at + i] || 0) * f;
      }
    });
  }
  return out;
}
