// ============================================================
//  settings.js — 设置页：提供商/API Key/提示词
// ============================================================

import store from '../state.js';
import { PROVIDERS, DEFAULT_PROMPT, VERIFIER_DEFAULTS } from '../config.js';
import { saveSettings as persistSettings, loadSettings } from '../store.js';
import { showToast } from './toast.js';

export function initSettings() {
  populateProviderSelect();
  renderProviderFields();
  renderVerifierFields();
  loadPrompt();
}

function populateProviderSelect() {
  const sel = document.getElementById('settingsProviderSelect');
  if (!sel) return;

  const names = Object.keys(PROVIDERS);
  sel.innerHTML = names.map(n => `<option value="${n}" ${n === store.get('provider') ? 'selected' : ''}>${n}</option>`).join('');

  sel.addEventListener('change', () => {
    const provider = sel.value;
    store.set('provider', provider);
    store.set('model', PROVIDERS[provider].defaultModel);

    // 同步识别页的选择器
    const recogSel = document.getElementById('recogProviderSelect');
    if (recogSel) recogSel.value = provider;
    const recogModel = document.getElementById('recogModelSelect');
    if (recogModel) {
      recogModel.innerHTML = PROVIDERS[provider].models.map(m => `<option value="${m}">${m}</option>`).join('');
      recogModel.value = PROVIDERS[provider].defaultModel;
    }
    store.set('model', PROVIDERS[provider].defaultModel);

    renderProviderFields();
    persistAll();
  });
}

function renderProviderFields() {
  const container = document.getElementById('providerSettingsFields');
  if (!container) return;

  const provider = store.get('provider');
  const p = PROVIDERS[provider];
  if (!p) return;

  const apiKeys = store.get('apiKeys') || {};
  const secretKeys = store.get('secretKeys') || {};
  const apiUrls = store.get('apiUrls') || {};
  const currentKey = apiKeys[provider] || '';
  const currentSecret = secretKeys[provider] || '';
  const currentUrl = apiUrls[provider] || p.apiUrl;
  const currentModel = store.get('model') || p.defaultModel;

  let html = `<div class="form-group">
    <label>API Key</label>
    <input type="password" id="settingsApiKey" value="${escapeHtml(currentKey)}" placeholder="输入API Key" onchange="window._onSettingsChange()">
  </div>`;

  if (p.needsSecret) {
    html += `<div class="form-group">
      <label>Secret Key</label>
      <input type="password" id="settingsSecretKey" value="${escapeHtml(currentSecret)}" placeholder="输入Secret Key" onchange="window._onSettingsChange()">
    </div>`;
  }

  if (p.customUrl) {
    html += `<div class="form-group">
      <label>API 地址</label>
      <input type="url" id="settingsApiUrl" value="${escapeHtml(currentUrl)}" placeholder="${escapeHtml(p.apiUrl)}" onchange="window._onSettingsChange()">
    </div>`;
  }

  html += `<div class="form-group">
    <label>模型版本</label>
    <select id="settingsModelSelect" onchange="window._onSettingsChange()">
      ${p.models.map(m => `<option value="${m}" ${m === currentModel ? 'selected' : ''}>${m}</option>`).join('')}
    </select>
  </div>`;

  container.innerHTML = html;
}

function loadPrompt() {
  try {
    const saved = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    const promptEl = document.getElementById('settingsPromptEditor');
    if (promptEl && saved.prompt) {
      promptEl.value = saved.prompt;
    }
    // 加载校验模型配置
    const verifierProv = document.getElementById('settingsVerifierProvider');
    if (verifierProv && saved.verifierProvider) {
      verifierProv.value = saved.verifierProvider;
      updateVerifierModelSelect();
    }
  } catch (e) { /* ignore */ }
}

// ── 校验模型配置 ──

function renderVerifierFields() {
  const container = document.getElementById('verifierSettingsFields');
  if (!container) return;

  const verifierProvider = store.get('verifierProvider') || '智谱AI';
  const verifierModel = store.get('verifierModel') || 'glm-4v-plus';
  const names = Object.keys(PROVIDERS);

  let html = `<div class="form-group">
    <label>校验模型提供商</label>
    <select id="settingsVerifierProvider" onchange="window._onVerifierProviderChange()">
      ${names.map(n => `<option value="${n}" ${n === verifierProvider ? 'selected' : ''}>${n}</option>`).join('')}
    </select>
  </div>
  <div class="form-group">
    <label>校验模型版本</label>
    <select id="settingsVerifierModel" onchange="window._onVerifierChange()">
      ${PROVIDERS[verifierProvider].models.map(m => `<option value="${m}" ${m === verifierModel ? 'selected' : ''}>${m}</option>`).join('')}
    </select>
  </div>
  <p style="font-size:11px;color:var(--text2);margin-top:4px">校验模型与主模型并行识别，结果对比投票。建议选择不同提供商以获得独立判断。</p>`;

  container.innerHTML = html;
}

function updateVerifierModelSelect() {
  const providerEl = document.getElementById('settingsVerifierProvider');
  const modelEl = document.getElementById('settingsVerifierModel');
  if (!providerEl || !modelEl) return;
  const provider = providerEl.value;
  const models = PROVIDERS[provider]?.models || [];
  const currentModel = store.get('verifierModel');
  modelEl.innerHTML = models.map(m => `<option value="${m}" ${m === currentModel ? 'selected' : ''}>${m}</option>`).join('');
}

window._onVerifierProviderChange = function () {
  const providerEl = document.getElementById('settingsVerifierProvider');
  const provider = providerEl.value;
  store.set('verifierProvider', provider);
  // 自动选默认模型
  const defaultModel = PROVIDERS[provider]?.defaultModel || '';
  store.set('verifierModel', defaultModel);
  updateVerifierModelSelect();
  persistAll();
};

window._onVerifierChange = function () {
  const modelEl = document.getElementById('settingsVerifierModel');
  if (modelEl) {
    store.set('verifierModel', modelEl.value);
    persistAll();
  }
};

// ── 窗口回调 ──

window._onSettingsChange = function () {
  const provider = store.get('provider');

  const apiKeyEl = document.getElementById('settingsApiKey');
  if (apiKeyEl) {
    const apiKeys = store.get('apiKeys') || {};
    apiKeys[provider] = apiKeyEl.value;
    store.set('apiKeys', apiKeys);
  }

  const secretKeyEl = document.getElementById('settingsSecretKey');
  if (secretKeyEl) {
    const secretKeys = store.get('secretKeys') || {};
    secretKeys[provider] = secretKeyEl.value;
    store.set('secretKeys', secretKeys);
  }

  const apiUrlEl = document.getElementById('settingsApiUrl');
  if (apiUrlEl) {
    const apiUrls = store.get('apiUrls') || {};
    apiUrls[provider] = apiUrlEl.value;
    store.set('apiUrls', apiUrls);
  }

  const modelEl = document.getElementById('settingsModelSelect');
  if (modelEl) {
    store.set('model', modelEl.value);
    // 同步到识别页
    const recogModel = document.getElementById('recogModelSelect');
    if (recogModel) recogModel.value = modelEl.value;
  }

  persistAll();
};

window._resetPrompt = function () {
  const el = document.getElementById('settingsPromptEditor');
  if (el) el.value = DEFAULT_PROMPT;
  persistAll();
  showToast('已恢复默认提示词');
};

window._savePrompt = function () {
  persistAll();
  showToast('提示词已保存');
};

function persistAll() {
  const promptEl = document.getElementById('settingsPromptEditor');
  persistSettings(promptEl ? promptEl.value : DEFAULT_PROMPT);
}

// enhanced save to include verifier settings
const _origPersistAll = persistAll;
persistAll = function () {
  const promptEl = document.getElementById('settingsPromptEditor');
  const data = {
    apiKeys: store.get('apiKeys'),
    secretKeys: store.get('secretKeys'),
    apiUrls: store.get('apiUrls'),
    provider: store.get('provider'),
    model: store.get('model'),
    verifierProvider: store.get('verifierProvider'),
    verifierModel: store.get('verifierModel'),
    prompt: promptEl ? promptEl.value : DEFAULT_PROMPT,
  };
  try {
    localStorage.setItem('meterSettings', JSON.stringify(data));
  } catch (e) {
    console.error('persistAll error:', e);
  }
};

function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
