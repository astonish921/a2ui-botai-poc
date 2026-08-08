// src/App.jsx
//
// A2UI 客户端（对应文档第四节实战示例的 client/App.jsx）
// 工作流程：用户输入 → 调用 Agent.handleMessage → 拿到 surfaceUpdate →
//           交给 A2UIRenderer 渲染 → 用户点击按钮 → handleAction → 更新界面
// 为便于"验证"协议，额外提供了「查看协议 JSON」面板，可直观对照协议结构。

import React, { useMemo, useRef, useState } from 'react';
import { A2UIRenderer } from './a2ui/A2UIRenderer.jsx';
import HelloAgent from './a2ui/HelloAgent.js';
import './App.css';

function App() {
  // 存储最近一次 Agent 返回的界面信息（surfaceUpdate / dataModelUpdate）
  const [surface, setSurface] = useState(null);
  // 用户输入内容
  const [userInput, setUserInput] = useState('');
  // 是否展示协议 JSON
  const [showJson, setShowJson] = useState(false);
  // 操作日志：记录协议交互的每一步，用于验证闭环
  const [logs, setLogs] = useState([]);

  // Agent 实例（useMemo 保证只创建一次）
  const agent = useMemo(() => new HelloAgent(), []);
  const scrollRef = useRef(null);

  const pushLog = (line) => {
    const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    setLogs((prev) => [...prev, `[${ts}] ${line}`]);
  };

  // 处理用户发送消息（文档示例核心方法）
  const handleSendMessage = async () => {
    const text = userInput.trim();
    if (!text) return;
    pushLog(`用户输入 → Agent.handleMessage("${text}")`);
    const response = await agent.handleMessage(text);
    pushLog(`Agent 返回 surfaceUpdate (surfaceId="${response.surfaceUpdate.surfaceId}")`);
    setSurface(response);
    setUserInput('');
    // 自动展开 JSON 面板便于核对协议
    setShowJson(true);
  };

  // 处理界面组件触发的动作（按钮点击 / 表单提交）
  const handleAction = async (action, payload) => {
    pushLog(`界面触发动作 → Agent.handleAction("${action}"${payload ? ', ' + JSON.stringify(payload) : ''})`);
    const response = await agent.handleAction(action, payload);
    if (response) {
      pushLog(`Agent 再次返回 surfaceUpdate，界面更新`);
      setSurface(response);
    }
  };

  return (
    <div className="app">
      <header className="app__header">
        <h1>A2UI 协议验证 Demo</h1>
        <p className="app__subtitle">
          声明式 UI · Agent 生成结构化 JSON → 渲染层映射为真实组件
        </p>
      </header>

      <section className="app__flow">
        <div className="flow-step">① 用户输入</div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">② Agent 生成 surfaceUpdate</div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">③ Renderer 渲染界面</div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">④ 动作回传 Agent</div>
      </section>

      {/* 用户输入区域 */}
      <div className="app__inputbar">
        <input
          className="app__input"
          type="text"
          placeholder="输入任意内容，例如：Hello A2UI"
          value={userInput}
          onChange={(e) => setUserInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
        />
        <button className="app__send" onClick={handleSendMessage}>
          发送
        </button>
      </div>

      <div className="app__body">
        {/* 左侧：渲染结果 */}
        <div className="app__panel">
          <div className="app__panel-title">渲染结果（A2UIRenderer）</div>
          <div className="app__render" ref={scrollRef}>
            <A2UIRenderer surface={surface} onAction={handleAction} />
          </div>
        </div>

        {/* 右侧：协议 JSON + 日志 */}
        <div className="app__side">
          <div className="app__panel">
            <button
              className="app__toggle"
              onClick={() => setShowJson((v) => !v)}
            >
              {showJson ? '隐藏' : '查看'} A2UI 协议 JSON
            </button>
            {showJson && (
              <pre className="app__json">
                {surface ? JSON.stringify(surface, null, 2) : '// 尚无数据'}
              </pre>
            )}
          </div>

          <div className="app__panel">
            <div className="app__panel-title">协议交互日志</div>
            <div className="app__logs">
              {logs.length === 0 ? (
                <div className="app__log-empty">（交互后会在此显示）</div>
              ) : (
                logs.map((line, i) => (
                  <div key={i} className="app__log-line">
                    {line}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="app__footer">
        本 demo 按 study.md 第四节实战示例自实现 A2UI 协议，未依赖官方 npm 包。
      </footer>
    </div>
  );
}

export default App;
