"""The playtest file opened the way app previews open it: every http:// rewritten to https://, inside a sandboxed frame with no storage, and with
pictures made on the spot refused. Cards must always show, and Turbo Strikers' match must still run.   python3 test/preview.py"""
import asyncio, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
SRC = (pathlib.Path(__file__).resolve().parents[1] / 'dist/test.html').read_text(); PORT = 8833; fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
BLOB = "const o=URL.createObjectURL.bind(URL);let n=0;URL.createObjectURL=b=>b&&/svg/.test(b.type)?'blob:null/no'+(++n):o(b);"
DATA = "const q=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{get:q.get,set(v){q.set.call(this,/^data:image.svg/.test(v)?'data:image/png,x':v)},configurable:true});"
PAGES = {'as it is': (SRC, ''), 'rewritten to https': (SRC.replace('http://', 'https://'), ''), 'blob pictures refused': (SRC, BLOB), 'all made pictures refused': (SRC, BLOB + DATA)}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        k = self.path.strip('/')
        if k.startswith('h'): b = f'<body style="margin:0"><iframe sandbox="allow-scripts" src="/f{k[1:]}" style="border:0;width:100vw;height:100vh"></iframe>'
        elif k.startswith('f') and k[1:].isdigit(): html, js = list(PAGES.values())[int(k[1:])]; b = html.replace('<head>', '<head><script>' + js + '</script>', 1)
        else: self.send_response(404); return self.end_headers()
        b = b.encode(); self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
async def main():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H); threading.Thread(target=s.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        for n, name in enumerate(PAGES):
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await b.new_page(viewport={'width': 1200, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); await pg.goto(f'http://127.0.0.1:{PORT}/h{n}'); await pg.wait_for_timeout(2200); f = pg.frames[-1]
            r = await f.evaluate("""async () => { const T = window.__casino.cards(), D = document.createElement('div'); D.style.cssText = 'position:fixed;left:0;top:0;width:300px;z-index:9999'; document.body.appendChild(D); let bad = [];
              for (const [k, h] of T) { D.innerHTML = h; const t0 = performance.now(); let good = false; while (performance.now() - t0 < 3000 && !good) { const e = D.firstElementChild; good = e && (e.tagName === 'IMG' ? e.complete && e.naturalWidth > 0 : e.getBoundingClientRect().width > 20 && e.querySelectorAll('path,rect,use').length > 2); if (!good) await new Promise(r => setTimeout(r, 15)); } if (!good) bad.push(k); } D.remove(); return [T.length, bad]; }""")
            ok(r[0] == 53 and not r[1], f'{name}: all 52 cards and the back show {r[1][:6]}')
            if n < 2:
                g = await f.evaluate("(async () => { const L = await window.__casino.strikers3d(); if (!L) return 'not loaded'; const m = L.make(document.createElement('canvas'), { dpr: 1 }); m.size(200, 120); m.kickoff(); m.step(.05); m.r.render(m.s, m.cam); const t = m.r.info.render.triangles; m.dispose(); return t; })()"); ok(isinstance(g, int) and g > 20000, f'{name}: the 3D match runs ({g} triangles)')
            ok(not errs, f'{name}: no page errors {errs[:2]}'); await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
