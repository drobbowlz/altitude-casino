'use strict';
// The ink studio: hand-drawn 2D art for the slot machines (Dec 24, Danny: "2d icons and a little more animated").
// Every picture is a function of time t (0..1, a loop), drawn on a 300 × 300 sheet as SVG. The kit gives it the look of inked
// illustration: smooth curves with sharp corners where wanted, lines that swell and taper like a brush pen, flat colour with a hard-edged
// shadow, a rim of light and a clean outline round the whole thing.
const fs = require('fs'), path = require('path');
const TAU = Math.PI * 2, n2 = n => Math.round(n * 100) / 100;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const wave = (t, k = 1, ph = 0) => Math.sin(TAU * (t * k + ph));                 // loops as long as k is whole
const ease = t => t * t * (3 - 2 * t);
// 0 → 1 → 0 around the moment `at` (wraps round the loop); `w` is half its length
const pulse = (t, at, w) => { let d = Math.abs(t - at); d = Math.min(d, 1 - d); return d >= w ? 0 : ease(1 - d / w); };
const rnd = seed => { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

// ---------- shapes: absolute M/L/C commands only, so they can be moved, bent and offset ----------
class Shape {
  constructor(c) { this.c = c; }
  get d() { return this.c.map(k => k[0] + k.slice(1).map(n2).join(' ')).join(''); }
  map(fn) { return new Shape(this.c.map(k => { if (k.length === 1) return k; const o = [k[0]]; for (let i = 1; i < k.length; i += 2) { const p = fn(k[i], k[i + 1]); o.push(p[0], p[1]); } return o; })); }
  move(dx, dy = 0) { return this.map((x, y) => [x + dx, y + dy]); }
  scale(sx, sy = sx, cx = 150, cy = 150) { return this.map((x, y) => [cx + (x - cx) * sx, cy + (y - cy) * sy]); }
  rot(a, cx = 150, cy = 150) { const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180); return this.map((x, y) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); }
  flip(cx = 150) { return this.map((x, y) => [2 * cx - x, y]); }
  add(...o) { return new Shape(this.c.concat(...o.map(s => s.c))); }
  box() { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; this.c.forEach(k => { for (let i = 1; i < k.length; i += 2) { a = Math.min(a, k[i]); c = Math.max(c, k[i]); b = Math.min(b, k[i + 1]); d = Math.max(d, k[i + 1]); } }); return [a, b, c - a, d - b]; }
}
// A smooth curve through points. A point is [x, y] or [x, y, s]: s = 0 makes a sharp corner there, 1 (the default) a smooth one.
function curve(pts, closed = true, k = .36) {
  const n = pts.length, P = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)], S = p => p.length > 2 && p[2] != null ? p[2] : 1;
  const tan = i => { const a = P(i - 1), b = P(i + 1), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const c = [['M', pts[0][0], pts[0][1]]];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = P(i), q = P(i + 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]), t1 = tan(i), t2 = tan(i + 1), a = S(p), b = S(q), ux = (q[0] - p[0]) / (l || 1), uy = (q[1] - p[1]) / (l || 1);
    const h1 = [lerp(ux, t1[0], a), lerp(uy, t1[1], a)], h2 = [lerp(ux, t2[0], b), lerp(uy, t2[1], b)];
    c.push(['C', p[0] + h1[0] * l * k, p[1] + h1[1] * l * k, q[0] - h2[0] * l * k, q[1] - h2[1] * l * k, q[0], q[1]]);
  }
  if (closed) c.push(['Z']); return new Shape(c);
}
const poly = (pts, closed = true) => new Shape(pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]).concat(closed ? [['Z']] : []));
const oval = (x, y, r, ry = r) => { const k = .5523; return new Shape([['M', x + r, y], ['C', x + r, y + ry * k, x + r * k, y + ry, x, y + ry], ['C', x - r * k, y + ry, x - r, y + ry * k, x - r, y], ['C', x - r, y - ry * k, x - r * k, y - ry, x, y - ry], ['C', x + r * k, y - ry, x + r, y - ry * k, x + r, y], ['Z']]); };
const box = (x, y, w, h, r = 0) => { r = Math.min(r, w / 2, h / 2); const k = r * .4477; return r ? new Shape([['M', x + r, y], ['L', x + w - r, y], ['C', x + w - k, y, x + w, y + k, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - k, x + w - k, y + h, x + w - r, y + h], ['L', x + r, y + h], ['C', x + k, y + h, x, y + h - k, x, y + h - r], ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['Z']]) : poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); };
// right half of a symmetrical outline, top to bottom → the whole outline; `cx` is the middle
const mir = (half, cx = 150) => half.concat(half.slice().reverse().filter(p => Math.abs(p[0] - cx) > .01).map(p => [2 * cx - p[0], ...p.slice(1)]));
// points along a smooth open curve
function along(pts, n = 24) {
  const c = curve(pts, false).c, segs = c.slice(1), o = []; let p = [c[0][1], c[0][2]];
  const all = segs.map(s => { const a = p, r = [a, [s[1], s[2]], [s[3], s[4]], [s[5], s[6]]]; p = r[3]; return r; });
  for (let i = 0; i <= n; i++) { const u = i / n * all.length, k = Math.min(all.length - 1, Math.floor(u)), t = u - k, [a, b, d, e] = all[k], m = 1 - t; o.push([m * m * m * a[0] + 3 * m * m * t * b[0] + 3 * m * t * t * d[0] + t * t * t * e[0], m * m * m * a[1] + 3 * m * m * t * b[1] + 3 * m * t * t * d[1] + t * t * t * e[1]]); }
  return o;
}
// A brush stroke: w = width at its fattest, a/b = how thin the two ends are (0..1), at = where the fattest place is
function brush(pts, w, { a = 0, b = 0, at = .5, n = 22, p = .7 } = {}) {
  const q = pts.length === 2 ? Array.from({ length: n + 1 }, (_, i) => [lerp(pts[0][0], pts[1][0], i / n), lerp(pts[0][1], pts[1][1], i / n)]) : along(pts, n), L = [], R = [];
  q.forEach((c, i) => { const s = i / n, g = q[Math.min(n, i + 1)], h = q[Math.max(0, i - 1)], l = Math.hypot(g[0] - h[0], g[1] - h[1]) || 1, nx = -(g[1] - h[1]) / l, ny = (g[0] - h[0]) / l;
    const u = s < at ? s / at : (1 - s) / (1 - at), e = s < at ? a : b, r = w / 2 * (e + (1 - e) * Math.pow(Math.sin(clamp(u) * Math.PI / 2), p)); L.push([c[0] + nx * r, c[1] + ny * r]); R.push([c[0] - nx * r, c[1] - ny * r]); });
  return curve(L.concat(R.reverse()).map((v, i, A) => (i === 0 || i === n || i === n + 1 || i === A.length - 1) ? [v[0], v[1], 0] : v));
}
const star = (x, y, r, k = .22, n = 4, a = 0) => { const p = []; for (let i = 0; i < n * 2; i++) { const g = a + i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * k : r; p.push([x + Math.cos(g) * q, y + Math.sin(g) * q]); } return poly(p); };

// ---------- lettering ----------
const FONTS = {}, OT = require('opentype.js');
function font(name) { if (!FONTS[name]) { const dir = path.join(__dirname, '../node_modules/@fontsource', name, 'files'), file = fs.readdirSync(dir).filter(x => x.endsWith('.woff') && x.includes('-latin-') && !x.includes('ext')).sort().pop(); const b = fs.readFileSync(path.join(dir, file)); FONTS[name] = OT.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } return FONTS[name]; }
function text(str, name, size, { gap = 0 } = {}) {
  const F = font(name), c = []; let x = 0;
  [...str].forEach(ch => { const g = F.charToGlyph(ch), pt = g.getPath(x, 0, size); let px = 0, py = 0; pt.commands.forEach(k => { if (k.type === 'Q') c.push(['C', px + (k.x1 - px) * 2 / 3, py + (k.y1 - py) * 2 / 3, k.x + (k.x1 - k.x) * 2 / 3, k.y + (k.y1 - k.y) * 2 / 3, k.x, k.y]); else if (k.type === 'C') c.push(['C', k.x1, k.y1, k.x2, k.y2, k.x, k.y]); else if (k.type === 'Z') c.push(['Z']); else c.push([k.type, k.x, k.y]); if (k.x != null) { px = k.x; py = k.y; } }); x += g.advanceWidth / F.unitsPerEm * size + gap; });
  return new Shape(c);
}
// lettering fitted into a box (centred)
const fit = (s, x, y, w, h, keep = true) => { const b = s.box(), sx = w / b[2], sy = h / b[3], k = Math.min(sx, sy), a = keep ? k : sx, c = keep ? k : sy; return s.map((u, v) => [x + w / 2 + (u - b[0] - b[2] / 2) * a, y + h / 2 + (v - b[1] - b[3] / 2) * c]); };

// ---------- the sheet ----------
const LINE = '#23102b';
let UID = 0;
class Sheet {
  constructor() { this.id = 's' + (UID++).toString(36) + '_'; this.k = 0; this.defs = []; this.layers = { under: [], main: [], over: [] }; this.cur = this.layers.main; this.line = LINE; this.edge = 3.4; this.shadow = .5; }
  // draw in another layer; whatever turned or moved the drawing here moves that too
  on(layer, fn) { const o = this.cur, L = this.layers[layer]; if (o === L) { fn(); return this; } this.cur = L; const T = this.tr || [], keep = this.tr; T.forEach(t => L.push(`<g transform="${t}">`)); this.tr = []; fn(); this.tr = keep; T.forEach(() => L.push('</g>')); this.cur = o; return this; }
  put(s) { this.cur.push(s); return this; }
  def(s) { const id = this.id + (this.k++).toString(36); this.defs.push(s(id)); return id; }
  // paints: 'colour', or a gradient from a list of colours (or [offset, colour, opacity])
  stops(c) { return c.map((s, i) => Array.isArray(s) ? `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] != null ? ` stop-opacity="${s[2]}"` : ''}/>` : `<stop offset="${n2(i / (c.length - 1))}" stop-color="${s}"/>`).join(''); }
  lin(c, x1 = 0, y1 = 0, x2 = 0, y2 = 1, user) { return `url(#${this.def(id => `<linearGradient id="${id}" x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${this.stops(c)}</linearGradient>`)})`; }
  rad(c, cx = .38, cy = .3, r = .75, user) { return `url(#${this.def(id => `<radialGradient id="${id}" cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${this.stops(c)}</radialGradient>`)})`; }
  paint(p) { return Array.isArray(p) ? this.lin(p) : p; }
  fill(s, p, op, extra = '') { return this.put(`<path d="${s.d}" fill="${this.paint(p)}"${op != null && op < 1 ? ` opacity="${n2(op)}"` : ''} ${extra}/>`); }
  stroke(s, p, w, op, extra = '') { return this.put(`<path d="${s.d}" fill="none" stroke="${this.paint(p)}" stroke-width="${n2(w)}" stroke-linejoin="round" stroke-linecap="round"${op != null && op < 1 ? ` opacity="${n2(op)}"` : ''} ${extra}/>`); }
  brush(pts, w, p = this.line, o) { return this.fill(brush(pts, w, o), p, o && o.op); }
  clip(s, fn) { const id = this.def(i => `<clipPath id="${i}"><path d="${s.d}" clip-rule="${s.eo ? 'evenodd' : 'nonzero'}"/></clipPath>`); this.put(`<g clip-path="url(#${id})">`); fn(); return this.put('</g>'); }
  group(tr, fn, op) { this.put(`<g${tr ? ` transform="${tr}"` : ''}${op != null ? ` opacity="${n2(op)}"` : ''}>`); const T = this.tr || (this.tr = []); if (tr) T.push(tr); fn(); if (tr) T.pop(); return this.put('</g>'); }
  turn(a, x, y, fn) { return this.group(`rotate(${n2(a)} ${n2(x)} ${n2(y)})`, fn); }
  zoom(sx, sy, x, y, fn) { return this.group(`translate(${n2(x)} ${n2(y)}) scale(${n2(sx * 1000) / 1000} ${n2(sy * 1000) / 1000}) translate(${n2(-x)} ${n2(-y)})`, fn); }
  // what is left of shape s when a copy of it, moved by dx,dy, is cut out: a hard-edged shadow or a rim of light
  crescent(s, dx, dy, p, op = 1) { const c = new Shape([['M', -900, -900], ['L', 2800, -900], ['L', 2800, 2200], ['L', -900, 2200], ['Z']].concat(s.move(dx, dy).c)); return this.put(`<path d="${c.d}" fill="${this.paint(p)}" fill-rule="evenodd" opacity="${n2(op)}"/>`); }
  // the workhorse: a filled form with shadow, rim light, whatever you draw inside it, and an inked edge
  form(s, p, { w = 4.5, line = this.line, sh, rim, hi, inside, op } = {}) {
    this.fill(s, p, op);
    if (sh || rim || hi || inside) this.clip(s, () => {
      if (inside) inside();
      (sh ? (Array.isArray(sh[0]) ? sh : [sh]) : []).forEach(a => this.crescent(s, a[0], a[1], a[2], a[3] == null ? .45 : a[3]));
      (rim ? (Array.isArray(rim[0]) ? rim : [rim]) : []).forEach(a => this.crescent(s, a[0], a[1], a[2], a[3] == null ? .6 : a[3]));
      if (hi) (Array.isArray(hi) ? hi : [hi]).forEach(a => this.fill(a.s || a, a.c || '#fff', a.o == null ? .75 : a.o));
    });
    if (w) this.stroke(s, line, w); return this;
  }
  blur(sd) { this._b = this._b || {}; const k = n2(sd); if (!this._b[k]) this._b[k] = this.def(id => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${k}"/></filter>`); return `filter="url(#${this._b[k]})"`; }
  // a blurred shape. Big glows are left out: compressed they turn into rings, so the game draws them itself (.flat .cell in style.css)
  soft(s, p, sd, op = 1) { if (sd >= 9 && this.cur !== this.layers.main) return this; return this.fill(s, p, op, this.blur(sd)); }
  glint(x, y, r, op = 1, a = 0) { if (r <= .3) return this; return this.on('over', () => { this.soft(oval(x, y, r * .55), '#fff7cf', r * .28, op * .7); this.fill(star(x, y, r, .12, 4, a), '#fff', op); this.fill(star(x, y, r * .5, .3, 4, a + .785), '#fff', op * .9); }); }
  svg(W = 300, H = 300) {
    const s = this.edge, id = this.id, L = this.layers;
    // the outline round everything: the drawing's own silhouette, fattened and rounded, with a soft shadow under it
    const ol = s ? `<filter id="${id}ol" x="-12%" y="-12%" width="124%" height="126%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${s * .8}" result="b"/><feComponentTransfer in="b" result="f"><feFuncA type="linear" slope="9" intercept="-1"/></feComponentTransfer><feFlood flood-color="${this.line}" result="c"/><feComposite in="c" in2="f" operator="in" result="o"/>${this.shadow ? `<feGaussianBlur in="f" stdDeviation="4" result="sb"/><feOffset in="sb" dy="5" result="so"/><feFlood flood-color="#000" flood-opacity="${this.shadow}" result="sc"/><feComposite in="sc" in2="so" operator="in" result="sh"/>` : ''}<feMerge>${this.shadow ? '<feMergeNode in="sh"/>' : ''}<feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` : '';
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" overflow="hidden"><defs>${ol}${this.defs.join('')}</defs><g>${L.under.join('')}</g><g${s ? ` filter="url(#${id}ol)"` : ''}>${L.main.join('')}</g><g>${L.over.join('')}</g></svg>`;
  }
}

// ---------- things many pictures share ----------
// a ribbon with lettering across the bottom
function ribbon(K, str, { y = 236, w = 236, h = 50, c = ['#ff5a4d', '#d81f33', '#a00f2b'], back = '#6d0a22', trim = '#ffd45e', fnt = 'lilita-one', ink = ['#fffbe0', '#ffe37a', '#ffb52b'], bend = 9, t = 0, size = .8, gap = 1.5, gleam = -1 } = {}) {
  const x = 150 - w / 2, B = (u, v) => [u, v - bend * (1 - Math.pow((u - 150) / (w / 2), 2)) + 1.1 * Math.sin(TAU * t + u / 46)], tail = s => { const X = u => 150 + s * u, k = w / 2; return poly([[X(k - 22), y + 11], [X(k + 21), y + 15 + 1.5 * wave(t, 1, s * .2)], [X(k + 8), y + 15 + h / 2], [X(k + 21), y + 15 + h - 1 + 1.5 * wave(t, 1, s * .2)], [X(k - 22), y + 11 + h]]); };
  [-1, 1].forEach(s => { K.form(tail(s), [c[1], c[2]], { sh: [0, -9, back, .5] }); K.form(poly([[150 + s * (w / 2 - 22), y + h - 1], [150 + s * w / 2, y + h - 1], [150 + s * (w / 2 - 22), y + h + 11]]), back, { w: 3 }); });
  const n = 14, top = [], bot = []; for (let i = 0; i <= n; i++) { const u = x + w * i / n, e = i === 0 || i === n ? 0 : 1; top.push([...B(u, y), e]); bot.push([...B(u, y + h), e]); }
  const face = curve(top.concat(bot.reverse()));
  K.form(face, c, { sh: [0, -8, back, .55], rim: [0, 4, '#fff', .35], inside: () => {
    const l1 = [], l2 = []; for (let i = 0; i <= n; i++) { const u = x + 5 + (w - 10) * i / n; l1.push(B(u, y + 7)); l2.push(B(u, y + h - 7)); } K.stroke(curve(l1, false), trim, 2.4, .95); K.stroke(curve(l2, false), trim, 2.4, .95);
    if (gleam >= 0) K.fill(poly([[x - 60 + gleam * (w + 120), y - 20], [x - 32 + gleam * (w + 120), y - 20], [x - 62 + gleam * (w + 120), y + h + 10], [x - 90 + gleam * (w + 120), y + h + 10]]), '#fff', .45);
  } });
  const tx = fit(text(str, fnt, 80, { gap }), x + 14, y + h * (1 - size) / 2, w - 28, h * size).map(B);
  K.stroke(tx, K.line, 8.5); K.fill(tx.move(0, 2.6), K.line); K.fill(tx, ink); K.clip(tx, () => K.fill(box(x, y - 14, w, h * .46), '#fff', .32));
  return K;
}
// embers or sparks that rise and fade; `list` = how many, from a seeded shuffle, looping
function embers(K, t, n, { x = 150, y = 150, w = 100, up = 120, c = ['#ffe9a0', '#ffb52b', '#ff7a1a'], r = 4, seed = 3, sway = 12, layer = 'over' } = {}) {
  const R = rnd(seed); K.on(layer, () => { for (let i = 0; i < n; i++) { const p = R(), a = R(), b = R(), q = (t + p) % 1, X = x + (a - .5) * w + Math.sin(TAU * (q + b)) * sway, Y = y - q * up * (.6 + .5 * b), s = r * (.5 + b * .7) * Math.sin(Math.PI * Math.min(1, q * 1.05)); if (s > .3) { K.soft(oval(X, Y, s * 1.9), c[2], s * .9, .55); K.fill(oval(X, Y, s), c[i % 2], .95); } } });
}
// an eye: x,y middle, w,h size; look = pupil offset; open 0..1; lid colour covers it when it blinks
function eye(K, x, y, w, h, { iris = ['#ffe27a', '#f2a21e', '#a3500b'], open = 1, look = [0, 0], pupil = .42, slit = 0, tilt = 0, lid = '#e8862a', white = '#fff', line = K.line, lash = 5, gl = 1, round = false } = {}) {
  const s = Math.sign(x - 150) || 1, op = Math.max(.04, open), up = y - h * op * 1.02, dn = y + h * .86 * op, A = [[x - w, y + tilt * -s * 0 + (s > 0 ? tilt : -tilt) * -1, .35], [x - w * .1, up], [x + w, y + (s > 0 ? -tilt : tilt) * -1 * -1, .35], [x, dn]];
  const sh = round ? curve([[x - w, y], [x - w * .72, y - h * .74 * op], [x, up], [x + w * .72, y - h * .74 * op], [x + w, y], [x + w * .7, y + h * .68 * op], [x, y + h * op], [x - w * .7, y + h * .68 * op]]) : curve(A, true, .42); if (open < .16) { K.brush([[x - w, y - 1], [x, y + h * .32], [x + w, y - 1]], lash + 1, line, { a: .3, b: .3 }); return; }
  K.fill(sh, white); K.clip(sh, () => { const r = Math.min(w, h) * .98, ix = x + look[0], iy = y + look[1]; K.fill(oval(ix, iy, r), K.rad(iris, .5, .72, .7)); K.stroke(oval(ix, iy, r), line, 2.4, .85); K.fill(oval(ix, iy, slit ? r * slit : r * pupil * 1.25, r * (slit ? .82 : pupil * 1.25)), line); K.fill(box(x - w * 1.4, y - h * 1.5, w * 2.8, h * .95), line, .28); if (gl) { K.fill(oval(ix - r * .34, iy - r * .38, r * .3, r * .26), '#fff'); K.fill(oval(ix + r * .36, iy + r * .38, r * .14), '#fff', .85); } });
  K.stroke(sh, line, round ? 3.6 : 2.6); K.brush(round ? [[x - w, y - h * .1], [x - w * .72, y - h * .76 * op], [x, up], [x + w * .72, y - h * .76 * op], [x + w, y - h * .1]] : [A[0], A[1], A[2]], lash, line, { a: .35, b: .5, at: .6 });
}
module.exports = { TAU, n2, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, font, Sheet, ribbon, embers, eye, LINE };

// a ring of flame tongues round a ball: they turn, lick upwards and never repeat inside the loop
function tongues(t, { x = 150, y = 150, r = 70, len = 40, n = 9, swirl = .55, lift = 18, ph = 0, dir = 1, wob = .28, bias = .55 } = {}) {
  const st = TAU / n, p = [], at = (a, q, l = 0) => [x + Math.cos(a) * q, y + Math.sin(a) * q - l];
  for (let i = 0; i < n; i++) {
    const a = (i + t * dir) * st + ph, m = a + st * .5, L = len * (1 - bias * Math.sin(m) + wob * Math.sin(TAU * 2 * t + 3 * m) + wob * .6 * Math.sin(TAU * t * 3 + 5 * m)), up = clamp(L / len) * lift, sw = swirl * st * dir;
    p.push([...at(a, r), .9]); p.push(at(a + st * .3 + sw * .22, r + L * .36, up * .15)); p.push([...at(a + st * .55 + sw, r + L, up), 0]); p.push(at(a + st * .74 + sw * .2, r + L * .3, up * .12));
  }
  return curve(p);
}
// big playing-card letters: a dark edge, a metal rim, an inlaid face
function letter(K, str, { fnt = 'yeseva-one', face, rim = ['#fff3b0', '#ffd052', '#d98a1c', '#ffe08a'], pat, w = 214, h = 214, y = 43, x = 150 - w / 2, rw = 17, dark = K.line, gloss = .3, deep, bend, sk = 0, light = '#fff' } = {}) {
  let s = fit(text(str, fnt, 200, { gap: str.length > 1 ? -4 : 0 }), x + rw / 2, y + rw / 2, w - rw, h - rw); if (sk) s = s.map((u, v) => [u - (v - 150) * sk, v]); if (bend) s = s.map(bend);
  const b = s.box(), g = K.lin(rim, 0, b[1] - rw / 2, 0, b[1] + b[3] + rw / 2, true);
  K.stroke(s.move(0, 7), dark, rw + 5); K.stroke(s.move(0, 6), deep || '#8a4a10', rw); K.stroke(s, dark, rw + 5); K.stroke(s, g, rw); K.stroke(s.move(-.8, -1.6), '#fffbe0', rw - 6, .55); K.stroke(s, g, rw - 7.5); K.stroke(s, dark, 6.5);
  K.fill(s, face); K.clip(s, () => { if (pat) pat(b); K.crescent(s, -4, -7, dark, .38); K.crescent(s, 3.5, 5, light, .6); K.fill(curve([[b[0] - 30, b[1] - 30], [b[0] + b[2] + 30, b[1] - 30], [b[0] + b[2] + 30, b[1] + b[3] * .36], [b[0] + b[2] * .5, b[1] + b[3] * .47], [b[0] - 30, b[1] + b[3] * .4]]), light, gloss * .8); });
  return s;
}
Object.assign(module.exports, { tongues, letter });

// soft trim (fur, foam, smoke, cloud): many balls that share one outline. L = [[x, y, r]…]
Sheet.prototype.puffs = function (L, c, { w = 4.5, line = this.line, sh = '#b8a0c8', op = .5, dy = .28 } = {}) {
  this.put('<g>'); L.forEach(p => this.fill(oval(p[0], p[1], p[2] + w / 2), line)); this.put('</g>');
  L.forEach(p => this.fill(oval(p[0], p[1], p[2]), sh)); L.forEach(p => this.fill(oval(p[0] - p[2] * .06, p[1] - p[2] * dy, p[2] * .9), this.paint(c))); return this;
};
// a crackling spark: white heart, rays that jump from frame to frame, sparks thrown out in arcs
function sparkle(K, x, y, r, t, n = 16, seed = 5, c = ['#fff6c0', '#ffc63a', '#ff7a1a']) {
  const f = Math.round(t * n) % n, R = rnd(seed + f * 7.3), Q = rnd(seed * 3.1);
  K.on('over', () => {
    K.soft(oval(x, y, r * 1.25), c[2], r * .45, .75);
    for (let i = 0; i < 14; i++) { const p = Q(), a = Q() * TAU, v = r * (1.1 + Q() * 1.7), u = (t * 2 + p) % 1, X = x + Math.cos(a) * v * u, Y = y + Math.sin(a) * v * u + r * 1.1 * u * u, s = r * .11 * (1 - u) + .6; K.fill(oval(X, Y, s * 1.5), c[1], .95 * (1 - u * .6)); K.fill(oval(X, Y, s * .8), '#fff'); }
    const p = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * .5, l = r * (.75 + R() * .75); p.push([x + Math.cos(a) * l, y + Math.sin(a) * l], [x + Math.cos(a + .35) * r * .3, y + Math.sin(a + .35) * r * .3]); }
    K.fill(poly(p), c[1]); K.fill(poly(p.map(q => [x + (q[0] - x) * .68, y + (q[1] - y) * .68])), c[0]); K.fill(oval(x, y, r * .3), '#fff');
  });
}
Object.assign(module.exports, { sparkle });

// slow turning rays of light that fade away before the edge
Sheet.prototype.rays = function (x, y, r, c, a = 0, n = 12, op = .5) { return this; /* see soft() */ const g = this.rad([[0, c, op], [.45, c, op * .7], [1, c, 0]], x, y, r, true), k = TAU / n * .26; for (let i = 0; i < n; i++) { const q = a * TAU / n + i * TAU / n; this.fill(poly([[x, y], [x + Math.cos(q - k) * r * 1.05, y + Math.sin(q - k) * r * 1.05], [x + Math.cos(q + k) * r * 1.05, y + Math.sin(q + k) * r * 1.05]]), g); } return this; };
