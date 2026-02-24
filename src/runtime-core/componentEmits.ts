/**
 * @file componentEmits.ts - 组件事件发射
 * @description
 * 实现组件的自定义事件系统（emit）。
 * 
 * 事件命名约定：
 * - 在模板中使用 kebab-case：@my-event
 * - 在 JS 中使用 camelCase：emit('myEvent')
 * - props 中使用 onXxx 前缀：onMyEvent
 * 
 * @example
 * ```ts
 * // 子组件
 * const Child = {
 *   emits: ['update', 'close'],
 *   setup(props, { emit }) {
 *     const handleClick = () => {
 *       emit('update', newValue)
 *       emit('close')
 *     }
 *     return { handleClick }
 *   }
 * }
 * 
 * // 父组件使用
 * h(Child, {
 *   onUpdate: (val) => console.log('updated:', val),
 *   onClose: () => console.log('closed')
 * })
 * ```
 */

import { ComponentInstance } from './component';
import { toHandlerKey, camelize } from '../shared/utils';

/**
 * 触发组件事件
 * 
 * @description
 * emit 函数的工作流程：
 * 1. 将事件名转换为 handler key（如 'update' -> 'onUpdate'）
 * 2. 从 props 中获取对应的处理函数
 * 3. 调用处理函数并传入参数
 * 
 * @param instance - 组件实例
 * @param event - 事件名
 * @param args - 事件参数
 */
export function emit(
  instance: ComponentInstance,
  event: string,
  ...args: any[]
): void {
  const { props } = instance;

  // 验证 emit 的事件是否在 emits 选项中声明
  if (__DEV__) {
    const emitsOptions = instance.type.emits;
    if (emitsOptions && !emitsOptions.includes(event)) {
      console.warn(
        `Component emitted event "${event}" but it is not declared in ` +
        `the emits option.`
      );
    }
  }

  // 将事件名转换为 handler key
  // 'update' -> 'onUpdate'
  // 'my-event' -> 'onMyEvent'
  const handlerKey = toHandlerKey(camelize(event));

  // 从 props 中获取处理函数
  const handler = props[handlerKey];

  if (handler) {
    // 调用处理函数
    handler(...args);
  } else {
    // 尝试使用原始事件名（兼容性处理）
    const rawHandler = props[toHandlerKey(event)];
    if (rawHandler) {
      rawHandler(...args);
    }
  }
}

/**
 * 验证 emit 调用
 * 
 * @description
 * 如果在 emits 选项中使用了验证函数，这里会调用验证
 * 
 * @example
 * ```ts
 * const MyComponent = {
 *   emits: {
 *     // 验证函数
 *     submit: (payload) => {
 *       if (payload.email && payload.password) {
 *         return true
 *       } else {
 *         console.warn('Invalid submit event payload!')
 *         return false
 *       }
 *     }
 *   }
 * }
 * ```
 */
export function validateEmit(
  instance: ComponentInstance,
  event: string,
  args: any[]
): boolean {
  const emitsOptions = instance.type.emits;

  if (!emitsOptions) {
    return true;
  }

  // 如果 emits 是数组，只需要检查事件名是否存在
  if (Array.isArray(emitsOptions)) {
    return emitsOptions.includes(event);
  }

  // 如果 emits 是对象，可能包含验证函数
  const validator = emitsOptions[event];
  if (typeof validator === 'function') {
    return validator(...args);
  }

  return true;
}

/**
 * 规范化 emits 选项
 * 
 * @description
 * 将 emits 选项规范化为统一的格式
 * 
 * @example
 * ```ts
 * // 数组形式
 * emits: ['update', 'close']
 * 
 * // 对象形式
 * emits: {
 *   update: null,
 *   close: (val) => typeof val === 'string'
 * }
 * ```
 */
export function normalizeEmitsOptions(
  emits: string[] | Record<string, any> | undefined
): Record<string, any> | null {
  if (!emits) {
    return null;
  }

  if (Array.isArray(emits)) {
    const normalized: Record<string, any> = {};
    for (const event of emits) {
      normalized[event] = null;
    }
    return normalized;
  }

  return emits;
}

/**
 * 判断一个 prop key 是否是事件监听器
 * 
 * @description
 * 以 'on' 开头且第三个字符是大写字母的被认为是事件监听器
 * 
 * @example
 * ```ts
 * isEmitListener('onClick')     // true
 * isEmitListener('onUpdate')    // true
 * isEmitListener('once')        // false
 * isEmitListener('on')          // false
 * ```
 */
export function isEmitListener(key: string): boolean {
  return (
    key.startsWith('on') &&
    key.length > 2 &&
    key[2] === key[2].toUpperCase()
  );
}

// ==================== 开发模式标记 ====================

declare const __DEV__: boolean;
const __DEV__ = process.env.NODE_ENV !== 'production';
