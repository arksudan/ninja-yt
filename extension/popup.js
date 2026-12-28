// Ninja YT popup
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return localStorage[k] || d; } catch (e) { return d; } },
  set(k, v) { try { localStorage[k] = v; } catch (e) {} },
};
const HAS_CHROME = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
let cur = { url: null, title: '', info: null };

// ---------- page scan (runs inside the web page) ----------
function scanPage() {
  const map = new Map();
  const abs = u => { try { return new URL(u, location.href).href; } catch (e) { return null; } };
  const pats = [
    /youtube\.com\/(watch\?.*v=|shorts\/|live\/)[\w-]{11}/, /youtu\.be\/[\w-]{11}/,
    /instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/[\w-]+/, /facebook\.com\/.*(\/videos\/|watch\/?\?v=|\/reel\/|\/share\/[rv]\/)/,
    /fb\.watch\//, /tiktok\.com\/@[^/]+\/video\/\d+/, /vimeo\.com\/\d+/, /(twitter|x)\.com\/[^/]+\/status\/\d+/,
    /dailymotion\.com\/video\//, /twitch\.tv\/(videos\/\d+|[^/]+\/clip\/)/, /reddit\.com\/r\/[^/]+\/comments\//, /pinterest\.[a-z.]+\/pin\/[\w-]+/, /pin\.it\/\w+/,
    /\.(mp4|webm|m3u8|mov|mkv)(\?|$)/i,
  ];
  const ytId = u => { const m = u.match(/(?:[?&]v=|shorts\/|live\/|youtu\.be\/|embed\/)([\w-]{11})/); return m && m[1]; };
  const norm = u => {
    const id = /youtu\.?be/.test(u) && ytId(u);
    if (id) return 'https://www.youtube.com/watch?v=' + id;
    try { const x = new URL(u); x.hash = ''; return x.href; } catch (e) { return u; }
  };
  const add = (u, title, thumb, kind) => {
    if (!u || /^(blob|data|javascript):/.test(u)) return;
    u = norm(u);
    title = (title || '').trim().replace(/\s+/g, ' ').slice(0, 110);
    const id = ytId(u);
    thumb = thumb && /^https?:/.test(thumb) ? thumb : (id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : '');
    const e = map.get(u);
    if (e) { if (!e.title && title) e.title = title; if (!e.thumb && thumb) e.thumb = thumb; return; }
    map.set(u, { url: u, title, thumb, kind });
  };
  add(location.href, document.title, document.querySelector('meta[property="og:image"]')?.content, 'page');
  document.querySelectorAll('video').forEach(v => {
    const s = v.currentSrc || v.src || v.querySelector('source')?.src;
    if (s && /^https?:/.test(s)) add(abs(s), document.title, v.poster, 'file');
  });
  document.querySelectorAll('iframe[src]').forEach(f => {
    let s = abs(f.src); if (!s) return;
    s = s.replace(/player\.vimeo\.com\/video\//, 'vimeo.com/');
    if (pats.some(p => p.test(s))) add(s, f.title, '', 'embed');
  });
  document.querySelectorAll('a[href]').forEach(a => {
    const h = abs(a.getAttribute('href'));
    if (!h || !pats.some(p => p.test(h))) return;
    const img = a.querySelector('img');
    const t = a.getAttribute('aria-label') || a.title || a.innerText || img?.alt || '';
    add(h, t, img?.currentSrc || img?.src, 'link');
  });
  return [...map.values()].slice(0, 80);
}

// ---------- helpers ----------
const fmtDur = s => {
  if (!s) return '';
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function send(msg) {
  return new Promise(res => {
    if (!HAS_CHROME) return res({ ok: false, error: 'preview mode' });
    chrome.runtime.sendMessage(msg, r => res(r || { ok: false, error: chrome.runtime.lastError?.message || 'no reply' }));
  });
}

// ---------- failure report ----------
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy'); ta.remove(); return ok;
}
function copyBtn(el, getText) {
  el.onclick = async e => {
    e.stopPropagation();
    const t = typeof getText === 'function' ? await getText() : getText;
    const ok = await copyText(t || 'no report');
    const old = el.textContent; el.textContent = ok ? '✓ COPIED' : '✗ COPY FAILED';
    setTimeout(() => el.textContent = old, 1500);
  };
}
// show the red PROBLEM panel; report comes from the background (or is built on demand)
function showFail(msg, report, ctx) {
  $('fail').hidden = false;
  $('failMsg').textContent = msg;
  copyBtn($('failCopy'), async () => report || (await send({ type: 'report', ctx: { where: 'popup', ...ctx, result: { ok: false, error: msg } } })).report);
}

// ---------- targets list ----------
let targets = [];
function renderTargets() {
  $('tcount').textContent = targets.length;
  const box = $('targets');
  if (!targets.length) { box.innerHTML = '<div class="empty">NO VIDEOS DETECTED</div>'; return; }
  box.innerHTML = targets.map((t, i) => `
    <div class="t${t.url === cur.url ? ' sel' : ''}" data-i="${i}">
      <div class="tt" style="${t.thumb ? `background-image:url('${esc(t.thumb)}')` : ''}"></div>
      <div class="tx"><div class="tn" dir="auto">${esc(t.title || t.url)}</div>
      <div class="tk"><b>${t.kind === 'page' ? 'THIS PAGE' : t.kind.toUpperCase()}</b> · ${esc(host(t.url))}</div></div>
    </div>`).join('');
  box.querySelectorAll('.t').forEach(el => el.onclick = () => select(targets[+el.dataset.i]));
}

// ---------- preview ----------
function setThumb(src) {
  const box = $('thumbBox'), img = $('thumb');
  if (!src) { box.classList.remove('has'); img.removeAttribute('src'); return; }
  img.onload = () => box.classList.add('has');
  img.onerror = () => box.classList.remove('has');
  img.src = src;
}

function fillQuality(heights, labels) {
  const q = $('q'), want = store.get('q', 'best');
  q.innerHTML = '<option value="best">BEST</option>' + (heights || []).map(h => `<option value="${h}">${(labels && labels[h]) || h + 'p'}</option>`).join('');
  q.value = [...q.options].some(o => o.value === want) ? want : 'best';
}

function fillSubs(info) {
  const sl = $('sl'), subs = info?.subs || [], auto = info?.auto || [];
  if (!subs.length && !auto.length) { sl.innerHTML = '<option value="">— none found —</option>'; $('bSubs').disabled = true; return; }
  $('bSubs').disabled = false;
  const opt = (k, a) => `<option value="${a ? 'a' : 'm'}:${esc(k)}">${esc(k)}${a ? ' (auto)' : ''}</option>`;
  sl.innerHTML = (subs.length ? `<optgroup label="SUBTITLES">${subs.map(k => opt(k, 0)).join('')}</optgroup>` : '') +
                 (auto.length ? `<optgroup label="AUTO-GENERATED">${auto.map(k => opt(k, 1)).join('')}</optgroup>` : '');
  const pref = store.get('sl', '');
  const lang = info.lang || 'en';
  const pick = [pref, 'm:' + pref.slice(2), 'm:' + lang, 'm:en', 'a:' + lang + '-orig', 'a:' + lang, 'a:en']
    .find(v => v && [...sl.options].some(o => o.value === v));
  sl.value = pick || sl.options[0].value;
}

const THUMB_LABEL = $('bThumb').textContent;
async function select(t) {
  cur = { url: t.url, title: t.title, info: null, stream: null, engine: null };
  renderTargets();
  setThumb(t.thumb);
  $('title').textContent = t.title || t.url;
  $('meta').textContent = host(t.url);
  $('site').textContent = 'SCANNING';
  $('dur').textContent = '';
  $('loadbar').classList.add('on');
  fillQuality([]); fillSubs(null);
  $('bThumb').textContent = THUMB_LABEL;
  // Instagram posts: photo posts have no video for yt-dlp to read, so ask for the post's media first
  if (/instagram\.com\/(?:[^/?#]+\/)?(?:p|reels?|tv)\/[\w-]+/.test(t.url)) {
    const g = await send({ type: 'ig', url: t.url });
    if (cur.url !== t.url) return;
    const imgs = g && g.ok ? g.items.filter(x => x.kind === 'image') : [];
    if (imgs.length) {
      const vids = g.items.filter(x => x.kind === 'video');
      cur.ig = { imgs: imgs.length, vids: vids.map(x => x.id) };
      $('loadbar').classList.remove('on');
      cur.title = '@' + g.user + ' ' + g.code;
      setThumb(imgs[0].url);
      $('title').textContent = cur.title;
      $('site').textContent = 'INSTAGRAM';
      $('meta').textContent = imgs.length + ' IMAGES' + (vids.length ? ' · ' + vids.length + ' VIDEOS' : '');
      $('bThumb').textContent = '⬇ DOWNLOAD ' + (imgs.length > 1 ? 'ALL ' + imgs.length + ' IMAGES' : 'IMAGE');
      return;
    }
  }
  // aljazeera360: own downloader (no yt-dlp). Qualities come from the playlist the page's player loaded.
  if (/(^|\.)aljazeera360\.com$/i.test(host(t.url))) {
    const st = await sniffStream();
    if (cur.url !== t.url) return;
    $('loadbar').classList.remove('on');
    if (!st) { $('site').textContent = 'AJ360'; $('meta').textContent = 'Play the video for a second, then open Ninja YT again'; return; }
    const hs = [...new Set([...st.text.matchAll(/RESOLUTION=\d+x(\d+)/g)].map(m => +m[1]))].sort((a, b) => b - a);
    cur.stream = st; cur.engine = 'hls';
    $('site').textContent = 'AJ360 · NINJA HLS';
    $('meta').textContent = [host(t.url), hs[0] ? 'MAX ' + hs[0] + 'p' : ''].filter(Boolean).join(' · ');
    fillQuality(hs, Object.fromEntries(hs.map(h => [h, h + 'p'])));
    return;
  }
  let r = await send({ type: 'info', url: t.url });
  if (cur.url !== t.url) return;
  if (!r.ok && /unsupported url/i.test(r.error || '')) {
    // no yt-dlp extractor: take the HLS/DASH playlist the page's own player loaded
    const st = await sniffStream();
    if (st && cur.url === t.url) {
      $('site').textContent = 'PAGE STREAM';
      const r2 = await send({ type: 'info', url: t.url, stream: st });
      if (cur.url !== t.url) return;
      if (r2.ok) { cur.stream = st; r = r2; if (!r.title || /^[0-9a-f]{16}$/.test(r.title)) r.title = t.title; }
    }
  }
  $('loadbar').classList.remove('on');
  if (!r.ok) {
    $('site').textContent = 'NO MEDIA';
    $('meta').textContent = 'yt-dlp: ' + (r.error || 'unsupported');
    if (r.report) showFail('Could not read this page: ' + (r.error || 'unsupported'), r.report);
    return;
  }
  cur.info = r;
  cur.title = r.title || cur.title;
  if (r.thumb) setThumb(r.thumb);
  $('title').textContent = r.title || t.url;
  $('site').textContent = (r.site || host(t.url)).toUpperCase();
  $('meta').textContent = [r.uploader, host(t.url), r.heights?.[0] ? 'MAX ' + r.heights[0] + 'p' : ''].filter(Boolean).join(' · ');
  $('dur').textContent = fmtDur(r.duration);
  fillQuality(r.heights, r.qlabels);
  fillSubs(r);
}

// ---------- jobs ----------
async function job(label, msg, btn) {
  if (!cur.url) return;
  btn.classList.add('flash'); setTimeout(() => btn.classList.remove('flash'), 250);
  if (cur.ig && (msg.action === 'video' || msg.action === 'audio') && !msg.media_id) {   // mixed post: one job per video
    if (!cur.ig.vids.length) { $('meta').textContent = 'NO VIDEO IN THIS POST — USE THE IMAGE BUTTON'; return; }
    for (const id of cur.ig.vids) await job(label, { ...msg, media_id: id, name: cur.title }, btn);
    return;
  }
  const tr = readTrim();
  if (tr === false) return;   // invalid times: inputs are marked red
  if (tr) { msg = { ...msg, trim: tr }; label += ' ✂ ' + fmtT(tr[0]) + '–' + (tr[1] == null ? 'END' : fmtT(tr[1])); }
  const st = cur.stream ? { stream_url: cur.stream.url, stream_text: cur.stream.text, referer: cur.url, name: msg.name || cur.title, ...(cur.engine ? { engine: cur.engine } : {}) } : {};
  await send({ type: 'job', label, title: cur.title, msg: { url: cur.url, ...st, ...msg } });
}

// Read the video playlist (m3u8 / mpd) the page's player already loaded. Its link token may have
// expired already, so the text comes from the page's HTTP cache and is handed to the host.
async function sniffStream() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return null;
    const res = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: async () => {
      const us = [...new Set(performance.getEntriesByType('resource').map(e => e.name).filter(u => /\.(m3u8|mpd)(\?|$)/i.test(u)))];
      us.sort((a, b) => (/master|manifest|playlist/i.test(b) ? 1 : 0) - (/master|manifest|playlist/i.test(a) ? 1 : 0));
      let first = null;
      for (const u of us) {
        try {
          const r = await fetch(u, { cache: 'force-cache', credentials: 'include' });
          if (!r.ok) continue;
          const text = await r.text();
          if (/#EXT-X-STREAM-INF|<MPD/.test(text)) return { url: u, text };
          first = first || { url: u, text };
        } catch (e) {}
      }
      return first;
    } });
    return (res || []).map(x => x.result).find(Boolean) || null;
  } catch (e) { return null; }
}
$('bVideo').onclick = e => job('VIDEO ' + ($('q').value === 'best' ? 'BEST' : $('q').value + 'p') + ' ' + $('vf').value.toUpperCase(),
  { action: 'video', q: $('q').value, vf: $('vf').value }, e.currentTarget);
$('bAudio').onclick = e => job('AUDIO ' + $('af').value.toUpperCase(), { action: 'audio', af: $('af').value }, e.currentTarget);
$('bThumb').onclick = async e => {
  if (cur.ig) {
    const b = e.currentTarget; b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 250);
    await send({ type: 'igall', url: cur.url, title: cur.title });
    return;
  }
  const t = targets.find(x => x.url === cur.url);
  const pin = (cur.info?.thumb || t?.thumb || '');
  if (/i\.pinimg\.com\//.test(pin)) {   // Pinterest: grab the original image directly
    const btn = e.currentTarget; btn.classList.add('flash'); setTimeout(() => btn.classList.remove('flash'), 250);
    let r = await send({ type: 'dl', url: pin.replace(/(i\.pinimg\.com\/)[^/]+\//, '$1originals/'), name: cur.title });
    if (!r.ok) r = await send({ type: 'dl', url: pin.replace(/(i\.pinimg\.com\/)[^/]+\//, '$1736x/'), name: cur.title });
    return;
  }
  job('THUMBNAIL', { action: 'thumb' }, e.currentTarget);
};
$('bSubs').onclick = e => {
  const v = $('sl').value; if (!v) return;
  job('SUBS ' + v.slice(2), { action: 'subs', lang: v.slice(2), auto: v[0] === 'a' }, e.currentTarget);
};

function renderLog(jobs) {
  const log = $('log');
  if (!jobs || !jobs.length) { log.innerHTML = '<div class="empty">IDLE · files go to ~/Downloads</div>'; return; }
  const tag = { run: 'RUN', done: 'OK', err: 'ERR' };
  log.innerHTML = jobs.slice().reverse().map(j => `
    <div class="j ${j.state}"><span class="s">${tag[j.state]}</span>
    <div class="b">${esc(j.label)} · ${esc(j.title)}<small>${esc(j.state === 'run' ? 'downloading…' : j.text || '')}</small>${j.report ? `<a class="cp" data-id="${esc(j.id)}">⧉ COPY REPORT</a>` : ''}</div></div>`).join('');
  log.querySelectorAll('.cp').forEach(a => copyBtn(a, jobs.find(j => j.id === a.dataset.id)?.report));
}
$('clear').onclick = () => send({ type: 'clear' });

// ---------- prefs ----------
for (const id of ['q', 'vf', 'af', 'sl']) {
  const el = $(id);
  if (id !== 'q' && id !== 'sl') el.value = store.get(id, el.value);
  el.addEventListener('change', () => store.set(id, el.value));
}

// ---------- boot ----------
function fatal(msg) {
  const link = $('link'); link.className = 'link bad'; link.querySelector('span').textContent = 'ERROR';
  try { showFail(msg, null, { label: 'popup start' }); } catch (e) {}
  $('targets').innerHTML = `<div class="empty" style="color:#ff2b1c">${esc(msg)}</div>`;
  $('title').textContent = msg;
}
const vOlder = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false; };
async function checkUpdate(force) {
  const box = $('upd'), v = chrome.runtime.getManifest().version;
  $('ver').textContent = 'v' + v;
  // files on disk already newer than what Chrome runs (updated but never reloaded): reload now, no click needed
  const lv = await send({ type: 'localver' });
  if (lv && lv.ok && lv.local && vOlder(v, lv.local)) {
    $('ver').textContent = 'v' + v + ' → v' + lv.local + ' RELOADING…';
    setTimeout(() => chrome.runtime.reload(), 600);
    return;
  }
  const k = 'updCheck', now = Date.now();
  let c = (await chrome.storage.local.get(k))[k];
  if (force || !c || now - c.t > 3600e3) {
    const r = await send({ type: 'update', apply: false });
    c = { t: now, r }; await chrome.storage.local.set({ [k]: c });
  }
  const r = c.r;
  if (r && r.ok && r.behind > 0) {
    box.style.display = 'block';
    box.textContent = '▲ UPDATE' + (r.remote ? ' v' + r.remote : '');
    box.onclick = async () => {
      box.textContent = 'UPDATING…';
      const u = await send({ type: 'update', apply: true });
      if (u.ok) { await chrome.storage.local.remove(k); box.textContent = '✓ RELOADING'; setTimeout(() => chrome.runtime.reload(), 400); }
      else box.textContent = '✗ ' + (u.error || 'failed');
    };
  } else box.style.display = 'none';
}
async function boot() {
  if (!HAS_CHROME) return;
  checkUpdate(false).catch(() => {});
  // is the native host reachable at all? (the #1 install problem) — say so up front, with a report
  send({ type: 'ping' }).then(r => {
    if (r && r.ok) return;
    $('link').className = 'link bad'; $('link').querySelector('span').textContent = 'HOST ✗';
    showFail('Native host problem: ' + ((r && r.error) || 'no reply') + ' — downloads cannot work until this is fixed.', r && r.report,
      { label: 'connect to native host (popup open)', request: { action: 'ping' } });
  });
  $('updBtn').onclick = async () => {
    const b = $('updBtn'); if (b.dataset.busy) return; b.dataset.busy = 1;
    const done = t => { b.textContent = t; setTimeout(() => { b.textContent = '⟳ UPDATE'; delete b.dataset.busy; }, 2500); };
    b.textContent = 'CHECKING…';
    const u = await send({ type: 'update', apply: true });
    if (!u || !u.ok) return done('✗ ' + ((u && u.error) || 'failed').slice(0, 24));
    await chrome.storage.local.remove('updCheck');
    // files on disk may already be newer than what Chrome is running (updated earlier, never reloaded)
    const vt = v => String(v || '0').split('.').map(Number);
    const older = (a, b) => { const x = vt(a), y = vt(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
    const running = chrome.runtime.getManifest().version, onDisk = u.local || u.remote;
    if (u.updated || (onDisk && older(running, onDisk))) { b.textContent = '✓ RELOADING'; setTimeout(() => chrome.runtime.reload(), 400); }
    else done('✓ LATEST v' + running);
  };
  $('ver').onclick = () => { $('ver').textContent = 'checking…'; checkUpdate(true).catch(() => {}); };
  const v = chrome.runtime.getManifest().version;
  if (!chrome.storage || !chrome.scripting) {
    return fatal('⟳ RELOAD NEEDED — open chrome://extensions and press the reload button on Ninja YT (running old v' + v + ' permissions)');
  }
  chrome.storage.session.get('jobs').then(r => renderLog(r.jobs));
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.jobs) renderLog(c.jobs.newValue); });
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scanPage });
    targets = res.result || [];
  } catch (e) {
    targets = [];
  }
  if (!targets.length && /^https?:/.test(tab.url)) targets = [{ url: tab.url, title: tab.title, thumb: '', kind: 'page' }];
  const link = $('link');
  if (!targets.length) {
    link.className = 'link bad'; link.querySelector('span').textContent = 'NO PAGE';
    renderTargets(); return;
  }
  if (!link.classList.contains('bad')) { link.className = 'link on'; link.querySelector('span').textContent = 'LINKED'; }
  // put real video candidates first if the page itself is not a video page
  renderTargets();
  select(targets[0]);
}
boot().catch(e => fatal('ERROR: ' + (e && e.message || e)));


// ---------- save folder (default ~/Downloads; host opens the OS folder picker) ----------
async function showOut() {
  const { outDir } = await chrome.storage.local.get('outDir');
  $('outPath').textContent = outDir || '~/Downloads';
  $('outPath').title = outDir || 'Downloads';
  $('outReset').hidden = !outDir;
}
$('outPick').onclick = async () => {
  const b = $('outPick'); if (b.dataset.busy) return; b.dataset.busy = 1; b.textContent = '…';
  const r = await send({ type: 'pickdir' });
  delete b.dataset.busy; b.textContent = '📁 CHANGE';
  if (r && r.ok && r.path) { await chrome.storage.local.set({ outDir: r.path }); showOut(); }
  else if (r && !r.ok && r.error) $('outPath').textContent = '✗ ' + r.error;
};
$('outReset').onclick = async () => { await chrome.storage.local.remove('outDir'); showOut(); };
showOut();


// ---------- trim: download only [start, end] ----------
const parseT = v => {   // "1:02:15", "1:30", "90", "90.5" -> seconds; '' -> null; bad -> NaN
  v = String(v || '').trim().replace(',', '.');
  if (!v) return null;
  if (!/^\d+(\.\d+)?$|^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(v)) return NaN;
  return v.split(':').reduce((a, x) => a * 60 + parseFloat(x), 0);
};
const fmtT = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function readTrim() {
  const a = parseT($('tStart').value), b = parseT($('tEnd').value);
  const dur = cur.info?.duration;
  const badA = Number.isNaN(a) || (a != null && dur && a >= dur);
  const badB = Number.isNaN(b) || (b != null && (b <= (a || 0)));
  $('tStart').classList.toggle('bad', !!badA); $('tEnd').classList.toggle('bad', !!badB);
  if (badA || badB) return false;
  if (a == null && b == null) return null;
  return [a || 0, b == null || (dur && b >= dur) ? null : b];
}
for (const id of ['tStart', 'tEnd']) $(id).oninput = () => { $('tClear').hidden = !$('tStart').value && !$('tEnd').value; $(id).classList.remove('bad'); };
$('tClear').onclick = () => { $('tStart').value = $('tEnd').value = ''; $('tClear').hidden = true; readTrim(); };
