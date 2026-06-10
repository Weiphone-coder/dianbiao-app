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

  return `<div class="result-item-wrapper" data-idx="${idx}">
    <div class="result-item" onclick="window._showResultDetail(${idx})">
      <div class="ri-header">
        <span class="ri-title">📄 ${fileName}</span>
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
