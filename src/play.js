/* =====================================================================
   The Play screen (2.9): pick your stage on the side, tap a game in the middle and you're sitting down.
   A stage asks for one thing, money: your cash and chips together when you sit. Anyone can play any stage they can afford,
   nobody is ever moved to another one, and the stage you picked stays picked until you pick another.
   ===================================================================== */
// What stops this player from sitting at a table right now: null, or { s: a few words for a button, t: the whole sentence }
function cantSit(game, variant, i) {
  const lk = Prog.lock(game, variant), S = E.stageAt(i);
  if (lk) return { s: `Level ${lk.level}`, t: `${pieceOf(game, variant || (game === 'bj' ? 'std' : '')).name} opens at level ${lk.level}. You’re level ${Prog.level()}.` };
  return Stage.can(i) ? null : { s: `Needs ${big$(Stage.need(S.n - 1))}`, t: `Stage ${S.n} needs ${big$(Stage.need(S.n - 1))} in cash and chips. You have ${have$(Stage.worth())}.` };
}
const stageBets = (i, k) => k === 'slot' ? range$(...PROG.slotBands[i]) : range$(PROG.tiers[i].min, PROG.tiers[i].max);
const blinds$ = i => { const t = Poker.PK_TIERS[i]; return `${big$(t.sb)}/${big$(t.bb)}`; };

/* ---------- house rules: every stage has its own; a switch you change stays that way wherever you sit ---------- */
const hasHouse = g => (g.k === 'bj' && (g.v === 'std' || g.v === 'match')) || ['uth', 'tcp', 'craps', 'rou'].includes(g.k);
const houseOf = g => (hasHouse(g) && (settings.house || {})[g.id]) || {};
const rulesFor = (g, i) => Object.assign(presetRules(g.k, i, g.v || undefined), houseOf(g));
function houseHTML(g) {
  const i = Stage.sel(), r = rulesFor(g, i), mine = Object.keys(houseOf(g)).length > 0, tb = (k, T) => seg(k, Object.entries(T).map(([a, t]) => [a, t.name]), r[k]);
  const sw = g.k === 'bj' ? `<div><label>Blackjack pays</label>${seg('bjPays', [[1.5, '3 to 2'], [1.2, '6 to 5']], r.bjPays)}</div><div><label>Dealer on soft 17</label>${seg('h17', [[1, 'Hits'], [0, 'Stands']], r.h17 ? 1 : 0)}</div>
      <div><label>Decks</label>${seg('decks', (g.v === 'match' ? [6, 8] : [1, 2, 6, 8]).map(d => [d, String(d)]), r.decks)}</div><div><label>Double after split</label>${seg('das', [[1, 'Yes'], [0, 'No']], r.das ? 1 : 0)}</div>
      <div><label>Late surrender</label>${seg('surrender', [[1, 'Yes'], [0, 'No']], r.surrender ? 1 : 0)}</div><div><label>Resplit aces</label>${seg('rsa', [[0, 'No'], [1, 'Yes']], r.rsa ? 1 : 0)}</div>`
    : g.k === 'uth' ? `<div class="wide"><label>Trips bonus pays</label>${tb('trips', E.TRIPS_TABLES)}</div>`
    : g.k === 'tcp' ? `<div class="wide"><label>Pair Plus pays</label>${tb('pp', E.PP_TABLES)}</div><div class="wide"><label>6 Card Bonus pays</label>${tb('six', E.SIX_TABLES)}</div>`
    : g.k === 'craps' ? `<div class="wide"><label>Free odds allowed</label>${seg('odds', [[3, '3-4-5×'], [10, '10×'], [100, '100×']], r.odds)}</div>`
    : `<div class="wide"><label>Even-money bets when 0 or 00 comes up</label>${seg('surrender', [[0, 'Lose (standard Las Vegas)'], [1, 'Lose half (Atlantic City surrender)']], r.surrender ? 1 : 0)}</div>`;
  return `<p class="note">${mine ? 'You’re using your own rules for this game, at every stage.' : `These are the rules at Stage ${i + 1}. Change one and it stays that way at every stage.`} They start the next time you sit down.</p>
    <div class="rgrid">${sw}</div>${mine ? '<div class="row end"><button type="button" class="btn-o" id="su-reset">Back to each stage’s own rules</button></div>' : ''}`;
}
const houseTab = g => { const wire = el => { wireSeg(el, (k, v) => { const H = settings.house || (settings.house = {}); H[g.id] = Object.assign({}, H[g.id], { [k]: ['trips', 'pp', 'six'].includes(k) ? v : ['h17', 'das', 'surrender', 'rsa'].includes(k) ? v === '1' : +v }); save(); el.innerHTML = houseHTML(g); wire(el); });
    const rs = el.querySelector('#su-reset'); if (rs) rs.onclick = () => { delete settings.house[g.id]; save(); el.innerHTML = houseHTML(g); wire(el); }; }; return { name: 'House rules', html: () => houseHTML(g), after: wire }; };
const openHouse = g => openModal(`${g.name}: house rules`, [houseTab(g)]);

/* ---------- sitting down ---------- */
function playGame(id, o = {}) {
  const g = gameOf(id) || GAMES_INFO[0], i = Stage.sel(), St = E.stageAt(i), no = cantSit(g.k, g.v, i);
  if (no) { Snd.no && Snd.no(); if (Prog.lock(g.k, g.v) || o.solo) toast(no.t); if (MENU !== 'play') { MENU = 'play'; if (!S.game) showLobby(); } else { const n = $('#st-need'); if (n) { n.classList.remove('bump'); n.offsetWidth; n.classList.add('bump'); } } return; }
  settings.lastGame = g.id; save();
  if (g.k === 'slot') { const lo = PROG.slotBands[i][0];
    if (wallet < lo) { toast(chipsTotal(chips) >= lo ? 'Slots play with cash. Turn some chips back into cash first.' : `The smallest spin here is ${money(lo)}. Claim your allowance or comeback cash first.`); return openCashier(chipsTotal(chips) >= lo ? 1 : 2); }
    closeModal(); return new (slotViewOf(g.v))(g.v, i).mount(); }
  if (g.k === 'poker') return openPoker(1);
  if (g.k === 'bingo') return settings.mode === 'multi' && !o.solo ? openHost(g) : openBingo(i);
  if (Stage.worth() < needFor(g.k, St.min)) { toast(`You need at least ${money(needFor(g.k, St.min))} to play this one. Claim your allowance or comeback cash first.`); return openCashier(2); }
  if (settings.mode === 'multi' && !o.solo) return openHost(g);
  sitDown(g);
}
// Your chips come with you; with none, the dealer asks for a buy-in at the table
function sitDown(g, host) {
  const i = Stage.sel(), [min, max] = LIMITS[g.k][i], rules = Object.assign(rulesFor(g, i), { min, max }), pick = { set: Object.assign({}, chips), cash: 0 };
  settings[g.k] = Object.assign({}, rules); if (g.v) { settings[g.k + 'Variant'] = g.v; if (g.k === 'bj') settings.bjVariant = g.v; } save(); closeModal();
  if (host) Net.startHost({ game: g.k, isPublic: host.pub, limitIdx: i, name: `${profile().name}’s ${g.name}`, rules }, pick); else Net.startSolo(g.k, rules, pick);
}
function openHost(g) {
  let pub = settings.hostPub !== false; const i = Stage.sel(), S = E.stageAt(i);
  openModal('Host a table', [{ name: 'Host', html: () => `${setHero(g)}<p class="hs-s">${stageCoin(S.look)}<span><b>Stage ${S.n} · ${S.name}</b><small>${g.k === 'bingo' ? tileSub(g, i) : `Bets ${stageBets(i, g.k)}`}</small></span></p>
      <div class="hs-opt" role="radiogroup" aria-label="Who can join">${[[1, 'Public', 'Anyone who can play this stage can sit down'], [0, 'Private', 'Friends join with your code']].map(([v, b, t]) => `<button type="button" role="radio" aria-checked="${!!v === pub}" class="${!!v === pub ? 'on' : ''}" data-pub="${v}"><b>${b}</b><small>${t}</small></button>`).join('')}</div>
      <div class="su-foot"><p class="note">${g.k === 'bingo' ? 'Up to eight players. You pick your paper together.' : 'Up to five players. You sit down first.'}</p><button class="btn-g" id="hs-go">Open the table</button></div>`,
    after: el => { el.querySelector('#st-how').onclick = () => openHow(g);
      el.querySelectorAll('[data-pub]').forEach(b => b.onclick = () => { pub = b.dataset.pub === '1'; settings.hostPub = pub; save(); Snd.chip(1); el.querySelectorAll('[data-pub]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
      el.querySelector('#hs-go').onclick = () => { if (g.k !== 'bingo') return sitDown(g, { pub }); closeModal(); Party.open(i, { pub, win: !pub }); }; } }]);
}

/* ---------- the screen ---------- */
// L: a computer or a tablet on its side · P: held upright · S: a phone on its side. The page is drawn at one size and zoomed to fit (--pz).
const playLay = () => { const w = innerWidth, h = innerHeight; return w / h < .85 && w < 1100 ? 'P' : h <= 520 && w < 1000 ? 'S' : w <= 860 && h > w * .7 ? 'P' : 'L'; };
function playZoom(L) { const y = playLay(), w = innerWidth, h = innerHeight, cl = (a, v, b) => Math.max(a, Math.min(b, v)); return y === 'P' ? cl(.7, Math.min(w / 390, h / 640), 2.2) : y === 'S' ? cl(.92, h / 390, 1.3) : cl(.55, Math.min(w / 1500, h / 860), 4); }
// The room you're about to walk into, behind the menu; it fades from one stage's room to the next
const PlayRoom = {
  i: -1,
  set(i) { const LB = $('#lobby'); let el = LB.querySelector(':scope > .mp-room'); if (!el) { el = h('div', 'mp-room'); el.setAttribute('aria-hidden', 'true'); LB.insertBefore(el, LB.querySelector(':scope > .mscr')); this.i = -1; }
    if (this.i === i) return; this.i = i; const im = h('img'); im.alt = ''; im.src = ART['room-' + E.stageAt(i).look]; el.appendChild(im);
    (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { if (this.i !== i) return im.remove(); im.classList.add('on'); setTimeout(() => { [...el.children].forEach(x => x !== el.lastChild && x.remove()); }, 800); }); },
};
// The floor's five doors (Danny, Dec 27: "a screen that says blackjack, poker, carnival, bingo, and slots, then show the games within"). Carnival is what
// casinos call their other table games; roulette stands there too. A door with one game behind it takes you straight to that game.
const DOORS = [
  { k: 'bj', name: 'Blackjack', line: 'Five ways to play 21', col: '#0f7a4a', art: ['free', 'ddm', 'bj'] },
  { k: 'poker', name: 'Poker', line: 'Texas Hold’em with real players', col: '#0f8088', art: ['poker'] },
  { k: 'carn', name: 'Carnival', line: 'Card games against the dealer, and roulette', col: '#6a2cc8', art: ['uth', 'smt', 'rou'] },
  { k: 'bingo', name: 'Bingo', line: 'Real paper, and you daub it yourself', col: '#1c4fb8', art: ['bingo'] },
  { k: 'slots', name: 'Slots', line: 'Seven machines, each with its own bonus', col: '#b8502a', art: ['dragon', 'blow', 'peak'] },
];
const doorOf = g => g.k === 'bj' || g.k === 'poker' || g.k === 'bingo' ? g.k : g.k === 'slot' ? 'slots' : 'carn', behind = k => GAMES_INFO.filter(g => doorOf(g) === k), doors = () => DOORS.filter(d => behind(d.k).length);
let playDoor = null; // which door you're behind: null = looking at the doors
const openDoor = k => { playDoor = k && behind(k).length > 1 ? k : null; renderLobby(); };
let playAll = null; // the join list: this stage only, or every stage (null = this stage if anything is open there)
const liveAt = i => (Net.list || []).filter(t => (t.tier | 0) === i).length;
function railHTML() {
  const sel = Stage.sel(), hi = Stage.high(), w = Stage.worth(), join = settings.mode === 'join';
  return PROG.tiers.map((S, i) => { const T = TIERS[S.look], far = !Stage.can(i), n = join ? liveAt(i) : 0;
    return `<div class="ps-rw${i === sel ? ' on' : ''}${far ? ' far' : ''}" style="--tr:${T.trim}"><span class="ps-ln u${i === 9 ? ' x' : i < hi ? ' lit' : ''}"></span><span class="ps-ln d${i === 0 ? ' x' : far ? '' : ' lit'}"></span>
      <button class="ps-stg" data-stage="${i}" aria-pressed="${i === sel}" aria-label="Stage ${S.n}, ${S.name}, bets ${stageBets(i)}${far ? `, needs ${big$(Stage.need(S.n - 1))}` : ''}">${stageCoin(S.look)}
        <span class="ps-sign"><img src="${ART['felt-' + S.look]}" alt="" draggable="false"><span class="sa"><b>Stage ${S.n}</b><small>${S.name}</small></span><span class="sr"><b>${stageBets(i)}</b><small>${n ? `${n} open` : far ? `Needs ${big$(Stage.need(S.n - 1))}` : ''}</small></span>
          <span class="in"><b>Stage ${S.n}<i>${S.name}</i></b><span class="ps-kv"><span>Tables</span><em>${stageBets(i)}</em></span><span class="ps-kv"><span>Slots</span><em>${stageBets(i, 'slot')}</em></span><span class="ps-kv xp"><span>XP you earn</span><em>×${S.mult}</em></span>
            <span class="ps-kv">${!S.need ? '<span>Open to everyone</span>' : far ? `<span>Needs ${big$(Stage.need(S.n - 1))}</span><em>You have ${have$(w)}</em>` : `<span>To sit down</span><em>${big$(Stage.need(S.n - 1))}</em>`}</span>${far ? `<span class="ps-meter"><i style="width:${Math.max(2, Math.min(100, Math.floor(w / Stage.need(S.n - 1) * 100)))}%"></i></span>` : ''}</span></span>
        <small class="mn">${big$(S.min)}${n ? '<u></u>' : ''}</small></button></div>`; }).reverse().join('');
}
function headHTML() { const i = Stage.sel(), S = E.stageAt(i), k = playDoor === 'slots' && settings.mode !== 'join' ? 'slot' : '';
  return `<img src="${ART['felt-' + S.look]}" alt="" draggable="false"><div><b>Stage ${S.n}</b><small>${S.name}</small></div><div class="sx"><small class="bt">${k ? 'Spins' : 'Bets'} ${stageBets(i, k)}</small><small class="xm">XP ×${S.mult}</small><small>${!S.need ? 'Open to everyone' : Stage.can(i) ? `${big$(Stage.need(S.n - 1))} to sit down` : `Needs ${big$(Stage.need(S.n - 1))}`}</small></div>`; }
function needHTML() { // you can look at every stage; the ones you can't afford yet say what they need
  const i = Stage.sel(), S = E.stageAt(i), w = Stage.worth(), hi = Stage.high(), v = econ.savings || 0; if (Stage.can(i)) return '';
  const left = Stage.need(i) - w, up = left >= 1e6 ? '$' + Math.ceil(left / 1e4) / 100 + 'M' : left >= 1e4 ? '$' + Math.ceil(left / 100) / 10 + 'K' : money(Math.ceil(left));
  return `<div class="ps-need" id="st-need"><h2>Stage ${S.n} needs ${big$(Stage.need(S.n - 1))}</h2><p>That’s cash and chips together. You have ${have$(w)}, so there’s ${left >= 1e9 ? big$(left) : up} to go. ${hi ? `Stages 1 to ${hi + 1} are` : 'Stage 1 is'} yours to play right now.${v > 0 && w + v >= Stage.need(i) ? ` Your Vault has ${have$(v)}: take some out to sit here.` : ''}</p>
    <div class="row">${v > 0 && w + v >= Stage.need(i) ? '<button class="btn-o" id="nd-bank">Open the Bank</button>' : ''}<button class="btn-g" id="nd-go">Go to Stage ${hi + 1}</button></div></div>`; }
const tileSub = (g, i, short) => g.k === 'bingo' ? `${short ? '' : 'Packs '}${range$(PROG.tiers[i].min * 4, PROG.tiers[i].min * 13)}` : g.k === 'poker' ? `${short ? '' : 'Blinds '}${blinds$(i)}` : stageBets(i, g.k);
function renderPlay(L) {
  const mode = ['multi', 'join'].includes(settings.mode) ? settings.mode : 'solo', lv = Prog.level(), lay = playLay(), wide = lay === 'L', join = mode === 'join', i = Stage.sel();
  const z = playZoom(), sh = lay === 'P' && innerHeight / z < 780; if (playDoor && !behind(playDoor).length) playDoor = null; const D = join ? null : DOORS.find(d => d.k === playDoor);
  const nx = Math.min(...GAMES_INFO.map(tileLevel).filter(l => l > lv));
  const tile = g => { const need = tileLevel(g), lk = lv < need, nxt = lk && need === nx;
    return `<article class="ps-tile${lk ? ' lkd' : ''}${nxt ? ' nxt' : ''}${Tokens.gilt(g.id) ? ' gilt' : ''}" style="--gc:${g.col}"><button class="ps-go" ${lk ? `data-locked="${need}"` : `data-play="${g.id}"`} aria-label="${lk ? `${g.name}, opens at level ${need}` : `Play ${g.name}`}">
      <span class="ps-im"><img src="${ART['gp-' + g.art]}" alt="" draggable="false"></span><span class="ps-tx"><b>${g.name}</b><small data-sub="${lk ? '' : g.id}">${lk ? (nxt ? `Next, at level ${need}` : `Level ${need}`) : tileSub(g, i, sh)}</small><em>${gameLine(g)}</em></span></button>
      <button class="ps-nfo" data-odds="${g.id}" title="Rules and odds" aria-label="How to play ${g.name}">${SM_IC.info}</button></article>`; };
  const page = d => { const G = behind(d.k), n = G.length, cols = lay === 'P' ? 2 : lay === 'S' ? (n > 5 ? 4 : 5) : n > 8 ? 5 : n === 5 || n === 6 || n === 9 ? 3 : 4;
    return `<div class="ps-shelf n${n}${n > 5 ? ' rowy' : ''}${lay === 'P' && n % 2 ? ' odd' : ''}" style="--cols:${cols}" data-page="${d.k}">${G.map(tile).join('')}</div>`; };
  const door = d => { const G = behind(d.k), one = G.length === 1 && G[0], lows = Math.min(...G.map(tileLevel)), lk = lv < lows, open = G.filter(g => lv >= tileLevel(g)).length, what = lk ? `Opens at level ${lows}` : one ? tileSub(one, i, lay !== 'L') : open < G.length ? `${open} of ${G.length} open` : `${G.length} games`;
    return `<button class="ps-door${lk ? ' lkd' : ''}" style="--gc:${d.col}" ${one ? (lk ? `data-locked="${lows}"` : `data-play="${one.id}"`) : `data-door="${d.k}"`} aria-label="${d.name}: ${what}"><span class="im t${d.art.length}">${d.art.map(a => `<img src="${ART['gp-' + a]}" alt="" draggable="false">`).join('')}</span><span class="tx"><b>${d.name}</b><em>${d.line}</em><small${one && !lk ? ` data-sub="${one.id}"` : ''}>${what}</small></span></button>`; };
  const chipsRow = join ? `<div class="ps-cats" role="group" aria-label="Which tables"><button class="ps-cat" data-all="0">This stage</button><button class="ps-cat" data-all="1">All stages</button></div>` : '';
  const modes = `<div class="ps-modes" role="tablist">${[['solo', wide || lay === 'P' ? 'Single player' : 'Solo'], ['multi', wide || lay === 'P' ? 'Host online' : 'Host'], ['join', `<i class="ld"></i>${wide || lay === 'P' ? 'Join a table' : 'Join'}`]].map(([m, n]) => `<button class="ps-mode${mode === m ? ' on' : ''}" data-mode="${m}" aria-pressed="${mode === m}">${n}</button>`).join('')}</div>`;
  L.innerHTML = `<div class="lob sum m3 m-play st-${lay}${sh ? ' sh' : ''}" style="--pz:${z.toFixed(4)};--tr:${TIERS[E.stageAt(i).look].trim}">${menuNav(true).replace('<div class="sm-sp"></div>', lay === 'S' ? modes + '<div class="sm-sp"></div>' : '<div class="sm-sp"></div>')}
    ${wide ? `<div class="mp-top">${modes}${chipsRow || `<span class="ps-in">${D ? D.line : ''}</span>`}</div>` : lay === 'P' ? modes : ''}
    <div class="st-main"><nav class="ps-rail" aria-label="Pick your stage">${railHTML()}</nav>
      <div class="ps-side">${wide ? '' : `<div class="ps-hd">${headHTML()}</div>${chipsRow}`}
        ${join ? onlineHTML() : `<section class="mp-pages${wide ? ' wide' : ''}${D ? '' : ' doors'}" id="floor" aria-label="${D ? D.name : mode === 'multi' ? 'Host a table' : 'Games'}">${D ? page(D) : `<div class="ps-doors n${doors().length}">${doors().map(door).join('')}</div>`}</section>`}<div id="st-nw">${join ? '' : needHTML()}</div></div></div></div>`;
  PlayRoom.set(i);
  { const bk = L.querySelector('#lback'); if (D) { bk.querySelector('b').textContent = D.name; bk.setAttribute('aria-label', 'Back to all kinds of games'); } bk.onclick = () => { if (D) { Snd.chip(1); openDoor(null); } else goMenu('home'); }; }
  L.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { settings.mode = b.dataset.mode; playAll = null; save(); renderLobby(); });
  const F = L.querySelector('.mp-pages'), head = () => { const d = L.querySelector('.ps-hd'); if (d) d.innerHTML = headHTML(); };
  L.querySelectorAll('[data-door]').forEach(b => b.onclick = () => { Snd.chip(1); openDoor(b.dataset.door); });
  const dim = () => { if (F) F.classList.toggle('no', !Stage.can(Stage.sel())); }; dim();
  const wireNeed = () => { const g = L.querySelector('#nd-go'), b = L.querySelector('#nd-bank'); if (g) g.onclick = () => pick(Stage.high()); if (b) b.onclick = () => openBank(); }; wireNeed();
  // another stage: only what changes with it is redrawn, so the games stay put and the signs grow and shrink
  const pick = i2 => { if (i2 === Stage.sel()) return; Stage.pick(i2); playAll = null; Snd.chip(1); L.querySelectorAll('.ps-stg').forEach(b => { const on = +b.dataset.stage === i2; b.closest('.ps-rw').classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    L.querySelector('.m-play').style.setProperty('--tr', TIERS[E.stageAt(i2).look].trim); head(); L.querySelectorAll('[data-sub]').forEach(s => { if (s.dataset.sub) s.textContent = tileSub(gameOf(s.dataset.sub), i2, s.closest('.ps-door') ? lay !== 'L' : sh); });
    L.querySelector('#st-nw').innerHTML = join ? '' : needHTML(); wireNeed(); dim(); PlayRoom.set(i2); if (join) renderOnline(); };
  L.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => pick(+b.dataset.stage));
  L.querySelectorAll('[data-play]').forEach(b => b.onclick = () => playGame(b.dataset.play));
  L.querySelectorAll('[data-locked]').forEach(b => b.onclick = () => { Snd.no && Snd.no(); toast(`This opens at level ${b.dataset.locked}. You’re level ${Prog.level()}: win rounds to earn XP.`); });
  L.querySelectorAll('[data-odds]').forEach(b => b.onclick = () => openHow(gameOf(b.dataset.odds)));
  L.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { playAll = b.dataset.all === '1'; Snd.chip(1); renderOnline(); });
  wireOnline(L);
}
let playWas = ''; addEventListener('resize', () => { if (MENU !== 'play' || S.game || $('#lobby').classList.contains('hidden')) return; const k = playLay() + playZoom().toFixed(3); if (k === playWas || /INPUT/.test(document.activeElement.tagName)) return; /* a phone's keyboard also resizes the page */ playWas = k; renderLobby(); });

/* ---------- live tables ---------- */
function onlineHTML() {
  const ok = DESKTOP || WEB || TEST || settings.server;
  return `<section class="online" aria-label="Live tables"><div class="onl-row"><div class="joinbox"><input id="jcode" maxlength="6" placeholder="Join code" autocapitalize="characters" spellcheck="false" aria-label="Join code"><button class="btn-g" id="jjoin"${ok ? '' : ' disabled'}>Join</button></div><span class="onl-status" id="onl-status"></span><button class="linkbtn" id="lrefresh">Refresh</button></div>
    ${ok ? '' : '<p class="note">Online tables run in the desktop app. Download it from the GitHub releases page.</p>'}<div id="onl-list" class="ps-list"></div></section>`;
}
function renderOnline() {
  const st = $('#onl-status'); if (!st) return; const s = Net.conn ? Net.status : 'offline';
  st.textContent = Net.conn && Net.conn.fatal ? Net.conn.fatal : { offline: 'Not connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', waking: 'Waking the casino server (up to a minute)…', online: 'Online' }[s] || s; st.className = 'onl-status ' + s;
  const i = Stage.sel(), all = playAll == null ? !liveAt(i) : playAll; document.querySelectorAll('[data-all]').forEach(b => b.classList.toggle('on', (b.dataset.all === '1') === all));
  { const r = $('#lobby .ps-rail'); if (r && r.dataset.live !== String((Net.list || []).map(t => t.tier))) { r.dataset.live = String((Net.list || []).map(t => t.tier)); r.querySelectorAll('.ps-stg').forEach(b => { const k = +b.dataset.stage, n = liveAt(k), sm = b.querySelector('.sr small'), mn = b.querySelector('.mn'); sm.textContent = n ? `${n} open` : Stage.can(k) ? '' : `Needs ${big$(E.stageNeed(k))}`; mn.innerHTML = big$(PROG.tiers[k].min) + (n ? '<u></u>' : ''); }); } }
  const list = $('#onl-list'); if (!list) return; if (s !== 'online') { list.innerHTML = '<p class="note">Tables that other players have open show up here once you’re connected.</p>'; return; }
  const ts = (Net.list || []).filter(t => all || (t.tier | 0) === i).sort((a, b) => (b.tier | 0) - (a.tier | 0));
  list.innerHTML = ts.length ? ts.map(t => { const k = t.tier | 0, S = E.stageAt(k), g = pieceOf(t.game, t.variant || (t.game === 'bj' ? 'std' : '')), pk = t.game === 'poker', no = cantSit(t.game, t.variant, k), full = pk ? !t.open : t.seated >= t.seats;
    return `<div class="ps-lt">${stageCoin(S.look)}<img src="${ART['gp-' + g.art]}" alt="" draggable="false"><div class="t"><b>${esc(t.name)}</b><small>${g.name} · ${pk ? `${t.humans} player${t.humans === 1 ? '' : 's'}${t.bots ? ` and ${t.bots} regular${t.bots === 1 ? '' : 's'}` : ''}` : t.game === 'bingo' ? `${t.seated} of ${t.seats} here, ${t.busy ? 'playing' : 'picking paper'}` : `${t.seated} of ${t.seats} seated`}</small><small>Stage ${S.n} · ${pk ? `Blinds ${blinds$(k)}` : t.game === 'bingo' ? Bingo.sessOf(t.sess).name : stageBets(k)}</small></div><button class="${no || full ? 'btn-o' : 'btn-g'}" data-join="${esc(t.id)}"${full && !no ? ' disabled' : ''}>${no ? no.s : full ? 'Full' : 'Join'}</button></div>`; }).join('')
    : `<div class="ps-none"><h3>${all ? 'No tables open right now' : 'No tables open at this stage'}</h3><p>Host one and other players can find it here.</p><button class="btn-g" id="chost">Host a table</button></div>`;
  { const c = list.querySelector('#chost'); if (c) c.onclick = () => { settings.mode = 'multi'; save(); renderLobby(); }; }
  list.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { const t = Net.list.find(x => x.id === b.dataset.join); if (!t) return; const no = cantSit(t.game, t.variant, t.tier | 0); if (no) { Snd.no && Snd.no(); return toast(no.t); }
    if (t.game === 'poker') return pokerBuyIn(t); Net.join({ id: t.id, name: t.name, game: t.game, min: t.min, max: t.max }); });
}
function wireOnline(L) {
  if (!L.querySelector('.online')) return; const jc = L.querySelector('#jcode');
  L.querySelector('#jjoin').onclick = () => { const code = jc.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 6) { toast('Join codes are 6 letters and numbers.'); jc.focus(); return; } Net.join({ code, name: 'Table ' + code }); };
  jc.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') L.querySelector('#jjoin').click(); });
  L.querySelector('#lrefresh').onclick = () => { Net.online().send({ t: 'list' }); };
  if (DESKTOP || WEB || TEST || settings.server) { const ask = () => { const c = Net.online(); if (Net.status === 'online') c.send({ t: 'list' }); }; ask(); clearInterval(wireOnline.t); wireOnline.t = setInterval(() => { if (!$('#onl-list') || S.game) return clearInterval(wireOnline.t); if (!document.hidden) ask(); }, 6000); } // the list keeps itself up to date while you look at it
  renderOnline();
}

/* ---------- poker: open a table at your stage, or buy in at someone else's ---------- */
const pkOK = () => { if (!(WEB || DESKTOP || TEST || settings.server)) { toast('Poker tables run on the casino server: play in the desktop app or the web version.'); return false; } if (Net.status !== 'online') { Net.online(); toast('Connecting to the casino…', true); } return true; };
const pkBuy = i => { const t = Poker.PK_TIERS[i]; return Math.floor(Math.max(t.min, Math.min(t.max, pkHave(), t.bb * 100))); };
function pokerBuyIn(t) { // t = a table from the list or a friend's table (at.code)
  if (!pkOK()) return; const i = t.tier | 0, T = Poker.PK_TIERS[i], have = pkHave(), no = cantSit('poker', '', i); if (no) return toast(no.t);
  if (have < T.min) return toast(`The smallest buy-in here is ${money(T.min)}. You have ${money(have)}.`); const top = Math.min(T.max, have);
  openModal(`Join ${esc(t.name)}`, [{ name: 'Buy in', html: () => `${setHero(gameOf('poker'))}<p class="hs-s">${stageCoin(T.look)}<span><b>Stage ${i + 1} · ${T.name}</b><small>Blinds ${blinds$(i)}</small></span></p><p class="note">Buy in for ${money(T.min)} to ${money(top)}, from your chips first, then cash.</p><div class="su-foot pkfoot"><label>Buy-in<input id="pjb" type="number" inputmode="numeric" min="${T.min}" max="${top}" value="${pkBuy(i)}"></label><button class="btn-g" id="pjgo">Take a seat</button></div>`,
    after: tb => { tb.querySelector('#st-how').onclick = () => openHow(gameOf('poker')); tb.querySelector('#pjb').addEventListener('keydown', e => e.stopPropagation()); tb.querySelector('#pjgo').onclick = () => { const a = +tb.querySelector('#pjb').value || 0; if (a < T.min || a > top) return toast(`Choose between ${money(T.min)} and ${money(top)}.`);
      const pk = pkPick(a); if (!pk) return toast('You don’t have that much.'); closeModal(); Net.seat(pk, Net.online(), Object.assign({ t: 'join' }, t.code ? { code: t.code } : { id: t.id })); toast('Finding a seat…', true); }; } }]);
}
function openPoker() {
  if (!pkOK()) return; const i = Stage.sel(), T = Poker.PK_TIERS[i], have = pkHave(), st = Object.assign({ bots: 4, pub: true, name: '' }, settings.pk || {}), top = Math.min(T.max, have), near = (Net.list || []).filter(t => t.game === 'poker' && t.open && (t.tier | 0) === i);
  openModal("Texas Hold'em Poker", [{ name: 'Open a table', html: () => `${setHero(gameOf('poker'))}<p class="hs-s">${stageCoin(T.look)}<span><b>Stage ${i + 1} · ${T.name}</b><small>Blinds ${blinds$(i)} · Buy in ${big$(T.min)} to ${big$(T.max)}</small></span></p>
      ${near.length ? `<h4>Open right now at this stage</h4><div class="tlist">${near.slice(0, 3).map(t => `<div class="trow"><div><b>${esc(t.name)}</b><span>${t.humans} player${t.humans === 1 ? '' : 's'}${t.bots ? ` and ${t.bots} regular${t.bots === 1 ? '' : 's'}` : ''} · ${t.open} seat${t.open === 1 ? '' : 's'} free</span></div><button class="btn-o" data-pjoin="${esc(t.id)}">Join</button></div>`).join('')}</div><h4>Or open your own</h4>` : ''}
      <label class="fld">Computer players (the casino's regulars): <output id="pbotsv">${st.bots}</output><input id="pbots" type="range" min="0" max="5" value="${st.bots}"></label>
      <details class="adv"><summary>Name and who can join</summary><label class="fld">Table name<input id="pname" maxlength="32" value="${esc(st.name)}" placeholder="${esc(curSave().name)}'s table"></label>
      <label class="chk"><input type="checkbox" id="ppub"${st.pub ? ' checked' : ''}> List it so anyone can join (otherwise friends join with the code)</label></details>
      <p class="note" id="pbuynote">${have < T.min ? `You need at least ${money(T.min)} for this table (you have ${money(have)} in chips and cash).` : `Between ${money(T.min)} and ${money(top)}. Paid from your chips first, then cash.`}</p><div class="su-foot pkfoot"><label>Buy-in<input id="pbuy" type="number" inputmode="numeric" value="${pkBuy(i)}"></label><button class="btn-g" id="pgo">Open the table</button></div>`,
    after: tb => { tb.querySelector('#st-how').onclick = () => openHow(gameOf('poker')); tb.querySelectorAll('input').forEach(x => x.addEventListener('keydown', e => e.stopPropagation()));
      tb.querySelectorAll('[data-pjoin]').forEach(b => b.onclick = () => pokerBuyIn(Net.list.find(x => x.id === b.dataset.pjoin) || near.find(x => x.id === b.dataset.pjoin)));
      tb.querySelector('#pbots').oninput = e => { st.bots = +e.target.value; tb.querySelector('#pbotsv').textContent = st.bots; };
      tb.querySelector('#pgo').onclick = () => { const a = m2(+tb.querySelector('#pbuy').value || 0); st.pub = tb.querySelector('#ppub').checked; st.name = tb.querySelector('#pname').value.trim(); settings.pk = st; save();
        if (a < T.min || a > T.max) return toast(`The buy-in is ${money(T.min)} to ${money(T.max)}.`); const pk = pkPick(a); if (!pk) return toast(`You don’t have ${money(a)} in chips and cash.`);
        closeModal(); Net.seat(pk, Net.online(), { t: 'create', game: 'poker', name: st.name || `${curSave().name}'s table`, isPublic: st.pub, limitIdx: i, rules: { bots: st.bots } }); toast(Net.status === 'online' ? 'Opening your table…' : 'Connecting to the casino server…', true); }; } }]);
}
