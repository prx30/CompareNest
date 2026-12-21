(function () {
  const selectors = '.cn-card[data-product-id],.headphone-card[data-product-id]';
  const cards = [...document.querySelectorAll(selectors)];
  if (!cards.length) return;

  function makeSlide(src, alt, caption, className) {
    const figure = document.createElement('figure');
    figure.className = 'cn-gallery-slide' + (className ? ' ' + className : '');
    const image = document.createElement('img');
    image.src = src;
    image.alt = alt || 'Product illustration';
    image.loading = 'lazy';
    image.decoding = 'async';
    const label = document.createElement('figcaption');
    label.textContent = caption;
    figure.append(image, label);
    return figure;
  }

  fetch('/data/generated-image-manifest.json', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(manifest => {
      if (!manifest) return;
      for (const card of cards) {
        if (card.querySelector('.cn-product-gallery')) continue;
        const entry = manifest.products?.[card.dataset.productId];
        if (!entry?.images?.length) continue;

        const originalFrame = card.querySelector('.cn-card-image,.headphone-card-image');
        const originalImage = originalFrame?.querySelector('img');
        if (!originalImage) continue;

        const gallery = document.createElement('section');
        gallery.className = 'cn-product-gallery';
        gallery.setAttribute('aria-label', 'Product image gallery');

        const track = document.createElement('div');
        track.className = 'cn-product-gallery-track';
        track.tabIndex = 0;
        track.setAttribute('role', 'region');
        track.setAttribute('aria-label', 'Swipe or scroll to view all three product images');

        track.append(makeSlide(originalImage.currentSrc || originalImage.src, originalImage.alt, 'Product image', 'cn-gallery-original'));
        entry.images.slice(0, 2).forEach((item, index) => {
          track.append(makeSlide(item.src, item.alt || 'Illustrative view of this product', 'Illustrative view ' + (index + 1), 'cn-gallery-illustration'));
        });

        gallery.append(track);
        const note = document.createElement('p');
        note.className = 'cn-product-gallery-note';
        note.textContent = 'Additional illustrative scenes are not exact product photographs.';
        gallery.append(note);

        originalFrame.replaceWith(gallery);
      }
    })
    .catch(error => console.warn('CompareNest product gallery unavailable:', error));
})();
