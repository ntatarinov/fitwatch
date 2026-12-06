// Готовность сегодня (#/ready): карточка в «Тренировках», совет по ответам, причины, разгрузка после 6 недель подряд.
// Запуск: npm i --no-save jsdom && node test-ui/ready-flow.js.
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

const pick = (w, name, v) => { const el = $(w, `#rform input[name="${name}"][value="${v}"]`); el.checked = true; };

(async () => {
  // 1. Карточка в «Тренировках», ответы, совет
  {
    const { w, errors } = boot({ state: { name: "Тест", me: ME, sleep: [{ date: dayStr(0), hours: 5, quality: 2 }] } });
    await go(w, "#/programs");
    ok(/Готовность сегодня/.test(text(w, ".ready-ask")) && /Отметить/.test(text(w, ".ready-ask")), "в «Тренировках» — вопрос о готовности");
    await go(w, "#/ready");
    ok($(w, '#rform input[name="sleep"]').value === "5", "сон подставлен из дневника сна");
    submit(w, $(w, "#rform")); await tick();
    ok(/мышцы и силы/.test(text(w, "#rerr")), "без ответов совета нет");
    pick(w, "sore", 0); pick(w, "energy", 4);
    submit(w, $(w, "#rform")); await tick(40);
    ok(/Сегодня полегче/.test(text(w, ".ready-res")) && /меньше 6 часов/.test(text(w, ".ready-res")), "недосып → «полегче» с причиной");
    ok(stateOf(w).ready.length === 1 && stateOf(w).ready[0].sleep === 5, "отметка сохранена");
    $(w, '#rform input[name="sleep"]').value = "8"; pick(w, "sore", 0); pick(w, "energy", 4);
    submit(w, $(w, "#rform")); await tick(40);
    ok(/Как обычно/.test(text(w, ".ready-res")) && stateOf(w).ready.length === 1, "обновление за тот же день: «как обычно», запись одна");
    pick(w, "sick", "below"); submit(w, $(w, "#rform")); await tick(40);
    ok(/восстановление/.test(text(w, ".ready-res")) && /ниже шеи/.test(text(w, ".ready-res")) && !!$(w, '.ready-res a[href="#/cardio/z2"]'), "температура → восстановление, ссылка на лёгкую ходьбу");
    await go(w, "#/programs");
    ok(/Сегодня восстановление/.test(text(w, ".ready-sum")), "в «Тренировках» — сегодняшний совет");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  // 2. Шесть недель подряд → предложение разгрузки; начать разгрузку
  {
    const log = [];
    const pad2 = n => String(n).padStart(2, "0"), fmt = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    const now = new Date(); const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    for (let wk = 1; wk <= 6; wk++) for (const off of [1, 3]) { const d = new Date(mon); d.setDate(d.getDate() - 7 * wk + off); log.push({ date: fmt(d), p: "start", d: "d1", points: 20 }); }
    const { w, errors } = boot({ state: { name: "Тест", me: ME, log } });
    await go(w, "#/programs");
    ok(/6 недель тренировок подряд — пора разгрузиться/.test(text(w, ".ready-deload")), "после 6 недель подряд — предложение разгрузки");
    await go(w, "#/ready");
    click(w, $(w, "#deload")); await tick(40);
    ok(stateOf(w).deload === dayStr(0) && /Идёт неделя разгрузки/.test(text(w, ".ready-deload")), "неделя разгрузки начата");
    await go(w, "#/programs");
    ok(/Неделя разгрузки/.test(text(w, ".ready-deload")) && !/пора разгрузиться/.test(text(w, "main")), "в «Тренировках» — подсказка на неделю разгрузки вместо предложения");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
  }

  // 3. Цель «похудеть»: карточка «без потери мышц» с силовыми и белком; при другой цели её нет
  {
    const lose = Object.assign({}, ME, { goal: "lose", sex: "m", age: 40, height: 180, weight: 90 });
    const { w, errors } = boot({ state: { name: "Тест", me: lose, log: [{ date: dayStr(1), p: "start", d: "d1", points: 20 }, { date: dayStr(2), p: "cardio", d: "jwalk", points: 20 }],
      food: [{ date: dayStr(0), name: "Курица", kcal: 300, p: 60, f: 5, c: 0 }, { date: dayStr(1), name: "Творог", kcal: 200, p: 30, f: 5, c: 5 }] } });
    await go(w, "#/programs");
    const card = text(w, ".lose-card");
    ok(/Похудение без потери мышц/.test(card) && /1 из 2/.test(card), "силовые за 7 дней: 1 из 2 (кардио не считается): " + card);
    ok(/60 из 162 г/.test(card), "белок сегодня 60 из нормы 162 г (1,8 г × 90 кг)");
    ok(!!$(w, '.lose-card a[href="#/body/weight"]') && !!$(w, '.lose-card a[href="#/food"]'), "ссылки на вес по неделям и питание");
    ok(errors.length === 0, "без ошибок: " + errors.join(" | "));
    const other = boot({ state: { name: "Тест", me: ME } });
    await go(other.w, "#/programs");
    ok(!$(other.w, ".lose-card"), "при цели «здоровье» карточки нет");
  }

  console.log(`\nпроверок: ${n}, не прошло: ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("СБОЙ СЦЕНАРИЯ:", e); process.exit(2); });
