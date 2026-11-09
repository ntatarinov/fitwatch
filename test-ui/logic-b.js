// Пакет B из docs/product/LOGIC.md на настоящем API (PGlite): раздел меню держится, «Назад» идёт по цепочке и подписан экраном, при прямом заходе
// ведёт к родителю, плитки ведут на тренировки вида, каталог без залипших фильтров, полоска идущей тренировки, возврат после входа.
// Запуск: npm i --no-save jsdom @electric-sql/pglite && node test-ui/logic-b.js. Это не настоящий браузер: вид проверяется снимками на стенде.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const { makeDb, newUser, handle } = require("../test/api.helpers.js");
const ROOT = path.join(__dirname, "..");
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
// Часы монотонные: если компьютер уснул посреди ожидания, настенные часы прыгнут вперёд и проверка упадёт зря.
const until = async (f, ms = 3000) => { const t = performance.now(); while (performance.now() - t < ms) { try { if (await f()) return true; } catch (e) { /* ждём */ } await tick(15); } return false; };
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>").replace('<link rel="stylesheet" href="style.css">', "");

let nextIp = 1;
const UI = { mode: "lite", onboarded: true, welcomeOff: true };
// Браузер: память и cookie переживают перезапуск приложения.
const browser = (db, ui) => ({ db, jar: {}, store: { "fitwatch.ui": JSON.stringify(ui || UI) }, ip: "10.6.0." + nextIp++, errors: [], w: null });
function open(b, hash) {
  if (b.w) { b.store = Object.fromEntries(Object.keys(b.w.localStorage).map(k => [k, b.w.localStorage.getItem(k)])); b.w.close(); }
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => b.errors.push(String(e.stack || e).split("\n")[0]));
  const dom = new JSDOM(html, { url: "http://localhost/" + (hash || ""), runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    Object.keys(b.store).forEach(k => w.localStorage.setItem(k, b.store[k]));
    w.scrollTo = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null; w.confirm = () => true;
    w.fetch = async (url, init) => {
      init = init || {};
      const u = new URL(url, "http://localhost"), method = init.method || "GET", headers = { host: "localhost", "x-forwarded-for": b.ip };
      Object.keys(init.headers || {}).forEach(k => { headers[k.toLowerCase()] = init.headers[k]; });
      const cookie = Object.keys(b.jar).map(k => k + "=" + b.jar[k]).join("; ");
      if (cookie) headers.cookie = cookie;
      const res = await handle({ method, path: u.pathname, query: Object.fromEntries(u.searchParams), body: init.body ? JSON.parse(init.body) : undefined, headers }, { db: b.db });
      (res.cookies || []).forEach(sc => { const kv = sc.split(";")[0], i = kv.indexOf("="), k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "" || /Max-Age=0\b/.test(sc)) delete b.jar[k]; else b.jar[k] = v; });
      return { ok: res.status < 400, status: res.status, json: async () => res.body };
    };
  } });
  b.w = dom.window;
  return b.w;
}
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent.replace(/\s+/g, " ").trim();
const go = async (w, h) => { w.location.hash = h; await tick(); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const submit = (w, f) => f.dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
// Нажать на ссылку: событие нажатия (его слушает приложение) и переход по её адресу.
const follow = async (w, el) => { const h = el.getAttribute("href"); click(w, el); if (w.location.hash !== h) w.location.hash = h; await tick(); };
const onTab = w => text(w, "#tabbar a.on");
const back = w => $(w, "#app > a.back:first-child");
const backOf = w => { const a = back(w); return a ? a.getAttribute("href") + " " + a.textContent.trim() : "нет"; };
const guestState = w => JSON.parse(w.localStorage.getItem("fitwatch.v1") || "{}");
const poke = (w, key) => w.dispatchEvent(new w.StorageEvent("storage", { key })); // так приложение узнаёт о записи из другой вкладки
async function login(w, email, password) {
  await until(() => !!$(w, "#acform"));
  const f = $(w, "#acform").elements; f.email.value = email; f.password.value = password;
  submit(w, $(w, "#acform"));
  await until(() => w.Account.state.status === "user");
}

(async () => {
  const db = await makeDb();
  if (!db) { console.log("Нет PGlite: npm i --no-save @electric-sql/pglite"); process.exit(1); }
  await newUser(db, 1); await newUser(db, 2);
  const idOf = async k => (await db.query("SELECT id FROM users WHERE email = $1", ["u" + k + "@test.kz"]))[0].id;
  await db.query("INSERT INTO trainer_profiles(user_id, bio, specialties, status) VALUES ($1, 'Опыт восемь лет, сила и снижение веса', 'Сила', 'approved')", [await idOf(1)]);
  await db.query("INSERT INTO trainer_links(client_id, trainer_id, status, share_goals, share_results) VALUES ($1, $2, 'active', true, true)", [await idOf(2), await idOf(1)]);
  const linkId = (await db.query("SELECT id FROM trainer_links"))[0].id;

  // 1. Гость: с Главной «Смотреть все», программа, день, тренировка, итог — меню всё время на «Тренировках», «Назад» подписан предыдущим экраном
  const g = browser(db); let w = open(g); await tick(80);
  ok($$(w, "a.wk-tile").map(a => a.getAttribute("href")).join(" ") === "#/programs/strength #/programs/cardio", "плитки Силовые и Кардио ведут на тренировки своего вида");
  ok(!back(w), "на Главной (корень раздела) ссылки «Назад» нет");
  await follow(w, $(w, '.sec-head a[href="#/programs"]'));
  ok(onTab(w) === "Тренировки" && !back(w), "«Смотреть все»: раздел Тренировки, корень без «Назад»: " + onTab(w) + " · " + backOf(w));
  await follow(w, $(w, 'a.prog[href="#/p/start"]'));
  ok(onTab(w) === "Тренировки" && backOf(w) === "#/programs Тренировки", "программа: «Назад» в Тренировки: " + backOf(w));
  await follow(w, $(w, 'a[href="#/d/start/d1"]'));
  const dayName = text(w, "h1");
  ok(onTab(w) === "Тренировки" && backOf(w) === "#/p/start Старт с нуля", "день: «Назад» к программе по её названию: " + backOf(w));
  await go(w, "#/go/start/d1");
  ok(await until(() => w.location.hash === "#/go"), "день по шагам начат");
  ok(onTab(w) === "Тренировки" && backOf(w) === "#/d/start/d1 " + dayName, "тренировка: меню на Тренировках, «Назад» к дню, откуда начали: " + backOf(w));
  ok($(w, "#livebar").hidden, "на самой тренировке полоски «Идёт тренировка» нет");

  // 2. Упражнение, открытое в тренировке: «Назад» возвращает в тренировку на тот же шаг
  let st = guestState(w);
  st.draft.warm = true; st.draft.step = 1; st.draft.items[0].sets.forEach(s => { s.reps = "10"; s.done = true; });
  w.localStorage.setItem("fitwatch.v1", JSON.stringify(st)); poke(w, "fitwatch.v1"); await tick();
  const stepName = st.draft.items[1].name;
  ok(text(w, "h1") === stepName, "тренировка на втором упражнении: " + text(w, "h1"));
  await go(w, "#/x/" + st.draft.items[1].ex);
  ok(onTab(w) === "Тренировки" && backOf(w) === "#/go Тренировка", "упражнение из тренировки: «Назад» подписан «Тренировка» и ведёт в неё: " + backOf(w));
  ok(!$(w, "#livebar").hidden && /Идёт тренировка/.test(text(w, "#livebar")) && $(w, "#livebar").getAttribute("href") === "#/go", "над меню полоска «Идёт тренировка · Вернуться» туда, где человек был");
  await follow(w, back(w));
  ok(w.location.hash === "#/go" && text(w, "h1") === stepName && guestState(w).draft.step === 1, "вернулись в тренировку на тот же шаг: " + text(w, "h1"));
  ok(backOf(w) === "#/d/start/d1 " + dayName, "и «Назад» снова ведёт к дню, а не в упражнение");

  // 3. Полоска из другого раздела возвращает в тренировку с её цепочкой и разделом
  await follow(w, $(w, '#tabbar a[data-t="food"]'));
  ok(onTab(w) === "Питание" && !back(w), "нажатие на пункт меню: раздел сменился, Питание — корень без «Назад»");
  ok(!$(w, "#livebar").hidden && /\d+:\d\d/.test(text(w, "#livebar b")), "в Питании полоска с часами идущей тренировки: " + text(w, "#livebar"));
  await follow(w, $(w, "#livebar"));
  ok(w.location.hash === "#/go" && onTab(w) === "Тренировки" && backOf(w) === "#/d/start/d1 " + dayName, "«Вернуться»: снова в тренировке, меню на Тренировках, «Назад» к дню: " + onTab(w) + " · " + backOf(w));
  await go(w, "#/log");
  ok($(w, "#livebar").hidden && backOf(w) === "#/d/start/d1 " + dayName, "список той же тренировки: без полоски, «Назад» туда же (по шагам и списком — один экран)");
  await go(w, "#/go");

  // 4. Итог: меню на Главной, «Назад» туда, откуда начали, а не в законченную тренировку
  st = guestState(w); st.draft.step = st.draft.items.length; st.draft.items.forEach(it => it.sets.forEach(s => { s.reps = s.reps || "10"; s.done = true; }));
  w.localStorage.setItem("fitwatch.v1", JSON.stringify(st)); poke(w, "fitwatch.v1"); await tick();
  click(w, $(w, "#gsave"));
  ok(await until(() => /^#\/session\//.test(w.location.hash)), "тренировка сохранена, открыт итог");
  ok(onTab(w) === "Тренировки" && backOf(w) === "#/d/start/d1 " + dayName && $(w, "#livebar").hidden, "итог: меню на Тренировках, «Назад» к дню, полоски больше нет: " + backOf(w));

  // 5. Раздел держится: экран, открытый из раздела, остаётся в нём
  await follow(w, $(w, '#tabbar a[data-t="food"]'));
  await go(w, "#/trainer");
  ok(onTab(w) === "Питание" && backOf(w) === "#/food Питание", "Помощник из Питания: раздел Питание, «Назад» в Питание: " + onTab(w) + " · " + backOf(w));
  await go(w, "#/stats");
  ok(onTab(w) === "Питание" && backOf(w) === "#/trainer Помощник", "дальше по цепочке раздел тот же: " + backOf(w));
  await follow(w, $(w, '#tabbar a[data-t="profile"]'));
  await follow(w, $(w, 'main a.trio-card[href="#/stats"]'));
  ok(onTab(w) === "Профиль" && backOf(w) === "#/profile Профиль", "Статистика из Профиля: раздел Профиль, «Назад» в Профиль: " + onTab(w) + " · " + backOf(w));
  await go(w, "#/stats/month");
  ok(backOf(w) === "#/profile Профиль", "вкладка периода не копит шаги «Назад»");
  await follow(w, $(w, '#tabbar a[data-t="profile"]'));
  await follow(w, $(w, 'main a[href="#/coach/demo"]'));
  ok(await until(() => !!$(w, ".demo-banner a")) && $(w, ".demo-banner a").getAttribute("href") === "#/profile" && onTab(w) === "Профиль", "пример кабинета из Профиля: раздел Профиль, «Закрыть пример» в Профиль");
  await follow(w, $(w, ".client a.cl-main"));
  ok(await until(() => /^#\/client\/demo-/.test(w.location.hash) && !!$(w, ".demo-banner a")) && $(w, ".demo-banner a").getAttribute("href") === "#/profile" && backOf(w) === "#/coach/demo Пример кабинета",
    "клиент из примера: «Назад» в пример, «Закрыть пример» туда, откуда пример открыли: " + backOf(w));

  // 6. Кнопка «Назад» браузера (и телефона) возвращает ту же цепочку и тот же раздел
  await follow(w, $(w, '#tabbar a[data-t="home"]'));
  await go(w, "#/programs"); await go(w, "#/p/start");
  await follow(w, $(w, '#tabbar a[data-t="food"]'));
  w.history.back(); await tick(60);
  ok(w.location.hash === "#/p/start" && onTab(w) === "Тренировки" && backOf(w) === "#/programs Тренировки", "кнопка «Назад» браузера: программа, меню на Тренировках: " + w.location.hash + " · " + onTab(w) + " · " + backOf(w));
  w = open(g, "#/p/start"); await tick(80);
  ok(backOf(w) === "#/programs Тренировки" && onTab(w) === "Тренировки", "новый заход по ссылке: «Назад» к родителю из таблицы");

  // 7. Все экраны, кроме четырёх корней, с «Назад»; прямой заход ведёт к родителю из таблицы
  for (const h of ["#/stats", "#/me", "#/x/squat", "#/machines", "#/sleep", "#/account", "#/rating", "#/body", "#/guide", "#/trainer", "#/checkin", "#/plan", "#/library", "#/tariffs", "#/quick", "#/assigned", "#/premium", "#/trainers", "#/coach"]) {
    await go(w, h);
    ok(await until(() => !!back(w) && !!text(w, "#app > a.back")), "есть «Назад» на " + h + ": " + backOf(w));
  }
  for (const h of ["#/", "#/programs", "#/food", "#/profile"]) { await go(w, h); await tick(40); ok(!back(w), "корень без «Назад»: " + h); }
  const direct = [["#/stats", "#/programs Тренировки", "Тренировки"], ["#/d/start/d1", "#/p/start Старт с нуля", "Тренировки"], ["#/x/squat", "#/library Упражнения", "Тренировки"],
    ["#/sleep", "#/profile Профиль", "Профиль"], ["#/trainer", "#/ Главная", "Главная"], ["#/rating", "#/profile Профиль", "Профиль"], ["#/assigned", "#/trainers Мой тренер", "Профиль"]];
  for (const [h, to, tab] of direct) {
    w = open(g, h); await tick(80);
    ok(await until(() => backOf(w) === to) && onTab(w) === tab, "прямой заход " + h + ": «Назад» " + to + ", меню " + tab + ": " + backOf(w) + " · " + onTab(w));
  }

  // 8. Каталог: без уточнения всегда без фильтров, «Сбросить» снимает всё, выбранное видно меткой и снимается
  w = open(g, "#/programs"); await tick(80);
  await follow(w, $(w, 'main a[href="#/library"]'));
  const all = text(w, "#libcount");
  const kind = $(w, "#libkind"); kind.value = "cardio"; kind.dispatchEvent(new w.Event("change", { bubbles: true }));
  ok(text(w, "#libsel [data-clear=kind]") === "Кардио ×", "над списком видно, что выбрано: «Кардио ×»");
  const cardio = text(w, "#libcount");
  await go(w, $(w, "#liblist a.lib-row").getAttribute("href"));
  await follow(w, back(w));
  ok(w.location.hash === "#/library" && $(w, "#libkind").value === "cardio" && text(w, "#libcount") === cardio, "«Назад» из упражнения: выбор в каталоге на месте");
  click(w, $(w, "#libsel [data-clear=kind]"));
  ok($(w, "#libkind").value === "" && !$(w, "#libsel button") && text(w, "#libcount") === all, "метку «×» можно снять");
  kind.value = "stretch"; kind.dispatchEvent(new w.Event("change", { bubbles: true }));
  const eq = $(w, "#libeq"); eq.value = eq.options[1].value; eq.dispatchEvent(new w.Event("change", { bubbles: true }));
  ok($$(w, "#libsel [data-clear]").length === 3, "два фильтра: две метки и «Сбросить все»");
  click(w, $(w, "#muscleclear"));
  ok($(w, "#libkind").value === "" && $(w, "#libeq").value === "" && text(w, "#libcount") === all, "«Сбросить» снимает все фильтры, а не только мышцу");
  kind.value = "cardio"; kind.dispatchEvent(new w.Event("change", { bubbles: true }));
  await follow(w, $(w, '#tabbar a[data-t="home"]'));
  await follow(w, $(w, 'main a[href="#/programs"]'));
  await follow(w, $(w, 'main a[href="#/library"]'));
  ok($(w, "#libkind").value === "" && text(w, "#libcount") === all && !$(w, "#libsel button"), "новый заход в «Упражнения»: фильтр не залип");

  // 9. После входа: туда, где попросили войти; со стартового экрана на Главную
  await follow(w, $(w, '#tabbar a[data-t="profile"]'));
  await follow(w, $(w, 'main a[href="#/tariffs"]'));
  ok(await until(() => !!$(w, 'main a[href="#/account"]')), "подписки без входа просят войти");
  await follow(w, $(w, 'main a[href="#/account"]'));
  ok(backOf(w) === "#/tariffs Тарифы" || /^#\/tariffs /.test(backOf(w)), "на входе «Назад» туда, где попросили войти: " + backOf(w));
  await login(w, "u2@test.kz", "password2");
  ok(await until(() => w.location.hash === "#/account/move") && backOf(w) === "#/tariffs Тарифы", "у гостя есть записи: сначала вопрос о переносе, «Назад» всё ещё туда, где попросили войти");
  click(w, $(w, "#mvno"));
  ok(await until(() => w.location.hash === "#/tariffs" && !!$(w, "#promo")), "вошли: вернулись в подписки: " + w.location.hash);
  ok(onTab(w) === "Профиль" && backOf(w) === "#/profile Профиль", "и цепочка прежняя: раздел Профиль, «Назад» в Профиль: " + onTab(w) + " · " + backOf(w));

  const s = browser(db, { mode: "lite", onboarded: true }); w = open(s, "#/programs/cardio");
  ok(await until(() => !!$(w, "#onboard [data-login]")), "гость: стартовый экран");
  click(w, $(w, "#onboard [data-login]")); await tick(60);
  ok(w.location.hash === "#/account" && backOf(w) === "#/ Главная", "«Войти» на стартовом экране: «Назад» на Главную: " + backOf(w));
  await login(w, "u2@test.kz", "password2");
  ok(await until(() => w.location.hash === "#/"), "вход со стартового экрана: на Главную, а не на экран под ним: " + w.location.hash);

  // 10. Клиент с тренером: меню у всех одинаковое, «Мой тренер» открывается из Профиля и держится в разделе Профиль
  await go(w, "#/programs");
  ok(onTab(w) === "Тренировки" && !back(w), "у клиента с тренером вкладка «Тренировки» такая же, как у всех");
  ok($$(w, "#tabbar a:not([hidden])").map(a => a.textContent.trim()).join("|") === "Главная|Тренировки|Питание|Профиль", "меню клиента: Главная, Тренировки, Питание, Профиль");
  await follow(w, $(w, '#tabbar a[data-t="profile"]'));
  await follow(w, $(w, 'main a[href="#/trainers"]'));
  ok(await until(() => !!$(w, ".coach-card")) && onTab(w) === "Профиль" && backOf(w) === "#/profile Профиль", "«Мой тренер» из Профиля: раздел Профиль, «Назад» в Профиль: " + onTab(w) + " · " + backOf(w));
  const chat = $(w, '.coach-card a[href^="#/chat/"]');
  await follow(w, chat);
  ok(await until(() => !!$(w, "#mform")) && onTab(w) === "Профиль" && backOf(w) === "#/trainers Мой тренер", "чат клиента: в разделе Профиль, «Назад» к тренеру: " + backOf(w));

  // 11. Тренер: то же меню, кабинет с клиентами внутри Профиля, чат возвращает в карточку клиента
  const c = browser(db); w = open(c, "#/account/login"); await tick(60);
  await login(w, "u1@test.kz", "password1");
  ok(await until(() => $$(w, "#tabbar a:not([hidden])").map(a => a.textContent.trim()).join("|") === "Главная|Тренировки|Питание|Профиль"), "у тренера то же меню, вкладки «Клиенты» нет");
  await follow(w, $(w, '#tabbar a[data-t="home"]'));
  await follow(w, $(w, '.sec-head a[href="#/programs"]'));
  ok(onTab(w) === "Тренировки", "свои тренировки тренера: меню на «Тренировках»");
  await go(w, "#/p/start"); await go(w, "#/d/start/d1");
  ok(onTab(w) === "Тренировки", "и дальше по программе тоже");
  await go(w, "#/trainers");
  ok(await until(() => backOf(w) === "#/d/start/d1 День 1 — знакомство") && onTab(w) === "Тренировки", "у тренера «Мой тренер» не корень: с «Назад»: " + backOf(w));
  await follow(w, $(w, '#tabbar a[data-t="profile"]'));
  await follow(w, $(w, 'main a[href="#/coach"]'));
  ok(await until(() => $$(w, ".client").length === 1) && onTab(w) === "Профиль" && backOf(w) === "#/profile Профиль", "«Клиенты» из Профиля: раздел Профиль, «Назад» в Профиль: " + onTab(w) + " · " + backOf(w));
  await follow(w, $(w, ".client a.cl-main"));
  ok(await until(() => !!$(w, 'main a[href^="#/chat/"]')) && backOf(w) === "#/coach Клиенты", "карточка клиента: «Назад» в Клиенты");
  await follow(w, $(w, 'main a[href^="#/chat/"]'));
  ok(await until(() => !!$(w, "#mform")) && onTab(w) === "Профиль" && backOf(w) === "#/client/" + linkId + " Карточка клиента", "чат тренера: «Назад» в карточку клиента: " + backOf(w));
  await follow(w, back(w));
  ok(await until(() => w.location.hash === "#/client/" + linkId && !!$(w, "#tnote")) && backOf(w) === "#/coach Клиенты", "вернулись в карточку клиента");
  w = open(c, "#/chat/" + linkId);
  ok(await until(() => !!$(w, "#mform")) && onTab(w) === "Профиль" && backOf(w) === "#/client/" + linkId + " Карточка клиента", "прямой заход в чат тренера: «Назад» в карточку клиента: " + backOf(w));

  const errs = [g, s, c].flatMap(b => b.errors);
  ok(errs.length === 0, "нет ошибок скриптов: " + errs.slice(0, 3).join(" | "));
  console.log(`\n${n - failed} из ${n} проверок пройдено`);
  await db.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("СБОЙ СЦЕНАРИЯ:", e); process.exit(2); });
