// Кардио для сердца: формула максимального пульса, зоны, протоколы тренировок, недельные минуты.
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../cardio.js");

test("максимальный пульс 208 − 0,7 × возраст (Tanaka 2001) и зоны в ударах", () => {
  assert.equal(C.hrMax(40), 180); assert.equal(C.hrMax(20), 194); assert.equal(C.hrMax(65), 163); assert.equal(C.hrMax(null), null);
  const z = C.zones(40);
  assert.deepEqual(z.map(x => [x.from, x.to]), [[90, 108], [108, 126], [126, 144], [144, 162], [162, 180]]);
  assert.equal(z[1].name, "Базовая выносливость");
  assert.equal(C.zones(null)[1].from, undefined, "без возраста — только проценты");
});

test("протоколы: японская ходьба 5×(3+3) = 30 мин, зона 2 = 40 мин, 4×4 = 40 мин без отдыха после последнего интервала", () => {
  const jw = C.byId("jwalk"), z2 = C.byId("z2"), x4 = C.byId("x4");
  assert.equal(C.total(jw), 30 * 60); assert.equal(jw.segs.length, 10);
  assert.deepEqual(jw.segs.slice(0, 2).map(s => [s.kind, s.sec]), [["work", 180], ["easy", 180]]);
  assert.equal(C.total(z2), 40 * 60);
  assert.equal(C.total(x4), 40 * 60);
  assert.equal(x4.segs.filter(s => s.kind === "work").length, 4); assert.equal(x4.segs.filter(s => s.kind === "easy").length, 3);
  assert.ok(x4.segs.filter(s => s.kind === "work").every(s => s.sec === 240 && s.zone.join() === "4,5"));
  C.SESSIONS.forEach(s => assert.equal(Math.round(C.total(s) / 60), s.minutes, s.id));
});

test("положение в тренировке и пульс отрезка", () => {
  const jw = C.byId("jwalk");
  let p = C.at(jw, 0); assert.deepEqual([p.i, p.left, p.seg.title, p.next.title], [0, 180, "Быстро", "Спокойно"]);
  p = C.at(jw, 200); assert.deepEqual([p.i, p.left, p.seg.round], [1, 160, 1]);
  p = C.at(jw, 1799); assert.equal(p.i, 9); assert.equal(p.next, null);
  assert.equal(C.at(jw, 1800).done, true);
  assert.equal(C.bpmFor(jw.segs[0], 40), "126–162 уд/мин");
  assert.equal(C.bpmFor(jw.segs[0], null), "");
});

test("минуты кардио за последние 7 дней", () => {
  const list = [{ date: "2026-12-06", min: 30 }, { date: "2026-11-30", min: 40 }, { date: "2026-11-29", min: 99 }, { date: "2026-12-07", min: 5 }, { date: "x", min: 10 }, { date: "2026-12-05", min: "abc" }];
  assert.equal(C.weekMinutes(list, "2026-12-06"), 70);
  assert.equal(C.weekMinutes([], "2026-12-06"), 0);
});

test("сервер принимает кардио как тренировку дня: 20 баллов, название сохраняется", async () => {
  const { makeDb, newUser } = require("./api.helpers");
  const db = await makeDb(), c = await newUser(db, 1);
  const day = (await c.call("GET", "/api/health")).body.time.slice(0, 10);
  const r = await c.call("POST", "/api/workouts", { day, program: "cardio", dayId: "jwalk", title: "Кардио: Японская интервальная ходьба, 30 мин" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const list = (await c.call("GET", "/api/workouts")).body.items;
  assert.equal(list[0].program, "cardio"); assert.equal(list[0].points, 20); assert.match(list[0].title, /Японская/);
  await db.close();
});
