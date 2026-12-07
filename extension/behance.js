// Ninja YT — Behance: a download button on every image / GIF / video of a project (shown on hover,
// bottom-right corner, like the Pinterest one) plus a "download all media" button at the top of the project.
(() => {
  const GEN = Symbol('ninja-be');
  window.__ninjaBeGen = GEN;
  const alive = () => window.__ninjaBeGen === GEN;
  document.querySelectorAll('#ninja-yt-be').forEach(n => n.remove());

  const CDN = 'https://mir-s3-cdn-cf.behance.net/project_modules/';
  // size folders on Behance's CDN, biggest first ("source" = the file the artist uploaded)
  const SIZES = [['source', 'ORIGINAL'], ['fs', 'FS'], ['1400', '1400'], ['max_1200', '1200'], ['disp', '600']];
  const BTN = 36, GAP = 8, INSET = 12;
  const KUNAI = '<svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true"><circle cx="18" cy="18" r="16.5" fill="#03060b" stroke="#22e6ff" stroke-width="1.3"/><circle cx="18" cy="18" r="13.6" fill="none" stroke="#22e6ff" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="2.2 2.6"/><circle cx="18" cy="8.6" r="2.6" fill="none" stroke="#22e6ff" stroke-width="1.5"/><rect x="17.1" y="11" width="1.8" height="3.6" fill="#22e6ff"/><path d="M18 14.2 L12.8 21.6 L18 30.2 Z" fill="#22e6ff"/><path d="M18 14.2 L23.2 21.6 L18 30.2 Z" fill="#0b9fb3"/></svg>';
  const KUNAI_RED = KUNAI.replace(/#22e6ff/g, '#ff2b1c').replace(/#0b9fb3/g, '#b3170c');

  const CSS = `
    :host{all:initial;direction:ltr}
    .b{position:fixed;z-index:2147483646;pointer-events:auto;width:${BTN}px;height:${BTN}px;border-radius:50%;cursor:pointer;display:none;
      filter:drop-shadow(0 0 6px #22e6ff88) drop-shadow(0 2px 6px #000a);transition:transform .12s}
    .b.on{display:block}
    .b.red{filter:drop-shadow(0 0 6px #ff2b1c88) drop-shadow(0 2px 6px #000a)}
    .b:hover{transform:scale(1.1)}
    .b svg{display:block}
    .m{position:fixed;z-index:2147483647;pointer-events:auto;width:228px;padding:8px;display:none;flex-direction:column;gap:6px;
      background:#03060bf2;border:1px solid #1d4a5c;font:11px "SF Mono",Menlo,monospace;color:#cfe9f2;text-align:left;
      clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px));box-shadow:0 10px 30px #000a}
    .m.on{display:flex}
    .h{font-size:9px;letter-spacing:.22em;color:#22e6ff;margin-top:2px}
    .r{display:flex;flex-wrap:wrap;gap:4px}
    .o{flex:1 0 auto;padding:6px 7px;text-align:center;cursor:pointer;background:#0a2230;border:1px solid #0b7d8f;color:#22e6ff;font-weight:700;letter-spacing:.08em}
    .o:hover{background:#0f3446;color:#fff}
    .o.v{background:#5a0c06;border-color:#ff2b1c;color:#fff}
    .o.v:hover{background:#8a140a}
    .s{font-size:9.5px;color:#5d7f8e;letter-spacing:.06em;min-height:12px;word-break:break-word}
    .s.ok{color:#3dffa8}.s.err{color:#ff2b1c}
    .cp{padding:6px 7px;text-align:center;cursor:pointer;background:#ff2b1c;color:#000;font-weight:700;letter-spacing:.1em}
    .cp:hover{background:#fff}
    .cpt{font-size:9px;color:#5d7f8e}
    .all{position:fixed;z-index:2147483645;pointer-events:auto;top:76px;right:20px;display:none;align-items:center;gap:8px;
      padding:8px 12px;cursor:pointer;background:#03060bf2;border:1px solid #0b7d8f;color:#22e6ff;
      font:700 11px "SF Mono",Menlo,monospace;letter-spacing:.14em;box-shadow:0 0 14px #22e6ff44,0 6px 20px #000a;
      clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
    .all.on{display:flex}
    .all:hover{background:#0f3446;color:#fff}
    .all i{width:18px;height:18px;display:block}
    .all.busy{cursor:default;color:#cfe9f2}
    .all .bar{width:80px;height:4px;background:#081420;border:1px solid #1d4a5c;position:relative;overflow:hidden;display:none}
    .all.busy .bar{display:block}
    .all .bar b{position:absolute;left:0;top:0;bottom:0;background:#22e6ff;box-shadow:0 0 6px #22e6ff;width:0}`;

  const send = m => new Promise(res => {
    try { chrome.runtime.sendMessage(m, r => res(r || { ok: false, error: chrome.runtime.lastError?.message })); }
    catch (e) { res({ ok: false, error: 'extension reloaded — refresh the page' }); }
  });
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  const title = () => (document.querySelector('h1')?.textContent || document.title.replace(/\s*::.*$/, '') || 'behance').trim();

  // ---- UI in the browser's top layer (Dark Reader & page filters cannot recolor it) ----
  const host = document.createElement('div');
  host.id = 'ninja-yt-be';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download">${KUNAI}</div><div class="m"></div>
    <div class="all" title="Ninja YT — download every image, GIF and video of this project"><i>${KUNAI}</i><span>⬇ ALL MEDIA</span><div class="bar"><b></b></div></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m'), all = root.querySelector('.all');
  const TOP = typeof host.showPopover === 'function';
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;color-scheme:normal';
  if (TOP) host.setAttribute('popover', 'manual');
  const mount = () => {
    if (!alive()) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (TOP && !host.matches(':popover-open')) { try { host.showPopover(); } catch (e) {} }
    all.classList.toggle('on', /\/gallery\/\d+/.test(location.pathname) && !!document.querySelector('.project-module'));
  };
  mount();
  setInterval(mount, 1500);

  // ---- what is under the mouse ----
  // file name on the CDN: .../project_modules/<size>/<file>
  const fileOf = s => { const m = String(s || '').match(/project_modules\/[^/]+\/([^\s,?"']+)/); return m && m[1]; };
  function imageFile(img) {
    const urls = [img.currentSrc, img.src, img.getAttribute('data-src'), img.srcset];
    const pic = img.closest('picture');
    if (pic) pic.querySelectorAll('source').forEach(s => urls.push(s.srcset));
    for (const u of urls) { const f = fileOf(u); if (f) return f; }
    return null;
  }
  // a media target = { el, kind: 'image'|'video', file?, url? }
  function targetFrom(el) {
    if (!el || !el.closest || !el.closest('.project-module, [class*="Project-projectModuleContainer"], #project-modules')) return null;
    const mod = el.closest('.project-module') || el;
    const v = el.closest('video') || (el.tagName === 'IMG' ? null : mod.querySelector('video'));
    if (v) return { el: v, kind: 'video', url: videoUrl(v) };
    const img = el.tagName === 'IMG' ? el : (el.closest('picture') || el).querySelector?.('img');
    if (img) { const file = imageFile(img); if (file) return { el: img, kind: 'image', file }; }
    const f = el.tagName === 'IFRAME' ? el : mod.querySelector('iframe');
    const fu = f && embedUrl(f.src || f.getAttribute('data-src'));
    if (fu) return { el: f, kind: 'video', url: fu };
    return null;
  }
  function videoUrl(v) {
    const s = v.currentSrc || v.src || v.querySelector('source')?.src || '';
    return /^https?:/.test(s) ? s : location.href;   // blob: (streamed) → let yt-dlp read the page
  }
  // YouTube / Vimeo embeds -> URL yt-dlp likes (Vimeo needs this page as referer)
  function embedUrl(src) {
    let m = String(src || '').match(/^https?:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/);
    if (m) return 'https://www.youtube.com/watch?v=' + m[1];
    m = String(src || '').match(/^https?:\/\/player\.vimeo\.com\/video\/(\d+)(?:[^#]*?[?&]h=([0-9a-f]+))?/);
    if (m) return 'https://player.vimeo.com/video/' + m[1] + (m[2] ? '?h=' + m[2] : '');
    return /^https?:/.test(src || '') && !/script\.google\.com/.test(src) ? src : null;
  }
  // iframes swallow mouse events: track them with a hit test on the module under the pointer
  const modAt = (x, y) => document.elementsFromPoint(x, y).find(n => n.tagName === 'IFRAME' && n.closest('.project-module'));

  let cur = null, menuT = null, hideT = 0, status = null;
  const say = (t, cls = '') => { if (status) { status.textContent = t; status.className = 's ' + cls; menu.querySelectorAll('.cp, .cpt').forEach(n => n.remove()); } };
  // copy-to-clipboard inside the closed shadow root (works on a click = user gesture)
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    const ta = document.createElement('textarea'); ta.value = t; root.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  }
  const fallbackReport = (r, what) => `===== NINJA YT FAILURE REPORT =====\nwhere: ${location.href}\nwhat: ${what}\nERROR: ${(r && r.error) || 'no reply from the extension'}\n(the extension did not answer — it may have been reloaded; refresh the page)\nuser agent: ${navigator.userAgent}`;
  // red error line + "COPY REPORT" button with the full report the background built
  function sayErr(r, what) {
    say('✗ ' + ((r && r.error) || 'failed'), 'err');
    menu.querySelectorAll('.cp, .cpt').forEach(n => n.remove());
    const report = (r && r.report) || fallbackReport(r, what);
    const b = document.createElement('div'); b.className = 'cp'; b.textContent = '⧉ COPY REPORT';
    const t = document.createElement('div'); t.className = 'cpt'; t.textContent = 'paste it to the AI with HANDOFF.md';
    b.onclick = async e => { stop(e); const ok = await copyText(report); b.textContent = ok ? '✓ COPIED' : '✗ COPY FAILED'; setTimeout(() => b.textContent = '⧉ COPY REPORT', 1500); };
    status.after(b, t); placeMenu();
  }


  function place() {
    if (!cur || !cur.el.isConnected) return hide(true);
    const r = cur.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width < 60 || r.height < 60) return hide(true);
    // bottom-right corner of the media, kept inside the visible part of it
    const bottom = Math.min(r.bottom, innerHeight);
    btn.style.left = Math.round(r.right - INSET - BTN) + 'px';
    btn.style.top = Math.round(Math.max(r.top + INSET, bottom - INSET - BTN - (cur.kind === 'video' ? 44 : 0))) + 'px';
    btn.classList.add('on');
    const t = cur;
    tone(t, light => { if (t !== cur) return; const red = !light; if (btn.classList.contains('red') !== red) { btn.classList.toggle('red', red); btn.innerHTML = red ? KUNAI_RED : KUNAI; } });
    if (menu.classList.contains('on')) placeMenu();
  }
  function placeMenu() {
    const b = btn.getBoundingClientRect(), w = 228, h = menu.offsetHeight || 150;
    const left = Math.min(innerWidth - w - 8, Math.max(8, b.right - w));
    let top = b.top - GAP - h;
    if (top < 8) top = b.bottom + GAP;
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
  }
  function hide(force) {
    if (!force && menu.classList.contains('on')) return;
    btn.classList.remove('on'); menu.classList.remove('on'); cur = null;
  }

  // Icon colour: light picture → cyan, dark → red (videos: their poster = first frame).
  const lum = new Map();
  function tone(t, cb) {
    const src = t.kind === 'image' ? CDN + 'disp/' + t.file : (t.el.poster || '');
    if (!src) return cb(true);
    if (lum.has(src)) return cb(lum.get(src));
    send({ type: 'tone', url: src }).then(r => { const v = r && typeof r.light === 'boolean' ? r.light : true; lum.set(src, v); cb(v); });
  }

  function over(e) {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(host)) { clearTimeout(hideT); return; }
    const t = targetFrom(e.target);
    if (t) {
      clearTimeout(hideT); mount();
      if (!cur || t.el !== cur.el) { if (menu.classList.contains('on') && (!menuT || t.el !== menuT.el)) menu.classList.remove('on'); cur = t; }
      place();
    } else if (cur) { clearTimeout(hideT); hideT = setTimeout(() => hide(false), 250); }
  }
  const onOver = e => { if (alive()) try { over(e); } catch (err) { console.warn('[Ninja YT]', err); } };
  document.addEventListener('mouseover', onOver, true);
  document.addEventListener('pointermove', e => {
    if (!alive()) return;
    const f = modAt(e.clientX, e.clientY);
    if (f) onOver({ target: f, composedPath: () => [] });
  }, true);
  addEventListener('scroll', () => { if (cur) place(); }, { passive: true, capture: true });

  // ---- menu ----
  btn.addEventListener('click', e => {
    stop(e);
    if (!cur) return;
    if (menu.classList.contains('on') && menuT === cur) { menu.classList.remove('on'); return; }
    menuT = cur; build(cur); menu.classList.add('on'); placeMenu();
  });
  document.addEventListener('click', e => { if (!(e.composedPath ? e.composedPath() : []).includes(host)) menu.classList.remove('on'); }, true);

  // Try sizes from the chosen one downwards: some uploads have no "source" copy.
  async function dlImage(file, from, name, folder) {
    const i = Math.max(0, SIZES.findIndex(s => s[0] === from));
    let r;
    for (const [s] of SIZES.slice(i)) {
      r = await send({ type: 'dl', url: CDN + s + '/' + file, name, folder });
      if (r && r.ok) return r;
    }
    return r || { ok: false, error: 'no reply' };
  }

  function build(t) {
    const gif = t.kind === 'image' && /\.gif$/i.test(t.file);
    if (t.kind === 'image') {
      menu.innerHTML = `<div class="h">▸ ${gif ? 'GIF' : 'IMAGE'}</div><div class="r">${SIZES.map(([s, l]) => `<div class="o" data-s="${s}">${l}</div>`).join('')}</div><div class="s"></div>`;
      status = menu.querySelector('.s');
      menu.querySelectorAll('[data-s]').forEach(o => o.onclick = async e => {
        stop(e); say('downloading ' + o.textContent + '…');
        const r = await dlImage(t.file, o.dataset.s, title());
        if (menuT !== t) return;
        r.ok ? say('✓ saved to Downloads/Ninja YT', 'ok') : sayErr(r, 'Behance image ' + o.textContent + ' ' + t.file);
      });
    } else {
      menu.innerHTML = `<div class="h">▸ VIDEO</div><div class="r">${[['best', 'BEST'], ['1080', '1080'], ['720', '720'], ['480', '480']].map(([q, l]) => `<div class="o v" data-q="${q}">${l}</div>`).join('')}</div><div class="s"></div>`;
      status = menu.querySelector('.s');
      say(t.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60));
      menu.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
        stop(e); say('downloading video ' + o.textContent + '…');
        const r = await send({ type: 'job', wait: true, label: 'BEHANCE VIDEO ' + o.textContent, title: title(),
          msg: { action: 'video', url: t.url, referer: location.href, q: o.dataset.q, vf: 'mp4', name: title() } });
        if (menuT !== t) return;
        r && r.ok ? say('✓ saved: ' + (r.files || []).join(', '), 'ok') : sayErr(r, 'Behance video ' + t.url);
      });
    }
  }

  // ---- download every image / GIF / video of the project ----
  function collect() {
    const files = new Set(), videos = new Set();
    document.querySelectorAll('.project-module img, .project-module source, #project-modules img').forEach(n => {
      for (const u of [n.currentSrc, n.src, n.getAttribute('data-src'), n.srcset]) { const f = fileOf(u); if (f) { files.add(f); break; } }
    });
    document.querySelectorAll('.project-module video').forEach(v => videos.add(videoUrl(v)));
    document.querySelectorAll('.project-module iframe').forEach(f => { const u = embedUrl(f.src || f.getAttribute('data-src')); if (u) videos.add(u); });
    return { files: [...files], videos: [...videos] };
  }
  let busy = false, allReport = '';
  all.addEventListener('click', async e => {
    stop(e);
    if (busy) return;
    if (allReport) {   // second click after a run with failures: copy the reports
      const ok = await copyText(allReport); allReport = '';
      const label = all.querySelector('span'); label.textContent = ok ? '✓ REPORT COPIED' : '✗ COPY FAILED';
      setTimeout(() => { label.textContent = '⬇ ALL MEDIA'; }, 2500);
      return;
    }
    // lazy images: scroll the whole project once so every module loads its picture
    busy = true; all.classList.add('busy');
    const label = all.querySelector('span'), bar = all.querySelector('.bar b');
    label.textContent = 'LOADING…';
    const y = scrollY;
    for (let p = 0; p < document.body.scrollHeight; p += innerHeight * 0.9) { scrollTo(0, p); await new Promise(r => setTimeout(r, 120)); }
    scrollTo(0, y);
    const { files, videos } = collect();
    const folder = title(), total = files.length + videos.length;
    let done = 0, bad = 0; const fails = [];
    const tick = () => { label.textContent = `${done}/${total}`; bar.style.width = (total ? done / total * 100 : 100) + '%'; };
    tick();
    // images 3 at a time
    const q = files.slice();
    await Promise.all([0, 1, 2].map(async () => {
      while (q.length) {
        const f = q.shift(), n = String(files.indexOf(f) + 1).padStart(3, '0');
        const r = await dlImage(f, 'source', n + ' ' + folder, folder);
        if (!r.ok) { bad++; fails.push((r.report || fallbackReport(r, 'image ' + f))); } done++; tick();
      }
    }));
    for (const u of videos) {   // videos one by one through yt-dlp
      const r = await send({ type: 'job', wait: true, label: 'BEHANCE VIDEO', title: folder, msg: { action: 'video', url: u, referer: location.href, q: 'best', vf: 'mp4', name: folder } });
      if (!r || !r.ok) { bad++; fails.push((r && r.report) || fallbackReport(r, 'video ' + u)); } done++; tick();
    }
    label.textContent = bad ? `✓ ${total - bad}  ✗ ${bad}` : `✓ ${total} SAVED`;
    if (bad) {   // keep the result and let a click copy every failure report
      allReport = `${bad} of ${total} items failed on ${location.href}\n\n` + fails.join('\n\n');
      label.textContent += '  ⧉ COPY REPORT';
      all.classList.remove('busy'); bar.style.width = '0'; busy = false;
      return;
    }
    setTimeout(() => { label.textContent = '⬇ ALL MEDIA'; all.classList.remove('busy'); bar.style.width = '0'; busy = false; }, 4000);
  });
})();
