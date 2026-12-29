export function wrap(time, loop) {
  if (!loop || time < loop.end) return time;
  return loop.start + ((time - loop.start) % (loop.end - loop.start));
}
export function beatLoop(t, p, n) {
  const beat = 60 / (t.bpm || 120);
  const start = Math.max(0, Math.floor((p - t.phase) / beat) * beat + t.phase);
  return { start, end: Math.min(start + n * beat, t.duration) };
}
export function route(c, master) {
  const gain = (v = 1) => {
    let n = c.createGain();
    n.gain.value = v;
    return n;
  };
  const filter = (type, hz, q = 0) => {
    let n = c.createBiquadFilter();
    n.type = type;
    n.frequency.value = hz;
    n.Q.value = q;
    return n;
  };
  const trim = gain(),
    high = filter("highshelf", 6500),
    mid = filter("peaking", 1100, 1),
    low = filter("lowshelf", 180);
  const tone = filter("lowpass", 20000, -3),
    volume = gain(),
    monitor = gain(0),
    meter = c.createAnalyser();
  meter.fftSize = 512;
  const bands = [900, 350, 90, 52, 8000].map((hz, i) =>
    filter("peaking", hz, [0.8, 1.2, 1.7, 2, 0.7][i]),
  );
  let tip = trim;
  for (let n of [...bands, low, mid, high, tone]) tip = tip.connect(n);
  const flange = c.createDelay(0.04),
    lfo = c.createOscillator(),
    width = gain(0.002),
    flangeMix = gain(0);
  flange.delayTime.value = 0.004;
  lfo.frequency.value = 0.28;
  lfo.connect(width).connect(flange.delayTime);
  lfo.start();
  const wah = filter("bandpass", 800, 3),
    wahMix = gain(0),
    sweep = c.createOscillator(),
    amount = gain(700);
  sweep.frequency.value = 0.64;
  sweep.connect(amount).connect(wah.frequency);
  sweep.start();
  const reverb = c.createConvolver(),
    room = gain(0),
    bus = gain(),
    direct = gain();
  tone.connect(direct).connect(bus);
  tone.connect(flange).connect(flangeMix).connect(bus);
  tone.connect(wah).connect(wahMix).connect(bus);
  tone.connect(reverb).connect(room).connect(bus);
  bus.connect(meter).connect(volume);
  bus.connect(monitor).connect(master);
  function effect(i, x) {
    if (i === 1 && x && !reverb.buffer) {
      const n = Math.floor(c.sampleRate * 1.8),
        b = c.createBuffer(2, n, c.sampleRate);
      for (let j = 0; j < 2; j++) {
        const a = b.getChannelData(j);
        for (let k = 0; k < n; k++)
          a[k] = (Math.random() * 2 - 1) * (1 - k / n) ** 3;
      }
      reverb.buffer = b;
    }
    [flangeMix, room, wahMix][i].gain.setTargetAtTime(
      x * [0.65, 0.8, 1.5][i],
      c.currentTime,
      0.015,
    );
    if (i === 2) direct.gain.setTargetAtTime(1 - 0.8 * x, c.currentTime, 0.015);
  }
  return { trim, high, mid, low, tone, volume, monitor, meter, bands, effect };
}
export function loopSource(d) {
  if (!d.src) return;
  for (let s of [d.src, ...(d.others || [])]) {
    s.loop = !!d.loop;
    if (d.loop) {
      s.loopStart = d.loop.start / d.base;
      s.loopEnd = d.loop.end / d.base;
    }
  }
}
export function meterLevel(a, samples) {
  a.getFloatTimeDomainData(samples);
  let peak = 0;
  for (let x of samples) peak = Math.max(peak, Math.abs(x));
  return Math.min(1, Math.sqrt(peak));
}
export function transpose(key, semitones) {
  if (!/^(?:[1-9]|1[012])[AB]$/.test(key)) return key;
  return ((parseInt(key) - 1 + 7 * semitones + 1200) % 12) + 1 + key.slice(-1);
}
