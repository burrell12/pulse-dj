export const defaults = {
  mode: "Off",
  sync: true,
  bars: 4,
  seconds: 10,
  depth: 78,
  bass: 2,
  room: 14,
  echo: 8,
};
export function settings(raw = {}) {
  const s = { ...defaults };
  if (["Off", "8D", "16D"].includes(raw.mode)) s.mode = raw.mode;
  if (typeof raw.sync === "boolean") s.sync = raw.sync;
  if ([1, 2, 4, 8, 16].includes(raw.bars)) s.bars = raw.bars;
  for (const [k, max, min] of [
    ["seconds", 30, 2],
    ["depth", 100, 0],
    ["bass", 9, 0],
    ["room", 100, 0],
    ["echo", 100, 0],
  ]) {
    if (Number.isFinite(raw[k]))
      s[k] = Math.min(max, Math.max(min, Math.round(raw[k])));
  }
  return s;
}
export function period(s, bpm) {
  return s.sync && bpm > 0 ? (240 * s.bars) / bpm : s.seconds;
}
export function orbit(turn, second = false) {
  const a = 2 * Math.PI * (second ? 0.5 - turn : turn);
  return [Math.sin(a), 0, -Math.cos(a)];
}
export class Spatial {
  constructor(c, input, output) {
    this.c = c;
    const gain = (level = 0) => {
      let n = c.createGain();
      n.gain.value = level;
      return n;
    };
    this.bypass = gain(1);
    input.connect(this.bypass).connect(output);
    this.feed = gain();
    input.connect(this.feed);
    this.shelf = c.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 140;
    this.feed.connect(this.shelf);
    this.mix = gain(1);
    this.dry = gain(1);
    this.shelf.connect(this.dry).connect(this.mix);
    this.full = gain();
    this.low = gain();
    this.high = gain();
    this.shelf.connect(this.full);
    for (let [type, node] of [
      ["lowpass", this.low],
      ["highpass", this.high],
    ]) {
      let f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = 900;
      f.Q.value = -3;
      this.shelf.connect(f).connect(node);
    }
    this.panners = [0, 1].map((i) => {
      let p = c.createPanner();
      p.panningModel = "HRTF";
      p.rolloffFactor = 0;
      p.positionZ.value = i ? 1 : -1;
      p.connect(this.mix);
      return p;
    });
    this.full.connect(this.panners[0]);
    this.low.connect(this.panners[0]);
    this.high.connect(this.panners[1]);
    this.reverb = c.createConvolver();
    this.room = gain();
    this.mix.connect(this.reverb).connect(this.room);
    this.delay = c.createDelay(2);
    this.delay.delayTime.value = 0.375;
    this.echo = gain();
    this.feedback = gain(0.27);
    this.mix.connect(this.delay).connect(this.feedback).connect(this.delay);
    this.delay.connect(this.echo);
    this.wet = gain();
    let limit = c.createDynamicsCompressor();
    limit.threshold.value = -5;
    limit.knee.value = 4;
    limit.ratio.value = 14;
    limit.attack.value = 0.003;
    limit.release.value = 0.18;
    for (let n of [this.mix, this.echo, this.room]) n.connect(limit);
    limit.connect(this.wet).connect(output);
    this.s = settings();
    this.clock = "";
    this.until = 0;
  }
  apply(raw) {
    let s = (this.s = settings(raw)),
      on = s.mode !== "Off",
      split = s.mode === "16D",
      d = s.depth / 100;
    if (on && !this.reverb.buffer) {
      let n = Math.floor(this.c.sampleRate * 1.65),
        b = this.c.createBuffer(2, n, this.c.sampleRate);
      for (let k = 0; k < 2; k++) {
        let a = b.getChannelData(k);
        for (let i = 0; i < n; i++)
          a[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
      }
      this.reverb.buffer = b;
    }
    for (let [param, value] of [
      [this.bypass.gain, +!on],
      [this.feed.gain, +on],
      [this.wet.gain, +on],
      [this.shelf.gain, s.bass],
      [this.dry.gain, 1 - 0.91 * d],
      [this.full.gain, split ? 0 : d],
      [this.low.gain, split ? d : 0],
      [this.high.gain, split ? d : 0],
      [this.room.gain, s.room * 0.005],
      [this.echo.gain, s.echo * 0.005],
    ]) {
      param.setTargetAtTime(value, this.c.currentTime, 0.018);
    }
    if (!on) this.clock = "";
  }
  tick(deck) {
    const s = this.s,
      c = this.c,
      now = c.currentTime;
    if (s.mode === "Off") return 0;
    const bpm = (deck?.track?.bpm || 0) * (deck?.rate || 1),
      locked = s.sync && bpm > 0;
    const length = period(s, bpm),
      origin =
        locked && deck.src
          ? deck.start + (deck.track.phase - deck.offset) / deck.rate
          : 0;
    const key = [length, origin, locked, bpm].join(":");
    if (key !== this.clock || now >= this.until) {
      this.clock = key;
      this.until = now;
      for (let p of this.panners)
        for (let a of [p.positionX, p.positionZ]) {
          let v = a.value;
          a.cancelScheduledValues(now);
          a.setValueAtTime(v, now);
        }
      this.delay.delayTime.setTargetAtTime(
        locked ? Math.min(1.8, 45 / bpm) : 0.375,
        now,
        0.05,
      );
    }
    // Queue motion ahead of the UI on the same audio clock as both decks.
    while (this.until < now + 0.45) {
      this.until += 0.025;
      this.panners.forEach((p, i) => {
        let [x, , z] = orbit((this.until - origin) / length, i === 1);
        p.positionX.linearRampToValueAtTime(x, this.until);
        p.positionZ.linearRampToValueAtTime(z, this.until);
      });
    }
    return (now - origin) / length;
  }
}
