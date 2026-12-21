(async function () {
  const selectors = '.cn-card[data-product-id],.headphone-card[data-product-id]';
  const cards = [...document.querySelectorAll(selectors)];
  if (!cards.length) return;
  try {
    const response = await fetch('/data/generated-image-manifest.json', { cache: 'no-store' });
    if (!response.ok) return;
    const manifest = await response.json();
    for (const card of cards) {
      const entry = manifest.products?.[card.dataset.productId];
      if (!entry?.images?.length || card.querySelector('.cn-ai-gallery')) continue;
      const gallery = document.createElement('div');
      gallery.className = 'cn-ai-gallery';
      const heading = document.createElement('p');
      heading.className = 'cn-ai-gallery-title';
      heading.textContent = 'AI-generated illustrations';
      gallery.append(heading);
      const images = document.createElement('div');
      images.className = 'cn-ai-gallery-images';
      for (const item of entry.images) {
        const figure = document.createElement('figure');
        const image = document.createElement('img');
        image.src = item.src;
        image.alt = item.alt || 'AI-generated illustrative product scene';
        image.loading = 'lazy';
        const caption = document.createElement('figcaption');
        caption.textContent = item.kind === 'lifestyle-illustration' ? 'Lifestyle illustration' : 'Studio illustration';
        figure.append(image, caption);
        images.append(figure);
      }
      gallery.append(images);
      const disclaimer = document.createElement('p');
      disclaimer.className = 'cn-ai-gallery-disclaimer';
      disclaimer.textContent = entry.disclaimer || 'AI-generated illustration; not an exact product photograph.';
      gallery.append(disclaimer);
      const anchor = card.querySelector('.cn-card-image,.headphone-card-image');
      if (anchor) anchor.insertAdjacentElement('afterend', gallery);
      else card.prepend(gallery);
    }
  } catch (error) {
    console.warn('CompareNest generated image gallery unavailable:', error);
  }
})();
