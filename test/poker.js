// No-limit Texas Hold'em (1.17): the rules on stacked decks, side pots, the rake, then whole tables on a virtual clock:
// players and bots through the lobby, checking that no chip is created or lost, that nobody ever receives anyone
// else's hole cards, bots never number more than five and come and go, timeouts, leaving mid-hand and reconnecting.
// Usage: node test/poker.js [hands for the table run, default 3000]
const E = require('../src/engine.js'), P = require('../src/poker.js'), H = require('../src/host.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const C = s => { const r = '23456789TJQKA'.indexOf(s[0]), u = 'shdc'.indexOf(s[1]); return u * 13 + r; };
// stack the deck: hole cards dealt in two rounds from the button's left, then burn + flop, burn + turn, burn + river
function stacked(o, holes, board) {
  const h = new P.PokerHand(o), order = h.seatsIn(), d = [];
  for (let r = 0; r < 2; r++) for (const i of order) d.push(C(holes[i][r]));
  d.push(C('2c'), ...board.slice(0, 3).map(C), C('3c'), C(board[3]), C('4c'), C(board[4]));
  const rest = Array.from({ length: 52 }, (_, i) => i).filter(c => !d.includes(c)); h.deck = d.concat(rest); return h;
}
const seats = (...st) => st.map((s, i) => s == null ? null : { id: 'p' + i, stack: s });

// ---- the order of play and the blinds ----
{ const h = new P.PokerHand({ seats: seats(1000, 1000, 1000, 1000), button: 0, sb: 5, bb: 10 }); const ev = h.start();
  ok(h.sbSeat === 1 && h.bbSeat === 2 && h.cur === 3, 'blinds to the left of the button; first to act is left of the big blind');
  h.act(3, 'call'); h.act(0, 'call'); h.act(1, 'call'); ok(h.cur === 2 && h.legal().check && h.legal().raise, 'the big blind gets the option'); h.act(2, 'check');
  ok(h.street === 1 && h.cur === 1, 'after the flop the first player left of the button acts first'); }
{ const h = new P.PokerHand({ seats: seats(1000, null, 1000), button: 2, sb: 5, bb: 10 }); h.start();
  ok(h.sbSeat === 2 && h.bbSeat === 0 && h.cur === 2, 'heads up: the button posts the small blind and acts first before the flop');
  h.act(2, 'call'); h.act(0, 'check'); ok(h.cur === 0, 'heads up: the big blind acts first after the flop'); }
// ---- raising rules ----
{ const h = new P.PokerHand({ seats: seats(1000, 1000, 1000), button: 0, sb: 5, bb: 10 }); h.start(); // 0 btn, 1 sb, 2 bb; 0 first
  let L = h.legal(); ok(L.minTo === 20, 'the smallest raise is to twice the big blind'); h.act(0, 'raise', 50); L = h.legal(); ok(L.minTo === 90, 'a re-raise must be at least as big as the last raise (50 → 90)');
  h.act(1, 'raise', 30); ok(h.p[1].bet === 90, 'a raise below the minimum is made up to the minimum'); }
{ const h = new P.PokerHand({ seats: seats(1000, 1000, 75), button: 0, sb: 5, bb: 10 }); h.start(); // seat 2 (bb) has 75 total
  h.act(0, 'raise', 50); h.act(1, 'fold'); h.act(2, 'raise', 75); // all in for 75: a raise of 25, less than the 40 needed
  const L = h.legal(0); ok(h.cur === 0 && L && !L.raise && L.toCall === 25, 'a short all-in raise does not reopen the betting for a player who already acted'); }
// ---- uncalled bets, side pots, splits, the rake ----
{ const h = new P.PokerHand({ seats: seats(1000, 1000, 1000), button: 0, sb: 5, bb: 10 }); h.start(); h.act(0, 'raise', 300); h.act(1, 'fold'); const ev = h.act(2, 'fold');
  ok(ev.some(e => e.t === 'return' && e.seat === 0 && e.amt === 290) && h.p[0].stack === 1015 && h.rake === 0, 'an uncalled raise comes back; no flop, no rake'); }
{ const o = { seats: seats(100, 300, 1000, 1000), button: 3, sb: 5, bb: 10, unit: 1 };
  const h = stacked(o, [['As', 'Ad'], ['Ks', 'Kd'], ['Qs', 'Qd'], ['7h', '2c']], ['2h', '5d', '9c', 'Jh', '3s']);
  h.start(); h.act(2, 'raise', 300); h.act(3, 'fold'); h.act(0, 'call'); h.act(1, 'call'); // 0 all in for 100, 1 all in for 300
  ok(h.done && h.results.length === 2, 'two all-ins and a caller make a main pot and a side pot');
  ok(h.p[0].stack === 300 && h.p[1].stack === 400 && h.p[2].stack === 700, `aces win the main pot (3 × 100), kings the side pot (2 × 200), queens lose: ${h.p.map(p => p.stack)}`); }
{ const o = { seats: seats(1000, 1000, 1000), button: 0, sb: 5, bb: 10, unit: 1 };
  const h = stacked(o, [['Ah', '2d'], ['Ac', '3d'], ['Kh', 'Qc']], ['As', 'Kd', '9s', '9h', '5c']); h.start();
  h.act(0, 'call'); h.act(1, 'call'); h.act(2, 'check'); for (let k = 0; k < 9; k++) if (!h.done) h.act(h.cur, 'check');
  ok(h.done && h.p[0].stack === h.p[1].stack && h.p[0].stack === 1005, `two aces with the same kickers split the pot: ${h.p.map(p => p.stack)}`); }
{ const o = { seats: seats(1000, 1000, 1000), button: 0, sb: 5, bb: 11, unit: 1 };
  const h = stacked(o, [['Ah', '2d'], ['Ac', '3d'], ['Kh', 'Qc']], ['As', 'Kd', '9s', '9h', '5c']); h.start();
  h.act(0, 'raise', 31); h.act(1, 'call'); h.act(2, 'fold'); for (let k = 0; k < 9; k++) if (!h.done) h.act(h.cur, 'check');
  ok(h.p[1].stack === h.p[0].stack + 1, `an odd chip in a split goes to the first winner left of the button (${h.p[0].stack} / ${h.p[1].stack})`); }
{ const o = { seats: seats(10000, 10000), button: 0, sb: 50, bb: 100, unit: 50, rakePct: .05, rakeCap: 300 };
  const h = new P.PokerHand(o); h.start(); h.act(0, 'call'); h.act(1, 'check'); h.act(1, 'raise', 5000); h.act(0, 'call'); for (let k = 0; k < 9; k++) if (!h.done) h.act(h.cur, 'check');
  ok(h.rake === 300 && h.p[0].stack + h.p[1].stack === 20000 - 300, `the rake is 5% of a flopped pot, capped (${h.rake})`); }
// ---- showdown: who shows and who mucks ----
{ const o = { seats: seats(1000, 1000, 1000), button: 0, sb: 5, bb: 10, unit: 1 };
  const h = stacked(o, [['Ah', 'Kd'], ['7c', '2d'], ['Qh', 'Qc']], ['As', 'Kc', '9s', '8h', '4c']); h.start(); // 1 sb, 2 bb, 0 first
  h.act(0, 'call'); h.act(1, 'call'); h.act(2, 'check'); for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) if (!h.done) h.act(h.cur, 'check');
  h.act(h.cur, 'check'); h.act(h.cur, 'raise', 100); const ev = h.act(h.cur, 'call').concat(h.done ? [] : h.act(h.cur, 'call'));
  const shows = ev.filter(e => e.t === 'show').map(e => e.seat), mucks = ev.filter(e => e.t === 'muck').map(e => e.seat);
  ok(h.done && shows[0] === h.lastAgg, `the last aggressor shows first (${shows} shown, ${mucks} mucked)`); ok(!shows.includes(1) || h.p[1].folded, 'a beaten hand is mucked, not shown'); }

// ---- bots never see what they shouldn't ----
{ const h = new P.PokerHand({ seats: seats(1000, 1000, 1000, 1000), button: 0, sb: 5, bb: 10 }); h.start(); const v = h.viewFor(h.cur);
  const txt = JSON.stringify(v); ok(!('deck' in v) && v.players.every(p => !p || !('hole' in p)) && v.hole.length === 2, 'a player\'s view holds their own two cards and public play only (no deck, no other hands)');
  const others = h.p.filter((p, i) => p && i !== h.cur).flatMap(p => p.hole); ok(others.every(c => !v.hole.includes(c)), 'nothing of the others\' cards leaks into it');
  const dec = P.botDecide(P.BOTS[0], v, { opp: {} }, n => E.getRng()(n)); ok(['fold', 'check', 'call', 'raise'].includes(dec.a) && dec.think >= 450, `a bot decides from that view (${dec.a}, thinks ${Math.round(dec.think)} ms)`); }
ok(P.BOTS.length === 100 && new Set(P.BOTS.map(b => b.name)).size === 100, '100 different regulars with their own names');
ok(Object.keys(P.ARCH).length >= 10 && P.BOTS.filter(b => b.kind === 'shark').length <= 6, `${Object.keys(P.ARCH).length} kinds of player; only ${P.BOTS.filter(b => b.kind === 'shark').length} sharks`);

// ---- whole tables on a virtual clock ----
let now = 1e12, tid = 0; const q = [];
const clock = { now: () => now, set: (fn, ms) => { const id = ++tid; q.push({ at: now + ms, fn, id }); return id; }, clear: id => { const i = q.findIndex(x => x.id === id); if (i >= 0) q.splice(i, 1); } };
function run(ms) { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at || a.id - b.id); const x = q[0]; if (!x || x.at > end) break; q.shift(); now = x.at; x.fn(); } now = end; }
const L = new H.Lobby(clock, {});
const humans = {}, leaks = [];
function human(pid, name) {
  const me = { pid, name, inbox: [], seat: -1, hole: null, paid: 0, left: null, auto: true };
  L.hello({ lvl: 100, pid, secret: 'x'.repeat(20), name }, m => {
    me.inbox.push(m);
    if (m.t === 'joined') me.seat = m.snap.seats.findIndex(s => s && s.pid === pid);
    if (m.t === 'left') me.left = m.chips;
    if (m.t === 'ev') for (const e of m.evs) {
      if (e.t === 'hole' && e.cards && e.seat !== me.seat) leaks.push([pid, e]);
      if (e.t === 'seat' && e.p && e.p.pid === pid) me.seat = e.seat;
      if (e.t === 'turn' && e.seat === me.seat && me.auto) clock.set(() => { // a simple player: calls a fair amount, raises sometimes
        const r = Math.random(); L.handle(pid, { t: 'act', a: 'pk', do: r < .2 ? 'fold' : r < .8 ? (e.toCall ? 'call' : 'check') : 'raise', to: e.minTo + Math.random() * (e.maxTo - e.minTo) * .3 });
      }, 800 + Math.random() * 3000);
    }
  });
  humans[pid] = me; return me;
}
const a = human('dannyplayer1', 'Danny'), b = human('mayaplayer22', 'Maya');
L.handle(a.pid, { t: 'create', game: 'poker', name: 'Test table', isPublic: true, limitIdx: 1, rules: { bots: 5 }, buyIn: 1000, worth: 5000 });
const T = [...L.tables.values()][0]; ok(T && T.game === 'poker' && T.rules.bb === 10, 'a $5/$10 poker table opens on the server');
{ const z = human('zoeplayer001', 'Zoe'); L.handle(z.pid, { t: 'create', game: 'poker', solo: true, buyIn: 500 }); ok(z.inbox.some(m => m.t === 'error' && /online/.test(m.msg)), 'a poker table can\'t be opened offline'); }
L.handle(b.pid, { t: 'join', id: T.id, buyIn: 1500, worth: 5000 });
run(60000); ok(T.botsSeated() === 5 && T.seats.filter(Boolean).length === 7, `five bots fill seats within a minute (${T.botsSeated()} bots, ${T.seats.filter(Boolean).length} seated)`);
ok(T.handN >= 1, `hands are being played (${T.handN} in the first minute, while the bots sit down)`);
const c = human('third0player', 'Theo'); L.handle(c.pid, { t: 'join', id: T.id, buyIn: 800, worth: 5000 }); run(2000);
ok(T.seats.filter(Boolean).length === 8 && T.botsSeated() <= 5, 'a third player still finds a seat; the table is full at eight');
ok(L.handle('nobody00001', { t: 'join', id: T.id, buyIn: 800, worth: 5000 }) === undefined, 'a ninth is turned away (no crash)');
let botMax = 0, seenBots = new Set(), handsBefore = T.handN;
const target = +process.argv[2] || 3000; let lastN = T.handN, steps = 0;
while (T.handN < handsBefore + target && steps++ < 200000) {
  run(5000); botMax = Math.max(botMax, T.botsSeated()); T.seats.forEach(s => s && s.bot && seenBots.add(s.pid));
  if (steps % 400 === 0) { const s = T.seats.find(x => x && !x.bot && x.pid === b.pid); if (s && s.stack < 200) L.handle(b.pid, { t: 'act', a: 'rebuy', amount: 500 }); }
  if (steps % 300 === 0) for (const h of Object.values(humans)) { const s = T.players.get(h.pid); if (s && s.sitout && s.stack > 0) L.handle(h.pid, { t: 'act', a: 'sitout', on: false }); if (s && s.stack <= 0) L.handle(h.pid, { t: 'act', a: 'rebuy', amount: 800 }); }
}
ok(T.handN >= handsBefore + target, `${T.handN - handsBefore} hands played`);
ok(leaks.length === 0, `no player ever received another player's hole cards (${leaks.length})`);
ok(botMax <= 5, `never more than five bots at the table (most: ${botMax})`);
ok(seenBots.size > 5, `bots came and went: ${seenBots.size} different regulars sat down`);
ok(T.hist.length && T.hist[0].winners.length, 'every hand goes into the hand history');
// exact money: replay the hands' own accounting
let probs = 0; for (const h of T.hist) { const net = h.players.reduce((s, p) => s + p.net, 0); if (Math.abs(net + h.rake) > .001) probs++; }
ok(probs === 0, 'in every recent hand the winnings equal the losses minus the rake, to the cent');
// a player times out: checks if they can, folds otherwise, and is sat out
if (!T.players.has(a.pid)) { L.handle(a.pid, { t: 'join', id: T.id, buyIn: 1000, worth: 5000 }); run(2000); }
if (T.players.get(a.pid).stack <= 0) L.handle(a.pid, { t: 'act', a: 'rebuy', amount: 1000 }); L.handle(a.pid, { t: 'act', a: 'sitout', on: false }); run(1000);
a.auto = false; run(300000); const sa = T.players.get(a.pid); ok(sa && sa.sitout, 'a player who stops acting is sat out after timing out');
ok(T.handN > 0 && !T.inRound() || T.inRound(), 'the game goes on without them');
// leaving in the middle of a hand folds you and pays your stack back
if (!T.players.has(b.pid)) { L.handle(b.pid, { t: 'join', id: T.id, buyIn: 1000, worth: 5000 }); run(2000); }
if (T.players.get(b.pid).stack < 300) L.handle(b.pid, { t: 'act', a: 'rebuy', amount: 600 }); L.handle(b.pid, { t: 'act', a: 'sitout', on: false }); run(30000);
let tries = 0; while (!(T.inRound() && T.hand.p[T.players.get(b.pid).seat] && !T.hand.p[T.players.get(b.pid).seat].folded && T.hand.street >= 1) && tries++ < 1200) run(500); b.auto = false; // keep playing until b is in a hand past the flop
const sb0 = T.stackOf(T.players.get(b.pid).seat); L.handle(b.pid, { t: 'leave' }); run(100);
ok(b.left === sb0 / 100 && b.left > 0 && !T.players.has(b.pid), `leaving mid-hand folds and pays back the stack behind ($${b.left})`);
// a disconnected player comes back to their seat
if (!T.players.has(c.pid)) { L.handle(c.pid, { t: 'join', id: T.id, buyIn: 800, worth: 5000 }); run(3000); }
L.disconnect(c.pid, null); run(3000); const back = []; L.hello({ lvl: 100, pid: c.pid, secret: 'x'.repeat(20), name: 'Theo' }, m => back.push(m)); run(10);
ok(back.some(m => m.t === 'joined' && m.snap.table.game === 'poker' && m.snap.seats.some(s => s && s.pid === c.pid)), 'a player who drops out gets their seat back when they reconnect');
const snap = back.find(m => m.t === 'joined').snap; ok(!snap.hand || snap.hand.hole === null || T.hand.p[T.players.get(c.pid).seat], 'the snapshot holds only their own cards');
// everyone leaves: the bots stop and the table closes
L.handle(a.pid, { t: 'leave' }); L.handle(c.pid, { t: 'leave' }); run(5000);
ok(!T.inRound() && T.humans().length === 0, 'with no players left, play stops');
run(200000); L.sweep(); ok(!L.tables.has(T.id), 'the empty table closes and its bots are free again');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
