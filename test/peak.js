// Powder Peak Tycoon (2.1): the resort, the snowcat's wilds, the trip up the mountain on fixed rules, and the long-run payback.
// Usage: node test/peak.js [spins, default 40M]
const E = require('../src/engine.js'), M = E.SLOT_MACHINES.peak, N = +process.argv[2] || 40e6;
let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
let x = 1928374651; const fast = n => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; }; E.setRng(fast);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, P = M.path, end = P.length, full = M.need * 2;
// ---- every trip, replayed by hand from its rolls ----
{ let bad = null; const seen = {}; let most = 0;
  for (let n = 0; n < 200000 && !bad; n++) { const stars = [1 + fast(3), 1 + fast(3), 1 + fast(3)], ctx = { meters: { major: 300, grand: 2100 }, hits: [] }, T = E.peakTrail(M, stars, ctx); let at = 0, left = M.rolls, mult = 1, sum = 0; most = Math.max(most, T.steps.length);
    for (const s of T.steps) { if (left <= 0) bad = 'rolled with no rolls left'; left--; if (s.roll < 1 || s.roll > 6) bad = 'a die shows 1 to 6'; if (s.from !== at) bad = 'starts where the last roll ended'; at = Math.min(end, at + s.roll); if (s.to !== at) bad = 'moves by the roll';
      for (const e of s.ev) { seen[e.t] = (seen[e.t] || 0) + 1; const c = P[e.at - 1]; if (e.at !== at) bad = `an event where the snowcat isn't (${e.t})`;
        if (e.t === 'cash') { if (c !== '$' || !near(e.v, Math.round(T.cash[at] * mult * 100) / 100, .006)) bad = 'cash pays the amount shown × the festivals'; sum += e.v; }
        else if (e.t === 'chalet') { if (c !== 'C' || !near(e.v, T.chalet * mult, .006)) bad = 'the chalet pays by its stars'; sum += e.v; }
        else if (e.t === 'spring') { if (c !== 'H' || e.rolls !== M.spring[stars[1] - 1] || (e.v > 0) !== (stars[1] === 2)) bad = 'the hot springs give their rolls'; left += e.rolls; sum += e.v; }
        else if (e.t === 'lift') { if (c !== 'L' || e.to !== Math.min(end, at + stars[0] + 1)) bad = 'the chairlift rides stars + 1 spaces'; at = e.to; }
        else if (e.t === 'fest') { mult++; if (c !== 'F' || e.x !== mult) bad = 'a festival raises the multiplier by one'; }
        else if (e.t === 'slide') { if (c !== 'A' || e.to !== at - M.back || !(e.v > 0)) bad = 'an avalanche goes back and pays gold'; at = e.to; sum += e.v; }
        else if (e.t === 'peak') { if (c !== 'P' || e.left !== left || !near(e.v, left * M.left * M.tscale * mult, .006)) bad = 'the summit pays the rolls left'; sum += e.amt + e.v; left = 0; } }
      if (s.end !== at || s.left !== left || s.x !== mult) bad = 'the roll ends as recorded'; }
    if (!bad && (left > 0 || !near(sum, T.mult, .001))) bad = `the total is every prize (${sum} / ${T.mult}, ${left} left)`; if (T.peak && at !== end) bad = 'a jackpot only at the summit'; if (!T.peak && at === end) bad = 'the summit always pays a jackpot'; }
  ok(!bad, `200,000 trips replayed by hand, every space and total right${bad ? ': ' + bad : ''}`); ok(['cash', 'chalet', 'spring', 'lift', 'fest', 'slide', 'peak'].every(k => seen[k]), 'every kind of space comes up'); ok(most < 40, `the longest trip took ${most} rolls`); }
for (let i = 1; i <= end; i++) if (P[i - 1] === 'A') { const b = P[i - 1 - M.back]; ok(!!b, `the avalanche on space ${i} lands on the trail`); }
// ---- the resort ----
{ const st = {}, m = { major: 250, grand: 2000 }; let bad = null, stars = 0, trips = 0, opens = 0, plows = 0;
  for (let i = 0; i < 400000 && !bad; i++) { const b0 = ((st.resort || {})['1'] || [0, 0, 0]).slice(), r = E.slotSpin('peak', 1, st, m); m.major = r.meters.major; m.grand = r.meters.grand; const c = b0.slice();
    r.orbs.forEach((o, k) => { if (r.grid[k] !== 'O') { if (o) bad = 'a blueprint without its symbol'; return; } if (!o) return bad = 'a blueprint symbol that adds nothing'; if (o.extra) return; c[o.b]++; if (o.n !== c[o.b] || c[o.b] > full) bad = 'blueprints add up'; if (!!o.star !== (c[o.b] % M.need === 0)) bad = 'a star every ' + M.need; if (o.star) { stars++; if (o.star !== E.peakStars(M, c[o.b])) bad = 'the right star'; } });
    if (r.resort.join() !== c.join() || r.resortBefore.join() !== b0.join()) bad = 'the resort adds up'; const done = c.every(n => n >= full), scat = r.grid.filter(g => g === 'S').length; if (!!r.trail !== (scat >= 3 || done)) bad = 'three maps or a finished resort start the trip';
    if (r.trail) { trips++; if (r.trail.opening) opens++; if (r.trail.stars.join() !== c.map(n => E.peakStars(M, n)).join()) bad = 'the trip uses the resort’s stars'; if (st.resort['1'].join() !== '0,0,0') bad = 'a new season after the trip'; } else if (st.resort['1'].join() !== c.join()) bad = 'the resort is kept';
    if (r.plow) { plows++; for (const k of r.plow.cells) if (r.grid[k] !== 'W' || 'SO'.includes(r.gridBefore[k]) || k % 3 !== r.plow.y || k < 3) bad = 'the snowcat only turns ordinary symbols in its row wild, never on reel 1'; const w = E.slotWays(M, r.grid, 3); if (!near(w.mult, r.lineMult)) bad = 'wins are counted after the snowcat'; }
    if (!near(r.mult, r.lineMult + (r.trail ? r.trail.mult : 0)) || !near(r.win, Math.round(r.mult * 100) / 100, .006)) bad = 'the spin pays its wins plus the trip'; }
  ok(!bad, `400,000 spins: ${stars} stars, ${trips} trips (${opens} grand openings), ${plows} snowcats, all by the rules${bad ? ': ' + bad : ''}`);
  const s2 = {}; for (let i = 0; i < 40; i++) E.slotSpin('peak', 5, s2, { major: 250, grand: 2000 }); ok(!s2.resort['1'] && s2.resort['5'], 'each bet size has its own resort'); }
// ---- payback ----
{ const st = {}, m = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand }; let line = 0, trip = 0, jp = 0, nt = 0, np = 0; const js = { mini: 0, minor: 0, major: 0, grand: 0 };
  for (let i = 0; i < N; i++) { const r = E.slotSpin('peak', 1, st, m); m.major = r.meters.major; m.grand = r.meters.grand; line += r.lineMult; if (r.trail) { nt++; const p = r.trail.peak; if (p) { np++; js[p.j]++; jp += p.amt; } trip += r.trail.mult - (p ? p.amt : 0); } }
  const rtp = (line + trip + jp) / N; console.log(`  ${N.toLocaleString()} spins: reels ${(line / N * 100).toFixed(1)}% + trips ${(trip / N * 100).toFixed(1)}% + jackpots ${(jp / N * 100).toFixed(1)}%; a trip every ${(N / nt).toFixed(0)} spins, ${(np / nt * 100).toFixed(0)}% reach the summit; Mini 1 in ${Math.round(N / js.mini)}, Minor ${Math.round(N / js.minor)}, Major ${Math.round(N / js.major)}, Grand ${Math.round(N / js.grand)}`);
  ok(Math.abs(rtp - E.SLOT_RTP) < (N >= 2e7 ? .006 : .02), `pays back ${(rtp * 100).toFixed(2)}% (target ${E.SLOT_RTP * 100}%)`); ok(N / nt < 85, 'a trip comes at least every 85 spins on average'); }
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
