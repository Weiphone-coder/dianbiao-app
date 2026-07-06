// ============================================================
//  app.js — v3.1 启动引导
// ============================================================

import store from './state.js';
import { DEFAULT_PROMPT, PROVIDERS } from './config.js';
import { loadSettings, loadResults, loadCosSyncState } from './store.js';
import { applyTheme, toggleTheme } from './ui/theme.js';
import { initModal, closeModal } from './ui/modal.js';
import { initNav, switchPage } from './ui/nav.js';
import { initRecognize } from './ui/recognize.js';
import { initResults } from './ui/results.js';
import { initSettings } from './ui/settings.js';
import { initReport } from './ui/report.js';
import { initQuery } from './ui/query.js';
import { showToast } from './ui/toast.js';

// ── 初始化 ──

function init() {
  // 1. 加载持久化数据
  loadSettings();
  loadResults();
  loadCosSyncState();

  // 2. 应用主题
  applyTheme();

  // 3. 初始化 Modal
  initModal();

  // 4. 初始化各页面
  initNav();
  initRecognize();
  initResults();
  initSettings();
  initReport();

  // 5. 设置默认提示词（如果旧版设置中没有）
  const promptEl = document.getElementById('settingsPromptEditor');
  if (promptEl && promptEl.value === '请仔细分析这张电表图片...') {
    promptEl.value = DEFAULT_PROMPT;
  }

  // 6. 注册 Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// ── 窗口级全局函数（立即赋值，不等 DOMContentLoaded）──

window._toggleTheme = function () {
  toggleTheme();
  const btn = document.getElementById('themeBtn');
  const theme = store.get('theme');
  if (btn) btn.textContent = theme === 'dark' ? '🌓' : '🌓';
};

window._clearCurrent = function () {
  store.set('images', []);
  store.set('currentImageIndex', -1);
  showToast('已清空当前图片');
};

window.closeModal = closeModal;

// ── 启动 ──

let _booted = false;
let _queryInited = false;

function boot() {
  if (_booted) return;
  _booted = true;

  // 导航按钮点击
  document.querySelectorAll('.nav button[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchPage(btn.dataset.tab);
      // 首次切换到查询页时初始化
      if (btn.dataset.tab === 'query' && !_queryInited) {
        _queryInited = true;
        initQuery();
      }
    });
  });
  init();
}

document.addEventListener('DOMContentLoaded', boot);

// 捆绑模式保底：如果 DOM 已就绪（同步脚本场景），直接执行
if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setTimeout(boot, 0);
}
