'use strict';
// Firecracker Festival: lacquer red, gold leaf, peony pink and a lot of sparks
const { TAU, lerp, clamp, wave, ease, pulse, rnd, Shape, curve, poly, oval, box, mir, along, brush, star, text, fit, Sheet, ribbon, embers, eye, tongues, letter, sparkle } = require('./kit');
const GOLD = ['#fff2ae', '#ffcf4d', '#e39a22', '#b4660f'], RED = ['#ff6a4f', '#dd2230', '#96102e'], INK = '#33091c', X = module.exports = {};
const art = (n, draw, o = {}) => { const run = f => t => { const K = new Sheet(); K.line = INK; f(K, t); return K.svg(); }; return { n, fps: 12, draw: run(draw), ...o, win: o.win && run(o.win) }; };

// the scalloped garden window behind the four pictures
function bloom(K, c) {
  const S = (r, k) => { const p = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; p.push([150 + Math.cos(a) * r, 158 + Math.sin(a) * r, 0]); [.18, .5, .82].forEach(u => { const g = a + u * TAU / 8, q = r + k * Math.sin(u * Math.PI); p.push([150 + Math.cos(g) * q, 158 + Math.sin(g) * q]); }); } return curve(p); };
  K.form(S(112, 17), GOLD, { sh: [-5, -8, '#7a3c08', .5], rim: [4, 5, '#fffbe0', .8] }); K.stroke(S(104, 16), '#a85a10', 2.4, .8);
  K.form(S(98, 15), K.rad(c, .5, .3, .85), { w: 4, sh: [0, 9, '#2a0418', .4] });
}

// ---------- firecrackers ----------
const CR = { r: ['#ff8a6a', '#e5232f', '#8c0c2a', '#ffb09a'], g: ['#a4f58a', '#1fae4e', '#0a5a3a', '#d0ffb8'], b: ['#8fd0ff', '#2a68e6', '#142c8c', '#c8e8ff'], y: ['#fff6b8', '#ffc42e', '#c46a0c', '#fffbe0'] };
function crackers(K, t, k) {
  const c = CR[k], gold = k === 'y', bang = 1 + .012 * wave(t, 4), tr = gold ? RED : GOLD;
  K.on('under', () => K.soft(oval(150, 160, 104), gold ? '#ffb52a' : c[1], 18, .28 + .08 * wave(t, 2)));
  K.group('translate(-16 -14) scale(1.1)', () => K.turn(7 + 1.4 * wave(t, 2), 150, 170, () => K.zoom(bang, bang, 150, 170, () => {
    // fuses twist together
    [[106, 88], [150, 78], [194, 88]].forEach((p, i) => { const P = [[p[0], p[1]], [p[0] + (150 - p[0]) * .35, 62], [172, 50], [198, 44 - i]]; K.fill(brush(P, 11, { a: 1, b: .9 }), INK); K.fill(brush(P, 6, { a: 1, b: .9 }), i === 1 ? '#ffe9b8' : '#e8c07a'); });
    const tube = (x, y, h, w) => {
      K.form(box(x - w / 2, y, w, h, 9), K.lin([[0, c[2]], [.18, c[1]], [.42, c[0]], [.62, c[1]], [1, c[2]]], 0, 0, 1, 0), { w: 5, inside: () => { K.fill(box(x - w * .3, y, w * .16, h), c[3], .75); for (let i = 0; i < 9; i++) K.fill(poly([[x - w / 2, y + 26 + i * 16], [x + w / 2, y + 16 + i * 16], [x + w / 2, y + 19 + i * 16], [x - w / 2, y + 29 + i * 16]]), c[2], .22); } });
      [[y - 3, 17], [y + h - 15, 17]].forEach(b => K.form(box(x - w / 2 - 2, b[0], w + 4, b[1], 6), K.lin([[0, tr[2]], [.35, tr[0]], [.6, tr[1]], [1, tr[2]]], 0, 0, 1, 0), { w: 4 }));
      K.form(oval(x, y - 1, w / 2 - 2, 7), tr[2], { w: 3.4 }); K.fill(oval(x, y, w / 2 - 8, 4), '#3a0a14');
    };
    tube(104, 92, 146, 50); tube(196, 92, 146, 50); tube(150, 82, 170, 56);
    // the gold paper band the prize is written on
    const B = curve([[70, 142, .2], [110, 148], [150, 150], [190, 148], [230, 142, .2], [231, 190, .2], [190, 197], [150, 199], [110, 197], [69, 190, .2]]);
    K.form(B, gold ? ['#ff8a5a', '#d81f33', '#8c0c2a'] : ['#fff0a8', '#ffc63e', '#d98a1c'], { w: 5, sh: [0, -8, gold ? '#5a0820' : '#8a4508', .5], rim: [0, 5, '#fff', .55], inside: () => { [6, -7].forEach((d, i) => K.stroke(curve(i ? [[60, 190 + d], [110, 197 + d], [150, 199 + d], [190, 197 + d], [240, 190 + d]] : [[60, 142 + d], [110, 148 + d], [150, 150 + d], [190, 148 + d], [240, 142 + d]], false), gold ? '#ffd45e' : '#a01428', 3)); } });
  })));
  sparkle(K, 216, 36, 28, t);
  if (gold) { K.glint(92, 118, 17 * pulse(t, .2, .16)); K.glint(206, 210, 15 * pulse(t, .7, .16)); }
}
for (const k of 'rgby') X['O' + k] = art(16, (K, t) => crackers(K, t, k), { fps: 14 });

// ---------- the dancing lion ----------
function lion(K, t, { open = .2, lid = 0, ear = 0, yaw = 0 } = {}) {
  const P = (x, y, d = 0) => [150 + x + yaw * d, y], A = (L, d) => L.map(p => [...P(p[0], p[1], d), ...p.slice(2)]), M = (L, d) => A(mir(L, 0), d), S = (L, s) => L.map(p => [p[0] * s, ...p.slice(1)]), J = open * 26, FUR = ['#ffffff', '#f3e4ee'], SH = '#c9a8c4';
  // ears
  [-1, 1].forEach(s => K.turn(s * ear, ...P(s * 80, 92), () => { K.form(curve(A(S([[72, 98], [84, 62], [112, 40], [134, 38, 0], [128, 72], [104, 104]], s), -.3)), ['#ffe48a', '#ffb52b', '#d9741a'], { sh: [-4 * s, -5, '#8a3a08', .45] }); K.form(curve(A(S([[84, 92], [94, 68], [110, 54], [122, 50, 0], [116, 74], [102, 92]], s), -.3)), ['#ff9ab0', '#e23a5a'], { w: 3 }); K.puffs([[...P(s * 132, 38, -.3), 9]], FUR, { sh: SH }); }));
  // jaw with its beard, behind the face
  K.form(curve(M([[0, 176], [70, 176], [80, 190 + J * .5], [66, 208 + J], [0, 222 + J]], .4)), ['#6d0a20', '#33040f'], { w: 4 });
  K.form(curve(M([[0, 188 + J], [30, 184 + J], [38, 194 + J], [24, 206 + J], [0, 210 + J]], .8)), ['#ff9aa8', '#e2486a'], { w: 3.5, sh: [0, -4, '#8c1030', .5] });
  K.form(curve(M([[0, 206 + J], [40, 202 + J], [66, 186 + J, .4], [82, 190 + J], [70, 214 + J], [40, 226 + J], [0, 230 + J]], .5)), RED, { sh: [0, -6, '#5a0820', .5] });
  K.puffs([-64, -44, -23, 0, 23, 44, 64].map((x, i) => [...P(x, 228 + J - Math.abs(x) * .22 + 2 * wave(t, 2, i * .15), .5), 14 - Math.abs(i - 3) * .8]), FUR, { sh: SH });
  // head
  K.form(curve(M([[0, 44], [46, 48], [84, 74], [100, 112], [102, 150], [92, 180], [60, 192], [0, 194]], 0)), RED, { sh: [[0, -10, '#5a0820', .5], [-7, -4, '#5a0820', .3]], rim: [5, 6, '#ffb09a', .7], inside: () => {
    [-1, 1].forEach(s => { K.stroke(curve(A(S([[80, 90], [94, 116], [84, 142], [68, 132], [76, 118]], s), .2), false), '#ffd052', 5.5); K.stroke(curve(A(S([[24, 58], [44, 56], [56, 70], [44, 80], [36, 70]], s), .4), false), '#ffd052', 5); K.fill(curve(A(S([[56, 160], [80, 146], [104, 156], [96, 190], [60, 190]], s), .3)), '#ffb52b', .9); });
  } });
  // side pom-poms
  [-1, 1].forEach(s => K.puffs([[96, 134, 10], [104, 152, 12], [98, 172, 11], [84, 186, 11]].map((p, i) => [...P(s * p[0], p[1] + 1.5 * wave(t, 2, i * .2), .1), p[2]]), FUR, { sh: SH }));
  // horn and mirror
  K.form(curve(M([[0, 10], [11, 22], [15, 46], [19, 66], [0, 70]], .7)), ['#fff0a0', '#ffc02f', '#e0801a'], { sh: [-4, 0, '#8a3a08', .5], inside: () => [28, 40, 52].forEach(y => K.brush(A([[-20, y + 5], [0, y], [20, y + 5]], .7), 4, '#c05a12', { a: .6, b: .6 })) });
  K.puffs([[...P(3 * wave(t, 2), 14, .9), 12]], ['#ff9ac0', '#f0457a'], { sh: '#96124a' });
  K.form(oval(...P(0, 82, .7), 18), GOLD, { sh: [-3, -4, '#7a3c08', .5] }); K.form(oval(...P(0, 82, .7), 11), K.rad(['#fff', '#9fe4ff', '#2f86d8'], .35, .3, .8), { w: 3 }); K.fill(brush([P(-6, 80, .7), P(-2, 75, .7), P(4, 74, .7)], 4), '#fff');
  // eyes: big balls with moving lids
  [-1, 1].forEach(s => { const [x, y] = P(s * 46, 122, .8), E = oval(x, y, 27, 28); K.form(E, ['#fff', '#e8f0ff'], { w: 5, inside: () => { const ix = x + yaw * .4, iy = y + 3; K.fill(oval(ix, iy, 18), K.rad(['#ffe27a', '#f59a1e', '#b8460c'], .5, .7, .7)); K.stroke(oval(ix, iy, 18), INK, 3); K.fill(oval(ix, iy, 11), INK); K.fill(oval(ix - 6, iy - 7, 6), '#fff'); K.fill(oval(ix + 6, iy + 6, 2.8), '#fff'); const l = -30 + 62 * (.07 + .93 * lid); K.fill(curve([[x - 40, y - 44, 0], [x + 40, y - 44, 0], [x + 40, y + l - 2 * s * 0, 0], [x, y + l + 5], [x - 40, y + l, 0]]), '#ffb52b'); K.stroke(curve([[x - 40, y + l], [x, y + l + 5], [x + 40, y + l]], false), INK, 5); } }); });
  [-1, 1].forEach(s => K.puffs([[18, 96, 9], [31, 87, 11], [48, 84, 12], [65, 89, 11], [78, 99, 9]].map((p, i) => [...P(s * p[0], p[1] - 5 + lid * 3 + 1.4 * wave(t, 2, i * .2), .8), p[2]]), FUR, { sh: SH }));
  // upper lip and nose
  K.puffs([-74, -56, -38, 38, 56, 74, -19, 19, 0].map((x, i) => [...P(x, 184 - Math.abs(x) * .08 - open * 3, .7), 12.5]), FUR, { sh: SH });
  [-1, 1].forEach(s => K.form(poly(A(S([[24, 192], [38, 192], [31, 208]], s), .9)), '#fffbe6', { w: 3 }));
  K.form(curve(M([[0, 134], [18, 137], [34, 150], [36, 166], [18, 174], [0, 172]], 1.3)), ['#8ff0a0', '#1fae6a', '#0a6a4c'], { sh: [0, -6, '#044030', .5], rim: [0, 5, '#eafff0', .8] }); [-1, 1].forEach(s => K.brush(A(S([[12, 164], [20, 158], [27, 163]], s), 1.3), 7, INK, { a: .5, b: .3 })); K.fill(oval(...P(-9, 145, 1.3), 7, 4), '#fff', .85);
}
const wildLion = (K, t, win) => {
  const f = win ? 1 : 0, clack = win ? .55 + .45 * wave(t, 3) : .14 + .5 * Math.max(pulse(t, .32, .09), pulse(t, .5, .09)), lid = win ? .25 * (1 + wave(t, 3, .5)) * .5 : Math.max(pulse(t, .1, .05), pulse(t, .78, .06));
  K.on('under', () => K.soft(oval(150, 130, 112, 104), '#ff5a2a', 20, .3 + .2 * f));
  K.group(`translate(12 ${(21 - (win ? 7 * Math.abs(wave(t, 1.5)) : 2 * wave(t))).toFixed(2)}) scale(.92)`, () => K.turn((win ? 7 : 2.4) * wave(t, win ? 2 : 1, .2), 150, 210, () => lion(K, t, { open: clack, lid, ear: 8 * wave(t, win ? 4 : 2), yaw: (win ? 9 : 6) * wave(t, win ? 2 : 1) })));
  if (win) { const R = rnd(8); K.on('over', () => { for (let i = 0; i < 22; i++) { const x = R() * 300, p = R(), u = (t + p) % 1, c = ['#ffd23f', '#ff5a4a', '#5ee88a', '#5ab8ff', '#ff9ac0'][i % 5]; K.turn(u * 720 + i * 40, x + 14 * wave(u, 2), u * 230, () => K.fill(box(x + 14 * wave(u, 2) - 4, u * 230 - 3, 8, 6, 1), c, Math.min(1, 4 * (1 - u)))); } }); }
  ribbon(K, 'WILD', { y: 226, c: ['#5a3a66', '#33163f', '#1c0a28'], back: '#0c0414', t, gleam: t * 1.6 - .3 });
};
X.W = art(24, (K, t) => wildLion(K, t, 0), { win: (K, t) => wildLion(K, t, 1) });

// ---------- the drum ----------
X.S = art(16, (K, t) => {
  const h1 = pulse(t, .1, .13), h2 = pulse(t, .6, .13), hit = Math.max(pulse(t, .13, .1), pulse(t, .63, .1)), cx = 150, cy = 132;
  [-1, 1].forEach(s => K.form(curve([[cx + s * 58, 190, .3], [cx + s * 84, 196, .3], [cx + s * 104, 244, .3], [cx + s * 78, 246, .3]]), GOLD, { sh: [0, -8, '#7a3c08', .5] }));
  K.zoom(1 + .03 * hit, 1 - .035 * hit, cx, 226, () => {
    K.form(oval(cx, cy + 5, 102, 98), RED, { sh: [-6, -12, '#5a0820', .55], rim: [5, 6, '#ffb09a', .7] });
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; K.form(oval(cx + Math.cos(a) * 91, cy + 3 + Math.sin(a) * 87, 5.4), K.rad(['#fffbe0', '#ffc93e', '#b8700f']), { w: 2.6 }); }
    K.form(oval(cx, cy, 78, 75), K.rad(['#fffdf2', '#fdeccb', '#e6bd86'], .4, .32, .75), { w: 5, sh: [0, 7, '#a8683a', .35], inside: () => {
      K.stroke(oval(cx, cy, 66, 63), '#c9343c', 3.5); for (let k = 0; k < 5; k++) K.turn(k * 72, cx, cy, () => { K.fill(curve([[cx, cy - 8, 0], [cx - 20, cy - 26], [cx - 15, cy - 48], [cx, cy - 43, 0], [cx + 15, cy - 48], [cx + 20, cy - 26]]), '#d8303c'); K.brush([[cx, cy - 14], [cx, cy - 34]], 4, '#fdeccb', { a: .8, b: 0 }); }); K.form(oval(cx, cy, 11), GOLD, { w: 3.5 }); if (hit > .05) K.stroke(oval(cx, cy, 22 + 46 * (1 - hit)), '#ffb52b', 6 * hit, hit);
    } });
  });
  const stick = (s, h) => K.turn(s * lerp(-34, 2, h), 150 + s * 150, 60, () => { const a = [150 + s * 142, 26], b = [150 + s * 40, 104]; K.brush([a, b], 13, INK, { a: 1, b: 1 }); K.brush([a, b], 8, '#e8a45a', { a: 1, b: 1 }); K.form(oval(b[0], b[1], 13), RED, { w: 4, sh: [-3, -4, '#5a0820', .5] }); K.fill(oval(b[0] - 4, b[1] - 4, 3.6), '#fff', .85); const c = [lerp(a[0], b[0], .12), lerp(a[1], b[1], .12)]; K.form(curve([[c[0] - 5, c[1]], [c[0] + 5, c[1]], [c[0] + 9, c[1] + 30, 0], [c[0], c[1] + 26], [c[0] - 9, c[1] + 30, 0]]), ['#ffd45e', '#e8901f'], { w: 3.4 }); });
  stick(-1, h1); stick(1, h2);
  [[h1, 112], [h2, 188]].forEach(([h, x]) => { if (h > .5) K.on('over', () => { for (let i = 0; i < 6; i++) { const a = -Math.PI * (.12 + i * .15); K.brush([[x + Math.cos(a) * 22, 116 + Math.sin(a) * 22], [x + Math.cos(a) * (22 + 26 * h), 116 + Math.sin(a) * (22 + 26 * h)]], 7, '#ffe27a', { a: 0, b: .2 }); } }); });
  ribbon(K, 'BONUS', { y: 226, c: ['#6fb0ff', '#2a5fe0', '#152f94'], back: '#0b1a5a', t, gleam: t * 1.6 - .4 });
}, { fps: 13 });

// ---------- lotus ----------
X.P1 = art(24, (K, t) => {
  bloom(K, ['#8fe0c8', '#1c8f80', '#0a4452']); const o = .5 + .5 * wave(t), PK = ['#ffffff', '#ffd3e4', '#ff7fae', '#e03a7c'];
  [[-60, 246, 70], [60, 248, 72], [0, 256, 84]].forEach(([x, y, w]) => K.form(oval(150 + x, y, w, 19), ['#7fe08a', '#1f9a5a', '#0c5a44'], { sh: [0, -5, '#063a30', .5], inside: () => [-1, 0, 1].forEach(k => K.brush([[150 + x, y - 4], [150 + x + k * w * .7, y + 12]], 3, '#0a5a40', { a: .7, b: 0 })) }));
  const petal = (a, l, w, c, sh = '#a8205a') => K.turn(a, 150, 226, () => { const P = curve([[150, 232, 0], [150 - w * .62, 204], [150 - w, 226 - l * .5], [150 - w * .55, 226 - l * .86], [150, 226 - l, 0], [150 + w * .55, 226 - l * .86], [150 + w, 226 - l * .5], [150 + w * .62, 204]]); K.form(P, K.lin(c, 0, 1, 0, 0), { w: 4.2, sh: [-w * .28, 0, sh, .28], rim: [w * .16, 3, '#fff', .75], inside: () => [-.4, 0, .4].forEach(k => K.brush([[150, 226], [150 + k * w, 226 - l * .5], [150 + k * w * .5, 226 - l * .85]], 2.6, '#e0508a', { a: .7, b: 0, op: .55 })) }); });
  const back = ['#ff9ac0', '#ff6fa4', '#e0407f'].reverse(), mid = ['#e8508c', '#ff9dc2', '#ffe3ee'], fr = ['#f26a9f', '#ffc4da', '#ffffff'];
  [-1, 1].forEach(s => { petal(s * (74 + 5 * o), 106, 26, back); petal(s * (52 + 4 * o), 132, 30, back); petal(s * (27 + 3 * o), 156, 32, back); }); petal(0, 168, 33, back);
  K.soft(oval(150, 118, 54), '#fff0a0', 13, .35 + .35 * o);
  [-1, 1].forEach(s => { petal(s * (64 + 6 * o), 92, 27, mid); petal(s * (38 + 5 * o), 116, 31, mid); });
  // the golden heart
  K.form(oval(150, 146 - 3 * o, 25), K.rad(['#fffde0', '#ffd84e', '#f09a1c'], .4, .32, .8), { sh: [-4, -5, '#b8600c', .5], rim: [4, 4, '#fff', .8] }); K.fill(oval(141, 136 - 3 * o, 6, 4.4), '#fff');
  petal(-15 - 5 * o, 100, 31, mid); petal(15 + 5 * o, 100, 31, mid); [-1, 1].forEach(s => petal(s * (52 + 6 * o), 64, 25, fr)); [-1, 1].forEach(s => petal(s * (26 + 5 * o), 74, 28, fr)); petal(0, 72, 30, fr);
  embers(K, t, 9, { x: 150, y: 130, w: 90, up: 110, c: ['#fffbe0', '#ffe27a', '#ffb0d0'], r: 4, seed: 6 }); K.glint(198, 92, 15 * pulse(t, .5, .14));
});

// ---------- fan ----------
X.P2 = art(24, (K, t) => {
  bloom(K, ['#ffd98a', '#e88a2a', '#8a3410']); const cx = 150, cy = 226, sp = 70 + 5 * wave(t), n = 12, r1 = 46, r2 = 152, pt = (a, r) => { const g = (a - 90) * Math.PI / 180; return [cx + Math.cos(g) * r, cy + Math.sin(g) * r]; }, ang = i => -sp + 2 * sp * i / n;
  K.turn(4 * wave(t, 1, .15), cx, cy, () => {
    for (let i = 0; i <= n; i++) { K.fill(brush([[cx, cy + 6], pt(ang(i), r1 + 26)], 11, { a: .6, b: .9 }), INK); K.fill(brush([[cx, cy + 6], pt(ang(i), r1 + 26)], 6, { a: .6, b: .9 }), i % 2 ? '#d99a55' : '#f2c07a'); }
    const L = []; for (let i = 0; i <= n; i++) { L.push([...pt(ang(i), r2 + (i % 2 ? 3 : -3)), 0]); } for (let i = n; i >= 0; i--) L.push([...pt(ang(i), r1), 0]); const F = poly(L);
    K.form(F, RED, { w: 5.5, inside: () => {
      for (let i = 0; i < n; i++) K.fill(poly([pt(ang(i), 0), pt(ang(i), 220), pt(ang(i + 1), 220)]), i % 2 ? '#5a0820' : '#ffb09a', i % 2 ? .3 : .14);
      [r2 - 9, r1 + 10].forEach((r, k) => K.stroke(poly(Array.from({ length: n + 1 }, (_, i) => pt(ang(i), r + (i % 2 ? 3 : -3))), false), '#ffd052', k ? 5 : 8));
      // painted peonies and leaves
      const peony = (a, r, s) => { const [x, y] = pt(a * sp / 74, r); [[-22, 6], [20, 12], [2, -24]].forEach(q => K.fill(curve([[x + q[0] * s * 1.9, y + q[1] * s * 1.9, 0], [x + q[0] * s + q[1] * s * .5, y + q[1] * s - q[0] * s * .5], [x, y, 0], [x + q[0] * s - q[1] * s * .5, y + q[1] * s + q[0] * s * .5]]), '#1f9a6a')); for (let i = 0; i < 6; i++) { const g = i * TAU / 6; K.form(oval(x + Math.cos(g) * 13 * s, y + Math.sin(g) * 13 * s, 12 * s), ['#fff', '#ffb6cf'], { w: 2.4, line: '#a82050' }); } for (let i = 0; i < 4; i++) { const g = i * TAU / 4 + .4; K.form(oval(x + Math.cos(g) * 6 * s, y + Math.sin(g) * 6 * s, 8 * s), ['#ffe3ee', '#ff7fae'], { w: 2, line: '#a82050' }); } K.form(oval(x, y, 5 * s), '#ffd84e', { w: 2, line: '#a82050' }); };
      peony(-36, 104, .95); peony(24, 118, 1.05); peony(-6, 78, .68); peony(56, 86, .68); peony(-64, 80, .62);
      K.fill(poly([pt(-sp, 0), pt(-sp, 230), pt(-sp + 30 + 120 * ((t * 1.4) % 1.4), 230)]), '#fff', 0);
    } });
    [0, n].forEach(i => { const P = [[cx, cy + 6], pt(ang(i), r2 + 2)]; K.fill(brush(P, 19, { a: .7, b: 1, p: .3 }), INK); K.fill(brush(P, 12, { a: .7, b: 1, p: .3 }), K.lin(GOLD, 0, 60, 0, 240, true)); });
    K.form(oval(cx, cy, 12), GOLD, { w: 4, sh: [-2, -3, '#7a3c08', .5] }); K.fill(oval(cx - 3, cy - 3, 3), '#fff');
    K.turn(-10 * wave(t, 1, .3), cx, cy + 8, () => { K.brush([[cx, cy + 10], [cx, cy + 24]], 5, '#d8303c', { a: 1, b: 1 }); K.form(curve([[cx - 7, cy + 22, 0], [cx + 7, cy + 22, 0], [cx + 11, cy + 50, 0], [cx, cy + 47], [cx - 11, cy + 50, 0]]), ['#ff6a4f', '#b81030'], { w: 3.6 }); });
  });
  K.glint(206, 92, 15 * pulse(t, .35, .13)); K.glint(84, 132, 12 * pulse(t, .8, .13));
});

// ---------- lucky coins ----------
X.P3 = art(24, (K, t) => {
  bloom(K, ['#ff9a8a', '#c81f3a', '#4e0a26']); const a = 4 * wave(t);
  const coin = (x, y, r, sq = 1, gl = 0) => { K.zoom(sq, 1, x, y, () => { K.form(oval(x + 5, y + 3, r), '#8a4a0c', { w: 5 }); const C = oval(x, y, r); K.form(C, K.rad(['#fff6bc', '#ffd04a', '#eaa024', '#b8690f'], .36, .28, .85), { w: 4.5, rim: [4, 5, '#fffbe0', .85], inside: () => { K.stroke(oval(x, y, r * .86), '#a85a10', 3); K.stroke(oval(x + .8, y + 1.4, r * .86), '#fff3b8', 1.6, .8);
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(q => { const X0 = x + q[0] * r * .59, Y0 = y + q[1] * r * .59, k = r * .13; K.stroke(poly([[X0 - k, Y0 - k], [X0 + k, Y0 - k]], false), '#94500c', 4.4); K.stroke(poly([[X0, Y0 - k * 1.3], [X0, Y0 + k * 1.3]], false), '#94500c', 4.4); K.stroke(poly([[X0 - k, Y0 + k], [X0 + k, Y0 + k]], false), '#94500c', 4.4); K.stroke(poly([[X0 - k * .8, Y0], [X0 + k * .8, Y0]], false), '#94500c', 3.6); });
      if (gl > 0 && gl < 1) K.fill(poly([[x - r * 2 + gl * r * 4, y - r], [x - r * 1.5 + gl * r * 4, y - r], [x - r * 2.1 + gl * r * 4, y + r], [x - r * 2.6 + gl * r * 4, y + r]]), '#fff', .6); } });
    const q = r * .27; K.form(box(x - q, y - q, q * 2, q * 2, 3), '#5a0a1e', { w: 4.5, line: '#7a3c08' }); }); };
  K.turn(a, 150, 20, () => {
    K.brush([[150, 6], [150, 40]], 7, '#ff5a4a', { a: 1, b: 1 });
    // an endless knot
    const Kn = curve([[150, 34], [176, 50], [198, 40], [204, 60], [182, 74], [150, 96], [118, 74], [96, 60], [102, 40], [124, 50]]); K.stroke(Kn, INK, 17); K.stroke(Kn, '#e8303c', 10); K.stroke(Kn.move(-1, -1.6), '#ff9a8a', 3); const D = poly([[150, 44], [172, 64], [150, 86], [128, 64]]); K.form(D, RED, { w: 4.5, sh: [0, -5, '#5a0820', .5] }); K.stroke(poly([[150, 53], [162, 64], [150, 76], [138, 64]]), '#ffd052', 3.4);
    coin(98, 186, 50, 1, t * 2 - .9); coin(204, 184, 50, 1, t * 2 - 1.1); coin(150, 160, 62, 1, t * 2 - .3);
    [[128, 236], [172, 236]].forEach((p, i) => K.turn(-a * 1.8 - 3 * wave(t, 2, i * .3), p[0], 216, () => { K.brush([[p[0], 214], [p[0], p[1]]], 5, '#ff5a4a', { a: 1, b: 1 }); K.form(oval(p[0], p[1] - 4, 7), ['#8ff0c0', '#139a70'], { w: 3.4 }); K.form(curve([[p[0] - 7, p[1] + 2, 0], [p[0] + 7, p[1] + 2, 0], [p[0] + 11, p[1] + 38, 0], [p[0], p[1] + 34], [p[0] - 11, p[1] + 38, 0]]), ['#ff6a4f', '#b81030'], { w: 3.8, inside: () => [-3, 3].forEach(k => K.brush([[p[0] + k, p[1] + 6], [p[0] + k * 2, p[1] + 36]], 2.4, '#7a0a24', { a: .6 })) }); }));
  });
  K.glint(122, 124, 19 * pulse(t, .28, .12)); K.glint(236, 160, 13 * pulse(t, .62, .1));
});

// ---------- palace lantern: it turns, one panel at a time ----------
X.P4 = art(24, (K, t) => {
  bloom(K, ['#a89aff', '#5a3cc8', '#241052']); const a = 3.2 * wave(t), fl = .5 + .3 * wave(t, 3) + .2 * wave(t, 5, .3);
  K.turn(a, 150, 6, () => {
    K.brush([[150, 4], [150, 34]], 6, '#ffb52b', { a: 1, b: 1 }); K.soft(oval(150, 146, 84, 74), '#ffb648', 14, .3 + .25 * fl);
    [96, 204].forEach((x, i) => K.turn(-a * 2 - 4 * wave(t, 1, .2 + i * .1), i ? 238 : 62, 92, () => { const X0 = i ? 238 : 62; K.brush([[X0, 90], [X0, 128]], 4.5, '#ff5a4a', { a: 1, b: 1 }); K.form(oval(X0, 130, 6.5), GOLD, { w: 3.2 }); K.form(curve([[X0 - 6, 136, 0], [X0 + 6, 136, 0], [X0 + 9, 170, 0], [X0, 166], [X0 - 9, 170, 0]]), ['#ff6a4f', '#b81030'], { w: 3.4 }); }));
    // panels
    const R = 76, seg = 6, vis = []; for (let i = 0; i < seg; i++) { const g0 = (i + t) / seg * TAU, g1 = (i + 1 + t) / seg * TAU, x0 = Math.sin(g0) * R, x1 = Math.sin(g1) * R, z = Math.cos((g0 + g1) / 2); if (z > .02 && x1 > x0) vis.push([x0, x1, z, i]); }
    vis.sort((p, q) => p[2] - q[2]); vis.forEach(([x0, x1, z, i]) => { const l = 150 + x0, w = x1 - x0; if (w < 2) return; K.form(box(l, 88, w, 112), K.lin(['#fff3b0', '#ffd05e', '#ffa034']), { w: 4.5, inside: () => { K.fill(box(l, 88, w, 112), '#c83a1a', (1 - z) * .55); const q = w / R, mx = l + w / 2; K.zoom(q, 1, mx, 144, () => { if (i % 2) { K.brush([[mx - 26, 186], [mx - 6, 154], [mx + 14, 118]], 6, '#7a2a14', { a: .9, b: 0 }); [[-6, 150], [8, 132], [16, 116], [-16, 168], [18, 146], [-22, 150]].forEach((p, k) => { for (let j = 0; j < 5; j++) K.fill(oval(mx + p[0] + Math.cos(j * TAU / 5) * 5.4, p[1] + Math.sin(j * TAU / 5) * 5.4, 4.6), '#e8304a'); K.fill(oval(mx + p[0], p[1], 2.8), '#fff3b0'); }); } else { K.stroke(oval(mx, 144, 27), '#c8202e', 5); const g = c => curve(c.map(p => [mx + p[0], 144 + p[1], p[2]])); K.fill(g([[-15, 12], [-19, -3], [-8, -15], [8, -14], [17, -2], [12, 11], [0, 9], [2, 0], [9, -2], [5, -8], [-6, -6], [-9, 3], [-6, 13]]), '#c8202e'); } }); } }); [x0, x1].forEach(q => { K.fill(box(150 + q - 5.5, 84, 11, 120, 3), INK); K.fill(box(150 + q - 3, 84, 6, 120, 2), '#e8303c'); }); });
    K.form(box(70, 194, 160, 17, 6), GOLD, { sh: [0, -5, '#7a3c08', .5], rim: [0, 3, '#fffbe0', .9] }); K.form(curve([[86, 212, 0], [214, 212, 0], [196, 228], [150, 232], [104, 228]]), RED, { sh: [0, -5, '#5a0820', .5] });
    K.form(curve(mir([[150, 38, .4], [178, 50], [206, 74], [250, 78, 0], [240, 92], [222, 100, .4], [150, 104]])), RED, { sh: [0, -8, '#5a0820', .55], rim: [3, 6, '#ffb09a', .8], inside: () => [-3, -2, -1, 0, 1, 2, 3].forEach(i => K.brush([[150 + i * 7, 40], [150 + i * 18, 74], [150 + i * 27, 104]], 3.4, '#6d0a22', { a: .8, b: .8 })) });
    K.stroke(curve([[56, 88], [80, 97], [150, 101], [220, 97], [244, 88]], false), INK, 9); K.stroke(curve([[56, 88], [80, 97], [150, 101], [220, 97], [244, 88]], false), '#ffd052', 5); K.form(oval(150, 36, 11), K.rad(['#fffbe0', '#ffc93e', '#b8700f']), { w: 4 });
    K.turn(-a * 2, 150, 232, () => { K.form(oval(150, 240, 8), ['#8ff0c0', '#139a70'], { w: 3.4 }); K.form(curve([[142, 247, 0], [158, 247, 0], [164, 288, 0], [150, 284], [136, 288, 0]]), ['#ffd45e', '#e8901f'], { w: 3.8, inside: () => [-3, 4].forEach(k => K.brush([[150 + k, 250], [150 + k * 2, 286]], 2.4, '#a8560c', { a: .6 })) }); });
  });
});

// ---------- letters: lacquer with gold waves ----------
['A', 'K', 'Q', 'J', 'T', 'N'].forEach((k, i) => { const F = [['#ff7a5e', '#e0212f', '#8c0c2a'], ['#6fb8ff', '#2a5fe0', '#152a86'], ['#9af08a', '#1fa850', '#0a5a3e'], ['#e49aff', '#a03cd8', '#551288'], ['#ffd978', '#f08a1e', '#a83e0c'], ['#8ff0ea', '#14a2ac', '#0a4f6c']][i];
  X[k] = art(1, K => letter(K, { T: '10', N: '9' }[k] || k, { fnt: 'paytone-one', face: F, rw: 18, gloss: .22, pat: b => { for (let y = b[1] + b[3] * .5, r = 0; y < b[1] + b[3] + 24; y += 14, r++) for (let x = b[0] - 14 + (r % 2) * 14; x < b[0] + b[2] + 28; x += 28) { K.stroke(oval(x, y + 14, 13), '#ffd978', 2.6, .5); K.stroke(oval(x, y + 14, 7), '#ffd978', 2.2, .4); } } })); });
Object.defineProperty(X, 'kit', { value: { lion, GOLD, RED, CR, INK } }); // shared with props.js
