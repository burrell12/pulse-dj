import { build } from "esbuild";
import fs from "node:fs";
await build({
  entryPoints: ["src/main.js", "src/worker.js"],
  bundle: true,
  outdir: "dist",
  minify: true,
  target: "es2020",
  legalComments: "external",
});
for (let name of [
  "index.html",
  "style.css",
  "pro.css",
  "smart.css",
  "manifest.webmanifest",
  "sw.js",
  "icon.svg",
])
  fs.copyFileSync("src/" + name, "dist/" + name);
for (let f of ["space-grotesk", "inter"])
  fs.copyFileSync(
    "node_modules/@fontsource-variable/" +
      f +
      "/files/" +
      f +
      "-latin-wght-normal.woff2",
    "dist/" + f + ".woff2",
  );
let notes = "";
for (const dep of Object.keys(
  JSON.parse(fs.readFileSync("package-lock.json")).packages,
)) {
  if (!dep || dep.includes("@esbuild") || dep.endsWith("prettier")) continue;
  const path = dep + "/";
  if (!fs.existsSync(path)) continue;
  for (let file of fs
    .readdirSync(path)
    .filter((x) => /^license(\.md|\.txt)?$/i.test(x)))
    notes += "\n" + dep + "\n" + fs.readFileSync(path + file, "utf8");
}
fs.writeFileSync("dist/licenses.txt", notes);
