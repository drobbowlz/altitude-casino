#!/usr/bin/env python3
"""Build Altitude Casino and publish it as a GitHub release that installed copies update to.

  python3 release.py                 build + publish the version in version.json
  python3 release.py --dry-run       build only (output in release/)
  python3 release.py --base-url URL  (tests) point manifest downloads somewhere else

Before releasing: bump "version" in version.json (always), and "launcher_version"
too if anything under desktop/launcher/ changed. Put a one-line "notes" for players.
"""
import argparse, hashlib, json, os, pathlib, shutil, subprocess, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
REPO = 'drobbowlz/altitude-casino'
OUT = ROOT / 'release'

def run(cmd, cwd=ROOT, env=None):
    print('  $', ' '.join(map(str, cmd)))
    subprocess.run(cmd, cwd=cwd, check=True, env={**os.environ, **(env or {})})

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def build(v, base_url, goos_list=('windows',)):
    shutil.rmtree(OUT, ignore_errors=True); OUT.mkdir()
    run([sys.executable, 'build.py'])
    shutil.copy(ROOT / 'desktop/launcher/casino.html', OUT / 'casino.html')
    ld = f"-s -w -X main.version={v['version']} -X main.launcherVersion={v['launcher_version']}"
    launcher = ROOT / 'desktop/launcher'
    if 'windows' in goos_list:
        run(['go', 'build', '-trimpath', '-ldflags', '-H=windowsgui ' + ld, '-o', str(OUT / 'raw.exe'), '.'], cwd=launcher,
            env={'GOOS': 'windows', 'GOARCH': 'amd64', 'CGO_ENABLED': '0'})
        tools = ROOT / 'desktop/tools'
        if not (tools / 'node_modules').exists(): run(['npm', 'ci', '--silent'], cwd=tools)
        run(['node', 'stamp.mjs', str(OUT / 'raw.exe'), str(OUT / 'AltitudeCasino.exe'), v['launcher_version']], cwd=tools)
        (OUT / 'raw.exe').unlink()
    if 'linux' in goos_list:  # used by the tests
        run(['go', 'build', '-trimpath', '-ldflags', ld, '-o', str(OUT / 'AltitudeCasino-linux'), '.'], cwd=launcher, env={'GOOS': 'linux', 'CGO_ENABLED': '0'})
    exe = OUT / ('AltitudeCasino.exe' if 'windows' in goos_list else 'AltitudeCasino-linux')
    m = {
        'version': v['version'], 'launcher_version': v['launcher_version'], 'min_launcher': v.get('min_launcher', ''),
        'notes': v.get('notes', ''),
        'content': {'url': f"{base_url}/casino.html", 'sha256': sha(OUT / 'casino.html'), 'size': (OUT / 'casino.html').stat().st_size},
        'launcher': {'url': f"{base_url}/{exe.name}", 'sha256': sha(exe), 'size': exe.stat().st_size},
    }
    (OUT / 'manifest.json').write_text(json.dumps(m, indent=2))
    if 'windows' in goos_list:  # fresh-install download
        z = OUT / 'AltitudeCasino-Windows.zip'
        with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.write(OUT / 'AltitudeCasino.exe', 'Altitude Casino/AltitudeCasino.exe')
            zf.write(ROOT / 'desktop/Read me.txt', 'Altitude Casino/Read me.txt')
    print('built', ', '.join(p.name for p in OUT.iterdir()))
    return m

def gh(*args, input_file=None):
    cmd = ['gh', 'api', *args]
    if input_file: cmd += ['--input', str(input_file)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: raise SystemExit(f'gh api failed: {r.stderr or r.stdout}')
    return json.loads(r.stdout) if r.stdout.strip() else {}

def publish(v):
    tag = 'v' + v['version']
    try:
        gh(f'repos/{REPO}/releases/tags/{tag}'); raise SystemExit(f'{tag} already exists: bump version.json first')
    except SystemExit as e:
        if 'already exists' in str(e): raise
    body = (v.get('notes', '') + '\n\nInstalled copies update themselves. New players: download **AltitudeCasino-Windows.zip** below, unzip, and run AltitudeCasino.exe.').strip()
    rel = gh('-X', 'POST', f'repos/{REPO}/releases', '-f', f'tag_name={tag}', '-f', 'target_commitish=main',
             '-f', f"name=Altitude Casino {v['version']}", '-f', f'body={body}')
    up = f"https://uploads.github.com/repos/{REPO}/releases/{rel['id']}/assets?name="
    for name in ['casino.html', 'AltitudeCasino.exe', 'AltitudeCasino-Windows.zip', 'manifest.json']:  # manifest last
        gh('-X', 'POST', up + name, '-H', 'Content-Type: application/octet-stream', input_file=OUT / name)
        print('  uploaded', name)
    print('published', rel['html_url'])

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--base-url')
    ap.add_argument('--linux', action='store_true', help='tests: build a Linux launcher instead of Windows')
    a = ap.parse_args()
    v = json.loads((ROOT / 'version.json').read_text())
    base = a.base_url or f"https://github.com/{REPO}/releases/download/v{v['version']}"
    build(v, base, ('linux',) if a.linux else ('windows',))
    if not a.dry_run and not a.base_url: publish(v)
