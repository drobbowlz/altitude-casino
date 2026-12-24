// Multiplayer readiness and mid-hand rebuys, on a virtual clock:
// nothing is dealt until every seated player is Ready (or sits out); late players sit out and get their bets back;
// chips bought during your turn unlock the moves they pay for.   node test/ready.js
require('../src/engine.js').PROG.closed.length = 0; // closed games stay tested
const H = require('../src/host.js');
let now = 0, tid = 0; const q = [];
const clock = { now: () => now, set: (fn, ms) => { const id = ++tid; q.push({ at: now + ms, fn, id }); return id; }, clear: id => { const i = q.findIndex(x => x.id === id); if (i >= 0) q.splice(i, 1); } };
const run = until => { for (;;) { q.sort((a, b) => a.at - b.at); if (!q.length || q[0].at > until) break; const x = q.shift(); now = x.at; x.fn(); } now = until; };
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

function table(game, rules) {
  const L = new H.Lobby(clock, {}), inbox = {};
  const who = ['aaaaaaaa1', 'bbbbbbbb2', 'cccccccc3'].map(pid => { inbox[pid] = []; L.hello({ lvl: 100, pid, secret: 'secret-secret-secret-' + pid, name: pid.slice(0, 1) }, m => inbox[pid].push(m)); return pid; });
  L.handle(who[0], { t: 'create', game, limitIdx: 0, rules: rules || {}, buyIn: 1000 });
  const t = [...L.tables.values()][0];
  for (const pid of who.slice(1)) L.handle(pid, { t: 'join', code: t.code, buyIn: 1000 });
  if (t.players.size !== 3) throw new Error('players did not join');
  const seat = pid => t.seats.indexOf(pid), act = (pid, m) => L.handle(pid, Object.assign({ t: 'act' }, m));
  return { L, t, who, seat, act, inbox };
}

{ // roulette: everyone must say ready
  const { t, who: [a, b, c], seat, act } = table('rou');
  act(a, { a: 'bet', seat: seat(a), key: 'red', amount: 25 }); act(a, { a: 'deal' });
  ok(t.rounds === 0 && t.phase === 'betting', 'one player Ready: the wheel waits for the others');
  ok(t.deadline > now, `the others get a countdown (${(t.deadline - now) / 1000}s)`);
  act(b, { a: 'bet', seat: seat(b), key: 'black', amount: 25 }); act(b, { a: 'deal' });
  ok(t.rounds === 0, 'two of three Ready: still waiting');
  act(c, { a: 'deal' });
  ok(t.rounds === 1, 'the third player sits out (Ready with no bets): the spin starts');
  run(now + 20000);
  act(a, { a: 'bet', seat: seat(a), key: 'red', amount: 25 }); act(a, { a: 'deal' });
  act(b, { a: 'bet', seat: seat(b), key: 'black', amount: 25 }); act(b, { a: 'deal' });
  act(b, { a: 'bet', seat: seat(b), key: 'odd', amount: 25 });
  ok(!t.ready.has(b), 'changing your bets after Ready un-readies you');
  const chipsB = t.players.get(b).chips;
  run(now + 31000);
  ok(t.rounds === 2, 'the countdown runs out: the hand is dealt for the players who were ready');
  ok(t.lastBets[seat(b)] === null && t.players.get(b).chips === chipsB, 'the player who wasn’t ready sat out and kept every chip');
}
{ // a disconnected player doesn't hold the table up
  const { L, t, who: [a, b, c], seat, act } = table('bac');
  act(a, { a: 'bet', seat: seat(a), key: 'banker', amount: 25 }); act(a, { a: 'deal' }); act(c, { a: 'deal' });
  ok(t.rounds === 0, 'baccarat waits for the last player');
  L.disconnect(b);
  ok(t.rounds === 1, 'that player drops out: the hand starts without them');
}
{ // craps: the shooter's Roll and everyone else's Ready
  const { t, who: [a, b, c], seat, act } = table('craps');
  const sh = t.seats[t.shooterSeat()], others = [a, b, c].filter(x => x !== sh);
  act(others[0], { a: 'bet', seat: seat(others[0]), key: 'pass', amount: 10 }); act(others[0], { a: 'deal' });
  ok(t.rounds === 0 && !t.timer, 'a player ready before the shooter: no roll and no countdown yet');
  act(sh, { a: 'bet', seat: seat(sh), key: 'pass', amount: 10 }); act(sh, { a: 'deal' });
  ok(t.rounds === 0 && t.timer, 'the shooter rolls: the dice wait for the last player, with a countdown');
  act(others[1], { a: 'deal' });
  ok(t.rounds === 1, 'everyone ready: the dice roll');
}
{ // blackjack: chips bought mid-turn can be used for a double
  const { t, who: [a, b, c], seat, act, inbox } = table('bj');
  act(a, { a: 'bet', seat: seat(a), amount: 500 }); act(a, { a: 'deal' }); act(b, { a: 'deal' }); act(c, { a: 'deal' });
  act(a, { a: 'rebuy', amount: 0.01 }); // nothing
  const p = t.players.get(a); t.g.banks[a] = 0; p.chips = 0; // all-in: no chips left to double with
  let tries = 0;
  while (t.phase === 'turn' && tries++ < 40) {
    const ti = t.turnInfo(); if (!ti || ti.pid !== a) break;
    const before = inbox[a].length;
    act(a, { a: 'rebuy', amount: 600 });
    const ev = inbox[a].slice(before).flatMap(m => m.evs || []).find(e => e.t === 'phase' && e.refresh);
    ok(ev && ev.turn && ev.turn.pid === a, 'buying chips on your turn re-sends the moves you can make');
    const two = t.g.spots[ti.seat].hands[ti.hand].cards.length === 2;
    ok(!two || ev.turn.acts.double, `with the new chips, Double is allowed (${JSON.stringify(ev.turn.acts)})`);
    break;
  }
}
{ // giving chips: between hands and during a hand, with nothing created or lost
  const { t, who: [a, b, c], seat, act, inbox } = table('bj');
  const chips = q => t.players.get(q).chips, tot = () => [...t.players.values()].reduce((x, p) => x + p.chips, 0), t0 = tot();
  act(a, { a: 'gift', to: b, amount: 250 }); ok(chips(a) === 750 && chips(b) === 1250, 'between hands: Danny gives Maya $250');
  act(a, { a: 'bet', seat: seat(a), amount: 700 });
  act(a, { a: 'gift', to: c, amount: 100 }); ok(chips(a) === 750 && chips(c) === 1000, 'he can’t give away chips he has on a bet');
  act(a, { a: 'gift', to: a, amount: 10 }); act(a, { a: 'gift', to: 'nobody', amount: 10 }); ok(chips(a) === 750, 'no gifts to yourself or to someone not at the table');
  act(b, { a: 'bet', seat: seat(b), amount: 100 }); act(a, { a: 'deal' }); act(b, { a: 'deal' }); act(c, { a: 'deal' });
  ok(t.inRound(), 'a hand starts');
  const bankB = t.g.banks[b]; act(b, { a: 'gift', to: c, amount: 300 });
  ok(t.g.banks[b] === bankB - 300 && chips(c) === 1300, 'during the hand, Maya spots Theo $300 from her spare chips');
  let n = 0; while (t.inRound() && n++ < 200) { const ti = t.turnInfo(); if (ti) act(ti.pid, { a: 'play', act: 'stand' }); else run(now + 30000); }
  const end = inbox[a].flatMap(m => m.evs || []).filter(e => e.t === 'end').pop(), net = end ? Object.values(end.nets).reduce((x, y) => x + y, 0) : NaN;
  ok(Math.abs(tot() - (t0 + net)) < 0.01, `after the hand, all chips are accounted for (${tot()} = ${t0} ${net >= 0 ? '+' : ''}${net} from the hand)`);
}
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
