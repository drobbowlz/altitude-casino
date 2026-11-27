{
'use strict';
const E = window.Engine;
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const pos = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; return el; };
const money = n => { n = Math.round(n * 100) / 100; const neg = n < 0; n = Math.abs(n);
  const s = n % 1 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toLocaleString('en-US');
  return (neg ? '−$' : '$') + s; };
const pct = (x, d = 2) => (x * 100).toFixed(d) + '%';
const CW = 84, CH = 118;

/* ---------- persistence ---------- */
const DESKTOP = !!window.__DESKTOP;
const SAVE = DESKTOP && window.__SAVE && typeof window.__SAVE === 'object' ? window.__SAVE : {};
let saveTimer = null;
function pushSave(now) {
  clearTimeout(saveTimer);
  const send = () => { const body = JSON.stringify(SAVE); if (now && navigator.sendBeacon) navigator.sendBeacon('/api/save', new Blob([body], { type: 'application/json' })); else fetch('/api/save', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {}); };
  if (now) send(); else saveTimer = setTimeout(send, 350);
}
const store = DESKTOP ? {
  get(k, d) { return k in SAVE ? SAVE[k] : d; },
  set(k, v) { SAVE[k] = JSON.parse(JSON.stringify(v)); pushSave(false); },
} : {
  get(k, d) { try { const v = localStorage.getItem('altcasino.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('altcasino.' + k, JSON.stringify(v)); } catch (e) { /* storage blocked: session only */ } },
};
const settings = Object.assign({ sound: true, speed: 1, coach: false, count: false }, store.get('settings', {}));
settings.bj = Object.assign({}, E.BJ_DEFAULT, settings.bj || {});
settings.uth = Object.assign({}, E.UTH_DEFAULT, settings.uth || {});
let wallet = store.get('wallet', 5000);
function freshStats() {
  return {
    bj: { rounds: 0, hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, bj: 0, bust: 0, dbl: 0, split: 0, sur: 0, ins: 0, dealerBust: 0, coachN: 0, coachOK: 0, best: 0, worst: 0, expLoss: 0 },
    uth: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, fold: 0, noQual: 0, cats: Array(10).fill(0), tripsWon: 0, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0, bestHand: -1 },
    history: [],
  };
}
let stats = (() => { const s = store.get('stats', null), f = freshStats(); if (!s) return f;
  return { bj: Object.assign(f.bj, s.bj), uth: Object.assign(f.uth, s.uth), history: s.history || [] }; })();
function save() { store.set('settings', settings); store.set('wallet', wallet); store.set('stats', stats); }
const sleep = ms => new Promise(r => setTimeout(r, ms * settings.speed));
const UTH_EDGE = 0.02185; // per unit Ante, optimal strategy (Wizard of Odds)

/* ---------- sound (synthesised, no files) ---------- */
const Snd = {
  ctx: null,
  ok() {
    if (!settings.sound) return null;
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  noise(d, f, q, g, w = 0, type = 'bandpass') {
    const c = this.ok(); if (!c) return; const t = c.currentTime + w;
    const n = Math.ceil(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n) * (1 - i / n);
    const s = c.createBufferSource(); s.buffer = b; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gn = c.createGain(); gn.gain.value = g; s.connect(fl).connect(gn).connect(c.destination); s.start(t);
  },
  tone(f, d, g, w = 0, type = 'sine') {
    const c = this.ok(); if (!c) return; const t = c.currentTime + w;
    const o = c.createOscillator(), gn = c.createGain(); o.type = type; o.frequency.value = f;
    gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(c.destination); o.start(t); o.stop(t + d + 0.02);
  },
  card() { this.noise(0.09, 2400, 0.7, 0.6); },
  flip() { this.noise(0.05, 4200, 1.1, 0.35); },
  chip(n = 2) { for (let i = 0; i < Math.min(n, 4); i++) { const w = i * 0.05; this.tone(3000 + Math.random() * 1200, 0.045, 0.1, w, 'triangle'); this.noise(0.03, 6500, 1.4, 0.3, w); } },
  shuffle() { for (let i = 0; i < 26; i++) this.noise(0.03, 2800 + Math.random() * 1600, 0.8, 0.22, i * 0.034); },
  win() { [784, 988, 1319].forEach((f, i) => this.tone(f, 0.4, 0.05, i * 0.08)); },
  lose() { this.tone(196, 0.25, 0.04, 0, 'triangle'); },
};

/* ---------- cards ---------- */
const SUITCOL = ['#121212', '#c4102c', '#c4102c', '#121212'];
const PIPS = {
  0: [[125, 72], [125, 278, 1]],
  1: [[125, 72], [125, 175], [125, 278, 1]],
  2: [[80, 72], [170, 72], [80, 278, 1], [170, 278, 1]],
  3: [[80, 72], [170, 72], [125, 175], [80, 278, 1], [170, 278, 1]],
  4: [[80, 72], [170, 72], [80, 175], [170, 175], [80, 278, 1], [170, 278, 1]],
  5: [[80, 72], [170, 72], [125, 124], [80, 175], [170, 175], [80, 278, 1], [170, 278, 1]],
  6: [[80, 72], [170, 72], [125, 124], [80, 175], [170, 175], [125, 226, 1], [80, 278, 1], [170, 278, 1]],
  7: [[80, 72], [170, 72], [80, 141], [170, 141], [125, 175], [80, 209, 1], [170, 209, 1], [80, 278, 1], [170, 278, 1]],
  8: [[80, 72], [170, 72], [125, 106], [80, 141], [170, 141], [80, 209, 1], [170, 209, 1], [125, 244, 1], [80, 278, 1], [170, 278, 1]],
};
const SID = ['s-s', 's-h', 's-d', 's-c'];
function cardSVG(c) {
  const r = E.rankOf(c), s = E.suitOf(c), col = SUITCOL[s], id = SID[s];
  const lab = r === 8 ? '10' : E.RANKS[r];
  const corner = `<text x="31" y="60" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="${r === 8 ? 50 : 58}" fill="${col}" letter-spacing="${r === 8 ? -3 : 0}">${lab}</text><use href="#${id}" x="14" y="68" width="34" height="34" fill="${col}"/>`;
  let mid = '';
  if (r <= 8) {
    for (const [x, y, f] of PIPS[r]) mid += `<use href="#${id}" x="${x - 25}" y="${y - 25}" width="50" height="50" fill="${col}"${f ? ` transform="rotate(180 ${x} ${y})"` : ''}/>`;
  } else if (r === 12) {
    const big = s === 0 ? 132 : 76;
    mid = `<use href="#${id}" x="${125 - big / 2}" y="${175 - big / 2}" width="${big}" height="${big}" fill="${col}"/>` + (s === 0 ? `<circle cx="125" cy="175" r="80" fill="none" stroke="${col}" stroke-width="2" opacity=".35"/><circle cx="125" cy="175" r="88" fill="none" stroke="${col}" stroke-width="1" opacity=".25" stroke-dasharray="3 5"/>` : '');
  } else {
    const L = ['J', 'Q', 'K'][r - 9];
    const crown = r === 11 ? 'M93 82 L98 58 L111 72 L125 52 L139 72 L152 58 L157 82 Z' : r === 10 ? 'M95 82 L99 62 L112 74 L125 58 L138 74 L151 62 L155 82 Z' : 'M98 82 C100 66 112 58 125 58 C140 58 152 66 152 82 Z';
    const a1 = s % 2 ? '#1f3f8f' : '#c4102c', a2 = s % 2 ? '#c4102c' : '#1f3f8f';
    const half = `<path d="${crown}" fill="#d9a520" stroke="#6b4a00" stroke-width="2"/>${r === 10 ? '<circle cx="99" cy="61" r="4" fill="#d9a520"/><circle cx="125" cy="56" r="4" fill="#d9a520"/><circle cx="151" cy="61" r="4" fill="#d9a520"/>' : ''}
      <text x="125" y="143" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="62" fill="${col}">${L}</text>
      <path d="M52 148 L125 160 L198 148 L198 175 L52 175 Z" fill="${a1}"/><path d="M52 148 L125 160 L198 148" fill="none" stroke="#d9a520" stroke-width="5"/>
      <use href="#${id}" x="58" y="56" width="26" height="26" fill="${col}"/>`;
    mid = `<rect x="50" y="46" width="150" height="258" rx="6" fill="#fbf3dc" stroke="${col}" stroke-width="2.5"/>
      <rect x="56" y="52" width="138" height="246" rx="4" fill="none" stroke="${a2}" stroke-width="1.5" opacity=".6"/>
      <g>${half}</g><g transform="rotate(180 125 175)">${half}</g>`;
  }
  return `<svg viewBox="0 0 250 350"><rect width="250" height="350" rx="16" fill="#fffdf8"/>${mid}${corner}<g transform="rotate(180 125 175)">${corner}</g></svg>`;
}
function backSVG(col) {
  return `<svg viewBox="0 0 250 350"><rect width="250" height="350" rx="16" fill="#fbfaf6"/><rect x="13" y="13" width="224" height="324" rx="10" fill="${col}"/>
  <rect x="13" y="13" width="224" height="324" rx="10" fill="url(#lat)"/><rect x="22" y="22" width="206" height="306" rx="6" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="2"/>
  <circle cx="125" cy="175" r="40" fill="${col}" stroke="#fff" stroke-width="3"/><circle cx="125" cy="175" r="33" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
  <text x="125" y="190" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="40" fill="#fff">A</text></svg>`;
}
function makeCard(c, up, back) {
  const el = h('div', 'card');
  el.innerHTML = `<div class="flip${up ? ' up' : ''}"><div class="face front">${c == null ? '' : cardSVG(c)}</div><div class="face back">${backSVG(back)}</div></div>`;
  el._c = c; return el;
}
const flipUp = (el, up = true) => { el.firstChild.classList.toggle('up', up); };

/* ---------- chips ---------- */
const DENOMS = [
  { v: 5000, c: '#7a4b23', e: '#f1d7a8' }, { v: 1000, c: '#e7b622', e: '#6a2600', t: '#3c1d00' }, { v: 500, c: '#6b2d8f', e: '#f3e9ff' },
  { v: 100, c: '#1b1b1d', e: '#f2f2f2' }, { v: 25, c: '#1e8a3d', e: '#ffffff' }, { v: 5, c: '#c41f2f', e: '#ffffff' }, { v: 1, c: '#f3f1ea', e: '#2b55b0', t: '#1b2c5a' }];
const RACK = [1, 5, 25, 100, 500, 1000];
function chipEl(v) {
  const d = DENOMS.find(x => x.v === v);
  const e = h('div', 'chip', `<span>${v >= 1000 ? v / 1000 + 'K' : v}</span>`);
  e.style.setProperty('--c', d.c); e.style.setProperty('--e', d.e); if (d.t) e.style.setProperty('--t', d.t);
  return e;
}
function breakdown(a) {
  const out = []; a = Math.round(a * 100) / 100;
  for (const d of DENOMS) while (a >= d.v - 1e-9) { out.push(d.v); a = Math.round((a - d.v) * 100) / 100; }
  if (a > 0) out.push('c' + a);
  return out;
}
function renderStack(st, amount) {
  st.innerHTML = ''; st._amt = amount || 0; if (!amount) return;
  breakdown(amount).slice(0, 16).forEach((v, i) => {
    let c; if (typeof v === 'string') { c = h('div', 'chip coin', `<span>${Math.round(parseFloat(v.slice(1)) * 100)}¢</span>`); c.style.left = '14px'; }
    else c = chipEl(v);
    c.style.transform = `translateY(${-i * 5}px)`; st.appendChild(c);
  });
}

/* ---------- stage ---------- */
const S = {
  wrap: null, el: null, fx: null, scale: 1, orient: 'L', game: null,
  fit() {
    const g = this.game; if (!g) return;
    const vw = innerWidth, vh = innerHeight;
    const sL = Math.min(vw / g.L('L').W, vh / g.L('L').H), sP = Math.min(vw / g.L('P').W, vh / g.L('P').H);
    const o = sP > sL * 1.08 ? 'P' : 'L';
    if (o !== this.orient || !this.el.dataset.o) { this.orient = o; this.el.dataset.o = o; this.el.classList.toggle('port', o === 'P'); g.relayout(); }
    const L = g.L(); this.scale = Math.min(vw / L.W, vh / L.H);
    this.el.style.width = L.W + 'px'; this.el.style.height = L.H + 'px';
    this.el.style.transform = `translate(${(vw - L.W * this.scale) / 2}px,${(vh - L.H * this.scale) / 2}px) scale(${this.scale})`;
  },
  pt(el) { const r = el.getBoundingClientRect(), s = this.el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - s.left) / this.scale, y: (r.top + r.height / 2 - s.top) / this.scale }; },
};
function flyStack(amount, from, to, dur = 430) {
  return new Promise(res => {
    if (!amount || !from || !to) { res(); return; }
    const st = pos(h('div', 'stack'), from.x, from.y); renderStack(st, amount); S.fx.appendChild(st); Snd.chip(2);
    const a = st.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${to.x - from.x}px,${to.y - from.y}px)` }], { duration: dur * settings.speed, easing: 'cubic-bezier(.3,.6,.2,1)' });
    a.onfinish = () => { st.remove(); res(); }; a.oncancel = a.onfinish;
  });
}
async function flyCard(el, from, o = {}) {
  const rot = o.rot || 0, sc = o.sc || 1, dur = (o.dur || 400) * settings.speed;
  el.style.transform = `rotate(${rot}deg)`;
  const to = S.pt(el); const dx = (from.x - to.x) / sc, dy = (from.y - to.y) / sc;
  Snd.card();
  const a = el.animate([{ transform: `translate(${dx}px,${dy}px) rotate(${rot - 30}deg) scale(.9)` }, { transform: `translate(0,0) rotate(${rot}deg)` }], { duration: dur, easing: 'cubic-bezier(.2,.75,.25,1)' });
  if (o.up) setTimeout(() => { flipUp(el); }, dur * 0.3);
  try { await a.finished; } catch (e) { /* cancelled */ }
}
function sweepCards(els, to) {
  return Promise.all(els.filter(Boolean).map((el, i) => {
    const p = S.pt(el); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = ''; el.classList.remove('hi', 'dim'); S.fx.appendChild(el); flipUp(el, false);
    const a = el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${to.x - p.x}px,${to.y - p.y}px) rotate(-90deg) scale(.55)`, opacity: 0.15 }],
      { duration: 480 * settings.speed, delay: i * 35 * settings.speed, easing: 'ease-in', fill: 'forwards' });
    return a.finished.catch(() => {}).then(() => el.remove());
  }));
}
function toast(msg, ok) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('ok', !!ok); t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600); }

/* ---------- icons ---------- */
const IC = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  coach: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.6c.6.5.8 1.3.8 2.4h6c0-1.1.2-1.9.8-2.4A6 6 0 0 0 12 3z"/></svg>',
  count: '<svg viewBox="0 0 24 24"><path d="M5 4v16M19 4v16M5 8h14M5 16h14"/><circle cx="9" cy="8" r="1.6"/><circle cx="14" cy="16" r="1.6"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/></svg>',
  odds: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.2v.6"/></svg>',
  set: '<svg viewBox="0 0 24 24"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
  snd: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
};

/* ---------- felt cloth ---------- */
function clothSVG(kind, L, print) {
  const [x0, y0, x1, ya, ry] = L.felt, rx = (x1 - x0) / 2;
  const P = (o = 0) => `M${x0 - o} ${y0 - o} H${x1 + o} V${ya} A${rx + o} ${ry + o} 0 0 1 ${x0 - o} ${ya} Z`;
  const f = kind === 'bj' ? ['#16904f', '#0b6234', '#053a1d'] : ['#2366b8', '#13458a', '#08214a'];
  return `<svg class="cloth" viewBox="0 0 ${L.W} ${L.H}" preserveAspectRatio="none" aria-hidden="true">
  <defs><radialGradient id="felt${kind}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="${f[0]}"/><stop offset=".55" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[2]}"/></radialGradient>
  <linearGradient id="rail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b3320"/><stop offset=".55" stop-color="#3a160c"/><stop offset="1" stop-color="#1c0905"/></linearGradient>
  <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b3a1e"/><stop offset=".5" stop-color="#8a5a2d"/><stop offset="1" stop-color="#3a220f"/></linearGradient>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .09"/></feComponentTransfer><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="12"/></filter></defs>
  <path d="${P(30)}" fill="#000" opacity=".6" filter="url(#soft)" transform="translate(0 18)"/>
  <path d="${P(30)}" fill="url(#rail)"/>
  <path d="${P(16)}" fill="none" stroke="rgba(255,214,170,.22)" stroke-width="1.6" stroke-dasharray="7 6"/>
  <path d="${P(0)}" fill="url(#felt${kind})"/>
  <path d="${P(0)}" fill="#fff" filter="url(#grain)"/>
  <path d="${P(0)}" fill="none" stroke="#0b0604" stroke-width="5"/>
  <rect x="${x0 - 30}" y="${y0 - 30}" width="${x1 - x0 + 60}" height="30" fill="url(#wood)"/>
  <text x="${(x0 + x1) / 2}" y="${y0 - 9}" text-anchor="middle" font-family="Cinzel,serif" font-size="13" fill="rgba(255,228,170,.55)" letter-spacing="6">ALTITUDE CASINO</text>
  ${print}</svg>`;
}
const GOLD = '#e7c66b';
function arcPath(cx, cy, r, id) { return `<path id="${id}" d="M${cx - r} ${cy} A${r} ${r} 0 0 0 ${cx + r} ${cy}" fill="none"/>`; }
function arcText(id, txt, size, fill = GOLD, extra = '') { return `<text font-family="Cinzel,serif" font-weight="700" font-size="${size}" fill="${fill}" ${extra}><textPath href="#${id}" startOffset="50%" text-anchor="middle">${txt}</textPath></text>`; }

/* =====================================================================
   Base table
   ===================================================================== */
class Table {
  constructor() { this.sel = store.get('chip', 25); this.mode = 'betting'; this.busy = false; this.disc = 0; }
  L(o) { return this.LAY[o || S.orient]; }
  mount() {
    S.game = this; const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden');
    S.el = h('div', ''); S.el.id = 'stage'; wrap.appendChild(S.el); S.el.dataset.o = '';
    this.build(); S.fit();
  }
  hud(title, limits, extra) {
    const hud = h('div', 'hud');
    hud.innerHTML = `<button class="hb" data-k="lobby" aria-label="Back to lobby">${IC.back}<span class="t">Lobby</span></button>
      <div class="ttl">${title}<small>${limits}</small></div>
      ${extra}
      <button class="hb${settings.coach ? ' on' : ''}" data-k="coach" aria-pressed="${settings.coach}">${IC.coach}<span class="t">Coach</span></button>
      <button class="hb" data-k="stats">${IC.stats}<span class="t">Stats</span></button>
      <button class="hb" data-k="odds">${IC.odds}<span class="t">Rules &amp; odds</span></button>
      <button class="hb" data-k="settings" aria-label="Table settings">${IC.set}</button>
      <button class="hb" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>
      ${DESKTOP ? `<button class="hb" data-k="full" aria-label="Full screen" title="Full screen (F11)">${IC.full}</button>` : ''}
      <div class="bank"><span>Chips</span><b id="bankv"></b></div>`;
    hud.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.hudClick(b.dataset.k, b); });
    return hud;
  }
  hudClick(k, b) {
    if (k === 'lobby') { if (this.mode !== 'betting' || this.busy) { toast('Finish the hand before leaving the table.'); return; } this.leave(); }
    else if (k === 'coach') { settings.coach = !settings.coach; b.classList.toggle('on', settings.coach); save(); this.refresh(); toast(settings.coach ? 'Coach on: the best play is highlighted.' : 'Coach off.', true); }
    else if (k === 'count') { settings.count = !settings.count; b.classList.toggle('on', settings.count); save(); this.refresh(); }
    else if (k === 'sound') { settings.sound = !settings.sound; b.innerHTML = settings.sound ? IC.snd : IC.mute; save(); Snd.chip(); }
    else if (k === 'full') toggleFull();
    else if (k === 'stats') openStats(this.key);
    else if (k === 'odds') this.openOdds();
    else if (k === 'settings') { if (this.mode !== 'betting' || this.busy) { toast('Table settings can be changed between hands.'); return; } this.openSettings(); }
  }
  leave() { this.sync(); S.game = null; $('#tableWrap').classList.add('hidden'); $('#tableWrap').innerHTML = ''; document.title = 'Altitude Casino'; showLobby(); }
  panel() {
    const p = h('div', 'panel'); this.panelEl = p;
    const rack = h('div', 'rack'); this.rackEl = rack;
    RACK.forEach(v => { const b = h('button', 'rchip'); b.dataset.v = v; b.setAttribute('aria-label', '$' + v + ' chip'); b.appendChild(chipEl(v)); b.onclick = () => { this.sel = v; store.set('chip', v); this.markRack(); Snd.chip(1); }; rack.appendChild(b); });
    this.infoEl = h('div', 'info'); this.actsEl = h('div', 'acts');
    p.append(rack, this.infoEl, this.actsEl); return p;
  }
  markRack() { for (const b of this.rackEl.children) { b.classList.toggle('sel', +b.dataset.v === this.sel); b.disabled = this.mode !== 'betting' || +b.dataset.v > this.dispBank + 1e-9; } }
  rackPt() { const b = [...this.rackEl.children].find(x => +x.dataset.v === this.sel) || this.rackEl; return S.pt(b); }
  homePt() { return S.pt(this.rackEl); }
  trayPt() { return S.pt(this.trayEl); }
  setBank(v) { this.dispBank = v; const el = $('#bankv'); if (el) el.textContent = money(v); if (this.rackEl) this.markRack(); }
  say(msg, ms) { const s = this.sayEl; if (!msg) { s.classList.remove('show'); return; } s.textContent = msg; s.classList.add('show'); clearTimeout(s._t); if (ms) s._t = setTimeout(() => s.classList.remove('show'), ms * settings.speed); }
  setActs(list) {
    this.actsEl.innerHTML = ''; this.btns = {};
    for (const a of list) {
      const b = h('button', 'act ' + a.cls, a.label + (a.sub ? `<small>${a.sub}</small>` : '')); b.disabled = !!a.off; b.onclick = () => this.press(a.k);
      if (a.key) b.title = 'Keyboard: ' + a.key; this.btns[a.k] = b; this.actsEl.appendChild(b);
    }
  }
  tip(k) { for (const key in this.btns) this.btns[key].classList.toggle('tip', key === k && settings.coach); }
  furniture(L, machine) {
    const f = this.furn = h('div', 'layer');
    this.trayEl = h('div', 'tray'); this.trayEl.innerHTML = ['#f3f1ea', '#c41f2f', '#c41f2f', '#1e8a3d', '#1e8a3d', '#1e8a3d', '#1b1b1d', '#1b1b1d', '#6b2d8f', '#e7b622'].map(c => `<i style="--c:${c}"></i>`).join('');
    this.shoeEl = h('div', 'shoe' + (machine ? ' machine' : ''), machine ? '<span class="led"></span><span class="lbl">Shuffler</span>' : '<div class="lvl"><i></i></div><div class="cut"></div>');
    this.shoeEl.style.setProperty('--back', this.backCol);
    this.discEl = h('div', 'discard', '<i></i>'); this.discEl.style.setProperty('--back', this.backCol);
    this.sayEl = h('div', 'say');
    f.append(this.trayEl, this.shoeEl, this.discEl);
    return f;
  }
  placeFurniture(L) {
    pos(this.trayEl, L.tray[0] - L.tray[2] / 2, L.tray[1]); this.trayEl.style.width = L.tray[2] + 'px';
    pos(this.shoeEl, L.shoe[0], L.shoe[1]); pos(this.discEl, L.disc[0], L.disc[1]); pos(this.sayEl, L.say[0], L.say[1]);
  }
  shoePt() { const p = S.pt(this.shoeEl); return { x: p.x - 20, y: p.y + 10 }; }
  discPt() { return S.pt(this.discEl); }
  setDiscard(n, total) { this.disc = n; this.discEl.firstChild.style.height = Math.min(100, 6 + 94 * n / total) + 'px'; }
  async collect(amount) { if (amount > 0) { await flyStack(amount, this.trayPt(), this.homePt(), 380); } }
  onKey(e) {
    if (!$('#modal').classList.contains('hidden')) { if (e.key === 'Escape') closeModal(); return; }
    const k = e.key.toLowerCase(); const map = this.keys(); const a = map[k === ' ' ? 'space' : k];
    if (a && this.btns[a] && !this.btns[a].disabled) { e.preventDefault(); this.press(a); }
  }
  sync() { wallet = this.g.bank; save(); }
  record(net) {
    stats.history.push({ t: Date.now(), b: Math.round(this.g.bank * 100) / 100 }); if (stats.history.length > 400) stats.history.shift();
    this.sync();
  }
}

/* =====================================================================
   Blackjack
   ===================================================================== */
class BJTable extends Table {
  constructor() {
    super(); this.key = 'bj'; this.backCol = '#9b1c22';
    this.g = new E.Blackjack(settings.bj, wallet); this.pend = [0, 0, 0]; this.hist = [[], [], []]; this.last = null; this.rc = 0;
    this.LAY = {
      L: { W: 1280, H: 860, felt: [40, 66, 1240, 300, 440], shoe: [1130, 138], disc: [150, 138], tray: [640, 92, 300], dealer: [640, 128], arc: [640, -250, 545, 572, 590, 624, 300], spots: [[880, 540], [640, 596], [400, 540]], plaque: [205, 335], count: [92, 214], say: [640, 268] },
      P: { W: 600, H: 1180, felt: [16, 66, 584, 540, 420], shoe: [488, 138], disc: [92, 138], tray: [300, 92, 190], dealer: [300, 128], arc: [300, -300, 600, 627, 645, 679, 230], spots: [[478, 770], [300, 822], [122, 770]], plaque: [300, 452], count: [34, 214], say: [300, 262] },
    };
  }
  get r() { return this.g.r; }
  build() {
    document.title = 'Blackjack · Altitude Casino';
    const r = this.r; this.dispBank = this.g.bank;
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture());
    this.plaque = h('div', 'plaque'); this.furn.appendChild(this.plaque);
    this.countEl = h('div', 'count'); this.furn.appendChild(this.countEl);
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none';
    S.el.append(this.spotLayer, this.cardLayer);
    this.spots = [0, 1, 2].map(i => {
      const el = h('div', 'spot can'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', ['First base', 'Middle', 'Third base'][i] + ' betting spot');
      el.addEventListener('click', () => this.addChip(i));
      el.addEventListener('contextmenu', e => { e.preventDefault(); this.removeChip(i); });
      let lp; el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') lp = setTimeout(() => { lp = 'done'; this.removeChip(i); }, 500); });
      el.addEventListener('pointerup', () => { if (lp !== 'done') clearTimeout(lp); lp = null; });
      const st = h('div', 'stack'), amt = h('div', 'amt'), ins = h('div', 'stack');
      this.spotLayer.append(el, st, amt); this.cardLayer.appendChild(ins);
      return { el, st, amt, ins, hands: [] };
    });
    this.dealerEl = h('div', 'hand'); this.dealerTot = h('div', 'tot'); this.dealerEl.appendChild(this.dealerTot); this.dealerTot.style.display = 'none';
    this.cardLayer.appendChild(this.dealerEl); this.dealerCards = [];
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud('Blackjack', `${money(r.min)}–${money(r.max)}`, `<button class="hb${settings.count ? ' on' : ''}" data-k="count" aria-pressed="${settings.count}">${IC.count}<span class="t">Count</span></button>`), this.panel());
    S.el.classList.add('betting');
    this.setBank(this.g.bank); this.enterBetting(true);
  }
  relayout() {
    const L = this.L(), r = this.r;
    const [cx, cy, R1, R2, B1, B2, BW] = L.arc;
    const band = (r1, r2) => { const a1 = Math.acos(-BW / r2), a2 = Math.acos(BW / r2); const p = (rr, a) => `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
      return `M${p(r2, a1)} A${r2} ${r2} 0 0 0 ${p(r2, a2)} L${p(r1, a2)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} Z`; };
    const print = `${arcPath(cx, cy, R1, 'bja1')}${arcPath(cx, cy, R2, 'bja2')}${arcPath(cx, cy, B2 - 9, 'bja3')}
      ${arcText('bja1', 'BLACKJACK PAYS ' + (r.bjPays === 1.5 ? '3 TO 2' : '6 TO 5'), 31)}
      ${arcText('bja2', r.h17 ? 'Dealer must draw to 16 and hit soft 17' : 'Dealer must draw to 16 and stand on all 17s', 17, 'rgba(255,248,225,.82)', 'font-weight="500"')}
      <path d="${band(B1, B2)}" fill="rgba(0,0,0,.14)" stroke="${GOLD}" stroke-width="2" opacity=".9"/>
      ${arcText('bja3', 'INSURANCE PAYS 2 TO 1', 17)}`;
    this.clothHost.innerHTML = clothSVG('bj', L, print);
    this.placeFurniture(L);
    pos(this.plaque, L.plaque[0], L.plaque[1]);
    this.plaque.innerHTML = `Blackjack ${money(r.min)} – ${money(r.max)}<small>${r.decks} deck${r.decks > 1 ? 's' : ''} · ${r.h17 ? 'H17' : 'S17'} · ${r.das ? 'DAS' : 'no DAS'}${r.surrender ? ' · Late surrender' : ''}</small>`;
    pos(this.countEl, L.count[0], L.count[1]);
    this.spots.forEach((sp, i) => { const [x, y] = L.spots[i]; pos(sp.el, x, y); pos(sp.st, x, y); pos(sp.amt, x, y + 52); const ip = this.insPt(i); pos(sp.ins, ip.x, ip.y); this.layoutSpot(i); });
    this.layoutDealer(); this.updShoe(); this.updCount();
  }
  insPt(i) { const L = this.L(); const [cx, cy, , , B1, B2] = L.arc, [x, y] = L.spots[i]; const a = Math.atan2(y - cy, x - cx), rr = (B1 + B2) / 2 + 2; return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) }; }
  handGeom(s, i, n) {
    const [sx, sy] = this.L().spots[s]; const sc = n <= 1 ? 1 : n === 2 ? 0.86 : 0.7; const gap = n <= 1 ? 0 : n === 2 ? 116 : 96;
    const x = sx + (i - (n - 1) / 2) * gap; return { x, sy, sc, left: x - CW * sc / 2, top: sy - 62 - CH * sc };
  }
  layoutSpot(s) {
    const sp = this.spots[s], n = sp.hands.length;
    sp.hands.forEach((hd, i) => {
      const g = this.handGeom(s, i, n); hd.sc = g.sc;
      pos(hd.el, g.left, g.top); hd.el.style.transform = `scale(${g.sc})`;
      hd.cards.forEach((c, k) => this.placeCard(hd, c, k));
      const bx = n > 1 ? g.x : g.x, by = g.sy;
      pos(hd.betSt, bx, by); pos(hd.dblSt, bx + 34, by + 18); pos(hd.paySt, n > 1 ? bx : bx + 56, n > 1 ? by + 46 : by - 4);
      pos(hd.badge, g.x, g.top + CH * g.sc / 2);
    });
    sp.amt.textContent = n ? '' : (this.pend[s] ? money(this.pend[s]) : '');
  }
  placeCard(hd, el, k) {
    const side = el._side; pos(el, k * 18 + (side ? 16 : 0), -k * 26 + (side ? 8 : 0)); el.style.transform = side ? 'rotate(90deg)' : '';
    pos(hd.tot, -6, CH - 16);
  }
  layoutDealer() {
    const L = this.L(), n = Math.max(2, this.dealerCards.length), step = CW * 0.62, w = CW + (n - 1) * step;
    pos(this.dealerEl, L.dealer[0] - w / 2, L.dealer[1]);
    this.dealerCards.forEach((c, k) => pos(c, k * step, 0));
    pos(this.dealerTot, -6, CH - 16);
  }
  updShoe() {
    const sh = this.g.shoe; const lvl = this.shoeEl.querySelector('.lvl i'), cut = this.shoeEl.querySelector('.cut');
    if (lvl) lvl.style.height = (100 * sh.remaining / sh.size) + '%';
    if (cut) { cut.style.bottom = (12 + 86 * (sh.size - sh.cut) / sh.size) + 'px'; cut.style.display = sh.pos >= sh.cut ? 'none' : ''; }
  }
  hilo(c) { const v = E.bjVal(c); return v <= 6 ? 1 : v >= 10 ? -1 : 0; }
  seen(c) { this.rc += this.hilo(c); this.updCount(); }
  updCount() {
    this.countEl.classList.toggle('hidden', !settings.count);
    const decks = Math.max(0.25, this.g.shoe.remaining / 52); const tc = this.rc / decks;
    this.countEl.innerHTML = `Hi-Lo running <b>${this.rc > 0 ? '+' : ''}${this.rc}</b><br>True <b>${tc > 0 ? '+' : ''}${tc.toFixed(1)}</b> · ${decks.toFixed(1)} decks left`;
  }
  refresh() { this.updCount(); if (this.mode === 'play') this.showPlay(); }
  keys() { return { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender', space: this.mode === 'betting' ? 'deal' : this.mode === 'insurance' ? 'noins' : 'stand', enter: 'deal', i: 'ins', n: 'noins', c: 'clear', b: 'rebet' }; }

  /* ----- betting ----- */
  enterBetting(first) {
    this.mode = 'betting'; S.el.classList.add('betting'); this.spots.forEach(sp => sp.el.classList.add('can'));
    const tot = this.pend.reduce((a, b) => a + b, 0);
    this.setActs([
      { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
      { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !this.last || !!tot, key: 'B', sub: this.last ? money(this.last.reduce((a, b) => a + b, 0)) : '' },
      { k: 'deal', label: 'Deal', cls: 'a-deal', off: !tot && !this.last, key: 'Space' },
    ]);
    this.infoEl.innerHTML = tot ? `<b>Bet ${money(tot)}</b>Click a circle to add your ${money(this.sel)} chip · right-click removes` : `<b>Place your bets</b>Pick a chip, then click up to three circles`;
    this.markRack(); this.tip(null);
    if (first) this.say(this.g.freshShoe ? 'New shoe — place your bets' : 'Place your bets', 2200);
  }
  addChip(i) {
    if (this.mode !== 'betting' || this.busy) return;
    const v = this.sel; if (v > this.dispBank + 1e-9) { toast('Not enough chips — visit the cashier in the lobby.'); return; }
    if (this.pend[i] + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)} per spot.`); return; }
    const from = this.rackPt(); this.pend[i] += v; this.hist[i].push(v); this.setBank(this.dispBank - v);
    const sp = this.spots[i]; flyStack(v, from, { x: parseFloat(sp.st.style.left), y: parseFloat(sp.st.style.top) - (breakdown(this.pend[i]).length - 1) * 5 }, 300).then(() => { renderStack(sp.st, this.pend[i]); this.layoutSpot(i); });
    this.enterBetting();
  }
  removeChip(i) {
    if (this.mode !== 'betting' || this.busy || !this.hist[i].length) return;
    const v = this.hist[i].pop(); this.pend[i] -= v; this.setBank(this.dispBank + v); renderStack(this.spots[i].st, this.pend[i]); this.layoutSpot(i); Snd.chip(1); this.enterBetting();
  }
  async press(k) {
    if (this.busy) return;
    if (k === 'clear') { const t = this.pend.reduce((a, b) => a + b, 0); await Promise.all(this.spots.map((sp, i) => this.pend[i] && flyStack(this.pend[i], S.pt(sp.el), this.homePt(), 300))); this.spots.forEach((sp, i) => { renderStack(sp.st, 0); this.pend[i] = 0; this.hist[i] = []; this.layoutSpot(i); }); this.setBank(this.dispBank + t); this.enterBetting(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.pend.some(Boolean) && this.last)) {
      const need = this.last.reduce((a, b) => a + b, 0); if (need > this.dispBank + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      this.last.forEach((v, i) => { if (v) { this.pend[i] = v; this.hist[i] = breakdown(v).filter(x => typeof x === 'number'); renderStack(this.spots[i].st, v); this.layoutSpot(i); } });
      this.setBank(this.dispBank - need); Snd.chip(3); this.enterBetting(); if (k === 'rebet') return;
    }
    if (k === 'deal') return this.deal();
    if (this.mode === 'insurance' && (k === 'ins' || k === 'noins')) return this.insure(k === 'ins');
    if (this.mode === 'play' && ['hit', 'stand', 'double', 'split', 'surrender'].includes(k)) return this.act(k);
  }
  async deal() {
    const err = this.g.validate(this.pend); if (err) { toast(err); return; }
    this.busy = true; this.mode = 'dealing'; S.el.classList.remove('betting'); this.spots.forEach(sp => sp.el.classList.remove('can'));
    this.setActs([]); this.infoEl.innerHTML = '<b>Dealing…</b>'; this.markRack();
    this.last = this.pend.slice(); this.roundBets = this.pend.reduce((a, b) => a + b, 0);
    const ev = this.g.start(this.pend.slice());
    this.spots.forEach((sp, i) => {
      sp.hands.forEach(hd => hd.el.remove()); sp.hands = [];
      if (this.pend[i]) { renderStack(sp.st, 0); const hd = this.newHand(i, this.pend[i]); sp.hands.push(hd); renderStack(hd.betSt, this.pend[i]); }
      this.layoutSpot(i);
    });
    this.pend = [0, 0, 0]; this.hist = [[], [], []];
    await this.run(ev); this.busy = false; this.next();
  }
  newHand(s, bet) {
    const el = h('div', 'hand'), tot = h('div', 'tot'), badge = h('div', 'badge'), betSt = h('div', 'stack'), dblSt = h('div', 'stack'), paySt = h('div', 'stack');
    tot.style.display = 'none'; el.appendChild(tot); this.cardLayer.append(el, betSt, dblSt, paySt, badge);
    return { el, tot, badge, betSt, dblSt, paySt, cards: [], vals: [], bet, dbl: 0, sc: 1 };
  }
  removeHandUI(hd) { [hd.el, hd.betSt, hd.dblSt, hd.paySt, hd.badge].forEach(e => e.remove()); }
  updTot(hd) {
    if (!hd.vals.length) { hd.tot.style.display = 'none'; return; }
    const { total, soft } = E.bjTotal(hd.vals); hd.tot.style.display = '';
    hd.tot.className = 'tot' + (total > 21 ? ' bust' : total === 21 ? ' good' : '');
    hd.tot.textContent = E.isBJ(hd.vals) && !hd.split ? 'BJ' : soft && total < 21 ? `${total - 10} / ${total}` : total;
  }
  updDealerTot(all) {
    const vis = all ? this.dealerCards.map(c => c._c) : this.dealerCards.filter(c => c.firstChild.classList.contains('up')).map(c => c._c);
    if (!vis.length) { this.dealerTot.style.display = 'none'; return; }
    const { total, soft } = E.bjTotal(vis); this.dealerTot.style.display = '';
    this.dealerTot.className = 'tot' + (total > 21 ? ' bust' : '');
    this.dealerTot.textContent = vis.length === 2 && total === 21 ? 'BJ' : soft && total < 21 && !(total >= 17 && all) ? `${total - 10} / ${total}` : total;
  }
  badge(hd, txt, cls) { hd.badge.textContent = txt; hd.badge.className = 'badge show ' + cls; }
  async run(ev) { for (const e of ev) await this.on(e); }
  async on(e) {
    const L = this.L();
    switch (e.t) {
      case 'shuffle': await this.shuffleAnim(); break;
      case 'burn': {
        const el = makeCard(null, false, this.backCol); pos(el, L.disc[0] - CW / 2, L.disc[1] - CH / 2); S.fx.appendChild(el);
        await flyCard(el, this.shoePt(), { dur: 420 }); el.remove(); this.setDiscard(this.disc + 1, this.g.shoe.size); this.say('Burn card', 900); this.updShoe(); break;
      }
      case 'card': {
        if (e.spot < 0) {
          const el = makeCard(e.card, false, this.backCol); this.dealerCards.push(el); this.dealerEl.appendChild(el); this.layoutDealer();
          await flyCard(el, this.shoePt(), { up: !e.down });
          if (!e.down) { this.seen(e.card); this.updDealerTot(); }
        } else {
          const hd = this.spots[e.spot].hands[e.hand]; const el = makeCard(e.card, false, this.backCol); el._side = e.side;
          hd.cards.push(el); hd.vals.push(e.card); hd.el.appendChild(el); this.placeCard(hd, el, hd.cards.length - 1);
          await flyCard(el, this.shoePt(), { up: true, rot: e.side ? 90 : 0, sc: hd.sc });
          this.seen(e.card); this.updTot(hd);
        }
        this.updShoe(); await sleep(70); break;
      }
      case 'insurance': this.say('Dealer shows an Ace — insurance?'); break;
      case 'insBet': { const sp = this.spots[e.spot]; await flyStack(e.amount, this.homePt(), this.insPt(e.spot)); renderStack(sp.ins, e.amount); this.setBank(this.dispBank - e.amount); stats.bj.ins++; break; }
      case 'peek': {
        this.say(bjValUp(this.dealerCards[0]._c) === 11 ? 'Dealer checks for blackjack…' : 'Ten showing — dealer checks for blackjack…');
        const hole = this.dealerCards[1]; await hole.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotateX(28deg)' }, { transform: 'none' }], { duration: 750 * settings.speed, easing: 'ease-in-out' }).finished.catch(() => {});
        if (!e.bj) this.say('No blackjack', 900); await sleep(250); break;
      }
      case 'insResult': {
        const sp = this.spots[e.spot]; const p = this.insPt(e.spot);
        if (e.win) { await flyStack(e.amount * 2, this.trayPt(), { x: p.x + 40, y: p.y }); await sleep(350); await flyStack(e.ret, p, this.homePt()); this.setBank(this.dispBank + e.ret); }
        else await flyStack(e.amount, p, this.trayPt());
        renderStack(sp.ins, 0); break;
      }
      case 'reveal': {
        const hole = this.dealerCards[1]; Snd.flip(); flipUp(hole); await sleep(380); this.seen(hole._c); this.updDealerTot(true);
        if (e.bj) this.say('Dealer has blackjack'); await sleep(300); break;
      }
      case 'turn': {
        this.spots.forEach(sp => sp.hands.forEach(hd => hd.el.classList.remove('active')));
        this.spots[e.spot].hands[e.hand].el.classList.add('active'); break;
      }
      case 'split': {
        const sp = this.spots[e.spot]; const hd = sp.hands[e.hand]; const nh = this.newHand(e.spot, e.amount); nh.split = hd.split = true;
        const moved = hd.cards.pop(); hd.vals.pop(); const from = S.pt(moved);
        sp.hands.splice(e.hand + 1, 0, nh); nh.cards.push(moved); nh.vals.push(moved._c); nh.el.appendChild(moved);
        this.layoutSpot(e.spot); renderStack(nh.betSt, e.amount); await flyStack(e.amount, this.homePt(), S.pt(nh.betSt));
        this.setBank(this.dispBank - e.amount); this.updTot(hd); this.updTot(nh); stats.bj.split++;
        const to = S.pt(moved); moved.animate([{ transform: `translate(${(from.x - to.x) / nh.sc}px,${(from.y - to.y) / nh.sc}px)` }, { transform: 'none' }], { duration: 300 }); await sleep(320); break;
      }
      case 'double': {
        const hd = this.spots[e.spot].hands[e.hand]; hd.dbl = e.amount; await flyStack(e.amount, this.homePt(), S.pt(hd.dblSt)); renderStack(hd.dblSt, e.amount); this.setBank(this.dispBank - e.amount); stats.bj.dbl++; break;
      }
      case 'dealerDone': this.say(e.bust ? 'Dealer busts!' : `Dealer has ${e.total}`); if (e.bust) stats.bj.dealerBust++; await sleep(450); break;
      case 'settle': await this.settle(e); break;
      case 'clearHand': {
        const hd = this.spots[e.spot].hands[e.hand]; await sleep(650);
        await sweepCards(hd.cards, this.discPt()); hd.cards = []; hd.tot.style.display = 'none'; hd.el.classList.remove('active'); this.setDiscard(this.disc + hd.vals.length, this.g.shoe.size);
        if (hd.paid) { await flyStack(hd.paid, S.pt(hd.betSt), this.homePt()); this.setBank(this.dispBank + hd.paid); renderStack(hd.betSt, 0); renderStack(hd.paySt, 0); renderStack(hd.dblSt, 0); hd.paid = 0; }
        hd.badge.classList.remove('show'); hd.cleared = true; break;
      }
      case 'end': await this.endRound(e); break;
    }
  }
  async settle(e) {
    const hd = this.spots[e.spot].hands[e.hand]; const st = stats.bj; st.hands++;
    const res = e.result, profit = e.ret - e.bet;
    if (res === 'win' || res === 'bj' || res === 'even') {
      st.win++; if (res === 'bj') st.bj++;
      this.badge(hd, res === 'bj' ? `Blackjack +${money(profit)}` : res === 'even' ? `Even money +${money(profit)}` : `Win +${money(profit)}`, res === 'win' ? 'win' : 'bj');
      Snd.win(); await flyStack(profit, this.trayPt(), S.pt(hd.paySt)); renderStack(hd.paySt, profit); hd.paid = e.ret;
    } else if (res === 'push') { st.push++; this.badge(hd, 'Push', 'push'); hd.paid = e.ret; }
    else if (res === 'surrender') {
      st.sur++; st.lose++; this.badge(hd, `Surrender −${money(e.bet / 2)}`, 'push');
      await flyStack(e.bet / 2, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, e.bet / 2); hd.paid = e.ret;
    } else {
      st.lose++; if (res === 'bust') st.bust++;
      this.badge(hd, res === 'bust' ? 'Bust' : 'Lose', 'lose'); Snd.lose();
      await sleep(250); await flyStack(e.bet, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); hd.paid = 0;
    }
    await sleep(160);
  }
  async endRound(e) {
    await sleep(1100);
    const pays = []; let back = 0;
    this.spots.forEach(sp => sp.hands.forEach(hd => { if (hd.paid) { back += hd.paid; pays.push(flyStack(hd.paid, S.pt(hd.betSt), this.homePt())); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); renderStack(hd.paySt, 0); hd.paid = 0; } }));
    await Promise.all(pays);
    const cards = []; this.spots.forEach(sp => sp.hands.forEach(hd => { cards.push(...hd.cards); if (!hd.cleared) this.setDiscard(this.disc + hd.vals.length, this.g.shoe.size); }));
    this.setDiscard(this.disc + this.dealerCards.length, this.g.shoe.size);
    await sweepCards(cards.concat(this.dealerCards), this.discPt());
    this.spots.forEach((sp, i) => { sp.hands.forEach(hd => this.removeHandUI(hd)); sp.hands = []; renderStack(sp.ins, 0); this.layoutSpot(i); });
    this.dealerCards = []; this.dealerTot.style.display = 'none'; this.layoutDealer();
    const st = stats.bj; st.rounds++; st.wagered += e.wagered; st.net += e.net; st.best = Math.max(st.best, e.net); st.worst = Math.min(st.worst, e.net);
    st.expLoss += this.roundBets * E.bjHouseEdge(this.r).edge / 100;
    this.setBank(this.g.bank); this.record(e.net);
    this.say(e.cutCard ? 'Cut card is out — shuffling up' : e.net > 0 ? `You won ${money(e.net)}` : e.net < 0 ? `You lost ${money(-e.net)}` : 'Even round', 1800);
  }
  next() {
    const g = this.g;
    if (g.state === 'insurance') {
      this.mode = 'insurance';
      const allBJ = g.order.every(s => E.isBJ(g.spots[s].hands[0].cards)), anyBJ = g.order.some(s => E.isBJ(g.spots[s].hands[0].cards));
      const cost = g.order.reduce((a, s) => a + (E.isBJ(g.spots[s].hands[0].cards) ? 0 : g.spots[s].bet / 2), 0);
      this.setActs([{ k: 'noins', label: allBJ ? 'No thanks' : 'No insurance', cls: 'a-clear', key: 'N' },
        { k: 'ins', label: allBJ ? 'Even money' : anyBJ ? 'Insure / even money' : 'Insurance', cls: 'a-ins', key: 'I', sub: cost ? money(cost) : '1 to 1 now', off: cost > g.bank + 1e-9 }]);
      this.infoEl.innerHTML = `<b>Insurance?</b>Pays 2 to 1 if the dealer has blackjack${settings.coach ? ' · Coach: decline (house edge ' + pct(E.insuranceEdge(this.r.decks), 1) + ')' : ''}`;
      this.tip('noins'); return;
    }
    if (g.state === 'playing') { this.mode = 'play'; this.showPlay(); return; }
    this.enterBetting();
  }
  showPlay() {
    const g = this.g, a = g.actions(), { s, h: hi } = g.cur; const hand = g.spots[s].hands[hi];
    this.setActs([
      { k: 'surrender', label: 'Surrender', cls: 'a-sur', off: !a.surrender, key: 'R' },
      { k: 'split', label: 'Split', cls: 'a-split', off: !a.split, key: 'P' },
      { k: 'double', label: 'Double', cls: 'a-dbl', off: !a.double, key: 'D' },
      { k: 'hit', label: 'Hit', cls: 'a-hit', off: !a.hit, key: 'H' },
      { k: 'stand', label: 'Stand', cls: 'a-stand', key: 'S' },
    ]);
    const { total, soft } = E.bjTotal(hand.cards); const up = E.bjVal(g.dealer[0]);
    const n = g.spots[s].hands.length; const adv = g.advice();
    this.infoEl.innerHTML = `<b>${soft && total < 21 ? 'Soft ' : ''}${total} vs dealer ${up === 11 ? 'Ace' : up}</b>${['First base', 'Middle spot', 'Third base'][s]}${n > 1 ? ` · hand ${hi + 1} of ${n}` : ''}${settings.coach ? ` · Basic strategy: <span style="color:#fff3c4">${cap(adv)}</span>` : ''}`;
    this.tip(adv); this.markRack();
  }
  async insure(take) {
    this.busy = true; const g = this.g; stats.bj.coachN++; if (!take) stats.bj.coachOK++;
    else if (settings.coach) toast('Basic strategy never takes insurance — it carries a ' + pct(E.insuranceEdge(this.r.decks), 1) + ' house edge.');
    this.setActs([]); this.say('');
    const dec = {}; if (take) g.order.forEach(s => dec[s] = true);
    await this.run(g.insurance(dec)); this.busy = false; this.next();
  }
  async act(a) {
    const g = this.g; if (!g.actions()[a]) return;
    const adv = g.advice(); stats.bj.coachN++; if (a === adv) stats.bj.coachOK++; else if (settings.coach) toast(`Basic strategy says ${cap(adv)} here.`);
    this.busy = true; this.setActs([]); this.tip(null);
    await this.run(g.act(a)); this.busy = false; this.next();
  }
  async shuffleAnim() {
    const L = this.L(); this.say(`Shuffling ${this.r.decks} deck${this.r.decks > 1 ? 's' : ''}…`); Snd.shuffle(); this.rc = 0;
    const cx = L.dealer[0], cy = L.dealer[1] + 40; const els = [];
    for (let i = 0; i < 12; i++) { const el = makeCard(null, false, this.backCol); pos(el, cx - CW / 2, cy - CH / 2 + i * -1.5); el.style.transform = 'rotate(90deg)'; S.fx.appendChild(el); els.push(el); }
    const riffle = (el, i) => el.animate([{ transform: 'rotate(90deg) translateY(0)' }, { transform: `rotate(90deg) translateY(${i % 2 ? -70 : 70}px)` }, { transform: 'rotate(90deg) translateY(0)' }], { duration: 520 * settings.speed, delay: i * 25 * settings.speed, iterations: 2, easing: 'ease-in-out' }).finished.catch(() => {});
    await Promise.all(els.map(riffle)); els.forEach(e => e.remove());
    this.setDiscard(0, this.g.shoe.size); this.say('Cut card placed', 1000); this.updShoe(); this.updCount(); await sleep(400);
  }
  openOdds() { openModal('Blackjack — rules & odds', bjOddsTabs(this.r)); }
  openSettings() {
    const r = this.r; const old = JSON.stringify(r);
    openModal('Blackjack table settings', [{ name: 'Rules', html: () => bjSettingsHTML(r), after: el => wireBJSettings(el, r, nr => {
      if (!this.g.setRules(nr)) return; settings.bj = Object.assign({}, this.g.r); save();
      if (JSON.stringify(this.g.r) !== old) { $('.hud .ttl small').textContent = `${money(nr.min)}–${money(nr.max)}`; this.relayout(); this.enterBetting(); this.say(nr.decks !== JSON.parse(old).decks ? 'New shoe — place your bets' : 'Rules updated', 1800); }
    }) }]);
  }
}
const bjValUp = c => E.bjVal(c);
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';

/* =====================================================================
   Ultimate Texas Hold'em
   ===================================================================== */
class UTHTable extends Table {
  constructor() {
    super(); this.key = 'uth'; this.backCol = '#1f3f8f';
    this.g = new E.UTH(settings.uth, wallet); this.pend = { ante: 0, trips: 0 }; this.hist = []; this.last = null;
    this.LAY = {
      L: { W: 1280, H: 975, felt: [40, 66, 1240, 360, 490], shoe: [1130, 140], disc: [150, 140], tray: [640, 92, 300], dealer: [640, 187], board: [640, 315], gap: 96, title: [640, 404], rule: [640, 429], player: [640, 505], trips: [640, 616], ante: [560, 690], blind: [720, 690], play: [640, 762], pt1: [362, 622, 250, 190], pt2: [918, 622, 250, 190], say: [640, 404], plbl: [744, 489], dlbl: [744, 171] },
      P: { W: 600, H: 1090, felt: [16, 66, 584, 520, 330], shoe: [505, 140], disc: [92, 140], tray: [300, 92, 190], dealer: [300, 187], board: [300, 315], gap: 92, title: [300, 404], rule: null, player: [300, 525], trips: [300, 630], ante: [222, 702], blind: [378, 702], play: [300, 774], pt1: [114, 556, 172, 168], pt2: [486, 556, 172, 168], say: [300, 404], plbl: [300, 424, 1], dlbl: [400, 196] },
    };
  }
  get r() { return this.g.r; }
  build() {
    document.title = "Ultimate Texas Hold'em · Altitude Casino";
    this.dispBank = this.g.bank; const r = this.r;
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture(null, true));
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none'; S.el.append(this.spotLayer, this.cardLayer);
    this.bets = {};
    for (const k of ['trips', 'ante', 'blind', 'play']) {
      const el = h('div', 'spot' + (k === 'trips' ? ' sm' : ''), k === 'trips' ? 'TRIPS' : k.toUpperCase()); el.setAttribute('role', 'button'); el.setAttribute('aria-label', k + ' bet');
      if (k !== 'play') { el.classList.add('can'); el.addEventListener('click', () => this.addChip(k)); el.addEventListener('contextmenu', ev => { ev.preventDefault(); this.removeChip(k); }); }
      const st = h('div', 'stack'), pay = h('div', 'stack'), amt = h('div', 'amt'), badge = h('div', 'badge');
      this.spotLayer.append(el, st, pay, amt); this.cardLayer.appendChild(badge);
      this.bets[k] = { el, st, pay, amt, badge };
    }
    this.eq = h('div', 'eq', '='); this.spotLayer.appendChild(this.eq);
    this.dLbl = h('div', 'lbl'); this.pLbl = h('div', 'lbl'); this.cardLayer.append(this.dLbl, this.pLbl);
    this.cards = { player: [], dealer: [], board: [] };
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud("Ultimate Texas Hold'em", `${money(r.min)}–${money(r.max)}`, ''), this.panel());
    this.setBank(this.g.bank); this.enterBetting(true);
  }
  cardXY(to, i) {
    const L = this.L(); if (to === 'board') return { x: L.board[0] + (i - 2) * L.gap, y: L.board[1] };
    const c = to === 'dealer' ? L.dealer : L.player; return { x: c[0] + (i - 0.5) * 92, y: c[1] };
  }
  relayout() {
    const L = this.L(), r = this.r, T = E.TRIPS_TABLES[r.trips].pays;
    const row = (n, y, x0, w, name, val, big) => `<text x="${x0 + 14}" y="${y}" font-family="Barlow Condensed,sans-serif" font-size="${big}" fill="rgba(255,248,225,.88)">${name}</text><text x="${x0 + w - 14}" y="${y}" text-anchor="end" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="${big}" fill="${GOLD}">${val}</text>`;
    const table = ([cx, cy, w, hh], title, rows) => {
      const x0 = cx - w / 2, y0 = cy - hh / 2, fs = S.orient === 'P' ? 14 : 16, lh = (hh - 40) / rows.length;
      return `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" rx="12" fill="rgba(0,0,0,.16)" stroke="${GOLD}" stroke-width="1.6"/>
        <text x="${cx}" y="${y0 + 25}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${fs + 1}" fill="${GOLD}">${title}</text>
        ${rows.map((rw, i) => row(i, y0 + 46 + i * lh, x0, w, rw[0], rw[1], fs)).join('')}`;
    };
    const tr = v => v === 1.5 ? '3 to 2' : v + ' to 1';
    const short = S.orient === 'P';
    const blindRows = [[short ? 'Royal' : 'Royal Flush', '500 to 1'], [short ? 'Str. Flush' : 'Straight Flush', '50 to 1'], [short ? 'Quads' : 'Four of a Kind', '10 to 1'], ['Full House', '3 to 1'], ['Flush', '3 to 2'], ['Straight', '1 to 1'], [short ? 'Other' : 'All other', 'Push']];
    const tripRows = [[short ? 'Royal' : 'Royal Flush', tr(T[9])], [short ? 'Str. Flush' : 'Straight Flush', tr(T[8])], [short ? 'Quads' : 'Four of a Kind', tr(T[7])], ['Full House', tr(T[6])], ['Flush', tr(T[5])], ['Straight', tr(T[4])], [short ? 'Trips' : 'Three of a Kind', tr(T[3])]];
    let outlines = ''; for (let i = 0; i < 5; i++) { const p = this.cardXY('board', i); outlines += `<rect x="${p.x - CW / 2 - 3}" y="${p.y - CH / 2 - 3}" width="${CW + 6}" height="${CH + 6}" rx="9" fill="none" stroke="${GOLD}" stroke-opacity=".35" stroke-width="1.5"/>`; }
    const print = `${outlines}
      <text x="${L.title[0]}" y="${L.title[1]}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${short ? 25 : 32}" fill="${GOLD}">ULTIMATE TEXAS HOLD’EM</text>
      ${L.rule ? `<text x="${L.rule[0]}" y="${L.rule[1]}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="16" fill="rgba(255,248,225,.8)">Dealer needs a pair or better to qualify · Ante pushes if the dealer does not qualify</text>` : ''}
      ${table(L.pt1, 'BLIND PAYS', blindRows)}${table(L.pt2, 'TRIPS PAYS', tripRows)}`;
    this.clothHost.innerHTML = clothSVG('uth', L, print); this.placeFurniture(L);
    for (const k in this.bets) {
      const b = this.bets[k], [x, y] = L[k]; pos(b.el, x, y); pos(b.st, x, y);
      const dx = k === 'ante' ? -60 : 60; pos(b.pay, x + dx, y - 4); pos(b.amt, x, y + (k === 'trips' ? 40 : 48)); pos(b.badge, x, y - (k === 'trips' ? 44 : 54));
    }
    pos(this.eq, (L.ante[0] + L.blind[0]) / 2, L.ante[1]);
    for (const to of ['player', 'dealer', 'board']) this.cards[to].forEach((el, i) => { const p = this.cardXY(to, i); pos(el, p.x - CW / 2, p.y - CH / 2); });
    pos(this.dLbl, L.dlbl[0], L.dlbl[1]); pos(this.pLbl, L.plbl[0], L.plbl[1]);
    this.dLbl.style.transform = 'none'; this.pLbl.style.transform = L.plbl[2] ? 'translate(-50%,-50%)' : 'none';
  }
  refresh() { if (this.g.state !== 'betting' && !this.busy) this.next(); }
  keys() { return { c: this.mode === 'betting' ? 'clear' : 'check', space: this.mode === 'betting' ? 'deal' : null, enter: 'deal', 4: 'bet4', 3: 'bet3', 2: 'bet2', 1: 'bet1', f: 'fold', b: 'rebet', k: 'check' }; }
  renderBets() {
    const v = { ante: this.pend.ante, blind: this.pend.ante, trips: this.pend.trips, play: 0 };
    for (const k in this.bets) { renderStack(this.bets[k].st, v[k]); this.bets[k].amt.textContent = v[k] ? money(v[k]) : ''; }
  }
  enterBetting(first) {
    this.mode = 'betting'; S.el.classList.add('betting'); const tot = this.pend.ante * 2 + this.pend.trips;
    this.setActs([{ k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
      { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !this.last || !!tot, key: 'B', sub: this.last ? money(this.last.ante * 2 + this.last.trips) : '' },
      { k: 'deal', label: 'Deal', cls: 'a-deal', off: !tot && !this.last, key: 'Space' }]);
    this.infoEl.innerHTML = tot ? `<b>Ante ${money(this.pend.ante)} + Blind ${money(this.pend.ante)}${this.pend.trips ? ' + Trips ' + money(this.pend.trips) : ''}</b>Keep ${money(this.pend.ante * 4)} back to raise 4× pre-flop` : '<b>Place your Ante</b>The Blind matches it · Trips is optional';
    this.markRack(); this.tip(null);
    if (first) this.say('Place your bets', 1800);
  }
  addChip(k) {
    if (this.mode !== 'betting' || this.busy) return;
    const v = this.sel, isAnte = k !== 'trips', cost = isAnte ? v * 2 : v;
    if (cost > this.dispBank + 1e-9) { toast(isAnte ? 'Ante and Blind need ' + money(cost) + ' together.' : 'Not enough chips.'); return; }
    const key = isAnte ? 'ante' : 'trips'; if (this.pend[key] + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)}.`); return; }
    this.pend[key] += v; this.hist.push([key, v]); this.setBank(this.dispBank - cost);
    const from = this.rackPt(); const tg = isAnte ? ['ante', 'blind'] : ['trips'];
    Promise.all(tg.map(t => flyStack(v, from, S.pt(this.bets[t].el), 300))).then(() => this.renderBets());
    this.enterBetting();
  }
  removeChip() {
    if (this.mode !== 'betting' || this.busy || !this.hist.length) return;
    const [key, v] = this.hist.pop(); this.pend[key] -= v; this.setBank(this.dispBank + (key === 'ante' ? 2 * v : v)); this.renderBets(); Snd.chip(1); this.enterBetting();
  }
  async press(k) {
    if (this.busy || !k) return;
    if (k === 'clear') { const t = this.pend.ante * 2 + this.pend.trips; this.pend = { ante: 0, trips: 0 }; this.hist = []; this.renderBets(); this.setBank(this.dispBank + t); Snd.chip(2); this.enterBetting(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.pend.ante && this.last)) {
      const need = this.last.ante * 2 + this.last.trips; if (need > this.dispBank + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      this.pend = Object.assign({}, this.last); this.hist = [['ante', this.last.ante]]; if (this.last.trips) this.hist.push(['trips', this.last.trips]);
      this.setBank(this.dispBank - need); this.renderBets(); Snd.chip(3); this.enterBetting(); if (k === 'rebet') return;
    }
    if (k === 'deal') return this.deal();
    if (this.mode === 'play' && this.g.actions()[k]) return this.act(k);
  }
  async deal() {
    const err = this.g.validate(this.pend.ante, this.pend.trips); if (err) { toast(err); return; }
    this.busy = true; this.mode = 'dealing'; S.el.classList.remove('betting'); this.setActs([]); this.infoEl.innerHTML = '<b>Dealing…</b>'; this.markRack();
    this.last = Object.assign({}, this.pend); this.hist = [];
    await this.run(this.g.start(this.pend.ante, this.pend.trips)); this.busy = false; this.next();
  }
  async run(ev) { for (const e of ev) await this.on(e); }
  async on(e) {
    switch (e.t) {
      case 'shuffle': this.shoeEl.classList.add('busy'); Snd.shuffle(); await sleep(650); this.shoeEl.classList.remove('busy'); this.setDiscard(0, 52); break;
      case 'burn': { const L = this.L(); const el = makeCard(null, false, this.backCol); pos(el, L.disc[0] - CW / 2, L.disc[1] - CH / 2); S.fx.appendChild(el); await flyCard(el, this.shoePt(), { dur: 380 }); el.remove(); this.setDiscard(this.disc + 1, 52); break; }
      case 'card': {
        const el = makeCard(e.card, false, this.backCol); const p = this.cardXY(e.to, e.i); pos(el, p.x - CW / 2, p.y - CH / 2);
        this.cards[e.to][e.i] = el; this.cardLayer.appendChild(el);
        await flyCard(el, this.shoePt(), { up: !e.down, dur: 380 });
        if (e.to !== 'dealer') this.updLabels(); await sleep(e.to === 'board' ? 120 : 60); break;
      }
      case 'turn': break;
      case 'play': {
        const b = this.bets.play; await flyStack(e.amount, this.homePt(), S.pt(b.el)); renderStack(b.st, e.amount); b.amt.textContent = money(e.amount);
        this.setBank(this.dispBank - e.amount); this.say(`Play ${e.mult}× — ${money(e.amount)}`, 1100); await sleep(300); break;
      }
      case 'fold': { this.say('Fold', 900); this.cards.player.forEach(c => c.classList.add('dim')); stats.uth.fold++; await sleep(400); break; }
      case 'reveal': {
        await sleep(300); for (const c of this.cards.dealer) { Snd.flip(); flipUp(c); await sleep(260); } await sleep(250); break;
      }
      case 'showdown': await this.showdown(e); break;
      case 'settle': await this.settle(e); break;
      case 'end': await this.endRound(e); break;
    }
  }
  updLabels() {
    const n = this.cards.player.filter(Boolean).length + this.cards.board.filter(Boolean).length; if (n < 2) return;
    const g = this.g.h; const shown = g.player.slice(0, Math.min(2, this.cards.player.filter(Boolean).length)).concat(g.board.slice(0, this.cards.board.filter(Boolean).length));
    this.pLbl.textContent = this.cards.player.filter(Boolean).length < 2 ? '' : E.describe(E.evalHand(shown));
  }
  async showdown(e) {
    const mark = (list, best) => list.forEach(c => { if (!c) return; const on = best.includes(c._c); c.classList.toggle('hi', on); c.classList.toggle('dim', !on); });
    const all = this.cards.player.concat(this.cards.board, this.cards.dealer);
    this.dLbl.textContent = 'Dealer: ' + E.describe(e.ds); this.pLbl.textContent = (e.folded ? 'Folded · ' : '') + 'You: ' + E.describe(e.ps);
    if (!e.folded) {
      mark(this.cards.player.concat(this.cards.board), e.player); await sleep(900);
      all.forEach(c => c.classList.remove('hi', 'dim')); mark(this.cards.dealer.concat(this.cards.board), e.dealer); this.cards.player.forEach(c => c.classList.add('dim')); await sleep(900);
      all.forEach(c => c.classList.remove('hi', 'dim'));
      const winner = e.cmp > 0 ? 'player' : e.cmp < 0 ? 'dealer' : null;
      if (winner) mark(this.cards[winner].concat(this.cards.board), winner === 'player' ? e.player : e.dealer);
      this.pLbl.classList.toggle('good', e.cmp > 0); this.dLbl.classList.toggle('good', e.cmp < 0);
      this.say(e.cmp > 0 ? (e.qual ? 'You win' : 'You win · dealer does not qualify, Ante pushes') : e.cmp < 0 ? (e.qual ? 'Dealer wins' : 'Dealer wins · does not qualify, Ante pushes') : 'Push');
    } else { mark(this.cards.player.concat(this.cards.board), e.player); }
    const st = stats.uth; st.hands++; st.cats[E.catOf(e.ps)]++; st.bestHand = Math.max(st.bestHand, E.catOf(e.ps));
    if (!e.folded) { if (e.cmp > 0) st.win++; else if (e.cmp < 0) st.lose++; else st.push++; } else st.lose++;
    if (!e.qual) st.noQual++;
    await sleep(500);
  }
  async settle(e) {
    const b = this.bets[e.bet]; const profit = e.ret - e.stake;
    if (e.result === 'win') {
      b.badge.textContent = `+${money(profit)}`; b.badge.className = 'badge show win'; await flyStack(profit, this.trayPt(), S.pt(b.pay)); renderStack(b.pay, profit); b.ret = e.ret; Snd.win();
      if (e.bet === 'trips') stats.uth.tripsWon++;
    } else if (e.result === 'push') { b.badge.textContent = 'Push'; b.badge.className = 'badge show push'; b.ret = e.ret; }
    else { b.badge.textContent = 'Lose'; b.badge.className = 'badge show lose'; await flyStack(e.stake, S.pt(b.el), this.trayPt()); renderStack(b.st, 0); b.ret = 0; }
    await sleep(260);
  }
  async endRound(e) {
    await sleep(1300);
    await Promise.all(Object.values(this.bets).map(b => { const r = b.ret || 0; b.ret = 0; renderStack(b.pay, 0); renderStack(b.st, 0); b.amt.textContent = ''; b.badge.classList.remove('show'); return flyStack(r, S.pt(b.el), this.homePt()); }));
    const all = this.cards.player.concat(this.cards.board, this.cards.dealer); this.setDiscard(this.disc + all.length, 52);
    await sweepCards(all, this.discPt()); this.cards = { player: [], dealer: [], board: [] };
    this.pLbl.textContent = ''; this.dLbl.textContent = ''; this.pLbl.classList.remove('good'); this.dLbl.classList.remove('good');
    const st = stats.uth; st.wagered += e.wagered; st.net += e.net; st.best = Math.max(st.best, e.net); st.worst = Math.min(st.worst, e.net);
    st.expLoss += this.last.ante * UTH_EDGE + this.last.trips * E.tripsEdge(this.g.tripsPays);
    this.pend = { ante: 0, trips: 0 }; this.renderBets(); this.setBank(this.g.bank); this.record(e.net);
    this.say(e.net > 0 ? `You won ${money(e.net)}` : e.net < 0 ? `You lost ${money(-e.net)}` : 'Even hand', 1700);
  }
  next() {
    const g = this.g; if (g.state === 'betting') { this.enterBetting(); return; }
    this.mode = 'play'; const a = g.actions(), A = g.h.ante, adv = g.advice();
    const st = g.state;
    if (st === 'preflop') this.setActs([{ k: 'check', label: 'Check', cls: 'a-clear', key: 'C' }, { k: 'bet3', label: 'Bet 3×', sub: money(A * 3), cls: 'a-hit', off: !a.bet3, key: '3' }, { k: 'bet4', label: 'Bet 4×', sub: money(A * 4), cls: 'a-dbl', off: !a.bet4, key: '4' }]);
    else if (st === 'flop') this.setActs([{ k: 'check', label: 'Check', cls: 'a-clear', key: 'C' }, { k: 'bet2', label: 'Bet 2×', sub: money(A * 2), cls: 'a-dbl', off: !a.bet2, key: '2' }]);
    else this.setActs([{ k: 'fold', label: 'Fold', cls: 'a-stand', key: 'F' }, { k: 'bet1', label: 'Bet 1×', sub: money(A), cls: 'a-dbl', off: !a.bet1, key: '1' }]);
    const stage = { preflop: 'Pre-flop', flop: 'Flop', river: 'Turn & river' }[st];
    this.infoEl.innerHTML = `<b>${stage}: ${st === 'river' ? 'bet 1× or fold' : st === 'flop' ? 'check or bet 2×' : 'check, 3× or 4×'}</b>${settings.coach && adv ? 'Coach: ' + adv.why + (adv.river ? ` · you beat ${pct(adv.river.win, 0)} of dealer hands` : '') : 'Ante ' + money(A) + ' · Blind ' + money(A) + (g.h.trips ? ' · Trips ' + money(g.h.trips) : '')}`;
    this.tip(adv && adv.act); this.markRack();
  }
  async act(a) {
    const adv = this.g.advice(); const st = stats.uth; st.coachN++;
    if (a === adv.act) st.coachOK++; else if (settings.coach) toast('Coach: ' + adv.why + '.');
    this.busy = true; this.setActs([]); this.tip(null);
    await this.run(this.g.act(a)); this.busy = false; this.next();
  }
  openOdds() { openModal("Ultimate Texas Hold'em — rules & odds", uthOddsTabs(this.r)); }
  openSettings() {
    const r = this.r;
    openModal("Hold'em table settings", [{ name: 'Rules', html: () => uthSettingsHTML(r), after: el => wireUTHSettings(el, r, nr => {
      if (!this.g.setRules(nr)) return; settings.uth = Object.assign({}, this.g.r); save(); $('.hud .ttl small').textContent = `${money(nr.min)}–${money(nr.max)}`; this.relayout(); this.enterBetting(); this.say('Rules updated', 1500);
    }) }]);
  }
}

/* =====================================================================
   Modals: rules, odds, strategy, stats, settings, cashier
   ===================================================================== */
function openModal(title, tabs) {
  const m = $('#modal'); m.classList.remove('hidden');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="sh-h"><h3>${title}</h3><button class="btn-o" data-x>Close</button></div><div class="sh-b">${tabs.length > 1 ? `<div class="tabs">${tabs.map((t, i) => `<button class="tab${i ? '' : ' on'}" data-i="${i}">${t.name}</button>`).join('')}</div>` : ''}<div class="tb"></div></div></div>`;
  const tb = m.querySelector('.tb');
  const show = i => { tb.innerHTML = tabs[i].html(); m.querySelectorAll('.tab').forEach((b, j) => b.classList.toggle('on', i === j)); if (tabs[i].after) tabs[i].after(tb); };
  m.querySelectorAll('.tab').forEach(b => b.onclick = () => show(+b.dataset.i));
  m.querySelector('[data-x]').onclick = closeModal; m.onclick = e => { if (e.target === m) closeModal(); };
  show(0); m.querySelector('[data-x]').focus();
}
function closeModal() { const m = $('#modal'); m.classList.add('hidden'); m.innerHTML = ''; }
const upName = v => v === 11 ? 'A' : v;

function bjRulesHTML(r) {
  const pen = Math.round((E.Shoe && { 1: 65, 2: 70, 6: 78, 8: 80 }[r.decks]) || 75);
  return `<h4>How this table deals</h4><ul>
  <li>${r.decks === 1 ? 'A single deck, shuffled by hand' : `${r.decks} decks shuffled together and dealt from a shoe`}. The dealer places a yellow cut card about ${pen}% of the way in (±3%) and burns the first card face down. When the cut card comes out, the round is finished and the shoe is reshuffled.</li>
  <li>Up to three betting spots, each ${money(r.min)} to ${money(r.max)}. Cards go clockwise from first base (the dealer’s left, the right-hand circle on your screen): one face-up card to each spot, the dealer’s up-card, a second card to each spot, then the dealer’s hole card face down.</li>
  <li>Cards 2–10 count face value, J/Q/K count 10, an Ace counts 1 or 11. A hand with an Ace counted as 11 is “soft”.</li></ul>
  <h4>Payouts</h4><ul>
  <li>Blackjack (Ace + ten-value as your first two cards) pays <b>${r.bjPays === 1.5 ? '3 to 2' : '6 to 5'}</b>. Winning hands pay 1 to 1; ties push.</li>
  <li>Insurance pays 2 to 1. It is offered when the dealer shows an Ace and costs half your bet. With a blackjack of your own, it is offered as <i>even money</i>: 1 to 1 paid immediately.</li></ul>
  <h4>Dealer rules</h4><ul>
  <li>The dealer draws to 16 and stands on hard 17. On soft 17 (such as A-6) the dealer <b>${r.h17 ? 'hits' : 'stands'}</b>.</li>
  <li>With an Ace or ten-value up-card the dealer peeks at the hole card before anyone plays (US hole-card rules). If it is a blackjack, every hand loses except player blackjacks, which push. You never lose double or split money to a dealer blackjack.</li></ul>
  <h4>Your options</h4><ul>
  <li><b>Hit</b> or <b>Stand</b>. A hand over 21 busts and loses immediately, even if the dealer busts later.</li>
  <li><b>Double down</b> on any first two cards for exactly one more card, dealt sideways. ${r.das ? 'Doubling after a split is allowed.' : 'No doubling after a split.'}</li>
  <li><b>Split</b> any pair, including any two ten-value cards (K-Q), up to ${r.maxHands} hands. Split Aces get one card each${r.rsa ? ' and may be resplit' : ' and may not be resplit'}. A 21 on a split hand is not a blackjack and pays 1 to 1.</li>
  <li>${r.surrender ? '<b>Late surrender</b>: on your first two cards (not after splitting), give up half your bet after the dealer has checked for blackjack.' : 'Surrender is not offered at this table.'}</li></ul>
  <p class="note">Keyboard: H hit · S stand · D double · P split · R surrender · Space deal · I / N insurance.</p>`;
}
function bjOddsHTML(r) {
  const he = E.bjHouseEdge(r); const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const outs = ups.map(u => E.dealerOutcomes(u, r.h17));
  const sim = r.decks === 6 && r.h17 && r.das && r.surrender && !r.rsa && r.bjPays === 1.5 ? '<p>We checked it: <b>20 million rounds</b> through this table’s own game engine, played with the coach’s basic strategy, lost <b>0.549% ± 0.026%</b> of the money bet. That matches the estimate above.</p>' : r.decks === 6 && !r.h17 && r.das && r.surrender && !r.rsa && r.bjPays === 1.5 ? '<p>We checked it: <b>20 million rounds</b> through this engine with basic strategy lost <b>0.367% ± 0.026%</b>.</p>' : '';
  return `<div class="edge">House edge with perfect basic strategy at this table<br><b>${he.edge.toFixed(2)}%</b> <span class="note">of each initial bet, before card counting</span></div>
  <h4>Where that number comes from</h4><div class="scroll"><table class="t"><tr><th>Rule</th><th>Effect on the player</th></tr>${he.parts.map(p => `<tr><td>${p.label}</td><td class="${p.v >= 0 ? 'pos' : 'neg'}">${p.v >= 0 ? '+' : ''}${p.v.toFixed(2)}%</td></tr>`).join('')}<tr><td><b>Player expectation</b></td><td><b>${(-he.edge).toFixed(2)}%</b></td></tr></table></div>
  <p class="note">Rule effects from Arnold Snyder’s <i>Blackbelt in Blackjack</i> (after Peter Griffin). The 6 to 5 penalty is from our own simulation.</p>${sim}
  <h4>What the dealer ends up with</h4><p>Probability of each final total by up-card, after the dealer has checked for blackjack (${r.h17 ? 'hits' : 'stands on'} soft 17).</p>
  <div class="scroll"><table class="t"><tr><th>Up-card</th><th>17</th><th>18</th><th>19</th><th>20</th><th>21</th><th>Bust</th></tr>
  ${ups.map((u, i) => `<tr><td>${upName(u)}</td>${outs[i].map((p, j) => `<td${j === 5 ? ' style="color:#fff3c4;font-weight:700"' : ''}>${pct(p, 1)}</td>`).join('')}</tr>`).join('')}</table></div>
  <h4>Key numbers</h4><div class="tiles">
  <div><b>${pct(E.pBlackjack(r.decks))}</b><span>Chance of being dealt blackjack</span></div>
  <div><b>${pct(E.insuranceEdge(r.decks), 1)}</b><span>House edge on insurance</span></div>
  <div><b>${money(100 * r.bjPays)}</b><span>A $100 blackjack pays</span></div>
  <div><b>42.4%</b><span>Hands won with basic strategy (49.4% lost, 8.2% pushed, simulated)</span></div></div>`;
}
function bjStrategyHTML(r) {
  const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; const C = (rk, s) => rk + 13 * s;
  const cell = (cards, u, a) => { const code = E.bjStrategy(cards, u, r, a || { double: true, split: true, surrender: r.surrender }); const t = E.bjTotal(cards).total, pr = E.bjVal(cards[0]) === E.bjVal(cards[1]);
    const lab = code === 'P' ? 'Sp' : code === 'R' ? (pr ? 'Rp' : t >= 17 ? 'Rs' : 'Rh') : code; return `<div class="g-${code}">${lab}</div>`; };
  const head = `<div class="g-h"></div>${ups.map(u => `<div class="g-h">${upName(u)}</div>`).join('')}`;
  const grid = rows => `<div class="scroll"><div class="grid" style="grid-template-columns:54px repeat(10,minmax(28px,1fr));min-width:380px">${head}${rows}</div></div>`;
  const hardPair = t => { // two non-pair cards totalling t (5..17)
    if (t <= 11) { const a = Math.floor((t - 1) / 2), b = t - a; return [C(a - 2, 0), C(b - 2, 1)]; }
    return [C(8, 0), C(t - 10 - 2, 1)]; // ten + (t-10)
  };
  let hr = ''; for (let t = 17; t >= 5; t--) { const cs = t === 17 ? [C(8, 0), C(5, 1)] : hardPair(t); hr += `<div class="g-h">${t === 17 ? '17+' : t}</div>${ups.map(u => cell(cs, u)).join('')}`; }
  let sr = ''; for (let k = 9; k >= 2; k--) sr += `<div class="g-h">A,${k}</div>${ups.map(u => cell([C(12, 0), C(k - 2, 1)], u)).join('')}`;
  let pr = ''; for (const k of [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) { const rk = k === 11 ? 12 : k === 10 ? 8 : k - 2; pr += `<div class="g-h">${k === 11 ? 'A,A' : k === 10 ? '10,10' : k + ',' + k}</div>${ups.map(u => cell([C(rk, 0), C(rk, 1)], u)).join('')}`; }
  return `<p>This is exactly what the Coach uses: multi-deck basic strategy for ${r.h17 ? 'H17' : 'S17'}, ${r.das ? 'DAS' : 'no DAS'}${r.surrender ? ', late surrender' : ''}. Rows are your hand; columns are the dealer’s up-card.</p>
  <div class="legend"><span><i class="g-H"></i>Hit</span><span><i class="g-S"></i>Stand</span><span><i class="g-D"></i>Double (else hit; soft 18–19: else stand)</span><span><i class="g-P"></i>Split</span>${r.surrender ? '<span><i class="g-R"></i>Surrender, else Rh hit · Rs stand · Rp split</span>' : ''}</div>
  <h4>Hard totals</h4>${grid(hr)}<h4>Soft totals</h4>${grid(sr)}<h4>Pairs</h4>${grid(pr)}
  <p class="note">Never take insurance or even money without counting cards. Card counters take insurance at a Hi-Lo true count of +3 or more.</p>`;
}
function bjOddsTabs(r) { return [{ name: 'Rules', html: () => bjRulesHTML(r) }, { name: 'Odds & house edge', html: () => bjOddsHTML(r) }, { name: 'Basic strategy chart', html: () => bjStrategyHTML(r) }]; }

function uthRulesHTML(r) {
  const T = E.TRIPS_TABLES[r.trips];
  return `<h4>How a hand works</h4><ul>
  <li>One 52-card deck, freshly shuffled by an automatic shuffler every hand. The dealer burns a card before the flop and before the turn and river.</li>
  <li>Bet an <b>Ante</b> and an equal <b>Blind</b> (both required, ${money(r.min)}–${money(r.max)}). <b>Trips</b> is an optional side bet.</li>
  <li>You and the dealer each get two cards. Five community cards are dealt: the flop (3), then the turn and river together (2). Each side plays its best five cards out of seven.</li></ul>
  <h4>You get one raise, and the earlier it is, the bigger it can be</h4><ul>
  <li><b>Pre-flop</b>: check, or make a Play bet of 3× or 4× the Ante.</li>
  <li><b>Flop</b>: if you checked, check again or bet 2× the Ante.</li>
  <li><b>Turn & river</b>: if you checked twice, bet exactly 1× the Ante or fold. Folding gives up the Ante and Blind.</li>
  <li>Once you make a Play bet, the rest of the board is dealt and you go to the showdown.</li></ul>
  <h4>Settling</h4><ul>
  <li>The dealer needs <b>a pair or better</b> to qualify. If the dealer does not qualify, your Ante is returned (a push) and the other bets still play.</li>
  <li><b>You win</b>: Play pays 1 to 1. Ante pays 1 to 1 (or pushes if the dealer did not qualify). Blind pays from the Blind table if you win with a straight or better; otherwise it pushes.</li>
  <li><b>Dealer wins</b>: Play, Blind and Ante lose (Ante pushes if the dealer did not qualify).</li>
  <li><b>Tie</b>: Ante, Blind and Play push.</li>
  <li><b>Trips</b> pays from its own table on your final hand, whatever the dealer has, even if you fold. This table uses ${T.name}.</li></ul>
  <p class="note">Keyboard: C check · 4 / 3 / 2 / 1 bet · F fold · Space deal.</p>`;
}
function uthOddsHTML(r) {
  const F = E.SEVEN_FREQ, N = E.SEVEN_TOTAL, rows = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
  const BL = E.BLIND_PAY;
  const tables = Object.entries(E.TRIPS_TABLES);
  return `<div class="edge">House edge on the main game with optimal strategy<br><b>2.19%</b> <span class="note">of the Ante, about 0.53% of all money bet because the average hand puts 4.15 units in action</span></div>
  <p class="note">Published figure: 2.185% of the Ante, or 0.526% of the 4.15 units an optimal player bets per hand (Michael Shackleford, Wizard of Odds). Playing the Coach’s strategy, this engine bets an average of 4.154 units per hand, and a 300,000-hand run lost 2.0% ± 0.9% of the Ante.</p>
  <h4>Your final seven-card hand</h4><p>Exact odds out of all ${N.toLocaleString()} seven-card combinations. Trips pays on these regardless of the dealer; the Blind pays them only when you also beat the dealer.</p>
  <div class="scroll"><table class="t"><tr><th>Hand</th><th>Probability</th><th>1 in</th><th>Blind pays</th><th>Trips pays</th></tr>
  ${rows.map(c => `<tr><td>${E.CAT_NAME[c]}</td><td>${pct(F[c] / N, 3)}</td><td>${(N / F[c]).toFixed(1)}</td><td>${BL[c] ? (BL[c] === 1.5 ? '3 to 2' : BL[c] + ' to 1') : c >= 0 ? 'Push' : ''}</td><td>${E.TRIPS_TABLES[r.trips].pays[c] ? E.TRIPS_TABLES[r.trips].pays[c] + ' to 1' : 'Lose'}</td></tr>`).join('')}</table></div>
  <h4>Trips side bet: house edge by pay table</h4><div class="scroll"><table class="t"><tr><th>Pay table</th><th>Full house</th><th>Flush</th><th>Straight</th><th>House edge</th></tr>
  ${tables.map(([k, t]) => `<tr class="${k === r.trips ? 'cur' : ''}"><td>${t.name}${k === r.trips ? ' (this table)' : ''}</td><td>${t.pays[6]} to 1</td><td>${t.pays[5]} to 1</td><td>${t.pays[4]} to 1</td><td>${pct(E.tripsEdge(t.pays))}</td></tr>`).join('')}</table></div>
  <p class="note">Calculated exactly from the seven-card frequencies above.</p>
  <h4>Key numbers</h4><div class="tiles">
  <div><b>${pct(1 - F[0] / N, 1)}</b><span>Dealer qualifies (pair or better)</span></div>
  <div><b>19%</b><span>Hands the Coach folds on the river</span></div>
  <div><b>4.15 units</b><span>Average total bet per hand, Ante = 1 (our engine: 4.154)</span></div>
  <div><b>1 in ${Math.round(N / F[9]).toLocaleString()}</b><span>Royal flush (Blind pays 500 to 1)</span></div></div>`;
}
function uthStrategyHTML() {
  const R = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]; const nm = r => E.RANKS[r] === 'T' ? 'T' : E.RANKS[r];
  let g = `<div class="g-h"></div>${R.map(r => `<div class="g-h">${nm(r)}</div>`).join('')}`;
  for (const a of R) { g += `<div class="g-h">${nm(a)}</div>`; for (const b of R) { const suited = R.indexOf(b) > R.indexOf(a); const raise = E.uthPreflop(suited ? [a, b] : [a, b + 13]); g += `<div class="g-${raise ? 'D' : 'R'}" title="${nm(a)}${nm(b)}${a === b ? '' : suited ? ' suited' : ' offsuit'}">${raise ? '4×' : '–'}</div>`; } }
  return `<h4>Pre-flop: raise 4× or check</h4><p>Upper-right triangle is suited hands, lower-left is offsuit, the diagonal is pairs. Never raise 3×: when a hand is worth raising, 4× is always better.</p>
  <div class="legend"><span><i class="g-D"></i>Raise 4×</span><span><i class="g-R"></i>Check</span></div>
  <div class="scroll"><div class="grid" style="grid-template-columns:26px repeat(13,minmax(26px,1fr));min-width:400px">${g}</div></div>
  <h4>Flop: bet 2× with</h4><ul><li>Two pair or better (not counting a pair that is only on the board)</li><li>A hidden pair: a pocket pair of 3s or better, or a hole card that pairs the board</li><li>Four to a flush when you hold a Ten or better of that suit</li></ul><p>Otherwise check.</p>
  <h4>River: bet 1× or fold</h4><p>The Coach works this out exactly: it deals the dealer every one of the 990 possible two-card hands and bets whenever betting loses less than the 2 units you give up by folding. As a rule of thumb, bet any hidden pair or better, and bet when fewer than 21 dealer cards would beat you.</p>`;
}
function uthOddsTabs(r) { return [{ name: 'Rules', html: () => uthRulesHTML(r) }, { name: 'Odds & pay tables', html: () => uthOddsHTML(r) }, { name: 'Strategy', html: () => uthStrategyHTML() }]; }

const LIMITS = { bj: [[5, 500], [15, 5000], [25, 10000], [100, 25000]], uth: [[5, 500], [10, 2000], [25, 5000], [100, 10000]] };
function sel(id, label, opts, val) { return `<label>${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`; }
function bjSettingsHTML(r) {
  return `<p>Pick the rules of the casino you want to practise for. Changes apply from the next hand; changing the number of decks brings a fresh shoe.</p><div class="form">
  ${sel('s-decks', 'Decks', [[1, 'Single deck'], [2, 'Double deck'], [6, '6-deck shoe'], [8, '8-deck shoe']], r.decks)}
  ${sel('s-h17', 'Dealer on soft 17', [[1, 'Hits soft 17 (most of Las Vegas)'], [0, 'Stands on all 17s']], r.h17 ? 1 : 0)}
  ${sel('s-pay', 'Blackjack pays', [[1.5, '3 to 2'], [1.2, '6 to 5']], r.bjPays)}
  ${sel('s-das', 'Double after split', [[1, 'Allowed'], [0, 'Not allowed']], r.das ? 1 : 0)}
  ${sel('s-sur', 'Late surrender', [[1, 'Offered'], [0, 'Not offered']], r.surrender ? 1 : 0)}
  ${sel('s-rsa', 'Resplit aces', [[0, 'No'], [1, 'Yes']], r.rsa ? 1 : 0)}
  ${sel('s-lim', 'Table limits', LIMITS.bj.map(([a, b], i) => [i, `${money(a)} – ${money(b)}`]), LIMITS.bj.findIndex(([a, b]) => a === r.min && b === r.max))}
  ${sel('s-spd', 'Dealing speed', [[1, 'Normal'], [0.6, 'Fast'], [1.4, 'Relaxed']], settings.speed)}
  </div><div class="edge" id="s-edge"></div><div class="row"><button class="btn-g" id="s-apply">Apply rules</button><button class="btn-o" id="s-vegas">Las Vegas Strip default</button></div>`;
}
function readBJ(el) { const v = id => el.querySelector('#' + id).value; const lim = LIMITS.bj[+v('s-lim')] || [15, 5000];
  return { decks: +v('s-decks'), h17: v('s-h17') === '1', bjPays: +v('s-pay'), das: v('s-das') === '1', surrender: v('s-sur') === '1', rsa: v('s-rsa') === '1', min: lim[0], max: lim[1] }; }
function wireBJSettings(el, r, apply) {
  const upd = () => { const nr = readBJ(el); const he = E.bjHouseEdge(nr); el.querySelector('#s-edge').innerHTML = `House edge with basic strategy under these rules: <b>${he.edge.toFixed(2)}%</b>`; };
  el.querySelectorAll('select').forEach(s => s.onchange = upd); upd();
  el.querySelector('#s-apply').onclick = () => { settings.speed = +el.querySelector('#s-spd').value; apply(readBJ(el)); closeModal(); };
  el.querySelector('#s-vegas').onclick = () => { const d = E.BJ_DEFAULT; [['s-decks', d.decks], ['s-h17', 1], ['s-pay', 1.5], ['s-das', 1], ['s-sur', 1], ['s-rsa', 0], ['s-lim', 1]].forEach(([id, v]) => el.querySelector('#' + id).value = v); upd(); };
}
function uthSettingsHTML(r) {
  return `<div class="form">${sel('u-trips', 'Trips pay table', Object.entries(E.TRIPS_TABLES).map(([k, t]) => [k, `${t.name} (house edge ${pct(E.tripsEdge(t.pays))})`]), r.trips)}
  ${sel('u-lim', 'Table limits', LIMITS.uth.map(([a, b], i) => [i, `${money(a)} – ${money(b)}`]), LIMITS.uth.findIndex(([a, b]) => a === r.min && b === r.max))}
  ${sel('u-spd', 'Dealing speed', [[1, 'Normal'], [0.6, 'Fast'], [1.4, 'Relaxed']], settings.speed)}</div>
  <p class="note">The Ante, Blind and Play rules are fixed by the game’s inventor (Shuffle Master); casinos only vary the Trips table.</p>
  <div class="row"><button class="btn-g" id="u-apply">Apply</button></div>`;
}
function wireUTHSettings(el, r, apply) {
  el.querySelector('#u-apply').onclick = () => { const lim = LIMITS.uth[+el.querySelector('#u-lim').value] || [10, 2000]; settings.speed = +el.querySelector('#u-spd').value; apply({ trips: el.querySelector('#u-trips').value, min: lim[0], max: lim[1] }); closeModal(); };
}

function tile(v, l, cls = '') { return `<div><b class="${cls}">${v}</b><span>${l}</span></div>`; }
const sgn = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const signed = v => (v > 0 ? '+' : '') + money(v);
function bjStatsHTML() {
  const s = stats.bj; const n = s.hands || 1;
  return `<div class="tiles">${tile(s.rounds.toLocaleString(), 'Rounds played')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}
  ${tile(signed(-s.expLoss), 'Expected result (house edge × bets)', sgn(-s.expLoss))}${tile(s.wagered ? pct(-s.net / s.wagered) : '–', 'Your actual house edge')}${tile(s.coachN ? pct(s.coachOK / s.coachN, 1) : '–', 'Basic-strategy accuracy')}</div>
  <h4>Hands</h4><div class="scroll"><table class="t"><tr><th>Outcome</th><th>Count</th><th>Your rate</th><th>Typical</th></tr>
  <tr><td>Won (incl. blackjacks)</td><td>${s.win}</td><td>${pct(s.win / n, 1)}</td><td>42.4%</td></tr><tr><td>Lost (incl. surrenders)</td><td>${s.lose}</td><td>${pct(s.lose / n, 1)}</td><td>49.4%</td></tr>
  <tr><td>Pushed</td><td>${s.push}</td><td>${pct(s.push / n, 1)}</td><td>8.2%</td></tr><tr><td>Blackjacks paid</td><td>${s.bj}</td><td>${pct(s.bj / n, 2)}</td><td>4.4%</td></tr>
  <tr><td>Busted</td><td>${s.bust}</td><td>${pct(s.bust / n, 1)}</td><td>12.8%</td></tr><tr><td>Doubles</td><td>${s.dbl}</td><td>${pct(s.dbl / n, 1)}</td><td>10.6%</td></tr>
  <tr><td>Splits</td><td>${s.split}</td><td>${pct(s.split / n, 1)}</td><td>2.7%</td></tr><tr><td>Surrenders</td><td>${s.sur}</td><td>${pct(s.sur / n, 1)}</td><td>5.0%</td></tr></table></div>
  <p class="note">Typical rates are from our 20-million-round basic-strategy simulation of this table. Best round ${signed(s.best)} · worst round ${signed(s.worst)} · insurance taken ${s.ins}×.</p>`;
}
function uthStatsHTML() {
  const s = stats.uth, n = s.hands || 1, N = E.SEVEN_TOTAL;
  return `<div class="tiles">${tile(s.hands.toLocaleString(), 'Hands played')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}
  ${tile(signed(-s.expLoss), 'Expected result', sgn(-s.expLoss))}${tile(pct(s.fold / n, 1), 'Fold rate (Coach strategy 19%)')}${tile(s.coachN ? pct(s.coachOK / s.coachN, 1) : '–', 'Strategy accuracy')}</div>
  <h4>Your final hands vs. the math</h4><div class="scroll"><table class="t"><tr><th>Hand</th><th>Yours</th><th>Your %</th><th>Expected %</th></tr>
  ${[9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(c => `<tr><td>${E.CAT_NAME[c]}</td><td>${s.cats[c]}</td><td>${pct(s.cats[c] / n, 2)}</td><td>${pct(E.SEVEN_FREQ[c] / N, 2)}</td></tr>`).join('')}</table></div>
  <p class="note">Won ${s.win} · lost ${s.lose} · pushed ${s.push} · dealer failed to qualify ${s.noQual}× · Trips paid ${s.tripsWon}× · best hand ${signed(s.best)}.</p>`;
}
function bankChartHTML() {
  const H = stats.history; if (H.length < 2) return '<p>Play a few hands and your bankroll line will appear here.</p>';
  const W = 860, Ht = 200, vs = H.map(p => p.b), lo = Math.min(...vs), hi = Math.max(...vs), rng = hi - lo || 1;
  const pts = vs.map((v, i) => `${(i / (vs.length - 1) * (W - 70) + 60).toFixed(1)},${(Ht - 20 - (v - lo) / rng * (Ht - 40)).toFixed(1)}`).join(' ');
  return `<p>Your chip count after each of the last ${H.length} hands (both games).</p><div class="chart"><svg viewBox="0 0 ${W} ${Ht}" preserveAspectRatio="none">
  <line x1="60" y1="20" x2="${W}" y2="20" stroke="rgba(255,255,255,.08)"/><line x1="60" y1="${Ht - 20}" x2="${W}" y2="${Ht - 20}" stroke="rgba(255,255,255,.08)"/>
  <polyline points="${pts}" fill="none" stroke="${GOLD}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
  <div style="position:absolute;left:0;top:8px;font-size:13px;color:var(--mute)">${money(hi)}</div><div style="position:absolute;left:0;bottom:8px;font-size:13px;color:var(--mute)">${money(lo)}</div></div>
  <div class="row"><button class="btn-o" id="st-reset">Reset statistics</button></div>`;
}
function openStats(first) {
  const tabs = [{ name: 'Blackjack', html: bjStatsHTML }, { name: "Hold'em", html: uthStatsHTML }, { name: 'Bankroll', html: bankChartHTML, after: el => { const b = el.querySelector('#st-reset'); if (b) b.onclick = () => { stats = freshStats(); save(); closeModal(); toast('Statistics reset.', true); renderLobby(); }; } }];
  if (first === 'uth') tabs.unshift(tabs.splice(1, 1)[0]);
  openModal('Your statistics', tabs);
}
function openCashier() {
  openModal('Cashier', [{ name: 'Cashier', html: () => `<p>Your chips: <b style="font-size:24px;color:#fff3c4">${money(wallet)}</b></p><p class="note">Play money only. Nothing here can be bought, cashed out or won for real.</p>
    <div class="row">${[1000, 5000, 25000].map(v => `<button class="btn-g" data-add="${v}">Buy in ${money(v)}</button>`).join('')}</div>
    <div class="row"><button class="btn-o" id="c-reset">Reset to ${money(5000)}</button></div>`, after: el => {
      el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { wallet = Math.round((wallet + +b.dataset.add) * 100) / 100; save(); Snd.chip(3); closeModal(); renderLobby(); toast(`${money(+b.dataset.add)} in chips added.`, true); });
      el.querySelector('#c-reset').onclick = () => { wallet = 5000; save(); closeModal(); renderLobby(); };
    } }]);
}

/* =====================================================================
   Lobby
   ===================================================================== */
function lobbyArt(kind) {
  const f = kind === 'bj' ? ['#16904f', '#0b6234', '#053a1d'] : ['#2366b8', '#13458a', '#08214a'];
  const card = (c, x, y, rot, up = true, back = '#9b1c22') => `<g transform="translate(${x} ${y}) rotate(${rot})"><foreignObject x="-42" y="-59" width="84" height="118"><div xmlns="http://www.w3.org/1999/xhtml" style="width:84px;height:118px;border-radius:7px;overflow:hidden;box-shadow:0 3px 8px rgba(0,0,0,.5)">${up ? cardSVG(c) : backSVG(back)}</div></foreignObject></g>`;
  const chip = (x, y, col, n) => Array.from({ length: n }, (_, i) => `<ellipse cx="${x}" cy="${y - i * 6}" rx="26" ry="11" fill="${col}" stroke="rgba(255,255,255,.75)" stroke-width="2" stroke-dasharray="5 7"/>`).join('');
  const C = (r, s) => E.RANKS.indexOf(r) + 13 * s;
  const art = kind === 'bj'
    ? `${card(C('A', 0), 255, 150, -8)}${card(C('K', 1), 300, 145, 6)}${card(C('9', 3), 420, 92, 0, true)}${card(null, 458, 92, 0, false)}${chip(560, 210, '#1e8a3d', 4)}${chip(140, 215, '#c41f2f', 3)}
       <path id="la1" d="M140 40 A220 220 0 0 0 580 40" fill="none"/><text font-family="Cinzel,serif" font-weight="700" font-size="20" fill="${GOLD}"><textPath href="#la1" startOffset="50%" text-anchor="middle">BLACKJACK PAYS 3 TO 2</textPath></text>`
    : `${[['A', 2], ['K', 2], ['7', 3], ['Q', 2], ['J', 2]].map(([r, s], i) => card(C(r, s), 210 + i * 75, 120, 0)).join('')}${card(C('T', 2), 330, 215, -6)}${card(C('2', 0), 395, 215, 6)}${chip(560, 250, '#1b1b1d', 4)}${chip(160, 250, '#6b2d8f', 2)}`;
  return `<svg viewBox="0 0 720 300" aria-hidden="true"><defs><radialGradient id="lf${kind}" cx="50%" cy="25%" r="85%"><stop offset="0" stop-color="${f[0]}"/><stop offset=".6" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[2]}"/></radialGradient></defs>
    <rect width="720" height="300" fill="#140c0b"/><path d="M-10 -10 H730 V40 A370 290 0 0 1 -10 40 Z" fill="#3a160c"/><path d="M10 -10 H710 V40 A350 270 0 0 1 10 40 Z" fill="url(#lf${kind})"/>${art}</svg>`;
}
function renderLobby() {
  const L = $('#lobby'); const bj = stats.bj, ut = stats.uth;
  const heBJ = E.bjHouseEdge(settings.bj).edge, rb = settings.bj, ru = settings.uth;
  L.innerHTML = `<div class="lob"><div class="top"><h1 class="brand">Altitude Casino<small>Real casino rules, real odds — play money only</small></h1>
    <div class="cage"><div><span>Your chips</span><b>${money(wallet)}</b></div><button class="btn-o" id="cashier">Cashier</button><button class="btn-o" id="lstats">Stats</button>${DESKTOP ? '<button class="btn-o" id="lfull" title="F11">Full screen</button><button class="btn-o" id="lquit">Quit</button>' : ''}</div></div>
    <div class="bulbs" aria-hidden="true"></div>
    ${DESKTOP ? '<div id="upd" class="upd hidden" role="status" aria-live="polite"></div>' : ''}
    <div class="games">
      <article class="game">${lobbyArt('bj')}<div class="body"><h2>Blackjack</h2><p>A ${rb.decks}-deck shoe with a cut card, dealer peek and every option you get on the Strip: double, split to four hands, surrender and insurance.</p>
        <ul class="facts"><li>${money(rb.min)}–${money(rb.max)}</li><li>Blackjack pays ${rb.bjPays === 1.5 ? '3 to 2' : '6 to 5'}</li><li>${rb.h17 ? 'Dealer hits soft 17' : 'Dealer stands on 17s'}</li><li>House edge ${heBJ.toFixed(2)}%</li></ul>
        <div class="cta"><button class="btn-g" data-play="bj">Take a seat</button><button class="btn-o" data-odds="bj">Rules &amp; odds</button></div></div></article>
      <article class="game">${lobbyArt('uth')}<div class="body"><h2>Ultimate Texas Hold’em</h2><p>Heads-up poker against the dealer with Ante, Blind, Play and Trips, dealt from a fresh shuffler deck every hand.</p>
        <ul class="facts"><li>${money(ru.min)}–${money(ru.max)}</li><li>Raise 4× pre-flop</li><li>Trips ${E.TRIPS_TABLES[ru.trips].name}</li><li>House edge 2.19% of Ante</li></ul>
        <div class="cta"><button class="btn-g" data-play="uth">Take a seat</button><button class="btn-o" data-odds="uth">Rules &amp; odds</button></div></div></article>
    </div>
    <div class="lobstats">
      <div><b>${bj.rounds.toLocaleString()}</b><span>Blackjack rounds</span></div><div><b class="${sgn(bj.net)}">${signed(bj.net)}</b><span>Blackjack result</span></div>
      <div><b>${ut.hands.toLocaleString()}</b><span>Hold’em hands</span></div><div><b class="${sgn(ut.net)}">${signed(ut.net)}</b><span>Hold’em result</span></div></div>
    <div class="soon"><span>Coming to the floor next:</span><i>Roulette</i><i>Craps</i><i>Baccarat</i><i>Three Card Poker</i></div>
    <p class="foot">${DESKTOP && APP.version ? `Altitude Casino ${APP.version} · <button class="linkbtn" id="lcheck">Check for updates</button><br>` : ''}${DESKTOP ? 'Keyboard: F11 full screen · Esc closes panels · each table lists its own shortcuts under Rules &amp; odds. Progress saves automatically. ' : ''}For entertainment and practice. No real money is wagered, and nothing can be won. If gambling stops being fun in real life, the National Problem Gambling Helpline is 1-800-522-4700 (call or text, US).</p></div>`;
  L.querySelector('#cashier').onclick = openCashier; L.querySelector('#lstats').onclick = () => openStats('bj');
  if (DESKTOP) { L.querySelector('#lfull').onclick = toggleFull; L.querySelector('#lquit').onclick = quitApp; const c = L.querySelector('#lcheck'); if (c) c.onclick = () => Upd.check(true); Upd.render(); }
  L.querySelectorAll('[data-play]').forEach(b => b.onclick = () => seat(b.dataset.play));
  L.querySelectorAll('[data-odds]').forEach(b => b.onclick = () => b.dataset.odds === 'bj' ? openModal('Blackjack — rules & odds', bjOddsTabs(settings.bj)) : openModal("Ultimate Texas Hold'em — rules & odds", uthOddsTabs(settings.uth)));
}
function showLobby() { $('#lobby').classList.remove('hidden'); renderLobby(); history.replaceState(null, '', location.pathname + location.search); }
function seat(kind) {
  Snd.ok();
  if (wallet < (kind === 'bj' ? settings.bj.min : settings.uth.min * 2)) { toast('You need more chips — visit the cashier.'); return; }
  $('#lobby').classList.add('hidden');
  const t = kind === 'bj' ? new BJTable() : new UTHTable(); t.mount();
  try { history.replaceState(null, '', '#' + (kind === 'bj' ? 'blackjack' : 'holdem')); } catch (e) { /* ignore */ }
}
/* ---------- updates (desktop) ---------- */
const APP = window.__APP || {};
const Upd = {
  st: null, manual: false, told: false, timer: null,
  async poll() {
    clearTimeout(this.timer);
    try { const r = await fetch('/api/update', { cache: 'no-store' }); this.st = await r.json(); } catch (e) { this.st = null; }
    const s = this.st, busy = s && (s.state === 'idle' || s.state === 'checking' || s.state === 'downloading');
    if (this.manual && s && !busy) {
      this.manual = false;
      if (s.state === 'current') toast(`You're on the latest version (${s.running}).`, true);
      else if (s.state === 'error') toast("Couldn't check for updates right now. The casino still works; it will try again later.");
    }
    this.render();
    this.timer = setTimeout(() => this.poll(), busy ? 1500 : 60000);
  },
  check(manual) { this.manual = !!manual; if (manual) toast('Checking for updates…', true); fetch('/api/update/check', { method: 'POST' }).catch(() => {}).finally(() => setTimeout(() => this.poll(), 600)); },
  render() {
    const el = $('#upd'), s = this.st; if (!s) { if (el) el.classList.add('hidden'); return; }
    let html = '';
    if (s.state === 'downloading') html = `<b>Downloading version ${esc(s.available)}…</b>`;
    else if (s.content_ready) html = `<b>Version ${esc(s.available)} is ready.</b> ${s.notes ? esc(s.notes) + ' ' : ''}<button class="btn-g" id="updnow">Update now</button>${s.launcher_ready ? '<span class="note">Part of this update finishes the next time you open the casino.</span>' : ''}`;
    else if (s.launcher_ready) html = `<b>Version ${esc(s.available)} is installed.</b> Close and reopen the casino to finish updating.${s.notes ? ' ' + esc(s.notes) : ''}`;
    if (el) { el.innerHTML = html; el.classList.toggle('hidden', !html); const b = el.querySelector('#updnow'); if (b) b.onclick = () => this.apply(); }
    if (html && S.game && !this.told && s.state !== 'downloading') { this.told = true; toast('An update is ready. It installs when you return to the lobby.', true); }
  },
  apply() { save(); pushSave(true); setTimeout(() => location.reload(), 250); },
  start() {
    const seen = store.get('seenVersion', null);
    if (APP.version && seen && seen !== APP.version) setTimeout(() => toast(`Updated to version ${APP.version}.`, true), 800);
    if (APP.version && seen !== APP.version) store.set('seenVersion', APP.version);
    this.poll();
  },
};
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function toggleFull() {
  try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('Full screen is not available here.')); } catch (e) { /* ignore */ }
}
function quitApp() {
  if (S.game && (S.game.mode !== 'betting' || S.game.busy)) { toast('Finish the hand before quitting.'); return; }
  if (S.game) S.game.sync(); save(); pushSave(true);
  fetch('/api/quit', { method: 'POST', keepalive: true }).catch(() => {});
  document.body.innerHTML = '<div style="position:fixed;inset:0;display:grid;place-items:center;font:600 22px Barlow,sans-serif;color:#e7c66b;background:#0c0809">Thanks for playing. You can close this window.</div>';
  setTimeout(() => window.close(), 300);
}
if (DESKTOP) {
  const ping = () => fetch('/api/ping', { cache: 'no-store' }).catch(() => {});
  ping(); setInterval(ping, 4000);
  addEventListener('pagehide', () => { save(); pushSave(true); navigator.sendBeacon && navigator.sendBeacon('/api/bye'); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.key === 'F11') { e.preventDefault(); toggleFull(); }
    if ((e.ctrlKey || e.metaKey) && ['=', '+', '-', '0', 'p', 's', 'f', 'u', 'j'].includes(e.key.toLowerCase())) e.preventDefault();
  }, true);
  document.documentElement.classList.add('desktop');
  Upd.start();
}
addEventListener('resize', () => S.fit());
addEventListener('keydown', e => { if (S.game) S.game.onKey(e); else if (e.key === 'Escape') closeModal(); });
addEventListener('pagehide', save);
window.__casino = { S, get game() { return S.game; }, stats: () => stats };
const start = location.hash === '#blackjack' ? 'bj' : location.hash === '#holdem' ? 'uth' : null;
if (start) seat(start); else showLobby();
}
