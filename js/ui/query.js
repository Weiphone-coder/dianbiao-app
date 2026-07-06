// ============================================================
//  query.js — 云端数据库查询页（COS + sql.js 离线查询）
// ============================================================

import { initCOS, downloadDatabase, queryMeterRecords, queryDailyReadings, getDbStats, isCosConfigured, clearDatabaseCache } from '../cos.js';
import store from '../state.js';
import { showToast } from './toast.js';

let currentTab = 'records';
let lastRecordsResult = null;
let lastBillingResult = null;
let _inited = false;

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderDownloadProgress(pct) {
  return '<div style="text-align:center;padding:20px;color:var(--text2)">'
    + '<div class="spinner"></div>'
    + '<p style="margin-top:12px" id="queryProgressText">正在下载数据库... ' + Math.round(pct) + '%</p>'
    + '<p style="font-size:11px;color:var(--text2);margin-top:4px" id="queryProgressHint">数据库约 34MB，首次下载约需 1-3 分钟</p>'
    + '<div style="width:80%;max-width:300px;height:6px;background:var(--border);border-radius:3px;margin:12px auto 0;overflow:hidden">'
    + '<div id="queryProgressBar" style="width:' + Math.round(pct) + '%;height:100%;background:var(--primary);border-radius:3px;transition:width .3s"></div>'
    + '</div></div>';
}

window._retryQuery = function() {
  _inited = false;
  lastRecordsResult = null;
  lastBillingResult = null;
  initQuery();
};

export async function initQuery() {
  if (_inited) return;
  _inited = true;
  const container = document.getElementById('queryContent');
  if (!container) return;
  if (!isCosConfigured()) {
    container.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text2)"><div style="font-size:48px;margin-bottom:12px">☁️</div><p style="font-weight:500;margin-bottom:8px">COS 未配置</p><p style="font-size:13px">请先在「设置」页配置腾讯云 COS 参数</p></div>';
    return;
  }
  try {
    const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    initCOS({ bucket: settings.cosBucket || undefined, region: settings.cosRegion || undefined, secretId: settings.cosSecretId || undefined, secretKey: settings.cosSecretKey || undefined });
    container.innerHTML = renderDownloadProgress(0);
    const { stats, updated } = await downloadDatabase(function(pct) {
      var bar = document.getElementById('queryProgressBar');
      var txt = document.getElementById('queryProgressText');
      var hint = document.getElementById('queryProgressHint');
      if (pct < 0) {
        // 阶段切换：下载完成 → 加载引擎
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
    var msg = escHtml(err.message);
    var hint = (msg.indexOf('no such table') !== -1)
      ? '<p style="font-size:12px;color:var(--text2);margin-top:8px">💡 数据库表缺失，请在 PC 端运行 <code>python cli.py sync</code><br>首次运行会自动建表并同步数据到云端</p>'
      : '<p style="font-size:12px;color:var(--text2);margin-top:8px">💡 请确认 PC 端已运行 <code>python cli.py sync</code> 同步数据库<br>如刚运行过 sync，请等待 1-2 分钟后点击刷新</p>'
      + '<button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="window._retryQuery()">🔄 重试</button>';
    container.innerHTML = '<div style="text-align:center;padding:24px;color:var(--danger)"><div style="font-size:48px;margin-bottom:12px">⚠️</div><p style="font-weight:500">数据库加载失败</p><p style="font-size:13px;margin-top:4px">' + msg + '</p>' + hint + '</div>';
  }
}

function renderMainPanel(stats, updated) {
  var badge = updated ? '<span style="font-size:11px;color:var(--success)">● 已更新</span>' : '<span style="font-size:11px;color:var(--text2)">● 缓存命中</span>';
  return '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-weight:600">📊 云端数据库</span>' + badge + '</div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;font-size:12px"><div style="background:var(--bg);border-radius:6px;padding:8px;text-align:center"><div style="font-size:18px;font-weight:700">' + stats.meterCount + '</div><div style="color:var(--text2)">电表数</div></div><div style="background:var(--bg);border-radius:6px;padding:8px;text-align:center"><div style="font-size:18px;font-weight:700">' + stats.recordCount + '</div><div style="color:var(--text2)">抄表记录</div></div><div style="background:var(--bg);border-radius:6px;padding:8px;text-align:center"><div style="font-size:12px;font-weight:600">' + (stats.latestSync || '-') + '</div><div style="color:var(--text2)">最新记录</div></div></div></div>'
    + '<div style="display:flex;gap:6px;margin-bottom:6px"><button class="btn btn-outline btn-sm" id="queryRefreshDbBtn" style="font-size:12px">🔄 刷新数据库</button><span style="font-size:10px;color:var(--text2);line-height:28px">数据异常时点击</span></div>'
    + '<div style="display:flex;gap:0;margin-bottom:12px;border-radius:8px;overflow:hidden;border:1px solid var(--border)"><button class="query-tab-btn active" data-tab="records" style="flex:1;padding:10px;border:none;background:var(--primary);color:#fff;font-size:14px;font-weight:600;cursor:pointer">📋 抄表记录</button><button class="query-tab-btn" data-tab="billing" style="flex:1;padding:10px;border:none;background:transparent;color:var(--text);font-size:14px;font-weight:600;cursor:pointer">💰 缴费查询</button></div>'
    + '<div id="queryPanelRecords"><div style="display:flex;gap:8px"><input type="text" id="recordsMeterInput" placeholder="输入电表编号..." style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--bg);color:var(--text)"><button class="btn btn-primary" id="recordsSearchBtn" style="white-space:nowrap">查询</button></div><p style="font-size:11px;color:var(--text2);margin-top:4px">查询电表的历史抄表记录（时间 + 止度）</p></div>'
    + '<div id="queryPanelBilling" style="display:none"><div style="display:flex;gap:8px;margin-bottom:6px"><input type="text" id="billingMeterInput" placeholder="输入电表编号..." style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--bg);color:var(--text)"></div><div style="display:flex;gap:8px;align-items:center"><input type="date" id="billingStartDate" value="2024-01-01" style="flex:1;padding:8px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:var(--bg);color:var(--text)"><span style="color:var(--text2)">至</span><input type="date" id="billingEndDate" value="' + new Date().toISOString().slice(0,10) + '" style="flex:1;padding:8px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:var(--bg);color:var(--text)"><button class="btn btn-primary" id="billingSearchBtn" style="white-space:nowrap">统计</button></div><p style="font-size:11px;color:var(--text2);margin-top:4px">统计电表在时间范围内的每日缴费度数合计</p></div>'
    + '<div id="queryResultArea"></div>';
}

function bindEvents() {
  document.querySelectorAll('.query-tab-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var tab = btn.dataset.tab;
      currentTab = tab;
      document.querySelectorAll('.query-tab-btn').forEach(function(b) { b.style.background = 'transparent'; b.style.color = 'var(--text)'; b.classList.remove('active'); });
      btn.style.background = 'var(--primary)'; btn.style.color = '#fff'; btn.classList.add('active');
      document.getElementById('queryPanelRecords').style.display = tab === 'records' ? '' : 'none';
      document.getElementById('queryPanelBilling').style.display = tab === 'billing' ? '' : 'none';
      var ra = document.getElementById('queryResultArea');
      if (tab === 'records' && lastRecordsResult) { ra.innerHTML = lastRecordsResult; }
      else if (tab === 'billing' && lastBillingResult) { ra.innerHTML = lastBillingResult; }
      else { ra.innerHTML = ''; }
    });
  });
  var rb = document.getElementById('recordsSearchBtn'), ri = document.getElementById('recordsMeterInput');
  if (rb) rb.addEventListener('click', doRecordsQuery);
  if (ri) ri.addEventListener('keydown', function(e) { if (e.key === 'Enter') doRecordsQuery(); });
  var bb = document.getElementById('billingSearchBtn'), bi = document.getElementById('billingMeterInput');
  if (bb) bb.addEventListener('click', doBillingQuery);
  if (bi) bi.addEventListener('keydown', function(e) { if (e.key === 'Enter') doBillingQuery(); });
  var refreshBtn = document.getElementById('queryRefreshDbBtn');
  if (refreshBtn) refreshBtn.addEventListener('click', doRefreshDatabase);
}

async function doRefreshDatabase() {
  var ra = document.getElementById('queryResultArea');
  ra.innerHTML = '<div style="text-align:center;padding:16px;color:var(--text2)"><div class="spinner"></div><p>正在清除缓存并重新下载...</p></div>';
  clearDatabaseCache();
  _inited = false;
  lastRecordsResult = null;
  lastBillingResult = null;
  var container = document.getElementById('queryContent');
  container.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text2)"><div class="spinner"></div><p style="margin-top:12px">正在重新下载数据库...</p></div>';
  try {
    const settings = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    initCOS({ bucket: settings.cosBucket || undefined, region: settings.cosRegion || undefined, secretId: settings.cosSecretId || undefined, secretKey: settings.cosSecretKey || undefined });
    container.innerHTML = renderDownloadProgress(0);
    const { stats, updated } = await downloadDatabase(function(pct) {
      var bar = document.getElementById('queryProgressBar');
      var txt = document.getElementById('queryProgressText');
      var hint = document.getElementById('queryProgressHint');
      if (pct < 0) {
        if (bar) bar.style.width = '100%';
        if (txt) txt.textContent = '正在初始化数据库引擎... (约30-60秒)';
        if (hint) hint.textContent = 'sql.js WASM 编译 + 34MB 数据加载到内存';
        return;
      }
      if (bar) bar.style.width = Math.round(pct) + '%';
      if (txt) txt.textContent = '正在重新下载数据库... ' + Math.round(pct) + '%';
    });
    container.innerHTML = renderMainPanel(stats, updated);
    bindEvents();
    showToast('数据库已刷新');
  } catch (err) {
    const msg = escHtml(err.message);
    container.innerHTML = '<div style="text-align:center;padding:24px;color:var(--danger)"><div style="font-size:48px;margin-bottom:12px">⚠️</div><p style="font-weight:500">数据库加载失败</p><p style="font-size:13px;margin-top:4px">' + msg + '</p><p style="font-size:12px;color:var(--text2);margin-top:8px">💡 请确认 PC 端已运行 <code>python cli.py sync</code> 同步数据库</p><button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="window._retryQuery()">🔄 重试</button></div>';
  }
}

function doRecordsQuery() {
  var input = document.getElementById('recordsMeterInput');
  var meterNo = (input && input.value || '').trim();
  if (!meterNo) { showToast('请输入电表编号'); return; }
  var ra = document.getElementById('queryResultArea');
  ra.innerHTML = '<div style="text-align:center;padding:16px;color:var(--text2)"><div class="spinner"></div><p>查询中...</p></div>';
  try {
    var records = queryMeterRecords(meterNo, 200);
    lastRecordsResult = renderRecordsResult(meterNo, records);
    ra.innerHTML = lastRecordsResult;
  } catch (e) {
    ra.innerHTML = '<p style="color:var(--danger);text-align:center;padding:16px">查询失败: ' + escHtml(e.message) + '</p>';
  }
}

function doBillingQuery() {
  var mi = document.getElementById('billingMeterInput'), si = document.getElementById('billingStartDate'), ei = document.getElementById('billingEndDate');
  var meterNo = (mi && mi.value || '').trim(), startDate = si && si.value || '2024-01-01', endDate = ei && ei.value || new Date().toISOString().slice(0,10);
  if (!meterNo) { showToast('请输入电表编号'); return; }
  if (startDate > endDate) { showToast('起始日期不能晚于结束日期'); return; }
  var ra = document.getElementById('queryResultArea');
  ra.innerHTML = '<div style="text-align:center;padding:16px;color:var(--text2)"><div class="spinner"></div><p>统计中...</p></div>';
  try {
    var result = queryDailyReadings(meterNo, startDate, endDate);
    lastBillingResult = renderBillingResult(meterNo, startDate, endDate, result);
    ra.innerHTML = lastBillingResult;
  } catch (e) {
    ra.innerHTML = '<p style="color:var(--danger);text-align:center;padding:16px">查询失败: ' + escHtml(e.message) + '</p>';
  }
}

function renderRecordsResult(meterNo, records) {
  if (!records.length) return '<div style="margin-top:12px;text-align:center;padding:20px;color:var(--text2)"><div style="font-size:36px">📭</div><p style="margin-top:8px">未找到「' + escHtml(meterNo) + '」的抄表记录</p></div>';
  var totalKwh = null;
  if (records.length >= 2) { totalKwh = (Number(records[0].reading_value) - Number(records[records.length-1].reading_value)).toFixed(1); }
  var rows = records.map(function(r) { return '<tr><td style="padding:8px 10px;border-bottom:1px solid var(--border);font-size:13px">📅 ' + (r.reading_date||'-') + '</td><td style="padding:8px 10px;border-bottom:1px solid var(--border);font-size:15px;font-family:monospace;font-weight:600;text-align:right">' + Number(r.reading_value).toFixed(1) + ' kWh</td></tr>'; }).join('');
  return '<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span style="font-weight:600">📋 ' + escHtml(meterNo) + ' — ' + records.length + ' 条记录</span>' + (totalKwh != null ? '<span style="font-size:12px;color:var(--text2)">累计用电: ' + totalKwh + ' kWh</span>' : '') + '</div><div style="max-height:320px;overflow-y:auto;border:1px solid var(--border);border-radius:8px"><table style="width:100%;border-collapse:collapse"><thead><tr style="background:var(--bg);font-size:12px;color:var(--text2)"><th style="padding:8px 10px;text-align:left">抄表时间</th><th style="padding:8px 10px;text-align:right">抄表止度</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
}

function renderBillingResult(meterNo, startDate, endDate, result) {
  if (!result.daily.length) return '<div style="margin-top:12px;text-align:center;padding:20px;color:var(--text2)"><div style="font-size:36px">📭</div><p style="margin-top:8px">未找到「' + escHtml(meterNo) + '」在 ' + startDate + ' ~ ' + endDate + ' 的缴费记录</p></div>';
  var dayGroups = [];
  for (var i = 0; i < result.daily.length; i += 7) { dayGroups.push(result.daily.slice(i, i+7)); }
  var rows = dayGroups.map(function(group) {
    var cells = group.map(function(d) { return '<td style="padding:6px 8px;text-align:center;border-bottom:1px solid var(--border);font-size:12px"><div style="color:var(--text2);font-size:10px">' + d.date.slice(5) + '</div><div style="font-weight:600;font-family:monospace;font-size:13px;margin-top:2px">' + (d.value != null ? Number(d.value).toFixed(1) : '-') + '</div></td>'; }).join('');
    return '<tr>' + cells + '</tr>';
  }).join('');
  return '<div style="margin-top:12px"><div style="margin-bottom:8px"><span style="font-weight:600">💰 ' + escHtml(meterNo) + '</span><span style="font-size:12px;color:var(--text2);margin-left:8px">' + startDate + ' ~ ' + endDate + '</span></div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px"><div style="background:var(--bg);border-radius:8px;padding:10px;text-align:center"><div style="font-size:11px;color:var(--text2)">缴费天数</div><div style="font-size:20px;font-weight:700">' + result.daily.length + '</div></div><div style="background:var(--bg);border-radius:8px;padding:10px;text-align:center"><div style="font-size:11px;color:var(--text2)">日均度数</div><div style="font-size:18px;font-weight:700">' + (result.total / result.daily.length).toFixed(1) + '</div></div><div style="background:var(--primary-light, #e3f2fd);border-radius:8px;padding:10px;text-align:center"><div style="font-size:11px;color:var(--primary)">缴费合计</div><div style="font-size:20px;font-weight:700;color:var(--primary)">' + result.total + '</div></div></div><div style="max-height:300px;overflow:auto;border:1px solid var(--border);border-radius:8px"><table style="width:100%;border-collapse:collapse"><tbody>' + rows + '</tbody></table></div><p style="font-size:11px;color:var(--text2);margin-top:4px;text-align:center">单位: kWh | 显示期间有缴费数据的天数</p></div>';
}


