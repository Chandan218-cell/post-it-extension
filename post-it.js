/**
 * Post It – one-file extension (background + content + styles)
 * Service worker: no document. Content script: has document → inject UI.
 */
(function () {
  const STORAGE_KEY = 'postItNotes';
  const LONG_TIME_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  const POST_IT_CSS = `#post-it-root{all:initial;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:16px;box-sizing:border-box;position:fixed;z-index:2147483646;bottom:1rem;right:1rem;max-width:calc(100vw - 2rem);pointer-events:none}#post-it-root *,#post-it-root *::before,#post-it-root *::after{box-sizing:border-box}.post-it-panel{pointer-events:auto;background:#fff9e6;border:1px solid #e8dca5;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.12);min-width:0;transition:box-shadow .2s ease}.post-it-panel.post-it-expanded{width:min(340px,calc(100vw - 2rem));max-height:min(320px,50vh);display:flex;flex-direction:column}.post-it-panel.post-it-collapsed{width:auto}.post-it-panel:hover{box-shadow:0 6px 24px rgba(0,0,0,.14)}.post-it-toggle{display:inline-flex;align-items:center;gap:.5rem;padding:.6rem 1rem;min-height:44px;border:none;border-radius:12px;background:0 0;color:#5c4a00;cursor:pointer;font-size:.95rem;font-weight:600;-webkit-tap-highlight-color:transparent;touch-action:manipulation}.post-it-toggle:hover{background:rgba(92,74,0,.08)}.post-it-toggle:active{background:rgba(92,74,0,.12)}.post-it-toggle-icon{font-size:1.2rem}.post-it-body{padding:0 1rem 1rem;display:flex;flex-direction:column;gap:.6rem;overflow:hidden}.post-it-label{color:#5c4a00;font-weight:600;font-size:.9rem}.post-it-textarea{width:100%;min-height:72px;padding:.65rem .75rem;border:1px solid #e8dca5;border-radius:8px;background:#fffef8;color:#2d2500;font:inherit;resize:vertical;-webkit-appearance:none;appearance:none}.post-it-textarea::placeholder{color:#8a7a3a}.post-it-textarea:focus{outline:0;border-color:#c9b84a;box-shadow:0 0 0 2px rgba(201,184,74,.25)}.post-it-actions{display:flex;gap:.5rem;flex-wrap:wrap}.post-it-btn{min-height:44px;padding:.5rem 1rem;border:none;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}.post-it-save{background:#5c4a00;color:#fff}.post-it-save:hover{background:#4a3c00}.post-it-close{background:rgba(92,74,0,.12);color:#5c4a00}.post-it-close:hover{background:rgba(92,74,0,.18)}@media(max-width:480px){#post-it-root{bottom:.75rem;right:.75rem;left:.75rem;max-width:none}.post-it-panel.post-it-expanded{width:100%;max-height:45vh}.post-it-toggle{padding:.75rem 1rem;min-height:48px}.post-it-textarea{min-height:80px}}@media(prefers-reduced-motion:reduce){.post-it-panel{transition:none}}`;

  const isContentScript = typeof document !== 'undefined' && document.body;

  if (!isContentScript) {
    // —— Background (service worker) ——
    async function cleanupNotesForClearedHistory() {
      const { [STORAGE_KEY]: notes } = await chrome.storage.local.get(STORAGE_KEY);
      if (!notes || typeof notes !== 'object') return;
      const urls = Object.keys(notes);
      const toRemove = [];
      for (const url of urls) {
        try {
          const visits = await new Promise((resolve) => {
            chrome.history.getVisits({ url }, (items) => resolve(items || []));
          });
          if (!visits || visits.length === 0) toRemove.push(url);
        } catch {
          toRemove.push(url);
        }
      }
      if (toRemove.length === 0) return;
      toRemove.forEach((url) => delete notes[url]);
      await chrome.storage.local.set({ [STORAGE_KEY]: notes });
    }

    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type === 'GET_NOTE') {
        (async () => {
          await cleanupNotesForClearedHistory();
          const { [STORAGE_KEY]: notes } = await chrome.storage.local.get(STORAGE_KEY);
          const note = notes && notes[msg.url] ? notes[msg.url] : null;
          let lastVisitTime = null;
          try {
            const visits = await new Promise((resolve) => {
              chrome.history.getVisits({ url: msg.url }, (items) => resolve(items || []));
            });
            if (visits.length > 0) lastVisitTime = Math.max(...visits.map((v) => v.visitTime || 0));
          } catch {}
          sendResponse({ note, lastVisitTime, longTimeMs: LONG_TIME_MS });
        })();
        return true;
      }
      if (msg.type === 'SAVE_NOTE') {
        (async () => {
          const { [STORAGE_KEY]: notes } = await chrome.storage.local.get(STORAGE_KEY);
          const next = { ...(notes && typeof notes === 'object' ? notes : {}) };
          next[msg.url] = { reason: msg.reason || '', lastUpdated: Date.now() };
          await chrome.storage.local.set({ [STORAGE_KEY]: next });
          sendResponse({ ok: true });
        })();
        return true;
      }
      if (msg.type === 'CLEANUP') {
        cleanupNotesForClearedHistory().then(() => sendResponse({ ok: true }));
        return true;
      }
    });
    chrome.runtime.onStartup.addListener(cleanupNotesForClearedHistory);
    chrome.runtime.onInstalled.addListener(cleanupNotesForClearedHistory);
    return;
  }

  // —— Content script ——
  function getCurrentUrl() { return window.location.href; }
  function sendMessage(type, payload) {
    return new Promise((resolve) => chrome.runtime.sendMessage({ type, ...payload }, resolve));
  }

  const style = document.createElement('style');
  style.textContent = POST_IT_CSS;
  (document.head || document.documentElement).appendChild(style);

  function createWidget() {
    const root = document.createElement('div');
    root.id = 'post-it-root';
    root.setAttribute('aria-label', 'Post It note');
    root.innerHTML = '<div id="post-it-panel" class="post-it-panel post-it-collapsed"><button type="button" id="post-it-toggle" class="post-it-toggle" aria-expanded="false" aria-label="Toggle Post It"><span class="post-it-toggle-icon">📌</span><span class="post-it-toggle-label">Post It</span></button><div id="post-it-body" class="post-it-body" hidden><label for="post-it-reason" class="post-it-label">Why did you open this page?</label><textarea id="post-it-reason" class="post-it-textarea" placeholder="e.g. Compare prices, read the article…" rows="3"></textarea><div class="post-it-actions"><button type="button" id="post-it-save" class="post-it-btn post-it-save">Save</button><button type="button" id="post-it-close" class="post-it-btn post-it-close">Close</button></div></div></div>';
    const panel = root.querySelector('#post-it-panel');
    const body = root.querySelector('#post-it-body');
    const toggle = root.querySelector('#post-it-toggle');
    const textarea = root.querySelector('#post-it-reason');
    const saveBtn = root.querySelector('#post-it-save');
    const closeBtn = root.querySelector('#post-it-close');

    function setExpanded(expanded) {
      const isExpanded = !!expanded;
      panel.classList.toggle('post-it-expanded', isExpanded);
      panel.classList.toggle('post-it-collapsed', !isExpanded);
      body.hidden = !isExpanded;
      toggle.setAttribute('aria-expanded', String(isExpanded));
    }
    toggle.addEventListener('click', () => setExpanded(body.hidden));
    closeBtn.addEventListener('click', () => setExpanded(false));
    saveBtn.addEventListener('click', async () => {
      const reason = textarea.value.trim();
      await sendMessage('SAVE_NOTE', { url: getCurrentUrl(), reason });
      saveBtn.textContent = 'Saved!';
      setTimeout(() => { saveBtn.textContent = 'Save'; }, 1500);
    });
    document.body.appendChild(root);
    return { setReason(t) { textarea.value = t || ''; }, setExpanded, getReason() { return textarea.value; } };
  }

  async function init() {
    const url = getCurrentUrl();
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('edge://')) return;
    const widget = createWidget();
    const { note, lastVisitTime, longTimeMs } = await sendMessage('GET_NOTE', { url });
    if (note && note.reason) widget.setReason(note.reason);
    const now = Date.now();
    const lastVisit = lastVisitTime || 0;
    const openAfterLongTime = (now - lastVisit) >= (longTimeMs || LONG_TIME_MS);
    if (note && note.reason && openAfterLongTime) widget.setExpanded(true);
    const textareaEl = document.getElementById('post-it-reason');
    if (textareaEl) textareaEl.addEventListener('blur', () => { const r = widget.getReason(); if (r) sendMessage('SAVE_NOTE', { url: getCurrentUrl(), reason: r }); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
