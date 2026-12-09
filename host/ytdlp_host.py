#!/bin/sh
"true" '''\'
# Shell part (Python sees a string): Chrome starts this file directly. Use a real python,
# not Apple's /usr/bin/python3 stub, which dies when a GUI app like Chrome launches it.
for p in "$HOME/Library/Application Support/NinjaYT/runtime/python/bin/python3" /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3 /usr/bin/python3; do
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
    # runtime/bin: yt-dlp + ffmpeg that Install.command downloads when Homebrew is not there
    BINS = [os.path.expanduser('~/Library/Application Support/NinjaYT/runtime/bin'), '/opt/homebrew/bin', '/usr/local/bin', os.path.expanduser('~/.local/bin'), '/usr/bin']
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


def local_stream(msg):
    """Page stream taken from the browser (yt-dlp has no extractor for the site, and the playlist link
    has a short-lived token). Save it with absolute URIs and return a file:// URL for yt-dlp."""
    import tempfile, hashlib
    from urllib.parse import urljoin, quote
    base, text = msg['stream_url'], msg['stream_text']
    def absol(line):
        if line.startswith('#'):
            return re.sub(r'URI="([^"]+)"', lambda m: 'URI="%s"' % urljoin(base, m.group(1)), line)
        return urljoin(base, line) if line.strip() else line
    if '<MPD' in text[:2000]:
        if '<BaseURL>' not in text:
            text = re.sub(r'(<MPD[^>]*>)', lambda m: m.group(1) + '<BaseURL>%s</BaseURL>' % base.rsplit('/', 1)[0] + '/', text, count=1)
        ext = '.mpd'
    else:
        text = '\n'.join(absol(l) for l in text.splitlines())
        ext = '.m3u8'
    d = os.path.join(tempfile.gettempdir(), 'ninjayt-streams'); os.makedirs(d, exist_ok=True)
    f = os.path.join(d, hashlib.sha1(base.encode()).hexdigest()[:16] + ext)
    with open(f, 'w', encoding='utf-8') as h:
        h.write(text)
    return 'file://' + quote(f.replace('\\', '/') if WIN else f)


def ytdlp(args, url, referer=None):
    """Run yt-dlp; if the site wants a login, retry with Chrome's cookies."""
    url, extra_args = fix_url(url)
    if url.startswith('file://'):
        extra_args = extra_args + ['--enable-file-urls']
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


RELEASES = 'https://api.github.com/repos/arksudan/ninja-yt/releases/latest'


def vtuple(v):
    return tuple(int(x) for x in re.findall(r'\d+', str(v or '0'))[:4]) or (0,)


def local_version():
    try:
        with open(os.path.join(REPO, 'extension', 'manifest.json'), encoding='utf-8-sig') as f:
            return json.load(f).get('version')
    except Exception:
        return None


def fetch(url, dest=None):
    """GET a URL (urllib, then curl as fallback for Macs without CA certificates for python)."""
    import urllib.request
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'NinjaYT-updater', 'Accept': 'application/vnd.github+json'})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
    except Exception as e:
        curl = shutil.which('curl') or ('/usr/bin/curl' if os.path.exists('/usr/bin/curl') else None)
        if not curl:
            raise RuntimeError(f'download failed: {e}')
        p = subprocess.run([curl, '-fsSL', '-A', 'NinjaYT-updater', url], capture_output=True, timeout=300)
        if p.returncode != 0:
            raise RuntimeError(f'download failed: {e} / curl: {p.stderr.decode(errors="replace").strip()[-200:]}')
        data = p.stdout
    if dest:
        with open(dest, 'wb') as f:
            f.write(data)
    return data


def git_update(apply):
    f = git('fetch', '-q')
    if f.returncode != 0:
        return None   # no access / blocked: fall back to the release zip
    behind = int((git('rev-list', '--count', 'HEAD..@{u}').stdout or '0').strip() or 0)
    remote = git('show', '@{u}:extension/manifest.json')
    try:
        rv = json.loads(remote.stdout).get('version')
    except Exception:
        rv = None
    if not apply:
        return {'ok': True, 'behind': behind, 'remote': rv, 'local': local_version(), 'mode': 'git'}
    if behind == 0:
        return {'ok': True, 'behind': 0, 'remote': rv, 'local': local_version(), 'updated': False, 'mode': 'git'}
    p = git('pull', '--ff-only', '-q')
    if p.returncode != 0:
        return {'ok': False, 'error': (p.stderr.strip().splitlines() or ['git pull failed'])[-1]}
    refresh_copy()
    return {'ok': True, 'behind': 0, 'remote': rv, 'updated': True, 'mode': 'git'}


def refresh_copy():
    """install.sh may run the host from a copy (macOS privacy): keep that copy in step with the folder."""
    src = os.path.join(REPO, 'host', 'ytdlp_host.py')
    me = os.path.abspath(__file__)
    if os.path.exists(os.path.join(HERE, 'repo_path.txt')) and os.path.abspath(src) != me and os.path.exists(src):
        shutil.copy2(src, me)
        os.chmod(me, 0o755)


def release_update(apply):
    """Zip installs: compare with the latest GitHub release and unpack it over the NinjaYT folder."""
    rel = json.loads(fetch(RELEASES))
    rv = (rel.get('tag_name') or '').lstrip('v')
    lv = local_version()
    newer = vtuple(rv) > vtuple(lv)
    if not apply:
        return {'ok': True, 'behind': 1 if newer else 0, 'remote': rv, 'local': lv, 'mode': 'release'}
    if not newer:
        return {'ok': True, 'behind': 0, 'remote': rv, 'local': lv, 'updated': False, 'mode': 'release'}
    asset = next((a for a in rel.get('assets') or [] if a.get('name', '').endswith('.zip')), None)
    if not asset:
        return {'ok': False, 'error': f'release {rv} has no zip attached'}
    import tempfile, zipfile
    tmp = tempfile.mkdtemp(prefix='ninjayt-upd-')
    try:
        z = os.path.join(tmp, 'u.zip')
        fetch(asset['browser_download_url'], z)
        out = os.path.join(tmp, 'x')
        with zipfile.ZipFile(z) as zf:
            for n in zf.namelist():   # refuse paths that escape the folder
                if n.startswith('/') or '..' in n.replace('\\', '/').split('/'):
                    return {'ok': False, 'error': f'unsafe path in update zip: {n}'}
            zf.extractall(out)
        src = os.path.join(out, 'NinjaYT') if os.path.isdir(os.path.join(out, 'NinjaYT')) else out
        if not os.path.isfile(os.path.join(src, 'extension', 'manifest.json')):
            return {'ok': False, 'error': 'update zip does not look like NinjaYT'}
        try:
            for d, _, files in os.walk(src):
                rel_d = os.path.relpath(d, src)
                os.makedirs(os.path.join(REPO, rel_d), exist_ok=True)
                for fn in files:
                    shutil.copy2(os.path.join(d, fn), os.path.join(REPO, rel_d, fn))
        except PermissionError as e:
            return {'ok': False, 'error': (f'cannot write the NinjaYT folder ({REPO}): {e}. '
                    'On macOS the browser may not write Desktop/Documents/Downloads — move NinjaYT to e.g. '
                    '~/Applications/NinjaYT and run install.sh there, or give the browser Full Disk Access.')}
        for f in ('host/ytdlp_host.py', 'install.sh', 'doctor.sh'):
            fp = os.path.join(REPO, f)
            if os.path.exists(fp) and not WIN:
                os.chmod(fp, 0o755)
        refresh_copy()
        return {'ok': True, 'behind': 0, 'remote': rv, 'local': lv, 'updated': True, 'mode': 'release'}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def update(apply):
    if os.path.isdir(os.path.join(REPO, '.git')):
        r = git_update(apply)
        if r is not None:
            return r
    try:
        return release_update(apply)
    except Exception as e:
        return {'ok': False, 'error': f'update failed: {e}'}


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
    note = None
    if path and msg['action'] == 'video' and vf in ('mp4', 'mov'):
        note = to_h264(path)
    if path:
        reveal(path)
    r = {'ok': True, 'files': [os.path.basename(path)]}
    if note:
        r['note'] = note
    return r


# Codecs After Effects / Premiere / QuickTime cannot decode inside .mp4/.mov.
# Instagram (and some other sites) only serve VP9, so AE imported those files as audio only.
EDITOR_UNFRIENDLY = re.compile(r'Video:\s*(vp9|vp8|av1|libdav1d|libaom)', re.I)


def to_h264(path):
    """Re-encode the video track to H.264 when the editor-friendly mp4/mov holds VP9/AV1. Returns a note or None."""
    probe = subprocess.run([FFMPEG, '-hide_banner', '-i', path], capture_output=True, text=True, encoding='utf-8', errors='replace')
    m = EDITOR_UNFRIENDLY.search(probe.stderr or '')
    if not m:
        return None
    encs = subprocess.run([FFMPEG, '-hide_banner', '-encoders'], capture_output=True, text=True, encoding='utf-8', errors='replace').stdout or ''
    if 'libx264' in encs:
        venc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p']
    elif 'h264_videotoolbox' in encs:
        venc = ['-c:v', 'h264_videotoolbox', '-q:v', '70', '-pix_fmt', 'yuv420p']
    elif 'h264_mf' in encs:
        venc = ['-c:v', 'h264_mf', '-b:v', '12M', '-pix_fmt', 'yuv420p']
    else:
        return f'video is {m.group(1)} and no H.264 encoder was found in ffmpeg — After Effects may read it as audio only'
    root, ext = os.path.splitext(path)
    tmp = root + '.h264tmp' + ext
    enc = subprocess.run([FFMPEG, '-hide_banner', '-y', '-i', path, '-map', '0:v:0', '-map', '0:a?',
                          *venc, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', tmp],
                         capture_output=True, text=True, encoding='utf-8', errors='replace')
    if enc.returncode != 0 or not os.path.exists(tmp) or os.path.getsize(tmp) == 0:
        try: os.remove(tmp)
        except OSError: pass
        return f'video is {m.group(1)}; converting to H.264 failed: ' + ((enc.stderr or '').strip().splitlines() or ['?'])[-1][:200]
    os.replace(tmp, path)
    return f'converted {m.group(1)} to H.264 for After Effects / Premiere'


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
        if msg.get('stream_text') and msg.get('stream_url'):
            msg['referer'] = msg.get('referer') or msg.get('url')
            msg['url'] = local_stream(msg)
        if a == 'ping':
            send({'ok': True})
        elif a == 'diag':
            send(diag())
        elif a == 'info':
            send(info(msg['url'], msg.get('referer')))
        elif a in ('video', 'audio'):
            send(media(msg))
        elif a == 'local_version':   # version of the files on disk (Chrome may still run an older one)
            send({'ok': True, 'local': local_version()})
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
