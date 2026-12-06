#!/bin/bash
# Ninja YT installer (macOS): installs yt-dlp + ffmpeg, links the native host to Chrome.
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
HOST="$DIR/host/ytdlp_host.py"
ID="ejjbncibmbijlgpfapfkkdnpndfklpoe"

echo "== Ninja YT installer =="
echo "Folder: $DIR"

if ! command -v brew >/dev/null 2>&1; then
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done
fi
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew not found. Install it from https://brew.sh then run this again."; exit 1
fi

echo "-- installing / updating yt-dlp, ffmpeg, python"
brew install yt-dlp ffmpeg python 2>/dev/null || true
brew upgrade yt-dlp 2>/dev/null || true

PY="$(brew --prefix)/bin/python3"
[ -x "$PY" ] || PY="$(command -v python3)"
echo "-- python: $PY"

# point the host's shebang at this Mac's python
sed -i '' "1s|.*|#!$PY|" "$HOST"
chmod +x "$HOST"
xattr -dr com.apple.quarantine "$DIR" 2>/dev/null || true

MANIFEST="{\"name\":\"com.ytdlp.downloader\",\"description\":\"yt-dlp\",\"path\":\"$HOST\",\"type\":\"stdio\",\"allowed_origins\":[\"chrome-extension://$ID/\"]}"
for d in "Google/Chrome" "Google/Chrome Beta" "Chromium" "BraveSoftware/Brave-Browser" "Microsoft Edge" "Arc/User Data"; do
  base="$HOME/Library/Application Support/$d"
  if [ -d "$base" ]; then
    mkdir -p "$base/NativeMessagingHosts"
    echo "$MANIFEST" > "$base/NativeMessagingHosts/com.ytdlp.downloader.json"
    echo "-- linked: $d"
  fi
done

echo "-- self test"
python3 -c "import json,struct,sys;m=json.dumps({'action':'info','url':'https://www.youtube.com/watch?v=jNQXAC9IVRw'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" \
  | "$HOST" | tail -c +5 | head -c 200; echo

echo
echo "Done. Now:"
echo " 1) chrome://extensions -> Developer mode ON -> Load unpacked -> pick: $DIR/extension"
echo " 2) Quit Chrome fully (Cmd+Q) and open it again."
