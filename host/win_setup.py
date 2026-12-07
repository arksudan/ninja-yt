"""Ninja YT — Windows setup and doctor. Started by install.bat / doctor.bat with a working Python.

  python win_setup.py            install: yt-dlp + ffmpeg, host launcher, host manifest, registry, self test
  python win_setup.py --doctor   print a full diagnostic report and copy it to the clipboard
"""
import os, sys, json, struct, subprocess, shutil, glob, platform, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
NAME = 'com.ytdlp.downloader'
EXT_ID = 'ejjbncibmbijlgpfapfkkdnpndfklpoe'
HOST_PY = os.path.join(HERE, 'ytdlp_host.py')
LAUNCHER = os.path.join(HERE, 'ytdlp_host.bat')
MANIFEST = os.path.join(HERE, NAME + '.json')
LAD = os.environ.get('LOCALAPPDATA', os.path.expanduser('~\\AppData\\Local'))
LINKS = os.path.join(LAD, 'Microsoft', 'WinGet', 'Links')
KEYS = {'Google Chrome': r'Software\Google\Chrome', 'Microsoft Edge': r'Software\Microsoft\Edge',
        'Brave': r'Software\BraveSoftware\Brave-Browser', 'Chromium': r'Software\Chromium', 'Vivaldi': r'Software\Vivaldi'}
NOWIN = 0x08000000
WARN = []


def say(*a):
    print(*a, flush=True)


def run(cmd, timeout=None, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout, **kw)


def host_call(msg, timeout=180):
    """Talk to the host exactly like Chrome does: through the .bat launcher, length-prefixed JSON."""
    b = json.dumps(msg).encode('utf-8')
    try:
        p = subprocess.run([LAUNCHER, 'chrome-extension://%s/' % EXT_ID], input=struct.pack('I', len(b)) + b, capture_output=True, timeout=timeout)
    except Exception as e:
        return {'ok': False, 'error': 'could not start launcher: %s' % e}
    out = p.stdout
    if len(out) < 4:
        return {'ok': False, 'error': 'no reply from host (exit %s)' % p.returncode,
                'stderr': p.stderr.decode('utf-8', 'replace')[-2000:]}
    n = struct.unpack('I', out[:4])[0]
    try:
        return json.loads(out[4:4 + n].decode('utf-8'))
    except Exception as e:
        return {'ok': False, 'error': 'bad reply: %s' % e, 'raw': out[:400].decode('utf-8', 'replace')}


def find_ffmpeg():
    p = shutil.which('ffmpeg') or (os.path.join(LINKS, 'ffmpeg.exe') if os.path.exists(os.path.join(LINKS, 'ffmpeg.exe')) else None)
    if p:
        return p
    hits = glob.glob(os.path.join(LAD, 'Microsoft', 'WinGet', 'Packages', '*FFmpeg*', '**', 'ffmpeg.exe'), recursive=True)
    if hits:
        return hits[0]
    try:
        import importlib
        importlib.invalidate_caches()
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def pip(*pkgs):
    say('   pip install -U ' + ' '.join(pkgs))
    p = run([sys.executable, '-m', 'pip', 'install', '--user', '-U', '--disable-pip-version-check'] + list(pkgs), timeout=900)
    if p.returncode != 0:
        # some Pythons (venv / store) refuse --user: try without it
        p = run([sys.executable, '-m', 'pip', 'install', '-U', '--disable-pip-version-check'] + list(pkgs), timeout=900)
    if p.returncode != 0:
        say('!! pip failed:\n' + '\n'.join((p.stdout + p.stderr).strip().splitlines()[-8:]))
        WARN.append('pip install %s failed' % ' '.join(pkgs))
    return p.returncode == 0


def install():
    say('== Ninja YT installer (Windows) ==')
    say('Folder: ' + ROOT)
    say('Python: %s (%s)' % (sys.executable, sys.version.split()[0]))
    low = ROOT.lower()
    if any(s in low for s in ('\\downloads\\', '\\temp\\', '\\appdata\\local\\temp', '$recycle.bin')):
        say('!! WARNING: this folder looks temporary. Move NinjaYT somewhere permanent')
        say('!! (e.g. %USERPROFILE%\\NinjaYT) and run install.bat again from there.')
        WARN.append('temporary folder')
    if not os.path.exists(HOST_PY):
        say('!! host\\ytdlp_host.py is missing — unzip the whole NinjaYT folder again.')
        return 1

    # 1) launcher + manifest + registry FIRST, so "native messaging host not found" can't be left behind
    say('-- host launcher: ' + LAUNCHER)
    with open(LAUNCHER, 'w', newline='\r\n') as f:
        f.write('@echo off\n"%s" -u "%%~dp0ytdlp_host.py" %%*\n' % sys.executable)
    with open(MANIFEST, 'w', encoding='utf-8') as f:
        json.dump({'name': NAME, 'description': 'yt-dlp', 'path': LAUNCHER, 'type': 'stdio',
                   'allowed_origins': ['chrome-extension://%s/' % EXT_ID]}, f, indent=1)
    say('-- host manifest: ' + MANIFEST)
    import winreg
    for b, k in KEYS.items():
        try:
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, k + '\\NativeMessagingHosts\\' + NAME) as h:
                winreg.SetValueEx(h, '', 0, winreg.REG_SZ, MANIFEST)
            say('-- linked: ' + b)
        except OSError as e:
            say('!! could not write registry for %s: %s' % (b, e))
            WARN.append('registry ' + b)

    # 2) yt-dlp (pip — no admin needed)
    say('-- yt-dlp')
    pip('yt-dlp')

    # 3) ffmpeg: existing, else winget (full build incl. ffprobe), else the pip wheel
    say('-- ffmpeg')
    ff = find_ffmpeg()
    if not ff and shutil.which('winget'):
        say('   winget install Gyan.FFmpeg (can take a few minutes)')
        try:
            run(['winget', 'install', '-e', '--id', 'Gyan.FFmpeg', '--scope', 'user', '--silent',
                 '--accept-package-agreements', '--accept-source-agreements'], timeout=1200)
        except Exception as e:
            say('   winget failed: %s' % e)
        ff = find_ffmpeg()
    if not ff:
        say('   using the imageio-ffmpeg wheel instead')
        pip('imageio-ffmpeg')
        ff = find_ffmpeg()
    say('   ffmpeg: %s' % (ff or 'NOT FOUND'))
    if not ff:
        WARN.append('ffmpeg missing')

    # 4) verify, exactly the way Chrome will start the host
    say('-- verify (host started through the launcher, like Chrome does)')
    d = host_call({'action': 'diag'}, timeout=120)
    if not d.get('ok'):
        say('!! host did not answer: ' + json.dumps(d)[:600])
        WARN.append('host self test failed')
    else:
        say('   yt-dlp: %s | ffmpeg: %s' % (d.get('yt_dlp_version'), (d.get('ffmpeg_version') or '')[:60]))
        for b, m in (d.get('host_manifests') or {}).items():
            ok = m.get('path_exists') and ('chrome-extension://%s/' % EXT_ID) in (m.get('allowed_origins') or [])
            say('   %s %s' % ('OK ' if ok else 'BAD', b))
        if d.get('yt_dlp_version') == 'NOT FOUND':
            WARN.append('yt-dlp missing')
    say('-- self test: YouTube video info')
    r = host_call({'action': 'info', 'url': 'https://www.youtube.com/watch?v=jNQXAC9IVRw'}, timeout=180)
    say('   ' + ('OK: ' + str(r.get('title')) if r.get('ok') else 'FAILED: ' + str(r.get('error'))))
    if not r.get('ok'):
        WARN.append('self test: ' + str(r.get('error'))[:120])

    say('')
    if WARN:
        say('Finished WITH WARNINGS: ' + '; '.join(WARN))
        say('If stuck: run doctor.bat and paste the copied report to the AI with HANDOFF.md.')
    else:
        say('All good.')
    say('Now:')
    say(' 1) chrome://extensions -> Developer mode ON -> Load unpacked -> pick: ' + os.path.join(ROOT, 'extension'))
    say('    (if already loaded: press its reload button)')
    say(' 2) Close ALL Chrome windows and open Chrome again.')
    return 0


def doctor():
    L = ['===== NINJA YT DOCTOR REPORT (Windows) =====',
         'Paste this whole report to the AI together with HANDOFF.md.',
         'time: ' + datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
         'folder: ' + ROOT, 'os: ' + platform.platform(), 'python: %s %s' % (sys.executable, sys.version.split()[0])]
    try:
        L.append('extension version: ' + json.load(open(os.path.join(ROOT, 'extension', 'manifest.json'), encoding='utf-8-sig'))['version'])
    except Exception as e:
        L.append('extension manifest: ERROR %s' % e)
    L.append('')
    L.append('--- files ---')
    for f in (HOST_PY, LAUNCHER, MANIFEST):
        L.append('%s %s' % ('exists ' if os.path.exists(f) else 'MISSING', f))
    if os.path.exists(LAUNCHER):
        L.append('launcher content:\n' + open(LAUNCHER, encoding='utf-8', errors='replace').read().strip())
    if os.path.exists(MANIFEST):
        L.append('manifest content:\n' + open(MANIFEST, encoding='utf-8', errors='replace').read().strip())
    L.append('')
    L.append('--- registry (HKCU ...\\NativeMessagingHosts\\%s) ---' % NAME)
    import winreg
    for b, k in KEYS.items():
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, k + '\\NativeMessagingHosts\\' + NAME) as h:
                v = winreg.QueryValueEx(h, '')[0]
                L.append('%s: %s %s' % (b, v, '' if os.path.exists(v) else '(FILE MISSING)'))
        except OSError:
            L.append('%s: NOT REGISTERED' % b)
    for hive, hn in ((winreg.HKEY_LOCAL_MACHINE, 'HKLM'),):
        try:
            with winreg.OpenKey(hive, 'Software\\Google\\Chrome\\NativeMessagingHosts\\' + NAME) as h:
                L.append('%s Chrome (overrides?): %s' % (hn, winreg.QueryValueEx(h, '')[0]))
        except OSError:
            pass
    L.append('')
    L.append('--- tools ---')
    L.append('winget: %s' % (shutil.which('winget') or 'NOT FOUND'))
    L.append('yt-dlp on PATH: %s' % (shutil.which('yt-dlp') or 'no'))
    L.append('ffmpeg found: %s' % (find_ffmpeg() or 'NOT FOUND'))
    L.append('')
    L.append('--- host test: ping (through the launcher) ---')
    L.append(json.dumps(host_call({'action': 'ping'}, timeout=60)))
    L.append('--- host test: diag ---')
    L.append(json.dumps(host_call({'action': 'diag'}, timeout=120), indent=1))
    L.append('--- host test: video info (YouTube) ---')
    L.append(json.dumps(host_call({'action': 'info', 'url': 'https://www.youtube.com/watch?v=jNQXAC9IVRw'}, timeout=180))[:1500])
    L.append('===== END REPORT =====')
    text = '\n'.join(L)
    print(text)
    try:
        report = os.path.join(os.environ.get('TEMP', HERE), 'ninjayt-report.txt')
        open(report, 'w', encoding='utf-8').write(text)
        subprocess.run(['clip'], input=('﻿' + text).encode('utf-16-le'), check=True)
        print('\n>> Report copied to the clipboard (also saved to %s).' % report)
    except Exception as e:
        print('\n>> Could not copy automatically (%s) — select the text above and copy it.' % e)
    return 0


if __name__ == '__main__':
    sys.exit(doctor() if '--doctor' in sys.argv else install())
