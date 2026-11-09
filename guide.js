// Настройка под себя: режим Lite или Pro, что человеку важно (разделы), тема, приветствие, первые шаги и подсказки.
// Настройки лежат отдельно от прогресса (ключ fitwatch.ui), поэтому «Сбросить прогресс» их не стирает.
// Без хранилища (приватный режим) всё работает в памяти до закрытия страницы.
(function (root) {
  "use strict";
  const KEY = "fitwatch.ui";
  const MODES = ["lite", "pro"];
  const THEMES = ["auto", "light", "dark"];
  let memory = null;

  // Разделы, которые человек включает и выключает. Тренировки есть всегда.
  const MODULES = [
    { id: "food", icon: "food", title: "Питание", hint: "Калории и БЖУ за день" },
    { id: "sleep", icon: "moon", title: "Сон и восстановление", hint: "Журнал сна и советы по отдыху" },
    { id: "progress", icon: "scale", title: "Вес и рост", hint: "История замеров и график" },
    { id: "rating", icon: "trophy", title: "Рейтинг и соревнования", hint: "Баллы среди других участников" },
    { id: "trainers", icon: "chat", title: "Тренер и подписки", hint: "Чат с тренером, программы по подписке" },
  ];
  const MODULE_IDS = MODULES.map(m => m.id);
  // Единицы измерения: километры/мили, килограммы/фунты, сантиметры/футы. Данные всегда в метрике, меняется только показ (units.js).
  const UNIT_OPTS = { dist: ["km", "mi"], weight: ["kg", "lb"], height: ["cm", "ft"] };
  const UNIT_DEFAULT = { dist: "km", weight: "kg", height: "cm" };
  const cleanUnits = u => { const o = u && typeof u === "object" && !Array.isArray(u) ? u : {}; return Object.fromEntries(Object.keys(UNIT_OPTS).map(k => [k, UNIT_OPTS[k].includes(o[k]) ? o[k] : UNIT_DEFAULT[k]])); };

  const defaults = () => ({ mode: "lite", onboarded: false, tips: {}, stepsHidden: false, installHidden: false, units: Object.assign({}, UNIT_DEFAULT), theme: "dark", welcomeOff: false, signedIn: false, stage: 0, stageSeen: 0 });
  function read() {
    let raw = null;
    try { raw = root.localStorage.getItem(KEY); } catch (e) { return memory ? Object.assign(defaults(), memory) : defaults(); }
    let p = {};
    try { p = JSON.parse(raw) || {}; } catch (e) { p = {}; }
    if (typeof p !== "object" || Array.isArray(p)) p = {};
    const mode = p.mode === "simple" ? "lite" : p.mode; // прежнее название режима
    return {
      mode: MODES.includes(mode) ? mode : "lite",
      onboarded: p.onboarded === true,
      tips: p.tips && typeof p.tips === "object" && !Array.isArray(p.tips) ? p.tips : {},
      stepsHidden: p.stepsHidden === true,
      installHidden: p.installHidden === true,
      units: cleanUnits(p.units),
      theme: THEMES.includes(p.theme) ? p.theme : "dark",
      welcomeOff: p.welcomeOff === true,
      signedIn: p.signedIn === true,
      stage: [1, 2, 3].includes(p.stage) ? p.stage : 0,
      stageSeen: [1, 2, 3].includes(p.stageSeen) ? p.stageSeen : 0,
    };
  }
  function write(p) {
    memory = p;
    try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* без хранилища настройки живут до перезагрузки */ }
  }
  const patch = f => { const p = read(); f(p); write(p); return p; };

  // ---------- подписки на изменения ----------
  const modeListeners = [], prefListeners = [];
  const onMode = f => { modeListeners.push(f); };
  const onPrefs = f => { prefListeners.push(f); };
  const fire = (list, arg) => list.slice().forEach(f => { try { f(arg); } catch (e) { /* подписчик не должен ломать переключение */ } });

  // ---------- режим ----------
  const mode = () => read().mode;
  const isPro = () => mode() === "pro";
  function setMode(m) {
    if (!MODES.includes(m)) return false;
    const was = mode();
    patch(p => { p.mode = m; });
    apply();
    if (was !== m) { fire(modeListeners, m); fire(prefListeners, "mode"); }
    return true;
  }

  // ---------- разделы ----------
  // Переключателей разделов в настройках больше нет: все разделы всегда на месте, прежний выбор человека не действует.
  const modules = () => MODULE_IDS.slice();
  const show = id => modules().includes(id);

  // ---------- единицы измерения ----------
  const units = () => read().units;
  function setUnit(kind, val) {
    if (!Object.prototype.hasOwnProperty.call(UNIT_OPTS, kind) || !UNIT_OPTS[kind].includes(val)) return false;
    patch(p => { p.units = Object.assign({}, cleanUnits(p.units), { [kind]: val }); });
    fire(prefListeners, "units");
    return true;
  }

  // ---------- тема ----------
  const theme = () => read().theme;
  function setTheme(t) {
    if (!THEMES.includes(t)) return false;
    patch(p => { p.theme = t; });
    apply();
    fire(prefListeners, "theme");
    return true;
  }

  // Состояние живёт на <html> и <body>: стили скрывают разделы, которые человек отключил, и выбирают тему.
  function apply() {
    const doc = root.document;
    if (!doc || !doc.body) return;
    const p = read(), hidden = MODULE_IDS.filter(id => !modules().includes(id));
    doc.body.dataset.mode = p.mode;
    doc.body.dataset.hide = hidden.join(" ");
    if (doc.documentElement) {
      if (p.theme === "auto") delete doc.documentElement.dataset.theme; else doc.documentElement.dataset.theme = p.theme;
    }
    // Цвет строки браузера и системной панели: при теме «как в системе» — по системе, при выбранной вручную — по ней.
    doc.querySelectorAll('meta[name="theme-color"]:not([data-ob])').forEach(m => {
      if (!m.dataset.media) m.dataset.media = m.getAttribute("media") || "";
      const dark = /dark/.test(m.dataset.media);
      if (p.theme === "auto") m.setAttribute("media", m.dataset.media);
      else m.setAttribute("media", (p.theme === "dark") === dark ? "all" : "not all");
    });
    doc.querySelectorAll("[data-modebtn]").forEach(b => { b.textContent = p.mode === "pro" ? "Pro" : "Lite"; b.setAttribute("aria-label", "Режим " + (p.mode === "pro" ? "Pro" : "Lite") + ". Нажми, чтобы переключить"); });
  }

  // ---------- приветствие при заходе ----------
  // Стартовый экран с кнопками «Войти» и «Пропустить» открывается при каждом заходе, пока человек не вошёл в аккаунт.
  // Отключить можно в настройках профиля. Вошедшему он не нужен: войти уже некуда.
  const welcomeEnabled = () => !read().welcomeOff;
  function setWelcome(on) {
    patch(p => { p.welcomeOff = !on; });
    fire(prefListeners, "welcome");
    return true;
  }
  const shouldWelcome = loggedIn => !loggedIn && welcomeEnabled();
  // Был ли человек в аккаунте при прошлом ответе сервера: пока сервер молчит, вошедшему экран не показываем.
  const wasSignedIn = () => read().signedIn;
  function markSignedIn(on) { if (read().signedIn !== !!on) patch(p => { p.signedIn = !!on; }); }

  // Что где хранится: одни и те же слова в шаге про вход, в частых вопросах и на странице аккаунта.
  const WHERE_DATA = "В аккаунте сохранятся тренировки, баллы и цель. Питание и сон пока только на этом телефоне.";

  // ---------- первые шаги ----------
  // ctx: { hasPlan, workouts, foodEntries, loggedIn, nextHref, useFood }. Шаг про еду пропускается, если питание отключено.
  function steps(ctx) {
    const c = ctx || {};
    const list = [
      { id: "plan", icon: "target", title: "Подбери план", hint: "Ответь на пару вопросов, и получишь тренировки под себя", href: "#/me", done: !!c.hasPlan },
      { id: "workout", icon: "dumbbell", title: "Сделай первую тренировку", hint: "Открой день плана и нажми «Тренировка сделана»", href: c.nextHref || "#/programs", done: (c.workouts || 0) > 0 },
      { id: "food", icon: "food", title: "Запиши еду", hint: "Выбери продукт и граммы: калории и БЖУ посчитаются сами", href: "#/food", done: (c.foodEntries || 0) > 0 },
      { id: "account", icon: "cloud", title: "Сохраните прогресс", hint: WHERE_DATA, href: "#/account", done: !!c.loggedIn },
    ].filter(s => (s.id !== "food" || c.useFood !== false) && (s.id !== "account" || c.canLogin !== false));
    const done = list.filter(s => s.done).length;
    const current = list.find(s => !s.done) || null;
    return { list, done, total: list.length, pct: Math.round(done / list.length * 100), current, complete: done === list.length };
  }

  // ---------- подсказки на страницах ----------
  const TIPS = {
    me: ["target", "Ответь честно про ограничения: программа уберёт упражнения, которые тебе не подходят."],
    plan: ["calendar", "Открой день плана и нажми «Тренировка сделана»: за каждый день баллы, а серия растёт."],
    library: ["dumbbell", "Нажми на мышцу на схеме тела, и останутся упражнения именно для неё."],
    food: ["food", "Выбери продукт и граммы: калории и БЖУ посчитаются сами. Массу в записи можно поправить."],
    sleep: ["moon", "Записывай сон по утрам. Если спал меньше 6 часов, совет дня предложит лёгкий день."],
    rating: ["trophy", "В рейтинге видны только те, кто сам согласился. Свой доступ включается в Профиле, в разделе «Аккаунт»."],
    trainers: ["chat", "Запрос тренеру доступен с тарифом «Персональный тренер». Тренер видит твои данные только с твоего согласия."],
    premium: ["diamond", "Расширенные программы рассчитаны на 4–8 недель. Открыть их можно по подписке или промокоду."],
  };
  const known = id => Object.prototype.hasOwnProperty.call(TIPS, id);
  const tipSeen = id => Object.prototype.hasOwnProperty.call(read().tips, id);
  const icon = n => (root.Icons ? root.Icons.svg(n, 20) : "");
  // Подсказки нужны новичку: в режиме Pro они скрыты.
  function tip(id) {
    if (!known(id) || isPro() || tipSeen(id)) return "";
    const t = TIPS[id];
    return `<div class="tip" data-tip="${id}" role="note"><span class="tip-ic" aria-hidden="true">${icon(t[0])}</span><p>${t[1]}</p><button type="button" class="tip-x" data-tip-x="${id}">Понятно</button></div>`;
  }
  function dismissTip(id) { if (known(id)) patch(p => { p.tips[id] = true; }); }
  function resetTips() { patch(p => { p.tips = {}; p.stepsHidden = false; p.installHidden = false; }); }

  // ---------- ступень пути: 1 «Начинаю», 2 «Тренируюсь», 3 «Расту» ----------
  // Выбранная человеком ступень (0 — ещё не отвечал). Реальная ступень в app.js не ниже выбранной и растёт от тренировок.
  const stage = () => read().stage;
  function setStage(n) { patch(p => { p.stage = [1, 2, 3].includes(n) ? n : 0; }); fire(prefListeners, "stage"); }
  const stageSeen = () => read().stageSeen;
  const markStageSeen = n => patch(p => { p.stageSeen = [1, 2, 3].includes(n) ? n : 0; });

  // ---------- приветствие ----------
  const needsOnboarding = () => !read().onboarded;
  // modules: список выбранных разделов или не задан (останутся значения по режиму).
  function finishOnboarding(m) {
    patch(p => { p.onboarded = true; });
    if (m) setMode(m);
  }
  const hideSteps = () => patch(p => { p.stepsHidden = true; });
  const stepsHidden = () => read().stepsHidden;
  const hideInstall = () => patch(p => { p.installHidden = true; });
  const installHidden = () => read().installHidden;

  // Приветствие: один стартовый экран с двумя кнопками, «Войти» и «Пропустить». Прежний тур из слайдов убран (решение владельца, 2026-11-07).
  const SLIDES = [
    { id: "hello", title: "Лучшее время дня — в движении!", text: "Тренировки, питание и прогресс в одном месте. Войди или посмотри разделы без регистрации." },
  ];
  const slidesFor = () => SLIDES.slice();

  // Окно приветствия. Возвращает управление для тестов; onDone(mode) вызывается один раз.
  function showOnboarding(doc, opts) {
    const o = opts || {};
    if (!doc || !doc.body || doc.getElementById("onboard")) return null;
    const prevFocus = doc.activeElement;
    const el = doc.createElement("div");
    el.id = "onboard"; el.className = "onboard";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "ob-title");
    doc.body.appendChild(el);
    doc.body.classList.add("ob-lock");
    // Всё под окном недоступно для фокуса и экранного диктора, пока окно открыто.
    const behind = Array.from(doc.body.children).filter(n => n !== el && !n.inert);
    behind.forEach(n => { n.inert = true; n.setAttribute("aria-hidden", "true"); });
    const again = read().onboarded; // повторный показ: стоят текущие настройки, а «Пропустить» и Esc их не меняют
    let done = false, bar = null;
    // Пока открыт стартовый экран, строка браузера того же цвета, что и экран.
    const setBar = on => {
      if (on && !bar && doc.head) { bar = doc.createElement("meta"); bar.setAttribute("name", "theme-color"); bar.setAttribute("content", "#0E0D0E"); bar.dataset.ob = "1"; doc.head.insertBefore(bar, doc.head.firstChild); }
      if (!on && bar) { bar.remove(); bar = null; }
    };
    const sfx = () => { try { root.FX && root.FX.play("tap"); } catch (e) { /* звук необязателен */ } };

    // how: "login", если закрыли кнопкой «Войти» (после входа человек попадёт на Главную).
    function finish(m, mods, how) {
      if (done) return;
      done = true;
      setBar(false);
      finishOnboarding(m);
      doc.removeEventListener("keydown", onKey);
      behind.forEach(n => { n.inert = false; n.removeAttribute("aria-hidden"); });
      if (el.parentNode) el.parentNode.removeChild(el);
      doc.body.classList.remove("ob-lock");
      try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) { /* элемента уже нет */ }
      if (o.onDone) o.onDone(m || mode(), how);
    }
    // Вход только через существующую страницу аккаунта.
    const s = SLIDES[0], inAccount = root.Account && root.Account.state && root.Account.state.status === "user";
    setBar(true);
    el.innerHTML = `<div class="ob-card ob-hello" key="hello"><div class="ob-stage">
      <img class="ob-people" src="img/start-people.webp?v=3" alt="" width="1024" height="1262" fetchpriority="high">
      <h2 id="ob-title" class="visually-hidden">${s.title}</h2><p class="visually-hidden">${s.text}</p>
      <div class="ob-start">${inAccount ? "" : `<button type="button" data-login>Войти</button>`}<button type="button" class="ob-white" data-skip>${inAccount ? "Закрыть" : "Пропустить"}</button></div></div></div>`;
    el.addEventListener("click", ev => {
      const t = ev.target.closest ? ev.target.closest("button") : null;
      if (!t) return;
      if (t.hasAttribute("data-skip")) { sfx(); finish(again ? undefined : "lite"); }
      else if (t.hasAttribute("data-login")) { sfx(); finish(again ? undefined : "lite", undefined, "login"); try { root.location.hash = "#/account"; } catch (e) { /* без адреса просто закрываем */ } }
    });
    function onKey(ev) {
      if (ev.key === "Escape") finish(again ? undefined : "lite");
      else if (ev.key === "Tab") { // фокус остаётся внутри окна
        const f = Array.from(el.querySelectorAll("button"));
        if (!f.length) return;
        const a = doc.activeElement, firstB = f[0], lastB = f[f.length - 1];
        if (!el.contains(a)) { ev.preventDefault(); firstB.focus(); }
        else if (ev.shiftKey && a === firstB) { ev.preventDefault(); lastB.focus(); }
        else if (!ev.shiftKey && a === lastB) { ev.preventDefault(); firstB.focus(); }
      }
    }
    doc.addEventListener("keydown", onKey);
    const b = el.querySelector("[data-login],[data-skip]");
    if (b && b.focus) b.focus();
    return { finish, get index() { return 0; }, get slides() { return 1; } };
  }

  const api = { WHERE_DATA, wasSignedIn, markSignedIn, stage, setStage, stageSeen, markStageSeen, KEY, MODES, THEMES, MODULES, MODULE_IDS, UNIT_OPTS, UNIT_DEFAULT, units, setUnit, SLIDES, slidesFor, TIPS, mode, isPro, setMode, onMode, onPrefs, modules, show, theme, setTheme, welcomeEnabled, setWelcome, shouldWelcome, apply, steps, tip, dismissTip, resetTips, needsOnboarding, finishOnboarding, showOnboarding, hideSteps, stepsHidden, hideInstall, installHidden, read };
  root.Guide = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
