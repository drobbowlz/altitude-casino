"""Phone tables (2.1): on phones held upright (full screen and with Safari's bars) and sideways, and on a desktop:
 - a full eight-seat poker table: seats, cards, bets, pot, board, dealer button and your cards never cover each other,
   while betting and at a showdown with every hand turned up; poker cards keep their shape (98:138) and have no overlay;
 - a full blackjack table where players split: the split hands being played stay readable;
 - the controls stay small, every button is on screen, and the menu holds what left the top bar;
 - the full screen button goes full screen, and explains the Home Screen way on an iPhone.
   python3 test/phone_tables.py [folder for screenshots]"""
import asyncio, pathlib, shutil, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8842; fails = 0; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
VIEWS = {'upright': (390, 844), 'upright with browser bars': (390, 664), 'small phone': (360, 600), 'sideways': (844, 390), 'desktop': (1440, 900)}
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)
POKER = r"""(mode) => {
  const { PokerView, profile, S } = window.__casino, me = profile().pid, names = ['You', 'Big Slick Sam', 'Rosa', 'Hollywood Hank', 'Maya', 'Old Man Pete', 'Nightshift Nora', 'Dmitri'];
  const seats = names.map((n, i) => ({ pid: i ? 'bot' + i : me, name: n, avatar: { c: i, i: i + 2 }, lvl: 10 + i * 9, stack: [412.5, 1980, 88, 640, 12450, 305, 210, 77][i], bot: i % 2 == 1, connected: true, sitout: false, cos: { b: 'none', t: 'none', n: i === 3 ? 'gold' : 'classic' } }));
  const show = mode === 'showdown', B = [12, 25, 6, 33, 47], hole = [11, 24];
  const hand = { n: 1, button: +mode.slice(-1) || 0, sbSeat: 3, bbSeat: 4, board: B, street: 1, done: false, pot: 236, bets: show ? Array(8).fill(0) : [1310, 1240, 1240, 1125, 1240, 1125, 1240, 1240], dealt: Array(8).fill(true), folded: Array(8).fill(false), allin: Array(8).fill(false), hole, cur: show ? -1 : 0, shown: {},
    turn: show ? null : { seat: 0, toCall: 115, high: 125, minTo: 210, maxTo: 422.5, canRaise: true, pot: 751 } };
  const v = new PokerView({ send() {}, status: 'online', pid: me }, { table: { name: "Danny's table", code: 'ABCD', isPublic: true, rules: { look: 'main', tierName: 'Main Floor', sb: 1, bb: 2 } }, you: me, seats, hand, button: 2, chat: [], hist: [] });
  if (S.game) S.game.destroy(); document.querySelector('#lobby').classList.add('hidden'); v.mount();
  const st = document.createElement('style'); st.textContent = '*{transition:none!important;animation:none!important}'; document.head.appendChild(st);
  if (show) { [hole, [0, 13], [1, 14], [2, 15], [3, 16], [4, 17], [5, 18], [7, 20]].forEach((c, i) => { v.hand.shown[i] = c; v.cardEl[i].classList.add('shown'); v.cardEl[i].innerHTML = c.map(x => v.cardHTML(x, 'up')).join(''); }); v.setPot(12360, [{ amt: 9000 }, { amt: 3360 }]); }
  else ['', 'Call $1,240', 'Fold', 'Raise $1,125', 'Call $1,240', 'All in', 'Check', 'Call $1,240'].forEach((t, i) => { if (t) { v.bubble(i, t, 'call'); clearTimeout(v.seatEl[i].querySelector('.pact')._t); } });
  const R = e => { const r = e.getBoundingClientRect(); return r.width && r.height ? [r.left, r.top, r.right, r.bottom] : null; }, U = es => { const rs = es.map(R).filter(Boolean); return rs.length ? [Math.min(...rs.map(r => r[0])), Math.min(...rs.map(r => r[1])), Math.max(...rs.map(r => r[2])), Math.max(...rs.map(r => r[3]))] : null; };
  const T = []; const add = (what, seat, r) => { if (r) T.push({ what, seat, r }); };
  for (let i = 0; i < 8; i++) { const s = v.seatEl[i], cs = [...v.cardEl[i].children];
    add('name label', i, R(s.querySelector('.pinfo'))); if (!show || !i) add('avatar', i, R(s.querySelector('.pav')));
    for (const c of cs) add('cards', i, R(c)); if (!show) { add('bet', i, U([...v.betEl[i].querySelectorAll('.stack>*'), v.betEl[i].querySelector(':scope>span')])); } }
  v.board.querySelectorAll('.pcard').forEach(c => add('board', -1, R(c))); add('pot', -2, U([...v.potEl.querySelectorAll('.stack>*'), v.potEl.querySelector('b')])); if (!v.dbtn.classList.contains('hidden')) add('dealer button', -3, R(v.dbtn));
  const s = v.scale, bad = [];
  for (let a = 0; a < T.length; a++) for (let b = a + 1; b < T.length; b++) { const A = T[a], B2 = T[b]; if (A.seat === B2.seat) continue;
    const w = Math.min(A.r[2], B2.r[2]) - Math.max(A.r[0], B2.r[0]), h = Math.min(A.r[3], B2.r[3]) - Math.max(A.r[1], B2.r[1]); if (w > 5 * s + 1 && h > 5 * s + 1) bad.push(`${A.what} ${A.seat} / ${B2.what} ${B2.seat} (${w.toFixed(0)}x${h.toFixed(0)})`); }
  for (const x of T) if (x.r[0] < -3 || x.r[2] > innerWidth + 3) bad.push(`${x.what} ${x.seat} off screen`);
  if (show) for (let i = 1; i < 8; i++) { const n = R(v.seatEl[i].querySelector('.ps')); for (const c of v.cardEl[i].children) { const r = R(c); if (Math.min(r[3], n[3]) - Math.max(r[1], n[1]) > 2 && Math.min(r[2], n[2]) - Math.max(r[0], n[0]) > 2) { bad.push(`seat ${i}: its cards cover its chip count`); break; } } }
  const shapes = [...v.el.querySelectorAll('.pcard')].map(c => { const cs = getComputedStyle(c), b = getComputedStyle(c, '::before'); return { k: c.offsetHeight / c.offsetWidth, m: cs.minHeight, over: b.content !== 'none' && b.content !== 'normal' }; });
  const btn = [...v.el.querySelectorAll('.pkdeck button,.pkbar button')].filter(b => b.offsetParent).map(b => [b.dataset.k, R(b)]).filter(([k, r]) => r[0] < -1 || r[2] > innerWidth + 1 || r[1] < -1 || r[3] > innerHeight + 1).map(x => x[0]);
  return { bad: [...new Set(bad)], shape: shapes.every(x => Math.abs(x.k - 138 / 98) < .06 && !x.over), n: shapes.length, off: btn, card: Math.round(v.cardEl[0].children[0].offsetWidth * s) };
}"""
SPLIT = r"""(n) => {
  const S = window.__casino.S, g = S.game, me = g.me, mine = g.seats.indexOf(me); const seats = [0, 1, 2, 3, 4].map(i => i === mine ? me : 'p' + i);
  seats.forEach((p, i) => { if (p !== me) g.players.set(p, { pid: p, name: 'Player ' + i, avatar: { c: i, i: i + 3 }, chips: 500, lvl: 12, connected: true }); });
  const st = document.createElement('style'); st.textContent = '.hand{transition:none!important}'; document.head.appendChild(st);
  g.seats = seats; g.phase = 'turn'; g.hands.flat().forEach(h => g.removeHandUI(h)); g.hands = [[], [], [], [], []]; g.dealerCards.forEach(c => c.remove()); g.dealerCards = [];
  g.snap.round = { spots: seats.map((p, i) => ({ hands: Array.from({ length: i === mine ? n : i === (mine + 1) % 5 ? 3 : 1 }, (_, j) => ({ bet: 25, cards: j % 2 ? [7, 20, 33] : [7, 20] })) })), dealer: [12, null] };
  const out = {}; g.renderAll();
  for (const who of ['mine', 'theirs']) { const seat = who === 'mine' ? mine : (mine + 1) % 5; g.turn = { pid: seats[seat], seat, hand: 0, acts: { hit: true, stand: true, double: true, split: true } }; g.controls(); g.refocus();
    const rs = g.hands[seat].map(h => h.cards.map(c => c.getBoundingClientRect())); out[who] = Math.min(...rs.flat().map(r => r.width));
    out[who + 'Clear'] = rs.every((h, i) => !i || h[0].left > rs[i - 1][0].left + 14); out[who + 'On'] = rs.flat().every(r => r.left > -2 && r.right < innerWidth + 2); }
  const cs = g.hands.map(h => h.flatMap(x => x.cards.map(c => c.getBoundingClientRect())));
  out.totals = g.hands.every((h, i) => h.length !== 1 || (() => { const r = h[0].tot.getBoundingClientRect(); return r.left > -1 && r.right < innerWidth + 1 && cs.every((o, j) => j === i || g.hands[j].length > 1 || o.every(c => Math.min(c.right, r.right) - Math.max(c.left, r.left) < 3 || Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top) < 3)); })());
  const hud = document.querySelector('.ui .hud').getBoundingClientRect(), pan = document.querySelector('.ui .panel').getBoundingClientRect();
  out.chrome = (hud.width * hud.height + pan.width * pan.height) / (innerWidth * innerHeight); out.off = [...document.querySelectorAll('.ui .panel.playing .act, .ui .hud>.hb')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length;
  return out; }"""
async def main():
    srv = subprocess.Popen([shutil.which('node'), 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            async def page(w, h, **kw):
                ctx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 1000, is_mobile=w < 1000, **kw); pg = await ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
                await pg.add_init_script("if(!localStorage.getItem('altcasino.saves')){localStorage.setItem('altcasino.wallet','5000');localStorage.setItem('altcasino.a2hs','true')}")
                await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(1500); return pg
            for name, (w, h) in VIEWS.items():
                pg = await page(w, h)
                await pg.evaluate(POKER, 'betting0'); await pg.wait_for_timeout(400)  # let the first draw settle
                for mode in ['betting' + str(i) for i in range(8)] + ['showdown']:
                    r = await pg.evaluate(POKER, mode); await pg.wait_for_timeout(150)
                    if SHOTS and mode in ('betting2', 'showdown'): await pg.screenshot(path=f'{SHOTS}/{name.replace(" ", "-")}-{mode}.png')
                    if r['bad'] or r['off'] or not r['shape'] or mode in ('betting2', 'showdown'): ok(not r['bad'] and not r['off'] and r['shape'], f"{name}: poker {mode}: nothing overlaps, buttons on screen, {r['n']} cards the right shape, yours {r['card']} px wide" + (' | ' + '; '.join(r['bad'][:6]) if r['bad'] else '') + (f" | off: {r['off']}" if r['off'] else ''))
                await pg.context.close(); pg = await page(w, h)
                await pg.evaluate("openSetup({game:'bj',mode:'solo'})"); await pg.wait_for_timeout(300); await pg.evaluate("document.querySelector('#su-sit').click()")
                try: await pg.wait_for_selector('#bc-amt', timeout=6000)  # the buy-in sheet comes up once you're seated
                except Exception: pass
                if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '500'); await pg.evaluate("document.querySelector('#bc-go').click()"); await pg.wait_for_timeout(1200)
                for n in (2, 3, 4):
                    r = await pg.evaluate(SPLIT, n)
                    if SHOTS: await pg.wait_for_timeout(700); await pg.screenshot(path=f'{SHOTS}/{name.replace(" ", "-")}-split{n}.png')
                    ok(min(r['mine'], r['theirs']) >= 40 and r['mineClear'] and r['theirsClear'] and r['mineOn'] and r['theirsOn'] and r['totals'] and not r['off'], f"{name}: a full blackjack table, {n} split hands: yours {r['mine']:.0f} px wide, a neighbour's {r['theirs']:.0f} px ({r})")
                if w < 1000: ok(r['chrome'] < .36, f"{name}: the bars and buttons take {r['chrome'] * 100:.0f}% of the screen")
                if w < 1000:
                    await pg.locator('.ui .hud>.hmw>[data-k="menu"]').tap(); await pg.wait_for_timeout(200)
                    m = await pg.evaluate("(() => { const m = document.querySelector('.ui .hmenu'), r = m.getBoundingClientRect(); return { items: [...m.children].filter(b => b.offsetParent).map(b => b.dataset.k), on: r.left > -1 && r.right < innerWidth + 1 && r.bottom < innerHeight + 1 }; })()")
                    ok(m['on'] and {'promos', 'sess', 'emote', 'coach', 'sound', 'full', 'settings'} <= set(m['items']), f"{name}: the menu fits and holds the extras ({', '.join(m['items'])})")
                    if SHOTS: await pg.screenshot(path=f'{SHOTS}/{name.replace(" ", "-")}-menu.png')
                ok(not pg.errs, f'{name}: no page errors {pg.errs[:2]}'); await pg.context.close()
            pg = await page(390, 844); await pg.locator('#lfull').tap(); await pg.wait_for_timeout(700)
            ok(await pg.evaluate("!!document.fullscreenElement"), 'the menu’s full screen button goes full screen'); await pg.locator('#lfull').tap(); await pg.wait_for_timeout(500)
            ok(not await pg.evaluate("!!document.fullscreenElement"), 'and back'); await pg.context.close()
            ctx = await b.new_context(viewport={'width': 390, 'height': 664}, has_touch=True, is_mobile=True, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'); pg = await ctx.new_page()
            await pg.add_init_script("Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false});Object.defineProperty(Document.prototype,'webkitFullscreenEnabled',{get:()=>false});if(!localStorage.getItem('altcasino.saves')){localStorage.setItem('altcasino.wallet','5000');localStorage.setItem('altcasino.a2hs','true')}")
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(1500); await pg.locator('#lfull').tap(); await pg.wait_for_timeout(400)
            ok(await pg.locator('#modal .fsteps li').count() == 3, 'an iPhone gets the Add to Home Screen steps'); 
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/iphone.png')
            await b.close()
    finally: srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
