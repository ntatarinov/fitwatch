const test = require("node:test"), assert = require("node:assert/strict");
require("./setup.js");
const N = require("../nav.js");

const chain = (...hs) => hs.map(h => ({ h }));
const hs = t => t.map(e => e.h).join(" ");

test("раздел по прямой ссылке: четыре раздела меню, для всех ролей одинаково", () => {
  for (const a of ["programs", "p/start", "d/start/d1", "e/start/squat", "x/squat", "library", "machines", "me", "plan", "pd/w1", "log", "go", "session/1", "stats", "quick", "premium", "pp/x", "ppd/x/y"])
    assert.equal(N.tabOf("#/" + a, false), "workouts", a);
  for (const a of ["checkin", "trainer", ""]) assert.equal(N.tabOf("#/" + a, false), "home", a);
  for (const a of ["food", "food/report"]) assert.equal(N.tabOf("#/" + a, false), "food", a);
  for (const a of ["profile", "account", "account/login", "account/move", "rating", "body", "sleep", "tariffs", "admin", "ideas", "guide", "become", "trainers", "assigned", "chat/5", "coach", "coach/analytics", "client/5", "coach/demo"]) {
    assert.equal(N.tabOf("#/" + a, false), "profile", a);
    assert.equal(N.tabOf("#/" + a, true), "profile", a + " (тренер)");
  }
  assert.equal(N.tabOf("#/неизвестно", false), "home");
  assert.deepEqual(Object.keys(N.ROOT), ["home", "workouts", "food", "profile"]);
  assert.deepEqual(Object.values(N.ROOT_NAME), ["Главная", "Тренировки", "Питание", "Профиль"]);
});

test("корни: четыре раздела меню без «Назад»; тренер, клиенты и «Мой тренер» уже не корни", () => {
  assert.ok(["", "#", "#/", "#/food", "#/profile", "#/programs", "#/programs/cardio", "#/programs/lfk"].every(h => N.isRoot(h, false)));
  assert.ok(["#/coach", "#/coach/analytics", "#/coach/demo", "#/trainers"].every(h => !N.isRoot(h, true) && !N.isRoot(h, false)));
  assert.ok(!N.isRoot("#/food/report", false) && !N.isRoot("#/stats", false) && !N.isRoot("#/library", false));
});

test("родитель при прямом заходе: иерархия, иначе корень раздела; чат решает сам", () => {
  const p = h => N.parentOf(h, false);
  assert.equal(p("#/p/start"), "#/programs");
  assert.equal(p("#/d/start/d1"), "#/p/start");
  assert.equal(p("#/e/start/squat"), "#/p/start");
  assert.equal(p("#/x/squat"), "#/library");
  assert.equal(p("#/machines/leg_press"), "#/machines");
  assert.equal(p("#/machines"), "#/programs");
  assert.equal(p("#/pd/w1"), "#/plan");
  assert.equal(p("#/ppd/strong/d1"), "#/pp/strong");
  assert.equal(p("#/session/abc"), "#/stats");
  assert.equal(p("#/stats"), "#/programs", "статистика по прямой ссылке ведёт в Тренировки");
  assert.equal(p("#/trainer"), "#/", "Помощник напрямую на Главной");
  for (const a of ["sleep", "rating", "body", "account", "guide", "tariffs", "become"]) assert.equal(p("#/" + a), "#/profile", a);
  assert.equal(p("#/food/report"), "#/food");
  assert.equal(N.parentOf("#/trainers", true), "#/profile"); assert.equal(N.parentOf("#/trainers", false), "#/profile");
  assert.equal(N.parentOf("#/coach", true), "#/profile"); assert.equal(N.parentOf("#/coach/demo", false), null, "пример кабинета туда, откуда его открыли");
  assert.equal(N.parentOf("#/assigned", false), "#/trainers");
  assert.equal(N.parentOf("#/client/demo-2", true), "#/coach/demo");
  assert.equal(p("#/chat/5"), null);
});

test("цепочка: вперёд копится, на предыдущий экран — шаг назад, корень начинает заново", () => {
  let t = chain("#/");
  for (const h of ["#/programs", "#/p/start", "#/d/start/d1"]) t = N.step(t, h, {});
  assert.equal(hs(t), "#/programs #/p/start #/d/start/d1");
  t = N.step(t, "#/p/start", {});
  assert.equal(hs(t), "#/programs #/p/start", "ссылка на предыдущий экран снимает шаг");
  t = N.step(t, "#/p/start", {});
  assert.equal(hs(t), "#/programs #/p/start", "тот же экран ничего не меняет");
  assert.equal(hs(N.step(t, "#/food", {})), "#/food");
  assert.equal(hs(N.step(t, "#/profile", {})), "#/profile", "корень Профиля начинает цепочку заново");
  assert.equal(hs(N.step(t, "#/programs", {})), "#/programs", "корень Тренировок тоже");
  assert.equal(hs(N.step(t, "#/coach/demo", { coach: true })), "#/programs #/p/start #/coach/demo", "пример кабинета не корень");
  let long = chain("#/");
  for (let i = 0; i < 50; i++) long = N.step(long, "#/x/e" + i, {});
  assert.equal(long.length, 30, "цепочка не растёт бесконечно");
});

test("вкладки одного экрана и вид тренировки не копят «Назад»", () => {
  assert.equal(hs(N.step(chain("#/", "#/stats"), "#/stats/month", {})), "#/ #/stats/month");
  assert.equal(hs(N.step(chain("#/", "#/programs"), "#/programs/cardio", {})), "#/programs/cardio");
  assert.equal(hs(N.step(chain("#/", "#/account"), "#/account/register", {})), "#/ #/account/register");
  assert.equal(hs(N.step(chain("#/", "#/d/start/d1", "#/log/start/d1"), "#/go", {})), "#/ #/d/start/d1 #/go", "по шагам и списком — один экран");
  assert.equal(hs(N.step(chain("#/", "#/machines"), "#/machines/leg_press", {})), "#/ #/machines #/machines/leg_press", "список и карточка тренажёра — разные экраны");
  assert.equal(hs(N.step(chain("#/", "#/x/squat"), "#/x/lunge", {})), "#/ #/x/squat #/x/lunge");
});

test("адрес, который сразу уводит дальше, уступает место экрану, куда увёл", () => {
  assert.equal(hs(N.step(chain("#/", "#/go/plan/w1"), "#/go", {})), "#/ #/go");
  assert.equal(hs(N.step(chain("#/", "#/go/assigned/3"), "#/assigned", {})), "#/ #/assigned", "задание без входа: без петли назад");
  assert.equal(hs(N.step(chain("#/", "#/library", "#/x/squat", "#/log/ex/squat"), "#/log", {})), "#/ #/library #/x/squat #/log");
  assert.ok(N.passing("#/go/start/d1") && N.passing("#/log/ex/squat") && !N.passing("#/log/start/d1") && !N.passing("#/go"));
});

test("переход после действия заменяет экран формы или тренировки", () => {
  assert.equal(hs(N.step(chain("#/", "#/programs", "#/me"), "#/plan", { swap: true })), "#/ #/programs #/plan", "после анкеты «Назад» не в анкету");
  assert.equal(hs(N.step(chain("#/", "#/plan", "#/me"), "#/plan", { swap: true })), "#/ #/plan");
  assert.equal(hs(N.step(chain("#/", "#/d/start/d1", "#/go"), "#/session/s1/new", { swap: true })), "#/ #/d/start/d1 #/session/s1/new", "итог встаёт на место тренировки");
  assert.equal(hs(N.step(chain("#/tariffs", "#/account/login"), "#/tariffs", { swap: true })), "#/tariffs", "после входа туда, где попросили войти");
  assert.equal(hs(N.step(chain("#/me"), "#/plan", { swap: true })), "#/plan");
  assert.equal(hs(N.step(chain("#/profile", "#/coach"), "#/chat/5", { swap: true, coach: true })), "#/profile #/chat/5", "кабинет тренера уступает место чату, корень раздела остаётся");
  assert.equal(hs(N.step(chain("#/programs"), "#/plan", { swap: true })), "#/programs #/plan", "корень Тренировок действие не вытесняет");
});

test("названия для «Назад»: корни по меню, тренировка одним словом, иначе заголовок экрана или справочник", () => {
  assert.equal(N.nameOf("#/", "Привет, Анна!", false), "Главная");
  assert.equal(N.nameOf("#/programs", "Тренировки", false), "Тренировки");
  assert.equal(N.nameOf("#/trainers", "Мой тренер", false), "Мой тренер");
  assert.equal(N.nameOf("#/trainers", "", true), "Мой тренер");
  assert.equal(N.nameOf("#/coach", "", true), "Клиенты");
  assert.equal(N.nameOf("#/go", "Приседания", false), "Тренировка");
  assert.equal(N.nameOf("#/log/start/d1", "", false), "Тренировка");
  assert.equal(N.nameOf("#/trainer", "Тренер по правилам, без ИИ", false), "Помощник");
  assert.equal(N.nameOf("#/client/5", "Анна Иванова", true), "Анна Иванова");
  assert.equal(N.nameOf("#/p/start", "", false), "Старт с нуля");
  assert.equal(N.nameOf("#/x/squat", "", false), "Приседания");
  assert.equal(N.nameOf("#/library", "", false), "Упражнения");
  assert.equal(N.nameOf("#/stats", "", false), "Статистика");
  assert.equal(N.norm(""), "#/");
  assert.equal(N.norm("#/stats/"), "#/stats");
});
