const test = require("node:test"), assert = require("node:assert/strict");

function fakeStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
}
function fresh(storage) {
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true, writable: true });
  delete require.cache[require.resolve("../guide.js")];
  return require("../guide.js");
}

test("по умолчанию режим Lite, приветствие ещё не показано", () => {
  const G = fresh(fakeStorage());
  assert.equal(G.mode(), "lite");
  assert.equal(G.isPro(), false);
  assert.equal(G.needsOnboarding(), true);
});

test("режим сохраняется, неверное значение не принимается, подписчик вызывается только при смене", () => {
  const s = fakeStorage(), G = fresh(s);
  const seen = [];
  G.onMode(m => seen.push(m));
  assert.equal(G.setMode("pro"), true);
  assert.equal(G.setMode("pro"), true);
  assert.equal(G.setMode("admin"), false);
  assert.equal(G.mode(), "pro");
  assert.deepEqual(seen, ["pro"]);
  assert.equal(JSON.parse(s.getItem("fitwatch.ui")).mode, "pro");
  assert.equal(fresh(s).mode(), "pro", "после перезагрузки режим на месте");
});

test("испорченные настройки не ломают приложение", () => {
  for (const bad of ["{не json", "null", "[]", '{"mode":"hacker","tips":[1,2],"onboarded":"yes"}']) {
    const s = fakeStorage(); s.setItem("fitwatch.ui", bad);
    const G = fresh(s);
    assert.equal(G.mode(), "lite", bad);
    assert.equal(G.needsOnboarding(), true, bad);
    assert.equal(G.tip("me").includes("data-tip=\"me\""), true, bad);
  }
});

test("без хранилища всё работает до закрытия страницы", () => {
  const G = fresh({ getItem() { throw new Error("запрещено"); }, setItem() { throw new Error("запрещено"); } });
  assert.doesNotThrow(() => G.setMode("pro"));
  assert.equal(G.mode(), "pro");
  assert.doesNotThrow(() => G.finishOnboarding("simple"));
});

test("первые шаги: прогресс и текущий шаг считаются из состояния", () => {
  const G = fresh(fakeStorage());
  let s = G.steps({});
  assert.deepEqual([s.done, s.total, s.pct, s.complete, s.current.id], [0, 4, 0, false, "plan"]);
  s = G.steps({ hasPlan: true, workouts: 1, nextHref: "#/pd/w2" });
  assert.deepEqual([s.done, s.pct, s.current.id], [2, 50, "food"]);
  s = G.steps({ hasPlan: true, workouts: 0, nextHref: "#/pd/w1" });
  assert.equal(s.current.id, "workout");
  assert.equal(s.current.href, "#/pd/w1", "шаг «тренировка» ведёт к следующему дню плана");
  s = G.steps({ hasPlan: true, workouts: 3, foodEntries: 2, loggedIn: true });
  assert.deepEqual([s.complete, s.current, s.pct], [true, null, 100]);
  assert.ok(G.steps({}).list.every(x => x.title && x.hint && /^#\//.test(x.href)));
});

test("подсказки: показываются новичку, исчезают после «Понятно», в Pro скрыты, неизвестные пустые", () => {
  const G = fresh(fakeStorage());
  assert.match(G.tip("library"), /data-tip-x="library"/);
  assert.equal(G.tip("нет такой"), "");
  G.dismissTip("library");
  assert.equal(G.tip("library"), "");
  assert.match(G.tip("food"), /class="tip"/);
  G.setMode("pro");
  assert.equal(G.tip("food"), "", "в Pro подсказок нет");
  G.setMode("lite");
  G.resetTips();
  assert.match(G.tip("library"), /class="tip"/, "после сброса подсказки вернулись");
  G.dismissTip("__proto__"); G.dismissTip("constructor"); // чужие ключи в хранилище не попадают
  assert.equal(G.tip("constructor"), "");
  assert.equal(G.tip("toString"), "");
  assert.deepEqual(Object.keys(G.read().tips), []);
});

test("приветствие: один раз; выбор режима записывается", () => {
  const G = fresh(fakeStorage());
  G.finishOnboarding("pro");
  assert.equal(G.needsOnboarding(), false);
  assert.equal(G.mode(), "pro");
  const G2 = fresh(fakeStorage());
  G2.finishOnboarding();
  assert.equal(G2.mode(), "lite");
});

test("приветствие: один стартовый экран, прежнего тура из слайдов нет", () => {
  const G = fresh(fakeStorage());
  assert.equal(G.SLIDES.length, 1);
  assert.equal(G.SLIDES[0].id, "hello");
  assert.deepEqual(G.slidesFor("prompt").map(s => s.id), ["hello"]);
  assert.deepEqual(G.slidesFor("ios").map(s => s.id), ["hello"]);
  G.SLIDES.forEach(s => assert.ok(s.title.length > 5 && s.text.length > 20, s.id));
});

test("прежнее название режима simple читается как lite", () => {
  const s = fakeStorage(); s.setItem("fitwatch.ui", JSON.stringify({ mode: "simple", onboarded: true }));
  const G = fresh(s);
  assert.equal(G.mode(), "lite");
  assert.equal(G.needsOnboarding(), false);
});

test("разделы: переключателей нет, все разделы включены в любом режиме, прежний выбор человека не действует", () => {
  const st = fakeStorage(), G = fresh(st);
  assert.deepEqual(G.modules(), G.MODULE_IDS);
  assert.equal(G.show("rating"), true); assert.equal(G.show("sleep"), true); assert.equal(G.show("trainers"), true);
  G.setMode("pro"); assert.deepEqual(G.modules(), G.MODULE_IDS);
  assert.equal(G.setModules, undefined); assert.equal(G.toggleModule, undefined);
  st.setItem(G.KEY, JSON.stringify({ mode: "lite", modules: ["food"] }));
  assert.deepEqual(fresh(st).modules(), G.MODULE_IDS, "прежний выбор разделов их не прячет");
});

test("единицы измерения: по умолчанию км, кг, см; выбор сохраняется; неверное не принимается", () => {
  const st = fakeStorage(), G = fresh(st);
  assert.deepEqual(G.units(), { dist: "km", weight: "kg", height: "cm" });
  const seen = []; G.onPrefs(k => seen.push(k));
  assert.equal(G.setUnit("dist", "mi"), true); assert.equal(G.setUnit("weight", "lb"), true); assert.equal(G.setUnit("height", "ft"), true);
  assert.deepEqual(G.units(), { dist: "mi", weight: "lb", height: "ft" });
  assert.deepEqual(seen, ["units", "units", "units"]);
  assert.deepEqual(fresh(st).units(), { dist: "mi", weight: "lb", height: "ft" }, "после перезагрузки выбор на месте");
  assert.equal(G.setUnit("weight", "stone"), false); assert.equal(G.setUnit("speed", "kmh"), false); assert.equal(G.setUnit("__proto__", "kg"), false);
  assert.equal(G.units().weight, "lb", "неверное значение выбор не меняет");
  st.setItem(G.KEY, JSON.stringify({ mode: "lite", units: { dist: "parsec", weight: "lb" } }));
  assert.deepEqual(fresh(st).units(), { dist: "km", weight: "lb", height: "cm" }, "битое значение заменяется умолчанием по каждому полю");
});

test("тема: auto, light, dark; неверное значение не принимается; подписчик слышит любое изменение", () => {
  const G = fresh(fakeStorage());
  const seen = [];
  G.onPrefs(k => seen.push(k));
  assert.equal(G.theme(), "dark", "по умолчанию чёрная, как в макете");
  assert.equal(G.setTheme("dark"), true);
  assert.equal(G.setTheme("neon"), false);
  assert.equal(G.theme(), "dark");
  G.setMode("pro"); G.setUnit("weight", "lb");
  assert.deepEqual(seen, ["theme", "mode", "units"]);
});

test("первые шаги: без питания шаг про еду не показывается", () => {
  const G = fresh(fakeStorage());
  const s = G.steps({ useFood: false });
  assert.equal(s.total, 3);
  assert.ok(!s.list.some(x => x.id === "food"));
  assert.equal(G.steps({}).total, 4);
});

test("приветствие передаёт режим и закрывается один раз", () => {
  const G = fresh(fakeStorage());
  assert.equal(G.needsOnboarding(), true);
  G.finishOnboarding("pro");
  assert.equal(G.mode(), "pro"); assert.equal(G.needsOnboarding(), false);
});

test("стартовый экран при каждом заходе, пока не вошёл; после входа нет; отключается в настройках", () => {
  const s = fakeStorage(), G = fresh(s);
  assert.equal(G.welcomeEnabled(), true);
  assert.equal(G.shouldWelcome(false), true);
  assert.equal(G.shouldWelcome(true), false, "вошедшему не показываем");
  G.finishOnboarding("lite");
  assert.equal(G.shouldWelcome(false), true, "и после «Пропустить» он откроется при следующем заходе");
  const seen = []; G.onPrefs(k => seen.push(k));
  assert.equal(G.setWelcome(false), true);
  assert.equal(G.shouldWelcome(false), false);
  assert.equal(fresh(s).welcomeEnabled(), false, "после перезагрузки выбор на месте");
  G.setWelcome(true);
  assert.equal(G.shouldWelcome(false), true);
  assert.deepEqual(seen, ["welcome", "welcome"]);
});

test("память о входе: записывается только при изменении и переживает перезагрузку", () => {
  const s = fakeStorage(), G = fresh(s);
  assert.equal(G.wasSignedIn(), false);
  G.markSignedIn(false);
  assert.equal(s.getItem(G.KEY), null, "гостю настройки не записываем");
  G.markSignedIn(true);
  assert.equal(fresh(s).wasSignedIn(), true);
  G.markSignedIn(false);
  assert.equal(fresh(s).wasSignedIn(), false);
});

test("ступень пути: по умолчанию не выбрана, хранится 1–3, мусор отбрасывается, смена сообщает подписчикам", () => {
  const st = fakeStorage(), G = fresh(st);
  assert.equal(G.stage(), 0);
  assert.equal(G.stageSeen(), 0);
  assert.equal(st.getItem(G.KEY), null, "чтение ничего не записывает");
  let fired = 0; G.onPrefs(() => { fired++; });
  G.setStage(2);
  assert.equal(G.stage(), 2); assert.equal(fired, 1);
  G.setStage(7); assert.equal(G.stage(), 0, "неизвестная ступень сбрасывается");
  G.markStageSeen(3); assert.equal(G.stageSeen(), 3); assert.equal(fired, 2, "отметка «видел» подписчиков не тревожит");
  st.setItem(G.KEY, JSON.stringify({ stage: "2", stageSeen: 9 }));
  assert.equal(G.stage(), 0); assert.equal(G.stageSeen(), 0, "строки и числа вне 1–3 не принимаются");
});
