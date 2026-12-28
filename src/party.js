/* =====================================================================
   A party (Dec 27): friends go in together. Danny: "make it so they can join you while you select your bingo cards… like a party system."
   Bingo is the first game that uses it; the others can later. The server's half is Party in host.js: who's in it, who leads, who may walk in.
   This is your half: opening one, joining one (an invite, a friend's name, a code or a link), the invite window, and what people say.
   ===================================================================== */
const Party = {
  going: false, want: null, inv: {},
  can() { return !!(WEB || DESKTOP || TEST || settings.server); },
  go() { this.going = true; Snd.ok(); clearTimeout(this.t); this.t = setTimeout(() => { if (!this.going) return; this.done(); toast('The casino server isn’t answering. Try again in a moment.'); }, 75000); if (Net.status !== 'online') toast('Connecting to the casino…', true); this.redraw(); },
  done() { this.going = false; clearTimeout(this.t); this.redraw(); },
  redraw() { const v = Net.view; if (v && !v.dead && v.renderCrew) v.renderCrew(); },
  // a hall on the casino's server that friends can walk into. win = open the invite window once it's there
  open(i, o = {}) {
    if (!this.can()) return toast('Playing with friends needs the online casino.'); if (this.going) return; this.win1 = !!o.win; const c = Net.online(); this.go();
    c.send({ t: 'create', game: 'bingo', pv: 1, isPublic: !!o.pub, limitIdx: i, rules: {}, worth: Stage.worth(), buyIn: 0, name: `${profile().name}’s party`, again: o.again, lead: o.lead });
  },
  join(at) { // at = a hall from an invite, the live tables, a friend's row or a code
    if (this.going) return; const no = at.tier == null ? null : cantSit('bingo', '', at.tier | 0); if (no) return toast(no.t); this.win1 = false; const c = Net.online(); this.go(); c.send(Object.assign({ t: 'join', pv: 1, worth: Stage.worth(), buyIn: 0 }, at.code ? { code: at.code } : { id: at.id }));
  },
  // ---------- the link: #party=CODE opens the casino and walks straight in ----------
  link(code) { const s = WEB ? location.origin : Net.server().replace(/^ws/, 'http').replace(/\/ws$/, ''); return `${s}/#party=${code}`; },
  look() { const m = /[#&]party=([A-Za-z0-9]{6})\b/.exec(location.hash); if (!m) return false; history.replaceState(null, '', location.pathname + location.search); this.want = m[1].toUpperCase(); return true; },
  arrive() { if (!this.want || !SLOT || MENU === 'title') return; const code = this.want; this.want = null; if (S.game && !(S.game.solo && S.game.desk)) { Net.after = () => Net.join({ code, name: 'the party' }); return toast('Leave this table and you’ll go straight to the party.', true); } Net.join({ code, name: 'the party' }); },
  share(code) {
    const url = this.link(code), text = 'Come play bingo with me at Altitude Casino'; if (navigator.share && COARSE) return navigator.share({ title: 'Altitude Casino', text, url }).catch(() => {}); this.copy(url, 'The link is copied. Send it to a friend.');
  },
  copy(s, msg) { const no = () => toast(s, true); try { navigator.clipboard.writeText(s).then(() => toast(msg, true), no); } catch (e) { no(); } },
  // ---------- the invite window ----------
  window(v) {
    const P = v.P; if (!P) return; this.v = v; const lead = v.lead(), sh = navigator.share && COARSE, st = E.stageAt(v.tier);
    openModal('Your party', [{ name: 'Party', html: () => `<div class="ptw" id="ptwin"><div class="ptw-c"><div><small>Party code</small><b>${P.code}</b></div><button class="btn-g" id="pt-link">${sh ? 'Share the link' : 'Copy the link'}</button><button class="btn-o" id="pt-code">Copy the code</button></div>
        <p class="note">The link opens the casino and brings a friend straight to your party. With the code, they go to Play, Join a table.</p><div id="pt-fr"></div>${TEST ? '<div class="row"><button class="btn-o sm" id="pt-mate">Add a pretend friend (test file only)</button></div>' : ''}
        ${lead ? `<h4>Who can join</h4><div class="hs-opt" role="radiogroup" aria-label="Who can join">${[[0, 'Friends', 'By invite, link or code'], [1, 'Everyone', 'It also shows under Join a table']].map(([k, b, t]) => `<button type="button" role="radio" data-pub="${k}" aria-checked="${P.pub === !!k}" class="${P.pub === !!k ? 'on' : ''}"><b>${b}</b><small>${t}</small></button>`).join('')}</div>
        <h4>Stage</h4><div class="ptw-s">${stageCoin(st.look)}<span><b>Stage ${st.n} · ${st.name}</b><small>Packs ${range$(st.min * 4, st.min * 13)} for a full session</small></span><button class="btn-o" data-st="-1" ${v.tier && !P.on ? '' : 'disabled'} aria-label="A lower stage">−</button><button class="btn-o" data-st="1" ${v.tier < PROG.tiers.length - 1 && !P.on ? '' : 'disabled'} aria-label="A higher stage">+</button></div><p class="note">${P.on ? 'You can change the stage between sessions.' : 'Everyone in the party needs the money for it. Paper that’s already bought is paid back.'}</p>` : `<p class="note">${esc(v.nameOf(P.leader))} leads this party: they pick the session, the stage and the pace.</p>`}</div>`,
      after: el => { el.querySelector('#pt-link').onclick = () => this.share(P.code); { const q = el.querySelector('#pt-mate'); if (q) q.onclick = () => testMate(P.code); } el.querySelector('#pt-code').onclick = () => this.copy(P.code, `Code ${P.code} copied.`);
        el.querySelectorAll('[data-pub]').forEach(b => b.onclick = () => { Snd.chip(1); v.conn.send({ t: 'pty', op: 'pub', on: b.dataset.pub === '1' }); el.querySelectorAll('[data-pub]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
        el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { Snd.chip(1); this.again = true; v.act('stage', { i: v.tier + +b.dataset.st, w: Stage.worth() }); }); this.rows(); } }]);
    Friends.ensure(); if (Friends.live()) Friends.sync();
  },
  rows() { // friends you can ask, while the window is open
    const el = $('#pt-fr'), v = this.v; if (!el || !v || v.dead || !v.P) return; const L = Friends.data().list, on = L.filter(f => Friends.pres[f.pid] && Friends.pres[f.pid].on).sort((a, b) => a.name.localeCompare(b.name)), off = L.length - on.length, here = p => v.P.who.some(q => q.pid === p), full = v.P.who.length >= v.P.max;
    el.innerHTML = `<h4>Friends online</h4>${on.map(f => { const sent = Date.now() - (this.inv[f.pid] || 0) < 25000; return `<div class="frw on" data-pid="${esc(f.pid)}"><span class="fav">${avatarHTML(f.avatar, '', f.cos)}<i class="dot"></i></span><span class="fnm"><b>${esc(f.name)} ${lvBadge(f.lvl || 1, '', f.pr)}</b><small>${here(f.pid) ? 'In your party' : frWhere(Friends.pres[f.pid])}</small></span><span class="fbt">${here(f.pid) ? '<span class="fst">Here</span>' : `<button class="btn-g sm" data-iv ${sent || full ? 'disabled' : ''}>${sent ? 'Invited' : full ? 'Full' : 'Invite'}</button>`}</span></div>`; }).join('')}
      <p class="note">${on.length ? off ? `${off} more friend${off > 1 ? 's are' : ' is'} offline. The link works for them too.` : '' : L.length ? 'None of your friends are online right now. Send them the link.' : 'Nobody on your friends list yet. Send somebody the link, and add them once they’re here.'}</p>`;
    el.querySelectorAll('[data-iv]').forEach(b => b.onclick = () => { const pid = b.closest('.frw').dataset.pid; this.inv[pid] = Date.now(); Friends.invite(pid); Snd.chip(1); this.rows(); setTimeout(() => this.rows(), 25200); });
  },
  // ---------- what somebody says shows over their picture ----------
  say(pid, text) {
    const el = plateOf(pid); if (!el) return; const r = el.getBoundingClientRect(), old = document.querySelector(`.ptsay[data-p="${CSS.escape(pid)}"]`); if (old) old.remove(); const b = h('div', 'ptsay'); b.dataset.p = pid; b.textContent = text.length > 80 ? text.slice(0, 78) + '…' : text; document.body.appendChild(b);
    const w = b.offsetWidth, hh = b.offsetHeight, up = r.top > innerHeight * .3, x = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)); b.style.left = x + 'px'; b.style.top = (up ? r.top - hh - 9 : r.bottom + 9) + 'px'; b.classList.add(up ? 'up' : 'dn'); b.style.setProperty('--tip', Math.max(12, Math.min(w - 12, r.left + r.width / 2 - x)) + 'px'); setTimeout(() => b.remove(), 4800);
  },
};
// The test build only: a pretend friend who joins the party on the page's own server, picks paper, stamps, shouts and says a word now and then
function testMate(code, o = {}) {
  const L = TEST && Net.conn && Net.conn.lobby; if (!L) return null; const n = testMate.n = (testMate.n || 0) + 1, name = ['Sam', 'Riley', 'Jordan', 'Casey', 'Maya', 'Leo', 'Nora'][(n - 1) % 7], pid = 'ptestmate' + n + rhex(4), M = { pid, name, on: true, tot: 0 }, act = (a, x) => { if (M.on) L.handle(pid, Object.assign({ t: 'act', a }, x)); }, lvl = 40 + n * 5;
  const pay = m => { const P = m.p, me = P.who.find(q => q.pid === pid), T = L.tables.get(L.where.get(pid)); if (!T || !me || m.mine.ready || me.in || P.soon != null || M.wait) return; M.wait = true; setTimeout(() => { M.wait = false; const R = T.g && T.inRound() ? T : null, s = R ? T.sess : T.pick, packs = M.packs = Bingo.cleanPacks(s, M.packs || { [['blue', 'red', 'green'][n % 3]]: 1 + n % 2 }), x = Bingo.cleanX(s, n % 2 ? { lb: 1 } : {}), min = T.T.min; if (o.lazy) return act('pick', { packs, x }); const late = R && Bingo.lateCost(s, packs, x, T.g.plan, T.g.k, min); if (R && !late) return; act('paper', { sess: s, packs, x, late: !!R, paid: R ? late.cost : m2(Bingo.costOf(s, packs, min) + Bingo.xCost(x, min)), nonce: rhex(6) }); }, 900 + Math.random() * 2200); };
  L.hello({ pid, secret: rhex(12), name, avatar: avatarOf((n * 7) % AVATARS.length), lvl, cos: E.cosForLevel(lvl), xv: 2 }, m => { if (!M.on) return; if (m.t === 'party' || m.t === 'joined') pay(m.t === 'party' ? m : { p: m.snap.party, mine: m.snap.mine });
    if (m.t === 'ev') { const b = m.b, w = m.evs.find(e => e.t === 'bingo'), me = w && w.wins.some(x => x.id === pid); if (me) setTimeout(() => act('shout'), 1600); setTimeout(() => act('next', { b }), (me ? 4200 : w ? 3000 : 500) + Math.random() * 900); if (w && Math.random() < .15) setTimeout(() => L.handle(pid, { t: 'chat', text: BG_SAY[me ? 'won' : 'other'][Math.floor(Math.random() * 5)] }), 2600); } });
  L.handle(pid, { t: 'join', code, pv: 1, worth: 1e12, buyIn: 0 }); return Object.assign(M, { leave() { L.handle(pid, { t: 'leave' }); }, drop() { M.on = false; L.disconnect(pid); }, act });
}
addEventListener('hashchange', () => { if (Party.look()) Party.arrive(); }); // the link also works pasted into a tab that already has the casino open
