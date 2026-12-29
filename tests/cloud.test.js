import test from "node:test";
import assert from "node:assert/strict";
import { publicLink, example, endpoint, player } from "../src/soundcloud.js";
test("share URLs remove tracking parameters and preserve the short code", () => {
  let url = "https://on.soundcloud.com/y0FZ5ynnXfWLnYPTFy";
  assert.equal(
    new URL(endpoint(url + "?si=example")).searchParams.get("url"),
    url,
  );
  assert.equal(
    publicLink(example.replace("https://", "https://m.") + "?utm_source=foo"),
    example,
  );
});
test("reject other hosts, private links and script URLs", () => {
  for (let x of [
    example + "?secret_token=x",
    "https://soundcloud.com.fake/a/b",
    "javascript:bad",
    "https://user@soundcloud.com/a/b",
    example + "/s-a",
  ])
    assert.throws(() => publicLink(x));
});
test("official track and playlist widgets keep autoplay off", () => {
  for (let kind of ["tracks", "playlists"]) {
    let id = "https://api.soundcloud.com/" + kind + "/2440094259";
    let p = player({
      html:
        '<iframe src="https://w.soundcloud.com/player/?visual=true&amp;url=' +
        encodeURIComponent(id) +
        '"></iframe>',
    });
    assert.equal(p.id, id);
    assert.equal(p.playlist, kind === "playlists");
    assert.equal(new URL(p.src).searchParams.get("auto_play"), "false");
  }
});
test("refuse unrelated iframe providers and SoundCloud profiles", () => {
  for (let src of [
    "https://other.example/?url=https://api.soundcloud.com/tracks/123",
    "https://w.soundcloud.com/player/?url=https://api.soundcloud.com/users/1",
  ])
    assert.throws(() =>
      player({ html: '<iframe src="' + src + '"></iframe>' }),
    );
});
