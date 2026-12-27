"""Three players at one table through a real local server: create, join by code, play, chat, disconnect/reconnect."""
import asyncio, subprocess, time, json, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = (ROOT / 'dist/index.html').as_uri()
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
GAME, _, VARIANT = (sys.argv[1] if len(sys.argv) > 1 else 'bj').partition('-')  # e.g. bj-free, bj-match, bj-dx
AUTO = """window.__auto && clearInterval(window.__auto); window.__auto = setInterval(() => { const g = window.__casino.game; if (!g || g.pumping || g.q.length) return;
  if (!g.inRound() && g.game === 'craps') { const L = g.myLay(); if (!g.myPending() && g.seats.includes(g.me) && Math.random() < 0.6) { g.sel = 25; if (g.cs.point == null && !L.pass) g.place('pass'); else if (g.cs.point != null) { g.maxOdds(); if (!L.p8) g.place('p8', 12); if (Math.random() < 0.3) g.place('come'); } else g.place('field'); }
    if (!g._ready && !g.iAmReady()) { g._ready = 1; setTimeout(() => { g._ready = 0; }, 1500); g.press(g.isShooter() ? 'roll' : 'ready'); } return; }
  if (!g.inRound()) { if (!g.myPending() && g.seats.includes(g.me)) { if (g.last && g.game !== 'bac') g.press('rebet'); else if (g.game === 'bac') { g.sel = 25; g.place(Math.random() < 0.5 ? 'player' : 'banker'); g.sel = 5; for (const k of g.keysOn().slice(3)) if (Math.random() < 0.4) g.place(k); } else if (g.game === 'rou') { g.sel = 25; g.place(['red', 'black', 'doz:2', 'col:1'][Math.random() * 4 | 0]); g.sel = 5; g.place('n:' + (Math.random() * 38 | 0)); g.place('c:' + [1, 5, 14, 26][Math.random() * 4 | 0]); }
    else if (g.game === 'bj') { const i = g.seats.indexOf(g.me), ks = g.sideKeys(); g.sel = 25; g.addChip(i); if (ks.length) { g.sel = 5; for (const k of ks) if (Math.random() < 0.5 && (k !== 's3' || (g.sides[i] || {}).tri)) g.addSide(i, k); } } else { g.sel = 25; g.clickBet(g.seats.indexOf(g.me), 'ante'); } }
    else if (g.myPending() && !g._ready) { g._ready = 1; g.press(g.game === 'rou' ? 'spin' : 'deal'); } return; }
  g._ready = 0;
  if (g.phase === 'insurance' && !g.insDone && g.btns && g.btns.noins) g.press('noins');
  if (g.phase === 'turn' && g.turn && g.turn.pid === g.me) { const a = g.advice(); g.press(g.game === 'bj' ? a : a.act); } }, 350);"""
async def main():
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': '8799', 'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    time.sleep(0.8)
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pages = []
        for i, (name, w, hgt) in enumerate([('Danny', 1440, 900), ('Maya', 1440, 900), ('Theo', 430, 900)]):
            ctx = await b.new_context(viewport={'width': w, 'height': hgt})
            await ctx.add_init_script(f"if (!localStorage.getItem('altcasino.saves')) {{ localStorage.setItem('altcasino.settings', JSON.stringify({{server:'ws://127.0.0.1:8799/ws', speed:0.6, mode:'join'}})); localStorage.setItem('altcasino.wallet', '5000'); localStorage.setItem('altcasino.profile', JSON.stringify({{pid:'p{name.lower()}0000000000', secret:'{name}-secret-secret-secret', name:'{name}', avatar:{{c:{i+1}, i:{i*2}}}}})); }}")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e, n=name: errs.append(f'{n}: {e}'))
            await pg.goto(URL); await pg.wait_for_timeout(1500)
            pages.append((name, ctx, pg))
        d = pages[0][2]
        st = await d.inner_text('#onl-status'); print('Danny status:', st)
        await d.click('[data-mode="multi"]'); await d.wait_for_timeout(300); await d.evaluate("i=>__casino.floor(i)", f'{GAME}{":" + VARIANT if VARIANT else ""}'); await d.click(f'[data-play="{GAME}{":" + VARIANT if VARIANT else ""}"]'); await d.wait_for_timeout(300)
        await d.wait_for_timeout(1); await d.click('#hs-go'); await d.wait_for_timeout(1300); await d.fill('#bc-amt', '1500'); await d.click('#bc-go'); await d.wait_for_timeout(1500)
        code = await d.evaluate('window.__casino.game && window.__casino.game.t.code'); print('table code', code)
        for name, ctx, pg in pages[1:]:
            await pg.fill('#jcode', code); await pg.click('#jjoin'); await pg.wait_for_timeout(1500); await pg.fill('#bc-amt', '1000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
        await d.wait_for_timeout(800)
        for name, ctx, pg in pages:
            print(name, 'sees seats', await pg.evaluate('window.__casino.game.seats.map(s => s && s.slice(1,6))'))
        await pages[1][2].evaluate("window.__casino.game.toggleChat(true)"); await pages[1][2].fill('#chatin', 'Good luck everyone!'); await pages[1][2].press('#chatin', 'Enter')
        await d.wait_for_timeout(600); await d.screenshot(path=f'{SHOTS}/mp_{GAME}_seated.png')
        print('Danny got chat:', await d.evaluate("[...document.querySelectorAll('#chatlog .cm')].map(e=>e.textContent)"))
        for name, ctx, pg in pages: await pg.evaluate(AUTO)
        shot = 0
        for k in range(90):
            await d.wait_for_timeout(1000)
            ph = await d.evaluate('window.__casino.game.phase')
            if ph == 'turn' and shot < 2:
                shot += 1; await d.screenshot(path=f'{SHOTS}/mp_{GAME}_turn{shot}.png'); await pages[2][2].screenshot(path=f'{SHOTS}/mp_{GAME}_phone{shot}.png')
            if k == 30:  # Theo drops his connection mid-game and comes back
                theo = pages[2][2]; await theo.evaluate("window.__casino.game.conn.ws.close()"); print('Theo disconnected')
            if k == 36: print('Theo status after reconnect:', await pages[2][2].evaluate('window.__casino.game.conn.status'))
        await pages[1][2].evaluate('clearInterval(window.__auto)'); await d.wait_for_timeout(400)
        for name, ctx, pg in pages:
            info = await pg.evaluate("(() => { const g = window.__casino.game; return { chips: g.myChips(), seats: g.seats.filter(Boolean).length, players: g.players.size, phase: g.phase, rounds: window.__casino.stats()[g.game] } })()")
            print(name, 'chips', info['chips'], 'players', info['players'], 'phase', info['phase'])
        # chip colors: what Danny has on the felt must look the same on everyone's screen
        for name, ctx, pg in pages: await pg.evaluate('clearInterval(window.__auto)')
        for attempt in range(4): # the others may have pressed Ready already: if the betting timer sweeps Danny's bet away, try the next hand
          for _ in range(90):
            if not await d.evaluate('window.__casino.game.inRound() || window.__casino.game.pumping'): break
            await d.wait_for_timeout(500)
          await d.evaluate("""(() => { const g = window.__casino.game; if (g.myPending()) return; if (g.game === 'craps') { g.sel = 5; g.place('field'); g.sel = 1; g.place('field'); return; }
          if (g.game === 'bac') { g.sel = 25; g.place('player'); g.sel = 5; g.place('player'); return; } if (g.game === 'rou') { g.sel = 25; g.place('red'); g.sel = 1; g.place('red'); return; }
          if (g.game === 'bj') { const i = g.seats.indexOf(g.me); g.sel = 25; g.addChip(i); g.sel = 5; g.addChip(i); return; } g.sel = 25; g.clickBet(g.seats.indexOf(g.me), 'ante'); g.sel = 5; g.clickBet(g.seats.indexOf(g.me), 'ante'); })()""")
          await d.wait_for_timeout(1500)
          if await d.evaluate('window.__casino.game.myPending() > 0 && !window.__casino.game.inRound()'): break
        mine = await d.evaluate('JSON.stringify(window.__casino.game.lookNow())'); dpid = await d.evaluate('window.__casino.game.me')
        theirs = [await pg.evaluate(f"JSON.stringify(window.__casino.game.looks['{dpid}'] || {{}})") for _, _, pg in pages[1:]]
        good = all(t == mine for t in theirs)  # the same everywhere (a rebet without chip records draws the default mix on every screen)
        print(f'{"PASS" if good else "FAIL"} everyone sees the same chips on Danny\'s bets: {mine} vs {theirs}')
        if GAME == 'bj':
            sig = "(() => { const g = window.__casino.game, i = g.seats.indexOf('%s'); return [...g.spotSt[i].children].map(c => c.className).join('|'); })()" % dpid
            s0 = await d.evaluate(sig); others = [await pg.evaluate(sig) for _, _, pg in pages[1:]]
            print(f'{"PASS" if all(o == s0 for o in others) else "FAIL"} Danny\'s blackjack stack is drawn with the same chips everywhere: {s0} / {others}')
        # chips each player sees for everyone must agree
        views = [await pg.evaluate("JSON.stringify([...window.__casino.game.players.values()].map(p => [p.name, p.chips]).sort())") for _, _, pg in pages]
        print('all players agree on chip counts:', len(set(views)) == 1, views[0])
        # everyone leaves; wallets must equal start - buyin + chips returned
        for name, ctx, pg in pages:
            await pg.evaluate('clearInterval(window.__auto)')
        await d.wait_for_timeout(6000)
        for _ in range(120):  # finish the current hand everywhere and take bets back, so no new hand starts while people leave
            busy = False
            for name, ctx, pg in pages:
                st = await pg.evaluate("(()=>{const g=window.__casino.game; if(!g) return 0; if(!g.inRound()&&!g.pumping&&g.myPending()) g.press('clear'); return g.inRound()||g.pumping||g.myPending()>0})()")
                busy = busy or st
            if not busy: break
            await pages[0][2].wait_for_timeout(500)
        for name, ctx, pg in pages:
            for _ in range(60):  # let any hand in progress settle, so wins and losses are counted first
                if not await pg.evaluate('window.__casino.game.inRound() || window.__casino.game.pumping'): break
                await pg.wait_for_timeout(500)
            # craps: bets that can come down are handed back on leaving; contract bets are given up
            await pg.wait_for_timeout(1500)  # when the shooter left, the point went off, and this player's Pass Line can come down again: let that arrive first
            before = await pg.evaluate("(()=>{const g=window.__casino.game; if(!g) return null; if(g.game!=='craps') return g.myChips(); const L=g.myLay(); let r=0; for(const k in L) if(g.sim.removable.call({point:g.cs.point},k)) r+=L[k]; return Math.round((g.myChips()+r)*100)/100})()")
            if GAME == 'craps': print('   ', name, 'layout', await pg.evaluate("JSON.stringify([window.__casino.game.myLay(), window.__casino.game.cs.point, window.__casino.game.myPending(), window.__casino.game.myChips()])"))
            await pg.click('[data-k="lobby"]')
            if GAME == 'craps': await pg.wait_for_timeout(300); await pg.evaluate("window.__casino.game && window.__casino.game.leave()")  # confirm giving up contract bets
            for _ in range(60):
                if not await pg.evaluate('!!window.__casino.game'): break
                await pg.wait_for_timeout(1000)
            print('   last message:', await pg.evaluate("document.querySelector('#toast').textContent"))
            w = await pg.evaluate("window.__casino.money().cash")
            es = await pg.evaluate("window.__casino.money().escrow")
            tray = await pg.evaluate("window.__casino.money().chips")
            good = es in (None, 'null') and abs(tray - before) < 0.01
            print(f'{"PASS" if good else "FAIL"} {name} left with {before} at the table -> {tray} in chips carried (cash {w}); escrow {es}')

        print('page errors:', errs or 'none')
        await b.close()
    srv.terminate(); out = srv.stdout.read().decode(); print('server log:', out.strip()[-500:])
asyncio.run(main())
