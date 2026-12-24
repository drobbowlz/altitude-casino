// Blackjack variants: exact side-bet odds, rules checks on rigged hands, and simulated house edges
// (Free Bet, Double Exposure, Blackjack Match side bets) played with the coach's advice.   node test/variants.js [rounds]
const E = require('../src/engine.js');
let s0 = 0x9e3779b9 ^ Date.now(), s1 = 0x243f6a88, s2 = 0xb7e15162, s3 = 0x12345678;
function xr() { const t = s0 ^ (s0 << 11); s0 = s1; s1 = s2; s2 = s3; s3 = (s3 ^ (s3 >>> 19)) ^ (t ^ (t >>> 8)); return (s3 >>> 0) / 4294967296; }
E.setRng(n => Math.floor(xr() * n));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function sim(rules, N, sides) {
  const g = new E.Blackjack(rules, 1e12); let net = 0, sq = 0; const sideNet = {}, sideBet = {};
  for (let i = 0; i < N; i++) {
    const b0 = g.bank; let ev = g.start([0, 100, 0], null, sides ? [null, sides, null] : null);
    const all = ev.slice();
    if (g.state === 'insurance') all.push(...g.insurance({}));
    while (g.state === 'playing') all.push(...g.act(g.advice()));
    let sn = 0; for (const e of all) if (e.t === 'side') { sideNet[e.key] = (sideNet[e.key] || 0) + e.ret - e.bet; sideBet[e.key] = (sideBet[e.key] || 0) + e.bet; sn += e.ret - e.bet; }
    const d = (g.bank - b0) - sn; net += d; sq += d * d / 1e4;
  }
  const mean = net / N / 100, sd = Math.sqrt(sq / N - mean * mean);
  const out = { edge: -mean * 100, se: 100 * sd / Math.sqrt(N), sides: {} };
  for (const k in sideNet) out.sides[k] = -100 * sideNet[k] / sideBet[k];
  return out;
}
module.exports = { sim };
// Deal exact cards: the burn card, then players and dealer in turn, then hits.
const C = str => '23456789TJQKA'.indexOf(str[0]) + 13 * 'shdc'.indexOf(str[1]);
function rig(rules, cards, bet, sides) {
  const g = new E.Blackjack(rules, 1000); g.shoe.cards = ['2c'].concat(cards).map(C).concat(Array(400).fill(C('2c'))); g.shoe.pos = 0; g.shoe.cut = 999; g.shoe.needsShuffle = false;
  const ev = g.start([bet || 100], null, sides ? [sides] : null); return { g, ev };
}
function rules() {
  let x, ev;
  // Free double on hard 11, dealer finishes on 22 (T,6,6 mixed suits): the hand pushes, only the real chips come back; Push 22 pays 8 to 1.
  x = rig({ variant: 'free' }, ['6s', '6d', '5h', 'Tc', 'Td', '6c'], 100, { p22: 10 });
  ok(x.g.actions().free && x.g.actions().free.double, 'free bet: hard 11 doubles free');
  ev = x.g.act('double'); ok(ev.find(e => e.t === 'double').free, 'free bet: the double is marked free');
  ok(ev.some(e => e.t === 'settle' && e.result === 'push'), 'free bet: dealer 22 pushes a player 21');
  ok(ev.some(e => e.t === 'side' && e.key === 'p22' && e.ret === 90), 'Push 22 pays 8 to 1 on a mixed dealer 22');
  ok(x.g.bank === 1000 - 110 + 100 + 90, 'free bet: bank after push and Push 22 win (' + x.g.bank + ')');
  ok(E.push22Result([C('Th'), C('6h'), C('6h')]).pays === 50 && E.push22Result([C('Th'), C('6d'), C('6h')]).pays === 20 && E.push22Result([C('Ts'), C('6d'), C('6h')]).pays === 8 && !E.push22Result([C('Ts'), C('6d'), C('7h')]), 'Push 22: suited 50, colored 20, other 8, 23 loses');
  // A player blackjack is paid 3 to 2 even when the dealer later makes 22.
  x = rig({ variant: 'free' }, ['As', '6d', 'Kh', 'Tc', 'Td'], 100); ok(x.g.bank === 1150, 'free bet: blackjack paid 3 to 2 at once, untouched by dealer 22 (' + x.g.bank + ')');
  // Push 22 loses to a dealer blackjack, and the dealer plays out for Push 22 even when every hand has busted.
  x = rig({ variant: 'free' }, ['Ts', 'Ad', '9h', 'Kc'], 100, { p22: 5 }); x.g.state === 'insurance' && x.g.insurance({});
  ok(x.g.bank === 1000 - 105, 'Push 22 loses to a dealer blackjack (' + x.g.bank + ')');
  x = rig({ variant: 'free' }, ['Ts', '6d', '6h', 'Tc', 'Td', '6c', '6s'], 100, { p22: 5 }); ev = x.g.act('hit');
  ok(ev.some(e => e.t === 'side' && e.key === 'p22' && e.win), 'dealer draws out to 22 for Push 22 after the player busts');
  // Free split of 8s, free double on the first hand, both hands win: 100 real + 100 free + 100 free all win.
  x = rig({ variant: 'free' }, ['8s', 'Td', '8h', '7c', '3c', 'Tc', 'Ts']);
  ok(x.g.actions().free && x.g.actions().free.split, 'free bet: 8s split free'); x.g.act('split'); ok(x.g.bank === 900, 'free split costs nothing');
  x.g.act('double'); x.g.act('stand'); ok(x.g.bank === 1300, 'free split + free double, both win: +$300 (' + x.g.bank + ')');
  // Tens split for real money only.
  x = rig({ variant: 'free' }, ['Ks', '9d', 'Qh', '7c']); ok(!(x.g.actions().free && x.g.actions().free.split) && x.g.actions().split, 'free bet: tens are not a free split');
  // A free hand that loses costs nothing.
  x = rig({ variant: 'free' }, ['8s', 'Td', '8h', '9c', 'Tc', 'Th', '9s']); x.g.act('split'); x.g.act('stand'); x.g.act('stand');
  ok(x.g.bank === 900 + 0, 'free bet: real 18 and free 17 both lose to 19: only the $100 is lost (' + x.g.bank + ')');
  ok(x.g.advice && typeof x.g.advice === 'function', 'coach available');
  // Double Exposure: dealer 18 vs player 18 - the dealer wins the tie.
  x = rig({ variant: 'dx' }, ['Ts', '9d', '8h', '9c']); ok(x.ev.every(e => !(e.t === 'card' && e.spot === -1 && e.down)), 'double exposure: both dealer cards face up');
  ok(!x.g.actions().double, 'double exposure: no double on hard 18'); x.g.act('stand'); ok(x.g.bank === 900, 'double exposure: tie goes to the dealer');
  x = rig({ variant: 'dx' }, ['As', 'Ah', 'Kd', 'Qs']); ok(x.g.bank === 1100 && x.g.state === 'betting', 'double exposure: tied blackjacks go to the player, paid even money');
  x = rig({ variant: 'dx' }, ['Ts', 'Ah', 'Kd', 'Qs']); ok(x.g.bank === 900, 'double exposure: dealer blackjack beats 20');
  x = rig({ variant: 'dx' }, ['As', '9h', 'Kd', '8s']); ok(x.g.bank === 1100, 'double exposure: blackjack pays even money');
  x = rig({ variant: 'dx' }, ['5s', '9h', '5d', '8s']); ok(x.g.actions().double, 'double exposure: hard 10 may double'); x = rig({ variant: 'dx' }, ['As', '9h', '6d', '8s']); ok(!x.g.actions().double, 'double exposure: no double on soft 17');
  // Blackjack Match: A♠K♠ for the player, A♠K♠ for the dealer (six decks, so the same cards can come twice).
  x = rig({ variant: 'match' }, ['As', 'As', 'Ks', 'Ks'], 100, { bjm: 5, mtd: 10 }); x.g.state === 'insurance' && x.g.insurance({});
  ok(E.bjMatchResult([C('As'), C('Ks')], [C('As'), C('Ks')]).pays === 10000, 'Blackjack Match: matching suited A-K pays 10,000 to 1');
  ok(E.bjMatchResult([C('Ah'), C('Qh')], [C('Qh'), C('Ah')]).pays === 1000, 'Blackjack Match: matching suited A-Q pays 1,000 to 1');
  ok(E.bjMatchResult([C('Ah'), C('Qh')], [C('As'), C('Js')]).pays === 200, 'Blackjack Match: two suited blackjacks pay 200 to 1');
  ok(E.bjMatchResult([C('Ah'), C('Qh')], [C('As'), C('Jd')]).pays === 30, 'Blackjack Match: two blackjacks pay 30 to 1');
  ok(E.bjMatchResult([C('Ah'), C('Qh')], [C('9s'), C('Jd')]).pays === 10 && E.bjMatchResult([C('Ah'), C('Qs')], [C('9s'), C('Jd')]).pays === 5, 'Blackjack Match: suited blackjack 10, blackjack 5');
  ok(E.bjMatchResult([C('Ah'), C('5s')], [C('9s'), C('Jd')]).pays === 3 && E.bjMatchResult([C('Ah'), C('As')], [C('9s'), C('Jd')]).pays === 3 && !E.bjMatchResult([C('Kh'), C('Qs')], [C('As'), C('Kd')]), 'Blackjack Match: any Ace 3, no Ace loses');
  ok(x.g.bank === 1000 - 115 + 100 + 50005 + 120, 'Blackjack Match settles with the dealer blackjack: tied naturals push, the match pays 10,000 to 1, and your A♠ matches the A♠ up card for Match the Dealer, 11 to 1 (' + x.g.bank + ')');
  // Match the Dealer: K♠ K♥ against the dealer's K♠ up card: one suited match and one match, 15 to 1 (six decks).
  x = rig({ variant: 'match' }, ['Ks', 'Ks', 'Kh', '7d'], 100, { mtd: 10 });
  ok(x.ev.some(e => e.t === 'side' && e.key === 'mtd' && e.ret === 160), 'Match the Dealer: a suited match and a match pay 15 to 1');
  ok(E.matchResult([C('9s'), C('2h')], C('9d'), 6).pays === 4 && E.matchResult([C('9d'), C('2h')], C('9d'), 6).pays === 11 && E.matchResult([C('9d'), C('9d')], C('9d'), 6).pays === 22, 'Match the Dealer six decks: match 4, suited 11, two suited 22');
  const g = new E.Blackjack({ variant: 'match' }, 1000);
  ok(/\$1 to \$5/.test(g.validate([100], ['me'], [{ bjm: 10 }]) || ''), 'Blackjack Match is a $1 to $5 bet');
  ok(/more than your main bet/.test(g.validate([20], ['me'], [{ mtd: 25 }])), 'side bets cannot exceed the main bet');
  ok(/isn’t offered/.test(new E.Blackjack({}, 1000).validate([20], ['me'], [{ mtd: 5 }]) || ''), 'standard tables take no side bets');
  // Exact side-bet edges must favour the house.
  for (const d of [6, 8]) for (const k of ['mtd', 'bjm']) { const e = E.bjSideEdge(k, d); ok(e > 0 && e < 20, `${E.BJ_SIDES[k].name}, ${d} decks: house edge ${e.toFixed(3)}%`); }
  for (const h17 of [true, false]) { const e = E.bjSideEdge('p22', 6, h17); ok(e > 0 && e < 20, `Push 22 (${h17 ? 'H17' : 'S17'}): house edge ${e.toFixed(3)}%`); }
  // Double Down Madness: one card each, dealer up card then hole card, then hits.
  x = rig({ variant: 'ddm' }, ['5s', '6d', 'Th'], 100, { mmm: 10, war: 10, p22: 10 });
  ok(x.g.spots[0].hands[0].cards.length === 1, 'DDM: the player gets one card');
  ok(x.ev.some(e => e.t === 'side' && e.key === 'war' && !e.win) && x.ev.some(e => e.t === 'side' && e.key === 'mmm' && !e.win), 'DDM: 5 against a 6 loses War and Matchmaker');
  ok(!x.g.actions().stand && x.g.actions().double, 'DDM: no standing on one card, doubling allowed');
  x = rig({ variant: 'ddm' }, ['5s', '6d', 'Th', '5h', '4c', '7d', '6c'], 100, { p22: 10 });
  x.g.act('double'); ok(x.g.bank === 1000 - 110 - 100 && x.g.state === 'playing', 'DDM: double on one card, play goes on');
  x.g.act('double'); ok(x.g.bank === 1000 - 110 - 300 && x.g.spots[0].hands[0].bet === 400, 'DDM: a second double matches the whole wager ($400 riding)');
  ev = x.g.act('hit'); // 5+5+4+7 = 21 stands itself; dealer T6 = 16 draws 6 = 22
  ok(ev.some(e => e.t === 'settle' && e.result === 'push' && e.why === 'push22') && ev.some(e => e.t === 'side' && e.key === 'p22' && e.win), 'DDM: dealer 22 pushes a 21; Push 22 wins');
  ok(x.g.bank === 1000 - 110 - 300 + 400 + 90, 'DDM: money after the push and Push 22 at 8 to 1 (' + x.g.bank + ')');
  x = rig({ variant: 'ddm' }, ['As', '9d', '7h', 'Ks'], 100); x.g.act('double');
  ok(x.g.bank === 1000 + 200 * 2, 'DDM: doubled A then K♠ is a suited blackjack, 2 to 1 on $200 (' + x.g.bank + ')');
  x = rig({ variant: 'ddm' }, ['Ah', '9d', '7h', 'Ks'], 100); x.g.act('hit'); ok(x.g.bank === 1150, 'DDM: unsuited blackjack pays 3 to 2');
  x = rig({ variant: 'ddm' }, ['Ah', '9d', '7h', '5s', '5c'], 100); x.g.act('hit');
  ok(x.g.state === 'betting' && x.g.spots[0].hands[0].cards.length === 2, 'DDM: a lone Ace takes one card only (soft 16 stands)');
  x = rig({ variant: 'ddm' }, ['Ts', 'Ad', 'Kh'], 100, { war: 5 }); x.g.state === 'insurance' && x.g.insurance({});
  ok(x.g.bank === 1000 - 105 && x.g.state === 'betting', 'DDM: a dealer blackjack takes the main bet at once; the T loses War to an Ace');
  x = rig({ variant: 'ddm' }, ['Qs', '7s', '9h'], 100, { mmm: 10, war: 10 });
  ok(x.ev.some(e => e.t === 'side' && e.key === 'mmm' && e.ret === 20) && x.ev.some(e => e.t === 'side' && e.key === 'war' && e.ret === 20), 'DDM: Q♠ v 7♠ wins Matchmaker (same suit 1 to 1) and War');
  ok(E.mmmResult(C('As'), C('As')).pays === 50 && E.mmmResult(C('7s'), C('7s')).pays === 10 && E.mmmResult(C('7s'), C('7d')).pays === 3 && !E.mmmResult(C('7s'), C('8d')) && !E.warResult(C('Ts'), C('Td')) && E.warResult(C('Jh'), C('Td')), 'Matchmaker 50/10/3/1, War ties lose, J beats 10');
  ok(Math.abs(E.bjSideEdge('mmm', 6) - 7.9149) < 0.001 && Math.abs(E.bjSideEdge('war', 6) - 7.3955) < 0.001, `Matchmaker ${E.bjSideEdge('mmm', 6).toFixed(4)}% and War ${E.bjSideEdge('war', 6).toFixed(4)}% match the published six-deck edges (7.9149%, 7.3955%)`);
  ok(E.ddmAdvise([C('Ts')], C('6d'), { hit: 1, double: 1 }).best === 'double' && E.ddmAdvise([C('Ts'), C('6h')], C('6d'), { hit: 1, double: 1, stand: 1 }).best === 'stand', 'DDM coach: double a 10 against a 6, stand 16 against a 6');
  const q = E.push22Odds(true); ok(Math.abs(q.any - 0.0735) < 0.0004, `P(dealer finishes on 22) ${(q.any * 100).toFixed(3)}% matches the Wizard of Odds' 7.35% (H17)`);
  // Pot of Gold: a coin for every free double and split, paid whatever the hands do, lost to a dealer blackjack.
  x = rig({ variant: 'free' }, ['8s', 'Td', '8h', '7c', '3c', 'Tc', 'Ts'], 100, { pog: 10 }); ev = x.g.act('split'); ok(ev.find(e => e.t === 'split').coins === 1, 'Pot of Gold: a free split is a coin');
  ev = x.g.act('double'); ok(ev.find(e => e.t === 'double').coins === 2, 'Pot of Gold: a free double is another'); ev = x.g.act('stand'); ok(ev.some(e => e.t === 'side' && e.key === 'pog' && e.ret === 110 && e.label === '2 coins'), 'Pot of Gold: two coins pay 10 to 1');
  x = rig({ variant: 'free' }, ['5s', 'Td', '6h', 'Tc', '2h'], 100, { pog: 10 }); ev = x.g.act('double'); ok(ev.some(e => e.t === 'settle' && e.result === 'lose') && ev.some(e => e.key === 'pog' && e.ret === 40), 'Pot of Gold: one coin pays 3 to 1 even when the hand loses');
  x = rig({ variant: 'free' }, ['Ts', 'Td', '9h', '7c'], 100, { pog: 10 }); ev = x.g.act('stand'); ok(ev.some(e => e.key === 'pog' && !e.win && e.ret === 0), 'Pot of Gold: no free bet, no coin: it loses');
  x = rig({ variant: 'free' }, ['5s', 'Td', '6h', 'Ac'], 100, { pog: 10 }); ok(x.ev.some(e => e.key === 'pog' && !e.win) && x.g.bank === 890, 'Pot of Gold loses to a dealer blackjack');
  { // seven coins: three free splits of 3s, then all four hands doubled free
    x = rig({ variant: 'free' }, ['3s', '6d', '3h', 'Tc', '3d', '3c', '6s', '7s', '7h', '7d', '6h', '7c', '8h', '7s'], 100, { pog: 1 }); let n = 0, last = null; while (x.g.state === 'playing') { const a = x.g.actions(), e = x.g.act(a.free && a.free.split ? 'split' : a.free && a.free.double ? 'double' : 'stand'); n++; last = e.find(q => q.key === 'pog') || last; }
    ok(last && last.label === '7 coins' && last.ret === 1001, `Pot of Gold: three free splits and four free doubles pay 1,000 to 1 (${last && last.label})`); }
}
module.exports.rules = rules;
if (require.main === module) {
  rules();
  const N = +process.argv[2] || 1e6, t = Date.now();
  for (const [name, r] of [['standard', {}], ['free bet', { variant: 'free' }], ['double exposure', { variant: 'dx' }], ['dd madness', { variant: 'ddm' }]]) {
    const x = sim(r, N); console.log(name.padEnd(16), 'sim', x.edge.toFixed(3) + '% ± ' + (2 * x.se).toFixed(3), ' solver', (r.variant === 'ddm' ? E.ddmEdge() : E.bjSolveEdge(r)).toFixed(3) + '%');
  }
  { // Pot of Gold: dealt hands against the exact odds
    const o = E.pogOdds(), n = Math.min(N, 3e6), c = Array(8).fill(0), g = new E.Blackjack({ variant: 'free', min: 1, max: 1000 }, 1e15);
    for (let i = 0; i < n; i++) { let ev = g.start([10], null, [{ pog: 1 }]); if (g.state === 'insurance') ev = ev.concat(g.insurance({})); while (g.state === 'playing') ev = ev.concat(g.act(g.advice())); const sd = ev.find(e => e.t === 'side'); c[sd.win ? +sd.label[0] : 0]++; }
    ok([1, 2, 3, 4].every(k => Math.abs(c[k] / n - o.p[k]) < 4 * Math.sqrt(o.p[k] / n) + .0002), `Pot of Gold over ${n.toLocaleString()} dealt hands: ${c.slice(1, 5).map((v, k) => `${(v / n * 100).toFixed(3)}% (${(o.p[k + 1] * 100).toFixed(3)}%)`).join(', ')}; house edge ${o.edge.toFixed(2)}%`); }
  console.log('secs', (Date.now() - t) / 1000);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
}
