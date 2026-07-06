// ============================================================
//  nav.js — 底部 Tab 导航 + 页面切换
// ============================================================

import store from '../state.js';

export function initNav() {
  store.subscribe('results', () => updateResultBadge());
  updateResultBadge();
}

export function switchPage(name) {
  // 页面切换
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const pageMap = { recog: 'pageImages', images: 'pageImages', results: 'pageResults', query: 'pageQuery', settings: 'pageSettings' };
  const pageId = pageMap[name] || `page${name.charAt(0).toUpperCase() + name.slice(1)}`;
  const page = document.getElementById(pageId);
  if (page) page.classList.add('active');

  // 导航高亮
  document.querySelectorAll('.nav button').forEach(b => b.classList.remove('active'));
  // 通过 data-tab 属性匹配
  const btn = document.querySelector(`.nav button[data-tab="${name}"]`);
  if (btn) btn.classList.add('active');

  // 对于旧版按钮文本匹配作为后备
  if (!btn) {
    document.querySelectorAll('.nav button').forEach(b => {
      const tabMap = { '图片': 'images', '结果': 'results', '设置': 'settings', '识别': 'recog' };
      const text = b.textContent.trim();
      for (const [key, val] of Object.entries(tabMap)) {
        if (text.includes(key) && val === name) {
          b.classList.add('active');
        }
      }
    });
  }
}

export function updateResultBadge() {
  const badge = document.getElementById('resultBadge');
  if (!badge) return;
  const results = store.get('results') || [];
  const count = results.length;
  if (count > 0) {
    badge.textContent = count > 99 ? '99+' : count;
    badge.style.display = '';
  } else {
    badge.style.display = 'none';
  }
}
