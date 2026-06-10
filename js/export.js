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

export function exportCSV(results) {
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

export function exportJSON(results) {
  const data = normalizeResults(results);
  const json = JSON.stringify(data, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json' }), `电表识别结果_${dateStr()}.json`);
}

// ── TXT (ASCII 表格报告) ──

export function exportTXT(results, providerInfo = {}) {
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

export function generateReport(results, providerInfo = {}) {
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
export function appendToLocalExcel(record) {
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
export function downloadLocalExcel() {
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
export function getLocalExcelBase64() {
  const base64 = localStorage.getItem(EXCEL_KEY);
  if (!base64) return null;
  return base64;
}

/**
 * 清空本地 Excel
 */
export function clearLocalExcel() {
  localStorage.removeItem(EXCEL_KEY);
}

/**
 * 获取 Excel 记录数
 */
export function getExcelRecordCount() {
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
