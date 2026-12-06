// Ninja YT — download button on every Pinterest pin (images in several sizes, videos in several qualities).
// One floating button follows the pin under the mouse, so Pinterest re-rendering its cards cannot remove it.
(() => {
  if (window.__ninjaPin && document.getElementById('ninja-yt-pin')) return;
  window.__ninjaPin = true;
  document.querySelectorAll('#ninja-yt-pin, .ninja-yt-host').forEach(n => n.remove());

  const SIZES = [['originals', 'ORIGINAL'], ['736x', '736'], ['474x', '474'], ['236x', '236']];
  const BTN = 36, GAP = 8;
  // Ninja YT logo inlined, so the page's image rules cannot block it
  const ICON = 'data:image/png;base64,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';
  const CSS = `
    :host{all:initial;direction:ltr}
    .b{position:fixed;z-index:2147483646;width:${BTN}px;height:${BTN}px;border-radius:50%;cursor:pointer;display:none;
      background:url(${ICON}) center/100% no-repeat;filter:drop-shadow(0 2px 6px #0009);transition:transform .12s,box-shadow .12s}
    .b.on{display:block}
    .b:hover{transform:scale(1.1);filter:drop-shadow(0 0 8px #ff2b1caa)}
    .m{position:fixed;z-index:2147483647;width:212px;padding:8px;display:none;flex-direction:column;gap:6px;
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
    .s.ok{color:#3dffa8}.s.err{color:#ff2b1c}`;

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
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download"></div><div class="m"></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m');
  const mount = () => { if (!host.isConnected) document.documentElement.appendChild(host); };
  mount();

  let card = null, menuCard = null, hideT = 0, status = null;
  const say = (t, cls = '') => { if (status) { status.textContent = t; status.className = 's ' + cls; } };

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

  const onOver = e => { try { over(e); } catch (err) { console.warn('[Ninja YT]', err); } };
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
    menuCard = card; build(card); menu.classList.add('on'); placeMenu();
  });
  document.addEventListener('click', e => {
    if (!e.composedPath().includes(host)) menu.classList.remove('on');
  });

  function findVideo(c) {
    const v = c.querySelector('video');
    const cands = v ? [v.currentSrc, v.src, ...[...v.querySelectorAll('source')].map(x => x.src)].filter(Boolean) : [];
    const http = cands.find(s => /^https?:/.test(s));
    if (http) return http;
    // hls.js plays from a blob: — use the stream the page just loaded for it
    if (!v && !c.querySelector('[data-test-id*="video"]')) return null;
    const res = performance.getEntriesByType('resource').map(e => e.name)
      .filter(n => /v\d*\.pinimg\.com\/videos\/.+\.(m3u8|mp4)/.test(n));
    const last = res.pop();
    // ..._360w.m3u8 / ..._audio.m3u8 are single tracks; the master playlist (all video
    // qualities + the audio) is the same name without the suffix
    return last ? last.replace(/\/([0-9a-f]{16,})_[^/]*\.m3u8(\?.*)?$/, '/$1.m3u8') : null;
  }

  function build(c) {
    const img = [...c.querySelectorAll('img[src*="i.pinimg.com"]')].sort((a, b) => b.width - a.width)[0];
    const poster = c.querySelector('video[poster*="i.pinimg.com"]')?.poster;
    const src = img ? bestSrc(img) : poster;
    const heading = c.querySelector('h2, h3')?.textContent || '';
    const title = (heading || img?.alt || document.title || 'pinterest').replace(/\s+/g, ' ').trim().slice(0, 80) || 'pinterest';
    const video = findVideo(c);
    menu.innerHTML = `
      ${video ? `<div class="h">▸ VIDEO</div><div class="r" id="vq"><div class="o v" data-q="best">BEST</div></div>` : ''}
      ${src ? `<div class="h">▸ IMAGE</div>
      <div class="r">${SIZES.map(([s, l]) => `<div class="o" data-s="${s}">${l}</div>`).join('')}</div>` : ''}
      <div class="s">${!video && !src ? 'hover the pin until it plays, then try again' : ''}</div>`;
    status = menu.querySelector('.s');
    menu.querySelectorAll('[data-s]').forEach(o => o.onclick = async e => {
      stop(e);
      say('saving ' + o.textContent + '…');
      let r = await send({ type: 'dl', url: sized(src, o.dataset.s), name: title });
      if (!r.ok && o.dataset.s === 'originals') r = await send({ type: 'dl', url: sized(src, '736x'), name: title });
      r.ok ? say('✓ saved to Downloads/Ninja YT', 'ok') : say('✗ ' + r.error, 'err');
    });
    if (video) {
      const row = menu.querySelector('#vq');
      const bind = () => row.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
        stop(e);
        say('video ' + o.textContent + ' started — see Ninja YT log');
        const r = await send({ type: 'job', label: 'PIN VIDEO ' + o.textContent, title,
          msg: { action: 'video', url: video, q: o.dataset.q, vf: 'mp4', name: title } });
        if (r && r.error) say('✗ ' + r.error, 'err');
      });
      bind();
      say('reading video qualities…');
      send({ type: 'info', url: video }).then(r => {
        if (menuCard !== c) return;
        if (r.ok && r.heights?.length) {
          row.innerHTML = '<div class="o v" data-q="best">BEST</div>' + r.heights.map(h => `<div class="o v" data-q="${h}">${(r.qlabels && r.qlabels[h]) || h + 'p'}</div>`).join('');
          bind(); say(''); placeMenu();
        } else say(r.ok ? '' : 'qualities unknown — BEST still works');
      });
    }
  }
})();
