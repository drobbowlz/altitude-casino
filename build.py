import pathlib
s=pathlib.Path('src')
html=(s/'index.html').read_text()
# ---- art: rendered images (art/render.py, art/textures.py) and the card faces, packed into the page ----
import base64 as _b, json as _j
_art={f.stem:_b.b64encode(f.read_bytes()).decode() for f in sorted((s/'img').glob('*.webp'))}
_covers={k:_art.pop(k) for k in list(_art) if k.startswith('cover-')}  # the wide game pictures are only for the launcher window
_cards=_j.loads((s/'cards.json').read_text())
# 4K versions of the big pictures (art/render.py --4k writes src/img4k): the PC launcher carries them (its picture pack);
# the phone/web page carries the HD ones and fetches 4K only on big screens (server/public/img4k).
_art4k={f.stem:_b.b64encode(f.read_bytes()).decode() for f in sorted((s/'img4k').glob('*.webp'))} if (s/'img4k').exists() else {}
_covers.update({k:_art4k.pop(k) for k in list(_art4k) if k.startswith('cover-')})
def _artjs(a, k4):
    return ('const ART=(()=>{const b='+_j.dumps(a,separators=(',',':'))+',o={};for(const k in b){const t=atob(b[k]),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);'
      'o[k]=URL.createObjectURL(new Blob([u],{type:"image/webp"}));}return o})();\n'
      'const ART4K='+_j.dumps(k4)+';\nconst CARDART='+_j.dumps([_cards[str(i)] for i in range(52)],separators=(',',':'))+';')
# Some preview windows rewrite every http:// in a file to https://, which breaks the name tag inside card pictures (they went blank,
# Dec 24). Written as http:\\/\\/ the scripts mean exactly the same and there is nothing to rewrite. test/preview.py checks it.
_ns=lambda js: js.replace('http://www.w3.org', 'http:\\/\\/www.w3.org')
ART_JS=_ns(_artjs(_art, sorted(_art4k)))
# The cosmic sets' moving pictures (art/cosmos.py) are big and only shown when somebody at your table wears one: the desktop page carries the
# stills and gets a loop from the casino's own website when it needs it.
import re as _re
_loop=lambda k: bool(_re.match(r'^(pfpa|rkga|rkna|rkra)-d(hole|nova|whale|tess|ufo|arch)$|^cz-', k))
SITE='https://altitude-casino.onrender.com'
_sm=_j.dumps(_j.loads((s/'summit.json').read_text()),separators=(',',':'))  # where the trail runs in the menu's mountain pictures
html=html.replace('/*CSS*/',(s/'style.css').read_text()).replace('/*ENGINE*/',(s/'engine.js').read_text()).replace('/*POKER*/',(s/'poker.js').read_text()).replace('/*BINGO*/',(s/'bingo.js').read_text()).replace('/*HOST*/',(s/'host.js').read_text()).replace('/*APP*/',_ns((s/'app.js').read_text()).replace('/*PEAK*/',(s/'peak.js').read_text().replace('/*PEAKPATH*/[]',(s/'peak.json').read_text())).replace('/*STRIKERS*/',(s/'strikers.js').read_text()).replace('/*BLOW*/',(s/'blowdown.js').read_text()).replace('/*PEELCARDS*/',(s/'peel.js').read_text()).replace('/*DJW*/',(s/'djwild.js').read_text()).replace('/*HCF*/',(s/'hcflush.js').read_text()).replace('/*DRAGON*/',(s/'dragon.js').read_text()).replace('/*FESTIVAL*/',(s/'festival.js').read_text()).replace('/*PLAINS*/',(s/'plains.js').read_text()).replace('/*OIL*/',(s/'oil.js').read_text()).replace('/*PAIGOW*/',(s/'paigow.js').read_text()).replace('/*PRESTIGE*/',(s/'prestige.js').read_text().replace('/*TREE*/{}',(s/'tree.json').read_text())).replace('/*COSMIC*/',(s/'cosmic.js').read_text()).replace('/*PLAY*/',(s/'play.js').read_text()).replace('/*HALL*/',(s/'caller.js').read_text().replace('/*CALLERMAP*/ null',(s/'caller.json').read_text())+(s/'hallfx.js').read_text()+(s/'hall.js').read_text()).replace('/*PARTY*/',(s/'party.js').read_text()).replace('/*SMTSTUD*/',(s/'summit-stud.js').read_text()).replace('/*SUMMIT*/{}',_sm)).replace('/*ART*/',ART_JS)
# Turbo Strikers' live 3D match (src/strikers3d.js with three.js, bundled by esbuild when art/ has its packages; the result is committed).
# The desktop page and test.html carry it as text, the web page links it; either way it only runs when a match is near.
_es=pathlib.Path('art/node_modules/.bin/esbuild'); _g=s/'gen'/'strikers3d.min.js'; _g.parent.mkdir(exist_ok=True)
if _es.exists() and (not _g.exists() or any((s/f).stat().st_mtime > _g.stat().st_mtime for f in ('strikers3d.js','strikers-car.js'))):
    import subprocess as _sp
    _sp.run([str(_es),'src/strikers3d.js','--bundle','--minify','--format=iife','--global-name=Strikers3D',f'--alias:three={pathlib.Path("art/node_modules/three/build/three.module.js").resolve()}',f'--outfile={_g}','--log-level=error'],check=True)
_s3=_ns(_g.read_text()); assert '</script' not in _s3.lower() and '<!--' not in _s3
S3D_TAG='<script type="text/plain" id="s3d">'+_s3+'</script>'
assert html.count('<!--S3D-->')==1; html=html.replace('<!--S3D-->', S3D_TAG)
pathlib.Path('dist').mkdir(exist_ok=True)
pathlib.Path('dist/index.html').write_text(html)
print('built', len(html)//1024, 'KB')

# ---- desktop build: offline fonts, desktop flag ----
import base64
fp=pathlib.Path('desktop/fontpkgs')
if not any(fp.glob('*/package/files')):
    import subprocess
    fp.mkdir(parents=True, exist_ok=True)
    subprocess.run(['npm','pack','@fontsource/cinzel@5.3.0','@fontsource/barlow@5.3.0','@fontsource/barlow-condensed@5.3.0','@fontsource/outfit@5.3.0'],cwd=fp,check=True,capture_output=True)
    for t in fp.glob('*.tgz'):
        d=fp/t.stem; d.mkdir(exist_ok=True); subprocess.run(['tar','-xzf',str(t),'-C',str(d)],check=True)
faces=[('Cinzel','fontsource-cinzel-5.3.0','cinzel',[500,700]),('Barlow','fontsource-barlow-5.3.0','barlow',[400,500,600]),('Barlow Condensed','fontsource-barlow-condensed-5.3.0','barlow-condensed',[500,600,700,800]),('Outfit','fontsource-outfit-5.3.0','outfit',[400,500,600,700,800])]
css=''
for fam,pkg,slug,ws in faces:
    for w in ws:
        f=next(fp.glob(f'*{pkg.split("-",1)[1].rsplit("-",1)[0]}*/package/files/{slug}-latin-{w}-normal.woff2'))
        css+="@font-face{font-family:'%s';font-style:normal;font-weight:%d;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(fam,w,base64.b64encode(f.read_bytes()).decode())
d=html
start=d.index('<link rel="preconnect"'); end=d.index('rel="stylesheet">')+len('rel="stylesheet">')
# ---- the picture pack (2.0): on a PC the pictures live inside the launcher program and it serves them at /pack/, so the game file an
# update downloads stays small (launchers before 1.4.0 refuse one over 32 MB). desktop/pack.json lists what the launcher `min_launcher`
# asks for has in it; a picture that is new or changed since then travels inside the page. A release whose min_launcher is its own new
# launcher_version starts a new pack with everything.
import hashlib as _hh
_v=_j.loads(pathlib.Path('version.json').read_text()); _pj=pathlib.Path('desktop/pack.json'); _pd=pathlib.Path('desktop/launcher/pack'); _pd.mkdir(parents=True, exist_ok=True)
_now={k:f'{k}.{_hh.sha1(_b.b64decode(v)).hexdigest()[:10]}.webp' for k,v in {**_art, **_art4k}.items() if not _loop(k)}
_far={k:f'{SITE}/art/{k}.{_hh.sha1(_b.b64decode(v)).hexdigest()[:10]}.webp' for k,v in _art.items() if _loop(k)}
_pk=_j.loads(_pj.read_text()) if _pj.exists() else {}
if _v.get('min_launcher')==_v['launcher_version'] and _pk.get('launcher')!=_v['launcher_version'] or not _pk:
    _pk={'launcher':_v['launcher_version'],'files':sorted(_now.values())}; _pj.write_text(_j.dumps(_pk,indent=0)+'\n')
_in={k:f for k,f in _now.items() if f in set(_pk['files'])}
for f in _pd.glob('*'):
    if f.name not in _in.values(): f.unlink()
for k,f in _in.items():
    if not (_pd/f).exists(): (_pd/f).write_bytes(_b.b64decode({**_art, **_art4k}[k]))
ART_JSPC=_ns(_artjs({k:v for k,v in {**_art, **_art4k}.items() if k not in _in and k not in _far}, [])).replace('}return o})();','}const p='+_j.dumps(_in,separators=(',',':'))+';Object.assign(o,'+_j.dumps(_far,separators=(',',':'))+');for(const k in p)o[k]=new URL("/pack/"+p[k],location.href).href;return o})();',1)
assert 'const p=' in ART_JSPC
d=d.replace(ART_JS, ART_JSPC, 1)
d=d[:start]+'<link rel="icon" type="image/png" href="/favicon.ico">\n<style>\n'+css+'</style>\n<script>window.__DESKTOP=true;</script>'+d[end:]
web=html[:start]+'<style>\n'+css+'</style>'+html[end:]  # the web build carries its own fonts too, so it looks the same offline or behind a strict network
pathlib.Path('dist/index.html').write_text(web)
print('web page with fonts', len(web)//1024, 'KB')
# ---- a separate test build (dist/test.html): its own saves, "online" tables run inside the page, test tools on ----
# ---- Danny's dev panel (src/dev): one script the server hands to a browser that shows the developer key; test.html carries it as text
_dev=(s/'dev'/'tools.js').read_text().replace('/*DEVCSS*/', (s/'dev'/'tools.css').read_text().replace('\\','\\\\').replace('`','\\`')); assert '</script' not in _dev.lower()
pathlib.Path('server/dev.js').write_text(_dev)
test=web.replace(S3D_TAG, S3D_TAG+'<script type="text/plain" id="devjs">'+_ns(_dev)+'</script>', 1).replace('<title>Altitude Casino</title>', '<title>Altitude Casino · TEST</title>\n<script>window.__TEST=true;</script>', 1)  # HD pictures only: the file has to open on a phone
assert '__TEST' in test
pathlib.Path('dist/test.html').write_text(test)
d=d.replace('<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">','<meta name="viewport" content="width=device-width, initial-scale=1">')
assert 'fonts.googleapis' not in d
pathlib.Path('desktop/launcher').mkdir(parents=True,exist_ok=True)
pathlib.Path('desktop/launcher/casino.html').write_text(d)
print('desktop page', len(d)//1024, 'KB')
# ---- the launcher window (library, downloads, settings) ----
_la={k:'data:image/webp;base64,'+(_art4k.get(f) or _art.get(f) or _covers[f]) for k,f in [('hero','hero-wide'),('bj','cover-bj'),('uth','cover-uth'),('rou','cover-rou'),('slots','cover-slots'),('poker','cover-poker'),('tcp','cover-tcp')]}
lh=(s/'launcher.html').read_text().replace('/*FONTS*/', css).replace('/*LAUNCHART*/{}', _j.dumps(_la))
pathlib.Path('desktop/launcher/launcher.html').write_text(lh)
pathlib.Path('dist/launcher.html').write_text(lh)
print('launcher page', len(lh)//1024, 'KB')
# ---- the phone and browser version, served by the casino server itself (server/public) ----
# Same page as the web build, plus: the server address is the page's own, an app manifest so it can be added to a
# home screen, and the version it was built from (the server tells open pages when a newer one is live).
ver=_j.loads(pathlib.Path('version.json').read_text())['version']
pub=pathlib.Path('server/public'); pub.mkdir(parents=True, exist_ok=True)
head=('<meta name="theme-color" content="#120c08"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Altitude">'
      '<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
      '<script>window.__WEB=true;window.__VERSION=%s;</script>') % _j.dumps(ver)
# The web page LINKS its pictures instead of carrying them (the desktop page and test.html still carry them, to work
# offline): each picture is its own file named after its content (server/public/art/<name>.<hash>.webp), so browsers
# keep it for a year and a changed picture gets a new name. The page drops from ~9 MB to ~1.5 MB: it opens
# several times faster, an update re-downloads only the page, and pictures stream in as they're needed.
import hashlib as _hl
_ad=pub/'art'; _ad.mkdir(parents=True, exist_ok=True); _names={}
for f in sorted((s/'img').glob('*.webp')):
    if f.stem.startswith('cover-'): continue
    _bb=f.read_bytes(); _fn=f'{f.stem}.{_hl.sha1(_bb).hexdigest()[:10]}.webp'; _names[f.stem]=_fn
    if not (_ad/_fn).exists(): (_ad/_fn).write_bytes(_bb)
for f in _ad.glob('*.webp'):
    if f.name not in _names.values(): f.unlink()
_sn='strikers3d.'+_hl.sha1(_s3.encode()).hexdigest()[:10]+'.js'; (_ad/_sn).write_text(_s3)
for f in _ad.glob('strikers3d.*.js'):
    if f.name!=_sn: f.unlink()
ART_JS_WEB=('const ART=(()=>{const b='+_j.dumps(_names,separators=(',',':'))+',o={};for(const k in b)o[k]=new URL("/art/"+b[k],location.href).href;return o})();\n'
  'const ART4K='+_j.dumps(sorted(_art4k))+';\nconst CARDART='+_j.dumps([_cards[str(i)] for i in range(52)],separators=(',',':'))+';')
# the first screen's pictures start downloading with the page itself
_pre=''.join(f'<link rel="preload" as="image" href="/art/{_names[k]}"{m}>' for k, m in [('logo',''),('wordmark',''),('summit-far-l',' media="(orientation: landscape)"'),('summit-near-l',' media="(orientation: landscape)"'),('summit-far-p',' media="(orientation: portrait)"'),('summit-near-p',' media="(orientation: portrait)"')] if k in _names)
head=head+_pre
assert web.count(ART_JS)==1
assert web.count(S3D_TAG)==1
phone=web.replace(S3D_TAG, f'<script>window.__S3D="/art/{_sn}"</script>', 1).replace(ART_JS, ART_JS_WEB, 1).replace('<title>Altitude Casino</title>', '<title>Altitude Casino</title>\n'+head, 1)
phone=phone.replace('content="width=device-width, initial-scale=1, maximum-scale=1"', 'content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"', 1)
assert '__WEB' in phone
(pub/'index.html').write_text(phone)
(pub/'version.json').write_text(_j.dumps({'version': ver}))
(pub/'img4k').mkdir(exist_ok=True)
for f in (pub/'img4k').glob('*.webp'):
    if f.stem not in _art4k: f.unlink()
for k in _art4k: (pub/'img4k'/(k+'.webp')).write_bytes(_b.b64decode(_art4k[k]))
(pub/'manifest.webmanifest').write_text(_j.dumps({'name': 'Altitude Casino', 'short_name': 'Altitude', 'start_url': '/', 'scope': '/', 'display': 'standalone',
  'orientation': 'any', 'background_color': '#120c08', 'theme_color': '#120c08', 'description': 'Real casino rules and real odds. Play money only.',
  'icons': [{'src': '/icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': '/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
            {'src': '/icon-maskable.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}]}, indent=1))
# The home-screen icons are made from the launcher icon once and committed; a machine without Pillow keeps them as they are.
_icons=[(192, .06, 'icon-192.png'), (512, .06, 'icon-512.png'), (512, .16, 'icon-maskable.png'), (180, .08, 'apple-touch-icon.png')]
# 2.0: once the rendered logo tile exists (src/img/logo-tile.webp), the icons come from it, on the tile's own navy.
_tile=s/'img'/'logo-tile.webp'
try: from PIL import Image # GitHub's release machine has none: it keeps the committed icons
except ImportError: Image=None
if Image and (not all((pub/n).exists() for _, _, n in _icons) or (_tile.exists() and any((pub/n).stat().st_mtime < _tile.stat().st_mtime for _, _, n in _icons if (pub/n).exists()))):
    _ic=Image.open(_tile if _tile.exists() else 'desktop/launcher/icon_1024.png').convert('RGBA')
    _bgc=(12, 20, 40, 255) if _tile.exists() else (18, 12, 8, 255)
    for size, pad, name in _icons:
        bg=Image.new('RGBA', (size, size), _bgc); inner=int(size*(1-2*pad)); im=_ic.resize((inner, inner), Image.LANCZOS)
        bg.alpha_composite(im, ((size-inner)//2, (size-inner)//2)); bg.convert('RGB').save(pub/name, optimize=True)
print('phone page', len(phone)//1024, 'KB, version', ver)
# ---- the developer console (Altitude Dev): the page is built into desktop/devtool/AltitudeDev.exe ----
pathlib.Path('desktop/devtool/dev.html').write_text((s/'dev.html').read_text())
