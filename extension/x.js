// Ninja YT — X (Twitter): a download button on every photo / GIF / video (shown on hover, bottom-right
// corner, like Pinterest and Behance) plus an "all images" button for a post, a profile or a timeline.
(() => {
  const GEN = Symbol('ninja-x');
  window.__ninjaXGen = GEN;
  const alive = () => window.__ninjaXGen === GEN;
  document.querySelectorAll('#ninja-yt-x').forEach(n => n.remove());

  // sizes on X's image CDN, biggest first ("orig" = the uploaded resolution)
  const SIZES = [['orig', 'ORIGINAL'], ['4096x4096', '4096'], ['large', '2048'], ['medium', '1200'], ['small', '680']];
  const imgUrl = (m, size) => `https://pbs.twimg.com/media/${m.id}.${m.ext}?name=${size}`;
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
  // ---- UI in the browser's top layer (Dark Reader & page filters cannot recolor it) ----
  const host = document.createElement('div');
  host.id = 'ninja-yt-x';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="b" title="Ninja YT — download">${KUNAI}</div><div class="m"></div>
    <div class="all" title="Ninja YT — download all images here"><i>${KUNAI}</i><span>⬇ ALL IMAGES</span><div class="bar"><b></b></div></div>`;
  const btn = root.querySelector('.b'), menu = root.querySelector('.m'), all = root.querySelector('.all');
  const label = all.querySelector('span'), bar = all.querySelector('.bar b');
  let busy = false, scanning = false, stopScan = false, allReport = '', note = false;
  const TOP = typeof host.showPopover === 'function';
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;color-scheme:normal';
  if (TOP) host.setAttribute('popover', 'manual');
  const mount = () => {
    if (!alive()) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (TOP && !host.matches(':popover-open')) { try { host.showPopover(); } catch (e) {} }
    all.classList.toggle('on', busy || !!scope());
    if (!busy && !allReport && !note) label.textContent = scope()?.post ? '⬇ POST IMAGES' : '⬇ ALL IMAGES';
  };

  // ---- what is under the mouse ----
  const NOT_USER = /^(i|home|explore|search|notifications|messages|settings|compose|jobs|login|signup|tos|privacy|hashtag)$/i;
  const parseStatus = h => { const m = String(h || '').match(/\/([^/?#]+)\/status\/(\d+)(?:\/(?:photo|video)\/(\d+))?/); return m && { user: m[1], id: m[2], n: +m[3] || 0 }; };
  // https://pbs.twimg.com/media/<id>?format=jpg&name=small   (or /media/<id>.jpg)
  function photoOf(img) {
    for (const u of [img.currentSrc, img.src]) {
      const m = String(u || '').match(/^https:\/\/pbs\.twimg\.com\/media\/([\w-]+)(?:\.(\w+))?/);
      if (m) return { id: m[1], ext: m[2] || (u.match(/[?&]format=(\w+)/) || [, 'jpg'])[1] };
    }
    return null;
  }
  const VTHUMB = /pbs\.twimg\.com\/(?:ext_tw_video_thumb|amplify_video_thumb)\/(\d+)\//;
  const GTHUMB = /pbs\.twimg\.com\/tweet_video_thumb\/([\w-]+)/;
  const isVideoThumb = u => VTHUMB.test(u) || GTHUMB.test(u);
  const ROOTS = 'article, [role="dialog"], [aria-modal="true"], li, [role="listitem"], a[href*="/photo/"], a[href*="/video/"]';

  // the post an element belongs to: its own link, else the nearest ancestor holding a post link, else the page URL
  function statusOf(el) {
    const own = parseStatus(el.closest('a[href*="/status/"]')?.getAttribute('href'));
    if (own) return own;
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const links = [...n.querySelectorAll('a[href*="/status/"]')];
      if (links.length) {
        // several photos: the link lying over this one carries its number (/photo/2)
        const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        const over = links.find(a => { const q = a.getBoundingClientRect(); return /\/(photo|video)\//.test(a.getAttribute('href')) && cx > q.left && cx < q.right && cy > q.top && cy < q.bottom; });
        const s = parseStatus((over || links[0]).getAttribute('href'));
        if (s) return over ? s : { ...s, n: 0 };
      }
      if (n.tagName === 'ARTICLE') break;
    }
    return parseStatus(location.pathname);
  }
  // a media target = { el, kind: 'image'|'video', photo?, url?, mediaId?, gif?, poster?, st }
  function asTarget(el) {
    if (el.tagName === 'IMG' && !isVideoThumb(el.src)) {
      const photo = photoOf(el);
      return photo && { el, kind: 'image', photo, st: statusOf(el) };
    }
    const poster = el.tagName === 'IMG' ? el.src : (el.poster || '');
    const g = poster.match(GTHUMB), st = statusOf(el);
    if (g) return { el, kind: 'video', gif: true, url: 'https://video.twimg.com/tweet_video/' + g[1] + '.mp4', poster, st };
    if (!st) return null;
    return { el, kind: 'video', url: `https://x.com/${st.user}/status/${st.id}`, mediaId: (poster.match(VTHUMB) || [])[1], poster, st };
  }
  // X lays transparent layers over its media, so test positions instead of the event target
  function targetAt(from, x, y) {
    // the photo's link is often an empty layer NEXT TO the image: widen the search until media is found
    for (let el = from && from.closest && from.closest(ROOTS); el; el = el.parentElement && el.parentElement.closest(ROOTS)) {
      const t = targetIn(el, x, y);
      if (t) return t;
      if (el.tagName === 'ARTICLE') break;
    }
    return null;
  }
  function targetIn(rootEl, x, y) {
    const hit = [...rootEl.querySelectorAll('video, img')].filter(n => {
      if (n.tagName === 'IMG' && !photoOf(n) && !isVideoThumb(n.src)) return false;
      const r = n.getBoundingClientRect();
      return r.width >= 60 && r.height >= 60 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    const el = hit.find(n => n.tagName === 'VIDEO') || hit[0];
    if (!el) return null;
    const t = asTarget(el);
    if (t && t.kind === 'video' && !t.mediaId && !t.gif) {   // player without poster: its thumbnail is a sibling image
      const th = hit.find(n => n !== el && n.tagName === 'IMG' && isVideoThumb(n.src));
      if (th) return { ...asTarget(th), el };
    }
    return t;
  }
  // photos of one post that are on the page now, in order
  const photosOf = id => { const m = new Map(); for (const p of photosNow()) if (p.st && p.st.id === id) m.set(p.photo.id, p); return [...m.values()]; };
  const photosNow = () => [...document.querySelectorAll('img[src*="pbs.twimg.com/media/"]')].map(asTarget).filter(Boolean);
  const nameOf = t => (t.st ? `@${t.st.user} ${t.st.id}` + (t.st.n ? '_' + t.st.n : '') : 'x media');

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
    const src = t.kind === 'image' ? imgUrl(t.photo, 'small') : (/^https:\/\/pbs\.twimg\.com\//.test(t.poster) ? t.poster : '');
    if (!src) return cb(true);
    if (lum.has(src)) return cb(lum.get(src));
    send({ type: 'tone', url: src }).then(r => { const v = r && typeof r.light === 'boolean' ? r.light : true; lum.set(src, v); cb(v); });
  }

  function over(e) {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(host)) { clearTimeout(hideT); return; }
    const t = targetAt(e.target, e.clientX, e.clientY);
    if (t) {
      clearTimeout(hideT); mount();
      if (!cur || t.el !== cur.el) { if (menu.classList.contains('on') && (!menuT || t.el !== menuT.el)) menu.classList.remove('on'); cur = t; }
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

  // Try sizes from the chosen one downwards.
  async function dlImage(photo, from, name, folder) {
    let r;
    for (const [s] of SIZES.slice(Math.max(0, SIZES.findIndex(x => x[0] === from)))) {
      r = await send({ type: 'dl', url: imgUrl(photo, s), name, folder });
      if (r && r.ok) return r;
    }
    return r || { ok: false, error: 'no reply' };
  }
  // 3 at a time; returns the failure reports
  async function dlMany(list, folder, tick) {
    const q = list.slice(), fails = []; let done = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (q.length) {
        const t = q.shift();
        const r = await dlImage(t.photo, 'orig', nameOf(t), folder);
        if (!r.ok) fails.push(r.report || fallbackReport(r, 'X image ' + t.photo.id));
        tick(++done);
      }
    }));
    return fails;
  }

  function build(t) {
    if (t.kind === 'image') {
      const post = t.st ? photosOf(t.st.id) : [];
      menu.innerHTML = `<div class="h">▸ IMAGE</div><div class="r">${SIZES.map(([s, l]) => `<div class="o" data-s="${s}">${l}</div>`).join('')}</div>` +
        (post.length > 1 ? `<div class="r"><div class="o" data-post>⬇ ALL ${post.length} IN POST</div></div>` : '') + '<div class="s"></div>';
      status = menu.querySelector('.s');
      menu.querySelectorAll('[data-s]').forEach(o => o.onclick = async e => {
        stop(e); say('downloading ' + o.textContent + '…');
        const r = await dlImage(t.photo, o.dataset.s, nameOf(t));
        if (menuT !== t) return;
        r.ok ? say('✓ saved to Downloads/Ninja YT', 'ok') : sayErr(r, 'X image ' + o.textContent + ' ' + t.photo.id);
      });
      const pb = menu.querySelector('[data-post]');
      if (pb) pb.onclick = async e => {
        stop(e); say('0/' + post.length);
        const fails = await dlMany(post, `X @${t.st.user}`, n => { if (menuT === t) say(n + '/' + post.length); });
        if (menuT !== t) return;
        fails.length ? sayErr({ error: `${fails.length} of ${post.length} failed`, report: fails.join('\n\n') }, 'X post') : say(`✓ ${post.length} saved to Downloads/Ninja YT/X @${t.st.user}`, 'ok');
      };
    } else {
      const qs = t.gif ? [['best', 'MP4']] : [['best', 'BEST'], ['1080', '1080'], ['720', '720'], ['480', '480']];
      menu.innerHTML = `<div class="h">▸ ${t.gif ? 'GIF' : 'VIDEO'}</div><div class="r">${qs.map(([q, l]) => `<div class="o v" data-q="${q}">${l}</div>`).join('')}</div><div class="s"></div>`;
      status = menu.querySelector('.s');
      menu.querySelectorAll('[data-q]').forEach(o => o.onclick = async e => {
        stop(e); say('downloading video ' + o.textContent + '…');
        const name = nameOf(t);
        const r = await send({ type: 'job', wait: true, label: 'X VIDEO ' + o.textContent, title: name,
          msg: { action: 'video', url: t.url, q: o.dataset.q, vf: 'mp4', name, ...(t.mediaId ? { media_id: t.mediaId } : {}) } });
        if (menuT !== t) return;
        r && r.ok ? say('✓ saved: ' + (r.files || []).join(', '), 'ok') : sayErr(r, 'X video ' + t.url);
      });
    }
  }

  // ---- bulk: one post, one profile (its own posts only), or whatever timeline is open ----
  function scope() {
    const s = parseStatus(location.pathname);
    if (s) return { post: s.id, folder: 'X @' + s.user };
    const seg = location.pathname.split('/').filter(Boolean);
    if (seg[0] && !NOT_USER.test(seg[0])) return { user: seg[0], folder: 'X @' + seg[0] };
    if (/^(home|search|explore)$/i.test(seg[0] || '') || /^\/i\/(bookmarks|lists|communities)/.test(location.pathname)) return { folder: 'X ' + (seg[1] && seg[0] === 'i' ? seg[1] : seg[0]) };
    return null;
  }
  // X only keeps the posts near the viewport in the page, so collect while scrolling
  async function scan(sc) {
    const found = new Map(), path = location.pathname, y0 = scrollY;
    const grab = () => {
      for (const t of photosNow()) {
        if (sc.post && t.st?.id !== sc.post) continue;
        if (sc.user && t.st?.user.toLowerCase() !== sc.user.toLowerCase()) continue;
        if (!found.has(t.photo.id)) found.set(t.photo.id, t);
      }
      label.textContent = `■ STOP & SAVE ${found.size}`;
    };
    grab();
    if (sc.post) return [...found.values()];
    let still = 0;
    while (!stopScan && still < 8 && location.pathname === path) {
      const y = scrollY, h = document.documentElement.scrollHeight;
      scrollBy(0, innerHeight * 0.8);
      await new Promise(r => setTimeout(r, 600));
      grab();
      still = scrollY === y && document.documentElement.scrollHeight === h ? still + 1 : 0;   // end of the timeline
    }
    if (location.pathname === path) scrollTo(0, y0);
    return [...found.values()];
  }
  function flash(t, ms = 4000) { note = true; label.textContent = t; setTimeout(() => { note = false; mount(); }, ms); }
  all.addEventListener('click', async e => {
    stop(e);
    if (scanning) { stopScan = true; return; }
    if (busy) return;
    if (allReport) { const ok = await copyText(allReport); allReport = ''; return flash(ok ? '✓ REPORT COPIED' : '✗ COPY FAILED', 2500); }
    const sc = scope(); if (!sc) return;
    busy = scanning = true; stopScan = false;
    let list = [], fails = [];
    try {
      list = await scan(sc);
      scanning = false; all.classList.add('busy');
      const tick = n => { label.textContent = `${n}/${list.length}`; bar.style.width = (list.length ? n / list.length * 100 : 0) + '%'; };
      tick(0);
      fails = await dlMany(list, sc.folder, tick);
    } finally { busy = scanning = false; all.classList.remove('busy'); bar.style.width = '0'; }
    if (!list.length) return flash('NO IMAGES HERE');
    if (!fails.length) return flash(`✓ ${list.length} SAVED`);
    allReport = `${fails.length} of ${list.length} images failed on ${location.href}\n\n` + fails.join('\n\n');
    label.textContent = `✓ ${list.length - fails.length}  ✗ ${fails.length}  ⧉ COPY REPORT`;
  });

  mount();
  setInterval(mount, 1500);
})();
