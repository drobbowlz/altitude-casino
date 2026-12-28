"""The dev panel (src/dev) on a real local server: the secret link, what players can and can't see, gifts to somebody at your table (signed by
the server), laid-out hands, X-ray, picked slot results, money, XP events, closing games, and the error list.   python3 test/devpanel.py [--shots]"""
import asyncio, base64, hashlib, json, os, pathlib, shutil, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8093; URL = f'http://localhost:{PORT}/'; fails = 0; SH = '--shots' in sys.argv; KEY = 'TEST1-TEST2-TEST3-TEST4-TEST5'
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
PUB = subprocess.run(['node', '-e', "const c=require('crypto'),s=c.createHash('sha256').update('altitude-gifts:'+process.argv[1]).digest();console.log(c.createPublicKey(c.createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),s]),format:'der',type:'pkcs8'})).export({format:'der',type:'spki'}).toString('base64'))", KEY], capture_output=True, text=True).stdout.strip()
def get(path, **h):
    try:
        with urllib.request.urlopen(urllib.request.Request(URL + path, headers=h)) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, b''
async def main():
    env = dict(os.environ, PORT=str(PORT), ADMIN_KEY_HASH=hashlib.sha256(KEY.encode()).hexdigest(), GIFT_PUB=PUB); srv = subprocess.Popen([shutil.which('node'), 'server/server.js'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.5)
    try:
        ok(get('dev.js')[0] == 404 and get('dev.js', **{'x-dev-key': 'nope'})[0] == 404 and get('dev.js', **{'x-dev-key': KEY})[0] == 200, 'the server hands the panel only to the right key, and says 404 to everybody else')
        page = get('')[1].decode(errors='ignore'); ok('Lay out the next hand' not in page and 'Give the whole set' not in page, 'the panel is not in the page players get')
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); errs = []
            async def player(name, seed='300000', size=(1440, 860), **k):
                c = await b.new_context(viewport={'width': size[0], 'height': size[1]}, **k); await c.add_init_script(f"if (!localStorage.getItem('altcasino.saves')) {{ localStorage.setItem('altcasino.wallet', '{seed}'); localStorage.setItem('altcasino.profile', JSON.stringify({{ name: '{name}', avatar: {{ c: 1, i: 3 }}, pid: 'p{name.lower()}0123456789', secret: '{name.lower()}secretsecretsecret' }})) }}")
                g = await c.new_page(); g.on('pageerror', lambda e: 'test error' not in str(e) and errs.append(f'{name}: {str(e)[:200]}')); g.on('console', lambda m: m.type == 'error' and 'accounts.google' not in m.text and 'ERR_' not in m.text and '404' not in m.text and 'test error' not in m.text and errs.append(f'{name}: {m.text[:200]}')); return g
            D, S = await player('Danny'), await player('Sam'); online = lambda g: g.wait_for_function("__casino.Net.status === 'online'", timeout=15000)
            await S.goto(URL); await S.wait_for_timeout(2200); await online(S); ok(await S.locator('.dvb').count() == 0 and not await S.evaluate('!!window.__dev'), 'a player sees nothing of it')
            await S.goto(URL + '#dev=WRONG-KEY'); await S.wait_for_timeout(2500); ok(await S.locator('.dvb').count() == 0 and '#dev' not in S.url and await S.evaluate("localStorage.getItem('altcasino.dev')") is None, 'a wrong key does nothing and is forgotten')
            await D.goto(URL + '#dev=' + KEY.lower()); await D.wait_for_timeout(3500); ok(await D.locator('.dv.on').count() == 1 and '#dev' not in D.url, 'the link opens the panel and takes the key out of the address'); await D.wait_for_function('__dev.D.live && __dev.D.state', timeout=8000)
            await D.reload(); await D.wait_for_timeout(3500); ok(await D.locator('.dvb').count() == 1, 'and it is still there after a reload'); await D.wait_for_function('__dev.D.live', timeout=9000)
            await S.goto(URL); await S.wait_for_timeout(2000); await online(S)
            # an online table with both of them
            await D.evaluate("__casino.Net.join ? 0 : 0"); await D.evaluate("""() => { __casino.Net.conn.send({ t: 'create', game: 'bj', isPublic: true, limitIdx: 0, rules: {}, buyIn: 0, worth: 1e6, name: 'Dev test' }); }"""); await D.wait_for_function("!!__casino.game", timeout=8000)
            await D.evaluate("__dev.open()"); await D.wait_for_timeout(700); await D.click('.dv-t [data-tab="table"]'); await D.wait_for_function("__dev.D.state && __dev.D.state.tables.length === 1", timeout=8000)
            code = await D.evaluate("__dev.D.state.tables[0].code"); await S.evaluate("c => __casino.Net.conn.send({ t: 'join', code: c, buyIn: 0, worth: 1e6 })", code); await S.wait_for_function("!!__casino.game", timeout=8000); await D.wait_for_function("__dev.D.state.tables[0].players.length === 2", timeout=8000)
            for g in (D, S):
                await g.evaluate("(document.querySelector('.sheet [data-x]') || { click() {} }).click()")
            sam = 'psam0123456789'; danny = 'pdanny0123456789'
            await D.select_option('[data-f="cwho"]', sam); await D.fill('[data-f="cam"]', '2k'); await D.click('[data-a="cset"]'); await S.wait_for_function("__casino.game.myChips() === 2000", timeout=8000); ok(True, 'chips given at the table are in their rack at once')
            await D.select_option('[data-f="cwho"]', danny); await D.fill('[data-f="cam"]', '2k'); await D.click('[data-a="cset"]'); await D.wait_for_function("__casino.game.myChips() === 2000", timeout=8000)
            # a gift
            await D.click('.dv-t [data-tab="cos"]'); await D.wait_for_timeout(500); await D.select_option('[data-t="sets"] [data-f="who"]', sam); await D.wait_for_timeout(300)
            await D.click('[data-a="giveset"][data-z="dhole"]'); await S.wait_for_selector('.czban', timeout=8000); g = await S.evaluate("__casino.econ().gift"); ok('p:dhole' in g['l'] and len(g['s']) > 60, 'a gift reaches the other player, signed by the server')
            if SH: await S.screenshot(path='/tmp/dv/t-banner.png')
            await S.click('.czban'); await S.wait_for_selector('.czgift', timeout=4000); await S.wait_for_timeout(1400)
            if SH: await S.screenshot(path='/tmp/dv/t-gift.png')
            ok(await S.locator('.czg-i').count() == 7, 'it opens as a present, with every piece of the set'); await S.click('.czgift [data-w]'); await D.wait_for_function(f"[...__casino.game.players.values()].find(p => p.pid === '{sam}').cos.p === 'dhole'", timeout=8000); ok(True, 'wearing it, everyone at the table sees it')
            await D.evaluate("document.querySelector('.dv-x[data-a=close]').click()"); await D.wait_for_timeout(1800)
            if SH: await D.screenshot(path='/tmp/dv/t-table.png')
            # nobody can give themselves one
            bad = await S.evaluate("""async () => { const e = __casino.econ(), keep = JSON.stringify(e.gift); e.gift = { l: e.gift.l.concat('p:darch', 'b:darch'), s: e.gift.s }; const p = JSON.parse(localStorage.getItem('altcasino.s.' + __casino.money().save + '.profile')); p.cos.p = 'darch'; localStorage.setItem('altcasino.s.' + __casino.money().save + '.profile', JSON.stringify(p)); __casino.Prog.sendLvl(); await new Promise(r => setTimeout(r, 1200)); const seen = [...__casino.game.players.values()].find(p => p.pid === 'psam0123456789').cos.p; e.gift = JSON.parse(keep); p.cos.p = 'dhole'; localStorage.setItem('altcasino.s.' + __casino.money().save + '.profile', JSON.stringify(p)); __casino.Prog.sendLvl(); return seen; }"""); ok(bad == 'none', f'a set somebody writes into their own save shows for nobody ({bad})')
            await S.wait_for_timeout(900)
            # a laid-out hand and X-ray
            await D.evaluate("__dev.open()"); await D.click('.dv-t [data-tab="table"]'); await D.wait_for_timeout(1900); await D.click('[data-a="sthand"]:has-text("Blackjack, one suit")'); await D.wait_for_timeout(500)
            for g in (D, S): await g.evaluate("""() => { const v = __casino.game, i = v.seats.indexOf(v.me); v.conn.send({ t: 'act', a: 'bet', seat: i, amount: 50, chips: { 25: 2 } }); }"""); await g.wait_for_timeout(250)
            await D.click('[data-a="xon"]'); await D.wait_for_timeout(300)
            for g in (D, S): await g.evaluate("__casino.game.conn.send({ t: 'act', a: 'deal' })")
            await D.wait_for_function("__dev.D.log.some(x => x.txt.includes('\"t\":\"round\"'))", timeout=9000); await D.wait_for_timeout(2500)
            r = await D.evaluate("""() => { const l = __dev.D.log.filter(x => x.txt.includes('"t":"round"')).pop(); return l && l.txt; }"""); cards = await D.evaluate("""() => { const v = __casino.game, i = v.seats.indexOf(v.me); return JSON.stringify([...document.querySelectorAll('.dv-slot')].length); }""")
            await D.wait_for_function("__dev.D.state.tables[0].log.length > 0 || __dev.D.peek && __dev.D.peek.dealer.length", timeout=9000); st = await D.evaluate("({ peek: __dev.D.peek, log: __dev.D.state.tables[0].log.slice(-1) })"); ok(st['peek'] and (len(st['peek']['dealer']) >= 2 or st['log']), f"X-ray shows the dealer's cards ({st['peek'] and st['peek']['dealer']})")
            for _ in range(30): # let the hand end: Sam stands
                if await D.evaluate("__dev.D.state.tables[0].log.length"): break
                await S.evaluate("__casino.game.conn.send({ t: 'act', a: 'play', act: 'stand' })"); await S.evaluate("__casino.game.conn.send({ t: 'act', a: 'ins', take: false })"); await D.evaluate("__casino.game.conn.send({ t: 'act', a: 'ins', take: false })"); await S.wait_for_timeout(700)
            await D.wait_for_function("__dev.D.state.tables[0].log.length > 0", timeout=9000); log = await D.evaluate("__dev.D.state.tables[0].log.slice(-1)[0].text"); ok('Danny: A♠ K♠' in log and 'Dealer 9♦ 7♣' in log, f'the laid-out hand is the one that was dealt ({log[:90]})')
            # the referee's rule: a deal is only laid out by the key
            no = await S.evaluate("""async () => { const c = __casino.Net.conn; let got = null; c.on(m => { if (m.t === 'error' && m.re === 'adm') got = m.msg; if (m.t === 'adm') got = m; }); c.send({ t: 'adm', op: 'cash', pid: 'psam0123456789', value: 1e9 }); await new Promise(r => setTimeout(r, 900)); return got; }"""); ok(no == 'Not allowed.', 'a player without the key is refused by the server')
            # money, extra XP, closing a game, errors
            await D.click('.dv-t [data-tab="ppl"]'); await D.wait_for_timeout(600); await D.click(f'[data-p="{sam}"]'); await D.wait_for_timeout(300); c0 = await S.evaluate("__casino.money().cash"); await D.fill('[data-f="pam"]', '12,500'); await D.click('[data-a="pcash"]'); await S.wait_for_function(f"__casino.money().cash === {c0} + 12500", timeout=6000); ok(True, 'cash given to a player arrives in their own game')
            if SH: await D.screenshot(path='/tmp/dv/t-people.png')
            await D.evaluate("document.activeElement.blur()"); await D.click('.dv-t [data-tab="house"]'); await D.wait_for_timeout(500); await D.click('[data-a="bon"]'); await S.wait_for_selector('#xpboost', timeout=5000); x = await S.evaluate("() => { const e = __casino.econ(), a = e.xp; __casino.Prog.add(100, { game: 'bj', id: 'q1', profit: 10, tier: 0 }); return e.xp - a; }"); ok(x == 200, f'extra XP is on for everybody: a 100 XP win pays {x}'); await D.click('[data-a="boff"]'); await S.wait_for_selector('#xpboost', state='detached', timeout=5000)
            await D.click('[data-a="shg"][data-g="uth"]'); await S.wait_for_function("Engine.PROG.closed.includes('uth')", timeout=5000); await D.wait_for_timeout(600); await D.click('[data-a="shg"][data-g="uth"]'); await S.wait_for_function("!Engine.PROG.closed.includes('uth')", timeout=5000); ok(True, 'a game can be closed and opened again for everybody')
            await S.evaluate("setTimeout(() => { throw new Error('test error from Sam') }, 0)"); await D.wait_for_function("__dev.D.state.oops.some(o => o.msg.includes('test error from Sam'))", timeout=7000); ok(True, "an error on a player's screen lands in the list")
            await D.evaluate("__casino.game.leave ? __casino.game.leave() : 0"); await D.wait_for_timeout(600)
            # this save: backup and back
            q = await player('Solo', '8000'); await q.goto(URL + '#dev=' + KEY); await q.wait_for_timeout(3600); await q.click('.dv-t [data-tab="me"]'); await q.wait_for_timeout(300); await q.fill('[data-f="camt"]', '3m'); await q.click('[data-a="madd"]'); await q.fill('[data-f="lv"]', '42'); await q.click('[data-a="lset"]'); await q.wait_for_timeout(300)
            ok(await q.evaluate("__casino.money().cash") == 3008000 and await q.evaluate("__casino.Prog.level()") == 42, 'my own money and level change'); await q.click('[data-a="bkgo"]'); await q.wait_for_timeout(200); await q.click('[data-a="bkgo"]'); await q.wait_for_timeout(500); ok(await q.evaluate("__casino.money().cash") == 8000 and await q.evaluate("__casino.Prog.level()") == 100, 'and one tap puts the save back as it was')
            for m, k in [('dragon', 'grand'), ('goal', 'bonus'), ('peak', 'major')]:
                await q.evaluate("m => { __dev.D.spin = null; __casino.sit('slot:' + m, 0); }", m); await q.wait_for_timeout(1500); await q.evaluate("__dev.open()"); await q.click('.dv-t [data-tab="slots"]'); await q.wait_for_timeout(300); mt = await q.evaluate("m => JSON.stringify(__casino.slots.get(m))", m); await q.click(f'[data-a="want"][data-k="{k}"]'); await q.wait_for_function("__dev.D.seed != null", timeout=50000); c1 = await q.evaluate("__casino.money().cash"); await q.evaluate("document.querySelector('.dv-x[data-a=close]').click()"); await q.wait_for_timeout(400); await q.evaluate("() => { __casino.game.press('spin'); }"); await q.wait_for_timeout(900)
                r = await q.evaluate("({ cash: __casino.money().cash, spin: __dev.D.spin })"); mt2 = await q.evaluate("m => JSON.stringify(__casino.slots.get(m))", m); ok(r['cash'] > c1 and r['spin'] is None and mt == mt2, f"{m}: a picked {k} pays (+${r['cash'] - c1:,.2f}) and leaves the shared jackpots alone")
                await q.reload(); await q.wait_for_timeout(3200)
            ok(not errs, f'no errors {errs[:4]}'); await b.close()
    finally: srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
async def fuzz(): # every button of every tool, at the menu and at each kind of table, in the test build: nothing may throw
    global fails
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        for W, H, touch in [(1440, 860, False), (390, 844, True)]:
            for at in ['', 'bj', 'uth', 'djw', 'hcf', 'pgp', 'smt', 'rou', 'slot:fire', 'bingo', 'poker']:
                if touch and at not in ('', 'bj', 'slot:fire'): continue
                c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=touch); await c.add_init_script("if (!localStorage.getItem('altcasino-test.saves')) localStorage.setItem('altcasino-test.wallet', '500000')"); g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:220])); g.on('console', lambda m: m.type in ('error', 'warning') and 'accounts.google' not in m.text and 'ERR_' not in m.text and errs.append(m.text[:220])); g.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
                await g.goto((ROOT / 'dist' / 'test.html').as_uri()); await g.wait_for_timeout(3000)
                if at == 'poker': await g.evaluate("() => { __casino.Net.online(); setTimeout(() => __casino.Net.conn.send({ t: 'create', game: 'poker', limitIdx: 0, rules: { bots: 3 }, buyIn: 100, worth: 5e5 }), 400); }")
                elif at: await g.evaluate("a => { __casino.sit(a, 0); }", at)
                await g.wait_for_timeout(1500); await g.evaluate("(document.querySelector('.sheet [data-x]') || { click() {} }).click()"); await g.evaluate("__dev.open()"); await g.wait_for_timeout(1200); n = await g.evaluate("""async () => {
                  const skip = ['devoff', 'rput', 'bkfile', 'bkload', 'preload', 'tshut', 'pout', 'pban', 'gomach', 'bghall', 'tjoin', 'close', 'tall', 'star', 'bkgo', 'want', 'uclr', 'sgo'], root = document.querySelector('.dv'), wait = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const bad = [];
                  for (const tab of [...root.querySelectorAll('.dv-t [data-tab]')].map(b => b.dataset.tab)) { root.querySelector(`[data-tab="${tab}"]`).click(); await wait(60); const keys = [...root.querySelectorAll('.dv-b [data-a]')].map(b => [b.dataset.a, JSON.stringify(b.dataset)]).filter(x => !skip.includes(x[0])); const seen = {};
                    for (const [a, d] of keys) { if ((seen[a] = (seen[a] || 0) + 1) > 4) continue; const b = [...root.querySelectorAll('.dv-b [data-a]')].find(x => JSON.stringify(x.dataset) === d); if (!b) continue; root.querySelectorAll('.dv-b input.f').forEach(e => { if (!e.value) e.value = '5'; }); b.click(); n++; await wait(25); if (root.querySelector('.dv-n').textContent.startsWith('That didn')) { bad.push(a + ': ' + root.querySelector('.dv-n').textContent); root.querySelector('.dv-n').textContent = ''; } if (!root.classList.contains('on')) { await wait(420); document.querySelectorAll('.czgift,.lvup,.prcel,.msfx,.milestone').forEach(e => e.remove()); __dev.open(); await wait(30); } } }
                  return [n, bad]; }"""); await g.wait_for_timeout(1500)
                q = [e for e in errs if 'AudioContext' not in e]; ok(not n[1] and not q, f"{W}px, {at or 'menu'}: {n[0]} buttons pressed, none broke {(n[1] + q)[:4]}"); await c.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(fuzz() if 'fuzz' in sys.argv else main())
