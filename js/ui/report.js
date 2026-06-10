// ============================================================
//  report.js — ASCII 表格格式报告预览
// ============================================================

import { generateReport } from '../export.js';
import store from '../state.js';

export function initReport() {
  store.subscribe('results', () => renderReport());
}

export function renderReport() {
  const container = document.getElementById('reportText');
  if (!container) return;

  const results = store.get('results') || [];
  const providerInfo = {
    provider: store.get('provider'),
    model: store.get('model'),
  };

  container.textContent = generateReport(results, providerInfo);
}
