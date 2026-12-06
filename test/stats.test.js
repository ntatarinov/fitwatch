const test = require("node:test"), assert = require("node:assert/strict");
const S = require("../stats.js");

const TODAY = S.dayNum("2026-11-02");
const muscleOf = ex => ({ bench: ["chest", "triceps"], squat: ["quads", "glutes"], row: ["lats", "biceps"] }[ex] || []);
const ses = (date, items, durationSec) => ({ id: date + Math.random(), date, title: "Тест", durationSec: durationSec || 3000, items });
const sets = (...a) => a.map(([reps, kg]) => ({ reps, kg }));

test("тоннаж: вес × повторения, собственный вес даёт 0 кг, пустые и неверные подходы не считаются", () => {
  const v = S.volume(ses("2026-11-01", [
    { ex: "bench", name: "Жим", sets: sets([8, 60], [8, 60], [6, 62.5]) },
    { ex: "pushup", name: "Отжимания", sets: sets([15, 0]) },
    { ex: "x", name: "Мусор", sets: [{ reps: 0, kg: 100 }, { reps: "abc", kg: 5 }, null, { reps: 10, kg: -50 }] },
  ]));
  assert.deepEqual(v, { sets: 5, reps: 8 + 8 + 6 + 15 + 10, tonnage: 8 * 60 + 8 * 60 + 6 * 62.5 });
  assert.deepEqual(S.volume(null), { sets: 0, reps: 0, tonnage: 0 });
  assert.deepEqual(S.volume({ items: "нет" }), { sets: 0, reps: 0, tonnage: 0 });
});

test("уровни мышцы по подходам в неделю: нет, дерево, бронза, серебро, золото", () => {
  assert.deepEqual([0, 0.5, 4.9, 5, 9.9, 10, 14.9, 15, 40].map(S.levelFor), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(S.LEVELS.map(l => l.label).join(), "Нет нагрузки,Дерево,Бронза,Серебро,Золото");
});

test("сводка за неделю: тренировки, время, подходы, нагрузка по мышцам, окно ровно 7 дней", () => {
  const s = [
    ses("2026-11-02", [{ ex: "bench", name: "Жим", sets: sets([10, 50], [10, 50], [10, 50]) }], 3600),
    ses("2026-10-27", [{ ex: "squat", name: "Присед", sets: sets([5, 100]) }], 1800),          // 6 дней назад: внутри недели
    ses("2026-10-26", [{ ex: "squat", name: "Присед", sets: sets([5, 100]) }], 1800),          // 7 дней назад: уже вне
  ];
  const r = S.summarize(s, [], "week", TODAY, muscleOf);
  assert.deepEqual([r.workouts, r.minutes, r.sets, r.tonnage], [2, 90, 4, 1500 + 500]);
  assert.deepEqual([r.byMuscle.chest.sets, r.byMuscle.chest.level, r.byMuscle.quads.level], [3, 1, 1]);
  assert.equal(r.byMuscle.lats, undefined, "мышц без нагрузки в сводке нет");
});

test("месяц и год делят подходы на число недель периода; «всё время» — от первой тренировки", () => {
  const many = Array.from({ length: 5 }, (_, i) => ses(S.dayStr(TODAY - i * 6), [{ ex: "bench", name: "Жим", sets: sets([10, 40], [10, 40], [10, 40], [10, 40]) }]));
  const m = S.summarize(many, [], "month", TODAY, muscleOf);          // 20 подходов за 30 дней = 4,7 в неделю
  assert.equal(m.byMuscle.chest.sets, 20);
  assert.equal(m.byMuscle.chest.perWeek, 4.7);
  assert.equal(m.byMuscle.chest.level, 1);
  const y = S.summarize(many, [], "year", TODAY, muscleOf);
  assert.equal(y.byMuscle.chest.level, 1);
  const all = S.summarize(many, [], "all", TODAY, muscleOf);          // 25 дней → 3,6 недели → 20/3,57 = 5,6 в неделю
  assert.deepEqual([all.byMuscle.chest.perWeek, all.byMuscle.chest.level], [5.6, 2]);
  const empty = S.summarize([], [], "all", TODAY, muscleOf);
  assert.deepEqual([empty.workouts, empty.tonnage, empty.seconds], [0, 0, 0]);
});

test("отметки готовых программ считаются тренировками без веса и времени; записанные подходы не дублируются", () => {
  const log = [
    { date: "2026-11-01", p: "start", d: "d1" },                    // просто отметка
    { date: "2026-11-02", p: "start", d: "d2", sid: "abc" },        // к ней записана сессия
    { date: "2026-11-02", p: "free", d: "log" },                    // след записи из логгера
  ];
  const s = [ses("2026-11-02", [{ ex: "bench", name: "Жим", sets: sets([8, 60]) }], 2400)];
  const r = S.summarize(s, log, "week", TODAY, muscleOf);
  assert.deepEqual([r.workouts, r.sessions, r.marks, r.tonnage, r.minutes], [2, 1, 1, 480, 40]);
  assert.equal(S.summarize([], log, "week", TODAY, muscleOf).workouts, 2, "день с привязанной записью считается, даже если сама запись ещё не пришла на устройство");
});

test("тренировка — это день: вторая запись за день дополняет его, как на сервере", () => {
  const two = [ses("2026-11-01", [{ ex: "bench", name: "Жим", sets: sets([8, 60]) }], 1200), ses("2026-11-01", [{ ex: "squat", name: "Присед", sets: sets([5, 100]) }], 600)];
  const log = [{ date: "2026-11-01", p: "start", d: "d1", sid: two[0].id }, { date: "2026-10-31", p: "start", d: "d2" }, { date: "2026-10-31", p: "free", d: "log" }];
  assert.deepEqual(S.workoutDays(two, log), ["2026-10-31", "2026-11-01"]);
  const r = S.summarize(two, log, "week", TODAY, muscleOf);
  assert.deepEqual([r.workouts, r.sessions, r.marks, r.minutes, r.tonnage], [2, 2, 1, 30, 980], "день один, записи и минуты обе");
  const mixed = S.summarize(two, [{ date: "2026-11-01", p: "start", d: "d1" }], "week", TODAY, muscleOf);
  assert.deepEqual([mixed.workouts, mixed.marks], [1, 0], "отмеченный день с записью не считается днём без записи");
  assert.equal(S.weekly(two, log, TODAY, 1)[0].workouts, 2, "столбики недели считают так же");
  assert.deepEqual(S.workoutDays(null, [{ date: "мусор" }, null, { date: "2026-11-01" }]), ["2026-11-01"]);
});

test("изменение замера: всегда с периодом, от первого замера к последнему", () => {
  const items = [{ day: "2026-09-27", value: 68.4 }, { day: "2026-10-27", value: 67.2 }, { day: "2026-11-04", value: 66.3 }];
  assert.deepEqual(S.change(items), { delta: -2.1, since: "2026-09-27" });
  assert.equal(S.change(items.slice(0, 1)), null, "один замер: изменения нет");
  assert.equal(S.change([]), null);
  const nb = s => s.replace(/\u00A0/g, " ");
  assert.equal(nb(S.fmtChange(-2.1, "кг", "2026-09-27")), "−2,1 кг с 27 сентября");
  assert.equal(nb(S.fmtChange(1.5, "кг", "2026-03-01")), "+1,5 кг с 1 марта");
  assert.equal(nb(S.fmtChange(0, "см", "2026-12-31")), "0 см с 31 декабря");
});

test("по неделям: восемь столбцов, последний кончается сегодня", () => {
  const s = [ses("2026-11-02", [{ ex: "bench", name: "Жим", sets: sets([10, 100]) }], 3000), ses("2026-10-20", [{ ex: "bench", name: "Жим", sets: sets([10, 50]) }], 1200)];
  const w = S.weekly(s, [{ date: "2026-10-28", p: "start", d: "d1" }], TODAY, 8);
  assert.equal(w.length, 8);
  assert.deepEqual([w[7].workouts, w[7].tonnage, w[7].minutes, w[7].from], [2, 1000, 50, "2026-10-27"]);
  assert.deepEqual([w[6].workouts, w[6].tonnage], [1, 500], "20 октября — на предыдущей неделе (20–26 октября)");
  assert.equal(w[0].workouts, 0);
});

test("формат: килограммы, тонны, время, часы:минуты:секунды", () => {
  const n = " ";
  assert.equal(S.fmtKg(850), "850" + n + "кг");
  assert.equal(S.fmtKg(8998), "9" + n + "т");
  assert.equal(S.fmtKg(12340), "12,3" + n + "т");
  assert.equal(S.fmtKg(62.5), "62,5" + n + "кг");
  assert.equal(S.fmtTime(95 * 60), "95" + n + "мин" === S.fmtTime(95 * 60) ? "95" + n + "мин" : "1" + n + "ч" + n + "35" + n + "мин");
  assert.equal(S.fmtTime(45 * 60), "45" + n + "мин");
  assert.equal(S.fmtTime(3600), "1" + n + "ч");
  assert.equal(S.fmtClock(65), "1:05");
  assert.equal(S.fmtClock(3725), "1:02:05");
  assert.equal(S.fmtKg(-5), "0" + n + "кг");
  assert.equal(S.fmtKg("мусор"), "0" + n + "кг");
});

test("сообщение тренеру: упражнения, подходы и итоги; длинное обрезается, итог остаётся", () => {
  const items = [{ ex: "bench", name: "Жим лёжа", sets: sets([8, 60], [8, 62.5], [5, 0]) }];
  const t = S.summaryText({ title: "Грудь", durationSec: 3300, items }, "12.11");
  assert.match(t, /^Тренировка 12\.11: Грудь\nЖим лёжа: 8×60, 8×62,5, 5 повт\.\nИтого: 3 подхода, 980 кг, 55 мин\.$/);
  const long = Array.from({ length: 60 }, (_, i) => ({ ex: "bench", name: "Упражнение номер " + i, sets: sets(...Array(12).fill([10, 20])) }));
  const lt = S.summaryText({ title: "Много", durationSec: 3600, items: long }, "");
  assert.ok(lt.length <= 2000 && /Итого: 720 подходов/.test(lt) && /…\n/.test(lt), "длина " + lt.length);
});

test("отметки без подходов окрашивают мышцы примерно: по программе и по быстрой отметке, но не вместе с записью и не сверх неё", () => {
  const S = require("../stats.js");
  const today = S.dayNum("2026-10-31");
  const muscleOf = () => [];
  const markSets = l => (l.p === "quick" ? { chest: 4 } : l.p === "start" ? { quads: 3, glutes: 3 } : null);
  const log = [{ date: "2026-10-30", p: "quick", d: "q", muscles: ["chest"] }, { date: "2026-10-29", p: "start", d: "d1" }, { date: "2026-10-28", p: "nosuch", d: "x" }, { date: "2026-10-27", p: "start", d: "d1", sid: "s1" }];
  const r = S.summarize([], log, "week", today, muscleOf, markSets);
  assert.equal(r.marks, 3, "отметка с sid уже учтена записью");
  assert.equal(r.estimated, true);
  assert.deepEqual([r.byMuscle.chest.sets, r.byMuscle.chest.est, r.byMuscle.quads.sets, r.byMuscle.quads.level], [4, 4, 3, 1]);
  assert.equal(r.sets, 0, "подходы в общий счёт подходов не попадают: их никто не записывал");
  assert.equal(r.tonnage, 0);
  assert.equal(S.summarize([], log, "week", today, muscleOf).estimated, false, "без оценщика ничего не придумывается");
  const withSession = S.summarize([{ date: "2026-10-30", durationSec: 600, items: [{ ex: "bench", sets: [{ reps: 10, kg: 50 }, { reps: 10, kg: 50 }] }] }], log.slice(0, 1), "week", today, () => ["chest"], markSets);
  assert.deepEqual([withSession.byMuscle.chest.sets, withSession.byMuscle.chest.est], [6, 4], "записанные и примерные подходы суммируются, примерные видны отдельно");
});

test("цель на сегодня: двойная прогрессия тренера", () => {
  const S = require("../stats.js");
  assert.equal(S.nextTarget(null), null);
  assert.equal(S.nextTarget([]), null);
  assert.deepEqual(S.nextTarget([{ reps: 8, kg: 24 }, { reps: 7, kg: 24 }]), { kind: "rep", reps: 9, kg: 24 }, "не дошёл до 12: то же вес, на повторение больше");
  assert.deepEqual(S.nextTarget([{ reps: 12, kg: 24 }, { reps: 10, kg: 24 }]), { kind: "weight", reps: 8, kg: 26.5 }, "дошёл до 12: добавь вес, начни с 8");
  assert.deepEqual(S.nextTarget([{ reps: 12, kg: 10 }]), { kind: "weight", reps: 8, kg: 11 }, "лёгкий вес растёт на кг");
  assert.deepEqual(S.nextTarget([{ reps: 10, kg: 0 }]), { kind: "rep", reps: 11, kg: 0 }, "своё тело: на повторение больше");
  assert.deepEqual(S.nextTarget([{ reps: 6, kg: 40 }, { reps: 8, kg: 30 }]), { kind: "rep", reps: 7, kg: 40 }, "берётся самый тяжёлый подход");
});

test("совет тренера: перекос, забытые ноги, мышцы без нагрузки; при малой нагрузке молчит", () => {
  const S = require("../stats.js");
  const by = o => Object.fromEntries(Object.keys(o).map(k => [k, { sets: o[k] }]));
  const lab = m => ({ lats: "Широчайшие", chest: "Грудь", quads: "Квадрицепс", glutes: "Ягодицы", shoulders: "Плечи", abs: "Пресс" }[m] || m);
  assert.deepEqual(S.coachAdvice(by({ chest: 3, quads: 2 }), lab), [], "меньше 6 подходов — молчим");
  const a = S.coachAdvice(by({ chest: 8, shoulders: 4, triceps: 3, lats: 2, biceps: 1, quads: 12, glutes: 4, abs: 4 }), lab);
  assert.equal(a[0].id, "pull");
  assert.match(a[0].text, /3 подхода против 15/);
  assert.equal(a[0].muscle, "lats");
  const legs = S.coachAdvice(by({ chest: 8, lats: 8, shoulders: 4, biceps: 3, quads: 2, glutes: 0, abs: 4 }), lab);
  assert.ok(legs.some(x => x.id === "legs" && x.muscle === "quads"));
  assert.ok(legs.length <= 2);
  const none = S.coachAdvice(by({ chest: 6, lats: 6, shoulders: 4, quads: 8 }), lab);
  assert.ok(none.some(x => x.id === "none" && /ягодицы, пресс/.test(x.text)));
  assert.deepEqual(S.coachAdvice(by({ chest: 6, lats: 6, shoulders: 4, quads: 8, glutes: 4, abs: 4 }), lab), [], "всё сбалансировано — совета нет");
});

test("аудит 2: русские формы числа подходов", () => {
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 25, 111, 104].map(S.nSets), ["1 подход", "2 подхода", "5 подходов", "11 подходов", "12 подходов", "21 подход", "22 подхода", "25 подходов", "111 подходов", "104 подхода"]);
});

test("аудит 2: «всё время» без записанных подходов считает неделю от первой отметки, а не сжимает всё в одну неделю", () => {
  const log = Array.from({ length: 10 }, (_, i) => ({ date: S.dayStr(TODAY - i * 7), p: "quick", m: ["chest"] }));
  const r = S.summarize([], log, "all", TODAY, () => [], () => ({ chest: 4 }));
  assert.equal(r.byMuscle.chest.sets, 40);
  assert.ok(r.byMuscle.chest.perWeek < 5, "в неделю " + r.byMuscle.chest.perWeek);
});
