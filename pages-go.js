// Пошаговая тренировка: разминка, потом по одному упражнению на экране (рабочая мышца подсвечена на теле), отметка подхода одним нажатием,
// таймер отдыха, в конце итог и вопрос «насколько тяжело». Работает поверх того же черновика, что и обычная запись (pages-stats.js),
// поэтому сохраняется в ту же статистику и уходит тренеру так же. Здесь же страница заданий от тренера.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const C = () => window.Catalog, S = () => window.Stats, ic = (n, s) => window.Icons.svg(n, s);
  const num = v => Number(String(v).replace(",", "."));
  const REST = 75;               // секунд отдыха между подходами по умолчанию
  const WARM = ["cat_cow", "leg_swings", "glute_bridge"];

  let tick = null;
  const stop = () => { if (tick) { clearInterval(tick); tick = null; } };
  const prevCleanup = P._cleanup;
  P._cleanup = () => { stop(); if (prevCleanup) prevCleanup(); };
  // Отдых живёт только на экране: ушёл со страницы — таймера нет. Конец отдыха хранится как момент времени.
  let rest = null;

  const hintParts = s => { const h = String(s.hint || "").split("×"); return { reps: h[0] || "", kg: h[1] || "" }; };

  P.go = async function (FW, a, b) {
    const { app, esc } = FW, st = FW.state, H = P._log, nav = FW.nav();
    stop();

    // Задание от тренера: берём его с сервера и превращаем в черновик.
    if (a === "assigned") {
      // Сразу после загрузки страницы сайт ещё не знает, вошёл ли человек: сначала ждём ответ сервера, иначе вошедшего выбросило бы на «войди».
      if (window.Account.state.status === "unknown") { await window.Account.refresh(); if (FW.stale(nav)) return; }
      if (window.Account.state.status !== "user") { location.replace("#/assigned"); return; }
      const r = await window.Account.assignments();
      if (FW.stale(nav)) return;
      const t = r.ok && r.data.items.find(x => String(x.id) === String(b) && x.status === "new");
      if (!t) return FW.notFound();
      if (H.hasData(st.draft)) { app.innerHTML = `<a class="back" href="#/assigned">← Задания</a><h1>Есть начатая тренировка</h1><div class="card"><p>Сначала завершите или отмените идущую тренировку «${esc(st.draft.title)}».</p><a class="btn" href="${FW.workoutHref()}">Продолжить её</a></div>`; return; }
      const d = H.blankDraft(FW);
      d.title = String(t.title).slice(0, 80); d.src = { p: "trainer", d: String(t.id) }; d.note = t.note || "";
      d.items = t.items.map(i => ({ ex: String(i.ex).slice(0, 24), name: String(i.name).slice(0, 60), sets: Array.from({ length: Math.min(10, i.sets || 3) }, (_, n) => H.newSet(FW, i.ex, n, parseInt(i.reps, 10) ? String(parseInt(i.reps, 10)) : "")) }));
      st.draft = d; FW.save(); location.replace("#/go"); return;
    }
    // Из дня программы или плана: та же подготовка, что у обычной записи.
    if (a && b) {
      const same = st.draft && st.draft.src && st.draft.src.p === a && st.draft.src.d === b;
      if (!same) {
        if (H.hasData(st.draft)) { location.replace("#/log/" + a + "/" + b); return; }
        const d = H.startDay(FW, { p: a, d: b });
        if (!d) return FW.notFound();
        st.draft = d; FW.save();
      }
      location.replace("#/go"); return;
    }
    const d = st.draft;
    if (!d || !d.items.length) { location.replace("#/log"); return; }

    const n = d.items.length, save = () => FW.save();
    let step = Number.isInteger(d.step) ? d.step : d.warm ? 0 : -1;
    step = Math.max(-1, Math.min(n, step));
    const setStep = v => { d.step = Math.max(-1, Math.min(n, v)); rest = null; save(); P.go(FW); window.scrollTo(0, 0); };
    const labels = Object.fromEntries(C().MUSCLES.map(m => [m.id, m.label]));
    const clock = () => S().fmtClock(FW.elapsed(d));
    const pct = Math.round((Math.max(0, step) / n) * 100);
    // «Назад» над шапкой ставит роутер (туда, откуда начали); переход к списку — переключение вида той же тренировки.
    const head = `<div class="go-top"><div class="go-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${Math.max(0, step)}" aria-label="Прогресс тренировки"><i style="width:${pct}%"></i></div><span class="lg-clock" id="gclock" role="timer">${clock()}</span><button type="button" class="ghost tiny-btn" id="gpause">${d.pausedAt ? "Продолжить" : "Пауза"}</button><a class="go-list" href="#/log">Списком</a></div>
      ${d.note ? `<div class="card"><span class="muted tiny">Заметка тренера</span><p style="margin:4px 0 0">${esc(d.note)}</p></div>` : ""}`;
    const keepClock = () => {
      const el = document.getElementById("gclock"), pb = document.getElementById("gpause");
      const paint = () => { el.textContent = clock(); el.classList.toggle("paused", !!d.pausedAt); if (pb) pb.textContent = d.pausedAt ? "Продолжить" : "Пауза"; };
      if (pb) pb.onclick = () => { FW.togglePause(d); paint(); };
      if (el) { paint(); tick = setInterval(() => { if (!el.isConnected) { stop(); return; } paint(); tickRest(); }, 1000); }
    };

    // ---- разминка ----
    if (step === -1) {
      const items = WARM.map(id => C().byId(id)).filter(Boolean);
      app.innerHTML = head + `<h1>Разминка, 5 минут</h1>
        <p class="muted">Холодные мышцы и суставы травмируются чаще. Пройди три движения и сделай 1–2 лёгких подхода первого упражнения с малым весом.</p>
        ${items.map(e => `<a class="card row-link" href="#/x/${esc(e.id)}"><span class="oi">${ic("activity", 22)}</span><div class="rl-tx"><b>${esc(e.title)}</b><div class="muted">${esc(e.dose || e.summary || "")}</div></div><span class="chev" aria-hidden="true">›</span></a>`).join("")}
        <div class="cl-act wrap"><button type="button" id="gwarm">Разминка сделана</button><button type="button" class="ghost" id="gskipwarm">Пропустить</button></div>`;
      document.getElementById("gwarm").onclick = () => { d.warm = true; setStep(0); };
      document.getElementById("gskipwarm").onclick = () => { d.warm = true; setStep(0); };
      keepClock(); return;
    }

    // ---- итог ----
    if (step >= n) {
      const v = S().volume(H.parsed(d)), min = Math.max(1, Math.min(600, Math.round(FW.elapsed(d) / 60)));
      app.innerHTML = head + `<h1>Готово</h1>
        <div class="kpis kpis3"><div class="card kpi"><div class="kv">${v.sets}</div><div class="kl">Подходов</div></div><div class="card kpi"><div class="kv">${esc(S().fmtKg(v.tonnage))}</div><div class="kl">Поднято</div></div><div class="card kpi"><div class="kv">${min} мин</div><div class="kl">По таймеру</div></div></div>
        <div class="card"><label for="gmin" class="muted">Сколько минут заняла тренировка?</label><input id="gmin" type="number" inputmode="numeric" min="1" max="600" value="${min}" style="width:120px">
          <div class="rpe"><span class="muted">Насколько тяжело было?</span><div class="chips" id="grpe" role="group" aria-label="Тяжесть тренировки">${[[4, "Легко"], [7, "Нормально"], [9, "Тяжело"], [10, "На пределе"]].map(([x, l]) => `<button type="button" class="ghost" data-rpe="${x}" aria-pressed="false">${l}</button>`).join("")}</div><p class="muted tiny">Нужно для цели на следующий раз. Можно пропустить.</p></div>
          <div class="status" id="gerr" role="alert"></div><div id="gfin"></div><div class="cl-act wrap"><button type="button" id="gsave">Сохранить тренировку</button><button type="button" class="ghost" id="gback">Назад</button></div></div>`;
      let rpe = null;
      document.getElementById("grpe").onclick = ev => { const x = ev.target.closest && ev.target.closest("[data-rpe]"); if (!x) return; rpe = rpe === Number(x.dataset.rpe) ? null : Number(x.dataset.rpe); document.querySelectorAll("#grpe [data-rpe]").forEach(y => { const on = Number(y.dataset.rpe) === rpe; y.classList.toggle("on", on); y.setAttribute("aria-pressed", String(on)); }); };
      document.getElementById("gback").onclick = () => setStep(n - 1);
      document.getElementById("gsave").onclick = () => {
        const m = Math.round(num(document.getElementById("gmin").value));
        if (!(m >= 1 && m <= 600)) { document.getElementById("gerr").textContent = "Минуты: от 1 до 600."; return; }
        const s = FW.finishSession(d, m, rpe);
        if (!s) { H.emptyFinish(FW, d, document.getElementById("gfin"), () => P.go(FW)); return; }
        if (d.src && d.src.p === "trainer" && window.Account.assignmentDone) window.Account.assignmentDone(d.src.d, s.id);
        FW.go("#/session/" + s.id + "/new");
      };
      keepClock(); return;
    }

    // ---- упражнение ----
    const it = d.items[step], e = C().byId(it.ex), muscle = e && e.muscles[0];
    const view = muscle && window.Body.musclesIn("front").includes(muscle) ? "front" : "back";
    const feel = muscle && C().FEEL[muscle];
    const cur = it.sets.findIndex(s => !s.done), allDone = cur === -1;
    const nextName = step + 1 < n ? d.items[step + 1].name : "";
    const row = (s, si) => `<div class="lg-set go-set ${s.done ? "done" : si === cur ? "cur" : ""}"><span class="lg-n">${s.done ? ic("check", 16) : si + 1}</span>
      <input inputmode="numeric" pattern="[0-9]*" maxlength="4" data-s="${si}" data-f="reps" value="${esc(s.reps)}" placeholder="${esc(hintParts(s).reps || "—")}" aria-label="Повторы, подход ${si + 1}">
      <input inputmode="decimal" maxlength="6" data-s="${si}" data-f="kg" value="${esc(s.kg)}" placeholder="${esc(hintParts(s).kg || "0")}" aria-label="Вес в кг, подход ${si + 1}">
      <span></span></div>`;
    app.innerHTML = head + `<p class="muted tiny" style="margin:6px 0 0">Упражнение ${step + 1} из ${n}</p>
      <div class="go-ex"><div class="go-fig" aria-hidden="true">${muscle ? window.Body.svg(view, muscle, labels, { compact: true }) : ""}</div>
        <div><h1 style="margin-top:0">${esc(it.name)}</h1><div class="muted">${esc(((e && e.muscles) || []).map(m => labels[m]).join(", "))}</div>${H.goalLine(FW, it.ex)}
          <p style="margin:8px 0 0">${e ? `<a href="#/x/${esc(e.id)}">Как выполнять${e.video ? ", видео" : ""}</a>` : ""}</p></div></div>
      ${feel ? `<details class="card"><summary><b>Где почувствуешь: ${esc(labels[muscle].toLowerCase())}</b></summary><p style="margin:8px 0 0">${esc(feel.feel)}</p></details>` : ""}
      <div class="card"><div class="lg-head"><span>№</span><span>Повторы</span><span>Вес, кг</span><span></span></div><div id="gsets">${it.sets.map(row).join("")}</div>
        <div id="grest"></div><div class="status" id="gerr" role="alert"></div>
        <div class="cl-act wrap">${allDone ? `<button type="button" id="gnext">${nextName ? "Дальше: " + esc(nextName) : "К итогу"}</button>` : `<button type="button" id="gdone">Подход ${cur + 1} сделан</button>`}
          <button type="button" class="ghost" id="gadd">+ Подход</button><button type="button" class="ghost" id="gskip">Пропустить упражнение</button><button type="button" class="ghost" id="gstop">Закончить тренировку</button></div></div>
      <p class="center">${step > 0 ? `<button type="button" class="ghost tiny-btn" id="gprev">← Предыдущее</button>` : ""}</p>`;

    document.getElementById("gsets").oninput = ev => {
      const t = ev.target; if (!t.dataset || !t.dataset.f) return;
      let v = t.value.replace(/[^0-9.,]/g, "");
      if (t.dataset.f === "reps") v = v.replace(/[.,].*/, ""); else v = v.replace(/([.,]).*?[.,].*/, "$1").replace(/^([0-9]*[.,][0-9]).*$/, "$1");
      if (v !== t.value) t.value = v;
      it.sets[+t.dataset.s][t.dataset.f] = v; save();
    };
    const done = document.getElementById("gdone");
    if (done) done.onclick = () => {
      const s = it.sets[cur], h = hintParts(s);
      // Одно нажатие: если поля пустые, берём подсказку (прошлый раз или план).
      if (!String(s.reps).trim() && h.reps) s.reps = h.reps;
      if (!String(s.kg).trim() && h.kg) s.kg = h.kg;
      if (!(num(s.reps) > 0)) { document.getElementById("gerr").textContent = "Впиши, сколько повторений ты сделал."; const f = document.querySelector('#gsets input[data-f="reps"][data-s="' + cur + '"]'); if (f) f.focus(); return; }
      s.done = true;
      const last = it.sets.every(x => x.done);
      rest = last ? null : { until: Date.now() + REST * 1000 };
      // Следующий подход начинается с тех же значений, что и этот.
      const nx = it.sets.find(x => !x.done); if (nx && !nx.hint) nx.hint = s.reps + "×" + s.kg;
      save(); P.go(FW);
    };
    const nextBtn = document.getElementById("gnext"); if (nextBtn) nextBtn.onclick = () => setStep(step + 1);
    document.getElementById("gadd").onclick = () => { const prev = it.sets[it.sets.length - 1]; if (it.sets.length < 30) it.sets.push({ reps: "", kg: "", hint: prev && (prev.reps || prev.kg) ? (prev.reps || "") + "×" + (prev.kg || "") : "", done: false }); save(); P.go(FW); };
    document.getElementById("gskip").onclick = () => setStep(step + 1);
    document.getElementById("gstop").onclick = () => setStep(n);
    const prev = document.getElementById("gprev"); if (prev) prev.onclick = () => setStep(step - 1);
    drawRest(); keepClock();
  };

  // Таймер отдыха: показывается под подходами, пока не вышел срок или не нажали «Пропустить».
  function drawRest() {
    const box = document.getElementById("grest"); if (!box) return;
    if (!rest || rest.until <= Date.now()) { rest = null; box.innerHTML = ""; return; }
    const left = Math.max(0, Math.round((rest.until - Date.now()) / 1000));
    if (!box.firstChild) {
      box.innerHTML = `<div class="go-rest" role="timer" aria-live="off"><span>Отдых</span><b id="grtime"></b><button type="button" class="ghost tiny-btn" id="gplus">+15 с</button><button type="button" class="ghost tiny-btn" id="gnorest">Пропустить</button></div>`;
      document.getElementById("gplus").onclick = () => { if (rest) { rest.until += 15000; tickRest(); } };
      document.getElementById("gnorest").onclick = () => { rest = null; drawRest(); };
    }
    document.getElementById("grtime").textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  }
  function tickRest() {
    const box = document.getElementById("grest"); if (!box) return;
    if (rest && rest.until <= Date.now()) { rest = null; box.innerHTML = ""; try { window.FX && window.FX.toast && window.FX.toast("Отдых закончен, следующий подход", "bolt"); } catch (e) { /* звук и подсказка необязательны */ } return; }
    drawRest();
  }

  // ---------- задания от тренера ----------
  P.assigned = async function (FW) {
    const { app, esc } = FW, nav = FW.nav();
    if (window.Account.state.status === "unknown") { app.innerHTML = '<div class="card"><p class="muted">Загружаю…</p></div>'; await window.Account.refresh(); if (FW.stale(nav)) return; }
    if (window.Account.state.status !== "user") { app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Задания от тренера</h1><div class="card"><p>Чтобы получать задания, войди в аккаунт и выбери тренера.</p><a class="btn" href="#/account">Войти</a></div>`; return; }
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Задания от тренера</h1><p class="muted">Загружаю…</p>`;
    const r = await window.Account.assignments();
    if (FW.stale(nav)) return;
    if (!r.ok) { app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Задания от тренера</h1><div class="card"><p class="muted">${esc((r.data && r.data.error) || r.error || "Не удалось загрузить")}</p></div>`; return; }
    const list = r.data.items;
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Задания от тренера</h1>
      ${list.length ? list.map(t => `<div class="card asg ${t.status}"><div class="row"><b>${esc(t.title)}</b><span class="pill">${t.status === "done" ? "Выполнено" : "Новое"}</span></div>
        <div class="muted tiny">${esc(t.trainer || "Тренер")}</div>${t.note ? `<p style="margin:6px 0">${esc(t.note)}</p>` : ""}
        <ul class="asg-items">${t.items.map(i => `<li>${esc(i.name)}: ${i.sets} × ${esc(i.reps)}</li>`).join("")}</ul>
        ${t.status === "new" ? `<a class="btn" href="#/go/assigned/${t.id}">Начать по шагам</a>` : ""}</div>`).join("") : `<div class="card"><p class="muted" style="margin:0">Пока заданий нет. Когда тренер назначит тренировку, она появится здесь и на главной.</p></div>`}`;
  };

  // ---------- таймер «Табата» ----------
  // Работа и отдых по кругу. Время считается по часам (метки времени), а не по числу срабатываний, поэтому не уплывает; пауза в счёт не входит.
  // Программа подсказывает, что делать в каждом раунде (tabata.js: PROGRAMS, EX, view, cues). Голос — записанные фразы (voice.js),
  // а если их нет, тот же текст говорит синтез речи телефона. Музыка — music.js.
  let tbTimer = null, tbLock = null;
  const speech = () => (window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null);
  const tbStop = () => {
    if (tbTimer) { clearInterval(tbTimer); tbTimer = null; }
    if (tbLock && tbLock.release) { try { tbLock.release(); } catch (e) { /* экран и так погаснет */ } }
    tbLock = null;
    try { if (window.Music) window.Music.stop(); } catch (e) { /* без музыки тоже работает */ }
    try { if (window.Voice) window.Voice.stop(); } catch (e) { /* без записанного голоса */ }
    try { const sp = speech(); if (sp) sp.cancel(); } catch (e) { /* без голоса тоже работает */ }
  };
  const prevCleanupTb = P._cleanup;
  P._cleanup = () => { tbStop(); if (prevCleanupTb) prevCleanupTb(); };

  P.tabata = function (FW) {
    const { app, esc } = FW, T = window.Tabata, fx = window.FX, M = window.Music, V = window.Voice, ls = window.localStorage;
    tbStop();
    const limits = (FW.state.me && Array.isArray(FW.state.me.limits)) ? FW.state.me.limits : [];
    let st = T.load(ls), au = T.loadAudio(ls), progId = T.loadProgram(ls), run = null;
    // Человек ещё не выбирал программу: берём первую, в которой ничего не противопоказано его ограничениями из анкеты.
    try { if (ls.getItem(T.PROGRAM_KEY) === null) progId = T.safeDefault(limits, C().byId); } catch (e) { /* без памяти — «Всё тело» */ }
    const limLabel = id => ((C().LIMITS || []).find(l => l.id === id) || { label: id }).label.toLowerCase();
    const FIELDS = [["work", "Работа", "сек"], ["rest", "Отдых", "сек"], ["rounds", "Раундов", ""], ["prep", "Подготовка", "сек"]];
    const PHASE = { prep: "Подготовка", work: "Работа", rest: "Отдых", done: "Готово" };
    const labels = Object.fromEntries(C().MUSCLES.map(m => [m.id, m.label]));
    const prog = () => T.programById(progId);
    const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);
    const canSpeak = () => !!speech(), canMusic = () => !!(M && M.supported());
    const fxBeep = name => { try { if (fx) fx.play(name); } catch (e) { /* звук необязателен */ } };
    const duck = on => { try { if (M) M.duck(on); } catch (e) { /* без музыки */ } };
    const exInfo = id => { const e = T.EX[id] || {}, c = C().byId(id); return { id, name: e.name || (c && c.title) || id, setup: e.setup || "", cue: e.cue || "", easier: e.easier || "", muscles: (c && c.muscles) || [] }; };
    // Фигура тела с рабочими мышцами упражнения (как в пошаговой тренировке).
    const fig = (id, dim) => {
      const x = exInfo(id), m = x.muscles[0];
      if (!m) return "";
      const view = window.Body.musclesIn("front").includes(m) ? "front" : "back";
      return `<div class="go-fig tb-fig${dim ? " dim" : ""}" aria-hidden="true">${window.Body.svg(view, x.muscles, labels, { compact: true })}</div>`;
    };
    const muscleLine = id => esc(exInfo(id).muscles.map(m => labels[m] || m).join(", "));

    // ---- голос: фразы по ключам (tabata.js PHRASES). Записанный набор, если он есть, иначе синтез речи телефона тем же текстом.
    function sayText(text, interrupt) {
      const sp = speech();
      if (!sp || !text) return false;
      try {
        if (interrupt) sp.cancel();
        const u = new window.SpeechSynthesisUtterance(text);
        u.lang = "ru-RU"; u.rate = 1; u.pitch = 1.05;
        const v = T.pickVoice(sp.getVoices ? sp.getVoices() : [], au.voiceURI);
        if (v) u.voice = v;
        u.onstart = () => duck(true);
        u.onend = u.onerror = () => duck(false);
        sp.speak(u);
        return true;
      } catch (e) { return false; }
    }
    // Голос, который звучит сейчас. Выбор человека (au.voiceSet) не трогаем: список записанных голосов может прийти позже,
    // а если выбранного в нём нет, звучит женский (или первый), без записанных — голос телефона.
    const vset = () => {
      const sets = V ? V.sets() : [];
      if (au.voiceSet === "phone" || !sets.length) return "phone";
      return sets.some(s => s.id === au.voiceSet) ? au.voiceSet : (sets.find(s => s.id === "female") || sets[0]).id;
    };
    const recorded = () => vset() !== "phone" && !!V && V.has(vset());
    function speak(keys, interrupt, force) {
      if ((!au.voice && !force) || !keys || !keys.length) return;
      if (recorded()) {
        try { const sp = speech(); if (interrupt && sp) sp.cancel(); } catch (e) { /* без синтеза */ }
        V.play(vset(), keys, { interrupt, onStart: () => duck(true), onEnd: () => duck(false), fallback: k => sayText(T.PHRASES[k]) });
        return;
      }
      keys.forEach((k, i) => sayText(T.PHRASES[k], interrupt && i === 0));
    }
    const music = (fn, ...args) => { if (!au.music || !canMusic()) return; try { M[fn](...args); } catch (e) { /* без музыки тоже работает */ } };
    // Трек программы скачивается заранее, пока человек смотрит настройки, чтобы на «Старт» музыка пошла сразу.
    const preloadMusic = () => { if (au.music && canMusic() && M.preload) { try { M.preload(progId); } catch (e) { /* скачается при старте */ } } };
    // Фразы программы подгружаются заранее, чтобы на старте не было задержки.
    function preloadVoice() {
      if (!recorded()) return;
      const p = prog(), keys = ["prep", "go", "rest", "halfway", "last_round", "count_3", "count_2", "count_1", "pause", "resume", "done", "cooldown", "ten_left", "push_last", "motivate_1", "motivate_2", "motivate_3", "motivate_4"];
      if (p) Array.from(new Set(p.rounds)).forEach(id => keys.push("prep_" + id, "work_" + id, "next_" + id, "cue_" + id));
      try { V.preload(vset(), keys.filter(k => T.PHRASES[k])); } catch (e) { /* подгрузится при проигрывании */ }
    }

    // ---- настройки
    function drawSettings() {
      tbStop(); run = null;
      const chip = (id, title) => `<button type="button" class="ghost ${progId === id ? "on" : ""}" data-prog="${id}" role="radio" aria-checked="${progId === id}">${esc(title)}</button>`;
      app.innerHTML = `<h1>Табата</h1><p class="muted">Выбери программу: на экране и в наушниках будет, что делать.</p>
        <div class="card tb-prog"><b class="hd">Программа</b><div class="chips" role="radiogroup" aria-label="Программа">${T.PROGRAMS.map(p => chip(p.id, p.title)).join("")}${chip("", "Просто таймер")}</div><div id="tbprog"></div></div>
        <div class="card tb-set" id="tbset">${FIELDS.map(([k, name, unit]) => `<div class="tb-row"><label for="tb-${k}">${name}${unit ? ", " + unit : ""}</label>
          <div class="tb-step"><button type="button" class="ghost" data-tb="${k}:-1" aria-label="${name}: меньше">−</button><input id="tb-${k}" data-tbin="${k}" type="number" inputmode="numeric" min="${T.LIMITS[k][0]}" max="${T.LIMITS[k][1]}" value="${st[k]}"><button type="button" class="ghost" data-tb="${k}:1" aria-label="${name}: больше">+</button></div></div>`).join("")}</div>
        <div class="card tb-sum" id="tbsum" aria-live="polite"></div>
        <div class="card tb-audio" id="tbaudio">
          <div class="tb-tip"><span class="tb-tip-ic">${window.Icons.svg("headphones", 26)}</span><p>Лучше запускать в наушниках: голос назовёт упражнение, подскажет технику, когда работать и когда отдыхать, и посчитает «три, два, один», а музыка задаст темп. Если звука нет, выключи беззвучный режим телефона.</p></div>
          <div id="tbaudiorows"></div>
        </div>
        <button type="button" class="wide" id="tbstart"></button>
        <p class="muted tiny">Сначала разомнись 2–3 минуты. Экран во время таймера не гаснет, если телефон это позволяет. Это таймер: тренировка в статистику не записывается.</p>`;
      paintProgram(); paintSum(); paintAudio();
      app.querySelectorAll("[data-prog]").forEach(b => b.onclick = () => {
        progId = b.dataset.prog; T.saveProgram(ls, progId);
        app.querySelectorAll("[data-prog]").forEach(x => { const on = x.dataset.prog === progId; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
        paintProgram(); paintSum(); paintAudio(); preloadMusic();
      });
      app.querySelectorAll("[data-tb]").forEach(b => b.onclick = () => { const [k, d] = b.dataset.tb.split(":"); st = T.bump(st, k, Number(d)); T.save(ls, st); app.querySelector(`[data-tbin="${k}"]`).value = st[k]; paintProgram(); paintSum(); });
      app.querySelectorAll("[data-tbin]").forEach(i => {
        i.oninput = () => { const k = i.dataset.tbin; if (i.value === "") return; st = Object.assign({}, st, { [k]: T.clamp(k, i.value) }); T.save(ls, st); paintProgram(); paintSum(); };
        i.onchange = () => { i.value = st[i.dataset.tbin]; };
      });
      document.getElementById("tbstart").onclick = start;
      // Список голосов телефона и записанные наборы могут прийти позже.
      const sp = speech();
      if (sp && "onvoiceschanged" in sp) sp.onvoiceschanged = () => { if (document.getElementById("tbaudiorows") && !run) paintAudio(); };
      if (V) V.load().then(() => { if (document.getElementById("tbaudiorows") && !run) paintAudio(); });
      if (M && M.load) M.load().then(() => { if (document.getElementById("tbaudiorows") && !run) { paintAudio(); preloadMusic(); } });
    }
    // Что будет в программе: упражнения по раундам с мышцами и ссылкой на технику.
    function paintProgram() {
      const box = document.getElementById("tbprog");
      if (!box) return;
      const p = prog();
      if (!p) { box.innerHTML = `<p class="muted" style="margin:8px 0 0">Только таймер: работа и отдых по кругу, упражнение выбираешь сам.</p>`; return; }
      const rounds = {};
      for (let r = 1; r <= st.rounds; r++) { const id = T.exAt(p, r); (rounds[id] = rounds[id] || []).push(r); }
      const badges = (p.noJumps ? `<span class="pill">Без прыжков</span>` : "") + (p.needs ? `<span class="pill">${esc(p.needs)}</span>` : "") + (p.level ? `<span class="pill">${esc(p.level)}</span>` : "");
      const bad = T.conflicts(p, limits, C().byId), badOf = id => (bad.find(b => b.id === id) || { reasons: [] }).reasons;
      const list = Object.keys(rounds).map(id => { const x = exInfo(id), rs = rounds[id], why = badOf(id);
        return `<a class="card row-link tb-exrow${why.length ? " warn" : ""}" href="#/x/${esc(id)}"><span class="oi">${ic(why.length ? "alert" : "activity", 22)}</span><div class="rl-tx"><b>${esc(x.name)}</b><div class="muted">${rs.length === 1 ? "Раунд " + rs[0] : "Раунды " + rs.join(", ").replace(/, (\d+)$/, " и $1")} · ${muscleLine(id)}</div>${why.length ? `<div class="tb-warn-line">Не советуют при ограничении: ${esc(why.map(limLabel).join(", "))}. Делай вариант полегче или выбери другую программу.</div>` : ""}</div><span class="chev" aria-hidden="true">›</span></a>`; }).join("");
      const safe = T.PROGRAMS.filter(q => !T.conflicts(q, limits, C().byId).length).map(q => "«" + q.title + "»");
      const warn = bad.length ? `<div class="card warn tb-limits"><b>Учитываем твои ограничения из анкеты</b><p class="muted" style="margin:6px 0 0">В этой программе есть упражнения, которые при них не советуют.${safe.length ? " Подходят без оговорок: " + esc(safe.join(", ")) + "." : ""} При боли остановись и посоветуйся с врачом.</p></div>` : "";
      const tail = st.rounds > p.rounds.length ? `<p class="muted tiny">Раундов больше ${p.rounds.length}: упражнения пойдут по кругу.</p>` : st.rounds < p.rounds.length ? `<p class="muted tiny">Раундов меньше ${p.rounds.length}: последние упражнения не войдут.</p>` : "";
      box.innerHTML = `<p style="margin:8px 0">${esc(p.description)}</p><div class="tags">${badges}</div>${warn}<div class="tb-exlist">${list}</div>${tail}<p class="muted tiny">Нажми на упражнение, чтобы посмотреть технику.</p>`;
    }
    function paintSum() {
      const p = T.plan(st), box = document.getElementById("tbsum"), btn = document.getElementById("tbstart"), pr = prog();
      if (!box) return;
      const classic = ["work", "rest", "rounds", "prep"].some(k => st[k] !== T.DEFAULT[k]);
      box.innerHTML = `<div class="tb-total"><span class="muted">Всего</span><b>${T.fmt(p.total)}</b></div>
        <div class="muted tiny">Работа ${T.fmt(p.workTotal)} · отдых ${T.fmt(p.restTotal)}${st.prep ? " · подготовка " + T.fmt(st.prep) : ""} · ${st.rounds} ${plural(st.rounds, "раунд", "раунда", "раундов")}</div>
        ${classic ? `<button type="button" class="ghost tiny-btn" id="tbclassic">Классика 20/10 × 8</button>` : ""}`;
      const cl = document.getElementById("tbclassic");
      if (cl) cl.onclick = () => { st = T.clean(T.DEFAULT); T.save(ls, st); FIELDS.forEach(([k]) => { const i = app.querySelector(`[data-tbin="${k}"]`); if (i) i.value = st[k]; }); paintProgram(); paintSum(); };
      if (btn) btn.textContent = "Старт" + (pr ? " · " + pr.title : "") + " · " + T.fmt(p.total);
    }
    function paintAudio() {
      const box = document.getElementById("tbaudiorows");
      if (!box) return;
      const sp = speech(), sets = V ? V.sets() : [];
      const on = vset();
      const ru = sp && sp.getVoices ? sp.getVoices().filter(v => /^ru/i.test(v.lang || "")) : [], cur = sp ? T.pickVoice(sp.getVoices ? sp.getVoices() : [], au.voiceURI) : null;
      const voiceOk = canSpeak() || sets.length > 0, trk = canMusic() && M.credit ? M.credit(progId) : null;
      const row = (k, icon, title, sub, ok) => `<button type="button" class="opt-row ${au[k] && ok ? "on" : ""}" data-au="${k}" role="switch" aria-checked="${!!(au[k] && ok)}" ${ok ? "" : "disabled"}><span class="oi">${window.Icons.svg(icon, 20)}</span><span class="ot"><b>${title}</b><small>${sub}</small></span><span class="sw" aria-hidden="true"><i></i></span></button>`;
      const setChips = sets.length ? `<div class="chips tb-voices" role="radiogroup" aria-label="Голос">${sets.map(s => `<button type="button" class="ghost ${on === s.id ? "on" : ""}" data-vset="${esc(s.id)}" role="radio" aria-checked="${on === s.id}">${esc(s.label || s.id)}</button>`).join("")}${canSpeak() ? `<button type="button" class="ghost ${on === "phone" ? "on" : ""}" data-vset="phone" role="radio" aria-checked="${on === "phone"}">Голос телефона</button>` : ""}</div>` : "";
      const phoneSel = canSpeak() && (!sets.length || on === "phone") ? `<div class="tb-voice"><label for="tbvoice" class="muted tiny">Голос</label><select id="tbvoice">${ru.length ? ru.map(v => `<option value="${esc(v.voiceURI)}" ${cur && cur.voiceURI === v.voiceURI ? "selected" : ""}>${esc(v.name)}</option>`).join("") : '<option value="">Голос телефона</option>'}</select></div>` : "";
      const setDesc = sets.length && on !== "phone" ? `<p class="muted tiny" style="margin:0 4px">${esc((sets.find(s => s.id === on) || {}).desc || "")}</p>` : "";
      box.innerHTML = row("voice", "chat", "Голос тренера", voiceOk ? "Называет упражнение, подсказывает технику и смену работы и отдыха, считает последние секунды" : "Этот браузер не умеет говорить: останутся звуковые сигналы", voiceOk)
        + (voiceOk ? `${setChips}${setDesc}${phoneSel}<div class="tb-voice"><button type="button" class="ghost tiny-btn" id="tbtry">Проверить голос</button></div>` : "")
        + row("music", "volume", "Музыка", !canMusic() ? "Этот браузер не умеет играть музыку" : trk ? `${esc(trk.style || "Трек")} под программу: «${esc(trk.title)}», ${esc(trk.artist)}. На отдыхе музыка тише` : "Трек под программу, на отдыхе музыка тише", canMusic());
      box.querySelectorAll("[data-au]").forEach(b => b.onclick = () => { const k = b.dataset.au; au = Object.assign({}, au, { [k]: !au[k] }); T.saveAudio(ls, au); paintAudio(); if (k === "music") preloadMusic(); });
      box.querySelectorAll("[data-vset]").forEach(b => b.onclick = () => { au = Object.assign({}, au, { voiceSet: b.dataset.vset }); T.saveAudio(ls, au); paintAudio(); });
      const sel = document.getElementById("tbvoice");
      if (sel) sel.onchange = () => { au = Object.assign({}, au, { voiceURI: sel.value }); T.saveAudio(ls, au); };
      const tr = document.getElementById("tbtry");
      if (tr) tr.onclick = () => speak(["voice_test"], true, true);
    }

    // ---- ход таймера
    function start() {
      const plan = T.plan(st);
      run = { plan, startedAt: Date.now(), pausedAt: null, pausedMs: 0, idx: -1, beep: -1, mid: [], fired: {}, motivate: 0 };
      try { if (V) V.stop(); const sp = speech(); if (sp) sp.cancel(); } catch (e) { /* без голоса */ }
      try { if (window.navigator && window.navigator.wakeLock) { const mine = run; window.navigator.wakeLock.request("screen").then(l => {
        // Блокировку дали позже, чем человек ушёл с таймера или сбросил его: сразу отпускаем, иначе экран не гаснет.
        if (run !== mine || !tbTimer) { try { l.release(); } catch (e) { /* экран и так погаснет */ } } else tbLock = l;
      }, () => {}); } } catch (e) { /* без блокировки экрана тоже работает */ }
      preloadVoice();
      app.innerHTML = `<h1 class="visually-hidden">Табата</h1><div class="card tb-run" id="tbrun" data-phase="prep">
        <div class="tb-head"><div class="tb-phase" id="tbphase" aria-live="polite"></div><div class="tb-round muted" id="tbround"></div></div>
        <div class="tb-ex" id="tbex" aria-live="polite"></div>
        <div class="tb-clock" id="tbclock" role="timer" aria-label="Осталось в этом отрезке"></div>
        <div class="tb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Весь таймер" id="tbbar"><i></i></div>
        <div class="muted tiny tb-left" id="tbleft"></div><div class="tb-next" id="tbnext"></div></div>
        <div class="cl-act wrap"><button type="button" id="tbpause">Пауза</button><button type="button" class="ghost" id="tbreset">Сбросить</button></div>`;
      document.getElementById("tbpause").onclick = togglePause;
      document.getElementById("tbreset").onclick = () => { fxBeep("tap"); drawSettings(); };
      music("start", plan.segs.length ? plan.segs[0].type : "work", progId);
      tick();
      tbTimer = setInterval(tick, 200);
    }
    const elapsed = () => { const now = Date.now(); return Math.max(0, (now - run.startedAt - run.pausedMs - (run.pausedAt ? now - run.pausedAt : 0)) / 1000); };
    function togglePause() {
      if (!run || run.done) return;
      if (run.pausedAt) { run.pausedMs += Date.now() - run.pausedAt; run.pausedAt = null; music("resume"); speak(["resume"], true); }
      else { run.pausedAt = Date.now(); music("pause"); speak(["pause"], true); }
      document.getElementById("tbpause").textContent = run.pausedAt ? "Продолжить" : "Пауза";
      document.getElementById("tbrun").classList.toggle("paused", !!run.pausedAt);
      tick();
    }
    // Что показать в отрезке: упражнение сейчас (работа), первое (подготовка), следующее (отдых), итог (конец).
    function paintEx(a) {
      const box = document.getElementById("tbex"), nx = document.getElementById("tbnext"), p = prog(), v = T.view(a, p);
      if (!box || !v) return;
      if (!p) {
        box.innerHTML = `<p class="tb-hint">${a.done ? "Тренировка закончена." : a.type === "prep" ? "Встань в исходное положение." : a.type === "work" ? "В полную силу до сигнала." : "Дыши глубже и готовься."}</p>`;
        nx.innerHTML = a.type === "work" && a.rounds > 1 && a.round === a.rounds ? "<b>Последний раунд!</b>" : "";
        return;
      }
      if (v.type === "done") {
        box.innerHTML = `<div class="tb-done"><b>Сделано</b><div class="tb-sumlist">${v.summary.map(s => `<a class="pill" href="#/x/${esc(s.id)}">${esc(s.name)} ×${s.count}</a>`).join("")}</div>
          <p class="muted" style="margin:10px 0 6px">${esc(T.PHRASES.cooldown)}</p><a class="btn ghost-btn" href="#/p/stretch">Растяжка после тренировки</a></div>`;
        nx.innerHTML = "";
        return;
      }
      const x = exInfo(v.ex);
      if (v.type === "work") {
        box.innerHTML = `<div class="go-ex tb-exbox">${fig(v.ex)}<div><b class="tb-exname">${esc(x.name)}</b><div class="muted tiny">${muscleLine(v.ex)}</div>
          <p class="tb-cue">${esc(x.cue)}</p>${x.easier ? `<p class="muted tiny tb-easy">Легче: ${esc(x.easier)}</p>` : ""}</div></div>`;
        nx.innerHTML = v.next === null ? "<b>Последний раунд!</b>" : `Дальше: <b>${esc(exInfo(v.next).name)}</b>`;
      } else {
        box.innerHTML = `<div class="go-ex tb-exbox">${fig(v.ex, v.type === "rest")}<div><small class="muted">${esc(v.label)}</small><b class="tb-exname">${esc(x.name)}</b><div class="muted tiny">${muscleLine(v.ex)}</div>
          ${x.setup ? `<p class="tb-setup"><b>${esc(x.setup)}</b></p>` : ""}${v.type === "prep" ? `<p class="tb-cue">${esc(x.cue)}</p>` : ""}${x.easier ? `<p class="muted tiny tb-easy">Легче: ${esc(x.easier)}</p>` : ""}</div></div>`;
        nx.innerHTML = "";
      }
    }
    function tick() {
      const box = document.getElementById("tbrun");
      if (!run || !box) { tbStop(); return; }
      const a = T.at(run.plan, elapsed()), voice = au.voice && (canSpeak() || recorded()), p = prog();
      // смена отрезка: экран, музыка, голос (или сигнал без голоса)
      if (a.idx !== run.idx) {
        run.idx = a.idx; run.beep = -1; run.fired = {};
        run.mid = T.workCues(a, p, run.motivate);
        paintEx(a);
        if (a.done) { music("finish"); if (!voice) fxBeep("done"); if (fx && fx.vibrate) fx.vibrate([60, 60, 120]); }
        else { music("setPhase", a.type); if (!voice) fxBeep(a.type === "work" ? "go" : a.type === "rest" ? "rest" : "tap"); if (fx && fx.vibrate && a.type !== "prep") fx.vibrate(a.type === "work" ? 80 : 40); }
        speak(T.cues(a, p), true);
      }
      // внутри работы: подсказка по технике и подбадривание в своё время
      if (!a.done && !run.pausedAt && run.mid.length) {
        const inSeg = a.dur - a.left;
        run.mid.forEach((m, i) => { if (!run.fired[i] && inSeg >= m.at) { run.fired[i] = true; if (m.motivate) run.motivate++; speak([m.key], false); } });
      }
      // последние три секунды отрезка: голос «три, два, один» или короткие щелчки (в коротких отрезках — щелчки)
      const sec = Math.ceil(a.left - 1e-9);
      if (!a.done && !run.pausedAt && sec <= 3 && sec >= 1 && sec !== run.beep && a.dur > 3) { run.beep = sec; if (voice && a.dur >= 8) speak([T.COUNT_KEYS[sec]], false); else fxBeep("tick"); }
      box.dataset.phase = a.type;
      document.getElementById("tbphase").textContent = PHASE[a.type];
      document.getElementById("tbclock").textContent = a.done ? "0" : T.fmtLeft(a.left);
      document.getElementById("tbround").textContent = a.type === "prep" ? "Приготовься" : a.done ? "Раундов: " + a.rounds : "Раунд " + a.round + " из " + a.rounds;
      const pct = a.total ? Math.min(100, Math.round(a.elapsed / a.total * 100)) : 100;
      const bar = document.getElementById("tbbar"); bar.setAttribute("aria-valuenow", String(pct)); bar.firstElementChild.style.width = pct + "%";
      document.getElementById("tbleft").textContent = a.done ? "Всего " + T.fmt(a.total) : "Прошло " + T.fmt(a.elapsed) + " · осталось " + T.fmt(a.remaining);
      if (a.done && !run.done) {
        run.done = true;
        if (tbTimer) { clearInterval(tbTimer); tbTimer = null; }
        if (tbLock && tbLock.release) { try { tbLock.release(); } catch (e) { /* экран погаснет сам */ } tbLock = null; }
        const act = app.querySelector(".cl-act");
        if (act) act.innerHTML = `<button type="button" id="tbagain">Ещё раз</button><button type="button" class="ghost" id="tbback">Настройки</button>`;
        document.getElementById("tbagain").onclick = start;
        document.getElementById("tbback").onclick = drawSettings;
      }
    }
    drawSettings();
  };
})();
