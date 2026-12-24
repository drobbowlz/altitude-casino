/* =====================================================================
   Firecracker Festival (2.5): strings of firecrackers hang beside the reels and really go off when a bonus starts, fireworks rise over the
   street, and the lion of the lion dance jumps in for every good win. Rules: engine.js, unchanged.
   ===================================================================== */
const FF_HINT = '6 firecrackers: Hold & Spin · 3 drums: free games';
const FfSnd = {
  pop(k = 1) { Snd.burst(0, { f0: 2600 + Math.random() * 2600, f1: 500, q: .7, dur: .06, gain: .15 * k }); Snd.burst(0, { f0: 300 + Math.random() * 160, q: .8, dur: .05, gain: .1 * k }); },
  drum(n = 8) { const P = [0, .18, .36, .45, .54, .72, .9, .99, 1.08, 1.26]; P.slice(0, n).forEach((t, i) => { Snd.burst(t, { f0: 150, f1: 70, q: .8, dur: .2, gain: i % 3 ? .2 : .3 }); Snd.burst(t, { f0: 900, q: 1, dur: .04, gain: .07 }); }); [.36, .9, 1.26].forEach(t => { Snd.burst(t, { f0: 5200, q: .7, dur: .5, gain: .05 }); }); },
};
class Festival {
  constructor(el) {
    this.el = el; this.cv = h('canvas', 'jdf'); el.appendChild(this.cv); this.im = new Image(); this.im.src = ART['ff-cr'] || ''; this.fx = []; this.on = true; this.t = 0; this.last = 0; this.lions = [0, 1, 2, 3, 4].map(i => { const q = new Image(); q.src = ART['ff-lion-' + i] || ''; return q; }); this.layout();
    const step = now => { if (!this.on) return; requestAnimationFrame(step); if (document.hidden) { this.last = now; return; } const gap = now - this.last; if (gap < (this.fx.length || this.lit ? 12 : 48) || pkRM() && this.drawn && !this.fx.length && !this.lit) return; this.last = now; this.tick(Math.min(.05, gap / 1000)); }; requestAnimationFrame(step);
  }
  stop() { this.on = false; this.cv.remove(); if (this.lion) this.lion.remove(); }
  layout() { // on a computer a string hangs in the gap on either side of the reels; on an upright phone one swings across the top
    const el = this.el, o = el.getBoundingClientRect(), s = el.querySelector('.screen').getBoundingClientRect(), W = this.W = el.clientWidth, H = this.H = el.clientHeight; if (!W || !s.width) return; const S = this.S = { l: s.left - o.left, t: s.top - o.top, w: s.width, h: s.height }; this.C = []; this.drawn = false;
    const add = (x, y, a, z, i) => this.C.push({ x, y, a, z, i, live: true, drop: 0 });
    if (el.classList.contains('cabl')) { const gap = (parseFloat(el.style.getPropertyValue('--pg')) || 18), z = Math.min(34, gap * 1.35), n = Math.floor((S.h - z) / (z * .46)); for (const sd of [0, 1]) for (let i = 0; i < n; i++) add(sd ? S.l + S.w + gap * .5 : S.l - gap * .5, S.t + z * .6 + i * z * .46, (i % 2 ? 1 : -1) * .5, z, i + sd * .5); this.n = n; this.mode = 'v'; }
    else if (!el.classList.contains('wide')) { const lg = el.querySelector('.slogo').getBoundingClientRect(), bar = el.querySelector('.sbar').getBoundingClientRect().bottom - o.top, top = (lg.height > 4 ? lg.top : S.t) - o.top, room = top - bar; if (room > 44) { const z = 30, n = Math.floor(W / 11); for (let i = 0; i < n; i++) { const u = (i + .5) / n, k = (u * 2) % 1, y = bar + 4 + Math.sin(Math.PI * k) * Math.min(52, room * .55); add(W * u, y + z * .3, (i % 2 ? 1 : -1) * .42, z, Math.abs(u - .5) * n * 2); } this.n = n; this.mode = 'h'; this.bar = bar; this.room = room; } }
  }
  tick(dt) {
    this.t += dt; const W = this.el.clientWidth, H = this.el.clientHeight, d = Math.min(W * H > 1.4e6 ? 1.25 : 2, devicePixelRatio || 1); if (!W) return; if (W !== this.W || H !== this.H) this.layout(); const cv = this.cv, w = Math.round(W * d), hh = Math.round(H * d); if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); this.drawn = true;
    if (this.lit) { this.lit += dt; for (const c of this.C) { const at = this.mode === 'h' ? c.i / this.n * 1.5 : (this.n - c.i) / this.n * 1.5; if (c.live && this.lit > at) { c.live = false; this.pop(c); } } if (this.lit > 5.5) { this.lit = 0; this.C.forEach(c => { c.live = true; c.drop = 1; }); } }
    // the cord, then the crackers
    const live = this.C.filter(c => c.live); g.strokeStyle = '#d8b06a'; g.lineWidth = 1.6; if (live.length) { g.beginPath(); let px = -99; for (const c of live) { const sw = this.sway(c); if (Math.abs(c.x - px) > 40) g.moveTo(c.x + sw, c.y - c.z * .5); else g.lineTo(c.x + sw, c.y); px = c.x; } g.stroke(); }
    if (this.im.naturalWidth) for (const c of live) { c.drop = Math.max(0, c.drop - dt * 1.6); g.save(); g.globalAlpha = 1 - c.drop; g.translate(c.x + this.sway(c), c.y - c.drop * 40); g.rotate(c.a + Math.sin(this.t * 1.3 + c.i * .4) * .05); g.drawImage(this.im, -c.z / 2, -c.z / 2, c.z, c.z); g.restore(); }
    if (this.lit && this.mode === 'v') for (const sd of [0, 1]) { const c = this.C.filter(q => q.live && (sd ? q.x > W / 2 : q.x < W / 2)).pop(); if (c) this.burn(g, c.x, c.y + c.z * .4); }
    const keep = []; for (const p of this.fx) { p.t += dt; if (p.t >= p.max) continue; keep.push(p); if (p.t < 0) continue; const k = p.t / p.max; p.vx *= .97; p.vy = p.vy * .97 + p.gv * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'paper') { g.globalAlpha = k > .7 ? (1 - k) / .3 : 1; g.save(); g.translate(p.x, p.y); g.rotate(p.r + p.t * p.vr); g.scale(1, Math.cos(p.t * p.fl)); g.fillStyle = p.c; g.fillRect(-p.s, -p.s * .5, p.s * 2, p.s); g.restore(); } else if (p.k === 'flash') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; const r = p.s * (1 + k); g.drawImage(LivingDragon.glow('rgba(255,236,170,1)'), p.x - r, p.y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; } else { g.globalAlpha = p.a * (1 - k); const r = p.s * (1 + k * 2.2); g.drawImage(LivingDragon.glow('rgba(214,206,200,1)'), p.x - r, p.y - r, r * 2, r * 2); } } g.globalAlpha = 1; this.fx = keep;
  }
  burn(g, x, y) { g.globalCompositeOperation = 'lighter'; const r = 13 + Math.random() * 9; g.drawImage(LivingDragon.glow('rgba(255,214,90,1)'), x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; }
  sway(c) { return Math.sin(this.t * 1.1 + c.y * .01) * (this.mode === 'v' ? 1.4 : .6); }
  pop(c) { if (Math.random() < .55) FfSnd.pop(.8); this.fx.push({ k: 'flash', x: c.x, y: c.y, vx: 0, vy: 0, gv: 0, s: c.z * (.8 + Math.random() * .5), t: 0, max: .16 }); if (Math.random() < .5) this.fx.push({ k: 'smoke', x: c.x, y: c.y, vx: (Math.random() - .5) * 60, vy: -40, gv: -20, s: c.z * .45, a: .28, t: 0, max: 1.3 }); for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, v = 90 + Math.random() * 210; this.fx.push({ k: 'paper', x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, gv: 260, s: 2.2 + Math.random() * 2.6, r: a, vr: (Math.random() - .5) * 14, fl: 5 + Math.random() * 9, c: ['#d8141f', '#f0333a', '#b80d18', '#ffc53a'][i % 4], t: 0, max: 1.5 + Math.random() }); } }
  light() { if (this.lit || pkRM() || !this.C.length) return; this.lit = .01; Snd.burst(0, { f0: 5200, q: 1.2, dur: .5, gain: .05 }); }
  // the lion jumps in, dances and leaves
  dance(ms = 2200) {
    if (!ART['ff-lion-0']) return; clearTimeout(this.lt); this.until = performance.now() + ms; if (this.lion) return; const el = this.el, S = this.S, W = this.W, H = this.H, cabl = el.classList.contains('cabl'), wide = el.classList.contains('wide'), z = cabl ? Math.min(S.l * 1.32, H * .4) : wide ? H * .5 : Math.min(W * .36, 170), l = this.lion = h('div', 'fflion' + (cabl ? '' : ' top'), `<div><img src="${ART['ff-lion-0']}" alt=""></div>`); FfSnd.drum(ms > 2600 ? 10 : 8);
    l.style.cssText = cabl ? `width:${z}px;height:${z}px;left:${S.l - z * .93}px;top:${S.t + S.h - z * .74}px` : wide ? `width:${z}px;height:${z}px;left:${S.l + S.w - z * .3}px;top:${H - z * .86}px` : `width:${z}px;height:${z}px;left:${W - z * .98}px;top:${S.t - z * .8}px`; el.appendChild(l); const im = l.querySelector('img'); let i = 0; const seq = [0, 1, 2, 1, 0, 1, 2, 2, 1, 0, 3, 0, 4, 4], go = () => { if (!this.lion) return; const now = performance.now(); if (now > this.until || !this.on) { l.classList.add('out'); this.lion = null; setTimeout(() => l.remove(), 420); return; } im.src = ART['ff-lion-' + seq[i++ % seq.length]]; this.lt = setTimeout(go, 115); }; requestAnimationFrame(() => l.classList.add('on')); this.lt = setTimeout(go, 260);
  }
}
class FireView extends SlotView {
  mount() { super.mount(); this.fs = new Festival(this.el); this.msg(FF_HINT, ''); }
  fit() { super.fit(); if (this.fs) this.fs.layout(); }
  leave() { const r = super.leave(); if (this.dead && this.fs) this.fs.stop(); return r; }
  destroy() { super.destroy(); if (this.fs) this.fs.stop(); }
  async showWins(s, mult, keep) { if (mult >= 4) this.fs.dance(1900); return super.showWins(s, mult, keep); }
  async holdSpin(s, H) { this.fs.light(); this.fs.dance(2600); await this.wait(500); return super.holdSpin(s, H); }
  async burst(o, k) { this.fs.light(); this.fs.dance(4200); return super.burst(o, k); }
  async freeGames(res) { this.fs.light(); this.fs.dance(3400); return super.freeGames(res); }
  async bigWin(a, m) { this.fs.light(); this.fs.dance(3600); for (let i = 0; i < 9; i++) this.bgFx.firework(this.el.clientWidth * (.06 + Math.random() * .88), this.el.clientHeight * (.08 + Math.random() * .3), ['#ff5a4a', '#ffd24a', '#5ee88a', '#5ab8ff'][i % 4], i * .28, 46, 280); return super.bigWin(a, m); }
}
