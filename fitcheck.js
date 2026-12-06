// Тест формы: пять простых замеров раз в 4 недели и их оценка по опубликованным нормам.
// Только чистая логика (без страницы): нормы, оценка, сравнение с прошлым разом. Страница — pages-fit.js.
// Источники норм:
//  отжимания — CSEP-PATH Resource Manual, 2-е изд., 2019 (мужчины — полные, женщины — с колен; 15–69 лет);
//  баланс на одной ноге — Springer и др., J Geriatr Phys Ther 2007;30(1):8-15 (глаза открыты, руки скрещены, лучшая из 3 попыток, максимум 45 с);
//  вставания со стула за 30 с — Rikli и Jones, J Aging Phys Act 1999;7:162-181 (60–94 года);
//  пульс в покое — обычный диапазон для взрослых 60–100 ударов в минуту.
(function (root) {
  "use strict";
  const RETEST_DAYS = 28, BALANCE_MAX = 45, CHAIR_SEC = 30;

  // Отжимания, CSEP-PATH 2019: нижние границы категорий «отлично», «очень хорошо», «хорошо», «удовлетворительно»; ниже — «нужно подтянуть».
  const PUSH_BANDS = [[15, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 69]];
  const PUSH = {
    m: [[39, 29, 23, 18], [36, 29, 22, 17], [30, 22, 17, 12], [25, 17, 13, 10], [21, 13, 10, 7], [18, 11, 8, 5]],
    f: [[33, 25, 18, 12], [30, 21, 15, 10], [27, 20, 13, 8], [24, 15, 11, 5], [21, 11, 7, 2], [17, 12, 5, 2]],
  };
  const PUSH_LABELS = ["Отлично", "Очень хорошо", "Хорошо", "Удовлетворительно", "Нужно подтянуть"];
  // Для цвета: 3 — хорошо и выше, 2 — средне, 1 — стоит подтянуть.
  const PUSH_TONE = [3, 3, 3, 2, 1];

  // Баланс, Springer 2007: среднее лучшей из трёх попыток (с) для возраста, мужчины и женщины вместе (разницы по полу нет).
  const BALANCE_BANDS = [[18, 39, 44.7], [40, 49, 41.9], [50, 59, 41.2], [60, 69, 32.1], [70, 79, 21.5], [80, 99, 9.4]];

  // Вставания со стула за 30 с, Rikli и Jones 1999: обычный диапазон [от, до] по возрасту.
  const CHAIR_BANDS = [[60, 64], [65, 69], [70, 74], [75, 79], [80, 84], [85, 89], [90, 94]];
  const CHAIR = {
    m: [[14, 19], [12, 18], [12, 17], [11, 17], [10, 15], [8, 14], [7, 12]],
    f: [[12, 17], [11, 16], [10, 15], [10, 15], [9, 14], [8, 13], [4, 11]],
  };

  const TESTS = [
    { id: "push", title: "Отжимания", unit: "раз", higher: true },
    { id: "balance", title: "Баланс на одной ноге", unit: "с", higher: true },
    { id: "chair", title: "Вставания со стула за 30 секунд", unit: "раз", higher: true },
    { id: "plank", title: "Планка", unit: "с", higher: true },
    { id: "rhr", title: "Пульс в покое", unit: "уд/мин", higher: false },
  ];
  const LIMITS = { push: [0, 150], balance: [0, BALANCE_MAX], chair: [0, 60], plank: [0, 1200], rhr: [30, 200] };

  const bandIndex = (bands, age) => bands.findIndex(b => age >= b[0] && age <= b[1]);
  const okSex = s => s === "m" || s === "f";
  const okAge = a => Number.isFinite(a) && a > 0;

  // Каждая оценка: { label, tone: 1..3, note } или { label: null, note } — когда нормы для этого человека нет.
  function ratePush(n, me, variant) {
    const age = me && Number(me.age), sex = me && me.sex;
    if (!okSex(sex) || !okAge(age)) return { label: null, note: "Укажите пол и возраст в профиле, чтобы увидеть оценку." };
    const usual = sex === "m" ? "full" : "knees";
    if ((variant || usual) !== usual) return { label: null, note: sex === "m" ? "Норма для мужчин дана для полных отжиманий; ваш результат — для сравнения с собой." : "Норма для женщин дана для отжиманий с колен; ваш результат — для сравнения с собой." };
    const i = bandIndex(PUSH_BANDS, age);
    if (i < 0) return { label: null, note: "Нормы есть для возраста 15–69 лет; ваш результат — для сравнения с собой." };
    const cut = PUSH[sex][i], k = cut.findIndex(c => n >= c), cat = k < 0 ? 4 : k;
    return { label: PUSH_LABELS[cat], tone: PUSH_TONE[cat], note: "Для " + PUSH_BANDS[i][0] + "–" + PUSH_BANDS[i][1] + " лет «хорошо» — от " + cut[2] + ", «отлично» — от " + cut[0] + "." };
  }

  function rateBalance(sec, me) {
    const age = me && Number(me.age);
    if (sec < 5) return { label: "Меньше 5 секунд", tone: 1, warn: true, note: "Так бывает у людей с повышенным риском падений. Тренируйте равновесие у опоры и обсудите результат с врачом." };
    if (!okAge(age)) return { label: null, note: "Укажите возраст в профиле, чтобы сравнить со сверстниками." };
    const b = BALANCE_BANDS.find(x => age >= x[0] && age <= x[1]);
    if (!b) return { label: null, note: "Нормы есть для возраста от 18 лет." };
    if (sec >= BALANCE_MAX) return { label: "Отлично", tone: 3, note: "Вы простояли все 45 секунд — это максимум теста." };
    const avg = String(b[2]).replace(".", ",");
    return sec >= b[2] ? { label: "Не хуже сверстников", tone: 3, note: "Среднее для " + b[0] + "–" + b[1] + " лет — " + avg + " с." }
      : { label: "Ниже среднего для возраста", tone: 2, note: "Среднее для " + b[0] + "–" + b[1] + " лет — " + avg + " с. Добавьте упражнения на равновесие." };
  }

  function rateChair(n, me) {
    const age = me && Number(me.age), sex = me && me.sex;
    if (!okSex(sex) || !okAge(age)) return { label: null, note: "Укажите пол и возраст в профиле, чтобы увидеть оценку." };
    const i = bandIndex(CHAIR_BANDS, age);
    if (i < 0) return { label: null, note: age < 60 ? "Нормы этого теста составлены для 60 лет и старше; до 60 — сравнение с собой." : "Нормы есть до 94 лет." };
    const [lo, hi] = CHAIR[sex][i], band = CHAIR_BANDS[i][0] + "–" + CHAIR_BANDS[i][1];
    if (n < lo) return { label: "Ниже нормы", tone: 1, note: "Для " + band + " лет обычно " + lo + "–" + hi + " раз. Силовые для ног помогут сохранить самостоятельность." };
    if (n > hi) return { label: "Выше нормы", tone: 3, note: "Для " + band + " лет обычно " + lo + "–" + hi + " раз." };
    return { label: "Норма", tone: 3, note: "Для " + band + " лет обычно " + lo + "–" + hi + " раз." };
  }

  function rateRhr(bpm) {
    if (bpm < 40) return { label: "Очень низкий", tone: 2, warn: true, note: "Ниже 40 бывает у тренированных спортсменов. Если вы не спортсмен или чувствуете слабость и головокружение — покажитесь врачу." };
    if (bpm < 60) return { label: "Низкий", tone: 3, note: "Часто так у тех, кто регулярно тренирует выносливость. Обычный диапазон для взрослых — 60–100." };
    if (bpm <= 100) return { label: "В обычном диапазоне", tone: bpm <= 80 ? 3 : 2, note: "Обычный диапазон для взрослых — 60–100. С тренировками на выносливость пульс в покое обычно снижается." };
    return { label: "Выше обычного", tone: 1, warn: true, note: "Выше 100 в покое — повод перемерить через день и, если повторится, показаться врачу." };
  }

  function rate(id, value, me, opts) {
    const v = Number(value);
    if (!Number.isFinite(v)) return null;
    if (id === "push") return ratePush(v, me, opts && opts.pushVariant);
    if (id === "balance") return rateBalance(v, me);
    if (id === "chair") return rateChair(v, me);
    if (id === "rhr") return rateRhr(v);
    if (id === "plank") return { label: null, note: "Общепринятых норм для планки нет: смотрите на свой прогресс." };
    return null;
  }

  // Проверка ввода: целое число в пределах теста или null (поле пустое или неверное).
  function clean(id, raw) {
    if (raw === "" || raw === null || raw === undefined) return null;
    const v = Number(String(raw).replace(",", "."));
    const lim = LIMITS[id];
    if (!lim || !Number.isFinite(v)) return null;
    const r = Math.round(v);
    return r >= lim[0] && r <= lim[1] ? r : null;
  }

  // Изменение с прошлого раза: «better», «worse», «same» или null (сравнить не с чем).
  function trend(id, now, before) {
    if (!Number.isFinite(now) || !Number.isFinite(before)) return null;
    const t = TESTS.find(x => x.id === id);
    if (now === before) return "same";
    return (now > before) === t.higher ? "better" : "worse";
  }

  // Последний результат каждого теста до даты (не включая её): для сравнения.
  function previous(history, id, beforeDate) {
    const rows = (history || []).filter(r => r && r.date < beforeDate && Number.isFinite(r[id])).sort((a, b) => (a.date < b.date ? 1 : -1));
    return rows.length ? { value: rows[0][id], date: rows[0].date } : null;
  }

  const dayNum = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; };
  const dayStr = n => new Date(n * 86400000).toISOString().slice(0, 10);
  // Когда тест в следующий раз: через 4 недели после последнего.
  function nextDate(history) {
    const last = (history || []).map(r => r && r.date).filter(d => dayNum(d) !== null).sort().pop();
    return last ? dayStr(dayNum(last) + RETEST_DAYS) : null;
  }

  // Запись дня: только известные поля. Возвращает null, если ни одного результата нет.
  function entry(date, values, pushVariant) {
    const e = { date };
    let any = false;
    TESTS.forEach(t => { const v = clean(t.id, values[t.id]); if (v !== null) { e[t.id] = v; any = true; } });
    if (Number.isFinite(e.push)) e.pushVariant = pushVariant === "knees" ? "knees" : "full";
    return any ? e : null;
  }

  // Одна запись на день: новая дополняет и заменяет поля того же дня.
  function upsert(history, e) {
    const list = (history || []).filter(r => r && r.date !== e.date), old = (history || []).find(r => r && r.date === e.date);
    return list.concat([Object.assign({}, old, e)]).sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  const api = { TESTS, LIMITS, RETEST_DAYS, BALANCE_MAX, CHAIR_SEC, PUSH, PUSH_BANDS, BALANCE_BANDS, CHAIR, CHAIR_BANDS, rate, clean, trend, previous, nextDate, entry, upsert };
  root.FitCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
