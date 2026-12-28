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

## v3.6 — Windows support (macOS unchanged)
- `host/ytdlp_host.py` is cross-platform:
  - On Windows it puts stdin/stdout in binary mode (msvcrt) and adds the WinGet\Links and Python Scripts dirs to PATH.
  - yt-dlp is the `yt-dlp` exe or `python -m yt_dlp` (pip). ffmpeg comes from PATH, the WinGet package or `imageio_ffmpeg`.
  - It opens Explorer with `/select`, uses `CREATE_NO_WINDOW`, and reads output as UTF-8 (`--encoding utf-8`).
  - `diag` reads the HKCU registry.
- Windows registration: `HKCU\Software\{Google\Chrome | Microsoft\Edge | BraveSoftware\Brave-Browser | Chromium | Vivaldi}\NativeMessagingHosts\com.ytdlp.downloader`. Its default value is the full path of `host\com.ytdlp.downloader.json`, whose `"path"` is `host\ytdlp_host.bat`. The .bat is a launcher that runs `"<python.exe>" -u "%~dp0ytdlp_host.py"`, because Chrome on Windows cannot start a .py file.
- `install.bat` finds Python (py launcher → python on PATH, skipping the WindowsApps stub → %LOCALAPPDATA%\Programs\Python). If there is none, it runs `winget install Python.Python.3.12 --scope user`. Then it runs `host\win_setup.py`, which:
  1. Writes the launcher, the manifest and the registry keys first.
  2. Runs `pip install --user -U yt-dlp`.
  3. Gets ffmpeg from winget `Gyan.FFmpeg`, falling back to `pip imageio-ffmpeg`.
  4. Verifies by starting the host through the launcher, exactly like Chrome does.
- `doctor.bat` runs `win_setup.py --doctor`, which prints a full report and copies it with `clip`. Without Python, the bat prints a basic report itself.
- The extension's failure report reads the OS from `chrome.runtime.getPlatformInfo()`, and its hints show the registry/bat fixes on Windows and the folder/sh fixes on Mac.
- Known Windows limit: Chrome 127+ app-bound cookie encryption means `--cookies-from-browser chrome` usually fails. Login-only videos may not download on Windows.

## v3.5 — Pinterest video source (tested logged-in, Dec 2026)
- When logged in, a grid card only has a `<video>` while it plays. Its cover image id ≠ its video id, and `performance` lists every pin's streams. So DOM and resource-timing guesses pick the wrong video.
- `pinterest.js` `pinId()` takes the id from the card's `/pin/<id>/` link. On an opened pin, the closeup media block has no link, so it uses `location`.
- `pinData()` fetches `/resource/PinResource/get/?data={"options":{"id":…,"field_set_key":"detailed"}}` (same origin, with the user's cookies) and reads:
  - `data.videos.video_list` for normal video pins
  - `data.story_pin_data.pages[].blocks[].video.video_list` for Idea Pins
  It returns the HLS master `.m3u8` (all qualities + audio), else the largest mp4, plus the real pin title.
- `domVideo()` (http src, or poster `/videos/thumbnails/` hash → `/videos/iht/hls/` master) is only the fallback for logged-out cards with no pin link.

## v3.3 / v3.4 changes
- Pinterest video: the stream is picked from the card's poster hash (`/videos/thumbnails/originals/aa/bb/cc/<hash>…jpg` → `https://v1.pinimg.com/videos/iht/hls/aa/bb/cc/<hash>.m3u8`), not from "the last video the page loaded". The pin menu waits for the job to finish and shows ✓ or ✗.
- Failure reports: every failure (popup open ping, info, video/audio/thumb/subs jobs, image downloads, pin menu) gets a full text report that you can copy with a **COPY REPORT** button. It includes:
  - the error and a likely cause / fix hint
  - the request that was sent
  - the host's `cmd`, `exit_code`, `stderr_tail` and `traceback`
  - the extension version and ID, the browser and the platform
  - host `diag` output: python, yt-dlp and ffmpeg versions and paths, and which browser host manifests point where
  It is built in `background.js` `buildReport()`.
- Host actions: added `ping` and `diag`.
- `install.sh`:
  - Links the host first. It no longer needs Homebrew for that, and it always writes the Google/Chrome manifest.
  - Warns if the folder looks temporary (Downloads, Trash, App Translocation).
  - Verifies every manifest at the end.
- `doctor.sh`: a terminal diagnostic. It prints a full report and runs `pbcopy`.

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

## v3.7 — Behance (2026-12-07)
- New content script `extension/behance.js` on `https://www.behance.net/*`.
  - **Per-item button:** a hover button sits at the bottom-right of every project image, GIF or video. It uses the same kunai, top-layer popover and closed shadow root as the Pinterest button.
  - **Images and GIFs:** the CDN is `https://mir-s3-cdn-cf.behance.net/project_modules/<size>/<file>`. Sizes are `source` (ORIGINAL), `fs`, `1400`, `max_1200` and `disp` (600). If a size is missing, it falls back to the next smaller one. GIFs keep `.gif`.
  - **Videos:** a `<video>` with an http src is sent as-is. A blob: video sends the page URL. Embeds (YouTube, Vimeo, other iframes) send the iframe `src`. All of them go to the host as a `video` job through yt-dlp. A pointermove hit test catches iframes, because they swallow mouseover.
  - **Download all:** a **⬇ ALL MEDIA** button sits top-right on `/gallery/<id>/…` pages.
    - It scrolls the whole project once so lazy images load, then collects every module image and video.
    - Images download 3 at a time into `Downloads/Ninja YT/<project title>/NNN <title> [id].ext`.
    - Videos go one by one through yt-dlp.
    - It shows a progress bar and an n/total counter.
    - Google Apps Script iframes are skipped.
- `background.js`:
  - `dl` accepts an optional `folder`.
  - The new `tone` message fetches an image and tells whether it is mostly light (16×16 OffscreenCanvas). Behance's CDN sends no CORS headers, so the page itself cannot read the pixels. This sets the icon colour: turquoise when the image is light, red when dark.
  - `onInstalled` re-injects every content script, not only pinterest.js.
- `manifest.json`: v3.7, the `behance.js` content script, and `host_permissions: ["https://mir-s3-cdn-cf.behance.net/*"]` for `tone`.
- **Verified:** in a live Behance project, with a stubbed extension API:
  - Collection found 65 images and 2 embeds (Vimeo and YouTube).
  - The hover button and menu render.
  - The CDN size folders were checked with curl: `source`, `fs`, `1400`, `max_1200` and `disp` all return 200; `max_3840` returns 302.
- **Not verified:**
  - A real click inside Chrome with v3.7 loaded.
  - Behance's own uploaded videos (Adobe CCV player): yt-dlp has no Behance extractor, so those may fail.

## v3.8 — YouTube / Vimeo embeds anywhere (2026-12-07)
- New `extension/embeds.js`: a content script on `<all_urls>`, top frame only. It is excluded on behance.net, youtube.com and vimeo.com.
  - **Button:** hovering an `<iframe>` from `youtube(-nocookie).com/embed/<id>` or `player.vimeo.com/video/<id>[?h=]` shows the kunai at the bottom-right, above the player controls. It uses mouseover on the iframe element, because the inside of the iframe sends no events.
  - **Menu:** shows the real qualities from `info`, plus BEST, MP3 and M4A.
  - **Job:** sends the canonical URL (`youtube.com/watch?v=` or `player.vimeo.com/video/…`) together with `referer` = the page URL.
  - **Icon colour:** for YouTube it comes from the `i.ytimg.com` thumbnail through `tone`. Vimeo stays turquoise.
- **Behance:** embeds get the same canonical URL and referer, both in the hover button and in ⬇ ALL MEDIA.
- **Host:** `ytdlp(args, url, referer)`. The `video`, `audio` and `info` actions accept `msg.referer` and pass it as `--referer`. Private Vimeo embeds need it.
- **Manifest:** v3.8. Adds host permission `https://i.ytimg.com/*` and the `embeds.js` content script. Chrome will show a "read data on all sites" warning.
- **Verified:**
  - The Vimeo embed from a Behance project, passed with its referer through the host, returned `info` with 1080, 720, 360 and 240.
  - The URL parser was unit-tested.
- **Not verified:** a real hover or click in Chrome.

## v3.9 — fix "Native host has exited" on macOS (2026-12-07)
- **Cause, verified in Chrome:** the repo lives in `~/Desktop`. macOS privacy (TCC) does not let processes that Chrome starts read Desktop, Documents, Downloads or iCloud Drive. Chrome exec'd `ytdlp_host.py` but could not read it, so not even line 1 ran, and the error was "Native host has exited".
  - Pointing the host manifest at a copy in `~/Library/Application Support/NinjaYT/` fixed it. A Behance Vimeo embed then downloaded from the real hover menu ("✓ saved").
- **`install.sh`:**
  - When the NinjaYT folder is in one of those places, it copies the host to `~/Library/Application Support/NinjaYT/ytdlp_host.py`. It writes `repo_path.txt` next to the copy and points every browser manifest at the copy.
  - **Run install.sh again after every update.**
  - It no longer rewrites the shebang, so the git checkout stays clean.
- **`host/ytdlp_host.py`:**
  - The first lines are an sh/python polyglot launcher. It prefers `/opt/homebrew`, `/usr/local` or python.org python, then falls back to `/usr/bin/python3`.
  - `REPO` is read from `repo_path.txt` when it exists, for the updater.
  - The git updater still cannot touch a repo on Desktop from Chrome, for the same TCC reason. Keep the repo elsewhere, or update with `git pull` in Terminal.
- **Alternative without the copy:** in System Settings → Privacy & Security → Full Disk Access, enable Google Chrome.

## v3.10 — failure reports everywhere (2026-12-07)
- **Behance and embed menus:** every failure (image, video, quality read) now shows the error plus a red **⧉ COPY REPORT** button. It copies the full report that `background.js` built. If the extension did not answer, it copies a short fallback report.
- **Behance ⬇ ALL MEDIA:** after a run with failures the button reads `✓ n ✗ m ⧉ COPY REPORT`. Clicking it copies every failed item's report in one text.
- **Report hint for "Native host has exited" on macOS:** it now names the TCC cause first (host path inside Desktop, Documents, Downloads or iCloud) with the three fixes. After that come no python, not executable or quarantined, and crash.
- **Verified:** on a local test page with a stubbed failure, both the menu COPY REPORT button and the ALL MEDIA failure state render.

## v3.11 — update button works for zip installs (2026-12-07)
- The repo is now **public**, so the host can read `https://api.github.com/repos/arksudan/ninja-yt/releases/latest` without a token.
- `update(apply)` in the host:
  - **git mode:** when `.git` exists and `git fetch` works, it runs `git pull --ff-only` as before.
  - **release mode:** otherwise it compares the latest release tag with `extension/manifest.json` version. It downloads the release's `.zip` with urllib, falling back to curl, and refuses paths that escape the folder. It unpacks the zip over the NinjaYT folder and restores the exec bits.
  - Both modes then refresh the Application Support host copy when `repo_path.txt` exists. The popup reloads the extension afterwards.
- **Old versions (≤ 3.10) installed from a zip cannot update themselves.** Their button only knows git. Install 3.11 by hand once; after that, the button pulls every new release.
- **To publish an update:**
  1. Bump `extension/manifest.json`.
  2. Commit, tag `vX.Y`, and push.
  3. Run `gh release create vX.Y NinjaYT-vX.Y-mac-win.zip`. The zip must contain a `NinjaYT/` folder.
- **Verified:** a fake zip install at 3.9 reported `behind: 1, remote 3.10, mode release`, then updated itself to 3.10.
- **macOS:** when the NinjaYT folder is in Desktop, Documents or Downloads, the browser cannot write there. The update returns an error that says to move the folder.

## v3.12 — Instagram videos open in After Effects (2026-12-09)
- **Cause:** Instagram serves its video only as DASH **VP9** in an mp4. After Effects, Premiere and QuickTime cannot decode VP9 or AV1, so AE imported the file as audio only.
- **Fix:** host `media()` → `to_h264(path)`. After a `video` download to mp4/mov, the host probes with `ffmpeg -i`. When the video stream is vp9, vp8 or av1, it re-encodes in place to H.264 and AAC 256k with `+faststart`. The encoder is the first one available of:
  - libx264 (crf 17, medium)
  - h264_videotoolbox
  - h264_mf
- The reply carries `note: "converted vp9 to H.264 …"`.
- **Verified:** https://www.instagram.com/p/DgdJjt8B_d-/ through the host came out as h264 1080x1920 yuv420p + aac.

## v3.13 — UPDATE reloads a stale extension (2026-12-09)
- **Bug:** the files on disk were already newer (3.12) than what Chrome was running (3.8), because the extension was never reloaded. The host compares disk with GitHub, so the button said "LATEST" and did nothing.
- **Fix:** the popup compares `chrome.runtime.getManifest().version` (running) with the host's `local` (disk) or `remote` version, and calls `chrome.runtime.reload()` when the running version is older. In git mode the host now also returns `local`. The button shows "✓ LATEST v<running>".

## v3.14 — automatic reload of a stale extension (2026-12-09)
- **Host:** new action `local_version` returns the version in `extension/manifest.json` on disk. Git-mode `update_check` also returns `local`.
- **Background:** new message `localver`.
- **Popup:** on every open, if the running version is older than the disk version, it shows "vA → vB RELOADING…" and calls `chrome.runtime.reload()`. No click is needed, and there is no loop, because after the reload running = disk.
- Works from 3.14 on. A Chrome still running ≤ 3.13 code needs one manual Reload in chrome://extensions.

## v3.15 — macOS install that cannot skip the browser link (2026-12-09)
- **Report from a user's Mac:** "Specified native messaging host not found". No `com.ytdlp.downloader.json` existed, so install.sh never ran or stopped early.
- **`install.sh`:**
  - The host manifest is now built in plain shell, with the path JSON-escaped. A missing python no longer exits before linking; it only warns.
  - The verify and self-test steps are skipped without python.
- **New `Install.command`:** double-clickable in Finder and runs install.sh. If Gatekeeper blocks it: right-click → Open.
- **`FRIEND-SETUP.md`:** the Mac steps now use Install.command.

## v3.16 — one-click Mac install, no Homebrew (2026-12-09)
- **`install.sh`** (run by `Install.command`): for each missing tool it downloads an official build into `~/Library/Application Support/NinjaYT/runtime`, checks its SHA-256, and removes the quarantine flag.
  - python: python-build-standalone 3.12.16 (20261208), aarch64 or x86_64 → `runtime/python`. Checksum from SHA256SUMS.
  - yt-dlp: `yt-dlp_macos` (latest) → `runtime/bin/yt-dlp`. Checksum from SHA2-256SUMS.
  - ffmpeg: martin-riedl.de 9.1 static build, arm64 or amd64 → `runtime/bin/ffmpeg`. Checksum from its `.sha256` file.
- Homebrew is no longer required. If brew already has yt-dlp, it is only upgraded.
- **Host:** the launcher tries `runtime/python/bin/python3` first. `runtime/bin` comes first in PATH.
- At the end the installer opens `chrome://extensions` and reveals the `extension` folder in Finder. Chrome does not allow skipping "Load unpacked".
- **Verified:** the checksum lookups for all four files. The binary downloads themselves were not run on this machine.

## v3.17 — sites yt-dlp does not support (page stream fallback) (2026-12-09)
- **Report:** aljazeera360.com/video/… gave "Unsupported URL". The site (Vesper/DCE player) plays plain HLS without DRM. Its master m3u8 link token (`hdnea`) expires about 30 s after page load. The variant links (`hdntl`) last 24 h.
- **Popup:** when `info` fails with "Unsupported URL", `sniffStream()` runs in every frame of the active tab:
  - It collects `.m3u8`/`.mpd` URLs from `performance` resource entries, preferring master/manifest/playlist.
  - It fetches them with `cache:'force-cache'`, so an expired link still comes from the HTTP cache.
  - It returns the first one that is a master (`#EXT-X-STREAM-INF` or `<MPD`).
- `info` is retried with `stream`, and the site badge reads PAGE STREAM. Jobs then carry `stream_url`, `stream_text`, `referer` (page) and `name` (tab title).
- **Host:** `local_stream(msg)` writes the playlist to a temp file with all URIs made absolute (MPD gets a BaseURL). `msg.url` becomes `file://…`, and `ytdlp()` adds `--enable-file-urls`.
- **Verified:** host info and a 144p download of the test episode came out as h264 + aac, 3093 s.
- Still needed: the page must be open, and the player must have started.

## v3.18 — own aljazeera360 downloader + save folder (2026-12-09)
- **AJ360 (no yt-dlp).** On aljazeera360.com the popup skips `info`:
  - It runs `sniffStream()` and reads the qualities from the master's `RESOLUTION=`. The badge shows "AJ360 · NINJA HLS".
  - Jobs carry `engine:'hls'`. The host dispatches them to `hls_direct()`.
- **Host `hls_direct()`:**
  - `parse_master()` picks the highest variant ≤ q and its AUDIO group.
  - `hls_fetch_track()` downloads init + segments with urllib, 8 in parallel and kept in order. It supports **EXT-X-BYTERANGE** (Range header, slicing if the server ignores Range), refuses EXT-X-KEY, and stops at 200 GB.
  - ffmpeg only muxes (`-c copy`), then `to_h264` if needed.
  - ffmpeg cannot read these segments itself: the CDN token gave 403.
  - **Verified:** the 51-min test episode at 144p took 18 s, h264 + aac, 3093 s.
  - An earlier build without byte-range support re-downloaded the whole file for every segment, reaching 60 GB of temp data. That is fixed; the temp data was deleted.
- **Save folder:** a popup row "SAVE TO <path> 📁 CHANGE ↺", default ~/Downloads.
  - The host action `pick_folder` opens the macOS `choose folder` or Windows FolderBrowserDialog. The choice is kept in `chrome.storage.local.outDir`.
  - `background.native()` adds `out` to every host message. The host's `main()` sets the global `OUT` when that folder is writable.
  - Images saved through `chrome.downloads` (Pinterest/Behance) still go to Downloads/Ninja YT.

## v3.19 — UPDATE targets the folder the browser really loads (2026-12-09)
- **Bug:** Chrome loaded `…/NinjaYT/extension` (an old 3.10 copy), while the host updated `…/yt-dlp-chrome`, the folder in `repo_path.txt`. Updates and Reloads never reached Chrome.
- **Fix:** the host's `loaded_ext_dir()` reads `extensions.settings[<ID>].path` from every Chromium profile's `Secure Preferences`/`Preferences` (macOS and Windows locations). It takes the most recently written profile whose path still has a manifest. `REPO` becomes that folder's parent, so the git/release updater writes where the browser reads.
- Falls back to `repo_path.txt` / the host's own folder when nothing is found.
- **Note:** if that folder is in Desktop, Documents or Downloads on macOS, the update still hits TCC and returns the "move the folder" message.

## v3.21 — X (Twitter): photos, GIFs, videos and bulk images (2026-12-27)
- **New `extension/x.js`** (x.com, twitter.com), same UI as behance.js: top-layer popover, closed shadow root, tone-based icon colour.
  - X lays an empty photo link next to the image, so `targetAt()` finds media by pointer position, widening through `ROOTS`. It does not use `data-testid`, which the logged-out site no longer has.
  - **Photo:** sizes orig/4096x4096/large/medium/small from `pbs.twimg.com/media/<id>.<ext>?name=<size>`, plus "ALL n IN POST".
  - **Video:** a normal yt-dlp job on the post URL. The poster URL holds the media id, sent as `media_id`, so a post with several videos downloads the clicked one.
  - **GIF:** direct `video.twimg.com/tweet_video/<key>.mp4`, built from the poster.
- **Bulk button (images only):** on a post it saves that post's images. On a profile it scrolls and collects that user's own images. On home, search, bookmarks and lists it takes everything. X removes off-screen posts from the page, so it collects while scrolling; a click on "STOP & SAVE n" ends the scan. Files go to `Downloads/Ninja YT/X @user/`.
- **Host:** `media()` adds `--match-filters id=<media_id>`, and reruns without it when nothing matched.
- **Manifest:** host permission `https://pbs.twimg.com/*` for the tone check.
- **Verified:** host download of the 2nd video of a two-video post, and the no-match fallback. On live x.com, logged out and with a stubbed extension API: video, photo, 2-photo post, post button, profile scan with stop.
- **Not verified:** logged-in X, GIFs, the photo lightbox, and the script inside the installed extension.

## v3.22 — Instagram photos, carousels and videos (2026-12-28)
- **Report:** popup on a photo post gave "No video formats found". yt-dlp treats photo posts as failed videos.
- **Host `ig_post`:** runs yt-dlp with `--ignore-no-formats-error -J` and returns `{code, user, items:[{id, kind, url, files}]}`. `ig_size()` picks the full-size image from the `stp=` tag in the URL, because the thumbnail order varies. `files` are the CDN file names, used to match the picture on screen.
- **`media()`:** `media_id` now accepts any `[\w-]+` id and is quoted in the filter. On Instagram it also ignores photo entries.
- **New `extension/instagram.js`** (posts, feed, profile grid, reels): hover icon like Pinterest. Menu: ORIGINAL for the photo under the mouse, "ALL n IMAGES IN POST", or the video qualities. When the post cannot be read (stories, private), it offers SAVE SHOWN SIZE.
- **Background:** `dl` moved into `dlOne()`. New messages: `ig` (cached 30 min, links expire) and `igall` (all photos as one log job).
- **Popup:** on a post with photos, the image button becomes "DOWNLOAD ALL n IMAGES". In mixed posts VIDEO runs one job per video.
- **Files:** `Downloads/Ninja YT/Instagram @user/`. Some posts only exist as WebP and are saved as .webp.
- **Verified:** host on the reported post (6 photos), a 5-photo post, a reel, and the 3rd video of a 3-video post. Live instagram.com, logged out and with a stubbed extension API: post, second slide, profile grid. Popup with a stubbed Chrome API.
- **Not verified:** logged-in Instagram, the feed, stories, a mixed photo+video post, and the script inside the installed extension.
