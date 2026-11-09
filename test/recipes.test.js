// Готовые рецепты по цели: состав из таблицы продуктов, калории и белок в границах своей группы, подбор по цели из анкеты.
const test = require("node:test"), assert = require("node:assert/strict");
const N = require("../nutrition.js"), R = require("../recipes.js"), P = require("../planner.js");

test("в каждом рецепте известные продукты, названия и шаги", () => {
  const ids = new Set();
  R.RECIPES.forEach(x => {
    assert.ok(!ids.has(x.id), "повторный id " + x.id); ids.add(x.id);
    assert.ok(x.name && x.steps.length >= 1 && x.minutes >= 1, x.id);
    assert.ok(R.MEALS.some(m => m.id === x.meal) && R.GROUPS.some(g => g.id === x.group), x.id + ": приём пищи и группа");
    x.ing.forEach(([id, g]) => { assert.ok(N.byId(id), x.id + ": нет продукта " + id); assert.ok(g >= 1 && g <= 3000, x.id + ": масса " + id); });
  });
});

test("у каждой группы есть рецепты на все приёмы пищи", () => {
  R.GROUPS.forEach(g => R.MEALS.forEach(m => assert.ok(R.RECIPES.some(x => x.group === g.id && x.meal === m.id), g.id + "/" + m.id)));
});

test("похудение: калорий немного, белка достаточно; набор массы: калорий и белка больше", () => {
  R.RECIPES.forEach(x => {
    const d = R.detail(x), snack = x.meal === "snack";
    if (x.group === "lose") { assert.ok(d.kcal <= (snack ? 250 : 450), x.id + " ккал " + d.kcal); assert.ok(d.p >= (snack ? 8 : 20), x.id + " белок " + d.p); }
    if (x.group === "muscle") { assert.ok(d.kcal >= (snack ? 350 : 600), x.id + " ккал " + d.kcal); assert.ok(d.p >= (snack ? 15 : 35), x.id + " белок " + d.p); }
    if (x.group === "health") { assert.ok(d.kcal >= (snack ? 150 : 350) && d.kcal <= (snack ? 350 : 650), x.id + " ккал " + d.kcal); assert.ok(d.p >= (snack ? 5 : 15), x.id + " белок " + d.p); }
  });
});

test("любой дневной набор «набора массы» заметно калорийнее набора «похудения»", () => {
  const day = g => ["breakfast", "lunch", "dinner", "snack"].reduce((s, m) => { const l = R.RECIPES.filter(x => x.group === g && x.meal === m).map(x => R.detail(x).kcal); return s + Math.min(...l); }, 0);
  assert.ok(day("muscle") >= day("lose") * 1.8, day("muscle") + " против " + day("lose"));
});

test("итог порции равен сумме продуктов, как в дневнике", () => {
  const x = R.byId("omelet_veg"), d = R.detail(x), sum = x.ing.reduce((s, [id, g]) => s + N.calc(N.byId(id), g).kcal, 0);
  assert.equal(d.kcal, sum); assert.equal(d.lines.length, x.ing.length);
});

test("цель из анкеты ведёт к своей группе, неизвестная и пустая — к здоровью", () => {
  assert.equal(R.groupOf("lose"), "lose"); assert.equal(R.groupOf("muscle"), "muscle"); assert.equal(R.groupOf("strength"), "muscle");
  ["endurance", "health", "flex", "nope", undefined].forEach(g => assert.equal(R.groupOf(g), "health"));
  P.GOALS.forEach(g => assert.ok(R.GROUPS.some(x => x.id === R.groupOf(g.id)), g.id));
  assert.equal(R.forGroup("all").length, R.RECIPES.length);
  assert.ok(R.forGroup("lose").every(x => x.group === "lose"));
});
