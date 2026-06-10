// ============================================================
//  bundle.js — 自动生成，请勿手动编辑
//  生成时间: 2026-06-10T08:26:33.506Z
// ============================================================

(function() {
"use strict";

// ── 模块注册表 ──
const __mod = {};

// ── state.js ──
__mod['state.js'] = {};
(function() {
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
    serverUrl: 'http://10.0.2.2:8000', // 默认后端地址（Android 模拟器中 10.0.2.2 = 宿主机 localhost）
  };

  const store = createStore(initialState);
  // exports
  __mod['state.js'].default = store;
})();

// ── config.js ──
__mod['config.js'] = {};
(function() {
  // ============================================================
  //  config.js — 常量定义
  // ============================================================

  const STORAGE_KEYS = {
    RESULTS: 'meterResults_v3',
    SETTINGS: 'meterSettings',
    THEME: 'meterTheme',
  };

  const MAX_IMAGE_RESULTS = 20;
  const IMG_MAX_SIZE = 1024;
  const IMG_QUALITY = 0.7;
  const QUOTA_WARN_THRESHOLD = 4.5 * 1024 * 1024; // 4.5MB

  // 双模型投票：副模型默认配置（当用户未手动配置时）
  const VERIFIER_DEFAULTS = {
    'DeepSeek':    { provider: '智谱AI', model: 'glm-4v-plus' },
    '智谱AI':       { provider: '阿里云通义千问', model: 'qwen-vl-max' },
    '阿里云通义千问': { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
    '百度文心':     { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
    'OpenAI兼容':  { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
  };

  // 投票阈值
  const VOTE_THRESHOLDS = {
    meter_number: { type: 'exact' },                         // 必须完全一致
    current_kwh: { type: 'percent', tolerance: 0.05 },       // ±5%
    current_ampere: { type: 'percent', tolerance: 0.10 },    // ±10%
    current_voltage: { type: 'percent', tolerance: 0.10 },   // ±10%
    manufacturer: { type: 'fuzzy' },                          // 包含匹配
    manufacture_date: { type: 'fuzzy' },                      // 包含匹配
    confidence: { type: 'ignore' },                           // 不参与投票
  };

  const FIELDS = [
    { label: '电表编号', key: 'meter_number' },
    { label: '电流(A)', key: 'current_ampere' },
    { label: '电压(V)', key: 'current_voltage' },
    { label: '电量(kWh)', key: 'current_kwh' },
    { label: '生产日期', key: 'manufacture_date' },
    { label: '厂家', key: 'manufacturer' },
    { label: '置信度', key: 'confidence' },
  ];

  const SORT_OPTIONS = [
    { label: '默认', value: '' },
    { label: '文件名', value: 'fileName' },
    { label: '电表编号', value: 'meter_number' },
    { label: '电量', value: 'current_kwh' },
    { label: '时间', value: 'timestamp' },
  ];

  const PROVIDERS = {
    DeepSeek: {
      models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
      apiUrl: 'https://api.deepseek.com/chat/completions',
      defaultModel: 'deepseek-v4-flash',
    },
    智谱AI: {
      models: ['glm-4v-plus', 'glm-4v'],
      apiUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      defaultModel: 'glm-4v-plus',
    },
    阿里云通义千问: {
      models: ['qwen-vl-max', 'qwen-vl-plus'],
      apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      defaultModel: 'qwen-vl-max',
    },
    百度文心: {
      models: ['ernie-4.0-8k', 'ernie-3.5-8k'],
      apiUrl: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/',
      defaultModel: 'ernie-4.0-8k',
      needsSecret: true,
    },
    OpenAI兼容: {
      models: ['gpt-4o', 'gpt-4-turbo'],
      apiUrl: 'https://api.openai.com/v1/chat/completions',
      defaultModel: 'gpt-4o',
      customUrl: true,
    },
  };

  const DEFAULT_PROMPT = `请仔细分析这张电表图片，特别注意的是数字中小数点的位置；只提取能明确看到的信息。

  提取字段：
  1. meter_number - 电表编号（序列号）
  2. current_ampere - 当前电流(单位A)，如果没显示则为空，界面中有"HOLD"，肯定是电流。
  3. current_voltage - 当前电压(单位V)，如果没显示则为空
  4. current_kwh - 当前电量(单位kWh)，如果没显示则为空
  5. manufacture_date - 生产日期/年份，如果没显示则为空
  6. manufacturer - 生产厂家名称，如果没显示则为空
  7. confidence - 识别置信度：高/中/低

  重要规则：
  - 只返回能明确识别出的信息，注意数字中小数点的位置；特别注意"1000"、"100"同时出现时，这种是机械电表，有红底白字是小数，黑底白字是整数部分，有且只有1位小数；不要只关注数字之间的距离，看小黑点
  - 如果某项信息在图片中无法明确看到，设置为空字符串 ""
  - 不要猜测或推断任何信息

  【规则1 - 机械电表读数（重中之重），必须遵守】
  机械电表（滚轮式）的数字识别规则：
  a) 特征：一排数字窗口，各有倍率标签(1000/100/10/1/0.1)
     - 标签决定位权：1000=千位, 100=百位, 10=十位, 1=个位, 0.1=十分位
     - 按位权从高到低拼接，整数和小数间用"."
     - 示例: 1000下8→千位8, 100下7→百位7, 10下1→十位1, 1下9→个位9, 0.1下9→十分位9 => 8719.9
     - 过渡状态以较明显数字为准，不可遗漏数字
  b) 当"1000"、"100"、"x1"、"x0.1"、"x0.01"等倍率标签同时出现时：
     - 判断这是机械电表的常见布局，current_kwh有且只有1位小数，数字一个不能丢
     - 整数部分 + 1位小数 为标准格式
     - 最后一位才是小数部分
  c) 观察滚轮数字框的颜色/底色：
     - 黑底白字（或黑框）→ 整数部分
     - 红底白字（或红框）→ 小数部分
  d) 最终读数 = 整数部分数字 + 小数部分数字（用小数点连接）

  【规则2 - 当前电流识别辅助】
  a) "HOLD"文字出现时，说明使用了电流表，数值一定就是"当前电流(A)"，不用怀疑，赋值到current_ampere
  b) 数字通常是电流值（单位A），不一定有，赋值到current_ampere

  【规则3 - 异常情况处理】
  - 图片模糊 → 降低置信度，raw_observations中注明"图片模糊"
  - 部分遮挡 → 能读部分提取，遮挡部分设为空
  - 反光/阴影 → raw_observations中注明影响因素
  - 非电表图片 → 所有字段设为空，raw_observations注明"非电表图片"

  【规则4 - 电表编号识别】
  a) 优先查找No./NO.前缀的数字串
  b) 若无则取条形码/二维码下方数字
  c) 条形码可辅助校验
  d) 由数字和"-"组成
  e) 必须识别，否则无效

  返回格式（仅JSON，不要其他内容）：
  {
      "meter_number": "不加前缀的数字串",
      "current_ampere": "电流值或空字符串",
      "current_voltage": "电压值或空字符串",
      "current_kwh": "电量值或空字符串",
      "manufacture_date": "日期或空字符串",
      "manufacturer": "厂家或空字符串",
      "confidence": "高/中/低",
      "raw_observations": "图片中实际看到的关键文字信息描述"
  }`;
  // exports
  __mod['config.js'].STORAGE_KEYS = STORAGE_KEYS;
  __mod['config.js'].MAX_IMAGE_RESULTS = MAX_IMAGE_RESULTS;
  __mod['config.js'].IMG_MAX_SIZE = IMG_MAX_SIZE;
  __mod['config.js'].IMG_QUALITY = IMG_QUALITY;
  __mod['config.js'].QUOTA_WARN_THRESHOLD = QUOTA_WARN_THRESHOLD;
  __mod['config.js'].VERIFIER_DEFAULTS = VERIFIER_DEFAULTS;
  __mod['config.js'].VOTE_THRESHOLDS = VOTE_THRESHOLDS;
  __mod['config.js'].FIELDS = FIELDS;
  __mod['config.js'].SORT_OPTIONS = SORT_OPTIONS;
  __mod['config.js'].PROVIDERS = PROVIDERS;
  __mod['config.js'].DEFAULT_PROMPT = DEFAULT_PROMPT;
})();

// ── store.js ──
__mod['store.js'] = {};
(function() {
  // imports
  const { STORAGE_KEYS, MAX_IMAGE_RESULTS } = __mod['config.js'];
  const store = __mod['state.js'].default;
  // ============================================================
  //  store.js — localStorage 持久化 + 图片淘汰策略 + v2 迁移
  // ============================================================



  // ── 设置读写 ──

  function loadSettings() {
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

  function saveSettings(promptValue) {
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

  function loadResults() {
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

  function saveResults() {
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

  function getStorageUsage() {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      total += localStorage.getItem(key).length * 2; // UTF-16 ~2 bytes per char
    }
    return total;
  }
  // exports
  __mod['store.js'].loadSettings = loadSettings;
  __mod['store.js'].saveSettings = saveSettings;
  __mod['store.js'].loadResults = loadResults;
  __mod['store.js'].saveResults = saveResults;
  __mod['store.js'].getStorageUsage = getStorageUsage;
})();

// ── ui/theme.js ──
__mod['ui/theme.js'] = {};
(function() {
  // imports
  const { STORAGE_KEYS } = __mod['config.js'];
  const store = __mod['state.js'].default;
  // ============================================================
  //  theme.js — 暗色/亮色切换
  // ============================================================



  function applyTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    const theme = saved || 'light';
    store.set('theme', theme);
    if (theme === 'dark') {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
  }

  function toggleTheme() {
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
  // exports
  __mod['ui/theme.js'].applyTheme = applyTheme;
  __mod['ui/theme.js'].toggleTheme = toggleTheme;
})();

// ── ui/modal.js ──
__mod['ui/modal.js'] = {};
(function() {
  // ============================================================
  //  modal.js — 底部弹出 Modal
  // ============================================================

  function showModal(html) {
    const overlay = document.getElementById('modalOverlay');
    const body = document.getElementById('modalBody');
    if (!overlay || !body) return;
    body.innerHTML = html;
    overlay.classList.add('show');
  }

  function closeModal() {
    const overlay = document.getElementById('modalOverlay');
    if (!overlay) return;
    overlay.classList.remove('show');
  }

  // 点击遮罩关闭
  function initModal() {
    const overlay = document.getElementById('modalOverlay');
    if (!overlay) return;
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
  }
  // exports
  __mod['ui/modal.js'].showModal = showModal;
  __mod['ui/modal.js'].closeModal = closeModal;
  __mod['ui/modal.js'].initModal = initModal;
})();

// ── ui/nav.js ──
__mod['ui/nav.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  // ============================================================
  //  nav.js — 底部 Tab 导航 + 页面切换
  // ============================================================


  function initNav() {
    store.subscribe('results', () => updateResultBadge());
    updateResultBadge();
  }

  function switchPage(name) {
    // 页面切换
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const pageMap = { recog: 'pageImages', images: 'pageImages', results: 'pageResults', settings: 'pageSettings' };
    const pageId = pageMap[name] || `page${name.charAt(0).toUpperCase() + name.slice(1)}`;
    const page = document.getElementById(pageId);
    if (page) page.classList.add('active');

    // 导航高亮
    document.querySelectorAll('.nav button').forEach(b => b.classList.remove('active'));
    // 通过 data-tab 属性匹配
    const btn = document.querySelector(`.nav button[data-tab="${name}"]`);
    if (btn) btn.classList.add('active');

    // 对于旧版按钮文本匹配作为后备
    if (!btn) {
      document.querySelectorAll('.nav button').forEach(b => {
        const tabMap = { '图片': 'images', '结果': 'results', '设置': 'settings', '识别': 'recog' };
        const text = b.textContent.trim();
        for (const [key, val] of Object.entries(tabMap)) {
          if (text.includes(key) && val === name) {
            b.classList.add('active');
          }
        }
      });
    }
  }

  function updateResultBadge() {
    const badge = document.getElementById('resultBadge');
    if (!badge) return;
    const results = store.get('results') || [];
    const count = results.length;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.style.display = '';
    } else {
      badge.style.display = 'none';
    }
  }
  // exports
  __mod['ui/nav.js'].initNav = initNav;
  __mod['ui/nav.js'].switchPage = switchPage;
  __mod['ui/nav.js'].updateResultBadge = updateResultBadge;
})();

// ── image-utils.js ──
__mod['image-utils.js'] = {};
(function() {
  // imports
  const { IMG_MAX_SIZE, IMG_QUALITY } = __mod['config.js'];
  // ============================================================
  //  image-utils.js — 图片压缩、File→DataURL
  // ============================================================


  /**
   * 将 File 转为 data URL
   */
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * 压缩图片，返回 JPEG data URL
   * @param {string} dataUrl - 原始 data URL
   * @param {number} maxSize - 最大边长
   * @param {number} quality - JPEG 质量 0-1
   * @returns {Promise<string>}
   */
  function compressImage(dataUrl, maxSize = IMG_MAX_SIZE, quality = IMG_QUALITY) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = function () {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;

        // 缩放
        if (w > maxSize || h > maxSize) {
          const ratio = maxSize / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        // 处理 EXIF 旋转：通过绘制时翻转
        // 简化处理：直接绘制
        ctx.drawImage(img, 0, 0, w, h);

        // 尝试用 EXIF 方向修正（如果浏览器支持 image-orientation）
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl); // 失败时返回原图
      img.src = dataUrl;
    });
  }

  /**
   * 获取 data URL 的 base64 部分（去掉前缀）
   */
  function getBase64(dataUrl) {
    const idx = dataUrl.indexOf(',');
    return idx >= 0 ? dataUrl.substring(idx + 1) : dataUrl;
  }
  // exports
  __mod['image-utils.js'].fileToDataUrl = fileToDataUrl;
  __mod['image-utils.js'].compressImage = compressImage;
  __mod['image-utils.js'].getBase64 = getBase64;
})();

// ── ui/image-list.js ──
__mod['ui/image-list.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  const { fileToDataUrl, compressImage } = __mod['image-utils.js'];
  // ============================================================
  //  image-list.js — 横向滚动缩略图列表
  // ============================================================



  let nextImageId = Date.now();

  // 快捷日志
  function _log(tag, msg) {
    if (window._log) window._log(tag, msg);
  }

  function initImageList() {
    _log('MODULE', 'initImageList 开始');

    // 注册处理函数（供 HTML 内联桥接 _fileBridge 调用）
    window._processSelectedFiles = function (files) {
      _log('MODULE', '_processSelectedFiles 被调用, ' + files.length + ' 个文件');
      handleFiles(files);
    };

    // 处理积压文件（WebView 重建场景）
    if (window._pendingFiles && window._pendingFiles.length) {
      _log('MODULE', '发现 ' + window._pendingFiles.length + ' 组积压文件');
      var pending = window._pendingFiles;
      window._pendingFiles = [];
      pending.forEach(function (files) {
        handleFiles(files);
      });
    }

    // 注意：文件选择统一由 index.html 中的 _fileBridge 桥接处理
    // 不要在此处注册 addEventListener，否则会双重触发导致竞态

    // 初始渲染
    renderImageList();
    store.subscribe('images', function () { renderImageList(); });
    store.subscribe('currentImageIndex', function () { renderImageList(); });

    _log('MODULE', 'initImageList 完成, images=' + (store.get('images')||[]).length);
  }

  async function handleFiles(files) {
    console.log('handleFiles called with ' + (files ? files.length : 0) + ' files');
    try {
      if (!files || !files.length) {
        _log('PROCESS', 'handleFiles: 无文件，返回');
        return;
      }
      _log('PROCESS', 'handleFiles: 开始处理 ' + files.length + ' 个文件');

      var images = store.get('images') || [];
      for (var i = 0; i < files.length; i++) {
        var file = files[i];
        _log('PROCESS', '处理文件 ' + (i+1) + '/' + files.length + ': ' + file.name + ' (' + file.size + ' bytes)');
        try {
          var dataUrl = await fileToDataUrl(file);
          _log('PROCESS', 'fileToDataUrl 完成, 长度=' + dataUrl.length);
          var compressed = await compressImage(dataUrl);
          _log('PROCESS', 'compressImage 完成, 长度=' + compressed.length);
          images.push({
            id: nextImageId++,
            name: file.name,
            dataUrl: compressed,
            size: compressed.length,
            addedAt: Date.now(),
          });
          _log('PROCESS', '文件 ' + file.name + ' 处理成功');
        } catch (e) {
          _log('ERROR', '文件处理异常: ' + file.name + ' - ' + (e.message || e));
          console.error('process file error:', e);
        }
      }
      _log('PROCESS', '所有文件处理完成, 共 ' + images.length + ' 张图片');
      store.set('images', images);
      if (images.length > 0 && store.get('currentImageIndex') < 0) {
        store.set('currentImageIndex', 0);
        _log('PROCESS', '设置 currentImageIndex=0');
      }
    } catch (e) {
      _log('ERROR', 'handleFiles整体异常: ' + (e.message || e));
      console.error('handleFiles fatal error:', e);
    }
  }

  function renderImageList() {
    var container = document.getElementById('thumbStrip');
    if (!container) { console.warn('renderImageList: thumbStrip not found'); return; }

    var images = store.get('images') || [];
    var currentIndex = store.get('currentImageIndex');

    var html = '';

    // "+" 添加按钮 — 用 div 替代原生 input，保持样式一致
    html += '<div class="thumb-item thumb-add" onclick="document.getElementById(\'thumbFileInput\').click()">+</div>';

    // 缩略图
    images.forEach(function (img, idx) {
      var activeClass = idx === currentIndex ? ' active' : '';
      var safeImg = img.dataUrl || '';
      html += '<div class="thumb-item' + activeClass + '" onclick="window._selectImage(' + idx + ')" title="' + escapeHtml(img.name) + '">' +
        '<img src="' + safeImg + '" alt="' + escapeHtml(img.name) + '" loading="lazy">' +
        '<span class="thumb-remove" onclick="event.stopPropagation();window._removeImage(' + idx + ')">×</span></div>';
    });

    container.innerHTML = html;

    // 自动滚动到选中项
    setTimeout(function () {
      var activeEl = container.querySelector('.thumb-item.active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }, 100);
  }

  function selectImage(index) {
    var images = store.get('images') || [];
    if (index >= 0 && index < images.length) {
      store.set('currentImageIndex', index);
    }
  }

  function removeImage(index) {
    var images = store.get('images') || [];
    if (index < 0 || index >= images.length) return;
    images.splice(index, 1);
    store.set('images', images);

    var currentIdx = store.get('currentImageIndex');
    if (images.length === 0) {
      store.set('currentImageIndex', -1);
    } else if (currentIdx >= images.length) {
      store.set('currentImageIndex', images.length - 1);
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // 挂载全局函数
  window._selectImage = selectImage;
  window._removeImage = removeImage;
  // exports
  __mod['ui/image-list.js'].initImageList = initImageList;
  __mod['ui/image-list.js'].renderImageList = renderImageList;
  __mod['ui/image-list.js'].selectImage = selectImage;
  __mod['ui/image-list.js'].removeImage = removeImage;
})();

// ── ui/image-preview.js ──
__mod['ui/image-preview.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  // ============================================================
  //  image-preview.js — 大图预览 + 导航
  // ============================================================


  function initImagePreview() {
    store.subscribe('currentImageIndex', () => renderPreview());
    store.subscribe('images', () => renderPreview());
    renderPreview();
  }

  function renderPreview() {
    const images = store.get('images') || [];
    const currentIndex = store.get('currentImageIndex');

    console.log('renderPreview called: images=' + images.length + ', currentIndex=' + currentIndex);

    // 预览区
    const imgEl = document.getElementById('previewImg');
    const placeholder = document.getElementById('placeholder');

    if (images.length === 0 || currentIndex < 0 || currentIndex >= images.length) {
      // 空状态
      console.log('renderPreview: showing placeholder (images=' + images.length + ', idx=' + currentIndex + ')');
      if (imgEl) { imgEl.style.display = 'none'; imgEl.src = ''; }
      if (placeholder) placeholder.style.display = '';
      const area = document.getElementById('imageArea');
      if (area) area.classList.remove('has-image');
      updateNavButtons(0, 0);
      return;
    }

    const img = images[currentIndex];
    console.log('renderPreview: showing image, dataUrl length=' + (img && img.dataUrl ? img.dataUrl.length : 'null'));
    if (imgEl) {
      imgEl.src = img.dataUrl || '';
      imgEl.style.display = 'block';
    }
    if (placeholder) placeholder.style.display = 'none';
    const area = document.getElementById('imageArea');
    if (area) area.classList.add('has-image');

    updateNavButtons(currentIndex + 1, images.length);
  }

  function updateNavButtons(current, total) {
    const posLabel = document.getElementById('posLabel');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');

    if (posLabel) posLabel.textContent = total > 0 ? `${current} / ${total}` : '0 / 0';
    if (prevBtn) prevBtn.disabled = current <= 1;
    if (nextBtn) nextBtn.disabled = current >= total;
  }

  function prevImage() {
    const currentIndex = store.get('currentImageIndex');
    if (currentIndex > 0) {
      store.set('currentImageIndex', currentIndex - 1);
    }
  }

  function nextImage() {
    const images = store.get('images') || [];
    const currentIndex = store.get('currentImageIndex');
    if (currentIndex < images.length - 1) {
      store.set('currentImageIndex', currentIndex + 1);
    }
  }
  // exports
  __mod['ui/image-preview.js'].initImagePreview = initImagePreview;
  __mod['ui/image-preview.js'].renderPreview = renderPreview;
  __mod['ui/image-preview.js'].prevImage = prevImage;
  __mod['ui/image-preview.js'].nextImage = nextImage;
})();

// ── ui/progress-bar.js ──
__mod['ui/progress-bar.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  // ============================================================
  //  progress-bar.js — 识别进度条
  // ============================================================


  function initProgressBar() {
    store.subscribe('progress', () => renderProgress());
    store.subscribe('processingStatus', () => renderProgress());
  }

  function renderProgress() {
    const progressBar = document.getElementById('progressBar');
    const progressInfo = document.getElementById('progressInfo');
    const progressWrap = document.getElementById('progressWrap');

    const progress = store.get('progress');
    const status = store.get('processingStatus');

    if (!progress || progress.total === 0) {
      if (progressWrap) progressWrap.style.display = 'none';
      return;
    }

    if (progressWrap) progressWrap.style.display = '';

    const pct = Math.round((progress.current / progress.total) * 100);

    if (progressBar) {
      progressBar.style.width = pct + '%';
    }
    if (progressInfo) {
      progressInfo.textContent = status || `${progress.current} / ${progress.total}`;
    }

    // 完成后自动隐藏
    if (progress.current >= progress.total && progress.total > 0) {
      setTimeout(() => {
        if (progressWrap) progressWrap.style.display = 'none';
      }, 3000);
    }
  }

  function resetProgress() {
    store.set('progress', { current: 0, total: 0 });
    store.set('processingStatus', '');
  }
  // exports
  __mod['ui/progress-bar.js'].initProgressBar = initProgressBar;
  __mod['ui/progress-bar.js'].resetProgress = resetProgress;
})();

// ── ui/toast.js ──
__mod['ui/toast.js'] = {};
(function() {
  // ============================================================
  //  toast.js — Toast 通知
  // ============================================================

  let toastTimer = null;

  function showToast(message, duration = 2500) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }
  // exports
  __mod['ui/toast.js'].showToast = showToast;
})();

// ── ui/result-card.js ──
__mod['ui/result-card.js'] = {};
(function() {
  // imports
  const { FIELDS } = __mod['config.js'];
  // ============================================================
  //  result-card.js — 单条结果卡片渲染
  // ============================================================


  /**
   * 渲染单条结果卡片
   * @param {object} r - 结果记录
   * @param {number} idx - 在列表中的索引
   * @param {object} callbacks - { onTap, onDelete, onEdit }
   * @returns {string} HTML
   */
  function renderResultCard(r, idx, callbacks = {}) {
    const confidence = r.confidence || '';
    let tagClass = '';
    if (confidence === '高' || confidence === '人工') tagClass = 'tag-success';
    else if (confidence === '中') tagClass = 'tag-warn';
    else if (confidence === '低' || confidence === '失败') tagClass = 'tag-error';

    const fileName = escapeHtml(r.fileName || '未知');
    const meterNumber = r.meter_number || '-';
    const kwh = r.current_kwh || '-';
    const ampere = r.current_ampere || '-';
    const voltage = r.current_voltage || '-';
    const hasError = confidence === '失败';

    // 投票状态标记
    let voteBadge = '';
    if (r.voteConsistent === true) {
      voteBadge = ' <span style="font-size:14px" title="双模型一致">✅</span>';
    } else if (r.voteConsistent === false) {
      voteBadge = ' <span style="font-size:14px" title="双模型不一致，需人工介入">⚠️</span>';
    }

    return `<div class="result-item-wrapper" data-idx="${idx}">
      <div class="result-item" onclick="window._showResultDetail(${idx})">
        <div class="ri-header">
          <span class="ri-title">📄 ${fileName}${voteBadge}</span>
          <span class="tag ${tagClass}">${confidence || '-'}</span>
        </div>
        <div class="ri-grid">
          <span><span class="label">电表编号</span><span class="value">${meterNumber}</span></span>
          <span><span class="label">电量</span><span class="value">${kwh} kWh</span></span>
          <span><span class="label">电流</span><span class="value">${ampere} A</span></span>
          <span><span class="label">电压</span><span class="value">${voltage} V</span></span>
        </div>
        ${hasError ? `<div style="font-size:11px;color:var(--danger);margin-top:4px;">${escapeHtml(r.raw_observations || '')}</div>` : ''}
      </div>
      <div class="swipe-actions">
        <button class="swipe-btn edit" onclick="event.stopPropagation();window._editResult(${idx})">编辑</button>
        <button class="swipe-btn delete" onclick="event.stopPropagation();window._deleteResult(${idx})">删除</button>
      </div>
    </div>`;
  }

  /**
   * 渲染结果详情（在 Modal 中）
   * @param {object} r - 结果记录
   * @param {number} idx - 索引
   * @returns {string} HTML
   */
  function renderResultDetail(r, idx) {
    const fileName = escapeHtml(r.fileName || '未知');
    let html = `<div class="modal-title">📄 ${fileName}</div>`;

    // 如果有图片数据，展示图片
    if (r.imageData) {
      html += `<div style="width:100%;aspect-ratio:4/3;background:var(--bg);border-radius:8px;overflow:hidden;margin-bottom:12px">
        <img src="${r.imageData}" style="width:100%;height:100%;object-fit:contain">
      </div>`;
    }

    // 字段网格
    html += `<div class="detail-grid">`;
    for (const f of FIELDS) {
      const val = r[f.key] || '-';
      let cls = '';
      if (f.key === 'confidence') {
        if (val === '高' || val === '人工') cls = 'tag-success';
        else if (val === '中') cls = 'tag-warn';
        else if (val === '低' || val === '失败') cls = 'tag-error';
      }
      html += `<div class="detail-item"><div class="dl">${f.label}</div><div class="dv">${cls ? `<span class="tag ${cls}">${val}</span>` : val}</div></div>`;
    }
    html += `</div>`;

    // 双模型投票摘要
    if (r.voteSummary) {
      const voteBg = r.voteConsistent === true ? '#e8f5e9' : r.voteConsistent === false ? '#fbe9e7' : '#f5f5f5';
      const voteColor = r.voteConsistent === true ? 'var(--success)' : r.voteConsistent === false ? 'var(--danger)' : 'var(--text2)';
      const voteIcon = r.voteConsistent === true ? '✅' : r.voteConsistent === false ? '⚠️' : 'ℹ️';
      html += `<div style="margin-top:12px;padding:10px;background:${voteBg};border-radius:8px;font-size:13px;color:${voteColor}">
        ${voteIcon} ${escapeHtml(r.voteSummary)}</div>`;
    }

    // 双模型逐字段对比
    if (r.voteDetails && Object.keys(r.voteDetails).length > 0) {
      html += `<div style="margin-top:12px;padding:10px;background:var(--bg);border-radius:8px;font-size:12px">
        <div style="font-weight:600;margin-bottom:8px">🔍 双模型逐字段对比</div>`;
      const fieldLabels = {
        meter_number: '电表编号', current_ampere: '电流(A)', current_voltage: '电压(V)',
        current_kwh: '电量(kWh)', manufacture_date: '生产日期', manufacturer: '厂家'
      };
      for (const [field, detail] of Object.entries(r.voteDetails)) {
        if (!detail || detail.match === null) continue;
        const icon = detail.match ? '✅' : '❌';
        const label = fieldLabels[field] || field;
        const pVal = detail.primary || '-';
        const vVal = detail.verifier || '-';
        html += `<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)">
          <span style="width:16px">${icon}</span>
          <span style="width:70px;flex-shrink:0;color:var(--text2)">${label}</span>
          <span style="flex:1;font-family:monospace">主: ${escapeHtml(pVal)}</span>
          <span style="flex:1;font-family:monospace">副: ${escapeHtml(vVal)}</span>
        </div>`;
      }
      html += `</div>`;
    }

    // 服务端异常校验结果
    if (r.validation) {
      const v = r.validation;
      const valBg = v.status === 'normal' ? '#e8f5e9' : v.status === 'abnormal' ? '#fbe9e7' : '#fff3e0';
      const valIcon = v.status === 'normal' ? '✅' : v.status === 'abnormal' ? '🚨' : 'ℹ️';
      html += `<div style="margin-top:12px;padding:10px;background:${valBg};border-radius:8px;font-size:13px">
        ${valIcon} <strong>服务端校验: ${v.status === 'normal' ? '正常' : v.status === 'abnormal' ? '异常' : '未知'}</strong>`;

      if (v.last_reading != null) {
        html += `<div style="margin-top:4px;color:var(--text2)">上次读数: ${v.last_reading} kWh (${v.last_date || ''})</div>`;
      }
      if (v.reasons && v.reasons.length) {
        html += `<div style="margin-top:4px;color:var(--danger)">${v.reasons.map(r => '• ' + escapeHtml(r)).join('<br>')}</div>`;
      }
      if (v.suggestion) {
        html += `<div style="margin-top:4px;color:var(--text2)">💡 ${escapeHtml(v.suggestion)}</div>`;
      }
      html += `</div>`;
    }

    // 原始观察
    if (r.raw_observations) {
      html += `<div style="margin-top:12px;padding:10px;background:var(--bg);border-radius:8px;font-size:13px;color:var(--text2)">
        📝 ${escapeHtml(r.raw_observations)}</div>`;
    }

    // 识别时间
    if (r.timestamp) {
      html += `<div style="margin-top:12px;font-size:11px;color:var(--text2);text-align:center">识别时间: ${new Date(r.timestamp).toLocaleString()}</div>`;
    }

    // 操作按钮
    html += `<div class="modal-actions">
      <button class="btn btn-outline" onclick="window._startEditResult(${idx})">✏ 编辑</button>
      <button class="btn btn-outline" onclick="window._deleteResultFromDetail(${idx})">🗑 删除</button>
      <button class="btn btn-outline" onclick="window.closeModal()">关闭</button>
    </div>`;

    return html;
  }

  /**
   * 渲染编辑表单（在 Modal 中）
   * @param {object} r - 结果记录
   * @param {number} idx - 索引
   * @returns {string} HTML
   */
  function renderEditForm(r, idx) {
    const editFields = FIELDS.filter(f => f.key !== 'confidence');

    let html = `<div class="modal-title">✏ 编辑识别结果</div>`;
    html += `<p style="font-size:13px;color:var(--text2);margin-bottom:12px">修改后置信度将自动设为「人工」</p>`;
    html += `<div class="form-group"><label>文件名</label><input type="text" value="${escapeHtml(r.fileName || '')}" id="edit_fileName"></div>`;

    for (const f of editFields) {
      html += `<div class="form-group"><label>${f.label}</label><input type="text" id="edit_${f.key}" value="${escapeHtml(r[f.key] || '')}"></div>`;
    }

    html += `<div class="modal-actions">
      <button class="btn btn-outline" onclick="window.closeModal()">取消</button>
      <button class="btn btn-primary" onclick="window._confirmEdit(${idx})">✅ 保存</button>
    </div>`;

    return html;
  }

  /**
   * 渲染导出格式选择 Modal
   */
  function renderExportModal(resultsCount) {
    let html = `<div class="modal-title">📤 导出结果</div>`;
    html += `<p style="font-size:13px;color:var(--text2);margin-bottom:12px">共 ${resultsCount} 条记录，选择导出格式：</p>`;

    const formats = [
      { key: 'json', label: 'JSON', desc: '结构化数据，可用程序处理' },
      { key: 'csv', label: 'CSV', desc: '表格数据，可用 Excel 打开' },
      { key: 'txt', label: 'TXT', desc: '文本报告，可直接阅读' },
    ];

    for (const fmt of formats) {
      html += `<div class="result-item" onclick="window._doExport('${fmt.key}')" style="display:flex;align-items:center;gap:12px">
        <span style="font-size:24px">📄</span>
        <div style="flex:1"><div style="font-weight:500">${fmt.label}</div><div style="font-size:12px;color:var(--text2)">${fmt.desc}</div></div>
      </div>`;
    }

    html += `<div class="modal-actions">
      <button class="btn btn-outline btn-block" onclick="window.closeModal()">取消</button>
    </div>`;

    return html;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  // exports
  __mod['ui/result-card.js'].renderResultCard = renderResultCard;
  __mod['ui/result-card.js'].renderResultDetail = renderResultDetail;
  __mod['ui/result-card.js'].renderEditForm = renderEditForm;
  __mod['ui/result-card.js'].renderExportModal = renderExportModal;
})();

// ── providers.js ──
__mod['providers.js'] = {};
(function() {
  // imports
  const { PROVIDERS, DEFAULT_PROMPT, VOTE_THRESHOLDS } = __mod['config.js'];
  const { getBase64 } = __mod['image-utils.js'];
  // ============================================================
  //  providers.js — 5 个 AI 提供商的 API 调用
  // ============================================================



  /**
   * 主入口：调用 AI 识别
   */
  async function callAI(messages, provider, model, apiKeys, secretKeys, apiUrls) {
    const p = PROVIDERS[provider];
    if (!p) throw new Error(`不支持的提供商: ${provider}`);

    const apiKey = apiKeys[provider] || '';
    if (!apiKey) throw new Error('请先在设置中配置API Key');

    // 百度文心特殊处理
    if (provider === '百度文心') {
      return callBaidu(messages, model, apiKey, secretKeys[provider] || '');
    }

    // 标准 OpenAI 兼容接口
    const url = apiUrls[provider] || p.apiUrl;
    return callOpenAICompat(url, apiKey, model, messages);
  }

  async function callOpenAICompat(url, apiKey, model, messages) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: messages[0].content }] }),
    });
    return handleResponse(resp);
  }

  async function callBaidu(messages, model, apiKey, secretKey) {
    if (!secretKey) throw new Error('百度文心需要同时配置API Key和Secret Key');

    // 获取 access token
    const tokenResp = await fetch(
      `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${apiKey}&client_secret=${secretKey}`,
      { method: 'POST' }
    );
    const tokenData = await tokenResp.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) throw new Error('获取百度access_token失败');

    const url = `https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/${model}?access_token=${accessToken}`;

    // 百度格式：text + image_base64 分开
    const content = messages[0].content;
    // 重新组装为百度格式
    const baiduContent = [];
    for (const part of content) {
      if (part.type === 'text') {
        baiduContent.push({ type: 'text', text: part.text });
      } else if (part.type === 'image_url') {
        const base64 = typeof part.image_url.url === 'string' && part.image_url.url.includes('base64,')
          ? part.image_url.url.split('base64,')[1]
          : part.image_url.url;
        baiduContent.push({ type: 'image_base64', image_base64: base64 });
      }
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: baiduContent }] }),
    });
    return handleResponse(resp);
  }

  async function handleResponse(resp) {
    const text = await resp.text();
    if (!resp.ok) throw new Error(`API错误 (HTTP ${resp.status}): ${text.slice(0, 200)}`);

    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error(`响应解析失败: ${text.slice(0, 200)}`); }

    let content = '';
    if (data.choices && data.choices[0]?.message?.content) {
      content = data.choices[0].message.content;
    } else if (data.result) {
      content = data.result;
    }

    if (!content) throw new Error(`API返回格式异常: ${JSON.stringify(data).slice(0, 200)}`);

    // 提取 JSON
    let json = content;
    if (json.includes('```json')) {
      json = json.split('```json')[1].split('```')[0].trim();
    } else if (json.includes('```')) {
      json = json.split('```')[1].split('```')[0].trim();
    }

    try {
      return JSON.parse(json);
    } catch (e) {
      throw new Error(`JSON解析失败: ${e.message}`);
    }
  }

  /**
   * 构建多模态消息
   */
  /**
   * 调用服务端异常校验 API
   */
  async function validateMeterReading(meterNumber, currentKwh, serverUrl) {
    if (!serverUrl || !meterNumber) return null;
    try {
      const resp = await fetch(`${serverUrl}/api/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meter_number: meterNumber, current_kwh: parseFloat(currentKwh) }),
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (e) {
      console.warn('校验API调用失败:', e.message);
      return null;
    }
  }

  /**
   * 上传 Excel 到服务端
   */
  async function uploadExcelToServer(base64Data, filename, serverUrl) {
    const resp = await fetch(`${serverUrl}/api/records/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excel_data: base64Data, filename }),
    });
    return resp.json();
  }

  function buildMessages(imageBase64, prompt) {
    return [{
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
        { type: 'text', text: prompt || DEFAULT_PROMPT },
      ],
    }];
  }

  /**
   * 双模型并行识别 + 投票
   * @returns {{ primary: object, verifier: object|null, vote: object, final: object }}
   */
  async function callDualAI(messages, primaryProvider, primaryModel, verifierProvider, verifierModel, apiKeys, secretKeys, apiUrls) {
    // 并行调用主模型
    const primaryPromise = callAI(messages, primaryProvider, primaryModel, apiKeys, secretKeys, apiUrls);

    // 副模型（如果配置了）
    let verifierPromise = Promise.resolve(null);
    const vKey = apiKeys[verifierProvider];
    if (verifierProvider && verifierModel && vKey) {
      verifierPromise = callAI(messages, verifierProvider, verifierModel, apiKeys, secretKeys, apiUrls);
    }

    const [primary, verifier] = await Promise.allSettled([primaryPromise, verifierPromise]);

    const primaryResult = primary.status === 'fulfilled' ? primary.value : null;
    const verifierResult = verifier.status === 'fulfilled' ? verifier.value : null;

    // 投票
    const vote = voteResults(primaryResult, verifierResult);

    return {
      primary: primaryResult,
      verifier: verifierResult,
      vote,
      final: primaryResult, // 以主模型结果为准
    };
  }

  /**
   * 字段级投票对比
   */
  function voteResults(primary, verifier) {
    if (!verifier) {
      return { consistent: null, details: {}, summary: '仅主模型识别（副模型未配置或调用失败）' };
    }
    if (!primary) {
      return { consistent: false, details: {}, summary: '主模型识别失败' };
    }

    const details = {};
    let disagreeCount = 0;
    const disagreeFields = [];

    for (const [field, rule] of Object.entries(VOTE_THRESHOLDS)) {
      const pVal = (primary[field] || '').toString().trim();
      const vVal = (verifier[field] || '').toString().trim();

      let match;
      if (rule.type === 'ignore') {
        match = null; // 不参与判定
      } else if (rule.type === 'exact') {
        match = pVal === vVal;
      } else if (rule.type === 'percent') {
        const pNum = parseFloat(pVal);
        const vNum = parseFloat(vVal);
        if (isNaN(pNum) && isNaN(vNum)) {
          match = true; // 两者都为空
        } else if (isNaN(pNum) || isNaN(vNum)) {
          match = false;
        } else {
          const diff = Math.abs(pNum - vNum);
          const avg = (Math.abs(pNum) + Math.abs(vNum)) / 2;
          match = avg === 0 ? true : (diff / avg) <= rule.tolerance;
        }
      } else if (rule.type === 'fuzzy') {
        match = pVal.includes(vVal) || vVal.includes(pVal) || pVal === vVal;
      } else {
        match = pVal === vVal;
      }

      details[field] = { primary: pVal, verifier: vVal, match };
      if (match === false) {
        disagreeCount++;
        disagreeFields.push(field);
      }
    }

    const consistent = disagreeCount === 0;
    const summary = consistent
      ? '双模型识别结果一致，置信度高'
      : `${disagreeFields.length} 个字段不一致: ${disagreeFields.join('、')}`;

    return { consistent, details, disagreeFields, summary };
  }
  // exports
  __mod['providers.js'].callAI = callAI;
  __mod['providers.js'].validateMeterReading = validateMeterReading;
  __mod['providers.js'].uploadExcelToServer = uploadExcelToServer;
  __mod['providers.js'].buildMessages = buildMessages;
  __mod['providers.js'].callDualAI = callDualAI;
})();

// ── export.js ──
__mod['export.js'] = {};
(function() {
  // ============================================================
  //  export.js — CSV / JSON / TXT / Excel 导出 + 本地存储
  // ============================================================

  const EXCEL_KEY = 'meter_excel_data'; // localStorage key for Excel blob

  /**
   * 将结果数据转换为统一导出格式
   */
  function normalizeResults(results) {
    return results.map(r => ({
      '文件名': r.fileName || '',
      '电表编号': r.meter_number || '',
      '电流(A)': r.current_ampere || '',
      '电压(V)': r.current_voltage || '',
      '电量(kWh)': r.current_kwh || '',
      '生产日期': r.manufacture_date || '',
      '厂家': r.manufacturer || '',
      '置信度': r.confidence || '',
      '识别时间': r.timestamp ? new Date(r.timestamp).toLocaleString() : '',
    }));
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function dateStr() {
    return new Date().toISOString().slice(0, 10);
  }

  // ── CSV ──

  function exportCSV(results) {
    const data = normalizeResults(results);
    if (!data.length) return;

    const headers = Object.keys(data[0]);
    const BOM = '\ufeff';
    let csv = BOM + headers.join(',') + '\n';

    for (const row of data) {
      const cells = headers.map(h => {
        const val = String(row[h] || '');
        // CSV 转义：包含逗号、引号或换行时用引号包裹
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          return '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      });
      csv += cells.join(',') + '\n';
    }

    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `电表识别结果_${dateStr()}.csv`);
  }

  // ── JSON ──

  function exportJSON(results) {
    const data = normalizeResults(results);
    const json = JSON.stringify(data, null, 2);
    triggerDownload(new Blob([json], { type: 'application/json' }), `电表识别结果_${dateStr()}.json`);
  }

  // ── TXT (ASCII 表格报告) ──

  function exportTXT(results, providerInfo = {}) {
    if (!results.length) return;

    const lines = [];
    lines.push('╔══════════════════════════════════════════════════════╗');
    lines.push('║             电表智能识别检测报告                    ║');
    lines.push('╚══════════════════════════════════════════════════════╝');
    lines.push('');
    lines.push(`  📅 生成时间: ${new Date().toLocaleString()}`);
    lines.push(`  🤖 识别模型: ${providerInfo.provider || ''} / ${providerInfo.model || ''}`);
    lines.push(`  📊 识别数量: ${results.length} 张`);
    lines.push('');

    // 汇总表
    lines.push('┌────┬──────────┬──────────┬──────┬──────┬──────┬────────┬──────┬──────┐');
    lines.push('│序号│ 文件名   │ 电表编号 │电流A │电压V │电量  │ 日期   │ 厂家 │置信度│');
    lines.push('├────┼──────────┼──────────┼──────┼──────┼──────┼────────┼──────┼──────┤');

    for (let idx = 0; idx < results.length; idx++) {
      const r = results[idx];
      const cells = [
        String(idx + 1).padStart(2),
        (r.fileName || '').slice(0, 10),
        (r.meter_number || '').slice(0, 10),
        (r.current_ampere || ''),
        (r.current_voltage || ''),
        (r.current_kwh || ''),
        (r.manufacture_date || ''),
        (r.manufacturer || '').slice(0, 6),
        (r.confidence || ''),
      ];
      let row = '';
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        // 中文字符算 2 个宽度
        const len = [...cell].reduce((acc, c) => acc + (c.charCodeAt(0) > 127 ? 2 : 1), 0);
        const colWidths = [4, 10, 10, 6, 6, 6, 8, 6, 6];
        const pad = Math.max(0, colWidths[i] - len);
        row += '│' + cell + ' '.repeat(pad);
      }
      lines.push(row + '│');
    }

    lines.push('└────┴──────────┴──────────┴──────┴──────┴──────┴────────┴──────┴──────┘');

    // 详细结果
    lines.push('\n' + '━'.repeat(50));
    lines.push('  详细识别结果');
    lines.push('━'.repeat(50));

    for (let idx = 0; idx < results.length; idx++) {
      const r = results[idx];
      lines.push(`\n  [${idx + 1}] ${r.fileName || '未知'}`);
      lines.push(`  ✅ 电表编号: ${r.meter_number || ''}`);
      lines.push(`     ⚡ 电流: ${r.current_ampere || ''} A | 电压: ${r.current_voltage || ''} V | 电量: ${r.current_kwh || ''} kWh`);
      lines.push(`     📅 日期: ${r.manufacture_date || ''} | 🏭 厂家: ${r.manufacturer || ''} | 置信度: ${r.confidence || ''}`);
      if (r.raw_observations) {
        lines.push(`     📝 观察: ${r.raw_observations}`);
      }
    }

    triggerDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `电表识别报告_${dateStr()}.txt`);
  }

  // ── 生成报告预览文本 ──

  function generateReport(results, providerInfo = {}) {
    if (!results.length) return '暂无数据';

    const lines = [];
    lines.push('╔══════════════════════════════════════════════════════╗');
    lines.push('║             电表智能识别检测报告                    ║');
    lines.push('╚══════════════════════════════════════════════════════╝');
    lines.push('');
    lines.push(`  📅 生成时间: ${new Date().toLocaleString()}`);
    lines.push(`  🤖 识别模型: ${providerInfo.provider || ''} / ${providerInfo.model || ''}`);
    lines.push(`  📊 识别数量: ${results.length} 张`);
    lines.push('');

    for (let idx = 0; idx < results.length; idx++) {
      const r = results[idx];
      lines.push(`  [${idx + 1}] ${r.fileName || '未知'}`);
      lines.push(`  电表编号: ${r.meter_number || '-'}  电量: ${r.current_kwh || '-'} kWh`);
      lines.push(`  电流: ${r.current_ampere || '-'} A  电压: ${r.current_voltage || '-'} V`);
      lines.push(`  日期: ${r.manufacture_date || '-'}  厂家: ${r.manufacturer || '-'}`);
      lines.push(`  置信度: ${r.confidence || '-'}`);
      if (r.raw_observations) {
        lines.push(`  观察: ${r.raw_observations}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  // ============================================================
  //  Excel 本地存储（SheetJS / xlsx）
  // ============================================================

  /**
   * 构建 Excel 工作簿（不存在时创建）
   */
  function getOrCreateWorkbook() {
    let wb;
    try {
      const saved = localStorage.getItem(EXCEL_KEY);
      if (saved) {
        // xlsx 库通过 XLSX 全局变量访问（非模块环境下）
        const XLSX = window.XLSX;
        if (XLSX) {
          wb = XLSX.read(saved, { type: 'base64' });
          return wb;
        }
      }
    } catch (e) { /* 解析失败则重建 */ }

    // 创建新工作簿
    const XLSX = window.XLSX;
    if (!XLSX) return null;

    const wsData = [
      ['序号', '文件名', '电表编号',
       '电流A(主模型)', '电压V(主模型)', '电量kWh(主模型)',
       '电流A(副模型)', '电压V(副模型)', '电量kWh(副模型)',
       '生产日期', '厂家', '置信度', '投票结果', '识别时间', '原始观察'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '电表识别记录');
    return wb;
  }

  /**
   * 保存工作簿到 localStorage
   */
  function saveWorkbook(wb) {
    const XLSX = window.XLSX;
    if (!XLSX || !wb) return;
    try {
      const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
      localStorage.setItem(EXCEL_KEY, base64);
    } catch (e) {
      console.error('保存 Excel 失败:', e);
    }
  }

  /**
   * 追加一条识别记录到本地 Excel
   */
  function appendToLocalExcel(record) {
    const XLSX = window.XLSX;
    if (!XLSX) {
      console.warn('XLSX 库未加载，跳过 Excel 追加');
      return;
    }

    const wb = getOrCreateWorkbook();
    if (!wb) return;

    const ws = wb.Sheets['电表识别记录'] || wb.Sheets[wb.SheetNames[0]];
    if (!ws) return;

    // 转成数组找下一行
    const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
    const nextRow = data.length + 1;

    // 写入数据
    const v = (val) => val != null ? String(val) : '';
    const row = [
      data.length,                                    // 序号
      v(record.fileName),
      v(record.meter_number),
      v(record.current_ampere),                       // 主模型电流
      v(record.current_voltage),                      // 主模型电压
      v(record.current_kwh),                          // 主模型电量
      v(record.verifierResult?.current_ampere),       // 副模型电流
      v(record.verifierResult?.current_voltage),      // 副模型电压
      v(record.verifierResult?.current_kwh),          // 副模型电量
      v(record.manufacture_date),
      v(record.manufacturer),
      v(record.confidence),
      record.voteConsistent === true ? '一致' : record.voteConsistent === false ? '不一致' : 'N/A',
      record.timestamp ? new Date(record.timestamp).toLocaleString() : '',
      v(record.raw_observations),
    ];

    XLSX.utils.sheet_add_aoa(ws, [row], { origin: `A${nextRow}` });
    saveWorkbook(wb);
  }

  /**
   * 导出本地 Excel 文件（触发下载）
   */
  function downloadLocalExcel() {
    const XLSX = window.XLSX;
    if (!XLSX) return;

    const base64 = localStorage.getItem(EXCEL_KEY);
    if (!base64) return;

    const wb = XLSX.read(base64, { type: 'base64' });
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `电表识别记录_${dateStr}.xlsx`);
  }

  /**
   * 获取本地 Excel 的 base64 数据（用于上传）
   */
  function getLocalExcelBase64() {
    const base64 = localStorage.getItem(EXCEL_KEY);
    if (!base64) return null;
    return base64;
  }

  /**
   * 清空本地 Excel
   */
  function clearLocalExcel() {
    localStorage.removeItem(EXCEL_KEY);
  }

  /**
   * 获取 Excel 记录数
   */
  function getExcelRecordCount() {
    const XLSX = window.XLSX;
    if (!XLSX) return 0;
    const base64 = localStorage.getItem(EXCEL_KEY);
    if (!base64) return 0;
    try {
      const wb = XLSX.read(base64, { type: 'base64' });
      const ws = wb.Sheets['电表识别记录'] || wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
      return Math.max(0, data.length - 1); // 减去表头
    } catch (e) { return 0; }
  }
  // exports
  __mod['export.js'].exportCSV = exportCSV;
  __mod['export.js'].exportJSON = exportJSON;
  __mod['export.js'].exportTXT = exportTXT;
  __mod['export.js'].generateReport = generateReport;
  __mod['export.js'].appendToLocalExcel = appendToLocalExcel;
  __mod['export.js'].downloadLocalExcel = downloadLocalExcel;
  __mod['export.js'].getLocalExcelBase64 = getLocalExcelBase64;
  __mod['export.js'].clearLocalExcel = clearLocalExcel;
  __mod['export.js'].getExcelRecordCount = getExcelRecordCount;
})();

// ── ui/recognize.js ──
__mod['ui/recognize.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  const { PROVIDERS, DEFAULT_PROMPT, FIELDS } = __mod['config.js'];
  const { initImageList } = __mod['ui/image-list.js'];
  const { initImagePreview, prevImage, nextImage } = __mod['ui/image-preview.js'];
  const { initProgressBar, resetProgress } = __mod['ui/progress-bar.js'];
  const { showToast } = __mod['ui/toast.js'];
  const { showModal, closeModal } = __mod['ui/modal.js'];
  const { saveResults } = __mod['store.js'];
  const { renderResultDetail, renderEditForm } = __mod['ui/result-card.js'];
  const { callDualAI, buildMessages, validateMeterReading } = __mod['providers.js'];
  const { compressImage, getBase64 } = __mod['image-utils.js'];
  const { exportCSV, exportJSON, exportTXT, appendToLocalExcel } = __mod['export.js'];
  // ============================================================
  //  recognize.js — 图片页：缩略图列表 + 预览 + 模型选择 + 批量识别
  // ============================================================













  function initRecognize() {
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

        // 服务端异常校验
        try {
          const serverUrl = store.get('serverUrl');
          if (serverUrl && record.meter_number) {
            const validation = await validateMeterReading(record.meter_number, record.current_kwh, serverUrl);
            if (validation) {
              record.validation = validation;
            }
          }
        } catch (e) { console.warn('服务端校验失败:', e); }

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
  // exports
  __mod['ui/recognize.js'].initRecognize = initRecognize;
})();

// ── ui/results.js ──
__mod['ui/results.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  const { SORT_OPTIONS } = __mod['config.js'];
  const { renderResultCard, renderResultDetail, renderEditForm, renderExportModal } = __mod['ui/result-card.js'];
  const { showToast } = __mod['ui/toast.js'];
  const { showModal, closeModal } = __mod['ui/modal.js'];
  const { saveResults } = __mod['store.js'];
  const { exportCSV, exportJSON, exportTXT, downloadLocalExcel, getLocalExcelBase64, clearLocalExcel, getExcelRecordCount } = __mod['export.js'];
  // ============================================================
  //  results.js — 结果页：搜索 + 排序 + 列表 + 编辑/删除/导出
  // ============================================================








  function initResults() {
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

  function renderResultsList() {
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
  // exports
  __mod['ui/results.js'].initResults = initResults;
  __mod['ui/results.js'].renderResultsList = renderResultsList;
})();

// ── ui/settings.js ──
__mod['ui/settings.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  const { PROVIDERS, DEFAULT_PROMPT, VERIFIER_DEFAULTS } = __mod['config.js'];
  const persistSettings = __mod['store.js'].saveSettings;
  const { loadSettings } = __mod['store.js'];
  const { showToast } = __mod['ui/toast.js'];
  // ============================================================
  //  settings.js — 设置页：提供商/API Key/提示词
  // ============================================================





  function initSettings() {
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
  // exports
  __mod['ui/settings.js'].initSettings = initSettings;
})();

// ── ui/report.js ──
__mod['ui/report.js'] = {};
(function() {
  // imports
  const { generateReport } = __mod['export.js'];
  const store = __mod['state.js'].default;
  // ============================================================
  //  report.js — ASCII 表格格式报告预览
  // ============================================================



  function initReport() {
    store.subscribe('results', () => renderReport());
  }

  function renderReport() {
    const container = document.getElementById('reportText');
    if (!container) return;

    const results = store.get('results') || [];
    const providerInfo = {
      provider: store.get('provider'),
      model: store.get('model'),
    };

    container.textContent = generateReport(results, providerInfo);
  }
  // exports
  __mod['ui/report.js'].initReport = initReport;
  __mod['ui/report.js'].renderReport = renderReport;
})();

// ── app.js ──
__mod['app.js'] = {};
(function() {
  // imports
  const store = __mod['state.js'].default;
  const { DEFAULT_PROMPT, PROVIDERS } = __mod['config.js'];
  const { loadSettings, loadResults } = __mod['store.js'];
  const { applyTheme, toggleTheme } = __mod['ui/theme.js'];
  const { initModal, closeModal } = __mod['ui/modal.js'];
  const { initNav, switchPage } = __mod['ui/nav.js'];
  const { initRecognize } = __mod['ui/recognize.js'];
  const { initResults } = __mod['ui/results.js'];
  const { initSettings } = __mod['ui/settings.js'];
  const { initReport } = __mod['ui/report.js'];
  const { showToast } = __mod['ui/toast.js'];
  // ============================================================
  //  app.js — v3.0 启动引导
  // ============================================================












  // ── 初始化 ──

  function init() {
    // 1. 加载持久化数据
    loadSettings();
    loadResults();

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

  function boot() {
    if (_booted) return;
    _booted = true;

    // 导航按钮点击
    document.querySelectorAll('.nav button[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        switchPage(btn.dataset.tab);
      });
    });
    init();
  }

  document.addEventListener('DOMContentLoaded', boot);

  // 捆绑模式保底：如果 DOM 已就绪（同步脚本场景），直接执行
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(boot, 0);
  }
})();

})();