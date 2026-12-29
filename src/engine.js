import { transitions, automate, faderAt, durationFor } from "./transitions.js";
import { segment, transition } from "./plan.js";
import { route, wrap, loopSource, transpose } from "./channel.js";
import { Spatial } from "./spatial.js";
import { read, signal, processAudio } from "./library.js";
import { matches } from "./match.js";
export class Mixer {
  constructor(update, notice, context = new AudioContext()) {
    this.update = update;
    this.notice = notice;
    this.ctx = context;
    const c = this.ctx,
      master = c.createGain();
    master.gain.value = 0.66;
    this.master = master;
    this.out = c.createGain();
    this.meter = c.createAnalyser();
    this.meter.fftSize = 512;
    this.fx = new Spatial(c, master, this.out);
    this.out.connect(this.meter).connect(c.destination);
    this.monitorBus = c.createGain();
    this.monitorBus.connect(master);
    this.split = false;
    this.mono = c.createGain();
    this.mono.channelCount = 1;
    this.mono.channelCountMode = "explicit";
    this.monitorBus.channelCount = 1;
    this.monitorBus.channelCountMode = "explicit";
    this.merge = c.createChannelMerger(2);
    this.mono.connect(this.merge, 0, 1);
    this.merge.connect(c.destination);
    this.splitOutput = (on) => {
      this.split = on;
      this.meter.disconnect();
      this.monitorBus.disconnect();
      if (on) {
        this.meter.connect(this.mono);
        this.monitorBus.connect(this.merge, 0, 0);
      } else {
        this.meter.connect(c.destination);
        this.monitorBus.connect(master);
      }
    };
    this.decks = [0, 1].map((i) => {
      let gain = c.createGain(),
        lp = c.createBiquadFilter(),
        hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 20;
      lp.frequency.value = 20000;
      for (let f of [lp, hp]) f.Q.value = -3;
      const channel = route(c, this.monitorBus);
      const dry = c.createGain();
      dry.connect(hp).connect(lp).connect(channel.trim);
      channel.volume.connect(gain).connect(master);
      const echo = c.createDelay(1.5),
        send = c.createGain(),
        feedback = c.createGain();
      send.gain.value = 0;
      feedback.gain.value = 0.28;
      channel.volume.connect(send).connect(echo).connect(master);
      echo.connect(feedback).connect(echo);
      return {
        channel,
        send,
        echo,
        base: 1,
        i,
        gain,
        hp,
        dry,
        lp,
        offset: 0,
        rate: 1,
        sync: true,
        token: 0,
      };
    });
    this.bars = 8;
    this.mixFx = "EQ";
    this.active = 0;
    this.used = [];
    this.version = 0;
    this.fade(0);
  }
  get now() {
    return this.ctx.currentTime;
  }
  position(d) {
    return wrap(
      d.offset + (d.src ? Math.max(0, this.now - d.start) * d.rate : 0),
      d.loop,
    );
  }
  fade(x) {
    this.x = x;
    this.decks.forEach((d, i) =>
      d.gain.gain.setTargetAtTime(
        Math.cos(((i ? 1 - x : x) * Math.PI) / 2),
        this.now,
        0.005,
      ),
    );
  }
  stop(d) {
    if (d.src) {
      d.src.onended = null;
      d.src.stop();
      for (let s of d.others || []) s.stop();
      d.others = [];
      d.src = null;
    }
  }
  cancel() {
    ++this.version;
    let p = this.plan;
    if (!p) return;
    if (this.now < p.to.start) this.stop(p.to);
    for (const source of p.extras || []) source.stop();
    this.plan = null;
    for (let d of this.decks) {
      for (let a of [d.gain.gain, d.lp.frequency, d.hp.frequency])
        a.cancelScheduledValues(0);
      d.dry.gain.cancelScheduledValues(0);
      d.dry.gain.setValueAtTime(1, this.now);
      if (d.wash) {
        d.wash.gain.cancelScheduledValues(0);
        d.wash.gain.setTargetAtTime(0, this.now, 0.01);
      }
      d.send.gain.cancelScheduledValues(0);
      d.send.gain.setTargetAtTime(0, this.now, 0.01);
      d.hp.frequency.setTargetAtTime(20, this.now, 0.02);
      d.lp.frequency.setTargetAtTime(20000, this.now, 0.02);
    }
    this.fade(this.x);
  }
  async load(d, t, r = 1, shift = 0, anchor = r) {
    let token = ++d.token;
    d.window = null;
    d.loading = true;
    d.ejected = false;
    this.stop(d);
    if (d.track?.id !== t.id) {
      d.stems = null;
      d.cue = 0;
      d.inPoint = null;
      d.hot = JSON.parse(
        localStorage.getItem("cue:" + t.id) || "[null,null,null,null]",
      );
    }
    d.loop = null;
    d.shift = shift;
    d.anchor = anchor;
    d.base = r / 2 ** (shift / 12);
    d.pitch = +(100 * (r / anchor - 1)).toFixed(1);
    d.track = t;
    d.offset = 0;
    d.rate = r;
    d.buf = null;
    this.update();
    try {
      let c = this.ctx,
        b;
      if (t.beats) {
        b = c.createBuffer(
          1,
          Math.ceil(t.duration * c.sampleRate),
          c.sampleRate,
        );
        signal(t, c.sampleRate, b);
      } else
        b = await c.decodeAudioData(
          await (await read("files", t.id)).arrayBuffer(),
        );
      if (token !== d.token) return;
      if (d.base !== 1) {
        let channels = await processAudio(b, d.base);
        if (token !== d.token) return;
        b = c.createBuffer(channels.length, channels[0].length, b.sampleRate);
        channels.forEach((a, i) => b.copyToChannel(a, i));
      }
      d.buf = b;
    } finally {
      if (token === d.token) {
        d.loading = false;
        this.update();
      }
    }
  }
  start(d, when = this.now, offset = d.offset) {
    if (this.streaming) return;
    if (!d.buf) throw Error("Load a track first");
    this.stop(d);
    d.offset = offset >= d.track.duration ? 0 : Math.max(0, offset);
    d.start = when;
    let s = (d.src = this.ctx.createBufferSource());
    let layers = d.stems && d.base === 1 ? d.stems.filter(Boolean) : [];
    d.others = [];
    if (layers.length) {
      layers.forEach((layer, i) => {
        let source = i ? this.ctx.createBufferSource() : s;
        if (i) d.others.push(source);
        source.buffer = layer.buf;
        source.connect(layer.gain);
        source.playbackRate.value = d.rate;
      });
    } else {
      s.buffer = d.buf;
      s.playbackRate.value = d.rate / d.base;
      s.connect(d.dry);
    }
    loopSource(d);
    s.onended = () => {
      if (s !== d.src) return;
      for (let source of d.others) source.stop();
      d.others = [];
      d.src = null;
      d.offset = 0;
      if (d.i === this.active && this.smart && !this.plan) {
        this.auto = false;
        this.smart.finished = true;
      }
      this.update();
    };
    for (let source of [s, ...d.others]) source.start(when, d.offset / d.base);
    this.update();
  }
  seek(d, p) {
    let running = !!d.src;
    this.cancel();
    d.offset = Math.min(d.track.duration - 0.01, Math.max(0, p));
    if (running) this.start(d);
    this.update();
  }
  toggle(d) {
    this.cancel();
    if (d.src) {
      d.offset = this.position(d);
      this.stop(d);
    } else {
      if (!this.decks[1 - d.i].src) {
        this.active = d.i;
        this.fade(d.i);
      }
      this.start(d);
    }
    this.update();
  }
  async schedule(immediate = false) {
    if (this.plan || this.streaming) return;
    let from = this.decks[this.active],
      to = this.decks[1 - this.active];
    if (!from.src) return;
    for (let d of this.decks) {
      if (d.loop) {
        let p = this.position(d);
        d.loop = null;
        if (d.src) this.start(d, this.now, p);
      }
    }
    if (from.stems?.some(Boolean)) {
      this.notice("Unload stems before Auto-Mix");
      this.auto = false;
      this.update();
      return;
    }
    const v = ++this.version,
      a = from.track,
      target = a.bpm * from.rate;
    const smart = this.smart;
    let t = smart
      ? this.next || smart.queue[0]
      : this.next ||
        matches(
          { ...a, key: transpose(a.key, from.shift) },
          this.pool(),
          this.used,
        ).find((x) => Math.abs(target / x.bpm - 1) <= 0.065);
    if (smart && !t) {
      if (from.window && from.src) {
        let until = (from.window.end - this.position(from)) / from.rate;
        if (until > 0) from.src.stop(this.now + until);
      }
      return;
    }
    if (!t && immediate && !to.ejected) t = to.track;
    if (!t) {
      this.notice("No compatible track. Queue one manually.");
      return;
    }
    let r = to.sync && target && t.bpm ? target / t.bpm : 1;
    const spec = smart ? transition(target, t.bpm, smart.fx) : null;
    const fx = spec?.fx || this.mixFx;
    const kind = transitions[fx];
    if (smart) r = spec.rate;
    else if ((kind.solo || fx === "Hard cut") && (r < 0.75 || r > 1.33)) r = 1;
    if (r < 0.75 || r > 1.33) {
      this.notice("Tempo gap too large. Turn off incoming Sync.");
      return;
    }
    if (to.stems?.some(Boolean) && to.track.id === t.id) {
      this.notice("Unload stems before Auto-Mix");
      this.auto = false;
      this.update();
      return;
    }
    if (
      to.shift ||
      to.base !== to.rate ||
      t.id !== to.track?.id ||
      Math.abs(r - to.rate) > 0.00001 ||
      !to.buf
    )
      await this.load(to, t, r);
    if (v !== this.version || !from.src) return;
    let beat = 60 / (target || 120),
      origin = from.start + (a.phase - from.offset) / from.rate;
    const outEnd = smart && from.window ? from.window.end : a.duration;
    let end = from.start + (outEnd - from.offset) / from.rate;
    const window = smart
      ? segment(t, smart.amount)
      : { start: t.phase, end: t.duration };
    const bars = spec?.synced === false ? 1 : this.bars;
    const available = (window.end - window.start) / r;
    const fadeBeats =
      kind.beats ??
      (smart
        ? Math.max(
            1,
            Math.min(
              bars * 4,
              Math.floor((available * 0.4) / beat),
              Math.floor(((end - this.now) / beat) * 0.65),
            ),
          )
        : bars * 4);
    let first = Math.ceil((this.now + 0.12 - origin) / beat),
      last = Math.floor((end - origin) / beat + 0.00001);
    let index = immediate ? first : Math.max(first, last - fadeBeats);
    let start = origin + index * beat,
      dur = Math.min(fadeBeats * beat, end - start);
    if (smart && dur < beat * 0.5) {
      start = this.now + 0.015;
      dur = Math.min(0.35, Math.max(0.04, end - start));
    } else if (dur < beat * 0.5) {
      this.notice("Too close to the end to mix.");
      return;
    }
    dur = durationFor(
      fx,
      beat,
      kind.solo ? dur : Math.min(dur, available * (smart ? 0.45 : 0.8)),
    );
    if (!(dur > 0)) return this.notice("Choose a longer selection.");
    const p = (this.plan = {
      from,
      to,
      start,
      dur,
      end: start + dur,
      fx,
      synced: spec?.synced,
      immediate,
    });
    to.window = smart ? window : null;
    try {
      automate(this.ctx, this.master, p, beat);
      this.start(to, kind.solo ? p.end : start, window.start);
    } catch (error) {
      this.cancel();
      throw error;
    }
    this.next = null;
    this.update();
  }
  tick() {
    let p = this.plan;
    if (!p) return;
    let x = faderAt(p.points, this.now - p.start);
    this.x = p.from.i ? 1 - x : x;
    if (this.now >= p.end) {
      this.used.push(p.from.track.id);
      if (this.used.length > 32) this.used.shift();
      if (this.smart) {
        this.smart.history.push(p.from.track);
        this.smart.queue = this.smart.queue.filter(
          (t) => t.id !== p.to.track.id,
        );
      }
      this.active = p.to.i;
      this.stop(p.from);
      p.from.offset = 0;
      this.cancel();
      this.update();
      if (this.auto) this.schedule().catch((e) => this.notice(e.message));
    }
  }
}
