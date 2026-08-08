// src/a2ui/A2UIAgent.js
//
// A2UI 协议层核心实现（对应文档中的 @google/a2ui）
// 文档第五节明确指出：A2UI 的核心是协议，而非具体 SDK 封装，
// 开发者完全可以自行实现渲染逻辑。本文件即按协议规范自实现核心基类。
//
// 协议关键字段说明：
//   - surfaceUpdate:    界面更新，描述需要渲染哪些组件
//   - dataModelUpdate:  数据模型更新，用于双向数据同步
//   - surfaceId:        界面唯一 ID
//   - components:       组件数组，每个组件含 id / component(type, props, children)

/**
 * A2UIAgent 基类。
 * 子类通过重写 handleMessage / handleAction 来定义界面描述与交互逻辑。
 */
export class A2UIAgent {
  constructor() {
    // 简单的内部状态，演示 Agent 可以持有记忆（对应"记忆"能力）
    this._state = {};
  }

  /**
   * 处理用户文本输入，返回 surfaceUpdate（界面更新信息）。
   * @param {string} userInput 用户输入内容
   * @returns {Promise<object>} 符合 A2UI 协议的响应对象
   */
  async handleMessage(userInput) {
    throw new Error('handleMessage 必须由子类实现');
  }

  /**
   * 处理界面组件触发的动作（例如按钮点击）。
   * @param {string} action 动作 ID
   * @param {object} context 上下文（如当前组件值等）
   * @returns {Promise<object|null>} 符合 A2UI 协议的响应对象，无需更新时返回 null
   */
  async handleAction(action, context = {}) {
    return null;
  }
}

/**
 * 工具函数：构造一个 surfaceUpdate 对象。
 * @param {string} surfaceId 界面唯一 ID
 * @param {Array} components 组件数组
 */
export function buildSurfaceUpdate(surfaceId, components) {
  return {
    surfaceUpdate: {
      surfaceId,
      components,
    },
  };
}

/**
 * 工具函数：构造一个 dataModelUpdate 对象（对应文档第三节"数据层"）。
 * @param {string} surfaceId 界面唯一 ID
 * @param {Array} contents 数据条目数组，每项 { key, valueArray|valueString|valueNumber }
 */
export function buildDataModelUpdate(surfaceId, contents) {
  return {
    dataModelUpdate: {
      surfaceId,
      contents,
    },
  };
}
