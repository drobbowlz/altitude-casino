/* =====================================================================
   Prestige: at level 100 you can start over, level and money both, for a new rank, a perk coin and an unlock token. Rules and numbers:
   E.PRESTIGE and E.PERKS (engine.js). The mountain screen (openMountain) holds it all: the climb, the perk tree, the permanent unlocks and
   the ranks. It opens when you click the mountain on the main menu. The tree: src/tree.json and art/tree.js. Rank pictures: art/ranks.js
   (pfp-x<n> the badge, rkb-x<n> the badge with a clear middle for your level, rkr-x<n> the frame) and art/ranks/tex.py (rkn-, rkg-).
   ===================================================================== */
const PR = E.PRESTIGE, PR_TYPES = ['p', 't', 'n', 'b', 'g', 'w'], PR_KIND = { p: 'Badge', t: 'Title', n: 'Nameplate', b: 'Frame', g: 'Background', w: 'Win effect' };
const prArt = (k, n) => ART[k + '-x' + Math.min(n, E.PR_MAX)], prName = n => { const R = E.prRank(n); return !R ? '' : n > E.PR_MAX ? `${R.name} ${n}` : R.name; };
const lvText = (lv, pr) => pr ? `Prestige ${pr} · Level ${lv}` : `Level ${lv}`;
const prVars = R => `--c:${R.c};--l:${R.l};--d:${R.d};--bg:url(${ART['rkg-x' + R.n]})`;
const prItem = (n, k) => E.cosItem(k, 'x' + n);
// each rank's colours for its nameplate, title, background and frame
{ const st = h('style'); st.textContent = PR.ranks.map(R => `.np-x${R.n}{--npbg:linear-gradient(90deg,rgba(6,5,14,.30),rgba(6,5,14,.52)),var(--art-rkn-x${R.n}) center/cover;--npbd:${R.l}}.plate.np-x${R.n},.pplate.np-x${R.n}{box-shadow:0 0 0 1px ${R.c}aa,0 0 ${[0, 6, 10, 12, 16][R.fam]}px ${R.c}${R.fam ? '88' : '00'};--sh:${R.l}}
.t-x${R.n}{background:linear-gradient(100deg,${R.c},${R.l} 30%,${R.c} 50%,${R.l} 70%,${R.c}) 0 0/220% 100%!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;text-shadow:none!important;filter:drop-shadow(0 1px 1px rgba(0,0,0,.75))${R.fam > 1 ? ` drop-shadow(0 0 5px ${R.c}77)` : ''};${R.fam ? 'animation:npflow 6s linear infinite' : ''}}
.bd-x${R.n}{--gl:${R.c};--l:${R.l}}.bgfx-x${R.n}{--c:${R.c};--l:${R.l}}`).join('\n'); document.head.appendChild(st); }

// ---------- the win effect of a rank: its badge breaks out of your plate with the rank's own shapes ----------
const PR_CP = { shard: 'polygon(50% 0,92% 34%,74% 100%,18% 86%,6% 26%)', gem: 'polygon(24% 6%,76% 6%,100% 38%,50% 100%,0 38%)', flake: 'polygon(50% 0,58% 36%,93% 25%,66% 50%,93% 75%,58% 64%,50% 100%,42% 64%,7% 75%,34% 50%,7% 25%,42% 36%)', bolt: 'polygon(60% 0,18% 54%,46% 54%,34% 100%,84% 38%,54% 38%,74% 0)', drop: 'polygon(50% 0,74% 38%,84% 64%,72% 90%,50% 100%,28% 90%,16% 64%,26% 38%)', flame: 'polygon(52% 0,64% 26%,86% 46%,82% 80%,50% 100%,18% 82%,16% 50%,34% 40%)', ray: 'polygon(42% 0,58% 0,54% 100%,46% 100%)', star: 'polygon(50% 0,59% 41%,100% 50%,59% 59%,50% 100%,41% 59%,0 50%,41% 41%)', leaf: 'polygon(50% 0,80% 34%,72% 76%,50% 100%,28% 76%,20% 34%)' };
const prShape = R => R.fam === 0 ? 'shard' : R.fam === 1 ? 'gem' : R.fam === 2 ? ['flake', 'bolt', 'flame', 'drop', 'ray'][R.n - 11] : R.fam === 3 ? 'star' : ['leaf', 'shard', 'flame', 'leaf', 'star'][R.n - 21];
function rankFx(r, n, big) {
  const R = E.prRank(n), fx = h('div', `wfx rfx f${R.fam}${big ? ' big' : ''}`), cp = PR_CP[prShape(R)], cols = [R.c, R.l, R.c, '#ffffff'], N = [20, 24, 30, 34, 42][R.fam], up = R.n === 13 || R.n === 19; fx.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--c:${R.c};--l:${R.l}`;
  fx.innerHTML = `<b class="rays"></b>${R.fam > 1 ? '<b class="ring"></b>' : ''}<img src="${prArt('pfp', n)}" alt="">${R.fam === 4 ? '<b class="ring two"></b>' : ''}` + Array.from({ length: N }, (_, i) => { const a = up ? -Math.PI / 2 + (Math.random() - .5) * 2.2 : i / N * 6.283 + Math.random() * .5, d = (70 + Math.random() * 90) * (big ? 1.5 : 1), s = 7 + Math.random() * 11; return `<i style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 14).toFixed(0)}px;--s:${s.toFixed(0)}px;--r:${(Math.random() * 520 - 260).toFixed(0)}deg;--w:${(.05 + Math.random() * .35).toFixed(2)}s;--k:${cols[i % 4]};clip-path:${cp}"></i>`; }).join('');
  document.body.appendChild(fx); setTimeout(() => fx.remove(), 2700);
}

// ---------- the perks that keep count ----------
function warmLeft() { // Warm-up: how many of today's first wins still pay double XP
  const n = E.warmWins(Prog.perks()); if (!n) return 0; const d = dayNum(); if (!econ.warm || econ.warm.d !== d) econ.warm = { d, n: 0 }; return Math.max(0, n - econ.warm.n); }
// Gifts of chips have a day's limit once you've prestiged (one hourly allowance), or a friend could mind your money while you start over
function giftRoom() { if (!SLOT || !Prog.pr()) return null; const g = econ.gifts && econ.gifts.d === dayNum() ? econ.gifts.n : 0; return Math.max(0, m2(ALLOW() - g)); }
function giftIn(n) { const d = dayNum(); if (!econ.gifts || econ.gifts.d !== d) econ.gifts = { d, n: 0 }; econ.gifts.n = m2(econ.gifts.n + n); save(); }
// Your share of the casino (the Owner bough): paid in cash every ten minutes you spend playing, and with Night Shift for some hours a day while you're away
const Share = {
  last: 0, at: 0, saved: 0,
  st() { return econ.share || (econ.share = { t: 0, seen: Date.now(), d: 0, h: 0, sum: 0 }); },
  rate() { return SLOT ? E.sharePay(Prog.level(), Prog.perks()) : 0; }, // dollars an hour
  beat() { this.last = Date.now(); }, // you touched the game, or a machine spun for you
  pay(a, msg) { const s = this.st(); s.sum = m2((s.sum || 0) + a); creditWallet(a, msg); Snd.cash && Snd.cash(); },
  tick() {
    if (!SLOT || document.hidden) return; const now = Date.now(), s = this.st(), dt = Math.max(0, Math.min(15000, now - (this.at || now))); this.at = now;
    if (now - (s.seen || now) > 6e5) this.back(); s.seen = now; const r = this.rate();
    if (r > 0 && S.game && now - this.last < 12e4) { s.t = (s.t || 0) + dt; if (s.t >= 6e5) { s.t -= 6e5; const a = E.tidy(r / 6); this.pay(a, `Your share of the casino: +${money(a)}`); } }
    if (now - this.saved > 6e4) { this.saved = now; save(); }
  },
  back() { // you were gone: each day pays up to its hours, for a week at most
    const s = this.st(), now = Date.now(), cap = E.shareAway(Prog.perks()), r = this.rate(); let t = Math.max(s.seen || now, now - 6048e5), h = 0; s.seen = now; if (!cap || !r) return 0;
    while (t < now) { const d = dayNum(t), mid = new Date(t); mid.setHours(24, 0, 0, 0); const e = Math.min(now, +mid); if (s.d !== d) { s.d = d; s.h = 0; } const a = Math.min((e - t) / 36e5, cap - s.h); if (a > 0) { s.h += a; h += a; } t = Math.max(e, t + 1); }
    const a = h >= 1 / 6 ? E.tidy(r * h) : 0; if (a) setTimeout(() => this.pay(a, `While you were away your share paid you ${money(a)}.`), 1200); return a;
  },
};
addEventListener('pointerdown', () => Share.beat(), true); addEventListener('keydown', () => Share.beat(), true); setInterval(() => Share.tick(), 5000);

// ---------- prestiging ----------
const Prestige = {
  can() { return E.PRESTIGE.open && !!SLOT && Prog.level() >= E.LEVEL_MAX; },
  // the next piece of this climb's set: { k, it, l } or null
  next(n = Prog.pr(), lv = Prog.level()) { if (!n || n > E.PR_MAX) return null; for (const k of PR_TYPES) if (PR.at[k] > lv) return { k, it: prItem(n, k), l: PR.at[k] }; return null; },
  go() {
    if (!this.can()) return null; if (S.game || escrow()) { toast('Leave your table first, then prestige.'); return null; }
    if (Ach.unclaimed().length) Ach.claim(); // rewards still waiting belong to this climb: they're paid, and go with the rest of the money
    LevelUp.q.length = 0; const n = Prog.pr() + 1, perks = Prog.perks(), lv = E.startLevel(perks), cash = E.startCash(perks);
    econ.pr = n; econ.xpLife = (econ.xpLife || 0) + (econ.xp || 0) - (econ.xpBase || 0); (econ.prLog || (econ.prLog = [])).push([Date.now(), econ.xpLife]); this.startAt(lv, true);
    wallet = cash; chips = {}; econ.savings = 0; econ.debt = 0; const c = Card.st(); c.open = []; c.frozen = false; c.last = 0; Card.log(`Prestige ${n}: a new climb`, cash, 'out'); // cash, chips, Vault and card all start over
    econ.open = []; econ.sel = null; econ.stTold = null; // games opened by an older version were yours until now; the picked stage follows the money you have
    const T = Ach.T(); T.c['climb.pr'] = n; Chal.relevel(); Ach.check(); Cos.scan(true); save(); Prog.sendLvl(); renderXP(); if (DESKTOP) pushSave(true);
    return { n, lv, cash };
  },
  startAt(lv, fresh) { econ.xp = econ.xpBase = E.xpToReach(lv); if (fresh) econ.msPaid = []; for (const l in E.MILESTONES) if (+l <= lv && !(econ.msPaid || (econ.msPaid = [])).includes(+l)) econ.msPaid.push(+l); }, // levels you skip don't pay
  wear(n) { for (const k of PR_TYPES) if (Cos.has(k, 'x' + n)) Cos.equip(k, 'x' + n); },
};
const Perks = {
  has: id => Prog.perks().includes(id),
  state(id) { const L = Prog.perks(); return L.includes(id) ? 'own' : E.perkOpen(L, id) ? (Prog.coins() ? 'can' : 'next') : 'lock'; },
  buy(id) { // one coin each, for good
    const L = Prog.perks(); if (S.game || !Prog.coins() || !E.perkOpen(L, id)) return null; const was = E.startCash(L); econ.perks = L.concat(id); const more = E.startCash(econ.perks) - was; let lv = 0;
    if (more > 0) creditWallet(more); // a richer start counts for this climb too
    if (id === 'C3' && Prog.level() < E.startLevel(econ.perks)) { lv = E.startLevel(econ.perks); this.lift(lv); }
    save(); Prog.sendLvl(); renderXP(); if (DESKTOP) pushSave(true); return { more, lv };
  },
  lift(lv) { econ.xpLife = (econ.xpLife || 0) + (econ.xp || 0) - (econ.xpBase || 0); Prestige.startAt(lv); Cos.scan(true); Chal.relevel(); },
};
const Tokens = {
  state(id) { return Prog.keys().includes(id) ? 'own' : id === 'bingo' ? (Prog.level() >= E.BINGO_ALL ? 'now' : 'part') : PROG.games[id] <= 1 ? 'free' : Prog.open().includes(id) || Prog.level() >= PROG.games[id] ? 'now' : 'lock'; },
  all: () => E.keyList().every(k => Prog.keys().includes(k)), gilt: id => Prog.keys().includes('gold:' + id),
  use(id) { if (S.game || !Prog.tokens()) return false; const L = Prog.keys(), g = E.cleanKeys(L.concat(id), Prog.pr(), Prog.perks()); if (g.length <= L.length) return false; econ.keys = g; save(); Prog.sendLvl(); if (DESKTOP) pushSave(true); return true; },
};
// the ceremony: your level runs back down the mountain, the badge lands, and what you've won is laid out
function prestigeShow({ n, lv, cash }) {
  const R = E.prRank(n), el = h('div', `prcel f${R.fam}`); el.style.cssText = prVars(R); const over = n > E.PR_MAX, coins = Prog.coins();
  el.innerHTML = `<div class="prc-bg"></div><div class="prc-rays"></div><div class="prc-lv"><small>Level</small><b>100</b></div>
    <div class="prc-in"><span class="eyebrow">Prestige ${n}</span><div class="prc-em"><i></i><img src="${prArt('pfp', n)}" alt=""></div><h2>${esc(prName(n))}</h2><p>${over ? 'Past the top of the mountain, and still climbing.' : 'A new rank, and a new climb.'}</p>
      <div class="prc-win"><span class="w"><img src="${ART['pt-coin']}" alt=""><b>1 perk coin</b></span><span class="w"><img src="${ART['pt-token']}" alt=""><b>1 unlock token</b></span><span><small>You start with</small><b>${money(cash || PROG.start)}</b></span>${lv > 1 ? `<span><small>You start at</small><b>Level ${lv}</b></span>` : ''}</div>
      ${over ? '' : `<div class="prc-set"><small>Your ${esc(R.name)} set, on the way up</small><div>${PR_TYPES.slice(1).map(k => `<span>${rwPreview(k, prItem(n, k), true)}<em>Level ${PR.at[k]}</em></span>`).join('')}</div></div>`}
      <div class="prc-b"><button class="btn-o" id="pr-go">Start climbing</button><button class="btn-g big" id="pr-key">${coins ? 'Choose your perk' : 'See your perk tree'}</button></div></div>`;
  document.body.appendChild(el); const num = el.querySelector('.prc-lv b'), t0 = performance.now(), fast = settings.rm, T = fast ? 10 : 1700; let last = 100; Snd.burst(0, { f0: 900, f1: 120, q: .7, dur: 1.7, gain: .16, attack: .05 });
  const step = now => { if (!el.isConnected) return; const u = Math.min(1, (now - t0) / T), v = Math.round(100 - (100 - (lv || 1)) * (1 - Math.pow(1 - u, 2.2))); if (v !== last) { last = v; num.textContent = v; if (v % 4 === 0) Snd.tone(0, 220 + v * 7, { dur: .05, gain: .035, type: 'triangle' }); } if (u < 1) return requestAnimationFrame(step);
    el.classList.add('on'); Snd.burst(0, { f0: 180, f1: 45, q: .5, dur: .9, gain: .4 }); [523, 659, 784, 1047, 1319].forEach((f, i) => Snd.tone(.12 + i * .09, f, { dur: .9, gain: .05 })); Snd.jackpot && setTimeout(() => el.isConnected && Snd.jackpot(true), 500); confetti(el, 120, [R.c, R.l, '#ffffff', R.c, '#ffd35a']);
    setTimeout(() => { const b = el.querySelector('.prc-em'); if (b && el.isConnected && !fast) rankFx(b.getBoundingClientRect(), n, true); }, 650); };
  requestAnimationFrame(step); const done = f => { el.classList.add('out'); setTimeout(() => { el.remove(); MENU = MENU === 'title' ? 'home' : MENU; renderLobby(); Ach.show(); if (f) f(); }, 380); };
  el.querySelector('#pr-go').onclick = () => done(); el.querySelector('#pr-key').onclick = () => done(() => openMountain('tree'));
}

// ---------- the mountain screen ----------
const TREE = /*TREE*/{}; // src/tree.json: where every perk sits, wide (L) and upright (P)
const MT = [['climb', 'The climb', 'Climb'], ['tree', 'Perk tree', 'Perks'], ['keys', 'Permanent unlocks', 'Unlocks'], ['ranks', 'Ranks', 'Ranks']];
const mt = { tab: 'climb', perk: null, key: null, rank: 0 }; // what you're looking at on each page
const coinsTxt = n => `${n} perk coin${n === 1 ? '' : 's'}`, tokensTxt = n => `${n} unlock token${n === 1 ? '' : 's'}`;
function openMountain(tab = 'climb') {
  if (!SLOT) return; closeModal(); const old = $('#climb'); if (old) old.close ? old.close(true) : old.remove(); if (!E.PRESTIGE.open) tab = 'climb'; if (!MT.some(x => x[0] === tab)) tab = 'climb';
  const el = h('div', 'climb mtn'); el.id = 'climb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The mountain: your climb, perks, unlocks and ranks'); el.innerHTML = '<div class="cl-bg"></div><header class="mtn-h"></header><main class="mt-b"></main>';
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in')); let page = null;
  const close = now => { if (page && page.off) page.off(); page = null; document.removeEventListener('keydown', key, true); removeEventListener('resize', size); el.classList.remove('in'); now ? el.remove() : setTimeout(() => el.remove(), 260); if (!now) renderLobbyIfOpen(); };
  const key = e => { if (!$('#modal').classList.contains('hidden') || document.querySelector('.prcel,.lvup,.mscel')) return; if (e.key === 'Escape') { e.stopPropagation(); const a = el.querySelector('.mt-ask'); if (a) a.remove(); else close(); } else if (page && page.key) page.key(e); };
  let rt = 0; const size = () => { clearTimeout(rt); rt = setTimeout(() => page && page.fit && page.fit(), 60); };
  const M = { el, close, head() {
      const I = Prog.info(), lv = I.level, pr = Prog.pr(), c = Prog.coins(), k = Prog.tokens(), n = { tree: c, keys: k };
      el.querySelector('.mtn-h').innerHTML = `<div class="mt-t"><small class="sm-eyb">${pr ? `Prestige ${pr} · ${esc(prName(pr))}` : 'Your first climb'}</small><h2>Level ${lv} <em>· ${(lv * 100).toLocaleString('en-US')} m</em></h2></div>
        ${E.PRESTIGE.open ? `<nav class="mt-tabs" role="tablist">${MT.map(([id, nm, sh]) => `<button role="tab" data-mt="${id}" aria-selected="${id === mt.tab}"><span class="lg">${nm}</span><span class="sh">${sh}</span>${n[id] ? `<em>${n[id]}</em>` : ''}</button>`).join('')}</nav>
        <div class="mt-r"><span class="mt-cur" id="mt-coin" title="${coinsTxt(c)}: you get one every time you prestige"><img src="${ART['pt-coin']}" alt=""><b>${c}</b></span><span class="mt-cur" id="mt-tok" title="${tokensTxt(k)}: you get one every time you prestige"><img src="${ART['pt-token']}" alt=""><b>${k}</b></span></div>` : ''}
        <button class="cl-x" aria-label="Close">✕</button>`;
      el.querySelector('.cl-x').onclick = () => close(); el.querySelectorAll('[data-mt]').forEach(b => b.onclick = () => { if (b.dataset.mt !== mt.tab) { Snd.chip(1); M.go(b.dataset.mt); } }); },
    go(id) { if (page && page.off) page.off(); mt.tab = id; M.head(); const b = el.querySelector('.mt-b'); b.dataset.page = id; b.innerHTML = ''; page = MTP[id](b, M) || {}; } };
  el.close = close; document.addEventListener('keydown', key, true); addEventListener('resize', size); M.go(tab);
}
function openUnlocks() { openMountain('climb'); }
function openPrestige(t) { openMountain(['ranks', 'ranks', 'keys', 'ranks'][t] || t || 'ranks'); }
// On phones the panel under the picture keeps one height whatever you pick, so nothing above it jumps
function mtSteady(P, list, show, back) { P.style.minHeight = ''; if (getComputedStyle(P.parentNode).gridTemplateColumns.trim().split(' ').length > 1) return; let m = 0; for (const x of list) { show(x); m = Math.max(m, P.offsetHeight); } P.style.minHeight = m + 'px'; show(back); }
// something flies from one thing to another inside the mountain screen
function mtFly(src, from, to, done) {
  if (settings.rm || !from || !to) return done(); const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), i = h('img', 'mt-fly'); i.src = src; i.alt = ''; document.body.appendChild(i); const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2, up = Math.min(y0, y1) - 60;
  let ok = false; const end = () => { if (ok) return; ok = true; i.remove(); done(); }, an = i.animate([{ transform: `translate(${x0}px,${y0}px) scale(.6) rotateY(0)` }, { transform: `translate(${(x0 + x1) / 2}px,${up}px) scale(1.25) rotateY(540deg)`, offset: .5 }, { transform: `translate(${x1}px,${y1}px) scale(.9) rotateY(1080deg)` }], { duration: 620, easing: 'cubic-bezier(.45,.1,.5,1)' }); an.onfinish = end; setTimeout(end, 900);
}
const MTP = {
  // ----- the climb: every unlock on one track, and the way on to the next rank -----
  climb(box, M) {
    const I = Prog.info(), lv = I.level, xp = econ.xp || 0, steps = [], pr = Prog.pr(), can = Prestige.can(), nR = E.prRank(pr + 1);
    const setCard = c => ({ kind: `${E.prRank(pr).name} set`, title: c.name, sub: `New ${E.COS_TYPES[c.type].toLowerCase().replace(/s$/, '')}`, img: ART['rkg-x' + E.prRank(pr).n], html: rwPreview(c.type, E.cosItem(c.type, c.id), true), cls: 'cl-tier cl-rk' });
    for (let l = 1; l <= 100; l++) { const o = E.unlocksAt(l), c = pr ? E.cosAt(l, pr) : []; if (o.length || c.length) steps.push({ l, items: c.map(setCard).concat(o.map(x => Object.assign(unlockCard(x), { key: keyOpen(x) }))) }); }
    const next = steps.find(st => st.l > lv && !st.items.every(x => x.key)); // games you already have don't count as next
    const card = (st, it) => { const open = lv >= st.l || it.key, nx = next && st === next;
      return `<article class="cl-c ${it.cls || ''}${open ? ' is-open' : ''}${nx ? ' is-next' : ''}${!open && !nx ? ' is-lock' : ''}">
      <div class="cl-im">${it.img ? `<img class="bg" src="${it.img}" alt="" draggable="false">` : ''}${it.over ? `<img class="ov" src="${it.over}" alt="" draggable="false">` : ''}${it.html ? `<span class="cl-pv">${it.html}</span>` : ''}${it.tag ? `<span class="cl-tag">${esc(it.tag)}</span>` : ''}
        ${open ? `<span class="cl-st ok">✓ ${it.key ? 'Open for good' : 'Unlocked'}</span>` : nx ? '<span class="cl-st nx">Next</span>' : `<span class="cl-st lk">${IC_LOCK}</span>`}</div>
      <div class="cl-tx"><small>${esc(it.kind)}</small><b>${esc(it.title)}</b><span>${esc(it.sub)}</span></div></article>`; };
    box.innerHTML = `<p class="mt-nx">${next ? `Next at level ${next.l}: <b>${esc(next.items[0].title)}</b> · ${(E.xpToReach(next.l) - xp).toLocaleString('en-US')} XP to go` : lv < 100 ? `Everything is open. ${(E.xpToReach(100) - xp).toLocaleString('en-US')} XP to the top` : 'You reached the top of the mountain.'}</p>
      <div class="cl-wrap"><button class="cl-arr l" data-d="-1" aria-label="Scroll left">‹</button><div class="cl-track" tabindex="0">${steps.map(st => `<section class="cl-step${lv >= st.l ? ' is-open' : ''}${next && st === next ? ' is-next' : ''}" data-l="${st.l}">
        <div class="cl-cards">${st.items.map(it => card(st, it)).join('')}</div>
        <div class="cl-node"><span class="cl-line"></span>${lvBadge(st.l, 'node', pr)}<b>Level ${st.l}</b>${next && st === next && !I.max ? `<i class="xpb"><i style="width:${Math.floor(Math.max(0, Math.min(1, (xp - E.xpToReach(lv)) / Math.max(1, E.xpToReach(st.l) - E.xpToReach(lv)))) * 100)}%"></i></i>` : ''}</div></section>`).join('')}<div class="cl-end"></div></div><button class="cl-arr r" data-d="1" aria-label="Scroll right">›</button></div>
      ${E.PRESTIGE.open ? `<div class="mt-pr${can ? ' can' : ''}" style="${prVars(nR)}"><img src="${prArt('pfp', pr + 1)}" alt=""><span><small>${can ? 'You made it to level 100' : `At level 100: Prestige ${pr + 1}`}</small><b>${esc(prName(pr + 1))}</b></span><p>Start over with a new rank, a <u><img src="${ART['pt-coin']}" alt="">perk coin</u> and an <u><img src="${ART['pt-token']}" alt="">unlock token</u>.</p><button class="btn-g${can ? ' big' : ''}" id="mt-go"${can ? '' : ' data-info'}>${can ? 'Prestige' : 'How it works'}</button></div>` : ''}`;
    const tr = box.querySelector('.cl-track'), by = d => tr.scrollBy({ left: d * tr.clientWidth * .7, behavior: 'smooth' }); { const g = box.querySelector('#mt-go'); if (g) g.onclick = () => mtAsk(M); }
    box.querySelectorAll('.cl-arr').forEach(b => b.onclick = () => by(+b.dataset.d));
    tr.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { tr.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    let drag = null; tr.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = { x: e.clientX, s: tr.scrollLeft }; tr.classList.add('drag'); } }); // drag to scroll with a mouse; touch scrolls natively
    const mv = e => { if (drag) tr.scrollLeft = drag.s - (e.clientX - drag.x); }, up = () => { drag = null; tr.classList.remove('drag'); }; addEventListener('pointermove', mv); addEventListener('pointerup', up);
    const opens = box.querySelectorAll('.cl-step.is-open'), focus = box.querySelector('.cl-step.is-next') || opens[opens.length - 1]; if (focus) tr.scrollLeft = Math.max(0, focus.offsetLeft - tr.clientWidth * (innerWidth < 700 ? .06 : .3));
    return { key: e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { by(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); } }, off: () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); } };
  },
  // ----- the perk tree -----
  tree(box, M) {
    const V = new TreeView(box, M); return { fit: () => V.fit(), off: () => V.off(), key: e => V.key(e) };
  },
  // ----- permanent unlocks: a token keeps a game open from level 1 on every climb -----
  keys(box, M) {
    const ids = ['bj:std'].concat(E.keyList()), inf = id => { const [k, v] = id.split(':'); return pieceOf(k, v || ''); }, all = () => Tokens.all();
    const first = () => ids.find(id => Tokens.state(id) === 'lock') || ids.find(id => Tokens.state(id) === 'now') || ids[0]; if (!mt.key || !ids.includes(mt.key)) mt.key = first();
    const tile = id => { const g = inf(id), s = Tokens.state(id), gd = Tokens.gilt(id); return `<button class="uk ${s}${gd ? ' gilt' : ''}" data-uk="${id}" aria-pressed="${id === mt.key}" style="--gc:${g.col}"><span class="im"><img src="${ART['gp-' + g.art]}" alt="" draggable="false">${s === 'lock' ? `<i class="pad">${IC_LOCK}</i>` : s === 'own' ? '<i class="tick">✓</i>' : ''}</span><b>${g.name}</b><small>${s === 'own' ? 'Yours for good' : s === 'free' ? 'Always open' : s === 'now' ? 'Open this climb' : s === 'part' ? `All of it at level ${E.BINGO_ALL}` : `Level ${PROG.games[id]}`}</small></button>`; };
    box.innerHTML = `<div class="mt-two"><div class="uk-a"><div class="uk-g">${ids.map(tile).join('')}</div></div><aside class="mt-p"></aside></div>`; const P = box.querySelector('.mt-p');
    const panel = () => { const id = mt.key, g = inf(id), s = Tokens.state(id), n = Prog.tokens(), gd = Tokens.gilt(id), gold = s === 'own' && all() && !gd, l = PROG.games[id];
      P.innerHTML = `<div class="mp-h"><span class="mp-im gm" style="--gc:${g.col}"><img src="${ART['gp-' + g.art]}" alt=""></span><div><small>${s === 'own' ? 'Yours for good' : s === 'free' ? 'Always open' : id === 'bingo' ? `Every session at level ${E.BINGO_ALL}` : `Opens at level ${l} every climb`}</small><h3>${g.name}</h3></div></div>
        <p class="mp-t">${s === 'own' ? (gd ? 'It’s yours, and it wears a gold sign on the Play screen.' : gold ? 'Every game is yours. A spare token gives this one a gold sign on the Play screen, just for looks.' : id === 'bingo' ? 'All seven sessions, open from the first minute of every climb.' : 'Open from the first minute of every climb.') : id === 'bingo' ? `Two sessions are always open, and five more open on the way to level ${E.BINGO_ALL}. One token keeps all seven open for good.` : s === 'free' ? 'Blackjack is where every climb begins. It needs no token.' : `One token keeps it open for good, from the first minute of every climb${s === 'now' ? '. It’s open now, but it locks again when you prestige' : ''}.`}</p>
        ${s === 'free' || (s === 'own' && !gold) ? `<div class="mp-ok">✓ ${s === 'free' ? 'Always open' : 'Open for good'}</div>` : `<button class="btn-g big" id="uk-go" ${n ? '' : 'disabled'}>${n ? `<img src="${ART['pt-token']}" alt="">${gold ? 'Give it a gold sign' : 'Unlock for good'}` : Prog.pr() ? 'You need an unlock token' : 'Prestige to earn a token'}</button>`}
        <div class="mp-n"><img src="${ART['pt-token']}" alt=""><span><b>${tokensTxt(n)} to spend</b><small>You get one every time you prestige, and four more from the Trail side of the perk tree.</small></span></div>`;
      const b = P.querySelector('#uk-go'); if (b) b.onclick = () => use(id, gold); };
    const pick = id => { mt.key = id; box.querySelectorAll('[data-uk]').forEach(b => b.setAttribute('aria-pressed', b.dataset.uk === id)); panel(); };
    const wire = () => box.querySelectorAll('[data-uk]').forEach(b => b.onclick = () => { Snd.chip(1); pick(b.dataset.uk); });
    const use = (id, gold) => { const from = M.el.querySelector('#mt-tok img'), to = box.querySelector(`[data-uk="${id}"] .im`); if (!Tokens.use(gold ? 'gold:' + id : id)) return; P.querySelector('#uk-go').disabled = true; M.head(); Snd.tone(0, 660, { dur: .12, gain: .05 });
      mtFly(ART['pt-token'], from, to, () => { if (!to.isConnected) return; const b = to.closest('.uk'); b.classList.add('pop'); Snd.burst(0, { f0: 1400, f1: 300, q: 1.2, dur: .22, gain: .22 }); [784, 988, 1319].forEach((f, i) => Snd.tone(.05 + i * .08, f, { dur: .5, gain: .05 })); if (!settings.rm) burst(to, 'gold');
        setTimeout(() => { if (!b.isConnected) return; b.outerHTML = tile(id).replace('class="uk', 'class="uk newly'); wire(); pick(id); toast(gold ? `${inf(id).name} has a gold sign now.` : `${inf(id).name} is open for good.`.replace(/&amp;/g, '&'), true); }, settings.rm ? 0 : 520); }); };
    const steady = () => { const k = mt.key; mtSteady(P, ids, x => { mt.key = x; panel(); }, k); }; wire(); panel(); steady(); return { fit: steady };
  },
  // ----- the 25 ranks and their six-piece sets -----
  ranks(box, M) {
    const pr = Prog.pr(), F = ['Metals', 'Gems', 'Elements', 'Sky', 'Legends']; if (!mt.rank) mt.rank = Math.min(Math.max(1, pr), E.PR_MAX);
    box.innerHTML = `<div class="mt-two"><div class="rk-a"><div class="rk-g">${PR.ranks.map(x => `<button class="rnk${pr >= x.n ? ' got' : ''}${Math.min(pr, E.PR_MAX) === x.n ? ' me' : ''}" data-rank="${x.n}" aria-pressed="${mt.rank === x.n}" style="--c:${x.c};--l:${x.l}" title="${F[x.fam]}"><img src="${ART['pfp-x' + x.n]}" alt="" draggable="false"><b>${esc(x.name)}</b><small>${x.n}</small></button>`).join('')}</div></div><aside class="mt-p"></aside></div>`; const P = box.querySelector('.mt-p');
    const panel = () => { const n = mt.rank, R = E.prRank(n), own = Cos.own(), mine = Cos.mine(), got = pr >= n;
      P.style.cssText = prVars(R); P.innerHTML = `<div class="mp-h"><span class="mp-im"><img src="${prArt('pfp', n)}" alt=""></span><div><small>Prestige ${n}${n === E.PR_MAX ? ' and beyond' : ''} · ${F[R.fam]}</small><h3>${esc(R.name)}</h3></div></div>
        <div class="rk-set">${PR_TYPES.map(k => { const it = prItem(n, k), ok = E.howOK(it.how, own), on = mine[k] === it.id; return `<button class="rkp${ok ? ' ok' : ''}${on ? ' on' : ''}" data-pr="${k}:${it.id}" title="${esc(it.name)}"><span class="rkv">${rwPreview(k, it, true)}</span><small>${on ? 'Wearing' : ok ? PR_KIND[k] : `${IC_LOCK}${PR.at[k] > 1 ? `Level ${PR.at[k]}` : 'Your badge'}`}</small></button>`; }).join('')}</div>
        ${got ? `<button class="btn-g" id="rk-wear">Wear the set</button>` : `<p class="mp-t">The badge is yours when you reach Prestige ${n}. The rest opens at levels 20, 40, 60, 80 and 100 of that climb.</p>`}`;
      const w = P.querySelector('#rk-wear'); if (w) w.onclick = () => { Prestige.wear(n); toast(`Wearing the ${R.name} set.`, true); Snd.chip(1); panel(); };
      P.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { const [k, id] = b.dataset.pr.split(':'); if (k === 'w') rankFx(b.getBoundingClientRect(), n, true); if (!Cos.equip(k, id)) { if (k !== 'w') toast(Cos.how(E.cosItem(k, id)) + ' to earn this.'); return; } Snd.chip(1); panel(); }); };
    box.querySelectorAll('[data-rank]').forEach(b => b.onclick = () => { mt.rank = +b.dataset.rank; Snd.chip(1); box.querySelectorAll('[data-rank]').forEach(x => x.setAttribute('aria-pressed', x === b)); panel(); }); const steady = () => { const k = mt.rank; mtSteady(P, [1, Math.min(pr + 1, 25), Math.max(1, Math.min(pr, 25))], x => { mt.rank = x; panel(); }, k); }; panel(); steady(); return { fit: steady };
  },
};
// what prestiging does, and the button that does it
function mtAsk(M) {
  const n = Prog.pr() + 1, R = E.prRank(n), can = Prestige.can(), P = Prog.perks(), cash = E.startCash(P), lv = E.startLevel(P), wait = Ach.unclaimed().length, el = h('div', 'mt-ask'); el.style.cssText = prVars(R);
  el.innerHTML = `<div class="ma"><div class="ma-h"><img src="${prArt('pfp', n)}" alt=""><div><small>Prestige ${n}</small><h2>${esc(prName(n))}</h2><p>${can ? 'Start over, stronger. This can’t be undone.' : 'Reach level 100, then start over, stronger. As many times as you like.'}</p></div></div>
    <div class="ma-get"><span><img src="${ART['pt-coin']}" alt=""><b>1 perk coin</b><small>for the perk tree</small></span><span><img src="${ART['pt-token']}" alt=""><b>1 unlock token</b><small>keeps a game open</small></span><span><img src="${prArt('pfp', n)}" alt=""><b>New rank</b><small>${n > E.PR_MAX ? 'the number goes up' : 'and its six-piece set'}</small></span></div>
    <div class="ma-two"><div class="lose"><h4>Starts over</h4><ul><li>Your level, back to ${lv}</li><li>Cash and chips, back to ${money(cash)}</li><li>Your Vault, emptied</li><li>Your Altitude Card balance, cleared</li><li>Games you haven’t unlocked for good</li></ul></div><div class="keep"><h4>Stays for good</h4><ul><li>Perks and permanent unlocks</li><li>Every cosmetic, badge and trophy</li><li>Achievements</li><li>Your login streak</li><li>Friends and stats</li></ul></div></div>
    ${can && wait ? `<p class="ma-w">You have ${wait} achievement reward${wait > 1 ? 's' : ''} to claim. Claim ${wait > 1 ? 'them' : 'it'} first if you want to play with that money: it starts over too.</p>` : ''}
    <div class="ma-b">${can ? '<button class="btn-o" id="ma-no">Not yet</button><button class="btn-g big prgo" id="ma-go">Prestige now</button>' : '<button class="btn-g" id="ma-no">Got it</button>'}</div></div>`;
  M.el.appendChild(el); el.onclick = e => { if (e.target === el) el.remove(); }; el.querySelector('#ma-no').onclick = () => el.remove(); const g = el.querySelector('#ma-go');
  if (g) g.onclick = () => { const r = Prestige.go(); if (!r) return; mt.perk = null; M.close(true); prestigeShow(r); };
}
// ---------- the tree itself: rendered art, lit bough by bough as you buy ----------
class TreeView {
  constructor(box, M) {
    this.M = M; this.box = box; this.lit = {}; this.alive = true; this.parts = [];
    box.innerHTML = `<div class="mt-two tr"><div class="tr-a"><div class="tr-st"><img class="tr-off" alt="" draggable="false"><canvas class="tr-on"></canvas><canvas class="tr-fx"></canvas><div class="tr-n"></div></div></div><aside class="mt-p"></aside></div>`;
    this.a = box.querySelector('.tr-a'); this.st = box.querySelector('.tr-st'); this.P = box.querySelector('.mt-p'); for (const b of E.PERKS) this.lit[b.id] = this.goal(b.id); this.gold = Perks.has('gold') ? 1 : 0;
    if (!mt.perk || (mt.perk !== 'root' && !E.PERK_IDS.includes(mt.perk))) mt.perk = this.pickFirst(); this.fit(); this.panel();
    let last = 0; const step = t => { if (!this.alive) return; requestAnimationFrame(step); if (document.hidden || settings.rm || t - last < 32) return; const dt = Math.min(.06, (t - last) / 1000); last = t; this.fx(t, dt); }; requestAnimationFrame(step);
  }
  off() { this.alive = false; }
  count(q) { return Prog.perks().filter(x => x[0] === q && x.length === 2).length; }
  goal(q) { const n = this.count(q); return n === 6 ? 8 : n ? n + .5 : 0; }
  pickFirst() { const L = E.PERK_IDS; return (Prog.coins() && L.find(id => Perks.state(id) === 'can')) || (Prog.perks().length >= 24 ? 'root' : L.find(id => Perks.state(id) !== 'own')) || 'A1'; }
  fit() {
    mtSteady(this.P, ['root', ...E.PERK_IDS], x => { mt.perk = x; this.panel(); }, mt.perk);
    const w = this.a.clientWidth, hh = this.a.clientHeight; if (!w || !hh) return; const lay = w / hh > 1.02 && Math.min(w / 1200, hh / 760) > .4 ? 'L' : 'P', T = this.T = TREE[lay], k = this.k = Math.min(w / T.w, hh / T.h), small = lay === 'L' ? k < .62 : k < .8; this.lay = lay;
    this.st.className = `tr-st ${lay}${small ? ' sm' : ''}`; this.st.style.cssText = `width:${T.w}px;height:${T.h}px;transform:translate(${((w - T.w * k) / 2).toFixed(1)}px,${((hh - T.h * k)).toFixed(1)}px) scale(${k.toFixed(4)})`;
    const lo = lay.toLowerCase(), off = this.st.querySelector('.tr-off'); off.src = ART['ptree-off-' + lo]; const load = n => { const i = new Image(); i.onload = () => this.alive && this.draw(); i.src = ART[`ptree-${n}-${lo}`]; return i; }; this.onI = load('on'); this.goldI = load('gold');
    const z = Math.min(2, devicePixelRatio || 1) * k * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lz')) || 1), cv = this.st.querySelector('.tr-on'), fx = this.st.querySelector('.tr-fx'), q = Math.min(lay === 'L' ? 1.5 : 2.6, Math.max(.5, z)); cv.width = Math.round(T.w * q); cv.height = Math.round(T.h * q); const f = Math.min(1.2, Math.max(.5, k)); fx.width = Math.round(T.w * f); fx.height = Math.round(T.h * f); this.f = f;
    this.map(); this.nodes(); this.draw();
  }
  // every point of the picture knows its bough and how far up it is, so light can climb a bough without touching its neighbours
  map() {
    const T = this.T; if (T.map) return; const s = 4, W = Math.ceil(T.w / s), H = Math.ceil(T.h / s), lab = new Uint8Array(W * H), pos = new Float32Array(W * H), S2 = []; T.line = {};
    'ABCD'.split('').forEach((q, bi) => { const N = T[q], [rx, ry] = T.root, K = this.lay === 'L' ? 1 : .62, ln = [-1.5, -.5, .5, 1.5][bi], d = [N[5][0] - N[4][0], N[5][1] - N[4][1]], dl = Math.hypot(...d), tip = [N[5][0] + d[0] / dl * 62 * K, N[5][1] + d[1] / dl * 62 * K];
      const pts = [[rx + ln * 14 * K, ry + 20 * K, 0], [rx + ln * (Math.abs(ln) > 1 ? 40 : 18) * K, ry - 46 * K, .4], ...N.map((p, i) => [p[0], p[1], i + 1]), [tip[0], tip[1], 7]], out = [];
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], e = pts[Math.min(pts.length - 1, i + 2)]; for (let j = 0; j < 14; j++) { const u = j / 14, u2 = u * u, u3 = u2 * u, f = x => .5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - e[x]) * u2 + (3 * b[x] - a[x] - 3 * c[x] + e[x]) * u3); out.push([f(0), f(1), b[2] + (c[2] - b[2]) * u]); } }
      out.push(pts[pts.length - 1]); T.line[q] = out; for (const p of out) S2.push([p[0] / s, p[1] / s, p[2], bi + 1]); });
    const ty = (T.root[1] - (this.lay === 'L' ? 34 : 20)) / s;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let bd = 1e9, b = 0, t = 0; if (y > ty) { b = 5; t = (H - y) / (H - ty) * .3; } else for (const p of S2) { const dx = p[0] - x, dy = p[1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; b = p[3]; t = p[2]; } } lab[y * W + x] = b; pos[y * W + x] = t; }
    T.map = { W, H, lab, pos };
  }
  draw() { // the lit picture, let through where the light has climbed to
    const T = this.T; if (!T || !T.map || !this.onI || !this.onI.complete || !this.onI.naturalWidth) return; const { W, H, lab, pos } = T.map, cv = this.st.querySelector('.tr-on'), g = cv.getContext('2d'), m = this.mk || (this.mk = document.createElement('canvas')); m.width = W; m.height = H;
    const mg = m.getContext('2d'), im = mg.createImageData(W, H), d = im.data, R = [0, this.lit.A, this.lit.B, this.lit.C, this.lit.D, Math.max(...Object.values(this.lit)) > 0 ? 9 : 0]; for (let i = 0; i < lab.length; i++) { const r = R[lab[i]]; d[i * 4 + 3] = r <= 0 ? 0 : Math.max(0, Math.min(1, (r - pos[i]) / .3 + .5)) * 255; } mg.putImageData(im, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(m, 0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-in'; g.drawImage(this.onI, 0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over';
    if (this.gold > 0 && this.goldI.complete && this.goldI.naturalWidth) { if (this.gold >= 1) { g.clearRect(0, 0, cv.width, cv.height); g.drawImage(this.goldI, 0, 0, cv.width, cv.height); } else { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const og = o.getContext('2d'); for (let i = 0; i < lab.length; i++) d[i * 4 + 3] = Math.max(0, Math.min(1, (this.gold * 8 - pos[i]) / .5)) * 255; mg.putImageData(im, 0, 0); og.drawImage(m, 0, 0, o.width, o.height); og.globalCompositeOperation = 'source-in'; og.drawImage(this.goldI, 0, 0, o.width, o.height); g.drawImage(o, 0, 0); } }
  }
  nodes() {
    const T = this.T, n = this.st.querySelector('.tr-n'), c = Prog.coins(), pr = Prog.pr(), L = Prog.perks();
    n.innerHTML = E.PERKS.map(b => { const top = T[b.id][5]; return `<span class="pk-s" style="left:${top[0]}px;top:${top[1]}px;--c:${b.col}"><b>${b.name}</b><small>${this.count(b.id)} of 6</small></span>` + T[b.id].map(([x, y], i) => { const id = b.id + (i + 1), s = Perks.state(id), I = E.perkInfo(id); return `<button class="pk-n ${s}${i > 3 ? ' hi' : ''}${L.includes('g:' + id) ? ' gilt' : ''}" data-perk="${id}" aria-pressed="${mt.perk === id}" aria-label="${I.name}, ${s === 'own' ? 'yours' : s === 'can' ? 'can be bought' : 'locked'}" style="left:${x}px;top:${y}px;--c:${b.col}"><img src="${ART['pt-' + id]}" alt="" draggable="false">${s === 'lock' ? `<i class="pad">${IC_LOCK}</i>` : ''}<b>${I.name}</b></button>`; }).join(''); }).join('')
      + `<button class="pk-r${c ? ' has' : ''}" data-perk="root" aria-pressed="${mt.perk === 'root'}" aria-label="Your perk coins" style="left:${T.root[0]}px;top:${T.root[1]}px"><img src="${pr ? prArt('pfp', pr) : ART['pt-coin']}" alt="" draggable="false">${c ? `<em>${c}</em>` : ''}</button>`;
    n.querySelectorAll('[data-perk]').forEach(b => b.onclick = () => { Snd.chip(1); this.pick(b.dataset.perk); });
  }
  pick(id) { mt.perk = id; this.st.querySelectorAll('[data-perk]').forEach(b => b.setAttribute('aria-pressed', b.dataset.perk === id)); this.panel(); }
  key(e) { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) { if (e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('button'))) { const b = this.P.querySelector('#pk-go'); if (b && !b.disabled) b.click(); } return; } e.preventDefault(); const id = mt.perk === 'root' ? 'B0' : mt.perk, q = 'ABCD'.indexOf(id[0]) + d[0], n = +id[1] + d[1]; if (n < 1) return this.pick('root'); this.pick('ABCD'[Math.max(0, Math.min(3, q))] + Math.max(1, Math.min(6, n))); }
  now(id) { // what it means for you today, in numbers
    const lv = Prog.level(), P = Prog.perks(), wo = P.filter(x => x !== id), w = wo.concat(id), i = Math.max(1, Math.min(E.STAGES - 1, Stage.high() + 1)); if (id === 'A2') return `At level ${lv}: ${money(E.allowance(lv, w))} an hour instead of ${money(E.allowance(lv, wo))}.`;
    if (id === 'A3') return `Level ${Math.max(2, lv)} pays ${money(E.levelCash(Math.max(2, lv), w))} instead of ${money(E.levelCash(Math.max(2, lv), wo))}.`; if (id === 'B2' || id === 'B5') { const a = E.creditLine(lv, w), b = E.creditLine(lv, wo); return a > b ? `At level ${lv}: a ${big$(a)} line instead of ${big$(b)}.` : ''; }
    if (['B1', 'B3', 'B6'].includes(id)) { const a = E.stageNeed(i, w), b = E.stageNeed(i, wo); return a < b ? `Stage ${i + 1} would ask for ${big$(a)} instead of ${big$(b)}.` : ''; } if (id === 'C4' && P.includes(id)) return `${warmLeft()} of today’s 20 left.`;
    if (id[0] === 'D') { const a = E.sharePay(lv, P); return P.includes(id) && a ? `At level ${lv} your share pays ${money(a)} an hour.${econ.share && econ.share.sum ? ` So far: ${money(econ.share.sum)}.` : ''}` : id === 'D1' ? `At level ${lv} that’s ${money(E.sharePay(lv, w))} an hour.` : ''; } return ''; }
  panel() {
    const id = mt.perk, c = Prog.coins(), pr = Prog.pr(), L = Prog.perks(), own = L.filter(x => x.length === 2).length, P = this.P;
    if (id === 'root') { const g = E.perkOpen(L, 'gold'); P.style.setProperty('--c', '#ffd98a'); P.innerHTML = `<div class="mp-h"><span class="mp-im"><img src="${ART['pt-coin']}" alt=""></span><div><small>${own} of 24 perks</small><h3>${coinsTxt(c)}</h3></div></div>
        <p class="mp-t">${L.includes('gold') ? 'Your tree is finished and golden. A spare coin gilds any perk you like, just for looks.' : g ? 'Every perk is yours. One more coin turns the whole tree to gold.' : 'You get a coin every time you prestige. Each one buys a perk that works on every climb after that.'}</p>${g ? `<button class="btn-g big" id="pk-go" ${c ? '' : 'disabled'}>${c ? `<img src="${ART['pt-coin']}" alt="">Turn the tree gold` : 'You need a perk coin'}</button>` : `<ul class="mp-l"><li>Buy each side from the bottom up.</li><li>Any order works, and 24 prestiges fill the whole tree.</li><li>No perk ever changes the odds of a game.</li></ul>`}`;
      const b = P.querySelector('#pk-go'); if (b) b.onclick = () => this.goldNow(); return; }
    const I = E.perkInfo(id), s = Perks.state(id), prev = I.n > 1 ? E.perkInfo(id[0] + (I.n - 1)) : null, now = this.now(id), gild = s === 'own' && E.perkOpen(L, 'g:' + id) && c > 0; P.style.setProperty('--c', I.bough.col);
    P.innerHTML = `<div class="mp-h"><span class="mp-im ${s}"><img src="${ART['pt-' + id]}" alt=""></span><div><small>${I.bough.name} · ${I.n} of 6</small><h3>${I.name}</h3></div></div>
      <p class="mp-t">${I.text}</p>${now ? `<p class="mp-w">${now}</p>` : ''}${I.more && !(s === 'own' && /^(Buy|Below)/.test(I.more)) ? `<p class="mp-m">${I.more}</p>` : ''}
      ${s === 'own' && !gild ? '<div class="mp-ok">✓ Yours for good</div>' : `<button class="btn-g big" id="pk-go" ${s === 'can' || gild ? '' : 'disabled'}>${gild ? `<img src="${ART['pt-coin']}" alt="">Gild it, just for looks` : s === 'can' ? `<img src="${ART['pt-coin']}" alt="">Get it for 1 coin` : s === 'lock' ? `Get ${prev.name} first` : pr ? 'You need a perk coin' : 'Prestige to earn a coin'}</button>`}
      <div class="mp-bs">${E.PERKS.map(b => `<span style="--c:${b.col}"><b>${b.name}</b><small>${b.line}</small><i>${[1, 2, 3, 4, 5, 6].map(n => `<u${L.includes(b.id + n) ? ' class="on"' : ''}></u>`).join('')}</i></span>`).join('')}</div>`;
    const b = P.querySelector('#pk-go'); if (b) b.onclick = () => this.buy(gild ? 'g:' + id : id);
  }
  buy(id) {
    const r = Perks.buy(id); if (!r) return; const node = id.slice(-2), q = node[0], el = this.st.querySelector(`[data-perk="${node}"]`), b = this.P.querySelector('#pk-go'); if (b) b.disabled = true; this.M.head(); Snd.tone(0, 660, { dur: .12, gain: .05 });
    mtFly(ART['pt-coin'], this.M.el.querySelector('#mt-coin img'), el, () => { if (!this.alive) return; const done = () => { if (!this.alive) return; this.nodes(); this.panel(); const n = this.st.querySelector(`[data-perk="${node}"]`); if (n) n.classList.add('newly'); if (!settings.rm) burst(n, 'gold'); this.pop(node); Snd.burst(0, { f0: 300, f1: 60, q: .6, dur: .5, gain: .3 }); [523, 659, 784, 1047].forEach((f, i) => Snd.tone(i * .07, f, { dur: .7, gain: .05 })); const I = E.perkInfo(node); toast(id.length > 2 ? `${I.name} is gilded.` : r.lv ? `${I.name} is yours: you’re level ${r.lv} now.` : r.more ? `${I.name} is yours, and ${money(r.more)} with it.` : `${I.name} is yours for good.`, true); };
      if (id.length > 2 || settings.rm) { this.lit[q] = this.goal(q); this.draw(); return done(); } this.grow(q, done); });
  }
  grow(q, done) { const a = this.lit[q], b = this.goal(q), t0 = performance.now(), T = 1100; Snd.burst(0, { f0: 200, f1: 1500, q: 1, dur: 1.1, gain: .12, attack: .4 });
    const step = t => { if (!this.alive) return; const u = Math.min(1, (t - t0) / T); this.lit[q] = a + (b - a) * (1 - Math.pow(1 - u, 2)); this.draw(); this.sparks(q, Math.min(6.9, this.lit[q]), 3); if (u < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }
  goldNow() { if (!Perks.buy('gold')) return; this.M.head(); const b = this.P.querySelector('#pk-go'); if (b) b.disabled = true; Snd.jackpot && Snd.jackpot(true); const t0 = performance.now(), T = settings.rm ? 1 : 2600; const step = t => { if (!this.alive) return; this.gold = Math.min(1, (t - t0) / T); this.draw(); for (const q of 'ABCD') this.sparks(q, Math.min(6.9, this.gold * 7), 2, '#ffe08a'); if (this.gold < 1) return requestAnimationFrame(step); this.nodes(); this.panel(); if (!settings.rm) confetti(this.M.el, 120, ['#ffd35a', '#fff0b0', '#ffb82e']); toast('Your tree is gold. You own every perk there is.', true); }; requestAnimationFrame(step); }
  // sparks: they rise along the lit wood, and burst where the light has just arrived
  pt(q, t) { const L = this.T.line[q]; let i = L.findIndex(p => p[2] >= t); if (i < 1) i = i < 0 ? L.length - 1 : 1; const a = L[i - 1], b = L[i], u = (t - a[2]) / Math.max(1e-6, b[2] - a[2]); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
  sparks(q, t, n, c) { const [x, y] = this.pt(q, t), k = this.lay === 'L' ? 1 : .6; for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - .5) * 150 * k, vy: (Math.random() - .7) * 150 * k, l: .5 + Math.random() * .7, a: 0, r: (1.4 + Math.random() * 2.4) * k, c: c || E.PERKS['ABCD'.indexOf(q)].col, g: 120 * k }); }
  pop(id) { const [x, y] = this.T[id[0]][id[1] - 1], c = E.PERKS['ABCD'.indexOf(id[0])].col, k = this.lay === 'L' ? 1 : .6; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, v = (60 + Math.random() * 190) * k; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: .6 + Math.random() * .8, a: 0, r: (1.5 + Math.random() * 3) * k, c: i % 3 ? c : '#fff3cf', g: 90 * k }); } }
  fx(t, dt) {
    const cv = this.st.querySelector('.tr-fx'), g = cv.getContext('2d'), k = this.lay === 'L' ? 1 : .6; if (!this.T || !this.T.line) return; for (const b of E.PERKS) if (this.lit[b.id] > 0 && Math.random() < dt * (this.lay === 'L' ? 5 : 3)) this.parts.push({ q: b.id, t: Math.random() * .6, v: .5 + Math.random() * .5, e: Math.min(6.9, this.lit[b.id]), o: (Math.random() - .5) * 26 * k, l: 99, a: 0, r: (1.1 + Math.random() * 1.7) * k, c: this.gold >= 1 ? '#ffe08a' : b.col, w: Math.random() * 6 });
    g.setTransform(this.f, 0, 0, this.f, 0, 0); g.clearRect(0, 0, this.T.w, this.T.h); g.globalCompositeOperation = 'lighter';
    this.parts = this.parts.filter(p => { p.a += dt; let x, y, o; if (p.q) { p.t += p.v * dt; if (p.t >= p.e) return false; [x, y] = this.pt(p.q, p.t); x += p.o * Math.sin(p.w + p.a * 2.2); y += Math.cos(p.w + p.a * 1.7) * 4 * k; o = Math.min(1, p.a * 2) * Math.min(1, (p.e - p.t) * 2) * (.55 + .45 * Math.sin(p.a * 7 + p.w)); } else { if (p.a > p.l) return false; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .97; x = p.x; y = p.y; o = 1 - p.a / p.l; }
      g.globalAlpha = o * .32; g.fillStyle = p.c; g.beginPath(); g.arc(x, y, p.r * 3.4, 0, 6.3); g.fill(); g.globalAlpha = o; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, p.r * .8, 0, 6.3); g.fill(); return true; }); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
  }
}
