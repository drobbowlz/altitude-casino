// Powder Peak Tycoon (2.1): the blueprints, the snowcat's wilds, the trip up the mountain on fixed rules, and the long-run payback.
// Usage: node test/peak.js [spins, default 40M]
const E = require('../src/engine.js'), M = E.SLOT_MACHINES.peak, N = +process.argv[2] || 40e6;
let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
let x = 1928374651; const fast = n => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; }; E.setRng(fast);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, P = M.path, end = P.length;
// ---- every trip, replayed by hand from its rolls ----
{ let bad = null; const seen = {}; let most = 0, golden = 0;
  for (let n = 0; n < 200000 && !bad; n++) { const stars = [1 + fast(3), 1 + fast(3), 1 + fast(3)], ctx = { meters: { major: 300, grand: 2100 }, hits: [] }, T = E.peakTrail(M, stars, ctx); let at = 0, left = M.rolls, mult = T.gold || 1, sum = 0; if (T.gold) { golden++; if (T.gold !== M.goldX) bad = 'a Golden Trip starts at its multiplier'; } most = Math.max(most, T.steps.length);
    for (const s of T.steps) { if (left <= 0) bad = 'rolled with no rolls left'; left--; if (s.roll < 1 || s.roll > 6) bad = 'a die shows 1 to 6'; if (s.from !== at) bad = 'starts where the last roll ended'; at = Math.min(end, at + s.roll); if (s.to !== at) bad = 'moves by the roll';
      for (const e of s.ev) { seen[e.t] = (seen[e.t] || 0) + 1; const c = P[e.at - 1]; if (e.at !== at) bad = `an event where the snowcat isn't (${e.t})`;
        if (e.t === 'cash') { if (c !== '$' || !near(e.v, Math.round(T.cash[at] * mult * 100) / 100, .006)) bad = 'cash pays the amount shown × the festivals'; sum += e.v; }
        else if (e.t === 'chalet') { if (c !== 'C' || !near(e.v, T.chalet * mult, .006)) bad = 'the chalet pays by its stars'; sum += e.v; }
        else if (e.t === 'spring') { if (c !== 'H' || e.rolls !== M.spring[stars[1] - 1] || (e.v > 0) !== (stars[1] === 2)) bad = 'the hot springs give their rolls'; left += e.rolls; sum += e.v; }
        else if (e.t === 'lift') { if (c !== 'L' || e.to !== Math.min(end, at + stars[0] + 1)) bad = 'the chairlift rides stars + 1 spaces'; at = e.to; }
        else if (e.t === 'fest') { mult *= 2; if (c !== 'F' || e.x !== mult) bad = 'a festival doubles every prize'; }
        else if (e.t === 'slide') { if (c !== 'A' || e.to !== at - M.back || !(e.v > 0)) bad = 'an avalanche goes back and pays gold'; at = e.to; sum += e.v; }
        else if (e.t === 'peak') { if (c !== 'P' || !M.top.some(t => t[0] === e.up) || !near(e.v, sum * (e.up - 1), .011)) bad = 'the summit multiplies the whole trip'; sum += e.amt + e.v; left = 0; } }
      if (s.end !== at || s.left !== left || s.x !== mult) bad = 'the roll ends as recorded'; }
    if (!bad && (left > 0 || !near(sum, T.mult, .02))) bad = `the total is every prize (${sum} / ${T.mult}, ${left} left)`; if (T.peak && at !== end) bad = 'a jackpot only at the summit'; if (!T.peak && at === end) bad = 'the summit always pays a jackpot'; }
  ok(!bad, `200,000 trips replayed by hand, every space and total right, ${golden} golden${bad ? ': ' + bad : ''}`); ok(['cash', 'chalet', 'spring', 'lift', 'fest', 'slide', 'peak'].every(k => seen[k]), 'every kind of space comes up'); ok(golden > 1500 && golden < 2500, 'about one trip in 100 is golden'); ok(most < 40, `the longest trip took ${most} rolls`); }
for (let i = 1; i <= end; i++) if (P[i - 1] === 'A') { const b = P[i - 1 - M.back]; ok(!!b, `the avalanche on space ${i} lands on the trail`); }
// ---- the blueprints: any one can finish its building, however full the picture above the reels looks (that is only for show) ----
{ const st = {}, m = { major: 250, grand: 2000 }; let bad = null, prints = 0, dones = 0, trips = 0, opens = 0, plows = 0; const deep = [0, 0, 0, 0], sc = [0, 0, 0, 0];
  for (let i = 0; i < 1000000 && !bad; i++) { const r = E.slotSpin('peak', 1, st, m); m.major = r.meters.major; m.grand = r.meters.grand; const done = [];
    r.orbs.forEach((o, k) => { if (r.grid[k] !== 'O') { if (o) bad = 'a blueprint without its symbol'; return; } if (!o || !(o.b >= 0 && o.b < 3)) return bad = 'a blueprint without a building'; prints++; if (o.done) { dones++; if (done.includes(o.b)) bad = 'a building finished twice'; done.push(o.b); } });
    const scat = r.grid.filter(g => g === 'S').length; if (!!r.trail !== (scat >= 3 || done.length > 0)) bad = 'three maps or a finished building start the trip';
    if (r.trail) { trips++; if (r.trail.opening) opens++; if ((r.trail.opening || []).slice().sort().join() !== done.sort().join()) bad = 'the trip knows what was finished'; r.trail.stars.forEach((v, b) => { if (!(v >= 1 && v <= 3) || (done.includes(b) && v !== 3)) bad = 'a finished building has three stars'; if (!done.includes(b)) sc[v]++; }); }
    if (r.plow) { plows++; deep[r.plow.length]++; if (new Set(r.plow.map(q => q.y)).size !== r.plow.length) bad = 'a row is cleared once'; for (const q of r.plow) for (const k of q.cells) if (r.grid[k] !== 'W' || 'SO'.includes(r.gridBefore[k]) || k % 3 !== q.y || k < 3) bad = 'the snowcat only turns ordinary symbols in its row wild, never on reel 1'; const w = E.slotWays(M, r.grid, 3); if (!near(w.mult, r.lineMult)) bad = 'wins are counted after the snowcat'; }
    if (!near(r.mult, r.lineMult + (r.trail ? r.trail.mult : 0)) || !near(r.win, Math.round(r.mult * 100) / 100, .006)) bad = 'the spin pays its wins plus the trip'; }
  ok(!bad, `1,000,000 spins: ${prints} blueprints, ${trips} trips (${opens} from a finished building), ${plows} snowcats (${deep[1]} one row, ${deep[2]} two, ${deep[3]} all three), all by the rules${bad ? ': ' + bad : ''}`);
  ok(Math.abs(dones / prints - M.open) < M.open * .08, `every blueprint has the same chance to finish its building (${(dones / prints * 100).toFixed(2)}%)`);
  ok(!st.resort && !st.pots, 'nothing about the buildings is remembered between spins'); const t = sc[1] + sc[2] + sc[3]; ok(M.stars.every(([v, w]) => Math.abs(sc[v] / t - w / 100) < .02), 'the other buildings draw one to three stars'); }
// ---- payback ----
{ const st = {}, m = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand }; let line = 0, trip = 0, jp = 0, nt = 0, np = 0; const js = { mini: 0, minor: 0, major: 0, grand: 0 };
  for (let i = 0; i < N; i++) { const r = E.slotSpin('peak', 1, st, m); m.major = r.meters.major; m.grand = r.meters.grand; line += r.lineMult; if (r.trail) { nt++; const p = r.trail.peak; if (p) { np++; js[p.j]++; jp += p.amt; } trip += r.trail.mult - (p ? p.amt : 0); } }
  const rtp = (line + trip + jp) / N; console.log(`  ${N.toLocaleString()} spins: reels ${(line / N * 100).toFixed(1)}% + trips ${(trip / N * 100).toFixed(1)}% + jackpots ${(jp / N * 100).toFixed(1)}%; a trip every ${(N / nt).toFixed(0)} spins, ${(np / nt * 100).toFixed(0)}% reach the summit; Mini 1 in ${Math.round(N / js.mini)}, Minor ${Math.round(N / js.minor)}, Major ${Math.round(N / js.major)}, Grand ${Math.round(N / js.grand)}`);
  ok(Math.abs(rtp - E.SLOT_RTP) < (N >= 2e7 ? .006 : .02), `pays back ${(rtp * 100).toFixed(2)}% (target ${E.SLOT_RTP * 100}%)`); ok(N / nt < 53, 'a trip comes at least every 53 spins on average'); }
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
