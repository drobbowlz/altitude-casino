{
'use strict';
const E = window.Engine, Host = window.Host;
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
  const rot = o.rot || 0, sc = o.sc || 1, dur = (o.dur || 400) * settings.speed, own = o.scale && o.scale !== 1 ? ` scale(${o.scale})` : '';
  el.style.transform = `rotate(${rot}deg)${own}`;
  const to = S.pt(el); const dx = (from.x - to.x) / sc, dy = (from.y - to.y) / sc;
  Snd.card();
  const a = el.animate([{ transform: `translate(${dx}px,${dy}px) rotate(${rot - 30}deg) scale(${0.9 * (o.scale || 1)})` }, { transform: `translate(0,0) rotate(${rot}deg)${own}` }], { duration: dur, easing: 'cubic-bezier(.2,.75,.25,1)' });
  if (o.up) setTimeout(() => { flipUp(el); }, dur * 0.3);
  try { await a.finished; } catch (e) { /* cancelled */ }
}
function sweepCards(els, to) {
  return Promise.all(els.filter(Boolean).map((el, i) => {
    const p = S.pt(el); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = el._sc && el._sc !== 1 ? `scale(${el._sc})` : ''; el.classList.remove('hi', 'dim'); S.fx.appendChild(el); flipUp(el, false);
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
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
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
   Connections: solo (a lobby running inside this page) and online (WebSocket)
   Both speak the same messages, so every table works the same way.
   ===================================================================== */
const PROTOCOL = 1;
const DEFAULT_SERVER = 'wss://altitude-casino.onrender.com/ws';
const m2 = n => Math.round(n * 100) / 100;
const rhex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
function profile() {
  let p = store.get('profile', null);
  if (!p || !p.pid || !p.secret) {
    p = { pid: 'p' + rhex(10), secret: rhex(24), name: 'Player ' + (1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)), avatar: { c: Math.floor(Math.random() * 8), i: Math.floor(Math.random() * 8) } };
    store.set('profile', p);
  }
  return p;
}
const AV_COLORS = ['#c4102c', '#1f6fd1', '#1e8a3d', '#6b2d8f', '#d98a12', '#0e8f8f', '#b0306e', '#55606e'];
const AV_ICONS = [
  '<use href="#s-s" x="22" y="20" width="56" height="56" fill="#fff"/>', '<use href="#s-h" x="22" y="22" width="56" height="56" fill="#fff"/>',
  '<use href="#s-d" x="22" y="20" width="56" height="58" fill="#fff"/>', '<use href="#s-c" x="22" y="20" width="56" height="56" fill="#fff"/>',
  '<path d="M50 16l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z" fill="#fff"/>', '<path d="M20 70l-4-36 18 14 16-26 16 26 18-14-4 36z" fill="#fff"/>',
  '<path d="M62 18a32 32 0 1 0 22 52 26 26 0 0 1-22-52z" fill="#fff"/>', '<path d="M56 12L24 56h22l-6 32 34-46H52z" fill="#fff"/>'];
function avatarHTML(av, cls = '') { av = av || {}; return `<span class="av ${cls}" style="--ac:${AV_COLORS[av.c | 0] || AV_COLORS[0]}"><svg viewBox="0 0 100 100" aria-hidden="true">${AV_ICONS[av.i | 0] || AV_ICONS[0]}</svg></span>`; }
function escrow() { return store.get('escrow', null); }
function setEscrow(amount, where) { store.set('escrow', amount > 0 ? { amount: m2(amount), where } : null); }
function creditWallet(n, msg) { if (n > 0) { wallet = m2(wallet + n); save(); if (msg) toast(msg, true); } }

class LocalConn {
  constructor() { this.kind = 'solo'; this.handlers = new Set(); this.status = 'online'; }
  on(h) { this.handlers.add(h); return this; }
  emit(m) { setTimeout(() => { for (const h of this.handlers) h(m); }, 0); }
  open() { const p = profile(); this.pid = p.pid; this.lobby = new Host.Lobby(Host.realClock, { allowSolo: true }); this.lobby.hello(Object.assign({ v: PROTOCOL }, p), m => this.emit(m)); return this; }
  send(m) { setTimeout(() => this.lobby && this.lobby.handle(this.pid, m), 0); }
  close() { if (this.lobby) this.lobby.disconnect(this.pid); this.lobby = null; this.closed = true; }
}
class NetConn {
  constructor(url) { this.url = url; this.kind = 'online'; this.handlers = new Set(); this.status = 'offline'; this.q = []; this.tries = 0; this.closed = false; }
  on(h) { this.handlers.add(h); return this; }
  emit(m) { for (const h of this.handlers) h(m); }
  setStatus(s) { if (this.status !== s) { this.status = s; this.emit({ t: '_status', status: s }); } }
  open() {
    this.closed = false; this.fatal = null; this.setStatus(this.tries ? 'reconnecting' : 'connecting');
    let ws; try { ws = new WebSocket(this.url); } catch (e) { this.retry(); return this; }
    this.ws = ws; clearTimeout(this.wakeT);
    this.wakeT = setTimeout(() => { if (this.status === 'connecting' || this.status === 'reconnecting') this.setStatus('waking'); }, 4000);
    ws.onopen = () => {
      clearTimeout(this.wakeT); this.tries = 0; const p = profile();
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, pid: p.pid, secret: p.secret, name: p.name, avatar: p.avatar }));
      this.setStatus('online'); for (const m of this.q.splice(0)) ws.send(JSON.stringify(m));
      clearInterval(this.pingT); this.pingT = setInterval(() => this.send({ t: 'ping' }), 20000);
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.t === 'error' && m.fatal) this.fatal = m.msg; this.emit(m); };
    ws.onclose = () => { clearInterval(this.pingT); clearTimeout(this.wakeT); if (this.closed || this.fatal) { this.setStatus('offline'); return; } this.setStatus('reconnecting'); this.retry(); };
    ws.onerror = () => {};
    return this;
  }
  retry() { const d = Math.min(15000, 700 * Math.pow(2, this.tries++)); clearTimeout(this.retryT); this.retryT = setTimeout(() => { if (!this.closed) this.open(); }, d); }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); else this.q.push(m); }
  close() { this.closed = true; clearTimeout(this.retryT); clearInterval(this.pingT); try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } }
}
const limitIdxOf = (game, r) => Math.max(0, LIMITS[game].findIndex(([a, b]) => a === r.min && b === r.max));

const Net = {
  conn: null, status: 'offline', list: [], view: null, pending: null,
  server() { return settings.server || DEFAULT_SERVER; },
  whereOf(conn) { return conn.kind === 'solo' ? 'solo' : conn.url; },
  online() {
    if (this.conn && !this.conn.closed && this.conn.url === this.server()) return this.conn;
    if (this.conn) this.conn.close();
    const c = new NetConn(this.server()); this.conn = c; c.on(m => this.onMsg(m, c)); c.open(); return c;
  },
  onMsg(m, conn) {
    const mine = this.view && this.view.conn === conn;
    switch (m.t) {
      case '_status': if (conn === this.conn) { this.status = m.status; renderOnline(); } if (mine) this.view.netStatus(m.status); return;
      case 'welcome': return this.onWelcome(m, conn);
      case 'tables': this.list = m.list; return renderOnline();
      case 'joined': this.pending = null; return this.openTable(m.snap, conn);
      case 'left': return this.onLeft(m, conn);
      case 'kicked': toast(m.msg); return;
      case 'pong': return;
      case 'error':
        if (this.pending && (m.re === 'create' || m.re === 'join') && this.pending.conn === conn) {
          creditWallet(this.pending.amount); setEscrow(0); this.pending = null; if (conn.kind === 'solo') conn.close(); renderLobby();
        }
        if (mine) this.view.onError(m); else toast(m.msg);
        if (m.fatal && conn === this.conn) renderOnline();
        return;
      default: if (mine) this.view.onMsg(m);
    }
  },
  onWelcome(m, conn) {
    const where = this.whereOf(conn), es = escrow();
    if (m.refund > 0) { creditWallet(m.refund, `${money(m.refund)} in chips from your last table is back in your wallet.`); if (es && es.where === where) setEscrow(0); }
    else if (es && es.where === where && !m.at && !this.pending) { creditWallet(es.amount, `Your table closed while you were away. ${money(es.amount)} in chips is back in your wallet.`); setEscrow(0); }
    if (conn.kind === 'online') conn.send({ t: 'list' });
    renderOnline();
  },
  onLeft(m, conn) {
    creditWallet(m.chips); setEscrow(0);
    if (this.view && this.view.conn === conn) { this.view.destroy(); this.view = null; hideTable(); }
    if (conn.kind === 'solo') conn.close(); else conn.send({ t: 'list' });
    showLobby();
  },
  openTable(snap, conn) {
    if (this.view) this.view.destroy();
    $('#lobby').classList.add('hidden'); closeModal();
    const V = snap.table.game === 'bj' ? BJView : UTHView; this.view = new V(conn, snap); this.view.mount();
    try { history.replaceState(null, '', '#' + (snap.table.solo ? (snap.table.game === 'bj' ? 'blackjack' : 'holdem') : 'online')); } catch (e) { /* ignore */ }
  },
  buy(amount, conn, msg) {
    amount = m2(amount); if (!(amount > 0) || amount > wallet + 1e-9) { toast('Not enough in your wallet. Visit the cashier.'); return false; }
    wallet = m2(wallet - amount); setEscrow(amount, this.whereOf(conn)); save();
    this.pending = { amount, conn }; conn.send(Object.assign({ buyIn: amount }, msg)); return true;
  },
  playSolo(game, rules) {
    rules = rules || settings[game];
    const need = game === 'bj' ? rules.min : rules.min * 2;
    if (wallet < need) { toast('You need more chips. Visit the cashier.'); return; }
    Snd.ok(); const c = new LocalConn(); c.on(m => this.onMsg(m, c)); c.open();
    this.buy(wallet, c, { t: 'create', game, solo: true, limitIdx: limitIdxOf(game, rules), rules });
  },
  create(o) { const c = this.online(); this.buy(o.buyIn, c, { t: 'create', game: o.game, name: o.name, isPublic: o.isPublic, limitIdx: o.limitIdx, rules: settings[o.game] }); },
  join(o) { const c = this.online(); this.buy(o.buyIn, c, { t: 'join', code: o.code, id: o.id }); },
};
Net.restartSolo = (view, game) => { Net.after = () => Net.playSolo(game); view.send({ t: 'leave' }); };
function hideTable() { const w = $('#tableWrap'); w.classList.add('hidden'); w.innerHTML = ''; $('#chat') && $('#chat').remove(); S.game = null; document.title = 'Altitude Casino'; }

/* =====================================================================
   Table view: draws whatever the table host reports. It never decides an outcome.
   ===================================================================== */
class TableView {
  constructor(conn, snap) {
    this.conn = conn; this.solo = conn.kind === 'solo'; this.sel = store.get('chip', 25);
    this.q = []; this.pumping = false; this.disc = 0; this.unread = 0; this.ingest(snap);
  }
  get r() { return this.t.rules; }
  L(o) { return this.LAY[o || S.orient]; }
  ingest(snap) {
    this.t = snap.table; this.me = snap.you; this.off = snap.now - Date.now();
    this.players = new Map(snap.players.map(p => [p.pid, p])); this.seats = snap.seats.slice();
    this.bets = snap.bets.slice(); this.srvBets = snap.bets.slice();
    this.phase = snap.phase; this.deadline = snap.deadline; this.turn = snap.turn; this.chat = (snap.chat || []).slice();
    this.shoe = snap.shoe; this.snap = snap;
  }
  mount() {
    S.game = this; const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden');
    S.el = h('div', ''); S.el.id = 'stage'; wrap.appendChild(S.el); S.el.dataset.o = '';
    this.build(); if (!this.solo) this.buildChat();
    S.fit(); this.renderAll(); this.controls();
    this.loop = setInterval(() => this.tick(), 250);
    if (this.snap.fresh && this.game === 'bj') this.say('New shoe — place your bets', 2200); else this.say(this.solo ? 'Place your bets' : `Welcome to ${this.t.name}`, 2000);
  }
  destroy() { clearInterval(this.loop); this.dead = true; const c = $('#chat'); if (c) c.remove(); }
  send(m) { this.conn.send(m); }
  act(a, extra) { this.send(Object.assign({ t: 'act', a }, extra || {})); }
  where() { return Net.whereOf(this.conn); }
  // ---------- money ----------
  myChips() { const p = this.players.get(this.me); return p ? p.chips : 0; }
  betCost(b) { return !b ? 0 : typeof b === 'number' ? b : b.ante * 2 + (b.trips || 0); }
  myPending() { let t = 0; this.bets.forEach((b, i) => { if (this.seats[i] === this.me) t += this.betCost(b); }); return t; }
  avail() { return m2(this.myChips() - (this.inRound() ? 0 : this.myPending())); }
  inRound() { return !['idle', 'betting'].includes(this.phase); }
  updBank() { this.setBank(this.avail()); }
  trackEscrow() { if (!this.inRound()) setEscrow(this.myChips(), this.where()); }
  name(pid) { const p = this.players.get(pid); return p ? p.name : 'Player'; }
  // ---------- messages ----------
  onMsg(m) { if (m.t === 'ev') { this.q.push(...m.evs); this.pump(); } else if (m.t === 'chat') this.addChat(m, true); }
  onError(m) { toast(m.msg); this.bets = this.srvBets.slice(); this.renderBets(); this.updBank(); this.controls(); }
  netStatus(s) {
    if (s === 'online') { if (this.lostAt) toast('Reconnected.', true); this.lostAt = 0; }
    else if (!this.lostAt) { this.lostAt = Date.now(); toast('Connection lost. Reconnecting… your seat is held for 90 seconds.'); }
  }
  async pump() {
    if (this.pumping) return; this.pumping = true;
    try { while (this.q.length && !this.dead) { const e = this.q.shift(); try { await this.on(e); } catch (x) { console.error(x); } } }
    finally { this.pumping = false; }
    if (!this.dead) this.controls();
  }
  async on(e) {
    switch (e.t) {
      case 'player': this.players.set(e.p.pid, Object.assign(this.players.get(e.p.pid) || {}, e.p)); this.renderSeats(); this.updBank(); if (e.p.pid === this.me) this.trackEscrow(); return;
      case 'seat': this.seats[e.seat] = e.pid; this.renderSeats(); this.renderBets(); this.updBank(); return;
      case 'gone': this.players.delete(e.pid); this.renderSeats(); return;
      case 'bets': return this.onBets(e);
      case 'phase': this.phase = e.phase; this.deadline = e.deadline; this.off = e.now - Date.now(); this.turn = e.turn || null; this.phaseExtra = e; if (e.note) toast(e.note); this.markTurn(); if (!this.inRound()) { this.trackEscrow(); this.renderBets(); this.updBank(); } return;
      case 'chips': for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; } if (e.shoe) this.shoe = e.shoe; this.renderSeats(); this.updBank(); return;
      case 'insDecided': return;
      case 'auto': { const p = this.players.get(this.seats[e.seat]); this.say(`${p ? p.name : 'Player'} ran out of time and ${e.act === 'stand' ? 'stands' : e.act === 'fold' ? 'folds' : 'checks'}`, 1500); return; }
      default: return this.onGame(e);
    }
  }
  async onBets(e) {
    this.srvBets = e.bets.slice();
    if (e.by && e.by !== this.me && e.amount && !e.cleared) {
      const np = this.plates[e.seat]; const target = this.betTarget(e.seat, e.kind);
      if (np && target) await flyStack(e.amount, S.pt(np), target, 320);
    }
    this.bets = e.bets.slice();
    this.renderBets(); this.updBank();
  }
  // ---------- frame ----------
  hud(title, extra) {
    const hud = h('div', 'hud' + (this.solo ? '' : ' online'));
    const code = this.solo ? '' : `<button class="hb code" data-k="code" title="Copy the join code">${this.t.isPublic ? 'Public' : 'Private'} · <b>${esc(this.t.code)}</b></button>`;
    hud.innerHTML = `<button class="hb" data-k="lobby" aria-label="Leave the table">${IC.back}<span class="t">Leave</span></button>
      <div class="ttl">${esc(title)}${this.solo ? `<small>${money(this.r.min)}–${money(this.r.max)}</small>` : ''}</div>${code}
      ${extra}
      ${this.solo ? '' : `<button class="hb" data-k="chat" aria-label="Chat">${IC.chat}<span class="t">Chat</span><i class="badge-n hidden" id="unread"></i></button>`}
      <button class="hb${settings.coach ? ' on' : ''}" data-k="coach" aria-pressed="${settings.coach}">${IC.coach}<span class="t">Coach</span></button>
      <button class="hb" data-k="stats">${IC.stats}<span class="t">Stats</span></button>
      <button class="hb" data-k="odds">${IC.odds}<span class="t">Rules &amp; odds</span></button>
      ${this.solo ? `<button class="hb" data-k="settings" aria-label="Table settings">${IC.set}</button>` : ''}
      <button class="hb" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>
      ${DESKTOP ? `<button class="hb" data-k="full" aria-label="Full screen" title="Full screen (F11)">${IC.full}</button>` : ''}
      <div class="bank"><span>Chips</span><b id="bankv"></b></div>`;
    hud.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.hudClick(b.dataset.k, b); });
    return hud;
  }
  hudClick(k, b) {
    if (k === 'lobby') return this.leave();
    if (k === 'code') { try { navigator.clipboard.writeText(this.t.code).then(() => toast(`Join code ${this.t.code} copied.`, true), () => toast(`Join code: ${this.t.code}`, true)); } catch (e) { toast(`Join code: ${this.t.code}`, true); } return; }
    if (k === 'chat') return this.toggleChat();
    if (k === 'coach') { settings.coach = !settings.coach; b.classList.toggle('on', settings.coach); save(); this.controls(); toast(settings.coach ? 'Coach on: the best play is highlighted.' : 'Coach off.', true); return; }
    if (k === 'count') { settings.count = !settings.count; b.classList.toggle('on', settings.count); save(); this.updCount && this.updCount(); return; }
    if (k === 'sound') { settings.sound = !settings.sound; b.innerHTML = settings.sound ? IC.snd : IC.mute; save(); Snd.chip(); return; }
    if (k === 'full') return toggleFull();
    if (k === 'stats') return openStats(this.game);
    if (k === 'odds') return this.openOdds();
    if (k === 'settings') { if (this.inRound() || this.pumping) { toast('Table settings can be changed between hands.'); return; } return this.openSettings(); }
  }
  leave() {
    const inHand = this.inRound() && this.inThisHand();
    if (inHand && this.solo) { toast('Finish the hand before leaving the table.'); return; }
    if (inHand) toast("You'll leave when this hand finishes. Your moves will be played for you.", true);
    this.send({ t: 'leave' });
  }
  panel() {
    const p = h('div', 'panel'); this.panelEl = p;
    const rack = h('div', 'rack'); this.rackEl = rack;
    RACK.forEach(v => { const b = h('button', 'rchip'); b.dataset.v = v; b.setAttribute('aria-label', '$' + v + ' chip'); b.appendChild(chipEl(v)); b.onclick = () => { this.sel = v; store.set('chip', v); this.markRack(); Snd.chip(1); }; rack.appendChild(b); });
    this.infoEl = h('div', 'info'); this.actsEl = h('div', 'acts');
    p.append(rack, this.infoEl, this.actsEl); return p;
  }
  canBet() { return !this.inRound() && this.seats.includes(this.me); }
  markRack() { if (!this.rackEl) return; const can = this.canBet(); for (const b of this.rackEl.children) { b.classList.toggle('sel', +b.dataset.v === this.sel); b.disabled = !can || +b.dataset.v > this.dispBank + 1e-9; } }
  rackPt() { const b = [...this.rackEl.children].find(x => +x.dataset.v === this.sel) || this.rackEl; return S.pt(b); }
  homePt() { return S.pt(this.rackEl); }
  ownerPt(pid) { if (pid === this.me) return this.homePt(); const i = this.seats.indexOf(pid); return i >= 0 && this.plates[i] ? S.pt(this.plates[i]) : this.trayPt(); }
  trayPt() { return S.pt(this.trayEl); }
  setBank(v) { this.dispBank = v; const el = $('#bankv'); if (el) el.textContent = money(v); this.markRack(); }
  say(msg, ms) { const s = this.sayEl; if (!s) return; if (!msg) { s.classList.remove('show'); return; } s.textContent = msg; s.classList.add('show'); clearTimeout(s._t); if (ms) s._t = setTimeout(() => s.classList.remove('show'), ms * settings.speed); }
  setActs(list) {
    this.actsEl.innerHTML = ''; this.btns = {};
    for (const a of list) {
      const b = h('button', 'act ' + a.cls, a.label + (a.sub ? `<small>${a.sub}</small>` : '')); b.disabled = !!a.off; b.onclick = () => this.press(a.k);
      if (a.key) b.title = 'Keyboard: ' + a.key; this.btns[a.k] = b; this.actsEl.appendChild(b);
    }
  }
  tip(k) { for (const key in this.btns) this.btns[key].classList.toggle('tip', key === k && settings.coach); }
  furniture(machine) {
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
  // ---------- seats + nameplates ----------
  makeSeats(layer) {
    this.spotEls = []; this.plates = []; this.bubbles = [];
    for (let i = 0; i < Host.SEATS; i++) {
      const plate = h('div', 'plate'); plate.addEventListener('click', () => this.clickSeat(i));
      const bub = h('div', 'bubble');
      layer.append(plate, bub); this.plates.push(plate); this.bubbles.push(bub);
    }
  }
  clickSeat(i) {
    const pid = this.seats[i];
    if (!pid) { this.act('sit', { seat: i }); Snd.chip(1); return; }
    if (pid === this.me && this.canBet()) this.addChip(i);
  }
  rightSeat(i) {
    if (this.seats[i] !== this.me || this.inRound()) return;
    if (this.betCost(this.bets[i])) { this.act('clear'); this.bets = this.bets.map((b, k) => this.seats[k] === this.me ? null : b); this.renderBets(); this.updBank(); Snd.chip(1); }
    else this.act('stand', { seat: i });
  }
  renderSeats() {
    for (let i = 0; i < this.plates.length; i++) {
      const pid = this.seats[i], p = pid && this.players.get(pid), el = this.plates[i];
      el.className = 'plate' + (!pid ? ' empty' : '') + (pid === this.me ? ' me' : '') + (p && !p.connected ? ' away' : '');
      el.innerHTML = !pid ? '<span class="sitnow">Open seat · Sit</span>' : `${avatarHTML(p && p.avatar)}<span class="pn">${esc(p ? p.name : '…')}${pid === this.me ? ' (you)' : ''}</span><span class="pc">${p ? money(p.chips) : ''}</span><i class="tbar"></i>`;
      el.title = !pid ? 'Click to take this seat' : pid === this.me ? 'Your seat. Right-click the circle to remove your bet or stand up.' : '';
      if (this.spotEls[i]) this.spotEls[i].classList.toggle('mine', pid === this.me), this.spotEls[i].classList.toggle('open', !pid);
    }
    this.markTurn();
  }
  markTurn() {
    if (!this.plates) return;
    const tseat = this.turn ? this.turn.seat : -1;
    this.plates.forEach((p, i) => {
      const on = i === tseat && this.phase === 'turn'; p.classList.toggle('turn', on);
      const bar = p.querySelector('.tbar'); if (!bar) return;
      if (on && this.deadline) {
        const left = Math.max(0, this.deadline - this.off - Date.now()), total = this.t.timers.turn + 4000;
        bar.style.transition = 'none'; bar.style.width = Math.min(100, 100 * left / total) + '%'; void bar.offsetWidth;
        bar.style.transition = `width ${left}ms linear`; bar.style.width = '0%';
      } else { bar.style.transition = 'none'; bar.style.width = '0'; }
    });
  }
  secsLeft() { return this.deadline ? Math.max(0, Math.ceil((this.deadline - this.off - Date.now()) / 1000)) : 0; }
  tick() { const el = $('#cd'); if (el) el.textContent = this.secsLeft(); }
  // ---------- chat ----------
  buildChat() {
    const c = h('aside', 'chat hidden'); c.id = 'chat';
    c.innerHTML = `<div class="chat-h"><b>Table chat</b><button class="hb" data-x aria-label="Close chat">✕</button></div><div class="chat-log" id="chatlog" role="log" aria-live="polite"></div>
      <form class="chat-f"><input id="chatin" maxlength="200" autocomplete="off" placeholder="Say something nice…" aria-label="Chat message"><button class="btn-g" type="submit">Send</button></form>`;
    document.body.appendChild(c);
    c.querySelector('[data-x]').onclick = () => this.toggleChat(false);
    c.querySelector('form').onsubmit = e => { e.preventDefault(); const i = $('#chatin'); const v = i.value.trim(); if (v) { this.send({ t: 'chat', text: v }); i.value = ''; } };
    c.querySelector('#chatin').addEventListener('keydown', e => e.stopPropagation());
    for (const m of this.chat) this.addChat(m, false);
  }
  toggleChat(force) {
    const c = $('#chat'); if (!c) return; const open = force === undefined ? c.classList.contains('hidden') : force;
    c.classList.toggle('hidden', !open); if (open) { this.unread = 0; this.updUnread(); setTimeout(() => $('#chatin') && $('#chatin').focus(), 50); }
  }
  updUnread() { const u = $('#unread'); if (u) { u.textContent = this.unread; u.classList.toggle('hidden', !this.unread); } }
  addChat(m, fresh) {
    const log = $('#chatlog'); if (!log) return;
    const p = this.players.get(m.pid); const col = AV_COLORS[(p && p.avatar && p.avatar.c) | 0];
    const row = h('div', 'cm', `<b style="color:${col}">${esc(m.name)}</b> ${esc(m.text)}`); log.appendChild(row); log.scrollTop = log.scrollHeight;
    if (fresh) {
      const i = this.seats.indexOf(m.pid);
      if (i >= 0 && this.bubbles[i]) { const b = this.bubbles[i]; b.textContent = m.text.length > 60 ? m.text.slice(0, 58) + '…' : m.text; b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 4500); }
      if ($('#chat').classList.contains('hidden') && m.pid !== this.me) { this.unread++; this.updUnread(); }
    }
  }
  // ---------- keyboard ----------
  onKey(e) {
    if (!$('#modal').classList.contains('hidden')) { if (e.key === 'Escape') closeModal(); return; }
    if (e.target && e.target.id === 'chatin') return;
    if (e.key === 'Enter' && !this.solo && this.inRound()) { this.toggleChat(true); e.preventDefault(); return; }
    const k = e.key.toLowerCase(); const map = this.keys(); const a = map[k === ' ' ? 'space' : k];
    if (a && this.btns && this.btns[a] && !this.btns[a].disabled) { e.preventDefault(); this.press(a); }
  }
  record(net, wagered) {
    stats.history.push({ t: Date.now(), b: m2(wallet + this.myChips()) }); if (stats.history.length > 400) stats.history.shift();
    this.trackEscrow(); save();
  }
  waitingInfo() {
    const tp = this.turn && this.players.get(this.turn.pid);
    if (this.phase === 'turn' && tp) return `<b>${esc(tp.name)} is playing</b>${this.deadline ? `<span id="cd">${this.secsLeft()}</span>s left` : ''}`;
    if (this.phase === 'insurance') return '<b>Insurance?</b>Waiting for the other players to decide';
    return '<b>Dealing…</b>';
  }
}

/* =====================================================================
   Blackjack table (5 seats)
   ===================================================================== */
class BJView extends TableView {
  constructor(conn, snap) {
    super(conn, snap); this.game = 'bj'; this.backCol = '#9b1c22'; this.rc = 0; this.hands = [[], [], [], [], []]; this.dealerCards = [];
    this.shoeRem = this.shoe ? this.shoe.rem : this.r.decks * 52;
    this.LAY = {
      L: { W: 1280, H: 860, felt: [40, 66, 1240, 300, 440], shoe: [1130, 138], disc: [150, 138], tray: [640, 92, 300], dealer: [640, 128], arc: [640, -250, 545, 572, 590, 624, 380], spots: [[1080, 472], [860, 567], [640, 596], [420, 567], [200, 472]], plaque: [330, 112], count: [92, 214], say: [640, 268], sc: 1, plateDy: 58 },
      P: { W: 600, H: 1180, felt: [16, 66, 584, 540, 420], shoe: [488, 138], disc: [92, 138], tray: [300, 92, 190], dealer: [300, 128], arc: [300, -300, 600, 627, 645, 679, 270], spots: [[510, 740], [405, 790], [300, 805], [195, 790], [90, 740]], plaque: [300, 452], count: [34, 214], say: [300, 262], sc: 0.62, plateDy: 44 },
    };
  }
  build() {
    document.title = (this.solo ? 'Blackjack' : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture());
    this.plaque = h('div', 'plaque'); this.furn.appendChild(this.plaque);
    this.countEl = h('div', 'count'); this.furn.appendChild(this.countEl);
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none';
    S.el.append(this.spotLayer, this.cardLayer);
    this.spotSt = []; this.spotAmt = []; this.insSt = [];
    for (let i = 0; i < Host.SEATS; i++) {
      const el = h('div', 'spot'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Seat ${i + 1}`);
      el.addEventListener('click', () => this.clickSeat(i));
      el.addEventListener('contextmenu', e => { e.preventDefault(); this.rightSeat(i); });
      let lp; el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') lp = setTimeout(() => { lp = 'done'; this.rightSeat(i); }, 500); });
      el.addEventListener('pointerup', () => { if (lp !== 'done') clearTimeout(lp); lp = null; });
      const st = h('div', 'stack'), amt = h('div', 'amt'), ins = h('div', 'stack');
      this.spotLayer.append(el, st, amt); this.cardLayer.appendChild(ins);
      this.spotSt.push(st); this.spotAmt.push(amt); this.insSt.push(ins);
      (this._spots = this._spots || []).push(el);
    }
    this.makeSeats(this.spotLayer); this.spotEls = this._spots;
    this.dealerEl = h('div', 'hand'); this.dealerTot = h('div', 'tot'); this.dealerEl.appendChild(this.dealerTot); this.dealerTot.style.display = 'none';
    this.cardLayer.appendChild(this.dealerEl);
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud(this.solo ? 'Blackjack' : this.t.name, `<button class="hb${settings.count ? ' on' : ''}" data-k="count" aria-pressed="${settings.count}">${IC.count}<span class="t">Count</span></button>`), this.panel());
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
    this.spotEls.forEach((el, i) => {
      const [x, y] = L.spots[i]; el.classList.toggle('sm', S.orient === 'P'); pos(el, x, y); pos(this.spotSt[i], x, y); pos(this.spotAmt[i], x, y + (S.orient === 'P' ? 40 : 52) - 100);
      const ip = this.insPt(i); pos(this.insSt[i], ip.x, ip.y);
      pos(this.plates[i], x, y + L.plateDy + (S.orient === 'P' && i % 2 ? 22 : 0)); pos(this.bubbles[i], x, y - (S.orient === 'P' ? 30 : 40));
      this.layoutSpot(i);
    });
    this.spotAmt.forEach(a => a.style.display = 'none');
    this.layoutDealer(); this.updShoe(); this.updCount();
  }
  insPt(i) { const L = this.L(); const [cx, cy, , , B1, B2] = L.arc, [x, y] = L.spots[i]; const a = Math.atan2(y - cy, x - cx), rr = (B1 + B2) / 2 + 2; return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) }; }
  handGeom(s, i, n) {
    const L = this.L(), [sx, sy] = L.spots[s], base = L.sc; const sc = base * (n <= 1 ? 1 : n === 2 ? 0.86 : 0.7); const gap = (n <= 1 ? 0 : n === 2 ? 116 : 96) * base;
    const x = sx + (i - (n - 1) / 2) * gap; return { x, sy, sc, left: x - CW * sc / 2, top: sy - (S.orient === 'P' ? 44 : 62) - CH * sc };
  }
  layoutSpot(s) {
    const hs = this.hands[s], n = hs.length;
    hs.forEach((hd, i) => {
      const g = this.handGeom(s, i, n); hd.sc = g.sc;
      pos(hd.el, g.left, g.top); hd.el.style.transform = `scale(${g.sc})`;
      hd.cards.forEach((c, k) => this.placeCard(hd, c, k));
      const by = g.sy; pos(hd.betSt, g.x, by); pos(hd.dblSt, g.x + 34 * g.sc, by + 18 * g.sc); pos(hd.paySt, n > 1 ? g.x : g.x + 56 * g.sc, n > 1 ? by + 46 * g.sc : by - 4);
      pos(hd.badge, g.x, g.top + CH * g.sc / 2);
    });
  }
  placeCard(hd, el, k) { const side = el._side; pos(el, k * 18 + (side ? 16 : 0), -k * 26 + (side ? 8 : 0)); el.style.transform = side ? 'rotate(90deg)' : ''; pos(hd.tot, -6, CH - 16); }
  layoutDealer() {
    const L = this.L(), n = Math.max(2, this.dealerCards.length), step = CW * 0.62, w = CW + (n - 1) * step;
    pos(this.dealerEl, L.dealer[0] - w / 2, L.dealer[1]); this.dealerCards.forEach((c, k) => pos(c, k * step, 0)); pos(this.dealerTot, -6, CH - 16);
  }
  updShoe() {
    const sh = this.shoe; if (!sh) return; const lvl = this.shoeEl.querySelector('.lvl i'), cut = this.shoeEl.querySelector('.cut');
    if (lvl) lvl.style.height = (100 * Math.max(0, this.shoeRem) / sh.size) + '%';
    if (cut) { cut.style.bottom = (12 + 86 * (sh.size - sh.cut) / sh.size) + 'px'; cut.style.display = (sh.size - this.shoeRem) >= sh.cut ? 'none' : ''; }
  }
  hilo(c) { const v = E.bjVal(c); return v <= 6 ? 1 : v >= 10 ? -1 : 0; }
  seen(c) { this.rc += this.hilo(c); this.updCount(); }
  updCount() {
    this.countEl.classList.toggle('hidden', !settings.count);
    const decks = Math.max(0.25, this.shoeRem / 52); const tc = this.rc / decks;
    this.countEl.innerHTML = `Hi-Lo running <b>${this.rc > 0 ? '+' : ''}${this.rc}</b><br>True <b>${tc > 0 ? '+' : ''}${tc.toFixed(1)}</b> · ${decks.toFixed(1)} decks left`;
  }
  keys() { return { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender', space: this.inRound() ? (this.phase === 'insurance' ? 'noins' : 'stand') : 'deal', enter: 'deal', i: 'ins', n: 'noins', c: 'clear', b: 'rebet' }; }
  // ---------- static render (joining mid-game, resize) ----------
  renderAll() {
    this.renderSeats(); this.renderBets(); this.updBank(); this.updShoe(); this.updCount();
    const R = this.snap.round;
    if (R && this.inRound()) {
      R.spots.forEach((sp, s) => {
        if (!sp) return;
        sp.hands.forEach((hd, i) => {
          const H = this.newHand(s, hd.bet); H.split = sp.hands.length > 1; this.hands[s].push(H); renderStack(H.betSt, hd.doubled ? hd.bet / 2 : hd.bet); if (hd.doubled) renderStack(H.dblSt, hd.bet / 2);
          hd.cards.forEach((c, k) => { const el = makeCard(c, true, this.backCol); el._side = hd.doubled && k === 2; H.cards.push(el); H.vals.push(c); H.el.appendChild(el); });
          this.updTot(H);
        });
        if (sp.ins) renderStack(this.insSt[s], sp.ins);
        this.layoutSpot(s);
      });
      R.dealer.forEach((c, k) => { const el = makeCard(c, c !== null, this.backCol); this.dealerCards.push(el); this.dealerEl.appendChild(el); });
      this.layoutDealer(); this.updDealerTot();
    }
    this.markTurn();
  }
  renderBets() {
    for (let i = 0; i < Host.SEATS; i++) {
      const b = this.inRound() ? 0 : (this.bets[i] || 0);
      renderStack(this.spotSt[i], b);
    }
  }
  betTarget(seat) { const st = this.spotSt[seat]; return { x: parseFloat(st.style.left), y: parseFloat(st.style.top) }; }
  addChip(i) {
    const v = this.sel; if (v > this.avail() + 1e-9) { toast('Not enough chips at the table.'); return; }
    if ((this.bets[i] || 0) + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)} per spot.`); return; }
    const from = this.rackPt(); this.bets[i] = m2((this.bets[i] || 0) + v); this.updBank();
    const st = this.spotSt[i]; flyStack(v, from, { x: parseFloat(st.style.left), y: parseFloat(st.style.top) - (breakdown(this.bets[i]).length - 1) * 5 }, 280).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v }); this.controls();
  }
  // ---------- controls ----------
  controls() {
    if (this.dead || !this.actsEl) return;
    const mineSeats = this.seats.map((p, i) => p === this.me ? i : -1).filter(i => i >= 0);
    if (!this.inRound()) {
      const tot = this.myPending(), lastTot = this.last ? this.last.reduce((a, b) => a + (b || 0), 0) : 0;
      this.setActs([
        { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot || !!tot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' },
      ]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      this.infoEl.innerHTML = !mineSeats.length ? '<b>Take a seat</b>Click an open seat to sit down'
        : tot ? `<b>Bet ${money(tot)}${cd}</b>${this.solo ? 'Click circles to add chips · right-click removes' : 'Press Ready when you are set'}`
        : `<b>Place your bets${cd}</b>${this.solo ? 'Pick a chip, then click your circles' : 'Pick a chip, then click your circle · click an open seat to play two spots'}`;
      this.tip(null); this.markRack(); return;
    }
    if (this.phase === 'insurance') {
      const elig = (this.phaseExtra && this.phaseExtra.spots || []).filter(s => this.seats[s] === this.me && this.hands[s].length);
      if (elig.length && !this.insDone) {
        const allBJ = elig.every(s => this.hands[s][0] && E.isBJ(this.hands[s][0].vals)), anyBJ = elig.some(s => this.hands[s][0] && E.isBJ(this.hands[s][0].vals));
        const cost = elig.reduce((a, s) => a + (E.isBJ(this.hands[s][0].vals) ? 0 : this.hands[s][0].bet / 2), 0);
        this.setActs([{ k: 'noins', label: allBJ ? 'No thanks' : 'No insurance', cls: 'a-clear', key: 'N' },
          { k: 'ins', label: allBJ ? 'Even money' : anyBJ ? 'Insure / even money' : 'Insurance', cls: 'a-ins', key: 'I', sub: cost ? money(cost) : '1 to 1 now', off: cost > this.myChips() + 1e-9 }]);
        this.infoEl.innerHTML = `<b>Insurance?${this.deadline ? ` <span id="cd">${this.secsLeft()}</span>s` : ''}</b>Pays 2 to 1 if the dealer has blackjack${settings.coach ? ' · Coach: decline (house edge ' + pct(E.insuranceEdge(this.r.decks), 1) + ')' : ''}`;
        this.tip('noins'); return;
      }
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me) {
      const a = this.turn.acts || {}, hd = this.hands[this.turn.seat][this.turn.hand]; if (!hd) return;
      this.setActs([
        { k: 'surrender', label: 'Surrender', cls: 'a-sur', off: !a.surrender, key: 'R' },
        { k: 'split', label: 'Split', cls: 'a-split', off: !a.split, key: 'P' },
        { k: 'double', label: 'Double', cls: 'a-dbl', off: !a.double, key: 'D' },
        { k: 'hit', label: 'Hit', cls: 'a-hit', off: !a.hit, key: 'H' },
        { k: 'stand', label: 'Stand', cls: 'a-stand', key: 'S' },
      ]);
      const { total, soft } = E.bjTotal(hd.vals); const up = E.bjVal(this.dealerCards[0]._c); const adv = this.advice();
      const n = this.hands[this.turn.seat].length;
      this.infoEl.innerHTML = `<b>${soft && total < 21 ? 'Soft ' : ''}${total} vs dealer ${up === 11 ? 'Ace' : up}${this.deadline ? ` · <span id="cd">${this.secsLeft()}</span>s` : ''}</b>${n > 1 ? `Hand ${this.turn.hand + 1} of ${n}` : 'Your turn'}${settings.coach ? ` · Basic strategy: <span style="color:#fff3c4">${cap(adv)}</span>` : ''}`;
      this.tip(adv); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.waitingInfo(); this.tip(null);
  }
  advice() {
    if (!this.turn) return null; const hd = this.hands[this.turn.seat][this.turn.hand]; const a = this.turn.acts || {};
    let code = E.bjStrategy(hd.vals, E.bjVal(this.dealerCards[0]._c), this.r, { double: a.double, split: a.split, surrender: a.surrender });
    if (code === 'H' && !a.hit) code = 'S'; return E.ACTION_OF[code];
  }
  inThisHand() { return this.hands.some((hs, s) => hs.length && this.seats[s] === this.me); }
  async press(k) {
    if (k === 'clear') { this.act('clear'); this.bets = this.bets.map((b, i) => this.seats[i] === this.me ? null : b); this.renderBets(); this.updBank(); Snd.chip(2); this.controls(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) {
      const need = this.last.reduce((a, b) => a + (b || 0), 0); if (need > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      this.last.forEach((v, i) => { if (v && this.seats[i] === this.me) { this.bets[i] = v; this.act('bet', { seat: i, amount: v }); } });
      this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); if (k === 'rebet') return;
    }
    if (k === 'deal') { if (!this.myPending()) { toast('Place a bet first.'); return; } this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>Dealing…</b>' : '<b>Ready</b>Waiting for the other players'; return; }
    if (this.phase === 'insurance' && (k === 'ins' || k === 'noins')) {
      stats.bj.coachN++; if (k === 'noins') stats.bj.coachOK++; else if (settings.coach) toast('Basic strategy never takes insurance — it carries a ' + pct(E.insuranceEdge(this.r.decks), 1) + ' house edge.');
      this.insDone = true; this.act('ins', { take: k === 'ins' }); this.setActs([]); this.infoEl.innerHTML = '<b>Insurance</b>Waiting for the other players'; return;
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me && ['hit', 'stand', 'double', 'split', 'surrender'].includes(k)) {
      if (!this.turn.acts[k]) return;
      const adv = this.advice(); stats.bj.coachN++; if (k === adv) stats.bj.coachOK++; else if (settings.coach) toast(`Basic strategy says ${cap(adv)} here.`);
      this.act('play', { act: k }); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null);
    }
  }
  // ---------- hands ----------
  newHand(s, bet) {
    const el = h('div', 'hand'), tot = h('div', 'tot'), badge = h('div', 'badge'), betSt = h('div', 'stack'), dblSt = h('div', 'stack'), paySt = h('div', 'stack');
    tot.style.display = 'none'; el.appendChild(tot); this.cardLayer.append(el, betSt, dblSt, paySt, badge);
    return { el, tot, badge, betSt, dblSt, paySt, cards: [], vals: [], bet, dbl: 0, sc: 1, pid: this.seats[s] };
  }
  removeHandUI(hd) { [hd.el, hd.betSt, hd.dblSt, hd.paySt, hd.badge].forEach(e => e.remove()); }
  updTot(hd) {
    if (!hd.vals.length) { hd.tot.style.display = 'none'; return; }
    const { total, soft } = E.bjTotal(hd.vals); hd.tot.style.display = '';
    hd.tot.className = 'tot' + (total > 21 ? ' bust' : total === 21 ? ' good' : '');
    hd.tot.textContent = E.isBJ(hd.vals) && !hd.split ? 'BJ' : soft && total < 21 ? `${total - 10} / ${total}` : total;
  }
  updDealerTot(all) {
    const vis = this.dealerCards.filter(c => c._c != null && (all || c.firstChild.classList.contains('up'))).map(c => c._c);
    if (!vis.length) { this.dealerTot.style.display = 'none'; return; }
    const { total, soft } = E.bjTotal(vis); this.dealerTot.style.display = '';
    this.dealerTot.className = 'tot' + (total > 21 ? ' bust' : '');
    this.dealerTot.textContent = vis.length === 2 && total === 21 ? 'BJ' : soft && total < 21 && !(total >= 17 && all) ? `${total - 10} / ${total}` : total;
  }
  badge(hd, txt, cls) { hd.badge.textContent = txt; hd.badge.className = 'badge show ' + cls; }
  async onGame(e) {
    const L = this.L();
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.insDone = false; this.lastRoundBets = e.bets;
        if (e.bets.some((b, i) => b && e.seats[i] === this.me)) this.last = e.bets.map((b, i) => e.seats[i] === this.me ? b : 0);
        this.phase = 'dealing'; this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice();
        for (let s = 0; s < Host.SEATS; s++) {
          this.hands[s].forEach(hd => this.removeHandUI(hd)); this.hands[s] = [];
          const b = e.bets[s]; renderStack(this.spotSt[s], 0);
          if (b && b >= this.r.min && e.seats[s]) { const hd = this.newHand(s, b); hd.pid = e.seats[s]; this.hands[s].push(hd); renderStack(hd.betSt, b); }
          this.layoutSpot(s);
        }
        this.roundMine = e.bets.reduce((a, b, i) => a + (b && e.seats[i] === this.me ? b : 0), 0);
        this.renderSeats(); this.updBank(); this.controls(); return;
      }
      case 'shuffle': return this.shuffleAnim();
      case 'burn': {
        const el = makeCard(null, false, this.backCol); pos(el, L.disc[0] - CW / 2, L.disc[1] - CH / 2); S.fx.appendChild(el);
        await flyCard(el, this.shoePt(), { dur: 420 }); el.remove(); this.shoeRem--; this.setDiscard(this.disc + 1, this.shoe ? this.shoe.size : 312); this.say('Burn card', 900); this.updShoe(); return;
      }
      case 'card': {
        this.shoeRem--;
        if (e.spot < 0) {
          const el = makeCard(e.card, false, this.backCol); this.dealerCards.push(el); this.dealerEl.appendChild(el); this.layoutDealer();
          await flyCard(el, this.shoePt(), { up: !e.down });
          if (!e.down) { this.seen(e.card); this.updDealerTot(); }
        } else {
          let hd = this.hands[e.spot][e.hand]; if (!hd) { hd = this.newHand(e.spot, 0); this.hands[e.spot][e.hand] = hd; this.layoutSpot(e.spot); }
          const el = makeCard(e.card, false, this.backCol); el._side = e.side;
          hd.cards.push(el); hd.vals.push(e.card); hd.el.appendChild(el); this.placeCard(hd, el, hd.cards.length - 1);
          await flyCard(el, this.shoePt(), { up: true, rot: e.side ? 90 : 0, sc: hd.sc * (S.orient === 'P' ? 1 : 1) });
          this.seen(e.card); this.updTot(hd);
        }
        this.updShoe(); await sleep(60); return;
      }
      case 'insurance': this.say('Dealer shows an Ace — insurance?'); return;
      case 'insBet': { const pid = this.seats[e.spot]; await flyStack(e.amount, this.ownerPt(pid), this.insPt(e.spot)); renderStack(this.insSt[e.spot], e.amount); if (pid === this.me) stats.bj.ins++; return; }
      case 'peek': {
        this.say(E.bjVal(this.dealerCards[0]._c) === 11 ? 'Dealer checks for blackjack…' : 'Ten showing — dealer checks for blackjack…');
        const hole = this.dealerCards[1]; await hole.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotateX(28deg)' }, { transform: 'none' }], { duration: 750 * settings.speed, easing: 'ease-in-out' }).finished.catch(() => {});
        if (!e.bj) this.say('No blackjack', 900); await sleep(250); return;
      }
      case 'insResult': {
        const p = this.insPt(e.spot), pid = this.seats[e.spot];
        if (e.win) { await flyStack(e.amount * 2, this.trayPt(), { x: p.x + 40, y: p.y }); await sleep(350); await flyStack(e.ret, p, this.ownerPt(pid)); }
        else await flyStack(e.amount, p, this.trayPt());
        renderStack(this.insSt[e.spot], 0); return;
      }
      case 'reveal': {
        const hole = this.dealerCards[1]; hole._c = e.card; hole.querySelector('.front').innerHTML = cardSVG(e.card);
        Snd.flip(); flipUp(hole); await sleep(380); this.seen(e.card); this.updDealerTot(true);
        if (e.bj) this.say('Dealer has blackjack'); await sleep(300); return;
      }
      case 'turn': {
        this.hands.forEach(hs => hs.forEach(hd => hd.el.classList.remove('active')));
        const hd = this.hands[e.spot][e.hand]; if (hd) hd.el.classList.add('active'); return;
      }
      case 'split': {
        const hd = this.hands[e.spot][e.hand]; const nh = this.newHand(e.spot, e.amount); nh.split = hd.split = true;
        const moved = hd.cards.pop(); hd.vals.pop(); const from = S.pt(moved);
        this.hands[e.spot].splice(e.hand + 1, 0, nh); nh.cards.push(moved); nh.vals.push(moved._c); nh.el.appendChild(moved);
        this.layoutSpot(e.spot); renderStack(nh.betSt, e.amount); await flyStack(e.amount, this.ownerPt(this.seats[e.spot]), S.pt(nh.betSt));
        this.updTot(hd); this.updTot(nh); if (this.seats[e.spot] === this.me) stats.bj.split++;
        const to = S.pt(moved); moved.animate([{ transform: `translate(${(from.x - to.x) / nh.sc}px,${(from.y - to.y) / nh.sc}px)` }, { transform: 'none' }], { duration: 300 }); await sleep(320); return;
      }
      case 'double': {
        const hd = this.hands[e.spot][e.hand]; hd.dbl = e.amount; hd.bet += e.amount; await flyStack(e.amount, this.ownerPt(this.seats[e.spot]), S.pt(hd.dblSt)); renderStack(hd.dblSt, e.amount);
        if (this.seats[e.spot] === this.me) stats.bj.dbl++; return;
      }
      case 'dealerDone': this.say(e.bust ? 'Dealer busts!' : `Dealer has ${e.total}`); if (e.bust) stats.bj.dealerBust++; await sleep(450); return;
      case 'settle': return this.settle(e);
      case 'clearHand': {
        const hd = this.hands[e.spot][e.hand]; if (!hd) return; await sleep(650);
        await sweepCards(hd.cards, this.discPt()); hd.cards = []; hd.tot.style.display = 'none'; hd.el.classList.remove('active'); this.setDiscard(this.disc + hd.vals.length, this.shoe ? this.shoe.size : 312);
        if (hd.paid) { await flyStack(hd.paid, S.pt(hd.betSt), this.ownerPt(hd.pid)); renderStack(hd.betSt, 0); renderStack(hd.paySt, 0); renderStack(hd.dblSt, 0); hd.paid = 0; }
        hd.badge.classList.remove('show'); hd.cleared = true; return;
      }
      case 'end': return this.endRound(e);
    }
  }
  async settle(e) {
    const hd = this.hands[e.spot][e.hand]; if (!hd) return; const mine = this.seats[e.spot] === this.me, st = stats.bj;
    const res = e.result, profit = e.ret - e.bet;
    if (mine) st.hands++;
    if (res === 'win' || res === 'bj' || res === 'even') {
      if (mine) { st.win++; if (res === 'bj') st.bj++; }
      this.badge(hd, res === 'bj' ? `Blackjack +${money(profit)}` : res === 'even' ? `Even money +${money(profit)}` : `Win +${money(profit)}`, res === 'win' ? 'win' : 'bj');
      if (mine) Snd.win(); await flyStack(profit, this.trayPt(), S.pt(hd.paySt)); renderStack(hd.paySt, profit); hd.paid = e.ret;
    } else if (res === 'push') { if (mine) st.push++; this.badge(hd, 'Push', 'push'); hd.paid = e.ret; }
    else if (res === 'surrender') {
      if (mine) { st.sur++; st.lose++; } this.badge(hd, `Surrender −${money(e.bet / 2)}`, 'push');
      await flyStack(e.bet / 2, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, e.bet / 2); hd.paid = e.ret;
    } else {
      if (mine) { st.lose++; if (res === 'bust') st.bust++; Snd.lose(); }
      this.badge(hd, res === 'bust' ? 'Bust' : 'Lose', 'lose');
      await sleep(250); await flyStack(e.bet, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); hd.paid = 0;
    }
    await sleep(160);
  }
  async endRound(e) {
    await sleep(1100);
    const pays = [];
    this.hands.forEach(hs => hs.forEach(hd => { if (hd.paid) { pays.push(flyStack(hd.paid, S.pt(hd.betSt), this.ownerPt(hd.pid))); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); renderStack(hd.paySt, 0); hd.paid = 0; } }));
    await Promise.all(pays);
    const cards = []; this.hands.forEach(hs => hs.forEach(hd => { cards.push(...hd.cards); if (!hd.cleared) this.setDiscard(this.disc + hd.vals.length, this.shoe ? this.shoe.size : 312); }));
    this.setDiscard(this.disc + this.dealerCards.length, this.shoe ? this.shoe.size : 312);
    await sweepCards(cards.concat(this.dealerCards), this.discPt());
    for (let s = 0; s < Host.SEATS; s++) { this.hands[s].forEach(hd => this.removeHandUI(hd)); this.hands[s] = []; renderStack(this.insSt[s], 0); this.layoutSpot(s); }
    this.dealerCards = []; this.dealerTot.style.display = 'none'; this.layoutDealer();
    const net = e.nets[this.me];
    if (net !== undefined && this.roundMine) {
      const st = stats.bj; st.rounds++; st.wagered += e.wageredBy[this.me] || 0; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      st.expLoss += this.roundMine * E.bjHouseEdge(this.r).edge / 100;
      this.say(e.cutCard ? 'Cut card is out — shuffling up' : net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even round', 1800);
    } else if (e.cutCard) this.say('Cut card is out — shuffling up', 1800);
    this.record(net || 0);
  }
  async shuffleAnim() {
    const L = this.L(); this.say(`Shuffling ${this.r.decks} deck${this.r.decks > 1 ? 's' : ''}…`); Snd.shuffle(); this.rc = 0;
    if (this.shoe) this.shoeRem = this.shoe.size;
    const cx = L.dealer[0], cy = L.dealer[1] + 40; const els = [];
    for (let i = 0; i < 12; i++) { const el = makeCard(null, false, this.backCol); pos(el, cx - CW / 2, cy - CH / 2 + i * -1.5); el.style.transform = 'rotate(90deg)'; S.fx.appendChild(el); els.push(el); }
    const riffle = (el, i) => el.animate([{ transform: 'rotate(90deg) translateY(0)' }, { transform: `rotate(90deg) translateY(${i % 2 ? -70 : 70}px)` }, { transform: 'rotate(90deg) translateY(0)' }], { duration: 520 * settings.speed, delay: i * 25 * settings.speed, iterations: 2, easing: 'ease-in-out' }).finished.catch(() => {});
    await Promise.all(els.map(riffle)); els.forEach(x => x.remove());
    this.setDiscard(0, this.shoe ? this.shoe.size : 312); this.say('Cut card placed', 1000); this.updShoe(); this.updCount(); await sleep(400);
  }
  openOdds() { openModal('Blackjack — rules & odds', bjOddsTabs(this.r)); }
  openSettings() {
    const r = Object.assign({}, this.r);
    openModal('Blackjack table settings', [{ name: 'Rules', html: () => bjSettingsHTML(r), after: el => wireBJSettings(el, r, nr => {
      settings.bj = Object.assign({}, E.BJ_DEFAULT, nr); save(); Net.restartSolo(this, 'bj');
    }) }]);
  }
}

/* =====================================================================
   Ultimate Texas Hold'em table (5 seats, shared board)
   ===================================================================== */
class UTHView extends TableView {
  constructor(conn, snap) {
    super(conn, snap); this.game = 'uth'; this.backCol = '#1f3f8f';
    this.us = Array(Host.SEATS).fill(null); this.board = []; this.dealer = [];
    this.LAY = {
      L: { W: 1280, H: 975, felt: [40, 66, 1240, 360, 490], shoe: [1130, 118], disc: [150, 118], tray: [640, 92, 300], dealer: [640, 180], board: [640, 300], gap: 96, title: [640, 398, 28], rule: [640, 422], pt1: [175, 272, 232, 178], pt2: [1105, 272, 232, 178], say: [640, 398],
        seats: [[1040, 560], [840, 612], [640, 640], [440, 612], [240, 560]], k: 1 },
      P: { W: 600, H: 1300, felt: [16, 66, 584, 760, 300], shoe: [488, 120], disc: [92, 120], tray: [300, 92, 190], dealer: [300, 180], board: [300, 300], gap: 92, title: [300, 392, 22], rule: null, pt1: [152, 500, 256, 150], pt2: [448, 500, 256, 150], say: [300, 392],
        seats: [[500, 860], [400, 895], [300, 905], [200, 895], [100, 860]], k: 0.72 },
    };
  }
  build() {
    document.title = (this.solo ? "Ultimate Texas Hold'em" : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture(true));
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none'; S.el.append(this.spotLayer, this.cardLayer);
    this.cl = []; // per-seat cluster: circles, stacks, pays, badge
    for (let i = 0; i < Host.SEATS; i++) {
      const c = { el: {}, st: {}, pay: {}, badge: h('div', 'badge'), lbl: h('div', 'lbl') };
      for (const k of ['trips', 'ante', 'blind', 'play']) {
        const el = h('div', 'spot ub ub-' + k, k === 'trips' ? 'TRIPS' : k.toUpperCase());
        if (k !== 'play') { el.addEventListener('click', () => this.clickBet(i, k)); el.addEventListener('contextmenu', e => { e.preventDefault(); this.rightSeat(i); }); }
        c.el[k] = el; c.st[k] = h('div', 'stack'); c.pay[k] = h('div', 'stack');
        this.spotLayer.append(el, c.st[k], c.pay[k]);
      }
      c.eq = h('div', 'eq', '='); this.spotLayer.appendChild(c.eq);
      this.cardLayer.append(c.badge, c.lbl); this.cl.push(c);
    }
    this.makeSeats(this.spotLayer); this.spotEls = this.cl.map(c => c.el.ante);
    this.dLbl = h('div', 'lbl'); this.cardLayer.appendChild(this.dLbl);
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud(this.solo ? "Ultimate Texas Hold'em" : this.t.name, ''), this.panel());
  }
  geo(i) {
    const L = this.L(), [x, y] = L.seats[i], k = L.k;
    return { x, y, k, trips: [x, y - 78 * k], ante: [x - 34 * k, y - 22 * k], blind: [x + 34 * k, y - 22 * k], play: [x, y + 38 * k], hole: [[x - 28 * k, y - 145 * k], [x + 28 * k, y - 145 * k]], plate: [x, y + 72 * k] };
  }
  cardXY(to, i, seat) {
    const L = this.L();
    if (to === 'board') return { x: L.board[0] + (i - 2) * L.gap, y: L.board[1], sc: 1 };
    if (to === 'dealer') return { x: L.dealer[0] + (i - 0.5) * 92, y: L.dealer[1], sc: 1 };
    const g = this.geo(seat); const [x, y] = g.hole[i]; return { x, y, sc: 0.62 * g.k };
  }
  relayout() {
    const L = this.L(), r = this.r, T = E.TRIPS_TABLES[r.trips].pays, P = S.orient === 'P';
    const table = ([cx, cy, w, hh], title, rows) => {
      const x0 = cx - w / 2, y0 = cy - hh / 2, fs = P ? 13 : 15, lh = (hh - 38) / rows.length;
      return `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" rx="12" fill="rgba(0,0,0,.16)" stroke="${GOLD}" stroke-width="1.6"/>
        <text x="${cx}" y="${y0 + 23}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${fs + 1}" fill="${GOLD}">${title}</text>
        ${rows.map((rw, i) => `<text x="${x0 + 12}" y="${y0 + 42 + i * lh}" font-family="Barlow Condensed,sans-serif" font-size="${fs}" fill="rgba(255,248,225,.88)">${rw[0]}</text><text x="${x0 + w - 12}" y="${y0 + 42 + i * lh}" text-anchor="end" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="${fs}" fill="${GOLD}">${rw[1]}</text>`).join('')}`;
    };
    const tr = v => v === 1.5 ? '3 to 2' : v + ' to 1';
    const blindRows = [['Royal Flush', '500 to 1'], ['Straight Flush', '50 to 1'], ['Four of a Kind', '10 to 1'], ['Full House', '3 to 1'], ['Flush', '3 to 2'], ['Straight', '1 to 1'], ['All other', 'Push']];
    const tripRows = [['Royal Flush', tr(T[9])], ['Straight Flush', tr(T[8])], ['Four of a Kind', tr(T[7])], ['Full House', tr(T[6])], ['Flush', tr(T[5])], ['Straight', tr(T[4])], ['Three of a Kind', tr(T[3])]];
    let outlines = ''; for (let i = 0; i < 5; i++) { const p = this.cardXY('board', i); outlines += `<rect x="${p.x - CW / 2 - 3}" y="${p.y - CH / 2 - 3}" width="${CW + 6}" height="${CH + 6}" rx="9" fill="none" stroke="${GOLD}" stroke-opacity=".35" stroke-width="1.5"/>`; }
    const print = `${outlines}<text x="${L.title[0]}" y="${L.title[1]}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${L.title[2]}" fill="${GOLD}">ULTIMATE TEXAS HOLD’EM</text>
      ${L.rule ? `<text x="${L.rule[0]}" y="${L.rule[1]}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="15" fill="rgba(255,248,225,.8)">Dealer needs a pair or better to qualify · Ante pushes if the dealer does not qualify</text>` : ''}
      ${table(L.pt1, 'BLIND PAYS', blindRows)}${table(L.pt2, 'TRIPS PAYS', tripRows)}`;
    this.clothHost.innerHTML = clothSVG('uth', L, print); this.placeFurniture(L);
    this.cl.forEach((c, i) => {
      const g = this.geo(i);
      for (const k of ['trips', 'ante', 'blind', 'play']) {
        const [x, y] = g[k], d = (k === 'trips' ? 52 : 60) * g.k;
        Object.assign(c.el[k].style, { left: x + 'px', top: y + 'px', width: d + 'px', height: d + 'px', margin: `${-d / 2}px 0 0 ${-d / 2}px`, fontSize: Math.round((k === 'trips' ? 10 : 11) * g.k + 1) + 'px' });
        pos(c.st[k], x, y); pos(c.pay[k], x + (k === 'ante' ? -1 : 1) * 40 * g.k, y - 4);
        c.st[k].style.transform = c.pay[k].style.transform = `scale(${0.8 * g.k})`;
      }
      pos(c.eq, g.x, g.ante[1]); c.eq.style.fontSize = Math.round(22 * g.k) + 'px';
      pos(this.plates[i], g.plate[0], g.plate[1] + (S.orient === 'P' && i % 2 ? 22 : 0)); pos(this.bubbles[i], g.x, g.y - 205 * g.k);
      pos(c.badge, g.x, g.y - 22 * g.k); pos(c.lbl, g.x, g.y - 214 * g.k); c.lbl.style.transform = 'translate(-50%,0)';
      const u = this.us[i]; if (u) u.hole.forEach((el, k) => { if (el) this.placeCard(el, 'seat', k, i); });
    });
    this.board.forEach((el, i) => el && this.placeCard(el, 'board', i));
    this.dealer.forEach((el, i) => el && this.placeCard(el, 'dealer', i));
    pos(this.dLbl, L.dealer[0] + 46 + CW / 2 + 14, L.dealer[1] - 16);
  }
  placeCard(el, to, i, seat) { const p = this.cardXY(to, i, seat); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = p.sc !== 1 ? `scale(${p.sc})` : ''; el._sc = p.sc; }
  keys() { return { c: this.inRound() ? 'check' : 'clear', k: 'check', space: this.inRound() ? null : 'deal', enter: 'deal', 4: 'bet4', 3: 'bet3', 2: 'bet2', 1: 'bet1', f: 'fold', b: 'rebet' }; }
  inThisHand() { return this.us.some(u => u && u.pid === this.me); }
  // ---------- bets ----------
  renderBets() {
    for (let i = 0; i < Host.SEATS; i++) {
      const c = this.cl[i], u = this.us[i];
      const v = u ? { trips: u.trips, ante: u.ante, blind: u.blind, play: u.play } : (() => { const b = this.bets[i]; return { trips: b ? b.trips : 0, ante: b ? b.ante : 0, blind: b ? b.ante : 0, play: 0 }; })();
      for (const k in v) renderStack(c.st[k], v[k] || 0);
    }
  }
  betTarget(seat, kind) { return S.pt(this.cl[seat].el[kind === 'trips' ? 'trips' : 'ante']); }
  clickBet(i, k) {
    if (!this.seats[i]) { this.act('sit', { seat: i }); Snd.chip(1); return; }
    if (this.seats[i] !== this.me || !this.canBet()) return;
    const v = this.sel, isAnte = k !== 'trips', cost = isAnte ? v * 2 : v;
    if (cost > this.avail() + 1e-9) { toast(isAnte ? `Ante and Blind need ${money(cost)} together.` : 'Not enough chips.'); return; }
    const b = this.bets[i] || { pid: this.me, ante: 0, trips: 0 }; const key = isAnte ? 'ante' : 'trips';
    if (b[key] + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)}.`); return; }
    b[key] = m2(b[key] + v); this.bets[i] = b; this.updBank();
    const from = this.rackPt(); const tg = isAnte ? ['ante', 'blind'] : ['trips'];
    Promise.all(tg.map(t => flyStack(v, from, S.pt(this.cl[i].el[t]), 280))).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v, kind: key }); this.controls();
  }
  addChip(i) { this.clickBet(i, 'ante'); }
  // ---------- controls ----------
  mySeat() { return this.seats.indexOf(this.me); }
  advice() {
    const s = this.mySeat(), u = this.us[s]; if (!u || !this.turn) return null;
    const hole = u.vals, board = this.board.map(c => c && c._c).filter(c => c != null), st = this.turn.stage;
    if (st === 'preflop') return E.uthPreflop(hole) ? { act: 'bet4', why: 'Raise 4× pre-flop with this hand' } : { act: 'check', why: 'Too weak to raise pre-flop — check' };
    if (st === 'flop') { const f = E.uthFlop(hole, board.slice(0, 3)); return { act: f.bet ? 'bet2' : 'check', why: f.why }; }
    const rv = E.uthRiver(hole, board); return { act: rv.bet ? 'bet1' : 'fold', why: `betting is worth ${rv.evBet.toFixed(2)} antes vs −2.00 for folding · you beat ${pct(rv.win, 0)} of dealer hands`, river: rv };
  }
  controls() {
    if (this.dead || !this.actsEl) return;
    const seat = this.mySeat();
    if (!this.inRound()) {
      const b = this.bets[seat], tot = this.betCost(b), last = this.last, lastTot = last ? last.ante * 2 + last.trips : 0;
      this.setActs([{ k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot || !!tot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a seat</b>Click an open seat to sit down'
        : tot ? `<b>Ante ${money(b.ante)} + Blind ${money(b.ante)}${b.trips ? ' + Trips ' + money(b.trips) : ''}${cd}</b>Keep ${money(b.ante * 4)} back to raise 4× pre-flop`
        : `<b>Place your Ante${cd}</b>The Blind matches it · Trips is optional`;
      this.tip(null); this.markRack(); return;
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me) {
      const a = this.turn.acts || {}, A = this.us[seat] ? this.us[seat].ante : 0, st = this.turn.stage, adv = this.advice();
      if (st === 'preflop') this.setActs([{ k: 'check', label: 'Check', cls: 'a-clear', key: 'C' }, { k: 'bet3', label: 'Bet 3×', sub: money(A * 3), cls: 'a-hit', off: !a.bet3, key: '3' }, { k: 'bet4', label: 'Bet 4×', sub: money(A * 4), cls: 'a-dbl', off: !a.bet4, key: '4' }]);
      else if (st === 'flop') this.setActs([{ k: 'check', label: 'Check', cls: 'a-clear', key: 'C' }, { k: 'bet2', label: 'Bet 2×', sub: money(A * 2), cls: 'a-dbl', off: !a.bet2, key: '2' }]);
      else this.setActs([{ k: 'fold', label: 'Fold', cls: 'a-stand', key: 'F' }, { k: 'bet1', label: 'Bet 1×', sub: money(A), cls: 'a-dbl', off: !a.bet1, key: '1' }]);
      const stage = { preflop: 'Pre-flop', flop: 'Flop', river: 'Turn & river' }[st];
      this.infoEl.innerHTML = `<b>${stage}: ${st === 'river' ? 'bet 1× or fold' : st === 'flop' ? 'check or bet 2×' : 'check, 3× or 4×'}${this.deadline ? ` · <span id="cd">${this.secsLeft()}</span>s` : ''}</b>${settings.coach && adv ? 'Coach: ' + adv.why : 'Ante ' + money(A) + ' · Blind ' + money(A)}`;
      this.tip(adv && adv.act); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.waitingInfo(); this.tip(null);
  }
  async press(k) {
    const seat = this.mySeat();
    if (k === 'clear') { this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.renderBets(); this.updBank(); Snd.chip(2); this.controls(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) {
      const L = this.last, need = L.ante * 2 + L.trips; if (need > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      if (seat < 0) return; this.bets[seat] = { pid: this.me, ante: L.ante, trips: L.trips };
      this.act('bet', { seat, amount: L.ante, kind: 'ante' }); if (L.trips) this.act('bet', { seat, amount: L.trips, kind: 'trips' });
      this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); if (k === 'rebet') return;
    }
    if (k === 'deal') { if (!this.myPending()) { toast('Place an Ante first.'); return; } this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>Dealing…</b>' : '<b>Ready</b>Waiting for the other players'; return; }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me && this.turn.acts && this.turn.acts[k]) {
      const adv = this.advice(); stats.uth.coachN++; if (adv && k === adv.act) stats.uth.coachOK++; else if (settings.coach && adv) toast('Coach: ' + adv.why + '.');
      this.act('play', { act: k }); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null);
    }
  }
  // ---------- static render ----------
  renderAll() {
    this.renderSeats(); const R = this.snap.round;
    if (R && this.inRound()) {
      R.seats.forEach((s, i) => {
        if (!s) return; const u = this.newSeat(i, s); this.us[i] = u;
        s.hole.forEach((c, k) => { const el = makeCard(c, c !== null, this.backCol); el._c = c; u.hole[k] = el; u.vals[k] = c; this.cardLayer.appendChild(el); this.placeCard(el, 'seat', k, i); if (s.folded) el.classList.add('dim'); });
      });
      R.board.forEach((c, i) => { const el = makeCard(c, true, this.backCol); this.board[i] = el; this.cardLayer.appendChild(el); this.placeCard(el, 'board', i); });
      R.dealer.forEach((c, i) => { const el = makeCard(c, c !== null, this.backCol); this.dealer[i] = el; this.cardLayer.appendChild(el); this.placeCard(el, 'dealer', i); });
    }
    this.renderBets(); this.updBank(); this.markTurn(); this.updMyLabel();
  }
  newSeat(i, s) { return { pid: s.pid, ante: s.ante, blind: s.blind || s.ante, trips: s.trips || 0, play: s.play || 0, folded: !!s.folded, hole: [], vals: [], ret: {} }; }
  updMyLabel() {
    const seat = this.mySeat(), u = this.us[seat];
    this.cl.forEach((c, i) => { if (i !== seat || !u) c.lbl.textContent = c.lbl.dataset.keep ? c.lbl.textContent : ''; });
    if (!u || u.vals.some(v => v == null) || u.vals.length < 2) return;
    const shown = u.vals.concat(this.board.map(c => c && c._c).filter(c => c != null));
    this.cl[seat].lbl.textContent = E.describe(E.evalHand(shown));
  }
  async onGame(e) {
    const L = this.L();
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.phase = 'dealing'; this.cleanup(true);
        e.bets.forEach((b, i) => {
          if (b && e.seats[i] && b.ante >= this.r.min) this.us[i] = this.newSeat(i, { pid: e.seats[i], ante: b.ante, trips: b.trips || 0 });
          if (b && e.seats[i] === this.me) this.last = { ante: b.ante, trips: b.trips || 0 };
        });
        this.roundMine = this.us.some(u => u && u.pid === this.me) ? this.last : null;
        this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice();
        this.renderBets(); this.renderSeats(); this.updBank(); this.controls(); return;
      }
      case 'shuffle': this.shoeEl.classList.add('busy'); Snd.shuffle(); await sleep(650); this.shoeEl.classList.remove('busy'); this.setDiscard(0, 52); return;
      case 'burn': { const el = makeCard(null, false, this.backCol); pos(el, L.disc[0] - CW / 2, L.disc[1] - CH / 2); S.fx.appendChild(el); await flyCard(el, this.shoePt(), { dur: 380 }); el.remove(); this.setDiscard(this.disc + 1, 52); return; }
      case 'card': {
        const el = makeCard(e.card, false, this.backCol); el._c = e.card;
        if (e.to === 'seat') { const u = this.us[e.seat]; if (!u) return; u.hole[e.i] = el; u.vals[e.i] = e.card; }
        else if (e.to === 'board') this.board[e.i] = el; else this.dealer[e.i] = el;
        this.cardLayer.appendChild(el); this.placeCard(el, e.to, e.i, e.seat);
        await flyCard(el, this.shoePt(), { up: e.card != null && !e.down, dur: e.to === 'seat' && this.seats[e.seat] !== this.me ? 300 : 380, scale: el._sc });
        if (e.to !== 'dealer') this.updMyLabel(); await sleep(e.to === 'board' ? 110 : 40); return;
      }
      case 'turn': return;
      case 'check': { const p = this.players.get(this.seats[e.seat]); if (p && this.seats[e.seat] !== this.me) this.say(`${p.name} checks`, 900); await sleep(150); return; }
      case 'play': {
        const u = this.us[e.seat]; if (!u) return; u.play = e.amount;
        await flyStack(e.amount, this.ownerPt(u.pid), S.pt(this.cl[e.seat].el.play)); renderStack(this.cl[e.seat].st.play, e.amount);
        const p = this.players.get(u.pid); this.say(`${u.pid === this.me ? 'You' : p ? p.name : 'Player'}: Play ${e.mult}×`, 1000); await sleep(200); return;
      }
      case 'fold': { const u = this.us[e.seat]; if (!u) return; u.folded = true; u.hole.forEach(c => c && c.classList.add('dim')); if (u.pid === this.me) stats.uth.fold++; this.say(`${u.pid === this.me ? 'You fold' : this.name(u.pid) + ' folds'}`, 900); await sleep(300); return; }
      case 'reveal': {
        await sleep(300);
        for (let k = 0; k < this.dealer.length; k++) { const el = this.dealer[k]; el._c = e.cards[k]; el.querySelector('.front').innerHTML = cardSVG(e.cards[k]); Snd.flip(); flipUp(el); await sleep(240); }
        this.dLbl.textContent = 'Dealer: ' + E.describe(e.ds); this.dealerBest = e.best; await sleep(300); return;
      }
      case 'showdown': {
        const u = this.us[e.seat]; if (!u) return;
        if (e.hole) u.hole.forEach((el, k) => { if (el && !el.firstChild.classList.contains('up')) { el._c = e.hole[k]; el.querySelector('.front').innerHTML = cardSVG(e.hole[k]); flipUp(el); } });
        const c = this.cl[e.seat]; c.lbl.dataset.keep = '1';
        c.lbl.textContent = e.folded ? 'Folded' : E.describe(e.ps);
        c.lbl.classList.toggle('good', !e.folded && e.cmp > 0);
        if (u.pid === this.me) {
          const all = this.board.concat(u.hole);
          if (!e.folded) { all.forEach(el => { if (!el) return; const on = e.best.includes(el._c); el.classList.toggle('hi', on); el.classList.toggle('dim', !on); }); }
          this.say(e.folded ? 'You folded' : e.cmp > 0 ? (e.qual ? 'You win' : 'You win · dealer does not qualify, Ante pushes') : e.cmp < 0 ? (e.qual ? 'Dealer wins' : 'Dealer wins · does not qualify, Ante pushes') : 'Push', 2200);
          const st = stats.uth; st.hands++; st.cats[E.catOf(e.ps)]++; st.bestHand = Math.max(st.bestHand, E.catOf(e.ps));
          if (!e.folded) { if (e.cmp > 0) st.win++; else if (e.cmp < 0) st.lose++; else st.push++; } else st.lose++;
          if (!e.qual) st.noQual++;
          await sleep(700);
        } else await sleep(250);
        return;
      }
      case 'settle': {
        const u = this.us[e.seat]; if (!u) return; const c = this.cl[e.seat], fast = u.pid !== this.me, profit = e.ret - e.stake;
        u.ret[e.bet] = e.ret;
        if (e.result === 'win') { await flyStack(profit, this.trayPt(), S.pt(c.pay[e.bet]), fast ? 260 : 380); renderStack(c.pay[e.bet], profit); if (u.pid === this.me) { Snd.win(); if (e.bet === 'trips') stats.uth.tripsWon++; } }
        else if (e.result === 'lose') { await flyStack(e.stake, S.pt(c.el[e.bet]), this.trayPt(), fast ? 260 : 380); renderStack(c.st[e.bet], 0); }
        u.net = (u.net || 0) + profit;
        if (!fast) await sleep(120);
        return;
      }
      case 'end': return this.endRound(e);
    }
  }
  async endRound(e) {
    this.us.forEach((u, i) => { if (!u) return; const c = this.cl[i], n = u.net || 0; c.badge.textContent = n > 0 ? `+${money(n)}` : n < 0 ? `−${money(-n)}` : 'Push'; c.badge.className = 'badge show ' + (n > 0 ? 'win' : n < 0 ? 'lose' : 'push'); });
    await sleep(1500);
    await Promise.all(this.us.map((u, i) => { if (!u) return null; const c = this.cl[i]; const r = Object.values(u.ret).reduce((a, b) => a + b, 0); for (const k in c.st) { renderStack(c.st[k], 0); renderStack(c.pay[k], 0); } return r > 0 ? flyStack(r, S.pt(c.el.ante), this.ownerPt(u.pid)) : null; }));
    const all = this.board.concat(this.dealer, ...this.us.map(u => u ? u.hole : [])).filter(Boolean); this.setDiscard(this.disc + all.length, 52);
    await sweepCards(all, this.discPt());
    const net = e.nets[this.me];
    if (net !== undefined && this.roundMine) {
      const st = stats.uth; st.wagered += e.wageredBy[this.me] || 0; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      st.expLoss += this.roundMine.ante * UTH_EDGE + this.roundMine.trips * E.tripsEdge(E.TRIPS_TABLES[this.r.trips].pays);
      this.say(net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even hand', 1700);
    }
    this.cleanup(false); this.record(net || 0);
  }
  cleanup(keepNothing) {
    this.board.concat(this.dealer, ...this.us.map(u => u ? u.hole : [])).forEach(el => el && el.remove());
    this.us = Array(Host.SEATS).fill(null); this.board = []; this.dealer = [];
    this.cl.forEach(c => { c.badge.classList.remove('show'); c.lbl.textContent = ''; c.lbl.dataset.keep = ''; c.lbl.classList.remove('good'); for (const k in c.st) { renderStack(c.st[k], 0); renderStack(c.pay[k], 0); } });
    this.dLbl.textContent = ''; this.renderBets();
  }
  openOdds() { openModal("Ultimate Texas Hold'em — rules & odds", uthOddsTabs(this.r)); }
  openSettings() {
    const r = Object.assign({}, this.r);
    openModal("Hold'em table settings", [{ name: 'Rules', html: () => uthSettingsHTML(r), after: el => wireUTHSettings(el, r, nr => {
      settings.uth = Object.assign({}, E.UTH_DEFAULT, nr); save(); Net.restartSolo(this, 'uth');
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
function onlineHTML() {
  const p = profile(), ok = DESKTOP || settings.server;
  const sw = (arr, cur, kind) => arr.map((c, i) => `<button class="sw${i === cur ? ' on' : ''}" data-${kind}="${i}" aria-label="${kind} ${i + 1}" style="${kind === 'col' ? `--ac:${c}` : `--ac:${AV_COLORS[p.avatar.c]}`}">${kind === 'ico' ? `<svg viewBox="0 0 100 100">${c}</svg>` : ''}</button>`).join('');
  const limOpts = g => LIMITS[g].map(([a, b], i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${money(a)} – ${money(b)}</option>`).join('');
  return `<section class="online" aria-labelledby="onl-h">
    <div class="onl-top"><h2 id="onl-h">Play with friends</h2><span class="onl-status" id="onl-status"></span></div>
    ${ok ? '' : '<p class="note">Online tables run in the desktop app. Download it from the GitHub releases page.</p>'}
    <div class="onl-grid">
      <div class="ocard"><h3>You</h3>
        <div class="me-row">${avatarHTML(p.avatar, 'big')}<label class="fld">Display name<input id="pname" maxlength="18" value="${esc(p.name)}"></label></div>
        <div class="sws">${sw(AV_COLORS, p.avatar.c, 'col')}</div><div class="sws">${sw(AV_ICONS, p.avatar.i, 'ico')}</div>
      </div>
      <div class="ocard"><h3>Start a table</h3>
        <div class="row2"><label class="fld">Game<select id="cgame"><option value="bj">Blackjack</option><option value="uth">Ultimate Texas Hold’em</option></select></label>
        <label class="fld">Who can join<select id="cpub"><option value="0">Friends with the code</option><option value="1">Anyone (public)</option></select></label></div>
        <div class="row2"><label class="fld">Table limits<select id="clim">${limOpts('bj')}</select></label>
        <label class="fld">Bring to the table<input id="cbuy" type="number" min="1" step="1" value="${Math.min(Math.floor(wallet), 1000)}"></label></div>
        <button class="btn-g" id="ccreate"${ok ? '' : ' disabled'}>Open the table</button></div>
      <div class="ocard"><h3>Join with a code</h3>
        <div class="row2"><label class="fld">Join code<input id="jcode" maxlength="6" placeholder="K7M2QX" autocapitalize="characters" spellcheck="false"></label>
        <label class="fld">Bring to the table<input id="jbuy" type="number" min="1" step="1" value="${Math.min(Math.floor(wallet), 1000)}"></label></div>
        <button class="btn-g" id="jjoin"${ok ? '' : ' disabled'}>Join table</button>
        <h3 class="mt">Public tables <button class="linkbtn" id="lrefresh">Refresh</button></h3><div id="onl-list" class="tlist"></div></div>
    </div>
    <details class="adv"><summary>Server</summary><label class="fld">Server address<input id="srv" value="${esc(Net.server())}" spellcheck="false"></label><p class="note">Leave this as it is unless you run your own Altitude Casino server.</p><button class="btn-o" id="srvsave">Save</button></details>
  </section>`;
}
function renderOnline() {
  const st = $('#onl-status'); if (!st) return;
  const s = Net.conn ? Net.status : 'offline';
  const txt = { offline: 'Not connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', waking: 'Waking the casino server (up to a minute)…', online: 'Online' }[s] || s;
  st.textContent = Net.conn && Net.conn.fatal ? Net.conn.fatal : txt; st.className = 'onl-status ' + s;
  const list = $('#onl-list'); if (!list) return;
  if (s !== 'online') { list.innerHTML = '<p class="note">Public tables appear here once you are connected.</p>'; return; }
  list.innerHTML = Net.list.length ? Net.list.map(t => `<div class="trow"><div><b>${esc(t.name)}</b><span>${t.game === 'bj' ? 'Blackjack' : 'Ultimate Texas Hold’em'} · ${money(t.min)}–${money(t.max)} · ${t.seated}/${t.seats} seated</span></div><button class="btn-o" data-join="${esc(t.id)}"${t.seated >= t.seats ? ' disabled' : ''}>Join</button></div>`).join('')
    : '<p class="note">No public tables right now. Open one and your friends can find it here.</p>';
  list.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { const buy = +$('#jbuy').value; Net.join({ id: b.dataset.join, buyIn: buy }); });
}
function wireOnline(L) {
  const ok = DESKTOP || settings.server; if (!L.querySelector('.online')) return;
  const p = profile();
  const saveProfile = () => { store.set('profile', p); save(); if (Net.conn && Net.status === 'online') Net.conn.send({ t: 'profile', name: p.name, avatar: p.avatar }); };
  L.querySelector('#pname').onchange = e => { p.name = Host.cleanName(e.target.value); e.target.value = p.name; saveProfile(); };
  L.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { p.avatar.c = +b.dataset.col; saveProfile(); renderLobby(); });
  L.querySelectorAll('[data-ico]').forEach(b => b.onclick = () => { p.avatar.i = +b.dataset.ico; saveProfile(); renderLobby(); });
  const lim = L.querySelector('#clim'), gm = L.querySelector('#cgame');
  gm.onchange = () => { lim.innerHTML = LIMITS[gm.value].map(([a, b], i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${money(a)} – ${money(b)}</option>`).join(''); };
  L.querySelector('#ccreate').onclick = () => {
    const game = gm.value, li = +lim.value, [mn] = LIMITS[game][li], buy = +L.querySelector('#cbuy').value;
    if (!(buy >= mn * (game === 'uth' ? 2 : 1))) { toast(`Bring at least ${money(mn * (game === 'uth' ? 2 : 1))} to this table.`); return; }
    Net.create({ game, isPublic: L.querySelector('#cpub').value === '1', limitIdx: li, buyIn: buy, name: `${p.name}’s ${game === 'bj' ? 'Blackjack' : 'Hold’em'}` });
    toast(Net.status === 'online' ? 'Opening your table…' : 'Connecting to the casino server…', true);
  };
  L.querySelector('#jjoin').onclick = () => {
    const code = L.querySelector('#jcode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), buy = +L.querySelector('#jbuy').value;
    if (code.length !== 6) { toast('Join codes are 6 letters and numbers.'); return; }
    if (!(buy > 0)) { toast('Choose how many chips to bring.'); return; }
    Net.join({ code, buyIn: buy }); toast('Finding the table…', true);
  };
  L.querySelector('#jcode').addEventListener('keydown', e => e.stopPropagation());
  L.querySelector('#lrefresh').onclick = () => { Net.online().send({ t: 'list' }); };
  L.querySelector('#srvsave').onclick = () => { const v = L.querySelector('#srv').value.trim(); settings.server = v && v !== DEFAULT_SERVER ? v : ''; save(); if (Net.conn) { Net.conn.close(); Net.conn = null; } Net.online(); toast('Server saved.', true); };
  if (ok) Net.online();
  renderOnline();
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
        <div class="cta"><button class="btn-g" data-play="bj">Play solo</button><button class="btn-o" data-odds="bj">Rules &amp; odds</button></div></div></article>
      <article class="game">${lobbyArt('uth')}<div class="body"><h2>Ultimate Texas Hold’em</h2><p>Heads-up poker against the dealer with Ante, Blind, Play and Trips, dealt from a fresh shuffler deck every hand.</p>
        <ul class="facts"><li>${money(ru.min)}–${money(ru.max)}</li><li>Raise 4× pre-flop</li><li>Trips ${E.TRIPS_TABLES[ru.trips].name}</li><li>House edge 2.19% of Ante</li></ul>
        <div class="cta"><button class="btn-g" data-play="uth">Play solo</button><button class="btn-o" data-odds="uth">Rules &amp; odds</button></div></div></article>
    </div>
    ${onlineHTML()}
    <div class="lobstats">
      <div><b>${bj.rounds.toLocaleString()}</b><span>Blackjack rounds</span></div><div><b class="${sgn(bj.net)}">${signed(bj.net)}</b><span>Blackjack result</span></div>
      <div><b>${ut.hands.toLocaleString()}</b><span>Hold’em hands</span></div><div><b class="${sgn(ut.net)}">${signed(ut.net)}</b><span>Hold’em result</span></div></div>
    <div class="soon"><span>Coming to the floor next:</span><i>Roulette</i><i>Craps</i><i>Baccarat</i><i>Three Card Poker</i></div>
    <p class="foot">${DESKTOP && APP.version ? `Altitude Casino ${APP.version} · <button class="linkbtn" id="lcheck">Check for updates</button><br>` : ''}${DESKTOP ? 'Keyboard: F11 full screen · Esc closes panels · each table lists its own shortcuts under Rules &amp; odds. Progress saves automatically. ' : ''}For entertainment and practice. No real money is wagered, and nothing can be won. If gambling stops being fun in real life, the National Problem Gambling Helpline is 1-800-522-4700 (call or text, US).</p></div>`;
  L.querySelector('#cashier').onclick = openCashier; L.querySelector('#lstats').onclick = () => openStats('bj');
  if (DESKTOP) { L.querySelector('#lfull').onclick = toggleFull; L.querySelector('#lquit').onclick = quitApp; const c = L.querySelector('#lcheck'); if (c) c.onclick = () => Upd.check(true); Upd.render(); }
  L.querySelectorAll('[data-play]').forEach(b => b.onclick = () => Net.playSolo(b.dataset.play));
  wireOnline(L);
  L.querySelectorAll('[data-odds]').forEach(b => b.onclick = () => b.dataset.odds === 'bj' ? openModal('Blackjack — rules & odds', bjOddsTabs(settings.bj)) : openModal("Ultimate Texas Hold'em — rules & odds", uthOddsTabs(settings.uth)));
}
function showLobby() {
  $('#lobby').classList.remove('hidden'); renderLobby(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
  if (Net.after) { const f = Net.after; Net.after = null; f(); }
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
  if (S.game) { toast('Leave the table first: your chips go back to your wallet.'); return; }
  save(); pushSave(true);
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
window.__casino = { S, get game() { return S.game; }, stats: () => stats, Net };
{ const es = escrow(); if (es && es.where === 'solo') { creditWallet(es.amount); setEscrow(0); } }
const start = location.hash === '#blackjack' ? 'bj' : location.hash === '#holdem' ? 'uth' : null;
showLobby(); if (start) Net.playSolo(start);
}
