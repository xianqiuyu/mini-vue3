import { EffectFn, ReactiveEffect } from "./effect";

/**
 * 计算属性的极简实现
 * - lazy：只有在首次访问 .value 时才执行 getter
 * - 缓存：在依赖未变化前重复访问不会重新计算
 *
 * 为简化实现，这里没有实现依赖追踪/脏标记联动，
 * 真实 Vue3 中会在依赖 trigger 时把 computed 标记为 dirty。
 */
export function computed<T>(getter: EffectFn): { readonly value: T } {
  let value: T;
  let dirty = true;

  const runner = new ReactiveEffect(() => {
    value = getter() as T;
  });

  return {
    get value() {
      if (dirty) {
        runner.run();
        dirty = false;
      }
      return value!;
    },
  };
}

/**
 * @file computed.ts - 计算属性
 * @description
 * computed 是基于响应式依赖进行缓存的计算属性。
 * 
 * 核心特性：
 * 1. 惰性求值：只有在访问时才计算
 * 2. 缓存：依赖不变时，返回缓存的值
 * 3. 响应式：依赖变化时，会重新计算
 * 
 * 实现原理：
 * 1. 使用 effect 包装 getter，实现依赖收集
 * 2. 使用 dirty 标志实现缓存
 * 3. 使用 scheduler 延迟重新计算到下次访问
 */

import { effect, ReactiveEffect } from './effect';
import { Ref, trackRefValue, triggerRefValue } from './ref';

// ==================== 类型定义 ====================

/**
 * 计算属性的 getter 函数类型
 */
export type ComputedGetter<T> = () => T;

/**
 * 计算属性的 setter 函数类型
 */
export type ComputedSetter<T> = (value: T) => void;

/**
 * 计算属性配置选项
 */
export interface ComputedOptions<T> {
  get: ComputedGetter<T>;
  set: ComputedSetter<T>;
}

/**
 * 计算属性引用类型
 */
export interface ComputedRef<T = any> extends Ref<T> {
  readonly value: T;
}

/**
 * 可写的计算属性引用类型
 */
export interface WritableComputedRef<T> extends Ref<T> {
  value: T;
}

// ==================== Computed 实现 ====================

/**
 * ComputedRefImpl - computed 的内部实现
 * 
 * @description
 * computed 的核心实现类，结合了 effect 和 ref 的特性
 * 
 * 工作原理：
 * 1. 创建时，用 effect 包装 getter，但设置 lazy: true（不立即执行）
 * 2. 首次访问 .value 时，执行 getter 并缓存结果
 * 3. 依赖变化时，不立即重新计算，只标记 dirty = true
 * 4. 下次访问 .value 时，检查 dirty，如果为 true 则重新计算
 */
class ComputedRefImpl<T> {
  /** 缓存的计算结果 */
  private _value!: T;
  
  /** 脏标记：是否需要重新计算 */
  private _dirty = true;
  
  /** 内部的 effect */
  private readonly _effect: ReactiveEffect<T>;
  
  /** 标识这是一个 ref */
  public readonly __v_isRef = true;

  constructor(
    getter: ComputedGetter<T>,
    private readonly _setter?: ComputedSetter<T>
  ) {
    /**
     * 创建一个 lazy effect
     * 
     * 关键点：
     * 1. lazy: true - 不立即执行，等到第一次访问 .value
     * 2. scheduler - 当依赖变化时，不直接执行 getter，而是：
     *    a. 标记 dirty = true
     *    b. 触发依赖于这个 computed 的 effect
     */
    this._effect = effect(getter, {
      lazy: true,
      scheduler: () => {
        // 如果当前不是脏的，标记为脏
        if (!this._dirty) {
          this._dirty = true;
          // 触发依赖于这个 computed 的更新
          // 比如：computed 被用在另一个 effect 中
          triggerRefValue(this as any);
        }
      },
    });
  }

  /**
   * 获取计算属性的值
   * 
   * @description
   * 1. 如果 dirty 为 true，重新执行 getter 计算值
   * 2. 收集依赖（如果这个 computed 被用在另一个 effect 中）
   * 3. 返回缓存的值
   */
  get value(): T {
    // 如果是脏的，需要重新计算
    if (this._dirty) {
      // 执行 effect（即 getter），获取新值
      this._value = this._effect();
      // 标记为干净（已计算）
      this._dirty = false;
    }
    
    // 收集依赖
    // 当 computed 被用在另一个 effect 中时，需要建立依赖关系
    trackRefValue(this as any);
    
    return this._value;
  }

  /**
   * 设置计算属性的值（可选）
   */
  set value(newValue: T) {
    if (this._setter) {
      this._setter(newValue);
    } else {
      console.warn('Write operation failed: computed value is readonly');
    }
  }
}

// 需要从 ref.ts 导出这两个函数供 computed 使用
// 这里重新实现简化版本
function trackRefValue(ref: any): void {
  // 简化实现：直接调用 effect.ts 中的 track
  const { track } = require('./effect');
  track(ref, 'value');
}

function triggerRefValue(ref: any): void {
  // 简化实现：直接调用 effect.ts 中的 trigger
  const { trigger } = require('./effect');
  trigger(ref, 'value');
}

// ==================== 公共 API ====================

/**
 * 创建一个计算属性
 * 
 * @description
 * computed 接收一个 getter 函数，返回一个只读的响应式 ref。
 * 也可以接收一个包含 get 和 set 的对象，返回一个可写的 ref。
 * 
 * @example
 * ```ts
 * // 只读计算属性
 * const count = ref(1)
 * const doubleCount = computed(() => count.value * 2)
 * console.log(doubleCount.value) // 2
 * 
 * // 可写计算属性
 * const fullName = computed({
 *   get: () => `${firstName.value} ${lastName.value}`,
 *   set: (value) => {
 *     const [first, last] = value.split(' ')
 *     firstName.value = first
 *     lastName.value = last
 *   }
 * })
 * ```
 * 
 * 缓存示例：
 * ```ts
 * const count = ref(1)
 * const double = computed(() => {
 *   console.log('计算中...')
 *   return count.value * 2
 * })
 * 
 * // 第一次访问，执行 getter
 * console.log(double.value) // 打印 "计算中..." 和 2
 * 
 * // 第二次访问，返回缓存值
 * console.log(double.value) // 只打印 2（不重新计算）
 * 
 * // 修改依赖
 * count.value = 2
 * 
 * // 依赖变化后访问，重新计算
 * console.log(double.value) // 打印 "计算中..." 和 4
 * ```
 */
export function computed<T>(getter: ComputedGetter<T>): ComputedRef<T>;
export function computed<T>(
  options: ComputedOptions<T>
): WritableComputedRef<T>;
export function computed<T>(
  getterOrOptions: ComputedGetter<T> | ComputedOptions<T>
): ComputedRef<T> | WritableComputedRef<T> {
  let getter: ComputedGetter<T>;
  let setter: ComputedSetter<T> | undefined;

  // 判断参数是 getter 函数还是配置对象
  if (typeof getterOrOptions === 'function') {
    getter = getterOrOptions;
  } else {
    getter = getterOrOptions.get;
    setter = getterOrOptions.set;
  }

  return new ComputedRefImpl(getter, setter) as any;
}
