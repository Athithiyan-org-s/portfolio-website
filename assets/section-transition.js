/* Centered, decorative section transition. Native links remain in control. */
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
    const ns = 'http://www.w3.org/2000/svg';
    const spinner = document.createElementNS(ns, 'svg');
    spinner.setAttribute('class', 'section-transition-spinner');
    spinner.setAttribute('viewBox', '0 0 32 32');
    spinner.setAttribute('aria-hidden', 'true');
    spinner.setAttribute('focusable', 'false');
    for (let i = 0; i < 12; i++) {
      const spoke = document.createElementNS(ns, 'line');
      spoke.setAttribute('x1', '16');
      spoke.setAttribute('y1', '4');
      spoke.setAttribute('x2', '16');
      spoke.setAttribute('y2', '10');
      spoke.setAttribute('transform', 'rotate(' + (i * 30) + ' 16 16)');
      spoke.setAttribute('opacity', String(0.2 + (i / 11) * 0.8));
      spinner.append(spoke);
    }
    indicator.append(spinner);
    active = indicator;
    const finish = () => { if (active === indicator) clear(); };
    const finishPanel = event => {
      if (event.target === indicator && event.animationName === 'section-pop') finish();
    };
    indicator.addEventListener('animationend', finishPanel);
    indicator.addEventListener('animationcancel', finishPanel);
    document.body.append(indicator);
    // Cleanup only; never postpone or intercept navigation.
    timer = window.setTimeout(finish, 1000);
  });
  window.addEventListener('pagehide', clear);
  if (motion.addEventListener) motion.addEventListener('change', clear);
  else if (motion.addListener) motion.addListener(clear);
})();
