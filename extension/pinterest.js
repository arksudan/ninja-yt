// Ninja YT — download button on every Pinterest pin (images in several sizes, videos in several qualities).
// One floating button follows the pin under the mouse, so Pinterest re-rendering its cards cannot remove it.
(() => {
  // Newest copy wins: after an extension update the old script may still be alive in this tab.
  const GEN = Symbol('ninja');
  window.__ninjaPinGen = GEN;
  const alive = () => window.__ninjaPinGen === GEN;
  document.querySelectorAll('#ninja-yt-pin, .ninja-yt-host').forEach(n => n.remove());

  const SIZES = [['originals', 'ORIGINAL'], ['736x', '736'], ['474x', '474'], ['236x', '236']];
  const BTN = 36, GAP = 8;
  // HUD-style kunai (same turquoise as the menu)
  const KUNAI = '<svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true"><circle cx="18" cy="18" r="16.5" fill="#03060b" stroke="#22e6ff" stroke-width="1.3"/><circle cx="18" cy="18" r="13.6" fill="none" stroke="#22e6ff" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="2.2 2.6"/><circle cx="18" cy="8.6" r="2.6" fill="none" stroke="#22e6ff" stroke-width="1.5"/><rect x="17.1" y="11" width="1.8" height="3.6" fill="#22e6ff"/><path d="M18 14.2 L12.8 21.6 L18 30.2 Z" fill="#22e6ff"/><path d="M18 14.2 L23.2 21.6 L18 30.2 Z" fill="#0b9fb3"/></svg>';
  const KUNAI_RED = KUNAI.replace(/#22e6ff/g, '#ff2b1c').replace(/#0b9fb3/g, '#b3170c');
  // Pick icon by the whole picture's tone: mostly light pixels → cyan, mostly dark → red.
  // Videos use their poster (= first frame); the 16x16 downscale acts as a blur.
  const lum = new Map();
  function tone(c, cb) {
    const v = c.querySelector('video');
    const img = c.querySelector('img[src*="i.pinimg.com"]');
    const src = (v && v.poster) || (img && (img.currentSrc || img.src));
    if (!src) return cb(false);
    if (lum.has(src)) return cb(lum.get(src));
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const N = 16, cv = document.createElement('canvas'); cv.width = cv.height = N;
        const x = cv.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, N, N);
        const d = x.getImageData(0, 0, N, N).data; let light = 0;
        for (let i = 0; i < d.length; i += 4) if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] > 128) light++;
        const r = light > (N * N) / 2; lum.set(src, r); cb(r);
      } catch (e) { cb(false); }
    };
    im.onerror = () => cb(false);
    im.src = src;
  }
  const CSS = `
    :host{all:initial;direction:ltr}
    .b{position:fixed;z-index:2147483646;pointer-events:auto;width:${BTN}px;height:${BTN}px;border-radius:50%;cursor:pointer;display:none;
      filter:drop-shadow(0 0 6px #22e6ff88) drop-shadow(0 2px 6px #000a);transition:transform .12s,box-shadow .12s}
    .b.on{display:block}
    .b.red{filter:drop-shadow(0 0 6px #ff2b1c88) drop-shadow(0 2px 6px #000a)}
    .b.red:hover{filter:drop-shadow(0 0 10px #ff2b1cdd) drop-shadow(0 2px 6px #000a)}
    .b:hover{transform:scale(1.1);filter:drop-shadow(0 0 10px #22e6ffdd) drop-shadow(0 2px 6px #000a)}
    .b svg{display:block}
    .m{position:fixed;z-index:2147483647;pointer-events:auto;width:212px;padding:8px;display:none;flex-direction:column;gap:6px;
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
    .cpt{font-size:9px;color:#5d7f8e}`;

  const send = m => new Promise(res => {
    try { chrome.runtime.sendMessage(m, r => res(r || { ok: false, error: chrome.runtime.lastError?.message })); }
    catch (e) { res({ ok: false, error: 'extension reloaded — refresh the page' }); }
  });

  // i.pinimg.com/236x/aa/bb/cc/hash.jpg  ->  i.pinimg.com/<size>/aa/bb/cc/hash.jpg
  const sized = (src, size) => src.replace(/(i\.pinimg\.com\/)[^/]+\//, `$1${size}/`);
  const bestSrc = img => {
    const ss = (img.srcset || '').split(',').map(s => s.trim().split(' ')[0]).filter(Boolean);
    return ss[ss.length - 1] || img.currentSrc || img.src;
  };

  // ---- UI (one shadow root for the whole page) ----
  const host = document.createElement('div');
  host.id = 'ninja-yt-pin';
  // closed shadow root: dark-mode extensions (Dark Reader…) cannot recolor the button
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download">${KUNAI}</div><div class="m"></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m');
  // Show it in the browser's top layer: page-wide filters (Dark Reader "Filter" mode inverts
  // the whole page) do not reach the top layer, so the colours stay turquoise.
  const TOP = typeof host.showPopover === 'function';
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;color-scheme:normal';
  if (TOP) host.setAttribute('popover', 'manual');
  const mount = () => {
    if (!alive()) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (TOP && !host.matches(':popover-open')) { try { host.showPopover(); } catch (e) {} }
    if (!TOP) {   // old browsers: undo a page-wide invert filter on our button
      const f = getComputedStyle(document.documentElement).filter;
      host.style.filter = /invert/.test(f) ? f : '';
    }
  };
  mount();

  let card = null, menuCard = null, hideT = 0, status = null;
  const say = (t, cls = '') => {
    if (!status) return;
    status.textContent = t; status.className = 's ' + cls;
    menu.querySelectorAll('.cp, .cpt').forEach(n => n.remove());
  };
  // copy-to-clipboard inside the closed shadow root (works on a click = user gesture)
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    const ta = document.createElement('textarea'); ta.value = t; root.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  }
  // error + "COPY REPORT" button with the full report built by the background
  const sayErr = (r, fallback) => {
    say('✗ ' + ((r && r.error) || fallback), 'err');
    const report = (r && r.report) || `===== NINJA YT FAILURE REPORT =====\nwhere: ${location.href}\nERROR: ${(r && r.error) || fallback}\n(the extension did not answer — it may have been reloaded; refresh the page)\nuser agent: ${navigator.userAgent}`;
    const b = document.createElement('div'); b.className = 'cp'; b.textContent = '⧉ COPY REPORT';
    const t = document.createElement('div'); t.className = 'cpt'; t.textContent = 'paste it to the AI with HANDOFF.md';
    b.onclick = async e => { stop(e); const ok = await copyText(report); b.textContent = ok ? '✓ COPIED' : '✗ COPY FAILED'; setTimeout(() => b.textContent = '⧉ COPY REPORT', 1500); };
    status.after(b, t); placeMenu();
  };

  // A pin = a grid card, or the big media on an opened pin page.
  function pinFrom(el) {
    if (!el || el === host || !el.closest) return null;
    const g = el.closest('[data-grid-item]') || el.closest('[data-test-id="pinWrapper"]') || el.closest('[data-test-id="pin"]');
    if (g) return g;
    // fallback: nearest block that holds exactly one pin link and its picture
    for (let n = el, i = 0; n && n !== document.body && i < 12; n = n.parentElement, i++) {
      const links = new Set([...n.querySelectorAll('a[href*="/pin/"]')].map(a => a.getAttribute('href')));
      if (links.size > 1) break;
      if (links.size === 1 && n.querySelector('img[src*="i.pinimg.com"], video')) {
        const r = n.getBoundingClientRect();
        if (r.width < 700 && r.height < 1600) return n;
      }
    }
    const media = el.closest('[data-test-id*="closeup"]') || el.closest('[data-test-id="pin-closeup-image"]');
    if (media && media.querySelector('img[src*="i.pinimg.com"], video')) return media;
    return null;
  }

  // Area of the pin's picture (cards also hold the title row underneath).
  function mediaRect(c) {
    const a = c.querySelector('a[href*="/pin/"]') || c.querySelector('img[src*="i.pinimg.com"], video') || c;
    const r = a.getBoundingClientRect();
    return r.width > 40 && r.height > 40 ? r : c.getBoundingClientRect();
  }

  // Sit right above Pinterest's "visit site" button, bottom-right corner of the picture.
  function place() {
    if (!card || !card.isConnected) return hide(true);
    const m = mediaRect(card);
    if (m.bottom < 0 || m.top > innerHeight) return hide(true);
    const visit = card.querySelector('[data-test-id="pinrep-source-link"], [data-test-id*="source-link"]');
    const v = visit && visit.getBoundingClientRect();
    let right, top;
    if (v && v.width) { right = v.right; top = v.top - GAP - BTN; }
    else { right = m.right - 12; top = m.bottom - 12 - 36 - GAP - BTN; }
    btn.style.left = Math.round(right - BTN) + 'px';
    btn.style.top = Math.round(Math.max(m.top + 8, top)) + 'px';
    btn.classList.add('on');
    const cc = card;
    tone(cc, light => {
      if (cc !== card) return;
      const red = !light;
      if (btn.classList.contains('red') !== red) { btn.classList.toggle('red', red); btn.innerHTML = red ? KUNAI_RED : KUNAI; }
    });
    if (menu.classList.contains('on')) placeMenu();
  }

  function placeMenu() {
    const b = btn.getBoundingClientRect(), w = 212, h = menu.offsetHeight || 150;
    const left = Math.min(innerWidth - w - 8, Math.max(8, b.right - w));
    let top = b.top - GAP - h;
    if (top < 8) top = b.bottom + GAP;
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
  }

  function hide(force) {
    if (!force && menu.classList.contains('on')) return;
    btn.classList.remove('on'); menu.classList.remove('on'); card = null;
  }

  const onOver = e => { if (!alive()) return; try { over(e); } catch (err) { console.warn('[Ninja YT]', err); } };
  document.addEventListener('mouseover', onOver, true);
  document.addEventListener('pointerover', onOver, true);
  setInterval(mount, 1500);   // Pinterest sometimes rebuilds the page; put the button back

  function over(e) {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(host)) { clearTimeout(hideT); return; }
    const c = pinFrom(e.target);
    if (c) {
      clearTimeout(hideT);
      mount();
      if (c !== card) { if (menu.classList.contains('on') && c !== menuCard) menu.classList.remove('on'); card = c; }
      place();
      setTimeout(place, 150); // Pinterest draws its hover buttons a moment later
    } else if (card) {
      clearTimeout(hideT);
      hideT = setTimeout(() => hide(false), 250);
    }
  }
  addEventListener('scroll', () => { if (card) place(); }, { passive: true, capture: true });
  addEventListener('resize', () => { if (card) place(); });

  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  ['click', 'mousedown', 'pointerdown', 'mouseup'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  btn.addEventListener('click', e => {
    stop(e);
    if (menu.classList.contains('on') && menuCard === card) { menu.classList.remove('on'); return; }
    if (!card) return;
    menuCard = card;
    try { build(card); } catch (err) {
      console.warn('[Ninja YT]', err);
      menu.innerHTML = '<div class="s err">✗ ' + String(err && err.message || err).replace(/[<>&]/g, '') + '</div>';
    }
    menu.classList.add('on'); placeMenu();
  });
  document.addEventListener('click', e => {
    if (!e.composedPath().includes(host)) menu.classList.remove('on');
  });

  // ..._360w.m3u8 / ..._audio.m3u8 are single tracks; the master playlist (all video
  // qualities + the audio) is the same name without the suffix
  const master = u => u.replace(/\/([0-9a-f]{16,})_[^/]*\.m3u8(\?.*)?$/, '/$1.m3u8');
  // The pin's id: from the card's own /pin/<id>/ link; a block without one on an opened pin page
  // is that page's big pin (related pins below it always carry their own link).
  function pinId(c) {
    const a = c.querySelector('a[href*="/pin/"]') || c.closest('a[href*="/pin/"]');
    const CM = '[data-test-id="closeup-media-container"], [data-test-id="closeup-visual-container"], [data-test-id*="closeup-video"], [data-test-id="pin-closeup-image"]';
    const closeup = c.closest(CM) || c.querySelector(CM);
    const m = (a && a.getAttribute('href') || '').match(/\/pin\/(\d+)/) || (!a && closeup && location.pathname.match(/\/pin\/(\d+)/));
    return m ? m[1] : null;
  }

  // Ask Pinterest itself (same site, user's own session) which video belongs to this pin.
  // The card's cover image has a different id than the video, and the page plays many videos,
  // so this is the only exact source. Prefer the HLS master (all qualities); else the mp4.
  const apiCache = new Map();
  async function pinData(id) {
    if (apiCache.has(id)) return apiCache.get(id);
    const p = (async () => {
      const data = JSON.stringify({ options: { id, field_set_key: 'detailed' }, context: {} });
      const r = await fetch('/resource/PinResource/get/?data=' + encodeURIComponent(data),
        { credentials: 'include', headers: { Accept: 'application/json', 'X-Pinterest-PWS-Handler': 'www/pin/[id].js' } });
      if (!r.ok) throw new Error('Pinterest API HTTP ' + r.status);
      const d = (await r.json()).resource_response?.data || {};
      const urls = [];
      const walk = o => { if (!o || typeof o !== 'object') return;
        for (const v of Object.values(o)) {
          if (typeof v === 'string') { if (/pinimg\.com\/videos\/.+\.(m3u8|mp4)(\?|$)/.test(v)) urls.push(v); }
          else walk(v);
        } };
      walk(d.videos); walk(d.story_pin_data);   // normal video pin / Idea Pin — nothing else (no related content)
      const hls = urls.find(u => /\.m3u8/.test(u)), mp4 = urls.filter(u => /\.mp4/.test(u))
        .sort((a, b) => (+(b.match(/(\d+)[pw]/) || [, 0])[1]) - (+(a.match(/(\d+)[pw]/) || [, 0])[1]))[0];
      return { video: hls ? master(hls) : mp4 || null, title: (d.title || d.grid_title || d.seo_title || '').trim() };
    })();
    apiCache.set(id, p);
    p.catch(() => apiCache.delete(id));
    return p;
  }

  // Fallback without a pin link (logged-out "gated" cards): playing video src, or its poster
  // .../videos/thumbnails/originals/aa/bb/cc/<hash>.0000000.jpg -> .../videos/iht/hls/aa/bb/cc/<hash>.m3u8
  // Never "the last video the page loaded" — that is usually another pin.
  function domVideo(c) {
    const v = c.querySelector('video');
    if (!v) return null;
    const http = [v.currentSrc, v.src, ...[...v.querySelectorAll('source')].map(x => x.src)].find(s => /^https?:/.test(s || ''));
    if (http) return http;
    const pm = (v.poster || '').match(/\/videos\/thumbnails\/[^/]+\/((?:[0-9a-f]{2}\/){3})([0-9a-f]{16,})/);
    return pm ? `https://v1.pinimg.com/videos/iht/hls/${pm[1]}${pm[2]}.m3u8` : null;
  }

  function build(c) {
    const img = [...c.querySelectorAll('img[src*="i.pinimg.com"]')].sort((a, b) => b.width - a.width)[0];
    const poster = c.querySelector('video[poster*="i.pinimg.com"]')?.poster;
    const src = img ? bestSrc(img) : poster;
    const heading = c.querySelector('h2, h3')?.textContent || '';
    let title = (heading || img?.alt || document.title || 'pinterest').replace(/\s+/g, ' ').trim().slice(0, 80) || 'pinterest';
    const id = pinId(c);
    // a video's cover (i.pinimg.com/videos/thumbnails/...) has no 736x/474x/... copies
    const isThumb = /i\.pinimg\.com\/videos\//.test(src || '');
    menu.innerHTML = `
      <div id="vbox"></div>
      ${src ? `<div class="h">▸ IMAGE</div>
      <div class="r">${(isThumb ? [['', 'COVER']] : SIZES).map(([s, l]) => `<div class="o" data-s="${s}">${l}</div>`).join('')}</div>` : ''}
      <div class="s"></div>`;
    status = menu.querySelector('.s');
    const vbox = menu.querySelector('#vbox');
    const showVideo = video => {
      if (menuCard !== c) return;
      if (!video) { if (!src) say('nothing to download on this pin'); else say(''); return; }
      vbox.innerHTML = `<div class="h">▸ VIDEO</div><div class="r" id="vq"><div class="o v" data-q="best">BEST</div></div>`;
      placeMenu();
      videoRow(c, video, () => title);
    };
    if (id) {
      say('looking for video…');
      pinData(id).then(d => { if (d.title) title = d.title.replace(/\s+/g, ' ').slice(0, 80); showVideo(d.video || domVideo(c)); })
        .catch(e => { console.warn('[Ninja YT]', e); showVideo(domVideo(c)); });
    } else showVideo(domVideo(c));
    menu.querySelectorAll('[data-s]').forEach(o => o.onclick = async e => {
      stop(e);
      say('saving ' + o.textContent + '…');
      let r = await send({ type: 'dl', url: isThumb ? src : sized(src, o.dataset.s), name: title });
      if (!r.ok && !isThumb && o.dataset.s === 'originals') r = await send({ type: 'dl', url: sized(src, '736x'), name: title });
      r.ok ? say('✓ saved to Downloads/Ninja YT', 'ok') : sayErr(r, 'download failed');
    });
  }

  function videoRow(c, video, getTitle) {
    const row = menu.querySelector('#vq');
    const bind = () => row.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
      stop(e);
      const title = getTitle();
      say('downloading video ' + o.textContent + '…');
      const r = await send({ type: 'job', wait: true, label: 'PIN VIDEO ' + o.textContent, title,
        msg: { action: 'video', url: video, q: o.dataset.q, vf: 'mp4', name: title } });
      if (menuCard !== c) return;
      if (r && r.ok) say('✓ saved to Downloads: ' + (r.files || []).join(', '), 'ok');
      else sayErr(r, 'no reply from extension — reload the page');
    });
    bind();
    say('reading video qualities…');
    send({ type: 'info', url: video }).then(r => {
      if (menuCard !== c) return;
      if (r.ok && r.heights?.length) {
        row.innerHTML = '<div class="o v" data-q="best">BEST</div>' + r.heights.map(h => `<div class="o v" data-q="${h}">${(r.qlabels && r.qlabels[h]) || h + 'p'}</div>`).join('');
        bind(); say(''); placeMenu();
      } else if (r.ok) say('');
      else if (/native messaging|host/i.test(r.error || '')) sayErr(r, 'native host problem');   // BEST would fail too
      else say('qualities unknown — BEST still works');
    });
  }
})();
