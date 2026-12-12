/* Progressive motion enhancements: never delay navigation or hide unread content. */
(() => {
  'use strict';
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const nav = document.getElementById('main-navigation');
  if (nav) {
    const sections = [...nav.querySelectorAll('a[href^="#"]')].map(link => ({
      link, section: document.getElementById(link.hash.slice(1))
    })).filter(item => item.section);
    const indicator = document.createElement('span');
    indicator.className = 'nav-section-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    nav.append(indicator);
    let selected = null, frame = 0;
    function update() {
      frame = 0;
      const boundary = (document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0) + 64;
      let next = null;
      for (const item of sections) {
        if (item.section.getBoundingClientRect().top <= boundary) next = item.link;
      }
      if (window.scrollY > 0 && window.scrollY + innerHeight >= root.scrollHeight - 3) {
        next = sections[sections.length - 1]?.link || next;
      }
      if (selected !== next) {
        selected?.removeAttribute('aria-current');
        next?.setAttribute('aria-current', 'location');
        selected = next;
      }
      if (!selected || nav.hidden || !nav.getClientRects().length) {
        indicator.classList.remove('is-visible');
        return;
      }
      const bounds = nav.getBoundingClientRect();
      const link = selected.getBoundingClientRect();
      indicator.style.width = link.width + 'px';
      indicator.style.transform = 'translateX(' + (link.left - bounds.left) + 'px)';
      indicator.classList.toggle('is-visible', link.width > 0);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    for (const event of ['resize', 'hashchange', 'pageshow', 'load']) window.addEventListener(event, schedule);
    window.addEventListener('scroll', schedule, {passive:true});
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(schedule);
      observer.observe(nav);
      observer.observe(document.body);
    }
    update();
  }

  if ('IntersectionObserver' in window) {
    const headings = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (motion.matches) entry.target.classList.add('motion-reveal');
        headings.unobserve(entry.target);
      }
    }, {threshold:0.1});
    document.querySelectorAll('.section h2, .section-head > p, .case-section h2, .contact h2').forEach(el => headings.observe(el));
    const images = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('motion-image-in-view', entry.isIntersecting);
    });
    document.querySelectorAll('.project-visual, .gallery-thumbnail').forEach(el => images.observe(el));
  }

  // Animate theme colors only for deliberate toggles, not first paint or restored tabs.
  let themeTimer = 0;
  function clearTheme() {
    clearTimeout(themeTimer);
    root.classList.remove('motion-theme-switch');
  }
  document.addEventListener('click', event => {
    if (!motion.matches || !(event.target instanceof Element) || !event.target.closest('.theme-toggle')) return;
    clearTimeout(themeTimer);
    root.classList.add('motion-theme-switch');
    themeTimer = setTimeout(clearTheme, 320);
  }, true);
  window.addEventListener('pagehide', clearTheme);
  if (motion.addEventListener) motion.addEventListener('change', clearTheme);
  else if (motion.addListener) motion.addListener(clearTheme);
})();
