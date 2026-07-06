// ============================================================
//  state.js — 中央状态管理（观察者模式）
// ============================================================

function createStore(initialState) {
  const state = JSON.parse(JSON.stringify(initialState));
  const listeners = {};

  function get(key) {
    if (key === undefined) return JSON.parse(JSON.stringify(state));
    const parts = key.split('.');
    let value = state;
    for (const p of parts) {
      if (value && typeof value === 'object' && p in value) {
        value = value[p];
      } else {
        return undefined;
      }
    }
    return typeof value === 'object' && value !== null
      ? JSON.parse(JSON.stringify(value))
      : value;
  }

  function set(key, value) {
    const parts = key.split('.');
    let target = state;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!target[parts[i]]) target[parts[i]] = {};
      target = target[parts[i]];
    }
    const oldValue = target[parts[parts.length - 1]];
    target[parts[parts.length - 1]] = value;

    // 通知监听者
    if (listeners[key]) {
      listeners[key].forEach(fn => fn(value, oldValue));
    }
    // 通知通配符监听者
    if (listeners['*']) {
      listeners['*'].forEach(fn => fn(key, value, oldValue));
    }
  }

  function subscribe(key, fn) {
    if (!listeners[key]) listeners[key] = [];
    listeners[key].push(fn);
    return () => {
      listeners[key] = listeners[key].filter(f => f !== fn);
    };
  }

  function getState() {
    return JSON.parse(JSON.stringify(state));
  }

  return { get, set, subscribe, getState };
}

// 初始状态
const initialState = {
  images: [],
  results: [],
  currentImageIndex: -1,
  isProcessing: false,
  progress: { current: 0, total: 0 },
  processingStatus: '',
  provider: 'DeepSeek',
  model: 'deepseek-v4-flash',
  verifierProvider: '智谱AI',
  verifierModel: 'glm-4v-plus',
  apiKeys: {},
  secretKeys: {},
  apiUrls: {},
  searchQuery: '',
  sortField: '',
  sortDirection: 'asc',
  theme: 'light',
  cosConfig: {
    bucket: '',
    region: 'ap-guangzhou',
    secretId: '',
    secretKey: '',
    phoneNumber: '',
  },
  cosSyncState: {
    lastUploadTs: null,
    uploadedIds: [],
  },
};

const store = createStore(initialState);

export default store;
