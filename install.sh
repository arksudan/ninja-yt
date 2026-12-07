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
PY=""
for p in "$(command -v brew >/dev/null 2>&1 && brew --prefix)/bin/python3" /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3)" /usr/bin/python3; do
  if [ -n "$p" ] && [ -x "$p" ] && "$p" -c "import sys" >/dev/null 2>&1; then PY="$p"; break; fi
done
if [ -z "$PY" ]; then
  echo "!! No working python3 found. Install Homebrew (https://brew.sh) then: brew install python   — and run this again."
  exit 1
fi
echo "-- python: $PY"

# ---- prepare the host ----
sed -i '' "1s|.*|#!$PY|" "$HOST"
chmod +x "$HOST"
xattr -dr com.apple.quarantine "$DIR" 2>/dev/null || true

# ---- link the host to every Chromium browser (Chrome always, even if never opened yet) ----
MANIFEST="$("$PY" -c 'import json,sys; print(json.dumps({"name":sys.argv[1],"description":"yt-dlp","path":sys.argv[2],"type":"stdio","allowed_origins":["chrome-extension://%s/" % sys.argv[3]]}))' "$NAME" "$HOST" "$ID")"
LINKED=0
for d in "Google/Chrome" "Google/Chrome Beta" "Google/Chrome Canary" "Chromium" "BraveSoftware/Brave-Browser" "Microsoft Edge" "Arc/User Data" "Vivaldi"; do
  base="$SUP/$d"
  if [ -d "$base" ] || [ "$d" = "Google/Chrome" ]; then
    mkdir -p "$base/NativeMessagingHosts" && echo "$MANIFEST" > "$base/NativeMessagingHosts/$NAME.json" \
      && { echo "-- linked: $d"; LINKED=$((LINKED+1)); } || { echo "!! could not write $base/NativeMessagingHosts/$NAME.json"; WARN=1; }
  fi
done

# ---- dependencies ----
if command -v brew >/dev/null 2>&1; then
  echo "-- installing / updating yt-dlp, ffmpeg, python (brew)"
  brew install yt-dlp ffmpeg python 2>/dev/null || true
  brew upgrade yt-dlp 2>/dev/null || true
else
  echo "!! Homebrew not found: host is linked, but yt-dlp/ffmpeg are needed for videos."
  echo "!! Install Homebrew from https://brew.sh, then: brew install yt-dlp ffmpeg"
  WARN=1
fi

# ---- verify ----
echo "-- verify"
for f in "$SUP"/*/NativeMessagingHosts/$NAME.json "$SUP"/*/*/NativeMessagingHosts/$NAME.json; do
  [ -f "$f" ] || continue
  "$PY" - "$f" "$HOST" "$ID" <<'EOF'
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
  p="$(PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" command -v $t)"; echo "   $t: ${p:-NOT FOUND}"; [ -z "$p" ] && WARN=1
done

echo "-- self test (should start with {\"ok\": true)"
"$PY" -c "import json,struct,sys;m=json.dumps({'action':'info','url':'https://www.youtube.com/watch?v=jNQXAC9IVRw'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" \
  | "$HOST" | tail -c +5 | head -c 200; echo

echo
[ "$WARN" = 1 ] && echo "Finished WITH WARNINGS (see !! lines above). If stuck: bash \"$DIR/doctor.sh\" and send the copied report."
echo "Now:"
echo " 1) chrome://extensions -> Developer mode ON -> Load unpacked -> pick: $DIR/extension"
echo "    (if already loaded: press its reload button)"
echo " 2) Quit the browser fully (Cmd+Q) and open it again."
