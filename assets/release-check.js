/* Check for successful new deployments while a portfolio page is visible. */
(() => {
  'use strict';
  const current = document.querySelector('meta[name="portfolio-version"]')?.content;
  const valid = /^[a-f0-9]{24}$/;
  if (!valid.test(current || '') || !window.fetch) return;
  const interval = 60000;
  let timer, busy = false, lastCheck = 0, reloading = false;
  let lastInteraction = 0;
  const recordInteraction = () => { lastInteraction = Date.now(); };
  for (const event of ['pointerdown', 'keydown', 'scroll', 'touchmove']) {
    window.addEventListener(event, recordInteraction, {capture:true, passive:true});
  }
  const schedule = () => {
    clearTimeout(timer);
    if (!document.hidden && !reloading) timer = setTimeout(check, interval);
  };
  async function check() {
    clearTimeout(timer);
    if (document.hidden || reloading || busy) return;
    if (Date.now() - lastCheck < 5000) { schedule(); return; }
    busy = true;
    lastCheck = Date.now();
    try {
      const response = await fetch('/portfolio-version.json', {cache:'no-store', credentials:'same-origin'});
      if (!response.ok) return;
      const {version} = await response.json();
      if (!valid.test(version || '') || version === current || document.hidden) return;
      // Verify that the actual page is ready as well, avoiding partial CDN propagation.
      const live = await fetch(location.href, {cache:'no-store', credentials:'same-origin'});
      if (!live.ok) return;
      const doc = new DOMParser().parseFromString(await live.text(),'text/html');
      if (doc.querySelector('meta[name="portfolio-version"]')?.content !== version || document.hidden) return;
      if (Date.now() - lastInteraction < 15000 || document.querySelector('[aria-expanded="true"]') || window.getSelection()?.toString() || document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
      // A background release check must not reset a reader's homepage scroll position.
      const home = location.pathname === '/' || location.pathname === '/athithiyan_portfolio.html';
      if (home && (Math.abs(window.scrollY) > 2 || (location.hash && location.hash !== '#top'))) return;
      // Avoid refresh loops if a browser or intermediate cache serves an older document.
      const key = 'portfolio-reload:' + location.pathname;
      try {
        const last = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (last?.version === version && Date.now() - last.time < 120000) return;
        sessionStorage.setItem(key, JSON.stringify({version, time:Date.now()}));
      } catch (_) { /* Storage can be unavailable; page verification still applies. */ }
      reloading = true;
      location.reload();
    } catch (_) { /* Offline or a failed request: keep the current working page. */ }
    finally { busy = false; schedule(); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else check(); });
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  schedule();
})();
