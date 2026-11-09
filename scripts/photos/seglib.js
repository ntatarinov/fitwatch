// Вырезка человека и разбор одежды: ISNet (контур) и SegFormer (части тела и одежды).
// Рабочая папка задаётся переменной FW_PHOTO_WORK. В ней лежат: hi3/<номер>.jpg (исходники с pexels.com, ширина 3000),
// models/isnet.onnx (rembg isnet-general-use), models/segformer.onnx (mattmdjaga/segformer_b2_clothes),
// tools-node/ (npm i onnxruntime-node sharp opentype.js @fontsource/oswald). Сами инструменты в проект и на сайт не входят.
const path = require("path");
const WORK = process.env.FW_PHOTO_WORK || __dirname;
const T = path.join(WORK, "tools-node", "node_modules");
const ort = require(path.join(T, "onnxruntime-node")), sharp = require(path.join(T, "sharp"));
const M = path.join(WORK, "models");
let isn, seg;
const CLASSES = { bg: 0, hat: 1, hair: 2, glasses: 3, top: 4, skirt: 5, pants: 6, dress: 7, belt: 8, shoeL: 9, shoeR: 10, face: 11, legL: 12, legR: 13, armL: 14, armR: 15, bag: 16, scarf: 17 };

// Кадр из исходника: координаты в пикселях исходника.
async function load(file, crop, width) {
  let s = sharp(file).rotate();
  if (crop) s = s.extract({ left: Math.round(crop[0]), top: Math.round(crop[1]), width: Math.round(crop[2]), height: Math.round(crop[3]) });
  if (width) s = s.resize({ width: Math.round(width), kernel: "lanczos3" });
  const { data, info } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgb: data, w: info.width, h: info.height };
}
async function chw(img, size, mean, std) {
  const { data } = await sharp(Buffer.from(img.rgb), { raw: { width: img.w, height: img.h, channels: 3 } }).resize(size, size, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
  const n = size * size, f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (data[i * 3 + c] / 255 - mean[c]) / std[c];
  return f;
}
async function resizeF(a, w, h, W, H) {
  const b = Buffer.alloc(w * h); for (let i = 0; i < a.length; i++) b[i] = Math.max(0, Math.min(255, a[i] * 255));
  const { data } = await sharp(b, { raw: { width: w, height: h, channels: 1 } }).resize(W, H, { fit: "fill", kernel: "cubic" }).raw().toBuffer({ resolveWithObject: true });
  const o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = data[i * (data.length / (W * H))] / 255; return o;
}
// Контур объекта, значения 0..1 на размере кадра.
async function alpha(img) {
  isn = isn || await ort.InferenceSession.create(path.join(M, "isnet.onnx"));
  const S = 1024, x = await chw(img, S, [0.5, 0.5, 0.5], [1, 1, 1]);
  const r = await isn.run({ [isn.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) });
  const o = r[isn.outputNames[0]].data; let lo = Infinity, hi = -Infinity; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const a = new Float32Array(S * S); for (let i = 0; i < a.length; i++) a[i] = (o[i] - lo) / (hi - lo || 1);
  return resizeF(a, S, S, img.w, img.h);
}
// Части: вероятности каждого класса, разрешение модели поднято до размера кадра. Возвращает функцию получения маски.
async function parts(img, size) {
  seg = seg || await ort.InferenceSession.create(path.join(M, "segformer.onnx"));
  const S = size || 1024, x = await chw(img, S, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
  const r = await seg.run({ [seg.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) });
  const t = r[seg.outputNames[0]], [, C, h, w] = t.dims, d = t.data, n = h * w, lab = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let b = 0, m = -Infinity; for (let c = 0; c < C; c++) { const v = d[c * n + i]; if (v > m) { m = v; b = c; } } lab[i] = b; }
  const cache = {};
  const mask = async (...names) => { const k = names.join(); if (cache[k]) return cache[k]; const ids = names.map(q => CLASSES[q]), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = ids.includes(lab[i]) ? 1 : 0; return (cache[k] = await resizeF(a, w, h, img.w, img.h)); };
  return { mask, lab, w, h };
}
// ---------- обработка массивов ----------
function box(a, w, h, r) { // среднее в окне (2r+1)²
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; const b = y * w; for (let x = -r; x <= r; x++) s += a[b + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[b + x] = s; s += a[b + Math.min(w - 1, x + r + 1)] - a[b + Math.max(0, x - r)]; } }
  const k = 1 / ((2 * r + 1) * (2 * r + 1));
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s * k; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}
const blur = (a, w, h, r) => { let o = a; const q = Math.max(1, Math.round(r / 1.7)); for (let i = 0; i < 3; i++) o = box(o, w, h, q); return o; };
function luma(rgb, n) { const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = (0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2]) / 255; return L; }
// Управляемый фильтр: край маски садится на настоящий край на снимке.
function guided(I, p, w, h, r, eps) {
  const mI = box(I, w, h, r), mp = box(p, w, h, r), n = w * h, II = new Float32Array(n), Ip = new Float32Array(n);
  for (let i = 0; i < n; i++) { II[i] = I[i] * I[i]; Ip[i] = I[i] * p[i]; }
  const cII = box(II, w, h, r), cIp = box(Ip, w, h, r), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = cII[i] - mI[i] * mI[i], c = cIp[i] - mI[i] * mp[i]; a[i] = c / (v + eps); b[i] = mp[i] - a[i] * mI[i]; }
  const ma = box(a, w, h, r), mb = box(b, w, h, r), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = Math.max(0, Math.min(1, ma[i] * I[i] + mb[i]));
  return o;
}
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Закрашенный многоугольник как маска; координаты в пикселях кадра. Сглаживание через SVG.
async function poly(polys, w, h, feather) {
  const d = polys.map(p => "M" + p.map(v => v[0].toFixed(1) + " " + v[1].toFixed(1)).join("L") + "Z").join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><path d="${d}" fill="#fff"/></svg>`;
  let s = sharp(Buffer.from(svg)); if (feather) s = s.blur(feather);
  const { data, info } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true }), o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = data[i * info.channels] / 255; return o;
}
async function save(rgb, w, h, file, q) { const s = sharp(Buffer.from(rgb.buffer ? rgb : rgb), { raw: { width: w, height: h, channels: 3 } }); await (/webp$/.test(file) ? s.webp({ quality: q || 82 }) : s.jpeg({ quality: q || 84, mozjpeg: true, chromaSubsampling: "4:4:4" })).toFile(file); }
async function saveMask(a, w, h, file) { const b = Buffer.alloc(w * h); for (let i = 0; i < b.length; i++) b[i] = Math.max(0, Math.min(255, a[i] * 255)); await sharp(b, { raw: { width: w, height: h, channels: 1 } }).png().toFile(file); }
module.exports = { sharp, CLASSES, load, alpha, parts, box, blur, luma, guided, ss, poly, save, saveMask };
