import { beatLoop, loopSource, meterLevel } from "./channel.js";
import { installSampler } from "./sampler.js";
const $ = (s) => document.querySelector(s);
const range = (name, min, max, value, step = 1) =>
  '<input title="' +
  name +
  '" aria-label="' +
  name +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  value +
  '">';
const btn = (label, cls = "") =>
  '<button class="' + cls + '">' + label + "</button>";

const clamp = (a, b, x) => Math.max(a, Math.min(x, b));
const format = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const names = ["Vocal", "Instr", "Bass", "Kick", "HiHat"];
function dial(name, min, max, start, change) {
  const el = document.createElement("label");
  el.className = "dial";
  el.innerHTML = "<span></span>" + name + range(name, min, max, start);
  const input = el.querySelector("input");
  function refresh() {
    const x = +input.value;
    el.style.setProperty(
      "--turn",
      ((x - min) / (max - min) - 0.5) * 290 + "deg",
    );
    input.title = name + " " + x;
    input.setAttribute("aria-valuetext", String(x));
    change(x);
  }
  input.oninput = refresh;
  input.ondblclick = () => {
    input.value = start;
    refresh();
  };
  refresh();
  return el;
}
function waveform(canvas, d, p, seconds) {
  const w = canvas.clientWidth * 2,
    h = canvas.clientHeight * 2;
  const stamp = [
    p,
    w,
    h,
    d.token,
    d.rate,
    seconds,
    d.track?.phase,
    d.track?.bpm,
    d.hot,
    !!d.buf,
  ].join("/");
  if (canvas.lastWave === stamp) return;
  canvas.lastWave = stamp;
  if (!w || !d.track || !d.buf) {
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext("2d"),
    t = d.track,
    span = seconds * d.rate,
    left = p - span / 2;
  g.clearRect(0, 0, w, h);
  const beat = 60 / (t.bpm || 120);
  for (
    let j = Math.ceil((left - t.phase) / beat);
    j < (left + span - t.phase) / beat;
    j++
  ) {
    const x = ((t.phase + beat * j - left) * w) / span;
    g.fillStyle = j % 4 ? "#ffffff20" : "#ffffff44";
    g.fillRect(x, 0, 2, h);
    g.fillRect(x - 3, 0, 8, j % 4 ? 4 : 10);
  }
  const color = d.i ? "#ff485a" : "#16c8ff",
    a = d.buf.getChannelData(0),
    rate = d.buf.sampleRate / d.base;
  g.fillStyle = color;
  for (let x = 0; x < w; x += 2) {
    let i = Math.floor((left + (span * x) / w) * rate),
      step = Math.max(1, Math.floor((span * rate) / w / 6)),
      v = 0;
    if (i < 0 || i >= a.length) continue;
    for (let k = 0; k < 12; k++)
      v = Math.max(v, Math.abs(a[i + step * k] || 0));
    const y = Math.max(1, Math.pow(v, 0.68) * h * 0.47);
    g.globalAlpha = 0.48;
    g.fillRect(x, h / 2 - y, 2, 2 * y);
    g.globalAlpha = 1;
    g.fillRect(x, h / 2 - y * 0.57, 2, y * 1.14);
  }
  for (let cue of d.hot || [])
    if (cue != null) {
      g.fillStyle = "#ffdc68";
      g.fillRect(((cue - left) * w) / span, 0, 3, h);
    }
  g.fillStyle = "#fff";
  g.fillRect(w / 2 - 1, 0, 2, h);
}
function scratch(m, d, pos, sign) {
  let c = m.ctx,
    src = c.createBufferSource(),
    env = c.createGain(),
    n = Math.floor(0.065 * c.sampleRate),
    buf = c.createBuffer(1, n, c.sampleRate);
  let samples = d.buf.getChannelData(0),
    i = Math.floor((pos / d.base) * c.sampleRate),
    x = buf.getChannelData(0);
  for (let j = 0; j < n; j++)
    x[j] = (samples[i + sign * j] || 0) * Math.sin((Math.PI * j) / n);
  src.buffer = buf;
  src.connect(env).connect(d.hp);
  env.gain.value = 0.55;
  src.start();
}
function deck(m, d, manual, render, notify, art) {
  const el = d.el,
    q = (s) => el.querySelector(s),
    all = (s) => [...el.querySelectorAll(s)],
    ch = d.channel,
    c = m.ctx;
  const change = (param, x) => param.setTargetAtTime(x, c.currentTime, 0.015);
  q(".letter").insertAdjacentHTML("afterend", '<div class="sleeve"></div>');
  q(".controls").insertAdjacentHTML("afterbegin", btn("CUE", "cue"));
  q(".controls").insertAdjacentHTML(
    "beforeend",
    '<span class="remaining"></span>',
  );
  el.insertAdjacentHTML(
    "beforeend",
    '<div class="surface"><div class="rack"><div class="rfx">' +
      ["Flanger", "Reverb", "Wahwah"]
        .map(
          (f, i) =>
            "<div>" +
            btn(f) +
            range(f, 0, 100, 0) +
            btn("+", "plus") +
            "</div>",
        )
        .join("") +
      '</div><div class="bank-head"><select aria-label="Pads"><option>EQ pads</option><option>Stems</option></select>' +
      btn("Reset", "reset-pads") +
      '</div><div class="pads">' +
      names.map((x) => btn(x)).join("") +
      '</div></div><div class="cuebank"><div class="hot">' +
      [1, 2, 3, 4]
        .map((i) => "<div>" + btn("C" + i) + btn("×") + "</div>")
        .join("") +
      '</div><div class="loop">' +
      btn("−") +
      btn("4") +
      btn("+") +
      '</div><div class="points">' +
      btn("IN") +
      btn("OUT") +
      '</div></div><div class="vinyl"><div class="disc" title="Drag to scratch"><div></div></div><div class="modes-d">' +
      btn("Vinyl") +
      btn("Slip") +
      '</div></div><div class="pitch"><button title="Reset speed">0%</button>' +
      range("Tempo", -16, 16, 0, 0.1) +
      "<div>" +
      btn("−") +
      btn("+") +
      "</div></div></div>",
  );
  let size = 4,
    vinyl = true,
    slip = false,
    loaded,
    hotState,
    stemMode = false,
    muted = names.map(() => false);
  const hot = all(".hot div"),
    pads = all(".pads button");
  const refreshPads = () => {
    pads.forEach((b, i) => {
      b.classList.toggle(
        "lit",
        stemMode ? !!d.stems?.[i] && !d.stems[i].muted : !muted[i],
      );
      b.textContent = (stemMode && !d.stems?.[i] ? "+ " : "") + names[i];
      b.title = stemMode
        ? "Load aligned stem or toggle mute"
        : ["900 Hz", "350 Hz", "90 Hz", "52 Hz", "8 kHz"][i] + " EQ cut";
    });
  };
  const exitLoop = () => {
    if (!d.loop) return;
    let pos = m.position(d);
    d.loop = null;
    loopSource(d);
    if (d.src) m.start(d, m.now, pos);
  };
  function jump(to, play = false) {
    if (!d.buf) return;
    manual();
    d.loop = null;
    d.inPoint = null;
    if (play) m.start(d, m.now, to);
    else m.seek(d, to);
  }
  q(".cue").onclick = () => {
    if (!d.buf) return;
    manual();
    if (d.src) {
      m.stop(d);
      jump(d.cue);
    } else {
      d.cue = d.offset;
      notify("Cue set at " + format(d.cue));
    }
  };
  function store() {
    try {
      localStorage.setItem("cue:" + d.track.id, JSON.stringify(d.hot));
    } catch {
      notify("Cue storage full");
    }
  }
  hot.forEach((row, i) => {
    const [go, del] = row.children;
    go.onclick = () => {
      if (!d.buf) return;
      if (d.hot[i] == null) {
        d.hot[i] = m.position(d);
        store();
      } else jump(d.hot[i], true);
    };
    del.onclick = () => {
      d.hot[i] = null;
      store();
    };
  });
  const [minus, toggle, plus] = all(".loop button");
  function loop(point) {
    if (!d.buf) return;
    manual();
    let l = beatLoop(d.track, point, size);
    if (l.end - l.start < 0.02) return;
    d.loop = l;
    loopSource(d);
    if (!d.src || m.position(d) < l.start) m.start(d, m.now, l.start);
    render();
  }
  toggle.onclick = () => (d.loop ? exitLoop() : loop(m.position(d)));
  for (let [b, f] of [
    [minus, 0.5],
    [plus, 2],
  ])
    b.onclick = () => {
      size = clamp(0.25, 32, size * f);
      toggle.textContent = size;
      if (d.loop) {
        const p = d.loop.start;
        exitLoop();
        loop(p + 0.0001);
      }
    };
  const [start, end] = all(".points button");
  start.onclick = () => {
    if (!d.buf) return;
    manual();
    exitLoop();
    d.inPoint = m.position(d);
  };
  end.onclick = () => {
    const p = m.position(d);
    if (d.inPoint == null || p <= d.inPoint + 0.04)
      return notify("Set IN first, then OUT later");
    manual();
    d.loop = { start: d.inPoint, end: p };
    d.inPoint = null;
    m.start(d, m.now, d.loop.start);
  };
  all(".rfx>div").forEach((row, i) => {
    let [b, r, plus] = row.children,
      last = 45;
    r.oninput = () => {
      ch.effect(i, +r.value / 100);
      b.classList.toggle("lit", +r.value > 0);
      if (+r.value) last = +r.value;
      b.title = b.textContent + " " + r.value + "%";
    };
    b.onclick = () => {
      r.value = +r.value ? 0 : last;
      r.oninput();
    };
    plus.onclick = () => {
      r.value = +r.value + 5;
      r.oninput();
    };
  });
  function clearPads() {
    let pos = m.position(d),
      was = !!d.src;
    if (d.stems) {
      manual();
      d.stems = null;
      if (was) m.start(d, m.now, pos);
    }
    muted.fill(false);
    ch.bands.forEach((n) => change(n.gain, 0));
    refreshPads();
  }
  q(".reset-pads").onclick = clearPads;
  q(".bank-head select").onchange = (e) => {
    stemMode = e.target.selectedIndex === 1;
    clearPads();
    if (stemMode)
      notify("Add aligned audio files. First stem replaces the deck mix.");
  };
  pads.forEach(
    (b, i) =>
      (b.onclick = () => {
        if (!stemMode) {
          muted[i] = !muted[i];
          change(ch.bands[i].gain, muted[i] ? -30 : 0);
          refreshPads();
          return;
        }
        if (!d.buf) return;
        if (d.base !== 1)
          return notify("Reload at original tempo before adding stems");
        const stem = d.stems?.[i];
        if (stem) {
          stem.muted = !stem.muted;
          change(stem.gain.gain, stem.muted ? 0 : 1);
          refreshPads();
          return;
        }
        let t = d.track,
          inp = document.createElement("input");
        inp.type = "file";
        inp.accept = "audio/*";
        inp.onchange = async () => {
          try {
            let buf = await c.decodeAudioData(await inp.files[0].arrayBuffer());
            if (t !== d.track || d.base !== 1 || m.streaming) return;
            if (Math.abs(buf.duration - t.duration) > 0.5)
              return notify(
                "Use a stem matching the track duration within 0.5 s",
              );
            let gain = c.createGain();
            gain.connect(d.hp);
            manual();
            d.sync = false;
            d.mt = false;
            d.stems ??= [];
            d.stems[i] = { buf, gain, muted: false };
            if (d.src) m.start(d, m.now, m.position(d));
            refreshPads();
            render();
          } catch {
            notify("Cannot decode this stem");
          }
        };
        inp.click();
      }),
  );
  let [v, s] = all(".modes-d button");
  v.onclick = () => (vinyl = !vinyl);
  s.onclick = () => (slip = !slip);
  const wheel = q(".disc");
  let drag;
  wheel.onpointerdown = (e) => {
    if (!d.buf) return;
    c.resume();
    manual();
    exitLoop();
    let r = wheel.getBoundingClientRect(),
      cx = r.left + r.width / 2,
      cy = r.top + r.height / 2;
    drag = {
      cx,
      cy,
      angle: Math.atan2(e.clientY - cy, e.clientX - cx),
      p: m.position(d),
      was: !!d.src,
      when: m.now,
      last: -1,
    };
    d.offset = drag.p;
    m.stop(d);
    wheel.setPointerCapture(e.pointerId);
    render();
  };
  wheel.onpointermove = (e) => {
    if (!drag) return;
    let a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx),
      delta = a - drag.angle;
    drag.angle = a;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    d.offset = clamp(
      0,
      d.track.duration - 0.01,
      d.offset + delta * (m.sensitivity || 1) * (vinyl ? 0.29 : 0.045),
    );
    if (d.buf && vinyl && m.now - drag.last > 0.024) {
      scratch(m, d, d.offset, Math.sign(delta) || 1);
      drag.last = m.now;
    }
  };
  wheel.onlostpointercapture = () => {
    if (!drag) return;
    if (drag.was)
      m.start(
        d,
        m.now,
        slip ? drag.p + (m.now - drag.when) * d.rate : d.offset,
      );
    drag = null;
    render();
  };
  const pitch = q(".pitch input"),
    [reset, less, more] = all(".pitch button");
  pitch.oninput = () => {
    if (!d.buf) return;
    manual();
    d.sync = false;
    d.pitch = +pitch.value;
    d.offset = m.position(d);
    d.start = m.now;
    d.rate = d.anchor * (1 + d.pitch / 100);
    if (d.src)
      for (let src of [d.src, ...d.others])
        src.playbackRate.setValueAtTime(d.rate / d.base, m.now);
    q(".tempo").innerHTML =
      (d.rate * d.track.bpm).toFixed(2) + " <span>BPM</span>";
    q(".sync").classList.remove("active");
  };
  q(".controls").insertAdjacentHTML(
    "afterend",
    '<div class="key-strip">' +
      btn("MT") +
      btn("−") +
      btn("Key 0") +
      btn("+") +
      btn("Master") +
      btn("Eject") +
      "</div>",
  );
  const [mt, keyDown, keyZero, keyUp, master, eject] = all(".key-strip button");
  mt.title = "Master tempo • lock musical pitch when changing speed";
  master.title = "Use this deck as timing master";
  const rerender = async (shift) => {
    if (!d.buf) return;
    if (d.stems?.some(Boolean)) return notify("Reset stems first");
    manual();
    const offset = m.position(d),
      was = !!d.src,
      t = d.track,
      token = d.token + 1;
    d.sync = false;
    await m.load(d, t, d.rate, shift, d.anchor);
    if (d.token !== token || !d.buf) return;
    d.offset = offset;
    if (was && !m.streaming) m.start(d);
    render();
  };
  mt.onclick = () => {
    if (d.stems?.some(Boolean)) return notify("Reset stems first");
    d.mt = !d.mt;
    if (d.mt) rerender(d.shift);
  };
  keyDown.onclick = () => rerender(Math.max(-6, d.shift - 1));
  keyUp.onclick = () => rerender(Math.min(6, d.shift + 1));
  keyZero.onclick = () => rerender(0);
  master.onclick = () => {
    manual();
    m.active = d.i;
    render();
  };
  eject.onclick = () => {
    manual();
    m.stop(d);
    d.token++;
    d.loading = false;
    d.buf = null;
    d.stems = null;
    d.loop = null;
    d.offset = 0;
    d.ejected = true;
    if (m.active === d.i) {
      m.active = 1 - d.i;
      m.fade(m.active);
    }
    if (m.next === d.track) m.next = null;
    render();
  };
  pitch.onchange = () => {
    if (d.mt || d.shift) rerender(d.shift);
    else render();
  };
  for (let [b, n] of [
    [reset, 0],
    [less, -0.1],
    [more, 0.1],
  ])
    b.onclick = () => {
      pitch.value = n ? +pitch.value + n : 0;
      pitch.oninput();
      pitch.onchange();
    };
  return (p) => {
    if (d.ejected) {
      loaded = null;
      return;
    }
    if (d.track !== loaded || !q(".sleeve").firstChild) {
      loaded = d.track;
      q(".sleeve").innerHTML = art(loaded);
      muted.fill(false);
      ch.bands.forEach((n) => change(n.gain, 0));
      refreshPads();
    }
    mt.classList.toggle("lit", !!d.mt);
    master.classList.toggle("lit", m.active === d.i);
    const keyLabel = "Key " + (d.shift > 0 ? "+" : "") + d.shift;
    if (keyZero.textContent !== keyLabel) keyZero.textContent = keyLabel;
    let key = JSON.stringify(d.hot);
    if (key !== hotState) {
      hotState = key;
      hot.forEach((row, i) => {
        row.firstChild.textContent =
          i + 1 + "  " + (d.hot[i] != null ? format(d.hot[i]) : "—");
        row.firstChild.classList.toggle("lit", d.hot[i] != null);
      });
    }
    toggle.classList.toggle("lit", !!d.loop);
    start.classList.toggle("lit", d.inPoint != null);
    v.classList.toggle("lit", vinyl);
    s.classList.toggle("lit", slip);
    q(".remaining").textContent =
      "−" + format(Math.max(0, d.track.duration - p));
    wheel.firstChild.style.transform = "rotate(" + p * 200 + "deg)";
    q(".play").classList.toggle("playing", !!d.src && m.now >= d.start);
    if (+pitch.value !== d.pitch) pitch.value = d.pitch;
    reset.textContent = (d.pitch > 0 ? "+" : "") + (d.pitch || 0) + "%";
  };
}
export function installConsole(m, manual, render, notify, art) {
  const c = m.ctx,
    center = document.createElement("section");
  center.id = "center";
  center.innerHTML =
    '<div id="pages">' +
    ["Audio", "Video", "Scratch", "Master"].map((x) => btn(x)).join("") +
    '</div><div id="channel-strip"></div><div id="screen" hidden></div>';
  $("#decks").append(center);
  const strip = $("#channel-strip"),
    meters = [],
    data = new Float32Array(512);
  const addMeter = (where, a) => {
    let meter = document.createElement("div");
    meter.className = "signal";
    meter.innerHTML = "<div></div>";
    where.append(meter);
    meters.push([meter.firstChild, a]);
  };
  const drawDeck = m.decks.map((d) => {
    let ch = d.channel,
      side = document.createElement("div");
    side.className = "strip";
    let knobs = document.createElement("div");
    knobs.className = "knobs";
    for (let [name, key] of [
      ["High", "high"],
      ["Mid", "mid"],
      ["Low", "low"],
      ["Filter", "tone"],
    ]) {
      knobs.append(
        dial(
          name,
          key === "tone" ? -100 : -24,
          key === "tone" ? 100 : 12,
          0,
          (x) => {
            if (key === "tone") {
              ch.tone.type = x > 0 ? "highpass" : "lowpass";
              ch.tone.frequency.setTargetAtTime(
                x > 0 ? 20 * 500 ** (x / 100) : 20000 * 100 ** (x / 100),
                m.now,
                0.015,
              );
            } else ch[key].gain.setTargetAtTime(x, m.now, 0.015);
          },
        ),
      );
    }
    side.append(knobs);
    const f = document.createElement("div");
    f.className = "fader-strip";
    f.append(
      dial("Gain", -18, 9, 0, (x) =>
        ch.trim.gain.setTargetAtTime(10 ** (x / 20), m.now, 0.015),
      ),
    );
    const level = document.createElement("div");
    level.innerHTML = range("Channel " + "AB"[d.i], 0, 100, 90);
    level.firstChild.oninput = (e) =>
      ch.volume.gain.setTargetAtTime(e.target.value / 90, m.now, 0.012);
    addMeter(level, ch.meter);
    f.append(level);
    const cue = document.createElement("button");
    cue.title = "Monitor on master output before crossfader";
    cue.innerHTML = '<i data-lucide="headphones"></i>';
    cue.onclick = () => {
      const on = cue.classList.toggle("lit");
      ch.monitor.gain.setTargetAtTime(on ? 0.5 : 0, m.now, 0.015);
      if (on && !m.split) notify("Cue preview uses the same output as master");
    };
    f.append(cue);
    side.append(f);
    strip.append(side);
    return deck(m, d, manual, render, notify, art);
  });
  center.append($(".fader"));
  addMeter($("#main-level"), m.meter);
  const pages = [...$("#pages").children],
    screen = $("#screen");
  screen.innerHTML =
    '<div id="video" hidden><div id="preview"><video playsinline muted loop></video><video playsinline muted loop></video></div><div>' +
    btn("Video A") +
    btn("Video B") +
    '</div></div><div id="scratch" hidden>Jog sensitivity' +
    range("Jog sensitivity", 25, 200, 100) +
    '<br>Drag either platter. Vinyl plays scratch audio. Slip returns to the running beat.</div><div id="output-page" hidden>Master level' +
    range("Master level", 0, 100, 66) +
    "<br>Waveform span" +
    range("Waveform seconds", 3, 24, 10) +
    '<span id="span-sec">10 s</span></div>';
  const split = document.createElement("button");
  split.textContent = "Split cue";
  split.onclick = () => {
    m.splitOutput(!m.split);
    split.classList.toggle("lit", m.split);
    notify(
      m.split
        ? "Left = cue • Right = master. Use a DJ splitter."
        : "Stereo master restored",
    );
  };
  $("#output-page").append(split);
  const videos = [...screen.querySelectorAll("video")];
  screen.querySelectorAll("#video button").forEach(
    (b, i) =>
      (b.onclick = () => {
        const file = document.createElement("input");
        file.type = "file";
        file.accept = "video/*";
        file.onchange = () => {
          const v = videos[i];
          if (!file.files.length) return;
          if (v.src) URL.revokeObjectURL(v.src);
          v.src = URL.createObjectURL(file.files[0]);
          v.muted = true;
          v.play().catch(() => notify("Unsupported video or playback blocked"));
        };
        file.click();
      }),
  );
  $("#scratch input").oninput = (e) => (m.sensitivity = e.target.value / 100);
  let span = 10;
  const [master, zoom] = screen.querySelectorAll("#output-page input");
  master.oninput = () =>
    m.master.gain.setTargetAtTime(+master.value / 100, m.now, 0.015);
  zoom.oninput = () => {
    $("#span-sec").textContent = zoom.value + " s";
    span = +zoom.value;
  };
  pages.forEach(
    (b, i) =>
      (b.onclick = () => {
        pages.forEach((x) => x.classList.toggle("lit", x === b));
        screen.hidden = i === 0;
        strip.hidden = i !== 0;
        [...screen.children].forEach((v, j) => (v.hidden = j !== i - 1));
        videos.forEach((v) => {
          if (v.src) {
            if (i === 1) v.play().catch(() => {});
            else v.pause();
          }
        });
      }),
  );
  pages[0].click();
  $("#guide").onclick = () => $("#manual").showModal();
  $("#guide-close").onclick = () => $("#manual").close();
  $("#layout").onchange = (e) =>
    (document.body.dataset.layout = e.target.value);
  $("#expand").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify("Use landscape or Add to Home Screen on iPhone");
    }
  };
  $("#clock").textContent = new Date().toLocaleTimeString();
  setInterval(
    () => ($("#clock").textContent = new Date().toLocaleTimeString()),
    1000,
  );
  const waves = [...$("#waves").querySelectorAll("canvas")];
  waves.forEach(
    (canvas, i) =>
      (canvas.onclick = (e) => {
        let d = m.decks[i];
        if (!d.buf) return;
        manual();
        d.loop = null;
        m.seek(
          d,
          m.position(d) +
            (e.offsetX / canvas.clientWidth - 0.5) * span * d.rate,
        );
      }),
  );
  installSampler(m, notify);
  let last = -1;
  return () => {
    const now = performance.now();
    if (now - last < 30 && last >= 0) return;
    last = now;
    for (let d of m.decks) {
      if (!d.track) continue;
      let p = m.position(d);
      drawDeck[d.i](p);
      waveform(waves[d.i], d, p, span);
    }
    for (let [el, a] of meters)
      el.style.setProperty("--level", meterLevel(a, data) * 100 + "%");
    if (!$("#video").hidden) videos[1].style.opacity = m.x;
  };
}
