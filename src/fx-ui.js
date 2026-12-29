import { defaults, settings, period } from "./spatial.js";
export function installFX(m) {
  const panel = document.querySelector("#spatial"),
    q = (s) => panel.querySelector(s);
  const storage = "pulse-spatial-v1";
  let state = settings();
  try {
    state = settings(JSON.parse(localStorage.getItem(storage) || "{}"));
  } catch {}
  const ranges = ["seconds", "depth", "bass", "room", "echo"];
  function update() {
    m.fx.apply(state);
    panel.dataset.mode = state.mode;
    for (let b of panel.querySelectorAll("[data-fx]"))
      b.setAttribute("aria-pressed", String(state.mode === b.dataset.fx));
    for (let k of ranges) {
      let el = q("#fx-" + k);
      el.value = state[k];
      el.previousElementSibling.textContent =
        state[k] + (k === "seconds" ? " s" : k === "bass" ? " dB" : "%");
    }
    q("#lock").checked = state.sync;
    q("#cycles").value = state.bars;
    q("#bar-speed").hidden = !state.sync;
    q("#free-speed").hidden = state.sync;
    q("#fx-note").textContent =
      state.mode === "Off"
        ? "Choose 8D or 16D to hear the effect."
        : state.mode === "8D"
          ? "The full mix circles you."
          : "Lows and highs circle in opposite directions.";
    try {
      localStorage.setItem(storage, JSON.stringify(state));
    } catch {}
  }
  for (let b of panel.querySelectorAll("[data-fx]"))
    b.onclick = () => {
      state.mode = b.dataset.fx;
      update();
    };
  q("#fx-expand").onclick = () => {
    let box = q("#fx-body");
    box.hidden = !box.hidden;
    q("#fx-expand").setAttribute("aria-expanded", String(!box.hidden));
  };
  q("#fx-reset").onclick = () => {
    state = { ...defaults, mode: state.mode };
    update();
  };
  q("#lock").onchange = (e) => {
    state.sync = e.target.checked;
    update();
  };
  q("#cycles").onchange = (e) => {
    state.bars = +e.target.value;
    update();
  };
  for (let k of ranges)
    q("#fx-" + k).oninput = (e) => {
      state[k] = +e.target.value;
      update();
    };
  update();
  let last = "";
  return () => {
    let d = m.decks[m.active],
      turn = m.fx.tick(d),
      bpm = (d.track?.bpm || 0) * d.rate;
    if (state.mode !== "Off") {
      q(".orbit").style.setProperty("--angle", turn * 360 + "deg");
      let label =
        (state.sync && bpm ? +bpm.toFixed(1) + " BPM · " : "Free · ") +
        Number(period(state, bpm).toFixed(1)) +
        " s / turn";
      if (label !== last) {
        q("#rotation").textContent = label;
        last = label;
      }
    }
  };
}
