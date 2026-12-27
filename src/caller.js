/* =====================================================================
   Barnaby Horne, the caller at Summit Bingo (Dec 27): a paper puppet made of inked parts (art/ink/caller.js). Everything moves towards a
   pose on springs, so one gesture flows into the next: he looks at the ball he calls, talks, blinks, holds his breath when you're close and
   throws his arms up for a bingo. He only reacts to what has already happened: he never knows the next ball.
   ===================================================================== */
const BC_J = /*CALLERMAP*/ null;
const BC_REST = { x: 0, y: 0, lean: 0, ha: 0, hx: 0, hy: 0, br: 0, ba: 0, ear: 0, lid: 1, lx: 0, ly: 0, wide: 0, Lx: 196, Ly: 604, La: 200, Rx: 404, Ry: 604, Ra: 160 };
const BC_POSE = { // hands: where each wrist is, which way the hand points (0 = down, 180 = up), and its shape
  rest: { m: 'mSmile', hl: 'gFist', hr: 'gFist' },
  call: { m: 'mSmile', hl: 'gFist', hr: 'gHold', Rx: 500, Ry: 372, Ra: 186, ha: 5, hx: 5, lx: 10, ly: 4, br: -4, ear: -4 },
  show: { m: 'mSmile', hl: 'gFist', hr: 'gOpen', Rx: 470, Ry: 398, Ra: 142, ha: 4, br: -5, lx: 5, ly: 8 },
  close: { m: 'mOoh', hl: 'gFist', hr: 'gFist', Lx: 226, Ly: 452, La: 158, Rx: 374, Ry: 452, Ra: 202, y: 16, lean: 0, hy: 12, br: -15, ba: -8, ear: 10, wide: 1, ly: 6 },
  bingo: { m: 'mGrin', hl: 'gOpen', hr: 'gOpen', Lx: 116, Ly: 292, La: 165, Rx: 484, Ry: 292, Ra: 195, y: -26, hy: -8, br: -13, ba: -5, ear: -14, wide: .6 },
  aww: { m: 'mSad', hl: 'gOpen', hr: 'gOpen', Lx: 142, Ly: 478, La: 226, Rx: 458, Ry: 478, Ra: 134, hy: 10, ha: -7, br: -8, ba: 15, ear: 20, lid: .72, ly: 5 },
  shush: { m: 'mSmile', hl: 'gFist', hr: 'gFist', ha: -4, br: 2, lid: .8 },
};
class Caller {
  // view: the part of the 600 × 740 sheet that is shown, [x, y, w, h]
  constructor(cv, o = {}) {
    this.cv = cv; this.o = o; this.view = o.view || [0, 0, 600, 660]; this.im = {}; for (const k of Object.keys(BC_J.parts)) { const i = new Image(); i.src = ART['bc-' + k]; this.im[k] = i; } this.bb = {}; for (const l of 'bingo') { const i = new Image(); i.src = ART['bg-ball-' + l]; this.bb[l] = i; } this.v = {}; this.s = Object.assign({}, BC_REST); this.p = 'rest'; this.t0 = 0; this.last = 0; this.next = 1500; this.blink = 0; this.talkTo = 0; this.ball = null; this.hop = 0; this.on = true; this.run = this.run.bind(this); this.id = requestAnimationFrame(this.run);
  }
  stop() { this.on = false; cancelAnimationFrame(this.id); }
  // ---------- what he does ----------
  pose(p, ms = 0, then = 'rest') { this.p = p; clearTimeout(this.pt); if (ms) this.pt = setTimeout(() => { this.p = then; if (then !== 'call') this.ball = null; }, ms); this.fresh = 6; }
  talk(ms) { this.talkTo = performance.now() + ms; }
  call(n, long) { this.ball = n; this.pose('call', long ? 2600 : 1700); this.talk(long ? 1700 : 900); }
  welcome() { this.ball = null; this.pose('show', 2600); this.talk(1500); }
  close() { this.ball = null; this.pose('close', 2400); }
  bingo(big) { this.ball = null; this.pose('bingo', big ? 5200 : 2600); this.hop = big ? 5 : 2; this.talk(big ? 1500 : 900); }
  aww() { this.ball = null; this.pose('aww', 2300); }
  // ---------- frame by frame ----------
  run(t) {
    if (!this.on) return; this.id = requestAnimationFrame(this.run); const calm = settings.rm; if (document.hidden || !this.cv.offsetParent || t - this.last < (calm ? 240 : this.p === 'rest' && !this.hop && t > this.talkTo ? 30 : 15)) return; const dt = Math.min(.05, (t - this.last) / 1000 || .016); this.last = t;
    const P = BC_POSE[this.p], s = this.s, v = this.v; for (const k in BC_REST) { const to = P[k] == null ? BC_REST[k] : P[k], stiff = /^[LR]/.test(k) ? 170 : 210, damp = /^[LR]/.test(k) ? 19 : 21; if (calm) { s[k] = to; continue; } const n = Math.ceil(dt / .012), h2 = dt / n; for (let i = 0; i < n; i++) { v[k] = (v[k] || 0) + ((to - s[k]) * stiff - (v[k] || 0) * damp) * h2; s[k] += v[k] * h2; } }
    if (t > this.next) { this.blink = t; this.next = t + (Math.random() < .2 ? 260 : 1800 + Math.random() * 3600); if (Math.random() < .3) this.flick = t; } this.draw(t, calm);
  }
  part(g, k, x = 0, y = 0) { const b = BC_J.parts[k], i = this.im[k]; if (i.complete && i.naturalWidth) g.drawImage(i, b[0] + x, b[1] + y, b[2], b[3]); }
  draw(t, calm) {
    const c = this.cv, V = this.view, w = c.clientWidth, hh = c.clientHeight, d = Math.min(2, devicePixelRatio || 1) * (this.o.z ? this.o.z() : 1); if (!w || !hh) return; const W = Math.round(w * d), H = Math.round(hh * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d'), k = Math.min(W / V[2], H / V[3]), s = this.s, T = t / 1000; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, (W - V[2] * k) / 2 - V[0] * k, H - (V[1] + V[3]) * k); g.imageSmoothingQuality = 'high';
    const talk = t < this.talkTo, br = calm ? 0 : Math.sin(T * 1.9), J = BC_J, party = this.p === 'bingo' && !calm; let hop = 0; if (party && this.hop > 0) { const u = (T * 2.6) % 1; hop = -34 * Math.sin(u * Math.PI); }
    g.translate(s.x, s.y + hop + br * 1.6); g.save(); g.translate(300, 640); g.scale(1 + br * .004, 1 - br * .006); g.translate(-300, -640); this.part(g, 'body'); this.part(g, 'tie', 0, br * .8); g.restore();
    // head
    const nod = talk ? Math.sin(T * 13) * 1.6 : 0; g.save(); g.translate(J.neck[0] + s.hx, J.neck[1] + s.hy + br * 1.4 + nod); g.rotate((s.ha + (calm ? 0 : Math.sin(T * .8) * 1.1) + (party ? Math.sin(T * 9) * 4 : 0)) * Math.PI / 180); g.translate(-J.neck[0], -J.neck[1]);
    const fl = this.flick && t - this.flick < 380 ? Math.sin((t - this.flick) / 380 * Math.PI * 3) * 9 : 0; for (const m of [1, -1]) { g.save(); if (m < 0) { g.translate(600, 0); g.scale(-1, 1); } g.translate(J.ear[0], J.ear[1]); g.rotate((s.ear + (m > 0 ? fl : 0)) * Math.PI / 180); g.translate(-J.ear[0], -J.ear[1]); this.part(g, 'ear'); g.restore(); }
    this.part(g, 'horns'); const M = this.mouth(t, talk), jaw = { mOpen: 14, mGrin: 13, mTalk: 5, mOoh: 6 }[M] || 0; this.jw = (this.jw || 0) + (jaw - (this.jw || 0)) * .4; this.part(g, 'beard', 0, this.jw); this.part(g, 'head'); this.part(g, M); this.eyes(g, t); this.part(g, 'specs');
    for (const m of [1, -1]) { g.save(); if (m < 0) { g.translate(600, 0); g.scale(-1, 1); } g.translate(J.brow[0], J.brow[1] + s.br + (talk ? Math.sin(T * 7 + m) * 1.5 : 0)); g.rotate(s.ba * Math.PI / 180); g.translate(-J.brow[0], -J.brow[1]); this.part(g, 'brow'); g.restore(); } g.restore();
    // arms on top; the wave in his hands when it's a party
    const P = BC_POSE[this.p], wv = party ? Math.sin(T * 11) * 13 : 0; this.arm(g, 1, s.Rx + wv, s.Ry + Math.abs(wv) * .5 + (this.p === 'call' && !calm ? Math.sin(T * 5) * 3 : 0), s.Ra + wv, P.hr, this.ball); this.arm(g, -1, s.Lx + wv, s.Ly + Math.abs(wv) * .5, s.La + wv, P.hl);
  }
  mouth(t, talk) { const m = BC_POSE[this.p].m; if (!talk || this.p === 'close') return m; const k = Math.floor(t / 85) % 7; return [['mTalk', 'mOpen', 'mSmile', 'mOpen', 'mTalk', 'mOoh', 'mTalk'][k]].map(x => this.p === 'bingo' ? (k % 3 ? 'mGrin' : 'mOpen') : x)[0]; }
  eyes(g, t) {
    const s = this.s, bl = t - this.blink; let open = Math.max(0, s.lid) * (bl < 170 ? Math.abs(1 - bl / 85) : 1); const glance = settings.rm || this.p !== 'rest' ? [0, 0] : [Math.sin(t / 2300) * 5 + Math.sin(t / 900) * 1.5, Math.sin(t / 1700) * 3 + 2], look = this.gaze || glance;
    for (const m of [-1, 1]) {
      const x = 300 + m * 42, y = 226, rx = 27 + s.wide * 2.5, ry = 27 + s.wide * 3; g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = '#fffdf6'; g.fill(); g.clip(); const px = x + s.lx + look[0] - m * 3, py = y + s.ly + look[1]; let q = g.createRadialGradient(px, py + 5, 2, px, py, 17); q.addColorStop(0, '#ffd46a'); q.addColorStop(.65, '#c47a1e'); q.addColorStop(1, '#6d3a10'); g.fillStyle = q; g.beginPath(); g.arc(px, py, 16.5, 0, 7); g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#2b1410'; g.stroke(); g.fillStyle = '#1a0b08'; g.beginPath(); g.ellipse(px, py, 10.5 + s.wide, 7.4 + s.wide * 1.5, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(px - 5.5, py - 6, 5, 4.2, 0, 0, 7); g.fill(); g.beginPath(); g.arc(px + 6, py + 6, 2.2, 0, 7); g.fill();
      g.fillStyle = '#c48a55'; const top = y - ry - 2 + (1 - open) * (2 * ry + 4); g.beginPath(); g.moveTo(x - rx - 4, y - ry - 6); g.lineTo(x + rx + 4, y - ry - 6); g.lineTo(x + rx + 4, top); g.quadraticCurveTo(x, top + 7 * open + 2, x - rx - 4, top); g.fill(); g.lineWidth = 4; g.strokeStyle = '#2b1410'; if (open < .97) { g.beginPath(); g.moveTo(x + rx + 4, top); g.quadraticCurveTo(x, top + 7 * open + 2, x - rx - 4, top); g.stroke(); }
      g.restore(); g.lineWidth = 3.4; g.strokeStyle = '#2b1410'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke();
    }
  }
  // two bones from the shoulder to the wrist, the elbow turned out; every part hangs down from [300, 60]
  arm(g, m, tx, ty, ha, hand, ball) {
    const J = BC_J, sx = m > 0 ? J.shoulder[0] : 600 - J.shoulder[0], sy = J.shoulder[1] + 4, a = J.upper, b = J.fore, dx = tx - sx, dy = ty - sy, D = Math.max(30, Math.min(a + b - 2, Math.hypot(dx, dy))), base = Math.atan2(dy, dx), A = Math.acos(Math.max(-1, Math.min(1, (a * a + D * D - b * b) / (2 * a * D)))), up = base - m * A * (ty > sy + 60 ? 1 : -1) * (Math.abs(dx) < 0 ? -1 : 1), ex = sx + Math.cos(up) * a, ey = sy + Math.sin(up) * a, wx = sx + Math.cos(base) * D, wy = sy + Math.sin(base) * D, fo = Math.atan2(wy - ey, wx - ex);
    const put = (k, x, y, an, fl) => { g.save(); g.translate(x, y); g.rotate(an); if (fl) g.scale(-1, 1); g.translate(-300, -62); this.part(g, k); g.restore(); }, q = -Math.PI / 2;
    put('upper', sx, sy, up + q, m < 0); const hr = ha * Math.PI / 180 * -1 + 0; put(hand, wx, wy, hr, m < 0); put('fore', ex, ey, fo + q, m < 0); if (ball) this.held(g, wx, wy, hr);
  }
  held(g, x, y, an) { const n = this.ball, r = 46, X = x + Math.sin(-an) * 86, Y = y + Math.cos(an) * 86, l = Bingo.letterOf(n).toLowerCase(), im = this.bb[l]; if (!im.complete || !im.naturalWidth) return; g.save(); g.translate(X, Y); g.drawImage(im, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12); g.fillStyle = '#14161c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${r * .3}px "Barlow Condensed",sans-serif`; g.fillText(l.toUpperCase(), 0, -r * .3); g.font = `800 ${r * .68}px "Barlow Condensed",sans-serif`; g.fillText(n, 0, r * .14); g.restore(); }
}
