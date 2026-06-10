# ⚡ 电表智能识别 v3.0

AI 驱动的电表智能识别系统 — 拍照即可自动识别电表读数，支持机械电表和数字电表。

## 技术栈

| 类别 | 技术 |
|------|------|
| 跨平台框架 | [Nitron](https://www.npmjs.com/package/nitron) |
| 前端 | Vanilla JavaScript (ES Module) + CSS Custom Properties |
| Android | WebView 容器 + Gradle (Kotlin) |
| 离线支持 | Service Worker (PWA) |
| 数据存储 | localStorage |
| AI 接口 | OpenAI 兼容协议 / 百度文心 OAuth |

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

### 📷 图片采集

- **拍照**：调用设备摄像头拍摄电表
- **相册**：从相册批量选取图片
- **自动压缩**：图片自动压缩至 1024px 边长、JPEG 70% 质量，节省流量和存储

### 🔍 智能识别

AI 自动提取以下字段：

| 字段 | 说明 |
|------|------|
| 电表编号 | 条形码/二维码下方数字，No./NO. 前缀数字串 |
| 电流 (A) | 当前电流值，HOLD 状态优先识别 |
| 电压 (V) | 当前电压值 |
| 电量 (kWh) | 当前电量读数 |
| 生产日期 | 电表生产日期/年份 |
| 厂家 | 生产厂家名称 |
| 置信度 | 高 / 中 / 低 |

#### 机械电表专项优化

- 倍率标签识别（1000/100/10/1/0.1/0.01）
- 黑底白字（整数部分）与红底白字（小数部分）自动区分
- 过渡状态数字智能判断

#### 异常处理

- 图片模糊 → 降低置信度并标注
- 部分遮挡 → 可识别部分提取
- 反光/阴影 → 标注影响因素
- 非电表图片 → 全部字段为空并提示

### 📋 结果管理

- **搜索**：按文件名、电表编号、厂家搜索
- **排序**：按文件名 / 电表编号 / 电量 / 时间排序
- **详情查看**：Modal 弹窗展示完整结果 + 原图预览
- **人工修正**：编辑识别结果（置信度自动标记为"人工"）
- **删除**：单条删除 / 全部清空（含确认对话框）

### 📤 数据导出

| 格式 | 说明 |
|------|------|
| CSV | UTF-8 BOM 编码，可直接用 Excel 打开 |
| JSON | 结构化数据，可供程序二次处理 |
| TXT | ASCII 表格格式报告，含汇总表和详细结果 |

### 🎨 用户体验

- **暗色/亮色主题**：一键切换，自动持久化
- **PWA 离线**：Service Worker 缓存，无网络也可访问已加载内容
- **底部三 Tab 导航**：图片 → 结果 → 设置
- **横向缩略图列表**：快速切换预览图片
- **实时进度条**：批量识别时显示进度
- **Toast 通知**：操作结果即时反馈

### 💾 数据持久化

- 识别结果（含 base64 图片）存储在 localStorage
- **图片淘汰策略**：最多保留 20 张带图片的记录，超出自动移除旧记录图片数据
- **QuotaExceededError 降级**：存储空间不足时自动缩减至 10 条 → 5 条
- **v2 → v3 数据迁移**：自动读取旧版数据 key

### 🐛 调试功能

- **调试面板**：三击顶部标题区域，弹出日志查看器
- **双重日志**：内存缓冲 + localStorage 持久化，支持复制

### 📱 Android 平台

- 编译为原生 APK（minSdk 24, targetSdk 36）
- Camera + FileProvider 权限集成
- 竖屏锁定（portrait only）

## 项目结构

```
meter-app/
├── index.html          # 主页面（三 Tab 布局）
├── app.js              # Nitron 应用入口配置
├── manifest.json       # PWA manifest
├── sw.js               # Service Worker（离线缓存）
├── package.json        # 项目依赖
├── css/
│   └── style.css       # 全局样式（含暗色主题）
├── js/
│   ├── app.js          # 应用启动引导
│   ├── bundle.js       # 打包后的完整代码（生产使用）
│   ├── config.js       # 常量 / AI 提供商 / 提示词
│   ├── state.js        # 中央状态管理（观察者模式）
│   ├── store.js        # localStorage 持久化 + 数据迁移
│   ├── providers.js    # 5 个 AI 提供商 API 调用
│   ├── image-utils.js  # 图片压缩 / File→DataURL
│   ├── export.js       # CSV/JSON/TXT 导出
│   └── ui/
│       ├── theme.js        # 暗色/亮色主题切换
│       ├── modal.js        # Modal 弹窗
│       ├── nav.js          # 底部 Tab 导航
│       ├── toast.js        # Toast 通知
│       ├── image-list.js   # 横向缩略图列表
│       ├── image-preview.js # 大图预览 + 导航
│       ├── progress-bar.js # 批量识别进度条
│       ├── result-card.js  # 结果卡片 / 详情 / 编辑表单
│       ├── recognize.js    # 识别页主逻辑
│       ├── results.js      # 结果页主逻辑
│       ├── settings.js     # 设置页主逻辑
│       └── report.js       # ASCII 报告预览
├── android/            # Android 原生工程
│   └── app/
│       ├── build.gradle.kts
│       └── src/main/
│           ├── AndroidManifest.xml
│           └── java/com/meter/app/
└── scripts/            # 辅助脚本
```

## 快速开始

### 开发模式

```bash
npm install
npm run dev
```

### 构建 APK

```bash
npm run build
```

## 配置 AI 提供商

1. 打开设置页
2. 选择 AI 提供商
3. 填入 API Key（百度文心需同时填写 Secret Key）
4. 自定义提示词（可选，默认已针对电表识别优化）
5. 保存设置

数据仅存储在本地设备，不会上传至任何第三方服务器（除所选 AI 提供商的 API 端点）。

## License

Private
