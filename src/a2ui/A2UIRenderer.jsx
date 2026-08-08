// src/a2ui/A2UIRenderer.jsx
//
// A2UI 渲染层核心实现（对应文档中的 @google/a2ui-react）
// 这是"框架无关渲染"理念的落地：把协议层传来的结构化 JSON
// 映射成具体的本地（React）组件。核心逻辑参考文档第五节的
// CustomA2UIRenderer，并扩展为更完整的组件白名单。
//
// 支持的组件类型（白名单）：Card / Text / TextField / Button / Form / Container

import React, { useState, useCallback } from 'react';

// 文本大小映射
const FONT_SIZE_MAP = {
  small: '13px',
  medium: '15px',
  large: '18px',
  xlarge: '24px',
};

/**
 * 渲染单个 A2UI 组件。
 * @param {object} component A2UI 组件描述 { type, props, children }
 * @param {function} onAction 动作回调，签名 (action, payload) => void
 * @param {number} depth 递归深度（用于生成稳定的 key）
 */
function renderComponent(component, onAction, depth = 0) {
  if (!component || !component.type) return null;
  const { type, props = {}, children = [] } = component;

  switch (type) {
    // 文本组件
    case 'Text': {
      const size = FONT_SIZE_MAP[props.size] || FONT_SIZE_MAP.medium;
      const weight = props.weight === 'bold' ? 'bold' : 'normal';
      return (
        <p key={`text-${depth}`} className="a2ui-text" style={{ fontSize: size, fontWeight: weight, color: props.color || '#1f2937' }}>
          {props.content}
        </p>
      );
    }

    // 文本输入框
    case 'TextField': {
      return (
        <div key={`tf-${depth}`} className="a2ui-field">
          {props.label && <label className="a2ui-label">{props.label}</label>}
          <input
            type="text"
            className="a2ui-input"
            placeholder={props.placeholder || ''}
            data-key={props.name || props.label || `field-${depth}`}
          />
        </div>
      );
    }

    // 按钮
    case 'Button': {
      const variant = props.variant || 'primary';
      return (
        <button
          key={`btn-${depth}`}
          className={`a2ui-btn a2ui-btn--${variant}`}
          onClick={() => onAction && onAction(props.action, props)}
        >
          {props.text}
        </button>
      );
    }

    // 表单：聚合子组件，提交时收集输入值并以 action 触发回调
    case 'Form': {
      const actionId = props.action || props.submitAction;
      return (
        <form
          key={`form-${depth}`}
          className="a2ui-form"
          onSubmit={(e) => {
            e.preventDefault();
            // 收集表单内所有输入框的值（对应文档"数据层"用户回传数据的方向）
            const values = {};
            const inputs = e.currentTarget.querySelectorAll('input, textarea, select');
            inputs.forEach((el) => {
              values[el.dataset.key || el.name || el.placeholder] = el.value;
            });
            onAction && onAction(actionId, values);
          }}
        >
          {children.map((child, i) => renderComponent(child, onAction, depth + 1))}
        </form>
      );
    }

    // 通用容器：纵向排列子组件
    case 'Container':
    case 'Column': {
      return (
        <div key={`col-${depth}`} className="a2ui-column" style={{ gap: props.gap || '8px' }}>
          {children.map((child, i) => renderComponent(child, onAction, depth + 1))}
        </div>
      );
    }

    // 卡片：带标题的内容容器（文档实战示例中的核心组件）
    case 'Card': {
      const variantStyle =
        props.variant === 'elevated'
          ? { boxShadow: '0 4px 14px rgba(0,0,0,0.08)', background: '#ffffff' }
          : { boxShadow: 'none', background: '#f9fafb', border: '1px solid #e5e7eb' };
      return (
        <div key={`card-${depth}`} className="a2ui-card" style={variantStyle}>
          {props.title && <div className="a2ui-card__title">{props.title}</div>}
          <div className="a2ui-card__body">
            {children.map((child, i) => renderComponent(child, onAction, depth + 1))}
          </div>
        </div>
      );
    }

    default:
      return (
        <div key={`unknown-${depth}`} className="a2ui-unknown">
          [未支持的组件类型: {type}]
        </div>
      );
  }
}

/**
 * A2UIRenderer：把 Agent 返回的协议响应渲染为 React 组件。
 *
 * @param {object} surface  Agent 返回的响应对象，可能含 surfaceUpdate / dataModelUpdate
 * @param {function} onAction  界面动作（如按钮点击）回调
 */
export function A2UIRenderer({ surface, onAction }) {
  // 没有数据时给出占位
  if (!surface) {
    return <div className="a2ui-empty">（尚未生成界面，请在上方输入内容后点击发送）</div>;
  }

  const { surfaceUpdate, dataModelUpdate } = surface;

  return (
    <div className="a2ui-surface">
      {/* 渲染界面更新 surfaceUpdate */}
      {surfaceUpdate && (
        <div className="a2ui-surface__update">
          {surfaceUpdate.components.map((item, index) =>
            renderComponent(item.component, onAction, index)
          )}
        </div>
      )}

      {/* 渲染数据模型更新 dataModelUpdate（对应文档第三节"数据层"） */}
      {dataModelUpdate && (
        <div className="a2ui-surface__data">
          {dataModelUpdate.contents.map((entry, i) => (
            <DataBlock key={`data-${i}`} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}

// 渲染 dataModelUpdate 中的单条数据（演示字符串/数字/数组三种 value）
function DataBlock({ entry }) {
  const { key, valueString, valueNumber, valueArray } = entry;
  return (
    <div className="a2ui-datablock">
      <div className="a2ui-datablock__key">{key}</div>
      {valueString !== undefined && <div className="a2ui-datablock__val">{valueString}</div>}
      {valueNumber !== undefined && (
        <div className="a2ui-datablock__val">⭐ {valueNumber}</div>
      )}
      {valueArray && (
        <ul className="a2ui-datablock__list">
          {valueArray.map((item, i) => (
            <li key={i}>
              {item.valueMap
                ? item.valueMap.map((kv) => `${kv.key}: ${kv.valueString ?? kv.valueNumber}`).join(' / ')
                : JSON.stringify(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default A2UIRenderer;
