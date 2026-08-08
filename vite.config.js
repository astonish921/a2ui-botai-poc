import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// 读取 a2ui.config.json（大模型接口配置）。该文件仅在开发服务器端读取，
// apiKey 不会打包进前端，而是通过下面的代理在服务端注入 Authorization 头。
function loadLlmConfig() {
  try {
    const raw = fs.readFileSync(new URL('./a2ui.config.json', import.meta.url), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { baseURL: '', apiKey: '', model: 'gpt-4o-mini', requestPath: '/chat/completions' };
  }
}

const llmConfig = loadLlmConfig();
const configured = Boolean(
  llmConfig.baseURL && llmConfig.apiKey && !llmConfig.apiKey.includes('在此填入')
);

// Vite 插件：挂载 /api/log 端点，将前端日志写入 logs/ 目录
function a2uiLogPlugin() {
  return {
    name: 'a2ui-log',
    configureServer(server) {
      const logDir = path.resolve(process.cwd(), 'logs');
      if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

      // 使用路径前缀匹配，在 proxy 之前执行
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/api/log' || req.method !== 'POST') {
          return next();
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const entries = JSON.parse(body);
            const list = Array.isArray(entries) ? entries : [entries];
            const logFile = path.join(
              logDir,
              `a2ui-${new Date().toISOString().slice(0, 10)}.log`
            );
            for (const { timestamp = new Date().toISOString(), level = 'INFO', tag = '', label = '', data } of list) {
              const line = `[${timestamp}] [${level.toUpperCase()}] [${tag}] ${label}${data != null ? ' ' + JSON.stringify(data) : ''}\n`;
              fs.appendFileSync(logFile, line, 'utf-8');
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
          } catch (e) {
            console.error('[a2ui-log] 写入失败:', e.message);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      });
    },
  };
}

// Vite 配置
export default defineConfig({
  plugins: [react(), a2uiLogPlugin()],
  // 把非敏感信息（模型名、是否已配置）注入到前端，apiKey 不暴露
  define: {
    __LLM_MODEL__: JSON.stringify(llmConfig.model || 'gpt-4o-mini'),
    __LLM_TEMPERATURE__: String(llmConfig.temperature ?? 0.2),
    __LLM_REQUEST_PATH__: JSON.stringify(llmConfig.requestPath || '/chat/completions'),
    __LLM_CONFIGURED__: JSON.stringify(configured),
  },
  server: {
    port: 3000,
    open: true,
    proxy: {
      // 前端统一请求 /llm/* ，由代理转发到配置的 baseURL，并在服务端注入鉴权头
      '/llm': {
        target: llmConfig.baseURL || 'http://localhost',
        changeOrigin: true,
        secure: false,
        rewrite: (p) => p.replace(/^\/llm/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            if (llmConfig.apiKey) {
              proxyReq.setHeader('Authorization', `Bearer ${llmConfig.apiKey}`);
            }
          });
        },
      },
    },
  },
});
