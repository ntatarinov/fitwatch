// Сервер под правила счёта: серия с разрывом в три дня, окно быстрой отметки, удаление дня, журнал целиком, изменение веса с датой.
const test = require("node:test"), assert = require("node:assert/strict");
const { makeDb, newUser } = require("./api.helpers.js");
const A = require("../api/_lib/app.js");

let db = null, dbReady = null;
async function getDb() { if (!dbReady) dbReady = makeDb().then(d => { db = d; return d; }); return dbReady; }
const dbtest = (name, fn) => test(name, async t => { if (!(await getDb())) { t.skip("нет PGlite"); return; } await fn(); });
test.after(async () => { if (db) await db.close(); });

const NOW = "2026-11-20T10:00:00Z";
const w = (c, day, program, dayId) => c.call("POST", "/api/workouts", { day, program: program || "plan", dayId: dayId || "w1", title: "Тренировка" });

test("серия: Пн, Ср, Пт не рвётся, разрыв больше трёх дней рвёт", () => {
  const mon = 100, wed = 102, fri = 104, nextMon = 107;
  assert.equal(A.streakWith(nextMon, [fri, wed, mon]), 4, "пятница и понедельник: три дня, серия живёт");
  assert.equal(A.streakWith(108, [fri]), 1, "четыре дня: новая серия");
  assert.equal(A.currentStreak(107, [104, 102]), 2, "на третий день серия ещё цела");
  assert.equal(A.currentStreak(108, [104, 102]), 0, "на четвёртый сгорела");
});

dbtest("план Пн, Ср, Пт три недели подряд: серия растёт и доходит до бонуса", async () => {
  const c = await newUser(db, 501, { now: NOW });
  const days = ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-09", "2026-11-11", "2026-11-13", "2026-11-16", "2026-11-18", "2026-11-20"];
  let last = null;
  for (const d of days) { c.setNow(d + "T10:00:00Z"); last = await w(c, d); }
  assert.deepEqual([last.body.streak, last.body.bonus], [9, 10]);
  c.setNow("2026-11-23T10:00:00Z");
  assert.equal((await c.call("GET", "/api/me")).body.stats.streak, 9, "понедельник утром: серия на месте");
});

dbtest("быстрая отметка: день не старше 7 дней; обычная запись по-прежнему за сегодня и вчера", async () => {
  const c = await newUser(db, 502, { now: NOW });
  assert.equal((await w(c, "2026-11-13", "quick", "q")).status, 201, "ровно 7 дней назад");
  const old = await w(c, "2026-11-12", "quick", "q");
  assert.equal(old.status, 400, "8 дней назад");
  assert.match(old.body.error, /последние 7 дней/);
  const plain = await w(c, "2026-11-17");
  assert.equal(plain.status, 400, "обычная запись за три дня назад не проходит");
  assert.match(plain.body.error, /сегодня или вчера/);
  assert.equal((await w(c, "2026-11-19")).status, 201);
  assert.equal((await w(c, "2026-11-22", "quick", "q")).status, 400, "будущее не принимается");
  assert.equal((await w(c, "2026-11-13", "quick", "q")).status, 409, "один день, одна тренировка");
});

dbtest("удаление дня: убирает строку, баллы и записи с подходами только у своего человека", async () => {
  const c = await newUser(db, 503, { now: NOW }), other = await newUser(db, 504, { now: NOW });
  await w(c, "2026-11-20"); await w(other, "2026-11-20");
  const sess = { id: "00000000-0000-4000-8000-000000000503", day: "2026-11-20", durationSec: 600, title: "Ноги", items: [{ ex: "squat", name: "Присед", sets: [{ reps: 5, kg: 50 }] }] };
  assert.equal((await c.call("POST", "/api/sessions", sess)).status, 201);
  assert.equal((await c.call("GET", "/api/me")).body.stats.points, 20);
  assert.equal((await c.call("DELETE", "/api/workouts?day=нет")).status, 400);
  assert.equal((await c.call("DELETE", "/api/workouts?day=2026-11-19")).status, 404, "пустой день");
  assert.equal((await c.call("DELETE", "/api/workouts?day=2026-11-20")).status, 200);
  const me = (await c.call("GET", "/api/me")).body.stats;
  assert.deepEqual([me.points, me.workouts, me.streak], [0, 0, 0]);
  assert.equal((await c.call("GET", "/api/sessions")).body.items.length, 0);
  assert.equal((await other.call("GET", "/api/me")).body.stats.points, 20, "у другого человека ничего не тронуто");
  assert.equal((await A.handle({ method: "DELETE", path: "/api/workouts", query: { day: "2026-11-20" }, headers: { host: "x", "x-fw": "1" } }, { db, now: new Date(NOW) })).status, 401);
  assert.equal((await w(c, "2026-11-20")).status, 201, "день можно отметить заново");
});

dbtest("журнал отдаётся целиком по запросу: новый телефон видит всю историю", async () => {
  const c = await newUser(db, 505, { now: NOW });
  const uid = (await db.query("SELECT id FROM users WHERE email = 'u505@test.kz'"))[0].id;
  await db.query("INSERT INTO workouts(user_id, day, program, day_id, base_points) SELECT $1, ('2026-01-01'::date + n), 'plan', 'w1', 20 FROM generate_series(0, 69) n", [uid]);
  assert.equal((await c.call("GET", "/api/workouts")).body.items.length, 60, "без предела как раньше");
  assert.equal((await c.call("GET", "/api/workouts?limit=1000")).body.items.length, 70);
  assert.equal((await c.call("GET", "/api/workouts?limit=0")).status, 400);
  assert.equal((await c.call("GET", "/api/workouts?limit=1001")).status, 400);
  assert.equal((await c.call("GET", "/api/me")).body.stats.workouts, 70);
});
