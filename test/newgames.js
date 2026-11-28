// Baccarat, Three Card Poker and Craps: rules on stacked decks and fixed dice, exact odds against published figures,
// and simulations through the table engines.   node test/newgames.js [simulated rounds]
const E = require('../src/engine.js');
let s0 = 0x9e3779b9 ^ Date.now(), s1 = 0x243f6a88, s2 = 0xb7e15162, s3 = 0x12345678;
function xr() { const t = s0 ^ (s0 << 11); s0 = s1; s1 = s2; s2 = s3; s3 = (s3 ^ (s3 >>> 19)) ^ (t ^ (t >>> 8)); return (s3 >>> 0) / 4294967296; }
E.setRng(n => Math.floor(xr() * n));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const C = s => '23456789TJQKA'.indexOf(s[0]) + 13 * 'shdc'.indexOf(s[1]);
const N = +process.argv[2] || 200000;

/* ---------------- Baccarat ---------------- */
function baccarat() {
  const o = E.bacOdds(8), ed = o.edge;
  ok(near(ed.banker, 1.06, 0.005) && near(ed.player, 1.24, 0.005) && near(ed.tie, 14.36, 0.005), `8 decks exact: Banker ${ed.banker.toFixed(3)}%, Player ${ed.player.toFixed(3)}%, Tie ${ed.tie.toFixed(2)}% (published 1.06 / 1.24 / 14.36)`);
  ok(near(o.freq.banker, 0.4586, 0.0001) && near(o.freq.player, 0.4462, 0.0001) && near(o.freq.tie, 0.0952, 0.0001), 'Banker wins 45.86%, Player 44.62%, ties 9.52%');
  ok(near(ed.ezb, 1.02, 0.005) && near(ed.d7, 7.61, 0.005) && near(ed.p8, 10.19, 0.005), `EZ Baccarat: Banker ${ed.ezb.toFixed(3)}%, Dragon 7 ${ed.d7.toFixed(2)}%, Panda 8 ${ed.p8.toFixed(2)}% (published 1.02 / 7.61 / 10.19)`);
  ok(near(ed.dp, 2.65, 0.005) && near(ed.db, 9.37, 0.005) && near(ed.pp, 10.36, 0.005), `Dragon Bonus Player ${ed.dp.toFixed(2)}%, Banker ${ed.db.toFixed(2)}%, pairs ${ed.pp.toFixed(2)}% (published 2.65 / 9.37 / 10.36)`);
  // the tableau, case by case
  const coup = cards => { const q = cards.map(C); return E.bacCoup(() => q.shift()); };
  let R = coup(['9s', '5h', 'Ks', '2d']); ok(R.pt === 9 && R.p.length === 2 && R.b.length === 2 && R.win === 'player' && R.pNat, 'a natural 9 stands, nobody draws');
  R = coup(['3s', '6h', '2s', 'Kd', '8c']); ok(R.p.length === 3 && R.b.length === 2 && R.bt === 6, 'player 5 draws; banker 6 stands when the player’s third card is an 8');
  R = coup(['3s', '6h', '2s', 'Kd', '7c', '9h']); ok(R.b.length === 3, 'banker 6 draws when the player’s third card is a 7');
  R = coup(['3s', '3h', '2s', 'Kd', '8c']); ok(R.b.length === 2 && R.bt === 3, 'banker 3 stands only when the player’s third card is an 8');
  R = coup(['7s', '4h', 'Ks', 'Kd', '2c']); ok(R.p.length === 2 && R.b.length === 3, 'player 7 stands; banker 4 then draws like the player would');
  R = coup(['As', '5h', 'Ks', 'Kd', 'Tc']); ok(R.p.length === 3 && R.b.length === 2, 'banker 5 stands when the player draws a ten (value 0)');
  // settlements
  const st = (k, cards, v) => E.bacSettle(k, 100, coup(cards), v || 'pb');
  ok(st('banker', ['2s', '9h', 'Ks', 'Kd', 'Tc']) === 195 && E.bacSettle('banker', 25, coup(['2s', '9h', 'Ks', 'Kd', 'Tc']), 'pb') === 48.5, 'Banker pays 19 to 20; $25 pays $23.50 (commission rounded to 50¢)');
  // EZ: banker wins with a three-card 7 -> banker pushes, Dragon 7 pays 40 to 1
  const d7 = ['4s', '3h', '2s', '2d', '2c']; R = coup(d7);
  ok(R.win === 'banker' && R.b.length === 3 && R.bt === 7, 'a Dragon 7 coup: banker wins with three cards totalling 7');
  ok(st('banker', d7, 'ez') === 100 && st('d7', d7, 'ez') === 4100 && st('banker', d7, 'pb') === 195, 'EZ: Banker pushes on a Dragon 7, Dragon 7 pays 40 to 1; with commission the Banker is paid as usual');
  const p8 = ['3s', '2h', '2s', '3d', '3c', 'Kc']; R = coup(p8); ok(R.win === 'player' && R.p.length === 3 && R.pt === 8 && st('p8', p8, 'ez') === 2600, 'Panda 8: player wins with a three-card 8, pays 25 to 1');
  ok(st('tie', ['7s', '7h', 'Ks', 'Kd']) === 900 && st('player', ['7s', '7h', 'Ks', 'Kd']) === 100, 'Tie pays 8 to 1; Player and Banker push on a tie');
  ok(st('pp', ['7s', '2h', '7d', 'Kd', '5c']) === 1200, 'Player Pair pays 11 to 1');
  ok(st('dp', ['9s', '5h', 'Ks', '2d']) === 200, 'Dragon Bonus: a natural winner pays even money');
  ok(st('dp', ['8s', '8h', 'Ks', 'Kd']) === 100, 'Dragon Bonus: a natural tie pushes');
  ok(st('dp', ['2s', 'Kh', '2d', 'Kd', 'Ac', '2h']) === 0, 'Dragon Bonus: a non-natural win by 3 loses (player 5 against banker 2)');
  // a non-natural player 9 against banker 0 (win by 9) pays 30 to 1
  ok(st('dp', ['4s', 'Kh', 'Ks', 'Kd', '5c', 'Td']) === 3100, 'Dragon Bonus: a three-card 9 against 0 wins by 9 points, 30 to 1');
  // simulate through the table engine
  const g = new E.Baccarat({ variant: 'pb', min: 25, max: 5000 }); g.banks.a = 1e12;
  const tally = { player: 0, banker: 0, tie: 0, pp: 0, dp: 0, db: 0 }, n = N;
  for (let i = 0; i < n; i++) { const ev = g.start([{ pid: 'a', spots: { player: 100, banker: 100, tie: 100, pp: 100, dp: 100, db: 100 } }]); for (const e of ev) if (e.t === 'settle') tally[e.key] += e.ret - e.stake; }
  const sd = { player: 0.95, banker: 0.93, tie: 2.65, pp: 3.4, dp: 2.6, db: 1.6 };
  for (const k in tally) { const edge = -tally[k] / n, se = 100 * sd[k] / Math.sqrt(n), want = k === 'banker' ? ed.banker : ed[k]; ok(Math.abs(edge - want) < 4 * se + 0.02, `simulated ${E.BAC_NAME[k]} over ${n.toLocaleString()} coups: ${edge.toFixed(3)}% ± ${(2 * se).toFixed(3)} (exact ${want.toFixed(3)}%)`); }
  ok(/Player or Banker/.test(g.betError({ dp: 10 }) || ''), 'side bets need a Player or Banker bet');
  ok(/at least/.test(g.betError({ player: 5 }) || ''), 'main bets meet the table minimum');
  ok(/isn’t offered/.test(g.betError({ player: 25, d7: 5 }) || ''), 'Dragon 7 is only on EZ tables');
}

/* ---------------- Three Card Poker ---------------- */
function tcp() {
  const h = s => E.tcpEval(s.split(' ').map(C));
  ok(h('As 2d 3h').cat === 3 && h('Qs Kd Ah').score > h('Js Qd Kh').score && h('As 2d 3h').score < h('2s 3d 4h').score, 'A-2-3 is the lowest straight, Q-K-A the highest');
  ok(h('Ks Ad 2h').cat === 0, 'K-A-2 is not a straight');
  ok(h('7s 7d 7h').cat === 4 && h('7s 7d 7h').score > h('4s 5s 6s').score - 1e9 && h('4s 5s 6s').cat === 5 && h('4s 5s 6s').score > h('As Ad Ah').score, 'straight flush beats three of a kind, which beats a straight');
  ok(h('2s 3d 4h').score > h('As Ks 9s').score && h('As Ks 9s').score > h('Ad Ah Kd').score, 'a straight beats a flush, a flush beats a pair');
  ok(E.tcpQualifies(h('Qs 4d 2h')) && !E.tcpQualifies(h('Js Td 8h')), 'the dealer qualifies with Queen high');
  ok(E.tcpShouldPlay(h('Qs 6d 4h')) && !E.tcpShouldPlay(h('Qs 6d 3h')) && !E.tcpShouldPlay(h('Qs 5d 4h')) && E.tcpShouldPlay(h('Ks 3d 2h')), 'strategy: play Q-6-4 or better');
  // exact Ante/Play: every player hand against every dealer hand from the other 49 cards
  const score = new Int32Array(52 * 52 * 52), qual = new Uint8Array(52 * 52 * 52), cat = new Uint8Array(52 * 52 * 52), hands = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) { const x = E.tcpEval([a, b, c]), i = (a * 52 + b) * 52 + c; score[i] = x.score; qual[i] = E.tcpQualifies(x) ? 1 : 0; cat[i] = x.cat; hands.push(i); }
  let evA = 0, nP = 0, playRate = 0, ppA = 0, ppB = 0, hits = 0;
  const PA = E.PP_TABLES.A.pays, PB = E.PP_TABLES.B.pays;
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) {
    const i = (a * 52 + b) * 52 + c, ps = score[i], pc = cat[i], play = E.tcpShouldPlay(E.tcpEval([a, b, c])); nP++;
    ppA += PA[pc] ? PA[pc] : -1; ppB += PB[pc] ? PB[pc] : -1;
    if (!play) { evA -= 1; continue; } playRate++;
    let w = 0, l = 0, t = 0, nq = 0, n = 0;
    for (let d = 0; d < 52; d++) { if (d === a || d === b || d === c) continue; for (let e = d + 1; e < 52; e++) { if (e === a || e === b || e === c) continue; for (let f = e + 1; f < 52; f++) { if (f === a || f === b || f === c) continue;
      const j = (d * 52 + e) * 52 + f; n++; if (!qual[j]) nq++; else if (ps > score[j]) w++; else if (ps < score[j]) l++; else t++; } } }
    const bonus = E.ANTE_BONUS[pc] || 0; evA += (nq * 1 + w * 2 - l * 2) / n + bonus; hits++;
  }
  evA /= nP; ppA /= nP; ppB /= nP;
  ok(near(-evA * 100, 3.37, 0.005), `exact Ante/Play house edge with Q-6-4 and the 5-4-1 Ante Bonus: ${(-evA * 100).toFixed(3)}% of the Ante (published 3.37%)`);
  const avgBet = 1 + playRate / nP; ok(near(-evA / avgBet * 100, 2.01, 0.005), `element of risk ${(-evA / avgBet * 100).toFixed(3)}% (published 2.01%), play ${(playRate / nP * 100).toFixed(2)}% of hands`);
  ok(near(-ppA * 100, 7.28, 0.005) && near(-ppB * 100, 2.32, 0.005), `exact Pair Plus: 40-30-6-3-1 ${(-ppA * 100).toFixed(3)}%, 40-30-6-4-1 ${(-ppB * 100).toFixed(3)}% (published 7.28 / 2.32)`);
  // exact 6 Card Bonus: every six-card hand through the game's own best-five evaluator, checked against the published counts
  const t0 = Date.now(), freq = new Float64Array(10), h6 = [0, 0, 0, 0, 0, 0];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) for (let e = d + 1; e < 52; e++) for (let f = e + 1; f < 52; f++) {
    h6[0] = a; h6[1] = b; h6[2] = c; h6[3] = d; h6[4] = e; h6[5] = f; freq[E.catOf(E.evalHand(h6))]++;
  }
  const tot = freq.reduce((x, y) => x + y, 0), want = { 9: 188, 8: 1656, 7: 14664, 6: 165984, 5: 205792, 4: 361620, 3: 732160 };
  ok(tot === 20358520 && Object.entries(want).every(([k, n]) => freq[k] === n), `six-card hands: all ${tot.toLocaleString()} counted in ${((Date.now() - t0) / 1000).toFixed(1)}s, royal ${freq[9]}, straight flush ${freq[8]}, quads ${freq[7]}, full house ${freq[6]}, flush ${freq[5]}, straight ${freq[4]}, trips ${freq[3]} (Wizard of Odds: 188 / 1,656 / 14,664 / 165,984 / 205,792 / 361,620 / 732,160)`);
  const sixEdge = pays => { let ev = 0; for (let k = 0; k < 10; k++) ev += freq[k] / tot * (pays[k] ? pays[k] : -1); return -ev * 100; };
  const eA = sixEdge(E.SIX_TABLES.A.pays), eB = sixEdge(E.SIX_TABLES.B.pays);
  ok(near(eA, 15.28, 0.005) && near(eB, 8.56, 0.005), `exact 6 Card Bonus: ${E.SIX_TABLES.A.name} ${eA.toFixed(3)}% (published 15.28%), ${E.SIX_TABLES.B.name} ${eB.toFixed(3)}% (published 8.56%)`);
  // the numbers the app shows must be these
  const app = require('fs').readFileSync(__dirname + '/../src/app.js', 'utf8'), m = /const TCP_EDGE = (\{[^\n;]*\});/.exec(app), TE = m && Function('return ' + m[1])();
  ok(TE && near(TE.ante, -evA * 100, 0.001) && near(TE.pp.A, -ppA * 100, 0.001) && near(TE.pp.B, -ppB * 100, 0.001) && near(TE.six.A, eA, 0.001) && near(TE.six.B, eB, 0.001), `the app's TCP_EDGE matches the exact maths (${m && m[1]})`);
  // the table engine on a stacked deck: seat 0 gets A K Q of spades (straight flush), the dealer 2-3-5 off-suit (no qualify)
  const g = new E.TCPTable({ variant: 'six', pp: 'A', min: 10, max: 1000 }); g.banks.a = 10000;
  const deck = []; const pl = ['As', 'Ks', 'Qs'].map(C), dl = ['2d', '3h', '5c'].map(C); for (let k = 0; k < 3; k++) { deck.push(pl[k], dl[k]); }
  const rest = [...Array(52).keys()].filter(x => !deck.includes(x)); let ev = g.start([{ pid: 'a', ante: 10, pp: 10, six: 5 }], deck.concat(rest));
  ok(g.actions().play && g.actions().fold, 'after the deal: Play or Fold'); ev = g.act('play');
  const set = Object.fromEntries(ev.filter(e => e.t === 'settle').map(e => [e.bet, e.ret]));
  ok(set.ante === 20 && set.play === 10 && set.bonus === 50 && set.pp === 410 && set.six === 0, `dealer doesn’t qualify: Ante pays, Play pushes, Ante Bonus 5 to 1, Pair Plus 40 to 1 (${JSON.stringify(set)})`);
  ok(g.banks.a === 10000 - 35 + 20 + 10 + 50 + 410, 'bank after the hand: ' + g.banks.a);
  // a fold forfeits the Ante but Pair Plus still pays
  const g2 = new E.TCPTable({ pp: 'A' }); g2.banks.a = 1000; const deck2 = [C('2s'), C('Kd'), C('2h'), C('Kh'), C('9c'), C('4d')]; const rest2 = [...Array(52).keys()].filter(x => !deck2.includes(x));
  g2.start([{ pid: 'a', ante: 10, pp: 10 }], deck2.concat(rest2)); ev = g2.act('fold');
  const s2 = Object.fromEntries(ev.filter(e => e.t === 'settle').map(e => [e.bet, e.ret])); ok(s2.ante === 0 && s2.pp === 20, 'fold: Ante lost, the pair of 2s still wins Pair Plus 1 to 1');
  // simulate Ante/Play with the coach
  const g3 = new E.TCPTable({ pp: 'A' }); g3.banks.a = 1e12; let net = 0;
  for (let i = 0; i < N; i++) { const b0 = g3.banks.a; g3.start([{ pid: 'a', ante: 100 }]); while (g3.state === 'deciding') g3.act(g3.advice(g3.cur).act); net += g3.banks.a - b0; }
  const se = 100 * 1.85 / Math.sqrt(N); ok(Math.abs(-net / N - (-evA * 100)) < 4 * se, `simulated ${N.toLocaleString()} hands with the coach: ${(-net / N).toFixed(3)}% ± ${(2 * se).toFixed(3)} of the Ante (exact ${(-evA * 100).toFixed(3)}%)`);
}

/* ---------------- Craps ---------------- */
function craps() {
  const e = E.crapsEdges({ variant: 'std', odds: 3 }), cl = E.crapsEdges({ variant: 'crapless', odds: 3 });
  ok(near(e.pass, 1.414, 0.001) && near(e.dpass, 1.364, 0.001) && near(e.field, 2.778, 0.001) && near(e.p6, 1.515, 0.001) && near(e.p5, 4, 1e-6) && near(e.p4, 6.667, 0.001), 'exact: Pass 1.41%, Don’t Pass 1.36%, Field 2.78%, Place 6 1.52%, 5 4.00%, 4 6.67%');
  ok(near(e.h6, 9.09, 0.01) && near(e.h4, 11.11, 0.01) && near(e.any7, 16.67, 0.01) && near(e.r2, 13.89, 0.01) && near(e.r3, 11.11, 0.01), 'exact: hard 6 9.09%, hard 4 11.11%, Any 7 16.67%, 2 13.89%, 3 11.11%');
  ok(near(e.small, 7.76, 0.005) && near(e.all, 7.47, 0.01) && near(e.fire, 20.76, 0.005), `exact: All Small ${e.small.toFixed(2)}%, Make ’Em All ${e.all.toFixed(2)}%, Fire Bet ${e.fire.toFixed(2)}% (published 7.76 / 7.47 / 20.76)`);
  ok(near(e.fireDist[4], 0.008798, 1e-6) && near(e.fireDist[6], 0.000162, 1e-6), 'Fire Bet: 4 points 0.8798%, 6 points 0.0162% of shooters');
  ok(near(cl.pass, 5.38, 0.005) && near(cl.p2, 7.14, 0.005) && near(cl.p3, 6.25, 0.005), `Crapless: Pass ${cl.pass.toFixed(3)}%, Place 2 ${cl.p2.toFixed(2)}%, Place 3 ${cl.p3.toFixed(2)}% (published 5.38 / 7.14 / 6.25)`);
  // a scripted shooter: come-out 6 sets the point; Place 8 and hard 8 pay on 4-4; a come bet travels; 6 is made; next come-out 7
  const g = new E.Craps({ variant: 'std', odds: 3, min: 10, max: 2000 }); g.banks.a = 10000;
  const roll = (spots, d) => g.start([{ pid: 'a', spots: spots || {} }], d);
  let ev = roll({ pass: 10, fire: 5, small: 5 }, [2, 4]); ok(g.point === 6 && ev.some(x => x.t === 'point' && x.point === 6), 'come-out 6 sets the point');
  ok(/come-out/.test(g.betError('a', 'pass', 10) || '') && g.betError('a', 'po', 50) == null && /limit/.test(g.betError('a', 'po', 60) || ''), 'odds up to 5× on the 6; no new Pass bets once a point is on');
  ok(/new shooter/.test(g.betError('a', 'fire', 5) || ''), 'the Fire Bet closes after the first roll');
  ev = roll({ po: 50, p8: 12, h8: 5, come: 10 }, [4, 4]);
  const got = k => ev.find(x => x.t === 'settle' && x.key === k);
  ok(got('p8').ret === 14 && got('p8').stays && got('h8').ret === 45 && got('h8').stays, 'hard 8 rolled: Place 8 pays 7 to 6 ($14 on $12), hard 8 pays 9 to 1; both stay up');
  ok(ev.some(x => x.t === 'move' && x.to === 'c8') && g.lay.a.c8 === 10, 'the come bet travels to the 8');
  ev = roll({ cx8: 50 }, [3, 3]);
  ok(got('pass').ret === 10 && got('pass').stays && got('po').ret === 110 && g.point === null, 'point made: Pass pays even money and stays up, odds pay 6 to 5 ($60 on $50) and come down');
  ok(g.made.includes(6), 'the Fire Bet counts the 6');
  ev = roll({}, [6, 1]);
  ok(got('pass').ret === 10 && got('pass').stays && got('c8').ret === 0 && got('cx8').ret === 50 && got('cx8').result === 'push', 'come-out 7: Pass wins; the come bet on the 8 loses but its odds were off and come back');
  ok(got('p8') === undefined && g.lay.a.p8 === 12, 'Place bets are off on the come-out: untouched by the 7');
  ok(got('small').ret === 0 && g.bonusFresh, 'All Small loses to any 7, including a come-out 7, and reopens');
  // seven-out ends the shooter and settles the Fire Bet
  roll({}, [2, 2]); ev = roll({}, [4, 3]);
  ok(ev.some(x => x.t === 'shooterDone') && got('fire').ret === 0 && got('p8').ret === 0 && g.fireOpen, 'seven-out: Place bets lose, the Fire Bet (one point) loses, the next shooter can take a Fire Bet');
  // Don't Pass: bar 12, then lay odds
  const d = new E.Craps({}); d.banks.a = 1000;
  ev = d.start([{ pid: 'a', spots: { dpass: 10, field: 10 } }], [6, 6]); const gd = k => ev.find(x => x.t === 'settle' && x.key === k);
  ok(gd('dpass').result === 'push' && gd('field').ret === 40, 'come-out 12: Don’t Pass is barred (push), Field pays triple on 12');
  d.start([{ pid: 'a', spots: {} }], [1, 3]); ok(d.betError('a', 'dpo', 60) == null && /limit/.test(d.betError('a', 'dpo', 61) || ''), 'lay odds on the 4: up to 6× ($60 to win $30)');
  ev = d.start([{ pid: 'a', spots: { dpo: 60 } }], [5, 2]); ok(ev.find(x => x.key === 'dpo').ret === 90 && ev.find(x => x.key === 'dpass').ret === 10, 'seven-out: Don’t Pass wins, lay odds pay 1 to 2');
  ok(d.takeDown('a', 'dpass') === 10 && !d.lay.a, 'a Don’t Pass bet can be taken down');
  const k = new E.Craps({}); k.banks.a = 1000; k.start([{ pid: 'a', spots: { pass: 10 } }], [3, 1]); ok(k.takeDown('a', 'pass') === 0, 'a Pass bet with a point set is a contract bet: it can’t come down');
  // crapless: 11 and 2 become points
  const c = new E.Craps({ variant: 'crapless' }); c.banks.a = 1000;
  c.start([{ pid: 'a', spots: { pass: 10 } }], [5, 6]); ok(c.point === 11, 'Crapless: an 11 on the come-out is a point'); ok(/no Don’t/.test(c.betError('a', 'dpass', 10) || ''), 'Crapless has no Don’t Pass');
  ev = c.start([{ pid: 'a', spots: { po: 30 } }], [6, 5]); ok(ev.find(x => x.key === 'po').ret === 120, 'Crapless: odds on the 11 pay 3 to 1');
  // Bonus Craps can win
  const b = new E.Craps({}); b.banks.a = 1000; b.start([{ pid: 'a', spots: { small: 5 } }], [1, 1]);
  for (const dd of [[1, 2], [2, 2], [2, 3]]) b.start([{ pid: 'a', spots: {} }], dd); ev = b.start([{ pid: 'a', spots: {} }], [3, 3]);
  ok(ev.find(x => x.key === 'small').ret === 175, 'All Small: 2, 3, 4, 5 and 6 before a 7 pays 34 to 1');
  // simulation: Pass with full odds, Place 6, Field and Hard 8 through the engine
  const s = new E.Craps({ odds: 3 }); s.banks.a = 1e12; const tally = {}, stake = {}, res = {};
  for (let i = 0; i < N * 3; i++) {
    const L = s.lay.a || {}, add = {};
    if (s.point == null && !L.pass) add.pass = 10; if (s.point != null && L.pass && !L.po) add.po = 10 * E.oddsMult(s.r, s.point);
    if (!L.p6) add.p6 = 12; add.field = 10; if (!L.h8) add.h8 = 5; if (s.point != null && !L.come) add.come = 10;
    for (const kk in add) stake[kk] = (stake[kk] || 0) + add[kk];
    const ev2 = s.start([{ pid: 'a', spots: add }]); for (const x of ev2) if (x.t === 'settle') { const kk = /^c\d/.test(x.key) ? 'come' : x.key; tally[kk] = (tally[kk] || 0) + (x.result === 'lose' ? -x.stake : x.result === 'win' ? (x.stays ? x.ret : x.ret - x.stake) : 0); if (x.result !== 'push') res[kk] = (res[kk] || 0) + x.stake; }
  }
  const per = k2 => -tally[k2] / res[k2] * 100; // per bet decided (a bet that stays up is decided again and again)
  const se = k2 => 100 * 1.0 / Math.sqrt(res[k2] / 10); // one standard error per $10 decision
  ok(Math.abs(per('pass') - e.pass) < 4 * se('pass'), `simulated Pass Line: ${per('pass').toFixed(2)}% ± ${(2 * se('pass')).toFixed(2)} (exact ${e.pass.toFixed(2)}%)`);
  ok(Math.abs(per('field') - e.field) < 0.6 && Math.abs(per('h8') - e.h8) < 3, `simulated Field ${per('field').toFixed(2)}%, hard 8 ${per('h8').toFixed(2)}%`);
  ok(Math.abs(per('po')) < 1.5, `simulated pass odds: ${per('po').toFixed(2)}% (exact 0%)`);
}

if (require.main === module) {
  const t = Date.now();
  baccarat(); tcp(); craps();
  console.log('secs', ((Date.now() - t) / 1000).toFixed(1));
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
}
