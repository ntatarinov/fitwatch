// «Готовность сегодня» (#/ready): три вопроса утром → совет «как обычно / полегче / восстановление»; карточка в «Тренировках»;
// неделя разгрузки после 5–6 недель тренировок подряд. Данные — на устройстве (state.ready, state.deload).
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const R = () => window.Ready;
  const TONE = { 3: "done", 2: "mid", 1: "low" };

  // Общие данные для страницы и карточки: запись сегодня, оценка, разгрузка.
  function status(FW) {
    const st = FW.state, today = FW.today();
    const dates = Array.from(new Set((st.log || []).map(l => l.date).concat((st.sessions || []).map(s => s.date))));
    const rec = (st.ready || []).find(r => r.date === today) || null;
    const hard = R().hardDays(dates, today);
    const t = R().dayNum(today);
    const rpes = (st.sessions || []).filter(s => Number.isInteger(s.rpe) && R().dayNum(s.date) > t - 14).map(s => s.rpe);
    const avgRpe = rpes.length ? rpes.reduce((a, x) => a + x, 0) / rpes.length : NaN;
    const weeks = R().weeksInRow(dates, today, st.deload || null);
    const deloadNow = !!st.deload && R().monday(R().dayNum(st.deload)) === R().monday(t);
    return { rec, res: rec ? R().assess(rec, hard) : null, hard, weeks, due: !deloadNow && R().deloadDue(weeks, avgRpe), deloadNow };
  }

  // Карточка в «Тренировках»: вопрос, если сегодня ещё не отмечено, иначе совет; плюс разгрузка, когда пора.
  P.readyCard = function (FW) {
    const s = status(FW), esc = FW.esc;
    const deload = s.deloadNow ? `<div class="card ready-deload"><b>Неделя разгрузки</b><p class="muted">${esc(R().DELOAD_TIP)}</p></div>`
      : s.due ? `<a class="card ready-deload warn" href="#/ready"><b>${s.weeks} ${window.Stats.plural(s.weeks, "неделя", "недели", "недель")} тренировок подряд — пора разгрузиться</b><p class="muted">Неделя полегче даст телу восстановиться. Подробнее</p></a>` : "";
    if (!s.rec) return `<a class="card row-link ready-ask" href="#/ready"><span class="oi">${window.Icons.svg("bolt", 22)}</span><div class="rl-tx"><b>Готовность сегодня</b><div class="muted">3 вопроса: сон, мышцы, силы — и совет на день</div></div><span class="pill">Отметить</span></a>` + deload;
    const L = R().LEVELS[s.res.level];
    return `<a class="card ready-sum" href="#/ready"><div class="row"><b>Готовность сегодня</b><span class="pill ${TONE[L.tone]}">${esc(L.title)}</span></div><p class="muted">${esc(L.tip)}</p></a>` + deload;
  };

  // Похудение без потери мышц: только при цели «похудеть». Силовые за 7 дней и белок сегодня против нормы.
  P.loseCard = function (FW) {
    const st = FW.state, me = st.me || {}, W = window.WeightLoss;
    if (me.goal !== "lose") return "";
    const today = FW.today(), days = W.strengthDays(st.log, st.sessions, today), norm = window.Nutrition.targets(me);
    const eaten = Math.round((st.food || []).filter(x => x.date === today).reduce((a, x) => a + (Number(x.p) || 0), 0));
    const S = window.Stats, okS = days >= W.STRENGTH_GOAL, okP = norm && eaten >= norm.p;
    return `<div class="card lose-card"><b>Похудение без потери мышц</b>
      <p class="muted">Когда вес снижается, тело теряет и жир, и мышцы. Мышцы сохраняют силовые 2 раза в неделю и белок по норме.</p>
      <div class="lose-row"><span>Силовые за 7 дней</span><span class="pill ${okS ? "done" : "mid"}">${days} из ${W.STRENGTH_GOAL}</span></div>
      <div class="lose-row"><span>Белок сегодня</span>${norm ? `<span class="pill ${okP ? "done" : "mid"}">${eaten} из ${norm.p} г</span>` : `<a class="pill" href="#/profile">Заполнить профиль</a>`}</div>
      <div class="lose-links"><a href="#/body/weight">Вес по неделям</a><a href="#/food">Питание</a></div></div>`;
  };

  P.ready = function (FW) {
    const { app, esc } = FW, st = FW.state, s = status(FW), R0 = R();
    const sl = (st.sleep || []).find(r => r.date === FW.today()), rec = s.rec || {};
    const chips = (name, labels, from, cur) => `<div class="chips" role="radiogroup">${labels.map((l, i) => i < from ? "" : `<label class="chip"><input type="radio" name="${name}" value="${i}" ${cur === i ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`;
    const result = s.res ? (() => {
      const L = R0.LEVELS[s.res.level];
      return `<div class="card ready-res" data-level="${s.res.level}"><div class="row"><h2>${esc(L.title)}</h2><span class="pill ${TONE[L.tone]}">сегодня</span></div><p>${esc(L.tip)}</p>
        ${s.res.reasons.length ? `<ul class="muted">${s.res.reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : `<p class="muted">Сон, мышцы и силы в порядке.</p>`}
        <a class="pill" href="#/programs">К тренировкам</a> ${s.res.level !== "go" ? `<a class="pill" href="#/cardio/z2">Лёгкая ходьба</a>` : ""}</div>`;
    })() : "";
    const deload = s.deloadNow ? `<div class="card ready-deload"><b>Идёт неделя разгрузки</b><p class="muted">${esc(R0.DELOAD_TIP)}</p></div>`
      : `<div class="card ready-deload ${s.due ? "warn" : ""}"><b>${s.weeks ? s.weeks + " " + window.Stats.plural(s.weeks, "неделя", "недели", "недель") + " тренировок подряд" : "Недель подряд пока нет"}</b>
        <p class="muted">${s.due ? esc(R0.DELOAD_TIP) : "Неделей подряд считается неделя с двумя и больше тренировками. После 5–6 таких недель приложение предложит неделю разгрузки."}</p>
        ${s.due ? `<button type="button" id="deload">Начать неделю разгрузки</button>` : ""}</div>`;
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Готовность сегодня</h1>
      <p class="muted">Отметьте утром: так видно, тренироваться как обычно, полегче или дать телу восстановиться.</p>
      ${result}
      <form id="rform" class="card">
        <label class="fld"><span>Сколько вы спали, часов</span><input name="sleep" type="number" inputmode="decimal" min="0" max="14" step="0.5" value="${rec.sleep != null ? rec.sleep : sl ? sl.hours : ""}" placeholder="например, 7,5"></label>
        <p class="ready-q"><b>Болят ли мышцы после прошлых тренировок?</b></p>${chips("sore", R0.SORE, 0, rec.sore)}
        <p class="ready-q"><b>Сколько сил?</b></p>${chips("energy", R0.ENERGY, 1, rec.energy)}
        <p class="ready-q"><b>Самочувствие</b></p><div class="chips">${Object.keys(R0.SICK).map(k => `<label class="chip"><input type="radio" name="sick" value="${k}" ${(rec.sick || "none") === k ? "checked" : ""}><span>${esc(R0.SICK[k])}</span></label>`).join("")}</div>
        <label class="check"><input type="checkbox" name="pain" ${rec.pain ? "checked" : ""}> Есть острая боль в суставе или мышце</label>
        <div class="status" id="rerr" role="alert"></div><button class="wide" type="submit">${s.rec ? "Обновить" : "Узнать совет"}</button></form>
      ${deload}
      <p class="muted tiny">Это тренерская подсказка, а не диагноз. При боли в груди, одышке в покое, обмороке — сразу к врачу.</p>`;
    const f = document.getElementById("rform");
    f.onsubmit = ev => {
      ev.preventDefault();
      const v = n => { const el = f.querySelector(`input[name="${n}"]:checked`); return el ? el.value : ""; };
      const e = R0.entry(FW.today(), { sleep: f.elements.sleep.value, sore: v("sore"), energy: v("energy"), sick: v("sick"), pain: f.elements.pain.checked });
      if (!e) { document.getElementById("rerr").textContent = "Ответьте про мышцы и силы; сон — от 0 до 14 часов."; return; }
      st.ready = (st.ready || []).filter(r => r.date !== e.date).concat([e]).slice(-60);
      FW.save();
      P.ready(FW);
      window.scrollTo(0, 0);
    };
    const d = document.getElementById("deload");
    if (d) d.onclick = () => { st.deload = FW.today(); FW.save(); P.ready(FW); };
  };
})();
