// src/IssueFormApp.jsx
//
// 使用官方 npm 包 @a2ui/react + @a2ui/web_core (v0.9 协议) 渲染一个「问题反馈表单」。
//
// 表单字段：
//   - 问题描述  → TextField  (variant: longText)
//   - 问题分类  → ChoicePicker (variant: mutuallyExclusive, 单选)
//   - 确认提交  → Button (触发 action)
//
// 这里把"Agent 会发出的消息"以 JSON 数组形式硬编码，模拟真实场景中
// Agent 通过 SSE/WebSocket 推送过来的 A2UI 消息流。
// MessageProcessor 负责解析这些消息并维护 UI 状态；
// actionHandler 负责捕获按钮提交动作并拿到已解析的表单数据。

import { useEffect, useState } from 'react';
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { A2uiSurface, basicCatalog } from '@a2ui/react/v0_9';
// 官方基础组件的样式在运行时通过 useBasicCatalogStyles() -> document.adoptedStyleSheets
// 自动注入主题变量；组件结构样式由本项目 IssueFormApp.css 兜底（见文件内说明）。
import './IssueFormApp.css';

const SURFACE_ID = 'issue-form';

// 从 processor 的 componentsModel 中提取实时组件树（邻接表，即实际渲染的结构）
function snapshotComponents(surface) {
  if (!surface) return [];
  const out = [];
  for (const [id, model] of surface.componentsModel.entries) {
    out.push({ id, type: model.type, properties: model.properties });
  }
  return out;
}

// ============================================================
// 模拟 Agent 下发的 A2UI v0.9 消息（邻接表模型：扁平组件 + ID 引用）
// ============================================================
const agentMessages = [
  // 1. 创建 surface，启用 sendDataModel 以支持双向数据绑定
  {
    version: 'v0.9',
    createSurface: {
      surfaceId: SURFACE_ID,
      catalogId: basicCatalog.id,
      sendDataModel: true,
    },
  },
  // 2. 声明组件结构（root 约定为 Column）
  {
    version: 'v0.9',
    updateComponents: {
      surfaceId: SURFACE_ID,
      components: [
        {
          id: 'root',
          component: 'Column',
          children: ['form_title', 'desc_field', 'category_field', 'submit_button'],
          justify: 'start',
          align: 'stretch',
        },
        { id: 'form_title', component: 'Text', text: '问题反馈表单', variant: 'h2' },

        // 问题描述：多行文本，值绑定到 /description
        {
          id: 'desc_field',
          component: 'TextField',
          label: '问题描述',
          value: { path: '/description' },
          variant: 'longText',
        },

        // 问题分类：单选 ChoicePicker，值绑定到 /category（字符串数组）
        {
          id: 'category_field',
          component: 'ChoicePicker',
          label: '问题分类',
          variant: 'mutuallyExclusive',
          displayStyle: 'chips',
          options: [
            { label: 'Bug 缺陷', value: 'bug' },
            { label: '功能需求', value: 'feature' },
            { label: '使用咨询', value: 'question' },
          ],
          value: { path: '/category' },
        },

        // 确认提交按钮：点击后 action 携带解析后的表单上下文
        {
          id: 'submit_button',
          component: 'Button',
          child: 'submit_label',
          variant: 'primary',
          action: {
            event: {
              name: 'submit_issue',
              context: {
                description: { path: '/description' },
                category: { path: '/category' },
              },
            },
          },
        },
        { id: 'submit_label', component: 'Text', text: '确认提交' },
      ],
    },
  },
  // 3. 初始化数据模型（ChoicePicker 的 value 是字符串数组）
  {
    version: 'v0.9',
    updateDataModel: {
      surfaceId: SURFACE_ID,
      path: '/',
      value: { description: '', category: [] },
    },
  },
];

export default function IssueFormApp() {
  const [submitted, setSubmitted] = useState(null);
  // 渲染结果 JSON 面板的视图：'live' = 实时状态，'input' = Agent 下发的原始消息
  const [jsonView, setJsonView] = useState('live');
  // 实时数据模型快照（随用户输入/选择变化）
  const [dataSnapshot, setDataSnapshot] = useState({ description: '', category: [] });

  // 创建 MessageProcessor 并注入 actionHandler 捕获按钮提交
  const [processor] = useState(() => {
    const p = new MessageProcessor(
      [basicCatalog],
      // action 形如 { name, surfaceId, sourceComponentId, context }
      (action) => {
        if (action.name === 'submit_issue') {
          setSubmitted(action.context);
        }
      }
    );
    p.processMessages(agentMessages);
    return p;
  });

  // 订阅 surface 的创建/删除，保持渲染列表同步
  const [surfaces, setSurfaces] = useState(() =>
    Array.from(processor.model.surfacesMap.values())
  );
  useEffect(() => {
    const sync = () => setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const createdSub = processor.onSurfaceCreated(sync);
    const deletedSub = processor.onSurfaceDeleted(sync);
    return () => {
      createdSub.unsubscribe();
      deletedSub.unsubscribe();
    };
  }, [processor]);

  // 订阅数据模型变化：用户在输入框/选择器中操作时实时刷新 JSON 快照
  useEffect(() => {
    const surface = processor.model.surfacesMap.get(SURFACE_ID);
    if (!surface) return;
    const initial = surface.dataModel.get('/');
    if (initial) setDataSnapshot(initial);
    // 订阅根路径，任意子路径变化都会触发
    const sub = surface.dataModel.subscribe('/', (val) => setDataSnapshot(val ?? {}));
    return () => sub.unsubscribe();
  }, [processor]);

  // 重置：清空提交结果
  const handleReset = () => setSubmitted(null);

  return (
    <div className="ifa">
      <header className="ifa__header">
        <h1>A2UI 官方包表单 Demo</h1>
        <p className="ifa__subtitle">
          基于 @a2ui/react v0.9 · Agent 声明式 JSON → 官方渲染器渲染原生组件
        </p>
      </header>

      <div className="ifa__body">
        {/* 左侧：官方 A2UISurface 渲染区 */}
        <section className="ifa__panel">
          <div className="ifa__panel-title">渲染结果（A2uiSurface · basicCatalog）</div>
          <div className="ifa__surface">
            {surfaces.length === 0 && <div className="ifa__empty">等待 Agent 创建 surface...</div>}
            {surfaces.map((s) => (
              <A2uiSurface key={s.id} surface={s} />
            ))}
          </div>
        </section>

        {/* 右侧：提交结果 + 协议 JSON */}
        <aside className="ifa__side">
          <section className="ifa__panel">
            <div className="ifa__panel-title">提交结果（actionHandler 回传）</div>
            {submitted ? (
              <div className="ifa__result">
                <div className="ifa__result-row">
                  <span className="ifa__result-key">问题描述</span>
                  <span className="ifa__result-val">{submitted.description || '（空）'}</span>
                </div>
                <div className="ifa__result-row">
                  <span className="ifa__result-key">问题分类</span>
                  <span className="ifa__result-val">
                    {Array.isArray(submitted.category) && submitted.category.length
                      ? submitted.category.join(', ')
                      : '（未选择）'}
                  </span>
                </div>
                <button className="ifa__reset" onClick={handleReset}>
                  清除结果
                </button>
              </div>
            ) : (
              <div className="ifa__empty">点击「确认提交」后，此处显示按钮 action 携带的表单数据。</div>
            )}
          </section>

          <section className="ifa__panel">
            <div className="ifa__json-head">
              <span className="ifa__panel-title" style={{ marginBottom: 0 }}>
                渲染结果对应的 JSON
              </span>
              <div className="ifa__tabs">
                <button
                  className={`ifa__tab ${jsonView === 'live' ? 'ifa__tab--active' : ''}`}
                  onClick={() => setJsonView('live')}
                >
                  实时状态
                </button>
                <button
                  className={`ifa__tab ${jsonView === 'input' ? 'ifa__tab--active' : ''}`}
                  onClick={() => setJsonView('input')}
                >
                  Agent 消息
                </button>
              </div>
            </div>

            {jsonView === 'live' ? (
              <>
                <div className="ifa__json-section">组件树（componentsModel 实时快照）</div>
                <pre className="ifa__json">
                  {JSON.stringify(snapshotComponents(processor.model.surfacesMap.get(SURFACE_ID)), null, 2)}
                </pre>
                <div className="ifa__json-section">数据模型（dataModel 实时快照，随输入变化）</div>
                <pre className="ifa__json">{JSON.stringify(dataSnapshot, null, 2)}</pre>
              </>
            ) : (
              <>
                <div className="ifa__json-section">Agent 下发的 A2UI v0.9 消息（原始输入）</div>
                <pre className="ifa__json">{JSON.stringify(agentMessages, null, 2)}</pre>
              </>
            )}
          </section>
        </aside>
      </div>

      <footer className="ifa__footer">
        说明：TextField/ChoicePicker 通过 {`{path}`} 双向绑定数据模型；Button 的 action.context
        由渲染器在点击时解析并回传给 actionHandler。
      </footer>
    </div>
  );
}
