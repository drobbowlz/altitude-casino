/* Altitude Casino — rules engine. Pure logic, no DOM. Shared by the app and the Node simulator. */
(function (G) {
'use strict';

/* ---------- Cards & RNG ---------- */
// Card = int 0..51. rank = c % 13 (0 = '2' … 8 = 'T', 9 = J, 10 = Q, 11 = K, 12 = A). suit = floor(c / 13): 0 ♠ 1 ♥ 2 ♦ 3 ♣
const RANKS = '23456789TJQKA', SUITS = 'shdc';
const rankOf = c => c % 13, suitOf = c => (c / 13) | 0;
const RANK_NAME = ['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
const RANK_PLURAL = ['Twos','Threes','Fours','Fives','Sixes','Sevens','Eights','Nines','Tens','Jacks','Queens','Kings','Aces'];
const cardStr = c => RANKS[rankOf(c)] + SUITS[suitOf(c)];

// Cryptographically secure, unbiased integer in [0, n). Falls back to Math.random only if no Web Crypto.
const cr = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) ? globalThis.crypto : null;
const buf = new Uint32Array(256); let bi = 256;
function u32() { if (bi >= 256) { cr.getRandomValues(buf); bi = 0; } return buf[bi++]; }
let rint = function (n) {
  if (!cr) return Math.floor(Math.random() * n);
  const lim = Math.floor(4294967296 / n) * n; let x;
  do { x = u32(); } while (x >= lim);
  return x % n;
};
function setRng(fn) { rint = fn; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

/* ---------- Shoe ---------- */
const PEN = { 1: 0.65, 2: 0.70, 6: 0.78, 8: 0.80 }; // typical cut-card placement
class Shoe {
  constructor(decks) { this.decks = decks; this.shuffle(); }
  shuffle() {
    const n = this.decks * 52; this.cards = new Array(n);
    for (let i = 0; i < n; i++) this.cards[i] = i % 52;
    shuffle(this.cards); this.pos = 0;
    const p = (PEN[this.decks] || 0.75) - 0.03 + rint(61) / 1000; // dealer places the cut card by hand: ±3%
    this.cut = Math.round(n * p); this.needsShuffle = false; this.shuffles = (this.shuffles || 0) + 1;
  }
  draw() {
    if (this.pos >= this.cards.length) { this.shuffle(); }
    const c = this.cards[this.pos++];
    if (this.pos >= this.cut) this.needsShuffle = true;
    return c;
  }
  get remaining() { return this.cards.length - this.pos; }
  get size() { return this.cards.length; }
}

/* ---------- Blackjack ---------- */
const bjVal = c => { const r = c % 13; return r < 8 ? r + 2 : r < 12 ? 10 : 11; };
function bjTotal(cards) {
  let t = 0, a = 0;
  for (const c of cards) { const v = bjVal(c); t += v; if (v === 11) a++; }
  while (t > 21 && a) { t -= 10; a--; }
  return { total: t, soft: a > 0 };
}
const isBJ = cards => cards.length === 2 && bjTotal(cards).total === 21;

const BJ_DEFAULT = { decks: 6, h17: true, bjPays: 1.5, das: true, surrender: true, rsa: false, maxHands: 4, min: 15, max: 5000 };

// Multi-deck basic strategy (4–8 decks), adjusted for H17/S17, DAS and late surrender.
// Returns 'H' hit, 'S' stand, 'D' double, 'P' split, 'R' surrender — already resolved against what is allowed.
function bjStrategy(cards, upCard, r, allow) {
  allow = allow || { double: cards.length === 2, split: cards.length === 2, surrender: cards.length === 2 && r.surrender };
  const d = upCard; // dealer upcard VALUE 2..11
  const { total: t, soft } = bjTotal(cards);
  const pair = cards.length === 2 && bjVal(cards[0]) === bjVal(cards[1]);
  const pv = pair ? bjVal(cards[0]) : 0;
  // Late surrender
  if (allow.surrender && !soft) {
    let sur = false;
    if (pair && pv === 8) sur = r.h17 && d === 11;
    else if (!pair || pv === 7) {
      if (t === 16 && (d >= 9)) sur = true;
      if (t === 15 && (d === 10 || (r.h17 && d === 11))) sur = true;
      if (t === 17 && r.h17 && d === 11) sur = true;
    }
    if (sur) return 'R';
  }
  // Splits
  if (pair && allow.split) {
    let sp = false;
    switch (pv) {
      case 11: sp = true; break;
      case 10: sp = false; break;
      case 9: sp = (d >= 2 && d <= 6) || d === 8 || d === 9; break;
      case 8: sp = true; break;
      case 7: sp = d <= 7; break;
      case 6: sp = r.das ? d <= 6 : d >= 3 && d <= 6; break;
      case 5: sp = false; break;
      case 4: sp = r.das && (d === 5 || d === 6); break;
      default: sp = r.das ? d <= 7 : d >= 4 && d <= 7; // 2s, 3s
    }
    if (sp) return 'P';
  }
  const dbl = allow.double;
  if (soft) {
    if (t >= 20) return 'S';
    if (t === 19) return (dbl && r.h17 && d === 6) ? 'D' : 'S';
    if (t === 18) {
      if (dbl && (r.h17 ? d <= 6 : d >= 3 && d <= 6)) return 'D';
      return d <= 8 ? 'S' : 'H';
    }
    if (t === 17) return (dbl && d >= 3 && d <= 6) ? 'D' : 'H';
    if (t === 16 || t === 15) return (dbl && d >= 4 && d <= 6) ? 'D' : 'H';
    return (dbl && (d === 5 || d === 6)) ? 'D' : 'H'; // soft 13–14
  }
  if (t >= 17) return 'S';
  if (t >= 13) return d <= 6 ? 'S' : 'H';
  if (t === 12) return d >= 4 && d <= 6 ? 'S' : 'H';
  if (t === 11) return dbl && (d <= 10 || r.h17) ? 'D' : 'H';
  if (t === 10) return dbl && d <= 9 ? 'D' : 'H';
  if (t === 9) return dbl && d >= 3 && d <= 6 ? 'D' : 'H';
  return 'H';
}
const ACTION_OF = { H: 'hit', S: 'stand', D: 'double', P: 'split', R: 'surrender' };

// House edge estimate for basic strategy (Arnold Snyder / Peter Griffin rule effects, Blackbelt in Blackjack).
// Snyder base: S17, double any two, no DAS, resplit to 4 except aces, split aces one card, no surrender, 3:2.
function bjHouseEdge(r) {
  const base = { 1: 0.02, 2: -0.31, 4: -0.48, 6: -0.54, 8: -0.57 }[r.decks];
  const col = r.decks === 1 ? 0 : r.decks === 2 ? 1 : 2;
  const parts = [{ label: r.decks + (r.decks > 1 ? ' decks' : ' deck') + ', base rules', v: base }];
  if (r.h17) parts.push({ label: 'Dealer hits soft 17', v: [-0.19, -0.20, -0.21][col] });
  if (r.das) parts.push({ label: 'Double after split', v: 0.14 });
  if (r.rsa) parts.push({ label: 'Resplit aces', v: [0.03, 0.05, 0.07][col] });
  if (r.surrender) parts.push({ label: 'Late surrender', v: r.h17 ? [0.03, 0.06, 0.09][col] : [0.02, 0.05, 0.08][col] });
  if (r.bjPays === 1.2) parts.push({ label: 'Blackjack pays 6 to 5', v: [-1.45, -1.42, -1.39][col] }); // 6:5 penalty: our 20M-round simulation measured 1.38% for 6 decks
  const adv = parts.reduce((s, p) => s + p.v, 0);
  return { edge: -adv, parts };
}

// Dealer final-total distribution by upcard (infinite-deck), conditioned on no dealer blackjack (US peek game).
function dealerOutcomes(up, h17) {
  const P = v => v === 10 ? 4 / 13 : 1 / 13;
  const vals = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const memo = new Map();
  function go(total, softAces) {
    while (total > 21 && softAces) { total -= 10; softAces--; }
    const soft = softAces > 0;
    if (total > 21) return [0, 0, 0, 0, 0, 1];
    if (total > 17 || (total === 17 && !(soft && h17))) return [17, 18, 19, 20, 21].map(x => x === total ? 1 : 0).concat([0]);
    const k = total + ':' + softAces; if (memo.has(k)) return memo.get(k);
    const out = [0, 0, 0, 0, 0, 0];
    for (const v of vals) { const sub = go(total + v, softAces + (v === 11 ? 1 : 0)); for (let i = 0; i < 6; i++) out[i] += P(v) * sub[i]; }
    memo.set(k, out); return out;
  }
  const out = [0, 0, 0, 0, 0, 0]; let norm = 0;
  for (const v of vals) {
    if ((up === 11 && v === 10) || (up === 10 && v === 11)) continue; // would be blackjack — dealer peeked
    const sub = go(up + v, (up === 11 ? 1 : 0) + (v === 11 ? 1 : 0));
    for (let i = 0; i < 6; i++) out[i] += P(v) * sub[i];
    norm += P(v);
  }
  return out.map(x => x / norm); // [17,18,19,20,21,bust]
}

/* ---------- Blackjack variants ----------
   std   Standard blackjack (rules set per table).
   free  Free Bet Blackjack (Geoff Hall): free doubles on a two-card hard 9-11 (after splits too), free splits on every
         pair except tens up to four hands, dealer 22 pushes every hand still in play except a blackjack. Optional Push 22.
         Sources: Colorado Limited Gaming Rule 21 (Free Bet Blackjack, Push 22 schedule A), N.J.A.C. 13:69F-2.31,
         Tulalip Free Bet rack card, Wizard of Odds (1.04% six decks H17).
   match Blackjack Match: standard blackjack with the Blackjack Match bet (58 Pa. Code §633c.10, paytable A at its $10,000
         seed, $1-$5 wager) and Match the Dealer (WSGC Match Bonus paytables, paid per matching card).
   dx    Double Exposure (WSGC Double Exposure rules): both dealer cards face up, dealer wins ties except a player blackjack,
         blackjack pays even money, double on hard 9-11 only, split once, no insurance or surrender. */
const BJ_VARIANTS = {
  std: { name: 'Blackjack', sides: [] },
  free: { name: 'Free Bet Blackjack', sides: ['p22'], fixed: { h17: true, bjPays: 1.5, das: true, surrender: false, rsa: true, maxHands: 4 }, decks: [6] },
  match: { name: 'Blackjack Match', sides: ['bjm', 'mtd'], decks: [6, 8] },
  dx: { name: 'Double Exposure', sides: [], fixed: { h17: false, bjPays: 1, das: true, surrender: false, rsa: false, maxHands: 2 }, decks: [6] },
};
const bjVariant = r => BJ_VARIANTS[r && r.variant] ? r.variant : 'std';
// Force a variant's fixed rules (the rules that define the game) over whatever the table asked for.
function bjRules(r) {
  const out = Object.assign({}, BJ_DEFAULT, r || {}); out.variant = bjVariant(out);
  const V = BJ_VARIANTS[out.variant];
  if (V.fixed) Object.assign(out, V.fixed);
  if (V.decks && !V.decks.includes(out.decks)) out.decks = V.decks.includes(6) ? 6 : V.decks[0];
  return out;
}
// Match the Dealer pays per matching card (WSGC Match Bonus paytables #1 two decks, #4 six decks, #5 eight decks).
const MATCH_PAYS = {
  2: { s2: 0, s1o1: 23, o2: 8, s1: 19, o1: 4 },
  6: { s2: 22, s1o1: 15, o2: 8, s1: 11, o1: 4 },
  8: { s2: 28, s1o1: 17, o2: 6, s1: 14, o1: 3 },
};
// Blackjack Match, paytable A, with the progressive levels fixed at the $10,000 seed for a $1 bet.
const BJM_PAYS = { akMatch: 10000, match: 1000, bothSuited: 200, both: 30, suited: 10, bj: 5, ace: 3 };
const BJM_MAX = 5;
// Push 22 (Colorado schedule A): the dealer's final hand is exactly 22. Suited = every dealer card one suit; colored = one color.
const PUSH22_PAYS = { suited: 50, colored: 20, other: 8 };
const BJ_SIDES = {
  p22: { name: 'Push 22', short: '22', blurb: 'Wins when the dealer finishes on exactly 22: 50 to 1 all one suit, 20 to 1 all one color, 8 to 1 any other 22.' },
  bjm: { name: 'Blackjack Match', short: 'BJ', max: BJM_MAX, blurb: 'Your first two cards need an Ace. Pays 3 to 1 for any Ace, up to 10,000 to 1 when you and the dealer hold the same suited Ace-King. $1 to $5.' },
  mtd: { name: 'Match the Dealer', short: 'MATCH', blurb: 'Each of your first two cards that matches the dealer’s up card in rank pays; a card that matches in rank and suit pays more.' },
};
// Match the Dealer: s = cards matching the up card in rank and suit, o = rank only.
function matchResult(p, d, decks) {
  let s = 0, o = 0;
  for (const c of p) if (rankOf(c) === rankOf(d)) { if (c === d) s++; else o++; }
  const T = MATCH_PAYS[decks] || MATCH_PAYS[6];
  const key = s === 2 ? 's2' : s === 1 && o === 1 ? 's1o1' : o === 2 ? 'o2' : s === 1 ? 's1' : o === 1 ? 'o1' : null;
  const label = { s2: 'Two suited matches', s1o1: 'A suited match and a match', o2: 'Two matches', s1: 'Suited match', o1: 'Match' }[key];
  return key && T[key] ? { pays: T[key], label } : null;
}
// Blackjack Match: the player's first two cards against the dealer's two cards. Only the top result pays.
function bjMatchResult(p, d) {
  if (rankOf(p[0]) !== 12 && rankOf(p[1]) !== 12) return null;
  const pbj = isBJ(p), dbj = isBJ(d), suited = h => suitOf(h[0]) === suitOf(h[1]);
  const ten = h => rankOf(h[0]) === 12 ? rankOf(h[1]) : rankOf(h[0]);
  if (pbj && dbj) {
    if (suited(p) && suited(d) && suitOf(p[0]) === suitOf(d[0]) && ten(p) === ten(d)) return ten(p) === 11 ? { pays: BJM_PAYS.akMatch, label: 'Matching suited Ace-King blackjacks' } : { pays: BJM_PAYS.match, label: 'Matching suited blackjacks' };
    if (suited(p) && suited(d)) return { pays: BJM_PAYS.bothSuited, label: 'You and the dealer: suited blackjacks' };
    return { pays: BJM_PAYS.both, label: 'You and the dealer: blackjacks' };
  }
  if (pbj && suited(p)) return { pays: BJM_PAYS.suited, label: 'Suited blackjack' };
  if (pbj) return { pays: BJM_PAYS.bj, label: 'Blackjack' };
  return { pays: BJM_PAYS.ace, label: 'Ace' };
}
// Push 22 on the dealer's final cards.
function push22Result(dealer) {
  if (bjTotal(dealer).total !== 22) return null;
  const ss = dealer.map(suitOf), red = x => x === 1 || x === 2;
  if (ss.every(x => x === ss[0])) return { pays: PUSH22_PAYS.suited, label: 'Dealer 22, all one suit' };
  if (ss.every(x => red(x) === red(ss[0]))) return { pays: PUSH22_PAYS.colored, label: 'Dealer 22, all one color' };
  return { pays: PUSH22_PAYS.other, label: 'Dealer 22' };
}
// Exact odds of a side bet on the player's two cards and dealer cards, dealt without replacement from `decks` decks
// (every card identity enumerated). nd = how many dealer cards the bet looks at (1 or 2).
function sideOdds(fn, decks, nd = 1) {
  const N = 52 * decks, out = new Map(); let ev = 0;
  const left = (c, used) => decks - used.filter(x => x === c).length;
  for (let a = 0; a < 52; a++) for (let b = 0; b < 52; b++) {
    const nb = left(b, [a]); if (nb <= 0) continue; const pab = decks / N * nb / (N - 1);
    for (let c = 0; c < 52; c++) {
      const nc = left(c, [a, b]); if (nc <= 0) continue; const pc = pab * nc / (N - 2);
      if (nd === 1) { const r = fn([a, b], [c]); if (r) { out.set(r.label, (out.get(r.label) || 0) + pc); ev += pc * r.pays; } else ev -= pc; continue; }
      for (let d = 0; d < 52; d++) {
        const ndd = left(d, [a, b, c]); if (ndd <= 0) continue; const p = pc * ndd / (N - 3), r = fn([a, b], [c, d]);
        if (r) { out.set(r.label, (out.get(r.label) || 0) + p); ev += p * r.pays; } else ev -= p;
      }
    }
  }
  return { edge: -ev * 100, hits: [...out.entries()].map(([label, p]) => ({ label, p })) };
}
// Push 22, infinite deck: chance the dealer ends on 22 with every card one suit / one color / otherwise.
// Suits are independent of ranks, so each card after the first keeps the suit with chance 1/4 and the color with 1/2.
function push22Odds(h17) {
  const memo = new Map();
  function go(total, aces, ws, wc) { // returns [P(22)*ws-weighted, *wc-weighted, plain]
    let t = total, a = aces; while (t > 21 && a) { t -= 10; a--; }
    if (t > 21) return t === 22 ? [ws, wc, 1] : [0, 0, 0];
    if (t > 17 || (t === 17 && !(a && h17))) return [0, 0, 0];
    const k = `${t},${a}`; let r = memo.get(k);
    if (!r) { r = [0, 0, 0]; for (const v of VALS) { const x = go(t + v, a + (v === 11), 1, 1); r[0] += PV(v) * x[0] / 4; r[1] += PV(v) * x[1] / 2; r[2] += PV(v) * x[2]; } memo.set(k, r); }
    return [r[0] * ws, r[1] * wc, r[2]];
  }
  let su = 0, co = 0, all = 0;
  for (const u of VALS) for (const h of VALS) {
    if ((u === 11 && h === 10) || (u === 10 && h === 11)) continue; // a dealer blackjack is 21, never 22
    const p = PV(u) * PV(h), x = go(u + h, (u === 11) + (h === 11), 1, 1);
    su += p * x[0] / 4; co += p * x[1] / 2; all += p * x[2];
  }
  return { suited: su, colored: co - su, other: all - co, any: all };
}
const SIDE_EDGE_CACHE = {};
function bjSideEdge(key, decks, h17 = true) {
  const k = key + decks + h17; if (k in SIDE_EDGE_CACHE) return SIDE_EDGE_CACHE[k];
  let v = null;
  if (key === 'mtd') v = sideOdds((p, d) => matchResult(p, d[0], decks), decks).edge;
  else if (key === 'bjm') v = sideOdds(bjMatchResult, decks, 2).edge;
  else if (key === 'p22') { const q = push22Odds(h17); v = -(q.suited * PUSH22_PAYS.suited + q.colored * PUSH22_PAYS.colored + q.other * PUSH22_PAYS.other - (1 - q.any)) * 100; }
  return (SIDE_EDGE_CACHE[k] = v);
}

/* ---------- Strategy solver (infinite deck) ----------
   Works out the best play for any of the variants by expected value, so the coach is right for every rule set:
   dealer 22 pushing, free doubles and splits (a free bet only wins, it never loses), the dealer winning ties,
   and a dealer hand that is fully visible. Totals: index 0-4 = dealer 17-21, 5 = 22, 6 = 23 or more. */
const PV = v => v === 10 ? 4 / 13 : 1 / 13, VALS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const DD_MEMO = new Map();
function dealerDist(total, aces, h17) { // dealer drawing from a total with `aces` aces counted as 11
  while (total > 21 && aces) { total -= 10; aces--; }
  if (total > 21) return total === 22 ? [0, 0, 0, 0, 0, 1, 0] : [0, 0, 0, 0, 0, 0, 1];
  if (total > 17 || (total === 17 && !(aces && h17))) { const o = [0, 0, 0, 0, 0, 0, 0]; o[total - 17] = 1; return o; }
  const k = total * 100 + aces * 10 + (h17 ? 1 : 0); if (DD_MEMO.has(k)) return DD_MEMO.get(k);
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const v of VALS) { const s = dealerDist(total + v, aces + (v === 11), h17); for (let i = 0; i < 7; i++) out[i] += PV(v) * s[i]; }
  DD_MEMO.set(k, out); return out;
}
// Dealer outcome from an up card (hole unknown). peek: the dealer has already checked for blackjack.
function dealerFromUp(up, h17, peek) {
  const out = [0, 0, 0, 0, 0, 0, 0]; let norm = 0;
  for (const v of VALS) {
    if (peek && ((up === 11 && v === 10) || (up === 10 && v === 11))) continue;
    const s = dealerDist(up + v, (up === 11) + (v === 11), h17); for (let i = 0; i < 7; i++) out[i] += PV(v) * s[i]; norm += PV(v);
  }
  return out.map(x => x / norm);
}
// Chance the dealer finishes on exactly 22 (blackjacks count as not 22), for the Push 22 bet.
function dealerFinal22(h17) { let q = 0; for (const u of VALS) q += PV(u) * dealerFromUp(u, h17, false)[5]; return q; }
// Stand against a dealer distribution: [win, push, lose].
function standWPL(pt, d, rr) {
  let w = d[6], p = 0, l = 0;
  if (rr.push22) p += d[5]; else w += d[5];
  for (let i = 0; i < 5; i++) { const dt = 17 + i; if (pt > dt) w += d[i]; else if (pt === dt) { if (rr.tieLose) l += d[i]; else p += d[i]; } else l += d[i]; }
  return [w, p, l];
}
function solverFor(r) {
  const v = bjVariant(r), rr = { push22: v === 'free', tieLose: v === 'dx', free: v === 'free', dbl911: v === 'dx', das: r.das, h17: r.h17, surrender: r.surrender && v !== 'free' && v !== 'dx' };
  const cache = new Map();
  function ctx(d) { // all values for one dealer distribution
    const key = d.map(x => x.toFixed(12)).join(','); if (cache.has(key)) return cache.get(key);
    const S = []; for (let t = 0; t <= 21; t++) S[t] = standWPL(t, d, rr);
    const memo = new Map();
    const stand = (t, sr, sf) => { const [w, , l] = S[t]; return (sr + sf) * w - sr * l; };
    // best of hit/stand from a hand total; stakes sr (real) and sf (free) fixed
    function play(t, soft, sr, sf) {
      if (t > 21) return -sr;
      const k = t * 1000 + soft * 100 + sr * 10 + sf; if (memo.has(k)) return memo.get(k);
      let best = stand(t, sr, sf);
      if (t < 21) { const h = hitEV(t, soft, sr, sf); if (h > best) best = h; }
      memo.set(k, best); return best;
    }
    function hitEV(t, soft, sr, sf) {
      let e = 0; for (const v of VALS) { let nt = t + v, ns = soft + (v === 11); while (nt > 21 && ns) { nt -= 10; ns--; } e += PV(v) * (nt > 21 ? -sr : play(nt, ns ? 1 : 0, sr, sf)); }
      return e;
    }
    function doubleEV(t, soft, sr, sf) {
      let e = 0; for (const v of VALS) { let nt = t + v, ns = soft + (v === 11); while (nt > 21 && ns) { nt -= 10; ns--; } e += PV(v) * (nt > 21 ? -sr : stand(nt, sr, sf)); }
      return e;
    }
    const o = { stand, play, hitEV, doubleEV, S }; cache.set(key, o); return o;
  }
  // Best value of a two-card hand (after a split too), and every option's EV.
  function options(cards, d, allow, stake) {
    const C = ctx(d), { total: t, soft } = bjTotal(cards), sr = stake.r, sf = stake.f, s = soft ? 1 : 0, out = {};
    out.stand = C.stand(Math.min(t, 21), sr, sf);
    if (allow.hit !== false && t < 21) out.hit = C.hitEV(t, s, sr, sf);
    if (allow.double && cards.length === 2) {
      const freeD = rr.free && !soft && t >= 9 && t <= 11;
      if (!rr.dbl911 || (!soft && t >= 9 && t <= 11)) out.double = freeD ? C.doubleEV(t, s, sr, sf + 1) : C.doubleEV(t, s, sr + 1, sf);
    }
    if (allow.split && cards.length === 2 && bjVal(cards[0]) === bjVal(cards[1])) {
      const pv = bjVal(cards[0]), freeS = rr.free && pv !== 10;
      const one = (st) => { let e = 0; for (const v of VALS) { const hc = [cards[0], v === 11 ? 12 : v === 10 ? 8 : v - 2];
        if (pv === 11) { e += PV(v) * C.stand(bjTotal(hc).total, st.r, st.f); continue; }
        const sub = options(hc, d, { double: rr.das, split: false }, st); e += PV(v) * Math.max(...Object.values(sub)); } return e; };
      out.split = one({ r: sr, f: sf }) + one(freeS ? { r: 0, f: 1 } : { r: 1, f: 0 });
    }
    if (allow.surrender && rr.surrender && cards.length === 2) out.surrender = -0.5 * sr;
    return out;
  }
  return { rr, ctx, options };
}
// The coach for any variant: best play by expected value. dealer = the dealer's cards as the player sees them
// (Double Exposure uses both; other games only the up card). stake: units of real (r) and free (f) money on the hand.
function bjAdvise(r, cards, dealer, acts, stake) {
  const S = bjSolver(r);
  const d = bjVariant(r) === 'dx' && dealer[1] != null ? (() => { const t = bjTotal(dealer.slice(0, 2)); return dealerDist(t.total, t.soft ? 1 : 0, r.h17); })() : dealerFromUp(bjVal(dealer[0]), r.h17, true);
  const ev = S.options(cards, d, { hit: acts.hit, double: acts.double, split: acts.split, surrender: acts.surrender }, stake || { r: 1, f: 0 });
  let best = 'stand', bv = -Infinity; for (const k in ev) if (ev[k] > bv + 1e-12) { bv = ev[k]; best = k; }
  return { best, ev };
}
// House edge shown to players: standard rules from the rule-effects table; Free Bet and Double Exposure from
// test/variants.js simulations (Free Bet agrees with the Wizard of Odds' 1.04%). Match Bonus side bets are extra.
const BJ_VARIANT_EDGE = { free: 1.04, dx: 0.71 };
function bjEdge(r) { r = bjRules(r); return BJ_VARIANT_EDGE[r.variant] !== undefined ? BJ_VARIANT_EDGE[r.variant] : bjHouseEdge(r).edge; }
const SOLVERS = new Map();
function bjSolver(r) { const k = [bjVariant(r), r.h17, r.das, r.surrender].join(); if (!SOLVERS.has(k)) SOLVERS.set(k, solverFor(r)); return SOLVERS.get(k); }
// Expected return of the whole game (per unit bet) for a rule set, infinite deck, best play: the house edge in %.
function bjSolveEdge(r) {
  r = bjRules(r); const v = r.variant, S = bjSolver(r), cardOf = x => x === 11 ? 12 : x === 10 ? 8 : x - 2;
  let ev = 0;
  for (const a of VALS) for (const b of VALS) {
    const pp = PV(a) * PV(b), pc = [cardOf(a), cardOf(b)], pbj = isBJ(pc);
    if (v === 'dx') {
      for (const x of VALS) for (const y of VALS) {
        const pd = PV(x) * PV(y), dc = [cardOf(x), cardOf(y)];
        if (isBJ(dc)) { ev += pp * pd * (pbj ? 1 : -1); continue; }
        if (pbj) { ev += pp * pd * r.bjPays; continue; }
        const dt = bjTotal(dc), d = dealerDist(dt.total, dt.soft ? 1 : 0, r.h17);
        ev += pp * pd * Math.max(...Object.values(S.options(pc, d, { double: true, split: true, surrender: false }, { r: 1, f: 0 })));
      }
      continue;
    }
    for (const u of VALS) {
      const pu = PV(u), pdbj = u === 11 ? PV(10) : u === 10 ? PV(11) : 0;
      ev += pp * pu * pdbj * (pbj ? 0 : -1);
      const rest = pp * pu * (1 - pdbj); if (!rest) continue;
      if (pbj) { ev += rest * r.bjPays; continue; }
      ev += rest * Math.max(...Object.values(S.options(pc, dealerFromUp(u, r.h17, true), { double: true, split: true, surrender: r.surrender }, { r: 1, f: 0 })));
    }
  }
  return -ev * 100;
}

// Blackjack table engine. Each betting spot has an owner (player id); every owner has their own bankroll.
// Single-player code can keep using `bank` (the owner 'me').
class Blackjack {
  constructor(rules, bank) {
    this.r = bjRules(rules);
    this.banks = { me: bank || 0 }; this.state = 'betting';
    this.shoe = new Shoe(this.r.decks); this.needBurn = true; this.freshShoe = true;
  }
  get bank() { return this.banks.me; }
  set bank(v) { this.banks.me = v; }
  setRules(rules) {
    if (this.state !== 'betting') return false;
    const before = this.r.decks; this.r = bjRules(Object.assign({}, this.r, rules));
    if (this.r.decks !== before) { this.shoe = new Shoe(this.r.decks); this.needBurn = true; this.freshShoe = true; }
    return true;
  }
  ownerOf(s) { return this.spots[s].pid; }
  bankOf(s) { return this.banks[this.ownerOf(s)] || 0; }
  pay(s, amt) { const p = this.ownerOf(s); this.banks[p] = (this.banks[p] || 0) + amt; }
  // Side bets allowed at this table, and a reason a side bet can't be made (null if fine).
  sideKeys() { return BJ_VARIANTS[this.r.variant].sides; }
  sideError(key, amt, main, sides) {
    if (!this.sideKeys().includes(key)) return 'That bet isn’t offered at this table.';
    if (!main) return 'Place your main bet first.';
    if (amt < 1) return `${BJ_SIDES[key].name}: the minimum is $1.`;
    if (amt > main + 1e-9) return `${BJ_SIDES[key].name} can’t be more than your main bet.`;
    if (BJ_SIDES[key].max && amt > BJ_SIDES[key].max + 1e-9) return `${BJ_SIDES[key].name} is a $1 to $${BJ_SIDES[key].max} bet.`;
    return null;
  }
  validate(bets, owners, sides) {
    owners = owners || bets.map(() => 'me');
    const per = {};
    let any = false;
    for (let i = 0; i < bets.length; i++) {
      const b = bets[i]; if (!b) continue; any = true;
      if (b < this.r.min || b > this.r.max) return `Each bet must be between $${this.r.min} and $${this.r.max.toLocaleString()}.`;
      per[owners[i]] = (per[owners[i]] || 0) + b;
      const sd = sides && sides[i]; if (sd) for (const k in sd) { if (!sd[k]) continue; const e = this.sideError(k, sd[k], b, sd); if (e) return e; per[owners[i]] += sd[k]; }
    }
    if (!any) return 'Place a bet first.';
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips for that bet.';
    return null;
  }
  // bet = everything riding on the hand; free = the part that is a free bet (Free Bet Blackjack), base = one unit.
  newHand(b, free) { return { cards: [], bet: b, free: free || 0, base: b, done: false, doubled: false, split: false, splitAces: false, result: null }; }
  // Money back to the player for a result: a free bet only ever adds winnings.
  retFor(hand, result) { const real = hand.bet - hand.free; return result === 'win' ? real + hand.bet : result === 'push' ? real : 0; }
  // Settle one side bet: pays x to 1 or loses.
  side(s, key, res, ev) {
    const sp = this.spots[s], amt = sp.sides[key]; if (!amt || sp.sideDone[key]) return; sp.sideDone[key] = true;
    const ret = res ? amt * (res.pays + 1) : 0; if (ret) this.pay(s, ret);
    ev.push({ t: 'side', spot: s, key, bet: amt, ret, win: !!res, label: res ? res.label : '', pays: res ? res.pays : 0 });
  }
  give(s, h, ev, side) {
    const c = this.shoe.draw(); this.spots[s].hands[h].cards.push(c);
    ev.push({ t: 'card', spot: s, hand: h, card: c, side: !!side });
  }
  start(bets, owners, sides) {
    owners = owners || bets.map(() => 'me');
    const err = this.validate(bets, owners, sides); if (err) throw new Error(err);
    const dx = this.r.variant === 'dx';
    const ev = [];
    if (this.shoe.needsShuffle || this.freshShoe) {
      if (this.shoe.needsShuffle) this.shoe.shuffle();
      ev.push({ t: 'shuffle' }); this.needBurn = true; this.freshShoe = false;
    }
    if (this.needBurn) { this.shoe.draw(); ev.push({ t: 'burn' }); this.needBurn = false; }
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {};
    this.spots = bets.map((b, i) => {
      if (!(b > 0)) return null;
      const sd = {}; const src = sides && sides[i] || {}; for (const k of this.sideKeys()) if (src[k] > 0) sd[k] = src[k];
      return { bet: b, pid: owners[i], hands: [this.newHand(b)], ins: 0, sides: sd, sideDone: {} };
    });
    this.order = this.spots.map((s, i) => s ? i : -1).filter(i => i >= 0);
    this.wagered = 0;
    for (const s of this.order) { const sp = this.spots[s]; let t = bets[s]; for (const k in sp.sides) t += sp.sides[k]; this.pay(s, -t); this.wageredBy[owners[s]] = (this.wageredBy[owners[s]] || 0) + t; this.wagered += t; }
    this.dealer = [];
    for (let round = 0; round < 2; round++) {
      for (const s of this.order) this.give(s, 0, ev);
      const c = this.shoe.draw(); this.dealer.push(c);
      ev.push({ t: 'card', spot: -1, card: c, down: round === 1 && !dx });
    }
    // Side bets on the first cards settle straight away: Match the Dealer, and Blackjack Match without an Ace.
    for (const s of this.order) {
      const sp = this.spots[s], pc = sp.hands[0].cards, up = this.dealer[0]; sp.first = pc.slice();
      if (sp.sides.mtd) this.side(s, 'mtd', matchResult(pc, up, this.r.decks), ev);
      if (sp.sides.bjm && rankOf(pc[0]) !== 12 && rankOf(pc[1]) !== 12) this.side(s, 'bjm', null, ev); // no Ace: loses at once
    }
    if (dx) return ev.concat(this.dxOpen());
    if (bjVal(this.dealer[0]) === 11) { this.state = 'insurance'; ev.push({ t: 'insurance', spots: this.order.slice() }); return ev; }
    return ev.concat(this.afterInsurance());
  }
  wager(s, amt) { this.pay(s, -amt); const p = this.ownerOf(s); this.wageredBy[p] = (this.wageredBy[p] || 0) + amt; this.wagered += amt; }
  insurance(take) { // take: {spotIndex: true}
    if (this.state !== 'insurance') throw new Error('No insurance offered');
    const ev = [];
    for (const s of this.order) {
      if (!take[s]) continue;
      const sp = this.spots[s], hand = sp.hands[0];
      if (isBJ(hand.cards)) { // even money
        const ret = hand.bet * 2; this.pay(s, ret); hand.done = true; hand.result = 'even';
        ev.push({ t: 'settle', spot: s, hand: 0, result: 'even', bet: hand.bet, ret }, { t: 'clearHand', spot: s, hand: 0 });
      } else {
        const cost = hand.bet / 2;
        if (this.bankOf(s) + 1e-9 >= cost) { this.wager(s, cost); sp.ins = cost; ev.push({ t: 'insBet', spot: s, amount: cost }); }
      }
    }
    return ev.concat(this.afterInsurance());
  }
  afterInsurance() {
    const ev = []; const up = bjVal(this.dealer[0]); const dbj = isBJ(this.dealer);
    if (up >= 10) ev.push({ t: 'peek', bj: dbj });
    for (const s of this.order) {
      const sp = this.spots[s]; if (!sp.ins) continue;
      if (dbj) { const ret = sp.ins * 3; this.pay(s, ret); ev.push({ t: 'insResult', spot: s, win: true, ret, amount: sp.ins }); }
      else ev.push({ t: 'insResult', spot: s, win: false, ret: 0, amount: sp.ins });
    }
    if (!dbj) this.holeSides(ev, false, true); // no dealer blackjack: Blackjack Match can be settled now
    if (dbj) {
      ev.push({ t: 'reveal', card: this.dealer[1], total: 21, bj: true }); this.holeSides(ev, true);
      for (const s of this.order) {
        const hand = this.spots[s].hands[0]; if (hand.done) continue;
        const push = isBJ(hand.cards); const ret = push ? hand.bet : 0; this.pay(s, ret); hand.done = true; hand.result = push ? 'push' : 'lose';
        ev.push({ t: 'settle', spot: s, hand: 0, result: hand.result, bet: hand.bet, ret });
      }
      this.endRound(ev); return ev;
    }
    for (const s of this.order) {
      const hand = this.spots[s].hands[0]; if (hand.done) continue;
      if (isBJ(hand.cards)) {
        const ret = hand.bet + hand.bet * this.r.bjPays; this.pay(s, ret); hand.done = true; hand.result = 'bj';
        ev.push({ t: 'settle', spot: s, hand: 0, result: 'bj', bet: hand.bet, ret }, { t: 'clearHand', spot: s, hand: 0 });
      }
    }
    this.state = 'playing'; this.advance(ev); return ev;
  }
  // Double Exposure: both dealer cards are up, so a dealer blackjack is known at once. Tied blackjacks go to the player.
  dxOpen() {
    const ev = [];
    if (isBJ(this.dealer)) {
      ev.push({ t: 'peek', bj: true }, { t: 'reveal', card: this.dealer[1], total: 21, bj: true });
      for (const s of this.order) {
        const hand = this.spots[s].hands[0], pbj = isBJ(hand.cards), ret = pbj ? hand.bet * (1 + this.r.bjPays) : 0;
        this.pay(s, ret); hand.done = true; hand.result = pbj ? 'bj' : 'lose';
        ev.push({ t: 'settle', spot: s, hand: 0, result: hand.result, bet: hand.bet, ret });
      }
      this.endRound(ev); return ev;
    }
    for (const s of this.order) {
      const hand = this.spots[s].hands[0];
      if (isBJ(hand.cards)) { const ret = hand.bet * (1 + this.r.bjPays); this.pay(s, ret); hand.done = true; hand.result = 'bj'; ev.push({ t: 'settle', spot: s, hand: 0, result: 'bj', bet: hand.bet, ret }, { t: 'clearHand', spot: s, hand: 0 }); }
    }
    this.state = 'playing'; this.advance(ev); return ev;
  }
  // Bets that settle once the dealer's blackjack is known: Blackjack Match; Push 22 loses to a dealer blackjack.
  holeSides(ev, dbj, matchOnly) {
    for (const s of this.order) {
      const sp = this.spots[s];
      if (sp.sides.bjm) this.side(s, 'bjm', bjMatchResult(sp.first, this.dealer), ev);
      if (dbj && !matchOnly && sp.sides.p22) this.side(s, 'p22', null, ev);
    }
  }
  nextHand() {
    for (const s of this.order) { const hs = this.spots[s].hands; for (let h = 0; h < hs.length; h++) if (!hs[h].done) return { s, h }; }
    return null;
  }
  canResplitAce(s, hand) { return this.r.rsa && hand.cards.length === 2 && rankOf(hand.cards[1]) === 12 && this.spots[s].hands.length < this.r.maxHands; }
  advance(ev) {
    for (;;) {
      const nx = this.nextHand();
      if (!nx) { this.cur = null; this.dealerPlay(ev); return; }
      const { s, h } = nx; const hand = this.spots[s].hands[h]; this.cur = nx;
      if (hand.cards.length === 1) {
        this.give(s, h, ev);
        if (hand.splitAces && !this.canResplitAce(s, hand)) { hand.done = true; continue; }
      }
      if (bjTotal(hand.cards).total >= 21) { hand.done = true; continue; }
      ev.push({ t: 'turn', spot: s, hand: h, acts: this.actions() }); return;
    }
  }
  actions() {
    if (this.state !== 'playing' || !this.cur) return {};
    const { s, h } = this.cur; const sp = this.spots[s]; const hand = sp.hands[h];
    const two = hand.cards.length === 2, sa = hand.splitAces, bank = this.bankOf(s), v = this.r.variant;
    const fd = this.freeDouble(hand), fs = this.freeSplit(hand), hard911 = (() => { const t = bjTotal(hand.cards); return !t.soft && t.total >= 9 && t.total <= 11; })();
    return {
      hit: !sa, stand: true,
      double: two && !sa && (!hand.split || this.r.das) && (v !== 'dx' || hard911) && (fd || bank + 1e-9 >= hand.base),
      split: two && bjVal(hand.cards[0]) === bjVal(hand.cards[1]) && sp.hands.length < this.r.maxHands && (fs || bank + 1e-9 >= hand.base) && (!sa || this.canResplitAce(s, hand)),
      surrender: two && this.r.surrender && !hand.split && sp.hands.length === 1,
      free: fd || fs ? { double: fd && two, split: fs } : undefined,
    };
  }
  // Free Bet Blackjack: hard 9, 10 or 11 on two cards doubles free; any pair but tens splits free.
  freeDouble(hand) { if (this.r.variant !== 'free' || hand.cards.length !== 2) return false; const t = bjTotal(hand.cards); return !t.soft && t.total >= 9 && t.total <= 11; }
  freeSplit(hand) { return this.r.variant === 'free' && hand.cards.length === 2 && bjVal(hand.cards[0]) === bjVal(hand.cards[1]) && bjVal(hand.cards[0]) !== 10; }
  advice() {
    if (!this.cur) return null;
    const { s, h } = this.cur; const hand = this.spots[s].hands[h]; const a = this.actions();
    if (this.r.variant === 'free' || this.r.variant === 'dx') return this.solve().best;
    let code = bjStrategy(hand.cards, bjVal(this.dealer[0]), this.r, { double: a.double, split: a.split, surrender: a.surrender });
    if (code === 'H' && !a.hit) code = 'S';
    return ACTION_OF[code];
  }
  // Expected value of every allowed play for the hand being played (per unit), from the strategy solver.
  solve() {
    const { s, h } = this.cur, hand = this.spots[s].hands[h];
    return bjAdvise(this.r, hand.cards, this.dealer, this.actions(), { r: Math.round((hand.bet - hand.free) / hand.base), f: Math.round(hand.free / hand.base) });
  }
  lose(s, h, kind, ev) {
    const hand = this.spots[s].hands[h]; hand.result = kind; hand.done = true;
    ev.push({ t: 'settle', spot: s, hand: h, result: kind, bet: hand.bet, ret: 0 }, { t: 'clearHand', spot: s, hand: h });
  }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a);
    const ev = []; const { s, h } = this.cur; const sp = this.spots[s]; const hand = sp.hands[h];
    if (a === 'hit') {
      this.give(s, h, ev); const t = bjTotal(hand.cards).total;
      if (t > 21) this.lose(s, h, 'bust', ev); else if (t === 21) hand.done = true;
    } else if (a === 'stand') {
      hand.done = true;
    } else if (a === 'double') {
      const free = !!(L.free && L.free.double);
      if (free) hand.free += hand.base; else this.wager(s, hand.base);
      ev.push({ t: 'double', spot: s, hand: h, amount: hand.base, free });
      hand.bet += hand.base; hand.doubled = true; this.give(s, h, ev, true); hand.done = true;
      if (bjTotal(hand.cards).total > 21) this.lose(s, h, 'bust', ev);
    } else if (a === 'split') {
      const free = !!(L.free && L.free.split);
      if (!free) this.wager(s, hand.base);
      const c2 = hand.cards.pop(); const nh = this.newHand(hand.base, free ? hand.base : 0); nh.cards = [c2]; nh.split = hand.split = true;
      if (rankOf(c2) === 12) nh.splitAces = hand.splitAces = true;
      sp.hands.splice(h + 1, 0, nh);
      ev.push({ t: 'split', spot: s, hand: h, amount: hand.base, free });
      this.give(s, h, ev);
      if (hand.splitAces) { if (!this.canResplitAce(s, hand)) hand.done = true; }
      else if (bjTotal(hand.cards).total === 21) hand.done = true;
    } else if (a === 'surrender') {
      const ret = hand.bet / 2; this.pay(s, ret); hand.done = true; hand.result = 'surrender';
      ev.push({ t: 'settle', spot: s, hand: h, result: 'surrender', bet: hand.bet, ret }, { t: 'clearHand', spot: s, hand: h });
    }
    if (hand.done) this.advance(ev); else ev.push({ t: 'turn', spot: s, hand: h, acts: this.actions() });
    return ev;
  }
  dealerPlay(ev) {
    this.state = 'dealer';
    const live = [];
    for (const s of this.order) this.spots[s].hands.forEach((hd, h) => { if (!hd.result) live.push([s, h, hd]); });
    ev.push({ t: 'reveal', card: this.dealer[1], total: bjTotal(this.dealer).total }); this.holeSides(ev, false);
    const p22 = this.order.some(s => this.spots[s].sides.p22 && !this.spots[s].sideDone.p22);
    if (live.length || p22) {
      for (;;) {
        const { total: t, soft } = bjTotal(this.dealer);
        if (t < 17 || (t === 17 && soft && this.r.h17)) { const c = this.shoe.draw(); this.dealer.push(c); ev.push({ t: 'card', spot: -1, card: c }); }
        else break;
      }
    }
    const dt = bjTotal(this.dealer).total, v = this.r.variant, push22 = v === 'free' && dt === 22;
    if (live.length || p22) ev.push({ t: 'dealerDone', total: dt, bust: dt > 21, push22 });
    for (const s of this.order) if (this.spots[s].sides.p22) this.side(s, 'p22', push22Result(this.dealer), ev);
    for (const [s, h, hd] of live) {
      const pt = bjTotal(hd.cards).total; let result;
      if (push22) result = 'push';
      else if (dt > 21 || pt > dt) result = 'win'; else if (pt === dt) result = v === 'dx' ? 'lose' : 'push'; else result = 'lose';
      const ret = this.retFor(hd, result);
      hd.result = result; this.pay(s, ret);
      ev.push({ t: 'settle', spot: s, hand: h, result, bet: hd.bet, ret, free: hd.free || 0, why: push22 ? 'push22' : result === 'lose' && pt === dt ? 'tie' : undefined });
    }
    this.endRound(ev);
  }
  endRound(ev) {
    this.state = 'betting'; this.cur = null;
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    ev.push({ t: 'end', net: nets.me !== undefined ? nets.me : 0, nets, wagered: this.wagered, wageredBy: this.wageredBy, cutCard: this.shoe.needsShuffle });
  }
}


/* ---------- Poker hand evaluation (best 5 of up to 7 cards) ---------- */
const CAT_NAME = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'];
const P5 = 1048576; // 16^5
function sc(cat, ks) { let v = cat * P5; let m = 65536; for (let i = 0; i < 5; i++) { v += (ks[i] || 0) * m; m /= 16; } return v; }
function straightTop(mask) {
  for (let t = 12; t >= 4; t--) { const need = 31 << (t - 4); if ((mask & need) === need) return t; }
  if ((mask & 0b1000000001111) === 0b1000000001111) return 3; // wheel A-2-3-4-5
  return -1;
}
const rc = new Int8Array(13);
function evalHand(cards) {
  rc.fill(0); const sm = [0, 0, 0, 0], sn = [0, 0, 0, 0]; let rm = 0;
  for (const c of cards) { const r = c % 13, s = (c / 13) | 0; rc[r]++; sm[s] |= 1 << r; sn[s]++; rm |= 1 << r; }
  let fs = -1; for (let s = 0; s < 4; s++) if (sn[s] >= 5) fs = s;
  if (fs >= 0) { const st = straightTop(sm[fs]); if (st >= 0) return sc(st === 12 ? 9 : 8, [st]); }
  const q = [], t = [], p = [], s1 = [];
  for (let r = 12; r >= 0; r--) { const n = rc[r]; if (n === 4) q.push(r); else if (n === 3) t.push(r); else if (n === 2) p.push(r); else if (n === 1) s1.push(r); }
  if (q.length) { const k = Math.max(t[0] ?? -1, p[0] ?? -1, s1[0] ?? -1); return sc(7, [q[0], k]); }
  if (t.length >= 2 || (t.length && p.length)) return sc(6, [t[0], Math.max(t[1] ?? -1, p[0] ?? -1)]);
  if (fs >= 0) { const ks = []; for (let r = 12; r >= 0 && ks.length < 5; r--) if (sm[fs] & (1 << r)) ks.push(r); return sc(5, ks); }
  const st = straightTop(rm); if (st >= 0) return sc(4, [st]);
  if (t.length) return sc(3, [t[0], s1[0], s1[1]]);
  if (p.length >= 2) return sc(2, [p[0], p[1], Math.max(p[2] ?? -1, s1[0] ?? -1)]);
  if (p.length) return sc(1, [p[0], s1[0], s1[1], s1[2]]);
  return sc(0, s1.slice(0, 5));
}
const catOf = score => Math.floor(score / P5);
const kick = (score, i) => Math.floor(score / Math.pow(16, 4 - i)) % 16;
function describe(score) {
  const c = catOf(score), a = kick(score, 0), b = kick(score, 1);
  switch (c) {
    case 9: return 'Royal Flush';
    case 8: return 'Straight Flush, ' + RANK_NAME[a] + ' high';
    case 7: return 'Four ' + RANK_PLURAL[a];
    case 6: return 'Full House, ' + RANK_PLURAL[a] + ' full of ' + RANK_PLURAL[b];
    case 5: return 'Flush, ' + RANK_NAME[a] + ' high';
    case 4: return 'Straight, ' + RANK_NAME[a] + ' high';
    case 3: return 'Three ' + RANK_PLURAL[a];
    case 2: return 'Two Pair, ' + RANK_PLURAL[a] + ' and ' + RANK_PLURAL[b];
    case 1: return 'Pair of ' + RANK_PLURAL[a];
    default: return RANK_NAME[a] + ' high';
  }
}
function bestFive(cards) {
  const target = evalHand(cards); if (cards.length <= 5) return cards.slice();
  const n = cards.length; const idx = [0, 1, 2, 3, 4];
  const combos = [];
  (function rec(start, pick) {
    if (pick.length === 5) { combos.push(pick.slice()); return; }
    for (let i = start; i < n; i++) { pick.push(cards[i]); rec(i + 1, pick); pick.pop(); }
  })(0, []);
  for (const cmb of combos) if (evalHand(cmb) === target) return cmb;
  return cards.slice(0, 5);
}

/* ---------- Ultimate Texas Hold'em ---------- */
// Exact 7-card hand frequencies out of C(52,7) = 133,784,560
const SEVEN_FREQ = [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 37260, 4324];
const SEVEN_TOTAL = 133784560;
const BLIND_PAY = { 9: 500, 8: 50, 7: 10, 6: 3, 5: 1.5, 4: 1 }; // straight or better; less = push
const TRIPS_TABLES = {
  A: { name: '50-40-30-8-6-5-3', pays: { 9: 50, 8: 40, 7: 30, 6: 8, 5: 6, 4: 5, 3: 3 } },
  B: { name: '50-40-30-8-7-4-3', pays: { 9: 50, 8: 40, 7: 30, 6: 8, 5: 7, 4: 4, 3: 3 } },
};
function tripsEdge(pays) { let ev = 0; for (let c = 0; c <= 9; c++) { const p = SEVEN_FREQ[c] / SEVEN_TOTAL; ev += pays[c] ? p * pays[c] : -p; } return -ev; }
const UTH_DEFAULT = { min: 10, max: 2000, trips: 'A' };

// Settlement, in returns (stake + winnings) per bet.
function uthSettle(ps, ds, h, tripsPays) {
  const pc = catOf(ps), out = {};
  out.trips = h.trips ? (tripsPays[pc] ? h.trips * (1 + tripsPays[pc]) : 0) : 0;
  const qual = catOf(ds) >= 1;
  if (h.folded) { out.ante = 0; out.blind = 0; out.play = 0; return { out, qual, cmp: -1 }; }
  const cmp = ps > ds ? 1 : ps < ds ? -1 : 0;
  if (cmp > 0) {
    out.play = h.play * 2; out.ante = qual ? h.ante * 2 : h.ante;
    out.blind = BLIND_PAY[pc] ? h.blind * (1 + BLIND_PAY[pc]) : h.blind;
  } else if (cmp < 0) {
    out.play = 0; out.ante = qual ? 0 : h.ante; out.blind = 0;
  } else { out.play = h.play; out.ante = h.ante; out.blind = h.blind; }
  return { out, qual, cmp };
}

// Basic strategy (Wizard of Odds simple strategy) for pre-flop and flop; exact enumeration on the river.
function uthPreflop(hole) {
  let [a, b] = hole.map(rankOf); if (b > a) [a, b] = [b, a];
  const suited = suitOf(hole[0]) === suitOf(hole[1]);
  if (a === b) return a >= 1;                // pair of 3s or better
  if (a === 12) return true;                 // any ace
  if (a === 11) return suited || b >= 3;     // K: suited, or 5+ offsuit
  if (a === 10) return suited ? b >= 4 : b >= 6; // Q: 6+ suited, 8+ offsuit
  if (a === 9) return suited ? b >= 6 : b >= 8;  // J: 8+ suited, T+ offsuit
  return false;
}
function boardCat3(board) { const r = board.map(rankOf); if (r[0] === r[1] && r[1] === r[2]) return 3; if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) return 1; return 0; }
function uthFlop(hole, board) {
  const cat = catOf(evalHand(hole.concat(board)));
  if (cat >= 2 && cat > boardCat3(board)) return { bet: true, why: 'Two pair or better' };
  const hr = hole.map(rankOf), br = board.map(rankOf);
  if (hr[0] === hr[1] && hr[0] > 0) return { bet: true, why: 'Pocket pair (3s or better)' };
  if (hr.some(r => br.includes(r))) return { bet: true, why: 'Hidden pair (a hole card pairs the board)' };
  const all = hole.concat(board);
  for (let s = 0; s < 4; s++) {
    if (all.filter(c => suitOf(c) === s).length >= 4 && hole.some(c => suitOf(c) === s && rankOf(c) >= 8)) return { bet: true, why: 'Four to a flush with a hidden Ten or better' };
  }
  return { bet: false, why: 'Nothing strong enough — check' };
}
function uthRiver(hole, board) { // exact EV of betting 1x vs folding, per 1 unit ante (blind = 1)
  const used = new Set(hole.concat(board)); const rest = []; for (let c = 0; c < 52; c++) if (!used.has(c)) rest.push(c);
  const ps = evalHand(hole.concat(board)); let sum = 0, n = 0, wins = 0, ties = 0;
  const h = { ante: 1, blind: 1, play: 1, trips: 0, folded: false };
  const dc = board.slice(); dc.push(0, 0);
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
    dc[5] = rest[i]; dc[6] = rest[j]; const ds = evalHand(dc);
    const { out } = uthSettle(ps, ds, h, {}); sum += out.ante + out.blind + out.play - 3; n++;
    if (ps > ds) wins++; else if (ps === ds) ties++;
  }
  const evBet = sum / n;
  return { bet: evBet > -2, evBet, evFold: -2, win: wins / n, tie: ties / n };
}

class UTH {
  constructor(rules, bank) { this.r = Object.assign({}, UTH_DEFAULT, rules || {}); this.bank = bank; this.state = 'betting'; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  get tripsPays() { return TRIPS_TABLES[this.r.trips].pays; }
  validate(ante, trips) {
    if (!ante) return 'Place an Ante bet (the Blind matches it automatically).';
    if (ante < this.r.min || ante > this.r.max) return `Ante must be between $${this.r.min} and $${this.r.max.toLocaleString()}.`;
    if (trips && (trips < 1 || trips > this.r.max)) return 'Trips bet is over the table maximum.';
    if (ante * 2 + (trips || 0) > this.bank + 1e-9) return 'Not enough chips for Ante + Blind' + (trips ? ' + Trips.' : '.');
    return null;
  }
  draw() { return this.deck[this.pos++]; }
  start(ante, trips) {
    const err = this.validate(ante, trips); if (err) throw new Error(err);
    const ev = [{ t: 'shuffle' }];
    this.deck = shuffle(Array.from({ length: 52 }, (_, i) => i)); this.pos = 0;
    this.bankStart = this.bank; this.bank -= ante * 2 + (trips || 0); this.wagered = ante * 2 + (trips || 0);
    this.h = { ante, blind: ante, play: 0, trips: trips || 0, player: [], dealer: [], board: [], folded: false };
    for (let i = 0; i < 2; i++) {
      let c = this.draw(); this.h.player.push(c); ev.push({ t: 'card', to: 'player', i, card: c });
      c = this.draw(); this.h.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i, card: c, down: true });
    }
    this.state = 'preflop'; ev.push({ t: 'turn', stage: 'preflop' });
    return ev;
  }
  actions() {
    const a = this.h ? this.h.ante : 0, can = m => this.bank + 1e-9 >= a * m;
    switch (this.state) {
      case 'preflop': return { check: true, bet3: can(3), bet4: can(4) };
      case 'flop': return { check: true, bet2: can(2) };
      case 'river': return { fold: true, bet1: can(1) };
      default: return {};
    }
  }
  advice() {
    const h = this.h;
    if (this.state === 'preflop') return uthPreflop(h.player) ? { act: 'bet4', why: 'Raise 4× pre-flop with this hand' } : { act: 'check', why: 'Too weak to raise pre-flop — check' };
    if (this.state === 'flop') { const f = uthFlop(h.player, h.board); return { act: f.bet ? 'bet2' : 'check', why: f.why }; }
    if (this.state === 'river') { const r = uthRiver(h.player, h.board); return { act: r.bet ? 'bet1' : 'fold', why: `Betting is worth ${r.evBet.toFixed(2)} antes vs −2.00 for folding`, river: r }; }
    return null;
  }
  dealBoard(n, ev) {
    this.draw(); ev.push({ t: 'burn' });
    for (let i = 0; i < n; i++) { const c = this.draw(); const idx = this.h.board.length; this.h.board.push(c); ev.push({ t: 'card', to: 'board', i: idx, card: c }); }
  }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a);
    const ev = [], h = this.h;
    if (a.startsWith('bet')) {
      const m = +a.slice(3); h.play = h.ante * m; h.playMult = m; this.bank -= h.play; this.wagered += h.play;
      ev.push({ t: 'play', amount: h.play, mult: m, stage: this.state });
      if (h.board.length === 0) this.dealBoard(3, ev);
      if (h.board.length === 3) this.dealBoard(2, ev);
      this.showdown(ev); return ev;
    }
    if (a === 'fold') { h.folded = true; ev.push({ t: 'fold' }); this.showdown(ev); return ev; }
    if (this.state === 'preflop') { this.dealBoard(3, ev); this.state = 'flop'; }
    else if (this.state === 'flop') { this.dealBoard(2, ev); this.state = 'river'; }
    ev.push({ t: 'turn', stage: this.state });
    return ev;
  }
  showdown(ev) {
    const h = this.h;
    ev.push({ t: 'reveal' });
    const ps = evalHand(h.player.concat(h.board)), ds = evalHand(h.dealer.concat(h.board));
    const { out, qual, cmp } = uthSettle(ps, ds, h, this.tripsPays);
    h.ps = ps; h.ds = ds; h.result = { out, qual, cmp };
    ev.push({ t: 'showdown', ps, ds, qual, cmp, folded: h.folded,
      player: bestFive(h.player.concat(h.board)), dealer: bestFive(h.dealer.concat(h.board)) });
    for (const k of ['trips', 'blind', 'ante', 'play']) {
      const stake = h[k]; if (!stake) continue; const ret = out[k];
      this.bank += ret;
      ev.push({ t: 'settle', bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' });
    }
    this.state = 'betting';
    ev.push({ t: 'end', net: this.bank - this.bankStart, wagered: this.wagered, pcat: catOf(ps) });
  }
}

/* ---------- Ultimate Texas Hold'em, multi-seat table ---------- */
// Up to N seats against one dealer hand and a shared board. Players act in seat order on each street;
// once a player makes a Play bet they are finished for the hand.
class UTHTable {
  constructor(rules) { this.r = Object.assign({}, UTH_DEFAULT, rules || {}); this.banks = {}; this.state = 'betting'; }
  get tripsPays() { return TRIPS_TABLES[this.r.trips].pays; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  validate(bets) {
    const per = {}; let any = false;
    for (const b of bets) {
      if (!b) continue; any = true;
      if (!b.ante || b.ante < this.r.min || b.ante > this.r.max) return `Ante must be between $${this.r.min} and $${this.r.max.toLocaleString()}.`;
      if (b.trips && (b.trips < 1 || b.trips > this.r.max)) return 'Trips bet is over the table maximum.';
      per[b.pid] = (per[b.pid] || 0) + b.ante * 2 + (b.trips || 0);
    }
    if (!any) return 'Place an Ante bet first.';
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips for Ante + Blind.';
    return null;
  }
  draw() { return this.deck[this.pos++]; }
  start(bets) { // bets[seat] = {pid, ante, trips} | null
    const err = this.validate(bets); if (err) throw new Error(err);
    const ev = [{ t: 'shuffle' }];
    this.deck = shuffle(Array.from({ length: 52 }, (_, i) => i)); this.pos = 0;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0;
    this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante, blind: b.ante, play: 0, trips: b.trips || 0, hole: [], folded: false, decided: false, mult: 0 } : null);
    this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante * 2 + s.trips; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = []; this.board = [];
    for (let k = 0; k < 2; k++) {
      for (const i of this.order) { const c = this.draw(); this.seats[i].hole.push(c); ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); }
      const c = this.draw(); this.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i: k, card: c, down: true });
    }
    this.state = 'preflop'; this.cur = -1; this.nextTurn(ev);
    return ev;
  }
  pending() { return this.order.filter(i => !this.seats[i].decided); }
  nextTurn(ev) {
    const after = this.order.filter(i => i > this.cur && !this.seats[i].decided);
    if (after.length) { this.cur = after[0]; ev.push({ t: 'turn', seat: this.cur, stage: this.state, acts: this.actions() }); return; }
    // street finished
    if (!this.pending().length) { while (this.board.length < 5) this.dealBoard(this.board.length ? 2 : 3, ev); this.showdown(ev); return; }
    if (this.state === 'preflop') { this.dealBoard(3, ev); this.state = 'flop'; }
    else if (this.state === 'flop') { this.dealBoard(2, ev); this.state = 'river'; }
    else { this.showdown(ev); return; }
    this.cur = -1; this.nextTurn(ev);
  }
  dealBoard(n, ev) {
    this.draw(); ev.push({ t: 'burn' });
    for (let k = 0; k < n; k++) { const c = this.draw(); const i = this.board.length; this.board.push(c); ev.push({ t: 'card', to: 'board', i, card: c }); }
  }
  actions() {
    if (this.cur < 0 || !['preflop', 'flop', 'river'].includes(this.state)) return {};
    const s = this.seats[this.cur], b = this.banks[s.pid] || 0, can = m => b + 1e-9 >= s.ante * m;
    if (this.state === 'preflop') return { check: true, bet3: can(3), bet4: can(4) };
    if (this.state === 'flop') return { check: true, bet2: can(2) };
    return { fold: true, bet1: can(1) };
  }
  advice(seat) {
    const s = this.seats[seat]; if (!s) return null;
    if (this.state === 'preflop') return uthPreflop(s.hole) ? { act: 'bet4', why: 'Raise 4× pre-flop with this hand' } : { act: 'check', why: 'Too weak to raise pre-flop — check' };
    if (this.state === 'flop') { const f = uthFlop(s.hole, this.board); return { act: f.bet ? 'bet2' : 'check', why: f.why }; }
    if (this.state === 'river') { const r = uthRiver(s.hole, this.board); return { act: r.bet ? 'bet1' : 'fold', why: `Betting is worth ${r.evBet.toFixed(2)} antes vs −2.00 for folding`, river: r }; }
    return null;
  }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a);
    const ev = [], seat = this.cur, s = this.seats[seat];
    if (a.startsWith('bet')) {
      const m = +a.slice(3); s.play = s.ante * m; s.mult = m; s.decided = true;
      this.banks[s.pid] -= s.play; this.wageredBy[s.pid] += s.play; this.wagered += s.play;
      ev.push({ t: 'play', seat, amount: s.play, mult: m, stage: this.state });
    } else if (a === 'fold') { s.folded = true; s.decided = true; ev.push({ t: 'fold', seat }); }
    else ev.push({ t: 'check', seat, stage: this.state });
    this.nextTurn(ev);
    return ev;
  }
  showdown(ev) {
    this.state = 'showdown'; this.cur = -1;
    const ds = evalHand(this.dealer.concat(this.board));
    ev.push({ t: 'reveal', cards: this.dealer.slice(), ds, best: bestFive(this.dealer.concat(this.board)) });
    for (const i of this.order) {
      const s = this.seats[i], ps = evalHand(s.hole.concat(this.board));
      const { out, qual, cmp } = uthSettle(ps, ds, s, this.tripsPays);
      s.ps = ps; s.result = { out, qual, cmp };
      ev.push({ t: 'showdown', seat: i, ps, ds, qual, cmp, folded: s.folded, hole: s.hole.slice(), best: bestFive(s.hole.concat(this.board)) });
      for (const k of ['trips', 'blind', 'ante', 'play']) {
        const stake = s[k]; if (!stake) continue; const ret = out[k];
        this.banks[s.pid] += ret;
        ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' });
      }
    }
    this.state = 'betting';
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    const pcats = {}; for (const i of this.order) pcats[i] = catOf(this.seats[i].ps);
    ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, pcats, qual: catOf(ds) >= 1 });
  }
}

/* ---------- American (double-zero) roulette ----------
   38 pockets: 0, 00 (stored as 37) and 1–36. Every bet covering k numbers pays 36/k − 1 to 1, so each one
   returns 36/38 of what is bet: a 2/38 = 5.26% house edge. The one exception is the five-number "top line"
   (0-00-1-2-3), which pays 6 to 1 and costs 7.89%. With Atlantic City "surrender", even-money bets lose only
   half when 0 or 00 comes up, which halves their edge to 2.63%. */
const ROU_WHEEL = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2]; // clockwise
const ROU_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const ROU_DEFAULT = { min: 10, max: 2000, surrender: false };
const rouLabel = n => n === 37 ? '00' : String(n);
const rouColor = n => n === 0 || n === 37 ? 'green' : ROU_RED.has(n) ? 'red' : 'black';
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// What a bet key covers. Keys: n:17 straight · s:a-b split · st:r street (row r = 3r-2..3r) · c:a corner (a,a+1,a+3,a+4)
// · l:r six line (rows r and r+1) · top (0,00,1,2,3) · tr:0-1-2 / tr:37-2-3 / tr:0-37-2 trios · col:1..3 · doz:1..3 · red black odd even low high
function rouCover(key) {
  key = String(key || ''); let m;
  if ((m = /^n:(\d+)$/.exec(key))) { const n = +m[1]; return n <= 37 ? [n] : null; }
  if ((m = /^s:(\d+)-(\d+)$/.exec(key))) {
    const a = +m[1], b = +m[2]; if (a >= b) return null;
    const zero = { '0-37': 1, '0-1': 1, '0-2': 1, '2-37': 1, '3-37': 1 }; if (zero[`${a}-${b}`]) return [a, b];
    if (a < 1 || b > 36) return null;
    if (b === a + 3 || (b === a + 1 && a % 3 !== 0)) return [a, b]; return null;
  }
  if ((m = /^st:(\d+)$/.exec(key))) { const r = +m[1]; return r >= 1 && r <= 12 ? range(3 * r - 2, 3 * r) : null; }
  if ((m = /^c:(\d+)$/.exec(key))) { const a = +m[1]; return a >= 1 && a <= 32 && a % 3 !== 0 ? [a, a + 1, a + 3, a + 4] : null; }
  if ((m = /^l:(\d+)$/.exec(key))) { const r = +m[1]; return r >= 1 && r <= 11 ? range(3 * r - 2, 3 * r + 3) : null; }
  if (key === 'top') return [0, 37, 1, 2, 3];
  if (key === 'tr:0-1-2') return [0, 1, 2]; if (key === 'tr:37-2-3') return [37, 2, 3]; if (key === 'tr:0-37-2') return [0, 37, 2];
  if ((m = /^col:([123])$/.exec(key))) { const c = +m[1]; return range(1, 36).filter(n => (n - c) % 3 === 0); }
  if ((m = /^doz:([123])$/.exec(key))) { const d = +m[1]; return range(12 * d - 11, 12 * d); }
  const R = range(1, 36);
  if (key === 'red') return R.filter(n => ROU_RED.has(n)); if (key === 'black') return R.filter(n => !ROU_RED.has(n));
  if (key === 'odd') return R.filter(n => n % 2); if (key === 'even') return R.filter(n => !(n % 2));
  if (key === 'low') return range(1, 18); if (key === 'high') return range(19, 36);
  return null;
}
const rouPays = key => key === 'top' ? 6 : 36 / rouCover(key).length - 1;
const rouOutside = key => /^(col|doz):|^(red|black|odd|even|low|high)$/.test(key);
const rouEvenMoney = key => /^(red|black|odd|even|low|high)$/.test(key);
function rouName(key) {
  const c = rouCover(key); if (!c) return key; const L = c.map(rouLabel);
  if (key.startsWith('n:')) return 'Straight up ' + L[0]; if (key.startsWith('s:')) return 'Split ' + L.join('-');
  if (key.startsWith('st:')) return 'Street ' + L.join('-'); if (key.startsWith('c:')) return 'Corner ' + L.join('-');
  if (key.startsWith('l:')) return 'Six line ' + L[0] + '–' + L[5]; if (key === 'top') return 'Top line 0-00-1-2-3'; if (key.startsWith('tr:')) return 'Trio ' + L.join('-');
  if (key.startsWith('col:')) return ['', '1st', '2nd', '3rd'][+key[4]] + ' column'; if (key.startsWith('doz:')) return ['', '1st', '2nd', '3rd'][+key[4]] + ' dozen (' + (key[4] * 12 - 11) + '–' + key[4] * 12 + ')';
  return { red: 'Red', black: 'Black', odd: 'Odd', even: 'Even', low: '1 to 18', high: '19 to 36' }[key];
}
// Exact return on a bet: payout of an n-number bet is the same for every bet, except top line and surrender.
function rouEdge(key, rules) {
  const k = rouCover(key).length, p = rouPays(key);
  if (rules && rules.surrender && rouEvenMoney(key)) return -((k / 38) * p - ((38 - k - 2) / 38) - (2 / 38) * 0.5);
  return -((k / 38) * p - (38 - k) / 38);
}
// Bet limits: each outside bet min..max; inside bets together at least min; each inside bet at most straightMax per number covered.
const rouStraightMax = r => r.max / 10;
function rouSettle(key, stake, pocket, rules) {
  const c = rouCover(key);
  if (c.includes(pocket)) return stake * (rouPays(key) + 1);
  if (rules && rules.surrender && rouEvenMoney(key) && (pocket === 0 || pocket === 37)) return stake / 2;
  return 0;
}
class Roulette {
  constructor(rules) { this.r = Object.assign({}, ROU_DEFAULT, rules || {}); this.banks = {}; this.state = 'betting'; this.history = []; }
  setRules(r) { Object.assign(this.r, r); return true; }
  validate(bets) { // bets[seat] = {pid, spots: {key: amount}} | null
    const per = {}, inside = {}; let any = false; const sm = rouStraightMax(this.r);
    for (const b of bets) {
      if (!b) continue;
      for (const key in b.spots) {
        const amt = b.spots[key]; if (!amt) continue; const c = rouCover(key); if (!c) return 'Unknown bet.';
        any = true; per[b.pid] = (per[b.pid] || 0) + amt;
        if (rouOutside(key)) { if (amt < this.r.min) return `Each outside bet must be at least $${this.r.min}.`; if (amt > this.r.max) return `Outside bets are limited to $${this.r.max.toLocaleString()}.`; }
        else { inside[b.pid] = (inside[b.pid] || 0) + amt; if (amt > sm * c.length + 1e-9) return `${rouName(key)}: the limit is $${(sm * c.length).toLocaleString()}.`; }
      }
    }
    if (!any) return 'Place a bet first.';
    for (const p in inside) if (inside[p] < this.r.min - 1e-9) return `Your inside bets must add up to at least $${this.r.min}.`;
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips for those bets.';
    return null;
  }
  start(bets, forced) {
    const err = this.validate(bets); if (err) throw new Error(err);
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0;
    const order = bets.map((b, i) => b ? i : -1).filter(i => i >= 0);
    for (const i of order) for (const key in bets[i].spots) { const a = bets[i].spots[key]; if (!a) continue; const pid = bets[i].pid; this.banks[pid] -= a; this.wageredBy[pid] = (this.wageredBy[pid] || 0) + a; this.wagered += a; }
    const pocket = forced != null ? forced : rint(38); // every pocket equally likely, from the same random source as the cards
    const ev = [{ t: 'spin', pocket, spot: ROU_WHEEL.indexOf(pocket), label: rouLabel(pocket), color: rouColor(pocket) }];
    for (const i of order) {
      const b = bets[i];
      for (const key in b.spots) {
        const stake = b.spots[key]; if (!stake) continue; const ret = rouSettle(key, stake, pocket, this.r);
        this.banks[b.pid] += ret;
        ev.push({ t: 'settle', seat: i, pid: b.pid, key, stake, ret, result: ret > stake + 1e-9 ? 'win' : ret > 0 ? 'half' : 'lose' });
      }
    }
    this.history.push(pocket); if (this.history.length > 200) this.history.shift();
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, pocket });
    this.state = 'betting';
    return ev;
  }
}
const ROU = { WHEEL: ROU_WHEEL, RED: ROU_RED, DEFAULT: ROU_DEFAULT, label: rouLabel, color: rouColor, cover: rouCover, pays: rouPays, outside: rouOutside, evenMoney: rouEvenMoney, name: rouName, edge: rouEdge, settle: rouSettle, straightMax: rouStraightMax };

/* ---------- Probability helpers ---------- */
function pBlackjack(decks) { const n = 52 * decks; return 2 * (4 * decks / n) * (16 * decks / (n - 1)); }
function insuranceEdge(decks) { const n = 52 * decks - 1; const pT = 16 * decks / n; return -(pT * 2 - (1 - pT)); }

const Engine = {
  RANKS, SUITS, rankOf, suitOf, cardStr, RANK_NAME, shuffle, setRng, Shoe,
  bjVal, bjTotal, isBJ, bjStrategy, ACTION_OF, bjHouseEdge, dealerOutcomes, Blackjack, BJ_DEFAULT,
  BJ_VARIANTS, BJ_SIDES, bjAdvise, bjEdge, BJ_VARIANT_EDGE, bjRules, bjVariant, matchResult, sideOdds, bjSideEdge, bjSolveEdge, bjSolver, dealerDist, dealerFromUp, dealerFinal22,
  MATCH_PAYS, BJM_PAYS, BJM_MAX, PUSH22_PAYS, bjMatchResult, push22Result, push22Odds,
  evalHand, catOf, describe, bestFive, CAT_NAME, SEVEN_FREQ, SEVEN_TOTAL, BLIND_PAY, TRIPS_TABLES, tripsEdge,
  uthSettle, uthPreflop, uthFlop, uthRiver, UTH, UTHTable, UTH_DEFAULT, pBlackjack, insuranceEdge, ROU, Roulette,
};
if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else G.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
