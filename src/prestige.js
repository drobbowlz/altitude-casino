/* =====================================================================
   Prestige (2.8): at level 100 you can go back to level 1 for a new rank. Rules and numbers: E.PRESTIGE (engine.js); pictures: art/ranks.js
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

// ---------- prestiging ----------
const Prestige = {
  can() { return !!SLOT && Prog.level() >= E.LEVEL_MAX; },
  // the next piece of this climb's set: { k, it, l } or null
  next(n = Prog.pr(), lv = Prog.level()) { if (!n || n > E.PR_MAX) return null; for (const k of PR_TYPES) if (PR.at[k] > lv) return { k, it: prItem(n, k), l: PR.at[k] }; return null; },
  go() {
    if (!this.can()) return null; if (S.game || escrow()) { toast('Leave your table first, then prestige.'); return null; }
    if (Ach.unclaimed().length) Ach.claim(); // the XP and cash waiting on this climb are paid on this climb
    LevelUp.q.length = 0; const n = Prog.pr() + 1, prize = E.prPrize(n);
    econ.pr = n; econ.xpLife = (econ.xpLife || 0) + (econ.xp || 0); econ.xp = 0; econ.msPaid = []; (econ.prLog || (econ.prLog = [])).push([Date.now(), econ.xpLife]);
    creditWallet(prize); const T = Ach.T(); T.c['climb.pr'] = n; Chal.relevel(); Ach.check(); Cos.scan(true); save(); Prog.sendLvl(); renderXP(); if (DESKTOP) pushSave(true);
    return { n, prize };
  },
  wear(n) { for (const k of PR_TYPES) if (Cos.has(k, 'x' + n)) Cos.equip(k, 'x' + n); },
};
// the ceremony: your level runs back down the mountain, the badge lands, and what you've won is laid out
function prestigeShow({ n, prize }) {
  const R = E.prRank(n), el = h('div', `prcel f${R.fam}`); el.style.cssText = prVars(R); const over = n > E.PR_MAX;
  el.innerHTML = `<div class="prc-bg"></div><div class="prc-rays"></div><div class="prc-lv"><small>Level</small><b>100</b></div>
    <div class="prc-in"><span class="eyebrow">Prestige ${n}</span><div class="prc-em"><i></i><img src="${prArt('pfp', n)}" alt=""></div><h2>${esc(prName(n))}</h2><p>${over ? 'Past the top of the mountain, and still climbing.' : 'A new rank, and a new climb.'}</p>
      <div class="prc-win"><span class="w"><small>Prize</small><b>${prBig(prize)}</b></span><span><small>XP</small><b>+${Math.round((E.prXp(n) - 1) * 100)}%</b></span><span><small>Cash rewards</small><b>+${Math.round((E.prCash(n) - 1) * 100)}%</b></span><span><small>New key</small><b><i class="ky">${PR_KEY}</i>1</b></span></div>
      ${over ? '' : `<div class="prc-set"><small>Your ${esc(R.name)} set, on the way up</small><div>${PR_TYPES.slice(1).map(k => `<span>${rwPreview(k, prItem(n, k), true)}<em>Level ${PR.at[k]}</em></span>`).join('')}</div></div>`}
      <div class="prc-b"><button class="btn-o" id="pr-key">Use your key</button><button class="btn-g big" id="pr-go">Start climbing</button></div></div>`;
  document.body.appendChild(el); const num = el.querySelector('.prc-lv b'), t0 = performance.now(), fast = settings.rm, T = fast ? 10 : 1700; let last = 100; Snd.burst(0, { f0: 900, f1: 120, q: .7, dur: 1.7, gain: .16, attack: .05 });
  const step = now => { if (!el.isConnected) return; const u = Math.min(1, (now - t0) / T), v = Math.round(100 - 99 * (1 - Math.pow(1 - u, 2.2))); if (v !== last) { last = v; num.textContent = v; if (v % 4 === 0) Snd.tone(0, 220 + v * 7, { dur: .05, gain: .035, type: 'triangle' }); } if (u < 1) return requestAnimationFrame(step);
    el.classList.add('on'); Snd.burst(0, { f0: 180, f1: 45, q: .5, dur: .9, gain: .4 }); [523, 659, 784, 1047, 1319].forEach((f, i) => Snd.tone(.12 + i * .09, f, { dur: .9, gain: .05 })); Snd.jackpot && setTimeout(() => el.isConnected && Snd.jackpot(true), 500); confetti(el, 120, [R.c, R.l, '#ffffff', R.c, '#ffd35a']);
    setTimeout(() => { const b = el.querySelector('.prc-em'); if (b && el.isConnected && !fast) rankFx(b.getBoundingClientRect(), n, true); }, 650); };
  requestAnimationFrame(step); const done = f => { el.classList.add('out'); setTimeout(() => { el.remove(); MENU = MENU === 'title' ? 'home' : MENU; renderLobby(); Ach.show(); if (f) f(); }, 380); };
  el.querySelector('#pr-go').onclick = () => done(); el.querySelector('#pr-key').onclick = () => done(() => openPrestige(2));
}
const prBig = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(v % 1e9 ? 1 : 0) + 'B' : v >= 1e6 ? '$' + Math.round(v / 1e6) + 'M' : money(v);
const PR_KEY = '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="4.6"/><path d="M11.4 11.4L20 20M16.6 16.6l2.6-2.6M13.9 13.9l1.9-1.9"/></svg>';
function askPrestige() {
  const n = Prog.pr() + 1, R = E.prRank(n), over = n > E.PR_MAX;
  openModal('Prestige', [{ name: 'Prestige', html: () => `<div class="prask f${R.fam}" style="${prVars(R)}"><img src="${prArt('pfp', n)}" alt=""><div><span class="eyebrow">Prestige ${n}</span><h2>${esc(prName(n))}</h2><p>${prBig(E.prPrize(n))} prize, one key, +${Math.round((E.prXp(n) - E.prXp(n - 1)) * 100)}% XP and +${Math.round((E.prCash(n) - E.prCash(n - 1)) * 100)}% cash rewards for good${over ? '' : `, and the six-piece ${esc(R.name)} set to climb for`}.</p></div></div>
      <div class="prtwo"><div class="lose"><h4>Goes back to the start</h4><ul><li>Your level: 100 to 1</li><li>Games and stakes lock again until you climb back to them${Prog.keys().length ? ' (not the ones you opened with keys)' : ''}</li></ul></div>
      <div class="keep"><h4>Yours to keep</h4><ul><li>All your cash, chips and Vault</li><li>Your Altitude Card</li><li>Every reward, trophy and achievement</li><li>Friends, stats and your login streak</li></ul></div></div>
      <div class="row end"><button class="btn-o" id="pa-no">Not yet</button><button class="btn-g big prgo" id="pa-go">Prestige now</button></div>`,
    after: el => { el.querySelector('#pa-no').onclick = () => openPrestige(0); el.querySelector('#pa-go').onclick = () => { const r = Prestige.go(); if (!r) return; closeModal(); prestigeShow(r); }; } }]);
}
// ---------- the Prestige screen ----------
let prSel = 0; // the rank being looked at in the list
function prSetHTML(n, lv, cur) { // the six pieces of a rank, with the level each opens at
  const own = Cos.own(); return `<div class="prset">${PR_TYPES.map(k => { const it = prItem(n, k), ok = E.howOK(it.how, own), on = Cos.mine()[k] === it.id; return `<button class="prp${ok ? ' ok' : ''}${on ? ' on' : ''} prp-${k}" data-pr="${k}:${it.id}" title="${esc(it.name)}"><span class="prv">${rwPreview(k, it, true)}</span><b>${k === 't' ? 'Title' : esc(PR_KIND[k])}</b><small>${on ? 'Wearing' : ok ? 'Tap to wear' : `${IC_LOCK}Level ${PR.at[k]}`}</small></button>`; }).join('')}</div>`;
}
function prRankHTML() {
  const pr = Prog.pr(), I = Prog.info(), lv = I.level, n = Math.max(1, pr), R = E.prRank(n), can = Prestige.can(), nx = E.prRank(pr + 1), over = pr > E.PR_MAX, at = PR_TYPES.map(k => PR.at[k]).filter(l => l > 1), pct = I.max ? 100 : (lv - 1 + I.into / I.need) / 99 * 100;
  return `<div class="prh f${R.fam}${pr ? '' : ' none'}" style="${prVars(R)}"><i class="prrays"></i><div class="pre"><img src="${prArt('pfp', n)}" alt=""></div><div class="prt"><span class="eyebrow">${pr ? `Prestige ${pr}` : 'Your first rank'}</span><h2>${esc(pr ? prName(pr) : R.name)}</h2>
      ${pr ? `<div class="prb"><span><small>XP</small><b>+${Math.round((E.prXp(pr) - 1) * 100)}%</b></span><span><small>Cash rewards</small><b>+${Math.round((E.prCash(pr) - 1) * 100)}%</b></span><button data-keys><small>Keys to use</small><b>${E.keysLeft(econ.keys, pr)}</b></button></div>` : '<p>Reach level 100, then prestige: go back to level 1 with everything you own, a new rank and boosts that never go away. You can do it as many times as you like.</p>'}</div></div>
    <div class="prtr"><div class="prtr-h"><b>${can ? 'You made it to level 100' : `This climb: level ${lv} of 100`}</b><small>${can ? 'Ready when you are' : `${(E.xpToReach(100) - (econ.xp || 0)).toLocaleString('en-US')} XP to the top`}</small></div>
      <div class="prline" style="--p:${pct.toFixed(1)}%"><i></i>${at.map(l => `<u class="${lv >= l ? 'on' : ''}" style="left:${(l - 1) / 99 * 100}%"><b>${l}</b></u>`).join('')}</div>
      ${pr && !over ? prSetHTML(pr, lv, true) : `<p class="note">${over ? 'You wear the last designed rank. Every prestige from here still pays a prize, a key and bigger boosts.' : 'Each rank has six rewards of its own. The badge is yours at once, and the rest open at levels 20, 40, 60, 80 and 100 of that climb.'}</p>`}</div>
    <div class="prnx" style="${prVars(nx)}"><img src="${prArt('pfp', pr + 1)}" alt=""><span><small>Next: Prestige ${pr + 1}</small><b>${esc(prName(pr + 1))}</b><em>${prBig(E.prPrize(pr + 1))} prize · 1 key · +${Math.round((E.prXp(pr + 1) - E.prXp(pr)) * 100)}% XP</em></span><button class="btn-g big prgo" id="pr-ask" ${can ? '' : 'disabled'}>${can ? 'Prestige' : 'At level 100'}</button></div>`;
}
function prListHTML() {
  const pr = Prog.pr(), sel = prSel || Math.min(Math.max(1, pr), E.PR_MAX), R = E.prRank(sel), F = ['Metals', 'Gems', 'Elements', 'Sky', 'Legends'];
  return `<div class="prdet f${R.fam}" style="${prVars(R)}"><div class="prd-h"><img src="${prArt('pfp', sel)}" alt=""><span><small>Prestige ${sel}</small><b>${esc(R.name)}</b><em>${prBig(E.prPrize(sel))} prize · XP +${Math.round((E.prXp(sel) - 1) * 100)}% · cash rewards +${Math.round((E.prCash(sel) - 1) * 100)}%</em></span>${pr >= sel ? `<button class="btn-o sm" data-wear="${sel}">Wear the set</button>` : ''}</div>${prSetHTML(sel)}</div>
    ${F.map((f, i) => `<h4>${f}</h4><div class="prgrid">${PR.ranks.filter(x => x.fam === i).map(x => `<button class="prr${pr >= x.n ? ' got' : ''}${Math.min(pr, E.PR_MAX) === x.n ? ' me' : ''}${sel === x.n ? ' sel' : ''}" data-rank="${x.n}" style="--c:${x.c};--l:${x.l}"><img src="${ART['pfp-x' + x.n]}" alt="" loading="lazy"><b>${esc(x.name)}</b><small>${x.n}</small></button>`).join('')}</div>`).join('')}
    <div class="prinf"><b>∞</b><span><b>26 and beyond</b><small>There’s no last prestige. You stay Immortal with your number beside it, and every one still pays a key, a bigger prize (${prBig(PR.prize)} × your number) and more XP and cash.</small></span></div>`;
}
const keyInfo = id => { const m = /^tier:(\d)$/.exec(id); if (m) { const T = PROG.tiers[+m[1]]; return { name: T.name, sub: `${T.mult}× XP tables, slots and poker`, img: ART['gp-s' + m[1]], l: T.level }; } const [k, v] = id.split(':'), g = pieceOf(k, v || ''); return { name: g ? g.name : id, sub: g ? gameLine(g) : '', img: g ? ART['gp-' + g.art] : '', l: PROG.games[id] }; };
function prKeysHTML() {
  const pr = Prog.pr(), mine = Prog.keys(), left = E.keysLeft(econ.keys, pr);
  return `<div class="prky"><i class="ky">${PR_KEY}</i><div><b>${left} key${left === 1 ? '' : 's'} to use</b><p>Every prestige gives you a key. A key opens a game for good: it stays open at level 1 on every climb after. High Roller takes 2 keys, Mega 3 and the Presidential Suite 5.</p></div></div>
    <div class="prkg">${E.keyList().map(id => { const i = keyInfo(id), c = E.keyCost(id), has = mine.includes(id), m = /^tier:([23])$/.exec(id), need = m && !mine.includes('tier:' + (m[1] - 1)), ok = !has && !need && left >= c; return `<button class="prk${has ? ' has' : ''}${ok ? '' : ' no'}" data-key="${id}" ${has ? 'disabled' : ''}><img src="${i.img}" alt="" loading="lazy"><span><b>${i.name}</b><small>${has ? 'Open for good ✓' : need ? `Open ${PROG.tiers[m[1] - 1].name} first` : `Opens at level ${i.l}`}</small></span>${has ? '' : `<em>${c}<i class="ky">${PR_KEY}</i></em>`}</button>`; }).join('')}</div>`;
}
const prHowHTML = () => `<ul class="prhow"><li><b>Climb to level 100, then prestige.</b> Your level goes back to 1 and the games lock again. Your money, chips, card, rewards, achievements and friends all stay.</li>
  <li><b>Every level pays.</b> Each time you level up you get cash: ${money(E.levelCash(10, Prog.pr()))} at level 10, ${money(E.levelCash(50, Prog.pr()))} at level 50, ${money(E.levelCash(100, Prog.pr()))} at level 100. Milestone prizes pay again on every climb.</li>
  <li><b>Boosts add up and never go away.</b> +25% XP and +10% on every cash reward for each prestige. At Prestige 4 you level twice as fast, and at Prestige 25 more than seven times as fast. After 25 it’s +5% XP and +2% cash each time.</li>
  <li><b>A better allowance.</b> It never drops below a level ${PR.floor} allowance for each prestige you have, so at Prestige 10 you always get at least the level 40 amount.</li>
  <li><b>25 ranks, six rewards each.</b> A badge, title, nameplate, picture frame, profile background and win effect. The badge is yours at once; the rest open at levels 20, 40, 60, 80 and 100 of that climb.</li>
  <li><b>Miss nothing.</b> Prestige again before you’ve collected a set? You need level 100 to prestige, so every set is always finished.</li></ul>`;
function openPrestige(tab = 0) {
  if (!SLOT) return; const wireSet = (el, redraw) => el.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { const [k, id] = b.dataset.pr.split(':'); if (k === 'w') rankFx(b.getBoundingClientRect(), +id.slice(1), true); if (!Cos.equip(k, id)) { if (k !== 'w') toast(Cos.how(E.cosItem(k, id)) + ' to earn this.'); return; } Snd.chip(1); redraw(); });
  const again = i => { const p = document.querySelector('#modal .tb'), y = p ? p.scrollTop : 0; if (!p) return; p.innerHTML = tabs[i].html(); tabs[i].after(p); p.scrollTop = y; };
  const tabs = [
    { name: 'Your rank', html: prRankHTML, after: el => { const b = el.querySelector('#pr-ask'); if (b) b.onclick = askPrestige; const k = el.querySelector('[data-keys]'); if (k) k.onclick = () => openPrestige(2); wireSet(el, () => again(0)); } },
    { name: 'All ranks', html: prListHTML, after: el => { el.querySelectorAll('[data-rank]').forEach(b => b.onclick = () => { prSel = +b.dataset.rank; Snd.chip(1); again(1); const p = document.querySelector('#modal .tb'); if (p) p.scrollTo({ top: 0, behavior: 'smooth' }); }); const w = el.querySelector('[data-wear]'); if (w) w.onclick = () => { Prestige.wear(+w.dataset.wear); toast('Wearing the set.', true); again(1); }; wireSet(el, () => again(1)); } },
    { name: 'Keys', html: prKeysHTML, after: el => el.querySelectorAll('[data-key]').forEach(b => b.onclick = () => { if (b.disabled) return; const id = b.dataset.key, i = keyInfo(id), c = E.keyCost(id), left = E.keysLeft(econ.keys, Prog.pr()), m = /^tier:([23])$/.exec(id); if (m && !Prog.keys().includes('tier:' + (m[1] - 1))) return toast(`Open ${PROG.tiers[m[1] - 1].name} first.`); if (left < c) return toast(left ? `That takes ${c} keys. You have ${left}.` : 'You get a key every time you prestige.');
        if (!b.classList.contains('ask')) { el.querySelectorAll('.ask').forEach(x => again(2)); const q = document.querySelector(`#modal [data-key="${id}"]`); q.classList.add('ask'); q.querySelector('small').textContent = `Tap again to open it for good`; return; }
        econ.keys = Prog.keys().concat(id); save(); Prog.sendLvl(); Snd.jackpot && Snd.jackpot(false); burst(b, 'gold'); toast(`${i.name.replace(/&amp;/g, '&')} is open for good.`, true); setTimeout(() => again(2), 260); }) },
    { name: 'Rules', html: prHowHTML, after: () => {} } ];
  openModal('Prestige', tabs, tab);
}
