// Хранение по людям и сведение с сервером: чистая логика из store.js.
const test = require("node:test"), assert = require("node:assert/strict");
const St = require("../store.js");

const row = (day, points, bonus, program, dayId, title) => ({ day, program: program || "start", dayId: dayId || "d1", title: title || null, points, bonus: bonus || 0 });
const guest = o => Object.assign({ log: [], sessions: [], food: [], sleep: [], water: [], checkins: [], kept: [], done: {}, watched: {}, me: null, plan: null, draft: null, seen: [] }, o);

test("ключи: у гостя свой, у каждого вошедшего свой", () => {
  assert.equal(St.KEY, "fitwatch.v1");
  assert.equal(St.userKey("abc"), "fitwatch.v1.u.abc");
  assert.notEqual(St.userKey("a"), St.userKey("b"));
});

test("журнал с сервера: без дублей, баллы вместе с бонусом, порядок по дате, название с сервера", () => {
  const log = [{ date: "2026-11-02", p: "start", d: "d1", points: 20, t: "Старое" }];
  const out = St.mergeLog(log, [row("2026-11-03", 20, 5, "plan", "w1", "День"), row("2026-11-02", 20, 10)], [], 1000);
  assert.deepEqual(out.map(l => [l.date, l.points]), [["2026-11-02", 30], ["2026-11-03", 25]]);
  assert.equal(out[1].p, "plan");
  assert.equal(out[0].t, "Старое", "у сервера нет названия: остаётся своё");
});

test("журнал с сервера: что ждёт отправки, остаётся; что удалено с другого устройства, уходит", () => {
  const log = [{ date: "2026-11-01", p: "start", d: "d1", points: 20 }, { date: "2026-11-02", p: "start", d: "d2", points: 20, pending: true }];
  const out = St.mergeLog(log, [], [], 1000);
  assert.deepEqual(out.map(l => l.date), ["2026-11-02"]);
  assert.equal(out[0].pending, true);
  const done = St.mergeLog(log, [row("2026-11-02", 25)], [], 1000);
  assert.equal(done[0].pending, undefined, "день уже на сервере: ждать нечего");
});

test("журнал с сервера: список упёрся в предел, про записи старше края сервер молчит", () => {
  const log = [{ date: "2026-10-01", p: "start", d: "d1", points: 20 }, { date: "2026-11-04", p: "start", d: "d1", points: 20 }];
  const out = St.mergeLog(log, [row("2026-11-05", 20), row("2026-11-03", 20)], [], 2);
  assert.deepEqual(out.map(l => l.date), ["2026-10-01", "2026-11-03", "2026-11-05"], "старая запись осталась, удалённая внутри списка ушла");
});

test("привязка к записи с подходами: своя живёт, на новом устройстве находится по программе и дню", () => {
  const s = [{ id: "a", date: "2026-11-02", program: "start", dayId: "d1" }, { id: "b", date: "2026-11-02", program: null, dayId: null }];
  assert.equal(St.mergeLog([], [row("2026-11-02", 20)], s, 1000)[0].sid, "a");
  assert.equal(St.mergeLog([{ date: "2026-11-02", sid: "b" }], [row("2026-11-02", 20)], s, 1000)[0].sid, "b");
  assert.equal(St.mergeLog([{ date: "2026-11-02", sid: "нет" }], [row("2026-11-02", 20, 0, "free", "log")], s, 1000)[0].sid, "a", "запись удалена: день держится за другую");
  assert.equal(St.mergeLog([], [row("2026-11-02", 20, 0, "stretch", "d1")], s, 1000)[0].sid, undefined, "чужая программа: отметка остаётся отметкой");
});

test("записи с подходами с сервера: новые добавляются, удалённые уходят, неотправленные остаются", () => {
  const local = [{ id: "a", date: "2026-11-01" }, { id: "b", date: "2026-11-02" }, { id: "c", date: "2026-11-03", pending: true }];
  const out = St.mergeSessions(local, [{ id: "d", date: "2026-11-04" }, { id: "b", date: "2026-11-02" }], 300);
  assert.deepEqual(out.map(s => s.id).sort(), ["b", "c", "d"]);
  assert.equal(out.find(s => s.id === "c").pending, true);
  assert.equal(out.find(s => s.id === "d").pending, false);
  const full = St.mergeSessions([{ id: "old", date: "2026-01-01" }], [{ id: "x", date: "2026-11-02" }], 1);
  assert.deepEqual(full.map(s => s.id).sort(), ["old", "x"], "сервер отдал предел: старое не трогаем");
  const sent = St.mergeSessions([{ id: "b", date: "2026-11-02", pending: true }], [{ id: "b", date: "2026-11-02" }], 300);
  assert.equal(sent[0].pending, false, "уже на сервере: ждать нечего");
});

test("анкета с сервера: без цели считается незаполненной, поля как в форме", () => {
  assert.equal(St.meFromProfile(null), null);
  assert.equal(St.meFromProfile({ goal: null, days: 3 }), null);
  const me = St.meFromProfile({ goal: "lose", level: null, days: 4, minutes: 45, place: "gym", limits: ["knees"], sex: "f", age: 30, height: 168, weight: 66.3 });
  assert.deepEqual(me, { goal: "lose", level: 1, days: 4, minutes: 45, place: "gym", limits: ["knees"], sex: "f", age: 30, height: 168, weight: 66.3 });
  assert.ok(St.sameMe(me, Object.assign({}, me)));
  assert.ok(!St.sameMe(me, Object.assign({}, me, { days: 5 })));
  assert.ok(!St.sameMe(me, null));
  assert.ok(St.sameMe({ goal: "lose", limits: [] }, { goal: "lose", limits: [], sex: null }), "нет поля и пустое поле одно и то же");
});

test("вопрос о переносе: что записал гость; пустому гостю переносить нечего", () => {
  assert.equal(St.summary(guest()), "");
  const s = St.summary(guest({ log: [{ date: "2026-11-01" }], sessions: [{ date: "2026-11-01" }, { date: "2026-11-02" }], food: [{}, {}], me: { goal: "lose" } }));
  assert.equal(s, "тренировок: 2, записей еды: 2, цель и план");
});

test("перенос гостя: день и анкета аккаунта главнее, остальное добавляется", () => {
  const a = guest({ log: [{ date: "2026-11-02", p: "plan", d: "w1" }], sessions: [{ id: "a", date: "2026-11-02" }], sleep: [{ date: "2026-11-02", hours: 8 }], food: [{ date: "2026-11-02", name: "Обед" }], me: { goal: "lose" }, done: { x: true }, seen: ["first"] });
  const g = guest({ log: [{ date: "2026-11-01", p: "start", d: "d1" }, { date: "2026-11-02", p: "start", d: "d2", sid: "b" }], sessions: [{ id: "b", date: "2026-11-02" }, { id: "a", date: "2026-11-02" }], sleep: [{ date: "2026-11-02", hours: 5 }, { date: "2026-11-01", hours: 7 }], food: [{ date: "2026-11-02", name: "Ужин" }], me: { goal: "flex" }, plan: { days: [] }, draft: { id: "d" }, done: { y: true }, seen: ["plan"], kept: [{ date: "2026-01-01" }] });
  St.mergeGuest(a, g);
  assert.deepEqual(a.log.map(l => [l.date, l.p]), [["2026-11-01", "start"], ["2026-11-02", "plan"]], "день уже есть: остаётся запись аккаунта, порядок по дате");
  assert.deepEqual(a.sessions.map(s => s.id), ["a", "b"], "вторая запись дополняет день, дублей нет");
  assert.deepEqual(a.sleep.map(r => r.hours), [8, 7]);
  assert.equal(a.food.length, 2);
  assert.equal(a.me.goal, "lose");
  assert.deepEqual(a.plan, { days: [] }, "плана не было: берём гостевой");
  assert.equal(a.draft.id, "d");
  assert.deepEqual(Object.keys(a.done).sort(), ["x", "y"]);
  assert.deepEqual(a.seen.sort(), ["first", "plan"]);
  assert.equal(a.kept.length, 1);
});
