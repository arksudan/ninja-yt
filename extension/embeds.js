// Ninja YT — download button on YouTube / Vimeo players embedded in any web page.
// Hovering an embedded player shows the kunai at its bottom-right corner (above the player controls).
(() => {
  if (window.top !== window) return;
  const GEN = Symbol('ninja-emb');
  window.__ninjaEmbGen = GEN;
  const alive = () => window.__ninjaEmbGen === GEN;
  document.querySelectorAll('#ninja-yt-emb').forEach(n => n.remove());

  const BTN = 36, GAP = 8, INSET = 12, CONTROLS = 44;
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
    .cpt{font-size:9px;color:#5d7f8e}`;

  // iframe src -> { url for yt-dlp, site, thumb }
  function parse(src) {
    let m = String(src || '').match(/^https?:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/);
    if (m) return { url: 'https://www.youtube.com/watch?v=' + m[1], site: 'YOUTUBE', thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` };
    m = String(src || '').match(/^https?:\/\/player\.vimeo\.com\/video\/(\d+)(?:[^#]*?[?&]h=([0-9a-f]+))?/);
    if (m) return { url: 'https://player.vimeo.com/video/' + m[1] + (m[2] ? '?h=' + m[2] : ''), site: 'VIMEO', thumb: '' };
    return null;
  }
  const embedOf = el => el && el.tagName === 'IFRAME' ? parse(el.src || el.getAttribute('data-src')) : null;

  const send = m => new Promise(res => {
    try { chrome.runtime.sendMessage(m, r => res(r || { ok: false, error: chrome.runtime.lastError?.message })); }
    catch (e) { res({ ok: false, error: 'extension reloaded — refresh the page' }); }
  });
  const stop = e => { e.preventDefault(); e.stopPropagation(); };

  const host = document.createElement('div');
  host.id = 'ninja-yt-emb';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download this video">${KUNAI}</div><div class="m"></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m');
  const TOP = typeof host.showPopover === 'function';
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;color-scheme:normal';
  if (TOP) host.setAttribute('popover', 'manual');
  const mount = () => {
    if (!alive()) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (TOP && !host.matches(':popover-open')) { try { host.showPopover(); } catch (e) {} }
  };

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
    if (r.bottom < 0 || r.top > innerHeight || r.width < 120 || r.height < 80) return hide(true);
    const bottom = Math.min(r.bottom, innerHeight);
    btn.style.left = Math.round(r.right - INSET - BTN) + 'px';
    btn.style.top = Math.round(Math.max(r.top + INSET, bottom - INSET - BTN - CONTROLS)) + 'px';
    btn.classList.add('on');
    const t = cur;
    tone(t, light => { if (t !== cur) return; const red = !light; if (btn.classList.contains('red') !== red) { btn.classList.toggle('red', red); btn.innerHTML = red ? KUNAI_RED : KUNAI; } });
    if (menu.classList.contains('on')) placeMenu();
  }
  function placeMenu() {
    const b = btn.getBoundingClientRect(), w = 228, h = menu.offsetHeight || 120;
    const left = Math.min(innerWidth - w - 8, Math.max(8, b.right - w));
    let top = b.top - GAP - h;
    if (top < 8) top = b.bottom + GAP;
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
  }
  function hide(force) {
    if (!force && menu.classList.contains('on')) return;
    btn.classList.remove('on'); menu.classList.remove('on'); cur = null;
  }
  // light first frame (thumbnail) → cyan, dark → red; Vimeo has no public thumb URL → cyan
  const lum = new Map();
  function tone(t, cb) {
    if (!t.info.thumb) return cb(true);
    if (lum.has(t.info.thumb)) return cb(lum.get(t.info.thumb));
    send({ type: 'tone', url: t.info.thumb }).then(r => { const v = r && typeof r.light === 'boolean' ? r.light : true; lum.set(t.info.thumb, v); cb(v); });
  }

  // The mouse inside an iframe sends no events to this page, but entering it fires mouseover
  // on the iframe element and leaving it fires mouseover on whatever is next.
  function over(e) {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(host)) { clearTimeout(hideT); return; }
    const info = embedOf(e.target);
    if (info) {
      clearTimeout(hideT); mount();
      if (!cur || e.target !== cur.el) { if (menu.classList.contains('on') && (!menuT || e.target !== menuT.el)) menu.classList.remove('on'); cur = { el: e.target, info }; }
      place();
    } else if (cur) { clearTimeout(hideT); hideT = setTimeout(() => hide(false), 350); }
  }
  document.addEventListener('mouseover', e => { if (alive()) try { over(e); } catch (err) { console.warn('[Ninja YT]', err); } }, true);
  addEventListener('scroll', () => { if (cur) place(); }, { passive: true, capture: true });
  addEventListener('resize', () => { if (cur) place(); });

  btn.addEventListener('click', e => {
    stop(e);
    if (!cur) return;
    if (menu.classList.contains('on') && menuT === cur) { menu.classList.remove('on'); return; }
    menuT = cur; build(cur); menu.classList.add('on'); placeMenu();
  });
  document.addEventListener('click', e => { if (!(e.composedPath ? e.composedPath() : []).includes(host)) menu.classList.remove('on'); }, true);

  function build(t) {
    const Q = [['best', 'BEST'], ['1080', '1080'], ['720', '720'], ['480', '480']];
    menu.innerHTML = `<div class="h">▸ ${t.info.site} VIDEO</div><div class="r" id="vq">${Q.map(([q, l]) => `<div class="o v" data-q="${q}">${l}</div>`).join('')}</div>
      <div class="h">▸ AUDIO</div><div class="r"><div class="o" data-a="mp3">MP3</div><div class="o" data-a="m4a">M4A</div></div><div class="s"></div>`;
    status = menu.querySelector('.s');
    const name = (t.el.title || document.title || '').trim().slice(0, 100);
    const run = async (o, msg, label) => {
      say('downloading ' + o.textContent + '…');
      const r = await send({ type: 'job', wait: true, label, title: name || t.info.url,
        msg: { ...msg, url: t.info.url, referer: location.href, name: name || undefined } });
      if (menuT !== t) return;
      r && r.ok ? say('✓ saved: ' + (r.files || []).join(', '), 'ok') : sayErr(r, label + ' ' + t.info.url);
      placeMenu();
    };
    const bind = () => menu.querySelectorAll('[data-q]').forEach(o => o.onclick = e => { stop(e); run(o, { action: 'video', q: o.dataset.q, vf: 'mp4' }, t.info.site + ' VIDEO ' + o.textContent); });
    bind();
    menu.querySelectorAll('[data-a]').forEach(o => o.onclick = e => { stop(e); run(o, { action: 'audio', af: o.dataset.a }, t.info.site + ' AUDIO ' + o.textContent); });
    // real qualities of this video (same as the popup)
    say('reading qualities…');
    send({ type: 'info', url: t.info.url, referer: location.href }).then(r => {
      if (menuT !== t) return;
      if (r && r.ok) {
        if (r.title && !t.el.title) t.el.title = r.title;
        if (r.heights && r.heights.length) {
          menu.querySelector('#vq').innerHTML = '<div class="o v" data-q="best">BEST</div>' + r.heights.map(h => `<div class="o v" data-q="${h}">${(r.qlabels && r.qlabels[h]) || h + 'p'}</div>`).join('');
          bind();
        }
        say(r.title || '');
      } else if (/native messaging|host/i.test((r && r.error) || '')) sayErr(r, 'read qualities ' + t.info.url);
      else say('qualities unknown — BEST still works');
      placeMenu();
    });
  }
})();
