'use strict';
// Jade Dragon Link: brush-inked court painting, jade, gold and vermilion
const { TAU, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, Sheet, ribbon, embers, eye, tongues, letter } = require('./kit');
const GOLD = ['#fff2ae', '#ffcf4d', '#e39a22', '#b4660f'], X = module.exports = {};
const art = (n, draw, o = {}) => { const run = f => t => { const K = new Sheet(); f(K, t); return K.svg(); }; return { n, fps: 12, draw: run(draw), ...o, win: o.win && run(o.win) }; };

// a scroll cloud, the kind on silk robes
function cloud(K, x, y, s, c = ['#fff', '#cfe8ff'], line = K.line, f = 1) {
  const P = [[-46, 12, 0], [-52, 0], [-40, -10], [-30, -8], [-26, -24], [-6, -30], [10, -20], [16, -26], [32, -22], [34, -8], [48, -8], [54, 4], [46, 12, 0]].map(p => [x + p[0] * s * f, y + p[1] * s, ...p.slice(2)]);
  K.form(curve(P), c, { w: 3, line, sh: [0, -4 * s, '#5a86c8', .35] }); const q = (a, w) => K.brush(a.map(p => [x + p[0] * s * f, y + p[1] * s]), w * s, line, { a: .2, b: .5 });
  q([[-34, 2], [-42, -3], [-36, -8], [-28, -3], [-30, 4]], 4); q([[4, -2], [-8, -4], [-8, -18], [6, -18], [8, -8]], 4.5); q([[32, 2], [40, -2], [34, -9], [26, -4]], 4);
}
// the round window behind the four pictures
function moon(K, c, t = 0, seed = 1) {
  const R = 112, cx = 150, cy = 160; K.form(oval(cx, cy, R + 13), GOLD, { sh: [-5, -8, '#7a3c08', .5], rim: [4, 5, '#fffbe0', .8] }); K.form(oval(cx, cy, R), K.rad(c, .5, .3, .85), { w: 4, sh: [0, 9, '#1a0830', .35], inside: () => { const r = rnd(seed); for (let i = 0; i < 9; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; K.fill(oval(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.4 + r() * 1.6), '#fff', .25 + .4 * r()); } } });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.fill(oval(cx + Math.cos(a) * (R + 6.5), cy + Math.sin(a) * (R + 6.5), 2.7), '#8a4508'); K.fill(oval(cx + Math.cos(a) * (R + 6.5) - .7, cy + Math.sin(a) * (R + 6.5) - .9, 1.5), '#fff3b0'); }
}

X.O = art(18, (K, t) => { // the fireball: a pearl wrapped in living flame
  K.on('under', () => K.soft(oval(150, 156, 112), '#ff7a1a', 16, .38 + .1 * wave(t, 2)));
  K.line = '#7d0f12'; const y = 162;
  K.form(tongues(t, { y, r: 80, len: 40, n: 9, lift: 22 }), K.lin(['#ff6a1f', '#f0301a', '#b80f1f'], 0, 20, 0, 260, true), { w: 0, sh: [-6, -9, '#7d0f12', .45] });
  K.fill(tongues(t, { y: y + 2, r: 71, len: 34, n: 9, lift: 19, ph: .2 }), K.lin(['#ffc23a', '#ff8a1c', '#ff5a16'], 0, 40, 0, 250, true));
  K.fill(tongues(t, { y: y + 3, r: 62, len: 25, n: 9, lift: 15, ph: .42 }), K.lin(['#fff0a0', '#ffd23f', '#ffae24'], 0, 60, 0, 240, true));
  const B = oval(150, y + 3, 60); K.form(B, K.rad(['#fffbe2', '#ffe37a', '#ffae2b', '#f0651a'], .42, .34, .72), { w: 0, inside: () => { for (let k = 0; k < 3; k++) { const a = TAU * (t / 3 + k / 3), p = []; for (let i = 0; i < 7; i++) { const u = i / 6, g = a + u * 2.4, r = 62 * (1 - u * .72); p.push([150 + Math.cos(g) * r, y + 3 + Math.sin(g) * r]); } K.fill(brush(p, 17, { a: .9, b: 0, at: .2 }), k ? '#ff9a24' : '#ff7a1a', .5); } }, rim: [5, 7, '#fffce8', .75] });
  K.fill(brush([[112, 138], [122, 122], [140, 114]], 9), '#fff', .9);
  embers(K, t, 9, { y: 110, w: 150, up: 95, r: 5 });
});

X.S = art(20, (K, t) => { // the bonus gong: a mallet swings in, the bronze rings
  const hit = .18, since = (t - hit + 1) % 1, ring = Math.exp(-since * 5), sw = 5 * Math.sin(since * TAU * 3) * ring;
  const post = x => { K.form(box(x - 11, 52, 22, 178, 5), ['#ff5a4d', '#cf1f2f', '#8c0f28'], { sh: [6, 0, '#5a0820', .5], rim: [3, 0, '#ffb0a0', .8] }); [64, 208].forEach(y => K.form(box(x - 14, y, 28, 13, 4), GOLD, { w: 3.5 })); };
  K.form(curve([[18, 52, 0], [40, 46], [150, 38], [260, 46], [282, 52, 0], [276, 28, 0], [250, 32], [150, 22], [50, 32], [24, 28, 0]]), ['#ff6a55', '#d5232f', '#8c0f28'], { sh: [0, -7, '#5a0820', .5], rim: [0, 4, '#ffc0a8', .9] });
  post(48); post(252); [30, 270].forEach(x => K.form(oval(x, 38, 9), GOLD, { w: 3.5 }));
  K.turn(sw, 150, 40, () => {
    [[112, 74, 122, 42], [188, 74, 178, 42]].forEach(a => K.brush([[a[0], a[1]], [a[2], a[3]]], 8, '#a01530', { a: 1, b: 1 }));
    const c = [150, 132], G = oval(c[0], c[1], 78);
    K.form(G, K.rad(['#fff0a8', '#ffcf55', '#e2932a', '#a85a14'], .36, .3, .8), { sh: [-7, -10, '#7a3408', .55], rim: [5, 6, '#fffbe0', .85] });
    K.stroke(oval(c[0], c[1], 63), '#9a5210', 4.5); K.stroke(oval(c[0] + 1, c[1] + 1.6, 63), '#fff1b0', 2, .7);
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; K.fill(oval(c[0] + Math.cos(a) * 70, c[1] + Math.sin(a) * 70, 2.6), '#8a4508'); }
    const D = oval(c[0], c[1], 54); K.fill(D, K.rad(['#ffe28a', '#eda636', '#c4761c'], .4, .35, .8)); K.clip(D, () => { for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + .4; K.brush(Array.from({ length: 7 }, (_, i) => { const u = i / 6, g = a + u * 3.6, r = 46 - u * 30 + (u < .15 ? 0 : 0); return [c[0] + Math.cos(a) * 27 + Math.cos(g) * r * .42, c[1] + Math.sin(a) * 27 + Math.sin(g) * r * .42]; }), 5, '#9a5210', { a: .3, b: .6 }); } });
    K.form(oval(c[0], c[1], 21), K.rad(['#fffbe0', '#ffd661', '#d98a22'], .36, .3, .8), { w: 4, sh: [-3, -5, '#8a4508', .5] }); K.fill(oval(c[0] - 6, c[1] - 7, 6, 4.5), '#fff', .9);
    K.fill(brush([[88, 118], [98, 90], [122, 70]], 10), '#fff', .75);
  });
  const m = pulse(t, hit, .2); if (m > 0) K.turn(lerp(46, 0, m), 330, 120, () => { K.brush([[330, 190], [186, 146]], 11, '#7a3a12', { a: 1, b: 1 }); K.form(oval(184, 144, 21, 19), ['#ff7a6a', '#d5232f', '#8c0f28'], { sh: [-4, -6, '#5a0820', .5] }); K.stroke(oval(184, 144, 13, 11), '#ffd45e', 3); });
  if (ring > .1) K.on('over', () => [0, .16, .32].forEach(q => { const u = since * 1.5 - q; if (u > 0 && u < .8) K.stroke(oval(150, 132, 60 + u * 105), '#ffe9a0', 6 * (1 - u / .8), .8 * (1 - u / .8)); }));
  ribbon(K, 'BONUS', { y: 222, c: ['#2fd08a', '#0f9a66', '#066048'], back: '#033c34', t, gleam: (t * 1.6 - .5) });
});

X.P4 = art(20, (K, t) => { // the lantern
  moon(K, ['#3fc6b4', '#137e86', '#0a3f5c'], t, 4); cloud(K, 74, 222, .8, ['#e8fbff', '#9fdcec']); cloud(K, 236, 118, .55, ['#e8fbff', '#9fdcec'], K.line, -1);
  const a = 5.5 * wave(t), fl = .5 + .3 * wave(t, 3) + .2 * wave(t, 5, .3);
  K.turn(a, 150, 14, () => {
    K.brush([[150, 8], [150, 48]], 6, '#b87414', { a: 1, b: 1 });
    // tassel hangs a little behind the swing
    K.turn(-a * 1.6 - 3 * wave(t, 1, .2), 150, 222, () => { K.form(oval(150, 232, 9), ['#5fe0a8', '#139a70'], { w: 3.5 }); const T = curve([[140, 240, 0], [160, 240, 0], [166, 276], [163, 292, 0], [150, 288], [137, 292, 0], [134, 276]]); K.form(T, ['#ff6a55', '#c81a30'], { sh: [5, 0, '#6d0a22', .45], inside: () => [142, 150, 158].forEach(x => K.brush([[x, 246], [150 + (x - 150) * 1.35, 288]], 2.6, '#8c0f28', { a: .6 })) }); });
    K.soft(oval(150, 140, 92, 86), '#ffb648', 14, .25 + .25 * fl);
    const L = curve([[112, 64, .55], [188, 64, .55], [228, 88], [247, 140], [228, 194], [188, 218, .55], [112, 218, .55], [72, 194], [53, 140], [72, 88]]);
    K.form(L, K.rad([[0, '#fff1a8'], [.25, '#ffb14a'], [.6, '#f2402f'], [1, '#a80f2c']], .5, .55, .62), { sh: [-9, -8, '#6d0a22', .5], inside: () => {
      [.36, .74].forEach(k => [-1, 1].forEach(s => K.brush([[150 + s * 30 * k, 64], [150 + s * 96 * k, 140], [150 + s * 30 * k, 218]], 4, '#8c0f28', { a: .8, b: .8 }))); K.brush([[150, 64], [150, 218]], 4, '#8c0f28', { a: .9, b: .9 });
      K.fill(oval(150, 146, 60, 62), '#ffe58a', .18 + .3 * fl);
    }, rim: [6, 5, '#ffd0a0', .7] });
    // a gold blossom on the front
    for (let i = 0; i < 5; i++) K.turn(i * 72, 150, 141, () => K.form(curve([[150, 137, 0], [136, 118], [143, 104], [150, 108, 0], [157, 104], [164, 118]]), ['#fff3b8', '#ffc53a'], { w: 3, line: '#8c0f28' })); K.form(oval(150, 141, 8), '#e2412f', { w: 3, line: '#8c0f28' });
    [[104, 50, 92, 20], [108, 210, 84, 18]].forEach(b => K.form(box(b[0], b[1], b[2], b[3], 7), GOLD, { sh: [0, -5, '#8a4508', .5], rim: [0, 3, '#fffbe0', .9] }));
    K.fill(brush([[78, 128], [86, 98], [108, 80]], 11), '#fff', .8); K.fill(oval(76, 146, 4.5, 7), '#fff', .7);
  });
  K.glint(212, 82, 16 * pulse(t, .3, .16));
});
['A', 'K', 'Q', 'J', 'T', 'N'].forEach((k, i) => { const F = [['#ff8a6a', '#e02c34', '#8f0c2c'], ['#7cc4ff', '#2a6be0', '#152f94'], ['#8ff0b0', '#16a868', '#075a48'], ['#dc9cff', '#8b3fdc', '#461590'], ['#ffe07a', '#f59a1e', '#b04a0c'], ['#8ff4ee', '#16aeb8', '#0a5a78']][i];
  X[k] = art(1, K => letter(K, { T: '10', N: '9' }[k] || k, { face: F, fnt: 'berkshire-swash', pat: b => { for (let i = 0; i < 3; i++) K.fill(brush(Array.from({ length: 7 }, (_, j) => [b[0] - 10 + (b[2] + 20) * j / 6, b[1] + b[3] * (.62 + i * .15) + 7 * Math.sin(j * 1.9 + i * 2)]), 9 - i, { a: .3, b: .3 }), '#fff', .2); } })); });

// ---------- tiger ----------
function tiger(K, t, roar = 0) {
  const yaw = 7 * wave(t, 1, .1), nod = 2.5 * wave(t, 2, .2) * (1 - roar), bl = 1 - Math.max(pulse(t, .44, .05), pulse(t, .56, .05)) * (1 - roar), Y = 6, ink = '#2a0f1c';
  const O = ['#ffc25a', '#f98a1f', '#d95a12'], cx = 150, at = (x, y, d = 0) => [cx + x + yaw * d, y + Y + nod * d * .5];
  const A = (pts, d) => pts.map(p => [...at(p[0], p[1], d), ...p.slice(2)]), M = (half, d) => A(mir(half, 0), d), S = (pts, s) => pts.map(p => [p[0] * s, ...p.slice(1)]);
  K.turn(wave(t, 1) * 2.2 + roar * 3 * wave(t, 6), 150, 250, () => {
    // shoulders and a jade collar
    K.form(curve(A(mir([[0, 196], [52, 198], [94, 214], [112, 218, .4], [88, 247], [48, 270], [0, 277]], 0), 0)), O, { sh: [0, -10, '#8f2f0c', .5], inside: () => [-1, 1].forEach(s => { K.brush(A(S([[100, 232], [72, 238], [60, 252]], s), 0), 13, ink, { a: .8, b: 0 }); K.brush(A(S([[82, 214], [62, 224], [50, 236]], s), 0), 10, ink, { a: .8, b: 0 }); }) });
    // ears
    [-1, 1].forEach(s => K.turn(s * (4 * pulse(t, s > 0 ? .3 : .75, .06)) - s * roar * 14, ...at(s * 66, 92, -.3), () => { K.form(curve(A(S([[40, 88], [50, 44], [76, 32], [98, 48], [100, 78], [84, 108]], s), -.4)), O, { sh: [-5 * s, -4, '#8f2f0c', .5] }); K.form(curve(A(S([[58, 82], [62, 56], [76, 48], [88, 60], [88, 78], [78, 94]], s), -.4)), ['#ffc8b8', '#c9584a'], { w: 3 }); K.brush(A(S([[62, 90], [70, 70], [72, 54]], s), -.4), 9, '#fff3dc', { a: .8 }); K.brush(A(S([[70, 96], [80, 80], [83, 66]], s), -.4), 8, '#fff3dc', { a: .8 }); }));
    // head with a ragged ruff
    const jaw = roar * 16, HD = curve(M([[0, 44], [40, 47], [78, 72], [95, 112], [100, 142], [118, 150, 0], [103, 166], [118, 180, 0], [97, 190], [104, 208, 0], [78, 210 + jaw * .4], [58, 226 + jaw, 0], [34, 232 + jaw], [0, 238 + jaw]], 0));
    K.form(HD, O, { sh: [[0, -14, '#b8420c', .5], [-8, -4, '#8f2f0c', .35]], rim: [5, 6, '#ffe9b0', .7], inside: () => {
      [-1, 1].forEach(s => { K.fill(curve(A(S([[60, 150], [92, 140], [126, 160], [116, 214], [60, 232], [44, 200]], s), .3)), '#fff3dc'); K.fill(curve(A(S([[18, 112], [30, 90], [58, 86], [70, 104], [48, 112]], s), .5)), '#fff3dc');
        [[[104, 118], [84, 122], [68, 132]], [[116, 150], [94, 152], [78, 160]], [[116, 184], [94, 180], [76, 182]]].forEach((q, i) => K.brush(A(S(q, s), .25), 13 - i, ink, { a: .9, b: 0, at: .3 })); });
    } });
    // forehead: three bars and a stem
    [[52, 34, 13], [68, 28, 11], [84, 20, 9]].forEach(([y, w, h]) => K.brush(A([[-w, y + 7], [0, y], [w, y + 7]], .6), h, ink, { a: 0, b: 0, p: .5 })); K.brush(A([[0, 46], [0, 108]], .7), 11, ink, { a: .7, b: 0, at: .3 });
    [-1, 1].forEach(s => { K.brush(A(S([[34, 62], [48, 74], [58, 80]], s), .5), 9, ink, { a: .1, b: 0 }); });
    // eyes
    [-1, 1].forEach(s => { eye(K, ...at(s * 43, 126, .9), 23, 19, { iris: ['#f6ff9a', '#8fd62f', '#1f7a2f'], open: bl * (1 - roar * .25), look: [yaw * .35, 1], pupil: .46, line: ink, lash: 7, tilt: 7 * s * 0 }); K.brush(A(S([[17, 118 + roar * 8], [40, 100 + roar * 2], [70, 108]], s), .9), 9, ink, { a: .5, b: 0, at: .3 }); });
    // mouth
    if (roar > .05) { const o = roar; K.form(curve(M([[0, 176], [26, 184], [40, 190], [34, 206 + 18 * o], [16, 214 + 20 * o], [0, 216 + 20 * o]], 1)), ['#7a0f22', '#3a0614'], { w: 5, line: ink, inside: () => K.fill(oval(...at(0, 218 + 18 * o, 1), 22, 14), '#ff7a86') }); [-1, 1].forEach(s => { K.form(poly(A(S([[13, 184], [28, 188], [20, 208]], s), 1.1)), '#fffbe8', { w: 2.5, line: ink }); K.form(poly(A(S([[10, 213 + 19 * o], [21, 209 + 17 * o], [16, 196 + 14 * o]], s), 1)), '#fffbe8', { w: 2.5, line: ink }); }); }
    const mz = -6 * roar; [-1, 1].forEach(s => K.form(curve(A(S([[0, 168 + mz], [22, 164 + mz], [45, 176 + mz], [44, 196 + mz], [22, 206 + mz], [1, 196 + mz]], s), 1.2)), ['#fffaf0', '#f0d9c0'], { w: 4, line: ink, sh: [0, -5, '#c48a70', .5] }));
    if (roar < .5) { K.form(curve(M([[0, 198], [14, 204], [16, 216], [0, 222]], 1)), ['#fffaf0', '#f0d9c0'], { w: 4, line: ink }); [-1, 1].forEach(s => K.fill(poly(A(S([[15, 199], [24, 199], [19, 211]], s), 1.2)), '#fffdf2')); [-1, 1].forEach(s => K.stroke(poly(A(S([[15, 200], [19, 211], [24, 200]], s), 1.2), false), ink, 2.4)); }
    [-1, 1].forEach(s => [[14, 182], [26, 178], [27, 189]].forEach(q => K.fill(oval(...at(s * q[0], q[1] + mz, 1.3), 2.1), ink)));
    // nose bridge and nose
    K.form(curve(M([[0, 150 + mz], [17, 150 + mz], [22, 158 + mz], [9, 171 + mz], [0, 174 + mz]], 1.4)), ['#ff9d9a', '#d8465a'], { w: 4, line: ink, sh: [0, -4, '#8c1a34', .5] }); K.fill(oval(...at(-7, 155 + mz, 1.4), 5, 2.6), '#fff', .85);
    // whiskers
    [-1, 1].forEach(s => [[40, 180, 100, 166], [42, 188, 106, 188], [40, 196, 98, 208]].forEach((w, i) => K.brush(A(S([[w[0], w[1] + mz], [(w[0] + w[2]) / 2, (w[1] + w[3]) / 2 - 5 + mz], [w[2], w[3] + 4 * wave(t, 2, i * .2)]], s), 1), 3.6, '#fffdf2', { a: 1, b: .1, at: .1 })));
    // collar
    K.form(curve(A(mir([[0, 246], [40, 240], [72, 226], [80, 238], [46, 258], [0, 264]], 0), 0)), ['#5ff0b0', '#12a06c', '#07604a'], { sh: [0, -5, '#053c34', .5], rim: [0, 3, '#d8fff0', .8] }); K.form(oval(...at(0, 258), 15), GOLD, { sh: [-3, -4, '#7a3c08', .5], rim: [3, 3, '#fffbe0', .8] }); K.fill(oval(...at(0, 262), 3.6), ink); K.brush([at(0, 262), at(0, 271)], 3.4, ink, { a: 1, b: .5 });
  });
}
const tigerCard = (K, t, r) => { moon(K, ['#ff8a5a', '#c8242f', '#5a0a2c'], t, 2); cloud(K, 52, 220, .62, ['#fff1dc', '#ffc99a']); K.zoom(1 + .07 * r, 1 + .07 * r, 150, 180, () => tiger(K, t, r)); if (r > .1) K.on('over', () => { for (let i = 0; i < 3; i++) { const u = (t * 3 + i / 3) % 1; K.stroke(oval(150, 205, 40 + u * 110, 30 + u * 90), '#fff3b0', 5 * (1 - u), .5 * r * (1 - u)); } }); cloud(K, 250, 240, .7, ['#fff1dc', '#ffc99a'], K.line, -1); };
X.P1 = art(24, (K, t) => tigerCard(K, t, 0), { win: (K, t) => tigerCard(K, t, ease(clamp(Math.min((t - .05) * 6, (.86 - t) * 6)))) });

// ---------- turtle ----------
X.P2 = art(24, (K, t) => {
  moon(K, ['#8fd4ff', '#2f78e0', '#152a80'], t, 3); const ink = '#122046', b = 2.2 * wave(t), hd = 5 * wave(t, 1, .15), bl = 1 - Math.max(pulse(t, .3, .05), pulse(t, .84, .05)), SK = ['#d9ff9a', '#8fd65a', '#3f9a4a'];
  K.line = ink; [[44, 214, .6, 1], [262, 206, .6, -1]].forEach(c => cloud(K, c[0] + 3 * wave(t, 1, c[2]), c[1], c[2], ['#fff', '#cfe8ff'], ink, c[3]));
  K.form(curve([[40, 206], [22, 214, 0], [44, 190]]), SK, {}); // tail
  const leg = (x, y, s) => K.form(curve([[x - 20 * s, y - 26], [x + 20 * s, y - 30], [x + 25 * s, y - 4], [x + 27 * s, y + 10], [x + 4 * s, y + 14], [x - 20 * s, y + 11], [x - 24 * s, y - 4]]), SK, { sh: [-5, -5, '#1f6a3a', .5], inside: () => [8, 17].forEach(k => K.brush([[x + k * s, y + 3], [x + (k + 1) * s, y + 13]], 3.4, ink, { a: .3 })) });
  leg(84, 232, 1); leg(186, 232, 1);
  // neck and head
  K.turn(hd * .8, 206, 190, () => { const y = hd * .5;
    K.form(curve([[196, 214], [204, 180], [214, 150 + y], [236, 138 + y], [252, 160 + y], [246, 192], [226, 222]]), SK, { sh: [-6, 0, '#1f6a3a', .4], inside: () => { K.fill(curve([[224, 214], [240, 184], [246, 160 + y], [260, 170], [250, 220]]), '#f4ffd0', .75); [172, 184, 196, 208].forEach(v => K.brush([[228, v + 3], [250, v]], 2.6, '#3f8a4a', { a: .4 })); } });
    K.form(curve([[206, 122 + y], [220, 94 + y], [250, 88 + y], [276, 104 + y], [286, 128 + y], [276, 148 + y], [250, 156 + y], [222, 152 + y]]), SK, { sh: [0, -9, '#1f6a3a', .45], rim: [3, 5, '#f8ffd8', .8], inside: () => { [[222, 104, 7], [234, 96, 5], [216, 118, 5]].forEach(q => K.fill(oval(q[0], q[1] + y, q[2], q[2] * .8), '#4fa850', .6)); K.soft(oval(262, 136 + y, 11, 7), '#ff8a7a', 3, .6); } });
    K.brush([[288, 126 + y], [274, 140 + y], [254, 140 + y], [246, 134 + y]], 5, ink, { a: .2, b: .1 }); K.fill(oval(278, 116 + y, 2.4, 1.8), ink);
    eye(K, 250, 114 + y, 15, 16, { iris: ['#ffe48a', '#e88a2a', '#7a2f10'], open: bl, look: [2.5, 1], pupil: .5, line: ink, lash: 5 }); K.brush([[232, 97 + y], [248, 90 + y], [264, 94 + y]], 6, ink, { a: .2, b: .1 });
  });
  // shell
  K.group(`translate(0 ${b.toFixed(2)})`, () => {
    const H = curve([[34, 204, .2], [42, 150], [78, 104], [128, 88], [180, 104], [214, 150], [224, 202, .2], [180, 216], [128, 220], [76, 216]]);
    K.form(H, ['#4fe6a0', '#12a070', '#075a50'], { w: 5, inside: () => {
      const g = '#ffd45e', L = (p, w = 9) => { K.stroke(curve(p, false), ink, w + 5); K.stroke(curve(p, false), g, w); K.stroke(curve(p, false).move(-1, -1.5), '#fff3b8', w * .35, .9); };
      [[128, 150, 40], [66, 176, 28], [190, 176, 28], [92, 108, 16], [164, 108, 16]].forEach(q => K.soft(oval(q[0], q[1], q[2] * .9, q[2] * .8), '#7dffc0', 9, .3));
      const hex = [[128, 112, 0], [162, 130, 0], [162, 170, 0], [128, 188, 0], [94, 170, 0], [94, 130, 0]];
      [[[94, 130], [56, 112]], [[162, 130], [202, 112]], [[94, 170], [40, 192]], [[162, 170], [218, 192]], [[128, 112], [128, 70]], [[128, 188], [128, 230]]].forEach(p => L(p)); K.stroke(poly(hex), ink, 14); K.stroke(poly(hex), g, 9); K.stroke(poly(hex).move(-1, -1.5), '#fff3b8', 3, .9);
      // a jade coin emblem in the middle plate
      K.stroke(oval(128, 150, 17), '#eafff2', 4, .9); K.fill(poly([[121, 143], [135, 143], [135, 157], [121, 157]]), '#eafff2', .95); K.fill(poly([[125, 147], [131, 147], [131, 153], [125, 153]]), '#0c7a5c');
      K.crescent(H, -10, -8, '#032c34', .4); K.fill(brush([[56, 150], [78, 116], [116, 100]], 13), '#fff', .7); const gl = t * 1.7 - .35; if (gl > 0 && gl < 1) K.fill(poly([[gl * 300 - 40, 80], [gl * 300 - 10, 80], [gl * 300 - 60, 230], [gl * 300 - 90, 230]]), '#fff', .35);
    } });
    K.form(curve([[24, 204], [30, 193], [76, 208], [128, 212], [182, 207], [230, 191], [238, 202], [228, 216], [180, 230], [128, 234], [76, 230], [32, 216]]), GOLD, { sh: [0, -6, '#8a4508', .5], rim: [0, 4, '#fffbe0', .9] });
  });
  // coins at its feet
  [[52, 250, 19], [88, 258, 21], [128, 256, 20], [168, 260, 21], [208, 254, 20], [240, 246, 17], [70, 268, 18], [148, 272, 19], [194, 272, 18]].forEach((c, i) => { K.form(oval(c[0], c[1] + 5, c[2], c[2] * .5), '#b4660f', { w: 3.5 }); K.form(oval(c[0], c[1], c[2], c[2] * .5), GOLD.slice(0, 3), { w: 3.5, rim: [2, 2, '#fff', .7] }); K.stroke(oval(c[0], c[1], c[2] * .62, c[2] * .28), '#a85a10', 2); });
  K.glint(92, 252, 13 * pulse(t, .2, .1)); K.glint(204, 248, 13 * pulse(t, .55, .1)); K.glint(150, 104, 15 * pulse(t, .8, .1));
});

// ---------- pagoda ----------
X.P3 = art(24, (K, t) => {
  moon(K, ['#b98aff', '#6a35c8', '#24104e'], t, 5); K.soft(oval(214, 96, 30), '#ffe9b0', 9, .5); { const Mo = oval(214, 96, 23); K.clip(Mo, () => K.crescent(Mo, 11, -7, '#fff3c8', 1)); }
  cloud(K, 56 + 4 * wave(t), 146, .5, ['#f0e0ff', '#c0a0f0']); cloud(K, 250 - 4 * wave(t, 1, .2), 170, .52, ['#f0e0ff', '#c0a0f0'], K.line, -1);
  const roof = (y, w, h) => { // upturned eaves
    const R = curve(mir([[150, y - h, .3], [150 + w * .3, y - h * .82, .5], [150 + w * .62, y - h * .28], [150 + w * .92, y - h * .22], [150 + w * 1.1, y - h * .78, 0], [150 + w * 1.02, y + h * .06], [150 + w * .8, y + h * .24], [150, y + h * .3]]));
    K.form(R, ['#7dffc0', '#15a874', '#066050'], { sh: [0, -h * .22, '#043c3a', .55], inside: () => { for (let i = -5; i <= 5; i++) K.brush([[150 + i * w * .07, y - h], [150 + i * w * .13, y - h * .3], [150 + i * w * .185, y + h * .3]], 3.2, '#04544a', { a: .8, b: .8 }); } });
    K.stroke(curve([[150 - w * 1.04, y + h * .02], [150 - w * .78, y + h * .22], [150, y + h * .29], [150 + w * .78, y + h * .22], [150 + w * 1.04, y + h * .02]], false), K.line, 8); K.stroke(curve([[150 - w * 1.04, y + h * .02], [150 - w * .78, y + h * .22], [150, y + h * .29], [150 + w * .78, y + h * .22], [150 + w * 1.04, y + h * .02]], false), '#ffd052', 4.5);
    [-1, 1].forEach(s => { K.form(oval(150 + s * w * 1.09, y - h * .74, 4.6), GOLD, { w: 2.6 }); K.turn(6 * wave(t, 1, w * .01), 150 + s * w * 1.0, y + h * .1, () => { K.brush([[150 + s * w * 1.0, y + h * .1], [150 + s * w * 1.0, y + h * .1 + 9]], 2.4, K.line, { a: 1, b: 1 }); K.form(oval(150 + s * w * 1.0, y + h * .1 + 12, 4.4, 5), '#ff5a4a', { w: 2.4 }); }); });
  };
  const wall = (y, w, h, k) => { K.form(box(150 - w, y, w * 2, h), ['#e2412f', '#a8182c'], { sh: [0, 9, '#4a0820', .6] }); const m = Math.max(1, Math.round(w / 17)); for (let i = 0; i < m; i++) { const x = 150 + (i - (m - 1) / 2) * (w * 2 / m), lit = .55 + .45 * wave(t, 1, k * .23 + i * .31), W = w * 1.25 / m; K.on('main', () => { K.form(box(x - W / 2, y + h * .3, W, h * .62, 4), ['#fff6b8', '#ffc23a'], { w: 3 }); K.fill(box(x - W / 2, y + h * .3, W, h * .62, 4), '#a8481a', .5 * (1 - lit)); K.brush([[x, y + h * .3], [x, y + h * .92]], 2.4, K.line, { a: 1, b: 1 }); }); } };
  K.form(box(66, 244, 168, 16, 4), ['#f4e8ff', '#a890d8'], { sh: [0, -6, '#5a3a9a', .5] }); K.form(box(80, 232, 140, 14, 3), ['#fff', '#c4b0ec'], { sh: [0, -5, '#5a3a9a', .5] });
  wall(196, 58, 38, 0); roof(196, 86, 34); wall(148, 46, 32, 1); roof(148, 70, 31); wall(106, 35, 28, 2); roof(106, 55, 28); wall(70, 25, 24, 3); roof(70, 41, 27);
  K.form(curve([[150, 8, 0], [156, 26], [160, 40], [150, 46], [140, 40], [144, 26]]), GOLD, { sh: [-3, 0, '#8a4508', .5] }); K.form(oval(150, 24, 9), K.rad(['#fffbe0', '#ffd661', '#d98a22']), { w: 3.5 }); K.glint(150, 20, 18 * pulse(t, .5, .2));
  cloud(K, 78 + 3 * wave(t, 1, .4), 266, .82, ['#fbf4ff', '#c8aaf4']); cloud(K, 226 - 3 * wave(t, 1, .6), 268, .78, ['#fbf4ff', '#c8aaf4'], K.line, -1); cloud(K, 150, 278, .6, ['#fbf4ff', '#d8c0fa']);
});

// ---------- the dragon ----------
const tuft = (K, x, y, a, l, w, c, sw, sh = '#6d0a22') => { const g = a * Math.PI / 180, ux = Math.cos(g), uy = Math.sin(g), P = [[0, 0], [.35, .16], [.7, -.05 + sw * .5], [1, -.26 + sw]].map(q => [x + ux * l * q[0] - uy * l * q[1], y + uy * l * q[0] + ux * l * q[1]]), S = brush(P, w, { a: .75, b: 0, at: .26 }); K.form(S, c, { w: 4, sh: [-w * .16, -w * .2, sh, .45], inside: () => K.brush(P.map(q => [q[0] + 1, q[1] + w * .08]), w * .16, '#fff', { a: 0, b: 0, op: .38 }) }); };
function dragonHead(K, t, { jaw = 0, fire = 0, whiskers = true, lid = null } = {}) {
  const J = jaw * 20, ink = K.line, sw = i => .11 * wave(t, 1, -i * .13), G = ['#7dffb8', '#1fbf7a', '#07715a'], RED = ['#ffb04a', '#f2512a', '#b0142e'];
  // mane behind
  [[84, 150, 172, 84, 34], [80, 122, 196, 88, 36], [92, 98, 216, 84, 34], [84, 176, 152, 78, 32], [104, 196, 136, 62, 28], [112, 82, 238, 66, 28]].forEach((m, i) => tuft(K, m[0], m[1], m[2], m[3], m[4], RED, sw(i)));
  const whisk = (x, y, s, c, ph) => { const P = [[x, y], [x + 22 * s, y - 16], [x + 34 * s, y - 44 + 5 * wave(t, 1, ph)], [x + 16 * s, y - 70 + 7 * wave(t, 1, ph - .1)], [x + 26 * s, y - 92 + 9 * wave(t, 1, ph - .2)]]; K.fill(brush(P, 13, { a: .9, b: 0, at: .1 }), ink); K.fill(brush(P, 7, { a: .9, b: 0, at: .1 }), c); };
  if (whiskers) whisk(238, 96, .7, ['#ffe28a', '#ffb52b'], .3);
  // horns
  const horn = (dx, dy, k) => { const P = [[146 + dx, 78 + dy], [126 + dx, 50 + dy], [96 + dx, 30 + dy], [62 + dx, 26 + dy]], Q = [[112 + dx, 40 + dy], [106 + dx, 20 + dy], [90 + dx, 6 + dy]]; K.form(brush(Q, 15 * k, { a: .8, b: 0, at: .15 }), GOLD, { w: 4 }); K.form(brush(P, 23 * k, { a: .95, b: 0, at: .1 }), GOLD, { w: 4.5, sh: [-2, -6, '#8a4508', .5], inside: () => [[134, 66], [120, 50], [104, 40]].forEach(r => K.brush([[r[0] + dx - 8, r[1] + dy + 8], [r[0] + dx + 8, r[1] + dy - 9]], 3, '#a85a10', { a: .5, b: .5 })) }); };
  horn(26, -4, .8);
  // lower jaw, open mouth
  K.form(curve([[128, 150], [176, 140], [240, 128], [246, 150 + J], [226, 170 + J], [180, 178 + J], [140, 184]]), ['#8c1030', '#4a0620'], { w: 0 });
  K.form(curve([[150, 176 + J * .5], [180, 160 + J], [212, 154 + J], [232, 142 + J + 2 * wave(t, 2)], [244, 146 + J], [232, 162 + J], [206, 174 + J], [170, 182 + J]]), ['#ff9aa8', '#e2486a'], { w: 3.5, sh: [0, -4, '#8c1030', .5] });
  [[222, 163, 9], [205, 169, 8], [189, 173, 7]].forEach(q => K.form(poly([[q[0] - q[2], q[1] + 7 + J], [q[0] + q[2] * .7, q[1] + 4 + J], [q[0] + 1, q[1] - 14 + J]]), '#fffbe6', { w: 3 }));
  K.form(curve([[112, 160], [146, 176 + J * .4], [186, 176 + J], [222, 168 + J], [240, 152 + J], [254, 156 + J, .4], [250, 178 + J], [226, 196 + J], [186, 204 + J], [140, 202 + J * .6], [104, 186]]), G, { sh: [0, -9, '#04473f', .55], rim: [0, 4, '#d8ffe8', .8], inside: () => K.fill(curve([[100, 196], [150, 196 + J * .7], [200, 194 + J], [250, 176 + J], [250, 220 + J], [100, 220 + J]]), '#ffe08a', .95) });
  [[176, 198, 78, 40, 20], [156, 198, 96, 44, 22], [134, 194, 114, 46, 23]].forEach((m, i) => tuft(K, m[0], m[1] + J * .8, m[2], m[3], m[4], RED, sw(i + 2)));
  // the face
  const F = curve([[84, 128], [92, 98], [118, 78], [150, 70], [176, 74], [196, 88], [214, 92], [232, 80], [252, 78], [268, 92], [272, 112], [262, 128], [246, 132, .5], [232, 126], [208, 134], [180, 142], [158, 160, .5], [140, 184], [112, 188], [90, 164]]);
  K.form(F, G, { w: 5, sh: [[0, -10, '#04473f', .45], [7, 0, '#04473f', .3]], rim: [-3, 5, '#e4ffef', .75], inside: () => {
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const x = 92 + i * 17 + (r % 2) * 8, y = 122 + r * 16; if (x < 146) K.stroke(curve([[x - 8, y], [x, y + 9], [x + 8, y]], false), '#04594a', 3, .8); }
    K.fill(curve([[180, 142], [212, 130], [234, 120], [264, 122], [262, 140], [200, 150]]), '#ffe08a', .95);
  } });
  // teeth of the upper jaw
  [[252, 128, 11, 25], [232, 126, 8, 15], [214, 131, 7, 14], [197, 136, 7, 13], [181, 141, 6, 11]].forEach(q => K.form(curve([[q[0] - q[2], q[1] - 2, 0], [q[0] + q[2] * .8, q[1] - 2, 0], [q[0] - q[2] * .1, q[1] + q[3], 0]]), ['#fffef4', '#f0ddb0'], { w: 3 }));
  K.brush([[272, 112], [262, 127], [246, 132], [232, 125], [208, 133], [180, 141], [160, 158]], 5.5, ink, { a: .5, b: .2 });
  // nose: a curled nostril
  K.form(curve([[226, 88], [240, 70], [260, 72], [268, 86], [260, 98], [242, 100]]), G, { w: 4, sh: [0, -6, '#04473f', .5], rim: [0, 4, '#eafff4', .9] }); K.brush([[240, 92], [250, 82], [260, 88], [254, 95]], 6, ink, { a: .4, b: .2 });
  // cheek fins, ear, brow
  [[122, 168, 168, 58, 26], [116, 148, 184, 62, 28], [120, 128, 200, 60, 26]].forEach((m, i) => tuft(K, m[0], m[1], m[2], m[3], m[4], ['#fff0a0', '#ffc33a', '#ee8a1c'], sw(i + 1), '#a8480c'));
  horn(0, 0, 1);
  K.form(curve([[126, 96], [104, 84], [78, 62, 0], [84, 92], [104, 114]]), G, { w: 4.5, sh: [0, -5, '#04473f', .5], inside: () => K.fill(curve([[118, 98], [102, 88], [88, 76, 0], [94, 94], [106, 106]]), '#ff8a7a') });
  const bl = lid != null ? 1 - lid : 1 - pulse(t, .62, .05); eye(K, 172, 106, 20, 16, { iris: ['#fff8a0', '#ffb81f', '#d8480f'], open: bl * (1 - fire * .2), look: [4, 2], slit: .34, line: ink, lash: 6 }); K.on('over', () => K.soft(oval(176, 108, 15, 11), '#ffd23a', 6, .25 + .2 * wave(t, 2)));
  K.form(curve([[138, 102, 0], [146, 84], [170, 78], [196, 92], [206, 108, 0], [186, 98], [164, 94]]), ['#fff0a0', '#ffc33a', '#ee8a1c'], { w: 4, sh: [0, -4, '#a8480c', .5] });
  if (whiskers) whisk(250, 102, 1, ['#fff0a0', '#ffc33a'], 0);
}
const wildDragon = (K, t, fire) => {
  const f = fire ? ease(clamp(Math.min(t * 5, (1 - t) * 6))) : 0, j = fire ? .25 + .85 * f + .06 * wave(t, 6) * f : .28 + .2 * wave(t, 1, .4);
  K.on('under', () => { K.soft(oval(150, 130, 112, 100), f ? '#ffb52a' : '#ff9a2a', 20, .3 + .3 * f); });
  K.group(`translate(${(12 + 2 * wave(t) - 7 * f).toFixed(2)} ${(6 + 2.5 * wave(t, 1, .25)).toFixed(2)}) scale(.9)`, () => K.turn(1.6 * wave(t, 1, .1) - 5 * f + (f ? 1.2 * wave(t, 8) * f : 0), 120, 190, () => {
    dragonHead(K, t, { jaw: j, fire: f });
    if (f > .02) K.on('over', () => { // a jet of fire out of the mouth, towards the player
      const T = (k, c, w) => [[-34, 62, 1.1, 0], [-9, 78, 1.3, .3], [14, 74, 1.25, .62], [38, 58, 1, .85]].forEach(([a, l, q, ph]) => { const g = (a + 9 * wave(t, 4, ph)) * Math.PI / 180, L = l * k * f * (1 + .16 * wave(t, 6, ph)), ux = Math.cos(g), uy = Math.sin(g), b = 9 * wave(t, 4, ph + .25); K.fill(brush([[222, 150], [222 + ux * L * .4 - uy * b * .5, 150 + uy * L * .4 + ux * b * .5], [222 + ux * L * .75 + uy * b * .6, 150 + uy * L * .75 - ux * b * .6], [222 + ux * L, 150 + uy * L]], w * q * f, { a: .4, b: 0, at: .5, p: .8 }), c); });
      K.soft(oval(256, 156, 40 * f, 34 * f), '#ff7a1a', 12, .7); T(1.12, '#a8140f', 40); T(1.05, '#ff4a1a', 34); T(.88, '#ff961f', 27); T(.66, '#ffd23f', 20); T(.44, '#fffbe0', 13);
    });
  }));
  if (f > .02) embers(K, t, 14, { x: 250, y: 220, w: 110, up: 190, r: 6, seed: 9, sway: 18 });
  else K.on('over', () => { for (let i = 0; i < 3; i++) { const u = (t + i / 3) % 1; K.fill(oval(262 + u * 14, 84 - u * 46, 4 + 7 * u), '#ffe9c8', .38 * Math.sin(Math.PI * u)); } });
  ribbon(K, 'WILD', { y: 224, c: ['#ff5f4a', '#d81f33', '#980c2c'], back: '#5a0820', t, gleam: t * 1.6 - .3 });
};
X.W = art(24, (K, t) => wildDragon(K, t, 0), { win: (K, t) => wildDragon(K, t, 1), wn: 24 });
Object.defineProperty(X, 'kit', { value: { dragonHead, tuft, GOLD } }); // shared with props.js
