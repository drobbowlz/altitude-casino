'use strict';
// Black Gold Gusher: boom-town dusk, riveted steel, teal paint and glossy crude
const { TAU, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, Sheet, ribbon, embers, eye, tongues, letter } = require('./kit');
const GOLD = ['#fff2ae', '#ffcf4d', '#e39a22', '#b4660f'], STEEL = ['#f4f8ff', '#b8c4d8', '#6d7a98', '#dfe8f8'], CRUDE = ['#6a62a8', '#26204a', '#0e0a20'], INK = '#1c1024', X = module.exports = {};
const art = (n, draw, o = {}) => { const run = f => t => { const K = new Sheet(); K.line = INK; f(K, t); return K.svg(); }; return { n, fps: 12, draw: run(draw), ...o, win: o.win && run(o.win) }; };
const rig = yaw => { const P = (x, y, d = 0) => [150 + x + yaw * d, y], A = (L, d = 0) => L.map(p => [...P(p[0], p[1], d), ...p.slice(2)]); return { P, A, M: (L, d) => A(mir(L, 0), d), S: (L, s) => L.map(p => [p[0] * s, ...p.slice(1)]) }; };
// a riveted steel porthole on the desert
function plate(K, c) {
  const cx = 150, cy = 158, O = r => { const p = []; for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, .12]); } return curve(p); };
  K.form(O(132), K.lin(STEEL), { sh: [-5, -8, '#2c3450', .55], rim: [4, 5, '#fff', .9] }); K.form(O(110), K.lin(c), { w: 4.5, sh: [0, 9, '#160a24', .4], inside: () => { K.soft(oval(206, 116, 40), '#fff3c0', 10, .5); K.fill(oval(206, 116, 25), '#fff6d8'); K.fill(curve([[20, 226], [70, 208], [130, 222], [190, 206], [290, 224], [290, 300], [20, 300]]), INK, .25); const d = (x, h) => { K.brush([[x - h * .2, 224], [x, 224 - h]], 3.4, INK, { a: 1, b: .6, op: .32 }); K.brush([[x + h * .2, 224], [x, 224 - h]], 3.4, INK, { a: 1, b: .6, op: .32 }); [.25, .5, .75].forEach(u => K.brush([[x - h * .2 * (1 - u), 224 - h * u], [x + h * .2 * (1 - u), 224 - h * u]], 2.6, INK, { a: 1, b: 1, op: .32 })); }; d(70, 64); d(236, 46); } });
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU, x = cx + Math.cos(a) * 119, y = cy + Math.sin(a) * 119; K.form(oval(x, y, 6), K.rad(['#fff', '#aab6cc', '#5a6680']), { w: 3 }); }
}

// ---------- Dusty the prospector ----------
function dusty(K, t, { yaw = 0, talk = 0, joy = 0, lid } = {}) {
  const { P, A, M, S } = rig(yaw), C = ['#ffd49a', '#d8965a', '#94562f'], SH = '#5a2a1c', W = ['#fffaf0', '#ecd6b8'], bl = lid != null ? 1 - lid : 1 - Math.max(pulse(t, .32, .05), pulse(t, .78, .05)), J = talk * 20;
  // dungarees
  K.form(curve(M([[0, 206], [40, 206], [84, 222], [102, 240, .3], [80, 258], [42, 271], [0, 276]], 0)), ['#ff8a5a', '#d84a34', '#8c2030'], { sh: [0, -8, '#4a0a1c', .5], inside: () => { [-1, 1].forEach(s => { K.fill(poly(A(S([[28, 200], [50, 204], [52, 290], [30, 290]], s))), '#3a6ad0'); K.brush(A(S([[29, 200], [31, 290]], s)), 2.6, INK, { a: 1, b: 1 }); K.brush(A(S([[50, 204], [52, 290]], s)), 2.6, INK, { a: 1, b: 1 }); }); K.fill(box(...P(-52, 246), 104, 60), '#3a6ad0'); [-41, 41].forEach(x => K.form(oval(...P(x, 246), 6), GOLD, { w: 3 })); } });
  // ears
  [-1, 1].forEach(s => K.turn(s * (7 * pulse(t, s > 0 ? .2 : .6, .06) - 8 * joy), ...P(s * 56, 96, -.2), () => { K.form(curve(A(S([[34, 96], [48, 48], [84, 14, 0], [100, 58], [92, 104], [70, 116]], s), -.3)), C, { sh: [-7 * s, 0, SH, .5] }); K.form(curve(A(S([[50, 92], [60, 58], [82, 32, 0], [89, 64], [82, 94]], s), -.3)), ['#ffc8b8', '#c86a5a'], { w: 3 }); K.brush(A(S([[56, 98], [66, 78], [70, 58]], s), -.3), 8, '#fff3e0', { a: .8 }); }));
  // kerchief
  K.form(curve(M([[0, 208], [40, 206], [58, 214, .3], [36, 232], [0, 254, 0]], 0)), ['#ffe27a', '#f2a81e', '#b8660f'], { w: 4.5, inside: () => [[-30, 218], [0, 222], [30, 218], [-14, 232], [14, 232]].forEach(q => K.fill(oval(...P(q[0], q[1]), 3), '#a8300f')) });
  // face
  K.form(curve(M([[0, 72], [40, 74], [72, 96], [84, 130], [104, 148, 0], [88, 160], [98, 180, 0], [72, 188], [46, 208 + J * .4], [22, 220 + J], [0, 222 + J]], 0)), C, { sh: [[0, -12, SH, .4], [-7, -3, SH, .3]], rim: [5, 6, '#fff0d0', .8], inside: () => [-1, 1].forEach(s => { K.fill(curve(A(S([[26, 156], [60, 140], [96, 146], [98, 184], [50, 214 + J], [16, 212 + J]], s), .4)), W[0]); K.fill(curve(A(S([[12, 124], [22, 106], [44, 100], [58, 114], [38, 120]], s), .6)), W[0]); }) });
  // eyes
  [-1, 1].forEach(s => { if (joy > .5) K.brush(A(S([[20, 138], [38, 122], [56, 138]], s), .85), 8, INK, { a: .4, b: .4 }); else eye(K, ...P(s * 38, 132, .85), 20, 20, { iris: ['#9ff0e0', '#22a0a8', '#0f4a66'], open: bl, look: [yaw * .35, 1], pupil: .5, line: INK, lash: 6, round: true }); K.brush(A(S([[18, 106 - 4 * joy], [38, 97 - 6 * joy], [60, 104 - 4 * joy]], s), .85), 8, '#7a3f24', { a: .3, b: .1 }); });
  // jaw, muzzle
  if (talk > .05) { K.form(curve(M([[0, 184], [30, 184], [36, 192 + J * .3], [24, 210 + J], [0, 215 + J]], 1.1)), ['#8c1238', '#4a0620'], { w: 5, inside: () => K.fill(oval(...P(0, 214 + J, 1.1), 20, 13), '#ff7a92') }); K.form(poly(A([[-9, 192], [9, 192], [8, 203], [-8, 203]], 1.1)), '#fffdf0', { w: 2.6 }); }
  [-1, 1].forEach(s => K.form(curve(A(S([[0, 158], [24, 157], [42, 170], [40, 186], [24, 196], [1, 190]], s), 1.2)), W, { w: 4.5, sh: [0, -6, '#b8886a', .5] })); K.fill(box(...P(-8, 158, 1.2), 16, 24), W[0]); if (talk < .3) K.brush(A([[-26, 200], [-10, 207], [0, 208], [12, 206], [28, 198]], 1), 5.5, INK, { a: .3, b: .3 });
  [-1, 1].forEach(s => [[22, 178], [32, 174], [32, 184]].forEach(q => K.fill(oval(...P(s * q[0], q[1], 1.25), 2), INK)));
  K.form(curve(M([[0, 146], [18, 146], [26, 155], [14, 169], [0, 173]], 1.5)), ['#6a4a5a', '#1c0f1c'], { w: 4 }); K.fill(oval(...P(-8, 153, 1.5), 7, 3.6), '#fff', .9);
  // a straw between his teeth
  K.brush([P(26, 196, 1.1), P(50, 192, 1.2), P(74, 180 + 4 * wave(t, 2), 1.3)], 5, '#e8b84a', { a: 1, b: .6 });
  // tin hat with a lamp
  const hy = -9 * joy * Math.abs(wave(t, 2)); K.group(`translate(0 ${hy.toFixed(2)})`, () => K.turn(-6, 150, 80, () => {
    K.form(curve(M([[0, 22], [40, 26], [72, 52], [78, 86], [40, 94], [0, 96]], .25)), ['#ffe27a', '#f2a81e', '#b8660f'], { sh: [-9, -7, '#7a3408', .45], rim: [5, 5, '#fff6c0', .8], inside: () => { K.brush(A([[0, 14], [0, 98]], .25), 15, '#ffeaa0', { a: .9, b: .9 }); [-1, 1].forEach(s => K.brush(A(S([[24, 22], [38, 54], [42, 98]], s), .25), 3.4, '#b8660f', { a: .5, b: .5 })); K.stroke(oval(196, 66, 9, 6), '#b8660f', 2.6, .7); } });
    K.form(curve([[52, 98, .2], [70, 84], [150, 78], [230, 84], [250, 98, .2], [230, 108], [150, 102], [70, 108]]), ['#ffe98a', '#f2a01a', '#b8600f'], { sh: [0, -5, '#7a3408', .5], rim: [0, 4, '#fff6c0', .9] });
    K.form(oval(...P(0, 66, .4), 18), K.lin(STEEL), { w: 4.5 }); K.form(oval(...P(0, 66, .4), 11.5), K.rad(['#fff', '#fff3b0', '#ffc23a'], .4, .35, .8), { w: 3 }); K.on('over', () => K.soft(oval(...P(0, 60, .4), 26), '#fff3b0', 9, .5 + .25 * wave(t, 2)));
  }));
}
X.P1 = art(24, (K, t) => { plate(K, ['#ffb07a', '#e0584a', '#5a1f58']); K.turn(2.2 * wave(t), 150, 260, () => dusty(K, t, { yaw: 7 * wave(t, 1, .12) })); }, { win: (K, t) => { plate(K, ['#ffb07a', '#e0584a', '#5a1f58']); K.group(`translate(0 ${(4 - 12 * Math.abs(wave(t, 1.5))).toFixed(1)})`, () => K.turn(6 * wave(t, 2), 150, 260, () => dusty(K, t, { joy: 1, talk: .5 + .4 * wave(t, 3), yaw: 6 * wave(t, 2, .1) }))); embers(K, t, 10, { y: 230, w: 240, up: 220, c: ['#fffbe0', '#ffd45e', '#ffb52b'], r: 5 }); } });

// ---------- the old truck ----------
const truck = (K, t, win) => {
  plate(K, ['#b8f0e8', '#3aa8a8', '#1a4a6a']); const b = (win ? 4 : 2) * wave(t, 4), TL = ['#8ff0e0', '#22a8a0', '#0f5f6e'], SH = '#083a4a';
  const wheel = (x, y, r) => { K.form(oval(x, y, r), ['#4a4460', '#1c1628'], { w: 5 }); K.form(oval(x, y, r * .6), ['#fff3d0', '#e8c890'], { w: 3.6 }); for (let i = 0; i < 6; i++) { const a = (i + (win ? 2 : 1) * t * 2) / 6 * TAU; K.brush([[x, y], [x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55]], 4.6, '#c0502a', { a: .8, b: .8 }); } K.form(oval(x, y, r * .2), GOLD, { w: 3 }); };
  K.on('over', () => { for (let i = 0; i < 4; i++) { const u = (t * 2 + i / 4) % 1; K.fill(oval(30 - u * 26, 216 - u * 26, 5 + 13 * u), '#f4e4cc', .55 * (1 - u)); } });
  K.group(`translate(4 ${(b + 6).toFixed(2)})`, () => K.turn((win ? 3 : 1.2) * wave(t, 2), 150, 230, () => {
    // barrels in the back
    [[52, 116, ['#ff8a5a', '#d8402c', '#8c1a26']], [92, 108, ['#8fc0ff', '#2f6ce0', '#1a3a94']], [72, 84, ['#ffe27a', '#f2a01e', '#b8600f']]].forEach(([x, y, c], i) => K.group(`translate(0 ${(-1.6 * Math.abs(wave(t, 4, i * .2))).toFixed(2)})`, () => { K.form(box(x - 20, y, 40, 52, 7), K.lin([[0, c[2]], [.3, c[0]], [.55, c[1]], [1, c[2]]], 0, 0, 1, 0), { w: 4.5, inside: () => [y + 14, y + 34].forEach(v => K.fill(box(x - 24, v, 48, 4.5), INK, .4)) }); K.form(oval(x, y + 3, 19, 6), [c[0], c[1]], { w: 3.6 }); K.fill(oval(x + 7, y + 2, 4, 2), INK); }));
    K.form(poly([[18, 150], [128, 150], [128, 196], [24, 196]]), ['#d89a5a', '#a8642f', '#6d3a1c'], { w: 5, sh: [0, -8, '#3a1a0c', .5], inside: () => [164, 180].forEach(y => K.brush([[14, y], [132, y]], 3.6, '#4a2210', { a: 1, b: 1 })) });
    // cab, bonnet
    K.form(curve([[122, 196, .2], [124, 116, .3], [142, 92, .4], [196, 90, .4], [212, 132, .3], [214, 196, .2]]), TL, { sh: [0, -14, SH, .45], rim: [5, 5, '#eafffa', .8] }); K.form(curve([[140, 138, .2], [146, 108, .3], [190, 106, .3], [200, 138, .2]]), ['#e8fbff', '#8fd0f0'], { w: 4.5, inside: () => { K.fill(poly([[160, 100], [174, 100], [158, 142], [144, 142]]), '#fff', .8); } });
    K.form(curve([[206, 196, .2], [206, 138, .3], [250, 136], [274, 150], [280, 196, .2]]), TL, { sh: [0, -12, SH, .45], rim: [4, 5, '#eafffa', .85], inside: () => [152, 164, 176].forEach(y => K.brush([[222, y], [262, y]], 4, SH, { a: .6, b: .6 })) }); K.brush([[176, 152], [194, 152]], 6, INK, { a: .6, b: .6 });
    K.form(curve([[106, 210, .2], [100, 188], [66, 166], [30, 188], [22, 210, .2], [40, 212, .2], [66, 188], [92, 212, .2]]), TL, { w: 5, rim: [0, 5, '#eafffa', .8] }); K.form(curve([[272, 210, .2], [270, 188], [236, 164], [200, 184], [184, 202, .3], [130, 204, .2], [130, 214, .2], [204, 212, .2], [236, 188], [258, 212, .2]]), TL, { w: 5, rim: [0, 5, '#eafffa', .8] });
    wheel(66, 214 - b * .7, 27); wheel(236, 214 - b * .7, 27);
    K.form(oval(278, 160, 13, 14), K.lin(STEEL), { w: 4.5 }); K.form(oval(281, 160, 8, 10), ['#fffbe0', '#ffe27a'], { w: 2.8 }); K.on('over', () => K.fill(poly([[286, 158], [300, 144], [300, 190], [286, 168]]), '#fff3b0', .5 + .2 * wave(t, 3))); K.form(box(262, 200, 30, 10, 4), K.lin(STEEL), { w: 4 });
    K.on('over', () => K.fill(brush([[128, 126], [130, 108], [144, 96]], 6), '#fff', .8));
  }));
};
X.P2 = art(20, (K, t) => truck(K, t, 0), { win: (K, t) => truck(K, t, 1), fps: 14 });

// ---------- boots ----------
let n = v => (+v).toFixed(2);
const boots = (K, t, win) => {
  plate(K, ['#ffe0a0', '#e8a04a', '#7a3a34']); const boot = (dx, dy, a, k) => K.group(`translate(${n(dx)} ${n(dy)}) scale(${k})`, () => K.turn(a, 150, 230, () => {
    const L = curve([[112, 60, .2], [130, 72], [150, 76], [170, 72], [190, 60, .2], [186, 120], [184, 170], [196, 192], [232, 208], [250, 226], [246, 240, .3], [174, 242, .2], [160, 232, .2], [146, 236, .2], [116, 238, .3], [112, 200], [118, 150], [114, 100]]);
    K.form(L, ['#e08a4a', '#a84a24', '#5f2418'], { sh: [[-9, -4, '#34100c', .5]], rim: [5, 5, '#ffd0a0', .75], inside: () => {
      K.fill(curve([[106, 56], [150, 80], [196, 56], [190, 96], [168, 112], [150, 132, 0], [132, 112], [112, 96]]), '#1fa098'); K.stroke(curve([[110, 96], [132, 112], [150, 132, 0], [168, 112], [190, 96]], false), '#ffe2a8', 4); K.form(star(150, 98, 13, .45, 5), GOLD, { w: 3 });
      K.stroke(curve([[126, 150], [140, 166], [150, 150], [160, 166], [174, 150]], false), '#ffe2a8', 3.6); K.stroke(curve([[126, 166], [140, 182], [150, 166], [160, 182], [174, 166]], false), '#ffb06a', 3); K.stroke(curve([[184, 206], [204, 200], [226, 214], [230, 230]], false), '#ffe2a8', 3.4); K.fill(brush([[122, 104], [124, 140], [120, 180]], 8), '#fff', .45);
    } });
    K.form(curve([[112, 236, .2], [176, 238, .2], [190, 236], [250, 236, .3], [248, 247, .3], [178, 249, .2], [168, 243, .2], [152, 244, .2], [150, 258, .2], [114, 258, .2]]), ['#6a3a2a', '#2c1416'], { w: 4.5 });
    // spur
    K.stroke(curve([[112, 214], [150, 220], [184, 212]], false), INK, 9); K.stroke(curve([[112, 214], [150, 220], [184, 212]], false), '#ffd45e', 5); K.brush([[112, 214], [94, 212]], 8, INK, { a: 1, b: 1 }); K.brush([[112, 214], [96, 212]], 4.4, '#ffd45e', { a: 1, b: 1 }); K.turn(t * 90 * (win ? 4 : 1), 90, 212, () => { K.form(star(90, 212, 15, .5, 8), GOLD, { w: 3.4 }); K.fill(oval(90, 212, 3), INK); });
  }));
  const s1 = win ? Math.max(0, wave(t, 2)) : 0, s2 = win ? Math.max(0, wave(t, 2, .5)) : 0;
  boot(-32 - 0, 22 - 26 * s1, -5 + 1.5 * wave(t) - 10 * s1, .92); boot(28, 30 - 26 * s2, 4 - 1.5 * wave(t) + 8 * s2 + 5 * pulse(t, .5, .2) * (win ? 0 : 1), .92);
  K.glint(66, 206, 17 * pulse(t, .2, .12)); K.glint(120, 212, 15 * pulse(t, .65, .12));
};
X.P3 = art(24, (K, t) => boots(K, t, 0), { win: (K, t) => boots(K, t, 1) });

// ---------- cactus ----------
const cactus = (K, t, win) => {
  plate(K, ['#d8b8ff', '#8a5ad8', '#3a1f72']); const G = ['#a8f08a', '#3fae5a', '#125a4a'], SH = '#0a3a38', a = (win ? 8 : 3) * wave(t, win ? 2 : 1);
  K.form(curve([[60, 252], [100, 236], [150, 232], [206, 236], [242, 252], [200, 268], [150, 272], [100, 268]]), ['#ffd89a', '#d8904a'], { w: 5 });
  const spine = (x, y) => [[-5, -4], [5, -4], [0, 6]].forEach(q => K.brush([[x, y], [x + q[0], y + q[1]]], 2.6, '#f4ffe0', { a: .8, b: .2 }));
  K.turn(a, 150, 250, () => {
    [[-1, 178, 0], [1, 160, .3]].forEach(([s, y, ph]) => K.turn(s * (win ? 14 : 4) * wave(t, win ? 2 : 1, ph) - s * (win ? 8 : 0), 150 + s * 30, y, () => { const L = curve([[150 + s * 24, y - 10, .3], [150 + s * 56, y - 12], [150 + s * 60, y - 28], [150 + s * 60, y - 54], [150 + s * 76, y - 68], [150 + s * 92, y - 54], [150 + s * 92, y - 14], [150 + s * 82, y + 10], [150 + s * 58, y + 20], [150 + s * 24, y + 18, .3]]); K.form(L, G, { sh: [-6, -5, SH, .45], rim: [4, 4, '#eaffd0', .7], inside: () => { K.brush([[150 + s * 76, y - 60], [150 + s * 76, y - 14], [150 + s * 60, y + 4], [150 + s * 30, y + 4]], 4, SH, { a: .5, b: .5, op: .5 }); } }); spine(150 + s * 84, y - 34); spine(150 + s * 68, y - 14); }));
    K.form(curve([[108, 250, .2], [110, 150], [116, 104], [150, 84], [184, 104], [190, 150], [192, 250, .2], [150, 256]]), G, { sh: [-11, -4, SH, .45], rim: [6, 6, '#eaffd0', .75], inside: () => { [-22, 0, 22].forEach(x => K.brush([[150 + x * .7, 90], [150 + x * 1.1, 170], [150 + x, 256]], 4.4, SH, { a: .4, b: .7, op: .5 })); } }); [[128, 214], [172, 224], [126, 238], [174, 194]].forEach(q => spine(...q));
    // a sleepy face
    const bl = win ? 1 : 1 - Math.max(pulse(t, .25, .06), pulse(t, .7, .06)); [-1, 1].forEach(s => { if (win) K.brush([[150 + s * 20 - 10, 152], [150 + s * 20, 142], [150 + s * 20 + 10, 152]], 7, INK, { a: .4, b: .4 }); else eye(K, 150 + s * 20, 148, 12, 13, { iris: ['#7a4a2a', '#3a1c10', '#1c0a08'], open: bl, pupil: .6, line: INK, lash: 4.5, round: true }); K.soft(oval(150 + s * 28, 170, 9, 6), '#ff7a7a', 3, .7); });
    if (win) K.form(curve([[134, 172, .2], [166, 172, .2], [160, 190], [150, 194], [140, 190]]), ['#8c1238', '#4a0620'], { w: 4 }); else K.brush([[136, 174], [150, 183], [164, 174]], 5.4, INK, { a: .3, b: .3 });
    K.brush([[150, 163], [150, 168]], 5, INK, { a: .8, b: .8 });
    // flower and hat
    K.group(`translate(0 ${n(win ? -12 * Math.abs(wave(t, 2)) : -1.5 * Math.abs(wave(t)))})`, () => K.turn(-5, 150, 90, () => { K.form(curve([[110, 92, .2], [112, 52], [130, 36], [150, 46, .4], [170, 36], [188, 52], [192, 92, .2]]), ['#e8b87a', '#b8743a', '#7a4322'], { sh: [-9, -4, '#4a2210', .5], rim: [5, 5, '#ffe8c0', .7], inside: () => { K.fill(box(100, 74, 100, 15), '#d8402c'); K.brush([[150, 44], [150, 66]], 4, '#7a4322', { a: .8, b: .2 }); } }); K.form(curve([[66, 84, 0], [90, 98], [150, 104], [210, 98], [234, 84, 0], [226, 108], [190, 118], [150, 120], [110, 118], [74, 108]]), ['#f4cf94', '#c88444', '#8a4c28'], { sh: [0, -5, '#4a2210', .5], rim: [0, 4, '#ffe8c0', .9] }); }));
    for (let i = 0; i < 6; i++) { const g = i / 6 * TAU, x = 226 + 0, y = 90; } K.group('', () => { const s = 1, y = 160 - 70, x = 150 + 76; for (let i = 0; i < 6; i++) { const g = i / 6 * TAU + .2 * wave(t); K.form(oval(x + Math.cos(g) * 10, y + Math.sin(g) * 10, 8), ['#ffc0dc', '#f0508a'], { w: 3 }); } K.form(oval(x, y, 6), '#ffe27a', { w: 2.6 }); });
  });
};
X.P4 = art(24, (K, t) => cactus(K, t, 0), { win: (K, t) => cactus(K, t, 1) });

// ---------- a lattice derrick both big symbols share ----------
function derrick(K, { x = 150, top = 78, bot = 238, w0 = 15, w1 = 56, c = ['#ff9a6a', '#d8402c', '#8c1a26'], n = 5 } = {}) {
  const X0 = u => lerp(w0, w1, u), Y = u => lerp(top, bot, u), bar = (a, b, w) => { K.fill(brush([a, b], w + 6, { a: 1, b: 1 }), INK); }, bar2 = (a, b, w, col) => K.fill(brush([a, b], w, { a: 1, b: 1 }), col), L = [];
  for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n; L.push([[x - X0(u), Y(u)], [x + X0(v), Y(v)], 5, c[2]], [[x + X0(u), Y(u)], [x - X0(v), Y(v)], 5, c[1]]); } for (let i = 0; i <= n; i++) L.push([[x - X0(i / n), Y(i / n)], [x + X0(i / n), Y(i / n)], 6, c[1]]); L.push([[x - w0, top], [x - w1, bot], 9, c[0]], [[x + w0, top], [x + w1, bot], 9, c[1]]);
  L.forEach(l => bar(l[0], l[1], l[2])); L.forEach(l => bar2(l[0], l[1], l[2], l[3])); K.fill(brush([[x - w0 - 1, top], [x - w1 - 1, bot]], 2.6, { a: 1, b: 1 }), '#ffe0d0', .85);
}
const gush = (K, t, win) => { // the wild: a gusher
  K.on('under', () => { K.soft(oval(150, 120, 114), win ? '#ffc23a' : '#ff8a4a', 18, .36 + .2 * win); K.rays(150, 90, 156, win ? '#ffe27a' : '#ffb07a', t, 12, .5); });
  derrick(K, { top: 108, bot: 242 }); const C = win ? ['#fff3a0', '#ffc22e', '#c46a0c'] : CRUDE, hi = win ? '#fff' : '#b8a8ff', k = win ? 1.12 : 1, pump = 1 + .05 * wave(t, 3);
  // crude bursting up through the crown and falling away on both sides
  const arc = (s, dx, top, end, w, ph) => { const f = 1 + .05 * wave(t, 2, ph), x = u => 150 + s * dx * u * f, P = [[150 + s * 5, 128], [150 + s * 9, 84], [x(.3), top + 10], [x(.62), top + 2 * wave(t, 2, ph)], [x(.9), lerp(top, end, .45)], [x(1), end]]; K.form(brush(P, w * k, { a: .75, b: 0, at: .42, p: .8 }), K.lin(C, 0, 0, 0, 1), { w: 5, inside: () => K.fill(brush(P.map(q => [q[0] - s * 1, q[1] - w * .2]), w * .24, { at: .5 }), hi, .8) });
    for (let q = 0; q < 2; q++) { const u = (t * 2 + q / 2 + ph) % 1, r = 6.5 * (1 - u * .45), X = x(1) + s * 7 * u, Y = end + 4 + 50 * u; if (Y < 226) K.form(curve([[X, Y - r * 1.9, 0], [X + r, Y], [X, Y + r], [X - r, Y]]), C, { w: 3.2 }); } };
  [[108, 40, 128, 17, .1], [82, 22, 112, 20, .45], [54, 14, 92, 20, .8]].forEach(a => [-1, 1].forEach(s => arc(s, a[0], a[1], a[2] + (s > 0 ? 8 : 0), a[3], a[4] + (s > 0 ? .2 : 0))));
  const J = [[-20, 26, -.2], [0, 4, 0], [22, 20, .25]]; J.forEach(([dx, y, q], i) => K.form(curve([[150 + dx * .3 - 11, 110, .3], [150 + dx * .7 - 9, 62], [150 + dx + 3 * wave(t, 3, i * .3), y + 5 * wave(t, 3, i * .4), 0], [150 + dx * .7 + 9, 62], [150 + dx * .3 + 11, 110, .3]]), K.lin(C, 0, 0, 0, 1), { w: 5, inside: () => K.brush([[150 + dx * .4 - 3, 108], [150 + dx * .8 - 2, 60], [150 + dx - 1, y + 14]], 5, hi, { a: .5, b: 0, op: .8 }) }));
  K.form(curve([[135, 176, .2], [130, 120], [126, 92], [150, 86], [174, 92], [170, 120], [165, 176, .2]]), K.lin([[0, C[2]], [.32, C[0]], [.6, C[1]], [1, C[2]]], 0, 0, 1, 0), { w: 5, inside: () => { for (let q = 0; q < 5; q++) { const y = 190 - ((t * 2 + q / 5) % 1) * 130; K.brush([[137 + q * 5, y], [138 + q * 5.4, y - 28]], 5, hi, { a: 0, b: 0, op: .75 }); } } });
  ribbon(K, 'WILD', { y: 226, c: ['#ff8a5a', '#d8342c', '#8c1428'], back: '#4a0618', t, gleam: t * 1.6 - .3 });
};
X.W = art(20, (K, t) => gush(K, t, 0), { win: (K, t) => gush(K, t, 1), fps: 14 });
X.S = art(20, (K, t) => { // the rig with its lights on, drill turning
  K.on('under', () => { K.soft(oval(150, 130, 114), '#3ab8ff', 18, .32); });
  K.form(curve([[34, 246], [80, 226], [150, 222], [220, 226], [268, 246]]), ['#ffd89a', '#d8904a'], { w: 5 });
  [[54, ['#8fc0ff', '#2f6ce0', '#1a3a94']], [246, ['#8ff0c0', '#1fa87a', '#0c5a50']]].forEach(([x, c]) => { K.form(box(x - 21, 186, 42, 50, 7), K.lin([[0, c[2]], [.3, c[0]], [.55, c[1]], [1, c[2]]], 0, 0, 1, 0), { w: 4.5, inside: () => [200, 218].forEach(v => K.fill(box(x - 26, v, 52, 4.5), INK, .4)) }); K.form(oval(x, 189, 20, 6), [c[0], c[1]], { w: 3.6 }); });
  K.fill(box(143, 60, 14, 172), INK); K.fill(box(146, 60, 8, 172), K.lin(STEEL, 0, 0, 1, 0)); for (let i = 0; i < 9; i++) { const y = 62 + ((i + t * 2) % 9) * 19; K.brush([[145, y + 7], [155, y]], 4, '#4a5570', { a: 1, b: 1 }); }
  derrick(K, { top: 62, bot: 236, w0: 17, w1: 70, n: 5 }); K.form(poly([[126, 62], [174, 62], [168, 46], [132, 46]]), K.lin(STEEL), { w: 5 }); K.form(box(120, 58, 60, 11, 3), ['#ffd45e', '#e8901f'], { w: 4.5 }); K.brush([[150, 46], [150, 22]], 7, INK, { a: 1, b: .8 });
  const on = .5 + .5 * wave(t, 1); K.on('over', () => K.soft(oval(150, 20, 17), '#ff5a3a', 5, .3 + .6 * on)); K.form(oval(150, 20, 9), on > .45 ? ['#fff', '#ff6a4a'] : ['#c84a3a', '#7a1a1c'], { w: 4 });
  for (let i = 0; i < 5; i++) { const u = (i + .5) / 5, y = lerp(62, 236, u), w = lerp(17, 70, u); [-1, 1].forEach(s => { const l = .5 + .5 * wave(t, 1, -i * .2 + (s > 0 ? .1 : 0)); K.on('over', () => K.soft(oval(150 + s * w, y, 12), '#fff0a0', 5, .75 * l)); K.fill(oval(150 + s * w, y, 5), INK); K.fill(oval(150 + s * w, y, 3.4), l > .5 ? '#fffbe0' : '#ffb52b'); }); }
  ribbon(K, 'BONUS', { y: 226, c: ['#6fd0ff', '#1f7ae0', '#163a9c'], back: '#0a1c5a', t, gleam: t * 1.6 - .4 });
}, { fps: 14 });

// ---------- the royalty check ----------
X.O = art(20, (K, t) => {
  K.on('under', () => { K.soft(oval(150, 150, 118, 92), '#7dffb0', 16, .36 + .1 * wave(t, 2)); });
  const f = 5 * wave(t), fl = (u, v) => [u, v + f * Math.sin((u - 20) / 260 * Math.PI * 1.6 + t * TAU)], sheet = (x, y, w, h, c) => { const T = [], B = []; for (let i = 0; i <= 8; i++) { const e = i === 0 || i === 8 ? 0 : 1; T.push([...fl(x + w * i / 8, y), e]); B.push([...fl(x + w * i / 8, y + h), e]); } return curve(T.concat(B.reverse())); };
  K.turn(-9, 150, 150, () => K.form(sheet(34, 76, 226, 128).move(8, -10), ['#c8f0d0', '#7ac89a'], { w: 5 }));
  K.turn(-4 + 1.6 * wave(t, 1, .2), 150, 150, () => {
    const S = sheet(24, 84, 250, 140); K.form(S, ['#fbfff4', '#d8f4d8', '#a8dcb4'], { w: 5.5, sh: [0, -7, '#3a8a5a', .4], inside: () => {
      const L = (y, x0, x1, w, c, o) => K.fill(brush(Array.from({ length: 7 }, (_, i) => fl(lerp(x0, x1, i / 6), y)), w, { a: 1, b: 1 }), c, o); K.stroke(curve(Array.from({ length: 9 }, (_, i) => fl(34 + 230 * i / 8, 95)), false), '#2f9a62', 4); K.stroke(curve(Array.from({ length: 9 }, (_, i) => fl(34 + 230 * i / 8, 213)), false), '#2f9a62', 4); for (let i = 0; i < 9; i++) K.stroke(oval(...fl(205, 150), 10 + i * 7), '#5ac08a', 1.8, .4);
      const tx = fit(text('ROYALTY', 'bowlby-one', 60), 82, 105, 106, 21).map(fl); K.fill(tx, '#1c7a4c'); L(142, 44, 150, 4.6, '#1c5a44', .75); L(160, 44, 128, 4.6, '#1c5a44', .5); L(200, 160, 262, 3.4, '#1c5a44', .8);
      const sg = curve([[168, 196], [178, 180], [186, 196], [196, 182], [204, 196], [214, 186], [222, 196], [236, 184], [252, 192]].map(p => fl(...p)), false); K.stroke(sg, '#2a4ac8', 4.4);
      const b = fl(196, 128); K.form(box(b[0] - 6, b[1], 72, 40, 5), ['#ffffff', '#e8fff0'], { w: 3.6, line: '#1c7a4c' }); const ds = fit(text('$$$', 'bowlby-one', 60), b[0], b[1] + 7, 60, 26); K.fill(ds, '#1c8a50');
      const g = (t * 1.5) % 1.5; K.fill(poly([[g * 320 - 60, 60], [g * 320 - 24, 60], [g * 320 - 74, 240], [g * 320 - 110, 240]]), '#fff', .6);
    } });
    // little derrick mark
    K.group('translate(18 62) scale(.27)', () => derrick(K, { top: 160, bot: 262, w0: 12, w1: 60, n: 3, c: ['#3aa86a', '#1c7a4c', '#0f5a38'] }));
    // gold seal
    const c = fl(70, 196); [-1, 1].forEach(s => K.turn(s * 14 + 4 * wave(t, 1, .3 * s), c[0], c[1], () => K.form(poly([[c[0] - 12, c[1] + 10], [c[0] + 12, c[1] + 10], [c[0] + 12, c[1] + 62], [c[0], c[1] + 50], [c[0] - 12, c[1] + 62]]), ['#ff7a6a', '#d8302c', '#8c1228'], { w: 4.5 }))); const T = []; for (let i = 0; i < 32; i++) { const a = i / 32 * TAU + t * TAU / 16, r = i % 2 ? 31 : 37; T.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } K.form(curve(T), GOLD, { w: 5, sh: [-4, -6, '#7a3c08', .5], rim: [4, 4, '#fffbe0', .85] }); K.form(oval(c[0], c[1], 22), ['#ffe08a', '#e8a02a'], { w: 3.6 }); const d = fit(text('$', 'bowlby-one', 60), c[0] - 12, c[1] - 16, 24, 32); K.fill(d.move(1.5, 2), '#8a4508'); K.fill(d, '#fffbe0');
  });
  K.glint(92, 172, 20 * pulse(t, .25, .14)); K.glint(246, 92, 16 * pulse(t, .7, .14));
});
// one oil barrel for the panel
X.br = art(1, K => { const c = ['#ffb06a', '#e8602a', '#8c2a1c']; K.form(box(74, 44, 152, 216, 26), K.lin([[0, c[2]], [.25, c[0]], [.5, c[1]], [1, c[2]]], 0, 0, 1, 0), { w: 6, inside: () => { [108, 182].forEach(v => { K.fill(box(60, v, 180, 13), INK, .4); K.fill(box(60, v - 4, 180, 4), '#fff', .35); }); K.fill(box(96, 40, 14, 230), '#fff', .4); } }); K.form(oval(150, 58, 74, 20), ['#ffd0a0', '#e8602a'], { w: 5 }); K.fill(oval(176, 56, 13, 5), INK); });

// ---------- letters: steel plate with crude running down ----------
['A', 'K', 'Q', 'J', 'T', 'N'].forEach((k, i) => { const F = [['#ff9a7a', '#d83c34', '#7a1428'], ['#8fc8ff', '#2f6ce0', '#162f8c'], ['#9af0a0', '#27a05a', '#0c4f3e'], ['#e0a8ff', '#8a42d0', '#3f127c'], ['#ffe08a', '#f0961a', '#a8480c'], ['#9ff4ee', '#17a4ac', '#0a4a66']][i];
  X[k] = art(1, K => letter(K, { T: '10', N: '9' }[k] || k, { fnt: 'bowlby-one', face: F, rim: STEEL, deep: '#3a4460', rw: 18, gloss: .16, pat: b => {
    [[.12, .9], [.88, .9], [.14, .55], [.86, .55]].forEach(q => { const x = b[0] + b[2] * q[0], y = b[1] + b[3] * q[1]; K.fill(oval(x, y, 5.4), INK, .5); K.fill(oval(x - 1, y - 1.4, 4), '#fff', .55); });
    // crude over the top edge, in drips of different lengths
    const R = rnd(i + 5), p = [[b[0] - 20, b[1] - 30, 0], [b[0] + b[2] + 20, b[1] - 30, 0]], m = 7; for (let j = m; j >= 0; j--) { const x = b[0] - 10 + (b[2] + 20) * j / m, w = (b[2] + 20) / m, y = b[1] + b[3] * (.2 + R() * .32); p.push([x + w * .3, y - 14], [x + w * .08, y + 4], [x - w * .14, y - 14], [x - w * .32, b[1] + b[3] * .13]); }
    const D = curve(p); K.fill(D.move(0, 4), INK, .5); K.form(D, CRUDE, { w: 3.6, rim: [2.5, 3, '#a898e8', .7], inside: () => { for (let j = 0; j < 4; j++) K.fill(brush([[b[0] + b[2] * (.1 + j * .27), b[1] + 9], [b[0] + b[2] * (.2 + j * .27), b[1] + 7]], 6), '#fff', .75); } });
  } })); });
Object.defineProperty(X, 'kit', { value: { dusty, derrick, STEEL, GOLD, INK } }); // shared with props.js
