// ============================================================
//  store.js — localStorage 持久化 + 图片淘汰策略 + v2 迁移
// ============================================================

import { STORAGE_KEYS, MAX_IMAGE_RESULTS } from './config.js';
import store from './state.js';

// ── 设置读写 ──

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.apiKeys) store.set('apiKeys', saved.apiKeys);
    if (saved.secretKeys) store.set('secretKeys', saved.secretKeys);
    if (saved.apiUrls) store.set('apiUrls', saved.apiUrls);
    if (saved.provider) store.set('provider', saved.provider);
    if (saved.model) store.set('model', saved.model);
    if (saved.verifierProvider) store.set('verifierProvider', saved.verifierProvider);
    if (saved.verifierModel) store.set('verifierModel', saved.verifierModel);
    return saved; // 返回原始数据供 prompt 读取
  } catch (e) {
    console.warn('loadSettings error:', e);
  }
}

export function saveSettings(promptValue) {
  try {
    const data = {
      apiKeys: store.get('apiKeys'),
      secretKeys: store.get('secretKeys'),
      apiUrls: store.get('apiUrls'),
      provider: store.get('provider'),
      model: store.get('model'),
      prompt: promptValue,
    };
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(data));
  } catch (e) {
    console.error('saveSettings error:', e);
  }
}

// ── 结果读写（含图片淘汰策略） ──

export function loadResults() {
  try {
    // 尝试 v3 key
    let raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    // v2 迁移：旧 key 'meterResults'
    if (!raw) {
      raw = localStorage.getItem('meterResults');
      if (raw) {
        const v2data = JSON.parse(raw);
        if (Array.isArray(v2data) && v2data.length > 0) {
          localStorage.setItem(STORAGE_KEYS.RESULTS, raw);
          localStorage.removeItem('meterResults');
        }
      }
    }
    if (!raw) return;
    const results = JSON.parse(raw);
    if (Array.isArray(results)) {
      store.set('results', results);
    }
  } catch (e) {
    console.warn('loadResults error:', e);
  }
}

export function saveResults() {
  try {
    let results = store.get('results');
    if (!Array.isArray(results)) return;

    // 图片淘汰策略
    results = enforceRetentionPolicy(results);

    const json = JSON.stringify(results);
    try {
      localStorage.setItem(STORAGE_KEYS.RESULTS, json);
      store.set('results', results);
    } catch (e) {
      if (e.name === 'QuotaExceededError') {
        // 进一步缩减
        results = enforceRetentionPolicy(results, 10);
        try {
          localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
          store.set('results', results);
        } catch (e2) {
          results = enforceRetentionPolicy(results, 5);
          try {
            localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
            store.set('results', results);
          } catch (e3) {
            console.error('localStorage quota exceeded even with 5 images');
          }
        }
      } else {
        console.error('saveResults error:', e);
      }
    }
  } catch (e) {
    console.error('saveResults error:', e);
  }
}

function enforceRetentionPolicy(results, maxImages = MAX_IMAGE_RESULTS) {
  // 按时间倒序排序有图片的记录
  const withImages = results
    .map((r, idx) => ({ ...r, _origIdx: idx }))
    .filter(r => r.imageData)
    .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

  // 超出限制的置 null
  for (let i = maxImages; i < withImages.length; i++) {
    const origIdx = withImages[i]._origIdx;
    results[origIdx] = { ...results[origIdx], imageData: null };
  }

  // 清理临时字段
  return results.map(r => {
    const { _origIdx, ...rest } = r;
    return rest;
  });
}

// ── 存储用量估算 ──

export function getStorageUsage() {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    total += localStorage.getItem(key).length * 2; // UTF-16 ~2 bytes per char
  }
  return total;
}

// ── COS 同步状态 ──

const COS_SYNC_KEY = '_meter_cos_sync';

export function loadCosSyncState() {
  try {
    const raw = localStorage.getItem(COS_SYNC_KEY);
    if (!raw) return { lastUploadTs: null, uploadedIds: [] };
    const state = JSON.parse(raw);
    store.set('cosSyncState', state);
    return state;
  } catch (e) {
    return { lastUploadTs: null, uploadedIds: [] };
  }
}

export function saveCosSyncState(state) {
  try {
    localStorage.setItem(COS_SYNC_KEY, JSON.stringify(state));
    store.set('cosSyncState', state);
  } catch (e) {
    console.error('saveCosSyncState error:', e);
  }
}

/**
 * 获取尚未上传到 COS 的记录
 */
export function getUnsyncedRecords() {
  const results = store.get('results') || [];
  const syncState = store.get('cosSyncState') || loadCosSyncState();
  const uploadedIds = new Set(syncState.uploadedIds || []);
  return results.filter(r => !uploadedIds.has(r.id));
}
