// Ninja YT — Instagram: a download button on every photo / video (shown on hover, bottom-right corner,
// like Pinterest): posts, feed, profile grid and reels. The full-size files come from the host (ig_post).
(() => {
  const GEN = Symbol('ninja-ig');
  window.__ninjaIgGen = GEN;
  const alive = () => window.__ninjaIgGen === GEN;
  document.querySelectorAll('#ninja-yt-ig').forEach(n => n.remove());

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
    .cpt{font-size:9px;color:#5d7f8e}`;

  const send = m => new Promise(res => {
    try { chrome.runtime.sendMessage(m, r => res(r || { ok: false, error: chrome.runtime.lastError?.message })); }
    catch (e) { res({ ok: false, error: 'extension reloaded — refresh the page' }); }
  });
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  // ---- UI in the browser's top layer (Dark Reader & page filters cannot recolor it) ----
  const host = document.createElement('div');
  host.id = 'ninja-yt-ig';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download">${KUNAI}</div><div class="m"></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m');
  const TOP = typeof host.showPopover === 'function';
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;color-scheme:normal';
  if (TOP) host.setAttribute('popover', 'manual');
  const mount = () => {
    if (!alive()) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (TOP && !host.matches(':popover-open')) { try { host.showPopover(); } catch (e) {} }
  };

  // ---- what is under the mouse ----
  const codeIn = h => (String(h || '').match(/\/(?:p|reels?|tv)\/([\w-]{5,})/) || [])[1];
  // post photos and video covers; "-19/" files are profile pictures
  const isMedia = u => /^https:\/\/[^/]+\.(?:fbcdn\.net|cdninstagram\.com)\//.test(u || '') && !/\/t[\d.]+-19\//.test(u);
  const fileOf = u => String(u || '').split('?')[0].split('/').pop();
  // the post an element belongs to: its own link (grid), else the open post, else the feed article's link
  function codeOf(el) {
    const own = codeIn(el.closest('a[href]')?.getAttribute('href'));
    if (own) return own;
    const open = codeIn(location.pathname);
    if (open) return open;
    const art = el.closest('article');
    for (const a of art ? art.querySelectorAll('a[href]') : []) { const c = codeIn(a.getAttribute('href')); if (c) return c; }
    return null;
  }
  // a media target = { el, kind: 'image'|'video', code, shown, files }
  function targetAt(x, y) {
    const hit = document.elementsFromPoint(x, y).filter(n => {
      if (n.tagName !== 'VIDEO' && !(n.tagName === 'IMG' && isMedia(n.currentSrc || n.src))) return false;
      const r = n.getBoundingClientRect(); return r.width >= 100 && r.height >= 100;
    });
    const el = hit.find(n => n.tagName === 'VIDEO') || hit[0];
    if (!el) return null;
    const pics = hit.filter(n => n.tagName === 'IMG').map(n => n.currentSrc || n.src);
    if (el.poster) pics.push(el.poster);
    return { el, kind: el.tagName === 'VIDEO' ? 'video' : 'image', code: codeOf(el), shown: pics[0] || '', files: pics.map(fileOf) };
  }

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
    const src = t.shown;
    if (!src) return cb(true);
    if (lum.has(src)) return cb(lum.get(src));
    send({ type: 'tone', url: src }).then(r => { const v = r && typeof r.light === 'boolean' ? r.light : true; lum.set(src, v); cb(v); });
  }

  function over(e) {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(host)) { clearTimeout(hideT); return; }
    const t = targetAt(e.clientX, e.clientY);
    if (t) {
      clearTimeout(hideT); mount();
      if (!cur || t.el !== cur.el || t.code !== cur.code || t.shown !== cur.shown) { if (menu.classList.contains('on') && (!menuT || t.el !== menuT.el || t.code !== menuT.code)) menu.classList.remove('on'); cur = t; }
      place();
    } else if (cur) { clearTimeout(hideT); hideT = setTimeout(() => hide(false), 250); }
  }
  const onOver = e => { if (alive()) try { over(e); } catch (err) { console.warn('[Ninja YT]', err); } };
  document.addEventListener('mouseover', onOver, true);
  document.addEventListener('pointermove', onOver, { capture: true, passive: true });
  addEventListener('scroll', () => { if (cur) place(); }, { passive: true, capture: true });

  // ---- menu ----
  btn.addEventListener('click', e => {
    stop(e);
    if (!cur) return;
    if (menu.classList.contains('on') && menuT === cur) { menu.classList.remove('on'); return; }
    menuT = cur; build(cur); menu.classList.add('on'); placeMenu();
  });
  document.addEventListener('click', e => { if (!(e.composedPath ? e.composedPath() : []).includes(host)) menu.classList.remove('on'); }, true);

  const saved = f => '✓ saved to Downloads/Ninja YT' + (f ? '/' + f : '');
  async function build(t) {
    menu.innerHTML = '<div class="h">▸ INSTAGRAM</div><div class="s"></div>';
    status = menu.querySelector('.s');
    const mine = () => menuT === t;
    let g = { ok: false, error: 'no post link here' };
    if (t.code) { say('reading post…'); g = await send({ type: 'ig', url: 'https://www.instagram.com/p/' + t.code + '/' }); }
    if (!mine()) return;
    if (!g || !g.ok) {   // stories, private posts…: at least the picture that is on screen
      if (t.kind === 'image' && t.shown) {
        menu.innerHTML = '<div class="h">▸ IMAGE</div><div class="r"><div class="o" data-shown>SAVE SHOWN SIZE</div></div><div class="s"></div>';
        status = menu.querySelector('.s');
        menu.querySelector('[data-shown]').onclick = async e => {
          stop(e); say('downloading…');
          const r = await send({ type: 'dl', url: t.shown, name: 'instagram ' + (t.code || '') });
          if (mine()) r.ok ? say(saved(), 'ok') : sayErr(r, 'Instagram image');
        };
      }
      return t.code ? sayErr(g, 'Instagram post ' + t.code) : placeMenu();
    }
    const items = g.items.map((x, i) => ({ ...x, n: i + 1 })), imgs = items.filter(x => x.kind === 'image' && x.url), vids = items.filter(x => x.kind === 'video');
    const name = x => `@${g.user} ${g.code}` + (items.length > 1 ? '_' + x.n : ''), folder = 'Instagram @' + g.user;
    // the item under the mouse: same file name as the picture on screen
    const it = items.length === 1 ? items[0] : items.find(x => x.files.some(f => t.files.includes(f)));
    const showVids = it ? (it.kind === 'video' ? [it] : []) : (t.kind === 'video' || !imgs.length ? vids : []);
    let html = '';
    if (it && it.kind === 'image' && it.url) html += '<div class="h">▸ IMAGE</div><div class="r"><div class="o" data-img>ORIGINAL</div></div>';
    for (const v of showVids) html += `<div class="h">▸ VIDEO${items.length > 1 ? ' ' + v.n + '/' + items.length : ''}</div><div class="r">${[['best', 'BEST'], ['1080', '1080'], ['720', '720'], ['480', '480']].map(([q, l]) => `<div class="o v" data-q="${q}" data-n="${v.n}">${l}</div>`).join('')}</div>`;
    if (imgs.length > 1 || (imgs.length && !(it && it.kind === 'image'))) html += `<div class="r"><div class="o" data-all>⬇ ALL ${imgs.length} IMAGES IN POST</div></div>`;
    menu.innerHTML = html + '<div class="s"></div>';
    status = menu.querySelector('.s'); placeMenu();
    const one = menu.querySelector('[data-img]'), many = menu.querySelector('[data-all]');
    if (one) one.onclick = async e => {
      stop(e); say('downloading…');
      const r = await send({ type: 'dl', url: it.url, name: name(it) });
      if (mine()) r.ok ? say(saved(), 'ok') : sayErr(r, 'Instagram image ' + name(it));
    };
    if (many) many.onclick = async e => {
      stop(e);
      const q = imgs.slice(), fails = []; let done = 0; say('0/' + imgs.length);
      await Promise.all([0, 1, 2].map(async () => {
        while (q.length) {
          const x = q.shift(), r = await send({ type: 'dl', url: x.url, name: name(x), folder });
          if (!r.ok) fails.push(r.report || fallbackReport(r, 'Instagram image ' + name(x)));
          done++; if (mine()) say(done + '/' + imgs.length);
        }
      }));
      if (mine()) fails.length ? sayErr({ error: `${fails.length} of ${imgs.length} failed`, report: fails.join('\n\n') }, 'Instagram post') : say(saved(folder), 'ok');
    };
    menu.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
      stop(e); say('downloading video ' + o.textContent + '…');
      const v = items[o.dataset.n - 1];
      const r = await send({ type: 'job', wait: true, label: 'INSTAGRAM VIDEO ' + o.textContent, title: name(v),
        msg: { action: 'video', url: 'https://www.instagram.com/p/' + g.code + '/', q: o.dataset.q, vf: 'mp4', name: name(v), ...(items.length > 1 ? { media_id: v.id } : {}) } });
      if (mine()) r && r.ok ? say('✓ saved: ' + (r.files || []).join(', '), 'ok') : sayErr(r, 'Instagram video ' + name(v));
    });
  }

  mount();
  setInterval(mount, 1500);
})();
