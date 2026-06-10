// ============================================================
//  result-card.js — 单条结果卡片渲染
// ============================================================

import { FIELDS } from '../config.js';

/**
 * 渲染单条结果卡片
 * @param {object} r - 结果记录
 * @param {number} idx - 在列表中的索引
 * @param {object} callbacks - { onTap, onDelete, onEdit }
 * @returns {string} HTML
 */
export function renderResultCard(r, idx, callbacks = {}) {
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
export function renderResultDetail(r, idx) {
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
export function renderEditForm(r, idx) {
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
export function renderExportModal(resultsCount) {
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
