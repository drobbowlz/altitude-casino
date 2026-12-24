"""The Safari engine (WebKitGTK) plays roulette: real pointer clicks and touches on the layout must put chips down.
Needs: apt-get install webkit2gtk-driver xvfb; pip install selenium.   python3 test/webkit.py [shot.png]"""
import json, os, pathlib, subprocess, sys, time
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.actions.action_builder import ActionBuilder
from selenium.webdriver.common.actions.pointer_input import PointerInput
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8829; fails = 0
def ok(c, m):
    global fails; fails += not c; print(('PASS ' if c else 'FAIL ') + m, flush=True)
xv = subprocess.Popen(['Xvfb', ':97', '-screen', '0', '1500x1100x24'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.environ.update(DISPLAY=':97', WEBKIT_DISABLE_COMPOSITING_MODE='1', LIBGL_ALWAYS_SOFTWARE='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1'); time.sleep(1)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', str(ROOT / 'dist')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.6)
d = None
try:
    o = Options(); o.binary_location = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'; o.add_argument('--automation')
    d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); print(d.execute_script('return navigator.userAgent'))
    for name, W, H in (('phone upright', 390, 664), ('phone sideways', 844, 390), ('computer', 1280, 850)):
        d.set_window_size(W, H); d.get(f'http://localhost:{PORT}/test.html'); time.sleep(1)
        d.execute_script("localStorage.clear(); for (const k of ['altcasino', 'altcasino-test']) { localStorage[k + '.wallet'] = '5000'; localStorage[k + '.settings'] = JSON.stringify({ sound: false }); }"); d.get(f'http://localhost:{PORT}/test.html'); time.sleep(1.5)
        d.execute_script("window.__err = []; addEventListener('error', e => __err.push(e.message)); document.querySelector('[data-play=\"rou\"]').click()"); time.sleep(.8)
        d.execute_script("document.querySelector('#su-sit').click()"); time.sleep(1.8)
        d.execute_script("const b = document.querySelector('#bi-go,#buygo,#bc-go') || [...document.querySelectorAll('#modal .btn-g')].find(x => !x.disabled); b && b.click()"); time.sleep(1.5)
        size = d.execute_script('return [innerWidth, innerHeight]'); st = d.execute_script("const g = window.__casino.game; return [g && g.game, g && g.canBet(), g && g.sel, g && g.avail()]"); print(' ', name, size, st)
        for kind in ('mouse', 'touch'):
            for key in ('n:17', 'red', 'n:32'):
                p = d.execute_script("const r = document.querySelector(`.rc[data-k=\"${arguments[0]}\"]`).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y), z = e && e.closest('[data-k]'); return [x, y, z ? z.dataset.k : (e ? e.tagName + '.' + (e.className.baseVal ?? e.className) : null)]", key)
                b0 = d.execute_script("const b = window.__casino.game.myBets(); return b ? b[arguments[0]] || 0 : 0", key)
                a = ActionBuilder(d, mouse=PointerInput(kind, kind + '1')); a.pointer_action.move_to_location(int(p[0]), int(p[1])); a.pointer_action.pointer_down(); a.pointer_action.pause(.06); a.pointer_action.pointer_up(); a.perform(); time.sleep(.7)
                b1 = d.execute_script("const b = window.__casino.game.myBets(); return b ? b[arguments[0]] || 0 : 0", key); ok(b1 > b0, f'{name}, {kind}: one press on {key} puts a chip down ({b0} → {b1}; under the finger: {p[2]})')
        d.execute_script("window.__casino.game.press('spin')"); time.sleep(1); ok(d.execute_script('return window.__casino.game.inRound() || !!window.__casino.game.spinA'), f'{name}: the wheel spins with those bets')
        if len(sys.argv) > 1: d.save_screenshot(f'{sys.argv[1]}-{W}.png')
        print('  errors', d.execute_script('return window.__err'))
finally:
    if d: d.quit()
    srv.terminate(); xv.terminate()
print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
