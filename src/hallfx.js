/* =====================================================================
   Summit Bingo's extras (Dec 27): the two growing pots everybody shares, the inks and stamps you earn, the sound of a full hall, what the
   regulars say, and what falls from the ceiling. The rules are in bingo.js, the screen is hall.js, the caller is caller.js.
   ===================================================================== */

/* ---------- the pots: one Double Numbers pot and one Summit Pot for the whole casino. Every game keeps a copy, in minimums, like the slot jackpots ---------- */
const BingoPots = {
  wins: [],
  st() { const s = raw.get('bgp', null) || {}; for (const k of Bingo.POTS) if (!s[k] || !(s[k].v >= Bingo.SPECIAL[k].seed)) s[k] = { v: Bingo.SPECIAL[k].seed, n: 0 }; return s; },
  vals() { const s = this.st(); return { dn: s.dn.v, sp: s.sp.v }; }, // in minimums
  amt(k, min) { return m2(this.st()[k].v * min); },
  buy(x) { const s = this.st(), q = raw.get('bgq', {}) || {}; let any = false; for (const k of Bingo.POTS) if (x[k]) { s[k].v = Math.min(Bingo.POT_MAX, s[k].v + x[k] * Bingo.SPECIAL[k].grow); q[k] = (q[k] || 0) + x[k]; any = true; } if (!any) return; raw.set('bgp', s); raw.set('bgq', q); clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 1200); },
  hit(k, amount) { const s = this.st(), w = raw.get('bgw', []) || []; s[k] = { v: Bingo.SPECIAL[k].seed, n: s[k].n + 1 }; raw.set('bgp', s); w.push({ k, amount }); raw.set('bgw', w); this.flush(); },
  flush(all) {
    const c = liveConn(); if (!c) return; const s = this.st(), q = raw.get('bgq', {}) || {}, w = raw.get('bgw', []) || []; if (!all && !w.length && !q.dn && !q.sp) return; const known = {};
    for (const k of Bingo.POTS) { const hit = w.some(x => x.k === k); known[k] = { v: hit ? Bingo.SPECIAL[k].seed : Math.max(Bingo.SPECIAL[k].seed, s[k].v - (q[k] || 0) * Bingo.SPECIAL[k].grow), n: hit ? Math.max(0, s[k].n - 1) : s[k].n }; }
    c.send({ t: 'bp', known, add: { dn: q.dn || 0, sp: q.sp || 0 }, hits: w }); raw.set('bgq', {}); raw.set('bgw', []);
  },
  onMsg(m) {
    if (!m || !m.pots || (raw.get('bgw', []) || []).length) return; const s = this.st(), q = raw.get('bgq', {}) || {}; let behind = false;
    for (const k of Bingo.POTS) { const v = m.pots[k]; if (!v) continue; const g = (q[k] || 0) * Bingo.SPECIAL[k].grow; if (v.n < s[k].n || (v.n === s[k].n && v.v + 1e-6 < s[k].v - g)) { behind = true; continue; } s[k] = { v: v.v + g, n: v.n }; } // the server restarted and forgot: keep ours and tell it
    raw.set('bgp', s); if (behind) this.flush(true); const was = this.wins[0] && this.wins[0].at; this.wins = Array.isArray(m.wins) ? m.wins : []; const top = this.wins[0];
    if (top && top.at !== was && Date.now() - top.at < 60000 && top.name !== profile().name && Bingo.SPECIAL[top.k]) toast(`${top.name} just won ${top.k === 'dn' ? 'the Double Numbers pot' : 'the Summit Pot'} at bingo: ${money(top.amount)}!`, true); if (S.game && S.game.onPots) S.game.onPots();
  },
};

/* ---------- ink: ten blots of every color and shape, each with its own outline, a darker rim where the ink pools and a mottled middle ---------- */
const BG_INKS = { blue: [26, 84, 214], red: [214, 30, 52], green: [16, 142, 72], violet: [122, 44, 204], orange: [240, 116, 10], teal: [0, 142, 158], gold: [206, 140, 10], glitter: [196, 40, 140], dstar: [30, 18, 92], prism: [26, 84, 214] };
const BG_PRISM = [[228, 40, 70], [240, 122, 14], [30, 160, 80], [0, 150, 176], [44, 92, 226], [140, 52, 214], [214, 40, 150]];
const bgInk = {};
// 'gold:star' and so on; northern ink changes with every ball, so its color comes with a number: 'prism3:round'
const inkCol = n => n.startsWith('prism') ? BG_PRISM[(+n.slice(5) || 0) % BG_PRISM.length] : BG_INKS[n] || BG_INKS.blue;
const BG_SHAPES = { // how far the edge is from the middle, by angle (1 = a round stamp)
  star: a => { const k = Math.PI / 5, u = Math.abs((((a + Math.PI / 2) % (2 * k)) + 2 * k) % (2 * k) - k) / k; return 1.2 * (.52 + .48 * Math.pow(u, 1.25)); },
};
function shapeMask(kind, N, rn) { // the shapes that aren't a simple outline are painted and read back
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.translate(N / 2, N / 2); g.scale(N * .4, N * .4); g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = g.lineJoin = 'round'; const j = () => (rn() - .5) * .05;
  if (kind === 'flake') { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3 + j()); g.lineWidth = .2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -1.02 + j()); g.stroke(); g.lineWidth = .15; for (const [y, l] of [[-.46, .3], [-.74, .22]]) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, y); g.lineTo(s * l, y - l * .8 + j()); g.stroke(); } g.restore(); } g.beginPath(); g.arc(0, 0, .24, 0, 7); g.fill(); }
  else if (kind === 'dufo') { g.beginPath(); g.ellipse(0, -.12 + j(), 1.06, .34, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -.30, .5, .48, 0, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(-.36, .30); g.lineTo(.36, .30); g.lineTo(.66, 1.02 + j()); g.lineTo(-.66, 1.02 + j()); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const X of [-.68, -.24, .24, .68]) { g.beginPath(); g.arc(X, -.08 + Math.abs(X) * -.06, .085, 0, 7); g.fill(); } g.lineWidth = .06; g.beginPath(); g.ellipse(0, -.32, .52, .10, 0, 0, Math.PI); g.stroke(); }
  else if (kind === 'dplanet') { g.save(); g.rotate(-.42); g.beginPath(); g.arc(0, 0, .60, 0, 7); g.fill(); g.lineWidth = .15; g.beginPath(); g.ellipse(0, 0, 1.12, .30, 0, 0, 7); g.stroke(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = .07; g.beginPath(); g.ellipse(0, .015, .92, .20, 0, .25, 2.9); g.stroke(); g.beginPath(); g.ellipse(0, -.02, .98, .24, 0, 3.75, 5.67); g.stroke(); g.restore(); }
  else if (kind === 'paw') { g.beginPath(); g.moveTo(-.56, .52); g.bezierCurveTo(-.7, .16, -.3, -.12, 0, -.12); g.bezierCurveTo(.3, -.12, .7, .16, .56, .52); g.bezierCurveTo(.46, .84, .2, .66, 0, .66); g.bezierCurveTo(-.2, .66, -.46, .84, -.56, .52); g.fill(); for (const [x, y, a, r] of [[-.72, -.12, -.5, .2], [-.28, -.56, -.15, .225], [.28, -.56, .15, .225], [.72, -.12, .5, .2]]) { g.beginPath(); g.ellipse(x + j(), y + j(), r, r * 1.38, a, 0, 7); g.fill(); } }
  else { g.beginPath(); g.moveTo(-1.06, .66); g.lineTo(-.5, -.16 + j()); g.lineTo(-.28, .08); g.lineTo(.14, -.82 + j()); g.lineTo(.52, -.06); g.lineTo(.68, -.24 + j()); g.lineTo(1.08, .66); g.closePath(); g.lineWidth = .14; g.stroke(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = .09; g.beginPath(); g.moveTo(-.1, -.26); g.lineTo(.03, -.12); g.lineTo(.14, -.28); g.lineTo(.27, -.12); g.lineTo(.4, -.28); g.stroke(); }
  const b = document.createElement('canvas'); b.width = b.height = N; const q = b.getContext('2d'); q.filter = 'blur(5px)'; q.drawImage(c, 0, 0); const A = c.getContext('2d').getImageData(0, 0, N, N).data, B = q.getImageData(0, 0, N, N).data; return i => [A[i * 4 + 3] / 255, B[i * 4 + 3] / 255];
}
function inkSet(name = 'blue:round') {
  if (bgInk[name]) return bgInk[name]; const [ink, shape = 'round'] = name.split(':'), [r, g, b] = inkCol(ink), rain = ink === 'rainbow', glit = ink === 'glitter', star = ink === 'dstar', gold = ink === 'gold', out = [], rad = BG_SHAPES[shape];
  for (let s = 0; s < 10; s++) {
    const N = 132, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), d = im.data; let q = 9176 + s * 7919; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const W = [2, 3, 4, 5, 7, 9, 13].map((k, i) => [k, (.008 + rn() * .017) * (i < 3 ? 1.15 : .75) * (rad ? .6 : 1), rn() * 6.283]), G = Array.from({ length: 144 }, rn), noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, h2 = v - j, a = f * f * (3 - 2 * f), e = h2 * h2 * (3 - 2 * h2), at = (p, o) => G[(p % 12) + (o % 12) * 12]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - e) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * e; };
    const D = Array.from({ length: 3 + (s % 3) }, () => { const a = rn() * 6.283, l = 1.12 + rn() * .16; return [Math.cos(a) * l, Math.sin(a) * l, .018 + rn() * .028]; }), lx = (rn() - .5) * .5, ly = (rn() - .5) * .5, mask = shape !== 'round' && !rad ? shapeMask(shape, N, rn) : null;
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = (px + .5 - N / 2) / (N * .4), v = (py + .5 - N / 2) / (N * .4), k0 = py * N + px, i = k0 * 4; let al = 0, w = 9;
      if (mask) { const [m, bl] = mask(k0); if (m > .02) { const n = noise(u * 3.4 + 5, v * 3.4 + 5) * .65 + noise(u * 9 + 11, v * 9 + 11) * .35; al = m * (.72 + .2 * Math.max(0, 1 - Math.abs(bl - .62) / .22) + (n - .5) * .2); w = .5; } }
      else { const th = Math.atan2(v, u); let R = rad ? rad(th) : 1; for (const [k, a, p] of W) R += a * Math.sin(k * th + p); w = Math.hypot(u, v) / R; if (w < 1.03) { const n = noise(u * 3.4 + 5, v * 3.4 + 5) * .65 + noise(u * 9 + 11, v * 9 + 11) * .35; al = Math.min(1, Math.max(0, (1.015 - w) / .045)) * (.70 + .17 * Math.exp(-Math.pow((w - .93) / .05, 2)) + (n - .5) * .2 - .09 * Math.exp(-(Math.pow(u - lx, 2) + Math.pow(v - ly, 2)) / .12)); } }
      if (w >= 1.03) for (const [a, e, o] of D) { const k = Math.hypot(u - a, v - e) / o; if (k < 1.2) al = Math.max(al, Math.min(1, (1.2 - k) / .4) * .5); }
      let R1 = r, G1 = g, B1 = b; if (al && glit) { const z = rn(); if (z > .93) { R1 = 255; G1 = 214; B1 = 90; al = Math.min(al, .42); } else if (z > .88) { R1 = 110; G1 = 60; B1 = 230; } else if (z < .05) al *= .25; } if (al && rain) { const z = ((Math.atan2(v, u) / 6.2832 + 1.02) % 1) * 7, i0 = Math.floor(z) % 7, f = z - Math.floor(z), A = BG_PRISM[i0], B = BG_PRISM[(i0 + 1) % 7]; R1 = A[0] + (B[0] - A[0]) * f; G1 = A[1] + (B[1] - A[1]) * f; B1 = A[2] + (B[2] - A[2]) * f; } if (al && star) { const z = .5 + .5 * Math.sin(u * 2.7 + v * 1.9 + s), q = rn(); R1 = 24 + 104 * z * z; G1 = 14 + 46 * (1 - z); B1 = 96 + 112 * z; al = Math.min(1, al * 1.12); if (q > .965) { R1 = 214; G1 = 240; B1 = 255; al *= .5; } else if (q > .94) { R1 = 90; G1 = 210; B1 = 255; } } if (al && gold) { const z = .5 + .5 * Math.sin((u * 1.4 + v * 2.2) * 2.6); R1 = 190 + 50 * z; G1 = 118 + 64 * z; B1 = 6 + 40 * z; }
      d[i] = R1; d[i + 1] = G1; d[i + 2] = B1; d[i + 3] = al * 255;
    }
    x.putImageData(im, 0, 0); out.push(c);
  }
  return bgInk[name] = out;
}
// a stamp as a picture, for the Rewards page and the hall's options
const inkPic = (ink, shape) => { const s = inkSet((ink === 'prism' ? 'rainbow' : ink) + ':' + shape); return s.url || (s.url = s[2].toDataURL()); };
const myDaub = () => { const c = Cos.mine(); return { ink: c.k || 'blue', shape: c.s || 'round' }; };

/* ---------- the sound of the hall: a low murmur, the blower under the drum, and what the room does when something happens ---------- */
const HallSnd = {
  start() {
    if (this.on || !bgSet('Room', true)) return; const c = Snd.ok(); if (!c || !Snd.nb) return; try {
      const G = this.g = c.createGain(); G.gain.setValueAtTime(.0001, c.currentTime); G.gain.exponentialRampToValueAtTime(1, c.currentTime + 2.5); G.connect(Snd.bus); this.n = [];
      const loop = (f, q, gain, lf, ld) => { const s = c.createBufferSource(); s.buffer = Snd.nb; s.loop = true; s.playbackRate.value = .7 + Math.random() * .5; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = gain; s.connect(b).connect(a).connect(G); s.start(0, Math.random()); this.n.push(s); if (lf) { const o = c.createOscillator(), d = c.createGain(); o.frequency.value = lf; d.gain.value = ld; o.connect(d).connect(a.gain); o.start(); this.n.push(o); } return a; };
      loop(300, 1.4, .02, .13, .008); loop(520, 1.8, .012, .21, .006); loop(900, 2.2, .005, .34, .003); this.hum = loop(120, 1.1, .03, 0, 0); this.on = true; this.talk();
    } catch (e) { console.warn('hall', e); }
  },
  stop() { if (!this.on) return; this.on = false; clearTimeout(this.tk); const c = Snd.ctx; try { this.g.gain.setTargetAtTime(.0001, c.currentTime, .25); const n = this.n; setTimeout(() => n.forEach(x => { try { x.stop(); } catch (e) { /* done */ } }), 1200); } catch (e) { /* no sound */ } },
  // somebody mumbles at a table behind you: three or four soft vowels
  talk() { if (!this.on) return; if (settings.sound && !document.hidden) { const c = Snd.ok(), p = 110 + Math.random() * 110, n = 2 + Math.floor(Math.random() * 4), v = .006 + Math.random() * .008; if (c) for (let i = 0; i < n; i++) { const t = c.currentTime + i * (.13 + Math.random() * .05), o = c.createOscillator(), f = c.createBiquadFilter(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(p * (1 + Math.random() * .15), t); o.frequency.linearRampToValueAtTime(p * .92, t + .12); f.type = 'bandpass'; f.frequency.value = 380 + Math.random() * 500; f.Q.value = 3; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(v, t + .03); a.gain.exponentialRampToValueAtTime(.0001, t + .13); o.connect(f).connect(a).connect(this.g); o.start(t); o.stop(t + .16); } } this.tk = setTimeout(() => this.talk(), 900 + Math.random() * 3800); },
  // many voices on one vowel, sliding: 'ooh' when it gets close, 'aww' when it's gone
  choir(f0, f1, dur, vow, gain) { const c = Snd.ok(); if (!c) return; for (let i = 0; i < 9; i++) { const t = c.currentTime + Math.random() * .12, k = Math.pow(2, [0, -.02, .25, .42, .58, 1, .02, 1.02, .8][i]) * (.97 + Math.random() * .06), o = c.createOscillator(), a = c.createGain(), f = c.createBiquadFilter(), g2 = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * k, t); o.frequency.linearRampToValueAtTime(f1 * k, t + dur); f.type = 'bandpass'; f.frequency.value = vow[0]; f.Q.value = 5; g2.type = 'lowpass'; g2.frequency.value = vow[1]; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(gain * (.6 + Math.random() * .6), t + dur * .25); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(f).connect(g2).connect(a).connect(Snd.bus); o.start(t); o.stop(t + dur + .05); } },
  ooh() { this.choir(150, 205, 1.1, [420, 900], .02); }, aww() { this.choir(210, 138, 1.05, [640, 1300], .022); }, cheer() { this.choir(190, 300, 1.3, [760, 2000], .024); setTimeout(() => this.choir(240, 210, 1.2, [820, 2200], .018), 260); },
  fanfare() { [[0, 523], [.14, 659], [.28, 784], [.42, 1047], [.62, 784], [.76, 1047], [.9, 1319], [1.04, 1568]].forEach(([t, f]) => { Snd.tone(t, f, { dur: .5, gain: .045 }); Snd.tone(t, f / 2, { dur: .5, gain: .035 }); Snd.tone(t + .01, f * 1.5, { dur: .3, gain: .012 }); }); },
};
for (const k of ['ooh', 'aww', 'cheer', 'fanfare', 'talk']) { const f = HallSnd[k]; HallSnd[k] = function (...a) { try { return f.apply(this, a); } catch (e) { console.warn('sound', k, e); } }; }

/* ---------- what the people at your table say ---------- */
const BG_SAY = {
  one: ['One away!', 'Come on, one more…', 'So close.', 'Don’t breathe.', 'I need just one.', 'Here we go…'],
  lost: ['I had one to go!', 'Every time.', 'Aww.', 'Next page, then.', 'One number!', 'I was sitting on it.'],
  won: ['That’s me!', 'Finally!', 'Bingo! Bingo!', 'Drinks are on me.', 'Told you.'],
  other: ['Good call.', 'Nice one.', 'Well played.', 'Who was that?', 'Lucky seat.'],
  you: ['Well done!', 'Look at that!', 'Good for you.', 'What dauber is that?', 'Save some for us.'],
  page: ['New page, new luck.', 'This is my page.', 'Fresh cards. Good.', 'Pass me the red dauber.', 'Coffee, anyone?'],
  pot: ['The pot!', 'Oh my.', 'Did you see that?', 'Unbelievable!'],
};
// what Barnaby writes on his board while you pick your paper
const BG_HELLO = ['Evening! Pick a session, grab some paper.', 'Daubers ready? Pick your paper.', 'There’s a seat at the front for you.', 'The balls are warm. What are we playing?'];

/* ---------- a party: balloons and streamers from the ceiling (a coverall), gold and coins too (a pot) ---------- */
class BgParty {
  constructor(host, kind) {
    const c = this.cv = h('canvas', 'bgparty'); host.appendChild(c); this.t0 = performance.now(); this.kind = kind; const W = innerWidth, H = innerHeight, d = this.d = Math.min(1.5, devicePixelRatio || 1); c.width = W * d; c.height = H * d; this.W = W; this.H = H; const R = Math.random, cols = ['#2f74ea', '#e0323f', '#f3921d', '#25ad58', '#8a4fd0', '#f0c040'], u = Math.min(1.25, Math.max(.7, W / 1300));
    this.b = Array.from({ length: Math.round(kind === 'pot' ? 16 : 24) * (W < 600 ? .6 : 1) | 0 }, () => ({ x: R() * W, y: -60 - R() * H * .9, r: (22 + R() * 20) * u, vy: 70 + R() * 80, s: R() * 7, c: cols[Math.floor(R() * 6)] })); this.s = Array.from({ length: W < 600 ? 14 : 26 }, () => ({ x: R() * W, y: -40 - R() * H * .7, l: 60 + R() * 110, vy: 120 + R() * 120, s: R() * 7, c: cols[Math.floor(R() * 6)] }));
    this.g = Array.from({ length: kind === 'pot' ? (W < 600 ? 70 : 130) : W < 600 ? 40 : 70 }, () => ({ x: R() * W, y: -20 - R() * H, r: 4 + R() * 6, vy: 180 + R() * 200, s: R() * 7, w: 3 + R() * 6 })); this.last = this.t0; this.run = this.run.bind(this); requestAnimationFrame(this.run);
  }
  run(t) {
    const g = this.cv.getContext('2d'), dt = Math.min(.05, (t - this.last) / 1000), a = (t - this.t0) / 1000; this.last = t; if (!this.cv.isConnected) return; if (a > 6.5) { this.cv.remove(); return; } g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.W, this.H); g.globalAlpha = Math.min(1, (6.5 - a) / 1.2);
    for (const s of this.s) { s.y += s.vy * dt; g.strokeStyle = s.c; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 14; i++) { const q = i / 14, x = s.x + Math.sin(q * 9 + a * 5 + s.s) * 9 + Math.sin(a * 1.4 + s.s) * 20, y = s.y - q * s.l; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    for (const c of this.g) { c.y += c.vy * dt; const k = Math.cos(a * c.w + c.s), x = c.x + Math.sin(a * 2 + c.s) * 14; if (this.kind === 'pot') { g.fillStyle = k > 0 ? '#ffd65a' : '#c9871a'; g.beginPath(); g.ellipse(x, c.y, Math.max(1, c.r * 1.3 * Math.abs(k)), c.r * 1.3, .2, 0, 7); g.fill(); g.strokeStyle = '#8a5208'; g.lineWidth = 1; g.stroke(); } else { g.fillStyle = ['#ffd35a', '#ff5470', '#5fd3ff', '#7ef0b5', '#fff'][Math.floor(c.s) % 5]; g.save(); g.translate(x, c.y); g.rotate(a * c.w * .6 + c.s); g.fillRect(-c.r, -c.r * .4 * Math.abs(k), c.r * 2, c.r * .8 * Math.abs(k) + 1); g.restore(); } }
    for (const b of this.b) { b.y += b.vy * dt; const x = b.x + Math.sin(a * .9 + b.s) * 22, y = b.y, r = b.r; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y + r * 1.22); g.quadraticCurveTo(x + Math.sin(a * 3 + b.s) * 10, y + r * 1.9, x + Math.sin(a * 2 + b.s) * 6, y + r * 2.7); g.stroke(); const q = g.createRadialGradient(x - r * .35, y - r * .45, r * .1, x, y, r * 1.25); q.addColorStop(0, '#fff'); q.addColorStop(.25, b.c); q.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = b.c; g.beginPath(); g.ellipse(x, y, r, r * 1.18, 0, 0, 7); g.fill(); g.globalAlpha *= .55; g.fillStyle = q; g.fill(); g.globalAlpha = Math.min(1, (6.5 - a) / 1.2); g.fillStyle = b.c; g.beginPath(); g.moveTo(x - 4, y + r * 1.28); g.lineTo(x + 4, y + r * 1.28); g.lineTo(x, y + r * 1.13); g.fill(); g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(x - r * .38, y - r * .5, r * .16, r * .28, .6, 0, 7); g.fill(); }
    requestAnimationFrame(this.run);
  }
}
