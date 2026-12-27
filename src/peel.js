/* =====================================================================
   Peel your own cards (2.3, Danny's idea): a switch in the table menu of Deuces & Joker Wild, Ultimate Texas Hold'em, Three Card Poker and
   High Card Flush. Your cards stay face down until you turn them: drag a corner to peel it, tap to flip it, or flip them all. You can bet
   with none, some or all of them seen, and if any are still down when the dealer has shown, the table waits for you to turn them over.
   Only the page changes: the referee deals and settles the same hand either way. A card you haven't turned isn't in `u.vals` (it waits in
   `u.hid`), so nothing that reads your hand (the coach, its name, the raise limit) can give it away.
   ===================================================================== */
const PEEL_GAMES = { djw: 5, uth: 2, tcp: 3, hcf: 7 }, PEEL_WAIT = 25000; // cards in a hand; how long an online table waits for you at the end
const PEEL_IC = '<svg viewBox="0 0 24 24"><path d="M5 4.500A1.500 1.500 0 0 1 6.500 3h11A1.500 1.500 0 0 1 19 4.500V14l-7 7H6.500A1.500 1.500 0 0 1 5 19.500z"/><path d="M12 21v-5.500A1.500 1.500 0 0 1 13.500 14H19"/></svg>';
const PeelSnd = {
  lift() { Snd.burst(0, { f0: 1500, f1: 2300, q: .8, dur: .07, gain: .05, attack: .02 }); },
  bend(v) { Snd.burst(0, { f0: 2600 + Math.random() * 900, f1: 1500, q: 1.1, dur: .045, gain: .02 + .05 * Math.min(1, v), attack: .004 }); },
  down() { Snd.burst(0, { f0: 1300, f1: 700, q: .8, dur: .06, gain: .06 }); },
  snap() { Snd.burst(0, { f0: 2400, f1: 800, q: .8, dur: .09, gain: .16, attack: .004 }); },
  wild() { [784, 1175, 1568].forEach((f, i) => Snd.tone(i * .07, f, { dur: .5, gain: .03 })); },
};

/* One card under your finger. The sheet is drawn on its own canvas over the table: the flat part shows the back, then the card rolls over a
   cylinder in thin strips, and past the roll its underside lies on top. Folding the underside over is what turns the face the right way round. */
class PeelSheet {
  constructor(el, ev, done) {
    this.el = el; this.done = done; this.id = ev.pointerId; this.touch = ev.pointerType !== 'mouse'; this.t0 = performance.now(); this.moved = 0; this.last = 0; this.z = 0; this.zTo = 1; this.dx = this.dy = 0; this.state = 'hold';
    const r = this.r = el.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, want = this.touch ? Math.max(124, Math.min(190, vw * .42, r.width * 1.95)) : Math.max(120, Math.min(230, r.width * 1.3));
    this.m = Math.max(1, Math.min(want, vh * .5 * r.width / r.height) / r.width); const W = this.W = r.width * this.m, H = this.H = r.height * this.m, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // the card grows around the spot you touched, a little higher under a finger so the finger doesn't cover it
    const gx = ev.clientX + (cx - ev.clientX) * this.m, gy = ev.clientY + (cy - ev.clientY) * this.m - (this.touch ? H * .12 : 0); this.c0 = [cx, cy]; this.c1 = [Math.max(W / 2 + 6, Math.min(vw - W / 2 - 6, gx)), Math.max(H / 2 + 6, Math.min(vh - H / 2 - 6, gy))];
    // you hold the nearest corner, or the nearest edge if you took the card in the middle of one
    let ax = (ev.clientX - cx) / (r.width / 2), ay = (ev.clientY - cy) / (r.height / 2); const s = Math.max(Math.abs(ax), Math.abs(ay)) || 1; if (s < .25) { ax = -1; ay = 1; } else { ax /= s; ay /= s; }
    const near = v => Math.abs(v) > .45 ? Math.sign(v) : v; this.A = [near(ax) * W / 2, near(ay) * H / 2];
    this.p0 = [ev.clientX, ev.clientY]; this.aim = [0, 0]; this.cur = [0, 0];
    this.dpr = Math.min(2, window.devicePixelRatio || 1); const f = el.querySelector('.front img'), b = el.querySelector('.back img'); this.face = PeelSheet.tex(f, W, H, this.dpr, '#fdfcf7'); this.back = PeelSheet.tex(b, W, H, this.dpr, '#fbf9f3');
    this.move = e => { if (e.pointerId !== this.id || this.state !== 'hold') return; e.preventDefault(); const x = e.clientX - this.p0[0], y = e.clientY - this.p0[1]; this.moved = Math.max(this.moved, Math.hypot(x, y)); const g = this.touch ? 1.55 : 1.15; this.aim = [x * g, y * g]; this.wake(); };
    this.up = e => { if (e.pointerId !== this.id) return; this.release(e.type === 'pointercancel'); };
    addEventListener('pointermove', this.move, { passive: false }); addEventListener('pointerup', this.up); addEventListener('pointercancel', this.up);
    if (!this.face || !this.back || PeelSheet.still()) { this.plain = true; return; } // no picture to bend (or motion is reduced): the card just turns when you let go
    const cv = this.cv = h('canvas', 'peelcv'); this.cw = W * 3.1; this.ch = H * 2.5; cv.width = Math.round(this.cw * this.dpr); cv.height = Math.round(this.ch * this.dpr); cv.style.width = this.cw + 'px'; cv.style.height = this.ch + 'px'; document.body.appendChild(cv); this.g = cv.getContext('2d');
    this.draw(); el.style.visibility = 'hidden'; PeelSnd.lift(); this.wake();
  }
  static still() { return !!settings.rm || document.documentElement.classList.contains('rm'); }
  static tex(img, W, H, d, bg) {
    if (!img || !img.complete || !img.naturalWidth) return null; const c = document.createElement('canvas'); c.width = Math.round(W * d); c.height = Math.round(H * d); const g = c.getContext('2d'), r = W * d * .062;
    try { g.beginPath(); if (g.roundRect) g.roundRect(0, 0, c.width, c.height, r); else g.rect(0, 0, c.width, c.height); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return c; } catch (e) { return null; }
  }
  static outline(W, H) { const r = W * .064, o = []; for (const [x, y, a] of [[W / 2 - r, -H / 2 + r, -90], [W / 2 - r, H / 2 - r, 0], [-W / 2 + r, H / 2 - r, 90], [-W / 2 + r, -H / 2 + r, 180]]) for (let i = 0; i < 5; i++) { const q = (a + i * 22.5) * Math.PI / 180; o.push([x + r * Math.cos(q), y + r * Math.sin(q)]); } return o; } // the card's edge, with its round corners
  wake() { if (!this.raf && this.cv) this.raf = requestAnimationFrame(t => this.step(t)); }
  // where the card is folded: n points at the corner in your hand, everything past F along n is off the table
  fold() {
    if (this.end) return this.end; const [ax, ay] = this.A, vx = -this.cur[0], vy = -this.cur[1]; let len = Math.hypot(vx, vy); if (len < .5) return null; const n = [vx / len, vy / len], a = Math.hypot(ax, ay), into = (n[0] * ax + n[1] * ay) / a; if (into <= .02) return null; len *= Math.min(1, into / .35);
    const r = Math.min(this.W * .115, len / Math.PI), ext = Math.abs(n[0]) * this.W / 2 + Math.abs(n[1]) * this.H / 2, F = Math.max(-ext - Math.PI * r, n[0] * ax + n[1] * ay - (len + Math.PI * r) / 2); return { n, r, F, off: [0, 0], k: (ext - F) / (2 * ext) };
  }
  step(t) {
    this.raf = 0; const dt = Math.min(40, t - (this.tl || t - 16)); this.tl = t; const e = 1 - Math.exp(-dt / 38); this.z += (this.zTo - this.z) * (1 - Math.exp(-dt / 55));
    if (this.state === 'finish') { const q = Math.min(1, (t - this.f0) / this.fd), s = q < .5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2, A = this.fa, a = A.a0 + (A.a1 - A.a0) * Math.min(1, s * 1.25), n = [Math.cos(a), Math.sin(a)], r = A.r0 + (A.r1 - A.r0) * s; this.end = { n, r, F: A.F0 + (A.F1 - A.F0) * s, off: [Math.cos(A.a1) * A.d * s, Math.sin(A.a1) * A.d * s], k: 1 }; this.draw(); if (q >= 1) return this.finish(); return this.wake(); }
    for (let i = 0; i < 2; i++) this.cur[i] += (this.aim[i] - this.cur[i]) * e;
    const f = this.fold(), k = f ? f.k : 0; if (Math.abs(k - this.last) > .07) { PeelSnd.bend(Math.abs(k - this.last) * 5); if (this.touch && navigator.vibrate && k > this.last) try { navigator.vibrate(5); } catch (x) { /* no buzzer */ } this.last = k; } this.draw(f);
    if (this.state === 'hold' && k > .9) return this.turn(f);
    if (this.state === 'back' && Math.hypot(...this.cur) < .8) { this.cur = [0, 0]; this.zTo = 0; if (this.z < .04) return this.close(false); }
    if (this.state !== 'hold' || Math.hypot(this.aim[0] - this.cur[0], this.aim[1] - this.cur[1]) > .3 || Math.abs(this.zTo - this.z) > .004) this.wake();
  }
  // ---------- drawing ----------
  draw(f = this.fold()) {
    const { g, dpr: d, W, H } = this, z = 1 / this.m + (1 - 1 / this.m) * this.z, cx = this.c0[0] + (this.c1[0] - this.c0[0]) * this.z, cy = this.c0[1] + (this.c1[1] - this.c0[1]) * this.z; this.at = [cx, cy, z];
    this.cv.style.transform = `translate(${cx - this.cw / 2}px,${cy - this.ch / 2}px)`; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    const base = () => { g.setTransform(d * z, 0, 0, d * z, this.cv.width / 2, this.cv.height / 2); if (f) g.translate(f.off[0], f.off[1]); }, box = this.box || (this.box = PeelSheet.outline(W, H));
    const shade = (blur, y, a) => { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur * d * z; g.shadowOffsetY = y * d * z; };
    if (!f) { base(); g.save(); shade(20, 9, .5 * (.4 + .6 * this.z)); g.drawImage(this.back, -W / 2, -H / 2, W, H); g.restore(); return; }
    const { n, r, F } = f, at = p => p[0] * n[0] + p[1] * n[1], cut = (poly, v, keep) => { const o = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = (at(p) - v) * keep, b = (at(q) - v) * keep; if (a >= 0) o.push(p); if (a > 0 && b < 0 || a < 0 && b > 0) { const t = a / (a - b); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; }, path = P => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
    // a band of the sheet between s0 and s1 along n, laid from d0 to d1; under = you see the face
    const band = (s0, s1, d0, d1, under, dark, light, lap = 0) => { // lap = how far it runs on under the next band, so no seam shows
      const k = (d1 - d0) / (s1 - s0), a = d0 - k * s0, P = cut(cut(box, s0, 1), s1 + (lap ? Math.min(W, lap / Math.max(.02, Math.abs(k))) : 0), -1); if (P.length < 3) return; base(); g.save(); g.transform(1 + (k - 1) * n[0] * n[0], (k - 1) * n[0] * n[1], (k - 1) * n[0] * n[1], 1 + (k - 1) * n[1] * n[1], a * n[0], a * n[1]);
      path(P); g.clip(); g.save(); if (under) { g.scale(-1, 1); g.drawImage(this.face, -W / 2, -H / 2, W, H); } else g.drawImage(this.back, -W / 2, -H / 2, W, H); g.restore(); for (const [c, v] of [['20,10,0', dark], ['255,255,255', light]]) if (v && (v[0] > .004 || v[1] > .004)) { const q = g.createLinearGradient(n[0] * s0, n[1] * s0, n[0] * s1, n[1] * s1); q.addColorStop(0, `rgba(${c},${v[0]})`); q.addColorStop(1, `rgba(${c},${v[1]})`); g.fillStyle = q; path(P); g.fill(); } g.restore(); // shaded from one edge of the band to the other, so the roll is smooth
    };
    const flat = cut(box, F, -1), PI = Math.PI, far = W + H; if (flat.length > 2) { base(); g.save(); shade(20, 9, .5); path(flat); g.fillStyle = '#222'; g.fill(); g.restore(); band(-far, F + 1, -far, F + 1, false); }
    // the underside's shadow falls on the card and the felt, softer the higher the roll
    const flap = cut(box, F + PI * r, 1).map(p => { const s = at(p), q = 2 * F + PI * r - s - s; return [p[0] + n[0] * q, p[1] + n[1] * q]; }); if (flap.length > 2) { base(); g.save(); shade(10 + r * .9, 4 + r * .25, .5); path(flap); g.fillStyle = 'rgba(30,20,10,.9)'; g.fill(); g.restore(); }
    if (flat.length > 2 && r > 1) { base(); g.save(); path(flat); g.clip(); const q = g.createLinearGradient(n[0] * (F - r * 2.2), n[1] * (F - r * 2.2), n[0] * F, n[1] * F); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = q; path(flat); g.fill(); g.restore(); }
    const N = Math.max(6, Math.min(26, 2 * Math.round(r * PI / 3.4))), dk = (a, u) => u ? .42 * Math.sin(a) ** 2 + .05 * (1 - Math.min(1, (a - PI / 2) / (PI / 2))) : .34 * (a / (PI / 2)) ** 2, lt = (a, u) => u ? .22 * Math.max(0, Math.sin((a - PI / 2) * 2)) ** 3 : .16 * Math.sin(a * 2) ** 4;
    for (let i = 0; i < N; i++) { const a = PI * i / N, b = PI * (i + 1) / N, u = i >= N / 2; band(F + r * a, F + r * b, F + r * Math.sin(a), F + r * Math.sin(b), u, [dk(a, u), dk(b, u)], [lt(a, u), lt(b, u)], u ? 1.6 : Math.min(1.6, r * (1 - Math.sin(b)))); }
    band(F + PI * r, F + PI * r + far * 2, F, F - far * 2, true);
    if (flap.length > 2) { base(); g.save(); path(flap); g.clip(); const w = this.W * .5, q = g.createLinearGradient(n[0] * F, n[1] * F, n[0] * (F - w), n[1] * (F - w)); q.addColorStop(0, 'rgba(60,40,20,.2)'); q.addColorStop(.35, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; path(flap); g.fill(); g.restore(); }
  }
  // ---------- letting go ----------
  release(cancel) {
    if (this.state !== 'hold') return; const tap = this.moved < 7 && performance.now() - this.t0 < 450; if (this.plain || tap && !cancel) return this.close(!cancel && (tap || this.moved > 30), true); const f = this.fold(); if (!cancel && f && f.k > .5) return this.turn(f);
    this.state = 'back'; this.aim = [0, 0]; if (this.last > .1) PeelSnd.down(); this.wake();
  }
  turn(f) { // the rest of the way: the fold swings upright, runs off the far side, and the card lands face up where it was
    const a0 = Math.atan2(f.n[1], f.n[0]), a1 = f.n[0] >= 0 ? 0 : a0 >= 0 ? Math.PI : -Math.PI, r1 = Math.max(2, this.W * .03); this.fa = { a0, a1, F0: f.F, F1: -this.W / 2 - Math.PI * r1, r0: f.r, r1, d: this.W + Math.PI * r1 }; this.state = 'finish'; this.f0 = performance.now(); this.fd = 330 * Math.max(.5, settings.speed); this.end = null; PeelSnd.snap(); this.wake();
  }
  finish() { this.close(true); }
  drop() { this.gone = true; removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.up); removeEventListener('pointercancel', this.up); if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; if (this.cv) this.cv.remove(); this.el.style.visibility = ''; }
  close(turned, simple) { if (this.gone) return; const at = this.at; this.drop(); this.done(turned, turned && !simple && at ? { x: at[0] - this.c0[0], y: at[1] - this.c0[1], k: at[2] * this.m } : null); }
}

/* ---------- the table's side of it ---------- */
Object.assign(TableView.prototype, {
  canPeel() { return !!PEEL_GAMES[this.game]; },
  peeling() { return !!settings.peel && this.canPeel(); },
  myHand() { const u = this.us && this.us[this.seats.indexOf(this.me)]; return u && u.pid === this.me ? u : null; },
  downCards() { const u = this.myHand(), o = []; if (u && u.hid) u.hid.forEach((c, i) => { if (c != null) o.push(i); }); return o; }, // the cards you haven't turned yet
  hides(e) { return this.peeling() && e.to === 'seat' && this.seats[e.seat] === this.me && e.card != null; },
  // a card reaches a seat: yours goes face down and waits for you
  takeCard(u, i, card, el) {
    u.hole[i] = el; if (!(this.peeling() && u.pid === this.me && card != null)) { u.vals[i] = card; return; } (u.hid = u.hid || [])[i] = card; u.vals[i] = null;
    el.classList.add('peel'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Your card ${i + 1}, face down. Drag a corner to peel it, tap to flip it.`);
    el.addEventListener('pointerdown', ev => { if (ev.button > 0 || this.sheet || !u.hid || u.hid[i] == null || u.folded) return; ev.preventDefault(); ev.stopPropagation(); settings.peelTip = 2; this.sheet = new PeelSheet(el, ev, (turned, from) => { this.sheet = null; if (turned && !this.dead) this.turnCard(i, from); }); });
  },
  // turn one of your cards; `from` = it was peeled, so it only has to settle back into its place
  turnCard(i, from) {
    const u = this.myHand(); if (!u || !u.hid || u.hid[i] == null) return false; const el = u.hole[i], c = u.hid[i]; u.hid[i] = null; u.vals[i] = c; if (!el) return true; el.classList.remove('peel'); el.removeAttribute('role'); el.setAttribute('aria-label', 'Your card, face up');
    if (from) { const f = el.firstChild, r = el.getBoundingClientRect(), k = r.width / ((el._sc || 1) * CW) || 1, own = el._sc && el._sc !== 1 ? `scale(${el._sc})` : 'scale(1)'; f.style.transition = 'none'; f.classList.add('up'); void f.offsetWidth; el.animate([{ transform: `translate(${from.x / k}px,${from.y / k}px) scale(${(el._sc || 1) * from.k})`, zIndex: 60 }, { transform: own, zIndex: 60 }], { duration: 230 * settings.speed, easing: 'cubic-bezier(.3,.8,.3,1)' }); setTimeout(() => { f.style.transition = ''; }, 260); } else { flipUp(el); Snd.flip(); }
    if (this.game === 'djw' && E.djWild(c)) { PeelSnd.wild(); setTimeout(() => { if (!this.dead && el.isConnected) { floatTag(S.pt(el), 'WILD!', 'side'); this.wildGlow(u); } }, from ? 120 : 300); }
    this.updMyLabel(); if (!this.downCards().length) this.allTurned(); this.controls(); return true;
  },
  turnAll() { if (this.sheet) { const s = this.sheet; this.sheet = null; s.drop(); } this.downCards().forEach((i, n) => n ? setTimeout(() => { if (!this.dead) this.turnCard(i); }, n * 90 * settings.speed) : this.turnCard(i)); },
  allTurned() { const s = this.mySeat(); if (this.seats[s - 1] || this.seats[s + 1]) { clearTimeout(this._tuck); this._tuck = setTimeout(() => { if (this.dead) return; this.tucked = true; this.placeMine(); }, 900); } }, // with someone beside you the open hand moves back to your own place
  placeMine() { const u = this.myHand(), s = this.mySeat(); if (u) u.hole.forEach((el, k) => el && this.placeCard(el, 'seat', k, s)); },
  // your cards lie in a row of their own, side by side, so every corner can be reached. k = place in the row
  peelXY(seat, k) {
    const u = this.us[seat]; if (!u || u.pid !== this.me || !u.hid || u.folded || this.tucked) return null; const n = PEEL_GAMES[this.game], L = this.L(), g = this.geo(seat), P = S.orient === 'P', low = g.y - 114 * g.k - 6, top = P ? Math.max(L.title ? L.title[1] : 0, L.rule ? L.rule[1] : 0, L.board ? L.board[1] + CH / 2 : 0) + 12 : this.game === 'uth' ? L.board[1] + CH / 2 + 12 : L.dealer[1] + CH / 2 + 60; // clear of the board and the printed title
    const s = Math.min({ 2: 1.2, 3: 1.12, 5: 1, 7: .95 }[n] * Math.max(g.k, 1), ((P ? L.W - 24 : 700) / n - 6) / CW, Math.max(.7, (low - top) / CH)), gap = CW * s + 6, half = (n - 1) / 2 * gap + CW * s / 2 + (P ? 10 : 70), x = Math.max(half, Math.min(L.W - half, g.x));
    return { x: x + (k - (n - 1) / 2) * gap, y: low - CH * s / 2, sc: s, z: 30 + k };
  },
  // ---------- betting whenever you like ----------
  withFlip(list) { return this.downCards().length ? [{ k: 'flipall', label: 'Flip all', cls: 'a-clear', key: 'A' }, ...list] : list; },
  peelLine() { return this.downCards().length ? (settings.peelTip === 2 || innerWidth < 600 ? 'Peel or tap your cards, or bet now' : 'Drag a corner to peel a card, tap to flip it, or bet right now') : ''; },
  // online the seats before you decide first: choose your bet early and it goes in on your turn
  canEarly() { const u = this.myHand(), s = this.mySeat(); return this.peeling() && !!u && !u.folded && !u.play && !!u.hid && this.phase === 'turn' && !!this.turn && this.turn.pid !== this.me && this.turn.pid != null && this.turn.seat < s; },
  earlyGo() { this.did = null; const k = this.early; this.early = null; if (!k || !this.turn || !this.turn.acts || !this.turn.acts[k]) return false; this.press(k); return true; },
  // the buttons while it isn't your turn to bet but you still have cards to turn. true = handled
  peelControls(list) {
    const down = this.downCards().length, u = this.myHand(); if (!u || u.folded || !this.inRound()) return false;
    if (this.peelWait) { this.setActs([{ k: 'flipall', label: 'Flip all', cls: 'a-clear', key: 'A' }, { k: 'flip1', label: 'Flip', cls: 'a-dbl', key: 'Space', sub: `${down} left` }]); this.infoEl.innerHTML = `<b>Show your cards</b>${this.dLbl && this.dLbl.textContent ? esc(this.dLbl.textContent) + '. ' : ''}Peel them, or flip them`; this.tip(null); return true; }
    const early = this.canEarly() && list ? list() : []; if (!down && !early.length) return false;
    this.setActs(this.withFlip(early.map(a => Object.assign({}, a, { cls: a.cls, label: this.early === a.k ? a.label + ' ✓' : a.label })))); const did = this.did && this.did !== 'check'; this.infoEl.innerHTML = early.length ? (this.early ? '<b>Your bet is set</b>It goes in on your turn. Press again to take it back' : `<b>${esc(this.name(this.turn.pid))} is playing</b>${down ? 'Peel your cards, or bet right now' : 'You can choose your bet already'}`) : u.play || did ? '<b>Your bet is in</b>Peel now, or wait for the dealer' : `<b>${this.did ? 'Check' : 'Your cards'}</b>${this.did ? 'Peel them while the dealer deals' : 'Peel or tap them'}`; this.tip(null); return true;
  },
  pressAny(k) {
    if (k === 'flipall') return this.turnAll(); if (k === 'flip1') { const d = this.downCards(); if (d.length) this.turnCard(d[0]); return; }
    if (this.canPeel() && this.canEarly()) { this.early = this.early === k ? null : k; Snd.chip(1); this.controls(); return; }
    const mine = this.canPeel() && this.phase === 'turn' && this.turn && this.turn.pid === this.me, r = this.press(k); if (mine) { this.did = k; if (!this.dead && k !== 'fold') this.peelControls(); } return r;
  },
  peelKey(k) { if (!this.inRound() || !this.downCards().length || (k !== ' ' && k !== 'a')) return false; if (this.sheet) return true; this.pressAny(k === ' ' ? 'flip1' : 'flipall'); return true; },
  // ---------- the end of the hand ----------
  suspense() { const u = this.myHand(); return !!u && !u.folded && this.downCards().length > 0; }, // the dealer turns cards slower while yours are still down
  dealerPause(k, n) { return this.suspense() && k ? sleep(k === n - 1 ? 750 : 300) : null; }, // and holds the last one back a moment
  // Before your result is shown: wait until every card has been turned. The hand is already decided and saved (see `onMsg`).
  async peelBefore(e) {
    const u = this.us[e.seat]; if (!u || u.pid !== this.me || !u.hid || !this.downCards().length) return; if (e.folded) { this.turnAll(); await sleep(500); return; }
    this.peelWait = true; this.showMe(true); this.controls(); const t0 = Date.now(); while (!this.dead && this.downCards().length) { if (!this.solo && Date.now() - t0 > PEEL_WAIT) { this.turnAll(); await sleep(700); break; } await new Promise(r => setTimeout(r, 60)); }
    this.peelWait = false; this.showMe(false); this.setActs([]); this.infoEl.innerHTML = '<b>And the hand…</b>'; await sleep(650);
  },
  showMe(on) { const u = this.myHand(); if (u) u.hole.forEach(el => el && el.classList.toggle('show-me', on && el.classList.contains('peel'))); },
  peelReset() { clearTimeout(this._tuck); this.tucked = false; this.early = null; this.did = null; this.peelWait = false; if (this.sheet) { this.sheet.drop(); this.sheet = null; } },
  setPeel(on) {
    settings.peel = !!on; settings.peelTip = settings.peelTip || 1; save(); if (this.hudEl) this.hudEl.querySelectorAll('[data-k="peel"]').forEach(x => x.classList.toggle('on', settings.peel)); if (!on) this.turnAll(); if (!this.solo && this.canPeel()) this.act('peel', { on: settings.peel });
    toast(on ? (this.inRound() ? 'From the next hand your cards come face down, for you to peel.' : 'Your cards now come face down, for you to peel.') : 'Your cards are dealt face up again.', true); if (!this.dead) this.controls();
  },
});
