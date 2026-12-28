// Ninja YT background worker: runs downloads so they keep going after the popup closes.
const HOST = 'com.ytdlp.downloader';

function native(msg) {
  return chrome.storage.local.get('outDir').then(({ outDir }) => nativeRaw(outDir && !msg.out ? { ...msg, out: outDir } : msg));
}
function nativeRaw(msg) {
  return new Promise(resolve => {
    let done = false, port;
    try { port = chrome.runtime.connectNative(HOST); }
    catch (e) { return resolve({ ok: false, error: String(e && e.message || e) }); }
    port.onMessage.addListener(r => { done = true; resolve(r); port.disconnect(); });
    port.onDisconnect.addListener(() => {
      if (!done) resolve({ ok: false, error: chrome.runtime.lastError?.message || 'native host disconnected' });
    });
    port.postMessage(msg);
  });
}

// ---------- failure report: everything another person / AI needs to fix it ----------
const MAC_DIRS = ['Google/Chrome', 'Google/Chrome Beta', 'Google/Chrome Canary', 'Chromium',
  'BraveSoftware/Brave-Browser', 'Microsoft Edge', 'Arc/User Data', 'Vivaldi'];

const WIN_KEYS = ['Software\\Google\\Chrome', 'Software\\Microsoft\\Edge', 'Software\\BraveSoftware\\Brave-Browser', 'Software\\Chromium', 'Software\\Vivaldi'];

function hints(error, os) {
  const e = String(error || '');
  const id = chrome.runtime.id;
  if (os === 'win') {
    if (/native messaging host not found/i.test(e)) return [
      'CAUSE (Windows): Chrome reads the host from the registry and finds nothing (or a manifest file that no longer exists).',
      'It must have a default value = full path of host\\com.ytdlp.downloader.json at:',
      ...WIN_KEYS.map(k => '  HKEY_CURRENT_USER\\' + k + '\\NativeMessagingHosts\\com.ytdlp.downloader'),
      'and that JSON must point "path" at host\\ytdlp_host.bat with allowed_origins ["chrome-extension://' + id + '/"].',
      'Usual reasons: install.bat was never run / failed, the NinjaYT folder was moved or deleted after install, or Chrome was not fully closed after install.',
      'FIX: double-click install.bat in the NinjaYT folder, then close ALL Chrome windows and reopen.',
      'MORE INFO: double-click doctor.bat — it prints a full report and copies it to the clipboard.',
    ];
    if (/forbidden/i.test(e)) return ['CAUSE: host\\com.ytdlp.downloader.json does not allow chrome-extension://' + id + '/ — run install.bat again.'];
    if (/failed to start|exited|disconnected/i.test(e)) return [
      'CAUSE (Windows): Chrome found the manifest but host\\ytdlp_host.bat could not run (python path inside it is wrong / Python removed, or the host crashed).',
      'FIX: run install.bat again (it rewrites the .bat with the current Python). Then doctor.bat for details.',
    ];
    if (/yt-dlp not found|ffmpeg not found/i.test(e)) return ['FIX: run install.bat again (pip installs yt-dlp; ffmpeg comes from winget or the imageio-ffmpeg wheel).'];
    if (/cookie|dpapi|decrypt/i.test(e)) return ['Windows Chrome encrypts cookies (app-bound encryption), so yt-dlp often cannot read them. Login-only videos may not work on Windows.'];
  }
  if (/native messaging host not found/i.test(e)) return [
    'CAUSE: the browser cannot find the native host manifest "com.ytdlp.downloader.json".',
    'It must exist in <browser data dir>/NativeMessagingHosts/ for THIS browser, e.g.:',
    ...MAC_DIRS.map(d => '  ~/Library/Application Support/' + d + '/NativeMessagingHosts/com.ytdlp.downloader.json'),
    'Expected content: {"name":"com.ytdlp.downloader","description":"yt-dlp","path":"<ABSOLUTE PATH>/host/ytdlp_host.py","type":"stdio","allowed_origins":["chrome-extension://' + id + '/"]}',
    'Usual reasons: install.sh was never run / stopped early (e.g. Homebrew missing), the NinjaYT folder was moved or deleted after install,',
    'the browser was not fully quit (Cmd+Q) after install, or the browser in use is not one install.sh knows.',
    'FIX: cd <NinjaYT folder> && bash install.sh   then quit the browser with Cmd+Q and reopen.',
    'MORE INFO: run  bash <NinjaYT folder>/doctor.sh  in Terminal — it prints a full report and copies it to the clipboard.',
  ];
  if (/forbidden/i.test(e)) return [
    'CAUSE: the host manifest exists but its "allowed_origins" does not include this extension ID: chrome-extension://' + id + '/',
    'FIX: run install.sh again (it writes the right ID), then restart the browser.',
  ];
  if (/failed to start|exited|disconnected/i.test(e)) return [
    'CAUSE: the browser found the host manifest but the host stopped before answering. Look at "path" in the host manifest (diagnostics below):',
    '  1) MOST COMMON on macOS: the path is inside ~/Desktop, ~/Documents, ~/Downloads or iCloud Drive. macOS privacy (TCC) does not let',
    '     processes started by the browser read those folders, so the host never runs (it works from Terminal, which has access).',
    '     FIX: bash install.sh again (v3.9+ copies the host to ~/Library/Application Support/NinjaYT and links that copy),',
    '     or move the NinjaYT folder to e.g. ~/Applications/NinjaYT and run install.sh there,',
    '     or System Settings > Privacy & Security > Full Disk Access > enable the browser.',
    '  2) no usable python (the host starts with an sh launcher that tries /opt/homebrew, /usr/local, python.org, then /usr/bin/python3): brew install python',
    '  3) host file not executable / quarantined: chmod +x host/ytdlp_host.py; xattr -dr com.apple.quarantine <NinjaYT folder>',
    '  4) the host crashed: run it by hand (FRIEND-SETUP.md, "tail -c +5" command) and read the traceback.',
  ];
  if (/yt-dlp not found|ffmpeg not found/i.test(e)) return ['FIX: brew install yt-dlp ffmpeg'];
  const upd = os === 'win' ? 'run install.bat again (it updates yt-dlp)' : 'brew upgrade yt-dlp';
  if (/sign in|bot|403|429|rate.?limit/i.test(e)) return ['FIX: ' + upd + '  (site changed / blocks old versions). If it still fails, the site needs login cookies' + (os === 'win' ? ' (often impossible on Windows Chrome).' : ' (allow the Keychain prompt).')];
  if (/unsupported url|no video formats|unable to extract/i.test(e)) return ['yt-dlp could not read this URL. Check the "request.url" below is the real video/pin, and ' + upd + '.'];
  return ['No known pattern — read the error, stderr_tail and diagnostics below.'];
}

async function buildReport(ctx) {
  const m = chrome.runtime.getManifest();
  let plat = {}; try { plat = await chrome.runtime.getPlatformInfo(); } catch (e) {}
  const brands = (navigator.userAgentData?.brands || []).map(b => b.brand + ' ' + b.version).join(', ');
  const r = ctx.result || {};
  const { ok, error, ...hostExtra } = r;
  // ask the host about itself (python, yt-dlp, ffmpeg, manifests); fails too when the host is missing
  const diag = ctx.skipDiag ? { skipped: true } : await native({ action: 'diag' });
  const L = [];
  L.push('===== NINJA YT FAILURE REPORT =====');
  L.push('Paste this whole report to the AI together with HANDOFF.md from the NinjaYT folder.');
  L.push('');
  L.push('time: ' + new Date().toISOString());
  L.push('where: ' + (ctx.where || '?'));
  L.push('what: ' + (ctx.label || '?'));
  L.push('ERROR: ' + (error || '(none given)'));
  L.push('');
  L.push('--- likely cause / fix ---');
  L.push(...hints(error, plat.os));
  L.push('');
  L.push('--- request sent ---');
  L.push(JSON.stringify(ctx.request || {}, null, 2));
  if (Object.keys(hostExtra).length) {
    L.push('');
    L.push('--- host reply details ---');
    for (const [k, v] of Object.entries(hostExtra)) L.push(k + ':\n' + (typeof v === 'string' ? v : JSON.stringify(v, null, 2)));
  }
  L.push('');
  L.push('--- extension ---');
  L.push('name/version: ' + m.name + ' ' + m.version);
  L.push('extension id: ' + chrome.runtime.id + '  (allowed_origins must be chrome-extension://' + chrome.runtime.id + '/)');
  L.push('native host name: ' + HOST);
  L.push('browser brands: ' + (brands || '?') + (navigator.brave ? '  [Brave]' : ''));
  L.push('user agent: ' + navigator.userAgent);
  L.push('platform: ' + JSON.stringify(plat));
  L.push('');
  L.push('--- host diagnostics (action "diag") ---');
  L.push(JSON.stringify(diag, null, 2));
  L.push('===== END REPORT =====');
  return L.join('\n');
}

async function withReport(r, ctx) {
  if (r && r.ok) return r;
  try { return { ...r, ok: false, report: await buildReport({ ...ctx, result: r }) }; }
  catch (e) { return { ...r, ok: false, report: 'report failed: ' + e }; }
}

async function getJobs() { return (await chrome.storage.session.get('jobs')).jobs || []; }
async function putJobs(j) { await chrome.storage.session.set({ jobs: j.slice(-15) }); }
async function patchJob(id, patch) {
  const j = await getJobs();
  const i = j.findIndex(x => x.id === id);
  if (i >= 0) { Object.assign(j[i], patch); await putJobs(j); }
}

function dlOne(m, where) {
  return new Promise(reply => {
    const ext = (m.url.match(/\.(jpe?g|png|gif|webp|mp4)(?:$|\?)/i) || [, 'jpg'])[1];
    const base = String(m.name || 'image').replace(/[\\/:*?"<>|\n\r\t~]+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 90) || 'image';
    const id8 = (m.url.match(/\/([0-9a-f]{8})[0-9a-f]*\.\w+$/) || [, Date.now().toString(36)])[1];
    const ctx = { where, label: 'image download (chrome.downloads)', request: { url: m.url, name: m.name }, skipDiag: true };
    const fail = async (error, extra) => reply(await withReport({ ok: false, error, ...extra }, ctx));
    const sub = m.folder ? String(m.folder).replace(/[\\/:*?"<>|\n\r\t~]+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) + '/' : '';
    chrome.downloads.download({ url: m.url, filename: `Ninja YT/${sub}${base} [${id8}].${ext}`, conflictAction: 'uniquify' }, id => {
      if (chrome.runtime.lastError || id === undefined) return fail(chrome.runtime.lastError?.message || 'download failed');
      const watch = d => {
        if (d.id !== id || !d.state) return;
        if (d.state.current === 'complete') { chrome.downloads.onChanged.removeListener(watch); reply({ ok: true }); }
        if (d.state.current === 'interrupted') {
          chrome.downloads.onChanged.removeListener(watch);
          chrome.downloads.search({ id }, ([it]) => {
            chrome.downloads.erase({ id });
            fail('not available', { download_error: it?.error || '?', final_url: it?.finalUrl || '' });
          });
        }
      };
      chrome.downloads.onChanged.addListener(watch);
    });
  });
}

// photos + videos of an Instagram post (image links expire, so keep the answer for 30 minutes only)
async function igPost(url, where) {
  const code = (String(url).match(/\/(?:p|reels?|tv)\/([\w-]+)/) || [])[1], key = 'ig:' + code;
  const c = (await chrome.storage.session.get(key))[key];
  if (c && Date.now() - c.t < 18e5) return c.r;
  const request = { action: 'ig_post', url };
  const r = await native(request);
  if (r.ok) await chrome.storage.session.set({ [key]: { t: Date.now(), r } });
  return withReport(r, { where, label: 'read Instagram post', request });
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  const where = sender.tab ? 'page ' + (sender.tab.url || '') : 'popup';
  if (m.type === 'ping') {
    native({ action: 'ping' }).then(r => withReport(r, { where, label: 'connect to native host (popup open)', request: { action: 'ping' } })).then(reply);
    return true;
  }
  if (m.type === 'info') {
    (async () => {
      const key = 'info:' + m.url + (m.stream ? ':stream' : '');
      const cached = (await chrome.storage.session.get(key))[key];
      if (cached && cached.ok) return reply(cached);
      const req = { action: 'info', url: m.url, ...(m.referer ? { referer: m.referer } : {}),
        ...(m.stream ? { stream_url: m.stream.url, stream_text: m.stream.text, referer: m.url } : {}) };
      const r = await native(req);
      if (r.ok) await chrome.storage.session.set({ [key]: r });
      reply(await withReport(r, { where, label: 'read video info', request: req }));
    })();
    return true;
  }
  if (m.type === 'job') {
    (async () => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const jobs = await getJobs();
      jobs.push({ id, label: m.label, title: m.title || m.msg.url, state: 'run', t: Date.now() });
      await putJobs(jobs);
      if (!m.wait) reply({ id });
      let r = await native(m.msg);
      r = await withReport(r, { where, label: m.label, request: m.msg });
      await patchJob(id, { state: r.ok ? 'done' : 'err', text: r.ok ? r.files.join(', ') : r.error, report: r.report });
      if (m.wait) reply({ id, ...r });
      chrome.notifications.create(id, {
        type: 'basic', iconUrl: 'icon128.png',
        title: (r.ok ? '✓ ' : '✗ ') + 'Ninja YT · ' + m.label,
        message: r.ok ? r.files.join('\n') : r.error + '\n(open Ninja YT → LOG → COPY REPORT)',
      });
    })();
    return true;
  }
  if (m.type === 'dl') {
    dlOne(m, where).then(reply);
    return true;
  }
  if (m.type === 'ig') {
    igPost(m.url, where).then(reply);
    return true;
  }
  if (m.type === 'igall') {   // popup: every photo of an Instagram post, as one job in the log
    (async () => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await putJobs([...await getJobs(), { id, label: 'INSTAGRAM IMAGES', title: m.title || m.url, state: 'run', t: Date.now() }]);
      reply({ id });
      const r = await igPost(m.url, where);
      if (!r.ok) return patchJob(id, { state: 'err', text: r.error, report: r.report });
      let ok = 0; const bad = [], imgs = r.items.map((x, n) => [x, n + 1]).filter(([x]) => x.kind === 'image' && x.url);
      for (const [x, n] of imgs) {
        const q = await dlOne({ url: x.url, name: `@${r.user} ${r.code}_${n}`, folder: 'Instagram @' + r.user }, where);
        q.ok ? ok++ : bad.push(q.report || q.error);
      }
      await patchJob(id, bad.length ? { state: 'err', text: `${ok} saved, ${bad.length} failed`, report: bad.join('\n\n') }
        : { state: 'done', text: `${ok} images → Downloads/Ninja YT/Instagram @${r.user}` });
    })();
    return true;
  }
  if (m.type === 'tone') {   // is this picture mostly light? (Behance CDN has no CORS, so pages cannot read its pixels)
    (async () => {
      try {
        const b = await (await fetch(m.url)).blob();
        const bm = await createImageBitmap(b, { resizeWidth: 16, resizeHeight: 16, resizeQuality: 'medium' });
        const cv = new OffscreenCanvas(16, 16), x = cv.getContext('2d'); x.drawImage(bm, 0, 0);
        const d = x.getImageData(0, 0, 16, 16).data; let light = 0;
        for (let i = 0; i < d.length; i += 4) if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] > 128) light++;
        reply({ light: light > 128 });
      } catch (e) { reply({ error: String(e) }); }
    })();
    return true;
  }
  if (m.type === 'report') {   // popup asks for a report about its own failure
    buildReport(m.ctx || {}).then(report => reply({ report }));
    return true;
  }
  if (m.type === 'pickdir') {
    native({ action: 'pick_folder' }).then(reply);
    return true;
  }
  if (m.type === 'localver') {
    native({ action: 'local_version' }).then(reply);
    return true;
  }
  if (m.type === 'update') {
    native({ action: m.apply ? 'update_apply' : 'update_check' }).then(reply);
    return true;
  }
  if (m.type === 'clear') {
    (async () => { await putJobs((await getJobs()).filter(j => j.state === 'run')); reply({}); })();
    return true;
  }
});

// After install / update / reload, open Pinterest tabs still run the old (dead) script:
// put the fresh one in so the pin button keeps working without a page refresh.
chrome.runtime.onInstalled.addListener(async () => {
  for (const cs of chrome.runtime.getManifest().content_scripts) {
    let tabs = [];
    try { tabs = await chrome.tabs.query({ url: cs.matches }); } catch (e) {}
    for (const t of tabs) chrome.scripting.executeScript({ target: { tabId: t.id }, files: cs.js }).catch(() => {});
  }
});
