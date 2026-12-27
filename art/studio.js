// Altitude Casino art studio: builds casino props in 3D and renders the images the game uses.
// Run with art/render.py (it serves the repo locally and drives headless Chrome).
import { buildWolf, buildPig, tint, skin, melt, cut, limb, egg, ball, ring } from './clay.js';
import { eastScenes } from './east.js';
import { wildScenes } from './wild.js';
import { rankScenes } from './ranks.js';
import { treeScenes } from './tree.js';
import { hallScenes } from './hall.js';
import { buildDragon, buildLion, buildBison, buildArmadillo } from './creatures.js';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { WebGLPathTracer, PhysicalCamera, DenoiseMaterial } from 'three-gpu-pathtracer';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { buildCar, buildBall, TEAM } from '/src/strikers-car.js';

const TAU = Math.PI * 2;
let rng = 1; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647; // repeatable randomness
const pick = a => a[Math.floor(rnd() * a.length)];

/* ---------------- textures drawn on canvases ---------------- */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function grain(g, w, h, amount, size = 1) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (rnd() - 0.5) * amount; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
const tex = (c, srgb = true, rep) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t; };

// Casino felt: a woven nap of fine fibres over a slightly uneven dye.
function feltCanvas(base, w = 2048, h = 2048, print) {
  const [c, g] = cv(w, h);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, r = 200 + rnd() * 500, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},.035)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  if (print) print(g, w, h);
  g.lineWidth = 0.7;
  for (let i = 0; i < w * h / 40; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = 2 + rnd() * 5; g.strokeStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${.05 + rnd() * .08})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  grain(g, w, h, 14);
  return c;
}
function woodCanvas(w = 1024, h = 256, dark = '#3a1d0c', light = '#7a4422') {
  const [c, g] = cv(w, h); g.fillStyle = dark; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { const y = rnd() * h, amp = 2 + rnd() * 6, f = .004 + rnd() * .01, ph = rnd() * 9; g.strokeStyle = `rgba(${rnd() < .6 ? '160,90,45' : '20,8,2'},${.15 + rnd() * .3})`; g.lineWidth = .6 + rnd() * 2.4; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * amp * .3); g.stroke(); }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.06)'); gr.addColorStop(.5, light + '22'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  grain(g, w, h, 10); return c;
}
function leatherCanvas(w = 1024, h = 1024, base = '#2a1408') {
  const [c, g] = cv(w, h); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 4; g.fillStyle = `rgba(${rnd() < .5 ? '255,220,190' : '0,0,0'},${.03 + rnd() * .05})`; g.beginPath(); g.ellipse(x, y, r, r * (.6 + rnd() * .5), rnd() * 3, 0, TAU); g.fill(); }
  grain(g, w, h, 12); return c;
}

/* ---------------- casino chips ---------------- */
const CHIPS = {
  1: { c: '#efebe0', e: '#2b55b0', t: '#1b2c5a', in: '#f8f4ea' }, 5: { c: '#b81c2b', e: '#f4f1ea', t: '#7a0f19' }, 25: { c: '#18803a', e: '#f4f1ea', t: '#0d4f23' },
  100: { c: '#18181b', e: '#ececec', t: '#18181b' }, 500: { c: '#5f2486', e: '#efe3fb', t: '#3d1458' }, 1000: { c: '#e2ad1e', e: '#6a2600', t: '#5a2400' }, 5000: { c: '#7a4b23', e: '#f1d7a8', t: '#4a2a10' },
  // Mega Millionaire chips
  25000: { c: '#0e6a6e', e: '#f3d27a', t: '#06393b', in: '#f7f1df' }, 100000: { c: '#8d1022', e: '#111114', t: '#5a0812', in: '#f7efe2' },
  500000: { c: '#1f3f9c', e: '#f3d27a', t: '#0f2160', in: '#f3f0ea' }, 1000000: { c: '#141416', e: '#d4af37', t: '#141416', in: '#f6e7b2' },
  // Presidential Suite chips (1.18): jade with ivory, imperial violet with platinum
  50000000: { c: '#2f86b0', e: '#eaf7ff', t: '#0d3d57', in: '#f4fbff' }, 100000000: { c: '#0b1a2e', e: '#43d8bd', t: '#0b1a2e', in: '#e9fff9' }, 500000000: { c: '#ece5d3', e: '#c79a35', t: '#4a3208', in: '#fffaf0' },
  5000000: { c: '#0f5c4e', e: '#f6e7b2', t: '#073a31', in: '#f3efe2' }, 10000000: { c: '#4b1468', e: '#e9e9f2', t: '#2b0a3d', in: '#f6e7b2' },
};
const chipLabel = v => v >= 1e6 ? v / 1e6 + 'M' : v >= 1000 ? v / 1000 + 'K' : String(v);
function chipFaceCanvas(v, S = 1024, foilCol) {
  const D0 = CHIPS[v], D = foilCol ? Object.assign({}, D0, { t: foilCol }) : D0, [c, g] = cv(S, S), C = S / 2, R = S / 2;
  g.fillStyle = D.c; g.beginPath(); g.arc(C, C, R, 0, TAU); g.fill();
  // edge spots: six rectangular inserts, each with a thin inlaid line, as on clay chips
  for (let k = 0; k < 6; k++) {
    g.save(); g.translate(C, C); g.rotate(k * TAU / 6);
    g.fillStyle = D.e; g.beginPath(); g.moveTo(-R * .16, -R); g.lineTo(R * .16, -R); g.lineTo(R * .12, -R * .79); g.lineTo(-R * .12, -R * .79); g.closePath(); g.fill();
    g.strokeStyle = D.c; g.lineWidth = S * .006; g.beginPath(); g.moveTo(0, -R * .99); g.lineTo(0, -R * .8); g.stroke();
    g.restore();
  }
  // moulded ring and inlay
  g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = S * .008; g.beginPath(); g.arc(C, C, R * .77, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = S * .004; g.beginPath(); g.arc(C, C, R * .755, 0, TAU); g.stroke();
  const ir = R * .6; const ig = g.createRadialGradient(C - ir * .2, C - ir * .3, ir * .1, C, C, ir); ig.addColorStop(0, '#fffdf6'); ig.addColorStop(1, D.in || '#efe8d6');
  g.fillStyle = ig; g.beginPath(); g.arc(C, C, ir, 0, TAU); g.fill();
  g.strokeStyle = foilCol || D.c; g.lineWidth = S * .012; g.beginPath(); g.arc(C, C, ir * .93, 0, TAU); g.stroke();
  g.strokeStyle = foilCol || '#b8954a'; g.lineWidth = S * .004; g.beginPath(); g.arc(C, C, ir * .86, 0, TAU); g.stroke();
  // lettering around the inlay
  g.fillStyle = D.t; g.font = `600 ${S * .042}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const arc = (txt, rad, start, dir) => { // letters spaced by their own widths, so a narrow I doesn't leave a gap
    const ch = txt.split(''), aw = ch.map(x => g.measureText(x).width / rad), gap = .05, steps = ch.slice(1).map((_, i) => (aw[i] + aw[i + 1]) / 2 + gap), tot = steps.reduce((a, b) => a + b, 0);
    let a = start - dir * tot / 2; ch.forEach((x, i) => { g.save(); g.translate(C + Math.sin(a) * rad, C - Math.cos(a) * rad); g.rotate(dir > 0 ? a : a + Math.PI); g.fillText(x, 0, 0); g.restore(); if (i < steps.length) a += dir * steps[i]; }); };
  arc('ALTITUDE', ir * .72, 0, 1); arc('CASINO', ir * .72, Math.PI, -1);
  g.fillStyle = D.t; g.font = `700 ${S * (chipLabel(v).length > 3 ? .13 : chipLabel(v).length > 2 ? .16 : .2)}px Cinzel, Georgia, serif`;
  if (v >= 1000) { // foil chips: a printed outline in the chip's colour around the stamping, so the foil reads on the cream inlay
    const lum = h => { const n = parseInt(h.slice(1), 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255; }, ol = lum(D.c) > .45 ? D.t : D.c;
    g.strokeStyle = ol; g.lineJoin = 'round'; g.lineWidth = S * .016; g.strokeText(chipLabel(v), C, C + S * .05); chipSummit(g, C, C - S * .105, S * .064, ol); g.fillStyle = ol; }
  g.fillText(chipLabel(v), C, C + S * .05);
  chipSummit(g, C, C - S * .105, S * .055, D.t); // the casino's emblem above the value
  for (const s of [-1, 1]) { g.save(); g.translate(C + s * ir * .62, C); g.rotate(Math.PI / 4); g.fillStyle = '#b8954a'; g.fillRect(-S * .012, -S * .012, S * .024, S * .024); g.restore(); }
  grain(g, S, S, 9);
  return c;
}
// The Altitude emblem (the A that is a summit) drawn flat, for chip inlays
function chipSummit(g, x, y, k, col) {
  g.save(); g.translate(x, y); g.scale(k, -k); g.fillStyle = col;
  const P = [[-.62, -.62], [-.03, .74], [.03, .74], [.62, -.62], [.4, -.62], [.21, -.17], [-.21, -.17], [-.4, -.62]];
  g.beginPath(); P.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.moveTo(-.13, .02); g.lineTo(0, .34); g.lineTo(.13, .02); g.closePath(); g.fill('evenodd');
  g.beginPath(); g.moveTo(-.98, -.62); g.lineTo(-.6, .02); g.lineTo(-.44, -.16); g.lineTo(-.28, -.62); g.closePath(); g.moveTo(.98, -.62); g.lineTo(.64, .16); g.lineTo(.5, -.02); g.lineTo(.3, -.62); g.closePath(); g.globalAlpha = .7; g.fill(); g.restore();
}
// Chip relief and foil (Studio 2.0): a height map (moulded ring of card suits, raised inlay rim and insert edges, clay speckle) and a
// metal/roughness map where the value and rings are hot-stamped foil: gold from $1K, a colour-shifting holographic foil from $1M.
const SUIT = ['♠', '♥', '♦', '♣'];
function chipReliefCanvas(v, S = 1024) {
  const [c, g] = cv(S, S), C = S / 2, R = S / 2; g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < S * S / 60; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${.08 + rnd() * .12})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); } // clay grain
  g.font = `700 ${S * .05}px "DejaVu Sans", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU + TAU / 48; g.save(); g.translate(C + Math.sin(a) * R * .685, C - Math.cos(a) * R * .685); g.rotate(a); g.fillStyle = '#a8a8a8'; g.fillText(SUIT[k % 4], 0, 0); g.restore(); } // the moulded ring
  g.lineWidth = S * .016; g.strokeStyle = '#d0d0d0'; g.beginPath(); g.arc(C, C, R * .6, 0, TAU); g.stroke(); // the inlay's raised rim
  g.lineWidth = S * .006; g.strokeStyle = '#b4b4b4'; g.beginPath(); g.arc(C, C, R * .775, 0, TAU); g.stroke();
  for (let k = 0; k < 6; k++) { g.save(); g.translate(C, C); g.rotate(k * TAU / 6); g.strokeStyle = '#a0a0a0'; g.lineWidth = S * .005; g.beginPath(); g.moveTo(-R * .16, -R); g.lineTo(-R * .12, -R * .79); g.lineTo(R * .12, -R * .79); g.lineTo(R * .16, -R); g.stroke(); g.restore(); }
  const ir = R * .6; g.fillStyle = '#7a7a7a'; g.beginPath(); g.arc(C, C, ir * .97, 0, TAU); g.fill(); // the paper inlay is flat
  return c;
}
function chipFoilMask(v, S = 1024) { // white = hot-stamped foil (the inlay rings, the value and the emblem)
  const [c, g] = cv(S, S), C = S / 2, R = S / 2, ir = R * .6; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = '#fff';
  g.lineWidth = S * .009; g.beginPath(); g.arc(C, C, ir * .93, 0, TAU); g.stroke();
  g.font = `700 ${S * (chipLabel(v).length > 3 ? .13 : chipLabel(v).length > 2 ? .16 : .2)}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(chipLabel(v), C, C + S * .05);
  chipSummit(g, C, C - S * .105, S * .055, '#fff'); return c;
}
function chipEdgeCanvas(v, W = 1024, H = 64) {
  const D = CHIPS[v], [c, g] = cv(W, H); g.fillStyle = D.c; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 6; k++) { const x = (k / 6) * W - W * .027 + W / 12 * 0; g.fillStyle = D.e; g.fillRect((k + .5) / 6 * W - W * .026, 0, W * .052, H); g.fillStyle = D.c; g.fillRect((k + .5) / 6 * W - 1, H * .1, 2, H * .8); }
  grain(g, W, H, 12); return c;
}
const chipMats = {};
function chipMaterials(v) {
  if (chipMats[v]) return chipMats[v];
  const face = new THREE.MeshPhysicalMaterial({ map: tex(chipFaceCanvas(v)), normalMap: heightNormal(chipReliefCanvas(v), 2.2), normalScale: new THREE.Vector2(.45, .45),
    roughness: .48, clearcoat: .25, clearcoatRoughness: .5 });
  let foil = null; // $1K and up: gold foil; $1M and up: holographic foil that shifts colour as the chip tilts
  if (v >= 1000) { const holo = v >= 1e6; foil = new THREE.MeshPhysicalMaterial({ color: holo ? '#dfe4f2' : '#e6ac45', metalness: 1, roughness: holo ? .2 : .3, alphaMap: tex(chipFoilMask(v), false), alphaTest: .5,
    iridescence: holo ? 1 : 0, iridescenceIOR: 1.8, iridescenceThicknessRange: [300, 800], polygonOffset: true, polygonOffsetFactor: -2 }); foil.userData.foil = holo ? 1 : .85; }
  const edge = new THREE.MeshPhysicalMaterial({ map: tex(chipEdgeCanvas(v)), roughness: .55, clearcoat: .15 });
  return (chipMats[v] = { face, edge, foil });
}
// One clay chip: a rounded rim (lathe) plus two textured faces.
const CR = 1, CH = .33;
const rimGeo = (() => { const p = [], b = .05; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12; p.push(new THREE.Vector2(CR - b + Math.cos(a) * b, Math.sin(a) * (CH / 2))); } return new THREE.LatheGeometry(p, 128); })();
const faceGeo = new THREE.CircleGeometry(CR - .05, 128);
function chip(v) {
  const m = chipMaterials(v), g = new THREE.Group();
  const rim = new THREE.Mesh(rimGeo, m.edge); rim.castShadow = rim.receiveShadow = true; g.add(rim);
  const top = new THREE.Mesh(faceGeo, m.face); top.rotation.x = -Math.PI / 2; top.position.y = CH / 2 - .001; top.castShadow = top.receiveShadow = true; g.add(top);
  const bot = new THREE.Mesh(faceGeo, m.face); bot.rotation.x = Math.PI / 2; bot.position.y = -CH / 2 + .001; g.add(bot);
  if (m.foil) for (const sd of [1, -1]) { const f = new THREE.Mesh(faceGeo, m.foil); f.rotation.x = -sd * Math.PI / 2; f.position.y = sd * (CH / 2 + .0015); g.add(f); }
  return g;
}
function stack(vals, x, z, mess = .03) {
  const g = new THREE.Group(); let y = CH / 2;
  for (const v of vals) { const c = chip(v); c.position.set((rnd() - .5) * mess, y, (rnd() - .5) * mess); c.rotation.y = rnd() * TAU; c.rotation.z = (rnd() - .5) * .015; g.add(c); y += CH * 1.002; }
  g.position.set(x, 0, z); return g;
}

/* ---------------- playing cards ---------------- */
let CARDS = null;
async function svgImage(svg, w, h) { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w}" height="${h}" `)); await img.decode(); return img; }
function backCanvas(col = '#7d1626', W = 750, H = 1050) {
  const [c, g] = cv(W, H); const r = 36;
  g.fillStyle = '#fbfaf5'; g.beginPath(); g.roundRect(0, 0, W, H, r); g.fill();
  g.fillStyle = col; g.beginPath(); g.roundRect(34, 34, W - 68, H - 68, 18); g.fill();
  g.save(); g.beginPath(); g.roundRect(46, 46, W - 92, H - 92, 12); g.clip();
  g.strokeStyle = 'rgba(255,245,230,.55)'; g.lineWidth = 2.2;
  for (let i = -H; i < W + H; i += 26) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); g.beginPath(); g.moveTo(i, H); g.lineTo(i + H, 0); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(255,245,230,.8)'; g.lineWidth = 4; g.beginPath(); g.roundRect(46, 46, W - 92, H - 92, 12); g.stroke();
  const cx = W / 2, cy = H / 2; g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, 150, 190, 0, 0, TAU); g.fill();
  g.strokeStyle = '#f3e3bf'; g.lineWidth = 6; g.beginPath(); g.ellipse(cx, cy, 138, 178, 0, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, 124, 164, 0, 0, TAU); g.stroke();
  chipSummit(g, cx, cy + 10, 96, '#f3e3bf'); g.fillStyle = '#f3e3bf'; g.fillRect(cx - 100, cy + 82, 200, 4); // the summit emblem, as on the game's own card backs
  grain(g, W, H, 8); return c;
}
const cardGeo = (() => { const w = .63 * 3.4, h = .88 * 3.4, r = .14, s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ShapeGeometry(s, 12), uv = g.attributes.uv, pos = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h); return g; })();
const cardTex = {};
async function card(id, back = '#7d1626') { // id = engine card number, or null for face down
  const key = id == null ? 'b' + back : id;
  if (!cardTex[key]) cardTex[key] = id == null ? tex(backCanvas(back)) : (() => { const [c, g] = cv(750, 1050); return { c, g }; })();
  if (id != null && !cardTex[key].isTexture) { const { c, g } = cardTex[key]; g.drawImage(await svgImage(CARDS[id], 750, 1050), 0, 0); grain(g, 750, 1050, 5); cardTex[key] = tex(c); }
  const front = new THREE.Mesh(cardGeo, new THREE.MeshPhysicalMaterial({ map: cardTex[key], roughness: .38, clearcoat: .35, clearcoatRoughness: .35, transparent: true }));
  const backTex = cardTex['b' + back] || (cardTex['b' + back] = tex(backCanvas(back)));
  const rear = new THREE.Mesh(cardGeo, new THREE.MeshPhysicalMaterial({ map: backTex, roughness: .4, clearcoat: .3 })); rear.rotation.y = Math.PI; rear.position.z = -.004;
  const g = new THREE.Group(); g.add(front, rear); front.castShadow = rear.castShadow = true; front.receiveShadow = true;
  g.rotation.x = -Math.PI / 2; return g;
}
const C = (r, s) => '23456789TJQKA'.indexOf(r) + 13 * 'shdc'.indexOf(s);

/* ---------------- table pieces ---------------- */
function felt(color, size = 60, print, rep = 1) {
  const m = new THREE.MeshStandardMaterial({ map: tex(feltCanvas(color, 2048, 2048, print), true, print ? undefined : rep), roughness: .97 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; return p;
}
function rail(radius, arc = Math.PI, color = '#2a1408') {
  const curve = new THREE.EllipseCurve(0, 0, radius, radius * .62, Math.PI + (Math.PI - arc) / 2, TAU - (Math.PI - arc) / 2);
  const pts = curve.getPoints(160).map(p => new THREE.Vector3(p.x, 0, -p.y));
  const path = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(path, 320, .75, 48, false);
  const lt = tex(leatherCanvas(1024, 1024, color), true); lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(30, 2);
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: lt, roughness: .55, clearcoat: .35, clearcoatRoughness: .45, sheen: .3 }));
  m.position.y = .45; m.scale.y = .62; m.castShadow = m.receiveShadow = true; return m;
}


/* ---------------- casino dice and the ON/OFF puck ---------------- */
// Precision casino dice: translucent-looking red with flush white pips. Box faces: +x 2, -x 5, +y 1, -y 6, +z 3, -z 4 (opposite faces add to 7).
const PIPS = { 1: [[.5, .5]], 2: [[.25, .25], [.75, .75]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.25, .25], [.75, .25], [.25, .75], [.75, .75]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]] };
function dieFaceCanvas(v, S = 512) {
  const [c, g] = cv(S, S), gr = g.createRadialGradient(S * .4, S * .35, S * .05, S * .5, S * .5, S * .75);
  gr.addColorStop(0, '#e8283f'); gr.addColorStop(.6, '#c10f28'); gr.addColorStop(1, '#8a0718'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (const [x, y] of PIPS[v]) {
    const r = S * (v === 1 ? .1 : .085), sh = g.createRadialGradient(x * S - r * .25, y * S - r * .3, r * .1, x * S, y * S, r);
    sh.addColorStop(0, '#ffffff'); sh.addColorStop(.8, '#efece6'); sh.addColorStop(1, '#bdb6aa');
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x * S + r * .06, y * S + r * .1, r * 1.04, 0, TAU); g.fill();
    g.fillStyle = sh; g.beginPath(); g.arc(x * S, y * S, r, 0, TAU); g.fill();
  }
  grain(g, S, S, 6); return c;
}
const DIE_MATS = {};
function die() {
  const faces = [2, 5, 1, 6, 3, 4].map(v => DIE_MATS[v] || (DIE_MATS[v] = new THREE.MeshPhysicalMaterial({ map: tex(dieFaceCanvas(v)), roughness: .18, clearcoat: 1, clearcoatRoughness: .08, sheen: .2, sheenColor: new THREE.Color('#ff4a5a') })));
  const m = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 5, .07), faces); m.castShadow = m.receiveShadow = true; return m;
}
// Turn a die so face v points up (+y), then spin it about the vertical axis.
function dieUp(m, v, spin = 0) { const R = { 1: [0, 0], 6: [Math.PI, 0], 2: [0, Math.PI / 2], 5: [0, -Math.PI / 2], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0] }[v]; m.rotation.set(R[0], spin, R[1], 'YXZ'); return m; }
function puckCanvas(on, S = 512) {
  const [c, g] = cv(S, S); g.fillStyle = on ? '#f4f1ea' : '#121214'; g.fillRect(0, 0, S, S);
  g.strokeStyle = on ? '#1a1a1a' : '#f4f1ea'; g.lineWidth = S * .025; g.beginPath(); g.arc(S / 2, S / 2, S * .4, 0, TAU); g.stroke();
  g.fillStyle = on ? '#111' : '#f4f1ea'; g.font = `700 ${S * .3}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(on ? 'ON' : 'OFF', S / 2, S * .53);
  grain(g, S, S, 8); return c;
}
function puck(on) {
  const g = new THREE.Group(), side = new THREE.MeshPhysicalMaterial({ color: on ? '#e9e5dc' : '#141416', roughness: .35, clearcoat: .6 });
  const top = new THREE.MeshPhysicalMaterial({ map: tex(puckCanvas(on)), roughness: .4, clearcoat: .5 });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .32, 96), [side, top, side]); cyl.rotation.y = Math.PI / 2; cyl.castShadow = cyl.receiveShadow = true; g.add(cyl); return g;
}

/* ---------------- the roulette wheel ---------------- */
const WHEEL = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const pocketCol = n => n === 0 || n === 37 ? '#0d7a3c' : RED.has(n) ? '#b3121f' : '#131313';
function ringCanvas(numbers) {
  const W = 4096, H = numbers ? 320 : 128, [c, g] = cv(W, H), seg = W / 38;
  WHEEL.forEach((n, i) => { g.fillStyle = pocketCol(n); g.fillRect(i * seg, 0, seg + 1, H); if (numbers) { g.fillStyle = '#f6f1e3'; g.font = `700 ${H * .5}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(i * seg + seg / 2, H * .52); g.scale(-1, 1); g.fillText(n === 37 ? '00' : n, 0, 0); g.restore(); } });
  grain(g, W, H, 10); return c;
}
function wheel() {
  const W = new THREE.Group();
  const wood = tex(woodCanvas(2048, 256), true); wood.wrapS = THREE.RepeatWrapping; wood.repeat.set(3, 1);
  const woodM = new THREE.MeshPhysicalMaterial({ map: wood, roughness: .32, clearcoat: .8, clearcoatRoughness: .15 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d9b25c', metalness: 1, roughness: .22 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#e8e8ec', metalness: 1, roughness: .12 });
  // bowl: outer rim, the sloped ball track and the inner wall
  const bowl = new THREE.LatheGeometry([[2.1, -.3], [2.16, .05], [2.12, .22], [2.0, .26], [1.94, .2], [1.62, .02], [1.5, -.02], [1.46, -.12]].map(([x, y]) => new THREE.Vector2(x, y)), 256);
  const b = new THREE.Mesh(bowl, woodM); b.castShadow = b.receiveShadow = true; W.add(b);
  const track = new THREE.Mesh(new THREE.LatheGeometry([[1.95, .2], [1.63, .03]].map(([x, y]) => new THREE.Vector2(x, y)), 256), new THREE.MeshPhysicalMaterial({ color: '#2a170c', roughness: .25, clearcoat: 1, clearcoatRoughness: .08 }));
  track.receiveShadow = true; W.add(track);
  for (let i = 0; i < 8; i++) { const d = new THREE.Mesh(new THREE.OctahedronGeometry(.06), chrome); const a = i * TAU / 8 + .2; d.position.set(Math.cos(a) * 1.78, .13, Math.sin(a) * 1.78); d.scale.set(1, .5, 2.2); d.rotation.y = -a; d.castShadow = true; W.add(d); }
  // rotor
  const R = new THREE.Group(); R.name = 'rotor';
  const numT = tex(ringCanvas(true)); const numRing = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.22, .1, 380, 1, true), new THREE.MeshPhysicalMaterial({ map: numT, roughness: .3, clearcoat: .6, side: THREE.DoubleSide }));
  numRing.position.y = -.06; numRing.rotation.y = Math.PI / 2 - TAU / 38 / 2; R.add(numRing);
  const pocketT = tex(ringCanvas(false)); const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.22, .86, .06, 380, 1, true), new THREE.MeshPhysicalMaterial({ map: pocketT, roughness: .35, clearcoat: .5, side: THREE.DoubleSide }));
  floor.position.y = -.17; floor.rotation.y = numRing.rotation.y; floor.receiveShadow = true; R.add(floor);
  for (let i = 0; i < 38; i++) { const a = -i * TAU / 38 - TAU / 76 + Math.PI / 2 * 0; const f = new THREE.Mesh(new THREE.BoxGeometry(.36, .07, .018), chrome); f.position.set(Math.cos(a) * 1.04, -.11, Math.sin(a) * 1.04); f.rotation.y = -a; f.castShadow = true; R.add(f); }
  const ringTop = new THREE.Mesh(new THREE.TorusGeometry(1.44, .025, 12, 256), gold); ringTop.rotation.x = Math.PI / 2; R.add(ringTop);
  const cone = new THREE.Mesh(new THREE.LatheGeometry([[.86, -.16], [.8, -.1], [.55, .05], [.3, .14], [.12, .2], [0, .21]].map(([x, y]) => new THREE.Vector2(x, y)), 160), woodM); cone.castShadow = cone.receiveShadow = true; R.add(cone);
  const coneRing = new THREE.Mesh(new THREE.TorusGeometry(.86, .02, 12, 160), gold); coneRing.rotation.x = Math.PI / 2; coneRing.position.y = -.15; R.add(coneRing);
  // turret: spindle and four arms with ball finials
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(.05, .09, .5, 32), gold); sp.position.y = .45; sp.castShadow = true; R.add(sp);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.09, 32, 16), gold); knob.position.y = .72; R.add(knob);
  for (let i = 0; i < 4; i++) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .7, 16), gold); arm.rotation.z = Math.PI / 2; arm.position.set(.35, .32, 0); const holder = new THREE.Group(); holder.add(arm); const fin = new THREE.Mesh(new THREE.SphereGeometry(.055, 24, 12), gold); fin.position.set(.72, .32, 0); holder.add(fin); holder.rotation.y = i * Math.PI / 2; holder.children.forEach(m => m.castShadow = true); R.add(holder); }
  W.add(R);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.07, 48, 24), new THREE.MeshPhysicalMaterial({ color: '#fbfbf8', roughness: .12, clearcoat: 1 })); ball.castShadow = true; ball.name = 'ball'; W.add(ball);
  W.userData.dropBall = (index, rotorAngle = 0) => { R.rotation.y = rotorAngle; const a = -index * TAU / 38 - rotorAngle + Math.PI / 2 * 0; ball.position.set(Math.cos(a - TAU / 76 + TAU / 76) * 1.08, -.07, Math.sin(a) * 1.08); };
  W.userData.trackBall = a => { ball.position.set(Math.cos(a) * 1.72, .16, Math.sin(a) * 1.72); };
  return W;
}

/* ---------------- scenes ---------------- */
function stage(w, h) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.setPixelRatio(1); r.setSize(w, h); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .78; r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .12;
  return { r, scene };
}
function lamp(scene, x, y, z, tx = 0, tz = 0, intensity = 900, angle = .7, color = '#ffe3b8') {
  const s = new THREE.SpotLight(color, intensity, 0, angle, .85, 1.6); s.position.set(x, y, z); s.target.position.set(tx, 0, tz); s.castShadow = true; s.shadow.mapSize.set(4096, 4096); s.shadow.bias = -.0002; s.shadow.radius = 6; s.shadow.camera.near = 1; s.shadow.camera.far = 80; scene.add(s, s.target); return s;
}
function finish(r, scene, cam, w, h, focus, aperture = .00028) {
  if (window.PT_MODE && window.PT_MODE.on) return ptFinish(r, scene, cam, focus);
  foilLight(scene); const comp = new EffectComposer(r); comp.setSize(w, h); comp.addPass(new RenderPass(scene, cam));
  if (focus) comp.addPass(new BokehPass(scene, cam, { focus, aperture, maxblur: .008 }));
  comp.addPass(new OutputPass()); comp.render();
  return r.domElement.toDataURL('image/png');
}
function arcText(g, txt, cx, cy, rad, size, color, start = -Math.PI / 2, spread) {
  g.save(); g.fillStyle = color; g.font = `700 ${size}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  // a "smile" under the centre, readable from the player's side: left to right, letters leaning toward the centre
  const n = txt.length, step = spread / n; let a = start + spread / 2 - step / 2;
  for (const ch of txt) { g.save(); g.translate(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); g.rotate(a - Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a -= step; }
  g.restore();
}
function topWheel(w, h, part) {
  rng = 17; const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .85; scene.environmentIntensity = .25;
  const V = (x, y) => new THREE.Vector2(x, y), STEP = TAU / 38;
  const ang = i => i * STEP; // clockwise from top: world x = r sin a, z = -r cos a
  const at = (rad, a, y = 0) => new THREE.Vector3(rad * Math.sin(a), y, -rad * Math.cos(a));
  const gold = new THREE.MeshStandardMaterial({ color: '#d8b060', metalness: 1, roughness: .2 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#dcdce2', metalness: 1, roughness: .14 });
  const wood = tex(woodCanvas(2048, 256)); wood.wrapS = THREE.RepeatWrapping; wood.repeat.set(4, 1);
  const woodM = new THREE.MeshPhysicalMaterial({ map: wood, roughness: .32, clearcoat: .6, clearcoatRoughness: .25, side: THREE.DoubleSide });
  if (part === 'bowl') {
    scene.add(new THREE.Mesh(new THREE.LatheGeometry([V(.755, -.12), V(.76, .0), V(.80, .015), V(.9, .05), V(.93, .07), V(.95, .1), V(.985, .1), V(1, .06), V(1, -.12)], 256), woodM));
    const track = new THREE.Mesh(new THREE.LatheGeometry([V(.765, .002), V(.8, .016), V(.9, .052), V(.928, .068)], 256), new THREE.MeshPhysicalMaterial({ color: '#2a170b', roughness: .22, clearcoat: .6, clearcoatRoughness: .15, side: THREE.DoubleSide }));
    track.position.y = .002; track.receiveShadow = true; scene.add(track);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.932, .006, 8, 256), gold); rim.rotation.x = Math.PI / 2; rim.position.y = .07; scene.add(rim);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, d = new THREE.Mesh(new THREE.OctahedronGeometry(.03), chrome); d.position.copy(at(.84, a, .05)); d.rotation.y = -a; d.scale.set(.7, .45, 1.9); d.castShadow = true; scene.add(d); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(.76, 128), new THREE.MeshStandardMaterial({ color: '#0e0703', roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.1; scene.add(floor);
  } else {
    // flat printed faces drawn on a canvas in the same top-down coordinates
    const S = 2048, [c, g] = cv(S, S), C = S / 2, U = S / 2, col = n => n === 0 || n === 37 ? '#0e7a3b' : RED.has(n) ? '#b0121e' : '#141414';
    const wedge = (r0, r1, a0, a1, f) => { g.fillStyle = f; g.beginPath(); g.arc(C, C, r1 * U, a0 - Math.PI / 2, a1 - Math.PI / 2); g.arc(C, C, r0 * U, a1 - Math.PI / 2, a0 - Math.PI / 2, true); g.closePath(); g.fill(); };
    WHEEL.forEach((n, i) => { const a0 = ang(i) - STEP / 2, a1 = a0 + STEP; wedge(.52, .68, a0, a1, col(n)); wedge(.685, .765, a0, a1, col(n));
      g.save(); g.translate(C + Math.sin(ang(i)) * .726 * U, C - Math.cos(ang(i)) * .726 * U); g.rotate(ang(i)); g.fillStyle = '#f7f1e2'; g.font = `700 ${U * .052}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n === 37 ? '00' : n, 0, U * .004); g.restore(); });
    g.strokeStyle = '#d8b060'; g.lineWidth = U * .006; for (const rr of [.68, .767]) { g.beginPath(); g.arc(C, C, rr * U, 0, TAU); g.stroke(); }
    grain(g, S, S, 6);
    const face = tex(c); const faceM = new THREE.MeshStandardMaterial({ map: face, roughness: .55, metalness: 0, envMapIntensity: .15 });
    const numRing = new THREE.Mesh(new THREE.RingGeometry(.68, .768, 380, 1), faceM); numRing.rotation.x = -Math.PI / 2; numRing.position.y = .03; scene.add(numRing);
    const pockets = new THREE.Mesh(new THREE.RingGeometry(.52, .68, 380, 1), faceM); pockets.rotation.x = -Math.PI / 2; pockets.position.y = -.02; pockets.receiveShadow = true; scene.add(pockets);
    for (const g2 of [numRing, pockets]) { const uv = g2.geometry.attributes.uv, p = g2.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + p.getX(i) / 2, .5 + p.getY(i) / 2); }
    // walls and frets between pockets
    const wall = (rad, y0, y1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, y1 - y0, 256, 1, true), chrome); m.position.y = (y0 + y1) / 2; scene.add(m); };
    wall(.68, -.02, .03); wall(.52, -.02, .02);
    for (let i = 0; i < 38; i++) { const a = ang(i) - STEP / 2, f = new THREE.Mesh(new THREE.BoxGeometry(.008, .045, .16), chrome); f.position.copy(at(.6, a, .004)); f.rotation.y = -a; f.castShadow = true; scene.add(f); }
    const cone = new THREE.Mesh(new THREE.LatheGeometry([V(.52, .02), V(.5, .03), V(.38, .06), V(.2, .085), V(.06, .1), V(0, .1)], 200), woodM); cone.castShadow = cone.receiveShadow = true; scene.add(cone);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.515, .008, 8, 200), gold); ring.rotation.x = Math.PI / 2; ring.position.y = .025; scene.add(ring);
    for (let i = 0; i < 5; i++) { const s2 = new THREE.Mesh(new THREE.SphereGeometry(.018, 20, 10), gold); s2.position.copy(at(.38, i * TAU / 5, .065)); scene.add(s2); }
    // turret: a spindle with four arms and ball finials
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.075, .09, .06, 48), gold); hub.position.y = .13; hub.castShadow = true; scene.add(hub);
    const top = new THREE.Mesh(new THREE.SphereGeometry(.04, 32, 16), gold); top.position.y = .2; scene.add(top);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, arm = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .26, 16), gold); arm.position.copy(at(.15, a, .15)); arm.rotation.set(0, -a, 0); arm.rotateX(Math.PI / 2); arm.castShadow = true; scene.add(arm);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(.03, 24, 12), gold); fin.position.copy(at(.3, a, .15)); fin.castShadow = true; scene.add(fin); }
  }
  // even light so the rotor looks right at any angle; the bowl gets a soft key light
  const key = new THREE.SpotLight('#fff1dc', part === 'bowl' ? 60 : 40, 0, .5, .9, 1.4); key.position.set(part === 'bowl' ? -1.2 : 0, 8, part === 'bowl' ? -1.6 : 0); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0004; key.shadow.radius = 4; scene.add(key);
  scene.add(new THREE.HemisphereLight('#fff6e8', '#1a1008', .18));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20); cam.up.set(0, 0, -1); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
  return snap(r, scene, cam);
}
/* ---------------- 2.0 menu backdrops ---------------- */
// gradient noise for terrain: repeatable, smooth, cheap
const NP = (() => { const p = new Uint8Array(512); const a = [...Array(256).keys()]; let s = 99; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) p[i] = a[i & 255]; return p; })();
function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y), f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const gr = (hh, dx, dy) => { const k = hh & 7; const u = k < 4 ? dx : dy, v = k < 4 ? dy : dx; return ((k & 1) ? -u : u) + ((k & 2) ? -2 * v : 2 * v); };
  const aa = NP[NP[X] + Y], ab = NP[NP[X] + Y + 1], ba = NP[NP[X + 1] + Y], bb = NP[NP[X + 1] + Y + 1], u = f(xf), v = f(yf);
  const l1 = gr(aa, xf, yf) + u * (gr(ba, xf - 1, yf) - gr(aa, xf, yf)), l2 = gr(ab, xf, yf - 1) + u * (gr(bb, xf - 1, yf - 1) - gr(ab, xf, yf - 1));
  return (l1 + v * (l2 - l1)) * .35;
}
function ridged(x, y, oct = 7) { let sum = 0, amp = .5, fr = 1, prev = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise2(x * fr, y * fr)); n *= n; sum += n * amp * prev; prev = Math.min(1, n * 1.6); fr *= 2.03; amp *= .5; } return sum; }
function fbm(x, y, oct = 5) { let s = 0, a = .5, f = 1; for (let i = 0; i < oct; i++) { s += noise2(x * f, y * f) * a; f *= 2; a *= .5; } return s; }
function nightSky(w, h, aurora = true) {
  const [c, g] = cv(w, h); let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#02040b'); gr.addColorStop(.45, '#07122a'); gr.addColorStop(.72, '#16305a'); gr.addColorStop(1, '#2b4a78'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 900; i++) { const x = rnd() * w, y = rnd() * h * .8, r = rnd() ** 6 * 2.2 + .35; g.globalAlpha = (.25 + rnd() * .75) * (1 - y / (h * .9)); g.fillStyle = rnd() < .15 ? '#ffe9c8' : rnd() < .2 ? '#c8d8ff' : '#fff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  // the Milky Way: a faint dusty band
  g.save(); g.globalCompositeOperation = 'lighter'; g.translate(w * .5, h * .2); g.rotate(-.42);
  for (let i = 0; i < 2600; i++) { const x = (rnd() - .5) * w * 1.6, y = (rnd() + rnd() + rnd() - 1.5) * h * .07 + fbm(x * .004, 3) * 60, r = 6 + rnd() * 30; const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, 'rgba(160,180,230,.045)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.restore();
  if (aurora) { // curtains of green fading to violet at the top
    g.save(); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(6px)';
    for (let i = 0; i < w; i += 2) { const t = i / w, base = h * (.3 + .06 * Math.sin(t * 5.2 + 1) + .03 * Math.sin(t * 13.7)), len = h * (.16 + .14 * (fbm(t * 6, 1.7) + .5)), a = Math.max(0, .5 + fbm(t * 9, 4.1) * 1.6) * Math.max(0, Math.sin(t * Math.PI * 1.1 + .1)) * .3;
      if (a <= 0) continue; const gg = g.createLinearGradient(0, base - len, 0, base); gg.addColorStop(0, 'rgba(140,60,200,0)'); gg.addColorStop(.45, `rgba(60,160,190,${a * .6})`); gg.addColorStop(.92, `rgba(70,255,170,${a})`); gg.addColorStop(1, 'rgba(70,255,170,0)'); g.fillStyle = gg; g.fillRect(i, base - len, 2.4, len); }
    g.restore(); }
  grain(g, w, h, 4); return c;
}
function terrain(size, seg, hfn, snowAt, off, o = {}) { // o: snow = [steep, flat] normal thresholds, rock = lightness boost
  const geo = new THREE.PlaneGeometry(size[0], size[1], seg[0], seg[1]); geo.rotateX(-Math.PI / 2); if (off) geo.translate(off[0], 0, off[1]); const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, hfn(P.getX(i), P.getZ(i)));
  geo.computeVertexNormals(); const N = geo.attributes.normal, col = new Float32Array(P.count * 3), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ny = N.getY(i), line = snowAt + fbm(x * .03, z * .03) * 10;
    const snow = THREE.MathUtils.smoothstep(ny, (o.snow || [.62])[0], (o.snow || [0, .86])[1]) * THREE.MathUtils.smoothstep(y, line - 5, line + 8);
    const rock = new THREE.Color().setHSL(.6, .14, .03 + (o.rock || 0) + Math.max(0, fbm(x * .2, z * .2)) * (.06 + (o.rock || 0))); c.setRGB(.82, .87, .97).lerp(rock, 1 - snow); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 })); m.castShadow = m.receiveShadow = true; return m;
}
// Rock and snow worked out per pixel in world space (no stretched texture on steep faces): layered rock, wind-packed snow on the ledges,
// both roughened by 3D noise; mist pools at the foot; o.trail = points whose neighbourhood is trodden snow.
function mountainMat(o) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .93, metalness: 0 }), T = o.trail || [];
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSc: { value: o.scale }, uSn: { value: new THREE.Vector2(...o.snow) }, uMi: { value: new THREE.Vector2(...o.mist) }, uMc: { value: new THREE.Color(o.mistCol) }, uMk: { value: o.mistK }, uTr: { value: T.length ? T : [new THREE.Vector3(1e6, 0, 0)] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uSc, uMk; uniform vec2 uSn, uMi; uniform vec3 uMc; uniform vec3 uTr[${Math.max(1, T.length)}];
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float rk(vec3 p){float s=0.,a=.5;vec3 q=p+vec3(n3(p*.5),n3(p*.5+9.),n3(p*.5+4.))*1.5;for(int i=0;i<5;i++){float n=1.-abs(2.*n3(q)-1.);s+=n*n*a;q=q*2.07+3.1;a*=.44;}return s;}
      float sf(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=n3(p)*a;p=p*2.3+1.7;a*=.5;}return s;}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 wn=normalize(vWN),p=vWP*uSc; float e=.045,r0=rk(p); vec3 gr=vec3(rk(p+vec3(e,0,0)),rk(p+vec3(0,e,0)),rk(p+vec3(0,0,e)))-r0; gr/=e;
        vec3 q=p*.8; float s0=sf(q); vec3 gs=(vec3(sf(q+vec3(e,0,0)),sf(q+vec3(0,e,0)),sf(q+vec3(0,0,e)))-s0)/e;
        vec3 rn=normalize(wn-.24*(gr-wn*dot(gr,wn))), sn=normalize(wn-.07*(gs-wn*dot(gs,wn)));
        float snow=smoothstep(uSn.x,uSn.y,rn.y*.42+wn.y*.58+(s0-.45)*.34);
        float td=1e9; for(int i=0;i<${Math.max(1, T.length)};i++) td=min(td,distance(vWP,uTr[i])); float tr=1.-smoothstep(.35,.95,td+ (s0-.45)*.6);
        vec3 rock=mix(vec3(.035,.042,.062),vec3(.17,.175,.2),smoothstep(.25,.95,r0))*(.75+.5*n3(vWP*uSc*vec3(.35,1.3,.35)));
        vec3 white=mix(vec3(.66,.75,.93),vec3(.95,.97,1.),s0);
        diffuseColor.rgb=mix(mix(rock,white,snow),vec3(.93,.87,.8),tr*.75); vec3 wf=normalize(mix(mix(rn,sn,snow),normalize(wn+vec3(0,.6,.3)),tr*.7)); normal=normalize((viewMatrix*vec4(wf,0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `float mz=(1.-smoothstep(uMi.x,uMi.y,vWP.y+sf(vWP*.045)*14.-7.))*uMk; outgoingLight=mix(outgoingLight,uMc*.34,mz);
      #include <opaque_fragment>`); };
  return m;
}
// The Altitude lodge (2.0 art pass): an alpine chalet on the summit. Stone plinth, dark timber planks, a deep snow-laden gable roof
// with eaves, a glazed gable full of warm light behind mullions, a balcony with railings, a stone chimney, and a lower wing.
// A craggy boulder: a subdivided icosahedron pushed in and out by noise, stretched, snow wherever it faces up.
function crag(sx, sy, sz, seed, rockL = .07) {
  const geo = new THREE.IcosahedronGeometry(1, 3), P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = ridged(v.x * 1.6 + seed, v.y * 1.6 + v.z * .9, 4) * .75 + fbm(v.x * 3 + seed, v.z * 3 + v.y, 3) * .22;
    v.multiplyScalar(.78 + n); v.y = v.y > .35 ? .35 + (v.y - .35) * .55 : v.y; P.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); } // flattened tops hold snow
  geo.computeVertexNormals(); const N = geo.attributes.normal, col = new Float32Array(P.count * 3), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const snow = THREE.MathUtils.smoothstep(N.getY(i), .5, .78); c.setHSL(.6, .14, rockL + Math.max(0, fbm(P.getX(i) * .8 + seed, P.getZ(i) * .8)) * .05).lerp(new THREE.Color(.82, .87, .97), snow); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, flatShading: true })); m.castShadow = m.receiveShadow = true; return m; // flat shading: fractured facets
}
function chalet() {
  const g = new THREE.Group(), add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const [pc, pg] = cv(512, 512); pg.fillStyle = '#2b1b11'; pg.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 32) { pg.fillStyle = `rgba(0,0,0,${.5 + rnd() * .2})`; pg.fillRect(0, y, 512, 3); for (let x = 0; x < 512; x += 4) { pg.fillStyle = `rgba(${rnd() < .5 ? '255,220,180' : '0,0,0'},${rnd() * .08})`; pg.fillRect(x, y + 3, 4, 29); } }
  const plank = tex(pc, true, 1); plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.repeat.set(2, 2);
  const [sc, sg] = cv(512, 512); sg.fillStyle = '#2a2c33'; sg.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 40) for (let x = (y / 40) % 2 * 30; x < 512; x += 60 + rnd() * 20) { const v = 70 + rnd() * 50; sg.fillStyle = `rgb(${v},${v + 2},${v + 8})`; sg.beginPath(); sg.roundRect(x + 3, y + 3, 50 + rnd() * 14, 34, 8); sg.fill(); }
  const stoneT = tex(sc, true, 1); stoneT.wrapS = stoneT.wrapT = THREE.RepeatWrapping; stoneT.repeat.set(3, 1);
  const wood = new THREE.MeshStandardMaterial({ map: plank, color: '#c9a98a', roughness: .82 }), dark = new THREE.MeshStandardMaterial({ color: '#0e0906', roughness: .7 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneT, roughness: .95 }), snowM = new THREE.MeshStandardMaterial({ color: '#e6eefc', roughness: .55 });
  const glow = new THREE.MeshStandardMaterial({ color: '#ffc677', emissive: '#ff9a36', emissiveIntensity: 2.6 }), deck = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: .8 });
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // main hall
  add(box(5.6, .7, 3.0), stone, 0, .35, 0); add(box(5.2, 1.6, 2.6), wood, 0, 1.5, 0);
  const W = 3.35, P = .62, slope = Math.hypot(W, W * Math.tan(P)), rh = W * Math.tan(P); // eaves 3.35 from the ridge, about 35°
  for (const sd of [-1, 1]) { const a = sd * P, cx = -sd * Math.cos(P) * slope / 2, cy = 2.3 + rh - Math.sin(P) * slope / 2;
    add(box(slope, .2, 3.6), dark, cx, cy, 0, 0, 0, a); // timber roof deck with fascia
    const nx = Math.sin(a) * -1, ny = Math.cos(a); add(box(slope - .05, .16, 3.5), snowM, cx + nx * .17 * -1 * 0 + (-Math.sin(a)) * .17, cy + ny * .17, 0, 0, 0, a); }
  // the glazed gable: a warm triangle behind dark mullions
  const tri = new THREE.Shape(); tri.moveTo(-2.55, 0); tri.lineTo(0, rh * 2.55 / W); tri.lineTo(2.55, 0); tri.closePath();
  add(new THREE.ShapeGeometry(tri), glow, 0, 2.3, 1.31); for (const x of [-1.7, -.85, 0, .85, 1.7]) { const ht = rh * (2.55 - Math.abs(x)) / W; add(box(.07, ht, .06), dark, x, 2.3 + ht / 2, 1.34); }
  add(box(5.2, .08, .08), dark, 0, 2.32, 1.34); add(box(3.4, .06, .06), dark, 0, 2.3 + rh * .45, 1.34);
  // tall windows on the hall, each with a cross mullion
  for (const x of [-1.9, -.95, .95, 1.9]) { add(box(.62, 1.05, .04), glow, x, 1.48, 1.31); add(box(.06, 1.05, .06), dark, x, 1.48, 1.34); add(box(.62, .06, .06), dark, x, 1.62, 1.34); add(box(.74, .08, .1), dark, x, .93, 1.35); }
  add(box(.9, 1.25, .04), glow, 0, 1.33, 1.31); add(box(.06, 1.25, .06), dark, 0, 1.33, 1.34); // the door, lit
  // balcony across the front
  add(box(5.8, .12, .9), deck, 0, 2.28, 1.75); for (let i = 0; i <= 12; i++) add(box(.05, .42, .05), dark, -2.85 + i * .475, 2.55, 2.17); add(box(5.8, .07, .08), dark, 0, 2.77, 2.17); add(box(5.8, .05, .9), snowM, 0, 2.36, 1.75);
  for (const x of [-2.7, 0, 2.7]) add(box(.12, 1.6, .12), dark, x, 1.5, 2.1);
  // chimney
  add(box(.5, 1.7, .5), stone, -1.5, 3.9, -.5); add(box(.66, .1, .66), dark, -1.5, 4.8, -.5); add(box(.6, .08, .6), snowM, -1.5, 4.88, -.5);
  // the lower wing to the right, with its own roof and a row of windows
  add(box(2.8, .6, 2.5), stone, 4.1, .3, -.1); add(box(2.6, 1.0, 2.3), wood, 4.1, 1.1, -.1);
  for (const sd of [-1, 1]) { const a = sd * .55; add(box(2.95, .14, 1.5), dark, 4.1, 1.9, -.1 + sd * .62, a, 0, 0); add(box(2.9, .12, 1.45), snowM, 4.1, 1.98, -.1 + sd * .62, a, 0, 0); }
  for (let i = 0; i < 3; i++) { const x = 3.3 + i * .8; add(box(.5, .55, .04), glow, x, 1.15, 1.06); add(box(.05, .55, .06), dark, x, 1.15, 1.09); add(box(.58, .07, .08), dark, x, .85, 1.1); }
  return g;
}
const SCENES = {
  // 2.0 menu backdrop: the Altitude lodge on a moonlit summit, peaks into the haze, an aurora overhead.
  async alpine(w, h, arg) {
    rng = 23; const { r, scene } = stage(w, h); r.toneMappingExposure = .95; scene.environmentIntensity = .02;
    const portrait = arg === 'P';
    scene.background = tex(nightSky(portrait ? 1400 : 2400, portrait ? 2400 : 1400));
    scene.fog = new THREE.FogExp2('#2c4a7e', .0034);
    const peak = (x, z, cx, cz, rad, hgt) => { const q = Math.hypot(x - cx, z - cz) / rad; return hgt * Math.exp(-q * 1.15) * (.72 + .55 * ridged(x * .05 + cx, z * .05, 5)); };
    const LX = portrait ? 8 : 30, LZ = portrait ? -75 : -62; // the lodge's summit
    const H0 = (x, z) => { const d = THREE.MathUtils.smoothstep(-z, 110, 270);
      const range = Math.pow(ridged(x * .0048 + 3, z * .0048 + 7, 8), 1.5) * (16 + 105 * d);
      return range * (.15 + .85 * d) + peak(x, z, LX, LZ, 15, 40) + peak(x, z, LX - 28, LZ + 6, 18, 18) + peak(x, z, -140, -380, 70, 70) + peak(x, z, 160, -420, 80, 60) - 12 + fbm(x * .05, z * .05) * 4; };
    const T0 = H0(LX, LZ) * .94, H = (x, z) => { const q = Math.hypot(x - LX, z - LZ); return q > 8 ? H0(x, z) : THREE.MathUtils.lerp(T0, Math.min(H0(x, z), T0 + 2), THREE.MathUtils.smoothstep(q, 4.5, 8)); };
    scene.add(terrain([1200, 1000], [700, 580], (x, z) => H(x, z) - 1.4 * (1 - THREE.MathUtils.smoothstep(Math.hypot(x - LX, z - LZ), 36, 41)), 30));
    // the summit: a detailed rock patch (crags, ledges holding snow) blended into the range; the lodge's pad stays flat
    const det = (x, z) => ridged(x * .07 + 11, z * .07 + 5, 5) * 7.5 + ridged(x * .2 + 3, z * .2, 4) * 2.6 + fbm(x * .8, z * .8, 4) * .7; // buttresses, crags, then grit
    const env = q => THREE.MathUtils.smoothstep(q, 6.5, 12) * (1 - THREE.MathUtils.smoothstep(q, 28, 40));
    const Hp = (x, z) => { const q = Math.hypot(x - LX, z - LZ); return H(x, z) + det(x, z) * env(q) - 3 * THREE.MathUtils.smoothstep(q, 40, 43); };
    scene.add(terrain([92, 92], [460, 460], Hp, 30, [LX, LZ], { snow: [.42, .7], rock: .03 }));
    // crags on the cliffs below the pad: boulders and stacked rock columns at heights all the way up the wall (each placed where the cliff
    // reaches its height, found by searching outward), so the smooth pillar becomes a real summit
    const wallAt = (a, y) => { let lo = 4, hi = 40; for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (H(LX + Math.cos(a) * m, LZ + Math.sin(a) * m) > y) lo = m; else hi = m; } return lo; };
    for (let k = 0; k < 170; k++) { const a = rnd() * TAU, col = rnd() < .55, sc = .7 + rnd() * 1.5, sy = sc * (col ? 1.6 + rnd() * 1.2 : .8 + rnd() * .5), y = Math.min(T0 - 1.2 - Math.pow(rnd(), 1.2) * 28, T0 - .45 - sy * .62), q = wallAt(a, y);
      const b = crag(sc * (col ? .7 : 1.1), sy, sc * (col ? .7 : 1), k * 7.3); b.position.set(LX + Math.cos(a) * (q - sc * .35), y, LZ + Math.sin(a) * (q - sc * .35)); b.rotation.set((rnd() - .5) * .25, rnd() * TAU, (rnd() - .5) * .25); scene.add(b); }
    for (let k = 0; k < 18; k++) { const a = k / 18 * TAU + rnd() * .25, q = wallAt(a, T0 - .3) - .2, sc = .45 + rnd() * .5;
      const b = crag(sc * 1.2, sc * .7, sc, 100 + k); b.position.set(LX + Math.cos(a) * q, T0 - .35 - rnd() * .3, LZ + Math.sin(a) * q); b.rotation.y = rnd() * TAU; scene.add(b); } // a few rocks on the pad's lip
    const lodge = chalet(), top = T0 + .3; lodge.position.set(LX, top - .35, LZ); lodge.rotation.y = portrait ? .25 : -.25; lodge.scale.setScalar(.98); scene.add(lodge);
    const glow = new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb14a', emissiveIntensity: 7 });
    const wl = new THREE.PointLight('#ffb35a', 90, 9, 1.6); wl.position.set(LX + Math.sin(lodge.rotation.y) * 3, top + 2.4, LZ + Math.cos(lodge.rotation.y) * 3); scene.add(wl); // window light on the snow
    const pl = new THREE.PointLight('#ffb35a', 260, 22, 1.8); pl.position.set(LX, top + 2.5, LZ + 4); scene.add(pl);
    for (let i = 1; i < 12; i++) { const x = LX - i * 1.6 + Math.sin(i * 1.3) * 1.5, z = LZ + i * 2.6; const b = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), glow); b.position.set(x, Math.max(H(x, z), Hp(x, z)) + .35, z); scene.add(b); }
    const moon = new THREE.DirectionalLight('#b9ccff', 2.6); moon.position.set(-160, 70, -40); moon.target.position.set(0, 0, -120); moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096);
    Object.assign(moon.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 1, far: 900 }); moon.shadow.bias = -.0008; scene.add(moon, moon.target);
    scene.add(new THREE.HemisphereLight('#36559a', '#04060b', .35));
    const cam = new THREE.PerspectiveCamera(portrait ? 58 : 40, w / h, .5, 1400);
    if (portrait) { cam.position.set(-6, top + 2, 0); cam.lookAt(LX - 4, top + 26, LZ - 120); } else { cam.position.set(-10, top + 4, 30); cam.lookAt(LX + 36, top + 15.8, LZ - 138); } // the lodge at about 57% across, 62% down: in the menu's open gap beside the Play button, the aurora still clear
    return finish(r, scene, cam, w, h);
  },
  // The menu world (3.1): one mountain with the lodge on its summit and a hut at every camp. arg = 'L|P:far|near|path'. Two layers from the
  // same camera (sky and range; the mountain on a clear background) so the menu can move them apart, and the trail projected to the picture.
  async summit(w, h, arg) {
    const [o, layer] = arg.split(':'), port = o === 'P', sm = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
    rng = 23; const { r, scene } = stage(w, h); r.toneMappingExposure = .82; scene.environmentIntensity = 0;
    const HT = 100, cam = new THREE.PerspectiveCamera(port ? 55.5 : 47, w / h, 1, 2600); cam.position.set(0, 50, 190); cam.lookAt(0, 50, 0); cam.setViewOffset(w, h, -.1 * w, 0, w, h); // the mountain stands 60% across cam.updateMatrixWorld();
    const lights = () => { const moon = new THREE.DirectionalLight('#c4d3ff', 2.7); moon.position.set(-150, 135, 95); moon.castShadow = true; moon.shadow.mapSize.set(8192, 8192); Object.assign(moon.shadow.camera, { left: -150, right: 150, top: 130, bottom: -120, near: 1, far: 520 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .25; scene.add(moon);
      scene.add(new THREE.HemisphereLight('#3f66bd', '#0a1226', .7)); const rim = new THREE.DirectionalLight('#58e0b0', .35); rim.position.set(120, 90, -120); scene.add(rim); };
    if (layer === 'far') {
      scene.background = tex(nightSky(port ? 1500 : 2400, port ? 2600 : 1400)); scene.fog = new THREE.FogExp2('#1f3a6c', .0019);
      const H = (x, z) => { const d = sm(-z, 180, 520); return Math.pow(ridged(x * .0036 + 3, z * .0036 + 7, 8), 1.45) * (30 + 215 * d) * (.55 + .45 * sm(Math.abs(x), 0, 260)) - 34; };
      const m = terrain([2600, 1100], [900, 420], H, 0, [0, -700]); m.material = mountainMat({ scale: .055, snow: [.4, .7], mist: [-30, 60], mistCol: '#4f74b8', mistK: .85 }); scene.add(m); lights(); r.render(scene, cam); return r.domElement.toDataURL('image/png'); }
    const H0 = (x, z) => { const q0 = Math.hypot(x, z), k0 = sm(q0, 3, 40), wx = x + fbm(x * .022, z * .022, 4) * 16 * k0, wz = z + fbm(x * .022 + 40, z * .022, 4) * 16 * k0, q = Math.hypot(wx, wz), a = Math.atan2(wz, wx);
      const ar = Math.pow(Math.abs(Math.cos(a * 1.5 + .35)), 4) * .42 + Math.pow(Math.abs(Math.cos(a * 2.5 + 1.9)), 8) * .24, d = q / (78 * (.72 + ar)); // arêtes run down from the summit with hollow faces between
      const body = HT * Math.pow(Math.max(0, 1 - d), 1.22), k = sm(q, 4, 34);
      return body + k * (ridged(x * .021 + 5, z * .021 + 2, 7) * 25 - 10) + sm(q, 5, 16) * (ridged(x * .075 + 1, z * .075 + 8, 5) * 4.6 - 1.9); };
    const T0 = 91, H = (x, z) => { const q = Math.hypot(x, z); return q > 15 ? H0(x, z) : lerp(T0, Math.min(H0(x, z), T0), sm(q, 7.5, 15)); };
    // the trail: switchbacks up the face towards the camera. For a point across and up, the front of the mountain is found by walking in from the camera.
    const front = (x, y) => { let z = 74; for (; z > -6; z -= .25) if (H(x, z) >= y) break; return z; };
    const N = 160, trail = []; for (let i = 0; i <= N; i++) { const f = i / N, y = lerp(17, T0 + .4, f), x = Math.sin(f * Math.PI * 3.6 + .25) * lerp(12.5, 4.5, f) * sm(f, -.05, .08) * (1 - sm(f, .93, 1) * .6); trail.push(new THREE.Vector3(x, y, Math.max(front(x, y), 4))); }
    if (layer === 'path') return JSON.stringify(trail.map(v => { const q = v.clone(); q.y += .5; q.project(cam); return [+((q.x + 1) / 2).toFixed(4), +((1 - q.y) / 2).toFixed(4)]; }));
    const geo = new THREE.PlaneGeometry(400, 250, 1300, 860); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 25); const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, H(P.getX(i), P.getZ(i))); geo.computeVertexNormals();
    const mt = new THREE.Mesh(geo, mountainMat({ scale: .34, snow: [.42, .68], mist: [-6, 26], mistCol: '#3d5fa0', mistK: .85, trail })); mt.castShadow = mt.receiveShadow = true; scene.add(mt); lights();
    const glowAt = (x, y, z, i, d) => { const l = new THREE.PointLight('#ffb257', i, d, 1.7); l.position.set(x, y, z); scene.add(l); };
    const lodge = chalet(); lodge.scale.setScalar(1.75); lodge.position.set(0, T0 - .3, -.6); lodge.rotation.y = -.3; scene.add(lodge); glowAt(-2, T0 + 5, 8, 900, 40); glowAt(3, T0 + 1.5, 9, 420, 26);
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + rnd() * .3, q = 8.2 + rnd() * 1.6, sc = .8 + rnd() * .9, b = crag(sc * 1.5, sc * .9, sc * 1.1, 100 + k, .1); const x = Math.cos(a) * q, z = Math.sin(a) * q; b.position.set(x, H(x, z) - sc * .55, z); b.rotation.y = rnd() * TAU; scene.add(b); }
    for (let c = 0; c < 4; c++) { const t = trail[Math.round(c / 4 * N)], sd = t.x > 0 ? 1 : -1, x = t.x + sd * 4.6, y = t.y - .4, z = Math.max(front(x, y), 4), hut = chalet(); hut.scale.setScalar(.72); hut.position.set(x, y - .3, z + .4); hut.rotation.y = -sd * .35; scene.add(hut);
      for (let k = 0; k < 6; k++) { const b = crag(1 + rnd() * .8, .8 + rnd() * .5, .9 + rnd() * .5, 40 + c * 9 + k); b.position.set(x - 2.6 + k * 1.05, y - .75 - rnd() * .4, z + 1.2 + rnd() * .8); b.rotation.y = rnd() * TAU; scene.add(b); }
      glowAt(x, y + 1.6, z + 4, 95, 15); }
    r.render(scene, cam); return r.domElement.toDataURL('image/png');
  },
  // Lobby and launcher banner: the wheel, a blackjack and chips under a warm lamp.
  async hero(w, h, wide) {
    rng = 7; const { r, scene } = stage(w, h);
    scene.add(felt('#0a5a31', 80, null, 6));
    const wl = wheel(); wl.position.set(5.2, .3, -1.2); wl.rotation.y = .3; wl.userData.dropBall(9, .6); scene.add(wl);
    const c1 = await card(C('A', 's')); c1.position.set(-1.4, .02, 1.2); c1.rotation.z = .22; scene.add(c1);
    const c2 = await card(C('K', 'h')); c2.position.set(-.4, .03, 1.0); c2.rotation.z = -.08; scene.add(c2);
    const c3 = await card(null); c3.position.set(-3.6, .02, -1.4); c3.rotation.z = .5; scene.add(c3);
    scene.add(stack([100, 100, 100, 100, 100, 100, 100], 1.9, 1.6), stack([25, 25, 25, 25, 25, 25, 25, 25, 25, 25], 2.3, -.4), stack([5, 5, 5, 5, 5, 5], .6, -1.9), stack([500, 500, 500, 500], 3.3, 2.6), stack([1000, 1000, 1000], -2.6, 2.8));
    const loose = chip(25); loose.position.set(1.0, .17, 2.9); loose.rotation.set(.05, 1, .02); scene.add(loose);
    lamp(scene, 1, 14, 6, 1, 0, 950, .5); lamp(scene, -8, 10, -6, 0, 0, 120, .8, '#ffd9a0');
    scene.add(new THREE.HemisphereLight('#ffe9c9', '#06130b', .06));
    const cam = new THREE.PerspectiveCamera(wide ? 24 : 30, w / h, .1, 200); if (wide) { cam.position.set(-9.6, 8.6, 13.2); cam.lookAt(-6.2, 0, .8); } else { cam.position.set(-5.6, 8.2, 11.8); cam.lookAt(-2.6, 0, .6); }
    return finish(r, scene, cam, w, h, 12.6, .00022);
  },
  async bj(w, h) {
    rng = 11; const { r, scene } = stage(w, h);
    scene.add(felt('#0b5c32', 34, (g, W, H) => { arcText(g, 'BLACKJACK PAYS 3 TO 2', W / 2, H * .1, W * .36, W * .03, '#e9cf86', Math.PI / 2, 1.05); arcText(g, 'Dealer must draw to 16 and stand on all 17s', W / 2, H * .1, W * .3, W * .017, '#e9cf86', Math.PI / 2, 1.15); g.strokeStyle = '#e9cf86'; g.lineWidth = W * .003; g.beginPath(); g.arc(W / 2, H * .64, W * .055, 0, TAU); g.stroke(); }));
    const rl = rail(17, Math.PI * .9); rl.position.set(0, 0, -6); rl.rotation.y = Math.PI; scene.add(rl);
    const a = await card(C('A', 's')); a.position.set(-.9, .02, 2.2); a.rotation.z = .12; scene.add(a);
    const k = await card(C('K', 'd')); k.position.set(.1, .03, 2.0); k.rotation.z = -.06; scene.add(k);
    const d1 = await card(C('T', 'c')); d1.position.set(-.6, .02, -3.6); scene.add(d1); const d2 = await card(null); d2.position.set(.5, .02, -3.5); d2.rotation.z = .03; scene.add(d2);
    scene.add(stack([25, 25, 5, 5], 0, 4.55)); scene.add(stack([100, 100, 100, 25, 25, 25, 25], 4.6, 4.2), stack([5, 5, 5, 5, 5, 5, 5, 5], 5.9, 3.0), stack([1, 1, 1, 1, 1], -4.5, 4.4));
    lamp(scene, 0, 16, 7, 0, 1, 900, .42); scene.add(new THREE.HemisphereLight('#ffe9c9', '#04110a', .06));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(0, 9.5, 12.5); cam.lookAt(0, 0, .6);
    return finish(r, scene, cam, w, h, 12.6, .00018);
  },
  async uth(w, h) {
    rng = 23; const { r, scene } = stage(w, h);
    scene.add(felt('#143c82', 34, (g, W, H) => { arcText(g, 'ULTIMATE TEXAS HOLD’EM', W / 2, H * .12, W * .35, W * .028, '#e9cf86', Math.PI / 2, .95); }));
    const board = [C('T', 'h'), C('J', 'h'), C('Q', 'h'), C('K', 'h'), C('A', 'h')];
    for (let i = 0; i < 5; i++) { const c = await card(board[i]); c.position.set(-4.8 + i * 2.4, .02 + i * .001, -1.2); c.rotation.z = (rnd() - .5) * .04; scene.add(c); }
    const h1 = await card(C('A', 's')); h1.position.set(-.7, .03, 2.8); h1.rotation.z = .1; scene.add(h1); const h2 = await card(C('A', 'c')); h2.position.set(.4, .04, 2.7); h2.rotation.z = -.08; scene.add(h2);
    scene.add(stack([25, 25, 25], -2.4, 4.4), stack([25, 25, 25], 2.4, 4.4), stack([100, 100, 100, 100, 25], 4.9, 3.4), stack([500, 500], -5.2, 3.6));
    lamp(scene, 0, 16, 6, 0, .5, 900, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#040a1a', .06));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(0, 10, 11.5); cam.lookAt(0, 0, .6);
    return finish(r, scene, cam, w, h, 12.8, .00018);
  },
  async rou(w, h) {
    rng = 31; const { r, scene } = stage(w, h);
    scene.add(felt('#0a5a31', 60, null, 5));
    const wl = wheel(); wl.position.set(0, .3, 0); wl.userData.dropBall(9, .9); scene.add(wl);
    scene.add(stack([25, 25, 25, 25, 25, 25], 3.4, 1.8), stack([5, 5, 5, 5], 3.9, -.6), stack([100, 100, 100], -3.6, 2.2));
    lamp(scene, 1.5, 13, 4, 0, 0, 800, .42); scene.add(new THREE.HemisphereLight('#ffe9c9', '#04110a', .06));
    const cam = new THREE.PerspectiveCamera(30, w / h, .1, 200); cam.position.set(0, 6.8, 7.4); cam.lookAt(0, 0, .2);
    return finish(r, scene, cam, w, h, 9.6, .00016);
  },
  async craps(w, h) {
    rng = 41; const { r, scene } = stage(w, h);
    // canvas y → table z: z = (y/H - .5) * 34, so the print sits between z -6 and z +3
    scene.add(felt('#0b5f33', 34, (g, W, H) => {
      const Y = z => (z / 34 + .5) * H, X = x => (x / 34 + .5) * W;
      g.strokeStyle = '#f3ecd6'; g.fillStyle = '#f3ecd6'; g.lineWidth = W * .0035; g.textAlign = 'center'; g.textBaseline = 'middle';
      [4, 5, 6, 8, 9, 10].forEach((n, i) => { const x0 = X(-8 + i * 2.67); g.strokeRect(x0, Y(-6.4), X(2.67) - X(0), Y(-3.6) - Y(-6.4)); g.font = `700 ${W * (n === 6 || n === 9 ? .03 : .04)}px Cinzel, serif`; g.fillText(n === 6 ? 'SIX' : n === 9 ? 'NINE' : n, x0 + (X(2.67) - X(0)) / 2, Y(-4.9)); });
      g.strokeRect(X(-8), Y(-3.3), X(16) - X(0), Y(-.3) - Y(-3.3)); g.font = `700 ${W * .03}px Cinzel, serif`; g.fillText('FIELD', X(-5), Y(-2.65));
      g.font = `700 ${W * .026}px Cinzel, serif`; [2, 3, 4, 9, 10, 11, 12].forEach((n, i) => { const x = X(-6.3 + i * 2.1); g.fillText(n, x, Y(-1.35)); if (n === 2 || n === 12) { g.beginPath(); g.arc(x, Y(-1.35), W * .022, 0, TAU); g.stroke(); } });
      g.strokeRect(X(-8), Y(0), X(16) - X(0), Y(2.6) - Y(0)); g.font = `700 ${W * .045}px Cinzel, serif`; g.fillText('PASS LINE', X(-1.5), Y(1.3));
    }));
    const d1 = dieUp(die(), 6, .6); d1.position.set(1.1, .5, -2.35); scene.add(d1);
    const d2 = dieUp(die(), 1, -.5); d2.position.set(2.6, .5, -1.8); scene.add(d2);
    const pk = puck(true); pk.position.set(-1.32, .16, -5.7); scene.add(pk);
    scene.add(stack([25, 25, 25], 3.6, 1.3), stack([100, 100, 25, 25, 25], 5.2, 1.4), stack([5, 5, 5, 5, 5, 5], 1.35, -4.4), stack([100, 100, 100, 100], 6.6, 4.8), stack([25, 25, 25, 25, 25, 25], -6.2, 4.6));
    lamp(scene, 0, 16, 6, 0, -.5, 900, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#04110a', .06));
    const cam = new THREE.PerspectiveCamera(34, w / h, .1, 200); cam.position.set(0, 10.5, 10.5); cam.lookAt(0, 0, -.8);
    return finish(r, scene, cam, w, h, 12.6, .0002);
  },
  async bac(w, h) {
    rng = 43; const { r, scene } = stage(w, h);
    scene.add(felt('#6e1424', 34, (g, W, H) => { arcText(g, 'BANKER PAYS 19 TO 20', W / 2, H * .1, W * .3, W * .024, '#e9cf86', Math.PI / 2, .9); arcText(g, 'TIE PAYS 8 TO 1', W / 2, H * .1, W * .245, W * .02, '#e9cf86', Math.PI / 2, .7);
      g.fillStyle = '#e9cf86'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${W * .026}px Cinzel, serif`; g.fillText('PLAYER', W * .405, H * .448); g.fillText('BANKER', W * .595, H * .448); }));
    const pl = [C('K', 's'), C('9', 'h')], bk = [C('7', 'd'), C('Q', 'c')];
    for (let i = 0; i < 2; i++) { const c = await card(pl[i]); c.position.set(-4.3 + i * 2.2, .02 + i * .001, .6); c.rotation.z = (rnd() - .5) * .05; scene.add(c); }
    for (let i = 0; i < 2; i++) { const c = await card(bk[i]); c.position.set(2.1 + i * 2.2, .02 + i * .001, .6); c.rotation.z = (rnd() - .5) * .05; scene.add(c); }
    scene.add(stack([100, 100, 100, 100, 25], -3.2, 3.9), stack([500, 500, 500], 3.3, 4.1), stack([1000, 1000], 6.4, 2.4), stack([25, 25, 25, 25], -6.6, 2.6));
    lamp(scene, 0, 16, 6, 0, .5, 900, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#1a0408', .06));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(0, 10, 11.5); cam.lookAt(0, 0, .2);
    return finish(r, scene, cam, w, h, 12.6, .00018);
  },
  async tcp(w, h) {
    rng = 47; const { r, scene } = stage(w, h);
    scene.add(felt('#2b1f6e', 34, (g, W, H) => { arcText(g, 'THREE CARD POKER', W / 2, H * .1, W * .32, W * .028, '#e9cf86', Math.PI / 2, .9); arcText(g, 'DEALER PLAYS WITH QUEEN HIGH OR BETTER', W / 2, H * .1, W * .365, W * .014, '#e9cf86', Math.PI / 2, 1.0);
      g.strokeStyle = '#e9cf86'; g.lineWidth = W * .003; g.fillStyle = '#e9cf86'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${W * .011}px Cinzel, serif`;
      [['PAIR PLUS', 2.7], ['ANTE', 4.4], ['PLAY', 6.1]].forEach(([t, z]) => { const y = (z / 34 + .5) * H; g.beginPath(); g.arc(W / 2, y, W * .023, 0, TAU); g.stroke(); g.fillText(t, W / 2, y); }); }));
    const hand = [C('Q', 'h'), C('K', 'h'), C('A', 'h')];
    for (let i = 0; i < 3; i++) { const c = await card(hand[i]); c.position.set(-1.5 + i * 1.5, .02 + i * .002, .5 - Math.abs(i - 1) * .12); c.rotation.z = (1 - i) * .14; scene.add(c); }
    for (let i = 0; i < 3; i++) { const c = await card(null); c.position.set(-2.3 + i * 2.3, .02, -6.6); c.rotation.z = (rnd() - .5) * .05; scene.add(c); }
    scene.add(stack([25, 25, 25], 0, 4.4), stack([5, 5], .05, 2.7), stack([100, 100, 100, 100], 5.4, 3.6), stack([25, 25, 25, 25, 25], -5.4, 3.4));
    lamp(scene, 0, 16, 6, 0, .5, 900, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#06041a', .06));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(0, 10.5, 11); cam.lookAt(0, 0, .2);
    return finish(r, scene, cam, w, h, 12.6, .00018);
  },
  // One die face seen straight down, for the 3D dice on the craps table (each face of a CSS cube).
  async dieface(w, h, v) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .72; scene.environmentIntensity = .05;
    const d = dieUp(die(), v); scene.add(d);
    lamp(scene, -5, 11, 7, 0, 0, 230, .45); scene.add(new THREE.HemisphereLight('#fff3e0', '#331', .22));
    const cam = new THREE.OrthographicCamera(-.5, .5, .5, -.5, .1, 50); cam.position.set(0, 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  async puck(w, h, on) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .9;
    const p = puck(on === 'on'); scene.add(p);
    lamp(scene, -3, 12, 5, 0, 0, 500, .5); scene.add(new THREE.HemisphereLight('#fff3e0', '#222', .45));
    const cam = new THREE.OrthographicCamera(-1.08, 1.08, 1.08, -1.08, .1, 50); cam.position.set(0, 10, 2.2); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  // The dealer's chip rack: ten tubes of chips lying on edge, seen from the player's side.
  async tray(w, h) {
    rng = 5; const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .8;
    const cols = [1, 5, 5, 25, 25, 25, 100, 100, 500, 1000], tw = 2.18, L = 4.6, X = (cols.length * tw) / 2;
    const plastic = new THREE.MeshPhysicalMaterial({ color: '#17171a', roughness: .3, clearcoat: .9, clearcoatRoughness: .2 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(cols.length * tw + .5, .5, L + .5), plastic); base.position.y = -1.05; base.receiveShadow = true; scene.add(base);
    for (let i = 0; i <= cols.length; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.2, L + .5), plastic); d.position.set(-X + i * tw, -.5, 0); d.castShadow = d.receiveShadow = true; scene.add(d); }
    cols.forEach((v, i) => { const n = Math.floor(L / (CH * 1.01)) - (rnd() < .5 ? 0 : Math.floor(rnd() * 3));
      for (let k = 0; k < n; k++) { const c = chip(v); c.rotation.set(Math.PI / 2, rnd() * TAU, (rnd() - .5) * .03); c.position.set(-X + (i + .5) * tw, -.15, L / 2 - CH / 2 - k * CH * 1.01); scene.add(c); } });
    lamp(scene, 0, 16, 9, 0, 0, 700, .6); scene.add(new THREE.HemisphereLight('#fff3e0', '#222', .25));
    const aspect = w / h, hw = X + .4, cam = new THREE.OrthographicCamera(-hw, hw, hw / aspect, -hw / aspect, .1, 80);
    cam.position.set(0, 14, 5.2); cam.lookAt(0, -.4, -.1); return snap(r, scene, cam);
  },
  // The room around each stakes level, out of focus behind the table: lamps, slot lights and carpet.
  async room(w, h, tier) {
    if (/^s\d+$/.test(tier)) return stageRoom(w, h, tier);
    const P = {
      low: { bg: ['#2a0f0c', '#0b0505'], lights: ['#ffb35a', '#ff6a3a', '#ffd27a', '#ff4d6d', '#5aa0ff'], n: 70, carpet: ['#4a1210', '#7a5a1a', '#1a3a5a'] },
      main: { bg: ['#0c1a2a', '#04070d'], lights: ['#ffd38a', '#8ac8ff', '#ffe7b0', '#58d0c0'], n: 60, carpet: ['#0d2240', '#a07a2a', '#5a1020'] },
      high: { bg: ['#24140a', '#060302'], lights: ['#ffcf8a', '#ffb060', '#ffe2b0'], n: 40, carpet: ['#2a1608', '#6a4a1a', '#120804'], panels: true },
      salon: { bg: ['#141210', '#030303'], lights: ['#fff1c8', '#f3d27a', '#ffe9b0'], n: 34, carpet: ['#0c0c0c', '#6a5420', '#1a1a1a'], chandelier: true, panels: true },
      pres: { bg: ['#14101c', '#020203'], lights: ['#fff6dc', '#f3d27a', '#e9ecff', '#ffe2a8'], n: 26, carpet: ['#050505', '#8a6a22', '#100c08'], chandelier: true, panels: true },
    }[tier];
    rng = { low: 3, main: 5, high: 9, salon: 13, pres: 17 }[tier];
    const [c, g] = cv(w, h);
    let gr = g.createRadialGradient(w / 2, h * .35, 0, w / 2, h * .4, w * .75); gr.addColorStop(0, P.bg[0]); gr.addColorStop(1, P.bg[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (P.panels) { for (let x = 0; x < w; x += w / 9) { g.fillStyle = 'rgba(255,220,160,.035)'; g.fillRect(x + 8, h * .05, w / 9 - 16, h * .55); g.strokeStyle = 'rgba(255,220,160,.08)'; g.lineWidth = 3; g.strokeRect(x + 18, h * .08, w / 9 - 36, h * .49); } }
    // carpet: a busy casino pattern, blurred by distance
    g.save(); g.filter = 'blur(5px)'; const cy = h * .62;
    for (let y = cy; y < h; y += 46) for (let x = -40; x < w + 40; x += 46) { const k = ((x / 46 | 0) + (y / 46 | 0)) % 3; g.fillStyle = P.carpet[k]; g.globalAlpha = .55; g.beginPath(); g.ellipse(x, y, 20, 13, (k - 1) * .6, 0, TAU); g.fill(); g.fillStyle = P.carpet[(k + 1) % 3]; g.globalAlpha = .4; g.fillRect(x + 18, y - 3, 10, 6); }
    g.restore(); g.globalAlpha = 1;
    gr = g.createLinearGradient(0, cy - 220, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.38, 'rgba(0,0,0,.82)'); gr.addColorStop(.6, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = gr; g.fillRect(0, cy - 220, w, h);
    // bokeh: out-of-focus lights, bigger and softer the closer they are
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < P.n; i++) { const x = rnd() * w, y = h * (.04 + rnd() * .55), r0 = 8 + rnd() ** 2 * 70, col = pick(P.lights), a = .05 + rnd() * .16;
      const b = g.createRadialGradient(x, y, 0, x, y, r0); b.addColorStop(0, col); b.addColorStop(.7, col); b.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = b; g.beginPath(); g.arc(x, y, r0, 0, TAU); g.fill();
      g.globalAlpha = a * .6; g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r0 * .92, 0, TAU); g.stroke(); }
    if (P.chandelier) for (let i = 0; i < 60; i++) { const a = rnd() * TAU, rr = rnd() * w * .14, x = w / 2 + Math.cos(a) * rr, y = h * .08 + Math.sin(a) * rr * .35, r0 = 3 + rnd() * 14; g.globalAlpha = .25 + rnd() * .4; g.fillStyle = '#fff2cc'; g.beginPath(); g.arc(x, y, r0, 0, TAU); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    gr = g.createRadialGradient(w / 2, h * .45, w * .2, w / 2, h * .5, w * .8); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    grain(g, w, h, 6); return c.toDataURL('image/png');
  },
  // The roulette wheel for the game, seen straight down, in two layers: the fixed bowl and the spinning rotor.
  // Units match the game's wheel drawing (radius 1 = 100): pocket i is centred i*360/38 degrees clockwise from the top,
  // pockets span r .52-.68 (the ball rests at .61), the ball track is around .85.
  async wheelBowl(w, h) { return topWheel(w, h, 'bowl'); },
  async wheelRotor(w, h) { return topWheel(w, h, 'rotor'); },
  // A chip seen at the table's angle (55 degrees up), so a stack of them reads as a real stack.
  async chipview(w, h, v) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .78; scene.environmentIntensity = .08;
    const c = chip(+v); c.rotation.y = .35; scene.add(c); scene.environmentIntensity = .08; lamp(scene, -3, 12, 6, 0, 0, 230, .5); scene.add(new THREE.HemisphereLight('#fff6e6', '#2a2a2a', .14));
    const el = 55 * Math.PI / 180, hw = 1.06, hh = hw * h / w, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, .1, 50);
    cam.position.set(0, Math.sin(el) * 10, Math.cos(el) * 10); cam.lookAt(0, 0, 0);
    const off = (CH / 2) * Math.cos(el) / 2; cam.position.y -= 0; cam.translateY(-off * 0); return snap(r, scene, cam);
  },
  // The discard holder: smoked acrylic walls with a brass top edge around a black well, seen from above like the shoe.
  async discard(w, h) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .95; scene.environmentIntensity = .9;
    const acryl = new THREE.MeshPhysicalMaterial({ color: '#2a2b31', roughness: .08, metalness: .1, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .82 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d2ac62', metalness: 1, roughness: .22 });
    const W = 2.6, D = 3.0, H = .55, t = .14;
    const base = new THREE.Mesh(new THREE.BoxGeometry(W, .1, D), new THREE.MeshPhysicalMaterial({ color: '#101013', roughness: .3, clearcoat: .8 })); base.position.y = .05; base.castShadow = true; scene.add(base);
    for (const [x, z, sx, sz] of [[0, -D / 2 + t / 2, W, t], [0, D / 2 - t / 2, W, t], [-W / 2 + t / 2, 0, t, D], [W / 2 - t / 2, 0, t, D]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, H, sz), acryl); m.position.set(x, H / 2 + .1, z); m.castShadow = true; scene.add(m);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(sx + .004, .035, sz + .004), brass); rim.position.set(x, H + .118, z); scene.add(rim);
    }
    const well = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * t, D - 2 * t), new THREE.MeshStandardMaterial({ color: '#060607', roughness: 1 })); well.rotation.x = -Math.PI / 2; well.position.y = .101; scene.add(well);
    lamp(scene, -2, 10, 4, 0, 0, 420, .5); scene.add(new THREE.HemisphereLight('#fff6e6', '#202020', .25));
    const hw = W / 2 + .12, hh = hw * h / w, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, .1, 50); cam.position.set(0, 10, 2.2); cam.lookAt(0, .2, 0);
    return snap(r, scene, cam);
  },
  // The continuous shuffler: a dark machine with a card well, a brushed top and a green status light.
  async shuffler(w, h) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .9; scene.environmentIntensity = .6;
    const body = new THREE.MeshPhysicalMaterial({ color: '#141519', roughness: .3, metalness: .25, clearcoat: .8, clearcoatRoughness: .2 });
    const top = new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: .35, metalness: .85 });
    const shape = new THREE.Shape(), W = 3.2, D = 2.2, rr = .3; shape.moveTo(-W / 2 + rr, -D / 2); shape.lineTo(W / 2 - rr, -D / 2); shape.quadraticCurveTo(W / 2, -D / 2, W / 2, -D / 2 + rr); shape.lineTo(W / 2, D / 2 - rr); shape.quadraticCurveTo(W / 2, D / 2, W / 2 - rr, D / 2); shape.lineTo(-W / 2 + rr, D / 2); shape.quadraticCurveTo(-W / 2, D / 2, -W / 2, D / 2 - rr); shape.lineTo(-W / 2, -D / 2 + rr); shape.quadraticCurveTo(-W / 2, -D / 2, -W / 2 + rr, -D / 2);
    const box = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .9, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4 }), body); box.rotation.x = -Math.PI / 2; box.castShadow = true; scene.add(box);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(W - .5, .04, D - .7), top); plate.position.set(0, .98, -.12); scene.add(plate);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(1.9, .06, .32), new THREE.MeshStandardMaterial({ color: '#050506', roughness: 1 })); slot.position.set(0, 1.0, -.35); scene.add(slot);
    const led = new THREE.Mesh(new THREE.SphereGeometry(.07, 24, 12), new THREE.MeshBasicMaterial({ color: '#36e37a' })); led.position.set(-1.25, .98, .78); scene.add(led);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .05, 32), top); btn.position.set(1.2, .98, .78); scene.add(btn);
    lamp(scene, -2, 10, 5, 0, 0, 360, .5); scene.add(new THREE.HemisphereLight('#fff6e6', '#202020', .2));
    const hw = W / 2 + .25, hh = hw * h / w, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, .1, 50); cam.position.set(0, 7.5, 7.5); cam.lookAt(0, .45, 0);
    return snap(r, scene, cam);
  },
  // A casino button-deck button seen from above: a glossy domed cap in a brushed brass bezel (1.14 action buttons).
  async button(w, h, col) {
    const COL = { green: '#14864a', red: '#b8241f', gold: '#e2a222', blue: '#2563c4', slate: '#4a4038', teal: '#13827c', ivory: '#f1e3bd', violet: '#6b3fc4' }[col] || '#4a4038';
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .62; scene.environmentIntensity = .16;
    const brass = new THREE.MeshPhysicalMaterial({ color: '#c9a04a', metalness: 1, roughness: .28, clearcoat: .4 });
    const dark = new THREE.MeshStandardMaterial({ color: '#0d0907', roughness: .8 });
    // bezel: a lathed brass ring with a bevelled lip, sitting in a dark well
    const prof = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; prof.push(new THREE.Vector2(1.0 + Math.cos(a) * .11 + .02, Math.sin(a) * .14)); }
    const bez = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), brass); bez.castShadow = bez.receiveShadow = true; scene.add(bez);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.01, 1.01, .02, 128), dark); well.position.y = .005; scene.add(well);
    // the cap: a flattened dome of glossy coloured resin with a soft inner ring
    const capM = new THREE.MeshPhysicalMaterial({ color: COL, roughness: .32, clearcoat: 1, clearcoatRoughness: .05, specularIntensity: .5 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.97, 128, 64, 0, TAU, 0, Math.PI / 2), capM); cap.scale.y = .3; cap.position.y = .03; cap.castShadow = true; scene.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.78, .012, 16, 160), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .18, roughness: .3 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .245; scene.add(ring);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: .45 })); sh.rotation.x = -Math.PI / 2; sh.position.y = -.01; sh.receiveShadow = true; scene.add(sh);
    lamp(scene, -2.2, 9, 3.2, 0, 0, 150, .5, '#fff4e0'); lamp(scene, 4, 6, -3, 0, 0, 22, .6, '#cfe3ff'); scene.add(new THREE.HemisphereLight('#fff6e6', '#1a1410', .12));
    const cam = new THREE.OrthographicCamera(-1.24, 1.24, 1.24, -1.24, .1, 50); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  // Main menu banners: one seat under its own lamp (single player) and a busy table (multiplayer).
  async modesolo(w, h) {
    rng = 21; const { r, scene } = stage(w, h);
    scene.add(felt('#0a5530', 60, null, 6));
    const rl = rail(17, Math.PI * .9, '#24110a'); rl.position.set(0, 0, -5.2); rl.rotation.y = Math.PI; scene.add(rl);
    const a = await card(C('A', 's')); a.position.set(-.75, .02, .4); a.rotation.z = .1; scene.add(a);
    const k = await card(C('K', 's')); k.position.set(.35, .03, .25); k.rotation.z = -.07; scene.add(k);
    const d1 = await card(C('6', 'h')); d1.position.set(-.5, .02, -4.2); scene.add(d1); const d2 = await card(null); d2.position.set(.6, .02, -4.1); d2.rotation.z = .03; scene.add(d2);
    scene.add(stack([100, 25, 25], -.1, 3.0)); scene.add(stack([500, 500, 500, 100, 100, 100, 100], 4.4, 3.4), stack([25, 25, 25, 25, 25, 25, 25, 25], 5.6, 2.4), stack([5, 5, 5, 5, 5, 5], 5.0, 4.6));
    lamp(scene, 0, 14, 5, .6, 1, 1150, .34); scene.add(new THREE.HemisphereLight('#ffe9c9', '#020604', .025));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(-3.2, 10.2, 12.4); cam.lookAt(1.2, 0, .8);
    return finish(r, scene, cam, w, h, 13.4, .00022);
  },
  async modemulti(w, h) {
    rng = 33; const { r, scene } = stage(w, h);
    scene.add(felt('#0a5530', 70, null, 6));
    const rl = rail(17, Math.PI * .9, '#24110a'); rl.position.set(0, 0, -6); rl.rotation.y = Math.PI; scene.add(rl);
    const spots = [[-7.2, 2.0, .5], [-3.7, 3.7, .25], [0, 4.3, 0], [3.7, 3.7, -.25], [7.2, 2.0, -.5]];
    const hands = [['Q', 'h', '9', 'c'], ['A', 'd', '7', 's'], ['T', 's', 'T', 'h'], ['5', 'c', '6', 'd'], ['K', 'c', 'J', 'd']];
    const bets = [[25, 25, 25], [100, 100], [500, 100, 100, 25], [5, 5, 5, 5, 5], [1000, 500]];
    for (let i = 0; i < 5; i++) {
      const [x, z, rot] = spots[i];
      const c1 = await card(C(hands[i][0], hands[i][1])); c1.position.set(x - .45, .02, z - 1.9); c1.rotation.z = rot + .08; scene.add(c1);
      const c2 = await card(C(hands[i][2], hands[i][3])); c2.position.set(x + .35, .03, z - 2.05); c2.rotation.z = rot - .06; scene.add(c2);
      scene.add(stack(bets[i], x, z));
    }
    const d1 = await card(C('7', 'd')); d1.position.set(-.6, .02, -3.2); scene.add(d1); const d2 = await card(null); d2.position.set(.5, .02, -3.1); d2.rotation.z = .03; scene.add(d2);
    lamp(scene, -4, 15, 6, -2, 1, 700, .45); lamp(scene, 5, 15, 6, 3, 1, 600, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#04110a', .05));
    const cam = new THREE.PerspectiveCamera(34, w / h, .1, 200); cam.position.set(0, 11.5, 13.5); cam.lookAt(0, 0, .2);
    return finish(r, scene, cam, w, h, 15.6, .00018);
  },
  // A single chip seen from above, for the bets on the felt.
  async chiptop(w, h, v) {
    const { r, scene } = stage(w, h); scene.background = null;
    const c = chip(+v); scene.add(c); r.toneMappingExposure = .72; scene.environmentIntensity = .05; scene.userData.foilK = .38; lamp(scene, -3, 12, 4, 0, 0, 190, .5); scene.add(new THREE.HemisphereLight('#fff6e6', '#2a2a2a', .12));
    const cam = new THREE.OrthographicCamera(-1.06, 1.06, 1.06, -1.06, .1, 50); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
};
/* ---------------- slot machines (1.16): symbols, orbs, pots and backdrops ----------------
   Symbol shapes are extruded from art/slotart.json (game-icons.net silhouettes, CC BY 3.0, and the casino's own
   fonts), then lit like the rest of the casino's props. */
let SLA = null;
const P = (c, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: c, roughness: .26, clearcoat: 1, clearcoatRoughness: .08 }, o));
const GOLD = () => new THREE.MeshPhysicalMaterial({ color: '#f2c45a', metalness: 1, roughness: .2, clearcoat: .6, clearcoatRoughness: .1 });
const CHROME = () => new THREE.MeshPhysicalMaterial({ color: '#dfe6ee', metalness: 1, roughness: .12, clearcoat: .8 });
const GLOW = (c, i = 1.4) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .4 });
function shapesFromPaths(ds, flip) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">${ds.map(d => `<path d="${d}"/>`).join('')}</svg>`;
  const data = new SVGLoader().parse(svg), out = [];
  for (const p of data.paths) for (const s of SVGLoader.createShapes(p)) out.push(s);
  out.flip = !!flip; return out;
}
function extrudeFit(shapes, size, depth, mat, bevel, center = true) { // scaled so the larger side is `size`, centred at the origin, facing +z
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 14 });
  geo.computeBoundingBox(); const b = geo.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, s = size / Math.max(w, h);
  const g2 = new THREE.ExtrudeGeometry(shapes, { depth: depth / s, bevelEnabled: bevel > 0, bevelThickness: bevel / s, bevelSize: bevel / s * .7, bevelSegments: 5, curveSegments: 14 });
  g2.scale(s, s, s);
  if (shapes.flip) { // SVG y points down: mirror, then turn every triangle back the right way round
    g2.scale(1, -1, 1); for (const name of ['position', 'uv']) { const at = g2.attributes[name]; if (!at) continue; const n = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let k = 0; k < n; k++) { const t = a[(i + 1) * n + k]; a[(i + 1) * n + k] = a[(i + 2) * n + k]; a[(i + 2) * n + k] = t; } }
  }
  g2.computeBoundingBox(); const c = new THREE.Vector3(); g2.boundingBox.getCenter(c);
  if (center) g2.translate(-c.x, -c.y, -g2.boundingBox.min.z); g2.computeVertexNormals();
  const m = new THREE.Mesh(g2, mat); m.castShadow = m.receiveShadow = true; m.userData.w = w * s; m.userData.h = h * s; return m;
}
function iconMesh(name, size, depth, mat, bevel = .03) { const ic = SLA.icons[name], sh = shapesFromPaths(ic.d, true); return extrudeFit(sh, size, depth, mat, bevel); }
function textShapes(str, font) { // glyph outlines in font units, y up, laid out left to right
  const F = SLA.fonts[font], out = []; let x = 0;
  for (const ch of str) { const g = F.chars[ch]; if (!g) { x += F.upm * .3; continue; }
    const sh = shapesFromPaths([g.d], false); for (const s of sh) { s.curves.forEach(c => ['v0', 'v1', 'v2', 'v3'].forEach(k => c[k] && (c[k].x += x))); s.holes.forEach(hh => hh.curves.forEach(c => ['v0', 'v1', 'v2', 'v3'].forEach(k => c[k] && (c[k].x += x)))); out.push(s); }
    x += g.adv + F.upm * .02; }
  return out;
}
function textMesh(str, font, height, depth, mat, bevel = .02, maxW = 9) { // height = cap height
  const sh = textShapes(str, font); const m = extrudeFit(sh, 1, depth, mat, bevel); const k = Math.min(height / m.userData.h, maxW / m.userData.w);
  m.scale.set(k, k, 1); m.userData.w *= k; m.userData.h *= k; return m;
}
// A rimmed medallion: enamel face, a gold (or chrome) rim.
function medallion(r, face, rimMat, faceMat) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .16, 96), faceMat || P(new THREE.Color(face).multiplyScalar(.55), { roughness: .5, clearcoat: .25, clearcoatRoughness: .35 })); disc.rotation.x = Math.PI / 2; disc.position.z = -.08; disc.receiveShadow = true; g.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .075, 24, 120), rimMat || GOLD()); rim.castShadow = true; g.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(r * .86, .018, 12, 120), rimMat || GOLD()); inner.position.z = .01; g.add(inner);
  return g;
}
function banner(text, font, col, txtMat, w = 1.9) { // a lacquered bar with raised letters, across the bottom of a symbol
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new RoundedBoxGeometry(w, .5, .14, 4, .07), P(col, { roughness: .28 })); bar.castShadow = true; g.add(bar);
  const t = textMesh(text, font, .3, .06, txtMat || GOLD(), .012, w - .25); t.position.z = .07; g.add(t);
  return g;
}
const LOW_COL = { gold: { A: '#d3262b', K: '#2a6bd6', Q: '#1f9e57', J: '#8a3cc9', T: '#e07a12', N: '#14a0a6' }, neon: { A: '#ff7a1a', K: '#2f8bff', Q: '#7bdc2a', J: '#ff3fa6', T: '#ffd21f', N: '#22e0e6' } };
const LOW_TXT = { A: 'A', K: 'K', Q: 'Q', J: 'J', T: '10', N: '9' };
function lowSymbol(sym, style) {
  const g = new THREE.Group(), col = LOW_COL[style][sym], font = style === 'neon' ? 'cond' : 'serif', ht = style === 'neon' ? 1.55 : 1.35;
  const front = textMesh(LOW_TXT[sym], font, ht, .2, style === 'neon' ? P(col, { emissive: col, emissiveIntensity: .25, roughness: .18 }) : P(col, { roughness: .2 }), .035, 1.75);
  const back = textMesh(LOW_TXT[sym], font, ht, .1, style === 'neon' ? CHROME() : GOLD(), .09, 1.75); back.position.z = -.06;
  g.add(back, front); return g;
}
const SL_THEME = {
  dragon: { prem: { P1: ['tiger-head', '#b0261c'], P2: ['turtle', '#127a55'], P3: ['pagoda', '#1f4fa8'], P4: ['asian-lantern', '#6c2a9e'] }, low: 'gold',
    W: ['spiked-dragon-head', '#0f6b4a', 'WILD', '#b3171d'], S: ['gong', '#8f1015', 'BONUS', '#0f5c40'] },
  fire: { prem: { P1: ['lotus-flower', '#c2186b'], P2: ['handheld-fan', '#0f7f86'], P3: ['crown-coin', '#b3261e'], P4: ['lantern', '#2b4fb0'] }, low: 'gold',
    W: ['gold-bar', '#9c1218', 'WILD', '#1d1d1f'], S: ['drum', '#1a1a2e', 'BONUS', '#b3171d'] },
  goal: { prem: { P1: ['city-car', '#ff7a1a'], P2: ['city-car', '#2f8bff'], P3: ['soccer-ball', '#f4f6fa'], P4: ['speedometer', '#ffd21f'] }, low: 'neon',
    W: ['laurels-trophy', '#10204a', 'WILD', '#0b1330'], S: ['soccer-field', '#0b3a1e', 'OVERTIME', '#0b1330'] },
};
function premSymbol(m, sym) {
  const T = SL_THEME[m], [ic, col] = T.prem[sym], g = new THREE.Group();
  if (m === 'goal') { // neon arena tokens: carbon disc, chrome rim, glossy coloured icon with a glow
    g.add(medallion(1.12, '#101622', CHROME(), new THREE.MeshPhysicalMaterial({ color: '#141a26', roughness: .5, clearcoat: .6 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.98, .03, 12, 120), GLOW(col, 2.2)); ring.position.z = .02; g.add(ring);
    if (ic === 'city-car') {
      const car = iconMesh(ic, 1.75, .3, P(col, { roughness: .16, emissive: col, emissiveIntensity: .12 }), .03); if (sym === 'P2') car.scale.x *= -1; car.position.set(sym === 'P2' ? -.05 : .05, .02, .02); g.add(car);
      for (let i = 0; i < 2; i++) { const fl = iconMesh('fire', .62 - i * .2, .08, GLOW(i ? '#fff2a8' : '#ff8a1f', 2.2), .01); fl.rotation.z = (sym === 'P2' ? -1 : 1) * Math.PI / 2; fl.position.set((sym === 'P2' ? 1 : -1) * (.98 - i * .08), -.12, .05 + i * .05); g.add(fl); }
    } else { const im = iconMesh(ic, 1.5, .26, ic === 'soccer-ball' ? P('#f4f6fa', { roughness: .22 }) : P(col, { roughness: .18, emissive: col, emissiveIntensity: .1 }), .03); im.position.z = .02; g.add(im); }
    return g;
  }
  g.add(medallion(1.12, col));
  const im = iconMesh(ic, 1.48, .22, GOLD(), .03); im.position.z = .02; g.add(im);
  return g;
}
function specialSymbol(m, sym) { // the wild and the scatter: a big medallion and a lettered banner
  const [ic, face, word, bar] = SL_THEME[m][sym], g = new THREE.Group(), goal = m === 'goal';
  g.add(medallion(1.12, face, goal ? CHROME() : GOLD()));
  if (goal) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.98, .035, 12, 120), GLOW(sym === 'W' ? '#ffd21f' : '#2bff88', 2.4)); ring.position.z = .02; g.add(ring); }
  const im = iconMesh(ic, 1.5, .26, goal && sym === 'S' ? GLOW('#3cff8e', 1.6) : GOLD(), .03); im.position.set(0, .16, .02); g.add(im);
  const b = banner(word, goal ? 'cond' : 'serif', bar, goal ? GLOW(sym === 'W' ? '#ffd21f' : '#3cff8e', 1.2) : GOLD(), word.length > 6 ? 2.15 : 1.75); b.position.set(0, -.78, .3); g.add(b);
  return g;
}
function fireTex(seed, hot = ['#fff6c8', '#ffb238', '#ff5a12', '#a8160a']) { // swirling flame on a sphere (equirectangular)
  rng = seed; const [c, g] = cv(1024, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, hot[2]); gr.addColorStop(.5, hot[1]); gr.addColorStop(1, hot[2]); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 900; i++) { const x = rnd() * 1024, y = rnd() * 512, r = 6 + rnd() * 40; const rg = g.createRadialGradient(x, y, 0, x, y, r); const cc = rnd() < .45 ? hot[0] : rnd() < .6 ? hot[1] : hot[3]; rg.addColorStop(0, cc + 'cc'); rg.addColorStop(1, cc + '00'); g.fillStyle = rg; g.beginPath(); g.ellipse(x, y, r * 1.8, r * .6, (rnd() - .5) * .8, 0, TAU); g.fill(); }
  return tex(c);
}
function orbSymbol(m, col) {
  const g = new THREE.Group();
  if (m === 'dragon') { // a fireball: a hot core under licking flames
    const ft = fireTex(5, ['#ffd25a', '#ff7a12', '#c8260a', '#5a0802']);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + .1; const fl = iconMesh('fluffy-flame', .7 + (i % 3) * .14, .06, GLOW(i % 2 ? '#ff7a12' : '#ffb21a', 1.3), .01); fl.position.set(Math.cos(a) * .78, Math.sin(a) * .78, -.25); fl.rotation.z = a - Math.PI / 2; g.add(fl); }
    const core = new THREE.Mesh(new THREE.SphereGeometry(.86, 96, 64), new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: '#ffffff', emissiveIntensity: .5, roughness: .6 })); core.rotation.set(.3, .6, .2); g.add(core);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(.95, 64, 32), new THREE.MeshBasicMaterial({ color: '#ff3a0a', transparent: true, opacity: .35, side: THREE.BackSide })); g.add(halo);
    return g;
  }
  if (m === 'goal') { // a boost orb: glowing blue core, the ball in front and two energy rings
    const core = new THREE.Mesh(new THREE.SphereGeometry(.9, 64, 32), new THREE.MeshPhysicalMaterial({ color: '#0b3c9e', emissive: '#1a63ff', emissiveIntensity: .9, roughness: .15, clearcoat: 1 })); g.add(core);
    const ball = iconMesh('soccer-ball', 1.3, .16, P('#ffffff', { roughness: .25, emissive: '#cfefff', emissiveIntensity: .25 }), .025); ball.position.z = .8; g.add(ball);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, .045, 16, 160), GLOW('#4ff0ff', 2.6)); ring.rotation.x = .25; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, .03, 16, 160), GLOW('#ff8a1f', 2.2)); ring2.rotation.set(-.3, .2, .4); g.add(ring2);
    return g;
  }
  // fire: a bundle of firecrackers in red, green, blue or gold, with a lit fuse
  const C = { r: '#d81f26', g: '#18a34a', b: '#2563eb', y: '#f2c45a' }[col];
  const dy = iconMesh('dynamite', 1.9, .32, col === 'y' ? GOLD() : P(C, { roughness: .2 }), .04); dy.rotation.z = -.05; g.add(dy);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(.12, 24, 16), GLOW('#fff3b0', 4)); spark.position.set(.78, -.72, .2); g.add(spark);
  const sp = iconMesh('sparkles', .55, .03, GLOW('#ffd24a', 3), .005); sp.position.set(.78, -.72, .25); g.add(sp);
  return g;
}
function slotSymbol(m, sym) {
  if (sym[0] === 'O') return orbSymbol(m, sym[1]);
  if (sym === 'W' || sym === 'S') return specialSymbol(m, sym);
  if (sym[0] === 'P') return premSymbol(m, sym);
  return lowSymbol(sym, SL_THEME[m].low);
}
function symbolLights(scene, goal) {
  const key = new THREE.DirectionalLight('#fff1dc', 2.6); key.position.set(-3, 4, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; scene.add(key);
  const fill = new THREE.DirectionalLight(goal ? '#9fd8ff' : '#ffd9a8', .9); fill.position.set(4, -1, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight('#ffffff', 1.4); rim.position.set(2, 5, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight('#fff6e6', '#1a1410', .3));
}
async function loadSla() { if (!SLA) SLA = await (await fetch('/art/slotart.json')).json(); }
Object.assign(SCENES, {
  // The lobby tile for poker: a flop, two hole cards, stacks and the dealer button on green felt (1.17).
  async pkcover(w, h) {
    rng = 51; const { r, scene } = stage(w, h);
    scene.add(felt('#0a5a3a', 60, null, 6));
    const rl = rail(17, Math.PI * .9, '#1e0e06'); rl.position.set(0, 0, -6.2); rl.rotation.y = Math.PI; scene.add(rl);
    const bd = [C('A', 's'), C('K', 's'), C('9', 'h'), C('Q', 's'), null];
    for (let i = 0; i < 5; i++) { const c = await card(bd[i]); c.position.set(-2.6 + i * 1.3, .02 + i * .001, -1.6); c.rotation.z = (rnd() - .5) * .04; scene.add(c); }
    const h1 = await card(C('J', 's')); h1.position.set(-.5, .03, 2.3); h1.rotation.z = .16; scene.add(h1);
    const h2 = await card(C('T', 's')); h2.position.set(.45, .04, 2.2); h2.rotation.z = -.1; scene.add(h2);
    scene.add(stack([100, 100, 100, 100, 100, 25, 25], -4.4, 2.6), stack([500, 500, 500, 100, 100], 4.2, 2.4), stack([25, 25, 25, 25, 25, 25, 25, 25], 5.4, 1.2), stack([1000, 1000, 500, 500], -5.6, 1.0), stack([100, 100, 100, 25, 25, 25, 5, 5], .1, .6));
    const db = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .12, 64), new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: .3, clearcoat: .8 })); db.position.set(2.3, .06, 1.6); db.castShadow = true; scene.add(db);
    lamp(scene, 0, 16, 7, 0, 1, 900, .45); scene.add(new THREE.HemisphereLight('#ffe9c9', '#04110a', .06));
    const cam = new THREE.PerspectiveCamera(32, w / h, .1, 200); cam.position.set(0, 9.5, 12); cam.lookAt(0, 0, .4);
    return finish(r, scene, cam, w, h, 13, .00022);
  },

  // The Altitude Card (1.18): the casino's credit card, one metal per level. Card ratio 85.6 × 54 mm.
  async ccard(w, h, kind) {
    const K = { silver: { m: '#c9ccd2', a: '#eef0f3', b: '#8d9098', ink: 'rgba(30,34,42,.75)', foil: '#f4f5f7', rough: .3 },
      gold: { m: '#d6ad4c', a: '#f6dc94', b: '#9a7426', ink: 'rgba(60,38,6,.78)', foil: '#fff1c0', rough: .3 },
      platinum: { m: '#9ea4ae', a: '#d9dde4', b: '#5d636e', ink: 'rgba(22,28,42,.86)', foil: '#fbfcff', rough: .22 },
      black: { m: '#141416', a: '#2a2a2e', b: '#050506', ink: 'rgba(243,210,122,.92)', foil: '#f3d27a', rough: .34 } }[kind] || {};
    rng = { silver: 51, gold: 53, platinum: 57, black: 59 }[kind] || 51;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .9; scene.environmentIntensity = .55;
    const CW = 8.56, CH = 5.4, rad = .38;
    // the printed face: brushed metal, a fine guilloche, the casino's name and the card's level
    const [fc, g] = cv(2048, 1292); const W = 2048, H = 1292;
    let gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, K.a); gr.addColorStop(.45, K.m); gr.addColorStop(1, K.b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${.025 + rnd() * .05})`; g.fillRect(0, y, W, 1 + rnd()); } // brushed
    g.save(); g.globalAlpha = kind === 'black' ? .16 : kind === 'platinum' ? .22 : .12; g.strokeStyle = kind === 'black' ? '#f3d27a' : '#ffffff'; g.lineWidth = 1.6;
    for (let k = 0; k < 46; k++) { g.beginPath(); for (let x = 0; x <= W; x += 8) { const y = H * .62 + Math.sin(x / 120 + k * .21) * (60 + k * 4) + Math.sin(x / 41 + k) * 10; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.restore();
    g.fillStyle = K.ink; g.textBaseline = 'alphabetic';
    g.font = `700 118px Cinzel, Georgia, serif`; g.fillText('ALTITUDE', 120, 230);
    g.font = `600 44px Cinzel, Georgia, serif`; g.fillText('C A S I N O   C R E D I T', 126, 300);
    g.textAlign = 'right'; g.font = `700 64px Cinzel, Georgia, serif`; g.fillText(kind.toUpperCase(), W - 120, 230); g.textAlign = 'left';
    // the mountain mark, engraved
    g.save(); g.globalAlpha = .9; chipSummit(g, W - 290, H - 300, 118, K.ink); g.restore(); // the summit emblem, engraved
    const ftex = tex(fc, true, 1); ftex.anisotropy = 8;
    const shape = new THREE.Shape(), x0 = -CW / 2, y0 = -CH / 2;
    shape.moveTo(x0 + rad, y0); shape.lineTo(x0 + CW - rad, y0); shape.quadraticCurveTo(x0 + CW, y0, x0 + CW, y0 + rad); shape.lineTo(x0 + CW, y0 + CH - rad); shape.quadraticCurveTo(x0 + CW, y0 + CH, x0 + CW - rad, y0 + CH);
    shape.lineTo(x0 + rad, y0 + CH); shape.quadraticCurveTo(x0, y0 + CH, x0, y0 + CH - rad); shape.lineTo(x0, y0 + rad); shape.quadraticCurveTo(x0, y0, x0 + rad, y0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .06, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 4, curveSegments: 24 });
    // UVs on the face span the card exactly
    const uv = geo.attributes.uv, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x0) / CW, (pos.getY(i) - y0) / CH);
    const faceM = new THREE.MeshPhysicalMaterial({ map: ftex, metalness: kind === 'black' ? .55 : .9, roughness: K.rough, clearcoat: .8, clearcoatRoughness: .12 });
    const card = new THREE.Mesh(geo, faceM); card.rotation.x = -Math.PI / 2; card.castShadow = true; scene.add(card);
    // the EMV chip: gold contacts in a rounded plate
    const chipM = new THREE.MeshPhysicalMaterial({ color: '#d9b25a', metalness: 1, roughness: .26, clearcoat: .3 });
    const cg = new THREE.Mesh(new THREE.BoxGeometry(1.15, .03, .88), chipM); cg.position.set(x0 + 1.5, .09, .1); cg.castShadow = true; scene.add(cg);
    const lineM = new THREE.MeshStandardMaterial({ color: '#7a5a1e', metalness: .6, roughness: .5 });
    for (const [dx, dz, lw, lh] of [[0, 0, .02, .86], [-.3, -.2, .5, .02], [-.3, .2, .5, .02], [.3, -.2, .5, .02], [.3, .2, .5, .02], [0, 0, .5, .02]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(lw, .035, lh), lineM); l.position.set(x0 + 1.5 + dx, .092, .1 + dz); scene.add(l); }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .5 })); sh.rotation.x = -Math.PI / 2; sh.position.y = -.02; sh.receiveShadow = true; scene.add(sh);
    lamp(scene, -6, 14, 6, 0, 0, 900, .5, '#fff4e0'); lamp(scene, 7, 8, -5, 0, 0, 140, .6, '#dbe8ff'); scene.add(new THREE.HemisphereLight('#fff6e6', '#141010', .25));
    const cam = new THREE.PerspectiveCamera(22, w / h, .1, 200); cam.position.set(0, 21, 5.2); cam.lookAt(0, 0, .15);
    return finish(r, scene, cam, w, h, 0);
  },
  // Level badges (1.18): a medallion per stakes band, the level number goes on top in the page.
  async medal(w, h, arg) {
    const [band, emblem] = String(arg).split(':');
    const B = { normal: { rim: '#aeb5bf', face: '#26303c', metal: 1 }, high: { rim: '#d4af37', face: '#18181c', metal: 1 }, mega: { rim: '#e6bf5a', face: '#6e0f20', metal: 1 }, pres: { rim: '#f3d27a', face: '#08080a', metal: 1 },
      // achievement medals (2.0): one metal per step, a violet enamel for feats, dark for locked
      bronze: { rim: '#c07a3e', face: '#3a2212', metal: 1 }, silver: { rim: '#cfd3da', face: '#28303c', metal: 1 }, gold: { rim: '#e9be52', face: '#3b2a08', metal: 1 }, platinum: { rim: '#eef2f6', face: '#123c4a', metal: 1 }, feat: { rim: '#f3d27a', face: '#3c135c', metal: 1 }, locked: { rim: '#4a4b52', face: '#151517', metal: 1 } }[band];
    rng = 61; const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .85; scene.environmentIntensity = .5;
    const rimM = new THREE.MeshPhysicalMaterial({ color: B.rim, metalness: 1, roughness: .24, clearcoat: .4 });
    let faceM = new THREE.MeshPhysicalMaterial({ color: B.face, roughness: .5, clearcoat: .45, clearcoatRoughness: .35 });
    if (emblem) { // an engraved emblem on the enamel: which game the achievement belongs to
      const [ec, g] = cv(512, 512); const gr = g.createRadialGradient(256, 220, 40, 256, 256, 260); gr.addColorStop(0, B.face); gr.addColorStop(1, '#000'); g.fillStyle = B.face; g.fillRect(0, 0, 512, 512); g.globalAlpha = .55; g.fillStyle = gr; g.fillRect(0, 0, 512, 512); g.globalAlpha = 1;
      const ink = B.rim; g.save(); g.translate(256, 262); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 10; g.shadowOffsetY = 6; g.fillStyle = ink; g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const txt = (t, size, font = 'Cinzel, Georgia, serif') => { g.font = `700 ${size}px ${font}`; g.fillText(t, 0, 8); };
      if (emblem === 'bj') txt('21', 190); else if (emblem === 'uth') txt('\u2660', 230, 'DejaVu Sans, serif'); else if (emblem === 'tcp') txt('\u2666', 230, 'DejaVu Sans, serif'); else if (emblem === 'bac') txt('9', 230); else if (emblem === 'cards') txt('\u2663', 230, 'DejaVu Sans, serif'); else if (emblem === 'slot') txt('7', 236);
      else if (emblem === 'climb') { g.lineJoin = 'round'; g.beginPath(); g.moveTo(-140, 100); g.lineTo(-42, -52); g.lineTo(-6, 2); g.lineTo(44, -104); g.lineTo(146, 100); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = B.face; g.beginPath(); g.moveTo(44, -62); g.lineTo(16, -4); g.lineTo(36, 14); g.lineTo(52, -8); g.lineTo(72, 16); g.lineTo(86, 22); g.closePath(); g.fill(); }
      else if (emblem === 'bingo') { g.lineWidth = 20; g.beginPath(); g.arc(0, -6, 122, 0, Math.PI * 2); g.stroke(); txt('B', 178); } // a bingo ball
      else if (emblem === 'rou') { g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.stroke(); g.lineWidth = 12; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); g.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); g.stroke(); } g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill(); }
      else if (emblem === 'craps') { const r = 26; g.lineWidth = 18; g.beginPath(); g.roundRect(-120, -120, 240, 240, 36); g.stroke(); for (const [x, y] of [[-62, -62], [62, -62], [0, 0], [-62, 62], [62, 62]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } }
      else txt(emblem.slice(0, 2).toUpperCase(), 170);
      g.restore(); const t = tex(ec, true, 1); t.center.set(.5, .5); t.rotation = Math.PI / 2; faceM = new THREE.MeshPhysicalMaterial({ map: t, roughness: .45, clearcoat: .5, clearcoatRoughness: .3, metalness: .1 }); }
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .14, 128), faceM); disc.rotation.x = Math.PI / 2; g.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.02, .1, 32, 160), rimM); g.add(rim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(.8, .022, 16, 160), rimM); inner.position.z = .08; g.add(inner);
    // a laurel of small leaves between the rings, open at the top
    const leafG = new THREE.SphereGeometry(.075, 16, 10); leafG.scale(1, 2.1, .5);
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const a = Math.PI * (1.5 + side * (.1 + i * .085)); const lf = new THREE.Mesh(leafG, rimM); lf.position.set(Math.cos(a) * .9, Math.sin(a) * .9, .09); lf.rotation.z = a + side * .55; g.add(lf); }
    if (band === 'pres' || band === 'mega' || band === 'platinum' || band === 'feat') { // a star on top
      const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? .07 : .17, a = Math.PI / 2 + i * Math.PI / 5; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? st.lineTo(x, y) : st.moveTo(x, y); }
      const sm = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015 }), rimM); sm.position.set(0, .9, .07); g.add(sm);
    }
    g.rotation.x = -Math.PI / 2; scene.add(g);
    lamp(scene, -6, 5, 5, 0, 0, 120, .5, '#fff4e0'); lamp(scene, 5, 4, -4, 0, 0, 40, .6, '#dbe8ff'); scene.add(new THREE.HemisphereLight('#fff6e6', '#141010', .12));
    const cam = new THREE.OrthographicCamera(-1.22, 1.22, 1.22, -1.22, .1, 50); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  // A poker table seen from above: an oval of felt in a padded leather rail with a wooden racetrack (1.17).
  // arg 'main:L' (landscape) or 'high:P' (portrait). The felt colors follow the stakes levels.
  async pktable(w, h, arg) {
    const [look, o] = arg.split(':'), P = o === 'P'; rng = 41;
    const C = { low: ['#127a44', '#3b1c0e', '#5a3218'], main: ['#0e6e5a', '#2a1208', '#4a2410'], high: ['#173a6e', '#111114', '#2a1a10'], salon: ['#4a1424', '#0b0908', '#6a4a1a'], pres: ['#1a1712', '#070605', '#7a5a1e'], s1: ['#0c7a5b', '#2e1208', '#4a2410'], s2: ['#9f6e19', '#432409', '#8a5a20'], s3: ['#8b1b31', '#16161a', '#2a1a10'], s4: ['#5c278e', '#22102f', '#5a2f3a'], s5: ['#5b6c80', '#8d99a8', '#8f99a6'], s6: ['#28282c', '#0d0b08', '#6a4a1a'], s7: ['#0c6677', '#24130a', '#8a4a22'], s8: ['#1e3885', '#2c0810', '#7a5a1e'], s9: ['#3e93ba', '#a3bccd', '#a9c4d4'], s10: ['#0c1f2f', '#0c0e13', '#5a4a20'] }[look];
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .8; scene.environmentIntensity = .08;
    const A = P ? 3.3 : 5.6, B = P ? 5.6 : 3.3; // half-axes in world units (x across, z down the screen)
    const ell = (a, b, n = 256) => { const sh = new THREE.Shape(); for (let i = 0; i <= n; i++) { const t = i / n * TAU; const x = a * Math.cos(t), y = b * Math.sin(t); i ? sh.lineTo(x, y) : sh.moveTo(x, y); } return sh; };
    const stIm = STG[look] ? await stageFeltImage(look, P) : null; const ftex = tex(feltCanvas(look === 's10' ? '#0a1c28' : look === 's6' ? '#242429' : C[0], 2048, 2048, (g, W, H) => { if (stIm) g.drawImage(stIm, 0, 0, W, H); // the casino's name printed faintly on the cloth, under where the cards go
      g.save(); g.translate(W / 2, H / 2); if (P) g.scale(1, 1.5); else g.scale(1.5, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = STG[look] ? 'rgba(255,244,214,.34)' : 'rgba(243,223,160,.13)';
      g.font = `700 ${W * .055}px Cinzel, Georgia, serif`; g.fillText('ALTITUDE', 0, H * (P ? .2 : .19)); g.font = `600 ${W * .02}px Cinzel, Georgia, serif`; g.fillText('C A S I N O', 0, H * (P ? .245 : .235)); g.restore(); }), true);
    const feltG = new THREE.ShapeGeometry(ell(A, B)); { const p = feltG.attributes.position, u = feltG.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * A) + .5, p.getY(i) / (2 * B) + .5); } const felt = new THREE.Mesh(feltG, new THREE.MeshStandardMaterial({ map: ftex, roughness: .96 })); felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; scene.add(felt);
    // the wooden racetrack around the felt
    const wt = tex(woodCanvas(1024, 256, '#2a1408', C[2]), true); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(8, 1);
    const tr = new THREE.Shape(); { const o2 = ell(A + .42, B + .42); tr.curves = o2.curves; tr.holes.push(new THREE.Path(ell(A + .02, B + .02).getPoints(256).reverse())); }
    const track = new THREE.Mesh(new THREE.ExtrudeGeometry(tr, { depth: .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3, curveSegments: 64 }), new THREE.MeshPhysicalMaterial({ color: C[2], roughness: .32, clearcoat: .9, clearcoatRoughness: .15 }));
    track.rotation.x = -Math.PI / 2; track.position.y = 0; track.receiveShadow = true; scene.add(track);
    // the padded rail: a closed tube of leather
    const pts = []; for (let i = 0; i < 400; i++) { const t = i / 400 * TAU; pts.push(new THREE.Vector3((A + .95) * Math.cos(t), .28, (B + .95) * Math.sin(t))); }
    const lt = tex(leatherCanvas(1024, 1024, C[1]), true); lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(36, 2);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 600, .55, 40, true), new THREE.MeshPhysicalMaterial({ map: lt, roughness: .5, clearcoat: .45, clearcoatRoughness: .4, sheen: .3 }));
    rail.scale.y = .55; rail.castShadow = rail.receiveShadow = true; scene.add(rail);
    // a faint printed line where the bets go
    const line = new THREE.Mesh(new THREE.RingGeometry(1, 1.012, 256), new THREE.MeshBasicMaterial({ color: '#f3dfa0', transparent: true, opacity: .16 })); line.scale.set(A * .62, B * .62, 1); line.rotation.x = -Math.PI / 2; line.position.y = .004; scene.add(line);
    lamp(scene, 0, 16, 2, 0, 0, 300, .62); lamp(scene, -6, 12, -4, 0, 0, 60, .9, '#ffd9a0'); scene.add(new THREE.HemisphereLight('#fff1dc', '#100804', .05));
    const hw = A + 1.6, hh = B + 1.6, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, .1, 50); cam.position.set(0, 20, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  // One reel symbol, seen face on with a slight tilt: "dragon:P1", "fire:Or", "goal:A" …
  async slsym(w, h, arg) {
    await loadSla(); const [m, sym] = arg.split(':'); const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .82; scene.environmentIntensity = .4;
    const g = slotSymbol(m, sym); g.rotation.set(-.12, .1, 0); scene.add(g); symbolLights(scene, m === 'goal');
    const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100); cam.position.set(0, 0, 6.4); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  // A firecracker pot above the Firecracker Festival reels (red, green or blue lacquer, gold bands).
  async slpot(w, h, col) {
    await loadSla(); const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = 1.0; scene.environmentIntensity = .55;
    const C = { r: '#c8141c', g: '#13863f', b: '#1f4fd0' }[col], g = new THREE.Group();
    const prof = []; for (let i = 0; i <= 40; i++) { const t = i / 40, y = -1 + t * 1.9; const rr = .55 + .62 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (1 - .25 * t) + (t > .9 ? .1 : 0); prof.push(new THREE.Vector2(Math.max(.3, rr), y)); }
    const pot = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), P(C, { roughness: .18 })); pot.castShadow = true; g.add(pot);
    for (const [y, rr] of [[-.95, .62], [.2, 1.04], [.88, .78]]) { const band = new THREE.Mesh(new THREE.TorusGeometry(rr, .05, 16, 120), GOLD()); band.rotation.x = Math.PI / 2; band.position.y = y; g.add(band); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, dy = iconMesh('dynamite', .7, .12, P(i % 2 ? C : '#f2c45a', { roughness: .2 }), .02); dy.position.set(Math.cos(a) * .35, 1.12 + (i % 3) * .08, Math.sin(a) * .35); dy.rotation.set(-.4, a, .3); g.add(dy); }
    const coin = iconMesh('crown-coin', .7, .08, GOLD(), .02); coin.position.set(0, .05, 1.0); g.add(coin);
    g.rotation.x = .18; scene.add(g); symbolLights(scene, false);
    const cam = new THREE.PerspectiveCamera(24, w / h, .1, 100); cam.position.set(0, .2, 7.2); cam.lookAt(0, .1, 0);
    return snap(r, scene, cam);
  },
  // The room behind each machine.
  async slbg(w, h, m) {
    await loadSla(); rng = { dragon: 3, fire: 4, goal: 5 }[m]; const { r, scene } = stage(w, h); r.toneMappingExposure = .9; scene.environmentIntensity = .3;
    const T = { dragon: ['#06261c', '#0b3b2b', '#e9b949'], fire: ['#2a0406', '#4a0b0e', '#ffcc4a'], goal: ['#050b1e', '#0c1a3e', '#4fd8ff'] }[m];
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), new THREE.MeshStandardMaterial({ color: T[1], roughness: .9 })); wall.position.z = -8; wall.receiveShadow = true; scene.add(wall);
    scene.background = new THREE.Color(T[0]); scene.fog = new THREE.Fog(T[0], 8, 30);
    if (m === 'dragon') {
      for (let i = 0; i < 9; i++) { const d = iconMesh('dragon-spiral', 4 + rnd() * 3, .3, GOLD(), .05); d.position.set(-16 + i * 4 + rnd(), -6 + rnd() * 12, -7.5); d.rotation.z = rnd() * TAU; d.material = new THREE.MeshPhysicalMaterial({ color: '#9b7a2c', metalness: 1, roughness: .45 }); scene.add(d); }
      for (let i = 0; i < 14; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.7 + rnd() * .5, 32, 16), GLOW(i % 3 ? '#ff3a1a' : '#ffb03a', 1.2 + rnd())); l.scale.y = 1.25; l.position.set(-14 + rnd() * 28, 2 + rnd() * 6, -3 - rnd() * 4); scene.add(l); const cap = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .2, 24), GOLD()); cap.position.set(l.position.x, l.position.y + l.geometry.parameters.radius * 1.25, l.position.z); scene.add(cap); }
      const big = iconMesh('spiked-dragon-head', 9, .6, GOLD(), .1); big.position.set(9.5, -1, -5); big.rotation.y = -.3; scene.add(big);
      const big2 = iconMesh('spiked-dragon-head', 9, .6, GOLD(), .1); big2.scale.x = -1; big2.position.set(-9.5, -1, -5); big2.rotation.y = .3; scene.add(big2);
    } else if (m === 'fire') {
      for (let k = 0; k < 7; k++) { const x = -15 + k * 5; for (let i = 0; i < 9; i++) { const d = iconMesh('dynamite', .9, .18, P(i % 2 ? '#d81f26' : '#f2c45a', { roughness: .2 }), .02); d.position.set(x + Math.sin(i * .8) * .3, 9 - i * 1.25 - (k % 2) * .6, -4 - (k % 3)); d.rotation.z = i * .7; scene.add(d); } }
      for (let i = 0; i < 26; i++) { const c = iconMesh('crown-coin', .8 + rnd(), .1, GOLD(), .02); c.position.set(-15 + rnd() * 30, -9 + rnd() * 6, -3 - rnd() * 3); c.rotation.set(rnd() * 2, rnd() * 2, 0); scene.add(c); }
      for (let i = 0; i < 10; i++) { const s = iconMesh('sparkles', 1.4 + rnd() * 2, .05, GLOW('#ffd24a', 2), .01); s.position.set(-15 + rnd() * 30, -4 + rnd() * 12, -6); scene.add(s); }
    } else {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshPhysicalMaterial({ color: '#0a1838', roughness: .35, clearcoat: .6 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -5; floor.receiveShadow = true; scene.add(floor);
      const field = iconMesh('soccer-field', 26, .02, GLOW('#3cff8e', .9), .002); field.rotation.x = -Math.PI / 2; field.position.set(0, -4.97, -4); scene.add(field);
      for (let i = 0; i < 2; i++) { const c = iconMesh('city-car', 4.5, .9, P(i ? '#2f8bff' : '#ff7a1a', { roughness: .15 }), .08); if (i) c.scale.x = -1; c.position.set(i ? 6.5 : -6.5, -3.6, -2); c.rotation.y = i ? .5 : -.5; scene.add(c);
        for (let j = 0; j < 3; j++) { const fl = iconMesh('fire', 1.8 - j * .4, .2, GLOW(j ? '#fff2a8' : '#ff8a1f', 2.4), .02); fl.rotation.z = (i ? -1 : 1) * Math.PI / 2; fl.position.set((i ? 1 : -1) * (9.7 - j * .6), -3.9, -2.5); scene.add(fl); } }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 32), P('#e9eef7', { roughness: .3 })); ball.position.set(0, -2.6, -6); scene.add(ball);
      for (let i = 0; i < 40; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), GLOW(i % 3 ? '#cfe8ff' : '#4fd8ff', 4)); l.position.set(-20 + i, 10 + Math.sin(i) * .6, -7.6); scene.add(l); }
    }
    for (let i = 0; i < 60; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.06 + rnd() * .12, 8, 6), GLOW(T[2], 2 + rnd() * 2)); s.position.set(-20 + rnd() * 40, -10 + rnd() * 22, -6 - rnd() * 1.5); scene.add(s); }
    const key = new THREE.SpotLight('#fff1dc', 900, 0, .9, .8, 1.6); key.position.set(0, 12, 10); key.target.position.set(0, 0, -6); key.castShadow = true; scene.add(key, key.target);
    scene.add(new THREE.HemisphereLight('#fff6e6', '#100808', .4));
    const cam = new THREE.PerspectiveCamera(50, w / h, .1, 200); cam.position.set(0, 0, 12); cam.lookAt(0, 0, -4);
    return finish(r, scene, cam, w, h, 9, .0012);
  },
  // The lobby tile: the three machines' wild symbols and a few orbs.
  async slcover(w, h) {
    await loadSla(); rng = 9; const { r, scene } = stage(w, h); r.toneMappingExposure = 1; scene.environmentIntensity = .45; scene.background = new THREE.Color('#0d0608');
    const row = [['dragon', 'W', -3.1], ['fire', 'W', 0], ['goal', 'W', 3.1]];
    for (const [m, s, x] of row) { const g = slotSymbol(m, s); g.position.set(x, .25, 0); g.rotation.y = -x * .06; scene.add(g); }
    const orbs = [['dragon', 'O', -4.9, -1.6], ['fire', 'Or', -1.5, -1.9], ['fire', 'Oy', 1.6, -1.9], ['goal', 'O', 4.9, -1.6]];
    for (const [m, s, x, y] of orbs) { const g = slotSymbol(m, s); g.scale.setScalar(.62); g.position.set(x, y, .6); scene.add(g); }
    for (let i = 0; i < 40; i++) { const c = iconMesh('crown-coin', .5 + rnd() * .4, .08, GOLD(), .02); c.position.set(-7 + rnd() * 14, -3.6 + rnd() * 1.2, -1 - rnd() * 3); c.rotation.set(rnd() * 3, rnd() * 3, 0); scene.add(c); }
    for (let i = 0; i < 50; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.04 + rnd() * .1, 8, 6), GLOW(i % 2 ? '#ffcc4a' : '#ff5a3a', 2 + rnd() * 2)); s.position.set(-9 + rnd() * 18, -4 + rnd() * 9, -4 - rnd() * 2); scene.add(s); }
    symbolLights(scene, false);
    const cam = new THREE.PerspectiveCamera(36, w / h, .1, 100); cam.position.set(0, .4, 11); cam.lookAt(0, -.2, 0);
    return finish(r, scene, cam, w, h, 11, .0006);
  },
});
/* ---------------- 2.0 rewards: profile pictures, trophies and emotes (all earned in the game) ---------------- */
const RW_MAT = {
  gold: GOLD, silver: () => new THREE.MeshPhysicalMaterial({ color: '#e6ebf1', metalness: 1, roughness: .15, clearcoat: .7 }),
  bronze: () => new THREE.MeshPhysicalMaterial({ color: '#c98650', metalness: 1, roughness: .27, clearcoat: .5 }),
  rose: () => new THREE.MeshPhysicalMaterial({ color: '#f2b49c', metalness: 1, roughness: .2, clearcoat: .6 }),
  black: () => new THREE.MeshPhysicalMaterial({ color: '#16161a', metalness: .85, roughness: .16, clearcoat: 1 }),
  iri: () => new THREE.MeshPhysicalMaterial({ color: '#eef1ff', metalness: 1, roughness: .1, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 820] }),
  ivory: () => P('#efe4cc', { roughness: .4, clearcoat: .5, clearcoatRoughness: .3 }),
  crystal: () => new THREE.MeshPhysicalMaterial({ color: '#a9d8ff', metalness: .15, roughness: .03, clearcoat: 1, iridescence: .9, iridescenceIOR: 1.5, sheen: 1, sheenColor: new THREE.Color('#a9dcff'), emissive: '#7fc4ff', emissiveIntensity: .08 }),
  obsidian: () => new THREE.MeshPhysicalMaterial({ color: '#0b0a0f', metalness: .35, roughness: .07, clearcoat: 1, iridescence: .45, iridescenceIOR: 1.4 }),
};
const rwMat = k => (RW_MAT[k] || RW_MAT.gold)();
const shade = (hex, k) => { const c = new THREE.Color(hex); return (k > 0 ? c.lerp(new THREE.Color('#ffffff'), k) : c.multiplyScalar(1 + k)).getStyle(); };
function starShape(n, ro, ri) { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? ri : ro, a = Math.PI / 2 + i * Math.PI / n; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; }
// profile pictures: [icon, enamel ('space' = a starfield), rim metal, icon material, gem colour, mythic accent]
const PFP = {
  ace: ['card-ace-spades', '#0f4430', 'silver', 'ivory'], dice: ['rolling-dices', '#6a0f1c', 'silver', 'ivory'], chest: ['open-treasure-chest', '#3a220f', 'silver', 'gold'],
  bandit: ['slot-machine', '#3e0b5c', 'silver', 'gold'], crown: ['crown', '#5e0c1a', 'gold', 'gold'], lion: ['lion', '#47250a', 'gold', 'gold'],
  wolf: ['wolf-howl', '#0f1c3a', 'gold', 'silver'], shark: ['shark-jaws', '#06303f', 'gold', 'silver'], eagle: ['eagle-head', '#1b2d52', 'gold', 'gold'],
  rocket: ['rocket-flight', '#180d3a', 'gold', 'silver'], royal: ['imperial-crown', '#2c0b58', 'gold', 'gold'],
  dragon: ['double-dragon', '#06342a', 'gold', 'gold', '#3ee89a'], diamond: ['cut-diamond', '#0a1c38', 'silver', 'crystal', '#9be7ff'],
  whale: ['sperm-whale', '#042b47', 'gold', 'silver', '#41b8ff'], skull: ['crowned-skull', '#140909', 'gold', 'ivory', '#ff3350'], pegasus: ['pegasus', '#1d1650', 'gold', 'silver', '#caa8ff'],
  galaxy: ['galaxy', 'space', 'iri', 'iri', '#9fe0ff', '#b48cff'], unicorn: ['unicorn', 'space', 'iri', 'iri', '#ffb3f0', '#7af0ff'],
  griffin: ['griffin-symbol', '#160707', 'iri', 'gold', '#ff9a3c', '#ff5a3c'], jewels: ['jewel-crown', '#07070a', 'gold', 'gold', '#ff3350', '#ffd35a'],
};
// trophies: shape:metal:icon:base
const EMO = { // emotes: [text or icon, front colour, back metal]
  gg: ['T:GG', '#ffd23a', 'black'], nice: ['thumb-up', '#3b8cff', 'silver'], fire: ['fire', '#ff7a1a', 'gold'], wow: ['star-struck', '#ffd21f', 'black'], luck: ['clover', '#2bc46a', 'gold'],
  ouch: ['broken-heart', '#e8213f', 'silver'], lol: ['imp-laugh', '#a855f7', 'gold'], money: ['take-my-money', '#1fa45a', 'gold'],
  rain: ['money-stack', '#2cc46c', 'gold'], dice: ['rolling-dices', '#f4eddc', 'gold'], crown: ['crown', '#ffcf3a', 'black'], rocket: ['rocket', '#ff4d4d', 'silver'],
  dragon: ['dragon-head', '#16c08a', 'gold'], whale: ['sperm-whale', '#3b8cff', 'silver'], shock: ['heavy-lightning', '#ffe14d', 'black'], jackpot: ['T:777', '#ff2a4a', 'gold'],
  ice: ['cut-diamond', '#a8f2ff', 'silver'], champ: ['trophy-cup', '#ffcf3a', 'iri'], ggm: ['T:GG', '#f2f4ff', 'iri'],
};
Object.assign(SCENES, {
  async pfp(w, h, id) {
    await loadSla(); const [icon, face, rimK, icK, gem, accent] = PFP[id]; rng = 70 + id.charCodeAt(0) + id.length * 7;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .85; scene.environmentIntensity = .28;
    const leg = !!gem, myth = !!accent;
    // the enamel face: a deep glossy colour, a sunburst for legendary pictures, a starfield for the mythic ones
    const [fc, g] = cv(1024, 1024);
    if (face === 'space') g.drawImage(nightSky(1024, 1024, true), 0, 0);
    else { const gr = g.createRadialGradient(512, 400, 30, 512, 512, 600); gr.addColorStop(0, shade(face, .22)); gr.addColorStop(.55, face); gr.addColorStop(1, shade(face, -.6)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024); }
    if (leg && face !== 'space') { g.save(); g.translate(512, 512); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 72; i++) { g.rotate(Math.PI * 2 / 72); g.fillStyle = `rgba(255,236,190,${i % 2 ? .035 : .07})`; g.beginPath(); g.moveTo(0, 0); g.lineTo(-18, -520); g.lineTo(18, -520); g.fill(); } g.restore(); }
    if (myth && face !== 'space') { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(512, 512, 40, 512, 512, 520); gr.addColorStop(0, accent + '66'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024); g.restore(); }
    grain(g, 1024, 1024, 5);
    const t = tex(fc, true, 1); t.center.set(.5, .5); t.rotation = Math.PI / 2;
    const faceM = new THREE.MeshPhysicalMaterial({ map: t, roughness: .5, clearcoat: .45, clearcoatRoughness: .35, metalness: .05 });
    const grp = new THREE.Group(), rimM = rwMat(rimK);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .14, 128), faceM); disc.rotation.x = Math.PI / 2; grp.add(disc);
    grp.add(new THREE.Mesh(new THREE.TorusGeometry(1.0, leg ? .11 : .085, 32, 180), rimM));
    const inner = new THREE.Mesh(new THREE.TorusGeometry(.86, .02, 16, 180), myth ? GLOW(accent, 1.6) : rimM); inner.position.z = .08; grp.add(inner);
    if (leg) for (let i = 0; i < (myth ? 12 : 8); i++) { // gems set in little bezels around the rim
      const a = i / (myth ? 12 : 8) * TAU + Math.PI / 2, gm = new THREE.Mesh(new THREE.OctahedronGeometry(.072, 0), P(gem, { roughness: .04, emissive: gem, emissiveIntensity: .35 }));
      gm.position.set(Math.cos(a), Math.sin(a), .1); gm.rotation.set(Math.PI / 2, 0, a); gm.scale.set(1, 1, .7); grp.add(gm);
      const bz = new THREE.Mesh(new THREE.TorusGeometry(.075, .018, 10, 32), rimM); bz.position.set(Math.cos(a), Math.sin(a), .085); grp.add(bz); }
    if (myth) for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, ray = new THREE.Mesh(new THREE.BoxGeometry(.012, .2 + (i % 2) * .1, .01), GLOW(accent, 1.2)); ray.position.set(Math.cos(a) * .72, Math.sin(a) * .72, .07); ray.rotation.z = a - Math.PI / 2; grp.add(ray); }
    const im = iconMesh(icon, myth ? 1.12 : 1.2, .24, icK === 'gold' ? new THREE.MeshPhysicalMaterial({ color: '#dba23a', metalness: 1, roughness: .34, clearcoat: .35, clearcoatRoughness: .3 }) : rwMat(icK), .04); im.position.z = .07; grp.add(im);
    grp.rotation.x = -Math.PI / 2; scene.add(grp);
    lamp(scene, -6, 6, 5, 0, 0, 140, .5, '#fff4e0'); lamp(scene, 5, 4, -4, 0, 0, 50, .6, '#dbe8ff'); scene.add(new THREE.HemisphereLight('#fff6e6', '#141010', .14));
    const cam = new THREE.OrthographicCamera(-1.16, 1.16, 1.16, -1.16, .1, 50); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
    return snap(r, scene, cam);
  },
  async trophy(w, h, arg) {
    await loadSla(); const [shape, metal, icon] = arg.split(':'); rng = 90 + arg.length;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .95; scene.environmentIntensity = .6;
    const M = rwMat(metal), trim = metal === 'obsidian' || metal === 'crystal' ? GOLD() : M, g = new THREE.Group();
    // a two-step base of black marble with a gold plaque
    const marble = (() => { const [c, x] = cv(512, 512); x.fillStyle = '#121216'; x.fillRect(0, 0, 512, 512); x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2; for (let i = 0; i < 26; i++) { x.beginPath(); let px = rnd() * 512, py = rnd() * 512; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (rnd() - .5) * 120; py += (rnd() - .3) * 80; x.lineTo(px, py); } x.stroke(); } grain(x, 512, 512, 6); return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .12, clearcoat: 1 }); })();
    const b1 = new THREE.Mesh(new RoundedBoxGeometry(2.3, .42, 1.5, 4, .05), marble); b1.position.y = .21; g.add(b1);
    const b2 = new THREE.Mesh(new RoundedBoxGeometry(1.7, .3, 1.1, 4, .04), marble); b2.position.y = .57; g.add(b2);
    const pl = new THREE.Mesh(new RoundedBoxGeometry(1.4, .22, .03, 3, .01), GOLD()); pl.position.set(0, .23, .76); g.add(pl);
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.32, .04, 1.52), trim); band.position.y = .42; g.add(band);
    let top = .72;
    if (shape === 'cup') {
      const pts = [[0, 0], [.5, 0], [.5, .06], [.2, .12], [.12, .3], [.09, .62], [.16, .7], [.12, .78], [.3, .86], [.52, 1.02], [.66, 1.3], [.72, 1.62], [.74, 1.86], [.79, 1.9], [.76, 1.93], [.7, 1.88], [.68, 1.86]].map(([x, y]) => new THREE.Vector2(x, y));
      const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), M); cup.position.y = top; cup.castShadow = true; g.add(cup);
      for (const sd of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(.32, .055, 16, 48, Math.PI * 1.15), trim); hd.position.set(sd * .74, top + 1.42, 0); hd.rotation.z = sd > 0 ? -Math.PI * .55 : Math.PI * 1.55; g.add(hd); }
      const em = new THREE.Group(); em.add(medallion(.36, '#101014', GOLD())); const ic = iconMesh(icon, .5, .07, metal === 'gold' ? CHROME() : GOLD(), .012); ic.position.z = .02; em.add(ic);
      em.position.set(0, top + 1.38, .66); em.rotation.x = -.12; g.add(em); top += 1.95;
    } else if (shape === 'star') {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, .55, 48), trim); col.position.y = top + .27; g.add(col);
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(5, .95, .42), { depth: .22, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 5 }), M); st.position.set(0, top + 1.45, -.11); g.add(st);
      const ic = iconMesh(icon, .56, .08, metal === 'gold' ? CHROME() : GOLD(), .015); ic.position.set(0, top + 1.42, .22); g.add(ic); top += 2.45;
    } else { // an obelisk with the emblem on its face
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(.34, .5, 2.1, 4, 1), M); ob.rotation.y = Math.PI / 4; ob.position.y = top + 1.05; g.add(ob);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.34 * Math.SQRT2 * .72, .45, 4), trim); tip.rotation.y = Math.PI / 4; tip.position.y = top + 2.32; g.add(tip);
      const ic = iconMesh(icon, .52, .07, metal === 'gold' ? CHROME() : GOLD(), .012); ic.position.set(0, top + 1.2, .42); ic.rotation.x = -.09; g.add(ic); top += 2.55;
    }
    scene.add(g);
    lamp(scene, -4, 7, 6, 0, 0, 220, .55, '#fff1dc'); lamp(scene, 5, 5, 3, 0, 0, 120, .6, '#dfe9ff');
    const rim = new THREE.DirectionalLight('#ffffff', 1.6); rim.position.set(-2, 4, -5); scene.add(rim); scene.add(new THREE.HemisphereLight('#fff6e6', '#161210', .2));
    const cam = new THREE.PerspectiveCamera(30, w / h, .1, 100); cam.position.set(0, top * .6 + .5, 6.9); cam.lookAt(0, top * .5 - .05, 0);
    return finish(r, scene, cam, w, h, 0);
  },
  async emote(w, h, id) {
    await loadSla(); const [what, col, back] = EMO[id]; rng = 120 + id.length;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .82; scene.environmentIntensity = .22;
    const g = new THREE.Group(), isT = what.startsWith('T:'), frontM = P(col, { roughness: .22, clearcoat: .7, clearcoatRoughness: .15, emissive: col, emissiveIntensity: .12 });
    const mk = (m, bev, d) => isT ? textMesh(what.slice(2), 'cond', 1.25, d, m, bev, 1.9) : iconMesh(what, 1.7, d, m, bev);
    const bk = mk(rwMat(back), .14, .16); bk.position.z = -.1; const fr = mk(frontM, .06, .3); g.add(bk, fr); // 2.0: a puffier enamel face on a thicker metal border
    g.rotation.set(.1, -.28, .03); scene.add(g);
    lamp(scene, -5, 6, 7, 0, 0, 200, .6, '#fff4e0'); lamp(scene, 6, 3, 5, 0, 0, 90, .6, '#dfe9ff');
    const rim = new THREE.DirectionalLight('#ffffff', 1.4); rim.position.set(2, 5, -4); scene.add(rim); scene.add(new THREE.HemisphereLight('#fff6e6', '#141010', .25));
    const cam = new THREE.PerspectiveCamera(26, w / h, .1, 100); cam.position.set(0, 0, 5.1); cam.lookAt(0, 0, 0);
    return finish(r, scene, cam, w, h, 0);
  },
});
/* ---------------- studio 2.0: real studio lighting and path tracing ---------------- */
// The end of every older scene: a plain render, or path traced in the studio light when PT_MODE is on
function foilLight(scene) { if (!scene.environment) return; scene.traverse(o => { const m = o.material; if (m && m.userData && m.userData.foil) { m.envMap = scene.environment; m.envMapIntensity = m.userData.foil * (scene.userData.foilK || 1); m.needsUpdate = true; } }); }
function snap(r, scene, cam) {
  if (!(window.PT_MODE && window.PT_MODE.on)) { foilLight(scene); r.render(scene, cam); return r.domElement.toDataURL('image/png'); }
  return (async () => { scene.environment = await hdri(window.PT_MODE.hdri || 'studio'); scene.environmentIntensity = window.PT_MODE.env != null ? window.PT_MODE.env : .6;
    if (window.PT_MODE.softbox) softbox(scene, cam, 8, 6, window.PT_MODE.softbox, [-1.5, 1.5, 0]);
    return pathTrace(r, scene, cam, { samples: window.PT_MODE.samples, bounces: 6, tb: 8 }); })();
}
async function studioEnv(r, scene, name = 'studio', k = .3) { const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromEquirectangular(await hdri(name)).texture; scene.environmentIntensity = k; }
async function ptFinish(r, scene, cam, focus) { // an existing scene, path traced in the studio light (with real depth of field)
  scene.environment = await hdri(window.PT_MODE.hdri || 'lobby'); scene.environmentIntensity = window.PT_MODE.env != null ? window.PT_MODE.env : .25;
  const pc = new PhysicalCamera(); pc.copy(cam); pc.apertureBlades = 6; pc.apertureRotation = 0; pc.anamorphicRatio = 1; if (focus) { pc.focusDistance = focus; pc.fStop = 5.6; } else { pc.focusDistance = 10; pc.fStop = 1e4; }
  return pathTrace(r, scene, pc, { samples: window.PT_MODE.samples, bounces: 6 });
}
// HDRIs: 360° photos of real places (Poly Haven, CC0, via @pmndrs/assets) used as the light around an object.
const HDRI = {};
async function hdri(name = 'studio') {
  if (!HDRI[name]) { const mod = await import(`/art/node_modules/@pmndrs/assets/hdri/${name}.exr.js`); const t = await new EXRLoader().loadAsync(mod.default); t.mapping = THREE.EquirectangularReflectionMapping; HDRI[name] = t; }
  return HDRI[name];
}
// Path tracing: follows light as it really bounces (reflections, glass, soft shadows), averaging many passes.
async function pathTrace(r, scene, cam, opt = {}) {
  scene.traverse(o => { if (o.material && o.material.isShadowMaterial) o.visible = false; });
  const pt = new WebGLPathTracer(r); pt.renderDelay = 0; pt.fadeDuration = 0; pt.minSamples = 1; pt.bounces = opt.bounces || 10; pt.transmissiveBounces = opt.tb || 12;
  pt.filterGlossyFactor = opt.glossy != null ? opt.glossy : .4; pt.multipleImportanceSampling = true; pt.tiles.set(opt.tiles || 1, opt.tiles || 1);
  pt.setScene(scene, cam); const n = opt.samples || 256, t0 = performance.now();
  while (pt.isCompiling) await new Promise(res => setTimeout(res, 50));
  while (pt.samples < n) { pt.renderSample(); if ((pt.samples | 0) % 4 === 0) await new Promise(res => setTimeout(res)); if (performance.now() - t0 > (opt.maxMs || 9e5)) break; }
  window.lastPT = { samples: pt.samples, ms: performance.now() - t0 };
  const dn = opt.denoise != null ? opt.denoise : (window.PT_MODE && window.PT_MODE.denoise);
  if (dn) { // a quick render's grain smoothed away while keeping edges sharp
    const q = new FullScreenQuad(new DenoiseMaterial({ map: pt.target.texture, sigma: dn.sigma || 2.5, kSigma: dn.k || 1.2, threshold: dn.th || .05, transparent: true, premultipliedAlpha: true }));
    r.setRenderTarget(null); r.setClearColor(0x000000, 0); r.clear(); q.render(r); }
  return r.domElement.toDataURL('image/png');
}
// A height map (white = raised) turned into a normal map, so flat textures catch the light like real engraving
function heightNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, [c, g] = cv(w, h), out = g.createImageData(w, h), o = out.data;
  const H = (x, y) => src[((Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4)] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    o[i] = (-dx / l * .5 + .5) * 255; o[i + 1] = (dy / l * .5 + .5) * 255; o[i + 2] = (1 / l * .5 + .5) * 255; o[i + 3] = 255; }
  g.putImageData(out, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
const M2 = {
  gold: () => new THREE.MeshPhysicalMaterial({ color: '#e9b44c', metalness: 1, roughness: .2, clearcoat: .3, clearcoatRoughness: .2 }),
  silver: () => new THREE.MeshPhysicalMaterial({ color: '#e8edf3', metalness: 1, roughness: .16 }),
  iri: () => new THREE.MeshPhysicalMaterial({ color: '#f0f2ff', metalness: 1, roughness: .12, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [200, 800] }),
  ivory: () => new THREE.MeshPhysicalMaterial({ color: '#f1e6cf', roughness: .35, clearcoat: 1, clearcoatRoughness: .1 }),
  crystal: (tint = '#cfeaff') => new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: .02, transmission: 1, ior: 1.55, thickness: .6, attenuationColor: new THREE.Color(tint), attenuationDistance: 1.2, specularIntensity: 1 }),
  bronze: () => new THREE.MeshPhysicalMaterial({ color: '#c6844e', metalness: 1, roughness: .26, clearcoat: .2 }),
  obsidian: () => new THREE.MeshPhysicalMaterial({ color: '#08070b', metalness: .2, roughness: .06, clearcoat: 1, iridescence: .4 }),
};
const gemMat = col => new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, ior: 2.1, thickness: .25, roughness: 0, attenuationColor: new THREE.Color(col), attenuationDistance: .09, specularIntensity: 1 });
const BRILLIANT = new THREE.LatheGeometry([[0, -.085], [.08, -.005], [.082, .005], [.055, .035], [0, .036]].map(([x, y]) => new THREE.Vector2(x, y)), 8); // a faceted brilliant cut
const parseFrame = a => { const m = /@(\d+)\/(\d+)$/.exec(a || ''); return m ? [a.slice(0, m.index), +m[1], +m[2]] : [a, 0, 0]; };
const PT_MODE = window.PT_MODE = { on: false, samples: 400 };
function softbox(scene, cam, w = 6, h = 4, intensity = 6, off = [0, 0, 0], color = '#fff6ea') { // a big soft light just behind the camera, as in product photography
  const l = new THREE.RectAreaLight(color, intensity, w, h); l.position.copy(cam.position).add(new THREE.Vector3(...off)); l.lookAt(0, 0, 0); scene.add(l); return l; }
Object.assign(SCENES, {
  // Profile pictures, studio 2.0: a struck coin with a reeded edge, engraved face, real gems, lit by a photographed studio
  async pfp2(w, h, arg) {
    await loadSla(); const [id, fr, nf] = parseFrame(arg), [icon, face, rimK, icK, gem, accent] = PFP[id]; rng = 70 + id.charCodeAt(0) + id.length * 7;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = 1; scene.environment = await hdri('studio'); scene.environmentIntensity = .85;
    scene.environmentRotation.set(0, 2.2, 0); // fixed: a turning studio photo sweeps its bright windows through the reflections and flashes the coin
    const leg = !!gem, myth = !!accent, grp = new THREE.Group();
    // the face: colour, and an engraved guilloche (rings and, for legendary pieces, a sunburst) as a normal map
    const [fc, g] = cv(1024, 1024), [hc, hg] = cv(1024, 1024);
    if (face === 'space') g.drawImage(nightSky(1024, 1024, true), 0, 0);
    else { const gr = g.createRadialGradient(470, 380, 20, 512, 512, 620); gr.addColorStop(0, shade(face, .3)); gr.addColorStop(.5, face); gr.addColorStop(1, shade(face, -.65)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024); }
    hg.fillStyle = '#808080'; hg.fillRect(0, 0, 1024, 1024); hg.translate(512, 512); hg.lineWidth = 2.2;
    if (face !== 'space') { for (let k = 0; k < 46; k++) { hg.strokeStyle = k % 2 ? '#a0a0a0' : '#606060'; hg.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, rr = 40 + k * 10 + Math.sin(a * 24 + k * .7) * 4; i ? hg.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : hg.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } hg.stroke(); }
      if (leg) { hg.lineWidth = 5; for (let i = 0; i < 96; i++) { hg.rotate(TAU / 96); hg.strokeStyle = i % 2 ? '#9a9a9a' : '#6a6a6a'; hg.beginPath(); hg.moveTo(0, 60); hg.lineTo(0, 520); hg.stroke(); } } }
    const ft = tex(fc, true, 1), faceM = new THREE.MeshPhysicalMaterial({ map: ft, normalMap: heightNormal(hc, 3), normalScale: new THREE.Vector2(.5, .5), roughness: .42, clearcoat: .8, clearcoatRoughness: .12, metalness: .05 });
    if (face === 'space') { faceM.emissiveMap = ft; faceM.emissive = new THREE.Color('#ffffff'); faceM.emissiveIntensity = .75; }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .1, 160), faceM); disc.rotation.x = Math.PI / 2; disc.position.z = -.05; grp.add(disc);
    // the rim: a rounded, raised profile turned on a lathe, a fine bead inside it, and a reeded (milled) outer edge
    const rimM = rimK === 'iri' ? M2.iri() : rimK === 'silver' ? M2.silver() : M2.gold(), prof = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI * (1 - i / 24); prof.push(new THREE.Vector2(.99 + Math.cos(a) * .1, .03 + Math.sin(a) * (leg ? .13 : .1))); }
    prof.unshift(new THREE.Vector2(.88, -.08)); prof.push(new THREE.Vector2(1.1, -.08));
    rimM.side = THREE.DoubleSide; const rim = new THREE.Mesh(new THREE.LatheGeometry(prof, 200), rimM); rim.rotation.x = Math.PI / 2; grp.add(rim);
    const bead = new THREE.Mesh(new THREE.TorusGeometry(.865, .018, 16, 220), myth ? new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 2.2, roughness: .3 }) : rimM); bead.position.z = .005; grp.add(bead);
    
    if (leg) for (let i = 0; i < (myth ? 12 : 8); i++) { const n = myth ? 12 : 8, a = i / n * TAU + Math.PI / 2, gm = new THREE.Mesh(BRILLIANT, gemMat(gem)); gm.userData.gi = i; gm.scale.setScalar(myth ? 1.35 : 1.15); gm.rotation.x = Math.PI / 2; gm.position.set(Math.cos(a) * .99, Math.sin(a) * .99, .13); grp.add(gm);
      const bz = new THREE.Mesh(new THREE.TorusGeometry(myth ? .112 : .097, .015, 12, 40), rimM); bz.position.set(Math.cos(a) * .99, Math.sin(a) * .99, .115); grp.add(bz); }
    if (myth) for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, ray = new THREE.Mesh(new THREE.BoxGeometry(.01, .16 + (i % 2) * .1, .008), new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.4 })); ray.position.set(Math.cos(a) * .74, Math.sin(a) * .74, .01); ray.userData.ray = i; ray.rotation.z = a - Math.PI / 2; grp.add(ray); }
    // the emblem: deeply bevelled metal, enamel, or real glass for crystal pieces
    const imM = icK === 'crystal' ? M2.crystal('#9fdcff') : icK === 'ivory' ? M2.ivory() : icK === 'iri' ? M2.iri() : icK === 'silver' ? M2.silver() : M2.gold();
    if (icK === 'iri' || icK === 'silver') imM.roughness = .3; // satin, so a head-on emblem catches the side lights instead of mirroring the dark
    const im = iconMesh(icon, myth ? 1.1 : 1.18, .26, imM, .055); im.position.z = 0; grp.add(im);
    scene.add(grp);
    const k = (nf ? fr / nf : 0) * TAU, cam = new THREE.PerspectiveCamera(13, w / h, .1, 100); cam.position.set(0, 0, 10.4); cam.lookAt(0, 0, 0);
    // animated loops: the coin and the lights stay exactly as in the still (anything that changes how the glossy face reflects
    // the lights flashes it); each gem spins on its own axis (an 8-sided cut repeats every 45°, so the loop is seamless) and,
    // on mythic coins, a wave of light runs round the rays
    if (nf) grp.traverse(o => { if (o.geometry === BRILLIANT) o.rotation.y += k / 8 + (o.userData.gi || 0) * .37; if (o.userData.ray != null) o.material.emissiveIntensity = 1.4 * (.7 + .3 * Math.sin(k - o.userData.ray / 32 * TAU * 2)); });
    softbox(scene, cam, 6, 5, 7, [-6.5, 7, -2]); softbox(scene, cam, 2.5, 9, 5, [7 * Math.cos(2), -1.5, -3], '#dfe9ff');
    if (nf) { const gl = new THREE.PointLight('#fff4e0', 2.2, 1.4, 2); gl.position.set(Math.cos(k + 2.3) * 1.18, Math.sin(k + 2.3) * 1.18, .32); scene.add(gl); } // a glint running round the bezel at a grazing angle
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 6 });
  },
  // Trophies, studio 2.0: a glass or metal cup with sculpted handles on veined marble, an engraved plaque
  async trophy2(w, h, arg) {
    await loadSla(); const [a0, fr, nf] = parseFrame(arg), [shape, metal, icon, label] = a0.split(':'); rng = 90 + a0.length;
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = 1; scene.environment = await hdri('studio'); scene.environmentIntensity = 1; scene.environmentRotation.set(0, 1.2, 0);
    const glass = metal === 'crystal', M = glass ? M2.crystal() : (M2[metal] || M2.gold)(), trim = glass || metal === 'obsidian' ? M2.gold() : M, g = new THREE.Group();
    const marble = (() => { const [c, x] = cv(1024, 1024); x.fillStyle = '#101014'; x.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 40; i++) { let px = rnd() * 1024, py = rnd() * 1024; x.strokeStyle = `rgba(${rnd() < .3 ? '220,200,160' : '255,255,255'},${.05 + rnd() * .14})`; x.lineWidth = .6 + rnd() * 2.2; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 30; k++) { px += (rnd() - .45) * 50 + fbm(px * .01, py * .01) * 40; py += (rnd() - .3) * 36; x.lineTo(px, py); } x.stroke(); }
      grain(x, 1024, 1024, 5); return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .2, clearcoat: 1, clearcoatRoughness: .04 }); })();
    const b1 = new THREE.Mesh(new RoundedBoxGeometry(2.3, .46, 1.5, 6, .06), marble); b1.position.y = .23; g.add(b1);
    const b2 = new THREE.Mesh(new RoundedBoxGeometry(1.66, .32, 1.06, 6, .05), marble); b2.position.y = .62; g.add(b2);
    const band = new THREE.Mesh(new RoundedBoxGeometry(2.34, .045, 1.54, 2, .02), trim); band.position.y = .46; g.add(band);
    // the plaque: gold with the trophy's name engraved
    const [pc, px] = cv(1024, 160); px.fillStyle = '#c9952e'; px.fillRect(0, 0, 1024, 160); px.fillStyle = '#3a2405'; px.font = '700 64px Cinzel, Georgia, serif'; px.textAlign = 'center'; px.textBaseline = 'middle'; px.fillText((label || '').toUpperCase(), 512, 84, 960);
    const [ph, phx] = cv(1024, 160); phx.fillStyle = '#ffffff'; phx.fillRect(0, 0, 1024, 160); phx.fillStyle = '#000000'; phx.font = '700 64px Cinzel, Georgia, serif'; phx.textAlign = 'center'; phx.textBaseline = 'middle'; phx.fillText((label || '').toUpperCase(), 512, 84, 960);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .23), new THREE.MeshPhysicalMaterial({ map: tex(pc), normalMap: heightNormal(ph, 2.5), metalness: 1, roughness: .28 })); pl.position.set(0, .23, .752); g.add(pl);
    let top = .78;
    if (shape === 'cup') {
      const P = [[0, 0], [.46, 0], [.48, .03], [.46, .07], [.22, .13], [.13, .22], [.1, .45], [.09, .66], [.15, .72], [.19, .76], [.13, .82], [.2, .9], [.38, 1.02], [.56, 1.22], [.67, 1.5], [.72, 1.76], [.75, 1.92], [.8, 1.96], [.78, 2.0], [.72, 1.97], [.69, 1.9], [.66, 1.7], [.6, 1.45], [.48, 1.2], [.3, 1.04], [.15, .98], [0, .97]].map(([x, y]) => new THREE.Vector2(x, y));
      M.side = THREE.DoubleSide; const cup = new THREE.Mesh(new THREE.LatheGeometry(P, 128), M); cup.position.y = top; g.add(cup);
      for (const sd of [-1, 1]) { const curve = new THREE.CatmullRomCurve3([[.62, 1.78], [.98, 1.86], [1.12, 1.6], [.98, 1.32], [.72, 1.22], [.55, 1.1]].map(([x, y]) => new THREE.Vector3(x * sd, y + top, 0)));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, .055, 20, false), trim)); }
      const em = new THREE.Group(); em.add(medallion(.34, '#0c0c10', M2.gold())); const ic = iconMesh(icon, .46, .07, glass ? M2.gold() : M2.silver(), .015); ic.position.z = .02; em.add(ic);
      em.position.set(0, top + 1.42, glass ? .62 : .64); em.rotation.x = -.14; g.add(em); top += 2.05;
    } else if (shape === 'star') {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, .6, 64), trim); col.position.y = top + .3; g.add(col);
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(5, .95, .42), { depth: .24, bevelEnabled: true, bevelThickness: .09, bevelSize: .07, bevelSegments: 8, curveSegments: 4 }), M); st.position.set(0, top + 1.5, -.12); g.add(st);
      const ic = iconMesh(icon, .52, .08, glass || metal !== 'gold' ? M2.gold() : M2.silver(), .016); ic.position.set(0, top + 1.47, .25); g.add(ic); top += 2.5;
    } else {
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(.33, .5, 2.1, 4, 1), M); ob.rotation.y = Math.PI / 4; ob.position.y = top + 1.05; g.add(ob);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.33 * Math.SQRT2 * .72, .45, 4), trim); tip.rotation.y = Math.PI / 4; tip.position.y = top + 2.32; g.add(tip);
      const ic = iconMesh(icon, .5, .07, M2.gold(), .014); ic.position.set(0, top + 1.2, .42); ic.rotation.x = -.09; g.add(ic); top += 2.6;
    }
    g.rotation.y = (nf ? fr / nf : 0) * TAU; scene.add(g);
    lamp(scene, -4, 7, 6, 0, 0, 240, .55, '#fff1dc'); lamp(scene, 5, 5, 3, 0, 0, 110, .6, '#dfe9ff');
    const cam = new THREE.PerspectiveCamera(30, w / h, .1, 100); cam.position.set(0, top * .6 + .5, 6.9); cam.lookAt(0, top * .5 - .05, 0);
    softbox(scene, cam, 6, 6, 3.5, [-2, 1.5, 1]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 10 });
  },
});
// ---- Menu 3.1: small objects for the menu buttons, and a portrait key picture per game ----
Object.assign(SCENES, {
  async mico(w, h, id) {
    await loadSla(); rng = 60 + id.length; const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .74; scene.environment = await hdri('studio'); scene.environmentIntensity = 1; scene.environmentRotation.set(0, 1.5, 0);
    const g = new THREE.Group(), gold = M2.gold(), silver = M2.silver(), add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); to.add(m); return m; };
    const lac = (c, ro = .22) => new THREE.MeshPhysicalMaterial({ color: c, roughness: ro, clearcoat: 1, clearcoatRoughness: .06 }), cyl = (a, b, hh, n = 96) => new THREE.CylinderGeometry(a, b, hh, n), box = (a, b, c, k = .06) => new RoundedBoxGeometry(a, b, c, 6, k);
    if (id === 'chal') { // a target with a gold dart in the bull
      for (const [ra, c, z] of [[1.12, '#c4202c', 0], [.88, '#f4efe2', .05], [.63, '#c4202c', .1], [.38, '#f4efe2', .15]]) add(cyl(ra, ra, .16), lac(c), 0, 0, z, Math.PI / 2); add(cyl(.17, .17, .16), gold, 0, 0, .21, Math.PI / 2); add(new THREE.TorusGeometry(1.14, .07, 24, 120), gold);
      const d = new THREE.Group(); add(cyl(.045, .045, 1.5, 32), silver, 0, .75, 0, 0, 0, 0, d); add(new THREE.ConeGeometry(.075, .3, 32), gold, 0, .06, 0, Math.PI, 0, 0, d); add(cyl(.085, .085, .5, 32), gold, 0, .72, 0, 0, 0, 0, d);
      for (let i = 0; i < 3; i++) { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(.34, .2); f.lineTo(.34, .6); f.lineTo(0, .46); add(new THREE.ExtrudeGeometry(f, { depth: .025, bevelEnabled: false }), lac('#1c4fb8'), 0, 1.15, 0, 0, i * TAU / 3, 0, d); }
      d.position.set(0, 0, .3); d.rotation.set(Math.PI / 2 - .55, 0, -.62, 'YXZ'); g.add(d); g.rotation.set(-.12, -.42, 0);
    } else if (id === 'rew') { // a lacquered gift box with a gold ribbon
      const red = lac('#a8142a', .3); add(box(1.75, 1.2, 1.75), red, 0, -.35, 0); add(box(1.95, .38, 1.95), red, 0, .44, 0); add(box(.34, 1.24, 1.8, .02), gold, 0, -.35, 0); add(box(1.8, 1.24, .34, .02), gold, 0, -.35, 0); add(box(.36, .42, 2, .02), gold, 0, .44, 0); add(box(2, .42, .36, .02), gold, 0, .44, 0);
      for (const sd of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[0, .66, 0], [.35 * sd, 1.12, .04], [.86 * sd, 1.24, .1], [.92 * sd, .88, .12], [.4 * sd, .7, .06], [0, .68, 0]].map(q => new THREE.Vector3(...q))), t = add(new THREE.TubeGeometry(c, 90, .1, 18, false), gold); t.scale.z = 1.7; } add(new THREE.SphereGeometry(.19, 40, 30), gold, 0, .74, 0); g.rotation.set(.42, -.55, 0);
    } else if (id === 'ach') { // a gold cup with a red star on a black base
      const pr = [[0, -.12], [.16, -.12], [.2, -.05], [.12, .06], [.1, .2], [.2, .3], [.5, .46], [.72, .78], [.8, 1.2], [.84, 1.52], [.9, 1.56], [.88, 1.62], [.78, 1.6], [.73, 1.2], [.64, .84], [.42, .56], [0, .46]].map(v => new THREE.Vector2(...v)), cup = M2.gold(); cup.side = THREE.DoubleSide;
      add(new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(150), 120), cup, 0, -.42, 0); add(new THREE.TorusGeometry(.87, .055, 20, 120), gold, 0, 1.17, 0, Math.PI / 2); add(cyl(.42, .5, .16), gold, 0, -.6, 0); add(box(1.3, .46, 1.3, .08), lac('#121218', .16), 0, -.92, 0); add(box(.8, .24, .06, .02), gold, 0, -.92, .65);
      for (const sd of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[.8, .98, 0], [1.16, 1.08, 0], [1.3, .74, 0], [1.08, .36, 0], [.62, .2, 0]].map(q => new THREE.Vector3(q[0] * sd, q[1], q[2]))); add(new THREE.TubeGeometry(c, 80, .085, 20, false), gold); }
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? .15 : .35; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } add(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 5 }), lac('#b3162c', .2), 0, .66, .72, -.1);
      g.position.y = -.08; g.rotation.set(.16, -.42, 0);
    } else if (id === 'fr') { // two playing pieces side by side
      const pawn = (mat, trim, x, z, k) => { const q = new THREE.Group(), pr = [[0, 0], [.62, 0], [.66, .05], [.62, .15], [.5, .2], [.44, .34], [.3, .62], [.22, .95], [.21, 1.12], [.36, 1.18], [.37, 1.25], [.2, 1.3], [0, 1.3]].map(v => new THREE.Vector2(...v)); mat.side = THREE.DoubleSide; add(new THREE.LatheGeometry(pr, 90), mat, 0, 0, 0, 0, 0, 0, q); add(new THREE.SphereGeometry(.4, 60, 40), mat, 0, 1.6, 0, 0, 0, 0, q); add(new THREE.TorusGeometry(.36, .045, 16, 80), trim, 0, 1.215, 0, Math.PI / 2, 0, 0, q); add(new THREE.TorusGeometry(.62, .045, 16, 80), trim, 0, .1, 0, Math.PI / 2, 0, 0, q); q.position.set(x, -1.02, z); q.scale.setScalar(k); g.add(q); };
      pawn(lac('#1c4fb8', .18), gold, -.5, -.32, 1); pawn(M2.gold(), silver, .52, .36, 1); g.rotation.x = .2;
    } else if (id === 'cash' || id === 'play') { const a = stack([100, 100, 100, 100, 100, 100], -.62, -.5, .05), b = stack([25, 25, 25, 25], .82, .45, .05), c = chip(500); a.scale.setScalar(.82); b.scale.setScalar(.82); c.scale.setScalar(.82); c.position.set(-.55, .62, 1.12); c.rotation.set(1.05, .5, 0); g.add(a, b, c); g.scale.setScalar(.93); g.position.y = -.8; g.rotation.x = .12;
    } else if (id === 'bank') { // a vault door
      const st = new THREE.MeshPhysicalMaterial({ color: '#9aa6b8', metalness: 1, roughness: .3 }), dk = new THREE.MeshPhysicalMaterial({ color: '#39455c', metalness: 1, roughness: .38 }); add(cyl(1.2, 1.2, .34), dk, 0, 0, -.1, Math.PI / 2); add(new THREE.TorusGeometry(1.14, .1, 28, 140), gold, 0, 0, .08); add(cyl(.98, 1.02, .16), st, 0, 0, .12, Math.PI / 2);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; add(new THREE.SphereGeometry(.07, 24, 16), gold, Math.cos(a) * .84, Math.sin(a) * .84, .2); } add(cyl(.62, .66, .1), dk, 0, 0, .22, Math.PI / 2);
      add(new THREE.TorusGeometry(.5, .055, 20, 100), gold, 0, 0, .52); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; add(cyl(.045, .045, .72, 24), gold, Math.cos(a) * .3, Math.sin(a) * .3, .52, 0, 0, a - Math.PI / 2); add(new THREE.SphereGeometry(.085, 24, 18), gold, Math.cos(a) * .66, Math.sin(a) * .66, .52); } add(cyl(.17, .2, .42, 48), gold, 0, 0, .42, Math.PI / 2); g.rotation.set(-.14, -.5, 0);
    } else if (id === 'opts') { const sh = new THREE.Shape(), n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU, st = TAU / n; for (const [k, q] of [[0, .82], [.16, .84], [.24, 1.14], [.5, 1.14], [.58, .84]]) { const t = a + k * st, x = Math.cos(t) * q, y = Math.sin(t) * q; i || k ? sh.lineTo(x, y) : sh.moveTo(x, y); } } const ho = new THREE.Path(); ho.absarc(0, 0, .4, 0, TAU, true); sh.holes.push(ho);
      const st = new THREE.MeshPhysicalMaterial({ color: '#c3cddd', metalness: 1, roughness: .24 }); add(new THREE.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: true, bevelThickness: .06, bevelSize: .05, bevelSegments: 6, curveSegments: 60 }), st, 0, 0, -.15); add(new THREE.TorusGeometry(.6, .05, 20, 100), gold, 0, 0, .21); add(new THREE.TorusGeometry(.42, .05, 20, 100), gold, 0, 0, .2); g.rotation.set(-.2, -.5, 0);
    } else if (id === 'save') { // a key with the summit cut into its bow
      add(new THREE.TorusGeometry(.56, .13, 28, 120), gold, -.7, 0, 0); add(cyl(.5, .5, .08), lac('#0f2f6e'), -.7, 0, 0, Math.PI / 2); const ss = summitShapes(), a = ext(ss.A, .06, .015, gold); a.scale.setScalar(.5); a.position.set(-.7, 0, .05); a.rotation.z = -.75; g.add(a);
      add(cyl(.1, .1, 1.75, 40), gold, .72, 0, 0, 0, 0, Math.PI / 2); add(cyl(.17, .17, .14, 40), gold, 0, 0, 0, 0, 0, Math.PI / 2); add(cyl(.15, .15, .1, 40), gold, .2, 0, 0, 0, 0, Math.PI / 2); add(box(.2, .46, .14, .03), gold, 1.44, -.24, 0); add(box(.2, .34, .14, .03), gold, 1.1, -.2, 0); g.rotation.set(0, -.32, .75, 'YXZ'); g.scale.setScalar(.92);
    } scene.add(g);
    lamp(scene, -4, 7, 6, 0, 0, 90, .55, '#fff1dc'); lamp(scene, 5, 3, 4, 0, 0, 50, .6, '#a9c4ff'); const cam = new THREE.PerspectiveCamera(24, w / h, .1, 100); cam.position.set(0, .35, 6.9); cam.lookAt(0, 0, 0); softbox(scene, cam, 6, 6, 1.7, [-2.4, 2, 1]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 6 });
  },
  // One object per game (and per stakes level), all on the same little display stand, path traced on a clear background so nothing
  // is ever cropped: the page puts the colour behind it. Everything stays inside the frame with air around it.
  async gpiece(w, h, id) {
    if (id === 'bingo') await bgFonts(); await loadSla(); rng = 300 + id.length * 7; const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .82; scene.environment = await hdri('studio'); scene.environmentIntensity = .85; scene.environmentRotation.set(0, 1.35, 0);
    const G = new THREE.Group(), gold = new THREE.MeshPhysicalMaterial({ color: '#f3bf55', metalness: 1, roughness: .33, clearcoat: .25, clearcoatRoughness: .2, emissive: '#6b4206', emissiveIntensity: .5 }), silver = M2.silver(), lac = (c, ro = .2) => new THREE.MeshPhysicalMaterial({ color: c, roughness: ro, clearcoat: 1, clearcoatRoughness: .05 }), glow = (c, i = 3) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .4 });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to = G) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); to.add(m); return m; }, cyl = (a, b, hh, n = 128) => new THREE.CylinderGeometry(a, b, hh, n), rbox = (a, b, c, k = .08) => new RoundedBoxGeometry(a, b, c, 6, k), rep = (v, n) => Array(n).fill(v);
    const VEL = { bj: '#0b5c36', free: '#0a5f86', match: '#8a1024', dx: '#4a1f8c', ddm: '#a04a08', uth: '#143f98', tcp: '#4c1f8c', bac: '#8a1024', ez: '#0b5c4a', poker: '#0d5560', rou: '#0b5c36', craps: '#8a1024', crapless: '#1c2a4a', dragon: '#0a5a3c', fire: '#8a1408', goal: '#123a8c', peak: '#1a5aa8', blow: '#7a3a14', djw: '#0c5a62', hcf: '#0c4f4c', pgp: '#7a1f12', smt: '#1d3f7a', plains: '#8a4a12', oil: '#2a2118', bingo: '#123c8c', s0: '#0b5c36', s1: '#7a1026', s2: '#101014', s3: '#1a2f6a' }[id];
    // the stand: black lacquer, two gold rings, a velvet top in the game's colour
    add(cyl(2.12, 2.2, .3), lac('#0a0a0e', .14), 0, -.2, 0); add(new THREE.TorusGeometry(2.13, .035, 20, 160), gold, 0, -.045, 0, Math.PI / 2); add(new THREE.TorusGeometry(2.2, .03, 20, 160), gold, 0, -.34, 0, Math.PI / 2); add(cyl(2.02, 2.02, .06), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(VEL).multiplyScalar(.5), roughness: 1 }), 0, -.03, 0);
    const up = async (cid, x, y, z, rz = 0, ry = 0, k = .72, lean = -.12) => { const c = await card(cid), q = new THREE.Group(); c.rotation.set(0, 0, 0); c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = false; o.material.roughness = .5; o.material.clearcoat = .15; } }); q.add(c); q.position.set(x, y, z); q.rotation.set(lean, ry, rz, 'YXZ'); q.scale.setScalar(k); G.add(q); return q; };
    const st = (v, x, z, k = .52, mess = .05) => { const q = stack(v, 0, 0, mess); q.scale.setScalar(k); q.position.set(x, 0, z); G.add(q); return q; }, lean = (v, x, y, z, rx, ry, rz = 0, k = .52) => { const q = chip(v), o = new THREE.Group(); q.rotation.x = Math.PI / 2; o.add(q); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(k); G.add(o); };
    const word = (t, hh, mat, x, y, z, font = 'cond', maxW = 4, dep = .16) => { const m = textMesh(t, font, hh, dep, mat, .022, maxW); m.position.set(x, y, z); G.add(m); return m; };
    const badge = (icon, col, x, y, z, R = .62, rx = -.12, ry = 0, icM = gold) => { const m = medallion(R, col, gold, lac(col, .25)); const i = iconMesh(icon, R * 1.18, .09, icM, .016); i.position.z = .02; m.add(i); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); G.add(m); return m; };
    const dice = (body, pip, vals, x, y, z, rot, s = 1.1) => { const g = new THREE.Group(); add(rbox(1, 1, 1, .1), body, 0, 0, 0, 0, 0, 0, g); const F = [[vals[0], [0, 0, 1], [0, 0, 0]], [vals[1], [0, 1, 0], [-Math.PI / 2, 0, 0]], [vals[2], [1, 0, 0], [0, Math.PI / 2, 0]], [vals[3], [-1, 0, 0], [0, -Math.PI / 2, 0]]];
      for (const [v, n, ro] of F) { const f = new THREE.Group(); f.position.set(n[0] * .5, n[1] * .5, n[2] * .5); f.rotation.set(...ro); g.add(f); for (const [px, py] of PIPS[v]) add(cyl(.088, .088, .014, 40), pip, (px - .5) * .98, (.5 - py) * .98, .002, Math.PI / 2, 0, 0, f); } g.position.set(x, y, z); g.rotation.set(...rot, 'YXZ'); g.scale.setScalar(s); G.add(g); };
    let cy = 1.22;
    if (id === 'bj') { await up(C('J', 's'), .52, 1.2, -.35, -.2); await up(C('A', 's'), -.42, 1.18, 0, .13); st([100, 100, 100, 100], 1.32, .72); st([25, 25, 25], -1.32, .78); }
    else if (id === 'free') { await up(C('8', 'h'), .72, 1.18, -.4, -.24); await up(C('8', 's'), -.72, 1.18, -.3, .24); const d = medallion(.74, '#0a4f78', gold, lac('#0b5f94', .2)); const a = textMesh('FREE', 'cond', .36, .07, gold, .014, 1.12), b = textMesh('BET', 'cond', .3, .07, gold, .014, .9); a.position.set(0, .2, .02); b.position.set(0, -.25, .02); d.add(a, b); d.position.set(0, .74, .95); d.rotation.x = -.16; G.add(d); st([1000, 1000], 1.5, .7, .46); st([1000, 1000, 1000], -1.5, .7, .46); }
    else if (id === 'match') { await up(C('A', 'h'), .66, 1.18, -.3, -.15); await up(C('A', 'h'), -.66, 1.18, -.18, .15); badge('cut-diamond', '#7a0c20', 0, .66, .92, .6); st(rep(500, 4), 1.46, .72, .48); st(rep(500, 3), -1.46, .76, .48); }
    else if (id === 'dx') { await up(C('T', 'd'), .68, 1.18, -.36, -.13); await up(C('Q', 'c'), -.68, 1.18, -.26, .13); const d = medallion(.7, '#35127a', gold, lac('#3d1690', .2)), ey = new THREE.Shape(); ey.moveTo(-.54, 0); ey.quadraticCurveTo(0, .52, .54, 0); ey.quadraticCurveTo(0, -.52, -.54, 0); const eh = new THREE.Path(); eh.moveTo(-.4, 0); eh.quadraticCurveTo(0, -.36, .4, 0); eh.quadraticCurveTo(0, .36, -.4, 0); ey.holes.push(eh); add(new THREE.ExtrudeGeometry(ey, { depth: .05, bevelEnabled: true, bevelThickness: .02, bevelSize: .015, bevelSegments: 4, curveSegments: 40 }), gold, 0, 0, .02, 0, 0, 0, d); add(new THREE.SphereGeometry(.17, 40, 30), M2.ivory(), 0, 0, .02, 0, 0, 0, d); add(cyl(.12, .12, .04), lac('#1f6fe0'), 0, 0, .185, Math.PI / 2, 0, 0, d); add(cyl(.055, .055, .05), lac('#05050a'), 0, 0, .195, Math.PI / 2, 0, 0, d); d.position.set(0, .72, .95); d.rotation.x = -.14; G.add(d); }
    else if (id === 'ddm') { await up(C('A', 'd'), -.62, 1.2, -.3, .1); st(rep(100, 5), .56, -.25, .5); st(rep(100, 10), 1.36, -.1, .5); const m = word('x2'.toUpperCase(), .92, gold, .78, .5, 1.12, 'cond', 2, .2); m.rotation.set(-.08, -.12, 0); st(rep(5, 3), -1.4, .86, .46); }
    else if (id === 'uth') { const hh = [C('T', 'h'), C('J', 'h'), C('Q', 'h'), C('K', 'h'), C('A', 'h')]; for (let i = 0; i < 5; i++) { const a = (i - 2) * .26; await up(hh[i], Math.sin(a) * 2.35, 1.42 + (Math.cos(a) - 1) * 2.2, -.4 + i * .05, -a, 0, .6); } st(rep(1000, 5), 0, .9, .52); st(rep(100, 3), 1.12, .95, .48); st(rep(25, 3), -1.12, .95, .48); }
    else if (id === 'tcp') { const hh = [C('Q', 's'), C('K', 's'), C('A', 's')]; for (let i = 0; i < 3; i++) { const a = (i - 1) * .32; await up(hh[i], Math.sin(a) * 2.5, 1.3 + (Math.cos(a) - 1) * 2.2, -.35 + i * .06, -a, 0, .68); } const c = iconMesh('imperial-crown', .95, .2, gold, .02); c.position.set(0, .52, 1.12); c.rotation.x = -.1; G.add(c); st(rep(500, 3), 1.42, .7, .48); st(rep(500, 3), -1.42, .7, .48); }
    else if (id === 'djw') { // the joker in the middle of all four deuces
      if (!CARDS[52]) { const t = await (await fetch('/src/djwild.js')).text(), i = t.indexOf('const JOKER_SVG = ') + 18; CARDS[52] = new Function('return ' + t.slice(i, t.indexOf('CARDART[52]')))(); }
      for (const [c, k, z] of [[C('2', 's'), -2, -.55], [C('2', 'c'), 2, -.5], [C('2', 'h'), -1, -.42], [C('2', 'd'), 1, -.36], [52, 0, -.1]]) { const a = k * .33; await up(c, Math.sin(a) * 2.5, 1.36 + (Math.cos(a) - 1) * 2.0 + (k ? 0 : .06), z, -a, 0, k ? .6 : .68); } st(rep(500, 4), 1.38, .8, .48); st(rep(100, 3), -1.38, .84, .48); }
    else if (id === 'hcf') { // seven hearts in a fan
      const hh = ['7', '8', 'T', 'J', 'Q', 'K', 'A'].map(q => C(q, 'h')); for (let i = 0; i < 7; i++) { const a = (i - 3) * .205; await up(hh[i], Math.sin(a) * 2.6, 1.42 + (Math.cos(a) - 1) * 2.4, -.5 + i * .055, -a, 0, .6); } st(rep(100, 5), 0, .95, .5); st(rep(500, 3), 1.2, .9, .48); st(rep(25, 4), -1.2, .9, .48); }
    else if (id === 'pgp') { // five behind, two in front, and the joker finishes the straight
      if (!CARDS[52]) { const t = await (await fetch('/src/djwild.js')).text(), i = t.indexOf('const JOKER_SVG = ') + 18; CARDS[52] = new Function('return ' + t.slice(i, t.indexOf('CARDART[52]')))(); }
      const hh = [C('9', 's'), C('T', 'd'), 52, C('Q', 'c'), C('K', 'h')]; for (let i = 0; i < 5; i++) { const a = (i - 2) * .25; await up(hh[i], Math.sin(a) * 2.5, 1.56 + (Math.cos(a) - 1) * 2.2, -.62 + i * .055, -a, 0, .6); } await up(C('A', 's'), -.38, .98, .5, .1, 0, .58); await up(C('A', 'd'), .38, .98, .56, -.1, 0, .58); st(rep(100, 4), 1.46, .72, .48); st(rep(500, 4), -1.46, .72, .48); }
    else if (id === 'smt') { // five cards climbing to the flag
      const hh = [C('5', 'c'), C('8', 'd'), C('J', 's'), C('Q', 'h'), C('A', 'c')]; for (let i = 0; i < 5; i++) await up(hh[i], -1.36 + i * .62, .82 + i * .3, -.62 + i * .1, -.05, 0, .52); const S = summitShapes(), m = new THREE.Group(), ex = (sh, d, z, mt) => { const q = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: .03, bevelSize: .02, bevelSegments: 4, curveSegments: 24 }), mt); q.position.z = z; m.add(q); }; for (const k of Object.keys(S)) [].concat(S[k]).forEach(sh => { if (sh && sh.getPoints) ex(sh, k === 'snow' || k === 'cap' ? .22 : .16, 0, k === 'snow' || k === 'cap' ? M2.ivory() : gold); }); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()); m.scale.setScalar(1.05 / sz.y); m.position.set(1.02, .06 - bb.min.y * 1.05 / sz.y, .92); m.rotation.y = -.2; G.add(m); add(cyl(.028, .028, .95), gold, 1.5, 2.86, -.24); const f = new THREE.Shape(); f.moveTo(0, 0); f.quadraticCurveTo(.3, .1, .62, -.16); f.quadraticCurveTo(.3, -.2, 0, -.4); f.closePath(); const fl = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: .03, bevelEnabled: true, bevelThickness: .01, bevelSize: .01 }), lac('#c8182c', .3)); fl.position.set(1.52, 3.3, -.25); G.add(fl); st(rep(1000, 4), -1.3, .86, .5); st(rep(100, 6), -.42, .98, .5); cy = 1.5; }
    else if (id === 'bac') { await up(C('9', 'd'), -.74, 1.2, -.25, .1, .12); await up(C('K', 'c'), .74, 1.2, -.25, -.1, -.12); for (const [t, c, x] of [['P', '#123f9c', -.66], ['B', '#a01226', .66]]) { const m = medallion(.5, c, gold, lac(c, .2)), l = textMesh(t, 'serif', .52, .08, gold, .014); l.position.z = .02; m.add(l); m.position.set(x, .52, .98); m.rotation.x = -.16; G.add(m); } }
    else if (id === 'ez') { await up(C('8', 's'), .72, 1.2, -.3, -.13); await up(C('7', 'h'), -.72, 1.2, -.3, .13); badge('dragon-head', '#9c1020', -.68, .62, .94, .62); badge('panda', '#0e1218', .68, .62, .94, .62, -.12, 0, M2.ivory()); }
    else if (id === 'poker') { await up(C('A', 'h'), .36, 1.2, -.5, -.18); await up(C('A', 's'), -.4, 1.18, -.2, .12); st(rep(1000, 6), -1.38, .3, .5); st(rep(100, 8), 1.36, .1, .5); st(rep(500, 4), 1.02, 1.05, .5); st(rep(25, 3), -.98, 1.12, .5); const q = new THREE.Group(); add(cyl(.42, .42, .14), M2.ivory(), 0, 0, 0, 0, 0, 0, q); const l = textMesh('D', 'cond', .42, .03, lac('#101014'), .004); l.rotation.x = -Math.PI / 2; l.position.y = .07; q.add(l); q.position.set(0, .24, 1.35); q.rotation.x = .55; G.add(q); }
    else if (id === 'rou') { const wl = wheel(); wl.userData.dropBall(17, .3); wl.scale.setScalar(.92); wl.position.set(0, 1.08, 0); wl.rotation.set(.82, 0, 0); G.add(wl); st(rep(100, 3), 1.6, 1.15, .4); st(rep(5, 4), -1.6, 1.15, .4); cy = 1.1; }
    else if (id === 'craps') { const red = new THREE.MeshPhysicalMaterial({ color: '#c30d22', roughness: .1, clearcoat: 1, clearcoatRoughness: .03 }), wh = lac('#fbfaf4', .3); dice(red, wh, [5, 6, 4, 3], -.68, .86, .1, [.1, .5, .16], 1.32); dice(red, wh, [2, 5, 6, 1], .86, 1.62, -.25, [.5, -.6, .35], 1.2); st(rep(25, 4), 1.35, .75, .46); st(rep(500, 3), -1.5, 1.02, .42); }
    else if (id === 'crapless') { const bl = new THREE.MeshPhysicalMaterial({ color: '#0c0d14', roughness: .1, clearcoat: 1, clearcoatRoughness: .03 }); dice(bl, gold, [6, 5, 3, 2], -.8, 1.0, -.1, [.12, .45, .1], 1.28); dice(bl, gold, [6, 4, 5, 1], .8, 1.24, -.2, [.35, -.5, -.18], 1.24); const p = medallion(.52, '#132a5c', gold, lac('#15357a', .2)), i2 = iconMesh('infinity', .74, .09, gold, .014); i2.position.z = .02; p.add(i2); p.position.set(0, .54, 1.15); p.rotation.x = -.16; G.add(p); }
    else if (id === 'bingo') { // a stamped card, the dauber that did it and three called balls
      const c = bingoCard([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [0, 4], [1, 4], [2, 4], [3, 4], [3, 1], [1, 0]]); c.scale.setScalar(1.12); c.position.set(-.42, 1.32, -.5); c.rotation.set(-.14, .16, .07, 'YXZ'); G.add(c);
      const d = bingoDauber('#d6283c'); d.scale.setScalar(.92); d.position.set(1.14, .02, .5); d.rotation.set(-.06, -.12, -.1); G.add(d);
      for (const [l, n, x, z, R, ry, rx] of [['B', 7, -1.18, .86, .46, .22, -.08], ['G', 53, -.18, 1.12, .46, -.12, -.1], ['O', 68, .62, 1.42, .33, -.3, -.14]]) { const b = bingoBall(l, n, R); b.position.set(x, R, z); b.rotation.set(rx, ry, .06); G.add(b); } cy = 1.3; }
    else if (['dragon', 'fire', 'goal', 'peak', 'blow', 'plains', 'oil'].includes(id)) { // a slot cabinet in the machine's own colours, its real symbols on the screen
      const T = { dragon: ['#0b6b46', '#39ffb0', '#0a1712', ['P1', 'W', 'P2', 'P3', 'O', 'P4', 'W', 'P1', 'O', 'A', 'P2', 'O', 'P4', 'W', 'P3']], fire: ['#a11208', '#ff8a2a', '#1a0705', ['P2', 'Or', 'P1', 'W', 'P3', 'Og', 'P1', 'W', 'P4', 'Ob', 'P3', 'P2', 'Oy', 'P1', 'S']], goal: ['#1240a8', '#4fd8ff', '#050a1c', ['P1', 'P2', 'W', 'O', 'P3', 'P4', 'W', 'P1', 'O', 'P2', 'S', 'P3', 'O', 'W', 'P1']], peak: ['#14509c', '#9fe0ff', '#0a1c38', ['P1', 'W', 'P2', 'S', 'P3', 'Oc', 'W', 'P1', 'Oh', 'P2', 'P4', 'P3', 'S', 'W', 'Ol']], blow: ['#a8481c', '#ffd23a', '#2a1238', ['P1', 'O', 'P3', 'W', 'P2', 'O', 'W', 'O', 'P1', 'S', 'P3', 'P2', 'S', 'O', 'P4']], plains: ['#8a3f14', '#8fc8ff', '#14102a', ['P1', 'P4', 'P1', 'W', 'P1', 'P2', 'P1', 'W', 'S', 'P3', 'W', 'P1', 'P2', 'P1', 'S']], oil: ['#1b5f6a', '#ffc53a', '#0c161c', ['P1', 'O', 'P3', 'W', 'P2', 'S', 'O', 'W', 'P1', 'P4', 'P2', 'W', 'S', 'P1', 'O']] }[id];
      const im = async n => { const i2 = new Image(); i2.src = `/src/img/${n}.webp`; await i2.decode(); return i2; }; const [c, g] = cv(1000, 640); g.drawImage(await im('sl-bg-' + id), 0, 0, 1000, 640); g.fillStyle = id === 'peak' ? 'rgba(6,20,48,.82)' : 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 1000, 640);
      for (let i = 0; i < 15; i++) { const x = 18 + (i % 5) * 194, y = 18 + Math.floor(i / 5) * 203, gr = g.createLinearGradient(0, y, 0, y + 196); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, 186, 196, 16); g.fill(); const s2 = T[3][i], f = `sl-${id}-${s2}`; g.drawImage(await im(f), x + 3, y + 8, 180, 180); }
      const M = new THREE.Group(), blk = lac('#0b0b10', .13), col = lac(T[0], .16), sm = new THREE.MeshPhysicalMaterial({ map: tex(c), emissiveMap: tex(c), emissive: '#ffffff', emissiveIntensity: .75, roughness: .12, clearcoat: 1 }), lit = glow(T[1], 4), A = (...a) => add(...a, M);
      A(rbox(2.5, 1.15, 1.35, .1), blk, 0, .58, 0, 0, 0, 0); A(rbox(2.36, 2.1, .7, .1), col, 0, 2.05, -.3, 0, 0, 0); A(rbox(2.52, .16, .8, .05), gold, 0, 1.13, -.24, 0, 0, 0); // belly and screen housing
      A(new THREE.PlaneGeometry(2.06, 1.32), sm, 0, 2.02, .075, 0, 0, 0); for (const [x, y, a, b2] of [[0, 2.72, 2.2, .06], [0, 1.32, 2.2, .06], [-1.08, 2.02, .06, 1.44], [1.08, 2.02, .06, 1.44]]) A(rbox(a, b2, .1, .02), gold, x, y, .08, 0, 0, 0);
      for (const sd of [-1, 1]) { A(rbox(.07, 2.05, .07, .03), lit, sd * 1.2, 2.05, .06, 0, 0, 0); A(rbox(.06, .95, .06, .03), lit, sd * 1.24, .58, .66, 0, 0, 0); }
      A(rbox(2.4, .16, .78, .06), blk, 0, 1.12, .5, .3, 0, 0); A(rbox(2.44, .05, .06, .02), gold, 0, 1.02, .9, 0, 0, 0); A(cyl(.17, .17, .1, 48), glow('#ff3b30', 1.2), .82, 1.23, .56, .3, 0, 0); A(new THREE.TorusGeometry(.18, .03, 16, 60), gold, .82, 1.25, .57, .3 + Math.PI / 2, 0, 0); for (let i = 0; i < 4; i++) A(rbox(.27, .08, .2, .03), glow('#ffd37a', .9), -.92 + i * .36, 1.22, .55, .3, 0, 0);
      const pl = textMesh({ dragon: 'JADE DRAGON', fire: 'FIRECRACKER', goal: 'TURBO STRIKERS', peak: 'POWDER PEAK', blow: 'BLOWDOWN', plains: 'THUNDER PLAINS', oil: 'BLACK GOLD' }[id], 'cond', .3, .05, gold, .01, 2.1); pl.position.set(0, .55, .69); M.add(pl);
      if (id === 'peak') { const tp = new THREE.Group(); pkBuilding(tp, 'C2'); tp.scale.setScalar(.66); tp.position.set(0, 3.2, -.2); M.add(tp); const KK = pkKit(M); KK.lumps(-1.15, 1.15, 3.1, .06, .1, 13); } else { // the stand for the flat printed sign with the machine's own 2D star; render.py sets the sign itself on it (art/ink/signs)
        A(rbox(1.5, .1, .34, .04), gold, 0, 3.12 - .02, -.06, 0, 0, 0);
      } if (id === 'peak') for (const sd of [-1, 1]) A(rbox(.72, .2, .4, .06), gold, sd * .78, 3.18, -.3, 0, 0, sd * -.2);
      M.scale.setScalar(1.02); M.rotation.y = -.34; M.position.set(0, 0, -.1); G.add(M); st(rep(id === 'dragon' ? 25 : id === 'fire' ? 5 : id === 'peak' ? 1000 : 500, 3), 1.62, 1.0, .4); cy = 1.74; }
    else { const bar = (x, y, z, ry) => { const b = add(new THREE.CylinderGeometry(.27, .36, 1.25, 4, 1), gold, x, y, z, 0, ry, 0); b.rotation.set(0, 0, 0); b.geometry = b.geometry.clone().rotateY(Math.PI / 4).rotateZ(Math.PI / 2).scale(1, .72, 1); b.geometry.computeVertexNormals(); b.rotation.y = ry; };
      if (id === 's0') { st(rep(5, 6), -.62, .15, .62); st(rep(25, 4), .72, .1, .62); st(rep(1, 3), .1, 1.12, .62); lean(5, -1.25, .5, 1.12, -.25, .3, 0, .5); }
      if (id === 's1') { st(rep(100, 9), -.98, -.1, .58); st(rep(500, 11), .22, -.4, .58); st(rep(1000, 6), 1.3, .05, .58); st(rep(100, 4), -.34, 1.02, .58); st(rep(500, 3), .92, 1.12, .58); }
      if (id === 's2') { st(rep(25000, 11), -1.05, -.35, .56); st(rep(100000, 13), .1, -.6, .56); st(rep(500000, 9), 1.22, -.3, .56); bar(-.55, .2, 1.05, .15); bar(.78, .2, 1.0, -.12); bar(.12, .56, 1.0, .04); }
      if (id === 's3') { st(rep(1000000, 9), -1.25, -.25, .54); st(rep(5000000, 9), 1.25, -.25, .54); st(rep(10000000, 5), 0, -.1, .74); const k = iconMesh('jewel-crown', 1.5, .3, gold, .03); k.position.set(0, 1.93, -.05); G.add(k); bar(-.72, .2, 1.15, .2); bar(.72, .2, 1.15, -.2); lean(10000000, 0, .55, 1.3, -.18, 0, 0, .55); }
      cy = 1.05; }
    scene.add(G);
    lamp(scene, -5, 8, 7, 0, 0, 170, .55, '#fff0dc'); lamp(scene, 6, 5, 3, 0, 0, 90, .6, '#b9cfff'); lamp(scene, 0, 6, -7, 0, 0, 120, .7, '#ffdca8');
    const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100); const slot7 = ['peak', 'blow', 'dragon', 'fire', 'goal', 'plains', 'oil'].includes(id), D = slot7 ? 14.7 : id === 'smt' ? 12.6 : 11.4; if (slot7) cy = 1.93; /* the chalet on top makes it the tallest */ cam.position.set(0, cy + 2.35, D); cam.lookAt(0, cy - .06, 0); softbox(scene, cam, 9, 7, 2.1, [-2.2, 1.6, 0]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 5 });
  },
});
// ---------- bingo (Dec 26): paper card, numbered balls and the dauber ----------
const bgFonts = () => Promise.all(['700 60px Cinzel', '700 60px "Barlow Condensed"', '800 60px "Barlow Condensed"'].map(f => document.fonts.load(f)));
const BG_COL = { B: '#1f63d8', I: '#d3222f', N: '#6b7688', G: '#1c9a4b', O: '#ee8a12' };
function bingoBall(letter, num, R = .5) { // a glossy ball with a white window; num = null leaves the window empty (the game prints the number)
  const [c, g] = cv(2048, 1024); g.fillStyle = BG_COL[letter]; g.fillRect(0, 0, 2048, 1024); g.fillStyle = '#fbfaf5'; g.beginPath(); g.ellipse(512, 512, 205, 205, 0, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = BG_COL[letter]; g.beginPath(); g.ellipse(512, 512, 178, 178, 0, 0, 7); g.stroke();
  if (num != null) { g.fillStyle = '#17181c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 92px "Barlow Condensed"'; g.fillText(letter, 512, 432); g.font = '800 170px "Barlow Condensed"'; g.fillText(num, 512, 548); }
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .16, clearcoat: 1, clearcoatRoughness: .04 })); return m;
}
function bingoDauber(col) { // the tip touches the origin and the bottle stands up from it
  const rare = { gold: '#b0780f', glitter: '#c4247e', prism: '#2f56e0' }[col] ? col : ''; if (rare) col = { gold: '#b0780f', glitter: '#c4247e', prism: '#2f56e0' }[rare]; // the earned ones: real metal, glitter in clear plastic, every ink at once
  const skin = () => { const [c, g] = cv(1024, 512); if (rare === 'prism') { const q = g.createLinearGradient(0, 512, 0, 0); [['#e42846', 0], ['#f07a0e', .18], ['#f2c21c', .34], ['#1ea050', .5], ['#0096b0', .64], ['#2c5ce2', .8], ['#8c34d6', 1]].forEach(([k, o]) => q.addColorStop(o, k)); g.fillStyle = q; g.fillRect(0, 0, 1024, 512); } else { g.fillStyle = '#d42a8c'; g.fillRect(0, 0, 1024, 512); for (let i = 0; i < 5200; i++) { g.fillStyle = pick(['#ffd9f0', '#ffe28a', '#ff8ad0', '#fff', '#8a2ae0', '#ffb8e4']); g.globalAlpha = .55 + rnd() * .45; const s = 1.5 + rnd() * 5; g.save(); g.translate(rnd() * 1024, rnd() * 512); g.rotate(rnd() * 6); g.fillRect(-s / 2, -s / 2, s, s); g.restore(); } g.globalAlpha = 1; } return tex(c, true, 1); };
  const G = new THREE.Group(), pl = rare === 'gold' ? new THREE.MeshPhysicalMaterial({ color: '#f0b646', metalness: 1, roughness: .17, clearcoat: .5, side: THREE.DoubleSide }) : new THREE.MeshPhysicalMaterial(rare ? { map: skin(), roughness: .14, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide } : { color: col, roughness: .2, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), wh = new THREE.MeshPhysicalMaterial({ color: '#f4f2ec', roughness: .35, clearcoat: .6, side: THREE.DoubleSide }), wet = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(col).multiplyScalar(.62), roughness: .3, clearcoat: .9, clearcoatRoughness: .2, side: THREE.DoubleSide });
  const lathe = (P, m) => { const q = new THREE.Mesh(new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 96), m); G.add(q); return q; };
  lathe([[0, 0], [.17, .004], [.22, .03], [.24, .08], [.24, .2]], wet); // the felt tip, soaked
  lathe([[.24, .16], [.3, .17], [.31, .2], [.31, .34], [.36, .36], [.37, .4], [.37, .56], [.34, .6]], wh); // the collar
  lathe([[.34, .58], [.44, .64], [.5, .74], [.52, .86], [.52, 2.0], [.5, 2.1], [.43, 2.18], [.3, 2.22], [0, 2.23]], pl);
  const [c, g] = cv(1024, 480); g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, 1024, 480); g.fillStyle = col; g.fillRect(0, 0, 1024, 52); g.fillRect(0, 428, 1024, 52); g.fillStyle = '#c99a35'; g.fillRect(0, 56, 1024, 8); g.fillRect(0, 416, 1024, 8);
  for (const x of [256, 768]) { g.fillStyle = '#1b2130'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 118px "Cinzel"'; g.fillText('SUMMIT', x, 206, 440); g.font = '800 76px "Barlow Condensed"'; g.fillStyle = col; g.fillText('B I N G O', x, 326); }
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(.527, .527, .86, 128, 1, true), new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .42, clearcoat: .5, side: THREE.DoubleSide })); lb.position.y = 1.42; lb.rotation.y = Math.PI * .5; G.add(lb); return G;
}
function bingoCard(daubs) { // a sheet of bingo paper, 1.9 wide, standing
  const W = 900, H = 1060, [c, g] = cv(W, H); g.fillStyle = '#eef4fd'; g.fillRect(0, 0, W, H); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${40 + rnd() * 60},${60 + rnd() * 60},${100 + rnd() * 60},${rnd() * .07})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 2); }
  g.fillStyle = '#1b56bd'; g.fillRect(36, 36, W - 72, 160); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 128px "Cinzel"'; [...'BINGO'].forEach((l, i) => g.fillText(l, 36 + 82.8 + i * 165.6, 122));
  const N = [[7, 22, 41, 53, 68], [3, 18, 35, 49, 74], [12, 27, 0, 60, 61], [9, 30, 38, 46, 70], [14, 16, 44, 57, 66]]; g.strokeStyle = '#274a86'; g.lineWidth = 5;
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const X = 36 + x * 165.6, Y = 204 + y * 163; g.strokeRect(X, Y, 165.6, 163); g.fillStyle = '#141a26'; g.font = '700 98px "Barlow Condensed"'; if (N[y][x]) g.fillText(N[y][x], X + 82.8, Y + 86); else { g.font = '800 44px "Barlow Condensed"'; g.fillText('FREE', X + 82.8, Y + 86); } }
  g.globalCompositeOperation = 'multiply'; for (const [x, y] of daubs) { const X = 36 + x * 165.6 + 82.8 + (rnd() - .5) * 22, Y = 204 + y * 163 + 82 + (rnd() - .5) * 20; g.fillStyle = 'rgba(214,40,60,.78)'; g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283, r = 66 + Math.sin(a * 5 + x) * 2.4 + (rnd() - .5) * 2.6; g.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); } g.fill(); }
  const m = new THREE.Group(); m.add(new THREE.Mesh(new RoundedBoxGeometry(1.9, 2.24, .03, 3, .01), new THREE.MeshPhysicalMaterial({ color: '#dfe8f6', roughness: .85 }))); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.885, 2.225), new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .8 })); f.position.z = .017; m.add(f); return m;
}
Object.assign(SCENES, {
  // `ball:B` … the five called balls; `daub:#hex` the bottle you hold, tip at the lower left corner. Clear background.
  async bgpiece(w, h, arg) {
    await bgFonts(); rng = 77; const [k, a] = arg.split(':'), { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = .86; scene.environment = await hdri('studio'); scene.environmentIntensity = .9; scene.environmentRotation.set(0, 1.35, 0);
    const cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); lamp(scene, -5, 8, 7, 0, 0, 170, .55, '#fff0dc'); lamp(scene, 6, 5, 3, 0, 0, 90, .6, '#b9cfff');
    if (k === 'ball') { const b = bingoBall(a, null, 1); scene.add(b); cam.position.set(0, 0, 5.86); cam.lookAt(0, 0, 0); softbox(scene, cam, 6, 5, 1.7, [-3.2, 3, 0]); }
    else { const d = bingoDauber(a); d.rotation.set(.1, .06, -.62); scene.add(d); cam.position.set(.66, .93, 6.9); cam.lookAt(.66, .93, 0); softbox(scene, cam, 7, 6, 1.9, [-2.4, 1.8, 0]); }
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 4, tb: 4 });
  },
});
// ---- Brand 2.0: the Altitude emblem (an A that is a snow-capped summit), the wordmark and the app icon ----
function summitShapes() {
  const A = new THREE.Shape(); // the A: two legs meeting at the summit, a ridge for the crossbar
  A.moveTo(-.62, -.62); A.lineTo(-.03, .74); A.lineTo(.03, .74); A.lineTo(.62, -.62); A.lineTo(.4, -.62); A.lineTo(.21, -.17); A.lineTo(-.21, -.17); A.lineTo(-.4, -.62); A.closePath();
  const hole = new THREE.Path(); hole.moveTo(-.13, .02); hole.lineTo(0, .34); hole.lineTo(.13, .02); hole.closePath(); A.holes.push(hole);
  const left = new THREE.Shape(); left.moveTo(-.98, -.62); left.lineTo(-.6, .02); left.lineTo(-.44, -.16); left.lineTo(-.28, -.62); left.closePath();
  const right = new THREE.Shape(); right.moveTo(.98, -.62); right.lineTo(.64, .16); right.lineTo(.5, -.02); right.lineTo(.3, -.62); right.closePath();
  const snow = new THREE.Shape(); snow.moveTo(-.135, .43); snow.lineTo(-.03, .74); snow.lineTo(.03, .74); snow.lineTo(.135, .43); snow.lineTo(.07, .48); snow.lineTo(.0, .41); snow.lineTo(-.06, .49); snow.closePath();
  return { A, left, right, snow };
}
const ext = (sh, depth, bevel, mat) => { const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 6, curveSegments: 8 }); const m = new THREE.Mesh(g, mat); return m; };
function emblem(k = 1) { // the summit A with its two lower peaks, a platinum snow cap and a diamond spark
  const g = new THREE.Group(), S = summitShapes(), gold = new THREE.MeshPhysicalMaterial({ color: '#e7b24a', metalness: 1, roughness: .24, clearcoat: .35, clearcoatRoughness: .2 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#b07a2c', metalness: 1, roughness: .38 }), plat = new THREE.MeshPhysicalMaterial({ color: '#f3f6fa', metalness: 1, roughness: .18 });
  const l = ext(S.left, .12, .03, dark), rr = ext(S.right, .12, .03, dark); l.position.z = rr.position.z = -.05; g.add(l, rr);
  g.add(ext(S.A, .2, .045, gold)); const sn = ext(S.snow, .05, .015, plat); sn.position.z = .245; g.add(sn);
  const spark = new THREE.Mesh(BRILLIANT, gemMat('#bfe9ff')); spark.scale.setScalar(1.25); spark.rotation.x = Math.PI / 2; spark.position.set(.52, .55, .12); g.add(spark);
  const bz = new THREE.Mesh(new THREE.TorusGeometry(.11, .018, 12, 40), plat); bz.position.set(.52, .55, .1); g.add(bz);
  g.scale.setScalar(k); return g;
}
Object.assign(SCENES, {
  // the emblem on a navy enamel medallion (menus, profile, loading); arg 'tile' puts it on a rounded square for the app icon
  async logo(w, h, arg) {
    const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = 1; scene.environment = await hdri('studio'); scene.environmentIntensity = .5; rng = 7;
    const grp = new THREE.Group(), tile = arg === 'tile', rimM = new THREE.MeshPhysicalMaterial({ color: '#e7b24a', metalness: 1, roughness: .2, side: THREE.DoubleSide });
    const [fc, fg] = cv(1024, 1024), [hc, hg] = cv(1024, 1024); let gr = fg.createRadialGradient(470, 360, 30, 512, 512, 640); gr.addColorStop(0, '#1d3a72'); gr.addColorStop(.55, '#0c1a3a'); gr.addColorStop(1, '#040916'); fg.fillStyle = gr; fg.fillRect(0, 0, 1024, 1024);
    hg.fillStyle = '#808080'; hg.fillRect(0, 0, 1024, 1024); hg.translate(512, 512); hg.lineWidth = 2.2;
    for (let q = 0; q < 50; q++) { hg.strokeStyle = q % 2 ? '#a2a2a2' : '#5e5e5e'; hg.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, rr = 30 + q * 10 + Math.sin(a * 30 + q * .5) * 4; i ? hg.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : hg.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } hg.stroke(); }
    const faceM = new THREE.MeshPhysicalMaterial({ map: tex(fc, true, 1), normalMap: heightNormal(hc, 3), normalScale: new THREE.Vector2(.4, .4), roughness: .32, clearcoat: .6, clearcoatRoughness: .08 }); // deep navy enamel: the gold reads at any size
    if (tile) { // a rounded enamel tile with a gold border, filling the square
      const sh = new THREE.Shape(), R = 1.08, c = .34; sh.moveTo(-R + c, -R); sh.lineTo(R - c, -R); sh.quadraticCurveTo(R, -R, R, -R + c); sh.lineTo(R, R - c); sh.quadraticCurveTo(R, R, R - c, R); sh.lineTo(-R + c, R); sh.quadraticCurveTo(-R, R, -R, R - c); sh.lineTo(-R, -R + c); sh.quadraticCurveTo(-R, -R, -R + c, -R);
      const base = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .1, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 6 }), rimM); base.position.z = -.2; grp.add(base);
      const inner = new THREE.Shape(), Ri = .98, ci = .28; inner.moveTo(-Ri + ci, -Ri); inner.lineTo(Ri - ci, -Ri); inner.quadraticCurveTo(Ri, -Ri, Ri, -Ri + ci); inner.lineTo(Ri, Ri - ci); inner.quadraticCurveTo(Ri, Ri, Ri - ci, Ri); inner.lineTo(-Ri + ci, Ri); inner.quadraticCurveTo(-Ri, Ri, -Ri, Ri - ci); inner.lineTo(-Ri, -Ri + ci); inner.quadraticCurveTo(-Ri, -Ri, -Ri + ci, -Ri);
      const ig = new THREE.ShapeGeometry(inner, 24); ig.computeBoundingBox(); const uv = ig.attributes.uv, P = ig.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (P.getX(i) + 1) / 2, (P.getY(i) + 1) / 2);
      const face = new THREE.Mesh(ig, faceM); face.position.z = -.04; grp.add(face);
      grp.add(emblem(.78));
    } else {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .1, 160), faceM); disc.rotation.x = Math.PI / 2; disc.position.z = -.05; grp.add(disc);
      const prof = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * (1 - i / 24); prof.push(new THREE.Vector2(.99 + Math.cos(a) * .1, .03 + Math.sin(a) * .13)); } prof.unshift(new THREE.Vector2(.88, -.08)); prof.push(new THREE.Vector2(1.1, -.08));
      const rim = new THREE.Mesh(new THREE.LatheGeometry(prof, 200), rimM); rim.rotation.x = Math.PI / 2; grp.add(rim);
      const bead = new THREE.Mesh(new THREE.TorusGeometry(.865, .018, 16, 220), rimM); grp.add(bead);
      grp.add(emblem(.66));
    }
    scene.add(grp);
    const cam = new THREE.PerspectiveCamera(13, w / h, .1, 100); cam.position.set(0, 0, tile ? 10 : 10.4); cam.lookAt(0, 0, 0);
    softbox(scene, cam, 6, 5, 5, [-6.5, 5.5, -2]); softbox(scene, cam, 2.5, 9, 3.2, [7, -1.5, -3], '#dfe9ff');
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 8 });
  },
  // the wordmark: ALTITUDE in raised gold capitals
  async wordmark(w, h, arg) {
    await loadSla(); const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = 1; scene.environment = await hdri('studio'); scene.environmentIntensity = .9;
    const gold = new THREE.MeshPhysicalMaterial({ color: '#e7b24a', metalness: 1, roughness: .22, clearcoat: .3 }), g = new THREE.Group();
    const word = String(arg || 'ALTITUDE'), F = SLA.fonts.serif; let x = 0; const parts = [];
    for (const ch of word) { const m = textMesh(ch, 'serif', 1, .22, gold, .035, 9); m.position.x = x + m.userData.w / 2; parts.push(m); x += m.userData.w + .42; }
    for (const m of parts) { m.position.x -= (x - .42) / 2; g.add(m); }
    scene.add(g); const span = x - .42;
    const cam = new THREE.OrthographicCamera(-span / 2 - .2, span / 2 + .2, (span / 2 + .2) * h / w, -(span / 2 + .2) * h / w, .1, 100); cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0);
    const pc = new THREE.PerspectiveCamera(20, w / h, .1, 100); pc.position.set(0, 0, 10);
    softbox(scene, pc, 14, 4, 6, [-6, 6, -2]); softbox(scene, pc, 4, 8, 4, [9, -2, -3], '#dfe9ff');
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5 });
  },
});
// ---- Powder Peak Tycoon (2.1): a ski resort built as little models on snow: buildings with one to three stars, the snowcat, the
// reel symbols, the spaces of the trail, the Grand Lodge and the mountain itself. Everything is our own design. ----
const PKM = { snow: () => new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', roughness: .85, sheen: .4, sheenRoughness: .5, sheenColor: new THREE.Color('#cfe0ff') }), wood: (c = '#6b4022') => new THREE.MeshStandardMaterial({ color: c, roughness: .75 }), steel: (c = '#c9d2de', ro = .32) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: ro }),
  lac: (c, ro = .22) => new THREE.MeshPhysicalMaterial({ color: c, roughness: ro, clearcoat: 1, clearcoatRoughness: .06 }), glow: (c = '#ffb14a', i = 3) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .5 }), glass: () => new THREE.MeshPhysicalMaterial({ color: '#0d1c30', roughness: .06, metalness: .3, clearcoat: 1 }), stone: (c = '#6d7280') => new THREE.MeshStandardMaterial({ color: c, roughness: .95, flatShading: true }),
  water: () => new THREE.MeshPhysicalMaterial({ color: '#2fc6cf', roughness: .06, clearcoat: 1, emissive: '#0d8f9e', emissiveIntensity: .55 }) };
function pkKit(G) {
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to = G) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const box = (a, b, c, k = .03) => new RoundedBoxGeometry(a, b, c, 3, Math.min(k, a / 2.1, b / 2.1, c / 2.1)), cyl = (a, b, h, n = 40) => new THREE.CylinderGeometry(a, b, h, n), M = PKM, snow = M.snow(), steel = M.steel(), dark = M.wood('#2a170c'), gold = new THREE.MeshPhysicalMaterial({ color: '#f3bf55', metalness: 1, roughness: .33, clearcoat: .25, clearcoatRoughness: .2, emissive: '#6b4206', emissiveIntensity: .5 });
  const rod = (a, b, r, mat, to = G) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = add(cyl(r, r, A.distanceTo(B), 14), mat, 0, 0, 0, 0, 0, 0, to); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m; };
  // a drift of snow for things to stand on: a flattened, lumpy dome
  const mound = (R, H, seed = 1, x = 0, z = 0) => { const g = new THREE.SphereGeometry(1, 120, 60), P = g.attributes.position; for (let i = 0; i < P.count; i++) { let a = P.getX(i), y = P.getY(i), c = P.getZ(i); const an = Math.atan2(c, a), k = 1 + fbm(Math.cos(an) * 1.6 + seed, Math.sin(an) * 1.6, 4) * .2; a *= R * k; c *= R * k; y = y > 0 ? H * Math.tanh(y * 3.2) + fbm(a * 1.4 + seed, c * 1.4, 4) * .07 * Math.min(1, y * 4) : y * H * .55; P.setXYZ(i, a, y, c); } g.computeVertexNormals(); return add(g, snow, x, -H, z); };
  const lumps = (x0, x1, y, z, r = .06, n = 9, ax = 'x') => { for (let i = 0; i < n; i++) { const t = x0 + (x1 - x0) * (i + .5) / n, q = r * (.75 + rnd() * .55), m = add(new THREE.SphereGeometry(q, 16, 12), snow, ax === 'x' ? t : y, ax === 'x' ? y : t, z); m.scale.set(1.5, .8, 1.1); } };
  const pine = (x, z, h, y = 0) => { const g = new THREE.Group(), gm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.39 + rnd() * .03, .5, .13 + rnd() * .04), roughness: .9 }); add(cyl(h * .035, h * .05, h * .22, 10), dark, 0, h * .1, 0, 0, 0, 0, g);
    const n = 5; for (let i = 0; i < n; i++) { const t = i / (n - 1), R = h * .27 * (1 - t * .72), hh = h * .34 * (1 - t * .3), yy = h * (.2 + t * .56), geo = new THREE.ConeGeometry(R, hh, 26, 1, false), P = geo.attributes.position; for (let k = 0; k < P.count; k++) if (P.getY(k) < 0) { const an = Math.atan2(P.getZ(k), P.getX(k)), w = 1 + .16 * Math.sin(an * 9 + i); P.setXYZ(k, P.getX(k) * w, P.getY(k) - .05 * h * (w - 1) * 3, P.getZ(k) * w); } geo.computeVertexNormals();
      const c = add(geo, gm, 0, yy + hh * .5 - h * .06, 0, 0, rnd() * 6, 0, g), s = add(geo, snow, 0, c.position.y + h * .035, 0, 0, c.rotation.y + .17, 0, g); s.scale.setScalar(.86); } g.position.set(x, y, z); G.add(g); return g; };
  const gable = (w, d, h, x, y, z, over = .16, roofM = dark, to = G) => { const sl = Math.hypot(w / 2 + over, h * (1 + 2 * over / w)), an = Math.atan2(h, w / 2); for (const sd of [-1, 1]) { add(box(sl, .07, d + over * 2), roofM, sd * (w / 4 + over / 2), y + h / 2 - over * h / w, z, 0, 0, -sd * an, to).position.x += x; const s = add(box(sl * .98, .1, d + over * 2 - .04, .05), snow, sd * (w / 4 + over / 2) + sd * Math.sin(an) * .08, y + h / 2 - over * h / w + Math.cos(an) * .08, z, 0, 0, -sd * an, to); s.position.x += x; }
    const rc = add(cyl(.085, .085, d + over * 2 - .06, 24), snow, x, y + h + .075, z, Math.PI / 2, 0, 0, to); rc.scale.set(1.25, 1, .8); for (const e of [-1, 1]) add(new THREE.SphereGeometry(.085, 18, 12), snow, x, y + h + .075, z + e * (d / 2 + over - .03), 0, 0, 0, to).scale.set(1.25, .8, 1);
    const t = new THREE.Shape(); t.moveTo(-w / 2, 0); t.lineTo(0, h); t.lineTo(w / 2, 0); return t; };
  const win = (x, y, z, w = .16, h = .2, to = G, i = 2.6) => { add(box(w, h, .02, .008), M.glow('#ffb552', i), x, y, z, 0, 0, 0, to); add(box(w + .05, .03, .035, .01), dark, x, y - h / 2 - .01, z, 0, 0, 0, to); add(box(.018, h, .03, .005), dark, x, y, z + .006, 0, 0, 0, to); add(box(w, .018, .03, .005), dark, x, y + h * .1, z + .006, 0, 0, 0, to); };
  const cabin = (x, y, z, w, d, h, rh, wall = '#7a4a28', ry = 0) => { const g = new THREE.Group(), wm = M.wood(wall); add(box(w + .08, .12, d + .08), M.stone('#7b8090'), 0, .06, 0, 0, 0, 0, g); add(box(w, h, d, .02), wm, 0, .12 + h / 2, 0, 0, 0, 0, g); for (let i = 1; i < 6; i++) add(box(w + .012, .014, d + .012, .004), dark, 0, .12 + h * i / 6, 0, 0, 0, 0, g);
    const t = gable(w, d, rh, 0, .12 + h, 0, .14, dark, g); add(new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false }), wm, 0, .12 + h, -d / 2, 0, 0, 0, g); g.position.set(x, y, z); g.rotation.y = ry; G.add(g); return g; };
  const flag = (x, y, z, h, col) => { rod([x, y, z], [x, y + h, z], .016, gold); add(new THREE.SphereGeometry(.035, 16, 12), gold, x, y + h, z); const s = new THREE.PlaneGeometry(.36, .2, 24, 4), P = s.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) + .18) * 14) * .03); s.computeVertexNormals(); const m = M.lac(col, .5); m.side = THREE.DoubleSide; add(s, m, x + .19, y + h - .12, z); };
  const rock = (x, y, z, s, sd = 1) => { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); v.multiplyScalar(.82 + ridged(v.x * 1.3 + sd, v.y * 1.3 + v.z, 3) * .5); P.setXYZ(i, v.x * s * 1.25, v.y * s * .85, v.z * s); } g.computeVertexNormals(); const a = rnd() * 6; add(g, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.6, .1, .3 + rnd() * .12), roughness: .95, flatShading: true }), x, y, z, 0, a, 0); const c = add(new THREE.SphereGeometry(s * .82, 20, 14), snow, x, y + s * .52, z, 0, a, 0); c.scale.set(1.2, .5, .95); };
  const lampPost = (x, z, h = .5, y = 0) => { rod([x, y, z], [x, y + h, z], .016, dark); add(new THREE.SphereGeometry(.05, 20, 14), M.glow('#ffc46a', 5), x, y + h + .04, z); add(new THREE.ConeGeometry(.075, .05, 20), dark, x, y + h + .1, z); };
  return { add, box, cyl, rod, mound, lumps, pine, gable, win, cabin, flag, lampPost, rock, snow, steel, dark, gold, M };
}
function pkCar(K, x, y, z, k = 1, col = '#c81e2b', ry = 0) { // a gondola cabin on its hanger; the cable passes at the origin
  const { add, box, cyl, gold, steel, M } = K, g = new THREE.Group(); add(box(.5, .5, .42, .12), M.lac(col), 0, -.72, 0, 0, 0, 0, g); add(box(.515, .22, .32, .05), M.glass(), 0, -.64, 0, 0, 0, 0, g); add(box(.36, .22, .435, .05), M.glass(), 0, -.64, 0, 0, 0, 0, g); add(box(.52, .035, .44, .015), gold, 0, -.8, 0, 0, 0, 0, g); add(box(.42, .07, .34, .03), K.snow, 0, -.455, 0, 0, 0, 0, g);
  add(cyl(.022, .022, .46), steel, 0, -.24, 0, 0, 0, 0, g); add(box(.2, .05, .06), steel, 0, -.02, 0, 0, 0, 0, g); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(k); g.name = 'car'; (K.G || g.parent || null); return g; }
function pkPylon(K, x, z, h, y = 0) { const { add, box, cyl, steel, gold } = K; add(cyl(.05, .085, h), steel, x, y + h / 2, z); add(box(.12, .08, .84, .02), steel, x, y + h, z); add(cyl(.12, .14, .1), K.M.stone('#8a8f9c'), x, y + .05, z); for (const s of [-1, 1]) for (const d of [-.07, .07]) add(cyl(.045, .045, .04), gold, x + d, y + h + .06, z + s * .36, Math.PI / 2); }
function pkBuilding(G, id) { // L chairlift, H hot springs, C chalet; 1 to 3 stars
  const K = pkKit(G), { add, box, cyl, rod, mound, lumps, pine, win, cabin, flag, lampPost, rock, snow, steel, dark, gold, M } = K, kind = id[0], lv = +id[1];
  mound(1.55 + lv * .06, .16, lv + kind.charCodeAt(0));
  if (kind === 'L') {
    const cable = (x0, y0, x1, y1, z) => { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, y0, z), new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 - .1, z), new THREE.Vector3(x1, y1, z)); add(new THREE.TubeGeometry(c, 40, .013, 8), M.steel('#4a525e', .4)); return t => c.getPoint(t); };
    const chair = (p, col) => { const g = new THREE.Group(); add(cyl(.014, .014, .44, 10), steel, 0, -.22, 0, 0, 0, 0, g); add(box(.13, .035, .46, .012), dark, .05, -.5, 0, 0, 0, 0, g); add(box(.035, .24, .46, .015), M.lac(col), -.03, -.38, 0, 0, 0, .12, g); add(cyl(.012, .012, .46, 8), steel, .13, -.36, 0, Math.PI / 2, 0, 0, g); add(box(.3, .012, .012, .004), steel, .02, -.44, .22, 0, 0, 0, g); g.position.copy(p); G.add(g); };
    if (lv === 1) { cabin(-.85, 0, .1, .7, .66, .46, .26, '#8a5230', 0); win(-.85, .38, .45, .2, .2); lumps(-1.3, -.4, .1, .55, .07, 6); pkPylon(K, .62, 0, 1.45); for (const z of [-.36, .36]) { const f = cable(-.95, .92, .62, 1.53, z); if (z > 0) chair(f(.6), '#d8202c'); const f2 = cable(.62, 1.53, 1.5, 1.72, z); if (z < 0) chair(f2(.5), '#d8202c'); } pine(1.05, -.62, .95); }
    else if (lv === 2) { // a proper station with the big drive wheel, two pylons and three chairs
      cabin(-.95, 0, 0, .9, 1.05, .52, .36, '#8a5230', 0); win(-1.15, .42, .54, .2, .24); win(-.75, .42, .54, .2, .24); add(new THREE.TorusGeometry(.36, .04, 16, 60), gold, -.28, .98, 0, Math.PI / 2); for (let i = 0; i < 6; i++) add(box(.7, .02, .03, .008), steel, -.28, .98, 0, 0, i * Math.PI / 6); rod([-.28, 0, 0], [-.28, 1.0, 0], .05, steel);
      pkPylon(K, .42, 0, 1.35); pkPylon(K, 1.25, -.1, 1.75); for (const z of [-.36, .36]) { const a = cable(-.28, .98, .42, 1.43, z), b = cable(.42, 1.43, 1.25, 1.83, z); if (z > 0) { chair(a(.45), '#d8202c'); chair(b(.5), '#d8202c'); } else chair(b(.35), '#d8202c'); } flag(-1.42, .5, .4, .85, '#d8202c'); pine(.85, -.85, 1.05); pine(-.2, -.95, .8); lampPost(-.2, .85, .45); }
    else { // the gondola: a glass hall with a gold roof edge, tall pylons and three cabins
      add(box(1.25, .12, 1.3), M.stone('#7b8090'), -.85, .06, 0); add(box(1.1, .72, 1.1, .1), M.glass(), -.85, .48, 0); for (let i = 0; i < 5; i++) add(box(.03, .72, 1.12, .01), gold, -1.36 + i * .255, .48, 0); add(box(1.02, .3, .02), M.glow('#ffb552', 2), -.85, .36, .56); const roof = add(new THREE.CylinderGeometry(.78, .78, 1.42, 80, 1, false, -Math.PI / 2, Math.PI), M.lac('#b01624'), -.85, .82, 0, Math.PI / 2, 0, 0); roof.scale.z = .42; roof.rotation.set(-Math.PI / 2, 0, 0); roof.scale.set(1, 1, .46); add(new THREE.TorusGeometry(.78, .03, 14, 60, Math.PI), gold, -.85, .82, .71).scale.y = .46; const sn = add(new THREE.CylinderGeometry(.8, .8, 1.3, 80, 1, false, -Math.PI / 2, Math.PI), snow, -.85, .87, -.03, -Math.PI / 2, 0, 0); sn.scale.set(.86, 1, .46);
      const badge = medallion(.2, '#123a8c', gold, M.lac('#123a8c')); badge.position.set(-.85, .99, .75); G.add(badge); const ic = iconMesh('mountaintop', .24, .03, gold, .006); ic.position.set(-.85, .99, .76); G.add(ic);
      pkPylon(K, .4, 0, 1.75); pkPylon(K, 1.25, -.15, 2.15); for (const z of [-.36, .36]) { const a = cable(-.3, 1.12, .4, 1.83, z), b = cable(.4, 1.83, 1.55, 2.28, z); if (z > 0) { for (const [p, c] of [[a(.62), '#c81e2b'], [b(.42), '#c81e2b']]) { const g = pkCar(K, p.x, p.y, p.z, .92, c); G.add(g); } } else { const p = b(.72), g = pkCar(K, p.x, p.y, p.z, .92, '#e9b44c'); G.add(g); } }
      flag(-1.4, 1.0, .3, .75, '#e9b44c'); flag(-.32, 1.0, .3, .75, '#d8202c'); pine(.85, -.95, 1.15); pine(-.15, -1.05, .9); pine(1.45, .55, .75); lampPost(-.1, .95, .5); lampPost(-1.55, .95, .5); lampPost(.75, .9, .5); }
  } else if (kind === 'H') {
    const pool = (x, y, z, R, n = 22) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, s = .1 + rnd() * .06; rock(x + Math.cos(a) * R, y + .05, z + Math.sin(a) * R * .8, s, i * 3.7 + R); } const w = add(cyl(R, R, .06, 64), M.water(), x, y + .05, z); w.scale.z = .8; const g2 = add(cyl(R * .55, R * .55, .012, 48), new THREE.MeshPhysicalMaterial({ color: '#8ff3ee', roughness: .1, emissive: '#41d7d8', emissiveIntensity: .6 }), x, y + .083, z); g2.scale.z = .7; };
    const falls = (x, y0, y1, z, w) => { const c = new THREE.Shape(); c.moveTo(0, 0); c.quadraticCurveTo(.1, -.02, .13, y1 - y0); c.lineTo(.07, y1 - y0); c.quadraticCurveTo(.05, -.06, 0, -.05); const m = add(new THREE.ExtrudeGeometry(c, { depth: w, bevelEnabled: false, curveSegments: 16 }), new THREE.MeshPhysicalMaterial({ color: '#c9fbff', roughness: .15, emissive: '#7fe9ef', emissiveIntensity: .5, clearcoat: 1 }), x, y0, z); m.rotation.y = -Math.PI / 2; for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(.035 + rnd() * .03, 14, 10), snow, x - w * rnd(), y1 + .03, z + .12 + rnd() * .06); };
    if (lv === 1) { pool(.05, 0, .1, .82); for (const [x, z] of [[-1.15, -.5], [1.2, -.35]]) pine(x, z, 1.0); add(box(.5, .05, .24), M.wood('#8a5a34'), .15, .1, 1.02); add(box(.12, .1, .12), dark, 0, .04, 1.02); lampPost(-.95, .75, .42); add(new THREE.SphereGeometry(.05, 12, 10), M.lac('#f2c45a'), .32, .16, 1.02); }
    else if (lv === 2) { pool(-.3, 0, .35, .86); for (let i = 0; i < 7; i++) add(box(.13, .05, .95, .012), M.wood(i % 2 ? '#8f5f38' : '#83552f'), .62 + i * .14, .1, .35); const c = cabin(.95, 0, -.55, 1.0, .75, .5, .36, '#8a5230'); win(.75, .42, -.16, .2, .24); win(1.15, .42, -.16, .2, .24); pine(-1.15, -.55, 1.15); pine(-.55, -.85, .9); lampPost(.55, .9, .45); lampPost(1.5, .85, .45); lampPost(-1.2, .55, .45); lumps(.6, 1.4, .12, .88, .04, 5); }
    else { // three warm terraces with waterfalls, under a bathhouse
      const terr = (x, y, z, R) => { const m = add(cyl(R * 1.12, R * 1.2, y + .1, 48), M.stone('#777d8c'), x, y / 2 - .05, z); m.scale.z = .82; };
      terr(.1, .62, -.62, .55); terr(-.42, .3, -.1, .62); pool(.1, .6, -.62, .5, 16); pool(-.42, .28, -.1, .58, 18); pool(.22, 0, .62, .74, 20); falls(.02, .64, .36, -.24, .26); falls(-.2, .34, .08, .34, .3);
      cabin(1.05, 0, -.55, .95, .85, .62, .42, '#8a5230'); win(.85, .5, -.11, .2, .28); win(1.25, .5, -.11, .2, .28); add(box(.3, .08, .2), gold, 1.05, .86, -.1); flag(1.05, 1.1, -.55, .6, '#14b8b8'); pine(-1.2, -.7, 1.25); pine(-.7, -1.05, 1.0); pine(1.5, .35, .8);
      const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([-1.25 + t * 2.4, 1.0 - Math.sin(t * Math.PI * 2 % Math.PI) * .16, .55 - t * .75]); } for (let i = 0; i < 10; i++) { rod(pts[i], pts[i + 1], .008, dark); add(new THREE.SphereGeometry(.05, 18, 14), M.glow(['#ff7a4a', '#ffd36a', '#5ff0e0'][i % 3], 4), pts[i][0], pts[i][1] - .06, pts[i][2]); } rod([-1.25, 0, .55], [-1.25, 1.02, .55], .025, dark); rod([-.05, .3, .175], [-.05, 1.02, .175], .02, dark); lampPost(-.75, .95, .42); lampPost(1.15, .75, .42); }
  } else {
    if (lv === 1) { const c = cabin(0, 0, -.05, 1.3, .95, .58, .5, '#7a4526'); win(-.36, .46, .44, .24, .28); win(.36, .46, .44, .24, .28); add(box(.24, .44, .04), M.wood('#3c2212'), 0, .34, .435); add(new THREE.SphereGeometry(.018, 10, 8), gold, .07, .34, .47); add(box(.2, .5, .2), M.stone('#7b8090'), .38, 1.12, -.2); add(box(.24, .06, .24, .03), snow, .38, 1.4, -.2); pine(-1.15, -.35, 1.05); pine(1.15, -.45, .85); lumps(-.6, .6, .1, .55, .06, 7); lampPost(.95, .65, .42); }
    else if (lv === 2) { const c = chalet(); c.scale.setScalar(.31); c.position.set(-.3, 0, -.15); G.add(c); pine(-1.38, -.4, 1.2); pine(1.35, -.65, 1.05); pine(.75, -.95, .9); lampPost(-1.1, .85, .42); lampPost(.35, .95, .42); lampPost(1.35, .65, .42); lumps(-1.0, 1.2, .06, .7, .06, 10); }
    else { // the grand chalet: two storeys of lit windows between two round towers with copper-gold spires
      const c = chalet(); c.scale.set(.36, .36, .36); c.position.set(-.16, .52, -.05); G.add(c); add(box(2.35, .56, 1.15), M.wood('#7a4526'), .12, .28, -.1); add(box(2.45, .1, 1.25), M.stone('#7b8090'), .12, .05, -.1); add(box(2.5, .05, 1.3), snow, .12, .56, -.1); for (let i = 0; i < 6; i++) if (i !== 2) win(-.85 + i * .38, .32, .49, .2, .28); add(box(.34, .42, .05), M.glow('#ffb552', 2.6), -.09, .28, .485); add(new THREE.TorusGeometry(.2, .03, 12, 40, Math.PI), gold, -.09, .48, .5);
      for (const [x, h] of [[-1.28, 1.35], [1.42, 1.15]]) { add(cyl(.3, .33, h, 48), M.wood('#7a4526'), x, h / 2, .08); add(cyl(.34, .34, .06, 48), gold, x, h, .08); add(new THREE.ConeGeometry(.42, .68, 48), M.lac('#9c1a26', .35), x, h + .36, .08); add(new THREE.ConeGeometry(.33, .5, 48), snow, x, h + .5, .06); add(new THREE.SphereGeometry(.05, 18, 14), gold, x, h + .78, .08); rod([x, h + .7, .08], [x, h + .95, .08], .012, gold); for (const y of [.35, .85]) if (y < h - .2) win(x, y, .39, .16, .24); }
      pine(-1.75, -.35, 1.0); pine(1.0, -1.0, 1.1); lampPost(-.55, .98, .42); lampPost(.38, .98, .42); lampPost(1.05, .95, .42); lumps(-1.1, 1.3, .05, .62, .06, 12); }
  }
  return K;
}
function pkSnowcat(G) { // the snowcat, facing +x: rubber tracks, red cab, steel plough, working lights
  const K = pkKit(G), { add, box, cyl, rod, steel, gold, snow, M } = K, red = M.lac('#cf1e2a', .16), blk = M.lac('#15161b', .5), gl = M.glass();
  for (const z of [-.52, .52]) { const s = new THREE.Shape(), R = .27, L = .78; s.absarc(-L, 0, R, Math.PI / 2, Math.PI * 1.5, false); s.absarc(L, 0, R, -Math.PI / 2, Math.PI / 2, false); s.closePath(); const t = add(new THREE.ExtrudeGeometry(s, { depth: .34, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, curveSegments: 24 }), blk, 0, .3, z - .17);
    for (let i = 0; i < 16; i++) { const x = -.79 + i * .105; add(box(.035, .035, .39, .01), M.steel('#8c94a0', .4), x, .025, z); add(box(.035, .035, .39, .01), M.steel('#8c94a0', .4), x, .575, z); } for (let k = -3; k <= 3; k++) { const an = k * .42; add(box(.035, .035, .39, .01), M.steel('#8c94a0', .4), -L - Math.cos(an) * R * 1.04, .3 + Math.sin(an) * R * 1.04, z, 0, 0, Math.PI / 2 - an); add(box(.035, .035, .39, .01), M.steel('#8c94a0', .4), L + Math.cos(an) * R * 1.04, .3 + Math.sin(an) * R * 1.04, z, 0, 0, Math.PI / 2 + an); }
    for (let i = 0; i < 5; i++) { const x = -.74 + i * .37; add(cyl(.15, .15, .36, 40), M.steel('#5b636f', .35), x, .27, z, Math.PI / 2); add(cyl(.07, .07, .4, 30), gold, x, .27, z, Math.PI / 2); } }
  add(box(1.72, .3, .74, .08), red, -.02, .66, 0); add(box(1.76, .05, .78, .02), gold, -.02, .58, 0); add(box(.62, .26, .7, .08), red, -.55, .88, 0); for (let i = 0; i < 4; i++) add(box(.03, .13, .5, .01), blk, -.42 - i * .1, 1.02, 0);
  add(box(.84, .66, .8, .13), red, .3, 1.08, 0); add(box(.86, .36, .62, .06), gl, .31, 1.17, 0); add(box(.62, .36, .82, .06), gl, .27, 1.17, 0); add(box(.04, .4, .825, .01), red, .26, 1.17, 0); add(box(.92, .07, .86, .03), red, .29, 1.44, 0); add(box(.8, .05, .74, .025), snow, .26, 1.49, 0);
  add(box(.08, .09, .8, .03), blk, .68, 1.53, 0); for (let i = 0; i < 4; i++) { add(new THREE.SphereGeometry(.07, 24, 16), M.glow('#ffdf8a', 2.6), .73, 1.53, -.3 + i * .2); } add(cyl(.05, .06, .1), M.glow('#ff8a1f', 5), .02, 1.56, 0); for (const z of [-.26, .26]) add(new THREE.SphereGeometry(.07, 24, 16), M.glow('#ffdf8a', 2.6), .84, .7, z);
  const bl = new THREE.Shape(); bl.absarc(.42, .36, .46, Math.PI * .86, Math.PI * 1.32, false); bl.absarc(.42, .36, .41, Math.PI * 1.32, Math.PI * .86, true); bl.closePath(); const b = add(new THREE.ExtrudeGeometry(bl, { depth: 1.62, bevelEnabled: true, bevelThickness: .015, bevelSize: .012, curveSegments: 30 }), M.steel('#dfe5ee', .24), 1.5, .02, .81); b.rotation.y = Math.PI; b.position.set(1.62, 0, .81); add(box(.05, .05, 1.64, .015), M.lac('#f2b01e', .3), 1.26, .05, 0); for (const z of [-.3, .3]) { rod([.72, .52, z], [1.5, .4, z], .05, M.lac('#f2b01e', .3)); rod([.72, .3, z], [1.5, .22, z], .035, steel); } for (const z of [-.45, 0, .45]) add(new THREE.SphereGeometry(.16, 24, 18), snow, 1.72, .08, z).scale.set(1.2, .8, 1.6);
  const em = medallion(.17, '#123a8c', gold, M.lac('#123a8c')); em.position.set(-.55, .86, .37); G.add(em); const ic = iconMesh('mountaintop', .2, .03, gold, .006); ic.position.set(-.55, .86, .38); G.add(ic); rod([-.98, .6, -.3], [-.98, 1.75, -.3], .014, gold); const fl = new THREE.PlaneGeometry(.38, .22, 24, 4), P = fl.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) + .19) * 13) * .035); fl.computeVertexNormals(); const fm = M.lac('#f2b01e', .5); fm.side = THREE.DoubleSide; add(fl, fm, -1.18, 1.62, -.3);
  return K; }
function pkCaps(G, sh, k, cx, cy, z, dep) { // snow lying along every upward edge of a letter
  const snow = PKM.snow(); for (const s of sh) for (const ring of [s, ...s.holes]) { const p = ring.getPoints(24), hole = ring !== s, ccw = THREE.ShapeUtils.isClockWise(p) ? -1 : 1; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], dx = (b.x - a.x) * k, dy = (b.y - a.y) * k, l = Math.hypot(dx, dy); if (l < .012) continue; let ny = -dx / l * ccw; if (hole) ny = -ny; if (ny < .52) continue; const sk = THREE.MathUtils.smoothstep(ny, .2, .75), n = Math.max(1, Math.round(l / .08)); for (let j = 0; j < n; j++) { const t = (j + .5) / n, q = (.075 + rnd() * .032) * (.55 + .45 * sk), m = new THREE.Mesh(new THREE.SphereGeometry(q, 18, 14), snow); m.position.set((a.x * k + dx * t) - cx, (a.y * k + dy * t) - cy + q * .25, z + dep / 2 + (rnd() - .5) * .02); m.scale.set(1.25, .85, (dep / 2 + .07) / q); G.add(m); } } } }
const PK_LOW = { A: '#d3262b', K: '#2a6bd6', Q: '#1f9e57', J: '#8a3cc9', T: '#e07a12', N: '#14a0a6' };
// ---- Big Bad Blowdown: materials, the windmill and the houses ----
const BBT = {}; // painted textures, made once
function bbTex(kind) { if (BBT[kind]) return BBT[kind]; const [c, g] = cv(1024, 1024), [b, q] = cv(1024, 1024); let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === 'brick') { g.fillStyle = '#d9cdb9'; g.fillRect(0, 0, 1024, 1024); q.fillStyle = '#404040'; q.fillRect(0, 0, 1024, 1024); const H = 64, W = 170.67; for (let y = 0; y < 16; y++) for (let x = -1; x < 7; x++) { const X = x * W + (y % 2 ? W / 2 : 0), h = 8 + rn() * 12, l = 34 + rn() * 14; g.fillStyle = `hsl(${h},${54 + rn() * 14}%,${l}%)`; g.beginPath(); g.roundRect(X + 5, y * H + 5, W - 10, H - 10, 8); g.fill(); q.fillStyle = '#ffffff'; q.beginPath(); q.roundRect(X + 5, y * H + 5, W - 10, H - 10, 10); q.fill(); for (let i = 0; i < 26; i++) { const a = X + 8 + rn() * (W - 20), e = y * H + 8 + rn() * (H - 18), z = 1 + rn() * 4; g.fillStyle = rn() < .5 ? 'rgba(40,10,5,.25)' : 'rgba(255,200,160,.2)'; g.fillRect(a, e, z, z); q.fillStyle = 'rgba(0,0,0,.35)'; q.fillRect(a, e, z, z); } } }
  else if (kind === 'wood') { g.fillStyle = '#c98a4a'; g.fillRect(0, 0, 1024, 1024); q.fillStyle = '#c0c0c0'; q.fillRect(0, 0, 1024, 1024); for (let y = 0; y < 5; y++) { g.fillStyle = `hsl(${26 + rn() * 6},${48 + rn() * 10}%,${46 + rn() * 9}%)`; g.fillRect(0, y * 205, 1024, 200); for (let i = 0; i < 70; i++) { const y0 = y * 205 + rn() * 200, w = 1 + rn() * 3; g.strokeStyle = `rgba(70,34,10,${.1 + rn() * .22})`; g.lineWidth = w; g.beginPath(); q.strokeStyle = 'rgba(0,0,0,.28)'; q.lineWidth = w; q.beginPath(); for (let x = 0; x <= 1024; x += 32) { const Y = Math.min(y * 205 + 198, Math.max(y * 205 + 2, y0 + Math.sin(x * .006 + i) * 9)); x ? (g.lineTo(x, Y), q.lineTo(x, Y)) : (g.moveTo(x, Y), q.moveTo(x, Y)); } g.stroke(); q.stroke(); } g.fillStyle = '#4a2410'; g.fillRect(0, y * 205 + 199, 1024, 6); q.fillStyle = '#000'; q.fillRect(0, y * 205 + 198, 1024, 8); } }
  else { g.fillStyle = '#c79a3c'; g.fillRect(0, 0, 1024, 1024); q.fillStyle = '#303030'; q.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5200; i++) { const x = rn() * 1024, y = rn() * 1024, L = 90 + rn() * 220, a = -Math.PI / 2 + (rn() - .5) * .36, w = 3 + rn() * 4, l = 48 + rn() * 32; g.strokeStyle = `hsl(${40 + rn() * 8},${64 + rn() * 16}%,${l}%)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); q.strokeStyle = `rgba(${l * 3},${l * 3},${l * 3},1)`; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); q.stroke(); } }
  return BBT[kind] = [c, b]; }
function bbNormal(c, k = 2) { const W = c.width, g = c.getContext('2d').getImageData(0, 0, W, W).data, [o, q] = cv(W, W), d = q.createImageData(W, W), H = (x, y) => g[(((y + W) % W) * W + (x + W) % W) * 4] / 255; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const a = (H(x - 1, y) - H(x + 1, y)) * k, b = (H(x, y + 1) - H(x, y - 1)) * k * -1, l = Math.hypot(a, b, 1), i = (y * W + x) * 4; d.data[i] = (a / l * .5 + .5) * 255; d.data[i + 1] = (-b / l * .5 + .5) * 255; d.data[i + 2] = (1 / l * .5 + .5) * 255; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); return o; }
const BBN = {}; function bbFace(kind, rep = 1, tone) { const [c, b] = bbTex(kind), n = BBN[kind] || (BBN[kind] = bbNormal(b, { brick: 2.2, wood: 1.4, straw: 2.6 }[kind])), m = tex(c, true, rep), nm = tex(n, false, rep); return new THREE.MeshPhysicalMaterial({ color: tone || '#ffffff', map: m, normalMap: nm, normalScale: new THREE.Vector2(.9, .9), roughness: kind === 'wood' ? .5 : .85, clearcoat: kind === 'wood' ? .3 : 0, side: THREE.DoubleSide }); }
const bbWood = c => new THREE.MeshPhysicalMaterial({ color: c, map: tex(bbTex('wood')[0]), roughness: .45, clearcoat: .35, clearcoatRoughness: .3 });
// texture coordinates from the shape itself (flat from the front, wrapped round the sides), for extruded letters and walls
function bbBox(o, k = .5) { o.updateMatrixWorld(true); o.traverse(m => { if (!m.isMesh) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.abs(N.getX(i)), b = Math.abs(N.getY(i)), c = Math.abs(N.getZ(i)); uv[i * 2] = (c >= a && c >= b ? x : a > b ? z : x) * k + .5; uv[i * 2 + 1] = (c >= a && c >= b ? y : a > b ? y : z) * k + .5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.geometry = g; }); return o; }
function bbHammer(K) { // a claw hammer: steel head, ash handle, red grip
  const { add, box, M } = K, H = new THREE.Group(), st = new THREE.MeshPhysicalMaterial({ color: '#cfd7e2', metalness: .85, roughness: .3, clearcoat: .4 }), pr = [[0, .5], [.2, .5], [.235, .46], [.235, .34], [.16, .27], [.15, .1], [.17, 0]].map(q => new THREE.Vector2(...q)), hx = add(new THREE.LatheGeometry(pr, 70), st, .1, .66, 0, 0, 0, -Math.PI / 2, H); hx.castShadow = true; add(box(.36, .36, .34, .06), st, 0, .66, 0, 0, 0, 0, H);
  for (const s of [-1, 1]) { const c = melt(.06, limb([-.1, .68, s * .07], [-.46, .7, s * .09], .12, .085, .62), limb([-.46, .7, s * .09], [-.72, .56, s * .1], .085, .05, .62), limb([-.72, .56, s * .1], [-.86, .36, s * .1], .05, .02, .62)); H.add(new THREE.Mesh(skin(c, [-1, .2, -.35], [.05, .95, .35], 110), st)); }
  const hd = new THREE.LatheGeometry([[.075, .86], [.085, .4], [.075, 0], [.09, -.3], [.1, -.95]].map(q => new THREE.Vector2(...q)), 40); add(hd, bbWood('#ffc27a'), 0, 0, 0, 0, 0, 0, H); add(new THREE.CapsuleGeometry(.135, .56, 14, 40), M.lac('#e0232e', .2), 0, -.66, 0, 0, 0, 0, H); for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(.137, .013, 10, 50), M.lac('#8a1018', .3), 0, -.46 - i * .13, 0, Math.PI / 2, 0, 0, H); return H; }
function bbMill(G, K, au) { // a windmill on its hill: stone tower, wooden cap, four lattice sails
  const { add, box, cyl, gold, M } = K, wd = bbWood('#7a4420'), wl = bbFace('wood', 1, '#f4ead8'), st = au ? gold : new THREE.MeshStandardMaterial({ color: '#f3ead9', roughness: .85 }); const hill = add(new THREE.SphereGeometry(1, 60, 30), new THREE.MeshStandardMaterial({ color: '#4f9a34', roughness: .95 }), 0, -1.24, 0); hill.scale.set(1.25, .42, .9);
  add(cyl(.42, .66, 1.5, 8), st, 0, -.3, 0, 0, .39, 0); for (const y of [-.78, -.3, .16]) add(cyl(.66 - (y + 1.05) * .16 + .025, .66 - (y + 1.05) * .16 + .035, .05, 8), au ? M.lac('#8a4a06', .2) : wd, 0, y, 0, 0, .39, 0); add(new THREE.ConeGeometry(.6, .5, 8), au ? M.lac('#8a1f1f', .16) : M.lac('#c23a2a', .3), 0, .7, 0, 0, .39, 0); add(new THREE.SphereGeometry(.07, 24, 16), gold, 0, .97, 0); add(box(.26, .42, .06, .03), wd, 0, -.82, .6, -.1, 0, 0); for (const y of [-.25, .1]) add(box(.18, .2, .05, .02), M.glow('#ffc463', 2.4), 0, y, .5 - y * .07, -.1);
  const S = new THREE.Group(); add(cyl(.12, .12, .34, 40), gold, 0, 0, -.06, Math.PI / 2, 0, 0, S); for (let i = 0; i < 4; i++) { const a = new THREE.Group(), wm = au ? gold : wd; add(box(.075, 1.25, .06, .015), wm, 0, .66, 0, 0, 0, 0, a); add(box(.04, 1.0, .04, .01), wm, .34, .74, 0, 0, 0, 0, a); for (let k = 0; k < 6; k++) add(box(.36, .03, .035, .01), wm, .18, .26 + k * .195, 0, 0, 0, 0, a); const cl = add(box(.3, .96, .012, .004), new THREE.MeshStandardMaterial({ color: au ? '#fff0c0' : '#fff6e2', roughness: .9 }), .185, .745, -.022, 0, 0, 0, a); a.rotation.z = i * Math.PI / 2 + .42; S.add(a); } S.position.set(0, .42, .72); S.rotation.x = -.06; S.scale.setScalar(.98); G.add(S); G.position.y = .1; }
function bbHouse(G, K, n) { // 1 straw hut, 2 brick cottage, 3 mansion, each on a round of grass
  const { add, box, cyl, gold, M, win } = K, wd = bbWood('#7a4420'), gr = new THREE.MeshStandardMaterial({ color: '#57a03a', roughness: .95 }), base = add(cyl(1.28, 1.34, .16, 90), gr, 0, -.98, 0); add(cyl(1.34, 1.3, .1, 90), new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: .95 }), 0, -1.08, 0); for (let i = 0; i < 46; i++) { const a = rnd() * TAU, q = .95 + rnd() * .3; add(new THREE.ConeGeometry(.018, .1 + rnd() * .07, 5), gr, Math.cos(a) * q, -.87, Math.sin(a) * q, (rnd() - .5) * .5, 0, (rnd() - .5) * .5); }
  if (n === 1) { const sm = ['#eec76c', '#d9a945', '#f7dd94', '#c48f35'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 })); add(cyl(.76, .8, .8, 60), bbFace('straw', 2), 0, -.52, 0); for (let i = 0; i < 190; i++) { const a = i / 190 * TAU + rnd() * .03; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2 - .0), Math.cos(a - Math.PI / 2))) < .3) continue; const m = add(cyl(.018 + rnd() * .01, .02, .78 + rnd() * .1, 6), sm[i % 4], Math.cos(a) * .8, -.5, Math.sin(a) * .8, (rnd() - .5) * .1, 0, (rnd() - .5) * .1); } for (const y of [-.72, -.3]) add(new THREE.TorusGeometry(.835, .028, 10, 90), new THREE.MeshStandardMaterial({ color: '#8a5a2a', roughness: .9 }), 0, y, 0, Math.PI / 2);
    for (let l = 0; l < 4; l++) { const y0 = .02 + l * .23, R = 1.08 - l * .27; for (let i = 0; i < 150 - l * 26; i++) { const a = rnd() * TAU, L = .46 + rnd() * .12, g = new THREE.Group(); add(cyl(.013, .024, L, 6), sm[Math.floor(rnd() * 4)], 0, -L / 2 + .06, 0, 0, 0, 0, g); g.position.set(Math.cos(a) * (R - .3), y0 + .19, Math.sin(a) * (R - .3)); g.rotation.set(0, -a, 0); g.children[0].rotation.z = .86 + rnd() * .12; g.children[0].position.set(L * .36, -L * .28, 0); G.add(g); } } add(new THREE.ConeGeometry(.98, .95, 60), bbFace('straw', 2), 0, .42, 0); add(cyl(.05, .15, .3, 24), sm[3], 0, .95, 0); add(new THREE.TorusGeometry(.1, .03, 10, 40), wd, 0, .9, 0, Math.PI / 2);
    add(box(.42, .62, .06, .03), wd, 0, -.6, .84); add(new THREE.SphereGeometry(.032, 18, 12), gold, .13, -.6, .89); add(box(.52, .06, .1, .02), wd, 0, -.27, .84); win(.52, -.42, .68, .2, .2); G.children[G.children.length - 1].rotation.y = .6; }
  else if (n === 2) { const bw = bbFace('brick', 1), w = 1.44, d = 1.12, h = .82, wall = bbBox(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bw), .62); wall.position.set(0, -.49, 0); G.add(wall); const rh = .72, t = new THREE.Shape(); t.moveTo(-w / 2, 0); t.lineTo(0, rh); t.lineTo(w / 2, 0); const gb = bbBox(new THREE.Mesh(new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false }), bw), .62); gb.position.set(0, -.08, -d / 2); G.add(gb); const tl = ['#3f5a78', '#4a688a', '#35506c'], sl = Math.hypot(w / 2 + .17, rh * 1.23), an = Math.atan2(rh, w / 2); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) { const u = (i + .5) / 6 * sl, x = s * Math.cos(an) * u, y = -.08 + rh - Math.sin(an) * u + .075 + (.012), z = -(d / 2 + .13) + (k + .5 + (i % 2 ? .25 : -.25)) * (d + .26) / 8; add(box(sl / 6 * 1.35, .045, (d + .26) / 8 - .012, .015), M.lac(tl[Math.floor(rnd() * 3)], .5), x, y, z, 0, 0, -s * (an - .07)); } add(cyl(.055, .055, d + .28, 20), M.lac('#35506c', .4), 0, rh + .03, 0, Math.PI / 2);
    const ch = bbBox(new THREE.Mesh(new THREE.BoxGeometry(.26, .8, .26), bw), .62); ch.position.set(.42, .62, -.2); G.add(ch); add(box(.34, .08, .34, .02), M.stone('#d8cdbb'), .42, 1.04, -.2); add(box(.38, .58, .06, .02), M.lac('#2f8a4a', .25), 0, -.61, d / 2 + .02); add(new THREE.CylinderGeometry(.19, .19, .06, 40, 1, false, -Math.PI / 2, Math.PI), M.lac('#2f8a4a', .25), 0, -.32, d / 2 + .02, Math.PI / 2, 0, 0); add(new THREE.SphereGeometry(.03, 18, 12), gold, .11, -.62, d / 2 + .07); for (const x of [-.47, .47]) { win(x, -.45, d / 2 + .015, .26, .3); add(box(.34, .06, .1, .02), M.stone('#efe6d6'), x, -.63, d / 2 + .03); } win(0, .2, d / 2 + .015, .24, .24); add(new THREE.TorusGeometry(.17, .03, 14, 50), M.stone('#efe6d6'), 0, .2, d / 2 + .02); win(w / 2 + .01, -.42, .1, .01, .3); for (let i = 0; i < 16; i++) add(new THREE.SphereGeometry(.07 + rnd() * .05, 16, 12), gr, (rnd() < .5 ? -1 : 1) * (.36 + rnd() * .5), -.86, d / 2 + .1 + rnd() * .1); }
  else { const iv = new THREE.MeshPhysicalMaterial({ color: '#fdf5e6', roughness: .45, clearcoat: .3 }), pu = M.lac('#5b2490', .22), S = .92, B = (a, b, c, x, y, z, m = iv, k = .02) => add(box(a * S, b * S, c * S, k), m, x * S, y * S - .02, z * S); B(1.5, .95, .95, 0, -.42, -.1); B(.66, 1.12, 1.06, 0, -.34, .02); for (const x of [-.78, .78]) { add(cyl(.27 * S, .29 * S, 1.3 * S, 50), iv, x * S, -.27 * S, .2 * S); add(new THREE.ConeGeometry(.36 * S, .72 * S, 50), pu, x * S, .72 * S, .2 * S); add(new THREE.SphereGeometry(.05, 24, 16), gold, x * S, 1.1 * S, .2 * S); add(new THREE.TorusGeometry(.3 * S, .03, 12, 70), gold, x * S, .36 * S, .2 * S, Math.PI / 2); for (const y of [-.5, 0]) win(x * S, y * S, .2 * S + .285 * S, .15, .24); } for (const y of [-.88, .02]) B(1.56, .05, 1.0, 0, y + .02, -.1, gold);
    for (const s of [-1, 1]) add(box(.95 * S, .06, 1.12 * S, .02), pu, s * .37 * S, .32 * S, -.1 * S, 0, 0, -s * .62); { const t = new THREE.Shape(); t.moveTo(-.44 * S, 0); t.lineTo(0, .42 * S); t.lineTo(.44 * S, 0); t.lineTo(-.44 * S, 0); add(new THREE.ExtrudeGeometry(t, { depth: .1, bevelEnabled: false }), iv, 0, .24 * S, .5 * S); for (const s of [-1, 1]) add(box(.64 * S, .05, .16, .015), gold, s * .22 * S, .46 * S, .56 * S, 0, 0, -s * .76); add(new THREE.SphereGeometry(.09 * S, 30, 20), new THREE.MeshPhysicalMaterial({ color: '#b04bff', roughness: .04, clearcoat: 1, emissive: '#7a1ad0', emissiveIntensity: .8 }), 0, .38 * S, .6 * S).scale.z = .5; }
    for (const x of [-.27, -.1, .1, .27]) { add(cyl(.035, .04, .84 * S, 24), iv, x * S * 1.05, -.42 * S, .68 * S); add(cyl(.05, .05, .04, 24), gold, x * S * 1.05, .0, .68 * S); add(cyl(.055, .055, .04, 24), gold, x * S * 1.05, -.84 * S, .68 * S); } B(.78, .07, .34, 0, .06, .64); for (let i = 0; i < 3; i++) B(.9 + i * .14, .05, .3 + i * .14, 0, -.84 - i * .045, .68 + i * .05); add(box(.24 * S, .5 * S, .05, .02), M.lac('#8a1f3a', .16), 0, -.58 * S, .57 * S); add(new THREE.SphereGeometry(.024, 16, 12), gold, .07, -.55, .56); for (const x of [-.52, .52]) for (const y of [-.52, -.12]) win(x * S, y * S, .385 * S, .17, .22); for (const x of [-.13, .13]) win(x * S, .1 * S + .06, .56 * S, .13, .2);
    add(cyl(.012, .012, .42, 10), gold, 0, .82 * S, -.1 * S); const fl = new THREE.PlaneGeometry(.34, .2, 16, 4), P = fl.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) + .17) * 15) * .03); fl.computeVertexNormals(); const fm = M.lac('#d92b45', .5); fm.side = THREE.DoubleSide; add(fl, fm, .18, .96 * S, -.1 * S); for (const x of [-1.05, 1.05]) { for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(.17 - k * .045, 26, 18), gr, x, -.76 + k * .2, .55); add(cyl(.09, .07, .12, 24), gold, x, -.88, .55); } }
  G.position.y = .08; }
async function pkStudio(w, h, exp = .85, env = .85) { await loadSla(); const { r, scene } = stage(w, h); scene.background = null; r.toneMappingExposure = exp; scene.environment = await hdri('studio'); scene.environmentIntensity = env; scene.environmentRotation.set(0, 1.35, 0); return { r, scene }; }
const PK_PAD = { cash: ['#0d7a49', null], lift: ['#b81c28', null], spring: ['#0c8f98', 'steam'], chalet: ['#b0620e', 'wood-cabin'], fest: ['#5a2aa8', 'firework-rocket'], slide: ['#3a4660', 'falling-rocks'], peak: ['#123a8c', 'crown'], start: ['#2a3140', 'checkered-flag'] };
Object.assign(SCENES, {
  // One building on its patch of snow. arg = L1…C3
  async pkb(w, h, id) {
    rng = 40 + id.charCodeAt(0) + +id[1]; const { r, scene } = await pkStudio(w, h, .84, .7), G = new THREE.Group(); pkBuilding(G, id); G.rotation.y = -.32; scene.add(G);
    lamp(scene, -5, 8, 6, 0, 0, 150, .5, '#fff0d8'); lamp(scene, 6, 5, -4, 0, 0, 90, .6, '#8fb6ff'); const cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, 5.0, 10.4); cam.lookAt(0, .74, 0); softbox(scene, cam, 6, 6, 1.4, [-3, 3, 0]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 3 }); },
  async pkcat(w, h, id) {
    rng = 77; const { r, scene } = await pkStudio(w, h, .86, .85), G = new THREE.Group(); let cam;
    if (id === 'coin') { const K = pkKit(G), au = M2.gold(); K.add(K.cyl(1, 1, .14, 120), K.gold, 0, 0, 0, Math.PI / 2); K.add(new THREE.TorusGeometry(.95, .09, 24, 140), au, 0, 0, 0); const i = iconMesh('snowflake-1', 1.25, .1, K.M.lac('#ffe9b0', .2), .02); i.position.z = .07; G.add(i); G.rotation.set(-.08, -.22, 0); cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, 0, 6.6); cam.lookAt(0, 0, 0); }
    else if (id === 'gold') { const K = pkKit(G); K.mound(1.3, .3, 9); for (let i = 0; i < 26; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * .78, sz = .14 + rnd() * .15, geo = new THREE.IcosahedronGeometry(1, 2), P = geo.attributes.position, v = new THREE.Vector3(); for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k); v.multiplyScalar(.8 + ridged(v.x * 1.4 + i, v.y * 1.4 + v.z, 3) * .55); P.setXYZ(k, v.x * sz * 1.2, v.y * sz, v.z * sz); } geo.computeVertexNormals(); K.add(geo, K.gold, Math.cos(a) * q, .05 + (1 - q) * .42 * rnd(), Math.sin(a) * q * .8, rnd() * 3, rnd() * 3, rnd() * 3); }
      cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, 4.2, 6.4); cam.lookAt(0, .08, 0); }
    else if (id === 'car') { const K = pkKit(G); G.add(pkCar(K, 0, .72, 0, 1.55)); G.rotation.y = -.5; cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, 1.5, 6.4); cam.lookAt(0, 0, 0); } else { pkSnowcat(G); if (id === 'catg') { const au = M2.gold(), red = new THREE.Color(); G.traverse(o => { if (!o.isMesh) return; const f = m => { if (!m.color) return m; const h = {}; red.copy(m.color).getHSL(h); return h.s > .55 && (h.h < .06 || h.h > .94) && h.l > .08 ? au : m; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); }); } G.rotation.y = -.42; G.position.set(-.12, 0, 0); cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, 3.4, 7.5); cam.lookAt(0, .8, 0); }
    scene.add(G); lamp(scene, -4, 7, 6, 0, 0, 120, .5, '#fff0d8'); lamp(scene, 5, 4, -4, 0, 0, 80, .6, '#9fc0ff'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 4 }); },
  // Big Bad Blowdown (2.4): the wolf in any pose. arg = JSON of the pose (see clay.js)
  async bbwolf(w, h, arg) {
    const p = JSON.parse(arg || '{}'), { r, scene } = await pkStudio(w, h, .92, .8), G = new THREE.Group(), W = buildWolf(p, p.res || 190); W.rotation.set(p.pitch || 0, p.turn == null ? .62 : p.turn, 0); G.add(W); tint(G); scene.add(G);
    const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100); cam.position.set(0, .55, p.dist || 10.4); cam.lookAt(p.cx || .1, p.cy == null ? .32 : p.cy, 0); lamp(scene, -4, 6, 6, 0, 0, 150, .5, '#fff0d8'); lamp(scene, 5, 3, -4, 0, 0, 130, .7, '#ffb27a'); softbox(scene, cam, 6, 6, 1.7, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 0 }); },
  async bbpig(w, h, kind) {
    const { r, scene } = await pkStudio(w, h, .92, .85), G = new THREE.Group(), P = buildPig(kind, {}); P.rotation.set(.06, .34, 0); G.add(P); tint(G); scene.add(G);
    const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100), hi = kind === 'mansion' ? .2 : 0; cam.position.set(0, .5 + hi, 7.7 + hi * 4); cam.lookAt(0, .02 + hi, 0); lamp(scene, -4, 6, 6, 0, 0, 130, .5, '#fff0d8'); lamp(scene, 5, 3, -4, 0, 0, 90, .7, '#ffc79a'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 0 }); },
  // Big Bad Blowdown: the reel symbols, houses, frames and the wheel
  async bbsym(w, h, id) {
    rng = 90 + id.charCodeAt(0) * 3 + (id.charCodeAt(1) || 0); const { r, scene } = await pkStudio(w, h, .88, .85), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, gold, steel, M } = K; let dist = 7.6, look = 0, elev = .6, cx = 0;
    const LT = (c, e) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .26, metalness: .4, clearcoat: 1, emissive: e, emissiveIntensity: .5 });
    if (id === 'W') { const W = buildWolf({ res: 170, open: .55, lid: .2, brow: 1, look: [.1, 0], tongue: 1 }, 210), hd = W; hd.rotation.set(.04, .42, 0); hd.scale.setScalar(.98); hd.position.set(-.05, -1.02, -.1); G.add(hd); const bn = banner('WILD', 'cond', '#7a1f9c', LT('#ffd24a', '#c67a10'), 2.05); bn.position.set(0, -.78, 1.55); bn.scale.setScalar(.95); G.add(bn); elev = .55; dist = 8.1; look = .02; }
    else if (id === 'S' || id === 'Sg') { const ML = new THREE.Group(); G.add(ML); bbMill(ML, pkKit(ML), id === 'Sg'); ML.scale.setScalar(.84); ML.position.y = -.12; const bn = banner('WHEEL', 'cond', id === 'Sg' ? '#8a4a06' : '#1b5fa8', LT('#fff3d0', '#a06a10'), 1.95); bn.position.set(0, -.86, 1.15); bn.rotation.x = -.05; G.add(bn); elev = .5; dist = 8.0; }
    else if (id === 'O') { // the builder's hammer on a roundel of planks
      add(cyl(1.0, 1.0, .18, 110), M.lac('#1f6e3a', .2), 0, 0, -.24, Math.PI / 2); add(new THREE.CircleGeometry(.9, 90), bbFace('wood', 1), 0, 0, -.14); add(new THREE.TorusGeometry(.98, .085, 22, 130), gold, 0, 0, -.12); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26; add(new THREE.SphereGeometry(.036, 18, 12), M.steel('#fff2cf', .2), Math.cos(a) * .98, Math.sin(a) * .98, -.03); }
      const H = bbHammer(K); H.rotation.set(.1, -.3, .72); H.position.set(.04, .0, .34); H.scale.setScalar(1.16); G.add(H); G.rotation.set(-.05, -.12, 0); elev = .3; dist = 7.4; }
    else if (id === 'ham') { const H = bbHammer(K); H.rotation.set(.12, -.42, 0); H.position.set(.12, .1, 0); H.scale.setScalar(1.22); G.add(H); elev = .5; dist = 7.4; }
    else if (/^P[123]$/.test(id)) { const kd = { P1: 'mansion', P2: 'brick', P3: 'straw' }[id], P = buildPig(kd, {}, 210), hi = kd === 'mansion' ? .24 : .04; P.rotation.set(.06, .32, 0); P.scale.setScalar(kd === 'mansion' ? .88 : .98); P.position.y = -hi; G.add(P); elev = .5; dist = 7.7; }
    else if (id === 'P4') { // the kettle that waits under the chimney
      const ir = new THREE.MeshPhysicalMaterial({ color: '#2a2d36', roughness: .42, metalness: .75, clearcoat: .35, side: THREE.DoubleSide }), pot = [[0, -.72], [.35, -.7], [.72, -.45], [.86, -.05], [.8, .3], [.66, .46], [.74, .54], [.72, .6], [.6, .58], [.6, .44]].map(q => new THREE.Vector2(...q)); add(new THREE.LatheGeometry(new THREE.SplineCurve(pot).getPoints(80), 120), ir); const soup = add(new THREE.CircleGeometry(.62, 80), new THREE.MeshPhysicalMaterial({ color: '#7ed321', roughness: .12, clearcoat: 1, emissive: '#4fae0a', emissiveIntensity: .55 }), 0, .49, 0, -Math.PI / 2); for (const [x, z, q] of [[.2, .15, .15], [-.22, .22, .11], [-.05, -.2, .13], [.38, -.1, .08], [-.4, -.05, .07]]) add(new THREE.SphereGeometry(q, 36, 26), new THREE.MeshPhysicalMaterial({ color: '#a8f04a', roughness: .05, clearcoat: 1, transmission: .55, ior: 1.2, thickness: .1, emissive: '#5fc010', emissiveIntensity: .5 }), x, .5, z);
      add(new THREE.TorusGeometry(.74, .035, 16, 110), gold, 0, .56, 0, Math.PI / 2); add(new THREE.TorusGeometry(.78, .03, 14, 90, Math.PI), ir, 0, .5, 0, .25, 0, 0); for (const s of [-1, 1]) add(new THREE.TorusGeometry(.11, .035, 14, 40), gold, s * .84, .32, .06, 0, Math.PI / 2, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; add(cyl(.07, .05, .3, 20), ir, Math.cos(a) * .45, -.8, Math.sin(a) * .45); }
      const ladle = new THREE.Group(); add(cyl(.035, .035, 1.1, 18), bbWood('#d99a4e'), 0, .5, 0, 0, 0, 0, ladle); ladle.position.set(.34, .4, -.1); ladle.rotation.set(-.2, 0, -.5); G.add(ladle); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const lg = add(cyl(.09, .1, .8, 22), bbWood('#7a4420'), Math.cos(a) * .4, -.98, Math.sin(a) * .4 + .06, 0, 0, 0); lg.rotation.set(Math.PI / 2, 0, a); } for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .2, f = iconMesh('flame', .3 + (i % 3) * .08, .08, new THREE.MeshStandardMaterial({ color: '#ff8a1a', emissive: '#ff6a0a', emissiveIntensity: 2.6 }), .02); f.position.set(Math.cos(a) * .5, -.86, Math.sin(a) * .5 + .05); f.rotation.y = a; G.add(f); } G.position.y = .1; elev = 2.1; dist = 7.9; }
    else if (LOW_TXT[id]) { const F = LOW_TXT[id], kd = 'AK'.includes(id) ? 'brick' : 'QJ'.includes(id) ? 'wood' : 'straw', col = { A: '#d8402e', K: '#2f74e0', Q: '#2fa84a', J: '#9a4be0', T: '#f0a010', N: '#12a7b8' }[id], m = textMesh(F, 'cond', 1.72, .36, bbFace(kd), .05, 2.0), bk = textMesh(F, 'cond', 1.72, .24, M.lac(col, .14), .15, 2.0); bbBox(m); bk.position.z = -.13; G.add(bk, m); G.rotation.set(.12, -.3, 0); dist = 7.6; }
    tint(G); scene.add(G); const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100); cam.position.set(cx, elev, dist); cam.lookAt(cx, look, 0); lamp(scene, -4, 6, 6, 0, 0, 130, .5, '#fff0d8'); lamp(scene, 5, 3, -4, 0, 0, 90, .7, '#ffc79a'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 3 }); },
  // The three houses. arg = 1 straw, 2 brick, 3 mansion
  async bbhouse(w, h, id) {
    rng = 300 + +id; const { r, scene } = await pkStudio(w, h, .9, .85), G = new THREE.Group(), K = pkKit(G); bbHouse(G, K, +id); tint(G); G.rotation.y = -.45; scene.add(G); const cam = new THREE.PerspectiveCamera(22, w / h, .1, 100), t = +id === 3; cam.position.set(0, 2.3, 7.6); cam.lookAt(0, t ? .1 : 0, 0); lamp(scene, -4, 7, 6, 0, 0, 170, .5, '#fff0d8'); lamp(scene, 5, 3, -4, 0, 0, 90, .7, '#ffc79a'); softbox(scene, cam, 6, 6, 1.7, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 2 }); },
  // The village at sunset: rolling fields, a windmill, thatched roofs
  async bbbg(w, h, arg) {
    rng = 21; const { r, scene } = stage(w, h), sm = THREE.MathUtils.smoothstep; scene.environmentIntensity = 0; r.toneMappingExposure = .82; const [c, g] = cv(2400, 1500), gr = g.createLinearGradient(0, 0, 0, 1500); gr.addColorStop(0, '#2b3f86'); gr.addColorStop(.3, '#7a5aa0'); gr.addColorStop(.52, '#f08a5a'); gr.addColorStop(.68, '#ffc56a'); gr.addColorStop(1, '#ffe2a0'); g.fillStyle = gr; g.fillRect(0, 0, 2400, 1500);
    { const s = g.createRadialGradient(1580, 1000, 10, 1580, 1000, 620); s.addColorStop(0, 'rgba(255,250,214,1)'); s.addColorStop(.09, 'rgba(255,238,170,.95)'); s.addColorStop(.3, 'rgba(255,190,100,.4)'); s.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = s; g.fillRect(0, 0, 2400, 1500); } for (let i = 0; i < 2600; i++) { const x = rnd() * 2400, y = 120 + rnd() * 760, q = 24 + rnd() * 110, a = Math.max(0, fbm(x * .0026 + 4, y * .0085, 5) - .05) * .5; if (a <= 0) continue; const b = g.createRadialGradient(x, y, 0, x, y, q), warm = sm(y, 250, 800); b.addColorStop(0, `rgba(255,${Math.round(150 + warm * 60)},${Math.round(150 - warm * 30)},${a})`); b.addColorStop(1, 'rgba(255,170,120,0)'); g.fillStyle = b; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
    scene.background = tex(c); scene.fog = new THREE.FogExp2('#f0a878', .0042); const H = (x, z) => fbm(x * .011 + 2, z * .011, 4) * 26 * sm(-z, 10, 160) + Math.sin(x * .03 + z * .02) * 3 + sm(-z, 150, 330) * 26 - 9, geo = new THREE.PlaneGeometry(620, 420, 520, 360); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -190); const P = geo.attributes.position, col = new Float32Array(P.count * 3), C1 = new THREE.Color(), F = ['#7fae3a', '#d9b24a', '#5f9a34', '#c99a3a', '#8fbf48', '#6fa63c', '#e0bf5c'].map(q => new THREE.Color(q));
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, H(x, z)); const u = x * .021 + fbm(x * .01, z * .01, 3) * 1.4, v = z * .034 + fbm(x * .01 + 9, z * .01, 3) * 1.2, a = Math.floor(u), b = Math.floor(v), e = Math.min(u - a, 1 - u + a, v - b, 1 - v + b); C1.copy(F[Math.abs((a * 7 + b * 13) % 7)]); C1.offsetHSL(0, 0, (Math.sin((x * .8 + z * .3) * 2.2) * .5 + rnd() * .6) * .035); if (e < .05) C1.lerp(new THREE.Color('#2f5a22'), .8); if (z > -34) C1.lerp(new THREE.Color('#3f7a2c'), sm(z, -34, -12)); col.set([C1.r, C1.g, C1.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); const gm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); gm.receiveShadow = true; scene.add(gm);
    const at = (f, x, z, k, ry = 0) => { const q = new THREE.Group(); f(q); q.scale.setScalar(k); q.position.set(x, H(x, z) + k * 1.0, z); q.rotation.y = ry; q.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); scene.add(q); }; at(q => bbMill(q, pkKit(q), false), 25, -52, 8.2, -.4); at(q => bbHouse(q, pkKit(q), 1), -27, -44, 4.6, .5); at(q => bbHouse(q, pkKit(q), 2), -44, -62, 5.4, .7); at(q => bbHouse(q, pkKit(q), 3), 52, -86, 7.5, -.5); at(q => bbHouse(q, pkKit(q), 1), 9, -92, 4.2, 0); at(q => bbHouse(q, pkKit(q), 2), -14, -104, 5, .3); at(q => bbHouse(q, pkKit(q), 2), 78, -124, 6, -.6);
    const tg = new THREE.IcosahedronGeometry(1, 2), tm = ['#4a7f2c', '#5f9334', '#3b6b26', '#8aa83a', '#c98a34'].map(q => new THREE.MeshStandardMaterial({ color: q, roughness: 1 })), tr = new THREE.MeshStandardMaterial({ color: '#4a2f1a', roughness: 1 }); for (let k = 0, n = 0; k < 3000 && n < 240; k++) { const x = (rnd() - .5) * 260, z = -26 - rnd() * 190; if (fbm(x * .04 + 3, z * .04, 3) < .05) continue; n++; const q = 1.2 + rnd() * 1.7, y = H(x, z), T = new THREE.Mesh(new THREE.CylinderGeometry(q * .12, q * .18, q * 1.4, 7), tr); T.position.set(x, y + q * .6, z); scene.add(T); const mt = tm[Math.floor(rnd() * 5)]; for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(tg, mt); b.position.set(x + (rnd() - .5) * q, y + q * (1.6 + rnd() * .7), z + (rnd() - .5) * q); b.scale.setScalar(q * (.6 + rnd() * .35)); b.castShadow = b.receiveShadow = true; scene.add(b); } }
    const sun = new THREE.DirectionalLight('#ffc98a', 4.2); sun.position.set(70, 46, -60); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 1, far: 420 }); sun.target.position.set(0, 0, -80); scene.add(sun, sun.target); const fr = new THREE.DirectionalLight('#ffd9b0', 1.6); fr.position.set(-40, 40, 60); scene.add(fr); scene.add(new THREE.HemisphereLight('#a78ad0', '#7a8a3a', 1.5));
    const cam = new THREE.PerspectiveCamera(38, w / h, .5, 900); cam.position.set(0, 13, 26); cam.lookAt(0, 6, -60); return finish(r, scene, cam, w, h); },
  // A frame for a reel spot. arg = 1 straw, 2 brick, 3 mansion
  async bbframe(w, h, id) {
    rng = 340 + +id; const { r, scene } = await pkStudio(w, h, .9, .9), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, gold, M } = K, e = .92;
    if (id === '1') { const mats = ['#eec76c', '#d9a945', '#f5d98c', '#c48f35'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .75 })); for (let sd = 0; sd < 4; sd++) { const g = new THREE.Group(); for (let i = 0; i < 74; i++) { const L = 1.86 + rnd() * .34, m = add(cyl(.011 + rnd() * .008, .011, L, 7), mats[i % 4], (rnd() - .5) * .12, e + (rnd() - .5) * .17, (rnd() - .5) * .15, (rnd() - .5) * .05, 0, Math.PI / 2 + (rnd() - .5) * .07, g); } g.rotation.z = sd * Math.PI / 2; G.add(g); } const rp = new THREE.MeshStandardMaterial({ color: '#8a5a2a', roughness: .9 }); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const t of [-.05, .0, .05]) { add(new THREE.TorusGeometry(.125, .02, 10, 30), rp, x * e * .97 + t * 1.2, y * e, 0, 0, Math.PI / 2, 0); add(new THREE.TorusGeometry(.125, .02, 10, 30), rp, x * e, y * e * .97 + t * 1.2, 0, Math.PI / 2, 0, 0); } }
    else if (id === '2') { const col = ['#b5452e', '#c4553a', '#a23a28', '#cc6547', '#94331f']; add(box(2.06, .2, .16, .02), M.stone('#d8cdbb'), 0, e, -.05); add(box(2.06, .2, .16, .02), M.stone('#d8cdbb'), 0, -e, -.05); add(box(.2, 1.9, .16, .02), M.stone('#d8cdbb'), e, 0, -.05); add(box(.2, 1.9, .16, .02), M.stone('#d8cdbb'), -e, 0, -.05); const brick = (x, y, a, b) => add(box(a - .022, b - .022, .24, .022), new THREE.MeshStandardMaterial({ color: col[Math.floor(rnd() * 5)], roughness: .82 }), x, y, (rnd() - .5) * .025); for (const s of [-1, 1]) for (const row of [-1, 1]) for (let i = 0; i < 6; i++) { const L = 2.08 / 5.5, off = row > 0 ? 0 : -.5, x0 = -1.04 + (i + off) * L, a = Math.max(-1.04, x0), b = Math.min(1.04, x0 + L); if (b - a > .06) { brick((a + b) / 2, s * e + row * .055, b - a, .11); if (Math.abs(1) && true) { const q = Math.max(-.81, a), z = Math.min(.81, b); if (z - q > .06) brick(s * e + row * .055, (q + z) / 2, .11, z - q); } } } }
    else { const iv = new THREE.MeshPhysicalMaterial({ color: '#fbf3e2', roughness: .3, clearcoat: .6 }), pu = M.lac('#5a2388', .16); for (let sd = 0; sd < 4; sd++) { const g = new THREE.Group(); add(box(2.0, .2, .2, .05), iv, 0, e, 0, 0, 0, 0, g); add(box(1.66, .035, .06, .015), gold, 0, e - .085, .09, 0, 0, 0, g); add(box(1.9, .04, .07, .015), gold, 0, e + .085, .08, 0, 0, 0, g); add(box(1.5, .06, .04, .02), pu, 0, e, .1, 0, 0, 0, g); g.rotation.z = sd * Math.PI / 2; G.add(g); add(cyl(.155, .155, .3, 50), gold, (sd < 2 ? 1 : -1) * e, (sd % 3 ? 1 : -1) * e, .0, Math.PI / 2); const gem = add(new THREE.OctahedronGeometry(.1, 2), new THREE.MeshPhysicalMaterial({ color: '#b04bff', roughness: .03, clearcoat: 1, emissive: '#6a14c0', emissiveIntensity: .6 }), (sd < 2 ? 1 : -1) * e, (sd % 3 ? 1 : -1) * e, .17); gem.scale.z = .6; } }
    tint(G); scene.add(G); const cam = new THREE.PerspectiveCamera(12, w / h, .1, 100); cam.position.set(0, .9, 11.4); cam.lookAt(0, 0, 0); r.toneMappingExposure = 1.25; lamp(scene, -4, 6, 6, 0, 0, 260, .5, '#fff0d8'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 2 }); },
  // The windmill's wheel, seen from the front. arg = '8' (segments in the pigs' colours) or '6g' (golden), 'hub' = the cap in the middle
  async bbwheel(w, h, id) {
    rng = 380; const { r, scene } = await pkStudio(w, h, .86, .9), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, gold, M } = K, n = parseInt(id) || 8, au = id.includes('g');
    if (id === 'hub') { const P = buildPig('brick', {}, 170); P.scale.setScalar(.5); P.position.set(0, .02, .3); P.rotation.x = .06; add(cyl(.62, .66, .2, 90), bbWood('#7a4420'), 0, 0, -.2, Math.PI / 2); add(new THREE.TorusGeometry(.63, .06, 20, 110), gold, 0, 0, -.1); G.add(P); } else {
      const cols = au ? ['#f0b429', '#8a1f9c', '#f0b429', '#8a1f9c', '#f0b429', '#8a1f9c'] : ['#1f9a53', '#d8402e', '#1b6fd0', '#e08a10', '#1f9a53', '#d8402e', '#1b6fd0', '#e08a10']; for (let i = 0; i < n; i++) { const a0 = Math.PI / 2 - (i + .5) / n * TAU, s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 0, 1.36, a0, a0 + TAU / n, false); s.lineTo(0, 0); add(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 60 }), M.lac(cols[i], .22), 0, 0, 0); add(box(.05, 1.36, .12, .02), gold, Math.cos(a0) * .68, Math.sin(a0) * .68, .08, 0, 0, a0 - Math.PI / 2); }
      add(new THREE.TorusGeometry(1.42, .13, 26, 180), au ? gold : bbWood('#8a4f24'), 0, 0, .06); add(new THREE.TorusGeometry(1.32, .03, 14, 160), gold, 0, 0, .15); add(new THREE.TorusGeometry(1.53, .03, 14, 160), gold, 0, 0, .1); for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * TAU; add(new THREE.SphereGeometry(.05, 24, 16), new THREE.MeshStandardMaterial({ color: '#fff3c8', emissive: '#ffd98a', emissiveIntensity: 2.2 }), Math.cos(a) * 1.42, Math.sin(a) * 1.42, .19); } }
    tint(G); scene.add(G); const cam = new THREE.PerspectiveCamera(14, w / h, .1, 100); cam.position.set(0, 0, id === 'hub' ? 6.4 : 13.4); cam.lookAt(0, 0, 0); lamp(scene, -4, 6, 6, 0, 0, 130, .5, '#fff0d8'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 2 }); },
  // Turbo Strikers (2.2): the same rocket cars and ball as the live match, as reel symbols.
  async gssym(w, h, id) {
    rng = 60 + id.charCodeAt(0) * 3 + (id.charCodeAt(1) || 0); const { r, scene } = await pkStudio(w, h, .9, .9), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, gold, steel, M } = K; let dist = 7.6, look = 0, elev = .6, bounces = 7;
    const car = (team, num, k = 1) => { const c = buildCar(team, { fine: true, num }); c.traverse(o => { if (o.isMesh && o.material.polygonOffset) o.material.side = THREE.DoubleSide; }); c.scale.setScalar(k); return c; };
    if (id === 'P1' || id === 'P2') { const c = car(id === 'P1' ? 'orange' : 'blue', id === 'P1' ? '7' : '10', .5), s = id === 'P1' ? 1 : -1; c.rotation.set(.05, s * .72, 0, 'YXZ'); c.position.set(0, -.56, 0); G.add(c); elev = 1.75; look = -.02; dist = 7.4; }
    const LT = (c, e) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .26, metalness: .4, clearcoat: 1, emissive: e, emissiveIntensity: .55 }), glowM = (c, k = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: .3 });
    if (id === 'W') { // the cup, with the match ball on top
      const au = M2.gold(); au.side = THREE.DoubleSide; const g = new THREE.Group(), pr = [[0, -1.02], [.62, -1.02], [.66, -.92], [.5, -.82], [.2, -.72], [.13, -.5], [.17, -.36], [.4, -.18], [.66, .14], [.78, .62], [.74, .62], [.62, .16], [.32, -.08], [0, -.14]].map(q => new THREE.Vector2(...q)); add(new THREE.LatheGeometry(pr, 110), au, 0, 0, 0, 0, 0, 0, g); add(new THREE.TorusGeometry(.77, .035, 16, 110), au, 0, .62, 0, Math.PI / 2, 0, 0, g); for (const sd of [-1, 1]) { const hc = new THREE.CatmullRomCurve3([[.72, .46], [1.04, .5], [1.1, .2], [.86, -.08], [.52, -.1]].map(q => new THREE.Vector3(q[0] * sd, q[1], 0))); add(new THREE.TubeGeometry(hc, 60, .05, 16), au, 0, 0, 0, 0, 0, 0, g); }
      const b = buildBall(.5, { W: 1536, seg: 110 }); b.position.y = .82; b.rotation.set(.3, .5, .2); g.add(b); g.scale.setScalar(.9); g.position.y = .02; G.add(g); const bn = banner('WILD', 'cond', '#0c3ea8', LT('#ffc53a', '#c67a10'), 1.95); bn.scale.setScalar(1.08); bn.position.set(0, -.74, .72); G.add(bn); elev = 1.0; }
    else if (id === 'S') { // the ball on the centre spot, floodlit
      const [c, g] = cv(1024, 1024); g.fillStyle = '#0f7a44'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 8; i += 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(i * 128, 0, 128, 1024); } for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,30,10,.22)' : 'rgba(190,255,190,.16)'; g.fillRect(rnd() * 1024, rnd() * 1024, 2, 8); } g.strokeStyle = '#f4fff8'; g.lineWidth = 30; g.beginPath(); g.moveTo(0, 512); g.lineTo(1024, 512); g.stroke(); g.beginPath(); g.arc(512, 512, 330, 0, TAU); g.stroke();
      const d = new THREE.Group(); add(cyl(1.14, 1.2, .16, 110), M.lac('#10182c', .2), 0, 0, 0, 0, 0, 0, d); add(new THREE.CircleGeometry(1.1, 110), new THREE.MeshStandardMaterial({ map: tex(c), roughness: .85 }), 0, .085, 0, -Math.PI / 2, 0, .35, d); add(new THREE.TorusGeometry(1.14, .05, 18, 130), gold, 0, .07, 0, Math.PI / 2, 0, 0, d); add(new THREE.TorusGeometry(1.2, .035, 14, 130), glowM('#4fc4ff', 1.8), 0, -.03, 0, Math.PI / 2, 0, 0, d); d.position.y = -.52; G.add(d); const b = buildBall(.68, { W: 1536, seg: 110 }); b.position.y = .26; b.rotation.set(.2, .9, .25); G.add(b); const bn = banner('KICKOFF', 'cond', '#c2410c', LT('#fff3d0', '#a06a10'), 2.05); bn.scale.setScalar(1.04); bn.rotation.x = -.18; bn.position.set(0, -.66, 1.32); G.add(bn); G.position.y = .1; elev = 2.3; dist = 7.9; }
    else if (id === 'P3') { const b = buildBall(1.02, { W: 1536, seg: 130 }); b.rotation.set(.35, .6, .15); G.add(b); elev = .5; }
    else if (id === 'P4') { // a race wheel with a glowing rim
      const tp = [[.66, -.36], [.94, -.38], [1.02, -.28], [1.04, 0], [1.02, .28], [.94, .38], [.66, .36]].map(q => new THREE.Vector2(...q)), tg = new THREE.LatheGeometry(new THREE.SplineCurve(tp).getPoints(50), 130); tg.rotateX(Math.PI / 2); add(tg, new THREE.MeshStandardMaterial({ color: '#17181d', roughness: .7 })); for (let i = 0; i < 30; i++) { const t = i / 30 * TAU; for (const z of [-.17, .17]) add(box(.06, .1, .26, .02), new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: .8 }), Math.cos(t) * 1.035, Math.sin(t) * 1.035, z, 0, 0, t + (z > 0 ? .2 : -.2)); }
      add(cyl(.7, .7, .5, 100), M.lac('#161a24', .3), 0, 0, -.04, Math.PI / 2); add(new THREE.TorusGeometry(.7, .055, 20, 130), steel, 0, 0, .3); add(new THREE.TorusGeometry(.6, .028, 14, 120), glowM('#ff9a3a', 2), 0, 0, .28); for (let i = 0; i < 5; i++) { const t = i / 5 * TAU + .3, q = add(box(.15, .56, .16, .05), M.lac('#ff6a0a', .18), Math.cos(t + Math.PI / 2) * .35, Math.sin(t + Math.PI / 2) * .35, .3); q.rotation.z = t; } add(cyl(.17, .2, .2, 60), gold, 0, 0, .36, Math.PI / 2); const ic = iconMesh('round-star', .2, .04, M.lac('#fff', .2), .008); ic.position.z = .47; G.add(ic); G.rotation.set(.1, -.55, 0); elev = .3; dist = 7.8; }
    else if (id === 'O') { // a boost orb: fire caught in glass, on its pad
      const gl = new THREE.Mesh(new THREE.SphereGeometry(.8, 100, 70), new THREE.MeshPhysicalMaterial({ color: '#ffe2b0', transmission: 1, roughness: 0, ior: 1.18, thickness: .3 })); gl.position.y = .18; G.add(gl); const fl = iconMesh('flame', 1.02, .3, glowM('#ff7a12', 2.4), .06); fl.position.set(0, .16, -.12); G.add(fl); const f2 = iconMesh('flame', .56, .34, glowM('#ffe08a', 2.6), .04); f2.position.set(0, .02, -.1); G.add(f2);
      for (const [rx, rz] of [[1.25, .35], [1.25, -.6]]) add(new THREE.TorusGeometry(.98, .035, 16, 140), gold, 0, .18, 0, rx, 0, rz); add(cyl(.62, .78, .2, 90), M.lac('#10182c', .2), 0, -.88, 0); add(new THREE.TorusGeometry(.66, .045, 16, 110), glowM('#ffb03a', 2.2), 0, -.77, 0, Math.PI / 2); add(new THREE.TorusGeometry(.78, .04, 16, 110), gold, 0, -.95, 0, Math.PI / 2); elev = 1.5; }
    else if (id === 'car') { const c = car('orange', '7', .5); c.rotation.set(-Math.PI / 2 + .5, Math.PI, 0, 'YXZ'); c.rotation.set(0, Math.PI, 0); G.add(c); dist = 3.9; elev = 7.6; look = -.1; } // seen from behind and above, driving up the screen: it smashes through a reel
    else if (id === 'G') { const b = buildBall(1.02, { W: 1536, seg: 130, gold: true }); b.rotation.set(.35, .6, .15); G.add(b); elev = .5; } // the golden ball
    else if (LOW_TXT[id]) { const F = LOW_TXT[id], col = { A: '#ff5a1c', K: '#1f74ff', Q: '#12b26a', J: '#8d43ea', T: '#f0a010', N: '#10a7c4' }[id], bk = textMesh(F, 'cond', 1.72, .24, M.steel('#dfe7f2', .16), .12, 2.0), m = textMesh(F, 'cond', 1.72, .36, M.lac(col, .12), .045, 2.0); bk.position.z = -.12; G.add(bk, m); const gl = textMesh(F, 'cond', 1.72, .06, glowM(col, 1.5), .17, 2.0); gl.position.z = -.2; G.add(gl); G.rotation.set(.12, -.3, 0); dist = 7.6; }
    scene.add(G); lamp(scene, -4, 6, 7, 0, 0, 120, .5, '#fff0d8'); lamp(scene, 5, 5, -3, 0, 0, 120, .6, '#8fc4ff'); const cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, elev, dist); cam.lookAt(0, look, 0); softbox(scene, cam, 6, 6, 1.7, [-3, 2.5, 0]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces, tb: 6 }); },
  // Pot of Gold (Free Bet Blackjack's side bet): a black iron pot heaped with coins, and one coin on its own.
  async pog(w, h, id) {
    rng = 41; const { r, scene } = await pkStudio(w, h, .9, .85), G = new THREE.Group(), K = pkKit(G), { add, cyl, gold } = K, cam = new THREE.PerspectiveCamera(20, w / h, .1, 100);
    const coin = (R, th) => { const c = new THREE.Group(), au = M2.gold(); add(cyl(R, R, th, 90), au, 0, 0, 0, Math.PI / 2, 0, 0, c); for (const z of [-1, 1]) add(new THREE.TorusGeometry(R * .93, R * .075, 18, 90), au, 0, 0, z * th * .42, 0, 0, 0, c); const i = iconMesh('clover', R * 1.12, th * .5, au, .012); i.position.z = th * .45; c.add(i); return c; };
    if (id === 'coin') { const c = coin(1, .2); c.rotation.set(-.1, -.38, .1); G.add(c); cam.position.set(0, 0, 6.5); cam.lookAt(0, 0, 0); }
    else {
      const iron = new THREE.MeshPhysicalMaterial({ color: '#15171d', roughness: .34, metalness: .55, clearcoat: .7, clearcoatRoughness: .25, side: THREE.DoubleSide }), pr = [[0, -.86], [.42, -.84], [.78, -.66], [1.02, -.34], [1.09, 0], [1.0, .34], [.84, .52], [.84, .6], [1.02, .66], [1.04, .74], [.96, .78], [.78, .72], [.76, .5], [.9, .3], [.96, 0], [.6, -.3], [0, -.3]].map(v => new THREE.Vector2(...v)), cur = new THREE.SplineCurve(pr);
      add(new THREE.LatheGeometry(cur.getPoints(120), 120), iron, 0, 0, 0); add(new THREE.TorusGeometry(1.0, .065, 20, 140), gold, 0, .72, 0, Math.PI / 2); add(new THREE.TorusGeometry(1.085, .03, 16, 140), gold, 0, .06, 0, Math.PI / 2);
      for (const a of [.7, 2.44, -1.57]) add(new THREE.SphereGeometry(.17, 30, 20), iron, Math.cos(a) * .55, -.86, Math.sin(a) * .55); for (const sd of [-1, 1]) add(new THREE.TorusGeometry(.2, .045, 16, 60), gold, sd * 1.12, .36, 0, 0, Math.PI / 2 + sd * .3, 0);
      for (let i = 0; i < 90; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * .82, y = .6 + (1 - (q / .84) ** 2) * .5 * (.55 + rnd() * .55), c = coin(.235, .055); c.position.set(Math.cos(a) * q, y, Math.sin(a) * q); c.rotation.set(-1.3 + (rnd() - .5) * 1.3, (rnd() - .5) * 1.4, rnd() * 3); G.add(c); }
      for (const [x, y, z, rx, ry] of [[-.5, .98, .55, -.12, -.3], [.42, 1.06, .5, -.3, -.4], [0, 1.2, .3, -.2, .05]]) { const c = coin(.27, .06); c.position.set(x, y, z); c.rotation.set(rx, ry, rnd()); G.add(c); }
      const m = medallion(.36, '#0f7a45', gold, K.M.lac('#0f7a45', .2)); m.position.set(0, -.1, 1.12); m.rotation.x = .04; G.add(m); const i = iconMesh('clover', .44, .05, gold, .01); i.position.set(0, -.1, 1.17); G.add(i);
      G.position.y = -.1; cam.position.set(0, 2.3, 8.0); cam.lookAt(0, .06, 0); }
    scene.add(G); lamp(scene, -4, 7, 6, 0, 0, 120, .5, '#fff0d8'); lamp(scene, 5, 4, -4, 0, 0, 90, .6, '#8fe0b0'); softbox(scene, cam, 6, 6, 1.6, [-3, 2.5, 0]); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 4 }); },
  // Reel symbols: real little objects, not badges.
  async pksym(w, h, id) {
    rng = 90 + id.charCodeAt(0) * 3 + (id.charCodeAt(1) || 0); const { r, scene } = await pkStudio(w, h, .86, .9), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, rod, snow, gold, steel, dark, M } = K; let dist = 7.4, look = 0, elev = .5;
    if (id === 'W') { const c = new THREE.Group(); pkSnowcat(c); c.scale.setScalar(.74); c.rotation.set(.24, -.55, 0); c.position.set(-.13, -.3, 0); G.add(c); const LT = new THREE.MeshPhysicalMaterial({ color: '#ffc53a', roughness: .28, metalness: .35, clearcoat: 1, emissive: '#c67a10', emissiveIntensity: .55 }), b = banner('WILD', 'serif', '#b3141f', LT, 1.95); b.scale.setScalar(1.06); b.position.set(0, -.72, 1.0); G.add(b); }
    else if (id === 'S') { // a folded trail map: the mountain, the dotted route to the top and a flag, with a gold compass
      const [c, g] = cv(1024, 760); g.fillStyle = '#efe2c0'; g.fillRect(0, 0, 1024, 760); const sky = g.createLinearGradient(0, 40, 0, 720); sky.addColorStop(0, '#8fc7ee'); sky.addColorStop(1, '#dff1fb'); g.fillStyle = sky; g.fillRect(36, 36, 952, 688); const poly = (p, col) => { g.fillStyle = col; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
      poly([[36, 724], [36, 520], [230, 330], [420, 560], [560, 724]], '#7ea6cf'); poly([[480, 724], [780, 360], [988, 560], [988, 724]], '#7ea6cf'); poly([[130, 724], [512, 120], [900, 724]], '#f7fbff'); poly([[512, 120], [900, 724], [640, 724], [560, 430], [600, 300]], '#c2d8ef'); g.strokeStyle = '#c4141f'; g.lineWidth = 22; g.lineCap = 'round'; g.setLineDash([2, 40]); g.beginPath(); g.moveTo(330, 670); g.bezierCurveTo(820, 640, 760, 480, 520, 480); g.bezierCurveTo(330, 470, 420, 330, 560, 330); g.bezierCurveTo(620, 320, 560, 230, 512, 170); g.stroke(); g.setLineDash([]); for (const [x, y, k] of [[230, 660, 1], [170, 690, .8], [820, 690, 1], [900, 670, .8]]) poly([[x - 34 * k, y], [x, y - 90 * k], [x + 34 * k, y]], '#1d6b45'); g.strokeStyle = '#a37a34'; g.lineWidth = 10; g.strokeRect(36, 36, 952, 688);
      const t = tex(c), W = 2.35, H = 1.72, geo = new THREE.BoxGeometry(W, H, .035, 120, 2, 1), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const u = (P.getX(i) / W + .5) * 4, f = Math.abs((u % 2) - 1); P.setZ(i, P.getZ(i) + (f - .5) * .3); } geo.computeVertexNormals(); add(geo, new THREE.MeshStandardMaterial({ map: t, roughness: .7 }), 0, .22, 0, -.1, .14, -.05);
      const pole = new THREE.Group(); add(cyl(.022, .022, .8, 16), gold, 0, .4, 0, 0, 0, 0, pole); add(new THREE.SphereGeometry(.05, 16, 12), gold, 0, .82, 0, 0, 0, 0, pole); const fs = new THREE.Shape(); fs.moveTo(0, .78); fs.lineTo(.42, .62); fs.lineTo(0, .46); add(new THREE.ExtrudeGeometry(fs, { depth: .03, bevelEnabled: true, bevelThickness: .01, bevelSize: .01 }), M.lac('#d8202c'), 0, 0, 0, 0, 0, 0, pole); pole.position.set(-.02, .78, .1); pole.scale.setScalar(.72); pole.rotation.z = -.05; G.add(pole);
      const LT = new THREE.MeshPhysicalMaterial({ color: '#ffc53a', roughness: .28, metalness: .35, clearcoat: 1, emissive: '#c67a10', emissiveIntensity: .55 }), b = banner('BONUS', 'serif', '#123a8c', LT, 2.05); b.scale.setScalar(1.06); b.position.set(0, -.84, .62); G.add(b); }
    else if (id[0] === 'O') { // a blueprint with the building growing out of it
      const kind = id[1].toUpperCase(), col = { L: '#ff5a4a', H: '#35e0dc', C: '#ffc04a' }[kind], [c, g] = cv(900, 900); g.fillStyle = '#1450b8'; g.fillRect(0, 0, 900, 900); g.strokeStyle = 'rgba(190,220,255,.35)'; g.lineWidth = 4; for (let i = 0; i <= 900; i += 75) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 900); g.moveTo(0, i); g.lineTo(900, i); g.stroke(); } g.strokeStyle = '#eaf4ff'; g.lineWidth = 16; g.strokeRect(48, 48, 804, 804); g.lineWidth = 9; g.beginPath(); g.arc(450, 450, 320, 0, TAU); g.moveTo(90, 450); g.lineTo(810, 450); g.moveTo(450, 90); g.lineTo(450, 810); g.stroke();
      const geo = new THREE.BoxGeometry(2.3, .03, 2.3, 90, 1, 1), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), e = Math.max(0, Math.abs(x) - .95); P.setY(i, P.getY(i) + e * e * 5.5); } geo.computeVertexNormals(); const pap = new THREE.Group(); add(geo, new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .5, clearcoat: .3 }), 0, 0, 0, 0, 0, 0, pap); for (const sd of [-1, 1]) { const rl = add(cyl(.13, .13, 2.32, 40), M.lac('#0f3f96', .4), sd * 1.17, .16, 0, Math.PI / 2, 0, 0, pap); for (const z of [-1.17, 1.17]) add(new THREE.SphereGeometry(.15, 24, 16), gold, sd * 1.17, .16, z, 0, 0, 0, pap); } add(new THREE.TorusGeometry(.98, .05, 16, 90), M.glow(col, 1.5), 0, .05, 0, Math.PI / 2, 0, 0, pap);
      const m = new THREE.Group(); pkBuilding(m, kind + '1'); m.children[0].visible = false; m.scale.setScalar(kind === 'H' ? .82 : .86); m.position.set(kind === 'C' ? 0 : .04, .05, kind === 'H' ? -.02 : .05); pap.add(m); pap.scale.setScalar(.83); pap.rotation.set(.62, -.3, 0); pap.position.y = -.34; G.add(pap); dist = 7.8; elev = .9; look = .02; }
    else if (id === 'P1') { // a snow globe with a lit chalet inside
      const gl = new THREE.Mesh(new THREE.SphereGeometry(1.02, 90, 60), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0, ior: 1.12, thickness: .2, specularIntensity: 1 })); gl.position.y = .2; G.add(gl); const base = [[0, 0], [.98, 0], [1.02, .06], [.98, .14], [.86, .2], [.84, .34], [.9, .4], [.86, .48], [0, .48]].map(v => new THREE.Vector2(...v)), bm = M.lac('#9c1420', .2); bm.side = THREE.DoubleSide; add(new THREE.LatheGeometry(base, 90), bm, 0, -1.12, 0); add(new THREE.TorusGeometry(.93, .04, 16, 100), gold, 0, -.98, 0, Math.PI / 2); add(new THREE.TorusGeometry(.86, .045, 16, 100), gold, 0, -.66, 0, Math.PI / 2);
      const s = new THREE.Group(), KK = pkKit(s); KK.mound(.8, .2, 5); const c = chalet(); c.scale.setScalar(.185); c.position.set(-.12, 0, 0); s.add(c); KK.pine(-.52, .1, .62); KK.pine(.6, .16, .5); KK.pine(.35, -.4, .7); s.position.y = -.34; s.rotation.y = -.25; G.add(s); for (let i = 0; i < 46; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * .8, y = -.2 + rnd() * 1.1; if (Math.hypot(q, y - .2) < .92) add(new THREE.SphereGeometry(.016 + rnd() * .014, 10, 8), snow, Math.cos(a) * q, y, Math.sin(a) * q * .8 + .15); } dist = 7.7; elev = .8; }
    else if (id === 'P2') { // mirrored ski goggles
      const lens = new THREE.Shape(); lens.moveTo(-1.02, .28); lens.quadraticCurveTo(-.98, .56, -.6, .58); lens.quadraticCurveTo(0, .66, .6, .58); lens.quadraticCurveTo(.98, .56, 1.02, .28); lens.quadraticCurveTo(1.04, -.34, .66, -.46); lens.quadraticCurveTo(.34, -.52, .16, -.2); lens.quadraticCurveTo(0, -.02, -.16, -.2); lens.quadraticCurveTo(-.34, -.52, -.66, -.46); lens.quadraticCurveTo(-1.04, -.34, -1.02, .28);
      const bend = (m, k = .2) => { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) - P.getX(i) * P.getX(i) * k); m.geometry.computeVertexNormals(); return m; }; const mk = (dep, bev, mat, sc, z) => { const geo = new THREE.ExtrudeGeometry(lens, { depth: dep, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 8, curveSegments: 40 }); const m = add(geo, mat, 0, 0, 0); m.geometry.scale(sc, sc * 1.03, 1); m.geometry.translate(0, .02, z); return bend(m); };
      mk(.36, .1, M.lac('#f6f7fb', .2), 1.0, -.25); mk(.12, .05, gold, .95, .13);
      { // the lens: a smooth dome cut to the frame's outline, with a sunset and our mountain reflected in it
        const [c, g] = cv(1024, 560), gr = g.createLinearGradient(0, 0, 0, 560); [[0, '#2a1a78'], [.3, '#a3237e'], [.55, '#ff6a2a'], [.72, '#ffd25a'], [1, '#ff8a1c']].forEach(([t, q]) => gr.addColorStop(t, q)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 560); const pl = (p, q) => { g.fillStyle = q; g.beginPath(); p.forEach(([x, y], n) => n ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); }; pl([[0, 560], [0, 400], [150, 300], [260, 390], [400, 180], [480, 250], [560, 330], [700, 230], [860, 390], [1024, 320], [1024, 560]], 'rgba(60,16,80,.62)'); pl([[400, 180], [340, 270], [385, 262], [410, 300], [440, 255], [480, 250]], 'rgba(255,240,230,.9)'); pl([[700, 230], [650, 285], [695, 278], [730, 300], [752, 275]], 'rgba(255,240,230,.8)'); g.globalCompositeOperation = 'lighter'; pl([[90, 0], [240, 0], [80, 560], [-70, 560]], 'rgba(255,255,255,.16)'); pl([[290, 0], [330, 0], [170, 560], [130, 560]], 'rgba(255,255,255,.12)');
        const pts = lens.getPoints(60), geo = new THREE.PlaneGeometry(2.1, 1.16, 150, 90), Q = geo.attributes.position; const inside = (x, y) => { let r0 = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) if ((pts[a].y > y) !== (pts[b].y > y) && x < (pts[b].x - pts[a].x) * (y - pts[a].y) / (pts[b].y - pts[a].y) + pts[a].x) r0 = !r0; return r0; };
        for (let n = 0; n < Q.count; n++) { let x = Q.getX(n), y = Q.getY(n) + .05, bd = 1e9, bx = 0, by = 0; for (let a = 0; a < pts.length; a++) { const A0 = pts[a], B0 = pts[(a + 1) % pts.length], dx = B0.x - A0.x, dy = B0.y - A0.y, t = Math.max(0, Math.min(1, ((x - A0.x) * dx + (y - A0.y) * dy) / (dx * dx + dy * dy || 1))), qx = A0.x + dx * t, qy = A0.y + dy * t, d = (qx - x) ** 2 + (qy - y) ** 2; if (d < bd) { bd = d; bx = qx; by = qy; } } if (!inside(x, y)) { x = bx; y = by; bd = 0; } Q.setXYZ(n, x * .9, y * .9 + .01, .27 + .13 * (1 - Math.exp(-Math.sqrt(bd) * 9)) - x * x * .17); }
        geo.computeVertexNormals(); const t = tex(c); add(geo, new THREE.MeshPhysicalMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .42, metalness: .35, roughness: .1, clearcoat: 1, clearcoatRoughness: .02, side: THREE.DoubleSide })); }
      for (const sd of [-1, 1]) { const b = add(box(.95, .5, .07, .03), M.lac('#cf1e2a', .55), sd * 1.32, .02, -.72, 0, sd * 1.02, 0); add(box(.18, .56, .1, .03), gold, sd * 1.1, .02, -.33, 0, sd * 1.02, 0); add(box(.97, .07, .075, .02), M.lac('#ffffff', .5), sd * 1.32, .02, -.715, 0, sd * 1.02, 0); } G.rotation.set(.16, -.3, .05); G.scale.setScalar(.98); dist = 7.6; }
    else if (id === 'P3') { // race skis and poles, crossed
      const ski = (col, rz, z) => { const g = new THREE.Group(), n = 90, geo = new THREE.BoxGeometry(.46, 2.75, .05, 8, n, 1), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = y / 1.375, w = (.82 + .3 * t * t) * (t > .8 ? Math.sqrt(Math.max(0, 1 - ((t - .8) / .2) ** 2)) * .98 + .02 : 1); P.setX(i, P.getX(i) * w); P.setZ(i, P.getZ(i) + (t > .62 ? (t - .62) ** 2 * 2.6 : 0)); } geo.computeVertexNormals(); add(geo, M.lac(col, .16), 0, 0, 0, 0, 0, 0, g); for (const y of [-.95, .6]) add(box(.3, .5, .012, .005), gold, 0, y, .03, 0, 0, 0, g); add(box(.05, 1.6, .012, .004), M.lac('#ffffff', .2), 0, -.1, .031, 0, 0, 0, g); add(box(.2, .42, .13, .04), M.lac('#15161b', .3), 0, -.12, .09, 0, 0, 0, g); add(box(.22, .1, .17, .03), gold, 0, .1, .1, 0, 0, 0, g); add(box(.22, .1, .17, .03), gold, 0, -.34, .1, 0, 0, 0, g); g.rotation.z = rz; g.position.z = z; G.add(g); };
      const polee = (rz, z) => { const g = new THREE.Group(); add(cyl(.026, .02, 2.3, 16), steel, 0, 0, 0, 0, 0, 0, g); add(cyl(.05, .045, .34, 20), M.lac('#15161b', .4), 0, 1.1, 0, 0, 0, 0, g); add(cyl(.13, .13, .03, 30), M.lac('#cf1e2a'), 0, -.98, 0, 0, 0, 0, g); g.rotation.z = rz; g.position.z = z; G.add(g); }; polee(.95, -.2); polee(-.95, -.26); ski('#1c56c8', .5, -.06); ski('#cf1e2a', -.5, .12); const b = medallion(.42, '#123a8c', gold, M.lac('#123a8c')); b.position.set(0, -.04, .36); G.add(b); const ic = iconMesh('snowflake-1', .56, .06, M.lac('#ffffff', .2), .012); ic.position.set(0, -.04, .39); G.add(ic); G.rotation.set(.04, -.22, 0); G.scale.setScalar(.95); }
    else if (id === 'P4') { // cocoa with marshmallows in an enamel mug
      const pr = [[0, -.86], [.7, -.86], [.76, -.8], [.8, -.5], [.8, .56], [.83, .62], [.8, .66], [.74, .62], [.73, .5], [.73, -.7], [0, -.74]].map(v => new THREE.Vector2(...v)), mm = M.lac('#1f8f5a', .14); mm.side = THREE.DoubleSide; add(new THREE.LatheGeometry(pr, 100), mm, -.12, 0, 0); add(new THREE.TorusGeometry(.815, .035, 16, 100), gold, -.12, .63, 0, Math.PI / 2); const hc = new THREE.CatmullRomCurve3([[.6, .36, 0], [1.02, .42, 0], [1.2, .08, 0], [1.06, -.34, 0], [.62, -.42, 0]].map(q => new THREE.Vector3(...q))); add(new THREE.TubeGeometry(hc, 60, .095, 20), mm); add(cyl(.72, .72, .03, 60), new THREE.MeshPhysicalMaterial({ color: '#4a2412', roughness: .25, clearcoat: .6 }), -.12, .47, 0);
      for (const [x, z, y, a] of [[-.42, .2, .56, .3], [.12, .28, .56, .9], [-.12, -.2, .57, .2], [.28, -.16, .56, 1.3], [-.5, -.24, .55, .6], [-.14, .3, .74, .5]]) add(box(.3, .24, .3, .09), M.lac('#fffaf0', .6), x, y, z, .2 * a, a, .15); const cane = new THREE.CatmullRomCurve3([[.3, .3, -.42], [.42, 1.1, -.46], [.5, 1.42, -.46], [.78, 1.5, -.46], [.86, 1.24, -.46]].map(q => new THREE.Vector3(...q))); const [cc, cg] = cv(256, 32); cg.fillStyle = '#fff'; cg.fillRect(0, 0, 256, 32); cg.fillStyle = '#d8202c'; for (let i = -1; i < 9; i++) { cg.beginPath(); cg.moveTo(i * 32, 0); cg.lineTo(i * 32 + 16, 0); cg.lineTo(i * 32 + 32, 32); cg.lineTo(i * 32 + 16, 32); cg.fill(); } add(new THREE.TubeGeometry(cane, 90, .06, 20), new THREE.MeshPhysicalMaterial({ map: tex(cc), roughness: .15, clearcoat: 1 }));
      const ic = iconMesh('snowflake-1', .8, .05, M.lac('#ffffff', .2), .012); ic.position.set(-.12, -.12, .79); const s0 = ic.geometry.attributes.position; for (let i = 0; i < s0.count; i++) s0.setZ(i, s0.getZ(i) - s0.getX(i) ** 2 * .62); G.add(ic); G.position.y = -.2; G.scale.setScalar(.92); G.rotation.y = -.25; dist = 7.9; elev = 2.1; look = -.02; }
    else { const F = LOW_TXT[id], sh = textShapes(F, 'serif'), m = textMesh(F, 'serif', 1.62, .34, M.lac(PK_LOW[id], .14), .05, 2.05), bk = textMesh(F, 'serif', 1.62, .2, M.steel('#e6ecf4', .18), .13, 2.05); bk.position.z = -.1; m.position.z = 0; G.add(bk, m); const g0 = new THREE.ShapeGeometry(sh); g0.computeBoundingBox(); const b = g0.boundingBox, k = m.userData.h / (b.max.y - b.min.y); pkCaps(G, sh, k, (b.max.x + b.min.x) / 2 * k, (b.max.y + b.min.y) / 2 * k - .06, -.06, .42); G.rotation.set(.16, -.26, 0); dist = 7.4; }
    scene.add(G); lamp(scene, -4, 6, 7, 0, 0, 110, .5, '#fff0d8'); lamp(scene, 5, 5, -3, 0, 0, 90, .6, '#a9c4ff'); const cam = new THREE.PerspectiveCamera(20, w / h, .1, 100); cam.position.set(0, elev, dist); cam.lookAt(0, look, 0); softbox(scene, cam, 6, 6, 1.7, [-3, 2.5, 0]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 6, tb: 8 }); },
  // A space on the trail: a lacquered disc in a gold ring on trodden snow, seen from the board's camera.
  async pkpad(w, h, id) {
    rng = 11; const { r, scene } = await pkStudio(w, h, .84, .9), G = new THREE.Group(), K = pkKit(G), { add, cyl, gold, snow, M } = K, [col, ic] = PK_PAD[id], big = id === 'peak' ? 1.05 : 1;
    const g = new THREE.SphereGeometry(1, 90, 40), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1.24 * (1 + fbm(Math.cos(a) * 2 + 3, Math.sin(a) * 2, 3) * .12); P.setXYZ(i, P.getX(i) * k, P.getY(i) * .16, P.getZ(i) * k); } g.computeVertexNormals(); add(g, snow, 0, -.02, 0);
    add(cyl(1, 1.05, .2, 100), M.wood('#3c2212'), 0, .1, 0); add(new THREE.TorusGeometry(.96, .07, 20, 120), id === 'slide' ? M.steel('#aeb8c8') : gold, 0, .2, 0, Math.PI / 2); add(cyl(.92, .92, .04, 100), M.lac(new THREE.Color(col).multiplyScalar(.75), .3), 0, .2, 0); add(new THREE.TorusGeometry(.78, .015, 12, 100), id === 'slide' ? M.steel('#aeb8c8') : gold, 0, .225, 0, Math.PI / 2);
    if (ic) { const m = iconMesh(ic, 1.12, .1, id === 'slide' ? M.lac('#e8f0fb', .3) : id === 'spring' ? M.lac('#d8fffb', .2) : gold, .02), o = new THREE.Group(); m.rotation.x = -Math.PI / 2; o.add(m); o.position.y = .23; G.add(o); }
    if (id === 'lift') { const q = new THREE.Group(), KK = pkKit(q); q.add(pkCar(KK, 0, .78, 0, 1.25, '#f4f6fb')); q.rotation.x = -Math.PI / 2 + .25; q.position.set(0, .4, .02); q.scale.set(1, 1, .45); G.add(q); }
    G.scale.setScalar(big * .92); scene.add(G); lamp(scene, -4, 7, 5, 0, 0, 110, .5, '#fff0d8'); const e = 38 * Math.PI / 180, cam = new THREE.OrthographicCamera(-1.25, 1.25, 1.25 * h / w, -1.25 * h / w, .1, 60); cam.position.set(0, Math.sin(e) * 12, Math.cos(e) * 12); cam.lookAt(0, .08, 0); const pc = new THREE.PerspectiveCamera(20, 1, .1, 100); pc.position.copy(cam.position); softbox(scene, pc, 5, 5, 1.5, [-4, 4, 0]);
    return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 3 }); },
  // The Grand Lodge on the summit, dark or lit. Four floors, one per jackpot, so the page can light them one at a time from the bottom.
  async pklodge(w, h, arg) {
    rng = 5; const on = arg === 'on', { r, scene } = await pkStudio(w, h, .84, on ? .36 : .42), G = new THREE.Group(), K = pkKit(G), { add, box, cyl, rod, mound, lumps, pine, gable, flag, snow, dark, gold, M } = K;
    const lit = (c, i) => on ? M.glow(c, i) : new THREE.MeshPhysicalMaterial({ color: '#141d2e', roughness: .1, clearcoat: 1 }), wall = M.wood('#7a4526'), wall2 = M.wood('#8c5430'), stone = M.stone('#7b8090');
    const wn = (x, y, z, ww, hh, c, i) => { add(box(ww, hh, .04, .015), lit(c, i), x, y, z); add(box(ww + .1, .06, .09, .02), gold, x, y - hh / 2 - .02, z); add(box(.035, hh, .06, .01), dark, x, y, z + .01); add(box(ww, .035, .06, .01), dark, x, y + hh * .12, z + .01); };
    mound(5.9, .35, 3); const F = [[8.6, 1.5, 2.6, stone, '#5ee88a'], [7.2, 1.4, 2.3, wall, '#5ab8ff'], [5.6, 1.4, 2.0, wall2, '#cf7bff']]; let y = 0;
    F.forEach(([W, H, D, mat, col], f) => { add(box(W, H, D, .04), mat, 0, y + H / 2, 0); if (f) for (let i = 1; i < 6; i++) add(box(W + .02, .02, D + .02, .005), dark, 0, y + H * i / 6, 0); for (const x of [-W / 2, W / 2]) add(box(.22, H, .22, .03), f ? dark : stone, x, y + H / 2, D / 2); const n = [5, 4, 3][f] * 2; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (W - .9) / (n - 1) * .98; if (!f && Math.abs(x) < .8) continue; wn(x, y + H * .5, D / 2 + .02, .5, .82, f ? '#ffad42' : '#ffa036', 1.7); }
      const dY = y + H; add(box(W + .5, .14, D + .75, .04), dark, 0, dY + .02, .12); add(box(W + .46, .13, D + .7, .06), snow, 0, dY + .14, .12); lumps(-W / 2 - .15, W / 2 + .15, dY + .1, D / 2 + .5, .12, Math.round(W * 2.4)); for (let i = 0; i <= Math.round(W * 1.7); i++) add(new THREE.SphereGeometry(.055, 14, 10), lit(col, 5), -W / 2 - .15 + i * (W + .3) / Math.round(W * 1.7), dY - .08, D / 2 + .5); y += H + .16; });
    // the gable: a tall wall of glass under a star
    const W = 5.2, rh = 2.5, tri = gable(W, 1.9, rh, 0, y, 0, .5, dark); add(new THREE.ExtrudeGeometry(tri, { depth: 1.8, bevelEnabled: false }), wall, 0, y, -.95); const gs = new THREE.Shape(); gs.moveTo(-W / 2 + .5, .12); gs.lineTo(0, rh - .35); gs.lineTo(W / 2 - .5, .12); add(new THREE.ShapeGeometry(gs), lit('#ffb23f', 1.7), 0, y, .88); for (const x of [-1.3, -.65, 0, .65, 1.3]) { const ht = (rh - .47) * (1 - Math.abs(x) / (W / 2 - .5)); add(box(.07, ht, .08, .01), dark, x, y + .12 + ht / 2, .9); } add(box(W - 1.1, .08, .08, .01), gold, 0, y + .12, .92); add(box(W * .42, .06, .08, .01), dark, 0, y + 1.0, .92);
    rod([0, y + rh, 0], [0, y + rh + .55, 0], .05, gold); const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(5, .5, .21), { depth: .16, bevelEnabled: true, bevelThickness: .05, bevelSize: .04, bevelSegments: 4 }), on ? new THREE.MeshPhysicalMaterial({ color: '#ffd76a', emissive: '#ffb21a', emissiveIntensity: 2.4, metalness: .4, roughness: .3 }) : gold); star.position.set(0, y + rh + .85, -.08); G.add(star);
    // the great doors, under a gold arch, and the steps
    add(box(1.35, 1.2, .1, .03), lit('#ffb84a', 1.6), 0, .62, 1.31); add(new THREE.TorusGeometry(.72, .09, 16, 60, Math.PI), gold, 0, 1.0, 1.34); add(box(.12, 1.05, .16), gold, -.72, .52, 1.36); add(box(.12, 1.05, .16), gold, .72, .52, 1.36); add(box(.05, 1.2, .14), dark, 0, .62, 1.33); for (let i = 0; i < 3; i++) add(box(2.2 + i * .4, .1, .4, .02), stone, 0, .16 - i * .08, 1.55 + i * .32);
    for (const x of [-4.75, 4.75]) { add(cyl(.72, .8, 2.7, 60), stone, x, 1.35, .2); add(cyl(.82, .82, .12, 60), gold, x, 2.7, .2); add(new THREE.ConeGeometry(1.02, 1.5, 60), M.lac('#9c1a26', .35), x, 3.5, .2); add(new THREE.ConeGeometry(.8, 1.12, 60), snow, x, 3.78, .16); rod([x, 4.2, .2], [x, 4.75, .2], .03, gold); add(new THREE.SphereGeometry(.1, 20, 14), gold, x, 4.32, .2); wn(x, 1.05, 1.0, .4, .7, '#ffa036', 1.7); wn(x, 2.1, .95, .4, .7, '#ffad42', 1.7); }
    flag(-3.0, 3.1, .5, 1.1, '#d8202c'); flag(2.7, 3.1, .5, 1.1, '#d8202c'); for (const [x, z, hh] of [[-5.6, 1.5, 2.2], [5.7, 1.4, 2.4], [-3.9, 2.4, 1.5], [4.0, 2.4, 1.6], [-6.0, .2, 2.6], [6.0, .1, 2.5]]) pine(x, z, hh); lumps(-4, 4, .1, 1.5, .16, 16);
    G.rotation.y = -.16; scene.add(G); lamp(scene, -9, 13, 12, 0, 0, on ? 260 : 420, .6, on ? '#cfdcff' : '#e4ecff'); lamp(scene, 12, 8, -8, 0, 0, 300, .6, '#8fb6ff');
    const cam = new THREE.PerspectiveCamera(20, w / h, .1, 200); cam.position.set(0, 7.2, 30); cam.lookAt(0, 3.9, 0); return pathTrace(r, scene, cam, { samples: PT_MODE.samples, bounces: 5, tb: 3 }); },
  // The mountain trail seen from above at an angle, the same size all the way up. arg = day | night | path (the trail's points in the picture)
  async pktrail(w, h, arg) {
    await loadSla(); rng = 21; const sm = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, night = arg === 'night', { r, scene } = stage(w, h); scene.background = null; scene.environmentIntensity = 0; r.toneMappingExposure = night ? 1.05 : .74;
    const E0 = 38 * Math.PI / 180, SL = Math.tan(34 * Math.PI / 180), UW = 20.7, UH = UW * h / w, V = (t, y) => y * Math.cos(E0) + t * Math.sin(E0), KV = SL * Math.cos(E0) + Math.sin(E0), v0 = -2.6; // v0 = bottom of the picture
    const cam = new THREE.OrthographicCamera(-UW / 2, UW / 2, UH, 0, .1, 300); const dir = new THREE.Vector3(0, -Math.sin(E0), -Math.cos(E0)); cam.position.set(0, 0, 0).addScaledVector(dir, -90).add(new THREE.Vector3(0, v0 * Math.cos(E0), -v0 * Math.sin(E0))); cam.lookAt(cam.position.clone().add(dir)); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    // the road: a serpentine, spaced evenly by length
    const A = 4.35, ROW = 2.9 / KV, ROWS = 8, raw = []; for (let i = 0; i <= 2400; i++) { const f = i / 2400 * ROWS, s = Math.sin(f * Math.PI - Math.PI / 2), x = -A * Math.sign(s) * Math.pow(Math.abs(s), .72) * (f > ROWS - 1 ? lerp(1, .0, sm(f, ROWS - 1, ROWS)) : 1), k = f % 1, t = (Math.floor(f) + lerp(k, sm(k, .0, 1), .0) ) * ROW; raw.push([x, t]); }
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], (raw[i][1] - raw[i - 1][1]) * 1.2)); const N = 290, path = []; for (let i = 0, j = 0; i <= N; i++) { const q = cum[cum.length - 1] * i / N; while (j < cum.length - 2 && cum[j + 1] < q) j++; const k = (q - cum[j]) / (cum[j + 1] - cum[j] || 1); path.push([lerp(raw[j][0], raw[j + 1][0], k), lerp(raw[j][1], raw[j + 1][1], k)]); }
    const base = t => t * SL; if (arg === 'path') return JSON.stringify(path.map(([x, t]) => { const p = new THREE.Vector3(x, base(t) + .02, -t).project(cam); return [+((p.x + 1) / 2).toFixed(4), +((1 - p.y) / 2).toFixed(4)]; }));
    const top = ROWS * ROW, hills = (x, t) => { const side = sm(Math.abs(x), 5.2, 9.5); return base(t) + fbm(x * .22 + 4, t * .22, 5) * 1.1 + ridged(x * .16 + 8, t * .16 + 2, 6) * lerp(.35, 3.4, side) * lerp(.7, 1.15, sm(t, 0, top)) - .3 - side * .4; };
    const near = (x, t) => { let d = 1e9, b = 0; for (let i = 0; i <= N; i++) { const q = (path[i][0] - x) ** 2 + ((path[i][1] - t) * 1.25) ** 2; if (q < d) { d = q; b = i; } } let ht = path[b][1], dm = d; for (const j of [b - 1, b]) { if (j < 0 || j >= N) continue; const [ax, at] = path[j], [bx, bt] = path[j + 1], dx = bx - ax, dt = (bt - at) * 1.25, k = Math.max(0, Math.min(1, ((x - ax) * dx + (t - at) * 1.25 * dt) / (dx * dx + dt * dt))), q = (ax + dx * k - x) ** 2 + ((at + (bt - at) * k - t) * 1.25) ** 2; if (q <= dm) { dm = q; ht = at + (bt - at) * k; } } return [Math.sqrt(dm), b, ht]; };
    const crest = t => sm(t, top + 2.6, top + 6.5); // beyond the summit the ground falls away and the sky begins
    const H = (x, t) => { const [d, , ht] = near(x, t), k = sm(d, .8, 1.6), hh = hills(x, t) - crest(t) * 2 - Math.max(0, t - top - 3.2) * 2.4, rd = base(ht) - .02, sm2 = sm(Math.hypot(x, (t - top - 1.1) * 1.2), 3.6, 5.4); let y = lerp(rd, hh, k); y = lerp(lerp(base(top) - .05, y, sm2), y, d < .9 && t < top ? 1 : 0); return y; };
    const tw = UW + 5, tl = (UH + 14) / KV, geo = new THREE.PlaneGeometry(tw, tl, Math.round(tw * 34), Math.round(tl * 34)); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -(v0 / KV + tl / 2 - 5)); const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, H(P.getX(i), -P.getZ(i))); geo.computeVertexNormals();
    const tr = []; for (let i = 0; i <= N; i += 3) tr.push(new THREE.Vector3(path[i][0], base(path[i][1]), -path[i][1])); const mm = mountainMat({ scale: 1.5, snow: [.5, .72], mist: [-300, -290], mistCol: '#ffffff', mistK: 0, trail: tr }); const mt = new THREE.Mesh(geo, mm); mt.castShadow = mt.receiveShadow = true; scene.add(mt);
    const G = new THREE.Group(), K = pkKit(G); scene.add(G);
    let n = 0; for (let k = 0; k < 9000 && n < 330; k++) { const x = (rnd() - .5) * UW * 1.06, t = v0 / KV - 1 + rnd() * (top + 2), up = sm(t, 0, top); if (rnd() < up * .82) continue; const [d] = near(x, t); if (d < 1.55 + rnd() * .5) continue; if (Math.abs(x) < 5.4 && rnd() < .55) continue; const cl = fbm(x * .35 + 9, t * .35, 3); if (cl < -.02) continue; const y = H(x, t); if (Math.abs(H(x + .2, t) - y) > .35) continue; K.pine(x, -t, .8 + rnd() * .85 - up * .25, y - .06); n++; }
    for (let k = 0; k < 60; k++) { const x = (rnd() - .5) * UW, t = rnd() * (top - 1), [d] = near(x, t), s = .07 + rnd() ** 3 * .16; if (d < 1.05 + s * 1.5) continue; K.rock(x, H(x, t) + s * .2, -t, s, k * 3.1); }
    // marker poles with lanterns along the outside of the road
    const glow = new THREE.MeshStandardMaterial({ color: '#ffc46a', emissive: '#ffa63a', emissiveIntensity: night ? 9 : 2.2 }); let side = 1; for (let i = 6; i < N - 6; i += 10) { const [x, t] = path[i], [x2, t2] = path[i + 2], a = Math.atan2(t2 - t, x2 - x); for (const s of [-1, 1]) { const px = x - Math.sin(a) * .86 * s, pt = t + Math.cos(a) * .86 * s, y = H(px, pt); K.rod([px, y - .1, -pt], [px, y + .42, -pt], .02, K.dark); const b = new THREE.Mesh(new THREE.SphereGeometry(.065, 14, 10), glow); b.position.set(px, y + .46, -pt); scene.add(b); }
      if (night && i % 20 === 6) { const l = new THREE.PointLight('#ff9a3a', 7, 4.2, 1.7); l.position.set(x, base(t) + .8, -t + .2); scene.add(l); } }
    const sun = new THREE.DirectionalLight(night ? '#8fa8ff' : '#ffd39a', night ? 1.35 : 5.6); sun.position.set(night ? -26 : -44, night ? 60 : 46, night ? 6 : 2); sun.target.position.set(0, top * SL * .5, -top / 2); sun.castShadow = true; sun.shadow.mapSize.set(8192, 8192); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight(night ? '#33499a' : '#6f9dff', night ? '#0a1024' : '#5a78b8', night ? .75 : 1.25));
    r.render(scene, cam); return r.domElement.toDataURL('image/png'); },
  // Behind the reels: the resort valley, by day and by night.
  async pkbg(w, h, arg) {
    rng = 31; const night = arg === 'night', { r, scene } = stage(w, h), sm = THREE.MathUtils.smoothstep; scene.environmentIntensity = 0; r.toneMappingExposure = night ? .95 : .76;
    if (night) scene.background = tex(nightSky(2400, 1500)); else { const [c, g] = cv(2400, 1500), gr = g.createLinearGradient(0, 0, 0, 1500); gr.addColorStop(0, '#1d5fb4'); gr.addColorStop(.5, '#6fb1e6'); gr.addColorStop(.8, '#f6d9b8'); gr.addColorStop(1, '#ffe9cf'); g.fillStyle = gr; g.fillRect(0, 0, 2400, 1500); for (let i = 0; i < 1500; i++) { const x = rnd() * 2400, y = 420 + (rnd() + rnd() - 1) * 330, q = 30 + rnd() * 130, a = Math.max(0, fbm(x * .003, y * .009, 4)) * .16; const b = g.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, `rgba(255,255,255,${a})`); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(x - q, y - q, 2 * q, 2 * q); } scene.background = tex(c); }
    scene.fog = new THREE.FogExp2(night ? '#1f3a6c' : '#b9d4ee', night ? .0026 : .0022); const peak = (x, z, cx, cz, R, hh) => { const q = Math.hypot(x - cx, z - cz) / R; return hh * Math.pow(Math.max(0, 1 - q), 1.15) * (.8 + .5 * ridged(x * .03 + cx, z * .03, 6)); };
    const H = (x, z) => { const d = sm(-z, 40, 330); return Math.pow(ridged(x * .008 + 3, z * .008 + 7, 8), 1.4) * (6 + 60 * d) + peak(x, z, -92, -230, 105, 74) + peak(x, z, 100, -260, 115, 84) + peak(x, z, 8, -370, 150, 112) - 10 + fbm(x * .06, z * .06, 4) * 2; };
    const m = terrain([900, 620], [900, 620], H, 0, [0, -270]); m.material = mountainMat({ scale: .12, snow: [.4, .68], mist: [-12, 16], mistCol: night ? '#4f74b8' : '#f4d9c4', mistK: .6 }); scene.add(m);
    const G = new THREE.Group(), K = pkKit(G); scene.add(G); for (let k = 0, n = 0; k < 4000 && n < 260; k++) { const x = (rnd() - .5) * 150, z = -8 - rnd() * 120; if (fbm(x * .05 + 3, z * .05, 3) < .02) continue; K.pine(x, z, 4 + rnd() * 4, H(x, z) - .3); n++; }
    for (const [x, z, k, a] of [[-27, -46, 1.35, .4], [28, -50, 1.3, -.45], [-15, -66, 1.1, .2], [14, -72, 1.15, -.2], [-46, -62, 1.2, .5], [48, -66, 1.2, -.5]]) { const c = chalet(); c.scale.setScalar(k); c.position.set(x, H(x, z) - .4, z); c.rotation.y = a; scene.add(c); const l = new THREE.PointLight('#ffb35a', night ? 700 : 60, 30, 1.8); l.position.set(x, H(x, z) + 4, z + 6); scene.add(l); }
    const sun = new THREE.DirectionalLight(night ? '#b9ccff' : '#ffc98a', night ? 2.0 : 5.4); sun.position.set(-170, night ? 120 : 78, 30); sun.target.position.set(0, 0, -160); sun.castShadow = true; sun.shadow.mapSize.set(8192, 8192); Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 1, far: 800 }); sun.shadow.bias = -.0007; scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight(night ? '#36559a' : '#7aa6ff', night ? '#04060b' : '#5a78b8', night ? .4 : 1.1));
    const cam = new THREE.PerspectiveCamera(46, w / h, .5, 1200); cam.position.set(0, 14, 26); cam.lookAt(0, 24, -140); return finish(r, scene, cam, w, h); },
});
window.ptProbe = async (w, h, samples) => { // speed check: a gold sphere and a glass sphere in the studio light
  const { r, scene } = stage(w, h); scene.background = null; scene.environment = await hdri('studio'); scene.environmentIntensity = 1;
  const a = new THREE.Mesh(new THREE.SphereGeometry(.8, 64, 32), GOLD()); a.position.x = -.9; scene.add(a);
  const b = new THREE.Mesh(new THREE.SphereGeometry(.8, 64, 32), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0, ior: 1.5, thickness: 1.6 })); b.position.x = .9; scene.add(b);
  const cam = new THREE.PerspectiveCamera(30, w / h, .1, 100); cam.position.set(0, 0, 7); cam.lookAt(0, 0, 0);
  const url = await pathTrace(r, scene, cam, { samples }); return { url, ...window.lastPT };
};
window.renderScene = async (name, w, h, arg) => { if (!CARDS) CARDS = await (await fetch('/src/cards.json')).json(); await document.fonts.ready; return SCENES[name](w, h, arg); };
window.studioReady = true;
// ---- Jade Dragon and Firecracker Festival (2.5): east.js, creatures.js ----
Object.assign(SCENES, eastScenes({ loadSla, cv, tex, fbm, ridged, lamp, softbox, pathTrace, finish, stage, pkStudio, pkKit, iconMesh, textMesh, banner, bbNormal, setRng: v => { rng = v; }, rnd, PT_MODE }));
// ---- Thunder Plains and Black Gold Gusher (2.6): wild.js, creatures.js ----
// ---- Prestige (2.8): ranks.js ----
Object.assign(SCENES, rankScenes({ loadSla, cv, tex, stage, hdri, iconMesh, heightNormal, gemMat, softbox, pathTrace, PT_MODE }));
Object.assign(SCENES, treeScenes({ stage, hdri })); // the perk tree: tree.js
Object.assign(SCENES, hallScenes({ stage, cv, tex, hdri, softbox, lamp, pathTrace, bgFonts, PT_MODE, bingoBall, emblem })); // the bingo hall: hall.js
Object.assign(SCENES, wildScenes({ loadSla, cv, tex, fbm, ridged, lamp, softbox, pathTrace, finish, stage, pkStudio, pkKit, iconMesh, textMesh, banner, bbFace, bbBox, bbWood, setRng: v => { rng = v; }, rnd, PT_MODE }));

/* Ten stage rooms: what you see out of focus behind the table. */
async function stageRoom(w, h, tier) {
  const n = +tier.slice(1), [c, g] = cv(w, h), U = w / 1920; rng = 100 + n * 37;
  const lin = (x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, k]) => q.addColorStop(o, k)); return q; };
  const rad = (x, y, r, st, x2 = x, y2 = y) => { const q = g.createRadialGradient(x, y, 0, x2, y2, r); st.forEach(([o, k]) => q.addColorStop(o, k)); return q; };
  const blur = b => { g.filter = b ? `blur(${b * U}px)` : 'none'; };
  const fl = h * .62;
  const wall = (a, b) => { g.fillStyle = rad(w / 2, h * .34, w * .72, [[0, a], [1, b]]); g.fillRect(0, 0, w, h); };
  const bokeh = (cols, N, o = {}) => { g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) { const x = rnd() * w, y = h * ((o.y0 ?? .05) + rnd() * (o.yh ?? .5)), r0 = ((o.r0 ?? 8) + rnd() ** 2 * (o.r ?? 62)) * U, col = pick(cols), a = (.05 + rnd() * .16) * (o.k ?? 1);
      const b = g.createRadialGradient(x, y, 0, x, y, r0); b.addColorStop(0, col); b.addColorStop(.72, col); b.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = b; g.beginPath(); g.arc(x, y, r0, 0, TAU); g.fill();
      g.globalAlpha = a * .6; g.strokeStyle = col; g.lineWidth = 1.2 * U; g.beginPath(); g.arc(x, y, r0 * .92, 0, TAU); g.stroke(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  const floor = (a, b, shine) => { g.fillStyle = lin(0, fl, 0, h, [[0, a], [1, b]]); g.fillRect(0, fl, w, h - fl);
    if (shine) { g.globalCompositeOperation = 'lighter'; blur(26); for (let i = 0; i < 16; i++) { g.globalAlpha = .05 + rnd() * .1; g.fillStyle = pick(shine); g.fillRect(rnd() * w, fl, (20 + rnd() * 90) * U, h * (.1 + rnd() * .28)); } blur(0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } };
  const carpet = cols => { blur(5); for (let y = fl, r = 0; y < h; y += 46 * U, r++) for (let x = -40 * U, i = 0; x < w + 40 * U; x += 46 * U, i++) { const k = (i + r) % 3; g.fillStyle = cols[k]; g.globalAlpha = .55; g.beginPath(); g.ellipse(x, y, 20 * U, 13 * U, (k - 1) * .6, 0, TAU); g.fill(); } blur(0); g.globalAlpha = 1; };
  const panels = (N, line, fill) => { blur(4); for (let i = 0; i < N; i++) { const x = i * w / N, pw = w / N; g.fillStyle = fill; g.fillRect(x + pw * .1, h * .06, pw * .8, h * .5); g.strokeStyle = line; g.lineWidth = 4 * U; g.strokeRect(x + pw * .1, h * .06, pw * .8, h * .5); g.lineWidth = 2 * U; g.strokeRect(x + pw * .16, h * .085, pw * .68, h * .45); } blur(0); };
  const drapes = (a, b, hi, x0 = 0, x1 = w, F = 34) => { blur(5); for (let i = 0; i < F; i++) { const pw = (x1 - x0) / F, x = x0 + i * pw, k = rnd() * .35; g.fillStyle = lin(x, 0, x + pw, 0, [[0, b], [.35, a], [.5, hi], [.65, a], [1, b]]); g.globalAlpha = 1 - k * .5; g.fillRect(x - 1, 0, pw + 2, fl); } g.globalAlpha = 1; blur(0); g.fillStyle = lin(0, 0, 0, fl, [[0, 'rgba(0,0,0,.55)'], [.4, 'rgba(0,0,0,.05)'], [1, 'rgba(0,0,0,.6)']]); g.fillRect(x0, 0, x1 - x0, fl); };
  const lampsUp = (xs, col) => { g.globalCompositeOperation = 'lighter'; for (const x of xs) { g.fillStyle = rad(x * w, h * .3, w * .11, [[0, col], [1, 'rgba(0,0,0,0)']]); g.globalAlpha = .5; g.fillRect(0, 0, w, h); g.globalAlpha = .9; blur(7); g.fillStyle = '#fff'; g.fillRect(x * w - 5 * U, h * .27, 10 * U, h * .06); blur(0); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  const chandelier = (x, y, k, cols, N = 90) => { g.globalCompositeOperation = 'lighter'; g.fillStyle = rad(x, y, w * .3 * k, [[0, cols[1]], [1, 'rgba(0,0,0,0)']]); g.globalAlpha = .3; g.fillRect(0, 0, w, h);
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < N / 3; i++) { const a = i / (N / 3) * TAU, rr = w * (.13 - ring * .035) * k, X = x + Math.cos(a) * rr, Y = y + Math.sin(a) * rr * .22 + ring * 46 * U * k, r0 = (4 + rnd() * 9) * U * k; g.globalAlpha = .35 + rnd() * .45; g.fillStyle = pick(cols); g.beginPath(); g.arc(X, Y, r0, 0, TAU); g.fill(); if (i % 2) { g.globalAlpha = .16; g.fillRect(X - 1.5 * U, Y, 3 * U, (30 + rnd() * 40) * U * k); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  const machines = (N, y, k, cols) => { blur(9); for (let i = 0; i < N; i++) { const mw = w / N * .62, x = (i + .5) * w / N - mw / 2, mh = h * .3 * k, col = cols[i % cols.length]; g.fillStyle = '#0c0708'; g.fillRect(x, y - mh, mw, mh); g.fillStyle = lin(0, y - mh, 0, y, [[0, col], [.35, '#fff3d0'], [.6, col], [1, '#140a08']]); g.globalAlpha = .75; g.fillRect(x + mw * .12, y - mh * .92, mw * .76, mh * .66); g.globalAlpha = 1; g.fillStyle = col; g.fillRect(x + mw * .06, y - mh * 1.14, mw * .88, mh * .16); } blur(0); };
  if (n === 1) { wall('#3a1810', '#0c0504'); machines(13, fl + 8 * U, 1, ['#ff8a3a', '#ff4d5e', '#ffd05a', '#41b0ff', '#58d06a']); bokeh(['#ffb35a', '#ff6a3a', '#ffd27a', '#ff4d6d', '#5aa0ff'], 64); floor('#2c100c', '#0a0403'); carpet(['#5a1512', '#8a641c', '#1d3a5e']); }
  if (n === 2) { wall('#7a5215', '#1c1003'); panels(9, 'rgba(255,221,140,.5)', 'rgba(255,205,110,.1)'); lampsUp([.11, .335, .665, .89], '#ffc65a'); bokeh(['#ffdf90', '#ffc04a', '#fff0c8'], 44); floor('#4a2e0a', '#120a02', ['#ffd98a', '#ffbf4a']); }
  if (n === 3) { wall('#4a1414', '#0b0303'); panels(8, 'rgba(255,196,130,.26)', 'rgba(120,20,26,.5)'); lampsUp([.125, .375, .625, .875], '#ff9a5a'); bokeh(['#ffcf8a', '#ff8a60', '#ffe2b0', '#ff5a5a'], 40); floor('#2a0d0b', '#080202'); carpet(['#4a1212', '#7a4c1c', '#1a0808']); }
  if (n === 4) { drapes('#4a1a72', '#1b0733', '#8a45c0'); g.fillStyle = 'rgba(14,4,28,.35)'; g.fillRect(0, 0, w, h); blur(10); g.strokeStyle = '#ff9ad8'; g.lineWidth = 7 * U; g.globalAlpha = .7; g.strokeRect(w * .3, h * .1, w * .4, h * .34); g.globalAlpha = 1; blur(0); bokeh(['#d58aff', '#ff9ad8', '#ffd0a8', '#8a6cff'], 50); floor('#241038', '#07020e', ['#c77aff', '#ff9ad8']); }
  if (n === 5) { wall('#8496aa', '#1a222d'); blur(6); for (let i = 0; i < 9; i++) { const x = (i + .5) * w / 9, cw = w * .035; g.fillStyle = lin(x - cw, 0, x + cw, 0, [[0, '#3a4653'], [.3, '#eef4fa'], [.55, '#aab8c6'], [1, '#2c3641']]); g.fillRect(x - cw, 0, cw * 2, fl); } blur(0); g.fillStyle = 'rgba(16,22,32,.42)'; g.fillRect(0, 0, w, h); bokeh(['#ffffff', '#cfe4ff', '#e9f2ff'], 46); floor('#56636f', '#0e1319', ['#ffffff', '#cfe4ff']); }
  if (n === 6) { wall('#2e2618', '#050403'); panels(9, 'rgba(243,210,122,.34)', 'rgba(243,210,122,.045)'); chandelier(w / 2, h * .12, 1.15, ['#fff6d8', '#f3d27a', '#ffe9b0']); bokeh(['#fff1c8', '#f3d27a', '#ffe9b0'], 34); floor('#17120a', '#030201', ['#f3d27a', '#fff1c8']); }
  if (n === 7) { // floor-to-ceiling windows over a city at night
    g.fillStyle = lin(0, 0, 0, fl, [[0, '#04101f'], [.55, '#0c3350'], [.85, '#6a4a52'], [1, '#d58350']]); g.fillRect(0, 0, w, fl); blur(3.2);
    for (let L = 0; L < 3; L++) for (let x = -30 * U; x < w;) { const bw = (34 + rnd() * 74) * U, bh = h * (.14 + rnd() * .3) * (1 - L * .2), y = fl - bh; g.fillStyle = ['#0c2338', '#081a2b', '#04101c'][L]; g.fillRect(x, y, bw, bh); for (let yy = y + 8 * U; yy < fl; yy += 11 * U) for (let xx = x + 5 * U; xx < x + bw - 6 * U; xx += 9 * U) if (rnd() < .36) { g.globalAlpha = .35 + rnd() * .65; g.fillStyle = pick(['#ffd89a', '#ffc06a', '#fff2d6', '#9fdcff']); g.fillRect(xx, yy, 4.4 * U, 5.4 * U); } g.globalAlpha = 1; x += bw + rnd() * 10 * U; } blur(0);
    blur(3); g.fillStyle = '#05080c'; for (let i = 0; i <= 6; i++) g.fillRect(i * w / 6 - 7 * U, 0, 14 * U, fl); g.fillRect(0, h * .055, w, 9 * U); blur(0); bokeh(['#ffd89a', '#7fd6ff', '#ffb27a'], 34, { y0: .3, yh: .32, r: 44 }); floor('#16222b', '#03070a', ['#ffc58a', '#6fc8ee']); }
  if (n === 8) { wall('#243c86', '#050a1c'); panels(7, 'rgba(255,224,138,.42)', 'rgba(20,34,90,.6)'); drapes('#1b2f7a', '#081034', '#3f5cc0', 0, w * .15, 7); drapes('#1b2f7a', '#081034', '#3f5cc0', w * .85, w, 7); chandelier(w / 2, h * .1, 1, ['#fff6d8', '#ffe08a', '#ffffff']); lampsUp([.285, .715], '#ffd98a'); bokeh(['#ffe9b0', '#ffd27a', '#a8bcff'], 30); floor('#0e1738', '#02040c', ['#ffe08a', '#7f97ff']); }
  if (n === 9) { wall('#5cb2da', '#07202f'); blur(4); for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * fl, s = (60 + rnd() * 150) * U; g.globalAlpha = .05 + rnd() * .14; g.fillStyle = pick(['#ffffff', '#bfeaff', '#2a86b4', '#0c3f5c']); g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * (.4 + rnd() * .5), y + s * .3); g.lineTo(x - s * (.3 + rnd() * .5), y + s * .5); g.closePath(); g.fill(); } g.globalAlpha = 1; blur(0); g.fillStyle = 'rgba(4,22,36,.32)'; g.fillRect(0, 0, w, h); for (const [x, k] of [[.2, .7], [.5, 1.15], [.8, .7]]) chandelier(w * x, h * .11, k, ['#ffffff', '#c9efff', '#8fd8ff'], 84); bokeh(['#ffffff', '#bfeaff', '#7fd0ff'], 46); floor('#1f5877', '#041019', ['#ffffff', '#9fe0ff']); }
  if (n === 10) { // the peak itself, at night under the aurora
    const im = new Image(); im.src = '/src/img/menu-alpine.webp'; await im.decode(); const k = Math.max(w / im.width, h / im.height) * 1.25; blur(3); g.drawImage(im, w * .5 - im.width * k * .5, h * .62 - im.height * k * .5, im.width * k, im.height * k); blur(0);
    g.globalCompositeOperation = 'screen'; blur(38); for (const [y, col, a] of [[.1, '#1fe0a4', .75], [.17, '#2f9df0', .6], [.06, '#a060ff', .55], [.23, '#e060c8', .3]]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = h * .085; g.beginPath(); for (let i = 0; i <= 40; i++) { const x = i / 40 * w * 1.1 - w * .05, Y = h * (y + .075 * Math.sin(i * .31 + y * 40) + .03 * Math.sin(i * .83)); i ? g.lineTo(x, Y) : g.moveTo(x, Y); } g.stroke(); } blur(0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; bokeh(['#ffe9b0', '#8ff0d0', '#ffffff'], 26, { y0: .3, yh: .3, r: 22, k: .8 }); g.fillStyle = lin(0, h * .5, 0, h, [[0, 'rgba(3,6,14,0)'], [1, 'rgba(3,6,14,.92)']]); g.fillRect(0, 0, w, h); }
  if (n < 10) { g.fillStyle = lin(0, fl - 60 * U, 0, h, [[0, 'rgba(0,0,0,0)'], [.2, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,.72)']]); g.fillRect(0, fl - 60 * U, w, h); }
  g.fillStyle = rad(w / 2, h * .45, w * .82, [[0, 'rgba(0,0,0,0)'], [.35, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.72)']]); g.fillRect(0, 0, w, h);
  grain(g, w, h, 5); return c.toDataURL('image/png');
}

const STG = {"s1": {"label": "Main Floor", "rail": ["#5b2c16", "#2e1208", "#120602"], "trim": "#b98a3a", "felt": ["#12946e", "#07644c", "#02362a"], "metal": ["#f7e2ae", "#c4963e", "#7a5a1c", "#e2bf72"], "n": 1}, "s2": {"label": "Gold Room", "rail": ["#7d4a1c", "#432409", "#1d0e03"], "trim": "#f0c65a", "felt": ["#bf8a26", "#85570f", "#402a05"], "double": 1, "pat": "lattice", "pc": "#ffe7a0", "po": 0.15, "studs": "#f3cf74", "metal": ["#fff2b8", "#d4a53a", "#8a6416", "#f3d27a"], "n": 2}, "s3": {"label": "High Roller", "rail": ["#34343a", "#16161a", "#060607"], "trim": "#d4af37", "felt": ["#ad243c", "#701428", "#36060f"], "double": 1, "pat": "suits", "pc": "#ffcf9a", "po": 0.085, "metal": ["#fff2b8", "#d4a53a", "#8a6416", "#f3d27a"], "n": 3}, "s4": {"label": "VIP Lounge", "rail": ["#45235c", "#22102f", "#0d0514"], "trim": "#e8b294", "felt": ["#7436ac", "#481b76", "#210a3a"], "double": 1, "pat": "quatre", "pc": "#f0c0ff", "po": 0.12, "quilt": 1, "metal": ["#ffe6d6", "#dd9d7c", "#8f5236", "#f3c3a6"], "n": 4}, "s5": {"label": "Platinum Room", "rail": ["#d5dae1", "#8f97a3", "#4a515c"], "trim": "#eef3f9", "felt": ["#74879d", "#465669", "#212b38"], "double": 1, "pat": "herring", "pc": "#ffffff", "po": 0.1, "light": 1, "metal": ["#ffffff", "#b9c3cf", "#6b7683", "#e6ecf3"], "n": 5}, "s6": {"label": "Mega Millionaire", "rail": ["#221c14", "#0d0b08", "#030302"], "trim": "#f3d27a", "felt": ["#37373d", "#1b1b1f", "#08080a"], "double": 1, "gilt": 1, "pat": "damask", "pc": "#f3d27a", "po": 0.13, "metal": ["#fff2b8", "#d4a53a", "#8a6416", "#f3d27a"], "n": 6}, "s7": {"label": "Penthouse", "rail": ["#4c2c1a", "#24130a", "#0c0603"], "trim": "#ec9c62", "felt": ["#128093", "#085060", "#032630"], "double": 1, "gilt": 1, "pat": "deco", "pc": "#ffc49a", "po": 0.17, "metal": ["#ffe0c6", "#d8834a", "#7f4220", "#f2b288"], "n": 7}, "s8": {"label": "Presidential Suite", "rail": ["#5a1522", "#2c0810", "#100205"], "trim": "#f6dc8a", "felt": ["#2a49a4", "#152a6c", "#081234"], "double": 1, "gilt": 1, "pat": "stars", "pc": "#ffe08a", "po": 0.24, "studs": "#f8dc86", "metal": ["#fff2b8", "#d4a53a", "#8a6416", "#f3d27a"], "n": 8}, "s9": {"label": "Diamond Room", "rail": ["#f6fafd", "#bccad6", "#71828f"], "trim": "#e4f8ff", "felt": ["#5db4da", "#24789f", "#0b3b56"], "double": 1, "gilt": 1, "pat": "facets", "pc": "#ffffff", "po": 0.15, "crystal": 1, "light": 1, "metal": ["#ffffff", "#bfe6f7", "#6fa3bb", "#eefaff"], "n": 9}, "s10": {"label": "The Summit", "rail": ["#23262e", "#0c0e13", "#020204"], "trim": "#ffe9b0", "felt": ["#0f2b3a", "#0a1526", "#04060d"], "double": 1, "gilt": 1, "pat": "peaks", "pc": "#ffeec0", "po": 0.2, "aurora": 1, "metal": ["#fffbe6", "#e8c66a", "#9a7426", "#fff0bd"], "n": 10}};
function stagePat(T, id) {
  const c = T.pc, L = (d, w = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`, F = d => `<path d="${d}" fill="${c}"/>`;
  const star = (x, y, r) => { let s = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .42 : r; s += (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(2) + ' ' + (y + q * Math.sin(a)).toFixed(2); } return s + 'z'; };
  const suit = (s, x, y, k) => `<text x="${x}" y="${y + k * .38}" text-anchor="middle" font-size="${k * 1.25}" font-family="DejaVu Sans,sans-serif" fill="${c}">${{ s: '♠', h: '♥', d: '♦', c: '♣' }[s]}</text>`;
  const K = {
    lattice: [44, 44, L('M0 22L22 0L44 22L22 44Z', 1.1) + F('M22 18.5l3.5 3.5-3.5 3.5-3.5-3.5z') + F('M0 -3.5l3.5 3.5-3.5 3.5-3.5-3.5zM44 -3.5l3.5 3.5-3.5 3.5-3.5-3.5zM0 40.5l3.5 3.5-3.5 3.5-3.5-3.5zM44 40.5l3.5 3.5-3.5 3.5-3.5-3.5z')],
    suits: [92, 92, suit('s', 23, 23, 21) + suit('h', 69, 23, 21) + suit('d', 23, 69, 21) + suit('c', 69, 69, 21)],
    quatre: [58, 58, L('M29 5a12 12 0 0 1 12 12 12 12 0 0 1 0 24 12 12 0 0 1-24 0 12 12 0 0 1 0-24A12 12 0 0 1 29 5z', 1.3) + F('M29 25.5l3.5 3.5-3.5 3.5-3.5-3.5z') + `<circle cx="0" cy="0" r="2.6" fill="${c}"/><circle cx="58" cy="0" r="2.6" fill="${c}"/><circle cx="0" cy="58" r="2.6" fill="${c}"/><circle cx="58" cy="58" r="2.6" fill="${c}"/>`],
    herring: [36, 36, L('M0 9L9 0M0 18L18 0M0 27L18 9M0 36L18 18M9 36L18 27M18 0L36 18M27 0L36 9M18 9L36 27M18 18L36 36M18 27L27 36', 1.5)],
    damask: [84, 84, F('M42 5c9 12 9 20 0 30-9-10-9-18 0-30zM42 79c-9-12-9-20 0-30 9 10 9 18 0 30zM5 42c12-9 20-9 30 0-10 9-18 9-30 0zM79 42c-12 9-20 9-30 0 10-9 18-9 30 0z') + `<circle cx="42" cy="42" r="3.4" fill="${c}"/>` + L('M0 0c10 3 14 7 17 17M84 0c-10 3-14 7-17 17M0 84c10-3 14-7 17-17M84 84c-10-3-14-7-17-17', 2) + F('M21 21l3 3-3 3-3-3zM63 21l3 3-3 3-3-3zM21 57l3 3-3 3-3-3zM63 57l3 3-3 3-3-3z')],
    deco: [72, 36, [34, 26, 18, 10].map(r => L(`M${36 - r} 36a${r} ${r} 0 0 1 ${2 * r} 0`, 1.2)).join('') + [34, 26, 18, 10].map(r => L(`M${-r} 18a${r} ${r} 0 0 1 ${2 * r} 0M${72 - r} 18a${r} ${r} 0 0 1 ${2 * r} 0`, 1.2)).join('') + L('M36 36V2M36 36L22 5M36 36L50 5M0 18V-16M72 18V-16', .7)],
    stars: [96, 96, F(star(24, 24, 8) + star(72, 72, 8)) + F(star(72, 24, 3.6) + star(24, 72, 3.6)) + L('M24 36v24M72 12v-12M72 96v-12M36 24h24M60 72h-24M0 72h12M84 72h12M12 24h-12M84 24h12', .8)],
    facets: [80, 70, L('M0 35L20 0H60L80 35L60 70H20ZM0 35H80M20 0L40 35L60 0M20 70L40 35L60 70', 1) + F('M20 0L40 35L0 35z').replace('/>', ' opacity=".35"/>') + F('M60 70L40 35L80 35z').replace('/>', ' opacity=".35"/>')],
  }[T.pat];
  return K ? `<pattern id="dam${id}" width="${K[0]}" height="${K[1]}" patternUnits="userSpaceOnUse">${K[2]}</pattern>` : '';
}

async function stageFeltImage(look, P) { // the stage's print for the poker table's cloth, as a picture
  const T = STG[look], W = 1600, H = 1600, sx = P ? 1 : .62, sy = P ? .62 : 1, id = 'x';
  const peaks = T.pat === 'peaks' ? Array.from({ length: 8 }, (_, i) => `<path d="M-100 ${900 + i * 44} L260 ${760 + i * 40} L430 ${820 + i * 42} L700 ${560 + i * 40} L790 ${620 + i * 41} L920 ${470 + i * 38} L1060 ${640 + i * 41} L1160 ${590 + i * 41} L1420 ${800 + i * 43} L1700 ${740 + i * 43}" fill="none" stroke="${T.pc}" stroke-width="${i ? 2 : 3.4}" opacity="${.9 - i * .1}"/>`).join('') : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${T.pat && T.pat !== 'peaks' ? stagePat(T, id).replace('patternUnits="userSpaceOnUse"', `patternUnits="userSpaceOnUse" patternTransform="scale(${1.9 * sx} ${1.9 * sy})"`) : ''}<linearGradient id="au" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#20d6a0"/><stop offset=".35" stop-color="#2aa6e8"/><stop offset=".65" stop-color="#8a5cf0"/><stop offset="1" stop-color="#e05ac0"/></linearGradient><filter id="b" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="60"/></filter></defs>
  ${T.aurora ? `<g filter="url(#b)" opacity=".7"><path d="M-60 330C300 120 480 560 800 330S1300 120 1700 400V560C1300 260 1100 640 800 520S260 300 -60 560Z" fill="url(#au)"/><path d="M-60 1080C300 900 500 1220 860 1060S1400 900 1700 1120V1200C1400 1040 1100 1260 860 1170S300 1060 -60 1210Z" fill="url(#au)" opacity=".4"/></g><g opacity=".34">${peaks}</g>` : T.pat ? `<rect width="${W}" height="${H}" fill="url(#dam${id})" opacity="${Math.min(.3, T.po * 1.25)}"/>` : ''}</svg>`;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode(); return im;
}