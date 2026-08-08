// src/llm.js
//
// 大模型调用 + A2UI JSON 提取/归一化/校验修正。
// 通过 Vite 代理（/llm/*）请求 OpenAI 兼容接口，apiKey 在服务端注入。
// 这些 __LLM_*__ 常量由 vite.config.js 的 define 注入。

import { buildA2uiPrompt } from './a2uiPrompt.js';
import { createLogger } from './logger.js';

const log = createLogger('LLM');

/** 配置是否就绪（baseURL + apiKey 已填写） */
export function isLlmConfigured() {
  return __LLM_CONFIGURED__ === true;
}

/**
 * 调用 OpenAI 兼容的 /chat/completions，返回模型输出的文本内容。
 * @param {string} userQuestion 用户提问
 * @param {{signal?: AbortSignal}} [opts]
 */
export async function callLlm(userQuestion, { signal, useA2ui = true, enhanced = true } = {}) {
  const systemPrompt = useA2ui
    ? buildA2uiPrompt(enhanced)
    : '你是一个有用的 AI 助手，请用中文回答用户的问题。';

  log('info', '📤 请求', {
    model: __LLM_MODEL__,
    temperature: __LLM_TEMPERATURE__,
    userQuestion,
    useA2ui,
    enhanced: useA2ui ? enhanced : null,
    systemPrompt,
  });

  const resp = await fetch('/llm' + __LLM_REQUEST_PATH__, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: __LLM_MODEL__,
      temperature: __LLM_TEMPERATURE__,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userQuestion },
      ],
    }),
    signal,
  });

  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    log('error', '❌ HTTP 错误', { status: resp.status, body: detail.slice(0, 500) });
    throw new Error(`接口请求失败 ${resp.status}：${detail.slice(0, 300)}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;

  log('info', '📥 原始响应', {
    id: data.id,
    model: data.model,
    usage: data.usage,
    finishReason: data.choices?.[0]?.finish_reason,
    contentLength: content?.length,
    contentPreview: content?.slice(0, 300),
  });

  if (!content) {
    log('error', '❌ 响应为空', data);
    throw new Error('接口未返回有效内容');
  }
  return content;
}

/**
 * 从模型返回的文本中稳健地提取 JSON（兼容 markdown 代码块、前后多余文字）。
 * @param {string} raw 模型原始输出
 */
export function extractJson(raw) {
  if (!raw || !raw.trim()) throw new Error('模型返回为空');
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(text);
  } catch {
    const start = text.search(/[[{]/);
    if (start === -1) throw new Error('返回内容中未找到 JSON');
    const end = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'));
    if (end <= start) throw new Error('返回内容 JSON 不完整');
    return JSON.parse(text.slice(start, end + 1));
  }
}

/**
 * 把模型输出的消息归一化为可直接喂给 MessageProcessor 的 v0.9 消息数组。
 * - 统一 version
 * - 把 surfaceId 改写为本回答专属的唯一值（多轮回答各自独立 surface）
 * - 把 catalogId 改写为真实的 basicCatalog id
 * - 修正 LLM 常见的枚举错误（singleLine→shortText 等）
 * @param {object|Array} parsed 已解析的 JSON（对象或数组）
 * @param {{surfaceId:string, catalogId:string}} ids
 */
export function normalizeMessages(parsed, { surfaceId, catalogId }) {
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const messages = arr
    .filter((m) => m && typeof m === 'object')
    .map((msg) => {
      const m = { version: 'v0.9', ...msg };
      if (m.createSurface) {
        m.createSurface.surfaceId = surfaceId;
        m.createSurface.catalogId = catalogId;
        m.createSurface.sendDataModel = true;
      } else if (m.updateComponents) {
        m.updateComponents.surfaceId = surfaceId;
        // 修正组件枚举错误
        if (Array.isArray(m.updateComponents.components)) {
          m.updateComponents.components = m.updateComponents.components.map(fixComponent);
        }
      } else if (m.updateDataModel) {
        m.updateDataModel.surfaceId = surfaceId;
      }
      return m;
    });

  log('info', '📦 归一化后消息', {
    count: messages.length,
    componentCount: messages.reduce(
      (n, m) => n + (m.updateComponents?.components?.length || 0),
      0
    ),
  });

  return messages;
}

// TextField variant 合法值：shortText | longText | number | obscured
// LLM 常见错误值映射
const TEXTFIELD_VARIANT_MAP = {
  singleLine: 'shortText',
  short: 'shortText',
  text: 'shortText',
  multiLine: 'longText',
  long: 'longText',
  textarea: 'longText',
  password: 'obscured',
  email: 'shortText',
};
const TEXTFIELD_VALID = new Set(['shortText', 'longText', 'number', 'obscured']);

/**
 * 修正单个组件的属性，使其符合 basicCatalog schema。
 */
function fixComponent(comp) {
  if (!comp || typeof comp !== 'object') return comp;
  const c = { ...comp };

  // TextField variant
  if (c.component === 'TextField' && c.variant && !TEXTFIELD_VALID.has(c.variant)) {
    const fixed = TEXTFIELD_VARIANT_MAP[c.variant] || 'shortText';
    log('warn', '🔧 修正 TextField variant', { id: c.id, from: c.variant, to: fixed });
    c.variant = fixed;
  }

  // ChoicePicker variant
  if (c.component === 'ChoicePicker' && c.variant) {
    const valid = new Set(['mutuallyExclusive', 'multipleSelection']);
    // 常见错误映射
    const map = { multiSelect: 'multipleSelection', single: 'mutuallyExclusive', multiple: 'multipleSelection' };
    const mapped = map[c.variant] || c.variant;
    if (!valid.has(mapped)) {
      log('warn', '🔧 修正 ChoicePicker variant', { id: c.id, from: c.variant, to: 'mutuallyExclusive' });
      c.variant = 'mutuallyExclusive';
    } else if (mapped !== c.variant) {
      log('warn', '🔧 映射 ChoicePicker variant', { id: c.id, from: c.variant, to: mapped });
      c.variant = mapped;
    }
  }

  // Button variant
  if (c.component === 'Button' && c.variant) {
    const valid = new Set(['default', 'primary', 'borderless']);
    // 常见错误映射
    const map = { secondary: 'default', text: 'borderless' };
    const mapped = map[c.variant] || c.variant;
    if (!valid.has(mapped)) {
      log('warn', '🔧 修正 Button variant', { id: c.id, from: c.variant, to: 'default' });
      c.variant = 'default';
    } else if (mapped !== c.variant) {
      log('warn', '🔧 映射 Button variant', { id: c.id, from: c.variant, to: mapped });
      c.variant = mapped;
    }
  }

  // Text variant
  if (c.component === 'Text' && c.variant) {
    const valid = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'body', 'caption']);
    if (!valid.has(c.variant)) {
      log('warn', '🔧 修正 Text variant', { id: c.id, from: c.variant, to: 'body' });
      c.variant = 'body';
    }
  }

  // Text: 删除非法的 color 字段（schema 不支持，会导致校验失败）
  if (c.component === 'Text' && c.color !== undefined) {
    log('warn', '🔧 删除 Text 非法 color 字段', { id: c.id, color: c.color });
    delete c.color;
  }

  // Image: source→url, alt→description，删除非法字段
  if (c.component === 'Image') {
    // LLM 常误写为 source:{url:"..."} 或 source:"..."
    if (c.source && !c.url) {
      c.url = typeof c.source === 'object' ? c.source.url : c.source;
      log('warn', '🔧 修正 Image source→url', { id: c.id, url: c.url });
    }
    if (c.alt && !c.description) {
      c.description = c.alt;
      log('warn', '🔧 修正 Image alt→description', { id: c.id });
    }
    // 删除 schema 不识别的字段
    delete c.source;
    delete c.alt;
  }

  // PresetPieChart/PresetBarChart: data 里 name→label（组件内部读取 item.label，非 item.name）
  if ((c.component === 'PresetPieChart' || c.component === 'PresetBarChart') && Array.isArray(c.data)) {
    c.data = c.data.map((item) => {
      if (item.name && !item.label) {
        log('warn', `🔧 修正 ${c.component} data name→label`, { id: c.id, name: item.name });
        return { ...item, label: item.name };
      }
      return item;
    });
  }

  return c;
}
