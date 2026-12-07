# Ninja YT

Chrome extension that downloads video, audio, images, thumbnails and subtitles
from YouTube, Pinterest, Instagram, Facebook, Vimeo and any site yt-dlp supports.

- `extension/` — load it in `chrome://extensions` → **Load unpacked**
- `host/ytdlp_host.py` — native messaging host that runs `yt-dlp` (macOS + Windows)
- macOS: `bash install.sh` (diagnostics: `bash doctor.sh`)
- Windows: double-click `install.bat` (diagnostics: `doctor.bat`) — see FRIEND-SETUP.md

Updates: the popup checks this repo once an hour. When a newer version is
pushed, a green **▲ UPDATE** button appears; clicking it runs `git pull` in this
folder and reloads the extension. Click the version number to check now.
