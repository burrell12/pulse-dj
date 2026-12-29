// Procedural sleeve for tracks without embedded artwork. Stack interlocking
// elliptical contours with an angular change of hue and a soft rim light.
export function sleeve(seed) {
  const palette = [
    ["#170c37", "#6929fa", "#f7b5ff", "#775eff"],
    ["#281020", "#fa395e", "#ffde99", "#e84484"],
    ["#081932", "#154ed6", "#91fff6", "#586dff"],
    ["#240e2b", "#c32dda", "#fffaa7", "#f37b62"],
    ["#072637", "#188c9a", "#b3ffa1", "#5a68f3"],
    ["#271636", "#813ad4", "#ffa7ad", "#ff665f"],
  ];
  const [base, a, b, c] = palette[seed % palette.length];
  const id = "art" + seed;
  let lines = "";
  for (let k = 0; k < 112; k++) {
    let t = k / 111,
      theta = t * Math.PI * 2;
    let x = 200 + 81 * Math.cos(theta),
      y = 200 + 69 * Math.sin(theta * 2 + seed * 0.72);
    let rad = 78 + Math.cos(theta * 2) * 25;
    lines +=
      '<ellipse cx="' +
      x.toFixed(1) +
      '" cy="' +
      y.toFixed(1) +
      '" rx="' +
      rad.toFixed(1) +
      '" ry="116" transform="rotate(' +
      (t * 230 + seed * 31).toFixed(2) +
      " " +
      x.toFixed(1) +
      " " +
      y.toFixed(1) +
      ')"/>';
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><radialGradient id="bg" cx="25%" cy="0%" r="115%"><stop stop-color="' +
    a +
    '"/><stop offset=".68" stop-color="' +
    base +
    '"/><stop offset="1" stop-color="#090616"/></radialGradient><linearGradient id="' +
    id +
    '" x2=".9" y2=".6"><stop stop-color="' +
    c +
    '"/><stop offset=".31" stop-color="' +
    b +
    '"/><stop offset=".53" stop-color="' +
    a +
    '"/><stop offset=".78" stop-color="' +
    b +
    '"/><stop offset="1" stop-color="' +
    c +
    '"/></linearGradient></defs><rect width="400" height="400" fill="url(#bg)"/><g stroke="url(#' +
    id +
    ')" stroke-width="1.45" fill="' +
    base +
    '" fill-opacity=".06" transform="rotate(-27 200 200)">' +
    lines +
    "</g></svg>";
  return URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
}
