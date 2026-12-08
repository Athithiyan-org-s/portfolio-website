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

const projects={bank:{title:'Sliver Banking App',category:'01 / Mobile interface · Finance',idea:'A banking app concept exploring how everyday financial information and common actions can be presented clearly.',focus:['Make balances and recent activity easy to scan.','Use a clear hierarchy for transfers and other common actions.','Explore a consistent, accessible visual language for financial information.']},weather:{title:'Weather App',category:'02 / Information design',idea:'A weather app concept exploring how current conditions and forecasts can support everyday decisions.',focus:['Prioritize current temperature and conditions.','Organize hourly and multi-day forecasts for quick comparison.','Pair readable labels with meaningful weather indicators.']},home:{title:'Smart Home UI',category:'03 / Connected devices',idea:'A smart home interface concept exploring a single place to understand and control connected devices.',focus:['Make room and device status visible at a glance.','Use clear controls with recognizable on and off states.','Explore a simple structure for climate and device settings.']},shop:{title:'Ecommerce App',category:'04 / Shopping experience',idea:'An ecommerce app concept exploring an approachable experience from product discovery to checkout.',focus:['Create a clear browsing and product-selection hierarchy.','Keep prices and shopping-bag contents easy to understand.','Explore a straightforward path from selection to checkout.']}};
const dialog=document.querySelector('#project-dialog');let lastTrigger=null;
document.querySelectorAll('[data-project]').forEach(button=>button.addEventListener('click',()=>{const p=projects[button.dataset.project];if(!p)return;lastTrigger=button;document.querySelector('#dialog-title').textContent=p.title;document.querySelector('#dialog-category').textContent=p.category;const body=document.querySelector('#dialog-body');body.replaceChildren();const intro=document.createElement('p');intro.textContent=p.idea;const title=document.createElement('h3');title.textContent='Illustrative design direction';const list=document.createElement('ul');p.focus.forEach(x=>{const item=document.createElement('li');item.textContent=x;list.append(item)});const note=document.createElement('p');note.className='notice';note.textContent='The project is listed in the résumé. This proposed direction and the portfolio preview are illustrative; original screens, research, process details and outcomes were not provided.';body.append(intro,title,list,note);if(typeof dialog.showModal==='function'){dialog.showModal()}else{dialog.setAttribute('open','')}document.querySelector('.close-dialog').focus()}));
const closeProjectDialog=()=>{if(typeof dialog.close==='function'){dialog.close()}else{dialog.removeAttribute('open');lastTrigger?.focus()}};document.querySelector('.close-dialog').addEventListener('click',closeProjectDialog);dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeProjectDialog()}});dialog.addEventListener('close',()=>lastTrigger?.focus());
const email='Athithyan268@gmail.com';document.querySelector('#copy-email').addEventListener('click',async()=>{let copied=false;try{await navigator.clipboard.writeText(email);copied=true}catch{const el=document.createElement('textarea');el.value=email;el.setAttribute('readonly','');el.style.position='fixed';el.style.opacity='0';document.body.append(el);el.select();try{copied=document.execCommand('copy')}catch{}el.remove();document.querySelector('#copy-email').focus()}document.querySelector('#copy-status').textContent=copied?'Email copied to clipboard.':'Could not copy automatically. Select the email address to copy it.';document.querySelector('#copy-label').textContent=copied?'Copied!':'Copy email'});
})();
