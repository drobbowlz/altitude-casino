'use strict';
// Big Bad Blowdown: a storybook at dusk; straw gold, brick red, moonlight violet
const { TAU, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, Sheet, ribbon, embers, eye, tongues, letter } = require('./kit');
const GOLD = ['#fff2ae', '#ffcf4d', '#e39a22', '#b4660f'], INK = '#241233', X = module.exports = {};
const WOOD = ['#e8b06a', '#b8743a', '#7a4320'], art = (n, draw, o = {}) => { const run = f => t => { const K = new Sheet(); K.line = INK; f(K, t); return K.svg(); }; return { n, fps: 12, draw: run(draw), ...o, win: o.win && run(o.win) }; };
const planks = (K, b, c = '#5a2c14', n = 5, op = .5) => { for (let i = 1; i < n; i++) K.brush([[b[0] - 6, b[1] + b[3] * i / n], [b[0] + b[2] / 2, b[1] + b[3] * i / n + 2], [b[0] + b[2] + 6, b[1] + b[3] * i / n]], 3.4, c, { a: .8, b: .8, op }); };

// a round wooden sign behind the three pigs, with the evening sky inside
function sign(K, c, seed = 1) {
  const cx = 150, cy = 158; K.form(oval(cx, cy, 124), K.lin(WOOD), { sh: [-5, -8, '#4a2210', .5], rim: [4, 5, '#ffe0a8', .8], inside: () => { for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; K.brush([[cx + Math.cos(a) * 108, cy + Math.sin(a) * 108], [cx + Math.cos(a + .1) * 118, cy + Math.sin(a + .1) * 118]], 3, '#5a2c14', { a: .3, b: .3 }); } } });
  [45, 135, 225, 315].forEach(a => { const g = a * Math.PI / 180, x = cx + Math.cos(g) * 115, y = cy + Math.sin(g) * 115; K.form(oval(x, y, 6), GOLD, { w: 3 }); });
  K.form(oval(cx, cy, 106), K.lin(c), { w: 4, sh: [0, 9, '#160a2c', .4], inside: () => { const r = rnd(seed); for (let i = 0; i < 10; i++) K.fill(oval(50 + r() * 200, 60 + r() * 90, 1.2 + r() * 1.5), '#fff', .3 + r() * .4); K.fill(curve([[20, 226], [80, 200], [150, 214], [220, 196], [290, 224], [290, 300], [20, 300]]), '#1a0f33', .28); } });
}

// ---------- the wolf ----------
// puff: cheeks filling with air (0..1), blow: lips pushed out and breath streaming, open: jaw
function wolf(K, t, { puff = 0, blow = 0, open = .25, lid = 0, yaw = 0, brow = 0 } = {}) {
  const P = (x, y, d = 0) => [150 + x + yaw * d, y], A = (L, d) => L.map(p => [...P(p[0], p[1], d), ...p.slice(2)]), M = (L, d) => A(mir(L, 0), d), S = (L, s) => L.map(p => [p[0] * s, ...p.slice(1)]);
  const G = ['#c4cbe8', '#8089b8', '#4c5488'], SH = '#262c5c', W = ['#ffffff', '#dfe4f6'], J = open * 26;
  // neck ruff and a striped scarf
  K.form(curve(M([[0, 176], [60, 184], [88, 206], [80, 222, 0], [98, 236], [84, 246, 0], [92, 262], [0, 272]], 0)), G, { sh: [0, -8, SH, .5] });
  // ears
  [-1, 1].forEach(s => K.turn(s * (5 * pulse(t, s > 0 ? .22 : .68, .06) + brow * 5), ...P(s * 52, 92, -.2), () => { K.form(curve(A(S([[28, 82], [40, 42], [62, 8, 0], [84, 46], [92, 96], [70, 112]], s), -.3)), G, { sh: [-7 * s, 0, SH, .5] }); K.form(curve(A(S([[46, 82], [52, 52], [62, 28, 0], [74, 54], [78, 90]], s), -.3)), ['#ff9ab8', '#a83a6a'], { w: 3 }); K.brush(A(S([[50, 92], [58, 72], [60, 50]], s), -.3), 9, '#f0f2ff', { a: .8 }); }));
  // head: shaggy cheeks
  const c = 12 * puff; K.form(curve(M([[0, 50], [12, 40, 0], [18, 54], [32, 46, 0], [40, 60], [72, 78], [88, 108], [94, 128], [116 + c, 142, 0], [100 + c * .8, 156], [116 + c, 172, 0], [96 + c, 180], [104 + c * .6, 200, 0], [72, 200 + c * .3], [40, 212], [0, 216]], 0)), G, { sh: [[0, -13, SH, .5], [-7, -3, SH, .35]], rim: [5, 6, '#f0f3ff', .7], inside: () => {
    [-1, 1].forEach(s => { K.fill(curve(A(S([[30, 146], [64, 132], [96 + c, 140], [116 + c, 172], [92 + c, 206], [50, 216], [20, 200]], s), .4)), '#eef1fc'); K.fill(curve(A(S([[8, 116], [20, 90], [48, 78], [66, 92], [44, 104]], s), .6)), '#eef1fc', .95); K.brush(A(S([[96, 120], [78, 122], [66, 130]], s), .2), 8, SH, { a: .8, b: 0, op: .6 }); });
    K.brush(A([[0, 52], [0, 96]], .6), 20, '#565f94', { a: .5, b: 0, op: .8 });
  } });
  // eyes: yellow and sly
  [-1, 1].forEach(s => { eye(K, ...P(s * 40, 117, .85), 23, 17, { iris: ['#fff6a0', '#ffc62a', '#d8600f'], open: 1 - lid, look: [yaw * .4 - s * 2, 2], pupil: .36, line: INK, lash: 6 }); K.form(curve(A(S([[12, 112 + brow * 4, 0], [22, 98 + brow * 4], [48, 86 - brow * 3], [74, 90 - brow * 6, 0], [54, 98 - brow * 2], [30, 108 + brow * 3]], s), .95)), ['#3a3f70', '#20244a'], { w: 3 }); });
  // jaw
  if (open > .02) { K.form(curve(M([[0, 176], [36, 174], [46, 182 + J * .4], [32, 204 + J], [0, 210 + J]], 1.1)), ['#8c1238', '#4a0620'], { w: 4.5, inside: () => K.fill(oval(...P(0, 208 + J, 1.1), 24, 17), '#ff7a92') }); [-1, 1].forEach(s => K.form(poly(A(S([[15, 203 + J * .92], [26, 198 + J * .85], [20, 184 + J * .7]], s), 1.1)), '#fffdf0', { w: 2.8 })); K.stroke(curve(A([[-33, 200 + J * .9], [-18, 210 + J], [0, 213 + J], [18, 210 + J], [33, 200 + J * .9]], 1.1), false), INK, 6); K.stroke(curve(A([[-30, 203 + J * .9], [-18, 212 + J], [0, 215 + J], [18, 212 + J], [30, 203 + J * .9]], 1.1), false), '#dfe4f6', 0); }
  // muzzle
  const mw = 52 + 14 * puff; [-1, 1].forEach(s => K.form(curve(A(S([[0, 144], [26, 142], [mw, 160], [mw - 1, 182 + 3 * puff], [28, 192], [1, 184]], s), 1.15)), W, { w: 4.5, sh: [0, -7, '#8d97c8', .5] })); K.fill(box(...P(-8, 142, 1.15), 16, 26), '#f8f9ff');
  [-1, 1].forEach(s => { [[22, 170], [33, 165], [34, 176]].forEach(q => K.fill(oval(...P(s * q[0], q[1], 1.2), 2), INK)); if (blow < .3 && open > .02) K.form(poly(A(S([[24, 190], [38, 186], [33, 207]], s), 1.15)), '#fffdf0', { w: 3 }); });
  K.form(curve(M([[0, 134], [18, 134], [26, 143], [15, 158], [0, 163]], 1.5)), ['#5a5080', '#1c1230'], { w: 4, sh: [0, -4, '#0c0618', .5] }); K.fill(oval(...P(-8, 141, 1.5), 7, 3.6), '#fff', .9); K.brush([P(0, 162, 1.4), P(0, 182, 1.2)], 4.5, INK, { a: .8, b: .6 });
  if (blow > .3) { K.form(oval(...P(0, 192, 1.4), 15 + 3 * wave(t, 4), 13), ['#5a0a28', '#2c0414'], { w: 7, line: '#c98aa8' }); K.stroke(oval(...P(0, 192, 1.4), 19, 17), INK, 3.4); }
  // scarf
  K.form(curve(M([[0, 222], [46, 218], [80, 206, .4], [90, 226], [54, 244], [0, 250]], 0)), ['#b88aff', '#7434d0', '#3f1690'], { sh: [0, -6, '#200850', .5], inside: () => [-66, -34, -2, 30, 62].forEach(x => K.fill(poly([[150 + x, 200], [150 + x + 14, 200], [150 + x + 22, 256], [150 + x + 8, 256]]), '#ffd45e', .95)) });
}
const wildWolf = (K, t, win) => {
  // on a win he breathes in, then blows
  const inn = win ? ease(clamp(t / .34)) * (t < .4 ? 1 : ease(clamp((1 - t) / .6 * 1.2))) : 0, bl = win ? ease(clamp((t - .38) / .08)) * ease(clamp((.94 - t) / .1)) : 0;
  K.on('under', () => { K.soft(oval(150, 120, 104), '#fff0c0', 3, .92); K.fill(oval(122, 90, 13), '#e8cf9a', .6); K.fill(oval(196, 146, 9), '#e8cf9a', .6); K.soft(oval(150, 120, 118), '#b89aff', 16, .4); });
  K.group(`translate(${(9 + 0).toFixed(2)} ${(14 - (win ? 9 * inn * (1 - bl) - 5 * bl : 2 * wave(t))).toFixed(2)}) scale(.94)`, () => K.turn(win ? -3 * inn + 4 * bl : 2.2 * wave(t, 1, .1), 150, 250, () => wolf(K, t, win ? { puff: Math.max(inn * (1 - bl * .6), 0), blow: bl, open: bl > .3 || inn > .3 ? 0 : .3 * (1 - inn), brow: .6 + .4 * bl, lid: .35 * bl } : { open: .22 + .12 * wave(t, 2), lid: Math.max(pulse(t, .42, .05), pulse(t, .9, .04)), yaw: 7 * wave(t), brow: .3 + .3 * wave(t, 1, .3) })));
  if (bl > .05) K.on('over', () => { const R = rnd(3); for (let i = 0; i < 9; i++) { const u = (t * 5 + i / 9) % 1, a = (R() - .5) * 1.5; K.stroke(curve([[158 + Math.sin(a) * (14 + 30 * u), 200 + 20 * u], [158 + Math.sin(a) * (34 + 70 * u) + 8, 214 + 40 * u], [158 + Math.sin(a) * (50 + 110 * u), 226 + 60 * u]], false), '#eafcff', 9 * (1 - u) + 2, bl * (1 - u)); } for (let i = 0; i < 10; i++) { const u = (t * 4 + R()) % 1, a = (R() - .5) * 2.4; K.turn(u * 500 + i * 50, 158 + Math.sin(a) * 150 * u, 200 + 90 * u, () => K.brush([[158 + Math.sin(a) * 150 * u - 8, 200 + 90 * u], [158 + Math.sin(a) * 150 * u + 8, 200 + 90 * u]], 5, '#ffd45e', { a: .3, b: .3, op: bl * (1 - u * .7) })); } });
  ribbon(K, 'WILD', { y: 228, c: ['#c08aff', '#7a34dc', '#451594'], back: '#24084e', t, gleam: t * 1.6 - .3 });
};
X.W = art(24, (K, t) => wildWolf(K, t, 0), { win: (K, t) => wildWolf(K, t, 1) });

// ---------- the pigs ----------
function pig(K, t, kind, { lid = 0, yaw = 0, joy = 0 } = {}) {
  const P = (x, y, d = 0) => [150 + x + yaw * d, y], A = (L, d) => L.map(p => [...P(p[0], p[1], d), ...p.slice(2)]), M = (L, d) => A(mir(L, 0), d), S = (L, s) => L.map(p => [p[0] * s, ...p.slice(1)]);
  const PK = ['#ffd6d2', '#ff9ea6', '#e0647e'], SH = '#a8305a';
  // shoulders and clothes
  const cloth = { straw: ['#7fb8ff', '#2f6ce0', '#173a94'], brick: ['#ff8a6a', '#cf3a34', '#7a1428'], rich: ['#b07aff', '#6a2cc8', '#36107a'] }[kind];
  K.form(curve(M([[0, 206], [44, 208], [92, 222], [108, 238, .3], [84, 256], [44, 270], [0, 276]], 0)), cloth, { sh: [0, -8, '#160a33', .4], inside: () => {
    if (kind === 'straw') [-1, 1].forEach(s => { K.fill(poly(A(S([[34, 200], [52, 200], [58, 290], [40, 290]], s), 0)), '#ffd98a'); K.fill(oval(...P(s * 47, 236), 5.5), GOLD[1]); }); if (kind === 'brick') { for (let i = -4; i <= 4; i++) K.fill(box(...P(i * 24 - 4, 200), 8, 90), '#3a0a1c', .35); [226, 248].forEach(y => K.fill(box(30, y, 240, 8), '#3a0a1c', .35)); } if (kind === 'rich') { [-1, 1].forEach(s => K.fill(poly(A(S([[8, 214], [46, 200], [30, 270], [6, 280]], s), 0)), '#e8c8ff', .4)); } } });
  if (kind === 'rich') { K.form(poly(A([[-9, 222], [-32, 210], [-32, 238]], 0)), RIB, { w: 4 }); K.form(poly(A([[9, 222], [32, 210], [32, 238]], 0)), RIB, { w: 4 }); K.form(oval(...P(0, 224), 9), GOLD, { w: 3.6 }); }
  if (kind === 'straw') { K.form(curve(M([[0, 214], [38, 212], [46, 222], [16, 232], [0, 246, 0]], 0)), ['#ff8a6a', '#d8303c'], { w: 4, inside: () => [[-20, 222], [0, 226], [20, 222], [-8, 236], [8, 236]].forEach(q => K.fill(oval(...P(q[0], q[1]), 3), '#fff')) }); }
  if (kind === 'brick') K.form(curve(M([[0, 212], [34, 208], [50, 216], [22, 232], [0, 228]], 0)), ['#fff0c0', '#f0c060'], { w: 4 });
  // ears
  [-1, 1].forEach(s => K.turn(s * (7 * pulse(t, s > 0 ? .3 : .55, .07) + 6 * joy * wave(t, 4)), ...P(s * 58, 96, -.2), () => { K.form(curve(A(S([[34, 92], [46, 60], [78, 46, .3], [104, 58, 0], [100, 88], [78, 112]], s), -.3)), PK, { sh: [-5 * s, 0, SH, .45] }); K.form(curve(A(S([[56, 88], [66, 68], [84, 60, .3], [96, 66, 0], [90, 84], [76, 98]], s), -.3)), ['#ff8a9e', '#c83a64'], { w: 3 }); }));
  // head
  K.form(curve(M([[0, 62], [44, 66], [82, 92], [98, 134], [94, 172], [68, 202], [32, 214], [0, 217]], 0)), PK, { sh: [[0, -12, SH, .42], [-7, -4, SH, .3]], rim: [5, 6, '#fff2ee', .85], inside: () => { [-1, 1].forEach(s => K.soft(oval(...P(s * 66, 166, .4), 20, 14), '#ff5a78', 5, .6)); } });
  // eyes, brows
  [-1, 1].forEach(s => { if (joy > .5) K.brush(A(S([[24, 132], [42, 116], [60, 132]], s), .8), 8, INK, { a: .4, b: .4 }); else eye(K, ...P(s * 42, 126, .8), 21, 23, { iris: kind === 'rich' ? ['#b8f0ff', '#3a9ae8', '#1a3a9a'] : kind === 'brick' ? ['#c8ffa0', '#4fb04a', '#1a5a3a'] : ['#ffd89a', '#b8682a', '#5a2410'], open: 1 - lid, look: [yaw * .35, 2], pupil: .5, line: INK, lash: 5, round: true }); K.brush(A(S([[20, 98 - 4 * joy], [40, 90 - 6 * joy], [62, 98 - 3 * joy]], s), .8), 8, '#a83a5a', { a: .3, b: .1 }); });
  // smile
  if (joy > .3) K.form(curve(M([[0, 186], [30, 182], [36, 188], [20, 204], [0, 209]], .9)), ['#8c1238', '#4a0620'], { w: 4.5, inside: () => K.fill(oval(...P(0, 206, .9), 18, 9), '#ff7a92') }); else K.brush(A([[-30, 184], [-14, 195], [0, 197], [14, 195], [30, 184]], .9), 6, INK, { a: .4, b: .4 });
  // snout
  K.form(curve(M([[0, 138], [26, 139], [40, 152], [38, 172], [22, 183], [0, 185]], 1.3)), ['#ffc4c2', '#ff8d9c', '#e05a7c'], { w: 5, sh: [0, -6, SH, .45], rim: [0, 5, '#fff', .8] }); [-1, 1].forEach(s => K.fill(oval(...P(s * 14, 161, 1.35), 6.5, 9), '#7a1a3c')); K.fill(oval(...P(-17, 147, 1.3), 8, 4), '#fff', .85);
  // hats
  const hy = -8 * joy * Math.abs(wave(t, 2)); K.group(`translate(0 ${hy.toFixed(2)})`, () => K.turn(kind === 'brick' ? -5 : 6, 150, 80, () => {
    if (kind === 'straw') { K.form(curve(M([[0, 18], [36, 22], [50, 48], [54, 78], [0, 88]], .2)), ['#ffeaa0', '#f2c04a', '#c07f1e'], { sh: [-6, -4, '#7a430c', .45], inside: () => { for (let i = 0; i < 9; i++) K.brush([[90 + i * 15, 88], [96 + i * 13.5, 50], [110 + i * 10, 14]], 3, '#a8660f', { a: .4, b: .2, op: .6 }); K.fill(box(80, 62, 140, 15), '#d8303c'); } }); const E = []; for (let i = 0; i <= 10; i++) E.push([150 - 104 + i * 20.8, 86 + 8 * Math.sin(i / 10 * Math.PI) - (i % 2) * 5, 0]); const L = curve([[44, 92, 0], [80, 76], [150, 72], [220, 76], [256, 92, 0], [236, 98], [224, 106, 0], [206, 100], [186, 110, 0], [164, 103], [146, 112, 0], [128, 103], [108, 110, 0], [92, 100], [74, 106, 0], [62, 97]]); K.form(L, ['#ffeaa0', '#f2c04a', '#c07f1e'], { sh: [0, -6, '#7a430c', .4], inside: () => { for (let i = 0; i < 13; i++) K.brush([[54 + i * 16, 112], [70 + i * 13.4, 72]], 2.6, '#a8660f', { a: .3, b: .2, op: .55 }); } }); [[232, 74, 30], [240, 80, 8], [62, 78, 158]].forEach(q => K.turn(q[2] + 4 * wave(t, 2, q[0] / 90), q[0], q[1] + 12, () => K.brush([[q[0], q[1] + 12], [q[0] + 24, q[1] + 6]], 5, '#ffd45e', { a: .8, b: 0 }))); }
    if (kind === 'brick') { const B = ['#9fd0ff', '#3f7fe0', '#1c3f9c']; K.form(curve([[58, 92, .3], [54, 62], [82, 32], [136, 20], [196, 26], [240, 54], [250, 84, .3], [204, 92], [150, 94], [98, 92]]), B, { sh: [-8, -7, '#0e2160', .5], rim: [4, 5, '#dcefff', .8], inside: () => { [[[138, 22], [108, 50], [98, 96]], [[146, 20], [152, 54], [152, 96]], [[156, 22], [200, 50], [210, 96]]].forEach(l => K.stroke(curve(l, false), '#1c3f9c', 3.4, .75)); } }); K.form(oval(146, 20, 11, 7), ['#ffe27a', '#f0981a'], { w: 3.6 }); K.form(curve([[72, 92, .2], [108, 80], [150, 77], [196, 80], [232, 94, .2], [212, 108, .3], [150, 101], [90, 107, .3]]), ['#7fb6ff', '#2a5cc8', '#16307c'], { sh: [0, -5, '#0a1a50', .5], rim: [0, 4, '#dcefff', .9] }); }
    if (kind === 'rich') { K.form(curve([[106, 84, .2], [98, 14, .2], [150, 8], [202, 14, .2], [194, 84, .2], [150, 92]]), ['#8a5ae0', '#4a1fa0', '#260a5a'], { sh: [-10, 0, '#120432', .5], rim: [6, 0, '#d8b8ff', .7], inside: () => { K.fill(box(90, 62, 120, 18), '#ffcf4d'); K.fill(brush([[112, 20], [116, 44], [118, 58]], 9), '#fff', .55); } }); K.form(oval(150, 16, 51, 8), ['#a87af0', '#5a2cb8'], { w: 4 }); K.form(curve([[72, 88, .3], [104, 82], [150, 84], [196, 82], [228, 88, .3], [214, 102], [150, 106], [86, 102]]), ['#8a5ae0', '#3a168a'], { rim: [0, 4, '#d8b8ff', .8] }); K.form(poly([[150, 60], [161, 71], [150, 83], [139, 71]]), ['#9ff0ff', '#2a9ae8'], { w: 3 }); }
  }));
  if (kind === 'rich') { const [x, y] = P(42, 126, .85); K.stroke(oval(x, y, 29), INK, 9); K.stroke(oval(x, y, 29), '#ffcf4d', 5); K.brush([[x + 24, y + 18], [x + 38, y + 50], [x + 30, y + 84]], 3.4, '#ffcf4d', { a: 1, b: .6 }); K.on('over', () => K.fill(brush([[x - 17, y - 9], [x - 8, y - 18], [x + 4, y - 20]], 6), '#fff', .9)); }
}
const RIB = ['#ff9ac0', '#e0306a', '#8c1240'];
const pigCard = (kind, bg, seed) => { const f = win => (K, t) => { sign(K, bg, seed); const j = win ? 1 : 0; K.group(`translate(0 ${(win ? 4 - 12 * Math.abs(wave(t, 1)) : 1.6 * wave(t)).toFixed(2)})`, () => K.turn((win ? 6 : 2.4) * wave(t, win ? 2 : 1, seed * .2), 150, 270, () => pig(K, t, kind, { lid: Math.max(pulse(t, (.2 + seed * .13) % 1, .05), pulse(t, (.66 + seed * .1) % 1, .05)), yaw: 7 * wave(t, 1, seed * .3), joy: j }))); if (kind === 'rich') K.glint(150, 72, 15 * pulse(t, .5, .15)); if (win) embers(K, t, 10, { y: 230, w: 240, up: 220, c: ['#fffbe0', '#ffd45e', '#ffb52b'], r: 5, seed: seed + 2 }); }; return art(24, f(0), { win: f(1) }); };
X.P1 = pigCard('rich', ['#ffb0e0', '#b04ac8', '#4a1a86'], 1); X.P2 = pigCard('brick', ['#ffd08a', '#f0705a', '#8c2450'], 2); X.P3 = pigCard('straw', ['#a8f0ff', '#4aa8e0', '#2a4aa0'], 3);

// ---------- the pot ----------
X.P4 = art(20, (K, t) => {
  sign(K, ['#b8ffb0', '#3fae7a', '#145a5a'], 4); K.on('under', () => K.soft(oval(150, 246, 90, 40), '#ff8a1a', 14, .5));
  const F = (x, l, w, ph) => ['#e02a1a', '#ff8a1f', '#ffd84a'].forEach((c, i) => { const k = 1 - i * .26, h = l * k * (1 + .16 * wave(t, 3, ph)); K.fill(curve([[x - w * k, 272, .2], [x - w * .8 * k, 272 - h * .4], [x - w * .2 * k + 5 * wave(t, 2, ph), 272 - h, 0], [x + w * .5 * k, 272 - h * .5], [x + w * k, 272, .2]]), c); });
  [[96, 62, 20, 0], [126, 84, 22, .3], [158, 92, 24, .6], [190, 78, 21, .15], [214, 56, 17, .45]].forEach(q => F(...q));
  [[78, 264, 222, 280], [222, 262, 80, 280]].forEach(l => { K.form(brush([[l[0], l[1]], [l[2], l[3]]], 17, { a: .95, b: .95 }), WOOD, { w: 4.5 }); K.form(oval(l[0], l[1], 7, 8), '#f0c890', { w: 3 }); });
  // the handle, spoon and brew
  K.stroke(curve([[74, 122], [92, 56], [150, 34], [208, 56], [226, 122]], false), INK, 14); K.stroke(curve([[74, 122], [92, 56], [150, 34], [208, 56], [226, 122]], false), '#8f98c0', 7);
  K.turn(8 * wave(t), 176, 130, () => { K.brush([[176, 134], [214, 34]], 15, INK, { a: .9, b: 1 }); K.brush([[176, 134], [214, 34]], 9, '#d99a55', { a: .9, b: 1 }); });
  K.form(curve(mir([[150, 126], [234, 128, .3], [250, 168], [232, 216], [196, 246], [150, 252]])), ['#6a74a8', '#333a6c', '#141838'], { w: 5.5, sh: [[-12, -12, '#080a20', .5]], rim: [6, 6, '#a8b4ec', .7], inside: () => K.fill(oval(150, 262, 90, 34), '#ff8a2a', .35 + .15 * wave(t, 3)) });
  K.form(oval(150, 126, 92, 23), ['#8f98c0', '#4a5284'], { w: 5 }); K.form(oval(150, 126, 78, 16), ['#d8ff8a', '#5fd03a', '#1f8a3a'], { w: 4, inside: () => K.fill(oval(130, 120, 40, 6), '#fff', .3) });
  const B = [[112, 10, 0], [150, 14, .33], [186, 9, .66], [134, 8, .5], [168, 8, .15]]; B.forEach(([x, r, ph]) => { const u = (t + ph) % 1, k = u < .8 ? u / .8 : 0, R = r * k; if (R > 1) { K.form(oval(x, 126 - R * .8, R), K.rad(['#f4ffc0', '#8fe84a', '#3aa83a']), { w: 3.6 }); K.fill(oval(x - R * .3, 126 - R * 1.2, R * .28), '#fff', .9); } });
  K.fill(brush([[78, 150], [76, 184], [92, 214]], 13), '#fff', .55); K.fill(oval(100, 226, 6, 4), '#fff', .5);
  K.on('over', () => { for (let i = 0; i < 4; i++) { const u = (t + i / 4) % 1, x = 110 + i * 26 + 10 * Math.sin(TAU * (u + i * .3)); K.stroke(curve([[x, 108 - u * 70], [x + 9, 94 - u * 70], [x, 80 - u * 70], [x + 9, 66 - u * 70]], false), '#e8ffd8', 7, .5 * Math.sin(Math.PI * u)); } });
});

// ---------- the hard hat ----------
// a yellow builder's hat seen from the front, with a little straw house on its badge. g: where the gleam is (0-1)
function hat(K, { g = -1, w = 5.5 } = {}) {
  const Y = ['#fff08a', '#ffc91f', '#e88a0c'], SH = '#8a3f06', dome = curve(mir([[150, 46], [196, 52], [236, 84], [254, 132], [258, 190, .3], [204, 200], [150, 203]]));
  K.form(dome, K.lin(Y), { w, sh: [[-13, -9, SH, .42]], rim: [6, 7, '#fffbd8', .9], inside: () => {
    // two raised side ribs
    [-1, 1].forEach(s => { K.brush([[150 + s * 45, 44], [150 + s * 73, 88], [150 + s * 84, 204]], 25, '#a8560a', { a: .55, b: .9 }); K.brush([[150 + s * 43, 44], [150 + s * 70, 88], [150 + s * 81, 204]], 18, '#ffd53a', { a: .55, b: .9 }); K.brush([[150 + s * 40, 46], [150 + s * 66, 90], [150 + s * 76, 200]], 6, '#fff6b0', { a: .5, b: .8 }); });
    K.fill(brush([[76, 92], [64, 122], [62, 156]], 13), '#fff', .7); K.fill(oval(84, 76, 7, 6), '#fff', .75);
    if (g >= 0 && g <= 1) K.fill(poly([[-40 + g * 330, 30], [-4 + g * 330, 30], [-54 + g * 330, 220], [-90 + g * 330, 220]]), '#fff', .55);
  } });
  // the middle rib
  K.form(curve([[130, 52, .2], [136, 40], [150, 36], [164, 40], [170, 52, .2], [178, 120], [180, 200, .2], [120, 200, .2], [122, 120]]), K.lin(['#fff6b0', '#ffd23a', '#f09a12']), { w: w * .8, sh: [-7, 0, SH, .35], rim: [4, 5, '#fffbe0', .9] });
  // the brim comes towards you
  K.form(curve([[18, 196, .3], [44, 180], [92, 188], [150, 191], [208, 188], [256, 180], [282, 196, .3], [270, 220], [214, 243], [150, 250], [86, 243], [30, 220]]), K.lin(['#ffe866', '#ffbe1a', '#d9780a'], 0, 180, 0, 250, true), { w, sh: [0, -11, SH, .5], rim: [0, 5, '#fffbd8', .95], inside: () => { K.stroke(curve([[36, 204], [88, 222], [150, 228], [212, 222], [264, 204]], false), '#d9780a', 3.4, .7); K.fill(brush([[60, 196], [90, 203], [122, 206]], 7), '#fff', .75); } });
  // the badge
  K.form(oval(150, 142, 33, 32), ['#ffffff', '#e4ecff', '#b8c6ee'], { w: w * .78, sh: [-4, -5, '#5a6aa8', .4] });
  K.form(poly([[138, 141], [162, 141], [161, 161], [139, 161]]), ['#ffd98a', '#e0953a'], { w: 3 }); K.form(curve([[125, 144, 0], [150, 118, .2], [175, 144, 0], [162, 141], [150, 144], [138, 141]]), ['#ff8a6a', '#d8303c'], { w: 3.4 }); K.fill(curve([[146, 161, .2], [146, 152], [150, 149], [154, 152], [154, 161, .2]]), '#5a2c14');
}
const hard = win => (K, t) => {
  const hop = win ? Math.abs(Math.sin(TAU * t)) : 0, sq = win ? pulse(t, .02, .09) + pulse(t, .5, .09) + pulse(t, .98, .09) : 0;
  K.on('under', () => K.soft(oval(150, 158, 116), '#ffd23a', 16, win ? .5 : .32));
  K.group(`translate(0 ${(4 - 22 * hop).toFixed(2)})`, () => K.zoom(1 + .06 * sq, 1 - .1 * sq, 150, 246, () => K.turn(win ? 9 * wave(t) : 3.6 * wave(t), 150, 232, () => hat(K, { g: win ? (t * 2) % 1 * 1.3 - .1 : t * 2.4 - .5 }))));
  K.glint(82, 82 - 16 * hop, 17 * pulse(t, .12, .13)); K.glint(222, 196 - 16 * hop, 15 * pulse(t, .62, .13));
  if (win) K.on('over', () => { const Q = rnd(5), C = ['#ffe680', '#ffc91f', '#e8b06a', '#fff6c8']; for (let i = 0; i < 26; i++) { const an = -Math.PI * Q(), u = (t * 2 + (i % 2 ? .02 : .08) * Q()) % 1, d = 60 + 110 * u * (.6 + Q() * .6), x = 150 + Math.cos(an) * d * 1.05, y = 236 + Math.sin(an) * d * .75 + 60 * u * u, L = 7 + Q() * 7; K.turn(u * 300 + i * 40, x, y, () => K.brush([[x - L, y], [x + L, y]], 4.6, C[i % 4], { a: .3, b: .3, op: Math.min(1, (1 - u) * 2.2) })); } });
};
X.O = art(18, hard(0), { win: hard(1), fps: 14 });

// ---------- the saws ----------
// a round blade with hooked, gold-tipped teeth, turned by `a` (the light on the steel stays where it is). It turns clockwise.
function blade(K, cx, cy, R, a, { w = 5.5, n = 12, blur = 0, gold } = {}) {
  const C = gold ? { s: ['#fffbe0', '#ffd45e', '#c47a14'], sh: '#7a3c08', l: '#b8700f', d: '#7a3c08', t: ['#ff8a4a', '#fff0d8'] } : { s: ['#f4f7ff', '#b4bfe2', '#66719c'], sh: '#2c3464', l: '#8d99c4', d: '#39406c', t: ['#f5a623', '#ffe680'] };
  const p = TAU / n, P = (g, r) => [cx + Math.cos(g) * r * R, cy + Math.sin(g) * r * R], k = R / 118, out = [], ring = (r, g0, g1, m = 8) => { const L = []; for (let i = 0; i <= m; i++) L.push(P(lerp(g0, g1, i / m), r)); return L; };
  for (let i = 0; i < n; i++) { const g = a + i * p; out.push([...P(g + .02 * p, .775), .9], [...P(g + .4 * p, .85), .7], [...P(g + .92 * p, 1), 0], [...P(g + .83 * p, .85), .3]); }
  K.form(curve(out), K.lin(C.s), { w, sh: [[-7 * k, -10 * k, C.sh, .45]], rim: [4 * k, 6 * k, '#fff', .95], inside: () => {
    K.stroke(oval(cx, cy, R * .73), C.l, 2.6 * k, .8); K.stroke(oval(cx, cy, R * .58), C.l, 2 * k, .55);
    // the slots that let the steel breathe
    for (let i = 0; i < 4; i++) { const g = a + i * TAU / 4 + .5, L = [P(g, .5), P(g + .13, .58), P(g + .16, .68)]; K.brush(L, 9 * k, C.d, { a: .8, b: .8 }); K.fill(oval(...P(g + .16, .685), 6.4 * k), C.d); }
    // light on the steel
    [[-2.5, .34, .8], [.62, .3, .5]].forEach(([g, v, op]) => K.fill(poly([[cx, cy], P(g - v, 1.1), P(g - v * .25, 1.1)]), '#fff', op * .75)); K.fill(poly([[cx, cy], P(-1.98, 1.1), P(-1.9, 1.1)]), '#fff', .6);
  } });
  K.clip(curve(out), () => { for (let i = 0; i < n; i++) { const g = a + i * p; K.fill(poly([P(g + .5 * p, .93), P(g + .95 * p, 1.03), P(g + .9 * p, .885), P(g + .62 * p, .885)]), C.t[0]); K.fill(poly([P(g + .5 * p, .955), P(g + .95 * p, 1.03), P(g + .87 * p, .945), P(g + .6 * p, .915)]), C.t[1]); } });
  // it turns so fast that the light smears
  if (blur) K.clip(curve(out), () => { for (let i = 0; i < 6; i++) { const g = a * 2 + i * TAU / 6; K.brush(ring(.86 - (i % 3) * .11, g, g + .8, 10), 9 * k, '#fff', { a: 0, b: .8, op: .55 * blur }); } });
  // the painted middle: two arrows show which way it turns
  K.form(oval(cx, cy, R * .4), GOLD, { w: w * .85, sh: [-3 * k, -4 * k, '#7a3c08', .5] }); K.form(oval(cx, cy, R * .335), ['#ff8a6a', '#dc2f3c', '#8c1230'], { w: w * .6, sh: [-5 * k, -7 * k, '#5a0820', .45], inside: () => { for (let i = 0; i < 2; i++) { const g = a + i * TAU / 2; K.brush(ring(.255, g + .35, g + 2.05), 8 * k, '#fff0d8', { a: .5, b: 1 }); K.fill(poly([P(g + 2.02, .19), P(g + 2.02, .32), P(g + 2.66, .255)]), '#fff0d8'); } } });
  K.form(poly([0, 1, 2, 3, 4, 5].map(i => P(a + i * TAU / 6, .15))), GOLD, { w: w * .75, sh: [-2.5 * k, -3.5 * k, '#7a3c08', .55], rim: [2 * k, 3 * k, '#fffbe0', .9] }); K.form(oval(cx, cy, R * .07), ['#8a94bc', '#3a4272'], { w: w * .5 });
}
const saw = (gold, win) => (K, t) => {
  const j = 1.3 * wave(t, 6), cx = 150 + j * .5, cy = 128 + j - (win ? 7 * ease(Math.sin(Math.PI * t)) : 0), R = 118;
  K.on('under', () => K.soft(oval(150, 140, 118), gold ? '#ffb52a' : '#7ab8ff', 16, win || gold ? .5 : .32));
  blade(K, cx, cy, R, t * Math.PI, { blur: win ? 1 : .55, gold });
  // sawdust: heaps behind the ribbon, and chips thrown up by the teeth
  K.puffs([[30, 214, 8], [43, 208, 11], [58, 203, 13], [74, 206, 11], [88, 212, 8], [212, 212, 8], [226, 206, 11], [242, 203, 13], [257, 208, 11], [270, 214, 8]], ['#fff0b8', '#f0b850'], { w: 4, line: INK, sh: '#b4660f' });
  K.on('over', () => { const Q = rnd(7), C = ['#fff6c8', '#ffd45e', '#ffb03a', '#e8b06a'], N = win ? 44 : 28; for (let i = 0; i < N; i++) { const left = i % 4 !== 3, ph = Q(), sp = .7 + Q() * .6, an = left ? -Math.PI * (.62 + Q() * .3) : -Math.PI * (.12 + Q() * .26), u = (t * 2 + ph) % 1, d = 8 + u * (left ? 120 : 80) * sp * (win ? 1.15 : 1), x = (left ? 66 : 234) + Math.cos(an) * d, y = 200 + Math.sin(an) * d + 74 * u * u, r = (5 + Q() * 5) * (1 - u * .55), op = Math.min(1, (1 - u) * 2.4); K.turn(u * 420 + ph * 360, x, y, () => K.fill(i % 3 ? box(x - r, y - r * .42, r * 2, r * .84, 1.5) : oval(x, y, r * .62), C[i % 4], op)); } K.glint(win ? 206 : 98, win ? 80 : 54, 16 * pulse(t, .75, .14)); if (gold || win) K.glint(224, 110, 17 * pulse(t, .3, .16)); });
  ribbon(K, 'WHEEL', { y: 226, c: gold ? ['#ff9a5a', '#d8481f', '#8c1a12'] : ['#7fc4ff', '#2a6ce8', '#163a9c'], back: gold ? '#4a0a08' : '#0c1c5a', t, gleam: t * 1.6 - .3 });
};
X.S = art(18, saw(0, 0), { win: saw(0, 1), fps: 16 }); X.Sg = art(18, saw(1, 0), { win: saw(1, 1), fps: 16 });

// ---------- letters: brick, plank and straw ----------
['A', 'K', 'Q', 'J', 'T', 'N'].forEach((k, i) => { const kind = Math.floor(i / 2), F = [['#ff9a7a', '#d8463c', '#8c1c30'], ['#f2c08a', '#b8743a', '#6d3a1c'], ['#fff0a8', '#f2c04a', '#b87414']][kind], R = [['#ff8a8a', '#e02c44', '#8c0c34', '#ffb0a8'], ['#8fc8ff', '#2f6cf0', '#142f9c', '#c0e0ff'], ['#a4f08a', '#2fae4e', '#0c5a3c', '#d0ffb8'], ['#dca0ff', '#8f3cdc', '#461490', '#f0d0ff'], ['#ffd08a', '#f07f1e', '#a83a0c', '#ffe8b8'], ['#9ff4f0', '#14aab4', '#0a5276', '#d0ffff']][i];
  X[k] = art(1, K => letter(K, { T: '10', N: '9' }[k] || k, { fnt: 'luckiest-guy', face: F, rim: R, deep: R[2], rw: 19, gloss: .16, pat: b => {
    if (kind === 0) for (let y = b[1] - 4, r = 0; y < b[1] + b[3] + 20; y += 25, r++) { K.fill(box(b[0] - 20, y, b[2] + 40, 4.4), '#ffe3cc', .95); for (let x = b[0] - 20 + (r % 2) * 22; x < b[0] + b[2] + 20; x += 44) { K.fill(box(x, y, 4.4, 25), '#ffe3cc', .95); K.fill(box(x + 4.4, y + 18, 40, 7), '#6d1024', .3); if ((x + r) % 3 < 1.4) K.fill(box(x + 4.4, y + 4.4, 39.6, 20), '#fff', .13); } }
    if (kind === 1) { for (let y = b[1] + 6, r = 0; y < b[1] + b[3] + 30; y += 34, r++) { K.fill(box(b[0] - 20, y, b[2] + 40, 4.4), '#4a2210', .9); K.brush([[b[0] - 8, y + 14], [b[0] + b[2] * .5, y + 18 + (r % 2) * 5], [b[0] + b[2] + 8, y + 13]], 3, '#6d3a1c', { a: .3, b: .3 }); K.brush([[b[0] + b[2] * .2, y + 26], [b[0] + b[2] * .8, y + 25]], 2.4, '#6d3a1c', { a: .1, b: .1 }); } }
    if (kind === 2) { const Q = rnd(3 + i); for (let j = 0; j < 60; j++) { const x = b[0] + Q() * b[2], y = b[1] + Q() * b[3], a = -.35 + Q() * .7; K.brush([[x - 22 * Math.sin(a), y - 22], [x + 22 * Math.sin(a), y + 22]], 3.8, j % 3 ? '#a8660f' : '#fffbe0', { a: .1, b: .1, op: .6 }); } }
  } })); });
Object.defineProperty(X, 'kit', { value: { pig, wolf, blade, hat, WOOD, GOLD, INK } }); // shared with props.js
