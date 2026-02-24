// 对外暴露的公共 API，尽量对齐 Vue3 的命名风格，方便对比学习

export * from "./reactivity/reactive";
export * from "./reactivity/effect";
export * from "./reactivity/computed";

export * from "./runtime-core/vnode";
export * from "./runtime-core/renderer";

/**
 * @file index.ts - Mini Vue3 主入口
 * @description
 * 从零实现的 Vue3 核心源码
 * 
 * 包含模块：
 * 1. reactivity - 响应式系统（Proxy + Reflect）
 * 2. runtime-core - 运行时核心（VNode + Renderer）
 * 3. runtime-dom - DOM 运行时
 * 4. compiler - 编译器（Template -> Render Function）
 * 
 * @author
 * @version 1.0.0
 */

// ==================== 响应式系统 ====================
export {
  // effect
  effect,
  stop,
  
  // reactive
  reactive,
  shallowReactive,
  readonly,
  isReactive,
  isReadonly,
  isProxy,
  toRaw,
  
  // ref
  ref,
  shallowRef,
  isRef,
  unref,
  toRef,
  toRefs,
  proxyRefs,
  
  // computed
  computed,
  
  // types
  type Ref,
  type ComputedRef,
  type WritableComputedRef,
  type ReactiveEffect,
} from './reactivity';

// ==================== 运行时核心 ====================
export {
  // vnode
  h,
  createVNode,
  createTextVNode,
  createCommentVNode,
  cloneVNode,
  isVNode,
  Fragment,
  Text,
  Comment,
  
  // 生命周期
  onBeforeMount,
  onMounted,
  onBeforeUpdate,
  onUpdated,
  onBeforeUnmount,
  onUnmounted,
  
  // 组件
  getCurrentInstance,
  
  // 调度器
  nextTick,
  
  // 类型
  type VNode,
  type Component,
} from './runtime-core';

// ==================== DOM 运行时 ====================
export {
  createApp,
  render,
} from './runtime-dom';

// ==================== 编译器 ====================
export {
  compile,
  parse,
  generate,
} from './compiler';

// ==================== 版本信息 ====================
export const version = '1.0.0';
