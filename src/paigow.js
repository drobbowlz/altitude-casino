/* =====================================================================
   Pai Gow Poker, face up (2.6), and the small shared base (OneBetView) for tables with one main bet and side bets beside it.
   The dealer's seven cards are set and shown first. On your turn your cards open in a tray: five behind, two in front. Tap a card to move it
   to the front; the tray says whether each hand beats the dealer's before you set it. Rules: engine.js (pgHouse, pgCompare, PGPTable).
   ===================================================================== */
class OneBetView extends DJView { // this.C = {game, main: name of the main bet, sides: [[key, label on the felt, name]], pt1, pt2, title, rule}
  constructor(conn, snap, C) { super(conn, snap); this.C = C; this.game = C.game; this.SK = C.sides.map(s => s[0]); const L = this.LAY.L, P = this.LAY.P; L.gap = 82; P.gap = 56; }
  get st() { return stats[this.game]; }
  zero() { return Object.assign({ pid: this.me, ante: 0 }, Object.fromEntries(this.SK.map(k => [k, 0]))); }
  betLines() { const i = this.seats.indexOf(this.me); if (i < 0) return []; const b = (this.inRound() ? this.us[i] : null) || this.bets[i] || {}; return [[this.C.main, b.ante || 0], ...this.C.sides.map(([k, , n]) => [n, b[k] || 0, 'side'])]; }
  build() {
    const G = this.game; document.title = (this.solo ? GNAME[G] : this.t.name) + ' · Altitude Casino'; this.clothHost = h('div', 'layer'); this.clothHost.style.pointerEvents = 'none'; S.el.append(this.clothHost, this.furniture(true));
    this.spotLayer = h('div', 'layer'); this.cardLayer = h('div', 'layer'); this.cardLayer.style.pointerEvents = 'none'; S.el.append(this.spotLayer, this.cardLayer); this.kinds = [...this.SK, 'ante']; const label = Object.fromEntries(this.C.sides.map(s => [s[0], s[1]])); label.ante = this.C.spot || 'BET'; this.cl = [];
    for (let i = 0; i < Host.SEATS; i++) {
      const c = { el: {}, st: {}, pay: {}, badge: h('div', 'badge'), lbl: h('div', 'lbl') };
      for (const k of this.kinds) { const el = h('div', 'spot ub tb tb-' + (k === 'ante' ? 'ante' : k === this.SK[0] ? 'pp' : 'six'), `<span>${label[k]}</span>`); el.addEventListener('click', () => this.clickBet(i, k)); el.addEventListener('contextmenu', e => { e.preventDefault(); this.rightSeat(i); }); c.el[k] = el; c.st[k] = h('div', 'stack'); c.pay[k] = h('div', 'stack'); this.spotLayer.append(el, c.st[k], c.pay[k]); }
      this.cardLayer.append(c.badge, c.lbl); this.cl.push(c);
    }
    this.makeSeats(this.spotLayer); this.spotEls = this.cl.map(c => c.el.ante); this.dLbl = h('div', 'lbl dl'); this.cardLayer.appendChild(this.dLbl); this.extraBuild(); S.fx = h('div', 'fx'); S.el.append(this.sayEl, S.fx, this.hud(this.solo ? GNAME[G] : this.t.name), this.panel());
  }
  extraBuild() {}
  geo(i) { const L = this.L(), k = this.seatK(L), y = L.seats[i][1], x = this.seatX(L, L.seats[i][0], k), up = this.fanUp(), g = { x, y, k, up, ante: [x, y + 6 * k], cards: y - (up ? 176 : 172) * k, plate: [x, y + 76 * k] }, two = this.SK.length > 1; this.SK.forEach((q, j) => { g[q] = [x + (two ? (j ? 31 : -31) : 0) * k, y - 70 * k]; }); return g; }
  tables() { // the printed pay table, same frame as the other card tables
    const P = S.orient === 'P', fs = P ? 13.5 : 15, tx = (x, y, t, a = '', o = 'rgba(255,248,225,.88)', b = 400, z = fs) => `<text x="${x}" y="${y}" ${a} font-family="Barlow Condensed,sans-serif" font-weight="${b}" font-size="${z}" fill="${o}">${t}</text>`;
    return ([cx, cy, w, hh], title, rows, z = fs) => { const y0 = cy - hh / 2, x0 = cx - w / 2, lh = (hh - 56) / (rows.length - 1 || 1); return `<rect x="${x0}" y="${y0}" width="${w}" height="${hh}" rx="14" fill="none" stroke="${GOLD}" stroke-opacity=".75" stroke-width="1.2"/><rect x="${x0 + 4}" y="${y0 + 4}" width="${w - 8}" height="${hh - 8}" rx="11" fill="none" stroke="${GOLD}" stroke-opacity=".3" stroke-width=".8"/><text x="${cx}" y="${y0 + 24}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${fs + 1}" letter-spacing="1.5" fill="${GOLD}">${title}</text>${rows.map((r, i) => tx(x0 + 13, y0 + 46 + i * lh, r[0], '', undefined, 400, z) + tx(x0 + w - 13, y0 + 46 + i * lh, r[1], 'text-anchor="end"', GOLD, 700, z)).join('')}`; };
  }
  seatLayout() { // betting spots, name plates and labels
    const P = S.orient === 'P', L = this.L(), n = this.SK.length;
    this.cl.forEach((c, i) => { const g = this.geo(i), dy = P && i % 2 ? 22 : 0, y0 = g.y;
      for (const k of this.kinds) { const sd = k !== 'ante', [x, y] = g[k], d = (sd ? 54 : 70) * g.k; Object.assign(c.el[k].style, { left: x + 'px', top: y + 'px', width: d + 'px', height: d + 'px', margin: `${-d / 2}px 0 0 ${-d / 2}px`, fontSize: Math.round((sd ? 9 : 12) * g.k + 1) + 'px' }); pos(c.st[k], x, y); pos(c.pay[k], x + (sd && n > 1 && k === this.SK[0] ? -1 : 1) * (g.up ? 16 : 42) * g.k, y - (g.up ? 24 * g.k : 4)); c.st[k].style.transform = c.pay[k].style.transform = `scale(${(sd ? .76 : .84) * g.k})`; }
      pos(this.plates[i], g.plate[0], g.plate[1] + dy); pos(this.bubbles[i], g.x, g.cards - 60 * g.k); pos(c.badge, g.x, g.cards + 30 * g.k); pos(c.lbl, g.x, y0 - 107 * g.k); c.lbl.style.transform = 'translate(-50%,-50%)'; c.lbl.style.zIndex = 40; const u = this.us[i]; if (u) u.hole.forEach((el, k) => { if (el) this.placeCard(el, 'seat', k, i); }); });
    this.dealer.forEach((el, i) => el && this.placeCard(el, 'dealer', i)); this.placeSpot(); return L;
  }
  // ---------- bets ----------
  betCost(b) { return !b ? 0 : this.SK.reduce((t, k) => t + (b[k] || 0), b.ante || 0); }
  renderBets() { for (let i = 0; i < Host.SEATS; i++) { const c = this.cl[i], u = this.us[i], b = u || this.bets[i] || {}, cm = u ? (u.comp || {}) : this.seats[i] === this.me ? this.comp : (this.looks[this.seats[i]] || {}); for (const k of this.kinds) renderStack(c.st[k], (u && u.gone && u.gone[k]) ? 0 : b[k] || 0, cm[k]); } }
  clickBet(i, k) {
    if (!this.seats[i]) { this.act('sit', { seat: i }); Snd.chip(1); return; } if (this.seats[i] !== this.me || !this.canBet()) return;
    const v = this.sel, b = Object.assign(this.zero(), this.bets[i]); if (v > this.avail() + 1e-9) { if (this.avail() < .5) { openBuyChips(this); return; } toast('Not enough chips. Pick a smaller chip or buy more.'); return; }
    const cap = k === 'ante' ? this.r.max : E.sideRef(this.r); if (b[k] + v > cap + 1e-9) { toast(`The limit there is ${money(cap)}.`); return; } if (k !== 'ante' && !b.ante) { toast('Place your main bet first.'); return; }
    if (!this.takeDenom(v, k)) return; b[k] = m2(b[k] + v); this.bets[i] = b; this.updBank(); flyStack(v, this.rackPt(), S.pt(this.cl[i].el[k]), 280).then(() => this.renderBets()); this.act('bet', { seat: i, amount: v, kind: k }); this.controls();
  }
  unitCost() { return 1; }
  reserveOf() { return 0; }
  addMain(i, amt) { const a = this.takeAmount(amt, 'ante'); if (!a) return; const b = Object.assign(this.zero(), this.bets[i]); b.ante = m2(b.ante + amt); this.bets[i] = b; this.act('bet', { seat: i, amount: amt, kind: 'ante' }); flyStack(amt, this.rackPt(), S.pt(this.cl[i].el.ante), 280, a).then(() => this.renderBets()); }
  betControls(hint) { // between hands
    const seat = this.mySeat(), b = this.bets[seat], tot = this.betCost(b), last = this.last, lastTot = last ? this.betCost(last) : 0;
    this.setActs([{ k: 'clear', label: 'Clear', cls: 'a-clear', off: !tot, key: 'C' }, { k: 'rebet', label: 'Rebet', cls: 'a-clear', off: !lastTot || !!tot, key: 'B', sub: lastTot ? money(lastTot) : '' }, ...this.quickActs(tot, lastTot), { k: 'deal', label: this.solo ? 'Deal' : 'Ready', cls: 'a-deal', off: !tot && !lastTot, key: 'Space' }]);
    const cd = this.phase === 'betting' && this.deadline ? ` · dealing in <span id="cd">${this.secsLeft()}</span>s` : ''; this.infoEl.innerHTML = seat < 0 ? '<b>Take a seat</b>Click a seat to sit down' : tot ? `<b>${this.C.main} ${money(b.ante)}${this.C.sides.map(([k, , n]) => b[k] ? ` + ${n} ${money(b[k])}` : '').join('')}${cd}</b>${hint}` : `<b>Place your bet${cd}</b>${hint}`; this.tip(null); this.markRack();
  }
  myTurn() { return this.phase === 'turn' && this.turn && this.turn.pid === this.me; }
  rebet(k) { // Rebet, or Deal with nothing down: the last bets again. Returns true when there is nothing more to do
    const seat = this.mySeat(); if (!((k === 'rebet' || (k === 'deal' && !this.myPending() && this.last)) && !this.inRound() && seat >= 0)) return k === 'rebet'; const L = this.last, lc = this.lastComp || {}; if (this.betCost(L) > this.avail() + 1e-9) { toast('Not enough chips to repeat that bet.'); return true; }
    const b = this.zero(); for (const q of ['ante', ...this.SK]) if (L[q]) { this.takeComp(lc[q], L[q], q); b[q] = L[q]; } this.bets[seat] = b; for (const q of ['ante', ...this.SK]) if (L[q]) this.act('bet', { seat, amount: L[q], kind: q }); this.renderBets(); this.updBank(); Snd.chip(3); this.controls(); return k === 'rebet';
  }
  sendAct(k) { this.act('play', { act: k }); this.turn = Object.assign({}, this.turn, { pid: null }); this.setActs([]); this.tip(null); }
  newSeat(s) { return Object.assign({ pid: s.pid, ante: s.ante || 0, folded: false, hole: [], vals: [], ret: {} }, Object.fromEntries(this.SK.map(k => [k, s[k] || 0]))); }
  wildGlow() {}
  updMyLabel() {}
  onRound(e) {
    for (const pid in e.chips) { const p = this.players.get(pid); if (p) p.chips = e.chips[pid]; } this.phase = 'dealing'; this.cleanup();
    e.bets.forEach((b, i) => { if (b && e.seats[i] && b.ante >= this.r.min) this.us[i] = this.newSeat(Object.assign({}, b, { pid: e.seats[i] })); if (b && e.seats[i] === this.me) { this.last = Object.assign({ ante: b.ante || 0 }, Object.fromEntries(this.SK.map(k => [k, b[k] || 0]))); if (this.us[i]) this.us[i].comp = Object.assign({}, this.comp); this.lastComp = Object.assign({}, this.comp); } else if (b && this.us[i] && e.seats[i]) this.us[i].comp = Object.assign({}, this.roundLooks[e.seats[i]] || {}); });
    this.comp = {}; this.roundMine = this.us.some(u => u && u.pid === this.me) ? this.last : null; this.bets = Array(Host.SEATS).fill(null); this.srvBets = this.bets.slice(); this.renderBets(); this.renderSeats(); this.updBank(); this.controls();
  }
  async onSettle(e) {
    const u = this.us[e.seat]; if (!u) return; const c = this.cl[e.seat], fast = u.pid !== this.me, profit = m2(e.ret - e.stake); u.ret[e.bet] = e.ret; const bc = u.comp ? u.comp[e.bet] : null, pc = profit > 0 && bc && sameTotal(bc, e.stake) ? inKind(bc, profit) : null; if (!fast) this.payBack(bc, e.stake, e.ret); const gone = u.gone && u.gone[e.bet];
    if (e.result === 'win') { const tg = c.pay[e.bet]; await flyStack(profit, this.trayPt(), S.pt(tg), fast ? 240 : 360, pc); renderStack(tg, profit, pc); if (!fast) { Snd.win(); const sd = this.C.sides.find(q => q[0] === e.bet); if (sd) { this.st.side[e.bet] = (this.st.side[e.bet] || 0) + 1; floatTag(S.pt(tg), `${sd[2]} +${money(profit)}`, 'side'); } } }
    else if (e.result === 'lose' && !gone) { const part = e.ret > 0 ? e.stake - e.ret : e.stake; await flyStack(part, S.pt(c.el[e.bet]), this.trayPt(), fast ? 240 : 360); renderStack(c.st[e.bet], e.ret > 0 ? e.ret : 0); } u.net = m2((u.net || 0) + profit); if (!fast) await sleep(100);
  }
  async onGame(e) { if (e.t === 'round') return this.onRound(e); if (e.t === 'settle') return this.onSettle(e); return TCPView.prototype.onGame.call(this, e); }
  theo() { return 0; }
  async endRound(e) {
    this.us.forEach((u, i) => { if (!u) return; const c = this.cl[i], n = u.net || 0; c.badge.textContent = n > 0 ? `+${money(n)}` : n < 0 ? `−${money(-n)}` : 'Push'; c.badge.className = 'badge show ' + (n > 0 ? 'win' : n < 0 ? 'lose' : 'push'); }); await sleep(1500);
    await Promise.all(this.us.map((u, i) => { if (!u) return null; const c = this.cl[i], r = Object.values(u.ret).reduce((a, b) => a + b, 0); for (const k in c.st) renderStack(c.st[k], 0); for (const k in c.pay) renderStack(c.pay[k], 0); return r > 0 ? flyStack(r, S.pt(c.el.ante), this.ownerPt(u.pid)) : null; }));
    const all = this.dealer.concat(...this.us.map(u => u ? u.hole : [])).filter(Boolean); this.setDiscard(this.disc + all.length, 53); await sweepCards(all, this.discPt()); const net = e.nets[this.me];
    if (net !== undefined && this.roundMine) { const wag = e.wageredBy[this.me] || 0, st = this.st, theo = this.theo(this.roundMine); Promos.feed(wag); st.wagered += wag; st.net += net; st.best = Math.max(st.best, net); st.worst = Math.min(st.worst, net); st.expLoss += theo; earnComps(theo, wag); this.say(net > 0 ? `You won ${money(net)}` : net < 0 ? `You lost ${money(-net)}` : 'Even hand', 1700); }
    this.cleanup(); this.myShow = null; this.record(net || 0);
  }
}

// ---------- Pai Gow ----------
const PGN = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'], pgPl = r => PGN[r] === 'Six' ? 'Sixes' : PGN[r] + 's';
const pgName = H => { const k = H.ranks; return [() => PGN[k[0]] + ' high', () => 'Pair of ' + pgPl(k[0]), () => `${pgPl(k[0])} and ${pgPl(k[1])}`, () => 'Three ' + pgPl(k[0]), () => PGN[k[0]] + '-high straight', () => PGN[k[0]] + '-high flush', () => `${pgPl(k[0])} full of ${pgPl(k[1])}`, () => 'Four ' + pgPl(k[0]), () => 'Straight flush', () => 'Royal flush', () => 'Five Aces'][H.cat](); };
const pgLow = L => L.cat ? 'Pair of ' + pgPl(L.ranks[0]) : `${PGN[L.ranks[0]]}-${PGN[L.ranks[1]]}`;
class PGView extends OneBetView {
  constructor(conn, snap) {
    super(conn, snap, { game: 'pgp', main: 'Bet', spot: 'BET', sides: [['ace', 'ACE<br>HIGH', 'Ace High'], ['fort', 'FOR-<br>TUNE', 'Fortune']] }); this.backCol = '#7a1f12'; const L = this.LAY.L, P = this.LAY.P;
    L.gap = 78; P.gap = 51; L.pt1 = [170, 244, 232, 116]; L.pt2 = [1106, 298, 242, 232]; P.pt1 = [148, 470, 256, 112]; P.pt2 = [446, 516, 270, 206]; L.split = 40; P.split = 38; L.hand = [640, 438, 84, 34, 1]; P.hand = [300, 560, 70, 26, .92];
  }
  rk(c) { return c === E.JOKER ? 12.5 : c % 13; }
  // the order cards lie in: high hand first (made cards in front), then the two of the low hand
  static order(v, i) { const [a, b] = E.PG_PAIRS[i], hi = [0, 1, 2, 3, 4, 5, 6].filter(k => k !== a && k !== b), rk = c => c === E.JOKER ? 12.5 : c % 13; if (v.some(x => x == null)) return [...hi, a, b]; const cnt = {}; hi.forEach(k => { const r = Math.floor(rk(v[k])); cnt[r] = (cnt[r] || 0) + 1; }); hi.sort((x, y) => cnt[Math.floor(rk(v[y]))] - cnt[Math.floor(rk(v[x]))] || rk(v[y]) - rk(v[x])); const lo = [a, b].sort((x, y) => rk(v[y]) - rk(v[x])); return [...hi, ...lo]; }
  cardXY(to, i, seat) {
    const L = this.L(), P = S.orient === 'P', D = to === 'dealer', u = D ? null : this.us[seat], ord = D ? this.dord : u && u.ord, k = ord ? ord.indexOf(i) : i, low = ord ? k >= 5 : false;
    if (D) return { x: L.dealer[0] + (k - 3) * L.gap + (ord ? (low ? L.split / 2 : -L.split / 2) : 0), y: L.dealer[1], sc: P ? .84 : 1, z: k + 1 };
    if (u && u.tray) { const [x, y, gap, sp, sc] = L.hand; return { x: x + (k - 3) * gap + (low ? sp * .8 : -sp * .4), y: y + (low ? 5 : 0), sc, z: 60 + k }; }
    const g = this.geo(seat), mine = this.seats[seat] === this.me, near = this.seats[seat - 1] || this.seats[seat + 1];
    if (g.up) { const sc = (mine ? .72 : .62) * g.k, st = mine ? 20 : 11, q = ord ? (low ? k - 5 : k + 2) : k; return { x: g.x + (ord ? (low ? 9 : -4) * g.k : 0), y: g.cards - (6 - q) * st * g.k + 4 + (ord && !low ? 9 * g.k : 0), sc, z: q + 1 }; } // one behind the other: the low hand on top
    const st = mine ? (P ? 25 : near ? 16 : 31) : 13, sp = mine ? (P ? 12 : near ? 8 : 18) : 6; return { x: g.x + ((k - 3) * st + (ord ? (low ? sp : -sp * .5) : 0)) * g.k, y: g.cards - (mine ? 8 : 0) * g.k, sc: (mine ? near && !P ? .76 : .8 : .62) * g.k, z: k + 1 };
  }
  placeCard(el, to, i, seat) { super.placeCard(el, to, i, seat); el.style.zIndex = this.cardXY(to, i, seat).z; }
  extraBuild() { this.setEl = h('div', 'pgtray hidden', '<div class="hh"><b></b><span></span></div><div class="ll"><b></b><span></span></div>'); this.setEl.style.pointerEvents = 'none'; this.cardLayer.appendChild(this.setEl); this.cardLayer.addEventListener('click', e => { const el = e.target.closest('.card'), u = this.us[this.mySeat()]; if (!el || !u || !u.tray) return; const k = u.hole.indexOf(el); if (k >= 0) this.pick(k); }); }
  relayout() {
    const L = this.L(), P = S.orient === 'P', cw = CW * (P ? .84 : 1), chh = CH * (P ? .84 : 1), tb = this.tables(), F = E.PG_FORTUNE, f = v => v.toLocaleString('en-US') + ' to 1', box = (a, b) => { const x0 = this.boxX(a), x1 = this.boxX(b); return `<rect x="${x0 - cw / 2 - 6}" y="${L.dealer[1] - chh / 2 - 5}" width="${x1 - x0 + cw + 12}" height="${chh + 10}" rx="12" fill="none" stroke="${GOLD}" stroke-opacity=".4" stroke-width="1.500"/>`; };
    const fr = [['7-card straight flush', F.sf7], ['Royal + suited K-Q', F.royalkq], ['7-card str. flush, joker', F.sf7j], ['Five aces', F.five], ['Royal flush', F.royal], ['Straight flush', F.sf], ['Four of a kind', F.quads], ['Full house', F.full], ['Flush', F.flush], ['Three of a kind', F.trips], ['Straight', F.straight]].map(([a, b]) => [a, f(b)]);
    const lb = (a, b, t) => `<text x="${(this.boxX(a) + this.boxX(b)) / 2}" y="${L.dealer[1] + chh / 2 + (P ? 21 : 24)}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="600" letter-spacing="2" font-size="${P ? 12 : 14}" fill="${GOLD}" fill-opacity=".75">${t}</text>`;
    const print = `${box(0, 4)}${box(5, 6)}<text x="${L.title[0]}" y="${L.title[1] + (P ? 8 : 12)}" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="${L.title[2]}" fill="${GOLD}">PAI GOW POKER</text><text x="${L.rule[0]}" y="${L.rule[1] + (P ? 8 : 12)}" text-anchor="middle" font-family="Barlow,sans-serif" font-size="${P ? 12.5 : 15}" fill="rgba(255,248,225,.8)">${P ? 'No commission · Dealer ace high: all bets push' : 'Win both hands to win · No commission · Dealer’s ace high pushes every bet'}</text>${P && this._shift < -20 ? '' : tb(L.pt1, 'ACE HIGH', [['Dealer and you', f(E.PG_ACE.both)], ['Dealer, with joker', f(E.PG_ACE.joker)], ['Dealer', f(E.PG_ACE.ace)]]) + tb(L.pt2, 'FORTUNE', fr, P ? 12.5 : 14.5)}`; void lb;
    this.clothHost.innerHTML = clothSVG('pgp', L, print, this.tier); this.placeFurniture(L); this.seatLayout(); pos(this.dLbl, L.dealer[0], L.dealer[1] + chh / 2 + (P ? 26 : 30)); this.dLbl.style.transform = 'translate(-50%,-50%)'; this.placeTray();
  }
  boxX(k) { const L = this.L(); return L.dealer[0] + (k - 3) * L.gap + (k > 4 ? L.split / 2 : -L.split / 2); }
  // ---------- setting the hand ----------
  placeTray() { const u = this.us[this.mySeat()], on = !!(u && u.tray), t = this.setEl; if (!t) return; t.classList.toggle('hidden', !on); if (!on) return; const [x, y, gap, sp, sc] = this.L().hand, cw = CW * sc, chh = CH * sc, pad = 14, x0 = x - 3 * gap - sp * .4 - cw / 2, x1 = x + 3 * gap + sp * .8 + cw / 2, mid = x + 1.5 * gap + sp * .2 + 0; t.style.cssText = `pointer-events:none;left:${x0 - pad}px;top:${y - chh / 2 - pad}px;width:${x1 - x0 + 2 * pad}px;height:${chh + 2 * pad + 50}px;--cut:${mid - x0 + pad}px`; }
  tray(on) { const s = this.mySeat(), u = this.us[s]; if (!u) return; const was = !!u.tray; u.tray = on; this.placeTray(); u.hole.forEach((el, k) => { if (!el) return; el.style.pointerEvents = on ? 'auto' : ''; el.classList.toggle('pick', on); this.placeCard(el, 'seat', k, s); }); if (on) { this.judge(); if (!was) Snd.card(); } }
  setTo(i) { const u = this.us[this.mySeat()]; if (!u) return; u.i = i; u.ord = PGView.order(u.vals, i); u.q = E.PG_PAIRS[i].slice(); }
  pick(k) { // tap a card behind: it comes to the front, and the front card that was there longest goes back
    const u = this.us[this.mySeat()], P = E.PG_PAIRS[u.i]; if (P.includes(k)) { u.q = [k, u.q.find(x => x !== k)]; toast('Now tap the card that should take its place.', true); return; } u.q = [u.q[1], k]; const a = Math.min(...u.q), b = Math.max(...u.q), i = E.PG_PAIRS.findIndex(q => q[0] === a && q[1] === b), keep = u.q; this.setTo(i); u.q = keep; Snd.card(); this.tray(true); this.controls();
  }
  judge() { // what the hands are worth right now, against the dealer's
    const u = this.us[this.mySeat()]; if (!u || u.i == null || u.vals.some(v => v == null)) return null; const s = E.pgSets(u.vals)[u.i], d = this.dset, hi = d ? s.H.score > d.H.score : false, lo = d ? s.L.score > d.L.score : false, t = this.setEl, put = (q, name, ok) => { const e = t.querySelector(q); e.querySelector('b').textContent = name; const m = e.querySelector('span'); m.textContent = !s.ok ? (q === '.hh' ? 'must be the stronger hand' : '') : ok ? '✓ beats the dealer' : '✗ dealer is better'; e.classList.toggle('ok', s.ok && ok); e.classList.toggle('bad', !s.ok || !ok); }; put('.hh', pgName(s.H), hi); put('.ll', pgLow(s.L), lo); return { s, ok: s.ok, n: hi + lo };
  }
  advice() { const u = this.us[this.mySeat()]; if (!u || !this.dset || u.vals.length < 7 || u.vals.some(v => v == null)) return null; const b = E.pgBest(u.vals, this.dset); return { act: 's' + b.set.i, i: b.set.i, cmp: b.cmp, why: b.cmp > 0 ? `${pgLow(b.set.L)} in front wins both hands` : b.cmp === 0 ? `${pgLow(b.set.L)} in front saves your bet` : 'nothing beats this dealer: the house way will do' }; }
  controls() {
    if (this.dead || !this.actsEl) return; if (!this.inRound()) return this.betControls('Win both hands to win. One each is a push');
    if (this.myTurn()) { const u = this.us[this.mySeat()], fresh = u && !u.tray && u.vals.length === 7; if (fresh) { this.setTo(E.pgHouse(u.vals).i); this.tray(true); } const J = this.judge(), adv = this.advice(), res = !J ? '' : !J.ok ? 'Not allowed' : J.n === 2 ? 'Wins' : J.n ? 'Push' : 'Loses';
      this.setActs([{ k: 'house', label: 'House way', cls: 'a-clear', key: 'H' }, { k: 'set', label: 'Set hand', sub: res, cls: J && J.n === 2 && J.ok ? 'a-dbl' : 'a-hit', off: !J || !J.ok, key: 'Enter' }]);
      this.infoEl.innerHTML = `<b>Set your hand${this.deadline ? ` · <span id="cd">${this.secsLeft()}</span>s` : ''}</b>${settings.coach && adv ? 'Coach: ' + adv.why : 'Tap a card to move it to the two-card hand'}`; this.tip(adv && J && J.s.i === adv.i ? 'set' : null); return; }
    this.setActs([]); this.infoEl.innerHTML = this.waitingInfo(); this.tip(null);
  }
  keys() { return { c: 'clear', space: this.inRound() ? 'set' : 'deal', enter: this.inRound() ? 'set' : 'deal', h: 'house', b: 'rebet' }; }
  async press(k) {
    if (this.rebet(k)) return; if (k === 'house') { if (!this.myTurn()) return; this.setTo(E.pgHouse(this.us[this.mySeat()].vals).i); this.tray(true); this.controls(); Snd.card(); return; }
    if (k === 'set') { if (!this.myTurn()) return; const J = this.judge(); if (!J || !J.ok) { toast('The five-card hand has to be the stronger one.'); return; } const adv = this.advice(), st = this.st, r = J.n === 2 ? 1 : J.n ? 0 : -1; st.coachN++; if (!adv || r >= adv.cmp) st.coachOK++; else if (settings.coach) toast('Coach: ' + adv.why + '.'); this.sendAct('s' + J.s.i); this.tray(false); this.infoEl.innerHTML = '<b>Hand set</b>Now the cards talk'; return; }
    return TCPView.prototype.press.call(this, k);
  }
  cleanup() { this.dord = null; this.dset = null; this.pushAll = false; if (this.setEl) this.setEl.classList.add('hidden'); return super.cleanup(); }
  renderAll() { const R = this.snap.round; if (R && this.inRound() && R.dealer.length === 7 && R.dealer.every(c => c != null)) { this.dset = E.pgHouse(R.dealer); this.dord = PGView.order(R.dealer, this.dset.i); } super.renderAll(); if (R && this.inRound()) { R.seats.forEach((s, i) => { const u = this.us[i]; if (u && s.set != null && u.hole.length === 7) { u.i = s.set; u.ord = PGView.order(u.vals, s.set); u.hole.forEach((el, k) => el && this.placeCard(el, 'seat', k, i)); } }); if (this.dset) this.dealerLabel(); } }
  dealerLabel() { this.dLbl.innerHTML = `Dealer: ${esc(pgName(this.dset.H))} <i>·</i> ${esc(pgLow(this.dset.L))}`; }
  sortMine(seat) { const u = this.us[seat]; if (!u || u.pid !== this.me || u.vals.length < 7 || u.i != null || u.vals.some(v => v == null)) return; u.ord = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => this.rk(u.vals[b]) - this.rk(u.vals[a])); }
  async onGame(e) {
    switch (e.t) {
      case 'reveal': { await sleep(260); for (let k = 0; k < this.dealer.length; k++) { const el = this.dealer[k]; if (!el) continue; el._c = e.cards[k]; el.querySelector('.front').innerHTML = cardSVG(e.cards[k]); Snd.flip(); flipUp(el); await sleep(110); }
        await sleep(240); this.dset = E.pgSets(e.cards)[e.ds.i]; this.dord = PGView.order(e.cards, e.ds.i); this.dealer.forEach((el, i) => el && this.placeCard(el, 'dealer', i)); Snd.card(); await sleep(420); this.dealerLabel(); this.pushAll = e.push; this.dLbl.classList.toggle('good', !!e.push); if (e.push) { this.say('Dealer has ace high: every main bet pushes', 2600); await sleep(1100); } return; }
      case 'set': { const u = this.us[e.seat]; if (!u) return; if (u.pid === this.me) this.tray(false); u.i = e.i; u.ord = PGView.order(u.vals, e.i); u.hole.forEach((el, k) => el && this.placeCard(el, 'seat', k, e.seat)); Snd.card(); if (u.pid !== this.me) this.cl[e.seat].lbl.textContent = 'Set'; else this.cl[e.seat].lbl.textContent = ''; await sleep(260); return; }
      case 'showdown': { const u = this.us[e.seat]; if (!u) return; u.hole.forEach((el, k) => { if (el && !el.firstChild.classList.contains('up')) { el._c = e.hole[k]; el.querySelector('.front').innerHTML = cardSVG(e.hole[k]); flipUp(el); } }); u.vals = e.hole.slice(); u.tray = false; u.i = e.ps.i; u.ord = PGView.order(u.vals, e.ps.i); u.hole.forEach((el, k) => el && this.placeCard(el, 'seat', k, e.seat)); await sleep(280);
        const c = this.cl[e.seat]; c.lbl.dataset.keep = '1'; c.lbl.textContent = e.push ? 'Push' : `${pgName(e.ps.H)} ${e.high > 0 ? '✓' : '✗'} · ${pgLow(e.ps.L)} ${e.low > 0 ? '✓' : '✗'}`; c.lbl.classList.toggle('good', !e.push && e.cmp > 0);
        if (u.pid === this.me) { this.myShow = e; this.say(e.push ? 'Ace-high dealer: your bet comes back' : e.cmp > 0 ? 'You win both hands' : e.cmp < 0 ? 'Dealer wins both hands' : 'One each: push', 2200); const st = this.st; st.hands++; st.cats[e.ps.H.cat]++; if (e.push) st.acePush++; if (e.push || !e.cmp) st.push++; else if (e.cmp > 0) st.win++; else st.lose++; await sleep(650); } else await sleep(200); return; }
      case 'card': { await super.onGame(e); if (e.to === 'seat' && e.i === 6) { this.sortMine(e.seat); const u = this.us[e.seat]; if (u && u.ord) { u.ord = null; const o = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => this.rk(u.vals[b]) - this.rk(u.vals[a])); u.hole.forEach((el, k) => { const q = o.indexOf(k), p = this.cardXY('seat', q, e.seat); pos(el, p.x - CW / 2, p.y - CH / 2); el.style.zIndex = q + 1; }); } } return; }
      default: return super.onGame(e);
    }
  }
  theo(R) { const X = E.PG_EDGE; return (R.ante * X.main + R.ace * X.ace + R.fort * X.fortune) / 100; }
  openOdds() { openModal(`${GNAME.pgp}: rules & odds`, pgOddsTabs()); }
}
function pgOddsTabs() {
  const X = E.PG_EDGE, N = 154143080, C = { sf7: 32, royalkq: 72, sf7j: 196, five: 1128, royal: 26020, sf: 184644, quads: 307472, full: 4188528, flush: 6172088, trips: 7672500, straight: 11034204 }, one = n => `1 in ${(N / n).toLocaleString('en-US', { maximumFractionDigits: N / n < 100 ? 1 : 0 })}`;
  return [
    { name: 'How to play', html: () => `<ul><li>You and the dealer get <b>seven cards</b> each. Split yours into a <b>high hand</b> of five cards and a <b>low hand</b> of two.</li><li>The dealer’s two hands are set and turned up <b>first</b>, so you know what you have to beat.</li><li>Tap a card to move it to the low hand. The five-card hand has to be the stronger of the two.</li><li>Win <b>both</b> hands and you win even money. Win one and lose one, and your bet comes back. Equal hands go to the dealer.</li><li>If the dealer’s high hand is only <b>ace high</b>, every main bet pushes. That is instead of the commission other tables charge.</li></ul><p>The deck has one <b>joker</b>. It is an ace, or any card that finishes a straight or a flush. Five aces beat everything. A-2-3-4-5 is the lowest straight.</p><p><b>House way</b> sets your hand the way the dealer sets hers. The coach goes one better and looks for a set that beats the dealer’s open cards.</p>` },
    { name: 'Side bets', html: () => `<h4>Ace High</h4><p>Pays when the dealer’s high hand is only ace high.</p><table class="t paytab"><tr><td>Yours is ace high too</td><td>${E.PG_ACE.both} to 1</td></tr><tr><td>Dealer holds the joker</td><td>${E.PG_ACE.joker} to 1</td></tr><tr><td>Any other ace high</td><td>${E.PG_ACE.ace} to 1</td></tr></table><h4>Fortune</h4><p>Pays on the best poker hand in your seven cards, win or lose.</p><table class="t paytab"><tr><th>Hand</th><th>Pays</th></tr>${Object.entries(E.PG_FORTUNE).map(([k, v]) => `<tr><td>${E.PG_FNAME[k]}</td><td>${v.toLocaleString('en-US')} to 1</td></tr>`).join('')}</table>` },
    { name: 'House way', html: () => `<p>How the dealer sets seven cards:</p><ul><li><b>Nothing:</b> the highest card behind, the next two in front.</li><li><b>One pair:</b> the pair behind, the two highest others in front.</li><li><b>Two pairs:</b> usually split, the higher pair behind. Kept together when an ace can lead the front hand and the pairs are small enough (tens and lower, or a small second pair), or when both are sixes or lower and a king or an ace can lead.</li><li><b>Three pairs:</b> the highest pair in front.</li><li><b>Three of a kind:</b> stays together, except aces: a pair behind and an ace in front.</li><li><b>Straight, flush or better:</b> stays together, with the best front hand it leaves.</li><li><b>Full house:</b> three behind, the pair in front.</li><li><b>Four of a kind:</b> twos to sixes stay together. Sevens to tens split unless an ace can lead the front hand. Jacks and higher always split.</li><li><b>Five aces:</b> a pair of kings in front, or else a pair of aces.</li></ul>` },
    { name: 'Odds', html: () => `<div class="edge">Main bet with the coach<br><b>${X.main.toFixed(2)}%</b></div><p>Ace High: house edge <b>${X.ace.toFixed(2)}%</b>. Fortune: <b>${X.fortune.toFixed(2)}%</b>.</p><p>The dealer is ace high about once in 11 hands. With the coach you win about ${X.win.toFixed(0)}% of hands, lose ${X.lose.toFixed(0)}% and push ${X.push.toFixed(0)}%. If you always take the house way instead, the house edge is ${X.houseWay.toFixed(1)}%: looking at the dealer’s cards is worth a lot.</p><table class="t"><tr><th>Fortune hand</th><th>How often</th></tr>${Object.entries(C).map(([k, n]) => `<tr><td>${E.PG_FNAME[k]}</td><td>${one(n)}</td></tr>`).join('')}</table><p class="note">Fortune counted over all 154,143,080 hands; the rest from 150 million dealt hands (test/paigow.c).</p>` },
  ];
}
function pgStatsHTML() {
  const s = stats.pgp, n = s.hands || 0, sgn = v => v > 0 ? 'pos' : v < 0 ? 'neg' : ''; return `<div class="tiles">${tile(n.toLocaleString(), 'Hands')}${tile(signed(s.net), 'Net result', sgn(s.net))}${tile(money(s.wagered), 'Total bet')}${tile(n ? pct(s.win / n, 1) : '–', 'Hands won')}${tile(String(s.side.ace || 0), 'Ace High wins')}${tile(String(s.side.fort || 0), 'Fortune wins')}</div>${n ? `<h4>Your high hands</h4><div class="scroll"><table class="t"><tr><th>Hand</th><th>Yours</th><th>Your %</th></tr>${E.PG_CAT.map((c, i) => [c, i]).reverse().map(([c, i]) => `<tr><td>${c}</td><td>${s.cats[i]}</td><td>${pct(s.cats[i] / n, 2)}</td></tr>`).join('')}</table></div>` : '<p class="note">Play a few hands and your results show up here.</p>'}<p class="note">Won ${s.win} · lost ${s.lose} · pushed ${s.push} (${s.acePush} on the dealer’s ace high). Set as well as the coach: ${s.coachN ? pct(s.coachOK / s.coachN, 0) : '–'}.</p>`;
}
