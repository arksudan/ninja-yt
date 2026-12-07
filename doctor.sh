#!/bin/bash
# Ninja YT doctor: prints a full diagnostic report and copies it to the clipboard.
# Usage:  bash doctor.sh        (from the NinjaYT folder)
DIR="$(cd "$(dirname "$0")" && pwd)"
HOST="$DIR/host/ytdlp_host.py"
NAME="com.ytdlp.downloader"
SUP="$HOME/Library/Application Support"
{
echo "===== NINJA YT DOCTOR REPORT ====="
echo "Paste this whole report to the AI together with HANDOFF.md."
echo "time: $(date -u +%FT%TZ)"
echo "folder: $DIR"
echo "macOS: $(sw_vers -productVersion 2>/dev/null)  arch: $(uname -m)"
echo "extension version: $(grep -o '"version": *"[^"]*"' "$DIR/extension/manifest.json" 2>/dev/null)"
echo
echo "--- host file ---"
ls -l@ "$HOST" 2>&1
echo "shebang: $(head -1 "$HOST" 2>&1)"
PYS="$(head -1 "$HOST" | sed 's/^#!//')"
echo "shebang python works: $([ -x "$PYS" ] && "$PYS" -c 'import sys;print(sys.version.split()[0])' 2>&1 || echo NO)"
echo
echo "--- tools ---"
for t in brew python3 yt-dlp ffmpeg; do p="$(PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" command -v $t)"; echo "$t: ${p:-NOT FOUND}"; done
echo "yt-dlp version: $(PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" yt-dlp --version 2>&1 | head -1)"
echo
echo "--- browser data dirs and host manifests ---"
for d in "Google/Chrome" "Google/Chrome Beta" "Google/Chrome Canary" "Chromium" "BraveSoftware/Brave-Browser" "Microsoft Edge" "Arc/User Data" "Vivaldi"; do
  base="$SUP/$d"; f="$base/NativeMessagingHosts/$NAME.json"
  if [ -d "$base" ]; then
    if [ -f "$f" ]; then echo "[$d] manifest: $(cat "$f")"; else echo "[$d] browser present, NO MANIFEST at $f"; fi
  fi
done
echo
echo "--- installed Ninja YT extension (Chrome profiles) ---"
grep -l '"Ninja YT"' "$SUP"/Google/Chrome/*/Preferences "$SUP"/Google/Chrome/*/Secure\ Preferences 2>/dev/null | head -5
echo
echo "--- host test: ping ---"
python3 -c "import json,struct,sys;m=json.dumps({'action':'ping'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" | "$HOST" 2>&1 | tail -c +5; echo
echo "--- host test: diag ---"
python3 -c "import json,struct,sys;m=json.dumps({'action':'diag'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" | "$HOST" 2>&1 | tail -c +5; echo
echo "--- host test: video info (YouTube) ---"
python3 -c "import json,struct,sys;m=json.dumps({'action':'info','url':'https://www.youtube.com/watch?v=jNQXAC9IVRw'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" | "$HOST" 2>&1 | tail -c +5 | head -c 600; echo
echo "===== END REPORT ====="
} 2>&1 | tee /tmp/ninjayt-report.txt
pbcopy < /tmp/ninjayt-report.txt 2>/dev/null && echo && echo ">> Report copied to the clipboard (also saved to /tmp/ninjayt-report.txt)."
