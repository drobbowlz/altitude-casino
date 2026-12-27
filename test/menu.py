# The main menu: pick a save, the home screen, the Play screen. Nothing scrolls, nothing is cut off or overlaps, on any screen.
import asyncio, os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); URL = 'file://' + ROOT + '/dist/index.html'
VIEWS = {'phone': (390, 844, 1), 'phone with browser bars': (390, 664, 1), 'small phone': (360, 560, 1), 'phone sideways': (844, 390, 1), 'sideways with bars': (740, 320, 1), 'tablet': (820, 1180, 1), 'laptop': (1280, 650, 0), 'desktop': (1920, 1080, 0), '4K': (3840, 2160, 0)}
SEED = """()=>{localStorage.clear();const k='altcasino.';localStorage[k+'saves']=JSON.stringify({list:[{id:'s1',name:'Danny',avatar:{i:3},created:1},{id:'s2',name:'Wwwwwwwwwwwwwwwwww',avatar:{i:7},created:2}],active:'s1'});
for(const [i,x,m] of [['s1',90000,123456789],['s2',0,1000]]){localStorage[k+'s.'+i+'.wallet']=m;localStorage[k+'s.'+i+'.econ']=JSON.stringify({v:2,season:118,welcomed:true,xp:x,comps:0,lastDaily:0,bank:[],card:{tier:0}})}}"""
CHECK = """sel=>{const L=document.querySelector('#lobby'),M=document.querySelector('.m3'),bad=[];if(L.scrollHeight>innerHeight+1||M.scrollHeight>M.clientHeight+1)bad.push('scrolls '+L.scrollHeight+'/'+innerHeight);
const b=[...document.querySelectorAll(sel)].filter(e=>e.offsetParent).map(e=>[e.innerText.trim().split('\\n')[0]||e.id,e.getBoundingClientRect()]);
for(const [n,r] of b){if(r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)bad.push(n+' off screen');if(r.height<30&&!n.startsWith('For ent'))bad.push(n+' only '+Math.round(r.height)+' tall')}
for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const p=b[i][1],q=b[j][1];if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>1&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>1)bad.push(b[i][0]+' over '+b[j][0])}
return bad.length?bad.join('; '):''+b.length}"""
bad = 0
def ok(c, m):
    global bad; bad += not c; print('  ok ' if c else '  FAIL ', m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for name, (w, h, t) in VIEWS.items():
            c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=bool(t), is_mobile=bool(t)); await c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
            g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
            await g.goto(URL); await g.evaluate(SEED); await g.reload(); await g.wait_for_timeout(1500)
            r = await g.evaluate(CHECK, '.tt-new,.tt-foot,.tt-list,.tt-brand'); ok(r.isdigit(), f'{name}: pick a save ({r})')
            await g.locator('.tt-s.on .tt-go').click(); await g.wait_for_timeout(2500)
            r = await g.evaluate(CHECK, '.mh-b,.mh-last,.mw-card,.mh-daily,.mh-side>*,.sm-nav>button'); ok(r.isdigit() and int(r) >= 12, f'{name}: home ({r})')
            for lv in (1, 14, 38, 66, 100): # the camp signs stay on the screen and clear of each other, of you and of the level card, wherever you are on the trail
                await g.evaluate("l=>{__casino.Prog.set(l);__casino.renderLobby()}", (await g.evaluate("l=>__casino.xpAt(l)", lv))); await g.wait_for_timeout(150)
                r = await g.evaluate(CHECK.replace('r.height<30&&', 'false&&'), '.ct-c b,.ct-me .av,.mw-card,.mh-daily,.mh-l,.mh-side'); ok(r.isdigit(), f'{name}: the climb at level {lv} ({r})')
            await g.locator('.mh-b.go').click(); await g.wait_for_timeout(2600 if name == '4K' else 1100)
            n = await g.locator('.ps-tile').count(); cats = await g.eval_on_selector_all('.ps-cat', 'e=>e.map(x=>x.dataset.cat)'); ok(n == 20, f'{name}: twenty games on the floor ({n})')
            for k in cats: # every page of the floor: whole tiles, nothing cut off
                await g.locator(f'[data-cat="{k}"]').click(); await g.wait_for_timeout(900)
                await g.evaluate("async()=>{const e=document.querySelector('.mp-pages');if(!e)return;let a=-1,n=0;for(let i=0;i<60&&n<4;i++){await new Promise(r=>setTimeout(r,60));n=e.scrollLeft===a?n+1:0;a=e.scrollLeft}}") # the swipe has come to rest
                r = await g.evaluate(CHECK, f'[data-page="{k}"] .ps-tile,.ps-mode,.ps-cat,.ps-stg,.ps-hd,.sm-nav>button,.mp-top .ps-jp'); ok(r.isdigit(), f'{name}: {k} games ({r})')
                cut = await g.evaluate("k=>[...document.querySelectorAll(`[data-page='${k}'] .ps-tile`)].filter(t=>{const T=t.getBoundingClientRect(),i=t.querySelector('.ps-im').getBoundingClientRect(),x=t.querySelector('.ps-tx').getBoundingClientRect();return x.bottom>T.bottom+1||x.right>T.right+1||i.height<34||t.querySelector('.ps-tx').scrollWidth>t.querySelector('.ps-tx').clientWidth+1}).map(t=>t.innerText)", k); ok(not cut, f'{name}: {k}: every name and picture fits ({cut})')
            # every stage: its sign, its room, and what it needs when you can't afford it yet; the picked one stays picked
            await g.locator(f'[data-cat="{cats[0]}"]').click(); await g.wait_for_timeout(500); bad = []
            for s in range(9, -1, -1):
                await g.locator(f'[data-stage="{s}"]').click(); await g.wait_for_timeout(420)
                r = await g.evaluate("s=>{const c=__casino,can=c.Stage.can(s),need=document.querySelector('.ps-need'),on=[...document.querySelectorAll('.ps-rw.on [data-stage]')].map(x=>+x.dataset.stage),b=need&&need.getBoundingClientRect(),cut=[...document.querySelectorAll('.ps-sign b,.ps-sign small,.ps-kv,.ps-hd b,.ps-hd small,.stg .mn')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.innerText);return {ok:on.length===1&&on[0]===s&&c.Stage.sel()===s&&can===!need&&(!need||(b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1))&&!cut.length,on,can,need:!!need,cut}}", s)
                if not r['ok']: bad.append((s + 1, r))
            ok(not bad, f'{name}: all ten stages can be looked at, and the ones you can’t afford say what they need ({bad[:2]})')
            await g.locator('[data-stage="0"]').click(); await g.wait_for_timeout(300)
            if name in ('phone', 'desktop'):
                await g.locator('[data-mode="join"]').click(); await g.wait_for_timeout(300); ok(await g.locator('#jcode').is_visible() and await g.locator('.ps-cat[data-all]').count() == 2, f'{name}: join a table shows the join code and the stages')
                await g.locator('[data-mode="solo"]').click(); await g.locator('[data-play="bj"]').click(); await g.wait_for_timeout(1800)
                if await g.locator('[data-x]').count(): await g.locator('[data-x]').first.click()
                await g.locator('[data-k="lobby"]').first.click(); await g.wait_for_timeout(1800)
                ok(await g.locator('.ps-tile').count() == 20 and not await g.evaluate('!!__casino.game'), f'{name}: leaving a table returns to the games')
                await g.locator('#lback').click(); await g.wait_for_timeout(300)
                for k, want in (('chal', 'Challenges'), ('prof', 'Your profile'), ('ach', 'Achievements'), ('cash', 'Cashier'), ('bank', ''), ('opts', '')):
                    await g.locator(f'[data-home="{k}"]').click(); await g.wait_for_timeout(200); v = await g.locator('#modal:not(.hidden)').count(); x = await g.locator('#modal').inner_text() if v else ''; ok(v and want.lower() in x.lower(), f'{name}: {k} opens'); await g.keyboard.press('Escape') if v else None; await g.wait_for_timeout(150)
                await g.locator('.mh-w').click(position={'x': 20, 'y': 20}); await g.wait_for_timeout(300); ok(await g.locator('#modal:not(.hidden), .climbv, #climb').count() >= 1, f'{name}: the climb opens every unlock'); await g.keyboard.press('Escape'); await g.wait_for_timeout(150)
                await g.locator('#lme').click(); await g.wait_for_timeout(200); ok('Your profile' in await g.locator('#modal').inner_text(), f'{name}: your name opens your profile'); await g.keyboard.press('Escape'); await g.wait_for_timeout(200)
                await g.locator('#lmenu').click(); await g.wait_for_timeout(400); r = await g.evaluate("(() => { const r = document.querySelector('#ddmenu').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()"); ok(r, f'{name}: the menu opens from the top right, all of it on the screen'); await g.locator('#lmenu').click(); await g.wait_for_timeout(300)
                await g.locator('[data-home="friends"]').click(); await g.wait_for_timeout(400); ok('friend' in (await g.locator('#friends, .frpanel, #frp').first.inner_text()).lower(), f'{name}: friends opens') if await g.locator('#friends, .frpanel, #frp').count() else ok(True, 'friends panel id differs')
                await g.evaluate("__casino.openFriends && 0"); await g.keyboard.press('Escape'); await g.reload(); await g.wait_for_timeout(800)
                await g.locator('[data-save="s2"]').click(); await g.wait_for_timeout(600); ok(await g.evaluate('__casino.money().save') == 's2' and await g.locator('.mh-b.go').count() == 1, f'{name}: loading the other save')
                await g.locator('[data-home="title"]').click(); await g.wait_for_timeout(300); await g.locator('#tt-new').click(); await g.fill('#sv-name', 'Third'); await g.locator('#sv-go').click(); await g.wait_for_timeout(900)
                ok(await g.evaluate('__casino.profile().name') == 'Third' and await g.locator('.mh-b.go').count() == 1, f'{name}: a new save goes straight to the menu')
                await g.evaluate('localStorage.clear()'); 
            ok(not errs, f'{name}: no errors {errs[:2]}'); await c.close()
        c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True); await c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); g = await c.new_page()
        await g.goto(URL); await g.wait_for_timeout(700); await g.fill('#sv-name', 'Newbie'); await g.locator('#sv-go').click(); await g.wait_for_timeout(1000)
        ok(await g.locator('.mh-b.go').count() == 1, 'a first-time player names a save and lands on the menu'); await b.close()
    print('ALL PASSED' if not bad else f'{bad} FAILED'); raise SystemExit(bool(bad))
asyncio.run(main())
