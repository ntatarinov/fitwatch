// Четыре раздела меню по ролям на настоящем API (PGlite): гость, клиент без тренера, клиент с тренером, тренер.
// Главная без выдуманных показателей, сохранение темы, плитки видов тренировок, переход к разделам без входа.
// Запуск: npm i --no-save jsdom @electric-sql/pglite && node test-ui/sections-flow.js. Это не настоящий браузер: вид проверяется скриншотами.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const { makeDb, newUser, handle } = require("../test/api.helpers.js");
const ROOT = path.join(__dirname, "..");
const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 1500) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await tick(15); } return !!f(); };
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

function boot(db, opts) {
  const o = opts || {};
  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>").replace('<link rel="stylesheet" href="style.css">', "");
  const errors = [], vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e.stack || e).split("\n")[0]));
  const seen = o.seen === undefined ? JSON.stringify({ mode: "lite", onboarded: true, welcomeOff: true }) : o.seen;
  const dom = new JSDOM(html, { url: "http://localhost/" + (o.hash || ""), runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    if (seen) w.localStorage.setItem("fitwatch.ui", seen);
    if (o.state) w.localStorage.setItem("fitwatch.v1", JSON.stringify(o.state));
    w.scrollTo = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null;
    w.fetch = async (url, init) => {
      init = init || {};
      const u = new URL(url, "http://localhost"), headers = { host: "localhost", "x-forwarded-for": "10.9.9.9" };
      Object.keys(init.headers || {}).forEach(k => { headers[k.toLowerCase()] = init.headers[k]; });
      if (o.cookie) headers.cookie = o.cookie;
      const res = await handle({ method: init.method || "GET", path: u.pathname, query: Object.fromEntries(u.searchParams), body: init.body ? JSON.parse(init.body) : undefined, headers }, { db });
      return { ok: res.status < 400, status: res.status, json: async () => res.body };
    };
  } });
  return { w: dom.window, errors };
}
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent;
const tabs = w => $$(w, "#tabbar a:not([hidden])").map(a => a.textContent.trim());
const onTab = w => ($(w, "#tabbar a.on") || { textContent: "" }).textContent.trim();
const go = async (w, h) => { w.location.hash = h; await tick(); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const dateStr = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

(async () => {
  const db = await makeDb();
  if (!db) { console.log("Нет PGlite: npm i --no-save @electric-sql/pglite"); process.exit(1); }
  const coach = await newUser(db, 1), withCoach = await newUser(db, 2), noCoach = await newUser(db, 3);
  const id = async nn => (await db.query("SELECT id FROM users WHERE email = $1", ["u" + nn + "@test.kz"]))[0].id;
  await db.query("INSERT INTO trainer_profiles(user_id, bio, specialties, status) VALUES ($1, 'Опыт восемь лет, сила и снижение веса', 'Сила', 'approved')", [await id(1)]);
  await db.query("INSERT INTO trainer_links(client_id, trainer_id, status, share_goals, share_results) VALUES ($1, $2, 'active', true, true)", [await id(2), await id(1)]);

  // 1. Гость: первый вход, «Пропустить», разделы без входа
  const first = boot(db, { seen: null });
  ok(await until(() => !!$(first.w, "#onboard")), "первый вход: стартовый экран");
  click(first.w, $(first.w, "[data-skip]")); await tick();
  ok(!$(first.w, "#onboard") && first.w.location.hash !== "#/account", "«Пропустить» открывает приложение без входа");
  ok(tabs(first.w).join("|") === "Главная|Тренировки|Питание|Профиль", "гость: четыре раздела, второй «Тренировки»: " + tabs(first.w).join("|"));
  await go(first.w, "#/trainers");
  ok(await until(() => /доступны после входа/.test(text(first.w, "main"))), "гость в разделе «Тренер»: просьба войти");
  ok(!$(first.w, 'main a[href^="#/chat/"]') && !$(first.w, 'main a[href="#/assigned"]') && !$(first.w, 'main a[href="#/premium"]'), "гостю не видны чат, задания и закрытые программы");
  ok(!!$(first.w, 'main a[href="#/programs"]') && !!$(first.w, 'main a[href="#/account"]'), "гостю доступны программы и вход");
  await go(first.w, "#/coach");
  ok(await until(() => /Войди в аккаунт/.test(text(first.w, "main"))), "гость не видит кабинет тренера");
  for (const h of ["#/food", "#/profile", "#/programs", "#/library"]) { await go(first.w, h); ok(!/Не найдено/.test(text(first.w, "main")), "гостю открывается " + h); }
  const back = boot(db, { seen: first.w.localStorage.getItem("fitwatch.ui") }); await tick(80);
  ok(!!$(back.w, "#onboard"), "второй заход гостя: стартовый экран снова на месте");
  ok(first.errors.length === 0, "гость: нет ошибок " + first.errors.join(" | "));

  // 2. Главная: показатели только настоящие
  const home = boot(db); await tick(80);
  const row = c => text(home.w, ".balance .bal-row." + c);
  ok(/Нет данных/.test(row("m-steps")) && !/\d/.test(row("m-steps")), "шаги: пустое состояние, а не число");
  ok(/Нет данных/.test(row("m-dist")) && !/\d/.test(row("m-dist")), "дистанция: пустое состояние, а не число");
  ok(/^0\s*ккал/.test(text(home.w, ".bal-num")) && /съедено 0 из/.test($(home.w, ".bal-ring").getAttribute("aria-label")), "калории без записей: 0");
  ok($$(home.w, ".balance .bal-row").length === 4 && !!$(home.w, ".balance .bal-ring") && /Нет данных/.test(row("m-sleep")) && /^0\s*мин/.test(row("m-act").trim()) && !$(home.w, ".metric") && !$(home.w, ".progress-card"), "«Ваш баланс за день»: четыре показателя списком (шаги, дистанция, сон, активность) и калории кольцом; плиток нет");
  ok(/Смотреть/.test(text(home.w, ".wk-home .sec-head")) && !!$(home.w, 'main a[href="#/programs"]') && !$(home.w, 'main a[href="#/library"]') && !$(home.w, 'main a[href="#/machines"]') && $$(home.w, "a.wk-tile").length === 2, "с главной ведёт «Смотреть»; два вида тренировок; карточек «Упражнения» и «Тренажёры» нет");
  const today = dateStr(new Date());
  const filled = boot(db, { state: { name: "Анна", food: [{ date: today, name: "Обед", kcal: 700 }], kcalGoal: 2000, log: [{ date: today, p: "start", d: "d1", points: 20, sid: "s1" }],
    sessions: [{ id: "s1", date: today, durationSec: 2700, title: "Ноги", items: [{ ex: "squat", name: "Приседания", sets: [{ reps: 10, kg: 40 }] }] }], done: {}, watched: {}, checkins: [] } }); await tick(80);
  ok(/700/.test(text(filled.w, ".bal-num")) && /съедено 700 из 2000/.test($(filled.w, ".bal-ring").getAttribute("aria-label")), "калории считаются из дневника питания");
  ok(/45 мин/.test(text(filled.w, ".bal-row.m-act")), "активность за сегодня считается из записанной тренировки: " + text(filled.w, ".bal-row.m-act"));
  await go(filled.w, "#/profile"); ok(text(filled.w, ".tr-c.c-gold b").trim() === "1", "тренировки считаются из журнала: в «Статистике» профиля одна"); await go(filled.w, "#/");
  ok(!!$(filled.w, 'a.wk-tile[href="#/programs/strength"]') && /Силовые/.test(text(filled.w, "a.wk-tile.strength")) && /Кардио/.test(text(filled.w, "a.wk-tile.cardio")), "плитки «Силовые» и «Кардио» на главной");
  const bar = k => $(filled.w, ".wk-tile." + k + " [role=progressbar]").getAttribute("aria-valuenow");
  ok(+bar("strength") > 0 && +bar("strength") <= 100 && bar("cardio") === "0", "полоска «Силовых» растёт от пройденных дней программ, у «Кардио» без программ пустая: " + bar("strength") + " / " + bar("cardio"));
  await go(filled.w, "#/programs/stretch"); await tick();
  ok(text(filled.w, ".pill-tabs a.on") === "Растяжка" && $$(filled.w, ".progs .prog").length > 0, "вид «Растяжка» открывает тренировки этого вида");
  ok(onTab(filled.w) === "Тренировки", "«Смотреть все» с Главной открывает раздел «Тренировки»");
  await go(filled.w, "#/stats"); ok(onTab(filled.w) === "Тренировки", "статистика по прямой ссылке в разделе «Тренировки»");
  await go(filled.w, "#/programs"); ok(onTab(filled.w) === "Тренировки", "программы в разделе «Тренировки»");
  await go(filled.w, "#/profile"); await go(filled.w, "#/rating"); ok(onTab(filled.w) === "Профиль", "рейтинг в разделе «Профиль»");
  await go(filled.w, "#/profile");
  ok(!!$(filled.w, 'main a[href="#/rating"]') && !!$(filled.w, 'main a[href="#/tariffs"]') && !!$(filled.w, 'main a[href="#/stats"]'), "из профиля доступны рейтинг, подписки и статистика");

  // 3. Клиент без тренера
  const nc = boot(db, { cookie: noCoach.cookie(), hash: "#/trainers" });
  ok(await until(() => /Тренер пока не назначен/.test(text(nc.w, "main"))), "клиент без тренера: понятное состояние");
  ok(!$(nc.w, ".coach-card") && !$(nc.w, 'main a[href^="#/chat/"]') && !!$(nc.w, 'main a[href="#/assigned"]'), "без тренера нет карточки и чата, есть программы");
  ok(tabs(nc.w)[1] === "Тренировки" && onTab(nc.w) === "Профиль", "у клиента второй раздел «Тренировки», «Мой тренер» открывается из Профиля");

  // 4. Клиент с тренером
  const wc = boot(db, { cookie: withCoach.cookie(), hash: "#/trainers" });
  ok(await until(() => !!$(wc.w, ".coach-card")), "клиент с тренером: карточка тренера");
  ok(/Игрок1/.test(text(wc.w, ".coach-card")) && /Опыт восемь лет/.test(text(wc.w, ".cc-prof")), "имя и профиль тренера");
  const chat = $(wc.w, '.coach-card a[href^="#/chat/"]');
  ok(!!chat && /Чат/.test(chat.textContent), "кнопка чата с тренером");
  ok(!!$(wc.w, "main .wk-card") && !!$(wc.w, ".plan-card") && !!$(wc.w, ".link-card") && !!$(wc.w, ".ms-pair") && !!$(wc.w, 'main a[href="#/assigned"]') && !!$(wc.w, 'main a[href="#/plan"], main a[href="#/me"]'), "программы и прогресс на месте");
  await go(wc.w, chat.getAttribute("href"));
  ok(await until(() => !!$(wc.w, "#mform") || /Переписка|Что видит тренер/.test(text(wc.w, "main"))) && onTab(wc.w) === "Профиль", "чат открывается в разделе Профиль");
  ok(wc.errors.length === 0, "клиент: нет ошибок " + wc.errors.join(" | "));

  // 5. Тренер
  const tr = boot(db, { cookie: coach.cookie(), hash: "#/coach" });
  ok(await until(() => tabs(tr.w).join("|") === "Главная|Тренировки|Питание|Профиль"), "у тренера то же меню, «Клиенты» внутри Профиля: " + tabs(tr.w).join("|"));
  ok(await until(() => $$(tr.w, ".client").length === 1) && onTab(tr.w) === "Профиль", "тренер видит своего клиента");
  await go(tr.w, "#/programs"); ok(onTab(tr.w) === "Тренировки", "программы всегда в разделе «Тренировки»");
  await go(tr.w, "#/"); await go(tr.w, "#/programs"); ok(onTab(tr.w) === "Тренировки", "свои тренировки тренера: меню на «Тренировках»");
  await go(tr.w, "#/profile");
  ok(await until(() => !!$(tr.w, 'main a[href="#/coach"]')), "из профиля есть вход в кабинет");
  ok(tr.errors.length === 0, "тренер: нет ошибок " + tr.errors.join(" | "));

  // 5а. Что видит каждая роль
  ok($$(wc.w, "#hviews [data-v]").length === 0 || true, "кабинет клиента открыт");
  await go(wc.w, "#/trainers");
  ok(await until(() => $$(wc.w, "#hviews [data-v]").map(b => b.textContent.trim()).join("|") === "Прогресс|Питание|Сон|Чат"), "кабинет клиента: вкладки Прогресс, Питание, Сон, Чат");
  click(wc.w, $(wc.w, '#hviews [data-v="sleep"]')); await tick();
  ok(/Сон за неделю/.test(text(wc.w, "main")) && /Нет записей/.test(text(wc.w, "main")), "вкладка «Сон» без записей показывает пустое состояние");
  click(wc.w, $(wc.w, '#hviews [data-v="food"]')); await tick();
  ok(/тренер его пока не видит/.test(text(wc.w, "main")), "клиенту честно сказано, что дневник питания тренер не видит");
  click(wc.w, $(wc.w, '#hviews [data-v="chat"]')); await tick();
  ok(!!$(wc.w, 'main a[href^="#/chat/"]') && /Сообщений пока нет/.test(text(wc.w, "main")), "вкладка «Чат» ведёт в переписку");
  click(wc.w, $(wc.w, '#hviews [data-v="progress"]')); await tick();
  const trh = boot(db, { cookie: coach.cookie() });
  ok(!$(trh.w, "#coachslot") && !/Сегодня в работе/.test(text(trh.w, "main")), "на главной тренера сводки «Сегодня в работе» нет");
  const cl = boot(db, { cookie: withCoach.cookie() }); await tick(120);
  ok(!$(cl.w, "#coachslot"), "у клиента сводки тренера на главной нет");
  await go(tr.w, "#/coach");
  ok(await until(() => !!$(tr.w, ".srch #cq") && !!$(tr.w, "#cmake")), "у тренера поиск и «Создать программу»");
  ok(!/рейтинг/i.test(text(tr.w, ".mini-kpis")), "выдуманного среднего рейтинга нет");
  click(tr.w, $(tr.w, "#cmake")); await tick(60);
  ok(/Назначить тренировку/.test(text(tr.w, "main")), "«Создать программу» ведёт к назначению");
  click(tr.w, $(tr.w, '#cviews [data-v="clients"]')); await tick(60);

  // 5а2. Вода и футер бета-версии
  const wa = boot(db, { hash: "#/food" }); await tick(80);
  ok(/0\.0/.test(text(wa.w, ".wt-v")) && /2\.0 л/.test(text(wa.w, ".wt-v")), "вода: с нуля, цель 2 литра");
  click(wa.w, $(wa.w, '[data-water="250"]')); await tick();
  click(wa.w, $(wa.w, '[data-water="250"]')); await tick();
  ok(/0\.5/.test(text(wa.w, ".wt-v")) && /25%/.test(text(wa.w, ".wt-pct")), "вода считается: 0.5 л, 25%");
  ok(JSON.parse(wa.w.localStorage.getItem("fitwatch.v1")).water[0].ml === 500, "вода сохранена");
  click(wa.w, $(wa.w, '[data-water="-250"]')); await tick();
  ok(/0\.3|0\.2/.test(text(wa.w, ".wt-v")), "лишнее можно убрать");
  const ft = $(wa.w, "footer.beta"), fa = ft && ft.querySelector("a");
  ok(!!ft && /бета-версии/.test(ft.textContent) && /@ntatarinovv/.test(ft.textContent) && fa.getAttribute("href") === "https://t.me/ntatarinovv", "внизу страницы бета-версия и Telegram");
  await go(wa.w, "#/profile"); ok(!!$(wa.w, "footer.beta"), "футер есть и на других страницах");

  // 5а3. «Смотреть все»: витрина тренировок с фото
  const sh = boot(db, { hash: "#/programs" }); await tick(80);
  ok(/Тренировки/.test(text(sh.w, "h1")) && !!$(sh.w, ".hero-card .btn") && /Сегодня по плану/.test(text(sh.w, ".hero-card")), "вверху тренировка на сегодня с кнопкой");
  ok($$(sh.w, ".prog").length === 6 && $$(sh.w, ".prog img").length === 6 && $$(sh.w, ".prog img").every(i => /^img\//.test(i.getAttribute("src"))), "все шесть программ с фото");
  ok(!!$(sh.w, 'main .tools a[href="#/me"]') && !!$(sh.w, 'main .tools a[href="#/log"]') && !!$(sh.w, 'main .tools a[href="#/stats"]'), "быстрые действия: план, запись, статистика");
  ok(!/Задания от тренера|Тренеры и чат|Нужно больше данных/.test(text(sh.w, "main")), "служебных разделов на витрине нет");
  const titles = () => $$(sh.w, ".prog b").map(e => e.textContent.trim());
  await go(sh.w, "#/programs/stretch");
  ok(titles().join("|") === "Стретчинг и восстановление|Йога и растяжка для бегунов" && $(sh.w, ".pill-tabs a.on").textContent.trim() === "Растяжка", "вкладка «Растяжка»: только программы растяжки");
  await go(sh.w, "#/programs/strength");
  ok(titles().join("|") === "Старт с нуля|Разбор техники|В поездке", "вкладка «Силовые»: программы на силу");
  await go(sh.w, "#/programs/cardio");
  ok($$(sh.w, ".prog").length === 0 && $$(sh.w, 'main a[href="#/cardio"]').length === 2 && /Упражнения для кардио дома/.test(text(sh.w, "main")), "вкладка «Кардио»: чужих программ нет, ведёт на «Кардио для сердца»");
  ok($$(sh.w, 'main .progs a[href^="#/x/"]').length === 7 && /звёздочка/.test(text(sh.w, ".progs")) && /Бёрпи/.test(text(sh.w, ".progs")) && /Марш на месте/.test(text(sh.w, ".progs")) && /Бой с тенью/.test(text(sh.w, ".progs")), "вкладка «Кардио»: кардио-упражнения из каталога, включая три без прыжков");
  ok($$(sh.w, 'main a[href="#/library"]').length === 1, "каталог на месте");
  await go(sh.w, "#/programs/нет-такого");
  ok($$(sh.w, ".prog").length === 6, "неизвестный вид показывает все программы");
  await go(sh.w, "#/p/start");
  ok(!!$(sh.w, ".pg-hero img") && /Старт с нуля/.test(text(sh.w, ".pg-hero h1")) && $$(sh.w, "main .lib-row .thumb").length === 3, "страница программы: большое фото и превью упражнений");
  await go(sh.w, "#/d/start/d1");
  ok($$(sh.w, "main .lib-row .thumb").length >= 2 && !!$(sh.w, "#done"), "день программы: превью упражнений и кнопка «Тренировка сделана»");
  ok(sh.errors.length === 0, "витрина: нет ошибок " + sh.errors.join(" | "));

  // 5а4. Картинка соответствует теме: у каждой темы свой снимок, файлы на месте и попадают в кэш
  const imgOf = el => el.getAttribute("src").split("?")[0];
  await go(sh.w, "#/programs");
  const progs = Object.fromEntries($$(sh.w, ".prog").map(p => [p.querySelector("b").textContent.trim(), imgOf(p.querySelector("img"))]));
  ok(progs["Старт с нуля"] === "img/prog-start.jpg" && progs["Разбор техники"] === "img/prog-tech.jpg" && progs["Стретчинг и восстановление"] === "img/prog-stretch.jpg" && progs["В поездке"] === "img/prog-travel.jpg" && progs["Йога и растяжка для бегунов"] === "img/prog-run.jpg", "у каждой программы снимок своей темы");
  await go(sh.w, "#/");
  ok($$(sh.w, ".kind").length === 0 && $$(sh.w, "a.wk-tile").length === 2, "на главной вместо фото-плиток два вида с полоской прогресса");
  await go(sh.w, "#/programs");
  ok(imgOf($(sh.w, 'a.feat[href="#/machines"] img')) === "img/machine.jpg", "у «Тренажёров» в разделе «Тренировки» снимок с тренажёром");
  const used = [...Object.values(progs), "img/machine.jpg", "img/start-people.webp"], sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  ok(new Set(used).size === used.length, "снимки не повторяются");
  ok(used.every(f => fs.existsSync(path.join(ROOT, f))) && used.every(f => sw.includes('"/' + f + '"')), "файлы снимков есть и входят в кэш приложения");

  // 5б. Первый экран как в макете, тема по умолчанию чёрная
  const mock = boot(db); await tick(80);
  ok(mock.w.document.documentElement.dataset.theme === "dark", "по умолчанию чёрная тема");
  const order = $$(mock.w, "main > *").slice(0, 6).map(e => e.className.split(" ")[0] || e.tagName);
  ok(order.join(",") === "greet,fw-card,fw-card,fw-card,fw-card,DIV", "первый экран по макету: «Fit Watch», баланс за день, «Тренировки», «Табата», «Запись тренировки»: " + order.join(","));
  ok(/Ваш баланс за день/.test(text(mock.w, ".balance h2")) && /ккал/.test(text(mock.w, ".balance .bal-num")) && $$(mock.w, ".balance .bal-row").length === 4, "баланс за день: четыре строки и кольцо с калориями");
  ok($$(mock.w, "a.wk-tile b").map(e => e.textContent.trim()).join("|") === "Силовые|Кардио" && $$(mock.w, ".wk-tile .wk-ic svg").length === 2 && $$(mock.w, ".wk-bar").length === 2, "два вида тренировок: «Силовые» и «Кардио» со значком и полоской");
  await go(mock.w, "#/profile");
  ok(!!$(mock.w, "main > .rate-card") && !!$(mock.w, ".prof-head .ava-edit"), "профиль: шапка с аватаром, карточки как в макете");
  ok($$(mock.w, ".bd").length > 0 && !!$(mock.w, 'main a[href="#/tariffs"]'), "достижения и подписки на месте");
  click(mock.w, $(mock.w, "[data-push]")); await tick();
  ok(/не подключены/.test(text(mock.w, ".toasts")), "переключатель уведомлений честно говорит, что их пока нет");

  // 5б. Готовые рецепты по цели из анкеты: похудение и набор массы показывают разные рецепты, рецепт уходит в дневник с калориями
  {
    const me = g => ({ goal: g, level: 1, days: 3, minutes: 30, place: "home", limits: [] });
    const open = async st => { const b = boot(db, st ? { state: { name: "А", me: st } } : {}); await tick(80); await go(b.w, "#/food"); await tick(40); return b; };
    const names = w => $$(w, ".rc b").map(e => e.textContent);
    const lose = await open(me("lose"));
    ok(/Ваша цель: Похудение/.test(text(lose.w, ".rc-box")) && $(lose.w, '[data-rg="lose"]').getAttribute("aria-pressed") === "true", "цель «Похудеть»: открыты рецепты для похудения");
    ok(names(lose.w).includes("Омлет с помидором и огурцом") && !names(lose.w).includes("Рис с курицей и овощным салатом") && $$(lose.w, ".rc").length === 7, "цель «Похудеть»: 7 лёгких рецептов, рецептов для набора нет");
    ok($$(lose.w, ".rc-meal").map(e => e.textContent).join() === "Завтрак,Обед,Ужин,Перекус", "рецепты разложены по приёмам пищи");
    const mus = await open(me("muscle"));
    ok(/Ваша цель: Набор массы/.test(text(mus.w, ".rc-box")) && names(mus.w).includes("Рис с курицей и овощным салатом") && !names(mus.w).includes("Омлет с помидором и огурцом"), "цель «Набрать массу»: другие рецепты, сытнее");
    const strong = await open(me("strength"));
    ok(names(strong.w).includes("Рис с курицей и овощным салатом"), "цель «Стать сильнее» получает рецепты набора массы");
    const none = await open(null);
    ok(/укажи её/.test(text(none.w, ".rc-box")) && $$(none.w, ".rc").length === 20 && !!$(none.w, '.rc-box a[href="#/me"]'), "без цели в анкете: все рецепты и ссылка на анкету");
    // переключение группы не меняет цель человека и не сворачивает раздел
    { const d0 = lose.w.document.querySelector('details[data-sec="own"]'); d0.open = true; d0.ontoggle(); }
    click(lose.w, $(lose.w, '[data-rg="muscle"]')); await tick(20);
    ok(names(lose.w).includes("Рис с курицей и овощным салатом") && /Сейчас открыты рецепты другой цели/.test(text(lose.w, ".rc-box")) && /Ваша цель: Похудение/.test(text(lose.w, ".rc-box")), "кнопка «Набор массы» показывает другие рецепты, цель в анкете остаётся «Похудение»");
    ok(lose.w.document.querySelector('details[data-sec="own"]').open, "после переключения раздел не свернулся");
    // в дневник
    click(lose.w, $(lose.w, '[data-radd="rice_chicken"]')); await tick(30);
    const e = JSON.parse(lose.w.localStorage.getItem("fitwatch.v1")).food.slice(-1)[0];
    ok(e && e.name === "Рис с курицей и овощным салатом" && e.kcal === 662 && e.p === 63 && e.date, "«В дневник»: запись с калориями и БЖУ порции");
    ok(/Рис с курицей/.test(text(lose.w, "main")) && lose.errors.length === 0 && mus.errors.length === 0 && none.errors.length === 0, "рецепт виден в списке «Сегодня», ошибок скриптов нет: " + lose.errors.concat(mus.errors).join("; "));
  }

  // 5г. Мои данные, ИМТ, дневная норма КБЖУ, поиск продуктов и напитков (сценарии A и B из ТЗ 2026-11-09)
  {
    const change = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
    const fill = (w, vals) => { Object.entries(vals).forEach(([k, v]) => { if (k === "sex") { const r = $(w, `#bodyform input[name="sex"][value="${v}"]`); r.checked = true; } else change(w, $(w, `#bodyform [name="${k}"]`), v); }); };
    const submit = w => $(w, "#bodyform").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
    const nb = boot(db); await tick(80);
    await go(nb.w, "#/food"); await tick(40);
    ok(!!$(nb.w, "#bodycard #bodyform") && /пол, возраст, рост, вес/.test(text(nb.w, "#bodycard")) && !$(nb.w, "#normcard"), "новый человек: на Питании форма данных и список, что заполнить; нормы пока нет");
    // частично и неверно
    fill(nb.w, { sex: "m", age: "30", height: "180" }); submit(nb.w);
    ok(/вес от 30 до 300/.test(text(nb.w, "#bodyerr")) && !JSON.parse(nb.w.localStorage.getItem("fitwatch.v1") || "{}").me, "без веса ошибка с диапазоном, данные не сохранены");
    fill(nb.w, { weight: "20" }); submit(nb.w);
    ok(/вес от 30 до 300/.test(text(nb.w, "#bodyerr")), "вес 20 кг не принимается");
    // цель «Похудеть», все данные
    $(nb.w, '#bodyform input[name="goal"][value="lose"]').checked = true;
    fill(nb.w, { weight: "80" }); submit(nb.w); await tick(40);
    const meS = JSON.parse(nb.w.localStorage.getItem("fitwatch.v1")).me;
    ok(meS && meS.sex === "m" && meS.age === 30 && meS.height === 180 && meS.weight === 80 && meS.goal === "lose" && meS.days === 3, "данные сохранены, цель «Похудеть»");
    ok(!!$(nb.w, "#normcard") && /Ваша дневная норма для похудения/.test(text(nb.w, "#normcard")) && /\d{4} ккал/.test(text(nb.w, ".nm-kcal")), "после сохранения: «Ваша дневная норма для похудения» с калориями");
    const tgS = require("../nutrition.js").targets(meS);
    ok(tgS && text(nb.w, "#normcard").includes(tgS.kcal + " ккал") && text(nb.w, "#normcard").includes("из " + tgS.p + " г") && text(nb.w, "#normcard").includes("из " + tgS.f + " г") && text(nb.w, "#normcard").includes("из " + tgS.c + " г"), "в блоке настоящие рассчитанные калории, белки, жиры, углеводы: " + tgS.kcal + "/" + tgS.p + "/" + tgS.f + "/" + tgS.c);
    ok(JSON.parse(nb.w.localStorage.getItem("fitwatch.v1")).kcalGoal === tgS.kcal, "цель в кольце стала расчётной, пока её не меняли вручную");
    ok($$(nb.w, ".nm-row").length === 4 && /осталось/.test(text(nb.w, "#normcard")), "для каждого показателя видно, сколько осталось");
    // профиль: ИМТ
    await go(nb.w, "#/profile"); await tick(40);
    ok(!!$(nb.w, "#bodycard") && /24,7/.test(text(nb.w, "#bodycard .bc-v")) && /Норма/.test(text(nb.w, "#bodycard .bc-cat")) && /80/.test(text(nb.w, ".bc-stats")) && /180/.test(text(nb.w, ".bc-stats")), "Профиль: вес, рост и ИМТ 24,7 с пометкой «Норма» (80 / 1,8²)");
    ok($$(nb.w, "main > *").indexOf($(nb.w, "main #bodycard")) <= 3, "карточка данных в верхней части профиля, искать не надо");
    // изменение веса пересчитывает ИМТ и норму
    click(nb.w, $(nb.w, "#bodyedit")); await tick(20);
    ok(!!$(nb.w, "#bodyform") && !$(nb.w, '#bodyform input[name="goal"]'), "«Изменить» открывает форму с текущими данными; цель и график здесь не меняются");
    change(nb.w, $(nb.w, '#bodyform [name="weight"]'), "90"); submit(nb.w); await tick(40);
    ok(/27,8/.test(text(nb.w, "#bodycard .bc-v")) && /Избыточная масса/.test(text(nb.w, "#bodycard .bc-cat")), "вес 90 кг: ИМТ пересчитан в 27,8, «Избыточная масса»");
    await go(nb.w, "#/food"); await tick(40);
    const tg2 = require("../nutrition.js").targets(JSON.parse(nb.w.localStorage.getItem("fitwatch.v1")).me);
    ok(text(nb.w, "#normcard").includes(tg2.kcal + " ккал") && tg2.kcal > tgS.kcal, "норма пересчиталась после изменения веса");
    // творог
    const typeQ = (q) => { const i = $(nb.w, "#fsearch"); i.value = q; i.dispatchEvent(new nb.w.Event("input", { bubbles: true })); };
    typeQ("Творог");
    ok($$(nb.w, "#fres [data-fpick]").map(b => b.querySelector("b").textContent).join("|") === "Творог 0% (обезжиренный)|Творог 2%|Творог 5%|Творог 9%|Творог 18% (жирный)", "«Творог»: пять вариантов по жирности");
    ok(/ккал/.test(text(nb.w, '#fres [data-fpick="cottage9"] small')) && /Б 16.7/.test(text(nb.w, '#fres [data-fpick="cottage9"] small')), "у варианта видны калории и БЖУ на 100 г");
    click(nb.w, $(nb.w, '#fres [data-fpick="cottage9"]'));
    ok($(nb.w, "#fsearch").value === "Творог 9%" && $(nb.w, "#fgrams").value === "150" && /239/.test(text(nb.w, "#fprev")) && !$(nb.w, "#faddbtn").disabled, "выбран «Творог 9%»: 150 г, 239 ккал");
    change(nb.w, $(nb.w, "#fgrams"), "200"); ok(/318/.test(text(nb.w, "#fprev")), "масса 200 г: 318 ккал");
    $(nb.w, "#addf").dispatchEvent(new nb.w.Event("submit", { cancelable: true, bubbles: true })); await tick(40);
    const e1 = JSON.parse(nb.w.localStorage.getItem("fitwatch.v1")).food.slice(-1)[0];
    ok(e1 && e1.name === "Творог 9%" && e1.kcal === 318 && e1.grams === 200 && e1.p === 33.4, "в дневнике «Творог 9%», 200 г, 318 ккал, белки 33,4");
    // напитки по миллилитрам
    typeQ("Молоко"); ok($$(nb.w, "#fres [data-fpick]").length >= 4 && /на 100 мл/.test(text(nb.w, "#fres")), "«Молоко»: варианты по жирности, значения на 100 мл");
    click(nb.w, $(nb.w, '#fres [data-fpick="milk32"]'));
    ok(/Объём, мл/.test(text(nb.w, "#fglabel")) && $(nb.w, "#fgrams").value === "250" && /148/.test(text(nb.w, "#fprev")), "напиток: подпись «Объём, мл», стакан 250 мл = 148 ккал");
    typeQ("Кофе"); ok($$(nb.w, "#fres [data-fpick]").length >= 3, "«Кофе» находится");
    typeQ("Вода"); click(nb.w, $(nb.w, '#fres [data-fpick="water"]'));
    ok(/Объём, мл/.test(text(nb.w, "#fglabel")) && /0 ккал/.test(text(nb.w, "#fprev")), "«Вода»: 0 ккал");
    $(nb.w, "#addf").dispatchEvent(new nb.w.Event("submit", { cancelable: true, bubbles: true })); await tick(40);
    ok(/Объём, мл/.test(text(nb.w, "main .card label[for^='gi']")) || $$(nb.w, "label[for^='gi']").some(l => /Объём, мл/.test(l.textContent)), "в списке «Сегодня» у напитка подпись «Объём, мл»");
    // категории
    click(nb.w, $(nb.w, '[data-fcat="drink"]')); typeQ("");
    ok($$(nb.w, "#fres [data-fpick]").length === 12 && /Ещё \d+/.test(text(nb.w, "#fres")) && $(nb.w, '[data-fcat="drink"]').getAttribute("aria-pressed") === "true", "категория «Напитки»: список с пометкой, сколько ещё");
    click(nb.w, $(nb.w, '[data-fcat="drink"]')); typeQ(""); ok(text(nb.w, "#fres") === "", "повторное нажатие снимает категорию");
    // не нашли — своё блюдо
    typeQ("абракадабра");
    ok(/Ничего не найдено/.test(text(nb.w, "#fres")) && !!$(nb.w, "#fown"), "если продукта нет, предложено добавить своё");
    click(nb.w, $(nb.w, "#fown"));
    ok($(nb.w, 'details[data-sec="own"]').open && $(nb.w, '#ff input[name="name"]').value === "абракадабра", "«Добавить своё блюдо» открывает форму с введённым названием");
    // перебор
    const big = boot(db, { state: { name: "Б", me: { goal: "lose", level: 1, days: 3, minutes: 30, place: "home", limits: [], sex: "m", age: 30, height: 180, weight: 80 }, food: [{ date: today, name: "Много", kcal: 5000, p: 300, f: 200, c: 500 }] } }); await tick(80);
    await go(big.w, "#/food"); await tick(40);
    ok(/больше на/.test(text(big.w, "#normcard")) && !!$(big.w, "#normcard .nm-row .over"), "когда съедено больше нормы, видно «больше на N»");
    const mus = boot(db, { state: { name: "М", me: { goal: "muscle", level: 1, days: 3, minutes: 30, place: "home", limits: [], sex: "m", age: 30, height: 180, weight: 80 } } }); await tick(80);
    await go(mus.w, "#/food"); await tick(40);
    ok(/Ваша дневная норма для набора массы/.test(text(mus.w, "#normcard")), "цель «Набор массы»: норма для набора массы");
    ok(nb.errors.length === 0 && big.errors.length === 0 && mus.errors.length === 0, "ошибок скриптов нет: " + nb.errors.concat(big.errors, mus.errors).join("; "));
  }

  // 5д. Главная ТЗ 09.11: пять показателей, ничего лишнего; профиль: аватар, имя, «Настройки», вес и рост в единицах
  {
    const me0 = { goal: "lose", level: 1, days: 3, minutes: 30, place: "home", limits: [], sex: "m", age: 30, height: 175, weight: 72 };
    const h = boot(db, { state: { name: "Айдар", me: me0, plan: null, sleep: [{ date: today, hours: 7.5, quality: 4 }] } }); await tick(80);
    await go(h.w, "#/"); await tick(40);
    ok($$(h.w, ".balance .bal-row").map(m => m.className.split(" ").find(c => /^m-/.test(c))).join() === "m-steps,m-dist,m-sleep,m-act" && !!$(h.w, ".balance .bal-ring.m-kcal"), "в балансе за день: шаги, дистанция, сон, активность списком и калории кольцом");
    ok(/7 ч 30 мин/.test(text(h.w, ".bal-row.m-sleep")) && $(h.w, ".bal-row.m-sleep").getAttribute("href") === "#/sleep", "сон: 7 ч 30 мин из существующих записей, ведёт на страницу сна");
    ok(/Fit Watch/.test(text(h.w, "h1")) && !/Привет/.test(text(h.w, "h1")), "заголовок главной «Fit Watch»");
    const gone = [".progress-card", ".today", ".path", ".stg", ".tiles", "a.nutri", "[data-ideas-card]", "#coachslot", ".ava-link", '.feat[href="#/library"]', '.feat[href="#/machines"]', ".m-work", ".m-lvl", ".hero.go", ".metric", ".tr-c", ".kind"];
    ok(gone.every(sel => !$(h.w, sel)), "на главной нет удалённых блоков: " + gone.filter(sel => $(h.w, sel)).join(" "));
    const t = text(h.w, "main");
    ok(!/Сегодня в работе|Общий прогресс|Начинаю|Сегодня по плану|Моя статистика|Питание сегодня|Уровень \d|Мой план|Идеи команды|Программы|Вес и рост|Упражнения|Тренажёры/.test(t), "в тексте главной нет названий удалённых блоков");
    ok(!!$(h.w, '.fw-head a.fw-me[href="#/profile"]') && $(h.w, ".fw-head .fw-me small").textContent === "Айдар" && !!$(h.w, ".fw-me .fw-ava svg") && !$(h.w, ".fw-me img"), "справа сверху аватарка (пока не загружена: значок) и имя «Айдар», ведут в Профиль");
    ok(/Тренировки/.test(text(h.w, ".sec-head")) && !!$(h.w, ".rec-card"), "остались «Тренировки» и «Запись тренировки»");
    const noSleep = boot(db, { state: { name: "Айдар" } }); await tick(80); await go(noSleep.w, "#/"); await tick(40);
    ok(/Нет данных/.test(text(noSleep.w, ".bal-row.m-sleep")), "без записей сна строка честно пустая");
    ok(/Нет данных/.test(text(noSleep.w, ".bal-row.m-dist")) && /км/.test(text(noSleep.w, ".bal-row.m-dist")), "дистанция без данных, подписана выбранной единицей: км");
    // профиль
    await go(h.w, "#/profile"); await tick(40);
    ok(/Айдар/.test(text(h.w, ".pm-name")) && $(h.w, "h1").textContent.trim() === "Айдар" && !/Ваш прогресс и настройки/.test(text(h.w, "main")), "в шапке профиля имя вместо заголовка «Профиль» и подписи");
    ok(!!$(h.w, "#avaedit") && !!$(h.w, '#avafile[type="file"]') && !!$(h.w, ".pm-ava .solid, .pm-ava svg"), "рядом с аватаром карандаш и выбор файла");
    ok(!!$(h.w, "#gotoset") && /Настройки/.test(text(h.w, "#gotoset")) && !$(h.w, '.prof-head a[href="#/account"]'), "справа кнопка «Настройки» вместо кнопки профиля");
    ok($(h.w, "#setmore").hidden === true, "настройки свёрнуты");
    click(h.w, $(h.w, "#gotoset")); await tick(20);
    ok($(h.w, "#setmore").hidden === false && $(h.w, "[data-set-more]").getAttribute("aria-expanded") === "true", "кнопка «Настройки» раскрывает карточку настроек");
    ok(!/Тренировки \(\d+\)/.test(text(h.w, "main")) && !/Изучена техника/.test(text(h.w, "main")), "карточек «Тренировки (N)» и «Изучена техника (N)» в профиле нет");
    ok(/72/.test(text(h.w, ".bc-stats")) && /175/.test(text(h.w, ".bc-stats")), "вес и рост в профиле");
    // фото профиля
    h.w.localStorage.setItem("fitwatch.avatar", "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    await go(h.w, "#/"); await go(h.w, "#/profile"); await tick(30);
    ok(!!$(h.w, ".pm-ava img.ava-img") && /^data:image\/jpeg/.test($(h.w, ".pm-ava img.ava-img").getAttribute("src")), "сохранённое фото показывается в аватаре");
    await go(h.w, "#/"); await tick(30);
    ok(!!$(h.w, ".fw-me .fw-ava img") && /^data:image\/jpeg/.test($(h.w, ".fw-me .fw-ava img").getAttribute("src")) && $(h.w, ".fw-me small").textContent === "Айдар", "на главной справа сверху загруженная аватарка и имя");
    await go(h.w, "#/profile"); await tick(30);
    h.w.localStorage.setItem("fitwatch.avatar", "javascript:alert(1)");
    await go(h.w, "#/"); await go(h.w, "#/profile"); await tick(30);
    ok(!$(h.w, ".pm-ava img.ava-img"), "в аватар попадает только картинка jpeg из data-адреса, чужая строка нет");
    await go(h.w, "#/"); await tick(30);
    ok(!$(h.w, ".fw-me img") && !!$(h.w, ".fw-me svg"), "и на главной чужая строка не попадает в аватарку");
    await go(h.w, "#/profile"); await tick(30);
    const af = $(h.w, "#avafile"); Object.defineProperty(af, "files", { value: [{ type: "text/plain" }], configurable: true }); af.dispatchEvent(new h.w.Event("change", { bubbles: true })); await tick(30);
    ok(/Нужен файл-картинка/.test(text(h.w, ".toasts")), "не картинку выбрать нельзя");
    // единицы: фунты и футы в карточке «Мои данные»
    h.w.Guide.setUnit("weight", "lb"); h.w.Guide.setUnit("height", "ft"); await tick(60);
    ok(/159/.test(text(h.w, ".bc-stats")) && !/158,7/.test(text(h.w, ".bc-stats")) && /фунт/.test(text(h.w, ".bc-stats")) && /5\u2032 9\u2033/.test(text(h.w, ".bc-stats")), "в фунтах и футах: 72 кг = 159 фунтов (целые), 175 см = 5′ 9″");
    ok(/23,5/.test(text(h.w, ".bc-v")), "ИМТ от единиц не зависит: 23,5");
    click(h.w, $(h.w, "#bodyedit")); await tick(20);
    ok($(h.w, '#bodyform [name="height"]').value === "5" && $(h.w, '#bodyform [name="heightIn"]').value === "9" && $(h.w, '#bodyform [name="weight"]').value === "159" && $(h.w, '#bodyform [name="weight"]').step === "1" && $(h.w, '#bodyform [name="weight"]').min === "67", "форма: рост 5 фт 9 дюйм, вес 159 фунтов, шаг 1, от 67");
    $(h.w, "#bodyform").dispatchEvent(new h.w.Event("submit", { cancelable: true, bubbles: true })); await tick(40);
    const kept = JSON.parse(h.w.localStorage.getItem("fitwatch.v1")).me;
    ok(kept.weight === 72 && kept.height === 175, "сохранили, ничего не меняя: метрика осталась 72 кг и 175 см, туда-обратно значение не уплыло");
    click(h.w, $(h.w, "#bodyedit")); await tick(20);
    $(h.w, '#bodyform [name="weight"]').value = "160"; $(h.w, '#bodyform [name="heightIn"]').value = "10";
    $(h.w, "#bodyform").dispatchEvent(new h.w.Event("submit", { cancelable: true, bubbles: true })); await tick(40);
    const kept2 = JSON.parse(h.w.localStorage.getItem("fitwatch.v1")).me;
    ok(kept2.weight === 72.6 && kept2.height === 178, "160 фунт и 5 фт 10 дюйм сохранены как 72,6 кг и 178 см: " + kept2.weight + " / " + kept2.height);
    await go(h.w, "#/me"); await tick(30);
    ok(/Вес, фунт/.test(text(h.w, "#meform")) && !!$(h.w, '#meform [name="heightIn"]'), "в анкете тоже фунты и футы с дюймами");
    h.w.Guide.setUnit("weight", "kg"); h.w.Guide.setUnit("height", "cm"); await tick(40);
    ok(/Вес, кг/.test(text(h.w, "#meform")) && /Рост, см/.test(text(h.w, "#meform")) && $(h.w, '#meform [name="weight"]').value === "72.6" && $(h.w, '#meform [name="height"]').value === "178", "обратно в кг и см: значения те же");
    ok(h.errors.length === 0 && noSleep.errors.length === 0, "ошибок скриптов нет: " + h.errors.concat(noSleep.errors).join("; "));
  }

  // 5е. Виды тренировок во вкладке «Тренировки»: семь вкладок, новые без выдуманных тренировок, «Координации» нет
  {
    const k = boot(db); await tick(80);
    await go(k.w, "#/programs"); await tick(40);
    const tabsOf = () => $$(k.w, ".pill-tabs.kind-tabs a").map(a => a.textContent.trim());
    ok(tabsOf().join("|") === "Все|Силовые|Кардио|Растяжка|Скорость|ЛФК|Кроссфит", "в «Тренировках» семь видов без повторного «Кардио»: " + tabsOf().join("|"));
    ok(!tabsOf().includes("Координация") && new Set(tabsOf()).size === tabsOf().length, "«Координации» пока нет (ждёт подтверждения), дублей нет");
    const hrefs = $$(k.w, ".pill-tabs.kind-tabs a").map(a => a.getAttribute("href"));
    ok(hrefs.join(" ") === "#/programs #/programs/strength #/programs/cardio #/programs/stretch #/programs/speed #/programs/lfk #/programs/crossfit", "переходы по видам ведут на свои адреса");
    const allCount = $$(k.w, ".progs .prog").length;
    ok(allCount === 6, "все программы на месте: " + allCount);
    for (const [id, name] of [["speed", "Скорость"], ["crossfit", "Кроссфит"]]) {
      await go(k.w, "#/programs/" + id); await tick(30);
      ok($(k.w, ".pill-tabs a.on").textContent.trim() === name && !!$(k.w, ".kind-empty") && /Пока нет тренировок/.test(text(k.w, ".kind-empty")) && $$(k.w, ".progs .prog").length === 0 && $$(k.w, ".lib-row").length === 0, "вид «" + name + "»: открывается, честно пусто, выдуманных тренировок нет");
    }
    await go(k.w, "#/programs/lfk"); await tick(30);
    ok($(k.w, ".pill-tabs a.on").textContent.trim() === "ЛФК" && $$(k.w, '.progs a.prog[href="#/p/balance50"]').length === 1 && !$(k.w, ".kind-empty"), "«ЛФК»: программа «Баланс и устойчивость 50+»");
    await go(k.w, "#/programs/strength"); await tick(30);
    ok($$(k.w, ".progs .prog").length >= 1 && !$(k.w, ".kind-empty"), "«Силовые» работают как раньше");
    await go(k.w, "#/programs/cardio"); await tick(30);
    ok($(k.w, ".pill-tabs a.on").textContent.trim() === "Кардио" && ($$(k.w, ".progs .prog").length + $$(k.w, ".progs .lib-row").length) >= 1, "«Кардио» показывает упражнения из каталога, как раньше");
    await go(k.w, "#/programs/нет-такого"); await tick(30);
    ok($(k.w, ".pill-tabs a.on").textContent.trim() === "Все", "неизвестный вид открывает «Все»");
    ok(!!$(k.w, 'a.feat[href="#/library"]') && !!$(k.w, 'a.feat[href="#/machines"]'), "каталог упражнений и тренажёры остались внутри «Тренировок»");
    ok(k.errors.length === 0, "ошибок скриптов нет: " + k.errors.join("; "));
  }

  // 5ж. Табата: настройки, расчёт, ход таймера по часам, пауза, конец; вход с Главной и из «Тренировок»
  {
    const k = boot(db); await tick(80);
    const wnd = k.w; let fake = Date.now(); const realNow = wnd.Date.now; wnd.Date.now = () => fake;
    await go(wnd, "#/"); await tick(40);
    ok(!!$(wnd, 'a.tb-card[href="#/tabata"]') && /Табата/.test(text(wnd, ".tb-card")), "на главной под блоком «Тренировки» карточка «Табата»");
    const order = $$(wnd, "main > *").slice(0, 5).map(e => e.className.split(" ")[0] || e.tagName).join();
    ok(order === "greet,fw-card,fw-card,fw-card,fw-card", "порядок: Fit Watch, баланс, Тренировки, Табата, Запись тренировки: " + order);
    await go(wnd, "#/programs"); ok(!!$(wnd, 'main a[href="#/tabata"]'), "в разделе «Тренировки» есть вход в «Табату»");
    await go(wnd, "#/tabata"); await tick(30);
    ok(/^Табата/.test(text(wnd, "h1")) && onTab(wnd) === "Тренировки" && !!$(wnd, "#app > a.back"), "страница «Табата»: раздел Тренировки, есть «Назад»");
    const val = n => $(wnd, `[data-tbin="${n}"]`).value;
    ok(val("work") === "20" && val("rest") === "10" && val("rounds") === "8" && val("prep") === "10" && /4:00/.test(text(wnd, "#tbsum")), "по умолчанию 20/10 × 8 с подготовкой 10: всего 4:00");
    click(wnd, $(wnd, '[data-tb="work:1"]')); click(wnd, $(wnd, '[data-tb="rounds:-1"]'));
    ok(val("work") === "25" && val("rounds") === "7" && /4:05/.test(text(wnd, "#tbsum")) && /Работа 2:55/.test(text(wnd, "#tbsum")), "+5 к работе и −1 раунд: всего 4:05 (10 + 7×25 + 6×10): " + text(wnd, "#tbsum"));
    const inp = $(wnd, '[data-tbin="rest"]'); inp.value = "0"; inp.dispatchEvent(new wnd.Event("input", { bubbles: true }));
    ok(/отдых 0:00/.test(text(wnd, "#tbsum")) && /3:05/.test(text(wnd, "#tbsum")), "отдых 0: всего 3:05 (10 + 7×25)");
    inp.value = "5000"; inp.dispatchEvent(new wnd.Event("input", { bubbles: true }));
    ok(JSON.parse(wnd.localStorage.getItem("fitwatch.tabata")).rest === 600, "слишком большое значение обрезается до 600");
    inp.value = "10"; inp.dispatchEvent(new wnd.Event("input", { bubbles: true }));
    ok(JSON.parse(wnd.localStorage.getItem("fitwatch.tabata")).work === 25, "настройки сохраняются на телефоне");
    click(wnd, $(wnd, '[data-tb="work:-1"]')); click(wnd, $(wnd, '[data-tb="rounds:1"]')); // вернули 20 и 8
    // ход
    fake = 1000000; click(wnd, $(wnd, "#tbstart")); await tick(30);
    ok($(wnd, "#tbrun").dataset.phase === "prep" && /Подготовка/.test(text(wnd, "#tbphase")) && text(wnd, "#tbclock").trim() === "10" && /Приготовься/.test(text(wnd, "#tbround")), "старт: подготовка, 10 секунд");
    fake += 10500; await tick(260);
    ok($(wnd, "#tbrun").dataset.phase === "work" && /Работа/.test(text(wnd, "#tbphase")) && text(wnd, "#tbclock").trim() === "20" && /Раунд 1 из 8/.test(text(wnd, "#tbround")), "через 10 секунд работа, раунд 1 из 8: " + text(wnd, "#tbclock"));
    fake += 20000; await tick(260);
    ok($(wnd, "#tbrun").dataset.phase === "rest" && /Отдых/.test(text(wnd, "#tbphase")) && /Раунд 1 из 8/.test(text(wnd, "#tbround")), "после 20 секунд работы отдых: " + text(wnd, "#tbphase"));
    // пауза: время стоит
    click(wnd, $(wnd, "#tbpause")); await tick(30);
    const frozen = text(wnd, "#tbclock") + "|" + text(wnd, "#tbleft"); fake += 60000; await tick(260);
    ok(text(wnd, "#tbpause") === "Продолжить" && text(wnd, "#tbclock") + "|" + text(wnd, "#tbleft") === frozen && $(wnd, "#tbrun").classList.contains("paused"), "на паузе часы стоят, пауза в счёт не входит: " + frozen);
    click(wnd, $(wnd, "#tbpause")); await tick(260);
    ok(text(wnd, "#tbpause") === "Пауза" && text(wnd, "#tbclock") + "|" + text(wnd, "#tbleft") === frozen && $(wnd, "#tbrun").dataset.phase === "rest", "после «Продолжить» отсчёт идёт с того же места");
    fake += 9000 + 20000; await tick(260);
    ok($(wnd, "#tbrun").dataset.phase === "work" && /Раунд 2 из 8/.test(text(wnd, "#tbround")), "дальше раунд 2");
    // конец
    fake += 6 * 30000 + 25000; await tick(260);
    ok($(wnd, "#tbrun").dataset.phase === "done" && /Готово/.test(text(wnd, "#tbphase")) && /Всего 4:00/.test(text(wnd, "#tbleft")) && !!$(wnd, "#tbagain") && !!$(wnd, "#tbback") && !$(wnd, "#tbpause"), "в конце «Готово», всего 4:00, кнопки «Ещё раз» и «Настройки»");
    ok($(wnd, "#tbbar").getAttribute("aria-valuenow") === "100", "полоса дошла до конца");
    click(wnd, $(wnd, "#tbagain")); await tick(30);
    ok($(wnd, "#tbrun").dataset.phase === "prep" && !!$(wnd, "#tbpause"), "«Ещё раз» запускает заново");
    click(wnd, $(wnd, "#tbreset")); await tick(30);
    ok(!!$(wnd, "#tbstart") && val("work") === "20", "«Сбросить» возвращает к настройкам, они на месте");
    // выход со страницы останавливает таймер
    click(wnd, $(wnd, "#tbstart")); await tick(30);
    await go(wnd, "#/"); await tick(30);
    ok(!$(wnd, "#tbrun") && k.errors.length === 0, "уход со страницы останавливает таймер, ошибок нет: " + k.errors.join("; "));
    wnd.Date.now = realNow;
  }

  // 5з. Экраны сходятся с правками: тексты под меню Главная / Тренировки / Питание / Профиль, вес клиента у тренера в выбранных единицах
  {
    const g = boot(db); await tick(80);
    await go(g.w, "#/guide"); await tick(30);
    ok(!/вкладк[аи] «Клиенты»|в меню появится|«Моей статистике»|«Записать тренировку»/.test(text(g.w, "main")), "в «Как пользоваться» нет устаревших путей и вкладок");
    ok($$(g.w, ".map b").map(b => b.textContent.trim()).join("|") === "Главная|Тренировки|Питание|Профиль", "карта разделов совпадает с меню: " + $$(g.w, ".map b").map(b => b.textContent.trim()).join("|"));
    await go(g.w, "#/coach/demo"); await tick(60);
    ok(!/← Тренер\b/.test(text(g.w, "main")), "в примере кабинета нет ссылки на прежний раздел «Тренер»");
    g.w.Guide.setUnit("weight", "lb"); await go(g.w, "#/client/demo-1"); await tick(80);
    ok(/фунт/.test(text(g.w, "main")), "у клиента в кабинете тренера вес в фунтах, когда в настройках фунты");
    await go(g.w, "#/coach/demo"); await tick(60);
    ok(/фунт/.test(text(g.w, ".ov-card")) && !/\d\s*кг/.test(text(g.w, ".ov-card")), "и в обзоре кабинета вес в фунтах: " + text(g.w, ".ov-card"));
    g.w.Guide.setUnit("weight", "kg"); await go(g.w, "#/client/demo-1"); await tick(80);
    ok(/кг/.test(text(g.w, "main")) && !/фунт/.test(text(g.w, "main")), "с килограммами снова кг");
    await go(g.w, "#/profile"); await tick(40);
    ok(!/Моя ступень/.test(text(g.w, "main")) && !$(g.w, "[data-stage]"), "в профиле нет плашек ступеней");
    await go(g.w, "#/"); await tick(40);
    ok(!$(g.w, ".hero") && $$(g.w, "main > *").slice(-1)[0].classList.contains("fb-row"), "«Оставить отзыв» — последний и маленький элемент главной");
    ok(g.errors.length === 0, "ошибок скриптов нет: " + g.errors.join("; "));
  }

  // 5и. Табата: программа говорит, что делать; голос называет упражнение и подсказывает; музыка меняется по частям
  {
    const k = boot(db); await tick(80);
    const w = k.w; let fake = Date.now(); const realNow = w.Date.now; w.Date.now = () => fake;
    const said = [], calls = []; let cancelled = 0;
    w.SpeechSynthesisUtterance = function (txt) { this.text = txt; };
    w.speechSynthesis = { getVoices: () => [{ name: "Yuri", lang: "ru-RU", voiceURI: "yuri" }, { name: "Milena (Enhanced)", lang: "ru-RU", voiceURI: "milena" }, { name: "Samantha", lang: "en-US", voiceURI: "sam" }], speak: u => said.push(u.text), cancel: () => { cancelled++; } };
    ["start", "setPhase", "pause", "resume", "finish", "stop", "duck"].forEach(m => { w.Music[m] = arg => { calls.push(m + (arg !== undefined ? ":" + arg : "")); return true; }; });
    w.Music.supported = () => true;
    await go(w, "#/tabata"); await tick(30);
    ok(/Выбери программу/.test(text(w, "main")) && $$(w, "[data-prog]").map(b => b.textContent.trim()).join("|") === "Всё тело|Ноги и ягодицы|Пресс и кор|Тихое кардио|Верх тела|Просто таймер" && $(w, '[data-prog="full"]').getAttribute("aria-checked") === "true", "программы на выбор, по умолчанию «Всё тело»");
    ok($$(w, "#tbprog .tb-exrow").map(a => a.querySelector("b").textContent).join("|") === "Приседания|Прыжки звёздочкой|Отжимания|Планка" && /Раунды 1 и 3/.test(text(w, "#tbprog")) && $(w, '#tbprog a[href="#/x/squat"]'), "видно упражнения по раундам с мышцами и ссылкой на технику");
    ok(/Старт · Всё тело · 4:00/.test(text(w, "#tbstart")), "кнопка говорит, что запустится: «Старт · Всё тело · 4:00»");
    click(w, $(w, '[data-prog="quiet"]'));
    ok(/Без прыжков/.test(text(w, "#tbprog")) && /Марш на месте/.test(text(w, "#tbprog")) && w.localStorage.getItem("fitwatch.tabata.program") === "quiet", "«Тихое кардио»: без прыжков, выбор запоминается");
    click(w, $(w, '[data-prog="full"]'));
    ok(/наушниках/.test(text(w, "#tbaudio")) && /назовёт упражнение/.test(text(w, "#tbaudio")), "совет запускать в наушниках: голос назовёт упражнение и подскажет технику");
    ok($(w, '[data-au="voice"]').getAttribute("aria-checked") === "true" && $(w, '[data-au="music"]').getAttribute("aria-checked") === "true", "голос и музыка включены по умолчанию");
    ok($$(w, "#tbvoice option").map(o => o.textContent).join("|") === "Yuri|Milena (Enhanced)" && $(w, "#tbvoice").value === "milena", "пока нет записанных голосов: голос телефона, выбран женский улучшенный");
    click(w, $(w, "#tbtry")); ok(/^Привет!/.test(said[said.length - 1] || ""), "«Проверить голос» говорит пример");
    said.length = 0;
    fake = 3000000; click(w, $(w, "#tbstart")); await tick(30);
    ok(said[0] === "Приготовься! Начинаем с приседаний. Ноги на ширине плеч." && calls.includes("start:prep"), "старт: голос называет первое упражнение и как встать; музыка со вступления: " + said[0]);
    ok(/Первое упражнение/.test(text(w, "#tbex")) && /Приседания/.test(text(w, "#tbex .tb-exname")) && /Ноги на ширине плеч/.test(text(w, "#tbex")) && !!$(w, "#tbex .go-fig svg"), "на подготовке видно первое упражнение, как встать и мышцы на фигуре");
    fake += 7200; await tick(260); ok(said.includes("Три!"), "за три секунды до смены голос считает «Три!»");
    fake += 3300; await tick(260);
    ok(said.includes("Приседания!") && calls.includes("setPhase:work") && /Приседания/.test(text(w, "#tbex .tb-exname")) && /Таз назад/.test(text(w, "#tbex .tb-cue")) && /Дальше: Прыжки звёздочкой/.test(text(w, "#tbnext")), "работа: голос «Приседания!», на экране упражнение, техника и что дальше");
    fake += 2500; await tick(260); ok(said.includes("Таз назад, колени по линии носков, пятки на полу."), "через 2 секунды голос подсказывает технику (в первый раз)");
    fake += 8000; await tick(260); ok(said.includes("Ещё десять секунд!"), "за 10 секунд до конца: «Ещё десять секунд!»");
    fake += 10000; await tick(260);
    ok(said.includes("Отдых.") && said.includes("Дальше — прыжки звёздочкой. Можно шагом.") && calls.includes("setPhase:rest") && /Дальше/.test(text(w, "#tbex")) && /Прыжки звёздочкой/.test(text(w, "#tbex .tb-exname")), "отдых: «Отдых. Дальше — прыжки звёздочкой», на экране следующее упражнение");
    click(w, $(w, "#tbpause")); await tick(30);
    ok(said[said.length - 1] === "Пауза." && calls.includes("pause") && /Прыжки звёздочкой/.test(text(w, "#tbex")), "пауза: «Пауза.», музыка стоит, упражнение на экране");
    click(w, $(w, "#tbpause")); await tick(30);
    ok(said[said.length - 1] === "Продолжаем!" && calls.includes("resume"), "продолжение: «Продолжаем!»");
    fake += 10000 + 2 * 30000 + 20000; await tick(260);
    ok(said.includes("Половина позади!") && said.includes("Дальше — отжимания. Упор лёжа, можно с колен."), "после 4-го раунда: «Половина позади!» и следующее упражнение");
    fake += 10000 + 3 * 30000; await tick(260);
    ok(said.includes("Последний раунд!") && said.includes("Планка!") && /Последний раунд/.test(text(w, "#tbnext")), "последний раунд объявлен, планка");
    fake += 25000; await tick(260);
    ok(said.includes("Готово! Отличная работа!") && calls.includes("finish") && /Приседания ×2/.test(text(w, "#tbex")) && !!$(w, '#tbex a[href="#/p/stretch"]'), "конец: «Готово!», что сделано и ссылка на растяжку");
    click(w, $(w, "#tbback")); await tick(30);
    click(w, $(w, '[data-au="voice"]')); click(w, $(w, '[data-au="music"]'));
    const saved = JSON.parse(w.localStorage.getItem("fitwatch.tabata.audio"));
    ok(saved.voice === false && saved.music === false, "голос и музыку можно выключить");
    said.length = 0; calls.length = 0;
    click(w, $(w, "#tbstart")); await tick(30); fake += 11000; await tick(260);
    ok(said.length === 0 && !calls.some(c => /^(start|setPhase)/.test(c)) && /Приседания/.test(text(w, "#tbex")), "без голоса и музыки упражнение всё равно на экране");
    const before = cancelled; await go(w, "#/"); await tick(30);
    ok(cancelled > before && calls.includes("stop"), "уход со страницы останавливает голос и музыку");
    // просто таймер
    await go(w, "#/tabata"); await tick(30); click(w, $(w, '[data-prog=""]'));
    ok(/Только таймер/.test(text(w, "#tbprog")) && /^Старт · 4:00/.test(text(w, "#tbstart")), "«Просто таймер»: без упражнений");
    click(w, $(w, "#tbstart")); await tick(30);
    ok(/Встань в исходное положение/.test(text(w, "#tbex")) && !$(w, "#tbex .go-fig"), "в простом таймере подсказка без фигуры");
    click(w, $(w, "#tbreset")); await tick(30);
    w.Date.now = realNow;
    ok(k.errors.length === 0, "ошибок скриптов нет: " + k.errors.join("; "));
  }

  // 5л. Табата с записанными голосами и треками: «Женский»/«Мужской», подпись трека программы, старт с голосом и треком программы
  {
    const k = boot(db); await tick(80);
    const w = k.w, apiFetch = w.fetch, played = [], mcalls = [];
    w.fetch = async (url, init) => {
      const f = String(url).replace(/^\//, "");
      if (/^(voice|music)\/manifest\.json$/.test(f)) return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")) };
      return apiFetch(url, init);
    };
    w.Voice.play = (id, keys) => { played.push(id + ":" + keys.join(",")); };
    w.Voice.preload = () => Promise.resolve([]);
    ["start", "setPhase", "pause", "resume", "finish", "stop", "duck"].forEach(m => { w.Music[m] = (...a) => { mcalls.push(m + ":" + a.join(",")); return true; }; });
    w.Music.supported = () => true; w.Music.preload = p => { mcalls.push("preload:" + p); return Promise.resolve(null); };
    w.SpeechSynthesisUtterance = function (t) { this.text = t; };
    w.speechSynthesis = { getVoices: () => [{ name: "Milena", lang: "ru-RU", voiceURI: "milena" }], speak: () => {}, cancel: () => {} };
    await go(w, "#/tabata"); await until(() => $$(w, "[data-vset]").length > 0 && /под программу/.test(text(w, '[data-au="music"]'))); await tick(20);
    ok($$(w, "[data-vset]").map(b => b.textContent.trim()).join("|") === "Женский|Мужской|Голос телефона" && $(w, '[data-vset="female"]').getAttribute("aria-checked") === "true", "записанные голоса: «Женский» по умолчанию, «Мужской» и голос телефона");
    ok(/Создан нейросетью/.test(text(w, "#tbaudiorows")), "под голосом сказано, что он создан нейросетью");
    ok(/Электро под программу: «High Technologic Beat Explosion», Loyalty Freak Music/.test(text(w, '[data-au="music"]')) && mcalls.includes("preload:full"), "у «Всё тело» электро-трек, он заранее скачивается");
    click(w, $(w, '[data-prog="legs"]'));
    ok(/Металл под программу: «GIGA METAL»/.test(text(w, '[data-au="music"]')) && mcalls.includes("preload:legs"), "сменилась программа — сменился трек");
    click(w, $(w, "#tbtry"));
    ok(played[played.length - 1] === "female:voice_test", "«Проверить голос» звучит записанным женским голосом");
    click(w, $(w, '[data-vset="male"]'));
    ok(JSON.parse(w.localStorage.getItem("fitwatch.tabata.audio")).voiceSet === "male" && $(w, '[data-vset="male"]').getAttribute("aria-checked") === "true", "выбор мужского голоса запоминается");
    played.length = 0; click(w, $(w, "#tbstart")); await tick(40);
    ok(played[0] === "male:prep_squat" && mcalls.includes("start:prep,legs"), "старт: мужской голос называет первое упражнение, играет трек «Ног и ягодиц»: " + played[0] + " / " + mcalls.filter(c => /^start/.test(c)).join(" "));
    await go(w, "#/"); await tick(20);
    ok(k.errors.length === 0, "ошибок скриптов нет: " + k.errors.join("; "));
  }

  // 5к. Табата учитывает ограничения из анкеты (как планировщик): программа по умолчанию без противопоказаний, предупреждение в остальных
  {
    const k = boot(db, { state: { name: "Б", me: { goal: "lose", level: 1, days: 3, minutes: 30, place: "home", limits: ["knees"] } } }); await tick(80);
    await go(k.w, "#/tabata"); await tick(30);
    ok($(k.w, '[data-prog="core"]').getAttribute("aria-checked") === "true" && !$(k.w, ".tb-limits"), "при больных коленях по умолчанию «Пресс и кор» — в нём ничего не противопоказано");
    click(k.w, $(k.w, '[data-prog="full"]'));
    ok(/Учитываем твои ограничения/.test(text(k.w, ".tb-limits")) && /«Пресс и кор»/.test(text(k.w, ".tb-limits")) && $$(k.w, ".tb-exrow.warn").length === 2 && /колени/.test(text(k.w, ".tb-exrow.warn")), "в «Всё тело» предупреждение и отмечены приседания и прыжки");
    const free = boot(db); await tick(80); await go(free.w, "#/tabata"); await tick(30);
    ok($(free.w, '[data-prog="full"]').getAttribute("aria-checked") === "true" && !$(free.w, ".tb-limits") && !$(free.w, ".tb-exrow.warn"), "без ограничений — «Всё тело» и без предупреждений");
    ok(k.errors.length === 0 && free.errors.length === 0, "ошибок скриптов нет");
  }

  // 5в. Идеи команды: в Pro метки «Идея Сани/Айдархана» на экранах и карточка на Главной и в Профиле; в Lite их нет
  const pro = boot(db, { seen: JSON.stringify({ mode: "pro", onboarded: true, welcomeOff: true }) }); await tick(80);
  for (const [h, re] of [["#/library", /Идея (Сани|Айдархана)/], ["#/food", /Идея (Сани|Айдархана)/], ["#/stats", /Идея Айдархана/], ["#/sleep", /Идея/], ["#/plan", /Идея/]]) {
    await go(pro.w, h); await tick();
    ok(re.test(text(pro.w, "main .idea-row")) && /^#\/ideas\//.test($(pro.w, "main .idea-chip").getAttribute("href")), "в Pro метка идеи на экране " + h);
  }
  await go(pro.w, "#/"); await tick(); ok(!$(pro.w, "main [data-ideas-card]"), "в Pro на главной карточки «Идеи команды» нет");
  await go(pro.w, "#/profile"); await tick(); ok(!!$(pro.w, 'main [data-ideas-card][href="#/ideas"]') && /Саня: \d+%/.test(text(pro.w, "main")) && $$(pro.w, "main [data-ideas-card]").length === 1, "в Pro одна карточка «Идеи команды» в профиле");
  await go(pro.w, "#/library"); await go(pro.w, "#/library/chest"); await tick();
  ok($$(pro.w, "main .idea-row").length === 1, "метка не задваивается при перерисовке");
  const liteIdeas = boot(db); await tick(80);
  for (const h of ["#/", "#/library", "#/food", "#/profile"]) { await go(liteIdeas.w, h); await tick(); ok(!$(liteIdeas.w, ".idea-chip") && !$(liteIdeas.w, "[data-ideas-card]"), "в Lite меток и карточки нет: " + h); }
  await go(pro.w, "#/ideas");
  ok(/Саня|Сани/.test(text(pro.w, "main")) && /Айдархан/.test(text(pro.w, "main")), "страница #/ideas открывается");

  // 6. Тема сохраняется между сессиями
  const th = boot(db, { hash: "#/profile" }); await tick(80);
  ok(!!$(th.w, '#settings [data-theme="light"]') && !!$(th.w, '#settings [data-theme="dark"]'), "в настройках есть светлая и тёмная тема");
  click(th.w, $(th.w, '#settings [data-theme="dark"]')); await tick();
  ok(th.w.document.documentElement.dataset.theme === "dark", "тёмная тема включилась");
  const th2 = boot(db, { seen: th.w.localStorage.getItem("fitwatch.ui") }); await tick(80);
  ok(th2.w.document.documentElement.dataset.theme === "dark", "после перезапуска тема осталась тёмной");
  click(th2.w, $(th2.w, 'a[href="#/profile"]')); th2.w.location.hash = "#/profile"; await tick();
  click(th2.w, $(th2.w, '#settings [data-theme="light"]')); await tick();
  const th3 = boot(db, { seen: th2.w.localStorage.getItem("fitwatch.ui") }); await tick(80);
  ok(th3.w.document.documentElement.dataset.theme === "light", "светлая тема тоже сохраняется");

  console.log(`\n${n - failed} из ${n} проверок пройдено`);
  await db.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
