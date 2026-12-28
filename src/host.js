/* Altitude Casino — table host and lobby.
   The referee for every table: seats, players, bets, timers, turn order and what each player is allowed to see.
   Runs unchanged on the multiplayer server (Node) and in the page for solo play. */
(function (G) {
'use strict';
const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : G.Engine;

const SEATS = 5;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// Three stakes levels at every game: Normal ($10 tables), High Roller ($100 minimum) and Mega Millionaire, whose minimum
// is the High Roller maximum. Hold'em and Three Card Poker put several units on a hand, so their maximums are lower.
// Ten stages at every table game (E.PROG.tiers). The only thing a stage asks for is money when you sit down: see seatErr.
const MAX_MONEY = 1e14; // sanity limit on any one amount
const LIMITS = {}; for (const g of ['bj', 'uth', 'rou', 'bac', 'tcp', 'craps', 'djw', 'hcf', 'pgp', 'smt']) LIMITS[g] = E.PROG.tiers.map(t => [t.min, t.max]);
const cleanLvl = v => Math.max(1, Math.min(E.LEVEL_MAX, Math.floor(+v || 1)));
const cleanPr = v => Math.max(0, Math.min(9999, Math.floor(+v || 0))); // times prestiged
// A player's public card (what others see when they click your name): achievements and a few totals. Reported by the
// player's own game and trusted like their level until accounts exist; anything unknown is dropped.
const ACH_IDS = new Map(E.ACH.map(a => [a.id, a.steps.length - 1])), CARD_GAMES = ['bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'rou', 'bac', 'craps', 'poker', 'slot'];
const cnum = (v, max = 1e15) => Math.max(0, Math.min(max, Math.floor(+v || 0)));
function cleanCard(c) {
  if (!c || typeof c !== 'object') return null; const got = {};
  if (c.got && typeof c.got === 'object') for (const [k, v] of Object.entries(c.got).slice(0, 80)) if (ACH_IDS.has(k)) { const st = Math.floor(+v); if (st >= 0 && st <= ACH_IDS.get(k)) got[k] = st; }
  return { got, pins: Array.isArray(c.pins) ? c.pins.filter(x => ACH_IDS.has(x)).slice(0, 3) : [], pts: cnum(c.pts, 1e6), wins: cnum(c.wins), big: cnum(c.big), streak: cnum(c.streak, 1e5),
    best: cnum(c.best, 1e5), dch: cnum(c.dch, 1e6), wch: cnum(c.wch, 1e6), games: cnum(c.games, 8), hands: cnum(c.hands), fav: CARD_GAMES.includes(c.fav) ? c.fav : null, since: cnum(c.since) };
}
const GAMES = ['bj', 'uth', 'rou', 'bac', 'tcp', 'craps', 'djw', 'hcf', 'pgp', 'smt'];
// the newer card tables: which side bets each one takes, and how many Antes a bet ties up in all (raises to come, a Blind)
const SIDE_KINDS = { djw: ['trips', 'bad'], hcf: ['flush', 'sf'], pgp: ['ace', 'fort'], smt: ['mtn'] }, ANTE_X = { djw: 4, hcf: 2, pgp: 1, smt: 1 };
const GAME_NAME = { bj: 'Blackjack', uth: "Ultimate Texas Hold'em", rou: 'Roulette', bac: 'Baccarat', tcp: 'Three Card Poker', craps: 'Craps', djw: 'Deuces & Joker Wild', hcf: 'High Card Flush', pgp: 'Pai Gow Poker', smt: 'Summit Stud' };
const LAYOUT_GAMES = ['rou', 'bac', 'craps']; // bets are {key: amount} on a printed layout, one place per player
// betting: once the first player is Ready, how long the others have to finish their bets and press Ready too
const TIMERS = { betting: 30000, insurance: 10000, turn: 20000, reconnect: 90000 };
const SL_EVERY = 2000; // the slot machines' meters go out to everyone at most this often
const SLJ = ['mini', 'minor', 'major', 'grand'];
// How long a client spends animating each event (ms); timers start after the animation so nobody loses thinking time.
const ANIM = { shuffle: 1700, burn: 550, card: 480, peek: 1000, reveal: 800, insBet: 450, insResult: 900, split: 900, double: 500, settle: 650, clearHand: 1100, dealerDone: 500, play: 700, fold: 400, check: 250, showdown: 1000, end: 2800, result: 1200, roll: 2200, move: 300, point: 400, shooterDone: 600 };
const animMs = evs => evs.reduce((s, e) => s + (ANIM[e.t] || 0), 0);
const MAX_BJ_SEATS = 3;

function cleanName(n) { n = String(n || '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18); return n.length >= 2 ? n : 'Player'; }
function cleanAvatar(a) { a = a || {}; return { c: Math.max(0, Math.min(7, a.c | 0)), i: Math.max(0, Math.min(23, a.i | 0)) }; }
function cleanText(t) { return String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200); }
function cleanRules(game, r) {
  r = r || {}; const out = {};
  if (game === 'bj') {
    if (E.BJ_VARIANTS[r.variant]) out.variant = r.variant;
    if ([1, 2, 6, 8].includes(r.decks)) out.decks = r.decks;
    for (const k of ['h17', 'das', 'surrender', 'rsa']) if (typeof r[k] === 'boolean') out[k] = r[k];
    if (r.bjPays === 1.5 || r.bjPays === 1.2) out.bjPays = r.bjPays;
  } else if (game === 'rou') { if (typeof r.surrender === 'boolean') out.surrender = r.surrender; }
  else if (game === 'bac') { if (E.BAC_VARIANTS[r.variant]) out.variant = r.variant; }
  else if (game === 'tcp') { out.variant = 'six'; if (E.PP_TABLES[r.pp]) out.pp = r.pp; if (E.SIX_TABLES[r.six]) out.six = r.six; }
  else if (game === 'hcf' || game === 'pgp' || game === 'smt') { /* one set of rules */ }
  else if (game === 'djw') { if (E.DJW_TRIPS[r.trips]) out.trips = r.trips; }
  else if (game === 'craps') { if (E.CRAPS_VARIANTS[r.variant]) out.variant = r.variant; if ([3, 10, 100].includes(r.odds)) out.odds = r.odds; }
  else if (r.trips === 'A' || r.trips === 'B') out.trips = r.trips;
  return out;
}
const xpRule = p => p && p.xv >= 2 ? E.xpFor : E.xpFor2; // a game that hasn't updated yet gets the XP its own level costs were made for
const money = n => Math.round(n * 100) / 100;
// Chip colors are cosmetic: {denomination: count}. Kept small and sane, never trusted for amounts.
function cleanChips(c) {
  if (!c || typeof c !== 'object') return null; const o = {}; let n = 0;
  for (const [d, k] of Object.entries(c)) { const dv = +d, kv = k | 0; if (dv > 0 && dv <= 1e7 && kv > 0 && kv < 1e5 && ++n <= 16) o[dv] = kv; }
  return n ? o : null;
}
// A player's "look": the chips on each of their bets, by the id their view uses (such as bj:2 or k:red).
function cleanLook(l) {
  if (!l || typeof l !== 'object') return {}; const o = {}; let n = 0;
  for (const [id, c] of Object.entries(l)) { if (typeof id !== 'string' || id.length > 24 || ++n > 80) continue; const cc = cleanChips(c); if (cc) o[id] = cc; }
  return o;
}
const chipSum = c => { let t = 0; for (const d in c) t += +d * c[d]; return money(t); };
/* ---------- the house's secret controls (the developer console) ----------
   Table luck: -100..100. Before a round is dealt, the host plays it out in private on a copy of the table (the coach
   makes everyone's decisions) and looks at each player's result. With luck above 0, a deal that would make a player
   lose is thrown away (and the unseen cards reshuffled) with that chance, so players win more; below 0, the same for
   deals that would make them win. A player can have their own luck, which beats the table's. A forced result does
   the same until the wanted result comes up (up to 400 tries). Nobody at the table can see any of this. */
function deepClone(v, seen = new Map()) {
  if (v === null || typeof v !== 'object') return v; if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) { const a = []; seen.set(v, a); for (const x of v) a.push(deepClone(x, seen)); return a; }
  if (v instanceof Map) { const m = new Map(); seen.set(v, m); for (const [k, x] of v) m.set(k, deepClone(x, seen)); return m; }
  if (v instanceof Set) { const m = new Set(); seen.set(v, m); for (const x of v) m.add(deepClone(x, seen)); return m; }
  const o = Object.create(Object.getPrototypeOf(v)); seen.set(v, o); for (const k of Object.keys(v)) o[k] = deepClone(v[k], seen); return o;
}
function seeded(a) { return n => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); }; }
const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
const cardTxt = c => c == null ? '??' : c === 52 ? 'Joker' : (r => (r === 'T' ? '10' : r))(E.cardStr(c)[0]) + SUIT_SYM[E.cardStr(c)[1]];
const signed$ = n => (n >= 0 ? '+$' : '-$') + Math.abs(money(n)).toLocaleString('en-US');

// What a player may still take in gifts today: a number once they've prestiged, null for no limit (the player's own game keeps count)
const giftRoom = v => v == null || !isFinite(+v) ? null : Math.max(0, money(+v));
// May this player sit down here? The game has to be open at their level, and their cash and chips together (m.worth, reported like the
// level until accounts exist) have to reach what the stage needs. Checked when you sit down and never again: at the table you can play
// to your last chip, and nothing ever moves you to another stage.
function seatErr(c, game, variant, stage, m) {
  const lk = E.lockOf(c.lvl, game, variant, c.keys); if (lk) return `That game opens at level ${lk.level}.`;
  const S = E.stageAt(stage), worth = Math.max(+m.worth || 0, +m.buyIn || 0);
  return E.canSit(stage, worth, c.perks) ? null : `Stage ${S.n} needs $${E.stageNeed(stage, c.perks).toLocaleString('en-US')} in cash and chips to sit down.`;
}

class Table {
  constructor(opts, clock) {
    this.id = opts.id; this.code = opts.code; this.game = GAMES.includes(opts.game) ? opts.game : 'bj';
    this.name = cleanText(opts.name).slice(0, 32) || GAME_NAME[this.game];
    this.isPublic = !!opts.isPublic; this.solo = !!opts.solo; this.clock = clock;
    this.limitIdx = Math.max(0, Math.min(LIMITS[this.game].length - 1, opts.limitIdx ?? 0));
    const [min, max] = LIMITS[this.game][this.limitIdx];
    this.rules = Object.assign(cleanRules(this.game, opts.rules), { min, max });
    this.g = ({ bj: () => new E.Blackjack(this.rules, 0), uth: () => new E.UTHTable(this.rules), rou: () => new E.Roulette(this.rules), bac: () => new E.Baccarat(this.rules), tcp: () => new E.TCPTable(this.rules), craps: () => new E.Craps(this.rules), djw: () => new E.DJWTable(this.rules), hcf: () => new E.HCFTable(this.rules), pgp: () => new E.PGPTable(this.rules), smt: () => new E.SMTTable(this.rules) })[this.game]();
    this.shooter = -1; // craps: the seat holding the dice
    this.rules = Object.assign({}, this.g.r);
    this.players = new Map(); this.seats = Array(SEATS).fill(null);
    this.bets = Array(SEATS).fill(null); this.sides = Array(SEATS).fill(null);
    this.phase = 'idle'; this.deadline = 0; this.timer = null; this.ready = new Set(); this.looks = {};
    this.luck = 0; this.luckP = {}; this.force = null; this.log = []; this.created = clock.now(); // the house's secret controls and the hand log
    this.tm = Object.assign({}, TIMERS, opts.timers || {});
    if (this.solo) Object.assign(this.tm, { betting: 0, insurance: 0, turn: 0, reconnect: 0 });
    this.out = () => {}; this.onLeft = () => {}; this.chat = []; this.seq = 0; this.emptySince = clock.now(); this.rounds = 0;
  }
  // ---------- info ----------
  summary() {
    return { id: this.id, code: this.isPublic ? this.code : undefined, game: this.game, name: this.name, isPublic: this.isPublic,
      min: this.rules.min, max: this.rules.max, variant: this.rules.variant || '', tier: this.limitIdx | 0, seated: this.seats.filter(Boolean).length, seats: SEATS,
      players: [...this.players.values()].map(p => p.name).slice(0, SEATS) };
  }
  inRound() { return !['idle', 'betting'].includes(this.phase); }
  playerView(p) { return { pid: p.pid, name: p.name, avatar: p.avatar, lvl: p.lvl || 1, pr: p.pr || 0, cos: p.cos || E.COS_DEFAULT, chips: money(p.chips), connected: p.connected }; }
  pendingOf(pid) {
    let t = 0;
    this.bets.forEach((b, i) => { if (b && this.seats[i] === pid) t += this.game === 'bj' ? b : LAYOUT_GAMES.includes(this.game) ? Object.values(b).reduce((x, y) => x + y, 0) : this.game === 'tcp' ? (b.ante || 0) * 2 + (b.pp || 0) + (b.six || 0) : SIDE_KINDS[this.game] ? SIDE_KINDS[this.game].reduce((x, k) => x + (b[k] || 0), (b.ante || 0) * ANTE_X[this.game]) : b.ante * 2 + (b.trips || 0); });
    this.sides.forEach((sd, i) => { if (sd && this.seats[i] === pid) for (const k in sd) t += sd[k]; });
    return t;
  }
  hidden(ev, pid) { // remove what this player may not see
    if (ev.t === 'showdown' && ev.folded && this.seats[ev.seat] !== pid) return Object.assign({}, ev, { hole: null, best: null });
    if ((this.game === 'hcf' || this.game === 'pgp') && (ev.t === 'turn' ? this.seats[ev.seat] !== pid : ev.t === 'phase' && ev.turn && ev.turn.pid !== pid)) return ev.t === 'turn' ? Object.assign({}, ev, { acts: {} }) : Object.assign({}, ev, { turn: Object.assign({}, ev.turn, { acts: {} }) }); // how high they may raise would give their flush away, and the sets a Pai Gow hand allows would give away the hand
    if (ev.t !== 'card') return ev;
    if (this.game === 'bj' && ev.spot === -1 && ev.down) return Object.assign({}, ev, { card: null });
    if (this.game === 'uth' || this.game === 'tcp' || this.game === 'djw' || this.game === 'hcf' || this.game === 'pgp') {
      if (ev.to === 'dealer') return Object.assign({}, ev, { card: null });
      if (ev.to === 'seat' && this.seats[ev.seat] !== pid) return Object.assign({}, ev, { card: null });
    }
    return ev;
  }
  broadcast(evs) {
    this.seq++;
    for (const p of this.players.values()) if (p.connected) this.out({ t: 'ev', seq: this.seq, at: this.clock.now(), evs: evs.map(e => this.hidden(e, p.pid)) }, p.pid);
  }
  phaseEv(extra) { return Object.assign({ t: 'phase', phase: this.phase, deadline: this.deadline, now: this.clock.now(), ready: [...this.ready] }, extra || {}); }
  snapshot(pid) {
    const s = {
      table: Object.assign(this.summary(), { code: this.code, rules: this.rules, solo: this.solo, timers: this.tm }),
      you: pid, players: [...this.players.values()].map(p => this.playerView(p)), seats: this.seats.slice(),
      bets: this.bets.slice(), sides: this.sides.slice(), looks: this.looks, phase: this.phase, deadline: this.deadline, now: this.clock.now(), chat: this.chat.slice(-30), round: null, turn: this.turnFor(pid), shoe: this.shoeInfo(), fresh: !!(this.g.freshShoe), history: this.g.history ? this.g.history.slice(this.game === 'bac' ? -120 : -40) : undefined,
    };
    if (this.game === 'craps') s.craps = this.crapsState();
    if (this.inRound()) {
      const g = this.g;
      if (this.game === 'tcp' || SIDE_KINDS[this.game]) {
        const show = g.state === 'showdown' || g.state === 'betting', open = this.game === 'smt'; // Summit Stud and the Pai Gow dealer have nothing to hide
        s.round = { stage: g.state, dealer: show || open || this.game === 'pgp' ? g.dealer.slice() : g.dealer.map(() => null), ds: this.game === 'pgp' && g.ds ? g.view(g.ds) : undefined, push: this.game === 'pgp' ? g.push : undefined, road: open ? g.road : undefined, camp: open ? g.camp : undefined,
          seats: (g.seats || []).map(st => st && { pid: st.pid, ante: st.ante, play: st.play, pp: st.pp, six: st.six, blind: st.blind, trips: st.trips, bad: st.bad, flush: st.flush, sf: st.sf, ace: st.ace, fort: st.fort, set: st.set && (show || st.pid === pid) ? st.set.i : undefined, isSet: st.set ? true : undefined, mtn: st.mtn, val: st.val, up: st.up, out: st.out, dir: st.dir, roads: st.roads, folded: st.folded, decided: st.decided, hole: (show || open || st.pid === pid) ? st.hole.slice() : st.hole.map(() => null) }) };
      } else if (this.game === 'bj') {
        const showHole = !['insurance', 'playing'].includes(g.state);
        s.round = { dealer: g.dealer.map((c, i) => (i === 1 && !showHole) ? null : c),
          spots: (g.spots || []).map(sp => sp && { pid: sp.pid, ins: sp.ins, hands: sp.hands.map(h => ({ cards: h.cards.slice(), bet: h.bet, doubled: h.doubled, result: h.result })) }),
          insurance: this.phase === 'insurance' ? { decided: [...(this.insDecided || [])] } : null };
      } else {
        const show = g.state === 'showdown' || g.state === 'betting';
        s.round = { stage: g.state, board: g.board.slice(), dealer: show ? g.dealer.slice() : g.dealer.map(() => null),
          seats: (g.seats || []).map(st => st && { pid: st.pid, ante: st.ante, blind: st.blind, play: st.play, trips: st.trips, folded: st.folded, decided: st.decided, mult: st.mult,
            hole: (show || st.pid === pid) ? st.hole.slice() : st.hole.map(() => null) }) };
      }
    }
    return s;
  }
  turnFor(pid) { const t = this.turnInfo(); return t && (this.game === 'hcf' || this.game === 'pgp') && t.pid !== pid ? Object.assign({}, t, { acts: {} }) : t; }
  turnInfo() {
    if (this.phase !== 'turn') return null;
    const g = this.g;
    if (this.game === 'bj') return g.cur ? { seat: g.cur.s, hand: g.cur.h, pid: g.ownerOf(g.cur.s), acts: g.actions() } : null;
    return g.cur >= 0 ? { seat: g.cur, stage: g.state, pid: g.seats[g.cur].pid, acts: g.actions() } : null;
  }
  // ---------- timers ----------
  setTimer(ms, fn) { this.clearTimer(); if (ms > 0) { this.deadline = this.clock.now() + ms; this.timer = this.clock.set(() => { this.timer = null; fn(); }, ms); } else this.deadline = 0; }
  clearTimer() { if (this.timer) this.clock.clear(this.timer); this.timer = null; this.deadline = 0; }
  // ---------- players ----------
  join(info, buyIn) {
    const pid = info.pid; const ex = this.players.get(pid);
    if (ex) { ex.connected = true; ex.leaving = false; ex.discoAt = 0; this.broadcast([{ t: 'player', p: this.playerView(ex) }]); return { ok: true, snap: this.snapshot(pid) }; }
    buyIn = money(+buyIn || 0);
    if (!(buyIn >= 0) || buyIn > MAX_MONEY) return { err: 'Bad buy-in amount.' }; // you may sit with no chips and buy in at the table
    const free = this.freeSeat(); if (free < 0) return { err: 'That table is full.' };
    const p = { pid, name: cleanName(info.name), avatar: cleanAvatar(info.avatar), lvl: cleanLvl(info.lvl), pr: cleanPr(info.pr), cos: E.cleanCos(info.cos, cleanLvl(info.lvl), cleanPr(info.pr), info.gift), xv: info.xv | 0, chips: buyIn, connected: true, leaving: false, discoAt: 0 };
    if (E.maxMul(info.perks) > 1) (this.g.hl || (this.g.hl = {}))[pid] = E.maxMul(info.perks); // the perk High Limit: this player's own table limits are doubled
    p.gr = giftRoom(info.gr);
    this.players.set(pid, p); this.seats[free] = pid; this.emptySince = 0;
    this.broadcast([{ t: 'player', p: this.playerView(p) }, { t: 'seat', seat: free, pid }]);
    return { ok: true, snap: this.snapshot(pid) };
  }
  limits(pid) { return E.limR(this.g, pid); } // the table's rules with this player's own maximum
  freeSeat() { const order = [2, 1, 3, 0, 4]; for (const i of order) if (!this.seats[i]) return i; return -1; }
  leave(pid) {
    const p = this.players.get(pid); if (!p) return;
    if (this.inRound() && this.inThisRound(pid)) { p.leaving = true; this.autoPlay(); return; }
    this.finishLeave(pid);
  }
  inThisRound(pid) {
    const g = this.g;
    if (this.game === 'bj') return (g.order || []).some(s => g.spots[s].pid === pid);
    if (LAYOUT_GAMES.includes(this.game)) return false;
    return (g.order || []).some(i => g.seats[i].pid === pid);
  }
  finishLeave(pid) {
    const p = this.players.get(pid); if (!p) return;
    const evs = [];
    if (this.game === 'craps') {
      const back = this.g.leave(pid); if (back) p.chips = money(p.chips + back);
      if (this.seats[this.shooter] === pid) evs.push(...this.passDice(true)); // the dice move on; this seat is cleared just below
    }
    this.seats.forEach((s, i) => { if (s === pid) { this.seats[i] = null; this.bets[i] = null; this.sides[i] = null; evs.push({ t: 'seat', seat: i, pid: null }); } });
    this.players.delete(pid); this.ready.delete(pid); delete this.looks[pid];
    if (this.g.hl) delete this.g.hl[pid];
    if (this.g.banks) delete this.g.banks[pid]; // a later re-join starts a fresh ledger entry
    if (this.g.bankStart) delete this.g.bankStart[pid];
    if (this.game === 'craps') evs.push({ t: 'layout', craps: this.crapsState() }); // the point may be off now: everyone's puck and layout follow
    evs.push({ t: 'gone', pid });
    this.onLeft(pid, money(p.chips));
    this.broadcast(evs);
    if (!this.players.size) this.emptySince = this.clock.now();
    if (this.phase === 'betting' && !this.anyPending()) { this.phase = 'idle'; this.clearTimer(); this.ready.clear(); this.broadcast([this.phaseEv()]); }
    this.checkAllReady();
  }
  disconnect(pid) {
    const p = this.players.get(pid); if (!p) return;
    p.connected = false; p.discoAt = this.clock.now();
    this.broadcast([{ t: 'player', p: this.playerView(p) }]);
    if (this.solo) { this.leave(pid); return; }
    this.checkAllReady(); // a player who drops out doesn't hold up the others
    this.clock.set(() => { const q = this.players.get(pid); if (q && !q.connected && this.clock.now() - q.discoAt >= this.tm.reconnect - 5) this.leave(pid); }, this.tm.reconnect);
  }
  // ---------- actions ----------
  action(pid, m) {
    const p = this.players.get(pid); if (!p) return 'You are not at this table.';
    // Every action can carry the player's chip colors so everyone sees the same chips on the felt.
    if (m.look !== undefined && !this.solo) { const lk = cleanLook(m.look), was = JSON.stringify(this.looks[pid] || {}); if (JSON.stringify(lk) !== was) { this.looks[pid] = lk; this.broadcast([{ t: 'look', pid, look: lk }]); } }
    if (m.a === 'look') return null;
    if (m.a === 'peel') { p.peel = m.on === true; return null; } // peels their own cards (peel.js): the clock allows for it
    switch (m.a) {
      case 'sit': return this.sit(pid, m.seat | 0);
      case 'stand': return this.stand(pid, m.seat | 0);
      case 'bet': return this.bet(pid, m);
      case 'clear': return this.clearBets(pid);
      case 'unbet': return this.unbet(pid, m);
      case 'deal': return this.markReady(pid); // Ready (with bets), Sit out (without), or the shooter's Roll
      case 'take': return this.takeDown(pid, m);
      case 'ins': return this.decideIns(pid, !!m.take);
      case 'play': return this.play(pid, String(m.act || ''), cleanChips(m.chips));
      case 'gift': { // hand chips to another player at the table: to spot them a bet, or just to be generous
        const to = this.players.get(m.to), amt = money(+m.amount || 0);
        if (!to || m.to === pid || !this.seats.includes(m.to) || !this.seats.includes(pid)) return 'You can only give chips to another player at this table.';
        if (!(amt > 0) || amt > MAX_MONEY) return 'Bad amount.';
        if (to.gr != null && amt > to.gr + 1e-9) return to.gr > 0 ? `${to.name} can take $${to.gr.toLocaleString('en-US')} more in gifts today.` : `${to.name} can’t take any more gifts today.`; // after a prestige: a day's limit, so nobody parks their money with a friend
        const g = this.g, live = q => this.inRound() && g.banks && q in g.banks;
        const spare = live(pid) ? g.banks[pid] : money(p.chips - this.pendingOf(pid));
        if (amt > spare + 1e-9) return `You only have ${spare > 0 ? '$' + spare : 'no chips'} to spare right now.`;
        for (const [q, d] of [[pid, -amt], [m.to, amt]]) { const pl = this.players.get(q); pl.chips = money(pl.chips + d); if (live(q)) { g.banks[q] = money(g.banks[q] + d); if (g.bankStart && q in g.bankStart) g.bankStart[q] = money(g.bankStart[q] + d); } }
        if (to.gr != null) to.gr = money(to.gr - amt);
        const chips = m.chips && typeof m.chips === 'object' ? Object.fromEntries(Object.entries(m.chips).filter(([d, n]) => +d > 0 && n > 0 && n < 1e6).map(([d, n]) => [d, n | 0])) : null;
        this.broadcast([{ t: 'gift', from: pid, to: m.to, amount: amt, chips }, { t: 'player', p: this.playerView(p) }, { t: 'player', p: this.playerView(to) }]); return null;
      }
      case 'rebuy': {
        const amt = money(+m.amount || 0); if (!(amt > 0) || amt > MAX_MONEY) return 'Bad amount.';
        p.chips = money(p.chips + amt);
        const g = this.g; if (this.inRound() && g.banks && p.pid in g.banks) { g.banks[p.pid] += amt; if (g.bankStart && p.pid in g.bankStart) g.bankStart[p.pid] += amt; }
        const evs = [{ t: 'player', p: this.playerView(p) }];
        // chips bought mid-hand can be used right away: the player whose turn it is gets the moves they can now afford
        if (this.phase === 'turn') evs.push(this.phaseEv({ turn: this.turnInfo(), refresh: true }));
        this.broadcast(evs); return null;
      }
      default: return 'Unknown action.';
    }
  }
  sit(pid, seat) {
    if (seat < 0 || seat >= SEATS || this.seats[seat]) return 'That seat is taken.';
    const mine = this.seats.filter(s => s === pid).length;
    if (LAYOUT_GAMES.includes(this.game) && mine >= 1) return 'You already have a place at this table.';
    if ((this.game === 'uth' || this.game === 'tcp' || SIDE_KINDS[this.game]) && mine >= 1) { // move seats between hands
      if (this.inRound() && this.inThisRound(pid)) return 'Wait for the hand to finish to change seats.';
      const old = this.seats.indexOf(pid); this.seats[old] = null; this.bets[old] = null; this.sides[old] = null;
      this.seats[seat] = pid; this.broadcast([{ t: 'seat', seat: old, pid: null }, { t: 'seat', seat, pid }, { t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }]); return null;
    }
    if (mine >= MAX_BJ_SEATS) return 'You can play up to 3 spots.';
    this.seats[seat] = pid; this.broadcast([{ t: 'seat', seat, pid }]); return null;
  }
  stand(pid, seat) {
    if (this.seats[seat] !== pid) return 'Not your seat.';
    if (this.seats.filter(s => s === pid).length <= 1 && this.game !== 'bj') return null; // one place per player at every game but blackjack
    if (this.inRound() && this.inThisRound(pid) && this.liveSeat(seat)) return 'Wait for the hand to finish.';
    this.seats[seat] = null; this.bets[seat] = null; this.sides[seat] = null; this.broadcast([{ t: 'seat', seat, pid: null }, { t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }]); return null;
  }
  liveSeat(seat) { const g = this.g; return this.game === 'bj' ? !!(g.spots && g.spots[seat]) : !!(g.seats && g.seats[seat]); }
  bet(pid, m) {
    if (this.inRound()) return 'Bets are closed: wait for the next hand.';
    const seat = m.seat | 0, p = this.players.get(pid);
    if (this.seats[seat] !== pid) return 'Sit down at that spot first.';
    const amt = money(+m.amount || 0), lim = this.limits(pid); if (!(amt > 0)) return 'Bad amount.';
    const cost = (this.game === 'uth' && m.kind !== 'trips') || (this.game === 'tcp' && m.kind === 'ante') ? amt * 2 : SIDE_KINDS[this.game] && !SIDE_KINDS[this.game].includes(m.kind) ? amt * ANTE_X[this.game] : amt;
    if (this.pendingOf(pid) + cost > p.chips + 1e-9) return this.game === 'djw' && m.kind === 'ante' ? 'Not enough chips: the Blind matches the Ante, and Play needs twice as much.' : this.game === 'hcf' && m.kind === 'ante' ? 'Not enough chips: keep as much again for the raise.' : this.game === 'tcp' && m.kind === 'ante' ? 'Not enough chips: keep as much again for the Play bet.' : 'Not enough chips at the table.';
    if (this.game === 'bac') {
      const key = String(m.key || ''); if (!this.g.keys().includes(key)) return 'That bet isn’t offered at this table.';
      const b = Object.assign({}, this.bets[seat]); b[key] = money((b[key] || 0) + amt);
      const e = this.g.betError(b, true, pid); if (e) return e;
      this.bets[seat] = b;
    } else if (this.game === 'craps') {
      const key = String(m.key || ''), L = Object.assign({}, this.g.layOf(pid)), b = Object.assign({}, this.bets[seat]);
      for (const k in b) L[k] = money((L[k] || 0) + b[k]);
      const e = this.g.betError(pid, key, money((L[key] || 0) + amt), L, true); if (e) return e;
      b[key] = money((b[key] || 0) + amt); this.bets[seat] = b;
    } else if (this.game === 'tcp') {
      const k = ['ante', 'pp', 'six'].includes(m.kind) ? m.kind : 'ante', b = Object.assign({ pid, ante: 0, pp: 0, six: 0 }, this.bets[seat]);
      b[k] = money(b[k] + amt);
      if (k === 'six' && !this.g.sides().includes('six')) return 'The 6 Card Bonus isn’t offered here.';
      if (k === 'pp' && !this.g.sides().includes('pp')) return 'Pair Plus isn’t offered here.';
      if (b[k] > (k === 'six' ? E.SIX_MAX : lim.max)) return k === 'six' ? `The 6 Card Bonus is limited to $${E.SIX_MAX}.` : `Table maximum is $${lim.max.toLocaleString()}.`;
      if (k === 'six' && !b.ante) return 'Put down an Ante first: the 6 Card Bonus needs one.';
      this.bets[seat] = b;
    } else if (SIDE_KINDS[this.game]) {
      const SK = SIDE_KINDS[this.game], k = SK.includes(m.kind) ? m.kind : 'ante', b = Object.assign({ pid, ante: 0 }, Object.fromEntries(SK.map(q => [q, 0])), this.bets[seat]), cap = k === 'ante' ? lim.max : E.sideRef(lim); b[k] = money(b[k] + amt);
      if (b[k] > cap) return `The limit is $${cap.toLocaleString()}.`; if (k !== 'ante' && !b.ante) return ANTE_X[this.game] > 1 ? 'Put down an Ante first.' : 'Place your main bet first.'; this.bets[seat] = b;
    } else if (this.game === 'rou') {
      const key = String(m.key || ''), c = E.ROU.cover(key); if (!c) return 'Unknown bet.';
      const b = Object.assign({}, this.bets[seat]), nb = money((b[key] || 0) + amt);
      const cap = E.ROU.outside(key) ? lim.max : E.ROU.straightMax(lim) * c.length;
      if (nb > cap + 1e-9) return `${E.ROU.name(key)}: the limit is $${cap.toLocaleString()}.`;
      b[key] = nb; this.bets[seat] = b;
    } else if (this.game === 'bj' && m.kind && m.kind !== 'main') { // a side bet: Push 22, Match-Up, Match-Down, TriLux, Super 3
      const sd = Object.assign({}, this.sides[seat]), nb = money((sd[m.kind] || 0) + amt);
      const err = this.g.sideError(m.kind, nb, this.bets[seat] || 0, sd); if (err) return err;
      sd[m.kind] = nb; this.sides[seat] = sd;
    } else if (this.game === 'bj') {
      const nb = money((this.bets[seat] || 0) + amt); if (nb > lim.max) return `Table maximum is $${lim.max.toLocaleString()}.`;
      this.bets[seat] = nb;
    } else {
      const b = this.bets[seat] || { pid, ante: 0, trips: 0 }; const k = m.kind === 'trips' ? 'trips' : 'ante';
      if (b[k] + amt > lim.max) return `Table maximum is $${lim.max.toLocaleString()}.`;
      b[k] = money(b[k] + amt); this.bets[seat] = b;
    }
    const was = this.ready.delete(pid); // changing your bets means you're not ready any more
    const evs = [{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice(), by: pid, seat, kind: m.kind || 'ante', key: m.key, amount: amt }];
    if (this.phase === 'idle') this.phase = 'betting';
    if (this.phase === 'betting') evs.push(this.phaseEv());
    this.broadcast(evs); void was; return null;
  }
  unbet(pid, m) { // layout games: take one bet back off the layout before the spin, deal or roll
    if (this.inRound()) return 'No more bets.';
    const seat = m.seat | 0; if (!LAYOUT_GAMES.includes(this.game) || this.seats[seat] !== pid || !this.bets[seat]) return null;
    const b = Object.assign({}, this.bets[seat]), key = String(m.key || ''), amt = money(+m.amount || 0);
    if (!(key in b)) return null; b[key] = money(b[key] - (amt > 0 ? amt : b[key])); if (!(b[key] > 0)) delete b[key];
    this.bets[seat] = Object.keys(b).length ? b : null;
    this.ready.delete(pid);
    const evs = [{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice(), by: pid, seat, removed: key }];
    if (this.phase === 'betting' && !this.anyPending()) { this.phase = 'idle'; this.clearTimer(); this.ready.clear(); }
    evs.push(this.phaseEv());
    this.broadcast(evs); return null;
  }
  clearBets(pid) {
    if (this.inRound()) return 'The hand is under way.';
    this.bets.forEach((b, i) => { if (this.seats[i] === pid) { this.bets[i] = null; this.sides[i] = null; } });
    this.ready.delete(pid);
    const evs = [{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice(), by: pid, cleared: true }];
    if (this.phase === 'betting' && !this.anyPending()) { this.phase = 'idle'; this.clearTimer(); this.ready.clear(); }
    evs.push(this.phaseEv());
    this.broadcast(evs); return null;
  }
  // ---------- craps ----------
  crapsState() {
    const g = this.g, lay = {}; for (const pid in g.lay) { const i = this.seats.indexOf(pid); if (i >= 0) lay[i] = Object.assign({}, g.lay[pid]); }
    return { lay, point: g.point, made: g.made.slice(), bonusHit: g.bonusHit.slice(), fireOpen: g.fireOpen, bonusFresh: g.bonusFresh, shooter: this.shooterSeat(), rolls: g.rolls, shooterRolls: g.shooterRolls };
  }
  shooterSeat() { if (this.shooter < 0 || !this.seats[this.shooter]) { const i = this.seats.findIndex(Boolean); this.shooter = i; } return this.shooter; }
  // the dice move on to the next player round the table
  passDice(left) {
    const from = this.shooter < 0 ? -1 : this.shooter, evs = [];
    if (left && this.g.made) { // the shooter walked away mid-roll: Fire Bets are settled as they stand
      this.g.endShooter(evs, (pid, k, profit, stays, result) => { const L = this.g.layOf(pid), stake = L[k] || 0, ret = result === 'win' ? stake + E.halfDown(profit) : 0; delete L[k]; const q = this.players.get(pid); if (q) q.chips = money(q.chips + ret); evs.push({ t: 'settle', pid, seat: this.seats.indexOf(pid), key: k, stake, ret, result }); });
      if (this.g.point != null) { this.g.point = null; evs.push({ t: 'point', point: null }); }
    }
    for (let k = 1; k <= SEATS; k++) { const i = (from + k + SEATS) % SEATS; if (this.seats[i] && (!left || i !== from)) { this.shooter = i; break; } }
    evs.push({ t: 'shooter', seat: this.shooter, pid: this.seats[this.shooter] || null });
    return evs;
  }
  anyPending() { return this.bets.some(Boolean) || this.sides.some(Boolean); }
  // Nothing is dealt (or rolled) until every seated player has said they're ready: Ready with bets, Sit out without.
  // Once the first player is ready (at craps, the shooter), the others get tm.betting to finish; anyone still not ready
  // then sits that hand out and gets their bets back. Solo tables have no timer.
  markReady(pid) {
    if (this.inRound()) return this.game === 'craps' ? 'The dice are already rolling.' : 'The hand is under way.';
    if (!this.seats.includes(pid)) return 'Sit down first.';
    if (!this.anyPending() && !(this.game === 'craps' && this.g.anyBets())) return 'Place a bet first.';
    if (this.phase === 'idle') this.phase = 'betting';
    this.ready.add(pid);
    const starts = this.game !== 'craps' || this.seats[this.shooterSeat()] === pid;
    if (starts && !this.timer && this.tm.betting) this.setTimer(this.tm.betting, () => this.startRound(true));
    this.broadcast([this.phaseEv()]);
    return this.checkAllReady();
  }
  waitingFor() { // seated, connected players who haven't said ready yet
    return [...new Set(this.seats.filter(Boolean))].filter(pid => { const p = this.players.get(pid); return p && p.connected && !p.leaving && !this.ready.has(pid); });
  }
  takeDown(pid, m) {
    if (this.game !== 'craps') return null; if (this.inRound()) return 'Wait for the roll to finish.';
    const key = String(m.key || ''); if (!this.g.removable(key)) return `${E.crapsName(key)} is a contract bet: it stays until it’s decided.`;
    const back = money(this.g.takeDown(pid, key, money(+m.amount || 0))); if (!back) return null;
    const p = this.players.get(pid); p.chips = money(p.chips + back);
    this.broadcast([{ t: 'layout', craps: this.crapsState(), by: pid, key, back }, { t: 'player', p: this.playerView(p) }]); return null;
  }
  checkAllReady() {
    if (this.phase !== 'betting' || !this.ready.size) return null;
    if (!this.anyPending() && !(this.game === 'craps' && this.g.anyBets())) return null;
    if (this.waitingFor().length) return null;
    if (this.game === 'craps') { const sp = this.seats[this.shooterSeat()], p = sp && this.players.get(sp); if (p && p.connected && !this.ready.has(sp)) return null; }
    this.startRound(); return null;
  }
  // ---------- the round ----------
  startRound(timedOut) {
    this.clearTimer();
    if (this.phase !== 'betting') { this.ready.clear(); return; }
    if (timedOut) { // the wait ran out: players who weren't ready sit this one out, and their bets go back to them
      const late = new Set(); this.seats.forEach((pid, i) => { if (pid && !this.ready.has(pid) && (this.bets[i] || this.sides[i])) { this.bets[i] = null; this.sides[i] = null; late.add(pid); } });
      if (late.size) this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice(), returned: true }, this.phaseEv({ note: `${[...late].map(id => (this.players.get(id) || {}).name || 'A player').join(' and ')} wasn’t ready in time: sitting out this hand, bets handed back.` })]);
    }
    this.ready.clear();
    const g = this.g;
    g.banks = {}; // fresh ledger each hand: only players seated now take part
    for (const p of this.players.values()) g.banks[p.pid] = p.chips;
    let evs;
    try {
      if (this.game === 'bj') {
        const bets = this.bets.map((b, i) => (b && this.seats[i] && b >= this.rules.min) ? b : 0);
        const owners = this.seats.map(s => s || '');
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.bets = Array(SEATS).fill(null); this.sides = Array(SEATS).fill(null); this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }, this.phaseEv({ note: `Minimum bet is $${this.rules.min}.` })]); return; }
        const sides = this.sides.map((sd, i) => bets[i] && sd ? Object.assign({}, sd) : null);
        evs = this.deal(x => x.start(bets, owners, sides));
      } else if (this.game === 'craps') {
        this.layBefore = this.layTotals(); this.rollShooter = this.shooterSeat(); this.rollShooterRolls = this.g.shooterRolls || 0;
        const bets = this.returnBadBets(this.bets.map((b, i) => (b && this.seats[i]) ? { pid: this.seats[i], spots: Object.assign({}, b) } : null));
        if (!bets.some(Boolean) && !g.anyBets()) { this.phase = 'idle'; this.broadcast([this.phaseEv()]); return; }
        const seatOf = {}; this.seats.forEach((p, i) => { if (p) seatOf[p] = i; });
        evs = this.deal(x => x.start(bets, this.forceDice, seatOf)); this.forceDice = undefined;
        if (evs.some(e => e.t === 'shooterDone')) evs.push(...this.passDice(false));
        evs.push({ t: 'layout', craps: this.crapsState() });
      } else if (this.game === 'bac') {
        const bets = this.returnBadBets(this.bets.map((b, i) => (b && this.seats[i]) ? { pid: this.seats[i], spots: Object.assign({}, b) } : null));
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.broadcast([this.phaseEv()]); return; }
        evs = this.deal(x => x.start(bets, this.forceCards)); this.forceCards = undefined;
      } else if (this.game === 'tcp') {
        const bets = this.bets.map((b, i) => (b && this.seats[i] && ((b.ante || 0) >= this.rules.min || (!b.ante && (b.pp || 0) >= this.rules.min))) ? { pid: this.seats[i], ante: b.ante || 0, pp: b.pp || 0, six: b.six || 0 } : null);
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.bets = Array(SEATS).fill(null); this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }, this.phaseEv({ note: `Minimum Ante is $${this.rules.min}.` })]); return; }
        evs = this.deal(x => x.start(bets, this.forceCards)); this.forceCards = undefined;
      } else if (SIDE_KINDS[this.game]) {
        const SK = SIDE_KINDS[this.game], bets = this.bets.map((b, i) => (b && this.seats[i] && (b.ante || 0) >= this.rules.min) ? Object.assign({ pid: this.seats[i], ante: b.ante }, Object.fromEntries(SK.map(q => [q, b[q] || 0]))) : null);
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.bets = Array(SEATS).fill(null); this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }, this.phaseEv({ note: `Minimum Ante is $${this.rules.min}.` })]); return; }
        evs = this.deal(x => x.start(bets, this.forceCards)); this.forceCards = undefined;
      } else if (this.game === 'rou') {
        const bets = this.returnBadBets(this.bets.map((b, i) => (b && this.seats[i]) ? { pid: this.seats[i], spots: Object.assign({}, b) } : null));
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.broadcast([this.phaseEv()]); return; }
        evs = this.deal(x => x.start(bets, this.forcePocket)); this.forcePocket = undefined;
      } else {
        const bets = this.bets.map((b, i) => (b && this.seats[i] && b.ante >= this.rules.min) ? { pid: this.seats[i], ante: b.ante, trips: b.trips || 0 } : null);
        if (!bets.some(Boolean)) { this.phase = 'idle'; this.bets = Array(SEATS).fill(null); this.sides = Array(SEATS).fill(null); this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }, this.phaseEv({ note: `Minimum Ante is $${this.rules.min}.` })]); return; }
        evs = this.deal(x => x.start(bets));
      }
    } catch (e) { this.phase = 'idle'; this.bets = Array(SEATS).fill(null); this.sides = Array(SEATS).fill(null); this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice() }, this.phaseEv({ note: e.message })]); return; }
    this.rounds++; this.phase = 'dealing'; this.roundEvs = evs.slice();
    this.lastBets = this.bets.slice(); this.lastSides = this.sides.slice();
    this.bets = Array(SEATS).fill(null); this.sides = Array(SEATS).fill(null);
    for (const p of this.players.values()) p.chips = money(g.banks[p.pid]);
    this.flow([{ t: 'round', n: this.rounds, chips: this.chipMap(), bets: this.lastBets.slice(), sides: this.lastSides.slice(), seats: this.seats.slice() }].concat(evs));
  }
  // One player's bets that break a table rule (a minimum, a limit) go back to them; everyone else's bets still play,
  // so nobody can hold up the game.
  returnBadBets(bets) {
    const notes = [];
    bets.forEach((b, i) => { if (!b) return; const e = this.g.validate(bets.map((x, j) => j === i ? x : null)); if (e && e !== 'Place a bet first.') { notes.push(`${(this.players.get(b.pid) || {}).name || 'A player'}: ${e} Those chips were handed back.`); bets[i] = null; this.bets[i] = null; } });
    if (notes.length) this.broadcast([{ t: 'bets', bets: this.bets.slice(), sides: this.sides.slice(), returned: true }, this.phaseEv({ note: notes.join(' ') })]);
    return bets;
  }
  chipMap() { const m = {}; for (const p of this.players.values()) m[p.pid] = money(p.chips); return m; }
  shoeInfo() { const sh = this.g.shoe; return sh ? { rem: sh.remaining, size: sh.size, cut: sh.cut, pos: sh.pos, out: sh.needsShuffle } : null; }
  flow(evs) {
    const g = this.g; if (this.roundEvs && this.roundEvs !== evs) this.roundEvs.push(...evs);
    for (const p of this.players.values()) if (p.pid in g.banks) p.chips = money(g.banks[p.pid]);
    const done = g.state === 'betting';
    if (done) {
      this.clearTimer(); this.phase = 'idle'; const xp = this.xpAwards(), ach = this.achEvent(); this.logRound();
      evs.push({ t: 'chips', chips: this.chipMap(), shoe: this.shoeInfo() }, this.phaseEv()); if (xp) evs.push(xp); if (ach) evs.push(ach);
      this.broadcast(evs);
      for (const p of [...this.players.values()]) if (p.leaving) this.finishLeave(p.pid);
      return;
    }
    const wait = animMs(evs);
    if (this.game === 'bj' && g.state === 'insurance') {
      this.phase = 'insurance'; this.insTake = {}; this.insDecided = new Set();
      if (this.tm.insurance) this.setTimer(wait + this.tm.insurance, () => this.resolveIns()); else this.deadline = 0;
      evs.push(this.phaseEv({ spots: g.order.slice() }));
      this.broadcast(evs); this.autoPlay(); return;
    }
    this.phase = 'turn';
    const ti = this.turnInfo();
    const slow = ti && (this.players.get(ti.pid) || {}).peel ? 1.75 : 1; // someone peeling their own cards needs a little longer
    if (this.tm.turn) this.setTimer(wait + this.tm.turn * slow, () => this.timeoutTurn()); else this.deadline = 0;
    evs.push(this.phaseEv({ turn: ti }));
    this.broadcast(evs);
    this.autoPlay();
  }
  autoPlay() { // players who left or are leaving act automatically and instantly
    if (this.phase === 'insurance') {
      for (const pid of this.insOwners()) { const p = this.players.get(pid); if (!p || p.leaving) this.insDecided.add(pid); }
      if (this.insOwners().every(pid => this.insDecided.has(pid))) this.resolveIns();
      return;
    }
    if (this.phase !== 'turn') return;
    const ti = this.turnInfo(); if (!ti) return;
    const p = this.players.get(ti.pid);
    if (!p || p.leaving) this.timeoutTurn();
  }
  insOwners() { const g = this.g; return [...new Set(g.order.map(s => g.spots[s].pid))]; }
  decideIns(pid, take) {
    if (this.phase !== 'insurance') return 'Insurance is not on offer.';
    if (!this.insOwners().includes(pid) || this.insDecided.has(pid)) return null;
    this.insDecided.add(pid);
    if (take) this.g.order.forEach(s => { if (this.g.spots[s].pid === pid) this.insTake[s] = true; });
    this.broadcast([{ t: 'insDecided', pid }]);
    if (this.insOwners().every(p => this.insDecided.has(p))) this.resolveIns();
    return null;
  }
  resolveIns() {
    if (this.phase !== 'insurance') return;
    this.clearTimer(); this.phase = 'dealing';
    this.flow(this.g.insurance(this.insTake || {}));
  }
  play(pid, act, chips) {
    if (this.phase !== 'turn') return 'Not your turn.';
    const ti = this.turnInfo(); if (!ti || ti.pid !== pid) return 'Not your turn.';
    if (!ti.acts[act]) return 'That move is not allowed here.';
    this.clearTimer();
    const evs = this.g.act(act);
    // the chips the player pushed out for a double, split or Play bet, so the others see the same colors
    if (chips) { const e = evs.find(x => ['double', 'split', 'play', 'raise'].includes(x.t) && !x.free && x.amount === chipSum(chips)); if (e) e.comp = chips; }
    this.flow(evs);
    return null;
  }
  // ---------- secret luck and forced results ----------
  luckOf(pid) { return this.luckP[pid] != null ? this.luckP[pid] : this.luck; }
  worth(g, pid) { let w = (g.banks && g.banks[pid]) || 0; if (this.game === 'craps' && g.layOf) { const L = g.layOf(pid); for (const k in L) w += L[k]; } return w; }
  // Deal a round, maybe after trying it out in private (see the note at the top).
  deal(fn) {
    if (this.stack) return this.dealStacked(fn);
    const f = this.force, lucky = this.luck || Object.values(this.luckP).some(Boolean);
    if (!f && !lucky) return fn(this.g);
    const real = this.g, keep = E.getRng(), pids = Object.keys(real.banks || {}), tries = f ? 400 : 12;
    for (let t = 0; t < tries; t++) {
      const seed = keep(2147483647) ^ (t * 7919), sim = deepClone(real), before = {}; for (const p of pids) before[p] = this.worth(sim, p);
      let ok = true;
      try { E.setRng(seeded(seed)); const evs = fn(sim); this.playOut(sim, evs); } catch (e) { ok = null; } finally { E.setRng(keep); }
      if (ok === null) break; // the try-out failed: deal normally
      const net = {}; for (const p of pids) net[p] = money(this.worth(sim, p) - before[p]);
      if (f) ok = this.forceMet(f, sim, net);
      else for (const p of pids) { const L = this.luckOf(p); if (!L || !net[p]) continue; if ((L > 0 && net[p] < 0) || (L < 0 && net[p] > 0)) if (keep(1000) < Math.abs(L) * 10) { ok = false; break; } }
      if (ok) { if (f) this.force = null; E.setRng(seeded(seed)); try { return fn(real); } finally { E.setRng(keep); } }
      if (real.shoe && Array.isArray(real.shoe.cards)) { const c = real.shoe.cards; for (let i = c.length - 1; i > real.shoe.pos; i--) { const j = real.shoe.pos + keep(i - real.shoe.pos + 1); [c[i], c[j]] = [c[j], c[i]]; } }
    }
    if (f && --f.left <= 0) this.force = null; // gave up this round; a forced result is tried for a few rounds
    return fn(real);
  }
  // The dev panel can lay out the next round card by card: { pid, mine, dealer, board, next } (null = any card). The round is played out on a
  // copy first, only to learn which card of the deck goes where; then the wanted cards are swapped into those places before the real deal.
  dealStacked(fn) {
    const S = this.stack, real = this.g, keep = E.getRng(), seed = keep(2147483647), src = g => g.shoe && Array.isArray(g.shoe.cards) ? g.shoe : g, drawn = [], want = []; this.stack = null;
    try {
      const sim = deepClone(real), D = src(sim), draw = D.draw; if (typeof draw !== 'function') return fn(real); D.draw = function () { const c = draw.call(this); drawn.push(c); return c; };
      E.setRng(seeded(seed)); const evs = fn(sim), first = drawn.length, n0 = evs.length; this.playOut(sim, evs); const seat = this.seats.indexOf(S.pid), at = { mine: [], dealer: [], board: [] }; let k = 0;
      evs.forEach((e, i) => { if (e.t === 'burn') { k += 1 + (e.n | 0); return; } if (e.card == null || !['card', 'mtn'].includes(e.t)) return; while (k < drawn.length && drawn[k] !== e.card) k++; if (k >= drawn.length) return;
        const to = e.t === 'mtn' || e.to === 'board' ? 'board' : e.to === 'dealer' || e.spot === -1 || e.to === 'banker' ? 'dealer' : e.to === 'player' || (e.to === 'seat' && e.seat === seat) || (e.to == null && e.spot === seat) ? 'mine' : null; if (to && (i < n0 || to === 'board')) at[to].push(k); k++; });
      for (const w of ['mine', 'dealer', 'board']) (S[w] || []).forEach((c, i) => { if (c != null && at[w][i] != null) want.push([at[w][i], c]); }); (S.next || []).forEach((c, i) => { if (c != null) want.push([first + i, c]); });
    } catch (e) { want.length = 0; } finally { E.setRng(keep); }
    const D = src(real), own = Object.prototype.hasOwnProperty.call(D, 'draw'), draw = D.draw; D.draw = function () { // the first card is about to come: put the wanted ones in place
      if (own) D.draw = draw; else delete D.draw; const a = Array.isArray(this.cards) ? this.cards : this.deck, b = this.pos, fixed = new Set(); for (const [k, c] of want) { const to = b + k; if (to >= a.length) continue; let j = a[to] === c ? to : -1; for (let i = a.length - 1; i >= b && j < 0; i--) if (a[i] === c && !fixed.has(i)) j = i; for (let i = 0; i < b && j < 0; i++) if (a[i] === c) j = i; /* none left in the shoe: one from the discards */ if (j < 0) continue; [a[to], a[j]] = [a[j], a[to]]; fixed.add(to); }
      return this.draw(); };
    this.rigged = true; E.setRng(seeded(seed)); try { return fn(real); } finally { E.setRng(keep); if (!own) delete D.draw; else D.draw = draw; }
  }
  // What is still hidden at this table: the dealer's cards, the next cards, and the board to come (house-banked games only).
  peek() {
    const g = this.g, D = g.shoe && Array.isArray(g.shoe.cards) ? g.shoe : g, a = D.cards || D.deck || [], out = { game: this.game, live: this.inRound(), dealer: this.inRound() ? (g.dealer || []).slice() : [], next: this.inRound() || D.cards ? a.slice(D.pos || 0, (D.pos || 0) + 12) : [], board: [] };
    if (this.inRound() && g.board) try { const sim = deepClone(g); this.playOut(sim, []); out.board = (sim.board || []).slice(); } catch (e) { out.board = g.board.slice(); } return out;
  }
  forceMet(f, g, net) {
    if (f.kind === 'pocket') return !!g.history && g.history[g.history.length - 1] === f.value;
    if (f.kind === 'total') { const h = g.history && g.history[g.history.length - 1]; return !!h && h.t === f.value; }
    const n = f.pid ? net[f.pid] || 0 : Object.values(net).reduce((a, b) => a + b, 0);
    return f.kind === 'win' ? n > 0 : n < 0;
  }
  // Finish a round on a private copy, with the coach playing for everyone.
  playOut(g, evs) {
    for (let i = 0; i < 300 && g.state !== 'betting'; i++) {
      if (this.game === 'bj') { if (g.state === 'insurance') evs.push(...g.insurance({})); else { const L = g.actions(); let a = g.advice(); if (!L[a]) a = L.stand ? 'stand' : 'hit'; evs.push(...g.act(a)); } continue; }
      const acts = g.actions(), adv = g.advice ? g.advice(g.cur) : null; let a = adv && adv.act; if (!a || !acts[a]) a = Object.keys(acts).find(k => acts[k]); if (!a) break; evs.push(...g.act(a));
    }
  }
  // ---------- XP (1.18): a round counts when a player ends it with more money than they started it with ----------
  // Profit = the round's net for that player. At craps a roll counts only the bets it settled: new bets moving from
  // the rack to the layout (and take-downs) are not profit or loss, so the change in their layout is added back.
  xpAwards() {
    const end = (this.roundEvs || []).find(e => e.t === 'end'); if (!end) return null;
    const nets = end.nets || (end.net != null && this.seats.find(Boolean) ? { [this.seats.find(Boolean)]: end.net } : {}), tier = E.tierIdxOf(this.rules.min), awards = {};
    const layNow = this.game === 'craps' ? this.layTotals() : null;
    for (const pid in nets) {
      if (!this.players.has(pid)) continue;
      let profit = +nets[pid] || 0; if (layNow) profit += (layNow[pid] || 0) - ((this.layBefore || {})[pid] || 0);
      profit = money(profit); const xp = xpRule(this.players.get(pid))(profit, tier); if (xp) awards[pid] = { xp, profit };
    }
    return Object.keys(awards).length ? { t: 'xp', id: `${this.id}:${this.rounds}`, game: this.game, tier, awards } : null;
  }
  // Achievement facts (2.0) for everyone at the table, worked out from the engine as the round settles.
  achEvent() {
    const end = (this.roundEvs || []).find(e => e.t === 'end'); if (!end) return null;
    const nets = end.nets || {}, out = {}, layNow = this.game === 'craps' ? this.layTotals() : null;
    for (const pid of this.players.keys()) {
      let profit = +nets[pid] || 0; if (layNow) profit += (layNow[pid] || 0) - ((this.layBefore || {})[pid] || 0);
      const f = E.achFacts(this.game, this.g, this.roundEvs, pid, this.seats.indexOf(pid), this.rules.variant || '', money(profit), this.game === 'craps' ? this.rollShooter : -1, (this.rollShooterRolls || 0) + 1);
      if (f) out[pid] = f;
    }
    return Object.keys(out).length ? { t: 'ach', id: `${this.id}:${this.rounds}`, game: this.game, variant: this.rules.variant || '', facts: out } : null;
  }
  layTotals() { const o = {}, lay = (this.g && this.g.lay) || {}; for (const pid in lay) o[pid] = money(Object.values(lay[pid] || {}).reduce((a, b) => a + (+b || 0), 0)); return o; }
  // ---------- the hand log the developer console shows ----------
  logRound() {
    const evs = this.roundEvs || []; this.roundEvs = null; const end = evs.find(e => e.t === 'end'); if (!end) return;
    const nm = pid => (this.players.get(pid) || {}).name || 'Player', g = this.g, parts = [];
    if (this.game === 'bj') {
      const d = g.dealer || []; parts.push(`Dealer ${d.map(cardTxt).join(' ')} (${E.bjTotal(d).total})`);
      (g.order || []).forEach(s => g.spots[s].hands.forEach(h => parts.push(`${nm(g.spots[s].pid)}: ${h.cards.map(cardTxt).join(' ')} = ${E.bjTotal(h.cards).total} ${h.result || ''} ($${h.bet})`)));
    } else if (this.game === 'rou') { const sp = evs.find(e => e.t === 'spin'); if (sp) parts.push(`Ball: ${sp.label} ${sp.color}`); }
    else if (this.game === 'craps') { const r = evs.find(e => e.t === 'roll'); if (r) parts.push(`Roll ${r.dice.join('-')} = ${r.total}${r.point ? ` (point ${r.point})` : ''}${end.sevenOut ? ', seven out' : ''}`); }
    else if (this.game === 'bac') { const r = evs.find(e => e.t === 'result'); if (r) parts.push(`Player ${r.pt}, Banker ${r.bt}: ${r.win}`); }
    else {
      const rv = evs.find(e => e.t === 'reveal'); if (rv) parts.push(`Dealer ${rv.cards.map(cardTxt).join(' ')}${this.game === 'uth' && g.board ? ` · board ${g.board.map(cardTxt).join(' ')}` : ''}`);
      for (const e of evs) if (e.t === 'showdown') parts.push(`${nm((g.seats[e.seat] || {}).pid)}: ${(e.hole || []).map(cardTxt).join(' ')}${e.folded ? ' folded' : ''}`);
    }
    const nets = Object.entries(end.nets || {}).map(([p, n]) => `${nm(p)} ${signed$(n)}`).join(', ');
    this.log.push({ at: this.clock.now(), n: this.rounds, text: parts.join(' · '), nets, rigged: !!(this.rigged || this.luck || Object.values(this.luckP).some(Boolean)) }); this.rigged = false;
    if (this.log.length > 60) this.log.shift();
  }
  adminView(n = 40) {
    return { id: this.id, code: this.code, game: this.game, name: this.name, variant: this.rules.variant || '', min: this.rules.min, max: this.rules.max, solo: this.solo, isPublic: this.isPublic,
      phase: this.phase, hold: !!this.hold, stack: !!this.stack, rounds: this.rounds, luck: this.luck, luckP: Object.assign({}, this.luckP), force: this.force,
      players: [...this.players.values()].map(p => ({ pid: p.pid, name: p.name, chips: money(p.chips), connected: p.connected, seats: this.seats.map((s, i) => s === p.pid ? i : -1).filter(i => i >= 0) })),
      log: this.log.slice(-n) };
  }
  // A developer command on this table. Returns an error message or null.
  adminCmd(c) {
    const pid = c.pid ? String(c.pid) : null, p = pid ? this.players.get(pid) : null;
    switch (c.op) {
      case 'luck': { const v = Math.max(-100, Math.min(100, Math.round(+c.value || 0))); if (pid) { if (v) this.luckP[pid] = v; else delete this.luckP[pid]; } else this.luck = v; return null; }
      case 'force': {
        if (c.kind === 'off') { this.force = null; return null; }
        if (!['win', 'lose', 'pocket', 'total'].includes(c.kind)) return 'Unknown result.';
        if (c.kind === 'pocket' && this.game !== 'rou') return 'Only at roulette.'; if (c.kind === 'total' && this.game !== 'craps') return 'Only at craps.';
        this.force = { kind: c.kind, pid, value: c.kind === 'pocket' ? Math.max(0, Math.min(37, c.value | 0)) : c.kind === 'total' ? Math.max(2, Math.min(12, c.value | 0)) : null, left: 3 }; return null;
      }
      case 'chips': {
        if (!p) return 'No such player at this table.'; const amt = money(+c.value || 0); if (!(Math.abs(amt) <= 1e10)) return 'Bad amount.';
        const g = this.g, live = this.inRound() && g.banks && pid in g.banks;
        const was = live ? g.banks[pid] : money(p.chips - this.pendingOf(pid)), to = Math.max(0, money(c.set ? amt : was + amt)), d = money(to - was);
        p.chips = money(p.chips + d); if (live) { g.banks[pid] = money(g.banks[pid] + d); if (g.bankStart && pid in g.bankStart) g.bankStart[pid] = money(g.bankStart[pid] + d); }
        this.broadcast([{ t: 'player', p: this.playerView(p) }]); return null;
      }
      case 'stack': { // the next round, card by card
        if (['rou', 'craps'].includes(this.game)) return 'No cards at this game.'; const cl = a => Array.isArray(a) ? a.slice(0, 12).map(c => Number.isInteger(c) && c >= 0 && c <= 52 ? c : null) : [];
        const S = { pid: pid || this.seats.find(Boolean), mine: cl(c.mine), dealer: cl(c.dealer), board: cl(c.board), next: cl(c.next) }; this.stack = c.off || ![S.mine, S.dealer, S.board, S.next].some(a => a.some(x => x != null)) ? null : S; return null; }
      case 'hold': { // stop the clock: nobody is timed until it's let go
        if (!this.tm0) this.tm0 = Object.assign({}, this.tm); this.hold = !!c.on; Object.assign(this.tm, this.hold ? { betting: 0, insurance: 0, turn: 0 } : this.tm0); if (this.hold && this.timer) { this.clearTimer(); this.broadcast([this.phaseEv(this.phase === 'turn' ? { turn: this.turnInfo() } : undefined)]); } return null; }
      case 'now': { // deal at once for everyone who has a bet down
        if (this.inRound()) return 'A hand is under way.'; if (!this.anyPending()) return 'Nobody has a bet down.'; if (this.phase === 'idle') this.phase = 'betting'; this.seats.forEach((q, i) => { if (q && (this.bets[i] || this.sides[i])) this.ready.add(q); }); this.startRound(true); return null; }
      case 'skip': if (this.phase === 'insurance') this.resolveIns(); else if (this.phase === 'turn') this.timeoutTurn(); else return 'It’s nobody’s turn.'; return null;
      case 'name': { const nm = cleanText(c.value).slice(0, 32); if (!nm) return 'Type a name.'; this.name = nm; return null; }
      case 'public': this.isPublic = !!c.on; return null;
      case 'kick': if (!p) return 'No such player at this table.'; this.leave(pid); return null;
      case 'close': for (const q of [...this.players.keys()]) this.leave(q); return null;
      default: return 'Unknown command.';
    }
  }
  timeoutTurn() {
    if (this.phase !== 'turn') return;
    const ti = this.turnInfo(); if (!ti) return;
    let act;
    if (this.game === 'bj') act = ti.acts.stand ? 'stand' : 'hit'; // Double Down Madness: a one-card hand can't stand, so it takes a card
    else act = this.g.timeoutAct ? this.g.timeoutAct() : ti.acts.fold ? 'fold' : 'check';
    this.clearTimer();
    const evs = [{ t: 'auto', seat: ti.seat, act }].concat(this.g.act(act));
    this.flow(evs);
  }
}

/* ---------- poker (1.17): players against each other, with bots filling seats. Online only. ----------
   The table referee for Texas Hold'em. Bots sit as players: up to five per table (of eight seats), chosen from the
   hundred regulars in poker.js. A bot decides from PokerHand.viewFor(its seat): its own two cards and what the whole
   table has seen. It never sees the deck or anyone else's cards. Stacks are kept in cents. */
const PK = (typeof module !== 'undefined' && module.exports) ? require('./poker.js') : G.Poker;
const PK_T = { turn: 35000, disco: 8000, between: 3800, showdown: 3200, reconnect: 90000, botFirst: [700, 3000], botNext: [7000, 28000], sitoutHands: 60 };
const ct = d => Math.round(d * 100), dl = c => Math.round(c) / 100;
const BOTS_BUSY = new Set(); // a regular sits at one table at a time
// Which regulars turn up at each stage (BOT_ROW picks the row): the small games are full of recreational players, the big ones of pros.
const BOT_MIX = [
  { fish: 5, station: 4, maniac: 3, weaktight: 2, rock: 2, oldschool: 2, tilter: 2, tag: 1.5, trapper: 1.5, lag: 1, shark: .4 },
  { fish: 4, station: 3, maniac: 2, weaktight: 2, rock: 2, oldschool: 2, tilter: 2, tag: 2.5, trapper: 1.5, lag: 1.5, shark: .7 },
  { fish: 2.5, station: 2, maniac: 2, weaktight: 2, rock: 2, oldschool: 2, tilter: 2, tag: 3, trapper: 1.5, lag: 2.5, shark: 1 },
  { fish: 2, station: 1.5, maniac: 1.5, weaktight: 1.5, rock: 2, oldschool: 1.5, tilter: 2, tag: 3.5, trapper: 1.5, lag: 3, shark: 1.5 },
  { fish: 2.5, station: 1, maniac: 2, weaktight: 1, rock: 1.5, oldschool: 1, tilter: 2, tag: 3.5, trapper: 1.5, lag: 3, shark: 2 }, // the whales are back at the top
  { fish: 3, station: 1, maniac: 2.5, weaktight: .5, rock: 1, oldschool: .5, tilter: 2, tag: 3.5, trapper: 1.5, lag: 3.5, shark: 3 }, // Presidential: rich loose whales and the best players
];
const BOT_ROW = [0, 0, 1, 1, 2, 3, 3, 4, 5, 5];
// A bot's level on its plate: steady per bot, a little higher at the big tables.
const botLvl = (bot, tier) => { let h = 0; for (const ch of String(bot.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return Math.max((E.PROG.games.poker || 1) + tier * 4, 6 + h % 70 + (bot.skill || 0) * 2 | 0); };
const MONEY_KEYS = ['amt', 'stack', 'bet', 'to', 'pot', 'toCall', 'minTo', 'maxTo', 'high', 'rake', 'sb', 'bb'];
function pkMoney(e) { // engine events in cents → dollars for the players
  const o = Object.assign({}, e); for (const k of MONEY_KEYS) if (typeof o[k] === 'number') o[k] = dl(o[k]);
  if (o.pay) { const p = {}; for (const k in o.pay) p[k] = dl(o.pay[k]); o.pay = p; }
  if (Array.isArray(o.stacks)) o.stacks = o.stacks.map(x => x == null ? null : dl(x));
  if (Array.isArray(o.pots)) o.pots = o.pots.map(p => ({ amt: dl(p.amt), seats: p.seats }));
  return o;
}
class PokerTable {
  constructor(opts, clock) {
    this.id = opts.id; this.code = opts.code; this.game = 'poker'; this.clock = clock; this.solo = false; this.isPublic = !!opts.isPublic;
    this.tierIdx = Math.max(0, Math.min(PK.PK_TIERS.length - 1, opts.limitIdx | 0)); const T = this.T = PK.PK_TIERS[this.tierIdx];
    const r = opts.rules || {}; this.botTarget = Math.max(0, Math.min(PK.PK_MAX_BOTS, r.bots == null ? 3 : r.bots | 0));
    this.name = cleanText(opts.name).slice(0, 32) || `${T.name} $${T.sb}/$${T.bb}`;
    this.rules = { tier: this.tierIdx, tierName: T.name, sb: T.sb, bb: T.bb, min: T.min, max: T.max, bots: this.botTarget, rake: PK.PK_RAKE, rakeCap: T.cap, seats: PK.PK_SEATS, look: T.look };
    this.seats = Array(PK.PK_SEATS).fill(null); this.players = new Map(); this.hand = null; this.handN = 0; this.button = -1;
    this.timer = null; this.deadline = 0; this.nextT = null; this.fillT = null; this.talkT = []; this.turnKey = '';
    this.chat = []; this.hist = []; this.out = () => {}; this.onLeft = () => {}; this.emptySince = clock.now(); this.created = clock.now(); this.closed = false;
    this.rnd = n => E.getRng()(n); this.rounds = 0; this.log = []; this.seq = 0;
  }
  // ---------- info ----------
  humans() { return this.seats.filter(s => s && !s.bot); }
  botsSeated() { return this.seats.filter(s => s && s.bot).length; }
  summary() {
    const T = this.T; return { id: this.id, code: this.isPublic ? this.code : undefined, game: 'poker', name: this.name, isPublic: this.isPublic, min: T.sb, max: T.bb, blinds: `$${T.sb.toLocaleString('en-US')}/$${T.bb.toLocaleString('en-US')}`, tier: this.tierIdx,
      seated: this.seats.filter(Boolean).length, seats: PK.PK_SEATS, humans: this.humans().length, bots: this.botsSeated(), open: this.seats.filter(s => !s).length, players: this.seats.filter(Boolean).map(s => s.name) };
  }
  inRound() { return !!(this.hand && !this.hand.done); }
  stackOf(i) { const s = this.seats[i]; if (!s) return 0; const hp = this.hand && !this.hand.done && this.hand.p[i] && this.hand.p[i].id === s.pid ? this.hand.p[i] : null; return hp ? hp.stack : s.stack; }
  seatView(i) { const s = this.seats[i]; return s && { seat: i, pid: s.pid, name: s.name, avatar: s.avatar, lvl: s.bot ? Math.min(E.LEVEL_MAX, botLvl(s.bot, this.tierIdx)) : s.lvl || 1, pr: s.bot ? 0 : s.pr || 0, cos: s.bot ? E.cosForLevel(Math.min(E.LEVEL_MAX, botLvl(s.bot, this.tierIdx))) : s.cos || E.COS_DEFAULT, stack: dl(this.stackOf(i)), bot: !!s.bot, connected: s.connected, sitout: !!s.sitout, post: !!s.mustPost, rebuy: dl(s.pendingRebuy || 0) }; }
  handView(pid) {
    const H = this.hand; if (!H) return null; const mine = this.seats.findIndex(s => s && s.pid === pid);
    const bets = H.p.map(p => p ? dl(p.bet) : 0), total = H.p.reduce((a, p) => a + (p ? p.total : 0), 0), cur = H.p.reduce((a, p) => a + (p ? p.bet : 0), 0);
    return { n: H.n, button: H.button, sbSeat: H.sbSeat, bbSeat: H.bbSeat, board: H.board.slice(), street: H.street, done: H.done, pot: dl(total - cur - (H.done ? 0 : 0)), bets,
      dealt: H.p.map(p => !!p), folded: H.p.map(p => !!(p && p.folded)), allin: H.p.map(p => !!(p && p.allin)), hole: mine >= 0 && H.p[mine] && H.p[mine].id === pid ? H.p[mine].hole.slice() : null,
      cur: H.done ? -1 : H.cur, turn: !H.done && H.cur >= 0 ? pkMoney(H.turnEv()) : null, deadline: this.deadline, now: this.clock.now(), shown: this.shown || {} };
  }
  snapshot(pid) {
    return { table: Object.assign(this.summary(), { code: this.code, rules: this.rules, solo: false, timers: PK_T }), you: pid, players: [], seats: this.seats.map((s, i) => this.seatView(i)),
      button: this.button, hand: this.handView(pid), chat: this.chat.slice(-30), hist: this.hist.slice(0, 15), now: this.clock.now(), phase: this.inRound() ? 'turn' : 'idle', bets: [], sides: [], looks: {} };
  }
  // ---------- messages: each player sees their own cards only ----------
  send(pid, evs) { this.out({ t: 'ev', seq: ++this.seq, at: this.clock.now(), evs }, pid); }
  broadcast(evs) {
    if (!evs.length) return;
    for (const s of this.humans()) if (s.connected) this.send(s.pid, evs.map(e => e.t === 'hole' && this.seats[e.seat] !== s ? Object.assign({}, e, { cards: null }) : e));
  }
  say(seat, text) { const s = this.seats[seat]; if (!s || !text) return; const msg = { t: 'chat', pid: s.pid, name: s.name, text, at: this.clock.now(), bot: !!s.bot }; this.chat.push(msg); if (this.chat.length > 60) this.chat.shift(); for (const h of this.humans()) if (h.connected) this.out(msg, h.pid); }
  later(ms, fn) { const id = this.clock.set(() => { this.talkT = this.talkT.filter(x => x !== id); if (!this.closed) fn(); }, ms); this.talkT.push(id); }
  // ---------- seats ----------
  freeSeats() { return this.seats.map((s, i) => s ? -1 : i).filter(i => i >= 0); }
  join(info, buyIn) {
    const pid = info.pid, ex = this.players.get(pid);
    if (ex) { ex.connected = true; ex.discoAt = 0; this.broadcast([{ t: 'seat', seat: ex.seat, p: this.seatView(ex.seat) }]); if (this.inRound() && this.hand.cur === ex.seat) this.armTurn(); this.maybeStart(); return { ok: true, snap: this.snapshot(pid) }; }
    buyIn = money(+buyIn || 0); const T = this.T;
    if (!(buyIn === 0 || (buyIn >= T.min - 1e-9 && buyIn <= T.max + 1e-9))) return { err: `The buy-in at this table is $${T.min.toLocaleString('en-US')} to $${T.max.toLocaleString('en-US')}.` }; // 0: sit first, buy in at the table
    const free = this.freeSeats(); if (!free.length) return { err: 'That table is full.' };
    const want = info.seat != null && free.includes(info.seat) ? info.seat : free[this.rnd(free.length)];
    const s = { pid, name: cleanName(info.name), avatar: cleanAvatar(info.avatar), lvl: cleanLvl(info.lvl), pr: cleanPr(info.pr), cos: E.cleanCos(info.cos, cleanLvl(info.lvl), cleanPr(info.pr), info.gift), xv: info.xv | 0, bot: null, stack: ct(buyIn), seat: want, connected: true, sitout: !buyIn, mustPost: this.handN > 0, timeouts: 0, sitHands: 0, pendingRebuy: 0, discoAt: 0 };
    this.seats[want] = s; this.players.set(pid, s); this.emptySince = 0;
    this.broadcast([{ t: 'seat', seat: want, p: this.seatView(want) }]);
    if (!this.started) { this.started = true; this.fill(true); } else this.fill(false);
    this.maybeStart(); return { ok: true, snap: this.snapshot(pid) };
  }
  leave(pid) {
    const s = this.players.get(pid); if (!s) return; const i = s.seat;
    if (this.inRound() && this.hand.p[i] && this.hand.p[i].id === pid && !this.hand.p[i].folded) this.flow(this.hand.foldOut(i)); // leaving folds your hand
    const stack = this.stackOf(i) + (s.pendingRebuy || 0);
    this.seats[i] = null; this.players.delete(pid);
    this.broadcast([{ t: 'seat', seat: i, p: null }]); this.onLeft(pid, dl(stack));
    if (!this.humans().length) { this.emptySince = this.clock.now(); this.pause(); }
    else this.fill(false);
  }
  disconnect(pid) {
    const s = this.players.get(pid); if (!s) return; s.connected = false; s.discoAt = this.clock.now();
    this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }]);
    if (this.inRound() && this.hand.cur === s.seat) this.armTurn();
    this.clock.set(() => { const q = this.players.get(pid); if (q && !q.connected && this.clock.now() - q.discoAt >= PK_T.reconnect - 5) this.leave(pid); }, PK_T.reconnect);
  }
  // ---------- what players do ----------
  action(pid, m) {
    const s = this.players.get(pid); if (!s) return 'You are not at this table.';
    switch (m.a) {
      case 'look': return null;
      case 'pk': {
        const H = this.hand; if (!this.inRound() || H.cur !== s.seat || !H.p[s.seat] || H.p[s.seat].id !== pid) return 'Not your turn.';
        const a = ['fold', 'check', 'call', 'raise'].includes(m.do) ? m.do : 'fold'; s.timeouts = 0;
        if (s.sitout && a !== 'fold') { s.sitout = false; this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }]); }
        this.clearTurn(); this.flow(H.act(s.seat, a, ct(+m.to || 0))); return null;
      }
      case 'sitout': {
        s.sitout = !!m.on; if (!s.sitout) { s.timeouts = 0; s.sitHands = 0; }
        this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }]); this.maybeStart(); return null;
      }
      case 'rebuy': {
        const amt = money(+m.amount || 0), now = this.stackOf(s.seat) + (s.pendingRebuy || 0);
        if (!(amt > 0) || now + ct(amt) > ct(this.T.max) + 1) return `You can have up to $${this.T.max.toLocaleString('en-US')} at this table.`;
        if (now <= 0 && amt < this.T.min - 1e-9) return `The buy-in at this table is at least $${this.T.min.toLocaleString('en-US')}.`;
        if (this.inRound() && this.hand.p[s.seat] && this.hand.p[s.seat].id === pid && !this.hand.p[s.seat].folded) s.pendingRebuy = (s.pendingRebuy || 0) + ct(amt); // added when this hand is over
        else { s.stack += ct(amt); if (this.inRound() && this.hand.p[s.seat] && this.hand.p[s.seat].id === pid) this.hand.p[s.seat].stack += ct(amt); }
        this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }]); this.maybeStart(); return null;
      }
      case 'seat': { // move to another empty seat between your hands
        const to = m.seat | 0; if (to < 0 || to >= PK.PK_SEATS || this.seats[to]) return 'That seat is taken.';
        if (this.inRound() && this.hand.p[s.seat] && this.hand.p[s.seat].id === pid && !this.hand.p[s.seat].folded) return 'Wait for this hand to finish.';
        const from = s.seat; this.seats[from] = null; this.seats[to] = s; s.seat = to; s.mustPost = this.handN > 0;
        this.broadcast([{ t: 'seat', seat: from, p: null }, { t: 'seat', seat: to, p: this.seatView(to) }]); return null;
      }
      default: return 'Unknown action.';
    }
  }
  // ---------- the hand ----------
  eligible() { return this.seats.map((s, i) => s && !s.sitout && !s.leaving && s.stack > 0 && (s.bot || true) ? i : -1).filter(i => i >= 0); }
  maybeStart(wait) {
    if (this.closed || this.inRound() || this.nextT) return;
    const el = this.eligible(); if (el.length < 2 || !el.some(i => !this.seats[i].bot && this.seats[i].connected)) return;
    this.nextT = this.clock.set(() => { this.nextT = null; this.startHand(); }, wait == null ? 1200 : wait);
  }
  startHand() {
    if (this.closed || this.inRound()) return; const el = this.eligible();
    if (el.length < 2 || !el.some(i => !this.seats[i].bot && this.seats[i].connected)) return;
    let b = this.button; do b = (b + 1 + PK.PK_SEATS) % PK.PK_SEATS; while (!el.includes(b)); this.button = b;
    const seats = this.seats.map((s, i) => el.includes(i) ? { id: s.pid, stack: s.stack } : null);
    const T = this.T, H = new PK.PokerHand({ seats, button: b, sb: ct(T.sb), bb: ct(T.bb), unit: Math.max(50, ct(T.sb) / 2), rakePct: PK.PK_RAKE, rakeCap: ct(T.cap), n: ++this.handN });
    this.hand = H; this.shown = {}; this.rounds++;
    let evs = H.start();
    // newcomers post a big blind to come in (unless they are in the blinds already)
    const posts = [];
    for (const i of el) { const s = this.seats[i]; if (!H.done && s.mustPost && i !== H.sbSeat && i !== H.bbSeat && H.p[i] && !H.p[i].allin && H.p[i].bet === 0) { const a = H.put(i, H.bb); posts.push({ t: 'post', seat: i, kind: 'new', amt: a, stack: H.p[i].stack, allin: H.p[i].allin }); } s.mustPost = false; s.hands = (s.hands || 0) + 1; }
    if (posts.length) { const k = evs.findIndex(e => e.t === 'hole'); evs.splice(k, 0, ...posts); const last = evs[evs.length - 1]; if (last.t === 'turn') evs[evs.length - 1] = H.turnEv(); }
    this.flow(evs);
  }
  flow(evs) {
    const H = this.hand; if (!H) return;
    for (const e of evs) { if (e.t === 'show') this.shown[e.seat] = e.cards; if (e.t === 'allin') for (const x of e.hands) this.shown[x.seat] = x.cards; }
    const out = evs.map(pkMoney); const last = out[out.length - 1];
    if (!H.done && last && last.t === 'turn') { this.armTurn(true); last.deadline = this.deadline; last.now = this.clock.now(); }
    this.broadcast(out);
    if (H.done) this.endHand(evs);
  }
  clearTurn() { if (this.timer) this.clock.clear(this.timer); this.timer = null; this.deadline = 0; }
  // Whoever's turn it is: a bot thinks for a while and acts; a player has the turn timer.
  armTurn(fresh) {
    const H = this.hand; this.clearTurn(); if (!this.inRound() || H.cur < 0) return;
    const i = H.cur, s = this.seats[i], key = H.n + ':' + H.log.length + ':' + i;
    if (!s || s.pid !== H.p[i].id) { this.timer = this.clock.set(() => { this.timer = null; if (this.inRound() && H.cur === i) this.flow(H.foldOut(i)); }, 300); return; }
    if (s.bot) {
      const d = PK.botDecide(s.bot, H.viewFor(i), s.mem, this.rnd); const ms = Math.round(d.think * 1.3 * (this.T.bb >= 1000 ? 1.15 : 1)); // a touch more deliberate than the raw brain
      this.deadline = this.clock.now() + PK_T.turn; this.turnKey = key;
      this.timer = this.clock.set(() => { this.timer = null; if (!this.inRound() || H.cur !== i || this.turnKey !== key) return; this.flow(H.act(i, d.a, d.to)); }, ms);
      return;
    }
    const ms = s.connected ? PK_T.turn : PK_T.disco; this.deadline = this.clock.now() + ms;
    this.timer = this.clock.set(() => {
      this.timer = null; if (!this.inRound() || H.cur !== i) return; const L = H.legal(i);
      if (L.check) this.flow(H.act(i, 'check')); else { this.flow(H.act(i, 'fold')); }
      if (s.connected) { s.timeouts = (s.timeouts || 0) + 1; if (!L.check || s.timeouts >= 2) { s.sitout = true; this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }, { t: 'sitout', seat: s.seat, why: 'time' }]); } }
    }, ms);
  }
  endHand(evs) {
    const H = this.hand; this.clearTurn();
    // stacks come back from the hand to the seats (if the same player is still sitting there)
    for (const i of H.order) { const s = this.seats[i]; if (s && s.pid === H.p[i].id) s.stack = H.p[i].stack; }
    // the hand history everyone can see
    const name = i => (this.seats[i] && this.seats[i].pid === H.p[i].id ? this.seats[i].name : H.p[i] && H.p[i].id) || '?';
    const wins = evs.filter(e => e.t === 'win'), shows = evs.filter(e => e.t === 'show');
    const rec = { n: H.n, board: H.board.slice(), rake: dl(H.rake), pot: dl(H.p.reduce((a, p) => a + (p ? p.total : 0), 0)),
      winners: wins.map(w => ({ names: (w.seats || [w.seat]).map(name), amt: dl(w.amt), desc: w.desc || '', side: !!w.side, uncontested: !!w.uncontested })),
      shown: shows.map(e => ({ name: name(e.seat), cards: e.cards, desc: e.desc })), players: H.order.map(i => ({ name: name(i), net: dl(H.p[i].stack - H.p[i].start) })) };
    this.hist.unshift(rec); this.hist.length = Math.min(this.hist.length, 30);
    this.log.push({ n: H.n, at: this.clock.now(), board: rec.board, winners: rec.winners, players: rec.players }); if (this.log.length > 60) this.log.shift();
    // the bots take note of what they saw, and react
    const bigBB = 40 * H.bb;
    for (const i of H.order) {
      const s = this.seats[i]; if (!s || !s.bot || s.pid !== H.p[i].id) continue;
      const net = PK.botObserve(s.bot, s.mem, H, s.pid, H.bb); s.sessNet = (s.sessNet || 0) + net;
      const won = wins.some(w => (w.seats || [w.seat]).includes(i)), pot = rec.pot * 100;
      let line = null;
      if (won && pot >= bigBB) line = PK.botChat(s.bot, 'bigwin', this.rnd);
      else if (!won && net <= -bigBB / 2 && shows.some(e => e.seat === i && E.catOf(e.score) >= 2)) line = PK.botChat(s.bot, 'badbeat', this.rnd);
      else if (!won && shows.length && pot >= bigBB && !H.p[i].folded) line = PK.botChat(s.bot, 'nh', this.rnd);
      if (line) this.later(700 + this.rnd(2200), () => this.say(i, line));
    }
    this.broadcast([{ t: 'hist', rec }]);
    // XP: a hand counts when a player takes more from the pot than they put in. A walk (everyone folds to the big blind) doesn't.
    const potC = H.p.reduce((a, p) => a + (p ? p.total : 0), 0), walk = !H.board.length && potC <= Math.round(H.bb * 1.5) + 1, awards = {}, xtier = this.tierIdx;
    if (!walk) for (const i of H.order) { const s = this.seats[i]; if (!s || s.bot || s.pid !== H.p[i].id) continue; const profit = dl(H.p[i].stack - H.p[i].start), xp = xpRule(s)(profit, xtier); if (xp) awards[s.pid] = { xp, profit }; }
    if (Object.keys(awards).length) this.broadcast([{ t: 'xp', id: `${this.id}:h${H.n}`, game: 'poker', tier: xtier, awards }]);
    const wait = PK_T.between + (shows.length ? PK_T.showdown : 0) + (evs.some(e => e.t === 'runout') ? 2500 : 0);
    this.after = this.clock.set(() => { this.after = null; this.tidy(); }, Math.min(wait, PK_T.between + 400));
    this.maybeStart(wait);
  }
  // Between hands: rebuys, busted players, bots coming and going.
  tidy() {
    const evs = [];
    for (let i = 0; i < PK.PK_SEATS; i++) {
      const s = this.seats[i]; if (!s) continue;
      if (s.pendingRebuy) { s.stack += s.pendingRebuy; s.pendingRebuy = 0; evs.push({ t: 'seat', seat: i, p: this.seatView(i) }); }
      if (s.bot && s.leaving) { this.later(300, () => this.botLeave(i, 'leave')); continue; }
      if (!s.bot) {
        if (s.stack <= 0 && !s.sitout) { s.sitout = true; evs.push({ t: 'seat', seat: i, p: this.seatView(i) }, { t: 'sitout', seat: i, why: 'bust' }); }
        if (s.sitout && ++s.sitHands > PK_T.sitoutHands) { this.later(10, () => this.leave(s.pid)); }
        continue;
      }
      // a bot decides whether to rebuy, top up, call it a night or hit and run
      const b = s.bot, bb = ct(this.T.bb), inBB = s.stack / bb;
      if (s.stack < bb) {
        if (this.rnd(1000) < b.rebuy * 1000) { s.stack = this.botBuyIn(b); evs.push({ t: 'seat', seat: i, p: this.seatView(i) }); }
        else { this.later(400 + this.rnd(1500), () => this.botLeave(i, 'bust')); }
      } else if (s.hands >= s.budget || (s.stack >= 2 * s.buyIn && this.rnd(1000) < b.hitRun * 300)) this.later(500 + this.rnd(2500), () => this.botLeave(i, 'leave'));
      else if (inBB < 40 && b.buyIn === 'max' && this.rnd(3) === 0) { s.stack = Math.max(s.stack, this.botBuyIn(b)); evs.push({ t: 'seat', seat: i, p: this.seatView(i) }); }
    }
    this.broadcast(evs); this.fill(false);
  }
  // ---------- bots ----------
  botBuyIn(b) { const T = this.T, bb = ct(T.bb), lo = ct(T.min), hi = ct(T.max); const v = b.buyIn === 'max' ? hi : b.buyIn === 'min' ? lo : lo + (hi - lo) * (.35 + this.rnd(30) / 100); return Math.round(v / bb) * bb; }
  fill(first) { // bring bots up to the number this table asked for, a few seconds apart, while players are here
    if (this.fillT || this.closed || !this.humans().length) return;
    if (this.botsSeated() >= this.botTarget || !this.freeSeats().length) return;
    const [a, b] = first ? PK_T.botFirst : PK_T.botNext;
    this.fillT = this.clock.set(() => { this.fillT = null; this.addBot(); this.fill(first); }, a + this.rnd(b - a));
  }
  addBot() {
    if (this.closed || this.botsSeated() >= this.botTarget) return; const free = this.freeSeats(); if (!free.length) return;
    const mix = BOT_MIX[BOT_ROW[this.tierIdx] || 0], here = new Set(this.seats.filter(Boolean).map(s => s.pid));
    const pool = PK.BOTS.filter(b => !BOTS_BUSY.has(b.id) && !here.has(b.id)), use = pool.length ? pool : PK.BOTS.filter(b => !here.has(b.id));
    let tot = 0; for (const b of use) tot += mix[b.kind] || 1; let x = this.rnd(Math.max(1, Math.round(tot * 1000))) / 1000, bot = use[0];
    for (const b of use) { x -= mix[b.kind] || 1; if (x < 0) { bot = b; break; } }
    BOTS_BUSY.add(bot.id); const i = free[this.rnd(free.length)];
    const st = this.botBuyIn(bot);
    this.seats[i] = { pid: bot.id, name: bot.name, avatar: bot.avatar, bot, stack: st, buyIn: st, seat: i, connected: true, sitout: false, mustPost: this.handN > 0, mem: { opp: {} }, hands: 0, budget: 40 + this.rnd(220) };
    this.broadcast([{ t: 'seat', seat: i, p: this.seatView(i) }]);
    const hi = PK.botChat(bot, 'hello', this.rnd); if (hi) this.later(1500 + this.rnd(4000), () => this.say(i, hi));
    this.maybeStart();
  }
  botLeave(i, why) {
    const s = this.seats[i]; if (!s || !s.bot) return;
    if (this.inRound() && this.hand.p[i] && this.hand.p[i].id === s.pid && !this.hand.p[i].folded) { s.leaving = true; return; } // finishes the hand first
    const line = PK.botChat(s.bot, why, this.rnd); if (line) this.say(i, line);
    this.seats[i] = null; BOTS_BUSY.delete(s.pid); this.broadcast([{ t: 'seat', seat: i, p: null }]); this.fill(false);
  }
  // Nobody left but bots: stop, and call off a hand in progress (the bots get back what they put in).
  pause() {
    this.clearTurn(); for (const k of ['nextT', 'fillT']) if (this[k]) { this.clock.clear(this[k]); this[k] = null; }
    if (this.inRound()) { const H = this.hand; for (const i of H.order) { const s = this.seats[i]; if (s && s.pid === H.p[i].id) s.stack = H.p[i].stack + H.p[i].total; } H.done = true; this.hand = null; }
  }
  clearTimer() { // the table is closing: stop everything and let the bots go
    this.closed = true; this.clearTurn(); for (const id of [this.nextT, this.fillT, this.after, ...this.talkT]) if (id) this.clock.clear(id);
    for (const s of this.seats) if (s && s.bot) BOTS_BUSY.delete(s.pid);
  }
  // ---------- the developer console ----------
  adminView(n = 40) {
    return { id: this.id, code: this.code, game: 'poker', name: this.name, variant: this.T.name, min: this.T.sb, max: this.T.bb, solo: false, isPublic: this.isPublic, phase: this.inRound() ? 'turn' : 'idle', rounds: this.handN, luck: 0, luckP: {}, force: null,
      players: this.seats.filter(Boolean).map(s => ({ pid: s.pid, name: s.name + (s.bot ? ' (bot)' : ''), chips: dl(this.stackOf(s.seat)), connected: s.connected, seats: [s.seat] })), log: this.log.slice(-n) };
  }
  adminCmd(c) {
    const pid = c.pid ? String(c.pid) : null, s = pid ? this.seats.find(x => x && x.pid === pid) : null;
    switch (c.op) {
      case 'chips': { if (!s) return 'No such player at this table.'; const v = ct(+c.value || 0); const to = Math.max(0, c.set ? v : s.stack + v); s.stack = to; if (this.inRound() && this.hand.p[s.seat] && this.hand.p[s.seat].id === s.pid) this.hand.p[s.seat].stack = to; this.broadcast([{ t: 'seat', seat: s.seat, p: this.seatView(s.seat) }]); return null; }
      case 'bots': { this.botTarget = this.rules.bots = Math.max(0, Math.min(PK.PK_MAX_BOTS, c.value | 0)); if (this.botsSeated() > this.botTarget) { const b = this.seats.filter(x => x && x.bot); for (const x of b.slice(this.botTarget)) this.botLeave(x.seat, 'leave'); } else this.fill(true); return null; }
      case 'name': { const nm = cleanText(c.value).slice(0, 32); if (!nm) return 'Type a name.'; this.name = nm; return null; }
      case 'public': this.isPublic = !!c.on; return null;
      case 'kick': if (!s) return 'No such player at this table.'; if (s.bot) this.botLeave(s.seat, 'leave'); else this.leave(s.pid); return null;
      case 'close': for (const q of [...this.players.keys()]) this.leave(q); return null;
      default: return 'Not at poker tables.';
    }
  }
}

/* ---------- Summit Bingo (Dec 26): the hall ----------
   One room, one caller, a fixed number of cards. Real players' cards take the place of the regulars', so the chances never depend on who is
   there. The rules are in bingo.js; this is the referee: paper, pages, balls, winners, payouts and refunds. Only this side knows the balls to
   come, and a player only ever gets their own cards. Wins are worked out from the balls alone: which squares you stamped is never asked.
   For now a hall is always your own (solo): it moves on when your screen says so (`next`), so it can wait for you to finish stamping. */
const BG = (typeof module !== 'undefined' && module.exports) ? require('./bingo.js') : G.Bingo;
// every regular has a dauber of their own, always the same one
const botInk = id => { let q = 7; for (const c of String(id).slice(0, 6)) q = (q * 31 + c.charCodeAt(0)) % 9973; return ['blue', 'red', 'green', 'violet', 'orange', 'teal', 'red', 'blue'][q % 8] + ':' + ['round', 'round', 'star', 'round', 'round', 'flake', 'round', 'paw', 'round', 'peak', 'round'][(q >> 3) % 11]; };
// ---------- a party: friends who go in together ----------
// It knows who's in it, who opened it, whether strangers may walk in and who was sent out, and nothing about the game being played: the bingo
// hall is the first to use it, the other tables can carry one later. Whoever opened it leads (picks what's played, sets the pace); while they
// are gone the next one in line does. `t` is the table it sits at.
const PARTY = { max: 8, hold: 90000, lead: 15000, soon: 3000, nap: 600000 }; // hold: a lost connection keeps your place this long at the paper window; nap: a hall everybody dropped out of waits this long
class Party {
  constructor(t) { this.t = t; this.owner = null; this.out = new Set(); }
  here() { return this.t.humans().filter(p => p.connected); }
  get leader() { const o = this.t.players.get(this.owner), h = this.here()[0]; return o && (o.connected || !h || this.t.clock.now() - o.offAt < PARTY.lead) ? this.owner : h ? h.pid : null; }
  leads(pid) { return this.leader === pid; }
  cmd(pid, m) {
    if (!this.leads(pid)) return 'Only the party leader can do that.'; const q = this.t.players.get(String(m.pid || ''));
    switch (m.op) {
      case 'lead': if (!q || !q.connected) return 'That player isn’t here right now.'; this.owner = q.pid; break;
      case 'kick': if (!q || q.pid === pid) return 'That player isn’t in your party.'; this.out.add(q.pid); this.t.leave(q.pid, { kicked: true }); return null;
      case 'pub': this.t.isPublic = !!m.on; break;
      default: return 'Unknown party command.';
    }
    this.t.tell(); return null;
  }
}

// ---------- the bingo hall ----------
// A hall of your own runs inside your page and goes on when the page asks for it ('next'). A hall with friends runs on the server around a
// Party: everybody picks their paper at the same time and sees who's ready, then all of them hear the same balls. The next ball waits until
// everyone has stamped (or the leader's pace says so), and never longer than BEAT allows for somebody who isn't there.
// Money: paper is paid by the player's own game ('paper', with a number of its own, `nonce`); everything the hall pays back, prizes and
// refunds alike, goes into one running total per player (`tot`), so a message that is lost or arrives twice can never pay twice.
const PACES = { all: 0, steady: 4000, quick: 2000 }, BEAT = { ball: 20000, slack: 1500, game: 14000, bingo: 30000, tell: 2500, min: 700, empty: 1500 };
class BingoHall {
  constructor(opts, clock) {
    this.id = opts.id; this.code = opts.code; this.game = 'bingo'; this.clock = clock; this.solo = !!opts.solo; this.isPublic = !!opts.isPublic && !this.solo; this.setStage(opts.limitIdx); this.name = cleanText(opts.name).slice(0, 32) || 'Summit Bingo'; this.players = new Map(); this.seats = []; this.hall = []; this.g = null; this.sess = 'regular'; this.n = 0; this.pots = BG.cleanPots(opts.pots);
    this.out = () => {}; this.onLeft = () => {}; this.chat = []; this.log = []; this.seq = 0; this.emptySince = clock.now(); this.rnd = k => E.getRng()(k);
    this.party = this.solo ? null : new Party(this); this.pick = 'regular'; this.pace = 'all'; this.paused = false; this.soon = null; this.b = 0; this.done = new Set(); this.beatAt = 0; this.kind = 'game'; this.wins = {}; this.last = null; this.shouters = new Set(); this.pot$ = null; // pot$: the casino's shared pots (set by the Lobby)
  }
  setStage(i) { this.tierIdx = this.limitIdx = Math.max(0, Math.min(E.PROG.tiers.length - 1, i | 0)); const T = this.T = E.stageAt(this.tierIdx); this.rules = { min: T.min, max: T.max, look: T.look, stage: T.n }; }
  humans() { return [...this.players.values()]; }
  playing() { return this.humans().filter(p => p.in); }
  inRound() { return !!this.g && this.g.phase !== 'over'; }
  summary() { return { id: this.id, code: this.isPublic ? this.code : undefined, game: 'bingo', name: this.name, isPublic: this.isPublic, min: this.T.min, max: this.T.max, tier: this.tierIdx, seated: this.players.size, seats: PARTY.max, sess: this.party && !this.inRound() ? this.pick : this.sess, busy: this.inRound(), players: this.humans().map(p => p.name) }; }
  playerView(p) { return { pid: p.pid, name: p.name, avatar: p.avatar, lvl: p.lvl, pr: p.pr || 0, cos: p.cos, connected: p.connected, packs: p.packs || {} }; }
  // the eight people at your table: real players, then regulars
  hallView() { return this.humans().map(p => Object.assign(this.playerView(p), { n: BG.cardsOf(this.sess, p.packs || {}).length })).concat(this.hall.map(b => { const lv = Math.min(E.LEVEL_MAX, botLvl(b.bot, this.tierIdx)); return { pid: b.id, name: b.bot.name, avatar: b.bot.avatar, lvl: lv, pr: 0, cos: E.cosForLevel(lv), bot: true, n: BG.cardsOf(this.sess, b.packs).length }; })).slice(0, 8); }
  // how far everyone at your table is; for real players also what their closest card looks like
  near() { const G = this.g; return G && G.phase === 'call' ? this.hallView().map(v => { const a = G.near(v.pid); return a && a.mask && !v.bot && this.party ? [v.pid, a.n < 30 ? a.n : null, a.mask, a.way, a.col] : [v.pid, a && a.n < 30 ? a.n : null]; }) : []; }
  snapshot(pid) {
    const G = this.g, g = G && G.game, s = { table: Object.assign(this.summary(), { code: this.code, rules: this.rules, solo: this.solo }), you: pid, players: this.humans().map(p => this.playerView(p)), seats: [], bets: [], sides: [], looks: {}, chat: this.chat.slice(-30), now: this.clock.now(), phase: this.inRound() ? 'turn' : 'idle', hall: this.hallView(), sess: this.sess, i: G ? G.i : -1, called: G ? G.called.slice() : [], cards: g ? G.cardsFor(pid) : [], pots: this.pots };
    if (this.party) { s.party = this.partyView(); s.mine = this.mine(pid); if (this.inRound()) s.run = this.runView(pid); }
    return s;
  }
  send(pid, evs) { this.out({ t: 'ev', seq: ++this.seq, at: this.clock.now(), b: this.b, evs }, pid); }
  broadcast(evs) {
    if (!evs.length) return; for (const p of this.humans()) {
      if (!p.connected) { if (this.party) { p.miss = (p.miss || []).concat(evs.filter(e => (e.t === 'xp' && e.awards[p.pid]) || (e.t === 'ach' && e.facts[p.pid]))).slice(-60); } continue; } // what you earned while your connection was out waits for you
      this.send(p.pid, evs.map(e => e.t !== 'page' ? e : Object.assign({}, e, e.page === 'dn' ? { cards: this.g.stripsFor(p.pid) } : { cards: this.g.cardsFor(p.pid), strip: this.g.stripsFor(p.pid) }))); }
  }
  join(info) {
    const ex = this.players.get(info.pid), P = this.party;
    if (ex) { ex.connected = true; ex.offAt = 0; ex.away = false; ex.missed = 0; const snap = this.snapshot(info.pid); if (P) { snap.miss = ex.miss || []; ex.miss = []; this.wake(); this.tell(info.pid); } return { ok: true, snap }; }
    if (P && P.out.has(info.pid)) return { err: 'You can’t join this party.' }; if (this.players.size >= PARTY.max) return { err: P ? 'That party is full.' : 'That hall is full.' }; const lvl = cleanLvl(info.lvl), pr = cleanPr(info.pr);
    this.players.set(info.pid, { pid: info.pid, name: cleanName(info.name), avatar: cleanAvatar(info.avatar), lvl, pr, keys: info.keys || [], perks: info.perks || [], worth: +info.worth || 0, cos: E.cleanCos(info.cos, lvl, pr, info.gift), xv: info.xv | 0, connected: true, offAt: 0, packs: {}, x: {}, pick: { packs: {}, x: {} }, ready: null, in: false, tot: 0, nonce: null, missed: 0, away: false }); this.emptySince = 0;
    if (P) { if (!this.players.has(P.owner)) P.owner = info.pid; this.wake(); this.tell(info.pid); } return { ok: true, snap: this.snapshot(info.pid) };
  }
  // Leaving: the page you're on is played out at once and still pays; pages that haven't had a ball yet are refunded.
  leave(pid, more = {}) {
    const p = this.players.get(pid); if (!p) return; if (this.party) return this.leaveParty(p, more); let won = 0, refund = 0; const G = this.g, hits = [];
    if (this.inRound()) { const began = !!G.game && G.called.length > 0, next = G.nextPage(), rest = !G.game ? 0 : !began ? Math.max(0, G.k) : next < 0 ? G.plan.length : next;
      refund = BG.worthFrom(this.sess, p.packs, p.x, G.plan, rest, this.T.min);
      if (began) { const evs = G.finishPage(v => this.settle(v)); this.broadcast(evs.filter(e => e.t === 'xp' || e.t === 'ach')); for (const e of evs) { if (e.pay && e.pay[pid]) won += e.pay[pid]; if (e.t === 'bingo' && e.pot && !this.free) hits.push({ k: e.strip, amount: e.wins.reduce((t, w) => t + (w.id === pid ? w.pot || 0 : 0), 0) }); } } }
    if (!this.free) refund = money(refund); else refund = 0; this.players.delete(pid); this.g = null; if (!this.players.size) this.emptySince = this.clock.now();
    this.onLeft(pid, 0, { cash: money(refund + won), won: money(won), refund, hits });
  }
  disconnect(pid) { const p = this.players.get(pid); if (!p) return; p.connected = false; if (!this.party) return; const at = p.offAt = this.clock.now(); this.tell(); this.pump(); this.clock.set(() => this.players.get(pid) === p && !p.connected && this.tell(), PARTY.lead + 50); this.clock.set(() => { if (this.players.get(pid) === p && !p.connected && p.offAt === at && !(p.in && this.inRound())) this.leave(pid); }, PARTY.hold); }
  // Everyone whose paper is in play, and regulars with the rest of the cards.
  begin(sess) {
    this.sess = sess; const S = BG.sessOf(sess), mine = this.humans().filter(q => BG.cardsOf(sess, q.packs || {}).length).map(q => ({ id: q.pid, real: true, packs: BG.cleanPacks(sess, q.packs), x: BG.cleanX(sess, q.x) })), used = mine.reduce((t, h) => t + BG.cardsOf(sess, h.packs).length, 0);
    this.hall = []; for (const packs of BG.crowd(sess, S.room - used, this.rnd)) this.regular(packs);
    const left = {}, real = {}; for (const k of BG.POTS) { const n = mine.reduce((t, h) => t + (h.x[k] || 0), 0); if (!n) continue; left[k] = Math.max(0, BG.SPECIAL[k].strips - n); real[k] = n; } this.strips(left); this.fillPots(real); // the hall always holds the same number of strips, and every strip a real player buys makes its pot grow
    this.g = new BG.BingoGame({ sess, min: this.T.min, rnd: this.rnd, pots: this.pots, hands: this.hands(mine) }); this.pots = this.g.pots; this.n++; this.wins = {}; this.last = null; this.broadcast([{ t: 'start', n: this.n, sess, room: S.room, hall: this.hallView(), folks: this.hall.length + mine.length, plan: this.g.plan, pots: Object.assign({}, this.pots), lucky: this.g.lucky || null, free: !!this.free, in: mine.map(h => h.id) }]);
  }
  regular(packs, x) { const taken = new Set(this.hall.map(h => h.bot.id)), pool = PK.BOTS.filter(b => !taken.has(b.id)), bot = (pool.length ? pool : PK.BOTS)[this.rnd((pool.length || PK.BOTS.length))], h = { id: pool.length ? bot.id : bot.id + '-' + this.hall.length, bot, packs }; if (x) h.x = x; this.hall.push(h); return h; }
  strips(left) { const n = Math.max(0, ...Object.values(left)); while (n && this.hall.length * 4 < n + 12) this.regular({}); BG.crowdX(this.hall, left, this.rnd); } // enough people to hold every strip, even when friends hold most of the paper
  hands(mine) { return mine.concat(this.hall.map(h => ({ id: h.id, packs: h.packs, x: h.x }))); }
  fillPots(real) { if (this.free) return; if (this.pot$) { this.pot$.buy(real); const v = this.pot$.vals(); if (!this.inRound()) for (const k of BG.POTS) this.pots[k] = v[k]; else for (const k in real) this.pots[k] = v[k]; } else for (const k in real) this.pots[k] = Math.min(BG.POT_MAX, this.pots[k] + real[k] * BG.SPECIAL[k].grow); }
  // Names for the winners, what each real player is paid, and their XP: a win counts for what it brought over that game's part of your paper.
  // `alone` = somebody who left, whose page is played out by itself: only they are paid and nobody else hears of it.
  settle(evs, G = this.g, alone = null) {
    const folk = alone ? [alone] : this.humans(), real = id => alone ? id === alone.pid : this.players.has(id), out = []; for (const e of evs) {
      if (e.t === 'ball') out.push(alone ? e : Object.assign({}, e, { near: this.near() }));
      else if (e.t === 'bingo') {
        const pay = {}, awards = {}, who = id => { const p = this.players.get(id), b = !p && this.hall.find(h => h.id === id); return p ? { name: p.name, avatar: p.avatar, lvl: p.lvl, ink: `${p.cos.k}:${p.cos.s}` } : b ? { name: b.bot.name, avatar: b.bot.avatar, bot: true, ink: botInk(b.id) } : { name: 'A player' }; };
        for (const w of e.wins) if (real(w.id)) pay[w.id] = money((pay[w.id] || 0) + w.pay + (w.pot || 0)); const luck = {}; if (e.lucky) for (const q of folk) if (q.x && q.x.lb) { luck[q.pid] = e.lucky; pay[q.pid] = money((pay[q.pid] || 0) + e.lucky); }
        for (const id in pay) { const p = alone || this.players.get(id), profit = money(pay[id] - (this.free ? 0 : e.strip ? (p.x[e.strip] || 0) * BG.SPECIAL[e.strip].p * this.T.min : BG.shareOf(this.sess, p.packs, e.i, this.T.min))), xp = xpRule(p)(profit, this.tierIdx, E.PROG.bingoFactor); if (xp) awards[id] = { xp, profit }; if (this.party && !alone) { p.tot = money(p.tot + pay[id]); p.won = money((p.won || 0) + pay[id]); } }
        const tot = {}; if (this.party && !alone) for (const id in pay) tot[id] = this.players.get(id).tot;
        out.push(Object.assign({}, e, { n: e.wins.length, pay, tot, luck, pots: e.strip ? Object.assign({}, G.pots) : undefined, wins: e.wins.slice().sort((a, b) => real(b.id) - real(a.id)).slice(0, 30).map(w => Object.assign({}, w, who(w.id))) }));
        if (this.pot$ && e.pot && !this.free) for (const w of e.wins) if (w.pot && real(w.id)) { this.pot$.hit(e.strip, e.pot, who(w.id).name); if (alone) this.pots[e.strip] = BG.SPECIAL[e.strip].seed; break; }
        if (!alone) { this.wins[e.i] = { ids: [...new Set(e.wins.map(w => w.id))].slice(0, 8), who: who(e.wins[0].id).name, n: e.wins.length }; this.log.push({ n: this.log.length + 1, at: this.clock.now(), text: `${e.g} ${e.strip ? BG.SPECIAL[e.strip].name : BG.PATTERNS[e.pat].name}, ${e.balls} balls${e.pot ? ', the pot' : ''}`, winners: e.wins.slice(0, 5).map(w => who(w.id).name) }); if (this.log.length > 60) this.log.shift(); }
        if (Object.keys(awards).length && !this.free) out.push({ t: 'xp', id: `${this.id}:${this.n}:${e.i}`, game: 'bingo', tier: this.tierIdx, awards });
        if (!this.free) { const facts = {}; for (const p of folk) { const w = e.wins.filter(w => w.id === p.pid), mine = w.length; if (e.strip ? !(p.x && p.x[e.strip]) : !G.near(p.pid) && !mine) continue; const c = {}; if (!e.strip) c['bingo.game'] = 1; if (luck[p.pid]) c['bingo.lucky'] = 1;
            if (mine) { c['bingo.won'] = 1; p.wins = (p.wins || 0) + 1; if (p.wins === 4) c['bingo.four'] = 1; if (mine === e.wins.length) c['bingo.solo'] = 1; if (e.pat === 'cover' && !e.strip) { c['bingo.cover'] = 1; if (G.called.length <= 56) c['bingo.c56'] = 1; } if (/^hard/.test(e.pat)) c['bingo.hard'] = 1; if (!e.strip && !G.S.games[e.i].cont && e.balls <= 12) c['bingo.quick'] = 1; if (w.some(q => q.pot)) c['bingo.pot'] = 1; }
            const set = { 'bingo.sessions': [this.sess] }; if (mine && !e.strip) set['bingo.pats'] = [e.pat]; if (w.some(q => q.pot)) set['bingo.pots'] = [e.strip]; if (Object.keys(c).length) facts[p.pid] = { c, set }; }
          if (Object.keys(facts).length) out.push({ t: 'ach', id: `${this.id}:${this.n}:${e.i}`, facts }); }
      } else if (e.t === 'over') { if (!this.free && G.S.pages.length > 1) { const facts = {}; for (const p of folk) if (!p.late && BG.cardsOf(this.sess, p.packs || {}).length) facts[p.pid] = { c: { 'bingo.book': 1 }, set: {} }; if (Object.keys(facts).length) out.push({ t: 'ach', id: `${this.id}:${this.n}:over`, facts }); } out.push(this.party ? Object.assign({}, e, { party: this.playing().map(p => ({ pid: p.pid, name: p.name, won: p.won || 0, games: p.wins || 0 })) }) : e);
      } else { if (e.t === 'game' && !alone) this.last = e; out.push(e); } }
    return out;
  }
  action(pid, m) {
    const p = this.players.get(pid); if (!p) return 'You are not in this hall.'; if (this.party) return this.partyAct(p, m);
    switch (m.a) {
      case 'look': return null;
      case 'paper': { // your packs for a whole session
        if (this.inRound()) return 'A session is already going.'; const no = this.noSess(p, m.sess); if (no) return no;
        const { packs, x, paper, cost } = this.priceOf(p, m); if (!(paper > 0)) return 'Pick some paper first.'; if (Math.abs(cost - (+m.paid || 0)) > .005) return 'The price of that paper changed. Try again.';
        this.free = false; p.wins = 0; p.packs = packs; p.x = x; if (m.pots) this.pots = BG.cleanPots(m.pots); this.begin(m.sess); return null;
      }
      case 'next': { if (!this.inRound()) return null; this.broadcast(this.settle(this.g.step())); return null; }
      case 'tool': return this.tool(p, m);
      default: return 'Unknown action.';
    }
  }
  noSess(p, sess) { const S = BG.SESSIONS[sess], lk = S && !p.all && E.lockOf(p.lvl, 'bingo', sess, p.keys); return !S ? 'No such session.' : lk ? `${S.name} opens at level ${S.lvl}.` : null; }
  priceOf(p, m) { const packs = BG.cleanPacks(m.sess, m.packs), x = BG.cleanX(m.sess, m.x, k => p.all || !E.lockOf(p.lvl, 'bingo', k, p.keys)), paper = BG.costOf(m.sess, packs, this.T.min); return { packs, x, paper, cost: money(paper + BG.xCost(x, this.T.min)) }; }

  // ---------- with friends ----------
  partyView() { return { leader: this.party.leader, pub: this.isPublic, code: this.code, max: PARTY.max, sess: this.pick, pace: this.pace, paused: this.paused, soon: this.soon ? Math.max(0, this.soon.at - this.clock.now()) : null, on: this.inRound(),
    who: this.humans().map(p => { const L = p.ready || p.pick, sess = p.ready && p.ready.late ? this.sess : this.pick, cards = p.in ? BG.cardsOf(this.sess, p.packs) : BG.cardsOf(sess, L.packs); return { pid: p.pid, name: p.name, avatar: p.avatar, lvl: p.lvl, pr: p.pr || 0, cos: p.cos, on: p.connected, away: !!p.away, ready: !!p.ready, late: !!(p.ready && p.ready.late), in: !!p.in, n: cards.length, cols: BG.COLORS.filter(c => cards.includes(c)), x: BG.POTS.concat('lb').filter(k => (p.in ? p.x : L.x)[k]), shut: Object.keys(BG.SESSIONS).filter(k => this.noSess(p, k)) }; }) }; }
  tell(skip) { if (!this.party) return; const v = this.partyView(); for (const p of this.humans()) if (p.connected && p.pid !== skip) this.out({ t: 'party', p: v, mine: this.mine(p.pid) }, p.pid); }
  spOver() { const G = this.g; return !!(G && G.race && G.race.k === 'sp' && G.race.over); }
  mine(pid) { // what one player has going, and the running total of everything the hall has paid them
    const p = this.players.get(pid); if (!p) return null; const G = this.g; return { tot: p.tot, nonce: p.nonce, ready: p.ready, in: !!p.in, packs: p.packs, x: p.x, paid: p.paid || 0, won: p.won || 0, games: p.wins || 0,
      worth: money((p.ready ? p.ready.cost : 0) + (p.in && this.inRound() ? BG.worthFrom(this.sess, p.packs, p.x, G.plan, G.phase === 'call' ? G.k : G.k + 1, this.T.min, this.spOver()) : 0)) };
  }
  runView(pid) { // a session that's going, for somebody who walks in or comes back
    const G = this.g, g = G.game, H = G.hands.find(h => h.id === pid), dn = g && g.strip === 'dn'; return { plan: G.plan, k: G.k, last: this.last, phase: G.phase, called: G.called.slice(), wild: G.wild >= 0 ? G.wild : null, wins: this.wins, lucky: G.lucky || null, pots: Object.assign({}, this.pots), folks: this.hall.length + this.playing().length, room: G.S.room, b: this.b, near: this.near(),
      cards: H && !dn ? G.cardsFor(pid) : [], off: H && !dn ? Array.from({ length: H.n }, (_, i) => !!G.done[H.from + i]) : [], strip: G.stripsFor(pid), raceOver: !!(G.race && G.race.over) };
  }
  partyAct(p, m) {
    const lead = this.party.leads(p.pid); if (p.away || p.missed) { p.missed = 0; if (p.away) { p.away = false; this.tell(); } }
    switch (m.a) {
      case 'look': case 'here': return null;
      case 'sync': this.out({ t: 'party', p: this.partyView(), mine: this.mine(p.pid) }, p.pid); return null;
      case 'pick': { if (m.w != null) p.worth = +m.w || 0; if (p.ready) return null; const s = this.inRound() && !p.in && m.late ? this.sess : this.pick; p.pick = { packs: BG.cleanPacks(s, m.packs), x: BG.cleanX(s, m.x, k => !E.lockOf(p.lvl, 'bingo', k, p.keys)) }; this.soonTell(); return null; }
      case 'paper': {
        if (p.ready) return p.ready.nonce === m.nonce ? null : 'You already have your paper.'; if (p.in && this.inRound()) return 'You’re still playing this session.'; if (!m.nonce || p.nonce === m.nonce) return 'That paper was already sold.';
        const late = !!m.late, sess = late ? this.sess : this.pick; if (late && !this.inRound()) return 'That session is over. Pick paper for the next one.'; if (m.sess !== sess) return 'The session changed. Look at the prices again.'; const no = this.noSess(p, sess); if (no) return no;
        let { packs, x, paper, cost } = this.priceOf(p, m); if (!(paper > 0)) return 'Pick some paper first.'; if (late) { const L = BG.lateCost(sess, packs, x, this.g.plan, this.g.k, this.T.min); if (!L) return 'This is the last page. You’re in for the next session.'; cost = L.cost; x = L.x; }
        if (Math.abs(cost - (+m.paid || 0)) > .005) return 'The price of that paper changed. Try again.'; p.nonce = String(m.nonce).slice(0, 24); p.ready = { cost, packs, x, late, nonce: p.nonce }; p.pick = { packs, x }; this.tell(); if (late) this.quickly(); else this.check(); return null;
      }
      case 'unready': if (!p.ready) return null; if (this.soon && !p.ready.late) return 'The session is starting.'; this.giveBack([p]); this.tell(); this.check(); return null;
      case 'sess': { if (!lead) return 'The party leader picks the session.'; if (this.soon) return 'The session is starting.'; if (!BG.SESSIONS[m.sess]) return 'No such session.'; for (const q of this.humans()) { const no = this.noSess(q, m.sess); if (no) return q === p ? no : `${q.name} hasn’t opened ${BG.SESSIONS[m.sess].name} yet: it opens at level ${BG.SESSIONS[m.sess].lvl}.`; }
        if (m.sess === this.pick) return null; this.pick = m.sess; this.giveBack(this.humans().filter(q => q.ready && !q.ready.late), 'sess'); for (const q of this.humans()) if (!q.ready) q.pick = { packs: BG.cleanPacks(m.sess, q.pick.packs), x: BG.cleanX(m.sess, q.pick.x) }; this.tell(); return null; }
      case 'stage': { if (!lead) return 'The party leader picks the stage.'; if (this.inRound() || this.soon) return 'Finish this session first.'; const i = Math.max(0, Math.min(E.PROG.tiers.length - 1, m.i | 0)); if (m.w != null) p.worth = +m.w || 0; if (i === this.tierIdx) return null;
        for (const q of this.humans()) if (!E.canSit(i, q.worth, q.perks)) return `Stage ${i + 1} needs $${E.stageNeed(i, q.perks).toLocaleString('en-US')}. ${q === p ? 'You don’t have' : `${q.name} doesn’t have`} that yet.`;
        this.giveBack(this.humans().filter(q => q.ready)); this.setStage(i); for (const q of this.humans()) if (q.connected) this.out({ t: 'joined', snap: this.snapshot(q.pid), moved: true }, q.pid); return null; }
      case 'pace': if (!lead) return 'The party leader sets the pace.'; if (!(m.pace in PACES)) return null; this.pace = m.pace; this.tell(); this.pump(); return null;
      case 'pause': if (!lead) return 'Only the party leader can pause the hall.'; if (!this.inRound()) return null; this.paused = !!m.on; this.beatAt = this.clock.now(); this.tell(); this.pump(); return null;
      case 'go': if (!lead) return 'The party leader starts the session.'; if (this.inRound() || this.soon) return null; if (!this.humans().some(q => q.ready)) return 'Nobody has paper yet.'; this.countdown(); return null;
      case 'next': if (!this.inRound() || (m.b | 0) !== this.b) return null; this.done.add(p.pid); this.pump(); return null;
      case 'shout': if (!this.shouters.delete(p.pid)) return null; for (const q of this.humans()) if (q.connected && q !== p) this.out({ t: 'shout', pid: p.pid }, q.pid); return null;
      default: return 'Unknown action.';
    }
  }
  soonTell() { if (this.tellT) return; this.tellT = this.clock.set(() => { this.tellT = null; this.tell(); }, 200); } // picking paper is a lot of clicks: the others see it a moment later
  giveBack(L, why) { for (const p of L) if (p.ready) { p.tot = money(p.tot + p.ready.cost); const amount = p.ready.cost; p.ready = null; if (p.connected) this.out({ t: 'back', amount, tot: p.tot, why }, p.pid); } }
  // Everyone here has their paper: three seconds to find your seat, and the balls start. Somebody alone doesn't wait.
  check() { if (this.inRound() || this.soon) return; const here = this.party.here(); if (here.length && here.every(p => p.ready)) this.countdown(); }
  countdown() { const ms = this.party.here().length > 1 ? PARTY.soon : 0; if (!ms) return this.open(); this.soon = { at: this.clock.now() + ms }; this.tell(); this.soonT = this.clock.set(() => this.open(), ms); }
  open() {
    this.soon = null; const L = this.humans().filter(p => p.ready); if (!L.length) return this.tell(); for (const p of this.humans()) this.sit(p, p.ready); this.sess = this.pick; this.paused = false; this.begin(this.sess); this.tell(); this.beat();
  }
  sit(p, r, late) { p.in = !!r; p.packs = r ? r.packs : {}; p.x = r ? r.x : {}; p.paid = r ? r.cost : 0; p.won = 0; p.wins = 0; p.late = !!late; p.ready = null; p.missed = 0; }
  // Friends who bought the rest of the book sit down between two pages: regulars give up as many cards, so the odds stay what they are.
  seatLate() {
    const G = this.g, L = this.humans().filter(p => p.ready && p.ready.late); if (!L.length || G.nextPage() !== G.k + 1) return []; let n = 0; const real = {}, add = {};
    for (const p of L) { this.sit(p, p.ready, true); n += BG.cardsOf(this.sess, p.packs).length; for (const k of BG.POTS) if (p.x[k]) real[k] = (real[k] || 0) + p.x[k]; } this.hall = BG.makeRoom(this.hall, this.sess, n);
    for (const k in real) if (G.plan.includes(k)) BG.takeStrips(this.hall, k, real[k]); else add[k] = BG.SPECIAL[k].strips - real[k]; this.strips(add); this.fillPots(real);
    G.reseat(this.hands(this.playing().map(p => ({ id: p.pid, real: true, packs: p.packs, x: p.x })))); return [{ t: 'late', pids: L.map(p => p.pid), names: L.map(p => p.name), plan: G.plan, k: G.k, lucky: G.lucky || null, hall: this.hallView(), folks: this.hall.length + this.playing().length, room: G.S.room, pots: Object.assign({}, this.pots) }];
  }
  // One beat for everybody: a page, a game, a ball or a bingo. Then the hall waits until they've all seen it (pump).
  beat() {
    const G = this.g; if (!G) return; const evs = G.phase === 'call' ? [] : this.seatLate(); evs.push(...this.settle(G.step())); const w = evs.filter(e => e.t === 'bingo'); this.b++; this.done.clear(); this.wkey = ''; this.beatAt = this.clock.now(); this.kind = w.length ? 'bingo' : evs.some(e => e.t === 'game') ? 'game' : 'ball'; this.shouters = new Set(w.flatMap(e => e.wins.map(x => x.id)).filter(id => this.players.has(id)));
    this.broadcast(evs); if (evs.some(e => e.t === 'late')) this.tell(); if (G.phase === 'over') this.closeBook(); else this.pump();
  }
  closeBook(cut) { this.clock.clear(this.tm); this.g = null; this.paused = false; if (cut) this.broadcast([{ t: 'over', cut: true, party: [] }]); this.giveBack(this.humans().filter(p => p.ready && p.ready.late)); for (const p of this.humans()) { p.in = false; p.packs = {}; p.x = {}; } const now = this.clock.now(); for (const p of this.humans()) if (!p.connected && now - p.offAt >= PARTY.hold) this.leave(p.pid); this.tell(); this.check(); }
  waiting() { return this.playing().filter(p => p.connected && !p.away && !this.done.has(p.pid)); }
  // Is it time for the next beat? When everyone has seen this one, or the pace or their time says so.
  pump() {
    this.clock.clear(this.tm); this.tm = null; if (!this.inRound()) return; if (!this.party.here().length) return this.nod(); if (this.paused) return;
    const age = this.clock.now() - this.beatAt, W = this.waiting(), ms = PACES[this.pace], ball = this.kind === 'ball', live = this.playing().some(p => p.connected), floor = !live ? BEAT.empty : ball ? Math.max(ms, BEAT.min) : 0, cap = ball ? (ms ? ms + BEAT.slack : BEAT.ball) : BEAT[this.kind], at = t => { this.tm = this.clock.set(() => this.pump(), Math.max(1, t - age)); };
    if (!W.length ? age >= floor : age >= cap) { if (ball && !ms) for (const p of W) if (++p.missed >= 2) p.away = true; for (const p of this.playing()) if (this.done.has(p.pid)) p.missed = 0; if (W.some(p => p.away)) this.tell(); return this.beat(); }
    if (!W.length) return at(floor); const key = W.map(p => p.pid).join(); if (age >= BEAT.tell && key !== this.wkey && (!ball || !ms)) { this.wkey = key; for (const q of this.humans()) if (q.connected) this.out({ t: 'wait', b: this.b, pids: W.map(p => p.pid), left: cap - age }, q.pid); }
    at(age < BEAT.tell && cap > BEAT.tell ? BEAT.tell : cap);
  }
  nod() { if (!this.napT) this.napT = this.clock.set(() => { this.napT = null; if (!this.party.here().length) for (const p of this.humans()) this.leave(p.pid); }, PARTY.nap); } // nobody is connected: the balls wait for the first one back
  wake() { if (this.napT) { this.clock.clear(this.napT); this.napT = null; this.beatAt = this.clock.now(); } this.pump(); }
  // Nobody who's here has a card on this page any more, and a friend is waiting to sit down: play it out and turn to theirs
  quickly() { if (!this.inRound() || this.playing().length) return; const L = this.humans().some(p => p.ready && p.ready.late); if (!L) return this.closeBook(true); this.g.finishPage(); this.beat(); }
  leaveParty(p, more) {
    let won = 0, refund = p.ready ? p.ready.cost : 0; const G = this.g, pid = p.pid, evs = []; p.ready = null;
    if (p.in && this.inRound()) {
      const began = G.called.length > 0, next = G.nextPage(), rest = !began ? Math.max(0, G.k) : next < 0 ? G.plan.length : next; refund += BG.worthFrom(this.sess, p.packs, p.x, G.plan, rest, this.T.min);
      const F = G.fork(); if (began) for (const e of F.finishPage(v => this.settle(v, F, p))) { if (e.pay && e.pay[pid]) won += e.pay[pid]; if (e.t === 'xp' || e.t === 'ach') evs.push(e); }
      const H = G.hands.find(h => h.id === pid); if (H) { const b = this.regular(p.packs, p.x); H.id = b.id; H.real = false; } // a regular takes over your cards
    }
    won = money(won); refund = money(refund); p.tot = money(p.tot + won + refund); this.players.delete(pid); if (this.party.owner === pid) this.party.owner = this.party.leader || [...this.players.keys()][0] || null; if (!this.players.size) { this.emptySince = this.clock.now(); this.clearTimer(); }
    this.onLeft(pid, 0, Object.assign({ cash: money(won + refund), won, refund, tot: p.tot, evs }, more)); if (!this.players.size) return;
    this.tell(); if (this.inRound()) { this.broadcast([{ t: 'hall', hall: this.hallView(), folks: this.hall.length + this.playing().length, pots: Object.assign({}, this.pots) }]); if (!this.playing().length) this.quickly(); else this.pump(); } else this.check();
  }
  // ---------- the test tools: only in a hall of your own, which runs in your own page ----------
  tool(p, m) {
    const G = this.g, me = p.pid, run = (stop, max) => { const evs = []; for (let k = 0; k < max; k++) { evs.push(...this.settle(this.g.step())); if (this.g.phase !== 'call' || stop()) break; } this.broadcast(evs); return null; }, near = () => (G.near(me) || { n: 99 }).n;
    if (m.do === 'all') { p.all = true; return null; }
    if (m.do === 'goto') { // start at any game, on a fresh page, with free paper
      const packs = BG.cleanPacks(m.sess, m.packs); if (!BG.cardsOf(m.sess, packs).length) packs.blue = 1; const x = BG.cleanX(m.sess, m.x); if (BG.SPECIAL[m.i] && m.i !== 'lb') x[m.i] = x[m.i] || 1; this.free = true; if (m.pots) this.pots = BG.cleanPots(m.pots); p.packs = packs; p.x = x; this.begin(m.sess); const at = m.i === 'sp' ? this.g.plan.findIndex(q => typeof q === 'number' && this.g.S.games[q].page === 6) : this.g.plan.indexOf(m.i === 'dn' ? 'dn' : Math.max(0, Math.min(this.g.S.games.length - 1, m.i | 0))); this.g.k = Math.max(0, at) - 1; this.broadcast(this.settle(this.g.step())); return null; }
    if (!this.inRound()) return 'Start a session first.'; if (m.do === 'coming') { this.send(me, [{ t: 'coming', list: G.bag.slice(0, 15) }]); return null; }
    if (G.phase !== 'call') return 'Wait for the next game to begin.';
    if (m.do === 'balls') return run(() => false, Math.max(1, Math.min(75, m.n | 0)));
    if (!G.called.length && G.game.wild) { const evs = this.settle(G.step()); this.broadcast(evs); }
    if (m.do === 'near') { G.first(G.needs(me).slice(1)); return near() <= 1 ? null : run(() => near() <= 1, 60); }
    if (m.do === 'win') { G.first(G.needs(me)); return run(() => false, 75); }
    if (m.do === 'pot') { if (!G.race || G.race.over || !G.stripNeeds(me).length) return 'You need a strip in play: start at Game 8 or at the Summit Pot.'; const need = G.stripNeeds(me); if (G.called.length + need.length > G.race.D.balls) return 'Too many balls are out already.'; G.first(need); const R = G.race; let evs = []; for (let k = 0; k < 90 && !R.over && G.phase !== 'over'; k++) evs.push(...this.settle(G.step())); this.broadcast(evs); return null; }
    if (m.do === 'lucky') { if (!(p.x && p.x.lb)) return 'You need a Lucky Ball ticket.'; const need = G.needs(me); if (!need.length || G.isStrip) return 'Not in this game.'; G.lucky = need[need.length - 1]; this.broadcast([{ t: 'lucky', n: G.lucky }]); G.first(need); return run(() => false, 75); }
    return 'Unknown tool.';
  }
  clearTimer() { this.g = null; for (const k of ['tm', 'soonT', 'napT', 'tellT']) if (this[k]) { this.clock.clear(this[k]); this[k] = null; } this.soon = null; }
  adminView(n = 40) { return { id: this.id, code: this.code, game: 'bingo', name: this.name, variant: BG.sessOf(this.sess).name, min: this.T.min, max: this.T.max, solo: this.solo, isPublic: this.isPublic, phase: this.inRound() ? 'turn' : 'idle', rounds: this.n, luck: 0, luckP: {}, force: null, players: this.humans().map(p => ({ pid: p.pid, name: p.name, chips: 0, connected: p.connected, seats: [] })), log: this.log.slice(-n) }; }
  adminCmd(c) { if (c.op === 'close') { for (const q of [...this.players.keys()]) this.leave(q); return null; } return 'Not in the bingo hall.'; }
}

// ---------- friends ----------
// A player's friend code comes from their player id: 8 letters and numbers, the same on every computer, shown as ABCD-EFGH.
const FR_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', FR_MAX = 200;
function friendCode(pid) {
  let a = 0x811c9dc5, b = 0x9747b28c; const s = String(pid || '');
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822507) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
  let out = ''; for (let i = 0; i < 8; i++) out += FR_CHARS[(i < 6 ? a >>> (i * 5) : b >>> ((i - 6) * 5)) & 31]; return out;
}
const cleanCode = c => String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
const FR_DOING = ['slots', 'solo', 'poker-lobby'];
const okPid = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(x);

const giftMsg = (pid, l) => pid + '\n' + l.join('\n');
class Lobby {
  constructor(clock, opts) {
    this.clock = clock; this.opts = opts || {}; this.tables = new Map(); this.byCode = new Map();
    this.conns = new Map(); this.secrets = new Map(); this.refunds = new Map(); this.where = new Map(); this.n = 0;
    this.sl = {}; for (const k of Object.keys(E.SLOT_MACHINES)) this.sl[k] = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand, n: 0 }; this.slWins = []; this.slAt = 0; this.slT = null; // slot machine meters and recent big wins
    this.bp = {}; for (const k of BG.POTS) this.bp[k] = { v: BG.SPECIAL[k].seed, n: 0 }; this.bpWins = []; this.bpAt = 0; this.bpT = null; // the bingo hall's two pots, in minimums, and who won them last
    this.reps = new Map(); this.adminFails = 0; this.hot = null; this.boost = null; this.shut = []; this.banned = new Set(); this.muted = new Set(); this.dues = new Map(); /* what a bingo hall owes players who were gone when it closed */ this.oops = []; /* what the dev panel can set: extra XP, closed games, who's out, who's quiet; and errors players' games ran into */ this.frReq = new Map(); /* friend requests waiting, per player (kept in memory only) */ // players' reports to the developer console; today's hot number override
  }
  code() { let c; do { c = ''; for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; } while (this.byCode.has(c)); return c; }
  hello(m, send) {
    const pid = String(m.pid || '').slice(0, 64), secret = String(m.secret || '').slice(0, 128);
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(pid) || secret.length < 16) return { err: 'Bad identity.' };
    const known = this.secrets.get(pid);
    if (known && known !== secret) return { err: 'That player id belongs to someone else.' }; if (this.banned.has(pid)) return { err: 'The casino isn’t open to you right now.' };
    this.secrets.set(pid, secret);
    const prev = this.conns.get(pid); if (prev && prev.send !== send) prev.send({ t: 'kicked', msg: 'You connected from another window.' });
    this.conns.set(pid, { send, name: cleanName(m.name), avatar: cleanAvatar(m.avatar), lvl: cleanLvl(m.lvl), pr: cleanPr(m.pr), perks: E.cleanPerks(m.perks, cleanPr(m.pr)), gr: giftRoom(m.gr), keys: E.cleanKeys(m.keys, cleanPr(m.pr), E.cleanPerks(m.perks, cleanPr(m.pr))).concat(E.cleanOpen(m.open)), gift: this.giftOf(pid, m.gift), cos: E.cleanCos(m.cos, cleanLvl(m.lvl), cleanPr(m.pr), this.giftOf(pid, m.gift)), card: cleanCard(m.card), xv: m.xv | 0, friends: prev ? prev.friends : null, doing: null });
    const refund = this.refunds.get(pid) || 0; this.refunds.delete(pid);
    const tid = this.where.get(pid); const t = tid && this.tables.get(tid);
    const due = this.dues.get(pid); this.dues.delete(pid); if (t && t.game === 'bingo') { const q = t.players.get(pid); if (q) { q.perks = this.conns.get(pid).perks; q.keys = this.conns.get(pid).keys; q.cos = this.conns.get(pid).cos; } }
    send({ t: 'welcome', pid, now: this.clock.now(), refund: money(refund), due, at: t ? t.id : null, hot: this.hot, boost: this.boostNow(), shut: this.shut }); send(this.slView()); send(this.bpView());
    if (t) { const q = t.players.get(pid); if (q) q.xv = m.xv | 0; const r = t.join({ pid }, 0); if (r.ok) send({ t: 'joined', snap: r.snap }); }
    return { ok: true, pid };
  }
  // Cosmic cosmetics are only ever given, and every gift is signed by the server for one player ({ l: what, s: signature }); a list that
  // doesn't match its signature counts for nothing. Tables inside the page (solo, the test build) have nobody to fool and take it as it is.
  giftOf(pid, g) { const l = g && Array.isArray(g.l) ? g.l.filter(x => typeof x === 'string' && x.length <= 40).slice(0, 90) : []; if (!l.length || (this.opts.checkGift && !this.opts.checkGift(giftMsg(pid, l), String(g.s || '')))) return []; return l.filter(E.giftKnown); }
  send(pid, msg) { const c = this.conns.get(pid); if (c) try { c.send(msg); } catch (e) { /* closed */ } }
  disconnect(pid, send) {
    const c = this.conns.get(pid); if (!c || (send && c.send !== send)) return;
    this.conns.delete(pid);
    const t = this.tables.get(this.where.get(pid)); if (t) t.disconnect(pid);
    this.frPush(pid);
  }
  list() { return [...this.tables.values()].filter(t => t.isPublic && !t.solo).map(t => t.summary()).sort((a, b) => b.seated - a.seated).slice(0, 100); }
  makeTable(opts) {
    if (this.tables.size >= (this.opts.maxTables || 300)) return null;
    const id = 't' + (++this.n) + Math.random().toString(36).slice(2, 7), code = opts.code || this.code();
    const t = opts.game === 'bingo' ? new BingoHall(Object.assign({}, opts, { id, code }), this.clock) : opts.game === 'poker' ? new PokerTable(Object.assign({}, opts, { id, code }), this.clock) : new Table(Object.assign({}, opts, { id, code }), this.clock);
    t.out = (msg, pid) => this.send(pid, msg);
    t.onLeft = (pid, chips, more) => {
      this.where.delete(pid); this.frPush(pid);
      if (this.conns.has(pid)) this.send(pid, Object.assign({ t: 'left', chips, table: t.id }, more || {})); else if (more && more.tot != null) this.dues.set(pid, Object.assign({ table: t.id }, more));
      else this.refunds.set(pid, money((this.refunds.get(pid) || 0) + chips));
    };
    if (t.party) t.pot$ = { vals: () => ({ dn: this.bp.dn.v, sp: this.bp.sp.v }), buy: real => { for (const k in real) this.bp[k].v = Math.min(BG.POT_MAX, Math.round((this.bp[k].v + real[k] * BG.SPECIAL[k].grow) * 1e4) / 1e4); if (Object.keys(real).length) this.bpOut(); }, hit: (k, amount, name) => { this.potHit(k, amount, name); this.bpOut(true); } }; // halls with friends play for the casino's own pots
    this.tables.set(id, t); this.byCode.set(code, id); return t;
  }
  handle(pid, m) {
    const c = this.conns.get(pid); if (!c) return;
    const reply = msg => this.send(pid, msg), err = msg => reply({ t: 'error', msg, re: m.t });
    const cur = this.tables.get(this.where.get(pid));
    switch (m.t) {
      case 'ping': return reply({ t: 'pong', now: this.clock.now() });
      case 'list': return reply({ t: 'tables', list: this.list() });
      case 'sl': return this.slMsg(c, m);
      case 'bp': return this.bpMsg(c, m);
      case 'rep': { // what a player's game reports for the developer console: money, where they are, their solo table
        const r = m && typeof m === 'object' ? m : {}; const num = x => (typeof x === 'number' && isFinite(x) ? money(x) : 0);
        this.reps.set(pid, { at: this.clock.now(), cash: num(r.cash), chips: num(r.chips), debt: num(r.debt), savings: num(r.savings), save: cleanText(r.save).slice(0, 32), game: cleanText(r.game).slice(0, 8), solo: r.solo && typeof r.solo === 'object' ? r.solo : null });
        return;
      }
      case 'adminAuth': {
        if (!this.opts.checkAdmin || c.badKey > 4 || this.adminFails > 500) return reply({ t: 'adminAuth', ok: false });
        const key = String(m.key || ''), ok = !!this.opts.checkAdmin(key); if (!ok) { this.adminFails++; c.badKey = (c.badKey || 0) + 1; } else { c.admin = true; c.sign = this.opts.signGift ? this.opts.signGift(key) : () => ''; }
        return reply({ t: 'adminAuth', ok, gifts: ok && !!c.sign });
      }
      case 'adm': if (!c.admin) return err('Not allowed.'); return reply(Object.assign({ t: 'adm', re: m.op }, this.adminCmd(pid, m)));
      case 'oops': { // a player's game ran into an error: keep the last ones for Danny (what and where, nothing about the player)
        if ((c.oopsN = (c.oopsN || 0) + 1) > 20) return; return this.addOops(m.msg, m.at, m.v); }
      case 'profile': { c.name = cleanName(m.name); c.avatar = cleanAvatar(m.avatar); if (m.lvl != null) c.lvl = cleanLvl(m.lvl); if (m.pr != null) { c.pr = cleanPr(m.pr); c.perks = E.cleanPerks(m.perks, c.pr); c.gr = giftRoom(m.gr); c.keys = E.cleanKeys(m.keys, c.pr, c.perks).concat(E.cleanOpen(m.open)); } if (m.gift) c.gift = this.giftOf(pid, m.gift); if (m.cos) c.cos = E.cleanCos(m.cos, c.lvl, c.pr, c.gift); if (m.card) c.card = cleanCard(m.card);
        const p = cur && cur.players.get(pid); if (p && p.gr != null && c.gr != null) p.gr = c.gr;
        const cosNew = p && m.cos && JSON.stringify(p.cos) !== JSON.stringify(c.cos);
        if (p && ((m.lvl != null && p.lvl !== c.lvl) || (p.pr || 0) !== (c.pr || 0) || cosNew)) { p.lvl = c.lvl; p.pr = c.pr || 0; if (m.cos) p.cos = c.cos; cur.broadcast(cur.game === 'poker' ? [{ t: 'seat', seat: p.seat, p: cur.seatView(p.seat) }] : [{ t: 'player', p: cur.playerView(p) }]); if (cur.tell) cur.tell(); }
        this.frPush(pid); return; }
      case 'fr': return this.frMsg(pid, c, m);
      case 'emote': { // a reaction over your name plate, seen by everyone at your table
        const it = E.EMOTES.find(x => x.id === m.e), now = this.clock.now(); if (!it || !cur || (it.how && it.how.lvl > c.lvl && !c.pr) || (it.dev && !(c.gift || []).includes(it.how.gift))) return;
        if (c.emoteAt != null && now - c.emoteAt < 1200) return; c.emoteAt = now;
        const to = cur.game === 'poker' ? cur.humans().filter(x => x.connected).map(x => x.pid) : [...cur.players.values()].filter(x => x.connected).map(x => x.pid);
        for (const q of to) this.send(q, { t: 'emote', pid, e: it.id }); return; }
      case 'pcard': { // another player's public card: someone at your table, a friend, or yourself
        const q = String(m.pid || ''), qc = this.conns.get(q), sameT = cur && this.where.get(q) === cur.id;
        if (qc && (q === pid || sameT || this.mutual(pid, q))) return reply({ t: 'pcard', pid: q, name: qc.name, avatar: qc.avatar, lvl: qc.lvl, pr: qc.pr || 0, cos: qc.cos, card: qc.card, code: friendCode(q), friend: this.mutual(pid, q) });
        const bs = cur && cur.game === 'poker' && cur.seats.findIndex(x => x && x.bot && x.pid === q);
        if (bs != null && bs >= 0) { const v = cur.seatView(bs); return reply({ t: 'pcard', pid: q, bot: true, name: v.name, avatar: v.avatar, lvl: v.lvl, cos: v.cos }); }
        return reply({ t: 'pcard', pid: q, gone: true }); }
      case 'find': { // a join code, looked up before anyone's chips move
        const t = this.tables.get(this.byCode.get(String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))); if (!t || t.solo) return err('No table has that code.');
        return reply({ t: 'found', table: Object.assign(t.summary(), { code: t.code }) }); }
      case 'create': case 'join': {
        if (cur) return err('Leave your current table first.');
        let t;
        if (m.t === 'create') {
          if (m.game === 'poker' && m.solo) return err('Poker tables are online: connect to the casino to play.');
          if (m.game === 'bingo' && !(m.solo && this.opts.allowSolo) && !m.pv) return err('Your game needs an update to play bingo with friends. Refresh the page, or restart the app.');
          if (E.PROG.closed.includes(m.game) || this.shut.includes(m.game)) return err('That game is closed for now.');
          const no = seatErr(c, m.game, m.rules && m.rules.variant, m.limitIdx | 0, m); if (no) return err(no);
          const again = m.game === 'bingo' && !m.solo && /^[A-HJ-NP-Z2-9]{6}$/.test(String(m.again || '')) ? m.again : null; t = again && this.tables.get(this.byCode.get(again)); if (t && (!t.party || t.tierIdx !== (m.limitIdx | 0))) return err('That party has closed.'); // the server restarted: the first of a party to come back opens it again under the same code, the others walk in
          if (!t) t = this.makeTable({ game: m.game, name: m.name, isPublic: !!m.isPublic, limitIdx: m.limitIdx | 0, rules: m.rules, code: again, solo: !!(this.opts.allowSolo && m.solo) });
          if (!t) return err('The casino is full right now. Try again soon.'); if (again && m.lead && t.party) t.party.owner = pid;
        } else {
          const id = m.code ? this.byCode.get(String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, '')) : m.id;
          t = this.tables.get(id);
          if (!t || t.solo || (!t.isPublic && !m.code)) return err(m.code ? 'No table has that code.' : 'That table has closed.'); if (t.party && !m.pv) return err('Your game needs an update to play bingo with friends. Refresh the page, or restart the app.');
          const no = t.players.has(pid) ? null : seatErr(c, t.game, t.rules && t.rules.variant, t.game === 'poker' ? t.tierIdx : t.limitIdx, m); if (no) return err(no);
        }
        const r = t.join({ pid, name: c.name, avatar: c.avatar, lvl: c.lvl, pr: c.pr, perks: c.perks, gr: c.gr, keys: c.keys, cos: c.cos, gift: c.gift, xv: c.xv, worth: m.worth, seat: m.seat == null ? null : m.seat | 0 }, m.buyIn);
        if (r.err) { if (!t.players.size && m.t === 'create') this.drop(t); return err(r.err); }
        this.where.set(pid, t.id); this.frPush(pid); return reply({ t: 'joined', snap: r.snap });
      }
      case 'leave': if (cur) cur.leave(pid); return;
      case 'act': {
        if (!cur) return err('You are not at a table.');
        const e = cur.action(pid, m); if (e) reply({ t: 'error', msg: e, re: m.t, a: m.a, nonce: m.nonce }); return;
      }
      case 'chat': {
        if (!cur) return;
        const text = cleanText(m.text); if (!text) return; if (this.muted.has(pid)) return err('You can’t chat right now.');
        const msg = { t: 'chat', pid, name: c.name, text, at: this.clock.now() };
        cur.chat.push(msg); if (cur.chat.length > 60) cur.chat.shift();
        for (const p of cur.players.values()) if (p.connected) this.send(p.pid, msg);
        return;
      }
      case 'pty': { if (!cur || !cur.party) return err('You’re not in a party.'); const e = cur.party.cmd(pid, m); if (e) err(e); return; }
      case 'jp': return; // games from before 2.0.1 still report the Altitude Jackpot, which is gone
      default: return err('Unknown message.');
    }
  }
  // ---------- friends ----------
  // Each player's game keeps their own friends list and tells the server who is on it ('sync'). Two players only see
  // each other (online, where they are, their table's join code) when both lists hold the other. Requests and invites
  // only reach players who are online; nothing is kept on disk.
  mutual(a, b) { const A = this.conns.get(a), B = this.conns.get(b); return !!(A && B && A.friends && B.friends && A.friends.has(b) && B.friends.has(a)); }
  frInfo(pid) { const c = this.conns.get(pid); return c ? { pid, code: friendCode(pid), name: c.name, avatar: c.avatar, lvl: c.lvl, pr: c.pr || 0, cos: c.cos } : null; }
  tableInfo(t) { return Object.assign({}, t.summary(), { code: t.code, players: undefined }); }
  frView(pid, viewer) {
    if (!this.mutual(pid, viewer)) return { pid, on: false };
    const c = this.conns.get(pid), t = this.tables.get(this.where.get(pid)), at = t && !t.solo ? this.tableInfo(t) : null;
    if (at) at.full = at.seated >= at.seats; return Object.assign(this.frInfo(pid), { on: true, doing: at ? null : c.doing, at });
  }
  frPush(pid) { // tell everyone who lists this player how they are doing now
    for (const [q, c] of this.conns) if (q !== pid && c.friends && c.friends.has(pid)) this.send(q, { t: 'fr', op: 'pres', list: [this.frView(pid, q)] });
  }
  frReqs(pid) { return this.frReq.get(pid) || this.frReq.set(pid, new Map()).get(pid); }
  frMsg(pid, c, m) {
    const reply = msg => this.send(pid, Object.assign({ t: 'fr' }, msg)), err = msg => reply({ op: 'err', msg });
    const other = okPid(m.pid) ? m.pid : null;
    switch (m.op) {
      case 'sync': { // the player's whole list: who they want to see
        const ids = Array.isArray(m.ids) ? m.ids.filter(okPid).slice(0, FR_MAX) : [];
        c.friends = new Set(ids); c.friends.delete(pid);
        reply({ op: 'pres', all: true, list: ids.map(f => this.frView(f, pid)), reqs: [...this.frReqs(pid).values()] });
        return this.frPush(pid);
      }
      case 'doing': c.doing = FR_DOING.includes(m.what) ? m.what : null; return this.frPush(pid);
      case 'add': {
        let to = other; const code = cleanCode(m.code);
        if (!to && code) for (const q of this.conns.keys()) if (friendCode(q) === code) { to = q; break; }
        if (!to || !this.conns.has(to)) return err(code ? 'Nobody with that friend code is online right now. Requests reach players who are online.' : 'That player isn’t online right now.');
        if (to === pid) return err('That’s your own friend code.');
        if (this.mutual(pid, to)) return err(`${this.conns.get(to).name} is already your friend.`);
        if (this.frReqs(pid).has(to)) return this.frMsg(pid, c, { op: 'accept', pid: to }); // they already asked you
        const rq = this.frReqs(to); if (rq.size >= 50 && !rq.has(pid)) return err('That player has too many friend requests waiting.');
        rq.set(pid, Object.assign(this.frInfo(pid), { at: this.clock.now() }));
        this.send(to, { t: 'fr', op: 'req', from: rq.get(pid) });
        return reply({ op: 'sent', to: this.frInfo(to) });
      }
      case 'accept': {
        const rq = this.frReqs(pid), r = other && rq.get(other); if (!r) return err('That friend request has expired.');
        rq.delete(other); c.friends = c.friends || new Set(); c.friends.add(other);
        const oc = this.conns.get(other); if (oc) { oc.friends = oc.friends || new Set(); oc.friends.add(pid); }
        reply({ op: 'added', f: oc ? this.frInfo(other) : r });
        if (oc) this.send(other, { t: 'fr', op: 'added', f: this.frInfo(pid) });
        this.frPush(pid); if (oc) this.frPush(other); return;
      }
      case 'decline': if (other) this.frReqs(pid).delete(other); return;
      case 'remove': {
        if (!other) return; if (c.friends) c.friends.delete(other); this.frReqs(pid).delete(other);
        const oc = this.conns.get(other); if (oc && oc.friends && oc.friends.has(pid)) { oc.friends.delete(pid); this.send(other, { t: 'fr', op: 'removed', pid }); }
        this.frPush(pid); return;
      }
      case 'invite': {
        if (!other || !this.mutual(pid, other)) return err('You can only invite friends who are online.');
        const t = this.tables.get(this.where.get(pid)); if (!t || t.solo) return err('Sit at an online table first, then invite your friends.');
        const now = this.clock.now(), k = pid + '>' + other; this.frInv = this.frInv || new Map();
        if (this.frInv.has(k) && now - this.frInv.get(k) < 5000) return; this.frInv.set(k, now); if (this.frInv.size > 2000) this.frInv.clear();
        this.send(other, { t: 'fr', op: 'invite', from: this.frInfo(pid), table: this.tableInfo(t) });
        return reply({ op: 'invited', to: this.frInfo(other) });
      }
      default: return err('Unknown friends message.');
    }
  }
  // ---------- the developer console and the dev panel ----------
  boostNow() { return this.boost && this.boost.until > this.clock.now() ? this.boost : (this.boost = null); }
  addOops(msg, at, v) { msg = cleanText(msg).slice(0, 200); if (!msg) return; const w = cleanText(at).slice(0, 120), o = this.oops.find(x => x.msg === msg && x.v === v); if (o) { o.n++; o.last = this.clock.now(); return; } this.oops.unshift({ msg, at: w, v: cleanText(v).slice(0, 12), n: 1, last: this.clock.now() }); this.oops.length = Math.min(this.oops.length, 40); }
  adminState(me, lite) {
    const now = this.clock.now(), players = [], N = lite ? 12 : 40;
    for (const [pid, c] of this.conns) { if (/^devconsole/.test(pid)) continue; const r = this.reps.get(pid) || {}, t = this.tables.get(this.where.get(pid)); players.push(Object.assign({ pid, name: c.name, table: t ? t.id : null, tableName: t ? t.name : null }, r, { solo: undefined, soloTable: r.solo ? r.solo.id : null, avatar: c.avatar, lvl: c.lvl, pr: c.pr || 0, cos: c.cos, gift: c.gift || [], me: pid === me, code: friendCode(pid), muted: this.muted.has(pid) })); }
    const solo = []; for (const [pid, r] of this.reps) if (r.solo && this.conns.has(pid) && now - r.at < 20000) solo.push(Object.assign({}, r.solo, { owner: pid, ownerName: (this.conns.get(pid) || {}).name, solo: true, reported: r.at }));
    return { now, tables: [...this.tables.values()].filter(t => !t.solo).map(t => t.adminView(N)), solo, players, hot: this.hot, slots: this.sl, pots: this.bp, boost: this.boostNow(), shut: this.shut, banned: this.banned.size, oops: this.oops, info: this.opts.info ? this.opts.info() : null };
  }
  everyone() { return [...this.conns.keys()].filter(p => !/^devconsole/.test(p)); }
  // Who a command is for: one player, everyone at a table, or everyone online
  adminWho(m) { if (m.pid === '*') return this.everyone(); if (m.pid) return this.conns.has(String(m.pid)) ? [String(m.pid)] : []; const t = this.tables.get(m.at); return t ? [...t.players.keys()].filter(p => this.conns.has(p)) : []; }
  // A developer command. Online tables are changed here; a solo table (and money, level and cosmetics in a player's own game) is changed by
  // that player's game, so the command is passed on to it.
  adminCmd(admin, m) {
    const op = String(m.op || ''), relay = (pid, cmd) => { if (!this.conns.has(pid)) return { err: 'That player is not connected.' }; this.send(pid, Object.assign({ t: 'admin' }, cmd)); return { ok: true }; };
    const all = msg => { for (const pid of this.conns.keys()) this.send(pid, msg); }, many = cmd => { const to = this.adminWho(m); if (!to.length) return { err: 'That player is not connected.' }; for (const p of to) this.send(p, Object.assign({ t: 'admin' }, cmd)); return { ok: true, n: to.length }; };
    switch (op) {
      case 'state': return { state: this.adminState(admin, m.lite) };
      case 'hot': { const n = m.value == null || m.value === '' ? null : Math.max(0, Math.min(37, m.value | 0)); this.hot = n == null ? null : { n, day: new Date(this.clock.now()).toISOString().slice(0, 10) }; all({ t: 'hot', hot: this.hot }); return { ok: true }; }
      case 'notice': { const text = cleanText(m.text).slice(0, 200); if (!text) return { err: 'Write a message.' }; const to = m.pid && m.pid !== '*' ? [String(m.pid)] : m.table ? [...((this.tables.get(m.table) || {}).players || new Map()).keys()] : [...this.conns.keys()]; for (const pid of to) this.send(pid, { t: 'notice', text }); return { ok: true }; }
      case 'cash': case 'debt': case 'savings': case 'lvl': case 'xp': case 'pr': return many({ op, value: +m.value || 0, set: !!m.set, say: !!m.say });
      case 'open': case 'reload': return many({ op });
      case 'fx': { const id = String(m.id || ''); if (!E.cosItem('w', id)) return { err: 'No such effect.' }; const over = m.over ? String(m.over) : null; return many({ op, id, over }); }
      case 'gift': { // cosmic cosmetics: signed for each player who gets them
        const by = this.conns.get(admin), ids = (Array.isArray(m.ids) ? m.ids : []).filter(x => typeof x === 'string' && E.giftKnown(x) && !x.startsWith('tx:')).slice(0, 60), tx = m.tx ? cleanText(m.tx).slice(0, 24) : ''; if (!by.sign) return { err: 'This key can’t give cosmetics.' }; if (tx && !m.take) ids.push('t:dtx', 'tx:' + tx); if (!ids.length) return { err: 'Pick something to give.' };
        const to = this.adminWho(m); if (!to.length) return { err: 'That player is not connected.' };
        for (const p of to) { const c = this.conns.get(p), had = c.gift || []; let l = m.take ? had.filter(x => !ids.includes(x) && !(ids.includes('t:dtx') && x.startsWith('tx:'))) : had.filter(x => !(tx && x.startsWith('tx:'))); if (!m.take) l = [...new Set(l.concat(ids))]; c.gift = l;
          this.send(p, { t: 'admin', op: 'gift', g: { l, s: l.length ? by.sign(giftMsg(p, l)) : '' }, fresh: m.take ? [] : ids.filter(x => !x.startsWith('tx:') && (tx ? true : !had.includes(x))), wear: !!m.wear, quiet: !!m.quiet, take: !!m.take }); }
        return { ok: true, n: to.length }; }
      case 'mute': { const p = String(m.pid || ''); if (m.on) this.muted.add(p); else this.muted.delete(p); return { ok: true }; }
      case 'out': { const p = String(m.pid || ''), c = this.conns.get(p); if (!c) return { err: 'That player is not connected.' }; if (p === admin) return { err: 'That’s you.' }; if (m.ban) this.banned.add(p); const t = this.tables.get(this.where.get(p)); if (t) t.leave(p); c.send({ t: 'error', fatal: true, msg: m.ban ? 'The casino isn’t open to you right now.' : 'You were sent out of the casino. You can come back in when you like.' }); this.disconnect(p); return { ok: true }; }
      case 'unban': this.banned.clear(); return { ok: true };
      case 'boost': { const x = Math.max(1, Math.min(10, +m.x || 1)), min = Math.max(0, Math.min(1440, +m.min || 0)); this.boost = x > 1 && min ? { x, until: this.clock.now() + min * 60000 } : null; all({ t: 'boost', boost: this.boost, now: this.clock.now() }); return { ok: true }; }
      case 'shut': { const g = String(m.game || ''); if (!(g in E.PROG.games)) return { err: 'No such game.' }; this.shut = this.shut.filter(x => x !== g); if (m.on) this.shut.push(g); all({ t: 'shut', list: this.shut }); return { ok: true }; }
      case 'meter': { const mt = this.sl[String(m.m)]; if (!mt) return { err: 'No such machine.' }; const cap = { major: 5e4, grand: 5e5 }; for (const j of ['major', 'grand']) if (m[j] != null && isFinite(+m[j])) mt[j] = Math.max(E.SLOT_SEED[j], Math.min(cap[j], +m[j])); mt.n++; this.slOut(true); return { ok: true }; }
      case 'pot': { const P = this.bp[String(m.k)]; if (!P) return { err: 'No such pot.' }; P.v = Math.max(BG.SPECIAL[m.k].seed, Math.min(BG.POT_MAX, +m.value || 0)); P.n++; this.bpOut(true); return { ok: true }; }
      case 'oops': this.oops = []; return { ok: true };
      case 'table': {
        if (m.solo) return relay(String(m.owner), { op: 'table', cmd: m.cmd });
        const t = this.tables.get(m.table); if (!t) return { err: 'That table has closed.' }; if (m.cmd && m.cmd.op === 'peek') return t.peek ? { ok: true, peek: t.peek() } : { err: 'Players’ cards at poker stay hidden, even from here.' };
        const e = t.adminCmd(m.cmd || {}); return e ? { err: e } : { ok: true };
      }
      default: return { err: 'Unknown command.' };
    }
  }
  // ---------- slot machines: one Major and one Grand meter per machine for everyone, and a feed of big wins ----------
  // ---------- the bingo pots: one Double Numbers pot and one Summit Pot for everybody, kept by every game like the slot jackpots ----------
  bpView() { return { t: 'bp', pots: this.bp, wins: this.bpWins }; }
  bpMsg(c, m) {
    let now1 = false; for (const k of BG.POTS) { const D = BG.SPECIAL[k], P = this.bp[k], kn = m.known && m.known[k]; if (kn && +kn.v >= D.seed && +kn.v <= BG.POT_MAX && (kn.n | 0) >= 0 && (kn.n | 0) < 1e6 && ((kn.n | 0) > P.n || ((kn.n | 0) === P.n && +kn.v > P.v))) { P.v = +kn.v; P.n = kn.n | 0; } // the server forgets them on a restart: the players remember
      const add = Math.max(0, Math.min(400, (m.add && m.add[k]) | 0)); P.v = Math.min(BG.POT_MAX, Math.round((P.v + add * D.grow) * 1e4) / 1e4); }
    for (const w of Array.isArray(m.hits) ? m.hits.slice(0, 4) : []) if (w && this.bp[w.k]) { now1 = true; this.potHit(w.k, money(+w.amount || 0), c.name); }
    this.bpOut(now1);
  }
  potHit(k, amt, name) { this.bp[k] = { v: BG.SPECIAL[k].seed, n: this.bp[k].n + 1 }; if (amt > 0 && amt <= MAX_MONEY) { this.bpWins.unshift({ name, k, amount: amt, at: this.clock.now() }); this.bpWins.length = Math.min(this.bpWins.length, 8); } }
  bpOut(now) {
    if (this.bpT) { if (!now) return; this.clock.clear(this.bpT); this.bpT = null; } const wait = now ? 0 : Math.max(0, this.bpAt + SL_EVERY - this.clock.now()), go = () => { this.bpT = null; this.bpAt = this.clock.now(); const msg = this.bpView(); for (const pid of this.conns.keys()) this.send(pid, msg); }; if (wait) this.bpT = this.clock.set(go, wait); else go();
  }
  slView() { return { t: 'sl', meters: this.sl, wins: this.slWins }; }
  slMsg(c, m) {
    const now = this.clock.now(), key = String(m.m || ''), mt = this.sl[key]; if (!mt) return;
    const seed = E.SLOT_SEED, cap = { major: 5e4, grand: 5e5 };
    if (m.known && typeof m.known === 'object') { // the meters as this player last saw them (the server forgets them on a restart)
      const kn = m.known.n | 0, ok = j => +m.known[j] >= seed[j] && +m.known[j] <= cap[j];
      if (ok('major') && ok('grand') && kn >= 0 && kn < 1e6 && (kn > mt.n || (kn === mt.n && +m.known.grand > mt.grand))) { mt.grand = +m.known.grand; mt.major = +m.known.major; mt.n = kn; }
    }
    const spins = Math.max(0, Math.min(1e5, m.spins | 0));
    for (const j of ['major', 'grand']) mt[j] = Math.min(cap[j], Math.round((mt[j] + spins * E.SLOT_GROW[j]) * 1e4) / 1e4);
    let now1 = false;
    for (const j of Array.isArray(m.hits) ? m.hits.slice(0, 4) : []) if (j === 'major' || j === 'grand') { mt[j] = seed[j]; if (j === 'grand') mt.n++; now1 = true; }
    if (m.big && typeof m.big === 'object') { // a win worth showing everyone on the slot floor
      const amt = money(+m.big.amount || 0), what = cleanText(m.big.what).slice(0, 40);
      if (amt > 0 && amt <= MAX_MONEY && what) { this.slWins.unshift({ name: c.name, m: key, what, amount: amt, mult: Math.round(+m.big.mult || 0), jp: SLJ.includes(m.big.jp) ? m.big.jp : null, at: now }); this.slWins.length = Math.min(this.slWins.length, 15); now1 = true; }
    }
    this.slOut(now1);
  }
  slOut(now) {
    if (this.slT) { if (!now) return; this.clock.clear(this.slT); this.slT = null; }
    const wait = now ? 0 : Math.max(0, this.slAt + SL_EVERY - this.clock.now());
    const go = () => { this.slT = null; this.slAt = this.clock.now(); const msg = this.slView(); for (const pid of this.conns.keys()) this.send(pid, msg); };
    if (wait) this.slT = this.clock.set(go, wait); else go();
  }
  drop(t) { this.tables.delete(t.id); this.byCode.delete(t.code); t.clearTimer(); }
  sweep() { // close tables that have been empty for 2 minutes
    for (const t of [...this.tables.values()]) if (!t.players.size && t.emptySince && this.clock.now() - t.emptySince > 120000) this.drop(t);
  }
}

const realClock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id) };
const Host = { Table, PokerTable, BingoHall, PARTY, BEAT, PK_T, Lobby, LIMITS, SEATS, TIMERS, ANIM, GAMES, GAME_NAME, LAYOUT_GAMES, realClock, cleanName, cleanText, friendCode };
if (typeof module !== 'undefined' && module.exports) module.exports = Host; else G.Host = Host;
})(typeof window !== 'undefined' ? window : globalThis);
