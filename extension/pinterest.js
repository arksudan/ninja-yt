// Ninja YT — download button beside every Pinterest pin (images in several sizes, videos in several qualities).
(() => {
  if (window.__ninjaPin) return;
  window.__ninjaPin = true;

  const SIZES = [['originals', 'ORIGINAL'], ['736x', '736'], ['474x', '474'], ['236x', '236']];
  const ICON = chrome.runtime.getURL('icon48.png');
  const CSS = `
    :host{all:initial;direction:ltr}
    .b{position:absolute;top:10px;left:50%;margin-left:-17px;z-index:30;width:34px;height:34px;border-radius:50%;cursor:pointer;
      background:#03060bcc url(${ICON}) center/24px no-repeat;border:1px solid #22e6ff88;box-shadow:0 0 10px #22e6ff44;
      opacity:0;transition:opacity .15s,transform .15s}
    .b.show,.b.open{opacity:1}
    .b:hover{transform:scale(1.08);box-shadow:0 0 14px #22e6ffaa}
    .m{position:absolute;top:52px;left:50%;margin-left:-105px;z-index:31;width:210px;max-width:calc(100% - 12px);padding:8px;display:none;flex-direction:column;gap:6px;
      background:#03060bf2;border:1px solid #1d4a5c;font:11px "SF Mono",Menlo,monospace;direction:ltr;text-align:left;color:#cfe9f2;
      clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px));box-shadow:0 10px 30px #000a}
    .m.open{display:flex}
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

  function findVideo(card) {
    const v = card.querySelector('video');
    const cands = [];
    if (v) {
      for (const s of [v.currentSrc, v.src, ...[...v.querySelectorAll('source')].map(x => x.src)]) if (s) cands.push(s);
    }
    const http = cands.find(s => /^https?:/.test(s));
    if (http) return http;
    // hls.js plays from a blob: — find the stream the page loaded for it
    const hasVideo = v || card.querySelector('[data-test-id*="video"]');
    if (!hasVideo) return null;
    const res = performance.getEntriesByType('resource').map(e => e.name)
      .filter(n => /v\d*\.pinimg\.com\/videos\/.+\.(m3u8|mp4)/.test(n));
    const last = res.pop();
    // ..._360w.m3u8 is one quality; the master playlist (all qualities) drops the suffix
    return last ? last.replace(/_\d+w\.m3u8/, '.m3u8') : null;
  }

  function cardFor(el) {
    return el.closest('[data-test-id="closeup-image"]') || el.closest('[data-test-id*="closeup-body-image"]') ||
      el.closest('[data-test-id*="closeup"]') || el.parentElement;
  }

  function attach(card) {
    if (!card || card.__ninja) return;
    card.__ninja = true;
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    const host = document.createElement('div');
    host.className = 'ninja-yt-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT"></div><div class="m"></div>`;
    card.appendChild(host);
    const btn = root.querySelector('.b'), menu = root.querySelector('.m');
    card.addEventListener('mouseenter', () => btn.classList.add('show'));
    card.addEventListener('mouseleave', () => { if (!menu.classList.contains('open')) btn.classList.remove('show'); });
    const stop = e => { e.preventDefault(); e.stopPropagation(); };
    host.addEventListener('click', stop); host.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', e => { stop(e); toggle(); });

    let status;
    const say = (t, cls = '') => { if (status) { status.textContent = t; status.className = 's ' + cls; } };

    function toggle() {
      if (menu.classList.contains('open')) { menu.classList.remove('open'); btn.classList.remove('open'); return; }
      document.querySelectorAll('.ninja-yt-host').forEach(h => {
        if (h !== host) { h.shadowRoot.querySelector('.m')?.classList.remove('open'); h.shadowRoot.querySelector('.b')?.classList.remove('open', 'show'); }
      });
      build();
      menu.classList.add('open'); btn.classList.add('open');
    }

    function build() {
      const img = [...card.querySelectorAll('img[src*="i.pinimg.com"]')].sort((a, b) => b.width - a.width)[0];
      const poster = card.querySelector('video[poster*="i.pinimg.com"]')?.poster;
      const src = img ? bestSrc(img) : poster;
      const label = card.querySelector('a[href*="/pin/"]')?.getAttribute('aria-label') || '';
      const title = (img?.alt || label || document.title || 'pinterest').replace(/\s+/g, ' ').slice(0, 80);
      const video = findVideo(card);
      menu.innerHTML = `
        ${video ? `<div class="h">▸ VIDEO</div><div class="r" id="vq"><div class="o v" data-q="best">BEST</div></div>` : ''}
        ${src ? `<div class="h">▸ IMAGE</div>
        <div class="r">${SIZES.map(([s, l]) => `<div class="o" data-s="${s}">${l}</div>`).join('')}</div>` : ''}
        <div class="s">${!video && !src ? 'hover the pin until it plays, then try again' : ''}</div>`;
      status = menu.querySelector('.s');
      menu.querySelectorAll('[data-s]').forEach(o => o.onclick = async e => {
        stop(e);
        const url = sized(src, o.dataset.s);
        say('saving ' + o.textContent + '…');
        let r = await send({ type: 'dl', url, name: title });
        if (!r.ok && o.dataset.s === 'originals') r = await send({ type: 'dl', url: sized(src, '736x'), name: title });
        r.ok ? say('✓ saved to Downloads/Ninja YT', 'ok') : say('✗ ' + r.error, 'err');
      });
      if (video) {
        const row = menu.querySelector('#vq');
        const bind = () => row.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
          stop(e);
          say('video ' + o.textContent + ' queued — see Ninja YT log');
          const r = await send({ type: 'job', label: 'PIN VIDEO ' + o.textContent, title,
            msg: { action: 'video', url: video, q: o.dataset.q, vf: 'mp4', name: title } });
          if (r && r.error) say('✗ ' + r.error, 'err');
        });
        bind();
        say('reading video qualities…');
        send({ type: 'info', url: video }).then(r => {
          if (r.ok && r.heights?.length) {
            row.innerHTML = '<div class="o v" data-q="best">BEST</div>' + r.heights.map(h => `<div class="o v" data-q="${h}">${h}p</div>`).join('');
            bind(); say('');
          } else say(r.ok ? '' : 'qualities unknown — BEST still works');
        });
      }
    }
  }

  function scan() {
    // every pin card in a grid (image or video)
    document.querySelectorAll('[data-grid-item], [data-test-id="pin"]').forEach(c => {
      if (!c.closest('[data-grid-item] [data-grid-item]')) attach(c.closest('[data-grid-item]') || c);
    });
    // big images outside grids (the opened pin page)
    document.querySelectorAll('img[src*="i.pinimg.com"], video').forEach(el => {
      if (el.closest('[data-grid-item]') || el.__ninjaSeen) return;
      if (el.getBoundingClientRect().width < 200) return;
      el.__ninjaSeen = true;
      attach(cardFor(el));
    });
  }
  scan();
  new MutationObserver(() => { clearTimeout(scan.t); scan.t = setTimeout(scan, 250); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', () => document.querySelectorAll('.ninja-yt-host').forEach(h => {
    h.shadowRoot.querySelector('.m')?.classList.remove('open'); h.shadowRoot.querySelector('.b')?.classList.remove('open');
  }));
})();
