// src/a2ui/HelloAgent.js
//
// 自定义 Agent（对应文档第四节实战示例的 agent/hello-agent.js）
// 继承 A2UIAgent 基类，重写 handleMessage / handleAction，
// 返回符合 A2UI 协议的 surfaceUpdate。
//
// 为更好地"验证"协议的完整闭环，在文档示例基础上做了两点增强：
//   1. 记录问候次数（演示 Agent 可持有记忆状态）
//   2. 实现 handleAction 处理"再次问候"按钮，演示双向交互闭环

import { A2UIAgent, buildSurfaceUpdate } from './A2UIAgent.js';

const SURFACE_ID = 'hello-world';

class HelloAgent extends A2UIAgent {
  constructor() {
    super();
    this._state.greetCount = 0; // 问候次数
    this._state.lastInput = ''; // 上一次用户输入
  }

  // 生成问候界面（surfaceUpdate），与文档示例结构一致
  _buildGreetingSurface(text) {
    return buildSurfaceUpdate(SURFACE_ID, [
      {
        id: 'greeting-container',
        component: {
          type: 'Card',
          props: {
            title: 'A2UI问候',
            variant: 'elevated',
          },
          children: [
            {
              type: 'Text',
              props: {
                content: `你好！您输入的是：${text}`,
                size: 'large',
              },
            },
            {
              type: 'Text',
              props: {
                content: `这是第 ${this._state.greetCount} 次问候`,
                size: 'small',
              },
            },
            {
              type: 'Button',
              props: {
                text: '再次问候',
                action: 'greet_again',
                variant: 'secondary',
              },
            },
          ],
        },
      },
    ]);
  }

  // 处理用户文本输入（文档示例的核心方法）
  async handleMessage(userInput) {
    this._state.greetCount += 1;
    this._state.lastInput = userInput;
    return this._buildGreetingSurface(userInput);
  }

  // 处理界面动作：按钮点击"再次问候"
  // 这体现了文档第三节"数据层"的反向数据流：界面动作 → Agent → 界面更新
  async handleAction(action, context) {
    if (action === 'greet_again') {
      this._state.greetCount += 1;
      return this._buildGreetingSurface(this._state.lastInput);
    }
    return null;
  }
}

export default HelloAgent;
