// Статистика тренировок: тоннаж (вес × повторения), время, подходы, нагрузка по мышцам и уровни мышц. Чистые функции, без страницы.
// Тренировка (session): { id, date: "YYYY-MM-DD", durationSec, title, items: [{ ex, name, sets: [{ reps, kg }] }] }.
// Отметки готовых программ без записи подходов (log) считаются тренировками, но не дают ни веса, ни времени: их никто не измерял.
(function (root) {
  "use strict";

  // Уровни мышцы по числу рабочих подходов в неделю (среднее за период). Ориентир, а не норма: 10–20 подходов на мышцу в неделю
  // часто называют хорошим объёмом для роста, меньше — поддержка, больше 20 — уже много для новичка.
  const LEVELS = [
    { id: 0, label: "Нет нагрузки", min: 0 },
    { id: 1, label: "Дерево", min: 0.01 },
    { id: 2, label: "Бронза", min: 5 },
    { id: 3, label: "Серебро", min: 10 },
    { id: 4, label: "Золото", min: 15 },
  ];
  const levelFor = setsPerWeek => LEVELS.reduce((lvl, l) => (setsPerWeek >= l.min && setsPerWeek > 0 ? l.id : lvl), 0);

  const dayNum = d => {
    if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
    return Number.isFinite(t) ? Math.round(t / 86400000) : null;
  };
  const dayStr = n => new Date(n * 86400000).toISOString().slice(0, 10);

  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  // Подходы с реальными повторениями; вес 0 (своё тело) допустим.
  const setsOf = it => (it && Array.isArray(it.sets) ? it.sets.filter(s => s && num(s.reps) > 0) : []);
  const items = s => (s && Array.isArray(s.items) ? s.items : []);
  function volume(session) {
    let sets = 0, reps = 0, kg = 0;
    items(session).forEach(it => setsOf(it).forEach(s => { sets++; reps += num(s.reps); kg += num(s.reps) * Math.max(0, num(s.kg)); }));
    return { sets, reps, tonnage: Math.round(kg * 10) / 10 };
  }
  // Подходы по мышцам: подход засчитывается каждой основной мышце упражнения. muscleOf(ex) → список id мышц.
  function muscleSets(session, muscleOf) {
    const out = {};
    items(session).forEach(it => { const n = setsOf(it).length; if (n) (muscleOf(it.ex) || []).forEach(m => { out[m] = (out[m] || 0) + n; }); });
    return out;
  }

  const PERIODS = { week: 7, month: 30, year: 365, all: null };
  // Русское число: 1 подход, 3 подхода, 5 подходов (и 11–14 подходов).
  const plural = (n, one, few, many) => { const a = Math.abs(Math.trunc(Number(n) || 0)); return a % 10 === 1 && a % 100 !== 11 ? one : [2, 3, 4].includes(a % 10) && ![12, 13, 14].includes(a % 100) ? few : many; };
  const nSets = n => n + " " + plural(n, "подход", "подхода", "подходов");
  const inWindow = (date, todayNum, days) => { const n = dayNum(date); return n !== null && n <= todayNum && (days === null || n > todayNum - days); };
  // Тренировка — это день с тренировкой, как на сервере: вторая запись за день дополняет его, а не считается отдельно. Даты по порядку.
  const workoutDays = (sessions, log) => [...new Set((sessions || []).concat(log || []).map(x => x && x.date).filter(d => dayNum(d) !== null))].sort();

  // sessions, log — массивы из состояния; period — week | month | year | all.
  // markSets(отметка) → { мышца: подходов } или null: примерная нагрузка отмеченной программы или быстрой отметки без записи подходов.
  function summarize(sessions, log, period, todayNum, muscleOf, markSets) {
    const days = PERIODS[period] === undefined ? 30 : PERIODS[period];
    const ss = (sessions || []).filter(s => inWindow(s.date, todayNum, days)), lg = (log || []).filter(l => inWindow(l.date, todayNum, days));
    // Отметка программы без подходов даёт примерную нагрузку; если к ней записана сессия (sid) или это запись из логгера (free), нагрузка уже учтена.
    const marks = lg.filter(l => !l.sid && l.p !== "free");
    let sets = 0, kg = 0, sec = 0;
    const muscles = {};
    ss.forEach(s => {
      const v = volume(s); sets += v.sets; kg += v.tonnage; sec += Math.max(0, num(s.durationSec));
      const ms = muscleSets(s, muscleOf || (() => []));
      Object.keys(ms).forEach(m => { muscles[m] = (muscles[m] || 0) + ms[m]; });
    });
    const est = {};
    if (markSets) marks.forEach(l => { const ms = markSets(l); if (ms) Object.keys(ms).forEach(m => { muscles[m] = (muscles[m] || 0) + ms[m]; est[m] = (est[m] || 0) + ms[m]; }); });
    // Длина периода для «подходов в неделю»: у «всего» это время от первой тренировки (не меньше недели).
    let span = days;
    if (days === null) {
      // Первая тренировка — по записанным подходам и по отметкам программ: иначе без записей окно сжималось до недели и уровень завышался.
      const first = ss.concat(lg).map(s => dayNum(s && s.date)).filter(n => n !== null).sort((a, b) => a - b)[0];
      span = first === undefined ? 7 : Math.max(7, todayNum - first + 1);
    }
    const weeks = Math.max(1, span / 7);
    const byMuscle = {};
    Object.keys(muscles).forEach(m => { const perWeek = muscles[m] / weeks; byMuscle[m] = { sets: muscles[m], perWeek: Math.round(perWeek * 10) / 10, level: levelFor(perWeek), est: est[m] || 0 }; });
    const recorded = new Set(ss.map(s => s.date));
    return { workouts: workoutDays(ss, lg).length, sessions: ss.length, marks: new Set(marks.map(l => l.date).filter(d => !recorded.has(d))).size, estimated: Object.keys(est).length > 0, sets, tonnage: Math.round(kg * 10) / 10, seconds: sec, minutes: Math.round(sec / 60), byMuscle };
  }
  const levelCounts = byMuscle => { const c = { 1: 0, 2: 0, 3: 0, 4: 0 }; Object.keys(byMuscle || {}).forEach(m => { const l = byMuscle[m].level; if (l > 0) c[l]++; }); return c; };

  // Последние недели для столбиков: от старых к новым, неделя — 7 дней, последняя заканчивается сегодня.
  function weekly(sessions, log, todayNum, count) {
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
      const hi = todayNum - i * 7, lo = hi - 6;
      const inRange = d => { const n = dayNum(d); return n !== null && n >= lo && n <= hi; };
      const ss = (sessions || []).filter(s => inRange(s.date));
      out.push({ from: dayStr(lo), workouts: workoutDays(ss, (log || []).filter(l => inRange(l.date))).length, tonnage: Math.round(ss.reduce((a, s) => a + volume(s).tonnage, 0)), minutes: Math.round(ss.reduce((a, s) => a + Math.max(0, num(s.durationSec)), 0) / 60) });
    }
    return out;
  }

  const nbsp = " ";
  // Цель на сегодня по простой схеме тренера (двойная прогрессия): добавил повторение, дошёл до 12 — добавь вес и снова начни с 8.
  // Своё тело (вес 0): просто на повторение больше. prev — подходы прошлой тренировки этого упражнения.
  // rpe — как тяжело было в прошлый раз (1–10): 9–10 — повтори то же, 5 и ниже — было легко, можно добавить вес.
  function nextTarget(prev, rpe) {
    const sets = (Array.isArray(prev) ? prev : []).filter(s => s && num(s.reps) > 0);
    if (!sets.length) return null;
    const top = sets.reduce((a, b) => (num(b.kg) > num(a.kg) || (num(b.kg) === num(a.kg) && num(b.reps) > num(a.reps)) ? b : a));
    const kg = Math.max(0, num(top.kg)), reps = Math.round(num(top.reps));
    const hard = Number(rpe) >= 9, easy = Number(rpe) > 0 && Number(rpe) <= 5, step = kg < 20 ? 1 : 2.5;
    if (hard) return { kind: "hold", reps, kg };
    if (kg <= 0) return { kind: "rep", reps: reps + (easy ? 2 : 1), kg: 0 };
    if (easy && reps >= 8) return { kind: "easy", reps, kg: Math.round((kg + step) * 10) / 10 };
    if (reps >= 12) return { kind: "weight", reps: 8, kg: Math.round((kg + (kg < 20 ? 1 : 2.5)) * 10) / 10 };
    return { kind: "rep", reps: reps + 1, kg };
  }
  // Что сказал бы тренер по недельной нагрузке: перекос тянущих и жимовых, забытые ноги, мышцы без нагрузки. byMuscle — из summarize.
  const GROUPS = { push: ["chest", "shoulders", "triceps"], pull: ["lats", "traps", "biceps"], legs: ["quads", "hamstrings", "glutes", "calves"], core: ["abs", "obliques", "lower_back"] };
  function coachAdvice(byMuscle, labelOf) {
    const by = byMuscle || {}, g = {};
    Object.keys(GROUPS).forEach(k => { g[k] = GROUPS[k].reduce((a, m) => a + (by[m] ? by[m].sets : 0), 0); });
    const upper = g.push + g.pull, total = upper + g.legs + g.core, out = [];
    if (total < 6) return out;
    if (g.push >= 6 && g.pull < g.push * 0.5) out.push({ id: "pull", muscle: "lats", text: "Спину и бицепс ты нагружаешь меньше чем вдвое по сравнению с грудью, плечами и трицепсом (" + nSets(g.pull) + " против " + g.push + "). Такой перекос тянет плечи вперёд. Добавь тяги." });
    else if (g.pull >= 6 && g.push < g.pull * 0.5) out.push({ id: "push", muscle: "chest", text: "Грудь, плечи и трицепс заметно отстают от спины (" + nSets(g.push) + " против " + g.pull + "). Добавь жимы." });
    if (upper >= 9 && g.legs < upper / 3) out.push({ id: "legs", muscle: "quads", text: "Ноги почти не работали: " + nSets(g.legs) + " против " + upper + " на верх тела. Это самые большие мышцы, добавь приседания или ягодичный мост." });
    const none = ["chest", "lats", "shoulders", "quads", "glutes", "abs"].filter(m => !(by[m] && by[m].sets > 0));
    if (none.length && out.length < 2) out.push({ id: "none", muscle: none[0], text: "За этот период нет нагрузки на: " + none.map(m => (labelOf ? labelOf(m) : m).toLowerCase()).join(", ") + ". Поставь их в следующую тренировку." });
    return out.slice(0, 2);
  }

  // Вес: до тонны — в килограммах, дальше — в тоннах с одной цифрой после запятой.
  function fmtKg(kg) {
    const v = Math.max(0, num(kg));
    if (v < 1000) return (Math.round(v * 10) / 10).toString().replace(".", ",") + nbsp + "кг";
    return (Math.round(v / 100) / 10).toString().replace(".", ",") + nbsp + "т";
  }
  function fmtTime(sec) {
    const m = Math.round(Math.max(0, num(sec)) / 60);
    if (m < 60) return m + nbsp + "мин";
    const h = Math.floor(m / 60), r = m % 60;
    return h + nbsp + "ч" + (r ? nbsp + r + nbsp + "мин" : "");
  }
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const fmtDay = d => Number(d.slice(8, 10)) + nbsp + MONTHS[Number(d.slice(5, 7)) - 1];
  // Изменение замера всегда с периодом: от первого замера к последнему. items — по возрастанию даты. У клиента и у тренера одно и то же.
  function change(items) {
    if (!Array.isArray(items) || items.length < 2) return null;
    return { delta: Math.round((num(items[items.length - 1].value) - num(items[0].value)) * 10) / 10, since: items[0].day };
  }
  // «−2,1 кг с 27 сентября»
  // Фунты и дюймы склоняются по числу («−3 фунта», «+5 дюймов»); дробное число берёт форму «фунта».
  const DECL = { "фунт": ["фунт", "фунта", "фунтов"], "дюйм": ["дюйм", "дюйма", "дюймов"] };
  const unitFor = (v, unit) => { const d = DECL[unit], a = Math.abs(num(v)); return !d ? unit : Number.isInteger(a) ? plural(a, d[0], d[1], d[2]) : d[1]; };
  const fmtChange = (delta, unit, since) => (delta > 0 ? "+" : delta < 0 ? "−" : "") + String(Math.abs(num(delta))).replace(".", ",") + nbsp + unitFor(delta, unit) + " с " + fmtDay(since);
  const fmtClock = sec => { const s = Math.max(0, Math.floor(num(sec))), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(r).padStart(2, "0"); };

  // Короткая запись для сообщения тренеру: упражнения с подходами и итоги.
  function summaryText(session, dateLabel) {
    const v = volume(session), lines = [];
    items(session).forEach(it => {
      const ss = setsOf(it);
      if (ss.length) lines.push(it.name + ": " + ss.map(s => (num(s.kg) > 0 ? s.reps + "×" + num(s.kg).toString().replace(".", ",") : s.reps + " повт.")).join(", "));
    });
    const tail = "\nИтого: " + nSets(v.sets) + ", " + fmtKg(v.tonnage).replace(nbsp, " ") + ", " + fmtTime(session.durationSec).replace(/\u00A0/g, " ") + (session.rpe ? ", тяжесть " + session.rpe + " из 10" : "") + ".";
    let body = "Тренировка" + (dateLabel ? " " + dateLabel : "") + ": " + session.title + "\n" + lines.join("\n");
    // Сообщение тренеру не длиннее 2000 символов: длинный список упражнений обрезается, итог остаётся.
    if (body.length + tail.length > 1990) body = body.slice(0, 1990 - tail.length - 2).replace(/\n[^\n]*$/, "") + "\n…";
    return body + tail;
  }

  const api = { plural, nSets, LEVELS, levelFor, dayNum, dayStr, volume, muscleSets, workoutDays, summarize, levelCounts, weekly, fmtKg, fmtTime, fmtDay, change, fmtChange, fmtClock, summaryText, nextTarget, coachAdvice, PERIODS };
  root.Stats = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
