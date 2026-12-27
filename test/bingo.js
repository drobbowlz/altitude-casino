// Summit Bingo's rules: node test/bingo.js [sessions of each kind]
const E = require('../src/engine.js'), B = require('../src/bingo.js'), N = +process.argv[2] || 1500;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL', m); } };
const P = B.PATTERNS, m = s => [...s.replace(/\s/g, '')].reduce((a, c, i) => c === '1' ? a | 1 << i : a, 0) | B.FREE, near = (a, b, d) => Math.abs(a - b) <= d;

// how many ways each pattern can be made, and pictures that must and must not count
for (const [k, w] of [['single', 12], ['double', 66], ['triple', 220], ['hard', 8], ['hard2', 28], ['six', 24], ['nine', 9], ['out', 4], ['crazyl', 4], ['cover', 1], ['letterx', 1], ['fly', 1], ['slant', 16], ['five', 4], ['eight', 4], ['frame', 1]]) ok(P[k].ways.length === w && new Set(P[k].ways).size === w, `${k}: ${P[k].ways.length} ways, not ${w}`);
for (const [k, s, y] of [
  ['hard', '00000 11111 00000 00000 00000', 1], ['hard', '00000 00000 11011 00000 00000', 0], ['hard', '10000 01000 00000 00010 00001', 0], ['single', '00000 00000 11011 00000 00000', 1], ['single', '10000 01000 00000 00010 00001', 1],
  ['double', '10000 11000 11011 10010 10001', 1], ['double', '10000 10000 10011 10000 10000', 0], ['hard2', '11111 00000 00000 00000 11111', 1], ['hard2', '11111 00000 11011 00000 00000', 0], ['six', '00000 00000 01100 01110 00000', 0], ['six', '00000 01110 01010 00000 00000', 1], ['six', '00011 00011 00011 00000 00000', 1],
  ['nine', '00000 01110 01010 01110 00000', 1], ['nine', '11100 11100 11000 00000 00000', 1], ['out', '00000 11111 00000 00000 00000', 0], ['out', '00001 00001 00001 00001 00001', 1], ['crazyl', '10000 10000 10000 10000 11111', 1], ['crazyl', '00100 00100 00000 00100 11111', 0],
  ['triple', '11111 00011 00001 01001 10001', 1], ['triple', '11111 00001 00001 00001 00001', 0], ['cover', '11111 11111 11011 11111 11111', 1], ['cover', '11111 11111 11011 11111 11101', 0], ['fly', '10001 11011 11011 11011 10001', 1], ['five', '00111 00001 00001 00000 00000', 1], ['eight', '11100 10100 11000 00000 00000', 1], ['frame', '11111 10001 10001 10001 11111', 1], ['slant', '10000 01000 00000 11111 00001', 1]]) ok(B.has(k, m(s)) === !!y, `${k} on ${s}`);
ok(B.away('cover', B.FREE).n === 24 && B.away('hard', m('00000 11110 00000 00000 00000')).n === 1 && B.away('nine', m('00000 01110 01010 01100 00000')).n === 1, 'how far away a card is');
ok(B.letterOf(15) === 'B' && B.letterOf(16) === 'I' && B.letterOf(45) === 'N' && B.letterOf(60) === 'G' && B.letterOf(75) === 'O' && B.callOf(7) === 'B 7', 'letters');

// the printed prices and prizes at Stage 1, and the house share of every color
ok(['blue', 'red', 'green', 'tan', 'rainbow'].map(c => B.packPrice('regular', c, 5)).join() === '20,35,50,65,60', 'prices at Stage 1'); ok(['blue', 'red', 'green', 'tan'].map(c => B.prizeOf('regular', 0, c, 5)).join() === '50,100,150,200', 'prizes at Stage 1');
ok(B.packPrice('last', 'red', 5) === 17.5 && B.packPrice('shapes', 'rainbow', 5) === 75, 'half packs and Shapes paper');
for (const s in B.SESSIONS) for (const c of B.SESSIONS[s].papers) { const b = B.payback(s, c); ok(c === 'rainbow' ? b > .925 && b < .985 : b > .935 && b < .945, `${s} ${c} gives back ${(b * 100).toFixed(2)}%`); }
ok(JSON.stringify(B.cleanPacks('regular', { blue: 9, tan: 3, nope: 4, red: -2 })) === '{"blue":5}' && JSON.stringify(B.cleanPacks('regular', { rainbow: 3, blue: 1 })) === '{"blue":1,"rainbow":2}', 'no more than 30 cards');
for (const s in B.SESSIONS) { const p = { blue: 1, red: 2, rainbow: 1 }; ok(near(B.valueFrom(s, p, 0, 5), B.costOf(s, p, 5), .011), s + ': the shares of all games add up to the price'); ok(B.valueFrom(s, p, 99, 5) === 0, 'nothing left at the end'); }

// whole sessions
let seed = 12345; const rnd = k => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * k); };
const PLAN = { last: 64, regular: 212, action: 208, triple: 202, shapes: 174, big: 203, grand: 198 };
for (const s in B.SESSIONS) {
  const S = B.SESSIONS[s], my = B.cleanPacks(s, { blue: 1 }), T = Math.max(60, Math.round(N * 300 / S.room * (S.dual ? .8 : 1))); let balls = 0, back = 0, wins = 0, any = 0, ties = 0, tot = 0, sq = 0;
  for (let t = 0; t < T; t++) {
    const crowd = B.crowd(s, S.room - 6, rnd), G = new B.BingoGame({ sess: s, min: 5, rnd, hands: [{ id: 'me', packs: my }, ...crowd.map((p, i) => ({ id: 'r' + i, packs: p }))] }); let got = 0, pages = 0, games = 0, guard = 0, called = new Set(), last = null;
    if (!t) ok(G.N === S.room && crowd.every(p => B.cardsOf(s, p).length <= 30), `${s}: ${G.N} cards in the room`);
    while (G.phase !== 'over' && guard++ < 1500) for (const e of G.step()) {
      if (e.t === 'page') { pages++; called = new Set(); if (!t) for (const c of G.cardsFor('me')) { ok(c.nums.every((x, i) => i === 12 ? x === 0 : x > (i % 5) * 15 && x <= (i % 5) * 15 + 15) && new Set(c.nums).size === 25, 'a fair card'); if (S.dual) ok(new Set(c.nums.concat(c.alt)).size === 49, 'two numbers in every square'); } }
      if (e.t === 'game') { games++; last = e; if (!t) ok(G.S.games[e.i].cont === (pages > 0 && !!e.cont), 'same page'); }
      if (e.t === 'ball') { if (called.has(e.n)) ok(false, 'the same ball twice'); called.add(e.n); for (const x of e.also || []) called.add(x); balls++; if (e.wild != null) ok((e.also.concat(e.n)).every(x => x % 10 === e.n % 10) && e.k === 1, 'wild number'); }
      if (e.t === 'bingo') { ties += e.wins.length > 1; tot++; for (const w of e.wins) { if (!w.nums.every((x, i) => i === 12 || !((w.way >> i) & 1) || called.has(x) || (w.alt && called.has(w.alt[i])))) ok(false, 'a winner with a number that was never called'); if (!B.has(e.pat, w.way | B.FREE)) ok(false, 'a winner without the pattern'); if (w.id === 'me') { got += w.pay; wins++; } }
        if (!near(e.wins.reduce((a, w) => a + w.pay / w.full, 0), 1, .01)) ok(false, 'the prize is shared'); }
    }
    if (!t) ok(pages === S.pages.length && games === S.games.length, `${s}: ${pages} pages and ${games} games`); back += got; sq += got * got; any += got > 0;
  }
  const cost = B.costOf(s, my, 5), rtp = back / T / cost, se = Math.sqrt(Math.max(0, sq / T - (back / T) ** 2) / T) / cost;
  console.log(`${S.name.padEnd(18)} ${T} sessions  ${(balls / T).toFixed(0)} balls  ${(ties / tot * 100).toFixed(0)}% shared  one Blue pack: ${(wins / T).toFixed(2)} wins, wins something in ${(any / T * 100).toFixed(0)}%, back ${(rtp * 100).toFixed(1)}% ±${(se * 100).toFixed(1)} (exact ${(B.payback(s, 'blue') * 100).toFixed(1)}%)`);
  ok(near(balls / T, PLAN[s], 6), `${s}: ${(balls / T).toFixed(1)} balls, the plan says ${PLAN[s]}`); ok(Math.abs(rtp - B.payback(s, 'blue')) < 4 * se + .01, s + ': money back');
}
// the climb: sessions open by level or with one unlock token, and every game played counts for achievements and challenges
{ const Host = require('../src/host.js'), pid = 'player-bingo001', run = (lvl, keys, pr, sess) => { const L = new Host.Lobby(Host.realClock, { allowSolo: true }), got = [], evs = []; L.hello({ pid, secret: pid + '-secret-0123456789', name: 'Dan', avatar: { i: 1, c: 1 }, lvl, pr, keys }, m => { got.push(m); if (m.t === 'ev') evs.push(...m.evs); });
    L.handle(pid, { t: 'create', game: 'bingo', solo: true, limitIdx: 0, rules: {}, worth: 5000 }); const packs = { blue: 2 }; L.handle(pid, { t: 'act', a: 'paper', sess, packs, paid: B.costOf(sess, B.cleanPacks(sess, packs), 5) }); const err = got.find(m => m.t === 'error'); if (err) return err.msg;
    const T = L.tables.get(L.where.get(pid)); for (let i = 0; i < 4000 && T.inRound(); i++) L.handle(pid, { t: 'act', a: 'next' }); return evs; };
  ok(/opens at level 42/.test(run(41, [], 0, 'grand')) && /opens at level 4\./.test(run(1, [], 3, 'action')) && Array.isArray(run(1, ['bingo'], 1, 'grand')), 'a session waits for its level, and one unlock token opens them all');
  let won = 0, solo = 0, games = 0, bad2 = 0; for (let k = 0; k < 12; k++) { const evs = run(1, [], 0, 'regular'), A = evs.filter(e => e.t === 'ach'), W = evs.filter(e => e.t === 'bingo'); if (A.length !== W.length || new Set(A.map(e => e.id)).size !== A.length) bad2++; for (const [i, e] of A.entries()) { const f = e.facts[pid], m = W[i].wins.filter(w => w.id === pid).length; games++; won += f.c['bingo.won'] || 0; solo += f.c['bingo.solo'] || 0; if (f.c['bingo.game'] !== 1 || !!f.c['bingo.won'] !== m > 0 || !!f.c['bingo.cover'] !== (m > 0 && W[i].pat === 'cover') || f.set['bingo.sessions'][0] !== 'regular') bad2++; } }
  ok(!bad2 && games >= 12 * 13 && won > 0 && solo <= won, `every game counts once for achievements and challenges (${games} games, ${won} won, ${solo} alone)`);
  ok(E.ACH.filter(a => a.cat === 'bingo').length === 5 && Object.keys(B.SESSIONS).length === E.ACH.find(a => a.id === 'bingo-all').steps[0] && E.CH_T.filter(c => c.g === 'bingo').every(c => ['bingo.game', 'bingo.won'].includes(c.key)), 'five achievements and two challenges'); }
console.log(bad ? `${bad} of ${n} checks FAILED` : `ALL ${n} CHECKS PASSED`); process.exit(bad ? 1 : 0);
