// src/LlmChatApp.jsx
//
// 基于大模型的 A2UI 界面生成 Demo（BoteAI 渲染引擎版）。
// 流程：用户提问 → 调用 OpenAI 兼容接口（提示词要求严格输出 A2UI v0.9 JSON）
//      → 提取并归一化 JSON → BaseRenderer 直接渲染 UI。
// 使用 @boteai/a2ui-render 的 BaseRenderer + @boteai/a2ui-comp-preset 的 Preset 组件。

import { useEffect, useRef, useState } from 'react';
import { BaseRenderer } from '@boteai/a2ui-render';
import { a2uiPresetComponentRegistry } from '@boteai/a2ui-comp-preset';
import { mergeRegistryEntries } from '@boteai/a2ui-custom-kit';
import { customChartRegistry } from './customCharts.jsx';
import { callLlm, extractJson, isLlmConfigured, normalizeMessages } from './llm.js';
import './LlmChatApp.css';

// 合并 Preset 组件 + 自定义图表组件
const ALL_CUSTOM_COMPONENTS = mergeRegistryEntries(a2uiPresetComponentRegistry, customChartRegistry);

// Shadow DOM 内图表容器的 CSS（recharts ResponsiveContainer 需要明确宽度）
const SHADOW_CSS_FOR_CHARTS = `
  /* lit 自定义元素：强制宽度，避免 align:center 导致图表宽度为 0 */
  a2ui-preset-pie-chart, a2ui-preset-bar-chart,
  a2ui-preset-line-chart, a2ui-preset-area-chart, a2ui-preset-radar-chart {
    display: block;
    width: 100% !important;
    min-width: 280px;
  }
  /* 图表内部容器 */
  a2ui-preset-pie-chart > div, a2ui-preset-bar-chart > div,
  a2ui-preset-line-chart > div, a2ui-preset-area-chart > div, a2ui-preset-radar-chart > div {
    width: 100% !important;
    height: 200px !important;
  }
  /* Preset 组件 CSS class 兜底 */
  .preset-pie-chart, .preset-bar-chart {
    width: 100% !important;
    min-width: 280px;
    min-height: 200px;
  }
`;

// 示例问题，方便快速体验
const SAMPLE_QUESTIONS = [
  '做一个用户注册表单：昵称、邮箱、性别(单选)、同意条款按钮',
  '展示一张产品信息卡片：标题、价格、描述、立即购买按钮',
  '展示服务器监控面板：CPU 75%、内存 60%、磁盘分布饼图',
  '展示网站访问量趋势折线图：1月到6月，配合同比说明',
  '综合页面：产品卡片(标题/价格/购买按钮) + 服务器监控(CPU/内存/磁盘饼图) + 底部文字说明',
];

export default function LlmChatApp() {
  const configured = isLlmConfigured();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  // A2UI 模式开关：开启时使用 A2UI 提示词 + 渲染，关闭时普通对话
  const [a2uiEnabled, setA2uiEnabled] = useState(true);
  // A2UI 增强开关：开启时允许使用 BoteAI Preset 组件 + 自定义图表，关闭时仅用官方 18 组件
  const [enhanced, setEnhanced] = useState(true);
  // 每轮回答记录：{ id, question, raw, messages, error, action, isA2ui, enhanced }
  const [answers, setAnswers] = useState([]);

  const abortRef = useRef(null);
  const scrollRef = useRef(null);

  // 新回答出现后滚动到底部
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [answers, loading]);

  const handleSend = async (text) => {
    const q = (text ?? question).trim();
    if (!q || loading) return;
    if (!configured) return;

    setQuestion('');
    setLoading(true);
    const answerId = `answer-${Date.now()}`;
    setAnswers((prev) => [...prev, { id: answerId, question: q, loading: true, isA2ui: a2uiEnabled, enhanced: a2uiEnabled ? enhanced : false }]);

    // 中止上一次请求
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const raw = await callLlm(q, { signal: controller.signal, useA2ui: a2uiEnabled, enhanced: a2uiEnabled ? enhanced : false });

      if (a2uiEnabled) {
        // A2UI 模式：提取 JSON → 归一化 → 渲染
        const parsed = extractJson(raw);
        const messages = normalizeMessages(parsed, {
          surfaceId: 'main',
          catalogId: 'basic',
        });
        setAnswers((prev) =>
          prev.map((a) =>
            a.id === answerId ? { ...a, loading: false, raw, messages } : a
          )
        );
      } else {
        // 普通对话模式：直接显示文本
        setAnswers((prev) =>
          prev.map((a) =>
            a.id === answerId ? { ...a, loading: false, text: raw } : a
          )
        );
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setAnswers((prev) =>
        prev.map((a) =>
          a.id === answerId ? { ...a, loading: false, error: err.message } : a
        )
      );
    } finally {
      setLoading(false);
    }
  };

  // 按钮事件处理
  const handleAction = (answerId, action) => {
    // 记录到界面展示
    setAnswers((prev) =>
      prev.map((a) => (a.id === answerId ? { ...a, action } : a))
    );

    // 根据事件名执行实际操作
    const name = action?.name || '';
    const ctx = action?.context || {};
    if (name === 'navigate' || name === 'open_url' || name === 'link') {
      const url = ctx.url || ctx.link || ctx.href;
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } else if (name === 'submit' || name === 'register' || name === 'login') {
      // 表单提交类事件：context 里通常携带表单数据，已在界面上展示
      // 实际项目可在这里调用后端 API
    }
  };

  return (
    <div className="lc">
      <header className="lc__header">
        <div className="lc__header-row">
          <div>
            <h1>A2UI · 大模型驱动界面生成</h1>
            <p className="lc__subtitle">
              提问 → 大模型按 A2UI v0.9 协议返回 JSON → BoteAI BaseRenderer 渲染 UI
            </p>
          </div>
          <div className="lc__toggles">
            <label className={`lc__toggle ${a2uiEnabled ? 'lc__toggle--on' : ''}`}>
              <span className="lc__toggle-label">A2UI</span>
              <span
                className="lc__toggle-switch"
                role="switch"
                aria-checked={a2uiEnabled}
                tabIndex={0}
                onClick={() => setA2uiEnabled((v) => !v)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setA2uiEnabled((v) => !v)}
              >
                <span className="lc__toggle-knob" />
              </span>
              <span className="lc__toggle-status">{a2uiEnabled ? '渲染模式' : '对话模式'}</span>
            </label>
            {a2uiEnabled && (
              <label className={`lc__toggle lc__toggle--sm ${enhanced ? 'lc__toggle--on' : ''}`}>
                <span className="lc__toggle-label">增强</span>
                <span
                  className="lc__toggle-switch"
                  role="switch"
                  aria-checked={enhanced}
                  tabIndex={0}
                  onClick={() => setEnhanced((v) => !v)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setEnhanced((v) => !v)}
                >
                  <span className="lc__toggle-knob" />
                </span>
                <span className="lc__toggle-status">{enhanced ? 'BoteAI 组件' : '仅官方组件'}</span>
              </label>
            )}
          </div>
        </div>
        {!configured && (
          <div className="lc__warn">
            ⚠ 尚未配置大模型接口：请在 <code>a2ui.config.json</code> 中填写 baseURL / apiKey / model 后重启 dev server。
          </div>
        )}
      </header>

      <div className="lc__samples">
        {SAMPLE_QUESTIONS.map((s) => (
          <button
            key={s}
            className="lc__sample"
            disabled={!configured || loading}
            onClick={() => handleSend(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="lc__answers" ref={scrollRef}>
        {answers.length === 0 && (
          <div className="lc__placeholder">
            在下方输入你想生成的界面需求，例如「做一个登录表单」。
          </div>
        )}
        {answers.map((a) => (
          <div key={a.id} className="lc__answer-wrap">
            <AnswerCard
              answer={a}
              onAction={(action) => handleAction(a.id, action)}
            />
            <RawJsonBlock raw={a.loading || a.error ? null : a.raw} />
          </div>
        ))}
      </div>

      <div className="lc__inputbar">
        <input
          className="lc__input"
          type="text"
          placeholder={configured ? '描述你想要的界面…（回车发送）' : '请先配置 a2ui.config.json'}
          disabled={!configured || loading}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
        />
        <button
          className="lc__send"
          disabled={!configured || loading || !question.trim()}
          onClick={() => handleSend()}
        >
          {loading ? '生成中…' : '发送'}
        </button>
      </div>
    </div>
  );
}

/** 单条回答卡片：用户问题 + 渲染结果 + 按钮事件 */
function AnswerCard({ answer, onAction }) {
  return (
    <div className="lc__answer">
      <div className="lc__question">
        <span className="lc__role">用户</span>
        <span className="lc__qtext">{answer.question}</span>
      </div>

      <div className="lc__render">
        {answer.loading ? (
          <div className="lc__loading">大模型生成中…</div>
        ) : answer.error ? (
          <div className="lc__error">
            <div className="lc__error-title">生成失败</div>
            <pre className="lc__error-detail">{answer.error}</pre>
          </div>
        ) : answer.isA2ui && answer.messages ? (
          <div className="lc__surface">
            <BaseRenderer
              messages={answer.messages}
              protocolVersion="0.9"
              customComponents={answer.enhanced ? ALL_CUSTOM_COMPONENTS : undefined}
              injectAntdStylesInShadow={answer.enhanced}
              themePresetCss={answer.enhanced ? SHADOW_CSS_FOR_CHARTS : undefined}
              onAction={onAction}
            />
          </div>
        ) : answer.text ? (
          <div className="lc__chat-text">{answer.text}</div>
        ) : (
          <div className="lc__loading">界面未创建</div>
        )}
      </div>

      {/* 按钮触发的 action 回传 */}
      {answer.action && (
        <div className="lc__action">
          触发事件 <code>{answer.action.name || '(未命名)'}</code>
          {answer.action.context && (
            <pre className="lc__action-json">{JSON.stringify(answer.action.context, null, 2)}</pre>
          )}
        </div>
      )}
    </div>
  );
}

/** 卡片下方的 JSON 展开区（独立于卡片，不限高度，按内容撑开） */
function RawJsonBlock({ raw }) {
  const [showJson, setShowJson] = useState(false);
  if (!raw) return null;
  return (
    <div className="lc__raw">
      <button className="lc__raw-toggle" onClick={() => setShowJson((v) => !v)}>
        {showJson ? '▼ 隐藏大模型返回的 A2UI JSON' : '▶ 查看大模型返回的 A2UI JSON'}
      </button>
      {showJson && <pre className="lc__raw-json">{raw}</pre>}
    </div>
  );
}
