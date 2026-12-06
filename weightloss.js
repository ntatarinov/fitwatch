// Похудение без потери мышц: средний вес по неделям вместо скачков по дням, оценка темпа, силовые и белок.
// Только логика; показ — карточка в «Тренировках» (pages-ready.js) и блок на странице веса (pages-account.js).
// Ориентиры (общепринятые в спортивной диетологии): снижать 0,5–1 % веса тела в неделю; быстрее — растёт доля потерянных мышц;
// силовые 2 и больше раз в неделю (ВОЗ 2020) и достаточно белка (норма из nutrition.js: 1,8 г на кг при похудении).
(function (root) {
  "use strict";
  const dayNum = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; };
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const r1 = v => Math.round(v * 10) / 10;

  // items — замеры веса [{day, value}] в кг. Средние за последние 7 дней и за 7 дней до них; изменение и процент в неделю.
  function weekly(items, today) {
    const t = dayNum(today), now = [], before = [];
    (items || []).forEach(i => { const n = dayNum(i && i.day), v = Number(i && i.value); if (n === null || !Number.isFinite(v)) return; if (n <= t && n > t - 7) now.push(v); else if (n <= t - 7 && n > t - 14) before.push(v); });
    if (!now.length) return null;
    const a = r1(avg(now));
    if (!before.length) return { avg: a, n: now.length, prev: null, delta: null, pct: null };
    const p = r1(avg(before)), d = r1(a - p);
    return { avg: a, n: now.length, prev: p, delta: d, pct: Math.round((a - p) / p * 1000) / 10 };
  }

  // Оценка темпа при цели «похудеть». pct — изменение в процентах за неделю (отрицательное — снижение).
  function pace(pct) {
    if (!Number.isFinite(pct)) return null;
    if (pct < -1) return { id: "fast", tone: 2, title: "Слишком быстро", text: "Больше 1 % веса в неделю: так вместе с жиром уходят мышцы. Добавьте 100–200 ккал в день и держите белок по норме." };
    if (pct <= -0.25) return { id: "good", tone: 3, title: "Хороший темп", text: "0,5–1 % в неделю — темп, при котором уходит в основном жир. Продолжайте." };
    if (pct <= 0.25) return { id: "flat", tone: 2, title: "Вес стоит", text: "Неделя без изменений — это нормально. Если так 2–3 недели подряд, уменьшите порции примерно на 10 % или добавьте ходьбу." };
    return { id: "up", tone: 1, title: "Вес растёт", text: "Проверьте дневник питания: часто дело в напитках, перекусах и выходных. Одна неделя — не повод для тревоги." };
  }

  // Дни с силовой нагрузкой за последние 7 дней: записанные подходы и отметки программ, кроме кардио и растяжки.
  const NOT_STRENGTH = ["cardio", "stretch", "runyoga"];
  function strengthDays(log, sessions, today) {
    const t = dayNum(today), days = new Set();
    const inWeek = d => { const n = dayNum(d); return n !== null && n <= t && n > t - 7; };
    (sessions || []).forEach(s => { if (s && inWeek(s.date)) days.add(s.date); });
    (log || []).forEach(l => { if (l && inWeek(l.date) && !NOT_STRENGTH.includes(l.p)) days.add(l.date); });
    return days.size;
  }

  const api = { weekly, pace, strengthDays, STRENGTH_GOAL: 2 };
  root.WeightLoss = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
