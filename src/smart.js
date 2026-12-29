import { transitions, fxName, timingLabel } from "./transitions.js";
import { arrange, segment, styles } from "./plan.js";
import { sleeve } from "./cover.js";
import { signal, read } from "./library.js";
const $ = (s) => document.querySelector(s);
const clock = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
const el = (tag, cls, text) => {
  const x = document.createElement(tag);
  x.className = cls;
  if (text != null) x.textContent = text;
  return x;
};
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const control = (name, label, fn) => {
  let b = el("button", "action");
  b.title = label;
  b.setAttribute("aria-label", label);
  b.innerHTML = icon(name);
  b.onclick = fn;
  return b;
};
function swipe(target, left, right) {
  let origin;
  target.addEventListener(
    "touchstart",
    (e) => {
      origin = e.touches[0];
    },
    { passive: true },
  );
  target.addEventListener(
    "touchend",
    (e) => {
      if (!origin) return;
      let end = e.changedTouches[0],
        x = end.clientX - origin.clientX,
        y = end.clientY - origin.clientY;
      if (Math.abs(x) > 58 && Math.abs(x) > Math.abs(y) * 1.6)
        (x < 0 ? left : right)();
      origin = null;
    },
    { passive: true },
  );
}
export function installSmart({
  m,
  render,
  notify,
  icons,
  art,
  tracks,
  crates,
}) {
  const lead = () => m.decks[m.active],
    other = () => m.decks[1 - m.active];
  const s = {
    style: "Party",
    amount: 50,
    fx: "Bass swap",
    bars: 8,
    history: [],
    queue: [],
    finished: false,
  };
  let current,
    ids = [],
    source = "",
    played = new Set(),
    lastView = "",
    lastKey = "",
    lastPaint = "",
    lastMode = "",
    preview,
    serial = 0,
    loadId = 0,
    drawer = false;
  const save = () => {
    try {
      localStorage.setItem(
        "smart-v1",
        JSON.stringify({
          style: s.style,
          fx: s.fx,
          amount: s.amount,
          bars: s.bars,
        }),
      );
    } catch {}
  };
  try {
    const pref = JSON.parse(localStorage.getItem("smart-v1"));
    if (
      pref &&
      Object.hasOwn(styles, pref.style) &&
      [25, 50, 75, 100].includes(pref.amount) &&
      [4, 8, 16].includes(pref.bars) &&
      Object.hasOwn(transitions, pref.fx)
    )
      Object.assign(s, pref);
  } catch {}
  const covers = new Map();
  const cover = (t) => {
    if (t.art) {
      const div = document.createElement("div");
      div.innerHTML = art(t);
      return div.firstChild;
    }
    let seed = t.seed
      ? t.seed - 1
      : [...t.title].reduce((n, x) => n + x.charCodeAt(0), 0) % 6;
    if (!covers.has(seed)) covers.set(seed, sleeve(seed));
    let img = el("img", "art");
    img.src = covers.get(seed);
    img.alt = "";
    return img;
  };
  const mixing = () => m.plan && m.now >= m.plan.start;
  const list = () => {
    const c = crates().find((c) => c.id === source);
    return c ? tracks().filter((t) => c.ids.includes(t.id)) : tracks();
  };
  function rebuild() {
    if (!lead().track) return;
    const first = lead().track;
    s.queue = arrange(
      first,
      list().filter((t) => !played.has(t.id)),
      s.style,
    );
    if (m.next && m.next !== first)
      s.queue = [m.next, ...s.queue.filter((t) => t !== m.next)];
  }
  function stopPreview() {
    ++serial;
    if (preview) {
      preview.onended = null;
      preview.stop();
      preview = null;
    }
    m.out.gain.setTargetAtTime(m.streaming ? 0 : 1, m.now, 0.025);
    $("#preview-info").textContent = "Tap headphones to preview";
    document
      .querySelectorAll(".previewing")
      .forEach((b) => b.classList.remove("previewing"));
  }
  m.stopPreview = stopPreview;
  async function listen(t, b) {
    const stopping = b.classList.contains("previewing");
    stopPreview();
    if (stopping) return;
    b.classList.add("previewing");
    let job = serial;
    $("#preview-info").textContent = "Preparing preview…";
    try {
      const c = m.ctx;
      let buf;
      if (t.beats) {
        buf = c.createBuffer(
          1,
          Math.ceil(t.duration * c.sampleRate),
          c.sampleRate,
        );
        signal(t, c.sampleRate, buf);
      } else
        buf = await c.decodeAudioData(
          await (await read("files", t.id)).arrayBuffer(),
        );
      if (job !== serial || m.streaming) return;
      const now = m.now,
        at = segment(t, 25).start,
        len = Math.min(6, buf.duration - at);
      preview = c.createBufferSource();
      preview.buffer = buf;
      const env = c.createGain();
      env.gain.value = 0;
      env.gain.linearRampToValueAtTime(0.48, now + Math.min(0.08, len / 2));
      env.gain.setValueAtTime(0.48, now + len * 0.85);
      env.gain.linearRampToValueAtTime(0, now + len);
      m.out.gain.setTargetAtTime(0.22, now, 0.03);
      preview.connect(env).connect(c.destination);
      preview.onended = () => {
        preview = null;
        stopPreview();
      };
      preview.start(now, at, len);
      $("#preview-info").textContent = "Preview • " + t.title;
    } catch {
      if (job === serial) {
        stopPreview();
        notify("This track could not be previewed.");
      }
    }
  }
  function release() {
    const d = lead();
    m.cancel();
    m.auto = false;
    m.smart = null;
    if (d.src && d.window) {
      const pos = m.position(d);
      d.window = null;
      m.start(d, m.now, pos);
    }
  }
  function halt() {
    stopPreview();
    m.cancel();
    for (const d of m.decks) {
      if (d.src) {
        d.offset = m.position(d);
        m.stop(d);
      }
    }
    m.fade(m.active);
    m.auto = false;
  }
  async function reschedule() {
    if (mixing() || !lead().src) return;
    const pending = m.plan;
    if (m.smart === s && m.auto) {
      m.cancel();
      m.next = null;
    } else if (pending && !m.smart) {
      m.next = pending.to.track;
      m.cancel();
    } else return;
    await m.schedule(pending?.immediate);
  }
  function showBars() {
    m.bars = s.bars;
    m.mixFx = s.fx;
    const timing = timingLabel(s.fx);
    for (const selector of [$("#transition"), $("#pro-transition")]) {
      selector.value = s.fx;
      selector.title = transitions[s.fx].hint;
    }
    for (const tag of [$("#sm-time"), $("#pro-time")]) {
      tag.textContent = timing;
      tag.hidden = !timing;
    }
    $(".bars").hidden = !!timing;
    document.querySelectorAll(".bars button").forEach((b) => {
      b.classList.toggle("chosen", +b.textContent === s.bars);
      b.setAttribute("aria-pressed", String(+b.textContent === s.bars));
    });
    $("#sm-bars").value = s.bars;
    $("#sm-bars").disabled = $("#sm-bars").hidden = !!timing;
    $("#sm-bars").title =
      "Maximum bars. Short selections use shorter transitions.";
    $("#transition-hint").textContent = transitions[s.fx].hint;
  }
  function changed() {
    showBars();
    lastKey = "";
    save();
    refresh();
    reschedule();
  }
  function canEdit() {
    if (mixing()) {
      notify("Let this transition finish first.");
      return false;
    }
    return true;
  }
  function enqueue(t, first = false) {
    if (!canEdit() || t === lead().track) return;
    s.queue = s.queue.filter((x) => x !== t);
    played.delete(t.id);
    if (first) s.queue.unshift(t);
    else s.queue.push(t);
    if (!m.smart) m.next = s.queue[0];
    changed();
    notify(first ? "Playing next • " + t.title : "Added • " + t.title);
  }
  function move(t, to) {
    if (!canEdit()) return;
    let i = s.queue.indexOf(t);
    if (i < 0) return;
    s.queue.splice(i, 1);
    if (to != null) s.queue.splice(Math.max(0, to), 0, t);
    if (!m.smart) m.next = s.queue[0];
    changed();
  }
  function adjustStyle(style) {
    if (!canEdit()) return;
    s.style = style;
    Object.assign(s, styles[style]);
    m.next = null;
    if (lead().track) s.queue = arrange(lead().track, s.queue, s.style);
    changed();
  }
  function configure() {
    for (let key of Object.keys(styles)) {
      let b = el("button", "", key);
      b.onclick = () => adjustStyle(key);
      $("#styles").append(b);
    }
    for (let n of [25, 50, 75, 100]) {
      let b = el("button", "", n === 100 ? "Full" : n + "%");
      b.dataset.length = n;
      b.onclick = () => {
        if (!canEdit()) return;
        s.amount = n;
        const d = lead();
        if (m.smart === s && d.track && d.buf) {
          m.cancel();
          d.window = segment(d.track, n);
          m.seek(d, d.window.start);
        } else if (d.src && !m.smart)
          notify("Play length applies when Smart Mix starts.");
        changed();
      };
      $("#amounts").append(b);
    }
    $("#restore").onclick = () => {
      if (!canEdit()) return;
      $("#amounts button:nth-child(2)").click();
      adjustStyle("Party");
    };
    for (const select of [$("#transition"), $("#pro-transition")]) {
      let section;
      for (const [key, item] of Object.entries(transitions)) {
        if (section?.label !== item.group) {
          section = el("optgroup", "");
          section.label = item.group;
          select.append(section);
        }
        const option = new Option(fxName(key), key);
        option.title = item.hint;
        section.append(option);
      }
      select.onchange = () => {
        if (!canEdit()) return showBars();
        s.fx = select.value;
        changed();
      };
    }
    for (const b of document.querySelectorAll(".bars button")) {
      b.onclick = () => {
        if (!canEdit()) return;
        s.bars = +b.textContent;
        changed();
      };
    }
    showBars();
    $("#sm-bars").onchange = (e) => {
      if (canEdit()) {
        s.bars = +e.target.value;
        changed();
      } else refresh();
    };
    $("#sort-queue").onclick = () => {
      if (!canEdit()) return;
      m.next = null;
      rebuild();
      changed();
    };
    $("#mix-source").onchange = async (e) => {
      if (!canEdit()) {
        e.target.value = source;
        return;
      }
      source = e.target.value;
      played.clear();
      m.next = null;
      rebuild();
      if (!list().length) notify("This crate is empty. Add tracks in Pro DJ.");
      if (!lead().src && list().length && !list().includes(lead().track))
        await select(list()[0], false);
      changed();
    };
  }
  async function resume(immediate = false) {
    let d = lead();
    if (!d.buf || d.ejected)
      return notify("Choose a track from the library first.");
    if (d.stems?.some(Boolean) || other().stems?.some(Boolean))
      return notify("Reset stem pads in Pro DJ before starting Smart Mix.");
    if (m.streaming) return;
    stopPreview();
    m.cancel();
    m.stop(other());
    m.smart = s;
    m.auto = true;
    s.finished = false;
    m.next = null;
    m.bars = s.bars;
    showBars();
    m.fade(d.i);
    const looped = d.loop;
    const position = m.position(d);
    d.loop = null;
    d.window = segment(d.track, s.amount);
    const p = position;
    if (looped || !d.src || p < d.window.start || p >= d.window.end - 0.05)
      m.start(
        d,
        m.now,
        p >= d.window.start && p < d.window.end - 0.05 ? p : d.window.start,
      );
    render();
    await m.schedule(immediate);
  }
  async function play() {
    if (lead().src) {
      halt();
      render();
      return;
    }
    if (s.finished) {
      played.clear();
      rebuild();
      lead().offset = 0;
    }
    await resume();
  }
  async function select(t, run = true, back = false) {
    if (!t) return;
    const old = lead().track;
    const job = ++loadId;
    halt();
    m.smart = s;
    m.next = null;
    s.finished = false;
    if (old && old !== t) {
      if (!back) {
        s.history.push(old);
        played.add(old.id);
      } else s.queue.unshift(old);
    }
    s.queue = s.queue.filter((x) => x !== t);
    played.delete(t.id);
    let d = lead();
    if (t !== d.track || !d.buf || d.rate !== 1 || d.shift) await m.load(d, t);
    if (job !== loadId || m.streaming) return;
    d.window = segment(t, s.amount);
    d.offset = d.window.start;
    if (run) await resume();
    else render();
  }
  async function blend() {
    if (!s.queue.length) return notify("Add a track to Up next first.");
    if (!canEdit()) return;
    await resume(true);
  }
  const next = () =>
    s.queue.length ? select(s.queue[0]) : notify("The queue is empty.");
  const back = () => {
    const t = s.history.pop();
    select(t || lead().track, true, true);
  };
  $("#start-smart").onclick = play;
  $("#back-track").onclick = back;
  $("#forward").onclick = next;
  $("#blend").onclick = blend;
  swipe($("#cover"), next, back);
  $("#progress").oninput = (e) => {
    if (!canEdit()) return;
    const d = lead();
    if (!d.buf) return;
    const win = activeWindow(d);
    if (!m.smart && d.src) {
      m.auto = false;
      m.cancel();
    }
    m.seek(
      d,
      win.start +
        (Number(e.target.value) / 1000) * (win.end - win.start - 0.01),
    );
  };
  $("#progress").onchange = () => reschedule();
  const page = (page) => {
    document.body.dataset.page = page;
    $("main").hidden = page !== "pro";
    $("#smart").hidden = page !== "smart";
    $("#local-button").setAttribute("aria-pressed", String(page === "pro"));
    $("#smart-button").setAttribute("aria-pressed", String(page === "smart"));
    $("#sc-button").setAttribute("aria-pressed", String(page === "cloud"));
    $("#layout").hidden = page !== "pro";
    $("#main-level").hidden = page !== "pro";
    $("#expand").hidden = page !== "pro";
    $("#clock").hidden = page !== "pro";
    if (page === "smart") {
      $("#smart-fx").append($("#spatial"));
      refresh();
    } else {
      stopPreview();
      $(".browser").before($("#spatial"));
    }
  };
  const local = $("#local-button").onclick,
    cloud = $("#sc-button").onclick;
  $("#local-button").onclick = () => {
    local();
    page("pro");
    render();
  };
  $("#sc-button").onclick = () => {
    cloud();
    page("cloud");
  };
  $("#smart-button").onclick = () => {
    local();
    page("smart");
  };
  function toggleDrawer(open) {
    drawer = open;
    $("#browse-panel").hidden = !open;
    $(".playlist").hidden = open;
    if (open) {
      $("#find").value = "";
      catalog();
      $("#browse-panel").scrollIntoView?.({ block: "nearest" });
    }
  }
  $("#browse").onclick = () => toggleDrawer(true);
  $("#close-browse").onclick = () => toggleDrawer(false);
  $("#add-files").onclick = () => $("#files").click();
  $("#find").oninput = catalog;
  function row(t, library = false) {
    const li = el("div", "song-row");
    const grip = el("span", "grip");
    grip.innerHTML = icon("grip-vertical");
    if (!library) li.append(grip);
    const name = el("button", "row-track");
    name.title = "Play " + t.title;
    const meta = el("span", "row-meta");
    meta.append(el("strong", "", t.title), el("small", "", t.artist));
    name.append(cover(t), meta);
    name.onclick = () => select(t);
    const info = el("div", "row-stats");
    info.append(el("span", "", (t.bpm || "—") + " BPM"), el("span", "", t.key));
    const pre = control("headphones", "Preview " + t.title, () =>
      listen(t, pre),
    );
    li.append(name, info, pre);
    if (library) {
      const queued = s.queue.includes(t) || t === lead().track;
      const add = control(
        queued ? "check" : "plus",
        queued ? "In set" : "Add to queue",
        () => enqueue(t),
      );
      add.disabled = queued;
      li.append(add);
    } else {
      const menu = el("div", "queue-tools");
      menu.hidden = true;
      const more = control("ellipsis", "Reorder or remove " + t.title, () => {
        const open = menu.hidden;
        document
          .querySelectorAll(".queue-tools")
          .forEach((x) => (x.hidden = true));
        menu.hidden = !open;
      });
      for (let [name, idx] of [
        ["Play next", 0],
        ["Move up", s.queue.indexOf(t) - 1],
        ["Move down", s.queue.indexOf(t) + 1],
        ["Remove", null],
      ]) {
        let b = el("button", "", name);
        b.onclick = () => move(t, idx);
        menu.append(b);
      }
      li.append(more, menu);
      let dest;
      grip.onpointerdown = (e) => {
        grip.setPointerCapture(e.pointerId);
        dest = null;
        li.classList.add("dragging");
      };
      grip.onpointermove = (e) => {
        if (!grip.hasPointerCapture(e.pointerId)) return;
        const rows = [...$("#queue").children];
        rows.forEach((x, i) => {
          let r = x.getBoundingClientRect();
          if (e.clientY >= r.top && e.clientY < r.bottom) dest = i;
          x.classList.toggle("target", dest === i);
        });
      };
      grip.onlostpointercapture = () => {
        li.classList.remove("dragging");
        if (dest != null) move(t, dest);
      };
      swipe(
        name,
        () => move(t, null),
        () => listen(t, pre),
      );
    }
    return li;
  }
  function catalog() {
    let q = $("#find").value.toLowerCase(),
      items = tracks().filter((t) =>
        (t.title + " " + t.artist).toLowerCase().includes(q),
      );
    $("#catalog").replaceChildren(...items.map((t) => row(t, true)));
    if (!items.length) $("#catalog").textContent = "No matching tracks";
    icons();
  }
  function activeWindow(d) {
    return d.src && !m.smart
      ? { start: 0, end: d.track.duration }
      : d.window && m.smart
        ? d.window
        : segment(d.track, s.amount);
  }
  function refresh() {
    const d = lead(),
      t = d.track;
    if (!t) return;
    if (current !== t) {
      if (current && m.smart === s && s.history.at(-1) === current)
        played.add(current.id);
      current = t;
      lastPaint = "";
      if (!m.smart) {
        played.clear();
        s.finished = false;
        rebuild();
      }
      $("#cover").replaceChildren(cover(t));
      $("#song-title").textContent = t.title;
      $("#song-title").title = t.title;
      $("#artist").textContent = t.artist;
    }
    const pool = tracks();
    if (ids.length !== pool.length || ids[0] !== pool[0]) {
      const fromDemo = ids[0]?.beats && !pool[0]?.beats;
      ids = pool.slice();
      if (fromDemo) {
        s.history = [];
        played.clear();
        source = "";
      }
      if (!m.smart || fromDemo || !s.queue.length) rebuild();
      else
        for (let x of list())
          if (x !== current && !s.queue.includes(x) && !played.has(x.id))
            s.queue.push(x);
      lastKey = "";
    }
    if (
      !m.smart &&
      m.plan &&
      m.plan.to.track !== current &&
      s.queue[0] !== m.plan.to.track
    )
      s.queue = [
        m.plan.to.track,
        ...s.queue.filter((x) => x !== m.plan.to.track),
      ];
    if (!m.smart && m.next && m.next !== current && s.queue[0] !== m.next)
      s.queue = [m.next, ...s.queue.filter((x) => x !== m.next)];
    if (pool.length) {
      const allowed = new Set(pool);
      s.queue = s.queue.filter((x) => allowed.has(x));
    }
    const before = $("#mix-source");
    before.replaceChildren(
      new Option("All tracks", ""),
      ...crates().map((c) => new Option(c.name, c.id)),
    );
    before.value = source;
    $("#stats").replaceChildren(
      ...[
        (+(t.bpm * d.rate).toFixed(1) || "—") + " BPM",
        t.key,
        "Energy " + t.energy + "/10",
      ].map((v) => el("span", "", v)),
    );
    for (let b of $("#styles").children)
      b.setAttribute("aria-pressed", String(s.style === b.textContent));
    for (let b of $("#amounts").children)
      b.setAttribute("aria-pressed", String(s.amount === +b.dataset.length));
    showBars();
    const key = JSON.stringify([current.id, ...s.queue.map((x) => x.id)]);
    if (lastKey !== key) {
      lastKey = key;
      $("#queue").replaceChildren(...s.queue.map((t) => row(t)));
      if (!s.queue.length)
        $("#queue").append(
          el(
            "p",
            "empty-message",
            "Add songs from your library to keep the mix going.",
          ),
        );
      $("#queue-count").textContent = s.queue.length;
      if (drawer) catalog();
    }
    const secs = s.queue.reduce((n, t) => n + (t.duration * s.amount) / 100, 0);
    $("#queue-time").textContent = clock(secs) + " selected";
    $("#start-smart").innerHTML = icon(d.src ? "pause" : "play");
    $("#start-smart").setAttribute(
      "aria-label",
      d.src ? "Pause" : "Start Smart Mix",
    );
    $("#forward").disabled = $("#blend").disabled = !s.queue.length;
    icons();
    lastPaint = "";
    frame();
  }
  let lastFrame = 0;
  function frame() {
    const d = lead(),
      t = d.track;
    if (!t || !$("#smart") || $("#smart").hidden) return;
    if (lastPaint && performance.now() - lastFrame < 80) return;
    lastFrame = performance.now();
    const win = activeWindow(d),
      len = win.end - win.start;
    let p = Math.min(len, Math.max(0, m.position(d) - win.start)),
      u = p / len;
    const label = d.loading
      ? "Preparing"
      : d.ejected
        ? "Select track"
        : mixing()
          ? "Mixing"
          : d.src
            ? "Now playing"
            : s.finished
              ? "Set complete"
              : d.offset
                ? "Paused"
                : "Ready to mix";
    $("#state-text").textContent = label;
    $("#smart").classList.toggle("running", !!d.src);
    $("#mix-status").textContent = m.plan
      ? mixing()
        ? fxName(m.plan.fx) + " → " + m.plan.to.track.title
        : fxName(m.plan.fx) + " in " + clock(Math.ceil(m.plan.start - m.now))
      : t.beats
        ? "Calibration audio"
        : s.style + " mix";
    $("#elapsed").textContent = clock(p);
    $("#length").textContent = clock(len);
    $("#selection").textContent =
      len < t.duration - 0.01
        ? "Highlight  " + clock(win.start) + " – " + clock(win.end)
        : "Full track";
    if (document.activeElement !== $("#progress") || d.src)
      $("#progress").value = Math.round(1000 * u);
    const canvas = $("#progress-wave"),
      w = canvas.clientWidth * 2,
      h = canvas.clientHeight * 2;
    const stamp = [w, h, Math.floor(u * w), win.start, len, t.id].join(",");
    if (!w || lastPaint === stamp) return;
    lastPaint = stamp;
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d"),
      peaks = t.peaks;
    for (let j = 0; j < w; j += 8) {
      let i = Math.floor(
        ((win.start + (len * j) / w) / t.duration) * peaks.length,
      );
      let count = Math.ceil(((8 * len) / w / t.duration) * peaks.length);
      const v = Math.max(0, ...peaks.slice(i, i + count)),
        height = Math.max(4, v ** 0.78 * h * 0.95);
      g.fillStyle = j <= w * u ? "#e8ddff" : "#aa87ff";
      g.globalAlpha = j <= w * u ? 1 : 0.75;
      g.fillRect(j, (h - height) / 2, 5, height);
    }
    g.globalAlpha = 1;
    g.fillStyle = "#fff";
    g.fillRect(w * u, 0, 3, h);
  }
  configure();
  page("smart");
  return { refresh, frame, blend, release, enqueue, play };
}
