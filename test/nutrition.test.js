const test = require("node:test"), assert = require("node:assert/strict");
const { Nutrition: N } = require("./setup");

test("в таблице калории согласуются с БЖУ (допуск 15% или 6 ккал)", () => {
  N.FOODS.forEach(f => {
    const est = 4 * f.p + 9 * f.f + 4 * f.c;
    assert.ok(Math.abs(est - f.kcal) <= Math.max(6, 0.15 * f.kcal), f.id + ": " + f.kcal + " против " + Math.round(est));
    assert.ok(f.portion.g >= 1 && f.portion.label);
  });
  assert.equal(new Set(N.FOODS.map(f => f.id)).size, N.FOODS.length);
});

test("расчёт порции", () => {
  assert.deepEqual(N.calc(N.byId("chicken_breast"), 150), { grams: 150, kcal: 248, p: 46.5, f: 5.4, c: 0 });
  assert.equal(N.calc(N.byId("egg"), 0), null);
  assert.equal(N.calc(N.byId("egg"), 5000), null);
  assert.equal(N.calc(null, 100), null);
});

test("итоги дня считают записи без БЖУ отдельно", () => {
  const t = N.sum([{ kcal: 200, p: 10, f: 5, c: 20 }, { kcal: 100 }, { kcal: 50, p: 1.5, f: 0.5, c: 9 }]);
  assert.deepEqual(t, { kcal: 350, p: 11.5, f: 5.5, c: 29, withoutMacros: 1 });
});

test("ориентир на день", () => {
  const t = N.targets({ sex: "m", age: 30, height: 180, weight: 80, days: 3, goal: "health" });
  assert.deepEqual(t, { kcal: 2450, p: 96, f: 68, c: 363, bmr: 1780 });
  const lose = N.targets({ sex: "f", age: 40, height: 160, weight: 60, days: 2, goal: "lose" });
  assert.ok(lose.kcal >= 1200);
  assert.equal(N.targets({ sex: "m", age: 30 }), null);
  assert.equal(N.targets({ sex: "m", age: 5, height: 180, weight: 80 }), null);
});

test("поиск по названию и соответствие фото-подсказок таблице", () => {
  assert.ok(N.search("плов").some(f => f.id === "plov"));
  assert.ok(N.search("ПЛОВ").length >= 1);
  Object.values(N.PHOTO_MAP).forEach(m => assert.ok(N.byId(m.id), "нет продукта " + m.id));
  const keys = window.PHOTO_FOODS.flatMap(f => f.keys);
  Object.keys(N.PHOTO_MAP).forEach(k => assert.ok(keys.includes(k), "ключ фото-модели не найден: " + k));
});

test("жирность — отдельные позиции: творог 0, 2, 5, 9, 18; кефир и молоко по жирности", () => {
  const names = N.search("творог").map(f => f.name);
  ["Творог 0% (обезжиренный)", "Творог 2%", "Творог 5%", "Творог 9%", "Творог 18% (жирный)"].forEach((n, i) => assert.equal(names[i], n));
  const kcal = id => N.byId(id).kcal;
  assert.ok(kcal("cottage0") < kcal("cottage2") && kcal("cottage2") < kcal("cottage5") && kcal("cottage5") < kcal("cottage9") && kcal("cottage9") < kcal("cottage18"), "калорийность растёт с жирностью");
  assert.equal(N.search("кефир").length, 4); assert.equal(N.search("молоко").filter(f => /^Молоко/.test(f.name) && f.drink).length >= 4, true);
  assert.deepEqual(N.search("2% творог").map(f => f.id), ["cottage2"]);
  assert.deepEqual(N.search("кефир 2.5").map(f => f.id), ["kefir25"], "точка вместо запятой");
});

test("напитки: вода, чай, кофе, молоко, соки, газировка; считаются по объёму", () => {
  ["вода", "чай", "кофе", "молоко", "сок", "газировка"].forEach(q => assert.ok(N.search(q, "drink").length >= 1, q));
  const drinks = N.FOODS.filter(f => f.drink);
  assert.ok(drinks.length >= 30 && drinks.every(f => /мл/.test(f.portion.label)), "у напитков порция в мл");
  assert.deepEqual(N.calc(N.byId("water"), 250), { grams: 250, kcal: 0, p: 0, f: 0, c: 0 });
  assert.equal(N.calc(N.byId("milk32"), 200).kcal, 118);
  assert.ok(N.search("", "drink").every(f => f.drink) && N.search("", "dairy").every(f => f.cat === "dairy"));
  N.CATEGORIES.forEach(c => assert.ok(N.search("", c.id).length >= 5, "в категории мало продуктов: " + c.id));
});

test("каталог: больше 150 продуктов, у всех категория, калории сходятся с БЖУ, id не повторяются", () => {
  assert.ok(N.FOODS.length >= 150);
  assert.ok(N.FOODS.every(f => N.CATEGORIES.some(c => c.id === f.cat) && typeof f.drink === "boolean"));
  N.FOODS.forEach(f => assert.ok(Math.abs(4 * f.p + 9 * f.f + 4 * f.c - f.kcal) <= Math.max(6, 0.15 * f.kcal), f.id));
  assert.equal(N.exact("творог 9%").id, "cottage9"); assert.equal(N.exact("ТВОРОГ 9%").id, "cottage9"); assert.equal(N.exact("творог"), null);
});

test("ИМТ: вес / рост² с одним знаком, категории ВОЗ только для взрослых", () => {
  assert.deepEqual(N.bmi({ weight: 72, height: 175, age: 29 }), { value: 23.5, adult: true, cat: "normal", label: "Норма" });
  assert.equal(N.bmi({ weight: 50, height: 180, age: 30 }).cat, "under");
  assert.equal(N.bmi({ weight: 80, height: 170, age: 30 }).cat, "over");
  assert.equal(N.bmi({ weight: 100, height: 170, age: 30 }).cat, "obese");
  assert.equal(N.bmi({ weight: 90, height: 180, age: 30 }).value, 27.8);
  const teen = N.bmi({ weight: 50, height: 170, age: 16 });
  assert.equal(teen.value, 17.3); assert.equal(teen.cat, null); assert.equal(teen.adult, false);
  assert.equal(N.bmi({ weight: 20, height: 170 }), null); assert.equal(N.bmi({ weight: 70, height: 100 }), null); assert.equal(N.bmi(null), null); assert.equal(N.bmi({}), null);
  assert.equal(N.bmi({ weight: 70, height: 175 }).value, 22.9, "без возраста считается как для взрослого");
});

test("чего не хватает для расчёта и подпись нормы по цели", () => {
  assert.deepEqual(N.missing({}), ["пол", "возраст", "рост", "вес"]);
  assert.deepEqual(N.missing({ sex: "f", age: 30, height: 165 }), ["вес"]);
  assert.deepEqual(N.missing({ sex: "f", age: 12, height: 165, weight: 60 }), ["возраст"]);
  assert.deepEqual(N.missing({ sex: "m", age: 30, height: 180, weight: 80 }), []);
  assert.deepEqual(N.missing(null), ["пол", "возраст", "рост", "вес"]);
  assert.equal(N.normFor("lose"), "для похудения"); assert.equal(N.normFor("muscle"), "для набора массы");
  ["health", "strength", "endurance", "flex", undefined].forEach(g => assert.equal(N.normFor(g), "для поддержания веса"));
});

test("норма калорий зависит от цели: похудение меньше, набор больше поддержания", () => {
  const base = { sex: "m", age: 30, height: 180, weight: 80, days: 3 };
  const lose = N.targets({ ...base, goal: "lose" }).kcal, keep = N.targets({ ...base, goal: "health" }).kcal, gain = N.targets({ ...base, goal: "muscle" }).kcal;
  assert.ok(lose < keep && keep < gain, lose + " < " + keep + " < " + gain);
  const heavier = N.targets({ ...base, weight: 90, goal: "lose" }).kcal; assert.ok(heavier > lose, "пересчёт при изменении веса");
  const t = N.targets({ ...base, goal: "lose" }); assert.ok(Math.abs(t.p * 4 + t.f * 9 + t.c * 4 - t.kcal) < 40, "БЖУ сходятся с калориями");
});

test("фото: слабая уверенность модели не даёт подсказки, сильная даёт; снимок уменьшается только в браузере", () => {
  const Photo = require("../photo.js");
  assert.equal(Photo.MIN_PROB, 0.3);
  const weak = Photo.matchFoods([{ className: "hot pot", probability: 0.17 }, { className: "strawberry", probability: 0.27 }], window.PHOTO_FOODS);
  assert.equal(weak.length, 0, "тарелка с салатом не должна стать клубникой");
  const strong = Photo.matchFoods([{ className: "strawberry", probability: 0.84 }], window.PHOTO_FOODS);
  assert.equal(strong.length, 1); assert.equal(strong[0].food.name, "Клубника (150 г)");
  const img = { width: 4000, height: 3000 }; assert.equal(Photo.prepare(img), img, "без браузера возвращается как есть");
});
