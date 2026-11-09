// Голос тренера Табаты: два записанных набора, в каждом все фразы, файлы на месте и лёгкие.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "voice/manifest.json"), "utf8"));
const T = require("../tabata.js");

test("два набора: «Женский» и «Мужской», оба созданы нейросетью и так подписаны", () => {
  assert.deepEqual(Object.keys(M.sets), ["female", "male"]);
  assert.equal(M.sets.female.label, "Женский"); assert.equal(M.sets.male.label, "Мужской");
  Object.values(M.sets).forEach(s => assert.match(s.desc, /нейросетью/));
});

test("в каждом наборе все фразы Табаты, файлы mp3 на месте, без пустых и тяжёлых", () => {
  const keys = Object.keys(T.PHRASES);
  Object.entries(M.sets).forEach(([id, s]) => {
    assert.match(s.dir, /^voice\/[a-z0-9_.-]+\/$/, id);
    assert.equal(s.ext, "mp3");
    assert.deepEqual(s.keys.slice().sort(), keys.slice().sort(), id + ": список фраз совпадает с tabata.js");
    let total = 0;
    keys.forEach(k => {
      const size = fs.statSync(path.join(ROOT, s.dir, k + ".mp3")).size;
      assert.ok(size > 2000 && size < 80000, `${id}/${k}: ${size} байт`);
      total += size;
    });
    assert.ok(total < 2.5e6, `${id}: ${total} байт на все фразы`);
  });
});

test("плеер голоса берёт файлы только из своей папки voice/", async () => {
  let asked = [];
  globalThis.fetch = async url => {
    asked.push(String(url));
    if (String(url).endsWith("voice/manifest.json")) return { ok: true, json: async () => ({ sets: { evil: { dir: "https://example.com/", ext: "mp3", keys: ["go"] } } }) };
    return { ok: false };
  };
  delete require.cache[require.resolve("../voice.js")];
  require("../voice.js");
  const V = globalThis.Voice;
  await V.load();
  assert.ok(V.has("evil") && V.hasKey("evil", "go"));
  globalThis.AudioContext = function () { this.state = "running"; this.createGain = () => ({ gain: {}, connect() {} }); this.destination = {}; this.decodeAudioData = (b, ok) => ok(null); };
  let fell = null;
  V.play("evil", ["go"], { fallback: k => { fell = k; } });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(!asked.some(u => u.startsWith("https://example.com")), "чужой адрес не запрашивается: " + asked.join(", "));
  assert.ok(asked.includes("voice/evil/go.mp3"), "вместо чужой папки — своя: " + asked.join(", "));
  assert.equal(fell, "go", "файла нет — фраза звучит голосом телефона");
  delete globalThis.AudioContext;
});
