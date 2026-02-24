/**
 * @file componentProps.ts - 组件属性处理
 * @description
 * 负责组件 props 的初始化、验证和更新。
 * 
 * Props 的工作流程：
 * 1. 根据组件的 props 定义，分离 props 和 attrs
 * 2. 将 props 转换为浅层响应式
 * 3. 验证 props 类型
 */

import { shallowReactive } from '../reactivity';
import { ComponentInstance } from './component';

// ==================== Props 初始化 ====================

/**
 * 初始化组件 props
 * 
 * @description
 * 根据组件的 propsOptions 配置，从 vnode.props 中提取 props 和 attrs。
 * - props: 在 propsOptions 中定义的属性
 * - attrs: 未定义的属性（透传属性）
 * 
 * @example
 * ```ts
 * // 组件定义
 * const MyComponent = {
 *   props: {
 *     msg: String,
 *     count: {
 *       type: Number,
 *       default: 0
 *     }
 *   }
 * }
 * 
 * // 使用时传入
 * h(MyComponent, { msg: 'hello', class: 'container' })
 * 
 * // 初始化后
 * props = { msg: 'hello', count: 0 }  // count 使用默认值
 * attrs = { class: 'container' }       // class 未定义，作为 attrs
 * ```
 */
export function initProps(
  instance: ComponentInstance,
  rawProps: Record<string, any> | null
): void {
  const props: Record<string, any> = {};
  const attrs: Record<string, any> = {};

  const propsOptions = instance.propsOptions;

  if (rawProps) {
    for (const key in rawProps) {
      const value = rawProps[key];
      // 如果在 propsOptions 中定义了，就是 props
      if (key in propsOptions || key.startsWith('on')) {
        props[key] = value;
      } else {
        // 否则是 attrs
        attrs[key] = value;
      }
    }
  }

  // 处理默认值
  for (const key in propsOptions) {
    const opt = propsOptions[key];
    if (!(key in props)) {
      // 如果没有传入该 prop
      const defaultValue = getDefaultValue(opt);
      if (defaultValue !== undefined) {
        props[key] = defaultValue;
      }
    }
  }

  // 验证 props
  if (__DEV__) {
    validateProps(props, propsOptions);
  }

  // 将 props 转换为浅层响应式
  // 使用 shallowReactive 而不是 reactive，因为 props 应该是只读的
  instance.props = shallowReactive(props);
  instance.attrs = attrs;
}

/**
 * 获取 prop 的默认值
 */
function getDefaultValue(opt: any): any {
  if (opt == null) return undefined;

  // 如果是简单类型（如 String、Number）
  if (typeof opt === 'function') {
    return undefined;
  }

  // 如果是配置对象
  if (typeof opt === 'object' && 'default' in opt) {
    const defaultValue = opt.default;
    // 如果默认值是函数（用于对象/数组类型），需要调用
    if (typeof defaultValue === 'function' && opt.type !== Function) {
      return defaultValue();
    }
    return defaultValue;
  }

  return undefined;
}

// ==================== Props 验证 ====================

/**
 * 验证 props
 * 
 * @description
 * 在开发模式下，验证 props 的类型是否正确
 */
function validateProps(
  props: Record<string, any>,
  propsOptions: Record<string, any>
): void {
  for (const key in propsOptions) {
    const opt = propsOptions[key];
    const value = props[key];
    
    // 获取期望的类型
    const expectedTypes = getExpectedTypes(opt);
    
    if (expectedTypes.length && value !== undefined) {
      const isValid = expectedTypes.some((type) => {
        return validateType(value, type);
      });

      if (!isValid) {
        console.warn(
          `Invalid prop: type check failed for prop "${key}". ` +
          `Expected ${expectedTypes.map(t => t.name).join(' | ')}, ` +
          `got ${typeof value}.`
        );
      }
    }

    // 检查必填项
    if (opt && opt.required && value === undefined) {
      console.warn(`Missing required prop: "${key}"`);
    }
  }
}

/**
 * 获取期望的类型数组
 */
function getExpectedTypes(opt: any): Function[] {
  if (opt == null) return [];
  
  // 如果是构造函数（如 String、Number）
  if (typeof opt === 'function') {
    return [opt];
  }
  
  // 如果是配置对象
  if (typeof opt === 'object') {
    const type = opt.type;
    if (type == null) return [];
    if (Array.isArray(type)) return type;
    return [type];
  }

  return [];
}

/**
 * 验证单个值的类型
 */
function validateType(value: any, type: Function): boolean {
  const typeName = type.name?.toLowerCase();

  switch (typeName) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'boolean':
      return typeof value === 'boolean';
    case 'function':
      return typeof value === 'function';
    case 'object':
      return typeof value === 'object' && value !== null;
    case 'array':
      return Array.isArray(value);
    case 'symbol':
      return typeof value === 'symbol';
    default:
      // 自定义类型，使用 instanceof
      return value instanceof type;
  }
}

// ==================== Props 更新 ====================

/**
 * 更新组件 props
 */
export function updateProps(
  instance: ComponentInstance,
  rawProps: Record<string, any> | null
): void {
  const { props, propsOptions } = instance;

  if (rawProps) {
    for (const key in rawProps) {
      if (key in propsOptions || key.startsWith('on')) {
        props[key] = rawProps[key];
      }
    }
  }

  // 移除不再存在的 props
  for (const key in props) {
    if (rawProps && !(key in rawProps)) {
      delete props[key];
    }
  }
}

// ==================== 开发模式标记 ====================

declare const __DEV__: boolean;

// 在构建时会被替换
const __DEV__ = process.env.NODE_ENV !== 'production';
