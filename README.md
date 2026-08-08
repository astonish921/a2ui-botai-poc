# A2UI 协议验证 Demo

A2UI（Agent-to-User Interface）协议验证工程。演示 Agent 声明式生成结构化 JSON，由渲染层映射为真实 React 组件，并通过 Vite 开发服务器代理安全调用大模型接口。

## 技术栈

- React 18 + Vite 5
- `@a2ui/react` 0.10.0（兼容 React 18 的最后一个版本）
- `@a2ui/web_core`、`@boteai/a2ui-render`、`@boteai/a2ui-comp-preset`

## 环境要求

- Node.js 18+（推荐 20 LTS）
- npm 9+

## 快速开始

### 1. 安装依赖

由于部分上游包的 peerDependencies 约束较严（`@boteai/a2ui-comp-preset` 声明 `react@^17.x`，实际兼容 React 18），需使用 `--legacy-peer-deps` 安装：

```bash
npm install --legacy-peer-deps
```

### 2. 配置大模型接口

复制示例配置并填入你的大模型接口信息：

```bash
cp a2ui.config.sample.json a2ui.config.json
```

编辑 `a2ui.config.json`：

```json
{
  "baseURL": "https://your-llm-api-host/v1",
  "apiKey": "your-api-key",
  "model": "deepseek-chat",
  "temperature": 0.2,
  "requestPath": "/chat/completions"
}
```

> 说明：`a2ui.config.json` 已在 `.gitignore` 中忽略，`apiKey` 仅在 Vite 开发服务器端读取，不会打包进前端，而是通过代理在服务端注入 `Authorization` 头。

### 3. 启动开发服务器

```bash
npm run dev
```

默认端口 `3000`（被占用时自动切换），浏览器访问终端输出的地址即可，例如 `http://localhost:3000/`。

## 目录结构

```
.
├── index.html              # 入口 HTML
├── vite.config.js          # Vite 配置（含 LLM 代理 + 前端日志端点）
├── a2ui.config.json        # 大模型接口配置（自行创建，不提交）
├── a2ui.config.sample.json # 配置示例
├── package.json
└── src
    ├── main.jsx            # 应用入口
    ├── App.jsx             # A2UI 协议验证页（自实现协议）
    ├── LlmChatApp.jsx      # 对接真实大模型的聊天页
    ├── IssueFormApp.jsx    # 基于 @a2ui/react 的问题反馈表单页
    ├── llm.js              # LLM 请求封装
    ├── a2uiPrompt.js       # A2UI 协议提示词
    ├── logger.js           # 前端日志（上报 /api/log）
    ├── customCharts.jsx    # 自定义图表组件
    └── a2ui                # 自实现 A2UI 协议核心
        ├── A2UIRenderer.jsx
        ├── A2UIAgent.js
        └── HelloAgent.js
```

## 可用脚本

| 命令             | 说明                       |
| ---------------- | -------------------------- |
| `npm run dev`    | 启动开发服务器             |
| `npm run build`  | 构建生产包到 `dist/`       |
| `npm run preview`| 预览生产构建               |

## 日志

开发服务器会在 `logs/` 目录按日期写入前端上报的日志（`a2ui-YYYY-MM-DD.log`），该目录已在 `.gitignore` 中忽略。
