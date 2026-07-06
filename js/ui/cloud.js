// ============================================================
//  cloud.js — 云端数据查询（COS + sql.js）
//  在结果页点击"云端查询"时通过 Modal 展示
// ============================================================

import {
  initCOS, downloadDatabase, queryMeters, queryMeterHistory,
  detectAnomalyLocal, getDbStats, isCosConfigured
} from '../cos.js';
import store from '../state.js';
import { showToast } from './toast.js';

/**
 * 渲染云端查询 Modal
 */
export function renderCloudQueryModal() {
  return `
    <div class="modal-title">🔍 云端数据查询</div>
    <div id="cloudQueryContent">
      <div style="text-align:center;padding:20px;color:var(--text2)">
        <div class="spinner"></div>
        <p style="margin-top:12px">正在连接云端数据库...</p>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-outline btn-block" onclick="window.closeModal()">关闭</button>
    </div>
  `;
}

/**
 * 初始化云端查询（在 Modal 渲染后调用）
 */
export async function initCloudQuery() {
  const container = document.getElementById('cloudQueryContent');
  if (!container) return;

  if (!isCosConfigured()) {
    container.innerHTML = _renderNotConfigured();
    return;
  }

  try {
    // 初始化 COS
    const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    initCOS({
      bucket: settings.cosBucket,
      region: settings.cosRegion || 'ap-guangzhou',
      secretId: settings.cosSecretId,
      secretKey: settings.cosSecretKey,
    });

    // 下载数据库
    container.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text2)">
      <div class="spinner"></div>
      <p style="margin-top:12px">正在下载数据库...</p>
    </div>`;

    const { stats, updated } = await downloadDatabase();

    container.innerHTML = _renderMainPanel(stats, updated);
    _bindEvents();
  } catch (err) {
    container.innerHTML = _renderError(err.message);
  }
}

// ── 子面板渲染 ──

function _renderNotConfigured() {
  return `
    <div style="text-align:center;padding:24px;color:var(--text2)">
      <div style="font-size:48px;margin-bottom:12px">☁️</div>
      <p style="font-weight:500;margin-bottom:8px">COS 未配置</p>
      <p style="font-size:13px">请先在「设置」页配置腾讯云 COS 参数<br>
      (Bucket、Region、SecretId、SecretKey)</p>
    </div>
  `;
}

function _renderError(msg) {
  return `
    <div style="text-align:center;padding:24px;color:var(--danger)">
      <div style="font-size:48px;margin-bottom:12px">⚠️</div>
      <p style="font-weight:500;margin-bottom:8px">连接失败</p>
      <p style="font-size:13px">${_esc(msg)}</p>
      <p style="font-size:12px;color:var(--text2);margin-top:8px">
        请确认: PC 端已执行 python cli.py sync 上传数据库
      </p>
      <button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="window._retryCloudQuery()">🔄 重试</button>
    </div>
  `;
}

function _renderMainPanel(stats, updated) {
  const updateBadge = updated
    ? '<span style="font-size:11px;color:var(--success)">● 已更新</span>'
    : '<span style="font-size:11px;color:var(--text2)">● 已是最新</span>';

  return `
    <div style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-weight:600">📊 数据库概况</span>
        ${updateBadge}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-size:13px">
        <div style="background:var(--bg);border-radius:8px;padding:10px;text-align:center">
          <div style="font-size:20px;font-weight:700">${stats.meterCount}</div>
          <div style="color:var(--text2)">电表数</div>
        </div>
        <div style="background:var(--bg);border-radius:8px;padding:10px;text-align:center">
          <div style="font-size:20px;font-weight:700">${stats.recordCount}</div>
          <div style="color:var(--text2)">记录数</div>
        </div>
        <div style="background:var(--bg);border-radius:8px;padding:10px;text-align:center">
          <div style="font-size:14px;font-weight:600">${stats.latestSync || '-'}</div>
          <div style="color:var(--text2)">最新记录</div>
        </div>
      </div>
    </div>

    <!-- 电表搜索 -->
    <div style="margin-bottom:12px">
      <div style="display:flex;gap:8px">
        <input type="text" id="cloudSearchInput" placeholder="输入电表编号或厂家搜索..."
          style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--bg);color:var(--text)">
        <button class="btn btn-primary btn-sm" id="cloudSearchBtn">搜索</button>
      </div>
    </div>

    <!-- 搜索结果 -->
    <div id="cloudSearchResults" style="max-height:300px;overflow-y:auto">
      <p style="font-size:13px;color:var(--text2);text-align:center;padding:16px">
        输入电表编号搜索，或点击「搜索」查看全部电表
      </p>
    </div>
  `;
}

function _renderMeterList(meters) {
  if (!meters.length) {
    return `<p style="font-size:13px;color:var(--text2);text-align:center;padding:16px">未找到匹配的电表</p>`;
  }

  return meters.map(m => `
    <div class="result-item" onclick="window._cloudShowHistory('${_esc(m.meter_number)}')" style="cursor:pointer">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-weight:500">🔌 ${_esc(m.meter_number)}</div>
          <div style="font-size:12px;color:var(--text2)">${_esc(m.manufacturer || '未知厂家')} ${m.install_date ? '· ' + m.install_date : ''}</div>
        </div>
        <span style="font-size:12px;color:var(--text2)">${m.address ? '📍 ' + _esc(m.address) : ''}</span>
      </div>
    </div>
  `).join('');
}

function _renderHistoryPanel(meterNumber, history) {
  if (!history.length) {
    return `
      <div style="margin-top:8px">
        <div style="font-weight:600;margin-bottom:8px">📋 ${_esc(meterNumber)} — 历史读数</div>
        <p style="font-size:13px;color:var(--text2);text-align:center;padding:16px">暂无历史记录</p>
        <button class="btn btn-outline btn-sm btn-block" onclick="window._cloudBackToList()">← 返回列表</button>
      </div>
    `;
  }

  const rows = history.map((h, i) => {
    const date = h.reading_date || '-';
    const kwh = h.reading_kwh != null ? Number(h.reading_kwh).toFixed(1) : '-';
    const consumption = h.consumption_kwh != null
      ? `<span style="color:var(--text2)">用电 ${Number(h.consumption_kwh).toFixed(1)} kWh</span>`
      : '';

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
        <span>📅 ${date}</span>
        <span style="font-weight:600;font-family:monospace">${kwh} kWh</span>
        <span>${consumption}</span>
      </div>
    `;
  }).join('');

  return `
    <div style="margin-top:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-weight:600">📋 ${_esc(meterNumber)} — 历史读数</span>
        <button class="btn btn-outline btn-sm" onclick="window._cloudBackToList()">← 返回</button>
      </div>
      <div style="max-height:260px;overflow-y:auto">${rows}</div>
      <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px"
        onclick="window._cloudCheckAnomaly('${_esc(meterNumber)}')">🔬 离线异常检测</button>
    </div>
  `;
}

function _renderAnomalyResult(meterNumber, result) {
  const statusIcon = result.status === 'normal' ? '✅' : result.status === 'abnormal' ? '🚨' : 'ℹ️';
  const statusText = result.status === 'normal' ? '正常' : result.status === 'abnormal' ? '异常' : '未知';
  const bgColor = result.status === 'normal' ? '#e8f5e9' : result.status === 'abnormal' ? '#fbe9e7' : '#fff3e0';

  const reasonsHtml = result.reasons.length
    ? result.reasons.map(r => `<div style="margin-top:4px">• ${_esc(r)}</div>`).join('')
    : '';

  return `
    <div style="margin-top:12px;padding:12px;background:${bgColor};border-radius:8px;font-size:13px">
      <div style="font-weight:600;margin-bottom:4px">${statusIcon} 离线异常检测: ${statusText}</div>
      ${result.lastReading != null ? `<div style="color:var(--text2)">上次读数: ${Number(result.lastReading).toFixed(1)} kWh (${result.lastDate || ''})</div>` : ''}
      ${reasonsHtml ? `<div style="color:var(--danger);margin-top:4px">${reasonsHtml}</div>` : ''}
      ${result.suggestion ? `<div style="color:var(--text2);margin-top:4px">💡 ${_esc(result.suggestion)}</div>` : ''}
    </div>
    <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px" onclick="window._cloudBackToList()">← 返回列表</button>
  `;
}

// ── 事件绑定 ──

function _bindEvents() {
  const searchBtn = document.getElementById('cloudSearchBtn');
  const searchInput = document.getElementById('cloudSearchInput');

  const doSearch = () => {
    const keyword = searchInput?.value || '';
    const meters = queryMeters(keyword);
    const resultsEl = document.getElementById('cloudSearchResults');
    if (resultsEl) {
      resultsEl.innerHTML = _renderMeterList(meters);
    }
  };

  if (searchBtn) searchBtn.addEventListener('click', doSearch);
  if (searchInput) searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });
}

// ── 窗口回调 ──

window._retryCloudQuery = function() {
  initCloudQuery();
};

window._cloudShowHistory = function (meterNumber) {
  const history = queryMeterHistory(meterNumber);
  const resultsEl = document.getElementById('cloudSearchResults');
  if (resultsEl) {
    resultsEl.innerHTML = _renderHistoryPanel(meterNumber, history);
  }
};

window._cloudBackToList = function () {
  const meters = queryMeters('');
  const resultsEl = document.getElementById('cloudSearchResults');
  if (resultsEl) {
    resultsEl.innerHTML = _renderMeterList(meters);
  }
};

window._cloudCheckAnomaly = function (meterNumber) {
  const latest = queryMeterHistory(meterNumber, 1);
  if (!latest.length) {
    showToast('无历史数据，无法进行异常检测');
    return;
  }
  const currentKwh = latest[0].reading_kwh;
  const result = detectAnomalyLocal(meterNumber, currentKwh);
  const resultsEl = document.getElementById('cloudSearchResults');
  if (resultsEl) {
    resultsEl.innerHTML = _renderAnomalyResult(meterNumber, result);
  }
};

// ── 工具函数 ──

function _esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
