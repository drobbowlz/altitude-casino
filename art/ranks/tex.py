"""Prestige textures: python3 art/ranks/tex.py [ids] [--look]. Writes src/img/rkg-x<n>.webp (profile background) and rkn-x<n>.webp (nameplate),
plus /tmp/rk/f-<n>.png, the round face art/ranks.js puts on each badge."""
import asyncio, base64, io, sys, pathlib
from PIL import Image
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT / 'src/img'; TMP = pathlib.Path('/tmp/rk'); TMP.mkdir(exist_ok=True)
SIZES = [('rkg', 0, 1100, 480, 78), ('rkn', 1, 560, 130, 80), ('f', 2, 640, 640, 0)]
JS = '''([fs, id, mode, w, h]) => { const c = window.cv || (window.cv = document.createElement('canvas')); c.width = w; c.height = h; const g = window.gg || (window.gg = c.getContext('webgl2', { preserveDrawingBuffer: true })); g.viewport(0, 0, w, h);
 if (!window.pr) { const mk = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; }; const p = window.pr = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, '#version 300 es\\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, fs)); g.linkProgram(p); g.useProgram(p); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const l = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); }
 const u = n => g.getUniformLocation(window.pr, n); g.uniform2f(u('res'), w, h); g.uniform1i(u('id'), id); g.uniform1f(u('mode'), mode); g.drawArrays(g.TRIANGLES, 0, 3); return c.toDataURL('image/png'); }'''
async def main(ids, look):
    fs = (ROOT / 'art/ranks/tex.frag').read_text()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await b.new_page()
        for i in ids:
            for k, mode, w, h, q in SIZES:
                s = 1 if look else 2 # drawn at twice the size and shrunk: smooth edges
                im = Image.open(io.BytesIO(base64.b64decode((await pg.evaluate(JS, [fs, i, mode, w * s, h * s])).split(',', 1)[1]))).convert('RGB').resize((w, h), Image.LANCZOS)
                if look or k == 'f': im.save(TMP / f'{k}-{i}.png')
                else: im.save(OUT / f'{k}-x{i}.webp', 'WEBP', quality=q, method=6)
        await b.close()
a = [x for x in sys.argv[1:] if not x.startswith('--')]; asyncio.run(main([int(x) for x in a] or list(range(1, 26)), '--look' in sys.argv))
