// Готовность сегодня и разгрузочная неделя: правила совета и подсчёт недель подряд.
const test = require("node:test"), assert = require("node:assert/strict");
const R = require("../ready.js");
const ok = { sleep: 7.5, sore: 0, energy: 4, sick: "none", pain: false };

test("совет на день: как обычно, полегче, восстановление", () => {
  assert.equal(R.assess(ok, 0).level, "go");
  assert.equal(R.assess(Object.assign({}, ok, { sleep: 5 }), 0).level, "light");
  assert.equal(R.assess(Object.assign({}, ok, { sore: 2 }), 0).level, "light");
  assert.equal(R.assess(Object.assign({}, ok, { energy: 2 }), 0).level, "light");
  assert.equal(R.assess(ok, 3).level, "light", "три тяжёлых дня подряд");
  assert.equal(R.assess(ok, 2).level, "go");
  assert.equal(R.assess(Object.assign({}, ok, { sleep: 5, energy: 1 }), 0).level, "rest");
  assert.equal(R.assess(Object.assign({}, ok, { sick: "below" }), 0).level, "rest");
  assert.equal(R.assess(Object.assign({}, ok, { sick: "above" }), 0).level, "light");
  const p = R.assess(Object.assign({}, ok, { pain: true }), 0);
  assert.equal(p.level, "light"); assert.match(p.reasons.join(" "), /врачу/);
  assert.equal(R.assess(Object.assign({}, ok, { sleep: null }), 0).level, "go", "без сна — по остальным ответам");
});

test("запись дня из формы", () => {
  assert.deepEqual(R.entry("2026-12-06", { sleep: "6,5", sore: "1", energy: "3", sick: "above", pain: true }), { date: "2026-12-06", sleep: 6.5, sore: 1, energy: 3, sick: "above", pain: true });
  assert.equal(R.entry("2026-12-06", { sleep: "7", sore: "", energy: "3" }), null);
  assert.equal(R.entry("2026-12-06", { sleep: "20", sore: "1", energy: "3" }), null);
  assert.equal(R.entry("2026-12-06", { sleep: "", sore: "0", energy: "5", sick: "zzz" }).sick, "none");
});

test("тяжёлые дни подряд и недели подряд с разгрузкой", () => {
  assert.equal(R.hardDays(["2026-12-05", "2026-12-04", "2026-12-03", "2026-12-01"], "2026-12-06"), 3);
  assert.equal(R.hardDays(["2026-12-06", "2026-12-04"], "2026-12-06"), 0);
  // 2026-12-07 — понедельник
  assert.equal(R.monday(R.dayNum("2026-12-09")), R.dayNum("2026-12-07"));
  const weeks = []; for (let w = 0; w < 7; w++) { const base = R.dayNum("2026-12-07") - 7 * w; weeks.push(new Date((base + 1) * 864e5).toISOString().slice(0, 10), new Date((base + 3) * 864e5).toISOString().slice(0, 10)); }
  // сегодня понедельник, текущая неделя пустая: считаются 6 прошлых полных недель
  const d6 = weeks.filter(d => d < "2026-12-07");
  assert.equal(R.weeksInRow(d6, "2026-12-07"), 6);
  assert.equal(R.weeksInRow(weeks, "2026-12-10"), 7, "текущая неделя с двумя тренировками тоже считается");
  assert.equal(R.weeksInRow(d6, "2026-12-07", "2026-11-18"), 2, "разгрузка обнуляет счёт: недели после её недели");
  assert.equal(R.weeksInRow(["2026-12-01"], "2026-12-07"), 0);
  assert.equal(R.deloadDue(6, NaN), true); assert.equal(R.deloadDue(5, 8.5), true); assert.equal(R.deloadDue(5, 7), false); assert.equal(R.deloadDue(4, 9), false);
});
