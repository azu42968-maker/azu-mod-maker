window.toggleSection = function toggleSection(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('is-collapsed');
};

const BLACK_FALLBACK = 0x010101;
// Solo el negro puro (#000000, o #010101 que es su sustituto) cuenta como "negro".
// Los tonos oscuros (#0a0a0a, #141414...) ya NO se tratan como negro.
function _isPureBlackRGB(r, g, b) { return r <= 1 && g <= 1 && b <= 1; }

const GRID_COLUMNS = [
  { id: 'Hair',    label: 'Hair',    tip: 'Mostly used for hair and some cloth- and leather-like materials' },
  { id: 'Body1',   label: 'Body\u00A01',  tip: 'Main colours on a skin ("Primary")' },
  { id: 'Body2',   label: 'Body\u00A02',  tip: 'Main colours on a skin ("Secondary")' },
  { id: 'Special', label: 'Special', tip: 'Highlights, accents, some hairs ("Tertiary")' },
  { id: 'Cloth',   label: 'Cloth',   tip: 'Cloth- and leather-like materials, trousers, undergarments' },
  { id: 'Weapon',  label: 'Weapon',  tip: 'Metallic materials ("Metal")' },
];

const GRID_ROWS = [
  { suffix: 'VL',  label: 'Very\u00A0Light', tip: 'Hue Offset ±6°, Saturation < 25%, Brightness > 80%' },
  { suffix: 'Lt',  label: 'Light',      tip: 'Hue Offset ±3°, Saturation < 67%, Brightness > 50%' },
  { suffix: '',    label: 'Base',       tip: 'Saturation > 25%, Brightness > 20%' },
  { suffix: 'Dk',  label: 'Dark',       tip: 'Hue Offset ±3°, Saturation > 30%, Brightness < 60%' },
  { suffix: 'VD',  label: 'Very\u00A0Dark',  tip: 'Hue Offset ±6°, Saturation > 50%, Brightness < 40%' },
  { suffix: 'Acc', label: 'Accent',     tip: 'Hue Offset ±<30°, Saturation > 80%, Brightness > 50%' },
];

const GRID_CELLS = {
  Hair:    new Set(['Lt', '', 'Dk']),
  Body1:   new Set(['VL', 'Lt', '', 'Dk', 'VD', 'Acc']),
  Body2:   new Set(['VL', 'Lt', '', 'Dk', 'VD', 'Acc']),
  Special: new Set(['VL', 'Lt', '', 'Dk', 'VD', 'Acc']),
  Cloth:   new Set(['VL', 'Lt', '', 'Dk']),
  Weapon:  new Set(['VL', 'Lt', '', 'Dk', 'Acc']),
};

const GRID_CELLS_FULL = {};
for (const col of GRID_COLUMNS) GRID_CELLS_FULL[col.id] = new Set(['VL', 'Lt', '', 'Dk', 'VD', 'Acc']);

const SHADE_MAP = { VL: 2, Lt: 1, '': 0, Dk: -1, VD: -2, Acc: 3 };
const SUFFIX_BY_SHADE = { 2: 'VL', 1: 'Lt', 0: '', '-1': 'Dk', '-2': 'VD', 3: 'Acc' };

let shadeIntensity = 1;

function _scaleShadeMul(mul) {
  return 1 + (mul - 1) * shadeIntensity;
}

const SHADE_BANDS = {
  VL:  { satMax: 63,  valMin: 204 },
  Lt:  { satMax: 171, valMin: 128 },
  Dk:  { satMin: 77,  valMax: 153 },
  VD:  { satMin: 128, valMax: 102 },
  Acc: { satMin: 204, valMin: 128 },
};

function clampToShadeBand(shade, s, v) {
  const band = SHADE_BANDS[SUFFIX_BY_SHADE[shade]];
  if (!band) return [s, v];
  if (band.satMax !== undefined) s = Math.min(s, band.satMax);
  if (band.satMin !== undefined) s = Math.max(s, band.satMin);
  if (band.valMax !== undefined) v = Math.min(v, band.valMax);
  if (band.valMin !== undefined) v = Math.max(v, band.valMin);
  return [Math.min(Math.max(s, 0), 255), Math.min(Math.max(v, 0), 255)];
}

const COL_LABELS = { Hair: 'Hair', Body1: 'Body\u00A01', Body2: 'Body\u00A02', Special: 'Special', Cloth: 'Cloth', Weapon: 'Weapon' };
const SHADE_LABELS = { VL: 'Very\u00A0Light', Lt: 'Light', '': 'Base', Dk: 'Dark', VD: 'Very\u00A0Dark', Acc: 'Accent' };

const ICONS = {
  load:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11v3h12v-3"/><path d="M8 2v8m-3-3l3 3 3-3"/></svg>`,
  randomise: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2l3 3-3 3"/><path d="M2 5h12"/><path d="M5 14l-3-3 3-3"/><path d="M14 11H2"/></svg>`,
  dice:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="2"/><circle cx="5" cy="5" r="0.7" fill="currentColor"/><circle cx="8" cy="8" r="0.7" fill="currentColor"/><circle cx="11" cy="11" r="0.7" fill="currentColor"/></svg>`,
  shade:     `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v2m0 9v2M1.5 8h2m9 0h2m-10-5L4 4.5m8.5 7l-1.5 1M3.5 11.5L5 13m6-10l1.5-1.5"/></svg>`,
  gradient:  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="12" height="8" rx="2"/><path d="M4 8h8"/><circle cx="4" cy="8" r="1" fill="currentColor"/><circle cx="12" cy="8" r="1" fill="currentColor"/></svg>`,
  save:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 15H3a1 1 0 01-1-1V2a1 1 0 011-1h7.5L14 4.5V14a1 1 0 01-1 1z"/><path d="M10 1v4H5"/><path d="M5.5 8.5h5v6h-5z"/></svg>`,
  trash:     `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h12"/><path d="M5.5 4V2.5a1 1 0 011-1h3a1 1 0 011 1V4"/><path d="M3.5 4l.7 9.5a1 1 0 001 .5h5.6a1 1 0 001-.5l.7-9.5"/></svg>`,
  share:     `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="3" r="1.5"/><circle cx="4" cy="8" r="1.5"/><circle cx="12" cy="13" r="1.5"/><path d="M5.4 8.9l5.2 3.2M5.4 7.1l5.2-3.2"/></svg>`,
  copy:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="9" height="9" rx="1"/><path d="M2 11V2.5A.5.5 0 012.5 2H11"/></svg>`,
  download:  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12v2h12v-2"/><path d="M8 2v8m-3-3l3 3 3-3"/></svg>`,
  image:     `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.2" cy="6" r="1"/><path d="M3.5 11l3.2-3.2 2.1 2.1 1.5-1.5L12.5 11"/></svg>`,
  chevron:   `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`,
  search:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>`,
  sun:       `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><path d="M8 1v2m0 10v2M1 8h2m10 0h2M3 3l1.5 1.5m7 7L13 13M3 13l1.5-1.5m7-7L13 3"/></svg>`,
  moon:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 9.1A5.5 5.5 0 116.9 2.5 4.5 4.5 0 0013.5 9.1z"/></svg>`,
  undo:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4L2.5 7.5 6 11"/><path d="M3 7.5h6a4 4 0 010 8h-1.5"/></svg>`,
  redo:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4l3.5 3.5L10 11"/><path d="M13 7.5H7a4 4 0 000 8h1.5"/></svg>`,
  lock:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 016 0v2"/></svg>`,
  invert:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 2v12" /><path d="M8 2a6 6 0 010 12" fill="currentColor"/></svg>`,
  desat:     `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M4 12l8-8"/></svg>`,
  upload:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12v2h12v-2"/><path d="M8 10V2m-3 3l3-3 3 3"/></svg>`,
  target:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.6"/><path d="M8 1v2.4M8 12.6V15M1 8h2.4M12.6 8H15"/></svg>`,
  gear:      `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.3"/><path d="M8 1.6v1.7m0 9.4v1.7M3.4 3.4l1.2 1.2m6.8 6.8l1.2 1.2M1.6 8h1.7m9.4 0h1.7M3.4 12.6l1.2-1.2m6.8-6.8l1.2-1.2"/></svg>`,
  folder:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5a1 1 0 011-1h3l1.3 1.6H13a1 1 0 011 1V12a1 1 0 01-1 1H3a1 1 0 01-1-1z"/></svg>`,
  refresh:   `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 10-1.6 3.9"/><path d="M13.5 4v3.5H10"/></svg>`,
};

function icon(name) {
  const span = document.createElement('span');
  span.className = 'btn-icon';
  span.innerHTML = ICONS[name] || '';
  return span;
}

function degrees(radians) {
  return radians * (180 / Math.PI);
}

function rgbToHsv(r, g, b) {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  const v = max;
  return [h, s * 255, v * 255];
}

function hsvToRgb(h, s, v) {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(255, s)) / 255;
  const vv = Math.max(0, Math.min(255, v)) / 255;

  const c = vv * ss;
  const x = c * (1 - Math.abs((hh / 60) % 2 - 1));
  const m = vv - c;

  let rp = 0, gp = 0, bp = 0;
  if (hh < 60)       { rp = c; gp = x; bp = 0; }
  else if (hh < 120) { rp = x; gp = c; bp = 0; }
  else if (hh < 180) { rp = 0; gp = c; bp = x; }
  else if (hh < 240) { rp = 0; gp = x; bp = c; }
  else if (hh < 300) { rp = x; gp = 0; bp = c; }
  else               { rp = c; gp = 0; bp = x; }

  return [
    Math.round((rp + m) * 255),
    Math.round((gp + m) * 255),
    Math.round((bp + m) * 255),
  ];
}

function shadeColour(colour, shade) {
  if (shade === 0) return colour;
  const hsv = rgbToHsv(colour >> 16, (colour >> 8) & 0xFF, colour & 0xFF);
  const isNeutral = hsv[1] < 8;
  if (shade === 3) {
    if (isNeutral) {
      hsv[1] = 0;
      hsv[2] = Math.max(hsv[2], 128);
    } else {
      hsv[0] = hsv[1] !== 0
        ? (hsv[0] + Math.floor(Math.random() * 60) - 30) % 360
        : Math.floor(Math.random() * 360);
      hsv[1] = Math.max(hsv[1], 192);
      hsv[2] = Math.max(hsv[2], 128);
    }
  } else {
    const valMul = [0.5, Math.SQRT2 / 2, 1, Math.SQRT2, 2].map(_scaleShadeMul);
    hsv[2] *= Math.min(valMul[shade + 2], 255);
  }
  if (hsv[0] < 0) hsv[0] += 360;
  hsv[1] = Math.min(hsv[1], 255);
  hsv[2] = Math.min(hsv[2], 255);
  if (isNeutral) {
    const band = SHADE_BANDS[SUFFIX_BY_SHADE[shade]];
    if (band) {
      if (band.valMax !== undefined) hsv[2] = Math.min(hsv[2], band.valMax);
      if (band.valMin !== undefined) hsv[2] = Math.max(hsv[2], band.valMin);
    }
  } else {
    [hsv[1], hsv[2]] = clampToShadeBand(shade, hsv[1], hsv[2]);
  }
  const rgb = hsvToRgb(hsv[0], hsv[1], hsv[2]);
  return (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0)
    ? BLACK_FALLBACK
    : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
}

function randomColour() {
  const h = Math.floor(Math.random() * 360);
  const s = Math.floor(Math.random() * 192) + 64;
  const v = Math.floor(Math.random() * 192) + 64;
  const [r, g, b] = hsvToRgb(h, s, v);
  return (r << 16) | (g << 8) | b;
}

function invertColour(c) {
  const r = 255 - ((c >> 16) & 0xFF);
  const g = 255 - ((c >> 8) & 0xFF);
  const b = 255 - (c & 0xFF);
  return (r === 0 && g === 0 && b === 0) ? BLACK_FALLBACK : (r << 16) | (g << 8) | b;
}

function desaturateColour(c) {
  const r = (c >> 16) & 0xFF, g = (c >> 8) & 0xFF, b = c & 0xFF;
  const l = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  return l === 0 ? BLACK_FALLBACK : (l << 16) | (l << 8) | l;
}

function rgbToCmyk(r, g, b) {
  const r1 = r / 255, g1 = g / 255, b1 = b / 255;
  const k = 1 - Math.max(r1, g1, b1);
  if (k === 1) return [0, 0, 0, 100];
  const c = (1 - r1 - k) / (1 - k);
  const m = (1 - g1 - k) / (1 - k);
  const y = (1 - b1 - k) / (1 - k);
  return [Math.round(c * 100), Math.round(m * 100), Math.round(y * 100), Math.round(k * 100)];
}

function cmykToRgb(c, m, y, k) {
  const c1 = c / 100, m1 = m / 100, y1 = y / 100, k1 = k / 100;
  return [
    Math.round(255 * (1 - c1) * (1 - k1)),
    Math.round(255 * (1 - m1) * (1 - k1)),
    Math.round(255 * (1 - y1) * (1 - k1)),
  ];
}

function rgbToLab(r, g, b) {
  let rl = r / 255, gl = g / 255, bl = b / 255;
  rl = rl > 0.04045 ? Math.pow((rl + 0.055) / 1.055, 2.4) : rl / 12.92;
  gl = gl > 0.04045 ? Math.pow((gl + 0.055) / 1.055, 2.4) : gl / 12.92;
  bl = bl > 0.04045 ? Math.pow((bl + 0.055) / 1.055, 2.4) : bl / 12.92;
  let x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  let y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750);
  let z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  return [Math.round(116 * y - 16), Math.round(500 * (x - y)), Math.round(200 * (y - z))];
}

function labToRgb(L, a, bL) {
  let y2 = (L + 16) / 116;
  let x = a / 500 + y2;
  let z = y2 - bL / 200;
  const fi = (t) => t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787;
  x = fi(x) * 0.95047; y2 = fi(y2); z = fi(z) * 1.08883;
  let r =  x *  3.2404542 + y2 * -1.5371385 + z * -0.4985314;
  let g =  x * -0.9692660 + y2 *  1.8760108 + z *  0.0415560;
  let bl = x *  0.0556434 + y2 * -0.2040259 + z *  1.0572252;
  const gamma = (t) => t > 0.0031308 ? 1.055 * Math.pow(t, 1 / 2.4) - 0.055 : 12.92 * t;
  return [
    Math.round(Math.max(0, Math.min(1, gamma(r))) * 255),
    Math.round(Math.max(0, Math.min(1, gamma(g))) * 255),
    Math.round(Math.max(0, Math.min(1, gamma(bl))) * 255),
  ];
}

function intToHex(n) {
  return '#' + (n & 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase();
}

function propName(colId, suffix) {
  return suffix === '' ? `${colId}_Swap` : `${colId}${suffix}_Swap`;
}

function getColumnFromProp(prop) {
  return prop.replace(/(VL|Lt|Dk|VD|Acc)?_Swap$/, '');
}

let COLOR_PROP_INDEX_BY_ID = null;

function _resolveExactSwapLabel(el) {
  let node = el;
  let depth = 0;
  while (node && node.nodeType === 1 && depth < 8) {
    const id = node.id || (node.getAttribute && node.getAttribute('id'));
    if (id) {
      const idx = COLOR_PROP_INDEX_BY_ID.get(id.trim().toLowerCase());
      if (idx !== undefined) return idx;
    }
    node = node.parentElement;
    depth++;
  }
  return -1;
}

function getShadeFromProp(prop) {
  const col = getColumnFromProp(prop);
  return prop.replace(col, '').replace('_Swap', '');
}

function friendlyName(prop) {
  const col = getColumnFromProp(prop);
  const shade = getShadeFromProp(prop);
  return `${COL_LABELS[col]} · ${SHADE_LABELS[shade]}`;
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'dataset') { Object.assign(node.dataset, v); }
      else if (k === 'className') { node.className = v; }
      else if (k === 'textContent') { node.textContent = v; }
      else if (k === 'innerHTML') { node.innerHTML = v; }
      else if (typeof v === 'boolean') { if (v) node.setAttribute(k, ''); }
      else node.setAttribute(k, v);
    }
  }
  if (children) {
    for (const c of Array.isArray(children) ? children : [children]) {
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
  }
  return node;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = el('div', { className: `toast toast-${type}`, textContent: message });
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

const COLOR_PROPS = [
  'HairLt_Swap', 'Hair_Swap', 'HairDk_Swap',
  'Body1VL_Swap', 'Body1Lt_Swap', 'Body1_Swap', 'Body1Dk_Swap', 'Body1VD_Swap', 'Body1Acc_Swap',
  'Body2VL_Swap', 'Body2Lt_Swap', 'Body2_Swap', 'Body2Dk_Swap', 'Body2VD_Swap', 'Body2Acc_Swap',
  'SpecialVL_Swap', 'SpecialLt_Swap', 'Special_Swap', 'SpecialDk_Swap', 'SpecialVD_Swap', 'SpecialAcc_Swap',
  'ClothVL_Swap', 'ClothLt_Swap', 'Cloth_Swap', 'ClothDk_Swap',
  'WeaponVL_Swap', 'WeaponLt_Swap', 'Weapon_Swap', 'WeaponDk_Swap', 'WeaponAcc_Swap',
];

const EXTENDED_COLOR_PROPS = [
  'HairVL_Swap', 'HairAcc_Swap', 'HairVD_Swap',
  'ClothVD_Swap', 'ClothAcc_Swap',
  'WeaponVD_Swap',
];

const ALL_COLOR_PROPS = COLOR_PROPS.concat(EXTENDED_COLOR_PROPS);

const DASH_SEED_COLORS = {
  HairLt_Swap: 0xFFFFFF, Hair_Swap: 0xF5F5F5, HairDk_Swap: 0xF3F3F3,
  Body1VL_Swap: 0xFDFCEC, Body1Lt_Swap: 0xFEEDAB, Body1_Swap: 0xFCE785, Body1Dk_Swap: 0xF9DB2F, Body1VD_Swap: 0xFCB422, Body1Acc_Swap: 0xFE8212,
  Body2VL_Swap: 0xF0F0F0, Body2Lt_Swap: 0xECECEC, Body2_Swap: 0xE0E0E0, Body2Dk_Swap: 0xDBDBDB, Body2VD_Swap: 0xDADADA, Body2Acc_Swap: 0xD4D4D4,
  SpecialVL_Swap: 0xFF9900, SpecialLt_Swap: 0xFF9933, Special_Swap: 0xFF6600, SpecialDk_Swap: 0xFF3300, SpecialVD_Swap: 0xFFCC00, SpecialAcc_Swap: 0xFFFF00,
  ClothVL_Swap: 0xD3D3D3, ClothLt_Swap: 0xCBCBCB, Cloth_Swap: 0xB1B1B1, ClothDk_Swap: 0xA6A6A6,
  WeaponVL_Swap: 0xFFFFFF, WeaponLt_Swap: 0xFFFFFF, Weapon_Swap: 0xFFFFFF, WeaponDk_Swap: 0xFFFFFF, WeaponAcc_Swap: 0x7D8B9F,
};

const COLOR_SEED_COLORS = {
  HairLt_Swap: 0xFFFAC1, Hair_Swap: 0xE3FF8B, HairDk_Swap: 0xA8FFC3,
  Body1VL_Swap: 0xFBFF9C, Body1Lt_Swap: 0xCFFFAB, Body1_Swap: 0x94FFF6, Body1Dk_Swap: 0x94BFFF, Body1VD_Swap: 0x8F7BF7, Body1Acc_Swap: 0xD9BEFF,
  Body2VL_Swap: 0x6FFFCF, Body2Lt_Swap: 0x51E6FF, Body2_Swap: 0x5193FF, Body2Dk_Swap: 0x6E51FF, Body2VD_Swap: 0x7D00DD, Body2Acc_Swap: 0xBF52FF,
  SpecialVL_Swap: 0xF8FFCC, SpecialLt_Swap: 0xFFEB99, Special_Swap: 0xFF9189, SpecialDk_Swap: 0xFF619B, SpecialVD_Swap: 0xD62CEC, SpecialAcc_Swap: 0xE087FF,
  ClothVL_Swap: 0xFCFFB9, ClothLt_Swap: 0xFFE5B9, Cloth_Swap: 0xFFBCAD, ClothDk_Swap: 0xE096DF,
  WeaponVL_Swap: 0xCDFFF2, WeaponLt_Swap: 0xFFF376, Weapon_Swap: 0xFFC676, WeaponDk_Swap: 0xFF83E4, WeaponAcc_Swap: 0xEDB3FF,
};

const GC_SEED_COLORS = {
  HairLt_Swap: 0xFDF5D7, Hair_Swap: 0xFEFFEF, HairDk_Swap: 0xF0E9FE,
  Body1VL_Swap: 0xFFC6EA, Body1Lt_Swap: 0xFBE9A3, Body1_Swap: 0xF3FFFD, Body1Dk_Swap: 0xE3FDFE, Body1VD_Swap: 0xFFF5CC, Body1Acc_Swap: 0xE3D6FE,
  Body2VL_Swap: 0xFFE8E2, Body2Lt_Swap: 0x66CCFF, Body2_Swap: 0xC0E2FD, Body2Dk_Swap: 0xFBD7A3, Body2VD_Swap: 0xCBB0E4, Body2Acc_Swap: 0xCDD6FE,
  SpecialVL_Swap: 0xBAFFF4, SpecialLt_Swap: 0xC1FDF7, Special_Swap: 0xD4F2FD, SpecialDk_Swap: 0xE3FCFD, SpecialVD_Swap: 0x3366CC, SpecialAcc_Swap: 0xF0F2FF,
  ClothVL_Swap: 0xA0CBFA, ClothLt_Swap: 0xC5E0F5, Cloth_Swap: 0xFFF7F4, ClothDk_Swap: 0xFBF9FF,
  WeaponVL_Swap: 0x333399, WeaponLt_Swap: 0xDCE2FE, Weapon_Swap: 0xFDFDFD, WeaponDk_Swap: 0xDAEEFE, WeaponAcc_Swap: 0xFDEDD5,
};

const LASTJUMP_SEED_COLORS = {
  HairLt_Swap: 0xB58E8C, Hair_Swap: 0x9F9696, HairDk_Swap: 0xB77A7A,
  Body1VL_Swap: 0x8E7A7A, Body1Lt_Swap: 0x625959, Body1_Swap: 0xB32D2D, Body1Dk_Swap: 0x7A3D3D, Body1VD_Swap: 0x7E3030, Body1Acc_Swap: 0x593C3C,
  Body2VL_Swap: 0xE0E0E0, Body2Lt_Swap: 0xCFCFCF, Body2_Swap: 0xC0C0C0, Body2Dk_Swap: 0xB9B9B9, Body2VD_Swap: 0xACACAC, Body2Acc_Swap: 0xA0A0A0,
  SpecialVL_Swap: 0xFF9900, SpecialLt_Swap: 0xFF9933, Special_Swap: 0xFF6600, SpecialDk_Swap: 0xFF0000, SpecialVD_Swap: 0xFFCC00, SpecialAcc_Swap: 0xFFFF00,
  ClothVL_Swap: 0x8E8E8E, ClothLt_Swap: 0x757575, Cloth_Swap: 0x515151, ClothDk_Swap: 0x513D3D,
  WeaponVL_Swap: 0xA5FFF4, WeaponLt_Swap: 0x30E0D1, Weapon_Swap: 0xFFFFFF, WeaponDk_Swap: 0x515151, WeaponAcc_Swap: 0x7D8B9F,
};

const SEED_PALETTES_BY_TYPE = {
  color: COLOR_SEED_COLORS,
  dash: DASH_SEED_COLORS,
  gc: GC_SEED_COLORS,
  lastjump: LASTJUMP_SEED_COLORS,
};
const SPRITE_TYPE_LABELS = { color: 'Color', dash: 'Dash', gc: 'Gravity Cancel', lastjump: 'Last Jump' };
const SPRITE_TYPE_LS_KEY = 'sprite_type';

const CUSTOM_SPRITE_TYPE_KEY_PREFIX = 'custom:';

function parseSpriteTypeXML(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Malformed XML');
  const root = doc.getElementsByTagName('ColorSchemeType')[0];
  if (!root) throw new Error('No <ColorSchemeType> element found');
  const palette = {};
  for (const p of COLOR_PROPS) {
    const el = root.getElementsByTagName(p)[0];
    if (!el?.textContent) throw new Error(`Missing value for ${p}`);
    let val = el.textContent.trim();
    if (val.startsWith('#')) val = val.slice(1);
    else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
    const v = parseInt(val, 16);
    if (isNaN(v)) throw new Error(`Invalid value for ${p}`);
    palette[p] = v;
  }
  for (const p of EXTENDED_COLOR_PROPS) {
    const el = root.getElementsByTagName(p)[0];
    if (!el?.textContent) continue;
    let val = el.textContent.trim();
    if (val.startsWith('#')) val = val.slice(1);
    else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
    const v = parseInt(val, 16);
    if (!isNaN(v)) palette[p] = v;
  }
  const nameAttr = root.getAttribute('ColorSchemeName');
  return { palette, name: nameAttr && nameAttr.trim() ? nameAttr.trim() : null };
}

async function loadCustomSpriteTypes() {
  if (!isDesktopApp()) return;
  for (const key of Object.keys(SEED_PALETTES_BY_TYPE)) {
    if (key.startsWith(CUSTOM_SPRITE_TYPE_KEY_PREFIX)) {
      delete SEED_PALETTES_BY_TYPE[key];
      delete SPRITE_TYPE_LABELS[key];
    }
  }
  let entries = [];
  try {
    entries = await window.pywebview.api.list_custom_sprite_types();
  } catch (e) {  }

  const failures = [];
  for (const entry of entries) {
    const key = CUSTOM_SPRITE_TYPE_KEY_PREFIX + entry.filename;
    if (entry.error) { failures.push(`${entry.filename} (${entry.error})`); continue; }
    try {
      const { palette, name } = parseSpriteTypeXML(entry.xml);
      SEED_PALETTES_BY_TYPE[key] = palette;
      SPRITE_TYPE_LABELS[key] = name || entry.name;
    } catch (e) {
      failures.push(`${entry.filename} (${e.message})`);
    }
  }
  if (failures.length) {
    showToast(`Skipped ${failures.length} sprite type file(s): ${failures.join(', ')}`, 'error');
  }
  refreshSpriteTypeDropdown();
}

async function saveCurrentAsSpriteType() {
  if (!isDesktopApp()) { showToast('Custom sprite types only work in the desktop app', 'error'); return; }
  const defaultName = scheme.ColorSchemeName || 'MySpriteType';
  const name = window.prompt('Sprite type name:', defaultName);
  if (!name || !name.trim()) return;

  try {
    const xmlText = scheme.generateXML(activeColorProps());
    const result = await window.pywebview.api.save_sprite_type_xml(xmlText, name.trim());
    await loadCustomSpriteTypes();
    const key = CUSTOM_SPRITE_TYPE_KEY_PREFIX + result.filename;
    if (SEED_PALETTES_BY_TYPE[key]) {
      activeSpriteType = key;
      localStorage.setItem(SPRITE_TYPE_LS_KEY, key);
      refreshSpriteTypeDropdown();
    }
    showToast(`Saved sprite type "${result.filename}"`, 'info');
  } catch (e) {
    showToast(`Could not save sprite type: ${e.message || e}`, 'error');
  }
}

function refreshSpriteTypeDropdown() {
  if (!spriteTypeSharedDD) return;
  spriteTypeSharedDD.setItems([{
    label: 'Sprite Type',
    items: Object.keys(SEED_PALETTES_BY_TYPE)
      .filter((t) => t !== 'color')
      .map((t) => ({ value: t, label: SPRITE_TYPE_LABELS[t] })),
  }]);
  syncSpriteTypeSelectors();
}

function syncSpriteTypeSelectors() {
  if (spriteTypeColorBtn) spriteTypeColorBtn.classList.toggle('btn-primary', activeSpriteType === 'color');
  if (spriteTypeSharedDD) spriteTypeSharedDD.setValue(activeSpriteType === 'color' ? null : activeSpriteType);
  document.body.classList.toggle('is-color-sprite-type', activeSpriteType === 'color');
}

let activeSpriteType = localStorage.getItem(SPRITE_TYPE_LS_KEY) || 'color';
if (!SEED_PALETTES_BY_TYPE[activeSpriteType]) activeSpriteType = 'color';

function getActiveSeedColors() { return SEED_PALETTES_BY_TYPE[activeSpriteType]; }

function isExtendedSpriteType() { return activeSpriteType !== 'color'; }

function activeColorProps() {
  return isExtendedSpriteType() ? COLOR_PROPS.concat(EXTENDED_COLOR_PROPS) : COLOR_PROPS;
}

function gridCellsFor(colId) {
  return (isExtendedSpriteType() ? GRID_CELLS_FULL : GRID_CELLS)[colId];
}

COLOR_PROP_INDEX_BY_ID = new Map();
ALL_COLOR_PROPS.forEach((p, i) => {
  COLOR_PROP_INDEX_BY_ID.set(p.toLowerCase(), i);
  COLOR_PROP_INDEX_BY_ID.set(p.replace(/_Swap$/, '').toLowerCase(), i);
});

class ColorSchemeType {
  constructor() {
    this.HairLt_Swap = 0xFF8080; this.Hair_Swap = 0xFF0000; this.HairDk_Swap = 0x800000;
    this.Body1VL_Swap = 0xFFE0C0; this.Body1Lt_Swap = 0xFFC080; this.Body1_Swap = 0xFF8000;
    this.Body1Dk_Swap = 0x804000; this.Body1VD_Swap = 0x402000; this.Body1Acc_Swap = 0xFFC000;
    this.Body2VL_Swap = 0xFFFFC0; this.Body2Lt_Swap = 0xFFFF80; this.Body2_Swap = 0xFFFF00;
    this.Body2Dk_Swap = 0x808000; this.Body2VD_Swap = 0x404000; this.Body2Acc_Swap = 0xC0FF00;
    this.SpecialVL_Swap = 0xC0FFC0; this.SpecialLt_Swap = 0x80FF80; this.Special_Swap = 0x00FF00;
    this.SpecialDk_Swap = 0x008000; this.SpecialVD_Swap = 0x004000; this.SpecialAcc_Swap = 0x00FFC0;
    this.ClothVL_Swap = 0xC0C0FF; this.ClothLt_Swap = 0x8080FF; this.Cloth_Swap = 0x0000FF; this.ClothDk_Swap = 0x000080;
    this.WeaponVL_Swap = 0xFFC0FF; this.WeaponLt_Swap = 0xFF80FF; this.Weapon_Swap = 0xFF00FF;
    this.WeaponDk_Swap = 0x800080; this.WeaponAcc_Swap = 0xFF0080;

    this.HairVL_Swap = 0xFFC0C0; this.HairAcc_Swap = 0xFF4040; this.HairVD_Swap = 0x400000;
    this.ClothVD_Swap = 0x000040; this.ClothAcc_Swap = 0x4040FF;
    this.WeaponVD_Swap = 0x400040;
  }

  _hex6(n) { return (n & 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase(); }

  generateXML(props = COLOR_PROPS) {
    let xml = '<ColorSchemeType>\n';
    for (const p of props) xml += `\t<${p}>0x${this._hex6(this[p])}</${p}>\n`;
    return xml + '</ColorSchemeType>';
  }

  generateINI(props = COLOR_PROPS) {
    return props.map(p => `${p.replace(/_Swap$/, '')}=#${this._hex6(this[p])}`).join('\n');
  }

  generateSVG() {
    const doc = new DOMParser().parseFromString(_svgTemplateText(), 'image/svg+xml');
    for (const p of COLOR_PROPS) {
      const node = doc.getElementById(p);
      if (!node) continue;
      const hex = `#${this._hex6(this[p])}`;
      const style = node.getAttribute('style') || '';
      node.setAttribute('style', style.replace(/fill:#[0-9a-fA-F]{6}/, `fill:${hex}`));
    }
    return new XMLSerializer().serializeToString(doc);
  }

  loadXML(xml, locked) {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Malformed XML');
    const root = doc.getElementsByTagName('ColorSchemeType')[0];
    if (!root) throw new Error('ColorSchemeType not found in XML');
    for (const p of COLOR_PROPS) {
      if (locked && locked.has(getColumnFromProp(p))) continue;
      const el = root.getElementsByTagName(p)[0];
      if (!el?.textContent) throw new Error(`Missing value for ${p}`);
      let val = el.textContent.trim();
      if (val.startsWith('#')) val = val.slice(1);
      else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
      const v = parseInt(val, 16);
      if (isNaN(v)) throw new Error(`Invalid value for ${p}`);
      this[p] = v;
    }
    for (const p of EXTENDED_COLOR_PROPS) {
      if (locked && locked.has(getColumnFromProp(p))) continue;
      const el = root.getElementsByTagName(p)[0];
      if (!el?.textContent) continue;
      let val = el.textContent.trim();
      if (val.startsWith('#')) val = val.slice(1);
      else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
      const v = parseInt(val, 16);
      if (!isNaN(v)) this[p] = v;
    }
  }

  loadINI(ini, locked) {
    const map = {};
    for (const line of ini.split(/\r?\n/).filter(l => l.trim())) {
      const eq = line.indexOf('=');
      if (eq === -1) throw new Error(`Invalid line: ${line}`);
      map[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
    for (const p of COLOR_PROPS) {
      if (locked && locked.has(getColumnFromProp(p))) continue;
      const key = p.replace(/_Swap$/, '');
      if (!(key in map)) throw new Error(`Missing value for ${key}`);
      let val = map[key];
      if (val.startsWith('#')) val = val.slice(1);
      else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
      const v = parseInt(val, 16);
      if (isNaN(v)) throw new Error(`Invalid value for ${key}`);
      this[p] = v;
    }
  }

  loadPcode(pcode, locked) {
    const values = [];
    const re = /pushuint\s+(\d+)/g;
    let m;
    while ((m = re.exec(pcode))) values.push(parseInt(m[1], 10));
    if (values.length < 35) {
      throw new Error(`Expected 35 pushuint values in the colour array, found ${values.length}`);
    }
    const PCODE_SLOT_INDEXES = [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
      16, 17, 18, 19, 20, 21, 26, 27, 28, 29, 30, 31, 32, 33, 34,
    ];
    COLOR_PROPS.forEach((p, i) => {
      if (locked && locked.has(getColumnFromProp(p))) return;
      const v = values[PCODE_SLOT_INDEXES[i]];
      if (v === undefined) throw new Error(`Missing value for ${p}`);
      this[p] = v;
    });
  }

  loadJSON(json, locked) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const colors = (data && typeof data.colors === 'object' && data.colors)
      ? data.colors
      : (data && typeof data.palette === 'object' && data.palette)
        ? data.palette
        : data;
    if (!colors || typeof colors !== 'object') throw new Error('No colour data found in JSON');
    for (const p of COLOR_PROPS) {
      if (locked && locked.has(getColumnFromProp(p))) continue;
      const key = p.replace(/_Swap$/, '');
      if (!(key in colors)) throw new Error(`Missing value for ${key}`);
      let val = String(colors[key]).trim();
      if (val.startsWith('#')) val = val.slice(1);
      else if (val.startsWith('0x') || val.startsWith('0X')) val = val.slice(2);
      const v = parseInt(val, 16);
      if (isNaN(v)) throw new Error(`Invalid value for ${key}`);
      this[p] = v;
    }
  }

  loadSVG(svgText, locked) {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid SVG file');
    const readFill = (node) => {
      const style = node.getAttribute('style') || '';
      const m = style.match(/fill:\s*#?([0-9a-fA-F]{6})/);
      if (m) return m[1];
      const attr = node.getAttribute('fill');
      if (attr && /^#?[0-9a-fA-F]{6}$/.test(attr)) return attr.replace('#', '');
      return null;
    };
    for (const p of COLOR_PROPS) {
      if (locked && locked.has(getColumnFromProp(p))) continue;
      let node = doc.getElementById(p);
      if (!node) node = doc.querySelector(`[data-swap="${p}"]`);
      if (!node) throw new Error(`Missing element for ${p}`);
      const hex = readFill(node);
      if (!hex) throw new Error(`No fill colour found for ${p}`);
      const v = parseInt(hex, 16);
      if (isNaN(v)) throw new Error(`Invalid value for ${p}`);
      this[p] = v;
    }
  }

  loadHexString(hex) {
    if (hex.length !== 180) throw new Error('Invalid hex string length');
    COLOR_PROPS.forEach((p, i) => {
      const v = parseInt(hex.slice(i * 6, i * 6 + 6), 16);
      if (isNaN(v)) throw new Error(`Invalid value for ${p}`);
      this[p] = v;
    });
  }

  toHexString() {
    return COLOR_PROPS.map(p => this._hex6(this[p])).join('');
  }
}

class GameColorSchemeType extends ColorSchemeType {
  constructor() {
    super();
    for (const p of COLOR_PROPS) this[p] = 0;
    this.ColorSchemeName = '';
    this.ColorSchemeID = 0;
    this.DisplayNameKey = '';
    this.OrderID = 0;
    this.TeamColor = 0;
  }
}

class Dropdown {
  constructor(container, opts = {}) {
    this._container = container;
    this._placeholder = opts.placeholder || 'Select…';
    this._searchable = opts.searchable ?? false;
    this._defaultIconHtml = opts.defaultIconHtml || '';
    this._onChange = opts.onChange || null;
    this._open = false;
    this._value = null;
    this._items = [];
    this._filtered = [];
    this._disabled = null;
    this._build();
    this._onOutsideClick = (e) => {
      if (!this._container.contains(e.target)) this.close();
    };
  }

  setItems(groups) {
    this._items = [];
    for (const g of groups) {
      for (const it of g.items) {
        this._items.push({ value: it.value, label: it.label, iconHtml: it.iconHtml || '', group: g.label });
      }
    }
    this._filtered = this._items;
    this._renderList();
  }

  setValue(val) {
    const item = this._items.find(i => i.value === val);
    this._value = val;
    this._btnText.textContent = item ? item.label : this._placeholder;
    this._btnIcon.innerHTML = item?.iconHtml || this._defaultIconHtml || '';
    this._btnIcon.classList.toggle('has-icon', !!(item?.iconHtml || this._defaultIconHtml));
    this._highlightActive();
  }

  getValue() { return this._value; }

  reset() {
    this._value = null;
    this._btnText.textContent = this._placeholder;
    this._btnIcon.innerHTML = this._defaultIconHtml || '';
    this._btnIcon.classList.toggle('has-icon', !!this._defaultIconHtml);
    this._highlightActive();
  }

  onChange(fn) { this._onChange = fn; }

  setDisabledValues(s) { this._disabled = s; this._renderList(); }

  open() {
    if (this._open) return;
    this._open = true;
    this._menu.classList.add('open');
    this._container.classList.add('dropdown-active');
    document.addEventListener('pointerdown', this._onOutsideClick, true);
    if (this._searchable && this._searchInput) {
      this._searchInput.value = '';
      this._filter('');
      this._searchInput.focus();
    }
    this._highlightActive();
    this._scrollToActive();
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this._menu.classList.remove('open');
    this._container.classList.remove('dropdown-active');
    document.removeEventListener('pointerdown', this._onOutsideClick, true);
  }

  toggle() { this._open ? this.close() : this.open(); }

  _build() {
    this._container.classList.add('dropdown');

    this._btn = el('button', { className: 'dropdown-btn', type: 'button' });
    this._btnIcon = el('span', { className: 'dropdown-btn-icon' });
    this._btnIcon.innerHTML = this._defaultIconHtml || '';
    this._btnIcon.classList.toggle('has-icon', !!this._defaultIconHtml);
    this._btnText = el('span', { className: 'dropdown-btn-text', textContent: this._placeholder });
    const arrow = el('span', { className: 'dropdown-arrow', innerHTML: ICONS.chevron });
    this._btn.append(this._btnIcon, this._btnText, arrow);
    this._btn.addEventListener('click', () => this.toggle());

    this._menu = el('div', { className: 'dropdown-menu' });

    if (this._searchable) {
      const searchWrap = el('div', { className: 'dropdown-search' });
      const searchIcon = el('span', { className: 'dropdown-search-icon', innerHTML: ICONS.search });
      this._searchInput = el('input', { type: 'text', className: 'dropdown-search-input', placeholder: 'Search…' });
      this._searchInput.addEventListener('input', () => this._filter(this._searchInput.value));
      searchWrap.append(searchIcon, this._searchInput);
      this._menu.appendChild(searchWrap);
    }

    this._list = el('div', { className: 'dropdown-list' });
    this._menu.appendChild(this._list);

    this._container.append(this._btn, this._menu);
  }

  _filter(query) {
    const q = query.toLowerCase().trim();
    this._filtered = q ? this._items.filter(i => i.label.toLowerCase().includes(q)) : this._items;
    this._renderList();
  }

  _renderList() {
    this._list.innerHTML = '';
    let lastGroup = null;
    for (const item of this._filtered) {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        this._list.appendChild(el('div', { className: 'dropdown-group-header', textContent: item.group }));
      }
      const isDisabled = this._disabled && this._disabled.has(item.value);
      const btn = el('button', {
        className: 'dropdown-item' + (item.value === this._value ? ' active' : '') + (isDisabled ? ' disabled' : ''),
        type: 'button',
        dataset: { value: item.value },
      });

      const content = el('span', { className: 'dropdown-item-content' });
      if (item.iconHtml) {
        content.appendChild(el('span', { className: 'dropdown-item-icon', innerHTML: item.iconHtml }));
      }
      content.appendChild(el('span', { className: 'dropdown-item-label', textContent: item.label }));
      btn.appendChild(content);

      if (isDisabled) {
        btn.style.opacity = '0.45';
        btn.style.pointerEvents = 'none';
      } else {
        btn.addEventListener('click', () => this._select(item));
      }
      this._list.appendChild(btn);
    }
  }

  _select(item) {
    this._value = item.value;
    this._btnText.textContent = item.label;
    this._btnIcon.innerHTML = item.iconHtml || this._defaultIconHtml || '';
    this._btnIcon.classList.toggle('has-icon', !!(item.iconHtml || this._defaultIconHtml));
    this.close();
    if (this._onChange) this._onChange(item.value, item);
  }

  _highlightActive() {
    for (const el of this._list.querySelectorAll('.dropdown-item')) {
      el.classList.toggle('active', el.dataset.value === String(this._value));
    }
  }

  _scrollToActive() {
    const active = this._list.querySelector('.dropdown-item.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
}

class Editor {
  constructor(textarea, theme = 'dark') {
    this._changeCb = null;
    this._suppressing = false;
    this._format = 'xml';
    this._pendingText = null;
    this._setTimer = 0;
    this._chipMarks = [];

    this._cm = CodeMirror.fromTextArea(textarea, {
      lineNumbers: true,
      lineWrapping: true,
      theme: theme === 'dark' ? 'material-darker' : 'default',
      mode: 'xml',
      tabSize: 2,
      viewportMargin: Infinity,
    });

    this._cm.on('change', () => {
      if (!this._suppressing && this._changeCb) this._changeCb(this._cm.getValue());
    });
  }

  onChange(fn) { this._changeCb = fn; }

  getValue() { return this._pendingText ?? this._cm.getValue(); }

  setValue(text) {
    this._pendingText = text;
    clearTimeout(this._setTimer);
    this._setTimer = setTimeout(() => this._flush(), 80);
  }

  _flush() {
    if (this._pendingText == null) return;
    this._suppressing = true;
    this._cm.setValue(this._pendingText);
    this._suppressing = false;
    this._pendingText = null;
    this._updateChips();
  }

  setTheme(theme) {
    this._cm.setOption('theme', theme === 'dark' ? 'material-darker' : 'default');
  }

  refresh() {
    requestAnimationFrame(() => this._cm.refresh());
  }

  _updateChips() {
    for (const m of this._chipMarks) m.clear();
    this._chipMarks = [];

    const hexRe = /(?:0x|#)([0-9A-Fa-f]{6})\b/g;
    this._cm.eachLine((lineHandle) => {
      const lineNo = this._cm.getLineNumber(lineHandle);
      const text = lineHandle.text;
      let match;
      hexRe.lastIndex = 0;
      while ((match = hexRe.exec(text)) !== null) {
        const color = '#' + match[1];
        const widget = document.createElement('span');
        widget.className = 'cm-color-chip';
        widget.style.backgroundColor = color;
        const bm = this._cm.setBookmark(
          { line: lineNo, ch: match.index },
          { widget, insertLeft: true }
        );
        this._chipMarks.push(bm);
      }
    });
  }

}

class ColorGrid {
  constructor(container) {
    this._container = container;
    this._selectCb = null;
    this._activeProp = null;
    this._cells = {};
    this._lockStates = {};
    this._fillRowCb = null;
    this._rowPickCb = null;
    this._rowHueCb = null;
    this._multiSelectMode = false;
    this._multiSelected = new Set();
    this._multiSelectChangeCb = null;
    this._build();
  }

  onSelect(fn) { this._selectCb = fn; }

  onMultiSelectChange(fn) { this._multiSelectChangeCb = fn; }

  isMultiSelectMode() { return this._multiSelectMode; }

  setMultiSelectMode(on) {
    this._multiSelectMode = !!on;
    this._container.classList.toggle('grid-multiselect', this._multiSelectMode);
    if (!this._multiSelectMode) this.clearMultiSelected();
  }

  getMultiSelected() { return new Set(this._multiSelected); }

  clearMultiSelected() {
    for (const p of this._multiSelected) {
      const c = this._cells[p];
      if (c) c.classList.remove('multi-selected');
    }
    this._multiSelected.clear();
    if (this._multiSelectChangeCb) this._multiSelectChangeCb(0);
  }

  _toggleMultiSelect(prop, cell) {
    if (this._multiSelected.has(prop)) {
      this._multiSelected.delete(prop);
      cell.classList.remove('multi-selected');
    } else {
      this._multiSelected.add(prop);
      cell.classList.add('multi-selected');
    }
    if (this._multiSelectChangeCb) this._multiSelectChangeCb(this._multiSelected.size);
  }

  onFillRow(fn) { this._fillRowCb = fn; }

  onRowPickRequest(fn) { this._rowPickCb = fn; }

  onRowHueShift(fn) { this._rowHueCb = fn; }

  getActiveProp() { return this._activeProp; }

  updateFromScheme(scheme) {
    for (const p of Object.keys(this._cells)) {
      const cell = this._cells[p];
      if (!cell) continue;
      const hex = intToHex(scheme[p]);
      cell.style.backgroundColor = hex;
      cell.dataset.hex = hex;
      const overlay = cell.querySelector('.grid-cell-hex');
      if (overlay) overlay.textContent = hex;
    }
  }

  getLockedColumns() {
    const s = new Set();
    for (const [col, locked] of Object.entries(this._lockStates)) {
      if (locked) s.add(col);
    }
    return s;
  }

  rebuild() {
    const oldLocks = { ...this._lockStates };
    const oldActive = this._activeProp;
    const oldMultiSelected = new Set(this._multiSelected);
    this._build();
    for (const [col, locked] of Object.entries(oldLocks)) {
      if (!locked) continue;
      this._lockStates[col] = true;
      const cb = this._container.querySelector(`.grid-lock[data-col="${col}"]`);
      if (cb) cb.checked = true;
    }
    if (oldActive && this._cells[oldActive]) this._setActive(oldActive);
    if (this._multiSelectMode) {
      this._container.classList.add('grid-multiselect');
      for (const prop of oldMultiSelected) {
        const cell = this._cells[prop];
        if (cell) { this._multiSelected.add(prop); cell.classList.add('multi-selected'); }
      }
    }
  }

  select(prop) {
    this._setActive(prop);
  }

  _build() {
    this._container.classList.add('color-grid');
    this._container.innerHTML = '';

    const table = el('div', { className: 'grid-table' });

    const headerRow = el('div', { className: 'grid-row grid-header' });
    headerRow.appendChild(el('div', { className: 'grid-corner' }));
    for (const row of GRID_ROWS) {
      const head = el('div', { className: 'grid-col-head' });
      const label = el('span', { className: 'grid-col-label', textContent: row.label, title: row.tip });
      head.appendChild(label);
      headerRow.appendChild(head);
    }
    table.appendChild(headerRow);

    for (const col of GRID_COLUMNS) {
      const rowEl = el('div', { className: 'grid-row' });

      const rowLabelWrap = el('div', { className: 'grid-row-label-wrap' });
      const lockCb = el('input', { type: 'checkbox', className: 'grid-lock', title: `Lock ${col.label}`, dataset: { col: col.id } });
      lockCb.addEventListener('change', () => { this._lockStates[col.id] = lockCb.checked; });
      this._lockStates[col.id] = false;
      const rowLabel = el('span', { className: 'grid-row-label', textContent: col.label, title: col.tip });
      const rowPickBtn = el('button', {
        type: 'button',
        className: 'grid-row-pick-btn',
        title: `Copy the row "${col.label}" from a saved in-game scheme`,
        innerHTML: ICONS.load,
      });
      rowPickBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._rowPickCb) this._rowPickCb(col.id);
      });
      rowLabelWrap.append(lockCb, rowLabel, rowPickBtn);
      rowEl.appendChild(rowLabelWrap);

      for (const row of GRID_ROWS) {
        if (gridCellsFor(col.id).has(row.suffix)) {
          const prop = propName(col.id, row.suffix);
          const cell = el('div', {
            className: 'grid-cell',
            title: friendlyName(prop) + ' (double-click: colour the row · Shift+double-click: metallic row)',
            dataset: { prop },
          });
          const overlay = el('span', { className: 'grid-cell-hex' });
          cell.appendChild(overlay);
          cell.addEventListener('click', () => {
            if (this._multiSelectMode) this._toggleMultiSelect(prop, cell);
            else this._setActive(prop);
          });
          cell.addEventListener('dblclick', (e) => {
            e.preventDefault();
            if (this._fillRowCb) this._fillRowCb(col.id, prop, e.shiftKey);
          });
          rowEl.appendChild(cell);
          this._cells[prop] = cell;
        } else {
          rowEl.appendChild(el('div', { className: 'grid-cell grid-cell-empty' }));
        }
      }
      table.appendChild(rowEl);
    }

    this._container.appendChild(table);
    this._table = table;
    this._setupResize();
  }

  _setupResize() {
    const ro = new ResizeObserver(() => this._fitCells());
    ro.observe(this._container);
    requestAnimationFrame(() => this._fitCells());
  }

  _fitCells() {
    const rect = this._container.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (!w || !h) return;

    const headerEl = this._table.querySelector('.grid-header');
    const headerH = headerEl ? headerEl.getBoundingClientRect().height + 3 : 32;

    const isMobile = window.matchMedia('(max-width: 680px)').matches;
    const labelCol = isMobile ? 62 : 92;
    const GAP = 3;
    const COLS = 6;
    const ROWS = 6;

    const fromW = (w - labelCol - (COLS + 1) * GAP) / COLS;
    const fromH = (h - headerH - (ROWS) * GAP) / ROWS;
    const cellSize = Math.max(20, Math.floor(Math.min(fromW, fromH)));

    this._table.style.setProperty('--cell-size', cellSize + 'px');
  }

  _setActive(prop) {
    const oldCell = this._container.querySelector('.grid-cell.active');
    if (oldCell) oldCell.classList.remove('active');

    this._activeProp = prop;
    const cell = this._cells[prop];
    if (cell) cell.classList.add('active');
    if (this._selectCb) this._selectCb(prop);
  }
}

const SZ      = 170;
const STRIP_W = 14;
const TRK_W   = 160;
const TRK_H   = 10;

class ColorPicker {
  constructor(container) {
    this._container = container;
    this._h = 0; this._s = 255; this._v = 255;
    this._oldHex = 0xFF0000;
    this._changeCb = null;
    this._canvasMode = 'hue-cube';
    this._sliderMode = 'hsb';
    this._dragging = null;
    this._sliders = {};
    this._modelCache = { cmyk: null, lab: null };
    this._transformBtns = {};
    this._transformInterceptCb = null;
    this._multiSelectToggleCb = null;
    this._multiSelectBtn = null;
    this._build();
    this._switchCanvas(this._canvasMode);
    this._switchSliders(this._sliderMode);
  }

  onChange(fn)  { this._changeCb = fn; }
  setTheme()    {  }

  getColor() {
    const [r, g, b] = hsvToRgb(this._h, this._s, this._v);
    return (r << 16) | (g << 8) | b;
  }

  setColor(hexInt, { updateOld = false } = {}) {
    const r = (hexInt >> 16) & 0xFF, g = (hexInt >> 8) & 0xFF, b = hexInt & 0xFF;
    [this._h, this._s, this._v] = rgbToHsv(r, g, b);
    if (updateOld) this._oldHex = hexInt;
    this._fullSync();
  }

  _build() {
    this._container.classList.add('pk');
    this._container.innerHTML = '';

    const CMODES = [
      ['hue-cube', 'Hue'],
      ['bri-cube', 'Bright'],
      ['wheel',    'Wheel'],
      ['grey',     'Grey'],
    ];
    const ctabs = el('div', { className: 'pk-tabs' });
    for (const [id, lbl] of CMODES) {
      const b = el('button', { className: 'pk-tab', type: 'button', textContent: lbl, dataset: { m: id } });
      b.addEventListener('pointerdown', () => this._switchCanvas(id));
      ctabs.appendChild(b);
    }
    this._container.appendChild(ctabs);

    this._area = el('div', { className: 'pk-area' });
    this._container.appendChild(this._area);

    const sw = el('div', { className: 'pk-swatches' });
    this._oldSw = el('div', { className: 'pk-sw pk-sw-old', title: 'Previous' });
    this._newSw = el('div', { className: 'pk-sw pk-sw-new', title: 'Current' });
    sw.append(this._oldSw, this._newSw);
    this._container.appendChild(sw);

    const SMODES = [['hsb','HSB'],['rgb','RGB'],['cmyk','CMYK'],['lab','LAB'],['hex','Hex']];
    const stabs = el('div', { className: 'pk-tabs pk-tabs-sm' });
    for (const [id, lbl] of SMODES) {
      const b = el('button', { className: 'pk-tab', type: 'button', textContent: lbl, dataset: { s: id } });
      b.addEventListener('pointerdown', () => this._switchSliders(id));
      stabs.appendChild(b);
    }
    this._container.appendChild(stabs);

    this._sliderBox = el('div', { className: 'pk-sliders' });
    this._container.appendChild(this._sliderBox);

    const hr = el('div', { className: 'pk-hex-row' });
    const hl = el('span', { className: 'pk-lbl', textContent: '#' });
    this._hexIn = el('input', {
      type: 'text', className: 'pk-field pk-hex-field',
      maxlength: '6', spellcheck: 'false', autocomplete: 'off',
    });
    this._hexIn.addEventListener('change', () => this._onHexInput());
    const copyBtn = el('button', {
      type: 'button', className: 'pk-hex-btn', title: 'Copy hex',
      innerHTML: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 10.5v-7A1 1 0 013.5 2.5h7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    });
    copyBtn.addEventListener('click', () => this._copyHex());
    const pasteBtn = el('button', {
      type: 'button', className: 'pk-hex-btn', title: 'Paste hex',
      innerHTML: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="8" height="11" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.2 2h3.6a.6.6 0 01.6.6v1a.6.6 0 01-.6.6H6.2a.6.6 0 01-.6-.6v-1a.6.6 0 01.6-.6z" fill="currentColor"/></svg>',
    });
    pasteBtn.addEventListener('click', () => this._pasteHex());
    hr.append(hl, this._hexIn, copyBtn, pasteBtn);
    this._container.appendChild(hr);

    const trTitle = el('div', { className: 'pk-quick-title-row' });
    trTitle.appendChild(el('span', { className: 'pk-quick-title', textContent: 'Quick Transform' }));
    this._multiSelectBtn = el('button', {
      type: 'button',
      className: 'pk-multiselect-btn',
      textContent: 'Select multiple',
      title: 'Toggle multi-select: pick several swatches and adjust them all at once',
    });
    this._multiSelectBtn.addEventListener('click', () => {
      if (this._multiSelectToggleCb) this._multiSelectToggleCb();
    });
    trTitle.appendChild(this._multiSelectBtn);
    this._container.appendChild(trTitle);

    const tr = el('div', { className: 'pk-transform' });

    const iconSvg = (name) => {
      const map = {
        hMinus: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        hPlus: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8h3M6.5 6.5v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        hue: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2v12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        sMinus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12l5-8 5 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.5 10.5h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        sPlus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12l5-8 5 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.5 10.5h3M7 9v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        sat: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12l5-8 5 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
        bMinus: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M4 4l1 1M11 11l1 1M4 12l1-1M11 5l1-1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
        bPlus: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M4 4l1 1M11 11l1 1M4 12l1-1M11 5l1-1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><path d="M6.6 8h2.8M8 6.6v2.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
        bri: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M4 4l1 1M11 11l1 1M4 12l1-1M11 5l1-1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
        invert: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2v12" stroke="currentColor" stroke-width="1.5"/><path d="M8 2a6 6 0 010 12" fill="currentColor"/></svg>',
        old: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 7.5A4.5 4.5 0 118 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M3.5 3.5v4h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        comp: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.5v11" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="3" r="1.2" fill="currentColor"/><circle cx="8" cy="13" r="1.2" fill="currentColor"/></svg>',
      };
      return map[name] || '';
    };

    const mkAction = (id, iconName, title, fn, cls = '') => {
      const b = el('button', {
        className: `pk-tbtn ${cls}`.trim(),
        type: 'button',
        title,
        dataset: { tid: id },
      });
      b.appendChild(el('span', { className: 'pk-ticon', innerHTML: iconSvg(iconName) }));
      b.addEventListener('click', fn);
      this._transformBtns[id] = b;
      return b;
    };

    const mkRow = (leftId, leftLabel, leftTip, leftFn, rightId, rightLabel, rightTip, rightFn) => {
      const row = el('div', { className: 'pk-trow pk-trow-2' });
      row.append(
        mkAction(leftId, leftLabel, leftTip, leftFn, 'pk-tbtn-action'),
        mkAction(rightId, rightLabel, rightTip, rightFn, 'pk-tbtn-action')
      );
      tr.appendChild(row);
    };

    mkRow('h-', 'hMinus', 'Hue -15° (selected swatches)', () => this._transformAction('hue', -15), 'h+', 'hPlus', 'Hue +15° (selected swatches)', () => this._transformAction('hue', 15));
    mkRow('s-', 'sMinus', 'Saturation -20 (selected swatches)', () => this._transformAction('sat', -20), 's+', 'sPlus', 'Saturation +20 (selected swatches)', () => this._transformAction('sat', 20));
    mkRow('b-', 'bMinus', 'Brightness -20 (selected swatches)', () => this._transformAction('bri', -20), 'b+', 'bPlus', 'Brightness +20 (selected swatches)', () => this._transformAction('bri', 20));

    const bottom = el('div', { className: 'pk-trow pk-trow-bottom' });
    bottom.append(
      mkAction('inv', 'invert', 'Invert', () => this._transformAction('invert', 0)),
      mkAction('old', 'old', 'Restore previous', () => this._restoreOld()),
      mkAction('cmp', 'comp', 'Complement (Hue +180°)', () => this._transformAction('complement', 180))
    );
    tr.appendChild(bottom);

    this._container.appendChild(tr);
  }

  _switchCanvas(mode) {
    this._canvasMode = mode;
    this._dragging = null;
    for (const t of this._container.querySelectorAll('.pk-tab[data-m]'))
      t.classList.toggle('active', t.dataset.m === mode);
    this._area.innerHTML = '';
    this._plane = this._planeCtx = this._planePtr = null;
    this._strip = this._stripCtx = this._stripPtr = null;

    if (mode === 'hue-cube')  this._mkHueCube();
    else if (mode === 'bri-cube') this._mkBriCube();
    else if (mode === 'wheel') this._mkWheel();
    else if (mode === 'grey')  this._mkGrey();

    this._drawCanvas();
  }

  _mkHueCube() {
    const row = el('div', { className: 'pk-row' });
    const pw = el('div', { className: 'pk-plane-w' });
    this._plane = el('canvas', { width: SZ, height: SZ, className: 'pk-cv' });
    this._planeCtx = this._plane.getContext('2d', { willReadFrequently: false });
    this._planePtr = el('div', { className: 'pk-dot' });
    pw.append(this._plane, this._planePtr);
    this._ptrBind(pw, 'plane', (x, y) => {
      this._s = Math.round(x / (SZ - 1) * 255);
      this._v = Math.round((1 - y / (SZ - 1)) * 255);
    });
    const sw = el('div', { className: 'pk-strip-w' });
    this._strip = el('canvas', { width: STRIP_W, height: SZ, className: 'pk-cv pk-cv-strip' });
    this._stripCtx = this._strip.getContext('2d');
    this._stripPtr = el('div', { className: 'pk-bar' });
    sw.append(this._strip, this._stripPtr);
    this._ptrBind(sw, 'strip', null, (y) => { this._h = (y / (SZ - 1)) * 360; });
    row.append(pw, sw);
    this._area.appendChild(row);
  }

  _mkBriCube() {
    const row = el('div', { className: 'pk-row' });
    const pw = el('div', { className: 'pk-plane-w' });
    this._plane = el('canvas', { width: SZ, height: SZ, className: 'pk-cv' });
    this._planeCtx = this._plane.getContext('2d', { willReadFrequently: false });
    this._planePtr = el('div', { className: 'pk-dot' });
    pw.append(this._plane, this._planePtr);
    this._ptrBind(pw, 'plane', (x, y) => {
      this._h = (x / (SZ - 1)) * 360;
      this._s = Math.round((1 - y / (SZ - 1)) * 255);
    });
    const sw = el('div', { className: 'pk-strip-w' });
    this._strip = el('canvas', { width: STRIP_W, height: SZ, className: 'pk-cv pk-cv-strip' });
    this._stripCtx = this._strip.getContext('2d');
    this._stripPtr = el('div', { className: 'pk-bar' });
    sw.append(this._strip, this._stripPtr);
    this._ptrBind(sw, 'strip', null, (y) => { this._v = Math.round((1 - y / (SZ - 1)) * 255); });
    row.append(pw, sw);
    this._area.appendChild(row);
  }

  _mkWheel() {
    const wrap = el('div', { className: 'pk-wheel-w' });
    this._plane = el('canvas', { width: SZ, height: SZ, className: 'pk-cv pk-cv-round' });
    this._planeCtx = this._plane.getContext('2d', { willReadFrequently: false });
    this._planePtr = el('div', { className: 'pk-dot' });
    this._stripPtr = el('div', { className: 'pk-dot pk-dot-ring' });
    wrap.append(this._plane, this._planePtr, this._stripPtr);

    this._wheelRing = this._renderHueRing();
    const cx = SZ / 2, outerR = cx, innerR = outerR * 0.70;
    this._wInnerR = innerR;
    this._wSqSz = Math.floor(innerR * 1.32);
    this._wSqOff = Math.round(cx - this._wSqSz / 2);

    let drag = null;
    wrap.addEventListener('pointerdown', (e) => {
      wrap.setPointerCapture(e.pointerId);
      const r = this._plane.getBoundingClientRect();
      const sc = SZ / r.width;
      const dx = (e.clientX - r.left) * sc - cx, dy = (e.clientY - r.top) * sc - cx;
      drag = (Math.hypot(dx, dy) >= innerR - 4) ? 'ring' : 'sq';
      this._wheelMove(e, drag);
    });
    wrap.addEventListener('pointermove', (e) => { if (drag) this._wheelMove(e, drag); });
    wrap.addEventListener('pointerup',   ()  => { drag = null; });

    this._area.appendChild(wrap);
  }

  _renderHueRing() {
    const oc = document.createElement('canvas');
    oc.width = SZ; oc.height = SZ;
    const ctx = oc.getContext('2d');
    const img = ctx.createImageData(SZ, SZ);
    const d = img.data;
    const c = SZ / 2, outerR = c, innerR = c * 0.70;
    for (let py = 0; py < SZ; py++) {
      for (let px = 0; px < SZ; px++) {
        const dx = px - c, dy = py - c;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist >= innerR - 0.5 && dist <= outerR + 0.5) {
          const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
          const [r, g, b] = hsvToRgb(angle, 255, 255);
          const i = (py * SZ + px) << 2;
          let a = 255;
          if (dist < innerR) a = Math.round((1 - (innerR - dist)) * 255);
          else if (dist > outerR) a = Math.round((1 - (dist - outerR)) * 255);
          d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return oc;
  }

  _wheelMove(e, part) {
    const r = this._plane.getBoundingClientRect();
    const sc = SZ / r.width;
    const c = SZ / 2;
    if (part === 'ring') {
      const dx = (e.clientX - r.left) * sc - c, dy = (e.clientY - r.top) * sc - c;
      this._h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    } else {
      const off = this._wSqOff, sz = this._wSqSz;
      const lx = Math.max(0, Math.min(sz, (e.clientX - r.left) * sc - off));
      const ly = Math.max(0, Math.min(sz, (e.clientY - r.top) * sc  - off));
      this._s = Math.round((lx / sz) * 255);
      this._v = Math.round((1 - ly / sz) * 255);
    }
    this._afterDrag();
  }

  _mkGrey() {
    const wrap = el('div', { className: 'pk-grey-w' });
    this._strip = el('canvas', { width: SZ, height: 20, className: 'pk-cv pk-grey-cv' });
    this._stripCtx = this._strip.getContext('2d');
    this._stripPtr = el('div', { className: 'pk-bar pk-bar-v' });
    wrap.append(this._strip, this._stripPtr);

    let drag = false;
    wrap.addEventListener('pointerdown', (e) => {
      drag = true; wrap.setPointerCapture(e.pointerId); this._greyMove(e);
    });
    wrap.addEventListener('pointermove', (e) => { if (drag) this._greyMove(e); });
    wrap.addEventListener('pointerup',   ()  => { drag = false; });
    this._area.appendChild(wrap);
  }

  _greyMove(e) {
    const r = this._strip.getBoundingClientRect();
    const x = Math.max(0, Math.min(SZ - 1, (e.clientX - r.left) / r.width * SZ));
    this._h = 0; this._s = 0; this._v = Math.round(x / (SZ - 1) * 255);
    this._afterDrag();
  }

  _drawCanvas() {
    const m = this._canvasMode;
    if (m === 'hue-cube')  this._drawHueCube();
    else if (m === 'bri-cube') this._drawBriCube();
    else if (m === 'wheel') this._drawWheel();
    else if (m === 'grey')  this._drawGrey();
  }

  _drawHueCube() {
    const ctx = this._planeCtx; if (!ctx) return;
    const [r, g, b] = hsvToRgb(this._h, 255, 255);
    const gH = ctx.createLinearGradient(0, 0, SZ, 0);
    gH.addColorStop(0, '#fff'); gH.addColorStop(1, `rgb(${r},${g},${b})`);
    ctx.fillStyle = gH; ctx.fillRect(0, 0, SZ, SZ);
    const gV = ctx.createLinearGradient(0, 0, 0, SZ);
    gV.addColorStop(0, 'rgba(0,0,0,0)'); gV.addColorStop(1, '#000');
    ctx.fillStyle = gV; ctx.fillRect(0, 0, SZ, SZ);

    this._drawHueStrip();

    if (this._planePtr) {
      this._planePtr.style.left = (this._s / 255 * 100) + '%';
      this._planePtr.style.top  = ((1 - this._v / 255) * 100) + '%';
    }
    if (this._stripPtr) this._stripPtr.style.top = (this._h / 360 * 100) + '%';
  }

  _drawBriCube() {
    const ctx = this._planeCtx; if (!ctx) return;
    const img = ctx.createImageData(SZ, SZ);
    const d = img.data;
    for (let y = 0; y < SZ; y++) {
      const sat = Math.round((1 - y / (SZ - 1)) * 255);
      for (let x = 0; x < SZ; x++) {
        const hue = (x / (SZ - 1)) * 360;
        const [r, g, b] = hsvToRgb(hue, sat, this._v);
        const i = (y * SZ + x) << 2;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const sc = this._stripCtx; if (!sc) return;
    const [cr, cg, cb] = hsvToRgb(this._h, this._s, 255);
    const gV = sc.createLinearGradient(0, 0, 0, SZ);
    gV.addColorStop(0, `rgb(${cr},${cg},${cb})`); gV.addColorStop(1, '#000');
    sc.fillStyle = gV; sc.fillRect(0, 0, STRIP_W, SZ);

    if (this._planePtr) {
      this._planePtr.style.left = (this._h / 360 * 100) + '%';
      this._planePtr.style.top  = ((1 - this._s / 255) * 100) + '%';
    }
    if (this._stripPtr) this._stripPtr.style.top = ((1 - this._v / 255) * 100) + '%';
  }

  _drawWheel() {
    const ctx = this._planeCtx; if (!ctx) return;
    const c = SZ / 2;
    ctx.clearRect(0, 0, SZ, SZ);

    ctx.drawImage(this._wheelRing, 0, 0);

    const sz = this._wSqSz, off = this._wSqOff;
    const [hr, hg, hb] = hsvToRgb(this._h, 255, 255);
    const gH = ctx.createLinearGradient(off, 0, off + sz, 0);
    gH.addColorStop(0, '#fff');
    gH.addColorStop(1, `rgb(${hr},${hg},${hb})`);
    ctx.fillStyle = gH;
    ctx.fillRect(off, off, sz, sz);
    const gV = ctx.createLinearGradient(0, off, 0, off + sz);
    gV.addColorStop(0, 'rgba(0,0,0,0)');
    gV.addColorStop(1, '#000');
    ctx.fillStyle = gV;
    ctx.fillRect(off, off, sz, sz);

    const ringR = (c + this._wInnerR) / 2;
    const rRad = this._h * Math.PI / 180;
    if (this._stripPtr) {
      this._stripPtr.style.left = ((c + Math.cos(rRad) * ringR) / SZ * 100) + '%';
      this._stripPtr.style.top  = ((c + Math.sin(rRad) * ringR) / SZ * 100) + '%';
    }
    if (this._planePtr) {
      this._planePtr.style.left = ((off + (this._s / 255) * sz) / SZ * 100) + '%';
      this._planePtr.style.top  = ((off + (1 - this._v / 255) * sz) / SZ * 100) + '%';
    }
  }

  _drawGrey() {
    const ctx = this._stripCtx; if (!ctx) return;
    const g = ctx.createLinearGradient(0, 0, SZ, 0);
    g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SZ, 20);
    if (this._stripPtr) this._stripPtr.style.left = (this._v / 255 * 100) + '%';
  }

  _drawHueStrip() {
    const ctx = this._stripCtx; if (!ctx) return;
    const g = ctx.createLinearGradient(0, 0, 0, SZ);
    ['#f00','#ff0','#0f0','#0ff','#00f','#f0f','#f00'].forEach((c, i) => g.addColorStop(i / 6, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, STRIP_W, SZ);
  }

  _ptrBind(wrap, tag, planeSetter, stripSetter) {
    let active = false;
    const isPlane = tag === 'plane';
    wrap.addEventListener('pointerdown', (e) => {
      active = true; wrap.setPointerCapture(e.pointerId);
      isPlane ? this._planeMove(e, planeSetter) : this._stripMove(e, stripSetter);
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!active) return;
      isPlane ? this._planeMove(e, planeSetter) : this._stripMove(e, stripSetter);
    });
    wrap.addEventListener('pointerup', () => { active = false; });
  }

  _planeMove(e, setter) {
    const r = this._plane.getBoundingClientRect();
    const x = Math.max(0, Math.min(SZ - 1, (e.clientX - r.left) / r.width * SZ));
    const y = Math.max(0, Math.min(SZ - 1, (e.clientY - r.top) / r.height * SZ));
    setter(x, y);
    this._afterDrag();
  }

  _stripMove(e, setter) {
    const r = this._strip.getBoundingClientRect();
    const y = Math.max(0, Math.min(SZ - 1, (e.clientY - r.top) / r.height * SZ));
    setter(y);
    this._afterDrag();
  }

  _afterDrag() {
    this._clearModelCache();
    this._drawCanvas();
    this._syncSliders();
    this._syncHex();
    this._syncSwatches();
    this._emit();
  }

  _switchSliders(mode) {
    this._sliderMode = mode;
    for (const t of this._container.querySelectorAll('.pk-tab[data-s]'))
      t.classList.toggle('active', t.dataset.s === mode);
    this._buildSliders();
    this._syncSliders();
  }

  _buildSliders() {
    this._sliderBox.innerHTML = '';
    this._sliders = {};

    const DEFS = {
      hsb:  [['H', 0, 360, ''], ['S', 0, 255, ''], ['B', 0, 255, '']],
      rgb:  [['R', 0, 255, ''], ['G', 0, 255, ''], ['B', 0, 255, '']],
      cmyk: [['C', 0, 100, '%'], ['M', 0, 100, '%'], ['Y', 0, 100, '%'], ['K', 0, 100, '%']],
      lab:  [['L', 0, 100, ''], ['a', -128, 127, ''], ['b', -128, 127, '']],
      hex:  [['R', 0, 255, ''], ['G', 0, 255, ''], ['B', 0, 255, '']],
    };
    const rows = DEFS[this._sliderMode] || DEFS.rgb;
    const isHex = this._sliderMode === 'hex';

    for (const [label, min, max, unit] of rows) {
      const row = el('div', { className: 'pk-srow' });

      const lbl = el('span', { className: 'pk-lbl', textContent: label });

      const tw = el('div', { className: 'pk-track-w' });
      const track = el('canvas', { className: 'pk-track', width: TRK_W, height: TRK_H });
      const tctx = track.getContext('2d');
      const thumb = el('div', { className: 'pk-thumb' });
      tw.append(track, thumb);

      const inp = el('input', {
        type: isHex ? 'text' : 'number',
        className: 'pk-field' + (isHex ? ' pk-hex-field' : ''),
        min: String(min), max: String(max), step: '1',
      });
      if (isHex) inp.maxLength = 2;
      inp.addEventListener('change', () => this._onSliderInput());
      inp.addEventListener('input', () => {
        if (!isHex && inp.value !== '' && !isNaN(inp.value)) this._onSliderInput();
      });

      const uSpan = unit ? el('span', { className: 'pk-unit', textContent: unit }) : null;
      row.append(lbl, tw, inp);
      if (uSpan) row.appendChild(uSpan);
      this._sliderBox.appendChild(row);

      this._sliders[label] = { track, tctx, thumb, input: inp, min, max, tw };

      let dragging = false;
      const apply = (e) => {
        const rect = tw.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const val = Math.round(min + frac * (max - min));
        inp.value = isHex ? val.toString(16).toUpperCase().padStart(2, '0') : val;
        this._onSliderInput();
      };
      tw.addEventListener('pointerdown', (e) => {
        dragging = true; tw.setPointerCapture(e.pointerId); apply(e);
      });
      tw.addEventListener('pointermove', (e) => { if (dragging) apply(e); });
      tw.addEventListener('pointerup', () => { dragging = false; });
    }
  }

  _syncSliders() {
    const [r, g, b] = hsvToRgb(this._h, this._s, this._v);
    const mode = this._sliderMode;
    const isHex = mode === 'hex';

    let vals;
    if (mode === 'hsb')      vals = { H: Math.round(this._h), S: Math.round(this._s), B: Math.round(this._v) };
    else if (mode === 'rgb' || isHex) vals = { R: r, G: g, B: b };
    else if (mode === 'cmyk') {
      if (this._modelCache.cmyk) vals = { ...this._modelCache.cmyk };
      else {
        const [c, m, y, k] = rgbToCmyk(r, g, b);
        vals = { C: c, M: m, Y: y, K: k };
      }
    }
    else if (mode === 'lab')  {
      if (this._modelCache.lab) vals = { ...this._modelCache.lab };
      else {
        const [L, a, bL] = rgbToLab(r, g, b);
        vals = { L, a, b: bL };
      }
    }

    for (const [key, sl] of Object.entries(this._sliders)) {
      const v = vals[key] ?? 0;
      sl.input.value = isHex
        ? Math.max(0, Math.min(255, v)).toString(16).toUpperCase().padStart(2, '0')
        : v;
      const frac = (v - sl.min) / (sl.max - sl.min);
      sl.thumb.style.left = (Math.max(0, Math.min(1, frac)) * 100) + '%';
      this._paintTrack(key, sl);
    }
  }

  _paintTrack(key, sl) {
    const ctx = sl.tctx, w = TRK_W, h = TRK_H;
    const [cr, cg, cb] = hsvToRgb(this._h, this._s, this._v);
    const mode = this._sliderMode;
    const N = 24;
    const grad = ctx.createLinearGradient(0, 0, w, 0);

    for (let i = 0; i <= N; i++) {
      const t = i / N;
      let pr, pg, pb;
      if (mode === 'hsb') {
        if (key === 'H')      [pr, pg, pb] = hsvToRgb(t * 360, this._s, this._v);
        else if (key === 'S') [pr, pg, pb] = hsvToRgb(this._h, t * 255, this._v);
        else                  [pr, pg, pb] = hsvToRgb(this._h, this._s, t * 255);
      } else if (mode === 'rgb' || mode === 'hex') {
        pr = key === 'R' ? Math.round(t * 255) : cr;
        pg = key === 'G' ? Math.round(t * 255) : cg;
        pb = key === 'B' ? Math.round(t * 255) : cb;
      } else if (mode === 'cmyk') {
        const [oc, om, oy, ok] = rgbToCmyk(cr, cg, cb);
        let nc = oc, nm = om, ny = oy, nk = ok;
        if (key === 'C') nc = Math.round(t * 100);
        else if (key === 'M') nm = Math.round(t * 100);
        else if (key === 'Y') ny = Math.round(t * 100);
        else nk = Math.round(t * 100);
        [pr, pg, pb] = cmykToRgb(nc, nm, ny, nk);
      } else if (mode === 'lab') {
        const [oL, oa, ob] = rgbToLab(cr, cg, cb);
        let nL = oL, na = oa, nb = ob;
        if (key === 'L') nL = Math.round(t * 100);
        else if (key === 'a') na = Math.round(-128 + t * 255);
        else nb = Math.round(-128 + t * 255);
        [pr, pg, pb] = labToRgb(nL, na, nb);
      }
      pr = Math.max(0, Math.min(255, pr));
      pg = Math.max(0, Math.min(255, pg));
      pb = Math.max(0, Math.min(255, pb));
      grad.addColorStop(t, `rgb(${pr},${pg},${pb})`);
    }
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 3);
    ctx.fill();
  }

  _onSliderInput() {
    const mode = this._sliderMode;
    const isHex = mode === 'hex';
    const v = (key) => {
      const sl = this._sliders[key]; if (!sl) return 0;
      return isHex ? (parseInt(sl.input.value, 16) || 0)
                    : (parseFloat(sl.input.value) || 0);
    };

    if (mode === 'hsb') {
      this._clearModelCache();
      this._h = this._clamp(v('H'), 0, 360);
      this._s = this._clamp(v('S'), 0, 255);
      this._v = this._clamp(v('B'), 0, 255);
    } else if (mode === 'rgb' || isHex) {
      this._clearModelCache();
      [this._h, this._s, this._v] = rgbToHsv(
        this._clamp(v('R'), 0, 255), this._clamp(v('G'), 0, 255), this._clamp(v('B'), 0, 255));
    } else if (mode === 'cmyk') {
      const c = this._clamp(v('C'), 0, 100);
      const m = this._clamp(v('M'), 0, 100);
      const y = this._clamp(v('Y'), 0, 100);
      const k = this._clamp(v('K'), 0, 100);
      this._modelCache.cmyk = { C: c, M: m, Y: y, K: k };
      this._modelCache.lab = null;
      const [r, g, b] = cmykToRgb(c, m, y, k);
      [this._h, this._s, this._v] = rgbToHsv(r, g, b);
    } else if (mode === 'lab') {
      const L = this._clamp(v('L'), 0, 100);
      const a = this._clamp(v('a'), -128, 127);
      const b = this._clamp(v('b'), -128, 127);
      this._modelCache.lab = { L, a, b };
      this._modelCache.cmyk = null;
      const [r, g, bl] = labToRgb(L, a, b);
      [this._h, this._s, this._v] = rgbToHsv(r, g, bl);
    }

    this._drawCanvas();
    this._syncSliders();
    this._syncHex();
    this._syncSwatches();
    this._emit();
  }

  _syncHex()      { this._hexIn.value = intToHex(this.getColor()).slice(1); }
  _syncSwatches() {
    this._newSw.style.backgroundColor = intToHex(this.getColor());
    this._oldSw.style.backgroundColor = intToHex(this._oldHex);
    this._syncTransforms();
  }

  _previewTransform(id) {
    const [r, g, b] = hsvToRgb(this._h, this._s, this._v);
    if (id === 'h-cur' || id === 's-cur' || id === 'b-cur') return (r << 16) | (g << 8) | b;
    if (id === 'old') return this._oldHex;
    if (id === 'inv') return ((255 - r) << 16) | ((255 - g) << 8) | (255 - b);

    let h = this._h, s = this._s, v = this._v;
    if (id === 'h-') h = (h - 15 + 360) % 360;
    else if (id === 'h+') h = (h + 15) % 360;
    else if (id === 's-') s = this._clamp(s - 20, 0, 255);
    else if (id === 's+') s = this._clamp(s + 20, 0, 255);
    else if (id === 'b-') v = this._clamp(v - 20, 0, 255);
    else if (id === 'b+') v = this._clamp(v + 20, 0, 255);
    else if (id === 'cmp') h = (h + 180) % 360;

    const [tr, tg, tb] = hsvToRgb(h, s, v);
    return (tr << 16) | (tg << 8) | tb;
  }

  _transformForeground(col) {
    const r = (col >> 16) & 0xFF;
    const g = (col >> 8) & 0xFF;
    const b = col & 0xFF;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.58 ? '#0d121a' : '#f5f9ff';
  }

  _syncTransforms() {
    for (const [id, btn] of Object.entries(this._transformBtns)) {
      const col = this._previewTransform(id);
      btn.style.backgroundColor = intToHex(col);
      btn.style.color = this._transformForeground(col);
    }
  }

  _onHexInput() {
    const v = this._hexIn.value.trim().replace(/^#/, '');
    if (/^[0-9A-Fa-f]{6}$/.test(v)) {
      this._clearModelCache();
      const n = parseInt(v, 16);
      [this._h, this._s, this._v] = rgbToHsv((n >> 16) & 0xFF, (n >> 8) & 0xFF, n & 0xFF);
      this._drawCanvas();
      this._syncSliders();
      this._syncSwatches();
      this._emit();
    }
  }

  async _copyHex() {
    const hex = '#' + this._hexIn.value.trim().replace(/^#/, '').toUpperCase();
    try {
      await copyTextToClipboard(hex);
      showToast(`Copied ${hex}`, 'info');
    } catch (e) {
      showToast('Failed to copy hex', 'error');
    }
  }

  async _pasteHex() {
    try {
      const text = (await navigator.clipboard.readText()).trim().replace(/^#/, '');
      if (!/^[0-9A-Fa-f]{6}$/.test(text)) {
        showToast('Clipboard has no valid hex colour', 'error');
        return;
      }
      this._hexIn.value = text.toUpperCase();
      this._onHexInput();
    } catch (e) {
      showToast('Failed to read clipboard', 'error');
    }
  }

  _fullSync() {
    this._clearModelCache();
    this._drawCanvas();
    this._syncSliders();
    this._syncHex();
    this._syncSwatches();
    this._syncTransforms();
  }

  _applyHSVAdjust(dH, dS, dV) {
    this._h = (this._h + dH + 360) % 360;
    this._s = this._clamp(this._s + dS, 0, 255);
    this._v = this._clamp(this._v + dV, 0, 255);
    this._afterDrag();
  }

  onTransformIntercept(fn) { this._transformInterceptCb = fn; }

  onMultiSelectToggle(fn) { this._multiSelectToggleCb = fn; }

  setMultiSelectButtonState(active, count = 0) {
    if (!this._multiSelectBtn) return;
    this._multiSelectBtn.classList.toggle('pk-multiselect-btn-active', active);
    this._multiSelectBtn.textContent = active
      ? (count > 0 ? `Selected (${count}) — Done` : 'Selecting… click swatches')
      : 'Select multiple';
  }

  _transformAction(type, delta) {
    if (this._transformInterceptCb && this._transformInterceptCb(type, delta)) return;
    if (type === 'hue') this._applyHSVAdjust(delta, 0, 0);
    else if (type === 'sat') this._applyHSVAdjust(0, delta, 0);
    else if (type === 'bri') this._applyHSVAdjust(0, 0, delta);
    else if (type === 'invert') this._applyInvert();
    else if (type === 'complement') this._applyHSVAdjust(180, 0, 0);
  }

  _applyInvert() {
    const [r, g, b] = hsvToRgb(this._h, this._s, this._v);
    [this._h, this._s, this._v] = rgbToHsv(255 - r, 255 - g, 255 - b);
    this._afterDrag();
  }

  _restoreOld() {
    const n = this._oldHex;
    [this._h, this._s, this._v] = rgbToHsv((n >> 16) & 0xFF, (n >> 8) & 0xFF, n & 0xFF);
    this._afterDrag();
  }

  _emit() { if (this._changeCb) this._changeCb(this.getColor()); }
  _clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, Math.round(v))); }
  _clearModelCache() { this._modelCache.cmyk = null; this._modelCache.lab = null; }
}

const HISTORY_MAX_PAST = 100;
const HISTORY_MAX_STATES = HISTORY_MAX_PAST + 1;
const HISTORY_DEBOUNCE_MS = 140;
const SWAP_SHADE_ORDER = ['VL', 'Lt', '', 'Dk', 'VD', 'Acc'];

let theme   = localStorage.getItem('theme') || 'dark';
const CUSTOM_BG_LS_KEY   = 'customBgImage';
const CUSTOM_TEXT_LS_KEY = 'customTextColor';
const CUSTOM_TEXT2_LS_KEY = 'customTextColor2';
const CUSTOM_FONT_LS_KEY = 'customFont';
const CUSTOM_FXLESS_LS_KEY = 'customFxLess';
let format  = 'xml';
let scheme  = new ColorSchemeType();
let gameSchemes = [];
let stringTable = {};

let grid, picker, editor, gameDD, orgDD, spriteTypeColorBtn, spriteTypeSharedDD;
let historyStripEl, undoBtn, redoBtn, historyDeleteBtn;
let historyStates = [];
let historyIndex = -1;
let historyDebounceTimer = 0;
let swapSelectionFirstCol = null;
let cellSwapSelectionFirstProp = null;
let clipboardColour = null;
let gradientSelectionFirstProp = null;
let spriteColors = [];
let spriteBaseImageData = null;
let spriteLabelArray = null;
let spriteBlackMask = null;
let spriteBlackDilateCache = null;
let spriteFillLabelArray = null;
let spriteSkinMask = null;
let spriteMarkSkinMode = false;

let spriteFrames = [];
let spriteFrameIndex = 0;
let spriteAnimTimer = null;
let spriteAnimFPS = 8;
let spriteAnimPlaying = false;

let spriteZoom = 1;
let spritePanX = 0;
let spritePanY = 0;
const SPRITE_ZOOM_MIN = 1;
const SPRITE_ZOOM_MAX = 8;

let spriteIsSVG = false;
let spriteSVGShapes = [];
let spriteSVGLabelOf = null;
let spriteSVGExactMatchSet = new Set();
let spriteSVGGradientOf = null;
let spriteSVGSkinSet = null;
let spriteSVGExactCount = 0;

const DEFAULT_DROPDOWN_ICON = '<span class="history-mini">'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#1E2A3D"></span><span class="history-mini-cell" style="background-color:#1E2A3D"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#1E2A3D"></span><span class="history-mini-cell" style="background-color:#1E2A3D"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#4D95A8"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '<span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span><span class="history-mini-cell" style="background-color:#7AC7D9"></span>'
  + '</span>';

const ORG_COLOR_SCHEMES = [
  { label: "SiB", hex: ["434A66", "1E222B", "010206", "FFFFFF", "FEFEFF", "F5F6FB", "C1C1E5", "8A8CC5", "8A7DD4", "9EE1FD", "53BFE3", "2E468E", "111E55", "0F183C", "0F0C27", "92C9FF", "50E4FF", "14C7F9", "1E547F", "223659", "111243", "F5F6FB", "E1E8FF", "C3C3DB", "6E6EA4", "C1C1E5", "8985A6", "2F3541", "141416", "15BBF7"] },
  { label: "Obsidian", hex: ["424242", "181818", "000000", "8C8C8C", "414141", "1D1D1D", "0A0A0A", "000000", "2B2B2B", "515151", "262626", "101010", "050505", "000000", "191919", "2C2C2C", "212121", "151515", "040404", "000000", "151515", "6B6B6B", "494949", "313131", "141414", "878787", "3F3F3F", "1D1D1D", "000000", "474747"] },
  { label: "Rose", hex: ["822B45", "5C0118", "41000D", "CC9AAC", "802A44", "2B000B", "1E0006", "160003", "5C0118", "160003", "120104", "0D0103", "070001", "010102", "282E35", "FFD2D2", "D0012B", "5C0118", "2B000B", "1E030A", "690050", "FFFFFF", "F5F8FA", "EAF1F5", "D8E3EE", "FDFDFD", "AAA1A3", "5E4E51", "1E030A", "CACACA"] },
  { label: "Acid Monochrome", hex: ["EDEDED", "CACACA", "878787", "3C3C3C", "272727", "181818", "0B0B0B", "060606", "232323", "494949", "333333", "232323", "131313", "0B0B0B", "2B2B2B", "FBFBFB", "F5F5F5", "CFCFCF", "646464", "212121", "7C7C7C", "EFEFEF", "D4D4D4", "A0A0A0", "6D6D6D", "CCCCCC", "808080", "181818", "111111", "808080"] },
  { label: "Acid Pink", hex: ["3F3F46", "18181B", "050505", "5A5A60", "404044", "27272A", "141416", "09090B", "1F1F22", "FFE6F2", "FFB3D9", "FF66B2", "CC0077", "660033", "FF1493", "FFFFFF", "FF99CC", "FF3399", "B30059", "4D0026", "FF66B2", "71717A", "52525B", "3F3F46", "27272A", "606065", "3A3A40", "1F1F22", "0F0F12", "FF69B4"] },
  { label: "Acid Org", hex: ["4A4A4F", "2D312B", "050505", "5A5A60", "404044", "27272A", "141416", "09090B", "1F1F22", "EAFFE5", "DDFFB3", "ABFF66", "36CC00", "0C6600", "72FF14", "FFFFFF", "B4FF99", "8FFF33", "30B300", "054D00", "9CFF66", "82828C", "62626F", "6A6A6C", "343437", "606065", "3A3A40", "1F1F22", "0F0F12", "93FF6B"] },
  { label: "Royald Gold", hex: ["535560", "2C2B31", "07070A", "FEFEFF", "FEFEFF", "F0F4FF", "C9D5F8", "808AAF", "C1C1BF", "636569", "373A3F", "222527", "161A1C", "010102", "282E35", "FEFEEA", "F5E689", "D9AB25", "65300B", "471A00", "F7C82D", "797F8C", "585E69", "41454D", "202A33", "FEFEEA", "F5E689", "D9AB25", "65300B", "F7C82D"] }
];

document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(theme);
  applyCustomBackground(localStorage.getItem(CUSTOM_BG_LS_KEY) || null);
  applyCustomTextColor(localStorage.getItem(CUSTOM_TEXT_LS_KEY) || null);
  setupTextColor2Control();
  applyCustomTextColor2(localStorage.getItem(CUSTOM_TEXT2_LS_KEY) || null);
  applyCustomFont(localStorage.getItem(CUSTOM_FONT_LS_KEY) || null);
  // Por defecto efectos reducidos: solo se desactiva si el usuario lo apago a proposito ('0').
  applyFxLess(localStorage.getItem(CUSTOM_FXLESS_LS_KEY) !== '0');

  picker = new ColorPicker(document.getElementById('picker-panel'));
  grid   = new ColorGrid(document.getElementById('grid-panel'));
  editor = new Editor(document.getElementById('editor-textarea'), theme);

  gameDD  = new Dropdown(document.getElementById('game-dd'), {
    placeholder: 'Game Colour Schemes',
    searchable: true,
    defaultIconHtml: DEFAULT_DROPDOWN_ICON,
  });
  orgDD = new Dropdown(document.getElementById('org-dd'), {
    placeholder: 'Org Colors',
    searchable: false,
    defaultIconHtml: DEFAULT_DROPDOWN_ICON,
  });
  orgDD.setItems([{
    label: 'Org Colors',
    items: ORG_COLOR_SCHEMES.map((s, i) => ({
      value: 'org:' + i,
      label: s.label,
      iconHtml: _miniGridHtmlFromHex(s.hex.join('')),
    })),
  }]);
  spriteTypeColorBtn = document.getElementById('sprite-type-color-btn');
  spriteTypeColorBtn.addEventListener('click', () => setSpriteType('color'));
  spriteTypeSharedDD = new Dropdown(document.getElementById('sprite-type-shared-dd'), {
    placeholder: 'Other Sprite Type',
    searchable: false,
  });
  spriteTypeSharedDD.onChange((value) => { if (value) setSpriteType(value); });
  refreshSpriteTypeDropdown();
  loadCustomSpriteTypes();

  grid.onSelect((prop) => {
    if (gradientSelectionFirstProp) {
      _handleGradientSelection(prop);
      return;
    }
    if (cellSwapSelectionFirstProp) {
      _handleCellSwapSelection(prop);
      return;
    }
    _handleSwapSelection(getColumnFromProp(prop));
    picker.setColor(scheme[prop], { updateOld: true });
  });

  grid.onFillRow((colId, prop, metallic) => {
    if (grid.getLockedColumns().has(colId)) {
      showToast('Unlock this row before double-click filling it', 'error');
      return;
    }
    if (metallic) metallicFillRow(colId, scheme[prop]);
    else smartFillRow(colId, scheme[prop]);
  });

  grid.onRowHueShift((colId, deltaH) => shiftColumnHue(colId, deltaH));

  picker.onChange((hexInt) => {
    const prop = grid.getActiveProp();
    if (!prop) return;
    scheme[prop] = hexInt;
    clearSchemeSelections();
    refreshAll({ recordHistory: true, debounceHistory: true });
  });

  grid.onMultiSelectChange((count) => {
    picker.setMultiSelectButtonState(grid.isMultiSelectMode(), count);
  });

  picker.onMultiSelectToggle(() => {
    const turningOn = !grid.isMultiSelectMode();
    grid.setMultiSelectMode(turningOn);
    picker.setMultiSelectButtonState(turningOn, 0);
    showToast(
      turningOn
        ? 'Multi-select: check the swatches you want to adjust together'
        : 'Multi-select off',
      'info'
    );
  });

  picker.onTransformIntercept((type, delta) => {
    const selected = grid.getMultiSelected();
    if (selected.size === 0) return false;
    for (const prop of selected) {
      const hexInt = scheme[prop];
      const r = (hexInt >> 16) & 0xFF, g = (hexInt >> 8) & 0xFF, b = hexInt & 0xFF;
      let [h, s, v] = rgbToHsv(r, g, b);
      if (type === 'hue' || type === 'complement') {
        h = (h + (type === 'complement' ? 180 : delta) + 360) % 360;
      } else if (type === 'sat') {
        s = Math.max(0, Math.min(255, Math.round(s + delta)));
      } else if (type === 'bri') {
        v = Math.max(0, Math.min(255, Math.round(v + delta)));
      } else if (type === 'invert') {
        [h, s, v] = rgbToHsv(255 - r, 255 - g, 255 - b);
      }
      const [nr, ng, nb] = hsvToRgb(h, s, v);
      scheme[prop] = (nr << 16) | (ng << 8) | nb;
    }
    refreshAll({ recordHistory: true, debounceHistory: true });
    showToast(`Applied to ${selected.size} colour${selected.size === 1 ? '' : 's'}`, 'info');
    return true;
  });

  const spriteCanvasEl = document.getElementById('sprite-canvas');
  if (spriteCanvasEl) {
    spriteCanvasEl.addEventListener('click', (e) => {
      if (_spriteConsumeDragClick()) return;
      const rect = spriteCanvasEl.getBoundingClientRect();
      const scaleX = spriteCanvasEl.width  / rect.width;
      const scaleY = spriteCanvasEl.height / rect.height;
      const x = Math.floor((e.clientX - rect.left) * scaleX);
      const y = Math.floor((e.clientY - rect.top)  * scaleY);

      if (spriteMarkSkinMode) {
        const ok = _markSkinRegionAt(x, y, spriteCanvasEl);
        if (ok) {
          renderSpriteFromLabels();
          showToast('Marked as skin — this area will keep its original colours', 'info');
        } else {
          showToast('Nothing to mark at that point', 'error');
        }
        return;
      }

      if (spriteLabelArray && x >= 0 && y >= 0 && x < spriteCanvasEl.width && y < spriteCanvasEl.height) {
        const lbl = spriteLabelArray[y * spriteCanvasEl.width + x];
        if (lbl >= 0) {
          grid.select(ALL_COLOR_PROPS[lbl]);
          return;
        }
      }

      if (!spriteLabelArray) {
        showToast('Upload a sprite first', 'error');
        return;
      }
      showToast('That area is not assigned to any palette colour', 'error');
    });
  }

  const spriteSvgEl = document.getElementById('sprite-svg');
  if (spriteSvgEl) {
    spriteSvgEl.addEventListener('click', (e) => {
      if (_spriteConsumeDragClick()) return;
      if (!spriteSVGLabelOf) {
        showToast('Upload a sprite first', 'error');
        return;
      }
      if (spriteMarkSkinMode) {
        if (!spriteSVGShapes.some((s) => s.el === e.target)) {
          showToast('That shape has no colour to mark', 'error');
          return;
        }
        spriteSVGSkinSet.add(e.target);
        renderSpriteSVGFromLabels();
        showToast('Marked as skin — this shape will keep its original colour', 'info');
        return;
      }
      const lbl = spriteSVGLabelOf.get(e.target);
      if (lbl != null && lbl >= 0) {
        const gradLbl = _resolveGradientClickLabel(e.target, e.clientX, e.clientY);
        grid.select(ALL_COLOR_PROPS[gradLbl != null ? gradLbl : lbl]);
        return;
      }
      showToast('That area is not assigned to any palette colour', 'error');
    });
  }

  _initSpriteZoom();

  let rowPickTarget = null;

  grid.onRowPickRequest((colId) => {
    rowPickTarget = colId;
    gameDD.open();
  });

  gameDD.onChange((_, item) => {
    const gs = gameSchemes.find(g => g.DisplayNameKey === item.value);
    if (!gs) return;

    if (rowPickTarget) {
      const colId = rowPickTarget;
      rowPickTarget = null;
      for (const suffix of gridCellsFor(colId)) {
        const p = propName(colId, suffix);
        scheme[p] = gs[p];
      }
      gameDD.reset();
      clearSchemeSelections();
      refreshAll({ recordHistory: true });
      showToast(`"${COL_LABELS[colId]}" copied from "${item.label}"`, 'info');
      return;
    }

    if (orgDD) orgDD.reset();
    const locked = grid.getLockedColumns();
    for (const p of COLOR_PROPS) {
      if (!locked.has(getColumnFromProp(p))) scheme[p] = gs[p];
    }
    refreshAll({ recordHistory: true });
    showToast(`Loaded "${item.label}"`, 'info');
  });

  orgDD.onChange((value, item) => {
    const idx = parseInt(String(value).replace('org:', ''), 10);
    const org = ORG_COLOR_SCHEMES[idx];
    if (!org) return;
    const locked = grid.getLockedColumns();
    COLOR_PROPS.forEach((p, i) => {
      if (!locked.has(getColumnFromProp(p))) scheme[p] = parseInt(org.hex[i], 16);
    });
    gameDD.reset();
    refreshAll({ recordHistory: true });
    showToast(`Loaded "${item.label}"`, 'info');
  });

  const btnIcons = {
    'btn-undo': 'undo', 'btn-redo': 'redo',
    'btn-randomise': 'dice', 'btn-shade': 'shade', 'btn-gradient': 'gradient',
    'btn-genimg': 'image', 'btn-share': 'share', 'btn-copy': 'copy', 'btn-download': 'download', 'btn-download-xml': 'download', 'btn-download-wcolor': 'download',
    'btn-invert': 'invert',
    'btn-sprite-upload': 'upload', 'btn-sprite-recolor-upload': 'upload', 'btn-sprite-copy-png': 'copy', 'btn-sprite-clear': 'trash',
    'btn-template-map': 'load', 'btn-template-clear': 'trash',
    'btn-history-delete': 'trash',
  };
  for (const [id, name] of Object.entries(btnIcons)) {
    const span = document.getElementById(id)?.querySelector('.btn-icon');
    if (span) span.innerHTML = ICONS[name] || '';
  }
  const desatIconSpan = document.querySelector('.toolbar-desat-icon');
  if (desatIconSpan) desatIconSpan.innerHTML = ICONS['desat'] || '';
  const swapIconSpan = document.querySelector('.toolbar-swap-icon');
  if (swapIconSpan) swapIconSpan.innerHTML = ICONS['randomise'] || '';

  bind('btn-randomise', randomise);
  bind('btn-swap',      beginComponentSwap);
  bind('btn-swap-cell', beginCellSwap);
  bind('btn-shade',     autoShade);
  bind('btn-hue-minus', () => {
    const colId = _requireSelectedColId();
    if (colId) shiftColumnHue(colId, -15);
  });
  bind('btn-hue-plus', () => {
    const colId = _requireSelectedColId();
    if (colId) shiftColumnHue(colId, 15);
  });
  bind('btn-tint-row', () => {
    const colId = _requireSelectedColId();
    if (!colId) return;
    const hexStr = document.getElementById('tint-row-color')?.value || '#808080';
    const r = parseInt(hexStr.slice(1, 3), 16), g = parseInt(hexStr.slice(3, 5), 16), b = parseInt(hexStr.slice(5, 7), 16);
    const [hue] = rgbToHsv(r, g, b);
    tintColumnHue(colId, hue);
  });
  bind('btn-bright-minus', () => {
    const colId = _requireSelectedColId();
    if (colId) darkenColumn(colId, -18);
  });
  bind('btn-bright-plus', () => {
    const colId = _requireSelectedColId();
    if (colId) darkenColumn(colId, 18);
  });
  bind('btn-gradient',  beginGradientSelection);
  bind('btn-invert',    effectInvert);
  bind('btn-desat-all', effectDesaturate);
  bind('btn-desat-col', () => {
    const colId = _requireSelectedColId();
    if (colId) effectDesaturateColumn(colId);
  });
  bind('btn-genimg',    openImageModal);
  bind('btn-share',     share);
  bind('btn-copy',      copyEditor);
  bind('btn-download',  downloadFile);
  bind('btn-download-xml', downloadXMLFile);
  bind('btn-download-wcolor', downloadWcolorFile);
  bind('btn-install',   installToBrawlhalla);
  bind('btn-uninstall', uninstallFromBrawlhalla);
  bind('btn-reset-all', resetAllBrawlhallaColours);
  bind('btn-update-color-values', updateColorValues);

  window.addEventListener('pywebviewready', populateInstallTargetSelect);
  window.addEventListener('pywebviewready', populateUninstallTargetSelect);
  window.addEventListener('pywebviewready', loadCustomSpriteTypes);
  window.addEventListener('azu-content-updated', (ev) => {
    const n = (ev.detail && ev.detail.updated) || 0;
    if (n) showToast(`PreRenders updated (${n} new or changed file${n === 1 ? '' : 's'})`, 'info');
    loadCustomSpriteTypes();
    if (document.getElementById('prerenders-modal')?.classList.contains('open')) openPreRendersGallery();
  });
  populateInstallTargetSelect();
  populateUninstallTargetSelect();

  bind('btn-undo',      undoHistory);
  bind('btn-redo',      redoHistory);

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    const isUndo = key === 'z' && !e.shiftKey;
    const isRedo = key === 'y' || (key === 'z' && e.shiftKey);
    if (!isUndo && !isRedo) return;

    const target = e.target;
    const tag = target && target.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (target && target.isContentEditable);
    if (isTyping) return;

    e.preventDefault();
    if (isUndo) undoHistory();
    else redoHistory();
  });

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    const isCopy = key === 'c';
    const isPaste = key === 'v';
    if (!isCopy && !isPaste) return;

    const target = e.target;
    const tag = target && target.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (target && target.isContentEditable);
    if (isTyping) return;

    const prop = grid.getActiveProp();
    if (!prop) return;

    if (isCopy) {
      clipboardColour = scheme[prop];
      e.preventDefault();
      showToast(`Copied ${friendlyName(prop)}`, 'info');
      return;
    }

    if (clipboardColour == null) return;
    const colId = getColumnFromProp(prop);
    if (grid.getLockedColumns().has(colId)) {
      showToast('Unlock this row before pasting', 'error');
      return;
    }
    e.preventDefault();
    clearSchemeSelections();
    scheme[prop] = clipboardColour;
    refreshAll({ recordHistory: true });
    picker.setColor(scheme[prop], { updateOld: true });
    showToast(`Pasted onto ${friendlyName(prop)}`, 'info');
  });
  const brawlhallaPathBtn = document.getElementById('btn-brawlhalla-path');
  if (brawlhallaPathBtn) {
    brawlhallaPathBtn.innerHTML = '';
    brawlhallaPathBtn.appendChild(icon('folder'));
  }
  bind('btn-brawlhalla-path', openBrawlhallaPathModal);
  document.getElementById('brawlhalla-path-modal-backdrop').addEventListener('click', closeBrawlhallaPathModal);
  document.getElementById('brawlhalla-path-browse').addEventListener('click', browseBrawlhallaPath);
  document.getElementById('brawlhalla-path-save').addEventListener('click', saveBrawlhallaPath);
  document.getElementById('brawlhalla-path-clear').addEventListener('click', clearBrawlhallaPath);
  checkBrawlhallaPathOnStartup();

  const devModeBtn = document.getElementById('dev-mode-unlock-btn');
  const devModeInput = document.getElementById('dev-mode-code-input');
  if (devModeBtn) devModeBtn.addEventListener('click', unlockDevMode);
  if (devModeInput) {
    devModeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') unlockDevMode();
    });
  }

  const customizeBtn = document.getElementById('btn-customize');
  if (customizeBtn) {
    customizeBtn.innerHTML = '';
    customizeBtn.appendChild(icon('gear'));
  }
  bind('btn-customize', openCustomizeModal);
  document.getElementById('customize-modal-backdrop').addEventListener('click', closeCustomizeModal);
  document.getElementById('customize-close').addEventListener('click', closeCustomizeModal);

  document.getElementById('customize-dark-toggle').addEventListener('change', (e) => {
    applyTheme(e.target.checked ? 'dark' : 'light');
  });

  document.getElementById('customize-fxless-toggle').addEventListener('change', (e) => {
    applyFxLess(e.target.checked);
    try { localStorage.setItem(CUSTOM_FXLESS_LS_KEY, e.target.checked ? '1' : '0'); } catch (_) {}
  });

  document.getElementById('customize-bg-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      applyCustomBackground(dataUrl);
      saveCustomBackground(dataUrl);
      showToast('Background image applied', 'success');
    };
    reader.onerror = () => showToast("Couldn't read that image", 'error');
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  document.getElementById('customize-bg-clear').addEventListener('click', () => {
    applyCustomBackground(null);
    saveCustomBackground(null);
  });

  document.getElementById('customize-text-color').addEventListener('input', (e) => {
    applyCustomTextColor(e.target.value);
    saveCustomTextColor(e.target.value);
  });

  document.getElementById('customize-text-color-reset').addEventListener('click', () => {
    applyCustomTextColor(null);
    saveCustomTextColor(null);
    applyCustomTextColor2(null);
    saveCustomTextColor2(null);
    const colorInput = document.getElementById('customize-text-color');
    if (colorInput) colorInput.value = (theme === 'dark') ? '#e9f2f0' : '#08080f';
  });

  document.getElementById('customize-font-select').addEventListener('change', (e) => {
    applyCustomFont(e.target.value || null);
    saveCustomFont(e.target.value || null);
  });

  document.getElementById('customize-font-reset').addEventListener('click', () => {
    applyCustomFont(null);
    saveCustomFont(null);
  });

  document.getElementById('btn-cvd-apply').addEventListener('click', () => {
    const mode = document.getElementById('cvd-select')?.value;
    if (mode) effectColorblind(mode);
  });

  const spriteTypesSaveBtn = document.getElementById('btn-sprite-types-save');
  if (spriteTypesSaveBtn) { spriteTypesSaveBtn.innerHTML = ''; spriteTypesSaveBtn.appendChild(icon('save')); }
  const spriteTypesFolderBtn = document.getElementById('btn-sprite-types-folder');
  if (spriteTypesFolderBtn) { spriteTypesFolderBtn.innerHTML = ''; spriteTypesFolderBtn.appendChild(icon('folder')); }
  const spriteTypesReloadBtn = document.getElementById('btn-sprite-types-reload');
  if (spriteTypesReloadBtn) { spriteTypesReloadBtn.innerHTML = ''; spriteTypesReloadBtn.appendChild(icon('refresh')); }
  bind('btn-sprite-types-save', saveCurrentAsSpriteType);
  bind('btn-sprite-types-folder', async () => {
    if (!isDesktopApp()) { showToast('Custom sprite types only work in the desktop app', 'error'); return; }
    await window.pywebview.api.open_sprite_types_folder();
  });
  bind('btn-sprite-types-reload', async () => {
    if (!isDesktopApp()) return;
    await loadCustomSpriteTypes();
    showToast('Custom sprite types reloaded', 'info');
  });

  const shadeIntensityInput = document.getElementById('shade-intensity');
  const shadeIntensityLabel = document.getElementById('shade-intensity-value');
  const _shadeIntensityLabelText = (v) => {
    if (v <= 0.05) return 'Flat (0%)';
    if (v < 1) return `Lite (${Math.round(v * 100)}%)`;
    if (v === 1) return 'Normal (100%)';
    return `Strong (${Math.round(v * 100)}%)`;
  };
  if (shadeIntensityInput) {
    shadeIntensityInput.addEventListener('input', () => {
      shadeIntensity = parseFloat(shadeIntensityInput.value);
      if (shadeIntensityLabel) shadeIntensityLabel.textContent = _shadeIntensityLabelText(shadeIntensity);
    });
  }

  initHistoryUI();
  initSpriteUI();
  initTemplateUI();

  document.getElementById('image-close').addEventListener('click', closeImageModal);
  document.getElementById('image-copy').addEventListener('click', copyImagePNG);
  document.getElementById('image-modal-backdrop').addEventListener('click', closeImageModal);

  bind('btn-paste-code', openPasteCodeModal);
  document.getElementById('paste-code-cancel').addEventListener('click', closePasteCodeModal);
  document.getElementById('paste-code-modal-backdrop').addEventListener('click', closePasteCodeModal);
  document.getElementById('paste-code-apply').addEventListener('click', applyPastedCode);

  await loadGameSchemes();
  const loadedFromURL = loadFromURL();
  if (!loadedFromURL) loadDefaultScheme();
  updateShareMetaPreview();

  const firstProp = propName(GRID_COLUMNS[0].id, '');
  grid.select(firstProp);
  refreshAll({ recordHistory: true });
  editor.refresh();

  initTabsUI();
});

function bind(id, fn) {
  const node = document.getElementById(id);
  if (node) node.addEventListener('click', fn);
}

function clearSchemeSelections() {
  gameDD.reset();
  if (orgDD) orgDD.reset();
}

function _columnLabel(colId) {
  return GRID_COLUMNS.find(c => c.id === colId)?.label || colId;
}

function _selectedColId() {
  const prop = grid.getActiveProp();
  return prop ? getColumnFromProp(prop) : null;
}

function _requireSelectedColId() {
  const colId = _selectedColId();
  if (!colId) showToast('First select a cell in the row you want to modify', 'error');
  return colId;
}

function _setSwapButtonState(active) {
  const btn = document.getElementById('btn-swap');
  if (!btn) return;
  btn.classList.toggle('btn-primary', active);
}

function beginComponentSwap() {
  if (swapSelectionFirstCol) {
    swapSelectionFirstCol = null;
    _setSwapButtonState(false);
    showToast('Component swap cancelled', 'info');
    return;
  }
  if (cellSwapSelectionFirstProp) {
    cellSwapSelectionFirstProp = null;
    _setCellSwapButtonState(false);
  }
  swapSelectionFirstCol = '__pending__';
  _setSwapButtonState(true);
  showToast('Swap mode: click a colour in the first component', 'info');
}

function _captureComponent(colId) {
  const out = {};
  for (const shade of SWAP_SHADE_ORDER) {
    if (!gridCellsFor(colId).has(shade)) continue;
    out[shade] = scheme[propName(colId, shade)];
  }
  return out;
}

function _mapComponentSnapshotToColumn(snapshot, sourceCol, targetCol) {
  const srcShades = SWAP_SHADE_ORDER.filter(s => gridCellsFor(sourceCol).has(s));
  const dstShades = SWAP_SHADE_ORDER.filter(s => gridCellsFor(targetCol).has(s));
  const mapped = {};
  if (srcShades.length === 0 || dstShades.length === 0) return mapped;

  const has = (shade) => Object.prototype.hasOwnProperty.call(snapshot, shade);
  const set = (shade, val) => { mapped[propName(targetCol, shade)] = val; };

  for (const shade of dstShades) {
    if (has(shade)) set(shade, snapshot[shade]);
  }

  if (srcShades.length >= dstShades.length) return mapped;

  if (dstShades.includes('VL') && !has('VL') && has('Lt')) {
    set('VL', shadeColour(snapshot.Lt, 1));
  }
  if (dstShades.includes('VD') && !has('VD') && has('Dk')) {
    set('VD', shadeColour(snapshot.Dk, -1));
  }

  if (dstShades.includes('Acc')) {
    const base = has('') ? snapshot[''] : null;
    if (base != null) set('Acc', shadeColour(base, SHADE_MAP.Acc));
  }

  return mapped;
}

function _swapComponents(colA, colB) {
  if (colA === colB) return;
  clearSchemeSelections();
  const locked = grid.getLockedColumns();
  if (locked.has(colA) || locked.has(colB)) {
    showToast('Unlock both components before swapping', 'error');
    return;
  }

  const aSnap = _captureComponent(colA);
  const bSnap = _captureComponent(colB);
  const bToA = _mapComponentSnapshotToColumn(bSnap, colB, colA);
  const aToB = _mapComponentSnapshotToColumn(aSnap, colA, colB);

  for (const [p, v] of Object.entries(bToA)) scheme[p] = v;
  for (const [p, v] of Object.entries(aToB)) scheme[p] = v;

  refreshAll({ recordHistory: true });
  showToast(`Swapped ${_columnLabel(colA)} ↔ ${_columnLabel(colB)}`, 'info');
}

function _handleSwapSelection(colId) {
  if (!swapSelectionFirstCol) return;

  if (swapSelectionFirstCol === '__pending__') {
    swapSelectionFirstCol = colId;
    showToast(`First selected: ${_columnLabel(colId)}. Now click the second component.`, 'info');
    return;
  }

  if (swapSelectionFirstCol === colId) {
    showToast('Pick a different second component', 'error');
    return;
  }

  const first = swapSelectionFirstCol;
  swapSelectionFirstCol = null;
  _setSwapButtonState(false);
  _swapComponents(first, colId);
}

function _setCellSwapButtonState(active) {
  const btn = document.getElementById('btn-swap-cell');
  if (!btn) return;
  btn.classList.toggle('btn-primary', active);
}

function beginCellSwap() {
  if (cellSwapSelectionFirstProp) {
    cellSwapSelectionFirstProp = null;
    _setCellSwapButtonState(false);
    showToast('Cell swap cancelled', 'info');
    return;
  }
  if (swapSelectionFirstCol) {
    swapSelectionFirstCol = null;
    _setSwapButtonState(false);
  }
  cellSwapSelectionFirstProp = '__pending__';
  _setCellSwapButtonState(true);
  showToast('Swap Cell mode: click the first colour', 'info');
}

function _handleCellSwapSelection(prop) {
  if (!cellSwapSelectionFirstProp) return;

  if (cellSwapSelectionFirstProp === '__pending__') {
    cellSwapSelectionFirstProp = prop;
    showToast(`First cell marked: ${friendlyName(prop)}. Now click the second cell.`, 'info');
    return;
  }

  const firstProp = cellSwapSelectionFirstProp;
  cellSwapSelectionFirstProp = null;
  _setCellSwapButtonState(false);

  if (prop === firstProp) {
    showToast('Pick a different second cell', 'error');
    return;
  }

  const locked = grid.getLockedColumns();
  if (locked.has(getColumnFromProp(firstProp)) || locked.has(getColumnFromProp(prop))) {
    showToast('Unlock both rows before swapping', 'error');
    return;
  }

  clearSchemeSelections();
  const tmp = scheme[firstProp];
  scheme[firstProp] = scheme[prop];
  scheme[prop] = tmp;
  refreshAll({ recordHistory: true });
  showToast(`Swapped ${friendlyName(firstProp)} ↔ ${friendlyName(prop)}`, 'info');
}

function _setGradientButtonState(active) {
  const btn = document.getElementById('btn-gradient');
  if (!btn) return;
  btn.classList.toggle('btn-primary', active);
}

function beginGradientSelection() {
  if (gradientSelectionFirstProp) {
    gradientSelectionFirstProp = null;
    _setGradientButtonState(false);
    showToast('Gradiente cancelado', 'info');
    return;
  }
  gradientSelectionFirstProp = '__pending__';
  _setGradientButtonState(true);
  showToast('Gradient mode: click the starting cell', 'info');
}

function _handleGradientSelection(prop) {
  if (!gradientSelectionFirstProp) return;

  if (gradientSelectionFirstProp === '__pending__') {
    gradientSelectionFirstProp = prop;
    showToast('Starting cell marked. Now click the ending cell.', 'info');
    return;
  }

  const firstProp = gradientSelectionFirstProp;
  gradientSelectionFirstProp = null;
  _setGradientButtonState(false);

  if (prop === firstProp) {
    showToast('Choose a different cell as the end point', 'error');
    return;
  }

  const colId = getColumnFromProp(firstProp);
  if (getColumnFromProp(prop) !== colId) {
    showToast('Both cells must be in the same row', 'error');
    return;
  }

  const orderedShades = ['VL', 'Lt', '', 'Dk', 'VD'];
  const shades = orderedShades.filter(s => gridCellsFor(colId).has(s));
  const firstSuffix = getShadeFromProp(firstProp);
  const lastSuffix = getShadeFromProp(prop);
  const i1 = shades.indexOf(firstSuffix);
  const i2 = shades.indexOf(lastSuffix);

  if (i1 === -1 || i2 === -1) {
    showToast("Those cells are not part of this row's shade gradient", 'error');
    return;
  }

  const lo = Math.min(i1, i2), hi = Math.max(i1, i2);
  if (hi - lo < 2) {
    showToast('Pick two cells with at least one cell in between', 'error');
    return;
  }

  const startProp = propName(colId, shades[lo]);
  const endProp = propName(colId, shades[hi]);

  const toLab = (c) => rgbToLab((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF);
  const fromLab = (L, a, b) => {
    const [r, g, bl] = labToRgb(L, a, b);
    if (r === 0 && g === 0 && bl === 0) return BLACK_FALLBACK;
    return (r << 16) | (g << 8) | bl;
  };

  const [L1, a1, b1] = toLab(scheme[startProp]);
  const [L2, a2, b2] = toLab(scheme[endProp]);

  clearSchemeSelections();
  for (let i = lo + 1; i < hi; i++) {
    const t = (i - lo) / (hi - lo);
    const L = L1 + (L2 - L1) * t;
    const a = a1 + (a2 - a1) * t;
    const b = b1 + (b2 - b1) * t;
    scheme[propName(colId, shades[i])] = fromLab(L, a, b);
  }

  refreshAll({ recordHistory: true });
  showToast(`Gradient applied between the 2 selected cells — ${_columnLabel(colId).replace('\u00A0', ' ')}`, 'info');
}

function initHistoryUI() {
  historyStripEl = document.getElementById('history-strip');
  undoBtn = document.getElementById('btn-undo');
  redoBtn = document.getElementById('btn-redo');
  historyDeleteBtn = document.getElementById('btn-history-delete');
  bind('btn-history-delete', () => deleteHistoryState());
  updateHistoryControls();
}

function initSpriteUI() {
  const fileInput = document.getElementById('sprite-file-input');
  const uploadBtn = document.getElementById('btn-sprite-upload');
  const preview = document.getElementById('sprite-preview');
  if (!fileInput || !uploadBtn || !preview) return;

  uploadBtn.addEventListener('click', () => openPreRendersGallery());
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length) loadSpriteFiles(fileInput.files);
    fileInput.value = '';
  });

  const preRendersAddBtn = document.getElementById('btn-prerenders-add');
  const preRendersAddInput = document.getElementById('prerenders-add-input');
  if (preRendersAddBtn && preRendersAddInput) {
    preRendersAddBtn.addEventListener('click', () => preRendersAddInput.click());
    preRendersAddInput.addEventListener('change', () => {
      if (preRendersAddInput.files && preRendersAddInput.files.length) addFilesToPreRenders(preRendersAddInput.files);
      preRendersAddInput.value = '';
    });
  }
  document.getElementById('prerenders-close')?.addEventListener('click', closePreRendersModal);
  document.getElementById('prerenders-modal-backdrop')?.addEventListener('click', closePreRendersModal);

  const animToggleBtn = document.getElementById('btn-sprite-anim-toggle');
  if (animToggleBtn) animToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); _toggleSpriteAnimation(); });
  const animFpsSel = document.getElementById('sprite-anim-fps');
  if (animFpsSel) {
    animFpsSel.addEventListener('click', (e) => e.stopPropagation());
    animFpsSel.addEventListener('change', () => {
      spriteAnimFPS = parseInt(animFpsSel.value, 10) || 8;
      if (spriteAnimPlaying) _startSpriteAnimation();
    });
  }

  preview.addEventListener('click', () => {
    if (preview.classList.contains('is-empty')) fileInput.click();
  });

  bind('btn-sprite-batch-zip-download', downloadBatchZip);

  const zipColorsBtn = document.getElementById('btn-sprite-zip-colors');
  const zipColorsInput = document.getElementById('sprite-zip-colors-input');
  if (zipColorsBtn && zipColorsInput) {
    zipColorsBtn.addEventListener('click', () => zipColorsInput.click());
    zipColorsInput.addEventListener('change', () => {
      const picked = zipColorsInput.files ? Array.from(zipColorsInput.files) : [];
      if (picked.length) {
        if (picked.length === 1 && /\.zip$/i.test(picked[0].name)) _lastSpriteZipFile = picked[0];
        _dispatchAnalyzeInput(picked);
      }
      zipColorsInput.value = '';
    });
  }
  document.getElementById('sprite-colors-close')?.addEventListener('click', closeSpriteColorsModal);
  document.getElementById('sprite-colors-modal-backdrop')?.addEventListener('click', closeSpriteColorsModal);
  document.getElementById('sprite-colors-copy')?.addEventListener('click', copySpriteColorsList);

  const previewZipBtn = document.getElementById('btn-sprite-preview-zip');
  const previewZipInput = document.getElementById('sprite-preview-zip-input');
  if (previewZipBtn && previewZipInput) {
    previewZipBtn.addEventListener('click', async () => {
      // Si el archivo cambio en disco (p.ej. el SWF que acabas de exportar), el File
      // guardado queda inutilizable: se descarta y se abre el selector para elegir otro.
      if (_lastSWFPreviewFiles && _lastSWFPreviewFiles.length) {
        if (await _swfFilesStillReadable(_lastSWFPreviewFiles)) {
          previewSWFFiles(_lastSWFPreviewFiles, _lastSWFPreviewFiles.length === 1 && /\.zip$/i.test(_lastSWFPreviewFiles[0].name), undefined, true);
          return;
        }
        clearSpriteZipPreview({ silent: true });
      }
      if (_lastSpriteZipFile) {
        if (await _swfFilesStillReadable([_lastSpriteZipFile])) { previewAndArmSVGZip(_lastSpriteZipFile); return; }
        clearSpriteZipPreview({ silent: true });
      }
      previewZipInput.click();
    });
    previewZipInput.addEventListener('change', () => {
      const picked = previewZipInput.files ? Array.from(previewZipInput.files) : [];
      if (picked.length) {
        if (picked.length === 1 && /\.zip$/i.test(picked[0].name)) _lastSpriteZipFile = picked[0];
        _dispatchPreviewInput(picked);
      }
      previewZipInput.value = '';
    });
  }
  document.getElementById('sprite-zip-preview-close')?.addEventListener('click', closeSpriteZipPreviewModal);
  document.getElementById('sprite-zip-preview-modal-backdrop')?.addEventListener('click', closeSpriteZipPreviewModal);

  bind('btn-swf-shapes-batch-download', downloadSWFShapesBatchZip);
  bind('btn-swf-shapes-bulk-export', bulkExportSWFShapesToSWF);

  const fastExportBtn = document.getElementById('btn-sprite-fast-export');
  const fastExportInput = document.getElementById('sprite-fast-export-input');
  if (fastExportBtn && fastExportInput) {
    fastExportBtn.addEventListener('click', () => fastExportInput.click());
    fastExportInput.addEventListener('change', () => {
      const picked = fastExportInput.files ? Array.from(fastExportInput.files) : [];
      fastExportInput.value = '';
      if (picked.length) fastExportSWFShapes(picked);
    });
  }

  document.getElementById('btn-zip-preview-select-all')?.addEventListener('click', () => {
    for (const cb of _zipPreviewVisibleCheckboxes()) {
      cb.checked = true;
      if (cb.dataset.fullPath) _swfShapeSelected[cb.dataset.fullPath] = true;
    }
  });
  document.getElementById('btn-zip-preview-select-none')?.addEventListener('click', () => {
    for (const cb of _zipPreviewVisibleCheckboxes()) {
      cb.checked = false;
      if (cb.dataset.fullPath) _swfShapeSelected[cb.dataset.fullPath] = false;
    }
  });

  document.getElementById('zip-preview-search')?.addEventListener('input', (e) => {
    _zipPreviewApplyFilter(e.target.value);
  });

  document.getElementById('btn-sprite-zip-manual-mode')?.addEventListener('click', (e) => {
    _zipPreviewManualMode = !_zipPreviewManualMode;
    e.currentTarget.textContent = _zipPreviewManualMode ? 'Manual mode: on' : 'Manual mode: off';
    e.currentTarget.classList.toggle('btn-primary', _zipPreviewManualMode);
    const grid = document.getElementById('sprite-zip-preview-grid');
    grid?.classList.toggle('manual-mode', _zipPreviewManualMode);
    for (const cell of grid ? grid.querySelectorAll('.zip-preview-clickable') : []) {
      cell.title = _zipPreviewManualMode ? 'Click to hand-edit a colour on this sprite' : 'Click to edit this sprite';
    }
  });

  bind('btn-zip-preview-clear', clearSpriteZipPreview);

  bind('btn-sprite-clear', clearSprite);
  bind('btn-sprite-mark-skin', () => _setMarkSkinMode(!spriteMarkSkinMode));
  bind('btn-sprite-clear-skin', clearSkinMarks);
  bind('btn-sprite-download-svg', downloadSpriteSVG);
  bind('btn-sprite-copy-png', copySpriteAsPNG);

  const recolorInput = document.getElementById('sprite-recolor-file-input');
  const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
  if (recolorBtn && recolorInput) {
    recolorBtn.addEventListener('click', () => recolorInput.click());
    recolorInput.addEventListener('change', () => {
      const f = recolorInput.files && recolorInput.files[0];
      if (f) {
        if (spriteIsSVG || _isSVGFile(f)) loadRecoloredSpriteSVGFile(f);
        else loadRecoloredSpriteFile(f);
      }
      recolorInput.value = '';
    });
  }

  const outlineSel = document.getElementById('sprite-outline-width');
  if (outlineSel) outlineSel.addEventListener('change', renderSpriteFromLabels);

  ['dragover', 'dragenter'].forEach(evt => preview.addEventListener(evt, (e) => {
    e.preventDefault();
    preview.classList.add('dragover');
  }));
  ['dragleave', 'drop'].forEach(evt => preview.addEventListener(evt, (e) => {
    e.preventDefault();
    preview.classList.remove('dragover');
  }));
  preview.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length) loadSpriteFiles(files);
  });
}

function _readImageFile(file) {
  if (window.createImageBitmap) {
    return createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      .then((bitmap) => {
        bitmap.naturalWidth = bitmap.width;
        bitmap.naturalHeight = bitmap.height;
        return bitmap;
      });
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function quantizeSpriteColors(imageData, maxColors = 48, bucketStep = 16) {
  const data = imageData.data;
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r / bucketStep) | 0) + '_' + ((g / bucketStep) | 0) + '_' + ((b / bucketStep) | 0);
    let bucket = buckets.get(key);
    if (!bucket) { bucket = { r: 0, g: 0, b: 0, count: 0 }; buckets.set(key, bucket); }
    bucket.r += r; bucket.g += g; bucket.b += b; bucket.count++;
  }
  const colors = [];
  for (const bucket of buckets.values()) {
    colors.push({
      r: Math.round(bucket.r / bucket.count),
      g: Math.round(bucket.g / bucket.count),
      b: Math.round(bucket.b / bucket.count),
      count: bucket.count,
    });
  }
  colors.sort((a, b) => b.count - a.count);
  return colors.slice(0, maxColors);
}

let _bifrostSeedRgbCache = {};
function _getBifrostSeedRgb() {
  if (_bifrostSeedRgbCache[activeSpriteType]) return _bifrostSeedRgbCache[activeSpriteType];
  const seedColors = getActiveSeedColors();
  const rgb = ALL_COLOR_PROPS.map((p) => {
    const v = seedColors[p];
    if (v === undefined) return [-9999, -9999, -9999];
    return [(v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF];
  });
  _bifrostSeedRgbCache[activeSpriteType] = rgb;
  return rgb;
}

function _buildLabelsForImageData(imageData) {
  const data = imageData.data;
  const seedRgb = _getBifrostSeedRgb();

  const QUANT_STEP = 8;
  const MAX_DIST2 = 30 * 30;
  const MIN_MARGIN_RATIO = 2.0;
  const bucketLabel = new Map();
  const W = imageData.width, H = imageData.height;
  const labels = new Int32Array(W * H);

  for (let p = 0, i = 0; p < W * H; p++, i += 4) {
    if (data[i + 3] < 16) { labels[p] = -1; continue; }
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r / QUANT_STEP) | 0) + '_' + ((g / QUANT_STEP) | 0) + '_' + ((b / QUANT_STEP) | 0);
    let lbl = bucketLabel.get(key);
    if (lbl === undefined) {
      let best = -1, bestDist = Infinity, secondDist = Infinity;
      for (let s = 0; s < seedRgb.length; s++) {
        const [sr, sg, sb] = seedRgb[s];
        const dr = r - sr, dg = g - sg, db = b - sb;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) { secondDist = bestDist; bestDist = d; best = s; }
        else if (d < secondDist) { secondDist = d; }
      }
      const closeEnough = bestDist <= MAX_DIST2;
      const clearlyBest = secondDist >= bestDist * MIN_MARGIN_RATIO;
      lbl = (closeEnough && clearlyBest) ? best : -1;
      bucketLabel.set(key, lbl);
    }
    labels[p] = lbl;
  }
  const blackMask = _computeBlackMask(imageData);
  const fillLabelArray = _computeFillLabels(imageData, labels, blackMask, W, H);
  return { labelArray: labels, blackMask, fillLabelArray };
}

function buildSpriteLabels() {
  const canvas = document.getElementById('sprite-canvas');
  if (!canvas || canvas.style.display === 'none' || !canvas.width || !canvas.height) {
    spriteBaseImageData = null;
    spriteLabelArray = null;
    return;
  }
  const sctx = canvas.getContext('2d');
  spriteBaseImageData = sctx.getImageData(0, 0, canvas.width, canvas.height);
  const { labelArray, blackMask, fillLabelArray } = _buildLabelsForImageData(spriteBaseImageData);
  spriteLabelArray = labelArray;
  spriteBlackMask = blackMask;
  spriteBlackDilateCache = null;
  spriteFillLabelArray = fillLabelArray;
  spriteSkinMask = new Uint8Array(canvas.width * canvas.height);
}

function _markSkinRegionAt(x, y, canvas) {
  if (!spriteBaseImageData || !spriteSkinMask) return false;
  const W = canvas.width, H = canvas.height;
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const data = spriteBaseImageData.data;
  const start = y * W + x;
  const si = start * 4;
  if (data[si + 3] < 16) return false;
  const TOL2 = 40 * 40;
  const r0 = data[si], g0 = data[si + 1], b0 = data[si + 2];
  const visited = new Uint8Array(W * H);
  const stack = [start];
  visited[start] = 1;
  let marked = 0;
  while (stack.length) {
    const p = stack.pop();
    const i = p * 4;
    if (data[i + 3] < 16) continue;
    const dr = data[i] - r0, dg = data[i + 1] - g0, db = data[i + 2] - b0;
    if (dr * dr + dg * dg + db * db > TOL2) continue;
    spriteSkinMask[p] = 1;
    marked++;
    const px = p % W, py = (p / W) | 0;
    if (px > 0) { const q = p - 1; if (!visited[q]) { visited[q] = 1; stack.push(q); } }
    if (px < W - 1) { const q = p + 1; if (!visited[q]) { visited[q] = 1; stack.push(q); } }
    if (py > 0) { const q = p - W; if (!visited[q]) { visited[q] = 1; stack.push(q); } }
    if (py < H - 1) { const q = p + W; if (!visited[q]) { visited[q] = 1; stack.push(q); } }
  }
  return marked > 0;
}

function _computeFillLabels(imageData, labels, blackMask, W, H) {
  const data = imageData.data;
  const fill = new Int32Array(labels.length).fill(-1);
  const MAX_NOISE_SIZE = 60;
  const N = W * H;
  const visited = new Uint8Array(N);
  const isNoiseCandidate = (p) => {
    if (labels[p] !== -1 || blackMask[p]) return false;
    const i = p * 4;
    return data[i + 3] >= 16;
  };
  const stack = new Int32Array(N);
  const comp = new Int32Array(MAX_NOISE_SIZE + 1);

  for (let start = 0; start < N; start++) {
    if (visited[start] || !isNoiseCandidate(start)) continue;

    let sp = 0, cn = 0, overflow = false;
    stack[sp++] = start; visited[start] = 1;
    while (sp > 0) {
      const p = stack[--sp];
      if (!overflow) {
        if (cn < MAX_NOISE_SIZE) comp[cn++] = p; else overflow = true;
      }
      const x = p % W, y = (p / W) | 0;
      if (x > 0) { const q = p - 1; if (!visited[q] && isNoiseCandidate(q)) { visited[q] = 1; stack[sp++] = q; } }
      if (x < W - 1) { const q = p + 1; if (!visited[q] && isNoiseCandidate(q)) { visited[q] = 1; stack[sp++] = q; } }
      if (y > 0) { const q = p - W; if (!visited[q] && isNoiseCandidate(q)) { visited[q] = 1; stack[sp++] = q; } }
      if (y < H - 1) { const q = p + W; if (!visited[q] && isNoiseCandidate(q)) { visited[q] = 1; stack[sp++] = q; } }
    }
    if (overflow) continue;

    const counts = new Map();
    for (let k = 0; k < cn; k++) {
      const p = comp[k];
      const x = p % W, y = (p / W) | 0;
      const neigh = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
      for (const q of neigh) {
        if (q < 0) continue;
        const lbl = labels[q];
        if (lbl < 0) continue;
        counts.set(lbl, (counts.get(lbl) || 0) + 1);
      }
    }
    if (counts.size) {
      let best = -1, bestC = 0;
      for (const [lbl, c] of counts) { if (c > bestC) { bestC = c; best = lbl; } }
      for (let k = 0; k < cn; k++) fill[comp[k]] = best;
    }
  }
  return fill;
}

function _computeBlackMask(imageData) {
  const data = imageData.data;
  const W = imageData.width, H = imageData.height;
  const mask = new Uint8Array(W * H);
  const THRESH = 20;
  for (let p = 0, i = 0; p < W * H; p++, i += 4) {
    if (data[i + 3] < 16) continue;
    if (data[i] <= THRESH && data[i + 1] <= THRESH && data[i + 2] <= THRESH) mask[p] = 1;
  }
  return mask;
}

function _dilateMask(mask, W, H, radius) {
  if (radius <= 0) return mask;
  const temp = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const rowOff = y * W;
    for (let x = 0; x < W; x++) {
      let v = 0;
      const lo = Math.max(0, x - radius), hi = Math.min(W - 1, x + radius);
      for (let xx = lo; xx <= hi; xx++) { if (mask[rowOff + xx]) { v = 1; break; } }
      temp[rowOff + x] = v;
    }
  }
  const out = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      let v = 0;
      const lo = Math.max(0, y - radius), hi = Math.min(H - 1, y + radius);
      for (let yy = lo; yy <= hi; yy++) { if (temp[yy * W + x]) { v = 1; break; } }
      out[y * W + x] = v;
    }
  }
  return out;
}

function _getDilatedBlackMask(radius, W, H) {
  if (radius <= 0) return null;
  if (spriteBlackDilateCache && spriteBlackDilateCache.radius === radius) return spriteBlackDilateCache.mask;
  const mask = _dilateMask(spriteBlackMask, W, H, radius);
  spriteBlackDilateCache = { radius, mask };
  return mask;
}

function renderSpriteFromLabels() {
  if (spriteIsSVG) { renderSpriteSVGFromLabels(); return; }
  if (!spriteBaseImageData || !spriteLabelArray) return;
  const canvas = document.getElementById('sprite-canvas');
  if (!canvas) return;
  if (canvas.width !== spriteBaseImageData.width || canvas.height !== spriteBaseImageData.height) {
    canvas.width = spriteBaseImageData.width;
    canvas.height = spriteBaseImageData.height;
  }
  const out = new ImageData(
    new Uint8ClampedArray(spriteBaseImageData.data),
    spriteBaseImageData.width,
    spriteBaseImageData.height,
  );
  const data = out.data;
  const targets = ALL_COLOR_PROPS.map((p) => scheme[p]);
  const fillLabels = spriteFillLabelArray;
  const skinMask = spriteSkinMask;
  for (let p = 0; p < spriteLabelArray.length; p++) {
    if (skinMask && skinMask[p]) continue;
    let lbl = spriteLabelArray[p];
    if (lbl < 0 && fillLabels) lbl = fillLabels[p];
    if (lbl < 0) continue;
    const hexInt = targets[lbl];
    const i = p * 4;
    data[i] = (hexInt >> 16) & 0xFF;
    data[i + 1] = (hexInt >> 8) & 0xFF;
    data[i + 2] = hexInt & 0xFF;
  }

  const outlineSel = document.getElementById('sprite-outline-width');
  const radius = outlineSel ? parseInt(outlineSel.value, 10) || 0 : 0;
  if (radius > 0 && spriteBlackMask) {
    const W = out.width, H = out.height;
    const dilated = _getDilatedBlackMask(radius, W, H);
    const baseData = spriteBaseImageData.data;
    for (let p = 0, i = 0; p < dilated.length; p++, i += 4) {
      if (!dilated[p] || baseData[i + 3] < 16) continue;
      data[i] = 0; data[i + 1] = 0; data[i + 2] = 0;
    }
  }

  canvas.getContext('2d').putImageData(out, 0, 0);
}

function _isSVGFile(file) {
  return file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');
}

function _applyLabelColorsToScheme(imageData, labelArray, fillLabelArray) {
  const data = imageData.data;
  const sums = ALL_COLOR_PROPS.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
  for (let p = 0, i = 0; p < labelArray.length; p++, i += 4) {
    if (data[i + 3] < 16) continue;
    const lbl = labelArray[p];
    if (lbl < 0) continue;
    const s = sums[lbl];
    s.r += data[i]; s.g += data[i + 1]; s.b += data[i + 2]; s.count++;
  }
  const locked = grid.getLockedColumns();
  let applied = 0;
  ALL_COLOR_PROPS.forEach((prop, idx) => {
    if (locked.has(getColumnFromProp(prop))) return;
    const s = sums[idx];
    if (!s.count) return;
    const r = Math.round(s.r / s.count), g = Math.round(s.g / s.count), b = Math.round(s.b / s.count);
    scheme[prop] = (r << 16) | (g << 8) | b;
    applied++;
  });
  return applied;
}

function _naturalFileCompare(a, b) {
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
}

function loadSpriteFiles(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;
  if (files.length === 1) { loadSpriteFile(files[0]); return; }

  const svgFiles = files.filter((f) => _isSVGFile(f)).sort(_naturalFileCompare);
  const rasterFiles = files.filter((f) => f.type.startsWith('image/') && !_isSVGFile(f)).sort(_naturalFileCompare);

  if (svgFiles.length && rasterFiles.length) {
    showToast('Select only SVGs or only raster images for an animation — mixing is not supported', 'error');
    return;
  }

  if (svgFiles.length > 1) { loadSpriteSVGFrames(svgFiles); return; }
  if (svgFiles.length === 1) { loadSpriteFile(svgFiles[0]); return; }

  if (!rasterFiles.length) {
    showToast('Select valid images (PNG/JPG) or several SVGs for an animation', 'error');
    return;
  }
  if (rasterFiles.length === 1) { loadSpriteFile(rasterFiles[0]); return; }

  loadSpriteFrames(rasterFiles);
}

function loadSpriteFrames(files) {
  _stopSpriteAnimation();
  spriteIsSVG = false;
  const svgEl = document.getElementById('sprite-svg');
  if (svgEl) { svgEl.style.display = 'none'; svgEl.innerHTML = ''; }
  const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
  if (dlSvgBtn) dlSvgBtn.style.display = 'none';

  Promise.all(files.map((f) => _readImageFile(f).then((img) => ({ file: f, img }))))
    .then((loaded) => {
      const maxW = Math.max(...loaded.map(({ img }) => img.naturalWidth));
      const maxH = Math.max(...loaded.map(({ img }) => img.naturalHeight));
      const frames = loaded.map(({ file, img }) => {
        const off = document.createElement('canvas');
        off.width = maxW; off.height = maxH;
        const octx = off.getContext('2d');
        octx.imageSmoothingEnabled = false;
        octx.clearRect(0, 0, maxW, maxH);
        const dx = Math.floor((maxW - img.naturalWidth) / 2);
        const dy = Math.floor((maxH - img.naturalHeight) / 2);
        octx.drawImage(img, dx, dy);
        const imageData = octx.getImageData(0, 0, maxW, maxH);
        const { labelArray, blackMask, fillLabelArray } = _buildLabelsForImageData(imageData);
        return {
          name: file.name,
          imageData,
          labelArray,
          fillLabelArray,
          blackMask,
          skinMask: new Uint8Array(maxW * maxH),
        };
      });

      spriteFrames = frames;
      spriteFrameIndex = 0;

      const canvas = document.getElementById('sprite-canvas');
      const emptyEl = document.getElementById('sprite-empty');
      if (canvas) canvas.style.display = 'block';
      if (emptyEl) emptyEl.style.display = 'none';
      const previewEl = document.getElementById('sprite-preview');
      if (previewEl) previewEl.classList.remove('is-empty');

      const firstImg = loaded[0].img;
      const first = frames[0];
      const maxDim = 2000;
      const scale = Math.min(1, maxDim / Math.max(firstImg.naturalWidth, firstImg.naturalHeight));
      const qw = Math.max(1, Math.round(firstImg.naturalWidth * scale));
      const qh = Math.max(1, Math.round(firstImg.naturalHeight * scale));
      const qCanvas = document.createElement('canvas');
      qCanvas.width = qw; qCanvas.height = qh;
      const qctx = qCanvas.getContext('2d');
      qctx.imageSmoothingEnabled = false;
      qctx.drawImage(firstImg, 0, 0, qw, qh);
      spriteColors = quantizeSpriteColors(qctx.getImageData(0, 0, qw, qh));

      const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
      const clearBtn = document.getElementById('btn-sprite-clear');
      const copyPngBtn = document.getElementById('btn-sprite-copy-png');
      if (clearBtn) clearBtn.disabled = false;
      if (copyPngBtn) copyPngBtn.disabled = false;
      _setSpriteMarkSkinButtonsEnabled(true);

      let autoMapped = 0;
      if (activeSpriteType !== 'color') {
        autoMapped = _applyLabelColorsToScheme(first.imageData, first.labelArray, first.fillLabelArray);
        if (autoMapped) clearSchemeSelections();
      }

      if (recolorBtn) recolorBtn.disabled = !first.labelArray;

      _resetSpriteZoom();
      _setSpriteZoomControlsEnabled(true);
      _setSpriteAnimControlsVisible(true);

      const statusEl = document.getElementById('sprite-status');
      if (autoMapped) {
        _showSpriteFrame(0);
        refreshAll({ recordHistory: true });
        if (statusEl) statusEl.textContent = `${frames.length} frames — ${spriteColors.length} colours detected — ${autoMapped}/${activeColorProps().length} auto-mapped into the palette`;
        showToast(`Animation loaded (${frames.length} frames) — ${autoMapped} colours auto-mapped to the palette`, 'info');
      } else {
        _showSpriteFrame(0);
        if (statusEl) statusEl.textContent = `${frames.length} frames — ${spriteColors.length} colours detected`;
        showToast(`Animation loaded — ${frames.length} frames`, 'info');
      }

      _startSpriteAnimation();
    }).catch(() => showToast('Could not read the images', 'error'));
}

function _showSpriteFrame(idx) {
  if (!spriteFrames.length) return;
  spriteFrameIndex = ((idx % spriteFrames.length) + spriteFrames.length) % spriteFrames.length;
  const f = spriteFrames[spriteFrameIndex];
  if (spriteIsSVG) {
    _applySVGFrameToDOM(f.srcRoot, f.normViewBox);
    _collectSpriteSVGShapes();
    buildSpriteSVGLabels();
    renderSpriteSVGFromLabels();
  } else {
    spriteBaseImageData = f.imageData;
    spriteLabelArray = f.labelArray;
    spriteFillLabelArray = f.fillLabelArray;
    spriteBlackMask = f.blackMask;
    spriteBlackDilateCache = null;
    spriteSkinMask = f.skinMask;
    renderSpriteFromLabels();
  }
  const frameEl = document.getElementById('sprite-anim-frame');
  if (frameEl) frameEl.textContent = `${spriteFrameIndex + 1}/${spriteFrames.length}`;
}

function _setSpriteAnimControlsVisible(visible) {
  const el = document.getElementById('sprite-anim-controls');
  if (el) el.style.display = visible ? '' : 'none';
}

function _updateSpriteAnimPlayButton() {
  const btn = document.getElementById('btn-sprite-anim-toggle');
  if (btn) { btn.textContent = spriteAnimPlaying ? '⏸' : '▶'; btn.title = spriteAnimPlaying ? 'Pause animation' : 'Play animation'; }
}

function _startSpriteAnimation() {
  if (spriteAnimTimer) { clearInterval(spriteAnimTimer); spriteAnimTimer = null; }
  if (spriteFrames.length < 2) return;
  spriteAnimPlaying = true;
  _updateSpriteAnimPlayButton();
  spriteAnimTimer = setInterval(() => _showSpriteFrame(spriteFrameIndex + 1), Math.max(20, Math.round(1000 / spriteAnimFPS)));
}

function _pauseSpriteAnimation() {
  if (spriteAnimTimer) { clearInterval(spriteAnimTimer); spriteAnimTimer = null; }
  spriteAnimPlaying = false;
  _updateSpriteAnimPlayButton();
}

function _toggleSpriteAnimation() {
  if (spriteAnimPlaying) _pauseSpriteAnimation(); else _startSpriteAnimation();
}

function _stopSpriteAnimation() {
  if (spriteAnimTimer) { clearInterval(spriteAnimTimer); spriteAnimTimer = null; }
  spriteAnimPlaying = false;
  spriteFrames = [];
  spriteFrameIndex = 0;
  _setSpriteAnimControlsVisible(false);
  _updateSpriteAnimPlayButton();
}

function loadSpriteFile(file) {
  if (!file) return;
  _stopSpriteAnimation();
  if (_isSVGFile(file)) { loadSpriteSVGFile(file); return; }
  if (!file.type.startsWith('image/')) {
    showToast('Select a valid image file', 'error');
    return;
  }
  spriteIsSVG = false;
  const svgEl = document.getElementById('sprite-svg');
  if (svgEl) { svgEl.style.display = 'none'; svgEl.innerHTML = ''; }
  const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
  if (dlSvgBtn) dlSvgBtn.style.display = 'none';

  _readImageFile(file).then((img) => {
    const canvas = document.getElementById('sprite-canvas');
    const emptyEl = document.getElementById('sprite-empty');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const pctx = canvas.getContext('2d');
    pctx.imageSmoothingEnabled = false;
    pctx.clearRect(0, 0, canvas.width, canvas.height);
    pctx.drawImage(img, 0, 0);
    canvas.style.display = 'block';
    if (emptyEl) emptyEl.style.display = 'none';
    const previewEl = document.getElementById('sprite-preview');
    if (previewEl) previewEl.classList.remove('is-empty');

    const maxDim = 2000;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const qw = Math.max(1, Math.round(img.naturalWidth * scale));
    const qh = Math.max(1, Math.round(img.naturalHeight * scale));
    const qCanvas = document.createElement('canvas');
    qCanvas.width = qw; qCanvas.height = qh;
    const qctx = qCanvas.getContext('2d');
    qctx.imageSmoothingEnabled = false;
    qctx.drawImage(img, 0, 0, qw, qh);
    const imageData = qctx.getImageData(0, 0, qw, qh);
    spriteColors = quantizeSpriteColors(imageData);

    const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
    const clearBtn = document.getElementById('btn-sprite-clear');
    const copyPngBtn = document.getElementById('btn-sprite-copy-png');
    if (clearBtn) clearBtn.disabled = false;
    if (copyPngBtn) copyPngBtn.disabled = false;
    _setSpriteMarkSkinButtonsEnabled(true);

    const statusEl = document.getElementById('sprite-status');
    if (statusEl) statusEl.textContent = `${spriteColors.length} colours detected in the sprite`;

    buildSpriteLabels();

    let autoMapped = 0;
    if (activeSpriteType !== 'color' && spriteLabelArray && spriteBaseImageData) {
      autoMapped = _applyLabelColorsToScheme(spriteBaseImageData, spriteLabelArray, spriteFillLabelArray);
      if (autoMapped) clearSchemeSelections();
    }

    if (recolorBtn) recolorBtn.disabled = !spriteLabelArray;

    _resetSpriteZoom();
    _setSpriteZoomControlsEnabled(true);

    if (autoMapped) {
      refreshAll({ recordHistory: true });
      if (statusEl) statusEl.textContent = `${spriteColors.length} colours detected — ${autoMapped}/${activeColorProps().length} auto-mapped into the palette`;
      showToast(`Sprite loaded — ${autoMapped} colours auto-mapped to the palette`, 'info');
    } else {
      renderSpriteFromLabels();
      showToast('Sprite loaded', 'info');
    }
  }).catch(() => showToast('Could not read the image', 'error'));
}

function _svgFrameViewBoxRect(srcRoot) {
  const vb = srcRoot.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => !isNaN(n))) {
      return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
    }
  }
  const parseLen = (s) => parseFloat(String(s || '').trim()) || 100;
  return { x: 0, y: 0, w: parseLen(srcRoot.getAttribute('width')), h: parseLen(srcRoot.getAttribute('height')) };
}

function _applySVGFrameToDOM(srcRoot, forcedViewBox) {
  const svgEl = document.getElementById('sprite-svg');
  if (!svgEl) return;
  while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
  for (const child of Array.from(srcRoot.childNodes)) {
    svgEl.appendChild(document.importNode(child, true));
  }
  svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  if (forcedViewBox) {
    svgEl.setAttribute('viewBox', forcedViewBox);
    return;
  }
  const vb = srcRoot.getAttribute('viewBox');
  if (vb) {
    svgEl.setAttribute('viewBox', vb);
  } else {
    const parseLen = (s) => parseFloat(String(s || '').trim()) || 100;
    const vbW = parseLen(srcRoot.getAttribute('width'));
    const vbH = parseLen(srcRoot.getAttribute('height'));
    svgEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
  }
}

function _collectSpriteSVGShapes() {
  const svgEl = document.getElementById('sprite-svg');
  if (!svgEl) return;

  const SHAPE_TAGS = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'];
  spriteSVGShapes = [];
  const counts = new Map();
  const gradientDefs = new Map();
  for (const grad of svgEl.querySelectorAll('linearGradient, radialGradient')) {
    const gradId = grad.getAttribute('id');
    const isRadial = grad.tagName.toLowerCase() === 'radialgradient';
    const units = grad.getAttribute('gradientUnits') || 'objectBoundingBox';
    const geom = isRadial
      ? {
          cx: _parseGradNum(grad.getAttribute('cx'), 0.5),
          cy: _parseGradNum(grad.getAttribute('cy'), 0.5),
          r: _parseGradNum(grad.getAttribute('r'), 0.5),
        }
      : {
          x1: _parseGradNum(grad.getAttribute('x1'), 0),
          y1: _parseGradNum(grad.getAttribute('y1'), 0),
          x2: _parseGradNum(grad.getAttribute('x2'), 1),
          y2: _parseGradNum(grad.getAttribute('y2'), 0),
        };
    const stops = [];
    for (const stop of grad.getElementsByTagName('stop')) {
      let fill = null;
      const style = stop.getAttribute('style');
      if (style) {
        const m = style.match(/stop-color:\s*([^;]+)/i);
        if (m) fill = m[1].trim();
      }
      if (fill == null) fill = stop.getAttribute('stop-color');
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none') continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      const offset = _parseGradNum(stop.getAttribute('offset'), stops.length ? 1 : 0);
      spriteSVGShapes.push({ el: stop, hex, isStop: true });
      counts.set(hex, (counts.get(hex) || 0) + 1);
      stops.push({ el: stop, hex, offset });
    }
    if (gradId && stops.length) gradientDefs.set(gradId, { type: isRadial ? 'radial' : 'linear', units, geom, stops });
  }

  spriteSVGGradientOf = new Map();
  for (const tag of SHAPE_TAGS) {
    for (const el of svgEl.getElementsByTagName(tag)) {
      let fill = el.style?.fill || el.getAttribute('fill');
      let node = el.parentElement;
      while (fill == null && node && node !== svgEl.parentElement) {
        fill = node.style?.fill || node.getAttribute('fill');
        node = node.parentElement;
      }
      if (fill == null) fill = '#000000';
      fill = fill.trim();
      if (fill === 'none') continue;

      if (fill.startsWith('url(')) {
        const idMatch = /url\(\s*["']?#([^"')]+)["']?\s*\)/i.exec(fill);
        const gradId = idMatch ? idMatch[1] : null;
        const info = gradId ? gradientDefs.get(gradId) : undefined;
        if (!info) continue;
        spriteSVGShapes.push({ el, hex: info.stops[0].hex, isGradientRef: true });
        counts.set(info.stops[0].hex, (counts.get(info.stops[0].hex) || 0) + 1);
        spriteSVGGradientOf.set(el, info);
        continue;
      }

      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      spriteSVGShapes.push({ el, hex });
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
  }

  spriteColors = [...counts.entries()]
    .map(([hex, count]) => ({ r: (hex >> 16) & 0xFF, g: (hex >> 8) & 0xFF, b: hex & 0xFF, count }))
    .sort((a, b) => b.count - a.count);
}

function loadSpriteSVGFile(file) {
  file.text().then((text) => _loadSpriteSVGFromText(text))
    .catch(() => showToast('Could not read the SVG', 'error'));
}

function _loadSpriteSVGFromText(text) {
  _endZipManualEditSession();
  _zipManualEditFullPath = null;
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid SVG file');
  const srcRoot = doc.documentElement;

    const svgEl = document.getElementById('sprite-svg');
    const canvas = document.getElementById('sprite-canvas');
    const emptyEl = document.getElementById('sprite-empty');
    const previewEl = document.getElementById('sprite-preview');
    if (!svgEl) return;

    _applySVGFrameToDOM(srcRoot);

    canvas.style.display = 'none';
    svgEl.style.display = 'block';
    if (emptyEl) emptyEl.style.display = 'none';
    if (previewEl) previewEl.classList.remove('is-empty');

    spriteIsSVG = true;

    _collectSpriteSVGShapes();

    const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
    const clearBtn = document.getElementById('btn-sprite-clear');
    const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
    const copyPngBtn = document.getElementById('btn-sprite-copy-png');
    if (recolorBtn) recolorBtn.disabled = spriteSVGShapes.length === 0;
    if (clearBtn) clearBtn.disabled = false;
    if (dlSvgBtn) { dlSvgBtn.style.display = ''; dlSvgBtn.disabled = spriteSVGShapes.length === 0; }
    if (copyPngBtn) copyPngBtn.disabled = false;
    _setSpriteMarkSkinButtonsEnabled(true);

    const statusEl = document.getElementById('sprite-status');

    buildSpriteSVGLabels();
    renderSpriteSVGFromLabels();

    const exactNote = spriteSVGExactCount
      ? ` — ${spriteSVGExactCount}/${spriteSVGShapes.length} mapped by exact id`
      : '';
    if (statusEl) statusEl.textContent = `${spriteColors.length} exact colours detected in the SVG (${spriteSVGShapes.length} shapes)${exactNote}`;

    _resetSpriteZoom();
    _setSpriteZoomControlsEnabled(true);
    _setSpriteAnimControlsVisible(false);
    showToast('SVG cargado', 'info');
}

function loadSpriteSVGFrames(files) {
  _stopSpriteAnimation();
  _endZipManualEditSession();
  _zipManualEditFullPath = null;

  Promise.all(files.map((f) => f.text().then((text) => ({ name: f.name, text }))))
    .then((loaded) => {
      const parsed = loaded.map(({ name, text }) => {
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        if (doc.getElementsByTagName('parsererror').length) throw new Error(`Invalid SVG: ${name}`);
        return { name, srcRoot: doc.documentElement };
      });

      const rects = parsed.map((p) => _svgFrameViewBoxRect(p.srcRoot));
      const maxW = Math.max(...rects.map((r) => r.w));
      const maxH = Math.max(...rects.map((r) => r.h));
      parsed.forEach((p, i) => {
        const r = rects[i];
        const nx = r.x - (maxW - r.w) / 2;
        const ny = r.y - (maxH - r.h) / 2;
        p.normViewBox = `${nx} ${ny} ${maxW} ${maxH}`;
      });

      spriteIsSVG = true;
      spriteFrames = parsed;
      spriteFrameIndex = 0;

      const svgEl = document.getElementById('sprite-svg');
      const canvas = document.getElementById('sprite-canvas');
      const emptyEl = document.getElementById('sprite-empty');
      const previewEl = document.getElementById('sprite-preview');
      if (canvas) canvas.style.display = 'none';
      if (svgEl) svgEl.style.display = 'block';
      if (emptyEl) emptyEl.style.display = 'none';
      if (previewEl) previewEl.classList.remove('is-empty');

      _applySVGFrameToDOM(parsed[0].srcRoot, parsed[0].normViewBox);
      _collectSpriteSVGShapes();
      buildSpriteSVGLabels();

      const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
      const clearBtn = document.getElementById('btn-sprite-clear');
      const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
      const copyPngBtn = document.getElementById('btn-sprite-copy-png');
      if (recolorBtn) recolorBtn.disabled = spriteSVGShapes.length === 0;
      if (clearBtn) clearBtn.disabled = false;
      if (dlSvgBtn) { dlSvgBtn.style.display = ''; dlSvgBtn.disabled = spriteSVGShapes.length === 0; }
      if (copyPngBtn) copyPngBtn.disabled = false;
      _setSpriteMarkSkinButtonsEnabled(true);

      renderSpriteSVGFromLabels();

      _resetSpriteZoom();
      _setSpriteZoomControlsEnabled(true);
      _setSpriteAnimControlsVisible(true);

      const statusEl = document.getElementById('sprite-status');
      const exactNote = spriteSVGExactCount
        ? ` — ${spriteSVGExactCount}/${spriteSVGShapes.length} mapped by exact id`
        : '';
      if (statusEl) statusEl.textContent = `${parsed.length} frames — ${spriteColors.length} exact colours detected in the current frame (${spriteSVGShapes.length} shapes)${exactNote}`;

      const frameEl = document.getElementById('sprite-anim-frame');
      if (frameEl) frameEl.textContent = `1/${parsed.length}`;

      showToast(`SVG animation loaded — ${parsed.length} frames`, 'info');
      _startSpriteAnimation();
    }).catch((err) => showToast((err && err.message) || 'Could not read the SVGs', 'error'));
}

function _parseGradNum(str, fallback) {
  if (str == null) return fallback;
  const s = String(str).trim();
  if (s === '') return fallback;
  if (s.endsWith('%')) return parseFloat(s) / 100;
  const n = parseFloat(s);
  return Number.isNaN(n) ? fallback : n;
}

function _gradientT(info, x, y) {
  if (info.type === 'radial') {
    const dx = x - info.geom.cx, dy = y - info.geom.cy;
    return info.geom.r > 0 ? Math.hypot(dx, dy) / info.geom.r : 0;
  }
  const { x1, y1, x2, y2 } = info.geom;
  const dxg = x2 - x1, dyg = y2 - y1;
  const len2 = dxg * dxg + dyg * dyg;
  if (len2 === 0) return 0;
  return ((x - x1) * dxg + (y - y1) * dyg) / len2;
}

function _resolveGradientClickLabel(shapeEl, clientX, clientY) {
  const info = spriteSVGGradientOf && spriteSVGGradientOf.get(shapeEl);
  if (!info || info.stops.length < 2) return null;

  let t;

  if (info.units === 'userSpaceOnUse') {
    let local;
    try {
      const ctm = shapeEl.getScreenCTM();
      if (!ctm) return null;
      const svgRoot = document.getElementById('sprite-svg');
      const pt = svgRoot.createSVGPoint();
      pt.x = clientX; pt.y = clientY;
      local = pt.matrixTransform(ctm.inverse());
    } catch (e) { return null; }
    t = _gradientT(info, local.x, local.y);
  } else {
    let rect;
    try { rect = shapeEl.getBoundingClientRect(); } catch (e) { return null; }
    if (!rect || !rect.width || !rect.height) return null;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    t = _gradientT(info, nx, ny);
  }

  let best = info.stops[0], bestDist = Infinity;
  for (const s of info.stops) {
    const d = Math.abs(s.offset - t);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  const lbl = spriteSVGLabelOf.get(best.el);
  return (lbl != null && lbl >= 0) ? lbl : null;
}

const _NAMED_CSS_COLORS = {
  white: 0xffffff, black: 0x000000, red: 0xff0000, green: 0x008000,
  blue: 0x0000ff, yellow: 0xffff00, gray: 0x808080, grey: 0x808080,
  silver: 0xc0c0c0, transparent: null,
};

function _parseCssColorToHex(str) {
  const s = str.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const [r, g, b] = m[1].split('').map((c) => parseInt(c + c, 16));
    return (r << 16) | (g << 8) | b;
  }
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) return parseInt(m[1], 16);
  m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(s);
  if (m) return (parseInt(m[1], 10) << 16) | (parseInt(m[2], 10) << 8) | parseInt(m[3], 10);
  m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i.exec(s);
  if (m) {
    if (parseFloat(m[4]) <= 0) return null;
    return (parseInt(m[1], 10) << 16) | (parseInt(m[2], 10) << 8) | parseInt(m[3], 10);
  }
  if (Object.prototype.hasOwnProperty.call(_NAMED_CSS_COLORS, s)) return _NAMED_CSS_COLORS[s];
  return null;
}

function buildSpriteSVGLabels() {
  if (activeSpriteType === 'color') _buildSpriteSVGLabelsColor();
  else _buildSpriteSVGLabelsExtended();
}

const SVG_STRICT_MAX_DIST2 = 4 * 4;
const SVG_STRICT_MIN_MARGIN_RATIO = 1.6;

function _buildSpriteSVGLabelsColor() {
  if (!spriteSVGShapes.length) { spriteSVGLabelOf = null; spriteSVGExactCount = 0; spriteSVGExactMatchSet = new Set(); return; }
  const seedRgb = _getBifrostSeedRgb();
  spriteSVGLabelOf = new Map();
  spriteSVGExactCount = 0;
  spriteSVGExactMatchSet = new Set();
  for (const shape of spriteSVGShapes) {
    const exactIdx = _resolveExactSwapLabel(shape.el);
    if (exactIdx !== -1) {
      spriteSVGLabelOf.set(shape.el, exactIdx);
      spriteSVGExactMatchSet.add(shape.el);
      spriteSVGExactCount++;
      continue;
    }

    const r = (shape.hex >> 16) & 0xFF, g = (shape.hex >> 8) & 0xFF, b = shape.hex & 0xFF;
    if (_isPureBlackRGB(r, g, b)) { spriteSVGLabelOf.set(shape.el, -1); continue; }

    let best = -1, bestDist = Infinity, secondDist = Infinity;
    for (let s = 0; s < seedRgb.length; s++) {
      const [sr, sg, sb] = seedRgb[s];
      const dr = r - sr, dg = g - sg, db = b - sb;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) { secondDist = bestDist; bestDist = d; best = s; }
      else if (d < secondDist) { secondDist = d; }
    }
    const closeEnough = bestDist <= SVG_STRICT_MAX_DIST2;
    const clearlyBest = secondDist >= bestDist * SVG_STRICT_MIN_MARGIN_RATIO;
    spriteSVGLabelOf.set(shape.el, (closeEnough && clearlyBest) ? best : -1);
  }
  spriteSVGSkinSet = new Set();
}

function _buildSpriteSVGLabelsExtended() {
  if (!spriteSVGShapes.length) { spriteSVGLabelOf = null; spriteSVGExactCount = 0; spriteSVGExactMatchSet = new Set(); return; }
  const seedRgb = _getBifrostSeedRgb();
  spriteSVGLabelOf = new Map();
  spriteSVGExactCount = 0;
  spriteSVGExactMatchSet = new Set();
  for (const shape of spriteSVGShapes) {
    const exactIdx = _resolveExactSwapLabel(shape.el);
    if (exactIdx !== -1) {
      spriteSVGLabelOf.set(shape.el, exactIdx);
      spriteSVGExactMatchSet.add(shape.el);
      spriteSVGExactCount++;
      continue;
    }

    const r = (shape.hex >> 16) & 0xFF, g = (shape.hex >> 8) & 0xFF, b = shape.hex & 0xFF;
    if (_isPureBlackRGB(r, g, b)) {
      spriteSVGLabelOf.set(shape.el, -1);
      continue;
    }

    let best = -1, bestDist = Infinity;
    for (let s = 0; s < seedRgb.length; s++) {
      const [sr, sg, sb] = seedRgb[s];
      const dr = r - sr, dg = g - sg, db = b - sb;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) { bestDist = d; best = s; }
    }
    spriteSVGLabelOf.set(shape.el, best);
  }
  spriteSVGSkinSet = new Set();
}

function renderSpriteSVGFromLabels() {
  if (!spriteIsSVG || !spriteSVGLabelOf) return;
  const targets = ALL_COLOR_PROPS.map((p) => scheme[p]);
  const zipOverrides = _zipManualEditFullPath ? _spriteZipManualOverrides[_zipManualEditFullPath] : null;
  for (const shape of spriteSVGShapes) {
    if (shape.isGradientRef) continue;
    let hexInt;
    if (spriteSVGSkinSet && spriteSVGSkinSet.has(shape.el)) {
      hexInt = shape.hex;
    } else {
      const lbl = spriteSVGLabelOf.get(shape.el);
      if (lbl == null || lbl < 0) continue;
      hexInt = targets[lbl];
    }
    const autoHexStr = '#' + hexInt.toString(16).padStart(6, '0');
    const hexStr = (zipOverrides && zipOverrides[autoHexStr]) ? zipOverrides[autoHexStr] : autoHexStr;
    if (shape.isStop) {
      const style = shape.el.getAttribute('style');
      if (style && /stop-color\s*:/i.test(style)) {
        shape.el.setAttribute('style', style.replace(/stop-color:\s*[^;]+/i, `stop-color:${hexStr}`));
      } else {
        shape.el.setAttribute('stop-color', hexStr);
      }
    } else if (shape.el.style && shape.el.style.fill) {
      shape.el.style.fill = hexStr;
    } else {
      shape.el.setAttribute('fill', hexStr);
    }
  }
}

function downloadSpriteSVG() {
  const svgEl = document.getElementById('sprite-svg');
  if (!svgEl || !spriteIsSVG) return;
  const filename = promptFilename('sprite-recolored', 'svg');
  if (!filename) return;
  const clone = svgEl.cloneNode(true);
  clone.removeAttribute('id');
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const text = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([text], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
}

function _rasterizeSVGToPNGBlob(svgEl, size = 1024) {
  return new Promise((resolve, reject) => {
    const clone = svgEl.cloneNode(true);
    clone.removeAttribute('id');
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const vbAttr = svgEl.getAttribute('viewBox');
    const vb = vbAttr ? vbAttr.trim().split(/[\s,]+/).map(Number) : null;
    let w = size, h = size;
    if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      if (vb[2] >= vb[3]) { w = size; h = Math.max(1, Math.round(size * vb[3] / vb[2])); }
      else { h = size; w = Math.max(1, Math.round(size * vb[2] / vb[3])); }
    }
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    const svgText = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('toBlob failed')), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG rasterise failed')); };
    img.src = url;
  });
}

async function copySpriteAsPNG() {
  const canvas = document.getElementById('sprite-canvas');
  const svgEl = document.getElementById('sprite-svg');
  try {
    let blob;
    if (spriteIsSVG && svgEl) {
      blob = await _rasterizeSVGToPNGBlob(svgEl);
    } else if (canvas) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    }
    if (!blob) throw new Error('Nothing to copy');

    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Sprite copied as PNG', 'info');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sprite.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
    showToast('Clipboard not supported — PNG downloaded instead', 'info');
  } catch (e) {
    showToast('Could not copy the sprite', 'error');
  }
}

function _collectSVGColoursInOrder(rootEl) {
  const SHAPE_TAGS = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'];
  const out = [];

  const gradFirstHex = new Map();
  for (const grad of rootEl.querySelectorAll('linearGradient, radialGradient')) {
    const gradId = grad.getAttribute('id');
    let first = true;
    for (const stop of grad.getElementsByTagName('stop')) {
      let fill = null;
      const style = stop.getAttribute('style');
      if (style) {
        const m = style.match(/stop-color:\s*([^;]+)/i);
        if (m) fill = m[1].trim();
      }
      if (fill == null) fill = stop.getAttribute('stop-color');
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none') continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      out.push(hex);
      if (first && gradId) { gradFirstHex.set(gradId, hex); first = false; }
    }
  }

  for (const tag of SHAPE_TAGS) {
    for (const el of rootEl.getElementsByTagName(tag)) {
      let fill = el.style?.fill || el.getAttribute('fill');
      if (fill == null) fill = '#000000';
      fill = fill.trim();
      if (fill === 'none') continue;

      if (fill.startsWith('url(')) {
        const idMatch = /url\(\s*["']?#([^"')]+)["']?\s*\)/i.exec(fill);
        const gradId = idMatch ? idMatch[1] : null;
        const hex = gradId ? gradFirstHex.get(gradId) : undefined;
        if (hex == null) continue;
        out.push(hex);
        continue;
      }

      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      out.push(hex);
    }
  }
  return out;
}

function loadRecoloredSpriteSVGFile(file) {
  if (!spriteIsSVG || !spriteSVGShapes.length || !spriteSVGLabelOf) {
    showToast('Upload the original SVG sprite first', 'error');
    return;
  }
  file.text().then((text) => {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid SVG file');
    const newColours = _collectSVGColoursInOrder(doc.documentElement);
    if (newColours.length !== spriteSVGShapes.length) {
      showToast(`The recoloured SVG doesn't match the structure (${newColours.length} colours vs ${spriteSVGShapes.length} expected)`, 'error');
      return;
    }

    const sums = ALL_COLOR_PROPS.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
    spriteSVGShapes.forEach((shape, i) => {
      const lbl = spriteSVGLabelOf.get(shape.el);
      if (lbl == null || lbl < 0) return;
      const hex = newColours[i];
      const s = sums[lbl];
      s.r += (hex >> 16) & 0xFF; s.g += (hex >> 8) & 0xFF; s.b += hex & 0xFF; s.count++;
    });

    const locked = grid.getLockedColumns();
    let applied = 0;
    ALL_COLOR_PROPS.forEach((prop, idx) => {
      if (locked.has(getColumnFromProp(prop))) return;
      const s = sums[idx];
      if (!s.count) return;
      const r = Math.round(s.r / s.count), g = Math.round(s.g / s.count), b = Math.round(s.b / s.count);
      scheme[prop] = (r << 16) | (g << 8) | b;
      applied++;
    });

    clearSchemeSelections();
    refreshAll({ recordHistory: true });

    const statusEl = document.getElementById('sprite-status');
    if (statusEl) statusEl.textContent = `Scheme extracted from the recoloured SVG: ${applied} colours applied.`;
    showToast(`Palette extracted from the recoloured SVG (${applied} colours)`, 'info');
  }).catch(() => showToast('Could not read the SVG', 'error'));
}

function loadRecoloredSpriteFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Select a valid image file', 'error');
    return;
  }
  if (!spriteLabelArray || !spriteBaseImageData) {
    showToast('Upload and match the original sprite first', 'error');
    return;
  }
  const W = spriteBaseImageData.width, H = spriteBaseImageData.height;
  _readImageFile(file).then((img) => {
    const tmp = document.createElement('canvas');
    tmp.width = W; tmp.height = H;
    const tctx = tmp.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    if (img.naturalWidth !== W || img.naturalHeight !== H) {
      tctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, W, H);
    } else {
      tctx.drawImage(img, 0, 0);
    }
    const imageData = tctx.getImageData(0, 0, W, H);
    const applied = _applyLabelColorsToScheme(imageData, spriteLabelArray, spriteFillLabelArray);

    clearSchemeSelections();
    refreshAll({ recordHistory: true });

    const statusEl = document.getElementById('sprite-status');
    const resized = (img.naturalWidth !== W || img.naturalHeight !== H);
    const resizeNote = resized ? ` (resized from ${img.naturalWidth}x${img.naturalHeight} to ${W}x${H})` : '';
    if (statusEl) statusEl.textContent = `Scheme extracted from the recoloured sprite: ${applied} colours applied.${resizeNote}`;
    showToast(`Palette extracted from the recoloured sprite (${applied} colours)${resizeNote}`, 'info');
  }).catch(() => showToast('Could not read the image', 'error'));
}

function _recolorSVGTextWithCurrentScheme(text, manualOverrides) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const root = doc.documentElement;

  const SHAPE_TAGS = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'];
  const shapes = [];
  const gradientRepHex = new Map();
  for (const grad of root.querySelectorAll('linearGradient, radialGradient')) {
    const gradId = grad.getAttribute('id');
    for (const stop of grad.getElementsByTagName('stop')) {
      let fill = null;
      const style = stop.getAttribute('style');
      if (style) {
        const m = style.match(/stop-color:\s*([^;]+)/i);
        if (m) fill = m[1].trim();
      }
      if (fill == null) fill = stop.getAttribute('stop-color');
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none') continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      shapes.push({ el: stop, hex, isStop: true });
      if (gradId && !gradientRepHex.has(gradId)) gradientRepHex.set(gradId, hex);
    }
  }
  for (const tag of SHAPE_TAGS) {
    for (const el of root.getElementsByTagName(tag)) {
      let fill = el.style?.fill || el.getAttribute('fill');
      let node = el.parentElement;
      while (fill == null && node && node !== root.parentElement) {
        fill = node.style?.fill || node.getAttribute('fill');
        node = node.parentElement;
      }
      if (fill == null) fill = '#000000';
      fill = fill.trim();
      if (fill === 'none') continue;
      if (fill.startsWith('url(')) continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      shapes.push({ el, hex });
    }
  }
  if (!shapes.length) return new XMLSerializer().serializeToString(root);

  const seedRgb = _getBifrostSeedRgb();
  const targets = ALL_COLOR_PROPS.map((p) => scheme[p]);

  for (const shape of shapes) {
    let lbl = _resolveExactSwapLabel(shape.el);
    if (lbl === -1) {
      const r = (shape.hex >> 16) & 0xFF, g = (shape.hex >> 8) & 0xFF, b = shape.hex & 0xFF;
      if (_isPureBlackRGB(r, g, b)) {
        lbl = -1;
      } else {
        let best = -1, bestDist = Infinity;
        for (let s = 0; s < seedRgb.length; s++) {
          const [sr, sg, sb] = seedRgb[s];
          const dr = r - sr, dg = g - sg, db = b - sb;
          const d = dr * dr + dg * dg + db * db;
          if (d < bestDist) { bestDist = d; best = s; }
        }
        lbl = best;
      }
    }
    if (lbl < 0) continue;
    const hexInt = targets[lbl];
    const autoHexStr = '#' + hexInt.toString(16).padStart(6, '0');
    const hexStr = (manualOverrides && manualOverrides[autoHexStr]) ? manualOverrides[autoHexStr] : autoHexStr;
    if (shape.isStop) {
      const style = shape.el.getAttribute('style');
      if (style && /stop-color\s*:/i.test(style)) {
        shape.el.setAttribute('style', style.replace(/stop-color:\s*[^;]+/i, `stop-color:${hexStr}`));
      } else {
        shape.el.setAttribute('stop-color', hexStr);
      }
    } else if (shape.el.style && shape.el.style.fill) {
      shape.el.style.fill = hexStr;
    } else {
      shape.el.setAttribute('fill', hexStr);
    }
  }
  return new XMLSerializer().serializeToString(root);
}

let _spriteZipManualOverrides = {};
let _zipPreviewManualMode = false;
let _zipPreviewItemsByPath = {};
let _zipManualEditFullPath = null;
let _zipManualEditSnapshot = null;

async function previewAndArmSVGZip(file) {
  if (typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }
  _endZipManualEditSession();
  const myRequestId = ++_zipPreviewRequestId;
  try {
    showToast('Reading ZIP…', 'info');
    const inZip = await JSZip.loadAsync(file);
    const allEntries = Object.values(inZip.files).filter((f) => !f.dir);
    const svgEntries = allEntries
      .filter((f) => /\.svg$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    if (!svgEntries.length) {
      showToast('The ZIP does not contain valid SVGs', 'error');
      return;
    }

    const outZip = new JSZip();
    for (const entry of allEntries) {
      if (!/\.svg$/i.test(entry.name)) {
        const bytes = await entry.async('uint8array');
        outZip.file(entry.name, bytes);
      }
    }

    const items = [];    let failCount = 0;
    for (const entry of svgEntries) {
      const text = await entry.async('text');
      const baseName = entry.name.split('/').pop();
      const auto = _recolorSVGTextWithCurrentScheme(text);
      if (auto == null) {
        failCount++;
        items.push({ name: baseName, fullPath: entry.name, svg: null, original: null, auto: null });
        outZip.file(entry.name, text);
        continue;
      }
      const overridesForThis = _spriteZipManualOverrides[entry.name];
      const recoloured = overridesForThis ? _recolorSVGTextWithCurrentScheme(text, overridesForThis) : auto;
      const changed = recoloured !== text;
      if (!(entry.name in _swfShapeSelected)) _swfShapeSelected[entry.name] = true;
      items.push({ name: baseName, fullPath: entry.name, svg: recoloured, original: text, auto, changed });
      outZip.file(entry.name, recoloured);
    }

    if (myRequestId !== _zipPreviewRequestId) return;
    _zipPreviewIsSWF = false;
    openSpriteZipPreviewModal(items, failCount, file.name || 'sprites');

    const svgCount = items.length - failCount;
    if (svgCount) {
      const blob = await outZip.generateAsync({ type: 'blob' });
      _pendingBatchZipBlob = blob;
      _pendingBatchZipSourceName = file.name || 'sprites';
      const dlBtn = document.getElementById('btn-sprite-batch-zip-download');
      if (dlBtn) dlBtn.style.display = '';
      const statusEl = document.getElementById('sprite-status');
      const failNote = failCount ? `, ${failCount} skipped (not a valid SVG)` : '';
      if (statusEl) statusEl.textContent = `${svgCount} sprites recoloured${failNote}. Ready to download.`;
    }
  } catch (e) {
    console.error(e);
    showToast('Could not process the ZIP', 'error');
  }
}

function openSpriteZipPreviewModal(items, failCount, sourceName) {
  const title = document.getElementById('sprite-zip-preview-modal-title');
  if (title) {
    const failNote = failCount ? `, ${failCount} invalid` : '';
    const noun = _zipPreviewIsSWF ? 'shapes' : 'sprites';
    title.textContent = `${sourceName} — ${items.length} ${noun}${failNote}`;
  }

  _zipPreviewItemsByPath = {};
  for (const it of items) {
    if (it.fullPath) _zipPreviewItemsByPath[it.fullPath] = it;
  }

  _zipPreviewSearchQuery = '';
  const searchInput = document.getElementById('zip-preview-search');
  if (searchInput) searchInput.value = '';

  const manualModeBtn = document.getElementById('btn-sprite-zip-manual-mode');
  if (manualModeBtn) manualModeBtn.style.display = '';
  const selectToolbar = document.getElementById('zip-preview-select-toolbar');
  if (selectToolbar) selectToolbar.style.display = 'inline-flex';

  const grid = document.getElementById('sprite-zip-preview-grid');
  if (grid) {
    grid.classList.toggle('manual-mode', _zipPreviewManualMode);
    grid.classList.toggle('swf-mode', _zipPreviewIsSWF);
    grid.innerHTML = '';
    _zipPreviewCheckboxOrder = [];
    _zipPreviewLastCbIndex = null;
    for (const item of items) {
      const cell = document.createElement('div');
      cell.className = 'zip-preview-item';
      if (item.fullPath) cell.dataset.fullPath = item.fullPath;

      const thumb = document.createElement('div');
      thumb.className = 'zip-preview-thumb';
      if (item.svg) {
        thumb.innerHTML = item.svg;
        const svgEl = thumb.querySelector('svg');
        if (svgEl && !svgEl.getAttribute('viewBox')) {
          const parseLen = (s) => parseFloat(String(s || '').trim()) || 100;
          const vbW = parseLen(svgEl.getAttribute('width'));
          const vbH = parseLen(svgEl.getAttribute('height'));
          svgEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
        }
        cell.classList.add('zip-preview-clickable');
        cell.title = _zipPreviewManualMode ? 'Click to hand-edit a colour on this sprite' : 'Click to edit this sprite';
        let cellCb = null;
        cell.addEventListener('mousedown', (e) => {
          if (e.shiftKey) e.preventDefault();
        });
        cell.addEventListener('click', (e) => {
          if (e.shiftKey && cellCb) {
            e.preventDefault();
            cellCb.checked = !cellCb.checked;
            _zipPreviewApplyRangeSelect(cellCb, true);
            return;
          }
          try {
            _loadSpriteSVGFromText(item.original != null ? item.original : item.svg);
          } catch (e) {
            showToast('Could not load that SVG into the editor', 'error');
            return;
          }
          if (_zipPreviewManualMode && item.fullPath) {
            _zipManualEditFullPath = item.fullPath;
            _zipManualEditSnapshot = { ...scheme };
            renderSpriteSVGFromLabels();
          }
          closeSpriteZipPreviewModal();
          const section = document.getElementById('section-sprite');
          if (section) {
            section.classList.remove('is-collapsed');
            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          if (_zipPreviewManualMode) {
            showToast('Manual mode: colour changes you make here apply only to this sprite', 'info');
          }
        });
        if (item.fullPath && _spriteZipManualOverrides[item.fullPath] && Object.keys(_spriteZipManualOverrides[item.fullPath]).length) {
          const badge = document.createElement('span');
          badge.className = 'zip-preview-override-badge';
          badge.title = 'Manually edited colour';
          thumb.appendChild(badge);
        }
        if (item.fullPath) {
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'zip-preview-select-cb';
          cb.checked = _swfShapeSelected[item.fullPath] !== false;
          cb.title = _zipPreviewIsSWF
            ? 'Include this shape in the SWF shapes export (shift-click anywhere on the sprite to select a range)'
            : 'Include this sprite in the downloaded ZIP (shift-click anywhere on the sprite to select a range)';
          cb.dataset.fullPath = item.fullPath;
          cellCb = cb;
          cb.addEventListener('mousedown', (e) => {
            if (e.shiftKey) e.preventDefault();
          });
          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            _zipPreviewApplyRangeSelect(cb, e.shiftKey);
          });
          _zipPreviewCheckboxOrder.push(cb);
          thumb.appendChild(cb);
          if (!item.changed) {
            cell.classList.add('zip-preview-unchanged');
            const note = document.createElement('span');
            note.className = 'zip-preview-unchanged-note';
            note.textContent = 'No colour change';
            thumb.appendChild(note);
          }
        }
      } else {
        thumb.classList.add('zip-preview-error');
        thumb.textContent = 'Invalid SVG';
      }
      cell.appendChild(thumb);

      const name = document.createElement('span');
      name.className = 'zip-preview-name';
      name.textContent = item.name;
      name.title = item.name;
      cell.appendChild(name);

      grid.appendChild(cell);
    }
  }
  document.getElementById('sprite-zip-preview-modal')?.classList.add('open');
}

function closeSpriteZipPreviewModal() {
  document.getElementById('sprite-zip-preview-modal')?.classList.remove('open');
}

let _preRendersItemsByKey = {};

async function openPreRendersGallery() {
  if (!isDesktopApp()) { showToast('PreRenders only works in the desktop app', 'error'); return; }
  let items = [];
  try {
    items = await window.pywebview.api.list_prerenders(activeSpriteType);
  } catch (e) {
    showToast(`Could not load PreRenders: ${e.message || e}`, 'error');
    return;
  }
  renderPreRendersModal(items);
}

function renderPreRendersModal(items) {
  const title = document.getElementById('prerenders-modal-title');
  if (title) {
    const label = SPRITE_TYPE_LABELS[activeSpriteType] || activeSpriteType;
    title.textContent = `PreRenders — ${label} (${items.length})`;
  }

  _preRendersItemsByKey = {};
  const grid = document.getElementById('prerenders-grid');
  if (grid) {
    grid.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'zip-preview-empty-note';
      empty.textContent = 'No sprites saved here yet for this sprite type — use "+ Add" to save one.';
      grid.appendChild(empty);
    }
    for (const item of items) {
      _preRendersItemsByKey[`${item.spriteType}/${item.filename}`] = item;

      const cell = document.createElement('div');
      cell.className = 'zip-preview-item zip-preview-clickable';
      cell.title = 'Click to load this sprite into the editor';
      cell.addEventListener('click', () => loadPreRenderIntoEditor(item));

      const thumb = document.createElement('div');
      thumb.className = 'zip-preview-thumb';
      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.filename;
      img.style.maxWidth = '100%';
      img.style.maxHeight = '100%';
      img.style.objectFit = 'contain';
      thumb.appendChild(img);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'prerenders-delete-btn';
      delBtn.title = 'Delete this PreRender';
      delBtn.textContent = '\u00d7';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deletePreRender(item);
      });
      thumb.appendChild(delBtn);
      cell.appendChild(thumb);

      const name = document.createElement('span');
      name.className = 'zip-preview-name';
      name.textContent = item.filename;
      name.title = item.filename;
      cell.appendChild(name);

      grid.appendChild(cell);
    }
  }
  document.getElementById('prerenders-modal')?.classList.add('open');
}

function closePreRendersModal() {
  document.getElementById('prerenders-modal')?.classList.remove('open');
}

async function loadPreRenderIntoEditor(item) {
  try {
    const res = await fetch(item.dataUrl);
    const blob = await res.blob();
    loadSpriteFile(new File([blob], item.filename, { type: blob.type }));
  } catch (e) {
    showToast('Could not load that PreRender into the editor', 'error');
    return;
  }
  closePreRendersModal();
  const section = document.getElementById('section-sprite');
  if (section) {
    section.classList.remove('is-collapsed');
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function addFilesToPreRenders(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;
  let saved = 0;
  for (const file of files) {
    try {
      const dataUrl = await _fileToDataURL(file);
      await window.pywebview.api.save_prerender(dataUrl, file.name, activeSpriteType);
      saved++;
    } catch (e) {
      showToast(`Could not save "${file.name}": ${e.message || e}`, 'error');
    }
  }
  if (saved) showToast(`Saved ${saved} sprite${saved === 1 ? '' : 's'} to PreRenders`, 'info');
  openPreRendersGallery();
}

async function deletePreRender(item) {
  try {
    await window.pywebview.api.delete_prerender(item.spriteType, item.filename);
  } catch (e) {
    showToast(`Could not delete "${item.filename}": ${e.message || e}`, 'error');
    return;
  }
  openPreRendersGallery();
}

function _fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

async function _swfFilesStillReadable(files) {
  try {
    for (const f of files || []) await f.slice(0, 4).arrayBuffer();
    return true;
  } catch (e) {
    return false;
  }
}

function clearSpriteZipPreview(opts) {
  _endZipManualEditSession();
  _zipPreviewRequestId++;
  _zipPreviewItemsByPath = {};
  _zipPreviewIsSWF = false;
  _swfShapeSelected = {};
  _swfSelectionSignature = null;
  _shapePickerRemembered = {};
  _zipPreviewCheckboxOrder = [];
  _zipPreviewLastCbIndex = null;
  _lastSWFPreviewFiles = null;
  _lastSpriteZipFile = null;

  const grid = document.getElementById('sprite-zip-preview-grid');
  if (grid) grid.innerHTML = '';
  const title = document.getElementById('sprite-zip-preview-modal-title');
  if (title) title.textContent = 'ZIP Preview';
  const selectToolbar = document.getElementById('zip-preview-select-toolbar');
  if (selectToolbar) selectToolbar.style.display = 'none';
  const dlBtn = document.getElementById('btn-swf-shapes-batch-download');
  if (dlBtn) dlBtn.style.display = 'none';

  if (!(opts && opts.silent === true)) showToast('Preview cleared — pick a new file to preview', 'info');
}

function _endZipManualEditSession() {
  const fullPath = _zipManualEditFullPath;
  const snapshot = _zipManualEditSnapshot;
  _zipManualEditSnapshot = null;
  if (!fullPath || !snapshot) return;

  let changed = false;
  const overrides = _spriteZipManualOverrides[fullPath] || {};
  for (const prop of COLOR_PROPS) {
    if (scheme[prop] === snapshot[prop]) continue;
    const autoHex = '#' + snapshot[prop].toString(16).padStart(6, '0');
    const newHex = '#' + scheme[prop].toString(16).padStart(6, '0');
    overrides[autoHex] = newHex;
    scheme[prop] = snapshot[prop];
    changed = true;
  }

  if (changed) {
    _spriteZipManualOverrides[fullPath] = overrides;
    refreshAll({ recordHistory: false });
    const item = _zipPreviewItemsByPath[fullPath];
    if (item) _refreshZipPreviewThumb(item);
    showToast('Change saved for that sprite only — palette restored', 'info');
  }
}

function _refreshZipPreviewThumb(item) {
  const grid = document.getElementById('sprite-zip-preview-grid');
  if (!grid || !item.fullPath) return;
  const cell = grid.querySelector(`[data-full-path="${CSS.escape(item.fullPath)}"]`);
  if (!cell) return;

  const overrides = _spriteZipManualOverrides[item.fullPath];
  const svgText = (overrides ? _recolorSVGTextWithCurrentScheme(item.original, overrides) : item.auto) || item.auto;
  item.svg = svgText;

  const thumb = cell.querySelector('.zip-preview-thumb');
  if (thumb) {
    thumb.innerHTML = svgText;
    const svgEl = thumb.querySelector('svg');
    if (svgEl && !svgEl.getAttribute('viewBox')) {
      const parseLen = (s) => parseFloat(String(s || '').trim()) || 100;
      svgEl.setAttribute('viewBox', `0 0 ${parseLen(svgEl.getAttribute('width'))} ${parseLen(svgEl.getAttribute('height'))}`);
    }
    const hasOverride = overrides && Object.keys(overrides).length > 0;
    if (hasOverride) {
      const badge = document.createElement('span');
      badge.className = 'zip-preview-override-badge';
      badge.title = 'Manually edited colour';
      thumb.appendChild(badge);
    }
  }
}

function _pickItemsFromList(title, names, hint, preChecked) {
  return new Promise((resolve) => {
    if (!names || names.length <= 1) { resolve(names ? names.slice() : []); return; }
    const modal = document.getElementById('shape-picker-modal');
    const listEl = document.getElementById('shape-picker-list');
    if (!modal || !listEl) { resolve(names.slice()); return; }

    const titleEl = document.getElementById('shape-picker-modal-title');
    if (titleEl) titleEl.textContent = title;
    const hintEl = document.getElementById('shape-picker-modal-hint');
    if (hintEl) hintEl.textContent = hint || '';
    const searchEl = document.getElementById('shape-picker-search');
    if (searchEl) searchEl.value = '';

    listEl.innerHTML = '';
    let lastClickedRow = null;
    const rows = names.map((name) => {
      const row = document.createElement('label');
      row.className = 'shape-picker-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = preChecked ? preChecked.has(name) : true;
      cb.value = name;
      const span = document.createElement('span');
      span.textContent = name;
      row.appendChild(cb);
      row.appendChild(span);
      listEl.appendChild(row);
      const entry = { row, cb, name };

      cb.addEventListener('mousedown', (e) => {
        if (e.shiftKey) e.preventDefault();
      });
      cb.addEventListener('click', (e) => {
        if (e.shiftKey && lastClickedRow && lastClickedRow !== entry) {
          const visible = rows.filter((r) => r.row.style.display !== 'none');
          const thisPos = visible.indexOf(entry);
          const anchorPos = visible.indexOf(lastClickedRow);
          if (thisPos !== -1 && anchorPos !== -1) {
            const start = Math.min(thisPos, anchorPos);
            const end = Math.max(thisPos, anchorPos);
            const checked = cb.checked;
            for (let i = start; i <= end; i++) visible[i].cb.checked = checked;
          }
        }
        lastClickedRow = entry;
      });
      return entry;
    });

    const onSearch = () => {
      const q = searchEl.value.trim().toLowerCase();
      for (const r of rows) r.row.style.display = (!q || r.name.toLowerCase().includes(q)) ? '' : 'none';
    };
    searchEl?.addEventListener('input', onSearch);

    const selectAllBtn = document.getElementById('shape-picker-select-all');
    const selectNoneBtn = document.getElementById('shape-picker-select-none');
    const cancelBtn = document.getElementById('shape-picker-cancel');
    const continueBtn = document.getElementById('shape-picker-continue');
    const backdrop = document.getElementById('shape-picker-modal-backdrop');

    const onSelectAll = () => rows.forEach((r) => { if (r.row.style.display !== 'none') r.cb.checked = true; });
    const onSelectNone = () => rows.forEach((r) => { if (r.row.style.display !== 'none') r.cb.checked = false; });
    const finish = (result) => {
      modal.classList.remove('open');
      searchEl?.removeEventListener('input', onSearch);
      selectAllBtn?.removeEventListener('click', onSelectAll);
      selectNoneBtn?.removeEventListener('click', onSelectNone);
      cancelBtn?.removeEventListener('click', onCancel);
      continueBtn?.removeEventListener('click', onContinue);
      backdrop?.removeEventListener('click', onCancel);
      resolve(result);
    };
    const onCancel = () => finish(null);
    const onContinue = () => {
      const picked = rows.filter((r) => r.cb.checked).map((r) => r.name);
      if (!picked.length) { showToast('Pick at least one file', 'error'); return; }
      finish(picked);
    };

    selectAllBtn?.addEventListener('click', onSelectAll);
    selectNoneBtn?.addEventListener('click', onSelectNone);
    cancelBtn?.addEventListener('click', onCancel);
    continueBtn?.addEventListener('click', onContinue);
    backdrop?.addEventListener('click', onCancel);

    modal.classList.add('open');
    searchEl?.focus();
  });
}

async function _dispatchSpriteZipInput(files) {
  if (!files || !files.length) return;
  const isSingleZip = files.length === 1 && /\.zip$/i.test(files[0].name);

  if (isSingleZip) {
    _lastSpriteZipFile = files[0];
    if (typeof JSZip === 'undefined') {
      showToast('JSZip could not be loaded (check your internet connection)', 'error');
      return;
    }
    try {
      const zip = await JSZip.loadAsync(files[0]);
      const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
      const hasSWF = names.some((n) => /\.swf$/i.test(n));
      const hasSVG = names.some((n) => /\.svg$/i.test(n));
      if (hasSWF) {
        _lastSWFPreviewFiles = files;
        previewSWFFiles(files, true, undefined, true);
      } else if (hasSVG) {
        _lastSWFPreviewFiles = null;
        previewAndArmSVGZip(files[0]);
      } else {
        showToast('The ZIP contains no .svg or .swf files', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Could not read the ZIP', 'error');
    }
    return;
  }

  const allSWF = files.every((f) => /\.swf$/i.test(f.name));
  if (allSWF) {
    _lastSWFPreviewFiles = files;
    previewSWFFiles(files, false, undefined, true);
    return;
  }

  showToast('Pick a .zip of SVG sprites, a .zip of .swf files, or one/more .swf files directly', 'error');
}

async function _dispatchPreviewInput(files) {
  return _dispatchSpriteZipInput(files);
}

async function _buildRecoloredSVGZipBlob(file) {
  const inZip = await JSZip.loadAsync(file);
  const outZip = new JSZip();
  const entries = Object.values(inZip.files).filter((f) => !f.dir);
  let svgCount = 0, failCount = 0;

  let skippedCount = 0;
  for (const entry of entries) {
    const isSvg = /\.svg$/i.test(entry.name);
    if (!isSvg) {
      const bytes = await entry.async('uint8array');
      outZip.file(entry.name, bytes);
      continue;
    }
    const text = await entry.async('text');
    if (_swfShapeSelected[entry.name] === false) {
      outZip.file(entry.name, text);
      skippedCount++;
      continue;
    }
    const recoloured = _recolorSVGTextWithCurrentScheme(text, _spriteZipManualOverrides[entry.name]);
    if (recoloured == null) {
      failCount++;
      outZip.file(entry.name, text);
      continue;
    }
    outZip.file(entry.name, recoloured);
    svgCount++;
  }

  if (!svgCount && !skippedCount) return null;
  const blob = await outZip.generateAsync({ type: 'blob' });
  return { blob, svgCount, failCount, skippedCount };
}

function _collectSVGColorsInto(doc, counts) {
  const root = doc.documentElement;
  const gradientDefs = new Map();
  for (const grad of root.querySelectorAll('linearGradient, radialGradient')) {
    const gradId = grad.getAttribute('id');
    let firstHex = null;
    for (const stop of grad.getElementsByTagName('stop')) {
      let fill = null;
      const style = stop.getAttribute('style');
      if (style) {
        const m = style.match(/stop-color:\s*([^;]+)/i);
        if (m) fill = m[1].trim();
      }
      if (fill == null) fill = stop.getAttribute('stop-color');
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none') continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      counts.set(hex, (counts.get(hex) || 0) + 1);
      if (firstHex == null) firstHex = hex;
    }
    if (gradId && firstHex != null) gradientDefs.set(gradId, firstHex);
  }

  const SHAPE_TAGS = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'];
  for (const tag of SHAPE_TAGS) {
    for (const el of root.getElementsByTagName(tag)) {
      let fill = el.getAttribute('fill');
      let node = el.parentElement;
      while (fill == null && node && node !== root.parentElement) {
        fill = node.getAttribute('fill');
        node = node.parentElement;
      }
      if (fill == null) fill = '#000000';
      fill = fill.trim();
      if (fill === 'none') continue;

      if (fill.startsWith('url(')) {
        const idMatch = /url\(\s*["']?#([^"')]+)["']?\s*\)/i.exec(fill);
        const gradId = idMatch ? idMatch[1] : null;
        const hex = gradId ? gradientDefs.get(gradId) : undefined;
        if (hex == null) continue;
        counts.set(hex, (counts.get(hex) || 0) + 1);
        continue;
      }

      const hex = _parseCssColorToHex(fill);
      if (hex == null) continue;
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
  }
}

function _finishColorAnalysis(counts, okCount, failCount, opts) {
  const { label, failNoteSuffix = 'skipped', emptyMessage = 'No colour was detected', rebuildZip = null } = opts;
  if (!counts.size) {
    showToast(emptyMessage, 'error');
    return;
  }

  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const rawDistinctCount = sorted.length;

  const mergeMap = new Map();
  let merged;
  if (rawDistinctCount > 36) {
    merged = _mergeSimilarColors(sorted, COLOR_MERGE_TOLERANCE, mergeMap);
  } else {
    merged = sorted;
    for (const [hex] of sorted) mergeMap.set(hex, hex);
  }
  _lastAnalyzedZip = rebuildZip;
  _lastZipColorMap = mergeMap;

  const quantizeMap = new Map();
  const final = _quantizeColorsToTarget(merged, activeColorProps().length, quantizeMap);
  _lastSpriteColorsAnalysis = final;

  const mapped = _mapColorsToPaletteSwatches(final);

  const failNote = failCount ? ` (${failCount} ${failNoteSuffix})` : '';
  const reduceNote = final.length < merged.length
    ? ` (editable palette summarised to ${final.length} of ${merged.length} real colours)`
    : '';
  const rebuildNote = rebuildZip ? `, recoloured ZIP keeps all ${merged.length}` : '';
  const statusEl = document.getElementById('sprite-status');
  if (statusEl) statusEl.textContent = `${label}: ${merged.length} real colours across ${okCount} sprites${failNote}${reduceNote} — ${mapped} loaded into the palette${rebuildNote}`;

  openSpriteColorsModal(final, okCount, failCount, rawDistinctCount);
  showToast(`${merged.length} real colours across ${okCount} sprites${reduceNote}${rebuildZip ? ' — the recoloured ZIP doesn\'t drop any' : ''}`, 'info');
}

async function analyzeSVGZipColors(file) {
  if (typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }
  try {
    showToast('Reading ZIP…', 'info');
    const inZip = await JSZip.loadAsync(file);
    const allEntries = Object.values(inZip.files).filter((f) => !f.dir);
    let entries = allEntries.filter((f) => /\.svg$/i.test(f.name));

    console.log(`[analyzeSVGZipColors] unique paths in the ZIP: ${allEntries.length} total, ${entries.length} .svg`);
    console.log('[analyzeSVGZipColors] first 20 .svg paths read:', entries.slice(0, 20).map((f) => f.name));
    if (!entries.length) {
      showToast('The ZIP does not contain valid SVGs', 'error');
      return;
    }

    const names = entries.map((f) => f.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    const picked = await _pickItemsFromList('Which sprites do you want to analyze?', names, `${names.length} .svg file(s) found in ${file.name}`);
    if (!picked) return;
    const pickedSet = new Set(picked);
    entries = entries.filter((f) => pickedSet.has(f.name));

    const counts = new Map();
    let okCount = 0, failCount = 0;
    for (const entry of entries) {
      try {
        const text = await entry.async('text');
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        if (doc.getElementsByTagName('parsererror').length) { failCount++; continue; }
        _collectSVGColorsInto(doc, counts);
        okCount++;
      } catch (e) { failCount++; }
    }

    _finishColorAnalysis(counts, okCount, failCount, {
      label: 'Analyze ZIP',
      failNoteSuffix: 'skipped, not a valid SVG',
      emptyMessage: 'No colour was detected in the ZIP\'s SVGs',
      rebuildZip: inZip,
    });
  } catch (e) {
    console.error(e);
    showToast('Could not process the ZIP', 'error');
  }
}

async function analyzeSWFShapes(files, isZip, allowedNames) {
  if (isZip && typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }
  try {
    let entries;
    if (isZip) {
      showToast('Reading ZIP…', 'info');
      const inZip = await JSZip.loadAsync(files[0]);
      const swfFiles = Object.values(inZip.files)
        .filter((f) => !f.dir && /\.swf$/i.test(f.name) && (!allowedNames || allowedNames.has(f.name)))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      entries = swfFiles.map((f) => ({ name: f.name, getBytes: () => f.async('uint8array') }));
    } else {
      entries = files.map((f) => ({ name: f.name, getBytes: async () => new Uint8Array(await f.arrayBuffer()) }));
    }

    if (!entries.length) {
      showToast('No .swf files found', 'error');
      return;
    }

    const shapeItems = [];
    let decodeFailCount = 0;
    for (const entry of entries) {
      let shapes = null;
      try {
        const bytes = await entry.getBytes();
        shapes = await _swfFileToShapeSVGs(bytes);
      } catch (e) { console.warn(e); }
      if (!shapes || !shapes.length) { decodeFailCount++; continue; }
      shapes.forEach(({ originalSvg, name }, i) => {
        const label = name ? `${entry.name} — ${name}` : (shapes.length > 1 ? `${entry.name} — shape ${i + 1}` : entry.name);
        shapeItems.push({ label, originalSvg });
      });
    }

    if (!shapeItems.length) {
      showToast('No previewable shapes found in that SWF' + (isZip ? ' ZIP' : ''), 'error');
      return;
    }

    const picked = await _pickItemsFromList('Which shapes do you want to analyze?', shapeItems.map((it) => it.label), `${shapeItems.length} shape(s) decoded`);
    if (!picked) return;
    const pickedSet = new Set(picked);
    const selected = shapeItems.filter((it) => pickedSet.has(it.label));

    const counts = new Map();
    let okCount = 0, failCount = decodeFailCount;
    for (const it of selected) {
      try {
        const doc = new DOMParser().parseFromString(it.originalSvg, 'image/svg+xml');
        if (doc.getElementsByTagName('parsererror').length) { failCount++; continue; }
        _collectSVGColorsInto(doc, counts);
        okCount++;
      } catch (e) { failCount++; }
    }

    _finishColorAnalysis(counts, okCount, failCount, {
      label: 'Analyze SWF',
      failNoteSuffix: 'skipped, could not decode',
      emptyMessage: 'No colour was detected in that SWF' + (isZip ? ' ZIP' : ''),
      rebuildZip: null,
    });
  } catch (e) {
    console.error(e);
    showToast('Could not process the SWF file(s)', 'error');
  }
}

async function _dispatchAnalyzeInput(files) {
  if (!files.length) return;
  const isSingleZip = files.length === 1 && /\.zip$/i.test(files[0].name);

  if (isSingleZip) {
    _lastSpriteZipFile = files[0];
    if (typeof JSZip === 'undefined') {
      showToast('JSZip could not be loaded (check your internet connection)', 'error');
      return;
    }
    try {
      const zip = await JSZip.loadAsync(files[0]);
      const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
      const swfNames = names.filter((n) => /\.swf$/i.test(n));
      const hasSVG = names.some((n) => /\.svg$/i.test(n));
      if (swfNames.length) {
        const picked = await _pickItemsFromList('Which .swf files do you want to analyze?', swfNames.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })), `${swfNames.length} .swf file(s) found in ${files[0].name}`);
        if (!picked) return;
        analyzeSWFShapes(files, true, new Set(picked));
      } else if (hasSVG) {
        analyzeSVGZipColors(files[0]);
      } else {
        showToast('The ZIP contains no .svg or .swf files', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Could not read the ZIP', 'error');
    }
    return;
  }

  const allSWF = files.every((f) => /\.swf$/i.test(f.name));
  if (allSWF) {
    if (files.length > 1) {
      const picked = await _pickItemsFromList('Which .swf files do you want to analyze?', files.map((f) => f.name));
      if (!picked) return;
      files = files.filter((f) => picked.includes(f.name));
    }
    analyzeSWFShapes(files, false);
    return;
  }

  showToast('Pick a .zip of SVG sprites, a .zip of .swf files, or one/more .swf files directly', 'error');
}

let _lastAnalyzedZip = null;
let _lastZipColorMap = null;

function _recolorSVGDoc(doc, colorMap) {
  const root = doc.documentElement;
  let changed = 0;

  for (const grad of root.querySelectorAll('linearGradient, radialGradient')) {
    for (const stop of grad.getElementsByTagName('stop')) {
      const style = stop.getAttribute('style');
      let fill = null, viaStyle = false;
      if (style) {
        const m = style.match(/stop-color:\s*([^;]+)/i);
        if (m) { fill = m[1].trim(); viaStyle = true; }
      }
      if (fill == null) fill = stop.getAttribute('stop-color');
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none') continue;
      const hex = _parseCssColorToHex(fill);
      if (hex == null || !colorMap.has(hex)) continue;
      const newHex = colorMap.get(hex);
      if (newHex === hex) continue;
      const newColor = '#' + newHex.toString(16).padStart(6, '0').toUpperCase();
      if (viaStyle) {
        stop.setAttribute('style', style.replace(/stop-color:\s*[^;]+/i, `stop-color:${newColor}`));
      } else {
        stop.setAttribute('stop-color', newColor);
      }
      changed++;
    }
  }

  const SHAPE_TAGS = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'];
  for (const tag of SHAPE_TAGS) {
    for (const el of root.getElementsByTagName(tag)) {
      let fill = el.getAttribute('fill');
      let node = el.parentElement;
      while (fill == null && node && node !== root.parentElement) {
        fill = node.getAttribute('fill');
        node = node.parentElement;
      }
      if (fill == null) continue;
      fill = fill.trim();
      if (fill === 'none' || fill.startsWith('url(')) continue;

      const hex = _parseCssColorToHex(fill);
      if (hex == null || !colorMap.has(hex)) continue;
      const newHex = colorMap.get(hex);
      if (newHex === hex) continue;
      const newColor = '#' + newHex.toString(16).padStart(6, '0').toUpperCase();
      el.setAttribute('fill', newColor);
      changed++;
    }
  }
  return changed;
}

async function downloadRecoloredZip() {
  if (!_lastAnalyzedZip || !_lastZipColorMap) {
    showToast('Run "Analyze ZIP" first', 'error');
    return;
  }
  showToast('Recolouring sprites…', 'info');
  try {
    const outZip = new JSZip();
    const entries = Object.values(_lastAnalyzedZip.files);
    let recoloredFiles = 0, totalColorChanges = 0;
    for (const entry of entries) {
      if (entry.dir) continue;
      if (/\.svg$/i.test(entry.name)) {
        const text = await entry.async('text');
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        if (doc.getElementsByTagName('parsererror').length) {
          outZip.file(entry.name, text);
          continue;
        }
        const changed = _recolorSVGDoc(doc, _lastZipColorMap);
        if (changed) { recoloredFiles++; totalColorChanges += changed; }
        outZip.file(entry.name, new XMLSerializer().serializeToString(doc));
      } else {
        outZip.file(entry.name, await entry.async('uint8array'));
      }
    }
    const blob = await outZip.generateAsync({ type: 'blob' });
    const filename = promptFilename('recolored-sprites', 'zip');
    if (!filename) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
    showToast(`Recoloured ZIP: ${recoloredFiles} sprites, ${totalColorChanges} colour values changed`, 'info');
  } catch (e) {
    console.error(e);
    showToast('Could not generate the recoloured ZIP', 'error');
  }
}

function _hexColorDistance(hexA, hexB) {
  const rA = (hexA >> 16) & 0xff, gA = (hexA >> 8) & 0xff, bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff, gB = (hexB >> 8) & 0xff, bB = hexB & 0xff;
  const rMean = (rA + rB) / 2;
  const dr = rA - rB, dg = gA - gB, db = bA - bB;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

const COLOR_MERGE_TOLERANCE = 18;

function _mergeSimilarColors(sortedHexCounts, tolerance = COLOR_MERGE_TOLERANCE, mapOut = null) {
  const clusters = [];
  for (const [hex, count] of sortedHexCounts) {
    let target = null;
    for (const c of clusters) {
      if (_hexColorDistance(hex, c.hex) <= tolerance) { target = c; break; }
    }
    if (target) {
      target.count += count;
      if (mapOut) mapOut.set(hex, target.hex);
    } else {
      clusters.push({ hex, count });
      if (mapOut) mapOut.set(hex, hex);
    }
  }
  return clusters.map((c) => [c.hex, c.count]).sort((a, b) => b[1] - a[1]);
}

function _quantizeColorsToTarget(sortedHexCounts, targetCount, mapOut = null) {
  if (sortedHexCounts.length <= targetCount) {
    if (mapOut) for (const [hex] of sortedHexCounts) mapOut.set(hex, hex);
    return sortedHexCounts;
  }

  let boxes = [sortedHexCounts.map(([hex, count]) => ({
    hex, r: (hex >> 16) & 0xff, g: (hex >> 8) & 0xff, b: hex & 0xff, count,
  }))];

  const boxWeight = (box) => box.reduce((s, c) => s + c.count, 0);
  const boxRanges = (box) => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const c of box) {
      if (c.r < rMin) rMin = c.r; if (c.r > rMax) rMax = c.r;
      if (c.g < gMin) gMin = c.g; if (c.g > gMax) gMax = c.g;
      if (c.b < bMin) bMin = c.b; if (c.b > bMax) bMax = c.b;
    }
    return { rRange: rMax - rMin, gRange: gMax - gMin, bRange: bMax - bMin };
  };

  while (boxes.length < targetCount) {
    let bestIdx = -1, bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].length < 2) continue;
      const { rRange, gRange, bRange } = boxRanges(boxes[i]);
      const score = Math.max(rRange, gRange, bRange) * boxWeight(boxes[i]);
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx === -1) break;

    const box = boxes[bestIdx];
    const { rRange, gRange, bRange } = boxRanges(box);
    const channel = rRange >= gRange && rRange >= bRange ? 'r' : (gRange >= bRange ? 'g' : 'b');
    box.sort((a, b) => a[channel] - b[channel]);

    const total = boxWeight(box);
    let acc = 0, splitPos = 1;
    for (let i = 0; i < box.length; i++) {
      acc += box[i].count;
      if (acc >= total / 2) { splitPos = i + 1; break; }
    }
    splitPos = Math.max(1, Math.min(splitPos, box.length - 1));
    boxes.splice(bestIdx, 1, box.slice(0, splitPos), box.slice(splitPos));
  }

  return boxes.map((box) => {
    const total = boxWeight(box);
    let r = 0, g = 0, b = 0;
    for (const c of box) { r += c.r * c.count; g += c.g * c.count; b += c.b * c.count; }
    const hex = (Math.round(r / total) << 16) | (Math.round(g / total) << 8) | Math.round(b / total);
    if (mapOut) for (const c of box) mapOut.set(c.hex, hex);
    return [hex, total];
  }).sort((a, b) => b[1] - a[1]);
}

function _mapColorsToPaletteSwatches(sortedHexCounts) {
  if (!sortedHexCounts.length) return 0;
  const props = activeColorProps();
  const count = Math.min(sortedHexCounts.length, props.length);

  clearSchemeSelections();
  for (let i = 0; i < count; i++) {
    scheme[props[i]] = sortedHexCounts[i][0];
  }
  refreshAll({ recordHistory: true });
  return count;
}

let _lastSpriteColorsAnalysis = [];

function openSpriteColorsModal(sorted, okCount, failCount, rawCount) {
  const title = document.getElementById('sprite-colors-modal-title');
  const mergeNote = rawCount && rawCount > sorted.length ? ` (${rawCount} raw colours before reduction)` : '';
  if (title) title.textContent = `${sorted.length} distinct colours${mergeNote} — ${okCount} sprites analyzed${failCount ? `, ${failCount} skipped` : ''}`;

  const list = document.getElementById('sprite-colors-list');
  if (list) {
    list.innerHTML = '';
    for (const [hex, count] of sorted) {
      const hexStr = '#' + hex.toString(16).padStart(6, '0');
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;font-family:monospace;font-size:12px';
      row.innerHTML = `
        <span style="width:18px;height:18px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);flex:none;background:${hexStr}"></span>
        <span style="flex:none">${hexStr}</span>
        <span style="opacity:0.7">× ${count}</span>
      `;
      list.appendChild(row);
    }
  }
  document.getElementById('sprite-colors-modal')?.classList.add('open');
  _ensureRecolorZipButton();
}

function _ensureRecolorZipButton() {
  if (document.getElementById('sprite-colors-download-zip')) return;
  const copyBtn = document.getElementById('sprite-colors-copy');
  if (!copyBtn || !copyBtn.parentElement) return;
  const btn = document.createElement('button');
  btn.id = 'sprite-colors-download-zip';
  btn.type = 'button';
  btn.className = copyBtn.className;
  btn.textContent = 'Download recolored ZIP';
  btn.title = 'Downloads the ZIP again with every sprite recoloured according to the merge/quantization above';
  btn.addEventListener('click', downloadRecoloredZip);
  copyBtn.parentElement.insertBefore(btn, copyBtn.nextSibling);
}

function closeSpriteColorsModal() {
  document.getElementById('sprite-colors-modal')?.classList.remove('open');
}

function copySpriteColorsList() {
  if (!_lastSpriteColorsAnalysis.length) { showToast('Nothing to copy yet', 'error'); return; }
  const text = _lastSpriteColorsAnalysis
    .map(([hex, count]) => `#${hex.toString(16).padStart(6, '0')}  x${count}`)
    .join('\n');
  copyTextToClipboard(text)
    .then(() => showToast('Colour list copied', 'info'))
    .catch(() => showToast('Could not copy', 'error'));
}

let _pendingBatchZipBlob = null;
let _pendingBatchZipSourceName = 'sprites';

let _lastSpriteZipFile = null;

async function downloadBatchZip() {
  if (_lastSpriteZipFile && typeof JSZip !== 'undefined') {
    try {
      showToast('Re-rendering sprites with the current palette…', 'info');
      const result = await _buildRecoloredSVGZipBlob(_lastSpriteZipFile);
      if (result) {
        _pendingBatchZipBlob = result.blob;
        _pendingBatchZipSourceName = _lastSpriteZipFile.name || _pendingBatchZipSourceName || 'sprites';
        if (result.skippedCount) {
          showToast(`${result.skippedCount} unchecked sprite(s) kept un-recoloured in the ZIP`, 'info');
        }
      }
    } catch (e) {
      console.warn('Could not re-render the batch ZIP with the current palette, using the last generated one:', e);
    }
  }
  if (!_pendingBatchZipBlob) {
    showToast('No ZIP has been processed yet', 'error');
    return;
  }
  const base = _pendingBatchZipSourceName.replace(/\.zip$/i, '') + '-recolored';
  const filename = promptFilename(base, 'zip');
  if (!filename) return;
  const url = URL.createObjectURL(_pendingBatchZipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
}

const SWF_SHAPE_TAG_CODES = new Set([2, 22, 32, 83, 46, 84]);

async function _inflateZlib(bytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

function _readSWFTags(data) {
  const tags = [];
  let pos = 0;
  while (pos + 2 <= data.length) {
    const tagCodeAndLength = data[pos] | (data[pos + 1] << 8);
    const code = tagCodeAndLength >> 6;
    let length = tagCodeAndLength & 0x3f;
    let headerLen = 2;
    if (length === 0x3f) {
      if (pos + 6 > data.length) break;
      length = (data[pos + 2] | (data[pos + 3] << 8) | (data[pos + 4] << 16) | (data[pos + 5] << 24)) >>> 0;
      headerLen = 6;
    }
    const tagTotal = headerLen + length;
    if (pos + tagTotal > data.length) break;
    if (code === 0 && length === 0) break;
    tags.push({ code, raw: data.subarray(pos, pos + tagTotal) });
    pos += tagTotal;
  }
  return tags;
}

class SWFBitReader {
  constructor(bytes, startByteOffset) {
    this.bytes = bytes;
    this.pos = startByteOffset;
    this._curByte = 0;
    this.bitCount = 0;
  }
  readUB(n) {
    let value = 0;
    for (let i = 0; i < n; i++) {
      if (this.bitCount === 0) this._curByte = this.bytes[this.pos];
      const bit = (this._curByte >> (7 - this.bitCount)) & 1;
      value = value * 2 + bit;
      this.bitCount++;
      if (this.bitCount === 8) { this.bitCount = 0; this.pos++; }
    }
    return value >>> 0;
  }
  readSB(n) {
    if (n === 0) return 0;
    let v = this.readUB(n);
    if (v & (1 << (n - 1))) v -= (1 << n);
    return v;
  }
  align() { if (this.bitCount !== 0) { this.bitCount = 0; this.pos++; } }
  readUI8() { this.align(); return this.bytes[this.pos++]; }
  readUI16() { this.align(); const v = this.bytes[this.pos] | (this.bytes[this.pos + 1] << 8); this.pos += 2; return v; }
  skipBytes(n) { this.align(); this.pos += n; }
}

function _swfSkipMatrix(br) {
  if (br.readUB(1)) { const n = br.readUB(5); br.readSB(n); br.readSB(n); }
  if (br.readUB(1)) { const n = br.readUB(5); br.readSB(n); br.readSB(n); }
  const nt = br.readUB(5);
  if (nt) { br.readSB(nt); br.readSB(nt); }
}

function _swfReadMatrix(br) {
  let sx = 1, sy = 1, r0 = 0, r1 = 0;
  if (br.readUB(1)) { const n = br.readUB(5); sx = br.readSB(n) / 65536; sy = br.readSB(n) / 65536; }
  if (br.readUB(1)) { const n = br.readUB(5); r0 = br.readSB(n) / 65536; r1 = br.readSB(n) / 65536; }
  const nt = br.readUB(5);
  const tx = br.readSB(nt) / 20, ty = br.readSB(nt) / 20;
  return { a: sx, b: r0, c: r1, d: sy, e: tx, f: ty };
}

function _swfReadRect(br) {
  const nbits = br.readUB(5);
  const xMin = br.readSB(nbits), xMax = br.readSB(nbits);
  const yMin = br.readSB(nbits), yMax = br.readSB(nbits);
  return { xMin, xMax, yMin, yMax };
}

function _swfReadColor(br, colorSize) {
  const r = br.readUI8(), g = br.readUI8(), b = br.readUI8();
  const a = colorSize === 4 ? br.readUI8() : 255;
  return { r, g, b, a };
}

function _swfParseSingleFillStyleFull(br, version, fillStyles) {
  const type = br.readUI8();
  const colorSize = version >= 3 ? 4 : 3;
  if (type === 0x00) {
    fillStyles.push({ type: 'solid', color: _swfReadColor(br, colorSize) });
  } else if (type === 0x10 || type === 0x12 || type === 0x13) {
    const gradMatrix = _swfReadMatrix(br);
    br.align();
    const flagsByte = br.readUI8();
    const numGradients = flagsByte & 0x0F;
    const spread = (flagsByte >> 6) & 0x3;
    const stops = [];
    for (let g = 0; g < numGradients; g++) {
      const ratio = br.readUI8();
      const color = _swfReadColor(br, colorSize);
      stops.push({ ratio, color });
    }
    let focal = 0;
    if (type === 0x13) { let fv = br.readUI16(); if (fv >= 0x8000) fv -= 0x10000; focal = fv / 256; }
    fillStyles.push({ type: 'gradient', stops, matrix: gradMatrix, radial: type !== 0x10, spread, focal });
  } else if (type >= 0x40 && type <= 0x43) {
    br.readUI16();
    _swfSkipMatrix(br);
    fillStyles.push({ type: 'bitmap' });
  } else {
    throw new Error('Unknown SWF fill style type 0x' + type.toString(16));
  }
}

function _swfParseFillStyleArrayFull(br, version, fillStyles) {
  let count = br.readUI8();
  if (version >= 2 && count === 0xFF) count = br.readUI16();
  for (let i = 0; i < count; i++) _swfParseSingleFillStyleFull(br, version, fillStyles);
}

function _swfParseLineStyleArrayFull(br, version, lineStyles) {
  let count = br.readUI8();
  if (version >= 2 && count === 0xFF) count = br.readUI16();
  const colorSize = version >= 3 ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const width = br.readUI16();
    const color = _swfReadColor(br, colorSize);
    lineStyles.push({ width, color });
  }
}

function _swfParseLineStyle2ArrayFull(br, lineStyles) {
  let count = br.readUI8();
  if (count === 0xFF) count = br.readUI16();
  for (let i = 0; i < count; i++) {
    const width = br.readUI16();
    const b1 = br.readUI8();
    const hasFillFlag = (b1 >> 3) & 1;
    const joinStyle = (b1 >> 4) & 0x3;
    br.readUI8();
    if (joinStyle === 2) br.readUI16();
    if (hasFillFlag) {
      const tmp = [];
      _swfParseSingleFillStyleFull(br, 4, tmp);
      const fs = tmp[0];
      const firstColor = fs && fs.type === 'solid' ? fs.color
        : (fs && fs.type === 'gradient' && fs.stops[0]) ? fs.stops[0].color
        : { r: 0, g: 0, b: 0, a: 255 };
      lineStyles.push({ width, color: firstColor });
    } else {
      lineStyles.push({ width, color: _swfReadColor(br, 4) });
    }
  }
}

function _swfParseShapeRecordsFull(br, version, numFillBits, numLineBits, fillStyles, lineStyles) {
  const edges = [];
  let x = 0, y = 0;
  let fill0 = 0, fill1 = 0, line = 0;
  let fillOffset = 0, lineOffset = 0;
  for (;;) {
    const typeFlag = br.readUB(1);
    if (typeFlag === 0) {
      const stateNewStyles = br.readUB(1);
      const stateLineStyle = br.readUB(1);
      const stateFillStyle1 = br.readUB(1);
      const stateFillStyle0 = br.readUB(1);
      const stateMoveTo = br.readUB(1);
      if (!stateNewStyles && !stateLineStyle && !stateFillStyle1 && !stateFillStyle0 && !stateMoveTo) break;
      if (stateMoveTo) {
        const mb = br.readUB(5);
        x = br.readSB(mb);
        y = br.readSB(mb);
      }
      if (stateFillStyle0) { const local = br.readUB(numFillBits); fill0 = local === 0 ? 0 : local + fillOffset; }
      if (stateFillStyle1) { const local = br.readUB(numFillBits); fill1 = local === 0 ? 0 : local + fillOffset; }
      if (stateLineStyle) { const local = br.readUB(numLineBits); line = local === 0 ? 0 : local + lineOffset; }
      if (stateNewStyles) {
        fillOffset = fillStyles.length;
        lineOffset = lineStyles.length;
        br.align();
        _swfParseFillStyleArrayFull(br, version, fillStyles);
        if (version === 4) _swfParseLineStyle2ArrayFull(br, lineStyles);
        else _swfParseLineStyleArrayFull(br, version, lineStyles);
        numFillBits = br.readUB(4);
        numLineBits = br.readUB(4);
        fill0 = 0; fill1 = 0; line = 0;
      }
    } else {
      const straightFlag = br.readUB(1);
      const numBits = br.readUB(4) + 2;
      if (straightFlag) {
        let dx = 0, dy = 0;
        const generalLineFlag = br.readUB(1);
        if (generalLineFlag) { dx = br.readSB(numBits); dy = br.readSB(numBits); }
        else {
          const vertLineFlag = br.readUB(1);
          if (vertLineFlag) dy = br.readSB(numBits); else dx = br.readSB(numBits);
        }
        const nx = x + dx, ny = y + dy;
        if (fill0 || fill1 || line) edges.push({ type: 'line', x1: x, y1: y, x2: nx, y2: ny, fill0, fill1, line });
        x = nx; y = ny;
      } else {
        const cdx = br.readSB(numBits), cdy = br.readSB(numBits);
        const adx = br.readSB(numBits), ady = br.readSB(numBits);
        const cx = x + cdx, cy = y + cdy;
        const nx = cx + adx, ny = cy + ady;
        if (fill0 || fill1 || line) edges.push({ type: 'quad', x1: x, y1: y, cx, cy, x2: nx, y2: ny, fill0, fill1, line });
        x = nx; y = ny;
      }
    }
  }
  return edges;
}

function _swfBuildFillPaths(edges) {
  const byStyle = new Map();
  const push = (styleIndex, seg) => {
    if (!styleIndex) return;
    if (!byStyle.has(styleIndex)) byStyle.set(styleIndex, []);
    byStyle.get(styleIndex).push(seg);
  };
  for (const e of edges) {
    if (e.fill1) {
      push(e.fill1, e.type === 'line'
        ? { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }
        : { x1: e.x1, y1: e.y1, cx: e.cx, cy: e.cy, x2: e.x2, y2: e.y2 });
    }
    if (e.fill0) {
      push(e.fill0, e.type === 'line'
        ? { x1: e.x2, y1: e.y2, x2: e.x1, y2: e.y1 }
        : { x1: e.x2, y1: e.y2, cx: e.cx, cy: e.cy, x2: e.x1, y2: e.y1 });
    }
  }
  const result = [];
  for (const [styleIndex, segs] of byStyle) {
    const d = _swfAssembleSegmentsToPathD(segs);
    if (d) result.push({ styleIndex, d });
  }
  return result;
}

function _swfAssembleSegmentsToPathD(segs) {
  const key = (x, y) => x + ',' + y;
  const byStart = new Map();
  for (const s of segs) {
    const k = key(s.x1, s.y1);
    if (!byStart.has(k)) byStart.set(k, []);
    byStart.get(k).push(s);
  }
  const used = new Set();
  const parts = [];
  for (const s of segs) {
    if (used.has(s)) continue;
    const startKey = key(s.x1, s.y1);
    let piece = `M ${s.x1 / 20} ${s.y1 / 20} `;
    let cur = s;
    let guard = 0;
    while (cur && !used.has(cur) && guard++ < 20000) {
      used.add(cur);
      piece += cur.cx !== undefined
        ? `Q ${cur.cx / 20} ${cur.cy / 20} ${cur.x2 / 20} ${cur.y2 / 20} `
        : `L ${cur.x2 / 20} ${cur.y2 / 20} `;
      const nk = key(cur.x2, cur.y2);
      if (nk === startKey) { piece += 'Z '; cur = null; break; }
      const candidates = byStart.get(nk);
      let next = null;
      if (candidates) { for (const c of candidates) { if (!used.has(c)) { next = c; break; } } }
      cur = next;
    }
    parts.push(piece.trim());
  }
  return parts.join(' ') || null;
}

function _swfBuildLinePathsByStyle(edges) {
  const byStyle = new Map();
  for (const e of edges) {
    if (!e.line) continue;
    if (!byStyle.has(e.line)) byStyle.set(e.line, []);
    byStyle.get(e.line).push(e.type === 'line'
      ? `M ${e.x1 / 20} ${e.y1 / 20} L ${e.x2 / 20} ${e.y2 / 20}`
      : `M ${e.x1 / 20} ${e.y1 / 20} Q ${e.cx / 20} ${e.cy / 20} ${e.x2 / 20} ${e.y2 / 20}`);
  }
  const result = [];
  for (const [styleIndex, parts] of byStyle) result.push({ styleIndex, d: parts.join(' ') });
  return result;
}

function _swfShapeTagToSVG(raw, tagCode, rawOnly) {
  const version = { 2: 1, 22: 2, 32: 3, 83: 4 }[tagCode];
  if (!version) return null;
  const tagCodeAndLength = raw[0] | (raw[1] << 8);
  const headerLen = (tagCodeAndLength & 0x3f) === 0x3f ? 6 : 2;
  const br = new SWFBitReader(raw, headerLen);
  const shapeId = br.readUI16();
  const bounds = _swfReadRect(br);
  if (version === 4) {
    _swfReadRect(br);
    br.readUB(5); br.readUB(1); br.readUB(1); br.readUB(1);
  }
  br.align();

  const fillStyles = [];
  const lineStyles = [];
  _swfParseFillStyleArrayFull(br, version, fillStyles);
  if (version === 4) _swfParseLineStyle2ArrayFull(br, lineStyles);
  else _swfParseLineStyleArrayFull(br, version, lineStyles);
  const numFillBits = br.readUB(4);
  const numLineBits = br.readUB(4);
  const edges = _swfParseShapeRecordsFull(br, version, numFillBits, numLineBits, fillStyles, lineStyles);

  const cloneStyle = (s) => (s.type === 'gradient'
    ? { ...s, stops: s.stops.map((st) => ({ ratio: st.ratio, color: { ...st.color } })) }
    : { ...s, color: s.color ? { ...s.color } : s.color });
  const origFillStyles = fillStyles.map(cloneStyle);
  const origLineStyles = lineStyles.map(cloneStyle);

  const seedRgb = _getBifrostSeedRgb();
  let changed = false;
  const remap = (c) => {
    if (_isPureBlackRGB(c.r, c.g, c.b)) return c;
    let best = -1, bestDist = Infinity;
    for (let s = 0; s < seedRgb.length; s++) {
      const [sr, sg, sb] = seedRgb[s];
      const dr = c.r - sr, dg = c.g - sg, db = c.b - sb;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) { bestDist = d; best = s; }
    }
    if (best === -1) return c;
    const target = scheme[ALL_COLOR_PROPS[best]];
    if (target === undefined) return c;
    const nr = (target >> 16) & 0xFF, ng = (target >> 8) & 0xFF, nb = target & 0xFF;
    if (nr !== c.r || ng !== c.g || nb !== c.b) changed = true;
    return { r: nr, g: ng, b: nb, a: c.a };
  };
  if (!rawOnly) {
    for (const fs of fillStyles) {
      if (fs.type === 'solid') fs.color = remap(fs.color);
      else if (fs.type === 'gradient') fs.stops = fs.stops.map((st) => ({ ratio: st.ratio, color: remap(st.color) }));
    }
    for (const ls of lineStyles) {
      if (ls.color) ls.color = remap(ls.color);
    }
  }

  let minX = bounds.xMin / 20, minY = bounds.yMin / 20;
  let w = (bounds.xMax - bounds.xMin) / 20, h = (bounds.yMax - bounds.yMin) / 20;
  if (!(w > 0) || !(h > 0)) {
    let ex0 = Infinity, ey0 = Infinity, ex1 = -Infinity, ey1 = -Infinity;
    for (const e of edges) {
      for (const p of [[e.x1, e.y1], [e.x2, e.y2]]) {
        if (p[0] < ex0) ex0 = p[0]; if (p[1] < ey0) ey0 = p[1];
        if (p[0] > ex1) ex1 = p[0]; if (p[1] > ey1) ey1 = p[1];
      }
    }
    if (ex1 > ex0 && ey1 > ey0) { minX = ex0 / 20; minY = ey0 / 20; w = (ex1 - ex0) / 20; h = (ey1 - ey0) / 20; }
    else { minX = 0; minY = 0; w = 100; h = 100; }
  }

  const fillPaths = [..._swfBuildFillPaths(edges)];
  const linePaths = [..._swfBuildLinePathsByStyle(edges)];

  const render = (fStyles, lStyles) => {
    const toHex = (c) => '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
    const defs = [];
    let gradId = 0;
    const fillMarkup = [];
    for (const { styleIndex, d } of fillPaths) {
      if (!d) continue;
      const fs = fStyles[styleIndex - 1];
      if (!fs) continue;
      let fillAttr, opacityAttr = '';
      if (fs.type === 'solid') {
        fillAttr = toHex(fs.color);
        if (fs.color.a < 255) opacityAttr = ` fill-opacity="${(fs.color.a / 255).toFixed(3)}"`;
      } else if (fs.type === 'gradient' && fs.stops.length) {
        const id = `swfg${gradId++}`;
        const stopsMarkup = fs.stops.map((st) =>
          `<stop offset="${(st.ratio / 255).toFixed(3)}" stop-color="${toHex(st.color)}"${st.color.a < 255 ? ` stop-opacity="${(st.color.a / 255).toFixed(3)}"` : ''}/>`
        ).join('');
        const m = fs.matrix || { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
        const tf = `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`;
        const spreadAttr = fs.spread === 1 ? ' spreadMethod="reflect"' : (fs.spread === 2 ? ' spreadMethod="repeat"' : '');
        const R = 819.2; // 16384 twips: mitad del "cuadrado de gradiente" de SWF
        if (fs.radial) {
          defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}" fx="${(fs.focal || 0) * R}" fy="0" gradientTransform="${tf}"${spreadAttr}>${stopsMarkup}</radialGradient>`);
        } else {
          defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${-R}" y1="0" x2="${R}" y2="0" gradientTransform="${tf}"${spreadAttr}>${stopsMarkup}</linearGradient>`);
        }
        fillAttr = `url(#${id})`;
      } else {
        fillAttr = '#808080';
      }
      fillMarkup.push(`<path d="${d}" fill="${fillAttr}"${opacityAttr} fill-rule="evenodd"/>`);
    }

    const lineMarkup = [];
    for (const { styleIndex, d } of linePaths) {
      if (!d) continue;
      const ls = lStyles[styleIndex - 1];
      if (!ls) continue;
      const strokeWidth = Math.max(ls.width / 20, 0.5);
      lineMarkup.push(`<path d="${d}" fill="none" stroke="${toHex(ls.color)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}">` +
      (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
      `<g>${fillMarkup.join('')}${lineMarkup.join('')}</g></svg>`;
  };

  const svg = rawOnly ? null : render(fillStyles, lineStyles);
  const originalSvg = render(origFillStyles, origLineStyles);
  return { svg: rawOnly ? originalSvg : svg, originalSvg, changed, shapeId };
}

function _swfParseCharacterNames(tags) {
  const names = new Map();
  const readOne = (raw, headerLen) => {
    try {
      let pos = headerLen;
      const count = raw[pos] | (raw[pos + 1] << 8);
      pos += 2;
      for (let i = 0; i < count && pos < raw.length; i++) {
        const id = raw[pos] | (raw[pos + 1] << 8);
        pos += 2;
        const start = pos;
        while (pos < raw.length && raw[pos] !== 0) pos++;
        if (pos >= raw.length) break;
        const name = new TextDecoder('utf-8').decode(raw.subarray(start, pos));
        pos++;
        if (name && !names.has(id)) names.set(id, name);
      }
    } catch (e) {  }
  };
  for (const tag of tags) {
    if (tag.code !== 76 && tag.code !== 56) continue;
    const tagCodeAndLength = tag.raw[0] | (tag.raw[1] << 8);
    const headerLen = (tagCodeAndLength & 0x3f) === 0x3f ? 6 : 2;
    readOne(tag.raw, headerLen);
  }
  return names;
}

function _swfParseShapeToSpriteMap(tags) {
  const shapeToSprite = new Map();
  for (const tag of tags) {
    if (tag.code !== 39) continue;
    try {
      const outerHeaderLen = ((tag.raw[0] | (tag.raw[1] << 8)) & 0x3f) === 0x3f ? 6 : 2;
      let pos = outerHeaderLen;
      const spriteId = tag.raw[pos] | (tag.raw[pos + 1] << 8);
      pos += 4;
      const nested = _readSWFTags(tag.raw.subarray(pos));
      for (const nt of nested) {
        try {
          const nHeaderLen = ((nt.raw[0] | (nt.raw[1] << 8)) & 0x3f) === 0x3f ? 6 : 2;
          let npos = nHeaderLen;
          let characterId = null;
          if (nt.code === 4) {
            characterId = nt.raw[npos] | (nt.raw[npos + 1] << 8);
          } else if (nt.code === 26) {
            const flags = nt.raw[npos]; npos += 1;
            npos += 2;
            if (flags & 0x02) characterId = nt.raw[npos] | (nt.raw[npos + 1] << 8);
          } else if (nt.code === 70) {
            const flags0 = nt.raw[npos], flags1 = nt.raw[npos + 1]; npos += 2;
            npos += 2;
            const hasCharacter = (flags1 & 0x02) !== 0;
            const hasClassName = (flags0 & 0x08) !== 0;
            const hasImage = (flags0 & 0x10) !== 0;
            if (hasClassName || (hasImage && hasCharacter)) {
              while (npos < nt.raw.length && nt.raw[npos] !== 0) npos++;
              npos++;
            }
            if (hasCharacter) characterId = nt.raw[npos] | (nt.raw[npos + 1] << 8);
          }
          if (characterId != null && !shapeToSprite.has(characterId)) shapeToSprite.set(characterId, spriteId);
        } catch (e) {  }
      }
    } catch (e) {  }
  }
  return shapeToSprite;
}

async function _swfFileToShapeSVGs(fileBytes, rawOnly) {
  const { tags } = await _swfDecodeToTags(fileBytes);
  const characterNames = _swfParseCharacterNames(tags);
  const shapeToSprite = _swfParseShapeToSpriteMap(tags);
  const results = [];
  for (const tag of tags) {
    if (!SWF_SHAPE_TAG_CODES.has(tag.code)) continue;
    if (tag.code === 46 || tag.code === 84) continue;
    try {
      const result = _swfShapeTagToSVG(tag.raw, tag.code, rawOnly);
      if (result) {
        const name = characterNames.get(result.shapeId)
          || (shapeToSprite.has(result.shapeId) ? characterNames.get(shapeToSprite.get(result.shapeId)) : null)
          || null;
        results.push({ ...result, name });
      }
    } catch (e) {
      console.warn('Could not render one SWF shape for preview:', e);
    }
  }
  return results;
}

let _zipPreviewIsSWF = false;

let _zipPreviewRequestId = 0;

let _swfShapeSelected = {};

let _swfSelectionSignature = null;

function _filesSignature(files) {
  return (files || []).map((f) => `${f.name}:${f.size}:${f.lastModified}`).join('|');
}

let _shapePickerRemembered = {};

let _zipPreviewCheckboxOrder = [];
let _zipPreviewSearchQuery = '';

function _zipPreviewApplyFilter(query) {
  _zipPreviewSearchQuery = String(query || '').trim().toLowerCase();
  const grid = document.getElementById('sprite-zip-preview-grid');
  if (!grid) return;
  for (const cell of grid.querySelectorAll('.zip-preview-item')) {
    const name = cell.querySelector('.zip-preview-name')?.textContent || '';
    const match = !_zipPreviewSearchQuery || name.toLowerCase().includes(_zipPreviewSearchQuery);
    cell.classList.toggle('zip-preview-filtered-out', !match);
    cell.style.display = match ? '' : 'none';
  }
}

function _zipPreviewVisibleCheckboxes() {
  return Array.from(document.querySelectorAll(
    '#sprite-zip-preview-grid .zip-preview-item:not(.zip-preview-filtered-out) .zip-preview-select-cb'
  ));
}

let _zipPreviewLastCbIndex = null;

function _zipPreviewApplyRangeSelect(cb, isShift) {
  const thisIndex = _zipPreviewCheckboxOrder.indexOf(cb);
  if (isShift && _zipPreviewLastCbIndex != null) {
    const start = Math.min(_zipPreviewLastCbIndex, thisIndex);
    const end = Math.max(_zipPreviewLastCbIndex, thisIndex);
    const checked = cb.checked;
    for (let i = start; i <= end; i++) {
      const other = _zipPreviewCheckboxOrder[i];
      other.checked = checked;
      if (other.dataset.fullPath) _swfShapeSelected[other.dataset.fullPath] = checked;
    }
  } else if (cb.dataset.fullPath) {
    _swfShapeSelected[cb.dataset.fullPath] = cb.checked;
  }
  _zipPreviewLastCbIndex = thisIndex;
}

let _pendingSWFShapesZipSourceName = 'swf-shapes';

async function _swfEntriesFromFiles(files, isZip, allowedNames) {
  if (isZip) {
    const inZip = await JSZip.loadAsync(files[0]);
    const swfFiles = Object.values(inZip.files)
      .filter((f) => !f.dir && /\.swf$/i.test(f.name) && (!allowedNames || allowedNames.has(f.name)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    return swfFiles.map((f) => ({ name: f.name, getBytes: () => f.async('uint8array') }));
  }
  return files.map((f) => ({ name: f.name, getBytes: async () => new Uint8Array(await f.arrayBuffer()) }));
}

async function previewSWFFiles(files, isZip, allowedNames, askShapes) {
  if (isZip && typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }
  _endZipManualEditSession();
  const myRequestId = ++_zipPreviewRequestId;
  const _sig = _filesSignature(files);
  if (_sig !== _swfSelectionSignature) {
    _swfShapeSelected = {};
    _swfSelectionSignature = _sig;
  }
  try {
    let entries;
    if (isZip) {
      showToast('Reading ZIP…', 'info');
      entries = await _swfEntriesFromFiles(files, true, allowedNames);
    } else {
      entries = await _swfEntriesFromFiles(files, false);
    }

    if (!entries.length) {
      showToast('No .swf files found', 'error');
      return;
    }

    let items = [];
    let failCount = 0;
    for (const entry of entries) {
      let shapes = null;
      try {
        const bytes = await entry.getBytes();
        shapes = await _swfFileToShapeSVGs(bytes);
      } catch (e) {
        console.warn(e);
      }
      if (!shapes || !shapes.length) {
        failCount++;
        items.push({ name: entry.name, fullPath: entry.name, svg: null, original: null, auto: null, changed: false });
        continue;
      }
      shapes.forEach(({ svg, originalSvg, changed, name, shapeId }, i) => {
        const idLabel = shapeId != null ? shapeId : i + 1;
        const label = name ? `${entry.name} — ${name}` : (shapes.length > 1 ? `${entry.name} — shape ${idLabel}` : entry.name);
        const fullPath = `${entry.name}#${shapeId != null ? shapeId : i}`;
        items.push({ name: label, fullPath, svg, original: originalSvg || null, auto: svg, changed });
      });
    }

    if (!items.some((it) => it.svg)) {
      showToast('No previewable shapes found in that SWF' + (isZip ? ' ZIP' : ''), 'error');
      return;
    }
    if (myRequestId !== _zipPreviewRequestId) return;

    if (askShapes) {
      const pickableNames = items.filter((it) => it.svg).map((it) => it.name);
      const remembered = _shapePickerRemembered[_sig];
      if (remembered) {
        items = items.filter((it) => !it.svg || remembered.has(it.name));
      } else {
        const picked = await _pickItemsFromList('Which shapes do you want to change?', pickableNames, `${pickableNames.length} shape(s) decoded`);
        if (myRequestId !== _zipPreviewRequestId) return;
        if (!picked) return;
        _shapePickerRemembered[_sig] = new Set(picked);
        items = items.filter((it) => !it.svg || new Set(picked).has(it.name));
      }
    }

    let changedCount = 0;
    for (const it of items) {
      if (it.changed) {
        changedCount++;
        if (!(it.fullPath in _swfShapeSelected)) _swfShapeSelected[it.fullPath] = true;
      }
    }

    const hiddenCount = items.filter((it) => it.svg && _swfShapeSelected[it.fullPath] === false).length;
    items = items.filter((it) => !it.svg || _swfShapeSelected[it.fullPath] !== false);

    _zipPreviewIsSWF = true;
    _pendingSWFShapesZipSourceName = (isZip ? files[0].name : 'swf-shapes') || 'swf-shapes';
    const dlBtn = document.getElementById('btn-swf-shapes-batch-download');
    if (dlBtn) dlBtn.style.display = changedCount ? '' : 'none';
    const bulkExportBtn = document.getElementById('btn-swf-shapes-bulk-export');
    if (bulkExportBtn) bulkExportBtn.style.display = (changedCount && isDesktopApp()) ? '' : 'none';
    const statusEl = document.getElementById('sprite-status');
    if (statusEl) {
      const failNote = failCount ? `, ${failCount} skipped` : '';
      const hiddenNote = hiddenCount ? `, ${hiddenCount} hidden (previously unchecked — "Clear" to bring them back)` : '';
      statusEl.textContent = `SWF Shapes: ${items.length} shape(s) decoded, ${changedCount} changed colour${failNote}${hiddenNote}. Uncheck any you don't want, then "Download SWF shapes".`;
    }

    openSpriteZipPreviewModal(items, failCount, (isZip ? files[0].name : 'SWF shapes') || 'SWF shapes');
  } catch (e) {
    console.error(e);
    showToast('Could not process the SWF file(s)', 'error');
  }
}

let _lastSWFPreviewFiles = null;

async function _swfDecodeToTags(fileBytes) {
  if (fileBytes.length < 8) throw new Error('File is too small to be a valid SWF');
  const sig = String.fromCharCode(fileBytes[0], fileBytes[1], fileBytes[2]);
  if (sig !== 'FWS' && sig !== 'CWS' && sig !== 'ZWS') {
    throw new Error('Not a recognised SWF (missing FWS/CWS/ZWS signature)');
  }
  if (sig === 'ZWS') {
    throw new Error('LZMA-compressed SWF ("ZWS") is not supported');
  }
  const version = fileBytes[3];
  let body;
  if (sig === 'FWS') {
    body = fileBytes.subarray(8);
  } else {
    const inflated = await _inflateZlib(fileBytes.subarray(8));
    if (!inflated) throw new Error('This browser cannot decompress CWS SWFs (DecompressionStream unavailable)');
    body = inflated;
  }

  if (body.length < 1) throw new Error('SWF body is empty/truncated');
  const nbits = (body[0] >> 3) & 0x1f;
  const rectBytes = Math.ceil((5 + 4 * nbits) / 8);
  const headerPrefixLen = rectBytes + 4;
  if (body.length < headerPrefixLen) throw new Error('SWF header is truncated');
  const headerPrefix = body.subarray(0, headerPrefixLen);
  const tagsData = body.subarray(headerPrefixLen);

  const tags = _readSWFTags(tagsData);
  return { version, headerPrefix, tags };
}

async function _reRenderSWFShapesFresh(wanted) {
  const wantIdsByFile = new Map();
  for (const it of wanted) {
    const m = /^(.*)#(\d+)$/.exec(it.fullPath);
    if (!m) continue;
    if (!wantIdsByFile.has(m[1])) wantIdsByFile.set(m[1], new Set());
    wantIdsByFile.get(m[1]).add(Number(m[2]));
  }
  if (!_lastSWFPreviewFiles || !_lastSWFPreviewFiles.length) return null;
  try {
    showToast('Re-rendering shapes with the current palette…', 'info');
    const isZip = _lastSWFPreviewFiles.length === 1 && /\.zip$/i.test(_lastSWFPreviewFiles[0].name);
    const entries = await _swfEntriesFromFiles(_lastSWFPreviewFiles, isZip);
    const freshSvgs = {};
    for (const entry of entries) {
      const wantIds = wantIdsByFile.get(entry.name);
      if (!wantIds) continue;
      const bytes = await entry.getBytes();
      const shapes = await _swfFileToShapeSVGs(bytes);
      for (const s of shapes) {
        if (s.svg && wantIds.has(s.shapeId)) freshSvgs[`${entry.name}#${s.shapeId}`] = s.svg;
      }
    }
    return freshSvgs;
  } catch (e) {
    console.warn('Could not re-render SWF shapes with the current palette, using the last preview instead:', e);
    return null;
  }
}

// Fast export: saca los SVG de los SWF tal cual salen del decodificador (formas y colores
// originales, sin recolorear ni tocar nada), sin armar miniaturas. Solo lista por nombre
// (con buscador, igual que el filtro del Preview) y exporta un .zip con <shapeId>.svg.
async function fastExportSWFShapes(files) {
  if (typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }
  const isZip = files.length === 1 && /\.zip$/i.test(files[0].name);
  if (!isZip && !files.every((f) => /\.swf$/i.test(f.name))) {
    showToast('Fast export needs .swf file(s) or a .zip of .swf files', 'error');
    return;
  }

  const items = [];
  let swfCount = 0;
  showProgressOverlay('Reading SWF…', 'Decoding shapes (no recolouring)…', false);
  try {
    const entries = await _swfEntriesFromFiles(files, isZip);
    if (!entries.length) {
      showToast('No .swf files found', 'error');
      return;
    }
    const subtitleEl = document.getElementById('progress-modal-subtitle');
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (subtitleEl) subtitleEl.textContent = `${entry.name} (${i + 1} of ${entries.length})…`;
      await new Promise((r) => setTimeout(r, 0));
      let shapes = null;
      try {
        shapes = await _swfFileToShapeSVGs(await entry.getBytes(), true);
      } catch (e) {
        console.warn(e);
      }
      if (!shapes || !shapes.length) continue;
      swfCount++;
      for (const s of shapes) {
        if (!s.originalSvg || s.shapeId == null) continue;
        const label = `${entry.name} — ${s.name ? s.name + ' ' : ''}#${s.shapeId}`;
        items.push({ label, swf: entry.name, shapeId: s.shapeId, svg: s.originalSvg });
      }
    }
  } catch (e) {
    console.error(e);
    showToast('Could not read the SWF file(s)', 'error');
    return;
  } finally {
    hideProgressOverlay();
  }

  if (!items.length) {
    showToast('No shapes found in that SWF', 'error');
    return;
  }

  const byLabel = new Map(items.map((it) => [it.label, it]));
  const picked = await _pickItemsFromList(
    'Fast export — pick the shapes',
    items.map((it) => it.label),
    `${items.length} shape(s) in ${swfCount} SWF — exported exactly as they are in the SWF (original shapes and colours). Search by name, tick what you want.`,
    new Set()
  );
  if (!picked) return;

  const chosen = picked.map((l) => byLabel.get(l)).filter(Boolean);
  const multi = new Set(chosen.map((it) => it.swf)).size > 1;
  const outZip = new JSZip();
  const used = new Set();
  for (const it of chosen) {
    const folder = multi
      ? it.swf.replace(/^.*[\\/]/, '').replace(/\.swf$/i, '').replace(/[\\/:*?"<>|]+/g, '_') + '/'
      : '';
    let name = `${folder}${it.shapeId}.svg`;
    let n = 2;
    while (used.has(name)) name = `${folder}${it.shapeId}_${n++}.svg`;
    used.add(name);
    outZip.file(name, it.svg);
  }

  try {
    const blob = await outZip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 1 } });
    const srcName = (files.length === 1 ? files[0].name : 'swf-shapes').replace(/\.(zip|swf)$/i, '');
    const filename = promptFilename(`${srcName}-fast-export`, 'zip');
    if (!filename) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
    showToast(`Fast export: ${chosen.length} SVG(s), untouched`, 'info');
  } catch (e) {
    console.error(e);
    showToast('Could not build the fast export .zip', 'error');
  }
}

async function downloadSWFShapesBatchZip() {
  if (!_zipPreviewIsSWF || !Object.keys(_zipPreviewItemsByPath).length) {
    showToast('No SWF batch has been processed yet', 'error');
    return;
  }
  const wanted = Object.values(_zipPreviewItemsByPath)
    .filter((it) => it.svg && _swfShapeSelected[it.fullPath] !== false);
  if (!wanted.length) {
    showToast('No shapes are selected to export', 'error');
    return;
  }
  if (typeof JSZip === 'undefined') {
    showToast('JSZip could not be loaded (check your internet connection)', 'error');
    return;
  }

  const freshSvgs = await _reRenderSWFShapesFresh(wanted);

  const outZip = new JSZip();
  const usedNames = new Set();
  for (const it of wanted) {
    let base = it.fullPath.replace(/^.*\.swf#(\d+)$/i, '$1').replace(/[\\/]/g, '_');
    if (!/\.svg$/i.test(base)) base += '.svg';
    let name = base, n = 2;
    while (usedNames.has(name)) { name = base.replace(/\.svg$/i, `_${n++}.svg`); }
    usedNames.add(name);
    const svgOut = (freshSvgs && freshSvgs[it.fullPath]) || it.svg;
    outZip.file(name, svgOut);
  }

  outZip.generateAsync({ type: 'blob' }).then((blob) => {
    const base = (_pendingSWFShapesZipSourceName || 'swf-shapes').replace(/\.zip$/i, '').replace(/\.swf$/i, '') + '-changed-shapes';
    const filename = promptFilename(base, 'zip');
    if (!filename) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
  }).catch((e) => {
    console.error(e);
    showToast('Could not build the SWF shapes .zip', 'error');
  });
}

async function bulkExportSWFShapesToSWF() {
  if (!isDesktopApp()) {
    showToast('Export to SWF only works from the Azu Modification desktop app', 'error');
    return;
  }
  if (!_zipPreviewIsSWF || !Object.keys(_zipPreviewItemsByPath).length) {
    showToast('No SWF batch has been processed yet', 'error');
    return;
  }
  const wanted = Object.values(_zipPreviewItemsByPath)
    .filter((it) => it.svg && _swfShapeSelected[it.fullPath] !== false);
  if (!wanted.length) {
    showToast('No shapes are selected to export', 'error');
    return;
  }

  const freshSvgs = await _reRenderSWFShapesFresh(wanted);

  const shapes = [];
  for (const it of wanted) {
    const m = /#(\d+)$/.exec(it.fullPath);
    if (!m) continue;
    shapes.push({ characterId: Number(m[1]), svg: (freshSvgs && freshSvgs[it.fullPath]) || it.svg });
  }
  if (!shapes.length) {
    showToast('None of the selected shapes have a CharacterID to match against a target .swf', 'error');
    return;
  }

  let overlayShown = false;
  window.updateBulkExportProgress = (done, total) => {
    if (!overlayShown) {
      showProgressOverlay('Exporting to SWF…', `Shape ${done} of ${total}…`, true);
      overlayShown = true;
    }
    setProgressOverlayPercent(total ? (done / total) * 100 : 0);
    const subtitleEl = document.getElementById('progress-modal-subtitle');
    if (subtitleEl) subtitleEl.textContent = done >= total ? 'Finishing up…' : `Shape ${done} of ${total}…`;
  };

  try {
    const result = await window.pywebview.api.bulk_export_shapes_to_swf(shapes);
    if (result && result.message !== 'cancelled') {
      showToast(result.message, result.success ? 'info' : 'error');
    }
    // El SWF destino pudo ser el mismo que se estaba previsualizando y ahora cambio en disco.
    if (result && result.success) {
      if (_lastSWFPreviewFiles && !(await _swfFilesStillReadable(_lastSWFPreviewFiles))) _lastSWFPreviewFiles = null;
      if (_lastSpriteZipFile && !(await _swfFilesStillReadable([_lastSpriteZipFile]))) _lastSpriteZipFile = null;
    }
  } catch (e) {
    showToast(`Export to SWF failed: ${e.message || e}`, 'error');
  } finally {
    hideProgressOverlay();
    delete window.updateBulkExportProgress;
  }
}

function _applySpriteZoomTransform() {
  const layer = document.getElementById('sprite-zoom-layer');
  const levelEl = document.getElementById('sprite-zoom-level');
  const outBtn = document.getElementById('btn-sprite-zoom-out');
  const inBtn = document.getElementById('btn-sprite-zoom-in');
  const resetBtn = document.getElementById('btn-sprite-zoom-reset');
  if (layer) {
    layer.style.transform = `translate(${spritePanX}px, ${spritePanY}px) scale(${spriteZoom})`;
    layer.classList.toggle('is-zoomed', spriteZoom > 1);
  }
  if (levelEl) levelEl.textContent = `${Math.round(spriteZoom * 100)}%`;
  if (outBtn) outBtn.disabled = spriteZoom <= SPRITE_ZOOM_MIN;
  if (inBtn) inBtn.disabled = spriteZoom >= SPRITE_ZOOM_MAX;
  if (resetBtn) resetBtn.disabled = spriteZoom === 1 && spritePanX === 0 && spritePanY === 0;
}

function _resetSpriteZoom() {
  spriteZoom = 1;
  spritePanX = 0;
  spritePanY = 0;
  _applySpriteZoomTransform();
}

function _spriteZoomBy(factor) {
  const next = Math.min(SPRITE_ZOOM_MAX, Math.max(SPRITE_ZOOM_MIN, spriteZoom * factor));
  spriteZoom = next;
  if (spriteZoom === SPRITE_ZOOM_MIN) { spritePanX = 0; spritePanY = 0; }
  _applySpriteZoomTransform();
}

let _spriteDragWasPan = false;
function _spriteConsumeDragClick() {
  if (!_spriteDragWasPan) return false;
  _spriteDragWasPan = false;
  return true;
}

function _initSpriteZoom() {
  const previewEl = document.getElementById('sprite-preview');
  const layer = document.getElementById('sprite-zoom-layer');
  if (!previewEl || !layer) return;

  previewEl.addEventListener('wheel', (e) => {
    if (previewEl.classList.contains('is-empty')) return;
    e.preventDefault();
    _spriteZoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });

  previewEl.addEventListener('dblclick', () => _resetSpriteZoom());

  let dragging = false;
  let dragMoved = false;
  let dragPointerId = null;
  let startX = 0, startY = 0, startPanX = 0, startPanY = 0;
  const DRAG_THRESHOLD = 4;

  layer.addEventListener('pointerdown', (e) => {
    if (spriteZoom <= 1 || spriteMarkSkinMode) return;
    dragging = true;
    dragMoved = false;
    dragPointerId = e.pointerId;
    startX = e.clientX; startY = e.clientY;
    startPanX = spritePanX; startPanY = spritePanY;
    layer.classList.add('is-panning');
  });

  layer.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (!dragMoved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      dragMoved = true;
      layer.setPointerCapture(dragPointerId);
    }
    if (dragMoved) {
      spritePanX = startPanX + dx;
      spritePanY = startPanY + dy;
      _applySpriteZoomTransform();
    }
  });

  const endDrag = () => {
    if (dragging && dragMoved) _spriteDragWasPan = true;
    dragging = false;
    layer.classList.remove('is-panning');
  };
  layer.addEventListener('pointerup', endDrag);
  layer.addEventListener('pointercancel', endDrag);

  const zoomInBtn = document.getElementById('btn-sprite-zoom-in');
  const zoomOutBtn = document.getElementById('btn-sprite-zoom-out');
  const zoomResetBtn = document.getElementById('btn-sprite-zoom-reset');
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => _spriteZoomBy(1.25));
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => _spriteZoomBy(1 / 1.25));
  if (zoomResetBtn) zoomResetBtn.addEventListener('click', () => _resetSpriteZoom());

  _applySpriteZoomTransform();
}

function _setSpriteZoomControlsEnabled(enabled) {
  const outBtn = document.getElementById('btn-sprite-zoom-out');
  const inBtn = document.getElementById('btn-sprite-zoom-in');
  const resetBtn = document.getElementById('btn-sprite-zoom-reset');
  if (inBtn) inBtn.disabled = !enabled;
  if (!enabled) {
    if (outBtn) outBtn.disabled = true;
    if (resetBtn) resetBtn.disabled = true;
  }
}

function clearSprite() {
  _stopSpriteAnimation();
  _endZipManualEditSession();
  _zipManualEditFullPath = null;
  spriteColors = [];
  spriteBaseImageData = null;
  spriteLabelArray = null;
  spriteBlackMask = null;
  spriteBlackDilateCache = null;
  spriteFillLabelArray = null;
  spriteSkinMask = null;
  spriteIsSVG = false;
  spriteSVGShapes = [];
  spriteSVGLabelOf = null;
  spriteSVGExactMatchSet = new Set();
  spriteSVGGradientOf = null;
  spriteSVGSkinSet = null;
  _setMarkSkinMode(false);
  const canvas = document.getElementById('sprite-canvas');
  const svgEl = document.getElementById('sprite-svg');
  const emptyEl = document.getElementById('sprite-empty');
  const statusEl = document.getElementById('sprite-status');
  if (canvas) {
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    canvas.style.display = 'none';
  }
  if (svgEl) { svgEl.innerHTML = ''; svgEl.style.display = 'none'; }
  if (emptyEl) emptyEl.style.display = '';
  const previewEl = document.getElementById('sprite-preview');
  if (previewEl) previewEl.classList.add('is-empty');
  if (statusEl) statusEl.textContent = '';
  const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
  const clearBtn = document.getElementById('btn-sprite-clear');
  const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
  const copyPngBtn = document.getElementById('btn-sprite-copy-png');
  if (recolorBtn) recolorBtn.disabled = true;
  if (clearBtn) clearBtn.disabled = true;
  if (dlSvgBtn) { dlSvgBtn.disabled = true; dlSvgBtn.style.display = 'none'; }
  if (copyPngBtn) copyPngBtn.disabled = true;
  _setSpriteMarkSkinButtonsEnabled(false);
  _resetSpriteZoom();
  _setSpriteZoomControlsEnabled(false);
}

function _setSpriteMarkSkinButtonsEnabled(enabled) {
  const markBtn = document.getElementById('btn-sprite-mark-skin');
  const clearSkinBtn = document.getElementById('btn-sprite-clear-skin');
  if (markBtn) markBtn.disabled = !enabled;
  if (clearSkinBtn) clearSkinBtn.disabled = !enabled;
}

function _setMarkSkinMode(active) {
  spriteMarkSkinMode = active;
  const markBtn = document.getElementById('btn-sprite-mark-skin');
  if (markBtn) markBtn.classList.toggle('btn-primary', active);
}

function clearSkinMarks() {
  if (spriteIsSVG) {
    if (!spriteSVGSkinSet || spriteSVGSkinSet.size === 0) { showToast('No skin marks to clear', 'info'); return; }
    spriteSVGSkinSet.clear();
    renderSpriteSVGFromLabels();
  } else {
    if (!spriteSkinMask || !spriteSkinMask.some((v) => v)) { showToast('No skin marks to clear', 'info'); return; }
    spriteSkinMask.fill(0);
    renderSpriteFromLabels();
  }
  showToast('Skin marks cleared', 'info');
}

const TEMPLATE_COL_FRACTIONS = [0.35, 0.464, 0.578, 0.692, 0.806, 0.92];
const TEMPLATE_ROW_FRACTIONS = { Hair: 0.23, Body1: 0.344, Body2: 0.458, Special: 0.572, Cloth: 0.686, Weapon: 0.8 };

function _computeGridCellFractions() {
  const fractions = {};
  for (const col of GRID_COLUMNS) {
    const fy = TEMPLATE_ROW_FRACTIONS[col.id];
    if (fy === undefined) continue;
    GRID_ROWS.forEach((row, i) => {
      if (!gridCellsFor(col.id).has(row.suffix)) return;
      fractions[propName(col.id, row.suffix)] = [TEMPLATE_COL_FRACTIONS[i], fy];
    });
  }
  return fractions;
}

const TEMPLATE_CELL_FRACTIONS = _computeGridCellFractions();

function _sampleTemplateNeighborhood(data, w, h, cx, cy, radius = 3) {
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4;
      if (data[i + 3] < 200) continue;
      rSum += data[i]; gSum += data[i + 1]; bSum += data[i + 2]; count++;
    }
  }
  if (!count) return null;
  return (Math.round(rSum / count) << 16) | (Math.round(gSum / count) << 8) | Math.round(bSum / count);
}

function sampleTemplateImage(imageData, W, H) {
  const data = imageData.data;
  const result = {};
  for (const [prop, [fx, fy]] of Object.entries(TEMPLATE_CELL_FRACTIONS)) {
    const cx = Math.round(fx * W);
    const cy = Math.round(fy * H);
    const hexInt = _sampleTemplateNeighborhood(data, W, H, cx, cy, Math.max(2, Math.round(0.02 * Math.min(W, H))));
    if (hexInt !== null) result[prop] = hexInt;
  }
  return result;
}

let templateImageItem = null;

function initTemplateUI() {
  const fileInput = document.getElementById('template-file-input');
  const dropzone = document.getElementById('template-dropzone');
  if (!fileInput || !dropzone) return;

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) loadPaletteTemplateFile(fileInput.files[0]);
    fileInput.value = '';
  });

  bind('btn-template-map', mapFromTemplate);
  bind('btn-template-clear', clearPaletteTemplate);

  ['dragover', 'dragenter'].forEach(evt => dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  }));
  ['dragleave', 'drop'].forEach(evt => dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
  }));
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) loadPaletteTemplateFile(file);
  });
}

function loadPaletteTemplateFile(file) {
  if (!file) return;
  const name = (file.name || '').toLowerCase();
  const isSvg = name.endsWith('.svg') || file.type === 'image/svg+xml';
  const isSchemeFile = !isSvg && /\.(json|xml|ini|txt|palette|wcolor)$/.test(name);

  if (isSvg || isSchemeFile) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target.result || '');
      const locked = grid.getLockedColumns();
      try {
        if (isSvg || /<svg[\s>]/i.test(text)) {
          scheme.loadSVG(text, locked);
        } else if (name.endsWith('.json') || /^\s*[{[]/.test(text)) {
          scheme.loadJSON(text, locked);
        } else if (name.endsWith('.xml') || /<ColorSchemeType[\s>]/.test(text)) {
          scheme.loadXML(text, locked);
        } else if (/pushuint\s+\d+/.test(text) && /\bnewarray\b/.test(text)) {
          scheme.loadPcode(text, locked);
        } else {
          scheme.loadINI(text, locked);
        }
        clearSchemeSelections();
        refreshAll({ recordHistory: true });
        const fnameEl = document.getElementById('template-fname');
        if (fnameEl) fnameEl.textContent = file.name;
        const statusEl = document.getElementById('template-status');
        if (statusEl) statusEl.textContent = `Loaded "${file.name}".`;
        showToast(`Imported "${file.name}"`, 'info');
      } catch (err) {
        showToast(`Import failed: ${err.message}`, 'error');
      }
    };
    reader.onerror = () => showToast('Could not read file', 'error');
    reader.readAsText(file);
    return;
  }

  if (!file.type.startsWith('image/')) {
    showToast('Select a valid image file', 'error');
    return;
  }
  _readImageFile(file).then((img) => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const tctx = canvas.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(img, 0, 0);
    const imageData = tctx.getImageData(0, 0, canvas.width, canvas.height);
    templateImageItem = { imageData, width: canvas.width, height: canvas.height };

    const fnameEl = document.getElementById('template-fname');
    if (fnameEl) fnameEl.textContent = file.name;
    const mapBtn = document.getElementById('btn-template-map');
    const clearBtn = document.getElementById('btn-template-clear');
    if (mapBtn) mapBtn.disabled = false;
    if (clearBtn) clearBtn.disabled = false;
    const statusEl = document.getElementById('template-status');
    if (statusEl) statusEl.textContent = 'Template loaded — press "Map from template" to apply.';

    showToast('Palette template loaded', 'info');
  }).catch(() => showToast('Could not read the image', 'error'));
}

function mapFromTemplate() {
  if (!templateImageItem) {
    showToast('Upload a palette template first', 'error');
    return;
  }
  const { imageData, width, height } = templateImageItem;
  const sampled = sampleTemplateImage(imageData, width, height);
  const locked = grid.getLockedColumns();
  let applied = 0;
  for (const [prop, hexInt] of Object.entries(sampled)) {
    if (locked.has(getColumnFromProp(prop))) continue;
    scheme[prop] = hexInt;
    applied++;
  }
  clearSchemeSelections();
  refreshAll({ recordHistory: true });

  const totalSlots = Object.keys(TEMPLATE_CELL_FRACTIONS).length;
  const statusEl = document.getElementById('template-status');
  if (statusEl) statusEl.textContent = `Template mapped: ${applied}/${totalSlots} colours applied.`;
  showToast('Palette loaded from the template', 'info');
}

function clearPaletteTemplate() {
  templateImageItem = null;
  const fnameEl = document.getElementById('template-fname');
  if (fnameEl) fnameEl.textContent = '';
  const statusEl = document.getElementById('template-status');
  if (statusEl) statusEl.textContent = '';
  const mapBtn = document.getElementById('btn-template-map');
  const clearBtn = document.getElementById('btn-template-clear');
  if (mapBtn) mapBtn.disabled = true;
  if (clearBtn) clearBtn.disabled = true;
  const fileInput = document.getElementById('template-file-input');
  if (fileInput) fileInput.value = '';
}

function _colorFromHexState(hex, prop) {
  const idx = COLOR_PROPS.indexOf(prop);
  if (idx === -1) return '#000000';
  const v = (hex || '').slice(idx * 6, idx * 6 + 6);
  return /^[0-9A-Fa-f]{6}$/.test(v) ? ('#' + v) : '#000000';
}

function _miniGridHtmlFromHex(hex) {
  const cells = [];
  for (const col of GRID_COLUMNS) {
    for (const row of GRID_ROWS) {
      if (gridCellsFor(col.id).has(row.suffix)) {
        cells.push(`<span class="history-mini-cell" style="background-color:${_colorFromHexState(hex, propName(col.id, row.suffix))}"></span>`);
      } else {
        cells.push('<span class="history-mini-cell empty"></span>');
      }
    }
  }
  return `<span class="history-mini">${cells.join('')}</span>`;
}

function _buildHistoryMiniGrid(hex) {
  const mini = document.createElement('div');
  mini.className = 'history-mini';

  for (const col of GRID_COLUMNS) {
    for (const row of GRID_ROWS) {
      const cell = document.createElement('span');
      cell.className = 'history-mini-cell';
      if (gridCellsFor(col.id).has(row.suffix)) {
        cell.style.backgroundColor = _colorFromHexState(hex, propName(col.id, row.suffix));
      } else {
        cell.classList.add('empty');
      }
      mini.appendChild(cell);
    }
  }

  return mini;
}

function _clearHistoryDebounce() {
  if (!historyDebounceTimer) return;
  clearTimeout(historyDebounceTimer);
  historyDebounceTimer = 0;
}

function _pushHistoryDebounced() {
  _clearHistoryDebounce();
  historyDebounceTimer = setTimeout(() => {
    historyDebounceTimer = 0;
    pushHistoryState();
  }, HISTORY_DEBOUNCE_MS);
}

function updateHistoryControls() {
  if (undoBtn) undoBtn.disabled = historyIndex <= 0;
  if (redoBtn) redoBtn.disabled = historyIndex < 0 || historyIndex >= historyStates.length - 1;
  if (historyDeleteBtn) historyDeleteBtn.disabled = historyIndex < 0 || historyStates.length <= 1;
}

function renderHistoryTimeline() {
  if (!historyStripEl) return;
  historyStripEl.innerHTML = '';

  for (let i = 0; i < historyStates.length; i++) {
    const stateBtn = document.createElement('button');
    stateBtn.type = 'button';
    stateBtn.className = 'history-state' + (i === historyIndex ? ' active' : '');
    stateBtn.setAttribute('role', 'listitem');
    stateBtn.title = `State ${i + 1} of ${historyStates.length}`;
    stateBtn.appendChild(_buildHistoryMiniGrid(historyStates[i]));
    stateBtn.addEventListener('click', () => setHistoryIndex(i));
    historyStripEl.appendChild(stateBtn);
  }

  const active = historyStripEl.querySelector('.history-state.active');
  if (historyIndex === 0) {
    historyStripEl.scrollLeft = 0;
  } else if (historyIndex === historyStates.length - 1) {
    historyStripEl.scrollLeft = historyStripEl.scrollWidth;
  } else if (active) {
    active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  updateHistoryControls();
}

function pushHistoryState() {
  const hex = scheme.toHexString();
  if (historyIndex >= 0 && historyStates[historyIndex] === hex) {
    renderHistoryTimeline();
    return;
  }

  if (historyIndex < historyStates.length - 1) {
    historyStates = historyStates.slice(0, historyIndex + 1);
  }

  historyStates.push(hex);
  historyIndex = historyStates.length - 1;

  if (historyStates.length > HISTORY_MAX_STATES) {
    const overflow = historyStates.length - HISTORY_MAX_STATES;
    historyStates.splice(0, overflow);
    historyIndex = Math.max(0, historyIndex - overflow);
  }

  renderHistoryTimeline();
}

function setHistoryIndex(nextIndex) {
  if (nextIndex < 0 || nextIndex >= historyStates.length || nextIndex === historyIndex) return;
  try {
    _clearHistoryDebounce();
    historyIndex = nextIndex;
    scheme.loadHexString(historyStates[historyIndex]);
    refreshAll();
    renderHistoryTimeline();
  } catch (e) {
    showToast('Failed to restore history state', 'error');
  }
}

function undoHistory() {
  if (historyIndex <= 0) return;
  _clearHistoryDebounce();
  setHistoryIndex(historyIndex - 1);
}

function redoHistory() {
  if (historyIndex < 0 || historyIndex >= historyStates.length - 1) return;
  _clearHistoryDebounce();
  setHistoryIndex(historyIndex + 1);
}

function deleteHistoryState(index = historyIndex) {
  if (index < 0 || index >= historyStates.length) return;
  if (historyStates.length <= 1) {
    showToast('Cannot delete the only history state', 'error');
    return;
  }

  _clearHistoryDebounce();
  historyStates.splice(index, 1);

  if (index < historyIndex) {
    historyIndex -= 1;
  } else if (index === historyIndex) {
    historyIndex = Math.min(historyIndex, historyStates.length - 1);
  }

  try {
    scheme.loadHexString(historyStates[historyIndex]);
    refreshAll();
  } catch (e) {
    showToast('Failed to restore history state', 'error');
  }
  renderHistoryTimeline();
  showToast('History state deleted', 'info');
}

function refreshAll({ recordHistory = false, debounceHistory = false } = {}) {
  grid.updateFromScheme(scheme);
  renderSpriteFromLabels();
  editor.setValue(format === 'xml' ? scheme.generateXML(activeColorProps()) : scheme.generateINI(activeColorProps()));
  const prop = grid.getActiveProp();
  if (prop) picker.setColor(scheme[prop]);
  if (recordHistory) {
    if (debounceHistory) _pushHistoryDebounced();
    else {
      _clearHistoryDebounce();
      pushHistoryState();
    }
  }
  else updateHistoryControls();
}

let tabs = [];
let activeTabId = null;
let _tabCounter = 0;

function _newTabId() { return 'tab-' + (++_tabCounter); }

function captureTabState() {
  return {
    format, scheme,
    historyStates, historyIndex,
    swapSelectionFirstCol, cellSwapSelectionFirstProp, clipboardColour, gradientSelectionFirstProp,
    activeSpriteType,
    spriteColors, spriteBaseImageData, spriteLabelArray, spriteBlackMask, spriteBlackDilateCache,
    spriteFillLabelArray, spriteSkinMask,
    spriteFrames, spriteFrameIndex, spriteAnimFPS, spriteAnimWasPlaying: spriteAnimPlaying,
    spriteIsSVG, spriteSVGShapes, spriteSVGLabelOf, spriteSVGExactMatchSet, spriteSVGGradientOf, spriteSVGSkinSet, spriteSVGExactCount,
    spriteSVGChildNodes: spriteIsSVG ? Array.from(document.getElementById('sprite-svg')?.childNodes || []) : null,
    spriteSVGViewBox: spriteIsSVG ? document.getElementById('sprite-svg')?.getAttribute('viewBox') : null,
    spriteZoom, spritePanX, spritePanY,
    lastSpriteColorsAnalysis: _lastSpriteColorsAnalysis,
    templateImageItem,
    templateFname: document.getElementById('template-fname')?.textContent || '',
  };
}

function makeBlankTabState() {
  const s = new ColorSchemeType();
  const seed = SEED_PALETTES_BY_TYPE['color'] || getActiveSeedColors();
  if (seed) for (const p of COLOR_PROPS) s[p] = seed[p];
  return {
    format: 'xml', scheme: s,
    historyStates: [s.toHexString()], historyIndex: 0,
    swapSelectionFirstCol: null, cellSwapSelectionFirstProp: null, clipboardColour: null, gradientSelectionFirstProp: null,
    activeSpriteType: 'color',
    spriteColors: [], spriteBaseImageData: null, spriteLabelArray: null, spriteBlackMask: null, spriteBlackDilateCache: null,
    spriteFillLabelArray: null, spriteSkinMask: null,
    spriteFrames: [], spriteFrameIndex: 0, spriteAnimFPS: 8, spriteAnimWasPlaying: false,
    spriteIsSVG: false, spriteSVGShapes: [], spriteSVGLabelOf: null, spriteSVGExactMatchSet: new Set(), spriteSVGGradientOf: null, spriteSVGSkinSet: null, spriteSVGExactCount: 0,
    spriteSVGChildNodes: null, spriteSVGViewBox: null,
    spriteZoom: 1, spritePanX: 0, spritePanY: 0,
    lastSpriteColorsAnalysis: [],
    templateImageItem: null,
    templateFname: '',
  };
}

function applyTabState(state) {
  format = state.format;
  scheme = state.scheme;
  historyStates = state.historyStates;
  historyIndex = state.historyIndex;
  _clearHistoryDebounce();
  swapSelectionFirstCol = state.swapSelectionFirstCol;
  cellSwapSelectionFirstProp = state.cellSwapSelectionFirstProp;
  clipboardColour = state.clipboardColour;
  gradientSelectionFirstProp = state.gradientSelectionFirstProp;
  clearSchemeSelections();

  activeSpriteType = state.activeSpriteType;
  if (grid) grid.rebuild();
  syncSpriteTypeSelectors();

  const _targetHasSprite = state.spriteIsSVG
    ? (state.spriteSVGShapes || []).length > 0
    : !!state.spriteBaseImageData;
  if (!_targetHasSprite) clearSprite();
  else _setMarkSkinMode(false);
  spriteColors = state.spriteColors;
  spriteBaseImageData = state.spriteBaseImageData;
  spriteLabelArray = state.spriteLabelArray;
  spriteBlackMask = state.spriteBlackMask;
  spriteBlackDilateCache = state.spriteBlackDilateCache;
  spriteFillLabelArray = state.spriteFillLabelArray;
  spriteSkinMask = state.spriteSkinMask;
  spriteFrames = state.spriteFrames || [];
  spriteFrameIndex = state.spriteFrameIndex || 0;
  spriteAnimFPS = state.spriteAnimFPS || 8;
  const animFpsSel = document.getElementById('sprite-anim-fps');
  if (animFpsSel) animFpsSel.value = String(spriteAnimFPS);
  spriteIsSVG = state.spriteIsSVG;
  spriteSVGShapes = state.spriteSVGShapes;
  spriteSVGLabelOf = state.spriteSVGLabelOf;
  spriteSVGExactMatchSet = state.spriteSVGExactMatchSet || new Set();
  spriteSVGGradientOf = state.spriteSVGGradientOf;
  spriteSVGSkinSet = state.spriteSVGSkinSet;
  spriteSVGExactCount = state.spriteSVGExactCount;
  spriteZoom = state.spriteZoom;
  spritePanX = state.spritePanX;
  spritePanY = state.spritePanY;
  _lastSpriteColorsAnalysis = state.lastSpriteColorsAnalysis;
  templateImageItem = state.templateImageItem;

  const hasSprite = spriteIsSVG ? spriteSVGShapes.length > 0 : !!spriteBaseImageData;
  if (hasSprite) {
    const previewEl = document.getElementById('sprite-preview');
    const canvas = document.getElementById('sprite-canvas');
    const svgEl = document.getElementById('sprite-svg');
    const emptyEl = document.getElementById('sprite-empty');
    if (previewEl) previewEl.classList.remove('is-empty');
    if (emptyEl) emptyEl.style.display = 'none';
    if (spriteIsSVG) {
      if (svgEl && state.spriteSVGChildNodes) {
        while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
        for (const node of state.spriteSVGChildNodes) svgEl.appendChild(node);
        if (state.spriteSVGViewBox) svgEl.setAttribute('viewBox', state.spriteSVGViewBox);
      }
      if (svgEl) svgEl.style.display = 'block';
      if (canvas) canvas.style.display = 'none';
    } else {
      if (canvas) canvas.style.display = 'block';
      if (svgEl) svgEl.style.display = 'none';
    }
    const recolorBtn = document.getElementById('btn-sprite-recolor-upload');
    const clearBtn = document.getElementById('btn-sprite-clear');
    const dlSvgBtn = document.getElementById('btn-sprite-download-svg');
    const copyPngBtn = document.getElementById('btn-sprite-copy-png');
    if (recolorBtn) recolorBtn.disabled = spriteIsSVG ? spriteSVGShapes.length === 0 : !spriteLabelArray;
    if (clearBtn) clearBtn.disabled = false;
    if (dlSvgBtn) { dlSvgBtn.style.display = spriteIsSVG ? '' : 'none'; dlSvgBtn.disabled = !spriteIsSVG || spriteSVGShapes.length === 0; }
    if (copyPngBtn) copyPngBtn.disabled = false;
    _setSpriteMarkSkinButtonsEnabled(true);
    _setSpriteZoomControlsEnabled(true);
    if (spriteFrames.length > 1) {
      _setSpriteAnimControlsVisible(true);
      const frameEl = document.getElementById('sprite-anim-frame');
      if (frameEl) frameEl.textContent = `${spriteFrameIndex + 1}/${spriteFrames.length}`;
      _updateSpriteAnimPlayButton();
      if (state.spriteAnimWasPlaying) _startSpriteAnimation();
      else renderSpriteFromLabels();
    } else {
      _setSpriteAnimControlsVisible(false);
      renderSpriteFromLabels();
    }
  }
  _applySpriteZoomTransform();

  const mapBtn = document.getElementById('btn-template-map');
  const clearTplBtn = document.getElementById('btn-template-clear');
  if (mapBtn) mapBtn.disabled = !templateImageItem;
  if (clearTplBtn) clearTplBtn.disabled = !templateImageItem;
  const fnameEl = document.getElementById('template-fname');
  if (fnameEl) fnameEl.textContent = state.templateFname || '';

  refreshAll();
  renderHistoryTimeline();
}

function initTabsUI() {
  const firstId = _newTabId();
  tabs = [{ id: firstId, name: 'Tab 1', state: captureTabState() }];
  activeTabId = firstId;
  renderTabsBar();
}

function renderTabsBar() {
  const bar = document.getElementById('tabs-bar');
  if (!bar) return;
  bar.innerHTML = '';

  tabs.forEach((tab) => {
    const el = document.createElement('div');
    el.className = 'app-tab' + (tab.id === activeTabId ? ' active' : '');
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', tab.id === activeTabId ? 'true' : 'false');
    el.title = tab.name;

    const nameEl = document.createElement('span');
    nameEl.className = 'app-tab-name';
    nameEl.textContent = tab.name;
    nameEl.addEventListener('dblclick', (e) => { e.stopPropagation(); renameTab(tab.id); });
    el.appendChild(nameEl);

    if (tabs.length > 1) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'app-tab-close';
      closeBtn.setAttribute('aria-label', `Close ${tab.name}`);
      closeBtn.textContent = '\u00d7';
      closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeTab(tab.id); });
      el.appendChild(closeBtn);
    }

    el.addEventListener('click', () => switchTab(tab.id));
    bar.appendChild(el);
  });

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'app-tab-add';
  addBtn.setAttribute('aria-label', 'New tab');
  addBtn.title = 'New tab (independent colours, sprite, and signature)';
  addBtn.textContent = '+';
  addBtn.addEventListener('click', () => addTab());
  bar.appendChild(addBtn);
}

function switchTab(id) {
  if (id === activeTabId) return;
  _pauseSpriteAnimation();
  const current = tabs.find((t) => t.id === activeTabId);
  if (current) current.state = captureTabState();
  const target = tabs.find((t) => t.id === id);
  if (!target) return;
  activeTabId = id;
  applyTabState(target.state);
  renderTabsBar();
}

function addTab() {
  _pauseSpriteAnimation();
  const current = tabs.find((t) => t.id === activeTabId);
  if (current) current.state = captureTabState();
  const id = _newTabId();
  const tab = { id, name: `Tab ${tabs.length + 1}`, state: makeBlankTabState() };
  tabs.push(tab);
  activeTabId = id;
  applyTabState(tab.state);
  renderTabsBar();
  showToast('New tab created', 'info');
}

function closeTab(id) {
  if (tabs.length <= 1) return;
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const wasActive = id === activeTabId;
  tabs.splice(idx, 1);
  if (wasActive) {
    const next = tabs[Math.max(0, idx - 1)];
    activeTabId = next.id;
    applyTabState(next.state);
  }
  renderTabsBar();
}

function renameTab(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  const name = prompt('Tab name:', tab.name);
  if (name && name.trim()) {
    tab.name = name.trim().slice(0, 24);
    renderTabsBar();
  }
}

function applyTheme(t) {
  theme = t;
  document.documentElement.dataset.theme = t;
  localStorage.setItem('theme', t);

  const darkToggle = document.getElementById('customize-dark-toggle');
  if (darkToggle) darkToggle.checked = (t === 'dark');
  if (editor) editor.setTheme(t);
  if (picker) picker.setTheme(t);
}

// "Reduced effects": toggles body.fx-less (styles.css) to tone down glow, neon line, shadows and looping animations.
function applyFxLess(on) {
  document.body.classList.toggle('fx-less', !!on);
  document.documentElement.classList.toggle('fx-less', !!on); // activa el bloque "reduced-effects" al final de styles.css
  const cb = document.getElementById('customize-fxless-toggle');
  if (cb) cb.checked = !!on;
}

function applyCustomBackground(dataUrl) {
  const preview = document.getElementById('customize-bg-preview');
  if (dataUrl) {
    document.documentElement.style.setProperty('--custom-bg-image', `url("${dataUrl}")`);
    document.body.classList.add('has-custom-bg');
    if (preview) preview.style.backgroundImage = `url("${dataUrl}")`;
  } else {
    document.documentElement.style.removeProperty('--custom-bg-image');
    document.body.classList.remove('has-custom-bg');
    if (preview) preview.style.backgroundImage = 'none';
  }
}

function saveCustomBackground(dataUrl) {
  try {
    if (dataUrl) localStorage.setItem(CUSTOM_BG_LS_KEY, dataUrl);
    else localStorage.removeItem(CUSTOM_BG_LS_KEY);
  } catch (e) {
    showToast("Couldn't save that image (too large for storage)", 'error');
  }
}

function applyCustomTextColor(hex) {
  const colorInput = document.getElementById('customize-text-color');
  if (hex) {
    document.documentElement.style.setProperty('--text', hex);
    document.documentElement.style.setProperty('--text-1', hex);
    if (colorInput) colorInput.value = hex;
  } else {
    document.documentElement.style.removeProperty('--text');
    document.documentElement.style.removeProperty('--text-1');
  }
}

function saveCustomTextColor(hex) {
  if (hex) localStorage.setItem(CUSTOM_TEXT_LS_KEY, hex);
  else localStorage.removeItem(CUSTOM_TEXT_LS_KEY);
}

// Second text colour: drives the 2-colour gradient of the UI effects (--text-2 in styles.css).
// Both colours are always applied (colour 2 falls back to TEXT2_DEFAULT_HEX).
const TEXT2_DEFAULT_HEX = '#4aa8ff';

function setupTextColor2Control() {
  const first = document.getElementById('customize-text-color');
  let input = document.getElementById('customize-text-color-2');
  if (!input) {
    if (!first) return;
    input = document.createElement('input');
    input.type = 'color';
    input.id = 'customize-text-color-2';
    input.value = TEXT2_DEFAULT_HEX;
    input.title = 'Colour 2';
    input.setAttribute('aria-label', 'Text colour 2');
    first.insertAdjacentElement('afterend', input);
  }
  if (input.dataset.bound) return;
  input.dataset.bound = '1';
  input.addEventListener('input', (e) => {
    applyCustomTextColor2(e.target.value);
    saveCustomTextColor2(e.target.value);
  });
}

function applyCustomTextColor2(hex) {
  const value = hex || TEXT2_DEFAULT_HEX;
  const colorInput = document.getElementById('customize-text-color-2');
  document.documentElement.style.setProperty('--text-2', value);
  if (colorInput) colorInput.value = value;
}

function saveCustomTextColor2(hex) {
  if (hex) localStorage.setItem(CUSTOM_TEXT2_LS_KEY, hex);
  else localStorage.removeItem(CUSTOM_TEXT2_LS_KEY);
}

function applyCustomFont(stack) {
  const select = document.getElementById('customize-font-select');
  if (stack) {
    document.documentElement.style.setProperty('--app-font', stack);
    if (select) select.value = stack;
  } else {
    document.documentElement.style.removeProperty('--app-font');
    if (select) select.value = '';
  }
}

function saveCustomFont(stack) {
  if (stack) localStorage.setItem(CUSTOM_FONT_LS_KEY, stack);
  else localStorage.removeItem(CUSTOM_FONT_LS_KEY);
}

function openCustomizeModal() {
  document.getElementById('customize-modal').classList.add('open');
}

function closeCustomizeModal() {
  document.getElementById('customize-modal').classList.remove('open');
}

async function loadGameSchemes() {
  try {
    const data = window.GAME_SCHEMES_DATA;
    if (!data) throw new Error('data/game-schemes.js no se cargo');
    Object.assign(stringTable, data.strings);

    for (const [name, id, displayKey, orderId, teamColor, hex] of data.schemes) {
      const gs = new GameColorSchemeType();
      gs.ColorSchemeName = name;
      gs.ColorSchemeID = id;
      gs.DisplayNameKey = displayKey;
      gs.OrderID = orderId;
      gs.TeamColor = teamColor;
      gs.loadHexString(hex);
      gameSchemes.push(gs);
    }

    const PUSHBYTE_ORDER = {
      Blue: 1, Yellow: 2, Green: 3, Brown: 4, Purple: 5, Orange: 6, Cyan: 7,
      Sunset: 8, Grey: 9, Pink: 10, Red: 11, Valhallentines: 12,
      Valhallentines2: 13, StPaddy: 14, StPaddy2: 15, Spring: 16,
      GameFuel: 18, '100Mil': 19, Bifrost: 20, ArtDeco: 21, Summer: 23,
      Summer2: 24, HomeTeam: 25, HomeTeamReunion: 26, Brawlhalloween: 27,
      Brawlhalloween2: 28, Anniversary: 29, Holiday: 30, HolidayJolly: 31,
      BattlePass01: 32, BattlePass02: 33, BattlePass03: 34, OEL1: 35,
      Space: 36, BP6: 37, BP7: 38, BP8: 39, BP9: 40, BP10: 41, BP11: 42,
      BP12: 43, Dragonfire: 44, StainedGlass: 45, White: 46, Black: 47,
      Ranked: 48, Ranked2: 49, Crystalforged: 50, EsportDigital: 51,
      CMYK: 52, Blacklight: 53, CommunityColors: 54, CommunityColors2: 55,
      CommunityColors3: 56,
      Esport: 57, EsportRed: 58, EsportElectric: 59, EsportPink: 60,
      EsportHelios: 61, EsportSeafoam: 62, EsportV7: 63, Guild: 64,
    };
    const pushbyteOf = (g) => PUSHBYTE_ORDER[g.ColorSchemeName] ?? (1000 + g.OrderID);
    const standard = gameSchemes.filter(g => g.TeamColor === 0);
    const team     = gameSchemes.filter(g => g.TeamColor > 0);
    standard.sort((a, b) => pushbyteOf(a) - pushbyteOf(b));
    team.sort((a, b) => a.ColorSchemeID - b.ColorSchemeID);

    const mapItems = (arr) => arr.map(gs => ({
      value: gs.DisplayNameKey,
      label: stringTable[gs.DisplayNameKey] || gs.DisplayNameKey.replace(/ColorSchemeType_|_DisplayName/g, ' ').trim(),
      iconHtml: _miniGridHtmlFromHex(gs.toHexString()),
    }));
    gameDD.setItems([
      { label: 'Standard Colour Schemes', items: mapItems(standard) },
      ...(team.length ? [{ label: 'Team Colour Schemes', items: mapItems(team) }] : []),
    ]);
  } catch (err) {
    showToast('Failed to load game colour schemes', 'error');
    console.error(err);
  }
}

function randomise() {
  clearSchemeSelections();
  const locked = grid.getLockedColumns();
  for (const col of GRID_COLUMNS) {
    if (locked.has(col.id)) continue;
    const baseProp = propName(col.id, '');
    scheme[baseProp] = randomColour();
    for (const suffix of gridCellsFor(col.id)) {
      if (suffix === '') continue;
      const shade = SHADE_MAP[suffix];
      scheme[propName(col.id, suffix)] = shadeColour(scheme[baseProp], shade);
    }
  }
  refreshAll({ recordHistory: true });
  showToast('Randomised colours', 'info');
}

function autoShade() {
  const colId = _requireSelectedColId();
  if (!colId) return;

  const activeProp = grid.getActiveProp();
  const seedSuffix = activeProp ? getShadeFromProp(activeProp) : '';
  const seedShade = SHADE_MAP[seedSuffix] ?? 0;
  const seedColour = scheme[propName(colId, seedSuffix)] ?? scheme[propName(colId, '')];

  const seedHsv = rgbToHsv((seedColour >> 16) & 0xFF, (seedColour >> 8) & 0xFF, seedColour & 0xFF);
  const valMul = [0.5, Math.SQRT2 / 2, 1, Math.SQRT2, 2].map(_scaleShadeMul);
  const seedMul = (seedShade === 3) ? 1 : valMul[seedShade + 2];
  const impliedBaseV = Math.min(seedMul ? seedHsv[2] / seedMul : seedHsv[2], 255);
  const [ibR, ibG, ibB] = hsvToRgb(seedHsv[0], seedHsv[1], impliedBaseV);
  const impliedBase = (ibR << 16) | (ibG << 8) | ibB;

  clearSchemeSelections();
  for (const suffix of gridCellsFor(colId)) {
    if (suffix === seedSuffix) continue;
    scheme[propName(colId, suffix)] = shadeColour(impliedBase, SHADE_MAP[suffix]);
  }
  refreshAll({ recordHistory: true });
  const seedLabel = GRID_ROWS.find(r => r.suffix === seedSuffix)?.label || 'Base';
  showToast(`Auto-shaded from ${seedLabel.replace('\u00A0', ' ')} — ${_columnLabel(colId).replace('\u00A0', ' ')}`, 'info');
}

function smartShadeColour(colour, shade, refHue) {
  if (shade === 0) return colour;
  const hsv = rgbToHsv((colour >> 16) & 0xFF, (colour >> 8) & 0xFF, colour & 0xFF);
  const MIN_SAT = 55;
  const isNeutral = hsv[1] < 8;

  if (shade === 3) {
    if (isNeutral) {
      const [s2, v2] = clampToShadeBand(3, 0, Math.max(hsv[2], 128));
      const rgb = hsvToRgb(0, s2, v2);
      return (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) ? BLACK_FALLBACK : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
    }
    const accHue = (refHue + Math.floor(Math.random() * 60) - 30 + 360) % 360;
    let [accS, accV] = clampToShadeBand(3, Math.max(hsv[1], 200), Math.max(hsv[2], 160));
    const [r, g, b] = hsvToRgb(accHue, accS, accV);
    return (r === 0 && g === 0 && b === 0) ? BLACK_FALLBACK : (r << 16) | (g << 8) | b;
  }

  const satMul = [2, Math.SQRT2, 1, Math.SQRT2 / 2, 0.5].map(_scaleShadeMul);
  const valMul = [0.5, Math.SQRT2 / 2, 1, Math.SQRT2, 2].map(_scaleShadeMul);
  let h = (hsv[0] > 180 || hsv[0] === 0) ? (hsv[0] - 3 * shade) % 360 : (hsv[0] + 3 * shade) % 360;
  let s = hsv[1] * satMul[shade + 2];
  let v = Math.min(hsv[2] * valMul[shade + 2], 255);
  if (h < 0) h += 360;
  s = Math.min(s, 255);

  if (isNeutral) {
    s = 0;
    const band = SHADE_BANDS[SUFFIX_BY_SHADE[shade]];
    if (band) {
      if (band.valMax !== undefined) v = Math.min(v, band.valMax);
      if (band.valMin !== undefined) v = Math.max(v, band.valMin);
    }
  } else {
    if (s < MIN_SAT) {
      h = refHue;
      s = MIN_SAT;
    }
    [s, v] = clampToShadeBand(shade, s, v);
  }

  const rgb = hsvToRgb(h, s, v);
  return (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) ? BLACK_FALLBACK : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
}

function _dominantSpriteHue() {
  if (!spriteColors.length) return null;
  let best = null;
  for (const c of spriteColors) {
    const [h, s] = rgbToHsv(c.r, c.g, c.b);
    if (s < 40) continue;
    if (!best || c.count > best.count) best = { h, count: c.count };
  }
  return best ? best.h : null;
}

function _paletteDominantHue(excludeColId) {
  let sinSum = 0, cosSum = 0, wSum = 0;
  for (const col of GRID_COLUMNS) {
    if (col.id === excludeColId) continue;
    const base = scheme[propName(col.id, '')];
    const [h, s] = rgbToHsv((base >> 16) & 0xFF, (base >> 8) & 0xFF, base & 0xFF);
    if (s < 40) continue;
    sinSum += Math.sin(h * Math.PI / 180) * s;
    cosSum += Math.cos(h * Math.PI / 180) * s;
    wSum += s;
  }
  if (wSum === 0) return null;
  return ((Math.atan2(sinSum, cosSum) * 180 / Math.PI) + 360) % 360;
}

function smartFillRow(colId, seedColour) {
  const [seedHue, seedSat] = rgbToHsv((seedColour >> 16) & 0xFF, (seedColour >> 8) & 0xFF, seedColour & 0xFF);
  const SAT_THRESHOLD = 40;
  const refHue = seedSat >= SAT_THRESHOLD
    ? seedHue
    : (_dominantSpriteHue() ?? _paletteDominantHue(colId) ?? seedHue);

  clearSchemeSelections();
  scheme[propName(colId, '')] = seedColour;
  for (const suffix of gridCellsFor(colId)) {
    if (suffix === '') continue;
    scheme[propName(colId, suffix)] = smartShadeColour(seedColour, SHADE_MAP[suffix], refHue);
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  showToast(`Fila "${col ? col.label.replace('\u00A0', ' ') : colId}" coloreada en degradado`, 'info');
}

function metallicShadeColour(seedColour, shade, refHue) {
  if (shade === 0) return seedColour;
  const hsv = rgbToHsv((seedColour >> 16) & 0xFF, (seedColour >> 8) & 0xFF, seedColour & 0xFF);
  const isNeutral = hsv[1] < 8;
  const hue = isNeutral ? 0 : refHue;

  if (shade === 3) {
    if (isNeutral) {
      const [s2, v2] = clampToShadeBand(3, 0, 255);
      const rgb = hsvToRgb(0, s2, v2);
      return (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) ? BLACK_FALLBACK : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
    }
    let [accS, accV] = clampToShadeBand(3, Math.max(hsv[1], 220), 255);
    const [r, g, b] = hsvToRgb(refHue, accS, accV);
    return (r === 0 && g === 0 && b === 0) ? BLACK_FALLBACK : (r << 16) | (g << 8) | b;
  }

  const metalSatMul = [1.3, 1.05, 1, 0.35, 0.08].map(_scaleShadeMul);
  const metalValMul = [0.35, 0.7, 1, 1.55, 2.3].map(_scaleShadeMul);
  const idx = shade + 2;
  let s = isNeutral ? 0 : Math.min(hsv[1] * metalSatMul[idx], 255);
  let v = Math.min(hsv[2] * metalValMul[idx], 255);
  if (isNeutral) {
    const band = SHADE_BANDS[SUFFIX_BY_SHADE[shade]];
    if (band) {
      if (band.valMax !== undefined) v = Math.min(v, band.valMax);
      if (band.valMin !== undefined) v = Math.max(v, band.valMin);
    }
  } else {
    [s, v] = clampToShadeBand(shade, s, v);
  }

  const rgb = hsvToRgb(hue, s, v);
  return (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) ? BLACK_FALLBACK : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
}

function metallicFillRow(colId, seedColour) {
  const [refHue] = rgbToHsv((seedColour >> 16) & 0xFF, (seedColour >> 8) & 0xFF, seedColour & 0xFF);

  clearSchemeSelections();
  scheme[propName(colId, '')] = seedColour;
  for (const suffix of gridCellsFor(colId)) {
    if (suffix === '') continue;
    scheme[propName(colId, suffix)] = metallicShadeColour(seedColour, SHADE_MAP[suffix], refHue);
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  showToast(`Fila "${col ? col.label.replace('\u00A0', ' ') : colId}" in metallic`, 'info');
}

const TINT_SAT_TARGET = { VL: 40, Lt: 110, '': 140, Dk: 150, VD: 180, Acc: 225 };
function tintColumnHue(colId, targetHue) {
  clearSchemeSelections();
  for (const suffix of gridCellsFor(colId)) {
    const prop = propName(colId, suffix);
    const c = scheme[prop];
    const hsv = rgbToHsv((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF);
    let s = TINT_SAT_TARGET[suffix] ?? 140;
    let v = hsv[2];
    [s, v] = clampToShadeBand(SHADE_MAP[suffix], s, v);
    const rgb = hsvToRgb(targetHue, s, v);
    scheme[prop] = (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0)
      ? BLACK_FALLBACK
      : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  showToast(`Tinted "${col ? col.label.replace('\u00A0', ' ') : colId}" row`, 'info');
}

function shiftColumnHue(colId, deltaH) {
  clearSchemeSelections();
  for (const suffix of gridCellsFor(colId)) {
    const prop = propName(colId, suffix);
    const c = scheme[prop];
    const hsv = rgbToHsv((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF);
    let h = (hsv[0] + deltaH) % 360;
    if (h < 0) h += 360;
    let [s, v] = clampToShadeBand(SHADE_MAP[suffix], hsv[1], hsv[2]);
    const rgb = hsvToRgb(h, s, v);
    scheme[prop] = (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0)
      ? BLACK_FALLBACK
      : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  showToast(`Shifted "${col ? col.label.replace('\u00A0', ' ') : colId}" row hue ${deltaH > 0 ? '+' : ''}${deltaH}°`, 'info');
}

function darkenColumn(colId, deltaV) {
  clearSchemeSelections();
  const scaledDeltaV = deltaV * shadeIntensity * 2.55;
  for (const suffix of gridCellsFor(colId)) {
    const prop = propName(colId, suffix);
    const c = scheme[prop];
    const hsv = rgbToHsv((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF);
    const v = Math.max(0, Math.min(255, hsv[2] + scaledDeltaV));
    const rgb = hsvToRgb(hsv[0], hsv[1], v);
    scheme[prop] = (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0)
      ? BLACK_FALLBACK
      : (rgb[0] << 16) + (rgb[1] << 8) + rgb[2];
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  const label = col ? col.label.replace('\u00A0', ' ') : colId;
  showToast(`${scaledDeltaV < 0 ? 'Darkened' : 'Lightened'} "${label}" row`, 'info');
}

function _applyEffect(fn, label) {
  clearSchemeSelections();
  const locked = grid.getLockedColumns();
  for (const p of COLOR_PROPS) {
    if (locked.has(getColumnFromProp(p))) continue;
    scheme[p] = fn(scheme[p]);
  }
  refreshAll({ recordHistory: true });
  showToast(label, 'info');
}

function effectInvert() {
  clearSchemeSelections();
  const locked = grid.getLockedColumns();
  const next = {};

  for (const col of GRID_COLUMNS) {
    if (locked.has(col.id)) continue;

    const shades = ['VL', 'Lt', '', 'Dk', 'VD'].filter(s => gridCellsFor(col.id).has(s));
    for (let i = 0; i < shades.length; i++) {
      const target = propName(col.id, shades[i]);
      const source = propName(col.id, shades[shades.length - 1 - i]);
      next[target] = invertColour(scheme[source]);
    }

    if (gridCellsFor(col.id).has('Acc')) {
      const acc = propName(col.id, 'Acc');
      next[acc] = invertColour(scheme[acc]);
    }
  }

  for (const [p, v] of Object.entries(next)) scheme[p] = v;
  refreshAll({ recordHistory: true });
  showToast('Inverted colours', 'info');
}

function effectDesaturate() {
  _applyEffect(desaturateColour, 'Desaturated to greyscale');
}

function effectDesaturateColumn(colId) {
  clearSchemeSelections();
  for (const suffix of gridCellsFor(colId)) {
    const prop = propName(colId, suffix);
    scheme[prop] = desaturateColour(scheme[prop]);
  }
  refreshAll({ recordHistory: true });
  const col = GRID_COLUMNS.find(c => c.id === colId);
  showToast(`Desaturated "${col ? col.label.replace('\u00A0', ' ') : colId}" to greyscale`, 'info');
}

const CVD_SIM_MATRICES = {
  protanopia:    [0.567, 0.433, 0.000,  0.558, 0.442, 0.000,  0.000, 0.242, 0.758],
  deuteranopia:  [0.625, 0.375, 0.000,  0.700, 0.300, 0.000,  0.000, 0.300, 0.700],
  tritanopia:    [0.950, 0.050, 0.000,  0.000, 0.433, 0.567,  0.000, 0.475, 0.525],
};

const CVD_CORRECTION_MATRICES = {
  protanopia:   [0, 0, 0,  0.7, 1, 0,  0.7, 0, 1],
  deuteranopia: [0, 0, 0,  0.7, 1, 0,  0.7, 0, 1],
  tritanopia:   [1, 0, 0.7,  0, 1, 0.7,  0, 0, 0],
};

const CVD_LABELS = {
  protanopia:    'Protanopia',
  deuteranopia:  'Deuteranopia',
  tritanopia:    'Tritanopia',
  achromatopsia: 'Achromatopsia',
};

function _applyMatrix3(m, r, g, b) {
  return [
    m[0] * r + m[1] * g + m[2] * b,
    m[3] * r + m[4] * g + m[5] * b,
    m[6] * r + m[7] * g + m[8] * b,
  ];
}

function daltonizeColour(c, mode) {
  const r = (c >> 16) & 0xFF, g = (c >> 8) & 0xFF, b = c & 0xFF;

  if (mode === 'achromatopsia') {
    const [h, s, v] = rgbToHsv(r, g, b);
    const stretched = Math.max(0, Math.min(255, 127.5 + (v - 127.5) * 1.6));
    const [nr, ng, nb] = hsvToRgb(h, s, stretched);
    return (nr === 0 && ng === 0 && nb === 0) ? BLACK_FALLBACK : (nr << 16) + (ng << 8) + nb;
  }

  const simM = CVD_SIM_MATRICES[mode];
  const corrM = CVD_CORRECTION_MATRICES[mode];
  if (!simM || !corrM) return c;

  const [sr, sg, sb] = _applyMatrix3(simM, r, g, b);
  const errR = r - sr, errG = g - sg, errB = b - sb;
  const [dr, dg, db] = _applyMatrix3(corrM, errR, errG, errB);

  const nr = Math.max(0, Math.min(255, Math.round(r + dr)));
  const ng = Math.max(0, Math.min(255, Math.round(g + dg)));
  const nb = Math.max(0, Math.min(255, Math.round(b + db)));
  return (nr === 0 && ng === 0 && nb === 0) ? BLACK_FALLBACK : (nr << 16) + (ng << 8) + nb;
}

function effectColorblind(mode) {
  if (!CVD_LABELS[mode]) return;
  _applyEffect((c) => daltonizeColour(c, mode), `Applied ${CVD_LABELS[mode]} colour correction`);
}

const SHARE_BASE_URL = 'https://talafhah1.github.io/ColourGuyElfOnline/';

// Copia texto sin pedir permiso del navegador. navigator.clipboard lo deniega QtWebEngine
// (pywebview) y en file:// no hay origen valido; execCommand('copy') funciona con el clic.
function copyTextToClipboard(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return Promise.resolve();
  } catch (e) { /* cae al API moderno */ }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return Promise.reject(new Error('clipboard unavailable'));
}

function share() {
  const hexStr = scheme.toHexString();
  // En la app de escritorio la pagina se carga desde file:// (origin = "null"):
  // el link se arma con la URL publica del sitio.
  const isWeb = /^https?:$/.test(window.location.protocol);
  const base = isWeb ? window.location.origin + window.location.pathname : SHARE_BASE_URL;
  const url  = `${base}?colour=${encodeURIComponent(btoa(hexStr))}`;
  copyTextToClipboard(url)
    .then(() => showToast('Share link copied!', 'info'))
    .catch(() => showToast('Failed to copy link', 'error'));
}

function copyEditor() {
  copyTextToClipboard(editor.getValue())
    .then(() => showToast('Copied to clipboard', 'info'))
    .catch(() => showToast('Failed to copy', 'error'));
}

function promptFilename(defaultBase, ext) {
  const input = window.prompt('File name:', defaultBase);
  if (input === null) return null;
  let base = input.trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\.+$/, '');
  if (!base) base = defaultBase;
  const suffix = '.' + ext;
  return base.toLowerCase().endsWith(suffix.toLowerCase()) ? base : base + suffix;
}

function downloadFile() {
  const filename = promptFilename('ColourScheme', 'svg');
  if (!filename) return;
  const blob = new Blob([scheme.generateSVG()], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
  showToast('File installed', 'info');
}

function importSchemeFile(file) {
  const name = (file.name || '').toLowerCase();
  const isSvg = name.endsWith('.svg') || file.type === 'image/svg+xml';
  const isImage = !isSvg && (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/.test(name));

  if (isImage) {
    _readImageFile(file).then((img) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const tctx = canvas.getContext('2d');
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(img, 0, 0);
      const imageData = tctx.getImageData(0, 0, canvas.width, canvas.height);

      const sampled = sampleTemplateImage(imageData, canvas.width, canvas.height);
      const locked = grid.getLockedColumns();
      let applied = 0;
      for (const [prop, hexInt] of Object.entries(sampled)) {
        if (locked.has(getColumnFromProp(prop))) continue;
        scheme[prop] = hexInt;
        applied++;
      }
      const totalSlots = Object.keys(TEMPLATE_CELL_FRACTIONS).length;
      if (!applied) {
        showToast('No colours could be sampled from that image — is it a palette template PNG?', 'error');
        return;
      }
      clearSchemeSelections();
      refreshAll({ recordHistory: true });
      showToast(`Imported "${file.name}" (${applied}/${totalSlots} colours mapped)`, 'info');
    }).catch(() => showToast('Could not read the image', 'error'));
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const text = String(e.target.result || '');
    const locked = grid.getLockedColumns();
    try {
      if (name.endsWith('.svg') || /<svg[\s>]/i.test(text)) {
        scheme.loadSVG(text, locked);
      } else if (name.endsWith('.json') || /^\s*[{[]/.test(text)) {
        scheme.loadJSON(text, locked);
      } else if (name.endsWith('.xml') || /<ColorSchemeType[\s>]/.test(text)) {
        scheme.loadXML(text, locked);
      } else if (/pushuint\s+\d+/.test(text) && /\bnewarray\b/.test(text)) {
        scheme.loadPcode(text, locked);
      } else {
        scheme.loadINI(text, locked);
      }
      refreshAll({ recordHistory: true });
      showToast(`Imported "${file.name}"`, 'info');
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  };
  reader.onerror = () => showToast('Could not read file', 'error');
  reader.readAsText(file);
}

function downloadXMLFile() {
  const filename = promptFilename('ColourScheme', 'xml');
  if (!filename) return;
  const blob = new Blob([scheme.generateXML(activeColorProps())], { type: 'application/xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
  showToast('XML exported', 'info');
}

function downloadWcolorFile() {
  const filename = promptFilename('ColourScheme', 'wcolor');
  if (!filename) return;
  const blob = new Blob([scheme.generateINI(activeColorProps())], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
  showToast('.wcolor exported', 'info');
}

const FALLBACK_PUSHBYTE_OPTIONS = [
  { pushbyte: 32, name: 'Soul Fire' },
  { pushbyte: 33, name: 'Synthwave' },
];

function isDesktopApp() {
  return !!(window.pywebview && window.pywebview.api && window.pywebview.api.install_scheme);
}

function getActiveProfile() {
  const toggle = document.getElementById('gamebanana-profile-toggle');
  return (toggle && toggle.checked) ? 'gamebanana' : null;
}

async function populateInstallTargetSelect() {
  const select = document.getElementById('install-target-select');
  const wrap = document.getElementById('install-actions');
  if (!select || !wrap) return;
  if (!isDesktopApp()) return;

  let options = FALLBACK_PUSHBYTE_OPTIONS;
  try {
    options = await window.pywebview.api.get_pushbyte_options();
  } catch (e) {  }

  let teamOptions = [];
  try {
    teamOptions = await window.pywebview.api.get_team_slot_options();
  } catch (e) {  }

  select.innerHTML = '';
  options.forEach(({ pushbyte, name }) => {
    const opt = document.createElement('option');
    opt.value = String(pushbyte);
    opt.textContent = `${pushbyte}. ${name}`;
    select.appendChild(opt);
  });

  if (teamOptions.length) {
    const group = document.createElement('optgroup');
    group.label = 'Team Colours';
    teamOptions.forEach(({ slot, label }) => {
      const opt = document.createElement('option');
      opt.value = `team:${slot}`;
      opt.textContent = label;
      group.appendChild(opt);
    });
    select.appendChild(group);
  }

  wrap.style.display = '';

  const openFolderBtn = document.getElementById('btn-open-gamebanana-folder');
  const toggle = document.getElementById('gamebanana-profile-toggle');
  if (openFolderBtn && toggle && !toggle.dataset.wired) {
    toggle.dataset.wired = '1';
    toggle.addEventListener('change', () => {
      openFolderBtn.style.display = toggle.checked ? '' : 'none';
      populateUninstallTargetSelect();
    });
    openFolderBtn.style.display = toggle.checked ? '' : 'none';
    openFolderBtn.addEventListener('click', async () => {
      try {
        await window.pywebview.api.open_gamebanana_build_folder();
      } catch (e) {
        showToast(`Could not open the folder: ${e.message || e}`, 'error');
      }
    });
  }
}

async function installToBrawlhalla() {
  if (!isDesktopApp()) {
    showToast('Install only works from the Azu Modification desktop app', 'error');
    return;
  }
  const select = document.getElementById('install-target-select');
  const rawValue = select ? select.value : '';
  if (!rawValue) {
    showToast('Pick which existing colour this replaces first', 'error');
    return;
  }
  const isTeamSlot = rawValue.startsWith('team:');
  const teamSlot = isTeamSlot ? rawValue.slice(5) : null;
  const pushbyteNum = isTeamSlot ? null : parseInt(rawValue, 10);
  if (!isTeamSlot && !pushbyteNum) {
    showToast('Pick which existing colour this replaces first', 'error');
    return;
  }
  const defaultName = scheme.ColorSchemeName || 'ColourScheme';
  const name = window.prompt('Scheme name:', defaultName);
  if (!name) return;

  const profile = getActiveProfile();
  showToast(
    profile === 'gamebanana'
      ? `Installing "${name}" en el build de GameBanana… this can take a moment`
      : `Installing "${name}"… this can take a moment`,
    'info'
  );
  try {
    const xmlText = scheme.generateXML();
    const result = isTeamSlot
      ? await window.pywebview.api.install_team_scheme(
          xmlText, name.trim(), teamSlot, true, null, null, profile
        )
      : await window.pywebview.api.install_scheme(
          xmlText, name.trim(), pushbyteNum, true, null, null, profile
        );
    showToast(result.message, result.success ? 'info' : 'error');
    populateUninstallTargetSelect();
  } catch (e) {
    showToast(`Install failed: ${e.message || e}`, 'error');
  }
}

function isUninstallCapable() {
  return !!(window.pywebview && window.pywebview.api && window.pywebview.api.uninstall_scheme);
}

async function populateUninstallTargetSelect() {
  const select = document.getElementById('uninstall-target-select');
  const wrap = document.getElementById('uninstall-actions');
  if (!select || !wrap) return;
  if (!isUninstallCapable()) return;

  let schemes = [];
  try {
    schemes = await window.pywebview.api.list_installed_schemes(getActiveProfile());
  } catch (e) {  }

  let teamSchemes = [];
  try {
    teamSchemes = await window.pywebview.api.list_installed_team_schemes(getActiveProfile());
  } catch (e) {  }

  select.innerHTML = '';
  if (!schemes.length && !teamSchemes.length) {
    wrap.style.display = 'none';
    return;
  }
  schemes.forEach((entry) => {
    const opt = document.createElement('option');
    opt.value = entry.name;
    const target = entry.old_name ? ` (replaces ${entry.old_name})` : '';
    opt.textContent = `${entry.name}${target}`;
    select.appendChild(opt);
  });
  if (teamSchemes.length) {
    const group = document.createElement('optgroup');
    group.label = 'Team Colours';
    teamSchemes.forEach((entry) => {
      const opt = document.createElement('option');
      opt.value = `team:${entry.slot}`;
      opt.textContent = `${entry.scheme_name} (${entry.label})`;
      group.appendChild(opt);
    });
    select.appendChild(group);
  }
  wrap.style.display = '';
}

async function uninstallFromBrawlhalla() {
  if (!isUninstallCapable()) {
    showToast('Removing colours only works from the Azu Modification desktop app', 'error');
    return;
  }
  const select = document.getElementById('uninstall-target-select');
  const rawValue = select ? select.value : '';
  if (!rawValue) {
    showToast('Pick which installed colour to remove first', 'error');
    return;
  }
  const isTeamSlot = rawValue.startsWith('team:');
  const teamSlot = isTeamSlot ? rawValue.slice(5) : null;
  const displayName = isTeamSlot
    ? (select.options[select.selectedIndex] ? select.options[select.selectedIndex].textContent : teamSlot)
    : rawValue;
  if (!window.confirm(`Remove "${displayName}" from Brawlhalla? This can't be undone.`)) return;

  showToast(`Removing "${displayName}"… this can take a moment`, 'info');
  try {
    const result = isTeamSlot
      ? await window.pywebview.api.uninstall_team_scheme(teamSlot, true, null, null, getActiveProfile())
      : await window.pywebview.api.uninstall_scheme(rawValue, true, null, null, getActiveProfile());
    showToast(result.message, result.success ? 'info' : 'error');
    populateUninstallTargetSelect();
  } catch (e) {
    showToast(`Remove failed: ${e.message || e}`, 'error');
  }
}

async function resetAllBrawlhallaColours() {
  if (!isUninstallCapable()) {
    showToast('Resetting only works from the Azu Modification desktop app', 'error');
    return;
  }
  if (!window.confirm('Reset ALL installed colours and restore the original swf? This can\'t be undone.')) return;

  showToast('Resetting all colours… this can take a moment', 'info');
  try {
    const result = await window.pywebview.api.reset_all_schemes(null, null, getActiveProfile());
    showToast(result.message, result.success ? 'info' : 'error');
    populateUninstallTargetSelect();
  } catch (e) {
    showToast(`Reset failed: ${e.message || e}`, 'error');
  }
}

function isUpdateColorValuesCapable() {
  return !!(window.pywebview && window.pywebview.api && window.pywebview.api.update_color_values);
}

function showProgressOverlay(title, subtitle, withPercent) {
  const overlay = document.getElementById('progress-modal');
  if (!overlay) return;
  const titleEl = document.getElementById('progress-modal-title');
  const subtitleEl = document.getElementById('progress-modal-subtitle');
  if (titleEl) titleEl.textContent = title || 'Working…';
  if (subtitleEl) subtitleEl.textContent = subtitle || "This can take a few minutes. Please don't close the app.";
  const spinner = overlay.querySelector('.progress-spinner');
  const barWrap = document.getElementById('progress-modal-bar-wrap');
  const percentEl = document.getElementById('progress-modal-percent');
  if (spinner) spinner.style.display = withPercent ? 'none' : '';
  if (barWrap) barWrap.style.display = withPercent ? '' : 'none';
  if (percentEl) percentEl.style.display = withPercent ? '' : 'none';
  if (withPercent) setProgressOverlayPercent(0);
  overlay.classList.add('open');
}

function setProgressOverlayPercent(pct) {
  const bar = document.getElementById('progress-modal-bar');
  const percentEl = document.getElementById('progress-modal-percent');
  const clamped = Math.max(0, Math.min(100, Math.round(pct || 0)));
  if (bar) bar.style.width = `${clamped}%`;
  if (percentEl) percentEl.textContent = `${clamped}%`;
}

function hideProgressOverlay() {
  const overlay = document.getElementById('progress-modal');
  if (overlay) overlay.classList.remove('open');
}

async function updateColorValues() {
  if (!isUpdateColorValuesCapable()) {
    showToast('Updating color values only works from the Azu Modification desktop app', 'error');
    return;
  }
  if (!window.confirm(
    'This decompiles BrawlhallaAir.swf, updates AppAllInOne.py with the new identifiers, ' +
    'and relinks your already-installed UI_MainMenu.swf. Your installed colours are kept. ' +
    'This can take a few minutes. Continue?'
  )) return;

  showToast('Updating colour values… this can take a few minutes', 'info');
  showProgressOverlay('Updating color values…', "Decompiling BrawlhallaAir.swf and relinking. This can take a few minutes — please don't close the app.");
  try {
    const result = await window.pywebview.api.update_color_values(null, null, null, getActiveProfile());
    showToast(result.message, result.success ? 'info' : 'error');
    populateUninstallTargetSelect();
  } catch (e) {
    showToast(`Update Color Values failed: ${e.message || e}`, 'error');
  } finally {
    hideProgressOverlay();
  }
}

function loadFromURL() {
  const params = new URLSearchParams(window.location.search);
  const b64 = params.get('colour') || params.get('color');
  if (!b64) return false;
  try {
    const hex = atob(decodeURIComponent(b64));
    scheme.loadHexString(hex);
    clearSchemeSelections();
    refreshAll({ recordHistory: true });
    showToast('Loaded from shared link', 'info');
    return true;
  } catch (e) {
    showToast('Invalid shared link', 'error');
    return false;
  }
}

function loadDefaultScheme() {
  const seedColors = getActiveSeedColors();
  for (const p of COLOR_PROPS) scheme[p] = seedColors[p];
  if (isExtendedSpriteType()) {
    scheme.HairVL_Swap  = seedColors.Hair_Swap;
    scheme.HairAcc_Swap = seedColors.Hair_Swap;
    scheme.HairVD_Swap  = seedColors.Hair_Swap;
    scheme.ClothVD_Swap  = seedColors.Cloth_Swap;
    scheme.ClothAcc_Swap = seedColors.Cloth_Swap;
    scheme.WeaponVD_Swap = seedColors.Weapon_Swap;
  }
  clearSchemeSelections();
  refreshAll({ recordHistory: true });
  return true;
}

function setSpriteType(type) {
  if (!SEED_PALETTES_BY_TYPE[type] || type === activeSpriteType) return;
  activeSpriteType = type;
  localStorage.setItem(SPRITE_TYPE_LS_KEY, type);
  if (grid) grid.rebuild();
  syncSpriteTypeSelectors();
  loadDefaultScheme();
  showToast(`Sprite type: ${SPRITE_TYPE_LABELS[type]}`, 'info');
}

function openImageModal() {
  const modal = document.getElementById('image-modal');
  modal.classList.add('open');
  renderSchemeImage().catch(() => showToast('Could not render preview image', 'error'));
}

function closeImageModal() {
  document.getElementById('image-modal').classList.remove('open');
}

async function refreshBrawlhallaPathStatus() {
  const statusEl = document.getElementById('brawlhalla-path-status');
  const input = document.getElementById('brawlhalla-path-input');
  if (!statusEl || !input) return;
  if (!isDesktopApp()) {
    statusEl.textContent = 'Only available in the Azu Modification desktop app.';
    return;
  }
  try {
    const { path, source } = await window.pywebview.api.get_brawlhalla_status();
    if (source === 'saved') {
      statusEl.textContent = `Using the folder you set: ${path}`;
      input.value = path;
    } else if (source === 'auto') {
      statusEl.textContent = `Auto-detected: ${path} (not saved — pick or type your own to lock it in)`;
      input.value = path;
    } else {
      statusEl.textContent = "Couldn't auto-detect Brawlhalla. Browse to it or paste the path below.";
      input.value = '';
    }
  } catch (e) {
    statusEl.textContent = `Couldn't check the current folder: ${e.message || e}`;
  }
}

function openBrawlhallaPathModal() {
  document.getElementById('brawlhalla-path-modal').classList.add('open');
  refreshBrawlhallaPathStatus();
  refreshDevModeStatus();
}

async function refreshDevModeStatus() {
  const status = document.getElementById('dev-mode-status');
  const input = document.getElementById('dev-mode-code-input');
  const btn = document.getElementById('dev-mode-unlock-btn');
  if (!status) return;
  if (!isDesktopApp()) {
    status.textContent = '';
    return;
  }
  try {
    const unlocked = await window.pywebview.api.get_dev_mode_status();
    if (unlocked) {
      status.textContent = 'Developer mode: unlocked (all colours available).';
      if (input) input.style.display = 'none';
      if (btn) btn.style.display = 'none';
    } else {
      status.textContent = 'Enter the developer code to unlock every colour.';
      if (input) input.style.display = '';
      if (btn) btn.style.display = '';
    }
  } catch (e) {
    status.textContent = '';
  }
}

async function unlockDevMode() {
  if (!isDesktopApp()) return;
  const input = document.getElementById('dev-mode-code-input');
  const code = input ? input.value.trim() : '';
  if (!code) return;
  try {
    const result = await window.pywebview.api.unlock_dev_mode(code);
    showToast(result.message, result.success ? 'info' : 'error');
    if (result.success) {
      if (input) input.value = '';
      await refreshDevModeStatus();
      if (typeof populateInstallTargetSelect === 'function') populateInstallTargetSelect();
    }
  } catch (e) {
    showToast(`Unlock failed: ${e.message || e}`, 'error');
  }
}

function closeBrawlhallaPathModal() {
  document.getElementById('brawlhalla-path-modal').classList.remove('open');
}

async function browseBrawlhallaPath() {
  if (!isDesktopApp()) return;
  try {
    const result = await window.pywebview.api.browse_brawlhalla_folder();
    if (result.message === 'cancelled') return;
    showToast(result.message, result.success ? 'info' : 'error');
    if (result.success) closeBrawlhallaPathModal();
    else refreshBrawlhallaPathStatus();
  } catch (e) {
    showToast(`Browse failed: ${e.message || e}`, 'error');
  }
}

async function saveBrawlhallaPath() {
  if (!isDesktopApp()) return;
  const input = document.getElementById('brawlhalla-path-input');
  const raw = input ? input.value.trim() : '';
  try {
    const result = await window.pywebview.api.set_brawlhalla_folder(raw);
    showToast(result.message, result.success ? 'info' : 'error');
    if (result.success) closeBrawlhallaPathModal();
  } catch (e) {
    showToast(`Save failed: ${e.message || e}`, 'error');
  }
}

async function clearBrawlhallaPath() {
  if (!isDesktopApp()) return;
  try {
    await window.pywebview.api.clear_brawlhalla_folder();
    showToast('Back to auto-detecting the Brawlhalla folder.', 'info');
    refreshBrawlhallaPathStatus();
  } catch (e) {
    showToast(`Couldn't reset: ${e.message || e}`, 'error');
  }
}

async function checkBrawlhallaPathOnStartup() {
  if (!isDesktopApp()) return;
  try {
    const { source } = await window.pywebview.api.get_brawlhalla_status();
    if (source === 'none') openBrawlhallaPathModal();
  } catch (e) {  }
}

function openPasteCodeModal() {
  const modal = document.getElementById('paste-code-modal');
  const ta = document.getElementById('paste-code-textarea');
  ta.value = '';
  modal.classList.add('open');
  setTimeout(() => ta.focus(), 0);
}

function closePasteCodeModal() {
  document.getElementById('paste-code-modal').classList.remove('open');
}

function applyPastedCode() {
  const text = document.getElementById('paste-code-textarea').value;
  if (!text || !text.trim()) {
    showToast('Paste some colour scheme code first', 'error');
    return;
  }
  const locked = grid.getLockedColumns();
  try {
    if (/<svg[\s>]/i.test(text)) {
      scheme.loadSVG(text, locked);
    } else if (/^\s*[{[]/.test(text)) {
      scheme.loadJSON(text, locked);
    } else if (/<ColorSchemeType[\s>]/.test(text)) {
      scheme.loadXML(text, locked);
    } else if (/pushuint\s+\d+/.test(text) && /\bnewarray\b/.test(text)) {
      scheme.loadPcode(text, locked);
    } else {
      scheme.loadINI(text, locked);
    }
    clearSchemeSelections();
    refreshAll({ recordHistory: true });
    closePasteCodeModal();
    showToast('Colour scheme applied from pasted code', 'info');
  } catch (err) {
    showToast(`Could not apply pasted code: ${err.message}`, 'error');
  }
}

function _roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Plantilla SVG unica (vive en index.html, <script id="keres-svg-template">).
function _svgTemplateText() {
  const el = document.getElementById('keres-svg-template');
  if (!el) throw new Error('No se encontro #keres-svg-template en index.html');
  return el.textContent;
}

function _loadSchemeImageTemplate() {
  try { return Promise.resolve(_svgTemplateText()); } catch (e) { return Promise.reject(e); }
}

async function _buildSchemeImageSVG() {
  const templateText = await _loadSchemeImageTemplate();
  const doc = new DOMParser().parseFromString(templateText, 'image/svg+xml');
  for (const p of COLOR_PROPS) {
    const node = doc.getElementById(p);
    if (!node) continue;
    const hex = `#${scheme._hex6(scheme[p])}`;
    const style = node.getAttribute('style') || '';
    node.setAttribute('style', style.replace(/fill:#[0-9a-fA-F]{6}/, `fill:${hex}`));
  }
  return new XMLSerializer().serializeToString(doc);
}

function _drawSVGStringToCanvas(ctx, svgText, x, y, w, h) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG rasterise failed')); };
    img.src = url;
  });
}

async function renderSchemeImage(canvas = null) {
  canvas = canvas || document.getElementById('image-preview-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070e1b');
  bg.addColorStop(1, '#081427');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#0a1324';
  _roundedRect(ctx, 26, 22, W - 52, H - 44, 20);
  ctx.fill();

  const padding = 52;
  const svgText = await _buildSchemeImageSVG();
  await _drawSVGStringToCanvas(ctx, svgText, padding, padding, W - padding * 2, H - padding * 2);
}

async function updateShareMetaPreview() {
  const ogUrl = document.getElementById('meta-og-url');
  if (ogUrl) ogUrl.setAttribute('content', window.location.href);

  const params = new URLSearchParams(window.location.search);
  const hasShare = !!(params.get('colour') || params.get('color'));
  if (!hasShare) return;

  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = 1200;
  previewCanvas.height = 675;
  try {
    await renderSchemeImage(previewCanvas);
  } catch {
    return;
  }

  let dataUrl = '';
  try {
    dataUrl = previewCanvas.toDataURL('image/png');
  } catch {
    return;
  }

  const ogImage = document.getElementById('meta-og-image');
  const twImage = document.getElementById('meta-twitter-image');
  if (ogImage) ogImage.setAttribute('content', dataUrl);
  if (twImage) twImage.setAttribute('content', dataUrl);
}

async function copyImagePNG() {
  const canvas = document.getElementById('image-preview-canvas');
  if (!canvas) return;
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Failed to create PNG');

    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('PNG copied to clipboard', 'info');
      return;
    }

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ColourScheme.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000); // Qt: el dialogo de guardar abre despues del click; no revocar antes
    showToast('Clipboard unsupported — PNG downloaded instead', 'info');
  } catch (e) {
    showToast('Failed to copy PNG', 'error');
  }
}

(function initDonatePopover() {
  const wrap = document.getElementById('donate-wrap');
  const btn = document.getElementById('btn-donate');
  const popover = document.getElementById('donate-popover');
  if (!wrap || !btn || !popover) return;

  function closePopover() {
    wrap.classList.remove('open');
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    wrap.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) closePopover();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePopover();
  });
})();
