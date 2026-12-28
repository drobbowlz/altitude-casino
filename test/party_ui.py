"""Bingo with friends in the browser, with seven pretend friends: a full party at the paper window, the leader joins late, a lost connection, the
results, and the money to the cent, on two phones upright and one sideways.   python3 test/party_ui.py   (pictures in /tmp/bp)"""
import asyncio, functools, http.server, pathlib, threading, sys
pathlib.Path('/tmp/bp').mkdir(exist_ok=True)
from playwright.async_api import async_playwright
SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(type('Q', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None}), directory=str(pathlib.Path(__file__).resolve().parents[1] / 'dist'))); threading.Thread(target=SRV.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{SRV.server_port}/test.html'
T="__casino.Net.conn.lobby.tables.get(__casino.game.t.id)"
async def one(b,name,W,H,t):
    c=await b.new_context(viewport={'width':W,'height':H},has_touch=bool(t),is_mobile=bool(t)); pg=await c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    await c.add_init_script("if(!localStorage['altcasino-test.saves']){localStorage['altcasino-test.wallet']='50000';localStorage['altcasino-test.settings']='{\"sound\":true,\"volume\":0.05}'}")
    shot=lambda n: pg.screenshot(path=f'/tmp/bp/L-{name}-{n}.png'); W8=lambda js,ms=40000: pg.wait_for_function(js,timeout=ms)
    await pg.goto(URL); await pg.wait_for_timeout(1200); await pg.evaluate("__casino.sit('bingo',0)"); await pg.wait_for_selector('.bgdesk'); await pg.evaluate("__casino.game.press('invite')"); await W8("!!__casino.game.P"); await pg.evaluate("document.querySelector('#modal [data-x]')?.click()"); await pg.evaluate("__casino.game.act('sess',{sess:'regular'})")
    await pg.evaluate("window.M=[1,2,3,4,5,6,7].map(()=>__casino.testMate(__casino.game.P.code))"); await W8("__casino.game.P.who.filter(q=>q.ready).length===7"); await pg.wait_for_timeout(4500); await shot('desk8'); await pg.evaluate("__casino.game.act('pace',{pace:'quick'})")
    await pg.evaluate("__casino.game.act('go')"); await W8("!!__casino.game.R && __casino.game.balls.length>1"); await pg.wait_for_timeout(500); await shot('watch')
    c0=await pg.evaluate("__casino.money().cash"); await pg.evaluate("__casino.game.press('buy')"); await W8("__casino.game.mine.ready&&__casino.game.mine.ready.late"); paid=c0-await pg.evaluate("__casino.money().cash"); await pg.wait_for_timeout(400); await shot('latein')
    await pg.evaluate("(()=>{const G=%s.g; G.finishPage();})()"%T); await W8("__casino.game.playing && __casino.game.balls.length>1",60000); await pg.wait_for_timeout(400); await shot('play8'); sit=await pg.evaluate("[__casino.game.g.page,__casino.game.cards.length]")
    # lost connection: the view is rebuilt from the server's picture
    await pg.evaluate("(()=>{const c=__casino.Net.conn; c.lobby.disconnect(c.pid); window.k0=__casino.game.cards.map(c=>c.nums.join()).join('|'); c.lobby.hello(Object.assign({v:4},__casino.profile(),__casino.Prog.wire()),m=>c.emit(m)); })()"); await pg.wait_for_timeout(900); same=await pg.evaluate("__casino.game.cards.map(c=>c.nums.join()).join('|')===k0 && __casino.game.playing"); await shot('back')
    await pg.evaluate("(()=>{const G=%s.g; let n=0; while(G.k<G.plan.length-1&&n++<3000) G.step();})()"%T)
    for k in range(260):
        await pg.wait_for_timeout(180); await pg.evaluate("(()=>{const g=__casino.game; if(g.shoutGo){const c=g.bigSheet.cards[0];for(let q=0;q<25;q++) if((c.way>>q)&1&&q!==12&&!((c.ink>>q)&1)) g.stamp(g.bigSheet,c,q,0,0); g.press('shout');} else if(g.skip) g.skip(); })()")
        if await pg.evaluate("!!document.querySelector('.bgnight')"): break
    await pg.wait_for_timeout(500); await shot('night8'); r=await pg.evaluate("(()=>{const e=document.querySelector('.bgnight').getBoundingClientRect(),g=__casino.game;return [e.top>=-1&&e.bottom<=innerHeight+1, Math.round((__casino.money().cash-%f+g.sessPaid-g.sessWon)*100)/100, __casino.money().escrow]})()"%c0)
    print(name,'late for',round(paid,2),'sat at page/cards',sit,'same cards after reconnect',same,'night fits/money off by/escrow',r,errs[:4]); await c.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for s in [('ph',360,640,1),('ip',390,664,1),('sd',844,390,1)]:
            try: await one(b,*s)
            except Exception as e: print(s[0],'ERR',str(e)[:300])
        await b.close()
asyncio.run(main())
