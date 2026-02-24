import { track, trigger } from "./effect";

/**
 * 创建一个响应式对象
 * - 使用 Proxy 拦截 get/set
 * - 在 get 时做依赖收集，在 set 时做触发更新
 */
export function reactive<T extends object>(target: T): T {
  return new Proxy(target, {
    get(obj, key, receiver) {
      const res = Reflect.get(obj, key, receiver);
      // 依赖收集：记录当前 activeEffect 依赖了 obj[key]
      track(obj, key);
      return res;
    },
    set(obj, key, value, receiver) {
      const oldValue = (obj as any)[key];
      const result = Reflect.set(obj, key, value, receiver);

      // 值变更才触发，避免无效更新
      if (oldValue !== value) {
        trigger(obj, key);
      }
      return result;
    },
  }) as T;
}

/**
 * @file reactive.ts - 响应式对象创建
 * @description
 * 使用 Proxy 实现响应式对象，这是 Vue3 相比 Vue2 的重大改进。
 * 
 * Vue2 使用 Object.defineProperty 的问题：
 * 1. 只能监听已存在的属性，新增属性需要 Vue.set
 * 2. 无法监听数组下标和 length 变化
 * 3. 需要递归遍历所有属性，性能开销大
 * 
 * Vue3 使用 Proxy 的优势：
 * 1. 可以监听动态新增的属性
 * 2. 可以监听数组下标和 length 变化
 * 3. 懒代理，只在访问时才递归创建代理（性能更好）
 * 4. 可以监听更多操作（has、delete、ownKeys 等）
 */

import { track, trigger } from './effect';

// ==================== 类型定义 ====================

/**
 * 原始值类型
 */
type Primitive = string | number | boolean | bigint | symbol | undefined | null;

/**
 * 深度响应式类型
 * 递归地将对象的所有属性转换为响应式
 */
export type DeepReactive<T> = T extends Primitive
  ? T
  : T extends Array<infer U>
  ? Array<DeepReactive<U>>
  : T extends object
  ? { [K in keyof T]: DeepReactive<T[K]> }
  : T;

// ==================== 全局变量 ====================

/**
 * 响应式对象的标识符
 * 用于判断一个对象是否已经是响应式的
 */
export const ReactiveFlags = {
  /** 标记对象是否为响应式 */
  IS_REACTIVE: '__v_isReactive',
  /** 标记对象是否为只读 */
  IS_READONLY: '__v_isReadonly',
  /** 获取原始对象 */
  RAW: '__v_raw',
} as const;

/**
 * 响应式对象缓存
 * 
 * 作用：
 * 1. 避免重复创建代理（同一个对象多次调用 reactive 返回同一个代理）
 * 2. 缓存原始对象到代理对象的映射关系
 * 
 * 使用 WeakMap 的原因：
 * 当原始对象被垃圾回收时，对应的代理对象也会被回收
 */
const reactiveMap = new WeakMap<object, object>();

/**
 * 只读对象缓存
 */
const readonlyMap = new WeakMap<object, object>();

/**
 * 浅层响应式对象缓存
 */
const shallowReactiveMap = new WeakMap<object, object>();

// ==================== 核心函数 ====================

/**
 * 创建深度响应式对象
 * 
 * @description
 * reactive 是 Vue3 响应式系统最常用的 API，它会：
 * 1. 将对象转换为响应式代理
 * 2. 深度转换所有嵌套对象
 * 3. 拦截对象的读取和修改操作
 * 
 * @example
 * ```ts
 * const state = reactive({
 *   count: 0,
 *   nested: {
 *     value: 'hello'
 *   }
 * })
 * 
 * // 访问属性会触发 track（依赖收集）
 * console.log(state.count)
 * 
 * // 修改属性会触发 trigger（触发更新）
 * state.count++
 * 
 * // 嵌套对象也是响应式的
 * state.nested.value = 'world'
 * ```
 * 
 * @param target - 需要转换的原始对象
 * @returns 响应式代理对象
 */
export function reactive<T extends object>(target: T): DeepReactive<T> {
  return createReactiveObject(
    target,
    false,  // 非只读
    false,  // 非浅层
    reactiveMap,
    mutableHandlers
  );
}

/**
 * 创建浅层响应式对象
 * 
 * @description
 * 只有根级别的属性是响应式的，嵌套对象不会被转换
 * 
 * @example
 * ```ts
 * const state = shallowReactive({
 *   count: 0,
 *   nested: { value: 'hello' }
 * })
 * 
 * state.count++  // 会触发更新
 * state.nested.value = 'world'  // 不会触发更新！
 * state.nested = { value: 'world' }  // 会触发更新
 * ```
 */
export function shallowReactive<T extends object>(target: T): T {
  return createReactiveObject(
    target,
    false,
    true,   // 浅层
    shallowReactiveMap,
    shallowReactiveHandlers
  );
}

/**
 * 创建只读响应式对象
 * 
 * @description
 * 只读对象不能被修改，尝试修改会在开发模式下发出警告
 * 
 * @example
 * ```ts
 * const state = readonly({ count: 0 })
 * state.count++  // 警告：无法修改只读属性
 * ```
 */
export function readonly<T extends object>(target: T): DeepReactive<T> {
  return createReactiveObject(
    target,
    true,   // 只读
    false,
    readonlyMap,
    readonlyHandlers
  );
}

/**
 * 创建响应式对象的核心函数
 * 
 * @description
 * 这是所有响应式创建函数的底层实现，处理了：
 * 1. 非对象类型的检查
 * 2. 已经是响应式对象的处理
 * 3. 缓存机制
 * 4. 创建 Proxy
 * 
 * @param target - 原始对象
 * @param isReadonly - 是否只读
 * @param isShallow - 是否浅层
 * @param proxyMap - 缓存 Map
 * @param handlers - Proxy handlers
 */
function createReactiveObject<T extends object>(
  target: T,
  isReadonly: boolean,
  isShallow: boolean,
  proxyMap: WeakMap<object, object>,
  handlers: ProxyHandler<object>
): T {
  // 如果不是对象，直接返回（只有对象才能被代理）
  if (typeof target !== 'object' || target === null) {
    console.warn(`value cannot be made reactive: ${String(target)}`);
    return target;
  }

  // 如果已经是响应式对象，直接返回
  // 通过检查特殊标记来判断
  if ((target as any)[ReactiveFlags.RAW] && !isReadonly) {
    return target;
  }

  // 检查缓存，避免重复创建代理
  const existingProxy = proxyMap.get(target);
  if (existingProxy) {
    return existingProxy as T;
  }

  // 创建代理对象
  const proxy = new Proxy(target, handlers);

  // 缓存代理对象
  proxyMap.set(target, proxy);

  return proxy as T;
}

// ==================== Proxy Handlers ====================

/**
 * 可变响应式对象的 handlers
 */
const mutableHandlers: ProxyHandler<object> = {
  /**
   * 拦截属性读取操作
   * 
   * 触发场景：
   * - obj.prop
   * - obj['prop']
   * - Reflect.get(obj, 'prop')
   */
  get(target: object, key: string | symbol, receiver: object): any {
    // 处理特殊标记的访问
    if (key === ReactiveFlags.IS_REACTIVE) {
      return true;
    }
    if (key === ReactiveFlags.IS_READONLY) {
      return false;
    }
    if (key === ReactiveFlags.RAW) {
      return target;
    }

    // 使用 Reflect.get 获取值
    // 为什么用 Reflect？
    // 1. 保证正确的 this 指向（通过 receiver）
    // 2. 与 Proxy 的行为完全对应
    // 3. 返回操作是否成功
    const result = Reflect.get(target, key, receiver);

    // 依赖收集
    track(target, key);

    // 如果结果是对象，递归转换为响应式（懒代理）
    // 这是 Vue3 的优化：只有在访问时才创建嵌套对象的代理
    if (typeof result === 'object' && result !== null) {
      return reactive(result);
    }

    return result;
  },

  /**
   * 拦截属性设置操作
   * 
   * 触发场景：
   * - obj.prop = value
   * - obj['prop'] = value
   * - Reflect.set(obj, 'prop', value)
   */
  set(
    target: object,
    key: string | symbol,
    value: unknown,
    receiver: object
  ): boolean {
    // 获取旧值，用于判断是否真的发生了变化
    const oldValue = (target as any)[key];

    // 使用 Reflect.set 设置值
    const result = Reflect.set(target, key, value, receiver);

    // 只有在值真正变化时才触发更新
    // 使用 Object.is 比较，可以正确处理 NaN
    if (!Object.is(oldValue, value)) {
      trigger(target, key);
    }

    return result;
  },

  /**
   * 拦截 in 操作符
   * 
   * 触发场景：
   * - 'prop' in obj
   */
  has(target: object, key: string | symbol): boolean {
    track(target, key);
    return Reflect.has(target, key);
  },

  /**
   * 拦截 delete 操作符
   * 
   * 触发场景：
   * - delete obj.prop
   */
  deleteProperty(target: object, key: string | symbol): boolean {
    // 检查属性是否存在
    const hadKey = Object.prototype.hasOwnProperty.call(target, key);
    const result = Reflect.deleteProperty(target, key);

    // 只有属性存在且删除成功时才触发更新
    if (hadKey && result) {
      trigger(target, key);
    }

    return result;
  },

  /**
   * 拦截 Object.keys、for...in 等操作
   * 
   * 触发场景：
   * - Object.keys(obj)
   * - Object.getOwnPropertyNames(obj)
   * - for (let key in obj)
   */
  ownKeys(target: object): (string | symbol)[] {
    // 使用特殊的 key 进行依赖收集
    // 因为 ownKeys 影响的是整个对象的键列表
    track(target, Symbol('iterate'));
    return Reflect.ownKeys(target);
  },
};

/**
 * 浅层响应式对象的 handlers
 */
const shallowReactiveHandlers: ProxyHandler<object> = {
  ...mutableHandlers,

  get(target: object, key: string | symbol, receiver: object): any {
    if (key === ReactiveFlags.IS_REACTIVE) {
      return true;
    }
    if (key === ReactiveFlags.IS_READONLY) {
      return false;
    }
    if (key === ReactiveFlags.RAW) {
      return target;
    }

    const result = Reflect.get(target, key, receiver);
    track(target, key);

    // 浅层响应式：不递归转换嵌套对象
    return result;
  },
};

/**
 * 只读对象的 handlers
 */
const readonlyHandlers: ProxyHandler<object> = {
  get(target: object, key: string | symbol, receiver: object): any {
    if (key === ReactiveFlags.IS_REACTIVE) {
      return false;
    }
    if (key === ReactiveFlags.IS_READONLY) {
      return true;
    }
    if (key === ReactiveFlags.RAW) {
      return target;
    }

    const result = Reflect.get(target, key, receiver);

    // 只读对象不需要收集依赖（因为永远不会变）
    // 但嵌套对象也需要是只读的
    if (typeof result === 'object' && result !== null) {
      return readonly(result);
    }

    return result;
  },

  set(target: object, key: string | symbol): boolean {
    console.warn(
      `Set operation on key "${String(key)}" failed: target is readonly.`,
      target
    );
    return true;
  },

  deleteProperty(target: object, key: string | symbol): boolean {
    console.warn(
      `Delete operation on key "${String(key)}" failed: target is readonly.`,
      target
    );
    return true;
  },
};

// ==================== 工具函数 ====================

/**
 * 检查一个值是否是响应式对象
 */
export function isReactive(value: unknown): boolean {
  return !!(value && (value as any)[ReactiveFlags.IS_REACTIVE]);
}

/**
 * 检查一个值是否是只读对象
 */
export function isReadonly(value: unknown): boolean {
  return !!(value && (value as any)[ReactiveFlags.IS_READONLY]);
}

/**
 * 检查一个值是否是响应式或只读对象
 */
export function isProxy(value: unknown): boolean {
  return isReactive(value) || isReadonly(value);
}

/**
 * 获取响应式对象的原始对象
 */
export function toRaw<T>(observed: T): T {
  const raw = observed && (observed as any)[ReactiveFlags.RAW];
  return raw ? toRaw(raw) : observed;
}
