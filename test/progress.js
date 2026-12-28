// Progression (1.18): the XP formula, the level curve, unlocks, the referee's XP awards at every game, and how fast
// XP comes in each game (simulated), so tables and slots climb at a similar pace.   node test/progress.js [hands]
const E = require('../src/engine.js'), H = require('../src/host.js'), P = require('../src/poker.js'); E.PROG.closed.length = 0; // closed games stay tested
let now = 0, tid = 0; const q = [];
const clock = { now: () => now, set: (fn, ms) => { const id = ++tid; q.push({ at: now + ms, fn, id }); return id; }, clear: id => { const i = q.findIndex(x => x.id === id); if (i >= 0) q.splice(i, 1); } };
const run = (ms = 60000) => { const until = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); if (!q.length || q[0].at > until) break; const x = q.shift(); now = x.at; x.fn(); } now = until; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PROG = E.PROG;

// ---- formula and curve ----
ok(E.xpFor(0, 0) === 0 && E.xpFor(-50, 3) === 0, 'no XP for a loss or a push');
ok(E.xpFor(5, 0) === 50 && E.xpFor(35, 0) === 100 && E.xpFor(35, 4) === 300, 'a $5 win earns 50 XP at Stage 1, a $35 win 100 there and 300 at Stage 5; every doubling adds 25');
ok(PROG.tiers.map(t => t.mult).join() === '1,1.5,2,2.5,3,4,5,6.5,8,10' && PROG.tiers.every((t, i) => Math.abs(E.xpFor(15, i) - 75 * t.mult) <= .5), 'the same win is worth ×1 at Stage 1, growing at every stage to ×10 at Stage 10');
ok(E.LEVEL_COST.length === 99 && E.xpToReach(100) === 929240 && E.xpToReach(75) === 367740 && E.LEVEL_COST.every((x, i) => x <= E.LEVEL_COST_3[i]), 'the level curve is the one the plan was simulated with');
ok(E.LEVEL_COST.every((x, i) => !i || x >= E.LEVEL_COST[i - 1]), 'no level costs less than the one before');
ok(E.levelInfo(0).level === 1 && E.levelInfo(359).level === 1 && E.levelInfo(360).level === 2 && E.levelInfo(E.xpToReach(100)).level === 100 && E.levelInfo(1e12).level === 100, 'levels from lifetime XP, capped at 100');

// ---- unlocks ----
ok(!E.lockOf(1, 'bj', 'std') && E.lockOf(1, 'bj', 'free').level === 9 && E.lockOf(5, 'uth', '').level === 6 && !E.lockOf(6, 'uth', ''), 'games open at their levels');
{ const ls = Object.entries(PROG.games).filter(([k, l]) => l > 1 && !['bac', 'craps'].includes(k)).map(x => x[1]); ok(Math.max(...ls) === 75 && ls.length === 27 && new Set(ls).size === ls.length && E.unlocksAt(1).map(o => o.game).join() === 'bj,bingo' && !E.lockOf(75, 'slot', 'peak'), 'blackjack and bingo from the start, then one unlock at a time, the last at level 75'); }
// ---- the multiplier is literal: the same win pays exactly the stage's multiplier, at every stage (Danny, Dec 27) ----
ok([[250, 0, 167], [250, 1, 250], [250, 2, 334], [500, 2, 383], [250, 9, 1668]].every(([p, i, x]) => Math.abs(E.xpFor(p, i) - x) <= 1), `$250 pays 167 on the Main Floor, 250 at Stage 2, 334 at Stage 3 (${[0, 1, 2, 9].map(i => E.xpFor(250, i)).join(', ')})`);
{ let bad = 0; for (const p of [1, 5, 60, 250, 1000, 75000, 4e6, 9e8]) for (let i = 0; i < 10; i++) { const raw = 25 + 25 * Math.log2(1 + p / 5); if (Math.abs(E.xpFor(p, i) - raw * PROG.tiers[i].mult) > .51) bad++; if (i && E.xpFor(p, i) <= E.xpFor(p, i - 1)) bad++; if (i && E.slotXp(p, i) <= E.slotXp(p, i - 1)) bad++; } ok(!bad, 'whatever the win, a higher stage always pays more for it, by its multiplier'); }
ok(E.xpFor(1e6, 5) > E.xpFor(1e5, 5) && E.xpFor(0, 3) === 0 && E.xpFor(-50, 3) === 0, 'a bigger win pays more, a loss or a push nothing');
{ let bad = 0; for (let x = 0; x <= 1000000; x += 997) { const a = E.levelInfo(x, E.LEVEL_COST_2), b = E.levelInfo(E.fromXp2(x)); if (a.level !== b.level || (!a.max && Math.abs(a.into / a.need - b.into / b.need) > .003)) bad++; } ok(!bad, 'a save from before 2.4 keeps its level and its place in it'); }
{ let bad = 0; for (let x = 0; x <= 2491240; x += 997) { const a = E.levelInfo(x, E.LEVEL_COST_3), b = E.levelInfo(E.fromXp3(x)); if (a.level !== b.level || (!a.max && Math.abs(a.into / a.need - b.into / b.need) > .003)) bad++; } ok(!bad, 'so does one from 2.4 or 2.5'); }
{ let worst = 0; for (let l = 21; l < 99; l++) worst = Math.max(worst, E.LEVEL_COST[l] / E.LEVEL_COST[l - 1]); const min = (l, st) => { let s = 0; for (const [p, k] of [[1, .33], [1.5, .045], [2, .062]]) s += k * E.xpFor(PROG.tiers[st].min * 2 * p, st); return E.LEVEL_COST[l - 1] / s / 170 * 60; }; ok(worst < 1.1 && min(70, 4) < 13 && min(99, 5) < 19, `no step up is over 10% (${((worst - 1) * 100).toFixed(1)}%); a relaxed player needs ${min(50, 3).toFixed(0)} minutes for level 50 at Stage 4, ${min(70, 4).toFixed(0)} for level 70 at Stage 5 and ${min(99, 5).toFixed(0)} for the last one at Stage 6`); }
ok(E.STAGES === 10 && [0, 1500, 8000, 50000, 250000, 1.5e6, 8e6, 5e7, 4e8, 2.5e9].every((n, i) => E.stageNeed(i) === n && E.canSit(i, n) && (i === 0 || !E.canSit(i, n - 1))), 'ten stages, each asking for its money and nothing else');
ok([0, 1499, 1500, 9e3, 1.6e6, 1e12].map(E.stageFor).join() === '0,0,1,2,5,9' && E.canSit(1, 1.6e6), 'anyone with the money for Stage 6 can play Stage 2');
ok(P.PK_TIERS.length === 10 && P.PK_TIERS[9].bb === 2e7 && P.PK_TIERS.every((t, i) => t.min === 40 * t.bb && (i === 0 || t.min <= E.stageNeed(i))), 'ten poker tables; whoever may sit can always pay the smallest buy-in');
ok(H.LIMITS.bj.length === 10 && H.LIMITS.uth[0][0] === 5 && H.LIMITS.tcp[0][1] === 500 && H.LIMITS.rou[9][0] === 5e7 && H.LIMITS.rou[9][1] >= E.NO_MAX, 'ten stages at every table game; the Summit has no max');

// ---- the lobby refuses tables a player hasn't reached (join codes too) ----
{
  const L = new H.Lobby(H.realClock, {}), inbox = {};
  const hi = (pid, lvl) => { inbox[pid] = []; L.hello({ lvl, pid, secret: 's'.repeat(20), name: pid }, m => inbox[pid].push(m)); };
  hi('lowplayer1', 3); hi('highplayer', 70);
  L.handle('lowplayer1', { t: 'create', game: 'rou', limitIdx: 0, rules: {}, buyIn: 100 });
  ok(inbox.lowplayer1.some(m => m.t === 'error' && /level 12/.test(m.msg)), 'a level 3 player cannot open a roulette table');
  L.handle('highplayer', { t: 'create', game: 'rou', isPublic: true, limitIdx: 0, rules: {}, buyIn: 100 });
  const T = [...L.tables.values()][0]; ok(T && T.game === 'rou', 'a level 70 player can');
  L.handle('lowplayer1', { t: 'join', code: T.code });
  ok(inbox.lowplayer1.some(m => m.t === 'error' && /level 12/.test(m.msg)) && !T.players.has('lowplayer1'), 'the level 3 player cannot join it, even with the join code');
  L.handle('lowplayer1', { t: 'profile', name: 'low', lvl: 12 }); L.handle('lowplayer1', { t: 'join', code: T.code });
  ok(T.players.has('lowplayer1') && T.players.get('lowplayer1').lvl === 12, 'after reaching level 12 they can, and their plate shows it');
  for (const p of ['lowplayer1', 'highplayer']) L.handle(p, { t: 'leave' });
  T.clearTimer && T.clearTimer();
}

// ---- money is the only thing a stage asks for, and only when you sit down ----
{
  const L = new H.Lobby(H.realClock, {}), box = {}, at = (pid, s) => !!(L.where.get(pid) && L.tables.get(L.where.get(pid)).limitIdx === s);
  const hi = (pid, o) => { box[pid] = []; L.hello(Object.assign({ lvl: 1, pid, secret: 's'.repeat(20), name: pid }, o), m => box[pid].push(m)); }, last = pid => box[pid][box[pid].length - 1], go = (pid, m) => { L.handle(pid, m); return last(pid); };
  hi('richplayer', {}); hi('poorplayer', {}); hi('thirdplayer', {});
  ok(/Stage 6 needs \$1,500,000/.test(go('poorplayer', { t: 'create', game: 'bj', limitIdx: 5, rules: {}, buyIn: 100, worth: 1499999 }).msg) && !at('poorplayer', 5), 'a dollar short of Stage 6: the table is refused, and says what it needs');
  go('poorplayer', { t: 'create', game: 'bj', isPublic: true, limitIdx: 5, rules: {}, buyIn: 100, worth: 1500000 }); ok(at('poorplayer', 5), 'with the money, a level 1 player sits at Stage 6, whatever they bring to the table');
  const T = [...L.tables.values()][0], code = T.code; ok(/needs/.test(go('thirdplayer', { t: 'join', id: T.id, buyIn: 0, worth: 9000 }).msg) && /needs/.test(go('thirdplayer', { t: 'join', code, buyIn: 0, worth: 9000 }).msg), 'joining asks the same, with a join code too');
  const f = go('thirdplayer', { t: 'find', code }); ok(f.t === 'found' && f.table.tier === 5 && f.table.code === code, 'a join code tells you the stage before any chips move');
  T.players.get('poorplayer').chips = 5; go('poorplayer', { t: 'join', id: T.id }); ok(at('poorplayer', 5) && T.players.size === 1, 'losing almost everything never moves anyone from their table'); L.disconnect('poorplayer'); hi('poorplayer', {}); ok(at('poorplayer', 5), 'not even after losing the connection');
  go('richplayer', { t: 'create', game: 'bj', limitIdx: 1, rules: {}, buyIn: 5000, worth: 3e9 }); ok(at('richplayer', 1), 'a player with the money for Stage 10 plays Stage 2'); go('richplayer', { t: 'leave' });
  go('richplayer', { t: 'create', game: 'bj', limitIdx: 9, rules: {}, buyIn: 3e9, worth: 3e9 }); ok(at('richplayer', 9) && L.tables.get(L.where.get('richplayer')).players.get('richplayer').chips === 3e9, 'three billion in chips sits at the Summit');
  hi('oldplayer1', { lvl: 3, open: ['rou', 'nonsense', 'tier:3'] }); go('oldplayer1', { t: 'create', game: 'rou', limitIdx: 0, rules: {}, buyIn: 100 }); ok(at('oldplayer1', 0), 'a game a player already had open before the ten stages stays open');
  for (const t of L.tables.values()) t.clearTimer(); }
{ const o = E.fromOldXp(6992); ok(o.level === 15 && E.levelInfo(o.xp).level === 15 && o.open.includes('bj:match') === !(E.PROG.games['bj:match'] <= 15), 'an older save keeps its level'); }
{ let bad = 0; const C = []; for (let x = 0; x <= 280000; x += 137) { const y = E.fromXp1(x); C.push(y); if (y < C[C.length - 2]) bad++; } ok(!bad && E.fromXp1(0) === 0 && E.levelInfo(E.fromXp1(5000)).level === 14 && E.levelInfo(E.fromXp1(40000)).level === 45 && E.levelInfo(E.fromXp1(270780)).level === 100, 'a save from 2.0.0 keeps its level under the new costs'); }

// ---- the referee's XP awards: profit only, once per round ----
function solo(game, rules, limitIdx = 0, xv = 2) {
  const L = new H.Lobby(clock, { allowSolo: true }), out = [];
  L.hello({ lvl: 100, pid: 'tester0001', secret: 's'.repeat(20), name: 'T', xv }, m => out.push(m));
  L.handle('tester0001', { t: 'create', game, solo: true, limitIdx, rules: rules || {}, buyIn: 1e6, worth: 1e12 });
  return { L, T: [...L.tables.values()][0], out, xp: () => out.filter(m => m.t === 'ev').flatMap(m => m.evs).filter(e => e.t === 'xp') };
}
{ // a game that hasn't updated to 2.4 has the old level costs, so the referee pays it by the old rule
  const one = xv => { const S = solo('rou', {}, 2, xv); for (let i = 0; i < 60 && !S.xp().length; i++) { S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), key: 'red', amount: 1000 }); S.L.handle('tester0001', { t: 'act', a: 'deal' }); run(); } return S.xp()[0].awards.tester0001; }, a = one(2), b = one(0);
  ok(a.profit === 1000 && b.profit === 1000 && a.xp === E.xpFor(1000, 2) && b.xp === E.xpFor2(1000, 2) && a.xp > b.xp, `the referee pays the new rule to updated games and the old one to games that haven't updated ($1,000 at Stage 3: ${a.xp} and ${b.xp} XP)`);
}
{ // roulette: red and black together never earn XP; one side does when it wins
  const S = solo('rou'), want = E.xpFor(100, 0); let both = 0, one = 0, wins = 0;
  for (let i = 0; i < 300; i++) {
    S.T.forcePocket = undefined; S.out.length = 0;
    S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), key: 'red', amount: 100 }); S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), key: 'black', amount: 100 });
    S.L.handle('tester0001', { t: 'act', a: 'deal' }); run(); both += S.xp().length;
  }
  for (let i = 0; i < 300; i++) { S.out.length = 0; S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), key: 'red', amount: 100 }); S.L.handle('tester0001', { t: 'act', a: 'deal' }); run(); const x = S.xp(); one += x.length; wins += x.filter(e => e.awards.tester0001 && e.awards.tester0001.profit === 100 && e.awards.tester0001.xp === want).length; }
  ok(both === 0, 'roulette: betting red and black together earns no XP in 300 spins');
  ok(one > 100 && wins === one, `roulette: a winning $100 red bet earns exactly ${want} XP (${one} wins in 300 spins)`);
  const ids = S.out.filter(m => m.t === 'ev').flatMap(m => m.evs).filter(e => e.t === 'xp').map(e => e.id); ok(new Set(ids).size === ids.length, 'every award has its own round id');
}

// ---- how fast XP comes, game by game (coach play, flat bets at each game's typical Normal bet) ----
const N = +process.argv[2] || 20000;
function xpPerRound(game, rules, bet, rounds) {
  const S = solo(game, rules); let xp = 0, n = 0, wins = 0;
  for (let i = 0; i < rounds; i++) {
    S.out.length = 0;
    if (game === 'bj') S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), amount: bet, kind: 'main' });
    else if (game === 'uth' || game === 'tcp' || game === 'djw' || game === 'hcf' || game === 'pgp' || game === 'smt') S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), kind: 'ante', amount: bet });
    else S.L.handle('tester0001', { t: 'act', a: 'bet', seat: S.T.seats.indexOf('tester0001'), key: game === 'bac' ? 'banker' : game === 'craps' ? 'pass' : 'red', amount: bet });
    S.L.handle('tester0001', { t: 'act', a: 'deal' }); run();
    for (let k = 0; k < 40 && S.T.inRound(); k++) { const g = S.T.g; // the coach plays
      if (S.T.phase === 'insurance') { S.L.handle('tester0001', { t: 'act', a: 'ins', take: false }); run(); continue; }
      const acts = g.actions ? g.actions() : {}; let a = game === 'bj' ? g.advice() : (g.advice && g.advice(g.cur) || {}).act; if (!a || !acts[a]) a = acts.stand ? 'stand' : Object.keys(acts).find(x => acts[x]);
      S.L.handle('tester0001', { t: 'act', a: 'play', act: a }); run(); }
    const x = S.xp(); for (const e of x) { const a = e.awards.tester0001; if (a) { xp += a.xp; wins++; } } n++;
    const p = S.T.players.get('tester0001'); if (p && p.chips < 1e5) p.chips = 1e6;
  }
  return { perRound: xp / n, winRate: wins / n };
}
const rows = [];
for (const [g, r, b] of [['bj', {}, 25], ['uth', {}, 25], ['tcp', {}, 25], ['djw', {}, 25], ['hcf', {}, 25], ['pgp', {}, 25], ['smt', {}, 25], ['bac', {}, 25], ['rou', {}, 25], ['craps', {}, 25]]) { const R = xpPerRound(g, r, b, Math.min(N, 6000)); rows.push([g, b, R]); }
// slots: XP per spin at Normal (a $1 and a $5 bet), from the machine itself
for (const m of Object.keys(E.SLOT_MACHINES)) for (const b of [1, 5]) {
  let xp = 0, st = {}; const meters = { major: E.SLOT_SEED.major, grand: E.SLOT_SEED.grand };
  for (let i = 0; i < N * 5; i++) { const r = E.slotSpin(m, b, st, meters); xp += E.slotXp(r.win - b, 0); }
  rows.push(['slot:' + m, b, { perRound: xp / (N * 5), winRate: null }]);
}
// rounds an hour at a normal pace: blackjack ~70 hands, baccarat ~80, roulette ~45 spins, craps ~100 rolls, slots ~600 spins on Normal speed
const PACE = { bj: 70, uth: 50, tcp: 60, bac: 80, rou: 45, craps: 100 };
console.log('\nXP per hour at Normal stakes (simulated):');
for (const [g, b, R] of rows) { const pace = g.startsWith('slot') ? 600 : PACE[g] || 60; console.log(`  ${g.padEnd(12)} $${String(b).padEnd(4)} ${R.perRound.toFixed(1).padStart(7)} XP a round × ${pace}/h = ${Math.round(R.perRound * pace).toLocaleString().padStart(7)} XP an hour${R.winRate != null ? `  (XP on ${(R.winRate * 100).toFixed(0)}% of rounds)` : ''}`); }
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
