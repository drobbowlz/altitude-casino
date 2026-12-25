{
'use strict';
const E = window.Engine, Host = window.Host;
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const pos = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; return el; };
const money = n => { if (n >= 1e12) return 'No limit'; n = Math.round(n * 100) / 100; const neg = n < 0; n = Math.abs(n);
  const s = n % 1 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toLocaleString('en-US');
  return (neg ? '−$' : '$') + s; };
const pct = (x, d = 2) => (x * 100).toFixed(d) + '%';
const CW = 98, CH = 138; // cards drawn bigger since 1.15 (they were 84 × 118)

/* ---------- persistence ---------- */
const DESKTOP = !!window.__DESKTOP;
const TEST = !DESKTOP && !!window.__TEST; // a separate test build: its own saves, and "online" tables run inside the page (no casino server)
const PFX = TEST ? 'altcasino-test.' : 'altcasino.';
if (matchMedia('(pointer: coarse)').matches) document.documentElement.classList.add('touch'); // fingers: bigger tap areas on the felt
const WEB = !DESKTOP && !!window.__WEB && /^https?:$/.test(location.protocol); // the phone and browser version, served by the casino server
// Ask the browser to keep this site's saves even when the phone runs low on space (Chrome and Firefox honour it;
// on an iPhone, adding the casino to the home screen does the same).
if (WEB && navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {});
const SAVE = DESKTOP && window.__SAVE && typeof window.__SAVE === 'object' ? window.__SAVE : {};
let saveTimer = null;
function pushSave(now) {
  clearTimeout(saveTimer);
  const send = () => { const body = JSON.stringify(SAVE); if (now && navigator.sendBeacon) navigator.sendBeacon('/api/save', new Blob([body], { type: 'application/json' })); else fetch('/api/save', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {}); };
  if (now) send(); else saveTimer = setTimeout(send, 350);
}
const raw = DESKTOP ? {
  get(k, d) { return k in SAVE ? SAVE[k] : d; },
  set(k, v) { SAVE[k] = JSON.parse(JSON.stringify(v)); pushSave(false); },
  del(k) { if (k in SAVE) { delete SAVE[k]; pushSave(false); } },
  keys() { return Object.keys(SAVE); },
} : {
  get(k, d) { try { const v = localStorage.getItem(PFX + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) { /* storage blocked: session only */ } },
  del(k) { try { localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ } },
  keys() { try { return Object.keys(localStorage).filter(k => k.startsWith(PFX)).map(k => k.slice(PFX.length)); } catch (e) { return []; } },
};
// Saves: each save has its own cash, chips, stats and player profile. Settings (sound, speed, table rules) are shared.
const SCOPED = ['wallet', 'chips', 'econ', 'stats', 'profile', 'escrow', 'chip', 'friends'];
let SLOT = null;
const skey = k => SLOT && SCOPED.includes(k) ? `s.${SLOT}.${k}` : k;
const store = { get: (k, d) => raw.get(skey(k), d), set: (k, v) => raw.set(skey(k), v), del: k => raw.del(skey(k)) };
let saves = raw.get('saves', null);
(() => { // before 1.4 there was one unnamed save; it becomes the first named save
  if (saves) { SLOT = saves.active; return; }
  saves = { active: null, list: [] };
  if (['wallet', 'chips', 'stats', 'profile'].some(k => raw.get(k, undefined) !== undefined)) {
    const id = 'a' + Date.now().toString(36), p = raw.get('profile', null) || {};
    saves.list.push({ id, name: p.name || 'Player', avatar: p.avatar || { c: 0, i: 8 }, created: Date.now(), migrated: true });
    for (const k of SCOPED) { const v = raw.get(k, undefined); if (v !== undefined) { raw.set(`s.${id}.${k}`, v); raw.del(k); } }
    const sx = raw.get('xp', undefined); raw.del('xp'); raw.set(`s.${id}.econ`, Object.assign(raw.get(`s.${id}.econ`, {}) || {}, { season: 118, welcomed: true, xp: sx !== undefined ? +sx || 0 : E.xpToReach(E.LEVEL_MAX) }));
    saves.active = SLOT = id;
  }
  raw.set('saves', saves);
})();
// The playtest website keeps its Test tools for Danny only: opening it once as …/#tools=<code> turns them on in that
// browser, …/#tools=off turns them off. Only the code's SHA-256 fingerprint is in the page.
const TOOLS_HASH = '6c0362fdeb5c28fd9d832035860bcd6055be0dfd61cddfb4103164b37d54feba';
let toolsOn = TEST || (WEB && !!window.__PLAYTEST && raw.get('tools', false) === true);
function addTestBtn() { if (!toolsOn || $('#testbtn')) return; const t = h('button', 'testbtn', TEST ? 'TEST BUILD · tools' : 'Test tools'); t.id = 'testbtn'; t.onclick = openTestTools; document.body.appendChild(t); }
function toolsLink() {
  if (!(WEB && window.__PLAYTEST && /[#&]tools=/.test(location.hash))) return;
  const code = decodeURIComponent(location.hash.match(/[#&]tools=([^&]*)/)[1]); history.replaceState(null, '', location.pathname + location.search);
  if (code === 'off') { raw.del('tools'); toolsOn = false; setTimeout(() => { const b = $('#testbtn'); if (b) b.remove(); }, 0); }
  else if (crypto.subtle) crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)).then(d => {
    if ([...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('') !== TOOLS_HASH) return;
    raw.set('tools', true); toolsOn = true; addTestBtn(); toast('Test tools are on in this browser.', true); });
}
toolsLink(); addEventListener('hashchange', toolsLink); // the link also works pasted into a tab that already has the casino open
const settings = Object.assign({ sound: true, volume: 0.6, speed: 1, coach: false, count: false, fourColor: false }, raw.get('settings', {}));
settings.bj = Object.assign({}, E.BJ_DEFAULT, settings.bj || {});
settings.uth = Object.assign({}, E.UTH_DEFAULT, settings.uth || {});

/* ---------- money: cash in your wallet, chips in your rack ---------- */
// Chips are counted by denomination. 0.5 is the half-dollar coin dealers use for 3-to-2 payouts on odd bets.
const DEN = [10000000, 5000000, 1000000, 500000, 100000, 25000, 5000, 1000, 500, 100, 25, 5, 1, 0.5];
const chipLabel = v => v >= 1e6 ? v / 1e6 + 'M' : v >= 1000 ? v / 1000 + 'K' : String(v);
const m2 = n => Math.round(n * 100) / 100;
const chipsTotal = c => m2(DEN.reduce((s, d) => s + d * (c[d] || 0), 0));
const chipCount = c => DEN.reduce((s, d) => s + (c[d] || 0), 0);
function colorUp(amount) { const c = {}; let a = m2(amount); for (const d of DEN) { const n = Math.floor((a + 1e-9) / d); if (n) { c[d] = n; a = m2(a - n * d); } } return c; }
function addChips(c, add) { for (const d in add) if (add[d]) c[d] = (c[d] || 0) + add[d]; return c; }
function cleanChips(c) { const o = {}; for (const d of DEN) if (c[d] > 0) o[d] = Math.floor(c[d]); return o; }
// How a dealer or the cage sells chips for a table: a stack of the table's betting chips, some smaller ones
// for odd amounts, and the rest in bigger chips. ($15 table: mostly green $25s with reds; $100 table: blacks with greens.)
function tableMix(amount, min) {
  amount = m2(amount); const out = {}; let a = amount;
  if (amount <= 100) { const ds = min >= 25 ? [25, 5, 1] : [5, 1]; for (const d of ds) { const n = Math.floor((a + 1e-9) / d); if (n) { out[d] = n; a = m2(a - n * d); } } if (a > 0) addChips(out, colorUp(a)); return out; } // a small buy-in comes back in betting chips
  const tiers = min >= 500000 ? [[100000, 0.1], [1000000, 0.6]] : min >= 10000 ? [[5000, 0.1], [min >= 100000 ? 100000 : 25000, 0.6]] : min >= 1000 ? [[500, 0.1], [1000, 0.6]] : min >= 100 ? [[25, 0.12], [100, 0.6]] : min >= 25 ? [[5, 0.06], [25, 0.55], [100, 1]] : min >= 10 ? [[1, 0.01], [5, 0.12], [25, 0.55]] : [[1, 0.03], [5, 0.3], [25, 0.5]];
  for (const [d, share] of tiers) { let n = Math.floor(Math.min(a, amount * share) / d); if (d === 1) n = Math.min(n, min >= 10 ? 5 : 10); if (n) { out[d] = (out[d] || 0) + n; a = m2(a - n * d); } }
  const cap = Math.max(100, min * 40);
  for (const d of DEN) { if (d > cap) continue; const n = Math.floor((a + 1e-9) / d); if (n) { out[d] = (out[d] || 0) + n; a = m2(a - n * d); } }
  return out;
}
// Take an amount out of a set of chips, breaking a bigger chip for change when needed. Mutates c.
function takeChips(c, amount) { // returns { taken: the chips that went out, broke: a chip the dealer changed }
  let a = m2(amount); if (chipsTotal(c) + 1e-9 < a) return null; const taken = {};
  for (const d of DEN) while (a >= d - 1e-9 && (c[d] || 0) > 0) { c[d]--; taken[d] = (taken[d] || 0) + 1; a = m2(a - d); }
  if (a > 1e-9) {
    const big = DEN.slice().reverse().find(d => d > a && (c[d] || 0) > 0); if (!big) return null;
    c[big]--; addChips(c, colorUp(m2(big - a))); addChips(taken, colorUp(a)); return { broke: big, taken };
  }
  return { taken };
}
// A set of chips as a list, biggest first (coins as 'c0.5'), for drawing a stack exactly as it was bet.
function compList(c) { const out = []; for (const d of DEN) for (let i = 0; i < (c[d] || 0); i++) out.push(d === 0.5 ? 'c0.5' : d); return out; }
// Pay an amount "color for color": in the same kind of chips as the bet. $10 in $1 chips wins $1 chips;
// a 3 to 2 blackjack on two $5s is paid with three $5s. Odd amounts the bet's chips can't make come in smaller chips.
function inKind(comp, amount) {
  let left = m2(amount); const out = {}, tot = comp ? chipsTotal(comp) : 0;
  if (!(left > 0)) return out; if (!tot) return colorUp(left);
  const r = left / tot;
  for (const d of DEN) { const n = comp[d] || 0; if (!n) continue; const k = Math.min(Math.floor(n * r + 1e-9), Math.floor((left + 1e-9) / d)); if (k) { out[d] = (out[d] || 0) + k; left = m2(left - k * d); } }
  for (const d of DEN) { if (!comp[d]) continue; const k = Math.floor((left + 1e-9) / d); if (k) { out[d] = (out[d] || 0) + k; left = m2(left - k * d); } }
  if (left > 0.004) addChips(out, colorUp(left));
  return out;
}
const mergeChips = (...cs) => { const o = {}; for (const c of cs) if (c) addChips(o, c); return o; };
const sameTotal = (c, a) => c && Math.abs(chipsTotal(c) - a) < 0.01;
// Break one bigger chip so a denomination is available: five of them plus the rest colored up.
function breakFor(c, d) {
  const big = DEN.slice().reverse().find(x => x > d && (c[x] || 0) > 0); if (!big) return null;
  c[big]--; const k = Math.min(5, Math.round(big / d)); c[d] = (c[d] || 0) + k; addChips(c, colorUp(m2(big - k * d))); return { big, k };
}
const chipName = d => d === 0.5 ? '50¢' : '$' + chipLabel(d);

let wallet, chips, econ, stats;
function freshStats() {
  return {
    bj: { rounds: 0, hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, bj: 0, bust: 0, dbl: 0, split: 0, sur: 0, ins: 0, dealerBust: 0, coachN: 0, coachOK: 0, best: 0, worst: 0, expLoss: 0 },
    uth: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, fold: 0, noQual: 0, cats: Array(10).fill(0), tripsWon: 0, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0, bestHand: -1 },
    rou: { spins: 0, wagered: 0, net: 0, wins: 0, best: 0, worst: 0, expLoss: 0, bigWin: 0, straight: 0, red: 0, black: 0, green: 0, hits: Array(38).fill(0) },
    bac: { hands: 0, wagered: 0, net: 0, wins: 0, best: 0, worst: 0, expLoss: 0, player: 0, banker: 0, tie: 0, naturals: 0, pairs: 0, d7: 0, p8: 0 },
    djw: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, fold: 0, cats: Array(12).fill(0), tripsWon: 0, badWon: 0, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0, bestHand: -1 },
    tcp: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, fold: 0, noQual: 0, cats: Array(6).fill(0), ppWon: 0, sixWon: 0, bonusWon: 0, best: 0, worst: 0, tripsWon: 0, badWon: 0, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0, bestHand: -1 },
    pgp: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, acePush: 0, cats: Array(11).fill(0), side: {}, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0 },
    smt: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, cashed: 0, summits: 0, camps: Array(6).fill(0), bestX: 0, side: {}, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0 },
    hcf: { hands: 0, wagered: 0, net: 0, win: 0, lose: 0, push: 0, fold: 0, noQual: 0, cats: Array(8).fill(0), flushWon: 0, sfWon: 0, best: 0, worst: 0, coachN: 0, coachOK: 0, expLoss: 0, bestHand: -1 },
    craps: { rolls: 0, wagered: 0, net: 0, wins: 0, best: 0, worst: 0, expLoss: 0, sevens: 0, points: 0, longest: 0, fire: 0, totals: Array(13).fill(0) },
    history: [],
  };
}
function loadSlot() {
  econ = Object.assign({ v: 2, comps: 0, lastDaily: 0, lastComeback: 0 }, store.get('econ', {}));
  wallet = store.get('wallet', START_CASH); chips = cleanChips(store.get('chips', {}));
  if (econ.v < 2) { econ.v = 2; econ.migrated = true; } // before 1.3 the wallet held chips; it now counts as cash
  if (SLOT && econ.season !== 118) { // 1.18: every save starts over at level 1 with the starting cash (name, avatar and settings stay)
    econ = { v: 2, season: 118, comps: 0, lastDaily: 0, lastComeback: 0, debt: 0, savings: 0, xp: 0, bank: [], card: { tier: 0 }, fresh: true };
    wallet = START_CASH; chips = {}; store.set('stats', freshStats()); store.del('escrow'); raw.del('abandon'); store.set('wallet', wallet); store.set('chips', {}); store.set('econ', econ);
    if (econ.slots) delete econ.slots;
  }
  if (econ.debt == null && SLOT) econ.debt = 0; // 1.18: nothing is owed until you use the Altitude Card
  const s = store.get('stats', null), f = freshStats();
  stats = !s ? f : { bj: Object.assign(f.bj, s.bj), uth: Object.assign(f.uth, s.uth), rou: Object.assign(f.rou, s.rou), bac: Object.assign(f.bac, s.bac), tcp: Object.assign(f.tcp, s.tcp), djw: Object.assign(f.djw, s.djw), hcf: Object.assign(f.hcf, s.hcf), pgp: Object.assign(f.pgp, s.pgp), smt: Object.assign(f.smt, s.smt), craps: Object.assign(f.craps, s.craps), slots: s.slots, poker: s.poker, history: s.history || [] };
}
function save() { raw.set('settings', settings); if (!SLOT) return; store.set('wallet', m2(wallet)); store.set('chips', cleanChips(chips)); store.set('econ', econ); store.set('stats', stats); }
const sleep = ms => new Promise(r => setTimeout(r, ms * settings.speed));
const UTH_EDGE = 0.02185; // per unit Ante, optimal strategy (Wizard of Odds)
// Comps: $1 for every $100 you bet, but never more than 70% of what the house expects to win on it, so the cheapest
// bets (craps odds, Banker, basic-strategy blackjack) earn less and comps can't be farmed into a profit.
const COMP_PER_BET = 0.01, COMP_CAP = 0.7;
const START_CASH = E.PROG.start; // every save starts with $1,000
// Allowance (every hour) and comeback cash (every 5 minutes, when you're down to under $5) grow with your level
const ALLOW = () => E.allowance(Prog.level(), Prog.pr());
const allowWait = () => Math.max(0, (econ.lastDaily || 0) + E.PROG.allowanceMs - Date.now());
const backWait = () => Math.max(0, (econ.lastComeback || 0) + E.PROG.comebackMs - Date.now());
const waitTxt = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? '1 hour' : m <= 1 ? 'under a minute' : `${m} min`; };
const START_CHOICES = [START_CASH];
loadSlot();

/* =====================================================================
   Progression (1.18): XP from profit, 100 levels, unlocks, and the Altitude Card. The numbers live in E.PROG.
   Table and poker XP comes from the referee (host.js, an 'xp' event with a round id, credited once); slots work out
   their own, because a machine has no table.
   ===================================================================== */
const PROG = E.PROG, BANDS = ['normal', 'high', 'mega', 'pres'];
const Prog = {
  info: () => E.levelInfo(SLOT ? econ.xp || 0 : 0),
  level: () => E.levelInfo(SLOT ? econ.xp || 0 : 0).level,
  bandOf(lv) { let i = 0; PROG.tiers.forEach((t, k) => { if (lv >= t.level) i = k; }); return BANDS[i]; },
  pr: () => SLOT ? econ.pr | 0 : 0, // times prestiged (2.8)
  keys: () => SLOT ? E.cleanKeys(econ.keys, econ.pr) : [],
  lock(game, variant, tier) { return E.lockOf(this.level(), game, variant, tier, this.keys()); },
  boosted(xp) { return Math.round(xp * E.prXp(this.pr())); }, // a prestige makes every win worth more XP
  award(e) { // an 'xp' event from a table: count it once
    if (!e || !SLOT) return; const a = e.awards && e.awards[profile().pid]; if (!a || !(a.xp > 0)) return;
    const ids = econ.xpIds || (econ.xpIds = []); if (ids.includes(e.id)) return; ids.push(e.id); if (ids.length > 400) ids.splice(0, ids.length - 400);
    this.add(a.xp, { game: e.game, id: e.id, profit: a.profit, tier: e.tier });
  },
  add(xp, info) {
    if (!(xp > 0) || !SLOT) return; const before = this.level(), pr = this.pr(); if (!info.bonus) xp = this.boosted(xp);
    econ.xp = (econ.xp || 0) + xp; if (!info.bonus) { econ.wins = (econ.wins || 0) + 1; econ.bigWin = Math.max(econ.bigWin || 0, info.profit || 0); }
    Chal.bump('xp', xp); if (!info.bonus && info.profit > 0) { Chal.bump('any.won', 1); Chal.bump('profit', info.profit); if (info.tier != null) Chal.bump('tier.win', 1, info.tier);
      if (info.game === 'poker') { Rw.played('poker'); Chal.bump('poker.won', 1); } if (info.game) { const W = econ.wonN || (econ.wonN = {}); W[info.game] = (W[info.game] || 0) + 1; } }
    (econ.xplog || (econ.xplog = [])).unshift(Object.assign({ at: Date.now(), xp }, info)); if (econ.xplog.length > 200) econ.xplog.length = 200;
    save(); const after = this.level(); renderXP();
    if (after > before) { this.sendLvl(); Card.checkUpgrade(true); let cash = 0; for (let l = before + 1; l <= after; l++) { LevelUp.q.push(l); cash += E.levelCash(l, pr); } creditWallet(cash); // every level pays
      const T = Ach.T(); T.c['climb.lv'] = (T.c['climb.lv'] || 0) + after - before; Ach.check(); save(); LevelUp.next(); }
  },
  set(xp) { econ.xp = Math.max(0, Math.round(xp)); save(); Card.checkUpgrade(true); this.sendLvl(); renderXP(); },
  sendLvl() { if (!SLOT) return; const p = profile(), m = { t: 'profile', name: p.name, avatar: p.avatar, lvl: this.level(), pr: this.pr(), keys: this.keys(), cos: Cos.mine(), card: Rw.card() }; for (const c of new Set([Net.conn, Net.view && Net.view.conn])) if (c && !c.closed) try { c.send(m); } catch (e) { /* closed */ } },
};
// The level badge: a rendered medallion per stakes band, the number on top.
// Once you've prestiged it is your rank's own badge instead (pr = times prestiged).
const lvBadge = (lv, cls = '', pr = 0) => { lv = lv || 1; const b = Prog.bandOf(lv); return pr ? `<span class="lvb pr ${cls}" style="--m:url(${prArt('rkb', pr)});--rl:${E.prRank(pr).l}" title="${lvText(lv, pr)}"><b>${lv}</b></span>` : `<span class="lvb b-${b} ${cls}" style="--m:url(${ART['medal-' + b]})" title="Level ${lv}"><b>${lv}</b></span>`; };
function xpPill() {
  const I = Prog.info(), pct = I.max ? 100 : Math.floor(I.into / I.need * 100);
  return `<span class="xppill" title="${I.max ? 'Top level' : `${I.into.toLocaleString('en-US')} / ${I.need.toLocaleString('en-US')} XP to level ${I.level + 1}`}">${lvBadge(I.level, '', Prog.pr())}<i class="xpb"><i style="width:${pct}%"></i></i></span>`;
}
function renderXP() { for (const el of document.querySelectorAll('.xppill')) el.outerHTML = xpPill(); const lc = $('#llvl'); if (lc && lc.classList.contains('sm-climb')) return renderLobbyIfOpen(); if (lc) lc.outerHTML = lvlChipHTML(); wireLvlChip(); }
function lvlChipHTML() {
  const I = Prog.info(), pct = I.max ? 100 : Math.floor(I.into / I.need * 100);
  return `<button class="lvlchip" id="llvl" title="Your level and unlocks">${lvBadge(I.level, 'big', Prog.pr())}<span><b>${lvText(I.level, Prog.pr())}</b><i class="xpb"><i style="width:${pct}%"></i></i><small>${I.max ? 'Top level' : `${I.into.toLocaleString('en-US')} / ${I.need.toLocaleString('en-US')} XP`}</small></span></button>`;
}
function wireLvlChip() { const b = $('#llvl'); if (b) b.onclick = () => b.classList.contains('mh-w') ? (Prestige.can() ? openPrestige() : openUnlocks()) : openProfile(); }
// "+125 XP" rising from the middle of the table when a winning round settles
function xpFloat(xp) {
  const el = h('div', 'xpfloat', `<b>+${xp.toLocaleString('en-US')}</b> XP`); document.body.appendChild(el); Snd.tone && Snd.tone(880, .08, .05);
  setTimeout(() => el.remove(), 1900);
}
// Level up: a banner per level, with what it opens
// XP and achievements are counted when the table reaches them in its playback (after the win is shown), never on arrival.
function creditRewards(evs) { for (const e of evs) { if (e && e.t === 'xp') Prog.award(e); if (e && e.t === 'ach') Ach.onEvent(e); } }
const LevelUp = {
  q: [], busy: false,
  held() { const v = Net.view; return !!(v && !v.dead && (v.pumping || (v.q && v.q.length) || v.busy)); },
  next() {
    if (this.busy || !this.q.length) return; if (this.held()) { clearTimeout(this._t); this._t = setTimeout(() => this.next(), 250); return; } this.busy = true; const pr = Prog.pr(), lvs = this.q.splice(0), lv = lvs[lvs.length - 1]; // several levels at once: one banner
    const opens = lvs.flatMap(l => E.unlocksAt(l).filter(o => !keyOpen(o))), set = lvs.flatMap(l => E.cosAt(l, pr));
    const ms = lvs.filter(l => E.MILESTONES[l] && !(econ.msPaid || []).includes(l));
    if (ms.length && !this._ms) { this._ms = true; ms.slice(0, -1).forEach(l => { (econ.msPaid = econ.msPaid || []).push(l); creditWallet(E.milestoneCash(l, pr)); });
      milestone(ms[ms.length - 1]).then(() => { this._ms = false; this.busy = false; this.q.unshift(...lvs); this._skipMs = true; this.next(); }); return; }
    this._skipMs = false; const cash = lvs.reduce((t, l) => t + E.levelCash(l, pr), 0), nx = Prestige.next(pr, lv), top = lv >= E.LEVEL_MAX, R = E.prRank(pr);
    const el = h('div', 'lvup' + (R ? ' rk' : '')); if (R) el.style.cssText = `--c:${R.c};--l:${R.l}`; el.innerHTML = `<div class="lvin">${lvBadge(lv, 'huge', pr)}<span class="eyebrow">${pr ? `Prestige ${pr} · level up` : 'Level up'}</span><h2>Level ${lv}</h2><div class="lvcash"><small>${lvs.length > 1 ? `${lvs.length} levels` : 'Level reward'}</small><b>+${money(cash)}</b></div>
      ${set.length ? `<div class="lvset">${set.slice(0, 4).map(c => { const it = E.cosItem(c.type, c.id); return `<div class="lvs r-${rarK(it)}"><span>${rwPreview(c.type, it, true)}</span><small>New ${E.COS_TYPES[c.type].toLowerCase().replace(/s$/, '')}</small><b>${esc(c.name)}</b></div>`; }).join('')}</div>` : ''}${opens.length ? `<ul>${opens.map(o => `<li>${unlockName(o)}</li>`).join('')}</ul>` : ''}
      ${top ? `<p class="lvnx">You can prestige now.</p>` : nx ? `<p class="lvnx">Next in your ${esc(R.name)} set: ${PR_KIND[nx.k].toLowerCase()} at level ${nx.l}</p>` : ''}<button class="btn-g" id="lvok">${top ? 'See your next rank' : opens.length || set.length ? 'Nice' : 'Continue'}</button></div>`;
    document.body.appendChild(el); Snd.win && Snd.win(); const done = go => { if (!el.isConnected) return; el.remove(); this.busy = false; this.next(); renderLobbyIfOpen(); if (go && top && !S.game) openPrestige(0); };
    el.querySelector('#lvok').onclick = () => done(true); setTimeout(() => done(), opens.length || set.length || top ? 9000 : 3500);
  },
};
// a lock you opened with a prestige key isn't news when you climb past it again
const keyOpen = o => { const K = Prog.keys(); return o.kind === 'game' ? K.includes(o.game === 'bj' ? 'bj:' + (o.variant || 'std') : o.game === 'slot' ? 'slot:' + o.variant : o.game) : o.kind === 'tier' ? K.includes('tier:' + o.tier) : o.kind === 'poker' ? !E.lockOf(1, 'poker', '', o.table, K) : false; };
function unlockName(o) {
  if (o.kind === 'cos') return `New ${E.COS_TYPES[o.type].toLowerCase().replace(/s$/, '')}: <b>${esc(o.name)}</b>`;
  if (o.kind === 'tier') return `<b>${PROG.tiers[o.tier].name}</b> tables (${money(PROG.tiers[o.tier].min)} minimum, ${PROG.tiers[o.tier].mult}× XP)`;
  if (o.kind === 'poker') { const T = Poker.PK_TIERS[o.table]; return `Poker: <b>$${T.sb.toLocaleString('en-US')}/$${T.bb.toLocaleString('en-US')}</b>`; }
  if (o.kind === 'card') return `The <b>${PROG.card.cards[o.card].name} card</b> (credit line ${money(PROG.card.cards[o.card].line)}), once your balance is under half your line`;
  if (o.game === 'bj') return `<b>${E.BJ_VARIANTS[o.variant].name}</b>`;
  if (o.game === 'slot') return `Slots: <b>${E.SLOT_MACHINES[o.variant].name}</b>`;
  return `<b>${({ uth: 'Ultimate Texas Hold’em', bac: 'Baccarat', craps: 'Craps', tcp: 'Three Card Poker', djw: 'Deuces &amp; Joker Wild', hcf: 'High Card Flush', pgp: 'Pai Gow Poker', smt: 'Summit Stud', rou: 'Roulette', poker: 'Texas Hold’em poker' })[o.game] || o.game}</b>`;
}

/* ---------- Achievements (2.0): tallies from the referee's facts, banners, the Achievements screen ---------- */
const ACH_STEP = ['Bronze', 'Silver', 'Gold', 'Platinum'];
const Ach = {
  q: [], busy: false,
  T() { const T = econ.ach || (econ.ach = {}); for (const k of ['c', 'mx', 'sk', 'set', 'got', 'claim', 'at']) T[k] = T[k] || {}; T.pts = T.pts || 0; T.pins = T.pins || []; T.ids = T.ids || []; return T; },
  onEvent(e) { // facts for one settled round, counted once per round id
    if (!e || !SLOT) return; const f = e.facts && e.facts[profile().pid]; if (!f) return; const T = this.T(); if (T.ids.includes(e.id)) return;
    T.ids.push(e.id); if (T.ids.length > 300) T.ids.splice(0, T.ids.length - 300);
    for (const k in f.c || {}) T.c[k] = (T.c[k] || 0) + f.c[k];
    for (const k in f.mx || {}) T.mx[k] = Math.max(T.mx[k] || 0, f.mx[k]);
    for (const k in f.st || {}) { const x = T.sk[k] || { cur: 0, best: 0 }; x.cur = f.st[k] ? x.cur + 1 : 0; x.best = Math.max(x.best, x.cur); T.sk[k] = x; }
    for (const k in f.set || {}) T.set[k] = [...new Set((T.set[k] || []).concat(f.set[k]))];
    if (f.hot != null && f.hot === Promos.hotNumber()) T.c['rou.hot'] = (T.c['rou.hot'] || 0) + 1;
    const k0 = Object.keys(Object.assign({}, f.c, f.mx, f.st))[0]; if (k0) Rw.played(k0.split('.')[0]); for (const k in f.c || {}) Chal.bump(k, f.c[k]);
    this.check(); save();
  },
  slot(m, res, jps) { // one spin of a slot machine: no referee here, the page counts it
    if (!SLOT) return; const T = this.T(), up = (k, n) => { if (n) T.c[k] = (T.c[k] || 0) + n; }; up('slot.spins', 1); up('slot.jp', jps); if (res.hs || res.fg || res.burst || res.trail || res.match || res.wheel || res.herd || res.thunder || res.check || res.field || (res.build && res.build.length)) up('slot.bonus', 1); T.mx['slot.best'] = Math.max(T.mx['slot.best'] || 0, Math.floor(res.mult)); if (!(T.set['slot.machines'] || []).includes(m)) T.set['slot.machines'] = (T.set['slot.machines'] || []).concat(m); this.check();
  },
  check(quiet) { const T = this.T(), lv = Prog.level();
    for (const a of E.ACH) { const p = E.achProgress(a, T), had = T.got[a.id] != null ? T.got[a.id] : -1;
      if (p.step > had) { let pts = 0; const at = T.at[a.id] || (T.at[a.id] = []); for (let s = had + 1; s <= p.step; s++) { pts += E.achPts(a, s); if (at[s] == null) at[s] = lv; }
        T.pts += pts; T.got[a.id] = p.step; if (!quiet) this.q.push({ a, step: p.step, pts }); } }
    Cos.scan(quiet); achBadges();
  },
  // Rewards (Dec 5): every step you've reached pays XP and cash when you claim it, at the level you had when you reached it
  reward(a, step) { const T = this.T(), at = T.at[a.id] || []; return E.achReward(a, step, at[step] != null ? at[step] : Prog.level(), Prog.pr()); },
  open(id) { const T = this.T(), a = E.ACH.find(x => x.id === id); if (!a) return []; const got = T.got[id] != null ? T.got[id] : -1, done = T.claim[id] != null ? T.claim[id] : -1, out = [];
    for (let s = done + 1; s <= got; s++) out.push({ a, step: s }); return out; },
  unclaimed() { return E.ACH.flatMap(a => this.open(a.id)); },
  total(list) { return (list || this.unclaimed()).reduce((t, { a, step }) => { const r = this.reward(a, step); t.xp += r.xp; t.cash += r.cash; return t; }, { xp: 0, cash: 0 }); },
  claim(id) { // id = one achievement, or nothing for every reward waiting
    const T = this.T(), list = id ? this.open(id) : this.unclaimed(); if (!list.length) return null; const tot = this.total(list);
    for (const { a, step } of list) T.claim[a.id] = Math.max(T.claim[a.id] != null ? T.claim[a.id] : -1, step);
    if (tot.cash > 0) creditWallet(tot.cash); if (tot.xp > 0) Prog.add(tot.xp, { game: 'ach', bonus: true }); save(); achBadges(); renderLobbyIfOpen();
    toast(`Claimed ${list.length > 1 ? list.length + ' rewards' : 'a reward'}: +${money(tot.cash)} and +${tot.xp.toLocaleString('en-US')} XP`, true); Snd.tone && Snd.tone(1568, .14, .06);
    return tot; },
  medal(a, step) { return a.cat + '-' + (a.steps.length === 1 ? (step >= 0 ? 'feat' : 'locked') : step >= 0 ? ['bronze', 'silver', 'gold', 'platinum'][step] : 'locked'); },
  stepName(a, step) { return a.steps.length === 1 ? 'Feat' : ACH_STEP[step]; },
  // the gold banner, one at a time, when the table reaches the round that earned it
  show() {
    if (this.busy || !this.q.length) return; this.busy = true; const { a, step, pts } = this.q.shift(), rw = this.reward(a, step);
    const el = h('div', 'achban'); el.innerHTML = `<img src="${ART['ach-' + this.medal(a, step)]}" alt=""><div><span class="eyebrow">Achievement · ${this.stepName(a, step)}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small><span class="achrw"><i>+${pts || E.achPts(a, step)} points</i><i class="c">${money(rw.cash)}</i><i class="x">+${rw.xp.toLocaleString('en-US')} XP</i><i class="cl">Tap to claim</i></span></div>`;
    document.body.appendChild(el); Snd.tone && Snd.tone(1318, .12, .06); setTimeout(() => Snd.tone && Snd.tone(1760, .16, .06), 120);
    el.onclick = () => { el.remove(); Ach.claim(a.id); }; // tap to claim it there and then
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); this.busy = false; this.show(); }, 400); }, 4200);
  },
  pin(id) { const T = this.T(), i = T.pins.indexOf(id); if (i >= 0) T.pins.splice(i, 1); else { if (T.pins.length >= 3) T.pins.shift(); T.pins.push(id); } save(); },
};
// Cosmetics you've earned (roadmap phase 3): worked out from your level and achievements, so nothing can be lost.
// What you wear lives in your profile (profile().cos) and goes with you to every table, where other players see it.
const Cos = {
  own() { const T = Ach.T(), L = econ.login || {}, C = econ.ch || {}; return { level: Prog.level(), pr: Prog.pr(), got: T.got, pts: T.pts, streak: L.best || 0, dch: C.dD || 0, wch: C.wD || 0, big: econ.bigWin || 0, wins: econ.wins || 0, games: Object.keys(econ.playedN || {}).length }; },
  has(type, id) { return E.cosOwned(E.cosItem(type, id), this.own()); },
  mine() { const p = store.get('profile', null) || {}, c = Object.assign({}, E.COS_DEFAULT, p.cos || {}); for (const k in E.COS_DEFAULT) if (!this.has(k, c[k])) c[k] = E.COS_DEFAULT[k]; return c; },
  equip(type, id) { if (!this.has(type, id)) return false; const p = profile(); p.cos = Object.assign({}, p.cos || {}, { [type]: id }); store.set('profile', p); save(); Prog.sendLvl(); renderLobbyIfOpen(); return true; },
  title(c) { const it = c && E.cosItem('t', c.t); return it && it.id !== 'none' ? it.name : ''; },
  how(it) { const h = it.how; if (!h) return 'Yours from the start';
    if (h.pr) return h.at > 1 ? `Reach level ${h.at} on Prestige ${h.pr}` : `Reach Prestige ${h.pr}`; if (h.lvl) return `Reach level ${h.lvl}`; if (h.pts) return `Earn ${h.pts.toLocaleString('en-US')} achievement points`;
    if (h.streak) return `Log in ${h.streak} days in a row`; if (h.dch) return `Complete ${h.dch} daily challenges`; if (h.wch) return `Complete ${h.wch} weekly challenge${h.wch === 1 ? '' : 's'}`;
    if (h.big) return `Win ${money(h.big)} profit in one round`; if (h.wins) return `Win ${h.wins.toLocaleString('en-US')} rounds`; if (h.games) return `Play all ${h.games} kinds of game`;
    const a = E.ACH.find(x => x.id === h.ach); return a ? `${a.steps.length > 1 ? ACH_STEP[h.step] + ' in ' : ''}“${a.name}”: ${a.desc}` : ''; },
  progress(it) { const h = it.how, o = this.own(); if (!h) return 1; if (h.pr) return o.pr > h.pr ? 1 : o.pr === h.pr ? Math.min(1, o.level / h.at) : 0; if (h.lvl) return Math.min(1, (o.level || 1) / h.lvl); if (h.pts) return Math.min(1, (o.pts || 0) / h.pts);
    for (const k of ['streak', 'dch', 'wch', 'big', 'wins', 'games']) if (h[k]) return Math.min(1, (o[k] || 0) / h[k]);
    const a = E.ACH.find(x => x.id === h.ach); if (!a) return 0; const p = E.achProgress(a, Ach.T()); return Math.min(1, p.n / a.steps[h.step]); },
  // newly earned items: the level-up banner names level rewards; anything else gets a toast once
  scan(quiet) { const seen = econ.cosSeen || (econ.cosSeen = []), first = !seen.length, fresh = [];
    const own = this.own(); for (const { k, it } of rwAll()) { const key = k + ':' + it.id; if (!seen.includes(key) && E.howOK(it.how, own)) { seen.push(key); if (it.how && !it.how.lvl && !(it.how.pr && k !== 'tr')) fresh.push({ k, it }); } }
    if (!quiet && !first) fresh.forEach(({ k, it }, i) => setTimeout(() => rwToast(k, it), i * 1400));
    if (fresh.length) save(); },
};
/* =====================================================================
   Rewards 2.0 (Dec 5): rarities, profile pictures, win effects, emotes, trophies, daily and weekly challenges,
   the login streak and milestone levels. Everything is earned; nothing changes the games.
   ===================================================================== */
const RAR = E.RARITY, rarK = it => RAR[(it && it.r) || 0].k;
const tCls = it => `t-${rarK(it)}${it && it.rk ? ' t-' + it.id : ''}`; // a title's colours: its rarity, or its rank's own
const rarTag = it => `<i class="rar r-${rarK(it)}">${RAR[(it && it.r) || 0].name}</i>`;
const dayNum = (t = Date.now()) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const weekNum = d => Math.floor((d + 3) / 7); // weeks start on Monday
const untilTxt = ms => { const m = Math.max(1, Math.ceil(ms / 60000)), hh = Math.floor(m / 60), d = Math.floor(hh / 24); return d >= 1 ? `${d}d ${hh % 24}h` : hh >= 1 ? `${hh}h ${m % 60}m` : `${m}m`; };
const nextMidnight = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };
const nextMonday = () => { const d = new Date(), k = (8 - d.getDay()) % 7 || 7; return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getTime(); };
const GNM = g => ({ bj: 'Blackjack', uth: 'Ultimate Texas Hold’em', tcp: 'Three Card Poker', djw: 'Deuces & Joker Wild', hcf: 'High Card Flush', pgp: 'Pai Gow Poker', smt: 'Summit Stud', rou: 'Roulette', bac: 'Baccarat', craps: 'Craps', poker: 'Texas Hold’em poker', slot: 'Slots' })[g] || g;
function netWorth() { return m2(wallet + chipsTotal(chips) + (escrow() ? escrow().amount : 0) + (econ.savings || 0) - (econ.debt || 0)); }
// Shared tallies: games played and won, the public card others see, money over time
const Rw = {
  played(g, won) { if (!SLOT || !g) return; const P = econ.playedN || (econ.playedN = {}), W = econ.wonN || (econ.wonN = {}); P[g] = (P[g] || 0) + 1; if (won) W[g] = (W[g] || 0) + 1; econ.hands = (econ.hands || 0) + 1; if (!econ.since) econ.since = Date.now(); Chal.bump('games', 1, g); this.snap(); },
  games() { return Object.keys(econ.playedN || {}).length; },
  fav() { const P = econ.playedN || {}; let b = null; for (const g in P) if (!b || P[g] > P[b]) b = g; return b; },
  card() { const T = Ach.T(), L = Login.st(), C = Chal.st(); return { got: T.got, pins: T.pins, pts: T.pts, wins: econ.wins || 0, big: Math.round(econ.bigWin || 0), streak: L.streak || 0, best: L.best || 0, dch: C.dD || 0, wch: C.wD || 0, games: this.games(), hands: econ.hands || 0, fav: this.fav(), since: econ.since || 0 }; },
  snap(force) {
    if (!SLOT) return; const H = econ.worthH || (econ.worthH = []), now = Date.now(), w = Math.round(netWorth()), last = H[H.length - 1];
    if (!force && last && now - last[0] < 60e3 && Math.abs(w - last[1]) < Math.max(1, Math.abs(last[1]) * .002)) return;
    if (last && now - last[0] < 60e3) H[H.length - 1] = [now, w]; else H.push([now, w]);
    if (H.length > 900) { const old = H.splice(0, 400); for (let i = 0; i < old.length; i += 2) H.splice(i / 2, 0, old[i]); }
  },
};
// ---------- the login streak ----------
const Login = {
  st() { return econ.login || (econ.login = { last: null, streak: 0, best: 0 }); },
  due() { return !!SLOT && this.st().last !== dayNum(); },
  next() { const L = this.st(), d = dayNum(); return L.last === d ? L.streak : L.last === d - 1 ? (L.streak || 0) + 1 : 1; },
  claim() { const L = this.st(), d = dayNum(); if (L.last === d) return 0; const s = this.next(), cash = E.loginReward(s, Prog.level(), Prog.pr());
    L.streak = s; L.best = Math.max(L.best || 0, s); L.last = d; creditWallet(cash); save(); Cos.scan(); Prog.sendLvl(); return cash; },
};
// a card in the corner when today's login reward is waiting: it never blocks the screen
function openLogin() {
  if (!SLOT) return; const L = Login.st(), claimed = L.last === dayNum(), s = Login.next(), lv = Prog.level(), pr = Prog.pr(), start = s - ((s - 1) % 7);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const n = start + i, st = n < s || (claimed && n === s) ? 'got' : n === s ? 'now' : 'next';
    return `<div class="lgd ${st}${i === 6 ? ' big' : ''}"><small>Day ${n}</small><b>${E.loginReward(n, lv, pr) >= 1e5 ? short$(E.loginReward(n, lv, pr)) : money(E.loginReward(n, lv, pr))}</b>${st === 'got' ? '<i>✓</i>' : i === 6 ? '<em>Jackpot day</em>' : ''}</div>`; }).join('');
  const own = Cos.own(), soon = [...rwAll()].filter(x => x.it.how && x.it.how.streak && !E.howOK(x.it.how, own)).sort((a, b) => a.it.how.streak - b.it.how.streak).slice(0, 4);
  openModal('Daily login', [{ name: 'Login streak', html: () => `<div class="lghead"><div class="lgflame">${SM_IC.flame}<b>${s}</b></div><div><span class="eyebrow">Login streak</span><h2>${s === 1 ? 'Day 1' : `${s} days in a row`}</h2>
      <p class="note">Come back every day: each day pays more, and day 7 pays the most. Miss a day and the streak starts again. Best streak: ${Math.max(L.best || 0, s)} ${Math.max(L.best || 0, s) === 1 ? 'day' : 'days'}.</p></div></div>
      <div class="lgtrack">${days}</div>
      ${soon.length ? `<h4>Streak rewards</h4><div class="lgsoon">${soon.map(x => `<div class="lgs r-${rarK(x.it)}">${rwPreview(x.k, x.it, true)}<span><b>${esc(x.it.name)}</b><small>${x.it.how.streak - Math.max(L.best || 0, s)} more days · ${RAR[x.it.r || 0].name}</small></span></div>`).join('')}</div>` : ''}
      <div class="row end"><button class="btn-g big" id="lg-go" ${claimed ? 'disabled' : ''}>${claimed ? 'Claimed today · back tomorrow' : `Claim ${money(E.loginReward(s, lv, pr))}`}</button></div>`,
    after: el => { const b = el.querySelector('#lg-go'); if (b) b.onclick = () => { const c = Login.claim(); if (!c) return; Snd.cash(); burst(b, 'gold'); toast(`${money(c)} login reward added to your cash. See you tomorrow!`, true); setTimeout(() => { closeModal(); renderLobbyIfOpen(); }, 900); }; } }]);
}
// ---------- daily and weekly challenges ----------
const Chal = {
  q: [], busy: false,
  relevel() { // after a prestige the challenges you haven't finished are drawn again for the new level (level-100 targets can't be met at level 1)
    const c = this.st(), lv = Prog.level(), pr = Prog.pr(), pid = profile().pid; for (const k of ['d', 'w']) { const P = c[k]; if (!P || P.swept) continue; P.lvl = lv; P.list.forEach((ch, i) => { if (ch.done) return; const nx = E.challengeSwap(P.list, i, pid, k, P.p, lv, 700 + pr * 10 + i, pr); if (nx) P.list[i] = Object.assign(nx, { prog: 0, done: false, seen: [] }); }); } },
  st() { return econ.ch || (econ.ch = { d: null, w: null, dD: 0, wD: 0, sweeps: 0 }); },
  ensure() {
    const c = this.st(); if (!SLOT) return c; const d = dayNum(), P = { d, w: weekNum(d) }, lv = Prog.level(), pid = profile().pid;
    for (const k of ['d', 'w']) if (!c[k] || c[k].p !== P[k]) c[k] = { p: P[k], lvl: lv, rr: 0, swept: false, list: E.challengesFor(pid, k, P[k], lv, 0, Prog.pr()).map(x => Object.assign(x, { prog: 0, done: false, seen: [] })) };
    for (const k of ['d', 'w']) c[k].list.forEach((ch, i) => { const t = E.CH_T.find(x => x.id === ch.t); if (!ch.done && t && E.PROG.closed.includes(t.g)) { const n = E.challengeSwap(c[k].list, i, pid, k, P[k], c[k].lvl, 90 + i); if (n) c[k].list[i] = Object.assign(n, { prog: 0, done: false, seen: [] }); } }); // a challenge at a closed game is swapped for another
    return c;
  },
  bump(key, n = 1, extra) {
    if (!SLOT || !(n > 0)) return; const c = this.ensure(); let hit = false;
    for (const k of ['d', 'w']) for (const ch of c[k].list) {
      if (ch.done || ch.key !== key) continue;
      if (ch.set) { if (extra == null || ch.seen.includes(extra)) continue; ch.seen.push(extra); ch.prog = ch.seen.length; }
      else if (key === 'tier.win') { if (!(extra >= ch.tier)) continue; ch.prog = Math.min(ch.n, ch.prog + n); }
      else ch.prog = Math.min(ch.n, m2(ch.prog + n));
      hit = true; if (ch.prog >= ch.n) this.complete(k, ch);
    }
    if (hit) { save(); const m = $('#lchal'); if (m) m.outerHTML = chalMiniHTML(), wireChalMini(); }
  },
  complete(k, ch) {
    const c = this.st(); ch.done = true; ch.prog = ch.n; if (k === 'd') c.dD = (c.dD || 0) + 1; else c.wD = (c.wD || 0) + 1;
    creditWallet(ch.cash); this.q.push({ k, ch });
    if (!c[k].swept && c[k].list.every(x => x.done)) { c[k].swept = true; c.sweeps = (c.sweeps || 0) + 1; const b = E.chSweep(k, c[k].lvl, Prog.pr()); creditWallet(b); this.q.push({ k, sweep: b }); }
    Cos.scan(); Prog.sendLvl(); setTimeout(() => this.show(), 900);
  },
  reroll(i) { const c = this.ensure(), D = c.d, ch = D.list[i]; if (!ch || ch.done || D.rr >= 1) return false;
    const nx = E.challengeSwap(D.list, i, profile().pid, 'd', D.p, D.lvl, ++D.rr, Prog.pr()); if (!nx) return false; D.list[i] = Object.assign(nx, { prog: 0, done: false, seen: [] }); save(); return true; },
  show() {
    if (this.busy || !this.q.length) return; if (LevelUp.held()) { setTimeout(() => this.show(), 400); return; } this.busy = true; const x = this.q.shift();
    const el = h('div', 'chban'); el.innerHTML = `<i class="chic">${x.sweep ? SM_IC.trophy : '✓'}</i><div><span class="eyebrow">${x.sweep ? (x.k === 'w' ? 'All weekly challenges' : 'All daily challenges') : x.k === 'w' ? 'Weekly challenge complete' : 'Daily challenge complete'}</span><b>${x.sweep ? 'Clean sweep bonus' : esc(x.ch.txt)}</b><span class="chrw">+${money(x.sweep || x.ch.cash)}</span></div>`;
    document.body.appendChild(el); Snd.cash && Snd.cash(); el.onclick = () => openChallenges(x.k === 'w' ? 1 : 0);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); this.busy = false; this.show(); }, 400); }, 3800);
  },
};
function chalRow(ch, k, i, rr) {
  const pct = Math.floor(Math.min(1, ch.prog / ch.n) * 100), diff = ['Easy', 'Medium', 'Hard'][ch.slot] || '';
  return `<div class="chr${ch.done ? ' done' : ''}"><i class="chd d${ch.slot}">${ch.done ? '✓' : diff[0]}</i><div class="chb"><b>${esc(ch.txt)}</b><div class="achp"><i class="xpb"><i style="width:${pct}%"></i></i><em>${ch.done ? 'Done' : `${(ch.key === 'profit' ? money(ch.prog) : Math.floor(ch.prog).toLocaleString('en-US'))} / ${ch.key === 'profit' ? money(ch.n) : ch.n.toLocaleString('en-US')}`}</em></div></div>
    <span class="chcash">${money(ch.cash)}</span>${k === 'd' && !ch.done && !rr ? `<button class="chrr" data-rr="${i}" title="Swap this challenge for another (once a day)">↻</button>` : ''}</div>`;
}
function chalHTML(k) {
  const c = Chal.ensure(), P = c[k], all = P.list.every(x => x.done), left = (k === 'd' ? nextMidnight() : nextMonday()) - Date.now();
  return `<div class="chhead"><div><span class="eyebrow">${k === 'd' ? 'Daily' : 'Weekly'} challenges · level ${P.lvl}</span><h3>${P.list.filter(x => x.done).length} of 3 done</h3><p class="note">New ${k === 'd' ? 'challenges in' : 'week in'} ${untilTxt(left)}. Higher levels get bigger targets and bigger prizes.</p></div>
    <div class="chtot"><b>${(k === 'd' ? c.dD : c.wD) || 0}</b><small>${k === 'd' ? 'daily' : 'weekly'} challenges completed</small></div></div>
    <div class="chlist">${P.list.map((ch, i) => chalRow(ch, k, i, P.rr >= 1)).join('')}</div>
    <div class="chsweep${all ? ' done' : ''}">${SM_IC.trophy}<span><b>Clean sweep</b><small>Finish all three for a bonus</small></span><em>${all ? 'Paid ✓' : '+' + money(E.chSweep(k, P.lvl, Prog.pr()))}</em></div>
    ${k === 'd' && P.rr < 1 ? '<p class="note">Don’t like one? Tap ↻ to swap it (one swap a day).</p>' : ''}`;
}
function openChallenges(tab = 0) {
  if (!SLOT) return; Chal.ensure();
  const wire = (el, k) => el.querySelectorAll('[data-rr]').forEach(b => b.onclick = () => { if (Chal.reroll(+b.dataset.rr)) { Snd.chip(1); const pane = b.closest('.tb'); pane.innerHTML = chalHTML(k); wire(pane, k); } });
  openModal('Challenges', [{ name: 'Daily', html: () => chalHTML('d'), after: el => wire(el, 'd') }, { name: 'Weekly', html: () => chalHTML('w'), after: el => wire(el, 'w') }], tab);
}
function chalMiniHTML() {
  if (!SLOT) return ''; const c = Chal.ensure(), dn = c.d.list.filter(x => x.done).length, wn = c.w.list.filter(x => x.done).length, nx = c.d.list.find(x => !x.done);
  return `<button class="sm-row sm-ch" id="lchal"><i class="sm-ri b">${SM_IC.trophy}</i><span><b>Challenges</b><small>${nx ? esc(nx.txt) : 'All daily challenges done'}</small><i class="xpb"><i style="width:${Math.round(dn / 3 * 100)}%"></i></i></span><em class="chpill">${dn}/3 · ${wn}/3</em></button>`;
}
function wireChalMini() { const b = $('#lchal'); if (b) b.onclick = () => openChallenges(); }
// ---------- milestone levels: a celebration, a prize and the rewards that open ----------
function milestone(lv) {
  const paid = econ.msPaid || (econ.msPaid = []), first = !paid.includes(lv), pr = Prog.pr(), cash = E.milestoneCash(lv, pr); if (first) { paid.push(lv); creditWallet(cash); save(); }
  const t = PROG.tiers.find(x => x.level === lv), opens = E.cosAt(lv, pr).map(c => ({ k: c.type, it: E.cosItem(c.type, c.id) })).concat(pr ? [] : rwAll().filter(x => !(x.k in E.COS) && x.it.how && x.it.how.lvl === lv));
  const el = h('div', 'mscel'); el.innerHTML = `<div class="msrays"></div><div class="msin"><span class="eyebrow">Milestone</span>${lvBadge(lv, 'huge', pr)}<h2>Level ${lv}</h2>
    ${t ? `<p class="mst">${esc(t.name)} tables are open</p>` : `<p class="mst">${lv === 100 ? 'You reached the summit' : 'Keep climbing'}</p>`}
    <div class="mscash"><small>Milestone prize</small><b>${money(cash)}</b></div>
    ${opens.length ? `<div class="msrw">${opens.slice(0, 6).map(x => `<div class="msi r-${rarK(x.it)}">${rwPreview(x.k, x.it, true)}<small>${x.k === 't' ? 'New title' : esc(x.it.name)}</small></div>`).join('')}</div>` : ''}
    <button class="btn-g big" id="msok">Continue</button></div>`;
  document.body.appendChild(el); confetti(el, 90); Snd.win && Snd.win(); setTimeout(() => Snd.cash && Snd.cash(), 500);
  return new Promise(res => { const done = () => { el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 350); }; el.querySelector('#msok').onclick = done; setTimeout(() => { if (el.isConnected) done(); }, 12000); });
}
function confetti(host, n = 60, cols = ['#ffd35a', '#ff5470', '#5fd3ff', '#7ef0b5', '#c9a8ff', '#ffffff']) {
  const box = h('div', 'cfbox'); for (let i = 0; i < n; i++) { const p = h('i'); p.style.cssText = `--x:${Math.random() * 100}%;--dx:${(Math.random() - .5) * 220}px;--r:${Math.random() * 900 - 450}deg;--d:${(Math.random() * 1.2).toFixed(2)}s;--t:${(2.2 + Math.random() * 1.6).toFixed(2)}s;background:${cols[i % cols.length]}`; box.appendChild(p); }
  host.appendChild(box); setTimeout(() => box.remove(), 4400);
}
function burst(el, kind) { const r = el.getBoundingClientRect(); winFx({ getBoundingClientRect: () => r }, kind === 'gold' ? 'midas' : 'sparkle', true); }
// ---------- win effects: shown on your plate, for everyone at the table, when you win big ----------
const FX_COL = { sparkle: ['#fff6c9', '#ffd35a'], confetti: ['#ffd35a', '#ff5470', '#5fd3ff', '#7ef0b5', '#c9a8ff'], chips: [], fireworks: ['#ff5470', '#ffd35a', '#5fd3ff', '#7ef0b5', '#e08cff'],
  lightning: ['#e9f6ff', '#8fd3ff'], jade: ['#7ef0b5', '#2bc46a', '#eedb94'], aurora: ['#7ef0b5', '#5fd3ff', '#b48cff'], supernova: ['#ffffff', '#9fe0ff', '#c9a8ff', '#ffd35a'], midas: ['#ffe27a', '#f2b632', '#fff6c9'] };
function winFx(el, id, big) {
  if (!el || !id || id === 'none' || document.documentElement.classList.contains('rm')) return; const r = el.getBoundingClientRect(); if (!r.width && !r.height) return;
  { const m = /^x(\d+)$/.exec(id); if (m) return rankFx(r, +m[1], big); }
  const fx = h('div', `wfx wfx-${id}${big ? ' big' : ''}`); fx.style.left = (r.left + r.width / 2) + 'px'; fx.style.top = (r.top + r.height / 2) + 'px';
  const cols = FX_COL[id] || ['#fff'], n = { sparkle: 18, confetti: 46, chips: 18, fireworks: 54, lightning: 3, jade: 16, aurora: 5, supernova: 40, midas: 34 }[id] || 20;
  const chipArt = [5, 25, 100, 500, 1000, 5000].map(v => ART['chip-' + v]).filter(Boolean);
  for (let i = 0; i < n; i++) {
    const p = h('i'), a = Math.random() * Math.PI * 2, d = 40 + Math.random() * (big ? 120 : 80), c = cols[i % cols.length];
    let css = `--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--d:${(Math.random() * .5).toFixed(2)}s;--c:${c};`;
    if (id === 'fireworks') { const b = Math.floor(i / 18), ba = (i % 18) / 18 * Math.PI * 2, bx = (b - 1) * 70, by = -50 - b % 2 * 30; css = `--bx:${bx}px;--by:${by}px;--dx:${(bx + Math.cos(ba) * 55).toFixed(0)}px;--dy:${(by + Math.sin(ba) * 55).toFixed(0)}px;--d:${(b * .28).toFixed(2)}s;--c:${c};`; }
    if (id === 'confetti' || id === 'midas' || id === 'chips') css += `--x:${((Math.random() - .5) * (big ? 260 : 180)).toFixed(0)}px;--y0:${(-70 - Math.random() * 60).toFixed(0)}px;--t:${(1.3 + Math.random() * .9).toFixed(2)}s;`;
    p.style.cssText = css; if (id === 'chips') p.style.backgroundImage = `url(${chipArt[i % chipArt.length]})`; fx.appendChild(p);
  }
  if (id === 'lightning') fx.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 60 120"><path d="M34 0L8 66h18l-8 54 34-74H32z"/></svg>');
  if (id === 'supernova' || id === 'aurora' || id === 'jade') fx.insertAdjacentHTML('afterbegin', '<b class="core"></b>');
  document.body.appendChild(fx); setTimeout(() => fx.remove(), 2600);
}
// ---------- emotes ----------
const EMO_CD = 1300;
function emoteOwned(it) { return E.howOK(it.how, Cos.own()); }
function sendEmote(id) {
  const v = Net.view, c = v && !v.dead && v.conn; if (!c || c.closed) return; const now = Date.now(); if (now - (sendEmote.at || 0) < EMO_CD) return; sendEmote.at = now;
  try { c.send({ t: 'emote', e: id }); } catch (e) { /* closed */ } closeEmotes(); Snd.tone && Snd.tone(990, .05, .04);
}
function closeEmotes() { const p = $('#emopick'); if (p) p.remove(); }
function openEmotes(anchor) {
  if ($('#emopick')) return closeEmotes(); const own = Cos.own(), have = E.EMOTES.filter(x => E.howOK(x.how, own)), lock = E.EMOTES.filter(x => !E.howOK(x.how, own));
  const p = h('div', 'emopick'); p.id = 'emopick';
  p.innerHTML = `<div class="emgrid">${have.map(x => `<button class="emb r-${rarK(x)}" data-e="${x.id}" title="${esc(x.name)}"><img src="${ART['emo-' + x.id]}" alt="${esc(x.name)}"></button>`).join('')}</div>
    ${lock.length ? `<details class="emlock"><summary>${lock.length} more to earn</summary><div class="emgrid">${lock.map(x => `<span class="emb lock r-${rarK(x)}" title="${esc(x.name)}: ${esc(Cos.how({ how: x.how }))}"><img src="${ART['emo-' + x.id]}" alt=""></span>`).join('')}</div></details>` : ''}`;
  document.body.appendChild(p); const r = anchor.getBoundingClientRect(), pw = Math.min(300, innerWidth - 16);
  p.style.width = pw + 'px'; p.style.left = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)) + 'px';
  if (r.top > innerHeight / 2) p.style.bottom = (innerHeight - r.top + 8) + 'px'; else p.style.top = (r.bottom + 8) + 'px';
  p.querySelectorAll('[data-e]').forEach(b => b.onclick = () => sendEmote(b.dataset.e));
}
document.addEventListener('pointerdown', e => { if ($('#emopick') && !e.target.closest('#emopick,[data-k="emote"]')) closeEmotes(); });
function plateOf(pid) { for (const el of document.querySelectorAll(`[data-pid]`)) if (el.dataset.pid === pid && el.offsetParent && el.closest('#tableWrap')) return el; return null; }
function showEmote(pid, id) {
  const it = E.EMOTES.find(x => x.id === id), el = plateOf(pid); if (!it || !el) return; const r = el.getBoundingClientRect();
  const old = document.querySelector(`.emo[data-pid="${CSS.escape(pid)}"]`); if (old) old.remove();
  const em = h('div', `emo r-${rarK(it)} emo-${id}`); em.dataset.pid = pid; em.innerHTML = `<img src="${ART['emo-' + id]}" alt="${esc(it.name)}">`;
  em.style.left = (r.left + r.width / 2) + 'px'; em.style.top = r.top + 'px'; document.body.appendChild(em);
  if (id === 'rain' || id === 'jackpot' || id === 'champ' || id === 'ggm') winFx(el, id === 'rain' ? 'chips' : id === 'champ' ? 'midas' : id === 'ggm' ? 'supernova' : 'confetti');
  setTimeout(() => em.remove(), 2900);
}
// ---------- another player's card: click a name at any table ----------
const PCardWait = new Map();
function reqCard(pid) { return new Promise(res => { const v = Net.view, c = (v && !v.dead && v.conn) || Net.conn; if (!c || c.closed) return res(null); PCardWait.set(pid, res); try { c.send({ t: 'pcard', pid }); } catch (e) { return res(null); } setTimeout(() => { if (PCardWait.get(pid) === res) { PCardWait.delete(pid); res(null); } }, 4000); }); }
function cardOwn(d) { const c = d.card || {}; return { level: d.lvl || 1, pr: d.pr || 0, got: c.got || {}, pts: c.pts || 0, streak: c.best || 0, dch: c.dch || 0, wch: c.wch || 0, big: c.big || 0, wins: c.wins || 0, games: c.games || 0 }; }
async function openPlayerCard(pid, view) {
  if (!pid) return; const me = profile().pid, self = pid === me; let d;
  const local = view && (view.players && view.players.get ? view.players.get(pid) : null) || (view && view.seats && view.seats.find && view.seats.find(s => s && s.pid === pid)) || null;
  if (self) { const sv = curSave() || {}; d = { pid, name: sv.name || profile().name, avatar: sv.avatar || profile().avatar, lvl: Prog.level(), pr: Prog.pr(), cos: Cos.mine(), card: Rw.card(), code: Host.friendCode(pid), self: true }; }
  else { openModal('Player', [{ name: 'Profile', html: () => '<p class="note">Loading…</p>' }]); d = await reqCard(pid); if (!d || d.gone) d = Object.assign({ pid, gone: true }, local ? { name: local.name, avatar: local.avatar, lvl: local.lvl, pr: local.pr, cos: local.cos } : {}); }
  if (!d.name) { closeModal(); toast('That player has left.'); return; }
  const c = d.card, own = cardOwn(d), cos = Object.assign({}, E.COS_DEFAULT, d.cos || {}), tl = Cos.title(cos), ti = E.cosItem('t', cos.t);
  const trophies = c ? E.TROPHIES.filter(t => E.howOK(t.how, own)) : [], fr = !self && !d.bot && (d.friend || Friends.isFriend(pid));
  const canGift = !self && !d.bot && view && view.openGift && !view.solo && view.seats && view.seats.includes && view.seats.includes(me) && view.seats.includes(pid);
  const head = `<div class="profcard pcbig bgfx-${cos.g}" style="--bg:url(${cosBg(cos.g)})"><i class="bgo"></i><div class="pcin">${avatarHTML(d.avatar, 'huge', cos)}<div class="pcw">
    <b class="pcn">${esc(d.name)}</b>${tl ? `<span class="pct ${tCls(ti)}">${esc(tl)}</span>` : ''}<span class="pclv">${lvBadge(d.lvl || 1, '', d.pr)} ${lvText(d.lvl || 1, d.pr)}${d.bot ? ' · Casino regular' : ''}</span>
    <span class="pcplate"><span class="plate demo${cos.n !== 'classic' ? ' np np-' + cos.n : ''}"><span class="avw">${avatarHTML(d.avatar, '', cos)}</span><span class="pnw"><span class="pn">${esc(d.name)}</span>${tl ? `<small class="ptl ${tCls(ti)}">${esc(tl)}</small>` : ''}</span></span></span>
    ${d.code && !d.bot ? `<span class="pccode">Friend code <b>${frFmt(d.code)}</b></span>` : ''}</div></div></div>`;
  const acts = `<div class="pcacts">${!self && !d.bot && !d.gone ? (fr ? '<span class="ok">✓ Friends</span>' : '<button class="btn-o" id="pc-fr">' + SM_IC.users + ' Add friend</button>') : ''}${canGift ? '<button class="btn-g" id="pc-gift">Send chips</button>' : ''}</div>`;
  const tiles = c ? `<div class="tiles">${tile((c.pts || 0).toLocaleString('en-US'), 'Achievement points')}${tile((c.wins || 0).toLocaleString('en-US'), 'Rounds won')}${tile(money(c.big || 0), 'Biggest win')}${tile(`${c.best || 0} days`, 'Best login streak')}${tile(`${c.dch || 0} · ${c.wch || 0}`, 'Challenges (daily · weekly)')}${tile(c.fav ? GNM(c.fav) : '—', 'Favourite game')}</div>` : `<p class="note">${d.bot ? 'One of the casino’s poker regulars.' : 'This player’s full card isn’t available right now.'}</p>`;
  const pins = c && c.pins && c.pins.length ? `<h4>Pinned achievements</h4><div class="pinrow">${c.pins.map(id => { const a = E.ACH.find(x => x.id === id); return a ? `<span class="pin1"><img src="${ART['ach-' + Ach.medal(a, c.got[id] != null ? c.got[id] : -1)]}" alt=""><b>${esc(a.name)}</b></span>` : ''; }).join('')}</div>` : '';
  const shelf = c ? `<h4>Trophy case <i class="frc">${trophies.length}/${E.TROPHIES.length}</i></h4>${trophies.length ? `<div class="shelf">${trophies.map(t => `<span class="tro r-${rarK(t)}" title="${esc(t.name)}"><img src="${ART['tr-' + t.id]}" alt=""><small>${esc(t.name)}</small></span>`).join('')}</div>` : '<p class="note">No trophies yet.</p>'}` : '';
  const achTab = c ? Object.keys(E.ACH_CATS).map(cat => `<h4>${E.ACH_CATS[cat]}</h4><div class="achmini">${E.ACH.filter(a => a.cat === cat).map(a => { const st = c.got[a.id] != null ? c.got[a.id] : -1; return `<span class="am${st >= 0 ? ' got' : ''}" title="${esc(a.name)}: ${esc(a.desc)}"><img src="${ART['ach-' + Ach.medal(a, st)]}" alt=""><b>${esc(a.name)}</b><small>${st >= 0 ? Ach.stepName(a, st) : 'Not yet'}</small></span>`; }).join('')}</div>`).join('') : '<p class="note">No achievements to show.</p>';
  openModal(esc(d.name), [{ name: 'Profile', html: () => head + acts + tiles + pins + shelf, after: el => {
      const f = el.querySelector('#pc-fr'); if (f) f.onclick = () => { Friends.add({ pid }); f.disabled = true; f.textContent = 'Request sent'; };
      const g = el.querySelector('#pc-gift'); if (g) g.onclick = () => { closeModal(); view.openGift(pid); }; } },
    { name: 'Achievements', html: () => head + achTab }]);
}
document.addEventListener('click', e => { const p = e.target.closest('.pplate[data-pid]'); if (p && p.closest('#tableWrap')) openPlayerCard(p.dataset.pid, Net.view); });
// ---------- every reward in one list (cosmetics, emotes, trophies) ----------
function rwAll() { const out = []; for (const k in E.COS) for (const it of E.COS[k]) out.push({ k, it }); for (const it of E.EMOTES) out.push({ k: 'e', it }); for (const it of E.TROPHIES) out.push({ k: 'tr', it }); return out; }
const RW_TYPE = { e: 'Emotes', tr: 'Trophies' };
function rwPreview(k, it, small) {
  const c = Cos.mine(), d = Object.assign({}, c, { [k]: it.id }), sv = curSave() || {}, av = sv.avatar;
  if (k === 'p') return avatarHTML(av, small ? 'big' : 'huge', Object.assign({}, d, { b: c.b }));
  if (k === 'b') return avatarHTML(av, small ? 'big' : 'big', d);
  if (k === 't') return `<span class="rwt ${tCls(it)}">${it.id === 'none' ? '—' : esc(it.name)}</span>`;
  if (k === 'n') return `<span class="plate demo${it.id !== 'classic' ? ' np np-' + it.id : ''}"><span class="pn">${esc(sv.name || 'Player')}</span></span>`;
  if (k === 'g') return `<span class="rwbg bgfx-${it.id}" style="background-image:url(${cosBg(it.id)})"><i class="bgo"></i></span>`;
  if (k === 'w') return `<span class="rwfx" data-fx="${it.id}">${it.id === 'none' ? '—' : '<b>▶</b><small>Preview</small>'}</span>`;
  if (k === 'e') return `<img class="rwemo" src="${ART['emo-' + it.id]}" alt="">`;
  if (k === 'tr') return `<img class="rwtro" src="${ART['tr-' + it.id]}" alt="">`;
  return '';
}
/* =====================================================================
   Quality of life (Dec 5): recent hands with replays, money and win-rate graphs, accessibility, music
   ===================================================================== */
// ---------- recent hands: every round you played at a table, kept with the save, replayed card by card ----------
const HL_KEEP = ['card', 'reveal', 'settle', 'side', 'spin', 'roll', 'result', 'showdown', 'split', 'double', 'play', 'fold', 'point', 'insResult', 'mtn', 'step', 'cash'];
const RP_BET = { ante: 'Main bet', blind: 'Blind', play: 'Play', trips: 'Trips', bad: 'Bad Beat', pp: 'Pair Plus', six: '6 Card Bonus', flush: 'Flush bonus', sf: 'Straight Flush bonus', ace: 'Ace High', fort: 'Fortune', mtn: 'Mountain bonus', p22: 'Push 22' };
// what a hand is called when it is replayed
const rpHand = (g, e) => { try { const p = e.ps; return g === 'uth' ? E.describe(p) : g === 'tcp' ? tcpName(p) : g === 'djw' ? djwName(p) : g === 'hcf' ? hcfShort(p) : g === 'pgp' ? `${pgName(p.H)} · ${pgLow(p.L)}` : ''; } catch (x) { return ''; } };
const HandLog = {
  ev(v, e) {
    if (e.t === 'round') { v._rec = { game: v.game, at: Date.now(), name: (v.t && v.t.name) || GNM(v.game), names: {}, evs: [] }; for (const [pid, p] of v.players || []) v._rec.names[pid] = p.name; }
    const R = v._rec; if (R && R.evs.length < 240 && HL_KEEP.includes(e.t)) R.evs.push(JSON.parse(JSON.stringify(e)));
  },
  end(v, e) {
    const R = v._rec; v._rec = null; if (!R || !SLOT) return; const wb = e.wageredBy || {}, nets = e.nets || (e.net != null ? { [v.me]: e.net } : {});
    if (!(wb[v.me] > 0) && nets[v.me] == null) return;
    Object.assign(R, { net: +nets[v.me] || 0, bet: +wb[v.me] || 0, me: v.me, seats: v.seats.slice() });
    const L = econ.handlog || (econ.handlog = []); L.unshift(R); if (L.length > 20) L.length = 20;
  },
};
const agoTxt = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
function openHistory() {
  const L = (SLOT && econ.handlog) || [];
  openModal('Recent hands', [{ name: 'Recent hands', html: () => L.length ? `<p class="note">Your last ${L.length} rounds at the tables. Tap one to replay it.</p><div class="hlist">${L.map((R, i) => `<button class="hrow" data-h="${i}"><span class="hg">${GNM(R.game)}</span><span class="hn">${esc(R.name)}<small>${agoTxt(R.at)}</small></span><span class="hv ${R.net > 0 ? 'pos' : R.net < 0 ? 'neg' : ''}">${signed$(R.net)}</span><i>▶</i></button>`).join('')}</div>` : '<p class="note">No hands yet. Play a round at any table and it shows up here.</p>',
    after: el => el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const pane = b.closest('.tb'); replay(pane, L[+b.dataset.h]); }) }]);
}
function replay(pane, R) {
  pane.innerHTML = `<div class="rph"><button class="btn-o sm" id="rp-back">← All hands</button><b>${GNM(R.game)}${R.name && R.name.replace(/'/g, '’') !== GNM(R.game).replace(/'/g, '’') ? ' · ' + esc(R.name) : ''}</b><small>${new Date(R.at).toLocaleString()}</small></div><div class="rpt"></div><div class="rpres"></div><div class="row end"><button class="btn-o" id="rp-again">Replay again</button></div>`;
  pane.querySelector('#rp-back').onclick = () => { closeModal(); openHistory(); };
  const run = async () => {
    const T = pane.querySelector('.rpt'), RS = pane.querySelector('.rpres'); T.innerHTML = ''; RS.innerHTML = ''; const token = replay.tok = {}, groups = {};
    const who = pid => pid === R.me ? 'You' : (R.names[pid] || 'Player');
    const grp = (key, label, mine) => { if (groups[key]) return groups[key]; const g = h('div', 'rpg' + (mine ? ' mine' : '')); g.innerHTML = `<small>${esc(label)}</small><div class="rpc"></div><em></em>`; if (/dealer|banker|mountain/i.test(label)) T.prepend(g); else T.appendChild(g); return groups[key] = g; };
    const total = g => { const cs = (g._c || []).filter(c => c != null); if (!cs.length) return; try { if (R.game === 'bj') { const t = E.bjTotal(cs).total; g.querySelector('em').textContent = cs.length === 2 && t === 21 && !g._s ? 'Blackjack' : t > 21 ? `${t} · bust` : t; } else if (R.game === 'bac') g.querySelector('em').textContent = E.bacTot(cs); } catch (x) { /* */ } };
    const put = (g, c) => { const el = h('span', 'rpcard' + (c == null ? ' back' : '')); el.innerHTML = c == null ? backSVG() : cardSVG(c); g.querySelector('.rpc').appendChild(el); (g._c = g._c || []).push(c); total(g); requestAnimationFrame(() => el.classList.add('in')); };
    const mine = e => e.pid === R.me || (e.spot != null && e.spot >= 0 && R.seats[e.spot] === R.me) || (e.seat != null && R.seats[e.seat] === R.me);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (const e of R.evs) {
      if (replay.tok !== token || !pane.isConnected) return;
      if (e.t === 'card') {
        let g; if (e.spot === -1 || e.to === 'dealer') g = grp('d', 'Dealer'); else if (e.to === 'board') g = grp('b', 'Board'); else if (e.to === 'player' || e.to === 'banker') g = grp(e.to, e.to === 'player' ? 'Player' : 'Banker');
        else if (e.spot != null) g = grp(`s${e.spot}h${e.hand || 0}`, `${who(R.seats[e.spot])}${e.hand ? ` · hand ${e.hand + 1}` : ''}`, R.seats[e.spot] === R.me);
        else if (e.to === 'seat' || e.seat != null) g = grp(`seat${e.seat}`, who(R.seats[e.seat]), R.seats[e.seat] === R.me); else continue;
        put(g, e.card); await wait(380);
      } else if (e.t === 'reveal') { const g = groups.d || grp('d', 'Dealer'), b = g.querySelector('.rpcard.back'), cs = e.cards || (e.card != null ? [e.card] : []);
        const backs = [...g.querySelectorAll('.rpcard.back')]; if (backs.length > 1 && backs.length === cs.length) backs.forEach((q, j) => { q.classList.remove('back'); q.innerHTML = cardSVG(cs[j]); }); else if (b && cs.length === 1) { b.classList.remove('back'); b.innerHTML = cardSVG(cs[0]); const k = (g._c || []).indexOf(null); if (k >= 0) g._c[k] = cs[0]; total(g); } else for (const c of cs) put(g, c); await wait(420);
      } else if (e.t === 'showdown' && e.hole && e.seat != null) { const g = groups['seat' + e.seat]; if (g) { g.querySelectorAll('.rpcard.back').forEach((b, j) => { if (e.hole[j] != null) { b.classList.remove('back'); b.innerHTML = cardSVG(e.hole[j]); } }); const nm = e.ps != null ? rpHand(R.game, e) : ''; if (nm) g.querySelector('em').textContent = nm; if (R.game === 'pgp' && e.ps) { const q = E.PG_PAIRS[e.ps.i], cs = g.querySelectorAll('.rpcard'); q.forEach(k => cs[k] && cs[k].classList.add('low')); } } await wait(300);
      } else if (e.t === 'mtn') { put(grp('d', 'The Mountain'), e.card); await wait(e.rest ? 160 : 380);
      } else if (e.t === 'step' || e.t === 'cash') { const g = groups['seat' + e.seat]; if (g) g.querySelector('em').textContent = e.t === 'cash' ? `Cashed out ${money(e.amount)}` : e.ok ? `${smX(e.val)} · ${money(e.amount)}` : 'Fell'; await wait(200);
      } else if (e.t === 'spin') { const g = grp('spin', 'The wheel'); g.querySelector('.rpc').innerHTML = `<span class="rn ${e.color} big">${e.label}</span>`; await wait(500);
      } else if (e.t === 'roll') { const g = grp('roll' + Object.keys(groups).length, 'The dice'); g.querySelector('.rpc').innerHTML = (e.dice || []).map(d => `<img class="rpdie" src="${ART['die-' + d]}" alt="${d}">`).join('') + `<b class="rptot">${e.total}</b>`; await wait(500);
      } else if (e.t === 'result' && e.win) { RS.insertAdjacentHTML('beforeend', `<p class="rpline">${e.win === 'tie' ? 'Tie' : e.win === 'player' ? 'Player wins' : 'Banker wins'} ${e.pt != null ? `${e.pt}–${e.bt}` : ''}</p>`); await wait(250);
      } else if ((e.t === 'settle' || e.t === 'side') && mine(e)) { const bet = typeof e.bet === 'number' ? e.bet : typeof e.stake === 'number' ? e.stake : null, ret = typeof e.ret === 'number' ? e.ret : null, lab = e.key || (typeof e.bet === 'string' ? RP_BET[e.bet] || e.bet : e.t === 'side' ? 'Side bet' : 'Bet');
        RS.insertAdjacentHTML('beforeend', `<p class="rpline"><span>${esc(String(lab)).replace(/^\w/, c => c.toUpperCase())}</span><b>${esc(String(e.result || (e.win ? 'win' : 'lose')))}</b>${bet != null && ret != null && Math.abs(ret - bet) > .004 ? `<em class="${ret - bet > 0 ? 'pos' : ret - bet < 0 ? 'neg' : ''}">${signed$(m2(ret - bet))}</em>` : ''}</p>`); await wait(160); }
    }
    RS.insertAdjacentHTML('beforeend', `<p class="rpfin ${R.net > 0 ? 'pos' : R.net < 0 ? 'neg' : ''}">Round result <b>${signed$(R.net)}</b>${R.bet ? ` <small>on ${money(R.bet)} bet</small>` : ''}</p>`);
  };
  pane.querySelector('#rp-again').onclick = run; run();
}
// ---------- graphs: money over time and win rate per game ----------
const short$ = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + '$' + (a >= 1e9 ? (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : Math.round(a)); };
function worthChart(range) {
  Rw.snap(true); const H = (econ.worthH || []).filter(p => !range || p[0] >= Date.now() - range); if (H.length < 2) return '<p class="note">Play a little and your money over time shows up here.</p>';
  const W = 640, Ht = 220, pl = 54, pr = 12, pt = 12, pb = 26, xs = H.map(p => p[0]), ys = H.map(p => p[1]);
  let y0 = Math.min(...ys), y1 = Math.max(...ys); if (y1 - y0 < 1) { y0 -= 1; y1 += 1; } const pad = (y1 - y0) * .08; y0 -= pad; y1 += pad;
  const X = t => pl + (t - xs[0]) / Math.max(1, xs[xs.length - 1] - xs[0]) * (W - pl - pr), Y = v => pt + (1 - (v - y0) / (y1 - y0)) * (Ht - pt - pb);
  const line = H.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''), area = line + `L${X(xs[xs.length - 1]).toFixed(1)},${Ht - pb}L${pl},${Ht - pb}Z`;
  const ticks = [0, 1, 2, 3].map(i => y0 + (y1 - y0) * i / 3), span = xs[xs.length - 1] - xs[0], fmtT = t => { const d = new Date(t); return span < 864e5 * 1.5 ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  const up = ys[ys.length - 1] >= ys[0];
  return `<svg class="wchart ${up ? 'up' : 'down'}" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Your money over time"><defs><linearGradient id="wcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".35"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${pl - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${short$(v)}</text>`).join('')}
    <path d="${area}" fill="url(#wcg)"/><path d="${line}" class="ln"/>
    <text x="${pl}" y="${Ht - 6}">${fmtT(xs[0])}</text><text x="${W - pr}" y="${Ht - 6}" text-anchor="end">${fmtT(xs[xs.length - 1])}</text></svg>
    <p class="note">${short$(ys[0])} → ${short$(ys[ys.length - 1])} (${signed$(m2(ys[ys.length - 1] - ys[0]))}). Counts cash, chips, the Vault, and what you owe on your Altitude Card.</p>`;
}
function rateBars() {
  const P = econ.playedN || {}, W = econ.wonN || {}, gs = Object.keys(P).sort((a, b) => P[b] - P[a]); if (!gs.length) return '<p class="note">No rounds yet.</p>';
  return `<div class="rbars">${gs.map(g => { const r = Math.min(1, (W[g] || 0) / P[g]); return `<div class="rbar"><span>${GNM(g)}</span><i><i style="width:${(r * 100).toFixed(1)}%"></i></i><b>${(r * 100).toFixed(0)}%</b><small>${(W[g] || 0).toLocaleString('en-US')} of ${P[g].toLocaleString('en-US')}</small></div>`; }).join('')}</div><p class="note">Share of rounds you finished ahead. Slots count a spin as a win when it pays more than the bet.</p>`;
}
function graphsHTML(range = 7 * 864e5) {
  return `<div class="seg gseg">${[[864e5, '24 hours'], [7 * 864e5, '7 days'], [30 * 864e5, '30 days'], [0, 'All time']].map(([v, l]) => `<button data-gr="${v}" class="${v === range ? 'on' : ''}">${l}</button>`).join('')}</div>
    <h4>Your money over time</h4>${worthChart(range)}<h4>Win rate by game</h4>${rateBars()}
    <div class="tiles">${tile((econ.hands || 0).toLocaleString('en-US'), 'Rounds played')}${tile((econ.wins || 0).toLocaleString('en-US'), 'Rounds won')}${tile(money(econ.bigWin || 0), 'Biggest win')}${tile(Rw.fav() ? GNM(Rw.fav()) : '—', 'Most played')}</div>`;
}
function wireGraphs(el) { el.querySelectorAll('[data-gr]').forEach(b => b.onclick = () => { const pane = b.closest('.tb'); pane.innerHTML = graphsHTML(+b.dataset.gr); wireGraphs(pane); }); }
// ---------- accessibility: text size, colour-blind help, reduced motion ----------
function applyAccess() {
  const d = document.documentElement; d.style.setProperty('--ts', settings.textScale || 1);
  d.classList.toggle('ts-big', (settings.textScale || 1) > 1); d.classList.toggle('cb', !!settings.cb);
  d.classList.toggle('rm', settings.rm != null ? !!settings.rm : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  if (settings.cb) settings.fourColor = true;
}
// ---------- music: three moods, made live in the browser (nothing to download) ----------
const Music = {
  ctx: null, out: null, mood: 'off', timer: null, step: 0,
  start(mood) {
    mood = mood || settings.music || 'off'; this.stop(); this.mood = mood; if (mood === 'off' || !settings.sound) return;
    try { if (!this.ctx) { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } } catch (e) { return; }
    const c = this.ctx; if (c.state === 'suspended') c.resume();
    this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.linearRampToValueAtTime((settings.musicVol != null ? settings.musicVol : .35) * .5, c.currentTime + 2.5);
    const rev = c.createConvolver(), n = c.sampleRate * 2.6, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); } rev.buffer = b;
    const wet = c.createGain(); wet.gain.value = mood === 'floor' ? .5 : .32; this.dry = c.createGain(); this.dry.connect(this.out); this.dry.connect(rev); rev.connect(wet).connect(this.out); this.out.connect(c.destination);
    this.t0 = c.currentTime + .1; this.step = 0; this.bar = 0; this.tick();
  },
  stop() { clearTimeout(this.timer); if (this.out && this.ctx) { const o = this.out; o.gain.cancelScheduledValues(this.ctx.currentTime); o.gain.setTargetAtTime(0, this.ctx.currentTime, .4); setTimeout(() => o.disconnect(), 2000); } this.out = null; },
  setVol(v) { settings.musicVol = v; if (this.out && this.ctx) this.out.gain.setTargetAtTime(v * .5, this.ctx.currentTime, .2); },
  // an electric-piano voice (FM), a soft bass, brushes, bells and a pad
  ep(f, t, dur, vel = .14) { const c = this.ctx, o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain(), lp = c.createBiquadFilter();
    o.frequency.value = f; m.frequency.value = f * 14; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * .05, t + .5); m.connect(mg).connect(o.frequency);
    lp.type = 'lowpass'; lp.frequency.value = 2600; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .01); g.gain.exponentialRampToValueAtTime(vel * .35, t + .35); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.connect(lp).connect(g).connect(this.dry); o.start(t); m.start(t); o.stop(t + dur + .05); m.stop(t + dur + .05); },
  bass(f, t, dur, vel = .22) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 520;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(lp).connect(g).connect(this.out); o.start(t); o.stop(t + dur + .05); },
  brush(t, vel = .05, len = .09) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), hp = c.createBiquadFilter(); s.buffer = Snd.nb || (Snd.ok() && Snd.nb); if (!s.buffer) return;
    hp.type = 'highpass'; hp.frequency.value = 5200; g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); s.connect(hp).connect(g).connect(this.dry); s.start(t, Math.random() * .5, len + .05); },
  bell(f, t, vel = .05) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(.0004, t + 1.4); o.connect(g).connect(this.dry); o.start(t); o.stop(t + 1.5); },
  pad(fs, t, dur, vel = .045) { const c = this.ctx; for (const f of fs) for (const dt of [-6, 6]) { const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel / fs.length, t + dur * .35); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(lp).connect(g).connect(this.dry); o.start(t); o.stop(t + dur + .05); } },
  hz: m => 440 * Math.pow(2, (m - 69) / 12),
  // chord progressions (MIDI root and chord tones); lounge: ii-V-I-vi in a few keys, high roller: slow minor colours
  PROG: { lounge: [[50, [53, 57, 60, 64]], [55, [53, 57, 59, 64]], [48, [52, 55, 59, 62]], [57, [55, 60, 64, 67]], [52, [55, 59, 62, 65]], [57, [55, 59, 61, 64]], [50, [53, 57, 60, 64]], [55, [53, 56, 59, 64]]],
    high: [[45, [57, 60, 64, 71]], [41, [57, 60, 64, 69]], [43, [55, 59, 62, 66]], [40, [55, 59, 62, 67]]] },
  tick() {
    if (!this.out) return; const c = this.ctx, mood = this.mood, ahead = c.currentTime + 1.2;
    while (this.t0 < ahead) { const t = this.t0;
      if (mood === 'lounge') { const beat = 60 / 84, sw = beat * .62, P = this.PROG.lounge, [root, ch] = P[this.bar % P.length], s = this.step % 8;
        if (s === 0) { ch.forEach((m, i) => this.ep(this.hz(m), t + i * .012, beat * 3.6, .1)); }
        if (s === 5 && Math.random() < .6) ch.slice(1).forEach(m => this.ep(this.hz(m + 12), t, beat * 1.2, .05));
        if (s % 2 === 0) this.bass(this.hz(root - 12 + [0, 7, 12, 10][s / 2]), t, beat * .9);
        this.brush(t, s % 2 ? .02 : .04); if (s % 2 === 1) this.brush(t + sw - beat / 2, .015);
        if (Math.random() < .18) this.ep(this.hz(ch[Math.floor(Math.random() * 4)] + 12), t + beat * .5, beat * .9, .06);
        this.t0 += beat / 2 * (s % 2 ? .76 : 1.24); this.step++; if (this.step % 8 === 0) this.bar++;
      } else if (mood === 'high') { const beat = 60 / 62, P = this.PROG.high, [root, ch] = P[this.bar % P.length], s = this.step % 8;
        if (s === 0) { this.pad(ch.map(this.hz), t, beat * 8.2); this.bass(this.hz(root - 12), t, beat * 6, .18); }
        if (s % 2 === 1 && Math.random() < .55) this.ep(this.hz(ch[Math.floor(Math.random() * 4)] + (Math.random() < .5 ? 12 : 0)), t, beat * 2.2, .07);
        this.t0 += beat; this.step++; if (this.step % 8 === 0) this.bar++;
      } else { // the casino floor: a murmur of voices, distant machines, chips
        if (this.step % 8 === 0) { const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); s.buffer = Snd.nb || (Snd.ok() && Snd.nb); if (s.buffer) { s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 420 + Math.random() * 300; bp.Q.value = .7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 6.2); s.connect(bp).connect(g).connect(this.dry); s.start(t); s.stop(t + 6.4); } }
        if (Math.random() < .14) { const base = [72, 76, 79, 84][Math.floor(Math.random() * 4)]; [0, 4, 7, 12].forEach((d, i) => this.bell(this.hz(base + d), t + i * .09, .018)); }
        if (Math.random() < .2) for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.brush(t + i * .05, .03, .04);
        this.t0 += .8; this.step++; }
    }
    this.timer = setTimeout(() => this.tick(), 400);
  },
};
document.addEventListener('pointerdown', () => { if (settings.music && settings.music !== 'off' && !Music.out && SLOT) Music.start(); }, true);
function achCard(a) {
  const T = Ach.T(), p = E.achProgress(a, T), med = Ach.medal(a, p.step), pinned = T.pins.includes(a.id), wait = Ach.open(a.id);
  const rw = wait.length ? Ach.total(wait) : !p.done ? E.achReward(a, p.step + 1, Prog.level(), Prog.pr()) : null;
  const claimHTML = wait.length ? `<button class="achclaim" data-claim="${a.id}"><b>Claim</b><span>${money(rw.cash)} · ${rw.xp.toLocaleString('en-US')} XP</span></button>`
    : rw ? `<span class="achnext" title="What the next step pays at your level">Next: ${money(rw.cash)} · ${rw.xp.toLocaleString('en-US')} XP</span>` : '';
  const goal = p.done ? a.steps[a.steps.length - 1] : p.next, pct = p.done ? 100 : Math.min(100, Math.floor(p.n / goal * 100));
  const pips = a.steps.length > 1 ? `<span class="pips">${a.steps.map((x, i) => `<i class="${i <= p.step ? ['b', 's', 'g', 'p'][i] : ''}" title="${ACH_STEP[i]}: ${x.toLocaleString('en-US')}"></i>`).join('')}</span>` : '';
  return `<div class="achc${p.step >= 0 ? ' got' : ''}${p.done ? ' done' : ''}${wait.length ? ' claimable' : ''}"><img src="${ART['ach-' + med]}" alt="">
    <div class="achb"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span>
      <div class="achp"><i class="xpb"><i style="width:${pct}%"></i></i><em>${p.done ? 'Complete' : `${Math.min(p.n, goal).toLocaleString('en-US')} / ${goal.toLocaleString('en-US')}`}</em></div>
      <div class="achf">${pips}<span class="apts">${a.steps.length === 1 ? `${a.pts || 25} pts` : `${E.achPts(a, Math.min(p.step + 1, 3))} pts next`}</span>${p.step >= 0 ? `<button class="pin${pinned ? ' on' : ''}" data-pin="${a.id}" title="${pinned ? 'Unpin from your profile' : 'Pin to your profile'}">★</button>` : ''}</div>${claimHTML}</div></div>`;
}
function openAchievements(cat) {
  Ach.check(true); const T = Ach.T(), cats = Object.keys(E.ACH_CATS).filter(c => OPEN(c) || E.ACH.some(a => a.cat === c && T.got[a.id] != null)), tab = Math.max(0, cats.indexOf(cat || ''));
  const total = E.ACH.reduce((n, a) => n + a.steps.length, 0), got = E.ACH.reduce((n, a) => n + ((T.got[a.id] != null ? T.got[a.id] : -1) + 1), 0);
  const wait = Ach.unclaimed(), wt = Ach.total(wait);
  const head = `${wait.length ? `<div class="achall"><div><span class="eyebrow">Rewards waiting</span><b>${wait.length} to claim</b><small>${money(wt.cash)} and ${wt.xp.toLocaleString('en-US')} XP</small></div><button class="btn-g" id="ach-all">Claim all</button></div>` : ''}<div class="achhead"><div><span class="eyebrow">Achievement points</span><b>${T.pts.toLocaleString('en-US')}</b></div><div><span class="eyebrow">Steps earned</span><b>${got} / ${total}</b></div>
    <div class="pinned"><span class="eyebrow">Pinned to your profile</span>${T.pins.length ? T.pins.map(id => { const a = E.ACH.find(x => x.id === id); return a ? `<img src="${ART['ach-' + Ach.medal(a, T.got[a.id])]}" title="${esc(a.name)}">` : ''; }).join('') : '<small>Tap ★ on an earned achievement</small>'}</div></div>`;
  openModal('Achievements', cats.map(c => ({ name: E.ACH_CATS[c].replace('Ultimate Texas Hold’em', 'Hold’em').replace('Three Card Poker', 'Three Card'),
    html: () => head + `<div class="achgrid">${E.ACH.filter(a => a.cat === c).map(achCard).join('')}</div>`,
    after: el => { el.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => { Ach.pin(b.dataset.pin); openAchievements(c); });
      el.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => { Ach.claim(b.dataset.claim); openAchievements(c); });
      const all = el.querySelector('#ach-all'); if (all) all.onclick = () => { Ach.claim(); openAchievements(c); }; } })), tab);
}
// Unclaimed achievement rewards: a count on the menu's Achievements tile and a dot on the menu button
function achBadges() { const n = SLOT ? Ach.unclaimed().length : 0;
  document.querySelectorAll('.achn').forEach(e => { e.textContent = n || ''; e.classList.toggle('hidden', !n); });
  document.querySelectorAll('#lmenu, #lme, .sm-tabbar [data-go="menu"]').forEach(b => b.classList.toggle('dotted', !!n));
}
// A new reward: a card with its picture and rarity
function rwToast(k, it) {
  let box = $('#frtoasts'); if (!box) { box = h('div', 'frtoasts'); box.id = 'frtoasts'; document.body.appendChild(box); }
  const el = h('div', `frt rwt-card r-${rarK(it)}`); el.innerHTML = `<span class="rwtp">${rwPreview(k, it, true)}</span><span><small>New ${(E.COS_TYPES[k] || RW_TYPE[k]).toLowerCase().replace(/s$/, '').replace('trophie', 'trophy')} · ${RAR[it.r || 0].name}</small><b>${esc(it.name)}</b></span>`;
  box.appendChild(el); requestAnimationFrame(() => el.classList.add('in')); el.onclick = () => openProfile(1); Snd.tone && Snd.tone(1175, .1, .05);
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); }, 6000);
}
// Your profile: level, XP and everything the climb opens.
function openProfile(tab = 0) {
  const I = Prog.info(), lv = I.level, pct = I.max ? 100 : Math.floor(I.into / I.need * 100);
  const rows = [];
  for (const [k, l] of Object.entries(PROG.games)) { const [g, v] = k.split(':'); rows.push({ l, name: unlockName({ kind: 'game', game: g, variant: v || '' }) }); }
  PROG.tiers.forEach((t, i) => i && rows.push({ l: t.level, name: unlockName({ kind: 'tier', tier: i }) }));
  PROG.pokerLevels.forEach((l, i) => rows.push({ l, name: unlockName({ kind: 'poker', table: i }) }));
  PROG.card.cards.forEach((c, i) => i && rows.push({ l: c.level, name: unlockName({ kind: 'card', card: i }) }));
  rows.sort((a, b) => a.l - b.l);
  const GN = { bj: 'Blackjack', uth: 'Hold’em', rou: 'Roulette', bac: 'Baccarat', tcp: 'Three Card', djw: 'Joker Wild', hcf: 'Card Flush', pgp: 'Pai Gow', smt: 'Summit Stud', craps: 'Craps', poker: 'Poker', slot: 'Slots', ach: 'Achievement' };
  openModal('Your profile', [
    { name: 'Overview', html: () => `${profCard()}<div class="prof">${lvBadge(lv, 'huge', Prog.pr())}<div><span class="eyebrow">${Prog.pr() ? `${esc(prName(Prog.pr()))} · Prestige ${Prog.pr()}` : 'Your level'}</span><h2>Level ${lv}</h2><i class="xpb big"><i style="width:${pct}%"></i></i>
        <p class="note">${I.max ? 'You reached the top level: you can prestige.' : `${I.into.toLocaleString('en-US')} of ${I.need.toLocaleString('en-US')} XP to level ${lv + 1}`}</p></div></div>
      <div class="tiles">${tile(((econ.xpLife || 0) + (econ.xp || 0)).toLocaleString('en-US'), 'Lifetime XP')}${tile((econ.wins || 0).toLocaleString('en-US'), 'Winning rounds')}${tile(money(econ.bigWin || 0), 'Biggest win (profit)')}${tile(Card.info().name, 'Altitude Card')}${tile((Ach.T().pts || 0).toLocaleString('en-US'), 'Achievement points')}</div>${Ach.T().pins.length ? `<h4>Pinned achievements</h4><div class="pinrow">${Ach.T().pins.map(id => { const a = E.ACH.find(x => x.id === id); return a ? `<span class="pinb"><img src="${ART['ach-' + Ach.medal(a, Ach.T().got[a.id])]}" alt=""><b>${esc(a.name)}</b><small>${Ach.stepName(a, Ach.T().got[a.id])}</small></span>` : ''; }).join('')}</div>` : ''}<div class="row"><button class="btn-o" id="pf-ach">All achievements</button><button class="btn-o" id="pf-pr">Prestige</button></div>
      <h4>How XP works</h4><p class="note">Win a round, finish it with more money than you started, and you earn XP: 25 for the win plus about 100 more every time your profit doubles. Higher stakes multiply it: ${PROG.tiers.map(t => `${t.name} ${t.mult}×`).join(', ')}. Losses, pushes and ties earn nothing.${Prog.pr() ? ` Your ${Prog.pr()} prestige${Prog.pr() > 1 ? 's' : ''} make every win worth ${E.prXp(Prog.pr()).toFixed(2).replace(/0$/, '')}× the XP.` : ''}</p>
      ${(econ.xplog || []).length ? `<h4>Recent XP</h4><div class="scroll"><table class="t">${econ.xplog.slice(0, 12).map(x => `<tr><td>${GN[x.game] || x.game}</td><td>${x.bonus ? '' : signed$(x.profit || 0)}</td><td class="pos">+${x.xp.toLocaleString('en-US')} XP</td></tr>`).join('')}</table></div>` : ''}`, after: el => { const b = el.querySelector('#pf-ach'); if (b) b.onclick = () => openAchievements(); el.querySelector('#pf-pr').onclick = () => openPrestige(); } },
    { name: 'Rewards', html: () => rewardsHTML(), after: wireRewards },
    { name: 'Unlocks', html: () => `<div class="unl-open"><p class="note">Every game, table and card you can open, level by level.</p><button class="smc-go" id="pf-climb"><i>${SM_IC.mtn}</i><span>Open the climb</span></button></div>`, after: el => { el.querySelector('#pf-climb').onclick = openUnlocks; } },
  ], tab);
}
// Profile backgrounds are the casino's own rendered rooms and machines
const cosBg = id => ART['rkg-' + id] || ART[COS_BG[id] || 'menu-alpine'];
const COS_BG = { summit: 'menu-alpine', main: 'room-main', high: 'room-high', salon: 'room-salon', pres: 'room-pres', dragon: 'sl-bg-dragon', fire: 'sl-bg-fire', goal: 'sl-bg-goal', poker: 'pk-main-L', aurora: 'menu-alpine', stars: 'menu-alpine', neon: 'room-main', goldrush: 'room-pres', storm: 'menu-alpine', dragonfire: 'sl-bg-dragon' };
// Your card as other players see you: background, avatar with its border, name, title and nameplate
function profCard(c) {
  c = c || Cos.mine(); const sv = curSave() || {}, tl = Cos.title(c), lv = Prog.level();
  const ti = E.cosItem('t', c.t);
  return `<div class="profcard bgfx-${c.g}" style="--bg:url(${cosBg(c.g)})"><i class="bgo"></i><div class="pcin">${avatarHTML(sv.avatar, 'huge', c)}<div class="pcw">
    <b class="pcn">${esc(sv.name || 'Player')}</b>${tl ? `<span class="pct ${tCls(ti)}">${esc(tl)}</span>` : ''}
    <span class="pcplate"><span class="plate demo${c.n !== 'classic' ? ' np np-' + c.n : ''}"><span class="avw">${avatarHTML(sv.avatar, '', c)}${lvBadge(lv, 'corner', Prog.pr())}</span><span class="pnw"><span class="pn">${esc(sv.name || 'Player')}</span>${tl ? `<small class="ptl">${esc(tl)}</small>` : ''}</span><span class="pc">$1,250</span></span><em>Your seat at the tables</em></span>
  </div></div></div>`;
}
function rewardsHTML() {
  const c = Cos.mine(), own = Cos.own(), has = x => E.howOK(x.it.how, own), all = rwAll().filter(x => !x.it.rk || has(x)), got = all.filter(has).length;
  const byR = RAR.map((R, r) => `<span class="rcount r-${R.k}"><b>${all.filter(x => (x.it.r || 0) === r && has(x)).length}</b>/${all.filter(x => (x.it.r || 0) === r).length} ${R.name}</span>`).join('');
  const card = (k, it) => { const ok = E.howOK(it.how, own), wear = k in E.COS, on = wear && c[k] === it.id, pr = ok ? 1 : Cos.progress(it);
    return `<button class="rw r-${rarK(it)}${ok ? '' : ' lock'}${on ? ' on' : ''} rw-${k}" data-rw="${k}:${it.id}" ${ok ? '' : 'aria-disabled="true"'} title="${esc(Cos.how(it))}">
      <span class="rwp">${rwPreview(k, it)}</span>${rarTag(it)}<b>${esc(it.name)}</b><small>${on ? 'Wearing' : ok ? (wear ? 'Owned · tap to wear' : k === 'e' ? 'Use it at any table' : 'In your trophy case') : esc(Cos.how(it))}</small>${ok ? '' : `<i class="xpb"><i style="width:${Math.floor(pr * 100)}%"></i></i>`}</button>`; };
  const sec = k => { const items = (k === 'e' ? E.EMOTES : k === 'tr' ? E.TROPHIES : E.COS[k]).filter(it => !it.rk || E.howOK(it.how, own)), n = items.filter(it => E.howOK(it.how, own)).length;
    return `<h4 id="rw-${k}">${E.COS_TYPES[k] || RW_TYPE[k]} <i class="frc">${n}/${items.length}</i></h4><div class="rwgrid">${items.slice().sort((a, b) => (a.r || 0) - (b.r || 0)).map(it => card(k, it)).join('')}</div>`; };
  return profCard(c) + `<div class="rwsum"><p class="note">${got} of ${all.length} rewards earned. Rewards are only for show: they never change the games. Prestige ranks have 150 more. <button class="linkbtn" data-prs>See the ranks</button></p><div class="rcounts">${byR}</div></div>` +
    ['p', 'b', 't', 'n', 'g', 'w', 'e', 'tr'].map(sec).join('');
}
function wireRewards(el) {
  { const b = el.querySelector('[data-prs]'); if (b) b.onclick = () => openPrestige(1); }
  el.querySelectorAll('[data-fx]').forEach(f => f.onclick = e => { e.stopPropagation(); if (f.dataset.fx !== 'none') winFx(f, f.dataset.fx, true); });
  el.querySelectorAll('[data-rw]').forEach(b => b.onclick = () => { const [k, id] = b.dataset.rw.split(':');
    if (!(k in E.COS)) { if (b.classList.contains('lock')) toast(Cos.how(k === 'e' ? E.EMOTES.find(x => x.id === id) : E.TROPHIES.find(x => x.id === id)) + ' to earn this.'); return; }
    if (!Cos.equip(k, id)) { toast(Cos.how(E.cosItem(k, id)) + ' to earn this.'); return; } Snd.click ? Snd.click() : Snd.chip && Snd.chip(1);
    if (k === 'w' && id !== 'none') winFx(b, id, true);
    const pane = b.closest('.tb'), y = pane.scrollTop; pane.innerHTML = rewardsHTML(); wireRewards(pane); pane.scrollTop = y; });
}
// The climb: every unlock on one left-to-right track with a picture for each, like a game's level track.
function unlockCard(o) {
  const GNAME = { bj: 'Blackjack', uth: 'Ultimate Texas Hold’em', bac: 'Baccarat', craps: 'Craps', tcp: 'Three Card Poker', djw: 'Deuces & Joker Wild', hcf: 'High Card Flush', pgp: 'Pai Gow Poker', smt: 'Summit Stud', rou: 'Roulette', poker: 'Texas Hold’em poker' };
  if (o.kind === 'game') { const g = pieceOf(o.game, o.variant || (o.game === 'bj' ? 'std' : '')); return { kind: g.k === 'slot' ? 'Slot machine' : 'New game', title: g.name, sub: gameLine(g), img: ART['room-main'], over: ART['gp-' + g.art], cls: 'cl-tier' }; }
  if (o.kind === 'tier') { const t = PROG.tiers[o.tier], b = BANDS[o.tier]; return { kind: 'Stakes', title: `${t.name} tables`, sub: `${money(t.min)} minimum · ${t.mult}× XP`, img: ART['room-' + ({ normal: 'main', high: 'high', mega: 'salon', pres: 'pres' })[b]], over: ART['medal-' + b], cls: 'cl-tier' }; }
  if (o.kind === 'poker') { const T = Poker.PK_TIERS[o.table]; return { kind: 'Poker table', title: `$${T.bb >= 1000 ? (T.sb / 1000).toLocaleString('en-US') + 'K' : T.sb}/$${T.bb >= 1000 ? (T.bb / 1000).toLocaleString('en-US') + 'K' : T.bb} · ${T.name}`, sub: `Buy in ${money(T.min)}–${money(T.max)}`, img: ART['room-main'], over: ART['chip-' + (DENOMS.find(d => d.v <= T.bb && ART['chip-' + d.v]) || { v: 1 }).v], cls: 'cl-pk' }; }
  if (o.kind === 'card') { const C = PROG.card.cards[o.card]; return { kind: 'Altitude Card', title: `${C.name} card`, sub: `${money(C.line)} credit line`, img: null, over: ART['card-' + C.name.toLowerCase()], cls: 'cl-cc' }; }
  return { kind: '', title: '', sub: '' };
}
function openUnlocks() {
  closeModal(); const old = $('#climb'); if (old) old.remove();
  const I = Prog.info(), lv = I.level, xp = econ.xp || 0, steps = [];
  const pr = Prog.pr(), K = Prog.keys(), nR = E.prRank(pr + 1), setCard = c => ({ kind: `${E.prRank(pr).name} set`, title: c.name, sub: `New ${E.COS_TYPES[c.type].toLowerCase().replace(/s$/, '')}`, img: ART['rkg-x' + E.prRank(pr).n], html: rwPreview(c.type, E.cosItem(c.type, c.id), true), cls: 'cl-tier cl-rk' });
  for (let l = 1; l <= 100; l++) { const o = E.unlocksAt(l), c = pr ? E.cosAt(l, pr) : []; if (o.length || c.length) steps.push({ l, items: c.map(setCard).concat(o.map(x => Object.assign(unlockCard(x), { key: keyOpen(x) }))) }); }
  steps.push({ l: 100, apex: true, items: [{ kind: `Prestige ${pr + 1}`, title: prName(pr + 1), sub: `${prBig(E.prPrize(pr + 1))} prize, a key and a new climb`, img: ART['rkg-x' + nR.n], over: ART['pfp-x' + nR.n], cls: 'cl-tier cl-apex cl-rk' }] });
  const next = steps.find(st => st.l > lv);
  const el = h('div', 'climb'); el.id = 'climb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The climb: unlocks by level');
  const card = (st, it) => { const open = lv >= st.l || it.key, nx = next && st === next;
    return `<article class="cl-c ${it.cls || ''}${open ? ' is-open' : ''}${nx ? ' is-next' : ''}${!open && !nx ? ' is-lock' : ''}">
      <div class="cl-im">${it.img ? `<img class="bg" src="${it.img}" alt="" draggable="false">` : ''}${it.over ? `<img class="ov" src="${it.over}" alt="" draggable="false">` : ''}${it.html ? `<span class="cl-pv">${it.html}</span>` : ''}${it.tag ? `<span class="cl-tag">${esc(it.tag)}</span>` : ''}
        ${open ? `<span class="cl-st ok">✓ ${it.key ? 'Open for good' : 'Unlocked'}</span>` : nx ? '<span class="cl-st nx">Next</span>' : `<span class="cl-st lk">${IC_LOCK}</span>`}</div>
      <div class="cl-tx"><small>${esc(it.kind)}</small><b>${esc(it.title)}</b><span>${esc(it.sub)}</span></div></article>`; };
  el.innerHTML = `<div class="cl-bg"></div><header class="cl-h"><div><small class="sm-eyb">${pr ? `The climb · Prestige ${pr}` : 'The climb'}</small><h2>Level ${lv} <em>· ${(lv * 100).toLocaleString('en-US')} m</em></h2>
      <p>${next ? `Next unlock at level ${next.l}: <b>${esc(next.items[0].title)}</b> · ${(E.xpToReach(next.l) - xp).toLocaleString('en-US')} XP to go` : 'Everything is unlocked. You can prestige.'}</p></div>
      <div class="cl-nav"><button class="cl-arr" data-d="-1" aria-label="Scroll left">‹</button><button class="cl-arr" data-d="1" aria-label="Scroll right">›</button><button class="cl-x" aria-label="Close">✕</button></div></header>
    <div class="cl-track" tabindex="0">${steps.map(st => `<section class="cl-step${lv >= st.l ? ' is-open' : ''}${next && st === next ? ' is-next' : ''}" data-l="${st.l}">
        <div class="cl-cards">${st.items.map(it => card(st, it)).join('')}</div>
        <div class="cl-node"><span class="cl-line"></span>${lvBadge(st.l, 'node', pr)}<b>Level ${st.l}</b>${next && st === next && !I.max ? `<i class="xpb"><i style="width:${Math.floor(Math.max(0, Math.min(1, (xp - E.xpToReach(lv)) / Math.max(1, E.xpToReach(st.l) - E.xpToReach(lv)))) * 100)}%"></i></i>` : ''}</div></section>`).join('')}
      <div class="cl-end"></div></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  const tr = el.querySelector('.cl-track'), close = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 260); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { tr.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * tr.clientWidth * .6, behavior: 'smooth' }); e.preventDefault(); } };
  document.addEventListener('keydown', key); el.querySelector('.cl-x').onclick = close;
  el.querySelectorAll('.cl-arr').forEach(b => b.onclick = () => tr.scrollBy({ left: +b.dataset.d * tr.clientWidth * .7, behavior: 'smooth' }));
  tr.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { tr.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  let drag = null; // drag to scroll with a mouse; touch scrolls natively
  tr.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, s: tr.scrollLeft, moved: false }; });
  addEventListener('pointermove', e => { if (!drag) return; const d = e.clientX - drag.x; if (Math.abs(d) > 4) drag.moved = true; tr.scrollLeft = drag.s - d; });
  addEventListener('pointerup', () => { drag = null; });
  const opens = el.querySelectorAll('.cl-step.is-open'), focus = el.querySelector('.cl-step.is-next') || opens[opens.length - 1];
  if (focus) tr.scrollLeft = Math.max(0, focus.offsetLeft - tr.clientWidth * (innerWidth < 700 ? .06 : .3));
}
const signed$ = n => (n >= 0 ? '+' : '−') + money(Math.abs(n));
// The 1.18 welcome: shown once per save after the fresh start.
let welcomedNow = false; // the welcome was just shown: corner cards wait for the next visit
function openWelcome() {
  const reset = !!econ.fresh; econ.welcomed = true; econ.fresh = false; save(); welcomedNow = true;
  openModal(reset ? 'Welcome to the new Altitude' : 'How the climb works', [{ name: 'Start', html: () => `<div class="prof">${lvBadge(1, 'huge')}<div><span class="eyebrow">${reset ? 'Fresh start' : 'Base camp'}</span><h2>Level 1 · ${money(START_CASH)}</h2></div></div>
    <p>${reset ? 'Everyone starts over in this update. ' : ''}Win rounds to earn XP, level up, and open new games, bigger tables and better credit.</p>
    <ul class="welc"><li><b>XP comes from profit.</b> A round counts when you finish it ahead. High Roller tables pay 2× XP, Mega 5×, the Presidential Suite 10×.</li>
      <li><b>Games open as you climb.</b> Blackjack first; slots at level 4, Hold’em at 6, poker at 14, roulette at 18.</li>
      <li><b>The Bank has your Altitude Card.</b> Borrow when you need to, ${money(CARD.cards[0].line)} to start, and pay it back to grow your line.</li>
      <li><b>${money(ALLOW())} free every hour</b> at the Cashier (it grows as you level up), so you can always play.</li></ul>
    <div class="row end"><button class="btn-g" id="wl-go">Let’s go</button></div>`, after: el => el.querySelector('#wl-go').onclick = () => closeModal() }]);
}
// Test build only: jump around the climb without playing it.
function openTestTools() {
  openModal('Test tools', [{ name: 'Test build', html: () => `<p class="note">${TEST ? 'These only exist in the test build. Saves here are separate from your real game.' : 'Only browsers opened with your secret tools link see these. They change this save for real.'}</p>
    <h4>Level</h4><div class="row"><input id="tt-lv" type="number" min="1" max="100" value="${Prog.level()}" class="fld"><button class="btn-g" id="tt-set">Set level</button>${[5, 15, 35, 65, 100].map(l => `<button class="btn-o sm" data-lv="${l}">${l}</button>`).join('')}<button class="btn-o sm" id="tt-xp">+5,000 XP</button></div>
    <h4>Prestige</h4><div class="row"><input id="tt-pr" type="number" min="0" max="99" value="${Prog.pr()}" class="fld"><button class="btn-g" id="tt-prs">Set prestige</button><button class="btn-o sm" id="tt-prr">Go to level 100, ready to prestige</button></div>
    <h4>Money</h4><div class="row">${[10000, 1000000, 100000000].map(v => `<button class="btn-o sm" data-cash="${v}">+${money(v)} cash</button>`).join('')}</div>
    <h4>Altitude Card</h4><div class="row"><button class="btn-o sm" id="tt-wait">Skip the 5-minute wait</button><button class="btn-o sm" id="tt-late">Make open draws late</button><button class="btn-o sm" id="tt-clear">Clear the balance</button></div>
    <h4>Achievements</h4><div class="row"><button class="btn-o sm" id="tt-near">Bring every achievement one win from its next step</button><button class="btn-o sm" id="tt-achclear">Clear achievements</button></div>
    <h4>Friends</h4><div class="row"><button class="btn-o sm" id="tt-pal">Add a test friend (sends a request, sits at a private blackjack table, invites you)</button></div>
    <h4>This save</h4><div class="row"><button class="btn-o sm bad" id="tt-fresh">Run the fresh start again</button></div>`,
    after: el => {
      const lvTo = l => { Prog.set(E.xpToReach(Math.max(1, Math.min(100, l)))); toast(`Now level ${Prog.level()}.`, true); closeModal(); renderLobby(); };
      el.querySelector('#tt-set').onclick = () => lvTo(+el.querySelector('#tt-lv').value || 1);
      el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => lvTo(+b.dataset.lv));
      el.querySelector('#tt-prs').onclick = () => { econ.pr = Math.max(0, Math.min(99, +el.querySelector('#tt-pr').value | 0)); econ.keys = Prog.keys(); econ.msPaid = []; Cos.scan(true); save(); Prog.sendLvl(); renderXP(); closeModal(); renderLobby(); toast(`Now Prestige ${Prog.pr()}.`, true); };
      el.querySelector('#tt-prr').onclick = () => { Prog.set(E.xpToReach(100)); closeModal(); renderLobby(); openPrestige(); };
      el.querySelector('#tt-xp').onclick = () => { Prog.add(5000, { game: 'test', profit: 0 }); closeModal(); renderLobby(); };
      el.querySelectorAll('[data-cash]').forEach(b => b.onclick = () => { creditWallet(+b.dataset.cash, `${money(+b.dataset.cash)} added.`); closeModal(); renderLobby(); });
      el.querySelector('#tt-wait').onclick = () => { Card.st().last = 0; save(); toast('Card wait cleared.', true); };
      el.querySelector('#tt-late').onclick = () => { for (const d of Card.st().open || []) d.at = Date.now() - CARD.onTime - 1000; Card.sweep(); save(); toast('Open draws are now late: the streak resets.', true); };
      el.querySelector('#tt-clear').onclick = () => { econ.debt = 0; Card.st().open = []; Card.st().frozen = false; save(); toast('Card balance cleared.', true); renderLobby(); };
      el.querySelector('#tt-near').onclick = () => { const T = Ach.T(); Ach.check(true); for (const a of E.ACH) { const p = E.achProgress(a, T); if (p.done) continue; const g = p.next - 1; if (a.kind === 'max') T.mx[a.key] = g; else if (a.kind === 'streak') T.sk[a.key] = { cur: g, best: g }; else if (a.kind === 'set') T.set[a.key] = Array.from({ length: g }, (_, i) => String(i)); else T.c[a.key] = g; } save(); toast('Every achievement is one step away.', true); };
      el.querySelector('#tt-achclear').onclick = () => { econ.ach = null; save(); toast('Achievements cleared.', true); };
      el.querySelector('#tt-pal').onclick = () => { closeModal(); toast('A test friend is on the way: watch for the request.', true); testPal(); };
      el.querySelector('#tt-fresh').onclick = () => { econ.season = 0; save(); loadSlot(); closeModal(); renderLobby(); };
    } }]);
}
// the test build only: a pretend player on the in-page casino, so friends can be tried without a second person
function testPal() {
  Friends.ensure(); if (!Friends.live() || !TEST_LOBBY) { setTimeout(testPal, 150); return; }
  const n = testPal.n = (testPal.n || 0) + 1, name = ['Sam', 'Riley', 'Jordan', 'Casey'][(n - 1) % 4], pid = 'ptestpal' + n + rhex(4), me = profile().pid, L = TEST_LOBBY;
  L.hello({ pid, secret: rhex(12), name, avatar: avatarOf((n * 7) % AVATARS.length), lvl: 25 + n * 5 }, () => {});
  L.handle(pid, { t: 'fr', op: 'sync', ids: [me] });
  L.handle(pid, { t: 'create', game: 'bj', name: `${name}’s table`, isPublic: false, limitIdx: 0, rules: {}, buyIn: 0 });
  setTimeout(() => L.handle(pid, { t: 'fr', op: 'add', pid: me }), 900);
  let tries = 0; const inv = () => { if (L.mutual(pid, me)) setTimeout(() => L.handle(pid, { t: 'fr', op: 'invite', pid: me }), 3000); else if (++tries < 60) setTimeout(inv, 2000); }; inv();
}
function renderLobbyIfOpen() { if (!S.game && !$('#lobby').classList.contains('hidden') && $('#modal').classList.contains('hidden')) renderLobby(); }

/* ---------- the Altitude Card: the casino's credit line (replaces the ATM) ---------- */
const CARD = PROG.card;
const Card = {
  st() { return econ.card || (econ.card = { tier: 0 }); },
  tier() { return Math.min(this.st().tier | 0, CARD.cards.length - 1); },
  info() { return CARD.cards[this.tier()]; },
  key() { return this.info().name.toLowerCase(); },
  line() { return m2(this.info().line * (1 + Math.min(CARD.boostCap, this.st().boost || 0))); },
  owed() { return m2(econ.debt || 0); },
  maxDraw() { return Math.floor(this.line() * CARD.draw); },
  waitLeft() { return Math.max(0, (this.st().last || 0) + CARD.wait - Date.now()); },
  room() { return Math.max(0, Math.floor((this.line() - this.owed()) / (1 + CARD.fee) + 1e-9)); },
  frozen() { const c = this.st(); if (c.frozen && this.owed() < this.line() * CARD.resume) { c.frozen = false; save(); } return !!c.frozen; },
  sweep() { const c = this.st(), now = Date.now(); for (const d of c.open || []) if (!d.late && d.owed > 0.004 && now > d.at + CARD.onTime) { d.late = true; c.streak = 0; } },
  why() { // why a draw can't happen now, or null
    this.sweep(); if ((econ.savings || 0) > 0.004) return 'Your Vault comes first: take cash out of it.';
    if (this.frozen()) return `Your card is maxed out. Pay it below ${money(this.line() * CARD.resume)} to draw again.`;
    if (this.room() < 1) return 'Your credit line is full.';
    const w = this.waitLeft(); if (w > 0) { const sec = Math.ceil(w / 1000); return `Next draw in ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}.`; }
    return null;
  },
  limit() { return Math.min(this.maxDraw(), this.room()); },
  // Draw cash on the card. A 5% fee goes on top of what you owe.
  draw(amount, why = 'Card draw') {
    if (this.why()) return 0; amount = Math.floor(Math.min(amount, this.limit())); if (!(amount >= 1)) return 0;
    const owed = m2(amount * (1 + CARD.fee)), c = this.st(); econ.debt = m2(this.owed() + owed); wallet = m2(wallet + amount); c.last = Date.now();
    (c.open || (c.open = [])).push({ at: Date.now(), owed }); if (this.owed() >= this.line() - 0.5) c.frozen = true;
    this.log(why, amount, 'out', `+${money(m2(owed - amount))} fee`); save(); return amount;
  },
  // Paying down the balance, oldest draw first. A draw cleared within 24 hours grows the on-time streak.
  apply(amount) {
    const c = this.st(), now = Date.now(); let left = m2(Math.min(amount, this.owed())); econ.debt = m2(this.owed() - left);
    for (const d of c.open || []) { if (!(left > 0)) break; const t = Math.min(left, d.owed); d.owed = m2(d.owed - t); left = m2(left - t);
      if (d.owed <= 0.004 && !d.late && now <= d.at + CARD.onTime) { c.streak = (c.streak || 0) + 1; if (c.streak % CARD.streak === 0 && (c.boost || 0) < CARD.boostCap) { c.boost = m2(Math.min(CARD.boostCap, (c.boost || 0) + CARD.boost)); toast(`On-time streak of ${c.streak}: your credit line grew to ${money(this.line())}.`, true); } } }
    c.open = (c.open || []).filter(d => d.owed > 0.004); if (!(econ.debt > 0)) { econ.debt = 0; c.open = []; }
  },
  pay(amount) { // from cash first, then chips in your tray
    amount = m2(Math.min(amount, this.owed(), depositable())); if (!(amount > 0)) return 0;
    const fromChips = m2(Math.max(0, amount - wallet)); if (fromChips > 0) { const r = takeChips(chips, fromChips); if (!r) return 0; chips = cleanChips(chips); wallet = m2(wallet + fromChips); }
    wallet = m2(wallet - amount); this.apply(amount); this.log('Card payment', amount, 'in'); this.checkUpgrade(true); save(); return amount;
  },
  collect(cash) { // the house collects first: a share of every chip cash-out while you owe
    if (!(this.owed() > 0)) return 0; const take = m2(Math.min(this.owed(), Math.floor(cash * CARD.collect * 100) / 100)); if (!(take > 0)) return 0;
    this.apply(take); this.log('Collected at the cage', take, 'in'); return take;
  },
  checkUpgrade(announce) {
    if (!SLOT) return; const c = this.st(), lv = Prog.level(); let t = this.tier();
    while (t + 1 < CARD.cards.length && lv >= CARD.cards[t + 1].level && this.owed() < CARD.upgradeUnder * CARD.cards[t].line * (1 + Math.min(CARD.boostCap, t === this.tier() ? c.boost || 0 : 0))) t++;
    if (t > this.tier()) { c.tier = t; c.boost = 0; save(); if (announce) toast(`Your Altitude Card is now ${CARD.cards[t].name}: a ${money(CARD.cards[t].line)} line.`, true); }
  },
  log(why, amount, kind, note) { econ.bank = [{ t: Date.now(), amount: m2(amount), why, kind, note }].concat(econ.bank || []).slice(0, 60); },
};
// The Vault (savings): yours, free to put in and take out.
function vaultIn(amount) { amount = m2(Math.min(amount, depositable())); if (!(amount > 0)) return 0; const fromChips = m2(Math.max(0, amount - wallet)); if (fromChips > 0) { const r = takeChips(chips, fromChips); if (!r) return 0; chips = cleanChips(chips); wallet = m2(wallet + fromChips); } wallet = m2(wallet - amount); econ.savings = m2((econ.savings || 0) + amount); Card.log('Into the Vault', amount, 'in'); save(); return amount; }
function vaultOut(amount) { amount = m2(Math.min(amount, econ.savings || 0)); if (!(amount > 0)) return 0; econ.savings = m2(econ.savings - amount); wallet = m2(wallet + amount); Card.log('Out of the Vault', amount, 'out'); save(); return amount; }

/* ---------- the test build: "online" tables run inside the page on their own lobby, never on the casino server ---------- */
let TEST_LOBBY = null;
class TestConn {
  constructor() { this.kind = 'online'; this.url = 'test'; this.handlers = new Set(); this.status = 'offline'; this.closed = false; }
  on(h) { this.handlers.add(h); return this; }
  emit(m) { const c = JSON.parse(JSON.stringify(m)); setTimeout(() => { for (const h of this.handlers) h(c); }, 0); }
  open() { const p = profile(); this.pid = p.pid; if (!TEST_LOBBY) TEST_LOBBY = new Host.Lobby(Host.realClock, {}); this.lobby = TEST_LOBBY;
    setTimeout(() => { this.status = 'online'; for (const h of this.handlers) h({ t: '_status', status: 'online' }); this.lobby.hello(Object.assign({ v: PROTOCOL, lvl: Prog.level(), pr: Prog.pr(), keys: Prog.keys() }, p, { cos: Cos.mine() }), m => { if (!this.closed) this.emit(m); }); }, 30); return this; }
  send(m) { const c = JSON.parse(JSON.stringify(m)); setTimeout(() => this.lobby && !this.closed && this.lobby.handle(this.pid, c), 0); }
  close() { this.closed = true; this.status = 'offline'; }
}
function earnComps(theo, wagered) { const c = Math.max(0, Math.min(wagered * COMP_PER_BET, theo * COMP_CAP)); econ.comps = Math.round((econ.comps + c) * 10000) / 10000; }

/* ---------- sound: soft synthesised effects through one gentle master bus ---------- */
const Snd = {
  ctx: null, bus: null, nb: null,
  ok() {
    if (!settings.sound) return null;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      const c = this.ctx;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500; lp.Q.value = 0.5;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.vol = c.createGain(); this.vol.gain.value = settings.volume;
      lp.connect(comp).connect(this.vol).connect(c.destination); this.bus = lp;
      const n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0); let last = 0;
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = w * 0.6 + last * 2.2; } // slightly pink noise
      this.nb = b;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  setVolume(v) { settings.volume = v; if (this.vol) this.vol.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); },
  burst(at, { f0, f1, q = 1, dur = 0.08, gain = 0.2, attack = 0.003 }) {
    const c = this.ok(); if (!c) return; const t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.nb; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random() * 0.5, dur + 0.05);
  },
  tone(at, freq, { dur = 0.5, gain = 0.04, attack = 0.012, type = 'sine' } = {}) {
    const c = this.ok(); if (!c) return; const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
  },
  card() { this.burst(0, { f0: 2200, f1: 700, q: 0.7, dur: 0.11, gain: 0.16, attack: 0.006 }); },
  flip() { this.burst(0, { f0: 1600, f1: 900, q: 0.9, dur: 0.07, gain: 0.1 }); },
  chip(n = 2) { // clay chips touching: short, rounded clicks
    let at = 0;
    for (let i = 0; i < Math.min(n, 4); i++) { const f = 2300 + Math.random() * 500; this.burst(at, { f0: f, q: 5, dur: 0.045, gain: 0.12, attack: 0.002 }); this.burst(at + 0.004, { f0: 900, q: 1.2, dur: 0.035, gain: 0.05 }); at += 0.035 + Math.random() * 0.03; }
  },
  shuffle() { for (let i = 0; i < 22; i++) { const env = Math.sin(Math.PI * i / 22); this.burst(i * 0.032, { f0: 1900 + Math.random() * 500, q: 1, dur: 0.03, gain: 0.03 + 0.05 * env }); } },
  win() { [523.25, 659.25, 783.99].forEach((f, i) => this.tone(i * 0.09, f, { dur: 0.7, gain: 0.035 })); this.tone(0.27, 1046.5, { dur: 0.9, gain: 0.02 }); },
  lose() { this.tone(0, 196, { dur: 0.22, gain: 0.025, attack: 0.02 }); },
  cash() { this.burst(0, { f0: 1200, f1: 2400, q: 0.6, dur: 0.18, gain: 0.07, attack: 0.03 }); },
  roll(sec) { // a roulette ball circling the wooden track, slowing down
    const c = this.ok(); if (!c) return; const t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(380, t + sec);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.25); g.gain.setValueAtTime(0.05, t + sec * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.setValueAtTime(9, t); lfo.frequency.linearRampToValueAtTime(2.2, t + sec); lg.gain.value = 0.018; lfo.connect(lg).connect(g.gain);
    s.connect(f).connect(g).connect(this.bus); s.start(t); s.stop(t + sec + 0.1); lfo.start(t); lfo.stop(t + sec + 0.1);
  },
  clack(v = 0.5) { this.burst(0, { f0: 3200, f1: 1800, q: 2.5, dur: 0.035, gain: 0.05 + 0.1 * v }); this.burst(0.018, { f0: 2400, q: 2, dur: 0.03, gain: 0.04 * v }); },
  jackpot(big) { const notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568] : [659.25, 783.99, 1046.5]; notes.forEach((f, i) => this.tone(i * 0.08, f, { dur: 0.6, gain: 0.03 })); if (big) for (let i = 0; i < 14; i++) this.burst(0.5 + i * 0.07, { f0: 3500 + Math.random() * 1500, q: 3, dur: 0.05, gain: 0.03 }); },
};

/* ---------- cards: a real casino deck ---------- */
// Faces are a traditional English-pattern deck (Adrian Kennard's public-domain artwork, CC0) with big casino
// indices added (art/cards.py). Each face is drawn once as an image and reused, which keeps the table fast.
const SUITCOL2 = ['#161616', '#c8102e', '#c8102e', '#161616'];
const SUITCOL4 = ['#161616', '#c8102e', '#1d5fc4', '#0f7a35'];
const suitCol = s => (settings.fourColor ? SUITCOL4 : SUITCOL2)[s];
const cardURL = {};
const svgSrc = {}; // the drawing behind every card picture, so one that fails to load can be drawn another way
const svgURL = svg => { const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); svgSrc[u] = svg; return u; };
// Some windows (file previews, strict app browsers) refuse pictures made on the spot. A card must never be blank: try the same
// drawing as a data address, and if that is refused too, put the drawing itself in the page.
let svgN = 0;
document.addEventListener('error', e => {
  const i = e.target; if (!i || i.tagName !== 'IMG' || !i.classList.contains('cimg')) return; const svg = i._svg || svgSrc[i.getAttribute('src')]; if (!svg) return;
  if (!i._svg) { i._svg = svg; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); return; }
  const n = 'c' + (++svgN) + '-', d = document.createElement('div'); d.innerHTML = svg.replace(/\bid="([^"]+)"/g, `id="${n}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${n}$1)`).replace(/href="#([^"]+)"/g, `href="#${n}$1"`); const el = d.querySelector('svg'); if (!el) return; el.setAttribute('class', 'cimg'); el.style.setProperty('--ink', 'initial'); if (i.parentNode) i.replaceWith(el);
}, true);
function cardFace(c) {
  const four = settings.fourColor && c !== 52 && E.suitOf(c) >= 2, k = c + (four ? 'f' : '');
  if (!cardURL[k]) {
    let svg = CARDART[c];
    if (four) { // four-color deck: diamonds blue, clubs green (pips and indices; court figures keep their colors)
      const s = E.suitOf(c), from = SUITCOL2[s], to = SUITCOL4[s], court = E.rankOf(c) >= 9 && E.rankOf(c) <= 11;
      svg = court ? svg.split(`var(--ink,${from})`).join(to) : svg.split(from).join(to);
    }
    cardURL[k] = svgURL(svg);
  }
  return cardURL[k];
}
function cardSVG(c) { return `<img class="cimg" src="${cardFace(c)}" alt="" draggable="false">`; }
// The back: an original Altitude design. A fine engraved rosette on the house color, a white border,
// and the mountain mark in a medallion, like a casino's own branded decks.
const backURL = {};
function backSVG(col) { return `<img class="cimg" src="${backImg(col)}" alt="" draggable="false">`; }
function backImg(col) {
  if (!backURL[col]) {
    let ros = ''; for (let i = 0; i < 36; i++) ros += `<ellipse cx="125" cy="175" rx="92" ry="34" transform="rotate(${i * 5} 125 175)"/>`;
    let ros2 = ''; for (let i = 0; i < 24; i++) ros2 += `<ellipse cx="125" cy="175" rx="58" ry="22" transform="rotate(${i * 7.5} 125 175)"/>`;
    let lat = ''; for (let i = -350; i < 600; i += 11) lat += `M${i} 0l350 350M${i} 350l350-350`;
    const corner = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0h26M0 0v26" stroke="#f4e6c4" stroke-width="1.6" fill="none"/><path d="M6 6h12M6 6v12" stroke="#f4e6c4" stroke-width=".8" fill="none" opacity=".7"/><circle cx="6" cy="6" r="1.8" fill="#f4e6c4"/></g>`;
    backURL[col] = svgURL(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" preserveAspectRatio="none">
      <rect width="250" height="350" rx="16" fill="#fbf9f3"/><rect x="11" y="11" width="228" height="328" rx="9" fill="${col}"/>
      <clipPath id="k"><rect x="11" y="11" width="228" height="328" rx="9"/></clipPath>
      <g clip-path="url(#k)"><path d="${lat}" stroke="#000" stroke-opacity=".16" stroke-width="3.2" fill="none"/><path d="${lat}" stroke="#fff" stroke-opacity=".2" stroke-width=".7" fill="none"/>
      <radialGradient id="v" cx=".5" cy=".5" r=".7"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient><rect width="250" height="350" fill="url(#v)"/></g>
      <rect x="18" y="18" width="214" height="314" rx="6" fill="none" stroke="#f4e6c4" stroke-width="1.4"/><rect x="22" y="22" width="206" height="306" rx="4" fill="none" stroke="#f4e6c4" stroke-opacity=".45" stroke-width=".6"/>
      ${corner(28, 28, 0)}${corner(222, 28, 90)}${corner(222, 322, 180)}${corner(28, 322, 270)}
      <g fill="none" stroke="#f4e6c4" stroke-opacity=".38" stroke-width=".55">${ros}</g><g fill="none" stroke="#f4e6c4" stroke-opacity=".5" stroke-width=".5">${ros2}</g>
      <circle cx="125" cy="175" r="38" fill="${col}" stroke="#f4e6c4" stroke-width="2"/><circle cx="125" cy="175" r="33" fill="none" stroke="#f4e6c4" stroke-opacity=".6" stroke-width=".7"/>
      <path d="M102.5 190.3 111.2 175.5 114.9 179.7 118.6 190.3zM147.5 190.3 139.7 172.3 136.5 176.5 131.9 190.3z" fill="#f4e6c4" fill-opacity=".62"/><path d="M110.7 190.3 124.3 159.0 125.7 159.0 139.3 190.3 134.2 190.3 129.8 179.9 120.2 179.9 115.8 190.3zM122.0 175.5 125.0 168.2 128.0 175.5z" fill="#f4e6c4" fill-rule="evenodd"/><path d="M121.9 166.1 124.3 159.0 125.7 159.0 128.1 166.1 126.6 165.0 125.0 166.6 123.6 164.7z" fill="#fff"/><path d="M98 193.8h54" stroke="#f4e6c4" stroke-width="1.2"/></svg>`); // the summit emblem (same outline as the 3D logo)
  }
  return backURL[col];
}
function makeCard(c, up, back) {
  const el = h('div', 'card');
  el.innerHTML = `<div class="flip${up ? ' up' : ''}"><div class="face front">${c == null ? '' : cardSVG(c)}</div><div class="face back">${backSVG(back)}</div></div>`;
  el._c = c; return el;
}
// Turning a card lifts it off the felt for a moment, the way a dealer's hand does.
const flipUp = (el, up = true) => {
  const f = el.firstChild; if (f.classList.contains('up') === up) return; f.classList.toggle('up', up);
  if (el.isConnected && settings.speed > 0.3) el.animate([{ scale: 1 }, { scale: 1.09, offset: 0.45 }, { scale: 1 }], { duration: 400 * settings.speed, easing: 'ease-out' });
};

/* ---------- material textures (art/textures.py), shared by every table drawing ---------- */
(function addTextures() {
  const d = document.querySelector('#defs defs'); if (!d) return;
  const pat = (id, img, sz, extra = '') => `<pattern id="${id}" width="${sz}" height="${sz}" patternUnits="userSpaceOnUse"${extra}><image href="${ART[img]}" width="${sz}" height="${sz}"/></pattern>`;
  d.insertAdjacentHTML('beforeend', pat('txFelt', 'felt', 300) + pat('txLeather', 'leather', 220) + pat('txWood', 'wood', 420, ' patternTransform="scale(1 .5)"')
    + '<radialGradient id="lampPool" cx=".5" cy=".32" r=".75"><stop offset="0" stop-color="#fff2d6" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>');
  for (const k in ART) if (!/^s[aw]-/.test(k)) document.documentElement.style.setProperty('--art-' + k, `url(${ART[k]})`);
  // The web page links its pictures (build.py): once the menu is up, fetch the rest quietly, four at a time, so tables
  // open without pictures popping in. Skipped when the browser asks to save data.
  if (WEB && !(navigator.connection && navigator.connection.saveData)) setTimeout(() => {
    const q = Object.keys(ART).filter(k => !/^s[aw]-|^(pfp|rk[bgnr])-x/.test(k)).map(k => ART[k]).filter(u => !/^(blob|data):/.test(u)); /* the slots' moving pictures come when you sit down at one */ let i = 0;
    const next = () => { if (i >= q.length) return; const im = new Image(); im.fetchPriority = 'low'; im.onload = im.onerror = next; im.src = q[i++]; };
    for (let k = 0; k < 4; k++) next(); }, 2500);
  // 4K pictures: the desktop game and the test file carry them; the web page fetches them only on big screens
  if (WEB && typeof ART4K !== 'undefined' && ART4K.length && Math.max(screen.width, screen.height) * (devicePixelRatio || 1) >= 2400 && Math.min(screen.width, screen.height) >= 700) // big screens only: a sharp phone would download 4K it can't show
    for (const k of ART4K) fetch('/img4k/' + k + '.webp').then(r => r.ok ? r.blob() : null).then(b => { if (!b) return; const old = ART[k]; ART[k] = URL.createObjectURL(b); document.documentElement.style.setProperty('--art-' + k, `url(${ART[k]})`); for (const im of document.querySelectorAll('img')) if (im.src === old) im.src = ART[k]; /* pictures already on screen sharpen in place */ }).catch(() => { /* keep HD */ });
})();

/* ---------- chips ---------- */
const DENOMS = [
  { v: 10000000, c: '#4b1468', e: '#e9e9f2', t: '#2b0a3d' }, { v: 5000000, c: '#0f5c4e', e: '#f6e7b2', t: '#073a31' }, { v: 1000000, c: '#141416', e: '#d4af37', t: '#141416' }, { v: 500000, c: '#1f3f9c', e: '#f3d27a', t: '#0f2160' }, { v: 100000, c: '#8d1022', e: '#111114', t: '#5a0812' }, { v: 25000, c: '#0e6a6e', e: '#f3d27a', t: '#06393b' },
  { v: 5000, c: '#7a4b23', e: '#f1d7a8' }, { v: 1000, c: '#e7b622', e: '#6a2600', t: '#3c1d00' }, { v: 500, c: '#6b2d8f', e: '#f3e9ff' },
  { v: 100, c: '#1b1b1d', e: '#f2f2f2' }, { v: 25, c: '#1e8a3d', e: '#ffffff' }, { v: 5, c: '#c41f2f', e: '#ffffff' }, { v: 1, c: '#f3f1ea', e: '#2b55b0', t: '#1b2c5a' }];
const RACK = [1, 5, 25, 100, 500, 1000];
// Chips are photographs of the 3D clay chips (art/render.py); the rim under each one is drawn in CSS
// with the same colored edge inserts, so a stack shows its stripes like a real one.
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = c => Math.round(c * (1 - k)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
function chipEl(v) {
  const d = DENOMS.find(x => x.v === v);
  const e = h('div', 'chip img', `<span>${chipLabel(v)}</span>`);
  e.style.setProperty('--c', d.c); e.style.setProperty('--e', d.e); e.style.setProperty('--dk', shade(d.c, .38)); if (d.t) e.style.setProperty('--t', d.t);
  e.style.setProperty('--img', `url(${ART['chipv-' + v] || ART['chip-' + v]})`);
  return e;
}
function breakdown(a) {
  const out = []; a = Math.round(a * 100) / 100;
  for (const d of DENOMS) while (a >= d.v - 1e-9) { out.push(d.v); a = Math.round((a - d.v) * 100) / 100; }
  if (a > 0) out.push('c' + a);
  return out;
}
function renderStack(st, amount, comp) {
  const before = +(st.dataset.n || 0);
  st.innerHTML = ''; st._amt = amount || 0; if (!amount) return;
  (sameTotal(comp, amount) ? compList(comp) : breakdown(amount)).slice(0, 16).forEach((v, i) => {
    let c; if (typeof v === 'string') { c = h('div', 'chip coin', `<span>${Math.round(parseFloat(v.slice(1)) * 100)}¢</span>`); c.style.left = '14px'; }
    else c = chipEl(v);
    c.style.transform = `translate(${(((i * 7) % 3) - 1) * 0.6}px,${-i * 4.2}px)`; st.appendChild(c);
  });
  const tall = st.children.length; if (tall > 9) [...st.children].forEach((c, i) => { c.style.transform = `translate(${(((i * 7) % 3) - 1) * 0.6}px,${(-i * 36 / tall).toFixed(1)}px)`; }); // a tall stack sits closer together, so it stays inside its circle and clear of the cards
  const n = st.children.length; st.dataset.n = n;
  // a chip just added drops onto the stack; a stack that is only being redrawn stays still
  if (n > before && before > 0 && n - before <= 3 && settings.speed > 0.3) for (let i = before; i < n; i++) st.children[i].classList.add('drop');
}

/* ---------- stage ---------- */
const S = {
  wrap: null, el: null, ui: null, fx: null, scale: 1, orient: 'L', game: null,
  // The felt is drawn at its layout size and scaled to the window; the top bar and the button deck (S.ui) stay at
  // screen size (scaled by uiZoom), so buttons and text stay big on a phone. The felt fills the space between them.
  hudZoom(vw, vh, z) { return vw > vh && vh >= 700 ? Math.max(1, Math.min(1.24, 1.08 + (vh - 700) / 1500, vw / (z * 1150))) : 1; }, // on a computer the top bar grows a little more than the buttons
  uiZoom(vw, vh, o) { if (vh < 560 && vw > vh) return Math.max(0.7, Math.min(0.9, vh / 470)); const z = o === 'P' ? Math.min(vw / 470, vh / 900) : Math.min(vw / 1240, vh / 780); return Math.max(0.74, Math.min(Math.max(1.3, vh / 830), z * 1.08)); },
  box(o) { // the part of the layout with things on it (seats, cards, bets): measured once per orientation
    const g = this.game, L = g.L(o), key = o + ':' + L.W + 'x' + L.H; g._box = g._box || {}; if (g._box[key]) return g._box[key];
    const sr = this.el.getBoundingClientRect(), sc = this.scale || 1, A = L.W * L.H; let bot = 0;
    for (const ly of this.el.querySelectorAll(':scope > .layer')) for (const e of ly.querySelectorAll('*')) {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height || (r.width / sc) * (r.height / sc) > A * 0.25) continue;
      const b = (r.bottom - sr.top) / sc; if (b <= L.H + 5 && b > bot) bot = b;
    }
    const box = { top: 40, bot: Math.min(L.H, Math.max(L.H * 0.55, bot + 22)) }; g._box[key] = box; return box;
  },
  fit() {
    const g = this.game; if (!g) return; if (g.fit) return g.fit();
    const vw = innerWidth, vh = innerHeight, ui = this.ui;
    // a phone on its side: a slim deck and top bar so the felt gets the height
    ui.classList.toggle('short', vh < 560 && vw > vh);
    const measure = o => { ui.classList.toggle('port', o === 'P'); ui.style.setProperty('--z', this.uiZoom(vw, vh, o) * (1 + ((settings.textScale || 1) - 1) * .75)); ui.style.setProperty('--hudz', o === 'P' ? 1 : this.hudZoom(vw, vh, parseFloat(ui.style.getPropertyValue("--z"))).toFixed(3)); const hud = ui.querySelector('.hud'), pan = ui.querySelector('.panel'); return { top: hud ? hud.getBoundingClientRect().height : 0, bot: !pan || ui.classList.contains('short') ? 0 : pan.getBoundingClientRect().height, side: pan && ui.classList.contains('short') ? pan.getBoundingClientRect().width : 0 }; };
    if (g.adapt) { const c = measure('P'); if (g.adapt(Math.max(80, vh - c.top - c.bot) / vw)) g._box = {}; }
    const scaleFor = o => { const L = g.L(o), c = measure(o), bx = this.box(o); return { s: Math.min((vw - c.side) / L.W, Math.max(80, vh - c.top - c.bot) / (bx.bot - bx.top)), c, bx }; };
    if (!this.el.dataset.o) { this.el.dataset.o = this.orient; g.relayout(); }
    const cur = this.orient, other = cur === 'L' ? 'P' : 'L';
    // measure the other orientation too (its layout has to be drawn once to be measured)
    let fL, fP;
    if (cur === 'L') { fL = scaleFor('L'); this.orient = 'P'; this.el.dataset.o = 'P'; this.el.classList.add('port'); g.relayout(); fP = scaleFor('P'); }
    else { fP = scaleFor('P'); this.orient = 'L'; this.el.dataset.o = 'L'; this.el.classList.remove('port'); g.relayout(); fL = scaleFor('L'); }
    const o = fP.s > fL.s * 1.08 ? 'P' : 'L';
    if (o !== this.orient) { this.orient = o; this.el.dataset.o = o; this.el.classList.toggle('port', o === 'P'); g.relayout(); }
    const f = o === 'P' ? fP : fL, L = g.L(); measure(o); this.scale = f.s;
    const avail = vh - f.c.top - f.c.bot, used = (f.bx.bot - f.bx.top) * f.s;
    this.el.style.width = L.W + 'px'; this.el.style.height = L.H + 'px';
    this.el.style.transform = `translate(${(vw - f.c.side - L.W * f.s) / 2}px,${f.c.top + Math.max(0, (avail - used) / 2) - f.bx.top * f.s}px) scale(${f.s})`;
    if (g.sessEl && settings.sessOpen) g.renderSess();
  },
  pt(el) { const r = el.getBoundingClientRect(), s = this.el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - s.left) / this.scale, y: (r.top + r.height / 2 - s.top) / this.scale }; },
};
function flyStack(amount, from, to, dur = 430, comp) {
  return new Promise(res => {
    if (!amount || !from || !to) { res(); return; }
    const st = pos(h('div', 'stack'), from.x, from.y); renderStack(st, amount, comp); S.fx.appendChild(st); Snd.chip(2);
    const dx = to.x - from.x, dy = to.y - from.y, lift = Math.min(60, Math.hypot(dx, dy) * 0.12);
    // chips slide in a low arc, overshoot a touch and settle
    const a = st.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * 0.55}px,${dy * 0.55 - lift}px) scale(1.06)`, offset: 0.5 },
      { transform: `translate(${dx * 1.02}px,${dy * 1.02}px) scale(1)`, offset: 0.86 }, { transform: `translate(${dx}px,${dy}px) scale(1)` }], { duration: dur * settings.speed * 1.1, easing: 'cubic-bezier(.35,.55,.3,1)' });
    a.onfinish = () => { st.remove(); res(); }; a.oncancel = a.onfinish;
  });
}
// Free Bet Blackjack: the dealer drops a "FREE" button (a lammer) where real chips would go.
async function lammer(st, amount, from) {
  const el = h('div', 'lammer', `<b>FREE</b><span>${money(amount)}</span>`); st.appendChild(el);
  const to = S.pt(st); Snd.chip(1);
  await el.animate([{ transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(.7)`, opacity: 0.5 }, { transform: 'none', opacity: 1 }], { duration: 440 * settings.speed, easing: 'cubic-bezier(.25,.8,.3,1)' }).finished.catch(() => {});
}
function clearLammers(hd) { for (const st of [hd.betSt, hd.dblSt]) st.querySelectorAll('.lammer').forEach(l => { const a = l.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-12px) scale(.9)' }], { duration: 320 }); a.onfinish = () => l.remove(); }); }
// A short label that rises from a spot on the felt (side-bet wins).
function floatTag(p, text, cls) {
  const el = h('div', 'floattag ' + (cls || ''), esc(text)); pos(el, p.x, p.y - 30); S.fx.appendChild(el);
  el.animate([{ opacity: 0, transform: 'translate(-50%,6px)' }, { opacity: 1, transform: 'translate(-50%,-6px)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%,-14px)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-22px)' }], { duration: 2400 }).onfinish = () => el.remove();
}
// Each blackjack side bet's pay table, for the card printed on the felt.
function sideBetPays(r) {
  const M = E.MATCH_PAYS[r.decks] || E.MATCH_PAYS[6], B = E.BJM_PAYS, D = E.MMM_PAYS, to = v => v.toLocaleString() + ' to 1';
  return {
    p22: [['Dealer 22 suited', to(50)], ['Dealer 22 one color', to(20)], ['Any dealer 22', to(8)]],
    pog: E.POG_PAYS.map((v, n) => [`${n} coin${n > 1 ? 's' : ''}`, to(v)]).slice(1).reverse(),
    mmm: [['Suited Aces', to(D.aces)], ['Suited pair', to(D.suitedPair)], ['Pair', to(D.pair)], ['Same suit', to(D.flush)]],
    war: [['Your card higher', '1 to 1'], ['Tie', 'Loses']],
    bjm: [['Matching suited A-K', to(B.akMatch)], ['Matching suited BJ', to(B.match)], ['Both suited BJ', to(B.bothSuited)], ['Both blackjack', to(B.both)], ['Suited blackjack', to(B.suited)], ['Blackjack', to(B.bj)], ['Any Ace', to(B.ace)]],
    mtd: [['Two suited matches', to(M.s2)], ['Suited + match', to(M.s1o1)], ['Two matches', to(M.o2)], ['Suited match', to(M.s1)], ['Match', to(M.o1)]].filter(x => x[1] !== '0 to 1'),
  };
}
// One line describing a blackjack table's rules, for plaques and menus.
function bjRulesLine(r) {
  const v = E.bjVariant(r), d = `${r.decks} deck${r.decks > 1 ? 's' : ''}`;
  if (v === 'free') return `${d} · Free doubles on 9–11 · Free splits · Dealer 22 pushes`;
  if (v === 'dx') return `${d} · Both dealer cards up · Ties lose · Blackjack pays 1 to 1`;
  if (v === 'ddm') return `${d} · One card each · Double any time · Suited blackjack pays 2 to 1 · Dealer 22 pushes`;
  const base = [d, r.h17 ? 'Dealer hits soft 17' : 'Dealer stands on soft 17', r.bjPays === 1.2 ? 'Blackjack pays 6 to 5' : '', r.das ? 'Double after split' : '', r.surrender ? 'Late surrender' : '', r.rsa ? 'Resplit aces' : ''].filter(Boolean).join(' · ');
  return v === 'match' ? base + ' · Blackjack Match and Match the Dealer side bets' : base;
}
async function flyCard(el, from, o = {}) {
  const rot = o.rot || 0, sc = o.sc || 1, dur = (o.dur || 400) * settings.speed, own = o.scale && o.scale !== 1 ? ` scale(${o.scale})` : '';
  el.style.transform = `rotate(${rot}deg)${own}`;
  const to = S.pt(el); const dx = (from.x - to.x) / sc, dy = (from.y - to.y) / sc;
  Snd.card();
  // a pitched card: leaves the shoe low, rises slightly as it spins across the felt, then lands flat and slides to rest
  const k = o.scale || 1;
  const a = el.animate([
    { transform: `translate(${dx}px,${dy}px) rotate(${rot - 24}deg) scale(${0.9 * k})` },
    { transform: `translate(${dx * 0.32}px,${dy * 0.32 - 14}px) rotate(${rot - 6}deg) scale(${1.05 * k})`, offset: 0.55 },
    { transform: `translate(0,0) rotate(${rot}deg)${own}` }], { duration: dur, easing: 'cubic-bezier(.22,.75,.28,1)' });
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
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4"/></svg>',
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
// Every stakes level has its own table and room: the higher the limit, the richer the felt, rail and trim.
const TIER_OF = {}; for (const g of ['bj', 'uth', 'rou', 'bac', 'tcp', 'craps', 'djw', 'hcf', 'pgp', 'smt']) TIER_OF[g] = ['main', 'high', 'salon', 'pres']; // Normal, High Roller, Mega Millionaire, Presidential Suite
function tierOf(game, r) { const L = (typeof LIMITS !== 'undefined' && LIMITS[game]) || [], i = L.findIndex(([a, b]) => a === r.min && b === r.max); return (TIER_OF[game] || TIER_OF.bj)[i < 0 ? 0 : i]; }
const TIERS = {
  low: { label: 'Low stakes', rail: ['#6b3320', '#3a160c', '#1c0905'], trim: 'rgba(255,214,170,.22)', felt: { bj: ['#16904f', '#0b6234', '#053a1d'], uth: ['#2366b8', '#13458a', '#08214a'], rou: ['#16904f', '#0b6234', '#053a1d'], bac: ['#1b8a5a', '#0d5e3b', '#04341f'], djw: ['#0f7f86', '#075157', '#032c30'], hcf: ['#9a3b1f', '#632210', '#301006'], pgp: ['#a8301c', '#701a0c', '#380a04'], smt: ['#2f6fa8', '#1b4a78', '#0a2440'], tcp: ['#1f5fa8', '#103f7a', '#061f42'], craps: ['#178a45', '#0c5f2e', '#043418'] } },
  main: { label: 'Normal', rail: ['#5b2c16', '#2e1208', '#120602'], trim: '#b98a3a', leather: true, felt: { bj: ['#0f8f6a', '#07604a', '#02362a'], uth: ['#1b7590', '#0f4d68', '#05263a'], rou: ['#13814a', '#0a5a32', '#03321b'], bac: ['#8a1f2e', '#5a0f1c', '#2a050b'], djw: ['#7a2f9a', '#4e1a68', '#270a38'], hcf: ['#0f6f6a', '#084a48', '#032625'], pgp: ['#8f2a18', '#5f160b', '#2e0904'], smt: ['#23568c', '#12365e', '#07192f'], tcp: ['#5b2a86', '#3b175c', '#1b0830'], craps: ['#0f7d52', '#085a3a', '#023220'] } },
  high: { label: 'High Roller', rail: ['#34343a', '#16161a', '#060607'], trim: '#d4af37', leather: true, double: true, plaque: 'HIGH ROLLER', felt: { bj: ['#a3243a', '#681327', '#33060f'], uth: ['#22356f', '#121f48', '#070d24'], rou: ['#1b4a85', '#0e2a52', '#06152d'], bac: ['#16315f', '#0c1d3d', '#050c1f'], djw: ['#8a4312', '#5e2a08', '#301302'], hcf: ['#5a1f6e', '#3a1249', '#1c0726'], pgp: ['#0f5f4a', '#083f31', '#032018'], smt: ['#3a3f78', '#23274f', '#0f1128'], tcp: ['#1a6a4a', '#0d4a31', '#042617'], craps: ['#1d4f8a', '#0f2f57', '#06172e'] } },
  salon: { label: 'Mega Millionaire', rail: ['#221c14', '#0d0b08', '#030302'], trim: '#f3d27a', leather: true, double: true, gilt: true, damask: true, plaque: 'MEGA MILLIONAIRE', felt: { bj: ['#34343a', '#1a1a1e', '#08080a'], uth: ['#40205f', '#24113d', '#0e061a'], rou: ['#2c2c31', '#151518', '#070708'], bac: ['#2b2b30', '#141417', '#060607'], djw: ['#14324a', '#0a1f30', '#040d16'], hcf: ['#3b2a10', '#241806', '#100a02'], pgp: ['#3a1210', '#230907', '#0f0302'], smt: ['#1c2c3e', '#0f1a26', '#060b11'], tcp: ['#3a1622', '#250b14', '#0f0408'], craps: ['#5a1018', '#3a0910', '#1a0306'] } },
  pres: { label: 'Presidential Suite', rail: ['#1a1712', '#0a0907', '#020202'], trim: '#f6dc8a', leather: true, double: true, gilt: true, damask: true, plaque: 'PRESIDENTIAL SUITE', felt: { bj: ['#1d1a14', '#0e0c08', '#040302'], uth: ['#13182c', '#0a0d1a', '#03040a'], rou: ['#1b1914', '#0d0c09', '#040403'], bac: ['#1a1611', '#0c0a07', '#030202'], djw: ['#0f2320', '#081512', '#020806'], hcf: ['#20122c', '#120a1a', '#06030a'], pgp: ['#25100c', '#140806', '#060202'], smt: ['#10202c', '#08121a', '#02070b'], tcp: ['#24101a', '#14070e', '#060204'], craps: ['#1c1712', '#0d0a07', '#040302'] } },
};
// The rail and felt for any table outline (path builder P(offset)).
function tierCloth(kind, tier, P, W, H, x0, y0, x1) {
  const T = TIERS[tier] || TIERS.low, f = T.felt[kind] || T.felt.bj, id = kind + tier;
  return `<defs><radialGradient id="felt${id}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="${f[0]}"/><stop offset=".55" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[2]}"/></radialGradient>
  <linearGradient id="rail${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.rail[0]}"/><stop offset=".55" stop-color="${T.rail[1]}"/><stop offset="1" stop-color="${T.rail[2]}"/></linearGradient>
  <linearGradient id="sheen${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${T.leather ? 0.16 : 0.05}"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="gilt${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".45" stop-color="#d4a53a"/><stop offset=".7" stop-color="#8a6416"/><stop offset="1" stop-color="#f3d27a"/></linearGradient>
  <linearGradient id="wood${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.gilt ? '#2a2216' : '#5b3a1e'}"/><stop offset=".5" stop-color="${T.gilt ? '#3a2e1c' : '#8a5a2d'}"/><stop offset="1" stop-color="${T.gilt ? '#140f08' : '#3a220f'}"/></linearGradient>
  <filter id="grain${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .09"/></feComponentTransfer><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="soft${id}"><feGaussianBlur stdDeviation="12"/></filter>
  ${T.damask ? `<pattern id="dam${id}" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M32 6c6 8 6 14 0 20-6-6-6-12 0-20zM32 58c-6-8-6-14 0-20 6 6 6 12 0 20zM6 32c8-6 14-6 20 0-6 6-12 6-20 0zM58 32c-8 6-14 6-20 0 6-6 12-6 20 0z" fill="#f3d27a" opacity=".07"/><circle cx="32" cy="32" r="2.4" fill="#f3d27a" opacity=".1"/></pattern>` : ''}</defs>
  <path d="${P(30)}" fill="#000" opacity=".6" filter="url(#soft${id})" transform="translate(0 18)"/>
  <path d="${P(30)}" fill="url(#rail${id})"/><path d="${P(30)}" fill="url(#${T.leather ? 'txLeather' : 'txWood'})" style="mix-blend-mode:${T.leather ? 'soft-light' : 'overlay'}" opacity="${T.leather ? 1 : .55}"/><path d="${P(30)}" fill="url(#sheen${id})"/>
  ${T.gilt ? `<path d="${P(30)}" fill="none" stroke="url(#gilt${id})" stroke-width="4"/>` : ''}
  <path d="${P(16)}" fill="none" stroke="${T.leather ? 'rgba(0,0,0,.45)' : T.trim}" stroke-width="1.6" stroke-dasharray="7 6"/>
  ${T.leather ? `<path d="${P(15)}" fill="none" stroke="rgba(255,235,200,.14)" stroke-width="1" stroke-dasharray="7 6"/>` : ''}
  <path d="${P(0)}" fill="url(#felt${id})"/>${T.damask ? `<path d="${P(0)}" fill="url(#dam${id})"/>` : ''}
  <path d="${P(0)}" fill="url(#txFelt)" style="mix-blend-mode:overlay" opacity=".5"/><path d="${P(0)}" fill="url(#lampPool)" style="mix-blend-mode:soft-light"/>
  <path d="${P(0)}" fill="none" stroke="#0b0604" stroke-width="5"/>
  ${T.leather ? `<path d="${P(3)}" fill="none" stroke="${T.gilt ? `url(#gilt${id})` : T.trim}" stroke-width="${T.gilt ? 3 : 2}"/>` : ''}${T.double ? `<path d="${P(-9)}" fill="none" stroke="${T.trim}" stroke-opacity=".55" stroke-width="1.2"/>` : ''}`;
}
function plaqueSVG(tier, cx, y) {
  const T = TIERS[tier]; if (!T.plaque) return '';
  const w = T.plaque.length * 11 + 40;
  return `<g transform="translate(${cx} ${y})"><rect x="${-w / 2}" y="-14" width="${w}" height="28" rx="5" fill="url(#gilt${'p' + tier})" stroke="#5a4210" stroke-width="1"/><rect x="${-w / 2 + 4}" y="-10" width="${w - 8}" height="20" rx="3" fill="none" stroke="#6a4c12" stroke-opacity=".6"/>
    <text y="5" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="14" letter-spacing="3" fill="#3a2706">${T.plaque}</text>
    <defs><linearGradient id="gilt${'p' + tier}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".45" stop-color="#d4a53a"/><stop offset=".7" stop-color="#a77d22"/><stop offset="1" stop-color="#f3d27a"/></linearGradient></defs></g>`;
}
function clothSVG(kind, L, print, tier = 'low') {
  const [x0, y0, x1, ya, ry] = L.felt, rx = (x1 - x0) / 2;
  const P = (o = 0) => `M${x0 - o} ${y0 - o} H${x1 + o} V${ya} A${rx + o} ${ry + o} 0 0 1 ${x0 - o} ${ya} Z`;
  const T = TIERS[tier] || TIERS.low, id = kind + tier;
  return `<svg class="cloth" viewBox="0 0 ${L.W} ${L.H}" preserveAspectRatio="none" aria-hidden="true">${tierCloth(kind, tier, P)}
  <rect x="${x0 - 30}" y="${y0 - 30}" width="${x1 - x0 + 60}" height="30" fill="url(#wood${id})"/><rect x="${x0 - 30}" y="${y0 - 30}" width="${x1 - x0 + 60}" height="30" fill="url(#txWood)" style="mix-blend-mode:overlay" opacity=".8"/>${T.gilt ? `<rect x="${x0 - 30}" y="${y0 - 3}" width="${x1 - x0 + 60}" height="3" fill="url(#gilt${id})"/>` : ''}
  ${T.plaque ? '' : `<text x="${(x0 + x1) / 2}" y="${y0 - 9}" text-anchor="middle" font-family="Cinzel,serif" font-size="13" fill="rgba(255,228,170,.55)" letter-spacing="6">ALTITUDE CASINO</text>`}
  ${print}</svg>`;
}
// A small picture of a stakes level's table, for menus.
const GOLD = '#e7c66b';
function arcPath(cx, cy, r, id) { return `<path id="${id}" d="M${cx - r} ${cy} A${r} ${r} 0 0 0 ${cx + r} ${cy}" fill="none"/>`; }
function arcText(id, txt, size, fill = GOLD, extra = '') { return `<text font-family="Cinzel,serif" font-weight="700" font-size="${size}" fill="${fill}" ${extra}><textPath href="#${id}" startOffset="50%" text-anchor="middle">${txt}</textPath></text>`; }

/* =====================================================================
   Connections: solo (a lobby running inside this page) and online (WebSocket)
   Both speak the same messages, so every table works the same way.
   ===================================================================== */
const PROTOCOL = 3;
const HASH_OF = { bj: 'blackjack', uth: 'holdem', rou: 'roulette', bac: 'baccarat', tcp: 'threecard', craps: 'craps', djw: 'jokerwild', hcf: 'cardflush', pgp: 'paigow', smt: 'summitstud' };
const DEFAULT_SERVER = WEB ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' : 'wss://altitude-casino.onrender.com/ws';
const rhex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const curSave = () => saves.list.find(x => x.id === SLOT) || null;
function profile() {
  let p = store.get('profile', null); const m = curSave();
  if (!p || !p.pid || !p.secret) { p = { pid: 'p' + rhex(10), secret: rhex(24) }; }
  if (m && (p.name !== m.name || JSON.stringify(p.avatar) !== JSON.stringify(m.avatar))) { p.name = m.name; p.avatar = m.avatar; }
  if (!p.name) { p.name = 'Player'; p.avatar = avatarOf(8); }
  store.set('profile', p); return p;
}
const AV_COLORS = ['#c4102c', '#1f6fd1', '#1e8a3d', '#6b2d8f', '#d98a12', '#0e8f8f', '#b0306e', '#55606e'];
// Profile pictures: casino badges. a = background gradient, c = name color in chat (index into AV_COLORS).
const G_ = '#f3d27a', W_ = '#fff8ec';
const AVATARS = [
  { n: 'Spade', a: ['#3a3e48', '#0d0e11'], c: 7, s: `<circle cx="50" cy="50" r="37" fill="none" stroke="${G_}" stroke-width="1.6" opacity=".55"/><use href="#s-s" x="25" y="22" width="50" height="54" fill="${W_}"/>` },
  { n: 'Heart', a: ['#ec4a5e', '#7d0a1c'], c: 0, s: `<use href="#s-h" x="22" y="24" width="56" height="56" fill="${W_}"/>` },
  { n: 'Diamond', a: ['#4f8cf0', '#132f73'], c: 1, s: `<use href="#s-d" x="24" y="18" width="52" height="64" fill="${W_}"/>` },
  { n: 'Club', a: ['#35b066', '#0b4524'], c: 2, s: `<use href="#s-c" x="23" y="21" width="54" height="56" fill="${W_}"/>` },
  { n: 'Lucky star', a: ['#9160d8', '#2c0f5c'], c: 3, s: `<path d="M50 18l9.4 19.6 21.4 2.6-15.8 14.7 4 21.2L50 65.6 31 76.1l4-21.2-15.8-14.7 21.4-2.6z" fill="${G_}"/><circle cx="78" cy="22" r="2.6" fill="${W_}"/><circle cx="22" cy="74" r="2" fill="${W_}"/>` },
  { n: 'Crown', a: ['#d6a531', '#5a3a00'], c: 4, s: `<path d="M22 70l-5-36 18 13 15-22 15 22 18-13-5 36z" fill="${W_}"/><rect x="22" y="71" width="56" height="8" rx="2" fill="${W_}"/><circle cx="50" cy="57" r="5.5" fill="#d0243a"/><circle cx="33" cy="60" r="3.5" fill="#1f6fd1"/><circle cx="67" cy="60" r="3.5" fill="#1e8a3d"/>` },
  { n: 'Night owl', a: ['#2a3f78', '#070d22'], c: 1, s: `<path d="M60 18a33 33 0 1 0 22 56 27 27 0 0 1-22-56z" fill="${W_}"/><path d="M30 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${G_}"/><circle cx="24" cy="52" r="2" fill="${G_}"/>` },
  { n: 'Hot streak', a: ['#f6a82a', '#9a3a00'], c: 4, s: `<path d="M57 12L24 56h21l-6 32 35-46H53z" fill="${W_}"/>` },
  { n: 'Ace', a: ['#17955c', '#063820'], c: 2, s: `<g transform="rotate(-10 50 50)"><rect x="29" y="18" width="42" height="62" rx="6" fill="${W_}" stroke="rgba(0,0,0,.25)"/><text x="35" y="35" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="15" fill="#111">A</text><use href="#s-s" x="38" y="40" width="24" height="26" fill="#111"/></g>` },
  { n: 'High roller', a: ['#df3048', '#5e0612'], c: 0, s: `<g transform="rotate(-12 37 57)"><rect x="20" y="40" width="34" height="34" rx="7" fill="${W_}"/><circle cx="28" cy="48" r="3.6" fill="#c8203a"/><circle cx="37" cy="57" r="3.6" fill="#c8203a"/><circle cx="46" cy="66" r="3.6" fill="#c8203a"/></g><g transform="rotate(14 63 42)"><rect x="46" y="25" width="34" height="34" rx="7" fill="${W_}"/><circle cx="54" cy="33" r="3.6" fill="#111"/><circle cx="72" cy="33" r="3.6" fill="#111"/><circle cx="63" cy="42" r="3.6" fill="#111"/><circle cx="54" cy="51" r="3.6" fill="#111"/><circle cx="72" cy="51" r="3.6" fill="#111"/></g>` },
  { n: 'Chip stack', a: ['#1f6a3c', '#06240f'], c: 2, s: `<circle cx="50" cy="50" r="30" fill="#c41f2f"/><circle cx="50" cy="50" r="27" fill="none" stroke="${W_}" stroke-width="6" stroke-dasharray="7.5 6.6"/><circle cx="50" cy="50" r="18" fill="#de3a48" stroke="${W_}" stroke-width="1.5" stroke-dasharray="2.5 2.5"/><text x="50" y="57" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="20" fill="${W_}">$</text>` },
  { n: 'Jackpot', a: ['#efc23a', '#8a5a00'], c: 4, s: `<rect x="14" y="28" width="72" height="44" rx="7" fill="#2a1408"/><rect x="19" y="34" width="18" height="32" rx="3" fill="${W_}"/><rect x="41" y="34" width="18" height="32" rx="3" fill="${W_}"/><rect x="63" y="34" width="18" height="32" rx="3" fill="${W_}"/>${[28, 50, 72].map(x => `<text x="${x}" y="59" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="22" fill="#d0243a">7</text>`).join('')}` },
  { n: 'Roulette', a: ['#5a2410', '#140604'], c: 0, s: `<circle cx="50" cy="50" r="33" fill="#8a5a2a"/><circle cx="50" cy="50" r="26" fill="none" stroke="#c41f2f" stroke-width="11"/><circle cx="50" cy="50" r="26" fill="none" stroke="#151515" stroke-width="11" stroke-dasharray="4.54 4.54"/><circle cx="50" cy="50" r="26" fill="none" stroke="#1e8a3d" stroke-width="11" stroke-dasharray="4.54 159" stroke-dashoffset="-2"/><circle cx="50" cy="50" r="17" fill="#6b3f18"/><path d="M50 37v26M37 50h26" stroke="${G_}" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="50" r="5" fill="${G_}"/><circle cx="68" cy="27" r="3.4" fill="${W_}"/>` },
  { n: 'Horseshoe', a: ['#5d8a33', '#1d300c'], c: 2, s: `<path d="M30 24v28a20 20 0 0 0 40 0V24" fill="none" stroke="${G_}" stroke-width="12" stroke-linecap="round"/>${[[30, 32], [30, 46], [70, 32], [70, 46], [37, 66], [63, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#3b2a00"/>`).join('')}` },
  { n: 'Four-leaf clover', a: ['#39b673', '#0b4a25'], c: 2, s: `${[0, 90, 180, 270].map(r => `<use href="#s-h" x="35" y="14" width="30" height="30" fill="${W_}" transform="rotate(${r} 50 46)"/>`).join('')}<path d="M51 50c2 14 6 24 14 32" fill="none" stroke="${W_}" stroke-width="4.5" stroke-linecap="round"/>` },
  { n: 'Top hat', a: ['#8240ad', '#2a0b40'], c: 3, s: `<rect x="31" y="20" width="38" height="44" rx="3" fill="#15151a"/><rect x="31" y="52" width="38" height="8" fill="#c41f2f"/><ellipse cx="50" cy="66" rx="31" ry="7.5" fill="#15151a"/><g transform="rotate(14 64 44)"><rect x="58" y="36" width="12" height="17" rx="2" fill="${W_}"/><use href="#s-h" x="60" y="40" width="8" height="8" fill="#c41f2f"/></g><path d="M35 24v26" stroke="rgba(255,255,255,.18)" stroke-width="3"/>` },
  { n: 'Royal fan', a: ['#b5262d', '#3d0508'], c: 0, s: `${[-22, -7, 8, 23].map((r, i) => `<g transform="rotate(${r} 50 84)"><rect x="35" y="22" width="30" height="44" rx="4" fill="${W_}" stroke="rgba(0,0,0,.3)"/><text x="39" y="35" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="11" fill="${i % 2 ? '#c41f2f' : '#111'}">${'AKQJ'[3 - i]}</text></g>`).join('')}<use href="#s-s" x="55" y="45" width="15" height="16" fill="#111" transform="rotate(23 50 84)"/>` },
  { n: 'Cherries', a: ['#16a5a5', '#044040'], c: 5, s: `<path d="M38 60C42 44 48 32 58 24M62 62C62 46 60 34 58 24" fill="none" stroke="#3b8a2a" stroke-width="4" stroke-linecap="round"/><path d="M58 24c8-8 20-6 24 0-8 6-18 6-24 0z" fill="#4caf50"/><circle cx="37" cy="66" r="13" fill="#d81e3a"/><circle cx="63" cy="68" r="13" fill="#c3142f"/><circle cx="32" cy="61" r="3.5" fill="#fff" opacity=".7"/><circle cx="58" cy="63" r="3.5" fill="#fff" opacity=".7"/>` },
  { n: 'Diamond ring', a: ['#1f80b8', '#032a45'], c: 1, s: `<path d="M28 40l12-14h20l12 14-22 38z" fill="#d4f1ff"/><path d="M28 40h44M40 26l-2 14 12 38M60 26l2 14-12 38M38 40l12-14 12 14" fill="none" stroke="#5aa9d6" stroke-width="1.8"/><path d="M44 30l-3 8" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>` },
  { n: 'Bankroll', a: ['#27a34b', '#0a3d19'], c: 2, s: `<path d="M38 28h24l-6 9c14 6 22 18 22 30 0 10-9 14-28 14s-28-4-28-14c0-12 8-24 22-30z" fill="#e0bb62"/><path d="M42 37h16" stroke="#8a6420" stroke-width="3" stroke-linecap="round"/><text x="50" y="72" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="24" fill="#0a5a24">$</text>` },
  { n: 'Dealer', a: ['#c8407f', '#4a0a2a'], c: 6, s: `<path d="M24 50c10-14 18-16 26-16s16 2 26 16" fill="none" stroke="${W_}" stroke-width="3" opacity=".5"/><path d="M50 52L22 36v32zM50 52l28-16v32z" fill="#111"/><rect x="43" y="45" width="14" height="14" rx="3" fill="#2a2a2e"/><path d="M28 42l12 7M28 62l12-6M72 42l-12 7M72 62l-12-6" stroke="#3a3a40" stroke-width="2"/>` },
  { n: 'Card shark', a: ['#2f7ee0', '#0a2a5a'], c: 1, s: `<path d="M30 66C40 50 45 30 66 20c-6 14-6 30 4 46z" fill="${W_}"/><path d="M14 72c6-5 11-5 17 0s11 5 17 0 11-5 17 0 11 5 17 0" fill="none" stroke="${W_}" stroke-width="4" stroke-linecap="round"/><path d="M20 82c6-5 11-5 17 0s11 5 17 0 11-5 17 0" fill="none" stroke="${W_}" stroke-width="3" stroke-linecap="round" opacity=".55"/>` },
  { n: 'Whale', a: ['#16a5a5', '#03383f'], c: 5, s: `<path d="M18 58c0-15 18-22 36-18 12 3 18 10 26 4l7-6-2 18c-6 14-24 19-40 17-15-1-27-6-27-15z" fill="${W_}"/><circle cx="32" cy="55" r="2.6" fill="#03383f"/><path d="M28 65c6 3 14 3 20 0" fill="none" stroke="#03383f" stroke-width="2" stroke-linecap="round"/><path d="M42 36V24M42 26c-4-4-8-4-11-2M42 26c4-4 8-4 11-2" fill="none" stroke="${G_}" stroke-width="3" stroke-linecap="round"/>` },
  { n: 'Poker face', a: ['#f0a63a', '#7a3e00'], c: 4, s: `<circle cx="50" cy="52" r="30" fill="#ffd88a"/><path d="M22 44h56v4c0 10-8 14-15 12-6-2-8-8-9-11h-8c-1 3-3 9-9 11-7 2-15-2-15-12z" fill="#111"/><path d="M28 48l6-3M60 48l6-3" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M40 70h20" stroke="#6a3a00" stroke-width="3.5" stroke-linecap="round"/>` },
];
function avatarHTML(av, cls = '', cos) { av = av || {}; const A = AVATARS[av.i | 0] || AVATARS[0], b = cos && cos.b && cos.b !== 'none' ? cos.b : '', rk = /^x\d/.test(b) && ART['rkr-' + b], bd = b ? (rk ? ' bd bd-x bd-' : ' bd bd-') + b : '', fr = rk ? `<i class="rkr" style="background-image:url(${rk})"></i>` : '', pf = cos && cos.p && cos.p !== 'none' && ((!document.documentElement.classList.contains('rm') && ART['pfpa-' + cos.p]) || ART['pfp-' + cos.p]);
  if (pf) return `<span class="av pfp ${cls}${bd}${/^x\d/.test(cos.p) ? ' rkp' : ''}"><img src="${pf}" alt="" draggable="false">${fr}</span>`; return `<span class="av ${cls}${bd}" style="--a1:${A.a[0]};--a2:${A.a[1]}" title="${A.n}"><svg viewBox="0 0 100 100" aria-hidden="true">${A.s}</svg>${fr}</span>`; }
const avatarOf = i => ({ i, c: (AVATARS[i] || AVATARS[0]).c });
function escrow() { return store.get('escrow', null); }
function setEscrow(amount, where) { store.set('escrow', amount > 0 ? { amount: m2(amount), where, at: Date.now() } : null); if (DESKTOP) pushSave(true); } // chips at a table are written to disk at once
function creditWallet(n, msg) { if (n > 0) { wallet = m2(wallet + n); econ.bonusIn = m2((econ.bonusIn || 0) + n); save(); // bonusIn: every reward paid in cash (tests subtract it)
  const g = S.game; if (g && g.sess && g.shownCash != null && typeof g.renderCash === 'function') { g.sess.start = m2(g.sess.start + n); g.shownCash = m2(g.shownCash + n); g.renderCash(); } // a bonus during a slot session shows at once, and isn't slot profit
  if (msg) toast(msg, true); } }
function creditChips(n, msg) { if (n > 0) { addChips(chips, colorUp(n)); chips = cleanChips(chips); save(); if (msg) toast(msg, true); } }

class LocalConn {
  constructor() { this.kind = 'solo'; this.handlers = new Set(); this.status = 'online'; }
  on(h) { this.handlers.add(h); return this; }
  // Copy every message, exactly like the network does, so the page never shares objects with the host it's talking to.
  emit(m) { const c = JSON.parse(JSON.stringify(m)); setTimeout(() => { for (const h of this.handlers) h(c); }, 0); }
  open() { const p = profile(); this.pid = p.pid; this.lobby = new Host.Lobby(Host.realClock, { allowSolo: true }); this.lobby.hello(Object.assign({ v: PROTOCOL, lvl: Prog.level(), pr: Prog.pr(), keys: Prog.keys() }, p, { cos: Cos.mine() }), m => this.emit(m)); return this; }
  send(m) { const c = JSON.parse(JSON.stringify(m)); setTimeout(() => this.lobby && this.lobby.handle(this.pid, c), 0); }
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
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, pid: p.pid, secret: p.secret, name: p.name, avatar: p.avatar, lvl: Prog.level(), pr: Prog.pr(), keys: Prog.keys(), cos: Cos.mine(), card: SLOT ? Rw.card() : null }));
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
    if (this.conn && !this.conn.closed && (TEST ? this.conn.url === 'test' : this.conn.url === this.server())) return this.conn;
    if (this.conn) this.conn.close();
    if (TEST) { const t = new TestConn(); this.conn = t; t.on(m => this.onMsg(m, t)); t.open(); return t; }
    const c = new NetConn(this.server()); this.conn = c; c.on(m => this.onMsg(m, c)); c.open(); return c;
  },
  onMsg(m, conn) {
    const mine = this.view && this.view.conn === conn;
    const xevs = m && m.t === 'ev' ? m.evs : Array.isArray(m) ? m : null; if (xevs && !(mine && !this.view.dead)) creditRewards(xevs); // a table credits them when it shows that moment
    switch (m.t) {
      case '_status': if (conn === this.conn) { this.status = m.status; renderOnline(); if (m.status !== 'online') { Friends.pres = {}; Friends.lastDoing = undefined; } renderFriends(); } if (mine) this.view.netStatus(m.status); return;
      case 'welcome': return this.onWelcome(m, conn);
      case 'tables': this.list = m.list; return renderOnline();
      case 'joined': { const pd = this.pending && this.pending.conn === conn ? this.pending : null; this.pending = null;
        if (!pd && this.dropping === this.whereOf(conn)) { conn.send({ t: 'leave' }); return; } // a table you already left on your own: let it go
        return this.openTable(m.snap, conn, pd); }
      case 'left': return this.onLeft(m, conn);
      case 'kicked': toast(m.msg); return;
      case 'pong': return;
      case 'jp': if (conn.kind === 'online' && conn === this.conn) Jackpot.onMsg(m); return;
      case 'sl': if (conn === this.conn) SlotMeters.onMsg(m); return;
      case 'admin': if (conn === this.conn) House.apply(m); return;
      case 'notice': if (conn === this.conn) House.notice(m.text); return;
      case 'hot': if (conn === this.conn) House.hot(m.hot); return;
      case 'fr': if (conn === this.conn) Friends.onMsg(m); return;
      case 'emote': showEmote(m.pid, m.e); return;
      case 'pcard': { const f = PCardWait.get(m.pid); if (f) { PCardWait.delete(m.pid); f(m); } return; }
      case 'server': if (WEB && m.version && window.__VERSION && m.version !== window.__VERSION) showUpdateBar(m.version); return;
      case 'error':
        if (this.pending && (m.re === 'create' || m.re === 'join') && this.pending.conn === conn) {
          addChips(chips, this.pending.set); wallet = m2(wallet + this.pending.cash); setEscrow(0); save(); this.pending = null; if (conn.kind === 'solo') conn.close(); renderLobby();
        }
        if (m.fatal && mine) return this.leaveLocal(this.view, 'The casino server closed your table (it was probably updated).');
        if (mine) this.view.onError(m); else toast(m.msg);
        if (m.fatal && conn === this.conn) renderOnline();
        return;
      default: if (mine) this.view.onMsg(m);
    }
  },
  onWelcome(m, conn) {
    const where = this.whereOf(conn), es = escrow(), ab = store.get('abandon', null);
    if (ab === where) { // you left a table on your own while the server was out of reach, and already have those chips back
      store.del('abandon'); if (m.at) this.dropping = where;
      if (m.refund > 0) m = Object.assign({}, m, { refund: 0 });
    }
    const gone = this.view && this.view.conn === conn && !m.at && !this.pending; // the server restarted: your table no longer exists
    if (m.refund > 0) { creditChips(m.refund, `${money(m.refund)} in chips from your last table is back in your chip tray.`); if (es && es.where === where) setEscrow(0); }
    else if (es && es.where === where && !m.at && !this.pending) { creditChips(es.amount, `Your table closed while you were away. ${money(es.amount)} in chips is back in your chip tray.`); setEscrow(0); }
    if (gone) { const v = this.view; this.view = null; v.destroy(); hideTable(); showLobby(); if (!(es && es.where === where)) toast('Your table closed while the casino server restarted.'); }
    if (conn.kind === 'online') { conn.send({ t: 'list' }); if (conn === this.conn) { Jackpot.onMsg(m.jp); Jackpot.flush(); House.hot(m.hot); House.report(); Friends.sync(); } }
    renderOnline();
  },
  // Leave a table without the server's say-so (it can't be reached, or it closed the table): your chips come back as they
  // were before the hand in progress. If the server still has your seat, it's let go next time you connect.
  leaveLocal(view, why) {
    if (!view || view.dead) return;
    const conn = view.conn, where = this.whereOf(conn), es = escrow(), amt = es && es.where === where ? es.amount : view.myChips();
    if (conn.kind === 'online') { store.set('abandon', where); this.dropping = where; try { conn.send({ t: 'leave' }); } catch (e) { /* offline */ } }
    if (this.view === view) this.view = null; view.destroy(); hideTable(); setEscrow(0);
    creditChips(amt); if (conn.kind === 'solo') conn.close();
    showLobby(); toast(`${why} Your ${money(amt)} in chips is back in your chip tray.`, true);
  },
  onLeft(m, conn) {
    if (this.dropping === this.whereOf(conn) && !(this.view && this.view.conn === conn)) { this.dropping = null; return; } // already paid back when you left on your own
    creditChips(m.chips, m.chips > 0 ? `You colored up and carried ${money(m.chips)} in chips back to the lobby.` : ''); setEscrow(0);
    if (this.view && this.view.conn === conn) { this.view.destroy(); this.view = null; hideTable(); }
    if (conn.kind === 'solo') conn.close(); else conn.send({ t: 'list' });
    showLobby();
  },
  openTable(snap, conn, pd) {
    if (this.view) this.view.destroy();
    $('#lobby').classList.add('hidden'); closeModal();
    if (snap.table.game === 'poker') { this.view = new PokerView(conn, snap); this.view.mount(); try { history.replaceState(null, '', '#poker'); } catch (e) { /* ignore */ } return; }
    const V = { bj: BJView, uth: UTHView, rou: RouView, bac: BacView, tcp: TCPView, craps: CrapsView, djw: DJView, hcf: HCFView, pgp: PGView, smt: SMView }[snap.table.game]; this.view = new V(conn, snap);
    if (pd) this.view.rack = addChips(Object.assign({}, pd.set), tableMix(pd.cash, snap.table.rules.min));
    this.view.mount();
    if (pd && pd.cash) toast(`The dealer changes your ${money(pd.cash)} in cash for chips.`, true);
    // Sitting down with only big chips (a colored-up tray) at a smaller table: the dealer breaks the smallest one into betting chips.
    const mn = snap.table.rules.min, rk = this.view.rack, small = DEN.filter(d => (rk[d] || 0) > 0 && d <= 5 * mn);
    if (pd && !small.length && chipsTotal(rk) >= mn) { const big = DEN.slice().reverse().find(d => (rk[d] || 0) > 0); rk[big]--; addChips(rk, tableMix(big, mn)); this.view.renderRack(); toast(`The dealer breaks a ${chipName(big)} chip into betting chips.`, true); }
    const v = this.view; if (!(chipsTotal(v.rack) > 0) && !(v.myChips() > 0)) setTimeout(() => { if (S.game === v && !(v.myChips() > 0)) openBuyChips(v, true); }, 700); // no chips yet: the dealer asks for your buy-in
    try { history.replaceState(null, '', '#' + (snap.table.solo ? HASH_OF[snap.table.game] : 'online')); } catch (e) { /* ignore */ }
  },
  // Sit down with a set of chips from your tray plus cash for the dealer to change.
  seat(pick, conn, msg) {
    const set = cleanChips(pick.set || {}), cash = m2(pick.cash || 0), total = m2(chipsTotal(set) + cash);
    for (const d in set) if ((chips[d] || 0) < set[d]) { toast('You don’t have those chips.'); return false; }
    if (cash > wallet + 1e-9) { toast('You don’t have that much cash.'); return false; }
    for (const d in set) chips[d] -= set[d]; chips = cleanChips(chips); wallet = m2(wallet - cash);
    setEscrow(total, this.whereOf(conn)); save();
    this.pending = { set, cash, conn }; conn.send(Object.assign({ buyIn: total }, msg)); return true;
  },
  startSolo(game, rules, pick) {
    Snd.ok(); Friends.doing('solo'); const c = new LocalConn(); c.on(m => this.onMsg(m, c)); c.open();
    if (!this.seat(pick, c, { t: 'create', game, solo: true, limitIdx: limitIdxOf(game, rules), rules })) c.close();
  },
  startHost(o, pick) {
    const c = this.online(); this.seat(pick, c, { t: 'create', game: o.game, name: o.name, isPublic: o.isPublic, limitIdx: o.limitIdx, rules: o.rules });
    toast(this.status === 'online' ? 'Opening your table…' : 'Connecting to the casino server…', true);
  },
  join(o) {
    const c = this.online(); this.seat({ set: Object.assign({}, chips), cash: 0 }, c, { t: 'join', code: o.code, id: o.id }); toast('Finding the table…', true);
  },
};
function hideTable() { const w = $('#tableWrap'); w.classList.add('hidden'); w.innerHTML = ''; $('#chat') && $('#chat').remove(); S.game = null; document.body.classList.remove('attable'); document.title = 'Altitude Casino'; }

/* =====================================================================
   Table view: draws whatever the table host reports. It never decides an outcome.
   ===================================================================== */
// The button deck: each move gets a rendered button cap (src/img/btn-<color>.webp) with an engraved symbol.
const BTN_COL = { 'a-hit': 'green', 'a-stand': 'red', 'a-dbl': 'gold', 'a-split': 'blue', 'a-sur': 'slate', 'a-deal': 'ivory', 'a-clear': 'slate', 'a-ins': 'teal' };
const BTN_ICON = {
  hit: '<rect x="5" y="3" width="11" height="15" rx="2"/><path d="M18 14v7M14.5 17.5h7"/>',
  stand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-1V5.5a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.1L4.6 15.6a1.6 1.6 0 0 1 2.5-2l.9 1"/>',
  split: '<rect x="2.5" y="5.5" width="8" height="12" rx="1.6" transform="rotate(-14 6.5 11.5)"/><rect x="13.5" y="5.5" width="8" height="12" rx="1.6" transform="rotate(14 17.5 11.5)"/>',
  surrender: '<path d="M6 21V3.5M6 4.5h11l-2.4 4.2L17 13H6"/>',
  deal: '<path d="M8 5.5v13l10.5-6.5z"/>', spin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.4"/><path d="M12 3.5v6.1M12 14.4v6.1M3.5 12h6.1M14.4 12h6.1"/>',
  roll: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.3"/><circle cx="15.5" cy="15.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/>',
  ready: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', check: '<path d="M7 13.5V9a1.5 1.5 0 0 1 3 0v3m0-2.5a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V13m0-1a1.5 1.5 0 0 1 3 0v2.5A6.5 6.5 0 0 1 12.5 21h0A6.5 6.5 0 0 1 6 14.5V13M3 5l2 2M8 2.5v2.6M13 3l-1 2.3"/>',
  fold: '<rect x="3.5" y="7" width="9.5" height="13" rx="1.6" transform="rotate(-10 8 13.5)"/><path d="M14 8.5l5.6 1.6-3 10.4-4.3-1.2M15 5l4-2M17.5 6.5h3.5"/>',
  clear: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', rebet: '<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5v4.6h-4.6"/>', max: '<path d="M5 4.5h14M12 20V8.5M7 13l5-5 5 5"/>', min: '<path d="M5 19.5h14M12 4v11.5M7 11l5 5 5-5"/>',
  ins: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.8 12l2.2 2.2 4.4-4.4"/>', noins: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M9 9l6 6M15 9l-6 6"/>',
  _sitout: '<path d="M9 6v12M15 6v12"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', ready_: '', odds: '<ellipse cx="12" cy="7" rx="7" ry="2.6"/><path d="M5 7v4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V7M5 11v4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4"/>',
  up: '<path d="M3 20l6.5-10 3.4 5M9 20l6-9.5 6 9.5"/><path d="M12 8V2.5M9.4 5L12 2.4 14.6 5"/>', dn: '<path d="M3 9l5.5 7 4-4.6 3 3.600 5.500-7"/><path d="M12 16.500V22M9.400 19.500l2.600 2.600 2.600-2.600"/>', cash: '<rect x="2.500" y="6.500" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.700"/><path d="M5.500 9.500v5M18.500 9.500v5"/>',
  set: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', house: '<path d="M4 11.500L12 4.500l8 7M6.500 9.800V19.500h11V9.800M10 19.500v-5h4v5"/>',
  play: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>',
};
function btnGlyph(k, label) {
  const num = { double: '2×', x2: '×2', bet4: '4×', bet3: '3×', bet2: '2×', bet1: '1×', r1: '1×', r2: '2×', r3: '3×' }[k];
  if (num) return `<em>${num}</em>`;
  const key = k === 'deal' && /Ready/.test(label) ? 'ready' : k === 'spin' && /Ready/.test(label) ? 'ready' : k === 'roll' && /Ready/.test(label) ? 'ready' : k;
  return BTN_ICON[key] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${BTN_ICON[key]}</svg>` : `<em class="sm">${esc(label.slice(0, 1))}</em>`;
}
const LAYOUT_LOOK = new Set(["rou", "bac", "craps"]); // layout games redraw every chip when a look arrives
// Chips on a name plate: big amounts are shortened on upright phones so they fit under the name.
function plateMoney(v) { if (v < (S.orient === 'P' ? 100000 : 1000000)) return money(v >= 100000 ? Math.floor(v) : v); const m = v >= 1e9 ? [1e9, 'B'] : v >= 1e6 ? [1e6, 'M'] : [1e3, 'K'], x = v / m[0]; return '$' + (Math.floor(x * 100) / 100).toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2) + m[1]; }
// Presses on a printed betting layout (roulette, baccarat, craps). A finger is followed by its own press and release and never
// waits for a "click": an iPhone throws the click away when anything on the page changes while the finger is down (our line of bet
// info did just that), so no bet ever arrived. Holding a finger on a bet takes it back, like a right-click.
function layTaps(host, tap, back) {
  let d = null, at = -1e9; const now = () => performance.now();
  host.addEventListener('pointerdown', e => { d = e.pointerType === 'mouse' ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: now(), el: e.target }; });
  host.addEventListener('pointercancel', () => { d = null; });
  host.addEventListener('pointerup', e => { const q = d; if (!q || e.pointerId !== q.id) return; d = null; at = now(); if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 18) return; if (at - q.t > 550 && back(q.el)) return; tap(q.el, true); });
  host.addEventListener('click', e => { if (now() - at > 900) tap(e.target, false); });
  host.addEventListener('contextmenu', e => { if (now() - at < 900) return e.preventDefault(); if (back(e.target) || d) e.preventDefault(); if (d) { d = null; at = now(); } });
}
class TableView {
  backTip() { return document.documentElement.classList.contains('touch') ? 'Press and hold a bet to take it back' : 'Right-click a bet to take it back'; }
  // take the bet under a finger or a right-click back; false when there is none (the press then counts as a bet)
  layBack(el) { const z = el.closest('[data-k]'), i = this.mySeat(), k = z && z.dataset.k, b = i >= 0 && this.bets[i], has = !!(k && b && b[k] > 0) || !!(k && this.myLay && (this.myLay() || {})[k] > 0); if (has) this.takeBack(k); return has; }
  constructor(conn, snap) {
    this.conn = conn; this.solo = conn.kind === 'solo'; this.sel = store.get('chip', 25);
    this.q = []; this.pumping = false; this.disc = 0; this.unread = 0; this.rack = {}; this.ingest(snap);
    this.comp = {}; this.owed = []; this.frozen = null; // chips on each of your bets; winnings owed in kind; balances shown until the round settles
    this.looks = snap.looks ? JSON.parse(JSON.stringify(snap.looks)) : {}; this.roundLooks = this.looks; this.lookSent = '{}'; // other players' chip colors
    this.tier = tierOf(snap.table.game, snap.table.rules);
  }
  get r() { return this.t.rules; }
  L(o) { return this.LAY[o || S.orient]; }
  ingest(snap) {
    this.t = snap.table; this.me = snap.you; this.off = snap.now - Date.now();
    this.players = new Map(snap.players.map(p => [p.pid, p])); this.seats = snap.seats.slice();
    this.bets = snap.bets.slice(); this.srvBets = snap.bets.slice();
    this.sides = (snap.sides || Array(Host.SEATS).fill(null)).map(x => x ? Object.assign({}, x) : null); this.srvSides = this.sides.map(x => x && Object.assign({}, x));
    this.phase = snap.phase; this.deadline = snap.deadline; this.turn = snap.turn; this.chat = (snap.chat || []).slice();
    this.shoe = snap.shoe; this.snap = snap;
  }
  mount() {
    S.game = this; document.body.classList.add('attable'); const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden'); wrap.className = 'room-' + this.tier;
    S.el = h('div', 'tier-' + this.tier); S.el.id = 'stage'; wrap.appendChild(S.el); S.el.dataset.o = ''; S.orient = S.orient || 'L';
    S.ui = h('div', 'ui tier-' + this.tier); wrap.appendChild(S.ui);
    this.build(); if (!this.solo) this.buildChat();
    for (const c of [...S.el.children]) if (c.matches('.hud, .panel')) S.ui.appendChild(c); // screen-sized controls
    S.fit(); this.renderAll(); this.reconcile(); this.controls(); this.sessInit(); this._box = {}; S.fit(); // measure again with your seat drawn
    this.loop = setInterval(() => this.tick(), 250);
    if (this.snap.fresh && this.game === 'bj') this.say('New shoe — place your bets', 2200); else this.say(this.solo ? 'Place your bets' : `Welcome to ${this.t.name}`, 2000);
  }
  destroy() { clearInterval(this.loop); clearTimeout(this._leaveT); if (!this.dead) creditRewards(this.q || []); this.dead = true; const c = $('#chat'); if (c) c.remove(); if (this._offMenu) document.removeEventListener('pointerdown', this._offMenu); }
  send(m) { this.conn.send(m); }
  act(a, extra) { const m = Object.assign({ t: 'act', a }, extra || {}); if (!this.solo) { const lk = JSON.stringify(this.lookNow()); if (lk !== this.lookSent) { m.look = JSON.parse(lk); this.lookSent = lk; } } this.send(m); }
  // ---------- chip colors everyone sees ----------
  // Your look: the chips on each of your bets, sent with your actions so the other players draw the same chips.
  lookNow() { return this.comp; }
  syncLook() { if (!this.solo && JSON.stringify(this.lookNow()) !== this.lookSent) this.act('look'); }
  // The chips on a bet: yours from your rack records, another player's from what they sent (frozen when the round starts).
  lookOf(pid, id) { if (pid === this.me) return this.comp[id] || null; const L = (this.inRound() ? this.roundLooks : this.looks)[pid]; return L && L[id] || null; }
  // Which chips a payment would use, without taking them yet (the dealer takes them when the move goes through).
  // Layout games key their chips 'k:<bet>'; this gives another player's chips by bet, as sent.
  layLook(pid, round) { const L = (round ? this.roundLooks : this.looks)[pid] || {}; const o = {}; for (const id in L) if (/^[a-z]:/.test(id)) o[id.slice(2)] = L[id]; return o; } // layout bets: 'r:<bet>' roulette, 'k:<bet>' craps
  previewChips(amount) { const r = takeChips(JSON.parse(JSON.stringify(this.rack)), amount); return r ? r.taken : null; }
  where() { return Net.whereOf(this.conn); }
  // ---------- money ----------
  myChips() { const p = this.players.get(this.me); return p ? p.chips : 0; }
  betCost(b) { return !b ? 0 : typeof b === 'number' ? b : b.ante * 2 + (b.trips || 0); }
  myPending() { let t = 0; this.bets.forEach((b, i) => { if (this.seats[i] === this.me) t += this.betCost(b); }); (this.sides || []).forEach((sd, i) => { if (sd && this.seats[i] === this.me) for (const k in sd) t += sd[k]; }); return t; }
  avail() { return chipsTotal(this.rack); }
  // Keep the rack's total equal to what the table host says you have. Winnings and returned bets arrive as chips
  // the way a dealer pays them; anything owed back the other way is taken with change if needed.
  reconcile() {
    const target = m2(this.myChips() - (this.inRound() ? 0 : this.myPending())), have = chipsTotal(this.rack); let d = m2(target - have);
    for (let i = 0; i < this.owed.length && d > 0.004;) { // winnings and returned bets come back in the chips they were bet with
      const t = chipsTotal(this.owed[i]); if (t <= d + 0.004) { addChips(this.rack, this.owed[i]); d = m2(d - t); this.owed.splice(i, 1); } else i++;
    }
    if (d > 0.004) addChips(this.rack, colorUp(d)); else if (d < -0.004) takeChips(this.rack, -d);
    this.updBank();
  }
  record_(id, c) { if (id && c) { this.comp[id] = mergeChips(this.comp[id], c); } }
  // A bet of yours settled: queue its chips (and the winnings, in the same colors) to come back to your rack.
  payBack(comp, stake, ret) {
    if (!(ret > 0)) return null;
    const back = !sameTotal(comp, stake) ? colorUp(ret) : ret + 1e-9 >= stake ? mergeChips(comp, inKind(comp, m2(ret - stake))) : inKind(comp, ret);
    this.owed.push(back); return back;
  }
  // Take an exact set of chips if the rack has them (a rebet), otherwise the same amount in other chips.
  takeComp(comp, amount, id) {
    if (comp && sameTotal(comp, amount) && Object.entries(comp).every(([d, n]) => (this.rack[d] || 0) >= n)) { for (const d in comp) this.rack[d] -= comp[d]; this.record_(id, comp); return comp; }
    return this.takeAmount(amount, id);
  }
  // What a player's plate shows: chips in front of them. Bets come off when they're placed; winnings are added when the round is over.
  pendingOf(pid) { let t = 0; this.bets.forEach((b, i) => { if (b && this.seats[i] === pid) t += this.betCost(b); }); (this.sides || []).forEach((sd, i) => { if (sd && this.seats[i] === pid) for (const k in sd) t += sd[k]; }); return t; }
  shown(pid) { if (pid === this.me) return this.myShown(); const p = this.players.get(pid); return this.frozen && pid in this.frozen ? this.frozen[pid] : p ? Math.max(0, m2(p.chips - (this.inRound() ? 0 : this.pendingOf(pid)))) : 0; }
  myShown() { return this.frozen && this.me in this.frozen ? Math.min(this.frozen[this.me], this.avail()) : this.avail(); }
  // Take one chip of a denomination for a bet: from the rack, or the dealer breaks a bigger chip, or smaller chips make it up.
  takeDenom(d, id) {
    const r = this.rack;
    if ((r[d] || 0) > 0) { r[d]--; this.record_(id, { [d]: 1 }); return true; }
    const br = breakFor(r, d); if (br) { toast(`The dealer changes a ${chipName(br.big)} chip for you.`, true); r[d]--; this.record_(id, { [d]: 1 }); return true; }
    const res = takeChips(r, d); if (res) { this.record_(id, res.taken); return true; }
    return false;
  }
  takeAmount(a, id) { const res = takeChips(this.rack, a); if (res && res.broke) toast(`The dealer changes a ${chipName(res.broke)} chip for you.`, true); if (res) this.record_(id, res.taken); return res ? res.taken : null; }
  inRound() { return !['idle', 'betting'].includes(this.phase); }
  updBank() { this.setBank(this.myShown()); }
  buyChips(amount) {
    amount = m2(amount); if (!(amount > 0)) return;
    if (amount > wallet + 1e-9) { toast('You don’t have that much cash. Visit the cashier in the lobby.'); return; }
    wallet = m2(wallet - amount); const es = escrow(); setEscrow((es && es.where === this.where() ? es.amount : this.myChips()) + amount, this.where()); save();
    const mix = tableMix(amount, this.r.min); addChips(this.rack, mix); this.sessAdjust(amount);
    const p = this.players.get(this.me); if (p) p.chips = m2(p.chips + amount); // the host confirms with a player update
    if (this.frozen && this.me in this.frozen) this.frozen[this.me] = m2(this.frozen[this.me] + amount);
    this.act('rebuy', { amount }); Snd.cash();
    const bill = h('div', 'bill', `$${amount.toLocaleString()}`); const from = this.homePt(), to = this.trayPt(); pos(bill, from.x, from.y); S.fx.appendChild(bill);
    bill.animate([{ transform: 'translate(-50%,-50%) rotate(-8deg)' }, { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) rotate(4deg)`, opacity: 0.2 }], { duration: 520 * settings.speed, easing: 'ease-in-out', fill: 'forwards' }).finished.then(async () => {
      bill.remove(); await flyStack(amount, this.trayPt(), this.homePt(), 420); this.renderRack(); this.renderSeats(); });
    this.updBank(); this.controls();
  }
  trackEscrow() { if (!this.inRound()) setEscrow(this.myChips(), this.where()); }
  name(pid) { const p = this.players.get(pid); return p ? p.name : 'Player'; }
  // ---------- messages ----------
  onMsg(m) { if (m.t === 'ev') { this.q.push(...m.evs); this.pump(); } else if (m.t === 'chat') this.addChat(m, true); }
  onError(m) { toast(m.msg); this.bets = this.srvBets.slice(); if (this.srvSides) this.sides = this.srvSides.map(x => x && Object.assign({}, x)); this.renderBets(); this.reconcile(); this.controls(); }
  netStatus(s) {
    if (s === 'online') { if (this.lostAt) toast('Reconnected.', true); this.lostAt = 0; }
    else if (!this.lostAt) { this.lostAt = Date.now(); toast('Connection lost. Reconnecting… your seat is held for 90 seconds. Leave any time: your chips come with you.'); }
  }
  async pump() {
    if (this.pumping) return; this.pumping = true;
    try { while (this.q.length && !this.dead) { const e = this.q.shift(); try { await this.on(e); } catch (x) { console.error(x); } } }
    finally { this.pumping = false; }
    if (!this.dead) this.controls();
  }
  async on(e) {
    // balances: your bets come off as you place them; from the deal until the round settles, winnings wait
    if (e.t === 'round') { this.jpStart(e); this.frozen = {}; for (const p of this.players.values()) this.frozen[p.pid] = m2(e.chips && p.pid in e.chips ? e.chips[p.pid] : p.chips); this.roundLooks = JSON.parse(JSON.stringify(this.looks)); }
    if (e.t === 'xp') { Prog.award(e); const a = e.awards && e.awards[this.me]; if (a) xpFloat(Prog.boosted(a.xp)); return; }
    if (e.t === 'ach') { Ach.onEvent(e); setTimeout(() => Ach.show(), 700); return; }
    if (e.t === 'side' || e.t === 'settle') this.sessSide(e);
    if (e.t === 'end' && e.wageredBy && e.wageredBy[this.me] > 0 && this.sess) this.sess.hands++;
    HandLog.ev(this, e); if (e.t === 'end') { this.winEffects(e); HandLog.end(this, e); Rw.snap(); }
    switch (e.t) {
      case 'player': this.players.set(e.p.pid, Object.assign(this.players.get(e.p.pid) || {}, e.p)); this.renderSeats(); if (e.p.pid === this.me) { this.reconcile(); this.trackEscrow(); } else this.updBank(); return;
      case 'seat': this.seats[e.seat] = e.pid; this.renderSeats(); this.renderBets(); this.updBank(); return;
      case 'gone': this.players.delete(e.pid); this.renderSeats(); return;
      case 'bets': return this.onBets(e);
      case 'gift': this.onGift(e); return;
      case 'look': if (e.pid !== this.me) { this.looks[e.pid] = e.look || {}; if (!this.inRound() || LAYOUT_LOOK.has(this.game)) this.renderBets(); } return;
      case 'phase': this.phase = e.phase; this.deadline = e.deadline; this.off = e.now - Date.now(); this.turn = e.turn || null; this.phaseExtra = e; this.readySet = e.ready || []; if (e.note) toast(e.note); this.markTurn(); if (this.refocus) this.refocus(); this.markReady(); if (!this.inRound()) { this.trackEscrow(); this.renderBets(); this.reconcile(); } return;
      case 'chips': for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; } if (e.shoe) this.shoe = e.shoe; this.frozen = null; this.renderSeats(); this.reconcile(); this.owed = []; this.syncLook(); this.jpEnd(); this.sessEnd(); return;
      case 'insDecided': return;
      case 'auto': { const p = this.players.get(this.seats[e.seat]); this.say(`${p ? p.name : 'Player'} ran out of time and ${e.act === 'stand' ? 'stands' : e.act === 'hit' ? 'takes a card' : e.act === 'fold' ? 'folds' : 'checks'}`, 1500); return; }
      default: return this.onGame(e);
    }
  }
  async onBets(e) {
    this.srvBets = e.bets.slice();
    if (e.returned && !e.bets.some((b, i) => b && this.seats[i] === this.me) && this.myPending()) { this.owed.push(...Object.values(this.comp)); this.comp = {}; } // bets handed back come home in the same chips
    if (e.by && e.by !== this.me && e.amount && !e.cleared) {
      const np = this.plates[e.seat]; const target = this.betTarget(e.seat, e.kind);
      if (np && target) await flyStack(e.amount, S.pt(np), target, 320);
    }
    this.bets = e.bets.slice(); if (e.sides) { this.sides = e.sides.map(x => x ? Object.assign({}, x) : null); this.srvSides = this.sides.map(x => x && Object.assign({}, x)); }
    this.renderBets(); this.updBank(); this.renderSeats();
  }
  // ---------- frame ----------
  hud(title, menuExtra = []) {
    const hud = h('div', 'hud' + (this.solo ? '' : ' online')), me = this.players.get(this.me) || profile();
    const code = this.solo ? '' : `<button class="hb code" data-k="code" title="Copy the join code">${this.t.isPublic ? 'Public' : 'Private'} · <b>${esc(this.t.code)}</b></button>`;
    const items = [['odds', IC.odds, 'Rules & odds'], ['stats', IC.stats, 'Stats'], ['hands', DD_IC.hist, 'Recent hands'], ...menuExtra, ...(this.solo ? [] : [['friends', SM_IC.users, 'Friends & invites']]), ['settings', IC.set, 'Options']].concat(FullS.can() ? [['full', IC.full, DESKTOP ? 'Full screen (F11)' : 'Full screen']] : []);
    // phones keep only Leave, chat, full screen, the menu and your chips on the bar; these move into the menu
    const phone = [['promos', IC.trophy, `Jackpot <b class="jpv">${jpMoney()}</b>`], ['sess', IC.stats, 'This session'], ['emote', DD_IC.smile, 'Emotes'], ['coach', IC.coach, 'Coach'], ['sound', IC.snd, 'Sound'], ...(this.solo ? [] : [['code', SM_IC.users, `Join code <b>${esc(this.t.code)}</b>`]])];
    const onNow = k => (k === 'count' && settings.count) || (k === 'coach' && settings.coach) || (k === 'sound' && settings.sound), tog = new Set(['count', 'coach', 'sound']);
    hud.innerHTML = `<button class="hb" data-k="lobby" aria-label="Leave the table">${IC.back}<span class="t">Leave</span></button>
      <div class="ttl">${esc(title)}<small>${money(this.r.min)}–${money(this.r.max)}</small>${TIERS[this.tier].plaque ? `<span class="tierbadge t-${this.tier}">${TIERS[this.tier].plaque}</span>` : ''}</div>${xpPill()}<button class="hb jp" data-k="promos" title="Altitude Jackpot and promotions"><span>Jackpot</span><b class="jpv">${jpMoney()}</b></button>${code}
      ${this.solo ? '' : `<button class="hb" data-k="chat" aria-label="Chat">${IC.chat}<span class="t">Chat</span><i class="badge-n hidden" id="unread"></i></button>`}
      <button class="hb" data-k="emote" aria-label="Emotes">${DD_IC.smile}<span class="t">Emote</span></button>
      <button class="hb${settings.coach ? ' on' : ''}" data-k="coach" aria-pressed="${settings.coach}" title="Coach highlights the best play">${IC.coach}<span class="t">Coach</span></button>
      <button class="hb" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>
      ${WEB && FullS.can() ? `<button class="hb" data-k="full" aria-label="Full screen" title="Full screen">${IC.full}</button>` : ''}
      <div class="hmw"><button class="hb" data-k="menu" aria-haspopup="true" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
        <div class="hmenu hidden" role="menu">${phone.map(x => [...x, 'phm']).concat(items).map(([k, ic, l, c]) => `<button role="menuitem" data-k="${k}" class="${c || ''}${onNow(k) ? ' on' : ''}">${ic}<span>${l}</span>${tog.has(k) ? '<i class="tg"></i>' : ''}</button>`).join('')}</div></div>
      <div class="mecard">${avatarHTML(me.avatar, 'big', Cos.mine())}<div><b class="mn">${esc(me.name)}</b><span class="bank"><b id="bankv"></b><em>chips</em></span><span class="cashv">Cash <b id="cashv"></b></span></div></div>`;
    hud.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k !== 'menu') this.menu(false); this.hudClick(b.dataset.k, b); });
    this.hudEl = hud; this._offMenu = e => { if (!e.target.closest('.hmw')) this.menu(false); }; document.addEventListener('pointerdown', this._offMenu);
    return hud;
  }
  menu(open) { const m = this.hudEl && this.hudEl.querySelector('.hmenu'); if (m) m.classList.toggle('hidden', open === undefined ? !m.classList.contains('hidden') : !open); }
  hudClick(k, b) {
    if (k === 'lobby') return this.leave();
    if (k === 'menu') return this.menu();
    if (k === 'code') { try { navigator.clipboard.writeText(this.t.code).then(() => toast(`Join code ${this.t.code} copied.`, true), () => toast(`Join code: ${this.t.code}`, true)); } catch (e) { toast(`Join code: ${this.t.code}`, true); } return; }
    if (k === 'chat') return this.toggleChat();
    if (k === 'coach') { settings.coach = !settings.coach; this.hudEl.querySelectorAll('[data-k="coach"]').forEach(x => x.classList.toggle('on', settings.coach)); save(); this.controls(); toast(settings.coach ? 'Coach on: the best play is highlighted.' : 'Coach off.', true); return; }
    if (k === 'count') { settings.count = !settings.count; b.classList.toggle('on', settings.count); save(); this.updCount && this.updCount(); return; }
    if (k === 'sound') { settings.sound = !settings.sound; this.hudEl.querySelector('.hb[data-k="sound"]').innerHTML = settings.sound ? IC.snd : IC.mute; this.hudEl.querySelector('.hmenu [data-k="sound"]').classList.toggle('on', settings.sound); save(); Snd.chip(); return; }
    if (k === 'sess') { const x = this.hudEl.querySelector('.sessb'); if (x) x.click(); return; }
    if (k === 'full') return toggleFull();
    if (k === 'stats') return openStats(this.game);
    if (k === 'promos') return openModal('Promotions', [{ name: 'Promos', html: promosHTML }]);
    if (k === 'odds') return this.openOdds();
    if (k === 'settings') return openOptions(this);
    if (k === 'friends') return openFriends();
    if (k === 'emote') return openEmotes(b.closest('.hmenu') ? this.hudEl.querySelector('.hb[data-k="menu"]') : b);
    if (k === 'hands') return openHistory();
  }
  leave() {
    const inHand = this.inRound() && this.inThisHand();
    if (inHand && this.solo) { toast('Finish the hand before leaving the table.'); return; }
    // the server can't be reached (or turned this version away): leave anyway, with your chips as they were before this hand
    if (!this.solo && (this.conn.status !== 'online' || this.conn.fatal)) return Net.leaveLocal(this, 'You left while the casino server was out of reach.');
    if (inHand) toast("You'll leave when this hand finishes. Your moves will be played for you.", true);
    this.send({ t: 'leave' });
    if (!this.solo && !inHand) { clearTimeout(this._leaveT); this._leaveT = setTimeout(() => { if (S.game === this && !this.dead && !this.inRound()) Net.leaveLocal(this, 'The casino server didn’t answer, so you left on your own.'); }, 8000); }
  }
  panel() {
    const p = h('div', 'panel'); this.panelEl = p;
    const wrap = h('div', 'rackwrap'); const rack = h('div', 'rack'); this.rackEl = rack;
    rack.addEventListener('click', e => { const b = e.target.closest('.slot'); if (!b || b.disabled) return; this.sel = +b.dataset.d; store.set('chip', this.sel); this.renderRack(); Snd.chip(1); });
    const tabs = h('div', 'racktabs');
    const ex = h('button', 'rtab', `<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>Change chips`); ex.title = 'Swap chips for bigger or smaller ones'; ex.onclick = () => openExchange(this);
    const buy = h('button', 'rtab buy', `<b>+</b>Buy chips`); buy.title = 'Ask the dealer to change cash for chips'; buy.onclick = () => openBuyChips(this);
    const jp = h('button', 'rtab jpbet'); jp.onclick = () => { settings.jpBet = !settings.jpBet; save(); this.jpLabel(); toast(settings.jpBet ? `Jackpot bet on: ${money(JP_BET)} in cash a hand for a Jackpot hand. A royal flush in spades wins the Altitude Jackpot.` : 'Jackpot bet off.', true); };
    tabs.append(ex, buy, jp); wrap.append(tabs, rack); this.buyBtn = buy; this.exBtn = ex; this.jpBtn = jp; this.jpLabel();
    this.infoEl = h('div', 'info'); this.actsEl = h('div', 'acts'); this.betsEl = h('div', 'betsum');
    const mid = h('div', 'deckmid'); mid.append(this.infoEl, this.betsEl);
    p.classList.add('deck'); p.append(wrap, mid, this.actsEl); return p;
  }
  canBet() { return !this.inRound() && this.seats.includes(this.me); }
  markRack() { this.renderRack(); }
  renderRack() {
    if (!this.rackEl) return; const can = this.canBet(), r = this.rack, total = chipsTotal(r);
    // only the chips you actually have, like a real rack; "Change chips" breaks or colors up
    const dens = [1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000, 0.5].filter(d => (r[d] || 0) > 0);
    if (!dens.includes(this.sel)) { const ok = dens.filter(d => d >= 1); this.sel = ok.length ? (ok.filter(d => d <= this.sel).pop() || ok[0]) : 25; }
    if (!dens.length) { this.rackEl.innerHTML = '<p class="rackempty">No chips at the table yet. <b>Buy chips</b> to play.</p>'; if (this.buyBtn) this.buyBtn.disabled = !(wallet > 0); if (this.exBtn) this.exBtn.disabled = true; return; }
    this.rackEl.innerHTML = dens.map(d => {
      const n = r[d] || 0, usable = d >= 1 && (n > 0 || total + 1e-9 >= d);
      return `<button class="slot${d === this.sel ? ' sel' : ''}${n ? '' : ' none'}" data-d="${d}" ${can && usable ? '' : 'disabled'} aria-label="${chipName(d)} chips: ${n}">${stackHTML(d, n)}<span class="cnt">${n}</span><span class="dn">${chipName(d)}</span></button>`;
    }).join('');
    if (this.buyBtn) this.buyBtn.disabled = !(wallet > 0);
    if (this.exBtn) this.exBtn.disabled = !(total > 0);
  }
  jpLabel() { if (!this.jpBtn) return; this.jpBtn.classList.toggle('on', !!settings.jpBet); this.jpBtn.innerHTML = `<i></i>Jackpot ${money(JP_BET)}`; this.jpBtn.title = settings.jpBet ? 'Jackpot bet is on: click to stop' : `Play the Altitude Jackpot: ${money(JP_BET)} in cash a hand`; }
  // The Jackpot bet: taken in cash when a round you play in starts, its hand shown when the round ends.
  jpStart(e) {
    this.jpCards = null; if (!settings.jpBet || !e.bets || !e.seats) return;
    const mine = e.bets.some((b, i) => b && e.seats[i] === this.me && (typeof b === 'number' ? b > 0 : Object.values(b).some(x => typeof x === 'number' && x > 0)));
    if (!mine || (this.game === 'craps' && this.cs && this.cs.point)) return; // craps: on come-out rolls only
    if (wallet + 1e-9 < JP_BET) { if (!this.jpWarned) toast(`The Jackpot bet needs ${money(JP_BET)} in cash.`); this.jpWarned = true; return; }
    if (this.sess) this.sess.jp = m2(this.sess.jp - JP_BET); wallet = m2(wallet - JP_BET); econ.jpBets = (econ.jpBets || 0) + 1; econ.jpSpent = m2((econ.jpSpent || 0) + JP_BET); save(); Jackpot.add(m2(JP_BET * JP_CUT));
    this.jpCards = jackpotHand(); this.updBank();
  }
  jpEnd() { const c = this.jpCards; this.jpCards = null; if (c) showJackpotHand(this, c); }
  rackPt() { const b = this.rackEl.querySelector(`.slot[data-d="${this.sel}"]`) || this.rackEl; return S.pt(b); }
  homePt() { return S.pt(this.rackEl); }
  ownerPt(pid) { if (pid === this.me) return this.homePt(); const i = this.seats.indexOf(pid); return i >= 0 && this.plates[i] ? S.pt(this.plates[i]) : this.trayPt(); }
  trayPt() { return S.pt(this.trayEl); }
  // Upright phone: a lone player gets big betting circles and cards; they shrink as the table fills.
  // How big a seat is drawn (Hold'em, Three Card Poker): on an upright phone, as big as the nearest taken seat allows.
  seatK(L) {
    if (S.orient !== 'P') return L.k; const xs = L.seats.filter((q, i) => this.seats[i]).map(q => q[0]).sort((a, b) => a - b);
    const D = Math.min(1000, ...xs.slice(1).map((x, i) => x - xs[i])); return D < 200 ? L.k : 1.25;
  }
  neighbours() { return S.orient === 'P' && this.seats.some((p, i) => p && this.seats[i + 1]); } // two players side by side on an upright phone
  seatX(L, x, k) { return S.orient === 'P' ? Math.max(68 * k + 4, Math.min(L.W - 68 * k - 4, x)) : x; } // a big seat at the edge moves in a little
  // Held upright, the seats slide up when the browser leaves little height; the printed pay tables make room (they are in the rules too).
  adaptSeats(ratio) {
    const v = Math.round(Math.max(-170, Math.min(70, ratio * 600 - 990)) / 5) * 5; if (v === this._shift) return false; this._shift = v;
    this.LAY.P.seats.forEach((q, i) => { q[1] = [876, 902, 910, 902, 876][i] + v; }); this.LAY.P.felt[3] = 790 + v; return true;
  }
  seatCountChanged() { const n = this.seats.filter(Boolean).length; if (n === this._nSeated) return; const was = this._nSeated; this._nSeated = n; if (was != null && S.orient === 'P' && !this._relaying) { this._relaying = true; try { this.relayout(); this.renderAll && this.renderAll(); } finally { this._relaying = false; } } }
  setBank(v) { this.dispBank = v; (this.plates || []).forEach((pl, i) => { if (this.seats[i] === this.me) { const c = pl.querySelector('.pc'); if (c) c.textContent = plateMoney(v); } }); const el = $('#bankv'); if (el) el.textContent = money(v); const c = $('#cashv'); if (c) c.textContent = money(wallet); this.renderRack(); }
  say(msg, ms) { const s = this.sayEl; if (!s) return; if (!msg) { s.classList.remove('show'); return; } s.textContent = msg; s.classList.add('show'); clearTimeout(s._t); if (ms) s._t = setTimeout(() => s.classList.remove('show'), ms * settings.speed); }
  // Online, nothing is dealt until every seated player is ready. Your Ready button shows who you're waiting for,
  // and with no bets down you can sit the hand out instead.
  waitNames() { return [...new Set(this.seats.filter(Boolean))].filter(pid => { const p = this.players.get(pid); return p && p.connected !== false && !(this.readySet || []).includes(pid); }).map(pid => this.name(pid)); }
  iAmReady() { return (this.readySet || []).includes(this.me); }
  markReady() { if (!this.plates) return; const on = !this.solo && !this.inRound(); this.plates.forEach((p, i) => p.classList.toggle('rdy', on && !!this.seats[i] && (this.readySet || []).includes(this.seats[i]))); }
  setActs(list) {
    if (!this.solo && !this.inRound() && this.seats.includes(this.me) && this.game !== 'craps' && list.length) {
      list = list.map(a => Object.assign({}, a)); const dk = list.find(a => a.k === 'deal' || a.k === 'spin'), wait = this.waitNames().filter(n => n !== this.name(this.me));
      if (dk) { dk.label = this.iAmReady() ? 'Ready ✓' : 'Ready'; if (this.iAmReady()) { dk.off = true; dk.sub = wait.length ? 'waiting for ' + wait.join(', ') : 'dealing…'; } }
      if (!this.iAmReady() && !this.myPending() && this.phase === 'betting') list.push({ k: '_sitout', label: 'Sit out', cls: 'a-clear', sub: 'this hand' });
    }
    if (this.panelEl) this.panelEl.classList.toggle('playing', this.inRound() && ['bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt'].includes(this.game));
    this.actsEl.innerHTML = ''; this.btns = {};
    const util = new Set(['clear', 'rebet', 'min', 'max', 'x2', '_sitout', 'noins', 'odds', 'undo']);
    for (const a of list) {
      const col = BTN_COL[a.cls] || 'slate', size = a.cls === 'a-deal' ? ' big' : util.has(a.k) ? ' mini' : '', glyph = btnGlyph(a.k, a.label);
      const b = h('button', `act db c-${col}${size} ${a.cls}`, `<span class="cap" style="background-image:url(${ART['btn-' + col]})">${glyph}</span><b>${esc(a.label)}</b>${a.sub ? `<small>${esc(a.sub)}</small>` : ''}${a.key ? `<kbd>${esc(a.key)}</kbd>` : ''}`);
      b.disabled = !!a.off; b.onclick = () => a.k === '_sitout' ? this.sitOut() : this.press(a.k);
      if (a.key) b.title = 'Keyboard: ' + a.key; this.btns[a.k] = b; this.actsEl.appendChild(b);
    }
    this.renderBetSum();
  }
  // ---------- your bets, under the dealer's display ----------
  // Each game lists your bets as [label, amount, kind] (kind 'side' for side bets); the total follows.
  renderBetSum() {
    if (!this.betsEl) return; const L = (this.betLines ? this.betLines() : []).filter(x => x[1] > 0);
    const tot = m2(L.reduce((a, x) => a + x[1], 0));
    this.betsEl.innerHTML = L.length ? `${L.slice(0, 5).map(([l, v, k]) => `<span class="bp${k === 'side' ? ' side' : ''}"><i>${esc(l)}</i><b>${money(v)}</b></span>`).join('')}${L.length > 5 ? `<span class="bp more"><i>+${L.length - 5} more</i></span>` : ''}<span class="bp bp-tot"><i>${this.inRound() ? 'In play' : 'Total bet'}</i><b>${money(tot)}</b></span>`
      : `<span class="bp none"><i>No bets yet</i></span>`;
  }
  // ---------- this session: how you're doing since you sat down ----------
  worthNow() { return m2(this.myChips() + (this.myLay ? Object.values(this.myLay()).reduce((a, b) => a + b, 0) : 0)); }
  sessInit() { this.sess = { base: this.worthNow(), side: 0, jp: 0, hands: 0, total: 0, main: 0 }; this.renderSess(); }
  sessAdjust(d) { if (this.sess) this.sess.base = m2(this.sess.base + d); } // chips bought or given are not winnings or losses
  sessSide(e) { // a settled side bet of yours, from any game's events
    const me = this.me, g = this.game; let mine = false, net = 0;
    if (g === 'bj' && e.t === 'side') { mine = this.seats[e.spot] === me; net = e.ret - e.bet; }
    else if (e.t === 'settle' && (g === 'uth' || g === 'tcp' || g === 'djw' || g === 'hcf' || g === 'pgp' || g === 'smt')) { const u = this.us && this.us[e.seat]; mine = !!u && u.pid === me && (g === 'pgp' || g === 'smt' ? e.bet !== 'ante' : g === 'hcf' ? e.bet === 'flush' || e.bet === 'sf' : g === 'djw' ? e.bet === 'trips' || e.bet === 'bad' : g === 'uth' ? e.bet === 'trips' : e.bet === 'pp' || e.bet === 'six'); net = e.ret - e.stake; }
    else if (e.t === 'settle' && g === 'bac') { mine = e.pid === me && !['player', 'banker', 'tie'].includes(e.key); net = e.ret - e.stake; }
    else if (e.t === 'settle' && g === 'craps') { mine = e.pid === me && ['fire', 'small', 'tall', 'all'].includes(e.key); net = e.ret - e.stake; }
    if (mine && this.sess) this.sess.side = m2(this.sess.side + net);
  }
  sessEnd() { // the round is over: total = what you have now against what you sat down with
    const S2 = this.sess; if (!S2) return; S2.total = m2(this.worthNow() - S2.base); S2.main = m2(S2.total - S2.side); this.renderSess();
  }
  renderSess() {
    const S2 = this.sess; if (!S2 || !S.el || !this.hudEl) return;
    const all = m2(S2.total + S2.jp), sg = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`, cl = n => n > 0 ? 'pos' : n < 0 ? 'neg' : '';
    let b = this.hudEl.querySelector('.sessb');
    if (!b) { b = h('button', 'hb sessb'); b.title = 'Your results since you sat down'; b.onclick = e => { e.stopPropagation(); settings.sessOpen = !settings.sessOpen; save(); this.renderSess(); }; const jp = this.hudEl.querySelector('.jp'); (jp || this.hudEl.firstChild).after(b); }
    b.innerHTML = `<span>Session</span><b class="${cl(all)}">${sg(all)}</b>`; b.classList.toggle('on', !!settings.sessOpen);
    let el = this.sessEl; if (!el) { el = this.sessEl = h('div', 'sess'); el.onclick = () => { settings.sessOpen = false; save(); this.renderSess(); }; S.ui.appendChild(el); }
    el.classList.toggle('hidden', !settings.sessOpen);
    if (settings.sessOpen) { const r = b.getBoundingClientRect(); el.style.left = Math.round(Math.max(6, Math.min(innerWidth - 236, r.left + r.width / 2 - 115))) + 'px'; el.style.top = Math.round(r.bottom + 6) + 'px'; }
    const v = n => `<b class="${cl(n)}">${sg(n)}</b>`;
    el.innerHTML = `<div class="sh"><span>This session</span><em>${S2.hands} ${this.game === 'craps' ? 'roll' : this.game === 'rou' ? 'spin' : 'hand'}${S2.hands === 1 ? '' : 's'}</em></div>
      <div class="sr"><span>Main bets</span>${v(S2.main)}</div><div class="sr"><span>Side bets</span>${v(S2.side)}</div>${S2.jp ? `<div class="sr"><span>Jackpot bets</span>${v(S2.jp)}</div>` : ''}<div class="sr sx-tot"><span>Total</span>${v(all)}</div>`;
  }
  // Max and Double for games with one main bet per seat (blackjack, Hold'em, Three Card Poker). Each view says how its
  // main bet is held (mainOf), how many chips one more unit costs (unitCost: the Blind or a reserved Play), and how to add.
  mainSeats() { return this.seats.map((p, i) => p === this.me ? i : -1).filter(i => i >= 0); }
  roomFor(i) { const seats = this.mainSeats().length || 1, perSeat = this.avail() / seats - (this.reserveOf ? this.reserveOf(i) : 0); return Math.max(0, Math.min(this.r.max - this.mainOf(i), Math.floor(perSeat / this.unitCost() + 1e-9))); }
  quickActs(tot, lastTot) {
    const seats = this.mainSeats(); if (!seats.length) return [];
    const maxAdd = seats.reduce((a, i) => a + this.roomFor(i), 0), lastMain = this.lastMain ? this.lastMain() : 0;
    const dbl = tot ? seats.reduce((a, i) => a + Math.min(this.mainOf(i), this.roomFor(i)), 0) : 0;
    const minSeats = seats.filter(i => !this.mainOf(i)), minCost = minSeats.length * this.r.min * this.unitCost();
    return [{ k: 'min', label: 'Min', cls: 'a-clear', off: !minSeats.length || this.avail() + 1e-9 < minCost, sub: money(this.r.min) },
      { k: 'max', label: 'Max', cls: 'a-clear', off: maxAdd < 1, sub: maxAdd >= 1 ? money(seats.reduce((a, i) => a + this.mainOf(i) + this.roomFor(i), 0)) : '' },
      tot ? { k: 'x2', label: 'Double', cls: 'a-clear', off: dbl < 1, sub: dbl >= 1 ? money(seats.reduce((a, i) => a + this.mainOf(i), 0) + dbl) : '' }
        : { k: 'x2', label: 'Rebet ×2', cls: 'a-clear', off: !lastTot, sub: lastMain ? money(lastMain * 2) : '' }];
  }
  async quick(k) {
    if (this.inRound()) return; const seats = this.mainSeats(); if (!seats.length) return;
    if (k === 'x2' && !this.myPending()) { if (!this.last) return; await this.press('rebet'); if (!this.myPending()) return; }
    if (k === 'min') { // the table minimum on every one of your spots that has no main bet yet
      let n = 0; for (const i of seats) if (!this.mainOf(i) && this.avail() + 1e-9 >= this.r.min * this.unitCost()) { this.addMain(i, this.r.min); n++; }
      if (!n) toast(this.avail() < this.r.min * this.unitCost() ? 'Not enough chips for the minimum: buy more chips.' : 'You already have a bet down: Clear it first to start at the minimum.');
      this.renderBets(); this.updBank(); Snd.chip(2); this.controls(); return;
    }
    let any = false;
    for (const i of seats) {
      const add = k === 'max' ? this.roomFor(i) : Math.min(this.mainOf(i), this.roomFor(i));
      if (add >= 1) { this.addMain(i, add); any = true; }
    }
    if (!any) toast(k === 'max' ? (this.avail() < this.unitCost() ? 'Not enough chips: buy more to go to the max.' : `You’re at the table maximum (${money(this.r.max)}).`) : 'Not enough chips to double that.');
    this.renderBets(); this.updBank(); Snd.chip(3); this.controls();
  }
  sitOut() { this.act('deal'); toast('You’re sitting this hand out. Place a bet any time to play the next one.', true); }
  tip(k) { for (const key in this.btns) this.btns[key].classList.toggle('tip', key === k && settings.coach); }
  furniture(machine) {
    const f = this.furn = h('div', 'layer');
    this.trayEl = h('div', 'tray'); this.trayEl.innerHTML = ['#f3f1ea', '#c41f2f', '#c41f2f', '#1e8a3d', '#1e8a3d', '#1e8a3d', '#1b1b1d', '#1b1b1d', '#6b2d8f', '#e7b622'].map(c => `<i style="--c:${c}"></i>`).join('');
    this.shoeEl = h('div', 'shoe' + (machine ? ' machine' : ''), machine ? '<span class="led"></span><span class="lbl">Shuffler</span>' : '<div class="lvl"><i></i></div><div class="cut"></div>');
    this.shoeEl.style.setProperty('--back', this.backCol); this.shoeEl.style.setProperty('--back-img', `url(${backImg(this.backCol)})`);
    this.discEl = h('div', 'discard', '<i></i>'); this.discEl.style.setProperty('--back', this.backCol); this.discEl.style.setProperty('--back-img', `url(${backImg(this.backCol)})`);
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
  // The discard pile: the top card's back shows, and the paper edge underneath thickens as the shoe is dealt.
  setDiscard(n, total) { this.disc = n; this.discEl.classList.toggle('empty', !n); this.discEl.style.setProperty('--th', Math.min(18, 2 + 16 * n / (total || 1)).toFixed(1) + 'px'); }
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
    else openPlayerCard(pid, this);
  }
  // Win effects: everyone at the table sees yours on your plate when you win big (at least 1.5× what you bet)
  winEffects(e) {
    const nets = e.nets || (e.net != null ? { [this.me]: e.net } : {}), wb = e.wageredBy || {}, min = (this.r && this.r.min) || 5;
    for (const pid in nets) { const n = +nets[pid] || 0, w = +wb[pid] || 0; if (n <= 0 || !(w ? n >= w * 1.5 : n >= min * 3)) continue;
      const p = this.players.get(pid), fx = p && p.cos && p.cos.w, i = this.seats.indexOf(pid); if (fx && fx !== 'none' && i >= 0 && this.plates[i]) winFx(this.plates[i], fx, w ? n >= w * 4 : n >= min * 20); }
  }
  // Give chips to another player: to spot them a bet, or just to be generous. The chips go across in their own colors.
  openGift(pid) {
    const nm = this.name(pid), have = () => Math.floor(this.avail() + 1e-9);
    const presets = [...new Set([this.sel, 5, 25, 100, 500, 1000, 5000, 25000, 100000].filter(v => v >= 1 && v <= have()))].sort((a, b) => a - b).slice(-6);
    const fr = Friends.isFriend(pid);
    openModal(`${esc(nm)}`, [{ name: 'Give chips', html: () => `<div class="giftfr">${fr ? `<span class="ok">✓ ${esc(nm)} is your friend</span>` : `<button class="btn-o sm" id="gift-fr" data-friends>${SM_IC.users} Add ${esc(nm)} as a friend</button>`}</div><p class="lead">Spot ${esc(nm)} a bet, or just be generous. The chips come out of your rack (you have ${money(this.avail())} to spare).</p>
      ${presets.length ? `<div class="buyin">${presets.map(v => `<button class="bi" data-g="${v}"><b>${money(v)}</b><span>Give</span></button>`).join('')}</div>` : '<p class="warn">You have no spare chips right now.</p>'}
      <div class="row2"><label class="fld">Other amount<input id="gift-amt" type="number" min="1" max="${have()}" step="1" placeholder="Up to ${money(have())}"></label><div class="row end"><button class="btn-g" id="gift-go" disabled>Give</button></div></div>`,
      after: el => {
        const fb = el.querySelector('#gift-fr'); if (fb) fb.onclick = () => { Friends.add({ pid }); fb.disabled = true; fb.textContent = 'Request sent'; };
        const inp = el.querySelector('#gift-amt'), go = el.querySelector('#gift-go'), amt = () => { const v = Math.floor(+inp.value || 0); return v >= 1 && v <= have() ? v : 0; };
        inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go.click(); });
        inp.oninput = () => { go.disabled = !amt(); go.textContent = amt() ? `Give ${money(amt())}` : 'Give'; };
        const give = v => { if (!this.players.get(pid) || !this.seats.includes(pid)) { toast(`${nm} has left the table.`); closeModal(); return; }
          const c = this.takeAmount(v, 'gift'); if (!c) { toast('Not enough chips in your rack.'); return; } delete this.comp.gift;
          this.renderRack(); this.act('gift', { to: pid, amount: v, chips: c }); closeModal(); };
        el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => give(+b.dataset.g));
        go.onclick = () => { const v = amt(); if (v) give(v); };
      } }]);
  }
  onGift(e) {
    if (e.from === this.me) this.sessAdjust(-e.amount); if (e.to === this.me) this.sessAdjust(e.amount); // gifts aren't wins or losses
    const where = this.where(), es = escrow(), adj = d => { if (es && es.where === where) setEscrow(es.amount + d, where); };
    const at = pid => pid === this.me ? this.homePt() : this.ownerPt(pid);
    flyStack(e.amount, at(e.from), at(e.to), 520, e.chips || null);
    if (e.to === this.me) { this.owed.push(e.chips && sameTotal(e.chips, e.amount) ? Object.fromEntries(Object.entries(e.chips).map(([d, n]) => [+d, n])) : colorUp(e.amount)); adj(e.amount); Snd.cash(); toast(`${this.name(e.from)} gave you ${money(e.amount)} in chips.`, true); }
    else if (e.from === this.me) { adj(-e.amount); toast(`You gave ${this.name(e.to)} ${money(e.amount)} in chips.`, true); }
    else toast(`${this.name(e.from)} gave ${this.name(e.to)} ${money(e.amount)} in chips.`);
    if (this.chat) this.chatLine && this.chatLine({ sys: true, text: `${this.name(e.from)} gave ${this.name(e.to)} ${money(e.amount)}` });
  }
  rightSeat(i) {
    if (this.seats[i] !== this.me || this.inRound()) return;
    if (this.betCost(this.bets[i])) { this.act('clear'); this.bets = this.bets.map((b, k) => this.seats[k] === this.me ? null : b); this.renderBets(); this.updBank(); Snd.chip(1); }
    else this.act('stand', { seat: i });
  }
  renderSeats() {
    if (!this._relaying) this.seatCountChanged();
    for (let i = 0; i < this.plates.length; i++) {
      const pid = this.seats[i], p = pid && this.players.get(pid), el = this.plates[i];
      const pc = p && p.cos; el.className = 'plate' + (pc && pc.n && pc.n !== 'classic' ? ' np np-' + pc.n : '') + (!pid ? ' empty' : '') + (pid === this.me ? ' me' : '') + (p && !p.connected ? ' away' : '') + (el.classList.contains('mini') ? ' mini' : '') + (pid && !this.solo && !this.inRound() && (this.readySet || []).includes(pid) ? ' rdy' : '');
      el.innerHTML = !pid ? '<span class="sitnow">Sit here</span>' : `<span class="avw">${avatarHTML(p && p.avatar, '', pc)}${p && p.lvl ? lvBadge(p.lvl, 'corner', p.pr) : ''}</span><span class="pnw"><span class="pn">${esc(p ? p.name : '…')}</span>${Cos.title(pc) ? `<small class="ptl${/^x\d/.test(pc.t) ? ' t-' + pc.t : ''}">${esc(Cos.title(pc))}</small>` : ''}</span><span class="pc">${p ? plateMoney(this.shown(pid)) : ''}</span><i class="tbar"></i>`;
      el.title = !pid ? 'Click to take this seat' : pid === this.me ? 'Your seat. Right-click the circle to remove your bet or stand up.' : 'See their profile';
      if (pid) el.dataset.pid = pid; else delete el.dataset.pid;
      if (this.spotEls[i]) this.spotEls[i].classList.toggle('mine', pid === this.me), this.spotEls[i].classList.toggle('open', !pid);
      // Only seats with someone in them are drawn; open seats appear only while you're standing, so you can sit.
      const show = !!pid || !this.seats.includes(this.me);
      for (const x of this.seatEls(i)) x.classList.toggle('hid', !show);
    }
    this.placeSpot(); this.markTurn();
  }
  placeSpot() {
    if (!this.spotLayer) return;
    if (!this.spotlight) { this.spotlight = h('div', 'spotlight'); this.spotLayer.prepend(this.spotlight); }
    const i = this.seats.indexOf(this.me); this.spotlight.classList.toggle('hid', i < 0); if (i < 0) return;
    const [x, y] = this.seatXY(i); pos(this.spotlight, x, y); this.spotlight.style.setProperty('--k', S.orient === 'P' ? 0.65 : 1);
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
    stats.history.push({ t: Date.now(), b: m2(wallet + chipsTotal(chips) + this.myChips()) }); if (stats.history.length > 400) stats.history.shift();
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
const SIDE_SHORT = { p22: 'Push 22', pog: 'Pot', mmm: 'Matchmaker', war: 'War', bjm: 'BJ Match', mtd: 'Match Dealer' };
class BJView extends TableView {
  betLines() {
    const L = [], mineS = this.seats.map((p, i) => p === this.me ? i : -1).filter(i => i >= 0), tag = i => mineS.length > 1 ? ` · spot ${i + 1}` : '';
    if (this.inRound()) {
      for (const i of mineS) (this.hands[i] || []).forEach((hd, j, hs) => { const real = m2((hd.bet || 0) - (hd.free || 0)); if (real > 0) L.push([(hs.length > 1 ? `Hand ${j + 1}` : 'Main') + tag(i), real]); });
      for (const i of mineS) { const sd = (this.roundSides || [])[i]; if (sd) for (const k in sd) L.push([(SIDE_SHORT[k] || E.BJ_SIDES[k].name) + tag(i), sd[k], 'side']); }
    } else {
      for (const i of mineS) if (this.bets[i]) L.push(['Main' + tag(i), this.bets[i]]);
      for (const i of mineS) { const sd = (this.sides || [])[i]; if (sd) for (const k in sd) L.push([(SIDE_SHORT[k] || E.BJ_SIDES[k].name) + tag(i), sd[k], 'side']); }
    }
    return L;
  }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'bj'; this.backCol = '#9b1c22'; this.rc = 0; this.hands = [[], [], [], [], []]; this.dealerCards = [];
    this.shoeRem = this.shoe ? this.shoe.rem : this.r.decks * 52;
    this.LAY = {
      L: { W: 1280, H: 860, felt: [40, 66, 1240, 300, 440], shoe: [1130, 138], disc: [150, 138], tray: [640, 92, 300], dealer: [640, 128], arc: [640, -250, 567, 594, 612, 646, 380], spots: [[1080, 484], [860, 577], [640, 606], [420, 577], [200, 484]], plaque: [392, 140], count: [112, 330], say: [915, 196], sayW: 250, sc: 1.15, plateDy: 60, r: 54 },
      P: { W: 600, H: 1180, felt: [16, 66, 584, 540, 420], shoe: [488, 138], disc: [92, 138], tray: [300, 92, 190], dealer: [300, 128], arc: [300, -300, 600, 627, 645, 679, 270], spots: [[534, 740], [417, 784], [300, 799], [183, 784], [66, 740]], plaque: [300, 452], count: [34, 214], say: [300, 262], sc: 0.62, plateDy: 58, r: 54 },
    };
  }
  // Held upright, the betting spots slide down (or up) so the felt fills whatever height the phone's browser leaves.
  adapt(ratio) {
    const base = this.sideKeys().length ? 958 : 884, v = Math.round(Math.max(-150, Math.min(125, ratio * 600 - base)) / 5) * 5; if (v === this._shift) return false; this._shift = v;
    const P = this.LAY.P, y = [740, 784, 799, 784, 740]; P.spots.forEach((q, i) => { q[1] = y[i] + v; }); P.felt[3] = 620 + v; P.plaque[1] = 452 + Math.round(v * .55); return true;
  }
  get variant() { return E.bjVariant(this.r); }
  sideKeys() { return E.BJ_VARIANTS[this.variant].sides; }
  // Where each side-bet circle sits around a betting spot.
  sideTight() { return this.neighbours(); } // a full table on an upright phone: small side circles
  sidePos(i, k) {
    // Side bets sit in a row under the player's name plate: clear of the cards above and of the seats either side.
    const ks = this.sideKeys(), j = ks.indexOf(k), n = ks.length, P = S.orient === 'P', L = this.L(), [x, y] = L.spots[i], tight = this.sideTight();
    const gap = P ? (tight ? 34 : 60) : 58, dy = L.plateDy + (P ? (tight ? 62 : 72) : 72);
    return { x: x + (j - (n - 1) / 2) * gap, y: y + dy };
  }
  build() {
    document.title = (this.solo ? E.BJ_VARIANTS[this.variant].name : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture());
    this.plaque = h('div', 'plaque'); this.furn.appendChild(this.plaque);
    this.payEl = h('div', 'paycard'); this.payEl2 = h('div', 'paycard hidden'); this.furn.append(this.payEl, this.payEl2); // side-bet pay tables, printed on the felt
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
      // side-bet circles (Push 22, Blackjack Match, Match the Dealer) printed beside each betting spot
      const sideEls = {}, sideSt = {};
      for (const k of this.sideKeys()) {
        const se = h('div', 'spot side', `<span>${E.BJ_SIDES[k].short}</span>`); se.dataset.k = k; se.title = `${E.BJ_SIDES[k].name}: ${E.BJ_SIDES[k].blurb}`;
        se.setAttribute('role', 'button'); se.setAttribute('aria-label', `${E.BJ_SIDES[k].name}, seat ${i + 1}`);
        se.addEventListener('click', ev => { ev.stopPropagation(); this.addSide(i, k); });
        se.addEventListener('contextmenu', ev => { ev.preventDefault(); this.rightSeat(i); });
        const ss = h('div', 'stack sidest'); this.spotLayer.append(se, ss); sideEls[k] = se; sideSt[k] = ss;
      }
      (this.sideEls = this.sideEls || []).push(sideEls); (this.sideSt = this.sideSt || []).push(sideSt);
    }
    this.makeSeats(this.spotLayer); this.spotEls = this._spots;
    this.dealerEl = h('div', 'hand'); this.dealerTot = h('div', 'tot'); this.dealerEl.appendChild(this.dealerTot); this.dealerTot.style.display = 'none';
    this.cardLayer.appendChild(this.dealerEl);
    this.focusEl = h('div', 'splitfocus', '<span></span>'); this.focus = -1; this.cardLayer.prepend(this.focusEl);
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud(this.solo ? E.BJ_VARIANTS[this.variant].name : this.t.name, [['count', IC.count, 'Card count']]), this.panel());
  }
  relayout() {
    const L = this.L(), r = this.r;
    const [cx, cy, R1, R2, B1, B2, BW] = L.arc;
    const band = (r1, r2) => { const a1 = Math.acos(-BW / r2), a2 = Math.acos(BW / r2); const p = (rr, a) => `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
      return `M${p(r2, a1)} A${r2} ${r2} 0 0 0 ${p(r2, a2)} L${p(r1, a2)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} Z`; };
    const v = this.variant, pays = r.bjPays === 1.5 ? '3 TO 2' : r.bjPays === 1 ? '1 TO 1' : '6 TO 5', s17 = r.h17 ? 'Dealer must draw to 16 and hit soft 17' : 'Dealer must draw to 16 and stand on all 17s';
    const lines = { std: ['BLACKJACK PAYS ' + pays, s17, 'INSURANCE PAYS 2 TO 1'],
      free: ['FREE BET BLACKJACK', 'Dealer 22 pushes · Blackjack pays 3 to 2', 'FREE DOUBLES 9 · 10 · 11 · FREE SPLITS'],
      match: ['BLACKJACK PAYS ' + pays, s17, 'INSURANCE PAYS 2 TO 1'],
      dx: ['DOUBLE EXPOSURE', 'Dealer stands on all 17s', 'DEALER WINS TIES · BLACKJACK PAYS 1 TO 1'],
      ddm: ['DOUBLE DOWN MADNESS', 'Suited blackjack pays 2 to 1 · Dealer 22 pushes', 'DOUBLE ON ANY CARD · AS MANY TIMES AS YOU LIKE'] }[v];
    const print = `${arcPath(cx, cy, R1, 'bja1')}${arcPath(cx, cy, R2, 'bja2')}${arcPath(cx, cy, B2 - 9, 'bja3')}
      ${arcText('bja1', lines[0], 31)}
      ${arcText('bja2', lines[1], 17, 'rgba(255,248,225,.82)', 'font-weight="500"')}
      <path d="${band(B1, B2)}" fill="rgba(0,0,0,.14)" stroke="${GOLD}" stroke-width="2" opacity=".9"/>
      ${arcText('bja3', lines[2], lines[2].length > 30 ? 15 : 17)}`;
    this.clothHost.innerHTML = clothSVG('bj', L, print, this.tier);
    this.placeFurniture(L);
    pos(this.plaque, L.plaque[0], L.plaque[1]);
    const ks = this.sideKeys(), PT = sideBetPays(this.r); this.payEl.classList.toggle('hidden', !ks.length || S.orient === 'P');
    const lone = v === 'free'; this.payEl2.classList.toggle('hidden', !lone || S.orient === 'P'); // Free Bet: one pay table on each side of the felt
    const card = k => `<div class="pc"><b>${E.BJ_SIDES[k].name}</b>${PT[k].map(([a, b]) => `<span><i>${a}</i><em>${b}</em></span>`).join('')}</div>`;
    if (lone) { pos(this.payEl, 1090, 372); pos(this.payEl2, 190, 392); this.payEl.innerHTML = card('p22'); this.payEl2.innerHTML = card('pog'); }
    else if (ks.length) { pos(this.payEl, ks.length > 1 ? 1062 : 1090, 372); this.payEl.classList.toggle('two', ks.length > 1); this.payEl.innerHTML = ks.map(card).join(''); }
    // the dealer's callouts go on the open felt beside the dealer's cards, not over the printed layout
    this.sayEl.style.maxWidth = L.sayW ? L.sayW + 'px' : ''; this.sayEl.classList.toggle('wrap', !!L.sayW);
    this.plaque.innerHTML = `<small>${E.BJ_VARIANTS[v].name}</small><b>${money(r.min)} – ${money(r.max)}</b><i>${v === 'std' ? `${r.decks} decks · ${r.h17 ? 'Hits soft 17' : 'Stands on 17s'}` : v === 'free' || v === 'ddm' ? 'Dealer 22 pushes' : v === 'dx' ? 'Dealer wins ties' : 'Side bets open'}</i>`; this.plaque.title = bjRulesLine(r);
    pos(this.countEl, L.count[0], L.count[1]);
    this.spotEls.forEach((el, i) => {
      const [x, y] = L.spots[i]; el.classList.toggle('sm', S.orient === 'P'); pos(el, x, y); pos(this.spotSt[i], x, y); pos(this.spotAmt[i], x, y + (S.orient === 'P' ? 40 : 52) - 100);
      const ip = this.insPt(i); pos(this.insSt[i], ip.x, ip.y);
      pos(this.plates[i], x, y + L.plateDy + (S.orient === 'P' && i % 2 ? 22 : 0)); pos(this.bubbles[i], x, y - (S.orient === 'P' ? 30 : 40));
      for (const k of this.sideKeys()) { const p = this.sidePos(i, k), se = this.sideEls[i][k]; se.classList.toggle('sm', this.sideTight()); this.sideSt[i][k].classList.toggle('tight', this.sideTight()); pos(se, p.x, p.y); pos(this.sideSt[i][k], p.x, p.y); }
      this.layoutSpot(i);
    });
    this.spotAmt.forEach(a => a.style.display = 'none');
    this.layoutDealer(); this.updShoe(); this.updCount(); this.placeSpot();
  }
  seatEls(i) { return [this.spotEls[i], this.plates[i], ...Object.values((this.sideEls || [])[i] || {})]; }
  seatXY(i) { return this.L().spots[i]; }
  insPt(i) { const L = this.L(); const [cx, cy, , , B1, B2] = L.arc, [x, y] = L.spots[i]; const a = Math.atan2(y - cy, x - cx), rr = (B1 + B2) / 2 + 2; return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) }; }
  // Where a seat's hand(s) go. Each hand fans up and to the right (dx, dy per card). The fan and the card size are worked
  // out from the room to the nearest other player, so even six-card hands and split hands never reach a neighbour's
  // cards or bets (test/layout.py checks every game, a full table and a lone player, on a desktop and a phone).
  // Split hands squeezed between neighbours can get too small to read (a full table on a phone: 6 px wide before 2.1).
  // Then they open across the middle of the felt instead (focusSeat), whoever's turn it is, otherwise yours.
  handGeom(s, i, n) {
    const L = this.L(), [sx, sy] = L.spots[s], P = S.orient === 'P';
    if (n > 1 && this.focus === s) {
      // clear of the dealer's cards above: upright the cards fan up a little, sideways they fan to the right
      const dx = P ? 16 : 20, dy = P ? 13 : 4, wide = CW + (P ? 2 : 4) * dx, sc = Math.min(P ? (this._shift < -40 ? 0.84 : 0.95) : 0.84, ((L.W - 70) / n - 14) / wide), step = wide * sc + 14, bot = P ? Math.max(396, L.spots[0][1] - 246) : 392, x = L.W / 2 + (i - (n - 1) / 2) * step;
      return { x, sy: bot + 26, sc, dx, dy, left: P ? x - (CW + dx) * sc / 2 : x - wide * sc / 2, top: bot - CH * sc, focus: true };
    }
    const occ = this.seats.map((p, k) => p && k !== s ? k : -1).filter(k => k >= 0);
    const D = occ.length ? Math.min(...occ.map(k => Math.abs(L.spots[k][0] - sx))) : 1000;
    const tight = P && D < 200, dx = tight ? 4 : D < 300 ? 9 : 22, dy = tight ? 25 : D < 300 ? 22 : 17; // a full phone table: cards fan upwards, so they can be nearly as wide as the seat
    const base = Math.max(0.42, Math.min(P ? 1.12 : L.sc, (D - 8) / (CW + 5 * dx)));
    let sc = base, step = 0;
    if (n > 1) {
      sc = Math.min(base * 0.86, (D / n - 14) / (CW + 2 * dx)); step = (CW + 2 * dx) * sc + 6;
      // no room side by side: overlap them like a held hand, each one's corner still showing, never smaller than this
      if (sc < 0.5) { sc = Math.max(0.4, Math.min(0.5, base * 0.86, (D - 12) / (CW + 2 * dx + (n - 1) * 26))); step = Math.min(step < 0 ? 1e9 : (CW + 2 * dx) * sc + 6, (D - 12 - (CW + 2 * dx) * sc) / (n - 1)); }
    }
    const x = sx + (i - (n - 1) / 2) * step, w = (CW + dx) * sc;
    return { x, sy, sc, dx, dy, left: x - w / 2, top: sy - L.r - CH * sc, low: tight && n === 1 }; // low: the total sits on the bottom edge of the cards, clear of the neighbours
  }
  focusSeat() {
    this.focus = -1; const small = s => this.hands[s].length > 1 && this.handGeom(s, 0, this.hands[s].length).sc * CW * S.scale < 56, t = this.phase === 'turn' && this.turn ? this.turn.seat : -1;
    if (t >= 0 && this.hands[t].length > 1) return small(t) ? t : -1;
    const c = [0, 1, 2, 3, 4].filter(small); if (!c.length) return -1; const m = c.find(s => this.seats[s] === this.me); return m !== undefined ? m : c[0];
  }
  refocus() {
    const was = this.focus, now = this.focusSeat(); this.focus = now;
    if (was !== now) [was, now].forEach(s => { if (s >= 0) this.layoutSpot(s, true); });
    const el = this.focusEl; if (!el) return; el.classList.toggle('show', now >= 0); this.plaque.classList.toggle('hid', S.orient === 'P' && (now >= 0 || this._shift < -40)); // no room for the sign on a short screen
    if (now >= 0) { const n = this.hands[now].length, a = this.handGeom(now, 0, n), z = this.handGeom(now, n - 1, n), w = (CW + (S.orient === 'P' ? 2 : 4) * a.dx) * a.sc, top = a.top - 2.2 * a.dy * a.sc - 26;
      el.style.left = a.x - w / 2 - 14 + 'px'; el.style.width = z.x - a.x + w + 28 + 'px'; el.style.top = top + 'px'; el.style.height = a.sy + 24 - top + 'px';
      el.firstChild.textContent = this.seats[now] === this.me ? 'Your split hands' : `${this.name(this.seats[now])}’s split hands`; }
  }
  layoutSpot(s, only) {
    if (!only) this.refocus();
    const hs = this.hands[s], n = hs.length;
    hs.forEach((hd, i) => {
      const g = this.handGeom(s, i, n); hd.sc = g.sc; hd.fan = [g.dx, g.dy]; hd.low = !!g.low;
      pos(hd.el, g.left, g.top); hd.el.style.transform = `scale(${g.sc})`;
      hd.cards.forEach((c, k) => this.placeCard(hd, c, k));
      const by = g.sy; pos(hd.betSt, g.x, by); pos(hd.dblSt, g.x + 34 * g.sc, by + 18 * g.sc); pos(hd.paySt, g.focus ? g.x + 44 : n > 1 ? g.x : g.x + 56 * g.sc, g.focus ? by : n > 1 ? by + 46 * g.sc : by - 4); hd.el.classList.toggle('infocus', !!g.focus);
      pos(hd.badge, g.x, g.top + CH * g.sc / 2);
    });
  }
  placeCard(hd, el, k) { const side = el._side, [dx, dy] = hd.fan || [22, 17]; pos(el, k * dx + (side ? 18 : 0), -k * dy + (side ? 10 : 0)); el.style.transform = side ? 'rotate(90deg)' : ''; pos(hd.tot, -6, CH - 16);  if (hd.low) pos(hd.tot, (CW + dx) / 2, CH + 4); hd.tot.style.transform = hd.low ? 'translate(-50%,-50%)' : ''; }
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
    if (R && this.inRound() && !this.dealerCards.length && !this.hands.some(h => h.length)) { // only an empty table is dealt from the snapshot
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
      renderStack(this.spotSt[i], b, this.lookOf(this.seats[i], 'bj:' + i));
      if (!this.inRound()) for (const k of this.sideKeys()) { const a = (this.sides[i] || {})[k] || 0; renderStack(this.sideSt[i][k], a, this.lookOf(this.seats[i], `bjs:${k}:${i}`)); }
    }
  }
  addSide(i, k) {
    if (this.inRound()) return;
    if (this.seats[i] !== this.me) { this.clickSeat(i); return; }
    const v = this.sel, cur = this.sides[i] || {}, nb = m2((cur[k] || 0) + v), err = new E.Blackjack(this.r, 0).sideError(k, nb, this.bets[i] || 0, cur);
    if (err) { toast(err); return; }
    const from = this.rackPt(); if (!this.takeDenom(v, `bjs:${k}:${i}`)) { toast('Not enough chips at the table. Buy chips with cash, or pick a smaller chip.'); return; }
    this.sides[i] = Object.assign({}, cur, { [k]: nb }); this.updBank();
    const p = this.sidePos(i, k); flyStack(v, from, p, 280).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v, kind: k }); this.controls();
  }
  betTarget(seat, kind) { if (kind && kind !== 'main' && this.sideEls && this.sideEls[seat][kind]) return this.sidePos(seat, kind); const st = this.spotSt[seat]; return { x: parseFloat(st.style.left), y: parseFloat(st.style.top) }; }
  mainOf(i) { return this.bets[i] || 0; }
  unitCost() { return 1; }
  lastMain() { return this.last ? this.last.reduce((a, b, i) => a + (b && this.seats[i] === this.me ? b : 0), 0) : 0; }
  addMain(i, amt) { const c = this.takeAmount(amt, 'bj:' + i); if (!c) return; this.bets[i] = m2((this.bets[i] || 0) + amt); this.act('bet', { seat: i, amount: amt }); const st = this.spotSt[i]; if (st) flyStack(amt, this.rackPt(), { x: parseFloat(st.style.left), y: parseFloat(st.style.top) }, 280, c).then(() => this.renderBets()); }
  addChip(i) {
    const v = this.sel;
    if ((this.bets[i] || 0) + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)} per spot.`); return; }
    const from = this.rackPt(); if (!this.takeDenom(v, 'bj:' + i)) { toast('Not enough chips at the table. Buy chips with cash, or pick a smaller chip.'); return; }
    this.bets[i] = m2((this.bets[i] || 0) + v); this.updBank();
    const st = this.spotSt[i]; flyStack(v, from, { x: parseFloat(st.style.left), y: parseFloat(st.style.top) - (breakdown(this.bets[i]).length - 1) * 5 }, 280).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v }); this.controls();
  }
  // ---------- controls ----------
  controls() {
    if (this.dead || !this.actsEl) return;
    const mineSeats = this.seats.map((p, i) => p === this.me ? i : -1).filter(i => i >= 0);
    if (!this.inRound()) {
      const tot = this.myPending(), lastTot = this.last ? this.last.reduce((a, b) => a + (b || 0), 0) + (this.lastSides || []).reduce((a, sd) => a + (sd ? Object.values(sd).reduce((x, y) => x + y, 0) : 0), 0) : 0;
      this.setActs([
        { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot || !!tot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        ...this.quickActs(tot, lastTot),
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' },
      ]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      this.infoEl.innerHTML = !mineSeats.length ? '<b>Take a seat</b>Click a seat to sit down'
        : tot ? `<b>Bet ${money(tot)}${cd}</b>${this.solo ? 'Click circles to add chips · right-click removes' : 'Press Ready when you are set'}`
        : `<b>Place your bet${cd}</b>Pick a chip, then click your circle${this.sideKeys().length ? ' · side bets in the small circles' : ''}`;
      this.tip(null); this.markRack(); return;
    }
    if (this.phase === 'insurance') {
      const elig = (this.phaseExtra && this.phaseExtra.spots || []).filter(s => this.seats[s] === this.me && this.hands[s].length);
      if (elig.length && !this.insDone) {
        const allBJ = elig.every(s => this.hands[s][0] && E.isBJ(this.hands[s][0].vals)), anyBJ = elig.some(s => this.hands[s][0] && E.isBJ(this.hands[s][0].vals));
        const cost = elig.reduce((a, s) => a + (E.isBJ(this.hands[s][0].vals) ? 0 : this.hands[s][0].bet / 2), 0);
        this.setActs([{ k: 'noins', label: allBJ ? 'No thanks' : 'No insurance', cls: 'a-clear', key: 'N' },
          { k: 'ins', label: allBJ ? 'Even money' : anyBJ ? 'Insure / even money' : 'Insurance', cls: 'a-ins', key: 'I', sub: cost ? money(cost) : '1 to 1 now', off: cost > this.myChips() + 1e-9 }]);
        this.infoEl.innerHTML = `<b>Insurance?${this.deadline ? ` <span id="cd">${this.secsLeft()}</span>s` : ''}</b>Pays 2 to 1 if the dealer has blackjack${settings.coach ? ' · Coach: decline' : ''}`;
        this.tip('noins'); return;
      }
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me) {
      const a = this.turn.acts || {}, hd = this.hands[this.turn.seat][this.turn.hand]; if (!hd) return;
      this.setActs([
        ...(this.r.surrender ? [{ k: 'surrender', label: 'Surrender', cls: 'a-sur', off: !a.surrender, key: 'R' }] : []), // games without surrender don't show the button
        ...(this.variant === 'ddm' ? [] : [{ k: 'split', label: a.free && a.free.split ? 'Free split' : 'Split', cls: 'a-split', off: !a.split, key: 'P', sub: a.split ? (a.free && a.free.split ? 'on the house' : '+' + money(hd.base || hd.bet)) : '' }]),
        { k: 'double', label: a.free && a.free.double ? 'Free double' : 'Double', cls: 'a-dbl', off: !a.double, key: 'D', sub: a.double ? (a.free && a.free.double ? 'on the house' : '+' + money(this.variant === 'ddm' ? hd.bet : hd.base || hd.bet)) : '' },
        { k: 'hit', label: 'Hit', cls: 'a-hit', off: !a.hit, key: 'H' },
        { k: 'stand', label: 'Stand', cls: 'a-stand', off: a.stand === false, key: 'S' },
      ]);
      const { total, soft } = E.bjTotal(hd.vals); const up = E.bjVal(this.dealerCards[0]._c); const adv = this.advice();
      const n = this.hands[this.turn.seat].length;
      const dv = this.variant === 'dx' && this.dealerCards[1] && this.dealerCards[1]._c != null ? E.bjTotal([this.dealerCards[0]._c, this.dealerCards[1]._c]) : null;
      const fr = a.free ? (a.free.double && a.free.split ? ' · free double or split' : a.free.double ? ' · free double' : ' · free split') : '';
      this.infoEl.innerHTML = `<b>${soft && total < 21 ? 'Soft ' : ''}${total} vs dealer ${dv ? (dv.soft && dv.total < 21 ? 'soft ' : '') + dv.total : up === 11 ? 'Ace' : up}${this.deadline ? ` · <span id="cd">${this.secsLeft()}</span>s` : ''}</b>${n > 1 ? `Hand ${this.turn.hand + 1} of ${n}` : 'Your turn'}${fr}${settings.coach ? ` · Coach: <span style="color:#fff3c4">${cap(adv)}</span>` : ''}`;
      this.tip(adv); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.waitingInfo(); this.tip(null);
  }
  advice() {
    if (!this.turn) return null; const hd = this.hands[this.turn.seat][this.turn.hand]; const a = this.turn.acts || {};
    if (this.variant === 'ddm') return E.ddmAdvise(hd.vals, this.dealerCards[0]._c, a).best;
    if (this.variant === 'free' || this.variant === 'dx') { const base = hd.base || hd.bet || 1; return E.bjAdvise(this.r, hd.vals, this.dealerCards.map(c => c._c), a, { r: Math.round((hd.bet - (hd.free || 0)) / base), f: Math.round((hd.free || 0) / base) }).best; }
    let code = E.bjStrategy(hd.vals, E.bjVal(this.dealerCards[0]._c), this.r, { double: a.double, split: a.split, surrender: a.surrender });
    if (code === 'H' && !a.hit) code = 'S'; return E.ACTION_OF[code];
  }
  inThisHand() { return this.hands.some((hs, s) => hs.length && this.seats[s] === this.me); }
  async press(k) {
    if (k === 'min' || k === 'max' || k === 'x2') return this.quick(k);
    if (k === 'clear') { this.act('clear'); this.bets = this.bets.map((b, i) => this.seats[i] === this.me ? null : b); this.sides = this.sides.map((x, i) => this.seats[i] === this.me ? null : x); this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.controls(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) {
      const sideTot = i => { const sd = (this.lastSides || [])[i]; return sd ? Object.values(sd).reduce((a, b) => a + b, 0) : 0; };
      const need = this.last.reduce((a, b, i) => a + (b && this.seats[i] === this.me ? b + sideTot(i) : 0), 0); if (need > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      this.last.forEach((v, i) => { if (v && this.seats[i] === this.me && this.takeComp(this.lastComp && this.lastComp[i], v, 'bj:' + i)) { this.bets[i] = v; this.act('bet', { seat: i, amount: v });
        const sd = (this.lastSides || [])[i]; if (sd) for (const k of this.sideKeys()) if (sd[k] && this.takeComp(this.lastSideComp && this.lastSideComp[`${k}:${i}`], sd[k], `bjs:${k}:${i}`)) { this.sides[i] = Object.assign({}, this.sides[i], { [k]: sd[k] }); this.act('bet', { seat: i, amount: sd[k], kind: k }); } } });
      this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); if (k === 'rebet') return;
    }
    if (k === 'deal') { if (!this.myPending()) { toast('Place a bet first.'); return; } this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>Dealing…</b>' : '<b>Ready</b>Waiting for the other players'; return; }
    if (this.phase === 'insurance' && (k === 'ins' || k === 'noins')) {
      stats.bj.coachN++; if (k === 'noins') stats.bj.coachOK++; else if (settings.coach) toast('Coach: basic strategy never takes insurance.');
      this.insDone = true; this.act('ins', { take: k === 'ins' }); this.setActs([]); this.infoEl.innerHTML = '<b>Insurance</b>Waiting for the other players'; return;
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me && ['hit', 'stand', 'double', 'split', 'surrender'].includes(k)) {
      if (!this.turn.acts[k]) return;
      const adv = this.advice(); stats.bj.coachN++; if (k === adv) stats.bj.coachOK++; else if (settings.coach) toast(`The coach says ${cap(adv)} here.`);
      const hd = this.hands[this.turn.seat][this.turn.hand], fr = this.turn.acts.free || {};
      const cost = k === 'double' && !fr.double ? (this.variant === 'ddm' ? hd.bet : hd.base || hd.bet) : k === 'split' && !fr.split ? hd.base || hd.bet : 0;
      this.act('play', Object.assign({ act: k }, cost && !this.solo ? { chips: this.previewChips(cost) } : {})); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null);
      this.infoEl.innerHTML = `<b>${{ hit: 'Hit', stand: 'Stand', double: 'Double down', split: 'Split', surrender: 'Surrender' }[k]}</b>${k === 'stand' || k === 'surrender' ? 'Over to the dealer' : 'Dealing your card…'}`; // never leave a decision you've made on screen
    }
  }
  // ---------- hands ----------
  newHand(s, bet) {
    const el = h('div', 'hand'), tot = h('div', 'tot'), badge = h('div', 'badge'), betSt = h('div', 'stack'), dblSt = h('div', 'stack'), paySt = h('div', 'stack');
    tot.style.display = 'none'; el.appendChild(tot); this.cardLayer.append(el, betSt, dblSt, paySt, badge);
    return { el, tot, badge, betSt, dblSt, paySt, cards: [], vals: [], bet, base: bet, free: 0, dbl: 0, sc: 1, pid: this.seats[s] };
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
        if (e.bets.some((b, i) => b && e.seats[i] === this.me)) { this.last = e.bets.map((b, i) => e.seats[i] === this.me ? b : 0); this.lastSides = (e.sides || []).map((sd, i) => e.seats[i] === this.me && sd ? Object.assign({}, sd) : null); this.lastSideComp = {}; }
        this.clearPots(); this.roundSides = (e.sides || []).map(sd => sd ? Object.assign({}, sd) : null); this.sideComp = {};
        for (let s2 = 0; s2 < Host.SEATS; s2++) for (const k of this.sideKeys()) {
          const a = (this.roundSides[s2] || {})[k] || 0, c = e.seats[s2] === this.me ? this.comp[`bjs:${k}:${s2}`] : e.seats[s2] ? this.lookOf(e.seats[s2], `bjs:${k}:${s2}`) : null;
          if (c && e.seats[s2] !== this.me) this.sideComp[`${k}:${s2}`] = c;
          if (c && e.seats[s2] === this.me) { this.sideComp[`${k}:${s2}`] = c; (this.lastSideComp = this.lastSideComp || {})[`${k}:${s2}`] = Object.assign({}, c); }
          renderStack(this.sideSt[s2][k], a && e.bets[s2] >= this.r.min ? a : 0, c);
        }
        this.sides = Array(Host.SEATS).fill(null); this.srvSides = Array(Host.SEATS).fill(null); // a late error must not bring last hand's side bets back
        this.phase = 'dealing'; this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice();
        for (let s = 0; s < Host.SEATS; s++) {
          this.hands[s].forEach(hd => this.removeHandUI(hd)); this.hands[s] = [];
          const b = e.bets[s]; renderStack(this.spotSt[s], 0);
          if (b && b >= this.r.min && e.seats[s]) {
            const hd = this.newHand(s, b); hd.pid = e.seats[s]; this.hands[s].push(hd);
            if (hd.pid === this.me) { hd.comp = this.comp['bj:' + s]; (this.lastComp = this.lastComp || [])[s] = hd.comp ? Object.assign({}, hd.comp) : null; }
            else hd.comp = this.lookOf(hd.pid, 'bj:' + s);
            renderStack(hd.betSt, b, hd.comp);
          }
          this.layoutSpot(s);
        }
        this.comp = {};
        this.roundMine = e.bets.reduce((a, b, i) => a + (b && e.seats[i] === this.me ? b : 0), 0);
        // expected cost of your side bets this round, each at its own exact house edge
        this.roundSideTheo = (e.sides || []).reduce((a, sd, i) => a + (sd && e.seats[i] === this.me && e.bets[i] >= this.r.min ? Object.entries(sd).reduce((x, [k, v]) => x + v * (E.bjSideEdge(k, this.r.decks, this.r.h17) || 0) / 100, 0) : 0), 0);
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
      case 'insBet': { const pid = this.seats[e.spot]; let c = null; if (pid === this.me) { c = this.takeAmount(e.amount); (this.insComp = this.insComp || {})[e.spot] = c; this.renderRack(); } await flyStack(e.amount, this.ownerPt(pid), this.insPt(e.spot), 430, c); renderStack(this.insSt[e.spot], e.amount, c); if (pid === this.me) stats.bj.ins++; return; }
      case 'peek': {
        if (this.variant === 'dx') { if (e.bj) this.say('Dealer has blackjack'); await sleep(400); return; }
        this.say(E.bjVal(this.dealerCards[0]._c) === 11 ? 'Dealer checks for blackjack…' : 'Ten showing — dealer checks for blackjack…');
        const hole = this.dealerCards[1]; await hole.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotateX(28deg)' }, { transform: 'none' }], { duration: 750 * settings.speed, easing: 'ease-in-out' }).finished.catch(() => {});
        if (!e.bj) this.say('No blackjack', 900); await sleep(250); return;
      }
      case 'insResult': {
        const p = this.insPt(e.spot), pid = this.seats[e.spot];
        const ic = pid === this.me && this.insComp ? this.insComp[e.spot] : null;
        if (e.win) { if (pid === this.me) this.payBack(ic, e.amount, e.ret); await flyStack(e.amount * 2, this.trayPt(), { x: p.x + 40, y: p.y }, 430, ic && inKind(ic, e.amount * 2)); await sleep(350); await flyStack(e.ret, p, this.ownerPt(pid)); }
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
        const hd = this.hands[e.spot][e.hand]; if (hd) hd.el.classList.add('active'); this.refocus(); return;
      }
      case 'split': {
        const hd = this.hands[e.spot][e.hand]; const nh = this.newHand(e.spot, e.amount); nh.split = hd.split = true; nh.base = e.amount;
        const moved = hd.cards.pop(); hd.vals.pop(); const from = S.pt(moved);
        this.hands[e.spot].splice(e.hand + 1, 0, nh); nh.cards.push(moved); nh.vals.push(moved._c); nh.el.appendChild(moved);
        if (e.free) { nh.free = e.amount; this.layoutSpot(e.spot); this.say('Free split: the dealer puts a free bet on the new hand', 1300); await lammer(nh.betSt, e.amount, this.trayPt()); }
        else {
          if (this.seats[e.spot] === this.me) { nh.comp = this.takeAmount(e.amount); this.renderRack(); } else nh.comp = e.comp || null;
          this.layoutSpot(e.spot); renderStack(nh.betSt, e.amount, nh.comp); await flyStack(e.amount, this.ownerPt(this.seats[e.spot]), S.pt(nh.betSt), 430, nh.comp);
        }
        this.updTot(hd); this.updTot(nh); if (this.seats[e.spot] === this.me) stats.bj.split++;
        if (e.coins) this.potCoin(e.spot, e.coins);
        const to = S.pt(moved); moved.animate([{ transform: `translate(${(from.x - to.x) / nh.sc}px,${(from.y - to.y) / nh.sc}px)` }, { transform: 'none' }], { duration: 300 }); await sleep(320); return;
      }
      case 'double': {
        // Double Down Madness can double again and again: the double stack holds every double so far.
        const hd = this.hands[e.spot][e.hand]; hd.dbl = m2((hd.dbl || 0) + e.amount); hd.bet += e.amount;
        if (e.free) { hd.free += e.amount; await lammer(hd.dblSt, e.amount, this.trayPt()); }
        else { let c = e.comp || null; if (this.seats[e.spot] === this.me) { c = this.takeAmount(e.amount); hd.dblComp = hd.dblComp ? mergeChips(hd.dblComp, c) : c; this.renderRack(); } else if (c) hd.dblComp = hd.dblComp ? mergeChips(hd.dblComp, c) : c;
          await flyStack(e.amount, this.ownerPt(this.seats[e.spot]), S.pt(hd.dblSt), 430, c); renderStack(hd.dblSt, hd.dbl, hd.dblComp); }
        if (e.coins) this.potCoin(e.spot, e.coins); if (this.seats[e.spot] === this.me) stats.bj.dbl++; return;
      }
      case 'dealerDone': this.say(e.push22 ? 'Dealer 22 — every hand still in play pushes' : e.bust ? 'Dealer busts!' : `Dealer has ${e.total}`); if (e.bust) stats.bj.dealerBust++; await sleep(e.push22 ? 900 : 450); return;
      case 'side': return this.settleSide(e);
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
    const free = hd.free || 0, real = e.bet - free; // a free bet is the dealer's button: it only ever adds winnings
    const res = e.result, profit = e.ret - real, comp = hd.comp || hd.dblComp ? mergeChips(hd.comp, hd.dblComp) : null; // everyone's chips are paid in kind on every screen
    if (free) clearLammers(hd);
    if (mine) { st.hands++; this.payBack(comp, real, e.ret); } // your chips come back in the colors you bet
    if (res === 'push' && e.why === 'push22') { if (mine) st.push++; this.badge(hd, 'Push 22', 'push'); hd.paid = e.ret; await sleep(160); return; }
    if (res === 'lose' && e.why === 'tie') { if (mine) { st.lose++; Snd.lose(); } this.badge(hd, 'Tie: dealer wins', 'lose'); await sleep(250); if (real) await flyStack(real, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); hd.paid = 0; await sleep(160); return; }
    if (res === 'win' || res === 'bj' || res === 'even') {
      if (mine) { st.win++; if (res === 'bj') st.bj++; }
      this.badge(hd, res === 'bj' ? `Blackjack +${money(profit)}` : res === 'even' ? `Even money +${money(profit)}` : `Win +${money(profit)}`, res === 'win' ? 'win' : 'bj');
      const pc = comp && sameTotal(comp, e.bet) ? inKind(comp, profit) : null;
      if (mine) Snd.win(); await flyStack(profit, this.trayPt(), S.pt(hd.paySt), 430, pc); renderStack(hd.paySt, profit, pc); hd.paid = e.ret;
    } else if (res === 'push') { if (mine) st.push++; this.badge(hd, 'Push', 'push'); hd.paid = e.ret; }
    else if (res === 'surrender') {
      if (mine) { st.sur++; st.lose++; } this.badge(hd, `Surrender −${money(e.bet / 2)}`, 'push');
      await flyStack(e.bet / 2, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, e.bet / 2, comp && sameTotal(comp, e.bet) ? inKind(comp, e.bet / 2) : null); hd.paid = e.ret;
    } else {
      if (mine) { st.lose++; if (res === 'bust') st.bust++; Snd.lose(); }
      this.badge(hd, res === 'bust' ? 'Bust' : 'Lose', 'lose');
      await sleep(250); if (real) await flyStack(real, S.pt(hd.betSt), this.trayPt()); renderStack(hd.betSt, 0); renderStack(hd.dblSt, 0); hd.paid = 0;
    }
    await sleep(160);
  }
  // Pot of Gold: every free bet drops a coin into a pot that stands on the side bet, with what it pays so far.
  async potCoin(s, n) {
    const p = this.sidePos(s, 'pog'), tight = this.sideTight(), k = tight ? .62 : .84; let el = (this.pots = this.pots || {})[s];
    if (!el) { el = this.pots[s] = h('div', 'pogpot', `<img src="${ART['pog-pot']}" alt="" draggable="false"><b></b>`); el.style.setProperty('--k', k); pos(el, p.x, p.y); this.spotLayer.appendChild(el); }
    const c = h('div', 'pogcoin', `<img src="${ART['pog-coin']}" alt="">`), t = this.trayPt(); pos(c, p.x, p.y - 34 * k); S.fx.appendChild(c);
    const dx = t.x - p.x, dy = t.y - p.y + 34 * k; await c.animate([{ transform: `translate(${dx}px,${dy}px) rotateY(0) scale(1.5)` }, { transform: `translate(${dx * .4}px,${dy * .45 - 90}px) rotateY(720deg) scale(1.9)`, offset: .55 }, { transform: 'translate(0,0) rotateY(1260deg) scale(.9)' }], { duration: 760 * settings.speed, easing: 'cubic-bezier(.4,0,.5,1)' }).finished.catch(() => {}); c.remove();
    if (this.pots[s] !== el) return; if (this.seats[s] === this.me) for (let i = 0; i < 3; i++) Snd.tone(i * .06, 1180 * Math.pow(1.122, n) * (1 + i * .5), { dur: .5, gain: .03 });
    el.querySelector('b').innerHTML = `<i>${n}</i>${E.POG_PAYS[n].toLocaleString()} to 1`; el.classList.toggle('big', n >= 3); el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  }
  clearPots() { for (const s in this.pots || {}) this.pots[s].remove(); this.pots = {}; }
  async settleSide(e) {
    if (e.key === 'pog' && this.pots && this.pots[e.spot]) { const el = this.pots[e.spot]; el.classList.add('pay'); await sleep(420); setTimeout(() => el.remove(), 900); delete this.pots[e.spot]; }
    const p = this.sidePos(e.spot, e.key), st = this.sideSt[e.spot][e.key], pid = this.seats[e.spot], mine = pid === this.me, c = this.sideComp[`${e.key}:${e.spot}`] || null;
    const name = E.BJ_SIDES[e.key].name;
    if (mine) { this.payBack(c, e.bet, e.ret); const sb = (stats.bj.sides = stats.bj.sides || {}); const x = (sb[e.key] = sb[e.key] || { n: 0, wins: 0, net: 0 }); x.n++; x.net += e.ret - e.bet; if (e.win) x.wins++; }
    if (e.win) {
      const profit = e.ret - e.bet; floatTag(p, `${name}: ${e.label} · ${e.pays} to 1`, 'win');
      if (mine) Snd.win(); await flyStack(profit, this.trayPt(), { x: p.x + 26, y: p.y - 8 }, 420, c && sameTotal(c, e.bet) ? inKind(c, profit) : null);
      await sleep(500); renderStack(st, 0); await flyStack(e.ret, p, this.ownerPt(pid), 420);
    } else { await sleep(120); await flyStack(e.bet, p, this.trayPt(), 360, c); renderStack(st, 0); }
  }
  async endRound(e) {
    const mineHands = []; this.hands.forEach(hs => hs.forEach(hd => { if (hd.pid === this.me) mineHands.push({ vals: hd.vals.slice(), bet: hd.bet, split: !!hd.split }); }));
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
      Promos.feed(e.wageredBy[this.me] || 0); Promos.bj(this, mineHands);
      const st = stats.bj; st.rounds++; st.wagered += e.wageredBy[this.me] || 0; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      const theo = this.roundMine * E.bjEdge(this.r) / 100 + (this.roundSideTheo || 0); st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0);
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
  openOdds() { openModal(`${E.BJ_VARIANTS[this.variant].name}: rules & odds`, bjOddsTabs(this.r)); }
}

/* =====================================================================
   Ultimate Texas Hold'em table (5 seats, shared board)
   ===================================================================== */
// The name of the game and its one rule, printed beside the dealer's cards, where no player's cards ever cover them
const feltSign = ([x, y], name, rule) => name.map((t, i) => `<text x="${x}" y="${y + i * 27}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="23" fill="${GOLD}">${t}</text>`).join('') + rule.map((t, i) => `<text x="${x}" y="${y + name.length * 27 + i * 18}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="13.5" fill="rgba(255,248,225,.8)">${t}</text>`).join('');
class UTHView extends TableView {
  betLines() {
    const i = this.seats.indexOf(this.me); if (i < 0) return []; const u = this.inRound() ? this.us[i] : null, b = this.bets[i];
    const v = u ? { ante: u.ante, blind: u.blind, play: u.play, trips: u.trips } : { ante: b ? b.ante : 0, blind: b ? b.ante : 0, play: 0, trips: b ? b.trips || 0 : 0 };
    return [['Ante', v.ante], ['Blind', v.blind], ['Play', v.play], ['Trips', v.trips, 'side']];
  }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'uth'; this.backCol = '#1f3f8f';
    this.us = Array(Host.SEATS).fill(null); this.board = []; this.dealer = [];
    this.LAY = {
      L: { W: 1280, H: 975, felt: [40, 66, 1240, 360, 490], shoe: [1130, 118], disc: [150, 118], tray: [640, 92, 300], dealer: [640, 176], board: [640, 317], gap: 112, title: [640, 398, 28], rule: [424, 146], pt1: [170, 262, 226, 168], pt2: [1110, 262, 226, 168], say: [640, 398],
        seats: [[1044, 604], [842, 640], [640, 660], [438, 640], [236, 604]], k: 1.14 },
      P: { W: 600, H: 1300, felt: [16, 66, 584, 760, 300], shoe: [488, 120], disc: [92, 120], tray: [300, 92, 190], dealer: [300, 176], board: [300, 322], gap: 108, title: [300, 418, 22], rule: null, pt1: [152, 516, 256, 150], pt2: [448, 516, 256, 150], say: [300, 392],
        seats: [[536, 876], [418, 902], [300, 910], [182, 902], [64, 876]], k: 0.87 },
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
    this.dLbl = h('div', 'lbl dl'); this.cardLayer.appendChild(this.dLbl);
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud(this.solo ? "Ultimate Texas Hold'em" : this.t.name), this.panel());
  }
  adapt(ratio) { return this.adaptSeats(ratio); }
  geo(i) {
    const L = this.L(), k = this.seatK(L), y = L.seats[i][1], x = this.seatX(L, L.seats[i][0], k);
    return { x, y, k, trips: [x, y - 78 * k], ante: [x - 34 * k, y - 22 * k], blind: [x + 34 * k, y - 22 * k], play: [x, y + 38 * k], hole: [[x - 28 * k, y - 170 * k], [x + 28 * k, y - 170 * k]], plate: [x, y + 72 * k] };
  }
  seatEls(i) { const c = this.cl[i]; return [...Object.values(c.el), c.eq, this.plates[i]]; }
  seatXY(i) { const g = this.geo(i); return [g.x, g.y - 20 * g.k]; }
  cardXY(to, i, seat) {
    const L = this.L();
    if (to === 'board') return { x: L.board[0] + (i - 2) * L.gap, y: L.board[1], sc: 1 };
    if (to === 'dealer') return { x: L.dealer[0] + (i - 0.5) * 108, y: L.dealer[1], sc: 1 };
    const g = this.geo(seat), mine = this.seats[seat] === this.me; const [x, y] = g.hole[i];
    const full = S.orient === 'P' && this.neighbours(); // someone right beside you on an upright phone: your cards keep to your seat's width
    return mine ? { x: g.x + (i ? 34 : -34) * g.k * (full ? 0.85 : 1), y: y - 8 * g.k, sc: (full ? 0.74 : 0.9) * g.k } : { x, y, sc: 0.72 * g.k };
  }
  relayout() {
    const L = this.L(), r = this.r, T = E.TRIPS_TABLES[r.trips].pays, P = S.orient === 'P';
    const table = ([cx, cy, w, hh], title, rows) => {
      const x0 = cx - w / 2, y0 = cy - hh / 2, fs = P ? 13 : 15, lh = (hh - 38) / rows.length;
      return `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" rx="14" fill="none" stroke="${GOLD}" stroke-opacity=".75" stroke-width="1.2"/><rect x="${x0 + 4}" y="${y0 + 4}" width="${w - 8}" height="${hh - 8}" rx="11" fill="none" stroke="${GOLD}" stroke-opacity=".3" stroke-width=".8"/>
        <text x="${cx}" y="${y0 + 23}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${fs + 1}" letter-spacing="1.5" fill="${GOLD}">${title}</text><path d="M${cx - 40} ${y0 + 30}H${cx + 40}" stroke="${GOLD}" stroke-opacity=".5" stroke-width=".8"/>
        ${rows.map((rw, i) => `<text x="${x0 + 12}" y="${y0 + 42 + i * lh}" font-family="Barlow Condensed,sans-serif" font-size="${fs}" fill="rgba(255,248,225,.88)">${rw[0]}</text><text x="${x0 + w - 12}" y="${y0 + 42 + i * lh}" text-anchor="end" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="${fs}" fill="${GOLD}">${rw[1]}</text>`).join('')}`;
    };
    const tr = v => v === 1.5 ? '3 to 2' : v + ' to 1';
    const blindRows = [['Royal Flush', '500 to 1'], ['Straight Flush', '50 to 1'], ['Four of a Kind', '10 to 1'], ['Full House', '3 to 1'], ['Flush', '3 to 2'], ['Straight', '1 to 1'], ['All other', 'Push']];
    const tripRows = [['Royal Flush', tr(T[9])], ['Straight Flush', tr(T[8])], ['Four of a Kind', tr(T[7])], ['Full House', tr(T[6])], ['Flush', tr(T[5])], ['Straight', tr(T[4])], ['Three of a Kind', tr(T[3])]];
    let outlines = ''; for (let i = 0; i < 5; i++) { const p = this.cardXY('board', i); outlines += `<rect x="${p.x - CW / 2 - 3}" y="${p.y - CH / 2 - 3}" width="${CW + 6}" height="${CH + 6}" rx="9" fill="none" stroke="${GOLD}" stroke-opacity=".35" stroke-width="1.5"/>`; }
    const print = `${outlines}${L.rule ? feltSign(L.rule, ['ULTIMATE', 'TEXAS HOLD’EM'], ['Dealer needs a pair or better.', 'If not, the Ante pushes']) : `<text x="${L.title[0]}" y="${L.title[1]}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${L.title[2]}" fill="${GOLD}">ULTIMATE TEXAS HOLD’EM</text>`}
      ${P && this._shift < -20 ? '' : table(L.pt1, 'BLIND PAYS', blindRows) + table(L.pt2, 'TRIPS PAYS', tripRows)}`;
    this.clothHost.innerHTML = clothSVG('uth', L, print, this.tier); this.placeFurniture(L);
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
      pos(c.badge, g.x, g.y - 118 * g.k); pos(c.lbl, g.x, g.plate[1] + (S.orient === 'P' && i % 2 ? 22 : 0) + 33 + 12 * g.k); c.lbl.style.transform = 'translate(-50%,0)';
      const u = this.us[i]; if (u) u.hole.forEach((el, k) => { if (el) this.placeCard(el, 'seat', k, i); });
    });
    this.board.forEach((el, i) => el && this.placeCard(el, 'board', i));
    this.dealer.forEach((el, i) => el && this.placeCard(el, 'dealer', i));
    pos(this.dLbl, L.dealer[0] + 54 + CW / 2 + 14, L.dealer[1] - 16); this.placeSpot();
  }
  placeCard(el, to, i, seat) { const p = this.cardXY(to, i, seat); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = p.sc !== 1 ? `scale(${p.sc})` : ''; el._sc = p.sc; }
  keys() { return { c: this.inRound() ? 'check' : 'clear', k: 'check', space: this.inRound() ? null : 'deal', enter: 'deal', 4: 'bet4', 3: 'bet3', 2: 'bet2', 1: 'bet1', f: 'fold', b: 'rebet' }; }
  inThisHand() { return this.us.some(u => u && u.pid === this.me); }
  // ---------- bets ----------
  renderBets() {
    for (let i = 0; i < Host.SEATS; i++) {
      const c = this.cl[i], u = this.us[i];
      const v = u ? { trips: u.trips, ante: u.ante, blind: u.blind, play: u.play } : (() => { const b = this.bets[i]; return { trips: b ? b.trips : 0, ante: b ? b.ante : 0, blind: b ? b.ante : 0, play: 0 }; })();
      const cm = u ? (u.comp || {}) : this.seats[i] === this.me ? this.comp : (this.looks[this.seats[i]] || {});
      for (const k in v) renderStack(c.st[k], v[k] || 0, cm[k]);
    }
  }
  betTarget(seat, kind) { return S.pt(this.cl[seat].el[kind === 'trips' ? 'trips' : 'ante']); }
  clickBet(i, k) {
    if (!this.seats[i]) { this.act('sit', { seat: i }); Snd.chip(1); return; }
    if (this.seats[i] !== this.me || !this.canBet()) return;
    const v = this.sel, isAnte = k !== 'trips', cost = isAnte ? v * 2 : v;
    if (cost > this.avail() + 1e-9) { toast(isAnte ? `Ante and Blind need ${money(cost)} together. Buy chips with cash, or pick a smaller chip.` : 'Not enough chips at the table.'); return; }
    const b = Object.assign({ pid: this.me, ante: 0, trips: 0 }, this.bets[i]); const key = isAnte ? 'ante' : 'trips'; // a copy: the host's numbers arrive separately
    if (b[key] + v > this.r.max) { toast(`Table maximum is ${money(this.r.max)}.`); return; }
    if (!this.takeDenom(v, key)) return; if (isAnte && !this.takeDenom(v, 'blind')) { addChips(this.rack, { [v]: 1 }); takeChips(this.comp.ante, v); toast('Not enough chips for the Blind as well.'); return; }
    b[key] = m2(b[key] + v); this.bets[i] = b; this.updBank();
    const from = this.rackPt(); const tg = isAnte ? ['ante', 'blind'] : ['trips'];
    Promise.all(tg.map(t => flyStack(v, from, S.pt(this.cl[i].el[t]), 280))).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v, kind: key }); this.controls();
  }
  addChip(i) { this.clickBet(i, 'ante'); }
  mainOf(i) { return (this.bets[i] || {}).ante || 0; }
  unitCost() { return 2; } // the Blind always matches the Ante
  lastMain() { return this.last ? this.last.ante : 0; }
  addMain(i, amt) {
    const a = this.takeAmount(amt, 'ante'); if (!a) return; const bl = this.takeAmount(amt, 'blind'); if (!bl) { addChips(this.rack, a); return; }
    const b = Object.assign({ pid: this.me, ante: 0, trips: 0 }, this.bets[i]); b.ante = m2(b.ante + amt); this.bets[i] = b; this.act('bet', { seat: i, amount: amt, kind: 'ante' });
    Promise.all(['ante', 'blind'].map((t, n) => flyStack(amt, this.rackPt(), S.pt(this.cl[i].el[t]), 280, n ? bl : a))).then(() => this.renderBets());
  }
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
        ...this.quickActs(tot, lastTot),
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a seat</b>Click a seat to sit down'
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
    if (k === 'min' || k === 'max' || k === 'x2') return this.quick(k);
    const seat = this.mySeat();
    if (k === 'clear') { this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.controls(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) {
      const L = this.last, need = L.ante * 2 + L.trips, lc = this.lastComp || {}; if (need > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet.'); return; }
      this.takeComp(lc.ante, L.ante, 'ante'); this.takeComp(lc.blind, L.ante, 'blind'); if (L.trips) this.takeComp(lc.trips, L.trips, 'trips');
      if (seat < 0) return; this.bets[seat] = { pid: this.me, ante: L.ante, trips: L.trips };
      this.act('bet', { seat, amount: L.ante, kind: 'ante' }); if (L.trips) this.act('bet', { seat, amount: L.trips, kind: 'trips' });
      this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); if (k === 'rebet') return;
    }
    if (k === 'deal') { if (!this.myPending()) { toast('Place an Ante first.'); return; } this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>Dealing…</b>' : '<b>Ready</b>Waiting for the other players'; return; }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me && this.turn.acts && this.turn.acts[k]) {
      const adv = this.advice(); stats.uth.coachN++; if (adv && k === adv.act) stats.uth.coachOK++; else if (settings.coach && adv) toast('Coach: ' + adv.why + '.');
      const u = this.us[this.turn.seat], cost = /^bet\d$/.test(k) && u ? u.ante * +k.slice(3) : 0;
      this.act('play', Object.assign({ act: k }, cost && !this.solo ? { chips: this.previewChips(cost) } : {})); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null);
      this.infoEl.innerHTML = k === 'fold' ? '<b>You folded</b>The dealer finishes the hand' : k === 'check' ? '<b>Check</b>The dealer deals on' : '<b>Bet placed</b>The dealer deals the rest of the hand';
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
          if (b && e.seats[i] === this.me) { this.last = { ante: b.ante, trips: b.trips || 0 }; if (this.us[i]) this.us[i].comp = Object.assign({}, this.comp); this.lastComp = Object.assign({}, this.comp); }
          else if (b && this.us[i] && e.seats[i]) this.us[i].comp = Object.assign({}, this.roundLooks[e.seats[i]] || {});
        });
        this.comp = {};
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
        const u = this.us[e.seat]; if (!u) return; u.play = e.amount; if (u.pid === this.me) { (u.comp = u.comp || {}).play = this.takeAmount(e.amount); this.renderRack(); } else if (e.comp) (u.comp = u.comp || {}).play = e.comp;
        const pc = u.comp && u.comp.play; await flyStack(e.amount, this.ownerPt(u.pid), S.pt(this.cl[e.seat].el.play), 430, pc); renderStack(this.cl[e.seat].st.play, e.amount, pc);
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
          this.myShow = { ps: e.ps, folded: e.folded };
          const st = stats.uth; st.hands++; st.cats[E.catOf(e.ps)]++; st.bestHand = Math.max(st.bestHand, E.catOf(e.ps));
          if (!e.folded) { if (e.cmp > 0) st.win++; else if (e.cmp < 0) st.lose++; else st.push++; } else st.lose++;
          if (!e.qual) st.noQual++;
          await sleep(700);
        } else await sleep(250);
        return;
      }
      case 'settle': {
        const u = this.us[e.seat]; if (!u) return; const c = this.cl[e.seat], fast = u.pid !== this.me, profit = e.ret - e.stake;
        u.ret[e.bet] = e.ret; const bc = u.comp ? u.comp[e.bet] : null, pc = bc && sameTotal(bc, e.stake) ? inKind(bc, profit) : null;
        if (u.pid === this.me) this.payBack(bc, e.stake, e.ret);
        if (e.result === 'win') { await flyStack(profit, this.trayPt(), S.pt(c.pay[e.bet]), fast ? 260 : 380, pc); renderStack(c.pay[e.bet], profit, pc); if (u.pid === this.me) { Snd.win(); if (e.bet === 'trips') stats.uth.tripsWon++; } }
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
      Promos.feed(e.wageredBy[this.me] || 0); if (this.myShow && !this.myShow.folded) Promos.uth(this, E.catOf(this.myShow.ps), this.roundMine.ante);
      const st = stats.uth; st.wagered += e.wageredBy[this.me] || 0; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      const theo = this.roundMine.ante * UTH_EDGE + this.roundMine.trips * E.tripsEdge(E.TRIPS_TABLES[this.r.trips].pays); st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0);
      this.say(net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even hand', 1700);
    }
    this.cleanup(false); this.myShow = null; this.record(net || 0);
  }
  cleanup(keepNothing) {
    this.board.concat(this.dealer, ...this.us.map(u => u ? u.hole : [])).forEach(el => el && el.remove());
    this.us = Array(Host.SEATS).fill(null); this.board = []; this.dealer = [];
    this.cl.forEach(c => { c.badge.classList.remove('show'); c.lbl.textContent = ''; c.lbl.dataset.keep = ''; c.lbl.classList.remove('good'); for (const k in c.st) { renderStack(c.st[k], 0); renderStack(c.pay[k], 0); } });
    this.dLbl.textContent = ''; this.renderBets();
  }
  openOdds() { openModal("Ultimate Texas Hold'em — rules & odds", uthOddsTabs(this.r)); }
}

/* =====================================================================
   Roulette (American double zero): wheel, layout, results board
   ===================================================================== */
const R_ = E.ROU, ROU_EDGE = 2 / 38;
// A pocket and the two either side of it on the wheel, in wheel order.
function rouNeighbours(n) { const W = R_.WHEEL, i = W.indexOf(n); return [-2, -1, 0, 1, 2].map(d => W[(i + d + 38) % 38]); }
// The layout is drawn in "units" along its long side (a) and across it (b), then turned for phones.
function rouGeo(o) {
  const P = o === 'P', Z = 1.1, CW = 1.1, DH = 0.8, EH = 0.8, BT = 3 + DH + EH, AT = Z + 12 + CW;
  const g = P ? { x0: 40, y0: 452, sa: 41.5, sb: 113 } : { x0: 470, y0: 246, sa: 53, sb: 62 };
  const M = (a, b) => P ? [g.x0 + (BT - b) * g.sb, g.y0 + a * g.sa] : [g.x0 + a * g.sa, g.y0 + b * g.sb];
  const R = (a0, b0, a1, b1) => { const [x1, y1] = M(a0, b0), [x2, y2] = M(a1, b1); return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }; };
  const ab = n => n === 0 ? [0, 1.5, Z, 3] : n === 37 ? [0, 0, Z, 1.5] : (() => { const c = (n - 1) / 3 | 0, r = 2 - (n - 1) % 3; return [Z + c, r, Z + c + 1, r + 1]; })();
  const cells = [], zones = [], anchors = {};
  const cell = (key, box, label, cls) => { const r = R(...box); cells.push({ key, r, label, cls }); anchors[key] = [r.x + r.w / 2, r.y + r.h / 2]; };
  for (let n = 0; n <= 37; n++) cell('n:' + n, ab(n), R_.label(n), 'num ' + R_.color(n));
  for (let r = 0; r < 3; r++) cell('col:' + (3 - r), [Z + 12, r, AT, r + 1], '2 to 1', 'out');
  for (let d = 1; d <= 3; d++) cell('doz:' + d, [Z + 4 * (d - 1), 3, Z + 4 * d, 3 + DH], ['1st 12', '2nd 12', '3rd 12'][d - 1], 'out');
  ['low', 'even', 'red', 'black', 'odd', 'high'].forEach((k, i) => cell(k, [Z + 2 * i, 3 + DH, Z + 2 * i + 2, BT], { low: '1 to 18', even: 'EVEN', odd: 'ODD', high: '19 to 36', red: '◆', black: '◆' }[k], 'out ' + k));
  // zones on lines: kind 'v' = along a line across the layout, 'h' = along a line down it, 'p' = a point
  const zone = (key, a, b, kind) => { const [x, y] = M(a, b); anchors[key] = [x, y]; zones.push({ key, x, y, kind }); };
  for (let n = 1; n <= 33; n++) { const c = (n - 1) / 3 | 0, r = 2 - (n - 1) % 3; zone(`s:${n}-${n + 3}`, Z + c + 1, r + 0.5, 'v'); }
  for (let n = 1; n <= 36; n++) if (n % 3) { const c = (n - 1) / 3 | 0, r = 2 - (n - 1) % 3; zone(`s:${n}-${n + 1}`, Z + c + 0.5, r, 'h'); }
  for (let n = 1; n <= 32; n++) if (n % 3) { const c = (n - 1) / 3 | 0, r = 2 - (n - 1) % 3; zone(`c:${n}`, Z + c + 1, r, 'p'); }
  for (let s = 1; s <= 12; s++) zone(`st:${s}`, Z + s - 0.5, 3, 'h');
  for (let s = 1; s <= 11; s++) zone(`l:${s}`, Z + s, 3, 'p');
  zone('top', Z, 3, 'p'); zone('s:0-1', Z, 2.5, 'v'); zone('s:0-2', Z, 1.75, 'v'); zone('s:2-37', Z, 1.25, 'v'); zone('s:3-37', Z, 0.5, 'v');
  zone('tr:0-1-2', Z, 2, 'p'); zone('tr:37-2-3', Z, 1, 'p'); zone('s:0-37', Z / 2, 1.5, 'h');
  const unit = Math.min(g.sa, g.sb);
  return { P, cells, zones, anchors, M, R, unit, box: R(0, 0, AT, BT), grid: R(Z, 0, Z + 12, 3) };
}
function wheelSVG(id = 'tw') { // id keeps each wheel's colors separate (a hidden copy's would not draw)
  // A rendered wheel (art/studio.js): the bowl stays still, the rotor image turns. Pocket i sits i*360/38 degrees
  // clockwise from the top, exactly where the game's spin math expects it.
  return `<svg viewBox="-100 -100 200 200" aria-hidden="true"><defs>
    <radialGradient id="${id}Ball" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#ececec"/><stop offset="1" stop-color="#8d8d8d"/></radialGradient>
    <radialGradient id="${id}Gloss" cx=".42" cy=".18" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <filter id="${id}Soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
    <circle r="99" fill="#000" opacity=".55" transform="translate(0 5)" filter="url(#${id}Soft)"/>
    <image href="${ART['wheel-bowl']}" x="-100" y="-100" width="200" height="200"/>
    <g class="rotor"><image href="${ART['wheel-rotor']}" x="-100" y="-100" width="200" height="200"/></g>
    <circle r="99" fill="url(#${id}Gloss)" pointer-events="none"/>
    <g class="ball" style="display:none"><circle cx="1.2" cy="1.6" r="3.4" fill="#000" opacity=".45" filter="url(#${id}Soft)"/><circle r="3.3" fill="url(#${id}Ball)"/><circle cx="-1.1" cy="-1.2" r=".9" fill="#fff" opacity=".9"/></g></svg>`;
}
function layChip(x, y, amt, ring, k = 1, comp) {
  const bd = sameTotal(comp, amt) ? compList(comp).map(v => typeof v === 'string' ? 0.5 : v) : breakdown(amt), top = typeof bd[0] === 'number' ? bd[0] : 1, D = DENOMS.find(d => d.v === top) || DENOMS[6], n = Math.min(3, bd.length - 1), r = 14 * k;
  const txt = amt >= 1e6 ? (amt / 1e6).toFixed(amt % 1e6 ? 2 : 0).replace(/\.?0+$/, '') + 'M' : amt >= 1000 ? (amt / 1000).toFixed(amt % 1000 ? 1 : 0) + 'K' : String(+amt.toFixed(2)).replace(/^0\./, '.');
  let s = `<ellipse cy="${4 * k}" rx="${r + 1.5}" ry="${r * 0.9}" fill="#000" opacity=".35" filter="url(#chipShadow)"/>`;
  for (let i = n; i >= 0; i--) { const d = DENOMS.find(x => x.v === bd[i]) || D, y = (-i * 3 + 2) * k;
    s += `<circle cy="${y + 2.4 * k}" r="${r}" fill="${shade(d.c, .4)}"/><circle cy="${y + 2.4 * k}" r="${r}" fill="none" stroke="${d.e}" stroke-width="${2.2 * k}" stroke-dasharray="${2.6 * k} ${(2 * Math.PI * r / 6 - 2.6 * k).toFixed(2)}" opacity=".8"/>`;
    s += ART['chip-' + d.v] ? `<image href="${ART['chip-' + d.v]}" x="${-r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>` : `<circle cy="${y}" r="${r}" fill="${d.c}"/>`; }
  if (n > 0 || Math.abs(amt - top) > 0.001) s += `<g transform="translate(0 ${(-n * 3 - 2) * k - r})"><rect x="${-(txt.length * 3.4 + 5) * k}" y="${-7.5 * k}" width="${(txt.length * 6.8 + 10) * k}" height="${13 * k}" rx="${6.5 * k}" fill="rgba(10,8,6,.82)" stroke="rgba(255,236,180,.35)" stroke-width=".6"/><text dy="${3.2 * k}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="${10 * k}" fill="#fff3d6">${txt}</text></g>`;
  if (ring) s += `<circle cy="${-n * 3 * k + 2 * k}" r="${r + 2}" fill="none" stroke="${ring}" stroke-width="2.4"/>`;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="mv">${s}</g></g>`;
}
class RouView extends TableView {
  betLines() { const i = this.mySeat(), b = i >= 0 ? (this.roundBets || this.bets)[i] : null; return b ? Object.entries(b).sort((x, y) => y[1] - x[1]).map(([k, v]) => [E.ROU.name(k), v]) : []; }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'rou'; this.spotEls = []; this.hist = []; this.history = (snap.history || []).slice();
    this.wAng = Math.random() * 360; this.ballAt = null; this.spinA = null; this.roundBets = null; this.dolly = null;
    this.LAY = {
      L: { W: 1280, H: 975, wheel: [254, 332, 206], board: [54, 566, 400, 250], tray: [860, 130, 300], say: [254, 332], track: [482, 578, 740, 176], plates: [1160, 1010, 860, 710, 560].map(x => [x, 790]) },
      P: { W: 600, H: 1300, wheel: [300, 230, 146], board: [24, 392, 552, 50], tray: [470, 96, 130], say: [300, 418], plates: [0, 1, 2, 3, 4].map(i => [530, 120 + i * 52]) },
    };
  }
  betCost(b) { return !b ? 0 : typeof b === 'number' ? b : Object.values(b).reduce((s, v) => s + v, 0); }
  inThisHand() { return false; }
  keys() { return { space: 'spin', enter: 'spin', c: 'clear', u: 'undo', backspace: 'undo', d: 'double', b: 'rebet' }; }
  mySeat() { return this.seats.indexOf(this.me); }
  build() {
    document.title = (this.solo ? 'Roulette' : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    this.wheelEl = h('div', 'rwheel', wheelSVG()); this.rotor = this.wheelEl.querySelector('.rotor'); this.ball = this.wheelEl.querySelector('.ball');
    this.trayEl = h('div', 'tray'); this.trayEl.innerHTML = ['#f3f1ea', '#c41f2f', '#c41f2f', '#1e8a3d', '#1e8a3d', '#1e8a3d', '#1b1b1d', '#1b1b1d', '#6b2d8f', '#e7b622'].map(c => `<i style="--c:${c}"></i>`).join('');
    this.boardEl = h('div', 'rboard'); this.layHost = h('div', 'layer rlay'); this.sayEl = h('div', 'say rsay');
    S.el.append(this.clothHost, this.trayEl, this.wheelEl, this.boardEl, this.layHost);
    this.spotLayer = null; const pl = h('div', 'layer'); pl.style.pointerEvents = 'none'; S.el.appendChild(pl); this.makeSeats(pl); this.plates.forEach(p => p.style.pointerEvents = 'auto');
    S.fx = h('div', 'fx'); S.el.append(this.sayEl, S.fx, this.hud(this.solo ? 'Roulette' : this.t.name), this.panel());
    layTaps(this.layHost, (el, touch) => { const t = el.closest('[data-nb]'); if (t) return this.neighbours(+t.dataset.nb); const z = el.closest('[data-k]'); if (z) { if (touch) this.infoHover = z.dataset.k; this.place(z.dataset.k); } }, el => this.layBack(el));
    this.layHost.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const t = e.target.closest('[data-nb]'); if (t) return this.hover('nb:' + t.dataset.nb); const z = e.target.closest('[data-k]'); this.hover(z ? z.dataset.k : null); });
    this.layHost.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') this.hover(null); });
    let last = performance.now(); const frame = now => { if (this.dead) return; const dt = Math.min(64, now - last); last = now; this.frame(now, dt); requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  }
  seatEls(i) { return [this.plates[i]]; }
  seatXY(i) { return this.L().plates[i]; }
  placeSpot() {}
  relayout() {
    const L = this.L(), P = S.orient === 'P', G = this.geo = rouGeo(S.orient), b = G.box;
    const [fx0, fy0, fx1, fy1] = P ? [12, 64, 588, 1080] : [26, 74, 1254, 866];
    const print = `<text x="${P ? 300 : b.x + b.w / 2}" y="${P ? b.y - 16 : b.y - 22}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${P ? 15 : 19}" fill="${GOLD}" letter-spacing="3">AMERICAN ROULETTE · ${money(this.r.min)} MINIMUM</text>
      ${P ? '' : `<text x="${b.x + b.w / 2}" y="${b.y + b.h + 28}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="15" fill="rgba(255,248,225,.8)">Inside bets ${money(this.r.min)} total · each outside bet ${money(this.r.min)}–${money(this.r.max)} · straight up to ${money(R_.straightMax(this.r))}${this.r.surrender ? ' · even-money bets lose half on 0 and 00' : ''}</text>`}`;
    const rr = P ? 34 : 62, RP = o => `M${fx0 - o + rr} ${fy0 - o}H${fx1 + o - rr}A${rr + o} ${rr + o} 0 0 1 ${fx1 + o} ${fy0 - o + rr}V${fy1 + o - rr}A${rr + o} ${rr + o} 0 0 1 ${fx1 + o - rr} ${fy1 + o}H${fx0 - o + rr}A${rr + o} ${rr + o} 0 0 1 ${fx0 - o} ${fy1 + o - rr}V${fy0 - o + rr}A${rr + o} ${rr + o} 0 0 1 ${fx0 - o + rr} ${fy0 - o}Z`;
    this.clothHost.innerHTML = `<svg class="cloth" viewBox="0 0 ${L.W} ${L.H}" aria-hidden="true">${tierCloth('rou', this.tier, o => RP(o * 0.75))}${print}</svg>`;
    const [wx, wy, wr] = L.wheel; Object.assign(this.wheelEl.style, { left: wx - wr + 'px', top: wy - wr + 'px', width: wr * 2 + 'px', height: wr * 2 + 'px' });
    pos(this.trayEl, L.tray[0] - L.tray[2] / 2, L.tray[1]); this.trayEl.style.width = L.tray[2] + 'px'; pos(this.sayEl, L.say[0], L.say[1]);
    const [bx, by, bw, bh] = L.board; Object.assign(this.boardEl.style, { left: bx + 'px', top: by + 'px', width: bw + 'px', height: bh + 'px' }); this.boardEl.classList.toggle('strip', P);
    this.plates[0].parentElement.classList.add('snug', 'stackp'); this.plates.forEach((p, i) => { pos(p, L.plates[i][0], L.plates[i][1]); p.classList.toggle('mini', P); });
    this.drawLayout(); this.renderBoard();
  }
  drawLayout() {
    const G = this.geo, L = this.L(), u = G.unit, P = G.P;
    const cells = G.cells.map(c => { const num = c.key.startsWith('n:'), red = c.cls.includes('red') && num, blk = c.cls.includes('black') && num, grn = c.cls.includes('green');
      const fill = red ? '#a8111c' : blk ? '#141414' : grn ? '#0d6e36' : 'rgba(0,0,0,.08)';
      const lbl = c.key === 'red' ? `<path d="M${c.r.x + c.r.w / 2} ${c.r.y + c.r.h * 0.18}l${c.r.w * 0.28} ${c.r.h * 0.32} ${-c.r.w * 0.28} ${c.r.h * 0.32} ${-c.r.w * 0.28} ${-c.r.h * 0.32}z" fill="#b5121f" stroke="#fff" stroke-width="1"/>`
        : c.key === 'black' ? `<path d="M${c.r.x + c.r.w / 2} ${c.r.y + c.r.h * 0.18}l${c.r.w * 0.28} ${c.r.h * 0.32} ${-c.r.w * 0.28} ${c.r.h * 0.32} ${-c.r.w * 0.28} ${-c.r.h * 0.32}z" fill="#111" stroke="#fff" stroke-width="1"/>`
        : `<text x="${c.r.x + c.r.w / 2}" y="${c.r.y + c.r.h / 2}" dy="${num ? 8 : 6}" text-anchor="middle" font-family="${num ? 'Cinzel,serif' : 'Barlow Condensed,sans-serif'}" font-weight="700" font-size="${num ? (P ? 21 : 22) : P ? 15 : 17}" fill="${num ? '#fff' : '#fff3c4'}">${c.label}</text>`;
      return `<g class="rc ${c.cls}" data-k="${c.key}"><rect x="${c.r.x}" y="${c.r.y}" width="${c.r.w}" height="${c.r.h}" fill="${fill}" stroke="rgba(255,250,235,.8)" stroke-width="1.5"/>${lbl}</g>`; }).join('');
    const t = u * 0.32, ln = u * 0.6, pt = u * 0.36;
    const zones = G.zones.map(z => { const w = z.kind === 'p' ? pt : (P ? (z.kind === 'v' ? ln : t) : (z.kind === 'v' ? t : ln)), hh = z.kind === 'p' ? pt : (P ? (z.kind === 'v' ? t : ln) : (z.kind === 'v' ? ln : t));
      return `<rect class="rz${z.kind === 'p' ? ' pt' : ''}" data-k="${z.key}" x="${z.x - w / 2}" y="${z.y - hh / 2}" width="${w}" height="${hh}" rx="${Math.min(w, hh) / 2}"/>`; }).join('');
    const hot = Promos.hotNumber(), hc = G.cells.find(c => c.key === 'n:' + hot), hotMark = hc ? `<g class="hotmark" transform="translate(${hc.r.x + hc.r.w - 9} ${hc.r.y + 9})"><circle r="7" fill="#1b1206" stroke="${GOLD}" stroke-width="1.2"/><path d="M0 -4.2l1.25 2.6 2.85.4-2.07 2 .5 2.83L0 2.5l-2.53 1.33.5-2.83-2.07-2 2.85-.4z" fill="${GOLD}"/><title>Today’s hot number</title></g>` : '';
    this.layHost.innerHTML = `<svg viewBox="0 0 ${L.W} ${L.H}" class="rsvg"><g class="cells">${cells}</g>${hotMark}<g class="zones">${zones}</g>${P ? '' : this.trackSVG(L.track)}<g class="chips"></g><g class="dolly"></g></svg>`;
    this.trackEls = {}; this.layHost.querySelectorAll('[data-nb]').forEach(g => { this.trackEls[g.dataset.nb] = g; });
    this.cellEls = {}; this.layHost.querySelectorAll('.rc').forEach(g => { this.cellEls[g.dataset.k] = g; });
    this.chipsG = this.layHost.querySelector('.chips'); this.dollyG = this.layHost.querySelector('.dolly');
    this.renderBets(); this.drawDolly();
  }
  hover(key) {
    if (this.hoverKey === key) return; this.hoverKey = key;
    for (const k in this.cellEls) this.cellEls[k].classList.remove('hl');
    for (const k in this.trackEls || {}) this.trackEls[k].classList.remove('hl');
    if (!key || !this.canBet() || this.spinA) return;
    if (key.startsWith('nb:')) { const ns = rouNeighbours(+key.slice(3)); ns.forEach(n => { const el = this.cellEls['n:' + n]; if (el) el.classList.add('hl'); const t = this.trackEls[n]; if (t) t.classList.add('hl'); });
      this.infoHover = key; this.controls(); return; }
    const c = R_.cover(key); if (!c) return;
    if (key.startsWith('n:') || key.startsWith('s:') || key.startsWith('c:') || key.startsWith('st:') || key.startsWith('l:') || key.startsWith('tr:') || key === 'top' || /^(col|doz):|^(red|black|odd|even|low|high)$/.test(key)) {
      c.forEach(n => { const el = this.cellEls['n:' + n]; if (el) el.classList.add('hl'); });
      if (this.cellEls[key]) this.cellEls[key].classList.add('hl');
    }
    this.infoHover = key; this.controls();
  }
  // ---------- betting ----------
  canBet() { return !this.inRound() && !this.spinA && this.seats.includes(this.me); }
  capFor(key) { return R_.outside(key) ? this.r.max : R_.straightMax(this.r) * R_.cover(key).length; }
  place(key) {
    const seat = this.mySeat(); if (seat < 0 || !this.canBet()) return;
    const v = this.sel, cur = ((this.bets[seat] || {})[key]) || 0;
    if (v > this.avail() + 1e-9) { toast('Not enough chips. Buy chips with cash, or pick a smaller chip.'); return; }
    if (cur + v > this.capFor(key) + 1e-9) { toast(`${R_.name(key)}: the limit is ${money(this.capFor(key))}.`); return; }
    if (!this.takeDenom(v, 'r:' + key)) return;
    if (settings.coach && key === 'top' && !this.warnedTop) { this.warnedTop = true; toast('Coach: the top line (0-00-1-2-3) is the one bet on the layout the coach always skips.'); }
    this.clearResult();
    const b = Object.assign({}, this.bets[seat]); b[key] = m2(cur + v); this.bets[seat] = b; this.hist.push([key, v]); this.updBank();
    const [x, y] = this.geo.anchors[key]; flyStack(v, this.rackPt(), { x, y }, 260).then(() => this.renderBets());
    this.act('bet', { seat, key, amount: v }); this.controls();
  }
  takeBack(key, amount) {
    const seat = this.mySeat(); if (seat < 0 || !this.canBet()) return;
    const b = Object.assign({}, this.bets[seat]); if (!b[key]) return;
    const amt = amount ? Math.min(amount, b[key]) : b[key]; b[key] = m2(b[key] - amt); if (!(b[key] > 0)) delete b[key];
    this.bets[seat] = Object.keys(b).length ? b : null; this.act('unbet', { seat, key, amount: amt });
    const rc = this.comp['r:' + key]; if (rc) { const res = takeChips(rc, amt); if (res) this.owed.push(res.taken); if (!chipsTotal(rc)) delete this.comp['r:' + key]; } // your own chips come back
    const [x, y] = this.geo.anchors[key]; flyStack(amt, { x, y }, this.rackPt(), 240);
    this.renderBets(); this.reconcile(); Snd.chip(1); this.controls();
  }
  addBets(spots, comps = {}) { // rebet / double: put a whole set of bets down at once, with the same chips when the rack has them
    const seat = this.mySeat(); if (seat < 0) return false;
    const tot = Object.values(spots).reduce((s, v) => s + v, 0), cur = Object.assign({}, this.bets[seat]);
    for (const k in spots) if ((cur[k] || 0) + spots[k] > this.capFor(k) + 1e-9) { toast(`${R_.name(k)}: the limit is ${money(this.capFor(k))}.`); return false; }
    if (tot > this.avail() + 1e-9) { toast('Not enough chips for that.'); return false; }
    this.clearResult();
    for (const k in spots) { if (!this.takeComp(comps[k], spots[k], 'r:' + k)) continue; cur[k] = m2((cur[k] || 0) + spots[k]); this.hist.push([k, spots[k]]); this.act('bet', { seat, key: k, amount: spots[k] }); }
    this.bets[seat] = cur; this.updBank(); this.renderBets(); Snd.chip(3); this.controls(); return true;
  }
  myBets() { return this.bets[this.mySeat()] || null; }
  // A call bet from the racetrack: a number and the two pockets either side of it on the wheel, one chip each.
  neighbours(n) {
    if (this.mySeat() < 0 || !this.canBet()) return;
    const ns = rouNeighbours(n), spots = {}; for (const x of ns) spots['n:' + x] = this.sel;
    if (this.sel * 5 > this.avail() + 1e-9) { toast(`Neighbours of ${R_.label(n)} takes five ${money(this.sel)} chips (${money(this.sel * 5)}).`); return; }
    if (this.addBets(spots)) { this.say(`${R_.label(n)} and the neighbours`, 1100); const t = this.trackEls[n]; if (t) { t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 500); } }
  }
  // The racetrack: the 38 pockets in wheel order around a stadium, for neighbour bets.
  trackSVG([x0, y0, w, h0]) {
    const tw = 34, r = h0 / 2 - tw / 2, Ls = w - h0, cx = x0 + w / 2, cy = y0 + h0 / 2, Pm = 2 * Ls + 2 * Math.PI * r, seg = Pm / 38;
    const at = (s, off) => { s = ((s % Pm) + Pm) % Pm; let x, y, nx, ny;
      if (s < Ls) { x = cx - Ls / 2 + s; y = cy - r; nx = 0; ny = -1; }
      else if (s < Ls + Math.PI * r) { const t = -Math.PI / 2 + (s - Ls) / r; nx = Math.cos(t); ny = Math.sin(t); x = cx + Ls / 2 + r * nx; y = cy + r * ny; }
      else if (s < 2 * Ls + Math.PI * r) { x = cx + Ls / 2 - (s - Ls - Math.PI * r); y = cy + r; nx = 0; ny = 1; }
      else { const t = Math.PI / 2 + (s - 2 * Ls - Math.PI * r) / r; nx = Math.cos(t); ny = Math.sin(t); x = cx - Ls / 2 + r * nx; y = cy + r * ny; }
      return [x + nx * off, y + ny * off]; };
    const s0 = Ls + Math.PI * r / 2; // 0 sits at the right-hand end, then the wheel order runs clockwise round the track
    const cellsT = R_.WHEEL.map((n, i) => { const a = s0 + (i - 0.5) * seg, b = s0 + (i + 0.5) * seg, out = [], inn = [];
      for (let k = 0; k <= 4; k++) { out.push(at(a + (b - a) * k / 4, tw / 2)); inn.push(at(b - (b - a) * k / 4, -tw / 2)); }
      const [tx, ty] = at(s0 + i * seg, 0), fill = R_.color(n) === 'red' ? '#a8111c' : R_.color(n) === 'black' ? '#141414' : '#0d6e36';
      return `<g class="tk" data-nb="${n}"><path d="M${out.concat(inn).map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}Z" fill="${fill}" stroke="rgba(255,250,235,.8)" stroke-width="1.2"/><text x="${tx.toFixed(1)}" y="${(ty + 5).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="14" fill="#fff">${R_.label(n)}</text></g>`; }).join('');
    return `<g class="track"><rect x="${x0 + tw}" y="${y0 + tw}" width="${w - 2 * tw}" height="${h0 - 2 * tw}" rx="${r - tw / 2}" fill="rgba(0,0,0,.14)" stroke="rgba(255,250,235,.5)"/>
      <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="17" letter-spacing="4" fill="${GOLD}">NEIGHBOURS</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="13" fill="rgba(255,248,225,.75)">Click a number: it and the two pockets either side on the wheel, one chip each</text>${cellsT}</g>`;
  }
  problems(b) {
    if (!b) return []; let inside = 0; const out = [];
    for (const k in b) { if (R_.outside(k)) { if (b[k] < this.r.min) out.push(`${R_.name(k)} needs at least ${money(this.r.min)}`); } else inside += b[k]; }
    if (inside > 0 && inside < this.r.min) out.push(`inside bets need ${money(this.r.min)} in total (now ${money(inside)})`);
    return out;
  }
  async press(k) {
    const seat = this.mySeat();
    if (k === 'clear') { if (!this.canBet()) return; this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.hist = []; this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.controls(); return; }
    if (k === 'undo') { if (!this.canBet()) return; let h; while ((h = this.hist.pop())) { const b = this.myBets(); if (b && b[h[0]]) { this.takeBack(h[0], h[1]); return; } } return; }
    const myComps = () => { const o = {}; for (const id in this.comp) o[id.slice(2)] = Object.assign({}, this.comp[id]); return o; };
    if (k === 'double') { const b = this.myBets(); if (b && this.canBet()) this.addBets(Object.assign({}, b), myComps()); return; }
    if (k === 'rebet') { if (this.last && this.canBet() && !this.myPending()) this.addBets(Object.assign({}, this.last), this.lastComp || {}); return; }
    if (k === 'spin') {
      if (!this.canBet()) return;
      if (!this.myPending() && this.last && !this.addBets(Object.assign({}, this.last), this.lastComp || {})) return;
      if (!this.myPending()) { toast('Place a bet first.'); return; }
      const pr = this.problems(this.myBets()); if (pr.length) { toast('Table minimum: ' + pr[0] + '.'); return; }
      this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>No more bets</b>' : '<b>Ready</b>Waiting for the other players'; return;
    }
  }
  controls() {
    if (this.dead || !this.actsEl) return;
    const seat = this.mySeat();
    if (this.canBet()) {
      const b = this.myBets(), tot = this.betCost(b), lastTot = this.last ? this.betCost(this.last) : 0, pr = this.problems(b);
      this.setActs([{ k: 'undo', label: 'Undo', cls: 'a-clear', off: !tot, key: 'U' }, { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        tot ? { k: 'double', label: 'Double', cls: 'a-clear', key: 'D', sub: money(tot * 2) } : { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        { k: 'spin', label: this.solo ? 'Spin' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
      const cd = this.phase === 'betting' && this.deadline ? ` · spinning in <span id="cd">${this.secsLeft()}</span>s` : '';
      const nbk = this.infoHover && this.infoHover.startsWith('nb:') ? rouNeighbours(+this.infoHover.slice(3)) : null;
      const hk = nbk ? `Neighbours of ${R_.label(nbk[2])}: ${nbk.map(R_.label).join(' · ')}, one ${money(this.sel)} chip on each (${money(this.sel * 5)})` : this.infoHover && R_.cover(this.infoHover) ? `${R_.name(this.infoHover)} pays ${R_.pays(this.infoHover)} to 1 · wins ${R_.cover(this.infoHover).length} in 38 (${pct(R_.cover(this.infoHover).length / 38, 1)})` : '';
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a place</b>Click a seat to join the table'
        : tot ? `<b>Your bets: ${money(tot)}${cd}</b>${pr.length ? `<span class="warn">Table minimum: ${pr[0]}</span>` : hk || this.backTip()}`
        : `<b>Place your bets${cd}</b>${hk || 'Pick a chip, then click the layout · lines and corners cover more numbers'}`;
      this.tip(null); this.markRack(); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.spinA ? '<b>No more bets</b>The ball is spinning' : this.waitingInfo(); this.tip(null); this.markRack();
  }
  // ---------- drawing ----------
  renderBets() {
    if (!this.chipsG) return; let s = '';
    const src = this.roundBets || this.bets, mine = this.mySeat();
    src.forEach((b, i) => { if (!b) return; const p = this.players.get(this.seats[i]), ring = i === mine ? null : AV_COLORS[(p && p.avatar && p.avatar.c) | 0], off = i === mine ? 0 : 5;
      const cm = i !== mine ? this.layLook(this.seats[i], !!this.roundBets) : this.roundBets ? (this.roundComp || {}) : Object.fromEntries(Object.entries(this.comp).map(([id, c]) => [id.slice(2), c]));
      for (const k in b) { const a = this.geo.anchors[k]; if (a && b[k]) s += `<g data-bet="${i}:${k}">${layChip(a[0] + off, a[1] - off, b[k], ring, this.geo.P ? 0.9 : 1, cm[k])}</g>`; } });
    this.chipsG.innerHTML = s;
  }
  renderBoard() {
    const H = this.history, last = H.slice(-14).reverse(), n = H.slice(-100), cnt = { red: 0, black: 0, green: 0 }, f = Array(38).fill(0);
    n.forEach(p => { cnt[R_.color(p)]++; f[p]++; });
    const order = [...Array(38).keys()].sort((a, b) => f[b] - f[a] || a - b), hot = order.slice(0, 4).filter(p => f[p] > 0), cold = order.slice(-4).reverse();
    const dot = (p, big) => `<span class="rn ${R_.color(p)}${big ? ' big' : ''}">${R_.label(p)}</span>`;
    if (S.orient === 'P') { this.boardEl.innerHTML = `<div class="rlast">${last.length ? last.slice(0, 10).map((p, i) => dot(p, !i)).join('') : '<em>No spins yet</em>'}</div>`; return; }
    const tot = n.length || 1;
    this.boardEl.innerHTML = `<div class="rb-h"><b>Last numbers</b><span>${H.length ? `${n.length} spins` : ''}</span></div>
      <div class="rlast">${last.length ? last.map((p, i) => dot(p, !i)).join('') : '<em>No spins yet at this table</em>'}</div>
      <div class="rbar"><i class="red" style="flex:${cnt.red}"></i><i class="green" style="flex:${cnt.green}"></i><i class="black" style="flex:${cnt.black}"></i></div>
      <div class="rb-p"><span>Red ${pct(cnt.red / tot, 0)}</span><span>Green ${pct(cnt.green / tot, 0)}</span><span>Black ${pct(cnt.black / tot, 0)}</span></div>
      <div class="rb-hc"><div><b>Hot</b>${hot.length ? hot.map(p => dot(p)).join('') : '<em>—</em>'}</div><div><b>Cold</b>${H.length ? cold.map(p => dot(p)).join('') : '<em>—</em>'}</div></div>
      <p class="rb-n">The wheel has no memory: every spin is a fresh 1 in 38.</p>`;
  }
  drawDolly() {
    if (!this.dollyG) return; const p = this.dolly; if (p == null) { this.dollyG.innerHTML = ''; return; }
    const a = this.geo.anchors['n:' + p]; if (!a) return;
    this.dollyG.innerHTML = `<g transform="translate(${a[0]} ${a[1] - 6})" class="dollyg"><ellipse cy="16" rx="13" ry="4" fill="#000" opacity=".35"/><path d="M-9 14v-14a9 4 0 0 1 18 0v14a9 4 0 0 1-18 0z" fill="#f6f2e6" stroke="#b9b09a"/><ellipse rx="9" ry="4" fill="#fff"/><path d="M-6 -2l2-9 4 5 4-5 2 9z" fill="${GOLD}" stroke="#8a6420" stroke-width=".8"/></g>`;
    const el = this.cellEls['n:' + p]; if (el) el.classList.add('win');
  }
  clearResult() { if (this.dolly == null && this.ballAt == null) return; this.dolly = null; this.ballAt = null; this.ball.style.display = 'none'; for (const k in this.cellEls) this.cellEls[k].classList.remove('win'); this.drawDolly(); }
  // ---------- the wheel ----------
  frame(now, dt) {
    const A = this.spinA;
    if (!A) { this.wAng -= dt * 0.012; this.rotor.setAttribute('transform', `rotate(${this.wAng.toFixed(2)})`); if (this.ballAt != null) this.putBall(this.wAng + this.ballAt, 61); return; }
    const t = Math.min(1, (now - A.t0) / A.T), w = A.w0 - A.spin * (1 - (1 - t) ** 2) - (now - A.t0) * 0.012;
    this.wAng = w; this.rotor.setAttribute('transform', `rotate(${w.toFixed(2)})`);
    const te = Math.min(1, t / 0.86), e = 1 - (1 - te) ** 3;
    let rel = A.rel0 * (1 - e); const d = Math.max(0, Math.min(1, (e - 0.8) / 0.19)), sm = d * d * (3 - 2 * d);
    let r = 85 - (85 - 61) * sm;
    if (d > 0 && d < 1) { r += 5 * Math.abs(Math.sin(d * Math.PI * 3)) * (1 - d); rel += 10 * Math.sin(d * Math.PI * 4) * (1 - d); const b = Math.floor(d * 3); if (b !== A.bounce) { A.bounce = b; Snd.clack(0.6 - b * 0.15); } }
    this.putBall(w + A.theta + rel, r);
    if (t >= 1) { this.spinA = null; this.ballAt = A.theta; A.done(); }
  }
  putBall(deg, r) { const t = deg * Math.PI / 180; this.ball.setAttribute('transform', `translate(${(r * Math.sin(t)).toFixed(2)} ${(-r * Math.cos(t)).toFixed(2)})`); }
  spinTo(spot) {
    return new Promise(res => {
      const T = Math.max(2800, 6200 * settings.speed);
      this.ball.style.display = ''; this.dolly = null; this.drawDolly(); for (const k in this.cellEls) this.cellEls[k].classList.remove('win');
      this.spinA = { t0: performance.now(), T, w0: this.wAng, spin: 280 + Math.random() * 160, theta: spot * 360 / 38, rel0: -(3 * 360 + Math.random() * 360), bounce: -1, done: res };
      Snd.roll(T * 0.82 / 1000);
    });
  }
  // ---------- the round ----------
  renderAll() { this.renderSeats(); this.renderBets(); this.updBank(); this.markTurn(); }
  async onBets(e) {
    this.srvBets = e.bets.slice();
    if (e.by && e.by !== this.me && e.amount && !e.cleared && e.key && this.geo.anchors[e.key]) {
      const np = this.plates[e.seat]; const [x, y] = this.geo.anchors[e.key]; if (np) await flyStack(e.amount, S.pt(np), { x, y }, 300);
    }
    if (e.by && e.by !== this.me) this.clearResult();
    this.bets = e.bets.slice(); this.renderBets(); this.updBank();
  }
  async onGame(e) {
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.phase = 'dealing'; this.roundBets = e.bets.slice(); this.results = [];
        const mine = e.bets[e.seats.indexOf(this.me)]; this.roundMine = mine ? Object.assign({}, mine) : null; if (mine) this.last = Object.assign({}, mine);
        this.roundComp = {}; for (const id in this.comp) this.roundComp[id.slice(2)] = this.comp[id]; if (mine) this.lastComp = JSON.parse(JSON.stringify(this.roundComp)); this.comp = {};
        this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice(); this.hist = []; this.hover(null);
        this.renderBets(); this.renderSeats(); this.updBank(); this.say('No more bets', 1200); this.controls(); return;
      }
      case 'spin': {
        this.controls(); await this.spinTo(e.spot); Snd.clack(0.3);
        this.dolly = e.pocket; this.drawDolly(); this.history.push(e.pocket); this.renderBoard();
        const p = e.pocket, tags = p === 0 || p === 37 ? ['Green'] : [p % 2 ? 'Odd' : 'Even', p <= 18 ? '1 to 18' : '19 to 36', ['1st', '2nd', '3rd'][(p - 1) / 12 | 0] + ' dozen'];
        this.say(`${e.label} ${e.color === 'green' ? '' : e.color[0].toUpperCase() + e.color.slice(1)} · ${tags.join(' · ')}`.replace('  ', ' '), 2600);
        this.spun = e; if (this.roundMine) { const st = stats.rou; st.spins++; st.hits[p]++; st[e.color]++; }
        await sleep(700); return;
      }
      case 'settle': this.results.push(e); return;
      case 'end': return this.endRound(e);
    }
  }
  async endRound(e) {
    const tray = this.trayPt(), byKey = {}, G = this.chipsG;
    const losers = this.results.filter(r => r.result === 'lose'), winners = this.results.filter(r => r.result !== 'lose');
    // the dealer sweeps the losing bets first, then pays the winners where they lie
    await Promise.all(losers.map(r => { const g = G.querySelector(`[data-bet="${r.seat}:${r.key}"] .mv`); if (!g) return null; const a = this.geo.anchors[r.key];
      return g.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${tray.x - a[0]}px,${tray.y - a[1]}px) scale(.6)`, opacity: 0 }], { duration: 520 * settings.speed, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); }));
    if (losers.length) Snd.chip(2);
    for (const r of winners) { const [x, y] = this.geo.anchors[r.key], profit = m2(r.ret - r.stake), bc = r.pid === this.me ? (this.roundComp || {})[r.key] : this.layLook(r.pid, true)[r.key] || null, pc = bc && sameTotal(bc, r.stake) ? inKind(bc, profit) : null;
      if (r.pid === this.me) this.payBack(bc, r.stake, r.ret);
      if (profit > 0) { await flyStack(profit, tray, { x: x + 20, y: y - 6 }, r.pid === this.me ? 360 : 240, pc); this.chipsG.insertAdjacentHTML('beforeend', `<g data-pay="${r.seat}:${r.key}">${layChip(x + 20, y - 6, profit, null, this.geo.P ? 0.9 : 1, pc)}</g>`); if (r.pid === this.me) Snd.win(); } }
    const mineNet = e.nets[this.me];
    if (mineNet !== undefined && this.roundMine) {
      const st = stats.rou, wag = e.wageredBy[this.me] || 0; Promos.feed(wag); st.wagered += wag; st.net += mineNet; st.best = Math.max(st.best, mineNet); st.worst = Math.min(st.worst, mineNet);
      let theo = 0; for (const k in this.roundMine) theo += this.roundMine[k] * (-R_.edge(k, this.r)); st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0);
      if (mineNet > 0) st.wins++; const sw = winners.filter(r => r.pid === this.me && r.key.startsWith('n:')); if (sw.length) st.straight++;
      st.bigWin = Math.max(st.bigWin, ...winners.filter(r => r.pid === this.me).map(r => r.ret - r.stake), 0);
      this.say(mineNet > 0 ? `You won ${money(mineNet)}` : mineNet < 0 ? `You lost ${money(-mineNet)}` : 'Even spin', 1800);
    }
    await sleep(winners.length ? 1100 : 500);
    // winners collect their chips
    await Promise.all(winners.map(r => { const [x, y] = this.geo.anchors[r.key]; this.chipsG.querySelectorAll(`[data-bet="${r.seat}:${r.key}"],[data-pay="${r.seat}:${r.key}"]`).forEach(g => g.remove()); return flyStack(r.ret, { x, y }, this.ownerPt(r.pid), 380); }));
    this.roundBets = null; this.renderBets();
    if (mineNet !== undefined && this.roundMine) Promos.rou(this, this.spun, this.roundMine);
    this.record(mineNet || 0);
  }
  openOdds() { openModal('Roulette — rules & odds', rouOddsTabs(this.r)); }
}

/* =====================================================================
   Baccarat: a mini-baccarat table. The dealer deals Player and Banker by the tableau; players bet on a shared layout.
   ===================================================================== */
const BAC_GAMES = [
  { v: 'pb', name: 'Baccarat', blurb: 'Bet Player, Banker or Tie. Banker pays 19 to 20. Pairs and Dragon Bonus side bets.' },
  { v: 'ez', name: 'EZ Baccarat', blurb: 'No commission: Banker pays even money, but a Banker win with a three-card 7 pushes. Dragon 7 and Panda 8.' },
];
// Bead plate and big road, the scoreboards every baccarat table keeps. h = history [{w:'p'|'b'|'t', pt, bt, pp, bp}]
function bacRoadsHTML(h, compact) {
  const dot = x => `<i class="bd ${x.w}${x.pp ? ' pp' : ''}${x.bp ? ' bp' : ''}">${x.w === 't' ? x.pt : x.w === 'p' ? x.pt : x.bt}</i>`;
  const bead = h.slice(compact ? -36 : -48);
  // big road: a new column each time the winner changes; ties are a slash on the last mark
  const cols = []; let cur = null;
  for (const x of h) {
    if (x.w === 't') { if (cur) { const l = cur[cur.length - 1]; l.ties = (l.ties || 0) + 1; } continue; }
    if (!cur || cur.w !== x.w) { cur = []; cur.w = x.w; cols.push(cur); }
    cur.push({ w: x.w, ties: 0, nat: x.nat });
  }
  const show = cols.slice(compact ? -12 : -16);
  const n = { p: h.filter(x => x.w === 'p').length, b: h.filter(x => x.w === 'b').length, t: h.filter(x => x.w === 't').length };
  return `<div class="road-h"><span class="rp">P ${n.p}</span><span class="rbk">B ${n.b}</span><span class="rt">T ${n.t}</span><em>${h.length} hand${h.length === 1 ? '' : 's'} this shoe</em></div>
    <div class="roads"><div class="bead">${bead.map(dot).join('') || '<em>New shoe</em>'}</div>
    <div class="big">${show.map(c => `<div class="col">${c.slice(0, 6).map(m => `<i class="${m.w}${m.ties ? ' tie' : ''}">${m.ties > 1 ? m.ties : ''}</i>`).join('')}</div>`).join('') || ''}</div></div>`;
}
class BacView extends TableView {
  betLines() { const i = this.mySeat(), b = i >= 0 ? (this.roundBets || this.bets)[i] : null; return b ? Object.entries(b).map(([k, v]) => [E.BAC_NAME[k] || k, v, ['player', 'banker', 'tie'].includes(k) ? '' : 'side']) : []; }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'bac'; this.backCol = '#7d1626'; this.hist = []; this.history = (snap.history || []).slice();
    this.hands = { player: [], banker: [] }; this.roundBets = null; this.results = [];
    this.LAY = {
      L: { W: 1280, H: 860, felt: [40, 66, 1240, 300, 440], shoe: [1130, 138], disc: [150, 138], tray: [640, 92, 300], say: [640, 300],
        player: [551, 214], banker: [729, 214], road: [52, 216, 288, 126], plates: [[1105, 585], [880, 652], [640, 680], [400, 652], [175, 585]], k: 1, ck: 1.1 },
      P: { W: 600, H: 1180, felt: [16, 66, 584, 540, 420], shoe: [488, 138], disc: [92, 138], tray: [300, 92, 190], say: [300, 300],
        player: [205, 232], banker: [395, 232], road: [20, 322, 560, 112], plates: [[536, 905], [418, 935], [300, 945], [182, 935], [64, 905]], k: 0.8, ck: 1.02 },
    };
  }
  get variant() { return this.r.variant === 'ez' ? 'ez' : 'pb'; }
  keysOn() { return ['player', 'banker', 'tie'].concat(E.BAC_VARIANTS[this.variant].sides); }
  betCost(b) { return !b ? 0 : Object.values(b).reduce((s, v) => s + v, 0); }
  inThisHand() { return false; }
  keys() { return { space: 'deal', enter: 'deal', c: 'clear', u: 'undo', backspace: 'undo', d: 'double', b: 'rebet' }; }
  mySeat() { return this.seats.indexOf(this.me); }
  build() {
    document.title = (this.solo ? E.BAC_VARIANTS[this.variant].name : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture());
    this.layHost = h('div', 'layer rlay'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none';
    this.roadEl = h('div', 'bacroad'); this.ptot = h('div', 'tot btot p'); this.btot = h('div', 'tot btot b');
    S.el.append(this.layHost, this.roadEl, this.cardLayer); this.cardLayer.append(this.ptot, this.btot);
    const pl = h('div', 'layer'); pl.style.pointerEvents = 'none'; S.el.appendChild(pl); this.makeSeats(pl); this.plates.forEach(p => p.style.pointerEvents = 'auto');
    S.fx = h('div', 'fx'); S.el.append(this.sayEl, S.fx, this.hud(this.solo ? E.BAC_VARIANTS[this.variant].name : this.t.name), this.panel());
    layTaps(this.layHost, (el, touch) => { const z = el.closest('[data-k]'); if (z) { if (touch) this.infoHover = z.dataset.k; this.place(z.dataset.k); } }, el => this.layBack(el));
    this.layHost.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const z = e.target.closest('[data-k]'); this.infoHover = z ? z.dataset.k : null; if (!this.inRound()) this.controls(); });
  }
  seatEls(i) { return [this.plates[i]]; }
  seatXY(i) { return this.L().plates[i]; }
  placeSpot() {}
  // The printed layout: Tie on top, Banker, then Player nearest the players, with the side bets to each side.
  zones() {
    const P = S.orient === 'P', ez = this.variant === 'ez';
    if (P) return {
      tie: [150, 446, 300, 54], banker: [60, 508, 480, 70], player: [60, 586, 480, 70],
      ...(ez ? { p8: [60, 664, 236, 58], d7: [304, 664, 236, 58] } : { pp: [60, 664, 116, 58], dp: [182, 664, 116, 58], db: [304, 664, 116, 58], bp: [424, 664, 116, 58] }) };
    return {
      tie: [470, 350, 340, 60], banker: [400, 420, 480, 88], player: [400, 516, 480, 88],
      ...(ez ? { p8: [226, 420, 164, 184], d7: [890, 420, 164, 184] } : { pp: [226, 420, 164, 88], dp: [226, 516, 164, 88], bp: [890, 420, 164, 88], db: [890, 516, 164, 88] }) };
  }
  zoneLabel(k) {
    const v = this.variant;
    return { tie: ['TIE', 'PAYS 8 TO 1'], banker: ['BANKER', v === 'ez' ? 'PAYS 1 TO 1 · DRAGON 7 PUSHES' : 'PAYS 19 TO 20'], player: ['PLAYER', 'PAYS 1 TO 1'],
      pp: ['P PAIR', '11 TO 1'], bp: ['B PAIR', '11 TO 1'], dp: ['DRAGON', 'BONUS · PLAYER'], db: ['DRAGON', 'BONUS · BANKER'], d7: ['DRAGON 7', '40 TO 1'], p8: ['PANDA 8', '25 TO 1'] }[k];
  }
  relayout() {
    const L = this.L(), P = S.orient === 'P', Z = this.zones(); this.anchors = {};
    const col = { player: '#1d4fa8', banker: '#a8121f', tie: '#0d7a3b', pp: '#1d4fa8', dp: '#1d4fa8', p8: '#1d4fa8', bp: '#a8121f', db: '#a8121f', d7: '#a8121f' };
    let zones = '';
    for (const k in Z) {
      const [x, y, w, hh] = Z[k], [a, b] = this.zoneLabel(k), big = ['player', 'banker'].includes(k);
      this.anchors[k] = [x + w / 2 + (big ? w * 0.28 : 0), y + hh / 2 + (big ? 0 : hh * 0.18)];
      zones += `<g class="bz" data-k="${k}"><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${big ? 18 : 12}" fill="${col[k]}" fill-opacity="${big ? .22 : .16}" stroke="${GOLD}" stroke-opacity=".8" stroke-width="1.6"/>
        <text x="${x + (big ? w * 0.34 : w / 2)}" y="${y + hh / 2 - (big ? 2 : hh > 100 ? 20 : 4)}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${big ? (P ? 24 : 30) : P ? 12 : 16}" fill="#fff6df" letter-spacing="2">${a}</text>
        <text x="${x + (big ? w * 0.34 : w / 2)}" y="${y + hh / 2 + (big ? 20 : hh > 100 ? 2 : 14)}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="600" font-size="${big ? 15 : P ? 10 : 12}" fill="${GOLD}" letter-spacing="1">${b}</text></g>`;
    }
    // card boxes: two cards side by side, the third card turned sideways on the outer side
    const ck = (L.ck || L.k) * 0.86, box = (c, t, pl) => { const x0 = pl ? c[0] - 218 * ck : c[0] - 92 * ck, w = 310 * ck;
      return `<rect x="${x0}" y="${c[1] - 76 * ck}" width="${w}" height="${152 * ck}" rx="14" fill="rgba(0,0,0,.14)" stroke="${GOLD}" stroke-opacity=".55" stroke-width="1.2"/><rect x="${x0 + 5}" y="${c[1] - 71 * ck}" width="${w - 10}" height="${142 * ck}" rx="10" fill="none" stroke="${GOLD}" stroke-opacity=".22" stroke-width=".8"/>
        <text x="${x0 + w / 2}" y="${c[1] + 100 * ck}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${19 * L.k}" letter-spacing="5" fill="${pl ? '#9cc0ff' : '#ff9ea6'}" opacity=".9">${t}</text>`; };
    const sub = this.variant === 'ez' ? 'EZ BACCARAT · NO COMMISSION' : 'BACCARAT · BANKER PAYS 19 TO 20';
    const print = `${box(L.player, 'PLAYER', true)}${box(L.banker, 'BANKER', false)}${P ? '' : `<text x="${L.W / 2}" y="${341}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="600" font-size="${P ? 13 : 15}" letter-spacing="3" fill="rgba(255,248,225,.7)">${sub} · ${money(this.r.min)}–${money(this.r.max)}</text>`}`;
    this.clothHost.innerHTML = clothSVG('bac', L, print, this.tier); this.placeFurniture(L);
    this.layHost.innerHTML = `<svg viewBox="0 0 ${L.W} ${L.H}" class="rsvg">${zones}<g class="chips"></g></svg>`;
    this.chipsG = this.layHost.querySelector('.chips'); this.zoneEls = {}; this.layHost.querySelectorAll('.bz').forEach(g => { this.zoneEls[g.dataset.k] = g; });
    const [rx, ry, rw, rh] = L.road; Object.assign(this.roadEl.style, { left: rx + 'px', top: ry + 'px', width: rw + 'px', height: rh + 'px' }); this.roadEl.classList.toggle('compact', P);
    this.plates.forEach((p, i) => { pos(p, L.plates[i][0], L.plates[i][1]); p.classList.toggle('mini', P); });
    pos(this.sayEl, L.say[0], L.say[1]);
    for (const side of ['player', 'banker']) this.hands[side].forEach((el, i) => el && this.placeCard(el, side, i));
    this.placeTots(); this.renderRoads(); this.renderBets();
  }
  cardXY(side, i) {
    const L = this.L(), [cx, cy] = L[side], k = (L.ck || L.k) * 0.86;
    if (i < 2) return { x: cx + (i - 0.5) * 94 * k, y: cy, rot: 0, sc: k };
    return { x: cx + (side === 'player' ? -1 : 1) * 174 * k, y: cy, rot: 90, sc: k }; // the third card goes sideways, as dealers place it
  }
  placeCard(el, side, i) { const p = this.cardXY(side, i); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = `rotate(${p.rot}deg) scale(${p.sc})`; el._sc = p.sc; el._rot = p.rot; }
  placeTots() { const L = this.L(), k = (L.ck || L.k) * 0.86; pos(this.ptot, L.player[0], L.player[1] - 98 * k); pos(this.btot, L.banker[0], L.banker[1] - 98 * k); }
  renderRoads() { this.roadEl.innerHTML = bacRoadsHTML(this.history, S.orient === 'P'); }
  // ---------- betting ----------
  canBet() { return !this.inRound() && this.seats.includes(this.me); }
  capFor(k) { return ['player', 'banker'].includes(k) ? this.r.max : k === 'tie' ? Math.round(this.r.max / 5) : Math.max(25, Math.round(this.r.max / 10)); }
  place(key) {
    const seat = this.mySeat(); if (seat < 0) { toast('Click a seat to sit down first.'); return; } if (!this.canBet() || !this.keysOn().includes(key)) return;
    const v = this.sel, cur = ((this.bets[seat] || {})[key]) || 0, b0 = this.bets[seat] || {};
    if (v > this.avail() + 1e-9) { toast('Not enough chips. Buy chips with cash, or pick a smaller chip.'); return; }
    if (cur + v > this.capFor(key) + 1e-9) { toast(`${E.BAC_NAME[key]}: the limit is ${money(this.capFor(key))}.`); return; }
    if (!['player', 'banker', 'tie'].includes(key) && !(b0.player || b0.banker)) { toast(`${E.BAC_NAME[key]} needs a Player or Banker bet first.`); return; }
    if (!this.takeDenom(v, 'k:' + key)) return;
    if (settings.coach && key === 'tie' && !this.warnedTie) { this.warnedTie = true; toast('Coach: the Tie pays 8 to 1, but it comes up less than 1 hand in 10. Banker is the best bet on the table.'); }
    this.clearResult();
    const b = Object.assign({}, this.bets[seat]); b[key] = m2(cur + v); this.bets[seat] = b; this.hist.push([key, v]); this.updBank();
    const [x, y] = this.anchors[key]; flyStack(v, this.rackPt(), { x, y }, 260).then(() => this.renderBets());
    this.act('bet', { seat, key, amount: v }); this.controls();
  }
  takeBack(key, amount) {
    const seat = this.mySeat(); if (seat < 0 || !this.canBet()) return;
    const b = Object.assign({}, this.bets[seat]); if (!b[key]) return;
    const amt = amount ? Math.min(amount, b[key]) : b[key]; b[key] = m2(b[key] - amt); if (!(b[key] > 0)) delete b[key];
    this.bets[seat] = Object.keys(b).length ? b : null; this.act('unbet', { seat, key, amount: amt });
    const rc = this.comp['k:' + key]; if (rc) { const res = takeChips(rc, amt); if (res) this.owed.push(res.taken); if (!chipsTotal(rc)) delete this.comp['k:' + key]; }
    const [x, y] = this.anchors[key]; flyStack(amt, { x, y }, this.rackPt(), 240);
    this.renderBets(); this.reconcile(); Snd.chip(1); this.controls();
  }
  addBets(spots, comps = {}) {
    const seat = this.mySeat(); if (seat < 0) return false;
    const tot = Object.values(spots).reduce((s, v) => s + v, 0), cur = Object.assign({}, this.bets[seat]);
    for (const k in spots) if ((cur[k] || 0) + spots[k] > this.capFor(k) + 1e-9) { toast(`${E.BAC_NAME[k]}: the limit is ${money(this.capFor(k))}.`); return false; }
    if (tot > this.avail() + 1e-9) { toast('Not enough chips for that.'); return false; }
    this.clearResult();
    const order = Object.keys(spots).sort((a, b) => (['player', 'banker', 'tie'].includes(b) ? 1 : 0) - (['player', 'banker', 'tie'].includes(a) ? 1 : 0)); // main bets first
    for (const k of order) { if (!this.takeComp(comps[k], spots[k], 'k:' + k)) continue; cur[k] = m2((cur[k] || 0) + spots[k]); this.hist.push([k, spots[k]]); this.act('bet', { seat, key: k, amount: spots[k] }); }
    this.bets[seat] = cur; this.updBank(); this.renderBets(); Snd.chip(3); this.controls(); return true;
  }
  myBets() { return this.bets[this.mySeat()] || null; }
  problems(b) {
    if (!b) return []; const out = [], main = (b.player || 0) + (b.banker || 0);
    for (const k of ['player', 'banker']) if (b[k] && b[k] < this.r.min) out.push(`${E.BAC_NAME[k]} needs at least ${money(this.r.min)}`);
    if (b.tie && !main && b.tie < this.r.min) out.push(`a Tie bet on its own needs ${money(this.r.min)}`);
    if (!main && Object.keys(b).some(k => !['player', 'banker', 'tie'].includes(k) && b[k])) out.push('side bets need a Player or Banker bet');
    return out;
  }
  // Max goes on the main bet you already have (Banker if you have none yet)
  maxKey() { const b = this.myBets() || {}; return b.player && !b.banker ? 'player' : 'banker'; }
  maxRoom() { const b = this.myBets() || {}, k = this.maxKey(); return Math.max(0, Math.min(this.r.max - (b[k] || 0), Math.floor(this.avail() + 1e-9))); }
  async press(k) {
    const seat = this.mySeat();
    if (k === 'min') { if (!this.canBet()) return; const b = this.myBets() || {}, mk = this.maxKey(); if ((b[mk] || 0) >= this.r.min) return toast('You already have the minimum on ' + E.BAC_NAME[mk] + '.'); if (this.avail() + 1e-9 < this.r.min - (b[mk] || 0)) return toast('Not enough chips for the minimum.'); this.addBets({ [mk]: m2(this.r.min - (b[mk] || 0)) }); return; }
    if (k === 'max') { if (!this.canBet()) return; const room = this.maxRoom(); if (room >= 1) this.addBets({ [this.maxKey()]: room }); else toast(`You’re at the table maximum (${money(this.r.max)}).`); return; }
    if (k.startsWith('k:')) return this.place(k.slice(2));
    if (k === 'clear') { if (!this.canBet()) return; this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.hist = []; this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.controls(); return; }
    if (k === 'undo') { if (!this.canBet()) return; let h0; while ((h0 = this.hist.pop())) { const b = this.myBets(); if (b && b[h0[0]]) { this.takeBack(h0[0], h0[1]); return; } } return; }
    const myComps = () => { const o = {}; for (const id in this.comp) o[id.slice(2)] = Object.assign({}, this.comp[id]); return o; };
    if (k === 'double') { const b = this.myBets(); if (b && this.canBet()) this.addBets(Object.assign({}, b), myComps()); return; }
    if (k === 'rebet') { if (this.last && this.canBet() && !this.myPending()) this.addBets(Object.assign({}, this.last), this.lastComp || {}); return; }
    if (k === 'deal') {
      if (!this.canBet()) return;
      if (!this.myPending() && this.last && !this.addBets(Object.assign({}, this.last), this.lastComp || {})) return;
      if (!this.myPending()) { toast('Place a bet first.'); return; }
      const pr = this.problems(this.myBets()); if (pr.length) { toast('Table rule: ' + pr[0] + '.'); return; }
      this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>No more bets</b>' : '<b>Ready</b>Waiting for the other players'; return;
    }
  }
  controls() {
    if (this.dead || !this.actsEl) return;
    const seat = this.mySeat();
    if (this.canBet()) {
      const b = this.myBets(), tot = this.betCost(b), lastTot = this.last ? this.betCost(this.last) : 0, pr = this.problems(b);
      this.setActs([{ k: 'undo', label: 'Undo', cls: 'a-clear', off: !tot, key: 'U' }, { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        tot ? { k: 'double', label: 'Double', cls: 'a-clear', key: 'D', sub: money(tot * 2) } : { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        (() => { const mk = this.maxKey(), have = ((b || {})[mk] || 0); return { k: 'min', label: 'Min', cls: 'a-clear', off: have >= this.r.min || this.avail() + 1e-9 < this.r.min - have, sub: `${E.BAC_NAME[mk]} ${money(this.r.min)}` }; })(),
        (() => { const mk = this.maxKey(), room = this.maxRoom(); return { k: 'max', label: 'Max', cls: 'a-clear', off: room < 1, sub: room >= 1 ? `${E.BAC_NAME[mk]} ${money(((b || {})[mk] || 0) + room)}` : '' }; })(),
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      const o = E.bacOdds(8), hk = this.infoHover, he = hk ? (hk === 'banker' ? (this.variant === 'ez' ? o.edge.ezb : o.edge.banker) : o.edge[hk]) : null;
      const hint = hk && he != null ? `${E.BAC_NAME[hk]}${hk === 'tie' ? ': pays 8 to 1' : hk === 'banker' ? `: ${this.variant === 'ez' ? 'pays 1 to 1' : 'pays 19 to 20'} · the best bet on the table` : hk === 'player' ? ': pays 1 to 1' : ''}` : '';
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a seat</b>Click a seat to join the table'
        : tot ? `<b>Your bets: ${money(tot)}${cd}</b>${pr.length ? `<span class="warn">Table rule: ${pr[0]}</span>` : hint || this.backTip()}`
        : `<b>Place your bets${cd}</b>${hint || 'Player or Banker, then any side bets'}`;
      this.tip(null); this.markRack(); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.inRound() ? '<b>No more bets</b>The dealer deals Player and Banker' : this.waitingInfo(); this.tip(null); this.markRack();
  }
  renderBets() {
    if (!this.chipsG) return; let s = '';
    const src = this.roundBets || this.bets, mine = this.mySeat();
    src.forEach((b, i) => { if (!b) return; const p = this.players.get(this.seats[i]), ring = i === mine ? null : AV_COLORS[(p && p.avatar && p.avatar.c) | 0], off = i === mine ? 0 : (i - 2) * 14;
      const cm = i !== mine ? this.layLook(this.seats[i], !!this.roundBets) : this.roundBets ? (this.roundComp || {}) : Object.fromEntries(Object.entries(this.comp).map(([id, c]) => [id.slice(2), c]));
      for (const k in b) { const a = this.anchors && this.anchors[k]; if (a && b[k]) s += `<g data-bet="${i}:${k}">${layChip(a[0] + off, a[1] - Math.abs(off) / 3, b[k], ring, S.orient === 'P' ? 0.9 : 1.15, cm[k])}</g>`; } });
    this.chipsG.innerHTML = s;
  }
  clearResult() { if (!this.lastWin) return; this.lastWin = null; for (const k in this.zoneEls) this.zoneEls[k].classList.remove('win'); }
  renderAll() { this.renderSeats(); this.renderBets(); this.updBank(); this.markTurn(); }
  async onBets(e) {
    this.srvBets = e.bets.slice();
    if (e.by && e.by !== this.me && e.amount && !e.cleared && e.key && this.anchors && this.anchors[e.key]) { const np = this.plates[e.seat], [x, y] = this.anchors[e.key]; if (np) await flyStack(e.amount, S.pt(np), { x, y }, 300); }
    if (e.returned && e.bets[this.mySeat()] == null && this.bets[this.mySeat()]) { this.owed.push(...Object.values(this.comp)); this.comp = {}; }
    this.bets = e.bets.slice(); this.renderBets(); this.updBank(); this.reconcile(); this.controls();
  }
  async sweep() {
    const all = [...this.hands.player, ...this.hands.banker].filter(Boolean); if (!all.length) return;
    this.setDiscard(this.disc + all.length, 416); await sweepCards(all, this.discPt()); this.hands = { player: [], banker: [] };
    this.ptot.style.display = this.btot.style.display = 'none';
  }
  async onGame(e) {
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.phase = 'dealing'; this.clearResult(); this.roundBets = e.bets.slice(); this.results = []; this.dealt = [];
        const mine = e.bets[e.seats.indexOf(this.me)]; this.roundMine = mine ? Object.assign({}, mine) : null; if (mine) this.last = Object.assign({}, mine);
        this.roundComp = {}; for (const id in this.comp) this.roundComp[id.slice(2)] = this.comp[id]; if (mine) this.lastComp = JSON.parse(JSON.stringify(this.roundComp)); this.comp = {};
        this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice(); this.hist = [];
        await this.sweep(); this.renderBets(); this.renderSeats(); this.updBank(); this.say('No more bets', 1000); this.controls(); return;
      }
      case 'shuffle': this.shoeEl.classList.add('busy'); Snd.shuffle(); this.say('New shoe', 1400); this.history = []; this.renderRoads(); await sleep(900); this.shoeEl.classList.remove('busy'); this.setDiscard(0, 416); return;
      case 'burn': {
        const el = makeCard(e.card, false, this.backCol); el._c = e.card; const L = this.L(); pos(el, L.tray[0] - CW / 2, L.tray[1] + 140); S.fx.appendChild(el);
        await flyCard(el, this.shoePt(), { up: true, dur: 420 }); this.say(`The first card counts ${e.n}: the dealer burns ${e.n} more`, 1600); await sleep(900);
        await sweepCards([el], this.discPt()); this.setDiscard(e.n + 1, 416); return;
      }
      case 'card': {
        const side = e.to, el = makeCard(e.card, false, this.backCol); el._c = e.card; this.hands[side][e.i] = el; (this.dealt = this.dealt || []).push(e.card);
        this.cardLayer.appendChild(el); this.placeCard(el, side, e.i);
        await flyCard(el, this.shoePt(), { up: true, dur: 380, rot: el._rot || 0, scale: el._sc });
        const vals = this.hands[side].map(c => c && c._c).filter(c => c != null), tot = E.bacTot(vals), t = side === 'player' ? this.ptot : this.btot;
        t.textContent = tot; t.style.display = '';
        if (e.i === 2) this.say(`${side === 'player' ? 'Player' : 'Banker'} draws`, 900);
        await sleep(e.i === 1 && side === 'banker' ? 500 : 140); return;
      }
      case 'result': {
        const w = e.win, name = { player: 'Player', banker: 'Banker', tie: 'Tie' }[w];
        const z = this.zoneEls[w]; if (z) z.classList.add('win'); this.lastWin = w;
        if (e.pPair && this.zoneEls.pp) this.zoneEls.pp.classList.add('win'); if (e.bPair && this.zoneEls.bp) this.zoneEls.bp.classList.add('win');
        if (e.d7 && this.zoneEls.d7) this.zoneEls.d7.classList.add('win'); if (e.p8 && this.zoneEls.p8) this.zoneEls.p8.classList.add('win');
        (w === 'player' ? this.ptot : w === 'banker' ? this.btot : null)?.classList.add('hi');
        this.say(w === 'tie' ? `Tie, ${e.pt} to ${e.bt}` : `${name} wins, ${w === 'player' ? e.pt : e.bt} over ${w === 'player' ? e.bt : e.pt}${(w === 'player' ? e.pNat : e.bNat) ? ' · a natural' : ''}${e.d7 ? ' · Dragon 7!' : e.p8 ? ' · Panda 8!' : ''}`, 2600);
        this.history.push({ w: w[0], pt: e.pt, bt: e.bt, pp: e.pPair, bp: e.bPair, nat: e.pNat || e.bNat }); this.renderRoads();
        if (this.roundMine) { const st = stats.bac; st.hands++; st[w]++; if (e.pNat || e.bNat) st.naturals++; if (e.pPair || e.bPair) st.pairs++; if (e.d7) st.d7++; if (e.p8) st.p8++; }
        await sleep(900); return;
      }
      case 'settle': this.results.push(e); return;
      case 'end': return this.endRound(e);
    }
  }
  async endRound(e) {
    const tray = this.trayPt(), G = this.chipsG;
    const losers = this.results.filter(r => r.result === 'lose'), winners = this.results.filter(r => r.result !== 'lose');
    const ptOf = r => { const a = this.anchors[r.key], off = r.pid === this.me ? 0 : (r.seat - 2) * 14; return [a[0] + off, a[1] - Math.abs(off) / 3]; };
    await Promise.all(losers.map(r => { const g = G.querySelector(`[data-bet="${r.seat}:${r.key}"] .mv`); if (!g) return null; const [x, y] = ptOf(r);
      return g.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${tray.x - x}px,${tray.y - y}px) scale(.6)`, opacity: 0 }], { duration: 520 * settings.speed, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); }));
    if (losers.length) Snd.chip(2);
    for (const r of winners) {
      const [x, y] = ptOf(r), profit = m2(r.ret - r.stake), bc = r.pid === this.me ? (this.roundComp || {})[r.key] : this.layLook(r.pid, true)[r.key] || null, pc = bc && sameTotal(bc, r.stake) ? inKind(bc, profit) : null;
      if (r.pid === this.me) this.payBack(bc, r.stake, r.ret);
      if (profit > 0) { await flyStack(profit, tray, { x: x + 24, y: y - 6 }, r.pid === this.me ? 360 : 240, pc); G.insertAdjacentHTML('beforeend', `<g data-pay="${r.seat}:${r.key}">${layChip(x + 24, y - 6, profit, null, S.orient === 'P' ? 0.9 : 1.15, pc)}</g>`); if (r.pid === this.me) Snd.win(); }
    }
    const net = e.nets[this.me];
    if (net !== undefined && this.roundMine) {
      const st = stats.bac, wag = e.wageredBy[this.me] || 0, o = E.bacOdds(8).edge; Promos.feed(wag); st.wagered += wag; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      let theo = 0; for (const k in this.roundMine) theo += this.roundMine[k] * (k === 'banker' && this.variant === 'ez' ? o.ezb : o[k] || 0) / 100; st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0); if (net > 0) st.wins++;
      this.say(net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even hand', 1800);
    }
    await sleep(winners.length ? 1200 : 600);
    await Promise.all(winners.map(r => { const [x, y] = ptOf(r); G.querySelectorAll(`[data-bet="${r.seat}:${r.key}"],[data-pay="${r.seat}:${r.key}"]`).forEach(g => g.remove()); return flyStack(r.ret, { x, y }, this.ownerPt(r.pid), 380); }));
    this.roundBets = null; this.renderBets(); this.ptot.classList.remove('hi'); this.btot.classList.remove('hi');
    if (e.cutCard) this.say('The cut card came out: a new shoe next hand', 2000);
    if (net !== undefined && this.roundMine) Promos.bac(this, (this.dealt || []).slice(0, 4), Math.max(this.roundMine.player || 0, this.roundMine.banker || 0));
    this.record(net || 0);
  }
  openOdds() { openModal(`${E.BAC_VARIANTS[this.variant].name}: rules & odds`, bacOddsTabs(this.r)); }
}

/* =====================================================================
   Three Card Poker (5 seats): Ante/Play against the dealer, Pair Plus and the 6 Card Bonus
   ===================================================================== */
const TCP_EDGE = { ante: 3.373, pp: { A: 7.276, B: 2.317 }, six: { A: 15.279, B: 8.561 } }; // test/newgames.js checks these against exact enumeration
const TCP_GAMES = [
  { v: 'six', name: 'Three Card Poker', blurb: 'Ante, then Play or fold against the dealer. Pair Plus pays on your three cards, and the 6 Card Bonus on your cards plus the dealer’s: a royal pays 1,000 to 1.' },
];
class TCPView extends TableView {
  betLines() {
    const i = this.seats.indexOf(this.me); if (i < 0) return []; const u = this.inRound() ? this.us[i] : null, b = this.bets[i] || {};
    const v = u ? { ante: u.ante, play: u.play, pp: u.pp, six: u.six } : { ante: b.ante || 0, play: 0, pp: b.pp || 0, six: b.six || 0 };
    return [['Ante', v.ante], ['Play', v.play], ['Pair Plus', v.pp, 'side'], ['6 Card Bonus', v.six, 'side']];
  }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'tcp'; this.backCol = '#6a1b6e';
    this.us = Array(Host.SEATS).fill(null); this.dealer = [];
    this.LAY = {
      L: { W: 1280, H: 975, felt: [40, 66, 1240, 360, 490], shoe: [1130, 118], disc: [150, 118], tray: [640, 92, 300], dealer: [640, 180], gap: 112, title: [640, 378, 28], rule: [381, 146], pt1: [170, 262, 226, 168], pt2: [1110, 262, 226, 168], mid: [640, 296, 300, 100], say: [640, 340],
        seats: [[1044, 604], [842, 640], [640, 660], [438, 640], [236, 604]], k: 1.14 },
      P: { W: 600, H: 1300, felt: [16, 66, 584, 760, 300], shoe: [488, 120], disc: [92, 120], tray: [300, 92, 190], dealer: [300, 180], gap: 108, title: [300, 392, 22], rule: [300, 414], pt1: [152, 520, 256, 150], pt2: [448, 520, 256, 150], mid: [300, 300, 300, 104], say: [300, 392],
        seats: [[536, 876], [418, 902], [300, 910], [182, 902], [64, 876]], k: 0.87 },
    };
  }
  get variant() { return 'six'; }
  get ppT() { return E.PP_TABLES[this.r.pp] ? this.r.pp : 'A'; }
  get sixT() { return E.SIX_TABLES[this.r.six] ? this.r.six : 'A'; }
  build() {
    document.title = (this.solo ? E.TCP_VARIANTS[this.variant].name : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    S.el.append(this.clothHost, this.furniture(true));
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none'; S.el.append(this.spotLayer, this.cardLayer);
    const kinds = ['pp', 'ante', 'play'].concat(this.variant === 'six' ? ['six'] : []), label = { pp: 'PAIR<br>PLUS', ante: 'ANTE', play: 'PLAY', six: '6 CARD<br>BONUS', bonus: '' };
    this.cl = [];
    for (let i = 0; i < Host.SEATS; i++) {
      const c = { el: {}, st: {}, pay: {}, badge: h('div', 'badge'), lbl: h('div', 'lbl') };
      for (const k of kinds) {
        const el = h('div', 'spot ub tb tb-' + k, `<span>${label[k]}</span>`);
        if (k !== 'play') { el.addEventListener('click', () => this.clickBet(i, k)); el.addEventListener('contextmenu', e => { e.preventDefault(); this.rightSeat(i); }); }
        c.el[k] = el; c.st[k] = h('div', 'stack'); c.pay[k] = h('div', 'stack');
        this.spotLayer.append(el, c.st[k], c.pay[k]);
      }
      c.pay.bonus = h('div', 'stack'); this.spotLayer.appendChild(c.pay.bonus); // the Ante Bonus is paid beside the Ante
      this.cardLayer.append(c.badge, c.lbl); this.cl.push(c);
    }
    this.kinds = kinds;
    this.makeSeats(this.spotLayer); this.spotEls = this.cl.map(c => c.el.ante);
    this.dLbl = h('div', 'lbl dl'); this.cardLayer.appendChild(this.dLbl);
    S.fx = h('div', 'fx');
    S.el.append(this.sayEl, S.fx, this.hud(this.solo ? E.TCP_VARIANTS[this.variant].name : this.t.name), this.panel());
  }
  adapt(ratio) { return this.adaptSeats(ratio); }
  geo(i) {
    const L = this.L(), k = this.seatK(L), y = L.seats[i][1], x = this.seatX(L, L.seats[i][0], k), six = this.variant === 'six';
    return { x, y, k, pp: [x - (six ? 32 : 0) * k, y - 84 * k], six: [x + 32 * k, y - 84 * k], ante: [x, y - 20 * k], play: [x, y + 42 * k], cards: y - 172 * k, plate: [x, y + 76 * k] };
  }
  seatEls(i) { const c = this.cl[i]; return [...Object.values(c.el), this.plates[i]]; }
  seatXY(i) { const g = this.geo(i); return [g.x, g.y - 20 * g.k]; }
  cardXY(to, i, seat) {
    const L = this.L();
    if (to === 'dealer') return { x: L.dealer[0] + (i - 1) * L.gap, y: L.dealer[1], sc: 1 };
    const g = this.geo(seat), mine = this.seats[seat] === this.me, P = S.orient === 'P';
    const full = this.neighbours();
    return mine ? { x: g.x + (i - 1) * (full ? 30 : P ? 44 : 52) * g.k, y: g.cards - 6 * g.k, sc: (full ? 0.7 : 0.86) * g.k } : { x: g.x + (i - 1) * (P ? 30 : 42) * g.k, y: g.cards, sc: 0.68 * g.k };
  }
  relayout() {
    const L = this.L(), P = S.orient === 'P', PP = E.PP_TABLES[this.ppT].pays, six = this.variant === 'six';
    const table = ([cx, cy, w, hh], title, rows) => {
      const y0 = cy - hh / 2, x0 = cx - w / 2, fs = P ? 13 : 15; hh = Math.min(hh, 46 + rows.length * (P ? 22 : 26)); const lh = (hh - 38) / rows.length;
      return `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" rx="14" fill="none" stroke="${GOLD}" stroke-opacity=".75" stroke-width="1.2"/><rect x="${x0 + 4}" y="${y0 + 4}" width="${w - 8}" height="${hh - 8}" rx="11" fill="none" stroke="${GOLD}" stroke-opacity=".3" stroke-width=".8"/>
        <text x="${cx}" y="${y0 + 23}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${fs + 1}" letter-spacing="1.5" fill="${GOLD}">${title}</text><path d="M${cx - 40} ${y0 + 30}H${cx + 40}" stroke="${GOLD}" stroke-opacity=".5" stroke-width=".8"/>
        ${rows.map((rw, i) => `<text x="${x0 + 12}" y="${y0 + 44 + i * lh}" font-family="Barlow Condensed,sans-serif" font-size="${fs}" fill="rgba(255,248,225,.88)">${rw[0]}</text><text x="${x0 + w - 12}" y="${y0 + 44 + i * lh}" text-anchor="end" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="${fs}" fill="${GOLD}">${rw[1]}</text>`).join('')}`;
    };
    const ppRows = [['Straight Flush', PP[5] + ' to 1'], ['Three of a Kind', PP[4] + ' to 1'], ['Straight', PP[3] + ' to 1'], ['Flush', PP[2] + ' to 1'], ['Pair', PP[1] + ' to 1']];
    const abRows = [['Straight Flush', '5 to 1'], ['Three of a Kind', '4 to 1'], ['Straight', '1 to 1']];
    const SX = E.SIX_TABLES[this.sixT].pays, sixRows = [[9, 'Royal Flush'], [8, 'Straight Flush'], [7, 'Four of a Kind'], [6, 'Full House'], [5, 'Flush'], [4, 'Straight'], [3, 'Three of a Kind']].map(([c, n]) => [n, SX[c].toLocaleString() + ' to 1']);
    let outlines = ''; for (let i = 0; i < 3; i++) { const p = this.cardXY('dealer', i); outlines += `<rect x="${p.x - CW / 2 - 3}" y="${p.y - CH / 2 - 3}" width="${CW + 6}" height="${CH + 6}" rx="9" fill="none" stroke="${GOLD}" stroke-opacity=".35" stroke-width="1.5"/>`; }
    const print = `${outlines}${P ? `<text x="${L.title[0]}" y="${L.title[1]}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${L.title[2]}" fill="${GOLD}">THREE CARD POKER</text>
      <text x="${L.rule[0]}" y="${L.rule[1]}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="12.5" fill="rgba(255,248,225,.8)">Dealer plays with Queen high or better</text>` : feltSign(L.rule, ['THREE CARD', 'POKER'], ['Dealer plays with', 'Queen high or better.', 'If not, Ante wins, Play pushes'])}
      ${P && this._shift < -20 ? '' : table(L.pt1, 'PAIR PLUS', ppRows) + table(L.pt2, six ? '6 CARD BONUS' : 'ANTE BONUS', six ? sixRows : abRows)}${six ? table(L.mid, 'ANTE BONUS', abRows) : ''}`;
    this.clothHost.innerHTML = clothSVG('tcp', L, print, this.tier); this.placeFurniture(L);
    this.cl.forEach((c, i) => {
      const g = this.geo(i);
      for (const k of this.kinds) {
        const [x, y] = g[k], d = (k === 'pp' || k === 'six' ? 54 : 62) * g.k;
        Object.assign(c.el[k].style, { left: x + 'px', top: y + 'px', width: d + 'px', height: d + 'px', margin: `${-d / 2}px 0 0 ${-d / 2}px`, fontSize: Math.round((k === 'ante' || k === 'play' ? 11 : 8.5) * g.k + 1) + 'px' });
        pos(c.st[k], x, y); pos(c.pay[k], x + (k === 'pp' ? -1 : 1) * 42 * g.k, y - 4);
        c.st[k].style.transform = c.pay[k].style.transform = `scale(${0.8 * g.k})`;
      }
      pos(c.pay.bonus, g.ante[0] - 42 * g.k, g.ante[1] - 4); c.pay.bonus.style.transform = `scale(${0.8 * g.k})`;
      pos(this.plates[i], g.plate[0], g.plate[1] + (S.orient === 'P' && i % 2 ? 22 : 0)); pos(this.bubbles[i], g.x, g.cards - 60 * g.k);
      pos(c.badge, g.x, g.cards + 30 * g.k); pos(c.lbl, g.x, g.plate[1] + (S.orient === 'P' && i % 2 ? 22 : 0) + 33 + 12 * g.k); c.lbl.style.transform = 'translate(-50%,0)';
      const u = this.us[i]; if (u) u.hole.forEach((el, k) => { if (el) this.placeCard(el, 'seat', k, i); });
    });
    this.dealer.forEach((el, i) => el && this.placeCard(el, 'dealer', i));
    pos(this.dLbl, L.dealer[0] + L.gap + CW / 2 + 14, L.dealer[1] - 16); this.placeSpot();
  }
  placeCard(el, to, i, seat) { const p = this.cardXY(to, i, seat); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.transform = p.sc !== 1 ? `scale(${p.sc})` : ''; el._sc = p.sc; }
  keys() { return { c: 'clear', space: this.inRound() ? null : 'deal', enter: this.inRound() ? 'play' : 'deal', p: 'play', f: 'fold', b: 'rebet' }; }
  inThisHand() { return this.us.some(u => u && u.pid === this.me); }
  // Chips actually on the felt; the host also keeps an Ante's worth back for the Play bet.
  betCost(b) { return !b ? 0 : (b.ante || 0) + (b.pp || 0) + (b.six || 0); }
  // ---------- bets ----------
  renderBets() {
    for (let i = 0; i < Host.SEATS; i++) {
      const c = this.cl[i], u = this.us[i], b = this.bets[i];
      const v = u ? { pp: u.pp, ante: u.ante, play: u.play, six: u.six } : { pp: b ? b.pp : 0, ante: b ? b.ante : 0, play: 0, six: b ? b.six : 0 };
      const cm = u ? (u.comp || {}) : this.seats[i] === this.me ? this.comp : (this.looks[this.seats[i]] || {});
      for (const k of this.kinds) renderStack(c.st[k], v[k] || 0, cm[k]);
    }
  }
  betTarget(seat, kind) { return S.pt(this.cl[seat].el[this.cl[seat].el[kind] ? kind : 'ante']); }
  clickBet(i, k) {
    if (!this.seats[i]) { this.act('sit', { seat: i }); Snd.chip(1); return; }
    if (this.seats[i] !== this.me || !this.canBet()) return;
    const v = this.sel, b = Object.assign({ pid: this.me, ante: 0, pp: 0, six: 0 }, this.bets[i]), keep = k === 'ante' ? b.ante + v : b.ante;
    // keep enough back to Play: the host holds an Ante's worth in reserve
    const need = b.ante + (k === 'ante' ? 2 * v : v);
    if (need > this.avail() + 1e-9) { if (this.avail() < 0.5) { openBuyChips(this); return; } toast(k === 'ante' ? `An Ante of ${money(b.ante + v)} needs as much again kept back for the Play bet.` : 'Keep enough chips back for the Play bet, or buy more chips.'); return; }
    const cap = k === 'six' ? E.SIX_MAX : this.r.max;
    if (b[k] + v > cap + 1e-9) { toast(k === 'six' ? `The 6 Card Bonus is limited to ${money(E.SIX_MAX)}.` : `Table maximum is ${money(this.r.max)}.`); return; }
    if (k === 'six' && !b.ante) { toast('Put down an Ante first: the 6 Card Bonus needs one.'); return; }
    if (!this.takeDenom(v, k)) return;
    b[k] = m2(b[k] + v); this.bets[i] = b; this.updBank();
    flyStack(v, this.rackPt(), S.pt(this.cl[i].el[k]), 280).then(() => this.renderBets());
    this.act('bet', { seat: i, amount: v, kind: k }); this.controls();
  }
  addChip(i) { this.clickBet(i, 'ante'); }
  mainOf(i) { return (this.bets[i] || {}).ante || 0; }
  unitCost() { return 2; } // every Ante keeps as much again back for the Play bet
  reserveOf(i) { return this.mainOf(i); } // the Play money for the Ante already down
  lastMain() { return this.last ? this.last.ante : 0; }
  addMain(i, amt) {
    const a = this.takeAmount(amt, 'ante'); if (!a) return;
    const b = Object.assign({ pid: this.me, ante: 0, pp: 0, six: 0 }, this.bets[i]); b.ante = m2(b.ante + amt); this.bets[i] = b; this.act('bet', { seat: i, amount: amt, kind: 'ante' });
    flyStack(amt, this.rackPt(), S.pt(this.cl[i].el.ante), 280, a).then(() => this.renderBets());
  }
  mySeat() { return this.seats.indexOf(this.me); }
  advice() {
    const s = this.mySeat(), u = this.us[s]; if (!u || u.vals.length < 3 || u.vals.some(v => v == null)) return null;
    const hd = E.tcpEval(u.vals), ok = E.tcpShouldPlay(hd);
    return { act: ok ? 'play' : 'fold', why: ok ? (hd.cat ? `always play ${hd.cat === 1 ? 'a pair' : 'a ' + hd.name.toLowerCase()}` : 'Queen-6-4 or better: play') : 'below Queen-6-4: fold' };
  }
  controls() {
    if (this.dead || !this.actsEl) return;
    const seat = this.mySeat();
    if (!this.inRound()) {
      const b = this.bets[seat], tot = this.betCost(b), last = this.last, lastTot = last ? this.betCost(last) : 0;
      this.setActs([{ k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot || !!tot, key: 'B', sub: lastTot ? money(lastTot) : '' },
        ...this.quickActs(tot, lastTot),
        { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
      const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : '';
      const parts = b ? [b.ante ? 'Ante ' + money(b.ante) : '', b.pp ? 'Pair Plus ' + money(b.pp) : '', b.six ? '6 Card ' + money(b.six) : ''].filter(Boolean).join(' + ') : '';
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a seat</b>Click a seat to sit down'
        : tot ? `<b>${parts}${cd}</b>${b.ante ? `Keep ${money(b.ante)} back to Play` : 'Pair Plus on its own pays on your three cards'}`
        : `<b>Place your Ante${cd}</b>Pair Plus${this.variant === 'six' ? ' and the 6 Card Bonus are' : ' is'} optional`;
      this.tip(null); this.markRack(); return;
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me) {
      const a = this.turn.acts || {}, A = this.us[seat] ? this.us[seat].ante : 0, adv = this.advice();
      this.setActs([{ k: 'fold', label: 'Fold', cls: 'a-stand', key: 'F' }, { k: 'play', label: 'Play', sub: money(A), cls: 'a-dbl', off: !a.play, key: 'P' }]);
      this.infoEl.innerHTML = `<b>Play or fold?${this.deadline ? ` · <span id="cd">${this.secsLeft()}</span>s` : ''}</b>${settings.coach && adv ? 'Coach: ' + adv.why : `Play puts ${money(A)} more down · folding gives up the Ante`}`;
      this.tip(adv && adv.act); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.waitingInfo(); this.tip(null);
  }
  async press(k) {
    if (k === 'min' || k === 'max' || k === 'x2') return this.quick(k);
    const seat = this.mySeat();
    if (k === 'clear') { if (this.inRound()) return; this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.controls(); return; }
    if (k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) {
      if (this.inRound() || seat < 0) return;
      const L = this.last, lc = this.lastComp || {}; if (L.ante * 2 + L.pp + L.six > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet (Play needs as much again as the Ante).'); return; }
      if (L.ante) this.takeComp(lc.ante, L.ante, 'ante'); if (L.pp) this.takeComp(lc.pp, L.pp, 'pp'); if (L.six) this.takeComp(lc.six, L.six, 'six');
      this.bets[seat] = { pid: this.me, ante: L.ante, pp: L.pp, six: L.six };
      for (const kd of ['ante', 'pp', 'six']) if (L[kd]) this.act('bet', { seat, amount: L[kd], kind: kd });
      this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); if (k === 'rebet') return;
    }
    if (k === 'deal') {
      if (this.inRound()) return; const b = this.bets[seat];
      if (!this.myPending()) { toast('Place an Ante first.'); return; }
      if (b && b.ante && b.ante < this.r.min) { toast(`Table minimum: the Ante needs at least ${money(this.r.min)}.`); return; }
      if (b && !b.ante && b.pp < this.r.min) { toast(`Pair Plus on its own needs at least ${money(this.r.min)}.`); return; }
      this.act('deal'); this.setActs([]); this.infoEl.innerHTML = this.solo ? '<b>Dealing…</b>' : '<b>Ready</b>Waiting for the other players'; return;
    }
    if (this.phase === 'turn' && this.turn && this.turn.pid === this.me && this.turn.acts && this.turn.acts[k]) {
      const adv = this.advice(); stats.tcp.coachN++; if (adv && k === adv.act) stats.tcp.coachOK++; else if (settings.coach && adv) toast('Coach: ' + adv.why + '.');
      const u = this.us[this.turn.seat], cost = k === 'play' && u ? u.ante : 0;
      this.act('play', Object.assign({ act: k }, cost && !this.solo ? { chips: this.previewChips(cost) } : {})); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null);
      this.infoEl.innerHTML = k === 'fold' ? '<b>You folded</b>The dealer finishes the hand' : '<b>Play</b>Waiting for the dealer';
    }
  }
  // ---------- static render ----------
  renderAll() {
    this.renderSeats(); const R = this.snap.round;
    if (R && this.inRound()) {
      R.seats.forEach((s, i) => {
        if (!s) return; const u = this.newSeat(s); this.us[i] = u;
        s.hole.forEach((c, k) => { const el = makeCard(c, c !== null, this.backCol); el._c = c; u.hole[k] = el; u.vals[k] = c; this.cardLayer.appendChild(el); this.placeCard(el, 'seat', k, i); if (s.folded) el.classList.add('dim'); });
      });
      R.dealer.forEach((c, i) => { const el = makeCard(c, c !== null, this.backCol); this.dealer[i] = el; this.cardLayer.appendChild(el); this.placeCard(el, 'dealer', i); });
    }
    this.renderBets(); this.updBank(); this.markTurn(); this.updMyLabel();
  }
  newSeat(s) { return { pid: s.pid, ante: s.ante || 0, pp: s.pp || 0, six: s.six || 0, play: s.play || 0, folded: !!s.folded, hole: [], vals: [], ret: {} }; }
  updMyLabel() {
    const seat = this.mySeat(), u = this.us[seat];
    this.cl.forEach((c, i) => { if (i !== seat || !u) c.lbl.textContent = c.lbl.dataset.keep ? c.lbl.textContent : ''; });
    if (!u || u.vals.length < 3 || u.vals.some(v => v == null)) return;
    this.cl[seat].lbl.textContent = tcpName(E.tcpEval(u.vals));
  }
  async onGame(e) {
    const L = this.L();
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.phase = 'dealing'; this.cleanup();
        e.bets.forEach((b, i) => {
          if (b && e.seats[i] && (b.ante >= this.r.min || (!b.ante && b.pp >= this.r.min))) this.us[i] = this.newSeat({ pid: e.seats[i], ante: b.ante, pp: b.pp, six: b.six });
          if (b && e.seats[i] === this.me) { this.last = { ante: b.ante || 0, pp: b.pp || 0, six: b.six || 0 }; if (this.us[i]) this.us[i].comp = Object.assign({}, this.comp); this.lastComp = Object.assign({}, this.comp); }
          else if (b && this.us[i] && e.seats[i]) this.us[i].comp = Object.assign({}, this.roundLooks[e.seats[i]] || {});
        });
        this.comp = {};
        this.roundMine = this.us.some(u => u && u.pid === this.me) ? this.last : null;
        this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice();
        this.renderBets(); this.renderSeats(); this.updBank(); this.controls(); return;
      }
      case 'shuffle': this.shoeEl.classList.add('busy'); Snd.shuffle(); await sleep(650); this.shoeEl.classList.remove('busy'); this.setDiscard(0, 52); return;
      case 'card': {
        const el = makeCard(e.card, false, this.backCol); el._c = e.card;
        if (e.to === 'seat') { const u = this.us[e.seat]; if (!u) return; u.hole[e.i] = el; u.vals[e.i] = e.card; } else this.dealer[e.i] = el;
        this.cardLayer.appendChild(el); this.placeCard(el, e.to, e.i, e.seat);
        await flyCard(el, this.shoePt(), { up: e.card != null && !e.down, dur: e.to === 'seat' && this.seats[e.seat] !== this.me ? 260 : 340, scale: el._sc });
        if (e.to === 'seat') this.updMyLabel(); await sleep(30); return;
      }
      case 'turn': return;
      case 'play': {
        const u = this.us[e.seat]; if (!u) return; u.play = e.amount; if (u.pid === this.me) { (u.comp = u.comp || {}).play = this.takeAmount(e.amount); this.renderRack(); } else if (e.comp) (u.comp = u.comp || {}).play = e.comp;
        const pc = u.comp && u.comp.play; await flyStack(e.amount, this.ownerPt(u.pid), S.pt(this.cl[e.seat].el.play), 430, pc); renderStack(this.cl[e.seat].st.play, e.amount, pc);
        if (u.pid !== this.me) this.say(`${this.name(u.pid)} plays`, 900); await sleep(160); return;
      }
      case 'fold': {
        const u = this.us[e.seat]; if (!u) return; u.folded = true; u.hole.forEach(c => c && c.classList.add('dim')); if (u.pid === this.me) stats.tcp.fold++;
        // a folded Ante goes to the house straight away
        const c = this.cl[e.seat]; if (u.ante) { await flyStack(u.ante, S.pt(c.el.ante), this.trayPt(), 380); renderStack(c.st.ante, 0); u.anteGone = true; }
        this.say(`${u.pid === this.me ? 'You fold' : this.name(u.pid) + ' folds'}`, 900); await sleep(200); return;
      }
      case 'reveal': {
        await sleep(300);
        for (let k = 0; k < this.dealer.length; k++) { const el = this.dealer[k]; if (!el) continue; el._c = e.cards[k]; el.querySelector('.front').innerHTML = cardSVG(e.cards[k]); Snd.flip(); flipUp(el); await sleep(240); }
        this.dLbl.textContent = 'Dealer: ' + tcpName(e.ds) + (e.qual ? '' : ' · does not qualify'); this.dLbl.classList.toggle('good', !e.qual);
        this.say(e.qual ? `Dealer has ${tcpName(e.ds)}` : `Dealer has ${tcpName(e.ds)}: no Queen high, the dealer does not qualify`, 2000); await sleep(600); return;
      }
      case 'showdown': {
        const u = this.us[e.seat]; if (!u) return;
        if (e.hole) u.hole.forEach((el, k) => { if (el && !el.firstChild.classList.contains('up')) { el._c = e.hole[k]; el.querySelector('.front').innerHTML = cardSVG(e.hole[k]); flipUp(el); } });
        const c = this.cl[e.seat]; c.lbl.dataset.keep = '1';
        c.lbl.textContent = e.folded ? 'Folded' : tcpName(e.ps); c.lbl.classList.toggle('good', !e.folded && e.cmp > 0);
        if (u.pid === this.me) {
          if (e.sixBest && u.six) { const all = u.hole.concat(this.dealer); all.forEach(el => { if (!el) return; const on = e.sixBest.includes(el._c); el.classList.toggle('six', on); }); }
          if (u.ante) this.say(e.folded ? 'You folded' : !e.qual ? 'Dealer does not qualify: Ante pays, Play pushes' : e.cmp > 0 ? `You win with ${tcpName(e.ps)}` : e.cmp < 0 ? 'Dealer wins' : 'Push', 2200);
          this.myShow = e;
          const st = stats.tcp; st.hands++; st.cats[e.ps.cat]++; st.bestHand = Math.max(st.bestHand, e.ps.cat);
          if (u.ante) { if (e.folded) st.lose++; else if (!e.qual || e.cmp > 0) st.win++; else if (e.cmp < 0) st.lose++; else st.push++; if (!e.qual) st.noQual++; }
          await sleep(650);
        } else await sleep(220);
        return;
      }
      case 'settle': {
        const u = this.us[e.seat]; if (!u) return; const c = this.cl[e.seat], fast = u.pid !== this.me, profit = e.ret - e.stake, spot = e.bet === 'bonus' ? 'ante' : e.bet;
        u.ret[e.bet] = e.ret; const bc = u.comp ? u.comp[e.bet] : null, pc = bc && sameTotal(bc, e.stake) ? inKind(bc, profit) : null;
        if (u.pid === this.me) { if (e.bet === 'bonus') this.owed.push(colorUp(e.ret)); else this.payBack(bc, e.stake, e.ret); }
        if (e.result === 'win') {
          const tg = e.bet === 'bonus' ? c.pay.bonus : c.pay[e.bet];
          await flyStack(profit, this.trayPt(), S.pt(tg), fast ? 240 : 360, pc); renderStack(tg, profit, pc);
          if (u.pid === this.me) { Snd.win(); const st = stats.tcp; if (e.bet === 'pp') st.ppWon++; if (e.bet === 'six') st.sixWon++; if (e.bet === 'bonus') st.bonusWon++;
            if (e.bet === 'pp' || e.bet === 'six' || e.bet === 'bonus') floatTag(S.pt(tg), `${{ pp: 'Pair Plus', six: '6 Card Bonus', bonus: 'Ante Bonus' }[e.bet]} +${money(profit)}`, 'side'); }
        } else if (e.result === 'lose' && !(e.bet === 'ante' && u.anteGone)) { await flyStack(e.stake, S.pt(c.el[spot]), this.trayPt(), fast ? 240 : 360); renderStack(c.st[spot], 0); }
        u.net = (u.net || 0) + profit;
        if (!fast) await sleep(100);
        return;
      }
      case 'end': return this.endRound(e);
    }
  }
  async endRound(e) {
    this.us.forEach((u, i) => { if (!u) return; const c = this.cl[i], n = u.net || 0; c.badge.textContent = n > 0 ? `+${money(n)}` : n < 0 ? `−${money(-n)}` : 'Push'; c.badge.className = 'badge show ' + (n > 0 ? 'win' : n < 0 ? 'lose' : 'push'); });
    await sleep(1500);
    await Promise.all(this.us.map((u, i) => { if (!u) return null; const c = this.cl[i]; const r = Object.values(u.ret).reduce((a, b) => a + b, 0); for (const k in c.st) renderStack(c.st[k], 0); for (const k in c.pay) renderStack(c.pay[k], 0); return r > 0 ? flyStack(r, S.pt(c.el.ante), this.ownerPt(u.pid)) : null; }));
    const all = this.dealer.concat(...this.us.map(u => u ? u.hole : [])).filter(Boolean); this.setDiscard(this.disc + all.length, 52);
    await sweepCards(all, this.discPt());
    const net = e.nets[this.me];
    if (net !== undefined && this.roundMine) {
      const wag = e.wageredBy[this.me] || 0; Promos.feed(wag); if (this.myShow && !this.myShow.folded && this.roundMine.ante) Promos.tcp(this, this.myShow.ps, this.roundMine.ante);
      const st = stats.tcp; st.wagered += wag; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      const R = this.roundMine, theo = (R.ante * TCP_EDGE.ante + R.pp * TCP_EDGE.pp[this.ppT] + R.six * TCP_EDGE.six[this.sixT]) / 100; st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0);
      this.say(net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even hand', 1700);
    }
    this.cleanup(); this.myShow = null; this.record(net || 0);
  }
  cleanup() {
    this.dealer.concat(...this.us.map(u => u ? u.hole : [])).forEach(el => el && el.remove());
    this.us = Array(Host.SEATS).fill(null); this.dealer = [];
    this.cl.forEach(c => { c.badge.classList.remove('show'); c.lbl.textContent = ''; c.lbl.dataset.keep = ''; c.lbl.classList.remove('good'); for (const k in c.st) renderStack(c.st[k], 0); for (const k in c.pay) renderStack(c.pay[k], 0); });
    this.dLbl.textContent = ''; this.dLbl.classList.remove('good'); this.renderBets();
  }
  openOdds() { openModal(`${E.TCP_VARIANTS[this.variant].name}: rules & odds`, tcpOddsTabs(this.r)); }
}
// "Pair of Kings", "Queen high", "Straight to the 7": what a dealer would call the hand.
function tcpName(hd) {
  const nm = r => ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'][r];
  const pl = r => nm(r) === 'Six' ? 'Sixes' : nm(r) + 's';
  switch (hd.cat) {
    case 5: return hd.ranks[0] === 12 && hd.ranks[1] === 11 ? 'Mini royal' : 'Straight flush';
    case 4: return 'Three ' + pl(hd.ranks[0]);
    case 3: return 'Straight';
    case 2: return 'Flush';
    case 1: return 'Pair of ' + pl(hd.ranks[1]);
    default: return nm(hd.ranks[0]) + ' high';
  }
}

/* =====================================================================
   Craps: one shooter, bets that stay on the layout from roll to roll
   ===================================================================== */
const CRAPS_GAMES = [
  { v: 'std', name: 'Craps', blurb: 'Pass Line with free odds, Come bets, Place bets, the Field and hardways. Fire Bet and Bonus Craps side bets.' },
  { v: 'crapless', name: 'Crapless Craps', blurb: 'You can’t lose on the come-out: 2, 3, 11 and 12 become points. Only a 7 wins right away. No Don’t bets.' },
];
const STICK = { 2: 'Aces! Two craps two', 3: 'Ace-deuce, three craps three', 7: 'Seven!', 11: 'Yo-leven!', 12: 'Twelve craps, boxcars' };
const DIE_FACE = { 1: 'rotateX(0deg) rotateY(0deg)', 6: 'rotateX(0deg) rotateY(180deg)', 2: 'rotateX(0deg) rotateY(-90deg)', 5: 'rotateX(0deg) rotateY(90deg)', 3: 'rotateX(-90deg) rotateY(0deg)', 4: 'rotateX(90deg) rotateY(0deg)' };
function dieHTML() {
  const pip = v => ART['die-' + v] ? '' : ({ 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] })[v].map(p => `<i class="p${p}"></i>`).join('');
  return `<div class="cube">${[1, 2, 3, 4, 5, 6].map(v => `<div class="f f${v}"${ART['die-' + v] ? ` style="--fimg:url(${ART['die-' + v]})"` : ''}>${pip(v)}</div>`).join('')}</div>`;
}
// The printed layout, in table units. Each zone is a bet you can click; std and crapless differ.
function crapsGeo(P, cl) {
  const pts = E.CRAPS_POINTS[cl ? 'crapless' : 'std'], Z = {}, add = (k, x, y, w, hh, o = {}) => { Z[k] = Object.assign({ k, x, y, w, h: hh }, o); return Z[k]; };
  let H, X0, X1, boxes = [], plates, dice, say, tray, puck0, hist;
  if (!P) {
    X0 = 150; X1 = 852; const bx0 = cl ? 150 : 220, bw = (X1 - bx0) / pts.length, by = 140, bh = 140;
    if (!cl) add('dcome', 150, 140, 64, 230, { lbl: "DON’T COME", sub: 'BAR 12', vert: true });
    pts.forEach((n, i) => boxes.push({ n, x: bx0 + i * bw, y: by, w: bw, h: bh, strip: cl ? 0 : 24 }));
    add('come', bx0, 286, X1 - bx0, 84, { lbl: 'COME', big: true });
    add('field', 150, 378, 702, 92, { lbl: 'FIELD', field: true });
    add('big6', 64, 378, 80, 110, { lbl: 'BIG', num: 6, red: true }); add('big8', 64, 492, 80, 110, { lbl: 'BIG', num: 8, red: true });
    if (!cl) { add('dpass', 150, 478, 586, 44, { lbl: "DON’T PASS BAR", sub: '12 PUSHES' }); add('dpo', 742, 478, 110, 44, { lbl: 'LAY ODDS', dyn: 'dpass' }); }
    const py = cl ? 478 : 530, ph = cl ? 90 : 72; add('pass', 150, py, 702, ph, { lbl: 'PASS LINE', big: true }); add('po', 150, py + ph + 4, 702, 34, { lbl: 'PASS LINE ODDS', dyn: 'pass' });
    const fy = 652, fh = 108;
    if (!cl) { add('fire', 64, fy, 330, fh, { lbl: 'FIRE BET', fire: true }); add('small', 404, fy, 146, fh, { lbl: 'ALL SMALL', bonus: 'small' }); add('tall', 556, fy, 146, fh, { lbl: 'ALL TALL', bonus: 'tall' }); add('all', 708, fy, 144, fh, { lbl: 'MAKE ’EM ALL', bonus: 'all' }); }
    else { add('small', 64, fy, 256, fh, { lbl: 'ALL SMALL', bonus: 'small' }); add('tall', 326, fy, 256, fh, { lbl: 'ALL TALL', bonus: 'tall' }); add('all', 588, fy, 264, fh, { lbl: 'MAKE ’EM ALL', bonus: 'all' }); }
    const X = 884, W = 338, py0 = 166;
    add('h6', X, py0, 166, 92, { hard: 6 }); add('h10', X + 172, py0, 166, 92, { hard: 10 }); add('h8', X, py0 + 98, 166, 92, { hard: 8 }); add('h4', X + 172, py0 + 98, 166, 92, { hard: 4 });
    add('any7', X, py0 + 198, W, 50, { lbl: 'ANY SEVEN', sub: '4 TO 1', red: true });
    [2, 3, 11, 12].forEach((n, i) => add('r' + n, X + i * 86, py0 + 256, 80, 80, { one: n }));
    add('anyc', X, py0 + 344, W, 50, { lbl: 'ANY CRAPS', sub: '7 TO 1', red: true });
    hist = [X, py0 + 402, W, 192]; H = 975; plates = [1110, 880, 640, 400, 170].map(x => [x, 800]); dice = [520, 104]; say = [501, 330]; tray = [1053, 98, 300]; puck0 = cl ? [107, 210] : [182, 175];
  } else {
    X0 = 20; X1 = 580; let y = 114; const W = 560;
    if (!cl) { add('dcome', 20, y, W, 26, { lbl: "DON’T COME BAR 12" }); y += 30; }
    const rows = pts.length > 6 ? 2 : 1, per = Math.ceil(pts.length / rows), bw = W / per, bh = rows === 2 ? 86 : 104;
    pts.forEach((n, i) => boxes.push({ n, x: 20 + (i % per) * bw, y: y + Math.floor(i / per) * (bh + 4), w: bw, h: bh, strip: cl ? 0 : 20 }));
    y += rows * (bh + 4) + 2;
    add('come', 20, y, W, 52, { lbl: 'COME', big: true }); y += 58;
    add('field', 20, y, W, 68, { lbl: 'FIELD', field: true }); y += 74;
    if (!cl) { add('dpass', 20, y, 440, 36, { lbl: "DON’T PASS BAR", sub: '12 PUSHES' }); add('dpo', 466, y, 114, 36, { lbl: 'LAY ODDS', dyn: 'dpass' }); y += 42; }
    add('pass', 20, y, W, 54, { lbl: 'PASS LINE', big: true }); y += 58; add('po', 20, y, W, 30, { lbl: 'PASS LINE ODDS', dyn: 'pass' }); y += 36;
    add('big6', 20, y, 88, 64, { lbl: 'BIG', num: 6, red: true }); add('big8', 114, y, 88, 64, { lbl: 'BIG', num: 8, red: true });
    if (!cl) add('fire', 208, y, 372, 64, { lbl: 'FIRE BET', fire: true }); y += 70;
    add('small', 20, y, 182, 62, { lbl: 'ALL SMALL', bonus: 'small' }); add('tall', 208, y, 182, 62, { lbl: 'ALL TALL', bonus: 'tall' }); add('all', 396, y, 184, 62, { lbl: 'MAKE ’EM ALL', bonus: 'all' }); y += 72;
    [4, 6, 8, 10].forEach((n, i) => add('h' + n, 20 + i * 142, y, 136, 64, { hard: n })); y += 70;
    add('any7', 20, y, 277, 38, { lbl: 'ANY SEVEN', sub: '4 TO 1', red: true }); add('anyc', 303, y, 277, 38, { lbl: 'ANY CRAPS', sub: '7 TO 1', red: true }); y += 44;
    [2, 3, 11, 12].forEach((n, i) => add('r' + n, 20 + i * 142, y, 136, 56, { one: n })); y += 64;
    hist = [14, 66, 250, 44]; H = Math.max(1300, y + 330); plates = [520, 410, 300, 190, 80].map((x, i) => [x, y + 6 + (i % 2) * 30]); dice = [345, 90]; say = [300, 420]; tray = [492, 88, 156]; puck0 = cl ? [40, 100] : [46, 126];
  }
  for (const b of boxes) {
    add('p' + b.n, b.x, b.y + b.strip, b.w, b.h - b.strip, { box: b });
    if (b.strip) add('dx' + b.n, b.x, b.y, b.w, b.strip, { lbl: 'LAY', dyn: 'd' + b.n, strip: true });
    add('cx' + b.n, b.x + b.w * 0.12, b.y + b.strip + 4, b.w * 0.76, (b.h - b.strip) * 0.38, { lbl: 'ODDS', dyn: 'c' + b.n, pill: true });
  }
  // where each kind of bet's chips sit inside its zone, for seat i (players' chips are spread out so you can tell them apart)
  const anchor = (k, i) => {
    const off = (i - 2), m = /^(p|c|cx|d|dx)(\d+)$/.exec(k);
    if (m) { const b = boxes.find(x => x.n === +m[2]), sx = b.w * (P ? 0.16 : 0.15), cx = b.x + b.w / 2 + off * sx;
      if (m[1] === 'p') return [cx, b.y + b.h - (P ? 20 : 26)];
      if (m[1] === 'c') return [cx, b.y + b.strip + (b.h - b.strip) * 0.42];
      if (m[1] === 'cx') return [cx + 5, b.y + b.strip + (b.h - b.strip) * 0.42 - 9];
      if (m[1] === 'd') return [cx, b.y + (b.strip || 20) / 2 + 2];
      return [cx + 5, b.y + (b.strip || 20) / 2 - 6]; }
    if (k === 'po') { const z = Z.po; return [z.x + z.w * (P ? 0.8 : 0.78) + off * (P ? 16 : 26), z.y + z.h / 2]; }
    if (k === 'dpo') { const z = Z.dpo; return [z.x + z.w / 2 + off * 14, z.y + z.h / 2]; }
    const z = Z[k]; if (!z) return null;
    const spread = z.w > 300 ? 34 : z.w > 140 ? 22 : 12;
    if (z.fire) return [z.x + z.w * 0.86 + off * 8, z.y + z.h * 0.5];
    if (z.hard || z.one) return [z.x + z.w / 2 + off * spread, z.y + z.h * 0.62];
    return [z.x + z.w / 2 + off * spread + (z.big ? z.w * 0.16 : 0), z.y + z.h / 2];
  };
  return { P, cl, pts, Z, boxes, H, W: P ? 600 : 1280, X0, X1, plates, dice, say, tray, puck0, hist, anchor };
}
class CrapsView extends TableView {
  betLines() {
    const i = this.mySeat(); if (i < 0) return []; const L = Object.assign({}, this.dlay[i] || {}), p = this.roundBets ? null : this.bets[i];
    if (p) for (const k in p) L[k] = m2((L[k] || 0) + p[k]);
    return Object.entries(L).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).map(([k, v]) => [E.crapsName ? E.crapsName(k) : k, v, ['fire', 'small', 'tall', 'all'].includes(k) ? 'side' : '']);
  }
  constructor(conn, snap) {
    super(conn, snap); this.game = 'craps'; this.hist = []; this.history = (snap.history || []).slice();
    this.cs = snap.craps || { lay: {}, point: null, made: [], bonusHit: [], fireOpen: true, bonusFresh: true, shooter: -1, rolls: 0, shooterRolls: 0 };
    this.dlay = this.copyLay(this.cs.lay); this.layComp = {}; this.results = []; this.moves = []; this.dice = [1, 1];
    const g = { L: crapsGeo(false, this.cl), P: crapsGeo(true, this.cl) };
    this.LAY = { L: { W: 1280, H: g.L.H, g: g.L }, P: { W: 600, H: g.P.H, g: g.P } };
    // a quiet copy of the rules engine, to check a bet before it is sent (the host checks it again)
    this.sim = new E.Craps(this.r);
  }
  get cl() { return this.r.variant === 'crapless'; }
  get G() { return this.L().g; }
  copyLay(l) { const o = {}; for (const i in l) o[i] = Object.assign({}, l[i]); return o; }
  betCost(b) { return !b ? 0 : Object.values(b).reduce((s, v) => s + v, 0); }
  inThisHand() { return false; }
  keys() { const k = this.isShooter() || this.solo ? 'roll' : 'ready'; return { space: k, enter: k, c: 'clear', u: 'undo', backspace: 'undo', o: 'odds' }; }
  mySeat() { return this.seats.indexOf(this.me); }
  myLay() { return this.dlay[this.mySeat()] || {}; }
  // Bets that can't come down (a Pass or Come bet with a point, Fire and Bonus bets) are lost if you walk away, so ask twice.
  contractTotal() { const L = this.myLay(); let t = 0; for (const k in L) if (!this.sim.removable.call({ point: this.cs.point }, k)) t += L[k]; return m2(t); }
  leave() {
    const c = this.contractTotal();
    if (c > 0 && !(this.leaveAsk && Date.now() - this.leaveAsk < 6000)) { this.leaveAsk = Date.now(); toast(`${money(c)} of your bets can’t come down until they’re decided (Pass or Come with a point, Fire or Bonus bets). Leave again to give them up, or keep rolling.`); return; }
    this.leaveAsk = 0; super.leave();
  }
  // Bets that stay on the layout between rolls are still yours if the table goes away, so they count in the escrow.
  trackEscrow() { if (!this.inRound()) setEscrow(m2(this.myChips() + this.betCost(this.myLay())), this.where()); }
  build() {
    const nm = E.CRAPS_VARIANTS[this.cl ? 'crapless' : 'std'].name;
    document.title = (this.solo ? nm : this.t.name) + ' · Altitude Casino';
    this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none';
    this.trayEl = h('div', 'tray'); this.trayEl.innerHTML = ['#f3f1ea', '#c41f2f', '#c41f2f', '#1e8a3d', '#1e8a3d', '#1e8a3d', '#1b1b1d', '#1b1b1d', '#6b2d8f', '#e7b622'].map(c => `<i style="--c:${c}"></i>`).join('');
    this.layHost = h('div', 'layer rlay'); this.sayEl = h('div', 'say rsay');
    this.histEl = h('div', 'crhist'); this.puck = h('div', 'puck off', '<b>OFF</b>');
    this.diceEl = [h('div', 'die3', dieHTML()), h('div', 'die3', dieHTML())];
    S.el.append(this.clothHost, this.trayEl, this.layHost, this.histEl, this.puck, ...this.diceEl);
    const pl = h('div', 'layer'); pl.style.pointerEvents = 'none'; S.el.appendChild(pl); this.makeSeats(pl); this.plates.forEach(p => p.style.pointerEvents = 'auto');
    this.shooterEl = h('div', 'shootmark', '<b>SHOOTER</b>'); pl.appendChild(this.shooterEl);
    S.fx = h('div', 'fx'); S.el.append(this.sayEl, S.fx, this.hud(this.solo ? nm : this.t.name), this.panel());
    layTaps(this.layHost, (el, touch) => { const z = el.closest('[data-k]'); if (z) { if (touch) this.infoHover = z.dataset.k; this.place(z.dataset.k); } }, el => this.layBack(el));
    this.layHost.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const z = e.target.closest('[data-k]'); const k = z ? z.dataset.k : null; if (k !== this.infoHover) { this.infoHover = k; if (this.canBet()) this.controls(); } });
    this.layHost.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; this.infoHover = null; if (this.canBet()) this.controls(); });
  }
  seatEls(i) { return [this.plates[i]]; }
  seatXY(i) { return this.G.plates[i]; }
  placeSpot() {}
  relayout() {
    const G = this.G, L = this.L(), P = G.P, cl = this.cl, Z = G.Z, r = this.r;
    const [fx0, fy0, fx1, fy1] = P ? [12, 64, 588, L.H - 24] : [26, 74, 1254, 866];
    const rr = P ? 34 : 62, RP = o => `M${fx0 - o + rr} ${fy0 - o}H${fx1 + o - rr}A${rr + o} ${rr + o} 0 0 1 ${fx1 + o} ${fy0 - o + rr}V${fy1 + o - rr}A${rr + o} ${rr + o} 0 0 1 ${fx1 + o - rr} ${fy1 + o}H${fx0 - o + rr}A${rr + o} ${rr + o} 0 0 1 ${fx0 - o} ${fy1 + o - rr}V${fy0 - o + rr}A${rr + o} ${rr + o} 0 0 1 ${fx0 - o + rr} ${fy0 - o}Z`;
    const T = (x, y, t, fs, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.a || 'middle'}" font-family="${o.f || 'Cinzel,serif'}" font-weight="${o.w || 700}" font-size="${fs}" fill="${o.c || '#fff6df'}" letter-spacing="${o.ls == null ? 2 : o.ls}"${o.tr ? ` transform="${o.tr}"` : ''}>${t}</text>`;
    const face = (v, x, y, s) => ART['die-' + v] ? `<image href="${ART['die-' + v]}" x="${x}" y="${y}" width="${s}" height="${s}"/>` : `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.18}" fill="#c8102e"/>${T(x + s / 2, y + s * 0.72, v, s * 0.62, { f: 'Barlow', ls: 0 })}`;
    const edges = E.crapsEdges(r);
    let print = '', zones = '';
    for (const k in Z) {
      const z = Z[k]; if (z.box || z.pill || z.strip) continue;
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2, fs = P ? 0.8 : 1;
      let inner = '';
      if (z.field) {
        const nums = [2, 3, 4, 9, 10, 11, 12], sp = (z.w - 40) / nums.length;
        inner = T(cx, z.y + 24 * fs, 'FIELD', 22 * fs, { c: '#ffe08a', ls: 6 }) + nums.map((n, i) => { const x = z.x + 20 + sp * (i + 0.5), y = z.y + z.h * 0.66;
          return (n === 2 || n === 12 ? `<circle cx="${x}" cy="${y - 8 * fs}" r="${17 * fs}" fill="none" stroke="#ffe08a" stroke-width="1.6"/>` + T(x, y + 22 * fs, n === 2 ? 'DOUBLE' : 'TRIPLE', 8.5 * fs, { f: 'Barlow Condensed', c: '#ffe08a', ls: 1 }) : '') + T(x, y, n, 24 * fs, { f: 'Cinzel', c: '#fff6df' }); }).join('');
      } else if (z.hard) {
        const hv = z.hard / 2; inner = face(hv, cx - (P ? 30 : 34), z.y + 10, P ? 28 : 32) + face(hv, cx + (P ? 2 : 2), z.y + 10, P ? 28 : 32) + T(cx, z.y + z.h - 12, `HARD ${z.hard} · ${E.HARD_PAYS[z.hard]} TO 1`, 11 * fs + 1, { f: 'Barlow Condensed', c: '#ffe08a', ls: 1 });
      } else if (z.one) {
        const a = { 2: [1, 1], 3: [1, 2], 11: [5, 6], 12: [6, 6] }[z.one], s = P ? 22 : 24;
        inner = face(a[0], cx - s - 1, z.y + 8, s) + face(a[1], cx + 1, z.y + 8, s) + T(cx, z.y + z.h - 10, `${E.PROP_PAYS['r' + z.one]} TO 1`, 11 * fs + 1, { f: 'Barlow Condensed', c: '#ffe08a', ls: 1 });
      } else if (z.fire) {
        inner = T(z.x + 16, z.y + 26 * fs, 'FIRE BET', 18 * fs, { a: 'start', c: '#ffb347', ls: 3 }) + T(z.x + z.w - 14, z.y + 26 * fs, `UP TO $${E.FIRE_MAX}`, 10 * fs + 1, { a: 'end', f: 'Barlow Condensed', c: '#ffe08a', ls: 1 })
          + T(z.x + 16, z.y + z.h - 12 * fs, '4 POINTS 24 · 5 POINTS 249 · 6 POINTS 999 TO 1', 10.5 * fs + 1, { a: 'start', f: 'Barlow Condensed', c: '#fff3c4', ls: 1 })
          + `<g class="firelamps">${[4, 5, 6, 8, 9, 10].map((n, i) => `<g data-fire="${n}"><circle cx="${z.x + 30 + i * (P ? 40 : 34)}" cy="${z.y + z.h * 0.55}" r="${P ? 13 : 12}" fill="rgba(0,0,0,.35)" stroke="#ffb347" stroke-opacity=".6"/>${T(z.x + 30 + i * (P ? 40 : 34), z.y + z.h * 0.55 + 5, n, 13, { f: 'Barlow Condensed', c: '#ffcf8a', ls: 0 })}</g>`).join('')}</g>`;
      } else if (z.bonus) {
        const nums = E.BONUS_NUMS[z.bonus], sp = Math.min(z.w / (nums.length + 1), 26);
        inner = T(cx, z.y + 22 * fs, z.lbl, 13 * fs + 1, { c: '#ffe08a', ls: 2 }) + T(cx, z.y + 38 * fs + 2, `${E.BONUS_PAYS[z.bonus]} TO 1`, 10 * fs + 1, { f: 'Barlow Condensed', c: '#fff3c4', ls: 1 })
          + `<g class="bonuslamps">${nums.map((n, i) => `<g data-bn="${n}">${T(cx + (i - (nums.length - 1) / 2) * sp, z.y + z.h - 12, n, 12, { f: 'Barlow Condensed', c: 'rgba(255,248,225,.45)', ls: 0 })}</g>`).join('')}</g>`;
      } else if (z.num) {
        inner = T(cx, cy - 14, 'BIG', 14 * fs + 2, { c: '#ffd0d0' }) + T(cx, cy + 22, z.num, 40 * fs, { c: '#e8343e' });
      } else if (z.vert) {
        inner = T(0, 0, `${z.lbl} ${z.sub}`, 15, { c: '#fff6df', ls: 3, tr: `translate(${cx + 6} ${cy}) rotate(-90)` });
      } else {
        if (k === 'po') z.lbl = `PASS LINE ODDS · ${r.odds === 3 ? '3-4-5×' : r.odds + '×'}`;
        inner = T(cx - (z.big ? z.w * 0.12 : z.k === 'po' ? z.w * 0.1 : 0), cy + (z.sub && !z.big ? -1 : 9 * fs) + (z.big ? 0 : 3), z.lbl, (z.big ? 30 : z.dyn ? 12 : 15) * fs + (z.big ? 0 : 2), { c: z.red ? '#ffd0d0' : z.dyn ? '#ffe08a' : '#fff6df', ls: z.big ? 8 : 3 })
          + (z.sub ? T(cx + (z.big ? 0 : 0), cy + 15 * fs + 4, z.sub, 10 * fs + 1, { f: 'Barlow Condensed', c: '#ffe08a', ls: 2 }) : '');
      }
      const fill = z.red ? '#a8111c' : z.fire ? '#6b1c06' : z.bonus ? '#123c6b' : z.k === 'pass' || z.k === 'come' ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)';
      zones += `<g class="cz${z.dyn ? ' dyn' : ''}" data-k="${k}"><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="${z.big || z.field ? 10 : 6}" fill="${fill}" fill-opacity="${z.red || z.fire || z.bonus ? .5 : 1}" stroke="rgba(255,250,235,.85)" stroke-width="1.6"/>${inner}</g>`;
    }
    for (const b of G.boxes) {
      const cx = b.x + b.w / 2, lbl = { 6: 'SIX', 9: 'NINE' }[b.n], pay = E.PLACE_PAYS[b.n], fs = P ? (b.w < 70 ? 0.62 : 0.8) : (b.w < 80 ? 0.72 : 1);
      zones += `<g class="cz box" data-k="p${b.n}" data-n="${b.n}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="rgba(0,0,0,.1)" stroke="rgba(255,250,235,.85)" stroke-width="1.6"/>
        ${T(cx, b.y + b.strip + (b.h - b.strip) * 0.6, lbl && !P ? lbl : b.n, (lbl && !P ? 30 : 40) * fs, { c: '#fff6df', ls: lbl ? 1 : 0 })}
        ${T(cx, b.y + b.h - 8, `PLACE ${pay[0]} TO ${pay[1]}`, 9 * fs + 1.5, { f: 'Barlow Condensed', c: '#ffe08a', ls: 1 })}</g>`;
      if (b.strip) zones += `<g class="cz dyn strip" data-k="dx${b.n}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.strip}" fill="rgba(0,0,0,.22)" stroke="rgba(255,250,235,.5)" stroke-width="1"/>${T(cx, b.y + b.strip / 2 + 4, 'DON’T COME', 8.5 * fs + 1, { f: 'Barlow Condensed', c: 'rgba(255,248,225,.6)', ls: 1 })}</g>`;
      const z = G.Z['cx' + b.n]; zones += `<g class="cz dyn pill" data-k="cx${b.n}"><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="${z.h / 2}" fill="rgba(255,224,138,.08)" stroke="#ffe08a" stroke-dasharray="4 3" stroke-width="1.2"/>${T(z.x + z.w / 2, z.y + z.h / 2 + 4, 'ODDS', 10 * fs + 1, { f: 'Barlow Condensed', c: '#ffe08a', ls: 2 })}</g>`;
    }
    print = P ? '' : T(1053, 156, 'PROPOSITION BETS', 13, { c: GOLD, ls: 3 });
    this.clothHost.innerHTML = `<svg class="cloth" viewBox="0 0 ${L.W} ${L.H}" aria-hidden="true">${tierCloth('craps', this.tier, o => RP(o * 0.75))}${print}</svg>`;
    this.layHost.innerHTML = `<svg viewBox="0 0 ${L.W} ${L.H}" class="rsvg csvg">${zones}<g class="chips"></g></svg>`;
    this.zoneEls = {}; this.layHost.querySelectorAll('.cz').forEach(g => { this.zoneEls[g.dataset.k] = g; });
    this.chipsG = this.layHost.querySelector('.chips');
    pos(this.trayEl, G.tray[0] - G.tray[2] / 2, G.tray[1]); this.trayEl.style.width = G.tray[2] + 'px'; pos(this.sayEl, G.say[0], G.say[1]);
    const [hx, hy, hw, hh] = G.hist; Object.assign(this.histEl.style, { left: hx + 'px', top: hy + 'px', width: hw + 'px', height: hh + 'px' }); this.histEl.classList.toggle('strip', P);
    this.plates[0].parentElement.classList.add('snug'); this.plates.forEach((p, i) => { pos(p, G.plates[i][0], G.plates[i][1]); p.classList.toggle('mini', P); });
    this.diceEl.forEach((d, i) => { if (!d._thrown) pos(d, G.dice[0] + (i - 0.5) * 56, G.dice[1]); });
    this.renderState(); this.renderBets(); this.renderHist();
  }
  // ---------- table state: puck, shooter, Fire and Bonus progress, which bets are open ----------
  renderState() {
    const cs = this.cs, G = this.G;
    const b = cs.point != null ? G.boxes.find(x => x.n === cs.point) : null;
    if (b) { pos(this.puck, b.x + b.w / 2, b.y + (b.strip || 0) + 2); this.puck.className = 'puck on' + (ART['puck-on'] ? ' has-art' : ''); this.puck.innerHTML = '<b>ON</b>'; }
    else { pos(this.puck, G.puck0[0], G.puck0[1]); this.puck.className = 'puck off' + (ART['puck-off'] ? ' has-art' : ''); this.puck.innerHTML = '<b>OFF</b>'; }
    for (const k in this.zoneEls) this.zoneEls[k].classList.toggle('lit', false);
    if (b) this.zoneEls['p' + b.n] && this.zoneEls['p' + b.n].classList.add('point');
    G.boxes.forEach(x => { const z = this.zoneEls['p' + x.n]; if (z) z.classList.toggle('point', x.n === cs.point); });
    this.layHost.querySelectorAll('[data-fire]').forEach(g => g.classList.toggle('on', (cs.made || []).includes(+g.dataset.fire)));
    this.layHost.querySelectorAll('[data-bn]').forEach(g => g.classList.toggle('on', (cs.bonusHit || []).includes(+g.dataset.bn)));
    const sh = cs.shooter; const sp = sh >= 0 && this.plates[sh]; this.shooterEl.classList.toggle('hid', !sp || !this.seats[sh]);
    if (sp && this.seats[sh]) { const [x, y] = G.plates[sh]; pos(this.shooterEl, x, y - 22); }
    // which bets can go down right now
    const L = this.myLay(), pend = this.bets[this.mySeat()] || {}, have = k => (L[k] || 0) + (pend[k] || 0) > 0;
    for (const k in this.zoneEls) {
      const z = G.Z[k], el = this.zoneEls[k]; if (!z) continue;
      if (z.dyn) el.classList.toggle('avail', have(z.dyn) && cs.point != null || (z.dyn === 'pass' || z.dyn === 'dpass') && have(z.dyn) && cs.point != null);
      el.classList.toggle('closed', !this.openFor(k));
    }
  }
  openFor(k) {
    const cs = this.cs, P = cs.point;
    if (k === 'pass' || k === 'dpass') return P == null;
    if (k === 'come' || k === 'dcome') return P != null;
    if (k === 'fire') return cs.fireOpen; if (['small', 'tall', 'all'].includes(k)) return cs.bonusFresh && P == null;
    return true;
  }
  syncSim() { const s = this.sim; s.point = this.cs.point; s.fireOpen = this.cs.fireOpen; s.bonusFresh = this.cs.bonusFresh; s.lay = { [this.me]: Object.assign({}, this.myLay()) }; return s; }
  // ---------- betting ----------
  canBet() { return !this.inRound() && this.seats.includes(this.me); }
  isShooter() { return this.cs.shooter >= 0 && this.seats[this.cs.shooter] === this.me; }
  place(key, amount) {
    const seat = this.mySeat(); if (seat < 0) { toast('Click a seat to join the table first.'); return; } if (!this.canBet()) return;
    const v = amount || this.sel, pend = Object.assign({}, this.bets[seat]), H = Object.assign({}, this.myLay()); for (const k in pend) H[k] = m2((H[k] || 0) + pend[k]);
    if (v > this.avail() + 1e-9) { toast('Not enough chips. Buy chips with cash, or pick a smaller chip.'); return; }
    const err = this.syncSim().betError(this.me, key, m2((H[key] || 0) + v), H, true); if (err) { toast(err); return; }
    if (!(amount ? this.takeAmount(v, 'k:' + key) : this.takeDenom(v, 'k:' + key))) return;
    pend[key] = m2((pend[key] || 0) + v); this.bets[seat] = pend; this.hist.push([key, v]); this.updBank();
    const a = this.G.anchor(key, 2); if (a) flyStack(v, this.rackPt(), { x: a[0], y: a[1] }, 260).then(() => this.renderBets());
    if (settings.coach) this.coachBet(key);
    this.act('bet', { seat, key, amount: v }); this.renderState(); this.controls();
  }
  coachBet(key) {
    const e = E.crapsEdges(this.r), k = key.replace(/\d+$/, n => n), ed = e[key];
    if (ed > 5 && !this.warned) { this.warned = true; toast(`Coach: ${E.crapsName(key)} is one of the costly bets. Pass Line with odds is the best bet on the table.`); }
  }
  takeBack(key) {
    const seat = this.mySeat(); if (seat < 0 || !this.canBet()) return;
    const pend = Object.assign({}, this.bets[seat]);
    if (pend[key]) { // chips put down since the last roll just come back
      const amt = pend[key]; delete pend[key]; this.bets[seat] = Object.keys(pend).length ? pend : null; this.act('unbet', { seat, key, amount: amt });
      const rc = this.comp['k:' + key]; if (rc) { this.owed.push(rc); delete this.comp['k:' + key]; }
      const a = this.G.anchor(key, 2); flyStack(amt, { x: a[0], y: a[1] }, this.rackPt(), 240); this.renderBets(); this.reconcile(); Snd.chip(1); this.renderState(); this.controls(); return;
    }
    const L = this.myLay(); if (!L[key]) return;
    if (!this.sim.removable.call({ point: this.cs.point }, key)) { toast(`${E.crapsName(key)} is a contract bet: it stays until it’s decided.`); return; }
    this.act('take', { key });
  }
  // Take the most free odds the table allows behind every line and come bet that has a point.
  maxOdds() {
    const seat = this.mySeat(), L = Object.assign({}, this.myLay()), pend = this.bets[seat] || {}; for (const k in pend) L[k] = m2((L[k] || 0) + pend[k]);
    const P = this.cs.point, r = this.r, list = [];
    const room = (base, n, lay) => E.halfDown(base * E.oddsMult(r, n) * (lay ? 6 / E.WAYS[n] : 1));
    if (P != null && L.pass) list.push(['po', room(L.pass, P) - (L.po || 0)]);
    if (P != null && L.dpass) list.push(['dpo', room(L.dpass, P, true) - (L.dpo || 0)]);
    for (const k in L) { const m = /^(c|d)(\d+)$/.exec(k); if (m) list.push([(m[1] === 'c' ? 'cx' : 'dx') + m[2], room(L[k], +m[2], m[1] === 'd') - (L[(m[1] === 'c' ? 'cx' : 'dx') + m[2]] || 0)]); }
    const todo = list.map(([k, a]) => [k, Math.floor(a)]).filter(([, a]) => a >= 1);
    if (!todo.length) { toast(P == null && !Object.keys(L).some(k => /^c\d/.test(k)) ? 'Odds go behind a Pass Line or Come bet once it has a point.' : 'Your odds are already at the table maximum.'); return; }
    let any = false; for (const [k, a] of todo) { const amt = Math.min(a, Math.floor(this.avail())); if (amt >= 1) { this.place(k, amt); any = true; } }
    if (!any) toast('Not enough chips for odds.');
  }
  problems(b) {
    if (!b) return []; const out = [], s = this.syncSim(), H = Object.assign({}, this.myLay());
    for (const k in b) { const t = m2((H[k] || 0) + b[k]), e = s.betError(this.me, k, t, Object.assign(H, { [k]: t })); if (e) out.push(e.replace(/\.$/, '')); }
    return out;
  }
  async press(k) {
    const seat = this.mySeat();
    if (k === 'clear') { if (!this.canBet()) return; this.act('clear'); if (seat >= 0) this.bets[seat] = null; this.hist = []; this.owed.push(...Object.values(this.comp)); this.comp = {}; this.renderBets(); this.reconcile(); Snd.chip(2); this.renderState(); this.controls(); return; }
    if (k === 'undo') { if (!this.canBet()) return; let h0; while ((h0 = this.hist.pop())) { const b = this.bets[seat]; if (b && b[h0[0]]) { this.takeBack(h0[0]); return; } } return; }
    if (k === 'odds') { if (this.canBet()) this.maxOdds(); return; }
    if (k === 'ready') { if (!this.canBet()) return; const pr = this.problems(this.bets[seat]); if (pr.length) { toast('Table rule: ' + pr[0] + '.'); return; } this.act('deal'); return; }
    if (k === 'roll') {
      if (!this.canBet()) return;
      const pend = this.bets[seat]; const pr = this.problems(pend); if (pr.length) { toast('Table rule: ' + pr[0] + '.'); return; }
      if (!this.betCost(pend) && !Object.values(this.dlay).some(l => this.betCost(l))) { toast('Place a bet first: the Pass Line is the place to start.'); return; }
      if (!this.isShooter()) { const sp = this.seats[this.cs.shooter]; toast(`${sp ? this.name(sp) : 'The shooter'} has the dice.`); return; }
      this.act('deal'); this.setActs([]); this.infoEl.innerHTML = '<b>Dice are out</b>'; return;
    }
  }
  controls() {
    if (this.dead || !this.actsEl) return;
    const seat = this.mySeat();
    if (this.canBet()) {
      const b = this.bets[seat], tot = this.betCost(b), onLay = this.betCost(this.myLay()), pr = this.problems(b), sh = this.isShooter();
      const shooterName = this.cs.shooter >= 0 && this.seats[this.cs.shooter] ? this.name(this.seats[this.cs.shooter]) : '';
      this.setActs([{ k: 'undo', label: 'Undo', cls: 'a-clear', off: !tot, key: 'U' }, { k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' },
        { k: 'odds', label: 'Max odds', cls: 'a-clear', key: 'O', off: !Object.keys(this.myLay()).concat(Object.keys(b || {})).some(x => x === 'pass' || x === 'dpass' || /^[cd]\d/.test(x)) || (this.cs.point == null && !Object.keys(this.myLay()).some(x => /^[cd]\d/.test(x))) },
        ...(this.solo ? [{ k: 'roll', label: 'Roll', cls: 'a-deal', key: 'Space' }] : (() => { const rd = this.iAmReady(), wait = this.waitNames().filter(n => n !== this.name(this.me));
          return [sh ? { k: 'roll', label: rd ? 'Rolling…' : 'Roll', cls: 'a-deal', key: 'Space', off: rd, sub: rd && wait.length ? 'waiting for ' + wait.join(', ') : '' }
            : { k: 'ready', label: rd ? 'Ready ✓' : 'Ready', cls: 'a-deal', key: 'Space', off: rd, sub: rd ? (wait.length ? 'waiting for ' + wait.join(', ') : '') : 'for the next roll' }]; })())]);
      const cd = this.phase === 'betting' && this.deadline ? ` · rolling in <span id="cd">${this.secsLeft()}</span>s` : '';
      const hk = this.infoHover, ed = hk ? E.crapsEdges(this.r)[hk] : null, pays = hk ? E.crapsPays(hk, this.r) : 0;
      const hint = hk ? `${E.crapsName(hk)}${pays ? ` pays ${payStr(pays)}` : ''}${hk.startsWith('h') ? ' · loses on a 7 or the easy way' : ''}${this.openFor(hk) ? '' : ' · not open now'}` : '';
      const phase = this.cs.point == null ? 'Come-out roll' : `The point is ${this.cs.point}`;
      this.infoEl.innerHTML = seat < 0 ? '<b>Take a place</b>Click a seat to join the table'
        : `<b>${phase}${tot ? ` · new bets ${money(tot)}` : ''}${onLay ? ` · on the layout ${money(onLay)}` : ''}${cd}</b>${pr.length ? `<span class="warn">Table rule: ${pr[0]}</span>` : hint || (sh ? 'Your roll' : `${esc(shooterName)} has the dice`) + ` · ${COARSE ? 'hold' : 'right-click'} a bet to take it down`}`;
      this.tip(this.cs.point == null && !onLay && !tot ? null : null); this.markRack(); return;
    }
    this.setActs([]); this.infoEl.innerHTML = this.inRound() ? '<b>Dice are rolling</b>No more bets' : this.waitingInfo(); this.tip(null); this.markRack();
  }
  // ---------- drawing ----------
  renderBets() {
    if (!this.chipsG) return; let s = '';
    const mine = this.mySeat(), G = this.G, P = G.P;
    for (let i = 0; i < Host.SEATS; i++) {
      const L = Object.assign({}, this.dlay[i]), pend = this.roundBets ? null : this.bets[i];
      if (pend) for (const k in pend) L[k] = m2((L[k] || 0) + pend[k]);
      const p = this.players.get(this.seats[i]), ring = i === mine ? null : AV_COLORS[(p && p.avatar && p.avatar.c) | 0];
      for (const k in L) { if (!L[k]) continue; const a = G.anchor(k, i); if (!a) continue; const cm = i === mine ? this.compOf(k) : this.layLook(this.seats[i])[k] || null;
        s += `<g data-bet="${i}:${k}">${layChip(a[0], a[1], L[k], ring, P ? 0.82 : /^(c|cx|d|dx|p)\d/.test(k) ? 0.92 : 1.05, cm)}</g>`; }
    }
    this.chipsG.innerHTML = s;
  }
  lookNow() { const o = {}; const ks = new Set(Object.keys(this.layComp || {}).concat(Object.keys(this.comp).map(id => id.slice(2)))); for (const k of ks) { const c = this.compOf(k); if (c) o['k:' + k] = c; } return o; }
  compOf(k) { const a = this.layComp[k], b = this.roundBets ? null : this.comp['k:' + k]; return a && b ? mergeChips(a, b) : a || b || null; }
  renderHist() {
    const H = this.history.slice(-40), cs = this.cs, P = this.G.P;
    const roll = x => `<span class="hr${x.t === 7 ? ' seven' : ''}${x.d && x.d[0] === x.d[1] ? ' hard' : ''}" title="${x.d ? x.d.join(' + ') : ''}">${x.t}</span>`;
    const counts = Array(13).fill(0); H.forEach(x => counts[x.t]++);
    const sh = cs.shooter >= 0 && this.seats[cs.shooter] ? this.name(this.seats[cs.shooter]) : '—';
    if (P) { this.histEl.innerHTML = `<div class="hrow">${H.slice(-9).reverse().map(roll).join('') || '<em>No rolls yet</em>'}</div>`; return; }
    const mx = Math.max(1, ...counts);
    this.histEl.innerHTML = `<div class="hh"><b>Last rolls</b><span>${esc(sh)} · roll ${cs.shooterRolls + 1}</span></div>
      <div class="hrow">${H.slice(-16).reverse().map(roll).join('') || '<em>No rolls yet at this table</em>'}</div>
      <div class="hbars">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => `<div class="hbar${n === 7 ? ' seven' : ''}"><i style="height:${(counts[n] / mx * 100).toFixed(0)}%"></i><span>${n}</span></div>`).join('')}</div>
      <p class="hn">${cs.made && cs.made.length ? `Points made this hand: ${cs.made.join(', ')}` : 'A 7 comes up 1 roll in 6, on average.'}</p>`;
  }
  // ---------- the dice ----------
  async throwDice(d) {
    const G = this.G, from = this.cs.shooter >= 0 && this.plates[this.cs.shooter] ? S.pt(this.plates[this.cs.shooter]) : { x: G.dice[0], y: G.H - 80 };
    const T = 1300 * Math.max(0.5, settings.speed), land = [G.dice[0] + (Math.random() - 0.5) * (G.P ? 70 : 260), G.dice[1] + (Math.random() - 0.5) * 16];
    Snd.roll(T / 1000 * 0.6);
    await Promise.all(this.diceEl.map((el, i) => {
      el._thrown = true; const x = land[0] + (i - 0.5) * 58 + (Math.random() - 0.5) * 10, y = land[1] + (i ? 8 : -6), cube = el.firstChild;
      pos(el, x, y); const dx = from.x - x, dy = from.y - y;
      const ax = 360 * (2 + (Math.random() * 3 | 0)), ay = 360 * (2 + (Math.random() * 3 | 0)), fin = DIE_FACE[d[i]], tw = (Math.random() - 0.5) * 60;
      // the in-plane twist goes first in the list so it turns the die about the screen's axis, not the die's own
      cube.animate([{ transform: `rotateZ(0deg) rotateX(${ax + 40}deg) rotateY(${ay + 70}deg)` }, { transform: `rotateZ(${tw * 0.5}deg) rotateX(${ax * 0.3}deg) rotateY(${ay * 0.3}deg)`, offset: 0.7 }, { transform: `rotateZ(${tw}deg) ${fin}` }], { duration: T, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'forwards' });
      // the dice fly up the table, hit the back wall and come back a little
      return el.animate([{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.25)` }, { transform: `translate(calc(-50% + ${dx * 0.08}px), calc(-50% - 22px)) scale(1.05)`, offset: 0.62 },
        { transform: 'translate(-50%,-50%) translateY(6px) scale(1)', offset: 0.82 }, { transform: 'translate(-50%,-50%)' }], { duration: T, easing: 'cubic-bezier(.3,.6,.35,1)', fill: 'forwards' }).finished.catch(() => {});
    }));
    Snd.clack(0.5);
  }
  // ---------- the round ----------
  renderAll() { this.renderSeats(); this.renderState(); this.renderBets(); this.updBank(); this.markTurn(); }
  async onBets(e) {
    this.srvBets = e.bets.slice();
    if (e.by && e.by !== this.me && e.amount && !e.cleared && e.key) { const np = this.plates[e.seat], a = this.G.anchor(e.key, e.seat); if (np && a) await flyStack(e.amount, S.pt(np), { x: a[0], y: a[1] }, 300); }
    if (e.returned && e.bets[this.mySeat()] == null && this.bets[this.mySeat()]) { this.owed.push(...Object.values(this.comp)); this.comp = {}; }
    this.bets = e.bets.slice(); this.renderBets(); this.updBank(); this.reconcile(); this.renderState(); this.controls();
  }
  async onGame(e) {
    switch (e.t) {
      case 'round': {
        for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; }
        this.phase = 'dealing'; this.results = []; this.moves = []; this.pointEv = null; this.doneEv = null; this.roundBets = e.bets.slice();
        // chips put down since the last roll join the layout
        e.bets.forEach((b, i) => { if (!b) return; const L = this.dlay[i] = Object.assign({}, this.dlay[i]); for (const k in b) L[k] = m2((L[k] || 0) + b[k]); });
        const mine = e.bets[e.seats.indexOf(this.me)]; this.roundMine = mine ? Object.assign({}, mine) : null;
        for (const id in this.comp) { const k = id.slice(2); this.layComp[k] = mergeChips(this.layComp[k], this.comp[id]); } this.comp = {};
        this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice(); this.hist = [];
        this.renderBets(); this.renderSeats(); this.updBank(); this.controls(); return;
      }
      case 'roll': {
        this.say(null); await this.throwDice(e.dice);
        const t = e.total, P = e.point, cl = this.cl;
        const call = P == null ? (t === 7 || (t === 11 && !cl) ? `${STICK[t]} Front line winner` : !cl && [2, 3, 12].includes(t) ? `${STICK[t]}` : `${t}${e.hard && t !== 2 && t !== 12 ? ' the hard way' : ''}: the point is ${t}`)
          : t === 7 ? 'Seven out!' : t === P ? `${t}${e.hard ? ' the hard way' : ''}: winner! The shooter made the point` : `${STICK[t] && t !== 7 ? STICK[t] : t + (e.hard ? ' the hard way' : e.total > 3 && e.total < 11 && t % 2 === 0 ? ' easy' : '')}`;
        this.say(call, 2600); this.lastRoll = e;
        if (this.me in (this.dlay[this.mySeat()] ? { [this.me]: 1 } : {}) || this.roundMine || this.betCost(this.myLay())) { const st = stats.craps; st.rolls++; st.totals[t]++; if (t === 7) st.sevens++; }
        await sleep(500); return;
      }
      case 'settle': this.results.push(e); return;
      case 'move': this.moves.push(e); return;
      case 'point': this.pointEv = e; return;
      case 'shooterDone': this.doneEv = e; return;
      case 'shooter': this.cs = Object.assign({}, this.cs, { shooter: e.seat }); return;
      case 'end': return this.endRound(e);
      case 'layout': {
        const old = this.copyLay(this.dlay), mine = this.mySeat();
        this.cs = e.craps; this.dlay = this.copyLay(e.craps.lay);
        if (e.by === this.me && e.back) { // you took a bet down: its chips come back to the rack
          const was = old[mine] || {}, now = this.dlay[mine] || {};
          for (const k in was) { const d = m2(was[k] - (now[k] || 0)); if (d <= 0) continue; const c = this.layComp[k];
            if (c && sameTotal(c, was[k]) && !now[k]) { this.owed.push(c); delete this.layComp[k]; } else if (c) { const res = takeChips(c, d); if (res) this.owed.push(res.taken); }
            const a = this.G.anchor(k, mine); if (a) flyStack(d, { x: a[0], y: a[1] }, this.rackPt(), 260); }
          Snd.chip(1);
        } else if (e.by && e.by !== this.me && e.back) { const i = this.seats.indexOf(e.by), a = this.G.anchor(e.key, i); if (a && this.plates[i]) flyStack(e.back, { x: a[0], y: a[1] }, S.pt(this.plates[i]), 260); }
        for (const k in this.layComp) if (!(this.dlay[mine] || {})[k]) delete this.layComp[k];
        this.renderState(); this.renderBets(); this.renderHist(); this.renderSeats(); this.controls(); return;
      }
    }
  }
  async endRound(e) {
    const tray = this.trayPt(), G = this.G, me = this.me, mine = this.mySeat();
    const at = r => { const i = r.seat != null ? r.seat : this.seats.indexOf(r.pid); return G.anchor(r.key, i < 0 ? 2 : i); };
    const losers = this.results.filter(r => r.result === 'lose'), winners = this.results.filter(r => r.result === 'win'), pushes = this.results.filter(r => r.result === 'push' && !r.stays);
    // 1. the dealers take the losing bets
    await Promise.all(losers.map(r => { const g = this.chipsG.querySelector(`[data-bet="${r.seat}:${r.key}"] .mv`); const a = at(r); if (!g || !a) return null;
      return g.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${tray.x - a[0]}px,${tray.y - a[1]}px) scale(.6)`, opacity: 0 }], { duration: 520 * settings.speed, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); }));
    if (losers.length) Snd.chip(2);
    for (const r of losers) { const L = this.dlay[r.seat]; if (L) delete L[r.key]; if (r.pid === me) delete this.layComp[r.key]; }
    // 2. come bets travel to their numbers
    for (const m of this.moves) {
      const a = G.anchor(m.from, m.seat), b = G.anchor(m.to, m.seat), L = this.dlay[m.seat] = Object.assign({}, this.dlay[m.seat]);
      delete L[m.from]; this.renderBets();
      if (m.pid === me) { this.layComp[m.to] = mergeChips(this.layComp[m.to], this.layComp[m.from]); delete this.layComp[m.from]; }
      if (a && b) await flyStack(m.amount, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, 380, m.pid === me ? this.layComp[m.to] : null);
      L[m.to] = m2((L[m.to] || 0) + m.amount); this.renderBets();
    }
    this.renderBets();
    // 3. winners are paid beside their bets; bets that are done go back to their owners, the rest stay up
    let paid = 0;
    for (const r of winners) {
      const a = at(r); if (!a) continue; const lc = r.pid === me ? this.layComp[r.key] : null, profit = r.stays ? r.ret : m2(r.ret - r.stake), pc = lc && sameTotal(lc, r.stake) ? inKind(lc, profit) : null;
      if (r.pid === me) { if (r.stays) this.owed.push(pc || colorUp(r.ret)); else { this.payBack(lc, r.stake, r.ret); delete this.layComp[r.key]; } paid += profit; }
      if (profit > 0) { await flyStack(profit, tray, { x: a[0] + 22, y: a[1] - 6 }, r.pid === me ? 320 : 220, pc); this.chipsG.insertAdjacentHTML('beforeend', `<g data-pay="${r.seat}:${r.key}">${layChip(a[0] + 22, a[1] - 6, profit, null, G.P ? 0.82 : 1, pc)}</g>`); if (r.pid === me) Snd.win(); }
      if (r.pid === me && ['fire', 'small', 'tall', 'all', 'r2', 'r12', 'h4', 'h6', 'h8', 'h10'].includes(r.key)) floatTag({ x: a[0], y: a[1] }, `${E.crapsName(r.key)} +${money(profit)}`, 'side');
    }
    for (const r of pushes) if (r.pid === me) { this.payBack(this.layComp[r.key], r.stake, r.ret); delete this.layComp[r.key]; }
    await sleep(winners.length ? 1000 : 350);
    await Promise.all(winners.concat(pushes).map(r => { const a = at(r); if (!a) return null; this.chipsG.querySelectorAll(`[data-pay="${r.seat}:${r.key}"]`).forEach(g => g.remove());
      if (!r.stays) { this.chipsG.querySelectorAll(`[data-bet="${r.seat}:${r.key}"]`).forEach(g => g.remove()); const L = this.dlay[r.seat]; if (L) delete L[r.key]; }
      const back = r.stays ? r.ret : r.ret; return back > 0 ? flyStack(back, { x: a[0], y: a[1] }, this.ownerPt(r.pid), 360) : null; }));
    // 4. the puck, and the Fire Bet lamps
    const pe = this.pointEv;
    if (pe) {
      if (pe.point != null) { this.cs = Object.assign({}, this.cs, { point: pe.point }); Snd.chip(1); }
      else { const fresh = pe.made && !(this.cs.made || []).includes(pe.made), pw = this.results.find(r => r.pid === me && r.key === 'pass' && r.result === 'win');
        if (fresh && !this.cl && pw) this.promoMade = { n: pe.made_n, pass: pw.stake };
        this.cs = Object.assign({}, this.cs, { point: null }); if (pe.made) { this.cs.made = (this.cs.made || []).concat(this.cs.made.includes(pe.made) ? [] : [pe.made]); if (this.betCost(this.myLay()) || this.roundMine) stats.craps.points++; } }
      this.renderState();
    }
    if (e.sevenOut) { this.say('Seven out: line away. The dice pass to the next shooter', 2600); const st = stats.craps; st.longest = Math.max(st.longest, (this.doneEv && this.doneEv.rolls) || 0); }
    this.history.push({ d: this.lastRoll ? this.lastRoll.dice : null, t: e.total }); if (this.history.length > 120) this.history.shift();
    const net = e.nets[me], wag = e.wageredBy[me] || 0;
    if (net !== undefined && (wag || this.results.some(r => r.pid === me))) {
      const st = stats.craps, edges = E.crapsEdges(this.r); Promos.feed(wag); st.wagered += wag; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net);
      // the house edge is earned when a bet is decided, so the "expected" cost is counted then
      let theo = 0; for (const r of this.results) if (r.pid === me && r.result !== 'push') theo += r.stake * Math.max(0, edges[r.key.replace(/^(c|d)(\d+)$/, (m, a) => a === 'c' ? 'come' : 'dcome')] || 0) / 100;
      st.expLoss += theo; earnComps(theo, e.wageredBy[this.me] || 0); if (net > 0) st.wins++;
      const fire = this.results.find(r => r.pid === me && r.key === 'fire' && r.result === 'win'); if (fire) st.fire = Math.max(st.fire, this.doneEv ? this.doneEv.made.length : 0);
      if (net) this.say(net > 0 ? `You won ${money(net)}` : `You lost ${money(-net)}`, 1600);
    }
    this.roundBets = null; this.results = []; this.moves = []; this.renderBets(); this.renderHist();
    if (this.promoMade) { const pr = this.promoMade; this.promoMade = null; Promos.craps(this, pr.n, pr.pass); }
    this.record(net || 0);
  }
  openOdds() { openModal(`${E.CRAPS_VARIANTS[this.cl ? 'crapless' : 'std'].name}: rules & odds`, crapsOddsTabs(this.r)); }
}
// 1.2 → "6 to 5", 1.8 → "9 to 5", 30 → "30 to 1"
function payStr(x) { for (const d of [1, 2, 4, 5, 6]) { const n = Math.round(x * d); if (Math.abs(n / d - x) < 1e-9) return `${n} to ${d}`; } return x.toFixed(2) + ' to 1'; }

/* ---------- rules & odds for the newer games (numbers come from the engine's exact maths) ---------- */
const pc2 = x => (x * 100).toFixed(2) + '%';
function bacOddsTabs(r) {
  const o = E.bacOdds(8), ez = r.variant === 'ez', ed = o.edge, h = o.hit;
  const row = (name, pays, hit, edge, note = '') => `<tr><td><b>${name}</b>${note ? `<br><span class="note">${note}</span>` : ''}</td><td>${pays}</td><td>${hit}</td><td class="${edge > 5 ? 'neg' : ''}">${edge.toFixed(2)}%</td></tr>`;
  return [
    { name: 'How to play', html: () => `<p>Baccarat is a guessing game with no decisions after the bet: which hand will be closer to 9, the <b>Player</b> or the <b>Banker</b>? Neither hand belongs to you, they are just names. You can also bet on a <b>Tie</b>.</p>
      <h4>Counting a hand</h4><ul><li>Aces count 1, cards 2 to 9 count their number, and tens and picture cards count 0.</li><li>Only the last digit of the total matters: 7 + 8 = 15 counts as 5.</li><li>A two-card 8 or 9 is a <b>natural</b>: both hands stop and the higher wins.</li></ul>
      <h4>Third cards (the tableau)</h4><p>The dealer follows fixed rules, so there is nothing for you to decide:</p>
      <ul><li><b>Player</b> draws a third card on 0 to 5 and stands on 6 or 7.</li><li>If the Player stood, the <b>Banker</b> draws on 0 to 5 and stands on 6 or 7.</li><li>If the Player drew, the Banker's move depends on its total and the Player's third card:</li></ul>
      <div class="scroll"><table class="t"><tr><th>Banker has</th><th>Banker draws when the Player's third card is</th></tr><tr><td>0, 1, 2</td><td>Always draws</td></tr><tr><td>3</td><td>Anything except an 8</td></tr><tr><td>4</td><td>2 to 7</td></tr><tr><td>5</td><td>4 to 7</td></tr><tr><td>6</td><td>6 or 7</td></tr><tr><td>7</td><td>Stands</td></tr></table></div>
      <h4>At this table</h4><ul><li>Eight decks, dealt from a shoe. At the start of each shoe the dealer turns one card and burns that many more (tens and pictures count 10). The cut card comes out about 16 cards from the end: that hand is the last of the shoe.</li>
      <li>Player or Banker: ${money(r.min)} to ${money(r.max)}. Tie: up to ${money(Math.round(E.sideRef(r) / 5))}. Side bets: up to ${money(Math.max(25, Math.round(E.sideRef(r) / 10)))} each, and they need a Player or Banker bet.</li>
      <li>${ez ? '<b>EZ Baccarat</b>: no commission. A winning Banker bet pays even money, except a Banker win with a three-card 7, which pushes (the “Dragon 7”).' : 'A winning Banker bet pays 19 to 20 (even money less a 5% commission), rounded down to the nearest 50¢, as the dealer pays it in chips.'}</li>
      <li>Player and Banker bets push on a tie.</li></ul>` },
    { name: 'Bets & odds', html: () => `<div class="edge">Best bet on the table<br><b>Banker · ${(ez ? ed.ezb : ed.banker).toFixed(2)}%</b> <span class="note">Banker wins ${pc2(o.freq.banker)} of hands, Player ${pc2(o.freq.player)}, Tie ${pc2(o.freq.tie)}.</span></div>
      <div class="scroll"><table class="t"><tr><th>Bet</th><th>Pays</th><th>Wins</th><th>House edge</th></tr>
      ${row('Player', '1 to 1', pc2(h.player), ed.player)}${ez ? row('Banker (EZ)', '1 to 1 · pushes on a three-card 7', pc2(h.ezb), ed.ezb) : row('Banker', '19 to 20', pc2(h.banker), ed.banker)}${row('Tie', '8 to 1', pc2(h.tie), ed.tie, 'Player and Banker bets push')}
      ${ez ? row('Dragon 7', '40 to 1', pc2(h.d7), ed.d7, 'Banker wins with a three-card 7') + row('Panda 8', '25 to 1', pc2(h.p8), ed.p8, 'Player wins with a three-card 8')
        : row('Player Pair / Banker Pair', '11 to 1', pc2(h.pp), ed.pp, 'The hand’s first two cards are the same rank') + row('Dragon Bonus · Player', 'up to 30 to 1', pc2(h.dp), ed.dp, 'See the pay table below') + row('Dragon Bonus · Banker', 'up to 30 to 1', pc2(h.db), ed.db, 'Same pays, on the Banker hand')}</table></div>
      ${ez ? '' : `<h4>Dragon Bonus pays</h4><div class="scroll"><table class="t"><tr><th>Your side wins…</th><th>Pays</th></tr><tr><td>With a natural</td><td>1 to 1</td></tr><tr><td>By 9 points (not a natural)</td><td>30 to 1</td></tr><tr><td>By 8</td><td>10 to 1</td></tr><tr><td>By 7</td><td>6 to 1</td></tr><tr><td>By 6</td><td>4 to 1</td></tr><tr><td>By 5</td><td>2 to 1</td></tr><tr><td>By 4</td><td>1 to 1</td></tr><tr><td>A tie of two naturals</td><td>Push</td></tr><tr><td>Anything else</td><td>Loses</td></tr></table></div>`}
      <p class="note">Every figure here is exact: the engine works through every possible coup from a full eight-deck shoe. The Dragon Bonus is far kinder on the Player side (${ed.dp.toFixed(2)}%) than the Banker side (${ed.db.toFixed(2)}%), because Banker wins are usually narrow.</p>` },
    { name: 'Scoreboards', html: () => `<p>Every baccarat table keeps score of the shoe, and players love to look for patterns. You'll find two of the classic boards beside the dealer:</p>
      <ul><li><b>Bead plate</b>: one bead per hand, in order. Blue is a Player win, red a Banker win, green a tie; the number is the winning total. A dot in the corner marks a pair.</li>
      <li><b>Big road</b>: a new column starts each time the winner changes, so long streaks show as tall columns. A tie is marked as a slash on the last bead.</li></ul>
      <p>The boards start again with each new shoe. They're fun to read, but they can't predict anything: each coup is dealt from what is left in the shoe, and no betting pattern changes the house edge.</p>` },
  ];
}
function tcpOddsTabs(r) {
  const six = true, pp = E.PP_TABLES[r.pp] || E.PP_TABLES.A, F = [16440, 3744, 1096, 720, 52, 48], N = 22100;
  const ppEdge = TCP_EDGE.pp[r.pp] || TCP_EDGE.pp.A, sx = E.SIX_TABLES[r.six] || E.SIX_TABLES.A;
  return [
    { name: 'How to play', html: () => `<ol><li>Put down an <b>Ante</b> (and, if you like, <b>Pair Plus</b>${six ? ' and the <b>6 Card Bonus</b>' : ''}).</li><li>You and the dealer each get three cards. The dealer's stay face down.</li>
      <li>Look at your cards, then <b>Play</b> (put down a Play bet equal to your Ante) or <b>Fold</b> (give up the Ante${six ? ' and the 6 Card Bonus' : ''}; Pair Plus still pays on your hand).</li>
      <li>The dealer turns over and needs <b>Queen high or better</b> to qualify.</li></ol>
      <div class="scroll"><table class="t"><tr><th>What happens</th><th>Ante</th><th>Play</th></tr><tr><td>Dealer doesn't qualify</td><td>Pays 1 to 1</td><td>Pushes</td></tr><tr><td>Dealer qualifies, you win</td><td>Pays 1 to 1</td><td>Pays 1 to 1</td></tr><tr><td>Dealer qualifies, tie</td><td>Pushes</td><td>Pushes</td></tr><tr><td>Dealer qualifies and wins</td><td>Loses</td><td>Loses</td></tr></table></div>
      <h4>Hand ranks (three cards)</h4><p>Straight flush, then three of a kind, then a straight, then a flush, then a pair, then high card. With only three cards a straight is harder to get than a flush, so it ranks higher. A-2-3 is the lowest straight, and A-K-Q the highest.</p>
      <h4>At this table</h4><ul><li>Ante ${money(r.min)} to ${money(r.max)}, and keep as much again for the Play bet. Pair Plus up to ${money(E.sideRef(r))} (a Pair Plus bet on its own needs ${money(r.min)}).${six ? ` The 6 Card Bonus is $1 to ${money(E.SIX_MAX)} and needs an Ante.` : ''}</li>
      <li>The <b>Ante Bonus</b> pays on your hand whenever you Play, win or lose: straight flush 5 to 1, three of a kind 4 to 1, straight 1 to 1.</li></ul>` },
    { name: 'Odds & pay tables', html: () => `<div class="edge">Ante &amp; Play, best strategy<br><b>${TCP_EDGE.ante.toFixed(2)}%</b> <span class="note">of the Ante. Counting the Play bet too, that is 2.01% of everything you put down.</span></div>
      <div class="scroll"><table class="t"><tr><th>Your hand</th><th>Chance</th><th>Pair Plus</th><th>Ante Bonus</th></tr>
      ${[5, 4, 3, 2, 1, 0].map(c => `<tr><td>${E.TCP_CAT[c]}</td><td>${pc2(F[c] / N)} · 1 in ${(N / F[c]).toFixed(N / F[c] < 10 ? 1 : 0)}</td><td>${pp.pays[c] ? pp.pays[c] + ' to 1' : '—'}</td><td>${E.ANTE_BONUS[c] ? E.ANTE_BONUS[c] + ' to 1' : '—'}</td></tr>`).join('')}</table></div>
      <p>Pair Plus here pays ${pp.name}: house edge <b>${ppEdge.toFixed(2)}%</b>.${r.pp === 'A' ? ' Higher-limit tables pay 4 to 1 on a flush, which cuts it to 2.32%.' : ''}</p>
      ${six ? `<h4>6 Card Bonus</h4><p>Your three cards and the dealer's three make a six-card hand; the best five count. This table pays ${sx.name}: house edge <b>${(TCP_EDGE.six[r.six] || TCP_EDGE.six.A).toFixed(2)}%</b>.${r.six === 'B' ? '' : ' High-limit tables pay 100 to 1 on four of a kind and 7 to 1 on three of a kind, which cuts it to 8.56%.'} It's the most expensive bet in the game: about 1 hand in 14 wins anything.</p>
      <div class="scroll"><table class="t"><tr><th>Best five cards</th><th>Pays</th></tr>${[[9, 'Royal flush'], [8, 'Straight flush'], [7, 'Four of a kind'], [6, 'Full house'], [5, 'Flush'], [4, 'Straight'], [3, 'Three of a kind']].map(([c, n]) => `<tr><td>${n}</td><td>${sx.pays[c].toLocaleString()} to 1</td></tr>`).join('')}</table></div>` : ''}
      <p class="note">Exact: the engine checks every one of the 22,100 × 18,424 ways your hand and the dealer's can fall${six ? ', and all 20,358,520 six-card hands for the 6 Card Bonus' : ''}.</p>` },
    { name: 'Strategy', html: () => `<div class="edge">The whole strategy<br><b>Play Queen-6-4 or better</b> <span class="note">Fold anything lower.</span></div>
      <ul><li>Any pair or better: always Play.</li><li>Queen high: Play if your next card is a 7 or higher, or it's a 6 and your third card is a 4 or higher (Q-6-4).</li><li>King high or Ace high: always Play.</li><li>Jack high or lower: fold.</li></ul>
      <p>Following this you Play about 67% of hands. Turn on the Coach to see the right move highlighted. Never "fold to save money" on a pair: the Ante Bonus and Pair Plus don't depend on the dealer.</p>
      <p class="note">Pair Plus is a separate bet with no decisions: it pays on your three cards whatever the dealer has.</p>` },
  ];
}
function crapsOddsTabs(r) {
  const cl = r.variant === 'crapless', e = E.crapsEdges(r), pts = E.CRAPS_POINTS[cl ? 'crapless' : 'std'];
  const W = E.WAYS, P = t => W[t] / 36, oddsW = pts.reduce((s, n) => s + P(n) * E.oddsMult(r, n), 0), comb = e.pass / (1 + oddsW);
  const oddsTxt = r.odds === 3 ? '3-4-5× (3× on 4 and 10, 4× on 5 and 9, 5× on 6 and 8)' : r.odds + '× on every point';
  const row = (k, name, pays, note = '') => `<tr><td><b>${name}</b>${note ? `<br><span class="note">${note}</span>` : ''}</td><td>${pays}</td><td class="${e[k] > 5 ? 'neg' : ''}">${e[k].toFixed(2)}%</td></tr>`;
  return [
    { name: 'How to play', html: () => `<p>One player, the <b>shooter</b>, rolls two dice for the whole table. Everyone bets on what the dice will do. The dice move round the table each time a shooter "sevens out".</p>
      <h4>The come-out and the point</h4><ul>${cl ? '<li>On the first roll (the <b>come-out</b>) a 7 wins on the Pass Line. Every other number, even 2, 3, 11 and 12, becomes the <b>point</b>.</li>'
        : '<li>On the first roll (the <b>come-out</b>) 7 or 11 wins on the Pass Line; 2, 3 or 12 ("craps") loses. Any other number (4, 5, 6, 8, 9, 10) becomes the <b>point</b> and the dealer puts the ON puck on it.</li>'}
      <li>Once there's a point, the shooter keeps rolling. Rolling the point again before a 7 wins the Pass Line. A 7 first loses it: that's a <b>seven-out</b>, and the dice pass on.</li></ul>
      <h4>Bets that stay up</h4><p>Most craps bets stay on the layout from roll to roll until they win or lose: you don't have to bet again every roll. Pass Line and Come bets can't be taken back once they have a point; most others can (right-click a bet).</p>
      <h4>Odds: the best bet in the casino</h4><p>Once your Pass Line or Come bet has a point, you can back it with <b>free odds</b>, paid at the true odds, so the house has no edge on them at all. This table allows ${oddsTxt}. Press <b>Max odds</b> to take the most allowed.</p>
      <ul><li>Odds pay 2 to 1 on 4 and 10, 3 to 2 on 5 and 9, 6 to 5 on 6 and 8${cl ? ', 3 to 1 on 3 and 11, and 6 to 1 on 2 and 12' : ''}.</li>${cl ? '' : '<li>Laying odds behind a Don’t bet pays the other way round: 1 to 2 on 4 and 10, 2 to 3 on 5 and 9, 5 to 6 on 6 and 8.</li>'}
      <li>Come bets work like a Pass Line bet that starts on the next roll. Their odds are "off" on a come-out roll: if a 7 or the number rolls then, the odds come back to you.</li></ul>
      <h4>At this table</h4><ul><li>Line, Come, Place, Field and Big 6/8 bets: ${money(r.min)} to ${money(r.max)}. Hardways up to ${money(Math.round(E.sideRef(r) / 4))}, one-roll bets up to ${money(Math.round(E.sideRef(r) / 10))}.</li>
      <li>Place bets and hardways are off on the come-out roll.${cl ? ' There are no Don’t Pass or Don’t Come bets and no Fire Bet at Crapless Craps.' : ''}</li>
      <li>Payouts that aren't a whole number of half-dollars are rounded down to the nearest 50¢, so bet Place 6 and 8 in $6s and Place 5 and 9 in $5s to be paid in full.</li></ul>` },
    { name: 'Bets & odds', html: () => `<div class="edge">Pass Line with full odds<br><b>${comb.toFixed(3)}%</b> <span class="note">of all you put down (the Pass Line alone: ${e.pass.toFixed(2)}%).</span></div>
      <div class="scroll"><table class="t"><tr><th>Bet</th><th>Pays</th><th>House edge</th></tr>
      ${row('pass', 'Pass Line / Come', '1 to 1', cl ? '7 wins on the come-out; every other number is a point' : '7 or 11 win on the come-out; 2, 3, 12 lose')}${cl ? '' : row('dpass', 'Don’t Pass / Don’t Come', '1 to 1', '2 or 3 win on the come-out, 12 pushes, 7 or 11 lose; then 7 before the point wins')}
      <tr><td><b>Odds</b><br><span class="note">Behind a line or Come bet with a point</span></td><td>True odds</td><td>0.00%</td></tr>
      ${pts.filter(n => n <= 6 || cl || n >= 8).map(n => row('p' + n, `Place ${n}`, `${E.PLACE_PAYS[n][0]} to ${E.PLACE_PAYS[n][1]}`)).join('')}
      ${row('field', 'Field (one roll)', '1 to 1 · 2 pays 2 to 1 · 12 pays 3 to 1', 'Wins on 2, 3, 4, 9, 10, 11, 12')}${row('big6', 'Big 6 / Big 8', '1 to 1', 'The number before a 7. Place 6 or 8 pays more for the same bet.')}
      ${row('h6', 'Hard 6 / Hard 8', '9 to 1', 'Double 3s or double 4s before a 7 or the easy way')}${row('h4', 'Hard 4 / Hard 10', '7 to 1', 'Double 2s or double 5s before a 7 or the easy way')}
      ${row('any7', 'Any Seven (one roll)', '4 to 1')}${row('anyc', 'Any Craps (one roll)', '7 to 1', '2, 3 or 12')}${row('r2', 'Two or Twelve (one roll)', '30 to 1')}${row('r3', 'Three or Eleven (one roll)', '15 to 1')}
      ${cl ? '' : row('fire', 'Fire Bet ($1–$5)', '4 points 24 · 5 points 249 · 6 points 999 to 1', 'Different points the shooter makes before sevening out')}
      ${row('small', 'All Small / All Tall ($1–$25)', '34 to 1', 'Every number 2–6 (or 8–12) before a 7')}${row('all', 'Make ’Em All', '175 to 1', 'Every number 2–12 except 7, before a 7')}</table></div>
      <p class="note">Exact figures: the engine works out each bet from the 36 ways two dice can land. Bets that stay up are measured per decision, the way casinos quote them.</p>` },
    { name: 'Strategy', html: () => `<div class="edge">Smart craps in one line<br><b>Pass Line (or Come) and take the odds</b> <span class="note">Place 6 and 8 are the next best (1.52%).</span></div>
      <ul><li>The middle of the table (hardways and one-roll bets) is fun but expensive: 9% to 17%.</li><li>${cl ? 'Crapless Craps feels friendlier because you can’t lose on the come-out, but the Pass Line edge jumps from 1.41% to 5.38%: losing the 11 as a winner costs more than you gain from 2, 3 and 12.' : 'Don’t Pass is very slightly cheaper than the Pass Line (1.36% vs 1.41%), but you are betting against the shooter, so expect some looks.'}</li>
      <li>A 7 is the most common roll (1 in 6), and on average a shooter's hand lasts about 8.5 rolls.</li><li>Dice have no memory. "Hot" shooters are only a record of what happened.</li></ul>` },
  ];
}
function bacStatsHTML() {
  const s = stats.bac, n = s.hands || 0;
  return `<div class="tiles">${tile(n.toLocaleString(), 'Hands played')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}${tile(signed(-s.expLoss), 'Expected result', sgn(-s.expLoss))}${tile(s.naturals, 'Naturals')}${tile(s.d7 + s.p8, 'Dragon 7s and Panda 8s')}</div>
    ${n ? `<h4>Who won</h4><div class="scroll"><table class="t"><tr><th></th><th>Hands</th><th>Yours</th><th>Expected</th></tr><tr><td>Banker</td><td>${s.banker}</td><td>${pct(s.banker / n, 1)}</td><td>45.9%</td></tr><tr><td>Player</td><td>${s.player}</td><td>${pct(s.player / n, 1)}</td><td>44.6%</td></tr><tr><td>Tie</td><td>${s.tie}</td><td>${pct(s.tie / n, 1)}</td><td>9.5%</td></tr></table></div>` : '<p class="note">Play a few hands to see your record here.</p>'}`;
}
function tcpStatsHTML() {
  const s = stats.tcp, n = s.hands || 0, F = [16440, 3744, 1096, 720, 52, 48];
  return `<div class="tiles">${tile(n.toLocaleString(), 'Hands played')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}${tile(signed(-s.expLoss), 'Expected result', sgn(-s.expLoss))}${tile(n ? pct(s.fold / n, 1) : '–', 'Fold rate (best strategy 32.6%)')}${tile(s.coachN ? pct(s.coachOK / s.coachN, 1) : '–', 'Strategy accuracy')}</div>
    ${n ? `<h4>Your hands vs. the math</h4><div class="scroll"><table class="t"><tr><th>Hand</th><th>Yours</th><th>Your %</th><th>Expected %</th></tr>${[5, 4, 3, 2, 1, 0].map(c => `<tr><td>${E.TCP_CAT[c]}</td><td>${s.cats[c]}</td><td>${pct(s.cats[c] / n, 2)}</td><td>${pct(F[c] / 22100, 2)}</td></tr>`).join('')}</table></div>
    <p class="note">Won ${s.win} · lost ${s.lose} · pushed ${s.push} · dealer failed to qualify ${s.noQual}× · Pair Plus paid ${s.ppWon}× · Ante Bonus ${s.bonusWon}× · 6 Card Bonus ${s.sixWon}×.</p>` : ''}`;
}
function crapsStatsHTML() {
  const s = stats.craps, n = s.rolls || 0, mx = Math.max(1, ...s.totals.slice(2));
  return `<div class="tiles">${tile(n.toLocaleString(), 'Rolls seen')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}${tile(signed(-s.expLoss), 'Expected result', sgn(-s.expLoss))}${tile(s.points, 'Points made')}${tile(s.longest || '–', 'Longest hand (rolls)')}</div>
    ${n ? `<h4>Every total you've seen</h4><div class="dicebars">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(t => `<div><i style="height:${(s.totals[t] / mx * 100).toFixed(0)}%"></i><b>${t}</b><small>${pct(s.totals[t] / n, 1)}</small><em>${pct(E.WAYS[t] / 36, 1)}</em></div>`).join('')}</div><p class="note">Top: your share of rolls. Bottom: the exact chance (out of 36 ways). Sevens: ${s.sevens}.</p>` : '<p class="note">Roll the dice to see your numbers here.</p>'}`;
}

/* =====================================================================
   Promotions and the Altitude Jackpot: the casino's own money, paid in cash.
   The Altitude Jackpot is ONE meter for the whole casino (the server shares it). It starts at JP_SEED and grows by
   JP_CUT of every Jackpot bet plus JP_FEED of every bet at every table. A Jackpot bet ($5 in cash, switched on at the
   table) gets its own five-card Jackpot hand from a fresh deck: a royal flush in spades wins the whole meter.
   Exact odds over all 2,598,960 hands: JP_PAYS, JP_WAYS and jackpotOdds(). Lucky-hand promos pay fixed cash bonuses.
   ===================================================================== */
const JP_SEED = 2500000, JP_BET = 5, JP_CUT = 0.25, JP_FEED = 0.001, JP_MAJOR = 0.1, PROMO_CAP = 2500, GRAND_CAP = 25000;
// Jackpot hand pays (cash, for the $5 bet) by poker category; 9 = royal flush: spades the whole meter, other suits JP_MAJOR of it.
const JP_PAYS = { 8: 10000, 7: 1000, 6: 250, 5: 150, 4: 100, 3: 30 };
const JP_WAYS = { 9: 4, 8: 36, 7: 624, 6: 3744, 5: 5108, 4: 10200, 3: 54912 }, JP_HANDS = 2598960;
const JP_NAME = { 9: 'Royal Flush', 8: 'Straight Flush', 7: 'Four of a Kind', 6: 'Full House', 5: 'Flush', 4: 'Straight', 3: 'Three of a Kind' };
// What one Jackpot bet returns at a meter value, and over the long run (in the end every contribution is paid out,
// and the casino puts in a new seed after each top win).
function jackpotOdds(meter = JP_SEED) {
  let fixed = 0; for (const c in JP_PAYS) fixed += JP_WAYS[c] * JP_PAYS[c];
  const now = (fixed + meter + meter * JP_MAJOR * 3) / JP_HANDS / JP_BET;
  const longRun = fixed / JP_HANDS / JP_BET + JP_CUT + JP_SEED / JP_HANDS / JP_BET;
  return { now, longRun, top: 1 / JP_HANDS, any: Object.values(JP_WAYS).reduce((a, b) => a + b, 0) / JP_HANDS };
}
// The shared meter. Kept outside the saves (every save sees the same casino), with what this game has added since the
// last sync (jpq) and any win made while the server couldn't be reached (jpw).
const Jackpot = {
  st() { return raw.get('jpm', null) || { meter: JP_SEED, n: 0, last: null }; },
  meter() { return m2(this.st().meter); },
  put(st) { raw.set('jpm', st); updJackpot(); },
  add(amount) { if (!(amount > 0)) return; const st = this.st(); st.meter = m2(st.meter + amount); this.put(st); raw.set('jpq', m2((raw.get('jpq', 0) || 0) + amount)); this.soon(); },
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 1500); },
  conn() { const c = typeof Net !== 'undefined' && Net.conn; return c && c.status === 'online' ? c : null; },
  flush() {
    const c = this.conn(); if (!c) return; const st = this.st(), add = raw.get('jpq', 0) || 0, wins = raw.get('jpw', []) || [];
    for (const w of wins) c.send({ t: 'jp', win: w }); raw.set('jpw', []);
    c.send({ t: 'jp', add, known: { meter: m2(st.meter - add), n: st.n } }); raw.set('jpq', 0);
  },
  onMsg(m) { // the server's meter, plus anything not sent yet
    if (!m || typeof m.meter !== 'number') return; const st = this.st(), pend = raw.get('jpq', 0) || 0, before = st.last && st.last.at;
    if ((raw.get('jpw', []) || []).length) return; // our own win hasn't reached the server yet
    st.meter = m2(m.meter + pend); st.n = m.n; st.last = m.last; this.put(st);
    if (m.last && m.last.at !== before && Date.now() - m.last.at < 60000 && m.last.name !== profile().name) toast(`${m.last.name} just won ${m.last.top ? 'the Altitude Jackpot' : 'the Major Jackpot'}: ${money(m.last.amount)}!`, true);
  },
  win(top, game) {
    const st = this.st(), amount = m2(top ? st.meter : st.meter * JP_MAJOR);
    if (top) { st.meter = JP_SEED; st.n++; } else st.meter = m2(Math.max(JP_SEED, st.meter - amount));
    st.last = { name: profile().name, amount, top, game, at: Date.now() }; this.put(st);
    const w = raw.get('jpw', []) || []; w.push({ amount, top, game }); raw.set('jpw', w); this.flush();
    return amount;
  },
};
// Slot machine meters (Major and Grand, multiples of the bet), one pair per machine for the whole casino, plus a feed of
// big slot wins. Like the Altitude Jackpot: kept outside the saves (slm), with spins and hits not yet sent (slq, slw).
const SlotMeters = {
  st() { const s = raw.get('slm', null) || {}; for (const k of Object.keys(E.SLOT_MACHINES)) if (!s[k]) s[k] = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand, n: 0 }; return s; },
  get(k) { return this.st()[k]; },
  wins: [],
  after(k, res) { // a spin: its meters are the new local meters; queue the spin (and any hit) for the server
    const s = this.st(), q = raw.get('slq', {}) || {}, w = raw.get('slw', []) || [];
    s[k] = { major: res.meters.major, grand: res.meters.grand, n: s[k].n + res.hits.filter(h => h.j === 'grand').length }; raw.set('slm', s);
    q[k] = (q[k] || 0) + 1; raw.set('slq', q);
    if (res.hits.length) { w.push({ m: k, hits: res.hits.map(h => h.j) }); raw.set('slw', w); this.flush(); } else this.soon();
  },
  big(k, what, amount, mult, jp) { const w = raw.get('slw', []) || []; w.push({ m: k, big: { what, amount, mult, jp } }); raw.set('slw', w); this.flush(); },
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 1500); },
  flush(all) {
    const c = Jackpot.conn(); if (!c) return; const s = this.st(), q = raw.get('slq', {}) || {}, w = raw.get('slw', []) || [];
    for (const k of Object.keys(s)) { const n = q[k] || 0; const mine = w.filter(x => x.m === k); if (!n && !mine.length && !all) continue;
      const known = { major: Math.max(E.SLOT_SEED.major, s[k].major - n * E.SLOT_GROW.major), grand: Math.max(E.SLOT_SEED.grand, s[k].grand - n * E.SLOT_GROW.grand), n: s[k].n };
      c.send({ t: 'sl', m: k, spins: n, known, hits: [].concat(...mine.map(x => x.hits || [])) });
      for (const x of mine) if (x.big) c.send({ t: 'sl', m: k, big: x.big });
    }
    raw.set('slq', {}); raw.set('slw', []);
  },
  onMsg(m) {
    if (!m || !m.meters) return; if ((raw.get('slw', []) || []).length) return; // our own hit hasn't reached the server yet
    const s = this.st(), q = raw.get('slq', {}) || {};
    let behind = false;
    for (const k of Object.keys(s)) { const v = m.meters[k]; if (!v) continue; const n = q[k] || 0;
      if (v.n < s[k].n || (v.n === s[k].n && v.grand + 1e-6 < s[k].grand - n * E.SLOT_GROW.grand)) { behind = true; continue; } // the server restarted and forgot: keep ours and tell it
      s[k] = { major: v.major + n * E.SLOT_GROW.major, grand: v.grand + n * E.SLOT_GROW.grand, n: v.n }; }
    raw.set('slm', s); if (behind) this.flush(true);
    const before = this.wins[0] && this.wins[0].at; this.wins = Array.isArray(m.wins) ? m.wins : [];
    const top = this.wins[0];
    if (top && top.at !== before && Date.now() - top.at < 60000 && top.name !== profile().name && (top.jp === 'major' || top.jp === 'grand')) toast(`${top.name} just hit the ${top.jp === 'grand' ? 'GRAND' : 'MAJOR'} on ${E.SLOT_MACHINES[top.m].short}: ${money(top.amount)}!`, true);
    if (S.game && S.game.onMeters) S.game.onMeters(); else if (!S.game && $('#lobby .slotfeed')) renderLobby();
  },
};
// A Jackpot hand: five cards from a fresh, fully shuffled deck (the browser's cryptographic random numbers).
function jackpotHand() {
  const d = Array.from({ length: 52 }, (_, i) => i), r = new Uint32Array(5); crypto.getRandomValues(r);
  for (let i = 0; i < 5; i++) { const j = i + r[i] % (52 - i); [d[i], d[j]] = [d[j], d[i]]; }
  return d.slice(0, 5);
}
const PROMOS = {
  bj: [
    { id: 'sbj', name: 'Suited Blackjack', pays: '+10% of your bet', odds: 'about 1 in 84 hands', note: 'Ace and a ten-value card of the same suit, as your first two cards.' },
    { id: '777', name: 'Triple Sevens', pays: '5× your bet', odds: 'about 1 in 4,600 hands', note: 'Your first three cards are 7-7-7 (not after a split).' },
    { id: 'grand', name: 'Suited 7-7-7', pays: '100× your bet', odds: 'about 1 in 116,000 hands', note: 'Three sevens of the same suit as your first three cards.', grand: true },
  ],
  uth: [
    { id: 'q', name: 'Four of a Kind', pays: '3× your Ante', odds: '1 in 595 hands', note: 'Your best five cards at showdown. Folded hands don’t count.' },
    { id: 'sf', name: 'Straight Flush', pays: '15× your Ante', odds: '1 in 3,591 hands', note: 'Your best five cards at showdown.' },
    { id: 'grand', name: 'Royal Flush', pays: '100× your Ante', odds: '1 in 30,940 hands', note: 'Ten to Ace of one suit, made with the board.', grand: true },
  ],
  rou: [
    { id: 'hot', name: 'Hot Number of the Day', pays: '10× your straight-up bet', odds: '1 in 38 spins while you’re on it', note: 'Once a day: the first time today’s hot number hits while you have it straight up.' },
    { id: 'b2b', name: 'Back to Back', pays: '5× your straight-up bet', odds: '1 in 38, after a straight-up win', note: 'Your straight-up number hits twice in a row and you had it both spins.' },
    { id: 'grand', name: 'Green Streak', pays: '25× your straight-up bet', odds: '1 in 722 spins, holding the number', note: '0 and 00 back to back (either order), with a straight-up bet on the second one.', grand: true },
  ],
};
PROMOS.bac = [
  { id: '4k', name: 'Four of a Kind', pays: '5× your Player or Banker bet', odds: 'about 1 in 2,850 hands', note: 'The first four cards dealt (both hands’ first two) are all the same rank, nines aside.' },
  { id: 'grand', name: 'Four Nines', pays: '100× your Player or Banker bet', odds: 'about 1 in 34,200 hands', note: 'The first four cards are all nines: two naturals of 8, a tie. Your bigger of Player and Banker qualifies.', grand: true },
];
PROMOS.tcp = [
  { id: 'trips', name: 'Three of a Kind', pays: '1× your Ante', odds: '1 in 425 hands', note: 'Your three cards, when you Play.' },
  { id: 'sf', name: 'Straight Flush', pays: '2× your Ante', odds: '1 in 502 hands', note: 'Your three cards, when you Play (the mini royal pays the Grand Bonus instead).' },
  { id: 'grand', name: 'Mini Royal', pays: '25× your Ante', odds: '1 in 5,525 hands', note: 'Ace, King and Queen of the same suit, when you Play.', grand: true },
];
PROMOS.craps = [
  { id: 'p5', name: 'Five-Point Shooter', pays: '5× your Pass Line bet', odds: 'about 1 in 555 shooters', note: 'The shooter makes a fifth different point while you have a Pass Line bet. Standard craps.' },
  { id: 'grand', name: 'All Six Points', pays: '50× your Pass Line bet', odds: 'about 1 in 6,200 shooters', note: 'The shooter makes all six points (4, 5, 6, 8, 9, 10) before sevening out, with your Pass Line bet on the last one. Standard craps.', grand: true },
];
const Promos = {
  jackpot() { return Jackpot.meter(); },
  feed(wagered) { if (wagered > 0) Jackpot.add(m2(wagered * JP_FEED)); }, // every bet at every table grows the shared meter
  // The same hot number for everyone, every day (by the date in UTC); the casino server can announce another one.
  hotNumber(day = Date.now()) { if (Promos.hotOverride && Promos.hotOverride.day === utcDay(day)) return Promos.hotOverride.n; let h = 2166136261; for (const ch of 'altitude-hot-' + utcDay(day)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 38; },
  pay(view, game, id, amount, detail) {
    const P = PROMOS[game].find(p => p.id === id), jp = !!P.grand;
    amount = m2(Math.min(jp ? GRAND_CAP : PROMO_CAP, amount));
    if (!(amount > 0)) return;
    wallet = m2(wallet + amount); econ.promoWon = m2((econ.promoWon || 0) + amount);
    (econ.promoLog = econ.promoLog || []).unshift({ t: Date.now(), game, name: P.name, amount, jp }); econ.promoLog.length = Math.min(econ.promoLog.length, 20);
    save(); updJackpot(); if (view) view.updBank();
    promoBanner(jp ? 'GRAND BONUS!' : 'PROMO WINNER', P.name + (detail ? ' · ' + detail : ''), amount, jp);
  },
  bj(view, hands) { // hands: [{vals, bet, split}] of yours this round
    for (const hd of hands) {
      if (hd.split || hd.vals.length < 2) continue;
      const v = hd.vals, s3 = v.slice(0, 3);
      if (s3.length === 3 && s3.every(c => E.rankOf(c) === 5)) { // rank index 5 is the seven
        if (s3.every(c => E.suitOf(c) === E.suitOf(s3[0]))) this.pay(view, 'bj', 'grand', hd.bet * 100, `${money(hd.bet)} bet`);
        else this.pay(view, 'bj', '777', hd.bet * 5, `${money(hd.bet)} bet`);
      } else if (E.isBJ(v.slice(0, 2)) && E.suitOf(v[0]) === E.suitOf(v[1])) this.pay(view, 'bj', 'sbj', hd.bet * 0.1, `${money(hd.bet)} bet`);
    }
  },
  uth(view, cat, ante) {
    if (cat === 9) this.pay(view, 'uth', 'grand', ante * 100, `${money(ante)} Ante`);
    else if (cat === 8) this.pay(view, 'uth', 'sf', ante * 15, `${money(ante)} Ante`);
    else if (cat === 7) this.pay(view, 'uth', 'q', ante * 3, `${money(ante)} Ante`);
  },
  bac(view, first4, bet) { // the first four cards dealt, and your bigger main bet
    if (!(bet > 0) || first4.length < 4 || !first4.every(c => E.rankOf(c) === E.rankOf(first4[0]))) return;
    if (E.rankOf(first4[0]) === 7) this.pay(view, 'bac', 'grand', bet * 100, `four nines · ${money(bet)} bet`); else this.pay(view, 'bac', '4k', bet * 5, `${money(bet)} bet`);
  },
  tcp(view, hd, ante) {
    if (hd.cat === 5 && hd.ranks[0] === 12 && hd.ranks[1] === 11) this.pay(view, 'tcp', 'grand', ante * 25, `A-K-Q suited · ${money(ante)} Ante`);
    else if (hd.cat === 5) this.pay(view, 'tcp', 'sf', ante * 2, `${money(ante)} Ante`);
    else if (hd.cat === 4) this.pay(view, 'tcp', 'trips', ante, `${money(ante)} Ante`);
  },
  craps(view, made, pass) { // made = different points the shooter has now made; pass = your Pass Line bet that won on it
    if (!(pass > 0)) return;
    if (made === 6) this.pay(view, 'craps', 'grand', pass * 50, `all six points · ${money(pass)} Pass Line`); else if (made === 5) this.pay(view, 'craps', 'p5', pass * 5, `${money(pass)} Pass Line`);
  },
  rou(view, spin, mine) {
    const p = spin.pocket, prev = view.history.length > 1 ? view.history[view.history.length - 2] : null, st = mine['n:' + p] || 0;
    if (!st) { view.prevMine = mine; return; }
    if ((p === 0 && prev === 37) || (p === 37 && prev === 0)) this.pay(view, 'rou', 'grand', st * 25, `0 and 00 back to back · ${money(st)} straight up`);
    else {
      if (p === this.hotNumber() && econ.hotDay !== dayKey(Date.now())) { econ.hotDay = dayKey(Date.now()); this.pay(view, 'rou', 'hot', st * 10, `${R_.label(p)} straight up`); }
      if (prev === p && view.prevMine && view.prevMine['n:' + p]) this.pay(view, 'rou', 'b2b', st * 5, `${R_.label(p)} twice`);
    }
    view.prevMine = mine;
  },
};
// Show a Jackpot hand and pay it.
function showJackpotHand(view, cards) {
  const cat = E.catOf(E.evalHand(cards)), spades = cards.every(c => E.suitOf(c) === 0);
  let amount = 0, name = '', big = false;
  if (cat === 9) { big = spades; amount = Jackpot.win(spades, view.game); name = spades ? 'Royal Flush in spades' : 'Royal Flush'; }
  else if (JP_PAYS[cat]) { amount = JP_PAYS[cat]; name = JP_NAME[cat]; }
  const host = S.el || document.body, el = h('div', 'jphand' + (amount ? ' win' : ''));
  el.innerHTML = `<span>Jackpot hand</span><div>${cards.map(c => cardSVG(c)).join('')}</div><b>${amount ? `${name} · +${money(amount)}` : 'No win'}</b>`;
  host.appendChild(el); setTimeout(() => el.classList.add('show'), 20); setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, amount ? 4200 : 2200);
  if (!amount) return;
  if (view.sess) { view.sess.jp = m2(view.sess.jp + amount); view.renderSess(); }
  wallet = m2(wallet + amount); econ.jpWon = m2((econ.jpWon || 0) + amount); econ.promoWon = m2((econ.promoWon || 0) + amount);
  (econ.promoLog = econ.promoLog || []).unshift({ t: Date.now(), game: view.game, name: 'Jackpot hand: ' + name, amount, jp: cat === 9 }); econ.promoLog.length = Math.min(econ.promoLog.length, 20);
  save(); view.updBank();
  if (cat === 9) promoBanner(spades ? 'ALTITUDE JACKPOT!' : 'MAJOR JACKPOT!', name, amount, true); else if (cat >= 7) promoBanner('JACKPOT HAND', name, amount, false); else Snd.win();
}
// The casino's side of the developer console: this game reports its money and any solo table to the server every few
// seconds, and carries out what the console asks (money changes, a solo table's settings, messages).
const House = {
  soloTable() { const v = S.game; if (!v || !v.solo || !v.conn.lobby) return null; return v.conn.lobby.tables.values().next().value || null; },
  report() {
    const c = Jackpot.conn(); if (!c) return; const v = S.game, t = this.soloTable();
    c.send({ t: 'rep', cash: wallet, chips: m2(chipsTotal(chips) + (v ? v.myChips() : 0)), debt: econ.debt || 0, savings: econ.savings || 0, save: (curSave() || {}).name || '', jpBet: !!settings.jpBet, game: v ? v.game : '', solo: t ? t.adminView(12) : null });
  },
  apply(m) {
    if (m.op === 'table') { const t = this.soloTable(); if (t) t.adminCmd(m.cmd || {}); return; }
    const v = +m.value || 0, upd = () => { save(); if (S.game) S.game.updBank(); else renderLobby(); };
    if (m.op === 'cash') { wallet = Math.max(0, m2(m.set ? v : wallet + v)); upd(); }
    else if (m.op === 'debt') { econ.debt = Math.max(0, m2(m.set ? v : (econ.debt || 0) + v)); upd(); }
    else if (m.op === 'savings') { econ.savings = Math.max(0, m2(m.set ? v : (econ.savings || 0) + v)); upd(); }
  },
  notice(text) { if (text) promoBanner('FROM THE CASINO', String(text), 0, false); },
  hot(h) { Promos.hotOverride = h && h.day ? { day: h.day, n: h.n } : null; },
};
setInterval(() => House.report(), 5000);
// The phone and browser version: the server has a newer version than this page. Reloading is safe at any moment:
// saves are already written, and a seat at a table is held while the page comes back.
function showUpdateBar(v) {
  if (document.querySelector('.webupd')) return;
  const b = h('button', 'webupd', `<b>Update ready</b> Version ${esc(v)} is out. Tap to refresh.`);
  b.onclick = () => { flushNow(); location.reload(); }; document.body.appendChild(b);
}
// iPhone/iPad Safari keeps a website's saves safest once it's on the home screen; say so once.
function homeScreenTip() {
  if (!WEB || raw.get('a2hs', false)) return; const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone || !(ios || /Android/.test(navigator.userAgent))) return; raw.set('a2hs', true);
  const tip = () => { if (!$('#modal').classList.contains('hidden') || S.game) return setTimeout(tip, 3000); toast(ios ? 'Tip: tap Share, then “Add to Home Screen”, to keep Altitude Casino like an app. Your saves stay on this phone.' : 'Tip: open the browser menu and choose “Add to Home screen” (or Install app) to keep Altitude Casino like an app.', true); };
  setTimeout(tip, 2500);
}
const jpMoney = () => money(Math.floor(Promos.jackpot())); // the meter climbs by cents; it's shown in whole dollars
function updJackpot() { document.querySelectorAll('.jpv').forEach(el => { el.textContent = jpMoney(); }); }
function promoBanner(title, sub, amount, big) {
  const host = S.el && S.game ? S.el : document.body, b = h('div', 'promo' + (big ? ' big' : ''));
  b.innerHTML = `<div class="pr-t">${title}</div><div class="pr-s">${esc(sub)}</div>${amount ? `<div class="pr-a">+${money(amount)} <small>cash</small></div>` : ''}${big ? Array.from({ length: 24 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 6) * 0.12}s;--r:${(i * 53) % 360}deg"></i>`).join('') : ''}`;
  host.appendChild(b); Snd.jackpot(big);
  setTimeout(() => b.classList.add('show'), 20); setTimeout(() => { b.classList.remove('show'); setTimeout(() => b.remove(), 500); }, big ? 6500 : 3600);
}
function promosHTML() {
  const hot = Promos.hotNumber(), claimed = econ.hotDay === dayKey(Date.now());
  const sec = (g, title) => `<h4>${title}</h4><div class="prl">${PROMOS[g].map(p => `<div class="pri${p.grand ? ' jp' : ''}"><b>${p.name}</b><span class="pp">${p.pays}</span><span class="po">${p.odds}</span><p>${p.note}</p></div>`).join('')}</div>`;
  const o = jackpotOdds(Jackpot.meter()), L = Jackpot.st().last, one = w => `1 in ${Math.round(JP_HANDS / w).toLocaleString()}`;
  return `<div class="jpbox"><span>Altitude Jackpot</span><b class="jpv">${jpMoney()}</b><small>One jackpot for the whole casino, shared by every player · grows with every bet at every table · starts again at ${money(JP_SEED)}${L ? ` · last won by ${esc(L.name)}: ${money(L.amount)}` : ''}</small></div>
    <h4>The Jackpot bet</h4><p>Switch on <b>Jackpot ${money(JP_BET)}</b> beside your chips at any table. Every ${OPEN('craps') ? 'hand, spin or come-out roll' : 'hand or spin'} you play then costs ${money(JP_BET)} in cash and gets you a <b>Jackpot hand</b>: five cards from a fresh deck, shown when the round ends. ${Math.round(JP_CUT * 100)}% of every Jackpot bet goes on the meter.</p>
    <div class="scroll"><table class="t"><tr><th>Jackpot hand</th><th>Pays (cash)</th><th>Odds</th></tr>
      <tr><td><b>Royal Flush in spades</b></td><td><b>The Altitude Jackpot</b></td><td>${one(1)}</td></tr>
      <tr><td>Any other Royal Flush</td><td>Major: ${Math.round(JP_MAJOR * 100)}% of the jackpot</td><td>${one(3)}</td></tr>
      ${[8, 7, 6, 5, 4, 3].map(c => `<tr><td>${JP_NAME[c]}</td><td>${money(JP_PAYS[c])}</td><td>${one(JP_WAYS[c])}</td></tr>`).join('')}</table></div>
    <p class="note">A Jackpot hand wins something ${one(Object.values(JP_WAYS).reduce((a, b) => a + b, 0))} times. Exact odds over all 2,598,960 possible hands.</p>
    <p class="note">Promotions pay in <b>cash</b>, on top of the normal payout, at any table limit (capped at ${money(PROMO_CAP)}; Grand Bonuses at ${money(GRAND_CAP)}).</p>
    <div class="hotnum">Today’s hot number: <span class="rn ${R_.color(hot)} big">${R_.label(hot)}</span>${claimed ? '<em>Already hit for you today</em>' : ''}</div>
    ${sec('bj', 'Blackjack')}${sec('uth', 'Ultimate Texas Hold’em')}${sec('rou', 'Roulette')}${OPEN('craps') ? sec('craps', 'Craps') : ''}${OPEN('bac') ? sec('bac', 'Baccarat') : ''}${sec('tcp', 'Three Card Poker')}
    ${(econ.promoLog || []).length ? `<h4>Your recent wins</h4><div class="scroll"><table class="t">${econ.promoLog.map(l => `<tr><td>${new Date(l.t).toLocaleDateString()}</td><td>${esc(l.name)}</td><td class="pos">+${money(l.amount)}</td></tr>`).join('')}</table></div>` : ''}
    <p class="note">Promotions make winning nights a little more likely, not certain.</p>`;
}

/* =====================================================================
   Modals: rules, odds, strategy, stats, settings, cashier
   ===================================================================== */
function openModal(title, tabs, first = 0, opts = {}) {
  const m = $('#modal'); m.classList.remove('hidden'); m.dataset.locked = opts.locked ? 1 : '';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="sh-h"><h3>${title}</h3>${opts.locked ? '' : '<button class="btn-o" data-x>Close</button>'}</div><div class="sh-b">${tabs.length > 1 ? `<div class="tabs">${tabs.map((t, i) => `<button class="tab${i ? '' : ' on'}" data-i="${i}">${t.name}</button>`).join('')}</div>` : ''}<div class="tb"></div></div></div>`;
  const tb = m.querySelector('.tb');
  const show = i => { tb.innerHTML = tabs[i].html(); m.querySelectorAll('.tab').forEach((b, j) => b.classList.toggle('on', i === j)); if (tabs[i].after) tabs[i].after(tb); };
  m.querySelectorAll('.tab').forEach(b => b.onclick = () => show(+b.dataset.i));
  const x = m.querySelector('[data-x]'); if (x) x.onclick = () => closeModal(); m.onclick = e => { if (e.target === m) closeModal(); };
  show(Math.min(first, tabs.length - 1)); (x || m.querySelector('input,button')).focus();
}
function closeModal(force) { const m = $('#modal'); if (m.dataset.locked && !force) return; m.dataset.locked = ''; m.classList.add('hidden'); m.innerHTML = ''; }
const upName = v => v === 11 ? 'A' : v;

// Double Down Madness strategy: worked out by the coach for every first card and total.
function ddmStrategyHTML() {
  const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], C = (rk, s) => rk + 13 * s, rk = v => v === 11 ? 12 : v === 10 ? 8 : v - 2, LET = { hit: 'H', stand: 'S', double: 'D' };
  const cell = (cards, u) => { const L = LET[E.ddmAdvise(cards, C(rk(u), 2), { hit: true, double: true, stand: cards.length > 1 }).best]; return `<div class="g-${L}">${L}</div>`; };
  const head = `<div class="g-h"></div>${ups.map(u => `<div class="g-h">${upName(u)}</div>`).join('')}`;
  const grid = rows => `<div class="scroll"><div class="grid" style="grid-template-columns:54px repeat(10,minmax(28px,1fr));min-width:380px">${head}${rows}</div></div>`;
  let one = ''; for (const k of [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) one += `<div class="g-h">${k === 11 ? 'A' : k}</div>${ups.map(u => cell([C(rk(k), 0)], u)).join('')}`;
  const hard = t => t <= 11 ? [C(rk(Math.floor(t / 2)), 0), C(rk(t - Math.floor(t / 2)), 1)] : [C(8, 0), C(rk(t - 10), 1)];
  let hr = ''; for (let t = 20; t >= 4; t--) { const cs = hard(t); hr += `<div class="g-h">${t}</div>${ups.map(u => cell(cs, u)).join('')}`; }
  let sr = ''; for (let k = 9; k >= 2; k--) sr += `<div class="g-h">${k},A</div>${ups.map(u => cell([C(rk(k), 0), C(12, 1)], u)).join('')}`;
  return `<p>Double Down Madness strategy, worked out by the coach for these rules (one card to start, double any time, dealer 22 pushes, suited blackjack 2 to 1). Rows are your hand; columns are the dealer’s up card. A double here means “double, then keep playing”: look the new total up again.</p>
  <div class="legend"><span><i class="g-H"></i>Hit</span><span><i class="g-S"></i>Stand</span><span><i class="g-D"></i>Double</span></div>
  <h4>Your first card</h4>${grid(one)}<h4>Hard totals</h4>${grid(hr)}<h4>Soft totals (an Ace after your first card)</h4>${grid(sr)}
  <p class="note">A first-card Ace gets only one more card, so its row is the whole decision. Never take insurance.</p>`;
}
// What makes each variant different, shown above the standard rules.
function bjVariantRulesHTML(r) {
  const v = E.bjVariant(r), tbl = rows => `<div class="scroll"><table class="t"><tr><th>Hand</th><th>Pays</th></tr>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></div>`;
  if (v === 'free') return `<h4>Free Bet Blackjack</h4><ul>
    <li><b>Free doubles</b> on any hard 9, 10 or 11 (your first two cards, also after a split). The dealer puts a “FREE” button beside your bet instead of taking your chips. If the hand wins, the free bet is paid as if it were real money; if it loses or pushes, you lose nothing on it.</li>
    <li><b>Free splits</b> on every pair except ten-value cards, up to four hands (Aces included, one card each). The new hand plays on a free bet. Tens can still be split with your own money. Any other double costs real chips as usual.</li>
    <li><b>The catch: dealer 22 pushes.</b> If the dealer finishes on exactly 22, every hand still in play is a push instead of a win. A blackjack is paid before that, so it is never affected.</li>
    <li>Six decks, dealer hits soft 17, blackjack pays 3 to 2, no surrender. Insurance is offered as usual.</li>
    <li><b>Push 22</b> side bet (up to your main bet) wins when the dealer’s final hand is exactly 22, whatever happens to your hand: <b>50 to 1</b> if every dealer card is one suit, <b>20 to 1</b> if they are all one color, <b>8 to 1</b> for any other 22. It loses to a dealer blackjack. The dealer always finishes the hand when someone has this bet.</li>
    <li><b>Pot of Gold</b> side bet (up to your main bet): every free double and free split you take on that spot drops a gold coin in your pot. ${E.POG_PAYS.map((v, n) => n ? `${n} coin${n > 1 ? 's' : ''} pay${n > 1 ? '' : 's'} <b>${v.toLocaleString()} to 1</b>` : '').filter(Boolean).join(', ')}. It pays whether your hands win or lose; with no coins, or against a dealer blackjack, it loses.</li></ul>
    <p class="note">Rules as in Colorado’s Free Bet Blackjack regulation (Push 22 pay schedule A) and New Jersey’s free bet rules.</p>`;
  if (v === 'dx') return `<h4>Double Exposure</h4><ul>
    <li>Both of the dealer’s cards are dealt <b>face up</b>, so you always know exactly what you are playing against. There is no hole card, no peek and no insurance.</li>
    <li>In return, the <b>dealer wins every tie</b> (your 20 against the dealer’s 20 loses), except that a blackjack beats a dealer blackjack.</li>
    <li>Blackjack pays <b>even money</b>. A dealer blackjack beats everything else immediately.</li>
    <li>Double down only on a hard 9, 10 or 11 (after a split too). Split a pair once. No surrender. Six decks; the dealer stands on all 17s.</li></ul>`;
  if (v === 'ddm') { const M = E.MMM_PAYS;
    return `<h4>Double Down Madness</h4><ul>
    <li>You get <b>one card</b> to start; the dealer gets two (one face down) and checks for blackjack with an Ace or ten showing. A dealer blackjack takes your bet before you play.</li>
    <li><b>Double down on any card, as many times as you like.</b> A double matches everything already riding on the hand, so $25 becomes $50, then $100, then $200. Unlike normal blackjack, you keep playing after a double: hit, stand or double again.</li>
    <li>You can stand once you hold two cards. If your first card is an <b>Ace</b>, a hit or a double gets exactly one more card, then the hand stands.</li>
    <li><b>Blackjack</b> is an Ace and a ten-value card as your first two cards, paid at once on the whole wager: <b>2 to 1 if suited</b>, 3 to 2 otherwise. Any other 21 pays 1 to 1.</li>
    <li><b>Dealer 22 pushes</b> every hand still in play (not a blackjack, which is already paid). The dealer hits soft 17. No splits, no surrender, no even money. Insurance costs half your bet and pays 2 to 1.</li></ul>
    <h4>Side bets (up to your main bet)</h4>
    <p><b>Push 22</b>: the dealer finishes on exactly 22: 50 to 1 all one suit, 20 to 1 all one color, 8 to 1 any other 22. The dealer always finishes the hand for it.</p>
    <p><b>Matchmaker Madness</b>: your first card against the dealer’s up card.</p>
    ${tbl([['Suited Aces', M.aces + ' to 1'], ['Suited pair', M.suitedPair + ' to 1'], ['Pair', M.pair + ' to 1'], ['Same suit', M.flush + ' to 1']])}
    <p><b>War is Madness</b>: your first card outranks the up card (2 low, Ace high; J beats 10): pays 1 to 1. A tie loses.</p>
    <p class="note">Rules from Nevada’s Double Down Madness rules of play and South Dakota rule 20:18:15:30.20 (paytable 1). Side-bet pay tables as dealt in Las Vegas.</p>`; }
  if (v === 'match') { const T = E.MATCH_PAYS[r.decks] || E.MATCH_PAYS[6], P = E.BJM_PAYS;
    return `<h4>Blackjack Match side bets</h4><p>Standard blackjack, with two optional bets in the small circles beside your spot. Each needs a main bet first.</p>
    <h4>Blackjack Match ($1 to $${E.BJM_MAX})</h4><p>Your first two cards must hold an Ace, or the bet loses straight away. It is settled once the dealer has checked for blackjack, and only the top result pays:</p>
    ${tbl([['You and the dealer: same suited Ace-King', P.akMatch.toLocaleString() + ' to 1'], ['You and the dealer: the same suited blackjack', P.match.toLocaleString() + ' to 1'], ['You and the dealer: both suited blackjacks', P.bothSuited + ' to 1'], ['You and the dealer: both blackjack', P.both + ' to 1'], ['Your suited blackjack', P.suited + ' to 1'], ['Your blackjack', P.bj + ' to 1'], ['Any Ace', P.ace + ' to 1']])}
    <h4>Match the Dealer</h4><p>Up to your main bet. Each of your first two cards that matches the dealer’s up card pays: same rank is a “match”, same rank and suit is a “suited match”. Settled as soon as the cards are out. ${r.decks}-deck pay table:</p>
    ${tbl([['Two suited matches', T.s2 + ' to 1'], ['A suited match and a match', T.s1o1 + ' to 1'], ['Two matches', T.o2 + ' to 1'], ['One suited match', T.s1 + ' to 1'], ['One match', T.o1 + ' to 1']])}
    <p class="note">Blackjack Match uses Pennsylvania’s paytable A (58 Pa. Code §633c.10), with the progressive prizes fixed at the jackpot’s $10,000 starting value. Match the Dealer uses the Washington State Gambling Commission’s pay tables.</p>`; }
  return '';
}
function bjRulesHTML(r) {
  if (E.bjVariant(r) === 'ddm') return bjVariantRulesHTML(r) + `<p class="note">Keyboard: H hit · S stand · D double · Space deal · I / N insurance.</p>`;
  if (E.bjVariant(r) === 'dx') return bjVariantRulesHTML(r) + `<h4>Payouts and play</h4><ul><li>Cards 2–10 count face value, J/Q/K count 10, an Ace counts 1 or 11.</li><li>Winning hands pay 1 to 1. A hand over 21 busts and loses at once.</li><li>A 21 made after a split is not a blackjack.</li></ul><p class="note">Keyboard: H hit · S stand · D double · P split · Space deal.</p>`;
  return bjVariantRulesHTML(r) + bjStdRulesHTML(r);
}
function bjStdRulesHTML(r) {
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
function bjSideOddsHTML(r) {
  const ks = E.BJ_VARIANTS[E.bjVariant(r)].sides; if (!ks.length) return '';
  const rows = ks.map(k => {
    const e = E.bjSideEdge(k, r.decks, r.h17);
    let hit = '';
    if (k === 'p22') hit = pct(E.push22Odds(r.h17).any, 2) + ' of hands'; else if (k === 'pog') hit = pct(E.pogOdds().any, 2) + ' of hands';
    else if (k === 'mmm' || k === 'war') { const o = E.sideOdds((p, d) => (k === 'mmm' ? E.mmmResult : E.warResult)(p[0], d[0]), r.decks); hit = pct(o.hits.reduce((a, x) => a + x.p, 0), 2) + ' of hands'; }
    else { const o = k === 'bjm' ? E.sideOdds(E.bjMatchResult, r.decks, 2) : E.sideOdds((p, d) => E.matchResult(p, d[0], r.decks), r.decks); hit = pct(o.hits.reduce((a, x) => a + x.p, 0), 2) + ' of hands'; }
    return `<tr><td>${E.BJ_SIDES[k].name}</td><td>${hit}</td><td class="neg">${e.toFixed(2)}%</td></tr>`;
  }).join('');
  return `<h4>Side bets</h4><div class="scroll"><table class="t"><tr><th>Bet</th><th>Wins</th><th>House edge</th></tr>${rows}</table></div>
    <p class="note">${ks.includes('p22') ? 'Push 22 is worked out exactly from the dealer’s drawing odds; the dealer finishes on 22 in 7.36% of hands, matching the Wizard of Odds’ 7.35%.' : `Worked out exactly over every possible deal from a ${r.decks}-deck shoe. Match the Dealer comes to 4.06% with six decks, the same as the published figure.`}</p>${ks.includes('pog') ? pogOddsHTML() : ''}`;
}
// Pot of Gold: how often each number of coins comes, exact for the six-deck shoe.
function pogOddsHTML() {
  const o = E.pogOdds(), f = E.pogOdds(true), one = q => q > .01 ? pct(q, 1) : '1 in ' + (1 / q > 1e5 ? Math.round(1 / q / 1000) * 1000 : Math.round(1 / q)).toLocaleString();
  return `<h4>Pot of Gold</h4><div class="scroll"><table class="t"><tr><th>Coins</th><th>Pays</th><th>How often</th></tr>${o.p.slice(1).map((q, i) => `<tr><td>${i + 1}</td><td>${E.POG_PAYS[i + 1].toLocaleString()} to 1</td><td>${one(q)}</td></tr>`).join('')}</table></div>
    <p class="note">Worked out for the six-deck shoe with the coach’s plays. The coach plays for your main bet: if you care about the pot, split 5s instead of doubling them, and the house edge on this bet drops to ${f.edge.toFixed(1)}%.</p>`;
}
function bjOddsHTML(r) {
  const v = E.bjVariant(r);
  if (v === 'free' || v === 'dx' || v === 'ddm') {
    const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    return `<div class="edge">House edge with the coach’s strategy<br><b>${E.bjEdge(r).toFixed(2)}%</b> <span class="note">of each initial bet</span></div>
    <p>${v === 'free' ? 'Free doubles and free splits are worth a lot to you, and the dealer’s 22 push takes it back: the dealer finishes on exactly 22 in about 7.4% of hands, turning wins into pushes. Over 10 million simulated hands at this table the house kept 1.05% ± 0.07%, matching the Wizard of Odds’ published 1.04%.'
      : v === 'ddm' ? 'Doubling again and again is worth a lot when you are ahead, and a suited blackjack pays 2 to 1; the dealer’s 22 push and losing the second card you would normally get take it back. Over 10 million simulated six-deck hands, played by the coach, the house kept 0.94% ± 0.11% of each starting bet (eight decks: 1.03%). The infinite-deck calculation gives 1.09%.'
      : 'Seeing both dealer cards is a big advantage; losing every tie and getting only even money for a blackjack takes it back. Over 10 million simulated hands at this table the house kept 0.71% ± 0.07%.'}</p>
    <h4>The coach</h4><p>The coach works out the expected value of every play from scratch for these rules${v === 'dx' ? ', using both dealer cards' : v === 'ddm' ? ', including when to double again' : ', knowing which of your money is free'}, and suggests the best one.</p>
    ${v === 'free' || v === 'ddm' ? `<h4>What the dealer ends up with</h4><div class="scroll"><table class="t"><tr><th>Up-card</th><th>17</th><th>18</th><th>19</th><th>20</th><th>21</th><th>22 (push)</th><th>Bust</th></tr>${ups.map(u => `<tr><td>${upName(u)}</td>${E.dealerFromUp(u, r.h17, true).map((p, j) => `<td${j >= 5 ? ' style="color:#fff3c4;font-weight:700"' : ''}>${pct(p, 1)}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}
    ${bjSideOddsHTML(r)}`;
  }
  return bjStdOddsHTML(r) + bjSideOddsHTML(r);
}
function bjStdOddsHTML(r) {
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
  const v = E.bjVariant(r);
  if (v === 'dx') return `<p>In Double Exposure there is no single chart: the right play depends on the dealer’s whole hand, not just one card. The coach works it out for every hand. A few rules of thumb:</p><ul><li>Against a dealer stiff (12 to 16) stand on most totals and double aggressively.</li><li>Against a dealer 17 to 20, hit until you beat it: a tie loses, so standing on an equal total is never right.</li><li>Never stand on a total below the dealer’s made hand.</li></ul>`;
  if (v === 'ddm') return ddmStrategyHTML();
  const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; const C = (rk, s) => rk + 13 * s, LET = { hit: 'H', stand: 'S', double: 'D', split: 'P', surrender: 'R' };
  const upCard = u => u === 11 ? 12 : u === 10 ? 8 : u - 2;
  const cell = (cards, u, a) => { const code = v === 'free' ? LET[E.bjAdvise(r, cards, [upCard(u)], Object.assign({ hit: true, double: true, split: true, surrender: false }, a || {}), { r: 1, f: 0 }).best] : E.bjStrategy(cards, u, r, a || { double: true, split: true, surrender: r.surrender }); const t = E.bjTotal(cards).total, pr = E.bjVal(cards[0]) === E.bjVal(cards[1]);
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
  return `<p>${v === 'free' ? 'Free Bet strategy, worked out by the coach for these rules: free doubles on 9–11, free splits, and dealer 22 pushing. Note how often it splits and doubles, because those are free.' : `This is exactly what the Coach uses: multi-deck basic strategy for ${r.h17 ? 'H17' : 'S17'}, ${r.das ? 'DAS' : 'no DAS'}${r.surrender ? ', late surrender' : ''}.`} Rows are your hand; columns are the dealer’s up-card.</p>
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

const LIMITS = Host.LIMITS; // the host's table limits are the only ones
function tile(v, l, cls = '') { return `<div><b class="${cls}">${v}</b><span>${l}</span></div>`; }
const sgn = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const signed = v => (v > 0 ? '+' : '') + money(v);
function bjStatsHTML() {
  const s = stats.bj; const n = s.hands || 1;
  return `<div class="tiles">${tile(s.rounds.toLocaleString(), 'Rounds played')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total wagered')}
  ${tile(s.coachN ? pct(s.coachOK / s.coachN, 1) : '–', 'Basic-strategy accuracy')}</div>
  <h4>Hands</h4><div class="scroll"><table class="t"><tr><th>Outcome</th><th>Count</th><th>Your rate</th><th>Typical</th></tr>
  <tr><td>Won (incl. blackjacks)</td><td>${s.win}</td><td>${pct(s.win / n, 1)}</td><td>42.4%</td></tr><tr><td>Lost (incl. surrenders)</td><td>${s.lose}</td><td>${pct(s.lose / n, 1)}</td><td>49.4%</td></tr>
  <tr><td>Pushed</td><td>${s.push}</td><td>${pct(s.push / n, 1)}</td><td>8.2%</td></tr><tr><td>Blackjacks paid</td><td>${s.bj}</td><td>${pct(s.bj / n, 2)}</td><td>4.4%</td></tr>
  <tr><td>Busted</td><td>${s.bust}</td><td>${pct(s.bust / n, 1)}</td><td>12.8%</td></tr><tr><td>Doubles</td><td>${s.dbl}</td><td>${pct(s.dbl / n, 1)}</td><td>10.6%</td></tr>
  <tr><td>Splits</td><td>${s.split}</td><td>${pct(s.split / n, 1)}</td><td>2.7%</td></tr><tr><td>Surrenders</td><td>${s.sur}</td><td>${pct(s.sur / n, 1)}</td><td>5.0%</td></tr></table></div>
  <p class="note">Typical rates are from our 20-million-round basic-strategy simulation of this table. Best round ${signed(s.best)} · worst round ${signed(s.worst)} · insurance taken ${s.ins}×.</p>
  ${s.sides && Object.keys(s.sides).length ? `<h4>Side bets</h4><div class="scroll"><table class="t"><tr><th>Bet</th><th>Played</th><th>Won</th><th>Result</th></tr>${Object.entries(s.sides).map(([k, x]) => `<tr><td>${E.BJ_SIDES[k] ? E.BJ_SIDES[k].name : k}</td><td>${x.n}</td><td>${x.wins} (${pct(x.wins / (x.n || 1), 1)})</td><td class="${sgn(x.net)}">${signed(x.net)}</td></tr>`).join('')}</table></div>` : ''}`;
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
function rouOddsTabs(r) {
  const sm = E.ROU.straightMax(r), rows = [
    ['Straight up', 'n:17', 'One number, chip in the middle of it'], ['Split', 's:17-20', 'Two numbers side by side, chip on the line between'], ['Street', 'st:6', 'Three numbers in a row, chip on the outside line'],
    ['Corner', 'c:17', 'Four numbers in a square, chip where the lines cross'], ['Top line', 'top', '0, 00, 1, 2 and 3, chip on the corner of 0 and 1'], ['Six line', 'l:6', 'Two rows of three, chip on the outside corner'],
    ['Dozen', 'doz:2', '1–12, 13–24 or 25–36'], ['Column', 'col:2', 'A long row of 12, on the “2 to 1” box'], ['Red / Black · Odd / Even · 1–18 / 19–36', 'red', 'Even money']];
  return [
    { name: 'Bets & payouts', html: () => `<div class="edge">House edge on almost every bet<br><b>5.26%</b> <span class="note">2 green pockets in 38. The top line costs 7.89%.${r.surrender ? ' Even-money bets cost 2.63% here (surrender).' : ''}</span></div>
      <div class="scroll"><table class="t"><tr><th>Bet</th><th>Covers</th><th>Pays</th><th>Wins</th><th>House edge</th></tr>
      ${rows.map(([n, k, d]) => { const c = E.ROU.cover(k).length; return `<tr><td><b>${n}</b><br><span class="note">${d}</span></td><td>${c}</td><td>${E.ROU.pays(k)} to 1</td><td>${c} in 38 · ${pct(c / 38, 1)}</td><td class="${k === 'top' ? 'neg' : ''}">${(E.ROU.edge(k, r) * 100).toFixed(2)}%</td></tr>`; }).join('')}</table></div>
      <p>Why 5.26%: a bet on k numbers pays 36/k − 1 to 1. That would be a fair bet on a wheel with 36 pockets; the 0 and the 00 make it 38. Bet $1 on every number and you get $36 back for $38, every spin.</p>
      <p class="note">Verified in our tests: all 161 possible bets settled against all 38 pockets, and 2 million spins through this table’s own engine landed within normal chance of the exact edge.</p>` },
    { name: 'How to play', html: () => `<h4>A spin</h4><ul><li>Pick a chip from your rack and click the layout. Click inside a number to bet it straight up; click a line or a corner to cover two, three, four or six numbers. Right-click a bet, or press and hold it on a phone, to take it back.</li>
      <li>Press <b>Spin</b> (or Space). The dealer calls “no more bets”, spins the wheel one way and the ball the other. When the ball settles, the winning number gets the dolly (the marker), losing bets are swept and winners are paid where they lie.</li>
      <li><b>Rebet</b> repeats your last spin’s bets; <b>Double</b> doubles everything on the layout.</li>
      <li>The <b>racetrack</b> under the layout is the wheel laid out flat. Click a number on it to bet that number and the two pockets on each side of it on the wheel: five straight-up bets of one chip each, what regulars call “17 and the neighbours”. (On a phone, the racetrack is hidden to keep the layout readable.)</li></ul>
      <h4>This table’s limits</h4><ul><li>Inside bets (numbers, splits, streets, corners, lines) must add up to at least <b>${money(r.min)}</b> per spin. Each chip can be as small as $1.</li>
      <li>Each outside bet (dozens, columns, colors, odd/even, high/low) must be at least <b>${money(r.min)}</b> and at most <b>${money(r.max)}</b>.</li>
      <li>Straight up is limited to <b>${money(sm)}</b>, a split to ${money(sm * 2)}, a street to ${money(sm * 3)}, and so on: the same top payout for every inside bet.</li></ul>
      <h4>The wheel</h4><p>38 pockets in this order, clockwise: ${E.ROU.WHEEL.map(n => `<span class="rn ${E.ROU.color(n)} sm">${E.ROU.label(n)}</span>`).join(' ')}</p>
      <p class="note">On a double-zero wheel, pockets opposite each other differ by one (27 is across from 28), and 0 sits across from 00. The layout is in number order; the wheel spreads colors, odds and evens so neighbours alternate.</p>` },
    { name: 'The math', html: () => `<h4>What to expect</h4><div class="tiles">
      <div><b>${money(60 * r.min * 0.0526)}</b><span>Average cost of an hour at ${money(r.min)} a spin (about 60 spins)</span></div>
      <div><b>36.2%</b><span>Chance a given number does not come up in 38 spins</span></div>
      <div><b>${pct(Math.pow(20 / 38, 5), 1)}</b><span>Chance of 5 non-reds in a row</span></div>
      <div><b>1 in 1,444</b><span>A chosen number hits twice in a row</span></div></div>
      <h4>The wheel has no memory</h4><p>After ten reds in a row, black is still 18 in 38 (47.4%). “Hot” and “cold” numbers on the board are only a record of what happened; they do not change what happens next. Betting systems like the Martingale (double after every loss) change how your results are spread, not the 5.26% you pay on every dollar bet.</p>
      <h4>Spread vs. edge</h4><p>Every bet costs the same in the long run, but they feel very different: an even-money bet wins almost half the time in small amounts; a straight-up bet loses 37 times in 38 and pays big once. Over 100 spins of $10 on red, two-thirds of sessions end between −$150 and +$50.</p>` },
  ];
}
function rouStatsHTML() {
  const s = stats.rou, n = s.spins || 0, hot = [...Array(38).keys()].sort((a, b) => s.hits[b] - s.hits[a]).slice(0, 6).filter(p => s.hits[p]);
  return `<div class="tiles"><div><b>${n.toLocaleString()}</b><span>Spins played</span></div><div><b class="${sgn(s.net)}">${signed(s.net)}</b><span>Result</span></div>
    <div><b>${money(s.wagered)}</b><span>Total bet</span></div>
    <div><b>${n ? pct(s.wins / n, 0) : '—'}</b><span>Spins that won money</span></div><div><b>${money(s.bigWin)}</b><span>Biggest single win</span></div>
    <div><b>${s.straight}</b><span>Straight-up hits</span></div><div><b>${money(econ.promoWon || 0)}</b><span>Promotions won (all games)</span></div></div>
    ${n ? `<h4>Colors you’ve seen</h4><p>Red ${s.red} (${pct(s.red / n, 1)}) · Black ${s.black} (${pct(s.black / n, 1)}) · Green ${s.green} (${pct(s.green / n, 1)}). Expected: 47.4% · 47.4% · 5.3%.</p>
    <h4>Your most frequent numbers</h4><p>${hot.map(p => `<span class="rn ${E.ROU.color(p)}">${E.ROU.label(p)}</span> ×${s.hits[p]}`).join(' &nbsp; ')}</p>` : '<p class="note">Play a few spins to see your numbers here.</p>'}`;
}
function openStats(first) {
  const tabs = [{ name: 'Blackjack', g: 'bj', html: bjStatsHTML }, { name: "Hold'em", g: 'uth', html: uthStatsHTML }, { name: 'Roulette', g: 'rou', html: rouStatsHTML }, { name: 'Baccarat', g: 'bac', html: bacStatsHTML }, { name: '3 Card Poker', g: 'tcp', html: tcpStatsHTML }, { name: 'Joker Wild', g: 'djw', html: djwStatsHTML }, { name: 'Card Flush', g: 'hcf', html: hcfStatsHTML }, { name: 'Pai Gow', g: 'pgp', html: pgStatsHTML }, { name: 'Summit Stud', g: 'smt', html: smStatsHTML }, { name: 'Craps', g: 'craps', html: crapsStatsHTML }, { name: 'Slots', g: 'slots', html: slotStatsHTML }, { name: 'Poker', g: 'poker', html: pokerStatsHTML }, { name: 'Bankroll', html: bankChartHTML, after: el => { const b = el.querySelector('#st-reset'); if (b) b.onclick = () => { stats = freshStats(); save(); closeModal(); toast('Statistics reset.', true); renderLobby(); }; } }];
  for (const g of E.PROG.closed) { const i = tabs.findIndex(t => t.g === g), x = stats[g]; if (i >= 0 && !(x && (x.hands || x.rolls || x.rounds))) tabs.splice(i, 1); } // a closed game keeps its page only if you've played it
  const fi = tabs.findIndex(t => t.g === first); if (fi > 0) tabs.unshift(tabs.splice(fi, 1)[0]);
  if (SLOT) tabs.unshift({ name: 'Graphs', html: () => graphsHTML(), after: wireGraphs });
  openModal('Your statistics', tabs, first && first !== 'bj' ? 1 : 0);
}
/* =====================================================================
   Money screens: chip stacks, cashier cage, sitting down, options
   ===================================================================== */
const DEN_SHOW = [0.5, 1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000];
// A real-looking stack seen from slightly above: round chips with edge inserts that wrap around the rim,
// each chip turned a little differently, shaded like a cylinder, with the value on the top chip's face.
const lighten = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = c => Math.round(c + (255 - c) * k); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
function stackHTML(d, n, max = 6) {
  if (!n) return `<span class="stk ghost"><svg viewBox="0 0 30 16" width="30" height="16" aria-hidden="true"><ellipse cx="15" cy="9" rx="13.5" ry="5.6" fill="rgba(0,0,0,.18)" stroke="rgba(255,240,210,.22)" stroke-width="1" stroke-dasharray="2.5 2.5"/></svg></span>`;
  const D = DENOMS.find(x => x.v === d) || { c: '#d9b552', e: '#fff3c4', t: '#3a2600' }, coin = d === 0.5;
  const k = Math.min(n, max), cnt = Math.max(k, 1), W = coin ? 22 : 30, rx = W / 2, ry = coin ? 4.2 : 5.6, th = coin ? 2.4 : 4.2;
  const H = +(ry * 2 + th * cnt + 1.5).toFixed(1); let g = '';
  for (let j = 0; j < cnt; j++) {
    const yt = H - 1 - ry - th * (j + 1);
    const edge = `M0 ${yt.toFixed(2)}v${th}a${rx} ${ry} 0 0 0 ${W} 0v${-th}z`;
    g += `<path d="${edge}" fill="${D.c}"/>`;
    if (!coin) { const off = (j * 37 + d * 13) % 60; // six inserts around the rim; only the ones facing us show
      for (let q = 0; q < 6; q++) { const t = ((q * 60 + off) % 360 - 180) * Math.PI / 180, c = Math.cos(t); if (c < 0.12) continue;
        const x = rx + rx * Math.sin(t), w = 4.6 * c; g += `<rect x="${(x - w / 2).toFixed(2)}" y="${(yt + ry * c - 0.2).toFixed(2)}" width="${w.toFixed(2)}" height="${(th - 0.5).toFixed(2)}" fill="${D.e}"/>`; } }
    g += `<path d="${edge}" fill="url(#chipShade)" stroke="rgba(0,0,0,.4)" stroke-width=".45"/>`;
  }
  const yT = H - 1 - ry - th * cnt, txt = coin ? '50' : chipLabel(d);
  if (coin) { g += `<ellipse cx="${rx}" cy="${yT}" rx="${rx}" ry="${ry}" fill="#e3c25e"/><text x="${rx}" y="${yT}" transform="translate(${rx} ${yT}) scale(1 .62) translate(${-rx} ${-yT})" dy="3.1" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="7.5" fill="#5a3c00">${txt}</text>`; }
  else g += `<image href="${ART['chip-' + d]}" x="0" y="${(yT - ry).toFixed(2)}" width="${W}" height="${2 * ry}" preserveAspectRatio="none"/>`;
  g += `<ellipse cx="${rx}" cy="${yT}" rx="${rx}" ry="${ry}" fill="url(#chipGloss)" opacity=".6"/>`;
  return `<span class="stk${k ? '' : ' ghost'}"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${g}</svg></span>`;
}
function trayHTML(c, opts = {}) {
  const ds = DEN_SHOW.filter(d => (c[d] || 0) > 0 || (opts.all && d >= 1 && d <= 1000));
  return `<div class="ctray">${ds.map(d => `<span class="tslot">${stackHTML(d, c[d] || 0)}<span class="cnt">${c[d] || 0}</span><span class="dn">${chipName(d)}</span></span>`).join('')}</div>`;
}
function stepperHTML(have, pick, id) {
  const ds = DEN_SHOW.filter(d => (have[d] || 0) > 0);
  if (!ds.length) return '<p class="note">Your chip tray is empty.</p>';
  return `<div class="steps" id="${id}">${ds.map(d => `<div class="stp" data-d="${d}">${stackHTML(d, have[d], 5)}<b>${chipName(d)}</b>
    <span class="ctl"><button class="sbtn" data-m aria-label="One fewer ${chipName(d)} chip">−</button><output>${pick[d] || 0}</output><button class="sbtn" data-p aria-label="One more ${chipName(d)} chip">+</button></span><span class="note">of ${have[d]}</span></div>`).join('')}</div>`;
}
function wireSteppers(el, id, have, pick, onChange) {
  el.querySelectorAll(`#${id} .stp`).forEach(row => {
    const d = +row.dataset.d, out = row.querySelector('output');
    const set = v => { pick[d] = Math.max(0, Math.min(have[d], v)); out.textContent = pick[d]; onChange(); };
    row.querySelector('[data-m]').onclick = () => set((pick[d] || 0) - 1);
    row.querySelector('[data-p]').onclick = () => set((pick[d] || 0) + 1);
  });
}

/* ---------- choosing a table, then what to bring ---------- */
const STAKES = {}; for (const g of ['bj', 'uth', 'rou', 'bac', 'tcp', 'craps', 'djw', 'hcf', 'pgp', 'smt']) STAKES[g] = ['Normal', 'High Roller', 'Mega Millionaire', 'Presidential Suite'];
const needFor = (game, min) => min * (game === 'djw' ? 4 : game === 'uth' || game === 'tcp' || game === 'hcf' ? 2 : 1); // Hold'em needs an Ante and a Blind; Three Card Poker an Ante and the Play
const worthNow = () => m2(wallet + chipsTotal(chips));
const GNAME = { bj: 'Blackjack', uth: 'Ultimate Texas Hold’em', rou: 'Roulette', bac: 'Baccarat', tcp: 'Three Card Poker', djw: 'Deuces & Joker Wild', hcf: 'High Card Flush', pgp: 'Pai Gow Poker', smt: 'Summit Stud', craps: 'Craps', poker: 'Texas Hold’em Poker' }, GSHORT = { bj: 'Blackjack', uth: 'Hold’em', rou: 'Roulette', bac: 'Baccarat', tcp: '3 Card Poker', djw: 'Joker Wild', hcf: 'Card Flush', pgp: 'Pai Gow', smt: 'Summit Stud', craps: 'Craps', poker: 'Poker' };
function seg(id, opts, val) { return `<div class="seg" data-seg="${id}" role="group">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div>`; }
function wireSeg(el, onPick) { el.querySelectorAll('.seg').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => { g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); Snd.chip(1); onPick(g.dataset.seg, b.dataset.v); })); }

// Pick the game, the stakes and the house rules, then sit. o.mode: 'solo' or 'host'.
/* ---------- the table menu: pick a game and a table, like walking a casino floor ----------
   Every stakes level has the rules a real casino would deal there; "Custom table" keeps the rule switches for tinkering. */
const BJ_TIER_RULES = [
  { decks: 6, h17: true, bjPays: 1.5, das: true, surrender: true, rsa: false },    // Normal ($10): six decks, dealer hits soft 17
  { decks: 6, h17: false, bjPays: 1.5, das: true, surrender: true, rsa: true },    // High Roller ($100): dealer stands on soft 17
  { decks: 2, h17: false, bjPays: 1.5, das: true, surrender: false, rsa: false },  // Mega Millionaire: hand-pitched double deck
  { decks: 2, h17: false, bjPays: 1.5, das: true, surrender: true, rsa: true },    // Presidential Suite: double deck, the best rules in the house
];
const BJ_GAMES = [
  { v: 'std', name: 'Blackjack', blurb: 'The classic game. Better rules at higher stakes, like a real casino.' },
  { v: 'free', name: 'Free Bet', blurb: 'The house pays for doubles on 9, 10 and 11 and for splits. The catch: dealer 22 pushes.' },
  { v: 'match', name: 'Blackjack Match', blurb: 'Classic blackjack with the Blackjack Match jackpot bet and Match the Dealer.' },
  { v: 'dx', name: 'Double Exposure', blurb: 'Both dealer cards face up. The dealer wins ties; blackjack pays even money.' },
  { v: 'ddm', name: 'Double Down Madness', blurb: 'One card to start, then double on any card as often as you like. Push 22, Matchmaker and War side bets.' },
];
const VARIANTS = { bj: BJ_GAMES, bac: BAC_GAMES, tcp: TCP_GAMES, craps: CRAPS_GAMES };
const fullName = (g, v) => g === 'bj' ? E.BJ_VARIANTS[v].name : g === 'bac' ? E.BAC_VARIANTS[v].name : g === 'tcp' ? E.TCP_VARIANTS[v].name : g === 'craps' ? E.CRAPS_VARIANTS[v].name : GNAME[g];
function variantEdge(g, v) {
  if (g === 'bj') return `House edge ${E.bjEdge(presetRules('bj', 1, v)).toFixed(2)}%`;
  if (g === 'bac') { const o = E.bacOdds(8).edge; return `Banker ${(v === 'ez' ? o.ezb : o.banker).toFixed(2)}% · Player ${o.player.toFixed(2)}%`; }
  if (g === 'tcp') return v === 'six' ? `Ante ${TCP_EDGE.ante.toFixed(2)}% · 6 Card Bonus from ${TCP_EDGE.six.B.toFixed(2)}%` : `Ante ${TCP_EDGE.ante.toFixed(2)}% · Pair Plus from ${TCP_EDGE.pp.B.toFixed(2)}%`;
  if (g === 'craps') return `Pass Line ${E.crapsEdges({ variant: v, odds: 3 }).pass.toFixed(2)}%`;
  return '';
}
// The odds a table's stakes level offers: 3-4-5× on the floor, 10× in high limit, 100× in the salon.
const CRAPS_TIER_ODDS = [3, 10, 100];
function presetRules(game, li, variant) {
  if (game === 'bj') { const r = E.bjRules(Object.assign({ variant: variant || 'std' }, BJ_TIER_RULES[li] || BJ_TIER_RULES[1])); delete r.min; delete r.max; return r; }
  if (game === 'uth') return { trips: 'A' };
  if (game === 'bac') return { variant: variant || 'pb' };
  if (game === 'hcf' || game === 'pgp' || game === 'smt') return {};
  if (game === 'djw') return { trips: 'ABCD'[Math.max(0, Math.min(3, li | 0))] }; // the higher the stakes, the better Trips pays
  if (game === 'tcp') return { variant: 'six', pp: li >= 1 ? 'B' : 'A', six: li >= 1 ? 'B' : 'A' }; // the better pay tables for high rollers
  if (game === 'craps') return { variant: variant || 'std', odds: CRAPS_TIER_ODDS[li] || 3 };
  return { surrender: li >= 1 }; // high-roller roulette gives half back on 0/00 for even-money bets
}
function presetLine(game, r) {
  if (game === 'bj') return bjRulesLine(r);
  if (game === 'uth') return `Trips pays ${E.TRIPS_TABLES[r.trips].name}`;
  if (game === 'bac') return r.variant === 'ez' ? '8 decks · No commission · Dragon 7 and Panda 8' : '8 decks · Banker pays 19 to 20 · Pairs and Dragon Bonus';
  if (game === 'hcf') return 'Raise up to 3× · Flush and Straight Flush bonuses';
  if (game === 'pgp') return 'Dealer’s cards face up · No commission';
  if (game === 'smt') return 'Five camps · Cash out any time after the first';
  if (game === 'djw') return `Trips pays ${(E.DJW_TRIPS[r.trips] || E.DJW_TRIPS.A).name} · Two-Way Bad Beat`;
  if (game === 'tcp') return `Pair Plus pays ${(E.PP_TABLES[r.pp] || E.PP_TABLES.A).name}${r.variant === 'six' ? ` · 6 Card Bonus quads ${(E.SIX_TABLES[r.six] || E.SIX_TABLES.A).pays[7]} to 1` : ''}`;
  if (game === 'craps') return `${r.odds === 3 ? '3-4-5×' : r.odds + '×'} odds${r.variant === 'crapless' ? ' · every number is a point' : ' · Fire Bet and Bonus Craps'}`;
  return r.surrender ? 'Double zero · half back on even-money bets at 0 and 00' : 'Double zero · standard Las Vegas rules';
}
function edgeLine(game, r) {
  if (game === 'bj') {
    const v = E.bjVariant(r), e = E.bjEdge(r).toFixed(2);
    const sides = E.BJ_VARIANTS[v].sides.map(k => `${E.BJ_SIDES[k].name} ${E.bjSideEdge(k, r.decks, r.h17).toFixed(2)}%`).join(' · ');
    return `House edge with the coach’s strategy: <b>${e}%</b>${sides ? `<br><span class="note">Side bets: ${sides}</span>` : ''}`;
  }
  if (game === 'bac') { const o = E.bacOdds(8).edge; return `House edge: Banker <b>${(r.variant === 'ez' ? o.ezb : o.banker).toFixed(2)}%</b> · Player <b>${o.player.toFixed(2)}%</b> · Tie ${o.tie.toFixed(2)}%<br><span class="note">Side bets: ${r.variant === 'ez' ? `Dragon 7 ${o.d7.toFixed(2)}% · Panda 8 ${o.p8.toFixed(2)}%` : `Pairs ${o.pp.toFixed(2)}% · Dragon Bonus Player ${o.dp.toFixed(2)}%, Banker ${o.db.toFixed(2)}%`}</span>`; }
  if (game === 'tcp') return `House edge: <b>${TCP_EDGE.ante.toFixed(2)}%</b> of the Ante with the Queen-6-4 strategy · Pair Plus <b>${(TCP_EDGE.pp[r.pp] || TCP_EDGE.pp.A).toFixed(2)}%</b>${r.variant === 'six' ? ` · 6 Card Bonus <b>${(TCP_EDGE.six[r.six] || TCP_EDGE.six.A).toFixed(2)}%</b>` : ''}`;
  if (game === 'craps') { const e = E.crapsEdges(r), pts = E.CRAPS_POINTS[r.variant === 'crapless' ? 'crapless' : 'std'], ow = pts.reduce((a, n) => a + E.WAYS[n] / 36 * E.oddsMult(r, n), 0);
    return `House edge: Pass Line <b>${e.pass.toFixed(2)}%</b> · with full odds <b>${(e.pass / (1 + ow)).toFixed(2)}%</b>`; }
  if (game === 'rou') return `House edge: <b>5.26%</b> on every bet except the top line (7.89%)${r.surrender ? ' · <b>2.63%</b> on even-money bets here' : ''}`;
  return `House edge: <b>2.19%</b> of the Ante with perfect strategy · Trips bonus <b>${pct(E.tripsEdge(E.TRIPS_TABLES[r.trips].pays))}</b>`;
}
// One stakes level: the chips you'd be playing with, the limits, the room and its XP. Used by tables, slots and poker.
const stakeCard = c => `<button type="button" class="stake sc t${c.i}${c.on ? ' on' : ''}${c.lk ? ' locked' : ''}" ${c.lk ? 'disabled' : c.attr}><img src="${ART['gp-s' + c.i]}" alt="" draggable="false"><span class="sk"><b>${c.range}</b><span>${c.name}<i>${c.mult}× XP</i></span>${c.lk ? `<small>${IC_LOCK}Opens at level ${c.lk.level}</small>` : c.short ? `<small>${c.short}</small>` : c.line ? `<em>${c.line}</em>` : ''}</span><u aria-hidden="true"></u></button>`;
function openSetup(o) {
  const vOf = g => { const L = VARIANTS[g]; if (!L) return null; const want = g === o.game ? o.variant : null, last = settings[g + 'Variant'] || (g === 'bj' ? settings.bjVariant : null); return L.some(x => x.v === want) ? want : L.some(x => x.v === last) ? last : L[0].v; };
  const st = { game: o.game || 'bj', pub: '1', custom: null }; st.variant = vOf(st.game); // multiplayer tables are public unless you make them private
  const stLock = (g, i) => Prog.lock(g, st.variant, i);
  const pickStake = g => { const w = worthNow(), L = LIMITS[g], last = settings[g] || {}; let i = L.findIndex(([a, b]) => a === last.min && b === last.max); if (i < 0 || needFor(g, L[i][0]) * 5 > w || stLock(g, i)) i = Math.max(0, L.findIndex(([a], k) => needFor(g, a) <= w && !stLock(g, k))); return i; };
  { const VL0 = VARIANTS[st.game]; if (VL0 && Prog.lock(st.game, st.variant, 0)) { const ok = VL0.find(x => !Prog.lock(st.game, x.v, 0)); if (ok) st.variant = ok.v; } }
  let li = pickStake(st.game);
  const rulesNow = () => Object.assign(presetRules(st.game, li, st.variant), st.custom || {});
  const vname = () => (VARIANTS[st.game] || []).find(x => x.v === st.variant);
  const body = () => {
    const g = st.game, w = worthNow(), rules = rulesNow();
    const stakes = LIMITS[g].map(([a, b], i) => { const lk = stLock(g, i), need = needFor(g, a), can = need <= w && !lk, tier = TIER_OF[g][i], pr = Object.assign(presetRules(g, i, st.variant), st.custom || {});
return stakeCard({ i, on: i === li, lk, attr: `data-li="${i}"${can ? '' : ' disabled'}`, range: `${money(a)} – ${money(b)}`, name: STAKES[g][i], mult: PROG.tiers[i].mult, line: presetLine(g, pr), short: !lk && !can ? `Bring ${money(need)} or more` : '' }); }).join('');
    const fixed = g === 'bj' && (st.variant === 'free' || st.variant === 'dx' || st.variant === 'ddm');
    const custom = g === 'bj' ? (fixed ? `<p class="note">${vname().name} always uses its own rules, so there is nothing to customise.</p>` : `<div class="rgrid"><div><label>Blackjack pays</label>${seg('bjPays', [[1.5, '3 to 2'], [1.2, '6 to 5']], rules.bjPays)}</div>
        <div><label>Dealer on soft 17</label>${seg('h17', [[1, 'Hits'], [0, 'Stands']], rules.h17 ? 1 : 0)}</div>
        <div><label>Decks</label>${seg('decks', (st.variant === 'match' ? [6, 8] : [1, 2, 6, 8]).map(d => [d, String(d)]), rules.decks)}</div>
        <div><label>Double after split</label>${seg('das', [[1, 'Yes'], [0, 'No']], rules.das ? 1 : 0)}</div>
        <div><label>Late surrender</label>${seg('surrender', [[1, 'Yes'], [0, 'No']], rules.surrender ? 1 : 0)}</div><div><label>Resplit aces</label>${seg('rsa', [[0, 'No'], [1, 'Yes']], rules.rsa ? 1 : 0)}</div></div>`)
      : g === 'uth' ? `<div class="rgrid"><div class="wide"><label>Trips bonus pays</label>${seg('trips', Object.entries(E.TRIPS_TABLES).map(([k, t]) => [k, t.name]), rules.trips)}</div></div>`
      : g === 'djw' ? `<div class="rgrid"><div class="wide"><label>Trips pays (natural quads, flush, trips)</label>${seg('trips', Object.entries(E.DJW_TRIPS).map(([k, t]) => [k, t.name]), rules.trips)}</div></div>`
      : g === 'tcp' ? `<div class="rgrid"><div class="wide"><label>Pair Plus pays</label>${seg('pp', Object.entries(E.PP_TABLES).map(([k, t]) => [k, t.name]), rules.pp)}</div>${st.variant === 'six' ? `<div class="wide"><label>6 Card Bonus pays</label>${seg('six', Object.entries(E.SIX_TABLES).map(([k, t]) => [k, t.name]), rules.six)}</div>` : ''}</div>`
      : g === 'craps' ? `<div class="rgrid"><div class="wide"><label>Free odds allowed</label>${seg('odds', [[3, '3-4-5×'], [10, '10×'], [100, '100×']], rules.odds)}</div></div>`
      : g === 'hcf' || g === 'pgp' || g === 'smt' ? `<p class="note">${GNAME[g]} has the same rules at every table. Only the limits change.</p>`
      : g === 'bac' ? `<p class="note">Baccarat is dealt the same way at every table: eight decks and the fixed drawing rules. Only the limits change.</p>`
      : `<div class="rgrid"><div class="wide"><label>Even-money bets when 0 or 00 comes up</label>${seg('surrender', [[0, 'Lose (standard Las Vegas)'], [1, 'Lose half (Atlantic City surrender)']], rules.surrender ? 1 : 0)}</div></div>`;
    const anyStake = LIMITS[g].some(([a], i) => needFor(g, a) <= w && !stLock(g, i)) && !stLock(g, li);
    return `${setHero(pieceOf(g, st.variant || ''))}<div class="stakes">${stakes}</div>
      ${o.mode === 'host' ? `<div class="st-pub">${seg('pub', [['1', 'Anyone can join'], ['0', 'Friends with the code']], st.pub)}</div>` : ''}
      ${anyStake ? '' : `<p class="warn">You have ${money(w)} in cash and chips: not enough for any table. Claim your allowance or comeback cash at the Cashier.</p>`}
      ${g === 'bac' || fixed ? '' : `<details class="adv" id="su-custom"${st.custom ? ' open' : ''}><summary>House rules${st.custom ? ' · <b>on</b>' : ''}</summary>${custom}${st.custom ? '<button type="button" class="linkbtn" id="su-reset">Back to the table’s own rules</button>' : ''}</details>`}
      <div class="su-foot"><p class="note">${chipsTotal(chips) ? `Your ${money(chipsTotal(chips))} in chips comes with you.` : `You have no chips yet: the dealer changes your cash when you sit down.`}</p>
      <button class="btn-g" id="su-sit" ${anyStake ? '' : 'disabled'}>Sit down</button></div>`;
  };
  const after = el => {
    wireSeg(el, (k, v) => {
      if (k === 'pub') { st.pub = v; return; }
      st.custom = Object.assign({}, st.custom, { [k]: k === 'trips' || k === 'pp' || k === 'six' ? v : k === 'bjPays' ? +v : ['h17', 'das', 'surrender', 'rsa'].includes(k) ? v === '1' : +v }); redraw();
    });
    el.querySelector('#st-how').onclick = () => openHow(pieceOf(st.game, st.variant || ''));
    el.querySelectorAll('.stake[data-li]').forEach(b => b.onclick = () => { li = +b.dataset.li; Snd.chip(1); redraw(); });
    const rs = el.querySelector('#su-reset'); if (rs) rs.onclick = () => { st.custom = null; redraw(); };
    el.querySelector('#su-sit').onclick = () => {
      const [min, max] = LIMITS[st.game][li], rules = Object.assign(rulesNow(), { min, max });
      settings[st.game] = Object.assign({}, rules); if (st.variant) { settings[st.game + 'Variant'] = st.variant; if (st.game === 'bj') settings.bjVariant = st.variant; } save();
      const vn = vname(), name = vn ? vn.name : GSHORT[st.game];
      const title = o.mode === 'host' ? `${profile().name}’s ${name}` : st.game === 'bj' ? E.BJ_VARIANTS[st.variant].name : vn ? fullName(st.game, st.variant) : GNAME[st.game];
      const pick = { set: Object.assign({}, chips), cash: 0 }; closeModal(); // your chips come with you; with none, the dealer asks for a buy-in
      if (o.mode === 'host') Net.startHost({ game: st.game, isPublic: st.pub === '1', limitIdx: li, name: title, rules }, pick);
      else Net.startSolo(st.game, rules, pick);
    };
  };
  let drawn = false; const redraw = () => { const sc = $('#modal .sheet'), y = sc ? sc.scrollTop : 0; openModal(o.mode === 'host' ? 'Host a table' : 'Pick your stakes', [{ name: 'Table', html: body, after }]); const s2 = $('#modal .sheet'); if (s2) { s2.scrollTop = y; const sh = s2; if (drawn) sh.style.animation = 'none'; drawn = true; } };
  redraw();
}


/* ---------- saves: name, picture, money and stats per save ---------- */
const slotGet = (id, k, d) => raw.get(`s.${id}.${k}`, d);
function saveSummary(id) {
  const w = slotGet(id, 'wallet', START_CASH), c = slotGet(id, 'chips', {}), es = slotGet(id, 'escrow', null), st = slotGet(id, 'stats', null) || {};
  return { worth: m2(w + chipsTotal(c) + (es ? es.amount : 0)), hands: ((st.bj || {}).rounds || 0) + ((st.uth || {}).hands || 0) + ((st.rou || {}).spins || 0) + ((st.bac || {}).hands || 0) + ((st.tcp || {}).hands || 0) + ((st.djw || {}).hands || 0) + ((st.hcf || {}).hands || 0) + ((st.pgp || {}).hands || 0) + ((st.smt || {}).hands || 0) + ((st.craps || {}).rolls || 0), net: m2(['bj', 'uth', 'rou', 'bac', 'tcp', 'craps', 'djw', 'hcf', 'pgp', 'smt'].reduce((a, g) => a + ((st[g] || {}).net || 0), 0)) };
}
function useSave(id, quiet) {
  if (S.game) { toast('Leave the table first.'); return; }
  if (SLOT) save();
  SLOT = id; saves.active = id; raw.set('saves', saves); loadSlot();
  if (Net.conn) { Net.conn.close(); Net.conn = null; Net.status = 'offline'; Net.list = []; }
  const es = escrow(); if (es && es.where === 'solo') { creditChips(es.amount); setEscrow(0); }
  closeModal(true); showLobby();
  if (!quiet) toast(`Playing as ${curSave().name}.`, true);
}
function createSave(name, ai, start = START_CASH) {
  const id = 's' + rhex(5);
  saves.list.push({ id, name: Host.cleanName(name), avatar: avatarOf(ai), created: Date.now(), start }); raw.set('saves', saves);
  raw.set(`s.${id}.wallet`, START_CASH); raw.set(`s.${id}.econ`, { v: 2, season: 118, welcomed: false, comps: 0, lastDaily: 0, lastComeback: 0, debt: 0, savings: 0, xp: 0, bank: [], card: { tier: 0 } });
  if (MENU === 'title') MENU = 'home'; useSave(id, true); Snd.cash();
}
const startOf = id => ((saves.list.find(x => x.id === id) || {}).start) || START_CASH;
// The ATM: take cash out of your (pretend) bank account. Every withdrawal adds to your bank debt, shown in the lobby.
// The debt is only a number for now: it never costs you anything.
// The ATM. Your bank account holds savings; a withdrawal comes out of savings first and borrows the rest, which adds to
// your bank debt. A deposit pays the debt off first, and anything left over goes into savings. The debt never costs anything.
function bankWithdraw(amount, why, id = SLOT) {
  amount = m2(amount); if (!(amount > 0)) return false;
  const e = id === SLOT ? econ : Object.assign({}, slotGet(id, 'econ', {}));
  const fromSave = Math.min(e.savings || 0, amount), borrowed = m2(amount - fromSave);
  e.savings = m2((e.savings || 0) - fromSave); e.debt = m2((e.debt || 0) + borrowed);
  e.bank = [{ t: Date.now(), amount, why, kind: 'out', borrowed }].concat(e.bank || []).slice(0, 40);
  if (id === SLOT) { wallet = m2(wallet + amount); save(); } else { raw.set(`s.${id}.econ`, e); raw.set(`s.${id}.wallet`, m2(slotGet(id, 'wallet', 0) + amount)); }
  return true;
}
// Deposits take cash first, then chips from your tray (the bank counts them like cash). No limit but what you hold.
const depositable = () => m2(wallet + chipsTotal(chips));
function bankDeposit(amount) {
  amount = m2(Math.min(amount, depositable())); if (!(amount > 0)) return null;
  const fromChips = m2(Math.max(0, amount - wallet));
  if (fromChips > 0) { const r = takeChips(chips, fromChips); if (!r) return null; chips = cleanChips(chips); wallet = m2(wallet + fromChips); }
  const repaid = Math.min(econ.debt || 0, amount), saved = m2(amount - repaid);
  econ.debt = m2((econ.debt || 0) - repaid); econ.savings = m2((econ.savings || 0) + saved); wallet = m2(wallet - amount);
  econ.bank = [{ t: Date.now(), amount, why: repaid && saved ? 'Paid off the debt and saved the rest' : repaid ? 'Paid toward the debt' : 'Deposit to savings', kind: 'in' }].concat(econ.bank || []).slice(0, 40);
  save(); return { repaid: m2(repaid), saved };
}
function updateSave(id, name, ai) {
  const m = saves.list.find(x => x.id === id); if (!m) return;
  m.name = Host.cleanName(name); m.avatar = avatarOf(ai); raw.set('saves', saves);
  if (id === SLOT) { const p = profile(); if (Net.conn && Net.status === 'online') Net.conn.send({ t: 'profile', name: p.name, avatar: p.avatar, lvl: Prog.level(), pr: Prog.pr(), keys: Prog.keys(), cos: Cos.mine() }); }
}
function wipeSave(id, what) { // 'stats', 'money' or 'all'
  if (what !== 'money') raw.set(`s.${id}.stats`, freshStats());
  if (what !== 'stats') { // fresh money comes out of the bank too: the debt record stays and grows
    const old = slotGet(id, 'econ', {}) || {}, st = startOf(id);
    for (const k of ['chips', 'escrow']) raw.del(`s.${id}.${k}`);
    raw.set(`s.${id}.wallet`, 0); raw.set(`s.${id}.econ`, { v: 2, comps: 0, lastDaily: 0, lastComeback: 0, debt: old.debt || 0, bank: old.bank || [] });
    if (id === SLOT) loadSlot();
    bankWithdraw(st, 'Money reset', id);
  }
  if (id === SLOT) loadSlot();
}
function deleteSave(id) {
  for (const k of raw.keys()) if (k.startsWith(`s.${id}.`)) raw.del(k);
  saves.list = saves.list.filter(x => x.id !== id);
  if (SLOT === id) { SLOT = null; saves.active = null; }
  raw.set('saves', saves);
  if (!SLOT) { if (saves.list.length) useSave(saves.list[0].id); else { loadSlot(); showLobby(); } }
}
const NAME_IDEAS = ['Lucky Lou', 'Big Slick', 'Ace High', 'Snake Eyes', 'Pocket Rockets', 'Hit Me', 'Double Down', 'River Rat', 'Card Shark', 'High Roller'];
function avGrid(cur) { return `<div class="avgrid" role="radiogroup" aria-label="Profile picture">${AVATARS.map((A, i) => `<button type="button" class="avpick${i === cur ? ' on' : ''}" data-av="${i}" title="${A.n}" aria-label="${A.n}">${avatarHTML(avatarOf(i))}</button>`).join('')}</div>`; }
function wireAvGrid(el, onPick) { el.querySelectorAll('.avpick').forEach(b => b.onclick = () => { el.querySelectorAll('.avpick').forEach(x => x.classList.toggle('on', x === b)); Snd.chip(1); onPick(+b.dataset.av); }); }
// Create a save, or edit one (o.id). A first save can't be skipped.
function openSaveEditor(o = {}) {
  const m = o.id ? saves.list.find(x => x.id === o.id) : null, first = !saves.list.length;
  let ai = m ? m.avatar.i | 0 : Math.floor(Math.random() * AVATARS.length);
  const sum = m ? saveSummary(m.id) : null, idea = NAME_IDEAS[Math.floor(Math.random() * NAME_IDEAS.length)];
  openModal(m ? 'Edit save' : first ? 'Welcome to Altitude Casino' : 'New save', [{ name: 'Save', html: () => `
    ${first && ART.logo ? `<div class="sv-brand"><img src="${ART.logo}" alt="">${ART.wordmark ? `<img class="sv-wm" src="${ART.wordmark}" alt="Altitude">` : ''}</div>` : ''}
    ${m ? '' : `<p class="lead">Pick the name other players see at your table and a profile picture.</p>`}
    <div class="sv-top"><span id="sv-prev">${avatarHTML(avatarOf(ai), 'huge')}</span><label class="fld grow">Table name<input id="sv-name" maxlength="18" value="${m ? esc(m.name) : ''}" placeholder="${idea}" spellcheck="false"></label></div>
    <h4>Profile picture</h4>${avGrid(ai)}
    ${m ? '' : `<p class="note">Every save starts at level 1 with ${money(START_CASH)} in cash.</p>`}
    <div class="row end">${m || !first ? '<button class="btn-o" id="sv-cancel">Cancel</button>' : ''}<button class="btn-g" id="sv-go">${m ? 'Save changes' : `Start with ${money(START_CASH)}`}</button></div>
    ${m ? `<div class="danger"><h4>Start fresh</h4><p class="note">This save: ${money(sum.worth)} in cash and chips · ${sum.hands.toLocaleString()} hands played.</p>
      <div class="row"><button class="btn-o sm" data-wipe="stats">Reset stats</button><button class="btn-o sm bad" data-wipe="delete">Delete save</button></div></div>` : ''}`,
    after: el => {
      const nm = el.querySelector('#sv-name'); nm.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('#sv-go').click(); });
      wireAvGrid(el, i => { ai = i; el.querySelector('#sv-prev').innerHTML = avatarHTML(avatarOf(i), 'huge'); });
      const c = el.querySelector('#sv-cancel'); if (c) c.onclick = () => MENU === 'title' ? closeModal() : openSaves();
      let start = START_CASH; el.querySelectorAll('[data-start]').forEach(b => b.onclick = () => { start = +b.dataset.start; el.querySelectorAll('[data-start]').forEach(x => x.classList.toggle('on', x === b)); el.querySelector('#sv-go').textContent = `Start with ${money(start)}`; Snd.chip(1); });
      el.querySelector('#sv-go').onclick = () => {
        const name = (nm.value.trim() || nm.placeholder).slice(0, 18);
        if (Host.cleanName(name) === 'Player' && name.toLowerCase() !== 'player') { toast('Pick a name of at least 2 letters or numbers.'); nm.focus(); return; }
        if (m) { updateSave(m.id, name, ai); toast('Saved.', true); if (MENU === 'title') closeModal(); else openSaves(); renderLobby(); } else createSave(name, ai, start);
      };
      el.querySelectorAll('[data-wipe]').forEach(b => b.onclick = () => {
        if (S.game && m.id === SLOT) { toast('Leave the table first.'); return; }
        if (!b.dataset.armed) { el.querySelectorAll('[data-wipe]').forEach(x => { delete x.dataset.armed; x.textContent = x.dataset.label || x.textContent; }); b.dataset.label = b.textContent; b.dataset.armed = 1; b.textContent = 'Click again to confirm'; b.classList.add('armed'); return; }
        const w = b.dataset.wipe;
        if (w === 'delete') { deleteSave(m.id); toast(`Deleted ${m.name}.`, true); if (saves.list.length) { if (MENU === 'title') { closeModal(); renderLobby(); } else openSaves(); } return; }
        wipeSave(m.id, w); const st = startOf(m.id); toast(w === 'stats' ? 'Stats reset.' : w === 'money' ? `Money reset: ${money(st)} in cash, taken out of the bank.` : `Fresh start: stats cleared and ${money(st)} in cash from the bank.`, true);
        renderLobby(); openSaveEditor({ id: m.id });
      });
      if (!m) setTimeout(() => nm.focus(), 60);
    } }], 0, { locked: first && !m });
}
function openSaves() {
  openModal('Saves', [{ name: 'Saves', html: () => `<p class="note">Each save keeps its own name, picture, cash, chips and stats.</p><div class="saves">${saves.list.map(m => { const x = saveSummary(m.id), on = m.id === SLOT;
      return `<div class="svcard${on ? ' on' : ''}">${avatarHTML(m.avatar, 'big')}<div class="sv-i"><b>${esc(m.name)}</b><span>${money(x.worth)} · ${x.hands.toLocaleString()} hands</span></div>
        <div class="sv-b">${on ? '<span class="pill">Playing</span>' : `<button class="btn-g sm" data-use="${m.id}">Play</button>`}<button class="btn-o sm" data-edit="${m.id}">Edit</button></div></div>`; }).join('')}
      <button class="svcard add" id="sv-new"><span class="plus">+</span><div class="sv-i"><b>New save</b><span>Level 1 with ${money(START_CASH)}</span></div></button></div>`,
    after: el => {
      el.querySelectorAll('[data-use]').forEach(b => b.onclick = () => useSave(b.dataset.use));
      el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openSaveEditor({ id: b.dataset.edit }));
      el.querySelector('#sv-new').onclick = () => openSaveEditor({});
    } }]);
}

// At the table: swap chips with the dealer for bigger or smaller ones. The total never changes.
const BREAK = { 10000000: [5000000, 2], 5000000: [1000000, 5], 1000000: [500000, 2], 500000: [100000, 5], 100000: [25000, 4], 25000: [5000, 5], 5000: [1000, 5], 1000: [500, 2], 500: [100, 5], 100: [25, 4], 25: [5, 5], 5: [1, 5], 1: [0.5, 2] };
const UPTO = Object.fromEntries(Object.entries(BREAK).map(([big, [small, k]]) => [small, [+big, k]]));
function openExchange(view) {
  const r = view.rack;
  const draw = el => {
    const ds = DEN_SHOW.filter(d => (r[d] || 0) > 0).reverse();
    el.innerHTML = `<p class="note">Slide chips to the dealer and get the same amount back in other chips. You have ${money(chipsTotal(r))} in chips.</p>
      <div class="exrows">${ds.map(d => { const n = r[d], b = BREAK[d], u = UPTO[d];
        return `<div class="exr">${stackHTML(d, n, 5)}<div class="exn"><b>${chipName(d)}</b><span>× ${n}</span></div>
          <div class="exb">${b ? `<button class="btn-o sm" data-brk="${d}" title="Break one ${chipName(d)} chip">1 × ${chipName(d)} → ${b[1]} × ${chipName(b[0])}</button>` : ''}
          ${u && n >= u[1] ? `<button class="btn-o sm" data-up="${d}" title="Color up">${u[1]} × ${chipName(d)} → 1 × ${chipName(u[0])}</button>` : ''}</div></div>`; }).join('')}</div>
      <div class="row"><button class="btn-o" id="ex-up">Color up everything</button><button class="btn-o" id="ex-mix">Smaller chips for betting</button></div>`;
    const done = msg => { r_clean(); view.renderRack(); Snd.chip(3); if (msg) toast(msg, true); draw(el); };
    const r_clean = () => { for (const d in r) if (!r[d]) delete r[d]; };
    el.querySelectorAll('[data-brk]').forEach(b => b.onclick = () => { const d = +b.dataset.brk, [sm, k] = BREAK[d]; r[d]--; r[sm] = (r[sm] || 0) + k; done(); });
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const d = +b.dataset.up, [big, k] = UPTO[d]; r[d] -= k; r[big] = (r[big] || 0) + 1; done(); });
    el.querySelector('#ex-up').onclick = () => { const t = chipsTotal(r); for (const d in r) delete r[d]; addChips(r, colorUp(t)); done('Colored up.'); };
    el.querySelector('#ex-mix').onclick = () => { const t = chipsTotal(r); for (const d in r) delete r[d]; addChips(r, tableMix(t, view.r.min)); done('The dealer breaks you down into betting chips.'); };
  };
  openModal('Change chips', [{ name: 'Change', html: () => '<div id="exw"></div>', after: el => draw(el.querySelector('#exw')) }]);
}

// At the table: hand the dealer cash, get chips back in a mix that suits the table.
// Buying chips at the table. first = you just sat down with no chips: the dealer asks for your buy-in.
function openBuyChips(view, first) {
  const min = view.r.min, need = needFor(view.game || 'bj', min), cash = Math.floor(wallet);
  const presets = [...new Set([5, 10, 20, 50].map(k => need * k).filter(v => v <= cash))].slice(0, 4);
  const def = Math.min(cash, need * 10);
  openModal(first ? 'Buy in' : 'Buy chips', [{ name: 'Buy', html: () => cash < need
    ? `<p class="lead">You have ${money(wallet)} in cash. This table needs at least ${money(need)} to play.</p><p class="note">Claim your allowance at the Cashier, or try a lower table.</p><div class="row end"><button class="btn-o" id="bc-later">Not now</button><button class="btn-g" id="bc-lobby">Back to the lobby</button></div>`
    : `<p class="lead">${first ? 'How much would you like to buy in for?' : 'Hand the dealer cash and get chips back.'} You have <b>${money(wallet)}</b> in cash.</p>
    <div class="buyin">${presets.map(v => `<button class="bi${v === def ? ' on' : ''}" data-v="${v}"><b>${money(v)}</b><span>${Math.round(v / need)} bets</span></button>`).join('')}<button class="bi${def === cash && !presets.includes(cash) ? ' on' : ''}" data-v="all"><b>${money(cash)}</b><span>All my cash</span></button></div>
    <label class="fld">Or type an amount<input id="bc-amt" type="number" min="1" step="1" value="${def}"></label>
    <h4>The dealer gives you</h4><div id="bc-prev" class="biprev"></div>
    <div class="row end">${first ? '<button class="btn-o" id="bc-later">Not now</button>' : ''}<button class="btn-g" id="bc-go"></button></div>`, after: el => {
      const later = el.querySelector('#bc-later'); if (later) later.onclick = () => closeModal();
      const lob = el.querySelector('#bc-lobby'); if (lob) { lob.onclick = () => { closeModal(); view.leave(); }; return; }
      const inp = el.querySelector('#bc-amt'); inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('#bc-go').click(); });
      const amt = () => Math.max(0, Math.min(cash, Math.floor(+inp.value || 0)));
      const upd = () => { const a = amt(); el.querySelector('#bc-prev').innerHTML = a ? trayHTML(tableMix(a, min)) : '<p class="note">Pick an amount.</p>'; const g = el.querySelector('#bc-go'); g.disabled = !a; g.textContent = a ? `${first ? 'Buy in for' : 'Buy'} ${money(a)}` : 'Buy in'; };
      el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { inp.value = b.dataset.v === 'all' ? cash : b.dataset.v; el.querySelectorAll('.bi').forEach(x => x.classList.toggle('on', x === b)); Snd.chip(1); upd(); });
      inp.oninput = () => { el.querySelectorAll('.bi').forEach(x => x.classList.toggle('on', +x.dataset.v === amt() || (x.dataset.v === 'all' && amt() === cash))); upd(); };
      el.querySelector('#bc-go').onclick = () => { const a = amt(); if (!a) return; closeModal(); view.buyChips(a); };
      upd();
    } }, markerTab(view)], cash < need && !Card.why() ? 1 : 0);
}
// Sign a marker: chips from the dealer on your Altitude Card (the same draw as at the Bank: same limit, wait and fee).
function markerTab(view) {
  return { name: 'Sign a marker', html: () => { const why = Card.why(), m = Card.limit(), opts = [...new Set([0.25, 0.5, 1].map(f => Math.max(1, Math.floor(m * f))))].filter(v => v >= 1);
    return `<div class="ccard mini k-${Card.key()}" style="--img:url(${ART['card-' + Card.key()]})"><span class="cc-bal"><small>Owed</small>${money(Card.owed())}</span><span class="cc-line">Line ${money(Card.line())}</span></div>
      <p class="note">The dealer brings a marker to sign and gives you chips. It goes on your ${Card.info().name} card with a ${CARD.fee * 100}% fee. Most ${money(Card.maxDraw())} a marker, one every ${CARD.wait / 60000} minutes.</p>
      ${why ? `<p class="note warn">${why}</p>` : `<div class="buyin">${opts.map(v => `<button class="bi" data-mk="${v}"><b>${money(v)}</b><span>Owe ${money(m2(v * (1 + CARD.fee)))}</span></button>`).join('')}</div>`}`; },
    after: el => el.querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { const got = Card.draw(+b.dataset.mk, 'Marker at a table'); if (!got) return toast(Card.why() || 'The marker was refused.'); closeModal(); Snd.cash(); view.buyChips(got); toast(`Marker signed: ${money(got)} in chips. You owe ${money(Card.owed())}.`, true); }) };
}

function stacksHTML(c) {
  const vs = Object.keys(c).map(Number).filter(v => c[v] > 0).sort((a, b) => b - a);
  return `<div class="smc-st2">${vs.map(v => { const n = c[v], show = Math.min(n, 12), img = ART['chipv-' + v];
    return `<div class="smc-stk" style="--n:${show}">${img ? Array.from({ length: show }, (_, i) => `<img src="${img}" alt="" style="bottom:calc(24px + ${i} * var(--cs) * .105)">`).join('') : `<span class="smc-flat">${money(v)}</span>`}<em>${n} × ${money(v).replace(',000', 'K')}</em></div>`; }).join('')}</div>`;
}
const MIXES = [['up', 'Fewest chips (colored up)'], ['5', 'For a $5–$10 table'], ['15', 'For a $15–$25 table'], ['100', 'For a $100 table']];
const mixFor = (k, a) => k === 'up' ? colorUp(a) : tableMix(a, +k);
const utcDay = t => new Date(t).toISOString().slice(0, 10);
const dayKey = t => new Date(t).toDateString();
function openCashier(first) {
  const tabs = [
    { name: 'Buy chips', html: () => `<div class="smc"><div class="smc-bals"><div><small>Cash</small><b>${money(wallet)}</b></div><i>${SM_IC.play}</i><div><small>Chips</small><b>${money(chipsTotal(chips))}</b></div></div>
      <div class="smc-amt"><button class="smc-st" data-step="-1" aria-label="Less">−</button><label><span>$</span><input id="cb-amt" type="number" min="1" step="1" value="${Math.min(Math.floor(wallet), 500)}" aria-label="Cash to change"></label><button class="smc-st" data-step="1" aria-label="More">+</button></div>
      <p class="smc-note" id="cb-note"></p>
      <div class="smc-pre">${[100, 500, 1000, 5000, 25000].map(v => `<button data-v="${v}">${money(v).replace(',000', 'K')}</button>`).join('')}<button data-v="all">All</button></div>
      <div class="smc-tray"><span class="smc-lbl">YOU GET</span><span class="smc-cnt" id="cb-cnt"></span><div id="cb-prev"></div></div>
      <label class="smc-mix"><span>Chip mix</span><select id="cb-mix">${MIXES.map(([k, t]) => `<option value="${k}"${k === '15' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="smc-go" id="cb-go"><i>${SM_IC.play}</i><span id="cb-lbl">Buy chips</span></button></div>`,
      after: el => {
        const inp = el.querySelector('#cb-amt'), mix = el.querySelector('#cb-mix'); inp.addEventListener('keydown', e => e.stopPropagation());
        const amt = () => Math.max(0, Math.min(Math.floor(wallet), Math.floor(+inp.value || 0)));
        const upd = () => { const a = amt(), c = a ? mixFor(mix.value, a) : null; inp.style.width = (String(inp.value || '0').length + .4) + 'ch';
          el.querySelector('#cb-prev').innerHTML = a ? stacksHTML(c) : '<p class="note">Enter an amount of cash.</p>'; el.querySelector('#cb-cnt').textContent = a ? `${chipCount(c)} chips` : '';
          el.querySelector('#cb-note').textContent = a ? `You’ll have ${money(m2(wallet - a))} cash and ${money(m2(chipsTotal(chips) + a))} in chips` : `You have ${money(wallet)} in cash`;
          el.querySelector('#cb-lbl').textContent = a ? `Buy ${money(a)} in chips` : 'Buy chips'; el.querySelector('#cb-go').disabled = !a;
          el.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === 'all' ? a === Math.floor(wallet) && a > 0 : +b.dataset.v === a)); };
        el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { inp.value = b.dataset.v === 'all' ? Math.floor(wallet) : Math.min(+b.dataset.v, Math.floor(wallet)); upd(); });
        el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { const a = amt(), st = a < 1000 ? 100 : a < 10000 ? 1000 : 5000; inp.value = Math.max(0, Math.min(Math.floor(wallet), a + st * +b.dataset.step)); upd(); });
        inp.oninput = upd; mix.onchange = upd; upd();
        el.querySelector('#cb-go').onclick = () => { const a = amt(); if (!a) return; wallet = m2(wallet - a); addChips(chips, mixFor(mix.value, a)); chips = cleanChips(chips); save(); Snd.cash(); setTimeout(() => Snd.chip(4), 160); toast(`Bought ${money(a)} in chips.`, true); openCashier(0); renderLobby(); };
      } },
    { name: 'Cash out', html: () => { const pick = Object.assign({}, chips); return `<div class="cagebar"><span>Cash <b>${money(wallet)}</b></span><span>Chips <b>${money(chipsTotal(chips))}</b></span></div>
      <p>Pick the chips to turn back into cash. The cage counts them and pays you at face value.</p>${stepperHTML(chips, pick, 'co-steps')}
      <div class="row"><button class="btn-g" id="co-go" ${chipCount(chips) ? '' : 'disabled'}>Cash out <span id="co-tot">${money(chipsTotal(pick))}</span></button><button class="btn-o" id="co-up" ${chipCount(chips) ? '' : 'disabled'}>Color up my chips</button></div>
      <p class="note">Color up swaps your chips for the fewest, biggest chips of the same value, the way the cage does when you hand over a rack of small chips.</p>`; },
      after: el => {
        const pick = Object.assign({}, chips); const upd = () => { const t = el.querySelector('#co-tot'); if (t) t.textContent = money(chipsTotal(pick)); };
        wireSteppers(el, 'co-steps', chips, pick, upd);
        el.querySelector('#co-go').onclick = () => { const a = chipsTotal(pick); if (!a) return; for (const d in pick) chips[d] -= pick[d]; chips = cleanChips(chips); const col = Card.collect(a); wallet = m2(wallet + a - col); save(); Snd.cash(); toast(col ? `Cashed out ${money(a)}. ${money(col)} went to your Altitude Card.` : `Cashed out ${money(a)}.`, true); openCashier(1); renderLobby(); };
        el.querySelector('#co-up').onclick = () => { const before = chipCount(chips); chips = colorUp(chipsTotal(chips)); save(); Snd.chip(3); toast(`Colored up: ${before} chips became ${chipCount(chips)}.`, true); openCashier(1); renderLobby(); };
      } },
    { name: 'Rewards', html: () => {
      const aw = allowWait(), worth = m2(wallet + chipsTotal(chips) + (escrow() ? escrow().amount : 0));
      const broke = worth < 5, bw = backWait(), cool = bw > 0;
      return `<div class="tiles">
        <div><b>${money(ALLOW())}</b><span>Allowance, every hour. Grows with your level (level ${Prog.level() + 1}: ${money(E.allowance(Prog.level() + 1, Prog.pr()))})</span><button class="btn-g" id="rw-day" ${aw ? 'disabled' : ''}>${aw ? `Back in ${waitTxt(aw)}` : 'Claim'}</button></div>
        <div><b>${money(econ.comps)}</b><span>Comps earned: about $1 for every $100 you bet</span><button class="btn-g" id="rw-comp" ${econ.comps >= 1 ? '' : 'disabled'}>Cash in comps</button></div>
        <div><b>${money(ALLOW())}</b><span>Comeback cash when you’re down to under $5, every 5 minutes</span><button class="btn-g" id="rw-back" ${broke && !cool ? '' : 'disabled'}>${broke ? (cool ? `Back in ${waitTxt(bw)}` : 'Claim') : 'Not needed'}</button></div></div>
        <p class="note">All of this is play money. Nothing here can be bought, won or cashed out for real.</p>
        <p class="note">Want a clean slate? Start a new save or reset this one under <button class="linkbtn" id="rw-saves">Saves</button>.</p>`; },
      after: el => {
        el.querySelector('#rw-day').onclick = () => { if (allowWait()) return; const a = ALLOW(); econ.lastDaily = Date.now(); creditWallet(a, `${money(a)} allowance added to your cash.`); Snd.cash(); openCashier(2); renderLobby(); };
        el.querySelector('#rw-comp').onclick = () => { const a = Math.floor(econ.comps * 100) / 100; econ.comps = m2(econ.comps - a); creditWallet(a, `${money(a)} in comps added to your cash.`); Snd.cash(); openCashier(2); renderLobby(); };
        el.querySelector('#rw-back').onclick = () => { if (backWait()) return; const a = ALLOW(); econ.lastComeback = Date.now(); creditWallet(a, `${money(a)} comeback stake added. Good luck!`); Snd.cash(); openCashier(2); renderLobby(); };
        el.querySelector('#rw-saves').onclick = () => openSaves();
      } },
  ];
  openModal('Cashier', tabs, first || 0);
}

// The Bank (1.18): your Vault (savings, free in and out) and the Altitude Card (the casino's credit line).
function openBank(tab = 0) {
  Card.sweep(); Card.checkUpgrade(true);
  const cardFace = () => { const c = Card.info(), w = Card.waitLeft(), why = Card.why();
    return `<div class="ccard k-${Card.key()}" style="--img:url(${ART['card-' + Card.key()]})"><span class="cc-name">${esc(curSave().name)}</span><span class="cc-bal"><small>Balance</small>${money(Card.owed())}</span><span class="cc-line">Line ${money(Card.line())}</span></div>
      <div class="ccstats"><div><span>Available</span><b>${money(Math.max(0, Card.line() - Card.owed()))}</b></div><div><span>Most per draw</span><b>${money(Card.maxDraw())}</b></div><div><span>Next draw</span><b>${w > 0 ? `${Math.ceil(w / 60000)} min` : 'Now'}</b></div><div><span>On-time streak</span><b>${Card.st().streak || 0}</b></div></div>
      ${why ? `<p class="note warn">${why}</p>` : ''}`; };
  const log = () => (econ.bank || []).slice(0, 10).map(x => `<tr><td>${new Date(x.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td>${esc(x.why)}${x.note ? ` <small>${esc(x.note)}</small>` : ''}</td><td class="${x.kind === 'in' ? 'pos' : 'neg'}">${x.kind === 'in' ? '−' : '+'}${money(x.amount)}</td></tr>`).join('');
  const amtRow = (id, ph) => `<div class="row2"><label class="fld">Other amount<input id="${id}" type="number" min="1" step="1" placeholder="${ph}"></label><div class="row end"><button class="btn-g" id="${id}-go">Go</button></div></div>`;
  const wireAmt = (el, id, max, run) => { const inp = el.querySelector('#' + id), go = el.querySelector('#' + id + '-go'); inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go.click(); }); go.onclick = () => { const v = Math.floor(+inp.value || 0); if (!(v >= 1) || v > max() + 1e-9) return toast(`Enter an amount from $1 to ${money(max())}.`); run(v); }; };
  const draws = () => { const m = Card.limit(); return [0.2, 0.5, 1].map(f => Math.max(1, Math.floor(m * f / (m >= 1000 ? 100 : 1)) * (m >= 1000 ? 100 : 1))).filter((v, i, a) => v >= 1 && a.indexOf(v) === i); };
  openModal('Bank', [
    { name: 'Altitude Card', html: () => `<div class="bank">${cardFace()}
        <h4>Draw cash</h4><p class="note">Every draw adds a ${CARD.fee * 100}% fee to what you owe. Most ${money(Card.maxDraw())} a draw, one draw every ${CARD.wait / 60000} minutes. At a table, <b>Sign a marker</b> does the same for chips.</p>
        <div class="buyin">${draws().map(v => `<button class="bi" data-draw="${v}" ${Card.why() ? 'disabled' : ''}><b>${money(v)}</b><span>Owe ${money(m2(v * (1 + CARD.fee)))}</span></button>`).join('')}</div>
        ${Card.owed() > 0 ? `<h4>Pay it back</h4><p class="note">Pay a draw off within 24 hours to grow your on-time streak: every ${CARD.streak} on time raise your line ${CARD.boost * 100}%. While you owe, ${CARD.collect * 100}% of every chip cash-out goes to the card.</p>
        <div class="buyin">${[...new Set([Math.min(Card.owed(), depositable()), Math.min(Math.ceil(Card.owed() / 2), depositable())])].filter(v => v >= 0.01).map(v => `<button class="bi" data-pay="${v}"><b>${money(v)}</b><span>${v >= Card.owed() ? 'Pay in full' : 'Pay half'}</span></button>`).join('')}</div>${amtRow('pay-amt', `Up to ${money(Math.min(Card.owed(), depositable()))}`)}` : ''}
        <p class="note">Cards grow with you: ${CARD.cards.map(c => `${c.name} ${money(c.line)} (level ${c.level})`).join(' · ')}. An upgrade needs your balance under half your line.</p></div>`,
      after: el => {
        el.querySelectorAll('[data-draw]').forEach(b => b.onclick = () => { const got = Card.draw(+b.dataset.draw); if (!got) return toast(Card.why() || 'You can’t draw that now.'); Snd.cash(); toast(`${money(got)} in cash on your ${Card.info().name} card. You owe ${money(Card.owed())}.`, true); openBank(0); renderLobby(); });
        el.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { const p = Card.pay(+b.dataset.pay); if (!p) return; Snd.chip(2); toast(Card.owed() ? `${money(p)} paid. ${money(Card.owed())} to go.` : 'Card paid off in full.', true); openBank(0); renderLobby(); });
        if (el.querySelector('#pay-amt')) wireAmt(el, 'pay-amt', () => Math.min(Card.owed(), depositable()), v => { const p = Card.pay(v); if (p) { Snd.chip(2); toast(`${money(p)} paid.`, true); openBank(0); renderLobby(); } });
      } },
    { name: 'Vault', html: () => `<div class="bank"><div class="vault"><span>Vault</span><b>${money(econ.savings || 0)}</b><small>Safe from the tables. Free to put in and take out.</small></div>
        <h4>Take out</h4><div class="buyin">${[1000, 5000, 25000, 'all'].filter(v => v === 'all' ? econ.savings > 0 : v <= (econ.savings || 0)).map(v => `<button class="bi" data-out="${v}"><b>${money(v === 'all' ? econ.savings : v)}</b><span>${v === 'all' ? 'Everything' : 'Take out'}</span></button>`).join('') || '<p class="note">Your Vault is empty.</p>'}</div>
        <h4>Put in</h4><div class="buyin">${[100, 1000, 10000].filter(v => v <= depositable()).concat(depositable() >= 1 ? ['max'] : []).map(v => `<button class="bi" data-in="${v}"><b>${money(v === 'max' ? depositable() : v)}</b><span>${v === 'max' ? 'All cash and chips' : 'Put in'}</span></button>`).join('') || '<p class="note">Nothing to put in.</p>'}</div>
        ${amtRow('vin-amt', `Up to ${money(depositable())}`)}</div>`,
      after: el => {
        el.querySelectorAll('[data-out]').forEach(b => b.onclick = () => { const v = vaultOut(b.dataset.out === 'all' ? econ.savings : +b.dataset.out); if (v) { Snd.cash(); toast(`${money(v)} out of your Vault.`, true); openBank(1); renderLobby(); } });
        el.querySelectorAll('[data-in]').forEach(b => b.onclick = () => { const v = vaultIn(b.dataset.in === 'max' ? depositable() : +b.dataset.in); if (v) { Snd.chip(2); toast(`${money(v)} into your Vault.`, true); openBank(1); renderLobby(); } });
        wireAmt(el, 'vin-amt', depositable, v => { if (vaultIn(v)) { Snd.chip(2); openBank(1); renderLobby(); } });
      } },
    { name: 'History', html: () => log() ? `<div class="scroll"><table class="t">${log()}</table></div>` : '<p class="note">Nothing yet.</p>' },
  ], tab);
}
const openATM = openBank;
function openOptions() {
  openModal('Options', [{ name: 'Options', html: () => `<div class="rgrid">
    <div><label>Sound</label>${seg('snd', [[1, 'On'], [0, 'Off']], settings.sound ? 1 : 0)}</div>
    <div><label>Volume</label><input type="range" id="op-vol" min="0" max="100" value="${Math.round(settings.volume * 100)}" aria-label="Volume"></div>
    <div><label>Dealing speed</label>${seg('spd', [[1.4, 'Relaxed'], [1, 'Normal'], [0.6, 'Fast']], settings.speed)}</div>
    <div><label>Card colors</label>${seg('fc', [[0, 'Classic'], [1, 'Four-color']], settings.fourColor ? 1 : 0)}</div></div>
    <p class="note">Four-color cards show diamonds in blue and clubs in green, so suits are easier to tell apart at a glance. New cards use it from the next hand.</p>
    <h4>Music</h4><div class="rgrid"><div><label>Music</label>${seg('mus', [['off', 'Off'], ['lounge', 'Lounge jazz'], ['high', 'Late night'], ['floor', 'Casino floor']], settings.music || 'off')}</div>
    <div><label>Music volume</label><input type="range" id="op-mvol" min="0" max="100" value="${Math.round((settings.musicVol != null ? settings.musicVol : .35) * 100)}" aria-label="Music volume"></div></div>
    <p class="note">The music is played live by the game: lounge jazz, a slow late-night mood, or the sound of a busy casino floor. It follows the Sound switch.</p>
    <h4>Accessibility</h4><div class="rgrid"><div><label>Text and buttons</label>${seg('ts', [[1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger']], settings.textScale || 1)}</div>
    <div><label>Colour-blind help</label>${seg('cb', [[0, 'Off'], [1, 'On']], settings.cb ? 1 : 0)}</div>
    <div><label>Motion</label>${seg('rm', [[0, 'Full'], [1, 'Reduced']], document.documentElement.classList.contains('rm') ? 1 : 0)}</div></div>
    <p class="note">Colour-blind help uses four-colour cards, marks red roulette numbers and shows ▲ ▼ beside wins and losses. Reduced motion stills the animated rewards and effects.</p>`,
    after: el => {
      wireSeg(el, (k, v) => {
        if (k === 'snd') { settings.sound = v === '1'; document.querySelectorAll('[data-k="sound"]').forEach(b => b.innerHTML = settings.sound ? IC.snd : IC.mute); if (settings.sound) Snd.chip(2); }
        if (k === 'spd') settings.speed = +v;
        if (k === 'fc') settings.fourColor = v === '1';
        if (k === 'mus') { settings.music = v; Music.start(v); }
        if (k === 'ts') { settings.textScale = +v; applyAccess(); if (S.fit) try { S.fit(); } catch (e) { /* no table */ } }
        if (k === 'cb') { settings.cb = v === '1'; if (!settings.cb) settings.fourColor = false; applyAccess(); }
        if (k === 'rm') { settings.rm = v === '1'; applyAccess(); }
        save();
      });
      const vol = el.querySelector('#op-vol'); vol.oninput = () => { Snd.setVolume(+vol.value / 100); }; vol.onchange = () => { save(); Snd.chip(2); };
      const mv = el.querySelector('#op-mvol'); mv.oninput = () => Music.setVol(+mv.value / 100); mv.onchange = () => save();
    } }]);
}

/* =====================================================================
   Lobby
   ===================================================================== */
function onlineHTML() {
  const ok = DESKTOP || WEB || settings.server;
  return `<section class="online" aria-labelledby="onl-h">
    <div class="onl-top"><h2 id="onl-h">Live tables</h2><span class="onl-status" id="onl-status"></span></div>
    ${ok ? '' : '<p class="note">Online tables run in the desktop app. Download it from the GitHub releases page.</p>'}
    <div class="onl-row"><button class="btn-g" id="chost"${ok ? '' : ' disabled'}>Host a table</button><span class="onl-or">or join a friend’s table</span>
      <div class="joinbox"><input id="jcode" maxlength="6" placeholder="Join code" autocapitalize="characters" spellcheck="false" aria-label="Join code"><button class="btn-o" id="jjoin"${ok ? '' : ' disabled'}>Join</button></div></div>
    <h3 class="mt">Public tables <button class="linkbtn" id="lrefresh">Refresh</button></h3><div id="onl-list" class="tlist"></div>
    <details class="adv"><summary>Server</summary><label class="fld">Server address<input id="srv" value="${esc(Net.server())}" spellcheck="false"></label><p class="note">Leave this as it is unless you run your own Altitude Casino server.</p><button class="btn-o" id="srvsave">Save</button></details>
  </section>`;
}
function renderOnline() {
  const mt = document.querySelector('.m-multi .mtag'); if (mt && !TEST && (WEB || DESKTOP || settings.server)) mt.innerHTML = `<i class="ldot ${Net.status === 'online' ? 'on' : ''}"></i>${Net.status === 'online' ? 'Casino online' : 'Connecting to the casino'}`;
  const st = $('#onl-status'); if (!st) return;
  const s = Net.conn ? Net.status : 'offline';
  const txt = { offline: 'Not connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', waking: 'Waking the casino server (up to a minute)…', online: 'Online' }[s] || s;
  st.textContent = Net.conn && Net.conn.fatal ? Net.conn.fatal : txt; st.className = 'onl-status ' + s;
  const list = $('#onl-list'); if (!list) return;
  if (s !== 'online') { list.innerHTML = '<p class="note">Public tables appear here once you are connected.</p>'; return; }
  list.innerHTML = Net.list.length ? Net.list.map(t => `<div class="trow"><div><b>${esc(t.name)}</b><span>${t.game === 'poker' ? `Poker · ${t.blinds} · ${t.humans} player${t.humans === 1 ? '' : 's'}${t.bots ? ` + ${t.bots} AI` : ''}` : `${GNAME[t.game] || t.game} · ${money(t.min)}–${money(t.max)}`} · ${t.seated}/${t.seats} seated</span></div>${(lk => lk ? `<button class="btn-o lockbtn" disabled title="Opens at level ${lk.level}">${IC_LOCK}Level ${lk.level}</button>` : `<button class="btn-o" data-join="${esc(t.id)}"${t.seated >= t.seats ? ' disabled' : ''}>Join</button>`)(Prog.lock(t.game, t.variant, t.tier | 0))}</div>`).join('')
    : '<p class="note">No public tables right now. Open one and your friends can find it here.</p>';
  list.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { const t = Net.list.find(x => x.id === b.dataset.join); if (t && t.game === 'poker') return openPoker(0); if (t) Net.join({ id: t.id, name: t.name, game: t.game, min: t.min, max: t.max }); });
}
function wireOnline(L) {
  const ok = DESKTOP || WEB || settings.server; if (!L.querySelector('.online')) return;
  L.querySelector('#chost').onclick = () => { settings.mode = 'multi'; save(); renderLobby(); }; // pick the game on the floor, then the stakes
  const jc = L.querySelector('#jcode');
  L.querySelector('#jjoin').onclick = () => {
    const code = jc.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) { toast('Join codes are 6 letters and numbers.'); jc.focus(); return; }
    Net.join({ code, name: 'Table ' + code });
  };
  jc.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') L.querySelector('#jjoin').click(); });
  L.querySelector('#lrefresh').onclick = () => { Net.online().send({ t: 'list' }); };
  L.querySelector('#srvsave').onclick = () => { const v = L.querySelector('#srv').value.trim(); settings.server = v && v !== DEFAULT_SERVER ? v : ''; save(); if (Net.conn) { Net.conn.close(); Net.conn = null; } Net.online(); toast('Server saved.', true); };
  if (ok) Net.online();
  renderOnline();
}

/* =====================================================================
   Slot machines (1.16): Jade Dragon Link, Firecracker Festival, Turbo Strikers, Powder Peak Tycoon
   The engine decides the whole spin at once (free games, Hold & Spin, bursts) and the money is settled straight away;
   this screen then plays it back. Slots are played with cash, like a real machine.
   ===================================================================== */
const SLOT_KEYS = ['dragon', 'fire', 'goal', 'peak', 'blow', 'plains', 'oil'];
const SL_ART = (m, s) => { if (m === 'peak') return ART['sl-peak-' + (s === 'O' ? 'Ol' : s)]; if (s === 'O') return ART['sl-' + m + '-O']; if (s[0] === 'O') return ART['sl-fire-' + s];; return ART['sl-' + m + '-' + s]; };
// The reel pictures are drawn frame by frame (art/ink): `sl-` is the still, `sa-` the same picture moving, `sw-` its move when it wins.
// Live watches the machine: pictures rest while a reel spins (so the spin stays smooth), wake the moment it stops, and play their win move
// while they're lit. The regular pictures (P1-P4) sit still until they're part of a win (Danny, Dec 24); wilds, bonus symbols and prize balls
// always move. A picture without moving frames is left alone.
const Live = {
  map: null, keep: {},
  look() { if (this.map) return; this.map = new Map(); for (const k in ART) if (/^s[aw]-/.test(k)) { const n = k.slice(3), o = { s: ART['sl-' + n], a: ART['sa-' + n], w: ART['sw-' + n], reg: /-P\d$/.test(n) }; if (o.s) [o.s, o.a, o.w].forEach(u => u && this.map.set(u, o)); } },
  // fetch a machine's moving pictures and hold on to them, so changing over never blinks
  load(m) { for (const k in ART) if (new RegExp('^s[aw]-' + m + '-').test(k) && !this.keep[ART[k]]) { const im = new Image(); im.onload = () => { im.ok = true; if (this.root) this.wake(this.root); }; im.src = ART[k]; this.keep[ART[k]] = im; } },
  still(u) { this.look(); const o = this.map.get(u); return o ? o.s : u; },
  set(im) {
    const o = this.map.get(im.src); if (!o) return; const cell = im.closest('.cell'), hit = cell && cell.classList.contains('hit'), ok = u => u && (this.keep[u] || {}).ok;
    const asleep = settings.rm || im.closest('.blur') || im.closest('.dim') || (o.reg && !hit), want = asleep ? o.s : hit && ok(o.w) ? o.w : ok(o.a) ? o.a : o.s; if (im.src !== want) im.src = want;
  },
  wake(root) { this.look(); if (root.tagName === 'IMG') this.set(root); else if (root.querySelectorAll) root.querySelectorAll('img').forEach(i => this.set(i)); },
  watch(el, m) {
    this.stop(); this.look(); this.root = el; this.load(m); this.wake(el);
    this.mo = new MutationObserver(L => { for (const r of L) { if (r.type === 'childList') r.addedNodes.forEach(n => n.nodeType === 1 && this.wake(n)); else { const c = r.target.classList; if (c.contains('cell') || c.contains('strip') || c.contains('reels')) this.wake(r.target); } } });
    this.mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  },
  stop() { if (this.mo) this.mo.disconnect(); this.mo = null; this.root = null; },
};
const SL_JPNAME = { mini: 'MINI', minor: 'MINOR', major: 'MAJOR', grand: 'GRAND' };
const SL_SPEEDS = { slow: { name: 'Slow', k: 1.7, tip: 'Wins stay up longer.' }, normal: { name: 'Normal', k: 1, tip: '' }, fast: { name: 'Fast', k: .5, tip: 'Quick spins.' } };
const SL_MOD = { spin: ['EXTRA SPIN', 'Respins reset to 4'], boost: ['BOOST', 'Every firecracker gets a bonus'], row: ['BIG GRID', 'An extra row: 20 spots'] };
const slShort = v => v >= 1e6 ? '$' + (Math.round(v / 1e5) / 10) + 'M' : v >= 1e4 ? '$' + (Math.round(v / 100) / 10) + 'K' : v >= 100 ? '$' + Math.round(v) : '$' + (Math.round(v * 100) / 100).toFixed(v % 1 ? 2 : 0);
function slotStats() { return stats.slots || (stats.slots = { spins: 0, wagered: 0, won: 0, best: 0, hs: 0, fg: 0, bursts: 0, gold: 0, jp: { mini: 0, minor: 0, major: 0, grand: 0 }, by: {} }); }
class SlotView {
  constructor(m, band = 0) {
    this.m = m; this.band = band | 0; const BB = PROG.slotBands[this.band]; this.bets = E.SLOT_BETS.filter(b => b >= BB[0] - 1e-9 && b <= BB[1] + 1e-9); this.bk = m + (this.band ? ':' + this.band : ''); this.M = E.SLOT_MACHINES[m]; this.game = 'slots'; this.solo = false; this.busy = false; this.auto = false; this.speed = SL_SPEEDS[settings.slotSpeed] ? settings.slotSpeed : settings.slotTurbo ? 'fast' : 'normal'; this.hurry = false;
    const bets = this.bets; settings.slotBet = settings.slotBet || {}; this.bi = Math.max(0, Math.min(bets.length - 1, settings.slotBet[this.bk] != null ? settings.slotBet[this.bk] : this.band ? 0 : 1));
    this.st = (econ.slots = econ.slots || {})[m] || (econ.slots[m] = {}); delete this.st.pots; delete this.st.resort; /* meters used to be saved per bet; now they are only for show */ this.sess = { start: m2(wallet), spins: 0 }; this.shownCash = wallet;
  }
  get bet() { return this.bets[this.bi]; }
  myChips() { return 0; }
  updBank() { this.shownCash = wallet; this.renderCash(); }
  mount() {
    S.game = this; Friends.doing('slots'); document.body.classList.add('attable'); const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden'); wrap.className = 'slotwrap';
    const M = this.M, el = h('div', 'slotroom sm-' + this.m + (this.m === 'peak' ? '' : ' flat')); el.style.setProperty('--bg', `url(${ART['sl-bg-' + this.m]})`); this.el = el; S.el = el; wrap.appendChild(el);
    el.innerHTML = `${this.backHTML()}<div class="sbar">
        <button class="hb" data-k="lobby" aria-label="Back to the lobby">${IC.back}<span class="t">Lobby</span></button>
        <div class="ttl">${esc(M.short)}<span class="slroom">${PROG.tiers[this.band].name} room</span></div>${xpPill()}
        <button class="hb" data-k="rules" aria-label="Rules and pays">${IC.odds}<span class="t">Pays</span></button>
        <button class="hb" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>
        <div class="scash"><span>Cash</span><b id="slcash"></b><em id="slsess"></em></div></div>
      <div class="cab">
        <div class="slogo">${esc(M.name)}</div>
        <div class="jps">${E.SLOT_JPS.map(j => `<div class="jpl j-${j}" data-j="${j}"><span>${SL_JPNAME[j]}</span><b></b></div>`).join('')}</div>
        ${M.pots ? `<div class="pots">${'rgb'.split('').map((c, i) => `<div class="pot p-${c}" data-i="${i}"><img src="${ART['sl-pot-' + c]}" alt=""><i class="fill"><s></s></i><span>${SL_MOD[['spin', 'boost', 'row'][i]][0]}</span></div>`).join('')}</div>` : ''}${this.extraHTML()}
        <div class="screen"><div class="reels"></div><div class="hsg hidden"></div><div class="sfx"></div></div>
        <div class="smsg"><span class="ml"></span><b class="mv"></b></div>
      </div>
      <div class="sdeck">
        <div class="betbox"><button class="sbtn mini" data-k="down" aria-label="Lower bet">−</button><div><span>Bet</span><b id="slbet"></b></div><button class="sbtn mini" data-k="up" aria-label="Raise bet">+</button></div>
        <button class="sbtn mini" data-k="max">Max</button>
        <button class="sbtn mini spd" data-k="speed" title="How fast the reels spin and wins are shown"><small>Speed</small>${SL_SPEEDS[this.speed].name}</button>
        <button class="sbtn mini" data-k="auto" aria-pressed="false">Auto</button>
        <button class="sbtn spin" data-k="spin" aria-label="Spin"><span>SPIN</span></button>
        <div class="winbox"><span>Win</span><b id="slwin">$0</b></div>
      </div>`;
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) return this.press(b.dataset.k, b); });
    this.reelsEl = el.querySelector('.reels'); this.hsEl = el.querySelector('.hsg'); this.fxEl = el.querySelector('.sfx');
    this.grid = this.st.last && this.st.last.length === 5 * (this.M.rows || 3) ? this.st.last : this.randomGrid(); this.drawGrid(this.grid, null);
    this.bgFx = new PeakFX(el.querySelector('.bgsnow'), this.backFx()); Live.watch(el, this.m);
    this.renderBet(); this.renderCash(); this.onMeters(); this.renderPots(); this.fit();
    document.title = M.short + ' · Altitude Casino';
    this.msg('Good luck!', '');
  }
  // The room behind the machine drifts slowly, with embers, sparks or stadium lights in the air (2.1). peak.js has its own.
  backHTML() { return `<div class="slbgm" aria-hidden="true"><i></i></div><canvas class="bgsnow" aria-hidden="true"></canvas>`; }
  backFx() { return { dragon: { snow: 34, idle: true, air: { c: ['#ffd66e', '#ff9a3a', '#7dffc0'], up: 1 } }, fire: { snow: 40, idle: true, air: { c: ['#ffb03a', '#ff5a2a', '#ffe9a8'], up: 1.3 }, rockets: ['#ff5a4a', '#ffd24a', '#5ee88a', '#5ab8ff'] }, goal: { snow: 34, idle: true, air: { c: ['#8fe9ff', '#ffffff', '#ffb26a'], up: .7 } } }[this.m] || {}; }
  // A bonus opens with its own scene: the room goes dark, the machine's symbol bursts out of turning light and the name drops in.
  async opening(title, sub, sym, ms = 2100) {
    const o = h('div', 'sopen', `<i class="rays"></i><i class="rays r2"></i><canvas></canvas><img src="${ART[sym] || SL_ART(this.m, sym)}" alt=""><b>${title.split(' ').map(w => `<span>${[...w].map(c => `<u>${esc(c)}</u>`).join('')}</span>`).join(' ')}</b><em>${sub || ''}</em>`); if (ART[sym]) o.classList.add('au'); o.querySelectorAll('u').forEach((u, i) => u.style.setProperty('--i', i)); this.el.appendChild(o);
    const fx = new PeakFX(o.querySelector('canvas')), C = { dragon: ['#ffd66e', '#5effb0'], fire: ['#ffd24a', '#ff5a3a'], goal: ['#8fe9ff', '#ffb26a'], peak: ['#ffffff', '#ffd66e'], blow: ['#ffe9a8', '#ff9a4a'], plains: ['#ffe9a8', '#8fb8ff'], oil: ['#ffd66e', '#ff8a4a'] }[this.m], go = () => { const W = o.clientWidth, H = o.clientHeight; fx.sparks(W / 2, H * .42, 90, C, Math.max(W, H) * .9, 1.3); };
    requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(() => { if (!this.dead) go(); }, 650 * this.pace); await this.wait(ms); o.classList.add('out'); setTimeout(() => { fx.stop(); o.remove(); }, 450);
  }
  // The panel beside the reels on a computer. Machines with a feature of their own show it there; this one says what to look out for.
  extraHTML() { return this.m === '-' ? `<div class="sinfo" aria-hidden="true">${[['O', '6 fireballs', 'Hold &amp; Spin'], ['S', '3 gongs', `${this.M.fg} free games`], ['W', 'Dragon wilds', 'Reels 2, 3 and 4']].map(([k, a, b]) => `<div><img src="${SL_ART(this.m, k)}" alt=""><b>${a}</b><span>${b}</span></div>`).join('')}</div>` : ''; }
  randomGrid() { const R = E.slotReels(this.M).base, g = []; for (let r = 0; r < 5; r++) { const s = R[r], p = Math.floor(Math.random() * s.length); for (let y = 0; y < 3; y++) g.push(s[(p + y) % s.length] === 'O' ? 'P4' : s[(p + y) % s.length]); } return g; }
  // ---------- layout: the cabinet grows to fit the screen; phones held sideways get side panels ----------
  fit() {
    const vw = innerWidth, vh = innerHeight, land = vw / vh > 1.25, el = this.el; if (!el) return;
    // A computer screen: the reels take the full height between the top bar and the buttons, with a column on either side: the machine's
    // feature on the left, the jackpots on the right (Dec 24, designed for 16:9). A phone on its side has its own side panels.
    const cabl = land && vh >= 600, wide = land && !cabl;
    el.classList.toggle('wide', wide); el.classList.toggle('cabl', cabl); const rows = this.rows || 3, pots = this.M.pots ? 1 : this.M.trail ? 1.5 : this.M.match ? .82 : this.M.build ? 1.05 : 0; el.style.setProperty('--rows', rows);
    const side = wide ? Math.max(150, Math.min(270, vw * .2)) : 0, set = (k, v) => el.style.setProperty(k, v);
    let c, ch;
    const dkz = cabl ? Math.max(1, Math.min(vh / 830, vw / 1440)) : 1, hz = cabl ? Math.max(1, Math.min(vh / 800, vw / 1420)) : 1; set('--dkz', dkz.toFixed(3)); set('--hz', hz.toFixed(3));
    if (cabl) {
      const top = 52 * hz, bot = 118 * dkz, gap = Math.max(10, vw * .0105), least = Math.max(168, vw * .125); ch = (vh - top - bot - 12) / (rows + .62); c = Math.min(ch * 1.12, (vw - 2 * least - 5 * gap) / 5.2); ch = Math.min(ch, c * 1.1);
      set('--bot', bot.toFixed(0) + 'px'); set('--pg', gap.toFixed(0) + 'px'); set('--pw', Math.min(c * 1.75, (vw - c * 5.2) / 2 - gap * 2.2).toFixed(0) + 'px');
    }
    else if (wide) { c = Math.min((vw - 2 * side - 64) / 5.2, (vh - 52 - 26) / (rows + .5 + pots)); c = Math.max(40, Math.min(c, 200)); ch = c; }
    else { // upright: the reels take the width; symbols grow taller into the spare height
      c = Math.max(40, Math.min((vw - 14) / 5.2, 150)); const over = c * (.62 + .5 + .5 + .3 + .5 + pots - (this.M.trail ? .75 : this.M.match ? .55 : 0)) + 52 + 128 + 30;
      ch = Math.max(c, Math.min(c * 1.32, (vh - over) / rows));
    }
    el.style.setProperty('--c', c.toFixed(1) + 'px'); el.style.setProperty('--ch', ch.toFixed(1) + 'px'); el.style.setProperty('--side', side + 'px'); el.style.setProperty('--dz', wide ? Math.max(.85, Math.min(1.35, side / 200, vh / 520)).toFixed(2) : 1);
  }
  // ---------- drawing ----------
  cellHTML(sym, orb, mult) {
    const s = orb ? (this.m === 'fire' ? 'O' + (orb.col || 'r') : 'O') : sym;
    return `<div class="cell y-${orb ? 'O' : sym}${orb ? ' orb' : ''}${sym === 'W' ? ' wild' : ''}${sym === 'S' ? ' scat' : ''}"><img src="${SL_ART(this.m, s)}" alt="" draggable="false">${orb ? this.orbLabel(orb) : ''}${mult > 1 ? `<i class="wm">×${mult}</i>` : ''}</div>`;
  }
  orbInner(o) { return `<img src="${SL_ART(this.m, this.m === 'fire' ? 'O' + (o.col || 'r') : 'O')}" alt="" draggable="false">${this.orbLabel(o)}`; }
  orbLabel(o) { return o.j ? `<b class="ov jp j-${o.j}">${SL_JPNAME[o.j]}</b>` : o.burst ? `<b class="ov">${slShort(o.burst.mult * this.bet)}</b>` : `<b class="ov">${slShort(o.v * this.bet)}</b>`; }
  drawGrid(grid, orbs, mults) {
    this.reelsEl.innerHTML = [0, 1, 2, 3, 4].map(r => `<div class="reel" data-r="${r}"><div class="strip">${[0, 1, 2].map(y => this.cellHTML(grid[r * 3 + y], orbs && orbs[r * 3 + y], mults && mults[r * 3 + y])).join('')}</div></div>`).join('');
  }
  cells() { return [...this.reelsEl.querySelectorAll('.strip')].flatMap(s => [...s.children]); }
  renderBet() { const b = this.el.querySelector('#slbet'); if (b) b.textContent = money(this.bet); this.onMeters(); this.renderPots(); }
  renderCash() {
    const c = this.el && this.el.querySelector('#slcash'); if (c) c.textContent = money(this.shownCash);
    const s = this.el && this.el.querySelector('#slsess'); if (s) { const d = m2(this.shownCash - this.sess.start); s.innerHTML = this.sess.spins ? (d >= 0 ? '+' : '−') + money(Math.abs(d)) + '<i class="ss"> this session</i>' : ''; s.className = d > 0 ? 'up' : d < 0 ? 'down' : ''; }
  }
  onMeters() {
    if (!this.el) return; const mt = SlotMeters.get(this.m), B = this.bet;
    const val = { grand: mt.grand * B, major: mt.major * B, minor: E.SLOT_FIXED.minor * B, mini: E.SLOT_FIXED.mini * B };
    for (const j of E.SLOT_JPS) { const b = this.el.querySelector(`.jpl.j-${j} b`); if (b) { b.textContent = money(val[j]); b.style.setProperty('--len', Math.max(6, b.textContent.length)); } }
  }
  // Meters above the reels (the pots, the resort's buildings, the boost gauge) are only for show, by Danny's call: they start part-full at
  // random whenever you sit down, creep up with every symbol, stay put when the bet changes, and pop when the engine starts the bonus.
  // They never tell you how close a bonus is, and the rules say so.
  sitMeters(n) { this.vis = Array.from({ length: n }, () => .16 + Math.random() * .62); }
  addMeter(i, n = 1) { for (let k = 0; k < n; k++) this.vis[i] += (.98 - this.vis[i]) * (.025 + Math.random() * .075); }
  resetMeter(i) { this.vis[i] = .05 + Math.random() * .3; }
  renderPots(full) { // full: pots to show filled to the brim (they are about to burst)
    if (!this.M.pots || !this.el) return; if (!this.vis) this.sitMeters(3);
    this.el.querySelectorAll('.pot').forEach((el, i) => { const f = full && full.includes(i) ? 1 : this.vis[i]; el.querySelector('.fill s').style.width = (f * 100) + '%'; el.style.setProperty('--f', f.toFixed(3)); el.classList.toggle('hot', f >= .74); });
  }
  msg(label, value) { const m = this.el.querySelector('.smsg'); m.querySelector('.ml').textContent = label || ''; m.querySelector('.mv').textContent = value || ''; }
  setWin(v) { const w = this.el.querySelector('#slwin'); if (w) w.textContent = money(v); }
  get pace() { return SL_SPEEDS[this.speed].k; }
  wait(ms) { const k = this.pace * (this.hurry ? .15 : 1); return new Promise(r => setTimeout(r, ms * k)); }
  // ---------- controls ----------
  press(k, b) {
    if (k === 'lobby') return this.leave();
    if (k === 'sound') { settings.sound = !settings.sound; save(); b.innerHTML = settings.sound ? IC.snd : IC.mute; return; }
    if (k === 'rules') return openModal(this.M.name, slotRulesTabs(this.m, this.bet));
    if (k === 'speed') { const o = Object.keys(SL_SPEEDS); this.speed = o[(o.indexOf(this.speed) + 1) % o.length]; settings.slotSpeed = this.speed; delete settings.slotTurbo; save(); b.innerHTML = `<small>Speed</small>${SL_SPEEDS[this.speed].name}`; toast(`Speed: ${SL_SPEEDS[this.speed].name}. ${SL_SPEEDS[this.speed].tip}`, true); return; }
    if (k === 'auto') { this.auto = !this.auto; b.classList.toggle('on', this.auto); b.setAttribute('aria-pressed', this.auto); if (this.auto && !this.busy) this.spin(); return; }
    if (k === 'spin') { if (this.busy) { this.hurry = true; if (this.auto) { this.auto = false; this.syncAuto(); } return; } return this.spin(); }
    if (this.busy) return;
    if (k === 'up' || k === 'down' || k === 'max') {
      const n = this.bets.length; if (k === 'up') this.bi = Math.min(n - 1, this.bi + 1); else if (k === 'down') this.bi = Math.max(0, this.bi - 1);
      else { let i = n - 1; while (i > 0 && this.bets[i] > wallet) i--; this.bi = i; }
      settings.slotBet[this.bk] = this.bi; save(); this.renderBet(); this.drawGrid(this.grid, this.lastOrbs, null); Snd.chip(1);
    }
  }
  syncAuto() { const a = this.el.querySelector('[data-k="auto"]'); if (a) { a.classList.toggle('on', this.auto); a.setAttribute('aria-pressed', this.auto); } }
  onKey(e) { if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest && e.target.closest('input,#modal')) return; e.preventDefault(); this.press('spin'); } else if (e.key === 'Escape') closeModal(); }
  leave() { if (this.busy) { this.hurry = true; this.leaving = true; return; } this.dead = true; this.auto = false; Live.stop(); if (this.bgFx) this.bgFx.stop(); save(); hideTable(); showLobby(); }
  destroy() { this.dead = true; Live.stop(); if (this.bgFx) this.bgFx.stop(); }
  // ---------- one spin ----------
  async spin() {
    if (this.busy || this.dead) return; const B = this.bet;
    if (wallet + 1e-9 < B) {
      this.auto = false; this.syncAuto();
      let i = this.bi; while (i > 0 && this.bets[i] > wallet) i--;
      if (this.bets[i] <= wallet && i !== this.bi) { this.bi = i; settings.slotBet[this.bk] = i; this.renderBet(); toast(`Bet lowered to ${money(this.bets[i])}: that's what your cash covers.`); return; }
      toast(chipsTotal(chips) > 0 ? 'Out of cash. Cash in chips at the Cashier in the lobby.' : 'Out of cash. Visit the Bank in the lobby for your Altitude Card.'); return;
    }
    this.busy = true; this.hurry = false; this.el.classList.add('busy');
    // the money: bet out, the whole result in, saved at once
    wallet = m2(wallet - B); const mt = SlotMeters.get(this.m), res = E.slotSpin(this.m, B, this.st, { major: mt.major, grand: mt.grand });
    const jp0 = Object.values(slotStats().jp).reduce((a, b) => a + b, 0); wallet = m2(wallet + res.win); this.st.last = res.grid; this.record(res); const jpN = Object.values(slotStats().jp).reduce((a, b) => a + b, 0) - jp0;
    const xp = E.xpFor(m2(res.win - B), this.band, PROG.slotFactor); // XP only when the spin pays more than the bet
    save(); if (DESKTOP) pushSave(true);
    SlotMeters.after(this.m, res); Promos.feed(B); earnComps(B * (1 - E.SLOT_RTP), B);
    this.shownCash = m2(this.shownCash - B); this.renderCash(); this.setWin(0); this.msg('', ''); this.sess.spins++;
    this.paid = 0;
    try { await this.play(res); } catch (e) { console.error(e); }
    this.shownCash = wallet; this.renderCash(); this.onMeters(); this.renderPots();
    Rw.played('slot'); Ach.slot(this.m, res, jpN); Ach.show(); Chal.bump('slot.spin', 1); if (res.hs || (res.fg && res.fg.spins.some(x => x.hs))) Chal.bump('slot.hs', 1); if (res.fg || res.trail || res.match || res.wheel || res.field || res.thunder || res.check || res.herd || (res.build && res.build.length)) Chal.bump('slot.fg', 1);
    if (xp && !this.dead) { Prog.add(xp, { game: 'slot', machine: this.m, profit: m2(res.win - B), tier: this.band }); xpFloat(Prog.boosted(xp)); }
    this.busy = false; this.el.classList.remove('busy');
    if (this.leaving) return this.leave();
    if (this.auto && !this.dead) setTimeout(() => { if (this.auto && !this.busy && !this.dead) this.spin(); }, (res.win <= 0 ? 350 : res.hs || res.fg || res.trail || res.match || res.wheel || res.herd || res.thunder || res.check || res.field || res.mult >= 15 ? 2600 : 1500) * this.pace); // time to see a win before auto play spins again
  }
  record(res) {
    const s = slotStats(), B = res.bet; s.spins++; s.wagered = m2(s.wagered + B); s.won = m2(s.won + res.win); if (res.win > s.best) s.best = res.win;
    const by = s.by[this.m] || (s.by[this.m] = { spins: 0, wagered: 0, won: 0 }); by.spins++; by.wagered = m2(by.wagered + B); by.won = m2(by.won + res.win);
    const hsAll = [res.hs].concat(res.fg ? res.fg.spins.map(x => x.hs) : []).filter(Boolean);
    s.hs += hsAll.length; if (res.fg) s.fg++; if (res.burst) s.bursts++;
    for (const H of hsAll) { for (const j of H.jps) s.jp[j]++; for (const o of H.cells) if (o && o.burst) { s.gold++; for (const j of o.burst.jps) s.jp[j]++; } }
    if (this.M.herd || this.M.field) { const T = res.thunder, js = (T ? T.spins : []).concat(res.herd || []).map(q => q.strike && q.strike.j).concat(res.field ? res.field.wells.map(q => q.j) : []).filter(Boolean); js.forEach(j => s.jp[j]++); if (res.herd || T) s.storms = (s.storms | 0) + 1; if (res.field || res.check) s.strikes = (s.strikes | 0) + 1; const j = ['grand', 'major', 'minor'].find(q => js.includes(q)); if (j) SlotMeters.big(this.m, SL_JPNAME[j], res.win, res.mult, j); else if (res.mult >= 25) SlotMeters.big(this.m, T ? 'Thunder Spins' : res.herd ? 'Stampede' : res.field ? 'Big Strike' : res.check ? 'Royalties' : 'Big Win', res.win, res.mult); return; }
    if (res.build) { const js = [].concat(res.wheel && res.wheel.amt ? [res.wheel.seg] : [], ...res.build.map(F => F.houses.filter(q => q.j).map(q => q.j))); js.forEach(j => s.jp[j]++); s.builds = (s.builds | 0) + res.build.length; const j = ['grand', 'major', 'minor'].find(q => js.includes(q)); if (j) SlotMeters.big(this.m, SL_JPNAME[j], res.win, res.mult, j); else if (res.build.length && res.mult >= 25) SlotMeters.big(this.m, 'Blowdown', res.win, res.mult); return; }
    if (res.match) { const T = res.match, j = T.trophy && T.trophy.j; s.matches = (s.matches | 0) + 1; if (T.win) s.mwins = (s.mwins | 0) + 1; if (j) s.jp[j]++; if (j && j !== 'mini') SlotMeters.big(this.m, SL_JPNAME[j], res.win, res.mult, j); else if (res.mult >= 25) SlotMeters.big(this.m, `${T.you}–${T.them} Win`, res.win, res.mult); return; }
    if (res.trail) { s.trips = (s.trips | 0) + 1; const k = res.trail.peak; if (k) { s.peaks = (s.peaks | 0) + 1; s.jp[k.j]++; } if (k && k.j !== 'mini') SlotMeters.big(this.m, SL_JPNAME[k.j], res.win, res.mult, k.j); else if (res.mult >= 25) SlotMeters.big(this.m, 'Mountain Trip', res.win, res.mult); return; }
    // tell the slot floor about the big ones
    const top = ['grand', 'major', 'minor'].find(j => hsAll.some(H => H.jps.includes(j) || H.cells.some(o => o && o.burst && o.burst.jps.includes(j))));
    const mult = res.mult;
    if (top) SlotMeters.big(this.m, SL_JPNAME[top], res.win, mult, top);
    else if (res.fg && res.fg.total >= 25) SlotMeters.big(this.m, 'Free Games', res.win, mult);
    else if (res.hs && res.hs.mult >= 25) SlotMeters.big(this.m, 'Hold & Spin', res.win, mult);
    else if (mult >= 50) SlotMeters.big(this.m, 'Big Win', res.win, mult);
  }
  // ---------- playback ----------
  async play(res) {
    await this.spinReels(res, false);
    this.lastOrbs = res.orbs;
    await this.showWins(res, res.lineMult, !res.hs && !res.fg);
    if (res.potAdd) await this.potsAfter(res);
    if (res.hs) await this.holdSpin(res, res.hs);
    if (res.fg) await this.freeGames(res);
    const tot = res.win; this.hurry = false; // STOP skips the show, never the result
    if (tot > 0) { this.msg(res.fg || res.hs ? 'Total win' : 'Win', money(tot)); this.setWin(tot); if (res.mult >= 15) await this.bigWin(tot, res.mult); }
    else this.msg(this.auto ? 'Auto play' : 'Spin again', '');
  }
  async spinReels(s, free) {
    const R = E.slotReels(this.M)[free ? 'free' : 'base'], grid = s.grid, n = 14 + (this.speed === 'fast' ? 0 : 6);
    this.reelsEl.classList.remove('show'); this.cells().forEach(x => x.classList.remove('hit')); // the last win stays lit until the next spin
    Snd.burst(0, { f0: 500, f1: 1400, q: .7, dur: .25, gain: .06, attack: .02 });
    const reels = [...this.reelsEl.children]; const c = parseFloat(getComputedStyle(this.el).getPropertyValue('--ch')) || 100;
    // anticipation: two scatters on reels 1 and 3, or 4+ orbs, slow the reels still to come
    const scatBy = r => grid.slice(0, r * 3).filter(g => g === 'S').length, orbBy = r => grid.slice(0, r * 3).filter(g => g === 'O').length;
    let t = 0;
    const tasks = reels.map((reel, r) => {
      const old = [...reel.querySelectorAll('.cell')].slice(0, 3).map(x => x.outerHTML).join('');
      const rand = []; const st = R[r]; let p = Math.floor(Math.random() * st.length); for (let i = 0; i < n + r * 3; i++) { const g = st[(p + i) % st.length]; rand.push(this.cellHTML(g === 'O' ? 'P' + (1 + (i % 4)) : g)); }
      const fin = [0, 1, 2].map(y => this.cellHTML(grid[r * 3 + y], s.orbs[r * 3 + y], s.wmult && s.wmult[r * 3 + y])).join('');
      const strip = reel.querySelector('.strip'); strip.innerHTML = fin + rand.join('') + old;
      const rows = 3 + rand.length; strip.style.transition = 'none'; strip.style.transform = `translateY(${-rows * c}px)`; strip.classList.add('blur');
      const ant = (r === 4 && scatBy(4) >= 2) || (!this.M.trail && !this.M.match && r >= 3 && orbBy(r) >= 3 && orbBy(r) < 6);
      const dur = (650 + r * 230) * Math.max(.6, this.pace) + (ant ? 1200 : 0); t = Math.max(t, dur);
      return new Promise(done => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (ant) setTimeout(() => reel.classList.add('ant'), dur - 1300);
          strip.style.transition = `transform ${dur * (this.hurry ? .3 : 1)}ms cubic-bezier(.25,.05,.25,1.06)`; strip.style.transform = 'translateY(0)';
          setTimeout(() => strip.classList.remove('blur'), dur * (this.hurry ? .3 : 1) - 160);
          setTimeout(() => { reel.classList.remove('ant'); strip.style.transition = 'none'; strip.innerHTML = fin; Snd.clack(.7); if (grid.slice(r * 3, r * 3 + 3).includes('O')) this.orbSound(); if (grid.slice(r * 3, r * 3 + 3).includes('S')) Snd.tone(0, 880, { dur: .3, gain: .04 }); done(); }, dur * (this.hurry ? .3 : 1) + 20);
        }));
      });
    });
    await Promise.all(tasks);
  }
  // The same spin for machines with their own number of rows (three, four or six). o.cell(k) draws a final spot, o.ant(reel, count) says which
  // reels slow down for suspense, o.land(column) plays the sounds of what stopped.
  async spinRows(s, strip = 'base', o = {}) {
    const rows = s.grid.length / 5, R = E.slotReels(this.M)[strip], grid = s.grid, fast = this.speed === 'fast', n = 12 + (fast ? 0 : 6), at = (r, y) => { const k = r * rows + y; return o.cell ? o.cell(k) : this.cellHTML(grid[k]); };
    this.reelsEl.classList.remove('show'); this.cells().forEach(x => x.classList.remove('hit')); Snd.burst(0, { f0: 500, f1: 1400, q: .7, dur: .25, gain: .06, attack: .02 }); const reels = [...this.reelsEl.children], first = this.reelsEl.querySelector('.cell'), ch = first ? first.getBoundingClientRect().height / (first.offsetHeight ? first.getBoundingClientRect().height / first.offsetHeight : 1) : 100, by = r => g => grid.slice(0, r * rows).filter(x => x === g).length, base = strip === 'base'; let late = 0;
    await Promise.all(reels.map((reel, r) => {
      const old = [...reel.querySelectorAll('.cell')].slice(0, rows).map(x => x.outerHTML).join(''), st = R[r], rand = []; let p = Math.floor(Math.random() * st.length); for (let i = 0; i < n + r * 3; i++) rand.push(this.cellHTML(st[(p + i) % st.length])); const fin = Array.from({ length: rows }, (_, y) => at(r, y)).join(''), sp = reel.querySelector('.strip'); sp.innerHTML = fin + rand.join('') + old;
      sp.style.transition = 'none'; sp.style.transform = `translateY(${-(rows + rand.length) * ch}px)`; sp.classList.add('blur'); const ant = !!(o.ant && o.ant(r, by(r))); if (ant) late += 900; const dur = ((base ? 650 : 480) + r * (base ? 230 : 150)) * Math.max(.6, this.pace) + late, k = this.hurry ? .3 : 1;
      return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (ant) setTimeout(() => reel.classList.add('ant'), Math.max(0, dur - 1100)); sp.style.transition = `transform ${dur * k}ms cubic-bezier(.25,.05,.25,1.06)`; sp.style.transform = 'translateY(0)'; setTimeout(() => sp.classList.remove('blur'), dur * k - 160);
        setTimeout(() => { reel.classList.remove('ant'); sp.style.transition = 'none'; sp.innerHTML = fin; Snd.clack(.7); const col = grid.slice(r * rows, r * rows + rows); if (o.land) o.land(col, r); else if (col.includes('S')) { Snd.tone(0, 880, { dur: .3, gain: .04 }); Snd.tone(.08, 1175, { dur: .3, gain: .03 }); } done(); }, dur * k + 20);
      })));
    }));
  }
  orbSound() { if (this.m === 'fire') { Snd.burst(0, { f0: 3000, f1: 600, q: .8, dur: .12, gain: .14 }); Snd.burst(.05, { f0: 2200, q: 1, dur: .08, gain: .08 }); } else { Snd.tone(0, 110, { dur: .25, gain: .06, type: 'triangle' }); Snd.burst(0, { f0: 2400, f1: 5000, q: 2, dur: .2, gain: .04 }); } }
  async showWins(s, mult, keep) {
    if (!s.wins || !s.wins.length) { if (s.scat >= 3) { this.cells().forEach((c, k) => c.classList.toggle('hit', s.grid[k] === 'S')); this.reelsEl.classList.add('show'); await this.wait(900); this.reelsEl.classList.remove('show'); } return; }
    const set = new Set(); s.wins.forEach(w => w.cells.forEach(k => set.add(k)));
    this.cells().forEach((c, k) => { const on = set.has(k); c.classList.toggle('hit', on); const im = on && c.querySelector('img'); if (im) c.style.setProperty('--sy', `url(${Live.still(im.src)})`); }); this.reelsEl.classList.add('show');
    const amt = mult * this.bet; const best = s.wins.slice().sort((a, b) => b.mult - a.mult)[0];
    this.msg(`${best.n} × ${slName(this.m, best.s)}${s.wins.length > 1 ? ` + ${s.wins.length - 1} more` : ''}`, '');
    await this.countUp(amt, mult);
    if (keep) return; // nothing follows: the win stays lit until the next spin
    await this.wait(mult >= 2 ? 1300 : 800); this.reelsEl.classList.remove('show'); this.cells().forEach(c => c.classList.remove('hit'));
  }
  async countUp(amt, mult) { // adds to the win meter, ticking
    const from = this.paid, to = m2(from + amt), dur = Math.min(3400, 500 + 320 * Math.sqrt(Math.max(0, mult))) * this.pace;
    if (mult >= 1) Snd.win(); else Snd.chip(2);
    const t0 = performance.now(); let lastTick = 0;
    await new Promise(done => { const f = now => { const k = Math.min(1, (now - t0) / (this.hurry ? dur * .1 : dur)); const v = from + (to - from) * (1 - Math.pow(1 - k, 2)); this.setWin(v); const w = this.el.querySelector('.smsg .mv'); if (w) w.textContent = money(v); if (now - lastTick > 90 && k < 1) { lastTick = now; Snd.burst(0, { f0: 2600, q: 6, dur: .03, gain: .025 }); } if (k < 1 && !this.dead) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    this.paid = to;
  }
  async banner(title, sub, cls = '', ms = 1500) {
    const b = h('div', 'sbanner ' + cls, `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`); this.fxEl.appendChild(b);
    await this.wait(ms); b.classList.add('out'); setTimeout(() => b.remove(), 400);
  }
  async potsAfter(res) {
    const add = res.potAdd, B = res.burst || []; add.forEach((n, i) => { if (n) this.addMeter(i, n); }); this.renderPots();
    this.el.querySelectorAll('.pot').forEach((el, i) => { if (add[i]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } });
    if (B.length) {
      await this.wait(260); this.renderPots(B); this.el.querySelectorAll('.pot').forEach((el, i) => { if (B.includes(i)) el.classList.add('swell'); }); for (let k = 0; k < 6; k++) Snd.burst(k * .1, { f0: 900 + k * 260, q: 4, dur: .06, gain: .06 }); await this.wait(760);
      for (const i of B) { const el = this.el.querySelectorAll('.pot')[i], r = el.getBoundingClientRect(), o = this.el.getBoundingClientRect(); el.classList.remove('swell'); el.classList.add('burst'); Snd.burst(0, { f0: 4000, f1: 500, q: .6, dur: .35, gain: .16 }); if (this.bgFx) this.bgFx.sparks(r.left - o.left + r.width / 2, r.top - o.top + r.height * .4, 60, [['#ff5a4a', '#ffd24a'], ['#5ee88a', '#ffe9a8'], ['#5ab8ff', '#ffe9a8']][i], 420, 1.1); this.resetMeter(i); setTimeout(() => { el.classList.remove('burst'); }, 1600); }
      await this.banner('POT BURST!', B.map(i => SL_MOD[['spin', 'boost', 'row'][i]][0]).join(' + '), 'burst', 1500); this.renderPots();
    }
  }
  // Hold & Spin: the orbs lock, every empty spot spins on its own.
  async holdSpin(s, H) {
    if (s.added) { this.msg('The pot adds firecrackers', ''); }
    Snd.jackpot(false); await this.opening('HOLD & SPIN', H.mods && Object.keys(H.mods).length ? Object.keys(H.mods).map(k => SL_MOD[k][0]).join(' · ') : `${H.respins} respins · every new ${this.orbWord()} resets them`, this.m === 'fire' ? 'Or' : 'O', 2100);
    const rows = H.rows, g = this.hsEl; this.rows = rows; this.fit();
    g.style.setProperty('--rows', rows); g.classList.remove('hidden'); this.reelsEl.classList.add('dim'); this.el.classList.add('inhs');
    const cells = H.init.slice(); const put = (k, o, fall) => { const c = g.children[k]; c.className = 'hcell full' + (o.j ? ' jpc j-' + o.j : '') + (o.burst ? ' goldc' : ''); c.innerHTML = `<div class="hdrop">${this.orbInner(o)}</div>`; if (fall) this.drop(c); };
    g.innerHTML = Array.from({ length: 5 * rows }, () => '<div class="hcell"></div>').join('');
    // in the grid, cells run reel by reel (column-major): place them with CSS grid order
    [...g.children].forEach((c, k) => { c.style.gridColumn = (Math.floor(k / rows) + 1); c.style.gridRow = (k % rows + 1); });
    // the fireballs that started it drop into their spots one after another, reel by reel
    for (let k = 0; k < cells.length; k++) if (cells[k]) { put(k, cells[k], true); await this.wait(110); }
    const lamps = n => this.msg('Respins left', '●'.repeat(n) + '○'.repeat(Math.max(0, H.respins - n)));
    lamps(H.respins); await this.wait(650);
    const decoy = SL_ART(this.m, this.m === 'fire' ? 'Or' : 'O');
    for (const st of H.steps) {
      await this.respin(g, st.land, put, decoy, async (k, o) => { if (o.j) this.flashJp(o.j); if (o.burst) await this.burst(o, k); });
      lamps(st.left); await this.wait(st.land.length ? 420 : 260);
    }
    await this.wait(400);
    if (H.full) { this.flashJp('grand'); Snd.jackpot(true); await this.banner(this.m === 'goal' ? 'GOAL!!!' : 'GRAND!', `Every spot filled · ${money(this.hitAmount(H))}`, 'grand', 2600); }
    // collect, reel by reel
    this.msg('Collecting', '');
    for (let k = 0; k < g.children.length; k++) {
      const o = H.cells[k]; if (!o) continue; const c = g.children[k]; c.classList.add('take');
      const mult = o.v || o.amt || (o.burst && o.burst.mult) || 0;
      if (o.j) { this.flashJp(o.j); Snd.jackpot(o.j === 'major'); await this.banner(SL_JPNAME[o.j], money(mult * this.bet), 'jp j-' + o.j, o.j === 'major' ? 2200 : 1300); }
      await this.countUp(mult * this.bet, Math.min(mult, 3)); c.classList.remove('take'); c.classList.add('done');
    }
    if (H.full) await this.countUp(this.hitAmount(H), 30);
    await this.wait(600);
    g.classList.add('hidden'); g.innerHTML = ''; this.reelsEl.classList.remove('dim'); this.el.classList.remove('inhs'); this.rows = 3; this.fit();
    this.msg('Hold & Spin win', money(H.mult * this.bet)); await this.wait(900);
  }
  // A respin: every empty spot spins like its own little reel (symbols falling past), the spots stop one at a time,
  // reel by reel, and a prize that lands drops into its spot under gravity, squashes on impact and settles.
  async respin(g, land, put, decoy, after) {
    const L = new Map(land), empty = [...g.children].map((c, k) => [c, k]).filter(([c]) => !c.classList.contains('full'));
    const strip = Array.from({ length: 6 }, (_, i) => `<i>${i % 3 === 1 ? `<img src="${decoy}" alt="" draggable="false">` : ''}</i>`).join('');
    for (const [c] of empty) { c.classList.add('spinning'); c.innerHTML = `<div class="hwin"><div class="hstrip">${strip}</div></div>`;
      const st = c.querySelector('.hstrip'); st._a = st.animate([{ transform: 'translateY(-50%)' }, { transform: 'translateY(0)' }], { duration: 230 + Math.random() * 50, iterations: Infinity }); }
    Snd.burst(0, { f0: 900, f1: 1600, q: 1, dur: .3, gain: .03 });
    await this.wait(480);
    for (const [c, k] of empty) {
      const st = c.querySelector('.hstrip'); if (st && st._a) st._a.cancel(); c.classList.remove('spinning'); const o = L.get(k);
      if (o) { put(k, o, true); await this.wait(150); if (after) await after(k, o); }
      else { c.innerHTML = ''; c.animate([{ transform: 'translateY(-3%)' }, { transform: 'none' }], { duration: 120, easing: 'cubic-bezier(.2,.8,.3,1)' }); await this.wait(55); }
    }
  }
  // The ball comes in from above the window and falls down its reel, past the spots above, to land in its own spot.
  drop(c) {
    const d = c.querySelector('.hdrop'); if (!d) return;
    const h = c.offsetHeight || 80, fall = c.offsetTop + h + 8, rowsFell = fall / h;          // distance in spots
    const T = Math.max(220, (250 + 120 * Math.sqrt(rowsFell)) * this.pace * (this.hurry ? .4 : 1)), hit = .62;
    c.classList.add('falling');
    d.animate([
      { transform: `translateY(${-fall}px)`, easing: 'cubic-bezier(.5,0,1,.6)' },                     // gravity: slow start, speeding up
      { transform: 'translateY(0) scale(1.08,.86)', offset: hit, easing: 'cubic-bezier(0,.6,.4,1)' },   // hits the bottom of its spot and squashes
      { transform: `translateY(${-h * .1}px) scale(.97,1.04)`, offset: .82, easing: 'cubic-bezier(.6,0,1,.6)' }, // a small bounce
      { transform: 'translateY(0) scale(1)' }], { duration: T });
    setTimeout(() => { if (this.dead) return; c.classList.remove('falling', 'land'); this.orbSound(); void c.offsetWidth; c.classList.add('land'); }, T * hit);
  }
  hitAmount(H) { return (H.grandMult || 0) * this.bet; }
  orbWord() { return { dragon: 'fireball', fire: 'firecracker', goal: 'boost orb' }[this.m]; }
  flashJp(j) { const p = this.el.querySelector('.jpl.j-' + j); if (p) { p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); } }
  // The Fortune Burst: a 3 × 3 Hold & Spin inside the Hold & Spin.
  async burst(o, k) {
    const B = o.burst; Snd.jackpot(true); await this.banner('FORTUNE BURST', 'A golden firecracker!', 'gold', 1500);
    const ov = h('div', 'fburst'); ov.innerHTML = `<div class="fbh">FORTUNE BURST</div><div class="fbg">${Array.from({ length: 9 }, () => '<div class="hcell"></div>').join('')}</div><div class="fbm"></div>`; this.fxEl.appendChild(ov);
    const gg = ov.querySelector('.fbg'), put = (i, x, fall) => { const c = gg.children[i]; c.className = 'hcell full' + (x.j ? ' jpc j-' + x.j : ''); c.innerHTML = `<div class="hdrop"><img src="${SL_ART('fire', 'Oy')}" alt="">${this.orbLabel(x)}</div>`; if (fall) this.drop(c); };
    for (const [i, x] of B.first) { put(i, x, true); await this.wait(150); }
    for (const st of B.steps) { await this.respin(gg, st.land, put, SL_ART('fire', 'Oy')); ov.querySelector('.fbm').textContent = 'Respins left ' + '●'.repeat(st.left); }
    if (B.full) { this.flashJp('major'); await this.banner('MAJOR!', 'Fortune Burst filled', 'jp j-major', 1800); }
    ov.querySelector('.fbm').textContent = 'Fortune Burst: ' + money(B.mult * this.bet); Snd.win(); await this.wait(1400);
    ov.classList.add('out'); setTimeout(() => ov.remove(), 400);
  }
  async freeGames(res) {
    const F = res.fg, n = this.M.fg; this.cells().forEach((c, k) => c.classList.toggle('hit', res.grid[k] === 'S')); this.reelsEl.classList.add('show'); Snd.jackpot(false);
    await this.wait(900); await this.opening(`${n} FREE GAMES`, this.M.fgName, 'W', 2300); this.reelsEl.classList.remove('show');
    this.el.classList.add('infg'); let total = n, i = 0; const startPaid = this.paid;
    for (const s of F.spins) {
      i++; this.msg(`Free game ${i} of ${total}`, money(this.paid - startPaid));
      await this.wait(350); await this.spinReels(s, true); this.lastOrbs = s.orbs;
      await this.showWins(s, s.lineMult);
      if (s.potAdd) await this.potsAfter(s);
      if (s.hs) await this.holdSpin(s, s.hs);
      if (s.retrigger) { total += s.retrigger; await this.banner(`+${s.retrigger} FREE GAMES`, 'Retriggered!', 'fg', 1400); }
    }
    this.el.classList.remove('infg');
    await this.banner('FREE GAMES WIN', money(F.total * this.bet), 'fg', 2000);
  }
  async bigWin(amount, mult) {
    const tier = mult >= 100 ? 'EPIC WIN' : mult >= 40 ? 'MEGA WIN' : 'BIG WIN';
    const ov = h('div', 'bigwin t' + (mult >= 100 ? 3 : mult >= 40 ? 2 : 1), `<b>${tier}</b><span class="bwv">${money(amount)}</span>`);
    for (let i = 0; i < 26; i++) { const c = h('i', 'coin'); c.style.left = (Math.random() * 100) + '%'; c.style.animationDelay = (Math.random() * 1.6) + 's'; c.style.setProperty('--d', (1.4 + Math.random()) + 's'); ov.appendChild(c); }
    this.fxEl.appendChild(ov); Snd.jackpot(true); await this.wait(3400); ov.classList.add('out'); setTimeout(() => ov.remove(), 500);
  }
}
/*PEAK*/
/*STRIKERS*/
/*BLOW*/
/*PLAINS*/
/*OIL*/
/*DJW*/
/*HCF*/
/*PAIGOW*/
/*SMTSTUD*/
/*PRESTIGE*/
/*DRAGON*/
/*FESTIVAL*/
const slotViewOf = m => m === 'plains' ? PlainsView : m === 'oil' ? OilView : m === 'dragon' ? DragonView : m === 'fire' ? FireView : m === 'blow' ? BlowView : m === 'peak' ? PeakView : m === 'goal' ? StrikersView : SlotView;
const SL_NAMES = { plains: { P1: 'Bison', P2: 'Eagle', P3: 'Cougar', P4: 'Elk', W: 'Storm' }, oil: { P1: 'Dusty', P2: 'Oil truck', P3: 'Boots', P4: 'Cactus', W: 'Gusher' }, blow: { P1: 'Mansion pig', P2: 'Brick pig', P3: 'Straw pig', P4: 'Kettle', W: 'Wolf' }, peak: { P1: 'Snow globe', P2: 'Goggles', P3: 'Race skis', P4: 'Cocoa' }, dragon: { P1: 'Tiger', P2: 'Turtle', P3: 'Pagoda', P4: 'Lantern' }, fire: { P1: 'Lotus', P2: 'Fan', P3: 'Gold coin', P4: 'Lantern' }, goal: { P1: 'Your car', P2: 'Rival car', P3: 'Match ball', P4: 'Race wheel' } };
function slName(m, s) { return SL_NAMES[m][s] || { A: 'A', K: 'K', Q: 'Q', J: 'J', T: '10', N: '9', W: 'Wild' }[s] || s; }
// Rules and pays for one machine (house odds live only here, by Danny's call).
function slotRulesTabs(m, bet) {
  if (m === 'peak') return peakRulesTabs(bet);
  const M = E.SLOT_MACHINES[m], img = s => `<img class="psym" src="${SL_ART(m, s)}" alt="">`, row = s => `<tr><td>${img(s)} ${slName(m, s)}</td>${[3, 4, 5].map(n => `<td>${money(M.pays[s][n - 1] * M.scale * bet)}</td>`).join('')}</tr>`;
  const orb = m === 'fire' ? 'Or' : 'O', word = { dragon: 'fireballs', fire: 'firecrackers', goal: 'boost orbs' }[m];
  const pays = { name: 'Pays', html: () => `<p class="note">Pays at your bet of ${money(bet)}, per way. Matching symbols on adjacent reels from the left, on any row: ${M.rows === 4 ? '1,024' : '243'} ways. Wilds (${img('W')}) stand in for every symbol except ${img('S')}${M.herd ? '' : ' and ' + img(orb)}, on reels 2, 3 and 4.</p>
      <table class="t paytab"><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr>${['P1', 'P2', 'P3', 'P4', 'A', 'K', 'Q', 'J', 'T', 'N'].map(row).join('')}</table>` };
  if (m === 'goal') return strikersRulesTabs(pays, bet); if (m === 'blow') return blowRulesTabs(pays, bet); if (m === 'plains') return plainsRulesTabs(pays, bet); if (m === 'oil') return oilRulesTabs(pays, bet);
  return [
    pays,
    { name: 'Features', html: () => `<h4>Hold &amp; Spin</h4><p>Six or more ${word} ${img(orb)} lock in place. Every empty spot then spins on its own: three respins, back to three whenever a new one lands. Each one shows a cash prize or a jackpot. Fill all 15 spots for the <b>Grand</b>.</p>
      ${m === 'fire' ? `<h4>Firecracker pots</h4><p>Red, green and blue firecrackers fly into their pots, and any one of them can burst its pot into Hold &amp; Spin with a power-up: <b>red</b> Extra Spin (respins reset to 4), <b>green</b> Boost (every firecracker gets a bonus), <b>blue</b> Big Grid (an extra row: 20 spots). When six firecrackers start Hold &amp; Spin, pots can burst too.</p><p class="note">How full a pot looks is just for show. Every firecracker has the same chance to burst its pot.</p><h4>Fortune Burst</h4><p>A golden firecracker ${img('Oy')} in Hold &amp; Spin opens a 3 × 3 Hold &amp; Spin with bigger prizes. Fill all nine for the Major. Its total becomes the golden firecracker's prize.</p>` : ''}
      <h4>${M.fgName}</h4><p>Three ${img('S')} on reels 1, 3 and 5 award ${M.fg} free games at your bet, and three more retrigger them. ${m === 'dragon' ? 'Stacked dragon wilds and more fireballs.' : 'More firecrackers, so Hold & Spin comes more often.'} Hold &amp; Spin can start during the free games.</p>` },
    { name: 'Jackpots', html: () => { const mt = SlotMeters.get(m); return `<table class="t paytab"><tr><th>Jackpot</th><th>At ${money(bet)}</th><th>How</th></tr>
      <tr><td>Grand</td><td>${money(mt.grand * bet)}</td><td>Fill every spot in Hold &amp; Spin. Grows with every spin, shared by everyone online; starts again at ${E.SLOT_SEED.grand}× the bet.</td></tr>
      <tr><td>Major</td><td>${money(mt.major * bet)}</td><td>A Major ${word.slice(0, -1)}${m === 'fire' ? ', or a full Fortune Burst' : ''}. Shared and growing; starts at ${E.SLOT_SEED.major}×.</td></tr>
      <tr><td>Minor</td><td>${money(E.SLOT_FIXED.minor * bet)}</td><td>${E.SLOT_FIXED.minor}× the bet</td></tr><tr><td>Mini</td><td>${money(E.SLOT_FIXED.mini * bet)}</td><td>${E.SLOT_FIXED.mini}× the bet</td></tr></table>` } },
    { name: 'Odds', html: () => `<p>This machine pays back <b>${Math.round(E.SLOT_RTP * 100)}%</b> of what's bet over the long run (house edge ${Math.round((1 - E.SLOT_RTP) * 100)}%), including the jackpots. Most of that comes from the features: Hold &amp; Spin about once every ${{ dragon: 95, fire: 105, goal: 85 }[m]} spins, free games about once every ${{ dragon: 155, fire: 145, goal: 160 }[m]}, a Mini about every ${{ dragon: 90, fire: 80, goal: 80 }[m]} spins and a Minor about every ${{ dragon: 380, fire: 340, goal: 340 }[m]}. The Grand comes about once in ${{ dragon: '250,000', fire: '130,000', goal: '220,000' }[m]} spins, so balances swing a lot: plenty of sessions end with nothing left.</p><p class="note">Checked with tens of millions of simulated spins (test/slots.js); the line wins are worked out exactly from the reel strips. Symbol shapes: game-icons.net (CC BY 3.0).</p>` },
  ];
}
function peakRulesTabs(bet) {
  const M = E.SLOT_MACHINES.peak, img = s => `<img class="psym" src="${SL_ART('peak', s)}" alt="">`, row = s => `<tr><td>${img(s)} ${slName('peak', s)}</td>${[3, 4, 5].map(n => `<td>${money(M.pays[s][n - 1] * M.scale * bet)}</td>`).join('')}</tr>`;
  const li = (im, name, txt) => `<li><img class="psym" src="${im}" alt=""><div><b>${name}</b><br>${txt}</div></li>`, bl = b => li(ART['pk-b-' + PK_KEY[b] + '3'], PK_NAME[b], [1, 2, 3].map(s => `<span class="pk-l">${pkStarsHTML(s)} ${pkDoes(b, s)}</span>`).join(''));
  return [
    { name: 'How it works', html: () => `<ol class="pk-how"><li>${img('Ol')}<div><b>Build your resort.</b> Blueprints fly into your chairlift, hot springs or chalet. Any blueprint can finish its building, and that starts a trip up the mountain with that building at three stars.</div></li><li>${img('S')}<div><b>Or find 3 trail maps</b> on reels 1, 3 and 5: they start a trip too.</div></li><li>${img('W')}<div><b>The trip runs by itself.</b> The dice roll, your snowcat drives and collects whatever it lands on. Your buildings stand along the trail and pay more the more stars they have.</div></li><li><img class="psym" src="${ART['pk-pad-peak']}" alt=""><div><b>Reach the summit</b> and your whole trip is multiplied by ${M.top[0][0]} to ${M.top[M.top.length - 1][0]}. Then the Grand Lodge lights up floor by floor for a jackpot.</div></li></ol>
      <p class="note">How finished a building looks is just for show. Every blueprint has the same chance to finish it, at any bet.</p>` },
    { name: 'Mountain trip', html: () => `<p>You start with ${M.rolls} rolls. There are ${M.path.length} spaces to the summit.</p><h4>Your buildings</h4><p>A building you just finished has three stars. The others get one to three at random.</p><ul class="pk-how">${[0, 1, 2].map(bl).join('')}</ul>
      <h4>The other spaces</h4><ul class="pk-how">${li(ART['pk-pad-cash'], 'Cash', 'Pays the amount shown. Higher up the mountain pays more.')}${li(ART['pk-pad-fest'], 'Night festival', 'Every prize after it doubles. The next festival doubles it again: ×2, ×4, ×8.')}${li(ART['pk-pad-slide'], 'Avalanche', `Slides you back ${M.back} spaces and uncovers buried gold.`)}${li(ART['pk-pad-peak'], 'Summit', `Multiplies everything you collected by ${M.top.slice(0, -1).map(x => x[0]).join(', ')} or ${M.top[M.top.length - 1][0]}, then pays a jackpot.`)}${li(ART['pk-catg'] || ART['pk-cat'], 'Golden Trip', `Once in a while the snowcat is golden and every prize starts at ×${M.goldX}.`)}</ul><p class="note">Nothing multiplies the jackpots.</p>` },
    { name: 'Pays', html: () => `<p class="note">Pays at your bet of ${money(bet)}, per way. Matching symbols on adjacent reels from the left, on any row: 243 ways. Wilds (${img('W')}) stand in for every symbol except maps and blueprints, on reels 2, 3 and 4. The snowcat can also drive across one, two or all three rows and leave wilds behind it.</p><table class="t paytab"><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr>${['P1', 'P2', 'P3', 'P4', 'A', 'K', 'Q', 'J', 'T', 'N'].map(row).join('')}</table>` },
    { name: 'Jackpots', html: () => { const mt = SlotMeters.get('peak'), row = (j, amt, t) => `<li class="pk-j j-${j}"><div><b>${SL_JPNAME[j]}</b> <strong>${money(m2(amt * bet))}</strong><br>${t}</div></li>`; return `<p>Reach the summit and the Grand Lodge lights up from the bottom. Every floor is a bigger jackpot. At your bet of ${money(bet)}:</p><ul class="pk-how">${row('grand', mt.grand, `All four floors. Grows with every spin, shared by everyone online; starts again at ${E.SLOT_SEED.grand.toLocaleString('en-US')}× the bet.`)}${row('major', mt.major, `Three floors. Shared and growing; starts at ${E.SLOT_SEED.major}×.`)}${row('minor', E.SLOT_FIXED.minor, `Two floors: ${E.SLOT_FIXED.minor}× the bet.`)}${row('mini', E.SLOT_FIXED.mini, `One floor: ${E.SLOT_FIXED.mini}× the bet. Every trip that reaches the summit pays at least this.`)}</ul>`; } },
    { name: 'Odds', html: () => `<p>This machine pays back <b>${Math.round(E.SLOT_RTP * 100)}%</b> of what's bet over the long run (house edge ${Math.round((1 - E.SLOT_RTP) * 100)}%), including the jackpots. A trip up the mountain comes about once every 49 spins and pays about 28× your bet on average. Half of them pay under 15×, one in ten pays 50× or more, and one in a hundred pays 240× or more. Nearly three trips in ten reach the summit, and about one in 100 is a Golden Trip. The snowcat drives across the reels about once every 44 spins. The Mini comes about every 225 spins, the Minor about every 800, the Major about every 9,800 and the Grand about once in 120,000 spins, so balances swing a lot.</p><p class="note">Checked with tens of millions of simulated spins (test/peak.js). Icons on the trail: game-icons.net (CC BY 3.0).</p>` },
  ];
}
// The slot floor: pick a machine. Shows the live jackpots and the latest big wins from everyone online.
// A slot machine: pick the room (its bets follow the stakes levels, like a casino's high-limit slot room), then play.
function openSlotRoom(m) {
  const g = pieceOf('slot', m), M = E.SLOT_MACHINES[m], lv = Prog.level(), lk0 = Prog.lock('slot', m, 0), mt = SlotMeters.get(m); if (lk0) return toast(`Reach level ${lk0.level} to play ${M.name}.`);
  settings.slotBand = settings.slotBand || {}; let on = settings.slotBand[m] | 0; while (on > 0 && Prog.lock('slot', m, on)) on--;
  const wins = SlotMeters.wins.slice(0, 5), feed = wins.length ? `<div class="slotfeed"><h4>Latest big wins</h4>${wins.map(w => `<p><b>${esc(w.name)}</b> ${w.jp ? `hit the <i class="j-${w.jp}">${esc(w.what)}</i>` : `won ${esc(w.what)}`} on ${E.SLOT_MACHINES[w.m] ? E.SLOT_MACHINES[w.m].short : ''}: <b>${money(w.amount)}</b></p>`).join('')}</div>` : '';
  let drawn = false; const draw = () => { openModal('Pick your stakes', [{ name: 'Rooms', html: () => `${setHero(g)}<div class="stakes">${PROG.slotBands.map(([a, b], i) => { const T = PROG.tiers[i]; return stakeCard({ i, on: i === on, lk: Prog.lock('slot', m, i), attr: `data-band="${i}"`, range: `${money(a)} – ${money(b)}`, name: T.name, mult: T.mult, line: `A spin · Grand pays ${Math.round(mt.grand).toLocaleString('en-US')}×, Major ${Math.round(mt.major)}× your bet` }); }).join('')}</div>${feed}
      <div class="su-foot"><p class="note">Slots play with cash. You have ${money(wallet)}.</p><button class="btn-g" id="sr-go">Play</button></div>`,
    after: tb => { tb.querySelector('#st-how').onclick = () => openHow(g); tb.querySelectorAll('[data-band]').forEach(b => b.onclick = () => { on = +b.dataset.band; Snd.chip(1); draw(); }); tb.querySelector('#sr-go').onclick = () => { settings.slotBand[m] = on; save(); closeModal(); new (slotViewOf(m))(m, on).mount(); }; } }]); if (drawn) $('#modal .sheet').style.animation = 'none'; drawn = true; };
  draw();
}
function pokerStatsHTML() {
  const s = stats.poker || { hands: 0, won: 0, net: 0, best: 0, showdowns: 0 };
  return `<div class="tiles">${tile(s.hands.toLocaleString(), 'Hands dealt')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(s.hands ? Math.round(s.won / s.hands * 100) + '%' : '–', 'Hands won')}${tile(money(s.best), 'Biggest pot won (profit)')}${tile(s.showdowns, 'Showdowns')}</div><p class="note">Real players and the casino's regulars at the poker tables. The house takes only the rake.</p>`;
}
function slotStatsHTML() {
  const s = slotStats(), net = m2(s.won - s.wagered);
  return `<div class="tiles">${tile(s.spins.toLocaleString(), 'Spins')}${tile(signed(net), 'Net result', sgn(net))}${tile(money(s.wagered), 'Total bet')}${tile(signed(-s.wagered * (1 - E.SLOT_RTP)), 'Expected result', sgn(-1))}${tile(money(s.best), 'Biggest win')}${tile(s.hs, 'Hold & Spin')}${tile(s.fg, 'Free games')}${tile(s.bursts + ' / ' + s.gold, 'Pot bursts / Fortune Bursts')}${s.trips ? tile(`${s.trips} / ${s.peaks | 0}`, 'Mountain trips / summits') : ''}</div>
    <h4>Jackpots hit</h4><div class="tiles">${E.SLOT_JPS.map(j => tile(s.jp[j], SL_JPNAME[j])).join('')}</div>`;
}
/* =====================================================================
   Poker (1.17): no-limit Texas Hold'em against other players and the casino's regulars (bots). Online only.
   The table is drawn at a fixed size (PK_LAY) and scaled to the window; your seat is always at the bottom.
   ===================================================================== */
const PKSUIT = { 0: '♠', 1: '♥', 2: '♦', 3: '♣' }, cardTxt = c => (r => r === 'T' ? '10' : r)(E.cardStr(c)[0]) + PKSUIT[(c / 13) | 0];
const PK_LAY = { // stage size, the table's centre, where the seats sit (on the rail) and the board
  L: { W: 1500, H: 940, cx: 750, cy: 452, rx: 640, ry: 392, card: 1.04, mine: 1.22, other: .58, gap: 114, boardY: 478, potY: 330 },
  // Phones (2.1): every seat, its cards, its bet and the dealer button have their own reserved spot (PK_SPOT), so nothing
  // lands on anything else. P = held upright (the stage grows or shrinks to fit the screen, see fit), S = on its side.
  P: { phone: true, W: 940, H: 1300, cx: 470, cy: 600, card: 1.04, mine: 1.5, other: .62, gap: 114, ps: 1.55 },
  S: { phone: true, W: 1500, H: 940, cx: 750, cy: 480, card: 1.25, mine: 1.62, other: .74, gap: 134, ps: 1.9 },
};
// Phone spots by visual slot v (0 = you, then clockwise). side: which way the seat's cards and bet label point.
function pkSpot(o, H) {
  if (o === 'P') { const y1 = H * .715, y2 = H * .515, y3 = H * .215, m = (x, y, bx, by, r) => ({ x: r ? 940 - x : x, y, side: r ? 'r' : 'l', bx: r ? 940 - bx : bx, by });
    return { boardY: H * .365, potY: H * .365 + 140, hole: { x: 470, y: H - 196 },
      s: [{ x: 470, y: H - 50, side: 'c', bx: 425, by: (y1 + y2) / 2 + 14, db: [662, H - 62] }, m(97, y1, 274, y1 - 52), m(97, y2, 274, y2 + 80), m(97, y3, 274, y3 + 52), { x: 470, y: 92, side: 'l', bx: 430, by: 222 }, m(97, y3, 274, y3 + 52, 1), m(97, y2, 274, y2 + 80, 1), m(97, y1, 274, y1 - 52, 1)] }; }
  const m = (x, y, bx, by, lab, r) => ({ x: r ? 1500 - x : x, y, side: r ? 'r' : 'l', lab: r ? (lab === 'l' ? 'r' : 'l') : lab, bx: r ? 1500 - bx : bx, by });
  return { boardY: 392, potY: 550, hole: { x: 750, y: 738 },
    s: [{ x: 750, y: 888, side: 'c', lab: 'l', bx: 560, by: 866, db: [1010, 880] }, m(270, 800, 500, 690, 'l'), m(118, 455, 316, 592, 'r'), m(372, 106, 470, 272, 'r'), { x: 750, y: 106, side: 'l', lab: 'r', bx: 715, by: 272 }, m(372, 106, 470, 272, 'r', 1), m(118, 455, 316, 592, 'r', 1), m(270, 800, 500, 690, 'l', 1)] };
}
const PK_DESC = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise' };
function pkPick(amount) { // pay a buy-in from your tray chips first (biggest that fit), then cash
  const set = {}; let left = m2(amount);
  for (const d of DEN) { const have = chips[d] || 0; if (!have || d > left + 1e-9) continue; const n = Math.min(have, Math.floor((left + 1e-9) / d)); if (n) { set[d] = n; left = m2(left - n * d); } }
  if (left > wallet + 1e-9) return null; return { set, cash: left };
}
const pkHave = () => m2(chipsTotal(chips) + wallet);
class PokerView {
  constructor(conn, snap) {
    this.conn = conn; this.solo = false; this.game = 'poker'; this.q = []; this.pumping = false; this.dead = false; this.unread = 0;
    this.t = snap.table; this.me = snap.you; this.seats = snap.seats; this.hand = snap.hand; this.hist = snap.hist || []; this.chat = snap.chat || [];
    this.button = snap.button; this.pre = null; this.raiseTo = 0; this.leaveAsk = 0; this.look = this.t.rules.look || 'main';
    this.players = new Map(); for (const s of this.seats) if (s) this.players.set(s.pid, s);
    if (this.hand && this.hand.turn) { this.turnStart = Date.now(); this.turnMs = Math.max(1000, (this.hand.deadline || 0) - (this.hand.now || 0)) || 35000; }
  }
  get r() { return this.t.rules; }
  mySeat() { return this.seats.findIndex(s => s && s.pid === this.me); }
  myChips() { const i = this.mySeat(); return i >= 0 ? this.seats[i].stack : 0; }
  inRound() { return !!(this.hand && !this.hand.done); }
  inHand() { const i = this.mySeat(), H = this.hand; return !!(H && !H.done && i >= 0 && H.dealt[i] && !H.folded[i]); }
  where() { return Net.whereOf(this.conn); }
  send(m) { this.conn.send(m); }
  act(a, extra) { this.send(Object.assign({ t: 'act', a }, extra || {})); }
  L() { return PK_LAY[this.o || 'L']; }
  spots() { const L = this.L(); return L.phone ? pkSpot(this.o, L.H) : null; }
  // seat i drawn at visual slot v: you at the bottom, then clockwise
  slot(i) { const me = this.mySeat(); return ((i - (me >= 0 ? me : 0)) % 8 + 8) % 8; }
  seatXY(i, t = 0) { const L = this.L(), v = this.slot(i), P = this.spots(); if (P) return { x: P.s[v].x, y: P.s[v].y }; const a = (90 + 45 * v) * Math.PI / 180, x = L.cx + L.rx * Math.cos(a), y = L.cy + L.ry * Math.sin(a); return { x: x + (L.cx - x) * t, y: y + (L.cy - y) * t }; }
  holeXY(i) { const L = this.L(), v = this.slot(i), p = this.seatXY(i), P = this.spots();
    if (P) return v === 0 ? P.hole : { x: p.x + (P.s[v].side === 'r' ? -48 : 48) * L.ps, y: p.y - 26 * L.ps };
    if (v === 0) return { x: p.x, y: p.y - 172 }; return v === 4 ? { x: p.x - 160, y: p.y + 6 } : { x: p.x + (v < 4 ? 46 : -46), y: p.y - 54 }; }
  betXY(i) { const L = this.L(), v = this.slot(i), P = this.spots(); if (P) return { x: P.s[v].bx, y: P.s[v].by };
    if (v === 0) { const q = this.holeXY(i); return { x: q.x - 98 * L.mine * 1.95, y: q.y + 24 }; } return this.seatXY(i, v === 2 || v === 6 ? .42 : .4); }
  // ---------- building the room ----------
  mount() {
    S.game = this; document.body.classList.add('attable'); const wrap = $('#tableWrap'); wrap.innerHTML = ''; wrap.classList.remove('hidden'); wrap.className = 'pkwrap room-' + (this.look === 'salon' ? 'salon' : this.look);
    const el = h('div', 'pkroom look-' + this.look); this.el = el; S.el = el; wrap.appendChild(el);
    const R = this.r;
    el.innerHTML = `<div class="pkbar">
        <button class="hb" data-k="leave" aria-label="Leave the table">${IC.back}<span class="t">Leave</span></button>
        <div class="ttl">${esc(this.t.name)}<small>${R.tierName} · $${R.sb.toLocaleString()}/$${R.bb.toLocaleString()} No-Limit Hold'em${this.t.isPublic ? '' : ` · code <b>${esc(this.t.code)}</b>`}</small></div>${xpPill()}
        <button class="hb pkx" data-k="hist" aria-label="Hand history"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg><span class="t">Hands</span></button>
        <button class="hb" data-k="chat" aria-label="Chat">${IC.chat}<span class="t">Chat</span><i class="badge-n hidden" id="unread"></i></button>
        <button class="hb pkx" data-k="add" aria-label="Add chips"><b class="plus">+</b><span class="t">Chips</span></button>
        <button class="hb pkx" data-k="emote" aria-label="Emotes">${DD_IC.smile}<span class="t">Emote</span></button>
        <button class="hb pkx" data-k="friends" data-friends aria-label="Friends">${SM_IC.users}<span class="t">Friends</span><i class="frn badge-n hidden"></i></button>
        <button class="hb pkx" data-k="rules" aria-label="Rules">${IC.odds}</button>
        <button class="hb pkx" data-k="sound" aria-label="Sound">${settings.sound ? IC.snd : IC.mute}</button>
        ${FullS.can() ? `<button class="hb" data-k="full" aria-label="Full screen" title="Full screen">${IC.full}</button>` : ''}
        <div class="hmw pkmore"><button class="hb" data-k="menu" aria-haspopup="true" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
          <div class="hmenu hidden" role="menu">${[['hist', DD_IC.hist, 'Recent hands'], ['add', '<b class="plus">+</b>', 'Add chips'], ['emote', DD_IC.smile, 'Emotes'], ['friends', SM_IC.users, 'Friends'], ['rules', IC.odds, 'Rules'], ['sound', IC.snd, 'Sound']].map(([k, ic, l]) => `<button role="menuitem" data-k="${k}"${k === 'sound' && settings.sound ? ' class="on"' : ''}>${ic}<span>${l}</span>${k === 'sound' ? '<i class="tg"></i>' : ''}</button>`).join('')}</div></div>
        <div class="pkme"><span>Stack</span><b id="pkstack"></b><em>Cash ${money(wallet)}</em></div></div>
      <div class="pkstage"><div class="pkfelt"></div><div class="pklayer"></div></div>
      <div class="pkdeck"><div class="pkrackw"><div class="rack pkrack" aria-label="Your chips"></div><span class="pkrl">Your chips · tap one to add it to your bet</span></div>
        <div class="pkcenter"><div class="pkinfo"><b class="pkhand"></b><span class="pkmsg"></span></div><div class="pkacts"></div></div><div class="pkside"></div></div>`;
    this.stage = el.querySelector('.pkstage'); this.layer = el.querySelector('.pklayer'); this.deck = el.querySelector('.pkacts'); this.rackEl = el.querySelector('.pkrack');
    this.rackEl.addEventListener('click', e => { const b = e.target.closest('.slot'); if (b) this.chipClick(+b.dataset.d); });
    el.querySelector('.pkbar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.barClick(b.dataset.k, b); });
    this.deck.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.deckClick(b.dataset.k, b); });
    this.deck.addEventListener('input', e => { if (e.target.matches('.pkslider')) this.setRaise(this.sliderValue(+e.target.value)); if (e.target.matches('.pkamt')) this.setRaise(+e.target.value || 0, true); });
    this.stage.addEventListener('click', e => { const s = e.target.closest('.pseat.open'); if (s) this.moveSeat(+s.dataset.seat); });
    this._offMenu = e => { if (!e.target.closest('.hmw')) { const M = el.querySelector('.hmenu'); if (M) M.classList.add('hidden'); } }; document.addEventListener('pointerdown', this._offMenu);
    this.buildChat(); this.fit(); this.drawAll(); this.renderBar(); this.controls();
    this.tick = setInterval(() => this.timers(), 200);
    document.title = `Poker · Altitude Casino`;
    if (!(this.myChips() > 0)) setTimeout(() => this.addChips(true), 600);
    this.trackEscrow();
  }
  destroy() { if (!this.dead) creditRewards(this.q || []); this.dead = true; clearInterval(this.tick); document.removeEventListener('pointerdown', this._offMenu); clearTimeout(this._leaveT); const c = $('#chat'); if (c) c.remove(); }
  fit() {
    if (!this.el) return; const vw = innerWidth, vh = innerHeight, o = vw / vh < .9 ? 'P' : vh < 560 ? 'S' : 'L', was = this.o;
    this.o = o; this.el.dataset.o = o; this.el.classList.toggle('cmp', !!PK_LAY[o].phone); const pz = o === 'L' ? Math.max(1, Math.min(vh / 800, vw / 1400)) : 1; this.el.style.setProperty('--pkz', pz.toFixed(3)); this.el.style.setProperty('--pkh', (o === 'L' ? Math.max(1, pz * 1.08) : 1).toFixed(3));
    const L = this.L(), dr = this.el.querySelector('.pkdeck').getBoundingClientRect(), bar = this.el.querySelector('.pkbar').getBoundingClientRect().height;
    const side = o === 'S' ? dr.width : 0, deck = o === 'S' ? 0 : dr.height || 120, aw = vw - side, ah = vh - bar - deck; // sideways, the buttons are a column on the right
    let H0 = L.H; if (o === 'P') L.H = Math.round(Math.max(1120, Math.min(1560, ah / aw * L.W)));
    if (this.layer && (o !== was || H0 !== L.H)) this.drawAll();
    const s = Math.min((aw - (L.phone ? 0 : 8)) / L.W, (ah - (L.phone ? 0 : 6)) / L.H);
    const st = this.stage; st.style.width = L.W + 'px'; st.style.height = L.H + 'px';
    st.style.transform = `translate(${(aw - L.W * s) / 2}px, ${bar + Math.max(0, (ah - L.H * s) / 2)}px) scale(${s})`;
    st.querySelector('.pkfelt').style.backgroundImage = `url(${ART['pk-' + this.look + '-' + (o === 'P' ? 'P' : 'L')]})`; this.scale = s;
  }
  // ---------- drawing ----------
  drawAll() {
    const L = this.L(), P = this.spots(), ly = this.layer; this.el.style.setProperty('--ps', L.ps || 1); ly.innerHTML = ''; this.seatEl = []; this.betEl = []; this.cardEl = [];
    for (let i = 0; i < 8; i++) {
      const p = this.seatXY(i), s = h('div', 'pseat'); s.dataset.seat = i; s.style.left = p.x + 'px'; s.style.top = p.y + 'px'; s.dataset.v = this.slot(i); ly.appendChild(s); this.seatEl[i] = s;
      const vv = this.slot(i), sp = P && P.s[vv], b = h('div', 'pbet'), bp = this.betXY(i); if (sp) { s.dataset.side = sp.side; b.dataset.lab = sp.lab || (sp.side === 'r' ? 'l' : 'r'); }
      b.style.left = bp.x + 'px'; b.style.top = bp.y + 'px'; b.innerHTML = '<div class="stack"></div><span></span>'; ly.appendChild(b); this.betEl[i] = b;
      const c = h('div', 'phole'), cp = this.holeXY(i); c.style.left = cp.x + 'px'; c.style.top = cp.y + 'px'; c.style.setProperty('--k', this.slot(i) === 0 ? L.mine : L.other); ly.appendChild(c); this.cardEl[i] = c; if (sp) c.style.setProperty('--sx', (sp.side === 'r' ? 48 : -48) * L.ps + 'px'); else if (vv === 4) c.style.setProperty('--sx', '-34px');
      if (this.slot(i) === 0) c.classList.add('mine');
    }
    this.board = h('div', 'pboard'); this.board.style.left = L.cx + 'px'; this.board.style.top = (P || L).boardY + 'px'; this.board.style.setProperty('--k', L.card); this.board.style.setProperty('--gap', L.gap + 'px');
    this.board.innerHTML = Array.from({ length: 5 }, () => '<div class="bslot"></div>').join(''); ly.appendChild(this.board);
    this.potEl = h('div', 'ppot', '<div class="stack"></div><b></b><div class="sides"></div>'); this.potEl.style.left = L.cx + 'px'; this.potEl.style.top = (P || L).potY + 'px'; ly.appendChild(this.potEl);
    this.dbtn = h('div', 'pdb', 'D'); ly.appendChild(this.dbtn);
    this.renderSeats(); this.renderHand();
  }
  seatHTML(i) {
    const s = this.seats[i];
    if (!s) return this.inHand() || this.mySeat() < 0 ? '<div class="pempty dim"></div>' : '<div class="pempty"><span>Open seat</span></div>';
    const me = s.pid === this.me, av = avatarHTML(s.avatar, 'big', s.cos), np = s.cos && s.cos.n && s.cos.n !== 'classic' ? ' np np-' + s.cos.n : '', tl = Cos.title(s.cos);
    return `<div class="pplate${me ? ' me' : ''}${np}" data-pid="${esc(s.pid)}" title="See their profile"><div class="pav">${av}<svg class="pring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29"/></svg></div>
      <div class="pinfo"><b class="pn">${s.lvl ? lvBadge(s.lvl, 'mini', s.pr) : ''}${esc(s.name)}</b>${tl ? `<small class="ptl${/^x\d/.test(s.cos.t) ? ' t-' + s.cos.t : ''}">${esc(tl)}</small>` : ''}<span class="ps">${s.sitout ? (s.stack > 0 ? 'Sitting out' : 'Busted') : money(s.stack)}</span><div class="pact"></div></div>${s.bot ? '<i class="ptag" title="One of the casino\'s regulars (a computer player)">AI</i>' : ''}${!s.connected ? '<i class="ptag off">away</i>' : ''}</div>
      <div class="pbub"></div><div class="pdesc"></div>`;
  }
  renderSeats() {
    for (let i = 0; i < 8; i++) {
      const el = this.seatEl[i], s = this.seats[i], key = JSON.stringify(s) + '|' + this.inHand();
      if (el._k !== key) { const act = el.querySelector('.pact'); const keep = act && act.className; el._k = key; el.innerHTML = this.seatHTML(i); if (keep && el.querySelector('.pact')) el.querySelector('.pact').className = keep; }
      el.className = 'pseat' + (s ? '' : ' open') + (s && s.sitout ? ' out' : '') + (s && s.pid === this.me ? ' me' : '');
    }
    this.renderStateClasses(); this.renderBar();
  }
  renderStateClasses() {
    const H = this.hand;
    for (let i = 0; i < 8; i++) { const el = this.seatEl[i]; if (!el) continue;
      el.classList.toggle('folded', !!(H && H.dealt[i] && H.folded[i] && !H.done)); el.classList.toggle('allin', !!(H && H.allin && H.allin[i] && !H.folded[i]));
      el.classList.toggle('turn', !!(H && !H.done && H.cur === i)); el.classList.toggle('idle', !!(H && !H.dealt[i] && this.seats[i]));
    }
    if (H && H.button >= 0) { // on the felt beside the button's bet, clear of anyone's cards
      const v = this.slot(H.button), L = this.L(), P = this.spots(); if (P) { const q = P.s[v], d = q.db || [q.x + (v === 4 ? -77 : (q.side === 'r' ? -76 : 76) * (this.o === 'S' && (v === 1 || v === 7) ? -1 : 1)) * L.ps, q.y + (v === 4 ? 26 : 32) * L.ps]; this.dbtn.style.left = d[0] + 'px'; this.dbtn.style.top = d[1] + 'px'; this.dbtn.classList.remove('hidden'); return; } if (v === 0) { const c = this.holeXY(H.button); this.dbtn.style.left = (c.x + 98 * L.mine * 1.5) + 'px'; this.dbtn.style.top = (c.y + 30) + 'px'; this.dbtn.classList.remove('hidden'); return; } const q = this.seatXY(H.button, .4), s = this.seatXY(H.button), dx = q.x - s.x, dy = q.y - s.y, n = Math.hypot(dx, dy) || 1, off = v === 1 ? -96 : 96;
      this.dbtn.style.left = (q.x - dy / n * off) + 'px'; this.dbtn.style.top = (q.y + dx / n * off) + 'px'; this.dbtn.classList.remove('hidden'); }
    else this.dbtn.classList.add('hidden');
  }
  cardHTML(c, cls = '') { return `<div class="pcard ${cls}">${c == null ? backSVG() : cardSVG(c)}</div>`; }
  renderHand() {
    const H = this.hand, me = this.mySeat();
    for (let i = 0; i < 8; i++) {
      const el = this.cardEl[i]; if (!el) continue;
      const shown = H && H.shown && H.shown[i], dealt = H && H.dealt[i] && !(H.folded[i] && !H.done);
      el.innerHTML = !dealt ? '' : i === me && H.hole ? H.hole.map(c => this.cardHTML(c)).join('') : shown ? shown.map(c => this.cardHTML(c, 'up')).join('') : (H.folded[i] ? '' : this.cardHTML(null) + this.cardHTML(null));
      this.setBet(i, H ? H.bets[i] : 0);
    }
    this.board.querySelectorAll('.bslot').forEach((sl, k) => { const c = H && H.board[k]; sl.innerHTML = c != null ? this.cardHTML(c) : ''; });
    this.setPot(H ? H.pot : 0); this.renderStateClasses(); this.renderStrength();
  }
  setBet(i, amt) { const b = this.betEl[i]; if (!b) return; renderStack(b.querySelector('.stack'), amt > 0 ? amt : 0); b.querySelector(':scope>span').textContent = amt > 0 ? money(amt) : ''; b.classList.toggle('on', amt > 0); }
  setPot(amt, sides) {
    renderStack(this.potEl.querySelector('.stack'), amt > 0 ? amt : 0); this.potAmt = amt;
    const two = sides && sides.length > 1 && amt > 0, phone = this.L().phone; // phones: one line, so side pots never run into the bets
    this.potEl.querySelector('b').textContent = !(amt > 0) ? '' : two && phone ? `Main ${money(sides[0].amt)} · Side ${money(m2(sides.slice(1).reduce((a, p) => a + p.amt, 0)))}` : `Pot ${money(amt)}`;
    this.potEl.querySelector('.sides').innerHTML = two && !phone ? sides.map((p, k) => `<span>${k ? 'Side pot' : 'Main pot'} ${money(p.amt)}</span>`).join('') : '';
  }
  renderStrength() {
    const H = this.hand, el = this.el.querySelector('.pkhand'); if (!el) return;
    if (!H || !H.hole || !H.hole.length || H.folded[this.mySeat()]) { el.textContent = ''; return; }
    const hole = H.hole, board = H.board;
    if (board.length < 3) { const r = [hole[0] % 13, hole[1] % 13], suited = ((hole[0] / 13) | 0) === ((hole[1] / 13) | 0), N = E.RANK_NAME;
      el.textContent = r[0] === r[1] ? `Pocket ${E.RANK_PLURAL[r[0]]}` : `${N[Math.max(...r)]}-${N[Math.min(...r)]}${suited ? ' suited' : ''}`; return; }
    el.textContent = E.describe(E.evalHand(hole.concat(board)));
  }
  // Your stack as chips in a rack (a realistic mix for these stakes). On your turn, tapping a chip adds it to your bet.
  renderRack() {
    if (!this.rackEl) return; const amt = this.myChips(), mix = amt > 0 ? tableMix(amt, this.r.bb * 4) : {}, key = amt + '|' + this.myTurn();
    if (this.rackEl._k === key) return; this.rackEl._k = key;
    const dens = DEN.slice().reverse().filter(d => (mix[d] || 0) > 0);
    this.rackEl.innerHTML = dens.length ? dens.map(d => `<button class="slot" data-d="${d}" ${this.myTurn() ? '' : 'disabled'} aria-label="${chipName(d)} chips: ${mix[d]}">${stackHTML(d, mix[d])}<span class="cnt">${mix[d]}</span><span class="dn">${chipName(d)}</span></button>`).join('') : '<p class="rackempty">No chips at the table. <b>Add chips</b> to play.</p>';
  }
  chipClick(d) {
    const T = this.hand && this.hand.turn; if (!this.myTurn() || !T) return; if (!T.canRaise) { toast('You can only call or fold here.'); return; }
    const base = this.chipBuilt ? this.raiseTo : T.high; this.chipBuilt = true; this.setRaise(Math.max(T.minTo, base + d), true); this.deck._h = ''; this.controls(); Snd.chip(1);
  }
  renderBar() {
    if (!this.el) return; this.renderRack(); const st = this.el.querySelector('#pkstack'); if (st) st.textContent = money(this.myChips());
    const c = this.el.querySelector('.pkme em'); if (c) c.textContent = `Cash ${money(wallet)}`;
  }
  // ---------- events from the table ----------
  onMsg(m) { if (m.t === 'ev') { this.q.push(...m.evs); this.pump(); } else if (m.t === 'chat') this.addChat(m, true); }
  onError(m) { if (m.re === 'act' && this.rebuyPending) { this.refundRebuy(); } toast(m.msg); this.controls(); }
  netStatus(s) {
    if (s === 'online') { if (this.lostAt) toast('Reconnected.', true); this.lostAt = 0; }
    else if (!this.lostAt) { this.lostAt = Date.now(); toast('Connection lost. Reconnecting… your seat is held for 90 seconds.'); }
  }
  async pump() {
    if (this.pumping) return; this.pumping = true;
    while (this.q.length && !this.dead) { const e = this.q.shift(); let ms = 0; try { ms = await this.apply(e); } catch (err) { console.error(err); } if (ms) await new Promise(r => setTimeout(r, ms)); }
    this.pumping = false;
  }
  spd() { return this.q.length > 12 ? .25 : 1; } // catch up quickly after a pause
  async apply(e) {
    const H = this.hand, me = this.mySeat(), k = this.spd();
    switch (e.t) {
      case 'seat': {
        const old = this.seats[e.seat]; this.seats[e.seat] = e.p; if (e.p) this.players.set(e.p.pid, e.p); else if (old) this.players.delete(old.pid);
        if (e.p && e.p.pid === this.me) this.trackEscrow();
        if ((old && old.pid === this.me) !== (e.p && e.p.pid === this.me)) { this.drawAll(); } else this.renderSeats();
        this.controls(); return 0;
      }
      case 'sitout': if (this.seats[e.seat] && this.seats[e.seat].pid === this.me) { if (e.why === 'bust') this.addChips(true); else toast('You were sat out for taking too long. Press I\'m back to play again.'); } this.controls(); return 0;
      case 'hand': {
        this.hand = { n: e.n, button: e.button, sbSeat: e.sbSeat, bbSeat: e.bbSeat, board: [], street: 0, done: false, pot: 0, bets: Array(8).fill(0), dealt: Array(8).fill(false), folded: Array(8).fill(false), allin: Array(8).fill(false), hole: null, cur: -1, turn: null, shown: {} };
        for (const i of e.seats) this.hand.dealt[i] = true; this.pre = null; this.startStack = me >= 0 && e.seats.includes(me) ? this.myChips() : null;
        this.board.querySelectorAll('.bslot').forEach(s => { s.innerHTML = ''; s.classList.remove('best'); }); for (const c of this.cardEl) c.classList.remove('shown'); for (const el of this.seatEl) { el.querySelector('.pact') && (el.querySelector('.pact').className = 'pact'); const d = el.querySelector('.pdesc'); if (d) { d.textContent = ''; d.classList.remove('odds'); } el.classList.remove('win', 'lose'); }
        this.renderHand(); this.controls(); Snd.shuffle(); return 500 * k;
      }
      case 'post': { H.bets[e.seat] = e.amt; this.stackSet(e.seat, e.stack); this.setBet(e.seat, e.amt); if (e.allin) H.allin[e.seat] = true; this.bubble(e.seat, e.kind === 'sb' ? 'Small blind' : e.kind === 'bb' ? 'Big blind' : 'Post', 'post'); Snd.chip(1); return 160 * k; }
      case 'hole': {
        if (e.seat === me && e.cards) H.hole = e.cards;
        const el = this.cardEl[e.seat]; el.innerHTML = e.seat === me && e.cards ? e.cards.map(c => this.cardHTML(c, 'deal')).join('') : this.cardHTML(null, 'deal') + this.cardHTML(null, 'deal');
        this.flyCards(e.seat); Snd.card(); this.renderStrength(); return 110 * k;
      }
      case 'turn': {
        H.cur = e.seat; H.turn = e; H.deadline = e.deadline; this.turnStart = Date.now(); this.turnMs = Math.max(1000, (e.deadline || 0) - (e.now || 0)) || 35000;
        this.renderStateClasses();
        if (e.seat === me) { this.chipBuilt = false; if (this.autoPre()) return 0; Snd.tone(0, 880, { dur: .18, gain: .05 }); Snd.tone(.12, 1175, { dur: .22, gain: .045 }); this.setRaise(e.minTo); }
        this.controls(); return 0;
      }
      case 'act': {
        if (H.cur === e.seat) H.cur = -1;
        if (e.a === 'fold') { H.folded[e.seat] = true; this.foldCards(e.seat); Snd.flip(); }
        else if (e.a === 'check') Snd.burst(0, { f0: 420, q: 2, dur: .05, gain: .12 }), Snd.burst(.09, { f0: 420, q: 2, dur: .05, gain: .1 });
        else { H.bets[e.seat] = e.bet; this.setBet(e.seat, e.bet); this.stackSet(e.seat, e.stack); Snd.chip(e.a === 'call' ? 2 : 3); }
        if (e.allin) H.allin[e.seat] = true;
        const word = e.allin && e.a !== 'fold' ? 'All in' : PK_DESC[e.a] + (e.a === 'bet' || e.a === 'raise' ? ' ' + money(e.to) : e.a === 'call' ? ' ' + money(e.amt) : '');
        this.bubble(e.seat, word, e.a + (e.allin ? ' allin' : ''));
        this.renderStateClasses(); this.controls(); return (e.seat === me ? 150 : 380) * k;
      }
      case 'return': { H.bets[e.seat] = Math.max(0, m2(H.bets[e.seat] - e.amt)); this.setBet(e.seat, H.bets[e.seat]); this.stackSet(e.seat, e.stack); return 200 * k; }
      case 'collect': {
        const tot = e.pots.reduce((a, p) => a + p.amt, 0), moving = H.bets.map((b, i) => [i, b]).filter(x => x[1] > 0);
        await Promise.all(moving.map(([i, b]) => this.flyChips(b, this.betEl[i], this.potEl, 420 * k)));
        H.bets = Array(8).fill(0); for (let i = 0; i < 8; i++) this.setBet(i, 0); H.pot = tot; H.pots = e.pots; this.setPot(tot, e.pots);
        for (const el of this.seatEl) { const a = el.querySelector('.pact'); if (a && !/fold|allin/.test(a.className)) a.className = 'pact'; }
        return 120 * k;
      }
      case 'board': {
        H.street = e.street; H.board = e.board.slice(); const slots = this.board.querySelectorAll('.bslot'), start = e.board.length - e.cards.length;
        for (let j = 0; j < e.cards.length; j++) { slots[start + j].innerHTML = this.cardHTML(e.cards[j], 'pflip'); Snd.card(); await new Promise(r => setTimeout(r, (e.cards.length > 1 ? 180 : 0) * k)); }
        this.renderStrength(); if (H.allinHands) this.showOdds(); if (me >= 0 && H.dealt[me] && !H.folded[me]) this.pre = this.pre && this.pre.keep ? this.pre : null;
        this.controls(); return (e.cards.length > 1 ? 650 : 500) * k * (H.runout ? 1.8 : 1);
      }
      case 'runout': H.runout = true; return 300;
      case 'allin': { // all in and called: everyone still in turns their cards over, and the odds show as the board comes
        H.runout = true; H.allinHands = e.hands;
        for (const x of e.hands) { H.shown[x.seat] = x.cards; this.cardEl[x.seat].classList.add('shown'); this.cardEl[x.seat].innerHTML = x.cards.map(c => this.cardHTML(c, 'up pflip')).join(''); }
        Snd.flip(); this.showOdds(); return 1400 * k;
      }
      case 'show': {
        H.shown[e.seat] = e.cards; const el = this.cardEl[e.seat]; el.classList.add('shown'); el.innerHTML = e.cards.map(c => this.cardHTML(c, 'up pflip')).join('');
        const d = this.seatEl[e.seat].querySelector('.pdesc'); if (d) { d.textContent = e.desc; d.classList.remove('odds'); } Snd.flip(); this.lastBest = this.lastBest || {}; this.lastBest[e.seat] = e.best;
        return 650 * k;
      }
      case 'muck': { this.bubble(e.seat, 'Muck', 'fold'); const el = this.cardEl[e.seat]; el.classList.add('mucked'); setTimeout(() => el.classList.remove('mucked'), 3000); return 250 * k; }
      case 'win': {
        const ws = e.seats || [e.seat], pay = e.pay || { [e.seat]: e.amt };
        // light up the winning five cards
        if (!e.uncontested && this.lastBest) for (const w of ws) { const best = this.lastBest[w] || []; this.board.querySelectorAll('.bslot').forEach((s, j) => { if (best.includes(H.board[j])) s.classList.add('best'); });
          this.cardEl[w].querySelectorAll('.pcard').forEach((c, j) => { const cc = (H.shown[w] || H.hole || [])[j]; if (best.includes(cc)) c.classList.add('best'); }); }
        for (const w of ws) { this.seatEl[w].classList.add('win'); this.bubble(w, `Wins ${money(pay[w])}`, 'win'); }
        await Promise.all(ws.map(w => this.flyChips(pay[w], this.potEl, this.seatEl[w], 650 * k)));
        if (ws.includes(me)) Snd.win(); else Snd.chip(2);
        for (const w of ws) { const st = this.seats[w], fx = st && st.cos && st.cos.w; if (fx && fx !== 'none' && pay[w] >= this.r.bb * 15) winFx(this.seatEl[w], fx, pay[w] >= this.r.bb * 60); }
        H.pot = Math.max(0, m2(H.pot - e.amt - (e.rake || 0))); if (H.pot < .01 || e.uncontested) H.pot = 0; this.setPot(H.pot);
        if (e.stacks) ws.forEach((w, j) => this.stackSet(w, e.stacks[j])); else if (e.stack != null) this.stackSet(e.seat, e.stack);
        return 900 * k;
      }
      case 'end': {
        H.done = true; H.cur = -1; this.lastBest = null;
        e.stacks.forEach((s, i) => { if (s != null && this.seats[i]) this.stackSet(i, s); });
        if (this.startStack != null && me >= 0 && e.stacks[me] != null) { // your poker stats
          const ps = stats.poker || (stats.poker = { hands: 0, won: 0, net: 0, best: 0, showdowns: 0, vpip: 0 }), net = m2(e.stacks[me] - this.startStack);
          ps.hands++; ps.net = m2(ps.net + net); if (net > 0) { ps.won++; ps.best = Math.max(ps.best, net); } if (H.shown && H.shown[me]) ps.showdowns++; save(); this.startStack = null;
        }
        this.setPot(0); this.renderStateClasses(); this.trackEscrow(); this.controls();
        setTimeout(() => { if (this.hand === H) { this.board.querySelectorAll('.bslot').forEach(s => s.classList.remove('best')); } }, 2500);
        return 200;
      }
      case 'xp': { Prog.award(e); const a = e.awards && e.awards[this.conn.pid || profile().pid]; if (a) xpFloat(Prog.boosted(a.xp)); return 0; }
      case 'hist': this.hist.unshift(e.rec); this.hist.length = Math.min(this.hist.length, 30); return 0;
      default: return 0;
    }
  }
  // Each all-in hand's chance to win from here: every remaining board when few cards are left, otherwise a big sample.
  showOdds() {
    const H = this.hand, hs = H.allinHands; if (!hs) return; const board = H.board, used = new Set(board.concat(...hs.map(x => x.cards))), deck = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
    const need = 5 - board.length, win = hs.map(() => 0); let n = 0;
    const score = bd => { const sc = hs.map(x => E.evalHand(x.cards.concat(bd))), top = Math.max(...sc), w = sc.filter(s => s === top).length; sc.forEach((s, j) => { if (s === top) win[j] += 1 / w; }); n++; };
    if (need === 0) score(board); else if (need === 1) for (const a of deck) score(board.concat(a)); else if (need === 2) { for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) score(board.concat(deck[i], deck[j])); }
    else for (let t = 0; t < 3000; t++) { const d = deck.slice(), bd = board.slice(); for (let k = 0; k < need; k++) bd.push(d.splice(Math.floor(Math.random() * d.length), 1)[0]); score(bd); }
    hs.forEach((x, j) => { const d = this.seatEl[x.seat] && this.seatEl[x.seat].querySelector('.pdesc'); if (d) { d.textContent = `${Math.round(win[j] / n * 100)}% to win`; d.classList.add('odds'); } });
  }
  stackSet(i, v) { const s = this.seats[i]; if (!s || v == null) return; s.stack = v; const el = this.seatEl[i] && this.seatEl[i].querySelector('.ps'); if (el) el.textContent = s.sitout && v <= 0 ? 'Busted' : s.sitout ? 'Sitting out' : money(v); if (s.pid === this.me) this.renderBar(); }
  bubble(i, text, cls) { const el = this.seatEl[i] && this.seatEl[i].querySelector('.pact'); if (!el) return; el.textContent = text; el.className = 'pact show ' + (cls || ''); clearTimeout(el._t); if (!/fold|allin|win/.test(cls || '')) el._t = setTimeout(() => el.classList.remove('show'), 2600); }
  foldCards(i) { const el = this.cardEl[i]; if (!el) return; const L = this.L(), c = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) }, dx = L.cx - c.x, dy = L.cy - c.y; for (const card of el.children) card.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5}px) rotate(40deg) scale(.6)`, opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }); setTimeout(() => { if (this.hand && this.hand.folded[i]) el.innerHTML = ''; }, 400); }
  flyCards(i) { const L = this.L(), el = this.cardEl[i], from = { x: L.cx, y: L.cy - 140 }, to = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) }; for (const c of el.children) c.animate([{ transform: `translate(${from.x - to.x}px,${from.y - to.y}px) rotate(-30deg) scale(.4)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)' }); }
  flyChips(amount, fromEl, toEl, dur) {
    return new Promise(res => {
      if (!(amount > 0) || !fromEl || !toEl) return res();
      const a = { x: parseFloat(fromEl.style.left), y: parseFloat(fromEl.style.top) }, b = { x: parseFloat(toEl.style.left), y: parseFloat(toEl.style.top) };
      const st = h('div', 'stack fly'); st.style.left = a.x + 'px'; st.style.top = a.y + 'px'; renderStack(st, amount); this.layer.appendChild(st);
      const an = st.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px)` }], { duration: dur, easing: 'cubic-bezier(.35,.55,.3,1)' });
      an.onfinish = () => { st.remove(); res(); }; an.oncancel = an.onfinish;
    });
  }
  // the timer ring around whoever is acting
  timers() {
    const H = this.hand; if (!H || H.done || H.cur < 0 || !this.seatEl[H.cur]) return;
    const ring = this.seatEl[H.cur].querySelector('.pring circle'); if (!ring) return;
    const frac = Math.max(0, 1 - (Date.now() - (this.turnStart || Date.now())) / (this.turnMs || 35000));
    ring.style.strokeDashoffset = (182 * (1 - frac)).toFixed(1); ring.parentNode.classList.toggle('low', frac < .3);
    if (H.cur === this.mySeat() && frac < .3 && !this._warned) { this._warned = true; Snd.tone(0, 660, { dur: .12, gain: .05 }); }
    if (H.cur !== this.mySeat()) this._warned = false;
  }
  // ---------- your moves ----------
  myTurn() { const H = this.hand; return !!(H && !H.done && H.cur >= 0 && H.cur === this.mySeat() && H.turn && H.turn.seat === H.cur); }
  autoPre() { // a pre-selected move (Check/Fold, Call any) is played as soon as it's your turn
    const p = this.pre, T = this.hand.turn; if (!p) return false; this.pre = null;
    if (p === 'cf') { this.play(T.toCall ? 'fold' : 'check'); return true; }
    if (p === 'ca') { this.play(T.toCall ? 'call' : 'check'); return true; }
    if (p === 'ch' && !T.toCall) { this.play('check'); return true; }
    return false;
  }
  play(a, to) { const T = this.hand && this.hand.turn; if (!this.myTurn()) return; this.act('pk', { do: a, to }); this.hand.cur = -1; this.controls(); }
  potRaise(f) { const T = this.hand.turn, pot = T.pot + T.toCall; return T.high + T.toCall + f * (pot - T.toCall) + (f ? f * T.toCall : 0); } // "pot" = raise by the pot after calling
  setRaise(v, typed) {
    const T = this.hand && this.hand.turn; if (!T) return; const unit = Math.max(1, this.r.sb >= 25 ? this.r.sb : 1);
    v = Math.max(T.minTo, Math.min(T.maxTo, typed ? v : Math.round(v / unit) * unit)); if (v > T.maxTo - unit / 2) v = T.maxTo; this.raiseTo = m2(v);
    const b = this.deck.querySelector('[data-k="raise"] b'), sl = this.deck.querySelector('.pkslider'), am = this.deck.querySelector('.pkamt');
    if (b) b.textContent = (this.raiseTo >= T.maxTo ? 'All in ' : '') + money(this.raiseTo); if (sl && !typed) sl.value = this.sliderPos(this.raiseTo); if (am && !typed) am.value = this.raiseTo;
  }
  sliderPos(v) { const T = this.hand.turn; return T.maxTo > T.minTo ? Math.round(Math.sqrt((v - T.minTo) / (T.maxTo - T.minTo)) * 1000) : 1000; }
  sliderValue(p) { const T = this.hand.turn; return T.minTo + (T.maxTo - T.minTo) * Math.pow(p / 1000, 2); }
  controls() {
    if (!this.deck || this.dead) return; const H = this.hand, me = this.mySeat(), s = me >= 0 ? this.seats[me] : null, msg = this.el.querySelector('.pkmsg');
    let html = '';
    if (this.myTurn()) {
      const T = H.turn, call = T.toCall, allinCall = call >= this.myChips() - 1e-9 && call > 0;
      const can = T.canRaise && T.maxTo > T.high + call - 1e-9;
      html = `<div class="pkmain"><button class="pkb fold" data-k="fold">Fold</button>
        <button class="pkb call" data-k="${call ? 'call' : 'check'}">${call ? (allinCall ? 'All in' : 'Call') : 'Check'}${call ? `<b>${money(call)}</b>` : ''}</button>
        ${can ? `<button class="pkb raise" data-k="raise">${T.high ? 'Raise to' : 'Bet'}<b>${money(this.raiseTo || T.minTo)}</b></button>` : ''}</div>
        ${can ? `<div class="pksize"><button class="pks pkmin" data-k="s-min">Min</button><button class="pks" data-k="s-.5">½ pot</button><button class="pks" data-k="s-.75">¾ pot</button><button class="pks" data-k="s-1">Pot</button><button class="pks" data-k="s-all">All in</button>
          <input class="pkslider" type="range" min="0" max="1000" value="${this.sliderPos(this.raiseTo || T.minTo)}" aria-label="Raise amount"><input class="pkamt" type="number" inputmode="decimal" min="${T.minTo}" max="${T.maxTo}" step="any" value="${this.raiseTo || T.minTo}" aria-label="Raise to"></div>` : ''}`;
      if (msg) msg.textContent = call ? `${money(call)} to call · pot ${money(T.pot)}` : `Your move · pot ${money(T.pot)}`;
    } else if (this.inHand() && H.allin[me]) {
      html = '<div class="pkidle"></div>'; if (msg) msg.textContent = H.allinHands ? 'All in. Here comes the board…' : 'You are all in.';
    } else if (this.inHand()) {
      const p = this.pre;
      html = `<div class="pkpre"><button class="pkp${p === 'cf' ? ' on' : ''}" data-k="pre-cf">Check / Fold</button><button class="pkp${p === 'ch' ? ' on' : ''}" data-k="pre-ch">Check</button><button class="pkp${p === 'ca' ? ' on' : ''}" data-k="pre-ca">Call any</button></div>`;
      const cur = H.cur >= 0 && this.seats[H.cur]; if (msg) msg.textContent = cur ? `${cur.name} to act` : '';
    } else if (s) {
      const busted = !(s.stack > 0), others = this.seats.filter((x, i) => x && i !== me).length;
      html = `<div class="pkidle">${s.sitout ? `<button class="pkb call" data-k="back">${busted ? 'Add chips' : 'I\'m back'}</button>` : `<button class="pkp" data-k="sitout">Sit out next hand</button>`}<button class="pkp" data-k="add">Add chips</button></div>`;
      if (msg) msg.textContent = s.sitout ? (busted ? 'You are out of chips. Add chips to keep playing.' : 'You are sitting out.') : this.inRound() ? 'Waiting for the next hand…' : others ? 'The next hand is about to start…' : 'Waiting for players: the casino\'s regulars are on their way.';
    }
    if (this.deck._h !== html) { this.deck._h = html; this.deck.innerHTML = html; }
    this.el.classList.toggle('myturn', this.myTurn()); this.renderRack();
    // the deck height can change: refit the table
    const dh = this.el.querySelector('.pkdeck').getBoundingClientRect().height; if (Math.abs((this._dh || 0) - dh) > 4) { this._dh = dh; this.fit(); }
  }
  deckClick(k, b) {
    const T = this.hand && this.hand.turn;
    if (k === 'fold') { if (T && !T.toCall) { toast('You can check for free. Tap Fold again to fold anyway.'); if (this._foldAsk && Date.now() - this._foldAsk < 3000) { this.play('fold'); this._foldAsk = 0; } else this._foldAsk = Date.now(); return; } return this.play('fold'); }
    if (k === 'check' || k === 'call') return this.play(k);
    if (k === 'raise') return this.play('raise', this.raiseTo || T.minTo);
    if (k.startsWith('s-') && T) { const f = k.slice(2); this.chipBuilt = false; this.setRaise(f === 'min' ? T.minTo : f === 'all' ? T.maxTo : this.potRaise(+f)); this.deck._h = ''; this.controls(); return; }
    if (k.startsWith('pre-')) { const v = k.slice(4); this.pre = this.pre === v ? null : v; this.controls(); return; }
    if (k === 'sitout') { this.act('sitout', { on: true }); toast('You\'ll sit out from the next hand.', true); return; }
    if (k === 'back') { if (!(this.myChips() > 0)) return this.addChips(true); this.act('sitout', { on: false }); return; }
    if (k === 'add') return this.addChips(false);
  }
  barClick(k, b) {
    const M = this.el.querySelector('.pkbar .hmenu'); if (k === 'menu') { M.classList.toggle('hidden'); return; } M.classList.add('hidden');
    if (k === 'full') return toggleFull();
    if (k === 'leave') return this.leave();
    if (k === 'hist') return this.openHist();
    if (k === 'chat') return this.toggleChat();
    if (k === 'add') return this.addChips(false);
    if (k === 'rules') return openModal("Texas Hold'em", pokerRulesTabs(this.r));
    if (k === 'friends') return openFriends();
    if (k === 'emote') return openEmotes(this.el.querySelector(this.L().phone ? '[data-k="menu"]' : '[data-k="emote"]'));
    if (k === 'sound') { settings.sound = !settings.sound; save(); this.el.querySelector('.pkx[data-k="sound"]').innerHTML = settings.sound ? IC.snd : IC.mute; M.querySelector('[data-k="sound"]').classList.toggle('on', settings.sound); }
  }
  moveSeat(i) { if (this.inHand()) return toast('Wait for this hand to finish to change seats.'); this.act('seat', { seat: i }); }
  leave() {
    if (this.conn.status !== 'online' || this.conn.fatal) return Net.leaveLocal(this, 'You left while the casino server was out of reach.');
    if (this.inHand() && !(this.leaveAsk && Date.now() - this.leaveAsk < 4000)) { this.leaveAsk = Date.now(); toast('You are in this hand: tap Leave again to fold and leave.'); return; }
    this.send({ t: 'leave' }); clearTimeout(this._leaveT);
    this._leaveT = setTimeout(() => { if (S.game === this && !this.dead) Net.leaveLocal(this, 'The casino server didn’t answer, so you left on your own.'); }, 8000);
  }
  trackEscrow() { const s = this.seats[this.mySeat()]; if (s && !this.inHand()) setEscrow(m2(s.stack + (s.rebuy || 0)), this.where()); }
  // ---------- chips: buy in more from your tray or cash ----------
  addChips(forced) {
    const s = this.seats[this.mySeat()]; if (!s) return; const R = this.r, room = m2(R.max - s.stack - (s.rebuy || 0)), have = pkHave();
    if (room < 1) { if (!forced) toast(`You already have the most allowed at this table (${money(R.max)}).`); return; }
    const lo = Math.min(room, s.stack > 0 ? R.bb : R.min), def = Math.min(room, have, s.stack > 0 ? room : Math.max(R.min, Math.min(R.max, R.bb * 100)));
    if (have < lo) { toast(`You need at least ${money(lo)} in chips or cash. Visit the Cashier or ATM in the lobby.`); return; }
    openModal(forced ? 'Buy in' : 'Add chips', [{ name: 'Chips', html: () => `<p>${forced ? `The buy-in here is ${money(R.min)} to ${money(R.max)}.` : `You can add up to ${money(room)}.`} You have ${money(chipsTotal(chips))} in chips and ${money(wallet)} in cash.</p>
      <label class="fld">Amount<input id="pkbuy" type="number" min="${lo}" max="${Math.min(room, have)}" step="1" value="${Math.floor(def)}"></label>
      <input id="pkbuyr" type="range" min="${lo}" max="${Math.min(room, have)}" step="${Math.max(1, R.bb / 2)}" value="${Math.floor(def)}">
      <div class="sh-f"><button class="btn-g" id="pkbuygo">Add to my stack</button></div>`, after: tb => {
        const i = tb.querySelector('#pkbuy'), r = tb.querySelector('#pkbuyr'); r.oninput = () => { i.value = r.value; }; i.oninput = () => { r.value = i.value; };
        tb.querySelector('#pkbuygo').onclick = () => {
          const amt = m2(+i.value || 0); if (!(amt >= lo - 1e-9 && amt <= Math.min(room, have) + 1e-9)) { toast(`Choose between ${money(lo)} and ${money(Math.min(room, have))}.`); return; }
          const pk = pkPick(amt); if (!pk) { toast('You don’t have that much.'); return; }
          for (const d in pk.set) chips[d] -= pk.set[d]; chips = cleanChips(chips); wallet = m2(wallet - pk.cash); this.rebuyPending = { pk, amt };
          const es = escrow(); setEscrow((es && es.where === this.where() ? es.amount : this.myChips()) + amt, this.where()); save();
          this.act('rebuy', { amount: amt }); closeModal(); this.renderBar(); toast(`${money(amt)} added${this.inHand() ? ' after this hand' : ''}.`, true);
          if (s.sitout) this.act('sitout', { on: false });
          setTimeout(() => { this.rebuyPending = null; }, 4000);
        };
      } }]);
  }
  refundRebuy() { const r = this.rebuyPending; if (!r) return; addChips(chips, r.pk.set); wallet = m2(wallet + r.pk.cash); const es = escrow(); if (es) setEscrow(es.amount - r.amt, es.where); save(); this.rebuyPending = null; this.renderBar(); }
  // ---------- hand history and chat ----------
  openHist() {
    const row = r => `<div class="phist"><div class="phh"><b>Hand #${r.n}</b><span>${r.board.length ? r.board.map(c => `<i class="mini">${cardTxt(c)}</i>`).join('') : 'No flop'}</span><em>Pot ${money(r.pot)}${r.rake ? ` · rake ${money(r.rake)}` : ''}</em></div>
      ${r.winners.map(w => `<p>${w.names.map(esc).join(' and ')} ${w.uncontested ? 'took' : 'won'} ${money(w.amt)}${w.side ? ' (side pot)' : ''}${w.desc && !w.uncontested ? ` with ${esc(w.desc)}` : ''}</p>`).join('')}
      ${r.shown.length ? `<p class="note">${r.shown.map(x => `${esc(x.name)}: ${x.cards.map(c => `<i class="mini">${cardTxt(c)}</i>`).join('')} ${esc(x.desc)}`).join(' · ')}</p>` : ''}</div>`;
    openModal('Hand history', [{ name: 'Recent hands', html: () => this.hist.length ? this.hist.map(row).join('') : '<p class="note">No hands yet.</p>' }]);
  }
  buildChat() { TableView.prototype.buildChat.call(this); }
  toggleChat(f) { TableView.prototype.toggleChat.call(this, f); }
  updUnread() { const u = $('#unread'); if (u) { u.textContent = this.unread; u.classList.toggle('hidden', !this.unread); } }
  addChat(m, fresh) {
    const log = $('#chatlog'); if (!log) return; const p = this.players.get(m.pid), col = AV_COLORS[(p && p.avatar && p.avatar.c) | 0];
    log.appendChild(h('div', 'cm', `<b style="color:${col}">${esc(m.name)}</b> ${esc(m.text)}`)); log.scrollTop = log.scrollHeight;
    if (fresh) { const i = this.seats.findIndex(s => s && s.pid === m.pid), b = i >= 0 && this.seatEl[i] && this.seatEl[i].querySelector('.pbub'); if (b) { b.textContent = m.text.length > 60 ? m.text.slice(0, 58) + '…' : m.text; b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 4500); }
      if ($('#chat').classList.contains('hidden') && m.pid !== this.me) { this.unread++; this.updUnread(); } }
  }
  onKey(e) {
    if (!$('#modal').classList.contains('hidden')) { if (e.key === 'Escape') closeModal(); return; }
    if (e.target && e.target.closest && e.target.closest('input,textarea')) return;
    if (!this.myTurn()) return; const T = this.hand.turn, k = e.key.toLowerCase();
    if (k === 'f') this.deckClick('fold'); else if (k === 'c' || k === ' ') { e.preventDefault(); this.play(T.toCall ? 'call' : 'check'); } else if (k === 'r' || k === 'b') this.deckClick('raise');
  }
  updBank() { this.renderBar(); }
}
// Rules for the poker tables.
function pokerRulesTabs(R) {
  const T = Poker.PK_TIERS, ranks = [['Royal Flush', 'A K Q J 10 of one suit'], ['Straight Flush', 'Five in a row, one suit'], ['Four of a Kind', 'Four cards of one rank'], ['Full House', 'Three of a kind and a pair'], ['Flush', 'Five of one suit'], ['Straight', 'Five in a row'], ['Three of a Kind', 'Three of one rank'], ['Two Pair', 'Two different pairs'], ['Pair', 'Two of one rank'], ['High Card', 'Nothing else: the highest card plays']];
  return [
    { name: 'How to play', html: () => `<p>Texas Hold'em against the other players at the table, not the house. Each player gets two cards of their own; five shared cards come out in the middle (three on the flop, one on the turn, one on the river). The best five-card hand from your two and the five shared cards wins the pot, unless everyone else folds first.</p>
      <p>Before the cards, the two players left of the dealer button post the <b>blinds</b> (${money(R.sb)} and ${money(R.bb)} here). Then, round by round, each player can <b>fold</b>, <b>check</b> (when there's nothing to call), <b>call</b>, <b>bet</b> or <b>raise</b>. No-limit means you can bet everything you have on the table at any time ("all in"). A raise must be at least as big as the last bet or raise. Players who are all in can only win as much from each other player as they put in themselves; the rest goes to a side pot.</p>
      <p>New players post a big blind for their first hand. If you take too long, you check when you can and fold when you can't, and you're sat out until you press I'm back.</p>` },
    { name: 'Hands', html: () => `<table class="t">${ranks.map(([n, d], i) => `<tr><td>${i + 1}</td><td><b>${n}</b></td><td>${d}</td></tr>`).join('')}</table><p class="note">Suits are all equal. If hands tie exactly, the pot is split.</p>` },
    { name: 'Stakes', html: () => `<table class="t"><tr><th>Table</th><th>Blinds</th><th>Buy-in</th><th>Rake cap</th></tr>${T.map(t => `<tr><td>${t.name}</td><td>$${t.sb.toLocaleString()}/$${t.bb.toLocaleString()}</td><td>${money(t.min)} – ${money(t.max)}</td><td>${money(t.cap)}</td></tr>`).join('')}</table>
      <p>The house takes a <b>rake</b> of 5% of each pot that sees a flop, up to the cap. Pots won before the flop aren't raked ("no flop, no drop").</p>` },
    { name: 'The regulars', html: () => `<p>Seats marked <b>AI</b> are the casino's regulars: a hundred computer players, each with their own style. Some play almost every hand, some hardly any; some can't fold a pair, some bluff too much, some get upset after a bad beat; a handful are genuinely good. Up to five sit at a table, so there's always room for real players.</p>
      <p>They play fair: each one sees only its own two cards and what everyone at the table can see. They don't know what's coming on the board or what anyone else holds. They read the odds, the bets and the other players, and they guess, just like you.</p>` },
  ];
}
// The poker room: open a table or join one. Poker tables run on the casino server.
function openPoker(tab = 0) {
  if (!(WEB || DESKTOP || TEST || settings.server)) { toast('Poker tables run on the casino server: play in the desktop app or the web version.'); return; }
  if (Net.status !== 'online') { Net.online(); toast('Connecting to the casino…', true); }
  const T = Poker.PK_TIERS, have = pkHave();
  const list = () => { const ts = (Net.list || []).filter(t => t.game === 'poker'); return ts.length ? ts.map(t => `<div class="trow"><div><b>${esc(t.name)}</b><span>${T[t.tier] ? T[t.tier].name : ''} · ${t.blinds} · ${t.humans} player${t.humans === 1 ? '' : 's'}${t.bots ? ` + ${t.bots} AI` : ''} · ${t.open} open</span></div><button class="btn-g" data-pjoin="${esc(t.id)}"${t.open ? '' : ' disabled'}>${t.open ? 'Join' : 'Full'}</button></div>`).join('') : '<p class="note">No public poker tables right now. Open one: the casino\'s regulars will fill the seats.</p>'; };
  const st = Object.assign({ tier: 0, bots: 4, pub: true, name: '' }, settings.pk || {}); const pkLock = i => Prog.lock('poker', '', i); if (st.tier >= T.length || pkLock(st.tier)) st.tier = 0;
  const buyFor = ti => { const t = T[ti]; return Math.max(t.min, Math.min(t.max, have, t.bb * 100)); };
  const join = (t, code) => { const ti = t ? t.tier : 0, tr = T[ti]; if (t && pkLock(ti)) { toast(`Reach level ${pkLock(ti).level} to sit at ${tr.name}.`); return; }
    const amt = t ? Math.min(tr.max, Math.max(tr.min, Math.min(have, tr.bb * 100))) : 0;
    if (t && have < tr.min) { toast(`The buy-in at ${tr.name} is at least ${money(tr.min)}. You have ${money(have)}.`); return; }
    const go = a => { const pk = pkPick(a); if (!pk) { toast('You don’t have that much.'); return; } closeModal(); Net.seat(pk, Net.online(), Object.assign({ t: 'join' }, code ? { code } : { id: t.id })); toast('Finding a seat…', true); };
    if (!t) { go(0); return; }
    openModal(`Join ${esc(t.name)}`, [{ name: 'Buy in', html: () => `<p>${tr.name}, $${tr.sb}/$${tr.bb}. Buy in for ${money(tr.min)} to ${money(tr.max)}.</p><label class="fld">Buy-in<input id="pjb" type="number" min="${tr.min}" max="${Math.min(tr.max, have)}" value="${Math.floor(amt)}"></label><div class="sh-f"><button class="btn-g" id="pjgo">Take a seat</button></div>`,
      after: tb => { tb.querySelector('#pjgo').onclick = () => { const a = +tb.querySelector('#pjb').value || 0; if (a < tr.min || a > Math.min(tr.max, have)) return toast(`Choose between ${money(tr.min)} and ${money(Math.min(tr.max, have))}.`); go(a); }; } }]);
  };
  openModal("Texas Hold'em Poker", [
    { name: 'Tables', html: () => `<div class="tlist pklist">${list()}</div><div class="onl-row"><span class="onl-or">Have a join code?</span><div class="joinbox"><input id="pcode" maxlength="6" placeholder="Join code" autocapitalize="characters" spellcheck="false" aria-label="Join code"><button class="btn-o" id="pcj">Join</button></div></div>`,
      after: tb => { Net.conn && Net.conn.send({ t: 'list' }); tb.querySelectorAll('[data-pjoin]').forEach(b => b.onclick = () => join(Net.list.find(x => x.id === b.dataset.pjoin)));
        tb.querySelector('#pcj').onclick = () => { const c = tb.querySelector('#pcode').value.trim().toUpperCase(); if (c.length < 4) return toast('Type the six-letter code.'); const pk = pkPick(Math.min(have, 300)); closeModal(); Net.seat(pk || { set: {}, cash: 0 }, Net.online(), { t: 'join', code: c }); }; } },
    { name: 'Open a table', html: () => `${setHero(gameOf('poker'))}<div class="stakes pktiers">${T.map((t, i) => { const lk = pkLock(i), ti = PROG.pokerTier[i]; return stakeCard({ i: ti, on: st.tier === i, lk, attr: `data-tier="${i}"`, range: `$${t.sb.toLocaleString('en-US')} / $${t.bb.toLocaleString('en-US')}`, name: t.name, mult: PROG.tiers[ti].mult, line: `Buy in ${money(t.min)} – ${money(t.max)}` }); }).join('')}</div>
      <details class="adv"><summary>Computer players, name and who can join</summary><label class="fld">Computer players (the casino's regulars)<input id="pbots" type="range" min="0" max="5" value="${st.bots}"><output id="pbotsv">${st.bots}</output></label>
      <label class="fld">Table name<input id="pname" maxlength="32" value="${esc(st.name)}" placeholder="${esc(curSave().name)}'s table"></label>
      <label class="chk"><input type="checkbox" id="ppub"${st.pub ? ' checked' : ''}> List it so anyone can join (otherwise friends join with the code)</label></details>
      <p class="note" id="pbuynote"></p><div class="su-foot pkfoot"><label>Buy-in<input id="pbuy" type="number" inputmode="numeric" value="${Math.floor(buyFor(st.tier))}"></label><button class="btn-g" id="pgo">Open the table</button></div>`,
      after: tb => { tb.querySelector('#st-how').onclick = () => openHow(gameOf('poker'));
        const note = () => { const t = T[st.tier]; tb.querySelector('#pbuynote').textContent = have < t.min ? `You need at least ${money(t.min)} for this table (you have ${money(have)} in chips and cash).` : `Between ${money(t.min)} and ${money(Math.min(t.max, have))}. Paid from your chip tray first, then cash.`; };
        tb.querySelectorAll('[data-tier]').forEach(b => b.onclick = () => { st.tier = +b.dataset.tier; tb.querySelectorAll('.stake').forEach(x => x.classList.toggle('on', x === b)); tb.querySelector('#pbuy').value = Math.floor(buyFor(st.tier)); note(); });
        tb.querySelector('#pbots').oninput = e => { st.bots = +e.target.value; tb.querySelector('#pbotsv').textContent = st.bots; }; note();
        tb.querySelector('#pgo').onclick = () => {
          const t = T[st.tier], amt = m2(+tb.querySelector('#pbuy').value || 0); st.pub = tb.querySelector('#ppub').checked; st.name = tb.querySelector('#pname').value.trim(); settings.pk = st; save();
          if (amt < t.min || amt > t.max) return toast(`The buy-in is ${money(t.min)} to ${money(t.max)}.`); const pk = pkPick(amt); if (!pk) return toast(`You don’t have ${money(amt)} in chips and cash.`);
          closeModal(); Net.seat(pk, Net.online(), { t: 'create', game: 'poker', name: st.name || `${curSave().name}'s table`, isPublic: st.pub, limitIdx: st.tier, rules: { bots: st.bots } });
          toast(Net.status === 'online' ? 'Opening your table…' : 'Connecting to the casino server…', true);
        };
      } },
  ], tab);
}

const LOGO = ART.logo ? `<div class="logo r2"><img src="${ART.logo}" alt="">${ART.wordmark ? `<img class="lw" src="${ART.wordmark}" alt="Altitude Casino">` : '<b>Altitude</b>'}</div>` : `<div class="logo"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="10" fill="#15110d" stroke="#c9a04a" stroke-width="1.4"/><path d="M20 7 31 32h-5.4l-2.1-5.2h-7l-2.1 5.2H9zM18 22.6h4l-2-5.2z" fill="#e3c27a"/></svg><div><b>ALTITUDE</b><small>CASINO</small></div></div>`;
// The games on the floor (2.1): every table and machine is its own game, so the only thing left to choose is the stakes.
// id = what the tile plays, k = engine game, v = variant or slot machine, art = the rendered piece gp-<art>, col = the light behind it.
const CATS = [{ k: 'bj', name: 'Blackjack' }, { k: 'cards', name: 'Cards' }, { k: 'table', name: 'Wheel & dice' }, { k: 'machines', name: 'Slots' }];
const ALL_GAMES = [
  { id: 'bj', k: 'bj', v: 'std', cat: 'bj', name: 'Blackjack', line: 'The classic table', art: 'bj', col: '#0f7a4a' },
  { id: 'bj:free', k: 'bj', v: 'free', cat: 'bj', name: 'Free Bet Blackjack', line: 'Doubles and splits on the house', art: 'free', col: '#0d7fb4' },
  { id: 'bj:match', k: 'bj', v: 'match', cat: 'bj', name: 'Blackjack Match', line: 'Match a suited Ace-King for 10,000 to 1', art: 'match', col: '#b01834' },
  { id: 'bj:dx', k: 'bj', v: 'dx', cat: 'bj', name: 'Double Exposure', line: 'See both dealer cards', art: 'dx', col: '#6a2cc8' },
  { id: 'bj:ddm', k: 'bj', v: 'ddm', cat: 'bj', name: 'Double Down Madness', line: 'One card, then double as often as you like', art: 'ddm', col: '#c8640f' },
  { id: 'uth', k: 'uth', v: '', cat: 'cards', name: 'Ultimate Hold’em', line: 'Beat the dealer, raise up to 4×', art: 'uth', col: '#1c58d0' },
  { id: 'poker', k: 'poker', v: '', cat: 'cards', name: 'Texas Hold’em', line: 'Real players and regulars', art: 'poker', col: '#0f8088' },
  { id: 'djw', k: 'djw', v: '', cat: 'cards', name: 'Deuces & Joker Wild', line: 'Five wild cards, Bad Beat bonus', art: 'djw', col: '#0f7f86' },
  { id: 'hcf', k: 'hcf', v: '', cat: 'cards', name: 'High Card Flush', line: 'The longest flush wins, raise up to 3×', art: 'hcf', col: '#0f6f6a' },
  { id: 'pgp', k: 'pgp', v: '', cat: 'cards', name: 'Pai Gow Poker', line: 'Seven cards, two hands, dealer face up', art: 'pgp', col: '#9a2f16' },
  { id: 'smt', k: 'smt', v: '', cat: 'cards', name: 'Summit Stud', line: 'Climb five camps or cash out', art: 'smt', col: '#2a5fa8' },
  { id: 'tcp', k: 'tcp', v: 'six', cat: 'cards', name: 'Three Card Poker', line: 'Pair Plus and 6 Card Bonus', art: 'tcp', col: '#6a2cc8' },
  { id: 'bac', k: 'bac', v: 'pb', cat: 'cards', name: 'Baccarat', line: 'Player, Banker, Dragon Bonus', art: 'bac', col: '#b01834' },
  { id: 'bac:ez', k: 'bac', v: 'ez', cat: 'cards', name: 'EZ Baccarat', line: 'No commission, Dragon 7, Panda 8', art: 'ez', col: '#0d8060' },
  { id: 'rou', k: 'rou', v: '', cat: 'table', name: 'Roulette', line: '', art: 'rou', col: '#0f7a4a' },
  { id: 'craps', k: 'craps', v: 'std', cat: 'table', name: 'Craps', line: 'Free odds and the Fire Bet', art: 'craps', col: '#b01834' },
  { id: 'craps:crapless', k: 'craps', v: 'crapless', cat: 'table', name: 'Crapless Craps', line: 'Can’t lose on the first roll', art: 'crapless', col: '#2a50a8' },
  { id: 'slot:dragon', k: 'slot', v: 'dragon', cat: 'machines', name: 'Jade Dragon Link', line: 'Hold & Spin, dragon free games', art: 'dragon', col: '#0d8a5c' },
  { id: 'slot:fire', k: 'slot', v: 'fire', cat: 'machines', name: 'Firecracker Festival', line: 'Three pots, Fortune Burst', art: 'fire', col: '#c0280f' },
  { id: 'slot:goal', k: 'slot', v: 'goal', cat: 'machines', name: 'Turbo Strikers', line: 'A real match for the bonus', art: 'goal', col: '#1c58d0' },
  { id: 'slot:blow', k: 'slot', v: 'blow', cat: 'machines', name: 'Big Bad Blowdown', line: 'Build houses, then the wolf blows', art: 'blow', col: '#b8502a' },
  { id: 'slot:plains', k: 'slot', v: 'plains', cat: 'machines', name: 'Thunder Plains', line: 'Stampedes and multiplying wilds', art: 'plains', col: '#c06a28' },
  { id: 'slot:oil', k: 'slot', v: 'oil', cat: 'machines', name: 'Black Gold Gusher', line: 'Drill the field, every well pays', art: 'oil', col: '#1f7a86' },
  { id: 'slot:peak', k: 'slot', v: 'peak', cat: 'machines', name: 'Powder Peak Tycoon', line: 'Build a resort, then climb the mountain', art: 'peak', col: '#1a6fc4' },
];
const OPEN = g => !E.PROG.closed.includes(g), GAMES_INFO = ALL_GAMES.filter(g => OPEN(g.k)); // games taken off the floor stay in ALL_GAMES
if (!OPEN('craps')) { GAMES_INFO.find(g => g.k === 'rou').cat = 'cards'; CATS.splice(CATS.findIndex(c => c.k === 'table'), 1); CATS.find(c => c.k === 'cards').name = 'Tables'; } // roulette alone doesn't fill a page
const gameOf = id => GAMES_INFO.find(g => g.id === id), pieceOf = (k, v) => ALL_GAMES.find(g => g.k === k && g.v === v) || ALL_GAMES.find(g => g.k === k) || GAMES_INFO[0], gameLine = g => g.k === 'rou' ? `Hot number ${R_.label(Promos.hotNumber())}` : g.line;
// How to play, for exactly this game
const HOW = g => ({ bj: () => bjOddsTabs(presetRules('bj', 0, g.v)), uth: () => uthOddsTabs(Object.assign(presetRules('uth', 0), settings.uth)), rou: () => rouOddsTabs(Object.assign({}, E.ROU.DEFAULT, settings.rou)), bac: () => bacOddsTabs(Object.assign({}, E.BAC_DEFAULT, { variant: g.v })), tcp: () => tcpOddsTabs(Object.assign({}, E.TCP_DEFAULT, settings.tcp)), djw: () => djwOddsTabs(presetRules('djw', 0)), hcf: () => hcfOddsTabs(), pgp: () => pgOddsTabs(), smt: () => smOddsTabs(),
  craps: () => crapsOddsTabs(Object.assign({}, E.CRAPS_DEFAULT, presetRules('craps', 0, g.v))), slot: () => slotRulesTabs(g.v, 1), poker: () => pokerRulesTabs(Object.assign({}, Poker.PK_TIERS[0], { tierName: Poker.PK_TIERS[0].name })) })[g.k]();
const openHow = g => openModal(`${g.name}: how to play`, HOW(g));
// The top of a stakes screen: the game's own piece, its name and one line
const setHero = g => `<div class="st-hero" style="--gc:${g.col}"><img src="${ART['gp-' + g.art]}" alt="" draggable="false"><div><h2>${g.name}</h2><p>${gameLine(g)}</p><button type="button" class="linkbtn" id="st-how">Rules and odds</button></div></div>`;
const IC_LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke-width="2.2"/></svg>';
const tileLevel = g => { const lk = E.lockOf(1, g.k, g.v || '', 0, Prog.keys()); return lk ? lk.level : 1; }; // 1 for a game you opened with a prestige key
// 2.0 "Summit" main menu: the lodge on the mountain behind glass panels, your level as altitude.
const SM_IC = {
  mtn: '<svg viewBox="0 0 24 24"><path d="m2.5 19.5 6.5-11 4 6 2.5-3.5 6 8.5z"/><path d="m7.6 11 1.4 1.4 1.4-1.2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="8" r="2.8"/><path d="M17.5 13.5a5 5 0 0 1 4 5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 3.5 21 11"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>',
  cards: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="10" height="14" rx="1.6" transform="rotate(-12 8.5 13)"/><rect x="10" y="4" width="10" height="14" rx="1.6" transform="rotate(10 15 11)"/></svg>',
  live: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>',
  bank: '<svg viewBox="0 0 24 24"><path d="M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3.5 20.5h17"/></svg>',
  gift: '<svg viewBox="0 0 24 24"><rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5C10 4 6.5 5 7.5 7.5c.6 1.3 4.5 1 4.5 1zM12 8.5c2-4.5 5.5-3.5 4.5-1-.6 1.3-4.5 1-4.5 1z"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 21c-4 0-6.5-2.6-6.5-6.2 0-3.8 3.5-5.6 3.5-9.3 2.6 1.2 4 3.6 4 5.6 1-.6 1.6-1.8 1.7-3 2.2 1.8 3.8 4.3 3.8 6.8C18.5 18.4 16 21 12 21z"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  slots: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M15 4v16"/></svg>',
  spade: '<svg viewBox="0 0 24 24"><path d="M12 3c3 4 7 6.2 7 10a3.6 3.6 0 0 1-6.2 2.5L13.5 20h-3l.7-4.5A3.6 3.6 0 0 1 5 13c0-3.8 4-6 7-10z" fill="currentColor" stroke="none"/></svg>',
};
/* ---------- friends (2.0 playtest) ----------
   Your friends list lives in your save. The casino server only relays: it tells two players about each other (online,
   where they are, their table's join code) when both lists hold the other, and passes requests and invites to players
   who are online. Nothing about friends is kept on the server. */
const frFmt = c => c ? c.slice(0, 4) + '-' + c.slice(4) : '';
const Friends = {
  pres: {}, seen: false, lastDoing: undefined,
  data() { const d = store.get('friends', null) || {}; return { list: Array.isArray(d.list) ? d.list : [], reqs: Array.isArray(d.reqs) ? d.reqs : [] }; },
  put(d) { store.set('friends', d); save(); },
  code() { return frFmt(Host.friendCode(profile().pid)); },
  can() { return !!(DESKTOP || WEB || settings.server || TEST); },
  conn() { const c = Net.conn; return c && c.kind === 'online' && !c.closed ? c : null; },
  ensure() { if (this.can()) Net.online(); },
  live() { return Net.status === 'online' && !!this.conn(); },
  send(m) { const c = this.conn(); if (c) c.send(Object.assign({ t: 'fr' }, m)); },
  sync() { this.send({ op: 'sync', ids: this.data().list.map(f => f.pid) }); this.lastDoing = undefined; this.doing(this.doingNow || null); },
  doing(what) { this.doingNow = what; if (what === this.lastDoing || !this.live()) return; this.lastDoing = what; this.send({ op: 'doing', what }); },
  online() { return this.data().list.filter(f => this.pres[f.pid] && this.pres[f.pid].on); },
  count() { return this.online().length; },
  reqCount() { return this.data().reqs.length; },
  isFriend(pid) { return this.data().list.some(f => f.pid === pid); },
  add(code) { this.ensure(); if (!this.live()) { toast('Connecting to the casino… try again in a moment.'); return; } this.send(code.pid ? { op: 'add', pid: code.pid } : { op: 'add', code }); },
  onMsg(m) {
    const d = this.data();
    switch (m.op) {
      case 'pres': {
        for (const p of m.list || []) { const was = this.pres[p.pid]; this.pres[p.pid] = p;
          const f = d.list.find(x => x.pid === p.pid); if (f && p.on) Object.assign(f, { name: p.name, avatar: p.avatar, lvl: p.lvl, pr: p.pr, cos: p.cos, code: p.code });
          if (f && p.on && !m.all && was && !was.on && this.seen) frToast(f, `${esc(f.name)} is online`); }
        if (m.all) { d.reqs = (m.reqs || []).filter(r => !d.list.some(f => f.pid === r.pid)); this.seen = true; }
        this.put(d); break;
      }
      case 'req': if (!d.reqs.some(r => r.pid === m.from.pid)) d.reqs.unshift(m.from); this.put(d); Snd.ok && Snd.ok(); frToast(m.from, `${esc(m.from.name)} sent you a friend request`, [['Accept', () => this.accept(m.from.pid)], ['Later', null]]); break;
      case 'sent': toast(`Friend request sent to ${m.to.name}. They’ll see it right away.`, true); break;
      case 'added': {
        const f = m.f; d.reqs = d.reqs.filter(r => r.pid !== f.pid); if (!d.list.some(x => x.pid === f.pid)) d.list.push({ pid: f.pid, code: f.code, name: f.name, avatar: f.avatar, lvl: f.lvl, pr: f.pr, cos: f.cos, since: Date.now() });
        this.put(d); this.sync(); Snd.cash && Snd.cash(); frToast(f, `You and ${esc(f.name)} are now friends`); break;
      }
      case 'removed': d.list = d.list.filter(f => f.pid !== m.pid); delete this.pres[m.pid]; this.put(d); break;
      case 'invite': return frInvite(m);
      case 'invited': toast(`Invite sent to ${m.to.name}.`, true); break;
      case 'err': toast(m.msg); break;
    }
    renderFriends();
  },
  accept(pid) { this.send({ op: 'accept', pid }); },
  decline(pid) { const d = this.data(); d.reqs = d.reqs.filter(r => r.pid !== pid); this.put(d); this.send({ op: 'decline', pid }); renderFriends(); },
  remove(pid) { const d = this.data(); d.list = d.list.filter(f => f.pid !== pid); delete this.pres[pid]; this.put(d); this.send({ op: 'remove', pid }); renderFriends(); },
  invite(pid) { this.send({ op: 'invite', pid }); },
  myTable() { const v = Net.view; return v && !v.dead && !v.solo && v.conn === Net.conn && v.t ? v.t : null; },
  join(at) {
    if (!at) return; const mt = this.myTable(); if (mt && mt.id === at.id) { closeFriends(); return; }
    if (S.game) { toast('Leave your table first, then join your friend.'); return; }
    const lk = Prog.lock(at.game, at.variant, at.tier); if (lk) { toast(`Reach level ${lk.level} to join that table. You’re level ${Prog.level()}.`); return; }
    closeFriends(); closeMenu(); frInviteClose();
    if (at.game === 'poker') { openPoker(0); setTimeout(() => { const i = $('#pcode'), b = $('#pcj'); if (i) { i.value = at.code; if (b) b.click(); } }, 60); return; }
    Net.join({ code: at.code, name: at.name });
  },
};
function frWhere(p) {
  if (!p || !p.on) return 'Offline';
  if (p.at) return `${p.at.game === 'poker' ? "Texas Hold'em" : GNAME[p.at.game] || p.at.game} · ${esc(p.at.name)} · ${p.at.seated}/${p.at.seats}`;
  return { slots: 'Playing slots', solo: 'At a single-player table', 'poker-lobby': 'In the poker room' }[p.doing] || 'In the menu';
}
// a small card in the top corner: someone came online, sent a request, became your friend
function frToast(f, text, acts) {
  let box = $('#frtoasts'); if (!box) { box = h('div', 'frtoasts'); box.id = 'frtoasts'; document.body.appendChild(box); }
  const el = h('div', 'frt'); el.innerHTML = `${avatarHTML(f.avatar, '', f.cos)}<span>${text}</span>${(acts || []).map(([l], i) => `<button class="${i ? 'btn-o' : 'btn-g'} sm" data-i="${i}">${l}</button>`).join('')}`;
  box.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  const bye = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); };
  el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const fn = acts[+b.dataset.i][1]; if (fn) fn(); bye(); });
  setTimeout(bye, acts ? 12000 : 4500);
}
// an invite to a friend's table: Join or Not now
function frInviteClose() { const o = $('#frinv'); if (o) o.remove(); }
function frInvite(m) {
  frInviteClose(); const t = m.table, f = m.from, el = h('div', 'frinv'); el.id = 'frinv';
  const lk = Prog.lock(t.game, t.variant, t.tier);
  el.innerHTML = `<div class="fi-h">${avatarHTML(f.avatar, 'big', f.cos)}<div><small>Table invite</small><b>${esc(f.name)} invited you</b><span>${t.game === 'poker' ? "Texas Hold'em" : GNAME[t.game] || t.game} · ${esc(t.name)} · ${t.seated}/${t.seats} seated</span></div></div>
    ${lk ? `<p class="warn">Opens at level ${lk.level}. You’re level ${Prog.level()}.</p>` : ''}<div class="row end"><button class="btn-o" data-n>Not now</button><button class="btn-g" data-j ${lk ? 'disabled' : ''}>Join</button></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in')); Snd.ok && Snd.ok();
  el.querySelector('[data-n]').onclick = frInviteClose; el.querySelector('[data-j]').onclick = () => Friends.join(t);
  clearTimeout(frInvite.t); frInvite.t = setTimeout(frInviteClose, 30000);
}
/* the Friends panel: slides in from the right, over the menu or a table */
function closeFriends() { const p = $('#frpanel'); if (p) { p.classList.remove('in'); setTimeout(() => p.remove(), 250); } }
function openFriends() {
  closeMenu(); Friends.ensure(); if (Friends.live()) Friends.sync();
  let p = $('#frpanel'); if (!p) { p = h('aside', 'frpanel'); p.id = 'frpanel'; p.setAttribute('aria-label', 'Friends'); document.body.appendChild(p); requestAnimationFrame(() => p.classList.add('in')); }
  renderFriends();
}
function renderFriends() {
  frBadges(); const p = $('#frpanel'); if (!p) return;
  const d = Friends.data(), live = Friends.live(), mt = Friends.myTable();
  const on = d.list.filter(f => Friends.pres[f.pid] && Friends.pres[f.pid].on).sort((a, b) => a.name.localeCompare(b.name));
  const off = d.list.filter(f => !(Friends.pres[f.pid] && Friends.pres[f.pid].on)).sort((a, b) => a.name.localeCompare(b.name));
  const row = f => { const pr = Friends.pres[f.pid], isOn = pr && pr.on, at = isOn && pr.at, here = at && mt && at.id === mt.id;
    return `<div class="frw${isOn ? ' on' : ''}" data-pid="${esc(f.pid)}"><span class="fav">${avatarHTML(f.avatar, '', f.cos)}<i class="dot"></i></span>
      <span class="fnm"><b>${esc(f.name)} ${lvBadge(f.lvl || 1, '', f.pr)}</b><small>${here ? 'At your table' : frWhere(pr)}</small></span>
      <span class="fbt">${at && !here ? (() => { const lk = Prog.lock(at.game, at.variant, at.tier); return at.full ? '<span class="fst">Table full</span>' : lk ? `<span class="fst">Opens at level ${lk.level}</span>` : '<button class="btn-g sm" data-fj>Join</button>'; })() : ''}${isOn && mt && !here ? '<button class="btn-o sm" data-fi>Invite</button>' : ''}
      <button class="fmore" data-fx title="Remove friend" aria-label="Remove ${esc(f.name)}">✕</button></span></div>`; };
  p.innerHTML = `<header class="frh"><div><h3>Friends</h3><small>${live ? `${on.length} online · ${d.list.length} friend${d.list.length === 1 ? '' : 's'}` : Friends.can() ? 'Connecting to the casino…' : 'Friends need the online casino'}</small></div><button class="frclose" aria-label="Close">✕</button></header>
    <div class="frbody">
      <div class="frme"><div><small>Your friend code</small><b>${Friends.code()}</b></div><button class="btn-o sm" id="frcopy">Copy</button></div>
      <div class="fradd"><input id="frcode" maxlength="9" placeholder="Friend’s code (ABCD-1234)" autocapitalize="characters" spellcheck="false" aria-label="Friend code"><button class="btn-g sm" id="frsend">Add</button></div>
      <p class="note">Share your code with a friend. Requests reach players who are online right now.</p>
      ${d.reqs.length ? `<h4>Requests <i class="frc">${d.reqs.length}</i></h4>${d.reqs.map(r => `<div class="frw req" data-pid="${esc(r.pid)}"><span class="fav">${avatarHTML(r.avatar, '', r.cos)}</span><span class="fnm"><b>${esc(r.name)} ${lvBadge(r.lvl || 1)}</b><small>Wants to be friends</small></span><span class="fbt"><button class="btn-g sm" data-fa>Accept</button><button class="btn-o sm" data-fd>Decline</button></span></div>`).join('')}` : ''}
      <h4>Online <i class="frc">${on.length}</i></h4>${on.length ? on.map(row).join('') : `<p class="note">${d.list.length ? 'None of your friends are online right now.' : 'No friends yet. Add someone with their code, or tap a player at an online table.'}</p>`}
      ${off.length ? `<h4>Offline <i class="frc">${off.length}</i></h4>${off.map(row).join('')}` : ''}
    </div>`;
  p.querySelector('.frclose').onclick = closeFriends;
  p.querySelector('#frcopy').onclick = () => { const c = Friends.code(); try { navigator.clipboard.writeText(c).then(() => toast(`Friend code ${c} copied.`, true), () => toast(`Your friend code: ${c}`, true)); } catch (e) { toast(`Your friend code: ${c}`, true); } };
  const inp = p.querySelector('#frcode'), go = () => { const c = inp.value.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (c.length !== 8) { toast('Friend codes are 8 letters and numbers.'); inp.focus(); return; } Friends.add(c); inp.value = ''; };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go(); }); p.querySelector('#frsend').onclick = go;
  p.querySelectorAll('.frw').forEach(r => { const pid = r.dataset.pid, f = d.list.find(x => x.pid === pid);
    const b = (s, fn) => { const x = r.querySelector(s); if (x) x.onclick = fn; };
    b('[data-fa]', () => Friends.accept(pid)); b('[data-fd]', () => Friends.decline(pid));
    b('[data-fj]', () => Friends.join(Friends.pres[pid] && Friends.pres[pid].at)); b('[data-fi]', () => Friends.invite(pid));
    b('[data-fx]', () => { if (r.classList.contains('confirm')) Friends.remove(pid); else { r.classList.add('confirm'); const x = r.querySelector('[data-fx]'); x.textContent = 'Remove?'; x.title = `Remove ${f ? f.name : ''}`; setTimeout(() => { if (r.isConnected) { r.classList.remove('confirm'); x.textContent = '✕'; } }, 3000); } }); });
}
function frBadges() { const n = Friends.count(), r = Friends.reqCount(); document.querySelectorAll('.frn').forEach(e => { e.textContent = r ? r : n || ''; e.classList.toggle('req', !!r); e.classList.toggle('hidden', !(n || r)); }); }
document.addEventListener('pointerdown', e => { const p = $('#frpanel'); if (p && !e.target.closest('#frpanel,.frtoasts,#frinv,[data-friends],#modal,#ddmenu')) closeFriends(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#ddmenu')) { closeMenu(); e.stopPropagation(); } else if ($('#frpanel')) { closeFriends(); e.stopPropagation(); } } }, true);

/* ---------- the main menu's dropdown (top right): everything that isn't a game ---------- */
const DD_IC = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>',
  chip: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M6 18l2.1-2.1M15.9 8.1 18 6"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 14.5c1 1.4 2.4 2.1 4 2.1s3-.7 4-2.1"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  cup: '<svg viewBox="0 0 24 24"><path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M9.5 17h5"/></svg>',
  hist: '<svg viewBox="0 0 24 24"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4h4M12 7.5V12l3 2"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  quit: '<svg viewBox="0 0 24 24"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/></svg>',
};
function closeMenu() { const m = $('#ddmenu'); if (m) { m.classList.remove('in'); setTimeout(() => m.remove(), 200); } document.querySelectorAll('[data-menu].on').forEach(b => b.classList.remove('on')); }
function openMenu(anchor) {
  if ($('#ddmenu')) { closeMenu(); return; } closeFriends();
  const me = curSave(), I = Prog.info(), lv = I.level, pct = I.max ? 100 : Math.floor(I.into / I.need * 100), cos = Cos.mine(), ttl = Cos.title(cos);
  const cd = SLOT ? Chal.ensure() : null;
  const items = [['prof', DD_IC.user, 'Profile', 'Level, rewards, unlocks'], ['friends', SM_IC.users, 'Friends', `${Friends.count()} online`], ['chal', DD_IC.target, 'Challenges', cd ? `${cd.d.list.filter(x => x.done).length}/3 today · ${cd.w.list.filter(x => x.done).length}/3 this week` : ''],
    ['ach', SM_IC.trophy, 'Achievements', (n => n ? `${n} reward${n > 1 ? 's' : ''} to claim` : `${Ach.T().pts || 0} points`)(Ach.unclaimed().length)], ['login', SM_IC.flame, 'Daily login', Login.due() ? 'Reward ready' : `${Login.st().streak} day streak`], ['tro', DD_IC.cup, 'Trophy case', `${E.TROPHIES.filter(t => E.howOK(t.how, Cos.own())).length} of ${E.TROPHIES.length}`], ['hist', DD_IC.hist, 'Recent hands', 'Replay your last rounds'],
    ['climb', SM_IC.mtn, 'The climb', 'Every unlock'], ['prest', DD_IC.cup, 'Prestige', Prestige.can() ? 'Ready now' : Prog.pr() ? `${prName(Prog.pr())} · ${E.keysLeft(econ.keys, Prog.pr())} keys` : 'Ranks and rewards'], ['rewards', SM_IC.gift, 'Rewards', 'Borders, titles, plates'], ['cash', DD_IC.chip, 'Cashier', 'Chips, cash, allowance'],
    ['atm', SM_IC.bank, 'Bank', 'Vault and Altitude Card'], ['stats', IC.stats, 'Stats', 'Every game'], ['promos', SM_IC.flame, 'Promotions', 'Jackpot and bonuses'],
    ['saves', DD_IC.save, 'Saves', 'Switch or edit'], ['opts', IC.set, 'Settings', 'Sound, speed, cards']];
  const m = h('div', 'ddmenu'); m.id = 'ddmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="dd-me">${avatarHTML(me.avatar, 'big', cos)}<div class="dd-who"><b>${esc(me.name)}</b>${ttl ? `<small class="dd-ttl">${esc(ttl)}</small>` : ''}
      <span class="dd-lv">${lvText(lv, Prog.pr())}<i class="xpb"><i style="width:${pct}%"></i></i><em>${I.max ? 'Top level' : `${pct}%`}</em></span></div>
      <button class="dd-code" id="ddcode" title="Copy your friend code"><small>Friend code</small><b>${Friends.code()}</b></button></div>
    <div class="dd-grid">${items.map(([k, ic, l, s]) => `<button role="menuitem" class="dd-t" data-dd="${k}"${k === 'atm' ? ' id="atm"' : k === 'ach' ? ' id="lach"' : k === 'stats' ? ' id="lstats"' : k === 'opts' ? ' id="lopts"' : ''}><i>${ic}${k === 'friends' ? '<em class="frn hidden"></em>' : k === 'ach' ? '<em class="achn hidden"></em>' : ''}</i><span><b>${l}</b><small>${s}</small></span></button>`).join('')}</div>
    ${DESKTOP ? `<div class="dd-foot"><button data-dd="launch">${DD_IC.grid}<span>Launcher</span></button><button data-dd="full">${IC.full}<span>Full screen</span></button><button data-dd="quit" id="lquit">${DD_IC.quit}<span>Quit</span></button></div>` : ''}`;
  document.body.appendChild(m);
  const r = anchor && anchor.getBoundingClientRect(); if (r && innerWidth > 860) { const lz = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lz')) || 1; /* the menu is zoomed on big screens: place it in its own units */ m.style.top = Math.round((r.bottom + 10) / lz) + 'px'; m.style.right = Math.max(10, Math.round((innerWidth - r.right) / lz)) + 'px'; } else if (r && r.top > innerHeight / 2) m.classList.add('fb');
  if (anchor) anchor.classList.add('on'); requestAnimationFrame(() => m.classList.add('in')); frBadges(); achBadges();
  const go = { chal: () => openChallenges(), login: openLogin, tro: () => { openProfile(1); setTimeout(() => { const t = document.querySelector('#rw-tr'); if (t) t.scrollIntoView({ block: 'start' }); }, 80); }, hist: () => openHistory(), prof: () => openProfile(0), friends: openFriends, ach: () => openAchievements(), climb: openUnlocks, prest: () => openPrestige(), rewards: () => openProfile(1), cash: () => openCashier(0), atm: () => openBank(),
    stats: () => openStats('bj'), promos: () => openModal('Promotions', [{ name: 'Promos', html: promosHTML }]), saves: () => goMenu('title'), opts: () => openOptions(), launch: () => toLauncher(), full: () => toggleFull(), quit: () => quitApp() };
  m.querySelectorAll('[data-dd]').forEach(b => b.onclick = () => { const k = b.dataset.dd; closeMenu(); go[k](); });
  m.querySelector('#ddcode').onclick = () => { const c = Friends.code(); try { navigator.clipboard.writeText(c).then(() => toast(`Friend code ${c} copied.`, true), () => toast(`Your friend code: ${c}`, true)); } catch (e) { toast(`Your friend code: ${c}`, true); } };
}
document.addEventListener('pointerdown', e => { if ($('#ddmenu') && !e.target.closest('#ddmenu,[data-menu]')) closeMenu(); });
function smGreeting() { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
function smNext(lv) { // the next thing on the way up: a game, a stakes level or a piece of your rank's set
  for (let l = lv + 1; l <= 100; l++) { const o = E.unlocksAt(l).filter(x => !keyOpen(x)), c = Prog.pr() ? E.cosAt(l, Prog.pr()) : []; if (c.length || o.length) return { l, o: c.length ? { kind: 'cos', ...c[0] } : o[0] }; } return null; }
function smNear() { // the achievement closest to its next step
  const T = Ach.T(); let best = null;
  for (const a of E.ACH) { const p = E.achProgress(a, T); if (p.done || !p.next) continue; const r = p.n / p.next; if (r < 1 && (!best || r > best.r)) best = { a, p, r }; }
  return best;
}
/* ---------- the main menu (3.0): three screens over the mountain, none of them scrolls ----------
   'title' pick or create a save · 'home' buttons on the left, the climb on the right · 'play' every game on one screen.
   MENU is where you are; leaving a table brings you back to 'play'. Automated tests (navigator.webdriver) start on 'play'. */
const MENU_IN = navigator.webdriver ? 'play' : 'home'; let MENU = navigator.webdriver ? 'play' : 'title', menuWas = null;
// The world behind the menu: the rendered mountain in two layers, northern lights, mist and snow. It stays on the page while the screens
// change, and a camera (World.fit) glides between them. SUMMIT_MAP (src/summit.json) says where the trail runs in the pictures.
const SUMMIT_MAP = /*SUMMIT*/{};
const World = {
  el: null, cam: null, path: null, raf: 0,
  mount(L) {
    if (this.el && this.el.parentNode === L) return; const el = this.el = h('div', 'world'); el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="wc"><div class="wf"><img class="w-far" alt=""><i class="aur"></i><i class="aur b"></i></div><i class="mist m1"></i><div class="wn"><img class="w-near" alt=""><i class="lodge"></i></div></div><i class="mist m2"></i><canvas class="snow"></canvas><i class="shade"></i>`;
    L.prepend(el); this.snow(el.querySelector('.snow'));
    if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { if ($('#lobby').classList.contains('hidden') || settings.rm) return; const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5; el.parentNode.style.setProperty('--px', x.toFixed(3)); el.parentNode.style.setProperty('--py', y.toFixed(3)); }, { passive: true });
  },
  fit(jump) { // put the trail where this screen wants it: in the open space on the home screen, wide on the save screen, close on the lodge behind the games
    const el = this.el; if (!el) return; const W = el.clientWidth, H = el.clientHeight, o = H > W ? 'P' : 'L', M = SUMMIT_MAP[o]; if (!W) return;
    if (el.dataset.o !== o) { el.dataset.o = o; const k = o.toLowerCase(); el.querySelector('.w-far').src = ART['summit-far-' + k]; el.querySelector('.w-near').src = ART['summit-near-' + k]; jump = true; }
    const ys = M.p.map(q => q[1]), t0 = Math.min(...ys), t1 = Math.max(...ys), mx = M.p.reduce((a, q) => a + q[0], 0) / M.p.length, w = $('#lobby .mh-w'); let cx, top, bot;
    if (MENU === 'home' && w) { const r = w.getBoundingClientRect(), b = el.getBoundingClientRect(), z = b.width / W || 1, foot = w.querySelector('.mw-card'), fr = foot ? foot.getBoundingClientRect() : r; const low = H <= 520; cx = (r.left + r.width * (low ? .3 : .5) - b.left) / z; top = (r.top - b.top) / z + (H > 520 ? Math.min(74, H * .085) : 12); bot = low ? (r.bottom - b.top) / z - 16 : (fr.top - b.top) / z - (o === "P" ? 46 : 40); }
    else if (MENU === 'play') { cx = W * .5; top = H * .3; bot = H * 1.5; } else { cx = W * (o === 'P' ? .5 : .7); top = H * (o === 'P' ? .3 : .2); bot = H * .95; }
    const s = Math.max(W / M.w, H / M.h, (bot - top) / ((t1 - t0) * M.h)), cl = (v, a) => Math.min(0, Math.max(a, v)), x = cl(cx - mx * M.w * s, W - M.w * s), y = cl(top - t0 * M.h * s, H - M.h * s), c = el.querySelector('.wc');
    c.style.width = M.w + 'px'; c.style.height = M.h + 'px'; if (jump) c.classList.add('jump'); c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(4)})`; if (jump) { c.offsetWidth; c.classList.remove('jump'); }
    const lo = el.querySelector('.lodge'); lo.style.left = M.p[M.p.length - 1][0] * 100 + '%'; lo.style.top = (M.p[M.p.length - 1][1] - .02) * 100 + '%';
    this.path = M.p.map(q => [q[0] * M.w * s + x, q[1] * M.h * s + y]);
  },
  snow(cv) {
    const g = cv.getContext('2d'); let fl = [], last = 0; const small = innerWidth < 900, N = small ? 46 : 110;
    const step = t => { requestAnimationFrame(step); if (document.hidden || settings.rm || $('#lobby').classList.contains('hidden') || !$('#modal').classList.contains('hidden') || t - last < 30) return; /* the mountain rests behind an open window */ const dt = Math.min(.06, (t - last) / 1000); last = t;
      const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!W) return; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); fl = Array.from({ length: N }, () => ({ x: Math.random() * W, y: Math.random() * H, z: .3 + Math.random() ** 2 * 1.2, p: Math.random() * 6.3 })); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#eaf2ff';
      for (const f of fl) { f.y += (12 + 26 * f.z) * dt; f.x += (Math.sin(t / 1900 + f.p) * 9 - 11 * f.z) * dt; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W * 1.1; } if (f.x < -4) f.x = W + 4; g.globalAlpha = .16 + .4 * Math.min(1, f.z); g.beginPath(); g.arc(f.x, f.y, .7 + f.z * 1.1, 0, 6.3); g.fill(); } };
    requestAnimationFrame(step);
  },
};
addEventListener('resize', () => { menuZoom(); if (!$('#lobby').classList.contains('hidden')) { World.fit(true); drawClimb(); } });
function goMenu(m) { MENU = m; closeMenu(); renderLobby(); $('#lobby').scrollTop = 0; Snd.chip(1); }
const brandHTML = big => `<div class="sm-brand${big ? ' big' : ''}">${ART.logo ? `<img class="sm-emb" src="${ART.logo}" alt="">` : `<i>${SM_IC.mtn}</i>`}${ART.wordmark ? `<img class="sm-word" src="${ART.wordmark}" alt="Altitude Casino">` : '<span>ALTITUDE</span>'}</div>`;
const LEGAL = 'For entertainment and practice. No real money is wagered, and nothing can be won. If gambling stops being fun in real life, the National Problem Gambling Helpline is 1-800-522-4700 (call or text, US).';
const CREDIT = 'Card faces from Adrian Kennard’s public-domain deck (CC0); chips, wheel, tables and the mountain rendered in-house.';
const savePr = id => ((id === SLOT ? econ : slotGet(id, 'econ', {})) || {}).pr | 0;
const saveLevel = id => E.levelInfo(((id === SLOT ? econ : slotGet(id, 'econ', {})) || {}).xp || 0).level;
function renderTitle(L) {
  const list = saves.list.slice().sort((a, b) => (b.id === SLOT) - (a.id === SLOT));
  L.innerHTML = `<div class="lob sum m3 m-title"><div class="tt-brand">${brandHTML(true)}</div>
    <section class="tt-box"><h1>${list.length ? 'Choose your save' : 'Welcome'}</h1><div class="tt-list">${list.map((m, i) => { const x = saveSummary(m.id), on = m.id === SLOT;
      return `<div class="tt-s sm-glass${on ? ' on' : ''}"><button class="tt-go" data-save="${m.id}">${avatarHTML(m.avatar, 'big', on ? Cos.mine() : null)}<span><b>${esc(m.name)}</b><small>${lvText(saveLevel(m.id), savePr(m.id))} · ${money(x.worth)}</small></span><em>${on ? 'Continue' : 'Load'}</em></button><button class="tt-ed" data-edit="${m.id}" aria-label="Edit ${esc(m.name)}" title="Edit or delete"><svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg></button></div>`; }).join('')}</div>
      <button class="tt-new" id="tt-new"><i>${SM_IC.plus}</i><span><b>New save</b><small>Start at level 1 with ${money(START_CASH)}</small></span></button></section>
    <p class="tt-foot">${LEGAL} ${CREDIT}</p></div>`;
  L.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { Snd.chip(2); MENU = 'home'; if (b.dataset.save === SLOT) renderLobby(); else useSave(b.dataset.save); });
  L.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openSaveEditor({ id: b.dataset.edit }));
  L.querySelector('#tt-new').onclick = () => openSaveEditor({}); addTestBtn();
}
// Your climb, drawn on the mountain itself: the trail glows up to where you are, lanterns mark the rest, and each camp has its sign
let climbSeen = -1;
function drawClimb() {
  const w = $('#lobby .mh-w'), box = w && w.querySelector('.ct'); if (!box || !World.path) return;
  const lv = Prog.level(), CN = ['Base camp', 'Ridge', 'Summit', 'Peak'], camps = PROG.tiers.map((t, i) => ({ l: t.level, n: CN[i] || t.name, t: t.name })).concat([{ l: 100, n: 'The lodge', t: 'Level 100' }]), N = camps.length - 1;
  let sg = 0; while (sg < N - 1 && lv >= camps[sg + 1].l) sg++; const me = Math.min(1, (sg + (lv - camps[sg].l) / (camps[sg + 1].l - camps[sg].l)) / N);
  const wr = World.el.getBoundingClientRect(), b = box.getBoundingClientRect(), z = b.width / (box.clientWidth || 1), zw = wr.width / (World.el.clientWidth || 1), P = World.path.map(q => [(q[0] * zw + wr.left - b.left) / z, (q[1] * zw + wr.top - b.top) / z]);
  const at = f => { const k = Math.max(0, Math.min(1, f)) * (P.length - 1), i2 = Math.min(P.length - 2, Math.floor(k)), t = k - i2; return [P[i2][0] + (P[i2 + 1][0] - P[i2][0]) * t, P[i2][1] + (P[i2 + 1][1] - P[i2][1]) * t]; }, d = pts => pts.map((q, i2) => (i2 ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
  let mf = me; { const c = w.querySelector('.mw-card').getBoundingClientRect(), lim = (c.top - b.top) / z - (innerWidth < 900 || innerHeight < 521 ? 25 : 32), inX = f => { const p = at(f); return p[0] > (c.left - b.left) / z - 34 && p[0] < (c.right - b.left) / z + 34; }; while (mf < .14 && inX(mf) && at(mf)[1] > lim) mf += .01; } // at the very start, a step up the trail: clear of the level card
  const done = P.filter((_, i2) => i2 / (P.length - 1) < mf).concat([at(mf)]), q = at(mf), first = climbSeen !== lv; climbSeen = lv; let dots = ''; for (let f = mf + .035; f < .985; f += .028) { const c = at(f); dots += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="1.9"/>`; }
  box.innerHTML = `<svg aria-hidden="true"><g class="ct-dots">${dots}</g>${mf > 0 ? `<path class="ct-glow w" d="${d(done)}" pathLength="1"/><path class="ct-glow" d="${d(done)}" pathLength="1"/><path class="ct-line" d="${d(done)}" pathLength="1"/><path class="ct-run" d="${d(done)}" pathLength="1"/>` : ''}</svg>
    ${camps.map((c, i2) => { const [x, y] = at(i2 / N), side = x > at((i2 + .12) / N)[0] || i2 === 0 ? 'l' : 'r'; return `<span class="ct-c${lv >= c.l ? ' on' : ''}" data-s="${side}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--i:${i2}"><i></i><b>${c.n}<small>${c.l === 1 ? c.t : `Level ${c.l}`}</small></b></span>`; }).join('')}
    <span class="ct-me" style="left:${q[0].toFixed(1)}px;top:${q[1].toFixed(1)}px"><u></u>${avatarHTML(curSave().avatar, '', Cos.mine())}</span>`;
  // each sign takes the first clear spot beside its camp: never over the buttons, the level card, you or another sign
  const R = e => { const r = e.getBoundingClientRect(); return [(r.left - b.left) / z, (r.top - b.top) / z, (r.right - b.left) / z, (r.bottom - b.top) / z]; }, av = box.querySelector('.ct-me .av').offsetWidth / 2 + 5, busy = [...document.querySelectorAll('#lobby .mh-l, #lobby .mw-card, #lobby .mh-daily, #lobby .mh-side>*, #lobby .sm-nav>button, #lobby .sm-nav>.esc')].filter(e => e.offsetParent).map(R).concat([[q[0] - av, q[1] - av, q[0] + av, q[1] + av]]);
  const edge = (wr.right - b.left) / z - 6, end = (wr.bottom - b.top) / z - 6, els = [...box.querySelectorAll('.ct-c')];
  for (const i2 of [0, 4, 3, 2, 1].filter(k => k < els.length)) { const e = els[i2], t = e.querySelector('b'), tw = t.offsetWidth, th = t.offsetHeight, [x, y] = at(i2 / N), l = e.dataset.s === 'l', opt = [];
    if (i2 === N) opt.push([-tw / 2, -th - (innerHeight > 520 ? 44 * Math.min(1, innerHeight / 800) : 26)]); for (const dy of [0, -14, 14, -26, 26, -42, 42]) for (const g of [16, 34, 52, 4]) for (const s2 of l ? [-1, 1] : [1, -1]) opt.push([s2 < 0 ? -g - tw : g, dy - th / 2]);
    const hit = ([dx, dy]) => { const r = [x + dx - 3, y + dy - 3, x + dx + tw + 3, y + dy + th + 3]; return r[2] > edge || r[3] > end || busy.some(o => Math.min(r[2], o[2]) > Math.max(r[0], o[0]) && Math.min(r[3], o[3]) > Math.max(r[1], o[1])); };
    const p = opt.find(o => !hit(o)); if (!p) { t.style.display = 'none'; continue; } t.style.left = p[0].toFixed(1) + 'px'; t.style.top = p[1].toFixed(1) + 'px'; busy.push([x + p[0], y + p[1], x + p[0] + tw, y + p[1] + th]); }
}
function renderHome(L) {
  const pr = Prog.pr(), me = curSave(), I = Prog.info(), lv = I.level, pct = I.max ? 100 : Math.floor(I.into / I.need * 100), nx = smNext(lv), cd = Chal.ensure(), ach = Ach.unclaimed().length, day = allowWait() <= 0, login = Login.due();
  const last = GAMES_INFO.find(g => g.id === settings.lastGame && tileLevel(g) <= lv) || GAMES_INFO[0], chalN = cd.d.list.filter(x => x.done).length;
  const wk = cd.w.list.filter(x => x.done).length, pips = n => `<em class="pips" aria-label="${n} of 3 done today">${[0, 1, 2].map(k => `<u${k < n ? ' class="on"' : ''}></u>`).join('')}</em>`, on = Friends.count();
  const rows = [['chal', 'Challenges', `${wk} of 3 weekly done`, pips(chalN)], ['rewards', 'Rewards', 'Borders, plates and trophies', ''], ['prof', 'Profile', ach ? `${ach} achievement${ach > 1 ? 's' : ''} to claim` : 'Stats and achievements', ach ? `<em class="mh-n">${ach}</em>` : ''], ['friends', 'Friends', on ? `${on} online now` : 'See who’s playing', '<em class="frn hidden"></em>']];
  const tiles = [['cash', 'Cashier', day ? '<em class="mh-n dot" title="Allowance ready"></em>' : ''], ['bank', 'Bank', ''], ['opts', 'Settings', ''], ['title', 'Saves', '']], MI = { chal: 'chal', rewards: 'rew', friends: 'fr', cash: 'cash', bank: 'bank', opts: 'opts', title: 'save' };
  const ic = k => k === 'prof' ? `<i class="mi av-i">${avatarHTML(me.avatar, 'big', Cos.mine())}</i>` : `<i class="mi"><img src="${ART['mi-' + MI[k]]}" alt="" draggable="false"></i>`;
  L.innerHTML = `<div class="lob sum m3 m-home">${menuNav(false)}
    <div class="mh"><nav class="mh-l" aria-label="Main menu"><div class="mh-brand">${brandHTML(true)}</div>
        <div class="mh-play"><button class="mh-b go" data-home="play"><span><b>Play</b><small>${GAMES_INFO.length} games</small></span><img class="go-art" src="${ART['mi-play']}" alt="" draggable="false"></button>
          <button class="mh-last" id="lcont" title="Back to ${esc(last.name)}" aria-label="Play ${esc(last.name)} again"><i style="--gc:${last.col}"></i><img src="${ART['gp-' + last.art]}" alt=""><small>Play again<b>${last.name}</b></small></button></div>
        <div class="mh-rows">${rows.map(([k, n, s2, r]) => `<button class="mh-b" data-home="${k}"${k === 'friends' ? ' data-friends' : ''}>${ic(k)}<span><b>${n}</b><small>${s2}</small></span>${r}</button>`).join('')}</div>
        <div class="mh-tiles">${tiles.map(([k, n, r]) => `<button class="mh-b mh-t" data-home="${k}">${ic(k)}<b>${n}</b>${r}</button>`).join('')}</div></nav>
      <div class="mh-r">
        <button class="mh-w${I.max ? ' ready' : ''}" id="llvl" title="${I.max ? 'You can prestige' : 'Every unlock on the way up'}"${pr ? ` style="--c:${E.prRank(pr).c};--l:${E.prRank(pr).l}"` : ''}><span class="ct"></span>
          <span class="mw-card${pr ? ' rk' : ''}">${pr ? `<img class="mw-em" src="${prArt('pfp', pr)}" alt="Prestige ${pr}">` : ''}<span class="mw-lv"${pr ? ` style="--m:url(${prArt('rkb', pr)})"` : ''}><small>Level</small><b>${lv}</b></span><span class="mw-i"><span class="mw-h"><b>${(lv * 100).toLocaleString('en-US')} m</b><small>${I.max ? 'You reached the top' : `${(I.need - I.into).toLocaleString('en-US')} XP to go`}</small></span><i class="xpb"><i style="width:${pct}%"></i></i>${I.max ? `<small class="nx go">Prestige to <b>${esc(prName(pr + 1))}</b></small>` : nx ? `<small class="nx">Next: <b>${unlockName(nx.o)}</b> at level ${nx.l}</small>` : ''}</span></span></button>
        ${login ? `<button class="mh-daily" id="ldaily"><img src="${ART['mi-rew']}" alt=""><span><b>Day ${Login.next()} reward</b><small>${money(E.loginReward(Login.next(), lv, Prog.pr()))}</small></span><em>Claim</em></button>` : ''}
        <div class="mh-side"><div class="sm-jp sm-glass"><small>Altitude Jackpot</small><b class="jpv">${jpMoney()}</b><span>Royal in spades wins it all</span></div>
          <div class="sm-today sm-glass"><h3>Today <button class="linkbtn" id="lpromos">Promotions</button></h3>
            <div class="sm-row"><i class="sm-ri"><img src="${ART['mi-cash']}" alt=""></i><span><b>Allowance</b><small>${day ? `${money(ALLOW())} ready` : `Back in ${waitTxt(allowWait())}`}</small></span>${day ? '<button class="sm-claim" id="lday">Claim</button>' : '<em class="ok">✓</em>'}</div>
            <div class="sm-row"><i class="sm-ri"><img src="${ART['mi-rew']}" alt=""></i><span><b>Login streak</b><small>${login ? `Day ${Login.next()} reward is ready` : `${Login.st().streak} day${Login.st().streak === 1 ? '' : 's'}`}</small></span><button class="sm-claim${login ? '' : ' ghost'}" id="llogin">${login ? 'Claim' : 'View'}</button></div>
            ${chalMiniHTML().replace(/<i class="sm-ri b">.*?<\/i>/, `<i class="sm-ri"><img src="${ART['mi-chal']}" alt=""></i>`)}</div></div></div></div>
    ${DESKTOP && APP.version ? `<div class="mh-foot"><button class="linkbtn" id="lcheck">Version ${APP.version} · check for updates</button></div>` : ''}</div>`;
  const go = { play: () => goMenu('play'), title: () => goMenu('title'), chal: () => openChallenges(), rewards: () => openProfile(1), prof: () => ach ? openAchievements() : openProfile(0), friends: () => openFriends(), cash: () => openCashier(day ? 2 : 0), bank: () => openBank(), opts: () => openOptions() };
  L.querySelectorAll('[data-home]').forEach(b => b.onclick = () => go[b.dataset.home](b));
  L.querySelector('#lcont').onclick = () => { MENU = 'play'; renderLobby(); playGame(last.id); };
  { const x = L.querySelector('#lday'); if (x) x.onclick = () => openCashier(2); } L.querySelector('#llogin').onclick = openLogin; { const x = L.querySelector('#ldaily'); if (x) x.onclick = openLogin; }
  L.querySelector('#lpromos').onclick = () => openModal('Promotions', [{ name: 'Promos', html: promosHTML }]); wireChalMini();
}
const playGame = id => { const g = gameOf(id) || GAMES_INFO[0]; settings.lastGame = g.id; save(); return g.k === 'slot' ? openSlotRoom(g.v) : g.k === 'poker' ? openPoker(1) : openSetup({ game: g.k, variant: g.v, mode: settings.mode === 'multi' ? 'host' : 'solo' }); };
// the slim bar on top: who you are (or Back), your money, and on wide screens friends and the full menu
function menuNav(back) {
  const me = curSave(), lv = Prog.level(), es = escrow();
  return `<header class="sm-nav">${back ? `<button class="mn-back" id="lback" aria-label="Back to the main menu"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><b>Play</b></button>` : ''}
      <button class="mn-me${back ? ' hb' : ''}" id="lme" data-menu title="Menu" aria-haspopup="true"><span class="sm-me">${avatarHTML(me.avatar, 'big', Cos.mine())}${lvBadge(lv, 'corner', Prog.pr())}</span><span class="mn-n"><b>${esc(me.name)}</b><small>${Prog.pr() ? esc(prName(Prog.pr())) + ' · ' : ''}Level ${lv}</small></span></button>
      <div class="sm-sp"></div>
      ${es ? `<div class="sm-cur esc" title="Chips you left at a table"><span>At a table</span><b>${money(es.amount)}</b>${es.where !== 'solo' && Net.status !== 'online' ? '<button class="linkbtn" id="lesc">bring back</button>' : ''}</div>` : ''}
      <button class="sm-cur" id="cashier" title="Cashier: buy chips, cash out, daily bonus"><img src="${ART['chip-1000']}" alt=""><span><small>Cash</small><b>${money(wallet)}</b></span><i>${SM_IC.plus}</i></button>
      <button class="sm-cur c2" id="cashier2" title="Your chips"><img src="${ART['chip-25']}" alt=""><span><small>Chips</small><b>${money(chipsTotal(chips))}</b></span></button>
      ${WEB && FullS.can() ? `<button class="sm-ic" id="lfull" title="Full screen" aria-label="Full screen">${IC.full}</button>` : ''}
      <button class="sm-ic" id="lfr" data-friends title="Friends" aria-label="Friends">${SM_IC.users}<em class="frn hidden"></em></button>
      <button class="sm-ic sm-mn" id="lmenu" data-menu title="Menu" aria-label="Menu" aria-haspopup="true">${DD_IC.menu}</button></header>
    ${DESKTOP ? '<div id="upd" class="upd hidden" role="status" aria-live="polite"></div>' : ''}`;
}
function renderPlay(L) {
  const mode = ['multi', 'join'].includes(settings.mode) ? settings.mode : 'solo', lv = Prog.level(), wide = innerWidth > 860 && innerHeight > 520 && innerWidth > innerHeight;
  const cats = wide ? [{ k: 'all', name: 'All games' }, ...CATS] : CATS, cat = cats.some(c => c.k === settings.cat) ? settings.cat : cats[0].k;
  const tile = g => { const need = tileLevel(g), locked = lv < need, host = mode === 'multi' && g.k !== 'slot' && g.k !== 'poker';
    return `<article class="tile sm-g${locked ? ' locked' : ''}${settings.lastGame === g.id ? ' last' : ''}" style="--gc:${g.col}"><button class="sm-gb" ${locked ? `data-locked="${need}"` : host ? `data-host="${g.id}"` : `data-play="${g.id}"`}>
      <span class="sm-im"><img src="${ART['gp-' + g.art]}" alt="" draggable="false"></span><span class="sm-tx"><b>${g.name}</b><small>${locked ? `${IC_LOCK}Opens at level ${need}` : gameLine(g)}</small></span></button>
      <button class="sm-info" data-odds="${g.id}" title="Rules and odds" aria-label="How to play ${g.name}">${SM_IC.info}</button></article>`; };
  const page = k => { const G = GAMES_INFO.filter(g => k === 'all' || g.cat === k); const all = k === 'all', cols = G.length > 20 ? 6 : G.length > 16 || G.length === 13 ? 5 : 4; return `<div class="sm-shelf ${all ? `nall c${cols}` : 'n' + G.length}"${all ? ` style="--cols:${cols}"` : ''} data-page="${k}">${G.map(tile).join('')}</div>`; };
  L.innerHTML = `<div class="lob sum m3 m-play">${menuNav(true)}
    <div class="mp-top"><div class="sm-modes sm-glass" role="tablist">${[['solo', 'Single player'], ['multi', 'Host online'], ['join', '<i class="sm-ld"></i>Join a table']].map(([m, n]) => `<button class="mode${mode === m ? ' on' : ''}" data-mode="${m}" aria-pressed="${mode === m}">${n}</button>`).join('')}</div>
      ${mode === 'join' ? '' : `<div class="sm-chips" role="tablist">${cats.map(c => `<button role="tab" class="cat${cat === c.k ? ' on' : ''}" data-cat="${c.k}" aria-selected="${cat === c.k}">${c.name}</button>`).join('')}</div>`}
      <div class="sm-jp sm-glass"><small>Altitude Jackpot</small><b class="jpv">${jpMoney()}</b></div></div>
    ${mode === 'join' ? `<div class="sm-online">${onlineHTML()}</div>` : `<section class="mp-pages${wide ? ' wide' : ''}" id="floor" aria-label="${mode === 'multi' ? 'Host a table' : 'Games'}">${(wide ? [cat] : CATS.map(c => c.k)).map(page).join('')}</section>`}</div>`;
  L.querySelector('#lback').onclick = () => goMenu('home');
  L.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { settings.mode = b.dataset.mode; save(); renderLobby(); });
  const F = L.querySelector('.mp-pages'), mark = k => L.querySelectorAll('.cat').forEach(b => { const on = b.dataset.cat === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  L.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { settings.cat = b.dataset.cat; save(); if (wide) return renderLobby(); mark(settings.cat); F.scrollTo({ left: F.clientWidth * CATS.findIndex(c => c.k === settings.cat), behavior: settings.rm ? 'auto' : 'smooth' }); });
  if (F && !wide) { F.scrollLeft = F.clientWidth * Math.max(0, CATS.findIndex(c => c.k === cat)); let t = 0; // swiping between pages moves the tab with it
    F.addEventListener('scroll', () => { const k = (CATS[Math.round(F.scrollLeft / (F.clientWidth || 1))] || CATS[0]).k; mark(k); clearTimeout(t); t = setTimeout(() => { if (settings.cat !== k) { settings.cat = k; save(); } }, 200); }, { passive: true }); }
  L.querySelectorAll('[data-host],[data-play]').forEach(b => b.onclick = () => playGame(b.dataset.host || b.dataset.play));
  L.querySelectorAll('[data-locked]').forEach(b => b.onclick = () => { Snd.no && Snd.no(); toast(`Reach level ${b.dataset.locked} to play this. You're level ${Prog.level()}: win rounds to earn XP.`); });
  L.querySelectorAll('[data-odds]').forEach(b => b.onclick = () => openHow(gameOf(b.dataset.odds)));
  wireOnline(L);
}
function renderLobby() {
  const LB = $('#lobby'); LB.classList.add('summit'); let L = LB.querySelector(':scope > .mscr'); if (!L) { LB.innerHTML = ''; L = h('div', 'mscr'); LB.appendChild(L); } World.mount(LB); { const R = E.prRank(Prog.pr()); if (R) World.el.style.setProperty('--rk', R.c); else World.el.style.removeProperty('--rk'); } // the sky takes your rank's colour
  if (!SLOT) { MENU = 'title'; LB.dataset.menu = MENU; renderTitle(L); World.fit(true); if ($('#modal').classList.contains('hidden')) openSaveEditor({}); MENU = MENU_IN; return; } // the first save goes straight on to the menu
  const moved = menuWas !== MENU, jump = !menuWas; menuWas = MENU; LB.dataset.menu = MENU; LB.classList.remove('mv'); /* measured standing still, then the entrance plays */ if (moved) { climbSeen = -1; clearTimeout(renderLobby.t); renderLobby.t = setTimeout(() => LB.classList.remove('mv'), 1900); }
  if (MENU === 'title') { renderTitle(L); World.fit(jump); if (moved) LB.classList.add('mv'); return; }
  (MENU === 'home' ? renderHome : renderPlay)(L); World.fit(jump); drawClimb(); if (moved) LB.classList.add('mv');
  const me = curSave();
  L.querySelector('#cashier').onclick = () => openCashier(0); L.querySelector('#cashier2').onclick = () => openCashier(1);
  L.querySelector('#lme').onclick = e => openMenu(e.currentTarget); L.querySelector('#lmenu').onclick = e => openMenu(e.currentTarget); L.querySelector('#lfr').onclick = () => openFriends(); { const f = L.querySelector('#lfull'); if (f) f.onclick = toggleFull; }
  if (settings.mode && settings.mode !== 'solo' && (DESKTOP || WEB || settings.server)) Net.online(); // someone who plays online is reachable from every menu screen
  if (Friends.data().list.length || Friends.reqCount()) Friends.ensure(); frBadges(); achBadges(); Rw.snap(); wireLvlChip();
  setTimeout(() => Ach.show(), 400); addTestBtn();
  if (econ.welcomed === false || econ.fresh) setTimeout(() => { if ($('#modal').classList.contains('hidden') && !S.game) openWelcome(); }, 300);
  const be = L.querySelector('#lesc'); if (be) be.onclick = () => { // the server still can't be reached: take the chips back now
    const es = escrow(); if (!es) return; store.set('abandon', es.where); Net.dropping = es.where; setEscrow(0); creditChips(es.amount, `${money(es.amount)} in chips is back in your chip tray.`); renderLobby(); };
  if (econ.migrated) { delete econ.migrated; save(); }
  if (me.migrated) { delete me.migrated; raw.set('saves', saves); setTimeout(() => toast(`New: saves. Your progress is in the save “${me.name}”. Use Switch save in the menu to start another.`, true), 700); }
  if (DESKTOP) { const c = L.querySelector('#lcheck'); if (c) c.onclick = () => Upd.check(true); Upd.render(); }
}
// Keyboard in the menu: arrows move, Enter picks, Esc goes back
addEventListener('keydown', e => {
  if (S.game || $('#lobby').classList.contains('hidden') || !$('#modal').classList.contains('hidden') || $('#ddmenu') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === 'Escape' && MENU === 'play') return goMenu('home');
  if (!/^Arrow/.test(e.key)) return;
  const all = [...document.querySelectorAll('#lobby .tt-go,#lobby .tt-new,#lobby .mh-b,#lobby .mh-last,#lobby .sm-gb,#lobby .mode')].filter(b => b.offsetParent); if (!all.length) return; e.preventDefault();
  const R = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, cur = document.activeElement; if (!all.includes(cur)) return all[0].focus();
  const [cx, cy] = R(cur), d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  const best = all.filter(b => b !== cur).map(b => { const [x, y] = R(b), f = (x - cx) * d[0] + (y - cy) * d[1], o = Math.abs((x - cx) * d[1]) + Math.abs((y - cy) * d[0]); return [f > 4 ? f + o * 2 : 1e9, b]; }).sort((a, b) => a[0] - b[0])[0]; if (best && best[0] < 1e9) best[1].focus();
});
function showLobby() {
  Friends.doing(null); const lb = $('#lobby'); lb.classList.remove('hidden'); lb.classList.add('enter'); setTimeout(() => lb.classList.remove('enter'), 1400); renderLobby(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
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
      if (s.state === 'error' || s.error) toast("Couldn't check for updates right now. The casino still works; it will try again later.");
      else if (s.state === 'current') toast(`You're on the latest version (${s.running}).`, true);
      else if (s.state === 'available') toast(`Version ${s.available} is available. Open the launcher to install it.`, true);
      else if (s.state === 'ready') toast(`Version ${s.available} is downloaded and ready to install.`, true);
    }
    this.render();
    this.timer = setTimeout(() => this.poll(), busy ? 1500 : 60000);
  },
  check(manual) { this.manual = !!manual; if (manual) toast('Checking for updates…', true); fetch('/api/update/check', { method: 'POST' }).catch(() => {}).finally(() => setTimeout(() => this.poll(), 600)); },
  render() {
    const el = $('#upd'), s = this.st; if (!s) { if (el) el.classList.add('hidden'); return; }
    let html = '';
    if (s.state === 'downloading') html = `<b>Downloading version ${esc(s.available)}…</b> <button class="btn-o" id="updlaunch">Watch in the launcher</button>`;
    else if (s.state === 'available' || (s.pending && !s.content_ready)) html = `<b>Version ${esc(s.available)} is available.</b> ${s.notes ? esc(s.notes) + ' ' : ''}<button class="btn-g" id="updlaunch">Update in the launcher</button>`;
    else if (s.content_ready) html = `<b>Version ${esc(s.available)} is ready.</b> ${s.notes ? esc(s.notes) + ' ' : ''}<button class="btn-g" id="updnow">Update now</button>${s.launcher_ready ? '<span class="note">Part of this update finishes the next time you open the casino.</span>' : ''}`;
    else if (s.launcher_ready) html = `<b>Version ${esc(s.available)} is installed.</b> Close and reopen the casino to finish updating.${s.notes ? ' ' + esc(s.notes) : ''} <button class="btn-o" id="updlaunch">Restart from the launcher</button>`;
    if (el) { el.innerHTML = html; el.classList.toggle('hidden', !html); const b = el.querySelector('#updnow'); if (b) b.onclick = () => this.apply(); const l = el.querySelector('#updlaunch'); if (l) l.onclick = toLauncher; }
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
const COARSE = matchMedia('(pointer: coarse)').matches;
// iPhones never send the "right-click" that a long press sends on Android, so make one (it takes a bet back down).
if (COARSE && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
  let t = null; const off = () => { clearTimeout(t); t = null; };
  document.addEventListener('touchstart', e => { off(); const p = e.touches[0], el = e.target; if (e.touches.length > 1 || !S.el || !S.el.contains(el) || el.closest('.spot:not(.side)')) return;
    t = setTimeout(() => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: p.clientX, clientY: p.clientY, button: 2 })), 520); }, { passive: true });
  for (const k of ['touchmove', 'touchend', 'touchcancel']) document.addEventListener(k, off, { passive: true });
}
// Full screen: a real button wherever the browser allows it. iPhones don't let web pages go full screen, so there the
// button explains the way that works: adding the casino to the Home Screen, which opens it with no browser bars.
const FullS = {
  el: () => document.fullscreenElement || document.webkitFullscreenElement,
  ok: () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
  app: () => !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches || (matchMedia('(display-mode: fullscreen)').matches && !FullS.el())),
  ios: () => /iPhone|iPod/.test(navigator.userAgent),
  can() { return DESKTOP || (!this.app() && (this.ok() || this.ios())); },
};
function toggleFull() {
  const d = document.documentElement;
  if (!FullS.ok()) {
    if (FullS.ios()) return openModal('Play full screen', [{ name: 'iPhone', html: () => `<p class="lead">iPhones only show a website full screen when it’s opened from the Home Screen. It takes ten seconds, once:</p><ol class="fsteps"><li>Tap the <b>Share</b> button in your browser (the square with an arrow pointing up).</li><li>Scroll down and choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>Altitude Casino</b> from its new icon.</li></ol><p class="note">The Home Screen version keeps its own save, separate from this browser. Leave the table before you switch.</p>` }]);
    return toast('Full screen is not available in this browser.');
  }
  try {
    if (FullS.el()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { const r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => toast('Full screen is not available here.')); }
  } catch (e) { toast('Full screen is not available here.'); }
}
function toLauncher() {
  if (S.game) { toast('Leave the table first: your chips go back to your chip tray.'); return; }
  save(); pushSave(true); setTimeout(() => { location.href = '/launcher'; }, 200);
}
function quitApp() {
  if (S.game) { toast('Leave the table first: your chips go back to your chip tray.'); return; }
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
// big screens (1440p, 4K): menus, dialogs and panels grow with the screen beyond 1080p, so they keep the size they have on a 1080p screen
// Menus are designed on a 1600 × 880 page and grow with the screen, so a 16:9 monitor is filled edge to edge at any size (Dec 24).
function menuZoom() { const z = Math.max(1, Math.min(innerWidth / 1600, innerHeight / 880)); const R = document.documentElement.style; R.setProperty('--lz', z.toFixed(3)); R.setProperty('--mh', (innerHeight / z).toFixed(0) + 'px'); } // --mh: the window's height in the menus' own units
menuZoom();
addEventListener('resize', () => { menuZoom(); S.fit(); });
addEventListener('keydown', e => { if (S.game) S.game.onKey(e); else if (e.key === 'Escape') closeModal(); });
// Write the save straight away when the window is closed, reloaded for an update, or hidden: nothing waits on a timer.
const flushNow = () => { save(); if (DESKTOP) pushSave(true); };
addEventListener('pagehide', flushNow); addEventListener('beforeunload', flushNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
window.__casino = { Prog, Prestige, LevelUp, openPrestige: t => openPrestige(t), prestigeShow: r => prestigeShow(r), econ: () => econ, rankFx: (r, n, b) => rankFx(r, n, b), openUnlocks: () => openUnlocks(), openProfile: t => openProfile(t), goMenu: m => goMenu(m), PF: { LivingDragon, Festival, PeakFX }, cards: () => Array.from({ length: 52 }, (_, i) => [i, cardSVG(i)]).concat([['back', backSVG('#9c1b22')]]), strikers3d: () => loadStrikers(), renderLobby: () => renderLobby(), xpAt: l => E.xpToReach(l), CW, CH, PokerView, profile, Friends, openFriends, Chal, Login, Rw, Cos, Ach, openChallenges, openLogin, openHistory, openPlayerCard, openProfile, openMenu, openStats, openOptions, winFx, showEmote, milestone, save: () => save(), jp: { Jackpot, show: showJackpotHand, odds: jackpotOdds }, slots: SlotMeters, fmt: money, S, get game() { return S.game; }, stats: () => stats, Net, Prog, Card, econ: () => econ, money: () => ({ cash: wallet, chips: chipsTotal(chips), tray: Object.assign({}, chips), escrow: escrow(), save: SLOT, jackpot: Promos.jackpot(), promo: econ.promoWon || 0 }), Promos };
window.__cardSVG = cardSVG;
{ const es = escrow(); if (es && es.where === 'solo') { creditChips(es.amount); setEscrow(0); } }
const start = Object.keys(HASH_OF).find(g => '#' + HASH_OF[g] === location.hash && OPEN(g)) || null;
if (start && SLOT) MENU = 'play'; applyAccess(); showLobby(); if (start && SLOT) openSetup({ game: start, mode: 'solo' });
if (WEB) { Net.online(); homeScreenTip(); } // connect at once: the shared jackpot and the tables live on the server
}
