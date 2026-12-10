/* Theme choice is read before the first body paint. No third-party dependencies. */
(() => {
  'use strict';
  // Preserve deliberate anchor navigation and history traversal; reset only homepage reloads.
  (function guardHomepageReload(win, doc, hist, perf) {
  const isHome = win.location.pathname === '/' || win.location.pathname === '/athithiyan_portfolio.html';
  const hasSection = () => !!win.location.hash && win.location.hash !== '#top';
  const navigation = typeof perf?.getEntriesByType === 'function' ? perf.getEntriesByType('navigation')[0] : undefined;
  const isReload = navigation ? navigation.type === 'reload' : perf?.navigation?.type === 1;
  if (!isHome || hasSection() || !isReload) return;
  const root = doc.documentElement;
  const properties = ['scroll-behavior', 'overflow-anchor'];
  const previous = properties.map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)]);
  let restoration;
  try {
    if ('scrollRestoration' in hist) {
      restoration = hist.scrollRestoration;
      hist.scrollRestoration = 'manual';
    }
  } catch (_) {}
  root.style.setProperty('scroll-behavior', 'auto', 'important');
  root.style.setProperty('overflow-anchor', 'none');
  let active = true;
  const interactionEvents = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
  function cleanup() {
    if (!active) return;
    active = false;
    for (const [name, value, priority] of previous) {
      if (value) root.style.setProperty(name, value, priority);
      else root.style.removeProperty(name);
    }
    try { if (restoration !== undefined) hist.scrollRestoration = restoration; } catch (_) {}
    for (const type of interactionEvents) win.removeEventListener(type, interrupt, true);
    win.removeEventListener('hashchange', cleanup);
    win.removeEventListener('pagehide', cleanup);
    win.removeEventListener('pageshow', onPageShow);
  }
  function interrupt(event) { if (event.isTrusted) cleanup(); }
  function reset() {
    if (!active || hasSection()) { cleanup(); return false; }
    win.scrollTo(0, 0);
    return true;
  }
  function onPageShow(event) {
    if (event.persisted) { cleanup(); return; }
    if (!reset()) return;
    // Safari can restore scroll around pageshow; settle once more before returning control.
    win.requestAnimationFrame(() => {
      if (!reset()) return;
      win.requestAnimationFrame(() => { if (reset()) cleanup(); });
    });
  }
  for (const type of interactionEvents) win.addEventListener(type, interrupt, {capture: true, passive: true});
  win.addEventListener('hashchange', cleanup);
  win.addEventListener('pagehide', cleanup);
  win.addEventListener('pageshow', onPageShow);
})(window, document, window.history, window.performance);
  const root = document.documentElement;
  const storageKey = 'athithiyan-theme';
  function readTheme() {
    try { return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'; }
    catch (_) { return 'light'; }
  }
  root.dataset.theme = readTheme();
  const icons = {
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14.1A8.9 8.9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></svg>'
  };
  function init() {
    const nav = document.querySelector('.site-header .nav, .case-header-inner');
    if (nav) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'theme-toggle';
      toggle.setAttribute('aria-label', 'Dark mode');
      function apply(theme) {
        root.dataset.theme = theme;
        const dark = theme === 'dark';
        toggle.setAttribute('aria-pressed', String(dark));
        toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
        toggle.innerHTML = icons[theme];
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#201f1d' : '#f7f4ee');
      }
      nav.querySelector('.brand').after(toggle);
      apply(root.dataset.theme);
      toggle.addEventListener('click', () => {
        const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
        apply(theme);
        try { localStorage.setItem(storageKey, theme); } catch (_) {}
      });
      window.addEventListener('storage', event => { if (event.key === storageKey || event.key === null) apply(readTheme()); });
      window.addEventListener('pageshow', event => { if (event.persisted) apply(readTheme()); });
    }
    // Reading position is a noninteractive visual cue, not a keyboard control.
    const progress = document.createElement('div');
    progress.className = 'reading-progress';
    progress.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('span');
    progress.append(fill);
    document.body.append(progress);
    let frame = 0;
    function draw() {
      frame = 0;
      const height = root.scrollHeight - root.clientHeight;
      const fraction = height > 0 ? Math.min(1, Math.max(0, window.scrollY / height)) : 0;
      fill.style.transform = 'scaleX(' + fraction + ')';
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    window.addEventListener('scroll', schedule, {passive:true});
    window.addEventListener('resize', schedule, {passive:true});
    window.addEventListener('pageshow', schedule);
    window.addEventListener('load', schedule, {once:true});
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(document.body);
    draw();

    // A light mouse-only hover halo. Keep the system pointer visible.
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let halo, pointerFrame = 0, x = 0, y = 0;
    function hideHalo() {
      if (halo) halo.classList.remove('is-active');
      if (pointerFrame) cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
    }
    function updatePointer(event) {
      if (!finePointer.matches || event.pointerType !== 'mouse' || document.querySelector('dialog[open]')) { hideHalo(); return; }
      const target = event.target instanceof Element ? event.target.closest('a[href], button:not(:disabled)') : null;
      if (!target) { hideHalo(); return; }
      if (!halo) {
        halo = document.createElement('div');
        halo.className = 'pointer-halo';
        halo.setAttribute('aria-hidden','true');
        document.body.append(halo);
      }
      x = event.clientX; y = event.clientY;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0;
        halo.style.transform = 'translate3d(' + (x - 16) + 'px,' + (y - 16) + 'px,0)';
        halo.classList.add('is-active');
      });
    }
    document.addEventListener('pointermove', updatePointer, {passive:true});
    document.addEventListener('pointerdown', hideHalo, {passive:true});
    document.addEventListener('keydown', hideHalo);
    document.documentElement.addEventListener('pointerleave', hideHalo);
    window.addEventListener('blur', hideHalo);
    window.addEventListener('scroll', hideHalo, {passive:true});
    document.addEventListener('visibilitychange', hideHalo);
    if (finePointer.addEventListener) finePointer.addEventListener('change', hideHalo);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
