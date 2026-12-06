// Второй аудит сервера (декабрь 2026): каждая проверка ловит возврат найденной ошибки.
const test = require("node:test"), assert = require("node:assert/strict");
const { makeDb, client, newUser, makeAdmin } = require("./api.helpers");

test("аудит 2: параллельные попытки входа не обходят лимит 10 с одного адреса", async () => {
  const db = await makeDb();
  await newUser(db, 1);
  const atk = client(db); atk.setIp("9.9.9.9");
  const pw = Array.from({ length: 40 }, (_, i) => "wrong" + i); pw[35] = "password1";
  const st = (await Promise.all(pw.map(p => atk.call("POST", "/api/auth/login", { email: "u1@test.kz", password: p })))).map(r => r.status);
  assert.ok(st.filter(s => s === 401).length <= 10, "проверено не больше 10 неверных паролей");
  assert.ok(st.filter(s => s === 429).length >= 29);
  assert.notEqual(st[35], 200, "верный пароль внутри залпа не угадан");
  await db.close();
});

test("аудит 2: успешный вход не тратит лимит, 12 входов подряд проходят", async () => {
  const db = await makeDb();
  await newUser(db, 1);
  const c = client(db); c.setIp("5.5.5.5");
  for (let i = 0; i < 12; i++) assert.equal((await c.call("POST", "/api/auth/login", { email: "u1@test.kz", password: "password1" })).status, 200);
  await db.close();
});

test("аудит 2: неизвестная почта проверяется настоящим scrypt, время входа не выдаёт регистрацию", async () => {
  const db = await makeDb();
  await newUser(db, 1);
  const time = async email => { const c = client(db); c.setIp("8.8." + Math.random()); const s = process.hrtime.bigint(); await c.call("POST", "/api/auth/login", { email, password: "wrongpass" }); return Number(process.hrtime.bigint() - s) / 1e6; };
  await time("warmup@test.kz");
  let a = 0, b = 0; for (let i = 0; i < 6; i++) { a += await time("u1@test.kz"); b += await time("nobody" + i + "@test.kz"); }
  assert.ok(b > a / 3, `неизвестная ${b.toFixed(1)} мс против существующей ${a.toFixed(1)} мс`);
  await db.close();
});

test("аудит 2: параллельная регистрация с одного адреса не обходит лимит 20", async () => {
  const db = await makeDb();
  const regs = await Promise.all(Array.from({ length: 40 }, (_, i) => { const c = client(db); c.setIp("7.7.7.7"); return c.call("POST", "/api/auth/register", { email: "r" + i + "@t.kz", password: "password1", name: "Reg" + i }); }));
  assert.ok(regs.filter(r => r.status === 201).length <= 20);
  await db.close();
});

test("аудит 2: подход 0, false или пустая строка — 400, а не мусор в базе", async () => {
  const db = await makeDb();
  const c = await newUser(db, 1);
  for (const [i, v] of [[1, false], [2, 0], [3, ""], [4, null]]) {
    const r = await c.call("POST", "/api/sessions", { id: "00000000-0000-4000-8000-00000000000" + i, title: "T", durationSec: 60, day: "2026-11-02",
      items: [{ ex: "bench", name: "Bench", sets: [v, { reps: 5, kg: 10 }] }] });
    assert.equal(r.status, 400, JSON.stringify(v));
  }
  assert.equal((await c.call("GET", "/api/sessions")).body.items.length, 0);
  await db.close();
});

test("аудит 2: странное время начала не роняет сервер, оно просто не сохраняется", async () => {
  const db = await makeDb();
  const c = await newUser(db, 1);
  let n = 10;
  for (const v of ["-005000-01-01T00:00:00Z", "+012345-01-01T00:00:00Z", "0000-01-01T00:00:00Z", "2020-01-01T10:00:00Z"]) {
    const r = await c.call("POST", "/api/sessions", { id: "00000000-0000-4000-8000-0000000000" + (n++), title: "T", durationSec: 60, day: "2026-11-02", startedAt: v, items: [{ ex: "bench", name: "B", sets: [{ reps: 5, kg: 10 }] }] });
    assert.equal(r.status, 201, v);
  }
  const ok = await c.call("POST", "/api/sessions", { id: "00000000-0000-4000-8000-000000000099", title: "T", durationSec: 60, day: "2026-11-02", startedAt: "2026-11-02T07:30:00Z", items: [{ ex: "bench", name: "B", sets: [{ reps: 5, kg: 10 }] }] });
  assert.equal(ok.status, 201);
  const items = (await c.call("GET", "/api/sessions")).body.items;
  assert.equal(items.filter(s => s.startedAt).length, 1, "сохранено только время рядом с днём тренировки");
  await db.close();
});

test("аудит 2: фильтр ролей находит старых администраторов и тренеров за пределами 200 новых", async () => {
  const db = await makeDb();
  const boss = await newUser(db, 1);
  const bossId = await makeAdmin(db, "u1@test.kz");
  await newUser(db, 2);
  const oldId = (await db.query("SELECT id FROM users WHERE email='u2@test.kz'"))[0].id;
  await boss.call("POST", "/api/admin/users/" + oldId + "/role", { role: "trainer", on: true });
  await db.query("UPDATE users SET created_at = now() - interval '1 day' WHERE id IN ($1,$2)", [bossId, oldId]);
  await db.query("INSERT INTO users(email, password_hash, display_name) SELECT 'bulk'||g||'@t.kz', 'x', 'Bulk'||g FROM generate_series(1,200) g");
  assert.deepEqual((await boss.call("GET", "/api/admin/users?role=trainer")).body.items.map(u => u.id), [oldId]);
  assert.deepEqual((await boss.call("GET", "/api/admin/users?role=admin")).body.items.map(u => u.id), [bossId]);
  const users = (await boss.call("GET", "/api/admin/users?role=user")).body.items;
  assert.equal(users.length, 50);
  assert.ok(!users.some(u => u.id === bossId || u.id === oldId));
  assert.deepEqual((await boss.call("GET", "/api/admin/users?role=trainer&q=u2@")).body.items.map(u => u.id), [oldId]);
  process.env.ADMIN_USER_IDS = "";
  await db.close();
});

test("аудит 2: без подписки «Персональный тренер» задания не назначаются; после конца связи не закрываются", async () => {
  const db = await makeDb();
  const idOf = async n => (await db.query("SELECT id FROM users WHERE email=$1", ["u" + n + "@test.kz"]))[0].id;
  const boss = await newUser(db, 1); await makeAdmin(db, "u1@test.kz");
  await boss.call("POST", "/api/admin/promo", { tier: "personal", days: 30, maxUses: 5, code: "P-TEST" });
  const t = await newUser(db, 2), c = await newUser(db, 3);
  await boss.call("POST", "/api/admin/users/" + (await idOf(2)) + "/role", { role: "trainer", on: true });
  await c.call("POST", "/api/subscription/redeem", { code: "P-TEST" });
  const link = (await c.call("POST", "/api/trainers/" + (await idOf(2)) + "/request", {})).body.id;
  await t.call("POST", "/api/links/" + link + "/accept", {});
  const a1 = await t.call("POST", "/api/coach/clients/" + link + "/assignments", { title: "Arms", items: [{ ex: "curl", name: "Curl", sets: 3, reps: "10" }] });
  assert.equal(a1.status, 201);
  await db.query("UPDATE subscriptions SET until = now() - interval '1 day' WHERE user_id = $1", [await idOf(3)]);
  const a2 = await t.call("POST", "/api/coach/clients/" + link + "/assignments", { title: "Legs", items: [{ ex: "squat", name: "Squat", sets: 3, reps: "10" }] });
  assert.equal(a2.status, 403);
  await c.call("POST", "/api/links/" + link + "/end", {});
  assert.equal((await c.call("POST", "/api/assignments/" + a1.body.id + "/done", {})).status, 404);
  process.env.ADMIN_USER_IDS = "";
  await db.close();
});

test("аудит 2: null и объект не превращаются в текст «null» и «[object Object]»", async () => {
  const db = await makeDb();
  const c = await newUser(db, 1);
  assert.equal((await c.call("POST", "/api/trainer/apply", { bio: "Тренер по силовым, 8 лет опыта.", specialties: null })).status, 201);
  assert.equal((await c.call("GET", "/api/trainer/me")).body.profile.specialties, "");
  assert.equal((await c.call("POST", "/api/trainer/apply", { bio: "Тренер по силовым, 8 лет опыта.", specialties: { x: 1 } })).status, 400);
  assert.equal((await c.call("POST", "/api/workouts", { day: "2026-11-02", program: "full", dayId: "d1", title: { x: 1 } })).status, 400);
  await db.close();
});
