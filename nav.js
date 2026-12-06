// Навигация: какой раздел меню горит и куда ведёт «Назад» (docs/product/LOGIC.md, пакет B). Чистые функции: адрес, история браузера и страница живут в app.js.
// Цепочка — экраны в порядке переходов [{h, t}]: h — адрес, t — заголовок экрана, запомненный, когда с него ушли.
// Раздел меню — раздел первого экрана цепочки: экран, открытый из раздела, остаётся в нём, а корень раздела начинает цепочку заново.
(function (root) {
  "use strict";
  // Четыре раздела меню одинаковы для всех ролей: Главная, Тренировки, Питание, Профиль (ТЗ от 09.11).
  // Тренер, клиенты и «Мой тренер» живут внутри Профиля.
  const ROOT = { home: "#/", workouts: "#/programs", food: "#/food", profile: "#/profile" };
  const ROOT_NAME = { home: "Главная", workouts: "Тренировки", food: "Питание", profile: "Профиль" };
  // Раздел по прямой ссылке, когда человек пришёл не из приложения. Помощник (trainer) держит раздел, откуда открыт, а напрямую он на Главной.
  const TABLE = {
    home: ["", "checkin", "trainer"],
    workouts: ["programs", "p", "d", "e", "x", "library", "machines", "me", "plan", "pd", "log", "go", "session", "stats", "quick", "premium", "pp", "ppd", "tabata", "fit", "cardio", "ready"],
    food: ["food"],
    profile: ["profile", "account", "rating", "body", "sleep", "tariffs", "admin", "ideas", "guide", "become", "trainers", "assigned", "chat", "coach", "client"],
  };
  const WORK = ["go", "log"];   // идущая тренировка: по шагам и списком, это один экран
  // Вкладки одного экрана в адресе (период статистики, вход и регистрация): переключение не копит шаги «Назад».
  const TABS = ["programs", "stats", "rating", "body", "account", "coach"];
  const MAX = 30;
  // Названия экранов, на которых человек ещё не был (родитель при прямом заходе). Где был, берётся заголовок страницы.
  const NAMES = { programs: "Тренировки", p: "Программа", library: "Упражнения", machines: "Тренажёры", plan: "Мой план", me: "Моя цель", stats: "Статистика",
    quick: "Отметка мышц", tabata: "Табата", fit: "Тест формы", cardio: "Кардио", ready: "Готовность сегодня", session: "Итог тренировки", premium: "Расширенные программы", pp: "Программа", assigned: "Задания от тренера", trainers: "Мой тренер",
    coach: "Клиенты", client: "Карточка клиента", chat: "Чат", account: "Аккаунт", rating: "Рейтинг", body: "Мои данные", sleep: "Сон", tariffs: "Подписки",
    admin: "Администратор", ideas: "Идеи команды", guide: "Как пользоваться", checkin: "Отзыв", become: "Я тренер", food: "Питание" };

  const parts = h => String(h || "").replace(/^#?\/?/, "").split("/").filter(Boolean);
  const norm = h => "#/" + parts(h).join("/");
  const isWork = h => WORK.includes(parts(h)[0]);
  // Адрес, который сразу уводит дальше (начать день по шагам, задание, «Добавить в тренировку»): его место занимает экран, куда он увёл.
  const passing = h => { const [a, b, c] = parts(h); return (a === "go" && !!c) || (a === "log" && b === "ex"); };

  // coach остался в сигнатуре для совместимости: раздел меню от роли больше не зависит.
  function tabOf(h) {
    const a = parts(h)[0] || "";
    return Object.keys(TABLE).find(k => TABLE[k].includes(a)) || "home";
  }
  function isRoot(h) {
    const [a, b] = parts(h);
    if (!a) return true;
    if (a === "programs") return true;                 // виды тренировок — вкладки того же экрана
    if (a === "food" || a === "profile") return !b;
    return false;
  }
  // Родитель при прямом заходе: понятная иерархия, иначе корень раздела. null — знает сама страница, её ссылка остаётся запасной.
  function parentOf(h, coach) {
    const [a, b] = parts(h);
    if (a === "p" || a === "plan" || a === "premium") return "#/programs";
    if (a === "d" || a === "e") return b ? "#/p/" + b : "#/programs";
    if (a === "x") return "#/library";
    if (a === "machines" && b) return "#/machines";
    if (a === "pd") return "#/plan";
    if (a === "pp") return "#/premium";
    if (a === "ppd") return b ? "#/pp/" + b : "#/premium";
    if (a === "session" || a === "quick") return "#/stats";
    if (a === "assigned") return "#/trainers";
    if (a === "trainers") return "#/profile";
    if (a === "coach" && b !== "demo") return "#/profile";
    if (a === "client") return /^demo-/.test(b || "") ? "#/coach/demo" : "#/coach";
    if (a === "chat" || a === "coach") return null; // чат клиента ведёт к тренеру, чат тренера в карточку клиента; пример кабинета туда, откуда его открывают
    if (a === "food") return "#/food";
    return ROOT[tabOf(h, coach)];
  }
  const sameScreen = (x, y) => {
    const [a, b] = parts(x), [c, d] = parts(y);
    if (WORK.includes(a) && WORK.includes(c)) return true;
    return a === c && TABS.includes(a) && (b === "demo") === (d === "demo");
  };
  // Цепочка после перехода на h. swap: экран уступает место результату действия (сохранили цель, завершили тренировку, вошли).
  function step(trail, h, opts) {
    const o = opts || {};
    if (isRoot(h, o.coach)) return [{ h }];
    let t = (Array.isArray(trail) ? trail : []).slice();
    if (t.length && passing(t[t.length - 1].h) && t[t.length - 1].h !== h) t.pop();
    if (o.swap && t.length && !isRoot(t[t.length - 1].h, o.coach)) t.pop(); // корень раздела остаётся началом цепочки
    const n = t.length;
    if (!n) return [{ h }];
    if (t[n - 1].h === h) return t;
    if (n > 1 && t[n - 2].h === h) return t.slice(0, -1);   // вернулся на предыдущий экран: это шаг назад
    if (sameScreen(t[n - 1].h, h)) return t.slice(0, -1).concat({ h });
    return t.concat({ h }).slice(-MAX);
  }
  // Название экрана для ссылки «Назад».
  function nameOf(h, t, coach) {
    const [a, b] = parts(h);
    if (isRoot(h, coach)) return ROOT_NAME[tabOf(h, coach)];
    if (WORK.includes(a)) return "Тренировка";
    if (a === "trainer") return "Помощник";
    if (a === "coach" && b === "demo") return "Пример кабинета";
    if (t) return t;
    const P = (root.PROGRAMS || []).find(x => x.id === b), C = root.Catalog, M = root.Machines;
    if (a === "p" && P) return P.title;
    if (a === "x" && C && C.byId(b)) return C.byId(b).title;
    if (a === "machines" && b && M && M.byId(b)) return M.byId(b).title;
    return NAMES[a] || "Назад";
  }

  const api = { ROOT, ROOT_NAME, TABLE, parts, norm, isWork, passing, tabOf, isRoot, parentOf, step, nameOf };
  root.Nav = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
