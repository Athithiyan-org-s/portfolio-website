for (const image of document.querySelectorAll('img[data-fallback]')) {
  const fallback = image.dataset.fallback === 'previous'
    ? image.previousElementSibling
    : image.nextElementSibling;
  const sync = () => {
    image.hidden = image.naturalWidth === 0;
    fallback.hidden = !image.hidden;
  };
  image.addEventListener('load', sync);
  image.addEventListener('error', sync);
  if (image.complete) sync();
}
