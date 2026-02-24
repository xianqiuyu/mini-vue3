/**
 * @file runtime-dom/index.ts - DOM 运行时
 * @description
 * 提供针对浏览器 DOM 的渲染器。
 * 这是 runtime-core 的具体实现，注入了 DOM 操作的方法。
 * 
 * Vue3 的跨平台设计：
 * - runtime-core: 平台无关的核心逻辑
 * - runtime-dom: 浏览器 DOM 平台
 * - 其他平台: 如 weex、小程序等
 */

import { createRenderer, RendererOptions } from '../runtime-core';

// ==================== DOM 操作实现 ====================

/**
 * DOM 渲染器选项
 */
const rendererOptions: RendererOptions = {
  /**
   * 创建 DOM 元素
   */
  createElement(type: string): Element {
    return document.createElement(type);
  },

  /**
   * 设置元素文本内容
   */
  setElementText(el: Element, text: string): void {
    el.textContent = text;
  },

  /**
   * 插入元素
   */
  insert(el: Node, parent: Element, anchor: Node | null = null): void {
    parent.insertBefore(el, anchor);
  },

  /**
   * 移除元素
   */
  remove(el: Node): void {
    const parent = el.parentNode;
    if (parent) {
      parent.removeChild(el);
    }
  },

  /**
   * 创建文本节点
   */
  createText(text: string): Text {
    return document.createTextNode(text);
  },

  /**
   * 设置文本节点内容
   */
  setText(node: Text, text: string): void {
    node.nodeValue = text;
  },

  /**
   * 创建注释节点
   */
  createComment(text: string): Comment {
    return document.createComment(text);
  },

  /**
   * 设置属性
   * 
   * @description
   * 处理各种类型的属性：
   * - class: 使用 className
   * - style: 对象或字符串
   * - 事件: on 开头的属性
   * - 其他: 使用 setAttribute
   */
  patchProp(
    el: Element,
    key: string,
    prevValue: any,
    nextValue: any
  ): void {
    if (key === 'class') {
      // class 属性
      patchClass(el, nextValue);
    } else if (key === 'style') {
      // style 属性
      patchStyle(el as HTMLElement, prevValue, nextValue);
    } else if (/^on[A-Z]/.test(key)) {
      // 事件监听器
      patchEvent(el, key, prevValue, nextValue);
    } else if (shouldSetAsProps(el, key)) {
      // DOM 属性
      patchDOMProp(el, key, nextValue);
    } else {
      // HTML 属性
      patchAttr(el, key, nextValue);
    }
  },

  /**
   * 获取父节点
   */
  parentNode(node: Node): Element | null {
    return node.parentNode as Element | null;
  },

  /**
   * 获取下一个兄弟节点
   */
  nextSibling(node: Node): Node | null {
    return node.nextSibling;
  },
};

// ==================== 属性处理函数 ====================

/**
 * 处理 class 属性
 */
function patchClass(el: Element, value: string | null): void {
  if (value == null) {
    el.removeAttribute('class');
  } else {
    // 使用 className 性能更好
    el.className = value;
  }
}

/**
 * 处理 style 属性
 */
function patchStyle(
  el: HTMLElement,
  prev: Record<string, any> | string | null,
  next: Record<string, any> | string | null
): void {
  const style = el.style;

  if (next == null) {
    // 移除所有样式
    el.removeAttribute('style');
  } else if (typeof next === 'string') {
    // 字符串样式
    style.cssText = next;
  } else {
    // 对象样式
    // 设置新样式
    for (const key in next) {
      setStyle(style, key, next[key]);
    }

    // 移除旧样式中不存在于新样式的属性
    if (prev && typeof prev !== 'string') {
      for (const key in prev) {
        if (!(key in next)) {
          setStyle(style, key, '');
        }
      }
    }
  }
}

/**
 * 设置单个样式属性
 */
function setStyle(
  style: CSSStyleDeclaration,
  name: string,
  value: string | string[]
): void {
  // 处理 CSS 变量
  if (name.startsWith('--')) {
    style.setProperty(name, value as string);
  } else {
    // 处理自动添加前缀（简化实现）
    const prefixed = autoPrefix(style, name);
    if (Array.isArray(value)) {
      // 多值回退
      for (const v of value) {
        style.setProperty(prefixed, v);
      }
    } else {
      (style as any)[prefixed] = value;
    }
  }
}

/**
 * 自动添加浏览器前缀（简化实现）
 */
function autoPrefix(style: CSSStyleDeclaration, rawName: string): string {
  // 简化实现，实际 Vue 中会检测是否需要前缀
  return rawName;
}

/**
 * 处理事件监听器
 * 
 * @description
 * 使用事件委托优化性能：
 * 1. 创建一个 invoker 函数
 * 2. 将实际的事件处理函数存储在 invoker.value 上
 * 3. 更新时只需要更新 invoker.value，不需要重新绑定事件
 */
function patchEvent(
  el: Element & { _vei?: Record<string, any> },
  key: string,
  prevValue: any,
  nextValue: any
): void {
  // _vei: vue event invokers
  const invokers = el._vei || (el._vei = {});
  const existingInvoker = invokers[key];

  if (nextValue && existingInvoker) {
    // 更新：只需要更新 invoker.value
    existingInvoker.value = nextValue;
  } else {
    // 解析事件名
    const eventName = key.slice(2).toLowerCase();

    if (nextValue) {
      // 添加：创建新的 invoker
      const invoker = (invokers[key] = createInvoker(nextValue));
      el.addEventListener(eventName, invoker);
    } else if (existingInvoker) {
      // 移除
      el.removeEventListener(eventName, existingInvoker);
      invokers[key] = undefined;
    }
  }
}

/**
 * 创建事件调用器
 */
function createInvoker(initialValue: any) {
  const invoker = (e: Event) => {
    // 处理数组形式的事件处理函数
    if (Array.isArray(invoker.value)) {
      invoker.value.forEach((fn: Function) => fn(e));
    } else {
      invoker.value(e);
    }
  };
  invoker.value = initialValue;
  return invoker;
}

/**
 * 判断是否应该作为 DOM 属性设置
 */
function shouldSetAsProps(el: Element, key: string): boolean {
  // 表单元素的特殊处理
  if (key === 'form') return false;

  // 检查属性是否存在于元素上
  return key in el;
}

/**
 * 设置 DOM 属性
 */
function patchDOMProp(el: Element, key: string, value: any): void {
  try {
    (el as any)[key] = value;
  } catch (e) {
    // 某些只读属性会抛出错误，忽略
  }
}

/**
 * 设置 HTML 属性
 */
function patchAttr(el: Element, key: string, value: any): void {
  if (value == null) {
    el.removeAttribute(key);
  } else {
    el.setAttribute(key, String(value));
  }
}

// ==================== 创建渲染器和应用 ====================

/**
 * DOM 渲染器实例
 */
const renderer = createRenderer(rendererOptions);

/**
 * 渲染函数
 */
export const render = renderer.render;

/**
 * 创建应用
 * 
 * @example
 * ```ts
 * import { createApp, ref } from 'mini-vue3'
 * 
 * const App = {
 *   setup() {
 *     const count = ref(0)
 *     return { count }
 *   },
 *   render(ctx) {
 *     return h('div', null, `Count: ${ctx.count}`)
 *   }
 * }
 * 
 * createApp(App).mount('#app')
 * ```
 */
export const createApp = renderer.createApp;

// 导出 runtime-core 的所有内容
export * from '../runtime-core';
