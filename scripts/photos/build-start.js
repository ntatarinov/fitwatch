// Векторная графика стартового экрана. Текст переведён в кривые из шрифта Oswald (SIL OFL), файл шрифта на сайт не грузится.
// Запуск: FW_PHOTO_WORK=<папка> node scripts/photos/build-start.js start-art.js
const fs = require("fs"), path = require("path");
const T = path.join(process.env.FW_PHOTO_WORK || __dirname, "tools-node", "node_modules");
const opentype = require(path.join(T, "opentype.js"));
const F = path.join(T, "@fontsource", "oswald", "files");
const load = n => { const b = fs.readFileSync(path.join(F, n)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const cyr = load("oswald-cyrillic-700-normal.woff"), lat = load("oswald-latin-700-normal.woff");
const fontOf = ch => (cyr.charToGlyphIndex(ch) ? cyr : lat);
const n1 = v => (Math.round(v * 10) / 10).toString();

// Строка кривыми: левый край x, базовая линия y, высота заглавных cap, итоговая ширина width.
function line(str, x, y, cap, width) {
  const capRatio = (cyr.tables.os2.sCapHeight || 700) / cyr.unitsPerEm, size = cap / capRatio;
  let adv = 0; const items = [...str].map(ch => { const f = fontOf(ch), g = f.charToGlyph(ch), a = g.advanceWidth / f.unitsPerEm * size; const it = { f, g, at: adv }; adv += a; return it; });
  const sx = width ? width / adv : 1;
  let d = "";
  items.forEach(({ f, g, at }) => {
    const p = g.getPath(0, 0, size);
    p.commands.forEach(c => {
      const X = v => n1(x + (at + v) * sx), Y = v => n1(y + v);
      if (c.type === "M") d += "M" + X(c.x) + " " + Y(c.y);
      else if (c.type === "L") d += "L" + X(c.x) + " " + Y(c.y);
      else if (c.type === "Q") d += "Q" + X(c.x1) + " " + Y(c.y1) + " " + X(c.x) + " " + Y(c.y);
      else if (c.type === "C") d += "C" + X(c.x1) + " " + Y(c.y1) + " " + X(c.x2) + " " + Y(c.y2) + " " + X(c.x) + " " + Y(c.y);
      else if (c.type === "Z") d += "Z";
    });
  });
  return { d, width: adv * sx, sx };
}
// Звезда с мягкими лучами и облако: замкнутая кривая через середины сторон.
function smooth(points) { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(points[points.length - 1], points[0]); let d = "M" + n1(s[0]) + " " + n1(s[1]); points.forEach((p, i) => { const e = m(p, points[(i + 1) % points.length]); d += "Q" + n1(p[0]) + " " + n1(p[1]) + " " + n1(e[0]) + " " + n1(e[1]); }); return d + "Z"; }
const star = (cx, cy, rx, ry, depth, n, rot) => { const pts = []; for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, k = i % 2 ? 1 - depth : 1 + depth * 0.2; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); } return smooth(pts); };
const cloud = (cx, cy, r) => { const pts = [], n = 7; for (let i = 0; i < n * 2; i++) { const a = 0.4 + i * Math.PI / n, k = i % 2 ? 0.82 : 1.16; pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k * 1.02]); } return smooth(pts); };

const CYAN = "#27EEEC", ORANGE = "#FF7C22", DARK = "#003E47", LIGHT = "#144D56";
const t1 = line("ЛУЧШЕЕ ВРЕМЯ", 94, 247, 97, 552), t2 = line("ДНЯ - В ДВИЖЕНИИ!", 94, 382, 97, 734);
const b1 = line("ДАВАЙ", -52, -6, 50, 110), b2 = line("С НАМИ", -60, 62, 50, 128);
const ring = "M578 252C650 256 776 282 836 332C876 368 812 414 652 423C522 430 408 402 410 354C412 316 516 284 640 273C694 268 742 272 780 284";
const arrow = "M44 634C96 606 188 596 228 634C262 668 240 716 208 716C176 716 176 668 204 636C244 590 326 616 402 700";
const arrowHead = "M372 622C368 650 380 680 402 700C372 690 332 668 296 660";

const top = `<svg class="ob-art" viewBox="0 0 924 740" aria-hidden="true" focusable="false">
<g class="ob-arrow" fill="none" stroke="${CYAN}" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"><path d="${arrow}"/><path d="${arrowHead}"/></g>
<path fill="#fff" stroke="#fff" stroke-width="2" d="${t1.d}${t2.d}"/>
<path fill="none" stroke="${CYAN}" stroke-width="5" stroke-linecap="round" d="${ring}"/>
<g class="ob-stick"><path fill="${CYAN}" d="${cloud(624, 560, 88)}"/>
<g fill="none" stroke="#0B3A44" stroke-width="4" stroke-linecap="round" transform="rotate(8 628 556)"><ellipse cx="600" cy="556" rx="22" ry="42"/><ellipse cx="660" cy="556" rx="22" ry="42"/><path d="M622 556H638"/></g>
<path fill="${ORANGE}" d="${star(822, 530, 122, 104, 0.1, 15, 0.2)}"/>
<g transform="translate(822 530) rotate(-11)"><path fill="#fff" stroke="#fff" stroke-width="1" d="${b1.d}${b2.d}"/></g></g>
</svg>`;
const bg = `<svg class="ob-bg" viewBox="0 0 924 1998" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><path fill="${LIGHT}" d="M-20 652C70 590 160 548 250 546C430 540 596 628 708 838L944 668V2020H-20Z"/><path fill="${DARK}" d="M-20 1160C60 1060 150 1000 300 960C360 1040 400 1120 420 1210C300 1230 120 1300 -20 1420Z"/><path fill="${DARK}" d="M944 980C900 1040 840 1090 780 1120C800 1190 830 1260 860 1320C890 1290 920 1270 944 1260Z"/></svg>`;
const min = s => s.replace(/\n/g, "");
const js = `// Графика стартового экрана. Собрано скриптом scripts/photos/build-start.js: текст заголовка переведён в кривые, шрифт на сайт не грузится.
(function (root) {
  "use strict";
  root.StartArt = { top: ${JSON.stringify(min(top))}, bg: ${JSON.stringify(min(bg))} };
})(typeof window !== "undefined" ? window : globalThis);
`;
fs.writeFileSync(process.argv[2] || path.join(__dirname, "start-art.js"), js);
console.log("ok", js.length, "ширины", Math.round(t1.width), Math.round(t2.width), "растяжка", t1.sx.toFixed(2), t2.sx.toFixed(2));
