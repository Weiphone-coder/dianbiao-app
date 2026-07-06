// ============================================================
//  history.js — 电表历史读数查询窗口（COS + sql.js 离线查询）
//  工作流程: 下载 COS 上的 meter_data.db → sql.js 本地查询
//  无需后端服务运行，节省费用
// ============================================================

import {
  initCOS, downloadDatabase, queryMeters, queryMeterHistory,
  detectAnomalyLocal, getDbStats, isCosConfigured, checkDatabaseUpdate
} from '../cos.js';
import store from '../state.js';
import { showToast } from './toast.js';

/**
 * 渲染历史查询 Modal
 */
export function renderHistoryModal() {
  return `
    <div class="modal-title">📊 电表历史读数查询（离线数据库）</div>
    <div id="historyQueryContent">
      <div style="text-align:center;padding:20px;color:var(--text2)">
        <div class="spinner"></div>
        <p style="margin-top:12px">正在检查云端数据库...</p>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-outline btn-block" onclick="window.closeModal()">关闭</button>
    </div>
  `;
}

/**
 * 初始化历史查询（在 Modal 渲染后调用）
 */
export async function initHistoryQuery() {
  const container = document.getElementById('historyQueryContent');
  if (!container) return;

  // 检查 COS 配置
  if (!isCosConfigured()) {
    container.innerHTML = renderNotConfigured();
    return;
  }

  try {
    // 初始化 COS
    const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    initCOS({
      bucket: settings.cosBucket || undefined,
      region: settings.cosRegion || undefined,
      secretId: settings.cosSecretId || undefined,
      secretKey: settings.cosSecretKey || undefined,
    });

    // 下载/更新数据库（自动 ETag 缓存）
    container.innerHTML = renderDownloadProgress(0);

    const { stats, updated } = await downloadDatabase(function(pct) {
      var bar = document.getElementById('historyProgressBar');
      var txt = document.getElementById('historyProgressText');
      var hint = document.getElementById('historyProgressHint');
      if (pct < 0) {
        if (bar) bar.style.width = '100%';
        if (txt) txt.textContent = '正在初始化数据库引擎... (约30-60秒)';
        if (hint) hint.textContent = 'sql.js WASM 编译 + 34MB 数据加载到内存';
        return;
      }
      if (bar) bar.style.width = Math.round(pct) + '%';
      if (txt) txt.textContent = '正在下载数据库... ' + Math.round(pct) + '%';
    });

    container.innerHTML = renderMainPanel(stats, updated);
    bindEvents();
  } catch (err) {
    container.innerHTML = renderError(err.message);
  }
}

// ── 面板渲染 ──

function renderNotConfigured() {
  return `
    <div style="text-align:center;padding:24px;color:var(--text2)">
      <div style="font-size:48px;margin-bottom:12px">☁️</div>
      <p style="font-weight:500;margin-bottom:8px">COS 未配置</p>
      <p style="font-size:13px">请先在「设置」页配置腾讯云 COS 参数<br>
      (Bucket、Region、SecretId、SecretKey)<br>
      <span style="color:var(--warn)">配置后可下载云端数据库进行离线查询</span></p>
    </div>
  `;
}

function renderError(msg) {
  return `
    <div style="text-align:center;padding:24px;color:var(--danger)">
      <div style="font-size:48px;margin-bottom:12px">⚠️</div>
      <p style="font-weight:500;margin-bottom:8px">数据库加载失败</p>
      <p style="font-size:13px">${escHtml(msg)}</p>
      <p style="font-size:12px;color:var(--text2);margin-top:8px">
        💡 请确认: PC 端已执行 <code>python cli.py sync</code> 将数据库同步到云端<br>
        首次使用需先在 PC 端运行同步脚本
      </p>
      <button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="window.closeModal();window._openHistoryModal && window._openHistoryModal()">🔄 重试</button>
    </div>
  `;
}

function renderMainPanel(stats, updated) {
  const updateBadge = updated
    ? '<span style="font-size:11px;color:var(--success)">● 已更新</span>'
    : '<span style="font-size:11px;color:var(--text2)">● 缓存命中</span>';

  return `
    <!-- 数据库概况 -->
    <div style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-weight:600">📊 云端数据库概况</span>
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

    <!-- 搜索栏 -->
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <input type="text" id="historySearchInput" placeholder="输入电表编号或厂家搜索..."
        style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--bg);color:var(--text)">
      <button class="btn btn-primary btn-sm" id="historySearchBtn">搜索</button>
    </div>

    <!-- 电表列表 -->
    <div id="historyMeterList" style="max-height:220px;overflow-y:auto;margin-bottom:12px">
      <p style="font-size:13px;color:var(--text2);text-align:center;padding:16px">
        输入电表编号搜索，或直接点击「搜索」查看全部电表
      </p>
    </div>

    <!-- 历史记录详情 -->
    <div id="historyDetail" style="display:none"></div>
  `;
}

// ── 事件绑定 ──

function bindEvents() {
  const searchBtn = document.getElementById('historySearchBtn');
  const searchInput = document.getElementById('historySearchInput');

  const doSearch = () => {
    const keyword = (searchInput?.value || '').trim();
    let meters;
    try {
      meters = queryMeters(keyword || '', 100);
    } catch (e) {
      const meterList = document.getElementById('historyMeterList');
      if (meterList) meterList.innerHTML = `<p style="color:var(--danger);text-align:center;padding:16px">查询失败: ${escHtml(e.message)}</p>`;
      return;
    }

    const meterList = document.getElementById('historyMeterList');
    if (meterList) meterList.innerHTML = renderMeterList(meters);

    // 隐藏详情
    const detail = document.getElementById('historyDetail');
    if (detail) detail.style.display = 'none';
  };

  if (searchBtn) searchBtn.addEventListener('click', doSearch);
  if (searchInput) searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });
}

// ── 渲染函数 ──

function renderMeterList(meters) {
  if (!meters.length) {
    return `<p style="font-size:13px;color:var(--text2);text-align:center;padding:16px">未找到匹配的电表</p>`;
  }

  return meters.map(m => `
    <div class="result-item" onclick="window._historyShowRecords('${escHtml(m.meter_number)}')" style="cursor:pointer">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-weight:500">🔌 ${escHtml(m.meter_number)}</div>
          <div style="font-size:12px;color:var(--text2)">
            ${escHtml(m.manufacturer || '未知厂家')}
            ${m.install_date ? '· 安装: ' + m.install_date : ''}
            ${m.address ? '· ' + escHtml(m.address) : ''}
          </div>
        </div>
        <span style="font-size:20px;color:var(--text2)">›</span>
      </div>
    </div>
  `).join('');
}

function renderHistoryRecords(meterNumber, records) {
  if (!records.length) {
    return `
      <div style="margin-top:8px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <button class="btn btn-outline btn-sm" onclick="window._historyBackToList()">← 返回列表</button>
          <span style="font-weight:600">📋 ${escHtml(meterNumber)}</span>
        </div>
        <p style="font-size:13px;color:var(--text2);text-align:center;padding:24px">
          📭 暂无历史读数记录<br>
          <span style="font-size:11px">识别结果上传后需在 PC 端运行 sync 同步到数据库</span>
        </p>
      </div>
    `;
  }

  const rows = records.map((r, i) => {
    const date = r.reading_date || '-';
    const kwh = r.reading_kwh != null ? Number(r.reading_kwh).toFixed(1) : '-';
    const consumption = r.consumption_kwh != null
      ? `用电 ${Number(r.consumption_kwh).toFixed(1)} kWh`
      : '';
    const sourceLabel = r.source === 'ai_recognition' ? '🤖 AI' :
                        r.source === 'manual' ? '✍ 手动' :
                        r.source === 'import' ? '📥 导入' : r.source || '';

    // 异常标记：用电量为负数
    const isAbnormal = r.consumption_kwh != null && Number(r.consumption_kwh) < 0;

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px">
        <div style="flex:1">
          <span>📅 ${date}</span>
          <span style="font-size:11px;color:var(--text2);margin-left:6px">${sourceLabel}</span>
        </div>
        <div style="flex:1;text-align:center">
          <span style="font-weight:600;font-family:monospace;font-size:15px;${isAbnormal ? 'color:var(--danger)' : ''}">
            ${kwh} kWh
          </span>
        </div>
        <div style="flex:1;text-align:right;font-size:12px">
          <span style="color:var(--text2)">${consumption}</span>
        </div>
      </div>
    `;
  }).join('');

  // 累计用电统计
  const sorted = [...records].sort((a, b) =>
    new Date(b.reading_date) - new Date(a.reading_date)
  );
  const totalConsumption = records.length >= 2
    ? (Number(sorted[0].reading_kwh) - Number(sorted[sorted.length - 1].reading_kwh)).toFixed(1)
    : null;

  // 最近一次读数
  const latestReading = sorted[0]?.reading_kwh != null ? Number(sorted[0].reading_kwh).toFixed(1) : null;

  return `
    <div style="margin-top:8px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <button class="btn btn-outline btn-sm" onclick="window._historyBackToList()">← 返回列表</button>
        <span style="font-weight:600">📋 ${escHtml(meterNumber)} — ${records.length} 条记录</span>
      </div>
      ${latestReading ? `
        <div style="font-size:12px;color:var(--text2);margin-bottom:8px;padding:6px 10px;background:var(--bg);border-radius:6px">
          📌 最新读数: <strong>${latestReading} kWh</strong>
          ${totalConsumption ? ` | 📊 累计用电: ${totalConsumption} kWh（${sorted.length} 次读数）` : ''}
        </div>
      ` : ''}
      <div style="max-height:300px;overflow-y:auto">${rows}</div>
      <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px"
        onclick="window._historyCheckAnomaly('${escHtml(meterNumber)}')">🔬 离线异常检测</button>
    </div>
  `;
}

function renderAnomalyResult(meterNumber, result) {
  const statusIcon = result.status === 'normal' ? '✅' : result.status === 'abnormal' ? '🚨' : 'ℹ️';
  const statusText = result.status === 'normal' ? '正常' : result.status === 'abnormal' ? '异常' : '未知';
  const bgColor = result.status === 'normal' ? '#e8f5e9' : result.status === 'abnormal' ? '#fbe9e7' : '#fff3e0';

  const reasonsHtml = result.reasons.length
    ? result.reasons.map(r => `<div style="margin-top:4px">• ${escHtml(r)}</div>`).join('')
    : '';

  return `
    <div style="margin-top:12px;padding:12px;background:${bgColor};border-radius:8px;font-size:13px">
      <div style="font-weight:600;margin-bottom:4px">${statusIcon} 离线异常检测: ${statusText}</div>
      ${result.lastReading != null ? `<div style="color:var(--text2)">上次读数: ${Number(result.lastReading).toFixed(1)} kWh (${result.lastDate || ''})</div>` : ''}
      ${reasonsHtml ? `<div style="color:var(--danger);margin-top:4px">${reasonsHtml}</div>` : ''}
      ${result.suggestion ? `<div style="color:var(--text2);margin-top:4px">💡 ${escHtml(result.suggestion)}</div>` : ''}
    </div>
    <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px" onclick="window._historyBackToList()">← 返回列表</button>
  `;
}

// ── 窗口回调 ──

window._historyShowRecords = function (meterNumber) {
  const detail = document.getElementById('historyDetail');
  const meterList = document.getElementById('historyMeterList');

  if (detail) {
    detail.style.display = '';
    detail.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text2)">
      <div class="spinner"></div>
      <p style="margin-top:8px">加载历史记录...</p>
    </div>`;
  }

  try {
    const records = queryMeterHistory(meterNumber, 100);
    if (detail) {
      detail.innerHTML = renderHistoryRecords(meterNumber, records);
    }
    if (meterList) meterList.style.display = 'none';
  } catch (e) {
    if (detail) {
      detail.innerHTML = `<p style="color:var(--danger);text-align:center;padding:16px">
        加载失败: ${escHtml(e.message)}
      </p>`;
    }
  }
};

window._historyBackToList = function () {
  const detail = document.getElementById('historyDetail');
  const meterList = document.getElementById('historyMeterList');
  if (detail) detail.style.display = 'none';
  if (meterList) meterList.style.display = '';
};

window._historyCheckAnomaly = function (meterNumber) {
  // 查询最近一次读数作为本次读数参考
  const history = queryMeterHistory(meterNumber, 1);
  if (!history.length) {
    showToast('无历史数据，无法进行异常检测');
    return;
  }
  const currentKwh = history[0].reading_kwh;
  const result = detectAnomalyLocal(meterNumber, currentKwh);
  const detail = document.getElementById('historyDetail');
  if (detail) {
    detail.innerHTML = renderAnomalyResult(meterNumber, result);
  }
};

// ── 工具函数 ──

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderDownloadProgress(pct) {
  return `<div style="text-align:center;padding:20px;color:var(--text2)">
    <div class="spinner"></div>
    <p style="margin-top:12px" id="historyProgressText">正在下载数据库... ${Math.round(pct)}%</p>
    <p style="font-size:11px;color:var(--text2);margin-top:4px" id="historyProgressHint">数据库约 34MB，首次下载约需 1-3 分钟</p>
    <div style="width:80%;max-width:300px;height:6px;background:var(--border);border-radius:3px;margin:12px auto 0;overflow:hidden">
    <div id="historyProgressBar" style="width:${Math.round(pct)}%;height:100%;background:var(--primary);border-radius:3px;transition:width .3s"></div>
    </div></div>`;
}
