// Turbo Strikers: our own rocket car and match ball, shared by the live 3D match (src/strikers3d.js) and the art studio (art/studio.js).
import * as THREE from 'three';
const TAU = Math.PI * 2;
export const TEAM = { orange: { body: '#ff6a0a', dark: '#7a2400', glow: '#ff9a3a', flame: '#ffb24a' }, blue: { body: '#0f6cff', dark: '#06246a', glow: '#4fb8ff', flame: '#6fd4ff' }, gold: { body: '#f0b020', dark: '#5a3a00', glow: '#ffe08a', flame: '#ffd66e' } };
export function carMaterials(team) {
  const T = TEAM[team], P = (o) => new THREE.MeshPhysicalMaterial(o);
  return {
    paint: P({ color: T.body, metalness: .42, roughness: .3, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 }),
    dark: P({ color: '#12141b', metalness: .35, roughness: .42, clearcoat: .5, clearcoatRoughness: .2 }),
    white: P({ color: '#f5f7fb', metalness: .1, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 }),
    glass: P({ color: '#0a1420', metalness: .7, roughness: .06, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.6 }),
    metal: new THREE.MeshStandardMaterial({ color: '#c9d2de', metalness: 1, roughness: .26 }),
    tire: new THREE.MeshStandardMaterial({ color: '#15161a', roughness: .82, metalness: 0 }),
    glow: new THREE.MeshStandardMaterial({ color: T.glow, emissive: T.glow, emissiveIntensity: 2.2, roughness: .4 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: 2.6, roughness: .3 }),
    tail: new THREE.MeshStandardMaterial({ color: '#ff2430', emissive: '#ff1626', emissiveIntensity: 1.8, roughness: .35 }),
  };
}
const extrude = (sh, w, bev, seg, curve = 24) => { const g = new THREE.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: seg, curveSegments: curve, steps: 1 }); g.translate(0, 0, -(w - bev * 2) / 2); g.rotateY(-Math.PI / 2); return g; }; // the profile is drawn nose to the right (+x); the car drives toward +z
// The car faces +z, stands on y = 0, about 4.3 long. fine: more bevel steps (for the studio).
export function buildCar(team = 'orange', { fine = false, num = '7' } = {}) {
  const M = carMaterials(team), G = new THREE.Group(), body = new THREE.Group(), seg = fine ? 6 : 3, cs = fine ? 48 : 20; G.add(body);
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; to.add(m); return m; };
  const rb = (w, h, d, r = .05) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: fine ? 4 : 2 }); g.translate(0, 0, -(d - r * 2) / 2); return g; };
  const WR = .56, ZF = 1.3, ZR = -1.22, AR = .69, AY = .52;
  // lower body: a wedge with the wheel arches cut out
  const prof = (o = 0) => { const s = new THREE.Shape(), p = (x, y) => [x, y]; s.moveTo(...p(-2.02 - o, .42)); s.quadraticCurveTo(-2.16 - o, .8, -2.02 - o, 1.12 + o); s.quadraticCurveTo(-1.4, 1.3 + o, -.7, 1.24 + o); s.quadraticCurveTo(.3, 1.22 + o, .85, 1.1 + o); s.quadraticCurveTo(1.7, .96 + o, 2.12 + o, .68 + o * .5); s.quadraticCurveTo(2.26 + o, .52, 2.12 + o, .36); return s; };
  const lower = prof(); lower.lineTo(ZF + AR, .34); lower.absarc(ZF, AY, AR, -.26, Math.PI + .26, false); lower.lineTo(ZR + AR, .3); lower.absarc(ZR, AY, AR, -.32, Math.PI + .32, false); lower.lineTo(-2.02, .42);
  add(extrude(lower, 1.86, .14, seg, cs), M.paint);
  // fenders bulge over every wheel
  const fen = new THREE.Shape(); fen.absarc(0, 0, .86, -.12, Math.PI + .12, false); fen.absarc(0, 0, AR - .02, Math.PI + .2, -.2, true); fen.closePath();
  for (const sd of [-1, 1]) for (const z of [ZF, ZR]) { const k = z === ZR ? 1.06 : 1, f = add(extrude(fen, .62, .1, seg, cs), M.paint, sd * .98, AY, z); f.scale.set(1, k * .98, k); const li = add(new THREE.TorusGeometry(AR + .02, .035, 8, fine ? 60 : 26, Math.PI), M.dark, sd * 1.3, AY, z, 0, Math.PI / 2, 0); li.scale.setScalar(k); }
  // skirts, splitter, diffuser
  for (const sd of [-1, 1]) { add(rb(.22, .2, 1.22), M.dark, sd * .98, .34, .04); add(rb(.05, .06, 1.1, .02), M.glow, sd * 1.1, .33, .04); }
  add(rb(2.0, .1, .5, .04), M.dark, 0, .3, 2.2); add(rb(1.7, .22, .3, .05), M.dark, 0, .42, -2.16); for (const x of [-.5, -.17, .17, .5]) add(rb(.05, .24, .34, .02), M.metal, x, .36, -2.22);
  // cabin: glass with a painted roof
  const cab = new THREE.Shape(); cab.moveTo(-1.32, 1.18); cab.quadraticCurveTo(-1.0, 1.78, -.5, 1.84); cab.quadraticCurveTo(.05, 1.86, .34, 1.66); cab.quadraticCurveTo(.72, 1.38, 1.02, 1.1); cab.closePath(); add(extrude(cab, 1.4, .16, seg, cs), M.glass);
  const roof = new THREE.Shape(); roof.moveTo(-1.02, 1.66); roof.quadraticCurveTo(-.78, 1.9, -.45, 1.93); roof.quadraticCurveTo(0, 1.95, .22, 1.83); roof.lineTo(.12, 1.76); roof.quadraticCurveTo(-.1, 1.84, -.45, 1.83); roof.quadraticCurveTo(-.74, 1.8, -.92, 1.6); roof.closePath(); add(extrude(roof, 1.3, .07, seg, cs), M.paint);
  for (const sd of [-1, 1]) add(rb(.07, .07, .95, .03), M.paint, sd * .72, 1.5, .62, .66, sd * .06, 0);
  // the racing stripe follows the hood and the tail
  const top = prof().getPoints(40), yAt = z => { let y = 0; for (let i = 1; i < top.length; i++) { const a = top[i - 1], b = top[i]; if ((a.x <= z && b.x >= z) || (a.x >= z && b.x <= z)) y = Math.max(y, a.y + (b.y - a.y) * (z - a.x) / ((b.x - a.x) || 1)); } return y; };
  const strip = (a, b, x, w, lift = .152) => { const n = 24, geo = new THREE.PlaneGeometry(w, 1, 1, n), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const z = a + (b - a) * Math.floor(i / 2) / n; P.setXYZ(i, (i % 2 ? w / 2 : -w / 2) + x, yAt(z) + lift, z); } geo.computeVertexNormals(); const m = add(geo, M.white); m.castShadow = false; }; M.white.side = THREE.DoubleSide;
  for (const x of [-.24, .24]) { strip(1.42, 2.1, x, .26); strip(-2.0, -1.36, x, .26); }
  // hood scoop, lamps, mirrors
  add(rb(.5, .16, .56, .06), M.dark, 0, 1.24, 1.12, .2); add(rb(.38, .07, .05, .02), M.glow, 0, 1.24, 1.4, .2);
  for (const sd of [-1, 1]) { add(rb(.4, .12, .16, .05), M.lamp, sd * .62, .76, 2.27, .3); add(rb(.5, .11, .08, .04), M.tail, sd * .58, 1.02, -2.27); add(rb(.2, .13, .12, .04), M.paint, sd * .92, 1.42, .62, 0, sd * .3); add(rb(.26, .15, .12, .04), M.dark, sd * .66, .54, 2.36); }
  add(rb(.86, .17, .12, .04), M.dark, 0, .55, 2.37); add(rb(.7, .03, .06, .012), M.glow, 0, .55, 2.43);
  // spoiler
  for (const sd of [-1, 1]) { add(rb(.07, .5, .24, .03), M.dark, sd * .62, 1.42, -1.84, -.18); add(rb(.09, .34, .62, .04), M.paint, sd * 1.12, 1.68, -1.96); } add(rb(2.2, .08, .52, .035), M.paint, 0, 1.68, -1.96, -.1); add(rb(2.1, .03, .08, .012), M.glow, 0, 1.72, -2.2, -.1);
  // the rocket: a bell nozzle with a hot core, two small ones beside it
  const bell = (R, x, y) => { const pts = [[R * .55, 0], [R * .62, .1], [R * .8, .26], [R, .42], [R * 1.04, .44], [R * .94, .42], [R * .7, .24], [R * .5, .08], [0, .06]].map(q => new THREE.Vector2(...q)), m = M.metal.clone(); m.side = THREE.DoubleSide; add(new THREE.LatheGeometry(pts, fine ? 60 : 24), m, x, y, -2.12, -Math.PI / 2); add(new THREE.CircleGeometry(R * .55, 24), M.glow, x, y, -2.2, 0, Math.PI); }; bell(.36, 0, .8); bell(.17, -.52, .7); bell(.17, .52, .7);
  // number roundel on the doors, antenna with a pennant
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 60, 0, TAU); g.fill(); g.fillStyle = '#10131c'; g.font = '900 92px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const nm = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .35, polygonOffset: true, polygonOffsetFactor: -2 }); for (const sd of [-1, 1]) add(new THREE.PlaneGeometry(.52, .52), nm, sd * .938, .86, .04, 0, sd * Math.PI / 2).castShadow = false; const rn = add(new THREE.PlaneGeometry(.62, .62), nm, 0, 2.005, -.42, -Math.PI / 2 - .02, 0, Math.PI); rn.castShadow = false;
  add(new THREE.CylinderGeometry(.012, .016, .9, 6), M.dark, -.5, 2.2, -.95, -.25); add(new THREE.SphereGeometry(.07, 12, 8), M.glow, -.5, 2.64, -1.06);
  // wheels
  const wheels = [], tp = [[.36, -.23], [.5, -.24], [.55, -.17], [.56, 0], [.55, .17], [.5, .24], [.36, .23]].map(q => new THREE.Vector2(...q)), tg = new THREE.LatheGeometry(tp, fine ? 72 : 28); tg.rotateZ(Math.PI / 2);
  for (const [sd, z] of [[-1, ZF], [1, ZF], [-1, ZR], [1, ZR]]) { const st = new THREE.Group(), w = new THREE.Group(); st.position.set(sd * 1.0, WR, z); st.add(w); body.parent.add(st); w.userData.front = z > 0; st.userData.y0 = WR; const k = z < 0 ? 1.08 : 1; w.scale.set(1.15, k, k); st.position.y = WR * k;
    add(tg, M.tire, 0, 0, 0, 0, 0, 0, w); add(new THREE.CylinderGeometry(.37, .37, .3, fine ? 48 : 22), M.dark, 0, 0, 0, 0, 0, Math.PI / 2, w); add(new THREE.TorusGeometry(.37, .03, 8, fine ? 60 : 28), M.glow, sd * .2, 0, 0, 0, Math.PI / 2, 0, w); add(new THREE.CylinderGeometry(.1, .12, .1, 14), M.metal, sd * .19, 0, 0, 0, 0, Math.PI / 2, w);
    for (let i = 0; i < 5; i++) { const q = add(rb(.06, .3, .1, .02), M.metal, sd * .17, 0, 0, 0, 0, 0, w), a = i / 5 * TAU; q.position.set(sd * .17, Math.cos(a) * .2, Math.sin(a) * .2); q.rotation.x = a; } wheels.push({ st, w }); }
  if (!fine) { weld(body); for (const { w } of wheels) weld(w); } // one mesh per material: far fewer things for a phone to draw
  G.userData = { body, wheels, M, len: 4.3 }; return G;
}
function weld(g) {
  const by = new Map(); g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const m of g.children.slice()) { if (!m.isMesh) continue; const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, A = geo.attributes; m.updateMatrixWorld(true); M.multiplyMatrices(inv, m.matrixWorld); N.getNormalMatrix(M); let q = by.get(m.material); if (!q) by.set(m.material, q = { p: [], n: [], u: [], s: false }); q.s = q.s || m.castShadow;
    for (let i = 0; i < A.position.count; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(M); q.p.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, i).applyMatrix3(N).normalize(); q.n.push(v.x, v.y, v.z); q.u.push(A.uv ? A.uv.getX(i) : 0, A.uv ? A.uv.getY(i) : 0); } g.remove(m); }
  for (const [mat, q] of by) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); const m = new THREE.Mesh(geo, mat); m.castShadow = q.s; g.add(m); }
}
// The match ball: white hexagons, dark pentagons and glowing seams, drawn from the 32 faces of a football.
export function ballTextures(W = 768, gold = false) {
  const H = W / 2, f = (1 + Math.sqrt(5)) / 2, V = [], n = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const pent = []; for (const a of [-1, 1]) for (const b of [-f, f]) pent.push(n([0, a, b]), n([a, b, 0]), n([b, 0, a])); const hex = []; for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) hex.push(n([a, b, c])); hex.push(n([0, a / f, b * f]), n([a / f, b * f, 0]), n([a * f, 0, b / f])); }
  for (const p of pent) V.push([p, 0]); for (const p of hex) V.push([p, 1]); const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, A = mk(), B = mk(), ga = A.getContext('2d'), gb = B.getContext('2d'), ia = ga.createImageData(W, H), ib = gb.createImageData(W, H), hx = gold ? [255, 206, 84] : [238, 242, 248], pe = gold ? [120, 70, 6] : [24, 28, 40], se = gold ? [255, 235, 150] : [70, 220, 255];
  for (let y = 0; y < H; y++) { const th = (y + .5) / H * Math.PI, sy = Math.cos(th), sr = Math.sin(th); for (let x = 0; x < W; x++) { const ph = (x + .5) / W * TAU, X = Math.cos(ph) * sr, Z = Math.sin(ph) * sr; let d1 = -9, d2 = -9, k = 1; for (const [p, h] of V) { const d = Math.acos(Math.min(1, X * p[0] + sy * p[1] + Z * p[2])) , q = -(d + (h ? 0 : .055)); if (q > d1) { d2 = d1; d1 = q; k = h; } else if (q > d2) d2 = q; }
    const e = d1 - d2, s = Math.max(0, Math.min(1, (e - .018) / .02)), i = (y * W + x) * 4, c = k ? hx : pe, sh = k ? .9 + .1 * Math.min(1, e * 3) : 1; for (let j = 0; j < 3; j++) { ia.data[i + j] = 14 + (c[j] * sh - 14) * s; ib.data[i + j] = se[j] * (1 - s); } ia.data[i + 3] = ib.data[i + 3] = 255; } }
  ga.putImageData(ia, 0, 0); gb.putImageData(ib, 0, 0); return [A, B].map(c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
}
export function buildBall(R = 1.65, { gold = false, W = 768, seg = 48 } = {}) {
  const [map, em] = ballTextures(W, gold), m = new THREE.Mesh(new THREE.SphereGeometry(R, seg, seg / 2 | 0), new THREE.MeshPhysicalMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 1.5, roughness: gold ? .25 : .42, metalness: gold ? .7 : .12, clearcoat: .6, clearcoatRoughness: .15 })); m.castShadow = true; return m;
}
