#!/usr/bin/env node
/**
 * bundle.js — ES 模块打包器
 * 将 js/ 下所有 ES 模块打包成单一非模块脚本，解决 Android WebView
 * 无法从 file:///android_asset/ 加载 type="module" 的问题。
 *
 * Usage: node scripts/bundle.js
 */

import { readFile, writeFile, readdir } from 'fs/promises';
import { resolve, join, dirname, relative } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_DIR = resolve(__dirname, '..');
const JS_DIR = join(PROJECT_DIR, 'js');
const OUTPUT = join(JS_DIR, 'bundle.js');

// ─── 收集所有 JS 文件 ───

async function collectFiles(dir, base = JS_DIR) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectFiles(full, base));
    } else if (entry.name.endsWith('.js') && entry.name !== 'bundle.js') {
      files.push(relative(base, full).replace(/\\/g, '/'));
    }
  }
  return files;
}

// ─── 解析 import / export ───

function parseFile(source) {
  const info = {
    imports: [],
    exports: new Set(),
    hasDefaultExport: false,
    defaultExportName: null,
  };

  // 提取 import 语句
  for (const m of source.matchAll(/^import\s+([^;]+)\s+from\s+['"]([^'"]+)['"];?\s*$/gm)) {
    const spec = m[1].trim();
    const sourcePath = m[2];
    if (spec.startsWith('{')) {
      const names = [];
      const inner = spec.slice(1, -1);
      for (const part of inner.split(',')) {
        const trimmed = part.trim();
        const asMatch = trimmed.match(/^(\w+)\s+as\s+(\w+)$/);
        if (asMatch) {
          names.push({ original: asMatch[1], local: asMatch[2] });
        } else {
          names.push({ original: trimmed, local: trimmed });
        }
      }
      info.imports.push({ type: 'named', names, source: sourcePath });
    } else {
      info.imports.push({ type: 'default', name: spec, source: sourcePath });
    }
  }

  // 提取 exports
  for (const m of source.matchAll(/^export\s+(async\s+)?(function|class)\s+(\w+)/gm)) {
    info.exports.add(m[3]);
  }
  for (const m of source.matchAll(/^export\s+(const|let|var)\s+(\w+)/gm)) {
    info.exports.add(m[2]);
  }
  const defaultMatch = source.match(/^export\s+default\s+(\w+);?\s*$/m);
  if (defaultMatch) {
    info.hasDefaultExport = true;
    info.defaultExportName = defaultMatch[1];
  }

  return info;
}

// ─── 解析 import 路径为 canonical key ───

function resolveImport(importPath, fromModule) {
  const fromDir = dirname(fromModule) === '.' ? '' : dirname(fromModule);
  const resolved = join(fromDir, importPath).replace(/\\/g, '/');
  if (resolved.startsWith('./')) return resolved.slice(2);
  return resolved;
}

// ─── 拓扑排序 ───

function topoSort(modules) {
  const sorted = [];
  const visited = new Set();
  const visiting = new Set();

  function visit(key) {
    if (visited.has(key)) return;
    if (visiting.has(key)) throw new Error(`循环依赖: ${key}`);
    visiting.add(key);
    const mod = modules.get(key);
    if (!mod) throw new Error(`模块未找到: ${key}`);
    for (const dep of mod.deps) {
      visit(dep);
    }
    visiting.delete(key);
    visited.add(key);
    sorted.push(key);
  }

  for (const key of modules.keys()) {
    visit(key);
  }
  return sorted;
}

// ─── 转换模块源码 ───

function transformModule(source, moduleInfo, canonicalKey) {
  let code = source;

  // 1. 移除所有 import 行
  code = code.replace(/^import\s+[^;]+\s+from\s+['"][^'"]+['"];?\s*$/gm, '');

  // 2. 构建 import 变量声明
  const importDecls = [];
  for (const imp of moduleInfo.imports) {
    const resolved = resolveImport(imp.source, canonicalKey);
    if (imp.type === 'default') {
      importDecls.push(`const ${imp.name} = __mod['${resolved}'].default;`);
    } else {
      const parts = [];
      for (const { original, local } of imp.names) {
        if (original === local) {
          parts.push(local);
        } else {
          importDecls.push(`const ${local} = __mod['${resolved}'].${original};`);
        }
      }
      if (parts.length > 0) {
        importDecls.push(`const { ${parts.join(', ')} } = __mod['${resolved}'];`);
      }
    }
  }

  // 3. 构建 export 赋值
  const exportAssigns = [];
  for (const name of moduleInfo.exports) {
    exportAssigns.push(`__mod['${canonicalKey}'].${name} = ${name};`);
  }
  if (moduleInfo.hasDefaultExport && moduleInfo.defaultExportName) {
    exportAssigns.push(`__mod['${canonicalKey}'].default = ${moduleInfo.defaultExportName};`);
  }

  // 4. 移除 export 关键字（注意 async function / async 箭头函数）
  code = code.replace(/^export\s+(async\s+)?(function|class)\s+/gm, '$1$2 ');
  code = code.replace(/^export\s+(const|let|var)\s+/gm, '$1 ');
  code = code.replace(/^export\s+default\s+\w+;?\s*$/gm, '');

  // 5. 组装
  const lines = [];
  lines.push(`// ── ${canonicalKey} ──`);
  lines.push(`__mod['${canonicalKey}'] = {};`);
  lines.push(`(function() {`);
  if (importDecls.length) {
    lines.push(`  // imports`);
    importDecls.forEach(d => lines.push(`  ${d}`));
  }

  // 处理源码行：保持缩进，跳过空行（至少保留结构）
  const srcLines = code.split('\n');
  // 跳过开头的连续空行
  let contentStart = 0;
  while (contentStart < srcLines.length && srcLines[contentStart].trim() === '') {
    contentStart++;
  }
  // 跳过末尾的连续空行
  let contentEnd = srcLines.length - 1;
  while (contentEnd >= contentStart && srcLines[contentEnd].trim() === '') {
    contentEnd--;
  }

  for (let i = contentStart; i <= contentEnd; i++) {
    const line = srcLines[i];
    lines.push(line ? `  ${line}` : '');
  }

  if (exportAssigns.length) {
    lines.push(`  // exports`);
    exportAssigns.forEach(a => lines.push(`  ${a}`));
  }
  lines.push(`})();`);
  lines.push('');

  return lines.join('\n');
}

// ─── 主流程 ───

async function main() {
  console.log('=== JS Bundle Builder ===\n');

  // 1. 收集所有 JS 文件
  const files = await collectFiles(JS_DIR);
  console.log(`Found ${files.length} JS files:\n  ${files.join('\n  ')}`);

  // 2. 读取并解析所有文件
  const sources = new Map();
  const infos = new Map();
  for (const file of files) {
    const content = await readFile(join(JS_DIR, file), 'utf-8');
    sources.set(file, content);
    infos.set(file, parseFile(content));
  }

  // 3. 构建依赖图
  for (const [file, info] of infos) {
    const deps = [];
    for (const imp of info.imports) {
      const resolved = resolveImport(imp.source, file);
      if (!sources.has(resolved)) {
        console.error(`  ⚠ 依赖未找到: ${file} → ${imp.source} (resolved: ${resolved})`);
        continue;
      }
      deps.push(resolved);
    }
    info.deps = deps;
  }

  // 4. 拓扑排序
  let order;
  try {
    order = topoSort(infos);
  } catch (e) {
    console.error(`拓扑排序失败: ${e.message}`);
    process.exit(1);
  }

  console.log(`\nBuild order:\n  ${order.join('\n  ')}`);

  // 5. 生成 bundle
  const lines = [];
  lines.push('// ============================================================');
  lines.push('//  bundle.js — 自动生成，请勿手动编辑');
  lines.push(`//  生成时间: ${new Date().toISOString()}`);
  lines.push('// ============================================================');
  lines.push('');
  lines.push('(function() {');
  lines.push('"use strict";');
  lines.push('');
  lines.push('// ── 模块注册表 ──');
  lines.push('const __mod = {};');
  lines.push('');

  for (const key of order) {
    const source = sources.get(key);
    const info = infos.get(key);
    lines.push(transformModule(source, info, key));
  }

  lines.push('})();');

  const output = lines.join('\n');

  // 6. 写入文件
  await writeFile(OUTPUT, output, 'utf-8');
  console.log(`\n✓ Bundle written: ${OUTPUT}`);
  console.log(`  Size: ${(output.length / 1024).toFixed(1)} KB`);
}

main().catch(err => {
  console.error('Bundle failed:', err);
  process.exit(1);
});
