// Музыка для Табаты: настоящие треки для тренировки. Список, авторы и лицензии — в music/manifest.json,
// у каждой программы свой трек по настроению (programs), «Просто таймер» берёт трек по умолчанию.
// Работа — трек в полную силу; отдых — тише и приглушённо (фильтр срезает верх, как будто музыка за стеной); подготовка — вполсилы.
// Когда говорит голос тренера, музыка приглушается (duck), чтобы подсказки было хорошо слышно.
// Трек скачивается целиком один раз (тогда сервис-воркер сохраняет его и дальше он играет без сети).
(function (root) {
  "use strict";
  const LEVEL = { prep: 0.6, work: 1, rest: 0.45 }, CUT = { prep: 4000, work: 18000, rest: 1000 };
  const MASTER = 0.42, DUCK = 0.32;
  let manifest = null, loading = null, ctx = null, el = null, chain = null, playing = false, phase = "prep", track = null, fadeTimer = null;
  const urls = {}, pending = {}; // id трека -> адрес скачанного файла (blob:) / обещание скачивания
  const AC = () => root.AudioContext || root.webkitAudioContext;
  const supported = () => !!(AC() && root.Audio);

  function load() {
    if (!loading) {
      loading = (root.fetch ? root.fetch("music/manifest.json", { cache: "no-cache" }) : Promise.reject(new Error("нет fetch")))
        .then(r => (r && r.ok ? r.json() : null))
        .then(m => { manifest = m && m.tracks && typeof m.tracks === "object" ? m : null; return manifest; }, () => { manifest = null; return null; });
    }
    return loading;
  }
  const safeFile = f => (typeof f === "string" && /^music\/[a-z0-9_.\/-]+\.(mp3|m4a|aac|ogg)$/.test(f) && !f.includes("..") ? f : null);
  // Трек программы: свой, иначе трек по умолчанию. Нет списка — null (тогда без музыки).
  function trackFor(prog) {
    if (!manifest) return null;
    const id = (manifest.programs && manifest.programs[prog]) || manifest.default;
    const t = id && manifest.tracks[id];
    return t && safeFile(t.file) ? Object.assign({ id }, t) : null;
  }
  function fetchTrack(t) {
    if (urls[t.id]) return Promise.resolve(urls[t.id]);
    if (!pending[t.id]) {
      pending[t.id] = root.fetch(t.file).then(r => (r.ok ? r.blob() : null))
        .then(b => (b && root.URL && root.URL.createObjectURL ? (urls[t.id] = root.URL.createObjectURL(b)) : null), () => null)
        .then(u => { delete pending[t.id]; return u; });
    }
    return pending[t.id];
  }
  // Заранее скачать трек программы, чтобы на «Старт» музыка пошла сразу.
  const preload = prog => load().then(() => { const t = trackFor(prog); return t ? fetchTrack(t) : null; });

  // Звук включается только нажатием человека: контекст и проигрыватель создаются при первом «Старт».
  function ensure() {
    if (!ctx) {
      const A = AC(); if (!A || !root.Audio) return null;
      try { ctx = new A(); } catch (e) { return null; }
    }
    if (ctx.state === "suspended" && ctx.resume) ctx.resume();
    if (!el) {
      try {
        el = new root.Audio(); el.loop = true; el.preload = "auto";
        const src = ctx.createMediaElementSource(el), cut = ctx.createBiquadFilter(), ph = ctx.createGain(), dk = ctx.createGain(), mst = ctx.createGain();
        cut.type = "lowpass"; cut.frequency.value = CUT.prep; cut.Q.value = 0.7; ph.gain.value = LEVEL.prep; dk.gain.value = 1; mst.gain.value = MASTER;
        src.connect(cut); cut.connect(ph); ph.connect(dk); dk.connect(mst); mst.connect(ctx.destination);
        chain = { cut, ph, dk, mst };
      } catch (e) { el = null; return null; }
    }
    return ctx;
  }
  const ramp = (param, v, time) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, time); };
  function apply(p, time) {
    if (!chain) return;
    ramp(chain.ph.gain, LEVEL[p] == null ? 1 : LEVEL[p], time || 0.25);
    ramp(chain.cut.frequency, CUT[p] || CUT.work, time || 0.25);
  }
  function play() { try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* без музыки */ } }

  // p — часть таймера (prep/work/rest), prog — id программы.
  function start(p, prog) {
    if (!ensure()) return false;
    clearTimeout(fadeTimer);
    phase = p || "prep"; playing = true;
    track = trackFor(prog);
    if (!track) { playing = false; return false; }
    // Трек уже скачан — играет из памяти; ещё нет — сразу с сервера (нажатие «Старт» разрешает звук только сейчас), а файл докачается для следующего раза.
    el.src = urls[track.id] || track.file;
    if (!urls[track.id]) fetchTrack(track);
    try { el.currentTime = Math.max(0, Number(track.start) || 0); } catch (e) { /* с начала */ }
    ramp(chain.mst.gain, MASTER, 0.05); apply(phase, 0.05); play();
    return true;
  }
  function setPhase(p) { if (!playing || p === phase) return; phase = p; apply(p, p === "work" ? 0.12 : 0.35); }
  function pause() { if (!playing || !el) return; try { el.pause(); } catch (e) { /* уже стоит */ } }
  function resume() { if (!playing || !ensure()) return; play(); }
  // Конец таймера: музыка плавно уходит за пару секунд.
  function finish() {
    if (!playing || !ensure()) return;
    playing = false;
    ramp(chain.mst.gain, 0.0001, 0.8);
    clearTimeout(fadeTimer); fadeTimer = setTimeout(() => { if (!playing && el) { try { el.pause(); } catch (e) { /* уже стоит */ } } }, 3500);
  }
  function stop() { playing = false; clearTimeout(fadeTimer); if (el) { try { el.pause(); } catch (e) { /* уже стоит */ } } }
  function duck(on) { if (ctx && chain) ramp(chain.dk.gain, on ? DUCK : 1, 0.08); }
  // Что играет у программы: для подписи в настройках (название, автор, стиль).
  const credit = prog => { const t = trackFor(prog); return t ? { id: t.id, title: String(t.title || ""), artist: String(t.artist || ""), style: String(t.style || ""), license: String(t.license || "") } : null; };

  root.Music = { supported, load, preload, trackFor, credit, start, setPhase, pause, resume, finish, stop, duck,
    get playing() { return playing; }, get phase() { return phase; },
    // Для проверки: какой трек и звучит ли он сейчас.
    get state() { return { playing, phase, track: track ? track.id : null, paused: !el || el.paused, time: el ? Math.round(el.currentTime * 10) / 10 : 0 }; } };
})(typeof window !== "undefined" ? window : globalThis);
