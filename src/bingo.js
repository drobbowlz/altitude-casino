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

/* ---------- one session ---------- */
// hands: [{ id, packs }], everyone in the room, players first. Every call of step() is one beat: a game begins, a ball comes up, or it's over.
class BingoGame {
  constructor(o) {
    this.s = o.sess; this.S = sessOf(o.sess); this.min = o.min; this.rnd = o.rnd || E.getRng(); this.hands = o.hands;
    this.col = []; this.own = []; this.idx = []; o.hands.forEach((H, h) => { H.from = this.col.length; cardsOf(this.s, H.packs).forEach((c, i) => { this.col.push(c); this.own.push(h); this.idx.push(i); }); H.n = this.col.length - H.from; });
    const N = this.N = this.col.length; this.nums = new Uint8Array(N * 25); this.alt = this.S.dual ? new Uint8Array(N * 25) : null; this.pos = new Int8Array(N * 76); this.mask = new Int32Array(N); this.done = new Uint8Array(N);
    this.i = -1; this.phase = 'ready'; this.called = []; this.bag = []; this.balls = 0;
  }
  get game() { return this.S.games[this.i] || null; }
  deal() {
    const { N, rnd, nums, alt, pos } = this; pos.fill(-1); this.mask.fill(FREE); this.done.fill(0); this.called = []; this.wild = -1;
    const p = new Uint8Array(15), need = alt ? 10 : 5;
    for (let c = 0; c < N; c++) for (let L = 0; L < 5; L++) {
      for (let i = 0; i < 15; i++) p[i] = i;
      for (let i = 0; i < need; i++) { const j = i + rnd(15 - i), t = p[i]; p[i] = p[j]; p[j] = t; const r = i % 5, q = r * 5 + L, n = L * 15 + p[i] + 1; if (q === 12) continue; if (i < 5) nums[c * 25 + q] = n; else alt[c * 25 + q] = n; pos[c * 76 + n] = q; }
    }
    const b = this.bag = Array.from({ length: 75 }, (_, i) => i + 1); for (let i = 74; i > 0; i--) { const j = rnd(i + 1), t = b[i]; b[i] = b[j]; b[j] = t; }
  }
  cardAt(c) { const o = { col: this.col[c], nums: Array.from(this.nums.subarray(c * 25, c * 25 + 25)) }; if (this.alt) o.alt = Array.from(this.alt.subarray(c * 25, c * 25 + 25)); return o; }
  cardsFor(id) { const H = this.hands.find(h => h.id === id); return H ? Array.from({ length: H.n }, (_, i) => this.cardAt(H.from + i)) : []; }
  mark(n) { for (let c = 0; c < this.N; c++) { const q = this.pos[c * 76 + n]; if (q >= 0) this.mask[c] |= 1 << q; } }
  prizes() { const o = {}; for (const c of new Set(this.col.concat(COLORS.filter(x => this.S.cover[x])))) o[c] = prizeOf(this.s, this.i, c, this.min); return o; }
  // the fewest numbers any card of this player still needs, and which
  near(id) { const H = this.hands.find(h => h.id === id), g = this.game; if (!H || !g) return null; let b = { n: 99 }; for (let i = 0; i < H.n; i++) { const c = H.from + i; if (this.done[c]) continue; const a = away(g.pat, this.mask[c]); if (a.n < b.n) b = { n: a.n, card: i, way: a.way }; } return b; }
  step() {
    if (this.phase === 'over') return [];
    if (this.phase !== 'call') { // the next game: a new page, or the same one playing on
      if (this.i + 1 >= this.S.games.length) { this.phase = 'over'; return [{ t: 'over' }]; }
      this.i++; const g = this.game, evs = []; if (!g.cont || !this.bag.length) { this.deal(); evs.push({ t: 'page', page: g.page }); }
      if (g.cov > 0) for (let c = 0; c < this.N; c++) if (this.mask[c] === FULL) this.done[c] = 1; // a card that has had its coverall is finished
      this.phase = 'call'; this.at = this.called.length; evs.push({ t: 'game', i: this.i, g: g.g, pat: g.pat, name: g.name, page: g.page, cont: g.cont, wild: g.wild, x: g.x, cov: g.cov, prizes: this.prizes() }); return evs;
    }
    const n = this.bag.shift(), g = this.game, ev = { t: 'ball', n, k: this.called.length + 1 }; this.balls++;
    if (g.wild && this.wild < 0) { // the first ball's last digit is wild: every number that ends in it counts as called
      this.wild = n % 10; const also = []; for (let x = 1; x <= 75; x++) if (x % 10 === this.wild) { this.mark(x); this.called.push(x); if (x !== n) also.push(x); } this.bag = this.bag.filter(x => x % 10 !== this.wild); ev.wild = this.wild; ev.also = also; return [ev];
    }
    this.called.push(n); this.mark(n); const w = []; for (let c = 0; c < this.N; c++) if (!this.done[c] && has(g.pat, this.mask[c])) w.push(c);
    if (!w.length) return [ev];
    this.phase = 'won'; return [ev, { t: 'bingo', i: this.i, g: g.g, pat: g.pat, cov: g.cov, ball: n, balls: this.called.length - this.at, wins: w.map(c => Object.assign(this.cardAt(c), { id: this.hands[this.own[c]].id, card: this.idx[c], way: wayOf(g.pat, this.mask[c]), marks: this.mask[c], full: prizeOf(this.s, this.i, this.col[c], this.min), pay: cents(prizeOf(this.s, this.i, this.col[c], this.min) / w.length) })) }];
  }
  // ---------- the test tools: choose what comes up next (only ever in a hall of your own) ----------
  first(list) { const L = list.filter(n => this.bag.includes(n)); this.bag = L.concat(this.bag.filter(n => !L.includes(n))); }
  needs(id) { const a = this.near(id); if (!a || a.n > 30) return []; const H = this.hands.find(h => h.id === id), c = H.from + a.card, o = []; for (let q = 0; q < 25; q++) if ((a.way >> q) & 1 && !((this.mask[c] >> q) & 1)) o.push(this.nums[c * 25 + q]); return o; }
}
// Everyone else in the room: packs for the simulated regulars until every card is held by somebody.
function crowd(s, left, rnd) {
  const S = sessOf(s), out = [];
  while (left > 0) { const packs = {}; let k = 0; const want = Math.min(left, 6 * [1, 1, 2, 2, 2, 3, 3, 4, 5][rnd(9)]), fav = S.papers[rnd(S.papers.length)];
    while (k < want) { let c = rnd(10) < 7 ? fav : S.papers[rnd(S.papers.length)]; if (mixOf(s, c).length > want - k) c = 'blue'; packs[c] = (packs[c] || 0) + 1; k += mixOf(s, c).length; } out.push(packs); left -= k; }
  return out;
}

const Bingo = { PATTERNS, SESSIONS, PAPER, PAPERS, COLORS, PRIZE, MAX_CARDS, LETTERS, CHANCE, FULL, FREE, BingoGame, has, away, wayOf, pop, letterOf, callOf, sessOf, packP, packPrice, mixOf, prizeP, prizeOf, cleanPacks, cardsOf, costOf, shareOf, valueFrom, payback, crowd };
if (typeof module !== 'undefined' && module.exports) module.exports = Bingo; else G.Bingo = Bingo;
})(typeof window !== 'undefined' ? window : globalThis);
