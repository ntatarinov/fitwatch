// Единицы измерения: пересчёт только на показе и вводе, в памяти всегда кг, см и км.
const test = require("node:test"), assert = require("node:assert/strict");
const U = require("../units.js");
const M = { dist: "km", weight: "kg", height: "cm" }, I = { dist: "mi", weight: "lb", height: "ft" };

test("вес: килограммы и фунты, круг туда и обратно не уводит значение", () => {
  assert.equal(U.weightOut(72.6, M), 72.6); assert.equal(U.weightOut(72.6, I), 160.1); assert.equal(U.weightOut(80.5, I), 177.5);
  assert.equal(U.weightIn(160.1, I), 72.6); assert.equal(U.weightIn(72.6, M), 72.6);
  for (let kg = 30; kg <= 300; kg = Math.round((kg + 0.1) * 10) / 10) assert.ok(Math.abs(U.weightIn(U.weightOut(kg, I), I) - kg) <= 0.1 + 1e-9, "круг для " + kg);
  assert.equal(U.weightUnit(M), "кг"); assert.equal(U.weightUnit(I), "фунт");
  assert.equal(U.fmtWeight(72.6, I), "160,1 фунт"); assert.equal(U.fmtWeight(72, M), "72 кг");
});

test("рост: сантиметры и футы с дюймами", () => {
  assert.deepEqual(U.heightParts(175), { ft: 5, in: 9 }); assert.deepEqual(U.heightParts(120), { ft: 3, in: 11 }); assert.deepEqual(U.heightParts(230), { ft: 7, in: 7 });
  assert.equal(U.heightIn(5, 9), 175); assert.equal(U.heightIn(6, 0), 183); assert.equal(U.heightIn(5, 11), 180); assert.equal(U.heightIn(5), 152);
  for (let cm = 120; cm <= 230; cm++) { const p = U.heightParts(cm); assert.ok(Math.abs(U.heightIn(p.ft, p.in) - cm) <= 1.3, "круг для " + cm); }
  assert.equal(U.fmtHeight(175, M), "175 см"); assert.equal(U.fmtHeight(175, I), "5\u2032 9\u2033");
});

test("расстояние: километры и мили", () => {
  assert.equal(U.distOut(10, M), 10); assert.equal(U.distOut(10, I), 6.2); assert.equal(U.distOut(42.195, I), 26.2);
  assert.equal(U.fmtDist(5, I), "3,1 мили"); assert.equal(U.fmtDist(5, M), "5 км"); assert.equal(U.distUnit(I), "мили");
});

test("замеры по виду: вес в фунтах, рост в сантиметрах или дюймах, ввод обратно в метрику", () => {
  assert.equal(U.measureOut("weight", 80.5, I), 177.5); assert.equal(U.measureOut("height", 176, M), 176); assert.equal(U.measureOut("height", 176, I), 69);
  assert.equal(U.measureIn("weight", 180, I), 81.6); assert.equal(U.measureIn("height", 70, I), 178); assert.equal(U.measureIn("height", 176, M), 176);
  assert.equal(U.measureUnit("weight", I), "фунт"); assert.equal(U.measureUnit("height", I), "дюйм"); assert.equal(U.measureUnit("height", M), "см");
  assert.equal(U.fmtMeasure("height", 176, I), "5\u2032 9\u2033"); assert.equal(U.fmtMeasure("weight", 80.5, M), "80,5 кг");
  assert.ok(Number.isNaN(U.measureIn("weight", "abc", I)));
});
