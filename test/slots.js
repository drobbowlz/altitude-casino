// Slot machines (1.16): rules on fixed grids, Hold & Spin, pots, jackpots, and the long-run return of every machine.
// Usage: node test/slots.js [spins per machine, default 30M]
const E = require('../src/engine.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const N = +process.argv[2] || 30e6;
let x = 2463534242; const fast = n => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
E.setRng(fast);

// ---- 243 ways on fixed grids (cells: reel * 3 + row) ----
const D = E.SLOT_MACHINES.dragon;
const grid = s => s.split(' ').join('').split('').map(c => ({ '1': 'P1', '2': 'P2', w: 'W', o: 'O', s: 'S' })[c] || c);
let g = grid('1AK 1QQ 1JJ NNN TTT'); let w = E.slotWays(D, g, 3);
ok(w.wins.length === 1 && w.wins[0].s === 'P1' && w.wins[0].n === 3 && w.wins[0].ways === 1, 'three tigers on reels 1-3: one way, 3 of a kind');
g = grid('11K 1w1 11J QQQ TTT'); w = E.slotWays(D, g, 3); const t = w.wins.find(v => v.s === 'P1');
ok(t && t.ways === 2 * 3 * 2 && t.n === 3, `ways multiply (2 × 3 × 2 = 12, the wild counts): ${t && t.ways}`);
ok(Math.abs(w.mult - D.pays.P1[2] * D.scale * 12 - (w.wins.filter(v => v.s !== 'P1').reduce((a, v) => a + v.mult, 0))) < 1e-9, 'the pay is the 3-of-a-kind pay times the ways');
g = grid('oAK o11 o11 QQQ TTT'); w = E.slotWays(D, g, 3); ok(!w.wins.some(v => v.s === 'P1'), 'orbs are not symbols: no win starts on reel 2');
g = grid('KAQ wJT KQA KJT KAA'); w = E.slotWays(D, g, 3); const k5 = w.wins.find(v => v.s === 'K');
ok(k5 && k5.n === 5 && k5.ways === 1, 'wild on reel 2 carries a 5-of-a-kind');
const G = E.SLOT_MACHINES.goal; g = grid('KAQ wJT KQA QJT AAA'); const mults = g.map(c => c === 'W' ? 3 : 0); w = E.slotWays(G, g, 3, mults);
ok(w.wins.find(v => v.s === 'K').ways === 3, 'Overtime wild multiplier: a 3× wild makes one way worth three');

// ---- Hold & Spin ----
const ctx = () => ({ meters: { major: 300, grand: 2100 }, hits: [] });
let H, c;
for (let i = 0; i < 20000; i++) {
  const start = Array(15).fill(null); for (let k = 0; k < 6; k++) start[k] = { v: 1 }; c = ctx(); H = E.slotHS(D, 1, start, c);
  let left = 3, bad = false; for (const st of H.steps) { left = st.land.length ? 3 : left - 1; if (st.left !== left) bad = true; } if (bad) { ok(false, 'respins reset to 3 when an orb lands'); break; }
  if (H.full) break;
}
ok(true, 'respins count down and reset to 3 whenever an orb lands (20,000 features)');
// force a full screen to check the Grand
{ const start = Array(15).fill(null).map(() => ({ v: 2 })); start[14] = null; const keep = D.hs.q; D.hs.q = 1; c = ctx(); H = E.slotHS(D, 1, start, c); D.hs.q = keep;
  ok(H.full && H.jps.includes('grand') && H.grandMult === 2100, `a full screen pays the Grand from the meter (${H.grandMult}×)`);
  ok(c.meters.grand === E.SLOT_SEED.grand && c.hits.some(h => h.j === 'grand' && h.mult === 2100), 'the Grand meter starts again at its seed');
  const vals = H.cells.reduce((a, o) => a + (o.v || o.amt || 0), 0); ok(Math.abs(H.mult - vals - 2100) < 1e-9, 'Hold & Spin pays every orb plus the Grand'); }

// ---- a spin: money and meters ----
{ const st = {}, m = { major: 260, grand: 2050 }; let tot = 0, sumWin = 0;
  for (let i = 0; i < 20000; i++) { const r = E.slotSpin('dragon', 2, st, m); m.major = r.meters.major; m.grand = r.meters.grand; tot += r.mult; sumWin += r.win;
    const parts = r.lineMult + (r.hs ? r.hs.mult : 0) + (r.fg ? r.fg.total : 0); if (Math.abs(parts - r.mult) > 1e-6) { ok(false, 'the total is lines + Hold & Spin + free games'); break; } }
  ok(Math.abs(sumWin - tot * 2) < 20000 * 0.01, 'wins are the multiple times the bet, to the cent');
  ok(m.major !== 260, 'the meters move with play'); }
{ const r = E.slotSpin('goal', 1, {}, { major: 250, grand: 2000 }); ok(Math.abs(r.meters.major - 250 - E.SLOT_GROW.major) < 1e-9 || r.hits.length, 'each spin adds its share to the Major meter'); }

// ---- firecracker pots: any firecracker can burst its pot, however full the pot looks (that is only for show) ----
{ const F = E.SLOT_MACHINES.fire, st = {}; let adds = 0, pops = 0, bad = null, red = null, blue = null; const mt = () => ({ major: 250, grand: 2000 });
  for (let i = 0; i < 1500000 && !bad; i++) { const r = E.slotSpin('fire', 1, st, mt()); if (!r.potAdd) continue; const n = r.potAdd.reduce((a, b) => a + b, 0), B = r.burst || []; if (B.length && !r.hs) bad = 'a burst without Hold & Spin';
    if (n < 6) { adds += n; if (B.length) pops++; if (B.some(b => !r.potAdd[b])) bad = 'a pot burst without a firecracker of its color'; }
    if (B.length === 1 && B[0] === 0) red = red || r; if (B.length === 1 && B[0] === 2) blue = blue || r; if (B.length && r.hs.init.filter(Boolean).length < 4) bad = 'a pot burst starts with at least four firecrackers'; }
  ok(!bad, `pots burst into Hold & Spin with at least four firecrackers${bad ? ': ' + bad : ''}`); ok(Math.abs(pops / adds - F.pot.pop) < F.pot.pop * .12, `every firecracker has the same chance to burst its pot (${(pops / adds * 100).toFixed(3)}%)`); ok(!st.pots, 'the pots remember nothing between spins');
  ok(red && red.hs.mods.spin && red.hs.respins === 4, 'the red pot gives Extra Spin (4 respins)'); ok(blue && blue.hs.rows === 4 && blue.hs.cells.length === 20, 'the blue pot gives an extra row (20 spots)'); }
{ const F = E.SLOT_MACHINES.fire; let gold = null; for (let i = 0; i < 400000 && !gold; i++) { const r = E.slotSpin('fire', 1, {}, { major: 250, grand: 2000 }); if (r.hs) gold = r.hs.cells.find(o => o && o.burst); }
  ok(gold && gold.burst.cells.length === 9, 'a golden firecracker carries a 3 × 3 Fortune Burst');
  if (gold) { const B = gold.burst, sum = B.cells.reduce((a, o) => a + (o ? (o.v || o.amt || 0) : 0), 0); ok(B.full ? B.mult > sum : Math.abs(B.mult - sum) < 1e-6, 'the Fortune Burst pays the sum of its prizes (plus the Major when all nine are filled)'); } }

// ---- the strips are the same on every computer ----
{ const a = JSON.stringify(E.slotReels(E.SLOT_MACHINES.dragon).base); delete E.SLOT_MACHINES.dragon._r; ok(JSON.stringify(E.slotReels(E.SLOT_MACHINES.dragon).base) === a, 'reel strips are built the same way every time'); }

// ---- long-run return: exact line wins plus simulated features, Major and Grand from their meters ----
for (const key of Object.keys(E.SLOT_MACHINES).filter(k => !E.SLOT_MACHINES[k].trail && !E.SLOT_MACHINES[k].match && !E.SLOT_MACHINES[k].build && !E.SLOT_MACHINES[k].herd && !E.SLOT_MACHINES[k].field)) { // Powder Peak and Turbo Strikers have their own (test/peak.js, strikers.js, blowdown.js, plains.js, oil.js)
  const M = E.SLOT_MACHINES[key], line = E.slotLineRtp(M, E.slotReels(M).base); x = 12345 + key.length * 7919;
  const st = {}, m = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand }; let tot = 0, lines = 0, hs = 0, fg = 0, nhs = 0, mini = 0, minor = 0, major = 0, grand = 0; const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const r = E.slotSpin(key, 1, st, m); m.major = r.meters.major; m.grand = r.meters.grand; tot += r.mult; lines += r.lineMult; if (r.fg) fg++;
    for (const H of [r.hs].concat(r.fg ? r.fg.spins.map(s => s.hs) : [])) if (H) { nhs++; for (const j of H.jps) { if (j === 'mini') mini++; else if (j === 'minor') minor++; else if (j === 'major') major++; else grand++; } }
  }
  const rtp = tot / N;
  console.log(`${M.name}: return ${(rtp * 100).toFixed(2)}% over ${(N / 1e6).toFixed(0)}M spins (${((Date.now() - t0) / 1000).toFixed(0)}s) · line wins exact ${(line * 100).toFixed(2)}%, simulated ${(lines / N * 100).toFixed(2)}% · Hold & Spin 1 in ${(N / nhs).toFixed(0)} · free games 1 in ${(N / fg).toFixed(0)} · Mini 1 in ${(N / mini).toFixed(0)} · Minor 1 in ${(N / minor).toFixed(0)} · Major 1 in ${(N / major).toFixed(0)} · Grand 1 in ${(N / Math.max(1, grand)).toFixed(0)}`);
  ok(Math.abs(lines / N - line) < 0.004, `${M.short}: simulated line wins match the exact figure`);
  ok(Math.abs(rtp - E.SLOT_RTP) < (N >= 2e7 ? 0.006 : 0.02), `${M.short}: pays back ${(rtp * 100).toFixed(2)}% (target ${E.SLOT_RTP * 100}%)`);
  ok(N / nhs < 130 && N / mini < 120 && N / minor < 500, `${M.short}: Hold & Spin, Minis and Minors come often`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
