// Кардио для сердца (#/cardio): норма ВОЗ, зоны по возрасту, тренировка на таймере (время подменено), засчёт дня и минут, остановка, отправка на сервер.
// Запуск: npm i --no-save jsdom && node test-ui/cardio-flow.js.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const ROOT = path.join(__dirname, "..");

function boot({ state, own, routes } = {}) {
  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>");
  const errors = [], vc = new VirtualConsole(), calls = [];
  vc.on("jsdomError", e => errors.push(String(e.stack || e).split("\n")[0])); vc.on("error", e => errors.push(String(e)));
  const clock = { shift: 0 };
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.scrollTo = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null;
    const real = w.Date.now.bind(w.Date); w.Date.now = () => real() + clock.shift; // перемотка времени таймера
    w.localStorage.setItem("fitwatch.ui", JSON.stringify({ mode: "pro", onboarded: true, welcomeOff: true }));
    if (state !== undefined) w.localStorage.setItem("fitwatch.v1", JSON.stringify(state));
    if (own !== undefined) { w.localStorage.setItem("fitwatch.who", "u1"); w.localStorage.setItem("fitwatch.v1.u.u1", JSON.stringify(own)); }
    w.fetch = async (u, init) => {
      init = init || {};
      const U = new URL(u, "http://localhost"), method = init.method || "GET", body = init.body ? JSON.parse(init.body) : undefined;
      calls.push({ method, path: U.pathname, body });
      const r = (routes && routes(method, U.pathname, body)) || { status: 401, body: { error: "Нужно войти" } };
      return { ok: r.status < 400, status: r.status, json: async () => r.body };
    };
  } });
  return { w: dom.window, errors, calls, clock };
}
const tick = (ms = 15) => new Promise(r => setTimeout(r, ms));
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent.replace(/ /g, " ");
const go = async (w, h, ms = 60) => { w.location.hash = h; await tick(ms); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const keyOf = w => { const who = w.localStorage.getItem("fitwatch.who"); return who ? "fitwatch.v1.u." + who : "fitwatch.v1"; };
const stateOf = w => JSON.parse(w.localStorage.getItem(keyOf(w)));
const pad = n => String(n).padStart(2, "0");
const dayStr = off => { const d = new Date(Date.now() - off * 86400000); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const ME = { goal: "health", level: 1, days: 3, minutes: 30, place: "home", limits: [], sex: "m", age: 40, height: 180, weight: 80 };
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

(async () => {
  // 1. Страница кардио: норма, зоны по возрасту, три тренировки
  {
    const { w, errors } = boot({ state: { name: "Тест", me: ME, cardio: [{ date: dayStr(2), id: "z2", min: 40 }, { date: dayStr(9), id: "z2", min: 40 }] } });
    await go(w, "#/programs");
    ok(!!$(w, 'a[href="#/cardio"]'), "в «Тренировках» есть «Кардио для сердца»");
    await go(w, "#/cardio");
    ok(/40\s*из 150 мин/.test(text(w, ".cardio-week")) && /Осталось 110 мин/.test(text(w, ".cardio-week")), "за 7 дней 40 из 150 минут (старая запись не считается)");
    ok($$(w, ".cardio-s").length === 3, "три тренировки");
    ok(/около 180/.test(text(w, "main")) && /108–126/.test(text(w, ".zones .z2")), "для 40 лет максимум 180, зона 2 — 108–126");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  // 2. Японская ходьба целиком: смены темпа, пауза, засчёт дня, минуты на главной
  {
    const { w, errors, clock } = boot({ state: { name: "Тест", me: ME } });
    await go(w, "#/cardio/jwalk");
    ok(/Японская/.test(text(w, "h1")) && /30:00/.test(text(w, "#crclock")), "экран тренировки: 30 минут");
    click(w, $(w, "#crstart")); await tick(300);
    ok(/Быстро · 1 из 5/.test(text(w, "#crphase")) && /126–162 уд\/мин/.test(text(w, "#crbpm")) && $(w, "#crun").dataset.kind === "work", "первый отрезок: быстро, пульс 126–162");
    clock.shift += 200 * 1000; await tick(300);
    ok(/Спокойно · 1 из 5/.test(text(w, "#crphase")) && /2:40/.test(text(w, "#crclock")), "через 200 с — спокойно, осталось 2:40");
    click(w, $(w, "#crpause")); clock.shift += 600 * 1000; await tick(300);
    ok(/2:40/.test(text(w, "#crclock")) && /Продолжить/.test(text(w, "#crpause")), "на паузе время стоит");
    click(w, $(w, "#crpause")); clock.shift += 1600 * 1000; await tick(400);
    ok(/Готово/.test(text(w, "#crphase")) && /Тренировка дня засчитана/.test(text(w, "#crcue")), "в конце — готово, тренировка дня засчитана");
    const st = stateOf(w);
    ok(st.cardio.length === 1 && st.cardio[0].min === 30 && st.cardio[0].id === "jwalk", "записано 30 минут японской ходьбы");
    ok(st.log.length === 1 && st.log[0].p === "cardio" && st.log[0].d === "jwalk" && st.log[0].points === 20 && /Японская/.test(st.log[0].t), "в журнале — тренировка дня «кардио», 20 баллов");
    await go(w, "#/profile");
    ok(/30 мин/.test(text(w, ".trio")), "в профиле в «Время» 30 мин: " + text(w, ".trio"));
    // второе кардио за день — только минуты
    await go(w, "#/cardio/z2");
    click(w, $(w, "#crstart")); await tick(100);
    clock.shift += 12 * 60 * 1000 + 5000; await tick(300);
    click(w, $(w, "#crstop")); await tick(50);
    ok(/Засчитано/.test(text(w, "#crphase")) && /уже была отмечена/.test(text(w, "#crcue")), "второе кардио за день: минуты добавлены, день не дублируется");
    const st2 = stateOf(w);
    ok(st2.cardio.length === 2 && st2.cardio[1].min === 12 && st2.log.length === 1, "досрочно — засчитано 12 минут, журнал не вырос");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  // 3. Меньше 5 минут не засчитывается; уход со страницы останавливает таймер
  {
    const { w, errors, clock } = boot({ state: { name: "Тест" } });
    await go(w, "#/cardio");
    ok(/Укажите возраст/.test(text(w, "main")) && /60–70%/.test(text(w, ".zones .z2")), "без возраста — зоны в процентах и просьба указать возраст");
    await go(w, "#/cardio/x4");
    ok(/Только для тренированных/.test(text(w, ".card.warn")), "у 4×4 есть предупреждение");
    click(w, $(w, "#crstart")); await tick(100);
    ok(/Зона 1–2/.test(text(w, "#crbpm")), "без возраста — номер зоны вместо ударов");
    clock.shift += 3 * 60 * 1000; await tick(300);
    click(w, $(w, "#crstop")); await tick(50);
    ok(/Меньше 5 минут/.test(text(w, "#crcue")) && !(stateOf(w).cardio || []).length, "3 минуты не засчитываются");
    click(w, $(w, "#crstart")); await tick(100);
    await go(w, "#/programs");
    clock.shift += 50 * 60 * 1000; await tick(400);
    ok(!(stateOf(w).cardio || []).length && !(stateOf(w).log || []).length, "ушли со страницы — таймер остановлен, ничего не записано");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  // 4. Вошедший: кардио уходит на сервер как тренировка дня
  {
    const USER = { id: "u1", name: "Тест", email: "t@t.kz", isTrainer: false, isAdmin: false, ratingOptIn: false, hasPassword: true, telegram: { linked: false } };
    const routes = (m, p) => {
      if (p === "/api/me") return { status: 200, body: { user: USER, profile: { goal: "health", sex: "m", age: 40 }, stats: { points: 0, streak: 0, workouts: 0 } } };
      if (p === "/api/workouts" && m === "GET") return { status: 200, body: { items: [] } };
      if (p === "/api/sessions" && m === "GET") return { status: 200, body: { items: [] } };
      if (p === "/api/workouts" && m === "POST") return { status: 201, body: { ok: true, points: 20, bonus: 0 } };
      return { status: 200, body: { items: [] } };
    };
    const { w, errors, calls, clock } = boot({ own: { name: "Тест", me: ME }, routes });
    await tick(200);
    await go(w, "#/cardio/jwalk");
    click(w, $(w, "#crstart")); await tick(100);
    clock.shift += 31 * 60 * 1000; await tick(500);
    const sent = calls.find(c => c.method === "POST" && c.path === "/api/workouts");
    ok(!!sent && sent.body.program === "cardio" && sent.body.dayId === "jwalk" && /Японская/.test(sent.body.title), "кардио отправлено на сервер: " + JSON.stringify(sent && sent.body));
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  console.log(`\nпроверок: ${n}, не прошло: ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("СБОЙ СЦЕНАРИЯ:", e); process.exit(2); });
