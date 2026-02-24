/**
 * @file reactivity/index.ts - 响应式系统导出
 * @description
 * Vue3 响应式系统的统一导出入口
 * 
 * 主要模块：
 * 1. effect - 副作用函数与依赖收集
 * 2. reactive - 响应式对象（Proxy）
 * 3. ref - 响应式引用（基本类型）
 * 4. computed - 计算属性
 */

// ==================== Effect 相关 ====================
export {
  effect,
  stop,
  track,
  trigger,
  type EffectOptions,
  type ReactiveEffect,
} from './effect';

// ==================== Reactive 相关 ====================
export {
  reactive,
  shallowReactive,
  readonly,
  isReactive,
  isReadonly,
  isProxy,
  toRaw,
  ReactiveFlags,
  type DeepReactive,
} from './reactive';

// ==================== Ref 相关 ====================
export {
  ref,
  shallowRef,
  isRef,
  unref,
  toRef,
  toRefs,
  proxyRefs,
  type Ref,
  type UnwrapRef,
} from './ref';

// ==================== Computed 相关 ====================
export {
  computed,
  type ComputedRef,
  type WritableComputedRef,
  type ComputedGetter,
  type ComputedSetter,
} from './computed';
