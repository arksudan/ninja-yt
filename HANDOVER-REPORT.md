# Ninja YT v3.6 — Handover & Modification Report

Dec 7, 2026 · Online version: https://claude.ai/artifact/1RuLiw6ixpETfk9LWcunqp

## Summary

Ninja YT v3.6 downloads Pinterest videos correctly on macOS and Windows, and every failure now produces a copyable report that names the cause. It is a Chrome extension plus a small Python helper (native messaging host) that runs yt-dlp and ffmpeg.

- **Deliverable:** `NinjaYT-v3.6-mac-win.zip`, one folder for both systems. Mac installs with `bash install.sh`, Windows with a double-click on `install.bat`.
- **What was broken in v3.2:** clicking Download on a Pinterest video did nothing visible, often grabbed a different pin's video, and on a friend's Mac failed with "Specified native messaging host not found".
- **What v3.6 fixes:** the exact video of the clicked pin is taken from Pinterest's own pin data; the menu waits and shows success or the error; the installers register the helper before anything else and verify it; Windows is supported.
- **Verified on Windows 11:** a full `install.bat` run and a real Pinterest download (720×1280 H.264 + AAC, 30 s) through the helper, started the same way Chrome starts it.
- **Not yet verified:** the full click inside Chrome with v3.6 loaded, and anything on a Mac.

## Package contents

One folder, `NinjaYT/`, serves both systems: the extension and the helper are shared, only the installers differ.

| Path | System | Role |
| --- | --- | --- |
| `extension/manifest.json` | both | MV3 manifest, v3.6. Its `key` fixes the extension ID to `ejjbncibmbijlgpfapfkkdnpndfklpoe` |
| `extension/background.js` | both | Service worker: talks to the helper, runs jobs, builds failure reports |
| `extension/pinterest.js` | both | Download button and menu on every Pinterest pin |
| `extension/popup.html`, `popup.css`, `popup.js` | both | Toolbar popup: targets, quality pickers, log, PROBLEM panel |
| `host/ytdlp_host.py` | both | The helper: runs yt-dlp/ffmpeg, answers `ping`, `diag`, `info`, `video`, `audio`, `thumb`, `subs`, `update_*` |
| `install.sh` | Mac | Registers the helper, installs yt-dlp/ffmpeg/python with Homebrew, verifies |
| `doctor.sh` | Mac | Prints a full diagnostic report and copies it (`pbcopy`) |
| `install.bat` | Windows | Finds or installs Python, then runs `host/win_setup.py` |
| `doctor.bat` | Windows | Runs `win_setup.py --doctor`; prints a basic report itself if Python is missing |
| `host/win_setup.py` | Windows | Writes launcher, manifest and registry keys, installs yt-dlp/ffmpeg, verifies, doctor mode |
| `FRIEND-SETUP.md` | both | Install steps for end users (Sudanese Arabic) |
| `HANDOFF.md` | both | Technical notes for the next developer or AI |
| `HANDOVER-REPORT.md` | both | This report |
| `README.md` | both | One-screen overview |

On Windows, `install.bat` also generates `host/ytdlp_host.bat` (the launcher) and `host/com.ytdlp.downloader.json` (the host manifest). They hold machine-specific paths, so they are not in the zip.

## Modification report

Four releases, v3.3 to v3.6, all on 7 December 2026, newest first. Each row is one problem, its cause and the fix.

| Version | Problem | Cause | Fix | Files |
| --- | --- | --- | --- | --- |
| 3.6 | No Windows support: "native messaging host not found" on Windows Chrome | Windows Chrome reads the host from the registry, not a folder; Chrome cannot start a `.py` file; the helper used Mac-only paths and `open -R` | `install.bat` + `win_setup.py` write a `.bat` launcher, host manifest and HKCU keys for Chrome, Edge, Brave, Chromium, Vivaldi; install yt-dlp (pip) and ffmpeg (winget, fallback pip `imageio-ffmpeg`); verify by starting the helper like Chrome does. Helper made cross-platform: binary stdio, Windows tool paths, Explorer `/select`, no console windows, UTF-8 output | `install.bat`, `doctor.bat`, `host/win_setup.py`, `host/ytdlp_host.py` |
| 3.6 | Failure report showed Mac fixes on Windows | Hints were not OS-aware | Hints read `chrome.runtime.getPlatformInfo()` and show registry/`.bat` fixes on Windows, folder/`.sh` fixes on Mac | `extension/background.js` |
| 3.6 | Doctor could not read the extension manifest | A UTF-8 BOM at the start of `manifest.json` | BOM removed; manifests are read as `utf-8-sig` | `extension/manifest.json`, `host/*.py` |
| 3.5 | Logged in, the downloaded video was often another pin's | A logged-in card has no `<video>` until it plays, and its cover image ID differs from its video ID, so the code fell back to "last video the page loaded" | Read the pin ID from the card's `/pin/<id>/` link and ask Pinterest's `PinResource` API (same origin, user's session) for `videos` or `story_pin_data`; use the HLS master playlist. The "last loaded" guess was removed | `extension/pinterest.js` |
| 3.5 | On an opened pin page the main video was not found | The big closeup has no pin link of its own | A block without its own link inside the closeup media uses the pin ID from the page URL | `extension/pinterest.js` |
| 3.4 | "Specified native messaging host not found" on a friend's Mac | `install.sh` exited before registering the helper when Homebrew was missing, and skipped Chrome if its folder did not exist yet | Register first (no Homebrew needed), always write the Chrome manifest, warn about temporary folders, verify every manifest at the end | `install.sh` |
| 3.4 | Failures were silent or showed one short line | Errors only went to the popup log and macOS notifications | Every failure builds a full report with a COPY REPORT button (popup PROBLEM panel, log entries, Pinterest menu); helper adds `ping`/`diag` and returns command, exit code, stderr tail and traceback; new `doctor.sh` | `extension/*`, `host/ytdlp_host.py`, `doctor.sh` |
| 3.3 | Clicking BEST gave no visible result | The menu said "started" and never reported the outcome | The job waits for the helper and shows saved file or error | `extension/pinterest.js`, `extension/background.js` |
| 3.3 | Wrong video when logged out | Used the last video stream the page loaded | Matched the stream by the poster's hash (`/videos/thumbnails/…/<hash>` → `/videos/iht/hls/…/<hash>.m3u8`); still the fallback for logged-out cards | `extension/pinterest.js` |
| 3.3 | Image sizes on video pins gave broken links | Video covers have no 736x/474x/236x copies | Video pins offer one COVER option | `extension/pinterest.js` |
| 3.3 | Menu sometimes did not open | `build()` threw when the card re-rendered before the click | Guard on a missing card; any error shows inside the menu | `extension/pinterest.js` |

## Architecture

Every download follows one path: the Pinterest tab or the popup asks the background worker, which starts the helper through Chrome native messaging; only how Chrome finds the helper differs between macOS and Windows.

```
pinterest.js / popup.js
        │  chrome.runtime.sendMessage({type:'job'|'info'|'dl'|'ping'|...})
        ▼
background.js  ── chrome.runtime.connectNative('com.ytdlp.downloader')
        │
        ├─ macOS:   ~/Library/Application Support/<browser>/NativeMessagingHosts/com.ytdlp.downloader.json
        │           → "path": host/ytdlp_host.py  (shebang = local python3)
        └─ Windows: HKCU\Software\<browser>\NativeMessagingHosts\com.ytdlp.downloader  (default = manifest path)
                    → host\com.ytdlp.downloader.json → "path": host\ytdlp_host.bat → python -u ytdlp_host.py
        ▼
ytdlp_host.py  ── yt-dlp + ffmpeg  → ~/Downloads
```

The helper is started fresh for each request and answers once: 4-byte length + JSON in, the same out. Actions: `ping`, `diag`, `info` (qualities), `video`, `audio`, `thumb`, `subs`, `update_check`, `update_apply`. A failed reply carries `cmd`, `exit_code`, `stderr_tail` and `traceback`, which `background.js` folds into the copyable report.

## Install

Both installers register the helper first, then install tools, then verify; the folder must stay where it was installed, because the registration points into it.

**Windows**

1. Unzip to a permanent folder, for example `C:\Users\<name>\NinjaYT` (not Downloads).
2. Double-click `install.bat`. It ends with `All good.` when every check passes.
3. In `chrome://extensions`, turn on Developer mode, remove any older Ninja YT, click **Load unpacked** and pick the `extension` folder.
4. Close every Chrome window and reopen Chrome.

**macOS**

1. Unzip to a permanent folder, for example `~/Applications/NinjaYT`.
2. In Terminal: `cd ~/Applications/NinjaYT && bash install.sh`. Homebrew is needed for yt-dlp and ffmpeg (https://brew.sh); registration works without it.
3. Load the `extension` folder in `chrome://extensions` as above.
4. Quit Chrome with Cmd+Q and reopen it.

After moving the folder, run the installer again from the new place. The ZIP install has no auto-update: the ⟳ UPDATE button only works in a `git clone`.

## Testing

The Pinterest side and the Windows helper are verified; the full in-Chrome click with v3.6 and every Mac step are not.

| Area | How it was tested | Result |
| --- | --- | --- |
| Windows install | `install.bat` run on Windows 11 Enterprise, Python 3.14 already present | Pass: yt-dlp 2026.12.06 (pip), ffmpeg 9.1 (winget), five browsers registered and checked OK, YouTube self test "Me at the zoo" |
| Windows download | Real `video` job sent through `host\ytdlp_host.bat`, the way Chrome starts it, for the pin from the user's failure report | Pass: 4 qualities found (720p–234p); `.mp4` saved in 22 s; ffprobe shows H.264 720×1280 + AAC, 30 s |
| Windows doctor | `doctor.bat` before install | Pass: report printed and copied; caught the manifest BOM, since fixed |
| Pinterest button and menu | `pinterest.js` injected into a logged-in Pinterest page with a stubbed extension API; real mouse hover and clicks | Pass: button above "Visit site", menu opens without navigating, VIDEO + IMAGE rows, correct stream and title sent with the job |
| Video lookup | Pinterest `PinResource` API called for 6 pins (search grid, pin page, Idea Pins) | Pass: each pin returned its own `.m3u8`; related pins and an unrelated block got the right ID or none |
| Error report UI | Stub answered "native messaging host not found" | Pass: error shown with COPY REPORT; copy succeeded |
| Real failure report | The user's own report from Windows Chrome, v3.5 | It identified the cause in one read (`os: win`, no registration) |
| JavaScript and Python | Headless Edge parse of all extension scripts; `py_compile` of both Python files | Pass |

**Not tested yet**

- The click inside Chrome with v3.6 loaded from the installed folder (needs Chrome reloaded on the new folder).
- The full report text built by `background.js` (the button and copy were tested with a stub).
- `install.sh`, `doctor.sh` and the helper on macOS, including the new `diag`/`ping` actions.

## Troubleshooting

Start with the copyable report: it names the error, the likely cause for this OS, the request sent, the helper's own output and its diagnostics.

1. **In Chrome:** a red PROBLEM panel in the popup, or a COPY REPORT button beside the error in the popup log or the Pinterest menu. Paste the report to the developer or an AI together with `HANDOFF.md`.
2. **When the helper cannot start at all:** run `doctor.bat` (Windows) or `bash doctor.sh` (Mac). It checks the registration, the launcher, Python, yt-dlp and ffmpeg, runs the helper directly and copies the report to the clipboard.

| Error | Windows fix | Mac fix |
| --- | --- | --- |
| `Specified native messaging host not found` | Run `install.bat` from the folder Chrome loads; close all Chrome windows | Run `bash install.sh`; quit Chrome with Cmd+Q |
| `Access to the specified native messaging host is forbidden` | Run `install.bat` again (writes the right extension ID) | Run `bash install.sh` again |
| `Failed to start native messaging host` | Run `install.bat` again (rewrites the launcher with the current Python) | Run `bash install.sh` again (fixes the shebang, permissions, quarantine) |
| `yt-dlp not found` / `ffmpeg not found` | Run `install.bat` again | `brew install yt-dlp ffmpeg` |
| `Sign in to confirm you're not a bot` / `HTTP Error 403` | Run `install.bat` again (updates yt-dlp) | `brew upgrade yt-dlp` |
| `DRM-protected` | Cannot be downloaded | Cannot be downloaded |

## Known limits and next steps

The main risk is Pinterest changing its internal `PinResource` API; the logged-out poster-hash path is the only fallback.

**Known limits**

- **Pinterest API is unofficial.** If `/resource/PinResource/get/` changes shape, logged-in video lookup stops finding videos; the menu then shows images only.
- **Login-only videos on Windows.** Chrome 127+ encrypts cookies (app-bound encryption), so `--cookies-from-browser chrome` usually fails there. Public Pinterest videos need no cookies.
- **No auto-update from the ZIP.** ⟳ UPDATE needs a `git clone`; ZIP users replace the folder and rerun the installer.
- **Installed folder is fixed.** Moving or deleting it breaks the registration until the installer runs again.
- **Managed PCs.** IT policy can block winget or pip; the installer and doctor report it, but cannot work around it.

**Suggested next steps**

- [ ] Load v3.6 from `C:\Users\abdelmaksoudm\NinjaYT\extension`, restart Chrome and download one Pinterest video from the button.
- [ ] Run v3.6 on the friend's Mac: `install.sh`, one Pinterest download, and `doctor.sh` once to confirm its report.
- [ ] Add a fallback for a changed Pinterest API: pass the pin page URL to yt-dlp's own Pinterest extractor.
- [ ] Commit v3.3–v3.6 to the `ninja-yt` repository so ⟳ UPDATE reaches git installs.
