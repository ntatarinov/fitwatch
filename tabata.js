// Таймер «Табата»: работа и отдых по кругу. Человек задаёт секунды работы и отдыха, число раундов и подготовку, секундомер считает общее время.
// Здесь только расчёт (без страницы), поэтому его можно проверять тестом. Страница — в pages-go.js.
(function (root) {
  "use strict";
  const KEY = "fitwatch.tabata";
  const LIMITS = { work: [5, 600], rest: [0, 600], rounds: [1, 99], prep: [0, 60] };
  const DEFAULT = { work: 20, rest: 10, rounds: 8, prep: 10 }; // классика 20/10 × 8 с десятью секундами на подготовку: ровно 4:00
  const STEP = { work: 5, rest: 5, rounds: 1, prep: 5 };

  const clamp = (k, v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], n)) : DEFAULT[k]; };
  // Любое значение (из памяти или с поля) приводится к допустимому: пустое и битое заменяется умолчанием.
  const clean = s => { const o = s && typeof s === "object" && !Array.isArray(s) ? s : {}; return Object.fromEntries(Object.keys(DEFAULT).map(k => [k, o[k] == null || o[k] === "" ? DEFAULT[k] : clamp(k, o[k])])); };
  const bump = (s, k, dir) => Object.assign({}, s, { [k]: clamp(k, s[k] + dir * STEP[k]) });

  // Расписание: подготовка, потом работа и отдых по кругу; после последней работы отдыха нет. Отрезки нулевой длины пропускаются.
  function plan(settings) {
    const s = clean(settings), segs = [];
    if (s.prep > 0) segs.push({ type: "prep", round: 0, dur: s.prep });
    for (let r = 1; r <= s.rounds; r++) {
      segs.push({ type: "work", round: r, dur: s.work });
      if (r < s.rounds && s.rest > 0) segs.push({ type: "rest", round: r, dur: s.rest });
    }
    const total = segs.reduce((a, x) => a + x.dur, 0);
    return { settings: s, segs, total, rounds: s.rounds, workTotal: s.work * s.rounds, restTotal: s.rest > 0 ? s.rest * (s.rounds - 1) : 0 };
  }

  // Где мы через t секунд после старта (паузы в t не входят).
  function at(p, t) {
    const x = Math.max(0, Number(t) || 0);
    if (x >= p.total) return { done: true, type: "done", idx: p.segs.length, left: 0, dur: 0, round: p.rounds, rounds: p.rounds, elapsed: p.total, remaining: 0, total: p.total };
    let acc = 0;
    for (let i = 0; i < p.segs.length; i++) {
      const sg = p.segs[i];
      if (x < acc + sg.dur) return { done: false, type: sg.type, idx: i, left: acc + sg.dur - x, dur: sg.dur, round: sg.round, rounds: p.rounds, elapsed: x, remaining: p.total - x, total: p.total };
      acc += sg.dur;
    }
    return { done: true, type: "done", idx: p.segs.length, left: 0, dur: 0, round: p.rounds, rounds: p.rounds, elapsed: p.total, remaining: 0, total: p.total };
  }

  const fmt = sec => { const t = Math.max(0, Math.round(sec)), m = Math.floor(t / 60); return m + ":" + String(t % 60).padStart(2, "0"); };
  // Обратный отсчёт отрезка: до минуты просто секунды, дальше минуты и секунды. Округляем вверх: «1» держится до самого конца.
  const fmtLeft = left => { const t = Math.ceil(Math.max(0, left) - 1e-9); return t >= 60 ? fmt(t) : String(t); };

  function load(storage) { try { return clean(JSON.parse(storage.getItem(KEY))); } catch (e) { return clean(null); } }
  function save(storage, s) { try { storage.setItem(KEY, JSON.stringify(clean(s))); return true; } catch (e) { return false; } }

  // ---- голос и музыка ----
  const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);
  // Что сказать в начале отрезка (a — результат at()). Коротко, чтобы не мешать: смена части и сколько осталось.
  function phrase(a) {
    if (!a) return "";
    if (a.done) return "Готово! Отличная работа.";
    if (a.type === "prep") return "Приготовься. Начинаем через " + a.dur + " " + plural(a.dur, "секунду", "секунды", "секунд") + ".";
    if (a.type === "work") return a.rounds > 1 && a.round === a.rounds ? "Последний раунд! Работаем!" : a.round === 1 ? "Работаем! Первый раунд." : "Работаем! Раунд " + a.round + ".";
    if (a.type === "rest") { const left = a.rounds - a.round; return "Отдых. " + (left === 1 ? "Остался последний раунд." : "Осталось " + left + " " + plural(left, "раунд", "раунда", "раундов") + "."); }
    return "";
  }
  const COUNT = { 3: "Три", 2: "Два", 1: "Один" };
  // Лучший русский женский голос телефона: женские имена и «улучшенные/нейронные» версии выше, мужские ниже. wanted — выбранный человеком.
  function pickVoice(list, wanted) {
    const ru = (list || []).filter(v => v && /^ru/i.test(v.lang || ""));
    if (wanted) { const w = ru.find(v => v.voiceURI === wanted); if (w) return w; }
    const score = v => {
      const n = (v.name || "") + " " + (v.voiceURI || "");
      let s = 0;
      if (/milena|милена|katya|катя|katerina|ekaterina|екатерина|alena|alyona|алёна|алена|irina|ирина|elena|елена|anna|анна|svetlana|светлана|tatyana|татьяна|maria|мария|xenia|ksenia|ксения|daria|dariya|дарья|google|female|женск/i.test(n)) s += 10;
      if (/yuri|юрий|pavel|павел|dmitr|дмитр|maxim|максим|\bmale\b|мужск/i.test(n)) s -= 20;
      if (/natural|neural|premium|enhanced|улучш|online/i.test(n)) s += 5;
      return s;
    };
    return ru.map((v, i) => ({ v, i, s: score(v) })).sort((x, y) => y.s - x.s || x.i - y.i).map(x => x.v)[0] || null;
  }
  const AUDIO_KEY = "fitwatch.tabata.audio";
  const AUDIO_DEFAULT = { voice: true, music: true, voiceURI: "", voiceSet: "female" };
  // voiceSet — записанный набор голоса (id из voice/manifest.json) или "phone" — синтез речи телефона.
  const cleanAudio = a => { const o = a && typeof a === "object" && !Array.isArray(a) ? a : {}; return { voice: o.voice !== false, music: o.music !== false, voiceURI: typeof o.voiceURI === "string" ? o.voiceURI.slice(0, 200) : "", voiceSet: typeof o.voiceSet === "string" && /^[a-z0-9_-]{1,24}$/.test(o.voiceSet) ? o.voiceSet : "female" }; };
  function loadAudio(storage) { try { return cleanAudio(JSON.parse(storage.getItem(AUDIO_KEY))); } catch (e) { return cleanAudio(null); } }
  function saveAudio(storage, a) { try { storage.setItem(AUDIO_KEY, JSON.stringify(cleanAudio(a))); return true; } catch (e) { return false; } }


  // ---- программы: что делать в каждом раунде ----
  // Порядок A-B-A-B-C-D-C-D: одна смена «стоя → на коврике» за тренировку, и она приходится на отдых посередине.
  // Тексты совпадают с озвученными фразами (PHRASES), имена короткие, чтобы их было удобно произносить.
  const EX = {"squat": {"name": "Приседания", "setup": "Ноги на ширине плеч.", "cue": "Таз назад, колени по линии носков, пятки на полу.", "easier": "Неглубоко или присед на стул и обратно."}, "jumping_jacks": {"name": "Прыжки звёздочкой", "setup": "Можно шагом.", "cue": "Приземляйся мягко, колени чуть согнуты.", "easier": "Шагом: шаг в сторону и руки вверх, без прыжка."}, "pushup": {"name": "Отжимания", "setup": "Упор лёжа, можно с колен.", "cue": "Тело прямое, локти назад, а не в стороны.", "easier": "С колен или от стены."}, "plank": {"name": "Планка", "setup": "Упор на локти.", "cue": "Локти под плечами, таз не провисает, дыши.", "easier": "С колен, спина прямая."}, "lunge": {"name": "Выпады", "setup": "Ноги по очереди.", "cue": "Корпус прямо, переднее колено над стопой.", "easier": "Шаг назад вместо шага вперёд, держись за опору."}, "glute_bridge": {"name": "Ягодичный мост", "setup": "Ложись на спину.", "cue": "Таз вверх, сожми ягодицы, поясницу не прогибай.", "easier": "Таз невысоко, руки упираются в пол."}, "superman": {"name": "Супермен", "setup": "Ложись на живот.", "cue": "Руки и ноги невысоко, шею не запрокидывай.", "easier": "По очереди: правая рука с левой ногой, потом наоборот."}, "crunch": {"name": "Скручивания", "setup": "Ложись на спину.", "cue": "Лопатки от пола на выдохе, шею руками не тяни.", "easier": "Руки вдоль тела, тянись ладонями к стопам."}, "dead_bug": {"name": "Мёртвый жук", "setup": "Руки вверх, колени над тазом.", "cue": "Поясница прижата к полу, двигайся медленно.", "easier": "Только ноги по очереди, руки держи вверху."}, "bicycle": {"name": "Велосипед", "setup": "Ложись на спину, ноги над полом.", "cue": "Локоть к колену, медленно, поясница на полу.", "easier": "Ноги выше над полом и в медленном темпе."}, "high_knee_march": {"name": "Марш на месте", "setup": "", "cue": "Колени до пояса, руки работают в такт.", "easier": "Обычный марш, колени ниже."}, "step_jack": {"name": "Звёздочка без прыжков", "setup": "", "cue": "Шаг в сторону и руки вверх, без прыжка.", "easier": "Руки только до уровня плеч."}, "shadow_boxing": {"name": "Бой с тенью", "setup": "Кулаки у лица.", "cue": "Бей прямо и сразу возвращай кулак к лицу.", "easier": "Медленнее, удары вполсилы."}, "triceps_dips": {"name": "Обратные отжимания", "setup": "Сядь на край стула.", "cue": "Плечи вниз, локти назад, опускайся неглубоко.", "easier": "Ноги ближе к стулу, опускайся совсем немного."}};
  const PROGRAMS = [{"id": "full", "title": "Всё тело", "level": "Новичок", "noJumps": false, "needs": "", "description": "Приседания, прыжки звёздочкой, отжимания и планка. Прыжки можно шагом, отжимания с колен.", "rounds": ["squat", "jumping_jacks", "squat", "jumping_jacks", "pushup", "plank", "pushup", "plank"]}, {"id": "legs", "title": "Ноги и ягодицы", "level": "Новичок", "noJumps": true, "needs": "", "description": "Приседания и выпады стоя, потом ягодичный мост и супермен на коврике. Без прыжков.", "rounds": ["squat", "lunge", "squat", "lunge", "glute_bridge", "superman", "glute_bridge", "superman"]}, {"id": "core", "title": "Пресс и кор", "level": "Новичок", "noJumps": true, "needs": "", "description": "Всё на коврике: скручивания, мёртвый жук, велосипед и планка. Без прыжков. Темп свой: держи технику, а не скорость.", "rounds": ["crunch", "dead_bug", "crunch", "dead_bug", "bicycle", "plank", "bicycle", "plank"]}, {"id": "quiet", "title": "Тихое кардио", "level": "Новичок", "noJumps": true, "needs": "", "description": "Кардио без прыжков для квартиры: всё стоя, соседи не услышат. Коврик не нужен.", "rounds": ["high_knee_march", "step_jack", "high_knee_march", "step_jack", "shadow_boxing", "squat", "shadow_boxing", "squat"]}, {"id": "upper", "title": "Верх тела", "level": "Новичок–средний", "noJumps": true, "needs": "Нужен стул", "description": "Отжимания, супермен, обратные отжимания от стула и бой с тенью. Нужен устойчивый стул.", "rounds": ["pushup", "superman", "pushup", "superman", "triceps_dips", "shadow_boxing", "triceps_dips", "shadow_boxing"]}];
  const PROGRAM_KEY = "fitwatch.tabata.program";
  const programById = id => PROGRAMS.find(p => p.id === id) || null;
  // Выбор программы: по умолчанию «Всё тело», пустая строка — «Просто таймер», неизвестное значение — «Всё тело».
  function loadProgram(storage) { try { const v = storage.getItem(PROGRAM_KEY); return v === "" ? "" : programById(v) ? v : "full"; } catch (e) { return "full"; } }
  function saveProgram(storage, id) { try { storage.setItem(PROGRAM_KEY, programById(id) ? id : ""); return true; } catch (e) { return false; } }
  // Упражнение раунда: список идёт по кругу, если раундов больше, и обрывается раньше, если меньше.
  const exAt = (prog, round) => (prog && round >= 1 ? prog.rounds[(round - 1) % prog.rounds.length] : null);
  const firstTime = (prog, round) => { const id = exAt(prog, round); for (let r = 1; r < round; r++) if (exAt(prog, r) === id) return false; return true; };
  // Что показать на экране для момента a (результат at()).
  function view(a, prog) {
    if (!a) return null;
    if (a.done) {
      if (!prog) return { type: "done", summary: [] };
      const counts = {};
      for (let r = 1; r <= a.rounds; r++) { const id = exAt(prog, r); counts[id] = (counts[id] || 0) + 1; }
      return { type: "done", summary: Object.keys(counts).map(id => ({ id, name: (EX[id] || {}).name || id, count: counts[id] })) };
    }
    if (a.type === "prep") return { type: "prep", label: "Первое упражнение", ex: exAt(prog, 1) };
    if (a.type === "work") return { type: "work", ex: exAt(prog, a.round), next: a.round < a.rounds ? exAt(prog, a.round + 1) : null, first: prog ? firstTime(prog, a.round) : false };
    return { type: "rest", label: "Дальше", ex: exAt(prog, a.round + 1) };
  }
  const PHRASES = {"prep": "Приготовься!", "go": "Работаем!", "rest": "Отдых.", "halfway": "Половина позади!", "last_round": "Последний раунд!", "count_3": "Три!", "count_2": "Два!", "count_1": "Один!", "pause": "Пауза.", "resume": "Продолжаем!", "done": "Готово! Отличная работа!", "cooldown": "Не садись сразу: пройдись минуту и выровняй дыхание.", "ten_left": "Ещё десять секунд!", "push_last": "Последние секунды! Ты сможешь!", "motivate_1": "Отлично, так держать!", "motivate_2": "Дыши, не задерживай дыхание!", "motivate_3": "Ты справляешься!", "motivate_4": "Молодец, ещё немного!", "voice_test": "Привет! Я буду подсказывать на тренировке: когда работать и когда отдыхать.", "prep_squat": "Приготовься! Начинаем с приседаний. Ноги на ширине плеч.", "prep_crunch": "Приготовься! Начинаем со скручиваний. Ложись на спину.", "prep_high_knee_march": "Приготовься! Начинаем с марша на месте.", "prep_pushup": "Приготовься! Начинаем с отжиманий. Упор лёжа, можно с колен.", "work_squat": "Приседания!", "next_squat": "Дальше — приседания. Ноги на ширине плеч.", "cue_squat": "Таз назад, колени по линии носков, пятки на полу.", "work_jumping_jacks": "Прыжки звёздочкой!", "next_jumping_jacks": "Дальше — прыжки звёздочкой. Можно шагом.", "cue_jumping_jacks": "Приземляйся мягко, колени чуть согнуты.", "work_pushup": "Отжимания!", "next_pushup": "Дальше — отжимания. Упор лёжа, можно с колен.", "cue_pushup": "Тело прямое, локти назад, а не в стороны.", "work_plank": "Планка!", "next_plank": "Дальше — планка. Упор на локти.", "cue_plank": "Локти под плечами, таз не провисает, дыши.", "work_lunge": "Выпады!", "next_lunge": "Дальше — выпады. Ноги по очереди.", "cue_lunge": "Корпус прямо, переднее колено над стопой.", "work_glute_bridge": "Ягодичный мост!", "next_glute_bridge": "Дальше — ягодичный мост. Ложись на спину.", "cue_glute_bridge": "Таз вверх, сожми ягодицы, поясницу не прогибай.", "work_superman": "Супермен!", "next_superman": "Дальше — супермен. Ложись на живот.", "cue_superman": "Руки и ноги невысоко, шею не запрокидывай.", "work_crunch": "Скручивания!", "next_crunch": "Дальше — скручивания. Ложись на спину.", "cue_crunch": "Лопатки от пола на выдохе, шею руками не тяни.", "work_dead_bug": "Мёртвый жук!", "next_dead_bug": "Дальше — мёртвый жук. Руки вверх, колени над тазом.", "cue_dead_bug": "Поясница прижата к полу, двигайся медленно.", "work_bicycle": "Велосипед!", "next_bicycle": "Дальше — велосипед. Ложись на спину, ноги над полом.", "cue_bicycle": "Локоть к колену, медленно, поясница на полу.", "work_high_knee_march": "Марш на месте!", "next_high_knee_march": "Дальше — марш на месте.", "cue_high_knee_march": "Колени до пояса, руки работают в такт.", "work_step_jack": "Звёздочка без прыжков!", "next_step_jack": "Дальше — звёздочка без прыжков.", "cue_step_jack": "Шаг в сторону и руки вверх, без прыжка.", "work_shadow_boxing": "Бой с тенью!", "next_shadow_boxing": "Дальше — бой с тенью. Кулаки у лица.", "cue_shadow_boxing": "Бей прямо и сразу возвращай кулак к лицу.", "work_triceps_dips": "Обратные отжимания!", "next_triceps_dips": "Дальше — обратные отжимания. Сядь на край стула.", "cue_triceps_dips": "Плечи вниз, локти назад, опускайся неглубоко."};
  // Голос в начале отрезка: список фраз по порядку. В коротких отрезках (меньше 8 с) — только самое нужное.
  function cues(a, prog) {
    if (!a) return [];
    if (a.done) return ["done", "cooldown"];
    if (a.type === "prep") { const id = exAt(prog, 1); return [id && PHRASES["prep_" + id] ? "prep_" + id : "prep"]; }
    if (a.type === "work") { const id = exAt(prog, a.round), k = id && PHRASES["work_" + id] ? "work_" + id : "go"; return a.rounds > 1 && a.round === a.rounds ? ["last_round", k] : [k]; }
    const nextId = exAt(prog, a.round + 1), next = nextId && PHRASES["next_" + nextId] ? ["next_" + nextId] : [];
    if (a.dur < 8) return next;
    return [a.rounds >= 4 && a.round === Math.floor(a.rounds / 2) ? "halfway" : "rest"].concat(next);
  }
  // Голос внутри работы: подсказка по технике в первый раз (через 2 с, если работа от 15 с) и подбадривание за 10 с до конца (если работа от 20 с).
  // motivate — номер следующего подбадривания по кругу (motivate_1…4); возвращаются отметки от начала отрезка.
  function workCues(a, prog, motivate) {
    if (!a || a.type !== "work") return [];
    const out = [], id = exAt(prog, a.round), first = prog ? firstTime(prog, a.round) : false;
    if (id && first && a.dur >= 15 && PHRASES["cue_" + id]) out.push({ at: 2, key: "cue_" + id });
    if (a.dur >= 20) {
      const last = a.rounds > 1 && a.round === a.rounds;
      out.push({ at: a.dur - 10, key: last ? "push_last" : (!prog || first) ? "ten_left" : "motivate_" + (((motivate || 0) % 4) + 1), motivate: !last && !!prog && !first });
    }
    return out;
  }
  const COUNT_KEYS = { 3: "count_3", 2: "count_2", 1: "count_1" };
  // Упражнения программы, которые не советуют при ограничениях человека (то же правило, что у планировщика: planner.js).
  // byId — функция каталога (Catalog.byId). Возвращает [{ id, reasons: [id ограничения] }] в порядке первого появления.
  function conflicts(prog, limits, byId) {
    const lim = Array.isArray(limits) ? limits : [];
    if (!prog || !lim.length || typeof byId !== "function") return [];
    const out = [];
    Array.from(new Set(prog.rounds)).forEach(id => {
      const e = byId(id); if (!e) return;
      const reasons = (e.avoid || []).filter(a => lim.includes(a));
      if (e.intense && lim.includes("heart") && !reasons.includes("heart")) reasons.push("heart");
      if (reasons.length) out.push({ id, reasons });
    });
    return out;
  }
  // Программа по умолчанию с учётом ограничений: первая, в которой ничего не противопоказано.
  const safeDefault = (limits, byId) => (PROGRAMS.find(p => !conflicts(p, limits, byId).length) || PROGRAMS[0]).id;

  const api = { KEY, LIMITS, DEFAULT, STEP, clean, clamp, bump, plan, at, fmt, fmtLeft, load, save, phrase, COUNT, pickVoice, AUDIO_KEY, AUDIO_DEFAULT, cleanAudio, loadAudio, saveAudio,
    EX, PROGRAMS, PROGRAM_KEY, programById, loadProgram, saveProgram, exAt, firstTime, view, PHRASES, cues, workCues, COUNT_KEYS, conflicts, safeDefault };
  root.Tabata = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
