/* Progressive enhancement: native image links work without JavaScript. */
(() => {
  'use strict';
  const links = [...document.querySelectorAll('a[data-gallery]')];
  const dialog = document.getElementById('case-image-viewer');
  if (!links.length || !dialog || typeof dialog.showModal !== 'function') return;
  const title = document.getElementById('viewer-title');
  const count = document.getElementById('viewer-count');
  const image = document.getElementById('viewer-image');
  const status = document.getElementById('viewer-status');
  const caption = document.getElementById('viewer-caption');
  const original = document.getElementById('viewer-original');
  const close = dialog.querySelector('[data-viewer-close]');
  let index = 0;
  let opener;
  let remainingSources = [];
  function syncImage() {
    if (!image.complete) return;
    if (!image.naturalWidth && remainingSources.length) {
      image.src = remainingSources.shift();
      return;
    }
    image.hidden = image.naturalWidth === 0;
    status.hidden = !image.hidden;
    status.textContent = image.hidden ? 'The image could not load. Try opening the original file.' : '';
  }
  image.addEventListener('load', syncImage);
  image.addEventListener('error', syncImage);
  function show(i) {
    index = (i + links.length) % links.length;
    const link = links[index];
    title.textContent = link.dataset.title;
    count.textContent = (index + 1) + ' of ' + links.length;
    caption.textContent = link.dataset.caption;
    original.href = link.href;
    image.alt = link.querySelector('img')?.alt || link.dataset.title;
    image.hidden = true;
    status.hidden = false;
    status.textContent = 'Loading image…';
    const thumbnail = link.querySelector('img');
    remainingSources = [...new Set([thumbnail?.getAttribute('src'), link.href, thumbnail?.dataset.alternateSrc]
      .filter(Boolean).map(url => new URL(url, document.baseURI).href))];
    image.src = remainingSources.shift() || link.href;
    syncImage();
  }
  links.forEach((link, i) => link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (dialog.open) return;
    try { dialog.showModal(); } catch (_) { return; }
    event.preventDefault();
    opener = link;
    document.documentElement.classList.add('gallery-open');
    show(i);
    close.focus();
  }));
  close.addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-viewer-prev]').addEventListener('click', () => show(index - 1));
  dialog.querySelector('[data-viewer-next]').addEventListener('click', () => show(index + 1));
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('gallery-open');
    opener?.focus({preventScroll: true});
  });
})();
