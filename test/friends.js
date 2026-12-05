// Friends on the server: codes, requests, mutual-only presence, invites with a table's code, removing.
// node test/friends.js
const Host = require('../src/host.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const clock = { t: 0, now() { return this.t; }, set: (fn, ms) => setTimeout(fn, 0), clear: id => clearTimeout(id) };
const L = new Host.Lobby(clock, {});
const box = {}, mk = (pid, name) => { box[pid] = []; L.hello({ pid, secret: 's'.repeat(20) + pid, name, avatar: { i: 1, c: 1 }, lvl: 20 }, m => box[pid].push(m)); return pid; };
const last = (pid, op) => box[pid].filter(m => m.t === 'fr' && (!op || m.op === op)).pop();
const A = mk('pAAAAAAAAAA1', 'Danny'), B = mk('pBBBBBBBBBB2', 'Sam'), C = mk('pCCCCCCCCCC3', 'Stranger');

const code = Host.friendCode(B);
ok(/^[2-9A-HJ-NP-Z]{8}$/.test(code) && code === Host.friendCode(B) && code !== Host.friendCode(A), `friend codes are 8 characters and stable (${code})`);

L.handle(A, { t: 'fr', op: 'sync', ids: [] }); L.handle(B, { t: 'fr', op: 'sync', ids: [] });
L.handle(A, { t: 'fr', op: 'add', code: 'ZZZZZZZZ' }); ok(last(A, 'err') && /online/.test(last(A, 'err').msg), 'an unknown code is refused');
L.handle(A, { t: 'fr', op: 'add', code: Host.friendCode(A) }); ok(/own/.test(last(A, 'err').msg), 'your own code is refused');
L.handle(A, { t: 'fr', op: 'add', code: code.slice(0, 4) + '-' + code.slice(4).toLowerCase() });
ok(last(A, 'sent') && last(A, 'sent').to.name === 'Sam', 'a request by code (dash and lower case are fine)');
ok(last(B, 'req') && last(B, 'req').from.pid === A && last(B, 'req').from.code === Host.friendCode(A), 'the other player gets the request');

L.handle(C, { t: 'fr', op: 'accept', pid: A }); ok(/expired/.test(last(C, 'err').msg), 'nobody can accept a request that was not sent to them');
L.handle(B, { t: 'fr', op: 'accept', pid: A });
ok(last(A, 'added') && last(A, 'added').f.pid === B && last(B, 'added') && last(B, 'added').f.pid === A, 'accepting adds both sides');
// both games now keep the friend in their lists and sync them
L.handle(A, { t: 'fr', op: 'sync', ids: [B] }); L.handle(B, { t: 'fr', op: 'sync', ids: [A] });
const pa = last(A, 'pres'); ok(pa && pa.list.length === 1 && pa.list[0].on && pa.list[0].name === 'Sam', 'friends see each other online');

// a one-sided list sees nothing
L.handle(C, { t: 'fr', op: 'sync', ids: [A] }); ok(last(C, 'pres').list[0].on === false && !last(C, 'pres').list[0].name, 'someone not on your list can’t see you');

// sitting at a private table: friends see it with its join code
L.handle(B, { t: 'create', game: 'bj', name: 'Sam’s table', isPublic: false, limitIdx: 0, rules: {}, buyIn: 0 });
const pres = last(A, 'pres').list[0]; ok(pres.on && pres.at && pres.at.game === 'bj' && pres.at.code && pres.at.code.length === 6, 'a friend at a private table shows its code to friends');
ok(!last(C, 'pres') || last(C, 'pres').list.every(x => !x.at), 'strangers never get a table code');
L.handle(A, { t: 'join', code: pres.at.code, buyIn: 0 }); ok(box[A].some(m => m.t === 'joined'), 'joining a friend’s private table with that code works');

// invites
L.handle(A, { t: 'fr', op: 'invite', pid: C }); ok(/online/.test(last(A, 'err').msg), 'you can only invite friends');
L.handle(B, { t: 'fr', op: 'invite', pid: A }); ok(last(A, 'invite') && last(A, 'invite').table.code === pres.at.code, 'an invite carries the table and its code');
const n = box[A].filter(m => m.op === 'invite').length; L.handle(B, { t: 'fr', op: 'invite', pid: A }); ok(box[A].filter(m => m.op === 'invite').length === n, 'invites can’t be spammed (5 seconds apart)');

// going offline
L.disconnect(B); ok(last(A, 'pres').list[0].on === false, 'friends see you go offline');
mk(B, 'Sam'); L.handle(B, { t: 'fr', op: 'sync', ids: [A] }); ok(last(A, 'pres').list[0].on === true, '…and come back');

// removing a friend removes both sides
L.handle(A, { t: 'fr', op: 'remove', pid: B }); ok(last(B, 'removed') && last(B, 'removed').pid === A, 'removing tells the other side');
ok(!L.mutual(A, B), 'no longer friends');

// a request both ways accepts at once
L.handle(A, { t: 'fr', op: 'add', pid: C }); L.handle(C, { t: 'fr', op: 'add', pid: A });
ok(last(C, 'added') && last(A, 'added').f.pid === C, 'asking someone who already asked you makes you friends');

console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
