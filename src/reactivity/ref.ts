/**
 * @file ref.ts - 响应式引用
 * @description
 * ref 用于创建一个响应式的引用值，主要用于：
 * 1. 基本类型值的响应式（string、number、boolean 等）
 * 2. 需要替换整个对象引用的场景
 * 
 * 为什么需要 ref？
 * - Proxy 只能代理对象，无法代理基本类型值
 * - ref 通过包装一个对象 { value: xxx } 来实现基本类型的响应式
 * 
 * ref vs reactive：
 * - ref: 用于基本类型或需要替换整个值的场景
 * - reactive: 用于对象类型，通过属性访问
 */

import { track, trigger } from './effect';
import { reactive, isReactive, toRaw } from './reactive';

// ==================== 类型定义 ====================

/**
 * Ref 接口
 */
export interface Ref<T = any> {
  value: T;
  /** 标识这是一个 ref */
  __v_isRef: true;
}

/**
 * 解包 Ref 类型
 * 如果 T 是 Ref<U>，返回 U；否则返回 T
 */
export type UnwrapRef<T> = T extends Ref<infer V> ? V : T;

// ==================== Ref 实现 ====================

/**
 * RefImpl 类 - ref 的内部实现
 * 
 * @description
 * ref 的核心实现类，通过 getter/setter 拦截 value 的访问和修改
 * 
 * 原理：
 * 1. 使用 class 的 getter/setter 来拦截 value 属性
 * 2. getter 中调用 track 收集依赖
 * 3. setter 中调用 trigger 触发更新
 */
class RefImpl<T> {
  /** 存储实际的值 */
  private _value: T;
  /** 存储原始值（用于对象类型的比较） */
  private _rawValue: T;
  /** 标识这是一个 ref */
  public readonly __v_isRef = true;

  /**
   * 创建 ref 实例
   * 
   * @param value - 初始值
   * @param isShallow - 是否是浅层 ref
   */
  constructor(value: T, private readonly isShallow: boolean = false) {
    // 保存原始值
    this._rawValue = isShallow ? value : toRaw(value as object) as T;
    // 如果是对象且不是浅层，转换为响应式
    this._value = isShallow ? value : toReactive(value);
  }

  /**
   * 获取值
   * 
   * @description
   * 当访问 ref.value 时：
   * 1. 调用 track 收集依赖
   * 2. 返回存储的值
   */
  get value(): T {
    // 收集依赖
    // 这里使用 this 作为 target，'value' 作为 key
    trackRefValue(this);
    return this._value;
  }

  /**
   * 设置值
   * 
   * @description
   * 当设置 ref.value 时：
   * 1. 比较新旧值是否相同
   * 2. 如果不同，更新值并触发更新
   */
  set value(newValue: T) {
    // 获取新的原始值
    const newRawValue = this.isShallow ? newValue : toRaw(newValue as object) as T;
    
    // 比较新旧值（使用原始值比较，避免响应式对象的影响）
    if (!Object.is(newRawValue, this._rawValue)) {
      // 更新原始值
      this._rawValue = newRawValue;
      // 更新实际值（对象需要转换为响应式）
      this._value = this.isShallow ? newValue : toReactive(newValue);
      // 触发更新
      triggerRefValue(this);
    }
  }
}

/**
 * 将值转换为响应式（如果是对象的话）
 */
function toReactive<T>(value: T): T {
  return typeof value === 'object' && value !== null
    ? reactive(value as object) as T
    : value;
}

/**
 * 收集 ref 的依赖
 */
function trackRefValue(ref: RefImpl<any>): void {
  track(ref, 'value');
}

/**
 * 触发 ref 的更新
 */
function triggerRefValue(ref: RefImpl<any>): void {
  trigger(ref, 'value');
}

// ==================== 公共 API ====================

/**
 * 创建一个响应式引用
 * 
 * @description
 * ref 可以包装任何值，使其变成响应式。
 * - 基本类型：直接包装
 * - 对象类型：内部会使用 reactive 转换
 * 
 * @example
 * ```ts
 * // 基本类型
 * const count = ref(0)
 * console.log(count.value) // 0
 * count.value++
 * 
 * // 对象类型
 * const user = ref({ name: 'John' })
 * user.value.name = 'Jane' // 响应式的
 * user.value = { name: 'Bob' } // 整个替换也是响应式的
 * ```
 * 
 * @param value - 初始值
 * @returns 响应式引用
 */
export function ref<T>(value: T): Ref<UnwrapRef<T>>;
export function ref<T = any>(): Ref<T | undefined>;
export function ref(value?: unknown): Ref {
  // 如果已经是 ref，直接返回
  if (isRef(value)) {
    return value;
  }
  return new RefImpl(value) as Ref;
}

/**
 * 创建一个浅层响应式引用
 * 
 * @description
 * 与 ref 不同，shallowRef 不会深度转换对象值
 * 只有 .value 的整个替换才会触发更新
 * 
 * @example
 * ```ts
 * const state = shallowRef({ count: 0 })
 * state.value.count++ // 不会触发更新！
 * state.value = { count: 1 } // 会触发更新
 * ```
 */
export function shallowRef<T>(value: T): Ref<T> {
  return new RefImpl(value, true) as Ref<T>;
}

/**
 * 检查一个值是否是 ref
 * 
 * @example
 * ```ts
 * const count = ref(0)
 * isRef(count) // true
 * isRef(0) // false
 * ```
 */
export function isRef<T>(value: Ref<T> | unknown): value is Ref<T> {
  return !!(value && (value as Ref).__v_isRef === true);
}

/**
 * 解包 ref
 * 
 * @description
 * 如果参数是 ref，返回其 value；否则返回参数本身
 * 
 * @example
 * ```ts
 * const count = ref(0)
 * unref(count) // 0
 * unref(1) // 1
 * ```
 */
export function unref<T>(ref: Ref<T> | T): T {
  return isRef(ref) ? ref.value : ref;
}

/**
 * 为 ref 创建一个属性代理
 * 
 * @description
 * 用于在解构响应式对象时保持响应性
 * 
 * @example
 * ```ts
 * const state = reactive({
 *   foo: 1,
 *   bar: 2
 * })
 * 
 * // 直接解构会丢失响应性
 * const { foo, bar } = state // foo 和 bar 不是响应式的
 * 
 * // 使用 toRef 保持响应性
 * const fooRef = toRef(state, 'foo')
 * fooRef.value++ // 会同时更新 state.foo
 * ```
 */
export function toRef<T extends object, K extends keyof T>(
  object: T,
  key: K
): Ref<T[K]> {
  // 如果已经是 ref，直接返回
  const val = object[key];
  if (isRef(val)) {
    return val as Ref<T[K]>;
  }

  // 创建一个 ObjectRefImpl
  return new ObjectRefImpl(object, key) as Ref<T[K]>;
}

/**
 * 将响应式对象的所有属性转换为 ref
 * 
 * @example
 * ```ts
 * const state = reactive({
 *   foo: 1,
 *   bar: 2
 * })
 * 
 * const stateRefs = toRefs(state)
 * // stateRefs.foo 和 stateRefs.bar 都是 ref
 * // 可以安全地解构
 * const { foo, bar } = stateRefs
 * ```
 */
export function toRefs<T extends object>(
  object: T
): { [K in keyof T]: Ref<T[K]> } {
  const result: any = Array.isArray(object) ? new Array(object.length) : {};

  for (const key in object) {
    result[key] = toRef(object, key);
  }

  return result;
}

/**
 * ObjectRefImpl - toRef 的内部实现
 * 
 * @description
 * 与 RefImpl 不同，ObjectRefImpl 不存储值，
 * 而是代理到原始对象的属性上
 */
class ObjectRefImpl<T extends object, K extends keyof T> {
  public readonly __v_isRef = true;

  constructor(
    private readonly _object: T,
    private readonly _key: K
  ) {}

  get value(): T[K] {
    return this._object[this._key];
  }

  set value(newValue: T[K]) {
    this._object[this._key] = newValue;
  }
}

/**
 * 代理 ref 的访问
 * 
 * @description
 * 用于模板中自动解包 ref，使得不需要写 .value
 * 
 * @example
 * ```ts
 * const count = ref(0)
 * const obj = proxyRefs({ count })
 * 
 * console.log(obj.count) // 0（自动解包，不需要 .value）
 * obj.count++ // 自动解包后修改
 * ```
 */
export function proxyRefs<T extends object>(objectWithRefs: T): {
  [K in keyof T]: T[K] extends Ref<infer V> ? V : T[K];
} {
  return new Proxy(objectWithRefs, {
    get(target, key, receiver) {
      // 自动解包 ref
      return unref(Reflect.get(target, key, receiver));
    },
    set(target, key, value, receiver) {
      const oldValue = (target as any)[key];
      // 如果旧值是 ref 且新值不是 ref，直接设置 .value
      if (isRef(oldValue) && !isRef(value)) {
        oldValue.value = value;
        return true;
      }
      return Reflect.set(target, key, value, receiver);
    },
  }) as any;
}
