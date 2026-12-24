/* =====================================================================
   Turbo Strikers (2.2): the slot machine whose bonus is a real match. The engine decides the whole spin up front
   (E.slotSpin → strikersSpin / strikersMatch); this file plays it back. StrikersView = the reels, the boost gauge and the
   cars that smash reels; StrikersMatch = the match on top of the live 3D arena (src/strikers3d.js, loaded when needed).
   ===================================================================== */
const TS_HINT = '3 KICKOFFs or any boost orb can start a match';
let S3D = null;
function loadStrikers() { // the 3D part is big (160 KB zipped), so it is fetched once, a moment after you sit down
  if (window.__S3D_OFF) return Promise.resolve(null);
  return S3D || (S3D = new Promise(ok => { if (window.Strikers3D) return ok(window.Strikers3D); const s = document.createElement('script'), t = document.getElementById('s3d'); if (!window.__S3D && t) { s.textContent = t.textContent; document.head.appendChild(s); return ok(window.Strikers3D || null); } s.src = window.__S3D || ''; s.onload = () => ok(window.Strikers3D || null); s.onerror = () => { S3D = null; ok(null); }; document.head.appendChild(s); })); // carried in the page: run it from there (no web address needed); on the website: fetch it
}
const TsSnd = {
  hit() { Snd.burst(0, { f0: 190, f1: 60, q: .7, dur: .22, gain: .34 }); Snd.burst(0, { f0: 2400, q: 1.2, dur: .05, gain: .16 }); },
  boost(d = .9) { Snd.burst(0, { f0: 240, f1: 900, q: .5, dur: d, gain: .16, attack: .08 }); Snd.tone(0, 70, { dur: d, gain: .05, type: 'sawtooth', attack: .05 }); },
  roar(k = 1) { Snd.burst(0, { f0: 620, f1: 980, q: .3, dur: 1.9, gain: .2 * k, attack: .12 }); Snd.burst(.1, { f0: 1500, f1: 1200, q: .5, dur: 1.5, gain: .08 * k, attack: .2 }); },
  ooh() { Snd.burst(0, { f0: 520, f1: 330, q: .8, dur: 1.1, gain: .16, attack: .1 }); },
  goal() { PkSnd.boom(); [233, 294, 349, 466].forEach(f => Snd.tone(.05, f, { dur: 1.1, gain: .035, type: 'sawtooth', attack: .02 })); this.roar(1.2); },
  clang() { [1244, 1866, 2960, 4430].forEach((f, i) => Snd.tone(0, f, { dur: .9 - i * .15, gain: .06 - i * .01, type: 'triangle', attack: .002 })); this.hit(); },
  beep(go) { Snd.tone(0, go ? 1175 : 587, { dur: go ? .5 : .16, gain: .07, type: 'square' }); },
  whistle() { for (let i = 0; i < 14; i++) Snd.tone(i * .045, i % 2 ? 2350 : 2500, { dur: .06, gain: .035 }); },
  tick(i) { Snd.tone(0, 700 + (i % 4) * 90, { dur: .05, gain: .05, type: 'triangle' }); },
};

class StrikersView extends SlotView {
  mount() { super.mount(); this.msg(TS_HINT, ''); setTimeout(() => { if (!this.dead) loadStrikers(); }, 1200); for (const n of ['gs-car', 'gs-gold']) if (ART[n]) { const i = new Image(); i.src = ART[n]; (this.pre = this.pre || []).push(i); } }
  extraHTML() { return `<div class="tsbar"><button type="button" class="tsm" data-k="boost"><img src="${SL_ART('goal', 'O')}" alt=""><span><em>Boost</em><i class="tt"><s></s><u></u></i></span><b>0</b></button>${[[SL_ART('goal', 'S'), '3 KICKOFFs', 'Start the match'], [ART['gs-gold'] || '', 'Golden balls', `Goals pay up to ×${this.M.goldX[this.M.goldX.length - 1][0]}`]].map(([i, a, b]) => `<div class="tsi" aria-hidden="true"><img src="${i}" alt=""><b>${a}</b><span>${b}</span></div>`).join('')}</div>`; }
  renderPots(full) { // the boost gauge: only for show, any orb can start the match
    if (!this.el || !this.el.querySelector('.tsm')) return; if (!this.vis) this.sitMeters(1); const f = full ? 1 : this.vis[0], el = this.el.querySelector('.tsm'); el.style.setProperty('--f', f.toFixed(3)); el.querySelector('b').textContent = Math.round(f * 100); el.classList.toggle('hot', f >= .76);
  }
  destroy() { super.destroy(); if (this.matchUI) this.matchUI.end(); }
  press(k, b) {
    if (this.matchUI) { if (k === 'spin') this.matchUI.tap(); return; }
    if (k === 'boost') return toast('Any boost orb can go supersonic and start a match, however full the gauge looks. The gauge is just for show.', true);
    return super.press(k, b);
  }
  cellHTML(sym, orb) { return `<div class="cell y-${sym}${orb ? ' orb' : ''}${sym === 'W' ? ' wild' : ''}${sym === 'S' ? ' scat' : ''}"><img src="${SL_ART('goal', sym)}" alt="" draggable="false"></div>`; }
  orbSound() { Snd.burst(0, { f0: 500, f1: 1500, q: 1, dur: .2, gain: .1, attack: .03 }); }
  // ---------- playback ----------
  async play(res) {
    await this.spinReels(res.smash ? Object.assign({}, res, { grid: res.gridBefore }) : res, false); this.lastOrbs = res.orbs;
    if (res.smash) for (let i = 0; i < res.smash.length && !this.dead; i++) await this.smash(res.smash[i], i, res.smash.length);
    const bo = this.boosts(res); await this.showWins(res, res.lineMult, !res.match); await bo;
    if (res.match) await this.matchUp(res);
    this.hurry = false; const tot = res.win;
    if (tot > 0) { this.msg(res.match ? 'Total win' : 'Win', money(tot)); this.setWin(tot); if (res.mult >= 15 && !res.match) await this.bigWin(tot, res.mult); }
    else this.msg(this.auto ? 'Auto play' : TS_HINT, '');
  }
  // Your cars blast through one, two or all three middle reels and leave them wild.
  async smash({ r, up }, i, n) {
    const R = this.reelsEl, W = R.clientWidth, c = W / 5, ch = R.clientHeight / 3, w = c * 1.34, hh = w * 1.52, x = R.offsetLeft + c * (r + .5), y0 = R.offsetTop, H = R.clientHeight, k = this.pace * (this.hurry ? .3 : 1), T = 820 * k;
    this.msg(['SMASH! A whole reel goes wild', 'DOUBLE SMASH!', 'TRIPLE SMASH!'][i], ''); this.el.classList.add('rumble'); TsSnd.boost(1.1); const cv = h('canvas', 'plfx'); this.fxEl.appendChild(cv); const fx = new PeakFX(cv), car = h('div', 'tscar', `<i></i><img src="${ART['gs-car']}" alt="">`); car.style.cssText = `width:${w}px;height:${hh}px;left:${x - w / 2}px;top:${y0 + H / 2 - hh / 2}px`; this.fxEl.appendChild(car);
    R.children[r].classList.add('ant'); await this.wait(i ? 160 : 420); const far = H / 2 + hh * 1.5, d = up ? 1 : -1, an = car.animate([{ transform: `translateY(${far * d}px) rotate(${up ? 0 : 180}deg)` }, { transform: `translateY(${-far * d}px) rotate(${up ? 0 : 180}deg)` }], { duration: T, easing: 'cubic-bezier(.5,.02,.7,.98)', fill: 'forwards' }), els = this.cells(), left = new Set([0, 1, 2]), t0 = performance.now();
    await new Promise(done => { const f = now => { if (this.dead) return done(); const b = car.getBoundingClientRect(), q = R.getBoundingClientRect(), nose = up ? b.top - q.top : b.bottom - q.top;
      for (const y of [...left]) if (up ? nose < (y + .62) * ch : nose > (y + .38) * ch) { left.delete(y); const el = els[r * 3 + y]; if (el) { const n = h('div', ''); n.innerHTML = this.cellHTML('W'); n.firstChild.classList.add('fresh'); el.replaceWith(n.firstChild); els[r * 3 + y] = R.children[r].querySelectorAll('.cell')[y]; } fx.sparks(x, y0 + ch * (y + .5), 34, ['#ffd24a', '#ff8a2a', '#ffffff'], 520, .8); fx.puffs(x, y0 + ch * (y + .5), 6, 160, c * .16, .5); TsSnd.hit(); }
      if (now - t0 < T) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    this.el.classList.remove('rumble'); R.children[r].classList.remove('ant'); an.cancel(); car.remove(); await this.wait(i < n - 1 ? 120 : 380); setTimeout(() => { fx.stop(); cv.remove(); }, 700);
  }
  // Every boost orb flies into the gauge; when the engine says so, one of them sends it supersonic.
  async boosts(res) {
    const list = res.orbs.map((o, k) => [o, k]).filter(([o]) => o); if (!list.length) return; const host = this.el.getBoundingClientRect(), els = this.cells(), g = this.el.querySelector('.tsm'); let n = 0; await this.wait(120);
    await Promise.all(list.map(async ([o, k], i) => {
      await this.wait(i * 170); if (this.dead) return; const cell = els[k]; if (!cell || !g) return; const a = cell.getBoundingClientRect(), z = g.querySelector('img').getBoundingClientRect(), w = a.width * .8, f = h('img', 'bpfly'); f.src = SL_ART('goal', 'O'); f.style.width = w + 'px'; this.el.appendChild(f); cell.classList.add('sent'); Snd.burst(0, { f0: 400, f1: 1600, q: .8, dur: .4, gain: .09, attack: .05 });
      const x0 = a.left - host.left + (a.width - w) / 2, y0 = a.top - host.top, x1 = z.left - host.left + z.width / 2 - w / 2, y1 = z.top - host.top + z.height / 2 - w / 2, T = 520 * this.pace * (this.hurry ? .3 : 1), fr = []; for (let q = 0; q <= 8; q++) { const t = q / 8, u = t * t; fr.push({ transform: `translate(${x0 + (x1 - x0) * u + Math.sin(t * 3.14) * a.width * .4}px,${y0 + (y1 - y0) * u}px) scale(${1.15 - t * .7})` }); }
      await f.animate(fr, { duration: T, easing: 'ease-in', fill: 'both' }).finished.catch(() => 0); f.remove(); if (this.dead) return; PkSnd.put(n++); this.addMeter(0, 1 + (o.go ? 2 : 0)); this.renderPots(); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); }));
    if (res.match && res.match.how === 'orb') { await this.wait(260); g.classList.add('super'); this.renderPots(true); TsSnd.boost(1.3); this.msg('SUPERSONIC!', ''); const r = g.getBoundingClientRect(); for (let i = 0; i < 5; i++) { this.bgFx.sparks(r.left - host.left + r.width * (.15 + i * .17), r.top - host.top + r.height / 2, 22, ['#ffd24a', '#ff8a2a', '#ffffff'], 420, .9); await this.wait(150); } await this.wait(500); g.classList.remove('super'); }
  }
  async matchUp(res) {
    const T = res.match; this.hurry = false; this.cells().forEach((c, k) => c.classList.toggle('hit', T.how === 'kick' && res.grid[k] === 'S')); this.reelsEl.classList.toggle('show', T.how === 'kick'); Snd.jackpot(false); const lib = loadStrikers(); if (T.how === 'kick') await this.wait(700);
    const ui = this.matchUI = new StrikersMatch(this, res, lib); await (T.rush ? this.opening('GOLDEN MATCH', 'Every ball is golden: every goal pays 3 to 25 times more', 'gs-gold', 3200) : this.opening('MATCH TIME', T.how === 'kick' ? '3 KICKOFFs: your team is on the pitch' : 'Supersonic! Your team is on the pitch', 'P3', 2300)); this.reelsEl.classList.remove('show');
    try { await ui.run(); } finally { this.matchUI = null; ui.end(); }
    this.cells().forEach(c => c.classList.remove('hit')); this.paid = m2(this.paid + m2(T.mult * this.bet)); if (T.how === 'orb') this.resetMeter(0); this.renderPots();
  }
}

const TS_SHOT = ['power', 'aerial', 'pass'], tsClock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
class StrikersMatch {
  constructor(V, res, lib) {
    this.V = V; this.res = res; this.T = res.match; this.B = res.bet; this.lib = lib; this.win = 0; this.a = 0; this.b = 0; this.ot = false; this.dead = false; this.seed = Math.floor(Math.random() * 1e9);
    const el = this.el = h('div', 'smatch', `<div class="m-bg"></div><canvas class="m-3d"></canvas><canvas class="m-fx"></canvas><div class="m-vig"></div>
      <div class="m-top"><div class="m-sb"><div class="s o"><span>You</span><b>0</b></div><div class="ck"><span class="lb">Match</span><b>5:00</b></div><div class="s b"><b>0</b><span>Rivals</span></div></div><div class="m-row"><div class="m-win"><span>Match win</span><b>${money(0)}</b><i>×2</i></div><div class="m-nx"><span>Next goal</span><b>×1</b></div></div></div>
      <div class="m-msg"><b></b><span></span></div>
      <button type="button" class="t-fast">Speed up</button><div class="m-wipe"></div>`);
    V.el.appendChild(el); const q = s => el.querySelector(s); this.msgEl = q('.m-msg'); this.nx = q('.m-nx b'); this.wp = q('.m-wipe'); this.winEl = q('.m-win b'); this.ckEl = q('.ck b'); el.onclick = e => { e.stopPropagation(); this.tap(); };
    q('.t-fast').onclick = e => { e.stopPropagation(); V.hurry = !V.hurry; e.currentTarget.classList.toggle('on', V.hurry); this.pace(); if (V.hurry) this.tap(); };
    this.fx = new PeakFX(q('.m-fx')); this.rz = () => this.size(); addEventListener('resize', this.rz);
    lib.then(L => { if (this.dead || !L) return; const c = q('.m-3d'), W = innerWidth, H = innerHeight; try { this.m = L.make(c, { dpr: Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.75e6 / (W * H))), sky: ART['gs-sky'] || '', still: pkRM(), low: (navigator.deviceMemory || 8) <= 3, onEvent: (n, d) => this.event(n, d) }); c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.no3d(); }); el.classList.add('gl'); this.size(); this.board(); this.m.kickoff(); this.m.start(); this.pace(); } catch (e) { console.warn('3D match unavailable', e && e.message); this.m = null; } }); // no 3D? The match still plays, told on the scoreboard
  }
  no3d() { const m = this.m; if (!m) return; this.m = null; this.el.classList.remove('gl'); m.stop(); m.skip(); setTimeout(() => { try { m.dispose(); } catch (e) { /* already gone */ } }, 50); } // too slow, or the phone took the picture away: the scoreboard carries on
  size() { if (this.m) this.m.size(this.V.el.clientWidth, this.V.el.clientHeight); }
  end() { if (this.dead) return; this.dead = true; clearInterval(this.cr); removeEventListener('resize', this.rz); this.fx.stop(); if (this.m) { const m = this.m; this.m = null; m.dispose(); } this.el.classList.add('out'); setTimeout(() => this.el.remove(), 420); if (this.go) this.go(); }
  pace() { if (this.m) this.m.speed = (this.V.hurry ? 3.4 : 1) * { slow: .85, normal: 1.05, fast: 1.55 }[this.V.speed]; }
  wait(ms) { return new Promise(r => setTimeout(r, this.dead ? 0 : ms * this.V.pace * (this.V.hurry ? .22 : 1))); }
  tap() { if (this.go) { const g = this.go; this.go = null; g(); } }
  ask(ms, auto) { return new Promise(r => { let t; const f = () => { clearTimeout(t); this.go = null; r(); }; this.go = f; t = setTimeout(f, this.V.hurry ? 500 : this.V.auto ? auto : ms); }); }
  say(a, b = '', cls = '', ms = 1500) { const m = this.msgEl; clearTimeout(this.mt); m.className = 'm-msg ' + cls; m.children[0].textContent = a; m.children[1].innerHTML = b; void m.offsetWidth; m.classList.add('in'); if (ms) this.mt = setTimeout(() => m.classList.remove('in'), ms * this.V.pace * (this.V.hurry ? .35 : 1)); }
  board() { const s = this.el.querySelectorAll('.m-sb .s b'); s[0].textContent = this.a; s[1].textContent = this.b; this.ckEl.textContent = this.ck || '5:00'; if (this.m) this.m.setScore(this.a, this.b, this.ck || '5:00', this.big || '', this.ot); }
  clock(s) { this.ck = (this.ot ? '+' : '') + tsClock(s); this.board(); }
  async wipe(f) { this.wp.classList.remove('go'); void this.wp.offsetWidth; this.wp.classList.add('go'); await this.wait(150); f(); }
  // a prize: the number flies up to the match meter
  add(v, label, big) {
    const amt = m2(v * this.B), from = this.win; this.win = m2(this.win + amt); const f = h('div', 'm-fly' + (big ? ' big' : ''), `<b>+${money(amt)}</b>${label ? `<span>${label}</span>` : ''}`), H = this.el.getBoundingClientRect(), r = this.winEl.getBoundingClientRect(), x = H.width / 2, y = H.height * (H.width > H.height ? .6 : .52); this.el.appendChild(f);
    if (big) { this.fx.coins(x, y, 24, 13, 520); this.fx.sparks(x, y, 40, ['#ffe9a8', '#ff9a3a', '#ffffff'], 520, 1); } else this.fx.coins(x, y, 7, 10, 340); Snd.chip(big ? 4 : 2);
    f.animate([{ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px,${y - 20}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: .16 }, { transform: `translate(${x}px,${y - 26}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: .68, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: `translate(${r.left - H.left + r.width / 2}px,${r.top - H.top + r.height / 2}px) translate(-50%,-50%) scale(.4)`, opacity: .3 }], { duration: 1500 * this.V.pace * (this.V.hurry ? .4 : 1) }).finished.catch(() => 0).then(() => { f.remove(); if (!this.dead) this.count(from, this.win); });
  }
  count(a, b, ms = 420) { const t0 = performance.now(), T = ms * (this.V.hurry ? .3 : 1), el = this.winEl, id = this.cid = {}; el.parentNode.classList.remove('bump'); void el.offsetWidth; el.parentNode.classList.add('bump'); return new Promise(ok => { const f = n => { if (this.dead || this.cid !== id) return ok(); const t = Math.min(1, (n - t0) / T); el.textContent = money(t < 1 ? m2(a + (b - a) * t) : b); if (t < 1) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); }); }
  // ---------- what happens on the pitch ----------
  event(n, d) {
    if (this.dead) return; if (n === 'slow') return this.no3d(); const c = this.cur || {}, late = !c.ot && c.at === 0; if (n === c.out) this.told = c; if (n === 'wreck') this.wrk = c;
    if (n === 'touch') return TsSnd.hit(); if (n === 'clash') { TsSnd.hit(); PkSnd.boom(); return TsSnd.roar(.5); } if (n === 'shot') { TsSnd.hit(); TsSnd.boost(.5); return; }
    if (n === 'wreck') { PkSnd.boom(); this.say('WRECKED!', 'You took one of theirs out', 'o', 1000); return this.add(c.wreck); }
    this.clock(c.at);
    if (n === 'goal') { TsSnd.goal(); if (c.side === 0) { this.a++; this.say(c.ot ? 'GOLDEN GOAL!' : c.gold ? `GOLDEN BALL ×${c.gold}!` : late ? 'AT THE BUZZER!' : 'GOAL!', `${c.mph} MPH`, c.ot || c.gold ? 'gold' : 'o', 1900); this.add(c.v, c.x > 1 || c.gold ? `${money(m2(c.base * this.B))} × ${c.x}${c.gold ? ' × ' + c.gold : ''}` : '', true); this.next(this.a + 1); if (c.gold) for (let i = 0; i < 3; i++) setTimeout(() => { if (!this.dead) this.fx.sparks(innerWidth * (.25 + i * .25), innerHeight * .35, 50, ['#ffe9a8', '#ffc53a', '#ffffff'], 640, 1.2); }, i * 160); this.goals = (this.goals || []).concat(c); } else { this.b++; this.say('RIVALS SCORE', this.a > this.b ? 'You still lead' : this.a === this.b ? 'All square' : '', 'b', 1600); } this.big = 'GOAL!'; this.board(); this.el.querySelectorAll('.m-sb .s')[c.side].classList.add('pop'); setTimeout(() => { this.big = ''; if (!this.dead) { this.board(); this.el.querySelectorAll('.m-sb .s.pop').forEach(e => e.classList.remove('pop')); } }, 1500); }
    else if (n === 'save') { TsSnd.hit(); TsSnd.ooh(); if (c.side === 1) { this.say('HUGE SAVE!', 'Your keeper gets there', 'o', 1500); this.add(c.v); this.saves = (this.saves | 0) + 1; } else this.say('SAVED!', 'Their keeper got a wheel to it', 'b', 1400); }
    else if (n === 'post') { TsSnd.clang(); TsSnd.ooh(); this.say('OFF THE POST!', 'So close', '', 1400); }
  }
  next(n) { if (this.nx.textContent === '×' + n) return; this.nx.textContent = '×' + n; const p = this.nx.parentNode; p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  golden(x) { this.el.classList.toggle('gball', !!x); if (this.m) this.m.setGold(!!x); }
  async run() {
    const T = this.T, V = this.V; if (T.rush) this.el.classList.add('rush'); await Promise.race([this.lib, new Promise(r => setTimeout(r, 7000))]); if (this.dead) return; this.el.classList.add('live'); if (T.rush) this.golden(true); this.cr = setInterval(() => { if (!document.hidden) Snd.burst(0, { f0: 700, q: .3, dur: 2.2, gain: .022, attack: .9 }); }, 1700);
    this.board(); for (const n of ['3', '2', '1']) { this.say(n, '', 'n', 0); TsSnd.beep(); await this.wait(520); if (this.dead) return; } this.say('GO!', '', 'n o', 700); TsSnd.beep(true); TsSnd.boost(1); if (this.m) await this.m.go(); else { await this.wait(700); }
    for (let i = 0; i < T.plays.length && !this.dead; i++) { if (T.plays[i].ot && !this.ot) await this.overtime(); await this.chance(T.plays[i], i); }
    if (!this.dead) await this.finish();
  }
  async chance(c, i) {
    const seed = (this.seed + i * 7919) | 0, style = TS_SHOT[(seed >>> 3) % 3]; this.cur = c; let left = c.ot ? Math.max(1, c.at - 5) : c.at + 5; await this.wipe(() => { this.clock(left); if (!this.T.rush) this.golden(c.gold); if (this.m && c.side === 0) this.m.approach(seed); });
    const run = setInterval(() => { if (c.ot ? left < c.at - 1 : left > c.at + (c.at ? 1 : 0)) { left += c.ot ? 1 : -1; this.clock(left); } }, 620 / (this.m ? this.m.speed : 1));
    if (c.side) this.say(c.ot ? 'RIVALS ATTACK' : 'DEFEND!', 'Here they come', 'b', 1100); else { if (c.gold && !this.T.rush) { Snd.jackpot(false); this.say('GOLDEN BALL!', 'It always goes in, and pays 3 to 25 times more', 'gold', 1900); } else this.say(c.ot ? 'GO FOR GOLD!' : 'ATTACK!', this.a ? `This goal pays ×${this.a + 1}` : 'Score!', 'o', 1100); await this.wait(c.gold && !this.T.rush ? 1700 : 950); } if (this.dead) return clearInterval(run);
    if (this.m) { this.m.play({ side: c.side, out: c.out, wreck: c.wreck }, style, seed, c.t | 0).then(this.pd = () => this.pn && this.pn()); await new Promise(ok => { this.pn = ok; }); this.pn = null; }
    else { await this.wait(650); if (c.wreck) { this.event('wreck', {}); await this.wait(500); } this.event('shot', {}); await this.wait(520); this.event(c.out, {}); await this.wait(1700); }
    if (c.wreck && this.wrk !== c && !this.dead) this.event('wreck', {}); if (this.told !== c && !this.dead) { this.event(c.out, {}); await this.wait(1500); } // cut short: the score still counts
    clearInterval(run); if (!this.dead) this.clock(c.at); if (c.gold && !this.T.rush) this.el.classList.remove('gball');
  }
  async overtime() { this.cur = null; TsSnd.whistle(); this.clock(0); this.say('FULL TIME', `${this.a} – ${this.b}`, '', 1100); await this.wait(1200); if (this.dead) return; await this.wipe(() => { this.ot = true; this.el.classList.add('ot'); this.clock(0); if (this.m) this.m.kickoff(); }); this.el.querySelector('.ck .lb').textContent = 'Overtime'; TsSnd.roar(1); Snd.jackpot(false); this.say('OVERTIME', 'Next goal wins. Score it and lift a jackpot trophy', 'gold', 0); await this.wait(1900); if (this.dead) return; this.say('GO!', '', 'n gold', 600); TsSnd.beep(true); if (this.m) await this.m.go(); else await this.wait(600); }
  async finish() {
    const T = this.T, V = this.V, st = V.st; this.cur = null; this.golden(false); this.el.classList.add('done'); TsSnd.whistle(); if (!T.ot) { this.clock(0); this.say('FULL TIME', `${this.a} – ${this.b}`, '', 1000); await this.wait(1100); } if (this.dead) return;
    await this.wipe(() => { if (this.m) this.m.finale(T.win); }); st.matches = (st.matches | 0) + 1; st.goals = (st.goals | 0) + T.you; if (T.win) st.wins = (st.wins | 0) + 1; save();
    if (T.win) { TsSnd.roar(1.3); this.say('YOU WIN!', 'Every prize doubles', 'o', 0); await this.wait(1000); if (this.dead) return; const w = this.el.querySelector('.m-win'); w.classList.add('x2'); Snd.jackpot(false); const a = this.win; this.win = m2(T.sum * T.x * this.B); const H = this.el.getBoundingClientRect(); this.fx.sparks(H.width / 2, H.height * .3, 80, ['#ffe9a8', '#ff9a3a', '#ffffff'], 700, 1.2); await this.count(a, this.win, 1100); await this.wait(700); }
    else { TsSnd.ooh(); this.say(T.ot ? 'GOLDEN GOAL TO THEM' : 'RIVALS WIN', 'You keep every prize', 'b', 0); await this.wait(1500); }
    if (T.cheer && !this.dead) { this.say('FANS’ BONUS', 'Every match pays at least ' + Math.round(V.M.floor * V.M.mscale * 10) / 10 + '× your bet', 'gold', 0); this.add(T.cheer); await this.wait(1900); }
    if (T.trophy && !this.dead) await this.trophy(T.trophy); if (this.dead) return; await this.card();
  }
  async trophy(t) { // the cup turns through the jackpots and stops on yours
    const C = { mini: '#5ee88a', minor: '#5ab8ff', major: '#c98bff', grand: '#ff5a5a' }, G = { mini: '#7fe0a0', minor: '#8fc4ff', major: '#d9a8ff', grand: '#ffcf4a' }, J = ['mini', 'minor', 'major', 'grand']; await this.wipe(() => { if (this.m) this.m.trophy('#ffc83a'); }); this.say('JACKPOT TROPHY', '', 'gold', 0); await this.wait(1400); const n = 13 + J.indexOf(t.j) + (4 - 13 % 4); let k = 0;
    for (let i = 0; i <= n && !this.dead; i++) { k = (J.indexOf(t.j) - (n - i) % 4 + 8) % 4; this.say(SL_JPNAME[J[k]], '', 'jp', 0); this.msgEl.style.setProperty('--jc', C[J[k]]); TsSnd.tick(i); await this.wait(70 + i * i * 1.9); }
    if (this.dead) return; if (this.m) this.m.tint(G[t.j]); this.V.flashJp && this.V.flashJp(t.j); Snd.jackpot(t.j === 'grand' || t.j === 'major'); TsSnd.roar(1.3); this.say(SL_JPNAME[t.j] + ' JACKPOT', money(m2(t.amt * this.B)), 'jp won', 0); this.msgEl.style.setProperty('--jc', C[t.j]); this.add(t.amt, '', true); await this.wait(t.j === 'mini' ? 2400 : 3400);
  }
  async card() {
    const T = this.T, tot = m2(T.mult * this.B), row = (a, b, c = '') => `<li class="${c}"><span>${a}</span><b>${b}</b></li>`, saved = T.plays.filter(c => c.side === 1 && c.v), wr = T.plays.filter(c => c.wreck), gs = T.plays.filter(c => c.side === 0 && c.out === 'goal'), au = gs.filter(c => c.gold), m = v => money(m2(v * this.B)); this.msgEl.classList.remove('in');
    const sum = (l, f) => l.reduce((a, c) => a + f(c), 0), el = h('div', 'm-card', `<h3>${T.rush ? 'Golden Match' : T.win ? 'Victory' : 'Full time'}</h3><div class="fs"><span>You</span><b class="o">${T.you}</b><i>–</i><b class="b">${T.them}</b><span>Rivals</span></div><ul>${gs.length ? row(`${gs.length} goal${gs.length > 1 ? 's' : ''}${gs.length > 1 ? ` <em>the last paid ×${gs.length}</em>` : ''}`, m(sum(gs, c => c.v))) : ''}${au.length ? `<li class="x"><span>${au.length > 1 ? au.length + ' golden balls, the best' : 'Golden ball'}</span><b>×${Math.max(...au.map(c => c.gold))}</b></li>` : ''}${saved.length ? row(`${saved.length} save${saved.length > 1 ? 's' : ''}`, m(sum(saved, c => c.v))) : ''}${wr.length ? row(`${wr.length} wreck${wr.length > 1 ? 's' : ''}`, m(sum(wr, c => c.wreck))) : ''}${T.win ? row('Win: prizes doubled', '×2', 'x') : ''}${T.cheer ? row('Fans’ bonus', m(T.cheer)) : ''}${T.trophy ? row(`${SL_JPNAME[T.trophy.j]} jackpot trophy`, m(T.trophy.amt), 'x') : ''}</ul><div class="tt2"><span>Match total</span><b>${money(0)}</b></div>`);
    this.el.appendChild(el); void el.offsetWidth; el.classList.add('in'); const b = el.querySelector('.tt2 b'), t0 = performance.now(), D = this.V.hurry ? 200 : 900; const f = n => { if (this.dead) return; const t = Math.min(1, (n - t0) / D); b.textContent = money(t < 1 ? m2(tot * t) : tot); if (t < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); this.count(this.win, tot, 300); if (T.win) Snd.win(); await this.ask(4400, 3400);
  }
}

function strikersRulesTabs(paysTab, bet) {
  const M = E.SLOT_MACHINES.goal, x = v => `${Math.round(v * M.mscale * 20) / 20}×`, sh = M.shot.map(s => x(s[0])), gx = M.goldX.map(g => g[0]), li = (im, t) => `<li><img src="${im}" alt="" style="object-fit:contain"><p>${t}</p></li>`;
  return [
    { name: 'How it plays', html: () => `<ul class="pk-how">${li(SL_ART('goal', 'O'), '<b>Boost orbs</b> fly into your gauge. Any one of them can go supersonic and start a match.')}${li(SL_ART('goal', 'S'), '<b>3 KICKOFFs</b> on reels 1, 3 and 5 start a match too.')}${li(ART['gs-car'], '<b>Smash!</b> Now and then your cars blast through the middle reels and turn one, two or all three of them wild.')}</ul>
      <h4>The match</h4><p>It plays by itself. Just watch.</p><ul><li><b>Every goal pays more than the last.</b> Your 1st pays ×1, your 2nd ×2, your 3rd ×3 and so on. The harder the shot, the bigger the prize: ${sh[0]} to ${sh[sh.length - 1]} your bet before that.</li><li><b>A golden ball always goes in</b> and pays ${gx.slice(0, -1).join(', ')} or ${gx[gx.length - 1]} times as much on top.</li><li>Your saves and wrecks pay ${x(M.save)} each.</li><li><b>Win and the whole match doubles.</b></li><li><b>A draw goes to overtime.</b> The next goal wins, and if it’s yours you also lift a jackpot trophy: Mini, Minor, Major or Grand.</li><li><b>Golden Match:</b> once in a while every ball in the match is golden.</li><li>Lose and you keep everything you won. Every match pays at least ${x(M.floor)} your bet.</li></ul>
      <p class="note">The gauge is just for show: every boost orb has the same chance, however full it looks, at any bet.</p>` },
    paysTab,
    { name: 'Jackpots & odds', html: () => { const mt = SlotMeters.get('goal'); return `<table class="t paytab"><tr><th>Trophy</th><th>At ${money(bet)}</th><th>About</th></tr><tr><td>Grand</td><td>${money(mt.grand * bet)}</td><td>1 in 116,000 spins</td></tr><tr><td>Major</td><td>${money(mt.major * bet)}</td><td>1 in 11,400</td></tr><tr><td>Minor</td><td>${money(E.SLOT_FIXED.minor * bet)}</td><td>1 in 1,140</td></tr><tr><td>Mini</td><td>${money(E.SLOT_FIXED.mini * bet)}</td><td>1 in 360</td></tr></table><p>Trophies come from golden goals in overtime. The Grand and the Major grow with every spin and are shared by everyone online.</p><p>This machine pays back <b>${Math.round(E.SLOT_RTP * 100)}%</b> of what’s bet over the long run (house edge ${Math.round((1 - E.SLOT_RTP) * 100)}%), including the jackpots.</p><ul><li>A match comes about once every 48 spins and pays about 29× your bet on average. Half of them pay under 16×, one in ten pays 49× or more, and one in a hundred pays 250× or more.</li><li>You win about four matches in five. About one in four goes to overtime.</li><li>About one match in 80 is a Golden Match.</li><li>A smash comes about once every 28 spins.</li></ul><p class="note">Measured over 40 million simulated spins. Some symbol shapes are from game-icons.net (CC BY 3.0).</p>`; } },
  ];
}
