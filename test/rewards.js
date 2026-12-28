// Rewards 2.0: challenges, login streak, milestones, cosmetics catalogue, emotes and player cards on the server.
// node test/rewards.js
const E = require('../src/engine.js'), Host = require('../src/host.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// --- the catalogue
const ids = new Set(); let dup = false, badR = false, badHow = false;
for (const k in E.COS) for (const it of E.COS[k]) { if (ids.has(k + it.id)) dup = true; ids.add(k + it.id); if (!(it.r >= 0 && it.r <= (it.dev ? 5 : 4)) || (it.dev && (it.r !== 5 || !it.how.gift))) badR = true; if (it.how && it.how.ach && !E.ACH.find(a => a.id === it.how.ach)) badHow = true; }
for (const it of E.EMOTES.concat(E.TROPHIES)) { if (!(it.r >= 0 && it.r <= (it.dev ? 5 : 4)) || (it.dev && (it.r !== 5 || !it.how.gift))) badR = true; if (it.how && it.how.ach && !E.ACH.find(a => a.id === it.how.ach)) badHow = true; }
ok(!dup && !badR && !badHow, `cosmetics catalogue: ${ids.size} items, ${E.EMOTES.length} emotes, ${E.TROPHIES.length} trophies, every rarity and achievement link valid`);
ok(Object.keys(E.COS).every(k => E.COS[k].some(it => !it.how)), 'every cosmetic type has a free default');
ok(E.howOK({ streak: 7 }, { streak: 7 }) && !E.howOK({ streak: 7 }, { streak: 6 }) && E.howOK({ big: 1e6 }, { big: 2e6 }) && !E.howOK({ wch: 3 }, {}), 'new ways to earn (streak, big win, weekly challenges) check correctly');
const cc = E.cleanCos({ p: 'jewels', w: 'supernova', b: 'diamond' }, 20);
ok(cc.p === 'none' && cc.w === 'none' && cc.b === 'none', 'a seat can’t show level-100 rewards at level 20');
ok(E.cleanCos({ p: 'jewels', w: 'supernova' }, 100).p === 'jewels', '…but can at level 100');

// --- challenges
const a = E.challengesFor('ptestplayer1', 'd', 20500, 30, 0), b = E.challengesFor('ptestplayer1', 'd', 20500, 30, 0);
ok(JSON.stringify(a) === JSON.stringify(b), 'the same player, day and level always get the same challenges');
ok(JSON.stringify(a) !== JSON.stringify(E.challengesFor('ptestplayer1', 'd', 20501, 30, 0)), 'a new day brings new challenges');
ok(a.length === 3 && new Set(a.map(c => c.t)).size === 3, 'three different daily challenges');
let unl = true; for (let d = 0; d < 300; d++) for (const c of E.challengesFor('pq' + d + 'xxxxxxx', 'd', 20000 + d, 1, 0)) { const t = E.CH_T.find(x => x.id === c.t); if (t.g && t.g !== 'bj' && t.g !== 'bingo') unl = false; }
ok(unl, 'a level-1 player only gets blackjack, bingo or general challenges (300 days checked)');
let grows = true, cash = true;
for (let d = 0; d < 200; d++) { const lo = E.challengesFor('pgrow' + d + 'zzzz', 'w', 3000 + d, 20, 0), hi = E.challengesFor('pgrow' + d + 'zzzz', 'w', 3000 + d, 80, 0);
  for (let i = 0; i < 3; i++) { if (lo[i].t === hi[i].t && !lo[i].set && hi[i].n < lo[i].n) grows = false; for (let l = 5; l <= 100; l += 5) if (!(E.chCash(lo[i], l) > E.chCash(lo[i], l - 4))) cash = false; } }
ok(grows, 'the same challenge has a bigger target at a higher level');
ok(cash, 'the same challenge always pays more at a higher level');
{ let bad = null; for (let d = 0; d < 400; d++) for (let s = 0; s < E.STAGES; s++) for (const c of E.challengesFor('pstage' + d + 'zzzz', d % 2 ? 'w' : 'd', 3000 + d, 80, 0, s)) if (c.tier != null && c.tier > Math.max(1, s)) bad = [d, s, c.txt, c.tier]; ok(!bad, 'no challenge asks for a stage the player has no money for' + (bad ? ' ' + JSON.stringify(bad) : '')); }
const w1 = E.challengesFor('pq1qqqqqqq', 'w', 2900, 40, 0), d1 = E.challengesFor('pq1qqqqqqq', 'd', 20300, 40, 0);
ok(w1.every((c, i) => E.chCash(c, 40) > E.chCash(d1[i], 40)), 'weekly challenges pay more than daily ones');
ok(a.every(c => !/\{|\}/.test(c.txt) && c.n >= 1), 'challenge text is filled in and targets are at least 1');
const sw = E.challengeSwap(a, 1, 'ptestplayer1', 'd', 20500, 30, 1);
ok(sw && !a.some(c => c.t === sw.t) && sw.slot === a[1].slot, 'a swap gives a challenge you don’t already have, at the same difficulty');

// --- login streak and milestones
const lr = [1, 2, 3, 4, 5, 6, 7].map(d => E.loginReward(d, 20));
ok(lr.every((v, i) => !i || v >= lr[i - 1]) && lr[6] >= lr[0] * 6, `login rewards grow through the week (${lr.join(', ')})`);
ok(E.loginReward(8, 20) === E.loginReward(1, 20), 'the week starts again on day 8');
ok(E.allowance(1) === 250 && E.allowance(15) === 960 && E.allowance(25) === 2500 && Array.from({ length: 99 }, (_, i) => i + 1).every(l => E.allowance(l + 1) > E.allowance(l) && E.comeback(l + 1) > E.comeback(l) && E.loginReward(1, l + 1) > E.loginReward(1, l)), 'the allowance, comeback cash and login rewards grow with every level: $250 an hour at level 1, $2,500 at 25');
ok(E.comeback.length === 1 && [E.allowance, E.levelCash, E.milestoneCash].every(f => f.length === 2 && /^\((lvl), perks\)/.test(f.toString())) && [E.loginReward, E.chCash, E.chSweep].every(f => f.length === 2) && E.achReward.length === 3 && !E.cashAt && E.PROG.tiers.every(t => t.u === undefined), 'no reward takes a stage into account');
const ms = Object.keys(E.MILESTONES).map(Number); ok(ms.every((l, i) => !i || E.milestoneCash(l) > E.milestoneCash(ms[i - 1])) && E.milestoneCash(11) === 0, 'milestone prizes grow, and only milestone levels pay');
ok(E.levelCash(20) === 765 && E.levelCash(50) === 9400 && E.levelCash(75) === 100000 && Object.keys(E.MILESTONES).every(l => E.milestoneCash(+l) > E.levelCash(+l)), 'level 20 pays $765, level 75 $100,000, and a milestone always pays more than the level itself');
{ // the credit line grows at every milestone level and at no other
  let bad = ''; for (let l = 2; l <= 100; l++) { const up = E.creditLine(l) > E.creditLine(l - 1); if (up !== !!E.MILESTONES[l] || E.creditLine(l) < E.creditLine(l - 1)) bad += ' ' + l; } ok(!bad && E.creditLine(1) === 7500 && E.creditLine(24) === 100000 && E.creditLine(25) === 250000 && E.creditLine(100) === 1e9, 'the credit line grows at every milestone and nowhere else: $7,500 at level 1, $1 billion at level 100' + bad);
  ok([[1, 0], [14, 0], [15, 1], [35, 2], [65, 3], [100, 3]].every(([l, c]) => E.cardAt(l) === c) && Object.keys(E.MILESTONES).every(l => E.unlocksAt(+l).some(o => o.kind === 'card' && o.line === E.creditLine(+l))), 'the card changes metal at 15, 35 and 65, and the climb shows every new line'); }
ok(Array.from({ length: 98 }, (_, i) => i + 2).every(l => E.levelCash(l + 1) >= E.levelCash(l)), 'every level-up pays at least as much as the last');

// --- the server: emotes and player cards
const clock = { t: 0, now() { return this.t; }, set: () => 0, clear: () => {} };
const L = new Host.Lobby(clock, {}), box = {};
const mk = (pid, name, lvl, card) => { box[pid] = []; L.hello({ pid, secret: 's'.repeat(20) + pid, name, avatar: { i: 1, c: 1 }, lvl, card }, m => box[pid].push(m)); return pid; };
const A = mk('pAAAAAAAAAA1', 'Danny', 30, { pts: 500, got: { 'bj-club': 1, fake: 3 }, pins: ['bj-club', 'nope'], wins: 40, big: 5000, best: 9, dch: 4, wch: 1, games: 3, fav: 'bj' });
const B = mk('pBBBBBBBBBB2', 'Sam', 5), C = mk('pCCCCCCCCCC3', 'Stranger', 5);
L.handle(A, { t: 'create', game: 'bj', name: 'Danny’s table', isPublic: false, limitIdx: 0, rules: {}, buyIn: 0 });
const code = box[A].find(m => m.t === 'joined').snap.table.code; L.handle(B, { t: 'join', code, buyIn: 0 });
L.handle(A, { t: 'emote', e: 'gg' }); ok(box[B].some(m => m.t === 'emote' && m.pid === A && m.e === 'gg'), 'an emote reaches everyone at the table');
ok(!box[C].some(m => m.t === 'emote'), '…and nobody else');
const n0 = box[B].filter(m => m.t === 'emote').length; L.handle(A, { t: 'emote', e: 'nice' }); ok(box[B].filter(m => m.t === 'emote').length === n0, 'emotes can’t be spammed');
clock.t = 5000; L.handle(B, { t: 'emote', e: 'ggm' }); ok(!box[A].some(m => m.t === 'emote' && m.pid === B), 'a level-5 player can’t send the level-100 emote');
L.handle(B, { t: 'emote', e: 'made-up' }); ok(!box[A].some(m => m.t === 'emote' && m.e === 'made-up'), 'unknown emotes are dropped');
L.handle(B, { t: 'pcard', pid: A }); const pc = box[B].filter(m => m.t === 'pcard').pop();
ok(pc && pc.name === 'Danny' && pc.card && pc.card.pts === 500 && pc.card.got['bj-club'] === 1, 'someone at your table can see your card');
ok(pc.card.got.fake === undefined && pc.card.pins.length === 1, 'unknown achievements are dropped from a card');
L.handle(C, { t: 'pcard', pid: A }); ok(box[C].filter(m => m.t === 'pcard').pop().gone, 'a stranger elsewhere can’t look up your card');

// Claimed achievement rewards (Dec 5): each tier pays more, in cash and a share of a level, at the level the step was earned
{ const a = E.ACH.find(x => x.steps.length === 4), f25 = E.ACH.find(x => x.steps.length === 1 && (x.pts || 25) === 25), f50 = E.ACH.find(x => x.pts === 50);
  for (const S of [1, 20, 60, 100]) { const r = [0, 1, 2, 3].map(s => E.achReward(a, s, S));
    ok(r.every((x, i) => !i || (x.cash > r[i - 1].cash && x.xp > r[i - 1].xp)), `Level ${S}: Bronze < Silver < Gold < Platinum in cash and XP`); }
  const lc = L => E.xpToReach(L + 1) - E.xpToReach(L);
  ok(E.achReward(a, 2, 20).xp === lc(20) && E.achReward(a, 3, 20).xp === 2 * lc(20), 'Gold pays a whole level of XP, Platinum two');
  ok(E.achReward(a, 3, 60).cash > E.achReward(a, 3, 30).cash, 'rewards grow with the level they were earned at');
  ok(Math.abs(E.achReward(f50, 0, 30).cash / E.achReward(f25, 0, 30).cash - 2) < .2, 'a 50-point feat pays about twice a 25-point one (rounded to tidy amounts)');
  ok(E.achReward(a, 3, 100).xp > 0, 'the top level still shows an XP reward'); ok(E.PROG.achXp === 0, 'points no longer pay XP on their own'); }

console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
