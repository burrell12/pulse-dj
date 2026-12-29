// Only public SoundCloud share links are accepted. Never inject oEmbed HTML.
export const example =
  "https://soundcloud.com/street-fanci/good-at-it-remix-feat-kevin";
export function publicLink(value) {
  const raw = value.trim();
  if (raw.length > 2048 || !/^https:\/\//i.test(raw))
    throw Error("Paste a full https:// SoundCloud link.");
  const u = new URL(raw);
  if (u.username || u.password || u.port || u.searchParams.has("secret_token"))
    throw Error("Use a public SoundCloud link.");
  const slug = "[a-zA-Z0-9_-]+";
  if (u.hostname === "on.soundcloud.com") {
    if (!/^\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname))
      throw Error("Invalid share link.");
  } else {
    if (
      !["soundcloud.com", "m.soundcloud.com", "www.soundcloud.com"].includes(
        u.hostname,
      ) ||
      !new RegExp("^/" + slug + "/(sets/)?" + slug + "/?$").test(u.pathname)
    )
      throw Error("Use a SoundCloud track or playlist link.");
    u.hostname = "soundcloud.com";
  }
  return u.origin + u.pathname.replace(/\/$/, "");
}
export function endpoint(value) {
  const url = new URL("https://soundcloud.com/oembed");
  url.searchParams.set("format", "json");
  url.searchParams.set("url", publicLink(value));
  return url.href;
}
export function player(meta) {
  const src = meta.html?.match(/\bsrc=["']([^"']+)["']/i)?.[1];
  if (!src) throw Error("No player available.");
  const embed = new URL(src.replaceAll("&amp;", "&"));
  const resource = embed.searchParams.get("url") || "";
  if (
    embed.origin !== "https://w.soundcloud.com" ||
    !/^https:\/\/api\.soundcloud\.com\/(tracks|playlists)\/[0-9]+$/.test(
      resource,
    )
  )
    throw Error("This link is not a public track or playlist.");
  const playlist = resource.includes("/playlists/");
  const params = new URLSearchParams({
    url: resource,
    visual: "true",
    auto_play: "false",
    show_artwork: "true",
    color: "#ff5500",
  });
  return {
    id: resource,
    title: String(meta.title || "SoundCloud"),
    playlist,
    src: "https://w.soundcloud.com/player/?" + params,
  };
}
export function installCloud(m) {
  const q = (s) => document.querySelector(s),
    cloud = q("#cloud"),
    local = q("main"),
    input = q("#sc-url"),
    stage = q("#sc-stage"),
    status = q("#sc-info"),
    external = q("#sc-open"),
    heart = q("#sc-save");
  const key = "pulse-sc-bookmarks";
  let saved = [],
    current = null,
    request = 0,
    controller;
  let widget = null,
    widgetApiLoading = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) || "[]").filter(
      (b) =>
        publicLink(b.link) === b.link &&
        typeof b.title === "string" &&
        typeof b.id === "string",
    );
  } catch {
    saved = [];
  }
  function draw() {
    const list = q("#sc-list");
    list.replaceChildren();
    q("#sc-empty").hidden = !!saved.length;
    heart.hidden = !current;
    const liked = current && saved.some((b) => b.id === current.id);
    heart.textContent = liked ? "♥ Saved" : "♡ Save";
    heart.setAttribute("aria-pressed", String(!!liked));
    for (const item of saved) {
      const row = document.createElement("div"),
        play = document.createElement("button"),
        remove = document.createElement("button");
      play.textContent = item.title;
      play.onclick = () => load(item.link);
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove " + item.title);
      remove.onclick = () => persist(saved.filter((b) => b.id !== item.id));
      row.append(play, remove);
      list.append(row);
    }
  }
  function persist(next) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      saved = next;
      draw();
    } catch {
      status.textContent = "Could not save. Check device storage.";
    }
  }
  heart.onclick = () => {
    if (current)
      persist(
        saved.some((b) => b.id === current.id)
          ? saved.filter((b) => b.id !== current.id)
          : [current, ...saved],
      );
  };
  function clear() {
    ++request;
    controller?.abort();
    widget = null;
    stage.replaceChildren();
    q("#sc-play").hidden = true;
    q("#sc-pause").hidden = true;
    q("#sc-stop").hidden = true;
    q("#sc-play").classList.remove("live");
    q("#sc-pause").classList.remove("live");
    q("#sc-stop").classList.remove("live");
    current = null;
    external.hidden = true;
    external.removeAttribute("href");
    status.textContent = "";
    draw();
  }
  function setupWidget(frame) {
    const ready = () => {
      if (!window.SC?.Widget) return;
      widget = window.SC.Widget(frame);
      widget.bind(window.SC.Widget.Events.READY, () => {
        q("#sc-play").hidden = false;
        q("#sc-pause").hidden = false;
        q("#sc-stop").hidden = false;
        q("#sc-play").classList.add("live");
        q("#sc-pause").classList.remove("live");
        q("#sc-stop").classList.remove("live");
      });
      widget.bind(window.SC.Widget.Events.PLAY, () => {
        q("#sc-play").classList.remove("live");
        q("#sc-pause").classList.add("live");
        q("#sc-stop").classList.remove("live");
      });
      widget.bind(window.SC.Widget.Events.PAUSE, () => {
        q("#sc-play").classList.add("live");
        q("#sc-pause").classList.remove("live");
      });
      widget.bind(window.SC.Widget.Events.FINISH, () => {
        q("#sc-play").classList.add("live");
        q("#sc-pause").classList.remove("live");
        q("#sc-stop").classList.remove("live");
      });
    };
    if (window.SC?.Widget) {
      ready();
    } else if (!widgetApiLoading) {
      widgetApiLoading = new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "https://w.soundcloud.com/player/api.js";
        script.onload = resolve;
        script.onerror = resolve;
        document.head.append(script);
      }).then(ready);
    } else {
      widgetApiLoading.then(ready);
    }
  }
  async function load(raw) {
    clear();
    let link;
    try {
      link = publicLink(raw);
    } catch {
      status.textContent =
        "Paste a public SoundCloud track or playlist URL, including https://.";
      return;
    }
    input.value = link;
    external.href = link;
    external.hidden = false;
    const ticket = request;
    controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    status.textContent = "Looking up the SoundCloud player…";
    try {
      const res = await fetch(endpoint(link), {
        signal: controller.signal,
        credentials: "omit",
      });
      if (!res.ok) throw Error();
      const item = player(await res.json());
      if (ticket !== request) return;
      const frame = document.createElement("iframe");
      frame.title = item.title;
      frame.allow = "autoplay; encrypted-media";
      frame.height = item.playlist ? "465" : "315";
      frame.src = item.src;
      stage.replaceChildren(frame);
      setupWidget(frame);
      status.textContent = item.title;
      current = { id: item.id, title: item.title, link };
      draw();
    } catch {
      if (ticket === request)
        status.textContent =
          "Player unavailable. Check your connection or open the link in SoundCloud. For a short link, try the full track URL.";
    } finally {
      clearTimeout(timer);
    }
  }
  q("#sc-form").onsubmit = (e) => {
    e.preventDefault();
    load(input.value);
  };
  q("#sc-play").onclick = () => widget?.play();
  q("#sc-pause").onclick = () => widget?.pause();
  q("#sc-stop").onclick = () => {
    widget?.pause();
    widget?.seekTo(0);
  };
  q("#sc-example").onclick = () => load(example);
  function select(stream) {
    if (stream === !cloud.hidden) return;
    if (stream) {
      m.stopPreview?.();
      m.streaming = true;
      m.stopPads?.();
      document.querySelectorAll("video").forEach((v) => v.pause());
      m.out.gain.value = 0;
      m.auto = false;
      m.cancel();
      for (const d of m.decks)
        if (d.src) {
          d.offset = m.position(d);
          m.stop(d);
        }
      m.update();
    } else {
      clear();
      m.streaming = false;
      m.out.gain.value = 1;
    }
    local.hidden = stream;
    cloud.hidden = !stream;
    q("#import").hidden = stream;
    q("#status").hidden = stream;
    q("#sc-button").setAttribute("aria-pressed", String(stream));
    q("#local-button").setAttribute("aria-pressed", String(!stream));
  }
  q("#sc-button").onclick = () => select(true);
  q("#local-button").onclick = () => select(false);
  draw();
}
