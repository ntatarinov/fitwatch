// «Кардио для сердца»: #/cardio — норма ВОЗ за неделю, пульсовые зоны по возрасту, три тренировки; #/cardio/<id> — тренировка на таймере.
// Готовая тренировка засчитывается как тренировка дня (FW.cardioDone), её минуты идут в недельное время.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  let run = null, lock = null;
  const stop = () => {
    if (run && run.id) clearInterval(run.id);
    run = null;
    if (lock && lock.release) { try { lock.release(); } catch (e) { /* экран погаснет сам */ } }
    lock = null;
  };
  const prevCleanup = P._cleanup;
  P._cleanup = () => { stop(); if (prevCleanup) prevCleanup(); };
  const C = () => window.Cardio;
  const beep = name => { try { if (window.FX) window.FX.play(name); } catch (e) { /* без звука */ } };
  const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* без вибрации */ } };
  const clock = s => { const t = Math.max(0, Math.ceil(s)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  const KIND = { warm: "warm", work: "work", easy: "easy", cool: "cool" };

  P.cardio = function (FW, id) {
    stop();
    if (id) return session(FW, id);
    const { app, esc } = FW, st = FW.state, me = st.me || {}, S = window.Stats;
    const week = C().weekMinutes(st.cardio, FW.today()), goal = C().WEEK_GOAL, pct = Math.min(100, Math.round(week / goal * 100));
    const age = Number(me.age) > 0 ? Number(me.age) : null, max = C().hrMax(age);
    const zrow = z => `<tr class="zr z${z.n}"><td><b>${z.n}</b></td><td><b>${esc(z.name)}</b><div class="muted tiny">${esc(z.talk)}</div></td><td class="zb">${z.from ? z.from + "–" + z.to : z.lo + "–" + z.hi + "%"}</td></tr>`;
    const card = s => `<a class="card row-link cardio-s" href="#/cardio/${s.id}"><div class="rl-tx"><b>${esc(s.title)}</b><div class="muted">${esc(s.summary)}</div><div class="muted tiny">${s.minutes} мин · ${esc(s.level)}</div></div><span class="pill">Начать</span></a>`;
    const recent = (st.cardio || []).slice(-5).reverse();
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Кардио для сердца</h1>
      <p class="muted">Всемирная организация здравоохранения советует взрослым 150–300 минут умеренной аэробной нагрузки в неделю: быстрая ходьба, велосипед, плавание. Плюс силовые 2 раза в неделю — их вы найдёте в программах.</p>
      <div class="card cardio-week"><div class="row"><div><div class="big">${week} <small>из ${goal} мин</small></div><div class="muted">кардио за 7 дней</div></div><span class="pill ${pct >= 100 ? "done" : ""}">${pct >= 100 ? "Норма выполнена" : "Осталось " + (goal - week) + " мин"}</span></div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Кардио за неделю"><i style="width:${pct}%"></i></div></div>
      <h2>Тренировки</h2>${C().SESSIONS.map(card).join("")}
      <h2>Ваши пульсовые зоны</h2>
      <div class="card"><p class="muted">${max ? "Максимальный пульс для " + age + " " + S.plural(age, "года", "лет", "лет") + " — около <b>" + max + "</b> уд/мин (формула 208 − 0,7 × возраст). У отдельного человека он может отличаться на 10 и больше ударов, поэтому сверяйтесь и с дыханием." : "Укажите возраст в <a href=\"#/profile\">профиле</a>, чтобы увидеть зоны в ударах в минуту. Пока — в процентах от максимального пульса и по дыханию."}</p>
        <table class="zones"><thead><tr><th>Зона</th><th>Как ощущается</th><th>${max ? "уд/мин" : "% макс."}</th></tr></thead><tbody>${C().zones(age).map(zrow).join("")}</tbody></table>
        <p class="muted tiny">Нет пульсометра — не страшно: разговорный тест надёжно отличает зону 2 от более тяжёлых.</p></div>
      ${recent.length ? `<h2>Последние</h2>${recent.map(r => `<div class="card cr-last"><span>${esc((C().byId(r.id) || { title: r.id }).title)}<small class="muted">${esc(window.Stats.fmtDay(r.date))}</small></span><b>${r.min} мин</b></div>`).join("")}` : ""}
      <p class="muted tiny">При болезнях сердца, давлении выше 160/100, боли в груди или головокружении во время нагрузки сначала посоветуйтесь с врачом. Источники: ВОЗ 2020; Tanaka и соавт. 2001; Nemoto и соавт. 2007; Helgerud и соавт. 2007.</p>`;
  };

  function session(FW, id) {
    const { app, esc } = FW, s = C().byId(id), me = FW.state.me || {}, age = Number(me.age) > 0 ? Number(me.age) : null;
    if (!s) return FW.notFound();
    const all = C().total(s);
    const plan = s.segs.map(g => `<li class="${KIND[g.kind]}"><span>${esc(g.title)}${g.round ? " " + g.round + "/" + g.rounds : ""}</span><span>${clock(g.sec)}</span></li>`);
    // Подряд идущие одинаковые повторы показываем один раз: «5 × (быстро 3:00 + спокойно 3:00)».
    app.innerHTML = `<a class="back" href="#/cardio">← Кардио</a><h1>${esc(s.title)}</h1>
      <p class="muted">${esc(s.why)}</p>
      ${s.safety ? `<div class="card warn"><b>Только для тренированных</b><p class="muted">Начинайте с японской ходьбы или зоны 2. Если есть болезни сердца или давление, интервалы 4×4 — только после разговора с врачом.</p></div>` : ""}
      <div class="card cardio-run" id="crun" data-kind="ready">
        <div class="cr-phase" id="crphase" aria-live="polite">Готовы?</div>
        <div class="cr-cue muted" id="crcue">${esc(s.minutes + " минут. Таймер подаст сигнал на каждой смене темпа.")}</div>
        <div class="cr-clock" id="crclock" role="timer">${clock(all)}</div>
        <div class="cr-bpm" id="crbpm"></div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Вся тренировка" id="crbar"><i style="width:0%"></i></div>
        <div class="muted tiny" id="crnext"></div>
      </div>
      <div class="cl-act wrap" id="cract"><button type="button" id="crstart" class="wide">Начать</button></div>
      <details class="card"><summary><b>План по минутам</b></summary><ol class="cr-plan">${plan.join("")}</ol></details>`;
    const $ = sel => document.getElementById(sel);
    const draw = () => {
      if (!run) return;
      const t = (Date.now() - run.start - run.pausedMs - (run.pausedAt ? Date.now() - run.pausedAt : 0)) / 1000, p = C().at(s, t);
      if (p.done) return finish(true);
      if (p.i !== run.idx) { // смена отрезка: звук, вибрация, подсказка
        if (run.idx >= 0) { beep(p.seg.kind === "work" ? "go" : "rest"); buzz(p.seg.kind === "work" ? [200, 100, 200] : 300); }
        run.idx = p.i;
        $("crun").dataset.kind = p.seg.kind;
        $("crphase").textContent = p.seg.title + (p.seg.round ? " · " + p.seg.round + " из " + p.seg.rounds : "");
        $("crcue").textContent = p.seg.cue;
        $("crbpm").textContent = C().bpmFor(p.seg, age) ? "Пульс " + C().bpmFor(p.seg, age) : "Зона " + p.seg.zone.join("–");
        $("crnext").textContent = p.next ? "Дальше: " + p.next.title.toLowerCase() + ", " + clock(p.next.sec) : "Последний отрезок";
      }
      $("crclock").textContent = clock(p.left);
      $("crbar").firstElementChild.style.width = Math.round(p.passed / p.total * 100) + "%";
    };
    const minutesDone = () => { const t = (Date.now() - run.start - run.pausedMs - (run.pausedAt ? Date.now() - run.pausedAt : 0)) / 1000; return Math.min(Math.round(all / 60), Math.floor(t / 60)); };
    function finish(full) {
      const min = full ? Math.round(all / 60) : minutesDone();
      stop();
      beep("done"); buzz([300, 100, 300]);
      if (min < 5) {
        $("crun").dataset.kind = "ready";
        $("crphase").textContent = "Остановлено";
        $("crcue").textContent = "Меньше 5 минут не засчитывается. Можно начать заново.";
        $("crclock").textContent = clock(all); $("crbpm").textContent = ""; $("crnext").textContent = "";
        $("cract").innerHTML = `<button type="button" id="crstart" class="wide">Начать заново</button>`;
        $("crstart").onclick = start;
        return;
      }
      const r = FW.cardioDone(s.id, s.title, min);
      $("crun").dataset.kind = "done";
      $("crphase").textContent = full ? "Готово!" : "Засчитано";
      $("crcue").textContent = min + " мин кардио" + (r && r.counted ? ". Тренировка дня засчитана." : ". Тренировка за сегодня уже была отмечена, минуты добавлены.");
      $("crclock").textContent = clock(min * 60); $("crbpm").textContent = ""; $("crnext").textContent = "";
      $("crbar").firstElementChild.style.width = "100%";
      $("cract").innerHTML = `<a class="btn wide" href="#/cardio">К кардио</a>`;
    }
    function start() {
      stop();
      run = { start: Date.now(), pausedMs: 0, pausedAt: null, idx: -1, id: null };
      const mine = run;
      try { if (navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { if (run !== mine) { try { l.release(); } catch (e) { /* */ } } else lock = l; }, () => {}); } catch (e) { /* без блокировки экрана */ }
      beep("go"); buzz(200);
      $("cract").innerHTML = `<button type="button" id="crpause">Пауза</button><button type="button" class="ghost" id="crstop">Закончить</button>`;
      $("crpause").onclick = () => {
        if (!run) return;
        if (run.pausedAt) { run.pausedMs += Date.now() - run.pausedAt; run.pausedAt = null; $("crpause").textContent = "Пауза"; }
        else { run.pausedAt = Date.now(); $("crpause").textContent = "Продолжить"; }
      };
      $("crstop").onclick = () => finish(false);
      run.id = setInterval(draw, 250);
      draw();
    }
    $("crstart").onclick = start;
  }
})();
