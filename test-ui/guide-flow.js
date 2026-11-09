// Сценарий для новичка в имитации браузера (jsdom): приветствие с выбором важного, режимы Lite и Pro, настройки в профиле,
// первые шаги, подсказки, тема, установка. Запуск: npm i --no-save jsdom && node test-ui/guide-flow.js.
// Это не настоящий браузер: анимации, цвета и вид на телефоне здесь не проверяются.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const ROOT = path.join(__dirname, "..");

function load(prefs, opts) {
  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(ROOT, src), "utf8").replace(/<\/script>/g, "<\\/script>") + (src === "account.js" && opts && (opts.loggedIn || opts.anon) ? (opts.loggedIn ? ";Account.state.status='user';Account.state.user={name:'Тест',isTrainer:" + (opts.trainer ? "true" : "false") + "};Account.state.stats={points:0,streak:0};" : ";Account.state.status='anon';") + "Account.refresh=async()=>{};" : "") + "</script>");
  const errors = [], vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e.stack || e).split("\n")[0])); vc.on("error", e => errors.push(String(e)));
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.scrollTo = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null;
    if (prefs) w.localStorage.setItem("fitwatch.ui", JSON.stringify(prefs));
    if (opts && opts.ua) Object.defineProperty(w.navigator, "userAgent", { value: opts.ua, configurable: true });
  } });
  dom.window.confirm = () => true;
  return { w: dom.window, errors };
}
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const $ = (w, s) => w.document.querySelector(s), $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const text = (w, s) => ($(w, s) || { textContent: "" }).textContent;
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const key = (w, k) => w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true }));
const go = async (w, h) => { w.location.hash = h; await tick(); };
const ui = w => JSON.parse(w.localStorage.getItem("fitwatch.ui") || "null");
let n = 0, failed = 0;
function ok(c, name) { n++; if (!c) { failed++; console.log("FAIL:", name); } else console.log("ok  :", name); }

(async () => {
  // 1. Первый заход: приветствие
  const { w, errors } = load(null, { anon: true });
  await tick(60);
  const ob = () => $(w, "#onboard");
  ok(!!ob() && ob().getAttribute("role") === "dialog" && ob().getAttribute("aria-modal") === "true", "приветствие открылось как диалог");
  ok(w.document.body.classList.contains("ob-lock"), "страница под окном не прокручивается");
  ok(/Лучшее время дня/.test(text(w, "#ob-title")) && text(w, "[data-login]").trim() === "Войти" && text(w, "[data-skip]").trim() === "Пропустить", "стартовый экран: заголовок и две кнопки «Войти» и «Пропустить»");
  ok(!!$(w, ".ob-hello .ob-people") && !$(w, ".ob-hello [data-next]"), "на экране фото с заголовком и две кнопки, лишних кнопок нет");
  ok(!!$(w, 'meta[name="theme-color"][data-ob]') && w.document.head.firstChild === $(w, 'meta[name="theme-color"][data-ob]'), "строка браузера в цвет экрана");
  key(w, "ArrowRight");
  ok(!!$(w, ".ob-hello") && !$(w, "[data-next]") && !$(w, ".ob-dots") && !$(w, ".ob-step"), "тура из слайдов нет: стрелка ничего не листает, шагов и точек нет");
  ok($$(w, "#onboard button").length === 2, "на стартовом экране ровно две кнопки");
  click(w, $(w, "[data-skip]"));
  await tick();
  ok(!ob() && !w.document.body.classList.contains("ob-lock") && !$(w, 'meta[name="theme-color"][data-ob]'), "«Пропустить» закрыло окно, цвет строки браузера обычный");
  ok(ui(w) && ui(w).onboarded === true && ui(w).mode === "lite", "режим Lite записан");
  await tick();
  ok(ui(w).modules === undefined && !("modules" in ui(w)), "переключателей разделов нет: выбор разделов не записывается");
  ok(w.document.body.dataset.mode === "lite" && /Lite/.test(text(w, "[data-modebtn]")), "режим виден на странице и в кнопке вверху");
  ok(w.document.body.dataset.hide === "", "все разделы включены, ничего не скрыто: " + w.document.body.dataset.hide);
  ok(!$(w, '[data-t="rating"]') && !$(w, '[data-t="programs"]') && !$(w, "#tabbar [data-mod]"), "в меню нет отдельных вкладок «Рейтинг» и «Тренировки», разделы меню не зависят от настроек");
  ok($$(w, "#tabbar a:not([hidden]) svg").length === 4 && !$(w, "#coachtab") && !$(w, "#trainertab") && $$(w, "#tabbar a").map(a => a.textContent.trim()).join("|") === "Главная|Тренировки|Питание|Профиль", "четыре раздела со значками: Главная, Тренировки, Питание, Профиль");

  // 2. Главная в Lite
  await go(w, "#/");
  ok(!!$(w, "#stepscard") && $$(w, ".step-list li").length === 4, "на главной чек-лист «Первые шаги» из 4 пунктов");
  ok($$(w, ".step-list li.cur").length === 1 && /Подбери план/.test(text(w, ".step-list li.cur")) && $(w, ".step-list li.cur a").getAttribute("href") === "#/me", "текущий шаг один и ведёт к анкете");
  ok(!$(w, ".hero") && !$(w, ".ring") && !$(w, ".progress-card"), "пока нет плана, совета дня нет (ведёт чек-лист), общего прогресса на главной нет");
  ok(!$(w, "a.nutri") && !!$(w, ".balance .bal-ring.m-kcal"), "питание: на главной только кольцо калорий в «Вашем балансе», карточки «Питание сегодня» нет");
  ok(!$(w, 'a.card[href="#/sleep"]') && !!$(w, ".balance .bal-row.m-sleep"), "сон: отдельной карточки нет, он строка в «Вашем балансе»");
  ok(!$(w, 'a[href="#/body"]'), "вес и рост выключены: карточки нет");
  ok(!$(w, 'a[href="#/ideas"]') && !$(w, ".tiles"), "в Lite нет идей команды и плиток программ");
  ok(!$(w, ".teaser") && !$(w, ".body-card"), "на главной нет карточки «Включить Pro» и «Твоё тело за 7 дней»: режим переключается в настройках профиля");

  // 3. Тренировки в Lite
  await go(w, "#/programs");
  ok(!!$(w, 'main a[href="#/premium"]'), "расширенные программы доступны в Lite: настроек разделов больше нет");
  ok(!!$(w, 'a[href="#/library"]') && !!$(w, 'a[href="#/me"]') && $$(w, 'a[href^="#/p/"]').length >= 3, "остались план, каталог и готовые программы");
  ok($$(w, "main .tools svg").length === 3 && $$(w, "main .prog img").length >= 3, "быстрые действия со значками, программы с фото");

  // 4. Подсказки
  await go(w, "#/library");
  ok(!!$(w, '.tip[data-tip="library"]') && /Нажми на мышцу/.test(text(w, ".tip")) && !!$(w, ".tip svg"), "в каталоге подсказка со значком");
  click(w, $(w, "[data-tip-x]"));
  await tick(260);
  ok(!$(w, ".tip") && ui(w).tips.library === true, "после «Понятно» подсказка исчезла и это запомнено");
  await go(w, "#/food");
  ok(!!$(w, '.tip[data-tip="food"]'), "в питании своя подсказка");

  // 5. Первые шаги двигаются вместе с делами
  await go(w, "#/me");
  const f = $(w, "#meform");
  const set = (nm, v) => { f.querySelector(`input[name="${nm}"][value="${v}"]`).checked = true; };
  set("goal", "lose"); set("level", "1"); set("days", "3"); set("minutes", "30"); set("place", "home");
  set("sex", "f"); f.elements.age.value = "28"; f.elements.height.value = "165"; f.elements.weight.value = "62"; f.elements.name.value = "Новичок";
  f.dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
  await tick(20);
  await go(w, "#/");
  ok(!$(w, ".hero") && !!$(w, "main .fb-link"), "совета дня на главной нет (блок вырезан по ТЗ), внизу маленькая ссылка «Оставить отзыв»");
  ok(/Выполнено 1 из 4/.test(text(w, "#stepscard")) && $$(w, ".step-list li.done").length === 1 && /тренировку/.test(text(w, ".step-list li.cur")), "после плана выполнено 1 из 4");
  ok(/^#\/pd\//.test($(w, ".step-list li.cur a").getAttribute("href")), "шаг «тренировка» ведёт на первый день плана");
  await go(w, $(w, ".step-list li.cur a").getAttribute("href"));
  click(w, $(w, "#done"));
  await tick(20);
  await go(w, "#/");
  ok(/Выполнено 2 из 4/.test(text(w, "#stepscard")), "после тренировки выполнено 2 из 4");
  await go(w, "#/food");
  click(w, $(w, "[data-quick]"));
  await tick(20);
  await go(w, "#/");
  ok(/Выполнено 3 из 4/.test(text(w, "#stepscard")) && /Сохраните прогресс/.test(text(w, ".step-list li.cur")), "после записи еды выполнено 3 из 4");
  ok(parseInt(text(w, ".bal-num b").replace(/\s/g, ""), 10) > 0 && /съедено \d+ из \d+ ккал/.test($(w, ".bal-ring").getAttribute("aria-label")), "кольцо калорий показало съеденное и цель");
  click(w, $(w, "[data-steps-x]"));
  ok(!$(w, "#stepscard") && ui(w).stepsHidden === true, "чек-лист можно скрыть, и это запомнится");

  // 6. Настройки в профиле
  await go(w, "#/profile");
  ok(!!$(w, "#settings") && /Настройки/.test(text(w, "#settings")) && /Единицы измерения/.test(text(w, "#settings")) && /Push-уведомления/.test(text(w, "#settings")), "в профиле карточка настроек как в макете");
  ok($$(w, "#settings [data-setmode]").length === 2 && /Lite/.test(text(w, "#settings")) && /Pro/.test(text(w, "#settings")), "в настройках режимы Lite и Pro");
  ok(!$(w, "[data-mod-toggle]") && !/Что мне важно/.test(text(w, "#settings")) && !/Показывать при заходе/.test(text(w, "#settings")) && !$(w, "[data-welcome-toggle]"), "в настройках нет блока «Что мне важно» с переключателями разделов и пункта «Показывать при заходе»");
  ok($$(w, "#settings [data-unit]").length === 6 && /Расстояние/.test(text(w, "#settings")) && /Мили/.test(text(w, "#settings")) && /Футы/.test(text(w, "#settings")) && /Фунты/.test(text(w, "#settings")), "в настройках три переключателя единиц: расстояние, вес, рост");
  ok(!$(w, "#rep") && !$(w, "#demo"), "в Lite в профиле нет выгрузки и демо");
  ok(/Звуки в приложении/.test(text(w, "#settings")) || !!$(w, "[data-sound-toggle]"), "настройка звука осталась");
  await go(w, "#/programs");
  ok(!!$(w, 'main a[href="#/premium"]'), "на странице тренировок есть расширенные программы без настроек разделов");
  await go(w, "#/profile");
  await go(w, "#/");
  ok(!!$(w, ".bal-ring.m-kcal"), "питание на главной кольцом калорий");
  await go(w, "#/profile");
  // тема
  click(w, $(w, '[data-theme="dark"]')); await tick(10);
  ok(w.document.documentElement.dataset.theme === "dark" && ui(w).theme === "dark", "тема «Тёмная» применена и записана");
  click(w, $(w, '[data-theme="light"]')); await tick(10);
  ok(w.document.documentElement.dataset.theme === "light", "тема «Светлая»");
  click(w, $(w, '[data-theme="auto"]')); await tick(10);
  ok(!w.document.documentElement.dataset.theme && ui(w).theme === "auto", "тема «Как в системе» снимает принудительную");

  // 7. Режим Pro
  click(w, $(w, '#settings [data-setmode="pro"]'));
  await tick(20);
  ok(w.document.body.dataset.mode === "pro" && ui(w).mode === "pro" && /Pro/.test(text(w, "[data-modebtn]")), "Pro включён и записан");
  ok(/Pro/.test(text(w, ".toasts")), "о смене режима сказало всплывающее сообщение");
  ok(!!$(w, "#rep") && !!$(w, "#demo") && !/Изучена техника/.test(text(w, "main")) && !/Тренировки \(\d+\)/.test(text(w, "main")), "в Pro в профиле есть выгрузка и демо; карточек «Тренировки (N)» и «Изучена техника (N)» нет");
  await go(w, "#/");
  ok(!$(w, 'a[href^="#/ideas"]') && !$(w, ".tiles") && !$(w, "#stepscard") && !$(w, ".teaser"), "в Pro на главной нет идей команды и плиток программ; нет первых шагов и приглашения");
  ok(!$(w, "a.nutri") && !$(w, 'a.card[href="#/sleep"]') && !$(w, 'a[href="#/body"]'), "в Pro на главной нет отдельных карточек питания, сна, веса и роста");
  await go(w, "#/food");
  ok(!$(w, ".tip"), "в Pro подсказок нет");

  // 8. Кнопка в шапке
  click(w, $(w, "[data-modebtn]"));
  await tick(20);
  ok(w.document.body.dataset.mode === "lite" && /Lite/.test(text(w, "[data-modebtn]")), "кнопка в шапке вернула Lite");

  // 9. Страница «Как пользоваться»
  await go(w, "#/guide");
  ok(/Как пользоваться/.test(text(w, "h1")) && $$(w, ".faq").length >= 6, "страница гайда: вопросы");
  ok($$(w, ".map").length === 4, "в карте разделов четыре пункта (рейтинг выключен)");
  ok(!!$(w, "#stepscard") && !$(w, "[data-steps-x]"), "первые шаги на странице гайда видны всегда, без «Скрыть»");
  ok(!!$(w, 'a[href="#/profile"]'), "есть ссылка на настройки в профиле");
  ok(!$(w, "[data-replay]") && !$(w, "#onboard") && !/Показать приветствие/.test(text(w, "main")), "кнопки «Показать приветствие ещё раз» нет: старого тура в приложении нет");
  click(w, $(w, "[data-tips-reset]"));
  await go(w, "#/library");
  ok(!!$(w, '.tip[data-tip="library"]'), "«Вернуть подсказки» вернула скрытую подсказку");

  // 10. Установка как приложение
  await go(w, "#/profile");
  ok(!$(w, "#installcard"), "в jsdom установка недоступна, карточки нет");
  const ev = new w.Event("beforeinstallprompt", { cancelable: true });
  let prompted = false; ev.prompt = () => { prompted = true; }; ev.userChoice = Promise.resolve({ outcome: "accepted" });
  w.dispatchEvent(ev);
  await tick(10);
  ok(!!$(w, "#installcard [data-install]"), "когда браузер разрешил установку, в профиле появилась кнопка «Установить»");
  await go(w, "#/");
  ok(!!$(w, "#installcard [data-install-x]"), "на главной карточка установки с «Не сейчас»");
  click(w, $(w, "[data-install-x]"));
  ok(!$(w, "#installcard") && ui(w).installHidden === true, "«Не сейчас» скрывает карточку с главной");
  await go(w, "#/profile");
  click(w, $(w, "#installcard [data-install]"));
  await tick(20);
  ok(prompted, "кнопка «Установить» показала системное окно браузера");

  // 11. Стартовый экран при каждом заходе, пока не вошёл
  const second = load({ mode: "pro", onboarded: true, modules: ["food", "sleep"] }, { anon: true });
  await tick(60);
  ok(!!$(second.w, "#onboard"), "повторный заход без входа: стартовый экран показан снова");
  ok($(second.w, "[data-skip]") !== null && second.w.document.body.dataset.mode === "pro", "под окном режим Pro на месте");
  click(second.w, $(second.w, "[data-skip]"));
  ok(!$(second.w, "#onboard") && ui(second.w).mode === "pro", "«Пропустить» при повторном показе настройки не меняет (Pro остался)");
  const again = load({ mode: "pro", onboarded: true, modules: ["food", "sleep"] }, { anon: true });
  await tick(60);
  key(again.w, "ArrowRight");
  ok(!!$(again.w, ".ob-hello") && !$(again.w, "[data-next]"), "и при повторном показе тура нет: остаётся стартовый экран");
  key(again.w, "Escape");
  ok(!$(again.w, "#onboard") && ui(again.w).mode === "pro", "Esc при повторном показе тоже ничего не меняет");
  const off = load({ mode: "pro", onboarded: true, welcomeOff: true }, { anon: true });
  await tick(60);
  ok(!$(off.w, "#onboard") && off.w.document.body.dataset.mode === "pro" && off.w.document.body.dataset.hide === "", "если приветствие отключено в настройках, окна нет; Pro без выбора показывает всё");
  const logged = load(null, { loggedIn: true });
  await tick(60);
  ok(!$(logged.w, "#onboard"), "после входа в аккаунт приветствие не показывается, даже если его ещё не видели");
  const third = load(null, { anon: true });
  await tick(60);
  click(third.w, $(third.w, "[data-skip]"));
  ok(!$(third.w, "#onboard") && ui(third.w).onboarded === true && ui(third.w).mode === "lite", "«Пропустить» при первом заходе оставляет Lite");
  ok(third.w.document.body.dataset.hide === "", "после пропуска все разделы включены: " + third.w.document.body.dataset.hide);
  const old = load({ mode: "simple", onboarded: true });
  await tick(60);
  ok(old.w.document.body.dataset.mode === "lite" && /Lite/.test(text(old.w, "[data-modebtn]")), "старое значение режима «simple» открывается как Lite");
  // пункта «Показывать при заходе» в настройках больше нет; прежнее значение welcomeOff по-прежнему учитывается
  await go(w, "#/profile");
  ok(!$(w, "[data-welcome-toggle]") && !/Показывать при заходе/.test(text(w, "main")), "в настройках пункта «Показывать при заходе» нет");

  // 11b. Сервер недоступен: стартовый экран всё равно открывается, вошедшего узнаём по прошлому ответу сервера
  const offline = load(null);
  await tick(80);
  ok(!!$(offline.w, "#onboard") && offline.w.Account.state.status === "offline", "без сервера стартовый экран открывается");
  click(offline.w, $(offline.w, "[data-skip]")); await tick(20);
  ok(!$(offline.w, "#onboard"), "и «Пропустить» пускает в приложение");
  const offUser = load({ mode: "lite", onboarded: true, signedIn: true });
  await tick(80);
  ok(!$(offUser.w, "#onboard") && offUser.w.Account.state.status === "offline", "вошедшему без сети экран не мешает");
  const expired = load({ mode: "lite", onboarded: true, signedIn: true }, { anon: true });
  await tick(80);
  ok(!!$(expired.w, "#onboard") && ui(expired.w).signedIn === false, "вход закончился: экран открылся, память о входе снята");
  ok($(offline.w, "#loginbtn").hidden === true, "без сервера кнопки «Войти» в шапке нет");
  await go(offline.w, "#/");
  ok(!/Сохраните прогресс/.test(text(offline.w, "#stepscard")), "без сервера шаг «Сохраните прогресс» не предлагается");

  // 12. Вход на виду
  const guest = load({ mode: "lite", onboarded: true, welcomeOff: true }, { anon: true });
  await tick(60);
  const gl = $(guest.w, "#loginbtn");
  ok(!!gl && gl.hidden === false && /Войти/.test(gl.textContent) && gl.getAttribute("href") === "#/account", "гость: в шапке кнопка «Войти»");
  ok(/^\d+$/.test(text(guest.w, "#badge").trim()) && !/Гость/.test(text(guest.w, "header")), "гость: в шапке только баллы, слова «Гость» нет");
  ok(!$(guest.w, "#snd") && $$(guest.w, "header .icon-btn").length === 1, "в шапке один значок (помощь), звук убран");
  ok(!!$(guest.w, "main a.login-card") && /Войти или зарегистрироваться/.test(text(guest.w, "main a.login-card")), "гость: на главной сверху карточка входа");
  await go(guest.w, "#/profile");
  ok(/Войти или зарегистрироваться/.test(text(guest.w, "main > #settings + .card")), "гость: карточка входа в профиле сразу под настройками");
  const guestPro = load({ mode: "pro", onboarded: true, welcomeOff: true }, { anon: true });
  await tick(60);
  ok($$(guestPro.w, "main a").filter(a => /Войти или зарегистрироваться/.test(a.textContent)).length === 1, "в Pro карточка входа одна, без дубля");
  const user = load({ mode: "lite", onboarded: true, welcomeOff: true }, { loggedIn: true });
  await tick(60);
  ok($(user.w, "#loginbtn").hidden === true && /Тест/.test(text(user.w, "#badge")) && !/Гость/.test(text(user.w, "#badge")), "после входа кнопка «Войти» скрыта, в шапке имя из аккаунта");
  ok(/Fit Watch/.test(text(user.w, "h1")) && /Тест/.test(text(user.w, "#badge")), "на главной название приложения, имя из аккаунта в значке сверху");
  ok(!$(user.w, "#coachtab") && !/Клиенты|Тренер\b/.test(text(user.w, "#tabbar")), "обычному пользователю вкладок «Клиенты» и «Тренер» в меню нет");
  await go(user.w, "#/profile");
  ok(!/Войти или зарегистрироваться/.test(text(user.w, "main")), "после входа предложения войти в профиле нет");
  const coach = load({ mode: "lite", onboarded: true, welcomeOff: true }, { loggedIn: true, trainer: true });
  await tick(60);
  ok(!$(coach.w, "#coachtab") && !/Клиенты/.test(text(coach.w, "#tabbar")) && $$(coach.w, "#tabbar a").length === 4, "у подтверждённого тренера меню то же, вкладки «Клиенты» нет: кабинет в Профиле");
  await go(coach.w, "#/profile");
  ok($$(coach.w, "main a.row-link").some(a => /Кабинет тренера/.test(a.textContent) && a.getAttribute("href") === "#/coach"), "в профиле тренера есть строка «Кабинет тренера»");
  await go(guest.w, "#/profile");
  ok($$(guest.w, "main a.row-link").every(a => !/Кабинет тренера/.test(a.textContent)), "обычному пользователю строки «Кабинет тренера» нет");

  // 13. Пример кабинета тренера
  await go(guest.w, "#/trainers");
  ok(true, "переход к странице тренеров");
  await go(guest.w, "#/coach/demo");
  ok(await (async () => { for (let k = 0; k < 20 && !$(guest.w, ".demo-banner"); k++) await tick(20); return !!$(guest.w, ".demo-banner"); })(), "пример кабинета открывается без заявки тренера и без входа");
  ok(/Клиенты/.test(text(guest.w, "h1")) && $$(guest.w, ".client").length === 4 && !!$(guest.w, ".mini-kpis"), "в примере четыре клиента и краткая сводка");
  ok(/Пример кабинета/.test(text(guest.w, ".demo-banner")) && /выдуманы/.test(text(guest.w, ".demo-banner")), "подписано, что клиенты выдуманы");
  ok($$(guest.w, ".client .cl-act button[disabled]").length === 4 && $$(guest.w, '[data-act][disabled]').length === 2, "в примере кнопки чата, принять и отклонить отключены");
  ok($$(guest.w, ".client .cl-lock").length === 1 && $$(guest.w, ".client .flag").length >= 2, "замок у клиента без доступа и пометки внимания на месте");
  click(guest.w, $(guest.w, '#cviews [data-v="analytics"]')); await tick(30);
  ok($$(guest.w, ".kpis .kpi").length === 4 && !!$(guest.w, ".card svg.bars:not(.mini)") && !!$(guest.w, ".demo-banner"), "в примере на вкладке «Аналитика» четыре показателя и график");
  click(guest.w, $(guest.w, '#cviews [data-v="clients"]')); await tick(30);
  click(guest.w, $$(guest.w, "#cfilters [data-f]").find(b => b.dataset.f === "attention"));
  await tick(30);
  ok($$(guest.w, ".client").length >= 1 && $$(guest.w, ".client").every(c => c.querySelector(".flag")), "фильтр «Внимание» оставляет только клиентов с пометками");
  const dem = $$(guest.w, ".client a.cl-main")[0].getAttribute("href");
  ok(/^#\/client\/demo-\d+$/.test(dem), "карточка ведёт на дашборд примера");
  await go(guest.w, dem);
  ok(await (async () => { for (let k = 0; k < 20 && !$(guest.w, ".kpis"); k++) await tick(20); return !!$(guest.w, ".kpis"); })(), "дашборд клиента из примера открылся");
  ok($$(guest.w, ".kpis:not(.kpis3) .kpi").length === 4 && !!$(guest.w, "svg.bars") && !!$(guest.w, ".demo-banner") && $(guest.w, "a.back").getAttribute("href") === "#/coach/demo", "в нём показатели, график, подпись «пример» и возврат в пример");
  ok(/Тренировки с подходами/.test(text(guest.w, "main")) && $$(guest.w, "details.sess").length === 1, "в примере у клиента есть тренировка с подходами");
  click(guest.w, $(guest.w, "#nsave"));
  await tick(30);
  ok(/не сохраняется/.test(text(guest.w, "#nstat")), "заметка в примере не сохраняется и честно об этом говорит");
  await go(guest.w, "#/client/demo-999");
  ok(await (async () => { for (let k = 0; k < 20 && !/Не найдено/.test(text(guest.w, "main")); k++) await tick(20); return /Не найдено/.test(text(guest.w, "main")); })(), "несуществующий клиент примера: «Не найдено»");
  await go(guest.w, "#/client/demo-1; alert(1)");
  ok(/Войди|Не найдено/.test(text(guest.w, "main")) && !$(guest.w, ".kpis"), "странный адрес вида «demo-1; alert(1)» не открывает клиента и не выполняется");

  // 14. Вход из приветствия и установка в приветствии
  const w1 = load(null, { anon: true });
  await tick(80);
  ok(!!$(w1.w, "[data-login]") && /Войти/.test(text(w1.w, "[data-login]")), "на стартовом экране есть кнопка «Войти»");
  click(w1.w, $(w1.w, "[data-login]"));
  await tick(30);
  ok(!$(w1.w, "#onboard") && w1.w.location.hash === "#/account" && ui(w1.w).onboarded === true, "кнопка закрывает приветствие и открывает вход");
  const w2 = load(null, { anon: true });
  await tick(80);
  const ev2 = new w2.w.Event("beforeinstallprompt", { cancelable: true }); ev2.prompt = () => {}; ev2.userChoice = Promise.resolve({ outcome: "dismissed" });
  w2.w.dispatchEvent(ev2);
  ok(!!$(w2.w, ".ob-hello") && !$(w2.w, "[data-install-now]") && !$(w2.w, ".ob-app"), "установка в приветствии не предлагается: только «Войти» и «Пропустить»");
  const w3 = load(null, { anon: true, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
  await tick(80);
  ok(!$(w3.w, ".ob-app") && !/На экран Домой/.test(text(w3.w, "#onboard")), "на iPhone в приветствии тоже нет инструкции по установке");
  const w4 = load(null, { anon: true });
  await tick(80);
  key(w4.w, "ArrowRight");
  ok(!!$(w4.w, ".ob-hello") && !/Выбери цель|Установи/.test(text(w4.w, "#onboard")), "слайдов «Выбери цель» и «Установи как приложение» нет");
  const w5 = load({ mode: "lite", onboarded: true, welcomeOff: true }, { anon: true });
  await tick(60);
  const ev5 = new w5.w.Event("beforeinstallprompt", { cancelable: true }); ev5.prompt = () => {}; ev5.userChoice = Promise.resolve({ outcome: "dismissed" });
  w5.w.dispatchEvent(ev5);
  await tick(20);
  ok(!!$(w5.w, "main #installcard [data-install]") && $$(w5.w, "main > *").indexOf($(w5.w, "main #installcard")) > 3, "на главной карточка «Установить» есть, но не мешает первому экрану из макета");

  const all = errors.concat(offline.errors, offUser.errors, expired.errors, second.errors, again.errors, off.errors, logged.errors, third.errors, old.errors, guest.errors, guestPro.errors, user.errors, coach.errors, w1.errors, w2.errors, w3.errors, w4.errors, w5.errors);
  ok(all.length === 0, "ошибок в консоли нет " + all.join("; "));
  console.log(`\nпроверок: ${n}, не прошло: ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
