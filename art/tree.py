"""The perk tree (Prestige): renders the tree of src/tree.json bare, lit and gold, wide (l) and upright (p), each with a soft glow of its own light.
python3 art/tree.py [draft]"""
import asyncio, base64, io, pathlib, subprocess, sys, time
from PIL import Image, ImageChops, ImageFilter
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; DRAFT = 'draft' in sys.argv; OUT = pathlib.Path('/tmp/ph') if DRAFT else ROOT / 'src/img'; OUT.mkdir(exist_ok=True)
SIZES = {'L': (1200, 760, 1.5), 'P': (390, 540, 2.6)}
def glow(im, k):  # its own light, blurred, underneath: only where the picture is colourful
    r, g, b, a = im.split(); hi = ImageChops.lighter(ImageChops.lighter(r, g), b); lo = ImageChops.darker(ImageChops.darker(r, g), b); m = ImageChops.multiply(ImageChops.subtract(hi, lo), a)
    s = Image.merge('RGBA', (r, g, b, m)).resize((im.width // 4, im.height // 4), Image.BOX); A = s.split()[3]
    pm = Image.merge('RGBA', [ImageChops.multiply(c, A) for c in s.split()[:3]] + [A]).filter(ImageFilter.GaussianBlur(7 if im.width > im.height else 5)); px = pm.load(); out = Image.new('RGBA', pm.size); o = out.load()
    for y in range(pm.height):
        for x in range(pm.width):
            R, G, B, al = px[x, y]
            if al: o[x, y] = (min(255, R * 255 // al), min(255, G * 255 // al), min(255, B * 255 // al), min(255, int(al * k)))
    out = out.resize(im.size, Image.BICUBIC); out.alpha_composite(im); return out
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8814', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            pg = await b.new_page(); pg.on('pageerror', lambda e: print('ERR', e))
            for lay, (w, h, k) in SIZES.items():
                for mode in ('off', 'on', 'gold'):
                    await pg.goto('http://127.0.0.1:8814/art/studio.html'); await pg.wait_for_function('window.studioReady', timeout=30000); t = time.time(); z = 1 if DRAFT else 2  # drawn at twice the size and shrunk: smooth edges
                    v = await pg.evaluate('([w, h, a]) => renderScene("ptree", w, h, a)', [round(w * k * z), round(h * k * z), f'{lay}:{mode}']); im = Image.open(io.BytesIO(base64.b64decode(v.split(',', 1)[1]))).convert('RGBA')
                    if z > 1: im = im.resize((round(w * k), round(h * k)), Image.LANCZOS)
                    if mode != 'off': im = glow(im, .8 if mode == 'on' else .45)
                    f = OUT / f'ptree-{mode}-{lay.lower()}.webp'; im.save(f, 'WEBP', quality=84, method=6); print(f.name, im.size, f.stat().st_size // 1024, 'KB', round(time.time() - t), 's', flush=True)
            await b.close()
    finally: srv.kill()
asyncio.run(main())
