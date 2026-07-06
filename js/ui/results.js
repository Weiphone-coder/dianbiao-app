// ============================================================
//  results.js — 结果页：搜索 + 排序 + 列表 + 编辑/删除/导出
// ============================================================

import store from '../state.js';
import { SORT_OPTIONS } from '../config.js';
import { renderResultCard, renderResultDetail, renderEditForm, renderExportModal } from './result-card.js';
import { showToast } from './toast.js';
import { showModal, closeModal } from './modal.js';
import { saveResults, getUnsyncedRecords, saveCosSyncState } from '../store.js';
import { exportCSV, exportJSON, exportTXT, downloadLocalExcel, getExcelRecordCount } from '../export.js';
import { initCOS, batchUploadToCOS, isCosConfigured } from '../cos.js';
import { renderHistoryModal, initHistoryQuery } from './history.js';

export function initResults() {
  // 搜索输入
  const searchInput = document.getElementById('resultsSearch');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      store.set('searchQuery', searchInput.value);
    });
  }

  // 排序下拉
  const sortSelect = document.getElementById('resultsSort');
  if (sortSelect) {
    sortSelect.innerHTML = SORT_OPTIONS.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
    sortSelect.addEventListener('change', () => {
      store.set('sortField', sortSelect.value);
    });
  }

  // Excel 下载按钮
  const excelBtn = document.getElementById('resultsExcelDownload');
  if (excelBtn) {
    excelBtn.addEventListener('click', () => {
      const count = getExcelRecordCount();
      if (count === 0) { showToast('暂无 Excel 数据'); return; }
      downloadLocalExcel();
      showToast(`已下载 Excel（${count} 条记录）`);
    });
  }

  // COS 上传按钮
  const cosUploadBtn = document.getElementById('resultsCosUploadBtn');
  if (cosUploadBtn) {
    cosUploadBtn.addEventListener('click', async () => {
      if (!isCosConfigured()) {
        showToast('请先在设置中配置 COS（Bucket + SecretId/SecretKey）');
        return;
      }

      const records = getUnsyncedRecords();
      if (!records.length) {
        showToast('没有待上传的记录');
        return;
      }

      cosUploadBtn.disabled = true;
      const origText = cosUploadBtn.textContent;

      try {
        const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
        initCOS({
          bucket: settings.cosBucket || undefined,
          region: settings.cosRegion || undefined,
          secretId: settings.cosSecretId || undefined,
          secretKey: settings.cosSecretKey || undefined,
        });

        const phoneNumber = settings.phoneNumber || 'unknown';

        cosUploadBtn.textContent = '⏳ 上传中...';
        const result = await batchUploadToCOS(records, phoneNumber, (cur, total) => {
          cosUploadBtn.textContent = `⏳ ${cur}/${total}`;
        });

        showToast(`上传完成: ${result.success} 成功, ${result.failed} 失败`);

        // 标记已上传
        const syncState = store.get('cosSyncState') || { lastUploadTs: null, uploadedIds: [] };
        syncState.uploadedIds = [...new Set([...syncState.uploadedIds, ...records.map(r => r.id)])];
        syncState.lastUploadTs = new Date().toISOString();
        saveCosSyncState(syncState);

        _updateSyncBadge();
      } catch (err) {
        // 捕获详细错误信息用于调试
        const errInfo = {
          time: new Date().toISOString(),
          message: err.message || String(err),
          code: err.code || err.statusCode || '',
          error: err.error || '',
          stack: (err.stack || '').slice(0, 500),
          cosBucket: settings.cosBucket || 'default',
          cosRegion: settings.cosRegion || 'default',
        };
        try {
          localStorage.setItem('_meter_cos_last_error', JSON.stringify(errInfo));
        } catch (e) { /* ignore */ }
        console.error('COS upload error:', errInfo);
        showToast(`COS 上传失败: ${err.message}`);
      } finally {
        cosUploadBtn.disabled = false;
        cosUploadBtn.textContent = origText;
      }
    });
  }

  // 历史查询按钮（COS + sql.js 离线查询，无需后端运行）
  const historyBtn = document.getElementById('resultsHistoryBtn');
  if (historyBtn) {
    historyBtn.addEventListener('click', () => {
      if (!isCosConfigured()) {
        showToast('请先在设置中配置 COS（Bucket + SecretId/SecretKey）');
        return;
      }
      showModal(renderHistoryModal());
      setTimeout(() => initHistoryQuery(), 100);
    });
  }

  // 更新 COS 同步状态徽章
  _updateSyncBadge();

  // 导出按钮
  const exportBtn = document.getElementById('resultsExport');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const results = store.get('results') || [];
      if (!results.length) { showToast('没有可导出的数据'); return; }
      showModal(renderExportModal(results.length));
    });
  }

  // 清空按钮
  const clearBtn = document.getElementById('resultsClear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const results = store.get('results') || [];
      if (!results.length) return;
      showModal(`
        <div class="modal-title">确认清空</div>
        <div class="confirm-text">确定要清空所有识别记录吗？此操作不可撤销。</div>
        <div class="modal-actions">
          <button class="btn btn-outline" onclick="window.closeModal()">取消</button>
          <button class="btn btn-danger" onclick="window._confirmClearAll()">清空全部</button>
        </div>
      `);
    });
  }

  // 订阅结果变化
  store.subscribe('results', () => renderResultsList());
  store.subscribe('searchQuery', () => renderResultsList());
  store.subscribe('sortField', () => renderResultsList());

  renderResultsList();
}

export function renderResultsList() {
  const container = document.getElementById('resultsList');
  const empty = document.getElementById('resultsEmpty');
  const count = document.getElementById('resultCount');

  if (!container) return;

  let results = store.get('results') || [];

  // 搜索过滤
  const query = (store.get('searchQuery') || '').toLowerCase();
  if (query) {
    results = results.filter(r => {
      return (
        (r.fileName || '').toLowerCase().includes(query) ||
        (r.meter_number || '').toLowerCase().includes(query) ||
        (r.manufacturer || '').toLowerCase().includes(query)
      );
    });
  }

  // 排序
  const sortField = store.get('sortField');
  if (sortField) {
    results.sort((a, b) => {
      const va = a[sortField] || '';
      const vb = b[sortField] || '';
      // 尝试数值排序
      const na = parseFloat(va);
      const nb = parseFloat(vb);
      if (!isNaN(na) && !isNaN(nb)) return nb - na;
      return String(vb).localeCompare(String(va));
    });
  }

  if (count) count.textContent = results.length;

  if (results.length === 0) {
    container.innerHTML = '';
    if (empty) empty.style.display = '';
    return;
  }
  if (empty) empty.style.display = 'none';

  container.innerHTML = results.map((r, idx) => renderResultCard(r, idx)).join('');
}

// ── 窗口级函数 ──

window._showResultDetail = function (idx) {
  const results = store.get('results') || [];
  if (idx < 0 || idx >= results.length) return;
  showModal(renderResultDetail(results[idx], idx));
};

window._startEditResult = function (idx) {
  const results = store.get('results') || [];
  if (idx < 0 || idx >= results.length) return;
  showModal(renderEditForm(results[idx], idx));
};

window._confirmEdit = function (idx) {
  const results = store.get('results') || [];
  if (idx < 0 || idx >= results.length) return;

  const r = results[idx];
  const fileNameEl = document.getElementById('edit_fileName');
  if (fileNameEl) r.fileName = fileNameEl.value;

  const editFields = ['meter_number', 'current_ampere', 'current_voltage', 'current_kwh', 'manufacture_date', 'manufacturer'];
  for (const key of editFields) {
    const el = document.getElementById(`edit_${key}`);
    if (el) r[key] = el.value;
  }
  r.confidence = '人工';

  results[idx] = r;
  store.set('results', results);
  saveResults();
  closeModal();
  showToast('已人工修正');
};

window._deleteResult = function (idx) {
  showModal(`
    <div class="modal-title">确认删除</div>
    <div class="confirm-text">确定要删除这条识别记录吗？此操作不可撤销。</div>
    <div class="modal-actions">
      <button class="btn btn-outline" onclick="window.closeModal()">取消</button>
      <button class="btn btn-danger" onclick="window._confirmDelete(${idx})">🗑 删除</button>
    </div>
  `);
};

window._deleteResultFromDetail = function (idx) {
  closeModal();
  setTimeout(() => window._deleteResult(idx), 300);
};

window._confirmDelete = function (idx) {
  const results = store.get('results') || [];
  results.splice(idx, 1);
  store.set('results', results);
  saveResults();
  closeModal();
  showToast('已删除');
};

window._confirmClearAll = function () {
  store.set('results', []);
  saveResults();
  closeModal();
  showToast('已清空全部记录');
};

// ── COS 同步状态徽章 ──

function _updateSyncBadge() {
  const badge = document.getElementById('cosSyncBadge');
  if (!badge) return;

  if (!isCosConfigured()) {
    badge.style.display = 'none';
    return;
  }

  const unsynced = getUnsyncedRecords();
  if (unsynced.length > 0) {
    badge.textContent = `${unsynced.length} 条待上传`;
    badge.style.display = '';
    badge.style.color = 'var(--warn)';
  } else {
    badge.textContent = '☁ 已同步';
    badge.style.display = '';
    badge.style.color = 'var(--success)';
  }
}

window._doExport = function (format) {
  closeModal();
  const results = store.get('results') || [];
  switch (format) {
    case 'csv': exportCSV(results); break;
    case 'json': exportJSON(results); break;
    case 'txt':
      exportTXT(results, { provider: store.get('provider'), model: store.get('model') });
      break;
  }
  showToast('导出成功');
};
