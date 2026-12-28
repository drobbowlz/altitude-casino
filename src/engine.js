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
function getRng() { return rint; }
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
         blackjack pays even money, double on hard 9-11 only, split once, no insurance or surrender.
   ddm   Double Down Madness (Nevada rules of play v2; S.D. Admin. R. 20:18:15:30.20, paytable 1): each player gets ONE card,
         the dealer two (peek on Ace or ten). Hit or double at any time, again and again; a double matches the current wager
         and play goes on. A first card Ace gets one more card only. No splits, surrender or even money. Ace + ten in the
         first two cards is blackjack, paid at once: suited 2 to 1, otherwise 3 to 2. Dealer hits soft 17; a dealer 22 pushes
         every live hand. Side bets: Push 22 (50/20/8), Matchmaker Madness on the first card and the up card (suited Aces 50,
         suited pair 10, pair 3, same suit 1, per Wizard of Vegas / harris, 7.91% six decks) and War is Madness (first card
         outranks the up card, 1 to 1, ties lose, 7.40% six decks). */
const BJ_VARIANTS = {
  std: { name: 'Blackjack', sides: [] },
  free: { name: 'Free Bet Blackjack', sides: ['p22', 'pog'], fixed: { h17: true, bjPays: 1.5, das: true, surrender: false, rsa: true, maxHands: 4 }, decks: [6] },
  match: { name: 'Blackjack Match', sides: ['bjm', 'mtd'], decks: [6, 8] },
  dx: { name: 'Double Exposure', sides: [], fixed: { h17: false, bjPays: 1, das: true, surrender: false, rsa: false, maxHands: 2 }, decks: [6] },
  ddm: { name: 'Double Down Madness', sides: ['p22', 'mmm', 'war'], fixed: { h17: true, bjPays: 1.5, das: false, surrender: false, rsa: false, maxHands: 1 }, decks: [6, 8] },
};
const DDM_SUITED_BJ = 2; // suited blackjack pays 2 to 1 in Double Down Madness (paytable 1)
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
// Pot of Gold (Free Bet Blackjack; pay table 1 on the Wizard of Odds and casino.org): one gold coin for every free double and
// free split you take on the spot. Up to 7 coins (three free splits, then all four hands doubled free). Loses to a dealer blackjack.
const POG_PAYS = [0, 3, 10, 30, 60, 100, 300, 1000];
const BJ_SIDES = {
  p22: { name: 'Push 22', short: '22', blurb: 'Wins when the dealer finishes on exactly 22: 50 to 1 all one suit, 20 to 1 all one color, 8 to 1 any other 22.' },
  pog: { name: 'Pot of Gold', short: 'POT', blurb: 'Every free double and free split you take drops a gold coin in your pot. One coin pays 3 to 1, seven coins pay 1,000 to 1. It pays whether your hands win or lose.' },
  bjm: { name: 'Blackjack Match', short: 'BJ', max: BJM_MAX, blurb: 'Your first two cards need an Ace. Pays 3 to 1 for any Ace, up to 10,000 to 1 when you and the dealer hold the same suited Ace-King. $1 to $5.' },
  mtd: { name: 'Match the Dealer', short: 'MATCH', blurb: 'Each of your first two cards that matches the dealer’s up card in rank pays; a card that matches in rank and suit pays more.' },
  mmm: { name: 'Matchmaker Madness', short: 'MM', blurb: 'Your first card against the dealer’s up card: same suit pays 1 to 1, a pair 3 to 1, a suited pair 10 to 1, suited Aces 50 to 1.' },
  war: { name: 'War is Madness', short: 'WAR', blurb: 'Your first card beats the dealer’s up card in rank (2 low, Ace high): pays 1 to 1. A tie loses.' },
};
const MMM_PAYS = { aces: 50, suitedPair: 10, pair: 3, flush: 1 };
// Matchmaker Madness: the player's first card and the dealer's up card.
function mmmResult(p, d) {
  const pair = rankOf(p) === rankOf(d), suited = suitOf(p) === suitOf(d);
  if (pair && suited) return rankOf(p) === 12 ? { pays: MMM_PAYS.aces, label: 'Suited Aces' } : { pays: MMM_PAYS.suitedPair, label: 'Suited pair' };
  if (pair) return { pays: MMM_PAYS.pair, label: 'Pair' };
  if (suited) return { pays: MMM_PAYS.flush, label: 'Same suit' };
  return null;
}
// War is Madness: the first card outranks the up card (2 low, Ace high).
function warResult(p, d) { return rankOf(p) > rankOf(d) ? { pays: 1, label: 'Your card is higher' } : null; }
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
  else if (key === 'mmm') v = sideOdds((p, d) => mmmResult(p[0], d[0]), decks).edge;
  else if (key === 'war') v = sideOdds((p, d) => warResult(p[0], d[0]), decks).edge;
  else if (key === 'p22') { const q = push22Odds(h17); v = -(q.suited * PUSH22_PAYS.suited + q.colored * PUSH22_PAYS.colored + q.other * PUSH22_PAYS.other - (1 - q.any)) * 100; }
  else if (key === 'pog') v = pogOdds().edge;
  return (SIDE_EDGE_CACHE[k] = v);
}
// Pot of Gold: the chance of every number of coins with the coach's strategy, exact for a six-deck shoe (every card that
// leaves the shoe is counted: pairs get rarer as you split them). test/variants.js checks it against dealt hands.
const POG_CACHE = {};
function pogOdds(fives, decks = 6) { // fives: split 5s instead of doubling them (better for this bet alone)
  const key = `${fives ? 1 : 0}:${decks}`; if (POG_CACHE[key]) return POG_CACHE[key];
  const r = bjRules({ variant: 'free' }), tot = Array(8).fill(0), N = decks * 52, full = v => decks * (v === 10 ? 16 : 4), card = v => v === 11 ? 12 : v - 2, memo = {};
  const best = (a, b, u, split, free) => { if (fives && a === 5 && b === 5 && split) return 'split'; const k = [a, b, u, split, free].join(); if (!(k in memo)) { const t = bjTotal([card(a), card(b)]);
    memo[k] = t.total === 21 ? 'stand' : bjAdvise(r, [card(a), card(b)], [card(u)], { hit: true, double: !t.soft && t.total >= 9 && t.total <= 11, split: split && a === b && a !== 10 }, free ? { r: 0, f: 1 } : { r: 1, f: 0 }).best; } return memo[k]; };
  for (const u of VALS) for (const a of VALS) for (const b of VALS) {
    const left = (v, ...out) => full(v) - out.filter(x => x === v).length, pu = full(u) / N * left(a, u) / (N - 1) * left(b, u, a) / (N - 2), bj = u === 10 ? left(11, u, a, b) / (N - 3) : u === 11 ? left(10, u, a, b) / (N - 3) : 0, q = pu * (1 - bj);
    tot[0] += pu * bj; const k = best(a, b, u, true, false); if (k !== 'split') { tot[k === 'double' ? 1 : 0] += q; continue; }
    // after splitting: n hands in all, m of them still waiting for their second card, V pair cards and D doubling cards left of T
    const dbl = VALS.filter(c => c !== a && a !== 11 && best(a, c, u, false, false) === 'double'), D0 = dbl.reduce((x, c) => x + left(c, u, a, b), 0);
    const go = (n, m, coins, V, D, T, p) => { if (!m) { tot[coins] += p; return; } const v = V / T, d = D / T;
      if (n < 4) go(n + 1, m + 1, coins + 1, V - 1, D, T - 1, p * v); else go(n, m - 1, coins + (a === 5 ? 1 : 0), V - 1, D, T - 1, p * v); // a fourth hand of 5-5 doubles free
      if (d) go(n, m - 1, coins + 1, V, D - 1, T - 1, p * d); go(n, m - 1, coins, V, D, T - 1, p * (1 - v - d)); };
    go(2, 2, 1, left(a, u, a, b), D0, N - 3, q);
  }
  const ev = tot.reduce((x, q, k) => x + q * (k ? POG_PAYS[k] : -1), 0);
  return (POG_CACHE[key] = { p: tot, any: 1 - tot[0], edge: -ev * 100 });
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
  if (bjVariant(r) === 'ddm') return ddmAdvise(cards, dealer[0], acts);
  const S = bjSolver(r);
  const d = bjVariant(r) === 'dx' && dealer[1] != null ? (() => { const t = bjTotal(dealer.slice(0, 2)); return dealerDist(t.total, t.soft ? 1 : 0, r.h17); })() : dealerFromUp(bjVal(dealer[0]), r.h17, true);
  const ev = S.options(cards, d, { hit: acts.hit, double: acts.double, split: acts.split, surrender: acts.surrender }, stake || { r: 1, f: 0 });
  let best = 'stand', bv = -Infinity; for (const k in ev) if (ev[k] > bv + 1e-12) { bv = ev[k]; best = k; }
  return { best, ev };
}
// Double Down Madness solver (infinite deck). A wager can double any number of times and play goes on, so the
// value of a hand is linear in the stake: V(hand) = max(stand, E[V(next)] if hitting, 2·E[V(next)] if doubling).
// A first card Ace takes exactly one more card. Ace + ten in two cards is blackjack (suited 1 in 4: 2 to 1, else 3 to 2).
const DDM_BJ_AVG = DDM_SUITED_BJ / 4 + 1.5 * 3 / 4;
function ddmSolver(d) {
  const rr = { push22: true }, S = []; for (let t = 0; t <= 21; t++) S[t] = standWPL(t, d, rr);
  const memo = new Map();
  const stand = t => S[t][0] - S[t][2];
  // after a card: total t (soft flag), n cards, firstAce; returns value per unit staked
  function after(t, soft, n, ace, bj) {
    if (bj) return DDM_BJ_AVG;
    if (t > 21) return -1;
    if (ace && n >= 2) return stand(t);
    if (t === 21) return stand(21);
    return best(t, soft, n, ace).v;
  }
  function next(t, soft, n, ace) { // expected value of taking one card, per unit
    let e = 0;
    for (const v of VALS) {
      let nt = t + v, ns = soft + (v === 11); while (nt > 21 && ns) { nt -= 10; ns--; }
      const bj = n === 1 && t + v === 21; e += PV(v) * after(nt, ns ? 1 : 0, n + 1, ace, bj);
    }
    return e;
  }
  function best(t, soft, n, ace) {
    const k = t * 1000 + soft * 100 + Math.min(n, 3) * 10 + (ace ? 1 : 0); if (memo.has(k)) return memo.get(k);
    const o = {}; if (n >= 2) o.stand = stand(t);
    const h = next(t, soft, n, ace); o.hit = h; o.double = 2 * h;
    let b = 'hit', v = -Infinity; for (const x in o) if (o[x] > v + 1e-12) { v = o[x]; b = x; }
    const r = { v, best: b, ev: o }; memo.set(k, r); return r;
  }
  return { best, stand };
}
const DDM_SOLVERS = new Map();
function ddmAdvise(cards, up, acts) {
  const u = bjVal(up); if (!DDM_SOLVERS.has(u)) DDM_SOLVERS.set(u, ddmSolver(dealerFromUp(u, true, true)));
  const { total, soft } = bjTotal(cards), r = DDM_SOLVERS.get(u).best(total, soft ? 1 : 0, cards.length, rankOf(cards[0]) === 12);
  const ev = {}; for (const k in r.ev) if (!acts || acts[k]) ev[k] = r.ev[k];
  let best = 'hit', bv = -Infinity; for (const k in ev) if (ev[k] > bv + 1e-12) { bv = ev[k]; best = k; }
  return { best, ev };
}
// Whole-game value of Double Down Madness per unit, best play (no insurance): the house edge in %.
function ddmEdge() {
  let ev = 0;
  for (const u of VALS) {
    const pu = PV(u), pdbj = u === 11 ? PV(10) : u === 10 ? PV(11) : 0;
    ev -= pu * pdbj;
    const S = ddmSolver(dealerFromUp(u, true, true));
    for (const a of VALS) ev += pu * (1 - pdbj) * PV(a) * S.best(a, a === 11 ? 1 : 0, 1, a === 11).v;
  }
  return -ev * 100;
}
// House edge shown to players: standard rules from the rule-effects table; Free Bet and Double Exposure from
// test/variants.js simulations (Free Bet agrees with the Wizard of Odds' 1.04%). Match Bonus side bets are extra.
const BJ_VARIANT_EDGE = { free: 1.04, dx: 0.71, ddm: 0.94 }; // ddm: 10M six-deck hands with the coach (0.940% ± 0.105%)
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
      const hi = limR(this, owners[i]).max; if (b < this.r.min || b > hi) return `Each bet must be between $${this.r.min} and $${hi.toLocaleString()}.`;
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
      return { bet: b, pid: owners[i], hands: [this.newHand(b)], ins: 0, sides: sd, sideDone: {}, coins: 0 };
    });
    this.order = this.spots.map((s, i) => s ? i : -1).filter(i => i >= 0);
    this.wagered = 0;
    for (const s of this.order) { const sp = this.spots[s]; let t = bets[s]; for (const k in sp.sides) t += sp.sides[k]; this.pay(s, -t); this.wageredBy[owners[s]] = (this.wageredBy[owners[s]] || 0) + t; this.wagered += t; }
    this.dealer = [];
    const ddm = this.r.variant === 'ddm';
    for (let round = 0; round < 2; round++) {
      if (!(ddm && round === 1)) for (const s of this.order) this.give(s, 0, ev); // Double Down Madness: one card each
      const c = this.shoe.draw(); this.dealer.push(c);
      ev.push({ t: 'card', spot: -1, card: c, down: round === 1 && !dx });
    }
    // Side bets on the first cards settle straight away: Match the Dealer, and Blackjack Match without an Ace.
    for (const s of this.order) {
      const sp = this.spots[s], pc = sp.hands[0].cards, up = this.dealer[0]; sp.first = pc.slice();
      if (sp.sides.mtd) this.side(s, 'mtd', matchResult(pc, up, this.r.decks), ev);
      if (sp.sides.bjm && rankOf(pc[0]) !== 12 && rankOf(pc[1]) !== 12) this.side(s, 'bjm', null, ev); // no Ace: loses at once
      if (sp.sides.mmm) this.side(s, 'mmm', mmmResult(pc[0], up), ev);
      if (sp.sides.war) this.side(s, 'war', warResult(pc[0], up), ev);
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
      if (dbj && !matchOnly) { if (sp.sides.p22) this.side(s, 'p22', null, ev); if (sp.sides.pog) this.side(s, 'pog', null, ev); }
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
      if (hand.cards.length === 1 && this.r.variant !== 'ddm') {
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
    if (this.r.variant === 'ddm') { // hit or double at any time (a double matches the wager so far); stand once you hold two cards
      return { hit: true, stand: hand.cards.length >= 2, double: this.bankOf(s) + 1e-9 >= hand.bet, split: false, surrender: false };
    }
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
    if (this.r.variant === 'free' || this.r.variant === 'dx' || this.r.variant === 'ddm') return this.solve().best;
    let code = bjStrategy(hand.cards, bjVal(this.dealer[0]), this.r, { double: a.double, split: a.split, surrender: a.surrender });
    if (code === 'H' && !a.hit) code = 'S';
    return ACTION_OF[code];
  }
  // Expected value of every allowed play for the hand being played (per unit), from the strategy solver.
  solve() {
    const { s, h } = this.cur, hand = this.spots[s].hands[h];
    if (this.r.variant === 'ddm') return ddmAdvise(hand.cards, this.dealer[0], this.actions());
    return bjAdvise(this.r, hand.cards, this.dealer, this.actions(), { r: Math.round((hand.bet - hand.free) / hand.base), f: Math.round(hand.free / hand.base) });
  }
  // Pot of Gold: a coin for every free bet taken. The event carries the count when the side bet is on.
  coin(sp) { sp.coins++; return sp.sides.pog ? { coins: sp.coins } : null; }
  lose(s, h, kind, ev) {
    const hand = this.spots[s].hands[h]; hand.result = kind; hand.done = true;
    ev.push({ t: 'settle', spot: s, hand: h, result: kind, bet: hand.bet, ret: 0 }, { t: 'clearHand', spot: s, hand: h });
  }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a);
    const ev = []; const { s, h } = this.cur; const sp = this.spots[s]; const hand = sp.hands[h];
    if (this.r.variant === 'ddm') return this.ddmAct(a, s, h, hand, ev);
    if (a === 'hit') {
      this.give(s, h, ev); const t = bjTotal(hand.cards).total;
      if (t > 21) this.lose(s, h, 'bust', ev); else if (t === 21) hand.done = true;
    } else if (a === 'stand') {
      hand.done = true;
    } else if (a === 'double') {
      const free = !!(L.free && L.free.double);
      if (free) hand.free += hand.base; else this.wager(s, hand.base);
      ev.push(Object.assign({ t: 'double', spot: s, hand: h, amount: hand.base, free }, free && this.coin(sp)));
      hand.bet += hand.base; hand.doubled = true; this.give(s, h, ev, true); hand.done = true;
      if (bjTotal(hand.cards).total > 21) this.lose(s, h, 'bust', ev);
    } else if (a === 'split') {
      const free = !!(L.free && L.free.split);
      if (!free) this.wager(s, hand.base);
      const c2 = hand.cards.pop(); const nh = this.newHand(hand.base, free ? hand.base : 0); nh.cards = [c2]; nh.split = hand.split = true;
      if (rankOf(c2) === 12) nh.splitAces = hand.splitAces = true;
      sp.hands.splice(h + 1, 0, nh);
      ev.push(Object.assign({ t: 'split', spot: s, hand: h, amount: hand.base, free }, free && this.coin(sp)));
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
  // Double Down Madness: a card after a hit or a double. Ace + ten in two cards is paid at once; a lone Ace gets one card.
  ddmAct(a, s, h, hand, ev) {
    if (a === 'stand') hand.done = true;
    else {
      if (a === 'double') { const amt = hand.bet; this.wager(s, amt); ev.push({ t: 'double', spot: s, hand: h, amount: amt, free: false }); hand.bet += amt; hand.doubled = true; }
      this.give(s, h, ev); // the card comes the normal way up: play goes on after a double
      const c = hand.cards, t = bjTotal(c).total;
      if (c.length === 2 && isBJ(c)) {
        const suited = suitOf(c[0]) === suitOf(c[1]), pays = suited ? DDM_SUITED_BJ : this.r.bjPays, ret = hand.bet * (1 + pays);
        this.pay(s, ret); hand.done = true; hand.result = 'bj';
        ev.push({ t: 'settle', spot: s, hand: h, result: 'bj', bet: hand.bet, ret, suited }, { t: 'clearHand', spot: s, hand: h });
      } else if (t > 21) this.lose(s, h, 'bust', ev);
      else if (t === 21 || rankOf(c[0]) === 12) hand.done = true; // a lone Ace takes one card, hit or double
    }
    if (hand.done) this.advance(ev); else ev.push({ t: 'turn', spot: s, hand: h, acts: this.actions() });
    return ev;
  }
  dealerPlay(ev) {
    this.state = 'dealer';
    const live = [];
    for (const s of this.order) this.spots[s].hands.forEach((hd, h) => { if (!hd.result) live.push([s, h, hd]); });
    for (const s of this.order) { const sp = this.spots[s], n = Math.min(7, sp.coins); if (sp.sides.pog) this.side(s, 'pog', n ? { pays: POG_PAYS[n], label: n === 1 ? '1 coin' : n + ' coins' } : null, ev); } // Pot of Gold pays as soon as everyone has played
    ev.push({ t: 'reveal', card: this.dealer[1], total: bjTotal(this.dealer).total }); this.holeSides(ev, false);
    const p22 = this.order.some(s => this.spots[s].sides.p22 && !this.spots[s].sideDone.p22);
    if (live.length || p22) {
      for (;;) {
        const { total: t, soft } = bjTotal(this.dealer);
        if (t < 17 || (t === 17 && soft && this.r.h17)) { const c = this.shoe.draw(); this.dealer.push(c); ev.push({ t: 'card', spot: -1, card: c }); }
        else break;
      }
    }
    const dt = bjTotal(this.dealer).total, v = this.r.variant, push22 = (v === 'free' || v === 'ddm') && dt === 22;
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
    if (trips && (trips < 1 || trips > sideRef(this.r))) return 'Trips bet is over the table maximum.';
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
      const r = limR(this, b.pid); if (!b.ante || b.ante < r.min || b.ante > r.max) return `Ante must be between $${r.min} and $${r.max.toLocaleString()}.`;
      if (b.trips && (b.trips < 1 || b.trips > sideRef(r))) return 'Trips bet is over the table maximum.';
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
const rouStraightMax = r => sideRef(r) / 10;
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
    const per = {}, inside = {}; let any = false;
    for (const b of bets) {
      if (!b) continue; const r = limR(this, b.pid), sm = rouStraightMax(r);
      for (const key in b.spots) {
        const amt = b.spots[key]; if (!amt) continue; const c = rouCover(key); if (!c) return 'Unknown bet.';
        any = true; per[b.pid] = (per[b.pid] || 0) + amt;
        if (rouOutside(key)) { if (amt < this.r.min) return `Each outside bet must be at least $${this.r.min}.`; if (amt > r.max) return `Outside bets are limited to $${r.max.toLocaleString()}.`; }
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


/* ---------- Baccarat (punto banco) ----------
   Card values: Ace 1, 2-9 face value, tens and pictures 0; a hand is worth the last digit of its total. Both hands
   draw by the fixed tableau (no player decisions). Dealt from an 8-deck shoe with a burn and a cut card.
   pb  Baccarat: Banker pays 19 to 20 (5% commission, rounded down to the nearest 50¢), Tie 8 to 1, Player/Banker Pair
       11 to 1, Dragon Bonus 30/10/6/4/2/1 for winning by 9-4 points, even money on a natural win, natural ties push
       (Caesars and Hard Rock Atlantic City posted pay tables).
   ez  EZ Baccarat (DEQ): no commission, but a Banker win with a three-card 7 pushes the Banker bet. Dragon 7 pays
       40 to 1, Panda 8 (Player wins with a three-card 8) 25 to 1 (Nevada EZ Baccarat rules of play). */
const BAC_VARIANTS = {
  pb: { name: 'Baccarat', sides: ['pp', 'bp', 'dp', 'db'] },
  ez: { name: 'EZ Baccarat', sides: ['d7', 'p8'] },
};
const BAC_DEFAULT = { min: 25, max: 5000, variant: 'pb', decks: 8 };
const BAC_KEYS = ['player', 'banker', 'tie', 'pp', 'bp', 'dp', 'db', 'd7', 'p8'];
const BAC_NAME = { player: 'Player', banker: 'Banker', tie: 'Tie', pp: 'Player Pair', bp: 'Banker Pair', dp: 'Dragon Bonus · Player', db: 'Dragon Bonus · Banker', d7: 'Dragon 7', p8: 'Panda 8' };
const DRAGON_PAYS = { 9: 30, 8: 10, 7: 6, 6: 4, 5: 2, 4: 1 };
const halfDown = x => Math.floor(x * 2 + 1e-9) / 2;
const bacVal = c => { const r = rankOf(c); return r === 12 ? 1 : r >= 8 ? 0 : r + 2; };
const bacTot = cs => cs.reduce((s, c) => s + bacVal(c), 0) % 10;
// The tableau: does the Banker draw, given its total and the value of the Player's third card (null if the Player stood)?
function bankerDraws(bt, p3) {
  if (p3 == null) return bt <= 5;
  if (bt <= 2) return true;
  if (bt === 3) return p3 !== 8;
  if (bt === 4) return p3 >= 2 && p3 <= 7;
  if (bt === 5) return p3 >= 4 && p3 <= 7;
  if (bt === 6) return p3 === 6 || p3 === 7;
  return false;
}
function bacResult(p, b) {
  const pt = bacTot(p), bt = bacTot(b);
  return { p, b, pt, bt, win: pt > bt ? 'player' : bt > pt ? 'banker' : 'tie', pNat: p.length === 2 && pt >= 8, bNat: b.length === 2 && bt >= 8 };
}
// Deal one coup in casino order (Player, Banker, Player, Banker), then the third cards by the tableau.
function bacCoup(draw, ev) {
  const p = [], b = [], give = (h, to) => { const c = draw(); h.push(c); if (ev) ev.push({ t: 'card', to, i: h.length - 1, card: c }); };
  give(p, 'player'); give(b, 'banker'); give(p, 'player'); give(b, 'banker');
  let pt = bacTot(p), bt = bacTot(b);
  if (pt < 8 && bt < 8) {
    let p3 = null;
    if (pt <= 5) { give(p, 'player'); p3 = bacVal(p[2]); }
    if (bankerDraws(bt, p3)) give(b, 'banker');
  }
  return bacResult(p, b);
}
// Total returned for a bet (stake included); 0 means it lost.
function bacSettle(key, stake, R, variant) {
  const w = R.win, threeSeven = R.b.length === 3 && R.bt === 7;
  switch (key) {
    case 'player': return w === 'player' ? stake * 2 : w === 'tie' ? stake : 0;
    case 'banker': if (w === 'tie') return stake; if (w !== 'banker') return 0;
      if (variant === 'ez') return threeSeven ? stake : stake * 2;
      return stake + halfDown(stake * 0.95);
    case 'tie': return w === 'tie' ? stake * 9 : 0;
    case 'pp': return rankOf(R.p[0]) === rankOf(R.p[1]) ? stake * 12 : 0;
    case 'bp': return rankOf(R.b[0]) === rankOf(R.b[1]) ? stake * 12 : 0;
    case 'dp': case 'db': {
      const side = key === 'dp' ? 'player' : 'banker', nat = side === 'player' ? R.pNat : R.bNat;
      if (w === 'tie') return R.pNat && R.bNat ? stake : 0;
      if (w !== side) return 0;
      if (nat) return stake * 2;
      const m = Math.abs(R.pt - R.bt); return DRAGON_PAYS[m] ? stake * (DRAGON_PAYS[m] + 1) : 0;
    }
    case 'd7': return w === 'banker' && threeSeven ? stake * 41 : 0;
    case 'p8': return w === 'player' && R.p.length === 3 && R.pt === 8 ? stake * 26 : 0;
  }
  return 0;
}
// Exact odds of every bet: every possible coup dealt without replacement from the shoe (card values only, then pairs by rank).
const BAC_ODDS = {};
function bacOdds(decks = 8) {
  if (BAC_ODDS[decks]) return BAC_ODDS[decks];
  const cnt = Array(10).fill(4 * decks); cnt[0] = 16 * decks; let N = 52 * decks;
  const D = new Map();
  const add = (p, pt, bt, pl, bl) => { const k = pt * 1000 + bt * 100 + pl * 10 + bl; D.set(k, (D.get(k) || 0) + p); };
  const pick = f => { for (let v = 0; v < 10; v++) { if (!cnt[v]) continue; const p = cnt[v] / N; cnt[v]--; N--; f(v, p); cnt[v]++; N++; } };
  pick((a, pa) => pick((b, pb) => pick((c, pc) => pick((d, pd) => {
    const P0 = pa * pb * pc * pd, pt = (a + c) % 10, bt = (b + d) % 10;
    if (pt >= 8 || bt >= 8) return add(P0, pt, bt, 2, 2);
    if (pt <= 5) pick((e, pe) => { const p3 = (pt + e) % 10; if (bankerDraws(bt, e)) pick((f, pf) => add(P0 * pe * pf, p3, (bt + f) % 10, 3, 3)); else add(P0 * pe, p3, bt, 3, 2); });
    else if (bt <= 5) pick((f, pf) => add(P0 * pf, pt, (bt + f) % 10, 2, 3));
    else add(P0, pt, bt, 2, 2);
  }))));
  const C = c => [...Array(c)].map(() => 0); // build pretend hands so bacSettle can be reused
  const ev = {}, hit = {}, freq = { player: 0, banker: 0, tie: 0 };
  for (const k of ['player', 'banker', 'tie', 'dp', 'db', 'd7', 'p8', 'ezb']) { ev[k] = 0; hit[k] = 0; }
  for (const [k, p] of D) {
    const pt = (k / 1000 | 0), bt = (k / 100 | 0) % 10, pl = (k / 10 | 0) % 10, bl = k % 10;
    const R = { p: C(pl), b: C(bl), pt, bt, win: pt > bt ? 'player' : bt > pt ? 'banker' : 'tie', pNat: pl === 2 && pt >= 8, bNat: bl === 2 && bt >= 8 };
    freq[R.win] += p;
    for (const key of ['player', 'banker', 'tie', 'dp', 'db', 'd7', 'p8']) { const r = bacSettle(key, 1, R, 'pb'); ev[key] += p * (key === 'banker' && r > 1 ? 0.95 : r - 1); if (r > 1) hit[key] += p; }
    const rz = bacSettle('banker', 1, R, 'ez'); ev.ezb += p * (rz - 1); if (rz > 1) hit.ezb += p;
  }
  const pair = (4 * decks - 1) / (52 * decks - 1); ev.pp = ev.bp = pair * 11 - (1 - pair); hit.pp = hit.bp = pair;
  const edge = {}; for (const k in ev) edge[k] = -ev[k] * 100;
  // Player and Banker push on a tie, so their edge is often quoted per resolved bet too
  return (BAC_ODDS[decks] = { edge, hit, freq });
}
class Baccarat {
  constructor(rules) {
    this.r = Object.assign({}, BAC_DEFAULT, rules || {}); if (!BAC_VARIANTS[this.r.variant]) this.r.variant = 'pb'; this.r.decks = 8;
    this.banks = {}; this.state = 'betting'; this.history = []; this.shoe = new Shoe(this.r.decks); this.shoe.cut = this.shoe.size - 16; this.freshShoe = true;
  }
  setRules(r) { Object.assign(this.r, r); return true; }
  keys() { return ['player', 'banker', 'tie'].concat(BAC_VARIANTS[this.r.variant].sides); }
  sideMax(pid) { return Math.max(25, Math.round(sideRef(limR(this, pid)) / 10)); }
  // A problem with one seat's bets, or null. b = {key: amount}.
  betError(b, partial, pid) { // partial: chips still going down, so table minimums are checked when the cards are dealt
    const r = limR(this, pid), main = (b.player || 0) + (b.banker || 0);
    for (const k in b) {
      const a = b[k]; if (!a) continue;
      if (!this.keys().includes(k)) return 'That bet isn’t offered at this table.';
      if (k === 'player' || k === 'banker') { if (a < this.r.min && !partial) return `${BAC_NAME[k]} needs at least $${this.r.min}.`; if (a > r.max) return `${BAC_NAME[k]}: the table maximum is $${r.max.toLocaleString()}.`; }
      else if (k === 'tie') { if (a > Math.round(sideRef(r) / 5)) return `Tie bets are limited to $${Math.round(sideRef(r) / 5).toLocaleString()}.`; if (!main && a < this.r.min && !partial) return `A Tie bet on its own needs at least $${this.r.min}.`; }
      else { if (!main) return `${BAC_NAME[k]} needs a Player or Banker bet.`; if (a > this.sideMax(pid)) return `${BAC_NAME[k]} is limited to $${this.sideMax(pid)}.`; }
    }
    return null;
  }
  validate(bets) {
    const per = {}; let any = false;
    for (const b of bets) { if (!b) continue; const e = this.betError(b.spots, false, b.pid); if (e) return e; for (const k in b.spots) if (b.spots[k]) { any = true; per[b.pid] = (per[b.pid] || 0) + b.spots[k]; } }
    if (!any) return 'Place a bet first.';
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips for those bets.';
    return null;
  }
  start(bets, forced) { // bets[seat] = {pid, spots: {key: amount}} | null; forced = [cards] for tests
    const err = this.validate(bets); if (err) throw new Error(err);
    const ev = [];
    if (this.shoe.needsShuffle || this.freshShoe) {
      if (this.shoe.needsShuffle) { this.shoe.shuffle(); this.shoe.cut = this.shoe.size - 16; }
      this.freshShoe = false; this.history = []; // the scoreboards start again with every shoe
      // the burn: turn the first card, then burn that many more (tens and pictures count 10)
      const first = this.shoe.draw(), n = bacVal(first) || 10; for (let i = 0; i < n; i++) this.shoe.draw();
      ev.push({ t: 'shuffle' }, { t: 'burn', card: first, n });
    }
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0;
    const order = bets.map((b, i) => b ? i : -1).filter(i => i >= 0);
    for (const i of order) for (const k in bets[i].spots) { const a = bets[i].spots[k]; if (!a) continue; const pid = bets[i].pid; this.banks[pid] -= a; this.wageredBy[pid] = (this.wageredBy[pid] || 0) + a; this.wagered += a; }
    const q = forced ? forced.slice() : null, R = bacCoup(() => q && q.length ? q.shift() : this.shoe.draw(), ev);
    ev.push({ t: 'result', win: R.win, pt: R.pt, bt: R.bt, pNat: R.pNat, bNat: R.bNat, pPair: rankOf(R.p[0]) === rankOf(R.p[1]), bPair: rankOf(R.b[0]) === rankOf(R.b[1]), d7: R.win === 'banker' && R.b.length === 3 && R.bt === 7, p8: R.win === 'player' && R.p.length === 3 && R.pt === 8 });
    for (const i of order) for (const key of BAC_KEYS) {
      const b = bets[i], stake = b.spots[key]; if (!stake) continue;
      const ret = bacSettle(key, stake, R, this.r.variant); this.banks[b.pid] += ret;
      ev.push({ t: 'settle', seat: i, pid: b.pid, key, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' });
    }
    this.history.push({ w: R.win[0], pt: R.pt, bt: R.bt, pp: rankOf(R.p[0]) === rankOf(R.p[1]), bp: rankOf(R.b[0]) === rankOf(R.b[1]), nat: R.pNat || R.bNat });
    if (this.history.length > 120) this.history.shift();
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, win: R.win, cutCard: this.shoe.needsShuffle });
    this.state = 'betting';
    return ev;
  }
}

/* ---------- Deuces & Joker Wild ----------
   Five-card poker against the dealer with five wild cards: the four deuces and one joker (a 53-card deck). Ante and Blind are equal; see
   your five cards, then Play (twice the Ante) or fold. The better hand wins: Ante and Play pay even money, and the Blind pays by your hand
   from a straight up (it pushes on less). Ties push. The dealer always plays. Side bets, both settled even if you fold:
   Trips pays on your own hand from three of a kind up, much more when no wild card helped ("natural"). Two-Way Bad Beat wins when you and the
   dealer both have three of a kind or better and don't tie, and pays by the losing hand.
   Sources: all three pay tables from the felt of a real table (Canterbury Park; Danny's photo, Dec 27), Wizard of Odds (rules, ranking, the
   strategy), the Massachusetts Gaming Commission rules (Two-Way Bad Beat, naturals). */
const DJW_CAT = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Five of a kind', 'Royal flush', 'Five wilds'];
const DJW_BLIND = { 11: 1000, 10: 50, 9: 10, 8: 9, 7: 4, 6: 3, 5: 2, 4: 1 };
const DJW_TRIPS = { // [natural, with wilds] by hand, the same at every stage: a real table's felt (Danny's photo, Dec 27). edge = the house's share, every hand counted (test/djwild.js)
  A: { name: '50-25-6', edge: 7.53, n: { 11: 2000, 10: 1000, 9: 60, 8: 200, 7: 50, 6: 30, 5: 25, 4: 20, 3: 6 }, w: { 11: 2000, 10: 70, 9: 60, 8: 25, 7: 6, 6: 5, 5: 4, 4: 3, 3: 1 } } };
const DJW_BAD = { 10: 500, 9: 500, 8: 500, 7: 500, 6: 400, 5: 300, 4: 100, 3: 9 };
const DJW_DEFAULT = { min: 10, max: 1000, trips: 'A' }, JOKER = 52, djWild = c => c === JOKER || rankOf(c) === 0;
// The best five-card hand with the wild cards filled in. Returns {cat, score, natural, ranks, name}; natural = the hand is as good without any wild.
function djwEval(cards) {
  const nat = cards.filter(c => !djWild(c)), w = cards.length - nat.length, cnt = Array(13).fill(0); let same = true; for (const c of nat) { cnt[rankOf(c)]++; if (suitOf(c) !== suitOf(nat[0])) same = false; }
  const rs = []; for (let r = 12; r >= 0; r--) if (cnt[r]) rs.push(r); rs.sort((a, b) => cnt[b] - cnt[a] || b - a); const top = rs.length ? cnt[rs[0]] : 0, dist = rs.length === nat.length;
  const run = () => { if (!dist) return -1; for (let h = 12; h >= 3; h--) { const set = h === 3 ? [12, 0, 1, 2, 3] : [h, h - 1, h - 2, h - 3, h - 4]; if (rs.every(r => set.includes(r))) return h; } return -1; };
  const fill = (n, used) => { const o = []; for (let r = 12; r >= 0 && o.length < n; r--) if (!used.includes(r)) o.push(r); return o; };
  let cat, k; const st = run();
  if (w === 5) { cat = 11; k = [12]; }
  else if (same && dist && st === 12) { cat = 10; k = [12]; }
  else if (top + w >= 5) { cat = 9; k = [rs[0]]; }
  else if (same && st >= 0) { cat = 8; k = [st]; }
  else if (top + w >= 4) { cat = 7; k = rs.slice(0, 2); }
  else if (w === 0 && top === 3 && rs.length === 2 || w === 1 && top === 2 && rs.length === 2) { cat = 6; k = rs.slice(0, 2); }
  else if (same) { cat = 5; k = rs.concat(fill(w, rs)).sort((a, b) => b - a); }
  else if (st >= 0) { cat = 4; k = [st]; }
  else if (top + w >= 3) { cat = 3; k = rs.slice(0, 3); }
  else if (w === 0 && top === 2 && rs.length === 3) { cat = 2; k = rs.slice(0, 3); }
  else if (top + w >= 2) { cat = 1; k = rs.slice(0, 4); }
  else { cat = 0; k = rs.slice(0, 5); }
  let score = cat; for (let i = 0; i < 5; i++) score = score * 14 + (k[i] == null ? 0 : k[i] + 1);
  // natural: no wild card, or deuces that count as real twos and still make the same kind of hand
  let natural = w === 0; if (!natural && !cards.includes(JOKER) && cat < 9 || !natural && !cards.includes(JOKER) && cat === 10) { const s0 = evalHand(cards), m = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10][catOf(s0)]; natural = m === cat; }
  return { cat, score, natural, wilds: w, ranks: k, name: DJW_CAT[cat] };
}
// Pair of fours or better plays, except two fours with a three (Wizard of Odds).
function djwShouldPlay(cards) { const h = djwEval(cards); if (h.cat > 1) return true; if (h.cat < 1) return false; if (h.ranks[0] > 2) return true; return h.ranks[0] === 2 && !(h.wilds === 0 && h.ranks.slice(1).includes(1)); }
function djwSettle(s, ps, ds, T) { // what comes back for each bet (stake included)
  const cmp = ps.score > ds.score ? 1 : ps.score < ds.score ? -1 : 0, o = { ante: 0, blind: 0, play: 0, trips: 0, bad: 0 };
  if (!s.folded && s.ante) { if (cmp > 0) { o.ante = s.ante * 2; o.play = s.play * 2; o.blind = s.ante * (1 + (DJW_BLIND[ps.cat] || 0)); } else if (cmp === 0) { o.ante = s.ante; o.play = s.play; o.blind = s.ante; } }
  if (s.trips) { const p = (ps.natural ? T.n : T.w)[ps.cat]; o.trips = p ? s.trips * (1 + p) : 0; }
  if (s.bad && cmp && ps.cat >= 3 && ds.cat >= 3) o.bad = s.bad * (1 + DJW_BAD[(cmp > 0 ? ds : ps).cat]); return { out: o, cmp };
}
class DJWTable {
  constructor(rules) { this.r = Object.assign({}, DJW_DEFAULT, rules || {}); if (!DJW_TRIPS[this.r.trips]) this.r.trips = 'A'; this.banks = {}; this.state = 'betting'; }
  get T() { return DJW_TRIPS[this.r.trips]; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  betError(b) { // b = {ante, trips, bad}; the Blind always matches the Ante
    const r = limR(this, b.pid);
    if (!b.ante) return 'Place an Ante first.'; if (b.ante < r.min || b.ante > r.max) return `Ante must be between $${r.min} and $${r.max.toLocaleString()}.`;
    for (const [k, n] of [['trips', 'Trips'], ['bad', 'Bad Beat']]) if (b[k] && (b[k] < 1 || b[k] > sideRef(r))) return `${n}: up to $${sideRef(r).toLocaleString()}.`; return null;
  }
  validate(bets) { const per = {}; let any = false; for (const b of bets) { if (!b) continue; const e = this.betError(b); if (e) return e; any = true; per[b.pid] = (per[b.pid] || 0) + b.ante * 4 + (b.trips || 0) + (b.bad || 0); } if (!any) return 'Place an Ante first.'; for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips: Play needs twice the Ante.'; return null; }
  draw() { return this.deck[this.pos++]; }
  start(bets, forced) { // bets[seat] = {pid, ante, trips, bad} | null
    const err = this.validate(bets); if (err) throw new Error(err); const ev = [{ t: 'shuffle' }]; this.deck = forced ? forced.slice() : shuffle(Array.from({ length: 53 }, (_, i) => i)); this.pos = 0;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0; this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante, blind: b.ante, play: 0, trips: b.trips || 0, bad: b.bad || 0, hole: [], folded: false, decided: false } : null); this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante * 2 + s.trips + s.bad; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = []; for (let k = 0; k < 5; k++) { for (const i of this.order) { const c = this.draw(); this.seats[i].hole.push(c); ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); } const c = this.draw(); this.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i: k, card: c, down: true }); }
    this.state = 'deciding'; this.cur = -1; this.nextTurn(ev); return ev;
  }
  nextTurn(ev) { const a = this.order.filter(i => i > this.cur && !this.seats[i].decided); if (a.length) { this.cur = a[0]; ev.push({ t: 'turn', seat: this.cur, stage: this.state, acts: this.actions() }); return; } this.showdown(ev); }
  actions() { if (this.cur < 0 || this.state !== 'deciding') return {}; const s = this.seats[this.cur]; return { play: (this.banks[s.pid] || 0) + 1e-9 >= s.ante * 2, fold: true }; }
  advice(seat) { const s = this.seats[seat]; if (!s) return null; const ok = djwShouldPlay(s.hole); return { act: ok ? 'play' : 'fold', why: ok ? 'A pair of fours or better: play' : 'Below a pair of fours: fold' }; }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a); const ev = [], seat = this.cur, s = this.seats[seat]; s.decided = true;
    if (a === 'play') { s.play = s.ante * 2; this.banks[s.pid] -= s.play; this.wageredBy[s.pid] += s.play; this.wagered += s.play; ev.push({ t: 'play', seat, amount: s.play }); } else { s.folded = true; ev.push({ t: 'fold', seat }); } this.nextTurn(ev); return ev;
  }
  showdown(ev) {
    this.state = 'showdown'; this.cur = -1; const ds = djwEval(this.dealer); ev.push({ t: 'reveal', cards: this.dealer.slice(), ds });
    for (const i of this.order) { const s = this.seats[i], ps = djwEval(s.hole), { out, cmp } = djwSettle(s, ps, ds, this.T); s.ps = ps; ev.push({ t: 'showdown', seat: i, ps, ds, cmp, folded: s.folded, hole: s.hole.slice() });
      for (const k of ['trips', 'bad', 'blind', 'ante', 'play']) { const stake = s[k]; if (!stake) continue; const ret = out[k]; this.banks[s.pid] += ret; ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' }); } }
    this.state = 'betting'; const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p]; const pcats = {}; for (const i of this.order) pcats[i] = this.seats[i].ps.cat; ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, pcats });
  }
}

/* ---------- High Card Flush ----------
   Seven cards each, and only your longest run of one suit counts: more cards of a suit always beat fewer, and equal lengths compare from the
   highest card down. Ante, look, then raise or fold: 1× the Ante with up to four of a suit, up to 2× with five, up to 3× with six or seven.
   The dealer needs three of a suit, nine high, to qualify. If not, the Ante pays even money and the raise pushes. A tie pushes both.
   Two side bets, settled whatever happens to the hand: the Flush bonus pays by how many of one suit you hold, the Straight Flush bonus by your
   longest straight flush. Every edge here is counted exactly over the 133,784,560 hands; the main game is a 150-million-hand simulation
   (test/hcflush.js). Sources: the game's own rules as published by state regulators, and Wizard of Odds (strategy: raise on T-8-6 or better). */
const HCF_FLUSH = { 7: 300, 6: 100, 5: 10, 4: 1 }, HCF_SF = { 7: 8000, 6: 1000, 5: 100, 4: 60, 3: 7 };
const HCF_EDGE = { ante: 2.70, flush: 7.81, sf: 13.09 }, HCF_DEFAULT = { min: 10, max: 1000 };
function hcfEval(cards) { // {n: cards in the flush, ranks high to low, suit, score, sf: longest straight flush}
  let best = null, sf = 0; for (let s = 0; s < 4; s++) { const rs = cards.filter(c => suitOf(c) === s).map(rankOf).sort((a, b) => b - a); if (!rs.length) continue; let score = rs.length; for (let i = 0; i < 7; i++) score = score * 14 + (rs[i] == null ? 0 : rs[i] + 1); if (!best || score > best.score) best = { n: rs.length, ranks: rs, suit: s, score };
    const set = new Set(rs); if (set.has(12)) set.add(-1); for (const r of set) { let k = 0; while (set.has(r + k)) k++; if (k > sf) sf = k; } }
  best.sf = Math.min(7, sf); return best;
}
const hcfQualifies = h => h.n > 3 || h.n === 3 && h.ranks[0] >= 7;
const hcfMax = h => h.n >= 6 ? 3 : h.n === 5 ? 2 : 1;
function hcfShouldPlay(h) { if (h.n > 3) return true; if (h.n < 3) return false; const [a, b, c] = h.ranks; return a > 8 || a === 8 && (b > 6 || b === 6 && c >= 4); }
function hcfSettle(s, ps, ds) { const o = { ante: 0, play: 0, flush: 0, sf: 0 }, cmp = ps.score > ds.score ? 1 : ps.score < ds.score ? -1 : 0, qual = hcfQualifies(ds);
  if (!s.folded && s.ante) { if (!qual) { o.ante = s.ante * 2; o.play = s.play; } else if (cmp > 0) { o.ante = s.ante * 2; o.play = s.play * 2; } else if (!cmp) { o.ante = s.ante; o.play = s.play; } }
  if (s.flush && HCF_FLUSH[ps.n]) o.flush = s.flush * (1 + HCF_FLUSH[ps.n]); if (s.sf && HCF_SF[ps.sf]) o.sf = s.sf * (1 + HCF_SF[ps.sf]); return { out: o, cmp, qual }; }
class HCFTable {
  constructor(rules) { this.r = Object.assign({}, HCF_DEFAULT, rules || {}); this.banks = {}; this.state = 'betting'; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  betError(b) { // b = {ante, flush, sf}
    const r = limR(this, b.pid);
    if (!b.ante) return 'Place an Ante first.'; if (b.ante < r.min || b.ante > r.max) return `Ante must be between $${r.min} and $${r.max.toLocaleString()}.`;
    for (const [k, n] of [['flush', 'Flush bonus'], ['sf', 'Straight Flush bonus']]) if (b[k] && (b[k] < 1 || b[k] > sideRef(r))) return `${n}: up to $${sideRef(r).toLocaleString()}.`; return null;
  }
  validate(bets) { const per = {}; let any = false; for (const b of bets) { if (!b) continue; const e = this.betError(b); if (e) return e; any = true; per[b.pid] = (per[b.pid] || 0) + b.ante * 2 + (b.flush || 0) + (b.sf || 0); } if (!any) return 'Place an Ante first.'; for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips: keep as much as the Ante back for the raise.'; return null; }
  draw() { return this.deck[this.pos++]; }
  start(bets, forced) { // bets[seat] = {pid, ante, flush, sf} | null
    const err = this.validate(bets); if (err) throw new Error(err); const ev = [{ t: 'shuffle' }]; this.deck = forced ? forced.slice() : shuffle(Array.from({ length: 52 }, (_, i) => i)); this.pos = 0;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0; this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante, play: 0, flush: b.flush || 0, sf: b.sf || 0, hole: [], folded: false, decided: false } : null); this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante + s.flush + s.sf; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = []; for (let k = 0; k < 7; k++) { for (const i of this.order) { const c = this.draw(); this.seats[i].hole.push(c); ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); } const c = this.draw(); this.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i: k, card: c, down: true }); }
    this.state = 'deciding'; this.cur = -1; this.nextTurn(ev); return ev;
  }
  nextTurn(ev) { const a = this.order.filter(i => i > this.cur && !this.seats[i].decided); if (a.length) { this.cur = a[0]; ev.push({ t: 'turn', seat: this.cur, stage: this.state, acts: this.actions() }); return; } this.showdown(ev); }
  actions() { if (this.cur < 0 || this.state !== 'deciding') return {}; const s = this.seats[this.cur], m = hcfMax(hcfEval(s.hole)), o = { fold: true }; for (let k = 1; k <= 3; k++) o['r' + k] = k <= m && (this.banks[s.pid] || 0) + 1e-9 >= s.ante * k; return o; }
  advice(seat) { const s = this.seats[seat]; if (!s) return null; const h = hcfEval(s.hole); if (!hcfShouldPlay(h)) return { act: 'fold', why: 'Less than three of a suit, ten-eight-six: fold' }; const L = this.cur === seat ? this.actions() : { r1: true }; let k = hcfMax(h); while (k > 1 && !L['r' + k]) k--; return { act: 'r' + k, why: k > 1 ? `${h.n} of a suit: raise the most allowed` : 'Three of a suit, ten-eight-six or better: raise' }; }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a); const ev = [], seat = this.cur, s = this.seats[seat]; s.decided = true;
    if (a === 'fold') { s.folded = true; ev.push({ t: 'fold', seat }); } else { s.play = s.ante * +a[1]; this.banks[s.pid] -= s.play; this.wageredBy[s.pid] += s.play; this.wagered += s.play; ev.push({ t: 'play', seat, amount: s.play }); } this.nextTurn(ev); return ev;
  }
  showdown(ev) {
    this.state = 'showdown'; this.cur = -1; const ds = hcfEval(this.dealer); ev.push({ t: 'reveal', cards: this.dealer.slice(), ds, qual: hcfQualifies(ds) });
    for (const i of this.order) { const s = this.seats[i], ps = hcfEval(s.hole), { out, cmp, qual } = hcfSettle(s, ps, ds); s.ps = ps; ev.push({ t: 'showdown', seat: i, ps, ds, cmp, qual, folded: s.folded, hole: s.hole.slice() });
      for (const k of ['sf', 'flush', 'ante', 'play']) { const stake = s[k]; if (!stake) continue; const ret = out[k]; this.banks[s.pid] += ret; ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' }); } }
    this.state = 'betting'; const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p]; ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered });
  }
}

/* ---------- Pai Gow Poker (face up) ----------
   53 cards: the deck and one joker, which is an ace unless it can finish a straight or a flush. Seven cards each, set as a five-card high hand
   and a two-card low hand; the high hand must rank at least as high as the low one. The dealer's seven are set the house way and turned up
   FIRST, so you set your hand knowing exactly what you have to beat. Win both hands: even money, no commission. One each: push. Equal hands
   ("copies") go to the dealer. A dealer hand that is only ace high ("ace-high pai gow") pushes every main bet at once, which is how the house
   pays for the missing commission. A-2-3-4-5 is the lowest straight here. Side bets: Ace High (the dealer's ace-high pai gow) and Fortune
   (the best poker hand in your seven cards, paid win or lose). Edges: test/paigow.c counts the side bets, test/paigow.js plays the main game. */
const PG_PAIRS = []; for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) PG_PAIRS.push([a, b]); // the 21 ways to pick the low hand; action s0-s20
const PG_CAT = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush', 'Five aces'];
const PG_FORTUNE = { sf7: 8000, royalkq: 2000, sf7j: 1000, five: 400, royal: 150, sf: 50, quads: 25, full: 5, flush: 4, trips: 3, straight: 2 }, PG_ACE = { both: 40, joker: 15, ace: 5 };
const PG_FNAME = { sf7: 'Seven-card straight flush', royalkq: 'Royal flush and suited K-Q', sf7j: 'Seven-card straight flush with the joker', five: 'Five aces', royal: 'Royal flush', sf: 'Straight flush', quads: 'Four of a kind', full: 'Full house', flush: 'Flush', trips: 'Three of a kind', straight: 'Straight' };
const PG_EDGE = { main: 1.87, ace: 4.79, fortune: 7.77, win: 24.8, lose: 26.7, push: 48.5, houseWay: 6.2 }, PG_DEFAULT = { min: 10, max: 1000 };
const pgPack = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] || 0); return v; };
function pgStraight(m) { for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h; return (m & 0x100f) === 0x100f ? 3 : -1; } // the top card of a run of five in a set of ranks, 3 for A-2-3-4-5
function pgFive(cards) { // {cat, ranks, score} of five cards, the joker as good as it is allowed to be
  let J = false, m = 0, su = -1, fl = true; const cnt = Array(13).fill(0); for (const c of cards) { if (c === JOKER) { J = true; continue; } const r = rankOf(c), q = suitOf(c); cnt[r]++; m |= 1 << r; if (su < 0) su = q; else if (q !== su) fl = false; }
  const uniq = [...cnt.keys()].filter(r => cnt[r]).length, nonJ = J ? 4 : 5; let st = -1, best = null; const up = (cat, ranks) => { const score = pgPack(cat, ranks); if (!best || score > best.score) best = { cat, ranks, score }; };
  if (uniq === nonJ) { if (!J) st = pgStraight(m); else for (let r = 12; r >= 0; r--) if (!((m >> r) & 1)) { const t = pgStraight(m | 1 << r); if (t > st) st = t; } }
  if (st >= 0 && fl) up(st === 12 ? 9 : 8, [st]); if (J && cnt[12] === 4) up(10, [12]);
  if (fl) { const ks = []; for (let r = 12; r >= 0; r--) for (let k = 0; k < cnt[r]; k++) ks.push(r); if (J) { let q = 12; while (cnt[q]) q--; ks.push(q); ks.sort((a, b) => b - a); } if (uniq === nonJ) up(5, ks); }
  if (st >= 0) up(4, [st]); if (J) cnt[12]++; const g = [...cnt.keys()].filter(r => cnt[r]).sort((a, b) => cnt[b] - cnt[a] || b - a), top = cnt[g[0]], nx = g.length > 1 ? cnt[g[1]] : 0;
  if (top < 5) up(top === 4 ? 7 : top === 3 ? (nx === 2 ? 6 : 3) : top === 2 ? (nx === 2 ? 2 : 1) : 0, g); return best;
}
function pgTwo(a, b) { const r = c => c === JOKER ? 12 : rankOf(c), x = Math.max(r(a), r(b)), y = Math.min(r(a), r(b)); return x === y ? { cat: 1, ranks: [x], score: pgPack(1, [x]) } : { cat: 0, ranks: [x, y], score: pgPack(0, [x, y]) }; }
function pgSets(cards) { // the 21 ways to set seven cards; ok = the high hand really is the higher one
  return PG_PAIRS.map(([a, b], i) => { const low = [cards[a], cards[b]], high = cards.filter((_, k) => k !== a && k !== b), H = pgFive(high), L = pgTwo(low[0], low[1]); return { i, low, high, H, L, ok: H.score >= L.score }; }); }
// The house way, in the order the rules tab lists it. It only ever picks among the legal sets.
function pgHouse(cards, sets) {
  const S = (sets || pgSets(cards)).filter(s => s.ok), cnt = Array(13).fill(0); for (const c of cards) cnt[c === JOKER ? 12 : rankOf(c)]++; const of = n => { const o = []; for (let r = 12; r >= 0; r--) if (cnt[r] === n) o.push(r); return o; }, pairs = of(2), trips = of(3), quads = of(4), A = 12;
  const pick = (f, by = (x, y) => y.L.score - x.L.score || y.H.score - x.H.score) => { const o = S.filter(f).sort(by); return o[0] || null; }, highFirst = (x, y) => y.H.score - x.H.score || y.L.score - x.L.score, lowPair = r => s => s.L.cat === 1 && s.L.ranks[0] === r, bestLow = pick(s => s.H.cat >= 4 && s.H.cat !== 6 && s.H.cat !== 7); let r = null;
  if (cnt[12] === 5) return pick(lowPair(cnt[11] === 2 ? 11 : 12)) || pick(() => true, highFirst); // five aces: a pair of aces in front, or a pair of kings if you have it
  if (quads.length) { const q = quads[0], pr = pairs[0] != null ? pairs[0] : trips[0]; if (pr != null) r = pick(lowPair(pr)); else if (q <= 4) r = pick(s => s.H.cat === 7); else if (q <= 8) r = cnt[A] ? pick(s => s.H.cat === 7) : pick(lowPair(q)); else r = pick(lowPair(q)); if (r) return r; } // up to sixes stay together; sevens to tens split unless an ace can lead the low hand; jacks and up always split
  if (trips.length === 2) { r = pick(lowPair(trips[0])); if (r) return r; } if (trips.length && pairs.length) { r = pick(s => lowPair(pairs[0])(s) && s.H.cat === 6) || pick(lowPair(pairs[0])); if (pairs.length === 2 || trips.length) if (r) return r; } // full houses split
  if (pairs.length === 3) { r = pick(lowPair(pairs[0])); if (r) return r; } // three pairs: the highest in front
  if (pairs.length === 2) { const [p, q] = pairs, side = cards.map(c => c === JOKER ? 12 : rankOf(c)).filter(x => x !== p && x !== q), hiSide = Math.max(...side), split = p === A || p >= 9 && q >= 4 || p >= 9 && hiSide < 12 || p >= 5 && hiSide < 12 || p < 5 && hiSide < 11; if (bestLow && bestLow.L.cat === 1) return bestLow; if (split) { r = pick(lowPair(q)); if (r) return r; } if (bestLow) return bestLow; r = pick(s => s.H.cat === 2); if (r) return r; }
  if (bestLow) return bestLow; // a straight, a flush or better stays together, with the best low hand it leaves
  if (trips.length) { r = trips[0] === A ? pick(s => s.H.cat === 1 && s.H.ranks[0] === A && s.L.ranks[0] === A) : pick(s => s.H.cat === 3); if (r) return r; } // three of a kind stays, except aces: a pair behind, an ace in front
  if (pairs.length === 1) { r = pick(s => s.H.cat === 1); if (r) return r; } return pick(() => true); // a pair goes behind; with nothing, the highest card behind and the next two in front
}
const pgAceHigh = set => set.H.cat === 0 && set.H.ranks[0] === 12; // the dealer's ace-high pai gow: nothing made, an ace on top
const pgCompare = (p, d) => { const a = p.H.score > d.H.score ? 1 : -1, b = p.L.score > d.L.score ? 1 : -1; return { high: a, low: b, cmp: a + b > 0 ? 1 : a + b < 0 ? -1 : 0 }; }; // copies go to the dealer
function pgBest(cards, d) { // what the coach does: the set that does best against the dealer's open hand, the house way if it can't be improved
  const S = pgSets(cards), hw = pgHouse(cards, S); let best = hw, v = pgCompare(hw, d).cmp; for (const s of S) if (s.ok) { const c = pgCompare(s, d).cmp; if (c > v) { v = c; best = s; } } return { set: best, cmp: v, house: hw, houseCmp: pgCompare(hw, d).cmp };
}
function pgFortune(cards) { // the best poker hand in all seven, as a Fortune key, or null
  const J = cards.includes(JOKER), nj = cards.filter(c => c !== JOKER), sm = [0, 0, 0, 0]; let m = 0; const cnt = Array(13).fill(0); for (const c of nj) { sm[suitOf(c)] |= 1 << rankOf(c); m |= 1 << rankOf(c); cnt[rankOf(c)]++; } const bits = x => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };
  const run7 = (x, need) => { for (let lo = -1; lo <= 6; lo++) { let n = 0; for (let k = 0; k < 7; k++) { const r = lo + k; if ((x >> (r < 0 ? 12 : r)) & 1) n++; } if (n >= need) return true; } return false; }, sf5 = (x, j) => { let t = pgStraight(x); if (j) for (let r = 0; r < 13; r++) if (!((x >> r) & 1)) t = Math.max(t, pgStraight(x | 1 << r)); return t; };
  if (sm.some(x => run7(x, 7))) return 'sf7'; if (!J) for (let a = 0; a < 4; a++) if ((sm[a] & 0x1f00) === 0x1f00) for (let b = 0; b < 4; b++) if (b !== a && (sm[b] & 0xc00) === 0xc00) return 'royalkq'; if (J && sm.some(x => bits(x) === 6 && run7(x, 6))) return 'sf7j';
  if (J && sm.some(x => { const n = bits(x & 0x1f00); return n >= 4; }) && nj.length === 6) { for (let a = 0; a < 4; a++) if (bits(sm[a] & 0x1f00) >= 4) for (let b = 0; b < 4; b++) if (b !== a && (sm[b] & 0xc00) === 0xc00) return 'royalkq'; } if (J && cnt[12] === 4) return 'five';
  const s5 = Math.max(...sm.map(x => sf5(x, J))); if (s5 === 12) return 'royal'; if (s5 >= 0) return 'sf'; if (J) cnt[12]++; const top = Math.max(...cnt); if (top >= 4) return 'quads'; const t3 = cnt.filter(x => x >= 3).length, p2 = cnt.filter(x => x >= 2).length; if (t3 && p2 > 1) return 'full'; if (sm.some(x => bits(x) + (J ? 1 : 0) >= 5)) return 'flush'; if (t3 && sf5(m, J) < 0) return 'trips'; if (t3) return 'trips'; if (sf5(m, J) >= 0) return 'straight'; return null;
}
class PGPTable {
  constructor(rules) { this.r = Object.assign({}, PG_DEFAULT, rules || {}); this.banks = {}; this.state = 'betting'; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  betError(b) { // b = {ante, ace, fort}; "ante" is the main bet, the same key every table uses
    const r = limR(this, b.pid);
    if (!b.ante) return 'Place your bet first.'; if (b.ante < r.min || b.ante > r.max) return `The bet must be between $${r.min} and $${r.max.toLocaleString()}.`;
    for (const [k, n] of [['ace', 'Ace High'], ['fort', 'Fortune']]) if (b[k] && (b[k] < 1 || b[k] > sideRef(r))) return `${n}: up to $${sideRef(r).toLocaleString()}.`; return null;
  }
  validate(bets) { const per = {}; let any = false; for (const b of bets) { if (!b) continue; const e = this.betError(b); if (e) return e; any = true; per[b.pid] = (per[b.pid] || 0) + b.ante + (b.ace || 0) + (b.fort || 0); } if (!any) return 'Place your bet first.'; for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips.'; return null; }
  draw() { return this.deck[this.pos++]; }
  start(bets, forced) { // bets[seat] = {pid, ante, ace, fort} | null
    const err = this.validate(bets); if (err) throw new Error(err); const ev = [{ t: 'shuffle' }]; this.deck = forced ? forced.slice() : shuffle(Array.from({ length: 53 }, (_, i) => i)); this.pos = 0;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0; this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante, ace: b.ace || 0, fort: b.fort || 0, hole: [], folded: false, decided: false, set: null } : null); this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante + s.ace + s.fort; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = []; for (let k = 0; k < 7; k++) { for (const i of this.order) { const c = this.draw(); this.seats[i].hole.push(c); ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); } const c = this.draw(); this.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i: k, card: c, down: true }); }
    this.ds = pgHouse(this.dealer); this.push = pgAceHigh(this.ds); ev.push({ t: 'reveal', cards: this.dealer.slice(), ds: this.view(this.ds), push: this.push });
    this.state = 'deciding'; this.cur = -1; if (this.push) { for (const i of this.order) { const s = this.seats[i]; s.set = pgHouse(s.hole); s.decided = true; } } this.nextTurn(ev); return ev;
  }
  view(s) { return { i: s.i, H: { cat: s.H.cat, ranks: s.H.ranks }, L: { cat: s.L.cat, ranks: s.L.ranks } }; }
  nextTurn(ev) { const a = this.order.filter(i => i > this.cur && !this.seats[i].decided); if (a.length) { this.cur = a[0]; ev.push({ t: 'turn', seat: this.cur, stage: this.state, acts: this.actions() }); return; } this.showdown(ev); }
  actions() { if (this.cur < 0 || this.state !== 'deciding') return {}; const o = { house: true }; for (const s of pgSets(this.seats[this.cur].hole)) if (s.ok) o['s' + s.i] = true; return o; }
  advice(seat) { const s = this.seats[seat]; if (!s || !this.ds) return null; const b = pgBest(s.hole, this.ds); return { act: 's' + b.set.i, why: b.cmp > 0 ? 'This set wins both hands' : b.cmp === 0 ? 'This set wins one hand, so your bet comes back' : 'No set can win: the house way will do' }; }
  timeoutAct() { return 'house'; }
  act(a) { // 'house', or s0-s20: which two cards go in the low hand
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a); const ev = [], seat = this.cur, s = this.seats[seat]; s.decided = true; s.set = a === 'house' ? pgHouse(s.hole) : pgSets(s.hole)[+a.slice(1)]; ev.push({ t: 'set', seat, i: s.set.i }); this.nextTurn(ev); return ev;
  }
  showdown(ev) {
    this.state = 'showdown'; this.cur = -1; const dset = this.ds;
    for (const i of this.order) { const s = this.seats[i], ps = s.set, R = pgCompare(ps, dset), fk = pgFortune(s.hole), pa = pgAceHigh(pgHouse(s.hole)), cmp = this.push ? 0 : R.cmp, ak = this.push ? (pa ? 'both' : this.dealer.includes(JOKER) ? 'joker' : 'ace') : null; s.ps = ps;
      const out = { ante: this.push || cmp === 0 ? s.ante : cmp > 0 ? s.ante * 2 : 0, ace: s.ace && ak ? s.ace * (1 + PG_ACE[ak]) : 0, fort: s.fort && fk ? s.fort * (1 + PG_FORTUNE[fk]) : 0 };
      ev.push({ t: 'showdown', seat: i, ps: this.view(ps), high: R.high, low: R.low, cmp, push: this.push, fk, ak, hole: s.hole.slice() });
      for (const k of ['ace', 'fort', 'ante']) { const stake = s[k]; if (!stake) continue; const ret = out[k]; this.banks[s.pid] += ret; ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' }); } }
    this.state = 'betting'; const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p]; ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered });
  }
}

/* ---------- Summit Stud ----------
   Our own game. The trail has five camps, one Mountain card at each, face up. At every camp you pick the high road (your next card must be the
   Mountain's rank or higher) or the low road (the Mountain's rank or lower), or cash out what you have climbed to. A step you make multiplies
   your money by SMT.keep ÷ (your chance), worked out exactly from the cards nobody has seen yet, and never less than ×1. Miss one and the climb is
   over. The first camp has no cash out. Everyone at the table picks before anyone's card is dealt, so nobody plays with better odds.
   Whatever road you take, a step costs the same small share (1.5%), so there is no wrong choice, only braver ones. Most a climb can pay: 500×.
   Side bet: the Mountain bonus, on the five Mountain cards as a poker hand. They are all turned over in the end whoever is still climbing. */
const SMT = { camps: 5, keep: 0.985, cap: 500, pays: { 9: 2000, 8: 500, 7: 100, 6: 30, 5: 20, 4: 15, 3: 6, 2: 4, 1: 2 }, bonusEdge: 4.13 }, SMT_DEFAULT = { min: 10, max: 1000 };
const smtRound = v => Math.round(v * 2) / 2; // paid to the nearest 50¢
function smtRoads(card, seen) { // the two roads past a Mountain card, from the cards not seen yet
  const r = rankOf(card), used = new Set(seen); let up = 0, dn = 0, of = 0; for (let c = 0; c < 52; c++) if (!used.has(c)) { of++; const q = rankOf(c); if (q >= r) up++; if (q <= r) dn++; }
  const road = n => ({ n, of, x: n ? Math.max(1, SMT.keep * of / n) : 0 }); return { up: road(up), dn: road(dn) };
}
function smtHand(cards) { const v = evalHand(cards), cat = catOf(v), cnt = Array(13).fill(0); cards.forEach(c => cnt[rankOf(c)]++); const pr = cnt.lastIndexOf(2); return { cat, pays: cat === 1 && pr < 9 ? 0 : SMT.pays[cat] || 0 }; } // a pair pays from jacks up
class SMTTable {
  constructor(rules) { this.r = Object.assign({}, SMT_DEFAULT, rules || {}); this.banks = {}; this.state = 'betting'; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  betError(b) { // b = {ante, mtn}
    const r = limR(this, b.pid);
    if (!b.ante) return 'Place your bet first.'; if (b.ante < r.min || b.ante > r.max) return `The bet must be between $${r.min} and $${r.max.toLocaleString()}.`;
    if (b.mtn && (b.mtn < 1 || b.mtn > sideRef(r))) return `Mountain bonus: up to $${sideRef(r).toLocaleString()}.`; return null;
  }
  validate(bets) { const per = {}; let any = false; for (const b of bets) { if (!b) continue; const e = this.betError(b); if (e) return e; any = true; per[b.pid] = (per[b.pid] || 0) + b.ante + (b.mtn || 0); } if (!any) return 'Place your bet first.'; for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips.'; return null; }
  draw() { const c = this.deck[this.pos++]; this.seen.push(c); return c; }
  start(bets, forced) { // bets[seat] = {pid, ante, mtn} | null
    const err = this.validate(bets); if (err) throw new Error(err); const ev = [{ t: 'shuffle' }]; this.deck = forced ? forced.slice() : shuffle(Array.from({ length: 52 }, (_, i) => i)); this.pos = 0; this.seen = [];
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0; this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante, mtn: b.mtn || 0, hole: [], roads: [], val: 1, up: true, out: null, dir: null, decided: false } : null); this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante + s.mtn; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = []; this.camp = -1; this.state = 'climbing'; this.nextCamp(ev); return ev;
  }
  climbers() { return this.order.filter(i => this.seats[i].up); }
  nextCamp(ev) { this.camp++; const c = this.draw(); this.dealer.push(c); this.road = smtRoads(c, this.seen); ev.push({ t: 'mtn', i: this.camp, card: c, up: this.road.up, dn: this.road.dn }); for (const i of this.climbers()) { this.seats[i].decided = false; this.seats[i].dir = null; } this.cur = -1; this.nextTurn(ev); }
  nextTurn(ev) {
    const a = this.climbers().filter(i => i > this.cur && !this.seats[i].decided); if (a.length) { this.cur = a[0]; ev.push({ t: 'turn', seat: this.cur, stage: 'camp' + this.camp, acts: this.actions() }); return; }
    const go = this.climbers(); this.cur = -1; // everyone has picked: the cards go out together
    for (const i of go) { const s = this.seats[i], c = this.draw(), k = s.hole.length, R = this.road[s.dir], m = rankOf(this.dealer[this.camp]), r = rankOf(c), ok = s.dir === 'up' ? r >= m : r <= m; s.hole.push(c); s.roads.push(s.dir); if (ok) s.val = Math.min(SMT.cap, s.val * R.x); else { s.up = false; s.out = 'fell'; s.val = 0; } ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); ev.push({ t: 'step', seat: i, i: this.camp, ok, dir: s.dir, val: s.val, amount: smtRound(s.val * s.ante) }); if (ok && (this.camp === SMT.camps - 1 || s.val >= SMT.cap)) { s.up = false; s.out = 'summit'; ev.push({ t: 'summit', seat: i, val: s.val, amount: smtRound(s.val * s.ante) }); } }
    if (this.climbers().length) this.nextCamp(ev); else this.finish(ev);
  }
  actions() { if (this.cur < 0 || this.state !== 'climbing') return {}; const o = {}; if (this.road.up.n) o.up = true; if (this.road.dn.n) o.dn = true; if (this.camp > 0) o.cash = true; return o; }
  advice(seat) { const s = this.seats[seat]; if (!s || !this.road) return null; const { up, dn } = this.road, a = up.n >= dn.n ? 'up' : 'dn', R = this.road[a]; return { act: a, why: `${a === 'up' ? 'The high road' : 'The low road'} is the safer one: ${R.n} of the ${R.of} cards left get you there` }; }
  timeoutAct() { const L = this.actions(); return L.cash ? 'cash' : this.advice(this.cur).act; } // out of time: take the money, or the safer road at the first camp
  act(a) { const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a); const ev = [], seat = this.cur, s = this.seats[seat]; s.decided = true; if (a === 'cash') { s.up = false; s.out = 'cash'; ev.push({ t: 'cash', seat, val: s.val, amount: smtRound(s.val * s.ante) }); } else { s.dir = a; ev.push({ t: 'road', seat, dir: a }); } this.nextTurn(ev); return ev; }
  finish(ev) {
    this.state = 'showdown'; this.cur = -1; const any = this.order.some(i => this.seats[i].mtn); if (any) while (this.dealer.length < SMT.camps) { const c = this.draw(); this.dealer.push(c); ev.push({ t: 'mtn', i: this.dealer.length - 1, card: c, rest: true }); } const mh = any ? smtHand(this.dealer) : null; if (mh) ev.push({ t: 'mhand', cat: mh.cat, pays: mh.pays });
    for (const i of this.order) { const s = this.seats[i], out = { mtn: s.mtn && mh.pays ? s.mtn * (1 + mh.pays) : 0, ante: s.out === 'fell' ? 0 : smtRound(s.val * s.ante) }; ev.push({ t: 'showdown', seat: i, out: s.out, camps: s.hole.length - (s.out === 'fell' ? 1 : 0), val: s.val, hole: s.hole.slice() });
      for (const k of ['mtn', 'ante']) { const stake = s[k]; if (!stake) continue; const ret = out[k]; this.banks[s.pid] += ret; ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' }); } }
    this.state = 'betting'; const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p]; ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered });
  }
}

/* ---------- Three Card Poker ----------
   Ante against the dealer: see your three cards, then Play (bet the Ante again) or fold. The dealer needs Queen high to
   qualify; if not, the Ante pays even money and Play pushes. Ante Bonus (5/4/1 for straight flush/trips/straight) pays
   whenever you Play. Pair Plus pays on your own hand: 40-30-6-3-1 (or 4 on a flush at the best tables). The 6 Card Bonus
   uses the best five of your three and the dealer's three: 1000/200/50/25/15/10/5 (Hard Rock Atlantic City).
   Hands rank: straight flush, three of a kind, straight, flush, pair, high card. A-2-3 is the lowest straight. */
// One Three Card Poker table: Ante/Play with Pair Plus and the 6 Card Bonus side by side (1.11 dropped the table without the 6 Card Bonus).
const TCP_VARIANTS = { six: { name: 'Three Card Poker', sides: ['pp', 'six'] } };
const TCP_DEFAULT = { min: 10, max: 1000, variant: 'six', pp: 'A', six: 'A' };
const TCP_CAT = ['High card', 'Pair', 'Flush', 'Straight', 'Three of a kind', 'Straight flush'];
const PP_TABLES = { A: { name: '40 · 30 · 6 · 3 · 1', pays: { 5: 40, 4: 30, 3: 6, 2: 3, 1: 1 } }, B: { name: '40 · 30 · 6 · 4 · 1', pays: { 5: 40, 4: 30, 3: 6, 2: 4, 1: 1 } } };
const ANTE_BONUS = { 5: 5, 4: 4, 3: 1 };
// 6 Card Bonus pay tables, by five-card category (CAT_NAME). A: Hard Rock Atlantic City and Pennsylvania (house edge 15.28%);
// B: 100 for quads and 7 for trips, Wizard of Odds pay table 1 (8.56%). Exact edges are checked in test/newgames.js.
const SIX_TABLES = { A: { name: '1,000 · 200 · 50 · 25 · 15 · 10 · 5', pays: { 9: 1000, 8: 200, 7: 50, 6: 25, 5: 15, 4: 10, 3: 5 } }, B: { name: '1,000 · 200 · 100 · 20 · 15 · 10 · 7', pays: { 9: 1000, 8: 200, 7: 100, 6: 20, 5: 15, 4: 10, 3: 7 } } };
const SIX_PAYS = SIX_TABLES.A.pays;
const SIX_MAX = 100;
function tcpEval(cards) {
  const r = cards.map(rankOf).sort((a, b) => b - a), su = cards.map(suitOf);
  const flush = su[0] === su[1] && su[1] === su[2], trips = r[0] === r[2];
  const pair = !trips && (r[0] === r[1] || r[1] === r[2]) ? r[1] : -1;
  let top = -1; if (!trips && pair < 0) { if (r[0] - r[2] === 2) top = r[0]; else if (r[0] === 12 && r[1] === 1 && r[2] === 0) top = 1; }
  let cat, ks;
  if (top >= 0 && flush) { cat = 5; ks = [top]; } else if (trips) { cat = 4; ks = [r[0]]; } else if (top >= 0) { cat = 3; ks = [top]; }
  else if (flush) { cat = 2; ks = r; } else if (pair >= 0) { cat = 1; ks = [pair, r[0] === pair ? r[2] : r[0]]; } else { cat = 0; ks = r; }
  let score = cat; for (let i = 0; i < 3; i++) score = score * 16 + (ks[i] !== undefined ? ks[i] + 1 : 0);
  return { cat, score, high: r[0], ranks: r, name: TCP_CAT[cat] };
}
const tcpQualifies = h => h.cat > 0 || h.high >= 10; // Queen high or better
// Optimal play: Q-6-4 or better.
function tcpShouldPlay(h) { if (h.cat > 0) return true; const [a, b, c] = h.ranks; return a > 10 || (a === 10 && (b > 4 || (b === 4 && c >= 2))); }
function tcpSettle(s, ps, ds, ppPays, sixCat, sixPays = SIX_PAYS) {
  const out = { ante: 0, play: 0, bonus: 0, pp: 0, six: 0 }, qual = tcpQualifies(ds), cmp = ps.score > ds.score ? 1 : ps.score < ds.score ? -1 : 0;
  if (!s.folded && s.ante) {
    if (!qual) { out.ante = s.ante * 2; out.play = s.play; }
    else if (cmp > 0) { out.ante = s.ante * 2; out.play = s.play * 2; }
    else if (cmp === 0) { out.ante = s.ante; out.play = s.play; }
    if (s.play && ANTE_BONUS[ps.cat]) out.bonus = s.ante * ANTE_BONUS[ps.cat];
  }
  if (s.pp) out.pp = ppPays[ps.cat] ? s.pp * (ppPays[ps.cat] + 1) : 0;
  if (s.six) out.six = sixPays[sixCat] ? s.six * (sixPays[sixCat] + 1) : 0;
  return { out, qual, cmp };
}
class TCPTable {
  constructor(rules) { this.r = Object.assign({}, TCP_DEFAULT, rules || {}); if (!TCP_VARIANTS[this.r.variant]) this.r.variant = 'six'; if (!PP_TABLES[this.r.pp]) this.r.pp = 'A'; if (!SIX_TABLES[this.r.six]) this.r.six = 'A'; this.banks = {}; this.state = 'betting'; }
  get ppPays() { return PP_TABLES[this.r.pp].pays; }
  get sixPays() { return SIX_TABLES[this.r.six].pays; }
  setRules(r) { if (this.state !== 'betting') return false; Object.assign(this.r, r); return true; }
  sides() { return TCP_VARIANTS[this.r.variant].sides; }
  betError(b) { // b = {ante, pp, six}
    const r = limR(this, b.pid);
    if (b.ante && (b.ante < r.min || b.ante > r.max)) return `Ante must be between $${r.min} and $${r.max.toLocaleString()}.`;
    if (b.pp && !this.sides().includes('pp')) return 'Pair Plus isn’t offered here.';
    if (b.pp && (b.pp < (b.ante ? 1 : r.min) || b.pp > sideRef(r))) return b.ante ? `Pair Plus: up to $${sideRef(r).toLocaleString()}.` : `Pair Plus on its own needs at least $${r.min}.`;
    if (b.six && !this.sides().includes('six')) return 'The 6 Card Bonus isn’t offered here.';
    if (b.six && !b.ante) return 'The 6 Card Bonus needs an Ante bet.';
    if (b.six && b.six > SIX_MAX) return `The 6 Card Bonus is limited to $${SIX_MAX}.`;
    if (!b.ante && !b.pp) return 'Place an Ante or a Pair Plus bet.';
    return null;
  }
  validate(bets) {
    const per = {}; let any = false;
    for (const b of bets) { if (!b) continue; const e = this.betError(b); if (e) return e; any = true; per[b.pid] = (per[b.pid] || 0) + (b.ante || 0) * 2 + (b.pp || 0) + (b.six || 0); }
    if (!any) return 'Place an Ante first.';
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips: Play needs as much again as the Ante.';
    return null;
  }
  draw() { return this.deck[this.pos++]; }
  start(bets, forced) { // bets[seat] = {pid, ante, pp, six} | null
    const err = this.validate(bets); if (err) throw new Error(err);
    const ev = [{ t: 'shuffle' }];
    this.deck = forced ? forced.slice() : shuffle(Array.from({ length: 52 }, (_, i) => i)); this.pos = 0;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0;
    this.seats = bets.map(b => b ? { pid: b.pid, ante: b.ante || 0, play: 0, pp: b.pp || 0, six: b.six || 0, hole: [], folded: false, decided: !b.ante } : null);
    this.order = this.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
    for (const i of this.order) { const s = this.seats[i], amt = s.ante + s.pp + s.six; this.banks[s.pid] -= amt; this.wageredBy[s.pid] = (this.wageredBy[s.pid] || 0) + amt; this.wagered += amt; }
    this.dealer = [];
    for (let k = 0; k < 3; k++) { // three cards each, one at a time, dealer last
      for (const i of this.order) { const c = this.draw(); this.seats[i].hole.push(c); ev.push({ t: 'card', to: 'seat', seat: i, i: k, card: c }); }
      const c = this.draw(); this.dealer.push(c); ev.push({ t: 'card', to: 'dealer', i: k, card: c, down: true });
    }
    this.state = 'deciding'; this.cur = -1; this.nextTurn(ev);
    return ev;
  }
  nextTurn(ev) {
    const after = this.order.filter(i => i > this.cur && !this.seats[i].decided);
    if (after.length) { this.cur = after[0]; ev.push({ t: 'turn', seat: this.cur, stage: this.state, acts: this.actions() }); return; }
    this.showdown(ev);
  }
  actions() {
    if (this.cur < 0 || this.state !== 'deciding') return {};
    const s = this.seats[this.cur]; return { play: (this.banks[s.pid] || 0) + 1e-9 >= s.ante, fold: true };
  }
  advice(seat) { const s = this.seats[seat]; if (!s) return null; const h = tcpEval(s.hole), ok = tcpShouldPlay(h); return { act: ok ? 'play' : 'fold', why: ok ? (h.cat ? `Always play a ${h.name.toLowerCase()}` : 'Queen-6-4 or better: play') : 'Below Queen-6-4: fold' }; }
  act(a) {
    const L = this.actions(); if (!L[a]) throw new Error('Action not allowed: ' + a);
    const ev = [], seat = this.cur, s = this.seats[seat]; s.decided = true;
    if (a === 'play') { s.play = s.ante; this.banks[s.pid] -= s.play; this.wageredBy[s.pid] += s.play; this.wagered += s.play; ev.push({ t: 'play', seat, amount: s.play }); }
    else { s.folded = true; ev.push({ t: 'fold', seat }); }
    this.nextTurn(ev);
    return ev;
  }
  showdown(ev) {
    this.state = 'showdown'; this.cur = -1;
    const ds = tcpEval(this.dealer), qual = tcpQualifies(ds);
    ev.push({ t: 'reveal', cards: this.dealer.slice(), ds, qual });
    for (const i of this.order) {
      const s = this.seats[i], ps = tcpEval(s.hole), six = s.six ? evalHand(s.hole.concat(this.dealer)) : 0, sixCat = s.six ? catOf(six) : -1;
      const { out, cmp } = tcpSettle(s, ps, ds, this.ppPays, sixCat, this.sixPays); s.ps = ps;
      ev.push({ t: 'showdown', seat: i, ps, ds, qual, cmp, folded: s.folded, hole: s.hole.slice(), sixCat, sixBest: s.six ? bestFive(s.hole.concat(this.dealer)) : null });
      for (const k of ['six', 'pp', 'ante', 'play', 'bonus']) {
        const stake = k === 'bonus' ? 0 : s[k]; if (!stake && !(k === 'bonus' && out.bonus)) continue; const ret = out[k];
        this.banks[s.pid] += ret;
        ev.push({ t: 'settle', seat: i, bet: k, stake, ret, result: ret > stake + 1e-9 ? 'win' : Math.abs(ret - stake) < 1e-9 ? 'push' : 'lose' });
      }
    }
    this.state = 'betting';
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    const pcats = {}; for (const i of this.order) pcats[i] = this.seats[i].ps.cat;
    ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, pcats, qual });
  }
}

/* ---------- Craps ----------
   One shooter rolls two dice; every bet is settled by the total. Bets stay on the layout between rolls.
   std       Pass/Don't Pass, Come/Don't Come with free odds (3-4-5×, 10× or 100× by table), Place 4-10 (9:5, 7:5, 7:6),
             Field (2 pays double, 12 triple), Big 6/8, hardways (7:1, 9:1), one-roll bets (Any 7 4:1, Any Craps 7:1,
             2 and 12 30:1, 3 and 11 15:1), Fire Bet (4/5/6 different points made: 24, 249, 999 to 1) and Bonus Craps
             (All Small / All Tall 34:1, Make 'Em All 175:1). Pay schedules as posted in Virginia/Pittsburgh craps guides,
             the Venetian (field) and the Ocean (Bonus Craps).
   crapless  Crapless Craps: on the come-out only 7 wins; 2, 3, 11 and 12 become points too. No Don't bets.
             Odds pay 6:1 on 2/12 and 3:1 on 3/11; Place 2/12 pays 11:2 and 3/11 pays 11:4.
   Payouts that are not whole half-dollars are rounded down to the nearest 50¢, as dealers do with odd chip amounts. */
const CRAPS_VARIANTS = { std: { name: 'Craps' }, crapless: { name: 'Crapless Craps' } };
const CRAPS_DEFAULT = { min: 10, max: 2000, variant: 'std', odds: 3 };
const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
const CRAPS_POINTS = { std: [4, 5, 6, 8, 9, 10], crapless: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12] };
// Free odds allowed, as a multiple of the line bet: 3-4-5× (3), or flat 10× / 100×.
const oddsMult = (r, n) => r.odds === 3 ? ({ 4: 3, 10: 3, 5: 4, 9: 4, 6: 5, 8: 5 })[n] || 3 : r.odds;
const PLACE_PAYS = { 4: [9, 5], 10: [9, 5], 5: [7, 5], 9: [7, 5], 6: [7, 6], 8: [7, 6], 2: [11, 2], 12: [11, 2], 3: [11, 4], 11: [11, 4] };
const HARD_PAYS = { 4: 7, 10: 7, 6: 9, 8: 9 };
const PROP_PAYS = { any7: 4, anyc: 7, r2: 30, r3: 15, r11: 15, r12: 30 };
const FIRE_PAYS = { 4: 24, 5: 249, 6: 999 };
const BONUS_PAYS = { small: 34, tall: 34, all: 175 };
const BONUS_NUMS = { small: [2, 3, 4, 5, 6], tall: [8, 9, 10, 11, 12], all: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12] };
const FIRE_MAX = 5, BONUS_MAX = 25;
function crapsName(k) {
  const n = +k.replace(/\D/g, '');
  if (/^p\d/.test(k)) return `Place ${n}`; if (/^h\d/.test(k)) return `Hard ${n}`; if (/^c\d/.test(k)) return `Come ${n}`; if (/^d\d/.test(k)) return `Don’t Come ${n}`;
  if (/^cx\d/.test(k)) return `Odds on Come ${n}`; if (/^dx\d/.test(k)) return `Lay odds on Don’t Come ${n}`;
  return ({ pass: 'Pass Line', dpass: 'Don’t Pass', come: 'Come', dcome: 'Don’t Come', po: 'Pass Line odds', dpo: 'Don’t Pass odds', field: 'Field', big6: 'Big 6', big8: 'Big 8',
    any7: 'Any 7', anyc: 'Any Craps', r2: 'Two', r3: 'Three', r11: 'Eleven', r12: 'Twelve', fire: 'Fire Bet', small: 'All Small', tall: 'All Tall', all: 'Make ’Em All' })[k] || k;
}
// What a win pays per 1 bet (the profit), for the bet as it stands on a given point.
function crapsPays(k, r) {
  const n = +k.replace(/\D/g, '');
  if (k === 'pass' || k === 'dpass' || k === 'come' || k === 'dcome' || /^[cd]\d/.test(k) || k === 'big6' || k === 'big8') return 1;
  if (/^cx\d/.test(k)) return 6 / WAYS[n]; if (/^dx\d/.test(k)) return WAYS[n] / 6;
  if (/^p\d/.test(k)) return PLACE_PAYS[n][0] / PLACE_PAYS[n][1]; if (/^h\d/.test(k)) return HARD_PAYS[n];
  if (PROP_PAYS[k]) return PROP_PAYS[k]; if (BONUS_PAYS[k]) return BONUS_PAYS[k];
  return 0;
}
class Craps {
  constructor(rules) {
    this.r = Object.assign({}, CRAPS_DEFAULT, rules || {}); if (!CRAPS_VARIANTS[this.r.variant]) this.r.variant = 'std'; if (![3, 10, 100].includes(this.r.odds)) this.r.odds = 3;
    this.banks = {}; this.state = 'betting'; this.lay = {}; this.point = null; this.history = [];
    this.made = []; this.fireOpen = true; this.bonusHit = []; this.bonusFresh = true; this.rolls = 0; this.shooterRolls = 0;
  }
  setRules(r) { Object.assign(this.r, r); return true; }
  get crapless() { return this.r.variant === 'crapless'; }
  points() { return CRAPS_POINTS[this.r.variant]; }
  layOf(pid) { return this.lay[pid] || (this.lay[pid] = {}); }
  onTable(pid) { const L = this.lay[pid] || {}; return Object.values(L).reduce((s, v) => s + v, 0); }
  anyBets() { return Object.values(this.lay).some(L => Object.values(L).some(v => v > 0)); }
  // Can `pid` make `key` add up to `total` right now? have = their layout merged with bets waiting for this roll.
  betError(pid, key, total, have, partial) {
    const r = limR(this, pid), P = this.point, n = +key.replace(/\D/g, ''), cl = this.crapless, H = have || this.layOf(pid);
    if (!(total > 0)) return null;
    const need = m => total < m - 1e-9 && !partial ? `${crapsName(key)} needs at least $${m}.` : null, cap = m => total > m + 1e-9 ? `${crapsName(key)}: the limit is $${m.toLocaleString()}.` : null;
    switch (true) {
      case key === 'pass': return P != null ? 'Pass Line bets go down before the come-out roll.' : need(r.min) || cap(r.max);
      case key === 'dpass': return cl ? 'There are no Don’t bets at Crapless Craps.' : P != null ? 'Don’t Pass bets go down before the come-out roll.' : need(r.min) || cap(r.max);
      case key === 'come': return P == null ? 'Come bets are made once a point is set. On the come-out, bet the Pass Line.' : need(r.min) || cap(r.max);
      case key === 'dcome': return cl ? 'There are no Don’t bets at Crapless Craps.' : P == null ? 'Don’t Come bets are made once a point is set.' : need(r.min) || cap(r.max);
      case key === 'po': return P == null || !H.pass ? 'Take odds once a point is set and you have a Pass Line bet.' : cap(halfDown(H.pass * oddsMult(r, P)));
      case key === 'dpo': return P == null || !H.dpass ? 'Lay odds once a point is set and you have a Don’t Pass bet.' : cap(halfDown(H.dpass * oddsMult(r, P) * 6 / WAYS[P]));
      case /^cx\d+$/.test(key): return !H['c' + n] ? `You need a Come bet on the ${n} first.` : cap(halfDown(H['c' + n] * oddsMult(r, n)));
      case /^dx\d+$/.test(key): return !H['d' + n] ? `You need a Don’t Come bet on the ${n} first.` : cap(halfDown(H['d' + n] * oddsMult(r, n) * 6 / WAYS[n]));
      case /^p\d+$/.test(key): return !this.points().includes(n) ? 'There is no Place bet on that number.' : need(r.min) || cap(r.max);
      case /^h\d+$/.test(key): return !HARD_PAYS[n] ? 'Unknown bet.' : need(1) || cap(Math.round(sideRef(r) / 4));
      case key === 'field' || key === 'big6' || key === 'big8': return need(r.min) || cap(r.max);
      case !!PROP_PAYS[key]: return need(1) || cap(Math.round(sideRef(r) / 10));
      case key === 'fire': return cl ? 'The Fire Bet isn’t offered at Crapless Craps.' : !this.fireOpen ? 'The Fire Bet goes down before a new shooter’s first roll.' : cap(FIRE_MAX);
      case !!BONUS_PAYS[key]: return !this.bonusFresh || P != null ? 'Bonus Craps bets go down on a come-out roll, after a 7.' : cap(BONUS_MAX);
    }
    return 'Unknown bet.';
  }
  // Bets that can be taken back between rolls (never a contract bet: a Pass or Come bet with its point set).
  removable(key) { return ['po', 'dpo', 'big6', 'big8', 'dpass'].includes(key) || /^(p|h|cx|dx|d)\d+$/.test(key) || (key === 'pass' && this.point == null); }
  takeDown(pid, key, amt) {
    const L = this.layOf(pid); if (!L[key] || !this.removable(key)) return 0;
    if (key === 'dpass' && L.dpo) { amt = L[key]; } // the odds come down with it
    const a = Math.min(amt > 0 ? amt : L[key], L[key]); L[key] = halfDown(L[key] - a); if (!(L[key] > 0)) delete L[key];
    let back = a; if (key === 'dpass' && !L.dpass && L.dpo) { back += L.dpo; delete L.dpo; }
    if (key === 'pass' && !L.pass && L.po) { back += L.po; delete L.po; }
    if (/^d\d+$/.test(key) && !L[key] && L['dx' + key.slice(1)]) { back += L['dx' + key.slice(1)]; delete L['dx' + key.slice(1)]; }
    if (!Object.keys(L).length) delete this.lay[pid];
    return back;
  }
  // A player leaving: everything that can come down comes back; contract bets, Fire and Bonus bets stay with the house.
  leave(pid) { const L = this.lay[pid] || {}; let back = 0; for (const k of Object.keys(L)) if (this.removable(k)) back += this.takeDown(pid, k); delete this.lay[pid]; return halfDown(back); }
  validate(bets) {
    const per = {};
    for (const b of bets) { if (!b) continue; const H = Object.assign({}, this.layOf(b.pid));
      for (const k in b.spots) { const a = b.spots[k]; if (!a) continue; const tot = halfDown((H[k] || 0) + a), e = this.betError(b.pid, k, tot, H); if (e) return e; H[k] = tot; per[b.pid] = (per[b.pid] || 0) + a; } }
    if (!Object.keys(per).length && !this.anyBets()) return 'Place a bet first.';
    for (const p in per) if (per[p] > (this.banks[p] || 0) + 1e-9) return 'Not enough chips for those bets.';
    return null;
  }
  // One roll. bets[seat] = {pid, spots} for chips put down since the last roll; seatOf maps players to seats for events.
  start(bets, forced, seatOf) {
    const err = this.validate(bets); if (err) throw new Error(err);
    seatOf = seatOf || {}; for (let i = 0; i < bets.length; i++) if (bets[i]) seatOf[bets[i].pid] = i;
    this.bankStart = Object.assign({}, this.banks); this.wageredBy = {}; this.wagered = 0;
    for (const b of bets) { if (!b) continue; const L = this.layOf(b.pid);
      for (const k in b.spots) { const a = b.spots[k]; if (!a) continue; this.banks[b.pid] -= a; L[k] = halfDown((L[k] || 0) + a); this.wageredBy[b.pid] = (this.wageredBy[b.pid] || 0) + a; this.wagered += a; } }
    const d = forced ? forced.slice(0, 2) : [rint(6) + 1, rint(6) + 1], t = d[0] + d[1], hard = d[0] === d[1], P = this.point, cl = this.crapless;
    this.rolls++; this.shooterRolls++; this.fireOpen = false;
    const ev = [{ t: 'roll', dice: d, total: t, point: P, hard }];
    const pay = (pid, k, profit, stays, result) => {
      const L = this.layOf(pid), stake = L[k] || 0, win = halfDown(profit);
      const ret = result === 'win' ? (stays ? win : stake + win) : result === 'push' ? (stays ? 0 : stake) : 0;
      this.banks[pid] += ret; if (!stays || result === 'lose') delete L[k];
      ev.push({ t: 'settle', pid, seat: seatOf[pid], key: k, stake, ret, result, stays: !!stays && result !== 'lose' });
    };
    const moves = [];
    for (const pid of Object.keys(this.lay)) {
      const L = this.lay[pid];
      for (const k of Object.keys(L)) {
        const a = L[k]; if (!a) continue; const n = +k.replace(/\D/g, '');
        // one-roll bets
        if (k === 'field') { pay(pid, k, [2, 3, 4, 9, 10, 11, 12].includes(t) ? a * (t === 2 ? 2 : t === 12 ? 3 : 1) : 0, false, [2, 3, 4, 9, 10, 11, 12].includes(t) ? 'win' : 'lose'); continue; }
        if (PROP_PAYS[k]) { const w = k === 'any7' ? t === 7 : k === 'anyc' ? [2, 3, 12].includes(t) : t === n; pay(pid, k, w ? a * PROP_PAYS[k] : 0, false, w ? 'win' : 'lose'); continue; }
        if (k === 'big6' || k === 'big8') { if (t === n) pay(pid, k, a, true, 'win'); else if (t === 7) pay(pid, k, 0, false, 'lose'); continue; }
        if (/^h\d+$/.test(k)) { if (P == null) continue; if (t === n && hard) pay(pid, k, a * HARD_PAYS[n], true, 'win'); else if (t === 7 || t === n) pay(pid, k, 0, false, 'lose'); continue; }
        if (/^p\d+$/.test(k)) { if (P == null) continue; if (t === n) pay(pid, k, a * PLACE_PAYS[n][0] / PLACE_PAYS[n][1], true, 'win'); else if (t === 7) pay(pid, k, 0, false, 'lose'); continue; }
        // line bets
        if (k === 'pass') {
          if (P == null) { const w = cl ? t === 7 : t === 7 || t === 11, l = !cl && [2, 3, 12].includes(t); if (w) pay(pid, k, a, true, 'win'); else if (l) pay(pid, k, 0, false, 'lose'); }
          else if (t === P) pay(pid, k, a, true, 'win'); else if (t === 7) pay(pid, k, 0, false, 'lose');
          continue;
        }
        if (k === 'po') { if (P == null) { pay(pid, k, 0, false, 'push'); continue; } if (t === P) pay(pid, k, a * 6 / WAYS[P], false, 'win'); else if (t === 7) pay(pid, k, 0, false, 'lose'); continue; }
        if (k === 'dpass') {
          if (P == null) { if (t === 2 || t === 3) pay(pid, k, a, true, 'win'); else if (t === 12) pay(pid, k, 0, true, 'push'); else if (t === 7 || t === 11) pay(pid, k, 0, false, 'lose'); }
          else if (t === 7) pay(pid, k, a, true, 'win'); else if (t === P) pay(pid, k, 0, false, 'lose');
          continue;
        }
        if (k === 'dpo') { if (P == null) { pay(pid, k, 0, false, 'push'); continue; } if (t === 7) pay(pid, k, a * WAYS[P] / 6, false, 'win'); else if (t === P) pay(pid, k, 0, false, 'lose'); continue; }
        if (k === 'come' || k === 'dcome') { moves.push([pid, k, a]); continue; } // settled after the numbers they might move to
        if (/^c\d+$/.test(k)) { if (t === n) pay(pid, k, a, false, 'win'); else if (t === 7) pay(pid, k, 0, false, 'lose'); continue; }
        if (/^cx\d+$/.test(k)) { // come odds are off on the come-out roll: returned if the come bet is decided then
          if (t === n) pay(pid, k, P == null ? 0 : a * 6 / WAYS[n], false, P == null ? 'push' : 'win');
          else if (t === 7) pay(pid, k, 0, false, P == null ? 'push' : 'lose');
          continue;
        }
        if (/^d\d+$/.test(k)) { if (t === 7) pay(pid, k, a, false, 'win'); else if (t === n) pay(pid, k, 0, false, 'lose'); continue; }
        if (/^dx\d+$/.test(k)) { if (t === 7) pay(pid, k, a * WAYS[n] / 6, false, 'win'); else if (t === n) pay(pid, k, 0, false, 'lose'); continue; }
      }
    }
    // Come and Don't Come bets made for this roll: win, lose, or travel to the number
    for (const [pid, k, a] of moves) {
      const L = this.layOf(pid);
      if (k === 'come') {
        if (cl ? t === 7 : t === 7 || t === 11) pay(pid, k, a, false, 'win');
        else if (!cl && [2, 3, 12].includes(t)) pay(pid, k, 0, false, 'lose');
        else { delete L.come; L['c' + t] = halfDown((L['c' + t] || 0) + a); ev.push({ t: 'move', pid, seat: seatOf[pid], from: 'come', to: 'c' + t, amount: a }); }
      } else {
        if (t === 2 || t === 3) pay(pid, k, a, false, 'win'); else if (t === 12) pay(pid, k, 0, false, 'push');
        else if (t === 7 || t === 11) pay(pid, k, 0, false, 'lose');
        else { delete L.dcome; L['d' + t] = halfDown((L['d' + t] || 0) + a); ev.push({ t: 'move', pid, seat: seatOf[pid], from: 'dcome', to: 'd' + t, amount: a }); }
      }
    }
    // Bonus Craps: every number counts until a 7
    if (t === 7) {
      for (const pid of Object.keys(this.lay)) for (const k of ['small', 'tall', 'all']) if (this.lay[pid][k]) pay(pid, k, 0, false, 'lose');
      this.bonusHit = []; this.bonusFresh = true;
    } else {
      if (!this.bonusHit.includes(t)) this.bonusHit.push(t);
      this.bonusFresh = false;
      for (const k of ['small', 'tall', 'all']) if (BONUS_NUMS[k].every(x => this.bonusHit.includes(x)))
        for (const pid of Object.keys(this.lay)) if (this.lay[pid][k]) pay(pid, k, this.lay[pid][k] * BONUS_PAYS[k], false, 'win');
    }
    // the point
    let sevenOut = false;
    if (P == null) { if (this.points().includes(t) && !(t === 7)) { this.point = t; ev.push({ t: 'point', point: t }); } }
    else if (t === P) { if (!this.made.includes(t)) this.made.push(t); this.point = null; ev.push({ t: 'point', point: null, made: t, made_n: this.made.length }); }
    else if (t === 7) { this.point = null; sevenOut = true; ev.push({ t: 'point', point: null, sevenOut: true }); }
    if (sevenOut) this.endShooter(ev, pay);
    this.history.push({ d, t, p: P, so: sevenOut }); if (this.history.length > 120) this.history.shift();
    for (const pid of Object.keys(this.lay)) if (!Object.keys(this.lay[pid]).length) delete this.lay[pid];
    const nets = {}; for (const p in this.banks) if (p in this.bankStart) nets[p] = this.banks[p] - this.bankStart[p];
    ev.push({ t: 'end', nets, wageredBy: this.wageredBy, wagered: this.wagered, total: t, point: this.point, sevenOut, made: this.made.slice() });
    this.state = 'betting';
    return ev;
  }
  // The shooter's turn ends (seven-out, or the shooter left): Fire Bets are settled and the next shooter starts fresh.
  endShooter(ev, pay) {
    const n = this.made.length, rolls = this.shooterRolls;
    if (!pay) { // called from outside a roll: settle straight into the banks
      pay = (pid, k, profit, stays, result) => { const L = this.layOf(pid), stake = L[k] || 0, ret = result === 'win' ? stake + halfDown(profit) : 0; this.banks[pid] = (this.banks[pid] || 0) + ret; delete L[k]; ev.push({ t: 'settle', pid, key: k, stake, ret, result }); };
    }
    for (const pid of Object.keys(this.lay)) if (this.lay[pid].fire) { const p = FIRE_PAYS[Math.min(n, 6)]; pay(pid, 'fire', p ? this.lay[pid].fire * p : 0, false, p ? 'win' : 'lose'); }
    ev.push({ t: 'shooterDone', made: this.made.slice(), rolls });
    this.made = []; this.fireOpen = true; this.shooterRolls = 0;
  }
}
// Exact odds. Line bets by first-step analysis; Fire and Bonus by solving the dice as a Markov chain.
function crapsEdges(r) {
  const P = t => WAYS[t] / 36, cl = r.variant === 'crapless', pts = CRAPS_POINTS[r.variant], e = {};
  const win = n => WAYS[n] / (WAYS[n] + 6); // point n made before a 7
  let pass = cl ? P(7) : P(7) + P(11); if (!cl) pass -= P(2) + P(3) + P(12);
  for (const n of pts) pass += P(n) * (2 * win(n) - 1);
  e.pass = -pass * 100;
  if (!cl) { let dp = P(2) + P(3) - P(7) - P(11); for (const n of pts) dp += P(n) * (1 - 2 * win(n)); e.dpass = -dp * 100; e.dpassResolved = -dp * 100 / (1 - P(12)); }
  for (const n of pts) { const [a, b] = PLACE_PAYS[n], w = win(n); e['p' + n] = -(w * a / b - (1 - w)) * 100; }
  e.field = -((P(2) * 2 + P(12) * 3 + P(3) + P(4) + P(9) + P(10) + P(11)) - (P(5) + P(6) + P(7) + P(8))) * 100;
  e.big6 = e.big8 = -(win(6) - (1 - win(6))) * 100;
  for (const n of [4, 6, 8, 10]) { const ph = 1 / 36, pe = P(n) - ph, pw = ph / (ph + pe + P(7)); e['h' + n] = -(pw * HARD_PAYS[n] - (1 - pw)) * 100; }
  e.any7 = -(P(7) * 4 - (1 - P(7))) * 100; const pc = P(2) + P(3) + P(12); e.anyc = -(pc * 7 - (1 - pc)) * 100;
  e.r2 = -(P(2) * 30 - (1 - P(2))) * 100; e.r12 = e.r2; e.r3 = -(P(3) * 15 - (1 - P(3))) * 100; e.r11 = e.r3;
  // Bonus Craps: probability that every number in a set rolls before a 7 (inclusion-exclusion over which numbers are missed)
  const bonus = nums => { let s = 0; const m = nums.length; for (let mask = 0; mask < 1 << m; mask++) { let w = 6, bits = 0; for (let i = 0; i < m; i++) if (mask >> i & 1) { w += WAYS[nums[i]]; bits++; } s += (bits % 2 ? -1 : 1) * 6 / w; } return s; };
  // ^ P(all of nums before 7) = sum over subsets S of (-1)^|S| * P(7 comes before every number in S) = sum (-1)^|S| 6/(6+ways(S))
  for (const k of ['small', 'tall', 'all']) { const p = bonus(BONUS_NUMS[k]); e[k] = -(p * BONUS_PAYS[k] - (1 - p)) * 100; e[k + 'P'] = p; }
  if (!cl) { // Fire Bet: count different points made before a seven-out
    const memo = new Map();
    const dist = made => { // made = bitmask of points made; returns distribution of the final count of made points
      if (memo.has(made)) return memo.get(made);
      // from a come-out roll: 7/11/2/3/12 keep us on the come-out (no change); a point n is set then made with win(n)
      const out = Array(7).fill(0); let stay = 0;
      for (let t = 2; t <= 12; t++) if (!pts.includes(t)) stay += P(t);
      const cnt = m => { let c = 0; for (let i = 0; i < 6; i++) if (m >> i & 1) c++; return c; };
      for (let i = 0; i < 6; i++) { const n = pts[i], pn = P(n) / (1 - stay);
        out[cnt(made)] += pn * (1 - win(n)); // seven-out
        const nm = made | (1 << i); if (nm === made) { /* repeat point: same state */ } else { const sub = dist(nm); for (let c = 0; c < 7; c++) out[c] += pn * win(n) * sub[c]; } }
      // repeated points loop back to the same state: solve x = a + q x
      let q = 0; for (let i = 0; i < 6; i++) if (made >> i & 1) q += P(pts[i]) / (1 - stay) * win(pts[i]);
      for (let c = 0; c < 7; c++) out[c] /= (1 - q);
      memo.set(made, out); return out;
    };
    const D = dist(0); let ev = -1; for (const c of [4, 5, 6]) ev += D[c] * (FIRE_PAYS[c] + 1);
    e.fire = -ev * 100; e.fireDist = D;
  }
  for (const n of pts) { e['cx' + n] = 0; e['dx' + n] = 0; } e.po = 0; e.dpo = 0; e.come = e.pass; if (!cl) e.dcome = e.dpass;
  return e;
}

/* ---------- Slot machines (1.16) ----------
   Three hold-and-spin video slots: 5 reels × 3 rows, 243 ways (matching symbols on adjacent reels from the left, any
   row). Fire orbs carry cash values (multiples of the total bet) or a jackpot; six or more start Hold & Spin: the orbs
   lock, every empty spot spins on its own, three respins that reset whenever a new orb lands, and a full screen wins the
   Grand. Three scatters start free games. Mini and Minor are fixed; Major and Grand are progressive meters (multiples
   of the bet, shared online), grown by a small part of every spin.
   The machines are tuned to pay back 95% (SLOT_RTP), checked by test/slots.js: the line wins are worked out exactly
   from the reel strips, the features by simulation. Most of the return sits in the features, so they come often. */
const SLOT_BETS = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1e6, 2e6, 2.5e6, 5e6, 1e7, 2.5e7, 5e7, 1e8, 2.5e8, 5e8, 1e9]; // each stage plays its own part of the ladder (PROG.slotBands)
const SLOT_RTP = 0.95;
const SLOT_FIXED = { mini: 10, minor: 30 };
const SLOT_SEED = { major: 250, grand: 2000 };
const SLOT_GROW = { major: 0.004, grand: 0.003 }; // added to each meter per spin, in multiples of the bet
const SLOT_JPS = ['grand', 'major', 'minor', 'mini'];
const sm2 = n => Math.round(n * 100) / 100;
const slr = n => rint(n);
function slPick(tab) { // tab: [[value, weight], ...] with integer weights
  let tot = tab._t; if (!tot) { tot = 0; for (const e of tab) tot += e[1]; tab._t = tot; }
  let x = slr(tot); for (const e of tab) { x -= e[1]; if (x < 0) return e[0]; } return tab[tab.length - 1][0];
}
// Reel strips are built once from a recipe with a fixed seed (the same strips on every computer).
function slStrip(recipe, seed, gap = 3) {
  let s = seed >>> 0 || 1; const rnd = n => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
  for (let tries = 0; tries < 500; tries++) {
    const blocks = [];
    for (const [sym, n, stack] of recipe) for (let i = 0; i < n; i++) blocks.push(Array(stack || 1).fill(sym));
    for (let i = blocks.length - 1; i > 0; i--) { const j = rnd(i + 1); [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; }
    const st = [].concat(...blocks), L = st.length; let ok = true;
    for (let i = 0; i < L && ok; i++) { // never two scatters (or two blocks of one premium) in one window
      if (st[i] !== 'S') continue; for (let d = 1; d < gap; d++) if (st[(i + d) % L] === 'S') ok = false;
    }
    if (ok) return st;
  }
  throw new Error('slot strip');
}
const SL_LOW = ['A', 'K', 'Q', 'J', 'T', 'N'];
function slRecipe(reel, o) { // o: counts for this machine/mode; reel 0..4
  const r = [];
  for (const [sym, n, st] of o.prem) r.push([sym, n[reel], st]);
  for (let i = 0; i < SL_LOW.length; i++) r.push([SL_LOW[i], o.low[i][reel], o.lowStack || 1]);
  if (o.wild[reel]) r.push(['W', o.wild[reel], o.wildStack || 1]);
  if (o.scat[reel]) r.push(['S', o.scat[reel], 1]);
  r.push(['O', o.orb[reel], 1]);
  if (o.orb2 && o.orb2[reel]) r.push(['O', o.orb2[reel], 2]);
  return r;
}
// Orb values (multiples of the total bet) and how often each lands; jackpots are orbs too.
const SL_VALUES = [[0.5, 300], [1, 380], [1.5, 230], [2, 210], [2.5, 130], [3, 120], [4, 85], [5, 70], [7.5, 38], [10, 24], [15, 12], [25, 6]];
const SLOT_MACHINES = {
  dragon: {
    name: 'Jade Dragon Link', short: 'Jade Dragon', fg: 6, fgName: 'Dragon Free Games',
    blurb: 'Six fireballs start Hold & Spin. Fill the screen for the Grand. Three gongs: free games with stacked dragon wilds.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [4, 0, 4, 0, 4], orb: [8, 8, 8, 8, 8] },
    free: { prem: [['P1', [3, 3, 3, 3, 3], 3], ['P2', [3, 3, 3, 3, 3], 3], ['P3', [4, 4, 4, 4, 4], 2], ['P4', [4, 4, 4, 4, 4], 2]], low: [[4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4]], wild: [0, 5, 5, 5, 0], wildStack: 3, scat: [4, 0, 4, 0, 4], orb: [15, 15, 15, 15, 15] },
    hs: { respins: 3, q: 0.05, qEnd: 0.7, jp: [['mini', 26], ['minor', 6], ['major', 0.22]] },
    scale: 1, vscale: 1.245, seed: 101,
  },
  fire: {
    name: 'Firecracker Festival', short: 'Firecracker', fg: 8, fgName: 'Festival Free Games', pots: true,
    blurb: 'Any firecracker can burst its pot into Hold & Spin with a power-up, and a golden firecracker opens the Fortune Burst.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [4, 0, 4, 0, 4], orb: [7, 7, 7, 7, 7] },
    free: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4], [4, 4, 4, 4, 4]], wild: [0, 7, 7, 7, 0], scat: [4, 0, 4, 0, 4], orb: [11, 11, 11, 11, 11] },
    hs: { respins: 3, q: 0.05, qEnd: 0.7, jp: [['mini', 26], ['minor', 6], ['major', 0.22]], gold: 0.012 },
    pot: { pop: 0.0022, join: 0.4 }, burst: { respins: 3, q: 0.12, start: 3, mult: 1.5 },
    scale: 0.9, vscale: 0.826, seed: 202,
  },
  // Turbo Strikers (2.3): any boost orb can go supersonic, or three KICKOFFs land, and a whole match plays itself for the bonus (nothing
  // to press, no leagues: the same chances for everyone, every time). Every goal pays, and each one is worth more than the last: your 1st
  // goal pays ×1, your 2nd ×2, your 3rd ×3 and so on. A golden ball always goes in and pays 3, 5 or 10 times as much. A win doubles the
  // lot, a golden goal in overtime adds a jackpot trophy. All of it is decided here; the page plays it back in 3D (src/strikers3d.js).
  goal: {
    name: 'Turbo Strikers', short: 'Turbo Strikers', fg: 0, fgName: 'The Match', match: true,
    blurb: 'Rocket cars, one ball. Every goal pays more than the last, golden balls pay up to 10 times as much, and a win doubles it all.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [5, 0, 5, 0, 5], orb: [4, 4, 4, 4, 4] },
    free: null,
    open: 0.0062, // a boost orb goes supersonic and starts the match: how often
    smash: 0.036, smashN: [[1, 76], [2, 18], [3, 6]], // cars crash through one, two or all three middle reels and leave them wild
    result: [['win', 60], ['tie', 28], ['loss', 12]], golden: 0.66, // how matches end, and how often you score the golden goal
    score: { // [you, them] at the end of normal time
      win: [[[2, 0], 18], [[2, 1], 28], [[3, 0], 10], [[3, 1], 16], [[3, 2], 12], [[4, 1], 6], [[4, 2], 4], [[4, 3], 2], [[5, 2], 2], [[5, 3], 1], [[6, 2], 1]],
      tie: [[[1, 1], 40], [[2, 2], 40], [[3, 3], 15], [[4, 4], 5]],
      loss: [[[1, 2], 50], [[2, 3], 36], [[3, 4], 14]],
    },
    rush: 12, rushN: [[4, 22], [5, 34], [6, 26], [7, 12], [8, 6]], // of every 1,000 matches, how many are a Golden Match (every ball is golden), and how many you score in it
    shot: [[1, 34], [1.5, 28], [2, 20], [3, 11], [5, 5], [10, 2]], save: 1.6, wreck: 1.6, wreckP: 0.16, floor: 16, mscale: 0.64, // prizes, × the bet
    gold: 140, goldX: [[3, 52], [5, 32], [10, 14], [25, 2]], // of every 1,000 goals of yours, how many come from a golden ball, and what it multiplies by
    jp: [['mini', 700], ['minor', 220], ['major', 22], ['grand', 2.2]],
    scale: 0.485, seed: 303,
  },
  // Powder Peak Tycoon (2.1): no Hold & Spin. Blueprints build three ski resort buildings. How finished a building looks is only for
  // show: any blueprint can finish it, and that starts the trip up the mountain with that building at three stars. Three trail maps
  // start it too. The snowcat ploughs wilds across one, two or all three rows. 2.3: the trip drives itself, every night festival doubles
  // the prizes, and the summit multiplies the whole trip and opens a jackpot.
  peak: {
    name: 'Powder Peak Tycoon', short: 'Powder Peak', fg: 0, fgName: 'Mountain Trip', trail: true,
    blurb: 'Blueprints build your ski resort. Your snowcat climbs the mountain by itself, collecting as it goes, and the summit multiplies it all.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [5, 0, 5, 0, 5], orb: [3, 3, 3, 3, 3] },
    free: null,
    open: 0.0066, // a blueprint finishes its building: how often
    stars: [[1, 42], [2, 35], [3, 23]], // what every other building has on the trip
    plow: 0.023, plowN: [[1, 965], [2, 32], [3, 3]], // the snowcat clears a row (or two, or all three): how often
    rolls: 5, back: 3, tscale: 0.7,
    // the trail, bottom to top: $ cash, L lift, H hot spring, C chalet, F night festival (prizes double), A avalanche, P the peak
    path: '$L$H$C$F$LAC$H$FALC$FHAC$P',
    cash: [[1, 40], [1.5, 30], [2, 18], [4, 9], [10, 3]], // × (1 + height), so the prizes grow as you climb
    golden: 10, goldX: 10, // of every 1,000 trips, how many are a Golden Trip (prizes start at ×10)
    chalet: [2, 4, 8], gold: [[2, 50], [3, 30], [5, 15], [10, 5]], spring: [1, 1, 2],
    top: [[2, 58], [3, 27], [5, 10], [10, 4], [25, 1]], // the summit pays the whole trip this many times over
    jp: [['mini', 1500], ['minor', 420], ['major', 34], ['grand', 3]],
    scale: 0.44, seed: 404,
  },
  // Big Bad Blowdown (2.4): the three little pigs, built like the house-building slots Danny likes. 6 hard hats start 6 building spins:
  // every hat that lands puts a straw house frame on its spot, the next one there makes it brick, the third a mansion (a hat on a finished
  // mansion upgrades another house). 3 hats in one spin give an extra spin. Then the wolf blows every house open for its prize.
  // 3 saws spin the wheel: a jackpot, or building spins with a head start (Ripsaw, Big Hat, Mansion Row). A golden saw opens the
  // golden wheel, whose features play on six rows.
  blow: {
    name: 'Big Bad Blowdown', short: 'Blowdown', fg: 6, fgName: 'Building Spins', build: true,
    blurb: 'Hard hats build houses: straw, then brick, then a mansion. The wolf huffs, puffs and blows them open for prizes and jackpots.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [2, 2, 3, 2, 2], orb: [9, 9, 10, 9, 9] },
    free: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [0, 0, 0, 0, 0], orb: [4, 4, 4, 4, 4] },
    goldS: 14, // of every 1,000 saws, how many are golden
    wheel: [['twister', 330], ['hammer', 330], ['mansion', 60], ['mini', 195], ['minor', 65], ['up', 18], ['major', 8], ['grand', 1]],
    gwheel: [['twister', 380], ['hammer', 330], ['mansion', 200], ['minor', 60], ['major', 25], ['grand', 5]],
    big: [['2x2', 40], ['2x2+2x2', 28], ['3x3', 24], ['3x5', 8]], // the big hat ('hammer' in the code; 'twister' is the ripsaw): what it covers
    house: [null, // what the houses hold (× the bet), or a jackpot
      [[0.5, 52], [1, 30], [1.5, 12], [2, 6]],
      [[2, 430], [2.5, 220], [3, 155], [4, 95], [5, 55], [8, 25], ['mini', 14], ['mini2', 4], ['minor', 2]],
      [[10, 480], [12, 195], [15, 130], [20, 72], [25, 40], [30, 21], [50, 13], [100, 5], [250, 1], ['mini', 30], ['mini2', 9], ['minor', 8], ['major', 1], ['grand', 0.1]]],
    orbM: [2, 2, 2, 2, 2], // hard hats are rarer when every one of them builds a mansion
    over: 10, wayK: 0.12, // a hat with nothing left to build pays this; what a way pays on the six-row screen
    hscale: 1, scale: 0.735, seed: 505,
  },
  // Black Gold Gusher (2.6): three royalty checks and the boss writes you one on the spot; three derricks and the crew drills the field. Every
  // well pumps its barrels and may blow into a gusher worth 2 to 25 times as much, some strike a jackpot, and once in a while it's a boom town
  // where everything counts five times. All decided here; it plays by itself.
  oil: {
    name: 'Black Gold Gusher', short: 'Black Gold', fg: 0, fgName: 'Big Strike', field: true,
    blurb: 'Three checks and the boss pays you royalties. Three derricks and the crew drills the field: every well pays, and any of them can blow.',
    pays: { P1: [0, 0, 0.5, 1.5, 4], P2: [0, 0, 0.4, 1.2, 3], P3: [0, 0, 0.3, 0.8, 2], P4: [0, 0, 0.25, 0.6, 1.5], A: [0, 0, 0.12, 0.3, 0.8], K: [0, 0, 0.12, 0.3, 0.8], Q: [0, 0, 0.1, 0.25, 0.6], J: [0, 0, 0.1, 0.25, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [3, 3, 3, 3, 3], 2], ['P2', [3, 3, 3, 3, 3], 2], ['P3', [4, 4, 4, 4, 4], 1], ['P4', [4, 4, 4, 4, 4], 1]], low: [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]], wild: [0, 7, 7, 7, 0], scat: [2, 2, 3, 2, 2], orb: [2, 2, 2, 2, 2] },
    check: { 3: [[6, 240], [8, 220], [10, 200], [12, 150], [16, 90], [20, 60], [30, 30], [50, 10]], 4: [[20, 300], [25, 300], [30, 200], [50, 130], [75, 70]], 5: [[75, 500], [100, 350], [200, 150]] }, checkX: [[1, 560], [2, 230], [3, 125], [5, 62], [10, 23]],
    crew: [[0, 480], [1, 330], [2, 150], [3, 40]], pumps: [[2, 180], [3, 260], [4, 230], [5, 170], [6, 100], [7, 60]], barrel: [[0.5, 300], [0.6, 260], [0.8, 180], [1, 140], [1.5, 80], [2.5, 40]], gush: [[1, 660], [2, 160], [3, 100], [5, 55], [10, 20], [25, 5]], jpP: 88, jps: [['mini', 1560], ['minor', 380], ['major', 45], ['grand', 6]], boom: 12, boomX: 5, // of every 1,000 wells, of every 1,000 fields
    scale: 0.5, seed: 707,
  },
  // Thunder Plains (2.6): four rows, 1,024 ways. Any spin can start a STAMPEDE: the screen grows to six rows and the herd leaves bison all
  // over it. Three thunder coins start free games where every wild is worth 2 or 3 and they multiply each other (up to ×27), and the herd
  // comes back. Lightning can strike a jackpot in either one. Nothing to press, the same chances on every spin.
  plains: {
    name: 'Thunder Plains', short: 'Thunder Plains', fg: 8, fgName: 'Thunder Spins', herd: true, rows: 4, gap: 7,
    blurb: '1,024 ways. A stampede can break out on any spin and grow the reels to six rows. Three coins start free games with multiplying wilds.',
    pays: { P1: [0, 0, 0.5, 1.6, 5], P2: [0, 0, 0.36, 1.1, 2.8], P3: [0, 0, 0.3, 0.9, 2.2], P4: [0, 0, 0.26, 0.7, 1.7], A: [0, 0, 0.13, 0.32, 0.8], K: [0, 0, 0.13, 0.32, 0.8], Q: [0, 0, 0.1, 0.26, 0.6], J: [0, 0, 0.1, 0.26, 0.6], T: [0, 0, 0.08, 0.2, 0.5], N: [0, 0, 0.08, 0.2, 0.5] },
    base: { prem: [['P1', [2, 2, 2, 2, 2], 3], ['P2', [4, 4, 4, 4, 4], 1], ['P3', [5, 5, 5, 5, 5], 1], ['P4', [5, 5, 5, 5, 5], 1]], lowStack: 2, low: [[3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3]], wild: [0, 5, 5, 5, 0], scat: [2, 1, 2, 1, 2], orb: [0, 0, 0, 0, 0] },
    free: { prem: [['P1', [2, 2, 2, 2, 2], 4], ['P2', [4, 4, 4, 4, 4], 1], ['P3', [5, 5, 5, 5, 5], 1], ['P4', [5, 5, 5, 5, 5], 1]], lowStack: 2, low: [[3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3], [3, 3, 3, 3, 3]], wild: [0, 6, 6, 6, 0], scat: [2, 2, 2, 2, 2], orb: [0, 0, 0, 0, 0] },
    stamp: 105, stampFree: 90, // of every 10,000 spins, how many start a stampede; of every 1,000 free games
    size: [[7, 300], [8, 260], [9, 190], [10, 120], [12, 80], [14, 36], [17, 12], [21, 2]], sizeFree: [[5, 400], [6, 300], [8, 200], [11, 80], [15, 20]], // how many bison the herd leaves
    wildMult: [[2, 65], [3, 35]], games: { 3: 8, 4: 12, 5: 20 }, more: { 2: 3, 3: 8, 4: 12, 5: 20 },
    strike: [['mini', 190], ['minor', 46], ['major', 6], ['grand', 0.75]], strikeS: 150, strikeF: 22, // of every 1,000 stampedes, of every 1,000 free games
    wayK: 0.0937, fscale: 0.3165, floor: [6, 10], scale: 0.24, seed: 606,
  },
};
function slotReels(M) { // build (and keep) the reel strips and per-reel stats
  if (M._r) return M._r;
  const mk = (o, k) => [0, 1, 2, 3, 4].map(i => slStrip(slRecipe(i, o), M.seed * 31 + k * 7 + i, M.gap));
  M._r = { base: mk(M.base, 1), free: M.free ? mk(M.free, 2) : null }; if (M.orbM) M._r.mans = mk(Object.assign({}, M.free, { orb: M.orbM }), 3); return M._r;
}
const SL_PAYING = ['P1', 'P2', 'P3', 'P4', 'A', 'K', 'Q', 'J', 'T', 'N'];
function slOrb(M, B, jpTab) { // a new orb: a cash value or a jackpot
  const t = M._otab || (M._otab = SL_VALUES.map(([v, w]) => [{ v }, w * 10]).concat((jpTab || M.hs.jp).map(([j, w]) => [{ j }, Math.round(w * 10 * 10)])));
  const o = Object.assign({}, slPick(t)); if (o.v) o.v = o.v * (M.vscale || 1);
  if (M.pots) o.col = 'rgb'[slr(3)];
  return o;
}
// The 243-ways line wins on a grid (cells: reel * rows + row). mults: optional per-cell multipliers (Overtime wilds).
function slotWays(M, grid, rows, mults) {
  const wins = []; let total = 0;
  for (const s of SL_PAYING) {
    let ways = 1, n = 0; const cells = [];
    for (let r = 0; r < 5; r++) {
      let c = 0; const here = [];
      for (let y = 0; y < rows; y++) { const k = r * rows + y, g = grid[k]; if (g === s || g === 'W') { c += mults && mults[k] ? mults[k] : 1; here.push(k); } }
      if (!c) break; ways *= c; n++; cells.push(...here);
    }
    const p = n >= 3 ? M.pays[s][n - 1] * M.scale : 0;
    if (p > 0) { const w = p * ways; total += w; wins.push({ s, n, ways, mult: w, cells }); }
  }
  return { wins, mult: total };
}
// ---- Powder Peak Tycoon ----
const PEAK_B = 'LHC'; // the resort's buildings: chairlift, hot springs, chalet
// The trip up the mountain, decided in full: every roll, what happens on each space, and what the Grand Lodge gives at the top.
// stars: [chairlift, hot springs, chalet], 1 to 3 each. Prizes are multiples of the bet.
function peakTrail(M, stars, ctx, opening) { // opening: the buildings that were just finished, or null
  const P = M.path, end = P.length, K = M.tscale, r2 = v => Math.round(v * 20) / 20, cash = {};
  for (let i = 0; i < end; i++) if (P[i] === '$') cash[i + 1] = r2(slPick(M.cash) * (1 + i / 12) * K); // what each cash space holds, shown before the first roll
  const pay = r2(M.chalet[stars[2] - 1] * K), T = { stars: stars.slice(), opening: opening && opening.length ? opening : null, cash, chalet: pay, rolls: M.rolls, steps: [], mult: 0, peak: null };
  if (slr(1000) < M.golden) T.gold = M.goldX;
  let at = 0, left = M.rolls, x = T.gold || 1, guard = 0;
  while (left > 0 && at < end && guard++ < 60) {
    left--; const roll = 1 + slr(6), st = { roll, from: at, ev: [] }; at = Math.min(end, at + roll); st.to = at; let go = true;
    while (go) { go = false; const k = P[at - 1];
      if (k === '$') { const v = sm2(cash[at] * x); T.mult += v; st.ev.push({ t: 'cash', at, v }); }
      else if (k === 'L') { const to = Math.min(end, at + stars[0] + 1); st.ev.push({ t: 'lift', at, to }); at = to; go = true; } // a ride up: the space at the top counts too
      else if (k === 'H') { const n = M.spring[stars[1] - 1]; left += n; const v = stars[1] === 2 ? sm2(r2(1.5 * K) * x) : 0; T.mult += v; st.ev.push({ t: 'spring', at, rolls: n, v }); }
      else if (k === 'C') { const v = sm2(pay * x); T.mult += v; st.ev.push({ t: 'chalet', at, v }); }
      else if (k === 'F') { x *= 2; st.ev.push({ t: 'fest', at, x }); }
      else if (k === 'A') { const v = sm2(r2(slPick(M.gold) * K) * x), to = at - M.back; T.mult += v; st.ev.push({ t: 'slide', at, to, v }); at = to; }
      else if (k === 'P') { const j = slPick(M.jp), amt = slJp(j, ctx), up = slPick(M.top), v = sm2(T.mult * (up - 1)); T.sum = T.mult; T.mult = sm2(T.mult + v + amt); T.peak = { j, amt, up, v }; st.ev.push({ t: 'peak', at, j, amt, up, v }); left = 0; }
    }
    st.end = at; st.left = left; st.x = x; T.steps.push(st);
  }
  T.x = x; return T;
}
function slSpinGrid(M, strips, B) {
  const grid = [], orbs = [];
  for (let r = 0; r < 5; r++) { const st = strips[r], p = slr(st.length); for (let y = 0; y < 3; y++) grid.push(st[(p + y) % st.length]); }
  for (let k = 0; k < 15; k++) orbs.push(grid[k] === 'O' ? slOrb(M, B) : null);
  return { grid, orbs };
}
// Hold & Spin. start: orbs by cell (null = empty), rows 3 (or 4 with the blue power-up). Returns the respins in order.
function slotHS(M, B, start, ctx, mods) {
  mods = mods || {}; const rows = mods.row ? 4 : 3, N = 5 * rows, cells = Array(N).fill(null);
  for (let r = 0; r < 5; r++) for (let y = 0; y < 3; y++) { const o = start[r * 3 + y]; if (o) cells[r * rows + y + (mods.row ? 1 : 0)] = Object.assign({}, o); }
  const respins = M.hs.respins + (mods.spin ? 1 : 0), steps = []; let left = respins;
  const boost = o => { if (mods.boost && o.v) { o.boost = [0.5, 1, 1, 2, 2, 3, 5][slr(7)] * (M.vscale || 1); o.v = sm2(o.v + o.boost); } return o; };
  if (mods.boost) for (const o of cells) if (o) boost(o);
  const init = cells.map(c => c ? Object.assign({}, c) : null);
  while (left > 0 && cells.some(c => !c)) {
    left--; const land = [], have = cells.filter(Boolean).length;
    const q = M.hs.q * (1 - (1 - (M.hs.qEnd == null ? 1 : M.hs.qEnd)) * have / N); // the last spots are the hardest to fill
    for (let k = 0; k < N; k++) {
      if (cells[k] || slr(100000) >= q * 100000) continue;
      let o = slOrb(M, B);
      if (M.hs.gold && slr(100000) < M.hs.gold * 100000) o = slotBurst(M, B, ctx);
      cells[k] = boost(o); land.push([k, o]);
    }
    if (land.length) left = respins;
    steps.push({ land, left });
  }
  const full = cells.every(Boolean); let mult = 0; const jps = [];
  for (const o of cells) { if (!o) continue; if (o.v) mult += o.v; else if (o.j) { const a = slJp(o.j, ctx); o.amt = a; mult += a; jps.push(o.j); } else if (o.burst) mult += o.burst.mult; }
  let grandMult = 0; if (full) { grandMult = slJp('grand', ctx); mult += grandMult; jps.push('grand'); }
  return { rows, mods, init, cells, grandMult, steps, full, mult, jps, respins };
}
// The Fortune Burst (Firecracker Festival): a golden firecracker opens a 3 × 3 Hold & Spin with bigger values;
// filling all nine spots adds the Major. Its total becomes the golden firecracker's value.
function slotBurst(M, B, ctx) {
  const P = M.burst, cells = Array(9).fill(null), steps = []; let left = P.respins;
  const orb = () => { const o = slOrb(M, B, [['mini', 30], ['minor', 9]]); if (o.v) o.v = o.v * P.mult; delete o.col; return o; };
  const first = []; for (let i = 0; i < P.start; i++) { let k; do k = slr(9); while (cells[k]); cells[k] = orb(); first.push([k, cells[k]]); }
  while (left > 0 && cells.some(c => !c)) {
    left--; const land = [];
    for (let k = 0; k < 9; k++) if (!cells[k] && slr(1000) < P.q * 1000) { cells[k] = orb(); land.push([k, cells[k]]); }
    if (land.length) left = P.respins; steps.push({ land, left });
  }
  let mult = 0; const jps = [];
  for (const o of cells) { if (!o) continue; if (o.v) mult += o.v; else { const a = slJp(o.j, ctx); o.amt = a; mult += a; jps.push(o.j); } }
  const full = cells.every(Boolean); if (full) { const a = slJp('major', ctx); mult += a; jps.push('major'); }
  return { col: 'y', burst: { first, steps, cells, full, mult, jps } };
}
// A jackpot hit: fixed ones pay their multiple; Major and Grand pay the meter and reset it to the seed.
function slJp(j, ctx) {
  if (SLOT_FIXED[j]) return SLOT_FIXED[j];
  const a = ctx.meters[j]; ctx.meters[j] = SLOT_SEED[j]; ctx.hits.push({ j, mult: a }); return a;
}
// One spin. st: this machine's saved state (nothing in it changes the odds), meters: {major, grand} (multiples of the bet).
// Everything that happens (free games, Hold & Spin, bursts) is decided now, so the money can be settled at once and
// the screen plays it back.
function slotSpin(key, B, st, meters) {
  if (SLOT_MACHINES[key].field) return oilSpin(key, B, st, meters); if (SLOT_MACHINES[key].herd) return plainsSpin(key, B, st, meters); if (SLOT_MACHINES[key].build) return blowSpin(key, B, st, meters); if (SLOT_MACHINES[key].trail) return peakSpin(key, B, st, meters); if (SLOT_MACHINES[key].match) return strikersSpin(key, B, st, meters);
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] };
  for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const res = { m: key, bet: B, mult: 0 };
  const one = (strips, free) => {
    const s = slSpinGrid(M, strips, B);
    let mults = null; if (free && M.wildMult) { mults = s.grid.map(g => g === 'W' ? slPick(M.wildMult) : 0); s.wmult = mults; }
    const w = slotWays(M, s.grid, 3, mults); s.wins = w.wins; s.lineMult = w.mult;
    const n = s.orbs.filter(Boolean).length; s.scat = s.grid.filter(g => g === 'S').length;
    const mods = {}; const burst = [];
    if (M.pots) { // every firecracker has the same small chance to burst the pot of its color; six or more light some pots too
      s.potAdd = [0, 0, 0]; for (const o of s.orbs) if (o) { const i = 'rgb'.indexOf(o.col); s.potAdd[i]++; if (!burst.includes(i) && slr(1000000) < M.pot.pop * 1000000) burst.push(i); }
      if (n >= 6) for (let i = 0; i < 3; i++) if (!burst.includes(i) && slr(1000) < M.pot.join * 1000) burst.push(i);
      for (const i of burst) mods[['spin', 'boost', 'row'][i]] = true;
      if (burst.length) s.burst = burst.slice().sort();
    }
    if (n >= 6 || burst.length) {
      const start = s.orbs.slice(); let have = n;
      if (have < 4) { s.added = []; while (have < 4) { const k = slr(15); if (!start[k]) { start[k] = slOrb(M, B); s.added.push([k, start[k]]); have++; } } }
      s.hs = slotHS(M, B, start, ctx, mods);
    }
    s.mult = s.lineMult + (s.hs ? s.hs.mult : 0);
    return s;
  };
  const base = one(R.base, false); Object.assign(res, base);
  let mult = base.mult;
  if (base.scat >= 3) {
    const fg = { spins: [], left: M.fg, total: 0 }; let left = M.fg, guard = 0;
    while (left > 0 && guard++ < 300) { left--; const s = one(R.free, true); if (s.scat >= 3) { left += M.fg; s.retrigger = M.fg; } fg.spins.push(s); fg.total += s.mult; }
    res.fg = fg; mult += fg.total;
  }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters;
  return res;
}
// One spin of Powder Peak Tycoon.
function peakSpin(key, B, st, meters) {
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] };
  for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const grid = []; for (let r = 0; r < 5; r++) { const s = R.base[r], p = slr(s.length); for (let y = 0; y < 3; y++) grid.push(s[(p + y) % s.length]); }
  const res = { m: key, bet: B, grid, orbs: Array(15).fill(null) };
  if (slr(100000) < M.plow * 100000) { // the snowcat drives across a row and leaves wilds behind it (never on reel 1, maps or blueprints); sometimes it does two rows, or all three
    const ys = [0, 1, 2], before = grid.slice(), did = [];
    for (let n = slPick(M.plowN); n > 0; n--) { const y = ys.splice(slr(ys.length), 1)[0], cells = [1, 2, 3, 4].map(r => r * 3 + y).filter(k => !'SOW'.includes(grid[k])); if (cells.length < 2) continue; did.push({ y, cells }); for (const k of cells) grid[k] = 'W'; }
    if (did.length) { res.plow = did; res.gridBefore = before; }
  }
  const done = []; for (let k = 0; k < 15; k++) if (grid[k] === 'O') { const b = slr(3); res.orbs[k] = { b }; if (!done.includes(b) && slr(1000000) < M.open * 1000000) { done.push(b); res.orbs[k].done = true; } }
  const w = slotWays(M, grid, 3); res.wins = w.wins; res.lineMult = w.mult; res.scat = grid.filter(g => g === 'S').length; let mult = w.mult;
  if (res.scat >= 3 || done.length) { res.trail = peakTrail(M, [0, 1, 2].map(b => done.includes(b) ? 3 : slPick(M.stars)), ctx, done); mult += res.trail.mult; }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters;
  return res;
}
// ---- Turbo Strikers ----
// A whole match, decided in full. Every chance is { side: 0 you | 1 them, out: 'goal' | 'save' | 'post', at: seconds left on the clock }.
// Your goals pay by how hard they're hit (mph), your saves and wrecks pay a little; prizes are multiples of the bet.
const STRIKE_MPH = [[44, 57], [58, 70], [71, 84], [85, 97], [98, 111], [112, 131]];
function strikersMatch(M, ctx) {
  const K = M.mscale, r2 = v => Math.round(v * 20) / 20, rush = slr(1000) < M.rush; let kind = rush ? 'win' : slPick(M.result), [you, them] = rush ? [slPick(M.rushN), slr(3)] : slPick(M.score[kind]), n = 0;
  const shoot = c => { const t = slPick(M.shot.map((x, i) => [i, x[1]])), [a, b] = STRIKE_MPH[t]; c.base = r2(M.shot[t][0] * K); c.t = t; c.mph = a + slr(b - a + 1); if (rush || slr(1000) < M.gold) c.gold = slPick(M.goldX); return c; };
  const pay = c => { c.x = ++n; c.v = sm2(c.base * c.x * (c.gold || 1)); }; // the first goal pays ×1, the second ×2, ...
  const stop = () => ({ side: 1, out: 'save', v: r2(M.save * K) }), miss = () => ({ side: 0, out: slr(100) < 45 ? 'post' : 'save' });
  let P = []; for (let i = 0; i < you; i++) P.push(shoot({ side: 0, out: 'goal' })); for (let i = 0; i < them; i++) P.push({ side: 1, out: 'goal' });
  const more = Math.max(you + them >= 6 ? 0 : 1, 4 - P.length + slr(2)); for (let i = 0; i < more; i++) P.push(rush || slr(100) < 58 ? stop() : miss());
  for (let i = P.length - 1; i > 0; i--) { const k = slr(i + 1); [P[i], P[k]] = [P[k], P[i]]; }
  if (kind === 'tie' && slr(100) < 45) { const g = P.map((c, i) => c.out === 'goal' ? i : -1).filter(i => i >= 0), last = P.length - 1, q = g.filter(i => P[i].side === 0).pop(); [P[last], P[q]] = [P[q], P[last]]; } // a late equaliser is the best kind of tie
  for (const c of P) { if (c.side === 0 && slr(100) < M.wreckP * 100) c.wreck = r2(M.wreck * K); if (c.side === 0 && c.out === 'goal') pay(c); }
  // the clock: the chances spread over five minutes; a goal in the last chance sometimes beats the buzzer
  let t = 300; P.forEach((c, i) => { const room = t / (P.length - i), gap = Math.max(6, Math.round(room * (.55 + slr(80) / 100))); t = Math.max((P.length - 1 - i) * 7 + 2, t - gap); c.at = t; });
  const L = P[P.length - 1]; if (L.out === 'goal' && slr(100) < 40) L.at = slr(100) < 45 ? 0 : 1 + slr(3);
  const T = { plays: P, you, them, how: null, ot: false, win: kind === 'win', trophy: null, rush };
  if (kind === 'tie') { T.ot = true; T.win = slr(1000) < M.golden * 1000; if (slr(100) < 40) P.push(Object.assign(T.win ? stop() : miss(), { ot: true, at: 8 + slr(20) })); // overtime counts up; the next goal wins
    const g = T.win ? shoot({ side: 0, out: 'goal' }) : { side: 1, out: 'goal' }; g.ot = true; g.at = 31 + slr(60); P.push(g); if (T.win) { T.you++; delete g.gold; pay(g); } else T.them++;
    if (T.win) { const j = slPick(M.jp.map(([j, w]) => [j, w * 10])); T.trophy = { j, amt: slJp(j, ctx) }; } }
  let sum = 0; for (const c of P) sum += (c.v || 0) + (c.wreck || 0); T.sum = sm2(sum); T.x = T.win ? 2 : 1; T.cheer = sm2(Math.max(0, r2(M.floor * K) - T.sum * T.x)); // the crowd tops up a short match
  T.mult = sm2(T.sum * T.x + T.cheer + (T.trophy ? T.trophy.amt : 0)); return T;
}
function strikersSpin(key, B, st, meters) {
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] };
  for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const grid = []; for (let r = 0; r < 5; r++) { const s = R.base[r], p = slr(s.length); for (let y = 0; y < 3; y++) grid.push(s[(p + y) % s.length]); }
  const res = { m: key, bet: B, grid, orbs: Array(15).fill(null) }; let go = false;
  for (let k = 0; k < 15; k++) if (grid[k] === 'O') { res.orbs[k] = { boost: true }; if (!go && slr(1000000) < M.open * 1000000) go = res.orbs[k].go = true; }
  if (slr(100000) < M.smash * 100000) { // cars smash through one, two or all three middle reels: all wild (never through a KICKOFF or an orb)
    const can = [1, 2, 3].filter(r => ![0, 1, 2].some(y => 'SO'.includes(grid[r * 3 + y]))); if (can.length) { res.smash = []; res.gridBefore = grid.slice(); for (let n = Math.min(can.length, slPick(M.smashN)); n > 0; n--) { const r = can.splice(slr(can.length), 1)[0]; res.smash.push({ r, up: slr(2) === 0 }); for (let y = 0; y < 3; y++) grid[r * 3 + y] = 'W'; } } }
  const w = slotWays(M, grid, 3); res.wins = w.wins; res.lineMult = w.mult; res.scat = grid.filter(g => g === 'S').length; let mult = w.mult;
  if (go || res.scat >= 3) { res.match = strikersMatch(M, ctx); res.match.how = res.scat >= 3 ? 'kick' : 'orb'; mult += res.match.mult; }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters;
  return res;
}
// ---- Big Bad Blowdown ----
// One set of building spins, decided in full. kind: 'free' (6 hard hats), 'twister' (ripsaw), 'hammer' (big hat), 'mansion'; gold: six rows. from: the spots the
// hats or saws were on (three-row numbering: reel × 3 + row). Frames: 0 none, 1 straw, 2 brick, 3 mansion. Every hat writes down
// what it did: [the spot it landed on, the spot that changed, its new level] (level 0: nothing left to build, it pays the overtime prize).
function blowFeature(M, kind, gold, from, ctx) {
  const rows = gold ? 6 : 3, N = 5 * rows, fr = Array(N).fill(0), at = k => { const r = Math.floor(k / 3), y = k % 3; return gold ? [r * 6 + y + 3, r * 6 + y] : [k]; }, F = { kind, gold, rows, from: from.slice(), spins: [], over: 0, line: 0 };
  const any = l => { const c = []; fr.forEach((v, i) => { if (v === l) c.push(i); }); return c.length ? c[slr(c.length)] : -1; };
  const hit = (k, ev) => { let q = k, l; if (kind === 'mansion') { if (fr[k]) q = any(0); l = 3; } else if (fr[k] < 3) l = fr[k] + 1; else { q = any(2); l = 3; if (q < 0) { q = any(1); l = 2; } if (q < 0) { q = any(0); l = 1; } } if (q < 0) { F.over++; ev.push([k, k, 0]); } else { fr[q] = l; ev.push([k, q, l]); } };
  // the head start
  const s0 = [].concat(...from.map(at)); F.start = [];
  if (kind === 'free') for (const k of s0) hit(k, F.start);
  else if (kind === 'mansion') for (const k of s0) hit(k, F.start);
  else if (kind === 'twister') { F.paths = s0.sort((a, b) => b - a).map(k => { const y = k % rows, ev = []; for (let r = Math.floor(k / rows); r < 5; r++) hit(r * rows + y, ev); return ev; }); }
  else { F.big = slPick(M.big); const parts = F.big.split('+'), used = Array(N).fill(false); F.blocks = [];
    for (const p of parts.concat(gold && F.big !== '3x5' ? parts : gold ? ['3x5'] : [])) { const [h, w] = p.split('x').map(Number); for (let t = 0; t < 40; t++) { const r = slr(5 - w + 1), y = slr(rows - h + 1), c = []; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) c.push((r + a) * rows + y + b); if (c.some(k => used[k])) continue; c.forEach(k => { used[k] = true; }); const ev = []; c.forEach(k => hit(k, ev)); F.blocks.push({ r, y, w, h, ev }); break; } } }
  F.first = fr.slice(); let left = M.fg, guard = 0; const S = kind === 'mansion' ? slotReels(M).mans : slotReels(M).free;
  while (left > 0 && guard++ < 80) { left--; const grid = []; for (let r = 0; r < 5; r++) { const s = S[r], p = slr(s.length); for (let y = 0; y < rows; y++) grid.push(s[(p + y) % s.length]); }
    const w = slotWays(M, grid, rows), k = gold ? M.wayK : 1, sp = { grid, wins: w.wins, lineMult: w.mult * k, ev: [] }; if (gold) for (const x of sp.wins) x.mult *= k;
    const hits = []; grid.forEach((g, i) => { if (g === 'O') hits.push(i); }); for (const i of hits) hit(i, sp.ev); if (hits.length >= 3) { left++; sp.more = true; } sp.left = left; F.line += sp.lineMult; F.spins.push(sp); }
  // the wolf: every house opens
  F.frames = fr; F.houses = []; let sum = 0; for (const l of [1, 2, 3]) fr.forEach((v, k) => { if (v !== l) return; const p = slPick(M.house[l].map(([a, b]) => [a, Math.round(b * 10)])), h = { k, l }; if (typeof p === 'number') h.v = Math.round(p * M.hscale * 20) / 20; else { h.j = p === 'mini2' ? 'mini' : p; h.n = p === 'mini2' ? 2 : 1; h.v = slJp(h.j, ctx) * h.n; } sum += h.v; F.houses.push(h); });
  F.prize = sum + F.over * M.over; F.mult = F.line + F.prize; return F;
}
function blowSpin(key, B, st, meters) {
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] };
  for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const grid = []; for (let r = 0; r < 5; r++) { const s = R.base[r], p = slr(s.length); for (let y = 0; y < 3; y++) grid.push(s[(p + y) % s.length]); }
  const res = { m: key, bet: B, grid, orbs: Array(15).fill(null) }, ham = [], mill = []; grid.forEach((g, k) => { if (g === 'O') { ham.push(k); res.orbs[k] = { h: true }; } if (g === 'S') mill.push(k); });
  res.gold = mill.filter(() => slr(1000) < M.goldS); if (res.gold.length > 1) res.gold.length = 1; // one golden saw at most
  const w = slotWays(M, grid, 3); res.wins = w.wins; res.lineMult = w.mult; res.scat = mill.length; let mult = w.mult; res.build = [];
  if (mill.length >= 3) { // the wheel first
    const W = { spins: [] }; let gold = res.gold.length > 0; for (let n = 0; n < 2; n++) { const seg = slPick(gold ? M.gwheel : M.wheel); W.spins.push({ gold, seg }); if (seg !== 'up') { W.seg = seg; W.gold = gold; break; } gold = true; }
    if (M.house && ['twister', 'hammer', 'mansion'].includes(W.seg)) { const F = blowFeature(M, W.seg, W.gold, mill, ctx); res.build.push(F); mult += F.mult; } else { W.amt = slJp(W.seg, ctx); mult += W.amt; } res.wheel = W; }
  if (ham.length >= 6) { const F = blowFeature(M, 'free', false, ham, ctx); res.build.push(F); mult += F.mult; }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters;
  return res;
}
// ---- Thunder Plains ----
function plainsGrid(strips, rows) { const g = []; for (let r = 0; r < 5; r++) { const s = strips[r], p = slr(s.length); for (let y = 0; y < rows; y++) g.push(s[(p + y) % s.length]); } return g; }
// The herd: the screen grows to six rows (the old four stay where they are, one new row above and one below), then bison are left on n more spots.
function plainsHerd(M, grid, strips, n, ctx, strikeP) {
  const g = []; for (let r = 0; r < 5; r++) { const s = strips[r], a = s[slr(s.length)], b = s[slr(s.length)], f = q => q === 'S' ? 'P4' : q; g.push(f(a), ...grid.slice(r * 4, r * 4 + 4), f(b)); }
  const open = []; g.forEach((q, k) => { if (q !== 'P1' && q !== 'W' && q !== 'S') open.push(k); }); const at = []; while (at.length < n && open.length) at.push(open.splice(slr(open.length), 1)[0]);
  const H = { before: g.slice(), at }; for (const k of at) g[k] = 'P1'; H.grid = g; if (slr(1000) < strikeP) { const j = slPick(M._st || (M._st = M.strike.map(([q, w]) => [q, Math.round(w * 100)]))); H.strike = { j, mult: slJp(j, ctx) }; } return H;
}
function plainsSpin(key, B, st, meters) {
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] }; for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const reels = (g, rows) => { let n = 0; for (let r = 0; r < 5; r++) if (g.slice(r * rows, r * rows + rows).includes('S')) n++; return n; }, grid = plainsGrid(R.base, 4), res = { m: key, bet: B, rows: 4, grid, orbs: Array(20).fill(null) };
  const w = slotWays(M, grid, 4); res.wins = w.wins; res.lineMult = w.mult; res.scat = reels(grid, 4); let mult = w.mult;
  if (slr(10000) < M.stamp) { const H = plainsHerd(M, grid, R.base, slPick(M.size), ctx, M.strikeS), q = slotWays(M, H.grid, 6); H.wins = q.wins; H.lineMult = q.mult * M.wayK; H.wins.forEach(x => { x.mult *= M.wayK; }); H.extra = Math.max(0, sm2(M.floor[0] - H.lineMult)); H.mult = H.lineMult + H.extra + (H.strike ? H.strike.mult : 0); res.herd = H; mult += H.mult; }
  if (res.scat >= 3) { const F = { games: M.games[res.scat], spins: [], mult: 0 }; let left = F.games, guard = 0; while (left > 0 && guard++ < 1500) { left--; const g = plainsGrid(R.free, 4), s = { grid: g, rows: 4 }, n = reels(g, 4); let H = null; if (slr(1000) < M.stampFree) { H = plainsHerd(M, g, R.free, slPick(M.sizeFree), ctx, 0); s.herd = H; } const G = H ? H.grid : g, rows = H ? 6 : 4; s.wmult = G.map(q => q === 'W' ? slPick(M.wildMult) : 0); const q = slotWays(M, G, rows, s.wmult), k = M.fscale * (H ? M.wayK * 1.6 : 1); s.wins = q.wins; s.wins.forEach(x => { x.mult *= k; }); s.lineMult = q.mult * k; F.mult += s.lineMult;
      if (slr(1000) < M.strikeF) { const j = slPick(M._st || (M._st = M.strike.map(([a, b]) => [a, Math.round(b * 100)]))); s.strike = { j, mult: slJp(j, ctx) }; F.mult += s.strike.mult; } if (n >= 2) { s.more = M.more[n]; left += s.more; F.games += s.more; } F.spins.push(s); } F.extra = Math.max(0, sm2(M.floor[1] - F.mult)); F.mult += F.extra; res.thunder = F; mult += F.mult; }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters; return res;
}
// ---- Black Gold Gusher ----
function oilSpin(key, B, st, meters) {
  const M = SLOT_MACHINES[key], R = slotReels(M), ctx = { meters: { major: meters.major, grand: meters.grand }, hits: [] }; for (const j of ['major', 'grand']) ctx.meters[j] += SLOT_GROW[j];
  const grid = []; for (let r = 0; r < 5; r++) { const s = R.base[r], p = slr(s.length); for (let y = 0; y < 3; y++) grid.push(s[(p + y) % s.length]); } const w = slotWays(M, grid, 3), res = { m: key, bet: B, grid, orbs: grid.map(g => g === 'O' ? { h: true } : null), wins: w.wins, lineMult: w.mult }, at = s => grid.map((g, k) => g === s ? k : -1).filter(k => k >= 0), ck = at('O'), dk = at('S'); res.scat = dk.length; let mult = w.mult;
  if (ck.length >= 3) { const n = Math.min(5, ck.length), base = slPick(M.check[n]), x = slPick(M.checkX); res.check = { n, base, x, mult: base * x }; mult += base * x; }
  if (dk.length >= 3) { const F = { from: dk.length, wells: [], mult: 0, x: slr(1000) < M.boom ? M.boomX : 1 }, sites = Array.from({ length: 12 }, (_, i) => i), n = Math.min(9, dk.length + slPick(M.crew)); F.crew = n - dk.length;
    for (let i = 0; i < n; i++) { const W = { at: sites.splice(slr(sites.length), 1)[0], pumps: [], x: slPick(M.gush) }, k = slPick(M.pumps); let v = 0; for (let q = 0; q < k; q++) { const b = slPick(M.barrel) * F.x; W.pumps.push(b); v += b; } W.v = v; W.mult = v * W.x; if (slr(1000) < M.jpP) { W.j = slPick(M.jps); W.jv = slJp(W.j, ctx); W.mult += W.jv; } F.mult += W.mult; F.wells.push(W); } res.field = F; mult += F.mult; }
  res.mult = mult; res.win = sm2(mult * B); res.hits = ctx.hits; res.meters = ctx.meters; return res;
}
// Exact line-win return of one set of strips (no features), as a fraction of the bet.
function slotLineRtp(M, strips, mults) {
  const S = 5, stats = strips.map(st => { const L = st.length, m = {}; for (const s of SL_PAYING) m[s] = { e: 0, z: 0 };
    for (let p = 0; p < L; p++) { const w = [st[p], st[(p + 1) % L], st[(p + 2) % L]]; for (const s of SL_PAYING) { let c = 0; for (const g of w) if (g === s) c++; else if (g === 'W') c += mults ? mults : 1; m[s].e += c / L; if (!c) m[s].z += 1 / L; } }
    return m; });
  let tot = 0;
  for (const s of SL_PAYING) { let e = 1; for (let n = 1; n <= S; n++) { e *= stats[n - 1][s].e; if (n >= 3) tot += M.pays[s][n - 1] * M.scale * e * (n < S ? stats[n][s].z : 1); } }
  return tot;
}

/* ---------- Progression: ten stages (2.9, Danny, Dec 26), 100 levels, unlocks, the Altitude Card ----------
   One settings list. Rebalancing means changing numbers here, not code anywhere else.
   Stages are the stakes levels. MONEY IS THE ONLY REQUIREMENT: your cash and chips together must reach `need` when you sit
   down. Nothing is unlocked, nobody is ever moved to a lower stage, and you may always play any stage you can afford.
   Games and slot machines still open with your level (PROG.games). */
const NO_MAX = 1e12; // a "no max" table: the only limit is the chips you have
// A player's own limits at a table: the perk High Limit doubles every one of them (the table keeps who has it in `hl`)
function limR(T, pid) { const k = T.hl && T.hl[pid]; return k > 1 && T.r.max < NO_MAX ? Object.assign({}, T.r, { max: T.r.max * k }) : T.r; }
function sideRef(r) { return r.max >= NO_MAX ? r.min * 10 : r.max; } // side bets on a no-limit table cap as if its max were 10 minimums
// XP per level. Up to level 20 as in 2.4; from there each step grows more gently (Danny, Dec 28: "it takes way too much per level… the
// compounding needs to be lowered a bit"): about 12 minutes for level 70 at a relaxed pace at Stage 5, which was 30. The 2.4 costs were tuned on
// careers that move up a stage the moment they can and deal non-stop (280 hands an hour); people do neither, so look at minutes per level for
// somebody who stays at Stage 3 to 6 and plays 170 hands an hour too. The costs go with the XP rule and the multipliers: change one, tune the other.
const LEVEL_COST = [360,380,420,450,480,520,550,590,630,680,730,780,820,890,960,1000,1100,1100,1200,1300,1400,1500,1600,1700,1800,1900,2000,2100,2200,2300,2500,2600,2700,2900,3000,3200,3400,3500,3700,3900,4100,4300,4500,4700,4900,5200,5400,5600,5900,6200,6400,6700,7000,7300,7600,7900,8200,8600,8900,9300,9700,10000,10500,11000,11500,11500,12000,12500,13000,13500,14000,14500,15000,15500,16000,16500,17000,17500,18000,18500,19000,19500,20000,20500,21000,21500,22000,22500,23500,24000,24500,25000,26000,26500,27000,28000,28500,29000,30000];
// 2.4 and 2.5 (Dec 27): carries a level over (fromXp3)
const LEVEL_COST_3 = [360,380,420,450,480,520,550,590,630,680,730,780,820,890,960,1000,1100,1100,1200,1300,1400,1500,1600,1800,1900,2000,2100,2400,2600,2700,2900,3200,3400,3600,3900,4100,4300,4500,4900,5100,5400,5800,6300,6600,6900,7400,8000,8700,9300,10000,11000,12000,13000,14000,14000,15000,16000,17000,18000,19000,21000,22000,24000,25000,27000,28000,30000,31000,33000,34000,37000,37000,40000,41000,44000,45000,48000,48000,49000,50000,53000,53000,56000,56000,59000,62000,66000,70000,76000,80000,84000,88000,88000,92000,96000,100000,100000,100000,100000];
// 2.0.1 to 2.3 (Dec 26-27), when a win was counted in the table's own minimum bets: carries a level over (fromXp2)
const LEVEL_COST_2 = [360,380,420,450,480,520,550,590,630,680,730,780,820,890,960,1000,1100,1100,1200,1300,1400,1500,1600,1700,1800,1900,2000,2200,2400,2400,2500,2700,2800,2900,3100,3200,3300,3400,3600,3700,3800,4000,4200,4300,4400,4600,4800,5100,5300,5600,5900,6200,6500,6900,7200,7600,8000,8300,8700,9000,9500,10000,11000,11000,12000,12000,13000,13000,14000,14000,15000,15000,16000,16000,17000,17000,18000,18000,18000,18000,19000,19000,20000,20000,21000,22000,23000,24000,26000,27000,28000,29000,29000,30000,31000,32000,32000,33000,33000];
// 2.0.0 only (Dec 26, for an evening): carries a level over (fromXp1)
const LEVEL_COST_1 = [230,250,270,280,300,320,350,370,400,430,450,470,490,510,550,580,620,650,680,720,770,820,870,920,980,1000,1100,1100,1200,1200,1300,1300,1300,1300,1400,1400,1500,1500,1500,1600,1600,1700,1800,1800,1900,2000,2000,2100,2200,2300,2300,2400,2500,2600,2600,2700,2800,2900,3000,3000,3100,3200,3300,3400,3500,3600,3700,3800,3900,4100,4100,4200,4300,4300,4400,4400,4500,4600,4600,4700,4800,4800,5000,5100,5300,5400,5500,5600,5800,5900,6100,6300,6300,6400,6500,6600,6700,6900,6900];
// Before the ten stages: only used to carry a player's level over (Prog.toStages).
const OLD_LEVEL_COST = [250,275,303,333,366,403,443,487,536,589,648,713,784,862,948,1043,1147,1261,1387,1526,1678,1846,2030,2232,2455,2700,2970,3266,3592,3951,4345,4779,5256,5781,6358,6992,7690,8457,9300,10228,11248,12370,13604,14962,16454,18094,19898,21882,24064,26463,29097,31992,35176,38677,42526,46758,51411,56528,62154,68339,75141,82621,90845,99887,109830,120762,132783,146000,160533,176512,194074,213383,234612,257955,283619,311837,342863,376975,414481,455719,501050,550890,605688,665937,732179,805010,885085,973126,1069924,1176351,1293676,1422703,1564599,1720646,1892258,2080985,2288536,2516786,2767802];
const OLD_GAMES = { 'bj:std': 1, 'slot:dragon': 4, 'bj:free': 5, uth: 6, bac: 7, djw: 7, hcf: 11, 'bj:match': 8, craps: 9, 'slot:fire': 10, 'bj:dx': 11, 'bj:ddm': 12, 'slot:blow': 9, 'slot:goal': 13, 'slot:plains': 16, 'slot:oil': 22, pgp: 15, smt: 19, poker: 14, tcp: 17, rou: 18, 'slot:peak': 20 };
const PROG = {
  base: 25, perDouble: 25, unit: 5, // XP = (base + perDouble × log2(1 + profit ÷ $5)) × the stage's multiplier. The same win pays the multiplier itself at every
  // stage (Danny, Dec 27: "make it literal"): $250 is 167 at Stage 1 and 334 at Stage 3. Before, a win was counted in the table's own minimums.
  achXp: 0,                          // achievements pay XP and cash when they're claimed: ACH_REWARD
  slotX: 10, slotFactor: 1.6,        // a slot spin is a tenth of a table bet, so its win counts ten times; the factor makes a slot hour earn what a table hour does
  bingoFactor: 8,                    // a bingo comes once or twice a session, so it pays what about eight won hands would: a bingo hour earns what a table hour does
  // name, min/max bet, the money you need to sit down, what your XP is multiplied by (Danny, Dec 26: "they need to grow", x10 at Stage 10).
  // A stage decides nothing else: every reward goes by your level (rewardUnit), the credit line by your milestones.
  tiers: [
    ['Main Floor', 5, 500, 0, 1], ['Gold Room', 25, 2500, 1500, 1.5], ['High Roller', 200, 20000, 8000, 2], ['VIP Lounge', 1000, 100000, 50000, 2.5], ['Platinum Room', 5000, 500000, 250000, 3],
    ['Mega Millionaire', 25000, 2500000, 1500000, 4], ['Penthouse', 200000, 20000000, 8000000, 5], ['Presidential Suite', 1000000, 100000000, 50000000, 6.5], ['Diamond Room', 10000000, 1000000000, 400000000, 8], ['The Summit', 50000000, NO_MAX, 2500000000, 10],
  ].map(([name, min, max, need, mult], i) => ({ n: i + 1, k: 's' + (i + 1), look: 's' + (i + 1), name, min, max, need, mult })),
  // the level each game opens at (blackjack games by variant, slot machines by machine)
  games: { 'bj:std': 1, 'slot:dragon': 3, uth: 6, 'bj:free': 9, rou: 12, 'slot:fire': 16, tcp: 20, 'slot:blow': 24, 'bj:match': 28, poker: 32, 'slot:goal': 36, hcf: 40, 'bj:dx': 44, 'slot:plains': 48, djw: 52, pgp: 56, 'slot:oil': 60, 'bj:ddm': 65, smt: 70, 'slot:peak': 75, bac: 18, craps: 22,
    bingo: 1, 'bingo:action': 4, 'bingo:lb': 8, 'bingo:triple': 14, 'bingo:dn': 18, 'bingo:shapes': 22, 'bingo:sp': 26, 'bingo:big': 30, 'bingo:grand': 42 }, // the bingo hall opens at once, its bigger sessions on the way up (the same levels as SESSIONS in bingo.js)
  closed: ['bac', 'craps'], // off the floor for now (Danny, Dec 23): no tile, table, challenge, promotion or unlock; empty this list to bring them back
  // the spins at each stage: a tenth of the table bets
  slotBands: [[0.5, 50], [2.5, 250], [20, 2000], [100, 10000], [500, 50000], [2500, 250000], [20000, 2000000], [100000, 10000000], [1000000, 100000000], [5000000, 1000000000]],
  card: { // the Altitude Card: the casino's credit line. It grows at every milestone level (Danny, Dec 26), and the card changes metal at four of them
    cards: [{ name: 'Silver', level: 1 }, { name: 'Gold', level: 15 }, { name: 'Platinum', level: 35 }, { name: 'Black', level: 65 }],
    lines: [[1, 7500], [5, 15000], [10, 40000], [15, 100000], [25, 250000], [35, 1000000], [50, 5000000], [65, 25000000], [75, 75000000], [90, 250000000], [100, 1000000000]],
    draw: 0.2, wait: 5 * 60000, fee: 0.10, collect: 0.02, resume: 0.8, onTime: 24 * 3600000, streak: 5, boost: 0.1, boostCap: 0.5,
  },
  start: 1000,
  allowanceMs: 3600e3, comebackMs: 300e3, // the allowance comes back every hour, comeback cash (when you're down to under $5) every 5 minutes
};
const LEVEL_MAX = LEVEL_COST.length + 1, STAGES = PROG.tiers.length; // 100, 10
const stageAt = i => PROG.tiers[Math.max(0, Math.min(STAGES - 1, i | 0))]; // by index: 0 = Stage 1
const tierIdxOf = min => { const T = PROG.tiers; for (let i = T.length - 1; i > 0; i--) if (min >= T[i].min) return i; return 0; };
// The money rule: what you need to sit down at a stage, and the highest one an amount is enough for.
const stageNeed = (i, perks) => Math.round(stageAt(i).need * (1 - needOff(perks))); // some perks ask for less money
const canSit = (i, money, perks) => (+money || 0) + 1e-6 >= stageNeed(i, perks);
const stageFor = (money, perks) => { let i = 0; while (i < STAGES - 1 && canSit(i + 1, money, perks)) i++; return i; };
// XP for one round's profit at a stage (0 for a loss, a push or a tie).
function xpFor(profit, tier, factor = 1) {
  if (!(profit > 0.004)) return 0;
  return Math.max(1, Math.round((PROG.base + PROG.perDouble * Math.log2(1 + profit / PROG.unit)) * stageAt(tier).mult * factor));
}
const slotXp = (profit, band) => xpFor(profit * PROG.slotX, band, PROG.slotFactor); // one spin
// What the referee pays a game that hasn't updated to 2.4 yet: its levels still cost what they did (the player's game says which rule it knows, `xv`)
function xpFor2(profit, tier, factor = 1) { if (!(profit > 0.004)) return 0; const t = stageAt(tier); return Math.max(1, Math.round((25 + 25 * Math.log2(1 + Math.min(100, profit / t.min))) * t.mult * factor)); }
// Where a lifetime XP total puts you: level, XP into it, XP the level costs.
function levelInfo(xp, cost = LEVEL_COST) {
  let lv = 1, left = Math.max(0, Math.floor(xp || 0));
  while (lv <= cost.length && left >= cost[lv - 1]) { left -= cost[lv - 1]; lv++; }
  return { level: lv, into: lv <= cost.length ? left : 0, need: lv <= cost.length ? cost[lv - 1] : 0, max: lv > cost.length };
}
const xpToReach = lv => LEVEL_COST.slice(0, Math.max(0, Math.min(LEVEL_MAX, lv) - 1)).reduce((a, b) => a + b, 0);
// A player from before the ten stages keeps their level (and how far into it they are) and every game they already had open.
function fromOldXp(xp) {
  const o = levelInfo(xp, OLD_LEVEL_COST), into = o.max ? 0 : Math.floor(o.into / o.need * LEVEL_COST[o.level - 1]);
  return { level: o.level, xp: xpToReach(o.level) + into, open: Object.keys(OLD_GAMES).filter(id => OLD_GAMES[id] <= o.level && PROG.games[id] > o.level) };
}
// A player from 2.0.0 keeps their level, and how far into it they are, under the new level costs.
const carryXp = (xp, cost) => { const o = levelInfo(xp, cost); return xpToReach(o.level) + (o.max ? 0 : Math.floor(o.into / o.need * LEVEL_COST[o.level - 1])); };
const fromXp1 = xp => carryXp(xp, LEVEL_COST_1), fromXp2 = xp => carryXp(xp, LEVEL_COST_2), fromXp3 = xp => carryXp(xp, LEVEL_COST_3); // from 2.0.0, before 2.4 and before 2.6
// The Altitude Card at a level: its place in the card list, and the credit line
const cardAt = lv => { let i = 0; PROG.card.cards.forEach((c, k) => { if ((lv || 1) >= c.level) i = k; }); return i; };
const creditLine = (lv, perks) => { let v = 0; for (const [l, x] of PROG.card.lines) if ((lv || 1) >= l) v = x; return v * (hasPerk(perks, 'B5') ? 4 : hasPerk(perks, 'B2') ? 2 : 1); };
const cardFee = perks => hasPerk(perks, 'B5') ? 0 : hasPerk(perks, 'B2') ? .05 : PROG.card.fee;
const gameId = (game, variant) => game === 'bj' ? 'bj:' + (variant || 'std') : game === 'slot' ? 'slot:' + variant : game === 'bingo' && variant ? 'bingo:' + variant : game;
// The level a game (and blackjack variant / slot machine) opens at.
const gameLevel = (game, variant) => PROG.games[gameId(game, variant)] || 1;
const cleanOpen = list => (Array.isArray(list) ? list.slice(0, 60) : []).map(String).filter((id, i, a) => PROG.games[id] && a.indexOf(id) === i); // games a player keeps from before
// What stops a player of `level` playing this game: null when they can, else { level }. The stage is only ever a question of money (canSit).
// keys: games that are open for good whatever the level ('uth', 'bj:free', 'slot:blow', 'poker'…)
function lockOf(level, game, variant, keys) {
  const need = (keys || []).includes(gameId(game, variant)) || (game === 'bingo' && (keys || []).includes('bingo')) ? 1 : gameLevel(game, variant); // one unlock opens the whole bingo hall
  return (level || 1) >= need ? null : { level: need };
}
// Everything a level opens, for the level-up card: [{ kind, game, variant }]
function unlocksAt(lv) {
  const out = [];
  for (const [k, l] of Object.entries(PROG.games)) if (l === lv) { const [g, v] = k.split(':'); if (!PROG.closed.includes(g)) out.push({ kind: 'game', game: g, variant: v || '' }); }
  if (lv > 1 && PROG.card.lines.some(([l]) => l === lv)) out.push({ kind: 'card', lvl: lv, card: cardAt(lv), fresh: PROG.card.cards.some(c => c.level === lv), line: creditLine(lv) }); // a milestone: a bigger credit line, sometimes a new card
  return out;
}

/* ---------- Achievements (2.0): facts about a settled round, worked out by the referee from the engine ----------
   achFacts() reads one player's round and returns counters (c), bests (mx), streak steps (st: 1 = kept going, 0 = broke)
   and sets (set). The achievement list (ACH) turns those into progress. Pure, so the server can run it later. */
function achFacts(game, g, evs, pid, seat, variant, profit, shooterSeat, shooterRolls) {
  const F = { c: {}, mx: {}, st: {}, set: {} }, add = (k, n = 1) => { if (n) F.c[k] = (F.c[k] || 0) + n; };
  const won = profit > 0.004, mine = e => e.pid === pid || (e.seat != null && e.seat === seat) || (e.spot != null && g.spots && g.spots[e.spot] && g.spots[e.spot].pid === pid);
  if (game === 'bj') {
    const spots = (g.spots || []).map((sp, i) => [sp, i]).filter(([sp]) => sp && sp.pid === pid); if (!spots.length) return null;
    const dbj = g.dealer && g.dealer.length === 2 && bjTotal(g.dealer).total === 21;
    for (const [sp, s] of spots) {
      let allWin = sp.hands.length > 1;
      for (const hd of sp.hands) {
        const st = evs.find(e => e.t === 'settle' && e.spot === s && e.hand === sp.hands.indexOf(hd)); if (!st) { allWin = false; continue; }
        const w = st.ret > st.bet + 1e-9; add('bj.hand'); if (!w) allWin = false; if (!w) continue;
        add('bj.won'); if (variant === 'dx') add('bj.dx');
        if (st.result === 'bj') { add('bj.bj'); const c = hd.cards; if (c.some(x => rankOf(x) === 12 && suitOf(x) === 0) && c.some(x => rankOf(x) === 9 && (suitOf(x) === 0 || suitOf(x) === 3))) add('bj.real'); }
        if (hd.doubled) add('bj.dbl'); if (hd.cards.length >= 6) add('bj.six'); if ((hd.free || 0) > 0) add('bj.free');
        if (variant === 'ddm' && hd.bet >= hd.base * 8 - 1e-9) add('bj.ddm3');
      }
      if (allWin) { add('bj.split2'); if (sp.hands.length >= 4) add('bj.split4'); }
      if (sp.ins > 0 && dbj) add('bj.ins');
      for (const e of evs) if (e.t === 'side' && e.spot === s && e.win) add('bj.side.' + e.key);
    }
    F.st['bj.streak'] = won ? 1 : 0;
  } else if (game === 'uth' || game === 'tcp') {
    const sd = evs.find(e => e.t === 'showdown' && e.seat === seat); if (!sd && !evs.some(e => e.t === 'settle' && e.seat === seat)) return null;
    add(game + '.hand'); if (won) add(game + '.won');
    if (sd && !sd.folded) {
      if (game === 'uth') { const cat = catOf(sd.ps); if (cat === 9) add('uth.royal'); if (cat === 7) add('uth.quads'); if (cat === 8) add('uth.sf');
        const pl = evs.find(e => e.t === 'play' && e.seat === seat); if (pl && won) { if (pl.mult === 4) add('uth.4x'); if (pl.mult === 1) add('uth.river'); } }
      else { const h = sd.ps || {}; if (h.cat === 5 && h.high === 12 && h.ranks && h.ranks[1] === 11) add('tcp.mini'); if (h.cat >= 3) add('tcp.ab'); if (sd.sixCat >= 6) add('tcp.sixfh'); }
    }
    for (const e of evs) if (e.t === 'settle' && e.seat === seat && e.result === 'win') { if (e.bet === 'trips') add('uth.trips'); if (e.bet === 'pp') add('tcp.pp'); if (e.bet === 'six') add('tcp.six'); }
  } else if (game === 'hcf') {
    const sh = evs.find(e => e.t === 'showdown' && e.seat === seat); if (!sh) return null; add('hcf.hand'); if (won) add('hcf.won'); if (sh.ps.n >= 5) add('hcf.five'); if (sh.ps.n >= 6) add('hcf.six');
  } else if (game === 'pgp') {
    const sh = evs.find(e => e.t === 'showdown' && e.seat === seat); if (!sh) return null; add('pgp.hand'); if (won) add('pgp.won'); for (const e of evs) if (e.t === 'settle' && e.seat === seat && e.result === 'win' && e.bet !== 'ante') add('pgp.' + e.bet);
  } else if (game === 'smt') {
    const sh = evs.find(e => e.t === 'showdown' && e.seat === seat); if (!sh) return null; add('smt.climb'); if (won) add('smt.won'); if (sh.out === 'summit') add('smt.summit');
  } else if (game === 'djw') {
    if (!evs.some(e => e.t === 'showdown' && e.seat === seat)) return null; add('djw.hand'); if (won) add('djw.won'); for (const e of evs) if (e.t === 'settle' && e.seat === seat && e.result === 'win' && (e.bet === 'trips' || e.bet === 'bad')) add('djw.' + e.bet);
  } else if (game === 'rou') {
    const sp = evs.find(e => e.t === 'spin'); let any = false;
    for (const e of evs) if (e.t === 'settle' && e.pid === pid) { any = true; if (e.result !== 'win') continue; const k = e.key;
      if (/^n:/.test(k)) { add('rou.straight'); (F.set['rou.pockets'] = F.set['rou.pockets'] || []).push(k.slice(2)); if (sp && sp.label === '00') add('rou.00'); F.hot = +k.slice(2); }
      if (['red', 'black', 'even', 'odd', 'low', 'high', 'lo', 'hi'].includes(k)) add('rou.even'); if (/^(doz|col):/.test(k)) add('rou.dc'); }
    if (!any) return null; add('rou.spin'); if (won) add('rou.won');
  } else if (game === 'bac') {
    const r = evs.find(e => e.t === 'result'); let any = false;
    for (const e of evs) if (e.t === 'settle' && e.pid === pid) { any = true; if (e.result !== 'win') continue;
      if (r && ((e.key === 'player' && r.pNat) || (e.key === 'banker' && r.bNat))) add('bac.nat'); if (e.key === 'tie') add('bac.tie'); if (e.key === 'd7') add('bac.d7'); if (e.key === 'p8') add('bac.p8'); if (e.key === 'dp' || e.key === 'db') add('bac.dragon'); }
    if (!any) return null; add('bac.coup'); if (won) add('bac.won');
  } else if (game === 'craps') {
    let any = false; for (const e of evs) if (e.t === 'settle' && e.pid === pid) { any = true; if (e.result !== 'win') continue; if (/^h\d+$/.test(e.key)) add('craps.hard'); if (e.key === 'fire') add('craps.fire'); if (e.key === 'pass') add('craps.pass'); if (e.key === 'field') add('craps.field'); }
    if (seat === shooterSeat) { F.mx['craps.hand'] = shooterRolls || 0; any = true; }
    if (!any) return null; if (won) add('craps.won');
  } else return null;
  return F;
}
// The achievements. kind: 'count' (a counter reaching each step), 'max' (a best reaching it), 'streak' (in a row), 'set' (collect them all).
// Steps are Bronze, Silver, Gold, Platinum; a feat has one step. Points per step: 5, 10, 25, 50; a feat 25 (rare ones 50).
const ACH_PTS = [5, 10, 25, 50];
const ACH = [
  // Blackjack (all five games)
  { id: 'bj-club', cat: 'bj', name: 'Twenty-One Club', desc: 'Get blackjacks', key: 'bj.bj', steps: [10, 100, 1000, 10000] },
  { id: 'bj-wins', cat: 'bj', name: 'Dealer’s Nightmare', desc: 'Win blackjack hands', key: 'bj.won', steps: [25, 250, 2500, 25000] },
  { id: 'bj-dbl', cat: 'bj', name: 'Double Trouble', desc: 'Win doubled hands', key: 'bj.dbl', steps: [10, 100, 1000, 5000] },
  { id: 'bj-split2', cat: 'bj', name: 'Split Decision', desc: 'Win every hand after a split', key: 'bj.split2', steps: [5, 50, 500, 2500] },
  { id: 'bj-split4', cat: 'bj', name: 'Split Personality', desc: 'Split to four hands and win all four', key: 'bj.split4', steps: [1], pts: 50 },
  { id: 'bj-six', cat: 'bj', name: 'Six-Card Wonder', desc: 'Win a hand holding six or more cards', key: 'bj.six', steps: [1] },
  { id: 'bj-real', cat: 'bj', name: 'The Real Blackjack', desc: 'Blackjack with the ace of spades and a black jack', key: 'bj.real', steps: [1], pts: 50 },
  { id: 'bj-ins', cat: 'bj', name: 'Covered', desc: 'Win an insurance bet', key: 'bj.ins', steps: [5, 25, 100, 500] },
  { id: 'bj-streak', cat: 'bj', name: 'Hot Shoe', desc: 'Win blackjack rounds in a row', kind: 'streak', key: 'bj.streak', steps: [5, 7, 10, 13] },
  { id: 'bj-free', cat: 'bj', name: 'Free Ride', desc: 'Win a hand with free money in it at Free Bet Blackjack', key: 'bj.free', steps: [10, 100, 1000, 5000] },
  { id: 'bj-p22', cat: 'bj', name: 'Push It', desc: 'Win the Push 22 side bet', key: 'bj.side.p22', steps: [1, 10, 50, 200] },
  { id: 'bj-match', cat: 'bj', name: 'Perfect Match', desc: 'Win Match the Dealer at Blackjack Match', key: 'bj.side.match', steps: [10, 100, 1000, 5000] },
  { id: 'bj-dx', cat: 'bj', name: 'Full Exposure', desc: 'Win hands at Double Exposure', key: 'bj.dx', steps: [25, 250, 2500, 25000] },
  { id: 'bj-ddm', cat: 'bj', name: 'Mad Doubler', desc: 'Double three times in one Double Down Madness hand and win', key: 'bj.ddm3', steps: [1], pts: 50 },
  // Ultimate Texas Hold'em
  { id: 'uth-wins', cat: 'uth', name: 'Hold’em Hero', desc: 'Win Ultimate Texas Hold’em hands', key: 'uth.won', steps: [25, 250, 2500, 25000] },
  { id: 'uth-4x', cat: 'uth', name: 'All In Early', desc: 'Win a 4× Play bet', key: 'uth.4x', steps: [10, 100, 1000, 5000] },
  { id: 'uth-river', cat: 'uth', name: 'River Rat', desc: 'Win after betting 1× on the river', key: 'uth.river', steps: [25, 250, 2500, 10000] },
  { id: 'uth-trips', cat: 'uth', name: 'Trips Tripper', desc: 'Win the Trips bet', key: 'uth.trips', steps: [10, 100, 1000, 5000] },
  { id: 'uth-quads', cat: 'uth', name: 'Quad Squad', desc: 'Make four of a kind', key: 'uth.quads', steps: [1, 5, 25, 100] },
  { id: 'uth-royal', cat: 'uth', name: 'Royal Treatment', desc: 'Make a royal flush', key: 'uth.royal', steps: [1], pts: 50 },
  // Three Card Poker
  { id: 'tcp-wins', cat: 'tcp', name: 'Three’s Company', desc: 'Win Three Card Poker hands', key: 'tcp.won', steps: [25, 250, 2500, 25000] },
  { id: 'tcp-pp', cat: 'tcp', name: 'Pair Plus Pro', desc: 'Win the Pair Plus bet', key: 'tcp.pp', steps: [10, 100, 1000, 5000] },
  { id: 'tcp-ab', cat: 'tcp', name: 'Ante Up', desc: 'Earn the Ante Bonus with a straight or better', key: 'tcp.ab', steps: [10, 100, 1000, 5000] },
  { id: 'tcp-six', cat: 'tcp', name: 'Six Pack', desc: 'Win the 6 Card Bonus with a full house or better', key: 'tcp.sixfh', steps: [1], pts: 25 },
  { id: 'tcp-mini', cat: 'tcp', name: 'Mini Royal', desc: 'Hold ace, king, queen of one suit', key: 'tcp.mini', steps: [1], pts: 50 },
  // Roulette
  { id: 'rou-straight', cat: 'rou', name: 'Straight Shooter', desc: 'Win straight-up bets', key: 'rou.straight', steps: [5, 50, 500, 2500] },
  { id: 'rou-even', cat: 'rou', name: 'Red or Black', desc: 'Win even-money bets', key: 'rou.even', steps: [25, 250, 2500, 25000] },
  { id: 'rou-doz', cat: 'rou', name: 'By the Dozen', desc: 'Win dozen or column bets', key: 'rou.dc', steps: [10, 100, 1000, 5000] },
  { id: 'rou-hot', cat: 'rou', name: 'Hot Number', desc: 'Win straight up on the hot number of the day', key: 'rou.hot', steps: [1, 5, 25, 100] },
  { id: 'rou-00', cat: 'rou', name: 'Double Zero Hero', desc: 'Win a straight-up bet on 00', key: 'rou.00', steps: [1], pts: 25 },
  { id: 'rou-circle', cat: 'rou', name: 'Full Circle', desc: 'Win straight up on every pocket, 0 and 00 included', kind: 'set', key: 'rou.pockets', steps: [38], pts: 50 },
  // Baccarat
  { id: 'bac-wins', cat: 'bac', name: 'Punto Banco', desc: 'Win baccarat coups', key: 'bac.won', steps: [25, 250, 2500, 25000] },
  { id: 'bac-nat', cat: 'bac', name: 'Natural Talent', desc: 'Win on a natural 8 or 9', key: 'bac.nat', steps: [10, 100, 1000, 5000] },
  { id: 'bac-tie', cat: 'bac', name: 'Tie Breaker', desc: 'Win a Tie bet', key: 'bac.tie', steps: [5, 25, 100, 500] },
  { id: 'bac-d7', cat: 'bac', name: 'Dragon Tamer', desc: 'Win the Dragon 7 at EZ Baccarat', key: 'bac.d7', steps: [1, 5, 25, 100] },
  { id: 'bac-p8', cat: 'bac', name: 'Panda Power', desc: 'Win the Panda 8 at EZ Baccarat', key: 'bac.p8', steps: [1, 5, 25, 100] },
  // Craps
  { id: 'craps-pass', cat: 'craps', name: 'Right Way', desc: 'Win Pass Line bets', key: 'craps.pass', steps: [10, 100, 1000, 5000] },
  { id: 'craps-hard', cat: 'craps', name: 'Hardway Hero', desc: 'Win hardway bets', key: 'craps.hard', steps: [5, 50, 500, 2500] },
  { id: 'craps-hand', cat: 'craps', name: 'Hot Hand', desc: 'Keep the dice for many rolls in one turn', kind: 'max', key: 'craps.hand', steps: [10, 20, 30, 50] },
  { id: 'craps-fire', cat: 'craps', name: 'Fire Starter', desc: 'Win the Fire Bet', key: 'craps.fire', steps: [1, 5, 25, 100] },
  // The newer card tables (2.6)
  { id: 'djw-won', cat: 'cards', name: 'Wild Thing', desc: 'Win hands of Deuces & Joker Wild', key: 'djw.won', steps: [10, 100, 1000, 5000] },
  { id: 'hcf-won', cat: 'cards', name: 'True Colors', desc: 'Win hands of High Card Flush', key: 'hcf.won', steps: [10, 100, 1000, 5000] },
  { id: 'hcf-six', cat: 'cards', name: 'Painted', desc: 'Hold six or seven cards of one suit in High Card Flush', key: 'hcf.six', steps: [1], pts: 50 },
  { id: 'pgp-won', cat: 'cards', name: 'Both Hands', desc: 'Win both hands at Pai Gow Poker', key: 'pgp.won', steps: [10, 100, 1000, 5000] },
  { id: 'smt-won', cat: 'cards', name: 'Safe Descent', desc: 'Come down from Summit Stud with a profit', key: 'smt.won', steps: [10, 100, 1000, 5000] },
  { id: 'smt-top', cat: 'cards', name: 'Summiteer', desc: 'Reach the summit in Summit Stud', key: 'smt.summit', steps: [1, 10, 100, 500] },
  // Summit Bingo (Dec 27): counted by the hall's referee, one game at a time
  { id: 'bingo-won', cat: 'bingo', name: 'Bingo!', desc: 'Win games at Summit Bingo', key: 'bingo.won', steps: [5, 50, 500, 2500] },
  { id: 'bingo-game', cat: 'bingo', name: 'Regular at the Hall', desc: 'Play games of bingo', key: 'bingo.game', steps: [25, 250, 2500, 10000] },
  { id: 'bingo-solo', cat: 'bingo', name: 'All Mine', desc: 'Win a bingo you don’t have to share', key: 'bingo.solo', steps: [3, 30, 300, 1500] },
  { id: 'bingo-cover', cat: 'bingo', name: 'Blackout', desc: 'Win a coverall', key: 'bingo.cover', steps: [1, 5, 25, 100] },
  { id: 'bingo-hard', cat: 'bingo', name: 'The Hard Way', desc: 'Win hardway games', key: 'bingo.hard', steps: [5, 25, 100, 400] },
  { id: 'bingo-book', cat: 'bingo', name: 'Full Book', desc: 'Play a whole session, all six pages', key: 'bingo.book', steps: [5, 25, 100, 300] },
  { id: 'bingo-hand', cat: 'bingo', name: 'By Hand', desc: 'Stamp numbers yourself', key: 'bingo.hand', steps: [500, 5000, 25000, 100000] },
  { id: 'bingo-lucky', cat: 'bingo', name: 'Lucky Number', desc: 'Get paid by your Lucky Ball ticket', key: 'bingo.lucky', steps: [1, 10, 50, 200] },
  { id: 'bingo-all', cat: 'bingo', name: 'Paper Trail', desc: 'Play every kind of bingo session', kind: 'set', key: 'bingo.sessions', steps: [7], pts: 25 },
  { id: 'bingo-pats', cat: 'bingo', name: 'Every Pattern', desc: 'Win once with every pattern in the book', kind: 'set', key: 'bingo.pats', steps: [15], pts: 75 },
  { id: 'bingo-four', cat: 'bingo', name: 'Hot Book', desc: 'Win four games in one session', key: 'bingo.four', steps: [1], pts: 50 },
  { id: 'bingo-quick', cat: 'bingo', name: 'Quick Draw', desc: 'Win the first game on a page in 12 balls or fewer', key: 'bingo.quick', steps: [1], pts: 25 },
  { id: 'bingo-c56', cat: 'bingo', name: 'Lights Out', desc: 'Win a coverall in 56 balls or fewer', key: 'bingo.c56', steps: [1], pts: 100 },
  { id: 'bingo-pot', cat: 'bingo', name: 'Pot Winner', desc: 'Win one of the hall’s growing pots', key: 'bingo.pot', steps: [1], pts: 100 },
  { id: 'bingo-pots', cat: 'bingo', name: 'Both Pots', desc: 'Win the Double Numbers pot and the Summit Pot', kind: 'set', key: 'bingo.pots', steps: [2], pts: 150 },
  // Slots (2.6): counted by the page after each spin (Ach.slot)
  { id: 'slot-spin', cat: 'slot', name: 'One More Spin', desc: 'Spin the slot machines', key: 'slot.spins', steps: [100, 1000, 10000, 50000] },
  { id: 'slot-bonus', cat: 'slot', name: 'Bonus Hunter', desc: 'Set off slot machine bonuses', key: 'slot.bonus', steps: [5, 50, 500, 2500] },
  { id: 'slot-jp', cat: 'slot', name: 'Jackpot Jar', desc: 'Win slot jackpots of any size', key: 'slot.jp', steps: [1, 10, 100, 500] },
  { id: 'slot-big', cat: 'slot', name: 'Monster Spin', desc: 'Win this many times your bet on one spin', kind: 'max', key: 'slot.best', steps: [20, 100, 500, 2000] },
  { id: 'slot-all', cat: 'slot', name: 'Grand Tour', desc: 'Play every slot machine on the floor', kind: 'set', key: 'slot.machines', steps: [7], pts: 25 },
  // The climb (2.8): levels gained over every climb, and prestiges
  { id: 'climb-lv', cat: 'climb', name: 'One More Level', desc: 'Gain levels, on every climb together', key: 'climb.lv', steps: [50, 250, 1000, 2500] },
  { id: 'climb-pr', cat: 'climb', name: 'Back to Base Camp', desc: 'Prestige', key: 'climb.pr', steps: [1, 5, 10, 25], top: true },
];
const ACH_CATS = { bj: 'Blackjack', uth: 'Ultimate Texas Hold’em', tcp: 'Three Card Poker', rou: 'Roulette', bac: 'Baccarat', craps: 'Craps', cards: 'Card tables', bingo: 'Summit Bingo', slot: 'Slots', climb: 'The climb' };
// Progress of one achievement from a player's tallies: { n, step (reached, -1 none), next, of, done }
function achProgress(a, T) {
  const v = a.kind === 'set' ? ((T.set && T.set[a.key]) || []).length : a.kind === 'max' ? (T.mx && T.mx[a.key]) || 0 : a.kind === 'streak' ? ((T.sk && T.sk[a.key]) || {}).best || 0 : (T.c && T.c[a.key]) || 0;
  let step = -1; a.steps.forEach((x, i) => { if (v >= x) step = i; });
  return { n: v, step, next: a.steps[step + 1], of: a.steps.length, done: step === a.steps.length - 1 };
}
const achPts = (a, step) => a.steps.length === 1 ? (a.pts || 25) : ACH_PTS[step] || 0;
// Claimed rewards (Dec 5, Danny: "give xp and money when you claim them, and scale with each tier"). Each step pays when you claim it,
// at the level you had when you earned it (so saving claims for later doesn't pay more): XP as a share of that level's cost, and cash in
// allowances (the challenges' unit; dailies pay 1-2.6, weeklies 5-12). Feats pay by their points (25 or 50).
const ACH_REWARD = { lvl: [.25, .5, 1, 2], cash: [1, 3, 8, 20], unit: 4, feat: { 25: [.5, 4], 50: [1, 8] } }; // cash in fours of the reward unit
function achReward(a, step, lvl) {
  lvl = Math.max(1, Math.min(LEVEL_MAX, lvl | 0) || 1);
  const [lk, ck] = a.steps.length === 1 ? (ACH_REWARD.feat[a.pts || 25] || ACH_REWARD.feat[25]) : [ACH_REWARD.lvl[step], ACH_REWARD.cash[step]];
  const cost = xpToReach(Math.min(LEVEL_MAX, lvl + 1)) - xpToReach(lvl) || xpToReach(LEVEL_MAX) - xpToReach(LEVEL_MAX - 1); // a level's XP (the top level uses the one before)
  return { xp: Math.round(cost * (lk || 0)), cash: tidy(rewardUnit(lvl) * ACH_REWARD.unit * (ck || 0)) };
}

/* ---- Prestige (Danny, Dec 25-27: "as many times as you can", 25 designed ranks, money resets, a 24-perk tree, "I think no raise") ----
   At level 100 a player may start over: the level goes back to 1 (and the games lock with it), and cash, chips, the Vault and the card's
   balance start over too. What stays: perks, unlocked games, cosmetics, achievements, the login streak and friends. Every prestige gives a
   rank whose six rewards open along that climb (levels 1, 20, 40, 60, 80 and 100), one perk coin and one unlock token, and nothing else: no
   XP boost, no cash boost, no prize. After the 25th there is no end: the number goes on, and so do the coins and tokens.
   Ranks: name, title, family (0 metals, 1 gems, 2 elements, 3 sky, 4 legends), colours [main, light, dark]. */
const PRESTIGE = {
  open: true,
  at: { p: 1, t: 20, n: 40, b: 60, g: 80, w: 100 }, // when each piece of a rank's set opens
  ranks: [
    ['Bronze', 'First Ascent', 0, '#d08a50', '#ffd0a0', '#4a2410'], ['Silver', 'Silver Lining', 0, '#b9c4d4', '#ffffff', '#2c3442'], ['Gold', 'Gold Standard', 0, '#f0b83e', '#fff0b0', '#4a3006'], ['Rose Gold', 'Rose Royalty', 0, '#eaa08c', '#ffe4da', '#4a1c18'], ['Platinum', 'Platinum Status', 0, '#a8d0e4', '#f4fcff', '#1a3644'],
    ['Amethyst', 'Violet Hour', 1, '#9a4cf0', '#e2c4ff', '#250650'], ['Sapphire', 'Blue Chip', 1, '#2f6cff', '#b4d0ff', '#061c56'], ['Emerald', 'Emerald Eyes', 1, '#12b866', '#b0ffd4', '#033a20'], ['Ruby', 'Red Hot', 1, '#f0243c', '#ffb8c0', '#4c0410'], ['Diamond', 'Diamond Hands', 1, '#bfe8ff', '#ffffff', '#1a3a56'],
    ['Frost', 'Ice in the Veins', 2, '#7ed4ff', '#f0fbff', '#0c3452'], ['Storm', 'Storm Chaser', 2, '#7c9cff', '#e4ecff', '#0e1638'], ['Ember', 'Playing with Fire', 2, '#ff6a1c', '#ffd890', '#3a0e04'], ['Tide', 'High Tide', 2, '#2cd0d0', '#dcfffa', '#033a48'], ['Eclipse', 'Total Eclipse', 2, '#ffa43a', '#ffe8c0', '#1a0608'],
    ['Comet', 'Shooting Star', 3, '#5cb4ff', '#eaf8ff', '#06183c'], ['Nebula', 'Stardust', 3, '#f05cd8', '#ffd4f4', '#2a0838'], ['Aurora', 'Northern Light', 3, '#3cf0a0', '#d4ffe8', '#042c2c'], ['Solar', 'Solar Flare', 3, '#ffae1c', '#fff4b8', '#4a1000'], ['Galaxy', 'Out of This World', 3, '#a58cff', '#f0e4ff', '#120a34'],
    ['Champion', 'Grand Champion', 4, '#f0283c', '#ffe08a', '#3c0408'], ['Titan', 'Titan of the Tables', 4, '#ffc24a', '#fff0c0', '#0e0e12'], ['Mythic', 'The Myth', 4, '#ff3c78', '#ffd0a8', '#34041c'], ['Ascendant', 'Above It All', 4, '#ffd98a', '#ffffff', '#5a4420'], ['Immortal', 'The Immortal', 4, '#c8b4ff', '#ffffff', '#0a0614'],
  ].map(([name, title, fam, c, l, d], i) => ({ n: i + 1, name, title, fam, c, l, d })),
};
const PR_MAX = PRESTIGE.ranks.length, prCount = pr => Math.max(0, Math.floor(+pr || 0));
const prRank = pr => prCount(pr) ? PRESTIGE.ranks[Math.min(prCount(pr), PR_MAX) - 1] : null; // the rank you wear; past the 25th you stay Immortal
// The perk tree (Danny, Dec 26: "24 perk tree", one coin per prestige; Dec 27: "no raise", so the perks are all that makes you stronger).
// Four boughs of six, each bought from the bottom up. No perk ever touches the odds of a game. Ids A1-A6, B1-B6, C1-C6, D1-D6.
const PERKS = [
  { id: 'A', name: 'Bankroll', line: 'Start richer and get paid more', col: '#1fd07a', perks: [
    ['Head Start', 'Every climb starts with $50,000 instead of $1,000.', 'Buy it and the extra $49,000 is yours right away.'],
    ['Bigger Allowance', 'Your hourly allowance pays 50% more.'],
    ['Payday', 'Every level-up pays 50% more cash.'],
    ['Deep Pockets', 'Every climb starts with $500,000.', 'Buy it and the extra $450,000 is yours right away.'],
    ['Big Milestones', 'The prizes at levels 5, 10, 15, 25, 35, 50, 65, 75, 90 and 100 pay double.'],
    ['Old Money', 'Every climb starts with $5 million.', 'Buy it and the extra $4.5 million is yours right away.']] },
  { id: 'B', name: 'Reputation', line: 'Sit at bigger tables sooner', col: '#a566ff', perks: [
    ['Good Name', 'You need 15% less money to sit down at any stage.'],
    ['Good Credit', 'Your credit line doubles, and the borrowing fee drops from 10% to 5%.'],
    ['Trusted Guest', 'You need 25% less money to sit down at any stage.', 'This replaces Good Name’s 15%.'],
    ['High Limit', 'The biggest bet doubles for you at every table and every slot machine.', 'Only the size of the bet changes, never the odds. Poker isn’t affected.'],
    ['Perfect Credit', 'Your credit line is four times its normal size, and borrowing is free.', 'This replaces Good Credit.'],
    ['House Legend', 'You need 40% less money to sit down at any stage.', 'Stage 10 drops from $2.5 billion to $1.5 billion.']] },
  { id: 'C', name: 'Trail', line: 'Climb faster and open games sooner', col: '#45b8ff', perks: [
    ['Quick Study', 'You earn 20% more XP from everything.'],
    ['Extra Token', 'One more unlock token, the moment you buy it.'],
    ['Local Guide', 'Every climb starts at level 20, with eight games already open.', 'Below level 20 when you buy it? You move up right away. Skipped levels don’t pay their cash.'],
    ['Warm-up', 'Your first 20 wins each day pay double XP.'],
    ['Sharp Mind', 'You earn 40% more XP from everything.', 'This replaces Quick Study’s 20%.'],
    ['Master Key', 'Three more unlock tokens, the moment you buy it.']] },
  { id: 'D', name: 'Owner', line: 'A piece of the casino pays you', col: '#ff5a4a', perks: [
    ['First Share', 'You own a small piece of the casino. It pays half your hourly allowance for every hour you play.', 'Paid in small amounts every 10 minutes at a table or machine.'],
    ['Night Shift', 'Your share keeps paying while you’re away, for up to 3 hours a day.'],
    ['Bigger Share', 'Your share pays twice as much: a full hourly allowance for every hour.'],
    ['Round the Clock', 'Your share pays for up to 6 hours a day while you’re away.'],
    ['Victory Lap', 'At level 100 your share pays triple until you prestige.'],
    ['Majority Owner', 'Your share pays three times what the first one did, and your name goes up on the lodge.']] },
];
const PERK_IDS = PERKS.flatMap(b => b.perks.map((_, i) => b.id + (i + 1)));
const hasPerk = (list, id) => Array.isArray(list) && list.includes(id);
// What someone may own: one coin per prestige, each bough from the bottom up. With all 24, a coin turns the tree gold ('gold'); after that each coin gilds one perk ('g:A1').
function cleanPerks(list, pr) {
  const out = []; for (const x of Array.isArray(list) ? list.slice(0, 80) : []) { if (out.length >= prCount(pr)) break; const id = String(x); if (!out.includes(id) && perkOpen(out, id)) out.push(id); } return out;
}
function perkOpen(have, id) { // can this one be bought next, with these already owned?
  if (have.includes(id)) return false; if (id === 'gold') return PERK_IDS.every(k => have.includes(k)); if (id.startsWith('g:')) return have.includes('gold') && PERK_IDS.includes(id.slice(2));
  return PERK_IDS.includes(id) && (id[1] === '1' || have.includes(id[0] + (id[1] - 1)));
}
const coinsLeft = (perks, pr) => prCount(pr) - cleanPerks(perks, pr).length;
const perkInfo = id => { const b = PERKS.find(x => x.id === id[0]), p = b && b.perks[id[1] - 1]; return p ? { id, bough: b, n: +id[1], name: p[0], text: p[1], more: p[2] || '' } : null; };
// What the perks do, one small function each
const startCash = perks => hasPerk(perks, 'A6') ? 5e6 : hasPerk(perks, 'A4') ? 5e5 : hasPerk(perks, 'A1') ? 5e4 : PROG.start;
const needOff = perks => hasPerk(perks, 'B6') ? .4 : hasPerk(perks, 'B3') ? .25 : hasPerk(perks, 'B1') ? .15 : 0;
const maxMul = perks => hasPerk(perks, 'B4') ? 2 : 1;
const xpMul = perks => hasPerk(perks, 'C5') ? 1.4 : hasPerk(perks, 'C1') ? 1.2 : 1;
const startLevel = perks => hasPerk(perks, 'C3') ? 20 : 1;
const warmWins = perks => hasPerk(perks, 'C4') ? 20 : 0;
const sharePay = (lvl, perks) => !hasPerk(perks, 'D1') ? 0 : allowance(lvl, perks) * (hasPerk(perks, 'D6') ? 1.5 : hasPerk(perks, 'D3') ? 1 : .5) * (hasPerk(perks, 'D5') && lvl >= LEVEL_MAX ? 3 : 1); // an hour of play
const shareAway = perks => hasPerk(perks, 'D4') ? 6 : hasPerk(perks, 'D2') ? 3 : 0; // hours a day it pays while you're gone
// Unlock tokens: one per prestige, and four more from the Trail bough. Each keeps one game open for good, whatever your level (saved in `keys`).
// Once every game is open, a token gives one of them a gold sign ('gold:<game>'), just for looks. (Stages have no locks: they only ask for money.)
const tokenCount = (pr, perks) => prCount(pr) + (hasPerk(perks, 'C2') ? 1 : 0) + (hasPerk(perks, 'C6') ? 3 : 0);
// Bingo is one unlock: a single token keeps every session of the hall open.
const canUnlock = id => id === 'bingo' || (PROG.games[id] > 1 && !id.startsWith('bingo:') && !PROG.closed.includes(id.split(':')[0]));
const BINGO_ALL = Math.max(...Object.keys(PROG.games).filter(k => k.startsWith('bingo:')).map(k => PROG.games[k])); // the level that has every session open
const keyList = () => Object.keys(PROG.games).filter(canUnlock).sort((a, b) => PROG.games[a] - PROG.games[b]);
function cleanKeys(list, pr, perks) { // known games only, never more than the tokens earned
  const out = [], n = tokenCount(pr, perks), all = keyList(); for (const x of Array.isArray(list) ? list.slice(0, 80) : []) { if (out.length >= n) break; const id = String(x); if (out.includes(id)) continue; if (canUnlock(id) || (id.startsWith('gold:') && all.includes(id.slice(5)) && all.every(k => out.includes(k)))) out.push(id); } return out;
}
const keysLeft = (list, pr, perks) => tokenCount(pr, perks) - cleanKeys(list, pr, perks).length;

// ---- Cosmetics (2.0, roadmap phase 3): things you earn and show off, never an advantage ----
// how: { lvl } a level, { ach, step } an achievement step (0 Bronze .. 3 Platinum, 0 for a one-time feat), { pts } achievement points.
// Items without `how` are owned from the start. Ids are short because they travel with every seat ({b, t, n, g}).
const COS_TYPES = { p: 'Profile pictures', b: 'Avatar borders', t: 'Titles', n: 'Nameplates', g: 'Profile backgrounds', w: 'Win effects', k: 'Bingo ink', s: 'Bingo stamps' };
const COS = {
  b: [
    { id: 'none', name: 'No border', r: 0 },
    { id: 'bronze', name: 'Bronze ring', r: 0, how: { lvl: 5 } },
    { id: 'silver', name: 'Silver ring', r: 1, how: { lvl: 15 } },
    { id: 'sapphire', name: 'Sapphire ring', r: 1, how: { lvl: 25 } },
    { id: 'gold', name: 'Gold ring', r: 2, how: { lvl: 35 } },
    { id: 'plat', name: 'Platinum ring', r: 3, how: { lvl: 65 } },
    { id: 'aurora', name: 'Aurora', r: 3, how: { lvl: 50 } },
    { id: 'galaxy', name: 'Galaxy', r: 3, how: { lvl: 75 } },
    { id: 'diamond', name: 'Diamond ring', r: 4, how: { lvl: 100 } },
    { id: 'emerald', name: 'Emerald ring', r: 1, how: { pts: 250 } },
    { id: 'ruby', name: 'Ruby ring', r: 2, how: { pts: 1000 } },
    { id: 'prism', name: 'Prismatic', r: 4, how: { pts: 3000 } },
    { id: 'royal', name: 'Royal ring', r: 2, how: { ach: 'uth-royal', step: 0 } },
    { id: 'fire', name: 'Fire ring', r: 3, how: { ach: 'slot-bonus', step: 2, or: ['craps-fire', 2] } },
    { id: 'jade', name: 'Jade dragon ring', r: 2, how: { ach: 'slot-jp', step: 2, or: ['bac-d7', 2] } },
    { id: 'ember', name: 'Ember ring', r: 1, how: { streak: 7 } }, { id: 'flame', name: 'Eternal flame', r: 3, how: { streak: 30 } }, { id: 'phoenix', name: 'Phoenix', r: 4, how: { streak: 100 } },
    { id: 'coil', name: 'Copper coil', r: 1, how: { dch: 10 } }, { id: 'clock', name: 'Clockwork', r: 2, how: { dch: 50 } },
    { id: 'marquee', name: 'Marquee lights', r: 3, how: { wch: 10 } }, { id: 'vegas', name: 'Neon Vegas', r: 4, how: { wch: 52 } },
    { id: 'clover', name: 'Lucky clover', r: 2, how: { wins: 1000 } }, { id: 'thunder', name: 'Thunderstrike', r: 3, how: { wins: 10000 } },
    { id: 'deep', name: 'Deep sea', r: 3, how: { big: 1e6 } }, { id: 'midas', name: 'Midas touch', r: 4, how: { big: 1e8 } },
  ],
  t: [
    { id: 'none', name: 'No title', r: 0 },
    { id: 'new', name: 'Newcomer', r: 0 },
    { id: 'reg', name: 'Regular', r: 0, how: { lvl: 10 } },
    { id: 'high', name: 'High Roller', r: 1, how: { lvl: 15 } },
    { id: 'climber', name: 'Climber', r: 1, how: { lvl: 25 } },
    { id: 'mega', name: 'Mega Millionaire', r: 2, how: { lvl: 35 } },
    { id: 'seeker', name: 'Summit Seeker', r: 2, how: { lvl: 50 } },
    { id: 'pres', name: 'The President', r: 3, how: { lvl: 65 } },
    { id: 'apexp', name: 'Apex Predator', r: 3, how: { lvl: 75 } },
    { id: 'legend', name: 'Living Legend', r: 4, how: { lvl: 100 } },
    { id: 'night', name: 'Dealer’s Nightmare', r: 1, how: { ach: 'bj-wins', step: 1 } },
    { id: 'split', name: 'Split Personality', r: 3, how: { ach: 'bj-split4', step: 0 } },
    { id: 'six', name: 'Six-Card Wonder', r: 2, how: { ach: 'bj-six', step: 0 } },
    { id: 'mad', name: 'Mad Doubler', r: 3, how: { ach: 'bj-ddm', step: 0 } },
    { id: 'river', name: 'River Rat', r: 1, how: { ach: 'uth-river', step: 1 } },
    { id: 'royalty', name: 'Royalty', r: 3, how: { ach: 'uth-royal', step: 0 } },
    { id: 'mini', name: 'Mini Royal', r: 3, how: { ach: 'tcp-mini', step: 0 } },
    { id: 'shooter', name: 'Straight Shooter', r: 1, how: { ach: 'rou-straight', step: 1 } },
    { id: 'zero', name: 'Double Zero Hero', r: 2, how: { ach: 'rou-00', step: 0 } },
    { id: 'tamer', name: 'Dragon Tamer', r: 2, how: { ach: 'slot-jp', step: 1, or: ['bac-d7', 1] } },
    { id: 'hard', name: 'Wild Card', r: 1, how: { ach: 'djw-won', step: 1, or: ['craps-hard', 1] } },
    { id: 'hot', name: 'Hot Hand', r: 2, how: { ach: 'pgp-won', step: 1, or: ['craps-hand', 1] } },
    { id: 'coll', name: 'Collector', r: 2, how: { pts: 1500 } },
    { id: 'fame', name: 'Hall of Famer', r: 3, how: { pts: 3000 } },
    { id: 'early', name: 'Early Bird', r: 1, how: { streak: 7 } }, { id: 'devoted', name: 'Devoted', r: 2, how: { streak: 30 } }, { id: 'unbreak', name: 'Unbreakable', r: 4, how: { streak: 100 } },
    { id: 'grind', name: 'Grinder', r: 1, how: { dch: 25 } }, { id: 'chall', name: 'Challenger', r: 2, how: { wch: 10 } }, { id: 'champ', name: 'Season Champion', r: 4, how: { wch: 52 } },
    { id: 'fish', name: 'Big Fish', r: 2, how: { big: 1e5 } }, { id: 'whale', name: 'The Whale', r: 3, how: { big: 1e6 } }, { id: 'midas', name: 'King Midas', r: 4, how: { big: 1e8 } },
    { id: 'shark', name: 'Card Shark', r: 3, how: { wins: 5000 } }, { id: 'tourist', name: 'Grand Tourist', r: 2, how: { games: 8 } },
  ],
  n: [
    { id: 'classic', name: 'Classic', r: 0 },
    { id: 'felt', name: 'Green felt', r: 0, how: { lvl: 8 } },
    { id: 'walnut', name: 'Walnut', r: 1, how: { lvl: 20 } },
    { id: 'sapphire', name: 'Sapphire', r: 1, how: { lvl: 25 } },
    { id: 'carbon', name: 'Carbon fibre', r: 2, how: { lvl: 30 } },
    { id: 'marble', name: 'Marble', r: 2, how: { lvl: 40 } },
    { id: 'aurora', name: 'Aurora', r: 3, how: { lvl: 50 } },
    { id: 'gold', name: 'Gold leaf', r: 3, how: { lvl: 65 } },
    { id: 'cosmos', name: 'Cosmos', r: 3, how: { lvl: 75 } },
    { id: 'onyx', name: 'Black diamond', r: 4, how: { lvl: 100 } },
    { id: 'neon', name: 'Neon', r: 2, how: { pts: 500 } },
    { id: 'prism', name: 'Prismatic', r: 4, how: { pts: 3000 } },
    { id: 'lucky', name: 'Lucky red', r: 1, how: { ach: 'rou-hot', step: 1 } },
    { id: 'jade', name: 'Jade', r: 2, how: { ach: 'hcf-won', step: 1, or: ['bac-p8', 1] } },
    { id: 'velvet', name: 'Velvet rope', r: 2, how: { streak: 14 } }, { id: 'phoenix', name: 'Phoenix', r: 4, how: { streak: 100 } },
    { id: 'circuit', name: 'Circuit', r: 2, how: { dch: 50 } }, { id: 'marquee', name: 'Marquee', r: 3, how: { wch: 10 } }, { id: 'vegas', name: 'Neon Vegas', r: 4, how: { wch: 52 } },
    { id: 'molten', name: 'Molten gold', r: 3, how: { big: 1e6 } },
  ],
  g: [
    { id: 'summit', name: 'Summit', r: 0 },
    { id: 'main', name: 'Main floor', r: 0, how: { lvl: 3 } },
    { id: 'high', name: 'High Roller room', r: 1, how: { lvl: 15 } },
    { id: 'salon', name: 'Mega salon', r: 2, how: { lvl: 35 } },
    { id: 'pres', name: 'Presidential Suite', r: 3, how: { lvl: 65 } },
    { id: 'dragon', name: 'Jade Dragon', r: 1, how: { lvl: 4 } },
    { id: 'fire', name: 'Firecracker Festival', r: 1, how: { lvl: 10 } },
    { id: 'goal', name: 'Turbo Strikers', r: 1, how: { lvl: 13 } },
    { id: 'poker', name: 'Poker room', r: 1, how: { lvl: 14 } },
    { id: 'aurora', name: 'Northern lights', r: 3, how: { lvl: 50 } }, { id: 'stars', name: 'Night watch', r: 3, how: { streak: 30 } },
    { id: 'neon', name: 'Neon strip', r: 3, how: { wch: 10 } }, { id: 'goldrush', name: 'Gold rush', r: 3, how: { big: 1e7 } },
    { id: 'storm', name: 'Summit storm', r: 4, how: { wins: 10000 } }, { id: 'dragonfire', name: 'Dragonfire', r: 4, how: { ach: 'slot-jp', step: 3, or: ['bac-d7', 3] } },
  ],
  p: [
    { id: 'none', name: 'Your avatar', r: 0 },
    { id: 'ace', name: 'Ace of Spades', r: 1, how: { ach: 'bj-club', step: 0 } }, { id: 'dice', name: 'Lucky dice', r: 1, how: { ach: 'smt-won', step: 0, or: ['craps-pass', 0] } },
    { id: 'chest', name: 'Treasure', r: 1, how: { dch: 10 } }, { id: 'bandit', name: 'One-armed bandit', r: 1, how: { lvl: 8 } },
    { id: 'crown', name: 'The Crown', r: 2, how: { lvl: 30 } }, { id: 'lion', name: 'Lion’s share', r: 2, how: { wins: 1000 } }, { id: 'wolf', name: 'Lone wolf', r: 2, how: { streak: 14 } },
    { id: 'shark', name: 'Card shark', r: 2, how: { ach: 'bj-wins', step: 2 } }, { id: 'eagle', name: 'High flyer', r: 2, how: { lvl: 45 } }, { id: 'rocket', name: 'To the moon', r: 2, how: { wch: 5 } },
    { id: 'royal', name: 'Royal flush', r: 2, how: { ach: 'uth-royal', step: 0 } },
    { id: 'dragon', name: 'Twin dragons', r: 3, how: { lvl: 60 } }, { id: 'diamond', name: 'Flawless', r: 3, how: { pts: 2000 } }, { id: 'whale', name: 'The Whale', r: 3, how: { big: 1e6 } },
    { id: 'skull', name: 'King of bones', r: 3, how: { ach: 'bj-streak', step: 3 } }, { id: 'pegasus', name: 'Pegasus', r: 3, how: { wch: 26 } },
    { id: 'galaxy', name: 'Galaxy', r: 4, how: { lvl: 90 } }, { id: 'unicorn', name: 'Unicorn', r: 4, how: { ach: 'rou-circle', step: 0 } },
    { id: 'griffin', name: 'Griffin', r: 4, how: { streak: 100 } }, { id: 'jewels', name: 'Crown jewels', r: 4, how: { lvl: 100 } },
  ],
  w: [
    { id: 'none', name: 'No effect', r: 0 },
    { id: 'sparkle', name: 'Sparkles', r: 1, how: { lvl: 7 } }, { id: 'confetti', name: 'Confetti', r: 1, how: { lvl: 12 } },
    { id: 'chips', name: 'Chip shower', r: 2, how: { lvl: 22 } }, { id: 'fireworks', name: 'Fireworks', r: 2, how: { wch: 5 } },
    { id: 'lightning', name: 'Lightning', r: 3, how: { wins: 2500 } }, { id: 'jade', name: 'Dragon’s breath', r: 3, how: { lvl: 60 } }, { id: 'aurora', name: 'Aurora', r: 3, how: { streak: 30 } },
    { id: 'supernova', name: 'Supernova', r: 4, how: { lvl: 100 } }, { id: 'midas', name: 'Midas rain', r: 4, how: { big: 1e6 } },
  ],
  // the bingo dauber: its ink and the shape it stamps (Dec 27). Everybody at the hall sees yours on your cards when you win
  k: [
    { id: 'blue', name: 'Blue ink', r: 0 }, { id: 'red', name: 'Red ink', r: 0, how: { lvl: 5 } }, { id: 'green', name: 'Green ink', r: 0, how: { lvl: 15 } }, { id: 'violet', name: 'Violet ink', r: 1, how: { lvl: 25 } }, { id: 'orange', name: 'Orange ink', r: 1, how: { lvl: 35 } }, { id: 'teal', name: 'Teal ink', r: 1, how: { lvl: 50 } },
    { id: 'glitter', name: 'Glitter ink', r: 3, how: { ach: 'bingo-cover', step: 2 } }, { id: 'gold', name: 'Gold ink', r: 4, how: { ach: 'bingo-pot', step: 0 } }, { id: 'prism', name: 'Every-ball ink', r: 4, how: { ach: 'bingo-pats', step: 0 } },
  ],
  s: [
    { id: 'round', name: 'Round stamp', r: 0 }, { id: 'star', name: 'Star stamp', r: 1, how: { ach: 'bingo-won', step: 1 } }, { id: 'peak', name: 'Mountain stamp', r: 2, how: { ach: 'bingo-cover', step: 1 } }, { id: 'paw', name: 'Paw print stamp', r: 2, how: { ach: 'bingo-hand', step: 1 } }, { id: 'flake', name: 'Snowflake stamp', r: 3, how: { ach: 'bingo-won', step: 2 } },
  ],
};
for (const R of PRESTIGE.ranks) { // each rank's set: how { pr, at } = the prestige it belongs to and the level it opens on that climb
  const rar = [1, 2, 3, 3, 4][R.fam], add = (k, name) => COS[k].push({ id: 'x' + R.n, name, r: rar, rk: R.n, how: { pr: R.n, at: PRESTIGE.at[k] } });
  add('p', R.name + ' badge'); add('t', R.title); add('n', R.name); add('b', R.name + ' frame'); add('g', R.name); add('w', R.name + ' burst');
}
// The cosmic sets (Dec 27): never earned, only given by hand. how: { gift: '<type>:<id>' }; the server signs every gift, so nobody can put
// one on by editing their save (Lobby.giftOf). Players don't see them listed until they own one. Art: art/cosmos.py.
const COSMIC = [
  { id: 'dhole', name: 'Event Horizon', title: 'Singularity', c: '#ff9a3c', l: '#ffe3b8', d: '#2a0a4a', line: 'Light bends round it' },
  { id: 'dnova', name: 'Hypernova', title: 'Big Bang', c: '#ff4f9a', l: '#aee9ff', d: '#3a0626', line: 'A star at the moment it goes' },
  { id: 'dwhale', name: 'Star Leviathan', title: 'Star Leviathan', c: '#4fd8ff', l: '#e8c8ff', d: '#06283f', line: 'A whale with the night sky inside it' },
  { id: 'dtess', name: 'The Fourth Dimension', title: 'Fourth Dimension', c: '#b48cff', l: '#c9fff4', d: '#1a0b3f', line: 'A cube with one direction too many' },
  { id: 'dufo', name: 'First Contact', title: 'Not From Here', c: '#3ff0a8', l: '#e3d1ff', d: '#04261b', line: 'They came for your chips' },
  { id: 'darch', name: 'The Architect', title: 'The Architect', c: '#ffc861', l: '#cfe0ff', d: '#0b1440', line: 'A world in the middle of being drawn' },
];
const COSMIC_T = ['p', 'b', 't', 'n', 'g', 'w', 'k', 's'], isCosmic = id => COSMIC.some(x => x.id === id);
for (const R of COSMIC) { const add = (k, name) => COS[k].push({ id: R.id, name, r: 5, dev: 1, how: { gift: k + ':' + R.id } }); add('p', R.name); add('t', R.title); add('n', R.name); add('b', R.name + ' frame'); add('g', R.name); add('w', R.name); }
COS.t.push({ id: 'dtx', name: 'A title of your own', r: 5, dev: 1, how: { gift: 't:dtx' } }); // its words travel in the gift itself ('tx:<words>')
COS.k.push({ id: 'dstar', name: 'Starlight ink', r: 5, dev: 1, how: { gift: 'k:dstar' } }); COS.s.push({ id: 'dufo', name: 'Saucer stamp', r: 5, dev: 1, how: { gift: 's:dufo' } }, { id: 'dplanet', name: 'Ringed planet stamp', r: 5, dev: 1, how: { gift: 's:dplanet' } });
const cosmicSet = id => ['dufo', 'dwhale', 'dhole'].includes(id) ? ownSet(id).concat('e:' + id) : ownSet(id); // everything in one set
const ownSet = id => Object.keys(COS).filter(k => COS[k].some(x => x.id === id && x.dev)).map(k => k + ':' + id).concat(id === 'dtess' ? ['k:dstar'] : id === 'darch' ? ['s:dplanet'] : []);
const GIFT_ALL = Object.keys(COS).flatMap(k => COS[k].filter(x => x.dev && x.id !== 'dtx').map(x => k + ':' + x.id));
const giftKnown = g => GIFT_ALL.includes(g) || g === 't:dtx' || /^tx:.{1,24}$/.test(g), giftTx = list => { const x = (list || []).find(g => g.startsWith('tx:')); return x ? x.slice(3) : ''; };
const COS_DEFAULT = { p: 'none', b: 'none', t: 'new', n: 'classic', g: 'summit', w: 'none', k: 'blue', s: 'round' };
const cosItem = (type, id) => (COS[type] || []).find(x => x.id === id) || null;
// own = { level, got (achievement id -> step reached), pts }
function cosOwned(it, own) {
  if (!it) return false; return howOK(it.how, own);
}
// What a seat may show: known ids only, and nothing above the level the player reports (achievement items are trusted
// like the level itself until accounts exist). Bots and anyone without a choice get the defaults.
function cleanCos(c, lvl, pr, gift) {
  const out = {}, own = { level: lvl || 1, pr: prCount(pr), gift: gift || [] }; c = c && typeof c === 'object' ? c : {};
  for (const k of Object.keys(COS)) { const it = cosItem(k, String(c[k] || '')); out[k] = it && !(it.how && (it.how.lvl || it.how.pr || it.how.gift) && !howOK(it.how, own)) ? it.id : COS_DEFAULT[k]; }
  if (out.t === 'dtx') { out.tx = giftTx(own.gift); if (!out.tx) out.t = COS_DEFAULT.t; }
  return out;
}
// The best level rewards for a level (bots dress by their level)
function cosForLevel(lvl) {
  const out = {}; for (const k of Object.keys(COS)) { let best = COS_DEFAULT[k], bl = 0; for (const it of COS[k]) if (it.how && it.how.lvl && it.how.lvl <= lvl && it.how.lvl > bl && k !== 'g' && k !== 'p' && k !== 'w') { best = it.id; bl = it.how.lvl; } out[k] = best; }
  return out;
}
// Cosmetic rewards that open exactly at a level (for the level-up banner and the climb)
// (once you've prestiged the ordinary level rewards are already yours, and the levels open that rank's set instead)
const cosAt = (lvl, pr) => { const o = [], n = prCount(pr); for (const k of Object.keys(COS)) for (const it of COS[k]) if (it.how && (n ? it.how.pr === n && it.how.at === lvl : it.how.lvl === lvl)) o.push({ type: k, id: it.id, name: it.name }); return o; };

// Every cash reward goes by your LEVEL and nothing else (Danny, Dec 26: "just based off of level, never stage"). It is counted in one unit that
// grows ten times over every 24 levels: his own curve for the allowance ($250 an hour at level 1, about $1,000 at 15, $2,500 at 25), which is three units.
const rewardUnit = lvl => 250 / 3 * Math.pow(10, (Math.max(1, Math.min(LEVEL_MAX, lvl | 0)) - 1) / 24);
const allowance = (lvl, perks) => tidy(rewardUnit(lvl) * 3 * (hasPerk(perks, 'A2') ? 1.5 : 1));
const comeback = lvl => tidy(rewardUnit(lvl));

// ---- Rewards 2.0 (Dec 5): rarities, more ways to earn, pictures, win effects, emotes, trophies, challenges, streaks, milestones ----
// Rarity: 0 Common, 1 Rare, 2 Epic, 3 Legendary (animated), 4 Mythic (animated, the rarest things you can earn), 5 Cosmic (only ever given).
const RARITY = [{ k: 'common', name: 'Common' }, { k: 'rare', name: 'Rare' }, { k: 'epic', name: 'Epic' }, { k: 'legendary', name: 'Legendary' }, { k: 'mythic', name: 'Mythic' }, { k: 'cosmic', name: 'Cosmic' }];
// More ways to earn things: { streak } best login streak in days, { dch } / { wch } daily / weekly challenges completed,
// { big } biggest profit in one round, { wins } winning rounds, { games } different games played.
function howOK(h, own) {
  if (!h) return true; own = own || {}; if (h.gift) return !!own.gift && own.gift.includes(h.gift);
  if (h.pr) return (own.pr || 0) > h.pr || ((own.pr || 0) === h.pr && (own.level || 1) >= h.at);
  if (h.lvl) return (own.pr || 0) > 0 || (own.level || 1) >= h.lvl; // a prestige keeps everything the first climb opened
  if (h.pts) return (own.pts || 0) >= h.pts;
  if (h.ach) { const at = (id, st) => { const g = own.got && own.got[id]; return g != null && g >= (st || 0); }; return at(h.ach, h.step) || !!(h.or && at(h.or[0], h.or[1])); } // or: the same reward earned at a game that has left the floor
  for (const k of ['streak', 'dch', 'wch', 'big', 'wins', 'games']) if (h[k] != null) return (own[k] || 0) >= h[k];
  return false;
}
const EMOTES = [
  { id: 'gg', name: 'GG', r: 0 }, { id: 'nice', name: 'Nice', r: 0 }, { id: 'fire', name: 'On fire', r: 0 }, { id: 'wow', name: 'Starstruck', r: 0 },
  { id: 'luck', name: 'Good luck', r: 0 }, { id: 'ouch', name: 'Heartbreak', r: 0 }, { id: 'lol', name: 'Cackle', r: 0, how: { lvl: 3 } }, { id: 'money', name: 'Take my money', r: 0, how: { lvl: 5 } },
  { id: 'rain', name: 'Make it rain', r: 1, how: { lvl: 12 } }, { id: 'dice', name: 'Roll ’em', r: 1, how: { ach: 'slot-spin', step: 1, or: ['craps-pass', 1] } },
  { id: 'crown', name: 'Bow down', r: 2, how: { lvl: 25 } }, { id: 'rocket', name: 'Liftoff', r: 2, how: { wch: 3 } }, { id: 'dragon', name: 'Dragon roar', r: 2, how: { lvl: 40 } },
  { id: 'whale', name: 'Whale alert', r: 3, how: { big: 1e6 } }, { id: 'shock', name: 'Shocker', r: 3, how: { wins: 2500 } }, { id: 'jackpot', name: 'Jackpot', r: 3, how: { wch: 20 } }, { id: 'ice', name: 'Ice cold', r: 3, how: { lvl: 75 } },
  { id: 'champ', name: 'Champion', r: 4, how: { wch: 52 } }, { id: 'ggm', name: 'Mythic GG', r: 4, how: { lvl: 100 } },
  { id: 'dufo', name: 'Beam me up', r: 5, dev: 1, art: 'cz-ufo', how: { gift: 'e:dufo' } }, { id: 'dwhale', name: 'Star whale', r: 5, dev: 1, art: 'cz-whale', how: { gift: 'e:dwhale' } }, { id: 'dhole', name: 'Swallowed whole', r: 5, dev: 1, art: 'cz-hole', how: { gift: 'e:dhole' } },
];
GIFT_ALL.push(...EMOTES.filter(x => x.dev).map(x => 'e:' + x.id));
const TROPHIES = [
  { id: 'bg56', name: 'The Golden Dauber', r: 3, how: { ach: 'bingo-c56', step: 0 } }, { id: 'bgpots', name: 'Both Pots', r: 4, how: { ach: 'bingo-pots', step: 0 } },
  { id: 's7', name: 'Week Warrior', r: 1, how: { streak: 7 } }, { id: 's30', name: 'Monthly Regular', r: 2, how: { streak: 30 } }, { id: 's100', name: 'Centurion', r: 3, how: { streak: 100 } }, { id: 's365', name: 'A Year at the Summit', r: 4, how: { streak: 365 } },
  { id: 'l25', name: 'Base Camp', r: 1, how: { lvl: 25 } }, { id: 'l50', name: 'Halfway Up', r: 2, how: { lvl: 50 } }, { id: 'l75', name: 'Above the Clouds', r: 3, how: { lvl: 75 } }, { id: 'l100', name: 'The Summit', r: 4, how: { lvl: 100 } },
  { id: 'd10', name: 'Daily Grind', r: 1, how: { dch: 10 } }, { id: 'd100', name: 'Hundred Days', r: 3, how: { dch: 100 } }, { id: 'w10', name: 'Weekly Warrior', r: 2, how: { wch: 10 } }, { id: 'w52', name: 'Season Champion', r: 4, how: { wch: 52 } },
  { id: 'm1', name: 'Millionaire', r: 3, how: { big: 1e6 } }, { id: 'm100', name: 'Midas', r: 4, how: { big: 1e8 } },
  { id: 'p1500', name: 'Collector', r: 2, how: { pts: 1500 } }, { id: 'p4000', name: 'Hall of Fame', r: 3, how: { pts: 4000 } }, { id: 'all', name: 'Grand Tour', r: 2, how: { games: 8 } },
  { id: 'x1', name: 'First Ascent', r: 2, how: { pr: 1, at: 1 } }, { id: 'x10', name: 'Ten Times Up', r: 3, how: { pr: 10, at: 1 } }, { id: 'x25', name: 'Immortal', r: 4, how: { pr: 25, at: 1 } },
];
// Login streak: a reward every day you come back, growing through each week; day 7 is the big one. Scales with level.
const LOGIN_DAYS = [1, 1.5, 2, 2.5, 3, 4, 8];
const tidy = v => { const st = v < 1000 ? 5 : v < 10000 ? 50 : v < 100000 ? 500 : v < 1e6 ? 5000 : v < 1e7 ? 50000 : v < 1e8 ? 500000 : 5e6; return Math.max(5, Math.round(v / st) * st); };
const loginReward = (streak, lvl) => tidy(rewardUnit(lvl) * 1.5 * LOGIN_DAYS[(Math.max(1, streak) - 1) % 7]); // day 1 is half an allowance, day 7 four of them
// Milestone levels: a celebration, a cash prize (in reward units), a bigger credit line and the rewards that open there.
const MILESTONES = { 5: 5, 10: 8, 15: 11, 25: 16, 35: 22, 50: 32, 65: 42, 75: 52, 90: 65, 100: 110 }; // paid on top of the level's own cash
const milestoneCash = (lvl, perks) => MILESTONES[lvl] ? tidy(rewardUnit(lvl) * MILESTONES[lvl]) * (hasPerk(perks, 'A5') ? 2 : 1) : 0; // paid once on every climb
// Every level pays too (Dec 25): $250 and a reward unit, so $765 for level 20, $9,400 for level 50 and $100,000 for level 75.
const levelCash = (lvl, perks) => tidy(tidy(250 + rewardUnit(lvl)) * (hasPerk(perks, 'A3') ? 1.5 : 1));
// ---- Challenges: three daily and three weekly, picked for each player from the games they have unlocked.
// The higher your level, the bigger the targets and the cash. Progress comes from the same facts as achievements.
const CH_T = [
  { id: 'bj-win', g: 'bj', key: 'bj.won', txt: 'Win {n} blackjack hand{s}', n: 6 }, { id: 'bj-bj', g: 'bj', key: 'bj.bj', txt: 'Get {n} blackjack{s}', n: 2 },
  { id: 'bj-dbl', g: 'bj', key: 'bj.dbl', txt: 'Win {n} doubled blackjack hand{s}', n: 2 },
  { id: 'uth-win', g: 'uth', key: 'uth.won', txt: 'Win {n} Ultimate Texas Hold’em hand{s}', n: 4 }, { id: 'uth-4x', g: 'uth', key: 'uth.4x', txt: 'Win {n} 4× Play bet{s} at Ultimate Texas Hold’em', n: 1 },
  { id: 'tcp-win', g: 'tcp', key: 'tcp.won', txt: 'Win {n} Three Card Poker hand{s}', n: 4 }, { id: 'tcp-pp', g: 'tcp', key: 'tcp.pp', txt: 'Win the Pair Plus bet {n} time{s}', n: 2 },
  { id: 'rou-win', g: 'rou', key: 'rou.won', txt: 'Win {n} roulette spin{s}', n: 5 }, { id: 'rou-st', g: 'rou', key: 'rou.straight', txt: 'Hit {n} straight-up number{s} at roulette', n: 1 },
  { id: 'bac-win', g: 'bac', key: 'bac.won', txt: 'Win {n} baccarat coup{s}', n: 5 }, { id: 'bac-nat', g: 'bac', key: 'bac.nat', txt: 'Win {n} baccarat bet{s} on a natural', n: 2 },
  { id: 'craps-pass', g: 'craps', key: 'craps.pass', txt: 'Win {n} Pass Line bet{s} at craps', n: 3 }, { id: 'craps-win', g: 'craps', key: 'craps.won', txt: 'Win {n} craps roll{s}', n: 5 },
  { id: 'poker-win', g: 'poker', key: 'poker.won', txt: 'Win {n} pot{s} at Texas Hold’em poker', n: 3 },
  { id: 'bingo-play', g: 'bingo', key: 'bingo.game', txt: 'Play {n} game{s} of bingo', n: 4 }, { id: 'bingo-win', g: 'bingo', key: 'bingo.won', txt: 'Win {n} game{s} of bingo', n: 1 }, { id: 'bingo-hard', g: 'bingo', key: 'bingo.hard', txt: 'Win {n} hardway game{s} of bingo', n: 1 }, { id: 'bingo-book', g: 'bingo', key: 'bingo.book', txt: 'Play {n} full bingo session{s}', n: 1 },
  { id: 'slot-spin', g: 'slot', key: 'slot.spin', txt: 'Spin the slot machines {n} time{s}', n: 60 }, { id: 'slot-hs', g: 'slot', key: 'slot.hs', txt: 'Trigger Hold & Spin {n} time{s}', n: 1 },
  { id: 'slot-fg', g: 'slot', key: 'slot.fg', txt: 'Trigger a slot machine bonus {n} time{s}', n: 1 },
  { id: 'any-win', g: '', key: 'any.won', txt: 'Win {n} round{s} of anything', n: 12 }, { id: 'xp', g: '', key: 'xp', txt: 'Earn {n} XP', n: 1000, xp: true },
  { id: 'profit', g: '', key: 'profit', txt: 'Win {n}× the table minimum in profit', n: 10, mins: true }, { id: 'variety', g: '', key: 'game{s}', txt: 'Play {n} different game{s}', n: 2, set: true },
  { id: 'high', g: '', key: 'tier.win', txt: 'Win {n} round{s} at any Stage {st} table or higher', n: 3, tier: true },
];
const CH_DIFF = { d: [[1, 1.75], [1.7, 2.75], [2.6, 4.5]], w: [[6, 9], [9, 14.5], [14, 21.5]] }; // [target ×, reward in reward units]
const chHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
const chRng = seed => () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
const chLevelK = lvl => 1 + (Math.max(1, lvl) - 1) / 30; // targets grow with level: about ×4.3 at level 100
// `stage` = the stage you have the money for when the challenge is made
function chOpen(t, lvl, stage) {
  if (PROG.closed.includes(t.g)) return false;
  if (t.g === 'slot') return lvl >= (PROG.games['slot:dragon'] || 1); if (t.g === 'bj' || !t.g) return !t.tier || stage > 0;
  return lvl >= (PROG.games[t.g] || 1);
}
function chMake(t, slot, kind, lvl, stage) {
  const [tx, rx] = CH_DIFF[kind][slot], k = chLevelK(lvl), st = Math.max(1, (stage | 0) - 1); // a stage below the one you can afford, so a bad night doesn't put it out of reach
  const rare = t.n <= 2; // rare events (a blackjack, Hold & Spin, a natural) grow more slowly than everyday ones
  let n = t.n * (rare ? Math.pow(tx, .75) : tx) * (t.set ? 1 : rare ? Math.sqrt(k) : k) * (t.xp ? (1 + (Math.max(1, lvl) - 1) / 26) * (1 + (Math.max(1, lvl) - 1) / 17.5) : 1); // XP comes in faster at bigger stages
  if (t.set) n = Math.min(8, Math.max(2, Math.round(t.n + slot + (kind === 'w' ? 2 : 0))));
  else n = n >= 100 ? Math.round(n / 25) * 25 : Math.max(1, Math.round(n));
  const txt = t.txt.replace(/\{s\}/g, n === 1 ? '' : 's').replace('{n}', n.toLocaleString('en-US')).replace('{st}', st + 1);
  return { t: t.id, key: t.key, n, txt, x: rx, tier: t.tier ? st : undefined, set: !!t.set, slot };
}
const chCash = (ch, lvl) => tidy(rewardUnit(lvl) * ch.x);
// The challenges for one day (kind 'd', period = day number) or week (kind 'w', period = week number). Same input, same list.
function challengesFor(pid, kind, period, lvl, rerolls, stage) {
  const rnd = chRng(chHash(`${pid}|${kind}|${period}|${rerolls || 0}`)), open = CH_T.filter(t => chOpen(t, lvl, stage | 0)), out = [], used = new Set();
  for (let slot = 0; slot < 3; slot++) {
    const generic = out.filter(o => !CH_T.find(x => x.id === o.t).g).length, pool = open.filter(t => !used.has(t.id) && !(t.g === '' && generic >= 1));
    const t = pool[Math.floor(rnd() * pool.length)] || open[0]; used.add(t.id); out.push(chMake(t, slot, kind, lvl, stage | 0));
  }
  return out;
}
// Swap one challenge for another the player doesn't have (a reroll)
function challengeSwap(list, i, pid, kind, period, lvl, nth, stage) {
  const rnd = chRng(chHash(`${pid}|${kind}|${period}|swap${nth}`)), have = new Set(list.map(c => c.t));
  const pool = CH_T.filter(t => chOpen(t, lvl, stage | 0) && !have.has(t.id)); if (!pool.length) return null;
  return chMake(pool[Math.floor(rnd() * pool.length)], list[i].slot, kind, lvl, stage | 0);
}
const chSweep = (kind, lvl) => tidy(rewardUnit(lvl) * (kind === 'w' ? 10 : 2)); // a bonus for finishing all three

const Engine = {
  achFacts, ACH, ACH_CATS, ACH_PTS, achProgress, achPts, ACH_REWARD, achReward,
  allowance, RARITY, howOK, EMOTES, TROPHIES, LOGIN_DAYS, loginReward, MILESTONES, milestoneCash, CH_T, challengesFor, challengeSwap, chSweep, chLevelK, tidy,
  PRESTIGE, PR_MAX, prRank, PERKS, PERK_IDS, BINGO_ALL, hasPerk, cleanPerks, perkOpen, coinsLeft, perkInfo, startCash, needOff, maxMul, xpMul, startLevel, warmWins, sharePay, shareAway, tokenCount, keyList, cleanKeys, keysLeft, levelCash, limR, cardFee,
  COS, COS_TYPES, COS_DEFAULT, cosItem, cosOwned, cleanCos, COSMIC, COSMIC_T, isCosmic, cosmicSet, GIFT_ALL, giftKnown, giftTx, cosForLevel, cosAt,
  NO_MAX, sideRef, LEVEL_COST, LEVEL_MAX, PROG, tierIdxOf, xpFor, xpFor2, slotXp, levelInfo, xpToReach, fromOldXp, fromXp1, fromXp2, fromXp3, LEVEL_COST_2, LEVEL_COST_3, cardAt, creditLine, rewardUnit, gameId, gameLevel, cleanOpen, lockOf, unlocksAt, STAGES, stageAt, stageNeed, canSit, stageFor, comeback, chCash,
  SLOT_BETS, SLOT_RTP, SLOT_FIXED, SLOT_SEED, SLOT_GROW, SLOT_JPS, SLOT_MACHINES, SL_VALUES, slotReels, slotWays, slotHS, slotSpin, peakTrail, strikersMatch, blowFeature, PEAK_B, slotLineRtp,
  RANKS, SUITS, rankOf, suitOf, cardStr, RANK_NAME, RANK_PLURAL, shuffle, setRng, getRng, Shoe,
  bjVal, bjTotal, isBJ, bjStrategy, ACTION_OF, bjHouseEdge, dealerOutcomes, Blackjack, BJ_DEFAULT,
  BJ_VARIANTS, BJ_SIDES, MMM_PAYS, DDM_SUITED_BJ, mmmResult, warResult, ddmAdvise, ddmEdge, bjAdvise, bjEdge, BJ_VARIANT_EDGE, bjRules, bjVariant, matchResult, sideOdds, bjSideEdge, bjSolveEdge, bjSolver, dealerDist, dealerFromUp, dealerFinal22,
  MATCH_PAYS, BJM_PAYS, BJM_MAX, PUSH22_PAYS, POG_PAYS, pogOdds, bjMatchResult, push22Result, push22Odds,
  evalHand, catOf, describe, bestFive, CAT_NAME, SEVEN_FREQ, SEVEN_TOTAL, BLIND_PAY, TRIPS_TABLES, tripsEdge,
  uthSettle, uthPreflop, uthFlop, uthRiver, UTH, UTHTable, UTH_DEFAULT, pBlackjack, insuranceEdge, ROU, Roulette,
  BAC_VARIANTS, BAC_DEFAULT, BAC_KEYS, BAC_NAME, DRAGON_PAYS, bacVal, bacTot, bankerDraws, bacResult, bacCoup, bacSettle, bacOdds, Baccarat,
  HCF_FLUSH, HCF_SF, HCF_EDGE, HCF_DEFAULT, hcfEval, hcfQualifies, hcfMax, hcfShouldPlay, hcfSettle, HCFTable,
  SMT, SMT_DEFAULT, smtRound, smtRoads, smtHand, SMTTable, PG_PAIRS, PG_CAT, PG_FORTUNE, PG_FNAME, PG_ACE, PG_EDGE, PG_DEFAULT, pgFive, pgTwo, pgSets, pgHouse, pgAceHigh, pgCompare, pgBest, pgFortune, PGPTable,
  DJW_CAT, DJW_BLIND, DJW_TRIPS, DJW_BAD, DJW_DEFAULT, JOKER, djWild, djwEval, djwShouldPlay, djwSettle, DJWTable,
  TCP_VARIANTS, TCP_DEFAULT, TCP_CAT, PP_TABLES, ANTE_BONUS, SIX_PAYS, SIX_TABLES, SIX_MAX, tcpEval, tcpQualifies, tcpShouldPlay, tcpSettle, TCPTable,
  CRAPS_VARIANTS, CRAPS_DEFAULT, CRAPS_POINTS, WAYS, oddsMult, PLACE_PAYS, HARD_PAYS, PROP_PAYS, FIRE_PAYS, BONUS_PAYS, BONUS_NUMS, FIRE_MAX, BONUS_MAX, crapsName, crapsPays, crapsEdges, Craps, halfDown,
};
if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else G.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
