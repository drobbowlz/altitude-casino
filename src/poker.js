/* Altitude Casino — no-limit Texas Hold'em (1.17): the hand engine, the stakes, and the bots who play it.
   Pure logic, no DOM. Runs on the multiplayer server (poker tables are online only) and loads in the page for hand
   descriptions. Amounts inside a hand are whole cents. */
(function (G) {
'use strict';
const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : G.Engine;

// One table per stage (E.PROG.tiers). Blinds and buy-ins in dollars: 40 to 150 big blinds, and the most the house takes from a pot (cap).
const PK_TIERS = [
  { name: 'Main Floor', sb: 1, bb: 2, min: 80, max: 300, cap: 4, look: 's1' },
  { name: 'Gold Room', sb: 5, bb: 10, min: 400, max: 1500, cap: 15, look: 's2' },
  { name: 'High Roller', sb: 50, bb: 100, min: 4000, max: 15000, cap: 100, look: 's3' },
  { name: 'VIP Lounge', sb: 250, bb: 500, min: 20000, max: 75000, cap: 500, look: 's4' },
  { name: 'Platinum Room', sb: 1000, bb: 2000, min: 80000, max: 300000, cap: 2000, look: 's5' },
  { name: 'Mega Millionaire', sb: 5000, bb: 10000, min: 400000, max: 1500000, cap: 7500, look: 's6' },
  { name: 'Penthouse', sb: 50000, bb: 100000, min: 4000000, max: 15000000, cap: 60000, look: 's7' },
  { name: 'Presidential Suite', sb: 250000, bb: 500000, min: 20000000, max: 75000000, cap: 250000, look: 's8' },
  { name: 'Diamond Room', sb: 2500000, bb: 5000000, min: 200000000, max: 750000000, cap: 2500000, look: 's9' },
  { name: 'The Summit', sb: 10000000, bb: 20000000, min: 800000000, max: 3000000000, cap: 10000000, look: 's10' },
];
const PK_SEATS = 8, PK_MAX_BOTS = 5, PK_RAKE = 0.05;
const STREET = ['preflop', 'flop', 'turn', 'river', 'showdown'];

/* ---------- one hand ----------
   seats: [null | { id, stack }] (cents). button: the dealer seat. The hand deals itself from its own shuffled deck;
   nobody outside it can see the deck, and viewFor(seat) gives a player only what they are allowed to know. */
class PokerHand {
  constructor(o) {
    this.N = o.seats.length; this.sb = o.sb; this.bb = o.bb; this.unit = o.unit || 1; this.rakePct = o.rakePct || 0; this.rakeCap = o.rakeCap || 0;
    this.button = o.button; this.n = o.n || 1;
    this.p = o.seats.map((s, i) => s && { seat: i, id: s.id, stack: s.stack, start: s.stack, hole: [], bet: 0, total: 0, folded: false, allin: false, acted: false, seq: -1 });
    this.deck = E.shuffle(Array.from({ length: 52 }, (_, i) => i)); this.dp = 0;
    this.board = []; this.street = 0; this.high = 0; this.minRaise = this.bb; this.raises = 0; this.fullSeq = 0;
    this.lastAgg = -1; this.aggStreet = -1; this.cur = -1; this.done = false; this.log = []; this.rake = 0; this.results = null;
  }
  seatsIn() { const o = []; for (let k = 1; k <= this.N; k++) { const i = (this.button + k) % this.N; if (this.p[i]) o.push(i); } return o; } // clockwise from the button's left
  live() { return this.seatsIn().filter(i => !this.p[i].folded); }
  canAct(i) { const p = this.p[i]; return p && !p.folded && !p.allin; }
  next(i) { for (let k = 1; k <= this.N; k++) { const j = (i + k) % this.N; if (this.canAct(j)) return j; } return -1; }
  needs(j) { const q = this.p[j]; return this.canAct(j) && (!q.acted || q.bet < this.high); }
  nextToAct(i) { for (let k = 1; k <= this.N; k++) { const j = (i + k) % this.N; if (this.needs(j)) return j; } return -1; }
  draw() { return this.deck[this.dp++]; }
  put(i, amt) { const p = this.p[i]; amt = Math.min(amt, p.stack); p.stack -= amt; p.bet += amt; p.total += amt; if (!p.stack) p.allin = true; return amt; }
  potTotal() { let t = 0; for (const p of this.p) if (p) t += p.total; return t - this.rake; }
  start() {
    const ev = [], ins = this.seatsIn(); this.order = ins.slice();
    const heads = ins.length === 2;
    this.sbSeat = heads ? this.button : ins[0]; this.bbSeat = heads ? ins.find(i => i !== this.button) : ins[1];
    if (!this.p[this.button]) this.sbSeat = ins[0], this.bbSeat = ins[1];
    ev.push({ t: 'hand', n: this.n, button: this.button, sbSeat: this.sbSeat, bbSeat: this.bbSeat, seats: ins, sb: this.sb, bb: this.bb });
    for (const [i, amt, kind] of [[this.sbSeat, this.sb, 'sb'], [this.bbSeat, this.bb, 'bb']]) { const a = this.put(i, amt); ev.push({ t: 'post', seat: i, kind, amt: a, stack: this.p[i].stack, allin: this.p[i].allin }); }
    this.high = this.bb; this.minRaise = this.bb;
    for (let r = 0; r < 2; r++) for (const i of ins) this.p[i].hole.push(this.draw());
    for (const i of ins) ev.push({ t: 'hole', seat: i, cards: this.p[i].hole.slice() });
    this.cur = heads ? this.sbSeat : this.next(this.bbSeat);
    if (this.cur < 0 || !this.needs(this.cur)) { this.cur = this.cur < 0 ? -1 : this.nextToAct(this.cur); if (this.cur < 0 || this.roundDone()) return ev.concat(this.endRound()); }
    ev.push(this.turnEv()); return ev;
  }
  // What the player to act may do. toCall is capped by their stack; minTo/maxTo are "raise to" amounts.
  legal(i = this.cur) {
    const p = this.p[i]; if (!p || i !== this.cur || this.done) return null;
    const toCall = Math.min(this.high - p.bet, p.stack), maxTo = p.bet + p.stack;
    const reopened = !p.acted || p.seq < this.fullSeq;
    const canRaise = reopened && p.stack > toCall && this.othersCanCall(i); // nobody left to call a raise: just call
    const minTo = Math.min(maxTo, this.high + this.minRaise);
    return { toCall, check: toCall === 0, call: toCall > 0, raise: canRaise, minTo, maxTo, bet: this.high === 0, high: this.high, pot: this.potTotal() };
  }
  othersCanCall(i) { return this.live().some(j => j !== i && !this.p[j].allin); }
  turnEv() { const L = this.legal(); return { t: 'turn', seat: this.cur, street: this.street, toCall: L.toCall, minTo: L.minTo, maxTo: L.maxTo, canRaise: L.raise, high: this.high, pot: L.pot }; }
  // A move. a: fold | check | call | raise (to = the total bet this street; a bet when nobody has bet yet).
  act(i, a, to) {
    const L = this.legal(i); if (!L) return { err: 'Not your turn.' };
    const p = this.p[i], ev = [];
    if (a === 'check' && !L.check) a = 'call';
    if (a === 'call' && L.check) a = 'check';
    if (a === 'raise' && !L.raise) a = L.check ? 'check' : 'call';
    if (a === 'fold') { if (L.check) a = 'check'; else { p.folded = true; ev.push({ t: 'act', seat: i, a: 'fold', street: this.street }); } }
    if (a === 'check') ev.push({ t: 'act', seat: i, a: 'check', street: this.street });
    else if (a === 'call') { const amt = this.put(i, L.toCall); ev.push({ t: 'act', seat: i, a: 'call', amt, bet: p.bet, stack: p.stack, allin: p.allin, street: this.street }); }
    else if (a === 'raise') {
      to = Math.round(+to || 0); if (!(to >= L.minTo)) to = L.minTo; if (to > L.maxTo) to = L.maxTo;
      const was = this.high, amt = this.put(i, to - p.bet), size = p.bet - was;
      if (size >= this.minRaise) { this.minRaise = size; this.fullSeq++; } // a full raise reopens the betting; a short all-in doesn't
      this.high = Math.max(this.high, p.bet); this.raises++; this.lastAgg = i; this.aggStreet = this.street;
      ev.push({ t: 'act', seat: i, a: was === 0 ? 'bet' : 'raise', amt, to: p.bet, bet: p.bet, stack: p.stack, allin: p.allin, street: this.street });
    }
    p.acted = true; p.seq = this.fullSeq;
    this.log.push({ seat: i, street: this.street, a: ev[ev.length - 1].a, to: p.bet, amt: ev[ev.length - 1].amt || 0, pot: this.potTotal() });
    if (this.live().length === 1) return ev.concat(this.finish());
    if (this.roundDone()) return ev.concat(this.endRound());
    this.cur = this.nextToAct(i); ev.push(this.turnEv()); return ev;
  }
  // A player who leaves (or times out) folds even when it isn't their turn.
  foldOut(i) {
    const p = this.p[i]; if (!p || p.folded || this.done) return [];
    if (i === this.cur) { const L = this.legal(i); if (L.check) { p.folded = true; } else return this.act(i, 'fold'); }
    p.folded = true; const ev = [{ t: 'act', seat: i, a: 'fold', street: this.street, out: true }];
    if (i === this.cur && this.live().length > 1 && !this.roundDone()) { this.cur = this.nextToAct(i); ev.push(this.turnEv()); return ev; }
    if (this.live().length === 1) return ev.concat(this.finish());
    if (this.roundDone()) return ev.concat(this.endRound());
    return ev;
  }
  roundDone() { return this.live().every(j => { const q = this.p[j]; return q.allin || (q.acted && q.bet === this.high); }); }
  // Bets go into the pot; a bet nobody called goes back.
  collect() {
    const ev = [], bets = this.seatsIn().map(i => [i, this.p[i].bet]).sort((a, b) => b[1] - a[1]);
    if (bets.length > 1 && bets[0][1] > bets[1][1]) { const [i, b] = bets[0], back = b - bets[1][1], p = this.p[i]; p.bet -= back; p.total -= back; p.stack += back; if (p.stack) p.allin = false; ev.push({ t: 'return', seat: i, amt: back, stack: p.stack }); }
    for (const i of this.seatsIn()) this.p[i].bet = 0;
    ev.push({ t: 'collect', pots: this.pots().map(pt => ({ amt: pt.amt, seats: pt.seats })) });
    return ev;
  }
  endRound() {
    const ev = this.collect(); this.high = 0; this.minRaise = this.bb; this.fullSeq++;
    for (const i of this.seatsIn()) { this.p[i].acted = false; this.p[i].seq = -1; }
    const canBet = this.live().filter(j => !this.p[j].allin).length;
    if (this.street >= 3) return ev.concat(this.finish());
    if (canBet <= 1) { // everyone else is all in: the hands are turned face up, then the board runs out
      ev.push({ t: 'allin', hands: this.live().map(i => ({ seat: i, cards: this.p[i].hole.slice() })) });
      while (this.street < 3) ev.push(this.dealStreet()); ev.push({ t: 'runout' });
      return ev.concat(this.finish());
    }
    ev.push(this.dealStreet());
    this.cur = this.nextToAct(this.button); ev.push(this.turnEv()); return ev;
  }
  dealStreet() { this.street++; this.draw(); const n = this.street === 1 ? 3 : 1, cards = []; for (let k = 0; k < n; k++) cards.push(this.draw()); this.board.push(...cards); return { t: 'board', street: this.street, cards, board: this.board.slice() }; }
  // Side pots by contribution levels: each pot lists the players still in who can win it.
  pots() {
    const ins = this.seatsIn(), live = ins.filter(i => !this.p[i].folded), levels = [...new Set(live.map(i => this.p[i].total))].sort((a, b) => a - b), out = []; let prev = 0;
    levels.forEach((L, k) => {
      let amt = 0; for (const i of ins) amt += Math.max(0, Math.min(this.p[i].total, L) - prev);
      if (k === levels.length - 1) for (const i of ins) amt += Math.max(0, this.p[i].total - L); // folded money above the top level
      const seats = live.filter(i => this.p[i].total >= L); if (amt > 0) { if (out.length && out[out.length - 1].seats.length === seats.length) out[out.length - 1].amt += amt; else out.push({ amt, seats }); }
      prev = L;
    });
    if (!out.length) { let amt = 0; for (const i of ins) amt += this.p[i].total; out.push({ amt, seats: live }); }
    return out;
  }
  finish() {
    this.done = true; this.cur = -1; const ev = [];
    if (this.p.some(p => p && p.bet)) ev.push(...this.collect());
    const live = this.live(), pots = this.pots(), shown = {}, results = [];
    // the rake: only when there was a flop, from the main pot first
    let rake = 0; if (this.street >= 1 && this.rakePct > 0) { const tot = pots.reduce((s, x) => s + x.amt, 0); rake = Math.min(this.rakeCap, Math.floor(tot * this.rakePct / this.unit) * this.unit); }
    let left = rake; for (const pt of pots) { const t = Math.min(left, pt.amt); pt.amt -= t; left -= t; } this.rake = rake;
    if (live.length === 1) {
      const w = live[0], amt = pots.reduce((s, x) => s + x.amt, 0); this.p[w].stack += amt;
      results.push({ pot: 0, seats: [w], amt, each: amt });
      ev.push({ t: 'win', seat: w, amt, pot: 0, uncontested: true, stack: this.p[w].stack, rake });
    } else {
      const score = {}; for (const i of live) score[i] = E.evalHand(this.p[i].hole.concat(this.board));
      // who shows: everyone when someone is all in; otherwise the last aggressor (or first to the button's left) shows
      // and the others only show a hand that beats or ties what's been shown
      const anyAllin = live.some(i => this.p[i].allin);
      let first = this.aggStreet === this.street && this.lastAgg >= 0 && live.includes(this.lastAgg) ? this.lastAgg : live[0];
      const ord = live.slice(live.indexOf(first)).concat(live.slice(0, live.indexOf(first)));
      let best = -1;
      for (const i of ord) { const s = score[i]; if (anyAllin || s >= best || i === first) { shown[i] = true; best = Math.max(best, s); ev.push({ t: 'show', seat: i, cards: this.p[i].hole.slice(), score: s, desc: E.describe(s), best: E.bestFive(this.p[i].hole.concat(this.board)) }); } else ev.push({ t: 'muck', seat: i }); }
      pots.forEach((pt, k) => {
        const top = Math.max(...pt.seats.map(i => score[i])), win = pt.seats.filter(i => score[i] === top);
        const each = Math.floor(pt.amt / win.length / this.unit) * this.unit; let rem = pt.amt - each * win.length;
        const pay = {}; for (const i of win) pay[i] = each;
        for (const i of ord.filter(j => win.includes(j))) { if (rem <= 0) break; const u = Math.min(this.unit, rem); pay[i] += u; rem -= u; } // odd chips go round from the button's left
        for (const i of win) { this.p[i].stack += pay[i]; if (!shown[i]) { shown[i] = true; ev.push({ t: 'show', seat: i, cards: this.p[i].hole.slice(), score: score[i], desc: E.describe(score[i]), best: E.bestFive(this.p[i].hole.concat(this.board)) }); } }
        results.push({ pot: k, seats: win, amt: pt.amt, pay });
        ev.push({ t: 'win', pot: k, side: k > 0, seats: win, pay, amt: pt.amt, desc: E.describe(top), stacks: win.map(i => this.p[i].stack), rake: k === 0 ? rake : 0 });
      });
    }
    this.results = results;
    ev.push({ t: 'end', n: this.n, stacks: this.p.map(p => p ? p.stack : null), rake, board: this.board.slice() });
    return ev;
  }
  // Everything a player at the table may know: their own cards and what has happened in public. Nothing about the deck.
  viewFor(i) {
    const me = this.p[i], L = this.legal(i);
    return { seat: i, hole: me ? me.hole.slice() : [], board: this.board.slice(), street: this.street, button: this.button, sb: this.sb, bb: this.bb, pot: this.potTotal(), high: this.high,
      legal: L, players: this.p.map(p => p && { seat: p.seat, id: p.id, stack: p.stack, bet: p.bet, total: p.total, start: p.start, folded: p.folded, allin: p.allin }),
      order: this.order.slice(), log: this.log.map(x => Object.assign({}, x)), raises: this.raises };
  }
}


/* ---------- starting hands ----------
   Every one of the 169 starting hands, best first, with the share of all deals that are at least as good (from 100,000
   simulated deals each against one and against three random hands, plus a little for suited, connected and paired
   hands, which play better than their raw odds). A player who "plays 25% of hands" plays the hands up to 0.25. */
const PF_TOP = {}; 'AA:0.0045,KK:0.009,QQ:0.0136,JJ:0.0181,TT:0.0226,AKs:0.0256,99:0.0302,AQs:0.0332,KQs:0.0362,88:0.0407,AJs:0.0437,AKo:0.0528,KJs:0.0558,ATs:0.0588,QJs:0.0618,77:0.0664,KTs:0.0694,AQo:0.0784,QTs:0.0814,A9s:0.0845,JTs:0.0875,KQo:0.0965,66:0.1011,A8s:0.1041,AJo:0.1131,A7s:0.1161,K9s:0.1192,ATo:0.1282,A5s:0.1312,KJo:0.1403,T9s:0.1433,A6s:0.1463,J9s:0.1493,Q9s:0.1523,A4s:0.1554,55:0.1599,QJo:0.1689,K8s:0.1719,A3s:0.175,K7s:0.178,KTo:0.187,A2s:0.19,A9o:0.1991,K6s:0.2021,Q8s:0.2051,QTo:0.2142,98s:0.2172,JTo:0.2262,T8s:0.2293,A8o:0.2383,K5s:0.2413,J8s:0.2443,44:0.2489,K4s:0.2519,Q7s:0.2549,A7o:0.264,K9o:0.273,K3s:0.276,Q6s:0.279,A5o:0.2881,87s:0.2911,J7s:0.2941,A6o:0.3032,K2s:0.3062,Q9o:0.3152,97s:0.3183,Q5s:0.3213,A4o:0.3303,J9o:0.3394,T7s:0.3424,33:0.3469,K8o:0.356,T9o:0.365,Q4s:0.368,A3o:0.3771,76s:0.3801,K7o:0.3891,J6s:0.3922,Q3s:0.3952,86s:0.3982,Q8o:0.4072,J5s:0.4103,A2o:0.4193,K6o:0.4284,T6s:0.4314,Q2s:0.4344,J8o:0.4434,96s:0.4465,J4s:0.4495,65s:0.4525,22:0.457,K5o:0.4661,T8o:0.4751,98o:0.4842,J3s:0.4872,75s:0.4902,T5s:0.4932,K4o:0.5023,Q7o:0.5113,J2s:0.5143,T4s:0.5173,95s:0.5204,Q6o:0.5294,85s:0.5324,K3o:0.5415,54s:0.5445,J7o:0.5535,T3s:0.5566,K2o:0.5656,Q5o:0.5747,87o:0.5837,T7o:0.5928,97o:0.6018,T2s:0.6048,64s:0.6078,Q4o:0.6169,94s:0.6199,74s:0.6229,84s:0.6259,93s:0.629,J6o:0.638,Q3o:0.6471,43s:0.6501,53s:0.6531,T6o:0.6621,J5o:0.6712,76o:0.6802,92s:0.6833,Q2o:0.6923,96o:0.7014,86o:0.7104,63s:0.7134,J4o:0.7225,83s:0.7255,73s:0.7285,82s:0.7315,J3o:0.7406,65o:0.7496,52s:0.7526,32s:0.7557,J2o:0.7647,T5o:0.7738,42s:0.7768,72s:0.7798,T4o:0.7888,75o:0.7979,85o:0.8069,62s:0.81,95o:0.819,54o:0.8281,T3o:0.8371,T2o:0.8462,64o:0.8552,94o:0.8643,74o:0.8733,84o:0.8824,93o:0.8914,53o:0.9005,43o:0.9095,92o:0.9186,83o:0.9276,63o:0.9367,73o:0.9457,82o:0.9548,52o:0.9638,32o:0.9729,42o:0.9819,72o:0.991,62o:1.0'.split(',').forEach(x => { const [k, v] = x.split(':'); PF_TOP[k] = +v; });
const RK = '23456789TJQKA';
function handKey(a, b) { let r1 = a % 13, r2 = b % 13; const s = ((a / 13) | 0) === ((b / 13) | 0); if (r2 > r1) [r1, r2] = [r2, r1]; return RK[r1] + RK[r2] + (r1 === r2 ? '' : s ? 's' : 'o'); }
const pfTop = (a, b) => PF_TOP[handKey(a, b)];

/* ---------- the players ----------
   100 regulars, each built from an archetype with their own variations. Traits run 0 to 1:
   vpip   how many hands they play            pfr     how often a hand they play is raised rather than called
   agg    betting and raising after the flop   bluff   how often they bet or raise with little
   skill  how well they read the odds, ranges, position and other players (the few sharks are near 1)
   sticky how hard it is to make them fold     tell    how much their bet sizes and timing give away
   trap   slow-playing big hands               tilt    how much a bad beat throws them off
   chat   how talkative they are               speed   how quickly they act */
const ARCH = {
  fish:      { n: 20, label: 'Recreational', vpip: [.38, .56], pfr: [.18, .35], agg: [.2, .4], bluff: [.05, .12], skill: [.08, .28], sticky: [.6, .85], tell: [.7, .95], trap: [.1, .3], tilt: [.3, .6], chat: [.35, .75], speed: [.8, 1.4], style: 'friendly' },
  station:   { n: 10, label: 'Calling station', vpip: [.34, .5], pfr: [.1, .2], agg: [.1, .25], bluff: [.02, .06], skill: [.18, .38], sticky: [.85, .97], tell: [.5, .8], trap: [.1, .25], tilt: [.2, .4], chat: [.2, .5], speed: [.9, 1.3], style: 'friendly' },
  rock:      { n: 10, label: 'Rock', vpip: [.1, .16], pfr: [.4, .6], agg: [.3, .45], bluff: [.02, .05], skill: [.35, .55], sticky: [.1, .25], tell: [.6, .85], trap: [.15, .3], tilt: [.1, .3], chat: [.05, .25], speed: [1, 1.5], style: 'quiet' },
  weaktight: { n: 8, label: 'Cautious', vpip: [.16, .24], pfr: [.3, .45], agg: [.25, .4], bluff: [.04, .08], skill: [.3, .5], sticky: [.05, .2], tell: [.55, .8], trap: [.1, .2], tilt: [.2, .4], chat: [.15, .35], speed: [1.1, 1.6], style: 'polite' },
  maniac:    { n: 7, label: 'Maniac', vpip: [.55, .8], pfr: [.6, .85], agg: [.75, .95], bluff: [.3, .5], skill: [.15, .35], sticky: [.4, .6], tell: [.3, .6], trap: [.05, .15], tilt: [.5, .8], chat: [.5, .9], speed: [.5, .9], style: 'cocky' },
  lag:       { n: 8, label: 'Loose-aggressive', vpip: [.3, .4], pfr: [.6, .8], agg: [.6, .8], bluff: [.18, .3], skill: [.55, .75], sticky: [.3, .45], tell: [.2, .4], trap: [.2, .35], tilt: [.2, .4], chat: [.3, .6], speed: [.7, 1.1], style: 'cocky' },
  tag:       { n: 15, label: 'Solid regular', vpip: [.18, .26], pfr: [.65, .8], agg: [.55, .7], bluff: [.1, .18], skill: [.5, .75], sticky: [.25, .4], tell: [.3, .5], trap: [.2, .35], tilt: [.15, .35], chat: [.1, .35], speed: [.8, 1.2], style: 'polite' },
  tilter:    { n: 6, label: 'Hothead', vpip: [.2, .3], pfr: [.55, .75], agg: [.5, .7], bluff: [.1, .2], skill: [.4, .6], sticky: [.3, .5], tell: [.4, .6], trap: [.15, .3], tilt: [.8, .95], chat: [.4, .8], speed: [.7, 1.1], style: 'salty' },
  trapper:   { n: 5, label: 'Trapper', vpip: [.2, .3], pfr: [.3, .5], agg: [.3, .5], bluff: [.06, .12], skill: [.45, .65], sticky: [.35, .5], tell: [.3, .5], trap: [.6, .85], tilt: [.2, .4], chat: [.1, .3], speed: [1, 1.4], style: 'quiet' },
  oldschool: { n: 6, label: 'Old school', vpip: [.14, .2], pfr: [.5, .65], agg: [.45, .6], bluff: [.03, .07], skill: [.45, .6], sticky: [.25, .4], tell: [.85, .95], trap: [.2, .35], tilt: [.15, .3], chat: [.3, .6], speed: [1.1, 1.6], style: 'friendly' },
  shark:     { n: 5, label: 'Shark', vpip: [.2, .28], pfr: [.7, .85], agg: [.6, .75], bluff: [.15, .22], skill: [.88, .97], sticky: [.3, .4], tell: [.05, .15], trap: [.25, .4], tilt: [.05, .15], chat: [.05, .2], speed: [.9, 1.3], style: 'quiet' },
};
const BOT_NAMES = ['Lucky Lou', 'Marisol', 'Big Teddy', 'RiverRat', 'Dottie', 'Hank the Tank', 'Priya', 'Skip', 'Coach Ray', 'Nadia', 'Bucky', 'Fern',
  'Jojo', 'Mac', 'Rosalind', 'Pistol Pete', 'Wendell', 'Tamsin', 'Gus', 'Kiki', 'Duke', 'Sunny', 'Ozzie', 'Brigitte', 'Chet', 'Imani', 'Wally', 'Penny',
  'Ace Hunter', 'Vinnie', 'Lorna', 'Sly', 'Margo', 'Tex', 'Bea', 'Mookie', 'Ingrid', 'Rocco', 'Delia', 'Spud', 'Yusuf', 'Gloria', 'Boone', 'Cass',
  'Felix', 'Hollis', 'Mira', 'Big Al', 'Trudy', 'Zeke', 'Opal', 'Nico', 'Viv', 'Hal', 'Leticia', 'Cosmo', 'June', 'Rusty', 'Anya', 'Bart', 'Clem',
  'Dalia', 'Ezra', 'Frankie', 'Greta', 'Hugo', 'Iris', 'Jasper', 'Kofi', 'Lena', 'Monty', 'Nell', 'Otis', 'Paloma', 'Quinn', 'Remy', 'Sadie', 'Theo',
  'Ursula', 'Vance', 'Winnie', 'Xavi', 'Yolanda', 'Zane', 'Abe', 'Birdie', 'Cyrus', 'Dot Com', 'Eli', 'Flo', 'Gideon', 'Hattie', 'Ike', 'Jules',
  'Kit', 'Lionel', 'Mae', 'Ned', 'Ophelia', 'Porter'];
function makeRoster() {
  let s = 20261117; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const kinds = []; for (const [k, a] of Object.entries(ARCH)) for (let i = 0; i < a.n; i++) kinds.push(k);
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  return kinds.map((k, i) => {
    const a = ARCH[k], t = {}; for (const f of ['vpip', 'pfr', 'agg', 'bluff', 'skill', 'sticky', 'tell', 'trap', 'tilt', 'chat', 'speed']) t[f] = Math.round((a[f][0] + r() * (a[f][1] - a[f][0])) * 1000) / 1000;
    return Object.assign({ id: 'bot' + String(i + 1).padStart(3, '0'), name: BOT_NAMES[i], kind: k, label: a.label, style: a.style, avatar: { c: Math.floor(r() * 8), i: Math.floor(r() * 24) },
      buyIn: k === 'shark' || k === 'tag' || k === 'lag' ? 'max' : k === 'rock' || k === 'weaktight' ? (r() < .5 ? 'max' : 'mid') : r() < .35 ? 'min' : r() < .6 ? 'mid' : 'max',
      hitRun: k === 'rock' || k === 'weaktight' ? .6 : k === 'fish' ? .15 : .25, rebuy: k === 'maniac' || k === 'fish' || k === 'tilter' ? .8 : .55 }, t);
  });
}
const BOTS = makeRoster();

/* ---------- reading a spot ---------- */
const rankOf = c => c % 13, suitOf = c => (c / 13) | 0;
// What a player can see in their own hand: made hand, draws and how the board looks. No knowledge of other hands.
function readHand(hole, board) {
  const all = hole.concat(board), score = E.evalHand(all), cat = E.catOf(score);
  const boardScore = board.length >= 5 ? E.evalHand(board) : -1, playsBoard = board.length >= 5 && E.catOf(boardScore) === cat && score === boardScore;
  const suits = [0, 0, 0, 0], holeSuit = [0, 0, 0, 0]; for (const c of all) suits[suitOf(c)]++; for (const c of hole) holeSuit[suitOf(c)]++;
  const fd = board.length < 5 && suits.some((n, s) => n === 4 && holeSuit[s] > 0);
  const ranks = new Set(all.map(rankOf)); if (ranks.has(12)) ranks.add(-1);
  let oe = false, gut = false;
  for (let lo = -1; lo <= 8; lo++) { let n = 0; for (let k = 0; k < 5; k++) if (ranks.has(lo + k)) n++; if (n === 4) { const missEnd = !ranks.has(lo) || !ranks.has(lo + 4); if (missEnd && lo >= 0 && lo + 4 <= 12) oe = true; else gut = true; } }
  const top = board.length ? Math.max(...board.map(rankOf)) : -1, holeR = hole.map(rankOf);
  const pairBoard = board.length && new Set(board.map(rankOf)).size < board.length;
  const topPair = cat === 1 && holeR.includes(top), overpair = cat === 1 && holeR[0] === holeR[1] && holeR[0] > top;
  const flushy = board.length >= 3 && [0, 1, 2, 3].some(s => board.filter(c => suitOf(c) === s).length >= 3);
  return { score, cat, fd, oe: oe && board.length < 5, gut: gut && board.length < 5, topPair, overpair, playsBoard, pairBoard, flushy, usesHole: !playsBoard };
}
// Monte Carlo: deal the unseen cards many times, giving each opponent a hand from the range this player thinks they
// have: first by their preflop play, then, after the flop, by how likely they are to have done what they did with it
// (people who bet usually hit something). The future board is random each time: nobody knows what is coming.
function connect(o, board) { // how well a hand fits the board, as a reader would judge it: 0 (nothing) to 1 (strong)
  const sc = E.evalHand(o.concat(board)), cat = E.catOf(sc), top = Math.max(...board.map(rankOf));
  if (cat >= 2) { const bc = E.catOf(E.evalHand(board)); return cat > bc ? 1 : .3; }
  if (cat === 1) { const r = o.map(rankOf); const pr = r[0] === r[1] ? r[0] : board.some(c => rankOf(c) === r[0]) ? r[0] : board.some(c => rankOf(c) === r[1]) ? r[1] : -1; if (pr < 0) return .15; return pr >= top ? .8 : .45; }
  if (board.length < 5) { const suits = [0, 0, 0, 0]; for (const c of o.concat(board)) suits[suitOf(c)]++; if (suits.some(n => n >= 4)) return .55; }
  return Math.max(...o.map(rankOf)) >= 11 ? .12 : .06;
}
function equity(hole, board, ranges, iters, rnd) {
  const seen = new Set(hole.concat(board)); let won = 0;
  const pick = taken => { let c; do c = rnd(52); while (seen.has(c) || taken.has(c)); taken.add(c); return c; };
  for (let t = 0; t < iters; t++) {
    const taken = new Set(), opp = [];
    for (const R of ranges) {
      let a, b, tries = 0;
      for (;;) {
        a = pick(taken); b = pick(taken); if (++tries > 25) break;
        if (R.thr < 1 && pfTop(a, b) > R.thr) { taken.delete(a); taken.delete(b); continue; }
        if (board.length >= 3 && (R.agg || R.calls) && R.w > 0) {
          const c = connect([a, b], board); let p = R.agg ? Math.max(R.bluff, Math.pow(c, .55 + .45 * R.agg + (board.length === 5 ? .35 : 0))) : Math.max(.3, Math.min(1, c * 1.6 + .2));
          p = 1 - R.w * (1 - p); if (rnd(1000) >= p * 1000) { taken.delete(a); taken.delete(b); continue; }
        }
        break;
      }
      opp.push([a, b]);
    }
    const bd = board.slice(); while (bd.length < 5) bd.push(pick(taken));
    const me = E.evalHand(hole.concat(bd)); let lose = false, ties = 1;
    for (const o of opp) { const s = E.evalHand(o.concat(bd)); if (s > me) { lose = true; break; } if (s === me) ties++; }
    if (!lose) won += 1 / ties;
  }
  return won / iters;
}
// What this player has seen of everyone else at the table (public play only).
function oppStats(mem, id) { const o = mem.opp[id]; if (!o || o.hands < 8) return null; return { vpip: o.vpip / o.hands, pfr: o.pfr / o.hands, agg: (o.bets + 1) / (o.bets + o.calls + 2), hands: o.hands }; }
// The range an opponent probably holds, judged from what they've done this hand. A weak player barely narrows it.
function rangeOf(bot, mem, v, id, skill) {
  const st = skill > .45 ? oppStats(mem, id) : null, acts = v.log.filter(x => v.players[x.seat] && v.players[x.seat].id === id);
  const pre = acts.filter(x => x.street === 0), post = acts.filter(x => x.street > 0);
  let thr = 1;
  if (pre.some(x => x.a === 'raise' || x.a === 'bet')) thr = st ? Math.max(.04, st.pfr) : .2; else if (pre.some(x => x.a === 'call')) thr = st ? Math.max(.1, st.vpip) : .45;
  if (pre.filter(x => x.a === 'raise').length > 1) thr *= .45;
  thr = Math.max(.02, Math.min(1, thr));
  const agg = post.filter(x => x.street === v.street && (x.a === 'bet' || x.a === 'raise')).length + .5 * post.filter(x => x.street < v.street && (x.a === 'bet' || x.a === 'raise')).length;
  const calls = post.filter(x => x.a === 'call').length;
  return { thr: 1 - skill * (1 - thr), agg: Math.min(3, agg), calls, bluff: st ? Math.min(.5, .1 + st.agg * .4) : .22, w: Math.min(1, .25 + skill) };
}
/* ---------- deciding ----------
   view: from PokerHand.viewFor (own cards and public play only). mem: this bot's memory at this table.
   Returns { a, to, think } where think is how long the bot takes (ms) before acting. */
function botDecide(bot, view, mem, rnd) {
  const R = () => rnd(1e6) / 1e6, gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += R(); return (u - 3) / 1.22; };
  const t = Object.assign({}, bot), tl = mem.tilt || 0;
  t.vpip = Math.min(.9, t.vpip + tl * .3); t.agg = Math.min(1, t.agg + tl * .3); t.bluff = Math.min(.7, t.bluff + tl * .25); t.skill = Math.max(.05, t.skill - tl * .3); t.sticky = Math.min(.98, t.sticky + tl * .15);
  const L = view.legal, me = view.players[view.seat], bb = view.bb, stack = me.stack, toCall = L.toCall, pot = view.pot;
  const live = view.players.filter(p => p && !p.folded), opps = live.filter(p => p.seat !== view.seat), nOpp = opps.length;
  const hole = view.hole, street = view.street, order = view.order;
  // position: how many players still act after this one on this street
  const actIdx = order.indexOf(view.seat), nSeats = order.length, isSB = nSeats === 2 ? view.seat === view.button : actIdx === 0;
  const behind = street === 0 ? (nSeats === 2 ? (isSB ? 1 : 0) : actIdx >= 2 ? nSeats - 1 - actIdx + 2 : actIdx === 0 ? 1 : 0) : order.slice(actIdx + 1).filter(i => !view.players[i].folded && !view.players[i].allin).length;
  const late = order.length > 1 ? 1 - Math.min(1, behind / Math.max(1, order.length - 1)) : 1;
  const round = x => { const u = Math.max(100, bb / 2); return Math.max(L.minTo, Math.min(L.maxTo, Math.round(x / u) * u)); }; // bets in sensible chips: whole dollars at the smallest table
  const raiseTo = x => { let to = round(x); if (to > L.maxTo * .82) to = L.maxTo; return { a: 'raise', to }; };
  let think = (700 + R() * 1300) * t.speed, dec;
  if (street === 0) {
    const top = pfTop(hole[0], hole[1]), n = order.length;
    const shortHanded = 1 + Math.max(0, 6 - n) * .07;
    const vp = Math.min(.95, t.vpip * shortHanded * (1 + t.skill * (late - .5) * .9)), pr = vp * t.pfr;
    const raised = view.log.filter(x => x.street === 0 && (x.a === 'raise' || x.a === 'bet')).length, highBB = view.high / bb;
    const stackBB = (stack + me.bet) / bb, limpers = view.log.filter(x => x.street === 0 && x.a === 'call').length;
    if (stackBB <= 14 && !(L.check && raised === 0)) { // short: shove or fold
      const push = Math.min(.6, (1.6 + t.vpip * 2) / stackBB) * (raised ? .5 : 1) * (1 + t.sticky * .3);
      dec = top <= push && L.raise ? { a: 'raise', to: L.maxTo } : top <= push * 1.3 && toCall <= stack * .35 ? { a: 'call' } : L.check ? { a: 'check' } : { a: 'fold' };
    } else if (raised === 0) {
      if (top <= pr || (L.raise && late > .7 && t.skill > .5 && top <= vp * 1.15 && R() < t.agg * .6)) {
        const open = (t.skill > .5 ? 2.2 + R() * .8 : 2 + R() * 2.5) + limpers;
        const sz = open + t.tell * (top < .03 ? 2.5 : top < .08 ? 1 : 0) * (R() < .7 ? 1 : 0); // readable players raise bigger with big hands
        dec = L.raise ? raiseTo(sz * bb) : { a: 'call' };
      } else if (top <= vp && (t.pfr < .55 || t.skill < .45 || L.check)) dec = L.check ? { a: 'check' } : { a: 'call' };
      else if (isSB && top <= vp * 1.4 && toCall <= bb / 2) dec = { a: 'call' }; // completing the small blind
      else dec = L.check ? { a: 'check' } : { a: 'fold' };
    } else {
      const callable = vp * Math.min(1.3, 1.9 / Math.pow(Math.max(1.5, highBB / (raised > 1 ? 2.5 : 1)), .75)) * (1 + t.sticky * .9) * (raised > 1 ? .4 : 1);
      const three = Math.min(callable, vp * t.pfr * (raised > 1 ? .12 : .32) * (.6 + t.agg));
      const odds = toCall / (pot + toCall), cheap = odds < .22 && t.skill > .4;
      if (top <= three && L.raise) dec = raiseTo(view.high * (raised > 1 ? 2.3 : late > .6 ? 3 : 3.6) + (raised > 1 ? 0 : view.log.filter(x => x.street === 0 && x.a === 'call').length * view.high));
      else if (raised === 1 && L.raise && top > three && top < .45 && late > .5 && R() < t.bluff * .35 * (t.skill + .3)) { dec = raiseTo(view.high * 3); dec.bluff = true; }
      else if (top <= callable || (cheap && top <= callable * 1.6) || (toCall <= bb && top <= vp * 1.5)) dec = toCall >= stack * .45 && top > callable * .5 && t.sticky < .7 ? { a: 'fold' } : { a: 'call' };
      else dec = L.check ? { a: 'check' } : { a: 'fold' };
      if (dec.a === 'fold') think *= .6;
    }
    if (dec.a === 'fold' && L.check) dec = { a: 'check' };
  } else {
    // after the flop: how strong does this look, and what's the price?
    const h = readHand(hole, view.board), skill = t.skill;
    const ranges = opps.map(p => rangeOf(bot, mem, view, p.id, skill)), iters = Math.round(90 + 420 * skill);
    let eq = equity(hole, view.board, ranges, iters, rnd);
    const draw = h.fd || h.oe ? 1 : h.gut ? .5 : 0;
    eq += gauss() * .14 * (1 - skill); // a weak player's read is rough
    if (h.cat >= 1 && h.usesHole) eq += (1 - skill) * (h.cat === 1 ? .1 : .06); // any pair looks good to a beginner
    if (draw) eq += (1 - skill) * .05 * draw;
    if (h.playsBoard) eq -= skill * .1;
    eq = Math.max(0, Math.min(1, eq));
    // good players adjust to who they're up against: thinner value and fewer bluffs against people who never fold
    const stOpp = opps.map(p => oppStats(mem, p.id)), loose = skill > .6 && stOpp.every(x => x && x.vpip > .38 && x.agg < .45);
    if (loose) t.bluff *= .3;
    const strong = eq > .78 + .03 * (nOpp - 1), good = eq > .55 + .06 * (nOpp - 1) - (loose ? .07 : 0), weak = eq < .33;
    const aggressor = view.log.filter(x => x.street === street - 1 && (x.a === 'raise' || x.a === 'bet')).slice(-1)[0], wasAgg = aggressor && aggressor.seat === view.seat;
    const potAfter = pot, spr = stack / Math.max(1, pot);
    const size = frac => { // how much to bet: readable players size by strength, good players mix it up
      const f = t.tell > .5 ? Math.max(.25, Math.min(1.6, .2 + (eq - .3) * 1.6 * t.tell + (1 - t.tell) * .5 + gauss() * .08)) : frac;
      return round(Math.max(L.minTo, view.high + f * (pot + toCall)));
    };
    const pick = () => { const opts = h.flushy || h.pairBoard ? [.5, .66, .75, 1] : [.33, .5, .66, .75]; return opts[Math.floor(R() * opts.length)] + (strong && R() < .15 * skill ? .5 : 0) + (loose && !weak ? .25 : 0); };
    if (L.check) {
      let bet = false, bluff = false;
      const pfAgg = street === 1 && view.log.some(x => x.street === 0 && (x.a === 'raise' || x.a === 'bet') && x.seat === view.seat) && !view.log.some(x => x.street === 0 && (x.a === 'raise' || x.a === 'bet') && x.seat !== view.seat && view.log.indexOf(x) > view.log.findIndex(y => y.seat === view.seat && y.street === 0 && (y.a === 'raise' || y.a === 'bet')));
      const firstIn = !view.log.some(x => x.street === street && (x.a === 'bet' || x.a === 'raise'));
      if (pfAgg && firstIn && nOpp <= 2 && !strong && R() < (.35 + t.agg * .45) * (nOpp === 1 ? 1 : .65) * (.6 + skill * .5)) { bet = true; bluff = !good; } // the continuation bet
      else if (strong) bet = R() < (t.agg * .8 + .25) * (1 - t.trap * (street < 3 ? .7 : .3));
      else if (good) bet = R() < Math.min(.95, t.agg * (wasAgg ? 1.1 : .75) + .1);
      else if (draw && street < 3) { bet = R() < t.agg * .5 + t.bluff * .6; bluff = bet; }
      else if (weak) { const fe = (nOpp === 1 ? 1 : nOpp === 2 ? .55 : .25) * (wasAgg ? 1.3 : .8) * (late > .6 ? 1.2 : .9); bet = R() < t.bluff * fe; bluff = bet; }
      else bet = R() < t.agg * .25 * (wasAgg ? 1.6 : 1);
      if (bet && L.raise) { const to = spr < .5 || (strong && spr < 1.2 && R() < .6) ? L.maxTo : size(pick()); dec = { a: 'raise', to: to > L.maxTo * .85 ? L.maxTo : to, bluff }; } else dec = { a: 'check' };
    } else {
      const odds = toCall / (pot + toCall), implied = draw && street < 3 ? (.03 + .06 * skill) * draw : 0;
      const bigBet = toCall > pot * .75, allIn = toCall >= stack;
      // more betting may follow on later streets, and a marginal hand rarely gets to see the river for free
      const future = [0, .16, .1, 0][street] * (h.cat >= 2 ? .4 : 1) * (1 - t.sticky * .8);
      let need = odds * (1 - t.sticky * .4) + future - implied + (bigBet ? (1 - t.sticky) * .07 : 0) + (nOpp > 1 ? .04 * (nOpp - 1) * (1 - t.sticky) : 0);
      const called = view.log.filter(x => x.seat === view.seat && x.street > 0 && x.a === 'call').length; // calling down gets harder each street
      need += called * .045 * (1 - t.sticky) + (street === 3 ? .05 * skill : 0);
      if (t.kind === 'weaktight') need += bigBet ? .14 : .07;
      if (t.kind === 'rock') need += .04;
      const raiseVal = strong && R() < t.agg * (1 - t.trap * (street < 3 ? .6 : .2)) * (allIn ? 0 : 1);
      const raiseBluff = !strong && !allIn && (draw && street < 3 ? R() < t.bluff * .4 : weak && nOpp === 1 ? R() < t.bluff * .15 : false);
      if ((raiseVal || raiseBluff) && L.raise) { const to = spr < 1.5 || R() < .2 * t.agg ? L.maxTo : round(view.high * (2.4 + R() * .8) + pot * .1); dec = { a: 'raise', to: to > L.maxTo * .8 ? L.maxTo : to, bluff: raiseBluff }; }
      else if (eq >= need || (eq >= need * .8 && R() < t.sticky * .5)) dec = { a: 'call' };
      else dec = { a: 'fold' };
      // the hard ones take longer
      const close = Math.abs(eq - need) < .08, big = toCall > stack * .3;
      if (close || big) think += (1200 + R() * 3500) * (t.skill > .7 ? 1 : .7);
      if (R() < .05 && big) think += 4000 + R() * 5000; // the occasional long tank
    }
    // timing tells: readable players act fast with weak hands and pause with strong ones (or the reverse when acting)
    if (t.tell > .5) think += (dec.a === 'raise' && !dec.bluff ? 900 : dec.a === 'check' ? -400 : 0) * t.tell;
  }
  if (dec.a === 'raise' && !L.raise) dec = { a: toCall ? 'call' : 'check' };
  dec.think = Math.max(450, Math.min(14000, think));
  return dec;
}
// After each hand every bot updates what it has seen (public play only) and how it feels.
function botObserve(bot, mem, hand, myId, bbCents) {
  const ids = {}; hand.order.forEach(i => { ids[i] = hand.p[i].id; });
  for (const i of hand.order) {
    const id = ids[i]; if (id === myId) continue; const o = mem.opp[id] || (mem.opp[id] = { hands: 0, vpip: 0, pfr: 0, bets: 0, calls: 0 });
    const acts = hand.log.filter(x => x.seat === i); o.hands++;
    if (acts.some(x => x.street === 0 && (x.a === 'call' || x.a === 'raise' || x.a === 'bet'))) o.vpip++;
    if (acts.some(x => x.street === 0 && (x.a === 'raise' || x.a === 'bet'))) o.pfr++;
    for (const x of acts) if (x.street > 0) { if (x.a === 'bet' || x.a === 'raise') o.bets++; else if (x.a === 'call') o.calls++; }
  }
  const meSeat = hand.order.find(i => ids[i] === myId); mem.tilt = (mem.tilt || 0) * .88;
  if (meSeat != null) { const p = hand.p[meSeat], net = p.stack - p.start; mem.net = (mem.net || 0) + net; mem.hands = (mem.hands || 0) + 1; if (net < -30 * bbCents) mem.tilt = Math.min(1, mem.tilt + bot.tilt * Math.min(1, -net / (100 * bbCents))); return net; }
  return 0;
}
/* ---------- table talk ---------- */
const CHAT = {
  hello: { friendly: ['hi all', 'evening folks', 'hey everyone, gl', 'howdy'], polite: ['gl all', 'hi', 'good luck'], cocky: ["who's ready to lose", 'lets gamble', 'shuffle up'], salty: ['here we go again', 'hi'], quiet: ['hi'] },
  bigwin: { friendly: ['woo!', 'finally!', 'ty ty', 'that was fun'], polite: ['ty', 'nice pot', 'whew'], cocky: ['ship it', 'too easy', 'pay the man', 'never in doubt'], salty: ['about time', 'finally something goes my way'], quiet: ['ty'] },
  badbeat: { friendly: ['oh come on', 'ouch', 'unreal', 'well that hurt'], polite: ['nh', 'wow', 'unlucky'], cocky: ['you called with THAT?', 'lol ok', 'sick'], salty: ['every time', 'are you kidding me', 'rigged', 'unbelievable'], quiet: ['nh'] },
  nh: { friendly: ['nice hand', 'nh!', 'well played'], polite: ['nh', 'gg'], cocky: ['lucky', 'sure'], salty: ['of course'], quiet: ['nh'] },
  bust: { friendly: ['well that was fun, gl all', "I'm out, thanks for the game"], polite: ['gg all'], cocky: ['reload time', 'that was just a warm up'], salty: ['done with this', 'unreal session'], quiet: ['gg'] },
  leave: { friendly: ['gotta run, gl everyone', 'thats me for tonight'], polite: ['gl all', 'thanks all'], cocky: ['cashing out, see ya'], salty: ['im done'], quiet: ['gl'] },
};
function botChat(bot, what, rnd) { const pool = (CHAT[what] || {})[bot.style] || []; if (!pool.length || rnd(1000) >= bot.chat * 1000 * ({ hello: .5, bigwin: .6, badbeat: .8, nh: .25, bust: .7, leave: .8 }[what] || .3)) return null; return pool[rnd(pool.length)]; }

const Poker = { PK_TIERS, PK_SEATS, PK_MAX_BOTS, PK_RAKE, STREET, PokerHand, BOTS, ARCH, PF_TOP, handKey, pfTop, readHand, equity, botDecide, botObserve, botChat };
if (typeof module !== 'undefined' && module.exports) module.exports = Poker; else G.Poker = Poker;
})(typeof window !== 'undefined' ? window : globalThis);
