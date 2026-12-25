// Prestige (2.8): the rules in engine.js and what the host lets a prestiged player do. node test/prestige.js
const E = require('../src/engine.js'), Host = require('../src/host.js'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const R = E.PRESTIGE.ranks, T = ['p', 't', 'n', 'b', 'g', 'w'];
ok(R.length === 25 && new Set(R.map(r => r.name)).size === 25 && new Set(R.map(r => r.title)).size === 25, '25 ranks, each with its own name and title');
ok(T.every(k => R.every(r => { const it = E.cosItem(k, 'x' + r.n); return it && it.how.pr === r.n && it.how.at === E.PRESTIGE.at[k]; })), 'six rewards a rank, 150 in all, at levels 1, 20, 40, 60, 80 and 100');
ok(new Set(Object.values(E.COS).flat().map(x => x)).size === Object.values(E.COS).flat().length && Object.keys(E.COS).every(k => new Set(E.COS[k].map(x => x.id)).size === E.COS[k].length), 'no reward id is used twice');
// boosts only ever grow, and never stop
{ let bad = false; for (let p = 1; p <= 400; p++) { if (E.prXp(p) <= E.prXp(p - 1) || E.prCash(p) <= E.prCash(p - 1) || E.prPrize(p) <= E.prPrize(p - 1)) bad = p; for (const l of [1, 20, 60, 100]) if (E.allowance(l, p) < E.allowance(l, p - 1)) bad = p; if (!E.prRank(p)) bad = p; } ok(!bad, 'up to Prestige 400 every prestige pays more than the last'); }
ok(E.prXp(0) === 1 && E.prCash(0) === 1 && E.allowance(1, 0) === E.allowance(1) && E.allowance(100) === 3250000, 'nothing changes for a player who hasn’t prestiged');
ok(E.prXp(4) === 2 && Math.abs(E.prXp(25) - 7.25) < 1e-9 && E.allowance(1, 25) === E.allowance(100, 25), 'Prestige 4 doubles XP, 25 gives 7.25×, and at 25 the allowance is always the level-100 one');
ok(E.levelCash(10) === E.allowance(10) && E.levelCash(50, 5) > E.levelCash(50), 'every level pays an allowance, more after a prestige');
// owning things
const own = (level, pr) => ({ level, pr, got: {} }), has = (k, id, l, p) => E.cosOwned(E.cosItem(k, id), own(l, p));
ok(has('b', 'diamond', 1, 1) && !has('b', 'diamond', 99, 0), 'a prestige keeps the level rewards of the first climb');
ok(has('p', 'x3', 1, 3) && !has('t', 'x3', 19, 3) && has('t', 'x3', 20, 3) && has('w', 'x2', 1, 3) && !has('p', 'x4', 100, 3), 'a rank’s pieces open along its own climb and stay');
ok(E.cosAt(20, 3).length === 1 && E.cosAt(35, 3).length === 0 && E.cosAt(35, 0).length > 0, 'level-ups on a prestige climb name that rank’s pieces only');
// keys
const all = E.keyList(); ok(all.length === 22 && !all.includes('bac') && !all.includes('craps') && all.every(k => E.keyCost(k) > 0), 'a key fits every open game and three stakes levels, not the games off the floor');
ok(E.cleanKeys(['uth', 'uth', 'nope', 'bac', 'rou'], 1).join() === 'uth' && E.cleanKeys(['tier:3', 'tier:2', 'tier:1'], 25).join() === 'tier:1' && E.cleanKeys(['tier:1', 'tier:2', 'tier:3'], 10).length === 3 && E.cleanKeys(['tier:1', 'tier:2', 'tier:3'], 9).length === 2, 'nobody can report more keys than prestiges, a lock twice, or skip a stakes level');
ok(!E.lockOf(1, 'uth', '', 0, ['uth']) && E.lockOf(1, 'uth', '', 1, ['uth']).level === 15 && !E.lockOf(1, 'uth', '', 1, ['uth', 'tier:1']) && E.lockOf(5, 'uth', '', 0, []).level === 6, 'a key opens the game at Normal stakes, a stakes key opens the level');
ok(E.lockOf(13, 'poker', '', 0).level === 14 && E.lockOf(14, 'poker', '', 2).level === 20 && E.lockOf(1, 'poker', '', 3, ['poker']).level === 28 && !E.lockOf(1, 'poker', '', 3, ['poker', 'tier:1']) && E.lockOf(64, 'poker', '', 5).level === 65, 'poker tables follow the same rule');
{ let bad = null; for (const [g, v] of [['bj', 'std'], ['bj', 'free'], ['uth', ''], ['slot', 'peak'], ['poker', '']]) for (let t = 0; t < (g === 'poker' ? 6 : 4); t++) for (const l of [1, 14, 20, 40, 65, 100]) { const need = Math.max(g === 'poker' ? E.PROG.pokerLevels[t] : E.gameLevel(g, v), g === 'poker' ? 0 : E.PROG.tiers[t].level), lk = E.lockOf(l, g, v, t); if (!!lk !== l < need || (lk && lk.level !== need)) bad = [g, v, t, l]; } ok(!bad, 'without keys the locks are exactly what they were' + (bad ? ' ' + bad : '')); }
// the host
{ const L = new Host.Lobby(Host.realClock, { allowSolo: true }), got = {}; const hello = (pid, o) => { got[pid] = []; L.hello(Object.assign({ pid, secret: pid + '-secret-0123456789', name: pid, avatar: { i: 1, c: 1 } }, o), m => got[pid].push(JSON.parse(JSON.stringify(m)))); }, last = (pid, t) => got[pid].filter(m => m.t === t).pop();
  hello('player-aaaaaaaa', { lvl: 1, pr: 2, keys: ['uth', 'rou', 'slot:peak'], cos: { b: 'x1', n: 'x2', t: 'x3', p: 'diamond', w: 'supernova' } }); const mk = (pid, game, limitIdx, solo) => { got[pid].length = 0; L.handle(pid, { t: 'create', game, name: 'T', isPublic: true, limitIdx, rules: {}, buyIn: 100, solo }); return last(pid, 'joined') || last(pid, 'err') || last(pid, 'error'); };
  const no = mk('player-aaaaaaaa', 'pgp', 0), hi = mk('player-aaaaaaaa', 'uth', 1), yes = mk('player-aaaaaaaa', 'uth', 0); ok(no && !no.snap && /level 15/.test(JSON.stringify(no)) && /level 15/.test(JSON.stringify(hi)), 'the host refuses a locked game and a locked stakes level'); const pv = JSON.stringify(got['player-aaaaaaaa']); ok(yes && yes.t === 'joined', 'and opens the one a key was used on');
  ok(/"pr":2/.test(pv) && /"b":"x1"/.test(pv) && !/"n":"x2"/.test(pv) && !/"t":"x3"/.test(pv) && /"w":"supernova"/.test(pv), 'a seat shows the prestige, and only rank pieces that have been reached'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
