// Кардио для сердца: пульсовые зоны по возрасту, три тренировки на таймере, недельная норма ВОЗ. Только логика; страница — pages-cardio.js.
// Источники:
//  максимальный пульс 208 − 0,7 × возраст — Tanaka, Monahan, Seals, J Am Coll Cardiol 2001;37:153-156;
//  зоны в процентах от максимального пульса — общепринятая пятизонная схема (50–60, 60–70, 70–80, 80–90, 90–100 %);
//  японская интервальная ходьба: 3 мин быстро и 3 мин спокойно, 5 раз, 4+ дней в неделю — Nemoto и соавт., Mayo Clin Proc 2007;82:803-811;
//  интервалы 4×4 мин на 85–95 % с 3 мин активного отдыха — Helgerud и соавт., Med Sci Sports Exerc 2007;39:665-671;
//  норма: 150–300 мин умеренной аэробной нагрузки в неделю — рекомендации ВОЗ, 2020.
(function (root) {
  "use strict";
  const WEEK_GOAL = 150;

  const hrMax = age => (Number(age) > 0 ? Math.round(208 - 0.7 * Number(age)) : null);
  const ZONES = [
    { n: 1, lo: 50, hi: 60, name: "Лёгкая", talk: "Дышите свободно, можно петь", use: "разминка, заминка, отдых между интервалами" },
    { n: 2, lo: 60, hi: 70, name: "Базовая выносливость", talk: "Можно говорить фразами, но не петь", use: "основа здоровья сердца: долго и регулярно" },
    { n: 3, lo: 70, hi: 80, name: "Темповая", talk: "Говорите короткими фразами", use: "быстрая часть японской ходьбы" },
    { n: 4, lo: 80, hi: 90, name: "Пороговая", talk: "Только отдельные слова", use: "интервалы 4×4" },
    { n: 5, lo: 90, hi: 100, name: "Максимальная", talk: "Говорить невозможно", use: "короткие рывки у тренированных" },
  ];
  // Зоны с ударами в минуту для возраста; без возраста — только проценты и разговорный тест.
  function zones(age) {
    const m = hrMax(age);
    return ZONES.map(z => Object.assign({}, z, m ? { from: Math.round(m * z.lo / 100), to: Math.round(m * z.hi / 100) } : {}));
  }

  // Отрезок тренировки: kind — warm (разминка), work (нагрузка), easy (спокойно), cool (заминка); zone — номер зоны или пара зон.
  const seg = (kind, sec, title, zone, cue) => ({ kind, sec, title, zone, cue });
  const repeat = (n, parts, withoutLastRest) => {
    const out = [];
    for (let i = 0; i < n; i++) parts.forEach((p, j) => { if (!(withoutLastRest && i === n - 1 && j === parts.length - 1)) out.push(Object.assign({ round: i + 1, rounds: n }, p)); });
    return out;
  };
  const SESSIONS = [
    { id: "jwalk", title: "Японская интервальная ходьба", level: "Для всех", minutes: 30,
      summary: "5 раз по 3 минуты быстро и 3 минуты спокойно. Научно проверенный способ улучшить выносливость и давление ходьбой.",
      why: "В исследовании университета Синсю такая ходьба 4 и больше дней в неделю за 5 месяцев улучшила выносливость, силу ног и давление сильнее, чем обычная ходьба.",
      segs: repeat(5, [seg("work", 180, "Быстро", [3, 4], "Шагайте так быстро, чтобы говорить было трудно"), seg("easy", 180, "Спокойно", [1, 2], "Обычный прогулочный шаг, восстановите дыхание")]) },
    { id: "z2", title: "Ходьба в зоне 2", level: "Для всех", minutes: 40,
      summary: "5 минут разминки, 30 минут ровного темпа «можно говорить, но не петь», 5 минут заминки.",
      why: "Долгая ровная нагрузка в зоне 2 — основа выносливости и здоровья сердца. Если пульсометра нет, ориентируйтесь на разговор.",
      segs: [seg("warm", 300, "Разминка", [1], "Спокойный шаг, плечи свободны"), seg("work", 1800, "Ровный темп", [2], "Можно говорить фразами, но не петь"), seg("cool", 300, "Заминка", [1], "Замедляйтесь, дыхание успокаивается")] },
    { id: "x4", title: "Интервалы 4×4", level: "Для тренированных", minutes: 40,
      summary: "10 минут разминки, 4 раза по 4 минуты тяжело с 3 минутами лёгкой ходьбы между ними, 5 минут заминки.",
      why: "Норвежский протокол: за 8 недель выносливость растёт заметнее, чем от ровного бега той же длительности. Подходит после 4 недель регулярной ходьбы и без проблем с сердцем.",
      safety: true,
      segs: [seg("warm", 600, "Разминка", [1, 2], "Постепенно ускоряйтесь")]
        .concat(repeat(4, [seg("work", 240, "Тяжело", [4, 5], "Быстрый подъём в гору, бег или велосипед: говорить можно только словами"), seg("easy", 180, "Активный отдых", [1, 2], "Не останавливайтесь: лёгкий шаг")], true))
        .concat([seg("cool", 300, "Заминка", [1], "Спокойный шаг")]) },
  ];
  const byId = id => SESSIONS.find(s => s.id === id) || null;
  const total = s => s.segs.reduce((a, x) => a + x.sec, 0);

  // Где мы в тренировке через t секунд: номер отрезка, сколько в нём осталось, следующий, всё ли кончилось.
  function at(s, t) {
    let acc = 0;
    for (let i = 0; i < s.segs.length; i++) {
      const g = s.segs[i];
      if (t < acc + g.sec) return { i, seg: g, left: acc + g.sec - t, next: s.segs[i + 1] || null, done: false, passed: t, total: total(s) };
      acc += g.sec;
    }
    return { i: s.segs.length, seg: null, left: 0, next: null, done: true, passed: total(s), total: total(s) };
  }

  // Пульс для отрезка: «120–140 уд/мин» по возрасту или пусто, если возраст неизвестен.
  function bpmFor(segment, age) {
    const m = hrMax(age);
    if (!m || !segment) return "";
    const zs = segment.zone.map(n => ZONES[n - 1]);
    return Math.round(m * zs[0].lo / 100) + "–" + Math.round(m * zs[zs.length - 1].hi / 100) + " уд/мин";
  }

  // Минуты кардио за последние 7 дней (включая сегодня). todayNum — номер дня (UTC-сутки от 1970).
  const dayNum = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; };
  function weekMinutes(list, today) {
    const t = dayNum(today);
    return (list || []).filter(x => { const n = dayNum(x && x.date); return n !== null && n <= t && n > t - 7; }).reduce((a, x) => a + (Number(x.min) > 0 ? Number(x.min) : 0), 0);
  }

  const api = { WEEK_GOAL, ZONES, SESSIONS, hrMax, zones, byId, total, at, bpmFor, weekMinutes };
  root.Cardio = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
