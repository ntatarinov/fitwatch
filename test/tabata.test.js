// Таймер «Табата»: расписание, где мы через t секунд, границы настроек, хранение.
const test = require("node:test"), assert = require("node:assert/strict");
const T = require("../tabata.js");

test("по умолчанию классика 20/10 × 8 с подготовкой 10 секунд: ровно 4:00", () => {
  assert.deepEqual(T.DEFAULT, { work: 20, rest: 10, rounds: 8, prep: 10 });
  const p = T.plan(T.DEFAULT);
  assert.equal(p.total, 240); assert.equal(T.fmt(p.total), "4:00");
  assert.equal(p.workTotal, 160); assert.equal(p.restTotal, 70, "после последней работы отдыха нет");
  assert.equal(p.segs.length, 1 + 8 + 7);
  assert.deepEqual(p.segs.slice(0, 3).map(s => s.type + s.dur), ["prep10", "work20", "rest10"]);
  assert.equal(p.segs[p.segs.length - 1].type, "work");
});

test("общее время считается из настроек", () => {
  assert.equal(T.plan({ work: 30, rest: 15, rounds: 6, prep: 0 }).total, 6 * 30 + 5 * 15);
  assert.equal(T.plan({ work: 40, rest: 20, rounds: 5, prep: 5 }).total, 5 + 5 * 40 + 4 * 20);
  assert.equal(T.plan({ work: 60, rest: 0, rounds: 3, prep: 0 }).total, 180, "без отдыха отрезков отдыха нет");
  assert.ok(T.plan({ work: 60, rest: 0, rounds: 3, prep: 0 }).segs.every(s => s.type === "work"));
  assert.equal(T.plan({ work: 5, rest: 0, rounds: 1, prep: 0 }).total, 5);
  assert.equal(T.plan({ work: 600, rest: 600, rounds: 99, prep: 60 }).total, 60 + 99 * 600 + 98 * 600, "самые большие настройки считаются без переполнения");
});

test("где мы через t секунд: подготовка, работа, отдых, конец", () => {
  const p = T.plan(T.DEFAULT), at = t => T.at(p, t);
  assert.deepEqual([at(0).type, at(0).round, at(0).left], ["prep", 0, 10]);
  assert.deepEqual([at(9.9).type], ["prep"]); assert.equal(Math.round(at(9.9).left * 10), 1);
  assert.deepEqual([at(10).type, at(10).round, at(10).left, at(10).dur], ["work", 1, 20, 20]);
  assert.deepEqual([at(29.99).type, at(30).type, at(30).round, at(30).left], ["work", "rest", 1, 10]);
  assert.deepEqual([at(40).type, at(40).round], ["work", 2]);
  assert.deepEqual([at(10 + 7 * 30).type, at(10 + 7 * 30).round], ["work", 8], "последняя работа");
  assert.equal(at(10 + 7 * 30 + 19.9).done, false);
  assert.deepEqual([at(240).done, at(240).type, at(240).left, at(240).remaining], [true, "done", 0, 0]);
  assert.equal(at(99999).done, true); assert.equal(at(-5).type, "prep"); assert.equal(at("abc").type, "prep");
  assert.equal(at(100).elapsed + at(100).remaining, 240);
});

test("подготовка 0 и отдых 0: отрезки нулевой длины пропускаются", () => {
  const p = T.plan({ work: 20, rest: 0, rounds: 2, prep: 0 });
  assert.deepEqual(p.segs.map(s => s.type), ["work", "work"]);
  assert.equal(T.at(p, 0).type, "work"); assert.equal(T.at(p, 20).round, 2); assert.equal(T.at(p, 40).done, true);
});

test("настройки: пустое и битое заменяется умолчанием, лишнее обрезается по границам", () => {
  assert.deepEqual(T.clean(null), T.DEFAULT); assert.deepEqual(T.clean("x"), T.DEFAULT); assert.deepEqual(T.clean([]), T.DEFAULT);
  assert.deepEqual(T.clean({ work: "", rest: "abc", rounds: null, prep: undefined }), { work: 20, rest: 10, rounds: 8, prep: 10 });
  assert.deepEqual(T.clean({ work: 1, rest: -5, rounds: 0, prep: 999 }), { work: 5, rest: 0, rounds: 1, prep: 60 });
  assert.deepEqual(T.clean({ work: 9999, rest: 9999, rounds: 500, prep: 5 }), { work: 600, rest: 600, rounds: 99, prep: 5 });
  assert.deepEqual(T.clean({ work: "25", rest: "7.6", rounds: "3", prep: "0" }), { work: 25, rest: 8, rounds: 3, prep: 0 }, "числа строкой, дробные округляются");
});

test("кнопки + и −: шаг 5 секунд, раунды по одному, границы держатся", () => {
  assert.equal(T.bump(T.DEFAULT, "work", 1).work, 25); assert.equal(T.bump(T.DEFAULT, "work", -1).work, 15);
  assert.equal(T.bump(T.DEFAULT, "rounds", 1).rounds, 9); assert.equal(T.bump(T.DEFAULT, "rounds", -1).rounds, 7);
  assert.equal(T.bump({ ...T.DEFAULT, work: 5 }, "work", -1).work, 5); assert.equal(T.bump({ ...T.DEFAULT, rounds: 1 }, "rounds", -1).rounds, 1);
  assert.equal(T.bump({ ...T.DEFAULT, rest: 0 }, "rest", -1).rest, 0); assert.equal(T.bump({ ...T.DEFAULT, prep: 60 }, "prep", 1).prep, 60);
  assert.equal(T.DEFAULT.work, 20, "исходный объект не меняется");
});

test("подписи времени: минуты и секунды; обратный отсчёт округляется вверх", () => {
  assert.equal(T.fmt(0), "0:00"); assert.equal(T.fmt(59.6), "1:00"); assert.equal(T.fmt(230), "3:50"); assert.equal(T.fmt(3600), "60:00");
  assert.equal(T.fmtLeft(20), "20"); assert.equal(T.fmtLeft(19.2), "20"); assert.equal(T.fmtLeft(0.4), "1"); assert.equal(T.fmtLeft(0), "0"); assert.equal(T.fmtLeft(60), "1:00"); assert.equal(T.fmtLeft(65.5), "1:06");
});

test("хранение настроек: сохраняется очищенным, битая запись не ломает", () => {
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  assert.deepEqual(T.load(st), T.DEFAULT);
  assert.equal(T.save(st, { work: 45, rest: 15, rounds: 6, prep: 5 }), true);
  assert.deepEqual(T.load(st), { work: 45, rest: 15, rounds: 6, prep: 5 });
  m.set(T.KEY, "{битый json"); assert.deepEqual(T.load(st), T.DEFAULT);
  m.set(T.KEY, JSON.stringify({ work: 99999 })); assert.equal(T.load(st).work, 600);
  assert.deepEqual(T.load({ getItem() { throw new Error("нет памяти"); } }), T.DEFAULT);
  assert.equal(T.save({ setItem() { throw new Error("нет памяти"); } }, T.DEFAULT), false);
});

test("голос: что сказать в начале каждого отрезка", () => {
  const p = T.plan(T.DEFAULT), say = t => T.phrase(T.at(p, t));
  assert.equal(say(0), "Приготовься. Начинаем через 10 секунд.");
  assert.equal(say(10), "Работаем! Первый раунд.");
  assert.equal(say(30), "Отдых. Осталось 7 раундов.");
  assert.equal(say(40), "Работаем! Раунд 2.");
  assert.equal(say(190), "Работаем! Раунд 7.");
  assert.equal(say(210), "Отдых. Остался последний раунд.");
  assert.equal(say(220), "Последний раунд! Работаем!");
  assert.equal(say(240), "Готово! Отличная работа.");
  assert.equal(T.phrase(T.at(T.plan({ work: 20, rest: 10, rounds: 1, prep: 5 }), 5)), "Работаем! Первый раунд.", "один раунд — не «последний»");
  assert.equal(T.phrase(T.at(T.plan({ work: 20, rest: 10, rounds: 3, prep: 1 }), 0)), "Приготовься. Начинаем через 1 секунду.");
  assert.equal(T.phrase(T.at(T.plan({ work: 20, rest: 10, rounds: 3, prep: 2 }), 0)), "Приготовься. Начинаем через 2 секунды.");
  assert.equal(T.phrase(T.at(T.plan({ work: 20, rest: 10, rounds: 5, prep: 0 }), 20)), "Отдых. Осталось 4 раунда.");
  assert.equal(T.phrase(null), "");
  assert.deepEqual(T.COUNT, { 3: "Три", 2: "Два", 1: "Один" });
});

test("голос: выбирается русский женский, лучше улучшенный; выбранный человеком важнее", () => {
  const v = (name, lang, uri) => ({ name, lang, voiceURI: uri });
  const list = [v("Yuri", "ru-RU", "yuri"), v("Milena", "ru-RU", "milena"), v("Milena (Enhanced)", "ru-RU", "milena-e"), v("Samantha", "en-US", "sam")];
  assert.equal(T.pickVoice(list).voiceURI, "milena-e");
  assert.equal(T.pickVoice(list, "yuri").voiceURI, "yuri", "выбор человека");
  assert.equal(T.pickVoice(list, "sam").voiceURI, "milena-e", "не русский голос выбрать нельзя");
  assert.equal(T.pickVoice([v("Google русский", "ru-RU", "g"), v("Microsoft Pavel", "ru-RU", "p")]).voiceURI, "g");
  assert.equal(T.pickVoice([v("Microsoft Pavel", "ru-RU", "p"), v("Microsoft Svetlana Online (Natural)", "ru-RU", "s")]).voiceURI, "s");
  assert.equal(T.pickVoice([v("Голос 1", "ru_RU", "a"), v("Голос 2", "ru-RU", "b")]).voiceURI, "a", "без подсказок в названии — первый русский");
  assert.equal(T.pickVoice([v("Samantha", "en-US", "sam")]), null);
  assert.equal(T.pickVoice([]), null); assert.equal(T.pickVoice(null), null);
});

test("настройки звука: по умолчанию голос и музыка включены, выбор хранится", () => {
  assert.deepEqual(T.cleanAudio(null), { voice: true, music: true, voiceURI: "", voiceSet: "female" });
  assert.equal(T.cleanAudio({ voiceSet: "male" }).voiceSet, "male"); assert.equal(T.cleanAudio({ voiceSet: "../x" }).voiceSet, "female", "чужая строка не становится путём");
  assert.deepEqual(T.cleanAudio({ voice: false, music: 0, voiceURI: 5 }), { voice: false, music: true, voiceURI: "", voiceSet: "female" }, "выключает только явное false");
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, x) => m.set(k, String(x)) };
  assert.deepEqual(T.loadAudio(st), T.AUDIO_DEFAULT);
  T.saveAudio(st, { voice: false, music: true, voiceURI: "milena", voiceSet: "male" });
  assert.deepEqual(T.loadAudio(st), { voice: false, music: true, voiceURI: "milena", voiceSet: "male" });
  m.set(T.AUDIO_KEY, "{битый"); assert.deepEqual(T.loadAudio(st), T.AUDIO_DEFAULT);
});

test("программы: 8 раундов, упражнения из каталога без инвентаря, «без прыжков» без интенсивных", () => {
  require("./setup.js");
  const C = window.Catalog;
  assert.deepEqual(T.PROGRAMS.map(p => p.id), ["full", "legs", "core", "quiet", "upper"]);
  T.PROGRAMS.forEach(p => {
    assert.equal(p.rounds.length, 8, p.id);
    assert.ok(p.title && p.description, p.id);
    p.rounds.forEach(id => {
      const e = C.byId(id);
      assert.ok(e, p.id + ": нет в каталоге " + id);
      assert.equal(e.equipment, "none", p.id + ": " + id);
      if (p.noJumps) assert.ok(!e.intense, p.id + ": интенсивное упражнение в программе без прыжков: " + id);
      assert.ok(T.EX[id] && T.EX[id].name && T.EX[id].cue, "текст упражнения " + id);
      ["work_", "next_", "cue_"].forEach(k => assert.ok(T.PHRASES[k + id], "нет фразы " + k + id));
    });
    assert.ok(T.PHRASES["prep_" + p.rounds[0]], "нет фразы подготовки для " + p.id);
    assert.deepEqual([p.rounds[0], p.rounds[1]], [p.rounds[2], p.rounds[3]], p.id + ": пары A-B-A-B");
  });
  assert.equal(T.PROGRAMS.find(p => p.id === "full").noJumps, false);
});

test("упражнение раунда: список по кругу, первое появление; выбор программы хранится", () => {
  const p = T.programById("full");
  assert.equal(T.exAt(p, 1), "squat"); assert.equal(T.exAt(p, 8), "plank"); assert.equal(T.exAt(p, 9), "squat", "больше 8 раундов — по кругу"); assert.equal(T.exAt(p, 12), "jumping_jacks");
  assert.equal(T.exAt(null, 3), null); assert.equal(T.exAt(p, 0), null);
  assert.equal(T.firstTime(p, 1), true); assert.equal(T.firstTime(p, 3), false); assert.equal(T.firstTime(p, 5), true);
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, x) => m.set(k, String(x)) };
  assert.equal(T.loadProgram(st), "full", "по умолчанию «Всё тело»");
  T.saveProgram(st, "core"); assert.equal(T.loadProgram(st), "core");
  T.saveProgram(st, ""); assert.equal(T.loadProgram(st), "", "«Просто таймер»");
  T.saveProgram(st, "нет такой"); assert.equal(T.loadProgram(st), "");
  m.set(T.PROGRAM_KEY, "мусор"); assert.equal(T.loadProgram(st), "full");
  assert.equal(T.loadProgram({ getItem() { throw new Error("нет памяти"); } }), "full");
});

test("экран: подготовка — первое упражнение, работа — текущее и следующее, отдых — следующее, конец — что сделано", () => {
  const p = T.programById("full"), pl = T.plan(T.DEFAULT), v = t => T.view(T.at(pl, t), p);
  assert.deepEqual(v(0), { type: "prep", label: "Первое упражнение", ex: "squat" });
  assert.deepEqual(v(10), { type: "work", ex: "squat", next: "jumping_jacks", first: true });
  assert.deepEqual(v(30), { type: "rest", label: "Дальше", ex: "jumping_jacks" });
  assert.deepEqual(v(220), { type: "work", ex: "plank", next: null, first: false });
  assert.deepEqual(v(240).summary.map(s => s.name + "×" + s.count), ["Приседания×2", "Прыжки звёздочкой×2", "Отжимания×2", "Планка×2"]);
  assert.deepEqual(T.view(T.at(pl, 240), null), { type: "done", summary: [] }, "просто таймер");
});

test("голос: начало отрезков по программе, половина, последний раунд, конец", () => {
  const p = T.programById("full"), pl = T.plan(T.DEFAULT), c = t => T.cues(T.at(pl, t), p);
  assert.deepEqual(c(0), ["prep_squat"]);
  assert.deepEqual(c(10), ["work_squat"]);
  assert.deepEqual(c(30), ["rest", "next_jumping_jacks"]);
  assert.deepEqual(c(120), ["halfway", "next_pushup"], "после 4-го раунда из 8 — «Половина позади!»");
  assert.deepEqual(c(220), ["last_round", "work_plank"]);
  assert.deepEqual(c(240), ["done", "cooldown"]);
  assert.deepEqual(T.cues(T.at(pl, 0), null), ["prep"], "просто таймер");
  assert.deepEqual(T.cues(T.at(pl, 10), null), ["go"]);
  assert.deepEqual(T.cues(T.at(pl, 30), null), ["rest"]);
  const short = T.plan({ work: 20, rest: 5, rounds: 8, prep: 5 });
  assert.deepEqual(T.cues(T.at(short, 25), p), ["next_jumping_jacks"], "короткий отдых: только что дальше");
  Object.values(T.PHRASES).forEach(t => assert.ok(t.length <= 80, "длинная фраза: " + t));
});

test("голос внутри работы: подсказка в первый раз, «ещё десять секунд», подбадривание по кругу, «последние секунды»", () => {
  const p = T.programById("full"), pl = T.plan(T.DEFAULT), w = (t, m) => T.workCues(T.at(pl, t), p, m);
  assert.deepEqual(w(10, 0), [{ at: 2, key: "cue_squat" }, { at: 10, key: "ten_left", motivate: false }]);
  assert.deepEqual(w(70, 0), [{ at: 10, key: "motivate_1", motivate: true }], "повтор упражнения: без подсказки, с подбадриванием");
  assert.deepEqual(w(70, 5), [{ at: 10, key: "motivate_2", motivate: true }]);
  assert.deepEqual(w(220, 0), [{ at: 10, key: "push_last", motivate: false }]);
  assert.deepEqual(T.workCues(T.at(T.plan({ work: 10, rest: 10, rounds: 8, prep: 10 }), 10), p, 0), [], "короткая работа: без лишних слов");
  assert.deepEqual(w(30, 0), [], "не работа — пусто");
});

test("ограничения из анкеты: как в планировщике, программа по умолчанию — без противопоказаний", () => {
  require("./setup.js");
  const by = window.Catalog.byId, P = id => T.programById(id);
  assert.deepEqual(T.conflicts(P("full"), [], by), []);
  assert.deepEqual(T.conflicts(P("full"), ["knees"], by), [{ id: "squat", reasons: ["knees"] }, { id: "jumping_jacks", reasons: ["knees"] }]);
  assert.deepEqual(T.conflicts(P("full"), ["heart"], by), [{ id: "jumping_jacks", reasons: ["heart"] }], "при «сердце» — без интенсивных");
  assert.deepEqual(T.conflicts(P("upper"), ["wrists"], by).map(c => c.id), ["pushup", "triceps_dips"]);
  assert.deepEqual(T.conflicts(P("core"), ["knees", "shoulders", "wrists", "heart", "back"], by), [], "«Пресс и кор» подходит при любых ограничениях анкеты");
  assert.equal(T.safeDefault([], by), "full"); assert.equal(T.safeDefault(["knees"], by), "core"); assert.equal(T.safeDefault(["shoulders"], by), "legs");
  assert.deepEqual(T.conflicts(null, ["knees"], by), []); assert.deepEqual(T.conflicts(P("full"), ["knees"], null), []);
  assert.equal(T.EX.crunch.easier, "Руки вдоль тела, тянись ладонями к стопам."); assert.ok(!/без разворота/.test(T.EX.shadow_boxing.easier));
});
