// Тест формы: нормы сверены с таблицами источников по граничным значениям.
const test = require("node:test"), assert = require("node:assert/strict");
const F = require("../fitcheck.js");
const man = age => ({ sex: "m", age }), woman = age => ({ sex: "f", age });

test("отжимания: границы категорий CSEP-PATH 2019", () => {
  // мужчины 20–29: отлично ≥36, очень хорошо 29–35, хорошо 22–28, удовлетворительно 17–21, нужно подтянуть ≤16
  assert.equal(F.rate("push", 36, man(25)).label, "Отлично");
  assert.equal(F.rate("push", 35, man(25)).label, "Очень хорошо");
  assert.equal(F.rate("push", 29, man(25)).label, "Очень хорошо");
  assert.equal(F.rate("push", 28, man(25)).label, "Хорошо");
  assert.equal(F.rate("push", 22, man(25)).label, "Хорошо");
  assert.equal(F.rate("push", 21, man(25)).label, "Удовлетворительно");
  assert.equal(F.rate("push", 17, man(25)).label, "Удовлетворительно");
  assert.equal(F.rate("push", 16, man(25)).label, "Нужно подтянуть");
  // женщины 50–59 (с колен): отлично ≥21, очень хорошо 11–20, хорошо 7–10, удовлетворительно 2–6, нужно подтянуть ≤1
  assert.equal(F.rate("push", 21, woman(55)).label, "Отлично");
  assert.equal(F.rate("push", 11, woman(55)).label, "Очень хорошо");
  assert.equal(F.rate("push", 7, woman(55)).label, "Хорошо");
  assert.equal(F.rate("push", 2, woman(55)).label, "Удовлетворительно");
  assert.equal(F.rate("push", 1, woman(55)).label, "Нужно подтянуть");
  // мужчины 60–69: отлично ≥18, нужно подтянуть ≤4
  assert.equal(F.rate("push", 18, man(69)).label, "Отлично");
  assert.equal(F.rate("push", 4, man(60)).label, "Нужно подтянуть");
  assert.equal(F.rate("push", 5, man(60)).label, "Удовлетворительно");
});

test("отжимания: без нормы для другого варианта, возраста вне 15–69 и без профиля", () => {
  assert.equal(F.rate("push", 30, man(25), { pushVariant: "knees" }).label, null);
  assert.equal(F.rate("push", 20, woman(25), { pushVariant: "full" }).label, null);
  assert.equal(F.rate("push", 20, man(72)).label, null);
  assert.equal(F.rate("push", 20, man(14)).label, null);
  assert.match(F.rate("push", 20, null).note, /пол и возраст/);
  assert.match(F.rate("push", 20, { sex: "m" }).note, /пол и возраст/);
});

test("баланс: среднее для возраста по Springer 2007, предупреждение меньше 5 секунд, максимум 45", () => {
  assert.equal(F.rate("balance", 45, man(30)).label, "Отлично");
  assert.equal(F.rate("balance", 44, man(30)).label, "Ниже среднего для возраста"); // среднее 18–39 — 44,7
  assert.equal(F.rate("balance", 33, woman(65)).label, "Не хуже сверстников"); // среднее 60–69 — 32,1
  assert.equal(F.rate("balance", 32, woman(65)).label, "Ниже среднего для возраста");
  assert.equal(F.rate("balance", 10, man(85)).label, "Не хуже сверстников"); // 80–99 — 9,4
  const low = F.rate("balance", 4, man(30));
  assert.equal(low.warn, true); assert.match(low.note, /врачом/);
  assert.equal(F.rate("balance", 20, man(16)).label, null);
});

test("вставания со стула: обычный диапазон Rikli и Jones только с 60 лет", () => {
  assert.equal(F.rate("chair", 13, man(62)).label, "Ниже нормы"); // 60–64: 14–19
  assert.equal(F.rate("chair", 14, man(62)).label, "Норма");
  assert.equal(F.rate("chair", 19, man(62)).label, "Норма");
  assert.equal(F.rate("chair", 20, man(62)).label, "Выше нормы");
  assert.equal(F.rate("chair", 11, woman(67)).label, "Норма"); // 65–69: 11–16
  assert.equal(F.rate("chair", 10, woman(67)).label, "Ниже нормы");
  assert.equal(F.rate("chair", 4, woman(92)).label, "Норма"); // 90–94: 4–11
  const young = F.rate("chair", 20, man(35));
  assert.equal(young.label, null); assert.match(young.note, /60 лет/);
});

test("пульс в покое и планка", () => {
  assert.equal(F.rate("rhr", 72).label, "В обычном диапазоне");
  assert.equal(F.rate("rhr", 55).label, "Низкий");
  assert.equal(F.rate("rhr", 38).warn, true);
  assert.equal(F.rate("rhr", 104).warn, true);
  assert.equal(F.rate("plank", 90).label, null);
});

test("ввод, запись дня, сравнение и дата следующего теста", () => {
  assert.equal(F.clean("balance", "50"), null);
  assert.equal(F.clean("balance", "12,6"), 13);
  assert.equal(F.clean("push", ""), null);
  assert.equal(F.clean("rhr", "20"), null);
  assert.equal(F.entry("2026-12-06", { push: "", plank: "" }), null);
  const a = F.entry("2026-11-08", { push: "20", plank: "60", rhr: "70" }, "full");
  assert.deepEqual(a, { date: "2026-11-08", push: 20, plank: 60, rhr: 70, pushVariant: "full" });
  let h = F.upsert([], a);
  h = F.upsert(h, F.entry("2026-12-06", { push: "24", rhr: "74" }, "full"));
  h = F.upsert(h, F.entry("2026-12-06", { plank: "75" }));
  assert.equal(h.length, 2);
  assert.deepEqual(h[1], { date: "2026-12-06", push: 24, rhr: 74, pushVariant: "full", plank: 75 });
  assert.deepEqual(F.previous(h, "push", "2026-12-06"), { value: 20, date: "2026-11-08" });
  assert.equal(F.previous(h, "balance", "2026-12-06"), null);
  assert.equal(F.trend("push", 24, 20), "better");
  assert.equal(F.trend("rhr", 74, 70), "worse");
  assert.equal(F.trend("plank", 60, 60), "same");
  assert.equal(F.nextDate(h), "2027-01-03");
  assert.equal(F.nextDate([]), null);
});
