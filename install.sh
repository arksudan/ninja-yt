#!/bin/bash
# Ninja YT installer (macOS): links the native host to the browsers FIRST, then installs yt-dlp + ffmpeg.
# Linking never depends on Homebrew, so "Specified native messaging host not found" cannot be left behind.
DIR="$(cd "$(dirname "$0")" && pwd)"
HOST="$DIR/host/ytdlp_host.py"
ID="ejjbncibmbijlgpfapfkkdnpndfklpoe"
NAME="com.ytdlp.downloader"
SUP="$HOME/Library/Application Support"
WARN=0

echo "== Ninja YT installer =="
echo "Folder: $DIR"
case "$DIR" in
  */Downloads/*|*/.Trash/*|*AppTranslocation*|/private/var/*|/tmp/*)
    echo "!! WARNING: this folder looks temporary ($DIR)."
    echo "!! Move NinjaYT somewhere permanent (e.g. ~/Applications/NinjaYT) and run install.sh again from there."
    WARN=1 ;;
esac
[ -f "$HOST" ] || { echo "!! host/ytdlp_host.py is missing in $DIR — unzip the whole NinjaYT folder again."; exit 1; }

# ---- find brew (optional) and python (required) ----
if ! command -v brew >/dev/null 2>&1; then
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done
fi
# ---- no Homebrew needed: download missing python / yt-dlp / ffmpeg into Application Support ----
RT="$SUP/NinjaYT/runtime"; mkdir -p "$RT/bin"
ARCH="$(uname -m)"
fetch_ok() { curl -fL --retry 3 --progress-bar -o "$1" "$2"; }
sha_ok() { [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$2" ] || { echo "!! checksum mismatch for $(basename "$1")"; rm -f "$1"; return 1; }; }
have() { PATH="$RT/bin:/opt/homebrew/bin:/usr/local/bin:$PATH" command -v "$1" >/dev/null 2>&1; }
TMPD="$(mktemp -d)"
if ! { for p in /opt/homebrew/bin/python3 /usr/local/bin/python3 "$RT/python/bin/python3"; do [ -x "$p" ] && "$p" -c 1 >/dev/null 2>&1 && exit 0; done; exit 1; }; then
  PYREL=20261208; PYVER=3.12.16
  [ "$ARCH" = arm64 ] && PA=aarch64 || PA=x86_64
  PF="cpython-$PYVER+$PYREL-$PA-apple-darwin-install_only_stripped.tar.gz"
  PBASE="https://github.com/astral-sh/python-build-standalone/releases/download/$PYREL"
  echo "-- downloading python ($PA)…"
  if fetch_ok "$TMPD/py.tgz" "$PBASE/$(printf '%s' "$PF" | sed 's/+/%2B/')" && fetch_ok "$TMPD/SHA256SUMS" "$PBASE/SHA256SUMS" \
     && sha_ok "$TMPD/py.tgz" "$(grep " $PF\$" "$TMPD/SHA256SUMS" | cut -d' ' -f1)"; then
    rm -rf "$RT/python" && tar -xzf "$TMPD/py.tgz" -C "$RT" && echo "   python ok"
  else echo "!! python download failed"; WARN=1; fi
fi
if ! have yt-dlp; then
  echo "-- downloading yt-dlp…"
  YB="https://github.com/yt-dlp/yt-dlp/releases/latest/download"
  if fetch_ok "$TMPD/yt-dlp_macos" "$YB/yt-dlp_macos" && fetch_ok "$TMPD/ysums" "$YB/SHA2-256SUMS" \
     && sha_ok "$TMPD/yt-dlp_macos" "$(grep ' yt-dlp_macos$' "$TMPD/ysums" | cut -d' ' -f1)"; then
    mv "$TMPD/yt-dlp_macos" "$RT/bin/yt-dlp" && chmod 755 "$RT/bin/yt-dlp" && echo "   yt-dlp ok"
  else echo "!! yt-dlp download failed"; WARN=1; fi
fi
if ! have ffmpeg; then
  echo "-- downloading ffmpeg…"
  [ "$ARCH" = arm64 ] && FU="https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip" \
                      || FU="https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1/ffmpeg.zip"
  if fetch_ok "$TMPD/ff.zip" "$FU" && fetch_ok "$TMPD/ff.sha" "$FU.sha256" && sha_ok "$TMPD/ff.zip" "$(cut -d' ' -f1 "$TMPD/ff.sha")"; then
    unzip -qo "$TMPD/ff.zip" -d "$RT/bin" && chmod 755 "$RT/bin/ffmpeg" && echo "   ffmpeg ok"
  else echo "!! ffmpeg download failed"; WARN=1; fi
fi
xattr -dr com.apple.quarantine "$RT" 2>/dev/null || true
rm -rf "$TMPD"

PY=""
for p in "$RT/python/bin/python3" "$(command -v brew >/dev/null 2>&1 && brew --prefix)/bin/python3" /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3)" /usr/bin/python3; do
  if [ -n "$p" ] && [ -x "$p" ] && "$p" -c "import sys" >/dev/null 2>&1; then PY="$p"; break; fi
done
if [ -z "$PY" ]; then
  # keep going: the browser link below needs no python; the host itself does
  echo "!! No working python3 found. The browser link is still written, but downloads need python:"
  echo "!!   check the internet connection and run Install.command again."
  WARN=1
else
  echo "-- python: $PY"
fi

# ---- prepare the host ----
# (no shebang rewrite: the host's first lines are a small sh launcher that picks a real python)
chmod +x "$HOST"
xattr -dr com.apple.quarantine "$DIR" 2>/dev/null || true

# macOS privacy (TCC) stops Chrome from reading Desktop / Documents / Downloads / iCloud Drive,
# so a host stored there is never started ("Native host has exited"). Run a copy from Application Support.
RUNHOST="$HOST"
case "$DIR" in
  "$HOME/Desktop"*|"$HOME/Documents"*|"$HOME/Downloads"*|"$HOME/Library/Mobile Documents"*)
    RUN="$SUP/NinjaYT"
    mkdir -p "$RUN" && cp "$HOST" "$RUN/ytdlp_host.py" && chmod 755 "$RUN/ytdlp_host.py" && printf '%s' "$DIR" > "$RUN/repo_path.txt" \
      && { RUNHOST="$RUN/ytdlp_host.py"; echo "-- folder is in a protected place: Chrome will run a copy of the host from $RUN"; echo "   (run install.sh again after every update)"; } \
      || { echo "!! could not copy the host to $RUN"; WARN=1; }
    ;;
esac

# ---- link the host to every Chromium browser (Chrome always, even if never opened yet) ----
# plain shell (no python needed), with the path JSON-escaped
JPATH="$(printf '%s' "$RUNHOST" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
MANIFEST="{\"name\":\"$NAME\",\"description\":\"yt-dlp\",\"path\":\"$JPATH\",\"type\":\"stdio\",\"allowed_origins\":[\"chrome-extension://$ID/\"]}"
LINKED=0
for d in "Google/Chrome" "Google/Chrome Beta" "Google/Chrome Canary" "Chromium" "BraveSoftware/Brave-Browser" "Microsoft Edge" "Arc/User Data" "Vivaldi"; do
  base="$SUP/$d"
  if [ -d "$base" ] || [ "$d" = "Google/Chrome" ]; then
    mkdir -p "$base/NativeMessagingHosts" && echo "$MANIFEST" > "$base/NativeMessagingHosts/$NAME.json" \
      && { echo "-- linked: $d"; LINKED=$((LINKED+1)); } || { echo "!! could not write $base/NativeMessagingHosts/$NAME.json"; WARN=1; }
  fi
done

# ---- dependencies: already downloaded above if missing; keep a Homebrew yt-dlp fresh ----
command -v brew >/dev/null 2>&1 && brew list yt-dlp >/dev/null 2>&1 && brew upgrade yt-dlp >/dev/null 2>&1 || true

# ---- verify ----
echo "-- verify"
for f in "$SUP"/*/NativeMessagingHosts/$NAME.json "$SUP"/*/*/NativeMessagingHosts/$NAME.json; do
  [ -f "$f" ] || continue
  if [ -z "$PY" ]; then grep -q "$ID" "$f" && echo "   linked $f" || echo "   BAD $f"; continue; fi
  "$PY" - "$f" "$RUNHOST" "$ID" <<'EOF'
import json, os, sys
f, host, id_ = sys.argv[1:]
try:
    j = json.load(open(f))
except Exception as e:
    print("   BAD JSON", f, e); sys.exit()
ok = j.get("path") == host and os.access(j.get("path", ""), os.X_OK) and f"chrome-extension://{id_}/" in j.get("allowed_origins", [])
print("   " + ("OK  " if ok else "BAD ") + f + ("" if ok else "  -> path=%s" % j.get("path")))
EOF
done
for t in yt-dlp ffmpeg; do
  p="$(PATH="$RT/bin:/opt/homebrew/bin:/usr/local/bin:$PATH" command -v $t)"; echo "   $t: ${p:-NOT FOUND}"; [ -z "$p" ] && WARN=1
done

echo "-- self test (should start with {\"ok\": true)"
[ -n "$PY" ] && "$PY" -c "import json,struct,sys;m=json.dumps({'action':'info','url':'https://www.youtube.com/watch?v=jNQXAC9IVRw'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" \
  | "$RUNHOST" | tail -c +5 | head -c 200; echo

echo
[ "$WARN" = 1 ] && echo "Finished WITH WARNINGS (see !! lines above). If stuck: bash \"$DIR/doctor.sh\" and send the copied report."
echo "Now:"
echo " 1) chrome://extensions -> Developer mode ON -> Load unpacked -> pick: $DIR/extension"
echo "    (if already loaded: press its reload button)"
echo " 2) Quit the browser fully (Cmd+Q) and open it again."

# open the extensions page and the folder to pick for "Load unpacked"
open -a "Google Chrome" "chrome://extensions" 2>/dev/null || true
open -R "$DIR/extension" 2>/dev/null || true
