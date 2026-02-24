import type { VNode } from "./vnode";

/**
 * 极简渲染器：
 * - 初次渲染：把 vnode 挂载到 container
 * - 更新：目前通过重置 container.innerHTML 简化，后续可以扩展为 diff 算法
 */

export function createRenderer(options: {
  createElement: (type: string) => Element;
  setElementText: (el: Element, text: string) => void;
  insert: (el: Element, parent: Element) => void;
}) {
  const { createElement, setElementText, insert } = options;

  function render(vnode: VNode | null, container: Element) {
    if (vnode === null) {
      container.innerHTML = "";
    } else {
      // 为简化实现，每次渲染前清空，再挂载新的 vnode
      container.innerHTML = "";
      patch(null, vnode, container);
    }
  }

  function patch(_n1: VNode | null, n2: VNode, container: Element) {
    // 目前只考虑原生元素 + 文本 children 的场景
    const el = (n2.el = createElement(n2.type));

    if (typeof n2.children === "string") {
      setElementText(el, n2.children);
    } else if (Array.isArray(n2.children)) {
      n2.children.forEach((child) => {
        if (typeof child === "string") return;
        patch(null, child, el as Element);
      });
    }

    insert(el, container);
  }

  return {
    render,
  };
}

// 针对浏览器环境导出一个默认 renderer
export const renderer = createRenderer({
  createElement: (type) => document.createElement(type),
  setElementText: (el, text) => {
    el.textContent = text;
  },
  insert: (el, parent) => {
    parent.appendChild(el);
  },
});

/**
 * @file renderer.ts - 渲染器
 * @description
 * 渲染器负责将虚拟 DOM 渲染到真实平台上。
 * 
 * Vue3 的渲染器是可配置的，支持自定义平台操作：
 * - Web：操作 DOM
 * - 小程序：操作小程序组件
 * - Canvas：绑定 Canvas API
 * 
 * 核心功能：
 * 1. mount：首次渲染，创建真实 DOM
 * 2. patch：更新渲染，对比新旧 VNode 并更新
 * 3. unmount：卸载，移除 DOM 和清理副作用
 */

import {
  VNode,
  ShapeFlags,
  Fragment,
  Text,
  Comment,
  isSameVNodeType,
  normalizeClass,
} from './vnode';
import { effect } from '../reactivity';
import { queueJob } from './scheduler';
import { createComponentInstance, setupComponent } from './component';

// ==================== 类型定义 ====================

/**
 * 渲染器配置选项
 * 通过这些配置可以适配不同平台
 */
export interface RendererOptions {
  /** 创建元素 */
  createElement(type: string): Element;
  /** 设置元素文本内容 */
  setElementText(el: Element, text: string): void;
  /** 插入元素 */
  insert(el: Node, parent: Element, anchor?: Node | null): void;
  /** 移除元素 */
  remove(el: Node): void;
  /** 创建文本节点 */
  createText(text: string): Text;
  /** 设置文本节点内容 */
  setText(node: Text, text: string): void;
  /** 创建注释节点 */
  createComment(text: string): globalThis.Comment;
  /** 设置属性 */
  patchProp(
    el: Element,
    key: string,
    prevValue: any,
    nextValue: any
  ): void;
  /** 获取父节点 */
  parentNode(node: Node): Element | null;
  /** 获取下一个兄弟节点 */
  nextSibling(node: Node): Node | null;
}

/**
 * 渲染器接口
 */
export interface Renderer {
  render(vnode: VNode | null, container: Element): void;
  createApp(rootComponent: any): any;
}

// ==================== 创建渲染器 ====================

/**
 * 创建渲染器
 * 
 * @description
 * 这是一个工厂函数，接收平台相关的 API，返回渲染器。
 * 这种设计使得渲染器可以跨平台使用。
 * 
 * @param options - 平台相关的操作 API
 */
export function createRenderer(options: RendererOptions): Renderer {
  const {
    createElement,
    setElementText,
    insert,
    remove,
    createText,
    setText,
    createComment,
    patchProp,
    parentNode,
    nextSibling,
  } = options;

  // ==================== Patch 核心 ====================

  /**
   * patch - 核心 diff 入口
   * 
   * @description
   * patch 是渲染器的核心，负责：
   * 1. 首次渲染（n1 为 null）：mount
   * 2. 更新渲染：diff 并 patch
   * 3. 卸载（n2 为 null）：unmount
   * 
   * @param n1 - 旧 VNode
   * @param n2 - 新 VNode
   * @param container - 容器元素
   * @param anchor - 锚点（插入位置）
   */
  function patch(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null = null,
    parentComponent: any = null
  ): void {
    // 如果新旧节点类型不同，直接卸载旧节点
    if (n1 && !isSameVNodeType(n1, n2)) {
      unmount(n1);
      n1 = null;
    }

    const { type, shapeFlag } = n2;

    // 根据节点类型分发处理
    switch (type) {
      case Text:
        processText(n1, n2, container, anchor);
        break;
      case Comment:
        processComment(n1, n2, container, anchor);
        break;
      case Fragment:
        processFragment(n1, n2, container, anchor, parentComponent);
        break;
      default:
        if (shapeFlag & ShapeFlags.ELEMENT) {
          // 普通元素
          processElement(n1, n2, container, anchor, parentComponent);
        } else if (shapeFlag & ShapeFlags.COMPONENT) {
          // 组件
          processComponent(n1, n2, container, anchor, parentComponent);
        }
    }
  }

  // ==================== 文本节点处理 ====================

  /**
   * 处理文本节点
   */
  function processText(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null
  ): void {
    if (n1 == null) {
      // 首次挂载
      const textNode = createText(n2.children as string);
      n2.el = textNode as any;
      insert(textNode, container, anchor);
    } else {
      // 更新
      const el = (n2.el = n1.el) as unknown as globalThis.Text;
      if (n2.children !== n1.children) {
        setText(el, n2.children as string);
      }
    }
  }

  // ==================== 注释节点处理 ====================

  /**
   * 处理注释节点
   */
  function processComment(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null
  ): void {
    if (n1 == null) {
      const commentNode = createComment(n2.children as string || '');
      n2.el = commentNode as any;
      insert(commentNode, container, anchor);
    } else {
      // 注释节点不需要更新内容
      n2.el = n1.el;
    }
  }

  // ==================== Fragment 处理 ====================

  /**
   * 处理 Fragment 节点
   * 
   * @description
   * Fragment 允许组件返回多个根节点
   * 实现方式：只处理其 children，不创建真实 DOM 元素
   */
  function processFragment(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    if (n1 == null) {
      // 首次挂载：挂载所有子节点
      mountChildren(
        n2.children as VNode[],
        container,
        anchor,
        parentComponent
      );
    } else {
      // 更新：patch 子节点
      patchChildren(n1, n2, container, anchor, parentComponent);
    }
  }

  // ==================== 元素处理 ====================

  /**
   * 处理元素节点
   */
  function processElement(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    if (n1 == null) {
      // 首次挂载
      mountElement(n2, container, anchor, parentComponent);
    } else {
      // 更新
      patchElement(n1, n2, parentComponent);
    }
  }

  /**
   * 挂载元素
   * 
   * @description
   * 首次渲染元素的流程：
   * 1. 创建 DOM 元素
   * 2. 设置属性
   * 3. 处理子节点
   * 4. 插入到容器
   */
  function mountElement(
    vnode: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    const { type, props, children, shapeFlag } = vnode;

    // 1. 创建 DOM 元素
    const el = (vnode.el = createElement(type as string));

    // 2. 设置属性
    if (props) {
      for (const key in props) {
        if (key !== 'key' && key !== 'ref') {
          patchProp(el, key, null, props[key]);
        }
      }
    }

    // 3. 处理子节点
    if (shapeFlag & ShapeFlags.TEXT_CHILDREN) {
      // 文本子节点
      setElementText(el, children as string);
    } else if (shapeFlag & ShapeFlags.ARRAY_CHILDREN) {
      // 数组子节点
      mountChildren(children as VNode[], el, null, parentComponent);
    }

    // 4. 插入到容器
    insert(el, container, anchor);
  }

  /**
   * 更新元素
   * 
   * @description
   * 更新元素的流程：
   * 1. 复用 DOM 元素
   * 2. 更新属性
   * 3. 更新子节点
   */
  function patchElement(
    n1: VNode,
    n2: VNode,
    parentComponent: any
  ): void {
    // 复用 DOM 元素
    const el = (n2.el = n1.el) as Element;

    // 更新属性
    const oldProps = n1.props || {};
    const newProps = n2.props || {};
    patchProps(el, oldProps, newProps);

    // 更新子节点
    patchChildren(n1, n2, el, null, parentComponent);
  }

  /**
   * 更新属性
   */
  function patchProps(
    el: Element,
    oldProps: Record<string, any>,
    newProps: Record<string, any>
  ): void {
    if (oldProps === newProps) return;

    // 设置新属性
    for (const key in newProps) {
      if (key === 'key' || key === 'ref') continue;
      const prev = oldProps[key];
      const next = newProps[key];
      if (prev !== next) {
        patchProp(el, key, prev, next);
      }
    }

    // 移除旧属性
    for (const key in oldProps) {
      if (key === 'key' || key === 'ref') continue;
      if (!(key in newProps)) {
        patchProp(el, key, oldProps[key], null);
      }
    }
  }

  // ==================== 子节点处理 ====================

  /**
   * 挂载子节点数组
   */
  function mountChildren(
    children: VNode[],
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      patch(null, child, container, anchor, parentComponent);
    }
  }

  /**
   * 更新子节点
   * 
   * @description
   * 子节点的更新是最复杂的部分，需要处理多种情况：
   * 1. 新旧都是文本
   * 2. 新是数组，旧是文本
   * 3. 新是文本，旧是数组
   * 4. 新旧都是数组（需要 diff 算法）
   */
  function patchChildren(
    n1: VNode,
    n2: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    const c1 = n1.children;
    const c2 = n2.children;
    const prevShapeFlag = n1.shapeFlag;
    const shapeFlag = n2.shapeFlag;

    // 新子节点是文本
    if (shapeFlag & ShapeFlags.TEXT_CHILDREN) {
      // 旧子节点是数组，需要先卸载
      if (prevShapeFlag & ShapeFlags.ARRAY_CHILDREN) {
        unmountChildren(c1 as VNode[]);
      }
      // 设置新文本
      if (c1 !== c2) {
        setElementText(container, c2 as string);
      }
    } else {
      // 新子节点是数组或空
      if (prevShapeFlag & ShapeFlags.ARRAY_CHILDREN) {
        // 旧子节点也是数组
        if (shapeFlag & ShapeFlags.ARRAY_CHILDREN) {
          // 双端 diff 算法
          patchKeyedChildren(
            c1 as VNode[],
            c2 as VNode[],
            container,
            anchor,
            parentComponent
          );
        } else {
          // 新子节点为空，卸载旧子节点
          unmountChildren(c1 as VNode[]);
        }
      } else {
        // 旧子节点是文本或空
        if (prevShapeFlag & ShapeFlags.TEXT_CHILDREN) {
          // 清空文本
          setElementText(container, '');
        }
        // 挂载新的数组子节点
        if (shapeFlag & ShapeFlags.ARRAY_CHILDREN) {
          mountChildren(c2 as VNode[], container, anchor, parentComponent);
        }
      }
    }
  }

  /**
   * 双端 diff 算法
   * 
   * @description
   * Vue3 使用快速 diff 算法，核心思路：
   * 1. 预处理：从头部和尾部同时开始比较相同的节点
   * 2. 处理中间乱序部分：使用最长递增子序列优化
   * 
   * 为什么用双端？
   * - 实际场景中，很多更新只是在头部或尾部增删
   * - 双端比较可以快速处理这些情况，避免不必要的移动
   */
  function patchKeyedChildren(
    c1: VNode[],
    c2: VNode[],
    container: Element,
    parentAnchor: Node | null,
    parentComponent: any
  ): void {
    let i = 0;
    const l2 = c2.length;
    let e1 = c1.length - 1;
    let e2 = l2 - 1;

    // ===== 第一步：从头部开始同步 =====
    // (a b) c
    // (a b) d e
    while (i <= e1 && i <= e2) {
      const n1 = c1[i];
      const n2 = c2[i];
      if (isSameVNodeType(n1, n2)) {
        // 相同类型，继续 patch
        patch(n1, n2, container, null, parentComponent);
      } else {
        break;
      }
      i++;
    }

    // ===== 第二步：从尾部开始同步 =====
    // a (b c)
    // d e (b c)
    while (i <= e1 && i <= e2) {
      const n1 = c1[e1];
      const n2 = c2[e2];
      if (isSameVNodeType(n1, n2)) {
        patch(n1, n2, container, null, parentComponent);
      } else {
        break;
      }
      e1--;
      e2--;
    }

    // ===== 第三步：处理新增节点 =====
    // (a b)
    // (a b) c d
    // i = 2, e1 = 1, e2 = 3
    if (i > e1) {
      if (i <= e2) {
        const nextPos = e2 + 1;
        const anchor = nextPos < l2 ? c2[nextPos].el : parentAnchor;
        while (i <= e2) {
          patch(null, c2[i], container, anchor as Node, parentComponent);
          i++;
        }
      }
    }
    // ===== 第四步：处理删除节点 =====
    // (a b) c d
    // (a b)
    // i = 2, e1 = 3, e2 = 1
    else if (i > e2) {
      while (i <= e1) {
        unmount(c1[i]);
        i++;
      }
    }
    // ===== 第五步：处理乱序部分 =====
    // [i ... e1 + 1]: a b [c d e] f g
    // [i ... e2 + 1]: a b [e d c h] f g
    // i = 2, e1 = 4, e2 = 5
    else {
      const s1 = i;
      const s2 = i;

      // 5.1 建立新节点的 key -> index 映射
      const keyToNewIndexMap = new Map<string | number, number>();
      for (i = s2; i <= e2; i++) {
        const nextChild = c2[i];
        if (nextChild.key != null) {
          keyToNewIndexMap.set(nextChild.key, i);
        }
      }

      // 5.2 遍历旧节点，尝试复用或移除
      let j;
      let patched = 0;
      const toBePatched = e2 - s2 + 1;
      let moved = false;
      let maxNewIndexSoFar = 0;
      
      // 记录新节点在旧节点中的索引
      const newIndexToOldIndexMap = new Array(toBePatched).fill(0);

      for (i = s1; i <= e1; i++) {
        const prevChild = c1[i];
        
        // 如果已经 patch 的数量 >= 需要 patch 的数量
        // 说明剩余的旧节点都需要删除
        if (patched >= toBePatched) {
          unmount(prevChild);
          continue;
        }

        let newIndex: number | undefined;
        if (prevChild.key != null) {
          // 有 key，通过 key 查找
          newIndex = keyToNewIndexMap.get(prevChild.key);
        } else {
          // 没有 key，遍历查找
          for (j = s2; j <= e2; j++) {
            if (
              newIndexToOldIndexMap[j - s2] === 0 &&
              isSameVNodeType(prevChild, c2[j])
            ) {
              newIndex = j;
              break;
            }
          }
        }

        if (newIndex === undefined) {
          // 没找到，删除
          unmount(prevChild);
        } else {
          // 找到了，记录索引关系（+1 是因为 0 表示新增）
          newIndexToOldIndexMap[newIndex - s2] = i + 1;
          
          // 判断是否需要移动
          if (newIndex >= maxNewIndexSoFar) {
            maxNewIndexSoFar = newIndex;
          } else {
            moved = true;
          }
          
          patch(prevChild, c2[newIndex], container, null, parentComponent);
          patched++;
        }
      }

      // 5.3 移动和挂载
      // 使用最长递增子序列优化移动次数
      const increasingNewIndexSequence = moved
        ? getSequence(newIndexToOldIndexMap)
        : [];
      j = increasingNewIndexSequence.length - 1;

      // 从后往前遍历，确保锚点是已处理的节点
      for (i = toBePatched - 1; i >= 0; i--) {
        const nextIndex = s2 + i;
        const nextChild = c2[nextIndex];
        const anchor =
          nextIndex + 1 < l2 ? c2[nextIndex + 1].el : parentAnchor;

        if (newIndexToOldIndexMap[i] === 0) {
          // 新节点，挂载
          patch(null, nextChild, container, anchor as Node, parentComponent);
        } else if (moved) {
          // 需要移动
          if (j < 0 || i !== increasingNewIndexSequence[j]) {
            // 不在最长递增子序列中，需要移动
            insert(nextChild.el!, container, anchor);
          } else {
            // 在最长递增子序列中，不需要移动
            j--;
          }
        }
      }
    }
  }

  /**
   * 获取最长递增子序列的索引
   * 
   * @description
   * 这是 diff 算法的优化关键。
   * 最长递增子序列中的节点不需要移动，
   * 只移动不在序列中的节点，最小化 DOM 操作。
   */
  function getSequence(arr: number[]): number[] {
    const p = arr.slice();
    const result = [0];
    let i, j, u, v, c;
    const len = arr.length;
    
    for (i = 0; i < len; i++) {
      const arrI = arr[i];
      if (arrI !== 0) {
        j = result[result.length - 1];
        if (arr[j] < arrI) {
          p[i] = j;
          result.push(i);
          continue;
        }
        u = 0;
        v = result.length - 1;
        while (u < v) {
          c = (u + v) >> 1;
          if (arr[result[c]] < arrI) {
            u = c + 1;
          } else {
            v = c;
          }
        }
        if (arrI < arr[result[u]]) {
          if (u > 0) {
            p[i] = result[u - 1];
          }
          result[u] = i;
        }
      }
    }
    u = result.length;
    v = result[u - 1];
    while (u-- > 0) {
      result[u] = v;
      v = p[v];
    }
    return result;
  }

  // ==================== 组件处理 ====================

  /**
   * 处理组件节点
   */
  function processComponent(
    n1: VNode | null,
    n2: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    if (n1 == null) {
      // 首次挂载
      mountComponent(n2, container, anchor, parentComponent);
    } else {
      // 更新
      updateComponent(n1, n2);
    }
  }

  /**
   * 挂载组件
   */
  function mountComponent(
    vnode: VNode,
    container: Element,
    anchor: Node | null,
    parentComponent: any
  ): void {
    // 1. 创建组件实例
    const instance = (vnode.component = createComponentInstance(
      vnode,
      parentComponent
    ));

    // 2. 设置组件（处理 props、slots、setup 等）
    setupComponent(instance);

    // 3. 设置渲染 effect
    setupRenderEffect(instance, vnode, container, anchor);
  }

  /**
   * 设置组件的渲染 effect
   * 
   * @description
   * 组件的渲染是响应式的：
   * 1. 首次渲染：执行 render 获取 VNode 树，然后 patch
   * 2. 数据变化时：effect 自动重新执行，diff 并更新
   */
  function setupRenderEffect(
    instance: any,
    vnode: VNode,
    container: Element,
    anchor: Node | null
  ): void {
    // 创建响应式 effect
    instance.update = effect(
      () => {
        if (!instance.isMounted) {
          // ===== 首次挂载 =====
          const subTree = (instance.subTree = instance.render.call(
            instance.proxy,
            instance.proxy
          ));
          
          // patch 子树
          patch(null, subTree, container, anchor, instance);
          
          // 保存根元素引用
          vnode.el = subTree.el;
          
          instance.isMounted = true;
        } else {
          // ===== 更新 =====
          const prevTree = instance.subTree;
          const nextTree = (instance.subTree = instance.render.call(
            instance.proxy,
            instance.proxy
          ));
          
          // patch 新旧子树
          patch(prevTree, nextTree, container, anchor, instance);
          
          vnode.el = nextTree.el;
        }
      },
      {
        // 使用调度器，将更新放入队列
        // 实现异步批量更新
        scheduler: () => {
          queueJob(instance.update);
        },
      }
    );
  }

  /**
   * 更新组件
   */
  function updateComponent(n1: VNode, n2: VNode): void {
    const instance = (n2.component = n1.component);
    // 判断是否需要更新
    if (shouldUpdateComponent(n1, n2)) {
      instance.next = n2;
      instance.update();
    } else {
      n2.el = n1.el;
      instance.vnode = n2;
    }
  }

  /**
   * 判断组件是否需要更新
   */
  function shouldUpdateComponent(n1: VNode, n2: VNode): boolean {
    const { props: prevProps } = n1;
    const { props: nextProps } = n2;

    if (prevProps === nextProps) return false;
    if (!prevProps) return !!nextProps;
    if (!nextProps) return true;

    return hasPropsChanged(prevProps, nextProps);
  }

  /**
   * 判断 props 是否变化
   */
  function hasPropsChanged(
    prevProps: Record<string, any>,
    nextProps: Record<string, any>
  ): boolean {
    const nextKeys = Object.keys(nextProps);
    if (nextKeys.length !== Object.keys(prevProps).length) {
      return true;
    }
    for (const key of nextKeys) {
      if (nextProps[key] !== prevProps[key]) {
        return true;
      }
    }
    return false;
  }

  // ==================== 卸载 ====================

  /**
   * 卸载 VNode
   */
  function unmount(vnode: VNode): void {
    const { type, children, shapeFlag, el, component } = vnode;

    if (type === Fragment) {
      // Fragment：卸载所有子节点
      unmountChildren(children as VNode[]);
      return;
    }

    if (shapeFlag & ShapeFlags.COMPONENT) {
      // 组件：卸载组件
      unmountComponent(component);
      return;
    }

    // 元素：移除 DOM
    if (el) {
      remove(el);
    }
  }

  /**
   * 卸载子节点数组
   */
  function unmountChildren(children: VNode[]): void {
    for (const child of children) {
      unmount(child);
    }
  }

  /**
   * 卸载组件
   */
  function unmountComponent(instance: any): void {
    // 停止组件的 effect
    if (instance.update) {
      instance.update.stop?.();
    }
    // 卸载子树
    if (instance.subTree) {
      unmount(instance.subTree);
    }
    // 调用 unmounted 生命周期
    instance.isUnmounted = true;
  }

  // ==================== 渲染入口 ====================

  /**
   * 渲染函数
   * 
   * @description
   * 渲染器的主入口，用于将 VNode 渲染到容器中
   */
  function render(vnode: VNode | null, container: Element & { _vnode?: VNode }): void {
    if (vnode == null) {
      // vnode 为 null，卸载
      if (container._vnode) {
        unmount(container._vnode);
      }
    } else {
      // patch
      patch(container._vnode || null, vnode, container);
    }
    // 保存当前 vnode，作为下次更新的旧 vnode
    container._vnode = vnode || undefined;
  }

  /**
   * 创建应用实例
   */
  function createApp(rootComponent: any) {
    return {
      mount(container: Element | string) {
        if (typeof container === 'string') {
          container = document.querySelector(container) as Element;
        }
        if (!container) {
          console.error('Container not found');
          return;
        }
        // 清空容器
        container.innerHTML = '';
        // 创建根组件的 VNode
        const vnode = createVNode(rootComponent);
        // 渲染
        render(vnode, container);
        return this;
      },
    };
  }

  return {
    render,
    createApp,
  };
}

// 需要从 vnode 导入
function createVNode(type: any, props: any = null, children: any = null) {
  const { createVNode: _createVNode } = require('./vnode');
  return _createVNode(type, props, children);
}
