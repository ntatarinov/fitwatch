// Голос тренера для Табаты: заранее записанные фразы (нейросетевой голос). Файлы лежат в voice/<набор>/<ключ>.<ext>,
// список наборов и фраз — в voice/manifest.json (появляется после озвучки). Нет набора или фразы — страница говорит
// тот же текст синтезом речи телефона (fallback), так что голос не пропадает никогда.
// Фразы проигрываются по очереди через Web Audio; новая важная фраза может прервать очередь (interrupt).
(function (root) {
  "use strict";
  let manifest = null, loading = null, ctx = null, out = null, queue = [], current = null, token = 0;
  const buffers = {}; // "набор/ключ" -> AudioBuffer
  const AC = () => root.AudioContext || root.webkitAudioContext;

  // Список наборов голоса. Ответ кэшируется: страница может спросить сколько угодно раз.
  function load() {
    if (!loading) {
      loading = (root.fetch ? root.fetch("voice/manifest.json", { cache: "no-cache" }) : Promise.reject(new Error("нет fetch")))
        .then(r => (r && r.ok ? r.json() : null))
        .then(m => { manifest = m && m.sets && typeof m.sets === "object" ? m : null; return manifest; }, () => { manifest = null; return null; });
    }
    return loading;
  }
  const sets = () => (manifest ? Object.keys(manifest.sets).map(id => Object.assign({ id }, manifest.sets[id])) : []);
  const has = id => !!(manifest && manifest.sets[id]);
  const hasKey = (id, key) => has(id) && (manifest.sets[id].keys || []).includes(key);

  // Звук включается только после нажатия человека: контекст создаётся при первом проигрывании (кнопка «Старт» или «Проверить»).
  function ensure() {
    if (!ctx) {
      const A = AC(); if (!A) return null;
      try { ctx = new A(); } catch (e) { return null; }
      out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
    }
    if (ctx.state === "suspended" && ctx.resume) ctx.resume();
    return ctx;
  }
  function clip(id, key) {
    const k = id + "/" + key;
    if (buffers[k]) return Promise.resolve(buffers[k]);
    if (!hasKey(id, key) || !ensure() || !root.fetch) return Promise.resolve(null);
    const set = manifest.sets[id], ext = set.ext || "mp3", dir = typeof set.dir === "string" && /^voice\/[a-z0-9_.-]+\/$/.test(set.dir) ? set.dir : "voice/" + id + "/";
    return root.fetch(dir + key + "." + ext)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(b => (b ? new Promise(ok => { try { ctx.decodeAudioData(b, ok, () => ok(null)); } catch (e) { ok(null); } }) : null))
      .then(buf => { if (buf) buffers[k] = buf; return buf; }, () => null);
  }
  // Заранее подгрузить фразы программы, чтобы на старте не было задержки.
  const preload = (id, keys) => Promise.all((keys || []).map(key => clip(id, key)));

  function next() {
    const item = queue.shift();
    if (!item) { current = null; return; }
    const my = ++token;
    current = item;
    clip(item.id, item.key).then(buf => {
      if (my !== token) return;
      if (!buf || !ensure()) {
        if (item.o.fallback) { try { item.o.fallback(item.key); } catch (e) { /* без голоса */ } }
        current = null; next(); return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(out); item.src = src;
      if (item.o.onStart) { try { item.o.onStart(); } catch (e) { /* приглушение музыки необязательно */ } }
      src.onended = () => {
        if (my !== token) return;
        if (item.o.onEnd) { try { item.o.onEnd(); } catch (e) { /* без музыки */ } }
        current = null; next();
      };
      src.start();
    });
  }
  // keys по порядку; interrupt — оборвать то, что ещё звучит, и начать с этих фраз.
  function play(id, keys, opts) {
    const o = opts || {};
    if (o.interrupt) stop();
    (keys || []).forEach(key => queue.push({ id, key, o }));
    if (!current) next();
  }
  function stop() {
    token++; queue = [];
    if (current) {
      const c = current; current = null;
      if (c.src) { try { c.src.onended = null; c.src.stop(); } catch (e) { /* уже закончилась */ } }
      if (c.o && c.o.onEnd) { try { c.o.onEnd(); } catch (e) { /* без музыки */ } }
    }
  }

  root.Voice = { load, sets, has, hasKey, preload, play, stop, get busy() { return !!current; } };
})(typeof window !== "undefined" ? window : globalThis);
