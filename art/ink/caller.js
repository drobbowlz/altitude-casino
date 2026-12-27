'use strict';
// Barnaby Horne, the caller at Summit Bingo (Dec 27): an old alpine ibex in a waistcoat, our own character. He is a paper puppet: every part
// is a picture of its own on the same 600 × 740 sheet and src/caller.js in the game moves them (python3 art/ink/caller.py draws and saves).
// JOINT holds the points the parts turn round; art/ink/caller.py writes them to src/caller.json together with each part's place.
const { TAU, lerp, curve, poly, oval, box, mir, along, brush, star, Sheet, rnd } = require('./kit');
const INK = '#2b1410', FUR = ['#e6b884', '#c48a55', '#96603a'], FURD = '#6d4028', CREAM = ['#fffaf0', '#f3dfbf', '#d9b88c'], HORN = ['#a08a72', '#6f5a49', '#43332b'], GOLD = ['#fff0b0', '#f3bf48', '#b06f14'], WHITE = ['#ffffff', '#eef1f8', '#c3cce0'], VEST = ['#b8313f', '#8c1a2e', '#5a0d20'];
const W = 600, H = 740, C = 300;
const sheet = () => { const K = new Sheet(); K.line = INK; K.edge = 4.2; K.shadow = 0; return K; };
const P = {};

// ---------- body ----------
P.body = K => {
  const sh = curve(mir([[300, 408], [352, 418], [404, 434], [438, 464], [440, 500], [424, 540], [420, 600], [424, 760, 0]], C));
  K.form(sh, WHITE, { w: 6, sh: [0, -14, '#8794b8', .5] });
  const vest = curve(mir([[300, 540, 0], [338, 466, .3], [352, 430, 0], [392, 440, .2], [410, 500], [414, 580], [418, 760, 0]], C)); // two fronts that meet in the middle
  K.form(vest, K.lin(VEST), { w: 6, sh: [[-14, 0, '#3c0716', .5]], rim: [5, 5, '#ff9d9a', .5], inside: () => { const R = rnd(4); for (let y = 440; y < 760; y += 26) for (let x = 170; x < 440; x += 26) { const ox = (Math.round((y - 440) / 26) % 2) * 13; K.fill(star(x + ox, y, 5.4, .42), '#ffb36a', .38); } } });
  // lapels
  [1, -1].forEach(s => { const L = curve([[338, 466, .2], [352, 430, 0], [392, 440, .1], [388, 492, .1], [364, 500, 0], [366, 516, 0], [306, 556, 0]].map(p => [C + (p[0] - C) * s, p[1], p[2]])); K.form(L, ['#d9505a', '#9c2036'], { w: 5, sh: [0, -8, '#4a0a1c', .5], rim: [0, 4, '#ffb9ae', .7] }); });
  K.brush([[300, 552], [300, 760]], 5, INK, { a: 1, b: 1 }); [582, 626, 670, 714].forEach(y => { K.form(oval(300, y, 8.5), GOLD, { w: 4 }); K.fill(oval(297, y - 3, 2.6), '#fff', .9); });
  // watch chain and pocket
  K.form(curve([[338, 590, .1], [394, 584, .1], [394, 596, .1], [338, 602, .1]]), ['#d9505a', '#8c1a2e'], { w: 4 }); const ch = along([[304, 596], [326, 624], [352, 620], [368, 596]], 11); ch.forEach((p, i) => { K.fill(oval(p[0], p[1], 5.2), INK); K.fill(oval(p[0], p[1], 3.3), i % 2 ? '#ffe28a' : '#f3bf48'); });
  // a mountain pin
  K.form(poly([[214, 520], [232, 490], [240, 502], [247, 494], [262, 520]]), GOLD, { w: 4 }); K.fill(poly([[232, 490], [226, 501], [231, 505], [236, 500], [239, 504]]), '#fff');
  // neck fur and collar
  K.form(curve([[236, 400], [300, 384], [364, 400], [368, 440, .2], [340, 452, 0], [326, 476, 0], [300, 458, 0], [274, 476, 0], [260, 452, 0], [232, 440, .2]]), FUR, { w: 5, sh: [0, 10, FURD, .55] });
  [1, -1].forEach(s => K.form(poly([[C + s * 74, 416], [C + s * 78, 440], [C + s * 52, 482], [C + s * 8, 454], [C + s * 30, 440]]), WHITE, { w: 5, sh: [0, -7, '#8794b8', .5] }));
};
P.tie = K => { [1, -1].forEach(s => K.form(curve([[C + s * 6, 456], [C + s * 34, 436], [C + s * 66, 432, .2], [C + s * 72, 460], [C + s * 64, 488, .2], [C + s * 34, 478]]), ['#5fc48a', '#1f7a4c', '#0d4a30'], { w: 5.5, sh: [0, -8, '#06301f', .55], rim: [0, 5, '#c8ffd8', .7], inside: () => { [[28, 446], [48, 462], [30, 470], [58, 444], [60, 480]].forEach(p => K.fill(oval(C + s * p[0], p[1], 3.4), '#fff6c8', .9)); } })); K.form(box(C - 14, 442, 28, 30, 9), ['#6fd49a', '#1f7a4c'], { w: 5.5, rim: [0, 4, '#d8ffe4', .8] }); };

// ---------- arms: they hang straight down from the joint; the game bends them ----------
P.upper = K => { const s = curve([[266, 66], [300, 50], [334, 66], [342, 120], [332, 176], [300, 188], [268, 176], [258, 120]]); K.form(s, WHITE, { w: 6, sh: [[10, 0, '#8794b8', .5]], rim: [-5, 4, '#fff', .9] }); K.brush([[282, 84], [276, 120], [284, 150]], 4.5, '#a6b1cd', { op: .9 }); K.form(curve([[259, 128, .1], [300, 138], [341, 128, .1], [339, 148, .1], [300, 158], [261, 148, .1]]), ['#5fc48a', '#1f7a4c'], { w: 4.6, rim: [0, 3, '#d8ffe4', .7] }); };
P.fore = K => { const s = curve([[270, 60], [300, 48], [330, 60], [330, 110], [322, 156], [300, 160], [278, 156], [270, 110]]); K.form(s, WHITE, { w: 6, sh: [[9, 0, '#8794b8', .5]], rim: [-4, 4, '#fff', .9] }); K.brush([[288, 78], [284, 104], [290, 126]], 4, '#a6b1cd', { op: .9 }); K.form(box(268, 142, 64, 26, 9), ['#ffffff', '#dfe5f2'], { w: 5, sh: [0, -6, '#8794b8', .5] }); K.form(oval(318, 155, 5), GOLD, { w: 3 }); };
const glove = (K, fingers, palm, o = {}) => { const L = f => curve(f.p, false); fingers.forEach(f => K.stroke(L(f), INK, f.w + 10)); K.form(palm, WHITE, { w: 5.5, sh: [0, -8, '#8794b8', .5] }); fingers.forEach(f => { K.stroke(L(f), '#b9c4de', f.w); K.stroke(L(f).move(-1.6, -2), '#ffffff', f.w - 5); }); (o.after || (() => {}))(); };
// open hand, fingers up and spread (drawn pointing down like the arm: the wrist is at the top)
P.gOpen = K => { const palm = curve([[276, 62], [300, 54], [324, 62], [336, 92], [330, 122], [300, 132], [270, 122], [264, 92]]); glove(K, [{ p: [[276, 112], [258, 142], [246, 170]], w: 21 }, { p: [[293, 120], [288, 156], [284, 188]], w: 21 }, { p: [[312, 120], [318, 154], [324, 182]], w: 21 }, { p: [[326, 92], [350, 104], [368, 122]], w: 21 }], palm, { after: () => { K.brush([[286, 86], [300, 92], [314, 86]], 3.4, '#a6b1cd'); K.fill(oval(300, 104, 26, 14), '#ffffff', .8); } }); };
// a closed hand (a thumb across): for the counter, a fist or the microphone
P.gFist = K => { const palm = curve([[272, 62], [300, 54], [328, 62], [342, 96], [334, 130], [300, 140], [266, 130], [258, 96]]); K.form(palm, WHITE, { w: 5.5, sh: [0, -9, '#8794b8', .55] }); [276, 300, 324].forEach((x, i) => K.brush([[x - 6, 136 - (i === 1 ? -2 : 2)], [x - 4, 116], [x, 104]], 4.4, '#8794b8')); K.brush([[268, 88], [292, 98], [318, 92]], 24, INK, { a: .95, b: .9 }); K.brush([[268, 88], [292, 98], [318, 92]], 15, '#ffffff', { a: .95, b: .9 }); };
// thumb and fingers round something held above the hand
P.gHold = K => { const palm = curve([[276, 62], [300, 54], [324, 62], [340, 92], [336, 120], [300, 130], [264, 120], [260, 92]]); glove(K, [{ p: [[268, 100], [248, 122], [250, 152]], w: 20 }, { p: [[286, 118], [280, 142], [284, 164]], w: 20 }, { p: [[314, 118], [320, 142], [316, 164]], w: 20 }, { p: [[332, 100], [352, 122], [350, 152]], w: 20 }], palm); };

// ---------- head: turns round the neck ----------
const headShape = curve(mir([[300, 146], [342, 148], [384, 172], [398, 216], [390, 256, .7], [404, 286, .1], [380, 292, .6], [376, 330], [352, 366], [300, 382]], C));
P.horns = K => [1, -1].forEach(s => {
  const pts = [[330, 186], [350, 122], [398, 62], [468, 42], [540, 78], [566, 146]].map(p => [C + (p[0] - C) * s, p[1]]), h = brush(pts, 64, { a: .92, b: .02, at: .06, n: 34, p: .9 });
  K.form(h, K.lin([HORN[0], HORN[1], HORN[2]], 0, 0, 0, 1), { w: 6.5, sh: [0, -12, '#241410', .5], rim: [s * 2, 6, '#e8d8c0', .6], inside: () => {
    const q = along(pts, 40); for (let i = 3; i < 38; i += 3) { const a = q[i - 1], b = q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, r = 36 * (1 - i / 44), c = q[i], bend = (b[0] - a[0]) / l * 7, by = (b[1] - a[1]) / l * 7; K.brush([[c[0] + nx * r, c[1] + ny * r], [c[0] + bend, c[1] + by], [c[0] - nx * r, c[1] - ny * r]], 8 - i * .1, '#2c1c16', { a: .7, b: .7, op: .85 }); K.brush([[c[0] + nx * r + bend * .8, c[1] + ny * r + by * .8], [c[0] + bend * 1.9, c[1] + by * 1.9], [c[0] - nx * r + bend * .8, c[1] - ny * r + by * .8]], 4.2, '#d8c4a8', { a: .5, b: .5, op: .6 }); } } });
});
P.ear = K => { K.form(curve([[388, 222, .2], [424, 196], [472, 204], [506, 236, 0], [470, 258], [424, 262], [390, 250, .2]]), FUR, { w: 6, sh: [0, -10, FURD, .5] }); K.form(curve([[404, 228, .2], [436, 214], [470, 220], [488, 234, 0], [462, 244], [430, 246]]), ['#f7b9a4', '#d98672'], { w: 0 }); K.brush([[402, 232], [440, 230], [476, 234]], 4, '#a8584a', { op: .7 }); };
P.head = K => {
  K.form(headShape, K.lin(FUR), { w: 6.5, sh: [[0, -16, FURD, .45]], rim: [0, 6, '#ffe6bf', .75], inside: () => {
    K.fill(curve([[282, 130], [318, 130], [326, 190], [316, 262], [300, 290], [284, 262], [274, 190]]), FURD, .62); // the dark stripe down his face
    [1, -1].forEach(s => K.fill(curve([[C + s * 100, 230], [C + s * 72, 268], [C + s * 78, 330], [C + s * 110, 300]]), '#ffe2b8', .5));
  } });
  // the tuft between the horns
  K.form(curve([[262, 172, .2], [258, 140, 0], [280, 150, .1], [288, 122, 0], [303, 146, .1], [322, 120, 0], [324, 150, .1], [344, 140, 0], [338, 174, .2], [300, 188]]), CREAM, { w: 5, sh: [0, -7, '#b8946a', .55] });
  // muzzle
  const mz = curve(mir([[300, 268], [336, 276], [372, 304], [376, 338], [350, 372], [300, 384]], C)); K.form(mz, K.lin(CREAM), { w: 5.5, sh: [0, -10, '#b8946a', .5], rim: [0, 5, '#fff', .9] });
  [[-46, 330], [-54, 342], [-40, 346], [46, 330], [54, 342], [40, 346]].forEach(p => K.fill(oval(C + p[0], p[1], 2.8), '#a07a58', .9));
  K.form(curve([[272, 290], [300, 282], [328, 290], [330, 304], [312, 318], [300, 322], [288, 318], [270, 304]]), ['#6b4038', '#2f1814'], { w: 5, hi: { s: oval(292, 292, 11, 4.5), o: .55 } }); [1, -1].forEach(s => K.brush([[C + s * 9, 306], [C + s * 17, 302], [C + s * 20, 308]], 4, '#120806'));
};
P.beard = K => K.form(curve([[262, 366, .3], [300, 376], [338, 366, .3], [340, 396], [326, 420, .2], [324, 440, 0], [312, 430, .2], [300, 466, 0], [289, 430, .2], [276, 440, 0], [274, 420, .2], [260, 396]]), WHITE, { w: 5.5, sh: [0, -9, '#9aa6c6', .55], inside: () => [[[284, 384], [282, 404], [290, 424]], [[300, 386], [302, 414], [300, 440]], [[317, 384], [318, 404], [311, 424]]].forEach(p => K.brush(p, 4, '#aab5d0')) });
// spectacles go over the eyes, which the game draws itself
P.specs = K => { [1, -1].forEach(s => { K.stroke(oval(C + s * 42, 226, 37), INK, 11); K.stroke(oval(C + s * 42, 226, 37), K.lin(GOLD), 6); K.brush([[C + s * 78, 220], [C + s * 92, 214], [C + s * 101, 214]], 9, INK, { a: 1, b: .8 }); K.brush([[C + s * 78, 220], [C + s * 92, 214], [C + s * 100, 214]], 4, '#f3bf48', { a: 1, b: .8 }); }); K.stroke(curve([[263, 222], [300, 208], [337, 222]], false).move(0, 0), INK, 0.01); K.brush([[290, 226], [300, 216], [310, 226]], 11, INK, { a: 1, b: 1 }); K.brush([[290, 226], [300, 216], [310, 226]], 5, '#f3bf48', { a: 1, b: 1 }); K.on('over', () => [1, -1].forEach(s => { K.brush([[C + s * 42 - 24, 214], [C + s * 42 - 14, 203], [C + s * 42 - 2, 199]], 6, '#fff', { op: .75 }); })); };
P.brow = K => K.form(curve([[308, 190, 0], [318, 170, .4], [346, 164], [374, 174, .3], [392, 196, 0], [368, 188, .4], [346, 184], [326, 188, .4]]), WHITE, { w: 5, sh: [0, -5, '#9aa6c6', .6] });

// ---------- mouths ----------
const lips = (K, s, tongue, teeth = true) => { K.form(s, ['#7a1c2c', '#3a0a16'], { w: 5.5, inside: () => { const b = s.box(); if (tongue) K.form(oval(300, b[1] + b[3] * .96, b[2] * .34, b[3] * .42), ['#ff9a94', '#e0565e'], { w: 0 }); if (teeth) K.fill(box(b[0], b[1] - 2, b[2], Math.min(11, b[3] * .3)), '#fffaf0'); } }); };
P.mSmile = K => { K.brush([[300, 322], [300, 336]], 5, INK, { a: 1, b: 1 }); K.brush([[256, 332], [272, 348], [300, 340]], 7, INK, { a: .5, b: .9 }); K.brush([[344, 332], [328, 348], [300, 340]], 7, INK, { a: .5, b: .9 }); };
P.mTalk = K => { K.brush([[300, 322], [300, 332]], 5, INK, { a: 1, b: 1 }); lips(K, curve([[272, 338, .3], [300, 332], [328, 338, .3], [322, 356], [300, 364], [278, 356]]), true); };
P.mOpen = K => { K.brush([[300, 322], [300, 330]], 5, INK, { a: 1, b: 1 }); lips(K, curve([[262, 332, .2], [300, 330], [338, 332, .2], [332, 362], [300, 386], [268, 362]]), true); };
P.mGrin = K => { K.brush([[300, 322], [300, 330]], 5, INK, { a: 1, b: 1 }); lips(K, curve([[246, 324, 0], [274, 336], [300, 330], [326, 336], [354, 324, 0], [344, 364], [300, 394], [256, 364]]), true); [1, -1].forEach(s => K.brush([[C + s * 50, 318], [C + s * 57, 322], [C + s * 58, 330]], 5, INK)); };
P.mOoh = K => { K.brush([[300, 322], [300, 332]], 5, INK, { a: 1, b: 1 }); lips(K, curve([[282, 344], [300, 334], [318, 344], [320, 362], [300, 374], [280, 362]]), false, false); };
P.mSad = K => { K.brush([[300, 322], [300, 336]], 5, INK, { a: 1, b: 1 }); K.brush([[262, 358], [280, 342], [300, 340], [320, 342], [338, 358]], 7, INK, { a: .4, b: .4 }); };

// turn points on the sheet: the neck, each shoulder, and where the next piece of the arm starts (all parts hang from [300, 60])
const JOINT = { neck: [300, 400], shoulder: [424, 474], ear: [392, 236], eye: [342, 226], brow: [350, 180], hang: [300, 60], upper: 112, fore: 96, w: W, h: H };
module.exports = { P, JOINT, sheet, W, H };
if (require.main === module) { const o = {}; for (const [k, f] of Object.entries(P)) { const K = sheet(); f(K); o[k] = K.svg(W, H); } process.stdout.write(JSON.stringify({ parts: o, joint: JOINT })); }
