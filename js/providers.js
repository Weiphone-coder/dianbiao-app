// ============================================================
//  providers.js — 5 个 AI 提供商的 API 调用
// ============================================================

import { PROVIDERS, DEFAULT_PROMPT, VOTE_THRESHOLDS } from './config.js';
import { getBase64 } from './image-utils.js';

/**
 * 主入口：调用 AI 识别
 */
export async function callAI(messages, provider, model, apiKeys, secretKeys, apiUrls) {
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
export async function validateMeterReading(meterNumber, currentKwh, serverUrl) {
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
export async function uploadExcelToServer(base64Data, filename, serverUrl) {
  const resp = await fetch(`${serverUrl}/api/records/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ excel_data: base64Data, filename }),
  });
  return resp.json();
}

export function buildMessages(imageBase64, prompt) {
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
export async function callDualAI(messages, primaryProvider, primaryModel, verifierProvider, verifierModel, apiKeys, secretKeys, apiUrls) {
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
