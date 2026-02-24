/**
 * @file scheduler.ts - 调度器
 * @description
 * Vue3 的调度器负责管理异步更新队列，实现批量更新。
 * 
 * 为什么需要调度器？
 * 1. **性能优化**：多次数据变化只触发一次更新
 * 2. **避免无效更新**：在同一个 tick 内合并多次更新
 * 3. **控制执行时机**：确保更新在正确的时机执行
 * 
 * 工作原理：
 * 1. 当数据变化触发更新时，将更新任务加入队列
 * 2. 使用 Promise.then（微任务）延迟执行队列
 * 3. 在同一个微任务中批量执行所有更新
 */

// ==================== 队列定义 ====================

/**
 * 任务队列
 * 存放需要执行的更新函数
 */
const queue: Function[] = [];

/**
 * 活动的 pre flush 回调
 * 在队列刷新前执行（如 watch 的回调）
 */
const pendingPreFlushCbs: Function[] = [];

/**
 * 活动的 post flush 回调
 * 在队列刷新后执行（如 mounted 钩子）
 */
const pendingPostFlushCbs: Function[] = [];

/**
 * 用于去重的 Set
 * 避免同一个任务被重复添加
 */
const activePreFlushCbs = new Set<Function>();
const activePostFlushCbs = new Set<Function>();

/**
 * 是否正在等待刷新
 * 用于防止重复调度
 */
let isFlushing = false;
let isFlushPending = false;

/**
 * Promise 实例，用于创建微任务
 */
const resolvedPromise = Promise.resolve();

/**
 * 当前正在执行的 flush Promise
 */
let currentFlushPromise: Promise<void> | null = null;

// ==================== 核心调度函数 ====================

/**
 * 将任务加入队列
 * 
 * @description
 * 这是组件更新时调用的主要函数。
 * 它将更新任务加入队列，并触发队列的刷新。
 * 
 * 去重机制：
 * - 同一个函数不会被重复添加到队列
 * - 这确保了同一个组件在一个 tick 内只更新一次
 * 
 * @example
 * ```ts
 * // 组件更新时
 * queueJob(instance.update)
 * 
 * // 多次调用不会重复添加
 * state.count++  // queueJob(update)
 * state.name = 'new'  // update 已在队列中，不重复添加
 * // 最终只执行一次更新
 * ```
 */
export function queueJob(job: Function): void {
  // 如果队列为空，或者队列中没有这个任务（去重）
  if (!queue.includes(job)) {
    queue.push(job);
  }
  // 触发队列刷新
  queueFlush();
}

/**
 * 将 pre flush 回调加入队列
 * 
 * @description
 * Pre flush 回调在主队列刷新前执行
 * 主要用于 watch 的回调
 */
export function queuePreFlushCb(cb: Function): void {
  if (!activePreFlushCbs.has(cb)) {
    pendingPreFlushCbs.push(cb);
    activePreFlushCbs.add(cb);
    queueFlush();
  }
}

/**
 * 将 post flush 回调加入队列
 * 
 * @description
 * Post flush 回调在主队列刷新后执行
 * 主要用于：
 * - mounted/updated 等生命周期钩子
 * - DOM 更新后的回调
 */
export function queuePostFlushCb(cb: Function | Function[]): void {
  if (Array.isArray(cb)) {
    for (const c of cb) {
      if (!activePostFlushCbs.has(c)) {
        pendingPostFlushCbs.push(c);
        activePostFlushCbs.add(c);
      }
    }
  } else {
    if (!activePostFlushCbs.has(cb)) {
      pendingPostFlushCbs.push(cb);
      activePostFlushCbs.add(cb);
    }
  }
  queueFlush();
}

/**
 * 触发队列刷新
 * 
 * @description
 * 使用 Promise.then 创建微任务，延迟执行队列。
 * 这样可以在当前同步代码执行完后，批量处理所有更新。
 * 
 * 微任务的特点：
 * - 在当前宏任务的所有同步代码执行后立即执行
 * - 在下一个宏任务（如 setTimeout）之前执行
 * - 比 setTimeout(fn, 0) 更快
 */
function queueFlush(): void {
  // 如果已经在等待刷新或正在刷新，不重复调度
  if (!isFlushing && !isFlushPending) {
    isFlushPending = true;
    // 使用 Promise.then 创建微任务
    currentFlushPromise = resolvedPromise.then(flushJobs);
  }
}

/**
 * 刷新队列中的所有任务
 * 
 * @description
 * 这是队列刷新的核心函数，执行顺序：
 * 1. 执行 pre flush 回调（如 watch）
 * 2. 执行主队列（组件更新）
 * 3. 执行 post flush 回调（如 mounted）
 */
function flushJobs(): void {
  isFlushPending = false;
  isFlushing = true;

  // 1. 执行 pre flush 回调
  flushPreFlushCbs();

  // 2. 执行主队列
  // 对队列进行排序，确保父组件在子组件之前更新
  // 因为父组件的 uid 比子组件小
  queue.sort((a: any, b: any) => {
    const aId = a.id ?? Infinity;
    const bId = b.id ?? Infinity;
    return aId - bId;
  });

  try {
    for (const job of queue) {
      if (job) {
        job();
      }
    }
  } finally {
    // 清空队列
    queue.length = 0;

    // 3. 执行 post flush 回调
    flushPostFlushCbs();

    isFlushing = false;
    currentFlushPromise = null;

    // 如果在刷新过程中有新任务加入，继续刷新
    if (queue.length || pendingPreFlushCbs.length || pendingPostFlushCbs.length) {
      flushJobs();
    }
  }
}

/**
 * 执行 pre flush 回调
 */
function flushPreFlushCbs(): void {
  if (pendingPreFlushCbs.length) {
    // 复制一份，防止在执行过程中被修改
    const cbs = [...new Set(pendingPreFlushCbs)];
    pendingPreFlushCbs.length = 0;
    activePreFlushCbs.clear();

    for (const cb of cbs) {
      cb();
    }
  }
}

/**
 * 执行 post flush 回调
 */
function flushPostFlushCbs(): void {
  if (pendingPostFlushCbs.length) {
    // 复制并去重
    const cbs = [...new Set(pendingPostFlushCbs)];
    pendingPostFlushCbs.length = 0;
    activePostFlushCbs.clear();

    for (const cb of cbs) {
      cb();
    }
  }
}

// ==================== nextTick ====================

/**
 * nextTick - 等待下一次 DOM 更新
 * 
 * @description
 * nextTick 返回一个 Promise，在 DOM 更新完成后 resolve。
 * 
 * 使用场景：
 * - 在数据变化后获取更新后的 DOM
 * - 等待异步组件渲染完成
 * 
 * @example
 * ```ts
 * const count = ref(0)
 * 
 * count.value++
 * console.log(document.body.innerHTML) // 还是旧值
 * 
 * await nextTick()
 * console.log(document.body.innerHTML) // 新值
 * ```
 * 
 * @example
 * ```ts
 * // 回调形式
 * nextTick(() => {
 *   console.log('DOM 已更新')
 * })
 * ```
 */
export function nextTick(fn?: () => void): Promise<void> {
  const p = currentFlushPromise || resolvedPromise;
  return fn ? p.then(fn) : p;
}

// ==================== 调度器工具 ====================

/**
 * 清空所有队列
 * 主要用于测试
 */
export function flushAll(): void {
  flushJobs();
}

/**
 * 判断是否有待执行的任务
 */
export function hasPendingJobs(): boolean {
  return queue.length > 0 || pendingPreFlushCbs.length > 0 || pendingPostFlushCbs.length > 0;
}
