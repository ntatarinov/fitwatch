// Тест формы (#/fit): ссылка из «Тренировок», ввод, таймер, сохранение, оценка по нормам, повтор и история, без профиля — без оценки.
// Запуск: npm i --no-save jsdom && node test-ui/fit-flow.js.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const ROOT = path.join(__dirname, "..");

function boot({ state, ui } = {}) {
  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>");
  const errors = [], vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e.stack || e).split("\n")[0])); vc.on("error", e => errors.push(String(e)));
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.scrollTo = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null;
    w.localStorage.setItem("fitwatch.ui", JSON.stringify(ui || { mode: "pro", onboarded: true, welcomeOff: true }));
    if (state !== undefined) w.localStorage.setItem("fitwatch.v1", JSON.stringify(state));
    w.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: "Нужно войти" }) });
  } });
  return { w: dom.window, errors };
}
const tick = (ms = 15) => new Promise(r => setTimeout(r, ms));
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent.replace(/ /g, " ");
const go = async (w, h, ms = 60) => { w.location.hash = h; await tick(ms); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const submit = (w, f) => f.dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
const stateOf = w => JSON.parse(w.localStorage.getItem("fitwatch.v1"));
const pad = n => String(n).padStart(2, "0");
const dayStr = off => { const d = new Date(Date.now() - off * 86400000); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const ME = { goal: "health", level: 1, days: 3, minutes: 30, place: "home", limits: [], sex: "m", age: 25, height: 180, weight: 80 };
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

(async () => {
  // 1. Из «Тренировок» на тест; ввод, сохранение, оценка
  {
    const { w, errors } = boot({ state: { name: "Тест", me: ME } });
    await go(w, "#/programs");
    const link = $(w, 'a[href="#/fit"]');
    ok(!!link && /Тест формы/.test(link.textContent), "в «Тренировках» есть ссылка «Тест формы»");
    await go(w, "#/fit");
    ok(/Тест формы/.test(text(w, "h1")) && $$(w, ".fit-test").length === 5, "пять тестов на странице");
    ok(!$(w, ".card.warn"), "профиль заполнен: нет просьбы указать пол и возраст");
    ok($(w, 'input[name="pushVariant"][value="full"]').checked, "мужчине по умолчанию — полные отжимания");
    const f = $(w, "#fitform");
    submit(w, f); await tick();
    ok(/хотя бы один/.test(text(w, "#fiterr")), "пустая форма не сохраняется");
    f.elements.balance.value = "60"; submit(w, f); await tick();
    ok(/Баланс на одной ноге: от 0 до 45/.test(text(w, "#fiterr")), "баланс больше 45 секунд не принимается");
    f.elements.balance.value = "30"; f.elements.push.value = "30"; f.elements.rhr.value = "64"; f.elements.plank.value = "70";
    submit(w, f); await tick(40);
    const st = stateOf(w);
    ok(st.fit.length === 1 && st.fit[0].push === 30 && st.fit[0].balance === 30 && st.fit[0].pushVariant === "full" && st.fit[0].date === dayStr(0) && st.fit[0].chair === undefined, "сохранены четыре результата за сегодня: " + JSON.stringify(st.fit));
    ok(/Очень хорошо/.test(text(w, '.fit-res[data-t="push"]')), "30 отжиманий в 25 лет — «Очень хорошо» (CSEP 29–35)");
    ok(/Ниже среднего для возраста/.test(text(w, '.fit-res[data-t="balance"]')) && /44,7/.test(text(w, '.fit-res[data-t="balance"]')), "баланс 30 с в 25 лет — ниже среднего 44,7");
    ok(/В обычном диапазоне/.test(text(w, '.fit-res[data-t="rhr"]')), "пульс 64 — в обычном диапазоне");
    ok(/норм для планки нет/.test(text(w, '.fit-res[data-t="plank"]')), "у планки нет выдуманной нормы");
    ok(/30 раз/.test(text(w, '.fit-res[data-t="push"]')), "число с правильной формой слова: «30 раз»");
    ok(/Следующий тест/.test(text(w, "main")), "показана дата следующего теста");
    ok(!!$(w, 'a[href="#/p/balance50"]'), "баланс ниже среднего — ссылка на программу «Баланс и устойчивость 50+»");
    ok(errors.length === 0, "без ошибок в консоли: " + errors.join(" | "));
  }

  // 2. Прошлый тест месяц назад: сравнение и история; таймер баланса берёт лучшую попытку
  {
    const old = { date: dayStr(30), push: 26, balance: 40, rhr: 70, pushVariant: "full" };
    const { w, errors } = boot({ state: { name: "Тест", me: ME, fit: [old] } });
    await go(w, "#/fit");
    ok(/Пора повторить тест/.test(text(w, "main")), "через 30 дней приложение зовёт повторить");
    const f = $(w, "#fitform");
    f.elements.balance.value = "41";
    const btn = $(w, '[data-timer="balance"]');
    click(w, btn); await tick(30);
    ok(btn.textContent === "Стоп", "таймер баланса запущен");
    click(w, btn); await tick(10);
    ok(f.elements.balance.value === "41", "короткая попытка не затирает лучшую: " + f.elements.balance.value);
    f.elements.push.value = "28"; f.elements.rhr.value = "66";
    submit(w, f); await tick(40);
    ok(/лучше/.test(text(w, '.fit-res[data-t="push"]')) && /лучше/.test(text(w, '.fit-res[data-t="rhr"]')) && /лучше/.test(text(w, '.fit-res[data-t="balance"]')), "сравнение с прошлым разом: отжимания, пульс и баланс лучше");
    ok($$(w, ".fit-hist tbody tr").length === 2, "в истории два теста");
    ok(errors.length === 0, "без ошибок в консоли: " + errors.join(" | "));
  }

  // 3. Без пола и возраста — только числа и просьба заполнить профиль; уход со страницы останавливает таймер
  {
    const { w, errors } = boot({ state: { name: "Тест" } });
    await go(w, "#/fit");
    ok(/Нужны пол и возраст/.test(text(w, ".card.warn")) && !!$(w, '.card.warn a[href="#/profile"]'), "без профиля — просьба указать пол и возраст со ссылкой");
    const f = $(w, "#fitform");
    f.elements.push.value = "20"; submit(w, f); await tick(40);
    ok(!$(w, '.fit-res[data-t="push"] .pill') && /пол и возраст/.test(text(w, '.fit-res[data-t="push"]')), "без профиля нет оценки, есть пояснение");
    click(w, $(w, '[data-timer="plank"]')); await tick(30);
    await go(w, "#/programs");
    await go(w, "#/fit");
    ok(/0:00/.test(text(w, "#clk-plank")) && /Засечь/.test(text(w, '[data-timer="plank"]')), "после ухода со страницы таймер остановлен и сброшен");
    ok(errors.length === 0, "без ошибок в консоли: " + errors.join(" | "));
  }

  console.log(`\nпроверок: ${n}, не прошло: ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("СБОЙ СЦЕНАРИЯ:", e); process.exit(2); });
