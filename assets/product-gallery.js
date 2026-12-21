(function () {
  const processed = new WeakSet();
  function makeSlide(src, alt, className, detailUrl) {
    const figure = document.createElement('figure');
    figure.className = 'cn-gallery-slide' + (className ? ' ' + className : '');
    const image = document.createElement('img');
    image.src = src; image.alt = alt || 'Product image';
    image.loading = 'lazy'; image.decoding = 'async';
    if (detailUrl) {
      const link = document.createElement('a');
      link.className = 'cn-gallery-image-link';
      link.href = detailUrl;
      link.setAttribute('aria-label', 'Open product details');
      link.append(image);
      figure.append(link);
    } else {
      figure.append(image);
    }
    return figure;
  }
  function setDetailLink(card) {
    if (!card.classList.contains('cn-card') || card.dataset.detailLinkReady === 'true') return;
    const id = card.dataset.productId;
    if (!id) return;
    const path = location.pathname.toLowerCase();
    const category = path.includes('/category/beauty') ? 'beauty'
      : path.includes('/category/fitness') ? 'fitness'
      : path.includes('/category/home-kitchen') ? 'home-kitchen' : '';
    if (!category) return;
    const url = '/product/?category=' + encodeURIComponent(category) + '&id=' + encodeURIComponent(id);
    card.dataset.detailUrl = url;
    const heading = card.querySelector('.cn-card-top h2');
    if (heading && !heading.querySelector('a')) {
      const link = document.createElement('a');
      link.className = 'cn-product-title-link';
      link.href = url;
      link.textContent = heading.textContent;
      heading.replaceChildren(link);
    }
    const body = card.querySelector('.cn-card-body');
    if (body && !body.querySelector('.cn-card-details-link')) {
      const link = document.createElement('a');
      link.className = 'cn-card-details-link';
      link.href = url;
      link.textContent = 'View details and specifications';
      body.append(link);
    }
    const image = card.querySelector('.cn-card-image');
    if (image && !image.matches('a')) image.dataset.detailUrl = url;
    card.dataset.detailLinkReady = 'true';
  }
  function enhance(card) {
    setDetailLink(card);
    if (processed.has(card) || card.querySelector('.cn-product-gallery')) return;
    const id = card.dataset.productId;
    const entry = window.__cnImageManifest?.products?.[id];
    if (!entry?.images?.length) return;
    const frame = card.querySelector('.cn-card-image,.headphone-card-image');
    const original = frame?.querySelector('img');
    if (!frame || !original) return;
    const gallery = document.createElement('section');
    gallery.className = 'cn-product-gallery';
    gallery.setAttribute('aria-label', 'Product image gallery');
    const viewport = document.createElement('div');
    viewport.className = 'cn-product-gallery-viewport';
    viewport.tabIndex = 0; viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', 'Swipe left or right to view product images');
    const detailUrl = card.dataset.detailUrl || (frame.matches('a[href]') ? frame.href : '');
    const slides = [makeSlide(original.currentSrc || original.src, original.alt, 'cn-gallery-original', detailUrl),
      ...entry.images.slice(0, 2).map(item => makeSlide(item.src, item.alt || 'Product image', 'cn-gallery-illustration', detailUrl))];
    slides.forEach(slide => viewport.append(slide)); gallery.append(viewport);
    const dots = document.createElement('div'); dots.className = 'cn-gallery-dots';
    dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', 'Choose product image');
    const buttons = slides.map((slide,index) => {
      const dot=document.createElement('button');dot.type='button';
      dot.className='cn-gallery-dot'+(index===0?' is-active':'');
      dot.setAttribute('aria-label','Show image '+(index+1)+' of '+slides.length);
      dot.setAttribute('aria-pressed',index===0?'true':'false');
      dot.addEventListener('click',()=>viewport.scrollTo({left:index*viewport.clientWidth,behavior:'smooth'}));
      dots.append(dot);return dot;
    });
    gallery.append(dots);
    let scheduled=false;
    viewport.addEventListener('scroll',()=>{
      if(scheduled)return;scheduled=true;
      requestAnimationFrame(()=>{
        const width=viewport.clientWidth||1;
        const active=Math.max(0,Math.min(slides.length-1,Math.round(viewport.scrollLeft/width)));
        buttons.forEach((dot,i)=>{const on=i===active;dot.classList.toggle('is-active',on);dot.setAttribute('aria-pressed',on?'true':'false');});
        scheduled=false;
      });
    },{passive:true});
    frame.replaceWith(gallery);processed.add(card);
  }
  function enhanceAll(root=document){
    if (root.matches?.('.cn-card[data-product-id],.headphone-card[data-product-id]')) enhance(root);
    root.querySelectorAll?.('.cn-card[data-product-id],.headphone-card[data-product-id]').forEach(enhance);
  }
  enhanceAll();
  const compareToggle = document.getElementById('cn-compare-mode');
  const compareGrid = document.getElementById('cn-grid');
  const selectedCount = document.getElementById('cn-selected-count');
  function selectedIds(){ return [...document.querySelectorAll('[data-compare-id]:checked')].map(input=>input.dataset.compareId); }
  function syncCompareMode(){
    if(!compareToggle||!compareGrid)return;
    compareGrid.classList.toggle('is-compare-mode',compareToggle.checked);
    if(selectedCount){const count=selectedIds().length;selectedCount.textContent=compareToggle.checked?(count+' selected · choose 2–4 products.'): 'Browse products, or switch on Compare to select models.';}
  }
  if(compareToggle){
    compareToggle.addEventListener('change',()=>{
      syncCompareMode();
      const ids=selectedIds();
      if(compareToggle.checked&&ids.length>=2&&ids.length<=4)location.href='/compare/?products='+encodeURIComponent(ids.join(','));
    });
    document.addEventListener('change',event=>{
      if(!event.target.matches('[data-compare-id]'))return;
      const ids=selectedIds();
      if(compareToggle.checked&&ids.length>=2&&ids.length<=4)location.href='/compare/?products='+encodeURIComponent(ids.join(','));
      else syncCompareMode();
    });
    syncCompareMode();
  }
  fetch('/data/generated-image-manifest.json',{cache:'no-store'})
    .then(response=>response.ok?response.json():null)
    .then(manifest=>{
      window.__cnImageManifest=manifest;
      if(!manifest)return;
      enhanceAll();
      const observer=new MutationObserver(records=>{
        for(const record of records)for(const node of record.addedNodes){
          if(node.nodeType!==1)continue;
          if(node.matches?.('.cn-card[data-product-id],.headphone-card[data-product-id]'))enhance(node);
          enhanceAll(node);
        }
      });
      observer.observe(document.documentElement,{childList:true,subtree:true});
    })
    .catch(error=>console.warn('CompareNest product gallery unavailable:',error));
})();