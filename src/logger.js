// src/logger.js
//
// 日志工具：同时输出到浏览器 Console 和通过 POST /api/log 写入 logs/ 目录。
// 使用批量队列（1 秒 flush 一次或满 10 条立即 flush），避免频繁请求。

let queue = [];
let timer = null;

function flush() {
  timer = null;
  if (queue.length === 0) return;
  const batch = queue.splice(0);
  fetch('/api/log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch),
  }).catch(() => {});
}

function scheduleFlush() {
  if (timer) return;
  timer = setTimeout(flush, 1000);
}

/**
 * 创建带模块标签的日志函数。
 * @param {string} tag 模块标签，如 'LLM'
 * @returns {(level: string, label: string, data?: any) => void}
 */
export function createLogger(tag) {
  return (level, label, data) => {
    const timestamp = new Date().toISOString();
    // 1. Console 输出（实时）
    const prefix = `[${tag}] ${timestamp.slice(11, 23)} ${label}`;
    if (level === 'error') console.error(prefix, data ?? '');
    else if (level === 'warn') console.warn(prefix, data ?? '');
    else console.log(prefix, data ?? '');

    // 2. 批量发送到 /api/log 写文件
    queue.push({ timestamp, level, tag, label, data: data ?? null });
    if (queue.length >= 10) {
      flush();
    } else {
      scheduleFlush();
    }
  };
}

// 页面关闭时强制 flush
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flush);
}
