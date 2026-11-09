// Кабинет тренера: дашборд по всем клиентам и дашборд каждого клиента. Подключается после pages-trainers.js, до app.js.
// Тренер видит только то, что клиент разрешил: без разрешения вместо цифр показывается замок и подсказка.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const A = () => window.Account;
  const ic = (n, s) => window.Icons.svg(n, s);
  const DISCLAIMER = "Тренер не ставит диагнозы и не назначает лечение. При боли, травмах и болезнях сначала обратитесь к врачу.";
  const errText = r => (r.error === "offline" ? "Сервер недоступен" : r.error);
  const FLAG = { reply: ["Ждёт ответа", "info"], inactive: ["Давно не тренировался", "warn"], low: ["Низкая регулярность", "warn"] };
  const ui = { filter: "all", q: "", view: "clients", showF: false };
  const VIEWS = [["clients", "Клиенты"], ["programs", "Программы"], ["analytics", "Аналитика"]];
  P._coachDemo = () => ({ world: demoWorld, client: demoClient }); // для проверок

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

  const initials = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";
  const ddmm = d => (d ? d.slice(8, 10) + "." + d.slice(5, 7) : "");
  const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return n + " " + (m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c); };
  const sinceText = s => (!s ? "Результаты скрыты" : s.daysSince === null ? "Тренировок пока нет" : s.daysSince === 0 ? "Тренировался сегодня" : s.daysSince === 1 ? "Тренировался вчера" : "Тренировался " + plural(s.daysSince, "день", "дня", "дней") + " назад");
  const goalLabel = id => { const g = window.Planner.GOALS.find(x => x.id === id); return g ? g.label : ""; };
  const flagChips = (flags, esc) => flags.map(f => `<span class="flag ${FLAG[f][1]}">${esc(FLAG[f][0])}</span>`).join("");
  const kpi = (value, label, sub, tone) => `<div class="card kpi ${tone || ""}"><div class="kv">${value}</div><div class="kl">${label}</div>${sub ? `<div class="ks">${sub}</div>` : ""}</div>`;
  const weekBars = (weekly, starts) => window.Charts.bars(weekly.map((v, i) => ({ label: ddmm(starts[i]), value: v })), { label: "Тренировки по неделям" });

  // ---------- пример кабинета на выдуманных клиентах ----------
  // Нужен, чтобы можно было посмотреть кабинет без заявки тренера и без настоящих клиентов. Данные считаются от сегодняшней даты.
  const DEMO_ROWS = [
    { id: 1, name: "Алия Н.", shareGoals: 1, shareResults: 1, goal: "lose", target: 3, weekly: [1, 2, 3, 2, 3, 3, 2, 3], since: 5, weights: [71.2, 70.6, 70.4, 70.1, 69.8], fromClient: true, level: 1, minutes: 30, place: "home", limits: ["knees"], request: "Нужна помощь с питанием" },
    { id: 2, name: "Марат С.", shareGoals: 1, shareResults: 1, goal: "muscle", target: 4, weekly: [2, 2, 1, 3, 2, 1, 1, 1], since: 3, weights: [82, 82.2, 82.1, 82.6], level: 2, minutes: 60, place: "gym", limits: [], request: "Хочу набрать массу" },
    { id: 3, name: "Бек", shareGoals: 0, shareResults: 1, weekly: [0, 0, 1, 0, 0, 1, 0, 0], since: 14, weights: [] },
    { id: 4, name: "Дана К.", shareGoals: 0, shareResults: 0 },
    { id: 5, name: "Сания", status: "requested", request: "Хочу набрать форму к лету" },
  ];
  const isDemo = id => /^demo-\d+$/.test(String(id));
  function demoWorld() {
    const today = Math.floor(Date.now() / 86400000), ds = n => new Date(n * 86400000).toISOString().slice(0, 10);
    const starts = Array.from({ length: 8 }, (_, i) => ds(today - 7 * (8 - i) + 1));
    const clients = DEMO_ROWS.map(r => {
      const active = (r.status || "active") === "active", res = active && r.shareResults, w = r.weekly || Array(8).fill(0);
      const w7 = w[7], w28 = w.slice(4).reduce((a, b) => a + b, 0);
      const lastAgo = w7 > 0 ? 0 : w.some(Boolean) ? 7 * (7 - w.map(Boolean).lastIndexOf(true)) + 3 : null;
      const adherence = r.target && res ? Math.min(100, Math.round(w7 / r.target * 100)) : null;
      const wt = (r.weights || []);
      const stats = res ? { workouts7: w7, workouts28: w28, points28: w28 * 20, lastWorkout: lastAgo === null ? null : ds(today - lastAgo), daysSince: lastAgo, adherence, weekly: w, weeklyPoints: w.map(n => n * 20),
        weightNow: wt.length ? wt[wt.length - 1] : null, weightDelta: wt.length > 1 ? Math.round((wt[wt.length - 1] - wt[0]) * 10) / 10 : null, weightSince: wt.length > 1 ? ds(today - 80) : null } : null;
      const flags = [];
      if (active) {
        if (r.fromClient) flags.push("reply");
        if (stats && (stats.daysSince === null || stats.daysSince >= 7)) flags.push("inactive");
        if (adherence !== null && adherence < 50) flags.push("low");
      }
      return { linkId: "demo-" + r.id, name: r.name, status: r.status || "active", request: r.request || "", trainerNote: "", shareGoals: !!r.shareGoals, shareResults: !!r.shareResults,
        goal: active && r.shareGoals ? r.goal : null, targetDays: active && r.shareGoals ? r.target : null, stats, lastMessage: r.fromClient ? { fromClient: true, at: "" } : null, flags, since: ds(today - 7 * (r.since || 1)), _row: r };
    });
    const withStats = clients.filter(c => c.stats), team = Array(8).fill(0);
    withStats.forEach(c => c.stats.weekly.forEach((n, i) => { team[i] += n; }));
    const adh = withStats.map(c => c.stats.adherence).filter(v => v !== null), act = clients.filter(c => c.status === "active");
    return { starts, today, clients, overview: {
      totals: { active: act.length, requested: clients.filter(c => c.status === "requested").length, ended: 0, withResults: withStats.length, hiddenResults: act.length - withStats.length,
        activeThisWeek: withStats.filter(c => c.stats.workouts7 > 0).length, avgAdherence: adh.length ? Math.round(adh.reduce((a, b) => a + b, 0) / adh.length) : null, needAttention: clients.filter(c => c.flags.length).length, workouts7: withStats.reduce((a, c) => a + c.stats.workouts7, 0) },
      team: { weekly: team, weekStarts: starts }, clients: clients.map(c => { const o = Object.assign({}, c); delete o._row; return o; }) } };
  }
  function demoClient(id) {
    const w = demoWorld(), c = w.clients.find(x => x.linkId === id);
    if (!c) return null;
    const r = c._row, active = c.status === "active", s = c.stats;
    const wt = r.weights || [], ds = n => new Date(n * 86400000).toISOString().slice(0, 10);
    // Выдуманные тренировки с подходами для примера: у клиентов, открывших результаты.
    const demoSessions = s && s.lastWorkout ? [
      { id: "d1", date: s.lastWorkout, durationSec: 3300, title: r.goal === "muscle" ? "Грудь и трицепс" : "Круговая", items: r.goal === "muscle"
        ? [{ ex: "db_bench", name: "Жим гантелей лёжа", sets: [{ reps: 10, kg: 30 }, { reps: 8, kg: 32.5 }, { reps: 8, kg: 32.5 }] }, { ex: "triceps_dips", name: "Обратные отжимания", sets: [{ reps: 12, kg: 0 }, { reps: 10, kg: 0 }] }]
        : [{ ex: "squat", name: "Приседания", sets: [{ reps: 15, kg: 0 }, { reps: 15, kg: 0 }, { reps: 12, kg: 0 }] }, { ex: "glute_bridge", name: "Ягодичный мост", sets: [{ reps: 15, kg: 20 }, { reps: 15, kg: 20 }] }] },
    ] : [];
    const dsum = demoSessions.reduce((a, x) => { const v = window.Stats.volume(x); return { count: a.count + 1, tonnage: a.tonnage + v.tonnage, minutes: a.minutes + Math.round(x.durationSec / 60), sets: a.sets + v.sets }; }, { count: 0, tonnage: 0, minutes: 0, sets: 0 });
    return { client: { linkId: c.linkId, name: c.name, status: c.status, request: c.request, since: c.since }, shareGoals: c.shareGoals, shareResults: c.shareResults,
      goals: active && r.shareGoals ? { goal: r.goal, level: r.level, days: r.target, minutes: r.minutes, place: r.place, limits: r.limits || [] } : null, stats: s ? Object.assign({}, s, { sessions28: dsum }) : null,
      series: s ? { sessions: demoSessions, weekStarts: w.starts, weekly: s.weekly, weeklyPoints: s.weeklyPoints, weight: wt.map((v, i) => ({ day: ds(w.today - Math.round(80 - i * (80 / Math.max(1, wt.length - 1))) ), value: v })),
        recent: s.lastWorkout ? Array.from({ length: Math.min(6, s.workouts28) }, (_, i) => ({ day: ds(Math.floor(Date.parse(s.lastWorkout) / 86400000) - i * 2), title: ["День 1: круговая", "День 2: ноги", "Растяжка", "День 3: верх"][i % 4], program: "plan", points: [25, 20, 10, 20][i % 4] })) : [] } : null,
      trainerNote: "", lastMessage: c.lastMessage, flags: c.flags };
  }
  // «Закрыть пример» выводит туда, откуда пример открыли, а не на заранее заданный экран.
  const inDemo = h => /^#\/(coach\/demo|client\/demo-)/.test(h);
  const demoBanner = FW => `<div class="card demo-banner"><b>Пример кабинета</b><p class="muted">Клиенты и цифры выдуманы, чтобы показать, как выглядит рабочее место тренера. Кнопки действий в примере отключены.</p><a class="btn ghost-btn tiny-btn" href="${FW.esc(FW.leaveHref(inDemo))}">Закрыть пример</a></div>`;


  // ---------- все клиенты ----------
  P.coach = async function (FW, arg) {
    const demo = arg === "demo", nav = FW.nav();
    if (!demo && (!(await gate(FW, "Клиенты")) || FW.stale(nav))) return;
    const { app, esc } = FW, acc = A();
    const r = demo ? { ok: true, data: demoWorld().overview } : await acc.coachOverview();
    if (FW.stale(nav)) return;
    if (!r.ok) {
      app.innerHTML = `<h1>Клиенты</h1><div class="card"><p class="muted">${r.status === 403 ? "Кабинет доступен подтверждённым тренерам. Подать заявку можно в Профиле: «Мой тренер» → «Стать тренером»." : esc(errText(r))}</p>${r.status === 403 ? '<a class="btn" href="#/trainers">К тренерам</a>' : ""}</div>`;
      return;
    }
    const d = r.data, t = d.totals;
    const all = d.clients, requests = all.filter(c => c.status === "requested"), ended = all.filter(c => c.status === "ended");
    const active = all.filter(c => c.status === "active");
    const adh = t.avgAdherence === null ? "—" : t.avgAdherence + "%";
    const sortKey = c => [-c.flags.length, c.stats && c.stats.daysSince !== null ? c.stats.daysSince : 999, c.name];
    const cmp = (a, b) => { const x = sortKey(a), y = sortKey(b); return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], "ru"); };
    const FILTERS = [["all", "Все", active.length], ["attention", "Внимание", t.needAttention], ["training", "Тренируются", t.activeThisWeek], ["locked", "Нет доступа", t.hiddenResults]];
    const pass = c => (ui.filter === "attention" ? c.flags.length > 0 : ui.filter === "training" ? !!(c.stats && c.stats.workouts7 > 0) : ui.filter === "locked" ? !c.stats : true) && (!ui.q || c.name.toLowerCase().includes(ui.q.toLowerCase()));

    // Строка клиента: кто, как идёт прогресс (вес, иначе давность тренировки), график недель. Нет согласия — замок, цифр нет.
    const progressText = c => { const s = c.stats; if (!s) return "Результаты скрыты"; if (s.weightDelta !== null && s.weightDelta !== undefined) return "Вес: " + window.Stats.fmtChange(window.Units.weightOut(s.weightDelta), window.Units.weightUnit(), s.weightSince); return sinceText(s); };
    const card = c => {
      const s = c.stats;
      return `<div class="card client"><a class="cl-main" href="#/client/${c.linkId}"><span class="avatar">${esc(initials(c.name))}</span>
          <span class="cl-tx"><b>${esc(c.name)}</b><span class="muted">${esc(progressText(c))}</span></span>
          ${s ? `<span class="cl-bars" title="Тренировки по неделям">${window.Charts.spark(s.weekly, { w: 60, h: 24, label: "Тренировки по неделям: " + s.weekly.join(", ") })}</span>` : `<span class="cl-lock" title="Клиент не открыл результаты">${ic("lock", 18)}</span>`}<span class="chev" aria-hidden="true">›</span></a>
        <div class="cl-act">${demo ? `<button class="ghost cl-chat" type="button" disabled aria-label="Чат">${ic("chat", 18)}</button>` : `<a class="btn ghost-btn cl-chat" href="#/chat/${c.linkId}" aria-label="Чат: ${esc(c.name)}">${ic("chat", 18)}</a>`}</div>
        ${c.flags.length ? `<div class="flags">${flagChips(c.flags, esc)}</div>` : ""}</div>`;
    };
    const list = active.filter(pass).sort(cmp);
    const row = (href, icon, title, sub) => `<a class="card row-link" href="${href}"><span class="oi">${ic(icon, 22)}</span><div class="rl-tx"><b>${title}</b><div class="muted">${sub}</div></div><span class="chev" aria-hidden="true">›</span></a>`;
    // Тренер назначает тренировку в карточке клиента: здесь выбор клиента и материалы, а не вторая копия конструктора.
    const programsView = `<h2>Назначить тренировку</h2>${active.length ? active.map(c => `<a class="card row-link" href="#/client/${c.linkId}"><span class="avatar">${esc(initials(c.name))}</span><div class="rl-tx"><b>${esc(c.name)}</b><div class="muted">${c.goal ? esc(goalLabel(c.goal)) : "Открыть карточку клиента"}</div></div><span class="chev" aria-hidden="true">›</span></a>`).join("") : '<div class="card"><p class="muted">Назначать пока некому: активных клиентов нет.</p></div>'}
      <h2>Материалы</h2>${row("#/programs", "activity", "Готовые программы", "Планы и разбор техники")}${row("#/library", "dumbbell", "Каталог упражнений", "По мышцам, оборудованию и уровню")}${row("#/machines", "book", "Тренажёры", "Настройка и техника")}${demo ? "" : row("#/premium", "diamond", "Расширенные программы", "Программы на 4–8 недель")}`;
    const analyticsView = `<div class="kpis">${kpi(t.active, "Активных клиентов", t.requested ? "+" + plural(t.requested, "новый запрос", "новых запроса", "новых запросов") : "")}${kpi(t.withResults ? t.activeThisWeek + " из " + t.withResults : "—", "Тренировались за 7 дней", t.hiddenResults ? plural(t.hiddenResults, "клиент", "клиента", "клиентов") + " без доступа" : "")}${kpi(adh, "Регулярность", "от недельной цели")}${kpi(t.needAttention, "Нужно внимание", "ждут ответа или давно не тренировались", t.needAttention ? "warn" : "")}</div>
      <div class="card"><div class="row"><b>Тренировки клиентов по неделям</b><span class="muted tiny">${t.workouts7} за 7 дн.</span></div>${weekBars(d.team.weekly, d.team.weekStarts)}</div>`;
    const focus = list.find(c => c.stats) || null, fs = focus && focus.stats;
    const ovTile = (icon, l, v) => `<div class="ov"><span>${icon}</span><small>${l}</small><b>${v}</b></div>`;
    const overview = focus ? `<div class="card ov-card"><b>Обзор: ${esc(focus.name)}</b><div class="ovs">${ovTile(window.Icons.solid("dumbbell", 22), "Тренировки", fs.workouts28 + " / 28 дн.")}${ovTile(ic("activity", 22), "Регулярность", fs.adherence === null ? "—" : fs.adherence + "%")}${ovTile(ic("scale", 22), "Вес", fs.weightNow ? window.Units.fmtWeight(fs.weightNow) : "—")}${ovTile(ic("calendar", 22), "Последняя", fs.lastWorkout ? ddmm(fs.lastWorkout) : "—")}</div></div>` : "";
    const clientsView = `<div class="srch"><input id="cq" type="search" placeholder="Поиск клиента" value="${esc(ui.q)}" maxlength="60" aria-label="Поиск клиента"><button type="button" class="sq-btn" id="cfbtn" aria-label="Фильтры" aria-expanded="${ui.showF || ui.filter !== "all"}">${ic("sliders", 22)}</button></div>
      <div class="chips" id="cfilters" ${ui.showF || ui.filter !== "all" ? "" : "hidden"}>${FILTERS.map(f => `<button type="button" class="ghost ${ui.filter === f[0] ? "on" : ""}" data-f="${f[0]}">${f[1]}${f[2] ? ` <span class="cnt">${f[2]}</span>` : ""}</button>`).join("")}</div>
      <div class="mini-kpis"><div><b>${ic("users", 20)}${t.active}</b><small>Клиентов</small></div><div><b>${ic("activity", 20)}${adh}</b><small>Активность</small></div><div><b>${ic("alert", 20)}${t.needAttention}</b><small>Внимание</small></div></div>
      ${requests.length ? `<h2>Новые запросы (${requests.length})</h2>${requests.map(c => `<div class="card"><div class="row"><div><b>${esc(c.name)}</b>${c.request ? `<div class="muted tiny">«${esc(c.request)}»</div>` : ""}</div><div class="cl-act"><button data-act="accept" data-id="${c.linkId}" type="button" ${demo ? "disabled" : ""}>Принять</button><button class="ghost" data-act="decline" data-id="${c.linkId}" type="button" ${demo ? "disabled" : ""}>Отклонить</button></div></div></div>`).join("")}` : ""}
      ${active.length ? `<div id="clist">${list.map(card).join("") || '<div class="card"><p class="muted">Нет клиентов с такими условиями.</p></div>'}</div>`
        : '<div class="card"><p class="muted">Пока нет активных клиентов. Клиенты находят вас в Профиле, в «Моём тренере»; запрос можно отправить с тарифом «Персональный тренер».</p></div>'}
      <button type="button" class="make-btn" id="cmake">${ic("calendar", 22)}<span>Создать программу</span>${ic("right", 20)}</button>
      ${overview}`;
    app.innerHTML = `${demo ? '<a class="back" href="#/trainers">← Мой тренер</a>' : ""}<div class="role-head"><span class="avatar xl">${esc(initials(demo ? "Пример" : (acc.state.user && acc.state.user.name) || "Т"))}</span><div class="rh-tx"><h1>Клиенты</h1><p>Управляйте своими клиентами и их прогрессом</p></div><button type="button" class="rh-ic" id="cbell" aria-label="Нужно внимание: ${t.needAttention}">${ic("bell", 24)}${t.needAttention ? `<i class="rh-badge">${t.needAttention}</i>` : ""}</button><a class="rh-ic" href="#/profile" aria-label="Настройки">${ic("gear", 24)}</a></div>${demo ? demoBanner(FW) : ""}
      <div class="pill-tabs" id="cviews" role="group" aria-label="Разделы кабинета">${VIEWS.map(v => `<button type="button" class="${ui.view === v[0] ? "on" : ""}" data-v="${v[0]}" aria-pressed="${ui.view === v[0]}">${v[1]}</button>`).join("")}</div>
      ${ui.view === "programs" ? programsView : ui.view === "analytics" ? analyticsView : clientsView}
      ${ended.length ? `<details class="card"><summary><b>Завершённые (${ended.length})</b></summary>${ended.map(c => `<div class="row" style="margin-top:10px"><span>${esc(c.name)}</span><a class="btn ghost-btn tiny-btn" href="#/chat/${c.linkId}">Переписка</a></div>`).join("")}</details>` : ""}
      <p class="muted tiny">${DISCLAIMER}</p>`;
    if (!demo) app.querySelectorAll("[data-act]").forEach(b => b.onclick = async () => { await acc.linkAction(b.dataset.id, b.dataset.act); P.coach(FW); });
    const bell = document.getElementById("cbell"), fbtn = document.getElementById("cfbtn"), mk = document.getElementById("cmake");
    if (bell) bell.onclick = () => { ui.view = "clients"; ui.filter = "attention"; P.coach(FW, arg); };
    if (fbtn) fbtn.onclick = () => { ui.showF = !ui.showF; document.getElementById("cfilters").hidden = !(ui.showF || ui.filter !== "all"); };
    if (mk) mk.onclick = () => { ui.view = "programs"; P.coach(FW, arg); };
    app.querySelectorAll("#cviews [data-v]").forEach(b => b.onclick = () => { ui.view = b.dataset.v; P.coach(FW, arg); });
    app.querySelectorAll("#cfilters [data-f]").forEach(b => b.onclick = () => { ui.filter = b.dataset.f; P.coach(FW, arg); });
    const q = document.getElementById("cq");
    if (q) q.oninput = () => {
      ui.q = q.value.trim();
      const box = document.getElementById("clist");
      box.innerHTML = active.filter(pass).sort(cmp).map(card).join("") || '<div class="card"><p class="muted">Нет клиентов с такими условиями.</p></div>';
    };
  };

  // Записанные клиентом тренировки с подходами: итоги за 28 дней и раскрывающиеся карточки. Видны только при согласии клиента на результаты.
  function sessionsHtml(list, agg, esc) {
    const S = window.Stats, nb = /\u00A0/g;
    const kp = agg ? `<div class="kpis kpis3"><div class="card kpi"><div class="kv">${agg.count}</div><div class="kl">Записей за 28 дней</div></div><div class="card kpi"><div class="kv">${esc(S.fmtKg(agg.tonnage))}</div><div class="kl">Поднято всего</div></div><div class="card kpi"><div class="kv">${esc(S.fmtTime(agg.minutes * 60))}</div><div class="kl">Время</div></div></div>` : "";
    return `<h2>Тренировки с подходами</h2>${kp}` + list.map(x => {
      const v = S.volume(x);
      return `<details class="card sess"><summary><b>${esc(x.title)}</b><span class="muted"> ${esc(ddmm(x.date))} · ${v.sets} подх. · ${esc(S.fmtKg(v.tonnage))} · ${esc(S.fmtTime(x.durationSec))}</span></summary>
        ${x.items.map(it => `<div class="sess-ex"><b>${esc(it.name)}</b><div class="lg-lines">${it.sets.map((q, i) => `<span class="pill">${i + 1}: ${q.kg > 0 ? q.reps + " × " + esc(String(q.kg).replace(".", ",")) + " кг" : q.reps + " повт."}</span>`).join("")}</div></div>`).join("")}</details>`;
    }).join("");
  }

  // ---------- один клиент ----------
  P.clientView = async function (FW, id) {
    const demo = isDemo(id), home = demo ? "#/coach/demo" : "#/coach", nav = FW.nav();
    if (!demo && (!(await gate(FW, "Клиент")) || FW.stale(nav))) return;
    const { app, esc } = FW, acc = A();
    const r = demo ? (demoClient(id) ? { ok: true, data: demoClient(id) } : { ok: false, error: "Не найдено" }) : await acc.coachClient(id);
    if (FW.stale(nav)) return;
    if (!r.ok) { app.innerHTML = `<a class="back" href="${home}">← Клиенты</a><h1>Клиент</h1><div class="card"><p class="muted">${esc(errText(r))}</p></div>`; return; }
    const b = r.data, c = b.client, s = b.stats, ser = b.series, g = b.goals, C = window.Catalog, PL = window.Planner;
    const active = c.status === "active";
    const lock = what => `<div class="card lockcard"><span class="lk">${ic("user", 20)}</span><div><b>Клиент не открыл ${what}</b><p class="muted">Попросите открыть доступ в чате: клиент включает его сам и может отозвать в любой момент.</p>${demo ? "" : `<a class="btn ghost-btn tiny-btn" href="#/chat/${c.linkId}">Написать клиенту</a>`}</div></div>`;
    const target = g && g.days ? g.days : null;
    const delta = s && s.weightDelta !== null ? window.Stats.fmtChange(window.Units.weightOut(s.weightDelta), window.Units.weightUnit(), s.weightSince) : "";
    app.innerHTML = `<a class="back" href="${home}">← Клиенты</a>${demo ? demoBanner(FW) : ""}
      <div class="cl-head"><span class="avatar big">${esc(initials(c.name))}</span><div><h1>${esc(c.name)}</h1><div class="muted tiny">${active ? "Клиент с " + esc(ddmm(c.since)) : c.status === "ended" ? "Работа завершена" : "Запрос ждёт ответа"}</div></div></div>
      ${b.flags.length ? `<div class="flags">${flagChips(b.flags, esc)}</div>` : ""}
      <div class="consent"><span class="chip-c ${b.shareGoals ? "on" : ""}">${b.shareGoals ? "Цели открыты" : "Цели закрыты"}</span><span class="chip-c ${b.shareResults ? "on" : ""}">${b.shareResults ? "Результаты открыты" : "Результаты закрыты"}</span></div>
      ${c.request ? `<div class="card"><div class="muted tiny">Запрос клиента</div><p style="margin:4px 0 0">«${esc(c.request)}»</p></div>` : ""}
      ${!active ? `<div class="card"><p class="muted">${c.status === "ended" ? "Работа завершена: данные клиента больше не показываются." : "Примите запрос на странице «Клиенты», чтобы открыть дашборд."}</p></div>` : ""}
      ${active && s ? `<div class="kpis">${kpi(target ? s.workouts7 + " / " + target : s.workouts7, "Тренировок за 7 дней", target ? "регулярность " + s.adherence + "%" : "цель не открыта")}${kpi(s.workouts28, "Тренировок за 28 дней", s.lastWorkout ? "последняя " + ddmm(s.lastWorkout) : "пока нет")}${kpi(s.points28, "Баллов за 28 дней", "")}${kpi(s.weightNow !== null ? s.weightNow + " кг" : "—", "Вес сейчас", delta)}</div>
        <div class="card"><div class="row"><b>Тренировки по неделям</b>${target ? `<span class="muted tiny">цель ${plural(target, "тренировка", "тренировки", "тренировок")} в неделю</span>` : ""}</div>${window.Charts.bars(ser.weekly.map((v, i) => ({ label: ddmm(ser.weekStarts[i]), value: v })), { target, label: "Тренировки по неделям" })}</div>
        <div class="card"><b>Вес</b>${ser.weight.length ? window.Charts.line(ser.weight.map(p => Object.assign({}, p, { value: window.Units.weightOut(p.value) })), window.Units.weightUnit()) : '<p class="muted">Замеров веса за 90 дней нет.</p>'}</div>` : ""}
      ${active && !s ? lock("результаты") : ""}
      ${active ? `<h2>Цели и ограничения</h2>${g ? `<div class="card"><p style="margin:0">${g.goal ? esc(goalLabel(g.goal)) : "Цель не указана"} · ${g.level ? esc(C.labelOf(C.LEVELS, g.level)) : "уровень не указан"}</p>
        <p class="muted" style="margin:6px 0 0">${g.days ? g.days + " дн. по " + g.minutes + " мин · " : ""}${g.place ? esc(PL.PLACES.find(x => x.id === g.place).label) : ""}</p>
        <p class="muted" style="margin:6px 0 0">${g.limits && g.limits.length ? "Ограничения: " + esc(g.limits.map(l => C.labelOf(C.LIMITS, l)).join(", ")) : "Ограничений не указано"}</p></div>` : lock("цели и ограничения")}` : ""}
      ${active && s && ser.sessions && ser.sessions.length ? sessionsHtml(ser.sessions, s.sessions28, esc) : ""}
      ${active && s ? `<h2>Последние тренировки</h2><div class="card">${ser.recent.length ? ser.recent.map(w => `<div class="row wl"><span>${esc(ddmm(w.day))} · ${esc(w.title || w.program)}</span><span class="pill">+${w.points}</span></div>`).join("") : '<p class="muted">Пока нет.</p>'}</div>` : ""}
      ${active && !demo ? `<h2>Назначить тренировку</h2><div class="card asg-build" id="asg">
        <label class="muted tiny" for="atitle">Название</label><input id="atitle" maxlength="80" placeholder="Например: Грудь и трицепс" style="width:100%">
        <div id="arows"></div>
        <label class="muted tiny" for="asearch" style="display:block;margin-top:10px">Добавить упражнение из каталога</label><input id="asearch" type="search" autocomplete="off" placeholder="Жим, присед, тяга…" style="width:100%"><div id="ares" class="lg-res"></div>
        <label class="muted tiny" for="anote" style="display:block;margin-top:10px">Заметка клиенту (необязательно)</label><textarea id="anote" rows="2" maxlength="500" style="width:100%" placeholder="Отдых между подходами, на что обратить внимание"></textarea>
        <div class="row" style="margin-top:8px"><span class="status" id="astat" role="status"></span><button type="button" id="asend">Отправить клиенту</button></div>
        <div class="alist" id="alist"></div></div>` : ""}
      <h2>Моя заметка</h2>
      <div class="card"><p class="muted tiny" style="margin-top:0">Видите только вы, клиент заметку не получает.</p>
        <textarea id="tnote" aria-label="Заметка о клиенте" rows="4" maxlength="1000" placeholder="Что важно помнить: ограничения, договорённости, план на ближайшие недели">${esc(b.trainerNote)}</textarea>
        <div class="row"><span class="status" id="nstat" role="status"></span><button type="button" id="nsave">Сохранить</button></div></div>
      <div class="cl-act wrap">${demo ? '<button type="button" disabled>Открыть чат</button>' : `<a class="btn" href="#/chat/${c.linkId}">Открыть чат</a>`}${active ? `<button type="button" class="ghost" id="cend" ${demo ? "disabled" : ""}>Завершить работу с клиентом</button>` : ""}</div>
      <p class="muted tiny">${DISCLAIMER}</p>`;
    if (active && !demo) bindAssign(FW, acc, c.linkId);
    const save = document.getElementById("nsave");
    save.onclick = async () => {
      const st = document.getElementById("nstat");
      if (demo) { st.textContent = "В примере заметка не сохраняется"; return; }
      const res = await acc.coachNote(c.linkId, document.getElementById("tnote").value);
      st.textContent = res.ok ? "Сохранено" : errText(res);
      st.classList.toggle("ok", !!res.ok);
    };
    const end = document.getElementById("cend");
    if (end && !demo) end.onclick = async () => { if (confirm("Завершить работу с этим клиентом? Доступ к его данным закроется.")) { await acc.linkAction(c.linkId, "end"); location.hash = "#/coach"; } };
  };
  // Конструктор назначения: упражнения из каталога с подходами и повторениями. Клиент получит задание на главной и в «Заданиях от тренера».
  function bindAssign(FW, acc, linkId) {
    const esc = FW.esc, C = window.Catalog, rows = [];
    const rowsEl = document.getElementById("arows"), res = document.getElementById("ares"), search = document.getElementById("asearch"), stat = document.getElementById("astat");
    const drawRows = () => {
      rowsEl.innerHTML = rows.length ? `<div class="lg-head" style="grid-template-columns:1fr 60px 84px 40px;display:grid;gap:6px"><span>Упражнение</span><span>Подходы</span><span>Повторы</span><span></span></div>` + rows.map((r, i) => `<div class="arow"><span>${esc(r.name)}</span>
        <input inputmode="numeric" maxlength="2" data-i="${i}" data-f="sets" value="${esc(r.sets)}" aria-label="Подходы: ${esc(r.name)}"><input maxlength="12" data-i="${i}" data-f="reps" value="${esc(r.reps)}" aria-label="Повторения: ${esc(r.name)}">
        <button type="button" class="ghost icon-only" data-rm="${i}" aria-label="Убрать ${esc(r.name)}">×</button></div>`).join("") : `<p class="muted tiny">Упражнений пока нет: найди их поиском ниже.</p>`;
    };
    const drawRes = () => {
      const q = search.value.trim();
      const list = q ? C.filter(C.EXERCISES, { q }).slice(0, 8) : C.EXERCISES.filter(e => e.kind === "strength").slice(0, 6);
      res.innerHTML = list.map(e => `<button type="button" class="ghost lg-pick" data-add="${esc(e.id)}"><b>${esc(e.title)}</b><small>${esc(e.muscles.map(m => C.labelOf(C.MUSCLES, m)).join(", "))}</small></button>`).join("");
    };
    const drawList = async () => {
      const r = await acc.coachAssignments(linkId), box = document.getElementById("alist");
      if (!box) return;
      if (!r.ok) { box.innerHTML = ""; return; }
      box.innerHTML = r.data.items.length ? `<p class="muted tiny" style="margin:12px 0 4px">Назначено раньше</p>` + r.data.items.map(a => `<div class="row"><span>${esc(a.title)} <span class="muted tiny">${esc(ddmm(a.createdAt.slice(0, 10)))}</span></span>
        <span>${a.status === "new" ? `<span class="pill">ждёт клиента</span> <button type="button" class="ghost tiny-btn" data-cancel="${a.id}">Отменить</button>` : a.status === "done" ? `<span class="pill">выполнено</span>` : `<span class="muted tiny">отменено</span>`}</span></div>`).join("") : "";
    };
    rowsEl.oninput = ev => { const t = ev.target; if (!t.dataset || !t.dataset.f) return; rows[+t.dataset.i][t.dataset.f] = t.value; };
    rowsEl.onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-rm]"); if (b) { rows.splice(+b.dataset.rm, 1); drawRows(); } };
    res.onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-add]"); if (!b) return; const e = C.byId(b.dataset.add); if (!e || rows.length >= 12) return; rows.push({ ex: e.id, name: e.title, sets: "3", reps: e.kind === "core" || e.kind === "stretch" ? "30 сек" : "10" }); drawRows(); };
    search.oninput = drawRes;
    document.getElementById("alist").onclick = async ev => { const b = ev.target.closest && ev.target.closest("[data-cancel]"); if (!b) return; await acc.coachCancelAssignment(linkId, b.dataset.cancel); drawList(); };
    document.getElementById("asend").onclick = async () => {
      const title = document.getElementById("atitle").value.trim();
      stat.classList.remove("ok");
      if (!title) { stat.textContent = "Впиши название тренировки."; return; }
      if (!rows.length) { stat.textContent = "Добавь хотя бы одно упражнение."; return; }
      if (rows.some(r => !(Number(r.sets) >= 1 && Number(r.sets) <= 10) || !String(r.reps).trim())) { stat.textContent = "У каждого упражнения: подходы от 1 до 10 и повторения."; return; }
      const r = await acc.coachAssign(linkId, { title, note: document.getElementById("anote").value.trim() || undefined, items: rows.map(x => ({ ex: x.ex, name: x.name, sets: Number(x.sets), reps: String(x.reps).trim() })) });
      stat.textContent = r.ok ? "Отправлено: клиент увидит задание на главной." : errText(r);
      stat.classList.toggle("ok", !!r.ok);
      if (r.ok) { rows.length = 0; document.getElementById("atitle").value = ""; document.getElementById("anote").value = ""; drawRows(); drawList(); }
    };
    drawRows(); drawRes(); drawList();
  }
})();
