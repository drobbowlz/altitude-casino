"""The menu world: renders the mountain in two layers (L landscape, P portrait) and writes the trail's position into src/summit.json.
python3 art/summit.py [draft]"""
import asyncio, base64, io, json, pathlib, subprocess, sys, time
from PIL import Image
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; DRAFT = 'draft' in sys.argv; OUT = pathlib.Path('/tmp/ph') if DRAFT else ROOT / 'src/img'
SIZES = {'L': (3000, 1500), 'P': (1700, 2400)}
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8813', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            pg = await b.new_page(); pg.on('pageerror', lambda e: print('ERR', e)); pg.on('console', lambda m: print(m.text[:600]) if m.type == 'error' and '404' not in m.text else None); paths = {}
            for o in (['L'] if DRAFT else ['L', 'P']):
                w, h = SIZES[o]; w, h = (w // 2, h // 2) if DRAFT else (w, h)
                for layer in ('path', 'far', 'near'):
                    await pg.goto('http://127.0.0.1:8813/art/studio.html'); await pg.wait_for_function('window.studioReady', timeout=30000); t = time.time()
                    v = await pg.evaluate('([w, h, a]) => renderScene("summit", w, h, a)', [w, h, f'{o}:{layer}'])
                    if layer == 'path': paths[o] = {'w': w, 'h': h, 'p': json.loads(v)[::2]}; continue
                    im = Image.open(io.BytesIO(base64.b64decode(v.split(',', 1)[1]))); im = im.convert('RGB') if layer == 'far' else im.convert('RGBA'); f = OUT / f'summit-{layer}-{o.lower()}.webp'
                    im.save(f, 'WEBP', quality=80 if layer == 'far' else 84, method=6); print(f.name, im.size, f.stat().st_size // 1024, 'KB', round(time.time() - t), 's', flush=True)
            (OUT if DRAFT else ROOT / 'src').joinpath('summit.json').write_text(json.dumps(paths, separators=(',', ':')))
            await b.close()
    finally: srv.kill()
asyncio.run(main())
