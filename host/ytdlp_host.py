#!/bin/sh
"true" '''\'
# Shell part (Python sees a string): Chrome starts this file directly. Use a real python,
# not Apple's /usr/bin/python3 stub, which dies when a GUI app like Chrome launches it.
for p in /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3 /usr/bin/python3; do
  [ -x "$p" ] && exec "$p" "$0" "$@"
done
exec python3 "$0" "$@"
'''
"""Ninja YT native host: talks to the Chrome extension and runs yt-dlp. Works on macOS and Windows."""
import sys, json, struct, subprocess, os, re, shutil, glob

WIN = os.name == 'nt'
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
try:   # install.sh copied the host out of a macOS-protected folder: the git checkout is elsewhere
    with open(os.path.join(HERE, 'repo_path.txt'), encoding='utf-8') as _f:
        REPO = _f.read().strip() or REPO
except OSError:
    pass

if WIN:
    import msvcrt   # native messaging is binary: no \r\n translation on stdin/stdout
    msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
    msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    LAD = os.environ.get('LOCALAPPDATA', os.path.expanduser('~\\AppData\\Local'))
    BINS = [os.path.join(LAD, 'Microsoft', 'WinGet', 'Links'),
            os.path.join(os.path.dirname(sys.executable), 'Scripts')]
    try:
        import site
        BINS.append(os.path.join(os.path.dirname(site.getusersitepackages()), 'Scripts'))
    except Exception:
        pass
    NOWIN = 0x08000000  # CREATE_NO_WINDOW: no console flashing for yt-dlp / ffmpeg
else:
    LAD = ''
    BINS = ['/opt/homebrew/bin', '/usr/local/bin', os.path.expanduser('~/.local/bin'), '/usr/bin']
    NOWIN = 0
# Chrome starts the host with a bare PATH: add the usual install dirs so yt-dlp/ffmpeg are found.
os.environ['PATH'] = os.pathsep.join(BINS + [os.environ.get('PATH', '')])
os.environ['PYTHONIOENCODING'] = 'utf-8'
os.environ['PYTHONUTF8'] = '1'


def _can_import(mod):
    try:
        __import__(mod)
        return True
    except Exception:
        return False


def find_ytdlp():
    """yt-dlp as a command list: the yt-dlp program, or `python -m yt_dlp` (pip install)."""
    p = shutil.which('yt-dlp')
    if p:
        return [p]
    if _can_import('yt_dlp'):
        return [sys.executable, '-m', 'yt_dlp']
    return None


def find_ffmpeg():
    p = shutil.which('ffmpeg')
    if p:
        return p
    if WIN:   # winget package folder (when the Links shim is missing), then the pip wheel
        hits = glob.glob(os.path.join(LAD, 'Microsoft', 'WinGet', 'Packages', '*FFmpeg*', '**', 'ffmpeg.exe'), recursive=True)
        if hits:
            return hits[0]
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


YTDLP = find_ytdlp()
FFMPEG = find_ffmpeg()
OUT = os.path.join(os.path.expanduser('~'), 'Downloads')
VF = {'mp4', 'mkv', 'webm', 'mov'}
AF = {'mp3', 'm4a', 'wav', 'flac', 'opus'}
NEEDS_LOGIN = re.compile(r'login|log in|logged|sign in|cookies|private|rate.?limit|not available|empty media|unable to extract', re.I)
YTDLP_MISSING = 'yt-dlp not found: run ' + ('install.bat again (it pip-installs yt-dlp)' if WIN else 'brew install yt-dlp')
FFMPEG_MISSING = 'ffmpeg not found: run ' + ('install.bat again (it installs ffmpeg)' if WIN else 'brew install ffmpeg')


def read():
    raw = sys.stdin.buffer.read(4)
    if len(raw) < 4:
        sys.exit(0)
    n = struct.unpack('I', raw)[0]
    return json.loads(sys.stdin.buffer.read(n).decode('utf-8'))


def send(o):
    b = json.dumps(o).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('I', len(b)) + b)
    sys.stdout.buffer.flush()


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace',
                          creationflags=NOWIN, **kw)


def reveal(path):
    """Show the finished file in Finder / Explorer."""
    try:
        if WIN:
            subprocess.Popen(['explorer', '/select,', os.path.normpath(path)])
        else:
            subprocess.run(['open', '-R', path])
    except Exception:
        pass


def fix_url(url):
    """Sites that need a different entry URL to work without login."""
    m = re.match(r'https?://(?:www\.)?vimeo\.com/(?:.*?/)?(\d+)(?:/([0-9a-f]+))?', url)
    if m:
        u = 'https://player.vimeo.com/video/' + m.group(1)
        if m.group(2):
            u += '?h=' + m.group(2)
        return u, ['--referer', url]
    return url, []


def ytdlp(args, url, referer=None):
    """Run yt-dlp; if the site wants a login, retry with Chrome's cookies."""
    url, extra_args = fix_url(url)
    if referer and '--referer' not in extra_args and str(referer).startswith('http'):
        extra_args = extra_args + ['--referer', str(referer)]   # embedded players (Vimeo) check the page they sit on
    base = YTDLP + ['--ffmpeg-location', FFMPEG or 'ffmpeg', '--no-playlist', '--no-warnings', '--encoding', 'utf-8'] + extra_args
    p = run(base + args + [url])
    if p.returncode != 0 and NEEDS_LOGIN.search(p.stderr or ''):
        p = run(base + ['--cookies-from-browser', 'chrome'] + args + [url])
    return p


def err(p):
    lines = [l for l in (p.stderr or '').splitlines() if l.strip()]
    msg = (lines[-1] if lines else 'unknown error').replace('ERROR: ', '')
    if 'DRM' in msg:
        return 'DRM-protected video — the site encrypts it, so it cannot be downloaded'
    return msg[:300]


def fail(p):
    """Error reply with everything needed to debug it (shown in the extension's report)."""
    return {'ok': False, 'error': err(p), 'exit_code': p.returncode,
            'cmd': ' '.join(str(a) for a in (p.args or [])),
            'stderr_tail': '\n'.join((p.stderr or '').splitlines()[-60:]),
            'stdout_tail': '\n'.join((p.stdout or '').splitlines()[-15:])}


def run_out(cmd):
    try:
        p = run(cmd, timeout=30)
        out = ((p.stdout or '') + (p.stderr or '')).strip().splitlines()
        return out[0][:200] if out else f'(exit {p.returncode}, no output)'
    except Exception as e:
        return f'ERROR: {e}'


WIN_KEYS = {'Google Chrome': r'Software\Google\Chrome', 'Microsoft Edge': r'Software\Microsoft\Edge',
            'Brave': r'Software\BraveSoftware\Brave-Browser', 'Chromium': r'Software\Chromium', 'Vivaldi': r'Software\Vivaldi'}
MAC_DIRS = ['Google/Chrome', 'Google/Chrome Beta', 'Google/Chrome Canary', 'Chromium', 'BraveSoftware/Brave-Browser',
            'Microsoft Edge', 'Arc/User Data', 'Vivaldi']


def manifests():
    """Where each browser's host manifest is registered and what it points to."""
    found = {}

    def check(where, f):
        try:
            j = json.load(open(f, encoding='utf-8-sig'))
            p = j.get('path') or ''
            found[where] = {'manifest': f, 'path': p, 'path_exists': os.path.exists(p),
                            'allowed_origins': j.get('allowed_origins')}
        except Exception as e:
            found[where] = {'manifest': f, 'error': str(e)}
    if WIN:
        import winreg
        for b, k in WIN_KEYS.items():
            try:
                with winreg.OpenKey(winreg.HKEY_CURRENT_USER, k + r'\NativeMessagingHosts\com.ytdlp.downloader') as h:
                    check(b, winreg.QueryValueEx(h, '')[0])
            except OSError:
                pass
    else:
        base = os.path.expanduser('~/Library/Application Support')
        for b in MAC_DIRS:
            f = os.path.join(base, b, 'NativeMessagingHosts', 'com.ytdlp.downloader.json')
            if os.path.exists(f):
                check(b, f)
    return found


def diag():
    import platform
    return {'ok': True, 'host_path': os.path.abspath(__file__), 'python': sys.executable,
            'python_version': sys.version.split()[0], 'os': platform.platform(), 'machine': platform.machine(),
            'PATH': os.environ.get('PATH', ''),
            'yt_dlp_cmd': YTDLP, 'yt_dlp_version': run_out(YTDLP + ['--version']) if YTDLP else 'NOT FOUND',
            'ffmpeg_path': FFMPEG, 'ffmpeg_version': run_out([FFMPEG, '-version']) if FFMPEG else 'NOT FOUND',
            'downloads_dir': OUT, 'downloads_writable': os.access(OUT, os.W_OK),
            'is_git_checkout': os.path.isdir(os.path.join(REPO, '.git')), 'host_manifests': manifests()}


def snapshot():
    try:
        return {f: os.path.getmtime(os.path.join(OUT, f)) for f in os.listdir(OUT)}
    except OSError:
        return {}


def new_files(before):
    after = snapshot()
    return sorted(f for f, t in after.items() if f not in before or t > before[f])


def info(url, referer=None):
    if not YTDLP:
        return {'ok': False, 'error': YTDLP_MISSING}
    p = ytdlp(['-J'], url, referer)
    if p.returncode != 0:
        return fail(p)
    d = json.loads(p.stdout)
    if d.get('_type') == 'playlist' and d.get('entries'):
        d = next((e for e in d['entries'] if e), d)
    vids = [f for f in d.get('formats') or [] if f.get('height') and f.get('vcodec') not in (None, 'none')]
    heights = sorted({f['height'] for f in vids}, reverse=True)
    # label by the short side, so a 720x1280 portrait video reads "720p"
    qlabels = {}
    for f in vids:
        short = min(f['height'], f.get('width') or f['height'])
        qlabels[str(f['height'])] = f'{short}p' + (' 4K' if short >= 2160 else '')
    thumb = d.get('thumbnail')
    if not thumb and d.get('thumbnails'):
        thumb = d['thumbnails'][-1].get('url')
    subs = sorted((d.get('subtitles') or {}).keys())
    auto = sorted((d.get('automatic_captions') or {}).keys())
    return {'ok': True, 'title': d.get('title') or d.get('id'), 'thumb': thumb,
            'duration': d.get('duration'), 'site': d.get('extractor_key') or d.get('extractor'),
            'uploader': d.get('uploader') or d.get('channel'), 'heights': heights, 'qlabels': qlabels,
            'subs': subs, 'auto': auto[:200], 'lang': d.get('language')}


def outname(msg):
    name = re.sub(r'[\\/:*?"<>|\n\r\t]+', ' ', str(msg.get('name') or '')).strip()[:120]
    return (name + ' [%(id)s].%(ext)s') if name else '%(title).150B [%(id)s].%(ext)s'


def git(*a):
    return run([shutil.which('git') or '/usr/bin/git', '-C', REPO] + list(a), timeout=60)


def update(apply):
    if not os.path.isdir(os.path.join(REPO, '.git')):
        return {'ok': False, 'error': 'not a git checkout'}
    f = git('fetch', '-q')
    if f.returncode != 0:
        return {'ok': False, 'error': (f.stderr.strip().splitlines() or ['git fetch failed'])[-1]}
    behind = int((git('rev-list', '--count', 'HEAD..@{u}').stdout or '0').strip() or 0)
    remote = git('show', '@{u}:extension/manifest.json')
    try:
        rv = json.loads(remote.stdout).get('version')
    except Exception:
        rv = None
    if not apply:
        return {'ok': True, 'behind': behind, 'remote': rv}
    if behind == 0:
        return {'ok': True, 'behind': 0, 'remote': rv, 'updated': False}
    p = git('pull', '--ff-only', '-q')
    if p.returncode != 0:
        return {'ok': False, 'error': (p.stderr.strip().splitlines() or ['git pull failed'])[-1]}
    return {'ok': True, 'behind': 0, 'remote': rv, 'updated': True}


def media(msg):
    if not YTDLP:
        return {'ok': False, 'error': YTDLP_MISSING}
    if not FFMPEG:
        return {'ok': False, 'error': FFMPEG_MISSING}
    url = msg['url']
    args = ['-P', OUT, '-o', outname(msg), '--print', 'after_move:filepath']
    if msg['action'] == 'audio':
        af = msg.get('af') if msg.get('af') in AF else 'mp3'
        args += ['-x', '--audio-format', af, '--audio-quality', '0']
    else:
        vf = msg.get('vf') if msg.get('vf') in VF else 'mp4'
        q = str(msg.get('q', 'best'))
        h = f'[height<={int(q)}]' if q.isdigit() else ''
        if vf == 'mp4':
            sel = f'bv*{h}[vcodec^=avc]+ba[ext=m4a]/bv*{h}+ba/b{h}/b'
        elif vf == 'webm':
            sel = f'bv*{h}[ext=webm]+ba[ext=webm]/bv*{h}+ba/b{h}/b'
        else:
            sel = f'bv*{h}+ba/b{h}/b'
        args += ['-f', sel, '--merge-output-format', vf]
        if vf in ('mp4', 'mov'):
            args += ['--remux-video', vf]
    p = ytdlp(args, url, msg.get('referer'))
    if p.returncode != 0:
        return fail(p)
    path = (p.stdout.strip().splitlines() or [''])[-1]
    if path:
        reveal(path)
    return {'ok': True, 'files': [os.path.basename(path)]}


def extra(msg):
    """Thumbnail or subtitles only (no video download)."""
    if not YTDLP:
        return {'ok': False, 'error': YTDLP_MISSING}
    before = snapshot()
    args = ['-P', OUT, '-o', '%(title).150B [%(id)s].%(ext)s', '--skip-download']
    if msg['action'] == 'thumb':
        args += ['--write-thumbnail', '--convert-thumbnails', 'jpg']
    else:
        lang = msg.get('lang') or 'en'
        args += ['--write-auto-subs' if msg.get('auto') else '--write-subs', '--sub-langs', lang, '--convert-subs', 'srt']
    p = ytdlp(args, msg['url'])
    files = new_files(before)
    if p.returncode != 0 and not files:
        return fail(p)
    if not files:
        return {'ok': False, 'error': 'nothing found for this video'}
    reveal(os.path.join(OUT, files[0]))
    return {'ok': True, 'files': files}


def main():
    msg = read()
    try:
        a = msg.get('action')
        if a == 'ping':
            send({'ok': True})
        elif a == 'diag':
            send(diag())
        elif a == 'info':
            send(info(msg['url'], msg.get('referer')))
        elif a in ('video', 'audio'):
            send(media(msg))
        elif a in ('update_check', 'update_apply'):
            send(update(a == 'update_apply'))
        elif a in ('thumb', 'subs'):
            send(extra(msg))
        else:
            send({'ok': False, 'error': f'unknown action {a}'})
    except Exception as e:
        import traceback
        send({'ok': False, 'error': str(e)[:300], 'traceback': traceback.format_exc()[-3000:]})


if __name__ == '__main__':
    main()
