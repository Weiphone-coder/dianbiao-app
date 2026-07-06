// ============================================================
//  config.js — 常量定义
// ============================================================

export const STORAGE_KEYS = {
  RESULTS: 'meterResults_v3',
  SETTINGS: 'meterSettings',
  THEME: 'meterTheme',
};

export const MAX_IMAGE_RESULTS = 20;
export const IMG_MAX_SIZE = 1024;
export const IMG_QUALITY = 0.7;
export const QUOTA_WARN_THRESHOLD = 4.5 * 1024 * 1024; // 4.5MB

// 双模型投票：副模型默认配置（当用户未手动配置时）
export const VERIFIER_DEFAULTS = {
  'DeepSeek':    { provider: '智谱AI', model: 'glm-4v-plus' },
  '智谱AI':       { provider: '阿里云通义千问', model: 'qwen-vl-max' },
  '阿里云通义千问': { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
  '百度文心':     { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
  'OpenAI兼容':  { provider: 'DeepSeek', model: 'deepseek-v4-flash' },
};

// 投票阈值
export const VOTE_THRESHOLDS = {
  meter_number: { type: 'exact' },                         // 必须完全一致
  current_kwh: { type: 'percent', tolerance: 0.05 },       // ±5%
  current_ampere: { type: 'percent', tolerance: 0.10 },    // ±10%
  current_voltage: { type: 'percent', tolerance: 0.10 },   // ±10%
  manufacturer: { type: 'fuzzy' },                          // 包含匹配
  manufacture_date: { type: 'fuzzy' },                      // 包含匹配
  confidence: { type: 'ignore' },                           // 不参与投票
};

export const FIELDS = [
  { label: '电表编号', key: 'meter_number' },
  { label: '电流(A)', key: 'current_ampere' },
  { label: '电压(V)', key: 'current_voltage' },
  { label: '电量(kWh)', key: 'current_kwh' },
  { label: '生产日期', key: 'manufacture_date' },
  { label: '厂家', key: 'manufacturer' },
  { label: '置信度', key: 'confidence' },
];

export const SORT_OPTIONS = [
  { label: '默认', value: '' },
  { label: '文件名', value: 'fileName' },
  { label: '电表编号', value: 'meter_number' },
  { label: '电量', value: 'current_kwh' },
  { label: '时间', value: 'timestamp' },
];

export const PROVIDERS = {
  DeepSeek: {
    models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
    apiUrl: 'https://api.deepseek.com/chat/completions',
    defaultModel: 'deepseek-v4-flash',
  },
  智谱AI: {
    models: ['glm-4v-plus', 'glm-4v'],
    apiUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    defaultModel: 'glm-4v-plus',
  },
  阿里云通义千问: {
    models: ['qwen-vl-max', 'qwen-vl-plus'],
    apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    defaultModel: 'qwen-vl-max',
  },
  百度文心: {
    models: ['ernie-4.0-8k', 'ernie-3.5-8k'],
    apiUrl: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/',
    defaultModel: 'ernie-4.0-8k',
    needsSecret: true,
  },
  OpenAI兼容: {
    models: ['gpt-4o', 'gpt-4-turbo'],
    apiUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o',
    customUrl: true,
  },
};

// COS 相关常量
export const COS_UPLOAD_CONCURRENCY = 3;

export const COS_PREFIX = {
  DB: 'hewei/db/meter_data.db',
  PENDING: 'hewei/pending',
  PHOTOS: 'hewei/photos',
  META: 'hewei/meta/sync_state.json',
};

export const COS_DEFAULTS = {
  bucket: 'lhh-13983780145-1317291028',
  region: 'ap-chongqing',
  secretId: '',
  secretKey: '',
  phoneNumber: '',
};

export const DEFAULT_PROMPT = `请仔细分析这张电表图片，特别注意的是数字中小数点的位置；只提取能明确看到的信息。

提取字段：
1. meter_number - 电表编号（序列号）
2. current_ampere - 当前电流(单位A)，如果没显示则为空，界面中有"HOLD"，肯定是电流。
3. current_voltage - 当前电压(单位V)，如果没显示则为空
4. current_kwh - 当前电量(单位kWh)，如果没显示则为空
5. manufacture_date - 生产日期/年份，如果没显示则为空
6. manufacturer - 生产厂家名称，如果没显示则为空
7. confidence - 识别置信度：高/中/低

重要规则：
- 只返回能明确识别出的信息，注意数字中小数点的位置；特别注意"1000"、"100"同时出现时，这种是机械电表，有红底白字是小数，黑底白字是整数部分，有且只有1位小数；不要只关注数字之间的距离，看小黑点
- 如果某项信息在图片中无法明确看到，设置为空字符串 ""
- 不要猜测或推断任何信息

【规则1 - 机械电表读数（重中之重），必须遵守】
机械电表（滚轮式）的数字识别规则：
a) 特征：一排数字窗口，各有倍率标签(1000/100/10/1/0.1)
   - 标签决定位权：1000=千位, 100=百位, 10=十位, 1=个位, 0.1=十分位
   - 按位权从高到低拼接，整数和小数间用"."
   - 示例: 1000下8→千位8, 100下7→百位7, 10下1→十位1, 1下9→个位9, 0.1下9→十分位9 => 8719.9
   - 过渡状态以较明显数字为准，不可遗漏数字
b) 当"1000"、"100"、"x1"、"x0.1"、"x0.01"等倍率标签同时出现时：
   - 判断这是机械电表的常见布局，current_kwh有且只有1位小数，数字一个不能丢
   - 整数部分 + 1位小数 为标准格式
   - 最后一位才是小数部分
c) 观察滚轮数字框的颜色/底色：
   - 黑底白字（或黑框）→ 整数部分
   - 红底白字（或红框）→ 小数部分
d) 最终读数 = 整数部分数字 + 小数部分数字（用小数点连接）

【规则2 - 当前电流识别辅助】
a) "HOLD"文字出现时，说明使用了电流表，数值一定就是"当前电流(A)"，不用怀疑，赋值到current_ampere
b) 数字通常是电流值（单位A），不一定有，赋值到current_ampere

【规则3 - 异常情况处理】
- 图片模糊 → 降低置信度，raw_observations中注明"图片模糊"
- 部分遮挡 → 能读部分提取，遮挡部分设为空
- 反光/阴影 → raw_observations中注明影响因素
- 非电表图片 → 所有字段设为空，raw_observations注明"非电表图片"

【规则4 - 电表编号识别】
a) 优先查找No./NO.前缀的数字串
b) 若无则取条形码/二维码下方数字
c) 条形码可辅助校验
d) 由数字和"-"组成
e) 必须识别，否则无效

返回格式（仅JSON，不要其他内容）：
{
    "meter_number": "不加前缀的数字串",
    "current_ampere": "电流值或空字符串",
    "current_voltage": "电压值或空字符串",
    "current_kwh": "电量值或空字符串",
    "manufacture_date": "日期或空字符串",
    "manufacturer": "厂家或空字符串",
    "confidence": "高/中/低",
    "raw_observations": "图片中实际看到的关键文字信息描述"
}`;
