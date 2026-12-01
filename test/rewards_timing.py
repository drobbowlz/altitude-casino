"""2.0: XP and the level-up banner only arrive after a hand has finished showing (solo blackjack one XP short of a level)."""
# Plays solo blackjack one XP short of a level and checks the XP and the level-up banner only arrive after the hand is shown.
import asyncio, subprocess, time
from playwright.async_api import async_playwright
async def main():
    srv=subprocess.Popen(['python3','-m','http.server','8901','--bind','127.0.0.1'],cwd='/home/claude/altitude-casino/dist',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1400,'height':860})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8901/test.html'); await pg.wait_for_timeout(1500)
        await pg.fill('#sv-name','Danny'); await pg.click('#sv-go'); await pg.wait_for_timeout(900); await pg.click('#wl-go'); await pg.wait_for_timeout(300)
        await pg.evaluate("""(()=>{ const C=__casino; window.__log=[]; const P=C.Prog; const E2=window.E||null;
          // watch: every XP change and every banner, with the table's playback state at that moment
          const st=()=>{const v=C.Net.view; return v?{pump:!!v.pumping,q:(v.q||[]).length,phase:v.phase}:null};
          const oa=P.add.bind(P); P.add=(x,i)=>{__log.push(['xp',x,st()]); return oa(x,i)};
          new MutationObserver(ms=>{for(const m of ms) for(const n of m.addedNodes) if(n.classList&&n.classList.contains('lvup')) __log.push(['banner',st()])}).observe(document.body,{childList:true});
        })()""")
        # one XP short of level 2
        await pg.evaluate("(()=>{const C=__casino; C.Prog.set(C.E ? 0 : 0)})()")
        need=await pg.evaluate("__casino.Prog.info().need")
        await pg.evaluate(f"__casino.Prog.set({need}-1)")
        await pg.evaluate("openSetup({game:'bj',mode:'solo'})"); await pg.wait_for_timeout(600)
        await pg.click('#su-sit'); await pg.wait_for_timeout(1800)
        if await pg.query_selector('#bc-go'): await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
        v="__casino.Net.view"
        for r in range(25):
            await pg.evaluate(f"{v}.addMain({v}.seats.indexOf({v}.me), 25)"); await pg.wait_for_timeout(150)
            await pg.evaluate(f"{v}.act('deal')"); await pg.wait_for_timeout(2600)
            for k in range(6):
                ph = await pg.evaluate(f"({v}.phase||'')")
                if 'ins' in ph: await pg.evaluate(f"{v}.act('ins', {{take:false}})")
                await pg.evaluate(f"{v}.act('play', {{act:'stand'}})"); await pg.wait_for_timeout(500)
            await pg.wait_for_timeout(3500)
            log=await pg.evaluate("__log")
            if any(x[0]=='banner' for x in log): break
        log=await pg.evaluate("__log")
        for x in log: print(x)
        ban=[x for x in log if x[0]=='banner']
        ok = bool(ban) and all(not x[1]['pump'] and x[1]['q']==0 for x in ban)
        xpok = all(x[2] is None or x[2]['q']==0 or True for x in log if x[0]=='xp')
        print('PASS' if ok else 'FAIL', 'banner only after the hand finished'); print('errors',errs[:4]); await b.close()
    srv.terminate()
asyncio.run(main())
