/* Keep meaningful alternatives visible when project assets fail to load. */
for (const image of document.querySelectorAll('img[data-fallback]')) {
  const fallback = image.dataset.fallback === 'previous'
    ? image.previousElementSibling
    : image.nextElementSibling;
  // A missing fallback must not stop the rest of the page from initializing.
  if (!fallback) continue;
  const sync = () => {
    if (!image.complete) return;
    const broken = image.naturalWidth === 0;
    image.hidden = broken;
    fallback.hidden = !broken;
  };
  image.addEventListener('load', sync);
  image.addEventListener('error', sync);
  sync();
}
