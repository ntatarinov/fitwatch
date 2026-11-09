// Линейные значки (24×24, цвет берут из текста). Рисуются как SVG на месте, без файлов и без картинок.
(function (root) {
  "use strict";
  const P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V10"/>',
    dumbbell: '<path d="M7 6.5v11M17 6.5v11M3.5 9.5v5M20.5 9.5v5M7 12h10"/>',
    food: '<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18"/><path d="M17.5 21V3c-2.2 1.2-3.5 3.8-3.5 7v3h3.5"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 13v4M8.5 20.5h7M10 17h4"/>',
    user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.6-3.7 3.7-6 7.5-6s6.9 2.3 7.5 6"/>',
    moon: '<path d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z"/>',
    activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7H21"/>',
    chat: '<path d="M20.5 12a8 8 0 0 1-11.7 7.1L4 20.5l1.5-4.3A8 8 0 1 1 20.5 12z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    flame: '<path d="M12 3c.6 3.6 4.5 5 4.5 9.6A4.5 4.5 0 0 1 12 17a4.5 4.5 0 0 1-4.5-4.4c0-1.8.8-3 1.8-4 .1 1.6.9 2.5 1.8 2.8C11 8.5 10.4 5.8 12 3z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.8v.2"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
    diamond: '<path d="M6.5 4h11l3.5 5-9 11L3 9l3.5-5z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1-.5 8H7z"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z"/>',
    leaf: '<path d="M5 19c0-8 4.5-13 14-14 0 9.5-5 14-12.5 14"/><path d="M5 19c2-4 5-7 9-9"/>',
    scale: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M8.5 9.5a4.5 4.5 0 0 1 7 0M12 9.5l1.7-1.6"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8L12 3.5z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    book: '<path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3V4.5z"/><path d="M8 17h10"/>',
    volume: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    play: '<path d="M8 5.5v13l11-6.5L8 5.5z"/>',
    alert: '<path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="m4 8 8 6 8-6"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    send: '<path d="M21 3.5 3.5 10.8l6.2 2.4 2.4 6.3L21 3.5z"/><path d="m9.7 13.2 4.3-4"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M6 12.5v6a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-6"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-.6c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z"/>',
    back: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.2 19.5c.4-3 2.7-5 5.8-5s5.4 2 5.8 5"/><circle cx="17" cy="9.2" r="2.6"/><path d="M16.6 14.4c2.5.2 4 1.9 4.3 4.6"/>',
    shield: '<path d="M12 3.5 5 6.2v5.3c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6.2l-7-2.7z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    apple: '<path d="M12 7.6c-1.4-1.2-3-1.6-4.6-1C5.2 7.4 4 9.7 4.3 12.7c.3 3.3 2 6.5 4.4 7.5 1.2.5 2.2-.4 3.3-.4s2.1.9 3.3.4c2.4-1 4.1-4.2 4.4-7.5.3-3-.9-5.3-3.1-6.1-1.6-.6-3.2-.2-4.6 1z"/><path d="M12 7.6c0-2 1-3.6 3-4.6"/>',
    run: '<circle cx="15" cy="4.6" r="1.9"/><path d="m9.5 21 2.3-5.2-2.9-2.6 2-5.1 3.3 2.2 3.4.6M11 7.8 7.8 9.6 6.5 12.6M16.6 12.9l3.2.9M11.8 15.8l3.5 2.3 1 3.1"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="7" rx="1.5"/>',
    steps: '<path d="M8.5 3.5c1.7 0 2.7 1.6 2.7 3.6 0 1.6-.4 2.7-.8 4l-4.2-.8c-.2-1.3-.6-2.2-.6-3.6 0-1.9 1.2-3.2 2.9-3.2z"/><path d="m6.2 13.1 4 .8c-.1 1.6-1 2.6-2.2 2.5-1.3-.1-2-1.4-1.8-3.3z"/><path d="M15.5 7.5c-1.7 0-2.7 1.6-2.7 3.6 0 1.6.4 2.7.8 4l4.2-.8c.2-1.3.6-2.2.6-3.6 0-1.9-1.2-3.2-2.9-3.2z"/><path d="m17.8 17.1-4 .8c.1 1.6 1 2.6 2.2 2.5 1.3-.1 2-1.4 1.8-3.3z"/>',
    route: '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    crown: '<path d="M4.5 19.5h15M5 15.5 3.5 7.5l5 3.5L12 5l3.5 6 5-3.5-1.5 8H5z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 14.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0-1.2-2.9h-.2a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 2.9-1.2v-.2a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z"/>',
    ruler: '<path d="m3.500 15.500 12-12 5 5-12 12-5-5z"/><path d="m7 12 2 2M10 9l2.500 2.500M13 6l2 2"/>',
    bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15l1.500-2z"/><path d="M10 21a2.200 2.200 0 0 0 4 0"/>',
    pencil: '<path d="m4 20 1-4.500L16.500 4l3.500 3.500L8.500 19 4 20z"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
    bars: '<path d="M5.5 20v-6M12 20V9.5M18.5 20V4.5"/>',
    right: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  };
  // Залитые значки из макета. Цвет берут из текста, как и линейные.
  const STAR = '<path fill="#141414" d="m12 10.6 1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4 1.3-2.7z"/>';
  const TEETH = [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="10.2" y="1.4" width="3.6" height="4.8" rx=".9" transform="rotate(${a} 12 12)"/>`).join("");
  const S = {
    bars: '<rect x="3" y="13" width="5" height="6.6" rx="1"/><rect x="9.5" y="8.5" width="5" height="11.1" rx="1"/><rect x="16" y="3.5" width="5" height="16.1" rx="1"/><rect x="2" y="20.8" width="20" height="1.6" rx=".8"/>',
    flame: '<path fill-rule="evenodd" d="M12.4 1.8c.5 4.300 6.100 6.500 6.100 12.600a6.500 6.500 0 0 1-13 0c0-2.600 1.200-4.400 2.700-5.800.1 2.200 1.100 3.500 2.400 4C10.200 9.300 10 5.300 12.400 1.800zM12 13.800c-.3 1.600-2.100 2.300-2.100 4.200a2.100 2.100 0 0 0 4.200 0c0-1.900-1.800-2.600-2.100-4.200z"/>',
    trophy: '<path d="M7 2.800h10v6.600a5 5 0 0 1-10 0V2.800z"/><path fill="none" stroke="currentColor" stroke-width="1.900" d="M7 5H3.300v1.800A4.200 4.200 0 0 0 7.500 11M17 5h3.700v1.800a4.200 4.200 0 0 1-4.200 4.200"/><path d="M10.700 14h2.600v3.400h-2.600z"/><rect x="7.300" y="17.600" width="9.400" height="3.200" rx="1"/>',
    dumbbell: '<rect x="1" y="9" width="2.800" height="6" rx="1.100"/><rect x="4.600" y="5.200" width="4.300" height="13.600" rx="1.500"/><rect x="8.900" y="10.700" width="6.200" height="2.600"/><rect x="15.100" y="5.200" width="4.300" height="13.600" rx="1.500"/><rect x="20.200" y="9" width="2.800" height="6" rx="1.100"/>',
    crown: '<path d="m2.600 7.400 5 3.800L12 4.200l4.400 7 5-3.800-1.700 9.800H4.300L2.600 7.400z"/><rect x="4.300" y="18.600" width="15.400" height="2.400" rx="1"/><circle cx="2.600" cy="6.200" r="1.400"/><circle cx="12" cy="3.200" r="1.400"/><circle cx="21.400" cy="6.200" r="1.400"/>',
    gear: TEETH + '<circle cx="12" cy="12" r="6.300" fill="none" stroke="currentColor" stroke-width="3.800"/>',
    medal: '<path d="M6.500 1.800h4.200l1.300 4.200 1.300-4.200h4.200l-3.200 7.400H9.700L6.500 1.800z"/><circle cx="12" cy="15.300" r="7"/>' + STAR,
    user: '<circle cx="12" cy="8" r="4.800"/><path d="M3.300 21.800c.5-5 4-8 8.700-8s8.200 3 8.700 8H3.300z"/>',
    drop: '<path d="M12 2.500c3.600 4.700 6.800 8.300 6.800 12.100a6.800 6.800 0 0 1-13.600 0C5.200 10.800 8.400 7.200 12 2.500z"/>',
  };
  const solid = (name, size) => (S[name] ? `<svg class="ic solid" width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${S[name]}</svg>` : "");
  const svg = (name, size) => P[name]
    ? `<svg class="ic" width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]}</svg>`
    : "";
  // Заполняет все элементы с data-ic="имя" значком.
  function fill(doc) {
    if (!doc || !doc.querySelectorAll) return;
    doc.querySelectorAll("[data-ic]").forEach(el => { if (!el.firstChild) el.innerHTML = svg(el.dataset.ic, +el.dataset.size || undefined); });
  }
  const api = { names: Object.keys(P), svg, solid, fill };
  root.Icons = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
