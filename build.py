import pathlib
s=pathlib.Path('src')
html=(s/'index.html').read_text()
html=html.replace('/*CSS*/',(s/'style.css').read_text()).replace('/*ENGINE*/',(s/'engine.js').read_text()).replace('/*HOST*/',(s/'host.js').read_text()).replace('/*APP*/',(s/'app.js').read_text())
pathlib.Path('dist').mkdir(exist_ok=True)
pathlib.Path('dist/index.html').write_text(html)
print('built', len(html)//1024, 'KB')

# ---- desktop build: offline fonts, desktop flag ----
import base64
fp=pathlib.Path('desktop/fontpkgs')
if not any(fp.glob('*/package/files')):
    import subprocess
    fp.mkdir(parents=True, exist_ok=True)
    subprocess.run(['npm','pack','@fontsource/cinzel@5.3.0','@fontsource/barlow@5.3.0','@fontsource/barlow-condensed@5.3.0'],cwd=fp,check=True,capture_output=True)
    for t in fp.glob('*.tgz'):
        d=fp/t.stem; d.mkdir(exist_ok=True); subprocess.run(['tar','-xzf',str(t),'-C',str(d)],check=True)
faces=[('Cinzel','fontsource-cinzel-5.3.0','cinzel',[500,700]),('Barlow','fontsource-barlow-5.3.0','barlow',[400,500,600]),('Barlow Condensed','fontsource-barlow-condensed-5.3.0','barlow-condensed',[500,600,700,800])]
css=''
for fam,pkg,slug,ws in faces:
    for w in ws:
        f=next(fp.glob(f'*{pkg.split("-",1)[1].rsplit("-",1)[0]}*/package/files/{slug}-latin-{w}-normal.woff2'))
        css+="@font-face{font-family:'%s';font-style:normal;font-weight:%d;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(fam,w,base64.b64encode(f.read_bytes()).decode())
d=html
start=d.index('<link rel="preconnect"'); end=d.index('rel="stylesheet">')+len('rel="stylesheet">')
d=d[:start]+'<link rel="icon" type="image/png" href="/favicon.ico">\n<style>\n'+css+'</style>\n<script>window.__DESKTOP=true;</script>'+d[end:]
d=d.replace('<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">','<meta name="viewport" content="width=device-width, initial-scale=1">')
assert 'fonts.googleapis' not in d
pathlib.Path('desktop/launcher').mkdir(parents=True,exist_ok=True)
pathlib.Path('desktop/launcher/casino.html').write_text(d)
print('desktop page', len(d)//1024, 'KB')
# ---- the launcher window (library, downloads, settings) ----
lh=(s/'launcher.html').read_text().replace('/*FONTS*/', css)
pathlib.Path('desktop/launcher/launcher.html').write_text(lh)
pathlib.Path('dist/launcher.html').write_text(lh)
print('launcher page', len(lh)//1024, 'KB')
