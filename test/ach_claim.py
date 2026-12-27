# Achievement rewards (Dec 5): reaching steps pays nothing until claimed; Claim all and a card's Claim pay exactly what's shown,
# at the level the step was earned; badges on the menu. Runs on dist/test.html (python3 build.py first).
import asyncio
from playwright.async_api import async_playwright
import os
URL='file://' + os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'test.html'); fails=[]
def ok(c, m): print(('PASS ' if c else 'FAIL ')+m); (None if c else fails.append(m))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(900)
        await pg.fill('#sv-name','Danny'); await pg.click('#sv-go'); await pg.wait_for_timeout(900)
        if await pg.query_selector('#wl-go'): await pg.click('#wl-go'); await pg.wait_for_timeout(300)
        C = "window.__casino"
        print('Ach exposed:', await pg.evaluate(f"!!{C}.Ach"))
        await pg.evaluate(f"() => {{ {C}.Prog.set(Engine.xpToReach(15)); }}")
        s0 = await pg.evaluate(f"() => ({{ cash: {C}.money().cash, xp: {C}.econ().xp || 0, lvl: {C}.Prog.level() }})")
        # earn Bronze+Silver+Gold of Twenty-One Club and a feat, at level 15
        await pg.evaluate(f"() => {{ const T = {C}.Ach.T(); T.c['bj.bj'] = 1000; T.c['bj.split4'] = 1; {C}.Ach.check(true); }}")
        s1 = await pg.evaluate(f"() => ({{ cash: {C}.money().cash, xp: {C}.econ().xp || 0, n: {C}.Ach.unclaimed().length, tot: {C}.Ach.total() }})")
        ok(s1['cash'] == s0['cash'] and s1['xp'] == s0['xp'], f"reaching steps pays nothing until claimed (cash {s0['cash']}→{s1['cash']}, xp {s0['xp']}→{s1['xp']})")
        ok(s1['n'] == 4, f"four rewards wait to be claimed ({s1['n']})")
        exp = await pg.evaluate("() => { const E = Engine, a = E.ACH.find(x => x.id === 'bj-club'), f = E.ACH.find(x => x.id === 'bj-split4'); let c = 0, x = 0; for (const s of [0,1,2]) { const r = E.achReward(a, s, 15); c += r.cash; x += r.xp; } const r = E.achReward(f, 0, 15); return { cash: c + r.cash, xp: x + r.xp }; }")
        ok(s1['tot'] == exp, f"waiting total matches the reward table at level 15 ({s1['tot']} vs {exp})")
        # a level gained before claiming doesn't change what they pay
        await pg.evaluate(f"() => {C}.Prog.set(Engine.xpToReach(30))")
        tot2 = await pg.evaluate(f"() => {C}.Ach.total()")
        ok(tot2 == exp, f"rewards stay at the level they were earned ({tot2})")
        # badges
        await pg.evaluate("document.querySelector('[data-x]') && document.querySelector('[data-x]').click()"); await pg.wait_for_timeout(200)
        await pg.evaluate(f"{C}.openMenu(document.querySelector('#lmenu'))"); await pg.wait_for_timeout(500)
        badge = await pg.evaluate("(document.querySelector('#ddmenu .achn') || {}).textContent"); dot = await pg.evaluate("document.querySelector('#lmenu').classList.contains('dotted')")
        sub = await pg.evaluate("(document.querySelector('#lach small') || {}).textContent")
        ok(badge == '4' and dot, f"menu shows the count ({badge}) and a dot on the menu button ({dot}); tile says '{sub}'")
        await pg.screenshot(path='/tmp/fr/ach_menu.png')
        await pg.evaluate("document.querySelector('#lach').click()"); await pg.wait_for_timeout(700)
        await pg.screenshot(path='/tmp/fr/ach_screen.png')
        await pg.evaluate(f"() => {{ const A = {C}.Ach, f = A.claim.bind(A); A.claim = id => (window.__last = f(id)); }}")
        c0 = await pg.evaluate(f"() => ({{ cash: {C}.money().cash, xp: {C}.econ().xp, bonus: {C}.econ().bonusIn || 0 }})")
        await pg.click('#ach-all'); await pg.wait_for_timeout(700)
        c1 = await pg.evaluate(f"() => ({{ cash: {C}.money().cash, xp: {C}.econ().xp, n: {C}.Ach.unclaimed().length, bonus: {C}.econ().bonusIn }})")
        last = await pg.evaluate("window.__last")
        ok(last['cash'] == exp['cash'], f"Claim all pays the cash shown (+{last['cash']})")
        ok(round(c1['cash'] - c0['cash'], 2) == round(c1['bonus'] - c0['bonus'], 2), "every dollar added was a counted reward (a challenge the claim finished pays its own)")
        ok(c1['xp'] - c0['xp'] == exp['xp'], f"and the XP shown (+{c1['xp'] - c0['xp']})")
        ok(c1['n'] == 0 and not await pg.query_selector('#ach-all'), "nothing is left to claim and the button is gone")
        again = await pg.evaluate(f"() => {C}.Ach.claim()")
        ok(again is None, "claiming again pays nothing")
        await pg.screenshot(path='/tmp/fr/ach_after.png')
        # one more step later: a single card claim
        await pg.evaluate(f"() => {{ const T = {C}.Ach.T(); T.c['bj.bj'] = 10000; {C}.Ach.check(true); }}")
        lv = await pg.evaluate(f"() => {C}.Prog.level()"); n = await pg.evaluate(f"() => {C}.Ach.unclaimed().length"); ok(n == 1, f"Platinum waits on its own ({n})")
        await pg.evaluate("openAchievements('bj')"); await pg.wait_for_timeout(600)
        await pg.click('[data-claim="bj-club"]'); await pg.wait_for_timeout(500)
        got = (await pg.evaluate("window.__last"))['cash']; pl = await pg.evaluate("l => Engine.achReward(Engine.ACH.find(x => x.id === 'bj-club'), 3, l).cash", lv)
        ok(got == pl, f"a card's Claim pays that step at the level it was earned ({lv}): +{got} vs {pl}")
        ok(not errs, f"no page errors {errs[:2]}")
        await b.close()
    print('ALL PASSED' if not fails else f'{len(fails)} FAILED'); raise SystemExit(1 if fails else 0)
asyncio.run(main())
