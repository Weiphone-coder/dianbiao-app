// ============================================================
//  progress-bar.js — 识别进度条
// ============================================================

import store from '../state.js';

export function initProgressBar() {
  store.subscribe('progress', () => renderProgress());
  store.subscribe('processingStatus', () => renderProgress());
}

function renderProgress() {
  const progressBar = document.getElementById('progressBar');
  const progressInfo = document.getElementById('progressInfo');
  const progressWrap = document.getElementById('progressWrap');

  const progress = store.get('progress');
  const status = store.get('processingStatus');

  if (!progress || progress.total === 0) {
    if (progressWrap) progressWrap.style.display = 'none';
    return;
  }

  if (progressWrap) progressWrap.style.display = '';

  const pct = Math.round((progress.current / progress.total) * 100);

  if (progressBar) {
    progressBar.style.width = pct + '%';
  }
  if (progressInfo) {
    progressInfo.textContent = status || `${progress.current} / ${progress.total}`;
  }

  // 完成后自动隐藏
  if (progress.current >= progress.total && progress.total > 0) {
    setTimeout(() => {
      if (progressWrap) progressWrap.style.display = 'none';
    }, 3000);
  }
}

export function resetProgress() {
  store.set('progress', { current: 0, total: 0 });
  store.set('processingStatus', '');
}
