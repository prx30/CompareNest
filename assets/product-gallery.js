(function () {
  const cards = [...document.querySelectorAll('.cn-card[data-product-id],.headphone-card[data-product-id]')];
  if (!cards.length) return;

  function makeSlide(src, alt, className) {
    const figure = document.createElement('figure');
    figure.className = 'cn-gallery-slide' + (className ? ' ' + className : '');
    const image = document.createElement('img');
    image.src = src;
    image.alt = alt || 'Product image';
    image.loading = 'lazy';
    image.decoding = 'async';
    figure.append(image);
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
        if (!originalFrame || !originalImage) continue;

        const gallery = document.createElement('section');
        gallery.className = 'cn-product-gallery';
        gallery.setAttribute('aria-label', 'Product image gallery');

        const viewport = document.createElement('div');
        viewport.className = 'cn-product-gallery-viewport';
        viewport.tabIndex = 0;
        viewport.setAttribute('role', 'region');
        viewport.setAttribute('aria-label', 'Swipe left or right to view product images');

        const slides = [
          makeSlide(originalImage.currentSrc || originalImage.src, originalImage.alt, 'cn-gallery-original'),
          ...entry.images.slice(0, 2).map(item => makeSlide(item.src, item.alt || 'Illustrative product scene', 'cn-gallery-illustration'))
        ];
        slides.forEach(slide => viewport.append(slide));
        gallery.append(viewport);

        const dots = document.createElement('div');
        dots.className = 'cn-gallery-dots';
        dots.setAttribute('role', 'group');
        dots.setAttribute('aria-label', 'Choose product image');
        const dotButtons = slides.map((slide, index) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'cn-gallery-dot' + (index === 0 ? ' is-active' : '');
          dot.setAttribute('aria-label', 'Show image ' + (index + 1) + ' of ' + slides.length);
          dot.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
          dot.addEventListener('click', () => {
            viewport.scrollTo({ left: index * viewport.clientWidth, behavior: 'smooth' });
          });
          dots.append(dot);
          return dot;
        });
        gallery.append(dots);

        const credit = originalFrame.querySelector('.cn-image-credit');
        if (credit) gallery.append(credit);

        let scheduled = false;
        viewport.addEventListener('scroll', () => {
          if (scheduled) return;
          scheduled = true;
          requestAnimationFrame(() => {
            const activeIndex = Math.max(0, Math.min(slides.length - 1, Math.round(viewport.scrollLeft / viewport.clientWidth)));
            dotButtons.forEach((dot, index) => {
              const active = index === activeIndex;
              dot.classList.toggle('is-active', active);
              dot.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            scheduled = false;
          });
        }, { passive: true });

        originalFrame.replaceWith(gallery);
      }
    })
    .catch(error => console.warn('CompareNest product gallery unavailable:', error));
})();
