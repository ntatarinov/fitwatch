// Пакет A из docs/product/LOGIC.md на настоящем API (PGlite): данные по людям, перенос гостя, подтягивание с сервера, один источник чисел, удаление.
// Браузер здесь jsdom со своей памятью (localStorage и cookie), поэтому «перезагрузка» и «другой телефон» настоящие: новый запуск всего приложения.
// Запуск: npm i --no-save jsdom @electric-sql/pglite && node test-ui/logic-a.js. Это не настоящий браузер: вид проверяется снимками на стенде.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const { makeDb, newUser, handle } = require("../test/api.helpers.js");
const ROOT = path.join(__dirname, "..");
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
// Часы монотонные: если компьютер на полминуты уснул посреди ожидания, настенные часы прыгнут вперёд и проверка упадёт зря.
const until = async (f, ms = 3000) => { const t = performance.now(); while (performance.now() - t < ms) { try { if (await f()) return true; } catch (e) { /* ждём */ } await tick(15); } return false; };
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>").replace('<link rel="stylesheet" href="style.css">', "");

let nextIp = 1;
// Браузер: память переживает перезапуск приложения. Новый браузер — это другой телефон.
const browser = db => ({ db, jar: {}, store: { "fitwatch.ui": JSON.stringify({ mode: "lite", onboarded: true, welcomeOff: true }) }, ip: "10.8.0." + nextIp++, errors: [], w: null });
const dump = w => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));
// o: hash, now (часы сервера), delay(путь) → мс, down(путь, метод) → true (нет сети).
function open(b, o = {}) {
  if (b.w) { b.store = dump(b.w); b.w.close(); }
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => b.errors.push(String(e.stack || e).split("\n")[0]));
  const dom = new JSDOM(html, { url: "http://localhost/" + (o.hash || ""), runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    Object.keys(b.store).forEach(k => w.localStorage.setItem(k, b.store[k]));
    b.scrolls = [];
    w.scrollTo = (x, y) => { b.scrolls.push(y); }; w.HTMLCanvasElement.prototype.getContext = () => null;
    if (o.scrollY) Object.defineProperty(w, "scrollY", { value: o.scrollY, configurable: true });
    w.confirm = () => true; w.alert = () => {};
    w.fetch = async (url, init) => {
      init = init || {};
      const u = new URL(url, "http://localhost"), method = init.method || "GET", headers = { host: "localhost", "x-forwarded-for": b.ip };
      if ((b.down || o.down) && (b.down || o.down)(u.pathname, method)) throw new TypeError("Failed to fetch");
      Object.keys(init.headers || {}).forEach(k => { headers[k.toLowerCase()] = init.headers[k]; });
      const cookie = Object.keys(b.jar).map(k => k + "=" + b.jar[k]).join("; ");
      if (cookie) headers.cookie = cookie;
      const wait = o.delay ? o.delay(u.pathname, method) : 0;
      if (wait) await new Promise(r => setTimeout(r, wait));
      const res = await handle({ method, path: u.pathname, query: Object.fromEntries(u.searchParams), body: init.body ? JSON.parse(init.body) : undefined, headers }, o.now ? { db: b.db, now: o.now } : { db: b.db });
      (res.cookies || []).forEach(sc => { const kv = sc.split(";")[0], i = kv.indexOf("="), k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "" || /Max-Age=0\b/.test(sc)) delete b.jar[k]; else b.jar[k] = v; });
      return { ok: res.status < 400, status: res.status, json: async () => res.body };
    };
  } });
  b.w = dom.window;
  return b.w;
}
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent.replace(/ /g, " ").replace(/\s+/g, " ").trim();
const go = async (w, h) => { w.location.hash = h; await tick(); };
// Серия, баллы и уровень с Главной убраны: смотрим на них в профиле (серия в «Статистике», уровень в карточке рейтинга, баллы в значке сверху).
const onProfile = async (w, back) => { await go(w, "#/profile"); await tick(); const r = { streak: text(w, ".stats .card.stat .big").trim(), level: text(w, ".rate-tx b").trim(), points: text(w, "#badge").trim(), week: text(w, ".tr-c.c-gold b").trim() }; if (back) await go(w, back); return r; };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const submit = (w, f) => f.dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
const type = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
const status = w => w.Account.state.status;
const who = w => w.localStorage.getItem("fitwatch.who");
const mine = w => JSON.parse(w.localStorage.getItem("fitwatch.v1.u." + who(w)));
const guest = w => JSON.parse(w.localStorage.getItem("fitwatch.v1") || "null");
const pad = v => String(v).padStart(2, "0");
const ds = off => { const d = new Date(); d.setDate(d.getDate() - off); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const uuid = v => "00000000-0000-4000-8000-" + String(v).padStart(12, "0");

async function login(w, email, password) {
  await go(w, "#/account/login");
  await until(() => !!$(w, "#acform"));
  const f = $(w, "#acform").elements; f.email.value = email; f.password.value = password;
  submit(w, $(w, "#acform"));
  await until(() => status(w) === "user");
}
async function logout(w) {
  await go(w, "#/account");
  await until(() => !!$(w, "#logout"));
  click(w, $(w, "#logout"));
  await until(() => status(w) === "anon" && w.location.hash === "#/");
  await tick(60);
}
const pulled = w => until(() => who(w) && mine(w) && Array.isArray(mine(w).log) && mine(w).log.length >= 0 && !mine(w).push);
async function record(w, reps, kg) {
  await go(w, "#/log");
  click(w, $(w, "#lblank")); await tick();
  type(w, $(w, "#lsearch"), "присед"); await tick();
  click(w, $(w, "#lres [data-add]")); await tick();
  type(w, $(w, '[data-i="0"][data-s="0"][data-f="reps"]'), String(reps));
  type(w, $(w, '[data-i="0"][data-s="0"][data-f="kg"]'), String(kg));
  click(w, $(w, "#lfinish")); await tick();
  click(w, $(w, "#lsave")); await tick(80);
}

(async () => {
  const db = await makeDb();
  if (!db) { console.log("Нет PGlite: npm i --no-save @electric-sql/pglite"); process.exit(1); }
  const now = new Date().toISOString();
  const coach = await newUser(db, 1, { now }), anna = await newUser(db, 2, { now });
  const idOf = async k => (await db.query("SELECT id FROM users WHERE email = $1", ["u" + k + "@test.kz"]))[0].id;
  await db.query("INSERT INTO trainer_profiles(user_id, bio, specialties, status) VALUES ($1, 'Опыт восемь лет, сила и снижение веса', 'Сила', 'approved')", [await idOf(1)]);
  const link = Number((await db.query("INSERT INTO trainer_links(client_id, trainer_id, status, share_goals, share_results) VALUES ($1, $2, 'active', true, true) RETURNING id", [await idOf(2), await idOf(1)]))[0].id);
  await anna.call("POST", "/api/workouts/sync", { items: [[12, "start", "d1"], [10, "start", "d2"], [8, "start", "d3"], [6, "stretch", "d1"], [5, "errors", "d1"], [3, "errors", "d2"]].map(([o, p, d]) => ({ day: ds(o), program: p, dayId: d, title: "День " + d })) });
  await anna.call("POST", "/api/workouts", { day: ds(1), program: "start", dayId: "d1", title: "День 1" });
  await anna.call("POST", "/api/sessions", { id: uuid(1), day: ds(1), durationSec: 2700, title: "Ноги и кор", program: "start", dayId: "d1", items: [{ ex: "squat", name: "Приседания", sets: [{ reps: 12, kg: 20 }, { reps: 10, kg: 25 }] }] });
  await anna.call("PATCH", "/api/me", { profile: { goal: "lose", level: 1, days: 3, minutes: 30, place: "home", limits: ["knees"] } });
  for (const [o, v] of [[40, 68.4], [20, 67.2], [2, 66.3]]) await db.query("INSERT INTO measurements(user_id, kind, value, measured_on) VALUES ($1, 'weight', $2, $3)", [await idOf(2), v, ds(o)]);
  const server = async c => (await c.call("GET", "/api/me")).body.stats;

  // 1. Чистый браузер, вход: Главная, Статистика, кабинет и Профиль показывают то же, что сервер
  const st = await server(anna);
  ok(st.points === 140 && st.workouts === 7 && st.streak === 7, "сервер: 7 тренировок, 140 баллов, серия 7: " + JSON.stringify(st));
  const a = browser(db); let w = open(a); await tick(80);
  await login(w, "u2@test.kz", "password2");
  await until(() => w.location.hash === "#/profile");
  await until(() => mine(w) && mine(w).log.length === 7);
  await go(w, "#/");
  ok(/Fit Watch/.test(text(w, "h1")) && /Анна|Игрок2/.test(text(w, "#badge")), "главная вошедшего: название и имя в значке: " + text(w, "#badge"));
  { const p = await onProfile(w, "#/"); ok(p.streak === "7" && /^140/.test(p.points) && /В ритме/.test(p.level), "профиль: серия 7, 140 баллов, уровень из баллов сервера: " + JSON.stringify(p)); }
  { const p = await onProfile(w, "#/"); ok(p.week === "4" && !$(w, ".m-work") && !$(w, ".tr-c"), "статистика профиля: 4 тренировки за 7 дней, как считает сервер; на главной плитки «Тренировки» нет"); }
  ok(/^140/.test(text(w, "#badge")), "значок баллов: " + text(w, "#badge"));
  ok(!$(w, "#stepscard"), "у кого на сервере есть тренировки, тому «Первые шаги» не показываются");
  ok(!/Достижение|Новый уровень/.test(text(w, ".toasts")), "подтянутое не поздравляется как новое: " + text(w, ".toasts"));
  ok(mine(w).me && mine(w).me.goal === "lose" && mine(w).plan && mine(w).plan.days.length === 3, "анкета с сервера, план пересобран");
  ok(mine(w).sessions.length === 1 && mine(w).log.find(l => l.date === ds(1)).sid === uuid(1), "запись с подходами подтянута и привязана к дню");
  ok(mine(w).log.find(l => l.date === ds(1)).points === 30, "в журнале баллы вместе с бонусом");
  await go(w, "#/stats");
  ok($$(w, ".kpis3 .kv")[0].textContent === "4", "статистика за 7 дней: 4");
  ok(/3 из них отмечены без записи/.test(text(w, "main")), "из них три без записи подходов");
  await go(w, "#/stats/all");
  ok($$(w, ".kpis3 .kv")[0].textContent === "7", "статистика за всё время: 7");
  ok(/без записи подходов · время не записано/.test(text(w, "main")) && $$(w, 'main a[href^="#/session/"]').length === 1, "отмеченные дни видны в «Последних тренировках», время не записано");
  await go(w, "#/trainers");
  ok(await until(() => /4 \/ 3/.test(text(w, ".wk-card"))), "кабинет: 4 из 3 за 7 дней: " + text(w, ".wk-card"));
  ok(/Тренировки за 7 дней/.test(text(w, ".wk-card")) && /Калории сегодня/.test(text(w, ".wk-card")) && /Время за 7 дней/.test(text(w, ".wk-card")), "кабинет: у показателей подписан период");
  const weightText = text(w, 'a[href="#/body/weight"] .ms-d');
  ok(/^−2,1 кг с \d+ [а-я]+$/.test(weightText), "кабинет: изменение веса с датой: " + weightText);
  await go(w, "#/body/weight");
  ok(await until(() => text(w, "#bsum").includes(weightText)), "«Мои данные»: то же изменение веса: " + text(w, "#bsum"));
  await go(w, "#/profile");
  ok(/Баллы в рейтинге: 140 · серия 7/.test(text(w, "main")) && !/Тренировки \(\d+\)/.test(text(w, "main")), "профиль: те же баллы и серия; списка тренировок нет");
  await go(w, "#/account");
  ok(await until(() => !!$(w, "#logout")) && $$(w, ".stats .big").map(e => e.textContent).join() === "140,7", "аккаунт: те же 140 и 7");
  ok(text(w, "#wheredata").includes(w.Guide.WHERE_DATA), "блок «Где мои данные»: " + text(w, "#wheredata"));
  await go(w, "#/rating");
  ok(await until(() => /С понедельника/.test(text(w, "main"))), "рейтинг: неделя подписана «С понедельника»");
  ok(/двух дней отдыха/.test(text(w, "main")), "рейтинг: правило серии как на сервере");

  // Тренер видит то же изменение веса
  const t = browser(db); let tw = open(t); await tick(60);
  await login(tw, "u1@test.kz", "password1");
  await go(tw, "#/client/" + link);
  ok(await until(() => text(tw, ".kpis").includes(weightText)), "у тренера то же изменение веса: " + text(tw, ".kpis"));
  await go(tw, "#/coach");
  ok(await until(() => text(tw, ".client").includes("Вес: " + weightText)), "и в списке клиентов: " + text(tw, ".client"));

  // 2. Выход: на экране сразу гостевое состояние
  await go(w, "#/account");
  await until(() => !!$(w, "#logout"));
  ok(/Ваши записи вернутся при следующем входе на этом телефоне/.test(text(w, "main")), "перед выходом сказано, что будет с записями");
  await logout(w);
  { const p = await onProfile(w, "#/"); ok(/Fit Watch/.test(text(w, "h1")) && p.week === "0" && p.points === "0" && p.streak === "0", "после выхода главная пустая гостевая: " + JSON.stringify(p)); }
  ok(!/Анна|Игрок2|Ноги и кор/.test(text(w, "main")) && !who(w), "на экране и в памяти нет следов человека");
  await go(w, "#/stats"); ok(/Пока нет тренировок/.test(text(w, "main")), "статистика гостя пустая");
  await go(w, "#/plan"); ok(/Плана пока нет/.test(text(w, "main")), "чужого плана нет");

  // 3. Второй человек на том же браузере не видит данных первого, первый получает свои обратно
  const maria = await newUser(db, 3, { now });
  await login(w, "u3@test.kz", "password3");
  ok(await until(() => w.location.hash === "#/plan"), "после входа обратно на экран, откуда пошли входить: " + w.location.hash);
  await go(w, "#/profile");
  ok(!/Анна|140/.test(text(w, "main")) && !/Тренировки \(\d+\)/.test(text(w, "main")), "второй человек не видит записей первого");
  await go(w, "#/"); ok((await onProfile(w, "#/")).week === "0" && !!$(w, "#stepscard"), "у второго свои нули и свои первые шаги");
  await logout(w);
  await login(w, "u2@test.kz", "password2");
  await until(() => mine(w).log.length === 7);
  await go(w, "#/"); await tick(60);
  { const p = await onProfile(w, "#/"); ok(p.streak === "7" && /^140/.test(p.points), "первый вошёл снова: всё на месте: " + JSON.stringify(p)); }
  ok(!/Перенести записи/.test(text(w, "main")), "гость ничего не записал: вопроса нет");

  // 4. Регистрация: подходы, анкета и вес гостя переходят в новый аккаунт
  const k = browser(db); let kw = open(k); await tick(60);
  await record(kw, 12, 20);
  ok(/Тренировка записана/.test(text(kw, "main")) && /^20/.test(text(kw, "#badge")), "гость записал тренировку: 20 баллов");
  await go(kw, "#/me");
  const mf = $(kw, "#meform");
  mf.elements.name.value = "Катя"; mf.querySelector('input[name="sex"][value="f"]').checked = true; mf.elements.age.value = "30"; mf.elements.height.value = "165"; mf.elements.weight.value = "72";
  submit(kw, mf); await tick(40);
  await go(kw, "#/food"); click(kw, $(kw, '[data-water="250"]')); await tick();
  await go(kw, "#/account/register");
  const rf = $(kw, "#acform").elements; rf.name.value = "Катя"; rf.email.value = "katya@test.kz"; rf.password.value = "password-123"; rf.consent.checked = true;
  submit(kw, $(kw, "#acform"));
  await until(() => kw.location.hash === "#/profile", 4000);
  await until(() => who(kw) && !mine(kw).push && !mine(kw).meDirty && mine(kw).log[0] && !mine(kw).log[0].pending);
  const kid = who(kw), rows = async (t2, c) => db.query(`SELECT * FROM ${t2} WHERE user_id = $1 ${c || ""}`, [kid]);
  ok((await rows("workouts")).length === 1 && (await rows("workout_sessions")).length === 1, "на сервере и день, и запись с подходами");
  ok(Number((await rows("workout_sessions"))[0].tonnage_kg) === 240, "подходы дошли: 240 кг");
  ok(Number((await rows("measurements", "AND kind = 'weight'"))[0].value) === 72 && Number((await rows("measurements", "AND kind = 'height'"))[0].value) === 165, "вес и рост из анкеты стали первым замером");
  ok((await rows("profiles"))[0].goal === "health", "анкета на сервере");
  ok(/Перенесено тренировок: 1/.test(text(kw, ".toasts")), "о переносе сказано");
  ok(guest(kw) === null, "гостевой ключ свободен");
  ok(mine(kw).water.length === 1, "вода перешла вместе с человеком на этом телефоне");
  await go(kw, "#/guide"); ok(text(kw, "main").includes(kw.Guide.WHERE_DATA), "частые вопросы говорят то же: тренировки, баллы и цель в аккаунте");
  const k2 = browser(db); let k2w = open(k2); await tick(60);
  await login(k2w, "katya@test.kz", "password-123");
  await until(() => mine(k2w).sessions.length === 1 && mine(k2w).log.length === 1 && mine(k2w).plan);
  await go(k2w, "#/stats");
  ok($$(k2w, ".kpis3 .kv")[0].textContent === "1" && /240 кг/.test(text(k2w, ".kpis3")), "другой телефон: та же тренировка с подходами");
  ok(mine(k2w).me.weight === 72 && mine(k2w).me.height === 165 && !mine(k2w).water.length, "другой телефон: анкета с сервера, вода только на первом");
  await go(k2w, "#/me");
  const f2 = $(k2w, "#meform"); f2.elements.weight.value = "70"; submit(k2w, f2);
  await until(() => !mine(k2w).meDirty);
  await until(async () => (await rows("measurements", "AND kind = 'weight'")).length === 1 && Number((await rows("measurements", "AND kind = 'weight'"))[0].value) === 70);
  ok(Number((await rows("profiles"))[0].weight_kg) === 70, "анкета при изменении ушла на сервер, вес записан замером");
  kw = open(k); await until(() => mine(kw) && mine(kw).me.weight === 70);
  ok(mine(kw).me.weight === 70, "первый телефон при открытии получил новую анкету");

  // 5. Вход в существующий аккаунт с записями гостя: вопрос
  const q = browser(db); let qw = open(q); await tick(60);
  await go(qw, "#/d/start/d1"); click(qw, $(qw, "#done")); await tick(40);
  await login(qw, "u3@test.kz", "password3");
  ok(await until(() => qw.location.hash === "#/account/move") && /Перенести записи с этого устройства в ваш аккаунт\?/.test(text(qw, "main")) && /тренировок: 1/.test(text(qw, "main")), "вход с записями гостя: вопрос о переносе");
  click(qw, $(qw, "#mvno")); await tick(60);
  ok(guest(qw).log.length === 1 && (await server(maria)).workouts === 0, "ответ «нет»: записи остались гостевыми, на сервере пусто");
  await logout(qw);
  ok(/Fit Watch/.test(text(qw, "h1")) && (await onProfile(qw, "#/")).week === "1", "после выхода гость снова видит своё");
  await login(qw, "u3@test.kz", "password3");
  await until(() => qw.location.hash === "#/account/move");
  click(qw, $(qw, "#mvyes"));
  await until(() => !/account/.test(qw.location.hash), 4000);
  ok((await server(maria)).workouts === 1 && guest(qw) === null, "ответ «да»: тренировка на сервере, гостевых записей нет");
  ok(await until(() => mine(qw).log.length === 1 && !mine(qw).log[0].pending), "и в журнале аккаунта");

  // Перенос в аккаунт, где история уже переносилась: свежий день уходит обычной записью, старый остаётся на телефоне и в счёт не идёт
  const q2 = browser(db); let q2w = open(q2); await tick(60);
  const oldId = uuid(50), freshId = uuid(51), sets = [{ ex: "squat", name: "Приседания", sets: [{ reps: 5, kg: 50 }] }];
  q2w.localStorage.setItem("fitwatch.v1", JSON.stringify({ log: [{ date: ds(4), p: "free", d: "log", points: 20, t: "Старая", sid: oldId }, { date: ds(0), p: "free", d: "log", points: 20, t: "Свежая", sid: freshId }], sessions: [{ id: oldId, date: ds(4), durationSec: 600, title: "Старая", items: sets }, { id: freshId, date: ds(0), durationSec: 600, title: "Свежая", items: sets }] }));
  q2w = open(q2); await tick(60);
  await login(q2w, "u2@test.kz", "password2");
  await until(() => q2w.location.hash === "#/account/move");
  click(q2w, $(q2w, "#mvyes"));
  await until(() => !/account/.test(q2w.location.hash), 4000);
  await until(() => mine(q2w).kept.length === 2);
  const after = await server(anna);
  ok(after.workouts === 8 && mine(q2w).log.length === 8, "свежий день перенесён, старый нет: на сервере и в журнале 8");
  ok(mine(q2w).kept.length === 2 && !mine(q2w).sessions.some(s => s.id === oldId) && mine(q2w).sessions.some(s => s.id === freshId), "старый день и его подходы остались на телефоне вне счёта");
  await go(q2w, "#/account");
  ok(await until(() => /сервер не принял: 2/.test(text(q2w, "#wheredata"))), "об этом честно сказано на странице аккаунта");
  await go(q2w, "#/"); await tick(60);
  { const p = await onProfile(q2w, "#/"); ok(p.streak === String(after.streak) && p.points.startsWith(String(after.points)), "серия и баллы те же, что на сервере: " + JSON.stringify(after) + " / " + JSON.stringify(p)); }
  await anna.call("DELETE", "/api/workouts?day=" + ds(0));

  // 6. Обновление версии: человек уже вошёл, данные лежат общим ключом
  const old = await newUser(db, 6, { now });
  const u = browser(db);
  old.cookie().split("; ").forEach(kv => { const i = kv.indexOf("="); u.jar[kv.slice(0, i)] = kv.slice(i + 1); });
  u.store["fitwatch.v1"] = JSON.stringify({ name: "Ольга", log: [{ date: ds(20), p: "start", d: "d1", points: 20, t: "День 1" }, { date: ds(5), p: "start", d: "d2", points: 20 }], sessions: [], me: { goal: "muscle", level: 2, days: 4, minutes: 45, place: "gym", limits: [], sex: "f", age: 30, height: 170, weight: 60 }, food: [{ date: ds(0), name: "Банан", kcal: 100 }], seen: ["first"], lvl: 1 });
  let uw = open(u);
  ok(await until(() => who(uw) && mine(uw) && !mine(uw).push && !mine(uw).meDirty), "данные перешли к вошедшему без вопроса");
  await tick(80);
  ok(uw.location.hash === "" && !/Перенести записи/.test(text(uw, "main")) && guest(uw) === null, "вопроса нет, общий ключ свободен");
  ok(mine(uw).food.length === 1 && mine(uw).me.goal === "muscle", "еда и анкета на месте");
  ok((await server(old)).workouts === 1 && mine(uw).log.length === 1 && mine(uw).kept.length === 1, "что сервер принял, в счёте; остальное не пропало");

  // 7. Быстрая отметка: за прошлые дни принимается, отказ показывается
  const qm = browser(db); let mw = open(qm); await tick(60);
  await login(mw, "u6@test.kz", "password6");
  await until(() => mine(mw).log.length === 1);
  await go(mw, "#/quick");
  const dayBtn = $$(mw, "#qdays [data-d]").find(b => b.dataset.d === ds(6));
  click(mw, dayBtn); click(mw, $(mw, '#qmus [data-m="chest"]')); await tick();
  click(mw, $(mw, "#qsave")); await tick(80);
  await until(() => mine(mw).log.every(l => !l.pending));
  ok((await server(old)).workouts === 2, "отметка за 6 дней назад принята сервером");
  mw = open(qm, { now: new Date(Date.now() + 10 * 86400000) });
  await until(() => status(mw) === "user");
  await tick(80);
  await go(mw, "#/stats");
  const beforeKpi = $$(mw, ".kpis3 .kv")[0].textContent;
  await go(mw, "#/quick");
  click(mw, $$(mw, "#qdays [data-d]").find(b => b.dataset.d === ds(3))); click(mw, $(mw, '#qmus [data-m="lats"]')); await tick();
  click(mw, $(mw, "#qsave"));
  ok(await until(() => /Отметить можно только последние 7 дней/.test(text(mw, ".toasts"))), "отказ сервера показан человеку");
  await until(() => !mine(mw).log.some(l => l.date === ds(3)));
  ok(mine(mw).kept.some(l => l.date === ds(3)) && (await server(old)).workouts === 2, "непринятая отметка ушла из счёта и осталась на телефоне");
  ok(await until(() => $$(mw, ".kpis3 .kv")[0] && $$(mw, ".kpis3 .kv")[0].textContent === beforeKpi), "страница обновилась после отказа");
  // на новом телефоне мышцы быстрой отметки восстанавливаются из названия
  const qn = browser(db); let nw = open(qn); await tick(60);
  await login(nw, "u6@test.kz", "password6");
  await until(() => mine(nw).log.some(l => l.p === "quick"));
  ok(mine(nw).log.find(l => l.p === "quick").muscles.join() === "chest", "быстрая отметка на новом телефоне считается по тем же мышцам");

  // 8. Вторая запись за день и удаление
  const dUser = await newUser(db, 7, { now });
  const d = browser(db); let dw = open(d); await tick(60);
  await login(dw, "u7@test.kz", "password7");
  await pulled(dw);
  await go(dw, "#/d/start/d1"); click(dw, $(dw, "#done"));
  await until(async () => (await server(dUser)).workouts === 1 && !mine(dw).log[0].pending);
  await record(dw, 10, 30);
  ok(/Записано\. Баллы за сегодня уже начислены/.test(text(dw, "main")), "вторая запись за день: сообщение");
  await until(() => mine(dw).sessions.length === 1 && !mine(dw).sessions[0].pending);
  ok((await server(dUser)).points === 20 && mine(dw).log.length === 1, "баллы не начислены второй раз");
  await record(dw, 8, 40);
  await until(() => mine(dw).sessions.length === 2 && mine(dw).sessions.every(s => !s.pending));
  await go(dw, "#/stats");
  ok($$(dw, ".kpis3 .kv")[0].textContent === "1", "две записи за день: одна тренировка в статистике");
  ok((await onProfile(dw, "#/")).week === "1", "и в «Статистике» профиля");
  const d2 = browser(db); let d2w = open(d2); await tick(60);
  await login(d2w, "u7@test.kz", "password7");
  await until(() => mine(d2w).sessions.length === 2);
  const [s1, s2] = mine(dw).sessions.map(s => s.id);
  await go(dw, "#/session/" + s2);
  ok(/Удалить тренировку/.test(text(dw, "#ldel")), "кнопка называется «Удалить тренировку»");
  click(dw, $(dw, "#ldel"));
  await until(() => mine(dw).sessions.length === 1);
  ok(mine(dw).log.length === 1 && mine(dw).log[0].sid !== s2 && (await server(dUser)).points === 20 && (await db.query("SELECT count(*)::int AS n FROM workout_sessions WHERE id = $1", [s2]))[0].n === 0, "вторая запись удалена одна: день и баллы остались");
  d.down = () => true;
  await go(dw, "#/session/" + s1);
  click(dw, $(dw, "#ldel"));
  ok(await until(() => /Нет связи с сервером, тренировка не удалена/.test(text(dw, ".toasts"))) && mine(dw).sessions.length === 1, "без связи ничего не удаляется, человеку сказано");
  d.down = null;
  await tick(40);
  click(dw, $(dw, "#ldel"));
  await until(() => mine(dw).sessions.length === 0);
  ok(mine(dw).log.length === 0 && dw.location.hash === "#/stats", "последняя запись удалена вместе с отметкой дня");
  ok(await until(async () => { const s = await server(dUser); return s.points === 0 && s.workouts === 0; }), "на сервере нет ни строки, ни баллов");
  await go(dw, "#/"); await tick(40);
  { const p = await onProfile(dw, "#/"); ok(p.week === "0" && /^0\b/.test(p.points), "статистика показывает ноль"); }
  d2w = open(d2);
  ok(await until(() => mine(d2w).sessions.length === 0 && mine(d2w).log.length === 0), "другой телефон при открытии тоже всё убрал");
  await tick(40);

  // 9. Только гость: баллы за тренировки, серия Пн, Ср, Пт, время, открытое достижение
  const g = browser(db);
  g.store["fitwatch.v1"] = JSON.stringify({ done: { "start/squat": true, "lib/plank": true }, log: [] });
  let gw = open(g); await tick(80);
  ok(text(gw, "#badge") === "0", "просмотр видео баллов не даёт");
  await go(gw, "#/profile"); ok(/Изучаю технику/.test(text(gw, "main")), "достижение за технику на месте");
  g.store = dump(gw);
  g.store["fitwatch.v1"] = JSON.stringify({ log: [[3, "d1"], [5, "d2"], [7, "d3"]].map(([o, id]) => ({ date: ds(o), p: "start", d: id, points: 20 })) });
  gw.close(); g.w = null; gw = open(g); await tick(80);
  ok((await onProfile(gw, "#/")).streak === "3", "Пн, Ср, Пт: через три дня серия ещё жива");
  ok(/0 мин/.test(text(gw, ".bal-row.m-act")), "отмеченная тренировка без подходов: активность за сегодня 0 мин, время не выдумывается");
  await go(gw, "#/stats"); ok($$(gw, ".kpis3 .kl")[1].textContent === "Время не записано", "и в статистике");
  g.store = dump(gw);
  g.store["fitwatch.v1"] = JSON.stringify({ log: [[4, "d1"], [6, "d2"], [8, "d3"]].map(([o, id]) => ({ date: ds(o), p: "start", d: id, points: 20 })), seen: ["first", "streak3"], lvl: 2 });
  gw.close(); g.w = null; gw = open(g, { hash: "#/profile" }); await tick(80);
  ok($$(gw, ".bd.got b").some(b => b.textContent === "Серия 3"), "серия прервалась, открытое достижение не закрылось");
  ok((await onProfile(gw, "#/")).streak === "0", "четыре дня без тренировки: серия прервалась");
  ok(text(gw, "#stepscard").includes(gw.Guide.WHERE_DATA), "шаг про вход обещает правду: " + text(gw, "#stepscard"));

  // 10. Страница нарисовалась раньше ответа сервера: обновляется на месте, прокрутка не сбивается
  const r = browser(db); r.jar = Object.assign({}, a.jar);
  const rw = open(r, { scrollY: 640, hash: "#/profile", delay: (p, m) => (m === "GET" && (p === "/api/workouts" || p === "/api/sessions") ? 160 : 0) });
  await until(() => status(rw) === "user");
  ok(text(rw, ".stats .card.stat .big").trim() === "0", "пока журнал идёт, на экране ноль: " + text(rw, ".stats .card.stat .big"));
  ok(await until(() => text(rw, ".stats .card.stat .big").trim() !== "0"), "ответ пришёл: страница обновилась сама: " + text(rw, ".stats .card.stat .big"));
  ok(r.scrolls[r.scrolls.length - 1] === 640, "прокрутка осталась на месте: " + r.scrolls.join());
  ok(!rw.document.getElementById("app").classList.contains("enter"), "перерисовка без появления страницы заново");

  // 11. Вторая вкладка и удаление аккаунта
  const last = browser(db); let lw = open(last); await tick(60);
  const del = await newUser(db, 8, { now });
  await login(lw, "u8@test.kz", "password8"); await pulled(lw);
  const delId = who(lw), jar = Object.assign({}, last.jar);
  await del.call("POST", "/api/auth/logout", {});
  last.jar = {}; // в другой вкладке вышли
  lw.localStorage.removeItem("fitwatch.who");
  lw.dispatchEvent(new lw.StorageEvent("storage", { key: "fitwatch.who" }));
  ok(await until(() => status(lw) === "anon") && !/Игрок8/.test(text(lw, "main")), "вышли в другой вкладке: и здесь гостевое состояние");
  last.jar = jar;
  await login(lw, "u8@test.kz", "password8"); await pulled(lw);
  await go(lw, "#/account"); await until(() => !!$(lw, "#delacc"));
  click(lw, $(lw, "#delacc")); $(lw, "#delpw").value = "password8"; submit(lw, $(lw, "#delform"));
  ok(await until(() => status(lw) === "anon") && await until(() => lw.localStorage.getItem("fitwatch.v1.u." + delId) === null), "аккаунт удалён: и его записи на этом телефоне");

  const errs = [a, t, k, k2, q, q2, u, qm, qn, d, d2, g, r, last].flatMap(b => b.errors);
  ok(errs.length === 0, "нет ошибок скриптов: " + errs.slice(0, 3).join(" | "));
  console.log(`\n${n - failed} из ${n} проверок пройдено`);
  await db.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("СБОЙ СЦЕНАРИЯ:", e); process.exit(2); });
