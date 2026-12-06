// Чьи данные лежат на устройстве и как они сходятся с сервером. Чистая логика: запросы и страницы живут в app.js.
// Гость хранится в fitwatch.v1, вошедший в fitwatch.v1.u.<id>. В fitwatch.who записано, чей ключ открыть при запуске, пока сервер не ответил.
(function (root) {
  "use strict";
  const KEY = "fitwatch.v1", WHO = "fitwatch.who";
  const userKey = id => KEY + ".u." + id;
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  // Список с сервера упёрся в предел: про записи старше его края сервер ничего не сказал, и удалять их нельзя.
  const edgeOf = (list, limit, field) => (list.length >= limit ? list[list.length - 1][field] : "");

  // Записи с подходами. Чего на сервере нет и что не ждёт отправки, удалено с другого устройства.
  function mergeSessions(local, items, limit) {
    const ids = new Set(items.map(x => x.id)), edge = edgeOf(items, limit, "date");
    const kept = local.filter(s => ids.has(s.id) || s.pending || s.date < edge);
    kept.forEach(s => { if (ids.has(s.id)) s.pending = false; });
    const have = new Set(kept.map(s => s.id));
    return kept.concat(items.filter(x => !have.has(x.id)).map(x => Object.assign({}, x, { pending: false })));
  }

  // Журнал вошедшего: дни и баллы с бонусом берутся с сервера, а подробности устройства (привязка к записи, мышцы быстрой отметки) сохраняются.
  // rows — ответ /api/workouts, новые сверху; sessions — уже сведённые записи с подходами.
  function mergeLog(log, rows, sessions, limit) {
    const mine = new Map(log.map(l => [l.date, l])), days = new Set(rows.map(r => r.day)), edge = edgeOf(rows, limit, "day");
    const out = rows.map(r => {
      const l = mine.get(r.day), e = Object.assign({}, l, { date: r.day, p: r.program, d: r.dayId, points: r.points + r.bonus }), same = sessions.filter(s => s.date === r.day);
      delete e.pending; delete e.sid;
      if (r.title) e.t = r.title;
      // Своя привязка живёт, пока запись на месте; на новом устройстве запись находится по программе и дню.
      const had = l && l.sid, link = same.find(s => s.id === had) || same.find(s => s.program === r.program && s.dayId === r.dayId) || (had ? same[0] : null);
      if (link) e.sid = link.id;
      return e;
    });
    log.forEach(l => { if (!days.has(l.date) && (l.pending || l.date < edge)) out.push(l); });
    return out.sort(byDate);
  }

  // Анкета с сервера в виде, в каком её заполняет человек. Без цели анкета считается незаполненной.
  function meFromProfile(p) {
    if (!p || !p.goal) return null;
    const v = x => (x === undefined ? null : x);
    return { goal: p.goal, level: p.level || 1, days: p.days || 3, minutes: p.minutes || 30, place: p.place || "home", limits: Array.isArray(p.limits) ? p.limits : [], sex: v(p.sex), age: v(p.age), height: v(p.height), weight: v(p.weight) };
  }
  const ME_FIELDS = ["goal", "level", "days", "minutes", "place", "limits", "sex", "age", "height", "weight"];
  const sameMe = (a, b) => !!a && !!b && ME_FIELDS.every(k => JSON.stringify(a[k] === undefined ? null : a[k]) === JSON.stringify(b[k] === undefined ? null : b[k]));

  // Что на устройстве записал гость: строка для вопроса о переносе. Пусто — переносить нечего.
  function summary(g) {
    const days = new Set(g.log.map(l => l.date).concat(g.sessions.map(s => s.date))).size, out = [];
    if (days) out.push("тренировок: " + days);
    if (g.food.length) out.push("записей еды: " + g.food.length);
    if (g.sleep.length) out.push("записей сна: " + g.sleep.length);
    if (g.water.length) out.push("дней с водой: " + g.water.length);
    if (g.checkins.length) out.push("отзывов: " + g.checkins.length);
    if ((g.fit || []).length) out.push("тестов формы: " + g.fit.length);
    if ((g.cardio || []).length) out.push("кардио: " + g.cardio.length);
    if (g.me) out.push("цель и план");
    return out.join(", ");
  }

  // Перенос гостя в аккаунт: у дня и у анкеты главная запись аккаунта, остальное добавляется. Меняет a.
  function mergeGuest(a, g) {
    const days = new Set(a.log.map(l => l.date)), ids = new Set(a.sessions.map(s => s.id));
    const oncePerDay = (list, more) => { const have = new Set(list.map(x => x.date)); return list.concat(more.filter(x => !have.has(x.date))); };
    a.log = a.log.concat(g.log.filter(l => !days.has(l.date))).sort(byDate);
    a.sessions = a.sessions.concat(g.sessions.filter(s => !ids.has(s.id)));
    a.food = a.food.concat(g.food);
    a.kept = a.kept.concat(g.kept);
    a.cardio = (a.cardio || []).concat(g.cardio || []);
    if (!a.deload && g.deload) a.deload = g.deload;
    ["checkins", "sleep", "water", "fit", "ready"].forEach(k => { a[k] = oncePerDay(a[k] || [], g[k] || []); });
    a.done = Object.assign({}, g.done, a.done);
    a.watched = Object.assign({}, g.watched, a.watched);
    ["me", "plan", "draft"].forEach(k => { if (!a[k]) a[k] = g[k]; });
    a.seen = Array.from(new Set((a.seen || []).concat(g.seen || [])));
    return a;
  }

  const api = { KEY, WHO, userKey, mergeSessions, mergeLog, meFromProfile, sameMe, summary, mergeGuest };
  root.Store = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
