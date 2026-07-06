// ============================================================
//  cos.js — 腾讯云 COS 操作 + sql.js 离线查询封装
//  依赖: cos-js-sdk-v5 (CDN), sql.js (CDN)
// ============================================================

import { COS_DEFAULTS, COS_UPLOAD_CONCURRENCY, COS_PREFIX } from './config.js';

// ── 模块状态 ──

let cosClient = null;
let cosBucket = null;       // 当前 bucket
let cosRegion = null;       // 当前 region
let sqlModule = null;       // sql.js WASM 模块实例（仅在浏览器环境使用）
let dbHandle = null;        // 当前加载的 sql.js Database
let dbEtagCache = null;     // { etag, timestamp }
let _useNative = false;     // 是否使用 Android 原生 SQLite

const ETAG_CACHE_KEY = '_meter_cos_db_etag';

// ── 原生 SQLite 判断 ──
function _checkNative() {
  if (_useNative) return true;
  try {
    _useNative = typeof AndroidDb !== 'undefined' && AndroidDb !== null;
    return _useNative;
  } catch (e) { return false; }
}

// ── 初始化 ──

/**
 * 初始化 COS SDK 实例
 * @param {object} config - { bucket, region, secretId, secretKey }
 */
export function initCOS(config) {
  if (!window.COS) {
    throw new Error('COS SDK 未加载，请检查 CDN 引入');
  }

  const bucket = config.bucket || COS_DEFAULTS.bucket;
  const region = config.region || COS_DEFAULTS.region;
  const secretId = config.secretId || COS_DEFAULTS.secretId;
  const secretKey = config.secretKey || COS_DEFAULTS.secretKey;

  if (!bucket || !secretId || !secretKey) {
    throw new Error('COS 未配置: 请在设置中填写 Bucket、SecretId 和 SecretKey');
  }

  cosBucket = bucket;
  cosRegion = region;

  // 直接传永久密钥（v1.8.0 原生支持，兼容性最好）
  cosClient = new window.COS({
    SecretId: secretId,
    SecretKey: secretKey,
  });

  return cosClient;
}

// ── 上传操作 ──

/**
 * 批量上传识别结果到 COS（TXT 格式）
 * @param {Array} records - 待上传记录
 * @param {string} phoneNumber - 用户手机号
 * @param {Function} onProgress - (completed, total)
 * @returns {Promise<{success: number, failed: number, errors: Array}>}
 */
export async function batchUploadToCOS(records, phoneNumber, onProgress) {
  if (!cosClient) throw new Error('COS 未初始化');
  if (!records.length) return { success: 0, failed: 0, errors: [] };

  const bucket = cosBucket;
  const region = cosRegion;
  const prefix = COS_PREFIX;

  let completed = 0;
  const total = records.length;
  const results = { success: 0, failed: 0, errors: [] };

  // 并发控制（最多 COS_UPLOAD_CONCURRENCY 个同时上传）
  const queue = [...records];

  async function worker() {
    while (queue.length) {
      const record = queue.shift();
      if (!record) break;

      const ts = record.timestamp || Date.now();
      const date = new Date(ts).toISOString().slice(0, 10); // YYYY-MM-DD
      const keyBase = `${prefix.PENDING}/${phoneNumber}/${date}_${record.id}`;

      try {
        // 上传照片（如果有）
        let photoKey = '';
        if (record.imageData && record.imageData.startsWith('data:image')) {
          photoKey = `${prefix.PHOTOS}/${phoneNumber}/${date}_${record.meter_number || 'unknown'}.jpg`;
          await _uploadPhoto(bucket, region, photoKey, record.imageData);
        }

        // 上传 TXT 记录（结构化 key=value 文本，不含 base64 图片数据）
        const txtContent = _toTxtRecord(record, phoneNumber, photoKey);
        await _uploadTxt(bucket, region, `${keyBase}.txt`, txtContent);

        results.success++;
      } catch (err) {
        results.failed++;
        results.errors.push(`${record.fileName || '未知'}: ${err.message}`);
      }

      completed++;
      if (onProgress) onProgress(completed, total);
    }
  }

  // 启动并发 worker
  const workers = [];
  const concurrency = Math.min(COS_UPLOAD_CONCURRENCY, records.length);
  for (let i = 0; i < concurrency; i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  return results;
}

function _uploadPhoto(bucket, region, key, imageDataUrl) {
  return new Promise((resolve, reject) => {
    // 提取 base64 数据
    const base64 = imageDataUrl.includes('base64,')
      ? imageDataUrl.split('base64,')[1]
      : imageDataUrl;

    // 将 base64 转为 Blob
    const byteChars = atob(base64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNums)], { type: 'image/jpeg' });

    cosClient.putObject({
      Bucket: bucket,
      Region: region,
      Key: key,
      Body: blob,
      ContentType: 'image/jpeg',
    }, (err, data) => {
      if (err) {
        // 构造更详细的错误信息
        const detail = {
          error: err.error || err.code || '',
          statusCode: err.statusCode || '',
          message: err.message || String(err),
          key: key,
        };
        reject(new Error(JSON.stringify(detail)));
      } else resolve(data);
    });
  });
}

function _uploadTxt(bucket, region, key, txtContent) {
  return new Promise((resolve, reject) => {
    cosClient.putObject({
      Bucket: bucket,
      Region: region,
      Key: key,
      Body: txtContent,
      ContentType: 'text/plain; charset=utf-8',
    }, (err, data) => {
      if (err) {
        const detail = {
          error: err.error || err.code || '',
          statusCode: err.statusCode || '',
          message: err.message || String(err),
          key: key,
        };
        reject(new Error(JSON.stringify(detail)));
      } else resolve(data);
    });
  });
}

/**
 * 将前端 record 转为结构化 TXT 文本（key=value，[RECORD]...[\\RECORD] 分隔）
 * 去除 imageData base64，改为 photo_path 引用
 */
function _toTxtRecord(record, phoneNumber, photoKey) {
  const lines = [
    '[RECORD]',
    `meter_number=${record.meter_number || ''}`,
    `current_ampere=${record.current_ampere || ''}`,
    `current_voltage=${record.current_voltage || ''}`,
    `current_kwh=${record.current_kwh || ''}`,
    `manufacture_date=${record.manufacture_date || ''}`,
    `manufacturer=${record.manufacturer || ''}`,
    `confidence=${record.confidence || ''}`,
    `phone=${phoneNumber}`,
    `timestamp=${record.timestamp || Date.now()}`,
    `file_name=${record.fileName || ''}`,
    `raw_observations=${(record.raw_observations || '').replace(/\n/g, ' ')}`,
    `photo_path=${photoKey || ''}`,
    // 双模型投票信息
    `vote_consistent=${record.voteConsistent ? '1' : '0'}`,
    `vote_summary=${record.voteSummary || ''}`,
    `verifier_provider=${record.verifierProvider || ''}`,
    `verifier_model=${record.verifierModel || ''}`,
    '[/RECORD]',
  ];
  return lines.join('\n') + '\n';
}

// ── 下载操作 ──

/**
 * 下载 meter.db 并加载到 sql.js（使用 ETag 缓存）
 * @returns {Promise<{stats: object, updated: boolean}>}
 */
export async function downloadDatabase(onProgress) {
  if (!cosClient) throw new Error('COS 未初始化');

  const bucket = cosBucket;
  const region = cosRegion;
  const key = `${COS_PREFIX.DB}`;

  // 检查 ETag 缓存
  const useNative = _checkNative();
  let cachedEtag = null;
  let dbIsLoaded = false;
  if (useNative) {
    cachedEtag = AndroidDb.dbGetEtag();
    dbIsLoaded = AndroidDb.dbIsOpen();
  } else {
    const cached = _loadEtagCache();
    if (cached) cachedEtag = cached.etag;
    dbIsLoaded = !!dbHandle;
  }

  // 尝试 ETag 缓存命中
  let remoteEtag = null;
  if (cachedEtag) {
    try {
      const headResult = await _headObject(bucket, region, key);
      remoteEtag = headResult.ETag;
      if (remoteEtag && remoteEtag === cachedEtag && dbIsLoaded) {
        // 无更新，使用缓存
        if (onProgress) onProgress(100);
        const stats = useNative ? JSON.parse(AndroidDb.dbGetStats()) : getDbStats();
        return { stats, updated: false };
      }
    } catch (e) {
      // HEAD 失败，继续下载
    }
  }

  if (useNative) {
    // ── Android 原生 SQLite 路径 ──
    // Kotlin 直连 COS 下载数据库到本地文件（绕过 34MB JS→Java 桥接限制）
    if (onProgress) onProgress(-1);
    const signedUrl = await _getSignedUrl(bucket, region, key);
    const ok = AndroidDb.dbDownload(signedUrl);
    if (!ok) throw new Error('数据库保存失败，请重试');

    // 验证 DB 完整性
    const stats = JSON.parse(AndroidDb.dbGetStats());
    if (stats.recordCount === 0 && stats.meterCount === 0) {
      AndroidDb.dbClear();
      throw new Error('数据库表结构不完整（缺少必要表），请在 PC 端运行 python cli.py sync 重新生成数据库');
    }

    // 缓存 ETag
    AndroidDb.dbSetEtag(remoteEtag || '');
    AndroidDb.dbSetEtagTs(Date.now());

    if (onProgress) onProgress(100);
    return { stats, updated: true };
  } else {
    // ── 浏览器 sql.js WASM 路径 ──
    const data = await _getObject(bucket, region, key, onProgress);
    if (!data) throw new Error('数据库不存在，请先在 PC 端执行 sync');

    if (onProgress) onProgress(-1);  // 信号：正在初始化 WASM 引擎
    await _loadSqlDatabase(data);
    if (onProgress) onProgress(100);  // 全部完成

    // 验证 DB 完整性
    const valid = _verifyDatabase();
    if (!valid) {
      dbHandle = null;
      _saveEtagCache('');
      throw new Error('数据库表结构不完整（缺少必要表），请在 PC 端运行 python cli.py sync 重新生成数据库');
    }

    // 缓存 ETag
    const etag = data.ETag || '';
    _saveEtagCache(etag);

    const stats = getDbStats();
    return { stats, updated: true };
  }
}

/**
 * 生成 COS 签名 URL（供 Kotlin 直连下载，绕过 JS→Java 桥接 34MB 限制）
 */
function _getSignedUrl(bucket, region, key) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('COS 签名URL 请求超时(15s)')), 15000);
    cosClient.getObjectUrl({
      Bucket: bucket, Region: region, Key: key, Sign: true,
    }, (err, data) => {
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(data.Url);
    });
  });
}

function _headObject(bucket, region, key) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('COS 请求超时(15s)，请检查网络连接')), 15000);
    cosClient.headObject({ Bucket: bucket, Region: region, Key: key },
      (err, data) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve(data);
      });
  });
}

function _getObject(bucket, region, key, onProgress) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('COS 下载超时(120s)，文件过大或网络不稳定')), 120000);
    cosClient.getObject({
      Bucket: bucket, Region: region, Key: key, DataType: 'arraybuffer',
      onProgress: (info) => {
        if (onProgress && info.percent != null) onProgress(info.percent * 100);
      },
    }, (err, data) => {
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(data);
    });
  });
}

/**
 * 检查数据库是否有更新
 * @returns {Promise<boolean>}
 */
export async function checkDatabaseUpdate() {
  if (!cosClient) return false;

  const bucket = cosBucket;
  const region = cosRegion;
  const key = `${COS_PREFIX.DB}`;
  const useNative = _checkNative();

  try {
    const headResult = await _headObject(bucket, region, key);
    const remoteEtag = headResult.ETag;
    if (useNative) {
      const cached = AndroidDb.dbGetEtag();
      return !cached || remoteEtag !== cached;
    } else {
      const cached = _loadEtagCache();
      return !cached || remoteEtag !== cached.etag;
    }
  } catch (e) {
    return false;
  }
}

// ── sql.js 封装 ──

/**
 * 初始化 sql.js WASM 模块
 */
export async function initSqlJS() {
  if (sqlModule) return sqlModule;

  if (!window.initSqlJs) {
    throw new Error('sql.js 未加载，请检查 CDN 引入');
  }

  sqlModule = await window.initSqlJs({
    locateFile: file => `vendor/${file}`,
  });
  return sqlModule;
}

async function _loadSqlDatabase(data) {
  await initSqlJS();

  // 释放旧 DB
  if (dbHandle) {
    try { dbHandle.close(); } catch (e) { /* ignore */ }
  }

  const uint8 = new Uint8Array(data.Body || data);
  dbHandle = new sqlModule.Database(uint8);
}

/**
 * 查询电表历史读数
 * @param {string} meterNumber - 电表编号
 * @param {number} limit - 返回条数
 * @returns {Array}
 */
export function queryMeterHistory(meterNumber, limit = 12) {
  if (_checkNative()) {
    const json = AndroidDb.dbQueryParams(
      `SELECT reading_value AS reading_kwh, reading_date FROM meter_reading_record WHERE meter_no = ? ORDER BY reading_date DESC LIMIT ?`,
      JSON.stringify([meterNumber, String(limit)])
    );
    const rows = JSON.parse(json);
    return rows.map(r => ({ ...r, consumption_kwh: null, bill_amount: null, source: 'ai_recognition', notes: null, created_at: null }));
  }
  if (!dbHandle) throw new Error('数据库未加载，请先下载');
  const stmt = dbHandle.prepare(`
    SELECT reading_value AS reading_kwh, reading_date
    FROM meter_reading_record
    WHERE meter_no = ?
    ORDER BY reading_date DESC
    LIMIT ?
  `);
  stmt.bind([meterNumber, limit]);
  const results = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    results.push({ ...row, consumption_kwh: null, bill_amount: null, source: 'ai_recognition', notes: null, created_at: null });
  }
  stmt.free();
  return results;
}

/**
 * 查询电表档案
 * @param {string} search - 搜索关键词（编号或厂家，可选）
 * @param {number} limit
 * @returns {Array}
 */
export function queryMeters(search, limit = 50) {
  const keyword = (search && search.trim()) ? `%${search.trim()}%` : null;
  if (_checkNative()) {
    let sql, params;
    if (keyword) {
      sql = `SELECT id, meter_no AS meter_number FROM meter_daily_reading WHERE meter_no LIKE ? ORDER BY id DESC LIMIT ?`;
      params = JSON.stringify([keyword, String(limit)]);
    } else {
      sql = `SELECT id, meter_no AS meter_number FROM meter_daily_reading ORDER BY id DESC LIMIT ?`;
      params = JSON.stringify([String(limit)]);
    }
    const rows = JSON.parse(AndroidDb.dbQueryParams(sql, params));
    return rows.map(r => ({ ...r, manufacturer: null, install_date: null, address: null, notes: null, created_at: null }));
  }
  if (!dbHandle) throw new Error('数据库未加载，请先下载');
  try {
    let sql = `SELECT id, meter_no AS meter_number FROM meter_daily_reading`;
    const params = [];
    if (keyword) {
      sql += ` WHERE meter_no LIKE ?`;
      params.push(keyword);
    }
    sql += ` ORDER BY id DESC LIMIT ?`;
    params.push(limit);
    const stmt = dbHandle.prepare(sql);
    stmt.bind(params);
    const results = [];
    while (stmt.step()) {
      results.push({ ...stmt.getAsObject(), manufacturer: null, install_date: null, address: null, notes: null, created_at: null });
    }
    stmt.free();
    return results;
  } catch (e) {
    console.warn('queryMeters: 表不存在或查询失败 —', e.message);
    return [];
  }
}

/**
 * 查询电表最近一次读数
 * @param {string} meterNumber
 * @returns {object|null}
 */
export function queryLatestReading(meterNumber) {
  const history = queryMeterHistory(meterNumber, 1);
  return history.length ? history[0] : null;
}

/**
 * 查询电表抄表记录（简化版，直接按 meter_no 查询 meter_reading_record）
 * @param {string} meterNo - 电表编号
 * @param {number} limit - 返回条数上限
 * @returns {Array<{reading_date, reading_value}>}
 */
export function queryMeterRecords(meterNo, limit = 100) {
  if (_checkNative()) {
    return JSON.parse(AndroidDb.dbQueryParams(
      `SELECT reading_date, reading_value FROM meter_reading_record WHERE meter_no = ? ORDER BY reading_date DESC LIMIT ?`,
      JSON.stringify([meterNo, String(limit)])
    ));
  }
  if (!dbHandle) throw new Error('数据库未加载，请先下载');
  const stmt = dbHandle.prepare(`
    SELECT reading_date, reading_value
    FROM meter_reading_record
    WHERE meter_no = ?
    ORDER BY reading_date DESC
    LIMIT ?
  `);
  stmt.bind([meterNo, limit]);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

/**
 * 查询电表每日缴费度数（从 meter_daily_reading 宽表）
 * @param {string} meterNo - 电表编号
 * @param {string} startDate - 起始日期 YYYY-MM-DD
 * @param {string} endDate - 结束日期 YYYY-MM-DD
 * @returns {{meter_no: string, daily: Array<{date: string, value: number|null}>, total: number}}
 */
export function queryDailyReadings(meterNo, startDate, endDate) {
  if (_checkNative()) {
    // 1. 检查电表是否存在
    const meterRows = JSON.parse(AndroidDb.dbQueryParams(
      `SELECT meter_no FROM meter_daily_reading WHERE meter_no = ?`, JSON.stringify([meterNo])
    ));
    if (!meterRows.length) return { meter_no: meterNo, daily: [], total: 0 };

    // 2. 获取宽表所有列名
    const pragmaResult = JSON.parse(AndroidDb.dbExec("PRAGMA table_info('meter_daily_reading')", '[]'));
    const colNames = pragmaResult[0].values.map(r => r[1]);

    // 3. 筛选日期范围内的列
    const dateCols = colNames.filter(name =>
      /^\d{4}-\d{2}-\d{2}$/.test(name) && name >= startDate && name <= endDate
    ).sort();
    if (!dateCols.length) return { meter_no: meterNo, daily: [], total: 0 };

    // 4. 查询该电表的每日数据
    const colsSql = dateCols.map(c => `"${c}"`).join(', ');
    const result = JSON.parse(AndroidDb.dbExec(
      `SELECT ${colsSql} FROM meter_daily_reading WHERE meter_no = ?`, JSON.stringify([meterNo])
    ));
    if (!result[0].values.length) return { meter_no: meterNo, daily: [], total: 0 };

    const row = result[0].values[0];
    const daily = dateCols.map((date, i) => ({ date, value: row[i] })).filter(d => d.value != null);
    const total = daily.reduce((sum, d) => sum + (d.value || 0), 0);
    return { meter_no: meterNo, daily, total: Math.round(total * 100) / 100 };
  }

  if (!dbHandle) throw new Error('数据库未加载，请先下载');

  const meterRow = dbHandle.exec(
    `SELECT meter_no FROM meter_daily_reading WHERE meter_no = ?`,
    [meterNo]
  );
  if (!meterRow.length || !meterRow[0].values.length) {
    return { meter_no: meterNo, daily: [], total: 0 };
  }

  const columns = dbHandle.exec("PRAGMA table_info('meter_daily_reading')")[0].values;
  const colNames = columns.map(c => c[1]);
  const dateCols = colNames.filter(name => {
    return /^\d{4}-\d{2}-\d{2}$/.test(name) && name >= startDate && name <= endDate;
  }).sort();
  if (!dateCols.length) {
    return { meter_no: meterNo, daily: [], total: 0 };
  }

  const colsSql = dateCols.map(c => `"${c}"`).join(', ');
  const result = dbHandle.exec(
    `SELECT ${colsSql} FROM meter_daily_reading WHERE meter_no = ?`,
    [meterNo]
  );
  if (!result.length || !result[0].values.length) {
    return { meter_no: meterNo, daily: [], total: 0 };
  }

  const row = result[0].values[0];
  const daily = dateCols.map((date, i) => ({
    date,
    value: row[i]
  })).filter(d => d.value != null);
  const total = daily.reduce((sum, d) => sum + (d.value || 0), 0);
  return { meter_no: meterNo, daily, total: Math.round(total * 100) / 100 };
}

/**
 * 获取数据库统计信息
 * @returns {{meterCount, recordCount, latestSync}}
 */
export function getDbStats() {
  if (_checkNative()) {
    try { return JSON.parse(AndroidDb.dbGetStats()); }
    catch (e) { return { meterCount: 0, recordCount: 0, latestSync: null }; }
  }
  if (!dbHandle) return { meterCount: 0, recordCount: 0, latestSync: null };

  let meterCount = 0, recordCount = 0, latestSync = null;

  try {
    meterCount = dbHandle.exec('SELECT COUNT(*) as cnt FROM meter_daily_reading')[0]?.values[0]?.[0] || 0;
  } catch (e) {
    console.warn('getDbStats: meter_daily_reading 表不存在');
  }

  try {
    recordCount = dbHandle.exec('SELECT COUNT(*) as cnt FROM meter_reading_record')[0]?.values[0]?.[0] || 0;
  } catch (e) {
    console.warn('getDbStats: meter_reading_record 表不存在');
  }

  try {
    latestSync = dbHandle.exec('SELECT MAX(reading_date) FROM meter_reading_record')[0]?.values[0]?.[0] || null;
  } catch (e) {
    console.warn('getDbStats: 读取最后记录日期失败');
  }

  return { meterCount, recordCount, latestSync };
}

/**
 * 验证已加载的数据库是否包含必要的表和至少一些数据
 * @returns {boolean}
 */
function _verifyDatabase() {
  if (!dbHandle) return false;
  try {
    const tables = dbHandle.exec("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('meter_daily_reading', 'meter_reading_record')");
    if (!tables.length || !tables[0].values || tables[0].values.length < 2) {
      console.warn('_verifyDatabase: 必要表缺失, 找到:', tables.length ? tables[0].values : 'none');
      return false;
    }
    // 表结构完整即通过验证，允许空数据（首次使用场景）
    return true;
  } catch (e) {
    console.warn('_verifyDatabase: 验证失败 —', e.message);
    return false;
  }
}

/**
 * 清除数据库缓存（ETag + dbHandle），强制下次重新下载
 */
export function clearDatabaseCache() {
  if (_checkNative()) {
    AndroidDb.dbClear();
    return;
  }
  if (dbHandle) {
    try { dbHandle.close(); } catch (e) { /* ignore */ }
    dbHandle = null;
  }
  dbEtagCache = null;
  try { localStorage.removeItem(ETAG_CACHE_KEY); } catch (e) { /* ignore */ }
}

/**
 * 异常检测（离线 JS 版本，规则与后端 anomaly.py 等价）
 * @param {string} meterNumber - 电表编号
 * @param {number} currentKwh - 本次读数
 * @returns {object} { status, reasons, lastReading, lastDate, suggestion }
 */
export function detectAnomalyLocal(meterNumber, currentKwh) {
  const history = queryMeterHistory(meterNumber, 200);
  history.reverse();

  const result = {
    status: 'normal',
    reasons: [],
    lastReading: null,
    lastDate: null,
    suggestion: '',
  };

  const TOLERANCE_RATIO = 0.02;
  const SPIKE_RATIO = 2.0;
  const DROP_RATIO = 0.5;
  const MAX_MONTHLY = 10000;

  if (!history.length) {
    result.status = 'unknown';
    result.reasons.push('无历史数据，无法比对');
    result.suggestion = '首次录入，建议建立历史基准后再判断';
    return result;
  }

  const latest = history[history.length - 1];
  result.lastReading = latest.reading_kwh;
  result.lastDate = latest.reading_date;

  // 规则1: 读数倒转
  const diff = currentKwh - result.lastReading;
  if (diff < 0 && Math.abs(diff) > result.lastReading * TOLERANCE_RATIO) {
    result.status = 'abnormal';
    result.reasons.push(`读数倒转: 本次(${currentKwh}) < 上次(${result.lastReading}), 差值${diff.toFixed(1)}`);
  }

  // 规则2: 突增
  if (result.lastReading > 0 && currentKwh > result.lastReading * SPIKE_RATIO) {
    result.status = 'abnormal';
    result.reasons.push(`读数突增: 本次(${currentKwh}) 远超上次(${result.lastReading}) ${SPIKE_RATIO}倍以上`);
  }

  // 规则3: 突降
  if (result.lastReading > 0 && currentKwh < result.lastReading * DROP_RATIO && currentKwh > 0) {
    result.status = 'abnormal';
    result.reasons.push(`读数突降: 本次(${currentKwh}) 不足上次(${result.lastReading}) ${DROP_RATIO * 100}%`);
  }

  // 规则4: 连续不变
  if (history.length >= 3) {
    let sameCount = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if (Math.abs((history[i].reading_kwh || 0) - currentKwh) < 0.01) {
        sameCount++;
      } else {
        break;
      }
    }
    if (sameCount >= 3) {
      result.status = 'abnormal';
      result.reasons.push(`连续${sameCount}次读数不变(${currentKwh})，可能电表故障`);
    }
  }

  // 规则5: 月用电量异常
  if (history.length >= 2) {
    const prev = history[history.length - 2].reading_kwh || 0;
    if (prev > 0) {
      const monthlyConsumption = currentKwh - prev;
      if (monthlyConsumption > MAX_MONTHLY) {
        result.status = 'abnormal';
        result.reasons.push(`月用电量异常(${monthlyConsumption.toFixed(0)} kWh)，超过上限${MAX_MONTHLY} kWh`);
      }
    }
  }

  // 生成建议
  if (result.status === 'normal') {
    result.suggestion = '读数正常，可记录存档';
  } else if (result.reasons.some(r => r.includes('倒转'))) {
    result.suggestion = '可能电表已更换或读数录入错误，建议人工核实电表现场照片';
  } else if (result.reasons.some(r => r.includes('突增'))) {
    result.suggestion = '可能存在漏电或大功率设备接入，建议现场排查';
  } else if (result.reasons.some(r => r.includes('突降'))) {
    result.suggestion = '可能电表更换或读数录入错误，建议人工核实';
  } else if (result.reasons.some(r => r.includes('不变'))) {
    result.suggestion = '可能电表故障或停用，建议现场检测';
  } else if (result.status === 'unknown') {
    result.suggestion = '建议先录入3次以上历史读数，建立基准';
  } else {
    result.suggestion = '建议人工核实识别结果';
  }

  return result;
}

/**
 * 释放数据库内存
 */
export function releaseDatabase() {
  if (dbHandle) {
    try { dbHandle.close(); } catch (e) { /* ignore */ }
    dbHandle = null;
  }
}

// ── ETag 缓存 ──

function _loadEtagCache() {
  if (dbEtagCache) return dbEtagCache;
  try {
    const raw = localStorage.getItem(ETAG_CACHE_KEY);
    if (raw) {
      dbEtagCache = JSON.parse(raw);
      return dbEtagCache;
    }
  } catch (e) { /* ignore */ }
  return null;
}

function _saveEtagCache(etag) {
  dbEtagCache = { etag, timestamp: Date.now() };
  try {
    localStorage.setItem(ETAG_CACHE_KEY, JSON.stringify(dbEtagCache));
  } catch (e) { /* ignore */ }
}

// ── 配置检查 ──

/**
 * 检查 COS 是否已配置
 * @returns {boolean}
 */
export function isCosConfigured() {
  try {
    const saved = JSON.parse(localStorage.getItem('meterSettings') || '{}');
    const bucket = saved.cosBucket || COS_DEFAULTS.bucket;
    const secretId = saved.cosSecretId || COS_DEFAULTS.secretId;
    const secretKey = saved.cosSecretKey || COS_DEFAULTS.secretKey;
    return !!(bucket && secretId && secretKey);
  } catch (e) {
    // 降级：检查内置默认值
    return !!(COS_DEFAULTS.bucket && COS_DEFAULTS.secretId && COS_DEFAULTS.secretKey);
  }
}

