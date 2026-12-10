/* Check for successful new deployments without interrupting visitors. */
(() => {
  'use strict';
  const current = document.querySelector('meta[name="portfolio-version"]')?.content;
  const valid = /^[a-f0-9]{24}$/;
  if (!valid.test(current || '') || !window.fetch || !window.AbortController) return;
  const interval = 60000;
  const requestDeadline = 10000;
  let timer, controller, busy = false, lastCheck = 0, reloading = false;
  let lastInteraction = 0;
  const recordInteraction = () => { lastInteraction = Date.now(); };
  for (const event of ['pointerdown', 'keydown', 'scroll', 'touchmove']) {
    window.addEventListener(event, recordInteraction, {capture:true, passive:true});
  }
  const safeToReload = () => !document.hidden &&
    Date.now() - lastInteraction >= 15000 &&
    Math.abs(window.scrollY) <= 2 &&
    (!location.hash || location.hash === '#top') &&
    !document.querySelector('dialog[open], [aria-expanded="true"]') &&
    !window.getSelection()?.toString() &&
    !document.activeElement?.matches('a[href], button, input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  const schedule = () => {
    clearTimeout(timer);
    if (!document.hidden && !reloading && !busy) timer = setTimeout(check, interval);
  };
  async function check() {
    if (document.hidden || reloading || busy) return;
    clearTimeout(timer);
    if (Date.now() - lastCheck < 5000 || !safeToReload()) { schedule(); return; }
    busy = true;
    lastCheck = Date.now();
    const request = new AbortController();
    controller = request;
    const deadline = setTimeout(() => request.abort(), requestDeadline);
    const options = {cache:'no-store', credentials:'same-origin', signal:request.signal};
    try {
      const response = await fetch('/portfolio-version.json', options);
      if (!response.ok) return;
      const {version} = await response.json();
      if (!valid.test(version || '') || version === current || request.signal.aborted || !safeToReload()) return;
      // Verify the actual page before switching versions. Abort stalled fetches or body reads.
      const live = await fetch(location.href, options);
      if (!live.ok) return;
      const doc = new DOMParser().parseFromString(await live.text(), 'text/html');
      if (doc.querySelector('meta[name="portfolio-version"]')?.content !== version || request.signal.aborted || !safeToReload()) return;
      // Fail closed if session storage is blocked: manual refresh is preferable to a loop.
      const key = 'portfolio-reload:' + location.pathname;
      try {
        const last = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (last?.version === version && Date.now() - last.time < 120000) return;
        const record = JSON.stringify({version, time:Date.now()});
        sessionStorage.setItem(key, record);
        if (sessionStorage.getItem(key) !== record) return;
      } catch (_) { return; }
      reloading = true;
      location.reload();
    } catch (_) { /* Offline, timeout or failed response: keep the current working page. */ }
    finally {
      clearTimeout(deadline);
      controller = undefined;
      busy = false;
      schedule();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timer); controller?.abort(); }
    else check();
  });
  window.addEventListener('pagehide', () => { clearTimeout(timer); controller?.abort(); });
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  schedule();
})();
