/**
 * @file componentSlots.ts - 组件插槽
 * @description
 * 实现 Vue3 的插槽系统，包括：
 * - 默认插槽
 * - 具名插槽
 * - 作用域插槽
 * 
 * 插槽的本质是一个函数，调用时返回 VNode。
 * 作用域插槽可以接收参数，实现数据从子组件传递到父组件。
 * 
 * @example
 * ```ts
 * // 父组件使用插槽
 * h(Child, null, {
 *   default: () => h('span', null, 'Default content'),
 *   header: (props) => h('div', null, `Header: ${props.title}`)
 * })
 * 
 * // 子组件渲染插槽
 * h('div', null, [
 *   slots.header({ title: 'Hello' }),
 *   slots.default()
 * ])
 * ```
 */

import { ComponentInstance } from './component';
import { VNode, VNodeChildren, ShapeFlags } from './vnode';
import { isArray, isFunction } from '../shared/utils';

// ==================== 类型定义 ====================

/**
 * 插槽函数类型
 */
export type Slot = (...args: any[]) => VNode[];

/**
 * 插槽对象类型
 */
export type Slots = Record<string, Slot>;

/**
 * 原始插槽类型（编译前）
 */
export type RawSlots = Record<string, unknown>;

// ==================== 插槽初始化 ====================

/**
 * 初始化组件插槽
 * 
 * @description
 * 根据 children 的类型初始化插槽：
 * - 函数：作为默认插槽
 * - 对象：包含多个具名插槽
 * - 其他：无插槽
 * 
 * @param instance - 组件实例
 * @param children - VNode 的 children
 */
export function initSlots(
  instance: ComponentInstance,
  children: VNodeChildren
): void {
  const slots: Slots = {};

  if (instance.vnode.shapeFlag & ShapeFlags.SLOTS_CHILDREN) {
    // children 是插槽对象或函数
    if (isFunction(children)) {
      // 函数作为默认插槽
      slots.default = normalizeSlotValue(children);
    } else if (typeof children === 'object' && children !== null) {
      // 对象形式的插槽
      normalizeObjectSlots(children as RawSlots, slots);
    }
  } else if (children) {
    // 其他类型的 children，作为默认插槽的内容
    slots.default = () => normalizeSlotValue(children);
  }

  instance.slots = slots;
}

/**
 * 规范化对象形式的插槽
 */
function normalizeObjectSlots(rawSlots: RawSlots, slots: Slots): void {
  for (const key in rawSlots) {
    const value = rawSlots[key];
    if (isFunction(value)) {
      // 插槽函数
      slots[key] = (props: any) => normalizeSlotValue(value(props));
    } else {
      // 静态内容
      slots[key] = () => normalizeSlotValue(value);
    }
  }
}

/**
 * 规范化插槽值为 VNode 数组
 */
function normalizeSlotValue(value: any): VNode[] {
  if (isArray(value)) {
    return value;
  }
  if (value == null) {
    return [];
  }
  return [value];
}

// ==================== 插槽更新 ====================

/**
 * 更新组件插槽
 */
export function updateSlots(
  instance: ComponentInstance,
  children: VNodeChildren
): void {
  const { slots } = instance;

  if (instance.vnode.shapeFlag & ShapeFlags.SLOTS_CHILDREN) {
    if (isFunction(children)) {
      slots.default = normalizeSlotValue(children);
    } else if (typeof children === 'object' && children !== null) {
      // 更新现有插槽
      for (const key in children as RawSlots) {
        const value = (children as RawSlots)[key];
        if (isFunction(value)) {
          slots[key] = (props: any) => normalizeSlotValue(value(props));
        } else {
          slots[key] = () => normalizeSlotValue(value);
        }
      }
      // 删除不存在的插槽
      for (const key in slots) {
        if (!(key in (children as RawSlots))) {
          delete slots[key];
        }
      }
    }
  }
}

// ==================== 插槽渲染辅助函数 ====================

/**
 * 渲染插槽
 * 
 * @description
 * 这是在组件 render 函数中使用的辅助函数
 * 
 * @example
 * ```ts
 * // 在 render 函数中
 * render() {
 *   return h('div', null, [
 *     // 渲染具名插槽
 *     renderSlot(this.$slots, 'header', { title: 'Hello' }),
 *     // 渲染默认插槽
 *     renderSlot(this.$slots, 'default'),
 *   ])
 * }
 * ```
 */
export function renderSlot(
  slots: Slots,
  name: string,
  props?: Record<string, any>,
  fallback?: () => VNode[]
): VNode[] {
  const slot = slots[name];

  if (slot) {
    // 调用插槽函数，传入 props（作用域插槽）
    return slot(props);
  }

  // 如果插槽不存在，使用 fallback
  if (fallback) {
    return fallback();
  }

  return [];
}

/**
 * 检查是否有指定名称的插槽
 */
export function hasSlot(slots: Slots, name: string): boolean {
  return name in slots;
}

/**
 * 获取插槽的所有名称
 */
export function getSlotNames(slots: Slots): string[] {
  return Object.keys(slots);
}

// ==================== 动态插槽 ====================

/**
 * 创建动态插槽
 * 
 * @description
 * 支持动态插槽名称
 * 
 * @example
 * ```ts
 * // 动态插槽名
 * const slotName = ref('header')
 * h(Child, null, {
 *   [slotName.value]: () => h('div', null, 'Dynamic slot')
 * })
 * ```
 */
export function createSlots(
  slots: RawSlots,
  dynamicSlots: Array<{ name: string; fn: Slot }> | null
): Slots {
  const result: Slots = {};

  // 处理静态插槽
  normalizeObjectSlots(slots, result);

  // 处理动态插槽
  if (dynamicSlots) {
    for (const { name, fn } of dynamicSlots) {
      result[name] = fn;
    }
  }

  return result;
}
