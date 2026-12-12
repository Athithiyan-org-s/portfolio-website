'use strict';
(()=>{

/* Progressive mobile navigation. Links remain available without JavaScript. */
const menu = document.querySelector('#menu-toggle');
const navLinks = document.querySelector('#main-navigation');
const nav = document.querySelector('.site-header .nav');
if (menu && navLinks && nav && window.matchMedia) {
  const mobile = window.matchMedia('(max-width: 760px)');
  let open = false;
  function syncMenu() {
    if (!mobile.matches) open = false;
    menu.hidden = !mobile.matches;
    navLinks.hidden = mobile.matches && !open;
    menu.setAttribute('aria-expanded', String(mobile.matches && open));
    menu.querySelector('.menu-label').textContent = mobile.matches && open ? 'Close' : 'Menu';
  }
  function closeMenu(returnFocus) {
    if (!open) return;
    open = false; syncMenu();
    if (returnFocus && !menu.hidden) menu.focus();
  }
  nav.classList.add('nav-enhanced');
  menu.addEventListener('click', () => { open = !open; syncMenu(); });
  navLinks.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (link && mobile.matches) {
      closeMenu(false);
      const hash = link.getAttribute('href');
      if (hash && hash.startsWith('#')) {
        const target = document.getElementById(hash.slice(1));
        if (target) { target.setAttribute('tabindex', '-1'); target.focus({preventScroll:true}); }
      }
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.preventDefault(); closeMenu(true); } });
  document.addEventListener('pointerdown', e => { if (open && !nav.contains(e.target)) closeMenu(false); });
  nav.addEventListener('focusout', e => { if (open && e.relatedTarget && !nav.contains(e.relatedTarget)) closeMenu(false); });
  const resize = () => {
    const active = document.activeElement;
    const focusInLinks = navLinks.contains(active);
    const focusOnMenu = active === menu;
    syncMenu();
    if (mobile.matches && navLinks.hidden && focusInLinks) menu.focus();
    if (!mobile.matches && focusOnMenu) navLinks.querySelector('a')?.focus();
  };
  if (mobile.addEventListener) mobile.addEventListener('change', resize); else mobile.addListener(resize);
  syncMenu();
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      const height = Math.ceil(nav.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--header-offset', (height + 14) + 'px');
    }).observe(nav);
  }
}
/* Content is visible by default. Only enter animations use the observer. */
if ('IntersectionObserver' in window && window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (entry.boundingClientRect.top > 0) entry.target.classList.add('reveal-in');
      observer.unobserve(entry.target);
    }
  }, {threshold: 0.12});
  document.querySelectorAll('[data-reveal]').forEach(el => observer.observe(el));
}

const email='Athithyan268@gmail.com';const copyButton=document.querySelector('#copy-email');copyButton.hidden=false;copyButton.addEventListener('click',async()=>{let copied=false;try{await navigator.clipboard.writeText(email);copied=true}catch{const el=document.createElement('textarea');el.value=email;el.setAttribute('readonly','');el.style.position='fixed';el.style.opacity='0';document.body.append(el);el.select();try{copied=document.execCommand('copy')}catch{}el.remove();document.querySelector('#copy-email').focus()}document.querySelector('#copy-status').textContent=copied?'Email copied to clipboard.':'Could not copy automatically. Select the email address to copy it.';document.querySelector('#copy-label').textContent=copied?'Copied!':'Copy email';copyButton.dataset.copyState=copied?'success':'failure';copyButton.querySelector('span[aria-hidden="true"]').textContent=copied?'\u2713':'\u25a2'});
})();
