// Multiplayer referee stress test: virtual clock, 5 simulated players per table, random disconnects and leaves.
// Checks: chips are conserved exactly, no player ever sees a hidden card, timers always fire, tables never stall.
const E = require('../src/engine.js'), H = require('../src/host.js'); E.PROG.closed.length = 0; // closed games stay tested
let now = 0; const q = []; let tid = 0;
const clock = { now: () => now, set: (fn, ms) => { const id = ++tid; q.push({ at: now + ms, fn, id }); return id; }, clear: id => { const i = q.findIndex(x => x.id === id); if (i >= 0) q.splice(i, 1); } };
function runUntilIdle(limit = 1e9) { let n = 0; while (q.length && n++ < 100000) { q.sort((a, b) => a.at - b.at); const x = q.shift(); if (x.at > limit) { q.unshift(x); break; } now = Math.max(now, x.at); x.fn(); } }
const rnd = n => Math.floor(Math.random() * n);
function sim(game, rounds, rules) {
  const L = new H.Lobby(clock, {}); const bots = [];
  let peeks = 0, events = 0, house = 0;
  for (let i = 0; i < 6; i++) {
    const b = { pid: 'bot' + i + 'xxxxxxxx', wallet: 1000000, at: false, snap: null, chips: 0, online: true, ins: 0 };
    b.send = m => {
      if (m.t === 'ev') { events += m.evs.length; for (const e of m.evs) {
        if (e.t === 'card' && e.card !== null) {
          if (game === 'bj' && e.spot === -1 && e.down) peeks++;
          if ((game === 'uth' || game === 'tcp' || game === 'djw' || game === 'hcf' || game === 'pgp') && (e.to === 'dealer' || (e.to === 'seat' && b.seats && b.seats[e.seat] !== b.pid))) peeks++;
        }
        if (e.t === 'end') house -= Object.values(e.nets).reduce((a, c) => a + c, 0) / 1;  // counted once per bot; divided below
        if (e.t === 'phase') b.phase = e;
        if (e.t === 'seat') { b.seats = b.seats || []; b.seats[e.seat] = e.pid; }
      } }
      if (m.t === 'joined') { b.at = true; b.seats = m.snap.seats.slice(); b.phase = { phase: m.snap.phase, turn: m.snap.turn }; }
      if (m.t === 'left') { b.wallet += m.chips; b.at = false; }
      if (m.t === 'welcome') { if (m.refund) b.wallet += m.refund; b.at = !!m.at; }
    };
    L.hello({ lvl: 100, pid: b.pid, secret: 'secret-secret-secret-' + i, name: 'Bot ' + i }, b.send); bots.push(b);
  }
  L.handle(bots[0].pid, { t: 'create', game, isPublic: true, limitIdx: 0, buyIn: 2000, rules }); bots[0].wallet -= 2000;
  const table = [...L.tables.values()][0];
  let playersNet = 0; const bc = table.broadcast.bind(table);
  let sidesSettled = 0, crapsHouse = 0, forfeits = 0, rolls = 0;
  table.broadcast = evs => { for (const e of evs) if (e.t === 'side') sidesSettled++; for (const e of evs) if (e.t === 'end') playersNet += Object.values(e.nets).reduce((a, c) => a + c, 0);
    if (game === 'craps') for (const e of evs) { if (e.t === 'roll') rolls++; if (e.t === 'settle') crapsHouse += e.result === 'lose' ? e.stake : e.result === 'win' ? -(e.stays ? e.ret : e.ret - e.stake) : 0; }
    bc(evs); };
  if (game === 'craps') { const g = table.g, ol = g.leave.bind(g); g.leave = pid => { const before = g.onTable(pid), back = ol(pid); forfeits += before - back; return back; }; }
  const layoutTotal = () => game === 'craps' ? Object.keys(table.g.lay).reduce((a, pid) => a + table.g.onTable(pid), 0) : 0;
  const total0 = 6 * 1000000;
  let r = 0, stall = 0;
  while (table.rounds < rounds) {
    stall++; if (stall > rounds * 400) { console.log('STALL', table.phase, JSON.stringify([...table.players.values()].map(p => [p.pid.slice(0, 4), p.chips, p.connected, p.leaving])), 'seats', JSON.stringify(table.seats.map(x => x && x.slice(0, 4))), 'bets', JSON.stringify(table.bets), 'wallets', bots.map(x => x.wallet), 'rounds', table.rounds); throw new Error('table stalled in phase ' + table.phase); }
    const b = bots[rnd(bots.length)];
    const roll = Math.random(); var lastAct = { roll: roll.toFixed(3), online: b.online, at: b.at, phase: table.phase };
    if (!b.online) { if (roll < 0.3) { b.online = true; L.hello({ lvl: 100, pid: b.pid, secret: 'secret-secret-secret-' + bots.indexOf(b), name: 'x' }, b.send); } }
    else if (!b.at) { if (roll < 0.5 && b.wallet >= 500) { b.wallet -= 500; L.handle(b.pid, { t: 'join', id: table.id, buyIn: 500 }); if (!b.at) b.wallet += 500; } }
    else if (roll < 0.004) { b.online = false; L.disconnect(b.pid, b.send); }
    else if (roll < 0.008) L.handle(b.pid, { t: 'leave' });
    else if (roll < 0.02) { if (table.players.has(b.pid) && b.wallet >= 200) { L.handle(b.pid, { t: 'act', a: 'rebuy', amount: 200 }); b.wallet -= 200; } }
    else if (roll < 0.03) { const s = rnd(5); L.handle(b.pid, { t: 'act', a: 'sit', seat: s }); }
    else {
      const ph = table.phase;
      if (ph === 'idle' || ph === 'betting') {
        const mine = table.seats.map((p, i) => p === b.pid ? i : -1).filter(i => i >= 0);
        if (mine.length && Math.random() < 0.5) {
          if (game === 'bac') { const ks = table.g.keys(), k = ks[rnd(ks.length)]; L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], key: Math.random() < 0.5 ? (Math.random() < 0.5 ? 'player' : 'banker') : k, amount: [5, 25, 25, 100][rnd(4)] }); if (Math.random() < 0.1) L.handle(b.pid, { t: 'act', a: 'unbet', seat: mine[0], key: k }); }
          else if (game === 'pgp') L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], kind: ['ante', 'ante', 'ace', 'fort'][rnd(4)], amount: [5, 10, 25][rnd(3)] });
          else if (game === 'smt') L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], kind: ['ante', 'ante', 'mtn'][rnd(3)], amount: [5, 10, 25][rnd(3)] });
          else if (game === 'hcf') L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], kind: ['ante', 'ante', 'flush', 'sf'][rnd(4)], amount: [5, 10, 25][rnd(3)] });
          else if (game === 'djw') L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], kind: ['ante', 'ante', 'trips', 'bad'][rnd(4)], amount: [5, 10, 25][rnd(3)] });
          else if (game === 'tcp') L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], kind: ['ante', 'ante', 'pp', 'six'][rnd(4)], amount: [5, 10, 25][rnd(3)] });
          else if (game === 'craps') {
            const pts = E.CRAPS_POINTS[table.rules.variant], n = pts[rnd(pts.length)], ks = ['pass', 'dpass', 'come', 'dcome', 'po', 'dpo', 'cx' + n, 'dx' + n, 'p' + n, 'field', 'big6', 'h8', 'any7', 'r11', 'fire', 'small', 'all'];
            const k = ks[rnd(ks.length)]; L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], key: k, amount: [5, 10, 25][rnd(3)] });
            if (Math.random() < 0.08) L.handle(b.pid, { t: 'act', a: 'take', key: ['p' + n, 'po', 'dpass', 'cx' + n, 'h8', 'pass'][rnd(6)] });
            if (Math.random() < 0.05) L.handle(b.pid, { t: 'act', a: 'unbet', seat: mine[0], key: k });
          }
          else if (game === 'rou') { const ks = ['n:' + rnd(38), 's:5-8', 'c:11', 'red', 'black', 'doz:' + (1 + rnd(3)), 'col:2', 'top', 'st:7', 'l:4']; const k = ks[rnd(ks.length)]; L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], key: k, amount: E.ROU.outside(k) ? 25 : [5, 10, 25][rnd(3)] }); if (Math.random() < 0.1) L.handle(b.pid, { t: 'act', a: 'unbet', seat: mine[0], key: k }); }
          else if (game === 'bj' && table.bets[mine[0]] && Math.random() < 0.4) { const ks = E.BJ_VARIANTS[table.rules.variant].sides; if (ks.length) L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], amount: [1, 5, 10][rnd(3)], kind: ks[rnd(ks.length)] }); }
          else L.handle(b.pid, { t: 'act', a: 'bet', seat: mine[0], amount: [5, 25, 25, 100][rnd(4)], kind: game === 'uth' && Math.random() < 0.2 ? 'trips' : game === 'bj' ? 'main' : 'ante' });
        }
        else if (Math.random() < 0.3) L.handle(b.pid, { t: 'act', a: 'deal' });
        else if (Math.random() < 0.05) runUntilIdle(now + 31000); // let the wait-for-ready timer fire
      } else if (ph === 'insurance') { L.handle(b.pid, { t: 'act', a: 'ins', take: Math.random() < 0.3 }); if (Math.random() < 0.2) runUntilIdle(now + 30000); }
      else if (ph === 'turn') {
        const ti = table.turnInfo();
        if (ti && ti.pid === b.pid) { const acts = Object.keys(ti.acts).filter(k => ti.acts[k]); L.handle(b.pid, { t: 'act', a: 'play', act: acts[rnd(acts.length)] }); }
        else if (Math.random() < 0.05) runUntilIdle(now + 25000); // timeouts
      } else runUntilIdle(now + 1000);
    }
    // conservation: wallets + chips at table + chips in pending refunds + house = constant
    const atTable = [...table.players.values()].reduce((a, p) => a + p.chips, 0);
    if (!table.inRound()) {
      const refunds = [...L.refunds.values()].reduce((a, c) => a + c, 0);
      const lhs = bots.reduce((a, x) => a + x.wallet, 0) + atTable + refunds + layoutTotal() + (game === 'craps' ? crapsHouse + forfeits : 0), rhs = game === 'craps' ? total0 : total0 + playersNet;
      if (Math.abs(lhs - rhs) > 0.01) { console.log('VIOLATION', game, 'after', JSON.stringify(lastAct), 'diff', lhs - rhs, 'bot', b.pid, 'online', b.online, 'at', b.at); process.exit(1); }
    }
    const inRoundStake = table.inRound() ? (game === 'bj' ? (table.g.spots || []).reduce((a, sp) => a + (sp ? sp.hands.reduce((x, h) => x + (h.result ? 0 : h.bet), 0) + 0 : 0), 0) : 0) : 0;
    void inRoundStake;
  }
  // everyone leaves; let timers run so in-round leavers finish
  for (const b of bots) { if (!b.online) { b.online = true; L.hello({ lvl: 100, pid: b.pid, secret: 'secret-secret-secret-' + bots.indexOf(b), name: 'x' }, b.send); } L.handle(b.pid, { t: 'leave' }); }
  for (let k = 0; k < 50 && table.players.size; k++) { runUntilIdle(now + 60000); for (const b of bots) if (table.players.has(b.pid) && b.wallet >= 200) { const ti = table.turnInfo(); if (table.phase === 'betting') L.handle(b.pid, { t: 'act', a: 'deal' }); } }
  const wallets = bots.reduce((a, b) => a + b.wallet, 0);
  // house result straight from the engine ledger
  const g = table.g; let houseWin = 0; void g;
  return { game, sidesSettled, variant: table.rules.variant, rounds: table.rounds, players_left: table.players.size, wallets, total0, events, peeks, playersNet: game === 'craps' ? -(crapsHouse + forfeits) : playersNet, layoutLeft: layoutTotal(), rolls, forfeits };
}
for (const [game, rules] of [['bj', {}], ['bj', { variant: 'free' }], ['bj', { variant: 'match' }], ['bj', { variant: 'dx' }], ['bj', { variant: 'ddm' }], ['uth'], ['rou'], ['bac', { variant: 'pb' }], ['bac', { variant: 'ez' }], ['tcp', { variant: 'six' }], ['djw', { trips: 'B' }], ['hcf', {}], ['pgp', {}], ['smt', {}], ['craps', { variant: 'std' }], ['craps', { variant: 'crapless', odds: 10 }]]) {
  const R = sim(game, 3000, rules); if (rules && rules.variant) R.game += ' ' + rules.variant;
  const lost = R.total0 - R.wallets;
  const drift = Math.abs(-lost - R.playersNet);
  console.log(`${game}${R.variant ? ' ' + R.variant : ''}: ${R.rounds} rounds${R.sidesSettled ? ', ' + R.sidesSettled + ' side bets settled' : ''}, ${R.events} events delivered, hidden cards leaked: ${R.peeks}, everyone left: ${R.players_left === 0}, players' net ${(-lost).toFixed(2)} vs engine ledger ${R.playersNet.toFixed(2)} (drift ${drift.toFixed(2)})`);
  if (drift > 0.01) throw new Error('chips not conserved');
  if (R.peeks) throw new Error('hidden card leaked');
  if (R.players_left) throw new Error('players stuck at table');
  if (R.layoutLeft) throw new Error('chips left on the craps layout after everyone left: ' + R.layoutLeft);
  if (R.game.startsWith('craps')) console.log(`   ${R.rolls} rolls, $${R.forfeits.toFixed(2)} in contract bets forfeited by players who walked away`);
}
