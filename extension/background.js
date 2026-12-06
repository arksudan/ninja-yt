// Ninja YT background worker: runs downloads so they keep going after the popup closes.
const HOST = 'com.ytdlp.downloader';

function native(msg, onProgress) {
  return new Promise(resolve => {
    let done = false;
    const port = chrome.runtime.connectNative(HOST);
    port.onMessage.addListener(r => {
      if ('progress' in r && !('ok' in r)) { onProgress && onProgress(r); return; }
      done = true; resolve(r); port.disconnect();
    });
    port.onDisconnect.addListener(() => {
      if (!done) resolve({ ok: false, error: chrome.runtime.lastError?.message || 'native host disconnected' });
    });
    port.postMessage(msg);
  });
}

async function getJobs() { return (await chrome.storage.session.get('jobs')).jobs || []; }
async function putJobs(j) { await chrome.storage.session.set({ jobs: j.slice(-15) }); }
async function patchJob(id, patch) {
  const j = await getJobs();
  const i = j.findIndex(x => x.id === id);
  if (i >= 0) { Object.assign(j[i], patch); await putJobs(j); }
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.type === 'info') {
    (async () => {
      const key = 'info:' + m.url;
      const cached = (await chrome.storage.session.get(key))[key];
      if (cached && cached.ok) return reply(cached);
      const r = await native({ action: 'info', url: m.url });
      if (r.ok) await chrome.storage.session.set({ [key]: r });
      reply(r);
    })();
    return true;
  }
  if (m.type === 'job') {
    (async () => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const jobs = await getJobs();
      jobs.push({ id, label: m.label, title: m.title || m.msg.url, state: 'run', t: Date.now() });
      await putJobs(jobs);
      reply({ id });
      const r = await native(m.msg, p => patchJob(id, { pct: p.progress, part: p.part }));
      await patchJob(id, { state: r.ok ? 'done' : 'err', text: r.ok ? r.files.join(', ') : r.error });
      chrome.notifications.create(id, {
        type: 'basic', iconUrl: 'icon128.png',
        title: (r.ok ? '✓ ' : '✗ ') + 'Ninja YT · ' + m.label,
        message: r.ok ? r.files.join('\n') : r.error,
      });
    })();
    return true;
  }
  if (m.type === 'dl') {
    const ext = (m.url.match(/\.(jpe?g|png|gif|webp|mp4)(?:$|\?)/i) || [, 'jpg'])[1];
    const base = String(m.name || 'image').replace(/[\\/:*?"<>|\n\r\t~]+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 90) || 'image';
    const id8 = (m.url.match(/\/([0-9a-f]{8})[0-9a-f]*\.\w+$/) || [, Date.now().toString(36)])[1];
    chrome.downloads.download({ url: m.url, filename: `Ninja YT/${base} [${id8}].${ext}`, conflictAction: 'uniquify' }, id => {
      if (chrome.runtime.lastError || id === undefined) return reply({ ok: false, error: chrome.runtime.lastError?.message || 'download failed' });
      const watch = d => {
        if (d.id !== id || !d.state) return;
        if (d.state.current === 'complete') { chrome.downloads.onChanged.removeListener(watch); reply({ ok: true }); }
        if (d.state.current === 'interrupted') { chrome.downloads.onChanged.removeListener(watch); chrome.downloads.erase({ id }); reply({ ok: false, error: 'not available' }); }
      };
      chrome.downloads.onChanged.addListener(watch);
    });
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
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: chrome.runtime.getManifest().content_scripts[0].matches }); } catch (e) {}
  for (const t of tabs) chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['pinterest.js'] }).catch(() => {});
});
