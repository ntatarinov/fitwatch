// Готовность сегодня и разгрузочная неделя. Только логика; страница — pages-ready.js.
// Это тренерские правила, а не медицинская оценка:
//  — простуда «выше шеи» (насморк, першение без температуры) — можно легко; «ниже шеи» (температура, ломота, кашель, желудок) — отдых;
//  — недосып меньше 6 часов, сильная крепатура, мало сил, несколько тяжёлых дней подряд — каждый признак снижает нагрузку;
//  — после 5–6 недель тренировок подряд — неделя разгрузки: те же упражнения, примерно вдвое меньше подходов.
(function (root) {
  "use strict";
  const LEVELS = {
    go: { title: "Как обычно", tone: 3, tip: "Тренируйтесь по плану. Хорошая разминка — и вперёд." },
    light: { title: "Сегодня полегче", tone: 2, tip: "Сделайте на 1 подход меньше в каждом упражнении и заканчивайте подход за 2–3 повтора до отказа. Вместо интервалов — ходьба в зоне 2." },
    rest: { title: "Сегодня восстановление", tone: 1, tip: "Прогулка 20–30 минут в лёгком темпе и растяжка. Ранний отбой сделает больше, чем тяжёлая тренировка." },
  };
  const SORE = ["Нет", "Чуть-чуть", "Заметно", "Сильно"];
  const ENERGY = ["", "Совсем нет", "Мало", "Обычно", "Хорошо", "Много"];
  const SICK = { none: "Здоров", above: "Насморк, першит горло", below: "Температура, ломота, кашель" };

  // in: { sleep: часы или null, sore: 0..3, energy: 1..5, sick: none|above|below, pain: true|false }, hard: число тяжёлых дней подряд до сегодня.
  function assess(a, hard) {
    const reasons = [];
    if (a.sick === "below") return { level: "rest", reasons: ["Симптомы «ниже шеи»: при температуре и ломоте тренировки замедляют выздоровление и опасны для сердца. Вернитесь к нагрузке через 1–2 дня после выздоровления."] };
    let flags = 0;
    if (a.sick === "above") { flags++; reasons.push("Лёгкая простуда: можно двигаться, но без тяжёлых подходов."); }
    if (Number.isFinite(a.sleep) && a.sleep < 6) { flags++; reasons.push("Сон меньше 6 часов: восстановление не успело."); }
    if (a.sore >= 2) { flags++; reasons.push(a.sore === 3 ? "Сильная крепатура: эти мышцы сегодня лучше не нагружать." : "Мышцы ещё болят после прошлой тренировки."); }
    if (a.energy <= 2) { flags++; reasons.push("Мало сил."); }
    if (hard >= 3) { flags++; reasons.push("Уже " + hard + " дня подряд с тренировками: телу нужна передышка."); }
    let level = flags === 0 ? "go" : flags === 1 ? "light" : "rest";
    if (a.pain) { if (level === "go") level = "light"; reasons.push("Острая боль в суставе или мышце: не нагружайте это место. Если боль сильная или не проходит 2–3 дня — к врачу."); }
    return { level, reasons };
  }

  // Ввод формы → чистая запись дня или null.
  function entry(date, raw) {
    const num = v => (v === "" || v === null || v === undefined ? NaN : Number(String(v).replace(",", ".")));
    const sleep = num(raw.sleep), sore = Math.round(num(raw.sore)), energy = Math.round(num(raw.energy));
    if (!(sore >= 0 && sore <= 3) || !(energy >= 1 && energy <= 5)) return null;
    if (Number.isFinite(sleep) && !(sleep >= 0 && sleep <= 14)) return null;
    const sick = Object.keys(SICK).includes(raw.sick) ? raw.sick : "none";
    return { date, sleep: Number.isFinite(sleep) ? Math.round(sleep * 2) / 2 : null, sore, energy, sick, pain: !!raw.pain };
  }

  const dayNum = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; };
  // Дней с тренировкой подряд, заканчивая вчерашним днём.
  function hardDays(dates, today) {
    const set = new Set((dates || []).map(dayNum).filter(n => n !== null)), t = dayNum(today);
    let n = 0;
    while (set.has(t - 1 - n)) n++;
    return n;
  }
  // Понедельник недели для номера дня (1970-01-01 был четвергом).
  const monday = n => n - ((n + 3) % 7);
  // Сколько недель подряд (с понедельника) было хотя бы 2 тренировки: текущая неделя считается, если в ней уже 2; разгрузка обнуляет счёт.
  function weeksInRow(dates, today, deloadDate) {
    const t = dayNum(today), from = deloadDate ? monday(dayNum(deloadDate)) + 7 : -Infinity, per = new Map();
    (dates || []).map(dayNum).filter(n => n !== null && n <= t).forEach(n => { const w = monday(n); per.set(w, (per.get(w) || 0) + 1); });
    let w = monday(t), n = 0;
    if ((per.get(w) || 0) < 2) w -= 7; // текущая неделя ещё не набрала — смотрим с прошлой
    while (w >= from && (per.get(w) || 0) >= 2) { n++; w -= 7; }
    return n;
  }
  // Пора ли разгрузка: 6 недель подряд, или 5 при средней тяжести последних тренировок 8 и выше.
  function deloadDue(weeks, avgRpe) {
    return weeks >= 6 || (weeks >= 5 && Number.isFinite(avgRpe) && avgRpe >= 8);
  }
  const DELOAD_TIP = "Неделя разгрузки: те же упражнения и тот же вес, но примерно вдвое меньше подходов. Кардио — только лёгкое. Через неделю — обычный план: силы обычно возвращаются с запасом.";

  const api = { LEVELS, SORE, ENERGY, SICK, assess, entry, hardDays, weeksInRow, deloadDue, DELOAD_TIP, monday, dayNum };
  root.Ready = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
