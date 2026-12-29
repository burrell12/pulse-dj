// Keys are also persisted in smart-v1. A fixed beat count overrides the bar selector.
// A solo finish runs entirely on the outgoing deck before the next downbeat.
export const transitions = {
  Smooth: {
    group: "Blends",
    hint: "Gradually fade between the two tracks at equal power.",
  },
  EQ: {
    group: "Blends",
    label: "EQ blend",
    hint: "Bring in the highs first and soften the outgoing track.",
  },
  "Bass swap": {
    group: "Blends",
    hint: "Switch bass lines halfway through the blend.",
  },
  "Filter sweep": {
    group: "Blends",
    hint: "Sweep the bass out as the next track opens up.",
  },
  Echo: {
    group: "Tails",
    label: "Echo out",
    hint: "Leave a fading, tempo-timed echo behind the new track.",
  },
  "Reverb out": {
    group: "Tails",
    hint: "Wash the outgoing track into a short stereo reverb tail.",
  },
  Drop: {
    group: "Cuts",
    beats: 4,
    hint: "Hold for three beats, then switch over the fourth.",
  },
  "Hard cut": {
    group: "Cuts",
    beats: 1,
    hint: "Switch tracks on the beat with a 16 ms fade to soften clicks.",
  },
  "Beat chop": {
    group: "Cuts",
    beats: 4,
    hint: "Alternate decks beat by beat for one bar.",
  },
  "Loop roll": {
    group: "Turntable",
    beats: 4,
    solo: true,
    hint: "Repeat the last beat in shorter slices, then drop the next track.",
  },
  "Vinyl brake": {
    group: "Turntable",
    beats: 1,
    solo: true,
    hint: "Slow the record to a stop, then bring in the next track.",
  },
  Backspin: {
    group: "Turntable",
    beats: 1,
    solo: true,
    hint: "Spin the outgoing audio backwards before the next downbeat.",
  },
};
export const fxName = (key) => transitions[key]?.label || key;
export function timingLabel(key) {
  if (key === "Hard cut") return "On beat";
  return transitions[key].beats === 4
    ? "1 bar"
    : transitions[key].beats === 1
      ? "1 beat"
      : "";
}
export function durationFor(fx, beat, span) {
  return fx === "Hard cut"
    ? Math.min(0.016, span)
    : Math.min(span, (transitions[fx].beats || Infinity) * beat);
}
const clamp = (x) => Math.max(0, Math.min(1, x));
// Breakpoints include the short edges of each cut even on a slow tempo.
export function envelope(fx, dur) {
  const points = [[0, 0]];
  if (fx === "Beat chop") {
    const edge = Math.min(0.012, dur / 16);
    for (let i = 1; i < 4; i++) {
      const time = (i * dur) / 4;
      points.push([time - edge / 2, (i - 1) % 2], [time + edge / 2, i % 2]);
    }
  } else if (transitions[fx].solo)
    points.push([dur - Math.min(dur / 3, 0.012), 0]);
  else if (fx === "Drop") points.push([dur * 0.75, 0]);
  points.push([dur, 1]);
  return points;
}
export function faderAt(points, seconds) {
  for (let j = 1; j < points.length; j++) {
    const [t, b] = points[j],
      [u, a] = points[j - 1];
    if (seconds <= t) return a + (b - a) * clamp((seconds - u) / (t - u));
  }
  return 1;
}

function automateFaders(p, now) {
  const { from, to, start, fx, points, end } = p;
  for (const d of [from, to]) {
    const incoming = d === to,
      g = d.gain.gain;
    g.cancelScheduledValues(0);
    g.setValueAtTime(incoming ? 0 : 1, now);
    g.setValueAtTime(incoming ? 0 : 1, start);
    if (incoming && transitions[fx].solo) {
      g.setValueAtTime(0, end);
      g.linearRampToValueAtTime(1, end + 0.004);
      continue;
    }
    for (let j = 1; j < points.length; j++) {
      const [t, b] = points[j],
        [u, a] = points[j - 1];
      const steps =
        a === b ? 1 : Math.min(64, Math.max(4, Math.ceil((t - u) / 0.008)));
      for (let i = 1; i <= steps; i++) {
        const x = a + ((b - a) * i) / steps;
        const level = Math.sin((Math.PI / 2) * (incoming ? x : 1 - x));
        g.linearRampToValueAtTime(level, start + u + ((t - u) * i) / steps);
      }
    }
  }
}

function sweep(node, a, b, start, end) {
  node.frequency.setValueAtTime(a, start);
  node.frequency.exponentialRampToValueAtTime(b, end);
}

function wetTail(c, master, p, beat) {
  const { fx, from, start, dur, end } = p;
  let send;
  if (fx === "Echo") {
    from.echo.delayTime.setValueAtTime(Math.min(0.8, beat * 0.75), start);
    send = from.send.gain;
  } else {
    if (!from.wash) {
      const room = c.createConvolver();
      const n = Math.floor(2.4 * c.sampleRate),
        ir = c.createBuffer(2, n, c.sampleRate);
      for (let i = 0; i < 2; i++) {
        const data = ir.getChannelData(i);
        for (let j = 0; j < n; j++)
          data[j] = (Math.random() * 2 - 1) * (1 - j / n) ** 3;
      }
      room.buffer = ir;
      from.wash = c.createGain();
      from.wash.gain.value = 0;
      from.channel.volume.connect(from.wash).connect(room).connect(master);
    }
    send = from.wash.gain;
  }
  const echo = fx === "Echo";
  send.setValueAtTime(0, start);
  send.setValueAtTime(0, start + dur * (echo ? 0.32 : 0.54));
  send.linearRampToValueAtTime(
    echo ? 0.36 : 0.68,
    start + dur * (echo ? 0.8 : 0.94),
  );
  send.linearRampToValueAtTime(0, end);
}

// Short secondary sources keep the transport and its time-stretched buffer intact.
// They enter the same channel before EQ, user effects, cue and the crossfader.
function finish(c, p) {
  const { from: d, start, dur, end, fx } = p;
  const speed = d.rate / d.base,
    buf = d.buf,
    sr = buf.sampleRate;
  const offset = Math.max(0, (d.offset + (start - d.start) * d.rate) / d.base);
  const edge = Math.min(0.005, dur / 64);
  d.dry.gain.setValueAtTime(1, start);
  d.dry.gain.linearRampToValueAtTime(0, start + edge);
  function play(buffer, at, length, pos, a, b = a) {
    const src = c.createBufferSource(),
      env = c.createGain();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(a, at);
    src.playbackRate.linearRampToValueAtTime(b, at + length);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(1, at + edge);
    env.gain.setValueAtTime(1, at + length - edge);
    env.gain.linearRampToValueAtTime(0, at + length);
    src.connect(env).connect(d.hp);
    src.onended = () => {
      src.disconnect();
      env.disconnect();
    };
    src.start(at, pos);
    src.stop(at + length);
    p.extras.push(src);
  }
  if (fx === "Loop roll") {
    for (let bar = 0; bar < 4; bar++) {
      const n = 2 ** bar,
        span = dur / 4 / n;
      for (let j = 0; j < n; j++)
        play(buf, start + (bar * dur) / 4 + j * span, span, offset, speed);
    }
  } else if (fx === "Vinyl brake") {
    play(buf, start, dur, offset, speed, speed * 0.025);
  } else {
    // Copy just enough PCM for the spin, never reverse the source in place.
    const frames = Math.min(
      buf.length,
      Math.max(1, Math.ceil(1.75 * dur * speed * sr)),
    );
    const last = Math.min(
      buf.length,
      Math.max(frames, Math.round(offset * sr)),
    );
    const copy = c.createBuffer(Math.min(buf.numberOfChannels, 2), frames, sr);
    for (let i = 0; i < copy.numberOfChannels; i++) {
      const data = copy.getChannelData(i);
      buf.copyFromChannel(data, i, last - frames);
      data.reverse();
    }
    const rate = Math.min(speed, frames / (1.75 * sr * dur));
    play(copy, start, end - start, 0, rate * 3, rate * 0.2);
  }
}

export function automate(c, master, p, beat) {
  const { fx, start, dur, end, from, to } = p;
  p.points = envelope(fx, dur);
  p.extras = [];
  automateFaders(p, c.currentTime);
  if (fx === "Echo" || fx === "Reverb out") wetTail(c, master, p, beat);
  if (fx === "EQ" || fx === "Echo") {
    sweep(from.lp, 20000, 180, start, end);
    sweep(to.hp, 1400, 20, start, end);
  } else if (fx === "Filter sweep") {
    sweep(from.hp, 20, 2400, start, end);
    sweep(to.lp, 280, 20000, start, end);
  } else if (fx === "Bass swap") {
    to.hp.frequency.setValueAtTime(220, start);
    sweep(from.hp, 20, 220, start + dur * 0.42, start + dur * 0.58);
    sweep(to.hp, 220, 20, start + dur * 0.42, start + dur * 0.58);
  } else if (transitions[fx].solo) finish(c, p);
}
