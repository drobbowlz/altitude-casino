// The developer console's server side: sign-in, the live view of every table, secret table luck, forced results,
// balance changes, messages and relays to a player's own game.   node test/admin.js
const H = require('../src/host.js'), E = require('../src/engine.js'), crypto = require('crypto');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const clock = { t: 1e12, now() { return this.t; }, set() { return 0; }, clear() {} };
const KEY = 'test-key-123456';
const L = new H.Lobby(clock, { checkAdmin: k => crypto.createHash('sha256').update(k).digest('hex') === crypto.createHash('sha256').update(KEY).digest('hex') });
const inbox = {}; const join = (pid, name) => { inbox[pid] = []; L.hello({ lvl: 100, v: 3, pid, secret: 's'.repeat(20), name }, m => inbox[pid].push(m)); };
const last = (pid, t) => inbox[pid].filter(m => m.t === t).pop();
join('adminconsole01', 'Dev'); join('playerdanny001', 'Danny'); join('playermaya0001', 'Maya');
const A = (op, extra) => { L.handle('adminconsole01', Object.assign({ t: 'adm', op }, extra || {})); return last('adminconsole01', 'adm') || last('adminconsole01', 'error'); };

// sign-in
ok(A('state').t === 'error', 'the console is refused before signing in');
L.handle('adminconsole01', { t: 'adminAuth', key: 'wrong' }); ok(last('adminconsole01', 'adminAuth').ok === false, 'a wrong key is refused');
L.handle('adminconsole01', { t: 'adminAuth', key: KEY }); ok(last('adminconsole01', 'adminAuth').ok === true, 'the right key signs in');
L.handle('playermaya0001', { t: 'adm', op: 'state' }); ok(last('playermaya0001', 'error'), 'a player cannot use console commands');

// an online roulette table with two players
L.handle('playerdanny001', { t: 'create', game: 'rou', isPublic: true, buyIn: 100000 });
const t = [...L.tables.values()][0]; t.tm = Object.assign({}, t.tm, { betting: 0, turn: 0, insurance: 0 });
L.handle('playermaya0001', { t: 'join', id: t.id, buyIn: 100000 });
t.action('playerdanny001', { a: 'sit', seat: 0 }); t.action('playermaya0001', { a: 'sit', seat: 1 });
const spin = (bets) => { for (const [pid, key, amt] of bets) t.action(pid, { a: 'bet', seat: t.seats.indexOf(pid), key, amount: amt }); for (const pid of ['playerdanny001', 'playermaya0001']) t.action(pid, { a: 'deal' }); return t.g.history[t.g.history.length - 1]; };
let st = A('state').state; ok(st.tables.length === 1 && st.tables[0].players.length === 2, 'the console sees the table and both players');
// forced pocket
A('table', { table: t.id, cmd: { op: 'force', kind: 'pocket', value: 17 } });
ok(spin([['playerdanny001', 'red', 10]]) === 17, 'a forced roulette number comes up (17)');
ok(t.force === null, 'a forced result is used once');
// luck: Danny bets red each spin; +100 luck for Danny should win far more often than -100
const rate = (luck, n) => { A('table', { table: t.id, cmd: { op: 'luck', pid: 'playerdanny001', value: luck } }); let w = 0; for (let i = 0; i < n; i++) { const p = spin([['playerdanny001', 'red', 10]]); if (E.ROU.color(p) === 'red') w++; } return w / n; };
const hi = rate(100, 300), lo = rate(-100, 300), zero = rate(0, 300);
ok(hi > 0.8 && lo < 0.2 && zero > 0.3 && zero < 0.65, `secret luck works: red wins ${(hi * 100).toFixed(0)}% at +100, ${(zero * 100).toFixed(0)}% at 0, ${(lo * 100).toFixed(0)}% at -100`);
ok(!inbox.playerdanny001.some(m => m.t === 'ev' && JSON.stringify(m).includes('luck')), 'players are never told about luck');
// table-wide luck applies to everyone without their own setting
A('table', { table: t.id, cmd: { op: 'luck', value: -100 } }); let mw = 0; for (let i = 0; i < 200; i++) { const p = spin([['playermaya0001', 'black', 10]]); if (E.ROU.color(p) === 'black') mw++; }
ok(mw / 200 < 0.2, `table luck -100 makes Maya lose too (black won ${mw} of 200)`); A('table', { table: t.id, cmd: { op: 'luck', value: 0 } });
// the hand log
st = A('state').state; const lg = st.tables[0].log; ok(lg.length >= 40 && /Ball: \d+/.test(lg[lg.length - 1].text) && /Danny|Maya/.test(lg[lg.length - 1].nets), `the hand log shows each spin and who won what ("${lg[lg.length - 1].text} · ${lg[lg.length - 1].nets}")`);
// balances
const before = t.players.get('playermaya0001').chips;
A('table', { table: t.id, cmd: { op: 'chips', pid: 'playermaya0001', value: 500 } }); ok(t.players.get('playermaya0001').chips === before + 500, 'add $500 to a player at a table');
A('table', { table: t.id, cmd: { op: 'chips', pid: 'playermaya0001', value: 1234, set: true } }); ok(t.players.get('playermaya0001').chips === 1234, 'set a player’s table chips to $1,234');
ok(inbox.playermaya0001.some(m => m.t === 'ev' && m.evs.some(e => e.t === 'player' && e.p.chips === 1234)), 'the player’s game is told their new chip count');
// relays to a player's own game: cash, messages, hot number
A('cash', { pid: 'playerdanny001', value: 250 }); ok(last('playerdanny001', 'admin').op === 'cash' && last('playerdanny001', 'admin').value === 250, 'cash changes go to the player’s own game');
A('notice', { text: 'Drinks are on the house' }); ok(last('playermaya0001', 'notice').text === 'Drinks are on the house' && last('playerdanny001', 'notice'), 'a message reaches every player');
A('hot', { value: 7 }); ok(last('playermaya0001', 'hot').hot.n === 7, 'the hot number can be set for everyone');
{ const n = inbox.playermaya0001.length; L.handle('playermaya0001', { t: 'jp', add: 5, known: { meter: 2500000, n: 0 } }); ok(!/Unknown/.test(JSON.stringify(inbox.playermaya0001.slice(n))), 'a game from before 2.0.1 may still report the Altitude Jackpot without an error'); }
// a solo table, reported by the player's game, and commands relayed back
L.handle('playermaya0001', { t: 'rep', cash: 4000, chips: 300, debt: 100, save: 'Main', solo: { id: 'solo1', game: 'bj', players: [], log: [] } });
st = A('state').state; ok(st.solo.length === 1 && st.solo[0].ownerName === 'Maya' && st.players.find(p => p.name === 'Maya').cash === 4000, 'solo tables and players’ cash show up from their reports');
A('table', { solo: true, owner: 'playermaya0001', cmd: { op: 'luck', value: 50 } }); ok(last('playermaya0001', 'admin').op === 'table' && last('playermaya0001', 'admin').cmd.value === 50, 'a solo table command goes to that player’s game');
// blackjack: forced win and forced loss for one player, luck at the card games
L.handle('playermaya0001', { t: 'leave' }); L.handle('playerdanny001', { t: 'leave' });
L.handle('playerdanny001', { t: 'create', game: 'bj', isPublic: true, buyIn: 100000 });
const b = [...L.tables.values()].find(x => x.game === 'bj'); b.tm = Object.assign({}, b.tm, { betting: 0, turn: 0, insurance: 0 }); b.action('playerdanny001', { a: 'sit', seat: 2 });
const hand = () => { const c0 = b.players.get('playerdanny001').chips; b.action('playerdanny001', { a: 'bet', seat: 2, amount: 25 }); b.action('playerdanny001', { a: 'deal' });
  for (let i = 0; i < 20 && b.phase !== 'idle'; i++) { if (b.phase === 'insurance') b.action('playerdanny001', { a: 'ins', take: false }); else if (b.phase === 'turn') { const ti = b.turnInfo(); let a = b.g.advice(); if (!ti.acts[a]) a = 'stand'; b.action('playerdanny001', { a: 'play', act: a }); } }
  return b.players.get('playerdanny001').chips - c0; };
let wins = 0; for (let i = 0; i < 20; i++) { A('table', { table: b.id, cmd: { op: 'force', kind: 'win', pid: 'playerdanny001' } }); if (hand() > 0) wins++; }
ok(wins >= 19, `forced blackjack wins come up (${wins} of 20; the forced hand is played by the coach, a different play can change it)`);
let losses = 0; for (let i = 0; i < 20; i++) { A('table', { table: b.id, cmd: { op: 'force', kind: 'lose', pid: 'playerdanny001' } }); if (hand() < 0) losses++; }
ok(losses >= 19, `forced blackjack losses come up (${losses} of 20)`);
const net = luck => { A('table', { table: b.id, cmd: { op: 'luck', value: luck } }); let n = 0; for (let i = 0; i < 400; i++) n += hand(); return n; };
const up = net(60), down = net(-60);
ok(up > 0 && down < 0 && up - down > 3000, `blackjack luck: +60 → ${up >= 0 ? '+' : ''}${up} over 400 hands, -60 → ${down}`);
ok(/Dealer .* \(\d+\) · Danny: /.test(b.log[b.log.length - 1].text), `blackjack hands are logged with every card ("${b.log[b.log.length - 1].text}")`);
A('table', { table: b.id, cmd: { op: 'kick', pid: 'playerdanny001' } }); ok(!b.players.has('playerdanny001'), 'a player can be sent away from a table (with their chips)');
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
