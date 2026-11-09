// Сборка фото FitWatch: вырезка человека, перекраска одежды в цвета сайта, тёмный фон.
// Запуск: FW_PHOTO_WORK=<папка> node scripts/photos/build-photos.js [имя ...]. Результат: <папка>/photo-out, готовые файлы копируются в img/.
// Рабочая папка задаётся переменной FW_PHOTO_WORK. В ней лежат: hi3/<номер>.jpg (исходники с pexels.com, ширина 3000),
// models/isnet.onnx (rembg isnet-general-use), models/segformer.onnx (mattmdjaga/segformer_b2_clothes),
// tools-node/ (npm i onnxruntime-node sharp opentype.js @fontsource/oswald). Сами инструменты в проект и на сайт не входят.
const L = require("./seglib.js"), fs = require("fs");
const SP = process.env.FW_PHOTO_WORK || __dirname, OUT = SP + "/photo-out"; fs.mkdirSync(OUT, { recursive: true });
const { ss } = L, sharp = L.sharp;
const LIME = [182, 228, 63], LIMEHI = [228, 247, 160];
const SRC = id => `${SP}/hi3/${id}.jpg`;
const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);

// ---------- заготовка: кадр, контур, части ----------
async function prep(id, crop, width, res) {
  const img = await L.load(SRC(id), crop, width), n = img.w * img.h;
  const rgb = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) rgb[i] = img.rgb[i];
  const a = await L.alpha(img), p = await L.parts(img, res || 1024), Y = L.luma(img.rgb, n);
  return { w: img.w, h: img.h, n, rgb, a, p, Y };
}
const bandOf = (c, k) => { const o = new Float32Array(c.n); for (let i = 0; i < c.n; i++) o[i] = c.rgb[i * 3 + k]; return o; };
// Цвет на краю: заменяем смесь с фоном цветом изнутри фигуры, чтобы не было светлой каймы.
function decontaminate(c, a) {
  const { w, h, n } = c, wt = new Float32Array(n); for (let i = 0; i < n; i++) wt[i] = ss(0.75, 1, a[i]);
  const den = L.blur(wt, w, h, 9), t = new Float32Array(n);
  for (let k = 0; k < 3; k++) {
    const b = bandOf(c, k), m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = b[i] * wt[i];
    const num = L.blur(m, w, h, 9);
    for (let i = 0; i < n; i++) { const e = 1 - wt[i]; if (e > 0 && den[i] > 0.002) c.rgb[i * 3 + k] = b[i] * (1 - e) + (num[i] / den[i]) * e; }
  }
}
function tighten(a, lo, hi) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = ss(lo, hi, a[i]); return o; }
// Нормальный для тёмного фона свет: чуть глубже тени, ниже яркость, по краю мягкая тень.
function lowKey(c, a, gamma, gain, rim) {
  const e = L.blur(a, c.w, c.h, 14);
  for (let i = 0; i < c.n; i++) { const r = 1 - rim * (1 - ss(0.5, 0.97, e[i])); for (let k = 0; k < 3; k++) c.rgb[i * 3 + k] = Math.pow(Math.max(0, c.rgb[i * 3 + k]) / 255, gamma) * 255 * gain * r; }
}
// Перекраска ткани: цвет base, тени и складки берутся из яркости снимка (t = 1 — полный цвет).
function tint(c, i, base, t, m, hi) {
  const o = i * 3, s = t < 1 ? Math.pow(Math.max(t, 0), 1.25) : 1, e = t > 1 ? Math.min(0.75, (t - 1) * 2.4) : 0, H = hi || LIMEHI;
  for (let k = 0; k < 3; k++) { const v = base[k] * s + (H[k] - base[k]) * e; c.rgb[o + k] = c.rgb[o + k] * (1 - m) + v * m; }
}
function gray(c, i, v, m) { const o = i * 3; for (let k = 0; k < 3; k++) c.rgb[o + k] = c.rgb[o + k] * (1 - m) + (v + (k === 2 ? 1 : 0)) * m; }
const localMean = (c, r) => L.blur(c.Y, c.w, c.h, r);

// ---------- холст ----------
function canvas(W, H) {
  const o = new Float32Array(W * H * 3), s = [[0x35, 0x35, 0x36], [0x24, 0x24, 0x25], [0x17, 0x17, 0x18]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = (x / W + y / H) / 2, a = t < 0.5 ? s[0] : s[1], b = t < 0.5 ? s[1] : s[2], u = t < 0.5 ? t * 2 : t * 2 - 1;
    const g = Math.exp(-(((x / W - 0.55) / 0.5) ** 2 + ((y / H - 0.42) / 0.52) ** 2)) * 0.09;
    for (let k = 0; k < 3; k++) { const v = a[k] + (b[k] - a[k]) * u; o[(y * W + x) * 3 + k] = v + (LIME[k] - v) * g * (k === 2 ? 0.6 : 1); }
  }
  return { W, H, o };
}
function shadow(cv, cx, cy, rx, ry, s) { for (let y = 0; y < cv.H; y++) for (let x = 0; x < cv.W; x++) { const f = 1 - s * Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)); for (let k = 0; k < 3; k++) cv.o[(y * cv.W + x) * 3 + k] *= f; } }
function paste(cv, c, a, ox, oy) { for (let y = 0; y < c.h; y++) { const Y = y + oy; if (Y < 0 || Y >= cv.H) continue; for (let x = 0; x < c.w; x++) { const X = x + ox; if (X < 0 || X >= cv.W) continue; const i = y * c.w + x, m = a[i]; if (m <= 0) continue; const o = (Y * cv.W + X) * 3; for (let k = 0; k < 3; k++) cv.o[o + k] = cv.o[o + k] * (1 - m) + c.rgb[i * 3 + k] * m; } } }
// Лёгкая резкость на готовом холсте.
function sharpen(cv, amt, r) { const { W, H, o } = cv; for (let k = 0; k < 3; k++) { const b = new Float32Array(W * H); for (let i = 0; i < W * H; i++) b[i] = o[i * 3 + k]; const m = L.blur(b, W, H, r); for (let i = 0; i < W * H; i++) o[i * 3 + k] = b[i] + (b[i] - m[i]) * amt; } }
// Браслет: тёмный ремешок с экраном.
function bandSvg(list) {
  return list.map(([x, y, w, h, deg]) => `<g transform="translate(${x} ${y}) rotate(${deg})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h * 0.22}" fill="url(#bd)"/><rect x="${-w * 0.27}" y="${-h * 0.44}" width="${w * 0.54}" height="${h * 0.88}" rx="${h * 0.14}" fill="#0B0E06" stroke="#B6E43F" stroke-width="${Math.max(1, w * 0.02)}"/><rect x="${-w * 0.17}" y="${-h * 0.2}" width="${w * 0.24}" height="${h * 0.1}" fill="#B6E43F"/><rect x="${-w * 0.17}" y="${-h * 0.02}" width="${w * 0.34}" height="${h * 0.1}" fill="#B6E43F"/><rect x="${-w * 0.17}" y="${h * 0.16}" width="${w * 0.17}" height="${h * 0.1}" fill="#B6E43F"/></g>`).join("");
}
async function finish(cv, name, bands, q) {
  const b = Buffer.alloc(cv.W * cv.H * 3); for (let i = 0; i < b.length; i++) b[i] = clamp(cv.o[i]);
  let s = sharp(b, { raw: { width: cv.W, height: cv.H, channels: 3 } });
  if (bands && bands.length) { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cv.W}" height="${cv.H}"><defs><linearGradient id="bd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#060706"/><stop offset=".5" stop-color="#2E312C"/><stop offset="1" stop-color="#060706"/></linearGradient></defs>${bandSvg(bands)}</svg>`; s = sharp(await s.png().toBuffer()).composite([{ input: Buffer.from(svg) }]); }
  await s.jpeg({ quality: q || 82, mozjpeg: true, chromaSubsampling: "4:4:4" }).toFile(`${OUT}/${name}.jpg`);
  console.log("ok", name, fs.statSync(`${OUT}/${name}.jpg`).size);
}

// ---------- кадры ----------
const R = {};
R["tile-strength"] = async () => {
  const W = 1080, H = 930, c = await prep("4587364", [620, 0, 2380, 2000], 1107), s = 1107 / 2380;
  const a = tighten(c.a, 0.12, 0.92); decontaminate(c, a);
  const pants = await c.p.mask("pants"), top = await c.p.mask("top", "dress"), shoes = await c.p.mask("shoeL", "shoeR");
  const arms = await c.p.mask("armL", "armR", "face", "hair"), mean = localMean(c, 26);
  const P = q => q.map(v => [(v[0] - 620) * s, v[1] * s]);
  const db = await L.poly([P([[1180, 280], [1420, 300], [1560, 200], [1660, 260], [1680, 400], [1580, 500], [1320, 620], [1160, 640], [1120, 520]])], c.w, c.h, 2);
  const box = await L.poly([P([[1120, 1740], [2500, 1740], [2520, 2000], [1100, 2000]])], c.w, c.h, 2);
  const legZone = await L.poly([P([[1220, 1090], [1700, 1060], [2400, 1020], [2480, 1320], [2200, 1420], [2110, 1480], [2095, 1735], [1960, 1735], [1900, 1560], [1760, 1640], [1640, 1640], [1520, 1500], [1420, 1230]])], c.w, c.h, 2);
  for (let i = 0; i < c.n; i++) {
    const y = c.Y[i];
    if (db[i] > 0.02 && arms[i] < 0.5 && a[i] > 0.2) { const r = c.rgb[i * 3], b = c.rgb[i * 3 + 2]; const skin = ss(40, 62, r - b); tint(c, i, LIME, y / 0.78, db[i] * (1 - skin)); }
    if (legZone[i] > 0.02 && a[i] > 0.02) { const r = c.rgb[i * 3], b = c.rgb[i * 3 + 2], m = legZone[i] * ss(0.36, 0.56, y) * ss(62, 44, r - b); if (m > 0) tint(c, i, LIME, (y / 0.86) * (0.97 + (y - mean[i]) * 1.6), m); }
    if (box[i] > 0.02 && shoes[i] < 0.5) gray(c, i, 16 + y * 62, box[i] * 0.97);
    if (top[i] > 0.6 && y > 0.3 && ((i / c.w) | 0) < 930 * s) gray(c, i, 24, ss(0.3, 0.5, y) * top[i]);
  }
  const sw = await L.poly([P([[1630, 1672], [1800, 1672], [1800, 1772], [1630, 1772]]), P([[2040, 1780], [2160, 1780], [2160, 1898], [2040, 1898]])], c.w, c.h, 1.2);
  for (let i = 0; i < c.n; i++) if (sw[i] > 0.02) { const y = c.Y[i], up = ss(0.3, 0.46, y); if (up > 0) gray(c, i, 24, sw[i] * up); }
  lowKey(c, a, 1.14, 0.97, 0.22);
  const cv = canvas(W, H), ox = Math.round((W - c.w) / 2) + 6, oy = 0;
  shadow(cv, W * 0.62, H * 0.985, W * 0.34, H * 0.06, 0.62);
  paste(cv, c, a, ox, oy); sharpen(cv, 0.5, 2);
  await finish(cv, "tile-strength", [[413, 282, 58, 24, -34]]);
};
R["tile-cardio"] = async () => {
  const W = 1080, H = 930, crop = [0, 250, 3000, 3880], s = H / 3880, c = await prep("32317376", crop, Math.round(3000 * s));
  const a = new Float32Array(c.n), rope = new Float32Array(c.n), person = await c.p.mask("hair", "face", "top", "dress", "pants", "armL", "armR", "legL", "legR", "shoeL", "shoeR");
  const pz = L.blur(person, c.w, c.h, 5);
  for (let i = 0; i < c.n; i++) { const body = ss(0.12, 0.5, pz[i]); a[i] = ss(0.14, 0.9, c.a[i]) * body; rope[i] = Math.min(1, c.a[i] * 2.4) * (1 - body) * (((i / c.w) | 0) > c.h * 0.4 ? 1 : 0); }
  decontaminate(c, a);
  const top = await c.p.mask("top", "dress"), pants = await c.p.mask("pants"), shoes = await c.p.mask("shoeL", "shoeR"), hair = await c.p.mask("hair"), mean = localMean(c, 20);
  const R0 = bandOf(c, 0), Rm = L.blur(R0, c.w, c.h, 16), topZ = L.blur(top, c.w, c.h, 7);
  for (let i = 0; i < c.n; i++) {
    const y = c.Y[i], r = R0[i] / 255;
    if (pants[i] > 0.02) tint(c, i, LIME, (r / 0.92) * (1 + (R0[i] - Rm[i]) / 255 * 1.6), pants[i]);
    { const sat = Math.max(c.rgb[i * 3], c.rgb[i * 3 + 1], c.rgb[i * 3 + 2]) - Math.min(c.rgb[i * 3], c.rgb[i * 3 + 1], c.rgb[i * 3 + 2]), m = Math.max(top[i] * ss(0.2, 0.4, y), ss(0.1, 0.3, topZ[i]) * ss(0.5, 0.68, y) * ss(70, 44, sat)); if (m > 0.01) gray(c, i, 15 + Math.pow(y, 2.4) * 40, m); }
    if (shoes[i] > 0.02) gray(c, i, 10 + Math.pow(y, 1.6) * 58, shoes[i]);
    if (hair[i] > 0.02) { const o = i * 3, t = Math.max(0.2, 0.32 + y * 2.6 + (y - mean[i]) * 3), st = 0.5 + 0.5 * Math.sin(((i % c.w) * 0.9 + ((i / c.w) | 0) * 0.35) * 0.5); const col = [172 + 40 * st, 132 + 44 * st, 92 + 40 * st]; for (let k = 0; k < 3; k++) c.rgb[o + k] = c.rgb[o + k] * (1 - hair[i]) + col[k] * Math.min(1.1, t) * hair[i]; }
    // красноватый свет зала с кожи
    const o = i * 3, sk = a[i]; c.rgb[o] = c.rgb[o] * (1 - 0.05 * sk); c.rgb[o + 1] *= 1 + 0.02 * sk; c.rgb[o + 2] *= 1 + 0.03 * sk;
  }
  lowKey(c, a, 1.02, 1.04, 0.1);
  const cv = canvas(W, H), ox = Math.round((W - c.w) / 2), oy = 0;
  shadow(cv, W * 0.5, H * 0.955, W * 0.17, H * 0.03, 0.55);
  // скакалка лаймовая, чуть толще исходной
  const rw = L.blur(rope, c.w, c.h, 1.2);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const i = y * c.w + x, m = Math.min(1, rw[i] * 1.8) * 0.95, X = x + ox; if (m <= 0.02 || X < 0 || X >= W || (X > W * 0.36 && X < W * 0.64 && y < H * 0.9)) continue; const o = (y * W + X) * 3; for (let k = 0; k < 3; k++) cv.o[o + k] = cv.o[o + k] * (1 - m) + LIME[k] * m; }
  paste(cv, c, a, ox, oy); sharpen(cv, 0.45, 2);
  await finish(cv, "tile-cardio", [[722, 380, 46, 21, -41]]);
};
R["tile-stretch"] = async () => {
  const W = 960, H = 930, crop = [0, 0, 3000, 4180], s = H / 4180, c = await prep("4482961", crop, Math.round(3000 * s));
  const a = tighten(c.a, 0.1, 0.92); decontaminate(c, a);
  const top = await c.p.mask("top", "dress"), mean = localMean(c, 20), yCut = Math.round(3700 * s);
  for (let i = 0; i < c.n; i++) {
    const y = c.Y[i], Y = (i / c.w) | 0, r = c.rgb[i * 3], b = c.rgb[i * 3 + 2];
    if (Y > yCut && a[i] > 0.05) { const m = ss(46, 30, r - b) * ss(0.4, 0.56, y); if (m > 0) tint(c, i, LIME, (y / 0.8) * (0.97 + (y - mean[i]) * 1.6), m); }
    if (top[i] > 0.6 && y > 0.3) gray(c, i, 26, ss(0.3, 0.5, y) * top[i]);
  }
  lowKey(c, a, 1.12, 0.98, 0.2);
  const cv = canvas(W, H), ox = Math.round((W - c.w) / 2) - 10, oy = 0;
  paste(cv, c, a, ox, oy); sharpen(cv, 0.5, 2);
  await finish(cv, "tile-stretch", []);
};
R["prog-tech"] = async () => {
  const W = 1080, H = 930, c = await prep("4587355", [230, 0, 2322, 2000], W);
  const a = tighten(c.a, 0.12, 0.92); decontaminate(c, a);
  const pants = await c.p.mask("pants"), top = await c.p.mask("top", "dress"), mean = localMean(c, 18), s = W / 2322;
  const P = q => q.map(v => [(v[0] - 230) * s, v[1] * s]);
  const logo = await L.poly([P([[1500, 720], [1760, 720], [1760, 860], [1500, 860]])], c.w, c.h, 3);
  for (let i = 0; i < c.n; i++) {
    const y = c.Y[i], o = i * 3, r = c.rgb[o], g = c.rgb[o + 1], b = c.rgb[o + 2];
    const blue = ss(30, 70, b - r) * ss(10, 40, b - g); if (blue > 0 && a[i] > 0.1) tint(c, i, LIME, Math.max(y, b / 255 * 0.8) / 0.62, blue);
    if (pants[i] > 0.02) { const m = pants[i] * ss(0.42, 0.62, y); if (m > 0) tint(c, i, LIME, (y / 0.86), m); }
    if (logo[i] > 0.02 && y > 0.24) gray(c, i, 22, logo[i] * ss(0.24, 0.42, y));
  }
  lowKey(c, a, 1.12, 0.98, 0.2);
  const cv = canvas(W, H); paste(cv, c, a, 0, H - c.h); sharpen(cv, 0.45, 2);
  await finish(cv, "prog-tech", []);
};
function limeRim(c, a, dark, k) {
  const e = L.blur(a, c.w, c.h, 7);
  for (let i = 0; i < c.n; i++) { const r = (1 - ss(0.45, 0.95, e[i])) * a[i] * dark[i] * k * (((i / c.w) | 0) < c.h * (c.rimTo || 1) ? 1 : 0); if (r > 0) for (let q = 0; q < 3; q++) c.rgb[i * 3 + q] = c.rgb[i * 3 + q] * (1 - r) + LIME[q] * r; }
}
async function studio(name, id, crop, width, ox, oy, opt) {
  const W = 1080, H = 930, c = await prep(id, crop, width);
  const a = tighten(c.a, 0.12, 0.92); decontaminate(c, a);
  const Y0 = Float32Array.from(c.Y), dark = new Float32Array(c.n); for (let i = 0; i < c.n; i++) dark[i] = ss(0.34, 0.2, Y0[i]);
  const hair = await c.p.mask("hair"); for (let i = 0; i < c.n; i++) dark[i] *= 1 - hair[i];
  // блики солнца на чёрной ткани гасим
  const pants = await c.p.mask("pants", "dress");
  for (let i = 0; i < c.n; i++) if (pants[i] > 0.02 && Y0[i] > 0.12 && Y0[i] < 0.6) gray(c, i, 20 + Y0[i] * 22, pants[i] * ss(0.12, 0.24, Y0[i]) * ss(0.62, 0.5, Y0[i]));
  lowKey(c, a, 1.14, 0.98, 0.2); c.rimTo = opt && opt.rimTo; limeRim(c, a, dark, 0.8);
  const cv = canvas(W, H); if (opt && opt.shadow) shadow(cv, ...opt.shadow);
  paste(cv, c, a, ox, oy); sharpen(cv, 0.45, 2);
  await finish(cv, name, opt && opt.bands);
}
R["prog-stretch"] = () => studio("prog-stretch", "6739068", [0, 860, 2000, 1960], 950, 65, 0, { shadow: [560, 900, 420, 40, 0.5], rimTo: 0.865 });
// Сцены со смыслом места: комнату и стадион оставляем, только приглушаем под тёмный интерфейс.
async function scene(name, id, crop, opt) {
  const W = 1080, H = 930, img = await L.load(SRC(id), crop, W), n = img.w * img.h, o = new Float32Array(W * H * 3);
  const c = { w: img.w, h: img.h, n, rgb: Float32Array.from(img.rgb), Y: L.luma(img.rgb, n) };
  if (opt.pre) await opt.pre(c);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = Math.min(c.h - 1, y) * W + x, v = 1 - (opt.vig || 0.5) * (((x / W - 0.5) ** 2 + (y / H - 0.5) ** 2) * 2.1);
    const r = c.rgb[i * 3], g = c.rgb[i * 3 + 1], b = c.rgb[i * 3 + 2], l = 0.3 * r + 0.59 * g + 0.11 * b, sat = opt.sat === undefined ? 0.9 : opt.sat;
    [r, g, b].forEach((q, k) => { const t = (l + (q - l) * sat) / 255; o[(y * W + x) * 3 + k] = Math.pow(t, opt.gamma || 1.3) * 255 * (opt.gain || 0.86) * v; });
  }
  const cv = { W, H, o }; sharpen(cv, 0.35, 2); await finish(cv, name, opt.bands);
}
R["prog-travel"] = () => scene("prog-travel", "12603754", [880, 170, 2120, 1826], { gamma: 1.5, gain: 0.8, vig: 0.75, pre: async c => {
  const mat = await L.poly([[[46, 565], [258, 548], [538, 744], [290, 812]]], c.w, c.h, 1), mean = L.blur(c.Y, c.w, c.h, 14);
  for (let i = 0; i < c.n; i++) if (mat[i] > 0.02) { const r = c.rgb[i * 3], b = c.rgb[i * 3 + 2], skin = ss(22, 44, r - b), m = mat[i] * (1 - skin); if (m > 0) tint(c, i, LIME, 0.74 + (c.Y[i] - mean[i]) * 2.4, m); }
} });
R["prog-start"] = () => scene("prog-start", "7900306", [700, 17, 2300, 1983], { gamma: 1.55, gain: 0.8, vig: 0.8, sat: 0.85, pre: async c => {
  const p = await L.parts({ rgb: Buffer.from(Uint8Array.from(c.rgb)), w: c.w, h: c.h }, 1024), d = await p.mask("dress"), mean = L.blur(c.Y, c.w, c.h, 16), cut = Math.round((1830 - 700) * 1080 / 2300), yTop = Math.round(1000 * 1080 / 2300), yBot = Math.round(1800 * 1080 / 2300);
  for (let i = 0; i < c.n; i++) { const x = i % c.w, y = (i / c.w) | 0; if (d[i] < 0.02 || y < yTop || y > yBot) continue; const v = c.Y[i]; if (v > 0.55) continue; if (x > cut) tint(c, i, LIME, (v / 0.34) * (1 + (v - mean[i]) * 2) * 1.06, d[i]); else gray(c, i, 26 + v * 90, d[i]); }
} });
R["prog-run"] = () => scene("prog-run", "8454933", [640, 90, 2140, 1843], { gamma: 1.22, gain: 0.9, sat: 0.82, vig: 0.7 });
R["machine"] = () => scene("machine", "31028213", [560, 60, 2000, 1722], { gamma: 0.8, gain: 1.2, sat: 0.9, vig: 0.3 });

// Люди для стартового экрана: прозрачный фон, цвета экрана (оранжевый топ, тёмная футболка).
R["start-people"] = async () => {
  const X0 = 655, Y0 = 500, CW = 1800, CH = 2475, OW = 1170, s = OW / CW, c = await prep("17917177", [X0, Y0, CW, CH], OW, 1024);
  const a = tighten(c.a, 0.1, 0.9); decontaminate(c, a);
  const top = await c.p.mask("top"), mean = localMean(c, 24), P = q => q.map(v => [(v[0] - X0) * s, (v[1] - Y0) * s]);
  const print = await L.poly([P([[1000, 1290], [1370, 1290], [1370, 1780], [1000, 1780]])], c.w, c.h, 24), split = (1530 - X0) * s, waistF = (2020 - Y0) * s;
  const zone = L.blur(top, c.w, c.h, 9), wClean = new Float32Array(c.n), yClean = new Float32Array(c.n);
  for (let i = 0; i < c.n; i++) { wClean[i] = (i % c.w) < split ? top[i] * (1 - print[i]) * ss(0.5, 0.7, c.Y[i]) : 0; yClean[i] = c.Y[i] * wClean[i]; }
  const num = L.blur(yClean, c.w, c.h, 26), den = L.blur(wClean, c.w, c.h, 26);
  let sy = 0, sw2 = 0; for (let i = 0; i < c.n; i++) { sy += yClean[i]; sw2 += wClean[i]; } const avg = sy / (sw2 || 1);
  for (let i = 0; i < c.n; i++) {
    const x = i % c.w, Y = (i / c.w) | 0, o = i * 3, r = c.rgb[o], g = c.rgb[o + 1], b = c.rgb[o + 2], y = c.Y[i];
    const pink = ss(14, 34, r - g) * ss(-10, 4, b - g) * a[i];
    if (pink > 0) {
      const t = r / 196;
      if (x > split && Y < waistF) tint(c, i, [255, 110, 18], t * (1 + (y - mean[i]) * 1.8), pink, [255, 168, 96]);
      else if (x > split) gray(c, i, 12 + Math.pow(r / 255, 2.4) * 60, pink);
      else gray(c, i, 70 + Math.pow(r / 255, 1.6) * 150, pink);
    }
    const whiteish = ss(40, 22, Math.max(r, g, b) - Math.min(r, g, b)) * ss(0.42, 0.58, y) * ss(0.1, 0.3, zone[i]);
    if (x < split && (top[i] > 0.05 || print[i] > 0.02 || whiteish > 0.02) && (!(pink > 0.5) || print[i] > 0.5)) {
      const low = den[i] > 0.3 ? num[i] / den[i] : avg, d = 15 + Math.pow(Math.max(0, low), 3.2) * 30 + (y - mean[i]) * 30 * (1 - print[i]), m = Math.max(top[i] * ss(0.3, 0.5, y), print[i], whiteish);
      const col = [d * 0.92, d * 0.97, d * 1.22]; for (let k = 0; k < 3; k++) c.rgb[o + k] = c.rgb[o + k] * (1 - m) + col[k] * m;
    }
  }
  const rgba = Buffer.alloc(c.n * 4); for (let i = 0; i < c.n; i++) { for (let k = 0; k < 3; k++) rgba[i * 4 + k] = clamp(c.rgb[i * 3 + k]); rgba[i * 4 + 3] = clamp(a[i] * 255); }
  await sharp(rgba, { raw: { width: c.w, height: c.h, channels: 4 } }).webp({ quality: 86, alphaQuality: 92, smartSubsample: true }).toFile(`${OUT}/start-people.webp`);
  const flat = canvas(c.w, c.h); for (let i = 0; i < c.n; i++) for (let k = 0; k < 3; k++) flat.o[i * 3 + k] = [14, 62, 72][k];
  paste(flat, c, a, 0, 0); await finish({ W: c.w, H: c.h, o: flat.o }, "start-people-preview", []);
  console.log("start", c.w, c.h, fs.statSync(`${OUT}/start-people.webp`).size);
};
// Плавное сжатие области к точке (ax, ay): внутри овала масштаб s без искажений, дальше переход к исходному снимку.
function shrink(buf, W, H, o) {
  // Всё, что внутри keep, остаётся на месте и в сжатие не попадает: граница проходит по пустому фону, поэтому шва нет.
  const keep = o.keep, src = new Float32Array(W * H * 4); for (let i = 0; i < W * H; i++) { if (keep && keep[i] > 0.5) continue; const al = buf[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) src[i * 4 + k] = buf[i * 4 + k] * al; src[i * 4 + 3] = buf[i * 4 + 3]; }
  const out = Buffer.from(buf), g = 1 / o.s - 1;
  const x0 = Math.max(0, Math.floor(o.cx - o.rx * (1 + o.fall))), x1 = Math.min(W - 1, Math.ceil(o.cx + o.rx * (1 + o.fall))), y0 = Math.max(0, Math.floor(o.cy - o.ry * (1 + o.fall))), y1 = Math.min(H - 1, Math.ceil(o.cy + o.ry * (1 + o.fall)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (keep && keep[y * W + x] > 0.5) continue;
    const u = Math.hypot((x - o.cx) / o.rx, (y - o.cy) / o.ry), w = ss(1 + o.fall, 1, u) * (o.fade ? o.fade(x, y) : 1); if (w <= 0) continue;
    const sx = Math.min(W - 1.001, Math.max(0, x + (x - o.ax) * g * w)), sy = Math.min(H - 1.001, Math.max(0, y + (y - o.ay) * g * w)), ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy, i = (iy * W + ix) * 4, v = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) v[k] = (src[i + k] * (1 - fx) + src[i + 4 + k] * fx) * (1 - fy) + (src[i + W * 4 + k] * (1 - fx) + src[i + W * 4 + 4 + k] * fx) * fy;
    const j = (y * W + x) * 4, al = v[3] / 255; for (let k = 0; k < 3; k++) out[j + k] = clamp(al > 0.003 ? v[k] / al : 0); out[j + 3] = clamp(v[3]);
  }
  return out;
}
// Люди со снимка владельца (start-source.png, 852×1846): нарисованные кнопки и полоска iPhone убираются, настоящие кнопки встают на то же место.
R["start-people-owner"] = async () => {
  const src = process.env.FW_START_SOURCE || `${SP}/start-source.png`, { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, d = Float32Array.from(data);
  const pill = (x0, x1, y0, y1) => { const r = (y1 - y0) / 2, cy = (y0 + y1) / 2; for (let x = x0; x <= x1; x++) { const dx = x < x0 + r ? x0 + r - x : x > x1 - r ? x - (x1 - r) : 0, h = Math.sqrt(Math.max(0, r * r - dx * dx)), a = Math.floor(cy - h), b = Math.ceil(cy + h); for (let y = a; y <= b; y++) { const t = (y - a) / Math.max(1, b - a); for (let k = 0; k < 3; k++) d[(y * W + x) * 3 + k] = d[((a - 1) * W + x) * 3 + k] * (1 - t) + d[((b + 1) * W + x) * 3 + k] * t; } } };
  pill(48, 804, 1513, 1629); pill(48, 804, 1645, 1764); pill(268, 584, 1814, 1836);
  const Y0 = 664, ch = H - Y0, crop = Buffer.alloc(W * ch * 3); for (let i = 0; i < crop.length; i++) crop[i] = clamp(d[Y0 * W * 3 + i]);
  const c = { rgb: crop, w: W, h: ch }, a = tighten(await L.alpha(c), 0.08, 0.86), rgba = Buffer.alloc(W * ch * 4);
  for (let i = 0; i < W * ch; i++) { for (let k = 0; k < 3; k++) rgba[i * 4 + k] = crop[i * 3 + k]; rgba[i * 4 + 3] = clamp(a[i] * 255); }
  const OW = 1170, big = await sharp(rgba, { raw: { width: W, height: ch, channels: 4 } }).resize({ width: OW, kernel: "lanczos3" }).sharpen({ sigma: 0.7 }).raw().toBuffer({ resolveWithObject: true });
  // Голова девушки на снимке крупновата: уменьшаем к основанию шеи, лицо сохраняет пропорции.
  const man = await L.poly([[[0, 0], [800, 0], [770, 160], [712, 260], [676, 310], [654, 360], [640, 410], [628, 460], [612, 510], [612, 600], [612, 760], [0, 760]]], big.info.width, big.info.height, 0);
  const head = { ax: 880, ay: 730, cx: 850, cy: 430, rx: 215, ry: 245, fall: 0.55, s: Number(process.env.FW_HEAD || 0.84), keep: man, fade: (x, y) => Math.max(ss(740, 860, x), ss(650, 530, y)) };
  const warped = shrink(big.data, big.info.width, big.info.height, head);
  await sharp(warped, { raw: { width: big.info.width, height: big.info.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 92, smartSubsample: true }).toFile(`${OUT}/start-people.webp`);
  const m = await sharp(`${OUT}/start-people.webp`).metadata(); console.log("start", m.width, m.height, fs.statSync(`${OUT}/start-people.webp`).size);
};
// Пара для стартового экрана из двух лицензионных снимков Pexels: мужчина слева, девушка справа впереди, как на макете.
// Масштаб каждого подбирается по высоте лица, одежда перекрашивается: футболка тёмная, топ оранжевый, леггинсы чёрные.
R["start-people-pexels"] = async () => {
  const OW = 1170, OH = 1623, canvasA = new Float32Array(OW * OH * 4);
  // s — масштаб снимка, cx/cy — центр лица на экране (как на макете). Низ каждого снимка ниже края экрана, иначе под кнопками видно обрез.
  const people = [
    { id: process.env.FW_MAN || "8217534", cx: 400, cy: 330, s: 0.52, role: "man" },
    { id: process.env.FW_WOMAN || "7479781", cx: 820, cy: 510, s: 0.4, role: "woman" },
  ];
  for (const pp of people) {
    const meta = await sharp(SRC(pp.id)).metadata(), SW = meta.width, SH = meta.height;
    const pv = await L.load(SRC(pp.id), null, 800), pk = 800 / SW, parts = await L.parts(pv, 1024), face = await parts.mask("face");
    // Лицо: крупное пятно класса «лицо». Модель часто прихватывает шею, поэтому высоту считаем от ширины лица у лба.
    const xs = [], ys = []; for (let i = 0; i < face.length; i++) if (face[i] > 0.5) { xs.push(i % pv.w); ys.push((i / pv.w) | 0); }
    const q = (arr, t) => arr.slice().sort((p, r) => p - r)[Math.min(arr.length - 1, Math.floor(arr.length * t))];
    const mx = q(xs, 0.5), my = q(ys, 0.5), near = xs.map((x, k) => [x, ys[k]]).filter(([x, y]) => Math.abs(x - mx) < pv.w * 0.12 && Math.abs(y - my) < pv.w * 0.16);
    const t0 = q(near.map(v => v[1]), 0.01), t1 = q(near.map(v => v[1]), 0.99), rows = {};
    near.forEach(([x, y]) => { if (y <= t0 + (t1 - t0) * 0.4) { const r = rows[y] || (rows[y] = [x, x]); r[0] = Math.min(r[0], x); r[1] = Math.max(r[1], x); } });
    const fw = q(Object.values(rows).map(r => r[1] - r[0]), 0.9) / pk, fy0 = t0 / pk, fcx = q(near.map(v => v[0]), 0.5) / pk, fcy = fy0 + fw * 0.65;
    const s = pp.s, ox = pp.cx - fcx * s, oy = pp.cy - fcy * s;
    const cx0 = Math.max(0, Math.floor(-ox / s)), cy0 = Math.max(0, Math.floor(-oy / s)), cx1 = Math.min(SW, Math.ceil((OW - ox) / s)), cy1 = Math.min(SH, Math.ceil((OH - oy) / s));
    const c = await prep(pp.id, [cx0, cy0, cx1 - cx0, cy1 - cy0], Math.round((cx1 - cx0) * s), 1024);
    const a = tighten(c.a, 0.1, 0.9); decontaminate(c, a);
    const mean = localMean(c, 22), top = await c.p.mask("top", "dress"), cloth = await c.p.mask("top", "dress", "pants", "skirt");
    // Голову (зубы, белки глаз, светлые волосы) не перекрашиваем, но только выше подбородка: шея рядом с воротом своя по цвету кожи.
    const chinRow = Math.round((fy0 + fw * 1.3 - cy0) * s), hm = await c.p.mask("face", "hair"), head = new Float32Array(c.n);
    for (let i = 0; i < c.n; i++) head[i] = ((i / c.w) | 0) < chinRow ? hm[i] : 0;
    const zone = L.blur(cloth, c.w, c.h, pp.role === "man" ? 30 : 10);
    // Ткань по цвету, без кожи и фиолетовой резинки. Карта сглаживается: шум сжатия не даёт пятен.
    const fabRaw = new Float32Array(c.n); for (let i = 0; i < c.n; i++) { const r = c.rgb[i * 3], g = c.rgb[i * 3 + 1], b = c.rgb[i * 3 + 2]; fabRaw[i] = ss(8, -2, r - g) * ss(12, -2, g - b) * ss(0.1, 0.24, c.Y[i]); }
    const fab = L.blur(fabRaw, c.w, c.h, 2.5);
    const fabricAt = i => ss(0.35, 0.75, fab[i]) * ss(0.03, 0.2, zone[i]) * ss(0.02, 0.15, a[i]) * (1 - ss(0.2, 0.5, head[i]));
    // Граница верха и низа: середина открытого живота, где в строке почти нет ткани.
    let split = c.h * 0.55, med = 0.4;
    if (pp.role === "woman") {
      const frac = []; for (let row = 0; row < c.h; row++) { let f = 0, b = 0; for (let x = 0; x < c.w; x++) { const i = row * c.w + x; if (a[i] > 0.5) { b++; f += fabricAt(i) > 0.5 ? 1 : 0; } } frac.push(b > 20 ? f / b : 1); }
      let best = [0, 0], run = 0; const from = Math.round((fy0 + fw * 1.5 - cy0) * s);
      for (let row = from; row < c.h; row++) { if (frac[row] < 0.12) { run++; if (run > best[1]) best = [row - run + 1, run]; } else run = 0; }
      if (best[1] > 5) split = best[0] + best[1] / 2;
      const lum = []; for (let i = 0; i < c.n; i += 2) if (fabricAt(i) > 0.7) lum.push(c.Y[i]); if (lum.length) med = q(lum, 0.6);
    }
    for (let i = 0; i < c.n; i++) {
      const o = i * 3, r = c.rgb[o], g = c.rgb[o + 1], b = c.rgb[o + 2], y = c.Y[i], row = (i / c.w) | 0;
      if (pp.role === "man") {
        const white = ss(46, 24, Math.max(r, g, b) - Math.min(r, g, b)) * ss(0.2, 0.38, y) * ss(0.04, 0.2, zone[i]) * ss(0.02, 0.15, a[i]);
        const m = Math.max(top[i] * ss(0.32, 0.5, y), white) * (1 - ss(0.2, 0.5, head[i]));
        if (m > 0.01) { const d = 14 + Math.pow(Math.max(0, y), 3) * 34 + (y - mean[i]) * 34; const col = [d * 0.92, d * 0.98, d * 1.2]; for (let k = 0; k < 3; k++) c.rgb[o + k] = c.rgb[o + k] * (1 - m) + col[k] * m; }
      } else {
        const m = fabricAt(i), t = y / med;
        if (m > 0.01) { if (row < split) tint(c, i, [255, 108, 16], 0.95 * t * (1 + (y - mean[i]) * 1.2), m, [255, 170, 100]); else gray(c, i, 11 + Math.pow(t, 2) * 26, m); }
      }
    }
    for (let y = 0; y < c.h; y++) { const Y = Math.round(y + cy0 * s + oy); if (Y < 0 || Y >= OH) continue; for (let x = 0; x < c.w; x++) { const X = Math.round(x + cx0 * s + ox); if (X < 0 || X >= OW) continue; const i = y * c.w + x, m = a[i]; if (m <= 0) continue; const j = (Y * OW + X) * 4; for (let k = 0; k < 3; k++) canvasA[j + k] = canvasA[j + k] * (1 - m) + c.rgb[i * 3 + k] * m; canvasA[j + 3] = canvasA[j + 3] * (1 - m) + 255 * m; } }
    console.log(pp.role, pp.id, "лицо", Math.round(fw * s), "px, низ снимка", Math.round(oy + cy1 * s), "из", OH, "граница одежды", Math.round(split));
  }
  const out = Buffer.alloc(OW * OH * 4); for (let i = 0; i < OW * OH; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = clamp(canvasA[i * 4 + k]); out[i * 4 + 3] = clamp(canvasA[i * 4 + 3]); }
  await sharp(out, { raw: { width: OW, height: OH, channels: 4 } }).webp({ quality: 88, alphaQuality: 92, smartSubsample: true }).toFile(`${OUT}/start-people.webp`);
  console.log("start", OW, OH, fs.statSync(`${OUT}/start-people.webp`).size);
};
(async () => { const list = process.argv.slice(2); for (const k of Object.keys(R)) if (list.includes(k) || (!list.length && !k.startsWith("start-"))) await R[k](); })().catch(e => { console.error(e); process.exit(1); });
