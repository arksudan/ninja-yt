# Ninja YT — Handoff (v3.2)

Chrome MV3 extension + Python native-messaging host that runs **yt-dlp** to download
video / audio / thumbnails / subtitles (YouTube, Instagram, Facebook, Vimeo, any yt-dlp site)
and Pinterest images/videos via a hover button on every pin.

Repo: private GitHub `arksudan/ninja-yt`, branch `main`.

## Status (v3.2)
The host now finds yt-dlp and ffmpeg at runtime: `shutil.which`, plus a PATH that includes `/opt/homebrew/bin` and `/usr/local/bin`. `install.sh` installs the deps, rewrites the shebang to the local python, runs chmod +x, and writes the host manifest for Chrome, Brave, Edge and Arc. The friend steps are in `FRIEND-SETUP.md`.

## Open bug to fix (friend: video download error)
It works on the original Mac, but **a friend installed it and it fails**. The cause has not been diagnosed yet.
Get the exact symptom from the friend first: the popup's link status (LINKING / red), the log error text, and their Mac type.

The most likely causes, all **hardcoded to the original machine**:

| # | Where | Hardcoded | Breaks when |
|---|-------|-----------|-------------|
| 1 | `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.ytdlp.downloader.json` | `"path": "/Users/edit/Desktop/claude AE test/yt-dlp-chrome/host/ytdlp_host.py"` | This file is **not in the repo/zip**. The friend has no host manifest, so the popup can't connect ("Specified native messaging host not found"). |
| 2 | `host/ytdlp_host.py` line 1 | `#!/opt/homebrew/bin/python3` | Intel Mac (`/usr/local/bin`) or no Homebrew python |
| 3 | `host/ytdlp_host.py` | `YTDLP='/opt/homebrew/bin/yt-dlp'`, `--ffmpeg-location /opt/homebrew/bin` | yt-dlp/ffmpeg not installed or at another path |
| 4 | host file mode | must be executable (`chmod +x`) | Unzipping can drop the +x bit, so Chrome can't launch the host |
| 5 | Updater (`update()` in host) | runs `git pull` in the repo folder | Installed from a zip (not a git clone) → "not a git checkout" |
| 6 | Chrome profile | The host manifest dir above is for Google Chrome. Chromium, Brave and Edge use other dirs. | Friend uses another browser |
| 7 | `--cookies-from-browser chrome` | macOS Keychain prompt | Friend denies it, so login-only sites fail |

Suggested fix: add an `install.sh` that does the following:
- Detects `brew --prefix`.
- Runs `brew install yt-dlp ffmpeg python`.
- Rewrites the shebang and the YTDLP/ffmpeg paths, or resolves them at runtime with `shutil.which` plus fallbacks to `/opt/homebrew/bin` and `/usr/local/bin`.
- Runs `chmod +x host/ytdlp_host.py`.
- Writes the host manifest JSON with the **absolute path of the host on that machine**.

The extension ID is fixed through the `key` in the manifest: `ejjbncibmbijlgpfapfkkdnpndfklpoe`. `allowed_origins` stays the same.

## Architecture
- `extension/manifest.json`: MV3. Permissions: nativeMessaging, activeTab, scripting, storage, notifications, downloads. It has a `key` that gives the stable ID. The content script `pinterest.js` runs on Pinterest domains.
- `extension/background.js`: service worker.
  - `native(msg)` uses `chrome.runtime.connectNative('com.ytdlp.downloader')`.
  - Message types:
    - `info`: cached in storage.session.
    - `job`: runs the native action and shows a notification.
    - `dl`: downloads an image with chrome.downloads to `Ninja YT/`.
    - `update`: checks or applies an update.
    - `clear`.
  - On install it re-injects pinterest.js into open Pinterest tabs.
- `extension/popup.html|css|js`: dark sci-fi HUD UI.
  - Scans the page for videos (TARGETS) and shows a preview.
  - Pickers for quality, video format, audio format, subtitles and thumbnail.
  - A LOG of jobs.
  - Header: version (click to check), auto UPDATE badge, and the always-visible `⟳ UPDATE` button (`#updBtn`).
- `extension/pinterest.js`: one floating download button for all pins.
  - Shows on hover, above Pinterest's "visit site" button at the bottom-right.
  - Closed shadow DOM, mounted as `popover="manual"` in the top layer, so Dark Reader's invert filter can't recolor it.
  - A `GEN` symbol guard so a newer script copy replaces stale ones.
  - Icon colour: turquoise if most pixels of the pin image (video poster = first frame, 16×16 downscale) are light, red if dark.
  - Video: reads the HLS master `.m3u8` from `performance` entries and sends a `video` job.
  - Images: `i.pinimg.com/{originals,736x,474x,236x}`.
- `host/ytdlp_host.py`: native host (stdio, length-prefixed JSON).
  - Actions: `info`, `video`, `audio`, `thumb`, `subs`, `update_check`, `update_apply`.
  - Output goes to `~/Downloads`.
  - On a login-type error it retries with `--cookies-from-browser chrome`.
  - Vimeo is rewritten to player.vimeo.com plus a referer.
  - DRM gets a clear message.

## Install (current manual way)
1. `brew install yt-dlp ffmpeg python`
2. Put the folder somewhere permanent, then run `chmod +x host/ytdlp_host.py`.
3. Create `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.ytdlp.downloader.json` with:
   ```json
   {"name":"com.ytdlp.downloader","description":"yt-dlp","path":"<ABSOLUTE PATH>/host/ytdlp_host.py","type":"stdio","allowed_origins":["chrome-extension://ejjbncibmbijlgpfapfkkdnpndfklpoe/"]}
   ```
4. In `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick `extension/`.
5. Fully restart Chrome after creating the host manifest.

## Debug tips
- Popup console: right-click the popup and choose Inspect.
- Service worker console: `chrome://extensions`, then Ninja YT, then "service worker".
- Test the host by hand:
  ```bash
  python3 -c "import json,struct,sys;m=json.dumps({'action':'info','url':'https://youtu.be/rbdREwmBdSg'}).encode();sys.stdout.buffer.write(struct.pack('I',len(m))+m)" | host/ytdlp_host.py | tail -c +5
  ```
- Never commit `key.pem`; it is not included in this bundle.
