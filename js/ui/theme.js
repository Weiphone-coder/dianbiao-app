// ============================================================
//  theme.js — 暗色/亮色切换
// ============================================================

import { STORAGE_KEYS } from '../config.js';
import store from '../state.js';

export function applyTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  const theme = saved || 'light';
  store.set('theme', theme);
  if (theme === 'dark') {
    document.body.classList.add('dark');
  } else {
    document.body.classList.remove('dark');
  }
}

export function toggleTheme() {
  const isDark = document.body.classList.contains('dark');
  if (isDark) {
    document.body.classList.remove('dark');
    localStorage.setItem(STORAGE_KEYS.THEME, 'light');
    store.set('theme', 'light');
  } else {
    document.body.classList.add('dark');
    localStorage.setItem(STORAGE_KEYS.THEME, 'dark');
    store.set('theme', 'dark');
  }
}
