// Short procedural DJ effects. The pads can also trigger local samples.
function generate(c, i) {
  const sr = c.sampleRate,
    times = [1.35, 2.1, 1.7, 2.25, 1.2, 0.7, 0.5, 1.4],
    n = Math.floor(times[i] * sr),
    buf = c.createBuffer(1, n, sr),
    a = buf.getChannelData(0);
  let phase = 0,
    noise = 0;
  const sin = (x) => Math.sin(x * 2 * Math.PI);
  for (let j = 0; j < n; j++) {
    let t = j / sr,
      x = j / n,
      v = 0,
      r = Math.random() * 2 - 1;
    noise = 0.89 * noise + 0.11 * r;
    switch (i) {
      case 0:
        phase += (308 - 70 * x ** 5) / sr;
        v =
          (sin(phase) + 0.6 * sin(phase * 1.51) + 0.4 * sin(phase * 3)) * 0.38;
        break;
      case 1:
        phase += (810 + 340 * sin(t * 1.3)) / sr;
        v = sin(phase) * 0.57;
        break;
      case 2:
        v = (3 * noise + 0.32 * r + 0.45 * sin(46 * t)) * Math.exp(-4 * x);
        break;
      case 3:
        v =
          r *
          (0.2 +
            0.18 * Math.cos(37 * t) ** 10 +
            0.19 * Math.cos(89 * t) ** 14 +
            0.2 * Math.cos(49 * t) ** 6);
        break;
      case 4:
        phase += (210 + 75 * sin(t * 4.9) + 60 * x) / sr;
        v =
          (sin(phase) +
            0.6 * sin(phase * 2) +
            0.4 * sin(phase * 4) +
            0.28 * r) *
          (0.5 + 0.5 * sin(t * 4.9)) ** 2 *
          0.4;
        break;
      case 5:
        v = sin(50 * t + 3 * (1 - Math.exp(-60 * t))) * Math.exp(-5 * x);
        break;
      case 6:
        v = r * Math.exp(-9 * x);
        break;
      case 7:
        v = (r + sin(110 * t + 1100 * t * t)) * 0.38 * x;
        break;
    }
    a[j] = Math.tanh(v) * Math.min(1, t * 140, (1 - x) * 8);
  }
  return buf;
}
export function installSampler(m, notify) {
  const c = m.ctx,
    bank = document.querySelector("#sampler"),
    vol = c.createGain();
  vol.gain.value = 0.6;
  vol.connect(m.master);
  let active = new Map(),
    custom = [],
    edit = false;
  bank.innerHTML =
    '<div class="sam-head">SAMPLER <button>Load</button></div><div class="tiles"></div><div class="sam-end"><input aria-label="Sampler volume" type="range" value="60"><button>Stop</button></div>';
  const editBtn = bank.querySelector("button");
  editBtn.onclick = () => {
    edit = !edit;
    editBtn.classList.toggle("lit", edit);
    editBtn.textContent = edit ? "Pick pad" : "Load";
  };
  bank.querySelector("input").oninput = (e) =>
    vol.gain.setTargetAtTime(e.target.value / 100, c.currentTime, 0.02);
  const labels = [
    "Air Horn",
    "Siren",
    "Explosion",
    "Applause",
    "Laugh",
    "Kick",
    "Clap",
    "Riser",
  ];
  labels.forEach((title, i) => {
    const b = document.createElement("button");
    b.innerHTML =
      '<i data-lucide="' +
      [
        "megaphone",
        "siren",
        "bomb",
        "hand-metal",
        "laugh",
        "drum",
        "hand",
        "trending-up",
      ][i] +
      '"></i><span>' +
      title +
      "</span>";
    bank.querySelector(".tiles").append(b);
    b.onclick = () => {
      if (edit) {
        editBtn.click();
        let file = document.createElement("input");
        file.type = "file";
        file.accept = "audio/*";
        file.onchange = async () => {
          try {
            let f = file.files[0],
              buf = await c.decodeAudioData(await f.arrayBuffer());
            if (buf.duration > 30)
              return notify("Choose a clip under 30 seconds");
            custom[i] = buf;
            b.lastChild.textContent = f.name.replace(/\.[^.]+$/, "");
          } catch {
            notify("Could not load sample");
          }
        };
        file.click();
        return;
      }
      active.get(i)?.stop();
      let src = c.createBufferSource();
      src.buffer = custom[i] || generate(c, i);
      src.connect(vol);
      active.set(i, src);
      b.classList.add("hit");
      src.onended = () => {
        if (active.get(i) === src) {
          b.classList.remove("hit");
          active.delete(i);
        }
      };
      src.start();
    };
  });
  m.stopPads = bank.querySelector(".sam-end button").onclick = () => {
    for (let s of active.values()) s.stop();
  };
}
