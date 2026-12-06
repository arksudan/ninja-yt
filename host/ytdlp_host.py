#!/opt/homebrew/bin/python3
"""Ninja YT native host: talks to the Chrome extension and runs yt-dlp."""
import sys, json, struct, subprocess, os, re

import shutil
BINS = ['/opt/homebrew/bin', '/usr/local/bin', os.path.expanduser('~/.local/bin'), '/usr/bin']
# Chrome starts the host with a bare PATH: add the usual install dirs so yt-dlp/ffmpeg are found.
os.environ['PATH'] = os.pathsep.join(BINS + [os.environ.get('PATH', '')])


def find(name):
    return shutil.which(name) or name


YTDLP = find('yt-dlp')
FFMPEG = find('ffmpeg')
OUT = os.path.expanduser('~/Downloads')
VF = {'mp4', 'mkv', 'webm', 'mov'}
AF = {'mp3', 'm4a', 'wav', 'flac', 'opus'}
NEEDS_LOGIN = re.compile(r'login|log in|logged|sign in|cookies|private|rate.?limit|not available|empty media|unable to extract', re.I)


def read():
    raw = sys.stdin.buffer.read(4)
    if len(raw) < 4:
        sys.exit(0)
    n = struct.unpack('I', raw)[0]
    return json.loads(sys.stdin.buffer.read(n))


def send(o):
    b = json.dumps(o).encode()
    sys.stdout.buffer.write(struct.pack('I', len(b)) + b)
    sys.stdout.buffer.flush()


REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GIT = '/usr/bin/git'


def fix_url(url):
    """Sites that need a different entry URL to work without login."""
    m = re.match(r'https?://(?:www\.)?vimeo\.com/(?:.*?/)?(\d+)(?:/([0-9a-f]+))?', url)
    if m:
        u = 'https://player.vimeo.com/video/' + m.group(1)
        if m.group(2):
            u += '?h=' + m.group(2)
        return u, ['--referer', url]
    return url, []


class Run:
    def __init__(self, code, out, err):
        self.returncode, self.stdout, self.stderr = code, out, err


def stream(cmd):
    """Run yt-dlp and send {'progress': pct, 'part': n} lines to Chrome while it downloads."""
    import tempfile
    with tempfile.TemporaryFile('w+') as ef:
        pr = subprocess.Popen(cmd + ['--progress', '--newline', '--progress-template', 'download:NJP %(progress._percent_str)s'],
                              stdout=subprocess.PIPE, stderr=ef, text=True, bufsize=1)
        out, part, last = [], 1, -1.0
        for line in pr.stdout:
            if line.startswith('NJP'):
                try:
                    pct = float(line[3:].strip().rstrip('%'))
                except ValueError:
                    continue
                if pct + 30 < last:
                    part += 1
                if int(pct) != int(last) or pct >= 100:
                    send({'progress': round(pct, 1), 'part': part})
                last = pct
            else:
                out.append(line)
        pr.wait()
        ef.seek(0)
        return Run(pr.returncode, ''.join(out), ef.read())


def ytdlp(args, url, progress=False):
    """Run yt-dlp; if the site wants a login, retry with Chrome's cookies."""
    url, extra_args = fix_url(url)
    base = [YTDLP, '--ffmpeg-location', FFMPEG, '--no-playlist', '--no-warnings'] + extra_args
    run = stream if progress else (lambda c: subprocess.run(c, capture_output=True, text=True))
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


def snapshot():
    try:
        return {f: os.path.getmtime(os.path.join(OUT, f)) for f in os.listdir(OUT)}
    except OSError:
        return {}


def new_files(before):
    after = snapshot()
    return sorted(f for f, t in after.items() if f not in before or t > before[f])


def info(url):
    if not shutil.which(YTDLP):
        return {'ok': False, 'error': 'yt-dlp not found: run  brew install yt-dlp'}
    p = ytdlp(['-J'], url)
    if p.returncode != 0:
        return {'ok': False, 'error': err(p)}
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
    auto = sorted(k for k in (d.get('automatic_captions') or {}).keys() if not k.endswith('-orig') or True)
    return {'ok': True, 'title': d.get('title') or d.get('id'), 'thumb': thumb,
            'duration': d.get('duration'), 'site': d.get('extractor_key') or d.get('extractor'),
            'uploader': d.get('uploader') or d.get('channel'), 'heights': heights, 'qlabels': qlabels,
            'subs': subs, 'auto': auto[:200], 'lang': d.get('language')}


def outname(msg):
    name = re.sub(r'[\\/:*?"<>|\n\r\t]+', ' ', str(msg.get('name') or '')).strip()[:120]
    return (name + ' [%(id)s].%(ext)s') if name else '%(title).150B [%(id)s].%(ext)s'


def git(*a):
    return subprocess.run([GIT, '-C', REPO] + list(a), capture_output=True, text=True, timeout=60)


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
    if not shutil.which(FFMPEG):
        return {'ok': False, 'error': 'ffmpeg not found: run  brew install ffmpeg'}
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
    p = ytdlp(args, url, progress=True)
    if p.returncode != 0:
        return {'ok': False, 'error': err(p)}
    path = (p.stdout.strip().splitlines() or [''])[-1]
    if path:
        subprocess.run(['open', '-R', path])
    return {'ok': True, 'files': [os.path.basename(path)]}


def extra(msg):
    """Thumbnail or subtitles only (no video download)."""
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
        return {'ok': False, 'error': err(p)}
    if not files:
        return {'ok': False, 'error': 'nothing found for this video'}
    subprocess.run(['open', '-R', os.path.join(OUT, files[0])])
    return {'ok': True, 'files': files}


def main():
    msg = read()
    try:
        a = msg.get('action')
        if a == 'info':
            send(info(msg['url']))
        elif a in ('video', 'audio'):
            send(media(msg))
        elif a in ('update_check', 'update_apply'):
            send(update(a == 'update_apply'))
        elif a in ('thumb', 'subs'):
            send(extra(msg))
        else:
            send({'ok': False, 'error': f'unknown action {a}'})
    except Exception as e:
        send({'ok': False, 'error': str(e)[:300]})


main()
