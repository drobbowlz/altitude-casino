// Roulette: exact payouts for every bet against every pocket, a big simulation through the engine, and limits.
const E = require('../src/engine.js'), R = E.ROU; let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
// every legal bet key
const keys = []; for (let n = 0; n <= 37; n++) keys.push('n:' + n);
for (let a = 0; a < 38; a++) for (let b = a + 1; b < 38; b++) if (R.cover(`s:${a}-${b}`)) keys.push(`s:${a}-${b}`);
for (let r = 1; r <= 12; r++) keys.push('st:' + r); for (let a = 1; a <= 32; a++) if (a % 3) keys.push('c:' + a);
for (let r = 1; r <= 11; r++) keys.push('l:' + r); keys.push('top', 'tr:0-1-2', 'tr:37-2-3', 'tr:0-37-2', 'col:1', 'col:2', 'col:3', 'doz:1', 'doz:2', 'doz:3', 'red', 'black', 'odd', 'even', 'low', 'high');
// exact expected value by enumerating all 38 pockets
for (const k of keys) {
  let ret = 0; for (let p = 0; p < 38; p++) ret += R.settle(k, 1, p, {}); const ev = ret / 38 - 1;
  ok(Math.abs(ev + (k === 'top' ? 3 / 38 : 2 / 38)) < 1e-12, `${k} expected value ${ev}`);
  ok(Math.abs(ev + R.edge(k)) < 1e-12, `${k} edge formula`);
}
console.log(`${keys.length} bet types checked against all 38 pockets: house edge 5.263% (top line 7.895%)`);
// surrender: even money loses half on 0/00
for (const k of ['red', 'odd', 'high']) { let ret = 0; for (let p = 0; p < 38; p++) ret += R.settle(k, 1, p, { surrender: true }); ok(Math.abs(ret / 38 - 1 + 1 / 38) < 1e-12, 'surrender ' + k); }
console.log('surrender halves even-money bets on 0/00: edge 2.632%');
// wheel: each pocket once, colors alternate except around the zeros
ok(new Set(R.WHEEL).size === 38, 'wheel has 38 distinct pockets');
for (let i = 0; i < 38; i++) { const a = R.WHEEL[i], b = R.WHEEL[(i + 1) % 38]; if (R.color(a) !== 'green' && R.color(b) !== 'green') ok(R.color(a) !== R.color(b), `colors alternate ${a}/${b}`); }
for (let i = 0; i < 19; i++) { const a = R.WHEEL[i], b = R.WHEEL[i + 19]; if (a && b && a !== 37 && b !== 37) ok(Math.abs(a - b) === 1, `opposite pockets ${a}/${b} differ by one`); }
// simulation through the table engine: 4 million spins with a mix of bets
const g = new E.Roulette({ min: 10, max: 2000 }); const N = +process.argv[2] || 2000000; const hits = Array(38).fill(0);
const bet = { n17: 'n:17', sp: 's:8-11', co: 'c:25', red: 'red', doz: 'doz:2', top: 'top' };
let wag = 0, net = 0; g.banks.p = 1e12;
for (let i = 0; i < N; i++) {
  const spots = { 'n:17': 10, 's:8-11': 10, 'c:25': 10, red: 10, 'doz:2': 10, top: 10 };
  const ev = g.start([{ pid: 'p', spots }]); const end = ev[ev.length - 1]; wag += end.wagered; net += end.nets.p; hits[ev[0].pocket]++;
}
const exp = -(5 * 2 / 38 + 3 / 38) / 6, got = net / wag, se = Math.sqrt(N * 6) ? 1.3 / Math.sqrt(N) : 0;
console.log(`${N.toLocaleString()} spins through the table engine: player result ${(got * 100).toFixed(3)}% of money bet (exact ${(exp * 100).toFixed(3)}%)`);
ok(Math.abs(got - exp) < 0.004, 'simulated edge close to exact');
const chi = hits.reduce((s, h) => s + (h - N / 38) ** 2 / (N / 38), 0);
console.log(`each pocket came up ${Math.min(...hits)}–${Math.max(...hits)} times (expected ${Math.round(N / 38)}); chi-square ${chi.toFixed(1)} on 37 degrees of freedom`);
ok(chi < 75, 'pockets uniformly random (chi-square)');
// limits
const L = new E.Roulette({ min: 10, max: 2000 }); L.banks.a = 10000;
const err = s => L.validate([{ pid: 'a', spots: s }]);
ok(err({ red: 5 }) && /outside/.test(err({ red: 5 })), 'outside bet below minimum rejected');
ok(err({ 'n:5': 2, 'n:6': 3 }) && /inside/.test(err({ 'n:5': 2, 'n:6': 3 })), 'inside total below minimum rejected');
ok(!err({ 'n:5': 5, 'n:6': 5 }), 'inside bets may add up to the minimum');
ok(err({ 'n:5': 201 }), 'straight-up over $200 rejected'); ok(!err({ 's:5-6': 400 }), 'split up to 2× straight max ok');
ok(err({ 'bogus': 10 }), 'unknown bet rejected'); ok(err({ 's:3-4': 10 }), 'non-adjacent split rejected');
console.log(fails ? fails + ' FAILED' : 'all roulette tests passed'); process.exit(fails ? 1 : 0);
