"""The stadium behind Turbo Strikers' reels: a still of the live arena (src/gen/strikers3d.min.js), so the room and the match are the
same place. Writes src/img/sl-bg-goal.webp and the 4K copy.   python3 art/strikers_bg.py [out.jpg for a quick look]"""
import asyncio, base64, io, pathlib, sys
from PIL import Image, ImageEnhance
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; W, H = (1280, 800) if len(sys.argv) > 1 else (3840, 2400)
JS = """async([W,H,sky])=>{const c=document.createElement('canvas');document.body.appendChild(c);const m=Strikers3D.make(c,{dpr:1,still:true,sky});m.size(W,H);await new Promise(r=>setTimeout(r,900));m.setScore(0,0,'5:00');m.a.screen('','','','ALTITUDE');
  m.kickoff();m.shot=()=>[{x:0,y:12.5,z:47,clone(){return this}},{x:0,y:8.5,z:-30},62,99];for(let i=0;i<30;i++)m.step(1/30);m.cars.o1.o.visible=m.cars.o2.o.visible=false;m.a.u.uGoal.value=.25;m.a.u.uT.value=21;m.r.render(m.s,m.cam);return c.toDataURL('image/jpeg',.96)}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await b.new_page(); pg.set_default_timeout(400000); pg.on('pageerror', lambda e: print('ERR', e))
        await pg.set_content('<body></body>'); await pg.add_script_tag(path=str(ROOT / 'src/gen/strikers3d.min.js')); im = Image.open(io.BytesIO(base64.b64decode((await pg.evaluate(JS, [W, H, 'data:image/webp;base64,' + base64.b64encode((ROOT / 'src/img/gs-sky.webp').read_bytes()).decode()])).split(',', 1)[1]))); await b.close()
    im = ImageEnhance.Brightness(im).enhance(.92)
    if len(sys.argv) > 1: im.save(sys.argv[1]); return
    im.save(ROOT / 'src/img4k/sl-bg-goal.webp', quality=78); im.resize((1920, 1200), Image.LANCZOS).save(ROOT / 'src/img/sl-bg-goal.webp', quality=80)
asyncio.run(main())
