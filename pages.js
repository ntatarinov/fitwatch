// Страницы: анкета и цель, мой план, каталог с моделью тела, упражнение каталога, дневник питания с БЖУ.
// Подключается до app.js; app.js передаёт в каждую страницу контекст FW (состояние, сохранение, помощники).
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const lab = (list, id) => window.Catalog.labelOf(list, id);

  // ---------- анкета ----------
  P.me = function (FW) {
    const { app, esc } = FW, st = FW.state, me = st.me || {};
    const C = window.Catalog, PL = window.Planner;
    const chip = (name, val, label, checked, type) =>
      `<label class="chip"><input type="${type || "radio"}" name="${name}" value="${val}" ${checked ? "checked" : ""}><span>${esc(label)}</span></label>`;
    const nums = (name, list, cur, suffix) => `<div class="chips">${list.map(v => chip(name, v, v + (suffix || ""), Number(cur) === v)).join("")}</div>`;
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Моя цель</h1>${window.Guide.tip("me")}
      <p class="muted">Ответь на несколько вопросов, и я подберу план тренировок. ${window.Account.state.status === "user" ? "Цель сохранится в аккаунте." : "Без входа цель хранится только на этом телефоне."} Это общая подборка, а не медицинская или тренерская рекомендация.</p>
      <form id="meform" class="card">
        <label for="mename"><b>Как тебя зовут?</b></label><input id="mename" name="name" maxlength="30" value="${esc(st.name === "Гость" ? "" : st.name)}" placeholder="Имя" style="width:100%">
        <fieldset class="grp"><legend><b>Какая цель?</b></legend><div class="chips">${PL.GOALS.map(g => chip("goal", g.id, g.label, (me.goal || "health") === g.id)).join("")}</div></fieldset>
        <fieldset class="grp"><legend><b>Какой у тебя уровень?</b></legend><div class="chips">${C.LEVELS.map(l => chip("level", l.id, l.label, (me.level || 1) === l.id)).join("")}</div></fieldset>
        <fieldset class="grp"><legend><b>Сколько дней в неделю?</b></legend>${nums("days", [2, 3, 4, 5, 6], me.days || 3)}</fieldset>
        <fieldset class="grp"><legend><b>Сколько минут на тренировку?</b></legend>${nums("minutes", PL.MINUTES, me.minutes || 30, " мин")}</fieldset>
        <fieldset class="grp"><legend><b>Где занимаешься?</b></legend><div class="chips">${PL.PLACES.map(p => chip("place", p.id, p.label, (me.place || "home") === p.id)).join("")}</div></fieldset>
        <fieldset class="grp"><legend><b>Что беспокоит? (необязательно)</b></legend>
        <div class="chips">${C.LIMITS.map(l => chip("limits", l.id, l.label, (me.limits || []).includes(l.id), "checkbox")).join("")}</div></fieldset>
        <p class="muted">Эти упражнения я не буду ставить в план. При заболеваниях, болях и после травм сначала посоветуйся с врачом.</p>
        <fieldset class="grp"><legend><b>Для расчёта питания (необязательно)</b></legend>
        <div class="chips">${chip("sex", "m", "Мужчина", me.sex === "m")}${chip("sex", "f", "Женщина", me.sex === "f")}</div></fieldset>
        ${bodyFields(me)}
        <div class="status" id="meerr" role="alert"></div>
        <button class="wide" type="submit">Подобрать план</button>
      </form>`;
    document.getElementById("meform").onsubmit = ev => {
      ev.preventDefault();
      const f = ev.target, v = n => f.elements[n] ? f.elements[n].value : "";
      const bm = readBodyFields(f.elements, st.me);
      const body = { sex: v("sex") || null, age: v("age"), height: Number.isNaN(bm.height) ? "" : bm.height, weight: Number.isNaN(bm.weight) ? "" : bm.weight };
      const filled = ["age", "height", "weight"].filter(k => body[k] !== "").length;
      const err = document.getElementById("meerr");
      const bad = (k, a, b) => body[k] !== "" && !(Number(body[k]) >= a && Number(body[k]) <= b);
      if (filled && (filled < 3 || !body.sex)) { err.textContent = "Для расчёта питания укажи пол, возраст, рост и вес вместе или оставь поля пустыми."; return; }
      if (bad("age", 14, 90) || bad("height", 120, 230) || bad("weight", 30, 300)) { err.textContent = "Проверь значения: возраст 14–90, рост " + bodyRanges().height + ", вес " + bodyRanges().weight + "."; return; }
      const limits = Array.from(f.querySelectorAll('input[name="limits"]:checked')).map(i => i.value);
      const next = {
        goal: v("goal"), level: Number(v("level")), days: Number(v("days")), minutes: Number(v("minutes")), place: v("place"), limits,
        sex: body.sex, age: body.age === "" ? null : Number(body.age), height: body.height === "" ? null : Number(body.height), weight: body.weight === "" ? null : Number(body.weight),
      };
      FW.state.name = (v("name") || "").trim() || "Гость";
      FW.setMe(next);
      FW.go("#/plan");
    };
  };

  // ---------- мои данные: пол, возраст, рост, вес → ИМТ и норма питания ----------
  const f1 = v => String(Math.round(v * 10) / 10).replace(".", ",");
  // Рост и вес в выбранных единицах. Хранится всегда см и кг; пересчёт только при показе и вводе.
  const bodyFields = me => {
    const U = window.Units, ft = window.Guide.units().height === "ft", hp = me.height ? U.heightParts(me.height) : { ft: "", in: "" };
    return `<div class="fields3 ${ft ? "f4" : ""}">
      <label class="fld"><span>Возраст</span><input name="age" type="number" inputmode="numeric" min="14" max="90" value="${me.age || ""}"></label>
      ${ft ? `<label class="fld"><span>Рост, фт</span><input name="height" type="number" inputmode="numeric" min="4" max="7" value="${me.height ? hp.ft : ""}"></label><label class="fld"><span>дюймы</span><input name="heightIn" type="number" inputmode="numeric" min="0" max="11" value="${me.height ? hp.in : ""}"></label>`
        : `<label class="fld"><span>Рост, см</span><input name="height" type="number" inputmode="numeric" min="120" max="230" value="${me.height || ""}"></label>`}
      <label class="fld"><span>Вес, ${U.weightUnit()}</span><input name="weight" type="number" inputmode="decimal" min="${U.weightRange().lo}" max="${U.weightRange().hi}" step="${U.weightRange().step}" value="${me.weight ? U.weightOut(me.weight) : ""}"></label></div>`;
  };
  // Те же поля обратно в метрику. Поле, которое человек не трогал, возвращает прежнее значение, а не пересчитанное туда и обратно.
  const readBodyFields = (els, me) => {
    const U = window.Units, ft = window.Guide.units().height === "ft", v = n => (els[n] ? els[n].value : ""), cur = me || {};
    const same = cur.weight && v("weight") === String(U.weightOut(cur.weight));
    const weight = v("weight") === "" ? NaN : same ? cur.weight : U.weightIn(String(v("weight")).replace(",", "."));
    let height = NaN;
    if (ft) { if (v("height") !== "") { const hp = cur.height ? U.heightParts(cur.height) : null; height = hp && v("height") === String(hp.ft) && String(v("heightIn") || "0") === String(hp.in) ? cur.height : U.heightIn(v("height"), v("heightIn") || 0); } }
    else if (v("height") !== "") height = Number(v("height"));
    return { height, weight };
  };
  const bodyRanges = () => { const U = window.Units, ft = window.Guide.units().height === "ft"; const hr = U.heightRangeIn(), wr = U.weightRange(), ftIn = t => Math.floor(t / 12) + "′ " + (t % 12) + "″"; return { height: ft ? "от " + ftIn(hr.lo) + " до " + ftIn(hr.hi) : "от 120 до 230 см", weight: "от " + wr.lo + " до " + wr.hi + " " + (U.weightUnit() === "фунт" ? "фунта" : U.weightUnit()) }; };
  let bodyEdit = false; // форма открыта по кнопке «Изменить»
  const bodyHint = k => ({ "пол": "укажи пол", "возраст": "возраст от 14 до 90", "рост": "рост " + bodyRanges().height, "вес": "вес " + bodyRanges().weight }[k]);
  P.bodyCard = function (FW) {
    const { esc } = FW, st = FW.state, me = st.me || {}, N = window.Nutrition, PL = window.Planner;
    const miss = N.missing(me), bmi = N.bmi(me), editing = miss.length > 0 || bodyEdit;
    const chip = (name, val, label, checked) => `<label class="chip"><input type="radio" name="${name}" value="${val}" ${checked ? "checked" : ""}><span>${esc(label)}</span></label>`;
    const form = `<form id="bodyform" class="bc-form" novalidate>
      <fieldset class="grp"><legend><b>Пол</b></legend><div class="chips">${chip("sex", "m", "Мужчина", me.sex === "m")}${chip("sex", "f", "Женщина", me.sex === "f")}</div></fieldset>
      ${bodyFields(me)}
      ${st.me ? "" : `<fieldset class="grp"><legend><b>Цель</b></legend><div class="chips">${PL.GOALS.map(g => chip("goal", g.id, g.label, g.id === "health")).join("")}</div></fieldset>
        <fieldset class="grp"><legend><b>Тренировок в неделю</b></legend><div class="chips">${[1, 2, 3, 4, 5, 6].map(n => chip("days", n, String(n), n === 3)).join("")}</div></fieldset>`}
      <div class="status" id="bodyerr" role="alert"></div>
      <div class="cl-act wrap"><button type="submit">Сохранить и рассчитать</button>${miss.length ? "" : `<button type="button" class="ghost" id="bodycancel">Отмена</button>`}</div></form>`;
    // Шкала ИМТ: от 15 до 40, метка стоит на значении человека.
    const pos = bmi ? Math.max(0, Math.min(100, (bmi.value - 15) / 25 * 100)) : 0;
    const summary = miss.length ? `<p class="muted">Чтобы посчитать ИМТ и дневную норму калорий, заполни: ${esc(miss.join(", "))}.</p>` : `
      <div class="bc-stats"><div><b>${f1(window.Units.weightOut(me.weight))}</b><small>${window.Units.weightUnit()}</small></div>${window.Guide.units().height === "ft" ? `<div><b>${esc(window.Units.fmtHeight(me.height))}</b><small>рост</small></div>` : `<div><b>${me.height}</b><small>см</small></div>`}<div><b>${me.age}</b><small>${me.age % 10 === 1 && me.age !== 11 ? "год" : [2, 3, 4].includes(me.age % 10) && ![12, 13, 14].includes(me.age) ? "года" : "лет"}</small></div><div><b>${me.sex === "m" ? "Муж." : "Жен."}</b><small>пол</small></div></div>
      ${bmi ? `<div class="bc-bmi"><div class="row"><span>Индекс массы тела</span><b class="bc-v">${f1(bmi.value)}</b></div>
        <div class="bc-scale" role="img" aria-label="ИМТ ${f1(bmi.value)}${bmi.label ? ", " + esc(bmi.label) : ""}"><i style="left:${pos}%"></i></div>
        <div class="bc-cat">${bmi.label ? `<span class="pill">${esc(bmi.label)}</span>` : `<span class="muted tiny">До 18 лет категории ИМТ считают иначе: оценку даёт врач.</span>`}</div></div>` : ""}
      <p class="muted tiny">${st.me.goal ? "Цель: " + esc((PL.GOALS.find(g => g.id === st.me.goal) || {}).label || "") + " · " : ""}${st.me.days ? "тренировок в неделю: " + st.me.days + " · " : ""}<a href="#/me" style="text-decoration:underline">цель и график</a> · <a href="#/body" style="text-decoration:underline">история замеров и график</a></p>
      <p class="muted tiny">ИМТ — ориентир: он не учитывает мышечную массу и не заменяет врача.</p>`;
    return `<div class="card body-card" id="bodycard"><div class="row"><b class="hd">Мои данные</b>${miss.length || editing ? "" : `<button type="button" class="ghost" id="bodyedit">Изменить</button>`}</div>${editing ? (miss.length ? summary : "") + form : summary}</div>`;
  };
  P.bindBodyCard = function (FW, again) {
    const edit = document.getElementById("bodyedit"), form = document.getElementById("bodyform"), cancel = document.getElementById("bodycancel");
    if (edit) edit.onclick = () => { bodyEdit = true; again(); };
    if (cancel) cancel.onclick = () => { bodyEdit = false; again(); };
    if (!form) return;
    form.onsubmit = ev => {
      ev.preventDefault();
      const f = ev.target.elements, v = n => (f[n] ? f[n].value : ""), err = document.getElementById("bodyerr");
      const m = readBodyFields(f, FW.state.me);
      const b = { sex: v("sex") || null, age: Number(v("age")), height: m.height, weight: m.weight };
      const miss = window.Nutrition.missing(b);
      if (miss.length) { err.textContent = "Проверь: " + miss.map(bodyHint).join("; ") + "."; return; }
      b.age = Math.round(b.age); b.height = Math.round(b.height);
      if (!FW.state.me) { b.goal = v("goal") || "health"; b.days = Number(v("days")) || 3; }
      FW.setBody(b); bodyEdit = false; again();
    };
  };

  // ---------- мой план ----------
  const doneTimes = (st, day) => st.log.filter(l => l.p === "plan" && l.d === day.id && l.date >= st.plan.builtAt).length;

  P.plan = function (FW) {
    const { app, esc } = FW, st = FW.state;
    if (!st.plan) {
      app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Мой план</h1>
        <div class="card"><p>Плана пока нет. Расскажи о цели, уровне и ограничениях, и я подберу тренировки.</p><a class="btn" href="#/me">Подобрать план</a></div>`;
      return;
    }
    const plan = st.plan, p = plan.params, C = window.Catalog, PL = window.Planner;
    const days = plan.days.map(d => {
      const t = doneTimes(st, d);
      return `<a class="card" href="#/pd/${d.id}"><div class="row"><div><b>${esc(d.title)}</b>
        <div class="muted">${d.items.map(i => esc((C.byId(i.ex) || { title: i.ex }).title)).join(" · ")}</div></div>
        <span class="pill ${t ? "done" : ""}">${t ? window.Icons.svg("check", 14) + " ×" + t : "+" + window.DAY_POINTS}</span></div></a>`;
    }).join("");
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Мой план</h1>${window.Guide.tip("plan")}
      <p class="muted">${esc(lab(PL.GOALS, p.goal))} · ${p.days} дн. в неделю по ${p.minutes} мин · ${esc(lab(PL.PLACES, p.place))} · ${esc(lab(C.LEVELS, p.level))}</p>
      ${plan.warnings.length ? `<div class="card warn"><b>Важно</b><ul>${plan.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
      ${days}
      <p class="muted">План собран по правилам из твоей анкеты, это общая подборка. Описание техники и нагрузки стоит проверить у тренера.</p>
      <a class="btn ghost-btn" href="#/me">Изменить анкету</a>`;
  };

  P.planDay = function (FW, did, justDone) {
    const { app, esc } = FW, st = FW.state;
    const day = st.plan && st.plan.days.find(x => x.id === did);
    if (!day) return FW.notFound();
    const items = day.items.map((i, n) => {
      const e = window.Catalog.byId(i.ex);
      if (!e) return "";
      return `<div class="card"><div class="row"><div><b>${n + 1}. ${esc(e.title)}</b>
        <div>${i.sets} × ${esc(i.reps)}${i.rest ? " · отдых " + i.rest + " сек" : ""}</div></div>
        <a class="pill" href="#/x/${e.id}">${e.video ? window.Icons.svg("play", 14) + " видео" : "техника"}</a></div></div>`;
    }).join("");
    app.innerHTML = `<a class="back" href="#/plan">← Мой план</a><h1>${esc(day.title)}</h1>
      <p class="muted">Разомнись 3–5 минут, затем выполни план. Если не знаешь технику, открой упражнение.</p>${items}<div id="checkin"></div>
      <a class="btn ghost-btn wide-btn" href="#/log/plan/${esc(day.id)}">Записать подходы и веса</a>`;
    FW.renderCheckin({ id: "plan" }, day, justDone, () => P.planDay(FW, did, true));
  };

  // ---------- каталог упражнений и модель тела ----------
  const NO_FILTER = { q: "", muscle: "", equipment: "", level: 0, kind: "" };
  const lib = Object.assign({ limits: true, view: "front" }, NO_FILTER);

  P.library = function (FW, preset) {
    const { app, esc } = FW, st = FW.state, C = window.Catalog;
    // Новый заход в каталог начинается без фильтров, уточнение в адресе (#/library/chest, #/library/kind-cardio) ставит один фильтр.
    // Возврат «Назад» из упражнения и перерисовка на месте оставляют выбор человека.
    if (!FW.again()) {
      Object.assign(lib, NO_FILTER);
      if (preset && C.MUSCLES.some(m => m.id === preset)) lib.muscle = preset;
      const kindPreset = preset && /^kind-(.+)$/.exec(preset);
      if (kindPreset && C.KINDS.some(x => x.id === kindPreset[1])) lib.kind = kindPreset[1];
    }
    const labels = Object.fromEntries(C.MUSCLES.map(m => [m.id, m.label]));
    const myLimits = (st.me && st.me.limits) || [];
    const sel = (id, list, cur, all) => `<select id="${id}" aria-label="${esc(all)}"><option value="">${esc(all)}</option>${list.map(o => `<option value="${o.id}" ${String(cur) === String(o.id) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
    app.innerHTML = `<a class="back" href="#/">← Главная</a><h1>Каталог упражнений</h1>${window.Guide.tip("library")}
      <p class="muted" id="libcount"></p>
      <div class="card"><b>Выбери мышцу</b><p class="muted">Нажми на мышцу или на её название, и ниже останутся упражнения для неё.</p>
        <div class="body-wrap" id="bodywrap"></div>
        <div class="row" style="margin-top:8px"><span id="musclesel" class="muted"></span><button class="ghost" id="muscleclear" type="button">Сбросить</button></div>
        <div id="musclefeel"></div></div>
      <div class="card"><div class="filters">
        <input id="libq" type="search" placeholder="Поиск по названию" value="${esc(lib.q)}" aria-label="Поиск по названию">
        ${sel("libmuscle", C.MUSCLES, lib.muscle, "Любая мышца")}${sel("libeq", C.EQUIPMENT, lib.equipment, "Любое оборудование")}
        ${sel("liblevel", C.LEVELS, lib.level, "Любой уровень")}${sel("libkind", C.KINDS, lib.kind, "Любой вид")}</div>
        ${myLimits.length ? `<label class="chk"><input type="checkbox" id="libLimits" ${lib.limits ? "checked" : ""}> Не показывать то, что мне не подходит (${esc(myLimits.map(l => lab(C.LIMITS, l)).join(", "))})</label>` : ""}
        <div class="lib-sel" id="libsel" role="group" aria-label="Выбранные фильтры"></div></div>
      <div id="liblist"></div>`;

    // Фигура: «Спереди», «Сзади» (рисунок с подписями) или «3D» (объёмный манекен, грузится по запросу).
    let ctl3d = null, shown3d = false;
    const prevCleanup = P._cleanup;
    P._cleanup = () => { if (ctl3d) { ctl3d.destroy(); ctl3d = null; } P._cleanup = prevCleanup; if (prevCleanup) prevCleanup(); };
    const seg = () => `<div class="seg body-seg" role="group" aria-label="Вид фигуры">${[["front", "Спереди"], ["back", "Сзади"], ["3d", "3D"]].map(([v, l]) => `<button type="button" class="seg-b ${lib.view === v ? "on" : ""}" data-view="${v}" aria-pressed="${lib.view === v}"><b>${l}</b></button>`).join("")}</div>`;
    const list3d = () => `<div class="chips b3d-list" aria-label="Мышцы">${window.Body3D.muscles().map(m => `<button type="button" class="ghost ${lib.muscle === m ? "on" : ""}" data-m="${m}" aria-pressed="${lib.muscle === m}">${esc(labels[m])}</button>`).join("")}</div>`;
    function drawBody() {
      const box = document.getElementById("bodywrap");
      if (lib.view === "3d") {
        if (shown3d) {
          if (ctl3d) ctl3d.select(lib.muscle);
          box.querySelector(".b3d-list").outerHTML = list3d();
          return;
        }
        shown3d = true;
        box.innerHTML = seg() + `<div class="b3d" id="b3d"><p class="muted b3d-msg">Загружаю 3D-модель мышц…</p></div>` + list3d();
        const nav = FW.nav();
        const onProgress = p => { const m = document.querySelector("#b3d .b3d-msg"); if (m) m.textContent = p >= 1 ? "Собираю модель…" : "Загружаю 3D-модель мышц: " + Math.round(p * 100) + "% (" + (p * window.Body3D.MODEL_BYTES / 1048576).toFixed(1).replace(".", ",") + " из " + (window.Body3D.MODEL_BYTES / 1048576).toFixed(1).replace(".", ",") + " МБ)"; };
        window.Body3D.mount(document.getElementById("b3d"), { selected: lib.muscle, labels, onProgress, onPick: m => { lib.muscle = m; draw(); } })
          .then(c => { if (FW.stale(nav) || lib.view !== "3d") { c.destroy(); return; } ctl3d = c; })
          .catch(() => {
            const el = document.getElementById("b3d");
            if (el) el.innerHTML = `<div class="b3d-fail"><p>3D сейчас недоступно: ${window.Body3D.hasWebGL() ? "не загрузилось (нужен интернет)" : "это устройство не поддерживает объёмную графику"}.</p><button type="button" class="ghost" data-view="front">Показать рисунок</button></div>`;
          });
        return;
      }
      if (ctl3d) { ctl3d.destroy(); ctl3d = null; }
      shown3d = false;
      // Одна крупная фигура; если выбранной мышцы на этой стороне нет, фигура поворачивается сама.
      if (lib.muscle && !window.Body.musclesIn(lib.view).includes(lib.muscle)) lib.view = lib.view === "front" ? "back" : "front";
      box.innerHTML = seg() + window.Body.svg(lib.view, lib.muscle, labels);
    }
    const draw = () => {
      const avoid = lib.limits && myLimits.length ? myLimits : null;
      let list = C.filter(C.EXERCISES, { q: lib.q, muscle: lib.muscle, equipment: lib.equipment, kind: lib.kind, level: lib.level || 0, avoid });
      if (avoid && avoid.includes("heart")) list = list.filter(e => !e.intense);
      drawBody();
      document.getElementById("musclesel").textContent = lib.muscle ? "Выбрано: " + labels[lib.muscle] : "Мышца не выбрана";
      [["libq", lib.q], ["libmuscle", lib.muscle], ["libeq", lib.equipment], ["liblevel", lib.level || ""], ["libkind", lib.kind]].forEach(([id, v]) => { const el = document.getElementById(id); if (el.value !== String(v)) el.value = String(v); });
      // Что выбрано, видно над списком, и каждую метку можно снять: иначе неполный список выглядит как весь каталог.
      const on = [["kind", lib.kind && lab(C.KINDS, lib.kind)], ["muscle", lib.muscle && labels[lib.muscle]], ["equipment", lib.equipment && lab(C.EQUIPMENT, lib.equipment)], ["level", lib.level && lab(C.LEVELS, lib.level)], ["q", lib.q && "«" + lib.q + "»"]].filter(x => x[1]);
      document.getElementById("libsel").innerHTML = on.map(([f, l]) => `<button type="button" class="ghost sel-x" data-clear="${f}" aria-label="Снять фильтр: ${esc(l)}">${esc(l)} ×</button>`).join("") + (on.length > 1 ? `<button type="button" class="ghost sel-x" data-clear="all">Сбросить все</button>` : "");
      // Для новичка: где эта мышца и как её нащупать у себя, чтобы понять, что именно он качает.
      const fl = lib.muscle && C.FEEL[lib.muscle];
      document.getElementById("musclefeel").innerHTML = fl ? `<div class="feel"><b>${window.Icons.svg("target", 18)} Нащупай у себя: ${esc(labels[lib.muscle])}</b><p><span class="muted">Где она.</span> ${esc(fl.find)}</p><p><span class="muted">Как нащупать.</span> ${esc(fl.feel)}</p><p class="muted tiny">Движение лёгкое, без нагрузки. Если появилась боль, остановись.</p></div>` : "";
      document.getElementById("libcount").textContent = "Найдено упражнений: " + list.length + " из " + C.EXERCISES.length + ". Видео есть у " + C.EXERCISES.filter(e => e.video).length + ".";
      // Карточка упражнения: превью из видео (картинка), название, мышцы, оборудование, уровень.
      document.getElementById("liblist").innerHTML = list.length ? list.map(e => `<a class="card lib-row" href="#/x/${e.id}">${e.video ? `<img class="thumb" src="https://i.ytimg.com/vi/${encodeURIComponent(e.video)}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">` : `<span class="thumb thumb-none">${window.Icons.svg("book", 22)}</span>`}
        <div class="rl-tx"><b>${esc(e.title)}</b><div class="muted">${esc(e.muscles.map(m => labels[m]).join(", "))} · ${esc(lab(C.EQUIPMENT, e.equipment))} · ${esc(lab(C.LEVELS, e.level))}</div>
        <span class="pill">${e.video ? window.Icons.svg("play", 14) + " видео" : "без видео"}</span></div></a>`).join("")
        : "<div class='card'><p class='muted'>Ничего не найдено. Сбросьте фильтры или выберите другую мышцу.</p></div>";
    };
    draw();
    if (window.Body3D && window.Body3D.preload) window.Body3D.preload(); // пока смотришь на рисунок, 3D уже качается
    // После перерисовки схемы фокус возвращается на ту же зону: с клавиатуры можно выбирать мышцы подряд.
    const pick = m => { const kb = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.m; lib.muscle = lib.muscle === m ? "" : m; draw(); if (kb) { const z = document.querySelector('#bodywrap [data-m="' + kb + '"]'); if (z && z.focus) z.focus(); } };
    const wrap = document.getElementById("bodywrap");
    wrap.onclick = ev => {
      const v = ev.target.closest("[data-view]");
      if (v) { lib.view = v.dataset.view; if (lib.view !== "3d" && lib.muscle && !window.Body.musclesIn(lib.view).includes(lib.muscle)) lib.muscle = ""; draw(); return; }
      const z = ev.target.closest("[data-m]"); if (z) pick(z.dataset.m);
    };
    wrap.onkeydown = ev => { if ((ev.key === "Enter" || ev.key === " ") && ev.target.dataset && ev.target.dataset.m) { ev.preventDefault(); pick(ev.target.dataset.m); } };
    const clear = f => { if (f === "all") Object.assign(lib, NO_FILTER); else lib[f] = NO_FILTER[f]; draw(); };
    document.getElementById("muscleclear").onclick = () => clear("all");
    document.getElementById("libsel").onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-clear]"); if (b) clear(b.dataset.clear); };
    document.getElementById("libq").oninput = ev => { lib.q = ev.target.value; draw(); };
    document.getElementById("libmuscle").onchange = ev => { lib.muscle = ev.target.value; draw(); };
    document.getElementById("libeq").onchange = ev => { lib.equipment = ev.target.value; draw(); };
    document.getElementById("liblevel").onchange = ev => { lib.level = Number(ev.target.value) || 0; draw(); };
    document.getElementById("libkind").onchange = ev => { lib.kind = ev.target.value; draw(); };
    const lc = document.getElementById("libLimits");
    if (lc) lc.onchange = ev => { lib.limits = ev.target.checked; draw(); };
  };

  P.exercise = function (FW, id) {
    const { esc } = FW, C = window.Catalog, e = C.byId(id);
    if (!e) return FW.notFound();
    const labels = Object.fromEntries(C.MUSCLES.map(m => [m.id, m.label]));
    const meta = `<div class="tags">${e.muscles.map(m => `<span class="pill">${esc(labels[m])}</span>`).join("")}<span class="pill">${esc(lab(C.EQUIPMENT, e.equipment))}</span><span class="pill">${esc(lab(C.LEVELS, e.level))}</span><span class="pill">${esc(lab(C.KINDS, e.kind))}</span></div>` +
      (e.avoid.length ? `<p class="muted">Осторожно при: ${esc(e.avoid.map(a => lab(C.LIMITS, a)).join(", ").toLowerCase())}. Если появилась боль, остановитесь и посоветуйтесь с врачом.</p>` : "") +
      `<p class="muted tiny">Описание техники даёт общие сведения; его нужно проверить у тренера.</p>` +
      `<a class="btn ghost-btn wide-btn" href="#/log/ex/${e.id}">Добавить в тренировку</a>`;
    FW.renderExercise({ e, key: e.ref || "lib/" + e.id, backHref: "#/library", backLabel: "← Каталог", meta });
  };

  // ---------- питание: калории и БЖУ ----------
  const fmtM = m => "Б " + m.p + " · Ж " + m.f + " · У " + m.c;
  const QUICK = ["egg", "oatmeal", "buckwheat", "chicken_breast", "cottage5", "banana", "apple", "bread", "kefir", "plov"];
  const PORTIONS = [["0.5", "½ порции"], ["1", "1 порция"], ["1.5", "1½ порции"], ["2", "2 порции"]];

  const foodOpen = new Set(); // какие разделы питания раскрыты: перерисовка после записи их не сворачивает
  let recipeGroup = null;     // выбранная группа рецептов; пока не выбрана, берётся из цели в анкете
  P.food = function (FW) {
    const { app, esc } = FW, st = FW.state, N = window.Nutrition;
    const items = st.food.map((f, i) => ({ f, i })).filter(x => x.f.date === FW.today());
    const sum = N.sum(items.map(x => x.f)), tg = N.targets(st.me), goal = st.kcalGoal;
    const bar = (v, max, cls) => `<div class="bar ${cls || ""}" style="margin-top:4px"><i style="width:${max ? Math.min(100, v / max * 100) : 0}%"></i></div>`;
    // С ориентиром полоса показывает путь к нему; без ориентира — долю от калорий дня (белки и углеводы 4 ккал на грамм, жиры 9).
    const macroKcal = sum.p * 4 + sum.f * 9 + sum.c * 4;
    const macro = (name, v, max, cls, k) => { const share = macroKcal ? Math.round(v * k / macroKcal * 100) : 0;
      return `<div class="ft-m"><div class="row"><span>${name}</span><span><b>${v}</b>${max ? " из " + max + " г" : " г" + (macroKcal ? " · " + share + "%" : "")}</span></div>${max ? bar(v, max, cls) : bar(share, 100, cls)}</div>`; };

    // Неделя кружками: сколько от цели съедено в каждый из семи дней (только по записям дневника).
    const pad2 = n => String(n).padStart(2, "0"), WD = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const s = d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
      const kcal = st.food.filter(x => x.date === s).reduce((a, x) => a + (Number(x.kcal) || 0), 0); return { label: WD[d.getDay()], num: d.getDate(), kcal, today: i === 6 }; });
    // Дневная норма: по цели из анкеты и данным человека; рядом сколько съедено и сколько осталось или перебор.
    const normRow = (name, eaten, norm, unit) => { const d = Math.round((norm - eaten) * 10) / 10;
      return `<div class="nm-row"><span>${name}</span><span><b>${f1(eaten)}</b> из ${norm} ${unit}</span><span class="${d < 0 ? "over" : ""}">${d >= 0 ? "осталось " + f1(d) : "больше на " + f1(-d)}</span></div>`; };
    const goalLabel = ((window.Planner.GOALS.find(g => g.id === (st.me || {}).goal)) || {}).label;
    const normHtml = tg ? `<div class="card norm-card" id="normcard"><b class="hd">Ваша дневная норма ${N.normFor(st.me.goal)}</b>
      <div class="nm-kcal"><b>${tg.kcal}</b> ккал<span class="muted tiny"> ${goalLabel ? "· цель «" + esc(goalLabel) + "»" : ""}</span></div>
      ${normRow("Калории", sum.kcal, tg.kcal, "ккал")}${normRow("Белки", sum.p, tg.p, "г")}${normRow("Жиры", sum.f, tg.f, "г")}${normRow("Углеводы", sum.c, tg.c, "г")}
      <p class="muted tiny">Ориентир по твоим параметрам: ${tg.kcal} ккал, Б ${tg.p} · Ж ${tg.f} · У ${tg.c}. Считается по формуле Миффлина — Сан Жеора из пола, возраста, роста, веса, числа тренировок и цели; пересчитывается при изменении данных. Это не диета и не медицинская рекомендация.
      ${goal !== tg.kcal ? `<button class="ghost" id="usetg" type="button">Взять как цель в кольце</button>` : ""}</p></div>` : P.bodyCard(FW);
    const strip = `<div class="daystrip" role="list" aria-label="Калории за неделю">${days.map(d => `<div class="ds ${d.today ? "today" : ""}" role="listitem" aria-label="${d.label}, ${d.num}: ${d.kcal} ккал"><small>${d.today ? "Сегодня" : d.label}</small><i style="--p:${goal ? Math.min(100, Math.round(d.kcal / goal * 100)) : 0}%"><b>${d.num}</b></i></div>`).join("")}</div>`;
    const pct = goal ? Math.min(100, Math.round(sum.kcal / goal * 100)) : 0, off = Math.round(264 - 264 * pct / 100);
    const ring = `<div class="ring food-ring" role="img" aria-label="Съедено ${sum.kcal} из ${goal} ккал"><svg width="148" height="148" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ring-a)"/><stop offset="1" style="stop-color:var(--ring-b)"/></linearGradient></defs>
      <circle class="trk" cx="50" cy="50" r="42" fill="none" stroke-width="9"/><circle class="val" cx="50" cy="50" r="42" fill="none" stroke-width="9" stroke-dasharray="264" style="stroke-dashoffset:${off};--off:${off}"/></svg><div class="num"><b class="big">${sum.kcal}</b><small>ккал</small></div></div>`;

    const I = window.Icons, ml = FW.waterToday(), wg = FW.waterGoal, wp = Math.min(100, Math.round(ml / wg * 100)), l1 = v => (v / 1000).toFixed(1);
    const sec = (id, img, icon, title, text, body) => `<details class="feat food-sec" data-sec="${id}" ${foodOpen.has(id) ? "open" : ""}><summary><div class="feat-tx"><b class="hd">${icon}${title}</b><p>${text}</p></div>${img ? `<img src="img/${img}.jpg" alt="">` : ""}<span class="feat-chev">${I.svg("right", 20)}</span></summary><div class="sec-body">${body}</div></details>`;
    // Готовые рецепты по цели из анкеты (похудение, набор массы, здоровье); цель можно переключить, чтобы посмотреть другие.
    const RC = window.Recipes, goalId = st.me && st.me.goal, myGroup = goalId ? RC.groupOf(goalId) : null, rg = recipeGroup || myGroup || "all";
    const rcCard = x => { const d = RC.detail(x); return `<div class="card rc"><div class="rc-top"><div><b>${esc(x.name)}</b><div class="muted tiny">${d.kcal} ккал · ${fmtM(d)} · ${x.minutes} мин</div></div><button type="button" class="ghost rc-add" data-radd="${x.id}" aria-label="Добавить в дневник: ${esc(x.name)}">В дневник</button></div>
      <details class="rc-more"><summary>Состав и приготовление</summary><ul>${d.lines.map(l => `<li>${esc(l.name)} — ${l.grams} г</li>`).join("")}</ul><ol>${x.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol></details></div>`; };
    const rcMeals = RC.MEALS.map(m => { const list = RC.forGroup(rg).filter(x => x.meal === m.id); return list.length ? `<h3 class="rc-meal">${m.label}</h3>${list.map(rcCard).join("")}` : ""; }).join("");
    const rcName = id => (RC.GROUPS.find(g => g.id === id) || { label: "Все" }).label, rcNote = (RC.GROUPS.find(g => g.id === rg) || {}).note;
    const recipesHtml = `<div class="rc-box"><b>Готовые рецепты</b>
      <p class="muted tiny">${myGroup ? "Ваша цель: " + esc(rcName(myGroup)) + (rg === myGroup ? ". Показаны подходящие рецепты." : ". Сейчас открыты рецепты другой цели.") : `Цель берётся из анкеты плана: <a href="#/me" style="text-decoration:underline">укажи её</a>, и рецепты подберутся сами. Пока показаны все.`}${rcNote ? " " + esc(rcNote) : ""}</p>
      <div class="chips" role="group" aria-label="Цель рецептов">${RC.GROUPS.concat([{ id: "all", label: "Все" }]).map(g => `<button type="button" class="ghost ${g.id === rg ? "on" : ""}" data-rg="${g.id}" aria-pressed="${g.id === rg}">${g.label}</button>`).join("")}</div>
      ${rcMeals}<p class="muted tiny">Калории и БЖУ считаются по справочным таблицам и приблизительные. Это примеры блюд, а не диета и не медицинская рекомендация.</p></div>`;
    app.innerHTML = `<div class="greet prof-head food-head"><img class="leaves" src="img/leaf-food.jpg" alt=""><div><h1>Питание</h1><p class="g-sub">Питайтесь осознанно<br>и достигайте целей</p></div><button type="button" class="search-pill" id="fopen">${I.svg("search", 18)}Поиск</button></div>
      <div class="card food-top"><div class="row sec-row"><b class="hd">${I.solid("flame", 28)}Дневник калорий и БЖУ</b></div>
        <div class="ft-main"><div class="ft-ringbox">${ring}<small>Цель: ${goal} ккал</small></div><div class="ft-macros">${macro("Белки", sum.p, tg && tg.p, "mp", 4)}${macro("Жиры", sum.f, tg && tg.f, "mf", 9)}${macro("Углеводы", sum.c, tg && tg.c, "mc2", 4)}</div></div>
        <details class="ft-more"><summary>Цель и ориентир</summary>
        <div class="row ft-goal"><p class="muted">${sum.kcal > goal ? "Больше цели на " + (sum.kcal - goal) + " ккал: один день ничего не решает." : "Осталось " + (goal - sum.kcal) + " ккал."}</p>
          <div class="ft-input"><label class="muted" for="goal">Цель, ккал</label><input id="goal" type="number" min="800" max="6000" step="50" value="${goal}"></div></div>
        ${sum.withoutMacros ? `<p class="muted tiny">Записей только с калориями (без БЖУ): ${sum.withoutMacros}.</p>` : ""}
        <p class="muted tiny">Значения ориентировочные, из справочных таблиц. Это дневник, а не диета и не медицинская рекомендация.</p></details></div>
      ${normHtml}
      <div class="feat water"><div class="wt-tx"><b class="hd">${I.solid("drop", 26)}Водный баланс</b><div class="wt-v"><b>${l1(ml)}</b><i>/</i><b>${l1(wg)} л</b></div><div class="bar"><i style="width:${wp}%"></i></div><small>${ml >= wg ? "Цель выполнена" : "Осталось: " + l1(wg - ml) + " л"}</small></div>
        <img src="img/glass.jpg" alt=""><div class="wt-pct">${wp}%</div><div class="wt-act"><button type="button" data-water="250">+250 мл</button><button type="button" class="ghost" data-water="-250" aria-label="Убрать 250 мл" ${ml ? "" : "disabled"}>−</button></div></div>
      ${window.Guide.tip("food")}
      ${sec("base", "bowl", I.svg("book", 26), "База продуктов и блюд", "Ищите продукты и блюда", `
      <form id="addf" class="card">
        <label for="fsearch"><b>Продукт, блюдо или напиток</b></label>
        <input id="fsearch" placeholder="Творог, молоко, кофе, плов…" autocomplete="off" style="width:100%">
        <div class="chips" id="fcats" role="group" aria-label="Категория">${N.CATEGORIES.map(c => `<button type="button" class="ghost" data-fcat="${c.id}" aria-pressed="false">${c.label}</button>`).join("")}</div>
        <div id="fres" class="lg-res" aria-live="polite"></div>
        <div class="row" style="margin-top:8px"><div><label class="muted" for="fgrams" id="fglabel">Масса, г</label><input id="fgrams" type="number" min="1" max="3000" step="1" style="width:110px"></div><div id="fprev" class="muted" style="text-align:right">Выбери продукт</div></div>
        <div id="fportion" class="chips"></div>
        <button type="submit" id="faddbtn" disabled>Добавить</button> <span class="status" id="ferr" role="alert"></span>
      </form>
`)}
      ${sec("own", "salmon", I.solid("bars", 26), "Рецепты и конструктор блюд", "Собирайте свои блюда с калориями и БЖУ", `
      ${recipesHtml}
      <b class="rc-own">Своё блюдо</b>
      <form id="ff" class="card">
        <div class="row" style="gap:8px"><input name="name" placeholder="Название блюда" aria-label="Название блюда" maxlength="60" style="flex:1" required><input name="kcal" type="number" min="1" max="5000" placeholder="ккал" aria-label="Калории на всю порцию" style="width:90px" required></div>
        <p class="muted tiny">Калории и БЖУ впиши для всей порции, которую съел. Если БЖУ не знаешь, оставь три поля пустыми.</p>
        <div class="row" style="gap:8px"><input name="p" type="number" min="0" max="500" step="0.1" placeholder="Б, г" aria-label="Белки на порцию, г"><input name="f" type="number" min="0" max="500" step="0.1" placeholder="Ж, г" aria-label="Жиры на порцию, г"><input name="c" type="number" min="0" max="800" step="0.1" placeholder="У, г" aria-label="Углеводы на порцию, г"></div>
        <button type="submit">Добавить</button>
      </form>
`)}
      ${sec("quick", "berries", I.solid("flame", 26), "Избранные продукты", "Частые продукты в одно нажатие", `
      <div class="chips">${QUICK.map(id => { const f = N.byId(id); return `<button class="ghost" data-quick="${id}">${esc(f.name)} · ${esc(f.portion.label)}</button>`; }).join("")}</div>
`)}
      ${sec("photo", "", I.svg("share", 26), "По фото", "Подсказка по снимку блюда, эксперимент", `
      <div class="card" id="photobox">
        <p class="muted">Сфотографируй блюдо: модель в браузере подскажет, что это. Массу и состав проверяешь ты: фото не определяет ни порцию, ни масло, ни скрытые ингредиенты. Модель знает общие продукты (фрукты, овощи, пиццу, бургер), но не знает плов, бешбармак, баурсаки: для них выбери вручную выше. Фото не отправляется на сервер.</p>
        <div class="cl-act wrap"><label class="btn ghost-btn file-btn" for="photo">${window.Icons.svg("share", 18)} Сфотографировать</label>
        <label class="btn ghost-btn file-btn" for="photog">${window.Icons.svg("share", 18)} Выбрать из галереи</label></div>
        <input type="file" id="photo" class="visually-hidden" accept="image/*" capture="environment">
        <input type="file" id="photog" class="visually-hidden" accept="image/*">
        <div id="photoout"></div>
      </div>
`)}
      <div class="two"><a class="feat mini-feat" href="#/trainer"><span class="mf-ic">${I.svg("bulb", 28)}</span><div><b>Советы</b><p>Полезные советы для здорового образа жизни</p></div><span class="feat-chev">${I.svg("right", 18)}</span></a><a class="feat mini-feat" href="#/stats"><span class="mf-ic">${I.solid("bars", 26)}</span><div><b>Анализы и отчёты</b><p>Следите за прогрессом</p></div><span class="feat-chev">${I.svg("right", 18)}</span></a></div>
      <h2>Неделя</h2>${strip}
      <h2>Сегодня</h2>
      ${items.length ? items.map(({ f, i }) => `<div class="card"><div class="row"><div><b>${esc(f.name)}</b>${f.p != null ? `<div class="muted tiny">${fmtM(f)}</div>` : `<div class="muted tiny">только калории</div>`}</div>
        <div style="text-align:right"><b>${f.kcal}</b> ккал <button class="ghost" data-del="${i}" aria-label="Удалить">${window.Icons.svg("x", 16)}</button></div></div>
        ${f.nid ? `<div class="row" style="margin-top:6px"><label class="muted" for="gi${i}">${(N.byId(f.nid) || {}).drink ? "Объём, мл" : "Масса, г"}</label><input id="gi${i}" type="number" min="1" max="3000" value="${f.grams}" data-gi="${i}" style="width:100px"></div>` : ""}</div>`).join("") : "<p class='muted'>Пока ничего не добавлено.</p>"}`;

    app.querySelectorAll("details[data-sec]").forEach(d => { d.ontoggle = () => { if (d.open) foodOpen.add(d.dataset.sec); else foodOpen.delete(d.dataset.sec); }; });
    app.querySelectorAll("[data-water]").forEach(b => b.onclick = () => { FW.addWater(Number(b.dataset.water)); P.food(FW); });
    document.getElementById("fopen").onclick = () => { const d = app.querySelector('details[data-sec="base"]'); d.open = true; foodOpen.add("base"); document.getElementById("fsearch").focus(); };
    const addEntry = (food, grams) => {
      const c = N.calc(food, grams);
      if (!c) return false;
      st.food.push({ date: FW.today(), name: food.name, kcal: c.kcal, p: c.p, f: c.f, c: c.c, grams: c.grams, nid: food.id });
      FW.save();
      return true;
    };

    // форма с поиском: выбор продукта, масса, живой расчёт
    let cur = null;
    const gr = document.getElementById("fgrams"), prev = document.getElementById("fprev"), btn = document.getElementById("faddbtn"), por = document.getElementById("fportion");
    const refresh = () => {
      const c = cur && N.calc(cur, gr.value);
      prev.textContent = c ? c.kcal + " ккал · " + fmtM(c) : (cur ? "Укажи массу от 1 до 3000 г" : "Выбери продукт");
      btn.disabled = !c;
    };
    // Выбор продукта: из списка найденного или точным названием в поле. Для напитков масса считается в миллилитрах.
    const fq = document.getElementById("fsearch"), fres = document.getElementById("fres"), glabel = document.getElementById("fglabel");
    let cat = "all";
    const pickFood = food => {
      cur = food;
      glabel.textContent = food && food.drink ? "Объём, мл" : "Масса, г";
      por.innerHTML = food ? `<button type="button" class="ghost" id="fpbtn">${esc(food.portion.label)}</button>` : "";
      if (food) { gr.value = food.portion.g; document.getElementById("fpbtn").onclick = () => { gr.value = food.portion.g; refresh(); }; }
      refresh();
    };
    const drawFound = () => {
      const q = fq.value.trim(), list = N.search(q, cat);
      if (!q && cat === "all") { fres.innerHTML = ""; return; }
      if (!list.length) {
        fres.innerHTML = `<p class="muted tiny" style="margin:0">Ничего не найдено. <button type="button" class="ghost tiny-btn" id="fown">Добавить своё блюдо</button></p>`;
        document.getElementById("fown").onclick = () => { const d = app.querySelector('details[data-sec="own"]'), nm = app.querySelector('#ff input[name="name"]'); d.open = true; foodOpen.add("own"); nm.value = q.slice(0, 60); nm.focus(); };
        return;
      }
      const shown = list.slice(0, 12);
      fres.innerHTML = shown.map(f => `<button type="button" class="ghost lg-pick" data-fpick="${f.id}"><b>${esc(f.name)}</b><small>${f.kcal} ккал · ${fmtM(f)} на 100 ${f.drink ? "мл" : "г"}</small></button>`).join("")
        + (list.length > shown.length ? `<p class="muted tiny" style="margin:0">Ещё ${list.length - shown.length}: уточни запрос или выбери категорию.</p>` : "");
    };
    fq.oninput = () => { pickFood(N.exact(fq.value)); drawFound(); };
    fres.onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-fpick]"); if (!b) return; const food = N.byId(b.dataset.fpick); fq.value = food.name; pickFood(food); fres.innerHTML = ""; };
    app.querySelectorAll("[data-fcat]").forEach(b => b.onclick = () => {
      cat = cat === b.dataset.fcat ? "all" : b.dataset.fcat;
      app.querySelectorAll("[data-fcat]").forEach(x => { const on = x.dataset.fcat === cat; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      drawFound();
    });
    gr.oninput = refresh;
    document.getElementById("addf").onsubmit = ev => { ev.preventDefault(); if (cur && addEntry(cur, gr.value)) P.food(FW); };

    // Быстрое добавление сообщает, что добавлено: список «Сегодня» внизу, без сообщения легко нажать дважды.
    app.querySelectorAll("[data-quick]").forEach(b => b.onclick = () => { const f = N.byId(b.dataset.quick); if (addEntry(f, f.portion.g)) { P.food(FW); window.FX.toast("Добавлено: " + f.name + ", " + f.portion.label, "check"); } });
    app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { st.food.splice(+b.dataset.del, 1); FW.save(); P.food(FW); });
    app.querySelectorAll("[data-gi]").forEach(inp => inp.onchange = () => {
      const e = st.food[+inp.dataset.gi], f = e && N.byId(e.nid), c = f && N.calc(f, inp.value);
      if (c) { Object.assign(e, { kcal: c.kcal, p: c.p, f: c.f, c: c.c, grams: c.grams }); FW.save(); }
      P.food(FW);
    });
    document.getElementById("ff").onsubmit = ev => {
      ev.preventDefault();
      const f = ev.target.elements, n = f.name.value.trim().slice(0, 60), kcal = Math.round(Number(f.kcal.value));
      const m = ["p", "f", "c"].map(k => f[k].value);
      const some = m.some(v => v !== ""), all = m.every(v => v !== "" && Number(v) >= 0);
      if (!n || !(kcal > 0) || kcal > 5000 || (some && !all)) { window.alert("Проверь: название, калории (1–5000) и БЖУ целиком или совсем без БЖУ."); return; }
      const e = { date: FW.today(), name: n, kcal };
      if (all) Object.assign(e, { p: Number(m[0]), f: Number(m[1]), c: Number(m[2]) });
      st.food.push(e); FW.save(); P.food(FW); window.FX.toast("Добавлено: " + n, "check");
    };
    P.bindBodyCard(FW, () => P.food(FW));
    const keepY = fn => { const y = window.scrollY; fn(); P.food(FW); window.scrollTo(0, y); };
    app.querySelectorAll("[data-rg]").forEach(b => b.onclick = () => keepY(() => { recipeGroup = b.dataset.rg; }));
    app.querySelectorAll("[data-radd]").forEach(b => b.onclick = () => {
      const x = RC.byId(b.dataset.radd); if (!x) return;
      const d = RC.detail(x);
      st.food.push({ date: FW.today(), name: x.name, kcal: d.kcal, p: d.p, f: d.f, c: d.c }); FW.save();
      keepY(() => {}); window.FX.toast("Добавлено: " + x.name, "check");
    });
    document.getElementById("goal").onchange = ev => { const v = Math.round(Number(ev.target.value)); if (v >= 800 && v <= 6000) { st.kcalGoal = v; FW.save(); P.food(FW); } };
    const ut = document.getElementById("usetg");
    if (ut) ut.onclick = () => { st.kcalGoal = tg.kcal; FW.save(); P.food(FW); };
    ["photo", "photog"].forEach(id => { document.getElementById(id).onchange = ev => { const file = ev.target.files && ev.target.files[0]; ev.target.value = ""; photoFlow(FW, file); }; });
  };

  // Фото блюда → подсказка модели → пользователь проверяет продукт и массу → в дневник.
  async function photoFlow(FW, file) {
    const { esc } = FW, st = FW.state, N = window.Nutrition;
    const out = document.getElementById("photoout");
    // Из любого результата можно уйти к ручному поиску: распознавание не должно мешать добавить еду.
    const manualBtn = '<button type="button" class="ghost" id="pmanual">Найти вручную</button>';
    const bindManual = () => { const b = document.getElementById("pmanual"); if (b) b.onclick = () => { const d = document.querySelector('details[data-sec="base"]'); d.open = true; foodOpen.add("base"); document.getElementById("fsearch").focus(); document.getElementById("addf").scrollIntoView && document.getElementById("addf").scrollIntoView({ block: "center" }); }; };
    if (!file) { out.innerHTML = ""; return; }
    if (!/^image\//.test(file.type)) { out.innerHTML = "<p class='status'>Нужен файл-картинка.</p>"; return; }
    const url = URL.createObjectURL(file);
    out.innerHTML = `<img id="pimg" src="${url}" alt="фото блюда" style="width:100%;max-height:260px;object-fit:contain;border-radius:10px;margin-top:10px"><div class="status" id="pstat">Загружаю модель (около 15 МБ, один раз) и распознаю…</div><div id="pres"></div>`;
    const img = document.getElementById("pimg"), stat = document.getElementById("pstat"), res = document.getElementById("pres");
    try {
      if (!img.complete) await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("не удалось открыть картинку")); });
      const { preds, matches } = await window.Photo.recognize(img);
      if (!document.getElementById("pres")) return;
      if (!matches.length) {
        stat.textContent = "Не уверен, что это за продукт" + (preds.length ? " (модель видит: " + preds.slice(0, 2).map(p => p.className.split(",")[0]).join(", ") + ")" : "") + ". Модель узнаёт отдельные продукты, например банан, пиццу, брокколи, но не готовые блюда вроде плова или бешбармака.";
        res.innerHTML = `<div class="cl-act wrap">${manualBtn}</div>`; bindManual(); return;
      }
      stat.textContent = "Возможно, это (проверь продукт и массу, при ошибке выбери другой в списке или найди вручную):";
      res.innerHTML = matches.slice(0, 3).map((m, i) => {
        const map = N.PHOTO_MAP[m.food.keys[0]], f = map && N.byId(map.id);
        const head = `<b>${esc(m.food.name)}</b><div class="muted">уверенность ${Math.round(m.prob * 100)}%</div>`;
        if (!f) return `<div class="card"><div class="row"><div>${head}<div class="muted tiny">${m.food.kcal} ккал за порцию; БЖУ неизвестно, поэтому записываются только калории</div></div>
          <div><select data-por="${i}">${PORTIONS.map(([v, l]) => `<option value="${v}" ${v === "1" ? "selected" : ""}>${l}</option>`).join("")}</select> <button data-addk="${i}">Добавить</button></div></div></div>`;
        return `<div class="card">${head}<div class="row" style="margin-top:6px;gap:8px"><select data-pf="${i}" style="flex:1">${N.FOODS.map(x => `<option value="${x.id}" ${x.id === f.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
          <input type="number" min="1" max="3000" value="${map.g}" data-pg="${i}" style="width:90px" aria-label="Масса, г"></div>
          <div class="row" style="margin-top:6px"><span class="muted" data-pv="${i}"></span><button data-addm="${i}">Добавить</button></div></div>`;
      }).join("");
      const calcOf = i => { const f = N.byId(res.querySelector(`[data-pf="${i}"]`).value); return { f, c: N.calc(f, res.querySelector(`[data-pg="${i}"]`).value) }; };
      const paint = i => { const { c } = calcOf(i); res.querySelector(`[data-pv="${i}"]`).textContent = c ? c.kcal + " ккал · " + fmtM(c) : "Укажи массу 1–3000 г"; };
      res.querySelectorAll("[data-pf]").forEach(s => { const i = s.dataset.pf; paint(i); s.onchange = () => { res.querySelector(`[data-pg="${i}"]`).value = N.byId(s.value).portion.g; paint(i); }; });
      res.querySelectorAll("[data-pg]").forEach(inp => inp.oninput = () => paint(inp.dataset.pg));
      res.querySelectorAll("[data-addm]").forEach(b => b.onclick = () => {
        const { f, c } = calcOf(b.dataset.addm);
        if (c) { st.food.push({ date: FW.today(), name: f.name, kcal: c.kcal, p: c.p, f: c.f, c: c.c, grams: c.grams, nid: f.id }); FW.save(); P.food(FW); }
      });
      res.querySelectorAll("[data-addk]").forEach(b => b.onclick = () => {
        const i = +b.dataset.addk, k2 = Number(res.querySelector(`[data-por="${i}"]`).value);
        st.food.push({ date: FW.today(), name: matches[i].food.name, kcal: Math.round(matches[i].food.kcal * k2) }); FW.save(); P.food(FW);
      });
      res.insertAdjacentHTML("beforeend", `<div class="cl-act wrap">${manualBtn}</div>`); bindManual();
    } catch (e) {
      stat.textContent = "Не удалось распознать (" + (e && e.message ? e.message : "ошибка") + "). Для первой загрузки модели нужен интернет. Можно повторить или найти продукт вручную.";
      const res2 = document.getElementById("pres");
      if (res2) { res2.innerHTML = `<div class="cl-act wrap"><button type="button" id="pretry">Повторить</button>${manualBtn}</div>`; bindManual(); document.getElementById("pretry").onclick = () => photoFlow(FW, file); }
    }
  }
  // ---------- идеи команды: кто что предложил и что сделано ----------
  const ST_CLASS = { ready: "ready", partial: "partial", planned: "planned", later: "later" };
  const ideasUi = { who: "", status: "" };
  // Метки идей команды — служебная информация для показа команде: видны только в режиме Pro.
  P.ideaChips = function (ids) {
    if (!window.Guide || !window.Guide.isPro()) return "";
    const I = window.Ideas;
    const chips = ids.map(id => I.byId(id)).filter(Boolean).map(i => `<a class="idea-chip" href="#/ideas/${i.id}">${window.Icons.svg("bulb", 14)} ${i.id[0] === "K" ? "Из переписки" : "Идея " + (i.who === "sanya" ? "Сани" : "Айдархана")}: ${i.chip}</a>`).join("");
    return chips ? `<div class="idea-row">${chips}</div>` : "";
  };
  P.ideasCard = function () {
    const I = window.Ideas, s = I.summary(I.forWho("sanya")), a = I.summary(I.forWho("aidarkhan"));
    return `<a class="card row-link" href="#/ideas" data-ideas-card><span class="oi">${window.Icons.svg("bulb", 22)}</span><div class="rl-tx"><b>Идеи команды</b><div class="muted">Саня: ${s.pct}% · Айдархан: ${a.pct}% реализовано</div></div><span class="pill">Открыть</span></a>`;
  };
  // Где какие метки: экран → номера идей. Карточка «Идеи команды» внизу Главной и Профиля.
  // Ставятся после отрисовки страницы (и после ответа сервера), поэтому сами страницы о метках не знают.
  const IDEA_CHIPS = { plan: ["A6", "A28"], library: ["A1", "A2", "A3"], food: ["A11", "B4"], sleep: ["A15"], tariffs: ["A25", "A26", "K6"], trainers: ["A7", "K4"], rating: ["K5"], stats: ["N1"] };
  const IDEAS_CARD_ON = ["profile"];
  function placeIdeas(app) {
    if (!window.Guide || !window.Ideas || !window.Guide.isPro()) return;
    const page = location.hash.split("/")[1] || "";
    if (IDEA_CHIPS[page] && !app.querySelector(".idea-row")) {
      const h1 = app.querySelector("h1");
      if (h1) (h1.closest(".greet, .role-head") || h1).insertAdjacentHTML("afterend", P.ideaChips(IDEA_CHIPS[page]));
    }
    if (IDEAS_CARD_ON.includes(page) && app.querySelector("h1") && !app.querySelector("[data-ideas-card]")) app.insertAdjacentHTML("beforeend", P.ideasCard());
  }
  const appEl = document.getElementById("app");
  if (appEl && typeof MutationObserver !== "undefined") new MutationObserver(() => placeIdeas(appEl)).observe(appEl, { childList: true, subtree: true });

  P.ideas = function (FW, arg) {
    const I = window.Ideas, esc = FW.esc;
    let focus = null;
    if (arg === "sanya" || arg === "aidarkhan") ideasUi.who = arg;
    else if (arg && I.byId(arg)) { focus = arg; ideasUi.who = ""; ideasUi.status = ""; }
    const card = i => `<div class="card idea st-${ST_CLASS[i.status]} ${focus === i.id ? "hl" : ""}" id="idea-${i.id}">
      <div class="row"><div><span class="who">${esc(I.PEOPLE.find(p => p.id === i.who).name)}</span> <span class="st ${i.status}">${I.STATUS_LABEL[i.status]}</span></div><span class="muted tiny">${i.id}</span></div>
      <b>${esc(i.title)}</b>
      ${i.ask ? `<p class="ask">Просьба: «${esc(i.ask)}»</p>` : ""}
      ${i.done ? `<p class="doneline">${window.Icons.svg("check", 16)}<span>Сделано: ${esc(i.done)}</span></p>` : ""}
      <p class="muted">Чего не хватает: ${esc(i.missing)}${i.when ? " · " + esc(i.when) : ""}</p>
      ${i.basedOn ? `<p class="muted tiny">Статус общий с идеей Сани ${i.basedOn.join(", ")}: одна и та же возможность оценивается одинаково.</p>` : ""}
      ${i.where ? `<a class="btn" href="${i.where}">Посмотреть</a>` : ""}</div>`;
    const person = p => { const sm = I.summary(I.forWho(p.id)); return `<div class="card person"><div class="row"><b>${esc(p.name)}</b><span class="pct">${sm.pct}%</span></div>
      <div class="xp" style="margin:8px 0"><i style="width:${sm.pct}%"></i></div><div class="muted tiny">Готово ${sm.ready} · частично ${sm.partial} · в плане и позже ${sm.notDone} из ${sm.total}</div><div class="muted tiny" style="margin-top:2px">по ${p.id === "sanya" ? "его описанию" : "его списку"}: ${sm.total} ${p.id === "sanya" ? "пунктов" : "идей"}</div></div>`; };
    FW.app.innerHTML = `<a class="back" href="#/profile">← Профиль</a><h1>Идеи команды</h1>
      <p class="muted">Что предложили Саня и Айдархан и что с этим сделано. Нажми «Посмотреть», чтобы открыть функцию.</p>
      <div class="persons">${I.PEOPLE.map(person).join("")}</div>
      <p class="muted tiny">Считаем так: готово = 1, частично = 0,5. Цифры по коду и тестам; проверка на разных телефонах впереди.</p>
      <h2>Все идеи</h2>
      <div class="chips" id="ideafilters">
        ${[["", "Все"], ["sanya", "Саня"], ["aidarkhan", "Айдархан"]].map(([v, l]) => `<button class="ghost ${ideasUi.who === v ? "on" : ""}" data-who="${v}" type="button">${l}</button>`).join("")}
        ${[["", "Любой статус"], ["ready", "Готово"], ["partial", "Частично"], ["planned", "В плане"], ["later", "Позже"]].map(([v, l]) => `<button class="ghost ${ideasUi.status === v ? "on" : ""}" data-st="${v}" type="button">${l}</button>`).join("")}</div>
      <div id="ideaslist"></div>
      <h2>Основа платформы из переписки</h2>
      <p class="muted tiny">Это не 11 идей Айдархана, а то, на чём они держатся: база, библиотека, программы, тренер, данные и подписка (его список «что должно быть в базе» из переписки 31.10). В проценты выше не входит. Если такая же идея есть у Сани, статус у них одинаковый.</p>
      ${I.FOUNDATION.map(card).join("")}
      <h2>Добавлено позже</h2>
      <p class="muted tiny">Идеи, которые появились после первых списков. В проценты выше не входят.</p>
      ${I.ADDED.map(card).join("")}`;
    const draw = () => {
      const list = I.ITEMS.filter(i => (!ideasUi.who || i.who === ideasUi.who) && (!ideasUi.status || i.status === ideasUi.status));
      document.getElementById("ideaslist").innerHTML = list.length ? list.map(card).join("") : "<div class='card'><p class='muted'>Нет идей с такими условиями.</p></div>";
      FW.app.querySelectorAll("#ideafilters [data-who]").forEach(b => b.classList.toggle("on", b.dataset.who === ideasUi.who));
      FW.app.querySelectorAll("#ideafilters [data-st]").forEach(b => b.classList.toggle("on", b.dataset.st === ideasUi.status));
    };
    draw();
    FW.app.querySelectorAll("#ideafilters [data-who]").forEach(b => b.onclick = () => { ideasUi.who = b.dataset.who; draw(); });
    FW.app.querySelectorAll("#ideafilters [data-st]").forEach(b => b.onclick = () => { ideasUi.status = b.dataset.st; draw(); });
    if (focus) { const el = document.getElementById("idea-" + focus); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); }
  };
  // ---------- справочник тренажёров ----------
  P.machines = function (FW, id) {
    const { app, esc } = FW, M = window.Machines, C = window.Catalog, ic = (n, s) => window.Icons.svg(n, s);
    const mus = list => list.map(x => C.labelOf(C.MUSCLES, x)).join(", ");
    if (id) {
      const t = M.byId(id);
      if (!t) return FW.notFound();
      const ex = t.exercise && C.byId(t.exercise);
      app.innerHTML = `<a class="back" href="#/machines">← Тренажёры</a><h1>${esc(t.title)}</h1>
        <div class="tags">${t.muscles.map(x => `<span class="tag">${esc(C.labelOf(C.MUSCLES, x))}</span>`).join("")}</div>
        <p>${esc(t.purpose)}</p>
        <div class="card"><b>Как настроить</b><ol>${t.setup.map(s => `<li>${esc(s)}</li>`).join("")}</ol></div>
        <div class="card"><b>Техника по шагам</b><ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol></div>
        <div class="card warn"><b>Безопасность</b><ul>${t.safety.map(s => `<li>${esc(s)}</li>`).join("")}</ul></div>
        <div class="card"><b>Частые ошибки</b><p class="muted" style="margin:6px 0 0">${esc(t.mistakes)}</p></div>
        ${ex ? `<a class="card row-link" href="#/x/${esc(ex.id)}"><span class="oi">${ic(ex.video ? "play" : "book", 22)}</span><div class="rl-tx"><b>Похожее упражнение: ${esc(ex.title)}</b><div class="muted">${ex.video ? "Видео и разбор техники" : "Разбор техники"}</div></div><span class="chev" aria-hidden="true">›</span></a>` : ""}
        <p class="muted tiny">Общие сведения для новичка. Настройку и технику на конкретном тренажёре проверь у тренера зала.</p>`;
      return;
    }
    const row = t => `<a class="card row-link" href="#/machines/${esc(t.id)}"><span class="oi">${ic(t.kind === "cardio" ? "activity" : "dumbbell", 22)}</span><div class="rl-tx"><b>${esc(t.title)}</b><div class="muted">${esc(mus(t.muscles))}</div></div><span class="chev" aria-hidden="true">›</span></a>`;
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Справочник тренажёров</h1>
      <p class="muted">Для чего тренажёр, какие мышцы работают, как настроить, техника по шагам и правила безопасности.</p>
      <details class="card faq"><summary>Общие правила в зале</summary><ul>${M.GENERAL.map(s => `<li>${esc(s)}</li>`).join("")}</ul></details>
      <h2>Силовые</h2>${M.MACHINES.filter(t => t.kind === "strength").map(row).join("")}
      <h2>Кардио</h2>${M.MACHINES.filter(t => t.kind === "cardio").map(row).join("")}
      <p class="muted tiny">Общие сведения для новичка. Настройку и технику на конкретном тренажёре проверь у тренера зала.</p>`;
  };

  // ---------- сон ----------
  const sleepAdvice = avg => avg == null ? "" : avg < 6 ? "В среднем меньше 6 часов: восстановление страдает. Сдвинь отбой раньше и в такие дни выбирай лёгкие тренировки."
    : avg < 7 ? "Почти норма. Взрослым обычно нужно 7–9 часов: попробуй ложиться на 30 минут раньше."
    : avg <= 9 ? "Хороший сон: мышцам хватает времени восстановиться." : "Много сна. Если при этом нет бодрости, обсуди это с врачом.";
  P.sleep = function (FW) {
    const { app, esc } = FW, st = FW.state;
    const rows = (st.sleep || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 7);
    const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.hours, 0) / rows.length * 10) / 10 : null;
    const q = ["", "плохо", "так себе", "нормально", "хорошо", "отлично"];
    app.innerHTML = `<a class="back" href="#/">← Главная</a><h1>Сон</h1>${window.Guide.tip("sleep")}<p class="muted">Запиши, сколько длился сон прошлой ночью. Если сна меньше 6 часов, совет дня предложит лёгкую тренировку.</p>
      <form id="sform" class="card"><div class="row" style="gap:8px"><div><label class="muted" for="shours">Часов</label><input id="shours" name="hours" type="number" min="0" max="14" step="0.5" value="7.5" style="width:100px"></div>
        <div style="flex:1"><label class="muted" for="sq">Как спалось</label><select id="sq" name="q" style="width:100%">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 3 ? "selected" : ""}>${n} · ${q[n]}</option>`).join("")}</select></div></div>
        <div class="status" id="serr" role="alert"></div><button class="wide" type="submit">Записать сон за сегодня</button></form>
      ${avg != null ? `<div class="card"><div class="row"><div><div class="big">${avg}</div><div class="muted">ч в среднем за ${rows.length} дн.</div></div></div><p class="muted">${esc(sleepAdvice(avg))}</p></div>` : ""}
      ${rows.map(r => `<div class="card row"><span>${esc(r.date)}</span><span><b>${r.hours}</b> ч · ${esc(q[r.quality] || "")}</span></div>`).join("")}
      <p class="muted tiny">Это дневник, а не медицинская рекомендация. Постоянные проблемы со сном стоит обсудить с врачом.</p>`;
    document.getElementById("sform").onsubmit = ev => {
      ev.preventDefault();
      const f = ev.target.elements, h = Math.round(Number(f.hours.value) * 2) / 2, qq = Math.round(Number(f.q.value));
      if (String(f.hours.value).trim() === "" || !(h >= 0 && h <= 14) || !(qq >= 1 && qq <= 5)) { document.getElementById("serr").textContent = "Часы: от 0 до 14, оценка от 1 до 5."; return; }
      FW.saveSleep(h, qq);
      P.sleep(FW);
    };
  };
})();
