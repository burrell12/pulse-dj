import { fxName } from "./transitions.js";
import { installSmart } from "./smart.js";
import { transpose } from "./channel.js";
import { installConsole } from "./console.js";
import { installCloud } from "./soundcloud.js";
import { installFX } from "./fx-ui.js";
import {
  createIcons,
  Import,
  Shuffle,
  Search,
  SlidersHorizontal,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Music2,
  AudioLines,
  Folder,
  Plus,
  ListPlus,
  Ellipsis,
  Check,
  Disc3,
  Clock3,
  Headphones,
  Megaphone,
  Siren,
  Bomb,
  HandMetal,
  Laugh,
  Drum,
  Hand,
  TrendingUp,
  Maximize,
  Sparkles,
  SkipBack,
  SkipForward,
  GripVertical,
  ArrowUp,
  ArrowDown,
  X,
  Music,
  ArrowUpToLine,
  Repeat,
  ArrowDownToLine,
} from "lucide";
import { Mixer } from "./engine.js";
import { openLibrary, read, save, ingest, demos } from "./library.js";
import { matches } from "./match.js";
const $ = (s) => document.querySelector(s),
  icons = () =>
    createIcons({
      icons: {
        Import,
        Shuffle,
        Search,
        SlidersHorizontal,
        Play,
        Pause,
        ChevronLeft,
        ChevronRight,
        Music2,
        AudioLines,
        Folder,
        Plus,
        ListPlus,
        Ellipsis,
        Check,
        Disc3,
        Clock3,
        Headphones,
        Megaphone,
        Siren,
        Bomb,
        HandMetal,
        Laugh,
        Drum,
        Hand,
        TrendingUp,
        Maximize,
        Sparkles,
        SkipBack,
        SkipForward,
        GripVertical,
        ArrowUp,
        ArrowDown,
        X,
        Music,
        ArrowUpToLine,
        Repeat,
        ArrowDownToLine,
      },
    });
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const clock = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
let tracks = [],
  crates = [],
  view = "All tracks",
  sort = "",
  dir = 1,
  timer,
  busy = false;
function notify(s) {
  let o = $("output");
  o.textContent = s;
  o.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (o.hidden = true), 3800);
}
window.addEventListener("unhandledrejection", (e) => notify(e.reason.message));
const m = new Mixer(render, notify),
  D = m.decks;
const drawFX = installFX(m);
document.addEventListener(
  "click",
  () => {
    if (m.ctx.state !== "running") m.ctx.resume();
  },
  true,
);
const keys = Array.from(
  { length: 24 },
  (_, i) => 1 + Math.floor(i / 2) + (i % 2 ? "B" : "A"),
);
const options = (a) => a.map((k) => "<option>" + esc(k) + "</option>").join("");
$("#key").innerHTML = '<option value="">All keys</option>' + options(keys);
function genres() {
  let g = $("#genre"),
    v = g.value;
  g.innerHTML =
    '<option value="">All genres</option>' +
    options([...new Set(tracks.map((t) => t.genre))]);
  g.value = v;
}
const ranges = {
  "Under 100 BPM": (t) => t.bpm > 0 && t.bpm < 100,
  "100 – 119 BPM": (t) => t.bpm >= 100 && t.bpm < 120,
  "120 – 129 BPM": (t) => t.bpm >= 120 && t.bpm < 130,
  "130+ BPM": (t) => t.bpm >= 130,
};
function pool() {
  let c = crates.find((c) => c.id === view),
    a = D[m.active].track;
  let list = c
    ? c.ids.map((id) => tracks.find((t) => t.id === id)).filter(Boolean)
    : view === "Harmonic Match" && a
      ? matches(a, tracks)
      : tracks.filter(ranges[view] || (() => true));
  return list.filter(
    (t) =>
      (t.title + " " + t.artist)
        .toLowerCase()
        .includes($("#search").value.toLowerCase()) &&
      (!$("#min").value || t.bpm >= +$("#min").value) &&
      (!$("#max").value || t.bpm <= +$("#max").value) &&
      (!$("#key").value || t.key === $("#key").value) &&
      (!$("#genre").value || t.genre === $("#genre").value) &&
      (!$("#energy").value ||
        $("#energy").value ===
          (t.energy < 4 ? "Low" : t.energy < 7 ? "Mid" : "High")),
  );
}
m.pool = pool;
function button(label, icon, id) {
  return (
    '<button data-view="' +
    esc(id || label) +
    '" class="' +
    (view === (id || label) ? "selected" : "") +
    '"><i data-lucide="' +
    icon +
    '"></i><span>' +
    esc(label) +
    "</span></button>"
  );
}
function side() {
  $("#side").innerHTML =
    "<h4>Library</h4>" +
    button("All tracks", "music-2") +
    button("Harmonic Match", "audio-lines") +
    '<h4>Crates<button id="add" aria-label="Create crate"><i data-lucide="plus"></i></button></h4>' +
    crates.map((c) => button(c.name, "folder", c.id)).join("") +
    button("New crate", "plus") +
    "<h4>Smart playlists</h4>" +
    Object.keys(ranges)
      .map((r) => button(r, "disc-3"))
      .join("");
  $("#title").textContent = crates.find((c) => c.id === view)?.name || view;
}
$("#side").onclick = (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  if (b.id === "add" || b.dataset.view === "New crate")
    return modal(
      "New crate",
      '<label>Name<input name="name" required maxlength="45" autofocus></label>',
      async (data) => {
        let c = {
          id: crypto.randomUUID(),
          ids: [],
          name: data.name.trim() || "Crate",
        };
        await save(c, null, "crates");
        crates.push(c);
        view = c.id;
        reset();
      },
    );
  view = b.dataset.view;
  reset();
};
function modal(title, html, action) {
  $("dialog h2").textContent = title;
  $("#fields").innerHTML = html;
  $("#form").onsubmit = async (e) => {
    e.preventDefault();
    await action(Object.fromEntries(new FormData(e.target)));
    $("dialog").close();
    render();
  };
  $("dialog").showModal();
}
$("#close").onclick = () => $("dialog").close();
function edit(t) {
  modal(
    t.title,
    '<label>Add to or remove from crate<select name="crate"><option value="">No change</option>' +
      crates
        .map(
          (c) =>
            '<option value="' +
            c.id +
            '">' +
            (c.ids.includes(t.id) ? "Remove from " : "Add to ") +
            esc(c.name) +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      (t.beats
        ? "<p>Metronome and reference tone for testing transitions.</p>"
        : '<label>BPM<input type="number" min="1" max="400" step="any" name="bpm" required value="' +
          (t.bpm || "") +
          '"></label><label>Key<select name="key">' +
          options(["?", ...keys]) +
          '</select></label><label>First beat (seconds)<input name="phase" type="number" step="any" required min="0" max="' +
          t.duration +
          '" value="' +
          t.phase +
          '"></label><label>Genre<input name="genre" value="' +
          esc(t.genre) +
          '"></label>'),
    async (data) => {
      let c = crates.find((c) => c.id === data.crate);
      if (c) {
        c.ids = c.ids.includes(t.id)
          ? c.ids.filter((x) => x !== t.id)
          : [...c.ids, t.id];
        await save(c, null, "crates");
      }
      if (!t.beats) {
        Object.assign(t, {
          bpm: +data.bpm,
          key: data.key,
          phase: +data.phase,
          genre: data.genre,
        });
        await save(t);
        genres();
      }
    },
  );
  if (!t.beats) $("#fields select[name=key]").value = t.key;
}
const urls = new Map();
function art(t) {
  if (t.art) {
    if (!urls.has(t.id)) urls.set(t.id, URL.createObjectURL(t.art));
    return '<img class="art" alt="" src="' + urls.get(t.id) + '">';
  }
  let h = [88, 265, 23, 186, 334, 223][t.seed - 1 || 0] || 155;
  return (
    '<div class="art" style="background:repeating-radial-gradient(ellipse at ' +
    (t.seed || 3) * 13 +
    "% 90%,transparent 0 2px,#12141a77 3px 4px),linear-gradient(" +
    (t.seed || 2) * 45 +
    "deg,#090910 10%,hsl(" +
    h +
    ' 90% 60%),#fbffed)"></div>'
  );
}
function stars(t) {
  let n = +localStorage.getItem("stars:" + t.id) || 0;
  return (
    '<button class="rating" title="Cycle rating" aria-label="Rating ' +
    n +
    ' of 5">' +
    "★".repeat(n) +
    "<span>" +
    "☆".repeat(5 - n) +
    "</span></button>"
  );
}
function table() {
  let list = pool();
  if (sort === "rating")
    for (let t of list) t.rating = +localStorage.getItem("stars:" + t.id) || 0;
  if (sort)
    list.sort(
      (a, b) =>
        dir *
        String(a[sort]).localeCompare(String(b[sort]), undefined, {
          numeric: true,
        }),
    );
  $("#count").textContent = list.length;
  $("tbody").innerHTML =
    list
      .map(
        (t) =>
          '<tr class="' +
          (!D[0].ejected && D[0].track === t
            ? "loadedA"
            : !D[1].ejected && D[1].track === t
              ? "loadedB"
              : "") +
          '" data-id="' +
          esc(t.id) +
          '"><td><div class="track">' +
          art(t) +
          "<div><strong>" +
          esc(t.title) +
          "</strong><small>" +
          esc(t.artist) +
          "</small></div></div></td><td>" +
          esc(t.artist) +
          "</td><td>" +
          (t.bpm || "—") +
          '</td><td><span class="badge" style="--t:hsl(' +
          ((parseInt(t.key) * 38) % 360 || 90) +
          ' 85% 74%)">' +
          t.key +
          "</span></td><td>" +
          esc(t.genre) +
          '</td><td><div class="meter" title="' +
          t.energy +
          '/10">' +
          Array.from(
            { length: 5 },
            (_, j) => '<i class="' + (j * 2 < t.energy ? "lit" : "") + '"></i>',
          ).join("") +
          "</div></td><td>" +
          clock(t.duration) +
          "</td><td>" +
          stars(t) +
          '</td><td><div class="actions"><button title="Load A">A</button><button title="Load B">B</button><button title="Queue next"><i data-lucide="' +
          ((m.next || m.plan?.to.track) === t ? "check" : "list-plus") +
          '"></i></button><button title="Track details and crates"><i data-lucide="ellipsis"></i></button></div></td></tr>',
      )
      .join("") ||
    '<tr><td colspan="9">No tracks here. Import audio or change your filters.</td></tr>';
  icons();
}
$("thead").onclick = (e) => {
  let k = e.target.dataset.sort;
  if (!k) return;
  dir = k === sort ? -dir : 1;
  sort = k;
  document
    .querySelectorAll("th[data-sort]")
    .forEach(
      (el) =>
        (el.textContent =
          el.textContent.replace(/ [↑↓]/, "") +
          (el === e.target ? (dir === 1 ? " ↑" : " ↓") : "")),
    );
  table();
};
$("tbody").onclick = async (e) => {
  let b = e.target.closest("button"),
    tr = e.target.closest("tr[data-id]");
  if (!tr) return;
  let t = tracks.find((t) => t.id === tr.dataset.id);
  if (b?.classList.contains("rating")) {
    let k = "stars:" + t.id;
    localStorage.setItem(k, ((+localStorage.getItem(k) || 0) + 1) % 6);
    table();
    return;
  }
  if (!b || b.title.startsWith("Track")) return edit(t);
  if (b.title === "Queue next") {
    if (m.smart) return smart.enqueue(t, true);
    m.cancel();
    m.next = t;
    render();
    if (m.auto) await m.schedule();
    return;
  }
  manual();
  let d = D[b.textContent === "A" ? 0 : 1];
  await m.load(d, t);
  if (!D[1 - d.i].src) {
    m.active = d.i;
    m.fade(d.i);
  }
  render();
};
function reset() {
  sort = "";
  document
    .querySelectorAll("#filters input,#filters select,#search")
    .forEach((el) => (el.value = ""));
  render();
}
$("#reset").onclick = reset;
$("#filter").onclick = () => ($("#filters").hidden = !$("#filters").hidden);
$("#search").oninput = $("#filters").oninput = table;
function manual() {
  m.smart = null;
  m.auto = false;
  m.cancel();
}
for (let d of D) {
  let el = (d.el = document.createElement("div"));
  el.className = "deck";
  el.innerHTML =
    '<div class="row"><div class="letter">' +
    "AB"[d.i] +
    '</div><div class="name"><strong></strong><small></small></div><div class="tempo"></div><span class="badge"></span></div><canvas title="Seek"></canvas><div class="row controls"><button class="play"></button><button title="Nudge back 40 ms"><i data-lucide="chevron-left"></i></button><button title="Nudge forward 40 ms"><i data-lucide="chevron-right"></i></button><button class="sync">SYNC</button><time></time></div>';
  $("#decks").append(el);
  let [play, back, next, sync] = el.querySelectorAll("button");
  play.onclick = async () => {
    if (m.smart && m.active === d.i) return smart.play();
    if (m.smart) smart.release();
    if (!d.buf)
      return notify(
        d.ejected ? "Load a track first" : "Wait for the deck to load",
      );
    if (m.plan && m.now >= m.plan.start) manual();
    if (m.plan?.to === d) manual();
    let lead = D[1 - d.i];
    if (
      !d.src &&
      d.sync &&
      lead.src &&
      lead.start <= m.now &&
      lead.track.bpm &&
      d.track.bpm
    ) {
      manual();
      let target = lead.track.bpm * lead.rate,
        r = target / d.track.bpm;
      if (r < 0.75 || r > 1.33)
        return notify("Turn off Sync to play across a large tempo gap");
      let offset = d.offset;
      if (d.rate !== r || d.base !== r) await m.load(d, d.track, r);
      if (!d.buf || !lead.src) return;
      let beat = 60 / target,
        origin = lead.start + (lead.track.phase - lead.offset) / lead.rate;
      let when = origin + Math.ceil((m.now + 0.08 - origin) / beat) * beat;
      m.start(d, when, offset || d.track.phase);
      return;
    }
    m.toggle(d);
    if (m.auto) await m.schedule();
  };
  back.onclick = () => seek(m.position(d) - 0.04);
  next.onclick = () => seek(m.position(d) + 0.04);
  function seek(p) {
    if (!d.buf) return;
    manual();
    m.seek(d, p);
  }
  sync.onclick = async () => {
    let other = D[1 - d.i];
    if (!d.buf || !other.track || !other.buf) return;
    if (d.stems?.some(Boolean)) return notify("Reset stems before tempo sync");
    manual();
    d.sync = !d.sync;
    let r =
      d.sync && d.track.bpm && other.track.bpm
        ? (other.track.bpm * other.rate) / d.track.bpm
        : 1;
    if (r < 0.75 || r > 1.33) {
      d.sync = false;
      render();
      return notify("Tempo gap too large");
    }
    let pos = m.position(d),
      was = !!d.src;
    if (d.rate !== r || d.base !== r) {
      await m.load(d, d.track, r);
      d.offset = pos;
      if (was && d.buf) m.start(d);
    }
    render();
  };
  let canvas = el.querySelector("canvas");
  canvas.onclick = (e) =>
    seek((e.offsetX / canvas.clientWidth) * d.track.duration);
}
const drawConsole = installConsole(m, manual, render, notify, art);
function render() {
  for (let d of D) {
    let t = d.track;
    if (!t) continue;
    let q = (s) => d.el.querySelector(s);
    d.el.classList.toggle("empty", !!d.ejected);
    if (d.ejected) {
      q("strong").textContent = "Load a track";
      q("small").textContent = "Select " + "AB"[d.i] + " in the library";
      q(".tempo").textContent = "—";
      q(".badge").textContent = "—";
      q(".sleeve").replaceChildren();
      q("canvas").width = 0;
      q("time").textContent = "0:00";
      q(".play").title = "Play";
      q(".play").innerHTML = '<i data-lucide="play"></i>';
      continue;
    }
    q("strong").textContent = t.title;
    q("small").textContent = d.loading ? "Preparing audio…" : t.artist;
    q(".tempo").innerHTML = (t.bpm * d.rate).toFixed(2) + " <span>BPM</span>";
    q(".badge").textContent = transpose(t.key, d.shift);
    q(".sync").classList.toggle("active", d.sync);
    let playing = d.src && d.start <= m.now;
    q(".play").title = playing ? "Pause" : "Play";
    q(".play").innerHTML =
      '<i data-lucide="' + (playing ? "pause" : "play") + '"></i>';
    d.drawn = null;
  }
  $("#auto").classList.toggle("on", m.auto);
  $("#auto span").textContent = m.auto ? "Active" : "Off";
  let msg = $("#message");
  msg.textContent = m.plan
    ? "Next • " +
      m.plan.to.track.title +
      "  /  " +
      fxName(m.plan.fx) +
      (m.plan.dur < 0.1 ? "" : " • " + Math.round(m.plan.dur * 10) / 10 + "s")
    : m.next
      ? "Queued • " + m.next.title
      : m.auto
        ? "Auto-Mix active • Play a track to start or queue a match."
        : "";
  msg.hidden = !msg.textContent;
  side();
  table();
  smart?.refresh();
}
function frame() {
  if (m.streaming) {
    requestAnimationFrame(frame);
    return;
  }
  m.tick();
  drawFX();
  if (document.body.dataset.page === "smart") {
    smart.frame();
    requestAnimationFrame(frame);
    return;
  }
  drawConsole();
  $("#fade").value = Math.round(m.x * 1000);
  for (let d of D) {
    let t = d.track;
    if (!t || d.ejected) continue;
    let c = d.el.querySelector("canvas"),
      w = c.clientWidth * 2,
      h = c.clientHeight * 2,
      p = m.position(d),
      x = Math.floor((w * p) / t.duration);
    if (
      d.src &&
      d.start <= m.now &&
      d.el.querySelector(".play").title === "Play"
    )
      render();
    if (
      d.drawn === x &&
      c.width === w &&
      c.height === h &&
      d.sec === Math.floor(p)
    )
      continue;
    d.sec = Math.floor(p);
    d.drawn = x;
    c.width = w;
    c.height = h;
    d.el.querySelector("time").innerHTML =
      clock(p) + " <span>/ " + clock(t.duration) + "</span>";
    let g = c.getContext("2d");
    if (t.bpm)
      for (let i = 0; i < 5000; i++) {
        let a = ((t.phase + (i * 60) / t.bpm) / t.duration) * w;
        if (a > w) break;
        g.fillStyle = i % 4 ? "#ffffff12" : "#ffffff30";
        g.fillRect(a, 0, 1, h);
        if (i % 4 === 0) g.fillRect(a, 0, 3, 10);
      }
    g.fillStyle = d.i ? "#ff4658" : "#19caff";
    for (let j = 0; j < w; j += 5) {
      let a = Math.floor((j / w) * t.peaks.length),
        v = Math.max(
          ...t.peaks.slice(a, Math.ceil(((j + 5) / w) * t.peaks.length)),
        );
      let y = Math.max(2, Math.min(1, v ** 0.65) * h * 0.46);
      g.fillRect(j, h / 2 - y, 3.5, 2 * y);
    }
    g.fillStyle = "#090a0f99";
    g.fillRect(0, 0, x, h);
    g.fillStyle = "white";
    g.fillRect(x, 0, 3, h);
  }
  requestAnimationFrame(frame);
}
$("#fade").oninput = (e) => {
  manual();
  m.fade(+e.target.value / 1000);
  m.active = m.x > 0.5 ? 1 : 0;
};
$("#fade").onchange = render;
$("#sort").onchange = (e) => {
  sort = e.target.value;
  dir = 1;
  table();
};
$("#auto").onclick = async () => {
  if (m.smart) {
    smart.release();
    render();
    return;
  }
  m.auto = !m.auto;
  if (!m.auto) m.cancel();
  render();
  if (m.auto) await m.schedule();
};
$("#mix").onclick = async () => {
  if (m.smart) return smart.blend();
  if (m.plan && m.now >= m.plan.start) return;
  if (m.plan) m.next = m.plan.to.track;
  m.cancel();
  if (!D[m.active].buf) return notify("Load a track first");
  if (!D[m.active].src) m.start(D[m.active]);
  if (!D[1 - m.active].ejected) m.next ??= D[1 - m.active].track;
  await m.schedule(true);
};
// Use Shift combinations to leave normal keyboard navigation and form editing intact.
document.addEventListener("keydown", (e) => {
  if (
    !e.shiftKey ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    m.streaming ||
    e.target.isContentEditable ||
    e.target.closest("textarea,select,input:not([type=range])") ||
    document.querySelector("dialog[open]")
  )
    return;
  const pro = document.body.dataset.page === "pro";
  const play = (i) => D[i].el.querySelector(".play");
  const target = {
    KeyI: $("#import"),
    KeyM: pro ? $("#mix") : $("#blend"),
    Space: pro ? play(m.active) : $("#start-smart"),
    KeyA: pro && play(0),
    KeyB: pro && play(1),
  }[e.code];
  if (!target) return;
  e.preventDefault();
  if (!e.repeat) target.click();
});
$("#import").onclick = () => $("#files").click();
$("#files").onchange = (e) => {
  importFiles([...e.target.files]);
  e.target.value = "";
};
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
document.ondragleave = () => document.body.classList.remove("drag");
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  if (!m.streaming) importFiles([...e.dataTransfer.files]);
};
async function importFiles(files) {
  if (busy) return notify("Import already running");
  busy = true;
  let added = 0,
    failed = 0;
  for (let [i, file] of files.entries()) {
    let id = JSON.stringify([file.name, file.size, file.lastModified]);
    if (tracks.some((t) => t.id === id)) continue;
    $("#import").textContent = "Analyzing " + (i + 1) + "/" + files.length;
    try {
      let t = await ingest(m.ctx, file, id);
      if (tracks === demos) {
        tracks = [];
        m.next = null;
      }
      tracks.unshift(t);
      added++;
      genres();
      render();
    } catch (e) {
      failed++;
      console.warn(file.name, e);
    }
  }
  busy = false;
  $("#import").innerHTML = '<i data-lucide="import"></i>Import tracks';
  icons();
  notify(
    added +
      " imported • " +
      failed +
      " failed • " +
      (files.length - added - failed) +
      " skipped",
  );
  if (added && D.some((d) => d.track?.beats && d.src)) {
    smart.release();
    for (const d of D) m.stop(d);
  }
  if (
    added &&
    !D.some((d) => d.src) &&
    D.every((d) => d.track?.beats || d.track === D[0].track)
  ) {
    view = "All tracks";
    m.active = 0;
    m.fade(0);
    await m.load(D[0], tracks[0]);
    await m.load(D[1], matches(tracks[0], tracks)[0] || tracks[1] || tracks[0]);
    render();
  }
}
async function init() {
  await openLibrary();
  tracks = await read("tracks");
  crates = await read("crates");
  if (!tracks.length) tracks = demos;
  genres();
  await m.load(D[0], tracks[0]);
  await m.load(D[1], matches(tracks[0], tracks)[0] || tracks[1] || tracks[0]);
  frame();
}
installCloud(m);
const smart = installSmart({
  m,
  render,
  notify,
  icons,
  art,
  tracks: () => tracks,
  crates: () => crates,
});
init().catch((e) => notify("Library unavailable: " + e.message));

let deferredInstall;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstall = event;
  $("#install-app").hidden = false;
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  $("#install-app").hidden = true;
});
$("#install-app").onclick = async () => {
  if (!deferredInstall) {
    notify("Use your browser menu, then choose Add to Home Screen");
    return;
  }
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
};

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
