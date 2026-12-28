/* =====================================================================
   Summit Bingo (Dec 26): the hall you see. The rules are in bingo.js and the referee is BingoHall in host.js; this draws the paper and lets
   you daub it. Danny: "I do want to physically daub the numbers, that is the biggest thing." So a stamp lands exactly where you press, with
   its own shape, and the ink is see-through like the real thing. What you stamp never decides a win: the called balls do.
   ===================================================================== */
const BGP = { // the four papers: print, dark print, paper, light lines
  blue: { c: '#1d55b8', d: '#123c86', p: '#eaf1fc', l: '#a9c3ec', n: 'Blue' }, red: { c: '#c3263a', d: '#8d1626', p: '#fdefee', l: '#ecb3b8', n: 'Red' },
  green: { c: '#1b8448', d: '#0f5c30', p: '#ecf7ee', l: '#a5d3b3', n: 'Green' }, tan: { c: '#96662a', d: '#69451a', p: '#f8f0e1', l: '#d9bf94', n: 'Tan' },
  violet: { c: '#6d2fc0', d: '#451a86', p: '#f4ecff', l: '#c9b0ec', n: 'Double Numbers' }, gold: { c: '#b9861c', d: '#7c5608', p: '#fff6dc', l: '#e3c884', n: 'Summit Pot' }, // the strips of the special games
};
const BGL = { B: '#2f74ea', I: '#e0323f', N: '#8b96aa', G: '#25ad58', O: '#f3921d' }; // the five letters
const BG_PACE = { wait: { name: 'Wait for me', tip: 'The next ball comes when you’ve stamped every match.' }, steady: { name: 'Steady', ms: 4000, tip: 'A ball every 4 seconds.' }, quick: { name: 'Quick', ms: 2000, tip: 'A ball every 2 seconds.' } };
const BG_HELP = [['0', 'Off'], ['1', 'Cards I can’t see'], ['2', 'All of them']];
const bgSet = (k, d) => (settings['bg' + k] == null ? d : settings['bg' + k]);

/* ---------- sounds ---------- */
const BgSnd = {
  pop() { Snd.burst(0, { f0: 700, f1: 1500, q: 1.2, dur: .07, gain: .1 }); Snd.tone(.01, 392, { dur: .16, gain: .03 }); Snd.burst(.09, { f0: 2600, q: 4, dur: .035, gain: .05 }); },
  // a wet sponge on paper over a wooden table: a low knock, the ink, and a small squelch as it lifts
  thump(v = 1) {
    const c = Snd.ok(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), k = .9 + Math.random() * .22; o.type = 'sine'; o.frequency.setValueAtTime(168 * k, t); o.frequency.exponentialRampToValueAtTime(58 * k, t + .09);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, .34 * v), t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .13); o.connect(g).connect(Snd.bus); o.start(t); o.stop(t + .16);
    Snd.burst(0, { f0: 520 * k, f1: 240, q: .7, dur: .06, gain: .2 * v, attack: .002 }); Snd.burst(.055, { f0: 1500 * k, f1: 2600, q: 1.6, dur: .05, gain: .035 * v, attack: .015 });
  },
  dry() { Snd.burst(0, { f0: 1100, q: 2, dur: .03, gain: .045 }); },
  tear() { for (let i = 0; i < 9; i++) Snd.burst(i * .028, { f0: 1800 + i * 220 + Math.random() * 300, q: .8, dur: .045, gain: .05 + i * .006 }); },
  drop() { Snd.burst(0, { f0: 900, f1: 300, q: .6, dur: .16, gain: .12, attack: .02 }); Snd.burst(.1, { f0: 260, q: .8, dur: .08, gain: .12 }); },
  bell() { [1318.5, 1760, 2637].forEach((f, i) => { Snd.tone(i * .05, f, { dur: 1.3, gain: .045 - i * .01 }); Snd.tone(.42 + i * .05, f, { dur: 1.5, gain: .04 - i * .01 }); }); },
  tick(i) { Snd.tone(0, 880 * Math.pow(1.045, i), { dur: .12, gain: .03 }); Snd.burst(0, { f0: 3000, q: 4, dur: .025, gain: .04 }); },
  aww() { for (const [f, g] of [[210, .035], [262, .026], [318, .02]]) { const c = Snd.ok(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), a = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.12, t); o.frequency.linearRampToValueAtTime(f * .84, t + .75); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .12); a.gain.exponentialRampToValueAtTime(.0001, t + .85); o.connect(a).connect(Snd.bus); o.start(t); o.stop(t + .9); } Snd.burst(0, { f0: 480, f1: 330, q: .9, dur: .8, gain: .05, attack: .2 }); },
  clap(n = 26) { for (let i = 0; i < n; i++) Snd.burst(.1 + Math.random() * 1.5, { f0: 1300 + Math.random() * 900, q: 1.1, dur: .03, gain: .03 + Math.random() * .03 }); },
  close() { Snd.tone(0, 587, { dur: .22, gain: .03 }); Snd.tone(.09, 880, { dur: .35, gain: .03 }); },
};
for (const k of Object.keys(BgSnd)) { const f = BgSnd[k]; BgSnd[k] = (...a) => { try { return f(...a); } catch (e) { console.warn('sound', k, e); } }; }
const bgSay = t => { if (!bgSet('Voice', false) || !settings.sound || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = .95; u.volume = Math.min(1, settings.volume + .25); u.lang = 'en-US'; speechSynthesis.speak(u); } catch (e) { /* no voice here */ } };

let bgGrain = null; // a little newsprint in every sheet
function paperGrain() { if (bgGrain) return bgGrain; const c = document.createElement('canvas'); c.width = c.height = 220; const x = c.getContext('2d'), im = x.createImageData(220, 220); for (let i = 0; i < 48400; i++) { const v = Math.random(); im.data[i * 4] = 60; im.data[i * 4 + 1] = 45; im.data[i * 4 + 2] = 30; im.data[i * 4 + 3] = v > .985 ? 26 : v * 9; } x.putImageData(im, 0, 0); return bgGrain = c; }

/* ---------- a sheet of paper: up to six cards printed on one canvas, with your stamps on top ---------- */
class BgSheet {
  constructor(cards, o = {}) { this.cards = cards; this.o = o; this.cv = h('canvas', 'bgs'); this.cv.sheet = this; this.base = document.createElement('canvas'); this.dirty = true; }
  static need(cw, ch, c, r, strip = .36) { const m = cw * .2; return [c * 5 * cw + (c + 1) * m, ch * strip + r * (ch * .74 + 5 * ch) + (r + .7) * m]; }
  // the biggest squares that let `n` sheets of `per` cards fit in a space
  static plan(W, H, n, per, cap = 96) {
    let best = null; const opts = per <= 1 ? [[1, 1]] : per <= 3 ? [[3, 1], [1, 3]] : [[3, 2], [2, 3], [6, 1]];
    for (let a = 1; a <= n; a++) { const b = Math.ceil(n / a); for (const [c, r] of opts) {
      const gx = 14, w = (W - (a - 1) * gx) / a, hh = (H - (b - 1) * gx) / b, st = per <= 1 ? .2 : .36; let cw = w / (5 * c + .2 * (c + 1)), ch = (hh - .2 * cw * (r + .7)) / (st + 5.74 * r); cw = Math.min(cw, cap); if (ch > cw * .98) ch = cw * .98; if (ch < cw * .7) { cw = hh / (.7 * (st + 5.74 * r) + .2 * (r + .7)); ch = cw * .7; } if (cw <= 0 || ch <= 0) continue; const v = Math.min(cw, ch * 1.22) + (c === 3 ? .4 : 0); if (!best || v > best.v) best = { v, cw, ch, c, r, a, b };
    } } return best;
  }
  // several sheets at once, pages of six and strips of three: the same size of square on all of them, as big as fits
  static planMix(W, H, V, cap) {
    let best = null; const g = 14, n = V.length, shape = (k, o) => o === 'w' ? [3, Math.ceil(k / 3)] : o === 't' ? [Math.max(1, Math.ceil(k / 3)), 3] : o === 'q' ? [2, Math.ceil(k / 2)] : [Math.min(6, k), 1];
    for (const o of ['w', 't', 'q', 'l']) for (let a = 1; a <= n; a++) for (const q of [.98, .92, .86, .8, .74, .7]) {
      const S = V.map(s => shape(s.cards.length, o)), cols = Array(a).fill(0), rows = Array(Math.ceil(n / a)).fill(0); S.forEach(([c, r], i) => { cols[i % a] = Math.max(cols[i % a], 5 * c + .2 * (c + 1)); rows[Math.floor(i / a)] = Math.max(rows[Math.floor(i / a)], q * (.36 + 5.74 * r) + .2 * (r + .7)); });
      const sum = L => L.reduce((x, y) => x + y, 0), cw = Math.min(cap, (W - (a - 1) * g) / sum(cols), (H - (rows.length - 1) * g) / sum(rows)); if (cw <= 0) continue; const v = Math.min(cw, cw * q * 1.22) + (o === 'w' ? .4 : 0); if (!best || v > best.v) best = { v, a, cw, ch: cw * q, S };
    } return best;
  }
  size(cw, ch, c, r) {
    this.cw = cw; this.ch = ch; this.cols = c; this.rows = r; this.st = ch * (this.o.big ? .2 : .36); this.m = cw * .2; this.hh = ch * .74; const [W, H] = BgSheet.need(cw, ch, c, r, this.o.big ? .2 : .36); this.W = W; this.H = H; const dpr = this.dpr = Math.min(2.5, Math.max(1, devicePixelRatio || 1)) * (this.o.z || 1);
    for (const x of [this.cv, this.base]) { x.width = Math.round(W * dpr); x.height = Math.round(H * dpr); } this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px'; this.print(); this.dirty = true;
  }
  at(i) { return { x: this.m + (i % this.cols) * (5 * this.cw + this.m), y: this.st + this.hh + Math.floor(i / this.cols) * (this.hh + 5 * this.ch + this.m) }; } // the first square of card i
  print() {
    const g = this.base.getContext('2d'), { cw, ch, m, W, H, o } = this; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.fillStyle = '#fbf9f2'; g.fillRect(0, 0, W, H); const pat = g.createPattern(paperGrain(), 'repeat'); g.textBaseline = 'middle';
    if (!o.big) { g.fillStyle = '#5b5a55'; g.font = `600 ${this.st * .52}px "Barlow Condensed",sans-serif`; g.textAlign = 'left'; g.fillText('SUMMIT BINGO', m, this.st * .56); g.textAlign = 'center'; g.fillText(o.title || '', W / 2, this.st * .56); g.textAlign = 'right'; g.fillText(o.serial || '', W - m, this.st * .56); }
    this.cards.forEach((c, i) => {
      const P = BGP[c.col], { x, y } = this.at(i), w = 5 * cw, hh = this.hh; g.fillStyle = P.p; g.fillRect(x, y - hh, w, hh + 5 * ch);
      const gr = g.createLinearGradient(0, y - hh, 0, y); gr.addColorStop(0, P.c); gr.addColorStop(1, P.d); g.fillStyle = gr; g.fillRect(x, y - hh, w, hh); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 ${Math.min(hh * .78, cw * .7)}px Cinzel,serif`; [...'BINGO'].forEach((l, k) => g.fillText(l, x + cw * (k + .5), y - hh * .47));
      g.strokeStyle = P.l; g.lineWidth = Math.max(1, cw * .022); g.beginPath(); for (let k = 1; k < 5; k++) { g.moveTo(x + k * cw, y); g.lineTo(x + k * cw, y + 5 * ch); g.moveTo(x, y + k * ch); g.lineTo(x + w, y + k * ch); } g.stroke();
      g.fillStyle = '#181d28'; for (let q = 0; q < 25; q++) {
        const X = x + cw * (q % 5 + .5), Y = y + ch * (Math.floor(q / 5) + .5);
        if (q === 12) { bgStar(g, X, Y - ch * .1, Math.min(cw, ch) * .3, P.l); g.fillStyle = P.d; g.font = `700 ${ch * .2}px "Barlow Condensed",sans-serif`; g.fillText('FREE', X, Y + ch * .33); g.fillStyle = '#181d28'; continue; }
        if (c.alt) { g.font = `700 ${Math.min(ch * .46, cw * .42)}px "Barlow Condensed",sans-serif`; g.fillText(c.nums[q], X - cw * .2, Y - ch * .2); g.fillText(c.alt[q], X + cw * .2, Y + ch * .23); g.strokeStyle = P.l; g.lineWidth = 1; g.beginPath(); g.moveTo(X + cw * .32, Y - ch * .34); g.lineTo(X - cw * .32, Y + ch * .34); g.stroke(); }
        else { g.font = `700 ${Math.min(ch * .72, cw * .66)}px "Barlow Condensed",sans-serif`; g.fillText(c.nums[q], X, Y + ch * .03); }
      }
      g.strokeStyle = P.d; g.lineWidth = Math.max(1.2, cw * .045); g.strokeRect(x, y - hh, w, hh + 5 * ch);
    });
    if (o.strip && this.cards.length % this.cols) { const D = Bingo.SPECIAL[o.strip], P = BGP[D.col], { x, y } = this.at(this.cards.length), w = 5 * cw, T = y - this.hh, hT = this.hh + 5 * ch, line = (s, f, dy, c) => { g.fillStyle = c; g.font = f; g.fillText(s, x + w / 2, T + hT * dy); }; g.fillStyle = P.p; g.fillRect(x, T, w, hT); g.strokeStyle = P.l; g.lineWidth = Math.max(1.2, cw * .045); g.strokeRect(x + cw * .12, T + cw * .12, w - cw * .24, hT - cw * .24); g.textAlign = 'center'; bgStar(g, x + w / 2, T + hT * .2, cw * .42, P.c); line('FULL CARD', `700 ${cw * .62}px "Barlow Condensed",sans-serif`, .42, P.d); line(`in ${D.balls} balls or fewer`, `600 ${cw * .42}px "Barlow Condensed",sans-serif`, .55, '#3b3a36'); line('WINS THE POT', `700 ${cw * .62}px "Barlow Condensed",sans-serif`, .7, P.d); line('No. ' + (o.serial || '').replace(/\D/g, ''), `600 ${cw * .3}px "Barlow Condensed",sans-serif`, .87, '#6b6a64'); }
    if (!o.big) { g.strokeStyle = 'rgba(90,80,60,.35)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); for (let k = 1; k < this.cols; k++) { const X = m / 2 + k * (5 * cw + m); g.moveTo(X, this.st); g.lineTo(X, H); } for (let k = 1; k < this.rows; k++) { const Y = this.st + k * (this.hh + 5 * ch + m) - m / 2; g.moveTo(0, Y); g.lineTo(W, Y); } g.stroke(); g.setLineDash([]); }
    g.fillStyle = pat; g.fillRect(0, 0, W, H);
  }
  // draws the paper, the ink and what's lit up; true while something on it is still moving
  paint(now, S) {
    const g = this.cv.getContext('2d'), { cw, ch, dpr } = this; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(this.base, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); let live = false; const R0 = Math.min(cw, ch * 1.12) * .47;
    this.cards.forEach((c, i) => {
      const { x, y } = this.at(i), P = BGP[c.col];
      g.globalCompositeOperation = 'multiply';
      for (const s of c.stamps) {
        const name = s.i || c.inkName || S.ink, I = inkSet(name), R = R0 * (name.endsWith('round') ? 1 : 1.1), a = now - s.t, X = x + cw * (s.q % 5 + .5 + s.dx), Y = y + ch * (Math.floor(s.q / 5) + .5 + s.dy); if (a < 900) live = true; if (a < 0) continue;
        const k = a < 170 ? .8 + .2 * Math.sin(Math.min(1, a / 170) * 1.5708) : 1, r = R * k * s.k / .8; g.globalAlpha = a < 900 ? 1 : .94; g.save(); g.translate(X, Y); g.rotate(name.endsWith('round') ? s.r : Math.sin(s.r * 7) * .32); g.drawImage(I[s.v], -r, -r * s.f, 2 * r, 2 * r * s.f); if (a < 260) { g.globalAlpha = .5 * (1 - a / 260); g.drawImage(I[s.v], -r * .8, -r * .8, 1.6 * r, 1.6 * r); } g.restore();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      for (const s of c.stamps) { const a = now - s.t; if (a > 0 && a < 520) { const X = x + cw * (s.q % 5 + .5 + s.dx), Y = y + ch * (Math.floor(s.q / 5) + .5 + s.dy); g.globalAlpha = .32 * (1 - a / 520); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(X - R0 * .28, Y - R0 * .34, R0 * .34, R0 * .17, -.5, 0, 7); g.fill(); } } g.globalAlpha = 1; // wet for a moment
      if (S.hint) for (let q = 0; q < 25; q++) if (c.owe[q] && !((c.ink >> q) & 1) && (now - c.owe[q] > S.hint || S.all) && (!this.o.big || c.way == null || (c.way >> q) & 1)) { live = true; const X = x + cw * (q % 5), Y = y + ch * Math.floor(q / 5), p = .5 + .5 * Math.sin(now / 260); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(255,205,60,${.3 + .4 * p})`; g.fillRect(X + 1, Y + 1, cw - 2, ch - 2); g.globalCompositeOperation = 'source-over'; g.strokeStyle = `rgba(214,138,0,${.55 + .4 * p})`; g.lineWidth = Math.max(2, cw * .06); g.strokeRect(X + cw * .06, Y + ch * .06, cw * .88, ch * .88); }
      if (c.way != null) { for (let q = 0; q < 25; q++) if ((c.way >> q) & 1 && c.lit > c.way0.indexOf(q)) { const X = x + cw * (q % 5), Y = y + ch * Math.floor(q / 5); g.strokeStyle = '#e8a917'; g.lineWidth = Math.max(2.5, cw * .08); g.strokeRect(X + cw * .05, Y + ch * .05, cw * .9, ch * .9); } }
      const n = c.need; if (S.on && !c.off && n != null && n <= 3 && !this.o.big) {
        if (n === 1) { g.strokeStyle = '#f0b62a'; g.lineWidth = Math.max(3, cw * .11); g.strokeRect(x - cw * .02, y - this.hh - ch * .02, 5 * cw + cw * .04, this.hh + 5 * ch + ch * .04); for (let q = 0; q < 25; q++) if ((c.miss >> q) & 1) { const X = x + cw * (q % 5 + .5), Y = y + ch * (Math.floor(q / 5) + .5); g.strokeStyle = '#d99200'; g.lineWidth = Math.max(1.6, cw * .045); g.setLineDash([cw * .12, cw * .09]); g.beginPath(); g.ellipse(X, Y, cw * .43, ch * .43, 0, 0, 7); g.stroke(); g.setLineDash([]); } }
        const t = !n ? 'BINGO' : n + ' AWAY', f = Math.max(9.5, ch * .32); g.font = `800 ${f}px "Barlow Condensed",sans-serif`; const tw = g.measureText(t).width + f * .9, X = x + 5 * cw - tw + cw * .02, Y = y + 5 * ch - f * .42; g.fillStyle = n <= 1 ? '#f0b62a' : '#1f2634'; bgRound(g, X, Y, tw, f * 1.45, f * .4); g.fill(); g.fillStyle = n <= 1 ? '#2a1a00' : '#fff'; g.textAlign = 'center'; g.fillText(t, X + tw / 2, Y + f * .78); }
      if (c.off && !this.o.big) { g.fillStyle = 'rgba(251,249,242,.55)'; g.fillRect(x, y, 5 * cw, 5 * ch); g.save(); g.translate(x + 2.5 * cw, y + 2.5 * ch); g.rotate(-.24); g.font = `800 ${ch * .86}px "Barlow Condensed",sans-serif`; g.textAlign = 'center'; g.fillStyle = P.d; g.strokeStyle = P.d; g.lineWidth = cw * .06; const tx = c.off === 'over' ? 'OVER' : 'PAID', w = g.measureText(tx).width + cw * .7; g.strokeRect(-w / 2, -ch * .62, w, ch * 1.24); g.fillText(tx, 0, ch * .05); g.restore(); }
    });
    if (this.dry) { const a = (now - this.dry.t) / 280; if (a < 1) { live = true; g.strokeStyle = `rgba(70,80,100,${.45 * (1 - a)})`; g.lineWidth = 2; g.beginPath(); g.arc(this.dry.x, this.dry.y, cw * (.16 + .26 * a), 0, 7); g.stroke(); } else this.dry = null; }
    return live;
  }
  // which square is under a point; `near` = called squares you haven't stamped whose edge is that close (in squares)
  hit(px, py, near = 0) {
    for (let i = 0; i < this.cards.length; i++) { const { x, y } = this.at(i), u = (px - x) / this.cw, v = (py - y) / this.ch; if (u < -near || v < -near || u > 5 + near || v > 5 + near) continue; const c = this.cards[i], q = u >= 0 && v >= 0 && u < 5 && v < 5 ? Math.floor(v) * 5 + Math.floor(u) : -1;
      if (q >= 0 && (q === 12 || (c.called >> q) & 1)) return { c, q, dx: u - (q % 5) - .5, dy: v - Math.floor(q / 5) - .5 };
      let b = null; if (near) for (let k = 0; k < 25; k++) if ((c.called >> k) & 1 && !((c.ink >> k) & 1) && k !== 12) { const X = k % 5, Y = Math.floor(k / 5), d = Math.hypot(Math.max(X - u, 0, u - X - 1), Math.max(Y - v, 0, v - Y - 1)); if (d <= near && (!b || d < b.d)) b = { d, c, q: k, dx: u - X - .5, dy: v - Y - .5 }; }
      return b || { c, q: -1 }; }
    return null;
  }
}
const bgStar = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .44 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); g.fill(); };
const bgRound = (g, x, y, w, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const bgCard = c => Object.assign({ stamps: [], ink: Bingo.FREE, called: Bingo.FREE, owe: {}, need: null, miss: 0, off: false }, c); // a card as this screen keeps it
const patGrid = (way, cls = '') => `<span class="bgp ${cls}">${Array.from({ length: 25 }, (_, q) => `<i class="${(way >> q) & 1 ? 'on' : ''}${q === 12 ? ' f' : ''}"></i>`).join('')}</span>`;
const ballHTML = (n, cls = '') => { const l = Bingo.letterOf(n); return `<span class="bgball ${cls}" style="--b:url(${ART['bg-ball-' + l.toLowerCase()]})"><b><i>${l}</i>${n}</b></span>`; };

/* ---------- the ball machine: a glass drum with the balls blown around in it ---------- */
class BgDrum {
  constructor(cv) { this.cv = cv; this.im = [...'bingo'].map(l => { const i = new Image(); i.src = ART['bg-ball-' + l]; return i; }); this.b = Array.from({ length: 20 }, (_, i) => ({ x: (Math.random() - .5) * 1.1, y: Math.random() * .6, vx: 0, vy: 0, a: Math.random() * 6, w: (Math.random() - .5) * 5, k: i % 5 })); this.last = 0; this.run = this.run.bind(this); this.on = true; this.id = requestAnimationFrame(this.run); }
  stop() { this.on = false; cancelAnimationFrame(this.id); }
  run(t) {
    if (!this.on) return; this.id = requestAnimationFrame(this.run); if (t - this.last < 24 || document.hidden || !this.cv.offsetParent) return; const dt = Math.min(.04, (t - this.last) / 1000); this.last = t; const B = this.b, r = .135;
    if (!settings.rm) for (const b of B) { b.vy += 3.4 * dt; const j = Math.exp(-b.x * b.x / .07); if (b.y > .1) b.vy -= 17 * j * dt * (.6 + Math.random()); b.vx += (Math.random() - .5) * 7 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; const d = Math.hypot(b.x, b.y); if (d > 1 - r) { const nx = b.x / d, ny = b.y / d, v = b.vx * nx + b.vy * ny; b.x = nx * (1 - r); b.y = ny * (1 - r); if (v > 0) { b.vx -= 1.62 * v * nx; b.vy -= 1.62 * v * ny; b.w = (b.vx * -ny + b.vy * nx) * 5; } } }
    if (!settings.rm) for (let i = 0; i < B.length; i++) for (let k = i + 1; k < B.length; k++) { const a = B[i], b = B[k], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3; if (d < 2 * r) { const nx = dx / d, ny = dy / d, o = (2 * r - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (v < 0) { a.vx += v * nx * .92; a.vy += v * ny * .92; b.vx -= v * nx * .92; b.vy -= v * ny * .92; } } }
    this.draw();
  }
  draw() {
    const c = this.cv, w = c.clientWidth, dpr = Math.min(2, devicePixelRatio || 1) * 1.2; if (!w) return; if (c.width !== Math.round(w * dpr)) c.width = c.height = Math.round(w * dpr); const g = c.getContext('2d'), R = c.width / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.width); g.translate(R, R); const K = R * .985;
    let q = g.createRadialGradient(-K * .3, -K * .4, K * .1, 0, 0, K); q.addColorStop(0, 'rgba(255,240,214,.2)'); q.addColorStop(.7, 'rgba(120,150,190,.1)'); q.addColorStop(1, 'rgba(190,215,255,.3)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, K, 0, 7); g.fill(); g.save(); g.clip();
    const s = K * .27; for (const b of this.b) { const im = this.im[b.k]; if (!im.complete || !im.naturalWidth) continue; g.save(); g.translate(b.x * K, b.y * K); g.rotate(b.a); g.drawImage(im, -s / 2 * 1.06, -s / 2 * 1.06, s * 1.06, s * 1.06); g.restore(); } g.restore();
    q = g.createLinearGradient(-K * .5, -K * .8, -K * .1, -K * .3); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(-K * .4, -K * .58, K * .36, K * .16, -.62, 0, 7); g.fill();
  }
}

/* ---------- the hall ---------- */
class HallView {
  constructor(conn, snap) {
    this.conn = conn; this.solo = conn.kind === 'solo'; this.game = 'bingo'; this.t = snap.table; this.me = snap.you; this.q = []; this.dead = false; this.busy = false; this.min = snap.table.rules.min; this.tier = snap.table.tier; this.look = snap.table.rules.look;
    this.hall = snap.hall; this.sheets = []; this.cards = []; this.called = new Set(); this.balls = []; this.i = -1; this.sess = null; this.playing = false; this.view = 0; this.wins = {}; this.cash0 = wallet; this.shownCash = wallet; this.pace = BG_PACE[bgSet('Pace')] ? bgSet('Pace') : 'wait'; this.asked = true;
    const L = Object.assign({ sess: 'last', packs: { blue: 1 } }, settings.bgLast || {}); this.pick = { sess: Bingo.SESSIONS[L.sess] && this.open(L.sess) ? L.sess : 'last', packs: {} }; this.pick.packs = Bingo.cleanPacks(this.pick.sess, L.packs); this.pick.x = Bingo.cleanX(this.pick.sess, L.x, k => this.openX(k)); this.plan = []; this.x = {}; this.dtab = 'paper'; this.daubed = 0;
  }
  myChips() { return 0; }
  updBank() { this.shownCash = wallet; this.renderCash(); if (this.desk) this.renderDesk(); }
  where() { return Net.whereOf(this.conn); }
  act(a, x) { this.conn.send(Object.assign({ t: 'act', a }, x || {})); }
  netStatus() { /* a hall of your own runs in the page */ }
  onError(m) { toast(m.msg); if (this.paying) { wallet = m2(wallet + this.paying); this.paying = 0; setEscrow(0); save(); this.updBank(); } this.asked = false; if (this.desk) this.renderDesk(); }
  open(k) { const S = Bingo.SESSIONS[k]; return !Prog.lock('bingo', S.k) || (toolsOn && this.allOpen); }
  openX(k) { return !Prog.lock('bingo', k) || (toolsOn && this.allOpen); } // the special games
  ink() { const d = this.dau; return (d.ink === 'prism' ? 'prism' + this.balls.length % BG_PRISM.length : d.ink) + ':' + d.shape; }
  setDaub() { this.dau = myDaub(); inkSet(this.ink()); if (this.daub) this.daub.querySelector('img').src = ART['bg-daub-' + this.dau.ink] || ART['bg-daub-blue']; }
  // ---------- building the room ----------
  mount() {
    S.game = this; Friends.doing('solo'); document.body.classList.add('attable'); const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden'); wrap.className = 'bgwrap'; const T = TIERS[this.look], el = this.el = S.el = h('div', 'bgroom look-' + this.look); el.style.setProperty('--tr', T.trim); wrap.appendChild(el);
    el.innerHTML = `<div class="bgback" aria-hidden="true"><img src="${ART['bg-hall']}" alt=""><u></u></div>
      <div class="sbar bgbar"><button class="hb" data-k="leave" aria-label="Leave the hall">${IC.back}<span class="t">Leave</span></button>${stageCoin(this.look)}<div class="ttl">Summit Bingo<span class="slroom" id="bgsub"></span></div>${xpPill()}
        ${toolsOn ? '<button class="hb bgtl" data-k="tools" aria-label="Bingo test tools">Tools</button>' : ''}<button class="hb" data-k="rules" aria-label="How to play and prizes">${IC.odds}<span class="t">How to play</span></button><button class="hb" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>${FullS.can() ? `<button class="hb bgfs" data-k="full" aria-label="Full screen">${IC.full}</button>` : ''}
        <div class="scash"><span>Cash</span><b id="bgcash"></b><em id="bgsess"></em></div></div>
      <aside class="bgl"><div class="bgstage" aria-hidden="true"><canvas class="bgcall"></canvas><canvas class="bgdrum"></canvas><img src="${ART['bg-counter']}" alt="" draggable="false"></div><div class="bgnow" role="status" aria-live="polite"></div><div class="bglast" aria-label="Last balls"></div><button class="bgpat" data-k="board" aria-label="The pattern"></button><p class="bgsay">${BG_HELLO[Math.floor(Math.random() * BG_HELLO.length)]}</p><button class="bgpots" data-k="special" aria-label="The growing pots"></button></aside>
      <main class="bgm"><div class="bgboard" aria-label="Called numbers"></div><div class="bgtabs"></div><div class="bgtable"></div></main>
      <aside class="bgr"><div class="bgprog"></div><div class="bghall"></div></aside>
      <div class="bgdeck"></div><div class="bgover"></div><div class="bgdaub" aria-hidden="true"><img src="" alt="" draggable="false"></div>`;
    this.tableEl = el.querySelector('.bgtable'); this.over = el.querySelector('.bgover'); this.daub = el.querySelector('.bgdaub'); this.drum = new BgDrum(el.querySelector('.bgdrum')); this.cv0 = el.querySelector('.bgcall'); this.host = new Caller(this.cv0, { view: [-26, -104, 640, 802] }); this.setDaub(); HallSnd.start(); setTimeout(() => { if (!this.dead && this.desk) this.host.welcome(); }, 700);
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) this.press(b.dataset.k, b); });
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e)); for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => this.up(e, k)); el.addEventListener('pointerleave', () => this.showDaub(null)); el.addEventListener('contextmenu', e => { if (e.target.closest('.bgs')) e.preventDefault(); });
    if (window.ResizeObserver) { this.ro = new ResizeObserver(() => { const T = this.tableEl, k = T.clientWidth + 'x' + T.clientHeight; if (!this.dead && k !== this.tsz) { this.tsz = k; this.place(); } }); this.ro.observe(this.tableEl); } // the panels around the paper can grow or shrink
    this.board(); this.renderAll(); this.openDesk(); this.fit(); document.title = 'Summit Bingo · Altitude Casino'; this.hintT = setInterval(() => { if (!this.playing) return; const H = this.hintMs(), n = performance.now(); for (const s of this.sheets) if (!s.live && H && s.cards.some(c => Object.entries(c.owe).some(([q, t]) => !((c.ink >> q) & 1) && n - t > H))) this.touch(s); }, 400);
    this.loop();
  }
  destroy() { if (!this.dead) creditRewards(this.q || []); this.dead = true; this.handOver(); HallSnd.stop(); this.host && this.host.stop(); clearTimeout(this.sayT); if (this.ro) this.ro.disconnect(); this.drum && this.drum.stop(); clearInterval(this.hintT); clearTimeout(this.gt); if (this.wake) this.wake(); if (this.openGate) this.openGate(); if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
  leave() {
    if (!this.playing) { this.dead = true; this.conn.send({ t: 'leave' }); return; }
    const es = escrow(), back = es ? es.amount : 0;
    openModal('Leave the hall?', [{ name: 'Leave', html: () => `<p>The page you’re on is played out for you, and anything it wins is yours. Pages you haven’t started are refunded${back ? ` (your paper is worth up to ${money(back)} right now)` : ''}.</p><div class="row end"><button class="btn-o" id="bg-stay">Stay</button><button class="btn-g" id="bg-go">Leave</button></div>`,
      after: el => { el.querySelector('#bg-stay').onclick = () => closeModal(); el.querySelector('#bg-go').onclick = () => { closeModal(); this.conn.send({ t: 'leave' }); }; } }]);
  }
  onPots() { if (this.dead) return; if (!this.playing) this.pots = null; this.renderPots(); if (this.desk) this.renderDesk(); }
  handOver() { if (this.daubed) { Ach.hand(this.daubed); this.daubed = 0; } } // the squares you stamped, for the By Hand achievement
  // the caller steps into a window on phones, where he has no corner of his own; on a computer he stays behind his counter
  cast(el, view = [4, -8, 592, 520]) { if (this.o === 'L' || !el || (this.o === 'S' && !el.classList.contains('lucky'))) return; const c = h('canvas', 'bgcall in'); el.prepend(c); this.host.cv = c; this.host.view = view; }
  uncast() { if (this.host.cv === this.cv0) return; this.host.cv = this.cv0; this.host.view = [-26, -104, 640, 802]; }
  // somebody at your table says something
  chat(kind, pid) {
    if (!bgSet('Talk', true) || this.o !== 'L' || this.rush) return; const L = (this.hall || []).filter(p => p.bot && (!pid || p.pid === pid)), p = L[Math.floor(Math.random() * L.length)]; if (!p) return; const r = [...this.el.querySelectorAll('.bhp')].find(x => x.dataset.p === p.pid), s = r && r.querySelector('small'); if (!s) return; if (s.dataset.t == null) s.dataset.t = s.textContent;
    s.textContent = BG_SAY[kind][Math.floor(Math.random() * BG_SAY[kind].length)]; r.classList.add('talks'); clearTimeout(this.sayT); this.sayT = setTimeout(() => this.el.querySelectorAll('.bhp.talks').forEach(q => { q.classList.remove('talks'); const z = q.querySelector('small'); z.textContent = z.dataset.t || ''; }), 2800);
  }
  // ---------- layout: L a computer or a tablet on its side, P upright, S a phone on its side ----------
  fit() {
    if (!this.el || this.dead) return; const w = innerWidth, hh = innerHeight, o = w > hh && hh < 560 ? 'S' : w / hh > 1.12 && w >= 900 ? 'L' : 'P', z = o === 'L' ? Math.max(.82, Math.min(hh / 860, w / 1500)) * (settings.textScale > 1 ? 1.06 : 1) : o === 'P' ? Math.max(1, Math.min(1.9, w / 520)) : 1;
    this.o = o; this.el.dataset.o = o; this.el.style.setProperty('--z', z.toFixed(3)); this.z = z; this.el.style.setProperty('--sz', o === 'S' ? Math.min(1, hh / 390, w / 780).toFixed(3) : 1); this.el.classList.toggle('desk', !!this.desk); this.place(); if (this.bigSheet) this.placeBig(); this.renderDeck();
  }
  shown() { const n = this.sheets.length; return this.o === 'L' ? Math.min(3, n) : this.o === 'P' && innerWidth >= 700 ? Math.min(2, n) : Math.min(1, n); } // how many sheets lie in front of you
  visible() { const k = this.shown(), a = Math.min(this.view, Math.max(0, this.sheets.length - k)); return this.sheets.slice(a, a + k); }
  place() {
    const T = this.tableEl; if (!T) return; const V = this.visible(), r = [T.clientWidth, T.clientHeight]; this.el.classList.toggle('tabs', this.sheets.length > this.shown()); if (this.el.classList.contains('tabs')) r[1] = T.clientHeight;
    for (const s of this.sheets) if (!V.includes(s) && s.cv.parentNode) s.cv.remove(); if (!V.length || r[0] < 40) return this.renderTabs();
    const pad = this.o === 'L' ? 20 * this.z : 5, P = BgSheet.planMix(r[0] - 2 * pad, r[1] - 2 * pad, V, 92 * Math.max(1, this.z)); T.style.setProperty('--a', P.a);
    V.forEach((s, i) => { const [c, q] = P.S[i]; if (s.cw !== P.cw || s.ch !== P.ch || s.cols !== c || s.rows !== q) s.size(P.cw, P.ch, c, q); if (T.children[i] !== s.cv) T.insertBefore(s.cv, T.children[i] || null); this.touch(s); }); this.renderTabs();
  }
  touch(s) { s.dirty = true; if (!this.raf) this.raf = requestAnimationFrame(() => this.paint()); }
  paint() {
    this.raf = 0; if (this.dead) return; const now = performance.now(), O = { ink: this.ink(), hint: this.hintMs(), on: this.playing, all: this.showOwed }; let more = false;
    for (const s of this.visible().concat(this.bigSheet || [])) if (s.dirty || s.live) { s.dirty = false; s.live = s.paint(now, s === this.bigSheet ? Object.assign({}, O, { hint: 1 }) : O); more = more || s.live; }
    if (more && !this.raf) this.raf = requestAnimationFrame(() => this.paint());
  }
  hintMs() { return bgSet('Hint', true) ? 8000 : 0; }
  // ---------- panels ----------
  renderAll() { this.renderCash(); this.renderPots(); this.renderProg(); this.renderHall(); this.renderPat(); this.renderDeck(); const s = this.el.querySelector('#bgsub'); if (s) s.textContent = `Stage ${this.tier + 1} · ${this.sess ? Bingo.sessOf(this.sess).name : PROG.tiers[this.tier].name}`; }
  renderCash() { const c = this.el && this.el.querySelector('#bgcash'); if (!c) return; c.textContent = money(this.shownCash); const d = m2(this.shownCash - this.cash0), s = this.el.querySelector('#bgsess'); s.innerHTML = this.sess ? `${d >= 0 ? '+' : '−'}${money(Math.abs(d))}<i class="ss"> this visit</i>` : ''; s.className = d > 0 ? 'up' : d < 0 ? 'down' : ''; }
  board() { this.el.querySelector('.bgboard').innerHTML = [...'BINGO'].map((l, r) => `<div class="bbr" style="--lc:${BGL[l]}"><b>${l}</b>${Array.from({ length: 15 }, (_, i) => `<i data-n="${r * 15 + i + 1}">${r * 15 + i + 1}</i>`).join('')}</div>`).join(''); }
  lightBoard() { const last = this.balls[this.balls.length - 1]; this.el.querySelectorAll('.bgboard i').forEach(i => { const n = +i.dataset.n; i.className = this.called.has(n) ? n === last ? 'on now' : 'on' : ''; }); }
  renderBalls() {
    const B = this.balls, n = B[B.length - 1], now = this.el.querySelector('.bgnow'), L = this.el.querySelector('.bglast');
    if (n == null) { now.innerHTML = `<span class="bgwait">${this.playing ? 'Get ready' : ''}</span>`; L.innerHTML = ''; return; }
    now.innerHTML = ballHTML(n, 'big pop') + (this.wild != null ? `<em class="bwild">All ${this.wild}s are wild</em>` : ''); now.setAttribute('aria-label', Bingo.callOf(n)); L.innerHTML = B.slice(-6, -1).reverse().map(x => ballHTML(x, 'sm')).join('');
  }
  renderPat() {
    const p = this.el.querySelector('.bgpat'), g = this.g; if (!g) { p.innerHTML = ''; p.style.visibility = 'hidden'; return; } p.style.visibility = ''; const W = Bingo.PATTERNS[g.pat].ways, mine = g.strip ? Object.keys(g.prizes) : [...new Set(this.cards.filter(c => !c.strip).map(c => c.col))], X = this.potNow();
    p.innerHTML = `${patGrid(W[0])}<span class="bpt"><small>${g.strip === 'sp' ? 'The race goes on' : `Game ${g.g}${g.cov > 0 || g.strip ? '' : ` · page ${g.page}`}`}</small><b>${g.name}</b><span class="bprs">${mine.map(c => `<i style="--pc:${BGP[c].c}">${money(g.prizes[c])}</i>`).join('')}</span>${X || this.lucky ? `<span class="bpx">${X ? `<em class="${X.k}">Pot ${money(X.amt)} <u>${X.txt}</u></em>` : ''}${this.lucky ? `<em class="lb">★ ${Bingo.callOf(this.lucky)}</em>` : ''}</span>` : ''}</span>`; clearInterval(this.patT); let i = 0; const G = p.querySelectorAll('.bgp i');
    if (W.length > 1 && !settings.rm) { const st = Math.max(1, Math.floor(W.length / 12)); this.patT = setInterval(() => { if (this.dead) return clearInterval(this.patT); i = (i + st) % W.length; G.forEach((x, q) => x.classList.toggle('on', !!((W[i] >> q) & 1))); }, 1100); }
  }
  renderProg() {
    const S = Bingo.sessOf(this.sess || this.pick.sess), P = this.el.querySelector('.bgprog'), K = this.pick, L = this.sess && !this.desk ? this.plan : Bingo.planOf(S.k, K.x.dn, K.x.sp), at = this.desk ? -1 : this.k; P.classList.toggle('many', L.length > 14);
    P.innerHTML = `<h4>${S.name}</h4><ol>${L.map((id, i) => { const w = this.wins[id], X = Bingo.SPECIAL[id], g = X ? { g: id === 'dn' ? 8 : '', name: id === 'dn' ? X.name : 'Summit Pot', x: 1, cov: -1, cont: id === 'sp' } : S.games[id]; return `<li class="${i === at && !(w && id === 'sp') ? 'on' : i < at || w ? 'done' : ''}${g.cont ? ' cont' : ''}${w && w.me ? ' me' : ''}${X ? ' x-' + id : ''}"><i>${g.cov > 0 ? '' : g.g}</i><span>${g.name}${g.wild ? ' <small>wild</small>' : ''}</span><em>${w ? esc(w.who) : g.x > 1 ? '×' + g.x : ''}</em></li>`; }).join('')}</ol>`;
  }
  renderHall() {
    const H = this.el.querySelector('.bghall'); H.innerHTML = `<h4>At your table</h4>${(this.hall || []).map(p => { const n = (this.near || {})[p.pid]; return `<div class="bhp${p.pid === this.me ? ' me' : ''}${n === 1 ? ' hot' : ''}" data-p="${esc(p.pid)}">${avatarHTML(p.avatar, '', p.cos)}<span><b>${esc(p.name)}</b><small>${p.n ? `${p.n} cards` : p.bot ? 'Regular' : ''}</small></span><em>${n == null ? '' : n === 1 ? '1 away' : n + ' to go'}</em></div>`; }).join('')}${this.folks ? `<p>${this.room} cards in the hall, held by ${this.folks} people.</p>` : ''}`;
  }
  // ---------- the pots and the Lucky Ball ----------
  potAmt(k) { const v = this.playing && this.pots ? this.pots[k] * this.min : BingoPots.amt(k, this.min); return Math.floor(v + 1e-6); } // the meters show whole dollars, a win pays to the cent
  // the pot you're racing for right now, if you hold a strip: its amount and how many balls are left for it
  potNow() { const g = this.g, k = !g || !this.playing ? null : g.strip || (g.page === 6 && this.x.sp && !this.wins.sp ? 'sp' : null); if (!k || !this.x[k]) return null; const D = Bingo.SPECIAL[k], n = this.called.size, left = D.balls - n; return { k, amt: this.potAmt(k), n, left, txt: left > 0 ? `${left} ball${left > 1 ? 's' : ''} left` : 'missed' }; }
  renderPots() {
    const P = this.el && this.el.querySelector('.bgpots'); if (!P) return; const X = this.potNow(), row = k => { const D = Bingo.SPECIAL[k], on = X && X.k === k, own = this.playing ? this.x[k] : 0; return `<span class="bpo ${k}${on ? ' on' : ''}${on && X.left <= 0 ? ' gone' : ''}"><img src="${ART['bg-x-' + k]}" alt=""><span><b>${k === 'sp' ? 'Summit Pot' : D.name}</b><small>${on ? (X.left > 0 ? `${X.left} ball${X.left > 1 ? 's' : ''} left to win it` : 'Playing on for the prize') : own ? `${own} strip${own > 1 ? 's' : ''} · ${D.balls} balls or fewer` : `Full card in ${D.balls} balls`}</small></span><em>${money(this.potAmt(k))}</em></span>`; };
    P.innerHTML = `${row('dn')}${row('sp')}${this.playing && this.lucky ? `<span class="bpo lb on">${ballHTML(this.lucky, 'sm')}<span><b>Lucky Ball</b><small>Won on ${Bingo.callOf(this.lucky)}? You get paid</small></span><em>${money(this.luckyPay())}</em></span>` : ''}`;
  }
  luckyPay() { return m2(Bingo.luckyPays(this.sess || this.pick.sess) * this.min); }
  setNear(L) { this.near = {}; for (const [p, n] of L || []) this.near[p] = n; this.el.querySelectorAll('.bhp').forEach(r => { const n = this.near[r.dataset.p]; r.classList.toggle('hot', n === 1); r.querySelector('em').textContent = n == null ? '' : n === 1 ? '1 away' : n + ' to go'; }); }
  renderTabs() {
    const T = this.el.querySelector('.bgtabs'), n = this.sheets.length, k = this.shown(); if (n <= k || !this.playing) { T.innerHTML = ''; return; } const V = this.visible();
    T.innerHTML = this.sheets.map((s, i) => { const nd = Math.min(...s.cards.map(c => c.off || c.need == null ? 99 : c.need)), ow = s.cards.some(c => (c.called & ~c.ink) !== 0); return `<button data-k="tab" data-i="${i}" class="${V.includes(s) ? 'on' : ''}${nd === 1 ? ' hot' : ''}" style="--pc:${BGP[s.cards[0].col].c}">${s.o.strip ? 'Pot' : i + 1}${ow && !V.includes(s) ? '<u></u>' : ''}<small>${nd < 5 ? nd + ' away' : ''}</small></button>`; }).join('') + (this.sheets.filter(s => !s.o.strip).length > 1 ? '<button data-k="sort" class="bsrt">Closest first</button>' : '');
  }
  renderDeck() {
    const D = this.el.querySelector('.bgdeck'), L = this.o === 'L', P = BG_PACE[this.pace]; if (this.desk || !this.playing) { D.innerHTML = ''; return; } const can = !!this.openGate;
    D.innerHTML = `<div class="bdl"><button class="bgb" data-k="opts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg><span>Options</span></button>${L ? `<button class="bgb" data-k="pace"><span><small>Pace</small>${P.name}</span></button>` : ''}</div>
      <button class="bgshout${this.canShout ? ' hot' : ''}" data-k="shout"><span>BINGO</span></button>
      <div class="bdr">${this.o !== 'P' ? `<button class="bgb" data-k="pause" aria-pressed="${!!this.paused}"><span>${this.paused ? 'Go on' : 'Pause'}</span></button>` : ''}<button class="bgb nx" data-k="next" ${can ? '' : 'disabled'}><span>Next ball</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l9 7-9 7zM18 5v14"/></svg></button></div>`;
  }
  gateBtn() { const b = this.el.querySelector('.bgdeck .nx'); if (b) b.disabled = !this.openGate; }
  // ---------- picking a session and buying paper ----------
  openDesk() { this.desk = true; this.playing = false; this.g = null; this.i = -1; this.k = -1; this.wins = {}; this.near = {}; this.folks = 0; this.sheets = []; this.cards = []; this.balls = []; this.lucky = 0; this.x = {}; this.pots = null; this.called.clear(); this.tableEl.innerHTML = ''; this.lightBoard(); this.renderBalls(); this.renderAll(); this.renderDesk(); this.el.classList.add('desk'); this.renderTabs(); }
  cost() { return m2(Bingo.costOf(this.pick.sess, this.pick.packs, this.min) + Bingo.xCost(this.pick.x, this.min)); }
  renderDesk() {
    const K = this.pick, S0 = Bingo.SESSIONS, S = S0[K.sess], min = this.min; K.packs = Bingo.cleanPacks(K.sess, K.packs); K.x = Bingo.cleanX(K.sess, K.x, k => this.openX(k)); const paper = Bingo.costOf(K.sess, K.packs, min), cost = this.cost(), n = Bingo.cardsOf(K.sess, K.packs).length, last = settings.bgLast && settings.bgLast.packs, lc = last && Bingo.cleanPacks(K.sess, last), lx = Bingo.cleanX(K.sess, (settings.bgLast || {}).x, k => this.openX(k)), same = lc && Object.keys(lc).length && JSON.stringify([lc, lx]) !== JSON.stringify([K.packs, K.x]), xn = Object.values(K.x).reduce((a, b) => a + b, 0);
    const c1 = c => Bingo.prizeOf(K.sess, S.games.findIndex(g => g.cov === 0), c, min), xs = [...new Set(S.games.filter(g => g.cov < 0).map(g => g.x))].sort(), tab = this.o === 'L' ? '' : this.dtab, step = (k, c, v, no, nm) => `<span class="bst"><button data-k="${k}l" data-c="${c}" ${v ? '' : 'disabled'} aria-label="One less: ${nm}">−</button><b>${v}</b><button data-k="${k}m" data-c="${c}" ${no ? 'disabled' : ''} aria-label="One more: ${nm}">+</button></span>`;
    const papers = `<div class="bdpl">${S.papers.map(c => { const mix = Bingo.mixOf(K.sess, c), k = K.packs[c] || 0; return `<div class="bpk${k ? ' has' : ''}"><span class="bsw">${[...new Set(mix)].map(x => `<i style="--p:${BGP[x].p};--c:${BGP[x].c};--l:${BGP[x].l}"></i>`).join('')}</span><span class="bpn"><b>${Bingo.PAPER[c].name}</b><small>${mix.length} cards a page</small></span>
          <span class="bpz">${c === 'rainbow' ? '<b>Mixed</b><small>each card pays its color</small>' : `<b>${xs.map(x => money(Bingo.PRIZE[c] * x * min)).slice(0, 2).join(' / ')}</b><small>a game · coverall ${money(c1(c))}</small>`}</span><span class="bpc">${money(Bingo.packPrice(K.sess, c, min))}</span>${step('p', c, k, n + mix.length > Bingo.MAX_CARDS, Bingo.PAPER[c].name + ' pack')}</div>`; }).join('')}</div>`;
    const special = `<div class="bxs">${Object.values(Bingo.SPECIAL).map(D => { const k = D.k, op = this.openX(k), fits = k !== 'dn' || Bingo.hasDn(K.sess), v = K.x[k] || 0, lv = PROG.games['bingo:' + k]; return `<div class="bxc x-${k}${v ? ' has' : ''}${op ? '' : ' shut'}${fits ? '' : ' no'}"><img src="${ART['bg-x-' + k]}" alt="" draggable="false"><div class="bxt"><b>${D.name}</b>${k === 'lb' ? `<em>${money(m2(Bingo.luckyPays(K.sess) * min))}<small> each time</small></em><small>A game won on your number pays you, whoever wins it</small>` : `<em>${money(this.potAmt(k))}<small> pot</small></em><small>${k === 'dn' ? 'Game 8' : 'With the last page'}. Full card wins ${money(D.prize * min)}, and the pot in ${D.balls} balls or fewer</small>`}</div>
          <div class="bxb"><span class="bpc">${money(D.p * min)}<small>${k === 'lb' ? 'a ticket' : '3 cards'}</small></span>${!op ? `<span class="bxl">Level ${lv}</span>` : !fits ? '<span class="bxl">Full sessions only</span>' : step('x', k, v, v >= D.max, D.name)}</div></div>`; }).join('')}</div>`;
    const tabs = tab ? `<div class="bdt" role="tablist">${[['paper', 'Paper', n ? `${n} cards` : ''], ['special', 'Special games', xn ? `${xn} added` : this.openX('sp') ? money(this.potAmt('sp')) : '']].map(([k, a, b]) => `<button data-k="dtab" data-t="${k}" role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${a}${b ? `<small>${b}</small>` : ''}</button>`).join('')}</div>` : '';
    this.over.innerHTML = `<div class="bgdesk" role="dialog" aria-label="Pick a session and buy paper"><section class="bds"><h3>Pick a session</h3><div class="bdsl">${Object.values(S0).map(s => { const op = this.open(s.k); return `<button data-k="sess" data-s="${s.k}" class="${s.k === K.sess ? 'on' : ''}${op ? '' : ' shut'}" aria-pressed="${s.k === K.sess}"><b>${s.name}</b><small>${op ? s.line : `Opens at level ${s.lvl}`}</small></button>`; }).join('')}</div></section>
      <section class="bdp">${tabs || `<h3>Buy your paper <small>${S.line}. ${S.pages.length} page${S.pages.length > 1 ? 's' : ''}.</small></h3>`}${tab === 'special' ? special : papers}${tab ? '' : `</section><section class="bdx"><h3>Special games <small>The pots grow until somebody wins them.</small></h3>${special}`}
        <div class="bdft"><div><b>${money(cost)}</b><small>${n ? `${n} cards a page${xn ? `, ${money(m2(cost - paper))} extras` : ''}` : 'Up to 30 cards a page'}</small></div>${same ? '<button class="btn-o" data-k="same">Same as last time</button>' : ''}<button class="btn-g" data-k="buy" ${paper > 0 ? '' : 'disabled'}>${cost > wallet + 1e-9 ? 'Not enough cash' : paper > 0 ? 'Start the session' : 'Pick some paper'}</button></div></section></div>`;
  }
  buy() {
    const K = this.pick, cost = this.cost(); if (!(Bingo.costOf(K.sess, K.packs, this.min) > 0) || this.playing || this.paying) return; if (!this.open(K.sess)) return toast(`${Bingo.SESSIONS[K.sess].name} opens at level ${Bingo.SESSIONS[K.sess].lvl}.`);
    if (cost > wallet + 1e-9) { toast(chipsTotal(chips) >= cost - wallet ? 'Paper is paid in cash. Turn some chips back into cash at the Cashier.' : 'You don’t have that much cash. Try fewer packs.'); return; }
    wallet = m2(wallet - cost); this.paying = cost; setEscrow(cost, this.where(), 'bingo'); settings.bgLast = { sess: K.sess, packs: Object.assign({}, K.packs), x: Object.assign({}, K.x) }; econ.comps = (econ.comps || 0) + cost * .01; this.sessPaid = cost; this.sessWon = 0; this.stampN = 0; this.gameWins = 0; this.xpGot = 0; this.bestBall = null; save(); Snd.cash(); this.shownCash = wallet; this.renderCash(); bgSay(' ');
    this.packs = Object.assign({}, K.packs); if (this.allOpen) this.act('tool', { do: 'all' }); this.myX = Object.assign({}, K.x); const pots = BingoPots.vals(); BingoPots.buy(K.x); this.act('paper', { sess: K.sess, packs: K.packs, x: K.x, pots, paid: cost });
  }
  // ---------- what the hall sends ----------
  onMsg(m) {
    if (m.t !== 'ev') return;
    for (const e of m.evs) { // the money counts the moment it arrives; the screen catches up
if (e.t === 'start') { this.paying = 0; this.mSp = false; this.mPlan = e.plan; }
      if (e.t === 'bingo') { const p = e.pay && e.pay[this.me]; if (e.strip === 'sp') this.mSp = true; if (p) { wallet = m2(wallet + p); this.sessWon = m2((this.sessWon || 0) + p); } if (!this.free) { setEscrow(Bingo.worthFrom(this.sess || this.pick.sess, this.packs || {}, this.myX || {}, this.mPlan, e.k + (e.mid ? 0 : 1), this.min, this.mSp), this.where(), 'bingo'); if (e.pot && !this.free) BingoPots.hit(e.strip, e.wins.reduce((a, w) => a + (w.id === this.me ? w.pot || 0 : 0), 0)); } save(); }
      if (e.t === 'over') { setEscrow(0); save(); }
    }
    this.q.push(...m.evs); this.asked = false; if (this.openGate) this.openGate(); if (this.wake) this.wake();
  }
  async loop() {
    while (!this.dead) {
      if (this.q.length) { const e = this.q.shift(); try { await this.play(e); } catch (x) { console.error('bingo', e.t, x); } continue; }
      if (this.playing && !this.asked) { await this.gate(); if (this.dead) return; if (this.q.length) continue; this.asked = true; this.act('next'); }
      if (!this.q.length) await new Promise(r => { this.wake = r; }); this.wake = null;
    }
  }
  nap(ms) { return new Promise(r => setTimeout(r, this.dead ? 0 : this.rush ? ms * .12 : ms)); }
  // Between balls: until you've stamped every match in front of you ("Wait for me"), or the pace's time is up. Next ball always works.
  gate() {
    if (this.last !== 'ball') return this.nap(this.last === 'game' ? 350 : 150);
    return new Promise(res => { this.openGate = () => { clearTimeout(this.gt); this.openGate = null; this.gateBtn(); res(); }; this.gateBtn(); this.arm(); });
  }
  arm() { clearTimeout(this.gt); if (!this.openGate || this.paused) return; const P = BG_PACE[this.pace]; if (P.ms) this.gt = setTimeout(() => this.openGate && this.openGate(), Math.max(120, P.ms - (performance.now() - this.ballAt))); else this.check(); }
  owed() { const V = bgSet('Help', 1) > 0 ? this.visible() : this.sheets; return V.some(s => s.cards.some(c => !c.off && (c.called & ~c.ink) !== 0)); }
  check() { if (!this.openGate || this.paused || BG_PACE[this.pace].ms) return; clearTimeout(this.gt); if (this.owed()) return; this.gt = setTimeout(() => this.openGate && !this.owed() && this.openGate(), Math.max(this.ballHit ? 520 : 0, (this.ballHit ? 900 : 1500) - (performance.now() - this.ballAt))); }
  async play(e) {
    this.rush = this.q.filter(x => x.t === 'ball').length > 1;
    switch (e.t) {
      case 'start': this.desk = false; this.over.innerHTML = ''; this.el.classList.remove('desk'); this.playing = true; this.busy = true; this.sess = e.sess; this.hall = e.hall; this.folks = e.folks; this.room = e.room; this.wins = {}; this.i = -1; this.k = -1; this.paused = false; this.view = 0; this.plan = e.plan; this.pots = e.pots; this.lucky = 0; this.x = this.myX || {}; this.renderAll(); this.fit(); this.host.pose('rest'); return this.x.lb && e.lucky ? this.drawLucky(e.lucky) : undefined;
      case 'page': return this.turnPage(e);
      case 'game': return this.intro(e);
      case 'ball': return this.ball(e);
      case 'bingo': return this.bingo(e);
      case 'ach': { creditRewards([e]); setTimeout(() => Ach.show(), 900); return this.breathe(); }
      case 'xp': { creditRewards([e]); const a = e.awards && e.awards[this.me]; if (a) { const xp = Prog.shown(e.id, a.xp); this.xpGot += xp; xpFloat(xp); } return this.breathe(); }
      case 'over': return this.night();
      case 'lucky': this.lucky = e.n; this.renderPots(); this.renderPat(); return;
      case 'coming': toast('Coming up: ' + e.list.map(n => Bingo.callOf(n)).join(', '), true); return;
      default: return;
    }
  }
  // a level-up banner waits for a quiet moment, and the hall waits for the banner
  async breathe() { this.busy = false; await this.nap(320); let k = 0; while (!this.dead && (LevelUp.busy || LevelUp._ms) && k++ < 90) await this.nap(200); this.busy = this.playing; }
  async turnPage(e) {
    const S = Bingo.sessOf(this.sess), quick = settings.rm || this.rush, old = this.visible().map(s => s.cv).filter(c => c.isConnected);
    if (old.length && !quick) { BgSnd.tear(); await Promise.all(old.map((c, i) => c.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-3%,-6%) rotate(-3deg)', opacity: 1, offset: .35 }, { transform: 'translate(-40%,-120%) rotate(-24deg)', opacity: 0 }], { duration: 520, delay: i * 70, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).finished.catch(() => {}))); } old.forEach(c => c.remove());
    this.handOver(); const mk = (L, k) => (L || []).map(c => Object.assign(bgCard(c), k ? { strip: k } : {})), pg = e.page === 'dn' ? [] : mk(e.cards), st = e.page === 'dn' ? mk(e.cards, 'dn') : mk(e.strip, 'sp'), no = 100000 + Math.floor(Math.random() * 899999), per = 6; this.cards = pg.concat(st); this.sheets = [];
    for (let i = 0; i < pg.length; i += per) this.sheets.push(new BgSheet(pg.slice(i, i + per), { title: `Page ${S.pages.indexOf(e.page) + 1} of ${S.pages.length}`, serial: 'No. ' + (no + i / per) })); for (let i = 0; i < st.length; i += per) this.sheets.push(new BgSheet(st.slice(i, i + per), { strip: st[0].strip, title: st[0].strip === 'dn' ? 'DOUBLE NUMBERS' : 'THE SUMMIT POT', serial: 'No. ' + (no + 40 + i / per) })); if (!this.rush && Math.random() < .6) setTimeout(() => this.chat('page'), 900);
    this.called.clear(); this.balls = []; this.wild = null; this.view = 0; this.lightBoard(); this.renderBalls(); this.setNear([]); this.tableEl.innerHTML = ''; this.place(); if (quick) return; BgSnd.drop();
    await Promise.all(this.visible().map((s, i) => s.cv.animate([{ transform: `translate(${30 + i * 10}%,70%) rotate(${9 - i * 4}deg)`, opacity: 0 }, { transform: 'translate(0,-1.5%) rotate(-.6deg)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: i * 90, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }).finished.catch(() => {})));
  }
  async intro(e) {
    this.g = e; this.i = e.i; this.k = e.k; this.last = 'game'; this.canShout = false; if (e.cov > 0) for (const c of this.cards) if (!c.strip && c.called === Bingo.FULL) c.off = true; if (e.i === 'sp') for (const c of this.cards) if (!c.strip) c.off = c.off || 'over'; for (const c of this.cards) { c.way = null; c.need = null; if (e.cont) this.away(c); } this.renderProg(); this.renderPat(); this.renderPots(); this.near1 = false; this.sheets.forEach(s => this.touch(s)); this.renderDeck(); if (this.rush) return;
    const W = Bingo.PATTERNS[e.pat].ways, D = Bingo.SPECIAL[e.strip], mine = [...new Set(this.cards.filter(c => !c.strip).map(c => c.col))], first = D ? (e.i === 'sp' ? 'The paper is done, the strips play on' : 'Your strip: two numbers in every square') : e.cont ? e.cov > 0 ? 'Keep your stamps: the next full card wins' : 'Same page: keep your stamps' : 'New page';
    this.over.innerHTML = `<button class="bgintro" data-k="skip" aria-label="Continue"><small>${D ? (e.i === 'sp' ? 'The race goes on' : 'Game 8') : e.cov > 0 ? 'Game 13 plays on' : `Game ${e.g}`}</small><h2>${e.name}</h2>${D ? `<img class="bgix" src="${ART['bg-x-' + e.strip]}" alt="">` : patGrid(W[0], 'xl')}<p>${D ? `The first full card in the hall wins ${money(m2(D.prize * this.min))}. ${this.called.size < D.balls ? `Do it in ${D.balls} balls or fewer and the pot is yours too.` : 'The pot is out of reach this time.'}` : e.wild ? 'The first ball sets the wild number: every number with the same last digit is called at once.' : Bingo.PATTERNS[e.pat].how}</p><div class="bprs">${D ? `<i style="--pc:${BGP[D.col].c}">The pot: <b>${money(this.potAmt(e.strip))}</b></i>` : mine.map(c => `<i style="--pc:${BGP[c].c}">${BGP[c].n} pays <b>${money(e.prizes[c])}</b></i>`).join('')}</div><em>${first}${e.x > 1 ? ` · pays ${e.x === 2 ? 'double' : 'triple'}` : ''}</em></button>`;
    this.cast(this.over.querySelector('.bgintro')); this.host.welcome(); bgSay(e.cov > 0 || e.i === 'sp' ? e.name : `Game ${e.g}. ${e.name}`); Snd.tone(0, 523, { dur: .3, gain: .025 }); Snd.tone(.1, 784, { dur: .4, gain: .025 }); let i = 0, G = this.over.querySelectorAll('.bgp i'), st = Math.max(1, Math.floor(W.length / 7)), t = W.length > 1 && !settings.rm ? setInterval(() => { i = (i + st) % W.length; G.forEach((x, q) => x.classList.toggle('on', !!((W[i] >> q) & 1))); }, 430) : 0;
    await new Promise(r => { const k = setTimeout(r, e.cont ? 2300 : 3000); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; clearInterval(t); this.uncast(); this.over.innerHTML = ''; this.host.pose('rest');
  }
  // before the first game: the number the whole hall is hoping for
  async drawLucky(n) {
    this.lucky = n; const pay = money(this.luckyPay()); this.renderPots(); if (this.rush) return; BgSnd.pop(); Snd.tone(.2, 784, { dur: .4, gain: .03 }); Snd.tone(.32, 1175, { dur: .6, gain: .03 }); this.over.innerHTML = `<button class="bgintro lucky" data-k="skip" aria-label="Continue"><small>The Lucky Ball for this session</small>${ballHTML(n, 'huge pop')}<h2>${Bingo.callOf(n)}</h2><p>Every time a game is won on ${Bingo.callOf(n)}, by anyone in the hall, your ticket pays ${pay}.</p></button>`; this.cast(this.over.querySelector('.bgintro')); this.host.call(n, true); bgSay(`The lucky ball is ${Bingo.letterOf(n)}, ${n}`);
    await new Promise(r => { const k = setTimeout(r, 3400); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; this.uncast(); this.over.innerHTML = '';
  }
  async ball(e) {
    this.last = 'ball'; this.ballAt = performance.now(); const ns = [e.n].concat(e.also || []); if (e.wild != null) this.wild = e.wild; ns.forEach(n => this.called.add(n)); this.balls.push(e.n); this.ballHit = false;
    const V = this.visible(), help = bgSet('Help', 1), auto = [];
    for (const s of this.sheets) for (const c of s.cards) { let hit = false; if (c.strip && c.off) continue; for (let q = 0; q < 25; q++) if (q !== 12 && !((c.called >> q) & 1) && (ns.includes(c.nums[q]) || (c.alt && ns.includes(c.alt[q])))) { c.called |= 1 << q; c.owe[q] = this.ballAt; hit = true; if (help === 2 || (help === 1 && !V.includes(s))) auto.push([s, c, q]); else this.ballHit = true; } if (hit) this.touch(s); this.away(c); }
    this.renderBalls(); this.lightBoard(); if (this.potNow()) { this.renderPots(); this.renderPat(); } if (this.rush) { for (const [s, c, q] of auto) this.stamp(s, c, q, 0, 0, true); this.setNear(e.near); return; }
    BgSnd.pop(); this.host.call(e.n, e.wild != null); if (e.wild != null) bgSay(`${Bingo.letterOf(e.n)}, ${e.n}. All ${e.wild}s are wild.`); else bgSay(`${Bingo.letterOf(e.n)}, ${e.n}`); const nb = this.el.querySelector('.bgnow .bgball'); if (nb && !settings.rm) nb.animate([{ transform: 'translateY(-60%) scale(.35)', opacity: 0 }, { transform: 'translateY(4%) scale(1.06)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
    auto.forEach(([s, c, q], i) => setTimeout(() => { if (!this.dead) this.stamp(s, c, q, (Math.random() - .5) * .2, (Math.random() - .5) * .16, true); }, 260 + i * (help === 2 ? 130 : 50))); if (auto.length && help === 2) await this.nap(300 + auto.length * 130);
    this.setNear(e.near); this.renderTabs(); const o1 = (this.hall || []).filter(p => p.bot && (this.near || {})[p.pid] === 1); if (!this.near1 && this.cards.some(c => c.need === 1 && !c.off)) { this.near1 = true; BgSnd.close(); setTimeout(() => { if (!this.dead && this.last === 'ball') { this.host.close(); HallSnd.ooh(); } }, 1050); } else if (o1.length && Math.random() < .22) this.chat('one', o1[Math.floor(Math.random() * o1.length)].pid);
  }
  away(c) { if (!this.g || c.off) { c.need = null; return; } const a = Bingo.away(c.strip ? 'cover' : this.g.pat, c.called); c.need = a.n; c.miss = a.n ? a.way & ~c.called : 0; }
  // ---------- the dauber ----------
  stamp(s, c, q, dx, dy, auto) {
    if ((c.ink >> q) & 1 && q !== 12) return false; if (q === 12 && c.stamps.some(x => x.q === 12)) return false; c.ink |= 1 << q; delete c.owe[q];
    c.stamps.push({ q, i: this.ink(), dx: Math.max(-.24, Math.min(.24, dx)), dy: Math.max(-.2, Math.min(.2, dy)), v: Math.floor(Math.random() * 10), r: Math.random() * 6.28, k: .95 + Math.random() * .1, f: .96 + Math.random() * .08, t: performance.now() });
    this.touch(s); if (this.bigSheet && this.bigSheet !== s && this.bigSheet.cards[0] === c) this.touch(this.bigSheet); for (const x of this.sheets) if (x !== s && x.cards.includes(c)) this.touch(x);
    if (this.sheets.length > this.shown()) { clearTimeout(this.tt); this.tt = setTimeout(() => { if (!this.dead) this.renderTabs(); }, 90); } BgSnd.thump(auto ? .4 : 1); if (!auto) { this.stampN = (this.stampN || 0) + 1; const B = bgStats(); B.hand++; if (++this.daubed >= 40) this.handOver(); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* no buzzer */ } } this.check(); if (this.onStamp) this.onStamp(); return true;
  }
  sheetAt(e) { const t = e.target; return t && t.sheet ? t.sheet : null; }
  pt(e, s) { const r = s.cv.getBoundingClientRect(); return [(e.clientX - r.left) * s.W / r.width, (e.clientY - r.top) * s.H / r.height]; }
  down(e) {
    const s = this.sheetAt(e); if (!s || (e.button != null && e.button > 0)) return; e.preventDefault(); Snd.ok(); const [x, y] = this.pt(e, s), touch = e.pointerType !== 'mouse', H = s.hit(x, y, touch ? .36 : .14), ok = H && H.q >= 0 && (H.q === 12 ? !H.c.stamps.some(k => k.q === 12) : !((H.c.ink >> H.q) & 1));
    this.pd = { id: e.pointerId, s, x: e.clientX, y: e.clientY, t: performance.now(), daub: ok || !touch, touch }; this.showDaub(e, true);
    if (ok) this.stamp(s, H.c, H.q, H.dx, H.dy); else if (H && H.q >= 0) BgSnd.thump(.25); else { s.dry = { x, y, t: performance.now() }; this.touch(s); BgSnd.dry(); }
  }
  move(e) {
    const s = this.sheetAt(e), p = this.pd; if (e.pointerType === 'mouse' || (p && p.id === e.pointerId)) this.showDaub(s || (p && p.id === e.pointerId) ? e : null, !!(p && p.id === e.pointerId)); if (!p || p.id !== e.pointerId || !p.daub) return;
    const t = document.elementFromPoint(e.clientX, e.clientY), q = t && t.sheet; if (!q) return; const [x, y] = this.pt(e, q), H = q.hit(x, y); if (H && H.q >= 0 && H.q !== 12 && !((H.c.ink >> H.q) & 1)) this.stamp(q, H.c, H.q, H.dx, H.dy); // hold and slide: every called square you cross
  }
  up(e) {
    const p = this.pd; if (!p || p.id !== e.pointerId) return; this.pd = null; if (p.touch) { this.daub.classList.remove('dn'); clearTimeout(this.dt); this.dt = setTimeout(() => this.showDaub(null), 200); } else this.daub.classList.remove('dn');
    const dx = e.clientX - p.x; if (p.touch && !p.daub && Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(e.clientY - p.y)) this.flip(dx < 0 ? 1 : -1); // a swipe that didn't start on a number to stamp turns to your next cards
  }
  showDaub(e, dn) {
    const D = this.daub; if (!e || settings.bgNoBottle) { D.classList.remove('on', 'dn'); return; } clearTimeout(this.dt); const s = this.pd ? this.pd.s : this.sheetAt(e), k = (s && s.cw ? Math.max(38, Math.min(84, Math.min(s.cw, s.ch * 1.15))) : 50) * (e.pointerType === 'mouse' ? 3.1 : 3.4); D.style.setProperty('--dw', k + 'px'); D.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; D.classList.add('on'); D.classList.toggle('dn', !!dn);
  }
  flip(d) { const n = this.sheets.length - this.shown(); if (n <= 0) return; const v = Math.max(0, Math.min(n, this.view + d)); if (v === this.view) return; this.view = v; BgSnd.drop(); this.place(); if (!settings.rm) this.visible().forEach(s => s.cv.animate([{ transform: `translateX(${d * 40}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' })); this.check(); }
  sortCards() { const L = this.cards.filter(c => !c.strip).sort((a, b) => (a.off ? 99 : a.need) - (b.off ? 99 : b.need)); this.sheets.filter(s => !s.o.strip).forEach((s, i) => { s.cards = L.slice(i * 6, i * 6 + 6); if (s.cw) s.print(); }); this.view = 0; this.place(); BgSnd.drop(); toast('Your closest cards are in front.', true); this.check(); }
  // ---------- somebody has it ----------
  async bingo(e) {
    this.last = 'bingo'; const mine = e.wins.filter(w => w.id === this.me), paid = (e.pay && e.pay[this.me]) || 0, B = bgStats(), names = [...new Set(e.wins.filter(w => w.id !== this.me).map(w => w.name))], luck = (e.luck && e.luck[this.me]) || 0; if (e.pots) this.pots = Object.assign({}, e.pots, e.pot ? { [e.strip]: m2(e.pot / this.min) } : {}); if (e.strip) for (const c of this.cards) if (c.strip) c.off = mine.some(w => w.nums.join() === c.nums.join()) ? true : 'over'; this.wins[e.i] = { me: !!mine.length, who: mine.length ? 'You' : names[0] + (e.n > 1 ? ` +${e.n - 1}` : '') };
    if (luck) { B.lucky = (B.lucky || 0) + 1; } if (e.pot && mine.length) { B.pots = (B.pots || 0) + 1; B.potCash = m2((B.potCash || 0) + mine.reduce((a, w) => a + (w.pot || 0), 0)); }
    if (mine.length) { B.won++; if (!e.strip) B.by[e.pat] = (B.by[e.pat] || 0) + 1; else B.strips = (B.strips || 0) + 1; if (e.pat === 'cover' && !e.strip) B.cover++; if (!B.fast || e.balls < B.fast) B.fast = e.balls; this.gameWins++; }
    if (this.rush) { this.shownCash = wallet; this.renderCash(); this.renderProg(); if (e.pot) this.pots[e.strip] = Bingo.SPECIAL[e.strip].seed; this.renderPots(); return; }
    if (mine.length) { await this.myBingo(e, mine, m2(paid - luck - mine.reduce((a, w) => a + (w.pot || 0), 0))); if (e.pot) await this.potWon(e, mine); } else {
      const w = e.wins[0], was = this.cards.some(c => c.need === 1 && !c.off); BgSnd.bell(); await this.nap(350); if (was) { HallSnd.aww(); this.host.aww(); } else { BgSnd.clap(12); this.host.bingo(); } const pal = (this.hall || []).find(p => p.pid === w.id); if (pal) this.chat('won', w.id); else setTimeout(() => this.chat(was ? 'lost' : 'other'), 500); const c = bgCard(w), s = new BgSheet([c], { big: true }); c.called = w.marks; c.ink = w.marks; for (let q = 0; q < 25; q++) if (q !== 12 && (w.marks >> q) & 1) c.stamps.push({ q, dx: (Math.random() - .5) * .2, dy: (Math.random() - .5) * .16, v: q % 10, r: q, k: 1, f: 1, t: -9999 }); c.way = w.way; c.way0 = Array.from({ length: 25 }, (_, q) => q).filter(q => (w.way >> q) & 1); c.lit = 99; c.inkName = w.ink || 'blue:round';
      const el = h('button', 'bgelse', `<span class="bgcv"></span><span class="btx"><small>${e.strip ? Bingo.SPECIAL[e.strip].name : 'BINGO'} on ${Bingo.callOf(e.ball)}</small><b>${esc(w.name)}${e.n > 1 ? ` and ${e.n - 1} more` : ''}</b><em>${e.strip ? 'Full card' : BGP[w.col].n + ' card'} · ${money(w.pay)}${e.n > 1 ? ' each' : ''}${e.strip && e.quick ? '. Regulars don’t play for the pot, so it stays' : ''}</em></span>`); el.dataset.k = 'skip'; this.over.appendChild(el); const cw = (this.o === 'L' ? 25 * this.z : 19); s.size(cw, cw * .9, 1, 1); el.querySelector('.bgcv').appendChild(s.cv); s.paint(performance.now(), { ink: 'blue', hint: 0, on: false });
      bgSay(`Bingo. ${w.name}.`); this.renderProg(); await new Promise(r => { const k = setTimeout(r, this.pace === 'quick' ? 2200 : 3800); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; el.classList.add('out'); setTimeout(() => el.remove(), 260);
    }
    if (luck) await this.luckyHit(e, luck); this.renderPots(); this.renderPat(); this.sheets.forEach(s => this.touch(s)); this.renderProg(); await this.breathe();
  }
  async countTo(el, from, to, D) { const t0 = performance.now(); if (settings.rm) D = 1; await new Promise(r => { const f = () => { const k = Math.min(1, (performance.now() - t0) / D), q = 1 - Math.pow(1 - k, 3); el.textContent = money(k < 1 ? Math.round(from + (to - from) * q) : to); if (k < 1 && !this.dead) requestAnimationFrame(f); else r(); }; f(); }); }
  // the biggest moment in the hall
  async potWon(e, mine) {
    const amt = mine.reduce((a, w) => a + (w.pot || 0), 0), D = Bingo.SPECIAL[e.strip]; if (!(amt > 0)) return; this.el.classList.add('won'); HallSnd.fanfare(); HallSnd.cheer(); this.host.bingo(true); this.chat('pot'); if (!settings.rm) new BgParty(this.over, 'pot'); bgSay(`Somebody has won ${D.name === 'Double Numbers' ? 'the Double Numbers pot' : 'the Summit Pot'}!`);
    const el = h('div', 'bgpot x-' + e.strip, `<div class="bpw"><img src="${ART['bg-x-' + e.strip]}" alt=""><small>${e.balls} balls</small><h2>${D.k === 'dn' ? 'Double Numbers pot' : 'The Summit Pot'}</h2><b class="bamt">${money(0)}</b><button class="btn-g" data-k="skip">Take it</button></div>`); this.over.appendChild(el); if (this.o === 'P') this.cast(el.querySelector('.bpw'), [-6, -34, 612, 470]); const from = this.shownCash; this.countTo(el.querySelector('.bamt'), 0, amt, 2600).then(() => { this.shownCash = m2(from + amt); this.renderCash(); Snd.jackpot(true); });
    await new Promise(r => { const k = setTimeout(r, 14000); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; this.shownCash = m2(from + amt); this.renderCash(); this.uncast(); this.el.classList.remove('won'); el.remove(); this.pots[e.strip] = D.seed; this.host.pose('rest');
  }
  async luckyHit(e, amt) {
    Snd.win(); BgSnd.clap(14); const el = h('button', 'bgelse lucky', `${ballHTML(this.lucky, 'mid')}<span class="btx"><small>Lucky Ball</small><b>${Bingo.callOf(this.lucky)}!</b><em>Your ticket pays ${money(amt)}</em></span>`); el.dataset.k = 'skip'; this.over.appendChild(el); if (!settings.rm) confetti(el, 26); this.shownCash = wallet; this.renderCash(); await new Promise(r => { const k = setTimeout(r, 3000); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; el.classList.add('out'); setTimeout(() => el.remove(), 260);
  }
  placeBig() { const s = this.bigSheet, dn = !!this.over.querySelector('.bgwin.done') && this.o === 'P', W = Math.min(innerWidth * (this.o === 'S' ? .46 : .92), 520 * Math.max(1, this.z)), H = innerHeight * (this.o === 'S' ? .86 : this.o === 'L' ? .56 : dn ? .36 : .5), P = BgSheet.plan(W, H, 1, 1, 100 * Math.max(1, this.z)); s.size(P.cw, P.ch, 1, 1); this.touch(s); }
  async myBingo(e, mine, paid) {
    const w = mine[0], big = e.pat === 'cover', c = this.cards.find(x => !!x.strip === !!e.strip && x.nums.join() === w.nums.join()), tot = e.wins.length, name = e.strip ? Bingo.SPECIAL[e.strip].name : this.g.name; if (!c) return; this.pd = null; this.showDaub(null); this.el.classList.add('won'); this.host.pose('bingo', 1500); BgSnd.bell(); HallSnd.ooh(); bgSay('Hold your cards. We have a bingo.'); if (navigator.vibrate) try { navigator.vibrate([40, 60, 40]); } catch (x) { /* none */ }
    const way0 = Array.from({ length: 25 }, (_, q) => q).filter(q => (w.way >> q) & 1), owe = () => way0.filter(q => q !== 12 && !((c.ink >> q) & 1)); c.way = w.way; c.way0 = way0; c.lit = 0; const s = this.bigSheet = new BgSheet([c], { big: true });
    this.over.innerHTML = `<div class="bgwin"><div class="bww"><h2>You have it!</h2><p class="bwl"></p><div class="bgcv"></div><button class="bgshout xl" data-k="shout"><span>BINGO</span></button></div></div>`; this.over.querySelector('.bgcv').appendChild(s.cv); this.placeBig(); const msg = this.over.querySelector('.bwl'), btn = this.over.querySelector('.bgshout.xl');
    const say = () => { const n = owe().length; this.canShout = !n; btn.classList.toggle('hot', !n); btn.disabled = !!n; msg.textContent = n ? `Stamp the ${n === 1 ? 'number' : n + ' numbers'} you missed` : `${name}${mine.length > 1 ? ` on ${mine.length} cards` : ''}. Shout it!`; };
    if (bgSet('Help', 1) === 2) for (const q of owe()) this.stamp(s, c, q, 0, 0, true); say(); this.onStamp = say; await new Promise(r => { this.shoutGo = () => { if (owe().length) return; r(); }; }); this.onStamp = null; this.shoutGo = null; this.canShout = false;
    btn.remove(); bgSay('Bingo!'); BgSnd.clap(16); msg.textContent = 'Checking your card'; for (let i = 0; i < way0.length; i++) { c.lit = i + 1; this.touch(s); BgSnd.tick(i); await this.nap(way0.length > 12 ? 62 : 115); } await this.nap(260);
    const W = this.over.querySelector('.bww'); this.over.querySelector('.bgwin').classList.add('done'); if (this.o === 'P') { this.cast(W, [-6, -34, 612, 470]); this.placeBig(); } this.host.bingo(big); HallSnd.cheer(); setTimeout(() => this.chat('you'), 700); if (big && !settings.rm) new BgParty(this.over.querySelector('.bgwin'), 'cover'); W.querySelector('h2').textContent = 'BINGO!'; msg.innerHTML = `<b class="bamt">${money(0)}</b><small>${tot > 1 ? `Shared: ${tot} winning cards on ${Bingo.callOf(e.ball)}` : `${e.strip ? BGP[w.col].n + ': full card' : BGP[w.col].n + ' card'}, won on ${Bingo.callOf(e.ball)}`}</small>`; if (!settings.rm) confetti(this.over, e.pat === 'cover' ? 140 : 60); Snd.win(); BgSnd.clap(e.pat === 'cover' ? 60 : 30); if (e.pat === 'cover') Snd.jackpot(true);
    const a = msg.querySelector('.bamt'), from = this.shownCash, t0 = performance.now(), D = settings.rm ? 1 : 900; await new Promise(r => { const f = () => { const k = Math.min(1, (performance.now() - t0) / D), v = 1 - Math.pow(1 - k, 3); a.textContent = money(k < 1 ? Math.floor(paid * v) : paid); this.shownCash = k < 1 ? Math.floor(from + paid * v) : m2(from + paid); this.renderCash(); if (k < 1 && !this.dead) requestAnimationFrame(f); else r(); }; f(); });
    W.insertAdjacentHTML('beforeend', '<button class="btn-g" data-k="skip">Continue</button>'); await new Promise(r => { const k = setTimeout(r, 6000); this.skip = () => { clearTimeout(k); r(); }; }); this.skip = null; this.bigSheet = null; c.lit = 0; c.way = null; this.uncast(); this.host.pose('rest'); this.el.classList.remove('won'); this.over.innerHTML = ''; this.sheets.forEach(x => this.touch(x));
  }
  async night() {
    this.playing = false; this.busy = false; this.handOver(); this.uncast(); const B = bgStats(), S = Bingo.sessOf(this.sess), net = m2((this.sessWon || 0) - (this.free ? 0 : this.sessPaid || 0)); B.sess++; if (S.pages.length > 1) B.books++; B.paid = m2(B.paid + (this.free ? 0 : this.sessPaid || 0)); B.wonCash = m2(B.wonCash + (this.sessWon || 0)); B.best = Math.max(B.best, net); B.night = Math.max(B.night, this.gameWins || 0); this.shownCash = wallet; this.renderCash(); save(); this.renderDeck();
    this.over.innerHTML = `<div class="bgnight" role="dialog" aria-label="Your night"><small>${S.name}</small><h2>${this.gameWins ? `You won ${this.gameWins} game${this.gameWins > 1 ? 's' : ''}` : this.sessWon > 0 ? 'Your Lucky Ball came up' : 'No bingo this time'}</h2><div class="bng"><div><span>Paper${Object.keys(this.x || {}).length ? ' and extras' : ''}</span><b>${this.free ? 'Free test' : money(this.sessPaid)}</b></div><div><span>Won</span><b>${money(this.sessWon || 0)}</b></div><div class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}"><span>Result</span><b>${net > 0 ? '+' : net < 0 ? '−' : ''}${money(Math.abs(net))}</b></div><div><span>XP</span><b>${(this.xpGot || 0).toLocaleString('en-US')}</b></div><div><span>Squares you stamped</span><b>${(this.stampN || 0).toLocaleString('en-US')}</b></div></div>
      <div class="row"><button class="btn-o" data-k="desk">Pick another session</button><button class="btn-g" data-k="again">Same paper again${this.free ? '' : ` · ${money(this.sessPaid)}`}</button></div></div>`; if (this.o === 'P') this.cast(this.over.querySelector('.bgnight'), [-6, -34, 612, 450]); if (net > 0) { Snd.win(); this.host.bingo(); } else this.host.welcome(); Ach.show(); LevelUp.next(); this.free = false;
  }
  // ---------- buttons ----------
  press(k, b) {
    switch (k) {
      case 'leave': return this.leave();
      case 'sound': settings.sound = !settings.sound; save(); b.innerHTML = settings.sound ? IC.snd : IC.mute; if (settings.sound) { Snd.chip(1); HallSnd.start(); } else HallSnd.stop(); return;
      case 'full': return toggleFull();
      case 'rules': return openModal('Summit Bingo: how to play', bingoRulesTabs(this.sess || this.pick.sess, this.min));
      case 'tools': return this.tools();
      case 'sess': { const s = b.dataset.s; if (!this.open(s)) { Snd.no && Snd.no(); return toast(`${Bingo.SESSIONS[s].name} opens at level ${Bingo.SESSIONS[s].lvl}. You’re level ${Prog.level()}.`); } this.pick.sess = s; Snd.chip(1); this.renderDesk(); this.renderProg(); return; }
      case 'pm': case 'pl': case 'xm': case 'xl': { const c = b.dataset.c, P = k[0] === 'p' ? this.pick.packs : this.pick.x, up = k[1] === 'm'; P[c] = Math.max(0, (P[c] || 0) + (up ? 1 : -1)); if (!P[c]) delete P[c]; if (up) { BgSnd.drop(); if (k[0] === 'x') this.host.pose('bingo', 700); } else Snd.chip(1); this.renderDesk(); if (k[0] === 'x') this.renderProg(); return; }
      case 'dtab': this.dtab = b.dataset.t; Snd.chip(1); return this.renderDesk();
      case 'special': return openModal('Summit Bingo: how to play', bingoRulesTabs(this.sess || this.pick.sess, this.min), 3);
      case 'same': this.pick.x = Object.assign({}, settings.bgLast.x); this.pick.packs = Object.assign({}, settings.bgLast.packs); Snd.chip(1); return this.renderDesk();
      case 'buy': return this.buy();
      case 'again': this.openDesk(); this.fit(); return this.buy();
      case 'desk': this.openDesk(); return this.fit();
      case 'skip': if (this.skip) this.skip(); return;
      case 'next': if (this.openGate) this.openGate(); return;
      case 'pause': this.paused = !this.paused; this.renderDeck(); this.arm(); toast(this.paused ? 'Paused. Take your time.' : 'On we go.', true); return;
      case 'pace': { const o = Object.keys(BG_PACE); return this.setPace(o[(o.indexOf(this.pace) + 1) % o.length]); }
      case 'tab': this.view = Math.min(+b.dataset.i, this.sheets.length - this.shown()); this.place(); BgSnd.drop(); return this.check();
      case 'sort': return this.sortCards();
      case 'shout': if (this.shoutGo) return this.shoutGo(); if (this.playing) { const n = Math.min(...this.cards.filter(c => !c.off).map(c => c.need == null ? 99 : c.need)); toast(n < 25 ? `Not yet: your best card needs ${n} more.` : 'Not yet.'); BgSnd.dry(); this.host.aww(); } return;
      case 'board': if (this.o !== 'L') return this.openBoard(); return;
      case 'opts': return this.options();
      default:
    }
  }
  setPace(p) { this.pace = settings.bgPace = p; save(); this.renderDeck(); toast(`${BG_PACE[p].name}. ${BG_PACE[p].tip}`, true); this.arm(); }
  openBoard() { openModal('Called numbers', [{ name: 'Board', html: () => `<div class="bgboard in">${this.el.querySelector('.bgboard').innerHTML}</div><p class="note">${this.g ? `${this.g.name}: ${Bingo.PATTERNS[this.g.pat].how}` : ''}</p>` }]); }
  options() {
    openModal('Bingo options', [{ name: 'Options', html: () => `<div class="rgrid"><div class="wide"><label>The helper stamps</label>${seg('Help', BG_HELP, bgSet('Help', 1))}</div><div class="wide"><label>Pace</label>${seg('Pace', Object.entries(BG_PACE).map(([k, p]) => [k, p.name]), this.pace)}</div><div><label>Show me numbers I missed</label>${seg('Hint', [[1, 'After 8 seconds'], [0, 'Never']], bgSet('Hint', true) ? 1 : 0)}</div><div><label>Sound</label>${seg('snd', [[1, 'On'], [0, 'Off']], settings.sound ? 1 : 0)}</div><div><label>Spoken calls</label>${seg('Voice', [[1, 'On'], [0, 'Off']], bgSet('Voice', false) ? 1 : 0)}</div><div><label>The hall’s murmur</label>${seg('Room', [[1, 'On'], [0, 'Off']], bgSet('Room', true) ? 1 : 0)}</div><div><label>Table talk</label>${seg('Talk', [[1, 'On'], [0, 'Off']], bgSet('Talk', true) ? 1 : 0)}</div></div>
      <p class="note">A number you miss never costs you a win. The voice is the one built into your phone or computer.</p><div class="row"><button class="btn-o" id="bo-how">How to play</button><button class="btn-o" id="bo-pause">${this.paused ? 'Go on' : 'Pause'}</button></div>`, after: el => { el.querySelector('#bo-how').onclick = () => this.press('rules'); el.querySelector('#bo-pause').onclick = () => { closeModal(); this.press('pause'); }; wireSeg(el, (k, v) => { if (k === 'Pace') return this.setPace(v); if (k === 'snd') { settings.sound = v === '1'; save(); const b = this.el.querySelector('[data-k="sound"]'); if (b) b.innerHTML = settings.sound ? IC.snd : IC.mute; return; } settings['bg' + k] = k === 'Help' ? +v : v === '1'; save(); if (k === 'Voice' && v === '1') bgSay('B, 7'); if (k === 'Room') { if (v === '1') HallSnd.start(); else HallSnd.stop(); } if (k === 'Help') { const V = this.visible(); for (const s of this.sheets) if (+v === 2 || (+v === 1 && !V.includes(s))) for (const c of s.cards) for (let q = 0; q < 25; q++) if (q !== 12 && (c.called >> q) & 1 && !((c.ink >> q) & 1)) this.stamp(s, c, q, 0, 0, true); } this.sheets.forEach(s => this.touch(s)); this.check(); }); } },
      { name: 'Your dauber', html: () => this.dauberHTML(), after: el => { const wire = () => el.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => { const [k, id] = b.dataset.dk.split(':'); if (!Cos.equip(k, id)) return toast(Cos.how(E.cosItem(k, id)) + ' to earn this.'); BgSnd.thump(1); this.setDaub(); this.sheets.forEach(s => this.touch(s)); (el.querySelector('.bgdk') || el).outerHTML = this.dauberHTML(); wire(); }); wire(); } }]);
  }
  dauberHTML() { const c = Cos.mine(), own = Cos.own(), row = k => `<h4>${E.COS_TYPES[k]}</h4><div class="bgdks">${E.COS[k].filter(it => !it.dev || E.howOK(it.how, own)).map(it => { const ok = E.howOK(it.how, own); return `<button data-dk="${k}:${it.id}" class="r-${rarK(it)}${ok ? '' : ' lock'}${c[k] === it.id ? ' on' : ''}" title="${esc(Cos.how(it))}">${rwPreview(k, it)}<b>${esc(it.name.replace(/ (ink|stamp)$/, ''))}</b><small>${ok ? c[k] === it.id ? 'In your hand' : 'Yours' : esc(Cos.how(it))}</small></button>`; }).join('')}</div>`; return `<div class="bgdk">${row('k')}${row('s')}<p class="note">Inks and stamps are earned and only for show. They never change a card or a ball.</p></div>`; }
  onKey(e) {
    if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) closeModal(); return; } if (!$('#modal').classList.contains('hidden') || (e.target.closest && e.target.closest('input'))) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; if (this.shoutGo) return this.shoutGo(); if (this.skip) return this.skip(); if (this.desk) return this.buy(); const a = this.over.querySelector('[data-k="again"]'); if (a) return this.press('again', a); return this.press('next'); }
    if (e.key === 'p' || e.key === 'P') { if (this.playing) this.press('pause'); } else if (e.key === 'ArrowRight') this.flip(1); else if (e.key === 'ArrowLeft') this.flip(-1);
  }
  // ---------- Danny's test tools ----------
  tools() {
    const S = Bingo.SESSIONS; let s = this.sess || this.pick.sess;
    openModal('Bingo test tools', [{ name: 'Tools', html: () => `<p class="note">These work in your own hall only.</p><h4>Sessions</h4><div class="row"><button class="btn-o sm" data-t="all">${this.allOpen ? 'Every session is open' : 'Open every session'}</button><button class="btn-o sm" data-t="cash">+${money(this.min * 1000)} cash</button></div>
      <h4>Start at a game, with free paper</h4><div class="row"><select class="fld" id="bt-s">${Object.values(S).map(x => `<option value="${x.k}"${x.k === s ? ' selected' : ''}>${x.name}</option>`).join('')}</select><select class="fld" id="bt-g"></select><button class="btn-g" data-t="goto">Go</button></div>
      <h4>This game</h4><div class="row">${[['near', 'One away'], ['win', 'Win this game'], ['pot', 'Win the pot'], ['lucky', 'Hit the Lucky Ball'], ['ball', 'Next ball'], ['ten', '10 balls'], ['coming', 'Show the coming balls']].map(([k, n]) => `<button class="btn-o sm" data-t="${k}">${n}</button>`).join('')}</div>`,
      after: el => { const fill = () => { el.querySelector('#bt-g').innerHTML = S[el.querySelector('#bt-s').value].games.map((g, i) => `${g.g === 9 ? '<option value="dn">8 Double Numbers</option>' : ''}<option value="${i}">${g.cov > 0 ? '' : g.g + ' '}${g.name}</option>`).join('') + '<option value="sp">Last page with a Summit Pot strip</option>'; }; fill(); el.querySelector('#bt-s').onchange = fill;
        el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const k = b.dataset.t; if (k === 'all') { this.allOpen = true; this.act('tool', { do: 'all' }); b.textContent = 'Every session is open'; if (this.desk) this.renderDesk(); return toast('Every session is open in this hall.', true); } if (k === 'cash') { wallet = m2(wallet + this.min * 1000); this.cash0 = m2(this.cash0 + this.min * 1000); save(); this.updBank(); return; }
          closeModal(); if (k === 'goto') { const ss = el.querySelector('#bt-s').value, iv = el.querySelector('#bt-g').value, i = iv === 'dn' || iv === 'sp' ? iv : +iv; setEscrow(0); this.myX = Bingo.cleanX(ss, Object.assign({ lb: 1, sp: 1 }, this.pick.x, i === 'dn' ? { dn: 1 } : {})); this.free = true; this.sessPaid = 0; this.sessWon = 0; this.stampN = 0; this.gameWins = 0; this.xpGot = 0; this.packs = Bingo.cleanPacks(ss, Object.keys(this.pick.packs).length ? this.pick.packs : { blue: 1 }); if (this.skip) this.skip(); if (this.shoutGo) { this.shoutGo = null; } this.bigSheet = null; this.uncast(); this.el.classList.remove('won'); this.over.innerHTML = ''; this.desk = false; return this.act('tool', { do: 'goto', sess: ss, i, packs: this.packs, x: this.myX, pots: BingoPots.vals() }); }
          if (!this.playing || this.last !== 'ball' && this.last !== 'game') return toast('Wait until balls are being called.'); this.act('tool', k === 'ball' ? { do: 'balls', n: 1 } : k === 'ten' ? { do: 'balls', n: 10 } : { do: k }); }); } }]);
  }
}
function bgStats() { return stats.bingo || (stats.bingo = { sess: 0, books: 0, won: 0, cover: 0, hand: 0, paid: 0, wonCash: 0, best: 0, night: 0, fast: 0, pots: 0, potCash: 0, lucky: 0, strips: 0, by: {} }); }
// Stats → Bingo: what you've played and won, and every pattern you've made
function bgStatsHTML() {
  const B = Object.assign({ pots: 0, potCash: 0, lucky: 0, strips: 0 }, bgStats()), n = v => (v || 0).toLocaleString('en-US'), net = m2(B.wonCash - B.paid);
  const P = Bingo.PATTERNS, used = [...new Set(Object.values(Bingo.SESSIONS).flatMap(s => s.games.map(g => g.pat)))];
  return `<div class="tiles bgtiles">${tile(n(B.sess), 'Sessions')}${tile(n(B.won), 'Games won')}${tile(n(B.cover), 'Coveralls')}${tile(signed(net), 'Net result', sgn(net))}${tile(money(B.best), 'Best session')}${tile(n(B.night), 'Most games in a session')}${tile(B.fast ? B.fast + ' balls' : '—', 'Fastest win')}${tile(n(B.hand), 'Squares you stamped')}${tile(n(B.strips), 'Strips won')}${tile(n(B.lucky), 'Lucky Balls paid')}${tile(n(B.pots), 'Pots won')}${tile(money(B.potCash), 'From the pots')}</div>
    <h4>Patterns you’ve made</h4><div class="bgpats st">${used.map(k => `<div class="${B.by[k] ? '' : 'none'}">${patGrid(P[k].ways[Math.floor(P[k].ways.length * .37)])}<b>${P[k].name}</b><small>${B.by[k] ? n(B.by[k]) + (B.by[k] === 1 ? ' win' : ' wins') : 'Not yet'}</small></div>`).join('')}</div>`;
}
// Opening the hall: a table of your own, run inside the page. Halls with other players come later.
function openBingo(i) {
  if (settings.mode === 'multi') toast('You’re playing alone for now: halls with friends come later.', true); closeModal(); Snd.ok(); const c = new LocalConn(); c.on(m => Net.onMsg(m, c)); c.open(); Net.pending = null; c.send({ t: 'create', game: 'bingo', solo: true, limitIdx: i, rules: {}, worth: Stage.worth(), buyIn: 0 });
}

/* ---------- how to play ---------- */
function bingoRulesTabs(sess = 'regular', min = E.stageAt(Stage.sel()).min) {
  const S = Bingo.sessOf(sess), P = Bingo.PATTERNS, used = k => Object.values(Bingo.SESSIONS).some(s => s.games.some(g => g.pat === k)), $x = v => money(v * min);
  return [
    { name: 'A session', html: () => `<p class="lead">You buy a paper book, a caller draws balls numbered 1 to 75, and you stamp the numbers you have. The first card to complete the game’s pattern wins.</p><ol class="fsteps"><li><b>Your card</b> has five columns: B is 1 to 15, I is 16 to 30, N is 31 to 45, G is 46 to 60 and O is 61 to 75. The middle square is free.</li><li><b>Stamp it.</b> Press a called number and the dauber marks it. Hold and slide to stamp several.</li><li><b>One away.</b> A card that needs a single number gets a gold edge.</li><li><b>Bingo.</b> The balls stop, you stamp anything you missed and press BINGO. The hall checks your card and pays you.</li><li><b>“Plays on”</b> means the same page: keep your stamps and go for the harder pattern. Otherwise the page is torn off and the next one has new cards.</li></ol>
      <p class="note">Two winners on the same ball share the prize. A number you didn’t stamp never costs you a win. After the coverall, everyone else plays on for the second chance.</p><h4>${S.name}</h4><div class="scroll"><table class="t"><tr><th>Game</th><th>Page</th><th>Pattern</th><th>Next</th></tr>${S.games.map((g, i) => { const n = S.games[i + 1]; return `<tr><td>${g.cov > 0 ? '' : g.g}</td><td>${S.pages.indexOf(g.page) + 1}</td><td>${g.name}${g.wild ? ', with a wild number' : ''}${g.x > 1 ? ` (pays ×${g.x})` : ''}</td><td>${!n ? 'The end' : n.cont ? 'Same page plays on' : 'New page'}</td></tr>`; }).join('')}</table></div>` },
    { name: 'Patterns', html: () => `<div class="bgpats">${Object.entries(P).filter(([k]) => used(k)).map(([, p]) => `<div>${patGrid(p.ways[Math.floor(p.ways.length * .37)])}<b>${p.name}</b><small>${p.how}</small></div>`).join('')}</div><p class="note">The star is the free space: it’s marked from the start. Most patterns can be made in many places on the card. <b>Wild number:</b> the first ball’s last digit is wild. If it’s B 7, then 7, 17, 27, 37, 47, 57 and 67 are all called at once.</p>` },
    { name: 'Paper and prizes', html: () => `<p>Prices and prizes at this stage. A Small Rainbow has cards in three colors, and each card pays its own color.</p><div class="scroll"><table class="t"><tr><th>Paper</th><th>Cards a page</th><th>${S.name}</th><th>A game pays</th></tr>${S.papers.map(c => `<tr><td>${Bingo.PAPER[c].name}</td><td>${Bingo.mixOf(S.k, c).length}</td><td>${money(Bingo.packPrice(S.k, c, min))}</td><td>${c === 'rainbow' ? 'By color' : $x(Bingo.PRIZE[c])}</td></tr>`).join('')}</table></div>
      <h4>Coverall prizes</h4><div class="scroll"><table class="t"><tr><th>Paper</th><th>First</th><th>Second Chance</th>${S.cover.blue.length > 2 ? '<th>Third Chance</th>' : ''}</tr>${Object.entries(S.cover).map(([c, v]) => `<tr><td>${BGP[c].n}</td>${v.map(x => `<td>${$x(x)}</td>`).join('')}</tr>`).join('')}</table></div>` },
    { name: 'Special games', html: () => `<div class="bgxr">${Object.values(Bingo.SPECIAL).map(D => `<div class="x-${D.k}"><img src="${ART['bg-x-' + D.k]}" alt=""><div><h4>${D.name} <small>${money(D.p * min)} ${D.k === 'lb' ? 'a ticket' : 'a strip of 3 cards'} · opens at level ${PROG.games['bingo:' + D.k]}</small></h4><p>${D.k === 'dn' ? `Game 8, between Crazy L and page 5. Every square holds two numbers, and either one marks it. The first full card in the hall wins ${$x(D.prize)}. In ${D.balls} balls or fewer it also wins the pot, ${money(Math.floor(BingoPots.amt('dn', min)))} right now.` : D.k === 'sp' ? `Your strip plays along with the last page, on the same balls. The first full card on a strip wins ${$x(D.prize)}. In ${D.balls} balls or fewer it also wins the Summit Pot, ${money(Math.floor(BingoPots.amt('sp', min)))} right now. If nobody is full when the paper is done, the balls keep coming until somebody is.` : `One number is drawn for the whole hall before the first game. Every time a game is won on that number, by you or anyone else, your ticket pays ${$x(Bingo.luckyPays(S.k))}.`}</p></div></div>`).join('')}</div>
      <p class="note">There is one Double Numbers pot and one Summit Pot for the whole casino, at every stage. Part of every strip goes in, and they grow until a real player wins them. The regulars play for the prize only. Nobody holds a strip? Then Game 8 is skipped.</p>` },
    { name: 'Sessions', html: () => `<div class="scroll"><table class="t"><tr><th>Session</th><th>What’s different</th><th>Cards in the hall</th><th>Opens</th></tr>${Object.values(Bingo.SESSIONS).map(s => `<tr><td>${s.name}</td><td>${s.line}</td><td>${s.room}</td><td>${s.lvl > 1 ? 'Level ' + s.lvl : 'Open'}</td></tr>`).join('')}</table></div><p class="note">You can play any session you’ve opened, whenever you like.</p>` },
    { name: 'Odds', html: () => `<p>The hall always holds the same number of cards for a session, and regulars hold the ones you don’t. Every card has the same chance at every prize, so these are exact.</p><div class="scroll"><table class="t"><tr><th>Session</th>${Bingo.PAPERS.map(c => `<th>${Bingo.PAPER[c].name}</th>`).join('')}</tr>${Object.values(Bingo.SESSIONS).map(s => `<tr><td>${s.name}</td>${Bingo.PAPERS.map(c => `<td>${s.papers.includes(c) ? ((1 - Bingo.payback(s.k, c)) * 100).toFixed(1) + '%' : ''}</td>`).join('')}</tr>`).join('')}</table></div><p class="note">The house share: what the hall keeps of the price of your paper over time.</p>
      <h4>Special games</h4><div class="scroll"><table class="t"><tr><th></th><th>House share</th><th>How often</th></tr>${Object.values(Bingo.SPECIAL).map(D => `<tr><td>${D.name}</td><td>${((1 - Bingo.xBack(S.k, D.k)) * 100).toFixed(1)}%</td><td>${D.k === 'lb' ? `1 game in 75 is won on your number` : `A strip wins the prize about 1 time in 45 and the pot about 1 in ${D.one.toLocaleString('en-US')}`}</td></tr>`).join('')}</table></div><p class="note">The hall always holds 60 strips of each. Each strip adds 11% of its price to its pot, and a new pot starts at ${$x(Bingo.SPECIAL.dn.seed)} or ${$x(Bingo.SPECIAL.sp.seed)}. The pot is counted in this figure.</p>` },
  ];
}
