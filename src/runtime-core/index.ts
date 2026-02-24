/**
 * @file runtime-core/index.ts - 运行时核心导出
 * @description
 * Vue3 运行时核心的统一导出入口
 * 
 * 主要模块：
 * 1. vnode - 虚拟 DOM
 * 2. renderer - 渲染器
 * 3. component - 组件系统
 * 4. scheduler - 调度器
 */

// ==================== VNode 相关 ====================
export {
  h,
  createVNode,
  createTextVNode,
  createCommentVNode,
  cloneVNode,
  isVNode,
  isSameVNodeType,
  normalizeClass,
  normalizeStyle,
  Fragment,
  Text,
  Comment,
  Static,
  ShapeFlags,
  type VNode,
  type VNodeProps,
  type VNodeChildren,
  type Component,
} from './vnode';

// ==================== 渲染器相关 ====================
export {
  createRenderer,
  type RendererOptions,
  type Renderer,
} from './renderer';

// ==================== 组件相关 ====================
export {
  createComponentInstance,
  setupComponent,
  getCurrentInstance,
  setCurrentInstance,
  onBeforeMount,
  onMounted,
  onBeforeUpdate,
  onUpdated,
  onBeforeUnmount,
  onUnmounted,
  type ComponentInstance,
} from './component';

// ==================== 调度器相关 ====================
export {
  queueJob,
  queuePreFlushCb,
  queuePostFlushCb,
  nextTick,
  flushAll,
  hasPendingJobs,
} from './scheduler';

// ==================== Props 相关 ====================
export { initProps, updateProps } from './componentProps';

// ==================== Emits 相关 ====================
export { emit, isEmitListener } from './componentEmits';

// ==================== Slots 相关 ====================
export {
  initSlots,
  updateSlots,
  renderSlot,
  hasSlot,
  createSlots,
  type Slot,
  type Slots,
} from './componentSlots';
