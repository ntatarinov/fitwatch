// Настройки под себя (режим, что важно, тема), чек-лист первых шагов, страница «Как пользоваться». Подключается до app.js.
(function () {
  "use strict";
  const P = (window.PAGES = window.PAGES || {});
  const G = () => window.Guide;
  const ic = (n, s) => (window.Icons ? window.Icons.svg(n, s) : "");

  // ---------- чек-лист «Первые шаги» ----------
  // s — результат Guide.steps(). full: без кнопки «Скрыть» (страница инструкции).
  P.stepsCard = function (s, full) {
    const off = Math.round(264 - 264 * s.pct / 100);
    const items = s.list.map(x => {
      const cur = s.current && s.current.id === x.id;
      return `<li class="${x.done ? "done" : ""} ${cur ? "cur" : ""}"><a href="${x.href}"><span class="st-ic">${x.done ? ic("check", 18) : ic(x.icon, 18)}</span>
        <span class="st-tx"><b>${x.title}</b><small>${x.done ? "Готово" : x.hint}</small></span>${cur ? `<span class="st-go">Дальше</span>` : ""}</a></li>`;
    }).join("");
    if (s.complete) {
      return `<div class="card steps complete" id="stepscard"><div class="steps-win"><span class="em">${ic("trophy", 40)}</span><b>Все первые шаги пройдены</b><p class="muted">Теперь ты знаешь главное. Остальное найдёшь в разделах внизу.</p>${full ? "" : `<button type="button" data-steps-x>Отлично</button>`}</div></div>`;
    }
    return `<div class="card steps" id="stepscard"><div class="row"><div><b>Первые шаги</b><div class="muted tiny">Выполнено ${s.done} из ${s.total}</div></div>
      <div class="mini-ring" role="img" aria-label="Выполнено ${s.done} из ${s.total}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="42" fill="none" stroke-width="11"/><circle class="val" cx="50" cy="50" r="42" fill="none" stroke-width="11" stroke-dasharray="264" style="stroke-dashoffset:${off}"/></svg><b>${s.pct}%</b></div></div>
      <ol class="step-list">${items}</ol>${full ? "" : `<button type="button" class="ghost tiny-btn" data-steps-x>Скрыть</button>`}</div>`;
  };

  // ---------- настройки: режим, что важно, тема ----------
  // Карточка как в макете: единицы, тема, уведомления. Остальное раскрывается по нажатию на заголовок.
  let setOpen = false, themeOpen = false;
  P.settingsCard = function () {
    const Gd = G(), m = Gd.mode(), th = Gd.theme(), un = Gd.units();
    const seg = (attr, cur, list) => `<div class="seg" role="group">${list.map(([v, t, s]) => `<button type="button" class="seg-b ${cur === v ? "on" : ""}" ${attr}="${v}" aria-pressed="${cur === v}"><b>${t}</b>${s ? `<small>${s}</small>` : ""}</button>`).join("")}</div>`;
    const themeName = { auto: "Как в системе", light: "Светлая", dark: "Чёрная" }[th];
    return `<div class="card settings" id="settings">
      <button type="button" class="set-head" data-set-more aria-expanded="${setOpen}"><b class="hd">${window.Icons.solid("gear", 30)}Настройки</b><span class="m-chev">${ic("right", 20)}</span></button>
      <div class="set-units" role="group" aria-label="Единицы измерения"><div class="set-row"><span class="set-ic">${ic("ruler", 24)}</span><span class="set-t">Единицы измерения</span></div>
        ${[["dist", "Расстояние", [["km", "Километры"], ["mi", "Мили"]]], ["weight", "Вес", [["kg", "Килограммы"], ["lb", "Фунты"]]], ["height", "Рост", [["cm", "Сантиметры"], ["ft", "Футы"]]]].map(([k, t, o]) => `<div class="unit-row"><span>${t}</span><div class="seg" role="group" aria-label="${t}">${o.map(([v, n]) => `<button type="button" class="seg-b ${un[k] === v ? "on" : ""}" data-unit="${k}:${v}" aria-pressed="${un[k] === v}"><b>${n}</b></button>`).join("")}</div></div>`).join("")}</div>
      <details class="set-d" ${themeOpen ? "open" : ""}><summary class="set-row"><span class="set-ic">${ic("moon", 24)}</span><span class="set-t">Тема</span><span class="set-val">${themeName}${ic("right", 18)}</span></summary>${seg("data-theme", th, [["auto", "Как в системе"], ["light", "Светлая"], ["dark", "Чёрная"]])}</details>
      <button type="button" class="set-row set-btn" data-push role="switch" aria-checked="false" aria-disabled="true"><span class="set-ic">${ic("bell", 24)}</span><span class="set-t">Push-уведомления</span><span class="sw" aria-hidden="true"><i></i></span></button>
      <div id="setmore" ${setOpen ? "" : "hidden"}><a class="pill" href="#/guide">Как пользоваться</a><h3>Режим</h3>${seg("data-setmode", m, [["lite", "Lite", "Только нужное, с подсказками"], ["pro", "Pro", "Больше данных, без подсказок"]])}
      <h3>Звук</h3><button type="button" class="opt-row ${window.FX && window.FX.enabled() ? "on" : ""}" data-sound-toggle role="switch" aria-checked="${!!(window.FX && window.FX.enabled())}">
        <span class="oi">${ic(window.FX && window.FX.enabled() ? "volume" : "mute", 20)}</span><span class="ot"><b>Звуки в приложении</b><small>Сигнал за тренировку и новый уровень</small></span><span class="sw" aria-hidden="true"><i></i></span></button></div></div>`;
  };

  // Карточка «нужно больше?» для режима Lite.
  P.proTeaser = () => `<div class="card teaser"><b>Нужно больше данных?</b><p class="muted">Режим Pro убирает подсказки и добавляет аналитику, выгрузку отчёта и идеи команды. Это режим показа, а не платный тариф.</p><button type="button" data-setmode="pro">Включить Pro</button></div>`;

  const FAQ = () => [
    ["Как считаются баллы?", "Баллы дают только за тренировки: 20 баллов, за растяжку 10. За один календарный день засчитывается одна тренировка, вторая запись дополняет этот день. Когда вы вошли в аккаунт, добавляется бонус за серию: +5 к каждой тренировке начиная с третьей подряд и +10 начиная с седьмой."],
    ["Как записать тренировку и где статистика?", "На Главной нажми «Запись тренировки» (или в «Тренировках» — «Записать»): добавь упражнения и впиши подходы, повторения и вес. В конце увидишь, сколько всего поднял и сколько заняла тренировка. Готовую программу можно просто отметить сделанной, веса и времени тогда не будет. Итоги по неделям, месяцам и мышцам — в «Статистике»: в «Тренировках» или в Профиле. Тренировку можно отправить тренеру, а если ты открыл ему результаты, он видит её в твоём профиле."],
    ["Что такое серия?", "Это число тренировок подряд. Два дня отдыха подряд серию не прерывают, поэтому режим «понедельник, среда, пятница» ей не мешает. Три дня без тренировки подряд прерывают."],
    ["Где хранятся мои данные?", G().WHERE_DATA + " Без входа всё лежит только на этом устройстве. После выхода ваши записи скрываются и возвращаются при следующем входе на этом телефоне."],
    ["Кто видит мой рейтинг?", "Рейтинг показывает только тех, кто сам включил это в Профиле, в разделе «Аккаунт». Выключить можно в любой момент."],
    ["Что видит мой тренер?", "Только то, что ты разрешил в чате: цели и результаты. Доступ отзывается в любой момент."],
    ["Можно ли удалить аккаунт?", "Да: Профиль, «Аккаунт», «Удалить аккаунт». Данные на сервере удаляются полностью."],
    ["Какие есть роли?", "Пользователь — любой, кто вошёл. VIP-клиент — пользователь с действующим платным тарифом («Премиум» или «Персональный тренер»): по промокоду или от администратора. Тренер — подал заявку, и администратор её подтвердил, или администратор назначил его сам. Администратор — подтверждает тренеров, назначает роли и VIP, создаёт промокоды; первый администратор задаётся в настройках сервера. Свои роли видны в Профиле, в карточке аккаунта."],
    ["Как увидеть панель тренера?", "Пример можно посмотреть сразу: без входа Профиль → «Я тренер», после входа Профиль → «Мой тренер» → «Пример кабинета тренера». Свой кабинет: войди в аккаунт, открой Профиль → «Мой тренер» → «Стать тренером» и подай заявку. Администратор подтверждает её в разделе «Администратор», после этого в Профиле появится «Кабинет тренера»."],
    ["Это заменяет врача?", "Нет. Приложение даёт ориентиры, а не лечение. При боли, травмах и болезнях сначала обратись к врачу."],
  ];
  const MAP = [
    ["home", "Главная", "Баланс за день (калории, шаги, дистанция, сон, активность), тренировки, Табата и запись тренировки.", null],
    ["dumbbell", "Тренировки", "Программы и виды тренировок, Табата, мой план, каталог упражнений и тренажёров, статистика.", null],
    ["apple", "Питание", "Дневник калорий и БЖУ, дневная норма, рецепты, подсказка по фото.", null],
    ["user", "Профиль", "Мои данные, мой тренер и кабинет тренера, рейтинг, достижения, подписки, настройки.", null],
  ];

  P.guide = function (FW) {
    const s = G().steps(P.stepsCtx ? P.stepsCtx() : {});
    FW.app.innerHTML = `<h1>Как пользоваться</h1>
      <p class="muted">Коротко: выбери цель, тренируйся по плану, отмечай каждую тренировку. Остальное по желанию.</p>
      ${P.stepsCard(s, true)}
      <h2>Что где находится</h2>
      ${MAP.filter(m => !m[3] || G().show(m[3])).map(m => `<div class="card map"><span class="oi">${ic(m[0], 22)}</span><div><b>${m[1]}</b><div class="muted">${m[2]}</div></div></div>`).join("")}
      <h2>Частые вопросы</h2>
      ${FAQ().map(q => `<details class="card faq"><summary>${q[0]}</summary><p class="muted">${q[1]}</p></details>`).join("")}
      <h2>Приложение на телефоне</h2>
      ${window.Pwa ? window.Pwa.card() || `<div class="card"><p class="muted">${window.Pwa.status() === "installed" ? "Приложение уже установлено, ты в нём." : "В меню браузера выбери «Установить приложение» или «Добавить на главный экран» (в Samsung Internet и Firefox пункт может называться иначе, но он всегда в меню)."}</p></div>` : ""}
      <div class="card"><b>Настроить под себя</b><p class="muted">Режим Lite или Pro, нужные разделы и тема меняются в Профиле.</p><div class="row" style="flex-wrap:wrap;gap:8px"><a class="btn" href="#/profile">Открыть настройки</a><button type="button" class="ghost" data-tips-reset>Вернуть подсказки</button></div></div>`;
  };

  // Общие обработчики: один раз на документ, работают на любой странице.
  P.bindGuide = function (hooks) {
    const h = hooks || {};
    document.addEventListener("click", ev => {
      const t = ev.target.closest ? ev.target.closest("button,[data-modebtn]") : null;
      if (!t) return;
      const Gd = G();
      if (t.hasAttribute("data-modebtn")) { Gd.setMode(Gd.isPro() ? "lite" : "pro"); return; }
      if (t.dataset.setmode) { Gd.setMode(t.dataset.setmode); return; }
      if (t.dataset.unit) { const [k, v] = t.dataset.unit.split(":"); Gd.setUnit(k, v); return; }
      if (t.dataset.theme) { themeOpen = true; Gd.setTheme(t.dataset.theme); return; }
      if (t.hasAttribute("data-push")) { window.FX.toast("Push-уведомления пока не подключены"); return; }
      if (t.hasAttribute("data-set-more")) { setOpen = !setOpen; t.setAttribute("aria-expanded", String(setOpen)); document.getElementById("setmore").hidden = !setOpen; return; }
      if (t.hasAttribute("data-sound-toggle")) { window.FX.setEnabled(!window.FX.enabled()); window.FX.play("tap"); if (h.rerender) h.rerender(); return; }
      if (t.dataset.tipX) {
        Gd.dismissTip(t.dataset.tipX);
        const box = t.closest(".tip");
        if (box) { box.classList.add("out"); setTimeout(() => { if (box.parentNode) box.parentNode.removeChild(box); }, 220); }
        return;
      }
      if (t.hasAttribute("data-steps-x")) { Gd.hideSteps(); const c = document.getElementById("stepscard"); if (c) c.remove(); return; }
      if (t.hasAttribute("data-tips-reset")) { Gd.resetTips(); t.textContent = "Подсказки вернулись"; return; }
      if (t.hasAttribute("data-install")) { window.Pwa.install().then(() => { if (h.rerender) h.rerender(); }); return; }
      if (t.hasAttribute("data-install-x")) { Gd.hideInstall(); const c = document.getElementById("installcard"); if (c) c.remove(); }
    });
  };
})();
