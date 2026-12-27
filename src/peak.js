/* =====================================================================
   Powder Peak Tycoon (2.1): the slot machine where you build a ski resort. The engine decides the whole spin up front
   (E.slotSpin → peakSpin / peakTrail); this file only plays it back. PeakView = the reels and the resort above them,
   PeakTrip = the trip up the mountain, PeakFX = one canvas for snow, sparks, steam and coins.
   ===================================================================== */
const PEAK_PATH = /*PEAKPATH*/[], PK_ST = (PEAK_PATH.length - 1) / E.SLOT_MACHINES.peak.path.length; // the trail in the picture from the start (0) to the summit, and how many of its points make one space
const PK_KEY = 'LHC', PK_NAME = ['Chairlift', 'Hot springs', 'Chalet'], PK_LC = 'lhc';
const PK_HINT = '3 maps or a finished building start a trip';
// What each building does on the trip, by stars (the numbers come from the engine)
const pkDoes = (b, s) => { const M = E.SLOT_MACHINES.peak; return b === 0 ? `Lifts you ${s + 1} spaces` : b === 1 ? `+${M.spring[s - 1]} roll${M.spring[s - 1] > 1 ? 's' : ''}${s === 2 ? ' and cash' : ''}` : `Pays ${Math.round(M.chalet[s - 1] * M.tscale * 20) / 20}× your bet`; };
const pkStarsHTML = s => `<i class="st3">${[1, 2, 3].map(i => `<svg viewBox="0 0 20 20" class="${i <= s ? 'on' : ''}"><path d="M10 1.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 15l-5.2 2.8 1-5.9L1.5 7.8l5.9-.8z"/></svg>`).join('')}</i>`;
const pkRM = () => document.documentElement.classList.contains('rm');

class PeakFX {
  constructor(cv, o = {}) {
    this.cv = cv; this.g = cv.getContext('2d'); this.o = o; this.p = []; this.fl = []; this.wind = 0; this.last = 0; this.on = true;
    if (!PeakFX.puff) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), r = g.createRadialGradient(48, 48, 2, 48, 48, 47); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(250,252,255,.72)'); r.addColorStop(.7, 'rgba(236,243,255,.24)'); r.addColorStop(1, 'rgba(236,243,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 96, 96); PeakFX.puff = c; }
    this.coin = new Image(); this.coin.src = ART['pk-coin'] || ART['sl-fire-P3'] || '';
    const step = t => { if (!this.on) return; requestAnimationFrame(step); if (document.hidden) { this.last = t; return; } if (this.o.idle && t - this.last < 30) return; const dt = Math.min(.05, (t - this.last) / 1000 || .016); this.last = t; this.draw(dt, t); }; requestAnimationFrame(step);
  }
  stop() { this.on = false; }
  draw(dt, t) {
    const cv = this.cv, g = this.g, W = cv.clientWidth, H = cv.clientHeight, d = Math.min(this.o.idle ? 1.5 : 2, devicePixelRatio || 1); if (!W) return; if (this.o.tick) this.o.tick(dt, t);
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); this.fl = []; }
    const N = pkRM() ? 0 : Math.round((this.o.snow || 0) * Math.min(1.6, W * H / 420000)); while (this.fl.length < N) this.fl.push({ x: Math.random() * W, y: Math.random() * H, z: .3 + Math.random() ** 2 * 1.3, p: Math.random() * 6.3 }); if (this.fl.length > N) this.fl.length = N;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#f2f7ff'; const w = this.wind * 420, A = this.o.air;
    if (this.o.rockets && !pkRM() && t > (this.nr || 0)) { this.nr = t + 1500 + Math.random() * 2600; this.firework(W * (.06 + Math.random() * .88), H * (.08 + Math.random() * .3), this.o.rockets[Math.floor(Math.random() * this.o.rockets.length)], 0, 34, 120 + H * .1); }
    if (A) { g.globalCompositeOperation = 'lighter'; for (const f of this.fl) { f.y -= (16 + 30 * f.z) * A.up * dt; f.x += Math.sin(t / 1300 + f.p) * 16 * dt; if (f.y < -6) { f.y = H + 5; f.x = Math.random() * W; } g.globalAlpha = (.25 + .5 * Math.abs(Math.sin(t / 700 + f.p))) * Math.min(1, .3 + f.z); g.fillStyle = A.c[Math.floor(f.p * 10) % A.c.length]; g.beginPath(); g.arc(f.x, f.y, .8 + f.z * 1.3, 0, 6.3); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    else for (const f of this.fl) { f.y += ((14 + 34 * f.z) + Math.abs(w) * .4 - (this.camDy || 0)) * dt; f.x += (Math.sin(t / 1700 + f.p) * 10 - 12 * f.z + w * f.z) * dt; if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; } if (f.y < -9) { f.y = H + 4; f.x = Math.random() * W; } if (f.x < -5) f.x = W + 4; if (f.x > W + 6) f.x = -4; g.globalAlpha = .22 + .5 * Math.min(1, f.z); g.beginPath(); g.arc(f.x, f.y, .7 + f.z * 1.25, 0, 6.3); g.fill(); }
    const keep = []; for (const p of this.p) { p.t += dt; if (p.t < 0) { keep.push(p); continue; } if (p.t >= p.max) continue; keep.push(p); const k = p.t / p.max; p.vx *= Math.pow(p.drag || 1, dt * 60); p.vy = p.vy * Math.pow(p.drag || 1, dt * 60) + (p.gv || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'puff') { const r = p.r * (1 + (p.gr || 1) * k); g.globalCompositeOperation = 'source-over'; g.globalAlpha = p.a * (k < .12 ? k / .12 : 1 - (k - .12) / .88); g.drawImage(PeakFX.puff, p.x - r, p.y - r, r * 2, r * 2); }
      else if (p.k === 'spark') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k * k; g.strokeStyle = p.c; g.lineWidth = p.r * (1 - k * .5); g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .045, p.y - p.vy * .045); g.stroke(); }
      else if (p.k === 'coin' && this.coin.complete && this.coin.naturalWidth) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = k > .8 ? (1 - k) / .2 : 1; const sx = Math.cos(p.rot + p.t * p.vr); g.save(); g.translate(p.x, p.y); g.rotate(p.tilt); g.scale(Math.max(.12, Math.abs(sx)), 1); g.drawImage(this.coin, -p.r, -p.r, p.r * 2, p.r * 2); g.restore(); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.p = keep;
  }
  add(o) { if (this.p.length < 700) this.p.push(Object.assign({ t: -(o.delay || 0), vx: 0, vy: 0, a: 1 }, o)); }
  puffs(x, y, n = 10, sp = 90, r = 16, a = .8) { if (pkRM()) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, v = sp * (.3 + Math.random()); this.add({ k: 'puff', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * .6 - sp * .25, r: r * (.6 + Math.random() * .8), gr: 1.4, max: .5 + Math.random() * .6, a, drag: .94 }); } }
  sparks(x, y, n = 18, c = ['#ffe9a8', '#ffc53a'], sp = 260, max = .8) { if (pkRM()) return; for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, v = sp * (.3 + Math.random() * .9); this.add({ k: 'spark', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, r: 1.4 + Math.random() * 1.6, c: c[i % c.length], max: max * (.6 + Math.random() * .6), drag: .95, gv: 160 }); } }
  firework(x, y, col, delay = 0, n = 46, sp = 300) { if (pkRM()) return; for (let i = 0; i < n; i++) { const an = i / n * 6.283 + Math.random() * .1, v = sp * (i % 3 ? 1 : .6) * (.9 + Math.random() * .2); this.add({ k: 'spark', delay, x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, r: 2.2, c: i % 5 ? col : '#ffffff', max: 1.1 + Math.random() * .5, drag: .955, gv: 90 }); } }
  coins(x, y, n = 10, r = 11, up = 360) { if (pkRM()) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) this.add({ k: 'coin', x: x + (Math.random() - .5) * 20, y, vx: (Math.random() - .5) * 230, vy: -up * (.6 + Math.random() * .6), gv: 900, r: r * (.8 + Math.random() * .4), rot: Math.random() * 6, vr: 8 + Math.random() * 10, tilt: (Math.random() - .5) * .8, max: .9 + Math.random() * .35, delay: i * .022 }); }
  steam(x, y, n = 12, r = 18) { for (let i = 0; i < n; i++) this.add({ k: 'puff', x: x + (Math.random() - .5) * r * 3, y: y + (Math.random() - .5) * r, vx: (Math.random() - .5) * 24, vy: -40 - Math.random() * 50, r: r * (.7 + Math.random() * .6), gr: 1.8, max: 1 + Math.random() * .8, a: .5, delay: i * .05 }); }
}

// Sounds, made live like the rest of the casino's
const PkSnd = {
  engine(ms) { const n = Math.ceil(ms / 95); for (let i = 0; i < n; i++) { Snd.tone(i * .095, 62 + (i % 2) * 7, { dur: .13, gain: .05, type: 'triangle', attack: .01 }); Snd.burst(i * .095, { f0: 260, q: .7, dur: .07, gain: .045 }); } },
  build() { [0, .13, .26].forEach(t => { Snd.burst(t, { f0: 1500, f1: 700, q: 2.2, dur: .06, gain: .2 }); Snd.burst(t, { f0: 320, q: 1, dur: .07, gain: .16 }); }); [523, 659, 784, 1047].forEach((f, i) => Snd.tone(.38 + i * .07, f, { dur: .5, gain: .035 })); },
  paper() { Snd.burst(0, { f0: 3200, f1: 1800, q: .8, dur: .16, gain: .07, attack: .02 }); },
  put(k) { Snd.tone(0, 620 + k * 90, { dur: .22, gain: .05 }); Snd.burst(0, { f0: 2600, q: 4, dur: .04, gain: .08 }); },
  wind(ms = 900) { Snd.burst(0, { f0: 380, f1: 1100, q: .5, dur: ms / 1000, gain: .11, attack: ms / 2600 }); },
  die() { [0, .2, .34, .43, .49].forEach((t, i) => { Snd.burst(t + .12, { f0: 1500 - i * 90, q: 3, dur: .045, gain: .2 - i * .03 }); Snd.burst(t + .12, { f0: 420, q: 1, dur: .05, gain: .1 }); }); },
  step(i) { const S7 = [392, 440, 494, 523, 587, 659, 698, 784, 880, 988, 1047]; Snd.tone(0, S7[Math.min(i, S7.length - 1)], { dur: .16, gain: .04, type: 'triangle' }); },
  lift() { for (let i = 0; i < 9; i++) Snd.tone(i * .07, 330 * Math.pow(1.09, i), { dur: .16, gain: .028, type: 'triangle' }); },
  bubbles() { for (let i = 0; i < 9; i++) Snd.tone(i * .06 + Math.random() * .03, 500 + Math.random() * 700, { dur: .08, gain: .03 }); },
  boom(at = 0) { Snd.burst(at, { f0: 240, f1: 70, q: .6, dur: .55, gain: .22 }); Snd.burst(at + .06, { f0: 3600, f1: 1600, q: .7, dur: .7, gain: .05, attack: .05 }); },
  slide() { Snd.burst(0, { f0: 120, f1: 60, q: .5, dur: 1.9, gain: .34, attack: .35 }); Snd.burst(.1, { f0: 700, f1: 240, q: .4, dur: 1.7, gain: .16, attack: .4 }); },
  floor(i) { const f = [392, 523, 659, 1047][i]; [1, 1.25, 1.5, 2].forEach((k, n) => Snd.tone(n * .05, f * k, { dur: .9, gain: .032 })); },
  flick() { Snd.burst(0, { f0: 5200, q: 5, dur: .03, gain: .05 }); },
};

class PeakView extends SlotView {
  mount() {
    super.mount();
    for (const n of ['pk-catg', 'pk-trail-day', 'pk-trail-night', 'pk-lodge-off', 'pk-lodge-on', 'pk-car', 'pk-gold', ...Object.keys(ART).filter(k => /^pk-(b|pad)-/.test(k))]) if (ART[n]) { const i = new Image(); i.src = ART[n]; (this.pre = this.pre || []).push(i); } // ready before the first trip
    this.msg(PK_HINT, '');
  }
  backHTML() { return `<div class="pkbg"><i class="d"></i><i class="n"></i></div><canvas class="bgsnow" aria-hidden="true"></canvas>`; }
  backFx() { return { snow: 60, idle: true }; }
  extraHTML() { return `<div class="resort" aria-label="Your resort">${[0, 1, 2].map(b => `<button type="button" class="bld b-${PK_LC[b]}" data-k="bld${b}"><span class="bim"><img class="gh" src="${ART['pk-b-' + PK_KEY[b] + '3']}" alt="" draggable="false"><img class="re" src="${ART['pk-b-' + PK_KEY[b] + '3']}" alt="" draggable="false"></span><span class="bnm">${PK_NAME[b]}</span><span class="brw"><i class="bbar"><s></s></i></span></button>`).join('')}</div>`; }
  // On a phone's side and on a computer the resort stands beside the reels, so the reels get all of the height.
  fit() {
    super.fit(); const el = this.el; if (!el) return; const vw = innerWidth, vh = innerHeight, set = (c, side) => { el.style.setProperty('--c', c.toFixed(1) + 'px'); el.style.setProperty('--ch', c.toFixed(1) + 'px'); if (side) el.style.setProperty('--side', side + 'px'); };
    if (el.classList.contains('cabl')) return; // a computer: the shared cabinet, with the resort in the panel on the left
    if (el.classList.contains('wide')) { const side = Math.max(138, Math.min(230, vw * .168)); set(Math.max(40, Math.min((vw - 2 * side - 58) / 6.75, (vh - 78) / 3.5, 200)), side); }
    else { // upright: everything between the top bar and the buttons, with the name left out on very short screens
      const short = vh < 620, k = short ? 3.4 : 3.83, c = Math.max(40, Math.min((vw - 14) / 5.2, 150, (vh - 162) / (k + 2.85))); el.classList.toggle('short', short); set(c); el.style.setProperty('--ch', Math.max(c * .95, Math.min(c * 1.32, (vh - 162 - k * c) / 3)).toFixed(1) + 'px'); }
  }
  destroy() { super.destroy(); if (this.tripUI) this.tripUI.end(); }
  press(k, b) {
    if (this.tripUI) { if (k === 'spin') this.tripUI.tap(); return; }
if (/^bld/.test(k || '')) { const i = +k[3]; return toast(`${PK_NAME[i]}: any blueprint can finish it and start a trip, where it ${['lifts you 4 spaces', 'gives 2 extra rolls', 'pays its top prize'][i]}. How finished it looks is just for show.`, true); }
    return super.press(k, b);
  }
  // ---------- the resort above the reels: a blueprint ghost that fills with the real building (only for show) ----------
  renderPots(full) {
    if (!this.el || !this.el.querySelector('.resort')) return; if (!this.vis) this.sitMeters(3);
    this.el.querySelectorAll('.bld').forEach((el, b) => { const f = full && full.includes(b) ? 1 : this.vis[b]; el.style.setProperty('--f', f.toFixed(3)); el.querySelector('.bbar s').style.width = f * 100 + '%'; el.classList.toggle('hot', f >= .76); });
    this.el.style.setProperty('--dusk', Math.min(1, (this.vis[0] + this.vis[1] + this.vis[2]) / 2.5).toFixed(3)); // the sun sets as the resort fills up
  }
  cellHTML(sym, orb, mult) {
    const s = orb ? 'O' + PK_LC[orb.b] : sym === 'O' ? 'O' + PK_LC[Math.floor(Math.random() * 3)] : sym;
    return `<div class="cell y-${s[0] === 'O' ? 'O' : s}${orb ? ' orb' : ''}${sym === 'W' ? ' wild' : ''}${sym === 'S' ? ' scat' : ''}"><img src="${SL_ART('peak', s)}" alt="" draggable="false"></div>`;
  }
  orbSound() { PkSnd.paper(); }
  // ---------- playback ----------
  async play(res) {
    await this.spinReels(res.plow ? Object.assign({}, res, { grid: res.gridBefore }) : res, false); this.lastOrbs = res.orbs;
    if (res.plow) for (let i = 0; i < res.plow.length && !this.dead; i++) await this.plough(res.plow[i], i, res.plow.length);
    const bp = this.blueprints(res); await this.showWins(res, res.lineMult, !res.trail); await bp;
    if (res.trail) await this.trip(res);
    this.hurry = false; const tot = res.win;
    if (tot > 0) { this.msg(res.trail ? 'Total win' : 'Win', money(tot)); this.setWin(tot); if (res.mult >= 15 && !res.trail) await this.bigWin(tot, res.mult); }
    else this.msg(this.auto ? 'Auto play' : PK_HINT, '');
  }
  // The snowcat drives across a row and leaves wilds behind it; now and then it comes back for a second, or all three.
  async plough({ y, cells }, i, n) {
    const W = this.reelsEl.clientWidth, c = W / 5, ch = this.reelsEl.clientHeight / 3, cw = c * 1.75, pad = this.reelsEl.offsetLeft, k = this.pace * (this.hurry ? .3 : 1);
    const cat = h('img', 'plcat'); cat.src = ART['pk-cat']; cat.style.cssText = `width:${cw}px;left:${pad - cw}px;top:${this.reelsEl.offsetTop + ch * (y + .5) - cw * .47}px`; this.fxEl.appendChild(cat);
    const cv = h('canvas', 'plfx'); this.fxEl.insertBefore(cv, cat); const fx = new PeakFX(cv); this.msg(['Snowcat! Fresh wilds', 'Another row!', 'All three rows!'][i], ''); const T = (i ? 1150 : 1500) * k; PkSnd.engine(T); this.el.classList.add('rumble');
    const an = cat.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${W + cw * 1.6}px)` }], { duration: T, easing: 'cubic-bezier(.35,.1,.6,.95)', fill: 'forwards' }), els = this.cells(), left = new Set(cells), t0 = performance.now(); let lp = 0;
    await new Promise(done => { const f = now => { if (this.dead) return done(); const x = cat.getBoundingClientRect(), r0 = this.reelsEl.getBoundingClientRect(), nose = x.left + x.width * .8 - r0.left; if (now - lp > 45) { lp = now; fx.puffs(pad + nose - cw * .1, this.reelsEl.offsetTop + ch * (y + .82), 3, 110, c * .13); }
      for (const q of [...left]) if (nose > (Math.floor(q / 3) + .75) * c) { left.delete(q); const el = els[q]; if (el) { const n = h('div', ''); n.innerHTML = this.cellHTML('W'); const w = n.firstChild; w.classList.add('fresh'); el.replaceWith(w); els[q] = w; fx.puffs(pad + (Math.floor(q / 3) + .5) * c, this.reelsEl.offsetTop + ch * (y + .5), 9, 150, c * .2); PkSnd.put(5 - left.size); } }
      if (now - t0 < T) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    this.el.classList.remove('rumble'); an.cancel(); cat.remove(); await this.wait(i < n - 1 ? 60 : 350); setTimeout(() => { fx.stop(); cv.remove(); }, 600);
  }
  // Every blueprint flies from its reel into its building; when the engine says so, one of them finishes it.
  async blueprints(res) {
    const list = res.orbs.map((o, k) => [o, k]).filter(([o]) => o); if (!list.length) return; const host = this.el.getBoundingClientRect(), els = this.cells(); let n = 0;
    await this.wait(120);
    await Promise.all(list.map(async ([o, k], i) => {
      await this.wait(i * 170); if (this.dead) return; const cell = els[k], b = this.el.querySelectorAll('.bld')[o.b]; if (!cell || !b) return; const a = cell.getBoundingClientRect(), z = b.querySelector('.bim').getBoundingClientRect(), w = a.width * .92, f = h('img', 'bpfly'); f.src = SL_ART('peak', 'O' + PK_LC[o.b]);
      const x0 = a.left - host.left + (a.width - w) / 2, y0 = a.top - host.top, x1 = z.left - host.left + z.width / 2 - w / 2, y1 = z.top - host.top + z.height / 2 - w / 2; f.style.width = w + 'px'; this.el.appendChild(f); cell.classList.add('sent'); PkSnd.paper();
      const mx = (x0 + x1) / 2 + (x1 > x0 ? -1 : 1) * a.width * .5, T = 620 * this.pace * (this.hurry ? .3 : 1), pt = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * (Math.min(y0, y1) - a.height * .1) + t * t * y1], fr = []; for (let q = 0; q <= 8; q++) { const t = q / 8, [x, y] = pt(t); fr.push({ transform: `translate(${x}px,${y}px) scale(${t < .3 ? 1 + t * .9 : 1.27 - (t - .3) * 1.35}) rotate(${Math.sin(t * 3.14) * (x1 > x0 ? 14 : -14)}deg)`, opacity: t > .92 ? .4 : 1 }); }
      await f.animate(fr, { duration: T, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' }).finished.catch(() => 0); f.remove(); if (this.dead) return;
PkSnd.put(n++); this.addMeter(o.b, 1 + (o.done ? 2 : 0)); this.renderPots(); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
    }));
    for (const [o] of list) if (o.done) await this.finished(o.b);
  }
  async finished(b) { // builders' dust, then the finished building pops up
    const el = this.el.querySelectorAll('.bld')[b]; await this.wait(250); PkSnd.build(); el.classList.add('build'); this.renderPots([b]); await this.wait(620); if (this.dead) return;
    el.classList.remove('build'); el.classList.add('built'); const r = el.getBoundingClientRect(), o = this.el.getBoundingClientRect(); this.bgFx.sparks(r.left - o.left + r.width / 2, r.top - o.top + r.height * .3, 50, ['#ffffff', '#ffd66e'], 380, 1);
    const tag = h('div', 'btag', `<b>${PK_NAME[b]} ${pkStarsHTML(3)}</b><span>Finished! ${pkDoes(b, 3)}</span>`); el.appendChild(tag); await this.wait(1500); tag.classList.add('out'); setTimeout(() => { tag.remove(); el.classList.remove('built'); }, 350);
  }
  async trip(res) {
    const T = res.trail; this.calm(); this.cells().forEach((c, k) => c.classList.toggle('hit', !T.opening && res.grid[k] === 'S')); this.reelsEl.classList.add('show'); Snd.jackpot(false);
    if (T.opening) this.el.querySelectorAll('.bld').forEach((el, b) => { if (T.opening.includes(b)) el.classList.add('win'); }); await this.wait(800); if (T.gold) await this.opening('GOLDEN TRIP', `A golden snowcat: every prize starts at ×${T.gold}`, 'pk-catg', 3200); else await this.opening(T.opening ? 'GRAND OPENING' : 'MOUNTAIN TRIP', T.opening ? `Your ${T.opening.map(b => PK_NAME[b].toLowerCase()).join(' and ')} ${T.opening.length > 1 || T.opening[0] === 1 ? 'are' : 'is'} open: up the mountain!` : '3 trail maps: your snowcat heads for the summit', T.opening ? 'P1' : 'S', 2200); this.reelsEl.classList.remove('show'); this.el.querySelectorAll('.bld').forEach(b => b.classList.remove('win'));
    const ui = this.tripUI = new PeakTrip(this, res); try { await ui.run(); } finally { this.tripUI = null; ui.end(); }
    this.cells().forEach(c => c.classList.remove('hit')); this.paid = m2(this.paid + m2(T.mult * this.bet)); if (T.opening) T.opening.forEach(b => this.resetMeter(b)); this.renderPots();
  }
}

// ---------- the trip up the mountain ----------
class PeakTrip {
  constructor(V, res) {
    this.V = V; this.T = res.trail; this.B = res.bet; this.win = 0; this.x = res.trail.gold || 1; this.i = 0; this.dead = false; this.cam = { x: .5, y: .1, z: 1 }; this.follow = false; this.foot = 0;
    const el = this.el = h('div', 'trip'), P = V.M.path, T = this.T, pos = k => this.at(k * PK_ST);
    const KIND = { $: 'cash', L: 'lift', H: 'spring', C: 'chalet', F: 'fest', A: 'slide', P: 'peak' }, BI = { L: 0, H: 1, C: 2 };
    // each building stands beside its own space, wherever it keeps clear of the other spaces and buildings
    const spots = [...P].map((c, n) => pos(n + 1)), taken = [], spot = (k, x, y) => { let best = null; for (const [dx, dy] of [[-.092, -.01], [.092, -.01], [0, -.03], [-.05, -.028], [.05, -.028], [-.075, .012], [.075, .012]]) { const bx = x + dx, by = y + dy, far = Math.min(...spots.map(([a, b], n) => n + 1 === k ? 9 : Math.hypot(a - bx, (b - by + .012) * 2.3)), ...taken.map(([a, b]) => Math.hypot(a - bx, (b - by) * 1.7) * .8), 9); if (!best || far > best[2]) best = [bx, by, far]; } taken.push(best); return best; };
    let pads = '', bl = ''; for (let k = 1; k <= P.length; k++) { const c = P[k - 1], [x, y] = pos(k); if (c === 'P') continue; const lab = c === '$' ? `<b class="pv">${slShort(T.cash[k] * this.B * this.x)}</b>` : '';
      pads += `<div class="tp k-${KIND[c]}" data-k="${k}" style="left:${x * 100}%;top:${y * 100}%;z-index:${Math.round(y * 1000)}"><img src="${ART['pk-pad-' + KIND[c]]}" alt="">${lab}</div>`;
      if (c in BI) { const b = BI[c], s = T.stars[b], [bx, by] = spot(k, x, y), sign = b === 0 ? `▲ ${s + 1}` : b === 1 ? `+${V.M.spring[s - 1]} roll${V.M.spring[s - 1] > 1 ? 's' : ''}` : slShort(T.chalet * this.B * this.x); bl += `<div class="tb3 k-${KIND[c]}" data-b="${k}" style="left:${bx * 100}%;top:${by * 100}%;z-index:${Math.round(by * 1000)}"><img src="${ART[`pk-b-${c}${s}`]}" alt=""><em>${sign}</em></div>`; }
      else if (c === 'F') { const side = x < .5 ? -1 : 1; pads = pads.replace(/$/, `<div class="tsg" style="left:${(x + side * .002) * 100}%;top:${(y - .02) * 100}%;z-index:${Math.round(y * 1000) + 1}">×2</div>`); } }
    const [px, py] = pos(P.length), mt = SlotMeters.get('peak'), pk = T.peak, val = { mini: E.SLOT_FIXED.mini, minor: E.SLOT_FIXED.minor, major: mt.major, grand: mt.grand }; if (pk) val[pk.j] = pk.amt; this.val = val;
    el.innerHTML = `<div class="t-sky"><i class="n"></i></div><div class="t-cam"><img class="t-day" src="${ART['pk-trail-day']}" alt=""><img class="t-nt" src="${ART['pk-trail-night']}" alt=""><svg class="t-rt" viewBox="0 0 2000 3200" preserveAspectRatio="none" aria-hidden="true">${['a', 'b', 'c'].map(c => `<path class="${c}" pathLength="1000" d="M${PEAK_PATH.map(q => (q[0] * 2000).toFixed(0) + ' ' + (q[1] * 3200).toFixed(0)).join('L')}"/>`).join('')}</svg>
      <div class="tp k-peak" data-k="${P.length}" style="left:${px * 100}%;top:${py * 100}%;z-index:${Math.round(py * 1000)}"><img src="${ART['pk-pad-peak']}" alt=""></div>
      <div class="t-lodge" style="left:${px * 100}%;top:${(py - .012) * 100}%;z-index:${Math.round(py * 1000) - 4}"><img src="${ART['pk-lodge-off']}" alt=""><img class="on" src="${ART['pk-lodge-on']}" alt=""><div class="t-jp">${['grand', 'major', 'minor', 'mini'].map(j => `<div class="j-${j}" data-j="${j}"><span>${SL_JPNAME[j]}</span><b>${money(m2(val[j] * this.B))}</b></div>`).join('')}</div></div>
      ${bl}${pads}<div class="t-cat${T.gold ? ' au' : ''}"><i class="sh"></i><img src="${T.gold && ART['pk-catg'] || ART['pk-cat']}" alt=""></div><div class="t-car"><img src="${ART['pk-car']}" alt=""></div></div>
      <canvas class="t-fx"></canvas><div class="t-die die3">${dieHTML()}</div>
      <div class="t-top"><div class="t-win"><span>Trip win</span><b>${money(0)}</b></div></div><div class="t-msg"><b></b><span></span></div>
      <div class="t-foot"><div class="t-n"><span>Rolls left</span><b class="rl">${T.rolls}</b></div><div class="t-mx${T.gold ? ' on' : ''}"><span>Prizes</span><b>×${this.x}</b></div><div class="t-n"><span>To the summit</span><b class="ts">${P.length}</b></div></div><button type="button" class="bonusgo t-roll">ROLL</button><button type="button" class="t-fast">Speed up</button><div class="t-wipe"></div>`;
    V.el.appendChild(el); const q = s => el.querySelector(s); this.camEl = q('.t-cam'); this.catEl = q('.t-cat'); this.carEl = q('.t-car'); this.dieEl = q('.t-die'); this.msgEl = q('.t-msg'); this.wipe = q('.t-wipe');
    el.onclick = e => { e.stopPropagation(); this.tap(); }; q('.t-fast').onclick = e => { e.stopPropagation(); V.hurry = !V.hurry; e.currentTarget.classList.toggle('on', V.hurry); if (V.hurry && !el.classList.contains('turn')) this.tap(); };
    this.fit(); this.rz = () => { this.fit(); this.setCat(this.i); }; addEventListener('resize', this.rz); this.fx = new PeakFX(q('.t-fx'), { snow: 90, tick: dt => this.tick(dt) }); this.setCat(0);
  }
  end() { if (this.dead) return; this.dead = true; removeEventListener('resize', this.rz); this.fx.stop(); this.el.remove(); if (this.go) this.go(); }
  get k() { return this.V.pace * (this.V.hurry ? .22 : 1); }
  wait(ms) { return new Promise(r => setTimeout(r, ms * this.k)); }
  // ---------- camera: x, y are places in the picture (0-1), z a zoom ----------
  fit() { const W = this.V.el.clientWidth, H = this.V.el.clientHeight, land = W > H; this.W = W; this.H = H; this.s = land ? Math.max(W / 2000, H / 1000) : Math.max(W / 930, H / 2100); this.bw = 2000 * this.s; this.bh = 3200 * this.s; this.camEl.style.width = this.bw + 'px'; this.camEl.style.height = this.bh + 'px'; this.el.style.setProperty('--u', (this.s * 100).toFixed(2) + 'px'); this.fy = land ? .56 : .55; this.foot = land && H < 560 ? 70 : 108 * (parseFloat(this.V.el.style.getPropertyValue('--hz')) || 1); this.el.classList.toggle('land', land); this.el.classList.toggle('low', land && H < 560); this.apply(); }
  apply() { const c = this.cam, z = Math.max(c.z, this.W / this.bw), W = this.W, H = this.H, w = this.bw * z, hh = this.bh * z; let tx = W / 2 - c.x * w, ty = H * this.fy - c.y * hh; tx = Math.min(0, Math.max(W - w, tx)); if (w < W) tx = (W - w) / 2; ty = Math.max(H - hh - this.foot, ty); this.tx = tx + (this.sx || 0); this.ty = ty + (this.sy || 0); this.camEl.style.transform = `translate3d(${this.tx.toFixed(2)}px,${this.ty.toFixed(2)}px,0) scale(${z.toFixed(4)})`; }
  scr(x, y) { const z = Math.max(this.cam.z, this.W / this.bw); return [this.tx + x * this.bw * z, this.ty + y * this.bh * z]; }
  tick(dt) { if (this.dead) return; if (this.follow) { const [x, y] = this.at(this.i), f = 1 - Math.pow(.02, dt), c = this.cam, oy = c.y; c.x += (.5 + (x - .5) * .8 - c.x) * f; c.y += (y - .012 - c.y) * f; c.z += (1 - c.z) * f; this.fx.camDy = (c.y - oy) * this.bh / Math.max(dt, .001) * .5; } if (this.shake > 0) { this.shake -= dt; const a = Math.min(1, this.shake) * 9; this.sx = (Math.random() - .5) * a; this.sy = (Math.random() - .5) * a; } else this.sx = this.sy = 0; this.apply(); }
  look(x, y, z, ms) { this.follow = false; const a = { ...this.cam }, t0 = performance.now(), T = Math.max(1, ms * this.k); return new Promise(done => { const f = now => { if (this.dead) return done(); const t = Math.min(1, (now - t0) / T), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; this.cam.x = a.x + (x - a.x) * e; this.cam.y = a.y + (y - a.y) * e; this.cam.z = a.z + (z - a.z) * e; if (t < 1) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); }); }
  at(i) { const a = Math.max(0, Math.min(PEAK_PATH.length - 1.001, i)), n = Math.floor(a), f = a - n, p = PEAK_PATH[n], q = PEAK_PATH[n + 1]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; }
  setCat(i, hop = 0, rot = 0) { this.i = i; const [x, y] = this.at(i), [x2] = this.at(i + 1.5), [x0] = this.at(i - 1.5); const dir = x2 - x0; if (Math.abs(dir) > .0012 && !this.holdDir) this.dir = dir > 0 ? 1 : -1; const c = this.catEl; c.style.transform = `translate3d(${(x * this.bw).toFixed(1)}px,${(y * this.bh).toFixed(1)}px,0) translate(-50%,-72%)`; const zi = Math.round(y * 1000) + 3; if (zi !== this.zi) c.style.zIndex = this.zi = zi; c.style.setProperty('--hop', (-hop).toFixed(3)); c.style.setProperty('--d', this.dir || -1); c.style.setProperty('--r', rot.toFixed(1) + 'deg'); }
  say(a, b = '', cls = '') { const m = this.msgEl; m.className = 't-msg ' + cls; m.children[0].innerHTML = a; m.children[1].innerHTML = b; void m.offsetWidth; m.classList.add('in'); }
  tap() { if (this.go) { const g = this.go; this.go = null; g(); } }
  // every roll is yours: ROLL, the space bar or a tap on the mountain
  yourRoll() { if (this.V.leaving || this.dead) return Promise.resolve(); return new Promise(r => { this.el.classList.add('turn'); this.go = () => { this.go = null; this.el.classList.remove('turn'); r(); }; }); }
  // the total stays up for a moment; a tap moves on sooner
  ask(ms, auto = 500) { return new Promise(r => { let t; const f = () => { clearTimeout(t); this.go = null; r(); }; this.go = f; t = setTimeout(f, this.V.hurry ? 90 : this.V.auto ? auto * this.k : ms); }); }
  async add(v, from) { // a prize: coins jump out of the snow, the number flies to the win meter and the meter counts up
    const amt = v * this.B, el = this.el.querySelector('.t-win b'), [sx, sy] = from || this.scr(...this.at(this.i)), big = v >= 5; this.fx.coins(sx, sy, big ? 22 : 9, Math.max(8, this.s * 26), big ? 520 : 380); if (big) this.fx.sparks(sx, sy, 26); Snd.chip(big ? 4 : 2); if (v >= 2) Snd.win();
    const f = h('div', 't-fly' + (big ? ' big' : ''), '+' + money(m2(amt))); this.el.appendChild(f); const r = el.getBoundingClientRect(), h0 = this.V.el.getBoundingClientRect(), x1 = r.left - h0.left + r.width / 2, y1 = r.top - h0.top + r.height / 2;
    f.animate([{ transform: `translate(${sx}px,${sy - 20}px) translate(-50%,-50%) scale(.3)`, opacity: 0 }, { transform: `translate(${sx}px,${sy - 70 * this.s * 2}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: .22, easing: 'ease-out' }, { transform: `translate(${sx}px,${sy - 78 * this.s * 2}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: .62, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: `translate(${x1}px,${y1}px) translate(-50%,-50%) scale(.5)`, opacity: .5 }], { duration: 1150 * this.k, fill: 'both' }).finished.then(() => f.remove(), () => f.remove());
    await this.wait(big ? 1050 : 820); if (this.dead) return; const a = this.win, b = this.win = a + amt, t0 = performance.now(), T = (big ? 650 : 300) * this.k; el.parentNode.classList.remove('pop'); void el.offsetWidth; el.parentNode.classList.add('pop');
    await new Promise(done => { const s = now => { if (this.dead) return done(); const t = Math.min(1, (now - t0) / T); el.textContent = money(m2(a + (b - a) * t)); if (t < 1) requestAnimationFrame(s); else done(); }; requestAnimationFrame(s); });
  }
  num(sel, v) { const b = this.el.querySelector(sel); if (!b || b.textContent === String(v)) return; b.textContent = v; b.classList.remove('tick'); void b.offsetWidth; b.classList.add('tick'); }

  async run() {
    const V = this.V, T = this.T, el = this.el, P = V.M.path, end = P.length, cab = V.el.querySelector('.cab'), top = PEAK_PATH[PEAK_PATH.length - 1];
    // the reels fold away into a flurry of snow and the mountain appears behind them
    PkSnd.wind(1100); el.classList.add('pre'); cab.animate([{ transform: 'perspective(900px) rotateX(0) scale(1)', opacity: 1 }, { transform: 'perspective(900px) translateY(-4%) rotateX(68deg) scale(.72)', opacity: 0 }], { duration: 620 * this.k, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' });
    this.wipe.animate([{ opacity: 0 }, { opacity: 1, offset: .45 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 1500 * this.k, fill: 'both' }); await this.wait(720); if (this.dead) return; el.classList.remove('pre'); V.el.classList.add('intrip'); cab.getAnimations().forEach(a => a.cancel());
    this.cam = { x: .5, y: top[1] - .03, z: .84 }; this.apply(); this.say('The Grand Lodge', 'Reach the summit: a jackpot, and your whole trip multiplied', 'hi'); await this.wait(1700);
    const st = PEAK_PATH[0]; this.catEl.classList.add('gone'); const pan = this.look(st[0] * .6 + .2, st[1] - .03, .9, 2700); await this.wait(900); this.say('Your resort pays all the way up', '', 'hi'); await pan; if (this.dead) return;
    this.dir = -1; this.holdDir = false; this.setCat(0); this.catEl.classList.remove('gone'); this.catEl.classList.add('drop'); this.follow = true; PkSnd.boom(.24); await this.wait(330); { const [x, y] = this.scr(...this.at(0)); this.fx.puffs(x, y, 24, 190, 60 * this.s * 1.4); } this.shake = .35; await this.wait(420); this.catEl.classList.remove('drop');
    let left = T.rolls;
    for (let n = 0; n < T.steps.length; n++) {
      const s = T.steps[n]; if (!n) this.say('Here we go!', 'Roll the dice: your snowcat collects whatever it lands on'); else this.say(`${left} roll${left === 1 ? '' : 's'} left`, `${end - s.from} spaces to the summit`, 'sm'); await this.wait(n ? 420 : 1300); if (this.dead) return;
      await this.yourRoll(); if (this.dead) return; left--; this.num('.rl', left); await this.roll(s.roll); await this.drive(s.from, Math.min(end, s.from + s.roll)); if (this.dead) return;
      for (const e of s.ev) { await this.event(e, s); if (this.dead) return; if (e.t === 'spring') { left += e.rolls; this.num('.rl', left); } }
      await this.wait(220);
    }
    this.follow = false; await this.wait(300); const total = m2(T.mult * this.B); this.win = total; el.querySelector('.t-win b').textContent = money(total);
    this.msgEl.classList.remove('in'); el.classList.add('over'); Snd.jackpot(T.mult >= 20); const c = h('div', 't-end', `<span>${T.peak ? 'You conquered the mountain!' : 'Trip complete'}</span><b>${money(total)}</b><em>${(Math.round(T.mult * 10) / 10).toLocaleString('en-US')}× your bet</em>`); el.appendChild(c);
    if (T.mult >= 15) { this.fx.coins(this.W * .3, this.H * .5, 26, 15, 640); this.fx.coins(this.W * .7, this.H * .5, 26, 15, 640); } await this.wait(500); await this.ask(3400, 2200); if (this.dead) return;
    PkSnd.wind(900); this.wipe.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 * this.k, fill: 'both' }); await this.wait(440); V.el.classList.remove('intrip'); el.classList.add('pre'); c.remove(); this.wipe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 * this.k, fill: 'both' }); await this.wait(460);
  }
  async roll(v) { // the die is thrown onto the slope, bounces twice and shows its number
    const d = this.dieEl, cube = d.querySelector('.cube'), T = 950 * this.k, land = this.el.classList.contains('land'), X = this.W * (land ? .5 : .5), Y = this.H * (land ? .74 : .7), S = Math.max(1.25, Math.min(2.4, this.H / 420)); PkSnd.die(); d.classList.add('on'); const r = () => 360 * (1 + Math.floor(Math.random() * 2)) * (Math.random() < .5 ? -1 : 1), a = r(), b = r();
    cube.animate([{ transform: `rotateX(${a - 210}deg) rotateY(${b + 160}deg) rotateZ(60deg) ${DIE_FACE[v]}` }, { transform: `rotateX(-10deg) rotateY(9deg) rotateZ(0deg) ${DIE_FACE[v]}` }], { duration: T, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both' });
    d.animate([{ transform: `translate(${X - this.W * .32}px,${this.H + 60}px) translate(-50%,-50%) scale(${S * 1.5})`, easing: 'cubic-bezier(.2,.7,.5,1)' }, { transform: `translate(${X - this.W * .15}px,${Y - this.H * .24}px) translate(-50%,-50%) scale(${S * 1.25})`, offset: .34, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${X - this.W * .05}px,${Y + 6}px) translate(-50%,-50%) scale(${S})`, offset: .6, easing: 'cubic-bezier(.1,.7,.5,1)' }, { transform: `translate(${X - this.W * .02}px,${Y - this.H * .05}px) translate(-50%,-50%) scale(${S})`, offset: .78, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${X}px,${Y}px) translate(-50%,-50%) scale(${S})` }], { duration: T, fill: 'both' });
    setTimeout(() => { if (!this.dead) this.fx.puffs(X - this.W * .05, Y + 20 * S, 9, 110, 13); }, T * .6); await this.wait(990); if (this.dead) return; this.say(String(v), v === 1 ? 'space' : 'spaces', 'num'); await this.wait(520);
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 * this.k, fill: 'both' }).finished.then(() => { d.classList.remove('on'); d.getAnimations().forEach(q => q.cancel()); }, () => 0);
  }
  async drive(a, b, ms = 330) { // space by space, a little hop onto each one
    if (a === b) return; const n = Math.abs(b - a), sg = Math.sign(b - a), T = ms * n * this.k, t0 = performance.now(); let was = 0, lp = 0; PkSnd.engine(T);
    await new Promise(done => { const f = now => { if (this.dead) return done(); const t = Math.min(1, (now - t0) / T), q = t * n, fr = q % 1, e = Math.floor(q) + (t >= 1 ? 0 : fr < .5 ? 2 * fr * fr : 1 - (-2 * fr + 2) ** 2 / 2); this.setCat((a + sg * (t >= 1 ? n : e)) * PK_ST, t >= 1 ? 0 : Math.sin(fr * Math.PI) * .22, Math.sin(fr * 6.28) * 2.5);
      if (now - lp > 55) { lp = now; const [x, y] = this.scr(...this.at(this.i - sg * 2)); this.fx.puffs(x, y, 2, 46, 20 * this.s * 2); } const w = t >= 1 ? n : Math.floor(q); if (w > was) { was = w; const k = a + sg * w; PkSnd.step(w - 1); this.hit(k, w === n); this.num('.ts', Math.max(0, this.V.M.path.length - k)); } if (t < 1) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
  }
  route(k) { const c = this.el.querySelector('.t-rt .c'); if (c) c.style.strokeDasharray = `${Math.max(0, k * PK_ST / (PEAK_PATH.length - 1) * 1000).toFixed(1)} 2000`; } // the part already driven turns gold
  hit(k, last) { this.route(k); const p = this.el.querySelector(`.tp[data-k="${k}"]`); if (!p) return; p.classList.remove('step', 'land'); void p.offsetWidth; p.classList.add(last ? 'land' : 'step'); }
  pad(k) { return this.el.querySelector(`.tp[data-k="${k}"]`); }
  bld(k) { const b = this.el.querySelector(`.tb3[data-b="${k}"]`); if (b) { b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); } return b; }
  mid(el, fy = .5) { const r = el.getBoundingClientRect(), o = this.V.el.getBoundingClientRect(); return [r.left - o.left + r.width / 2, r.top - o.top + r.height * fy]; }
  async event(e) {
    const X = this.x > 1 ? ` (×${this.x})` : '', S = this.T.stars, M = this.V.M;
    if (e.t === 'cash') { this.say(money(m2(e.v * this.B)), this.x > 1 ? `Night festival: ×${this.x}` : 'Cash!', 'gold'); this.pad(e.at).classList.add('done'); await this.add(e.v); }
    else if (e.t === 'chalet') { const b = this.bld(e.at); this.say(`Chalet ${pkStarsHTML(S[2])}`, `Pays ${money(m2(e.v * this.B))}${X}`, 'gold'); await this.wait(350); await this.add(e.v, this.mid(b, .45)); }
    else if (e.t === 'spring') { const b = this.bld(e.at), [x, y] = this.mid(b, .6); this.say(`Hot springs ${pkStarsHTML(S[1])}`, `+${e.rolls} roll${e.rolls > 1 ? 's' : ''}${e.v ? ' and ' + money(m2(e.v * this.B)) : ''}`, 'teal'); PkSnd.bubbles(); this.fx.steam(x, y, 22, 46 * this.s * 1.5); this.catEl.classList.add('bath'); const f = h('div', 't-fly roll', `+${e.rolls}`); this.el.appendChild(f); const r = this.mid(this.el.querySelector('.rl')); f.animate([{ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px,${y - 60}px) translate(-50%,-50%) scale(1.2)`, opacity: 1, offset: .35 }, { transform: `translate(${r[0]}px,${r[1]}px) translate(-50%,-50%) scale(.6)`, opacity: .6 }], { duration: 1100 * this.k, easing: 'ease-in-out', fill: 'both' }).finished.then(() => f.remove(), () => f.remove()); await this.wait(1100); this.catEl.classList.remove('bath'); if (e.v) await this.add(e.v, [x, y]); }
    else if (e.t === 'lift') await this.lift(e);
    else if (e.t === 'fest') await this.festival(e);
    else if (e.t === 'slide') await this.avalanche(e);
    else if (e.t === 'peak') await this.summit(e);
  }
  async lift(e) { // a gondola swoops in, picks the snowcat up and carries it over the mountainside
    this.bld(e.at); const n = e.to - e.at; this.say(`Chairlift ${pkStarsHTML(this.T.stars[0])}`, `Up ${n} space${n === 1 ? '' : 's'}!`, 'red'); const c = this.carEl, [ax, ay] = this.at(e.at * PK_ST), [bx, by] = this.at(e.to * PK_ST), set = (x, y, r = 0) => { c.style.transform = `translate3d(${(x * this.bw).toFixed(1)}px,${(y * this.bh).toFixed(1)}px,0) translate(-50%,-82%) rotate(${r}deg)`; };
    const fly = (f, ms) => new Promise(done => { const t0 = performance.now(), T = ms * this.k, s = now => { if (this.dead) return done(); const t = Math.min(1, (now - t0) / T), q = t * t * (3 - 2 * t); f(q, t); if (t < 1) requestAnimationFrame(s); else done(); }; requestAnimationFrame(s); });
    c.classList.add('on'); PkSnd.lift(); await fly(q => set(ax + (1 - q) * .22, ay - (1 - q) * .1, (1 - q) * 9), 620); this.catEl.classList.add('in'); PkSnd.put(3); await this.wait(240); PkSnd.lift(); const i0 = this.i;
    await fly((q, t) => { const x = ax + (bx - ax) * q, y = ay + (by - ay) * q - Math.sin(q * Math.PI) * .035; set(x, y, Math.sin(t * 9) * 3.5 * (1 - t)); this.i = i0 + (e.to * PK_ST - i0) * q; }, 900 + 120 * n); if (this.dead) return; this.setCat(e.to * PK_ST); this.catEl.classList.remove('in'); this.catEl.classList.add('drop2'); { const [x, y] = this.scr(...this.at(this.i)); this.fx.puffs(x, y, 12, 130, 30 * this.s * 2); } this.hit(e.to, true); PkSnd.boom(); this.num('.ts', Math.max(0, this.V.M.path.length - e.to)); fly(q => set(bx - q * .25, by - q * .12, -q * 8), 700).then(() => c.classList.remove('on')); await this.wait(480); this.catEl.classList.remove('drop2');
  }
  async festival(e) { // the lights go down, rockets go up and every prize is worth more
    const first = !this.el.classList.contains('night'); this.el.classList.add('night'); this.say(first ? 'Night festival!' : 'Festival again!', `Every prize doubles: ×${e.x}`, 'fest'); const C = ['#ff5a7a', '#5ff0e0', '#ffd24a', '#a98bff', '#7dff9f', '#ff9a3a']; await this.wait(first ? 650 : 200);
    for (let i = 0; i < 9; i++) { this.fx.firework(this.W * (.12 + Math.random() * .76), this.H * (.14 + Math.random() * .34), C[i % 6], i * .19 * this.k, 44, 150 + this.H * .2); PkSnd.boom(i * .19 * this.k); } this.x = e.x; const b = this.el.querySelector('.t-mx'); b.lastChild.textContent = '×' + e.x; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); await this.wait(900);
    this.el.querySelectorAll('.tp.k-cash:not(.done)').forEach((p, n) => setTimeout(() => { const v = p.querySelector('.pv'); if (!v) return; v.textContent = slShort(this.T.cash[+p.dataset.k] * this.B * e.x); p.classList.add('up'); }, n * 40 * this.k)); this.el.querySelectorAll('.tb3.k-chalet em').forEach(m => { m.textContent = slShort(this.T.chalet * this.B * e.x); }); await this.wait(900);
  }
  async avalanche(e) { // the slope lets go: back three spaces, but there is gold under the snow
    this.say('Avalanche!', `Back ${e.at - e.to} spaces…`, 'cold'); PkSnd.slide(); this.shake = 1.7 * this.k; this.fx.wind = .9; const n = pkRM() ? 14 : 90; for (let i = 0; i < n; i++) this.fx.add({ k: 'puff', x: Math.random() * this.W * 1.2 - this.W * .1, y: -60 - Math.random() * this.H * .5, vx: (Math.random() - .5) * 120, vy: this.H * (.9 + Math.random() * .7), r: 26 + Math.random() * 60, gr: 1.2, max: 1.1 + Math.random() * .5, a: .85, delay: Math.random() * .7 * this.k }); await this.wait(650);
    this.holdDir = true; this.catEl.classList.add('slide'); const a = e.at * PK_ST, b = e.to * PK_ST, t0 = performance.now(), T = 900 * this.k; await new Promise(done => { const f = now => { if (this.dead) return done(); const t = Math.min(1, (now - t0) / T), q = 1 - (1 - t) ** 2; this.setCat(a + (b - a) * q, Math.sin(t * 3.14) * .1, -360 * q); if (t < 1) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); }); if (this.dead) return;
    this.holdDir = false; this.setCat(b); this.route(e.to); this.catEl.classList.remove('slide'); this.fx.wind = 0; this.num('.ts', this.V.M.path.length - e.to); const [x, y] = this.at(a), g = h('div', 't-gold', `<img src="${ART['pk-gold']}" alt="">`); g.style.cssText = `left:${x * 100}%;top:${y * 100}%;z-index:${Math.round(y * 1000) + 2}`; this.camEl.appendChild(g); const [sx, sy] = this.scr(x, y); this.fx.sparks(sx, sy - 14, 30); this.say('Buried gold!', `The snow uncovered ${money(m2(e.v * this.B))}`, 'gold'); await this.wait(450); await this.add(e.v, [sx, sy]);
  }
  async topX(e) { // the summit multiplies everything the trip collected
    const X = this.V.M.top.map(t => t[0]), w = X.indexOf(e.up), n = X.length * 2 + w, d = h('div', 't-top5', `<span>Your whole trip pays</span><div>${X.map(x => `<b>×${x}</b>`).join('')}</div>`), B = d.querySelectorAll('b'); this.msgEl.classList.remove('in'); this.el.appendChild(d); await this.wait(650);
    for (let i = 0; i <= n && !this.dead; i++) { B.forEach((b, k) => b.classList.toggle('on', k === i % X.length)); PkSnd.step(i % X.length); await this.wait(75 + i * i * 2.1); }
    if (this.dead) return; B[w].classList.add('won'); Snd.jackpot(w > 1); const [x, y] = this.mid(B[w]); this.fx.sparks(x, y, 60, ['#ffe9a8', '#ffc53a', '#ffffff'], 560, 1.1); for (let i = 0; i < 3 + w * 3; i++) this.fx.firework(this.W * (.1 + Math.random() * .8), this.H * (.1 + Math.random() * .28), i % 2 ? '#ffd24a' : '#ff8a4a', i * .13 * this.k, 44, 160 + this.H * .22); await this.wait(900); await this.add(e.v, [x, y]); d.classList.add('out'); setTimeout(() => d.remove(), 350); await this.wait(250);
  }
  async summit(e) { // the lodge lights up floor by floor: every floor is a bigger jackpot
    const el = this.el, J = ['mini', 'minor', 'major', 'grand'], w = J.indexOf(e.j), [x, y] = PEAK_PATH[PEAK_PATH.length - 1], C = ['#5ee88a', '#5ab8ff', '#cf7bff', '#ff5a4a'], on = el.querySelector('.t-lodge .on'), cut = [70.5, 55.5, 40.5, 0], land = el.classList.contains('land'); el.classList.add('top'); this.say('The summit!', 'You made it to the Grand Lodge', 'fest'); Snd.jackpot(true);
    for (let i = 0; i < 6; i++) { this.fx.firework(this.W * (.15 + Math.random() * .7), this.H * (.12 + Math.random() * .25), C[i % 4], i * .16 * this.k); PkSnd.boom(i * .16 * this.k); } await this.look(x, y - (land ? .053 : .045), land ? (this.H < 560 ? .92 : 1.02) : Math.min(1.02, this.W / (this.s * 960)), 1500); el.classList.add('night'); await this.wait(700); if (this.dead) return; if (e.v > 0) await this.topX(e); if (this.dead) return; this.say('Now the jackpot!', 'The higher the lights go, the bigger it is', 'fest'); await this.wait(900);
    const set = (i, o) => { on.style.clipPath = `inset(${cut[i]}% 0 0 0)`; on.style.opacity = o; }; set(0, 0); const tag = j => el.querySelector(`.t-jp .j-${j}`);
    for (let i = 0; i <= w; i++) { const sus = i > 0 ? 3 + i : 1; if (i) this.say(['', 'Will it reach the Minor?', 'Can it go to the Major?', 'One more floor for the Grand…'][i], '', 'sm'); for (let f = 0; f < sus; f++) { if (i) { on.style.clipPath = `inset(${cut[i]}% 0 0 0)`; await this.wait(70); on.style.clipPath = `inset(${cut[i - 1]}% 0 0 0)`; } PkSnd.flick(); await this.wait(i ? 150 + f * 45 : 200); if (this.dead) return; }
      set(i, 1); PkSnd.floor(i); el.querySelectorAll('.t-jp > div').forEach(d => d.classList.remove('cur')); tag(J[i]).classList.add('lit', 'cur'); this.shake = .25; const [sx, sy] = this.mid(tag(J[i])); this.fx.sparks(sx, sy, 30, [C[i], '#ffffff'], 360); await this.wait(700); }
    if (w < 3) { this.say(['Will it reach the Minor?', 'Can it go to the Major?', 'One more floor for the Grand…'][w], '', 'sm'); for (let f = 0; f < 3 + w; f++) { on.style.clipPath = `inset(${cut[w + 1]}% 0 0 0)`; PkSnd.flick(); await this.wait(70); on.style.clipPath = `inset(${cut[w]}% 0 0 0)`; await this.wait(150 + f * 60); if (this.dead) return; } Snd.lose(); await this.wait(420); }
    tag(e.j).classList.add('won'); this.say(`${SL_JPNAME[e.j]}!`, money(m2(e.amt * this.B)), 'jp j-' + e.j); Snd.jackpot(w >= 1); for (let i = 0; i < 5 + w * 5; i++) this.fx.firework(this.W * (.1 + Math.random() * .8), this.H * (.1 + Math.random() * .3), i % 2 ? C[w] : '#ffd24a', i * .14 * this.k, 44, 160 + this.H * .22); await this.wait(1100 + w * 450); await this.add(e.amt, this.mid(tag(e.j)));
    await this.wait(500);
  }
}
