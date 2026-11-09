// Страницы тарифов, закрытых программ, тренеров, чата и администратора. Подключается до app.js.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const A = () => window.Account;
  const TIER = { free: "Бесплатный", premium: "Премиум", personal: "Персональный тренер" };
  const STATUS = { requested: "Ждёт ответа", active: "Идёт", declined: "Отклонён", ended: "Завершён" };
  const DISCLAIMER = "Тренер не ставит диагнозы и не назначает лечение. При боли, травмах и болезнях сначала обратитесь к врачу.";
  const errText = r => (r.error === "offline" ? "Сервер недоступен" : r.error);
  let timer = null;
  P._cleanup = () => { if (timer) { clearInterval(timer); timer = null; } };

  // Общий вход: нужен вход в аккаунт; иначе предложение войти.
  async function gate(FW, title) {
    const acc = A(), nav = FW.nav();
    if (acc.state.status === "unknown") { FW.app.innerHTML = '<div class="card"><p class="muted">Загружаю…</p></div>'; await acc.refresh(); }
    if (FW.stale(nav)) return false; // пока ждали сервер, человек ушёл на другую страницу
    const s = acc.state;
    if (s.status === "user") return true;
    FW.app.innerHTML = `<h1>${FW.esc(title)}</h1>` + (s.status === "offline"
      ? '<div class="card"><b>Сервер данных ещё подключается</b><p class="muted">Эта часть появится, когда сервер заработает.</p></div>'
      : '<div class="card"><p>Войди в аккаунт, чтобы продолжить.</p><a class="btn" href="#/account">Войти или зарегистрироваться</a></div>');
    return false;
  }

  // ---- тарифы ----
  P.tariffs = async function (FW) {
    const nav = FW.nav();
    if (!(await gate(FW, "Тарифы")) || FW.stale(nav)) return;
    const { app, esc } = FW, acc = A();
    const r = await acc.subscription();
    if (FW.stale(nav)) return;
    if (!r.ok) { app.innerHTML = `<h1>Тарифы</h1><div class="card"><p class="muted">${esc(errText(r))}</p></div>`; return; }
    const cur = r.data.tier, until = r.data.until ? new Date(r.data.until).toLocaleDateString("ru-RU") : "";
    app.innerHTML = `<a class="back" href="#/profile">← Профиль</a><h1>Тарифы</h1><p class="muted">Сейчас: <b>${esc(TIER[cur])}</b>${until ? ", действует до " + until : ""}.</p>
      ${r.data.tiers.map(t => `<div class="card tier ${t.id === cur ? "cur" : ""}"><div class="row"><b>${esc(t.title)}</b><span class="pill ${t.id === cur ? "done" : ""}">${t.id === cur ? "Твой тариф" : esc(t.price)}</span></div><ul>${t.features.map(f => `<li>${esc(f)}</li>`).join("")}</ul></div>`).join("")}
      <form id="promo" class="card"><label for="pcode"><b>Промокод</b></label><div class="row" style="gap:8px"><input id="pcode" name="code" placeholder="Например, FW-AB12CD34" maxlength="24" autocomplete="off" style="flex:1"><button type="submit">Применить</button></div>
        <div class="status" id="perr" role="alert"></div></form>
      <p class="muted tiny">Оплата пока не подключена: тариф выдаётся промокодом. Платёжный провайдер ещё не выбран.</p>
      <div class="row" style="gap:8px"><a class="btn" href="#/premium">Расширенные программы</a><a class="btn ghost-btn" href="#/trainers">Тренеры</a></div>`;
    document.getElementById("promo").onsubmit = async ev => {
      ev.preventDefault();
      const out = document.getElementById("perr"), rr = await acc.redeem(ev.target.elements.code.value);
      if (!rr.ok) { out.textContent = errText(rr); return; }
      window.FX.toast("Тариф: " + TIER[rr.data.tier], "diamond"); window.FX.play("level");
      P.tariffs(FW);
    };
  };

  // ---- расширенные программы ----
  const weekOf = {};
  const phaseFor = (p, w) => p.phases.find(ph => { const [a, b] = String(ph.weeks).split("–").map(Number); return w >= a && w <= (b || a); }) || p.phases[0];
  const itemOut = (p, w, it) => { const ph = phaseFor(p, w); return { ex: it.ex, sets: it.sets || ph.sets, reps: it.reps || ph.reps, rest: it.rest != null ? it.rest : ph.rest }; };

  P.premium = async function (FW) {
    const nav = FW.nav();
    if (!(await gate(FW, "Расширенные программы")) || FW.stale(nav)) return;
    const { app, esc } = FW, r = await A().programs();
    if (FW.stale(nav)) return;
    if (!r.ok) { app.innerHTML = `<h1>Расширенные программы</h1><div class="card"><p class="muted">${esc(errText(r))}</p></div>`; return; }
    app.innerHTML = `<a class="back" href="#/programs">← Тренировки</a><h1>Расширенные программы</h1><p class="muted">Программы на 4–8 недель с ростом нагрузки. Ваш тариф: <b>${esc(TIER[r.data.tier])}</b>. Это черновики: перед использованием их стоит показать тренеру.</p>` +
      r.data.items.map(p => `<a class="card" href="${p.locked ? "#/tariffs" : "#/pp/" + esc(p.id)}"><div class="row"><div><b><span class="ti">${window.Icons.svg(p.icon, 18)}</span>${esc(p.title)}</b><div class="muted">${esc(p.description)}</div><div class="muted tiny">${p.weeks} нед. · ${p.dayCount} дн. в неделю · ${esc(p.place)}</div></div><span class="pill ${p.locked ? "" : "done"}">${p.locked ? window.Icons.svg("lock", 14) + " по подписке" : "Открыть"}</span></div></a>`).join("");
  };

  P.premiumProgram = async function (FW, id) {
    const nav = FW.nav();
    if (!(await gate(FW, "Программа")) || FW.stale(nav)) return;
    const { app, esc } = FW, r = await A().programs();
    if (FW.stale(nav)) return;
    const p = r.ok && r.data.items.find(x => x.id === id);
    if (!p) return FW.notFound();
    if (p.locked) { app.innerHTML = `<a class="back" href="#/premium">← Программы</a><h1>${esc(p.title)}</h1><div class="card"><p>Эта программа открывается по подписке «Премиум» или выше.</p><a class="btn" href="#/tariffs">Открыть по подписке</a></div>`; return; }
    const w = weekOf[id] || 1, ph = phaseFor(p, w);
    app.innerHTML = `<a class="back" href="#/premium">← Программы</a><h1><span class="ti">${window.Icons.svg(p.icon, 26)}</span>${esc(p.title)}</h1><p class="muted">${esc(p.description)}</p>
      <div class="card"><label><b>Неделя программы</b></label><select id="wk">${Array.from({ length: p.weeks }, (_, i) => `<option value="${i + 1}" ${i + 1 === w ? "selected" : ""}>Неделя ${i + 1}</option>`).join("")}</select>
        <p style="margin:10px 0 0"><b>Сейчас:</b> ${ph.sets} × ${esc(ph.reps)}${ph.rest ? ", отдых " + ph.rest + " сек" : ""}. <span class="muted">${esc(ph.note)}</span></p></div>
      <h2>Фазы</h2><div class="card">${p.phases.map(x => `<div class="row"><span>Недели ${esc(x.weeks)}</span><span class="muted">${x.sets} × ${esc(x.reps)} · ${esc(x.note)}</span></div>`).join("")}</div>
      <h2>Дни</h2>${p.days.map(d => `<a class="card" href="#/ppd/${esc(p.id)}/${esc(d.id)}"><div class="row"><div><b>${esc(d.title)}</b><div class="muted">${d.items.map(i => esc((window.Catalog.byId(i.ex) || { title: i.ex }).title)).join(" · ")}</div></div><span class="pill">+${window.DAY_POINTS}</span></div></a>`).join("")}`;
    document.getElementById("wk").onchange = ev => { weekOf[id] = Number(ev.target.value); P.premiumProgram(FW, id); };
  };

  P.premiumDay = async function (FW, pid, did, justDone) {
    const nav = FW.nav();
    if (!(await gate(FW, "Тренировка")) || FW.stale(nav)) return;
    const { app, esc } = FW, r = await A().programs();
    if (FW.stale(nav)) return;
    const p = r.ok && r.data.items.find(x => x.id === pid), d = p && !p.locked && p.days.find(x => x.id === did);
    if (!d) return FW.notFound();
    const w = weekOf[pid] || 1;
    app.innerHTML = `<a class="back" href="#/pp/${esc(p.id)}">← ${esc(p.title)}</a><h1>${esc(d.title)}</h1><p class="muted">Неделя ${w}. Разомнись 3–5 минут, затем выполни план.</p>` +
      d.items.map((it, n) => { const o = itemOut(p, w, it), e = window.Catalog.byId(o.ex) || { title: o.ex };
        return `<div class="card"><div class="row"><div><b>${n + 1}. ${esc(e.title)}</b><div>${o.sets} × ${esc(o.reps)}${o.rest ? " · отдых " + o.rest + " сек" : ""}</div></div><a class="pill" href="#/x/${esc(o.ex)}">${e.video ? window.Icons.svg("play", 14) + " видео" : "техника"}</a></div></div>`; }).join("") + '<div id="checkin"></div>';
    FW.renderCheckin({ id: "pp-" + p.id }, { id: d.id, title: p.title + ": " + d.title }, justDone, () => P.premiumDay(FW, pid, did, true));
  };

  // ---- «Мой тренер» (клиент, открывается из Профиля): мой тренер, чат, программы и прогресс, выбор тренера ----
  const initials = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";
  const hubRow = (href, icon, title, sub, pill) => `<a class="card row-link" href="${href}"><span class="oi">${window.Icons.svg(icon, 22)}</span><div class="rl-tx"><b>${title}</b><div class="muted">${sub}</div></div>${pill ? `<span class="pill">${pill}</span>` : `<span class="chev" aria-hidden="true">›</span>`}</a>`;
  // Программы доступны и без входа; задания и закрытые программы только вошедшему.
  function hubPrograms(FW, signed) {
    const st = FW.state, plan = st.plan && st.me;
    return `<h2>Программы</h2>${signed ? hubRow("#/assigned", "dumbbell", "Задания от тренера", "Тренировки, которые назначил твой тренер") : ""}
      ${hubRow(plan ? "#/plan" : "#/me", plan ? "calendar" : "target", "Мой план", plan ? "Дни плана и что уже сделано" : "Подберём тренировки под твою цель", plan ? "" : "Подобрать")}
      ${hubRow("#/programs", "activity", "Все программы", "Готовые программы, запись подходов и каталог")}
      ${signed ? hubRow("#/premium", "diamond", "Расширенные программы", "Программы на 4–8 недель по подписке") : ""}
      ${hubRow("#/trainer", "help", "Тренер по правилам", "Диалог: цель, питание, самочувствие")}`;
  }
  const hub = { view: "progress" };
  const HUB_VIEWS = [["progress", "Прогресс"], ["food", "Питание"], ["sleep", "Сон"], ["chat", "Чат"]];
  const num1 = v => String(v).replace(".", ",");
  const clock = at => { const d = new Date(String(at || "").replace(" ", "T").replace(/\+00(:00)?$/, "Z")); return isNaN(d) ? "" : String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const headHtml = (esc, cur) => `<div class="role-head"><span class="avatar xl">${cur ? esc(initials(cur.with.name)) : window.Icons.solid("user", 34)}</span><div class="rh-tx"><h1>Мой тренер</h1><p>${cur ? esc(cur.with.name) + " · " + STATUS[cur.status] : "Твой кабинет и прогресс"}</p></div>${cur && cur.status === "active" ? `<a class="rh-ic" href="#/chat/${cur.id}" aria-label="Чат с тренером">${window.Icons.svg("bell", 24)}</a>` : ""}</div>`;
  function weekCard(d) {
    const I = window.Icons, off = Math.round(264 - 264 * d.pct / 100), S = window.Stats;
    const line = (icon, cls, l, v) => `<div class="wk-l ${cls}"><span>${icon}</span><div><small>${l}</small><b>${v}</b></div></div>`;
    return `<a class="card wk-card" href="#/stats"><div class="wk-ring"><div class="ring" role="img" aria-label="Цель на неделю: ${d.pct}%"><svg width="92" height="92" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ring-a)"/><stop offset="1" style="stop-color:var(--ring-b)"/></linearGradient></defs><circle class="trk" cx="50" cy="50" r="42" fill="none" stroke-width="9"/><circle class="val" cx="50" cy="50" r="42" fill="none" stroke-width="9" stroke-dasharray="264" style="stroke-dashoffset:${off};--off:${off}"/></svg><div class="num"><b>${d.pct}<small>%</small></b></div></div><small>Цель<br>на неделю</small></div>
      <div class="wk-list">${line(I.solid("dumbbell", 24), "lime", "Тренировки за 7 дней", d.n + " / " + d.goal)}${line(I.solid("flame", 24), "lime", "Калории сегодня", d.kcal.toLocaleString("ru-RU") + " / " + d.kcalGoal.toLocaleString("ru-RU"))}${line(I.svg("clock", 24), "gold", "Время за 7 дней", d.minutes ? S.fmtTime(d.minutes * 60) : d.n ? "не записано" : "0 мин")}</div><span class="feat-chev">${I.svg("right", 20)}</span></a>`;
  }
  function measure(kind, title, icon, items, fallback, unit) {
    const vals = items.slice(-12).map(x => x.value), v = vals.length ? vals[vals.length - 1] : fallback, S = window.Stats, ch = S.change(items);
    return `<a class="card ms" href="#/body/${kind}"><div class="ms-top"><span class="ms-ic">${icon}</span><div><small>${title}</small><b>${v ? window.Units.fmtMeasure(kind, v) : "Нет данных"}</b></div></div>
      <div class="ms-bot">${vals.length > 1 ? window.Charts.spark(vals, { w: 92, h: 26, label: title + " по замерам" }) : `<span class="muted tiny">${v ? "Один замер" : "Запиши замер"}</span>`}${ch ? `<span class="ms-d">${S.fmtChange(window.Units.measureOut(kind, ch.delta), window.Units.measureUnit(kind), ch.since)}</span>` : ""}</div></a>`;
  }
  function planCard(FW, d, asg) {
    const I = window.Icons, t = asg ? { href: "#/go/assigned/" + asg.id, title: asg.title, sub: "От тренера · " + asg.items.length + " упражн." } : d.today ? { href: d.today.go, title: d.today.title, sub: "Около " + d.today.minutes + " мин · " + d.today.count + " упражн." } : null;
    return `<div class="card plan-card"><div class="row sec-row"><b>План на сегодня</b><a class="all" href="#/programs">Все${I.svg("right", 16)}</a></div>
      ${t ? `<a class="plan-row" href="${FW.esc(t.href)}"><img src="img/${asg ? "prog-tech" : d.today ? d.today.img : "prog-start"}.jpg" alt=""><div class="rl-tx"><b>${FW.esc(t.title)}</b><div class="muted">${FW.esc(t.sub)}</div></div>${d.trained && !asg ? `<span class="done-ic" aria-label="Сегодня уже сделано">${I.svg("check", 20)}</span>` : `<span class="chev" aria-hidden="true">›</span>`}</a>` : `<a class="btn" href="#/me">Подобрать план</a>`}</div>`;
  }
  const dayRow = (href, cls, icon, title, value, side, pct, img) => `<a class="feat day-row ${cls}" href="${href}"><span class="dr-ic">${icon}</span><div class="dr-tx"><small>${title}</small><b>${value}</b><div class="bar"><i style="width:${pct}%"></i></div></div>${side ? `<span class="dr-side">${side}</span>` : ""}<img src="img/${img}.jpg" alt=""><span class="feat-chev">${window.Icons.svg("right", 20)}</span></a>`;
  function chatCard(esc, cur, last) {
    if (!cur) return "";
    if (cur.status !== "active") return `<div class="card link-card"><b>Связь с тренером</b><p class="muted">Чат откроется, когда тренер примет запрос.</p></div>`;
    return `<a class="card link-card" href="#/chat/${cur.id}"><b>Связь с тренером</b><div class="lc-row"><span class="avatar">${esc(initials(cur.with.name))}</span><div class="rl-tx"><b>${esc(cur.with.name)}</b><div class="muted lc-msg">${last ? (last.mine ? "Вы: " : "") + esc(last.body) : "Сообщений пока нет. Напиши первым"}</div></div>${last ? `<small class="muted">${clock(last.at)}</small>` : ""}</div></a>`;
  }
  P.trainers = async function (FW) {
    const nav = FW.nav(), acc = A();
    if (acc.state.status === "unknown") { FW.app.innerHTML = '<div class="card"><p class="muted">Загружаю…</p></div>'; await acc.refresh(); }
    if (FW.stale(nav)) return;
    const { app, esc } = FW;
    if (acc.state.status !== "user") {
      app.innerHTML = headHtml(esc, null) + (acc.state.status === "offline"
        ? '<div class="card"><b>Сервер данных ещё подключается</b><p class="muted">Тренер и чат появятся, когда сервер заработает.</p></div>'
        : `<div class="card empty-state"><span class="es-ic">${window.Icons.svg("lock", 28)}</span><b>Тренер и чат доступны после входа</b><p>Войди в аккаунт, чтобы продолжить.</p><a class="btn" href="#/account">Войти или зарегистрироваться</a></div>`) + hubPrograms(FW, false);
      return;
    }
    const [sub, tl, ln, me, wt, ht, as] = await Promise.all([acc.subscription(), acc.trainers(), acc.links(), acc.trainerMe(), acc.measurements("weight"), acc.measurements("height"), acc.assignments()]);
    if (FW.stale(nav)) return;
    if (!sub.ok || !tl.ok || !ln.ok) { app.innerHTML = `<h1>Тренер</h1><div class="card"><p class="muted">${esc(errText(!sub.ok ? sub : !tl.ok ? tl : ln))}</p></div>`; return; }
    const personal = sub.data.tier === "personal", mine = ln.data.items.filter(l => l.role === "client"), prof = me.ok ? me.data.profile : null;
    // Главная связь: действующий тренер, иначе отправленный запрос. Завершённые и отклонённые ниже, их переписка доступна для чтения.
    const cur = mine.find(l => l.status === "active") || mine.find(l => l.status === "requested") || null, past = mine.filter(l => l !== cur);
    const curProf = cur && tl.data.items.find(t => t.id === cur.with.id);
    const msgs = cur && cur.status === "active" ? await acc.messages(cur.id) : null;
    if (FW.stale(nav)) return;
    const last = msgs && msgs.ok && msgs.data.items.length ? msgs.data.items[msgs.data.items.length - 1] : null;
    const asg = as.ok ? as.data.items.find(x => x.status === "new") || null : null;
    const weights = wt.ok ? wt.data.items : [], heights = ht.ok ? ht.data.items : [];
    const curCard = cur ? `<div class="card coach-card"><div class="cc-top"><span class="avatar lg">${esc(initials(cur.with.name))}</span><div class="cc-tx"><span class="muted tiny">Мой тренер</span><b>${esc(cur.with.name)}</b><span class="pill ${cur.status === "active" ? "done" : ""}">${STATUS[cur.status]}</span></div></div>
        ${curProf ? `<details class="cc-prof"><summary>Профиль тренера</summary><p>${esc(curProf.bio)}</p>${curProf.specialties ? `<p class="muted tiny">${esc(curProf.specialties)}</p>` : ""}</details>` : ""}
        <div class="cl-act wrap">${cur.status === "active" ? `<a class="btn" href="#/chat/${cur.id}">Чат с тренером</a> <button class="ghost" data-end="${cur.id}" type="button">Завершить</button>` : `<button class="ghost" data-end="${cur.id}" type="button">Отменить</button>`}</div></div>`
      : `<div class="card empty-state"><span class="es-ic">${window.Icons.svg("user", 28)}</span><b>Тренер пока не назначен</b><p class="muted">${personal ? "Выбери тренера из списка ниже и отправь запрос." : "Запрос тренеру доступен с тарифом «Персональный тренер»."}</p>${personal ? "" : '<a class="btn" href="#/tariffs">Посмотреть тарифы</a>'}</div>`;
    const pastLinks = past.length ? `<h2>Мои тренеры</h2>` + past.map(l => `<div class="card"><div class="row"><div><b>${esc(l.with.name)}</b><div class="muted tiny">${STATUS[l.status]}</div></div><div>${l.status === "ended" ? `<a class="btn ghost-btn" href="#/chat/${l.id}">Чат</a>` : ""}</div></div></div>`).join("") : "";
    const trainers = tl.data.items.length ? tl.data.items.map(t => `<div class="card"><b>${esc(t.name)}</b><p>${esc(t.bio)}</p>${t.specialties ? `<p class="muted tiny">${esc(t.specialties)}</p>` : ""}
        ${personal ? `<div class="row" style="gap:8px"><input data-note="${t.id}" aria-label="Сообщение тренеру (необязательно)" placeholder="Цель, ограничения (необязательно)" maxlength="300" style="flex:1"><button data-req="${t.id}" type="button">Запросить</button></div>`
          : `<a class="btn ghost-btn" href="#/tariffs">Нужна подписка «Персональный тренер»</a>`}</div>`).join("") : '<p class="muted">Подтверждённых тренеров пока нет.</p>';
    const coach = prof && prof.status === "approved";
    const I = window.Icons;
    function progressView(d) {
      const sl = d.sleep;
      return `${cur ? "" : curCard}${weekCard(d)}
        <div class="ms-pair">${measure("weight", "Вес", I.svg("scale", 24), weights, d.me && d.me.weight, "кг")}${measure("height", "Рост", I.svg("activity", 24), heights, d.me && d.me.height, "см")}</div>
        ${planCard(FW, d, asg)}
        ${dayRow("#/food", "dr-food", I.svg("apple", 26), "Питание", d.kcal.toLocaleString("ru-RU") + " / " + d.kcalGoal.toLocaleString("ru-RU") + " ккал", "", d.kcalGoal ? Math.min(100, Math.round(d.kcal / d.kcalGoal * 100)) : 0, "plate")}
        ${dayRow("#/sleep", "dr-sleep", I.svg("moon", 26), "Сон", sl ? num1(sl.hours) + " ч" : "Нет записи", "Цель: 7–8 ч", sl ? Math.min(100, Math.round(sl.hours / 8 * 100)) : 0, "bed")}
        ${chatCard(esc, cur, last)}
        ${cur ? curCard : ""}
        <div class="card warn"><p class="muted" style="margin:0">${DISCLAIMER}</p></div>
        ${hubPrograms(FW, true)}
        ${pastLinks}
        ${coach ? hubRow("#/coach", "users", "Кабинет тренера", "Клиенты, дашборды, заметки", "Открыть") : ""}
        ${cur ? `<details class="more"><summary>Выбрать другого тренера</summary><div class="status" id="terr" role="alert"></div>${trainers}</details>` : `<h2>Выбрать тренера</h2><div class="status" id="terr" role="alert"></div>${trainers}`}
        ${hubRow("#/coach/demo", "activity", "Пример кабинета тренера", "Посмотреть, как выглядит панель: сводка и дашборды на выдуманных клиентах")}
        <h2 id="become">Стать тренером</h2>${coach ? "" : '<p class="muted">Подайте заявку: после подтверждения администратором в Профиле появится «Кабинет тренера».</p>'}${prof ? `<div class="card"><p>Ваша заявка: <b>${{ pending: "на проверке", approved: "подтверждена", rejected: "отклонена" }[prof.status]}</b></p></div>` : ""}
        ${coach ? "" : `<form id="apply" class="card"><label for="tbio"><b>О себе</b></label><textarea id="tbio" name="bio" rows="3" maxlength="1000" placeholder="Опыт, образование, с кем работаете (от 20 символов)">${prof ? esc(prof.bio) : ""}</textarea>
          <label for="tspec"><b>Специализация</b></label><input id="tspec" name="spec" maxlength="200" placeholder="Например: сила, похудение, растяжка" value="${prof ? esc(prof.specialties) : ""}" style="width:100%">
          <div class="status" id="aerr" role="alert"></div><button type="submit">Отправить заявку</button><p class="muted tiny">Заявку подтверждает администратор.</p></form>`}`;
    }
    function foodView(d) {
      const cell = (l, v) => `<div class="tr-c"><b>${v} г</b><small>${l}</small></div>`;
      return `<div class="card"><b class="hd">${I.svg("apple", 22)}Питание сегодня</b><div class="big">${d.kcal.toLocaleString("ru-RU")}</div><div class="muted">из ${d.kcalGoal} ккал</div><div class="bar thick"><i style="width:${d.kcalGoal ? Math.min(100, Math.round(d.kcal / d.kcalGoal * 100)) : 0}%"></i></div>
        <div class="trio" style="margin-top:12px">${cell("Белки", d.sum.p)}${cell("Жиры", d.sum.f)}${cell("Углеводы", d.sum.c)}</div></div>
        <a class="btn wide-btn" href="#/food">Открыть дневник</a><p class="muted tiny">Дневник хранится на этом устройстве: тренер его пока не видит. Он видит тренировки, вес и рост, если ты разрешил.</p>`;
    }
    function sleepView(d) {
      const rec = d.sleepWeek.filter(x => x.hours > 0), avg = rec.length ? Math.round(rec.reduce((a, x) => a + x.hours, 0) / rec.length * 10) / 10 : null;
      return `<div class="card"><b class="hd">${I.svg("moon", 22)}Сон за неделю</b><div class="big small">${avg === null ? "Нет записей" : num1(avg) + " ч"}</div><div class="muted">${avg === null ? "Запиши, как спал: советы подстроятся" : "В среднем за ночь. Цель: 7–8 ч"}</div>
        <div class="m-bars sleep-bars" role="img" aria-label="Сон по дням: ${d.sleepWeek.map(x => x.label + " " + x.hours).join(", ")}">${d.sleepWeek.map(x => `<span><i style="height:${x.hours ? Math.max(10, Math.round(x.hours / 10 * 100)) : 4}%"></i><small>${x.label}</small></span>`).join("")}</div></div>
        <a class="btn wide-btn" href="#/sleep">Записать сон</a>`;
    }
    function chatView() {
      if (!cur) return curCard;
      return `${chatCard(esc, cur, last)}${cur.status === "active" ? `<a class="btn wide-btn" href="#/chat/${cur.id}">Открыть чат</a><p class="muted tiny">В чате можно выбрать, что видит тренер: цели, тренировки, вес и рост.</p>` : ""}`;
    }
    function draw() {
      const d = FW.clientDay();
      app.innerHTML = `${headHtml(esc, cur)}${cur ? "" : window.Guide.tip("trainers")}
        <div class="pill-tabs" id="hviews" role="group" aria-label="Разделы кабинета">${HUB_VIEWS.map(v => `<button type="button" class="${hub.view === v[0] ? "on" : ""}" data-v="${v[0]}" aria-pressed="${hub.view === v[0]}">${v[1]}</button>`).join("")}</div>
        ${hub.view === "food" ? foodView(d) : hub.view === "sleep" ? sleepView(d) : hub.view === "chat" ? chatView() : progressView(d)}`;
      app.querySelectorAll("#hviews [data-v]").forEach(b => b.onclick = () => { hub.view = b.dataset.v; draw(); });
      app.querySelectorAll("[data-end]").forEach(b => b.onclick = async () => { await acc.linkAction(b.dataset.end, "end"); P.trainers(FW); });
      app.querySelectorAll("[data-req]").forEach(b => b.onclick = async () => {
        const note = app.querySelector(`[data-note="${b.dataset.req}"]`).value.trim(), r = await acc.requestTrainer(b.dataset.req, note);
        if (!r.ok) { document.getElementById("terr").textContent = errText(r); return; }
        window.FX.toast("Запрос отправлен", "mail"); P.trainers(FW);
      });
      const ap = document.getElementById("apply");
      if (ap) ap.onsubmit = async ev => {
        ev.preventDefault();
        const f = ev.target.elements, r = await acc.trainerApply(f.bio.value, f.spec.value);
        if (!r.ok) { document.getElementById("aerr").textContent = errText(r); return; }
        window.FX.toast("Заявка отправлена", "check"); P.trainers(FW);
      };
    }
    draw();
  };

  // ---- чат ----
  P.chat = async function (FW, id) {
    const nav = FW.nav();
    if (!(await gate(FW, "Чат")) || FW.stale(nav)) return;
    const { app, esc } = FW, acc = A();
    const ln = await acc.links(), l = ln.ok && ln.data.items.find(x => String(x.id) === String(id));
    if (FW.stale(nav)) return;
    if (!l) return FW.notFound();
    const isClient = l.role === "client", closed = l.status !== "active";
    app.innerHTML = `<a class="back" href="${isClient ? "#/trainers" : "#/client/" + esc(String(l.id))}">← Назад</a><h1>${esc(l.with.name)}</h1><p class="muted tiny">${DISCLAIMER}</p>
      ${isClient && !closed ? `<div class="card"><b>Что видит тренер</b><label class="chk"><input type="checkbox" id="sg" ${l.shareGoals ? "checked" : ""}> Цели, уровень и ограничения</label><label class="chk"><input type="checkbox" id="sr" ${l.shareResults ? "checked" : ""}> Тренировки, вес и рост</label><p class="muted tiny">По умолчанию тренер ничего не видит. Согласие можно отозвать в любой момент.</p></div>` : ""}
      <div class="chat" id="msgs" aria-live="polite"></div>
      ${closed ? `<p class="muted">Переписка завершена: сообщения доступны только для чтения.</p>` : `<form id="mform" class="row" style="gap:8px"><input name="body" maxlength="2000" placeholder="Сообщение" aria-label="Сообщение" autocomplete="off" style="flex:1"><button type="submit">Отправить</button></form><div class="status" id="merr" role="alert"></div>`}`;
    const box = document.getElementById("msgs");
    // Загрузка идёт по одной: опрос и отправка не запрашивают одно и то же дважды; уже показанные сообщения не повторяются.
    let last = 0, busy = null;
    const shown = new Set();
    const load = () => busy || (busy = (async () => {
      try {
        const r = await acc.messages(id, last);
        if (!r.ok || FW.stale(nav) || !box.isConnected) return;
        r.data.items.forEach(m => {
          last = Math.max(last, m.id);
          if (shown.has(m.id)) return;
          shown.add(m.id);
          const d = document.createElement("div"); d.className = "msg" + (m.mine ? " me" : ""); d.textContent = m.body; box.appendChild(d);
        });
        if (r.data.items.length) box.lastElementChild.scrollIntoView && box.lastElementChild.scrollIntoView({ block: "end" });
      } finally { busy = null; }
    })());
    await load();
    if (FW.stale(nav)) return; // ушли со страницы, пока грузилась переписка: опрос не запускаем
    if (timer) clearInterval(timer);
    if (!closed) timer = setInterval(load, 5000);
    const sg = document.getElementById("sg"), sr = document.getElementById("sr");
    if (sg) sg.onchange = async () => { const r = await acc.setShare(id, { goals: sg.checked }); if (!r.ok) sg.checked = !sg.checked; };
    if (sr) sr.onchange = async () => { const r = await acc.setShare(id, { results: sr.checked }); if (!r.ok) sr.checked = !sr.checked; };
    const mf = document.getElementById("mform");
    if (mf) mf.onsubmit = async ev => {
      ev.preventDefault();
      const inp = mf.elements.body, btn = mf.querySelector("button"), text = inp.value.trim();
      if (!text || btn.disabled) return; // повторное нажатие, пока сообщение отправляется, ничего не делает
      btn.disabled = true;
      try {
        const r = await acc.sendMessage(id, text);
        document.getElementById("merr").textContent = r.ok ? "" : errText(r);
        if (r.ok) { inp.value = ""; await load(); }
      } finally { btn.disabled = false; }
    };
  };

  // ---- администратор ----
  const adminUi = { q: "", role: "all" };
  P.admin = async function (FW) {
    const nav = FW.nav();
    if (!(await gate(FW, "Администратор")) || FW.stale(nav)) return;
    const { app, esc } = FW, acc = A();
    if (!acc.state.user.isAdmin) { app.innerHTML = '<h1>Администратор</h1><div class="card"><p class="muted">Нет доступа.</p></div>'; return; }
    const [tr, pr] = await Promise.all([acc.adminTrainers("pending"), acc.adminPromoList()]);
    if (FW.stale(nav)) return;
    app.innerHTML = `<a class="back" href="#/profile">← Профиль</a><h1>Администратор</h1>
      <h2>Пользователи и роли</h2>
      <form id="ufind" class="card" role="search"><label for="uq"><b>Найти человека</b></label>
        <div class="row" style="gap:8px"><input id="uq" name="q" type="search" placeholder="Имя, почта или ник Telegram" maxlength="60" style="flex:1"><button type="submit">Найти</button></div>
        <div class="chips" id="urole" style="margin-bottom:0">${[["all", "Все"], ["admin", "Админы"], ["trainer", "Тренеры"], ["vip", "VIP"], ["user", "Пользователи"]].map(([v, l]) => `<button type="button" class="ghost ${adminUi.role === v ? "on" : ""}" data-role="${v}">${l}</button>`).join("")}</div></form>
      <div id="ulist"><div class="card"><p class="muted">Загружаю…</p></div></div>
      <h2>Заявки тренеров (${tr.ok ? tr.data.items.length : 0})</h2>${tr.ok && tr.data.items.length ? tr.data.items.map(t => `<div class="card"><b>${esc(t.name)}</b> <span class="muted tiny">${esc(t.email || "вход через Telegram")}</span><p>${esc(t.bio)}</p><p class="muted tiny">${esc(t.specialties)}</p>
        <button data-v="approve" data-id="${t.id}" type="button">Подтвердить</button> <button class="ghost" data-v="reject" data-id="${t.id}" type="button">Отклонить</button></div>`).join("") : '<p class="muted">Нет новых заявок.</p>'}
      <h2>Промокоды</h2><form id="pform" class="card"><div class="row" style="gap:8px"><select name="tier"><option value="premium">Премиум</option><option value="personal">Персональный тренер</option></select>
        <input name="days" type="number" min="1" max="366" value="30" style="width:90px" aria-label="Дней"><input name="max" type="number" min="1" max="1000" value="1" style="width:90px" aria-label="Использований"></div>
        <input name="code" placeholder="Код (необязательно)" maxlength="24" style="width:100%;margin-top:8px"><div class="status" id="pmsg" role="status"></div><button type="submit">Создать код</button></form>
      ${pr.ok ? pr.data.items.map(c => `<div class="card row"><span><b>${esc(c.code)}</b> <span class="muted tiny">${TIER[c.tier]}, ${c.days} дн.</span></span><span class="muted">${c.used}/${c.maxUses}</span></div>`).join("") : ""}`;
    app.querySelectorAll("[data-v]").forEach(b => b.onclick = async () => { await acc.adminVerdict(b.dataset.id, b.dataset.v); P.admin(FW); });
    // ---- пользователи и роли ----
    const meId = acc.state.user.id;
    const userCard = u => {
      const r = u.roles, isTr = r.trainer === "approved", vip = r.tier !== "free";
      return `<div class="card user" data-uid="${esc(u.id)}"><div class="row"><div><b>${esc(u.name)}</b>${u.id === meId ? ' <span class="muted tiny">(это ты)</span>' : ""}
          <div class="muted tiny">${esc(u.email || "")}${u.email && u.telegram ? " · " : ""}${u.telegram ? "Telegram " + (u.telegram === "привязан" ? "привязан" : "@" + esc(u.telegram)) : ""}</div></div></div>
        ${P.roleBadges({ admin: r.admin, trainer: isTr, tier: r.tier, until: r.tierUntil }, esc)}${r.trainer === "pending" ? '<p class="muted tiny">Заявка тренера ждёт решения (ниже).</p>' : ""}
        <div class="cl-act">
          ${isTr ? `<button type="button" class="ghost tiny-btn" data-act="trainer-off">Снять тренера</button>` : `<button type="button" class="tiny-btn" data-act="trainer-on">Сделать тренером</button>`}
          ${r.admin ? (r.adminFromSettings ? '<span class="muted tiny">Администратор из настроек сервера</span>' : u.id === meId ? "" : `<button type="button" class="ghost tiny-btn" data-act="admin-off">Снять администратора</button>`) : `<button type="button" class="ghost tiny-btn" data-act="admin-on">Сделать администратором</button>`}
        </div>
        <div class="row vip-row" style="gap:8px;margin-top:8px"><select aria-label="VIP-тариф" data-vip-tier><option value="premium">Премиум</option><option value="personal">Персональный</option></select>
          <input type="number" min="1" max="366" value="30" aria-label="Дней" data-vip-days style="width:80px"><button type="button" class="tiny-btn" data-act="vip">${vip ? "Продлить" : "Выдать VIP"}</button>
          ${vip ? `<button type="button" class="ghost tiny-btn" data-act="vip-off">Снять VIP</button>` : ""}</div>
        <div class="status" role="status"></div></div>`;
    };
    const drawUsers = async () => {
      const box = document.getElementById("ulist");
      if (!box) return;
      const asked = adminUi.q + "|" + adminUi.role, r = await acc.adminUsers(adminUi.q, adminUi.role);
      if (FW.stale(nav) || asked !== adminUi.q + "|" + adminUi.role || !box.isConnected) return;
      if (!r.ok) { box.innerHTML = `<div class="card"><p class="muted">${esc(errText(r))}</p></div>`; return; }
      box.innerHTML = r.data.items.length ? r.data.items.map(userCard).join("") : '<div class="card"><p class="muted">Никого не нашлось.</p></div>';
    };
    const CONFIRM = { "trainer-off": "Снять роль тренера? Его открытые связи с клиентами закроются.", "admin-off": "Снять права администратора?", "vip-off": "Снять VIP-тариф? Человек перейдёт на бесплатный." };
    document.getElementById("ulist").onclick = async ev => {
      const b = ev.target.closest ? ev.target.closest("button[data-act]") : null;
      if (!b) return;
      const card = b.closest("[data-uid]"), id = card.dataset.uid, act = b.dataset.act, st = card.querySelector(".status");
      if (CONFIRM[act] && !window.confirm(CONFIRM[act])) return;
      b.disabled = true;
      const r = act === "vip" ? await acc.adminVip(id, card.querySelector("[data-vip-tier]").value, Number(card.querySelector("[data-vip-days]").value))
        : act === "vip-off" ? await acc.adminVip(id, "none")
        : await acc.adminRole(id, act.split("-")[0], act.endsWith("-on"));
      if (!r.ok) { b.disabled = false; st.textContent = errText(r); return; }
      card.outerHTML = userCard(r.data.user);
      window.FX.toast("Готово: роли обновлены", "check");
      if (id === meId) acc.refresh();
    };
    document.getElementById("ufind").onsubmit = ev => { ev.preventDefault(); adminUi.q = document.getElementById("uq").value.trim(); drawUsers(); };
    document.getElementById("uq").value = adminUi.q;
    app.querySelectorAll("#urole [data-role]").forEach(b => b.onclick = () => { adminUi.role = b.dataset.role; app.querySelectorAll("#urole [data-role]").forEach(x => x.classList.toggle("on", x === b)); drawUsers(); });
    drawUsers();
    document.getElementById("pform").onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target.elements, r = await acc.adminPromoCreate({ tier: f.tier.value, days: Number(f.days.value), maxUses: Number(f.max.value), code: f.code.value.trim() || undefined });
      if (!r.ok) { document.getElementById("pmsg").textContent = errText(r); return; }
      P.admin(FW);
    };
  };
})();
