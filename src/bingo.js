/* Altitude Casino: Summit Bingo, the rules (Dec 26, 2026).
   Paper bingo with 75 balls: a pack is six pages, thirteen games are played on them in order, and "into" means the same page plays on
   for a harder pattern. This file is pure rules: patterns, cards, the kinds of session, prices, prizes and one whole session (BingoGame).
   The hall in host.js runs it for the players; hall.js draws it. Runs in Node too.
   Money is counted in the stage's smallest bet ("minimums"): a Blue pack is 4 of them, so $20 at Stage 1.
   How the numbers were chosen: the prizes of the plain games are the printed chart of a real Las Vegas paper program ($50, $100, $150, $200
   at Stage 1), the room holds a fixed number of cards for each kind of session, and the coverall prizes bring every color to 94%. */
(function (G) {
'use strict';
const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : G.Engine;

/* ---------- patterns: squares are numbered 0-24, row by row; 12 is the free space ---------- */
const FULL = (1 << 25) - 1, FREE = 1 << 12, bit = (r, c) => 1 << (r * 5 + c);
const row = r => [0, 1, 2, 3, 4].reduce((m, c) => m | bit(r, c), 0), colm = c => [0, 1, 2, 3, 4].reduce((m, r) => m | bit(r, c), 0);
const ROWS = [0, 1, 2, 3, 4].map(row), COLS = [0, 1, 2, 3, 4].map(colm), DIAG = [[0, 1, 2, 3, 4].reduce((m, i) => m | bit(i, i), 0), [0, 1, 2, 3, 4].reduce((m, i) => m | bit(i, 4 - i), 0)];
const LINES = [...ROWS, ...COLS, ...DIAG], HARD = LINES.filter(m => !(m & FREE)); // a hardway is a line that gets no help from the free space
const pairs = L => L.flatMap((a, i) => L.slice(i + 1).map(b => a | b)), triples = L => L.flatMap((a, i) => L.slice(i + 1).flatMap((b, j) => L.slice(i + 2 + j).map(c => a | b | c)));
const block = (h, w) => { const o = []; for (let r = 0; r + h <= 5; r++) for (let c = 0; c + w <= 5; c++) { let m = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m |= bit(r + y, c + x); o.push(m); } return o; };
const corners = f => [[0, 0, 1, 1], [0, 4, 1, -1], [4, 0, -1, 1], [4, 4, -1, -1]].map(([r, c, dr, dc]) => f((y, x) => bit(r + dr * y, c + dc * x)));
const five = at => at(0, 0) | at(0, 1) | at(0, 2) | at(1, 0) | at(2, 0), ring = at => five(at) | at(1, 2) | at(2, 1) | at(2, 2);
const PATTERNS = { // every way a pattern can be made, as whole pictures: a card has it when all squares of any one of them are marked
  single: { name: 'Single Bingo', ways: LINES, how: 'Any full row, column or diagonal.' },
  double: { name: 'Double Bingo', ways: pairs(LINES), how: 'Any two lines: rows, columns or diagonals.' },
  triple: { name: 'Triple Bingo', ways: triples(LINES), how: 'Any three lines.' },
  hard: { name: 'Hardway', ways: HARD, how: 'One straight row or column that doesn’t use the free space.' },
  hard2: { name: 'Double Hardway', ways: pairs(HARD), how: 'Two rows or columns that don’t use the free space.' },
  six: { name: 'Six Pack', ways: [...block(2, 3), ...block(3, 2)], how: 'A block of six, two by three, anywhere on the card.' },
  nine: { name: 'Nine Pack', ways: block(3, 3), how: 'A block of nine, three by three, anywhere on the card.' },
  out: { name: 'Any Outside Line', ways: [ROWS[0], ROWS[4], COLS[0], COLS[4]], how: 'One full outer edge: the top, the bottom, the B column or the O column.' },
  crazyl: { name: 'Crazy L', ways: [ROWS[0], ROWS[4]].flatMap(r => [COLS[0], COLS[4]].map(c => r | c)), how: 'A full outside column and the top or bottom row, turned any way.' },
  cover: { name: 'Coverall', ways: [FULL], how: 'Every number on the card.' },
  // the Shapes session
  letterx: { name: 'Letter X', ways: [DIAG[0] | DIAG[1]], how: 'Both diagonals.' },
  fly: { name: 'Butterfly', ways: [COLS[0] | COLS[4] | bit(1, 1) | bit(2, 1) | bit(3, 1) | bit(1, 3) | bit(2, 3) | bit(3, 3) | FREE], how: 'Two wings that meet at the free space.' },
  slant: { name: 'Slant and Hardway', ways: DIAG.flatMap(d => HARD.map(h => d | h)), how: 'One diagonal and one hardway.' },
  five: { name: 'Five Corner', ways: corners(five), how: 'Five squares around any corner.' },
  eight: { name: 'Eight Corner', ways: corners(ring), how: 'A ring of eight in any corner.' },
  frame: { name: 'Picture Frame', ways: [ROWS[0] | ROWS[4] | COLS[0] | COLS[4]], how: 'The whole outside edge.' },
};
const has = (pat, m) => { const W = PATTERNS[pat].ways; for (let i = 0; i < W.length; i++) if ((m & W[i]) === W[i]) return true; return false; };
const wayOf = (pat, m) => PATTERNS[pat].ways.find(w => (m & w) === w) || 0; // the picture that made it
const pop = v => { v = v - ((v >>> 1) & 0x55555555); v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
function away(pat, m) { const W = PATTERNS[pat].ways; let b = 99, w = 0; for (let i = 0; i < W.length; i++) { const n = pop(W[i] & ~m); if (n < b) { b = n; w = W[i]; if (!n) break; } } return { n: b, way: w }; } // how many squares are missing, and for which picture

/* ---------- letters ---------- */
const LETTERS = 'BINGO', letterOf = n => LETTERS[Math.floor((n - 1) / 15)], callOf = n => letterOf(n) + ' ' + n;

/* ---------- paper ---------- */
const COLORS = ['blue', 'red', 'green', 'tan'];
// p: price in minimums · mix: the color of each card on a page (a Small Rainbow is strips of different colors, and each card pays its own)
const PAPER = {
  blue: { name: 'Blue', p: 4, mix: Array(6).fill('blue') }, red: { name: 'Red', p: 7, mix: Array(6).fill('red') }, green: { name: 'Green', p: 10, mix: Array(6).fill('green') }, tan: { name: 'Tan', p: 13, mix: Array(6).fill('tan') },
  rainbow: { name: 'Small Rainbow', p: 12, mix: [...Array(6).fill('blue'), ...Array(3).fill('red'), ...Array(3).fill('green')] },
};
const PAPERS = Object.keys(PAPER), MAX_CARDS = 30, PRIZE = { blue: 10, red: 20, green: 30, tan: 40 }; // a plain game's prize, in minimums
const MIX_SHAPES = [...Array(6).fill('blue'), ...Array(6).fill('red')];

/* ---------- the kinds of session ---------- */
// [game number, page, pattern, plays on from the last game, wild number]
const BOOK = [[1, 1, 'double', 0], [2, 2, 'hard', 0], [3, 2, 'hard2', 1], [4, 3, 'six', 0], [5, 3, 'nine', 1], [6, 4, 'out', 0], [7, 4, 'crazyl', 1], [9, 5, 'double', 0, 1], [10, 5, 'triple', 1], [11, 6, 'hard', 0], [12, 6, 'hard2', 1], [13, 6, 'cover', 1]];
const SHAPES = [[1, 1, 'letterx', 0], [2, 1, 'fly', 1], [3, 2, 'slant', 0], [4, 3, 'five', 0], [5, 3, 'eight', 1], [6, 4, 'double', 0, 1], [7, 4, 'triple', 1], [9, 5, 'crazyl', 0], [10, 5, 'frame', 1], [11, 6, 'hard', 0], [12, 6, 'hard2', 1], [13, 6, 'cover', 1]];
const DOUBLE = [3, 5, 7, 10, 12], TRI = g => DOUBLE.includes(g) ? 3 : 2;
// room: cards in play, whoever holds them · x: what a plain game's prize is multiplied by · cover: the coverall prizes in minimums, first, second (and third) chance
const SESSIONS = {
  last: { name: 'Last Page', line: 'Two hardways and the coverall, in about five minutes', lvl: 1, on: true, room: 300, half: true, x: () => 1, cover: { blue: [46, 28], red: [77, 47], green: [109, 66], tan: [140, 85] } },
  regular: { name: 'Regular Session', line: 'All thirteen games and the coverall', lvl: 1, on: true, room: 300, x: () => 1, cover: { blue: [48, 30], red: [69, 40], green: [90, 50], tan: [109, 62] } },
  action: { name: 'Double Action', line: 'Games 3, 5, 7, 10 and 12 pay double', lvl: 4, room: 420, x: g => DOUBLE.includes(g) ? 2 : 1, cover: { blue: [52, 31, 20], red: [70, 42, 28], green: [90, 53, 35], tan: [108, 64, 43] } },
  triple: { name: 'Double and Triple', line: 'Every game pays double or triple', lvl: 14, room: 570, x: TRI, cover: { blue: [53, 34], red: [52, 33], green: [50, 33], tan: [50, 31] } },
  shapes: { name: 'Shapes', line: 'Letter X, Butterfly, Picture Frame: two numbers in every square', lvl: 22, room: 240, dual: true, x: () => 1, price: { blue: 6, red: 9, rainbow: 15 }, cover: { blue: [70, 46], red: [71, 47] } },
  big: { name: 'Big Coverall', line: 'The largest coverall prizes, three of them', lvl: 30, room: 600, x: () => 1, cover: { blue: [133, 80, 53], red: [220, 131, 87], green: [305, 183, 122], tan: [390, 235, 157] } },
  grand: { name: 'Grand Night', line: 'Double and triple pay, and the big coveralls', lvl: 42, room: 840, x: TRI, cover: { blue: [128, 77, 51], red: [190, 115, 76], green: [253, 152, 101], tan: [315, 190, 126] } },
};
const CHANCE = ['', 'Second Chance', 'Third Chance'];
for (const [k, S] of Object.entries(SESSIONS)) {
  S.k = k; const book = k === 'shapes' ? SHAPES : k === 'last' ? BOOK.filter(g => g[1] === 6) : BOOK, n = S.cover.blue.length;
  S.games = book.map(([g, page, pat, cont, wild]) => ({ g, page, pat, cont: !!cont, wild: !!wild, x: pat === 'cover' ? 0 : S.x(g), cov: pat === 'cover' ? 0 : -1, name: PATTERNS[pat].name }));
  for (let i = 1; i < n; i++) S.games.push({ g: 13, page: 6, pat: 'cover', cont: true, wild: false, x: 0, cov: i, name: CHANCE[i] });
  S.pages = [...new Set(S.games.map(g => g.page))];
  S.papers = PAPERS.filter(c => k !== 'shapes' || S.price[c]);
}
const sessOf = k => SESSIONS[k] || SESSIONS.regular;
const packP = (s, c) => { const S = sessOf(s); return S.price ? S.price[c] || 0 : PAPER[c].p * (S.half ? .5 : 1); };
const mixOf = (s, c) => s === 'shapes' && c === 'rainbow' ? MIX_SHAPES : PAPER[c].mix;
const prizeP = (s, i, col) => { const S = sessOf(s), g = S.games[i]; return g.cov >= 0 ? S.cover[col][g.cov] : PRIZE[col] * g.x; }; // game i of the session on a card of this color, in minimums
const m2 = v => Math.round(v * 100) / 100, cents = v => Math.floor(v * 100 + 1e-6) / 100;
const packPrice = (s, c, min) => m2(packP(s, c) * min), prizeOf = (s, i, col, min) => m2(prizeP(s, i, col) * min);
// {blue: 2, rainbow: 1} cleaned: known papers, whole packs, no more than 30 cards on a page
function cleanPacks(s, p) { const o = {}; let n = 0; for (const c of sessOf(s).papers) { let k = Math.max(0, Math.min(5, Math.floor(+(p && p[c]) || 0))); const z = mixOf(s, c).length; while (k > 0 && n + k * z > MAX_CARDS) k--; if (k > 0) { o[c] = k; n += k * z; } } return o; }
const cardsOf = (s, p) => Object.entries(p).flatMap(([c, k]) => Array.from({ length: k }, () => mixOf(s, c)).flat());
const costOf = (s, p, min) => m2(Object.entries(p).reduce((t, [c, k]) => t + k * packP(s, c), 0) * min);
// What part of the price belongs to game i: the same part it has of the prizes. This is what a refund and a win's profit are worked out from.
function shareOf(s, p, i, min) {
  const S = sessOf(s); let t = 0;
  for (const [c, k] of Object.entries(p)) { const mix = mixOf(s, c), all = S.games.reduce((a, _, j) => a + mix.reduce((q, x) => q + prizeP(s, j, x), 0), 0), mine = mix.reduce((q, x) => q + prizeP(s, i, x), 0); t += k * packP(s, c) * mine / all; }
  return t * min;
}
const valueFrom = (s, p, i, min) => { let t = 0; for (let j = Math.max(0, i); j < sessOf(s).games.length; j++) t += shareOf(s, p, j, min); return m2(t); }; // the paper that hasn't been played yet
// What a pack gives back over time. Every card in the room has the same chance at every prize, and a tie shares it, so this is exact.
function payback(s, c) { const S = sessOf(s), mix = mixOf(s, c); return mix.reduce((t, x) => t + S.games.reduce((q, _, i) => q + prizeP(s, i, x), 0), 0) / S.room / packP(s, c); }

/* ---------- the special games: two strips with a growing pot, and one ticket for the whole hall ---------- */
// dn, Double Numbers: a strip of three cards with two numbers in every square, played as Game 8. sp, the Summit Pot: a strip of three ordinary
// cards that plays along with page 6. In both the first full card of all strips in the hall wins `prize`, and in `balls` balls or fewer a real
// player's card also takes the pot. The hall always holds `strips` strips, so the odds are exact: test/bingo_extras.c simulates them (pot = 1 in
// how many strips, half-points are rounding). Prices, prizes and pots are in minimums: one pot serves all ten stages.
const SPECIAL = {
  dn: { k: 'dn', name: 'Double Numbers', p: 2, prize: 90, balls: 40, strips: 60, max: 4, seed: 120, grow: .22, one: 808, dual: true, g: 8, col: 'violet', line: 'Game 8: two numbers in every square' },
  sp: { k: 'sp', name: 'The Summit Pot', p: 2, prize: 90, balls: 56, strips: 60, max: 4, seed: 300, grow: .22, one: 1993, dual: false, g: 13, col: 'gold', line: 'Plays along with the last page' },
  lb: { k: 'lb', name: 'Lucky Ball', p: 1, max: 1, line: 'One number for the whole hall' },
};
const POTS = ['dn', 'sp'], POT_MAX = 1e5;
const hasDn = s => sessOf(s).pages.length > 1; // the Last Page is only page 6
const luckyPays = s => { const n = sessOf(s).games.length; return n < 6 ? 17.5 : n < 14 ? 5.4 : 5; }; // what a ticket pays each time a game is won on the lucky number: 1 in 75 a game
function cleanX(s, x, open) { const o = {}; for (const k in SPECIAL) { if (k === 'dn' && !hasDn(s)) continue; if (open && !open(k)) continue; const n = Math.max(0, Math.min(SPECIAL[k].max, Math.floor(+(x && x[k]) || 0))); if (n) o[k] = n; } return o; }
const xCost = (x, min) => m2(Object.entries(x || {}).reduce((t, [k, n]) => t + SPECIAL[k].p * n, 0) * min);
const xBack = (s, k) => k === 'lb' ? sessOf(s).games.length / 75 * luckyPays(s) : (SPECIAL[k].prize / SPECIAL[k].strips + SPECIAL[k].seed / SPECIAL[k].one + SPECIAL[k].grow) / SPECIAL[k].p; // what each gives back over time
const cleanPots = p => { const o = {}; for (const k of POTS) { const v = +(p && p[k]); o[k] = v >= SPECIAL[k].seed && v <= POT_MAX ? v : SPECIAL[k].seed; } return o; };
// The order a session is played in: the numbers of its games, 'dn' between Games 7 and 9, and 'sp' at the end if that race is still on.
const planOf = (s, dn, sp) => { const G = sessOf(s).games, o = []; G.forEach((g, i) => { if (dn && g.g === 9) o.push('dn'); o.push(i); }); if (sp) o.push('sp'); return o; };
// What your paper and extras are still worth from step k of the plan on: what you get back if the hall disappears. spOver = the Summit strips are settled.
function worthFrom(s, packs, x, plan, k, min, spOver) {
  let t = 0; const n = sessOf(s).games.length; x = x || {};
  for (let j = Math.max(0, k); j < plan.length; j++) { const i = plan[j]; if (typeof i === 'number') t += shareOf(s, packs, i, min) + (x.lb ? SPECIAL.lb.p * min / n : 0); else if (i === 'dn') t += (x.dn || 0) * SPECIAL.dn.p * min; }
  if (x.sp && !spOver && (k < plan.length)) t += x.sp * SPECIAL.sp.p * min; return m2(t);
}

// Sitting down in the middle of a session: where the next page starts (-1 on the last one), whether Game 8 can still come, and what the rest costs.
const pageAfter = (s, plan, k) => { const G = sessOf(s).games; for (let j = k + 1; j < plan.length; j++) { const i = plan[j]; if (i === 'dn' || (typeof i === 'number' && !G[i].cont)) return j; } return -1; };
const canAddDn = (s, plan, k) => hasDn(s) && !plan.includes('dn') && plan.findIndex(i => typeof i === 'number' && sessOf(s).games[i].g === 9) > k;
function lateCost(s, packs, x, plan, k, min) { // null = there is no page left to sit down at
  if (pageAfter(s, plan, k) < 0) return null; const at = plan[k], dn = plan.includes('dn'), P = planOf(s, dn || !!(x.dn && canAddDn(s, plan, k)), plan.includes('sp') || !!x.sp), y = Object.assign({}, x); const j = pageAfter(s, P, at == null ? -1 : P.indexOf(at)); if (y.dn && P.indexOf('dn') < j) delete y.dn;
  return { cost: worthFrom(s, packs, y, P, j, min), x: y, page: typeof P[j] === 'number' ? sessOf(s).games[P[j]].page : 'dn' };
}

/* ---------- one session ---------- */
// The strips of one special game: three cards a strip, everybody's strips together, the first full card wins.
class Race {
  constructor(k, hands, rnd) { const D = this.D = SPECIAL[k]; this.k = k; this.own = []; this.idx = []; hands.forEach((H, h) => { const n = ((H.x && H.x[k]) || 0) * 3; for (let i = 0; i < n; i++) { this.own.push(h); this.idx.push(i); } }); this.N = this.own.length; this.nums = new Uint8Array(this.N * 25); this.alt = D.dual ? new Uint8Array(this.N * 25) : null; this.pos = new Int8Array(this.N * 76).fill(-1); this.mask = new Int32Array(this.N).fill(FREE); this.over = false; this.rnd = rnd; this.balls = 0; deal(this.N, rnd, this.nums, this.alt, this.pos); }
  cardAt(c) { const o = { col: this.D.col, nums: Array.from(this.nums.subarray(c * 25, c * 25 + 25)) }; if (this.alt) o.alt = Array.from(this.alt.subarray(c * 25, c * 25 + 25)); return o; }
  cards(h) { const o = []; for (let c = 0; c < this.N; c++) if (this.own[c] === h) o.push(this.cardAt(c)); return o; }
  near(h) { let b = 99; for (let c = 0; c < this.N; c++) if (this.own[c] === h) b = Math.min(b, 25 - pop(this.mask[c])); return b; }
  mark(n) { for (let c = 0; c < this.N; c++) { const q = this.pos[c * 76 + n]; if (q >= 0) this.mask[c] |= 1 << q; } }
  full() { const w = []; for (let c = 0; c < this.N; c++) if (this.mask[c] === FULL) w.push(c); return w; }
}
// prints N cards: five numbers a column (ten when every square holds two), and where each number sits
function deal(N, rnd, nums, alt, pos) {
  const p = new Uint8Array(15), need = alt ? 10 : 5;
  for (let c = 0; c < N; c++) for (let L = 0; L < 5; L++) {
    for (let i = 0; i < 15; i++) p[i] = i;
    for (let i = 0; i < need; i++) { const j = i + rnd(15 - i), t = p[i]; p[i] = p[j]; p[j] = t; const r = i % 5, q = r * 5 + L, n = L * 15 + p[i] + 1; if (q === 12) continue; if (i < 5) nums[c * 25 + q] = n; else alt[c * 25 + q] = n; pos[c * 76 + n] = q; }
  }
}
// hands: [{ id, packs, x, real }], everyone in the room, players first. Every call of step() is one beat: a game begins, a ball comes up, or it's over.
class BingoGame {
  constructor(o) {
    this.s = o.sess; this.S = sessOf(o.sess); this.min = o.min; this.rnd = o.rnd || E.getRng(); this.seat(o.hands);
    this.i = -1; this.k = -1; this.phase = 'ready'; this.called = []; this.bag = []; this.balls = 0;
    const real = k => o.hands.some(h => h.real && h.x && h.x[k]); this.plan = planOf(this.s, real('dn'), real('sp')); this.pots = cleanPots(o.pots); this.lucky = o.hands.some(h => h.x && h.x.lb) ? 1 + this.rnd(75) : 0; this.race = null; // a strip nobody holds isn't played
  }
  seat(hands) { // who holds which cards, for the whole session or until somebody new sits down
    this.hands = hands; this.col = []; this.own = []; this.idx = []; hands.forEach((H, h) => { H.from = this.col.length; cardsOf(this.s, H.packs).forEach((c, i) => { this.col.push(c); this.own.push(h); this.idx.push(i); }); H.n = this.col.length - H.from; });
    const N = this.N = this.col.length; this.nums = new Uint8Array(N * 25); this.alt = this.S.dual ? new Uint8Array(N * 25) : null; this.pos = new Int8Array(N * 76); this.mask = new Int32Array(N); this.done = new Uint8Array(N);
  }
  // Where the next page starts in the plan: a friend who comes late can sit down there. -1 = this is the last page.
  nextPage() { return pageAfter(this.s, this.plan, this.k); }
  // Somebody new sits down, between two pages. A strip nobody real held before puts its game in the plan.
  reseat(hands) { const real = k => hands.some(h => h.real && h.x && h.x[k]), at = this.plan[this.k]; this.seat(hands); this.plan = planOf(this.s, this.plan.includes('dn') || (real('dn') && canAddDn(this.s, this.plan, this.k)), this.plan.includes('sp') || real('sp')); this.k = at == null ? -1 : this.plan.indexOf(at); if (!this.lucky && hands.some(h => h.real && h.x && h.x.lb)) this.lucky = 1 + this.rnd(75); }
  // A copy that can be played on by itself, with the same balls to come: this is how the page of somebody who leaves is played out at once
  // while the others go on. Only good until the page ends.
  fork() { const g = Object.assign(Object.create(BingoGame.prototype), this, { mask: this.mask.slice(), done: this.done.slice(), called: this.called.slice(), bag: this.bag.slice(), pots: Object.assign({}, this.pots), hands: this.hands.slice() }); if (this.race) g.race = Object.assign(Object.create(Race.prototype), this.race, { mask: this.race.mask.slice() }); return g; }
  // plays the page that's on to its end; `each` gets what every step brought, while the page still looks the way it did then
  finishPage(each = x => x) { const end = this.nextPage() < 0 ? this.plan.length : this.nextPage(), evs = []; for (let n = 0; n < 900 && this.phase !== 'over'; n++) { if (this.phase !== 'call' && (this.k + 1 >= end || !this.bag.length)) break; evs.push(...each(this.step())); } return evs; }
  get game() { const i = this.plan[this.k]; return i == null ? null : typeof i === 'number' ? this.S.games[i] : { g: SPECIAL[i].g, page: i === 'dn' ? 'dn' : 6, pat: 'cover', cont: i !== 'dn', wild: false, x: 1, cov: -1, name: SPECIAL[i].name, strip: i }; }
  get isStrip() { return typeof this.plan[this.k] === 'string'; }
  deal() {
    const { N, rnd, nums, alt, pos } = this; pos.fill(-1); this.mask.fill(FREE); this.done.fill(0); this.called = []; this.wild = -1;
    deal(N, rnd, nums, alt, pos);
    this.shuffle();
  }
  shuffle() {
    const rnd = this.rnd;
    const b = this.bag = Array.from({ length: 75 }, (_, i) => i + 1); for (let i = 74; i > 0; i--) { const j = rnd(i + 1), t = b[i]; b[i] = b[j]; b[j] = t; }
  }
  cardAt(c) { const o = { col: this.col[c], nums: Array.from(this.nums.subarray(c * 25, c * 25 + 25)) }; if (this.alt) o.alt = Array.from(this.alt.subarray(c * 25, c * 25 + 25)); return o; }
  cardsFor(id) { const H = this.hands.find(h => h.id === id); return H ? Array.from({ length: H.n }, (_, i) => this.cardAt(H.from + i)) : []; }
  mark(n) { for (let c = 0; c < this.N; c++) { const q = this.pos[c * 76 + n]; if (q >= 0) this.mask[c] |= 1 << q; } }
  stripsFor(id) { const h = this.hands.findIndex(q => q.id === id); return this.race && h >= 0 ? this.race.cards(h) : []; }
  prizes() { if (this.isStrip) { const D = SPECIAL[this.plan[this.k]]; return { [D.col]: m2(D.prize * this.min) }; } const o = {}; for (const c of new Set(this.col.concat(COLORS.filter(x => this.S.cover[x])))) o[c] = prizeOf(this.s, this.i, c, this.min); return o; }
  // the fewest numbers any card of this player still needs, and which
  near(id) { const H = this.hands.find(h => h.id === id), g = this.game; if (!H || !g) return null; if (this.isStrip) return { n: this.race ? this.race.near(this.hands.indexOf(H)) : 99 }; let b = { n: 99 }; for (let i = 0; i < H.n; i++) { const c = H.from + i; if (this.done[c]) continue; const a = away(g.pat, this.mask[c]); if (a.n < b.n) b = { n: a.n, card: i, way: a.way, mask: this.mask[c], col: this.col[c] }; } return b; }
  step() {
    if (this.phase === 'over') return [];
    if (this.phase !== 'call') { // the next game: a new page, or the same one playing on
      this.k++; if (this.plan[this.k] === 'sp' && (!this.race || this.race.over || !this.bag.length)) this.k++; if (this.k >= this.plan.length) { this.phase = 'over'; return [{ t: 'over' }]; }
      const id = this.plan[this.k], g = this.game, evs = []; if (typeof id === 'number') this.i = id;
      if (id === 'dn') { this.race = new Race('dn', this.hands, this.rnd); this.called = []; this.wild = -1; this.shuffle(); evs.push({ t: 'page', page: 'dn' }); }
      else if (id !== 'sp' && (!g.cont || !this.bag.length)) { this.deal(); this.race = g.page === 6 && this.plan.includes('sp') ? new Race('sp', this.hands, this.rnd) : null; evs.push({ t: 'page', page: g.page }); }
      if (g.cov > 0) for (let c = 0; c < this.N; c++) if (this.mask[c] === FULL) this.done[c] = 1; // a card that has had its coverall is finished
      this.phase = 'call'; this.at = this.called.length; const e = { t: 'game', i: id, k: this.k, g: g.g, pat: g.pat, name: g.name, page: g.page, cont: g.cont, wild: g.wild, x: g.x, cov: g.cov, prizes: this.prizes() }; if (g.strip) { e.strip = id; e.pot = m2(this.pots[id] * this.min); } evs.push(e); return evs;
    }
    const n = this.bag.shift(), g = this.game, ev = { t: 'ball', n, k: this.called.length + 1 }; this.balls++;
    if (g.wild && this.wild < 0) { // the first ball's last digit is wild: every number that ends in it counts as called
      this.wild = n % 10; const also = []; for (let x = 1; x <= 75; x++) if (x % 10 === this.wild) { this.mark(x); this.called.push(x); if (x !== n) also.push(x); } this.bag = this.bag.filter(x => x % 10 !== this.wild); ev.wild = this.wild; ev.also = also; return [ev];
    }
    this.called.push(n); const out = [ev], R = this.race; if (R && !R.over) { R.mark(n); const w = R.full(); if (w.length) out.push(this.stripWon(R, w, n)); } if (this.isStrip) { if (R.over) this.phase = 'won'; return out; }
    this.mark(n); const w = []; for (let c = 0; c < this.N; c++) if (!this.done[c] && has(g.pat, this.mask[c])) w.push(c);
    if (!w.length) return out;
    this.phase = 'won'; const e = { t: 'bingo', i: this.i, k: this.k, g: g.g, pat: g.pat, cov: g.cov, ball: n, balls: this.called.length - this.at, wins: w.map(c => Object.assign(this.cardAt(c), { id: this.hands[this.own[c]].id, card: this.idx[c], way: wayOf(g.pat, this.mask[c]), marks: this.mask[c], full: prizeOf(this.s, this.i, this.col[c], this.min), pay: cents(prizeOf(this.s, this.i, this.col[c], this.min) / w.length) })) };
    if (this.lucky && n === this.lucky) e.lucky = m2(luckyPays(this.s) * this.min); out.push(e); return out;
  }
  // the first full card on a strip: the prize, and the pot if it was quick enough and a real player has it (split between real players on a tie)
  stripWon(R, w, n) {
    R.over = true; const D = R.D, full = m2(D.prize * this.min), balls = this.called.length, quick = balls <= D.balls, real = w.filter(c => this.hands[R.own[c]].real), e = { t: 'bingo', i: R.k, k: this.k, strip: R.k, mid: !this.isStrip, g: D.g, pat: 'cover', cov: -1, ball: n, balls, quick, wins: w.map(c => Object.assign(R.cardAt(c), { id: this.hands[R.own[c]].id, card: R.idx[c], way: FULL, marks: FULL, full, pay: cents(full / w.length) })) };
    if (quick && real.length) { const amt = m2(this.pots[R.k] * this.min); e.pot = amt; for (const x of e.wins) if (this.hands.find(h => h.id === x.id).real) x.pot = cents(amt / real.length); this.pots[R.k] = D.seed; } return e;
  }
  // ---------- the test tools: choose what comes up next (only ever in a hall of your own) ----------
  first(list) { const L = list.filter(n => this.bag.includes(n)); this.bag = L.concat(this.bag.filter(n => !L.includes(n))); }
  needs(id) { if (this.isStrip) return this.stripNeeds(id); const a = this.near(id); if (!a || a.n > 30) return []; const H = this.hands.find(h => h.id === id), c = H.from + a.card, o = []; for (let q = 0; q < 25; q++) if ((a.way >> q) & 1 && !((this.mask[c] >> q) & 1)) o.push(this.nums[c * 25 + q]); return o; }
  stripNeeds(id) { const R = this.race, h = this.hands.findIndex(q => q.id === id), o = []; if (!R || R.over) return o; let b = -1; for (let c = 0; c < R.N; c++) if (R.own[c] === h && (b < 0 || pop(R.mask[c]) > pop(R.mask[b]))) b = c; if (b >= 0) for (let q = 0; q < 25; q++) if (!((R.mask[b] >> q) & 1)) o.push(R.nums[b * 25 + q]); return o; }
}
// Everyone else in the room: packs for the simulated regulars until every card is held by somebody.
function crowd(s, left, rnd) {
  const S = sessOf(s), out = [];
  while (left > 0) { const packs = {}; let k = 0; const want = Math.min(left, 6 * [1, 1, 2, 2, 2, 3, 3, 4, 5][rnd(9)]), fav = S.papers[rnd(S.papers.length)];
    while (k < want) { let c = rnd(10) < 7 ? fav : S.papers[rnd(S.papers.length)]; if (mixOf(s, c).length > want - k) c = 'blue'; packs[c] = (packs[c] || 0) + 1; k += mixOf(s, c).length; } out.push(packs); left -= k; }
  return out;
}
// ...and the strips: `left` = how many of each are still to be held. Some regulars like a ticket too.
function crowdX(out, left, rnd) { for (const k of POTS) if (left[k] > 0) for (let n = left[k], i = rnd(out.length), g = 0; n > 0 && g < 4000; i = (i + 1 + rnd(3)) % out.length, g++) { const o = out[i]; o.x = o.x || {}; if ((o.x[k] || 0) >= SPECIAL[k].max) continue; o.x[k] = (o.x[k] || 0) + 1; n--; } return out; }

// Takes n cards back from the regulars, so somebody new can sit down and the hall still holds the same number. Regulars without paper go home.
function makeRoom(hall, s, n) {
  let left = n; for (let i = hall.length - 1; i >= 0 && left > 0; i--) { const h = hall[i]; for (const c of Object.keys(h.packs)) { const z = mixOf(s, c).length; while (left > 0 && h.packs[c] > 0) { h.packs[c]--; if (z > left) h.packs.blue = (h.packs.blue || 0) + (z - left) / 6; left = Math.max(0, left - z); } if (!h.packs[c]) delete h.packs[c]; } }
  return hall.filter(h => Object.keys(h.packs).length || (h.x && Object.values(h.x).some(Boolean)));
}
function takeStrips(hall, k, n) { for (let i = hall.length - 1; i >= 0 && n > 0; i--) { const x = hall[i].x, t = Math.min(n, (x && x[k]) || 0); if (t) { x[k] -= t; n -= t; } } }

const Bingo = { makeRoom, takeStrips, pageAfter, canAddDn, lateCost, PATTERNS, SESSIONS, PAPER, PAPERS, COLORS, PRIZE, MAX_CARDS, LETTERS, CHANCE, FULL, FREE, BingoGame, Race, has, away, wayOf, pop, letterOf, callOf, sessOf, packP, packPrice, mixOf, prizeP, prizeOf, cleanPacks, cardsOf, costOf, shareOf, valueFrom, payback, crowd, SPECIAL, POTS, POT_MAX, hasDn, luckyPays, cleanX, xCost, xBack, cleanPots, planOf, worthFrom, crowdX };
if (typeof module !== 'undefined' && module.exports) module.exports = Bingo; else G.Bingo = Bingo;
})(typeof window !== 'undefined' ? window : globalThis);
