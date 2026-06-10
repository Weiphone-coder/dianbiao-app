// ============================================================
//  export.js — CSV / JSON / TXT 导出
// ============================================================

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
