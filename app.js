(function () {
  "use strict";
  const Store = window.Store, KEY = Store.KEY;
  const app = document.getElementById("app");
  const badge = document.getElementById("badge");
  const PROGRAMS = window.PROGRAMS;
  const Engine = window.Engine;
  const Tree = window.Tree;
  window.Catalog.resolve(PROGRAMS);
  // Программы из упражнений каталога получают их технику и видео (без копий в data.js).
  PROGRAMS.forEach(p => (p.catalog || []).forEach(id => {
    const e = window.Catalog.byId(id);
    if (e && !p.exercises.some(x => x.id === id)) p.exercises.push({ id, title: e.title, video: e.video, summary: e.summary, steps: e.steps, mistakes: e.mistakes, dose: e.dose });
  }));

  // ---------- состояние профиля (localStorage) ----------
  // seen — открытые достижения, о которых уже сказали; lvl — последний показанный уровень (null/0 — ещё не отмечено)
  // me — анкета (цель, уровень, дни, ограничения, параметры); plan — подобранный план {builtAt, params, days, warnings};
  // done/watched — просмотр видео; log — отметки «Тренировка сделана» [{date,p,d,points,t}];
  // checkins — ежедневный отзыв [{date,energy,mood,barrier,liked,disliked,idea}];
  // food — дневник питания [{date,name,kcal, p,f,c,grams,nid}] (БЖУ может не быть)
  // Только у вошедшего: kept — записи, которых сервер не принял (в счёт не идут, но и не пропадают); push — есть что перенести на сервер; meDirty — анкета ждёт отправки.
  const fresh = () => ({ name: "Гость", done: {}, watched: {}, log: [], checkins: [], food: [], kcalGoal: window.KCAL_DEFAULT, me: null, plan: null, seen: null, lvl: 0, sleep: [], water: [], sessions: [], draft: null, kept: [], push: false, meDirty: false, fit: [], cardio: [], ready: [], deload: null });
  // Сохранённое состояние проверяется по типам: поле не того вида (после старой версии или ручной правки) заменяется пустым,
  // иначе одна ошибка ломала бы главную и профиль, где лежит кнопка сброса.
  function normalize(raw) {
    const s = fresh(), o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
    ["log", "checkins", "food", "sleep", "water", "kept", "fit", "cardio", "ready"].forEach(key => { if (Array.isArray(o[key])) s[key] = o[key].filter(isObj); });
    s.push = o.push === true; s.meDirty = o.meDirty === true;
    ["done", "watched"].forEach(key => { if (isObj(o[key])) s[key] = o[key]; });
    if (typeof o.name === "string" && o.name.trim()) s.name = o.name.slice(0, 30);
    if (Number.isFinite(o.kcalGoal) && o.kcalGoal >= 800 && o.kcalGoal <= 6000) s.kcalGoal = o.kcalGoal;
    if (isObj(o.me)) s.me = Object.assign({ limits: [] }, o.me, { limits: Array.isArray(o.me.limits) ? o.me.limits : [] });
    if (isObj(o.plan) && Array.isArray(o.plan.days)) s.plan = o.plan;
    if (Array.isArray(o.seen)) s.seen = o.seen;
    if (Number.isFinite(o.lvl)) s.lvl = o.lvl;
    if (Array.isArray(o.sessions)) s.sessions = o.sessions.map(cleanSession).filter(Boolean);
    s.draft = cleanDraft(o.draft);
    if (typeof o.deload === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.deload)) s.deload = o.deload;
    return s;
  }
  // Тренировка с подходами из хранилища или с сервера: проверка типов и границ, лишнее отбрасывается.
  function cleanSession(x) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.date || "")) return null;
    const items = (Array.isArray(x.items) ? x.items : []).map(it => ({
      ex: String((it && it.ex) || "").slice(0, 24), name: String((it && it.name) || "").slice(0, 60),
      sets: (Array.isArray(it && it.sets) ? it.sets : []).map(v => ({ reps: Math.min(1000, Math.round(Number(v && v.reps)) || 0), kg: Math.min(1000, Math.max(0, Math.round((Number(v && v.kg) || 0) * 10) / 10)) })).filter(v => v.reps > 0),
    })).filter(it => it.ex && it.name && it.sets.length).slice(0, 20);
    if (!items.length) return null;
    return { id: x.id, date: x.date, startedAt: typeof x.startedAt === "string" ? x.startedAt : null, durationSec: Math.max(0, Math.min(86400, Math.round(Number(x.durationSec)) || 0)),
      title: String(x.title || "Тренировка").slice(0, 80), program: typeof x.program === "string" ? x.program : null, dayId: typeof x.dayId === "string" ? x.dayId : null, items, pending: x.pending === true,
      rpe: Number.isInteger(x.rpe) && x.rpe >= 1 && x.rpe <= 10 ? x.rpe : null };
  }
  // Начатая, но не завершённая тренировка. Значения полей — строки, как их вводит человек.
  function cleanDraft(x) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !Number.isFinite(x.startedAt) || !Array.isArray(x.items)) return null;
    return { id: x.id, startedAt: x.startedAt, pausedAt: Number.isFinite(x.pausedAt) ? x.pausedAt : null, pausedMs: Number.isFinite(x.pausedMs) && x.pausedMs > 0 ? Math.min(x.pausedMs, 7 * 864e5) : 0, title: String(x.title || "Тренировка").slice(0, 80),
      src: x.src && typeof x.src.p === "string" && typeof x.src.d === "string" ? { p: x.src.p.slice(0, 24), d: x.src.d.slice(0, 24) } : null,
      note: typeof x.note === "string" ? x.note.slice(0, 500) : "", warm: x.warm === true, step: Number.isInteger(x.step) ? Math.max(-1, Math.min(20, x.step)) : null,
      items: x.items.filter(it => it && typeof it === "object" && it.ex && it.name).slice(0, 20).map(it => ({ ex: String(it.ex).slice(0, 24), name: String(it.name).slice(0, 60),
        sets: (Array.isArray(it.sets) ? it.sets : []).slice(0, 30).map(v => ({ reps: String((v && v.reps) || "").slice(0, 6), kg: String((v && v.kg) || "").slice(0, 7), hint: v && v.hint ? String(v.hint).slice(0, 16) : "", done: !!(v && v.done) })) })) };
  }
  // Хранилище без доступа (закрытый режим браузера) не ломает приложение: человек просто работает без сохранения.
  const stored = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  function load(key) {
    const raw = stored(key);
    if (raw === null) return Object.assign(fresh(), { seen: [], lvl: 1 }); // новый человек: все достижения впереди и о них скажем
    try { return normalize(JSON.parse(raw)); }
    catch (e) { return fresh(); }
  }
  // Чьи данные на экране. Пока сервер молчит, вошедшему сразу открываются его записи, а не гостевые.
  let storeKey = stored(Store.WHO) ? Store.userKey(stored(Store.WHO)) : KEY;
  const inAccount = () => storeKey !== KEY;
  let state = load(storeKey);
  function persist() { try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {} }
  function save() { persist(); renderBadge(); if (!checkTimer) checkTimer = setTimeout(checkProgress, 0); }
  const k = (p, e) => p + "/" + e;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const exOf = (p, id) => p.exercises.find(e => e.id === id);
  const dayPoints = d => (d.points != null ? d.points : window.DAY_POINTS);
  const labelOf = (list, id) => (list.find(x => x.id === id) || { label: id }).label;

  function allExercises() { return PROGRAMS.flatMap(p => p.exercises.map(e => ({ p, e }))); }

  // ---------- даты, серия, баллы ----------
  const pad = n => String(n).padStart(2, "0");
  const dateStr = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => dateStr(new Date());
  const dayNum = s => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return dateStr(d); };

  function workoutDates() { return window.Stats.workoutDays(state.sessions, state.log); }

  // Серия: тренировки подряд с перерывом не больше STREAK_MAX_GAP дней; позже — серия сгорела.
  function streak() {
    const dates = workoutDates();
    if (!dates.length) return 0;
    if (dayNum(today()) - dayNum(dates[dates.length - 1]) > window.STREAK_MAX_GAP) return 0;
    let n = 1;
    for (let i = dates.length - 1; i > 0; i--) {
      if (dayNum(dates[i]) - dayNum(dates[i - 1]) <= window.STREAK_MAX_GAP) n++; else break;
    }
    return n;
  }
  function weekCount() {
    const now = dayNum(today());
    return workoutDates().filter(d => now - dayNum(d) < 7).length;
  }
  // Баллы только за тренировки. У вошедшего они с сервера, вместе с бонусами; что ещё не дошло, прибавляется. У гостя из журнала на устройстве.
  function totalPoints() {
    const a = window.Account.state, sum = list => list.reduce((s, l) => s + (Number(l.points) || 0), 0);
    return a.status === "user" && a.stats ? a.stats.points + sum(state.log.filter(l => l.pending)) : sum(state.log);
  }
  const trainedToday = () => state.log.some(l => l.date === today());
  const todayCheckin = () => state.checkins.find(c => c.date === today()) || null;
  function progressStats() {
    return { workouts: workoutDates().length, streak: streak(), points: totalPoints(), checkins: state.checkins.length,
      foodDays: new Set(state.food.map(f => f.date)).size, videos: Object.keys(state.done).filter(x => state.done[x]).length, hasPlan: !!state.plan };
  }
  // Проверка нового уровня и достижений после любого сохранения. У тех, у кого данные уже были, всё открытое отмечается тихо.
  let checkTimer = null;
  function checkProgress() {
    checkTimer = null;
    if (window.Account.state.status === "user" && pulledFor !== storeKey) return; // баллы уже с сервера, а журнала ещё нет: числа не сходятся, поздравлять рано
    const A = window.Achievements, X = window.FX, s = progressStats(), ids = A.unlockedIds(s), L = A.levelOf(s.points);
    if (state.seen == null) { state.seen = ids; state.lvl = L.index; persist(); return; }
    const fresh = ids.filter(id => !state.seen.includes(id)), up = L.index > (state.lvl || 1);
    if (!fresh.length && !up && L.index === state.lvl) return;
    state.seen = state.seen.concat(fresh); state.lvl = L.index; persist();
    if (up) { X.toast("Новый уровень: " + L.title + "!", "trophy"); X.play("level"); }
    fresh.forEach((id, i) => setTimeout(() => {
      const b = A.BADGES.find(x => x.id === id);
      X.toast("Достижение: " + b.title, b.icon);
      if (!up) X.play("badge");
    }, 700 * (i + (up ? 1 : 0))));
  }
  // Что пришло с сервера, человек уже заработал: о таком не поздравляем.
  function markSeen() {
    const A = window.Achievements, s = progressStats();
    state.seen = Array.from(new Set((state.seen || []).concat(A.unlockedIds(s))));
    state.lvl = A.levelOf(s.points).index;
  }
  // Имя в шапке и приветствии: после входа имя из аккаунта, иначе то, что задано на этом устройстве.
  function displayName() {
    const a = window.Account.state;
    return a.status === "user" && a.user && a.user.name ? a.user.name : state.name;
  }
  // Имя пользователя попадает в страницу только как текст.
  function renderBadge() {
    badge.innerHTML = '<span class="b-ic"></span><span class="b-tx"></span>';
    badge.firstChild.innerHTML = window.Icons.svg("star", 16);
    const a = window.Account.state;
    badge.lastChild.textContent = a.status === "user" ? totalPoints() + " · " + displayName() : String(totalPoints());
    badge.setAttribute("aria-label", "Баллы: " + totalPoints() + (a.status === "user" ? ", " + displayName() : "") + ". Открыть профиль");
  }

  function profileNow() {
    return Engine.computeProfile({
      checkins: state.checkins,
      workoutDayNums: workoutDates().map(dayNum),
      todayNum: dayNum(today()),
    });
  }
  function adviceNow() {
    const dates = workoutDates();
    return Engine.advice({
      profile: profileNow(),
      today: todayCheckin(),
      daysSinceWorkout: dates.length ? dayNum(today()) - dayNum(dates[dates.length - 1]) : null,
      trainedToday: trainedToday(),
      maxGap: window.STREAK_MAX_GAP,
      sleepHours: sleepToday() ? sleepToday().hours : null,
    });
  }
  // Первый ещё не пройденный день основных программ (или первый день).
  function nextDayHref() {
    if (state.plan && state.plan.days.length) {
      const n = state.log.filter(l => l.p === "plan" && l.date >= state.plan.builtAt).length;
      return "#/pd/" + state.plan.days[n % state.plan.days.length].id;
    }
    for (const p of PROGRAMS.filter(x => x.id !== "stretch" && !x.optional)) {
      for (const d of p.days) if (!state.log.some(l => l.p === p.id && l.d === d.id)) return `#/d/${p.id}/${d.id}`;
    }
    return "#/d/start/d1";
  }

  // ---------- действия (без работы со страницей — их можно проверять тестом) ----------
  // Сон: одна запись в день (часы и оценка); совет дня учитывает недосып.
  function saveSleep(hours, quality) {
    const rec = { date: today(), hours: Math.min(14, Math.max(0, Number(hours) || 0)), quality: Math.min(5, Math.max(1, Math.round(Number(quality)) || 3)) };
    const i = state.sleep.findIndex(r => r.date === rec.date);
    if (i >= 0) state.sleep[i] = rec; else state.sleep.push(rec);
    save();
  }
  const sleepToday = () => state.sleep.find(r => r.date === today()) || null;
  // Вода: одна запись на день, хранится на этом устройстве, как и дневник питания.
  const WATER_GOAL = 2000;
  const waterToday = () => { const r = state.water.find(x => x.date === today()); return r ? Math.max(0, Number(r.ml) || 0) : 0; };
  function addWater(ml) {
    const v = Math.max(0, Math.min(6000, waterToday() + ml)), r = state.water.find(x => x.date === today());
    if (r) r.ml = v; else state.water.push({ date: today(), ml: v });
    save();
  }
  function saveCheckin(v) {
    const rec = {
      date: today(),
      energy: clamp(v.energy), mood: clamp(v.mood),
      barrier: window.BARRIERS.some(b => b.id === v.barrier) ? v.barrier : "none",
      liked: String(v.liked || "").slice(0, 500), disliked: String(v.disliked || "").slice(0, 500), idea: String(v.idea || "").slice(0, 500),
    };
    const i = state.checkins.findIndex(c => c.date === rec.date);
    if (i >= 0) state.checkins[i] = rec; else state.checkins.push(rec);
    save();
  }
  const clamp = n => Math.min(5, Math.max(1, Math.round(Number(n)) || 3));

  function addFood(name, kcal) {
    const n = String(name).trim().slice(0, 60), c = Math.round(Number(kcal));
    if (!n || !(c > 0) || c > 5000) return false;
    state.food.push({ date: today(), name: n, kcal: c });
    save();
    return true;
  }
  const foodToday = () => state.food.map((f, i) => ({ f, i })).filter(x => x.f.date === today());

  function logWorkout(p, d, extra) {
    if (trainedToday()) return false;
    const entry = Object.assign({ date: today(), p: p.id, d: d.id, points: dayPoints(d), t: d.title }, extra || {});
    state.log.push(entry);
    queueWorkout(entry);
    return true;
  }
  // Тренировка вошедшего записывается на сервер: оттуда баллы и бонусы для рейтинга. Не дошла (нет сети): помечается и отправляется, когда сервер снова ответит.
  function queueWorkout(entry) {
    if (inAccount()) { entry.pending = true; run(() => sendWorkout(entry)); }
    save();
  }
  // Сервер не принял запись: в счёт она больше не идёт, чтобы на экране не было больше, чем на сервере, но остаётся на этом телефоне.
  function keepOff(x) {
    const c = Object.assign({}, x);
    delete c.pending;
    state.kept.push(c);
  }
  function refuseWorkout(entry) {
    state.log = state.log.filter(x => x !== entry);
    keepOff(entry);
    // Подходы этого дня туда же: день с записью считается тренировкой, а сервер его не считает.
    const same = state.sessions.filter(s => s.date === entry.date && s.pending);
    state.sessions = state.sessions.filter(s => !same.includes(s));
    same.forEach(keepOff);
  }
  async function sendWorkout(entry, quiet) {
    if (!state.log.includes(entry)) return false; // запись ждала очереди, а на устройстве уже другой человек
    const A = window.Account, r = await A.recordWorkout({ day: entry.date, program: entry.p, dayId: entry.d, title: entry.t });
    if (!state.log.includes(entry)) return false;
    if (r.ok) {
      delete entry.pending;
      if (r.data.total) entry.points = r.data.total;
      if (r.data.bonus) window.FX.toast("Бонус за серию: +" + r.data.bonus + " баллов", "flame");
      await A.refresh();
    } else if (r.status === 409) delete entry.pending; // день уже записан, например с другого телефона
    else if (r.status === 400) { refuseWorkout(entry); if (!quiet) { window.FX.toast(r.error, "alert"); repaint(); } }
    save();
    return r.ok;
  }
  // ---------- тренировки с подходами ----------
  const newId = () => (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));
  // Примерная нагрузка отметки без записи подходов: подходы дня программы или плана по мышцам упражнений (силовые и на кор), у быстрой отметки по 4 подхода на выбранную мышцу.
  const QUICK_SETS = 4;
  function markSets(l) {
    const known = window.Catalog.MUSCLES.map(m => m.id), out = {};
    if (l.p === "quick") { (Array.isArray(l.muscles) ? l.muscles : []).forEach(m => { if (known.includes(m)) out[m] = QUICK_SETS; }); return Object.keys(out).length ? out : null; }
    const prog = l.p === "plan" ? null : PROGRAMS.find(x => x.id === l.p);
    const day = l.p === "plan" ? state.plan && state.plan.days.find(x => x.id === l.d) : prog && prog.days.find(x => x.id === l.d);
    if (!day || !Array.isArray(day.items)) return null;
    day.items.forEach(it => {
      const e = window.Catalog.byId(it.ex); if (!e || !["strength", "core"].includes(e.kind)) return;
      const n = Math.max(1, Math.min(10, Math.round(Number(it.sets)) || 3));
      e.muscles.forEach(m => { out[m] = (out[m] || 0) + n; });
    });
    return Object.keys(out).length ? out : null;
  }
  // Быстрая отметка: «я тренировал вот эти мышцы» без записи подходов. За любой из последних 7 дней, если в этот день ещё нет тренировки.
  function quickMark(date, muscles) {
    const known = window.Catalog.MUSCLES.map(m => m.id), ms = Array.from(new Set(muscles)).filter(m => known.includes(m));
    const n = dayNum(date), t = dayNum(today());
    if (!ms.length || !Number.isFinite(n) || n > t || n < t - 6 || state.log.some(l => l.date === date)) return null;
    const title = "Тренировал: " + ms.map(m => window.Catalog.labelOf(window.Catalog.MUSCLES, m).toLowerCase()).join(", ");
    const entry = { date, p: "quick", d: "q", points: window.DAY_POINTS, t: title.slice(0, 80), muscles: ms };
    state.log.push(entry);
    queueWorkout(entry);
    return entry;
  }
  // Кардио на таймере (pages-cardio.js): минуты — в недельное время; если за день тренировки ещё нет, кардио становится тренировкой дня.
  function cardioDone(id, title, min) {
    const date = today(), m = Math.max(1, Math.min(300, Math.round(Number(min) || 0)));
    state.cardio.push({ date, id, min: m });
    let counted = false;
    if (!state.log.some(l => l.date === date)) {
      const entry = { date, p: "cardio", d: id, points: window.DAY_POINTS, t: ("Кардио: " + title + ", " + m + " мин").slice(0, 80) };
      state.log.push(entry);
      queueWorkout(entry);
      counted = true;
    } else save();
    return { counted, min: m };
  }
  // На сервере у быстрой отметки есть только название: на новом устройстве мышцы для статистики берутся из него.
  const quickMuscles = t => String(t || "").split(": ").pop().split(", ").map(x => (window.Catalog.MUSCLES.find(m => m.label.toLowerCase() === x) || {}).id).filter(Boolean);
  const muscleOfEx = id => { const e = window.Catalog.byId(id); return e ? e.muscles : []; };
  const num = v => Number(String(v).replace(",", "."));
  // Время тренировки без пауз, секунды. Пауза хранится в черновике: момент начала паузы и сумма прошлых пауз.
  const elapsedSec = d => { const now = Date.now(); return Math.max(0, (now - d.startedAt - (d.pausedMs || 0) - (d.pausedAt ? now - d.pausedAt : 0)) / 1000); };
  function togglePause(d) {
    if (d.pausedAt) { d.pausedMs = (d.pausedMs || 0) + Math.max(0, Date.now() - d.pausedAt); d.pausedAt = null; } else d.pausedAt = Date.now();
    save();
  }
  // Подсказки плана («5×60») становятся записанными подходами: только пустые поля, остальное не трогаем. Возвращает число заполненных подходов.
  function fillFromPlan(d) {
    let n = 0;
    d.items.forEach(it => it.sets.forEach(s => {
      const h = String(s.hint || "").split("×"), reps = parseInt(h[0], 10);
      if (String(s.reps).trim() !== "" || !(reps > 0)) return;
      s.reps = String(reps); if (String(s.kg).trim() === "" && num(h[1]) > 0) s.kg = String(h[1]); s.done = true; n++;
    }));
    if (n) save();
    return n;
  }
  // Принудительное завершение без записи подходов. День программы или плана отмечается как сделанный (как кнопка «Отметить»), своя тренировка просто закрывается,
  // задание тренера остаётся открытым: сдать его без подходов нельзя. Возвращает true, если день отмечен.
  function closeWithoutSets(d) {
    const src = d.src, planDay = src && src.p === "plan" && state.plan && state.plan.days.find(x => x.id === src.d);
    const prog = src && src.p !== "plan" && src.p !== "trainer" && PROGRAMS.find(x => x.id === src.p), pd = prog && prog.days.find(x => x.id === src.d);
    state.draft = null;
    const marked = planDay || pd ? logWorkout({ id: src.p }, planDay || pd) : false;
    save();
    return marked;
  }
  // Завершение: черновик → тренировка. Отметка готовой программы за сегодня привязывается к ней (sid), чтобы тренировка не считалась дважды.
  function finishSession(draft, minutes, rpe) {
    const items = draft.items.map(it => ({ ex: it.ex, name: it.name, sets: it.sets.map(s => ({ reps: Math.min(1000, Math.round(num(s.reps)) || 0), kg: Math.min(1000, Math.max(0, Math.round((num(s.kg) || 0) * 10) / 10)) })).filter(s => s.reps > 0) })).filter(it => it.sets.length);
    if (!items.length) return null;
    const src = draft.src, sess = { id: draft.id, date: today(), startedAt: new Date(draft.startedAt).toISOString(), durationSec: Math.max(60, Math.min(86400, Math.round(minutes * 60))),
      title: (draft.title || "Тренировка").trim().slice(0, 80) || "Тренировка", program: src ? src.p : null, dayId: src ? src.d : null, items, pending: false, rpe: Number.isInteger(rpe) && rpe >= 1 && rpe <= 10 ? rpe : null };
    sess.extra = trainedToday(); // день уже засчитан: запись дополняет его, баллов за неё нет
    state.sessions.push(sess);
    state.draft = null;
    const mark = src && state.log.find(l => l.date === sess.date && l.p === src.p && l.d === src.d && !l.sid);
    if (mark) mark.sid = sess.id;
    else if (!sess.extra) {
      // Запись подходов засчитывается как тренировка дня: баллы и серия, как при отметке программы.
      const planDay = src && src.p === "plan" && state.plan && state.plan.days.find(x => x.id === src.d);
      const prog = src && src.p !== "plan" && PROGRAMS.find(x => x.id === src.p), pd = prog && prog.days.find(x => x.id === src.d);
      logWorkout(src ? { id: src.p } : { id: "free" }, src ? (planDay || pd || { id: src.d, title: sess.title }) : { id: "log", title: sess.title }, { sid: sess.id });
    }
    if (inAccount()) { sess.pending = true; run(() => sendSession(sess)); }
    save();
    return sess;
  }
  async function sendSession(sess, quiet) {
    if (!state.sessions.includes(sess)) return false;
    const r = await window.Account.postSession({ id: sess.id, day: sess.date, startedAt: sess.startedAt, durationSec: sess.durationSec, title: sess.title, program: sess.program, dayId: sess.dayId, rpe: sess.rpe,
      items: sess.items.map(it => ({ ex: it.ex, name: it.name, sets: it.sets })) });
    if (!state.sessions.includes(sess)) return false;
    if (r.ok) delete sess.pending;
    else if ([400, 409, 429].includes(r.status)) { // повтор ничего не изменит
      state.sessions = state.sessions.filter(x => x !== sess);
      state.log.forEach(l => { if (l.sid === sess.id) delete l.sid; });
      keepOff(sess);
      if (!quiet) { window.FX.toast(r.error, "alert"); repaint(); }
    }
    save();
    return r.ok;
  }
  // Удаление тренировки: запись, отметка дня и баллы уходят вместе, и сначала с сервера, иначе при следующем подтягивании день вернётся.
  // Нет связи: ничего не удаляем и возвращаем false, страница скажет об этом человеку.
  const serverGone = r => r.ok || r.status === 404;
  async function removeDay(date) {
    const here = l => l.date === date, sent = state.log.concat(state.sessions).some(x => here(x) && !x.pending);
    if (inAccount() && sent) {
      const done = await run(async () => { const r = await window.Account.deleteWorkout(date); if (r.ok) await window.Account.refresh(); return serverGone(r); });
      if (!done) return false;
    }
    state.log = state.log.filter(l => !here(l));
    state.sessions = state.sessions.filter(x => !here(x));
    save();
    return true;
  }
  // Вторая запись за день удаляется одна: день и баллы остаются за первой.
  async function removeSession(id) {
    const s = state.sessions.find(x => x.id === id);
    if (!s) return true;
    const rest = state.sessions.filter(x => x.date === s.date && x !== s);
    if (!rest.length) return removeDay(s.date);
    if (inAccount() && !s.pending && !serverGone(await run(() => window.Account.deleteSession(id)))) return false;
    state.sessions = state.sessions.filter(x => x !== s);
    state.log.forEach(l => { if (l.sid === id) l.sid = rest[0].id; });
    save();
    return true;
  }

  // ---------- обмен с сервером ----------
  // По одному: перенос, отправка и подтягивание не должны перебивать друг друга, иначе ответ со старым списком снёс бы только что отправленное.
  let queue = Promise.resolve(), waiting = false, pulledFor = null;
  function run(job) { const p = queue.then(job); queue = p.catch(() => {}); return p; }
  function flushPending() {
    if (waiting) return queue;
    waiting = true;
    return run(() => { waiting = false; return exchange(); });
  }
  async function exchange() {
    if (window.Account.state.status !== "user" || !inAccount()) return;
    if (state.push && !(await pushAll())) return;
    if (state.meDirty) await pushMe();
    for (const e of state.log.filter(x => x.pending)) await sendWorkout(e);
    for (const s of state.sessions.filter(x => x.pending)) await sendSession(s);
    if (pulledFor !== storeKey) await pull();
  }
  // Страницы с показателями и списками: после ответа сервера рисуются заново на месте. Формы и идущая тренировка сюда не входят.
  const LIVE = ["", "stats", "profile", "programs", "trainers", "account", "plan", "p", "d", "pd", "me", "session", "quick"];
  function repaint() {
    const a = location.hash.split("/")[1] || "", el = document.activeElement;
    if (LIVE.includes(a) && !document.querySelector(".celebrate") && !(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) route(true);
  }
  // План по анкете. builtAt: с этого дня считаются сделанные дни плана.
  function planFor(me, builtAt) {
    const b = window.Planner.build(me, window.Catalog.EXERCISES);
    return { builtAt, params: b.params, days: b.days, warnings: b.warnings };
  }
  // Анкета с сервера: на новом устройстве заполнять её заново незачем. Отправка ещё не дошла, значит, новее та, что здесь.
  function pullMe() {
    const me = Store.meFromProfile(window.Account.state.profile);
    if (!me || state.meDirty) return;
    if (Store.sameMe(me, state.me) && state.plan) return;
    const first = state.log.filter(l => l.p === "plan").map(l => l.date).sort()[0];
    state.me = me;
    state.plan = planFor(me, first || today());
  }
  // Журнал, записи с подходами и анкета с сервера. Страница могла нарисоваться раньше ответа: тогда она обновляется, прокрутка остаётся.
  async function pull() {
    const A = window.Account, key = storeKey, [w, s] = await Promise.all([A.workouts(), A.sessions()]);
    if (key !== storeKey) return;
    const before = JSON.stringify([state.log, state.sessions, state.me]), rows = r => (r.ok && r.data && Array.isArray(r.data.items) ? r.data.items : null);
    if (rows(s)) state.sessions = Store.mergeSessions(state.sessions, rows(s).map(cleanSession).filter(Boolean), A.SESSIONS_LIMIT);
    if (rows(w)) {
      state.log = Store.mergeLog(state.log, rows(w), state.sessions, A.WORKOUTS_LIMIT);
      state.log.forEach(l => { if (l.p === "quick" && !l.muscles) l.muscles = quickMuscles(l.t); });
    }
    pullMe();
    if (rows(w) && rows(s)) pulledFor = key;
    markSeen();
    persist();
    renderBadge();
    if (JSON.stringify([state.log, state.sessions, state.me]) !== before) repaint();
  }
  // Всё, чего нет на сервере: после регистрации, переноса и первого открытия новой версии. История уходит одним запросом (сервер берёт её один раз
  // на аккаунт и только за 14 дней), свежие дни обычной записью. Подходы дня, которого на сервере нет, не отправляются: день с записью считается тренировкой.
  async function pushAll() {
    const A = window.Account, key = storeKey, [w, s] = await Promise.all([A.workouts(), A.sessions()]), gone = () => key !== storeKey; // вышел, пока шли ответы
    if (!w.ok || !s.ok || gone()) return null;
    const dayOf = list => new Set((list || []).map(x => x.day));
    let days = dayOf(w.data.items), missing = state.log.filter(l => !days.has(l.date)), added = 0;
    if (missing.length) {
      const r = await A.syncWorkouts(A.workoutsFromLog(missing, today()));
      if (!r.ok && r.status !== 400) return null;
      if (r.ok && r.data.added) {
        const again = await A.workouts();
        if (!again.ok || gone()) return null;
        added = r.data.added; days = dayOf(again.data.items); missing = missing.filter(l => !days.has(l.date));
      }
    }
    const now = dayNum(today());
    for (const l of missing) {
      if (now - dayNum(l.date) > (l.p === "quick" ? 6 : 1)) { refuseWorkout(l); continue; }
      l.pending = true;
      if (await sendWorkout(l, true)) { added++; days.add(l.date); }
      if (gone()) return null;
    }
    const ids = new Set((s.data.items || []).map(x => x.id));
    for (const x of state.sessions.filter(v => !ids.has(v.id))) {
      if (days.has(x.date) || state.log.some(l => l.date === x.date)) { x.pending = true; await sendSession(x, true); }
      else { state.sessions = state.sessions.filter(v => v !== x); keepOff(x); }
      if (gone()) return null;
    }
    state.push = false;
    persist();
    return { added };
  }
  // Анкета на сервер, вес и рост из неё новым замером, если он отличается от последнего. Пустые поля стираются и на сервере.
  async function pushMe() {
    const A = window.Account, m = state.me;
    if (m) {
      const r = await A.saveProfile(Object.assign({ sex: null, age: null, height: null, weight: null }, A.profileFromLocal(m)));
      if (!r.ok && r.status !== 400) return; // нет связи: отправим позже; неверные данные повтор не исправит
      for (const [kind, v] of [["weight", m.weight], ["height", m.height]]) {
        if (v == null) continue;
        const h = await A.measurements(kind), items = (h.ok && h.data.items) || [];
        if (h.ok && (!items.length || items[items.length - 1].value !== Number(v))) await A.addMeasurement(kind, v, today());
      }
    }
    state.meDirty = false;
    persist();
    await A.refresh();
  }
  // Анкета с формы: новый план, у вошедшего запись на сервер.
  function setMe(me) {
    state.me = me;
    state.plan = planFor(me, today());
    state.meDirty = inAccount();
    save();
    flushPending();
  }
  // Пол, возраст, рост и вес из карточки «Мои данные». Есть анкета: меняются только эти поля, план не трогаем.
  // Нет анкеты: она создаётся из этих полей, цели и числа тренировок, остальное по умолчанию, и подбирается план.
  // Цель по калориям следует за расчётом, пока её не меняли вручную.
  function setBody(b) {
    const next = Object.assign({ goal: "health", level: 1, days: 3, minutes: 30, place: "home", limits: [] }, state.me || {}, b);
    if (!state.me) setMe(next);
    else { state.me = next; state.meDirty = inAccount(); save(); flushPending(); }
    const tg = window.Nutrition.targets(next);
    if (tg && state.kcalGoal === window.KCAL_DEFAULT) { state.kcalGoal = tg.kcal; save(); }
  }
  // Что гость записал на этом устройстве: строка для вопроса о переносе.
  const guestSummary = () => (inAccount() ? Store.summary(load(KEY)) : "");
  // Перенос гостя в вошедший аккаунт. Гостевой ключ освобождается сразу: следующий человек на этом устройстве начинает с чистого листа.
  function moveGuest() {
    return run(async () => {
      if (!inAccount() || !guestSummary()) return { added: 0 };
      const g = load(KEY);
      if (g.me && !state.me) state.meDirty = true;
      Store.mergeGuest(state, g);
      state.push = true;
      persist();
      try { localStorage.removeItem(KEY); } catch (e) {}
      const out = await pushAll();
      pulledFor = null;
      await exchange();
      return out || { added: 0 };
    });
  }
  function setWho(id) { try { if (id) localStorage.setItem(Store.WHO, id); else localStorage.removeItem(Store.WHO); } catch (e) {} }
  function switchStore(key, id) {
    persist(); // данные прежнего человека остаются в его ключе
    storeKey = key;
    setWho(id);
    state = load(key);
    pulledFor = null;
  }
  // Кто на устройстве: при каждом изменении входа. Возвращает true, если на экране теперь данные другого человека.
  let lastStatus = "unknown";
  function openStore() {
    const a = window.Account.state, was = lastStatus;
    lastStatus = a.status;
    if (a.status === "anon") { if (!inAccount()) return false; switchStore(KEY, null); return true; }
    if (a.status !== "user" || !a.user || !a.user.id) return false;
    const key = Store.userKey(a.user.id), adopt = key !== storeKey && was !== "anon" && !inAccount() && stored(key) === null;
    if (adopt) {
      // Обновление версии: человек уже вошёл, а данные лежат общим ключом. Они его, спрашивать не о чем.
      storeKey = key;
      setWho(a.user.id);
      state.push = !!Store.summary(state);
      state.meDirty = !!state.me;
      persist();
      try { localStorage.removeItem(KEY); } catch (e) {}
    }
    const moved = key !== storeKey;
    if (moved) switchStore(key, a.user.id);
    if (a.user.name) state.name = String(a.user.name).slice(0, 30);
    return moved;
  }
  // Аккаунт удалён: его записи с этого устройства тоже.
  function forgetAccount(id) { try { localStorage.removeItem(Store.userKey(id)); } catch (e) {} }

  // Демо-данные: две недели жизни «спринтера», чтобы сразу показать профиль заказчику.
  function loadDemo() {
    const energy = [5, 4, 2, 2, 1, 2, 4, 5, 4, 2, 1, 3, 4];
    const barrier = ["none", "none", "tired", "time", "mood", "tired", "none", "none", "time", "tired", "boring", "none", "none"];
    const notes = {
      0: ["Видео про приседания — понятно", "", ""],
      4: ["", "Тяжело вставать утром, пропустил три дня", "Напоминание, которое не ругает"],
      8: ["Серия мотивирует", "Хочется короче", "Тренировка на 10 минут"],
    };
    const s = fresh();
    s.name = "Демо";
    for (let i = 0; i < 13; i++) {
      const n = notes[i] || ["", "", ""];
      s.checkins.push({ date: daysAgo(13 - i), energy: energy[i], mood: Math.max(1, Math.min(5, energy[i] + (i % 2 ? -1 : 0))), barrier: barrier[i], liked: n[0], disliked: n[1], idea: n[2] });
    }
    [[13, "start", "d1"], [12, "start", "d2"], [8, "start", "d3"], [7, "stretch", "d1"], [3, "start", "d1"], [2, "errors", "d1"]].forEach(([off, p, d]) => {
      const prog = PROGRAMS.find(x => x.id === p), day = prog.days.find(x => x.id === d);
      s.log.push({ date: daysAgo(off), p, d, points: dayPoints(day) });
    });
    s.done = { "start/squat": true, "start/pushup": true };
    s.food = [
      { date: today(), name: "Овсянка на воде (порция)", kcal: 150 },
      { date: today(), name: "Банан", kcal: 100 },
      { date: today(), name: "Куриная грудка (150 г)", kcal: 165 },
    ];
    state = s;
    state.seen = window.Achievements.unlockedIds(progressStats());
    state.lvl = window.Achievements.levelOf(totalPoints()).index;
    save();
  }

  // ---------- отчёт для выгрузки ----------
  function buildReport() {
    const pr = profileNow(), lines = [];
    lines.push(`# Отчёт FitWatch — ${state.name}, ${today()}`);
    lines.push("", "_Отправь этот файл тренеру или команде: разобрать свободные тексты, найти повторяющиеся жалобы и предложить, что изменить в приложении._", "");
    lines.push(`Баллы: ${totalPoints()} · Серия: ${streak()} · Тренировок за 7 дней: ${weekCount()} · Тренировок всего: ${workoutDates().length}`, "");
    lines.push("## Профиль (по правилам движка, приблизительно)");
    if (pr.ready) {
      lines.push(`Тип: ${pr.title}. ${pr.summary}`,
        `Средняя энергия ${pr.avgEnergy.toFixed(1)}/5, настроение ${pr.avgMood.toFixed(1)}/5, разброс энергии ${pr.stdEnergy.toFixed(1)}, самая долгая пауза ${pr.maxGap} дн.`,
        `Главное препятствие: ${pr.barrier ? pr.barrier.label + " (" + pr.barrier.count + " " + window.Stats.plural(pr.barrier.count, "раз", "раза", "раз") + ")" : "не выявлено"}.`,
        "Что поможет: " + pr.helps.join("; ") + ".");
    } else {
      lines.push(`Недостаточно данных: нужно ещё ${pr.need} отзыв(а).`);
    }
    if (state.me) {
      const m = state.me;
      lines.push("", "## Анкета", `Цель: ${labelOf(window.Planner.GOALS, m.goal)} · уровень ${labelOf(window.Catalog.LEVELS, m.level)} · ${m.days} дн. в неделю по ${m.minutes} мин · ${labelOf(window.Planner.PLACES, m.place)}` + (m.limits.length ? ` · ограничения: ${m.limits.map(l => labelOf(window.Catalog.LIMITS, l)).join(", ")}` : ""));
    }
    if (state.sleep.length) lines.push("", "## Сон (последние записи)", ...state.sleep.slice(-7).map(r => `- ${r.date} · ${r.hours} ч · оценка ${r.quality}/5`));
    lines.push("", "## Отзывы по дням");
    state.checkins.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(c => {
      lines.push(`- ${c.date} · энергия ${c.energy}, настроение ${c.mood}, мешает: ${labelOf(window.BARRIERS, c.barrier)}` +
        (c.liked ? ` · понравилось: ${c.liked}` : "") + (c.disliked ? ` · не понравилось: ${c.disliked}` : "") + (c.idea ? ` · идея: ${c.idea}` : ""));
    });
    if (!state.checkins.length) lines.push("- отзывов нет");
    lines.push("", "## Тренировки");
    state.log.forEach(l => lines.push(`- ${l.date} · ${l.p === "plan" ? "Мой план: " + (l.t || l.d) : l.p + "/" + l.d} · +${l.points}`));
    if (!state.log.length) lines.push("- тренировок нет");
    lines.push("", "## Питание сегодня");
    const ft = foodToday(), fs = window.Nutrition.sum(ft.map(x => x.f));
    ft.forEach(({ f }) => lines.push(`- ${f.name} · ${f.kcal} ккал` + (f.p != null ? ` · Б ${f.p} Ж ${f.f} У ${f.c}` : "")));
    lines.push(`Итого: ${fs.kcal} из ${state.kcalGoal} ккал · Б ${fs.p} Ж ${fs.f} У ${fs.c}`);
    return lines.join("\n");
  }

  // ---------- общие куски страниц ----------
  function statsHtml() {
    return `<div class="stats">
      <div class="card stat"><div class="big">${streak()}</div><div class="muted">тренировок в серии</div></div>
      <div class="card stat"><div class="big">${weekCount()}</div><div class="muted">за 7 дней</div></div>
    </div>`;
  }

  function adviceHtml() {
    const a = adviceNow();
    const act = {
      checkin: ["#/checkin", "Заполнить отзыв"],
      light: ["#/d/stretch/d1", "Растяжка на 10 минут"],
      return: ["#/d/stretch/d1", "Минимум: 10 минут"],
      start: ["#/d/start/d1", "К первому дню"],
      go: [nextDayHref(), "К тренировке"],
    }[a.kind];
    return `<div class="hero ${a.kind}"><h2>${esc(a.title)}</h2><p>${esc(a.text)}</p>${act ? `<a class="btn" href="${act[0]}">${act[1]}</a>` : ""}</div>`;
  }

  // Открытое достижение не закрывается, даже если серия потом прервалась.
  const badgeList = () => window.Achievements.evaluate(progressStats()).map(b => Object.assign(b, { got: b.got || (state.seen || []).includes(b.id) }));
  function badgesHtml() {
    const list = badgeList(), got = list.filter(b => b.got).length;
    return `<div class="card"><div class="row"><b>Достижения</b><span class="muted">${got} из ${list.length}</span></div><div class="badges" style="margin-top:10px">${list.map(b => `<div class="bd ${b.got ? "got" : "lock"}"><span class="em">${ic(b.icon, 28)}</span><b>${esc(b.title)}</b><small>${b.got ? "Открыто" : esc(b.hint)}</small></div>`).join("")}</div></div>`;
  }
  // Шкала уровня заполняется после появления на экране, чтобы было видно движение.
  function animateBars() {
    const go = () => document.querySelectorAll(".xp > i[data-w]").forEach(el => { el.style.width = el.dataset.w + "%"; });
    (window.requestAnimationFrame || (f => setTimeout(f, 30)))(() => (window.requestAnimationFrame || (f => setTimeout(f, 30)))(go));
  }
  function meCardHtml() {
    if (!state.me) return `<div class="card"><b>Моя цель и параметры</b><p class="muted">Пока не заполнено.</p><a class="btn" href="#/me">Заполнить анкету</a></div>`;
    const m = state.me, C = window.Catalog;
    return `<div class="card"><b>Моя цель и параметры</b><p>${esc(labelOf(window.Planner.GOALS, m.goal))} · ${esc(labelOf(C.LEVELS, m.level))} · ${m.days} дн. по ${m.minutes} мин · ${esc(labelOf(window.Planner.PLACES, m.place))}</p>
      <p class="muted">${m.limits.length ? "Ограничения: " + esc(m.limits.map(l => labelOf(C.LIMITS, l)).join(", ")) : "Ограничений не указано"}</p><a class="btn" href="#/me">Изменить</a></div>`;
  }
  function profileCardHtml() {
    const pr = profileNow();
    if (!pr.ready) {
      return `<div class="card"><b>Профиль</b><p class="muted">Ещё ${pr.need} ${pr.need === 1 ? "отзыв" : "отзыва"} — и я покажу, что тебя мотивирует и где ты сбиваешься. Сейчас отзывов: ${pr.n}.</p><a class="btn" href="#/checkin">Заполнить отзыв</a></div>`;
    }
    return `<div class="card"><div class="muted">Твой профиль</div><div class="big small">${esc(pr.title)}</div><p>${esc(pr.summary)}</p>
      <p class="muted">Энергия ${pr.avgEnergy.toFixed(1)}/5 · настроение ${pr.avgMood.toFixed(1)}/5 · главное препятствие: ${pr.barrier ? esc(pr.barrier.label) : "не выявлено"}</p>
      <b>Что поможет</b><ul>${pr.helps.map(h => `<li>${esc(h)}</li>`).join("")}</ul>
      <p class="muted">Это приблизительная оценка по твоим отзывам за последние 2 недели, а не психологический диагноз.</p></div>`;
  }

  // ---------- страницы ----------
  // Название отмеченной тренировки в списках.
  function logTitle(l) {
    if (l.p === "plan") return "Мой план · " + (l.t || l.d);
    const p = PROGRAMS.find(x => x.id === l.p), d = p && p.days.find(x => x.id === l.d);
    return p ? p.title + " · " + (d ? d.title : l.d) : l.t || l.p + "/" + l.d;
  }
  const doneDays = p => p.days.filter(d => state.log.some(l => l.p === p.id && l.d === d.id)).length;

  const ic = (n, s) => window.Icons.svg(n, s);
  // Строка-ссылка со значком: одинаковый вид для списков на разных страницах.
  const linkRow = (href, icon, title, sub, pill) => `<a class="card row-link" href="${href}"><span class="oi">${ic(icon, 22)}</span><div class="rl-tx"><b>${title}</b><div class="muted">${sub}</div></div>${pill ? `<span class="pill">${pill}</span>` : `<span class="chev" aria-hidden="true">›</span>`}</a>`;

  // ---------- показатели на главной ----------
  // Только то, что есть в приложении. Шагов и дистанции нет: телефон и часы не подключены, поэтому честное пустое состояние, а не выдуманные числа.
  const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  function weekMinutes() {
    return Array.from({ length: 7 }, (_, i) => {
      const d = daysAgo(6 - i), [y, m, dd] = d.split("-").map(Number);
      const sec = state.sessions.filter(x => x.date === d).reduce((a, x) => a + x.durationSec, 0) + (state.cardio || []).filter(x => x.date === d).reduce((a, x) => a + (Number(x.min) || 0) * 60, 0);
      return { label: WEEKDAYS[new Date(y, m - 1, dd).getDay()], min: Math.round(sec / 60) };
    });
  }
  // Карточка «Ваш баланс за день»: шаги, дистанция, сон и активность списком, калории кольцом (макет Fit Watch, ТЗ 09.11).
  // Шагов и дистанции в приложении нет: телефон и часы не подключены, поэтому честное «Нет данных», а не выдуманные числа.
  const fmtSleepHours = h => { const t = Math.round(Number(h) * 60), hh = Math.floor(t / 60), mm = t % 60; return hh + " ч" + (mm ? " " + mm + " мин" : ""); };
  function balanceHtml() {
    const N = window.Nutrition, U = window.Units;
    const eaten = N.sum(foodToday().map(x => x.f)).kcal, goal = state.kcalGoal, sl = sleepToday();
    const min = Math.round(state.sessions.filter(x => x.date === today()).reduce((a, x) => a + x.durationSec, 0) / 60);
    const pct = goal ? Math.min(100, Math.round(eaten / goal * 100)) : 0, off = Math.round(264 - 264 * pct / 100);
    const row = (cls, icon, value, unit, href, label) => {
      const tag = href ? "a" : "div", empty = value === null;
      return `<${tag} class="bal-row ${cls}"${href ? ` href="${href}"` : ""}><span class="bal-ic">${ic(icon, 24)}</span><span class="bal-v ${empty ? "empty" : ""}">${empty ? "Нет данных" : value}${unit ? ` <small>${unit}</small>` : ""}</span><span class="visually-hidden">${label}</span></${tag}>`;
    };
    return `<section class="fw-card balance" aria-label="Ваш баланс за день"><h2>Ваш баланс за день</h2><div class="bal-wrap">
      <div class="bal-list">${row("m-steps", "steps", null, "", "", "Шаги")}${row("m-dist", "route", null, "", "", "Дистанция, " + U.distUnit())}${row("m-sleep", "moon", sl ? fmtSleepHours(sl.hours) : null, "", "#/sleep", "Сон")}${row("m-act", "bolt", min + " мин", "", "#/stats", "Активность за сегодня")}</div>
      <a class="bal-ring m-kcal" href="#/food" role="img" aria-label="Калории: съедено ${eaten} из ${goal} ккал"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="balg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC21A"/><stop offset=".55" stop-color="#FF8A00"/><stop offset="1" stop-color="#FF4D1A"/></linearGradient></defs>
        <circle class="trk" cx="50" cy="50" r="42" fill="none" stroke-width="9"/><circle class="val ${eaten > goal ? "over" : ""}" cx="50" cy="50" r="42" fill="none" stroke-width="9" stroke-linecap="round" stroke-dasharray="264" style="stroke-dashoffset:${off}"/></svg>
        <div class="bal-num"><b>${eaten.toLocaleString("ru-RU")}</b><small>ккал</small></div></a></div></section>`;
  }
  // Тренировки на главной: два вида с полоской прогресса. Полоска: какая часть дней программ этого вида уже пройдена (по отметкам); у вида без программ она пустая.
  function kindProgress(kind) {
    const ps = PROGRAMS.filter(p => metaOf(p).kind === kind), all = ps.reduce((a, p) => a + p.days.length, 0), done = ps.reduce((a, p) => a + doneDays(p), 0);
    return { all, done, pct: all ? Math.round(done / all * 100) : 0 };
  }
  function workoutsSectionHtml() {
    const I = window.Icons;
    const tile = (id, cls, icon, title) => {
      const k = kindProgress(id), label = k.all ? title + ": пройдено " + k.done + " из " + k.all + " дней программ" : title + ": программ этого вида пока нет";
      return `<a class="wk-tile ${cls}" href="#/programs/${id}"><span class="wk-top"><span class="wk-ic">${ic(icon, 26)}</span><b>${title}</b><span class="wk-chev">${ic("right", 18)}</span></span><i class="wk-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${k.pct}" aria-label="${label}" title="${label}"><u style="width:${k.pct}%"></u></i></a>`;
    };
    return `<section class="fw-card wk-home"><div class="sec-head"><h2>${I.solid("dumbbell", 30)}Тренировки</h2><a href="#/programs">Смотреть${ic("right", 18)}</a></div>
      <div class="wk-tiles">${tile("strength", "strength", "dumbbell", "Силовые")}${tile("cardio", "cardio", "run", "Кардио")}</div></section>`;
  }
  // Статистика одной карточкой: калории за сегодня, время и тренировки за неделю. В Профиле.
  function trioHtml() {
    const kcal = window.Nutrition.sum(foodToday().map(x => x.f)).kcal;
    const min = weekMinutes().reduce((a, x) => a + x.min, 0);
    const cell = (cls, icon, v, l) => `<div class="tr-c ${cls}"><span class="tr-ic">${icon}</span><b>${v}</b><small>${l}</small></div>`;
    return `<a class="card trio-card" href="#/stats" aria-label="Статистика: ${kcal} ккал сегодня, ${min} ${window.Stats.plural(min, "минута", "минуты", "минут")} и ${weekCount()} ${window.Stats.plural(weekCount(), "тренировка", "тренировки", "тренировок")} за 7 дней"><div class="row sec-row"><b class="hd">${window.Icons.solid("bars", 30)}Статистика</b><span class="m-chev">${ic("right", 20)}</span></div>
      <div class="trio">${cell("c-fire", window.Icons.solid("flame", 28), kcal, "Калории")}${cell("c-time", ic("clock", 28), min + " мин", "Время")}${cell("c-gold", window.Icons.solid("trophy", 28), weekCount(), "Тренировок")}</div></a>`;
  }
  // День клиента для «Моего тренера»: всё считается из его записей, цель недели из плана (без плана три тренировки).
  function clientDay() {
    const goal = state.plan ? state.plan.days.length : 3, n = weekCount(), sum = window.Nutrition.sum(foodToday().map(x => x.f));
    const sleepWeek = Array.from({ length: 7 }, (_, i) => { const d = daysAgo(6 - i), [y, m, dd] = d.split("-").map(Number), r = state.sleep.find(x => x.date === d); return { label: WEEKDAYS[new Date(y, m - 1, dd).getDay()], hours: r ? r.hours : 0 }; });
    return { n, goal, pct: Math.min(100, Math.round(n / goal * 100)), sum, kcal: sum.kcal, kcalGoal: state.kcalGoal, minutes: weekMinutes().reduce((a, x) => a + x.min, 0), today: todayWork(), trained: trainedToday(), sleep: sleepToday(), sleepWeek, me: state.me };
  }
  // «Оставить отзыв»: по ТЗ блок вырезан, осталась одна маленькая ссылка в самом низу Главной.
  const feedbackHtml = () => `<div class="fb-row"><a class="fb-link" href="#/checkin">${ic("chat", 16)}Оставить отзыв</a></div>`;
  // «Табата» под блоком тренировок: таймер работы и отдыха.
  const tabataCardHtml = () => `<a class="fw-card tb-card" href="#/tabata"><span class="tb-ic">${ic("clock", 28)}</span><div class="tb-tx"><b>Табата</b><span>Таймер: работа, отдых, раунды</span></div><span class="tb-chev">${ic("right", 20)}</span></a>`;
  // Запись тренировки карточкой (макет Fit Watch). Идёт тренировка: карточка ведёт обратно в неё, с часами и паузой.
  function recordCardHtml() {
    const d = state.draft, S = window.Stats;
    const text = d ? (d.pausedAt ? "На паузе " : "Идёт уже ") + S.fmtClock(elapsedSec(d)) + ": " + esc(d.title) : "Запишите свою тренировку и сохраните прогресс";
    return `<a class="fw-card rec-card" href="${d ? workoutHref() : "#/log"}"><div class="rec-top"><span class="rec-ic" aria-hidden="true"><i></i></span><b>${d ? "Продолжить тренировку" : "Запись тренировки"}</b><span class="rec-all">${d ? "Открыть" : "Смотреть"}${ic("right", 18)}</span></div>
      <div class="rec-body"><p>${text}</p><span class="rec-chev">${ic("right", 20)}</span></div></a>`;
  }
  // Данные для чек-листа «Первые шаги»: считаются из прогресса и входа в аккаунт.
  function stepsCtx() {
    return { hasPlan: !!state.plan, workouts: workoutDates().length, foodEntries: state.food.length, loggedIn: window.Account.state.status === "user", nextHref: nextDayHref(), useFood: window.Guide.show("food"), canLogin: window.Account.state.status !== "offline" };
  }
  // Что делать сегодня: ближайший день плана или программы, коротко и по делу (сколько упражнений, сколько времени, какие мышцы).
  function todayWork() {
    const href = nextDayHref(), m = /^#\/(pd|d)\/([^/]+)(?:\/([^/]+))?$/.exec(href); if (!m) return null;
    const plan = m[1] === "pd", prog = !plan && PROGRAMS.find(x => x.id === m[2]);
    const day = plan ? state.plan && state.plan.days.find(x => x.id === m[2]) : prog && prog.days.find(x => x.id === m[3]);
    if (!day || !Array.isArray(day.items) || !day.items.length) return null;
    const secs = day.items.reduce((a, it) => a + (Number(it.sets) || 3) * (45 + (Number(it.rest) || 0)), 0);
    const ms = []; day.items.forEach(it => ((window.Catalog.byId(it.ex) || {}).muscles || []).forEach(x => { if (!ms.includes(x)) ms.push(x); }));
    return { href, title: day.title, img: prog ? metaOf(prog).img : "prog-start", count: day.items.length, minutes: Math.max(10, Math.round(secs / 60) + 5), muscles: ms.slice(0, 4).map(x => window.Catalog.labelOf(window.Catalog.MUSCLES, x).toLowerCase()),
      log: plan ? "#/log/plan/" + m[2] : "#/log/" + m[2] + "/" + m[3], go: plan ? "#/go/plan/" + m[2] : "#/go/" + m[2] + "/" + m[3] };
  }
  // ---------- ступень пути ----------
  // Ступень растёт от тренировок: 3+ тренировок или запись подходов — «Тренируюсь», 12+ тренировок и 4 записи — «Расту».
  // Выбранная человеком ступень — минимум: опытный может начать сразу с третьей.
  // Задания тренера на главной: карточка подгружается с сервера после показа страницы и только у вошедшего.
  async function fillAssignedSlot() {
    const slot = document.getElementById("asgslot"), id = navId;
    if (!slot || window.Account.state.status !== "user") return;
    const r = await window.Account.assignments();
    if (id !== navId || !slot.isConnected || !r.ok) return;
    const fresh = r.data.items.filter(x => x.status === "new");
    if (!fresh.length) { slot.innerHTML = ""; return; }
    const t = fresh[0];
    slot.innerHTML = `<div class="card today asg"><span class="muted tiny">Тренер ${esc(t.trainer || "")} назначил</span><b>${esc(t.title)}</b><div class="muted">${t.items.length} упражн.${fresh.length > 1 ? " · ещё заданий: " + (fresh.length - 1) : ""}</div>
      <div class="cl-act wrap"><a class="btn" href="#/go/assigned/${t.id}">Начать по шагам</a><a class="btn ghost-btn" href="#/assigned">Все задания</a></div></div>`;
  }
  const loginRowHtml = () => `<a class="card row-link login-card" href="#/account"><span class="oi">${ic("user", 22)}</span><div class="rl-tx"><b>Войти или зарегистрироваться</b><div class="muted">Сохраните прогресс, участвуйте в рейтинге</div></div><span class="pill">Войти</span></a>`;
  function home() {
    const ava = avatarGet(), who = displayName().trim().split(/\s+/)[0] || "Гость";
    const head = `<div class="greet fw-head"><h1>Fit Watch</h1><a class="fw-me" href="#/profile" aria-label="Профиль: ${esc(who)}"><span class="fw-ava">${ava ? `<img src="${ava}" alt="">` : window.Icons.solid("user", 30)}</span><small>${esc(who)}</small></a></div>`;
    const Gd = window.Guide, pro = Gd.isPro();
    const st = Gd.steps(stepsCtx()), acc = window.Account.state;
    // Кто уже тренировался на сервере, тому первые шаги не нужны, даже если на этом устройстве журнал ещё не пришёл.
    const steps = !pro && !Gd.stepsHidden() && !(acc.status === "user" && acc.stats && acc.stats.workouts > 0) ? PAGES.stepsCard(st, false) : "";
    const install = !Gd.installHidden() && window.Pwa ? window.Pwa.card({ dismissible: true }) : "";
    const anon = window.Account.state.status === "anon";
    const loginRow = anon ? loginRowHtml() : "";
    // Первый экран по макету Fit Watch: название, «Ваш баланс за день», «Тренировки», «Запись тренировки». Остальное (план, программы, питание, сон, рост и вес, рейтинг, уровень) открывается из меню и профиля.
    // При перерисовке на месте карточки с сервера остаются, пока не пришёл новый ответ: страница не прыгает.
    const slot = id => { const el = document.getElementById(id); return `<div id="${id}">${el ? el.innerHTML : ""}</div>`; };
    app.innerHTML = head + balanceHtml() + workoutsSectionHtml() + tabataCardHtml() + recordCardHtml() + slot("asgslot") + loginRow + steps + install + feedbackHtml();
    fillAssignedSlot();
    animateBars();
  }

  // Витрина тренировок («Смотреть все»): что делать сегодня, быстрые действия, программы с фото, каталог.
  // Картинка показывает тему: «Старт» дома без инвентаря, «Разбор техники» с тренером, «В поездке» в номере, бегуны на стадионе.
  const PROGRAM_META = { start: { img: "prog-start", kind: "strength" }, errors: { img: "prog-tech", kind: "strength" }, stretch: { img: "prog-stretch", kind: "stretch" }, travel: { img: "prog-travel", kind: "strength" }, runyoga: { img: "prog-run", kind: "stretch" }, balance50: { img: "tile-stretch", kind: "lfk" } };
  // Виды тренировок во вкладке «Тренировки». «Скорость», «ЛФК» и «Кроссфит» пока без программ и упражнений: страница честно об этом говорит, тренировки для заполнения не придумываются.
  // «Координация» в перечень не входит: в замечаниях это место заняло повторное «Кардио», нужно подтверждение владельца.
  const KINDS = [["", "Все"], ["strength", "Силовые"], ["cardio", "Кардио"], ["stretch", "Растяжка"], ["speed", "Скорость"], ["lfk", "ЛФК"], ["crossfit", "Кроссфит"]];
  const metaOf = p => PROGRAM_META[p.id] || { img: "prog-start", kind: "strength" };
  const ytThumb = v => `https://i.ytimg.com/vi/${encodeURIComponent(v)}/mqdefault.jpg`;
  const exThumb = e => (e.video ? `<img class="thumb" src="${ytThumb(e.video)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="thumb thumb-none">${ic("book", 22)}</span>`);
  function programs(kind) {
    const I = window.Icons, cur = KINDS.some(x => x[0] === kind) ? kind : "", d = state.draft;
    const t = todayWork(), done = trainedToday();
    const hero = t ? `<div class="hero-card"><img src="img/${t.img}.jpg" alt=""><div class="hc-tx"><small>${done ? "Сегодня уже сделано" : "Сегодня по плану"}</small><b>${esc(t.title)}</b><span>Около ${t.minutes} мин · ${t.count} упражн.</span><a class="btn" href="${done ? t.href : t.go}">${done ? "Открыть" : "Начать"}</a></div></div>` : "";
    const tool = (href, icon, title, sub) => `<a class="tool" href="${href}">${icon}<b>${title}</b><small>${sub}</small></a>`;
    const tools = `<div class="tools">${tool(state.plan ? "#/plan" : "#/me", I.svg("calendar", 26), "Мой план", state.plan ? state.plan.days.length + " дн. в неделю" : "Подобрать")}${tool(d ? workoutHref() : "#/log", I.solid("dumbbell", 26), d ? "Продолжить" : "Записать", d ? "Идёт тренировка" : "Подходы и вес")}${tool("#/stats", I.solid("bars", 26), "Статистика", weekCount() + " за 7 дней")}</div>`;
    const tabs = `<div class="pill-tabs kind-tabs" role="navigation" aria-label="Вид тренировок">${KINDS.map(x => `<a class="${cur === x[0] ? "on" : ""}" href="#/programs${x[0] ? "/" + x[0] : ""}"${cur === x[0] ? ' aria-current="page"' : ""}>${x[1]}</a>`).join("")}</div>`;
    const card = p => { const m = metaOf(p), n = doneDays(p), all = p.days.length; return `<a class="prog" href="#/p/${p.id}"><img src="img/${m.img}.jpg" alt="" loading="lazy"><div class="pg-tx"><b>${esc(p.title)}</b><p>${esc(p.description)}</p><div class="pg-meta"><span>${all} дн. · ${p.exercises.length} упражн.</span><span class="${n === all ? "ok" : ""}">${n}/${all}</span></div><div class="bar"><i style="width:${Math.round(n / all * 100)}%"></i></div></div><span class="feat-chev">${ic("right", 20)}</span></a>`; };
    const list = PROGRAMS.filter(p => !cur || metaOf(p).kind === cur), exList = window.Catalog.EXERCISES.filter(e => e.kind === cur);
    const feat = (href, icon, title, text, img) => `<a class="feat" href="${href}"><div class="feat-tx"><b class="hd">${icon}${title}</b><p>${text}</p></div><img src="img/${img}.jpg" alt=""><span class="feat-chev">${ic("right", 20)}</span></a>`;
    app.innerHTML = `<div class="greet"><div><h1>Тренировки</h1><p class="muted g-sub">Выбери программу и начни</p></div></div>
      ${PAGES.readyCard(FW)}${PAGES.loseCard(FW)}${hero}${tools}${linkRow("#/tabata", "clock", "Табата", "Таймер: работа, отдых, раунды", "Открыть")}${linkRow("#/fit", "activity", "Тест формы", "Сила, баланс и пульс раз в 4 недели", "Пройти")}${linkRow("#/cardio", "run", "Кардио для сердца", "Пульсовые зоны и ходьба на таймере", "Открыть")}${tabs}${list.length ? `<div class="progs">${list.map(card).join("")}</div>` : exList.length ? `${cur === "cardio" ? linkRow("#/cardio", "run", "Кардио для сердца", "Японская ходьба, зона 2, интервалы 4×4", "Открыть") + '<p class="muted kind-note">Упражнения для кардио дома:</p>' : '<p class="muted kind-note">Отдельной программы этого вида пока нет. Упражнения из каталога:</p>'}<div class="progs">${exList.map(e => `<a class="card lib-row" href="#/x/${e.id}">${exThumb(e)}<div class="rl-tx"><b>${esc(e.title)}</b><div class="muted">${esc(e.summary)}</div></div></a>`).join("")}</div>` : `<div class="card kind-empty"><b>Пока нет тренировок</b><p class="muted">В этом виде ещё нет программ и упражнений. Они появятся позже, а пока выбери другой вид или открой каталог ниже.</p></div>`}
      <div class="sec-head"><h2>${I.solid("dumbbell", 28)}Каталог</h2></div>
      ${feat("#/library", I.solid("dumbbell", 28), "Упражнения", "Все " + window.Catalog.EXERCISES.length + " " + window.Stats.plural(window.Catalog.EXERCISES.length, "упражнение", "упражнения", "упражнений") + ": мышцы, техника, видео", "mat")}
      ${feat("#/machines", I.solid("trophy", 28), "Тренажёры", window.Machines.MACHINES.length + " тренажёров: настройка и техника", "machine")}
      ${window.Guide.show("trainers") ? `<a class="feat tier-card" href="#/premium"><div class="feat-tx"><b class="hd">${I.solid("crown", 28)}Расширенные программы</b><p>На 4–8 недель по подписке</p></div><div class="prem"><img src="img/crown.jpg" alt=""><span>Premium</span></div><span class="feat-chev">${ic("right", 20)}</span></a>` : ""}`;
    // Лента видов прокручивается вбок: выбранный вид ставим в середину, чтобы он был виден.
    const kt = app.querySelector(".kind-tabs"), kon = kt && kt.querySelector("a.on");
    if (kt && kon) kt.scrollLeft = kon.offsetLeft - (kt.clientWidth - kon.offsetWidth) / 2;
  }

  // --- тренер: чат по правилам, без ИИ ---
  // Состояние пользователя для дерева: имя, тип профиля, энергия сегодня, число тренировок.
  function trainerCtx() {
    const pr = profileNow(), ck = todayCheckin();
    return { name: state.name, type: pr.ready ? pr.type : null, energy: ck ? ck.energy : null, workouts: workoutDates().length };
  }
  let trainerPath = []; // путь по дереву живёт, пока открыта страница
  function trainer() {
    const ctx = trainerCtx(), tree = window.TRAINER_TREE;
    if (!Tree.view(tree, trainerPath, ctx)) trainerPath = []; // защита от битого пути
    const v = Tree.view(tree, trainerPath, ctx);
    const msgs = Tree.transcript(tree, trainerPath, ctx);
    let tail = "";
    if (v.leaf) {
      const pr = profileNow(), note = pr.ready ? window.TYPE_NOTE[pr.type] : "";
      const href = v.action.href === "@next" ? nextDayHref() : v.action.href;
      tail = `<div class="card result"><b>${esc(v.title)}</b><p>${esc(v.text)}</p>
        <ul>${v.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>${note ? `<p class="muted">${esc(note)}</p>` : ""}
        <a class="btn" href="${href}">${esc(v.action.label)}</a></div>`;
    } else {
      msgs.push({ me: false, text: v.ask });
      tail = `<div class="chips">${v.options.map(o => `<button class="ghost" data-o="${esc(o.id)}">${esc(o.label)}</button>`).join("")}</div>`;
    }
    app.innerHTML = `<h1>Тренер <span class="tag">по правилам, без ИИ</span></h1>
      <div class="chat">${msgs.map(m => `<div class="msg ${m.me ? "me" : ""}">${esc(m.text)}</div>`).join("")}</div>${tail}
      <div class="row" style="margin-top:12px">
        ${trainerPath.length ? `<button class="ghost" id="tback">Назад</button>` : "<span></span>"}
        ${trainerPath.length ? `<button class="ghost" id="trestart">Начать заново</button>` : ""}
      </div>`;
    app.querySelectorAll("[data-o]").forEach(b => b.onclick = () => {
      const np = Tree.choose(tree, trainerPath, b.dataset.o, ctx);
      if (np) { trainerPath = np; trainer(); window.scrollTo(0, document.body.scrollHeight); }
    });
    const bk = document.getElementById("tback"), rs = document.getElementById("trestart");
    if (bk) bk.onclick = () => { trainerPath = Tree.back(trainerPath); trainer(); };
    if (rs) rs.onclick = () => { trainerPath = []; trainer(); };
  }

  function program(pid) {
    const p = PROGRAMS.find(x => x.id === pid);
    if (!p) return notFound();
    const days = p.days.map(d => {
      const times = state.log.filter(l => l.p === p.id && l.d === d.id).length;
      return `<a class="card" href="#/d/${p.id}/${d.id}"><div class="row"><div><b>${esc(d.title)}</b>
        <div class="muted">${d.items.map(i => esc(exOf(p, i.ex).title)).join(" · ")}</div></div>
        <span class="pill ${times ? "done" : ""}">${times ? ic("check", 14) + " ×" + times : "+" + dayPoints(d)}</span></div></a>`;
    }).join("");
    const exs = p.exercises.map(e => {
      const done = state.done[k(p.id, e.id)];
      return `<a class="card lib-row" href="#/e/${p.id}/${e.id}">${exThumb(e)}<div class="rl-tx"><b>${esc(e.title)}</b><div class="muted">${esc(e.summary)}</div>
        <span class="pill ${done ? "done" : ""}">${done ? ic("check", 14) + " просмотрено" : e.video ? "видео" : "техника"}</span></div></a>`;
    }).join("");
    const m = metaOf(p), done = doneDays(p);
    app.innerHTML = `<a class="back" href="#/programs">← Все программы</a><div class="pg-hero"><img src="img/${m.img}.jpg" alt=""><div class="pg-hero-tx"><h1>${esc(p.title)}</h1><p>${esc(p.description)}</p><div class="pg-meta"><span>${p.days.length} дн. · ${p.exercises.length} упражн.</span><span>${done}/${p.days.length}</span></div><div class="bar"><i style="width:${Math.round(done / p.days.length * 100)}%"></i></div></div></div>
      <h2>План</h2>${days}<h2>Видео и разбор техники</h2>${exs}`;
  }

  function day(pid, did, justDone) {
    const p = PROGRAMS.find(x => x.id === pid);
    const d = p && p.days.find(x => x.id === did);
    if (!d) return notFound();
    const items = d.items.map((i, n) => {
      const e = exOf(p, i.ex);
      const watched = state.done[k(p.id, e.id)];
      return `<div class="card lib-row">${exThumb(e)}<div class="rl-tx"><b>${n + 1}. ${esc(e.title)}</b>
        <div>${i.sets} × ${esc(i.reps)}${i.rest ? " · отдых " + i.rest + " сек" : ""}</div>
        <a class="pill ${watched ? "done" : ""}" href="#/e/${p.id}/${e.id}">${watched ? ic("check", 14) + " видео" : ic("play", 14) + " видео"}</a></div></div>`;
    }).join("");
    app.innerHTML = `<a class="back" href="#/p/${p.id}">← ${esc(p.title)}</a><h1>${esc(d.title)}</h1>
      <p class="muted">Разомнись 3–5 минут, затем выполни план. Если не знаешь технику, сначала открой видео.</p>
      ${items}
      <div id="checkin"></div>
      <a class="btn ghost-btn wide-btn" href="#/log/${p.id}/${d.id}">Записать подходы и веса</a>`;
    renderCheckin(p, d, justDone);
  }

  function renderCheckin(p, d, justDone, rerender) {
    const box = document.getElementById("checkin");
    const pts = dayPoints(d);
    if (justDone) {
      box.innerHTML = `<div class="celebrate"><span class="em">${ic("trophy", 54)}</span><div class="pts">+<span id="cu">0</span></div><div><b>Тренировка засчитана!</b></div>
        <div class="muted">Серия: ${streak()} · всего ${totalPoints()} баллов. Следующая — завтра или через день: отдых тоже часть программы.</div></div>`;
      window.FX.countUp(document.getElementById("cu"), 0, pts, 900);
      return;
    }
    if (trainedToday()) {
      box.innerHTML = `<div class="status ok">${ic("check", 18)} Сегодняшняя тренировка уже засчитана. Следующая — завтра или через день: отдых тоже часть программы.</div>`;
      return;
    }
    box.innerHTML = `<button id="done" class="wide">Тренировка сделана (+${pts})</button>
      <p class="muted">Отмечай честно: за один календарный день засчитывается одна тренировка.</p>`;
    document.getElementById("done").onclick = () => { if (logWorkout(p, d)) { window.FX.celebrate(); (rerender || (() => day(p.id, d.id, true)))(); } };
  }

  let player = null, timer = null;
  function stopPlayer() {
    if (timer) clearInterval(timer);
    timer = null;
    if (player && player.destroy) { try { player.destroy(); } catch (e) {} }
    player = null;
  }

  function exercise(pid, eid) {
    const p = PROGRAMS.find(x => x.id === pid);
    const e = p && exOf(p, eid);
    if (!e) return notFound();
    renderExercise({ e, key: k(pid, eid), backHref: `#/p/${p.id}`, backLabel: "← " + p.title, meta: "" });
  }

  // Страница упражнения: видео (если есть) со счётчиком просмотра, техника. Общая для программ и каталога. Баллы только за тренировки, просмотр отмечает технику изученной.
  function renderExercise({ e, key, backHref, backLabel, meta }) {
    app.innerHTML = `<a class="back" href="${backHref}">${esc(backLabel)}</a><h1>${esc(e.title)}</h1><p class="muted">${esc(e.summary)}</p>${meta || ""}
      ${e.video ? `<div class="video"><div id="yt"></div></div><div class="bar"><i id="bar"></i></div>` : `<div class="card"><p class="muted">Видео для этого упражнения пока нет. Техника описана ниже.</p></div>`}
      <div class="status" id="status"></div>
      <div class="card"><b>Как выполнять</b><ol>${e.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>
        <p><b>Частые ошибки:</b> ${esc(e.mistakes)}</p><p><b>Дозировка:</b> ${esc(e.dose)}</p></div>`;
    if (!e.video) return;
    const bar = document.getElementById("bar"), status = document.getElementById("status");
    let duration = 0;

    function paint() {
      const need = duration ? duration * window.WATCH_THRESHOLD : 0;
      const w = state.watched[key] || 0;
      bar.style.width = (state.done[key] ? 100 : need ? Math.min(100, w / need * 100) : 0) + "%";
      if (state.done[key]) { status.textContent = "Техника изучена"; status.className = "status ok"; }
      else { status.textContent = "Досмотрите видео, и техника будет отмечена изученной."; status.className = "status"; }
    }
    paint();

    function tick() {
      if (!player || player.getPlayerState() !== 1) return; // 1 = идёт воспроизведение
      duration = player.getDuration();
      if (state.done[key] || !duration) return;
      state.watched[key] = (state.watched[key] || 0) + 1;
      const wasDone = !!state.done[key];
      if (state.watched[key] >= duration * window.WATCH_THRESHOLD) state.done[key] = true;
      save(); paint();
      if (state.done[key] && !wasDone) { window.FX.toast("Техника изучена", "play"); window.FX.play("tap"); }
    }

    withYouTube(() => {
      if (!document.getElementById("yt")) return;
      player = new YT.Player("yt", {
        videoId: e.video,
        playerVars: { rel: 0, playsinline: 1 },
        events: { onReady: () => { duration = player.getDuration(); paint(); } },
      });
      timer = setInterval(tick, 1000);
    });
  }

  // --- ежедневный отзыв ---
  function scale(name, labels, val) {
    return `<div class="chips scale">` + labels.map((l, i) =>
      `<label class="chip"><input type="radio" name="${name}" value="${i + 1}" ${i + 1 === val ? "checked" : ""}><span>${i + 1}<small>${esc(l)}</small></span></label>`).join("") + `</div>`;
  }
  function checkin(saved) {
    const c = todayCheckin() || { energy: 3, mood: 3, barrier: "none", liked: "", disliked: "", idea: "" };
    app.innerHTML = `<h1>Отзыв за сегодня</h1><p class="muted">Минута. От ответов зависят советы и профиль. Всё хранится только на этом устройстве.</p>
      ${saved ? adviceHtml() : ""}
      <form id="ci" class="card">
        <fieldset class="grp"><legend><b>Сколько сил сегодня?</b></legend>${scale("energy", ["нет сил", "мало", "норма", "хорошо", "полон сил"], c.energy)}</fieldset>
        <fieldset class="grp"><legend><b>Настроение?</b></legend>${scale("mood", ["плохо", "так себе", "норм", "хорошо", "отлично"], c.mood)}</fieldset>
        <fieldset class="grp"><legend><b>Что мешает заниматься?</b></legend>
        <div class="chips">${window.BARRIERS.map(b => `<label class="chip"><input type="radio" name="barrier" value="${b.id}" ${b.id === c.barrier ? "checked" : ""}><span>${esc(b.label)}</span></label>`).join("")}</div></fieldset>
        <label for="ciliked"><b>Что понравилось в приложении?</b></label><textarea id="ciliked" name="liked" rows="2" maxlength="500">${esc(c.liked)}</textarea>
        <label for="cidisliked"><b>Что не понравилось и почему?</b></label><textarea id="cidisliked" name="disliked" rows="2" maxlength="500">${esc(c.disliked)}</textarea>
        <label for="ciidea"><b>Что было бы круто?</b></label><textarea id="ciidea" name="idea" rows="2" maxlength="500">${esc(c.idea)}</textarea>
        <button class="wide" type="submit">${todayCheckin() ? "Обновить отзыв" : "Сохранить отзыв"}</button>
      </form>`;
    document.getElementById("ci").onsubmit = ev => {
      ev.preventDefault();
      const f = ev.target.elements;
      saveCheckin({ energy: f.energy.value, mood: f.mood.value, barrier: f.barrier.value, liked: f.liked.value, disliked: f.disliked.value, idea: f.idea.value });
      checkin(true);
      window.scrollTo(0, 0);
    };
  }

  // --- питание: страница в pages.js ---
  function food() { PAGES.food(FW); }

  // --- профиль ---
  // Фото профиля: хранится на этом телефоне (у каждого аккаунта своё), на сервер не уходит. Сжимается до 256 точек, чтобы не раздувать память.
  const avatarKey = () => "fitwatch.avatar" + (inAccount() && window.Account.state.user ? "." + window.Account.state.user.id : "");
  const avatarGet = () => { try { const v = localStorage.getItem(avatarKey()) || ""; return /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v) ? v : ""; } catch (e) { return ""; } };
  function avatarFromFile(file) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h), c = document.createElement("canvas");
          c.width = c.height = 256;
          c.getContext("2d").drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 256, 256);
          URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.85));
        } catch (e) { no(e); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error("не открылась картинка")); };
      img.src = url;
    });
  }
  function profile() {
    const pro = window.Guide.isPro();
    const installCard = window.Pwa ? window.Pwa.card() : "";
    const acct = window.Account.state, isTrainer = acct.status === "user" && acct.user && acct.user.isTrainer;
    const adminRow = acct.status === "user" && acct.user && acct.user.isAdmin ? linkRow("#/admin", "shield", "Панель администратора", "Пользователи и роли, заявки тренеров, промокоды", "Открыть") : "";
    const trainerRow = adminRow + (isTrainer ? linkRow("#/coach", "users", "Кабинет тренера", "Клиенты, дашборды и заметки", "Открыть") + linkRow("#/trainers", "chat", "Мой тренер", "Если сам тренируешься у другого тренера", "")
      : acct.status === "user" ? linkRow("#/trainers", "chat", "Мой тренер", "Чат, задания от тренера, подписки и заявка стать тренером", "")
      : linkRow("#/coach/demo", "users", "Я тренер", "Пример кабинета тренера. Подать заявку можно после входа", ""));
    const L = window.Achievements.levelOf(totalPoints());
    const signed = acct.status === "user" && acct.user;
    const I = window.Icons;
    const ratingCard = `<a class="feat rate-card" href="#/rating"><b class="hd rate-h">${I.solid("trophy", 30)}Рейтинг</b><span class="feat-chev">${ic("right", 20)}</span>
      <div class="rate"><img src="img/medal.jpg" alt=""><div class="rate-tx"><span>Ваш рейтинг</span><b>${esc(L.title)}${ic("right", 18)}</b></div><div class="rate-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div></a>`;
    const badgesCard = `<details class="feat ach"><summary><div class="feat-tx"><b class="hd">${I.solid("medal", 30)}Достижения</b><p>Собирайте достижения и&nbsp;открывайте новые цели</p></div><img src="img/cup.jpg" alt=""><span class="feat-chev">${ic("right", 20)}</span></summary>${badgesHtml()}</details>`;
    const tierCard = `<a class="feat tier-card" href="#/tariffs"><div class="feat-tx"><b class="hd">${I.solid("crown", 30)}Покупки подписок</b><p>Управляйте своими<br>подписками</p></div><div class="prem"><img src="img/crown.jpg" alt=""><span>${signed && acct.user.isVip ? "VIP" : "Premium"}</span></div><span class="feat-chev">${ic("right", 20)}</span></a>`;
    const avatar = avatarGet();
    app.innerHTML = `<div class="greet prof-head prof-me"><img class="leaves" src="img/leaves.jpg" alt=""><div class="pm-who"><div class="ava lg pm-ava">${avatar ? `<img class="ava-img" src="${avatar}" alt="">` : I.solid("user", 40)}<button type="button" class="ava-edit" id="avaedit" aria-label="Изменить фото профиля">${ic("pencil", 14)}</button></div><input type="file" id="avafile" accept="image/*" class="visually-hidden" aria-label="Фото профиля"><h1 class="pm-name">${esc(displayName())}</h1></div><button type="button" class="pm-set" id="gotoset" aria-label="Настройки">${I.svg("gear", 22)}<span>Настройки</span></button></div>
      ${trioHtml()}
      ${PAGES.bodyCard(FW)}
      ${isTrainer ? trainerRow : ""}
      ${ratingCard}
      ${badgesCard}
      ${tierCard}
      ${PAGES.settingsCard()}
      ${PAGES.accountCard(FW)}
      ${isTrainer ? "" : trainerRow}
      ${installCard}
      ${statsHtml()}
      ${pro ? profileCardHtml() : ""}
      ${meCardHtml()}
      <div class="card"><label class="muted">Имя</label><div class="row" style="margin-top:6px"><input id="name" value="${esc(state.name)}" maxlength="30" style="flex:1"><button id="saveName">Сохранить</button></div></div>
      ${pro ? `
      <div class="card"><b>Выгрузка для разбора</b><p class="muted">Отчёт с отзывами, профилем и тренировками. Отправь его тренеру или команде: из него видно свободные тексты и повторяющиеся жалобы.</p>
        <div class="row"><button id="copy">Скопировать</button><button id="dl" class="ghost">Скачать .md</button></div><textarea id="rep" rows="6" readonly style="width:100%;margin-top:10px"></textarea></div>
      ${inAccount() ? "" : `<div class="card"><b>Для демонстрации</b><p class="muted">Заполнить двухнедельными демо-данными, чтобы сразу показать профиль и советы. Текущие данные будут заменены.</p>
        <div class="row"><button id="demo" class="ghost">Загрузить демо</button><button class="ghost" id="reset">Сбросить прогресс</button></div></div>`}` : ""}`;
    PAGES.bindBodyCard(FW, profile);
    // Шапка: карандаш выбирает фото, «Настройки» раскрывает карточку настроек и прокручивает к ней.
    const af = document.getElementById("avafile"), ae = document.getElementById("avaedit"), gs = document.getElementById("gotoset");
    if (ae && af) ae.onclick = () => af.click();
    if (af) af.onchange = async () => {
      const f = af.files && af.files[0]; af.value = "";
      if (!f) return;
      if (!/^image\//.test(f.type)) { window.FX.toast("Нужен файл-картинка", "alert"); return; }
      try { const data = await avatarFromFile(f); localStorage.setItem(avatarKey(), data); profile(); window.FX.toast("Фото профиля сохранено", "check"); }
      catch (e) { window.FX.toast("Не удалось сохранить фото", "alert"); }
    };
    if (gs) gs.onclick = () => {
      const head = document.querySelector("[data-set-more]"), box = document.getElementById("settings");
      if (head && head.getAttribute("aria-expanded") !== "true") head.click();
      if (box && box.scrollIntoView) box.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    // Блок для Pro есть не всегда: обработчики вешаются только на то, что есть на странице.
    const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
    const rep = document.getElementById("rep");
    if (rep) rep.value = buildReport();
    on("copy", () => {
      rep.select();
      try { navigator.clipboard.writeText(rep.value); } catch (e) { document.execCommand("copy"); }
      document.getElementById("copy").textContent = "Скопировано";
    });
    on("dl", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([rep.value], { type: "text/markdown;charset=utf-8" }));
      a.download = "fitwatch-report-" + today() + ".md";
      a.click();
    });
    on("saveName", () => { state.name = document.getElementById("name").value.trim() || "Гость"; save(); profile(); });
    on("demo", () => { if (confirm("Заменить текущие данные демо-данными?")) { loadDemo(); profile(); } });
    on("reset", () => { if (confirm("Сбросить все баллы и прогресс?")) { state = Object.assign(fresh(), { name: state.name, me: state.me, plan: state.plan }); save(); profile(); } });
  }

  function notFound() { app.innerHTML = "<h1>Не найдено</h1><a class='back' href='#/'>← На главную</a>"; }

  // ---------- YouTube IFrame API ----------
  let ytCallbacks = [], ytLoading = false;
  function withYouTube(cb) {
    if (window.YT && YT.Player) return cb();
    ytCallbacks.push(cb);
    if (ytLoading) return;
    ytLoading = true;
    window.onYouTubeIframeAPIReady = () => { ytCallbacks.forEach(f => f()); ytCallbacks = []; };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    // Не загрузилось (нет сети, блокировщик): следующая попытка возможна, а на странице честное сообщение вместо пустого места.
    s.onerror = () => {
      ytLoading = false; ytCallbacks = []; s.remove();
      document.querySelectorAll(".video").forEach(v => { v.innerHTML = '<p class="muted" style="padding:16px;margin:0;color:#fff">Видео сейчас недоступно: проверь интернет и открой упражнение ещё раз.</p>'; });
    };
    document.head.appendChild(s);
  }

  // ---------- нижнее меню ----------
  // Четыре раздела меню, одинаковые для всех ролей: Главная, Тренировки, Питание, Профиль.
  const isCoach = () => { const s = window.Account.state; return !!(s.status === "user" && s.user && s.user.isTrainer); };

  // ---------- навигация: подсвеченный раздел и «Назад» (правила и таблица в nav.js) ----------
  // Цепочка переходов хранится и в истории браузера: кнопка «Назад» телефона и перезагрузка возвращают ту же цепочку и тот же раздел.
  const Nav = window.Nav, here = () => Nav.norm(location.hash);
  let trail = [], swapNext = false, fromStart = false, liveTap = false, again = false;
  let work = null, workAt = ""; // цепочка и экран идущей тренировки (шаги или список): туда возвращает «Вернуться»
  const ys = {}; // где человек был на экране: «Назад» возвращает к тому же месту
  const titleNow = () => { const t = app.querySelector("h1"); return t ? t.textContent.replace(/\s+/g, " ").trim().slice(0, 80) : ""; };
  function stamp() { try { history.replaceState(Object.assign({}, history.state, { fw: trail }), ""); } catch (e) { /* без истории цепочка живёт в памяти */ } }
  // Переход на новый адрес. Возвращает true, если человек вернулся на экран, где уже был.
  function track() {
    const h = here(), n = trail.length, top = trail[n - 1], st = history.state, saved = st && Array.isArray(st.fw) && st.fw.length && st.fw[st.fw.length - 1].h === h ? st.fw : null;
    if (top) { top.t = titleNow(); ys[top.h] = window.scrollY; }
    const back = !!saved || (n > 1 && trail[n - 2].h === h);
    if (saved) trail = saved.map(e => ({ h: String(e.h), t: String(e.t || "") }));
    else if (liveTap && work && Nav.isWork(h)) trail = work.slice(0, -1).concat({ h });
    else if (fromStart && Nav.parts(h)[0] === "account") trail = [{ h: "#/" }, { h }]; // со стартового экрана после входа на Главную
    else trail = Nav.step(trail, h, { swap: swapNext, coach: isCoach() });
    swapNext = liveTap = fromStart = false;
    if (Nav.isWork(h)) { work = trail.slice(); workAt = Nav.parts(h)[0]; }
    stamp();
    return back;
  }
  function markTab() {
    const tab = trail.length ? Nav.tabOf(trail[0].h, isCoach()) : "home";
    document.querySelectorAll("#tabbar a").forEach(t => { const on = t.dataset.t === tab; t.classList.toggle("on", on); if (on) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
  }
  // Куда ведёт «Назад»: на предыдущий экран цепочки, при прямом заходе к родителю. own — адрес, который страница нарисовала сама: запасной, если родителя в таблице нет.
  function backOf(h, own) {
    const coach = isCoach(), n = trail.length;
    if (n > 1 && trail[n - 1].h === h) return { h: trail[n - 2].h, name: Nav.nameOf(trail[n - 2].h, trail[n - 2].t, coach) };
    const to = Nav.parentOf(h, coach) || own || Nav.ROOT[Nav.tabOf(h, coach)];
    return { h: to, name: Nav.nameOf(to, "", coach) };
  }
  // Куда выйти из группы экранов (пример кабинета): последний экран цепочки перед ней, при прямом заходе родитель её первого экрана.
  function leaveHref(inside) {
    for (let i = trail.length - 1; i >= 0; i--) if (!inside(trail[i].h)) return trail[i].h;
    return backOf(trail.length ? trail[0].h : here(), null).h;
  }
  // «Назад» с названием экрана на всех экранах, кроме корней разделов. Страницы рисуются и после ответа сервера, поэтому ссылку чинит наблюдатель.
  function fixBack() {
    const h = here(), first = app.firstElementChild, own = first && first.matches("a.back") ? first : null;
    if (Nav.isRoot(h, isCoach())) { if (own && own.dataset.b) own.remove(); return; }
    if (own && own.dataset.own === undefined) own.dataset.own = own.getAttribute("href") || "";
    let to = backOf(h, own && own.dataset.own);
    if (to.name === titleNow()) to = { h: to.h, name: Nav.nameOf(to.h, "", isCoach()) }; // чат с Анной над «‹ Анна Иванова»: подпись по справочнику, «Карточка клиента»
    const key = to.h + " " + to.name;
    if (own && own.dataset.b === key) return;
    const a = own || document.createElement("a");
    if (!own) { a.className = "back"; a.dataset.own = ""; app.insertBefore(a, app.firstChild); }
    a.setAttribute("href", to.h); a.dataset.b = key; a.dataset.d = "1";
    a.innerHTML = ic("back", 18) + "<span>" + esc(to.name) + "</span>";
  }
  // Полоска «Идёт тренировка» над меню на всех экранах, кроме самой тренировки. «Вернуться» ведёт туда, где человек был: в шаги или в список.
  const workoutHref = () => { const d = state.draft; return "#/" + (workAt || (d && (Number.isInteger(d.step) || d.warm) ? "go" : "log")); };
  const live = document.createElement("a");
  live.id = "livebar"; live.className = "livebar"; live.hidden = true;
  live.innerHTML = `<span class="lb-dot" aria-hidden="true"></span><span class="lb-tx">Идёт тренировка <b></b></span><span class="lb-go">Вернуться${ic("right", 16)}</span>`;
  document.body.insertBefore(live, document.getElementById("tabbar"));
  live.addEventListener("click", () => { liveTap = true; });
  let liveTick = null;
  function liveBar() {
    const d = state.draft, on = !!d && !Nav.isWork(here()), clock = live.querySelector("b");
    live.hidden = !on;
    document.body.classList.toggle("has-live", on);
    clearInterval(liveTick); liveTick = null;
    if (!on) return;
    live.setAttribute("href", workoutHref());
    const tick = () => { clock.textContent = window.Stats.fmtClock(elapsedSec(d)) + (d.pausedAt ? " · пауза" : ""); };
    tick(); liveTick = setInterval(tick, 1000);
  }

  // ---------- роутер ----------
  // Номер перехода: страница, которая ждёт ответа сервера, после ожидания сверяет его и не рисует себя поверх новой страницы.
  let navId = 0;
  function route(keepScroll) {
    const same = keepScroll === true, y = window.scrollY; // перерисовка на месте: без появления и без прокрутки
    const back = !same && track();
    again = same || back;
    navId++;
    if (PAGES._cleanup) PAGES._cleanup(); // остановить опрос чата и подобное
    app.classList.remove("enter");
    if (!same) { void app.offsetWidth; app.classList.add("enter"); }
    stopPlayer();
    ytCallbacks = [];
    const [, a, b, c] = location.hash.split("/");
    // Страницы, которым на широком экране нужны две колонки; остальные остаются узкой колонкой по центру.
    app.dataset.page = a || "home"; app.toggleAttribute("data-wide", ["home", "programs", "stats", "library", "machines", "profile", "coach", "food", "ideas", "rating", "body", "guide", "premium", "trainers"].includes(a || "home"));
    if (a === "p") program(b);
    else if (a === "d") day(b, c);
    else if (a === "e") exercise(b, c);
    else if (a === "me") PAGES.me(FW);
    else if (a === "plan") PAGES.plan(FW);
    else if (a === "pd") PAGES.planDay(FW, b);
    else if (a === "library") PAGES.library(FW, b);
    else if (a === "machines") PAGES.machines(FW, b);
    else if (a === "log") PAGES.log(FW, b, c);
    else if (a === "session") PAGES.session(FW, b, c);
    else if (a === "stats") PAGES.stats(FW, b);
    else if (a === "quick") PAGES.quick(FW);
    else if (a === "go") PAGES.go(FW, b, c);
    else if (a === "assigned") PAGES.assigned(FW);
    else if (a === "x") PAGES.exercise(FW, b);
    else if (a === "ideas") PAGES.ideas(FW, b);
    else if (a === "sleep") PAGES.sleep(FW);
    else if (a === "tariffs") PAGES.tariffs(FW);
    else if (a === "premium") PAGES.premium(FW);
    else if (a === "pp") PAGES.premiumProgram(FW, b);
    else if (a === "ppd") PAGES.premiumDay(FW, b, c);
    else if (a === "tabata") PAGES.tabata(FW);
    else if (a === "fit") PAGES.fit(FW);
    else if (a === "cardio") PAGES.cardio(FW, b);
    else if (a === "ready") PAGES.ready(FW);
    else if (a === "trainers") PAGES.trainers(FW);
    else if (a === "coach") PAGES.coach(FW, b);
    else if (a === "client") PAGES.clientView(FW, b);
    else if (a === "chat") PAGES.chat(FW, b);
    else if (a === "admin") PAGES.admin(FW);
    else if (a === "account") PAGES.account(FW, b);
    else if (a === "rating") PAGES.rating(FW, b);
    else if (a === "body") PAGES.body(FW, b);
    else if (a === "guide") PAGES.guide(FW);
    else if (a === "checkin") checkin();
    else if (a === "food") food();
    else if (a === "profile") profile();
    else if (a === "programs") programs(b);
    else if (a === "trainer") trainer();
    else home();
    markTab();
    fixBack();
    liveBar();
    window.scrollTo(0, same ? y : back ? ys[here()] || 0 : 0);
  }
  // Ссылки «← Назад» получают значок вместо стрелки в тексте, в том числе на страницах, которые рисуются после запроса к серверу.
  const decorateBack = () => app.querySelectorAll("a.back:not([data-d])").forEach(a => {
    a.dataset.d = "1";
    const t = a.firstChild;
    if (t && t.nodeType === 3 && /^←\s*/.test(t.nodeValue)) { t.nodeValue = t.nodeValue.replace(/^←\s*/, ""); a.insertAdjacentHTML("afterbegin", ic("back", 18)); }
  });
  new MutationObserver(() => { fixBack(); decorateBack(); }).observe(app, { childList: true, subtree: true });
  // Контекст для страниц из pages.js: состояние берётся при каждом обращении (оно заменяется при сбросе и демо).
  const PAGES = window.PAGES;
  PAGES.stepsCtx = stepsCtx;
  // go — переход после действия: экран формы или тренировки уступает место результату, и «Назад» не возвращает в уже сделанное.
  // backHref — куда ведёт «Назад» с этого экрана; again — страница показана снова (возврат «Назад» или перерисовка на месте), её выбор не сбрасывается.
  const FW = { app, esc, today, k, get state() { return state; }, save, saveSleep, notFound, renderExercise, renderCheckin, go: h => { if (Nav.norm(h) === here()) return; swapNext = true; location.hash = h; },
    backHref: () => backOf(here(), null).h, leaveHref, again: () => again, workoutHref,
    nav: () => navId, stale: id => id !== navId, trioHtml, clientDay, waterToday, addWater, waterGoal: WATER_GOAL, newId, finishSession, elapsed: elapsedSec, togglePause, fillFromPlan, closeWithoutSets, removeSession, removeDay, quickMark, cardioDone, muscleOf: muscleOfEx, markSets,
    points: totalPoints, streak, logTitle, setMe, setBody, flush: flushPending, guestSummary, moveGuest, forgetAccount };
  window.addEventListener("hashchange", route);
  // Приложение открыто в двух вкладках (или установленное приложение и браузер): берём свежие данные, чтобы не затереть чужие записи.
  window.addEventListener("storage", e => {
    if (e.key === storeKey) { state = load(storeKey); renderBadge(); route(true); }
    if (e.key === Store.WHO) window.Account.refresh(); // в другой вкладке вошли или вышли
  });
  window.addEventListener("online", () => window.Account.refresh().then(flushPending));
  // Изменился вход/выход: обновляем страницы, где виден аккаунт. Без сервера приложение работает как раньше.
  const loginBtn = document.getElementById("loginbtn");
  const syncAccount = () => {
    const s = window.Account.state;
    markTab(); fixBack();
    loginBtn.hidden = s.status !== "anon"; // «Войти» на виду у гостя; без сервера (offline) войти всё равно нельзя
    renderBadge();
  };
  window.Account.onChange(() => {
    const moved = openStore();
    if (moved) { work = null; workAt = ""; } // на устройстве другой человек: прошлая тренировка не его
    syncAccount(); tryWelcome(); flushPending();
    const a = location.hash.split("/")[1] || "";
    if (moved || ["", "profile", "account", "rating", "body", "coach", "client", "trainers"].includes(a)) route(true);
  });
  syncAccount();
  window.Account.refresh();
  renderBadge();
  // Режим и гайды: переключение перерисовывает страницу; приветствие показывается один раз.
  const guideToast = m => window.FX.toast(m === "pro" ? "Режим Pro: подсказки скрыты, больше данных" : "Режим Lite: только нужное, с подсказками");
  PAGES.bindGuide({ rerender: () => route(true) });
  window.Guide.onMode(guideToast);
  window.Guide.onPrefs(() => route(true)); // настройки меняют страницу на месте, прокрутка остаётся
  window.Icons.fill(document);
  window.Guide.apply();
  if (window.Pwa) { window.Pwa.onChange(() => { const a = location.hash.split("/")[1] || ""; if (["", "profile", "guide"].includes(a)) route(); }); window.Pwa.init(); }
  route();
  // Стартовый экран при каждом заходе, пока человек не вошёл: сразу, не дожидаясь сервера, и без сети тоже.
  // Вошедшего узнаём по прошлому ответу сервера; если он вошёл, пока окно открыто, оно закрывается.
  let welcomeTried = false, welcome = null;
  function tryWelcome() {
    const st = window.Account.state.status, Gd = window.Guide;
    if (st === "user" || st === "anon") Gd.markSignedIn(st === "user");
    if (st === "user" && welcome) { welcome.finish(); welcome = null; return; }
    // Вошедшему экран не нужен. Пока сервер молчит или недоступен, судим по прошлому ответу.
    if (welcomeTried || st === "user" || (st !== "anon" && Gd.wasSignedIn())) return;
    welcomeTried = true;
    // «Войти» на стартовом экране: после входа человек попадает на Главную, а не на экран под стартовым.
    if (Gd.shouldWelcome(false)) welcome = Gd.showOnboarding(document, { onDone: (m, how) => {
      welcome = null;
      if (how === "login") { fromStart = true; if (Nav.parts(here())[0] === "account") { trail = [{ h: "#/" }, { h: here() }]; fromStart = false; stamp(); } }
      route(true);
    } });
  }
  tryWelcome();
  flushPending();
})();
