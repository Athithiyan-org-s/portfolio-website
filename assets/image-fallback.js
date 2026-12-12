/* Keep every content image useful even if the CDN request fails.
   Native alt text remains the fallback if JavaScript itself is unavailable. */
(() => {
  'use strict';
  const retryOnReconnect = [];
  for (const image of document.querySelectorAll('img[src]')) {
    const original = image.getAttribute('src');
    const urls = [...new Set([original, image.dataset.originalSrc, image.dataset.alternateSrc].filter(Boolean)
      .map(url => new URL(url, document.baseURI).href))];
    let next = 1;
    let fallback = image.dataset.fallback === 'previous' ? image.previousElementSibling :
      image.dataset.fallback === 'next' ? image.nextElementSibling : null;
    const showFailure = () => {
      if (!fallback) {
        fallback = document.createElement('span');
        fallback.className = 'asset-unavailable';
        fallback.setAttribute('role', 'img');
        fallback.setAttribute('aria-label', (image.alt || 'Project image') + ' — image unavailable');
        fallback.textContent = 'Image unavailable — ' + (image.alt || 'Project image');
        image.after(fallback);
      } else if (image.dataset.fallback === 'previous') {
        // The existing initials are decorative until the photo is unavailable.
        fallback.setAttribute('role', 'img');
        fallback.setAttribute('aria-label', (image.alt || 'Profile photo') + ' — image unavailable');
        fallback.removeAttribute('aria-hidden');
      }
      image.dataset.assetState = 'unavailable';
      image.hidden = true;
      fallback.hidden = false;
    };
    const loaded = () => {
      if (!image.naturalWidth) return;
      image.dataset.assetState = 'loaded';
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    };
    const failed = () => {
      if (image.dataset.assetState === 'unavailable') return;
      if (next < urls.length) {
        image.dataset.assetState = 'retrying';
        image.src = urls[next++];
      } else showFailure();
    };
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);
    if (image.complete) {
      if (image.naturalWidth) loaded();
      else failed();
    } else {
      image.dataset.assetState = 'loading';
    }
    retryOnReconnect.push(() => {
      if (image.dataset.assetState !== 'unavailable') return;
      next = 1;
      image.dataset.assetState = 'retrying';
      // Keep the placeholder visible until the next image actually decodes.
      image.loading = 'eager';
      image.src = urls[0];
    });
  }
  window.addEventListener('online', () => retryOnReconnect.forEach(retry => retry()));
})();
