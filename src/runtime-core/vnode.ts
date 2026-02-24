// 虚拟节点结构定义与辅助创建方法

export interface VNode {
  type: any;
  props: Record<string, any> | null;
  children: VNode[] | string | null;
  el?: Element | Text | null; // 对应的真实 DOM 引用
}

export function h(
  type: VNode["type"],
  props: VNode["props"] = null,
  children: VNode["children"] = null
): VNode {
  return {
    type,
    props,
    children,
    el: null,
  };
}

/**
 * @file vnode.ts - 虚拟 DOM 节点
 * @description
 * 虚拟 DOM 是用 JavaScript 对象描述真实 DOM 的一种方式。
 * 
 * 为什么需要虚拟 DOM？
 * 1. **跨平台**：虚拟 DOM 是平台无关的，可以渲染到 DOM、Canvas、Native 等
 * 2. **性能优化**：通过 diff 算法最小化 DOM 操作
 * 3. **编程模型**：声明式编程，更容易理解和维护
 * 
 * VNode 的结构：
 * - type: 节点类型（元素标签、组件、Fragment 等）
 * - props: 属性（包括 class、style、事件等）
 * - children: 子节点
 * - key: 用于 diff 算法的唯一标识
 */

import { isObject, isString, isArray, isFunction } from '../shared/utils';

// ==================== 类型定义 ====================

/**
 * VNode 类型标记
 * 使用位运算来高效地判断节点类型
 */
export const ShapeFlags = {
  /** 普通元素 */
  ELEMENT: 1,
  /** 函数式组件 */
  FUNCTIONAL_COMPONENT: 1 << 1,
  /** 有状态组件 */
  STATEFUL_COMPONENT: 1 << 2,
  /** 文本子节点 */
  TEXT_CHILDREN: 1 << 3,
  /** 数组子节点 */
  ARRAY_CHILDREN: 1 << 4,
  /** 插槽子节点 */
  SLOTS_CHILDREN: 1 << 5,
  /** Teleport */
  TELEPORT: 1 << 6,
  /** Suspense */
  SUSPENSE: 1 << 7,
  /** 需要 keep-alive 的组件 */
  COMPONENT_SHOULD_KEEP_ALIVE: 1 << 8,
  /** 已经被 keep-alive 的组件 */
  COMPONENT_KEPT_ALIVE: 1 << 9,
  /** 组件（函数式 | 有状态） */
  COMPONENT: (1 << 1) | (1 << 2),
} as const;

/**
 * VNode 的 props 类型
 */
export interface VNodeProps {
  key?: string | number;
  ref?: any;
  [key: string]: any;
}

/**
 * VNode 节点类型
 */
export interface VNode {
  /** 标识这是一个 VNode */
  __v_isVNode: true;
  /** 节点类型（标签名、组件、Fragment 等） */
  type: string | object | symbol;
  /** 节点属性 */
  props: VNodeProps | null;
  /** 子节点 */
  children: VNodeChildren;
  /** 用于 diff 的 key */
  key: string | number | null;
  /** 节点类型标记（使用位运算） */
  shapeFlag: number;
  /** 真实 DOM 元素 */
  el: Element | Text | null;
  /** 组件实例 */
  component: any | null;
  /** 锚点（用于 Fragment） */
  anchor: Node | null;
}

/**
 * 子节点类型
 */
export type VNodeChildren =
  | string
  | number
  | boolean
  | null
  | undefined
  | VNode
  | VNode[]
  | (() => VNode | VNode[]);

/**
 * 组件类型
 */
export interface Component {
  name?: string;
  setup?: (props: any, ctx: any) => any;
  render?: (ctx: any) => VNode;
  template?: string;
  props?: Record<string, any>;
  emits?: string[];
}

// ==================== 特殊节点类型 ====================

/**
 * Fragment - 片段节点
 * 允许组件返回多个根节点
 */
export const Fragment = Symbol('Fragment');

/**
 * Text - 文本节点
 */
export const Text = Symbol('Text');

/**
 * Comment - 注释节点
 */
export const Comment = Symbol('Comment');

/**
 * Static - 静态节点（用于优化）
 */
export const Static = Symbol('Static');

// ==================== VNode 创建函数 ====================

/**
 * 创建虚拟节点
 * 
 * @description
 * h 函数是创建 VNode 的核心 API，模板编译后会生成调用此函数的代码。
 * 
 * @example
 * ```ts
 * // 创建元素 VNode
 * h('div', { class: 'container' }, 'Hello')
 * 
 * // 创建组件 VNode
 * h(MyComponent, { msg: 'hello' })
 * 
 * // 嵌套子节点
 * h('div', null, [
 *   h('span', null, 'Child 1'),
 *   h('span', null, 'Child 2')
 * ])
 * ```
 * 
 * @param type - 节点类型（标签名或组件）
 * @param props - 节点属性
 * @param children - 子节点
 */
export function h(
  type: string | Component | symbol,
  props?: VNodeProps | null,
  children?: VNodeChildren
): VNode {
  return createVNode(type, props, children);
}

/**
 * 创建 VNode 的核心实现
 * 
 * @description
 * 这个函数负责：
 * 1. 规范化 props 和 children
 * 2. 确定 shapeFlag
 * 3. 创建 VNode 对象
 */
export function createVNode(
  type: string | Component | symbol,
  props: VNodeProps | null = null,
  children: VNodeChildren = null
): VNode {
  // 规范化 props
  if (props) {
    // 处理 class
    if (props.class) {
      props.class = normalizeClass(props.class);
    }
    // 处理 style
    if (props.style) {
      props.style = normalizeStyle(props.style);
    }
  }

  // 确定 shapeFlag
  const shapeFlag = isString(type)
    ? ShapeFlags.ELEMENT
    : type === Fragment
    ? 0
    : isObject(type)
    ? ShapeFlags.STATEFUL_COMPONENT
    : isFunction(type)
    ? ShapeFlags.FUNCTIONAL_COMPONENT
    : 0;

  // 创建 VNode 对象
  const vnode: VNode = {
    __v_isVNode: true,
    type,
    props,
    children: null,
    key: props?.key ?? null,
    shapeFlag,
    el: null,
    component: null,
    anchor: null,
  };

  // 规范化子节点
  if (children !== null && children !== undefined) {
    normalizeChildren(vnode, children);
  }

  return vnode;
}

/**
 * 规范化子节点
 * 
 * @description
 * 根据子节点的类型设置正确的 shapeFlag：
 * - 字符串/数字 -> TEXT_CHILDREN
 * - 数组 -> ARRAY_CHILDREN
 * - 函数 -> SLOTS_CHILDREN
 */
function normalizeChildren(vnode: VNode, children: VNodeChildren): void {
  let type = 0;

  if (children == null) {
    children = null;
  } else if (isArray(children)) {
    type = ShapeFlags.ARRAY_CHILDREN;
  } else if (isFunction(children)) {
    // 函数式子节点（插槽）
    type = ShapeFlags.SLOTS_CHILDREN;
  } else if (isObject(children)) {
    // 如果是对象，认为是单个 VNode 子节点，包装成数组
    if ((children as any).__v_isVNode) {
      children = [children as VNode];
      type = ShapeFlags.ARRAY_CHILDREN;
    } else {
      // 插槽对象
      type = ShapeFlags.SLOTS_CHILDREN;
    }
  } else {
    // 字符串或数字
    children = String(children);
    type = ShapeFlags.TEXT_CHILDREN;
  }

  vnode.children = children;
  // 使用位或运算合并 shapeFlag
  vnode.shapeFlag |= type;
}

/**
 * 规范化 class
 * 
 * @description
 * 支持多种 class 写法：
 * - 字符串: 'foo bar'
 * - 数组: ['foo', 'bar']
 * - 对象: { foo: true, bar: false }
 * - 混合: ['foo', { bar: true }]
 */
export function normalizeClass(value: any): string {
  let result = '';

  if (isString(value)) {
    result = value;
  } else if (isArray(value)) {
    for (const item of value) {
      const normalized = normalizeClass(item);
      if (normalized) {
        result += normalized + ' ';
      }
    }
  } else if (isObject(value)) {
    for (const key in value) {
      if (value[key]) {
        result += key + ' ';
      }
    }
  }

  return result.trim();
}

/**
 * 规范化 style
 * 
 * @description
 * 支持多种 style 写法：
 * - 字符串: 'color: red; font-size: 14px'
 * - 对象: { color: 'red', fontSize: '14px' }
 * - 数组: [{ color: 'red' }, { fontSize: '14px' }]
 */
export function normalizeStyle(value: any): Record<string, any> | string {
  if (isString(value)) {
    return value;
  }

  if (isArray(value)) {
    const result: Record<string, any> = {};
    for (const item of value) {
      const normalized = normalizeStyle(item);
      if (normalized && isObject(normalized)) {
        Object.assign(result, normalized);
      }
    }
    return result;
  }

  if (isObject(value)) {
    return value;
  }

  return {};
}

// ==================== 工具函数 ====================

/**
 * 判断是否是 VNode
 */
export function isVNode(value: any): value is VNode {
  return value && value.__v_isVNode === true;
}

/**
 * 判断两个 VNode 是否是相同类型
 * 
 * @description
 * 用于 diff 算法判断节点是否可以复用
 * 相同类型的条件：type 相同且 key 相同
 */
export function isSameVNodeType(n1: VNode, n2: VNode): boolean {
  return n1.type === n2.type && n1.key === n2.key;
}

/**
 * 创建文本 VNode
 */
export function createTextVNode(text: string): VNode {
  return createVNode(Text, null, text);
}

/**
 * 创建注释 VNode
 */
export function createCommentVNode(text: string = ''): VNode {
  return createVNode(Comment, null, text);
}

/**
 * 克隆 VNode
 * 
 * @description
 * 创建 VNode 的浅拷贝，用于动态组件等场景
 */
export function cloneVNode(vnode: VNode, extraProps?: VNodeProps): VNode {
  return {
    ...vnode,
    props: extraProps
      ? { ...vnode.props, ...extraProps }
      : vnode.props,
    // 重置 el，因为这是一个新的 VNode
    el: null,
    component: null,
  };
}
