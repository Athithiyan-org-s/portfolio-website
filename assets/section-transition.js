/* Decorative feedback for same-document section navigation. Native links remain in control. */
(() => {
  'use strict';
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  let active = null;
  let timer = 0;
  function clear() {
    if (timer) window.clearTimeout(timer);
    timer = 0;
    if (active) active.remove();
    active = null;
  }
  document.addEventListener('click', event => {
    if (!motion.matches || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.classList.contains('skip') || link.hasAttribute('download') ||
        (link.target && link.target.toLowerCase() !== '_self')) return;
    const current = window.location;
    let destination, id;
    try {
      destination = new URL(link.href, current.href);
      id = decodeURIComponent(destination.hash.slice(1));
    } catch (_) { return; }
    if (destination.origin !== current.origin || destination.pathname !== current.pathname ||
        destination.search !== current.search || !id || !document.getElementById(id)) return;
    clear();
    const indicator = document.createElement('span');
    indicator.className = 'section-transition';
    indicator.setAttribute('aria-hidden', 'true');
    active = indicator;
    const finish = () => { if (active === indicator) clear(); };
    indicator.addEventListener('animationend', finish, {once:true});
    indicator.addEventListener('animationcancel', finish, {once:true});
    document.body.append(indicator);
    // Cleanup only; never postpone or intercept navigation.
    timer = window.setTimeout(finish, 1000);
  });
  window.addEventListener('pagehide', clear);
  if (motion.addEventListener) motion.addEventListener('change', clear);
  else if (motion.addListener) motion.addListener(clear);
})();
