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
import { callDualAI, buildMessages } from '../providers.js';
import { compressImage, getBase64 } from '../image-utils.js';
import { exportCSV, exportJSON, exportTXT, appendToLocalExcel } from '../export.js';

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

  // 获取校验模型配置
  const verifierProvider = store.get('verifierProvider');
  const verifierModel = store.get('verifierModel');

  store.set('isProcessing', true);
  store.set('progress', { current: 0, total: images.length * 2 }); // 每个图片两个模型
  store.set('processingStatus', '准备中...');

  const startBtn = document.getElementById('startRecogBtn');
  if (startBtn) { startBtn.disabled = true; startBtn.innerHTML = '<span class="spinner"></span> 双模型识别中...'; }

  let success = 0;
  let voteConsistentCount = 0;
  const results = store.get('results') || [];
  const promptEl = document.getElementById('settingsPromptEditor');
  const prompt = promptEl ? promptEl.value : DEFAULT_PROMPT;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    store.set('processingStatus', `[${i + 1}/${images.length}] ${img.name} — 主模型识别中...`);
    store.set('progress', { current: i * 2 + 1, total: images.length * 2 });

    try {
      // 压缩
      const compressed = await compressImage(img.dataUrl);
      const base64 = getBase64(compressed);
      const messages = buildMessages(base64, prompt);

      // 更新状态：副模型同步识别
      store.set('processingStatus', `[${i + 1}/${images.length}] ${img.name} — 副模型校验中...`);
      store.set('progress', { current: i * 2 + 2, total: images.length * 2 });

      // 双模型并行调用
      const dualResult = await callDualAI(
        messages,
        provider,
        store.get('model'),
        verifierProvider,
        verifierModel,
        store.get('apiKeys'),
        store.get('secretKeys'),
        store.get('apiUrls')
      );

      const primary = dualResult.primary;
      const vote = dualResult.vote;

      // 根据投票结果判定置信度
      let confidence;
      if (vote.consistent === true) {
        confidence = '高';
        voteConsistentCount++;
      } else if (vote.consistent === false) {
        confidence = '低';
      } else {
        // 副模型未参与
        confidence = primary?.confidence || '中';
      }

      // 构建结果记录（含双模型数据）
      const record = {
        id: Date.now() + i,
        imageId: img.id,
        fileName: img.name,
        timestamp: new Date().toISOString(),
        meter_number: primary?.meter_number || '',
        current_ampere: primary?.current_ampere || '',
        current_voltage: primary?.current_voltage || '',
        current_kwh: primary?.current_kwh || '',
        manufacture_date: primary?.manufacture_date || '',
        manufacturer: primary?.manufacturer || '',
        confidence,
        raw_observations: primary?.raw_observations || '',
        imageData: img.dataUrl,
        // 双模型扩展字段
        verifierResult: dualResult.verifier,
        voteConsistent: vote.consistent,
        voteSummary: vote.summary,
        voteDetails: vote.details,
        verifierProvider,
        verifierModel,
      };

      results.unshift(record);
      store.set('results', [...results]);
      success++;

      // COS 自动上传（若已配置）：将识别结果以 TXT 形式上传到云端 pending/
      // 不上传照片到 COS（节省流量），仅上传 TXT 记录
      try {
        const { initCOS, batchUploadToCOS, isCosConfigured } = await import('../cos.js');
        if (isCosConfigured()) {
          const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
          initCOS({
            bucket: settings.cosBucket || undefined,
            region: settings.cosRegion || undefined,
            secretId: settings.cosSecretId || undefined,
            secretKey: settings.cosSecretKey || undefined,
          });
          const phoneNumber = settings.phoneNumber || store.get('cosConfig.phoneNumber') || 'default';
          // 只上传 TXT 记录（不含图片），减少流量消耗
          const recordWithoutImage = { ...record, imageData: null };
          await batchUploadToCOS([recordWithoutImage], phoneNumber);
          record._cosUploaded = true;
        }
      } catch (e) { console.warn('COS 自动上传失败:', e); }

      // 自动追加到本地 Excel
      try { appendToLocalExcel(record); } catch (e) { console.warn('Excel追加失败:', e); }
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
        verifierResult: null,
        voteConsistent: null,
        voteSummary: err.message,
      };
      results.unshift(record);
      store.set('results', [...results]);
    }
  }

  store.set('isProcessing', false);
  const voteInfo = verifierProvider ? ` | 双模型一致: ${voteConsistentCount}` : '';
  store.set('processingStatus', `识别完成！成功: ${success}/${images.length}${voteInfo}`);
  store.set('progress', { current: images.length * 2, total: images.length * 2 });

  if (startBtn) { startBtn.disabled = false; startBtn.innerHTML = '▶ 批量识别'; }

  // 持久化保存（含图片淘汰）
  saveResults();

  const msg = verifierProvider
    ? `完成 ${success}/${images.length} | 双模型一致 ${voteConsistentCount} 张`
    : `识别完成！成功 ${success}/${images.length}`;
  showToast(msg);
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
    const parts = [];
    if (result.voteSummary) {
      const voteIcon = result.voteConsistent === true ? '✅' : result.voteConsistent === false ? '⚠️' : 'ℹ️';
      parts.push(voteIcon + ' ' + result.voteSummary);
    }
    if (result.raw_observations) {
      parts.push('📝 ' + result.raw_observations);
    }
    if (parts.length) {
      obs.innerHTML = parts.join('<br>');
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
