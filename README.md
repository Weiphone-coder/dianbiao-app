# ⚡ 电表智能识别 v3.2

AI 驱动的电表智能识别系统 — 拍照即可自动识别电表读数，支持机械电表和数字电表。无持久后端服务，通过腾讯云 COS + PC 按需同步实现零服务器费用的数据管理。

## 技术栈

| 类别 | 技术 |
|------|------|
| 跨平台框架 | [Nitron](https://www.npmjs.com/package/nitron) |
| 前端 | Vanilla JavaScript (ES Module) + CSS Custom Properties |
| Android | WebView 容器 + Gradle (Kotlin) |
| 离线支持 | Service Worker (PWA) |
| 前端存储 | localStorage + 本地 Excel (SheetJS) |
| AI 接口 | OpenAI 兼容协议 / 百度文心 OAuth |
| 云端存储 | 腾讯云 COS (cos-js-sdk-v5 + cos-python-sdk-v5) |
| 离线查询 | sql.js (SQLite WASM) 浏览器端数据库查询 |
| PC 同步 | Python CLI (sqlalchemy + SQLite) 按需运行 |

## 功能特性

### 🤖 多 AI 提供商

支持 5 个 AI 视觉模型提供商，可在设置页自由切换：

| 提供商 | 可用模型 |
|--------|----------|
| DeepSeek | deepseek-v4-flash, deepseek-v4-pro |
| 智谱AI (GLM) | glm-4v-plus, glm-4v |
| 阿里云通义千问 | qwen-vl-max, qwen-vl-plus |
| 百度文心 | ernie-4.0-8k, ernie-3.5-8k |
| OpenAI 兼容 | gpt-4o, gpt-4-turbo（支持自定义 API 地址） |

### 🗳️ 双模型投票校验

引入独立的校验模型，与主模型并行识别，逐字段投票对比，提升识别可靠性：

- **并行调用**：主模型 + 校验模型同时识别，不增加等待时间
- **字段级投票**：每个字段采用不同的校验规则
- **置信度联动**：双模型一致 → 置信度"高"；不一致 → 置信度"低"
- **默认配对**：自动按提供商推荐校验模型

### ☁ 腾讯云 COS 离线架构（零服务器费用）

```
手机拍照 → AI识别 → TXT自动上传COS(pending/)
→ PC端按需运行 python cli.py sync → 更新数据库 → 上传DB到COS
→ 手机📊历史查询 → 下载DB → sql.js本地离线查询
```

**关键设计：**
- **平时不运行任何服务器**，COS 仅收取极低的存储费
- 前端识别后**自动上传 TXT** 到 COS pending/（不含图片 base64，节省流量）
- PC 端需要时运行 `python cli.py sync` 一键处理所有 pending 数据
- 前端历史查询使用 COS + sql.js，ETag 缓存增量更新

### 📊 历史查询窗口

结果页「📊 历史查询」按钮，无需后端服务运行：

- 从 COS 下载 meter_data.db → sql.js 本地查询
- ETag 缓存：数据库无更新时跳过下载
- 搜索电表 → 查看历史读数列表 → 离线异常检测
- 支持用电量自动计算、来源标识（AI/手动/导入）

### 📊 本地 Excel 存储

- 识别结果自动追加到本地 Excel 工作簿（localStorage + SheetJS）
- 包含双模型对比列
- 支持导出下载 `.xlsx` 文件

### 🔍 异常检测规则引擎（5 条规则）

在 PC 端 Python 和前端 JavaScript 中各有等价实现：

| 规则 | 检测逻辑 |
|------|----------|
| 读数倒转 | 本次 < 上次，超过 2% 容差 |
| 读数突增 | 本次 > 上次 × 2 |
| 读数突降 | 本次 < 上次 × 50% |
| 连续不变 | 连续 ≥3 次读数完全一致 |
| 月用电量异常 | 月用电量 > 10,000 kWh |

### 📷 图片采集与识别

- 拍照/相册 → 自动压缩(1024px, JPEG 0.7) → AI 识别 7 个字段
- 机械电表专项优化（倍率标签 + 红黑底色区分）
- 批量识别 + 实时进度条

## 项目结构

```
app-youhua/
├── meter-app/              # 前端应用
│   ├── index.html          # 主页面（三 Tab 布局）
│   ├── js/
│   │   ├── app.js          # 启动引导
│   │   ├── config.js       # 常量 / AI提供商 / COS配置 / 提示词
│   │   ├── state.js        # 中央状态管理（观察者模式）
│   │   ├── store.js        # localStorage 持久化 + 图片淘汰
│   │   ├── providers.js    # 5 个 AI 提供商 + 双模型投票
│   │   ├── cos.js          # COS SDK + sql.js 离线查询 + 异常检测
│   │   ├── export.js       # CSV/JSON/TXT/Excel 导出
│   │   └── ui/             # UI 模块
│   │       ├── recognize.js  # 识别页（含 COS 自动上传）
│   │       ├── results.js    # 结果页（含历史查询入口）
│   │       ├── history.js    # 历史查询窗口（COS+sql.js）
│   │       ├── settings.js   # 设置页
│   │       └── ...           # 其他 UI 组件
│   └── css/style.css       # 全局样式
│
└── meter-server/           # PC 端同步工具（按需运行）
    ├── cli.py              # CLI: sync | download | upload
    ├── cos_sync.py         # COS 同步核心
    ├── models.py           # 数据模型（SQLAlchemy）
    ├── database.py         # SQLite 连接
    └── services/anomaly.py # 异常检测规则引擎
```

## 快速开始

### 前端

```bash
cd meter-app
npm install
npm run dev          # 开发模式
npm run build        # 生产构建
```

### PC 端同步（按需运行）

```bash
cd meter-server
pip install -r requirements.txt

# 配置 .env 文件
echo "COS_SECRET_ID=AKIDxxxxxxxx" > .env
echo "COS_SECRET_KEY=xxxxxxxx" >> .env
echo "COS_BUCKET=mybucket-1250000000" >> .env
echo "COS_REGION=ap-guangzhou" >> .env

python cli.py sync   # 一键同步
```

### COS 配置（前端设置页）

在设置页填写：Bucket、Region、SecretId、SecretKey（或使用内置默认值）。
配置后可自动上传识别结果并离线查询历史数据。

## 配置说明

### AI 提供商

1. 打开设置页 → 选择提供商 → 填入 API Key
2. 百度文心需同时填写 Secret Key
3. 可选配置校验模型（双模型投票）

### COS 云端存储

1. 腾讯云 COS 创建存储桶，获取永久密钥
2. 前端设置页填写 COS 参数
3. 识别完成后自动上传 TXT 到 COS pending/
4. PC 端按需运行 `python cli.py sync` 处理数据
5. 前端「📊 历史查询」下载 DB 离线查询

## License

Private
