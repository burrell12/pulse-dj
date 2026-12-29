import { parseBlob } from "music-metadata";
let db;
export function openLibrary() {
  return new Promise((ok, no) => {
    const req = indexedDB.open("pulse-local", 1);
    req.onupgradeneeded = () => {
      for (let name of ["tracks", "files", "crates"])
        req.result.createObjectStore(name);
    };
    req.onsuccess = () => {
      db = req.result;
      ok();
    };
    req.onerror = () => no(req.error);
  });
}
export function read(store, key) {
  return new Promise((ok, no) => {
    const s = db.transaction(store).objectStore(store),
      q = key ? s.get(key) : s.getAll();
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
}
export function save(t, file, store = "tracks") {
  return new Promise((ok, no) => {
    let tx = db.transaction(file ? [store, "files"] : [store], "readwrite");
    tx.objectStore(store).put(t, t.id);
    if (file) tx.objectStore("files").put(file, t.id);
    tx.oncomplete = ok;
    tx.onabort = () => no(tx.error);
  });
}
export function processAudio(buf, r) {
  return new Promise((ok, no) => {
    let w = new Worker("worker.js"),
      ch = Array.from(
        { length: r ? Math.min(2, buf.numberOfChannels) : 1 },
        (_, i) => buf.getChannelData(i).slice(),
      );
    w.onmessage = (e) => {
      w.terminate();
      ok(e.data);
    };
    w.onerror = (e) => {
      w.terminate();
      no(new Error(e.message || "Audio processing failed"));
    };
    w.postMessage(
      { ch, r, sr: buf.sampleRate },
      ch.map((x) => x.buffer),
    );
  });
}
export async function ingest(ctx, file, id) {
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  let meta = {};
  try {
    meta = (await parseBlob(file, { duration: false })).common;
  } catch {}
  const picture = meta.picture?.[0];
  let art =
    picture && picture.data.length < 4e6
      ? new Blob([picture.data], { type: picture.format })
      : null;
  let t = {
    id,
    title: meta.title || file.name.replace(/\.[^.]+$/, ""),
    artist: meta.artist || "Unknown artist",
    genre: genreOf(meta),
    art,
    duration: buf.duration,
    ...(await processAudio(buf)),
  };
  await save(t, file);
  return t;
}
// Calibration signals: metronome impulses and a short fixed pitch reference.
export function signal(t, sr, buf) {
  let step = 60 / t.bpm,
    peaks = Array(1200).fill(0),
    x = buf?.getChannelData(0);
  for (let k = 0; k < t.beats * 4; k++) {
    let p = Math.round((k * step * sr) / 4),
      amp =
        k % 16 === 0 ? 0.88 : k % 4 === 0 ? 0.62 : k % 2 === 0 ? 0.24 : 0.06;
    amp *= 0.8 + 0.2 * Math.sin(k * 0.12 + t.seed);
    if (k % 4 && Math.sin(k * t.seed) < -0.45) continue;
    for (let j = 0; j < sr * 0.12; j++) {
      let s = j / sr,
        v =
          amp *
          Math.exp(-s * (k % 4 ? 110 : 36)) *
          Math.sin(6.283 * s * (k % 4 ? 1800 : 110 + 250 * Math.exp(-s * 65)));
      if (k % 16 === 0)
        v +=
          0.11 * Math.sin(6.283 * s * t.freq) * Math.sin((Math.PI * s) / 0.12);
      if (x) x[p + j] = v;
      let b = Math.floor(((p + j) * 1200) / (sr * t.duration));
      peaks[b] = Math.max(peaks[b], Math.abs(v));
    }
  }
  return peaks;
}
export const demos = [
  "Phase Shift",
  "Night Signal",
  "After Hours",
  "Solar Drift",
  "Blue Static",
  "Low Orbit",
].map((title, i) => {
  let bpm = [120, 124, 118, 128, 100, 96][i],
    beats = 128 + 16 * i;
  let t = {
    id: "test" + i,
    title,
    artist: "Pulse • Calibration",
    genre: "Test signal",
    bpm,
    beats,
    seed: i + 1,
    key: ["8A", "9A", "8B", "9B", "5A", "6A"][i],
    freq: [440, 330, 262, 392, 262, 392][i],
    duration: (beats * 60) / bpm,
    energy: [7, 8, 6, 9, 4, 5][i],
    phase: 0,
  };
  t.peaks = signal(t, 4000);
  return t;
});
export function genreOf(meta) {
  return meta.genres?.[0] || meta.genre?.[0] || "Unknown";
}
