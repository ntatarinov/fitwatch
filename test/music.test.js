// Музыка Табаты: у каждой программы свой трек, все файлы на месте, лицензия CC0, плеер берёт только свои файлы.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "music/manifest.json"), "utf8"));
const T = require("../tabata.js");

// Свежий экземпляр плеера с подставленным списком треков.
function fresh(manifest) {
  globalThis.fetch = async url => (String(url).endsWith("music/manifest.json") ? { ok: true, json: async () => manifest } : { ok: false });
  delete require.cache[require.resolve("../music.js")];
  require("../music.js");
  return globalThis.Music;
}

test("у каждой программы Табаты свой трек, у «Просто таймер» — трек по умолчанию", () => {
  const ids = T.PROGRAMS.map(p => p.id);
  assert.deepEqual(Object.keys(M.programs).sort(), ids.slice().sort());
  assert.equal(new Set(Object.values(M.programs)).size, ids.length, "треки у программ разные");
  assert.ok(M.tracks[M.default] && !Object.values(M.programs).includes(M.default), "у таймера свой трек");
});

test("файлы треков на месте, лёгкие, CC0, с автором и страницей лицензии", () => {
  Object.entries(M.tracks).forEach(([id, t]) => {
    assert.match(t.file, /^music\/v1\/[a-z]+\.mp3$/, id);
    const size = fs.statSync(path.join(ROOT, t.file)).size;
    assert.ok(size > 1e6 && size < 4e6, `${id}: ${size} байт`);
    assert.equal(t.license, "CC0 1.0", id);
    assert.ok(t.title && t.artist && t.style, id);
    assert.match(t.url, /^https:\/\/(freemusicarchive\.org|opengameart\.org)\//, id);
  });
  const doc = fs.readFileSync(path.join(ROOT, "docs/audio-licenses.md"), "utf8");
  Object.values(M.tracks).forEach(t => assert.ok(doc.includes(t.file) && doc.includes(t.url), "в docs/audio-licenses.md есть " + t.file));
});

test("плеер: трек программы, по умолчанию для таймера и неизвестной программы, подпись для настроек", async () => {
  const Music = fresh(M);
  assert.equal(Music.trackFor("legs"), null, "пока список не загружен — без музыки");
  await Music.load();
  assert.equal(Music.trackFor("legs").id, "metal");
  assert.equal(Music.trackFor("").id, "dnb");
  assert.equal(Music.trackFor("нет такой").id, "dnb");
  assert.deepEqual(Music.credit("core"), { id: "trance", title: "Ascend", artist: "Tricks & Traps", style: "Транс", license: "CC0 1.0" });
});

test("плеер берёт файлы только из своей папки music/", async () => {
  const bad = { default: "a", programs: { full: "b" }, tracks: { a: { title: "A", file: "https://example.com/a.mp3" }, b: { title: "B", file: "music/../secret.mp3" } } };
  const Music = fresh(bad);
  await Music.load();
  assert.equal(Music.trackFor("full"), null);
  assert.equal(Music.trackFor(""), null);
  const none = fresh(null); await none.load();
  assert.equal(none.trackFor("full"), null, "нет списка — нет музыки, без ошибок");
  assert.equal(none.start("prep", "full"), false, "без звука в Node старт честно говорит «не получилось»");
});
