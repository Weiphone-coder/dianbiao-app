// ============================================================
//  recognize.js — 图片页：缩略图列表 + 预览 + 模型选择 + 批量识别
// ============================================================

import store from '../state.js';
import { PROVIDERS, DEFAULT_PROMPT, FIELDS } from '../config.js';
import { initImageList } from './image-list.js';
import { initImagePreview, prevImage, nextImage } from './image-preview.js';
import { initProgressBar, resetProgress } from './progress-bar.js';
import { showToast } from './toast.js';
import { showModal, closeModal } from './modal.js';
import { saveResults } from '../store.js';
import { renderResultDetail, renderEditForm } from './result-card.js';
import { callAI, buildMessages } from '../providers.js';
import { compressImage, getBase64 } from '../image-utils.js';
import { exportCSV, exportJSON, exportTXT } from '../export.js';

export function initRecognize() {
  initImageList();
  initImagePreview();
  initProgressBar();
  populateProviderSelects();

  // 模型选择变更
  const modelSelect = document.getElementById('recogModelSelect');
  if (modelSelect) {
    modelSelect.addEventListener('change', () => {
      store.set('model', modelSelect.value);
    });
  }

  // 批量识别按钮
  const startBtn = document.getElementById('startRecogBtn');
  if (startBtn) {
    startBtn.addEventListener('click', startBatchRecognition);
  }

  // 预览导航按钮
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  if (prevBtn) prevBtn.addEventListener('click', prevImage);
  if (nextBtn) nextBtn.addEventListener('click', nextImage);

  // 当前结果展示区编辑/保存
  store.subscribe('results', updateCurrentResultDisplay);
}

function populateProviderSelects() {
  const names = Object.keys(PROVIDERS);
  const recogSel = document.getElementById('recogProviderSelect');

  if (recogSel) {
    recogSel.innerHTML = names.map(n => `<option value="${n}" ${n === store.get('provider') ? 'selected' : ''}>${n}</option>`).join('');
    recogSel.addEventListener('change', () => {
      store.set('provider', recogSel.value);
      store.set('model', PROVIDERS[recogSel.value].defaultModel);
      updateModelSelect();
    });
  }

  updateModelSelect();
}

function updateModelSelect() {
  const sel = document.getElementById('recogModelSelect');
  if (!sel) return;
  const provider = store.get('provider');
  const p = PROVIDERS[provider];
  if (!p) return;
  const currentModel = store.get('model');
  sel.innerHTML = p.models.map(m => `<option value="${m}" ${m === currentModel ? 'selected' : ''}>${m}</option>`).join('');
}

// ── 批量识别 ──

async function startBatchRecognition() {
  if (store.get('isProcessing')) return;

  const images = store.get('images') || [];
  if (!images.length) {
    showToast('请先添加图片');
    return;
  }

  const provider = store.get('provider');
  const apiKeys = store.get('apiKeys') || {};
  if (!apiKeys[provider]) {
    showToast('请先在设置中配置API Key');
    return;
  }

  store.set('isProcessing', true);
  store.set('progress', { current: 0, total: images.length });
  store.set('processingStatus', '准备中...');

  const startBtn = document.getElementById('startRecogBtn');
  if (startBtn) { startBtn.disabled = true; startBtn.innerHTML = '<span class="spinner"></span> 识别中...'; }

  let success = 0;
  const results = store.get('results') || [];
  const promptEl = document.getElementById('settingsPromptEditor');
  const prompt = promptEl ? promptEl.value : DEFAULT_PROMPT;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    store.set('processingStatus', `正在识别 ${i + 1}/${images.length}: ${img.name}`);
    store.set('progress', { current: i + 1, total: images.length });

    try {
      // 压缩
      const compressed = await compressImage(img.dataUrl);
      const base64 = getBase64(compressed);

      const messages = buildMessages(base64, prompt);
      const result = await callAI(
        messages,
        provider,
        store.get('model'),
        store.get('apiKeys'),
        store.get('secretKeys'),
        store.get('apiUrls')
      );

      // 构建结果记录
      const record = {
        id: Date.now() + i,
        imageId: img.id,
        fileName: img.name,
        timestamp: new Date().toISOString(),
        meter_number: result.meter_number || '',
        current_ampere: result.current_ampere || '',
        current_voltage: result.current_voltage || '',
        current_kwh: result.current_kwh || '',
        manufacture_date: result.manufacture_date || '',
        manufacturer: result.manufacturer || '',
        confidence: result.confidence || '中',
        raw_observations: result.raw_observations || '',
        imageData: img.dataUrl,
      };

      results.unshift(record);
      store.set('results', [...results]);
      success++;
    } catch (err) {
      console.error(`识别失败 [${img.name}]:`, err);
      const record = {
        id: Date.now() + i,
        imageId: img.id,
        fileName: img.name,
        timestamp: new Date().toISOString(),
        meter_number: '', current_ampere: '', current_voltage: '',
        current_kwh: '', manufacture_date: '', manufacturer: '',
        confidence: '失败',
        raw_observations: `识别失败: ${err.message}`,
        imageData: img.dataUrl,
      };
      results.unshift(record);
      store.set('results', [...results]);
    }
  }

  store.set('isProcessing', false);
  store.set('processingStatus', `识别完成！成功: ${success}/${images.length}`);
  store.set('progress', { current: images.length, total: images.length });

  if (startBtn) { startBtn.disabled = false; startBtn.innerHTML = '▶ 批量识别'; }

  // 持久化保存（含图片淘汰）
  saveResults();

  showToast(`识别完成！成功 ${success}/${images.length}`);
}

// ── 当前图片识别结果显示 ──

function updateCurrentResultDisplay() {
  const container = document.getElementById('recogCurrentResult');
  if (!container) return;

  const currentIndex = store.get('currentImageIndex');
  if (currentIndex < 0) { container.style.display = 'none'; return; }

  const images = store.get('images') || [];
  const img = images[currentIndex];
  if (!img) { container.style.display = 'none'; return; }

  // 查找是否有对应识别结果
  const results = store.get('results') || [];
  const result = results.find(r => r.imageId === img.id);
  if (!result) { container.style.display = 'none'; return; }

  container.style.display = '';

  // 渲染结果
  const grid = document.getElementById('currentResultGrid');
  const obs = document.getElementById('currentResultObs');

  if (grid) {
    grid.innerHTML = FIELDS.map(f => {
      const val = result[f.key] || '';
      let cls = '';
      if (f.key === 'confidence') {
        if (val === '高' || val === '人工') cls = 'tag-success';
        else if (val === '中') cls = 'tag-warn';
        else if (val === '低' || val === '失败') cls = 'tag-error';
      }
      return `<div class="detail-item"><div class="dl">${f.label}</div><div class="dv">${cls ? `<span class="tag ${cls}">${val}</span>` : val || '-'}</div></div>`;
    }).join('');
  }

  if (obs) {
    if (result.raw_observations) {
      obs.textContent = '📝 ' + result.raw_observations;
      obs.style.display = '';
    } else {
      obs.style.display = 'none';
    }
  }
}

// ── 窗口级函数供 result-card onclick 使用 ──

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
  const editFields = [...FIELDS.filter(f => f.key !== 'confidence'), { key: 'fileName', label: '文件名' }];

  for (const f of editFields) {
    const el = document.getElementById(`edit_${f.key}`);
    if (el) r[f.key] = el.value;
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
