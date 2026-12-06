// Сервис-воркер FitWatch: открывает приложение без сети и ускоряет запуск.
// Правила безопасности: запросы к /api/ и чужие адреса он не трогает вообще, ничего личного не кэширует.
// Статика берётся сначала из сети (всегда свежая версия). Кэш — целая оболочка одной версии, записанная при установке:
// без сети приложение открывается из неё, а не из смеси старых и новых файлов. Зависшая сеть ждёт не больше 4 секунд.
const VERSION = "fw-1.4.0";
// Тяжёлое и неизменное (3D-модель и библиотеки) хранится отдельно и не удаляется при смене версии: сначала кэш, при первой загрузке сеть.
const STATIC = "fw-3d-2";
const SHELL = [
  "/", "/index.html", "/style.css", "/manifest.webmanifest",
  "/data.js", "/catalog.js", "/machines.js", "/nutrition.js", "/recipes.js", "/planner.js", "/body.js", "/body3d.js", "/ideas.js", "/achievements.js", "/fx.js", "/engine.js", "/tree.js",
  "/photo.js", "/charts.js", "/stats.js", "/units.js", "/tabata.js", "/fitcheck.js", "/cardio.js", "/ready.js", "/weightloss.js", "/music.js", "/voice.js", "/music/manifest.json", "/voice/manifest.json", "/store.js", "/nav.js", "/icons.js", "/guide.js", "/pwa.js", "/account.js", "/pages.js", "/pages-account.js", "/pages-trainers.js", "/pages-coach.js", "/pages-stats.js", "/pages-go.js", "/pages-guide.js", "/pages-fit.js", "/pages-cardio.js", "/pages-ready.js", "/app.js",
  "/img/tile-strength.jpg", "/img/tile-cardio.jpg", "/img/tile-stretch.jpg", "/img/prog-start.jpg", "/img/prog-tech.jpg", "/img/prog-stretch.jpg", "/img/prog-run.jpg", "/img/prog-travel.jpg", "/img/machine.jpg", "/img/start-people.webp", "/img/mat.jpg", "/img/leaves.jpg", "/img/medal.jpg", "/img/cup.jpg", "/img/crown.jpg", "/img/bowl.jpg", "/img/salmon.jpg", "/img/berries.jpg", "/img/glass.jpg", "/img/leaf-food.jpg", "/img/bed.jpg", "/img/plate.jpg",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png", "/icons/favicon-32.png",
];

self.addEventListener("install", e => {
  // Всё или ничего: если хоть один файл не скачался, новая версия не ставится и работает прежняя.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== STATIC).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const TIMEOUT_MS = 4000;
// Адрес с ?v=… (сброс кэша браузера) ищется в кэше без хвоста: в оболочке файлы записаны без него, иначе без сети картинка входа не открывалась.
const fromCache = req => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === "navigate" ? caches.match("/index.html") : null));

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Записанные фразы голоса и треки: тяжёлые и неизменные (новая версия — новая папка), поэтому сначала кэш. Список наборов — всегда из сети.
  if (url.pathname.startsWith("/vendor/") || url.pathname.startsWith("/models/") || ((url.pathname.startsWith("/voice/") || url.pathname.startsWith("/music/")) && !url.pathname.endsWith(".json"))) {
    e.respondWith(caches.open(STATIC).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const r = await fetch(req); if (r.status === 200) c.put(req, r.clone()).catch(() => {}); return r; // частичный ответ (206) кэш не принимает
    }));
    return;
  }
  e.respondWith((async () => {
    const net = fetch(req);
    try {
      const first = await Promise.race([net, new Promise(r => setTimeout(r, TIMEOUT_MS, "timeout"))]);
      if (first !== "timeout") return first;
      return (await fromCache(req)) || (await net); // сеть зависла: сохранённая копия, если есть
    } catch (err) {
      return (await fromCache(req)) || Response.error();
    }
  })());
});
