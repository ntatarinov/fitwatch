// Страница «Тест формы» (#/fit): пять замеров раз в 4 недели, оценка по нормам (fitcheck.js), история и сравнение с прошлым разом.
// Данные — на устройстве (state.fit), как дневник сна и питания.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  let timer = null;
  const stopTimer = () => { if (timer) { clearInterval(timer.id); timer = null; } };
  const prevCleanup = P._cleanup;
  P._cleanup = () => { stopTimer(); if (prevCleanup) prevCleanup(); };

  // Как делать каждый тест и какой ему нужен таймер: up — секундомер до max (fill: «max» — лучшая из попыток, «set» — последнее значение), down — обратный отсчёт.
  const HOW = {
    push: { text: "Ладони под плечами, тело прямое от головы до пяток. Опускайтесь, пока грудь не коснётся свёрнутого полотенца, и выпрямляйте руки до конца. Делайте без отдыха, пока можете держать технику. Считаются только правильные повторы." },
    balance: { text: "Без обуви, руки скрещены на груди, взгляд в точку на стене. Поднимите одну ногу так, чтобы стопа была у лодыжки опорной ноги. Время останавливается, когда вы расцепили руки, поставили ногу или сдвинули опорную стопу. Сделайте 3 попытки, засчитывается лучшая. Стойте рядом со стеной или стулом.", timer: { mode: "up", max: 45, fill: "max", label: "Засечь попытку" } },
    chair: { text: "Стул без подлокотников у стены. Сядьте на середину, руки скрестите на груди. По сигналу вставайте полностью и садитесь обратно, сколько успеете за 30 секунд. Считайте вслух, впишите число.", timer: { mode: "down", sec: 30, label: "Старт 30 секунд" } },
    plank: { text: "Упор на предплечьях, локти под плечами, тело прямое. Держите, пока не начнёт проседать поясница или подниматься таз.", timer: { mode: "up", max: 1200, fill: "set", label: "Засечь планку" } },
    rhr: { text: "Утром или после 5 минут спокойного сидения. Найдите пульс на запястье или шее, посчитайте удары за 30 секунд и умножьте на 2.", timer: { mode: "down", sec: 30, label: "Отсчитать 30 секунд" } },
  };
  const fmtSec = s => { const t = Math.max(0, Math.floor(s)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const fmtDay = d => Number(d.slice(8, 10)) + " " + MONTHS[Number(d.slice(5, 7)) - 1];
  const beep = name => { try { if (window.FX) window.FX.play(name); } catch (e) { /* без звука тоже работает */ } };
  const TONE = { 3: "done", 2: "mid", 1: "low" };
  const TREND = { better: "лучше", worse: "хуже", same: "так же" };
  const SHORT = { push: "Отжим.", balance: "Баланс", chair: "Стул", plank: "Планка", rhr: "Пульс" };

  P.fit = function (FW) {
    const { app, esc } = FW, st = FW.state, F = window.FitCheck, S = window.Stats;
    stopTimer();
    const me = st.me || {}, hist = Array.isArray(st.fit) ? st.fit : [];
    const last = hist.length ? hist[hist.length - 1] : null, next = F.nextDate(hist), today = FW.today();
    const noProfile = !(me.sex === "m" || me.sex === "f") || !(Number(me.age) > 0);
    const unitOf = (t, v) => (t.unit === "раз" ? S.plural(v, "раз", "раза", "раз") : t.unit);
    const variant = last && last.pushVariant ? last.pushVariant : me.sex === "f" ? "knees" : "full";

    const head = `<a class="back" href="#/programs">← Тренировки</a><h1>Тест формы</h1>
      <p class="muted">Пять простых замеров без инвентаря. Повторяйте раз в 4 недели в одно и то же время дня: так видно, растёт ли сила, равновесие и выносливость, а не только вес.</p>
      ${next ? `<div class="card"><b>${next <= today ? "Пора повторить тест" : "Следующий тест — " + esc(fmtDay(next))}</b><p class="muted">Прошлый раз: ${esc(fmtDay(last.date))}.</p></div>` : ""}
      ${noProfile ? `<div class="card warn"><b>Нужны пол и возраст</b><p class="muted">Нормы зависят от пола и возраста. Без них вы увидите только свои числа и прогресс.</p><a class="pill" href="#/profile">Заполнить профиль</a></div>` : ""}`;

    // Результаты последнего теста: число, оценка, изменение с прошлого раза.
    const results = () => {
      if (!last) return "";
      const rows = F.TESTS.filter(t => Number.isFinite(last[t.id])).map(t => {
        const v = last[t.id], r = F.rate(t.id, v, me, { pushVariant: last.pushVariant }) || {}, prev = F.previous(hist, t.id, last.date), tr = prev ? F.trend(t.id, v, prev.value) : null;
        const name = t.id === "push" ? t.title + (last.pushVariant === "knees" ? " с колен" : "") : t.title;
        return `<div class="fit-res" data-t="${t.id}"><div class="row"><b>${esc(name)}</b><span class="big-sm">${v} ${esc(unitOf(t, v))}</span></div>
          ${r.label ? `<span class="pill ${TONE[r.tone] || ""}">${esc(r.label)}</span>` : ""}${tr ? ` <span class="muted tiny">${TREND[tr]}, чем ${esc(fmtDay(prev.date))} (${prev.value})</span>` : ""}
          ${r.note ? `<p class="muted tiny">${esc(r.note)}</p>` : ""}</div>`;
      }).join("");
      const weakBalance = ["balance", "chair"].some(id => Number.isFinite(last[id]) && ((F.rate(id, last[id], me) || {}).tone || 3) < 3);
      const warn = F.TESTS.some(t => Number.isFinite(last[t.id]) && (F.rate(t.id, last[t.id], me, { pushVariant: last.pushVariant }) || {}).warn);
      return `<h2>Результаты за ${esc(fmtDay(last.date))}</h2><div class="card" id="fitres">${rows}</div>
        ${weakBalance ? `<a class="card row-link" href="#/p/balance50"><div class="rl-tx"><b>Баланс и устойчивость 50+</b><div class="muted">Программа на силу ног и равновесие: 3 раза в неделю по 20–30 минут</div></div><span class="pill">Открыть</span></a>` : ""}
        ${warn ? `<div class="card warn"><b>Есть результат, который стоит обсудить с врачом</b><p class="muted">Это не диагноз: тест простой и зависит от дня. Но если результат повторится, лучше показаться специалисту.</p></div>` : ""}`;
    };
    const history = () => {
      if (hist.length < 2) return "";
      const cols = F.TESTS.filter(t => hist.some(r => Number.isFinite(r[t.id])));
      return `<h2>История</h2><div class="card fit-hist"><table><thead><tr><th>Дата</th>${cols.map(t => `<th>${esc(SHORT[t.id])}</th>`).join("")}</tr></thead>
        <tbody>${hist.slice(-6).reverse().map(r => `<tr><td>${esc(r.date.slice(8, 10) + "." + r.date.slice(5, 7))}</td>${cols.map(t => `<td>${Number.isFinite(r[t.id]) ? r[t.id] : "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    };
    const testCard = t => {
      const h = HOW[t.id], tm = h.timer;
      return `<div class="card fit-test" data-t="${t.id}"><b>${esc(t.title)}</b><p class="muted">${esc(h.text)}</p>
        ${t.id === "push" ? `<div class="chips" role="radiogroup" aria-label="Вариант отжиманий"><label class="chip"><input type="radio" name="pushVariant" value="full" ${variant === "full" ? "checked" : ""}><span>Полные</span></label><label class="chip"><input type="radio" name="pushVariant" value="knees" ${variant === "knees" ? "checked" : ""}><span>С колен</span></label></div>` : ""}
        <div class="row fit-in"><label class="fld"><span>${t.id === "rhr" ? "Ударов в минуту" : t.unit === "с" ? "Секунд" : "Раз"}</span><input name="${t.id}" type="number" inputmode="numeric" min="${F.LIMITS[t.id][0]}" max="${F.LIMITS[t.id][1]}" step="1"></label>
        ${tm ? `<div class="fit-timer"><span class="fit-clock" id="clk-${t.id}" aria-live="polite">${tm.mode === "down" ? fmtSec(tm.sec) : "0:00"}</span><button type="button" class="ghost" data-timer="${t.id}">${esc(tm.label)}</button></div>` : ""}</div></div>`;
    };

    app.innerHTML = head + results() + `<h2>${last ? "Новый замер" : "Пройти тест"}</h2>
      <p class="muted">Можно пройти не все тесты: сохраните те, что сделали. Перед тестом разомнитесь 5 минут.</p>
      <form id="fitform">${F.TESTS.map(testCard).join("")}<div class="status" id="fiterr" role="alert"></div><button class="wide" type="submit">Сохранить результаты</button></form>
      ${history()}
      <p class="muted tiny">Если появилась боль, головокружение или одышка сильнее обычной — остановитесь. При болезнях сердца, суставов и после операций сначала спросите врача. Это самопроверка, а не медицинское обследование.</p>
      <p class="muted tiny">Нормы: отжимания — Канадское общество физиологии упражнений (CSEP-PATH, 2019); баланс на одной ноге — Springer и соавт., 2007; вставания со стула — Rikli и Jones, 1999 (для 60 лет и старше); пульс в покое — обычный диапазон для взрослых 60–100.</p>`;

    const form = document.getElementById("fitform");
    // Таймеры: один на странице; новый старт останавливает прежний.
    form.querySelectorAll("[data-timer]").forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.timer, tm = HOW[id].timer, clk = document.getElementById("clk-" + id), input = form.elements[id];
        if (timer && timer.test === id) { // повторное нажатие — стоп
          const sec = Math.floor((Date.now() - timer.start) / 1000);
          finish(id, sec);
          return;
        }
        if (timer) { const was = form.querySelector(`[data-timer="${timer.test}"]`); if (was) was.textContent = HOW[timer.test].timer.label; stopTimer(); }
        beep("go");
        btn.textContent = "Стоп";
        timer = { test: id, start: Date.now(), id: setInterval(() => {
          const sec = (Date.now() - timer.start) / 1000;
          if (tm.mode === "down") {
            clk.textContent = fmtSec(Math.ceil(tm.sec - sec));
            if (sec >= tm.sec) { stopTimer(); beep("done"); btn.textContent = tm.label; clk.textContent = "Время!"; input.focus(); }
          } else {
            clk.textContent = fmtSec(sec);
            if (sec >= tm.max) finish(id, tm.max);
          }
        }, 200) };
        function finish(tid, sec) {
          stopTimer(); beep("rest"); btn.textContent = tm.label;
          if (tm.mode === "down") { clk.textContent = fmtSec(tm.sec); return; }
          const v = Math.min(tm.max, Math.max(0, sec)), cur = Number(input.value);
          input.value = tm.fill === "max" && Number.isFinite(cur) && input.value !== "" ? Math.max(cur, v) : v;
          clk.textContent = fmtSec(v);
        }
      };
    });
    form.onsubmit = ev => {
      ev.preventDefault();
      stopTimer();
      const vals = {}, err = document.getElementById("fiterr");
      let bad = null;
      F.TESTS.forEach(t => { const raw = form.elements[t.id].value; vals[t.id] = raw; if (raw !== "" && F.clean(t.id, raw) === null) bad = bad || t; });
      if (bad) { err.textContent = bad.title + ": от " + F.LIMITS[bad.id][0] + " до " + F.LIMITS[bad.id][1] + "."; return; }
      const pv = (form.querySelector('input[name="pushVariant"]:checked') || {}).value;
      const e = F.entry(today, vals, pv);
      if (!e) { err.textContent = "Впишите хотя бы один результат."; return; }
      st.fit = F.upsert(st.fit, e);
      FW.save();
      beep("done");
      P.fit(FW);
      window.scrollTo(0, 0);
    };
  };
})();
