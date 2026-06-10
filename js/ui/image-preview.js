// ============================================================
//  image-preview.js — 大图预览 + 导航
// ============================================================

import store from '../state.js';

export function initImagePreview() {
  store.subscribe('currentImageIndex', () => renderPreview());
  store.subscribe('images', () => renderPreview());
  renderPreview();
}

export function renderPreview() {
  const images = store.get('images') || [];
  const currentIndex = store.get('currentImageIndex');

  console.log('renderPreview called: images=' + images.length + ', currentIndex=' + currentIndex);

  // 预览区
  const imgEl = document.getElementById('previewImg');
  const placeholder = document.getElementById('placeholder');

  if (images.length === 0 || currentIndex < 0 || currentIndex >= images.length) {
    // 空状态
    console.log('renderPreview: showing placeholder (images=' + images.length + ', idx=' + currentIndex + ')');
    if (imgEl) { imgEl.style.display = 'none'; imgEl.src = ''; }
    if (placeholder) placeholder.style.display = '';
    const area = document.getElementById('imageArea');
    if (area) area.classList.remove('has-image');
    updateNavButtons(0, 0);
    return;
  }

  const img = images[currentIndex];
  console.log('renderPreview: showing image, dataUrl length=' + (img && img.dataUrl ? img.dataUrl.length : 'null'));
  if (imgEl) {
    imgEl.src = img.dataUrl || '';
    imgEl.style.display = 'block';
  }
  if (placeholder) placeholder.style.display = 'none';
  const area = document.getElementById('imageArea');
  if (area) area.classList.add('has-image');

  updateNavButtons(currentIndex + 1, images.length);
}

function updateNavButtons(current, total) {
  const posLabel = document.getElementById('posLabel');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');

  if (posLabel) posLabel.textContent = total > 0 ? `${current} / ${total}` : '0 / 0';
  if (prevBtn) prevBtn.disabled = current <= 1;
  if (nextBtn) nextBtn.disabled = current >= total;
}

export function prevImage() {
  const currentIndex = store.get('currentImageIndex');
  if (currentIndex > 0) {
    store.set('currentImageIndex', currentIndex - 1);
  }
}

export function nextImage() {
  const images = store.get('images') || [];
  const currentIndex = store.get('currentImageIndex');
  if (currentIndex < images.length - 1) {
    store.set('currentImageIndex', currentIndex + 1);
  }
}
