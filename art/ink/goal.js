'use strict';
// Turbo Strikers: night-stadium blue, chrome, orange and electric cyan; speed lines and slanted lettering
const { TAU, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, Sheet, ribbon, embers, eye, tongues, letter, sparkle } = require('./kit');
const GOLD = ['#fff2ae', '#ffcf4d', '#e39a22', '#b4660f'], CHR = ['#ffffff', '#cfdcf2', '#7f93bd', '#e6eeff'], INK = '#0c1233', X = module.exports = {};
const art = (n, draw, o = {}) => { const run = f => t => { const K = new Sheet(); K.line = INK; f(K, t); return K.svg(); }; return { n, fps: 13, draw: run(draw), ...o, win: o.win && run(o.win) }; };

// the shield behind the four pictures, with speed lines streaming through it
function shield(K, c, t, k = 1) {
  const S = q => curve(mir([[150, 40, .3], [150 + 60 * q, 50, .3], [150 + 108 * q, 46 + 6 * (1 - q) * 10, 0], [150 + 116 * q, 120], [150 + 100 * q, 196], [150 + 52 * q, 250], [150, 150 + 126 * q, 0]].map((p, i) => i === 0 ? [150, 150 - 106 * q, .3] : i === 1 ? [150 + 60 * q, 150 - 100 * q, .4] : i === 2 ? [150 + 108 * q, 150 - 108 * q, 0] : i === 3 ? [150 + 118 * q, 150 - 28 * q] : i === 4 ? [150 + 100 * q, 150 + 50 * q] : i === 5 ? [150 + 54 * q, 150 + 100 * q] : p)));
  K.form(S(1.04), K.lin(CHR), { sh: [-5, -8, '#3a4a7a', .55], rim: [4, 5, '#fff', .9] }); const F = S(.92);
  K.form(F, K.lin(c, 0, 0, .4, 1), { w: 4, sh: [0, 9, '#050a26', .4], inside: () => { const R = rnd(7); for (let i = 0; i < 11; i++) { const y = 50 + R() * 200, l = 50 + R() * 90, u = (t * k + R()) % 1, x = 330 - u * 420; K.fill(poly([[x, y], [x + l, y - l * .16], [x + l + 14, y - l * .16 + 4 + R() * 7], [x, y + 3]]), '#fff', .16 + .16 * R()); } K.fill(poly([[40, 40], [140, 30], [60, 260], [-20, 260]]), '#fff', .1); } });
}
// a jet of exhaust flame along +x from 0,0 (draw it inside a group that places it)
function jet(K, x, y, l, w, t, ang = 0, c = ['#ff4a1a', '#ff9a1f', '#ffe27a', '#ffffff'], ph = 0) {
  K.turn(ang, x, y, () => c.forEach((q, i) => { const k = [1, .78, .55, .3][i], L = l * k * (1 + .14 * wave(t, 4, ph + i * .13)), W = w * [1, .74, .5, .28][i], b = W * .35 * wave(t, 3, ph + .2); K.fill(curve([[x, y - W / 2, .4], [x - L * .35, y - W * .56], [x - L * .75, y - W * .2 + b * .5], [x - L, y + b, 0], [x - L * .7, y + W * .28 + b * .5], [x - L * .3, y + W * .54], [x, y + W / 2, .4]]), q); }));
}
// a football seen from the front, turned by a (0..1 = one full roll to the next matching patch)
function ball(K, x, y, r, a = 0, { c = ['#ffffff', '#eaf1ff', '#a9bbe0'], p = ['#2a3566', '#0e1638'], w = 5, seam = '#5a6a9a' } = {}) {
  const B = oval(x, y, r); K.form(B, K.rad(c, .36, .28, .8), { w, inside: () => {
    // an icosahedron's twelve corners are the dark patches; turn it and keep the ones facing us
    const g = (1 + Math.sqrt(5)) / 2, V = []; [-1, 1].forEach(s => [-g, g].forEach(q => V.push([0, s, q], [s, q, 0], [q, 0, s]))); const L = Math.hypot(1, g), ax = 1.05 + 0 * a, sx = Math.sin(ax), cx = Math.cos(ax), sa = Math.sin(a * TAU), ca = Math.cos(a * TAU);
    const T = v => { let [q, u, z] = v.map(k => k / L); [q, z] = [q * ca + z * sa, z * ca - q * sa];[u, z] = [u * cx - z * sx, z * cx + u * sx]; return [q, u, z]; }, N = V.map(T);
    N.forEach((v, i) => { const near = N.map((q, j) => [Math.hypot(q[0] - v[0], q[1] - v[1], q[2] - v[2]), j]).filter(q => q[1] !== i).sort((m, n) => m[0] - n[0]).slice(0, 5).map(q => N[q[1]]);
      if (v[2] < -.35) return; const cs = near.map(q => { const k = .33, m = [lerp(v[0], q[0], k), lerp(v[1], q[1], k), lerp(v[2], q[2], k)], l = Math.hypot(...m); return m.map(e => e / l); });
      near.forEach((q, j) => { const m = [v[0] + q[0], v[1] + q[1], v[2] + q[2]], l = Math.hypot(...m), M = m.map(e => e / l), a0 = cs[j]; if (M[2] > -.1) K.stroke(poly([[x + a0[0] * r, y + a0[1] * r], [x + M[0] * r, y + M[1] * r]], false), seam, r * .05); });
      if (v[2] > -.12) { const e = cs.map(q => [Math.atan2(q[1] - v[1], q[0] - v[0]), q]).sort((m, n) => m[0] - n[0]).map(q => [x + q[1][0] * r, y + q[1][1] * r]); const cen = e.reduce((m, q) => [m[0] + q[0] / 5, m[1] + q[1] / 5], [0, 0]); e.sort((m, n) => Math.atan2(m[1] - cen[1], m[0] - cen[0]) - Math.atan2(n[1] - cen[1], n[0] - cen[0])); K.fill(poly(e), K.lin(p)); K.stroke(poly(e), seam, r * .045); } });
    K.crescent(B, -r * .16, -r * .2, '#2a3a78', .42); K.crescent(B, r * .07, r * .09, '#fff', .8);
  } }); K.fill(brush([[x - r * .66, y - r * .24], [x - r * .5, y - r * .56], [x - r * .16, y - r * .74]], r * .15), '#fff', .95);
}

// ---------- boost orb: a flame turning inside a glass ball ----------
X.O = art(18, (K, t) => {
  const cy = 142; K.on('under', () => K.soft(oval(150, cy, 118), '#ff9a2a', 17, .42 + .12 * wave(t, 2)));
  // the pad it floats over
  K.form(oval(150, 254, 74, 20), ['#7f93bd', '#26335f'], { w: 5 }); K.form(oval(150, 249, 74, 20), CHR.slice(0, 3), { w: 4 }); K.form(oval(150, 249, 54, 13), ['#ff9a1f', '#ffe27a'], { w: 3.5 }); K.fill(oval(150, 249, 36, 7), '#fff', .7 + .3 * wave(t, 2));
  const by = cy + 4 * wave(t), G = oval(150, by, 92);
  K.form(G, K.rad([[0, '#fff3b0'], [.35, '#ffb52a'], [.72, '#e8501a'], [1, '#8c1f1a']], .5, .62, .62), { w: 5.5, inside: () => {
    const fl = (r, len, c, ph, y0) => K.fill(tongues(t, { x: 150, y: y0, r, len, n: 7, swirl: .4, lift: len * .7, ph, bias: .9, wob: .3 }), c); fl(46, 40, '#ff6a1a', 0, by + 26); fl(36, 36, '#ffa51f', .3, by + 30); fl(26, 30, '#ffdf5a', .6, by + 34); fl(15, 20, '#fffbe0', .2, by + 38);
    K.crescent(G, 0, -12, '#6d0f1a', .35); K.crescent(G, 5, 7, '#ffe9b0', .8);
  } });
  K.fill(brush([[84, by - 26], [98, by - 58], [132, by - 76]], 17), '#fff', .92); K.fill(oval(80, by - 4, 6, 9), '#fff', .85); K.fill(brush([[206, by + 48], [186, by + 66], [160, by + 74]], 9), '#fff', .55);
  // a chrome ring sweeps round it
  const tilt = -14; K.turn(tilt, 150, by, () => { const front = curve([[34, by + 4], [70, by + 32], [150, by + 42], [230, by + 32], [266, by + 4]], false); K.stroke(front, INK, 19); K.stroke(front, K.lin(CHR, 0, by, 0, by + 50, true), 11.5); K.stroke(front.move(0, -2.4), '#fff', 3, .95); const u = t; const q = along([[34, by + 4], [70, by + 32], [150, by + 42], [230, by + 32], [266, by + 4]], 40)[Math.round(u * 39)]; K.glint(q[0], q[1], 20 * Math.sin(u * Math.PI) + 3); });
  embers(K, t, 9, { y: 96, w: 150, up: 90, r: 5, seed: 12 });
}, { fps: 15 });

// ---------- the cars ----------
function car(K, t, c, { win = 0, flip = false } = {}) {
  const b = 2 * wave(t, 3), body = () => {
    const spin = t * 2, wheel = (x, y, rx, ry) => { K.form(oval(x, y, rx, ry), ['#3a4470', '#10163a'], { w: 5 }); K.form(oval(x + 2, y, rx * .66, ry * .66), CHR.slice(0, 3), { w: 3.5 }); for (let i = 0; i < 5; i++) { const a = (i / 5 + spin / 5 * (win ? 2 : 1)) * TAU; K.brush([[x + 2, y], [x + 2 + Math.cos(a) * rx * .58, y + Math.sin(a) * ry * .58]], 6.5, INK, { a: .5, b: 1 }); } K.fill(oval(x + 2, y, rx * .2, ry * .2), c[1]); K.stroke(oval(x, y, rx * .86, ry * .86), '#5a6aa0', 2); };
    // flames
    jet(K, 40, 166, 56 + 26 * win, 38 + 10 * win, t, 6, undefined, 0); jet(K, 46, 190, 42 + 22 * win, 25, t, 4, ['#1f6bff', '#4ab8ff', '#baf0ff', '#fff'], .4);
    // far wheels
    K.fill(oval(246, 206, 16, 22), INK); K.fill(oval(128, 216, 16, 22), INK);
    // wing
    K.brush([[52, 112], [58, 136]], 9, INK, { a: 1, b: 1 }); K.brush([[82, 106], [88, 134]], 9, INK, { a: 1, b: 1 }); K.form(curve([[18, 102, .1], [30, 94, .2], [98, 86, .2], [108, 92, .1], [104, 104, .1], [28, 116, .1]]), c.slice(0, 3), { w: 5, rim: [0, 4, '#fff', .8] });
    // body: a low wedge, nose to the right
    const B = curve([[34, 156, .3], [42, 138, .3], [66, 128], [104, 128], [130, 110], [162, 104], [192, 112], [214, 132], [262, 146], [292, 170, .2], [296, 188, .2], [280, 198, .2], [120, 210, .3], [44, 200, .3], [32, 180, .3]]);
    K.form(B, K.lin([c[0], c[1], c[2]], 0, 0, .1, 1), { w: 5.5, sh: [[0, -14, c[3], .5]], rim: [-3, 6, '#fff', .6], inside: () => {
      K.fill(curve([[30, 178], [120, 176], [220, 160], [300, 168], [300, 182], [220, 176], [120, 192], [30, 192]]), '#fff', .95); K.fill(curve([[30, 186], [120, 184], [220, 170], [300, 176], [300, 182], [220, 176], [120, 192], [30, 192]]), c[3], .35);
      K.fill(curve([[46, 140], [66, 131], [104, 131], [130, 114], [150, 110], [132, 124], [108, 140], [60, 146]]), '#fff', .5);
      K.fill(poly([[222, 132], [262, 146], [276, 162], [232, 150]]), '#fff', .3);
    } });
    // cockpit
    K.form(curve([[116, 134, .2], [136, 116], [164, 110], [188, 118], [208, 136, .2], [172, 141], [138, 142]]), ['#7fe4ff', '#2358b8', '#101c4e'], { w: 4.5, inside: () => { K.fill(poly([[146, 104], [160, 104], [144, 146], [128, 146]]), '#fff', .75); K.fill(poly([[167, 104], [173, 104], [158, 146], [151, 146]]), '#fff', .6); } });
    // intake, light, number
    K.form(curve([[88, 150, .2], [120, 146, .2], [112, 162, .2], [84, 164, .2]]), [INK, '#26335f'], { w: 3 }); K.form(curve([[246, 152, .2], [270, 160, .3], [266, 170, .2], [248, 166, .3]]), ['#fff', '#aef2ff'], { w: 3.4 }); K.on('over', () => K.soft(oval(268, 162, 16, 10), '#aef2ff', 6, .5 + .3 * wave(t, 2)));
    K.form(oval(178, 160, 17), '#fff', { w: 4 }); let N = fit(text(c[4], 'racing-sans-one', 40), 167, 149, 22, 22); if (flip) N = N.flip(178); K.fill(N, c[1]); K.stroke(N, INK, 1.6);
    const arch = (x, y, r) => K.form(curve([[x - r - 6, y + 6, .2], [x - r - 2, y - r * .5], [x - r * .4, y - r - 6], [x + r * .5, y - r - 4], [x + r + 4, y - r * .4], [x + r + 8, y + 4, .2], [x + r - 6, y + 6, .2], [x, y - r * .5], [x - r + 6, y + 6, .2]]), [c[0], c[1]], { w: 4.5, rim: [0, 4, '#fff', .8] }); wheel(88, 202 - b * .6, 35, 36); arch(88, 198 - b * .3, 37); wheel(234, 197 - b * .5, 31, 32); arch(234, 193 - b * .3, 33);
    // skirt
    K.brush([[120, 214], [198, 208]], 8, INK, { a: .7, b: .7 });
  };
  K.group((flip ? 'translate(300 0) scale(-1 1) ' : '') + `translate(${(39 + 3 * wave(t, 2) + 4 * win).toFixed(2)} ${(b + 14).toFixed(2)}) scale(.86)`, () => K.turn(-7 - 5 * win * Math.abs(wave(t, 1)), 90, 210, body));
}
const carCard = (bg, c, flip) => [(K, t) => { shield(K, bg, flip ? t : t, 1); car(K, t, c, { flip }); }, (K, t) => { shield(K, bg, t, 2); car(K, t, c, { flip, win: 1 }); embers(K, t, 10, { x: flip ? 250 : 50, y: 210, w: 60, up: 120, r: 5, seed: 4 }); }];
{ const a = carCard(['#5a8cff', '#2a3fc0', '#141c66'], ['#ffd08a', '#ff7f1f', '#d8480f', '#7a1c0c', '7'], false), b = carCard(['#ffb06a', '#e8602a', '#7a1c2c'], ['#9fdcff', '#2a7cff', '#1a3fc8', '#0f1f6a', '3'], true); X.P1 = art(20, a[0], { win: a[1] }); X.P2 = art(20, b[0], { win: b[1] }); }

// ---------- ball, wheel ----------
X.P3 = art(20, (K, t) => { shield(K, ['#6ff0c8', '#12a08c', '#0a4a5c'], t); const h = Math.abs(Math.sin((t + .25) * TAU)), y = 164 - 26 * h, sq = 1 - .09 * Math.max(0, 1 - h * 5); K.fill(oval(150, 246, 62 - 18 * h, 9), INK, .55); K.zoom(1 / sq, sq, 150, y + 84, () => K.turn(12, 150, y, () => ball(K, 150, y, 84, t / 5))); });
X.P4 = art(16, (K, t) => { shield(K, ['#d49aff', '#7a3ce0', '#2c1470'], t); const x = 150, y = 150; // a tyre throwing sparks
  K.form(oval(x + 9, y + 4, 98), ['#26305c', '#0a0f2c'], { w: 5.5 }); const T = (r, k) => { const p = [], n = 18; for (let i = 0; i < n; i++) [[.04, 0], [.12, 1], [.5, 1], [.58, 0], [.8, 0]].forEach(([u, h]) => { const a = ((i + u) / n + t / n * 2) * TAU, q = r - k + h * k; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }); return poly(p); };
  K.form(T(100, 8), K.rad(['#5a6699', '#2a3260', '#141a40'], .36, .3, .8), { w: 5, rim: [4, 5, '#9fb0e6', .6] }); K.stroke(oval(x, y, 78), '#0c1233', 5); K.stroke(oval(x, y, 72), '#ffb03a', 5);
  K.form(oval(x, y, 64), K.lin(CHR), { w: 5 }); K.form(oval(x, y, 53), ['#141a44', '#2c3878'], { w: 4 }); K.fill(oval(x, y, 44), '#d8302a', .9); K.stroke(oval(x, y, 36), '#7a1420', 6, .8);
  for (let i = 0; i < 5; i++) K.turn((i + t) * 72, x, y, () => K.form(curve([[x - 9, y - 8, .3], [x - 15, y - 56, .3], [x, y - 60], [x + 15, y - 56, .3], [x + 9, y - 8, .3]]), K.lin(['#ffe08a', '#ff9a2a', '#e05a14']), { w: 4, sh: [-4, 0, '#7a1c0c', .5], rim: [3, 0, '#fff', .6] }));
  K.form(oval(x, y, 17), K.rad(CHR.slice(0, 3)), { w: 4.5 }); K.fill(star(x, y, 9, .5, 5), '#ff7f1f'); K.fill(brush([[70, 120], [86, 86], [118, 64]], 12), '#fff', .6);
  K.on('over', () => { const R = rnd(4); for (let i = 0; i < 16; i++) { const u = (t + R()) % 1, a = -.05 - R() * .7, v = 60 + R() * 60, X = 118 - Math.cos(a) * v * u, Y = 244 + Math.sin(a) * v * u + 26 * u * u, q = 16 * (1 - u * .5); K.brush([[X, Y], [X + Math.cos(a) * q, Y - Math.sin(a) * q - 10 * u]], 6 * (1 - u) + 1.4, i % 2 ? '#fff0a0' : '#ffa53a', { a: .2, b: .8 }); } });
});

// ---------- wild cup, kickoff ----------
const cup = (K, t, win) => {
  K.on('under', () => { K.soft(oval(150, 120, 112), '#4ab0ff', 20, .35 + .15 * win); if (win) K.rays(150, 118, 156, '#ffe27a', t, 12, .6); });
  const by = win ? 62 - 34 * Math.abs(wave(t, 1)) : 60 - 3 * wave(t); ball(K, 150, by, 44, t / 5 * (win ? 2 : 1), { w: 4.5 });
  K.turn(win ? 4 * wave(t, 2) : 0, 150, 220, () => {
    [-1, 1].forEach(s => { const H = curve([[150 + s * 58, 100], [150 + s * 98, 88], [150 + s * 112, 116], [150 + s * 88, 150], [150 + s * 44, 164]], false); K.stroke(H, INK, 21); K.stroke(H, K.lin(GOLD, 0, 80, 0, 170, true), 13); K.stroke(H.move(-1, -2.4), '#fffbe0', 3.4, .9); });
    K.form(curve([[136, 178, .2], [164, 178, .2], [170, 206, .3], [190, 222, .2], [190, 236, .2], [110, 236, .2], [110, 222, .2], [130, 206, .3]]), GOLD, { sh: [-6, -4, '#7a3c08', .5] });
    const C = curve(mir([[150, 82, .3], [214, 80, 0], [214, 112], [200, 154], [172, 182], [150, 188]])); K.form(C, K.lin(['#ffe27a', '#fff8d0', '#ffc93e', '#d98a1c'], 0, 0, 1, .3), { w: 5.5, sh: [[-12, -10, '#7a3c08', .45]], rim: [6, 4, '#fffbe0', .8], inside: () => { K.fill(brush([[104, 96], [108, 130], [126, 160]], 13), '#fff', .85); const g = (t * 1.5) % 1.5; K.fill(poly([[40 + g * 220, 60], [64 + g * 220, 60], [34 + g * 220, 200], [10 + g * 220, 200]]), '#fff', .5); } });
    K.fill(star(156, 130, 27, .48, 5), '#8a4508'); K.fill(star(154, 127, 27, .48, 5), K.lin(['#fff', '#ffe9a0'])); K.stroke(star(154, 127, 27, .48, 5), INK, 3.4);
    K.form(curve([[80, 84], [96, 74], [150, 70], [204, 74], [220, 84], [204, 94], [150, 98], [96, 94]]), GOLD.slice(0, 3), { w: 5, rim: [0, 4, '#fffbe0', .9] }); K.fill(curve([[96, 84], [150, 78], [204, 84], [150, 90]]), '#8a4508', .75);
  });
  K.glint(100, 96, 18 * pulse(t, .4, .14)); K.glint(200, 150, 15 * pulse(t, .75, .14));
  ribbon(K, 'WILD', { y: 226, c: ['#6fc0ff', '#1f6bff', '#1636b0'], back: '#0a1a66', trim: '#d8ecff', fnt: 'lilita-one', t, gleam: t * 1.6 - .3 });
};
X.W = art(20, (K, t) => cup(K, t, 0), { win: (K, t) => cup(K, t, 1) });
X.S = art(20, (K, t) => { // the kickoff: a ball on the spot, whistle ready
  K.on('under', () => K.soft(oval(150, 130, 116, 100), '#3ae08a', 18, .3 + .1 * wave(t, 2)));
  K.form(curve([[30, 196], [70, 160], [150, 148], [230, 160], [270, 196], [230, 232], [150, 242], [70, 232]]), ['#7df08a', '#22b05a', '#0c6a40'], { w: 5.5, sh: [0, -10, '#063a2a', .5], inside: () => { for (let i = 0; i < 6; i++) if (i % 2) K.fill(poly([[i * 50, 140], [i * 50 + 50, 140], [i * 50 + 34, 250], [i * 50 - 20, 250]]), '#fff', .13); K.stroke(oval(150, 196, 84, 32), '#fff', 5, .95); K.brush([[24, 196], [276, 196]], 5, '#fff', { a: 1, b: 1 }); } });
  const h = pulse(t, .5, .5), y = 142 - 34 * h; K.fill(oval(150, 200, 46 - 14 * h, 11 - 3 * h), '#052a20', .5); K.zoom(1 + .06 * (1 - h) * pulse(t, 0, .1), 1 - .1 * pulse(t, 0, .1), 150, 206, () => ball(K, 150, y, 62, t / 5));
  if (t < .16 || t > .94) K.on('over', () => { const u = ((t + .06) % 1) / .22; K.stroke(oval(150, 202, 40 + 80 * u, 12 + 26 * u), '#fff', 6 * (1 - u), 1 - u); });
  [[-1, 62, 88], [1, 238, 88]].forEach(([s, x, y0]) => { const u = pulse(t, .5, .3); K.on('over', () => [0, 1, 2].forEach(i => K.brush([[x + s * 0, y0 + i * 22], [x + s * (18 + 14 * u), y0 - 8 + i * 22 + (i - 1) * 6]], 6, '#d8fff0', { a: .2, b: .2, op: .35 + .6 * u }))); });
  ribbon(K, 'KICKOFF', { y: 224, c: ['#ffb06a', '#ff6a1f', '#c8360f'], back: '#6d1408', trim: '#ffe9b0', t, gleam: t * 1.6 - .3, w: 244 });
});
['A', 'K', 'Q', 'J', 'T', 'N'].forEach((k, i) => { const F = [['#ffb45e', '#ff6a1a', '#b8300c'], ['#7fc4ff', '#2468ff', '#122a9c'], ['#8ff5a4', '#14b45c', '#085a44'], ['#e0a0ff', '#8f3cf0', '#441494'], ['#ffec8a', '#ffb81a', '#c0620a'], ['#9ffaff', '#12b4d0', '#0a4f84']][i];
  X[k] = art(1, K => letter(K, { T: '10', N: '9' }[k] || k, { fnt: 'racing-sans-one', face: F, rim: CHR, deep: '#2a3870', rw: 18, gloss: .26, sk: k === 'T' ? .06 : .1, pat: b => { for (let q = 0; q < 6; q++) K.fill(poly([[b[0] - 20, b[1] + b[3] * (.56 + q * .09)], [b[0] + b[2] + 20, b[1] + b[3] * (.46 + q * .09)], [b[0] + b[2] + 20, b[1] + b[3] * (.485 + q * .09)], [b[0] - 20, b[1] + b[3] * (.6 + q * .09)]]), '#fff', .17); } })); });
Object.defineProperty(X, 'kit', { value: { ball, CHR, GOLD, INK } }); // shared with props.js
