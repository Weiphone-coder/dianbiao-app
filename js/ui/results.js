// ============================================================
//  results.js — 结果页：搜索 + 排序 + 列表 + 编辑/删除/导出
// ============================================================

import store from '../state.js';
import { SORT_OPTIONS } from '../config.js';
import { renderResultCard, renderResultDetail, renderEditForm, renderExportModal } from './result-card.js';
import { showToast } from './toast.js';
import { showModal, closeModal } from './modal.js';
import { saveResults } from '../store.js';
import { exportCSV, exportJSON, exportTXT, downloadLocalExcel, getLocalExcelBase64, clearLocalExcel, getExcelRecordCount } from '../export.js';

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

  // 上传按钮
  const uploadBtn = document.getElementById('resultsUpload');
  if (uploadBtn) {
    uploadBtn.addEventListener('click', () => {
      const base64 = getLocalExcelBase64();
      if (!base64) { showToast('暂无 Excel 数据可上传'); return; }
      const serverUrl = store.get('serverUrl') || '';
      if (!serverUrl) { showToast('请先在设置中配置服务器地址'); return; }

      uploadBtn.disabled = true;
      uploadBtn.textContent = '⏳ 上传中...';

      fetch(`${serverUrl}/api/records/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ excel_data: base64, filename: '电表识别记录.xlsx' }),
      })
        .then(resp => resp.json())
        .then(data => {
          if (data.ok) {
            showToast(`上传成功！${data.count || ''} 条记录已同步`);
          } else {
            showToast(`上传失败: ${data.error || '未知错误'}`);
          }
        })
        .catch(err => {
          showToast(`上传失败: ${err.message}`);
        })
        .finally(() => {
          uploadBtn.disabled = false;
          uploadBtn.textContent = '☁ 上传';
        });
    });
  }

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
