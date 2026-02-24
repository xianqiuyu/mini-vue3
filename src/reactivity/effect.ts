// 响应式系统中的副作用函数与依赖收集/触发逻辑
// 对标 Vue3 @vue/reactivity 中的 effect.ts，做了教学向精简与注释

export type EffectFn = () => any;

// 依赖集合：某个属性依赖的所有副作用函数
type Dep = Set<ReactiveEffect>;
// target -> key -> dep
type KeyToDepMap = Map<PropertyKey, Dep>;
const targetMap = new WeakMap<object, KeyToDepMap>();

let activeEffect: ReactiveEffect | null = null;

/**
 * 副作用函数包装类
 * - 保存原始 fn
 * - 暴露 run 方法，方便调度器控制执行时机
 */
export class ReactiveEffect {
  fn: EffectFn;

  constructor(fn: EffectFn) {
    this.fn = fn;
  }

  run() {
    try {
      // 记录当前正在执行的副作用函数，用于依赖收集
      activeEffect = this;
      return this.fn();
    } finally {
      // 结束后清空，避免嵌套导致错误收集
      activeEffect = null;
    }
  }
}

/**
 * 创建一个副作用函数并立即执行
 * 用法与 Vue3 的 effect 类似
 */
export function effect(fn: EffectFn): ReactiveEffect {
  const _effect = new ReactiveEffect(fn);
  _effect.run();
  return _effect;
}

/**
 * 依赖收集：在 getter 中调用
 * 把 “当前 activeEffect 依赖了 target[key]” 这件事记录下来
 */
export function track(target: object, key: PropertyKey) {
  if (!activeEffect) return;

  let depsMap = targetMap.get(target);
  if (!depsMap) {
    depsMap = new Map();
    targetMap.set(target, depsMap);
  }

  let dep = depsMap.get(key);
  if (!dep) {
    dep = new Set();
    depsMap.set(key, dep);
  }

  dep.add(activeEffect);
}

/**
 * 触发更新：在 setter 中调用
 * 找到依赖 target[key] 的所有 effect 并重新执行
 */
export function trigger(target: object, key: PropertyKey) {
  const depsMap = targetMap.get(target);
  if (!depsMap) return;
  const dep = depsMap.get(key);
  if (!dep) return;

  // 这里直接同步执行，后续可以接入调度器实现异步队列
  dep.forEach((effect) => effect.run());
}

/**
 * @file effect.ts - 副作用函数与依赖收集系统
 * @description 
 * 这是 Vue3 响应式系统的核心，实现了依赖收集（track）和触发更新（trigger）机制。
 * 
 * 核心概念：
 * 1. effect：副作用函数，当响应式数据变化时自动重新执行
 * 2. track：依赖收集，在读取响应式数据时记录当前的 effect
 * 3. trigger：触发更新，在修改响应式数据时执行所有相关的 effect
 * 
 * 数据结构：
 * WeakMap<target, Map<key, Set<effect>>>
 *   └─ targetMap: 存储所有响应式对象的依赖关系
 *        └─ depsMap: 存储单个对象所有属性的依赖
 *             └─ dep: 存储单个属性的所有 effect
 */

// ==================== 类型定义 ====================

/**
 * 副作用函数的配置选项
 */
export interface EffectOptions {
  /** 是否延迟执行（用于 computed） */
  lazy?: boolean;
  /** 调度器函数，控制 effect 的执行时机 */
  scheduler?: (fn: () => void) => void;
  /** effect 被停止时的回调 */
  onStop?: () => void;
}

/**
 * 响应式副作用函数类型
 */
export interface ReactiveEffect<T = any> {
  (): T;
  /** 原始函数 */
  _fn: () => T;
  /** 配置选项 */
  options: EffectOptions;
  /** 该 effect 订阅的所有 dep 集合（用于清理） */
  deps: Set<ReactiveEffect>[];
  /** 是否处于激活状态 */
  active: boolean;
  /** 停止该 effect */
  stop: () => void;
}

// ==================== 全局变量 ====================

/**
 * 当前正在执行的 effect
 * 在 effect 执行期间，所有的 track 都会收集到这个 effect
 */
let activeEffect: ReactiveEffect | undefined;

/**
 * effect 栈，用于处理嵌套 effect 的情况
 * 
 * 例如：
 * effect(() => {
 *   console.log(obj.a)  // effect1
 *   effect(() => {
 *     console.log(obj.b)  // effect2
 *   })
 *   console.log(obj.c)  // 应该收集 effect1，而不是 effect2
 * })
 */
const effectStack: ReactiveEffect[] = [];

/**
 * 全局依赖收集容器
 * 
 * 数据结构示意：
 * targetMap: WeakMap {
 *   [reactiveObject]: Map {
 *     [key]: Set { effect1, effect2, ... }
 *   }
 * }
 * 
 * 使用 WeakMap 的原因：
 * 1. 键必须是对象，正好用于存储响应式对象
 * 2. 弱引用特性，当响应式对象被销毁时，相关依赖也会被 GC 回收
 */
const targetMap = new WeakMap<object, Map<string | symbol, Set<ReactiveEffect>>>();

// ==================== 核心函数 ====================

/**
 * 创建响应式副作用函数
 * 
 * @description
 * effect 是响应式系统的入口，它做了以下事情：
 * 1. 包装用户传入的函数
 * 2. 立即执行一次（除非配置了 lazy）
 * 3. 在执行期间自动收集依赖
 * 4. 当依赖的响应式数据变化时，自动重新执行
 * 
 * @example
 * ```ts
 * const state = reactive({ count: 0 })
 * 
 * // 基本用法
 * effect(() => {
 *   console.log(state.count) // 会在 count 变化时自动执行
 * })
 * 
 * // 使用调度器
 * effect(() => {
 *   console.log(state.count)
 * }, {
 *   scheduler: (run) => {
 *     // 可以控制 effect 的执行时机，比如放入微任务队列
 *     queueMicrotask(run)
 *   }
 * })
 * ```
 * 
 * @param fn - 副作用函数
 * @param options - 配置选项
 * @returns 包装后的响应式副作用函数
 */
export function effect<T = any>(
  fn: () => T,
  options: EffectOptions = {}
): ReactiveEffect<T> {
  // 创建响应式 effect 函数
  const effectFn: ReactiveEffect<T> = () => {
    // 如果已经被停止，直接返回
    if (!effectFn.active) {
      return fn();
    }

    // 清除之前的依赖关系（解决分支切换问题）
    // 
    // 为什么需要清除？考虑以下场景：
    // effect(() => {
    //   document.body.innerHTML = obj.ok ? obj.text : 'not'
    // })
    // 当 obj.ok 从 true 变为 false 后，obj.text 的变化不应该触发更新
    // 所以每次执行前都要清除旧的依赖，重新收集
    cleanup(effectFn);

    // 将当前 effect 压入栈中，并设为活跃 effect
    effectStack.push(effectFn);
    activeEffect = effectFn;

    // 执行原始函数，在这个过程中会触发 track 收集依赖
    const result = fn();

    // 执行完毕后，将当前 effect 从栈中弹出
    effectStack.pop();
    // 恢复之前的活跃 effect（处理嵌套 effect）
    activeEffect = effectStack[effectStack.length - 1];

    return result;
  };

  // 挂载属性
  effectFn._fn = fn;
  effectFn.options = options;
  effectFn.deps = [];
  effectFn.active = true;
  effectFn.stop = () => stop(effectFn);

  // 如果不是 lazy 模式，立即执行一次
  if (!options.lazy) {
    effectFn();
  }

  return effectFn;
}

/**
 * 清除 effect 的所有依赖
 * 
 * @description
 * 在每次 effect 重新执行前，需要清除之前收集的依赖
 * 这是为了解决"分支切换"问题
 * 
 * @param effectFn - 需要清除依赖的 effect
 */
function cleanup(effectFn: ReactiveEffect): void {
  const { deps } = effectFn;
  if (deps.length) {
    for (const dep of deps) {
      // 从每个 dep 中移除当前 effect
      dep.delete(effectFn);
    }
    // 清空 deps 数组
    deps.length = 0;
  }
}

/**
 * 停止一个 effect
 * 
 * @description
 * 停止后，该 effect 不会再响应数据变化
 * 
 * @param effectFn - 需要停止的 effect
 */
export function stop(effectFn: ReactiveEffect): void {
  if (effectFn.active) {
    // 清除所有依赖
    cleanup(effectFn);
    // 调用 onStop 回调
    effectFn.options.onStop?.();
    // 标记为非激活状态
    effectFn.active = false;
  }
}

/**
 * 依赖收集 - 在读取响应式数据时调用
 * 
 * @description
 * track 的工作流程：
 * 1. 获取或创建 target 对应的 depsMap
 * 2. 获取或创建 key 对应的 dep（Set）
 * 3. 将当前活跃的 effect 添加到 dep 中
 * 
 * 数据结构示意：
 * targetMap (WeakMap)
 *   └─ target1 => depsMap (Map)
 *        ├─ key1 => dep (Set) { effect1, effect2 }
 *        └─ key2 => dep (Set) { effect3 }
 * 
 * @example
 * ```ts
 * // 在 reactive 的 getter 中调用
 * get(target, key) {
 *   track(target, key)
 *   return target[key]
 * }
 * ```
 * 
 * @param target - 响应式对象
 * @param key - 属性名
 */
export function track(target: object, key: string | symbol): void {
  // 如果没有活跃的 effect，不需要收集
  if (!activeEffect) {
    return;
  }

  // 获取 target 对应的 depsMap
  let depsMap = targetMap.get(target);
  if (!depsMap) {
    // 如果不存在，创建一个新的 Map
    targetMap.set(target, (depsMap = new Map()));
  }

  // 获取 key 对应的 dep
  let dep = depsMap.get(key);
  if (!dep) {
    // 如果不存在，创建一个新的 Set
    depsMap.set(key, (dep = new Set()));
  }

  // 如果 dep 中已经有这个 effect，不需要重复添加
  if (dep.has(activeEffect)) {
    return;
  }

  // 将当前 effect 添加到 dep 中（正向收集）
  dep.add(activeEffect);
  
  // 同时将 dep 添加到 effect 的 deps 中（反向收集，用于清理）
  activeEffect.deps.push(dep);
}

/**
 * 触发更新 - 在修改响应式数据时调用
 * 
 * @description
 * trigger 的工作流程：
 * 1. 获取 target 对应的 depsMap
 * 2. 获取 key 对应的 dep
 * 3. 执行 dep 中的所有 effect
 * 
 * @example
 * ```ts
 * // 在 reactive 的 setter 中调用
 * set(target, key, value) {
 *   target[key] = value
 *   trigger(target, key)
 *   return true
 * }
 * ```
 * 
 * @param target - 响应式对象
 * @param key - 属性名
 */
export function trigger(target: object, key: string | symbol): void {
  // 获取 target 对应的 depsMap
  const depsMap = targetMap.get(target);
  if (!depsMap) {
    return;
  }

  // 获取 key 对应的 dep
  const dep = depsMap.get(key);
  if (!dep) {
    return;
  }

  // 创建一个新的 Set 来遍历执行
  // 这是为了避免在遍历过程中 Set 被修改导致无限循环
  // 
  // 问题场景：
  // effect(() => {
  //   obj.count = obj.count + 1  // 先读取（track），再设置（trigger）
  // })
  // 
  // 如果直接遍历 dep，在执行 effect 时：
  // 1. cleanup 会从 dep 中删除 effect
  // 2. track 又会将 effect 添加回 dep
  // 3. Set 的遍历会继续，导致 effect 再次执行
  // 4. 无限循环
  const effectsToRun = new Set<ReactiveEffect>();

  dep.forEach((effectFn) => {
    // 避免执行当前正在执行的 effect（防止无限递归）
    if (effectFn !== activeEffect) {
      effectsToRun.add(effectFn);
    }
  });

  // 执行所有需要运行的 effect
  effectsToRun.forEach((effectFn) => {
    // 如果有调度器，使用调度器执行
    if (effectFn.options.scheduler) {
      effectFn.options.scheduler(effectFn);
    } else {
      // 否则直接执行
      effectFn();
    }
  });
}

/**
 * 获取当前活跃的 effect
 * 
 * @returns 当前正在执行的 effect，如果没有则返回 undefined
 */
export function getActiveEffect(): ReactiveEffect | undefined {
  return activeEffect;
}
