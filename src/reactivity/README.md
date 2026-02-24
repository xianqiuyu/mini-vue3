# Vue3 响应式系统原理

## 概述

Vue3 的响应式系统是整个框架的核心，它负责：

1. **追踪依赖**：自动追踪代码中使用了哪些响应式数据
2. **触发更新**：当数据变化时，自动触发相关的更新

## 核心概念

### 1. 响应式对象 (Reactive)

使用 `Proxy` 代理对象，拦截对象的读写操作：

```ts
const state = reactive({ count: 0 })

// 读取 -> 触发 track（收集依赖）
console.log(state.count)

// 修改 -> 触发 trigger（派发更新）
state.count++
```

### 2. 副作用函数 (Effect)

副作用函数会在其依赖的响应式数据变化时自动重新执行：

```ts
effect(() => {
  document.body.innerHTML = state.count
})
```

### 3. 依赖收集的数据结构

```
targetMap: WeakMap<target, Map<key, Set<effect>>>
    │
    └── target1 (响应式对象)
           │
           └── Map
                 ├── key1 → Set { effect1, effect2 }
                 └── key2 → Set { effect3 }
```

## 架构图

```
┌─────────────────────────────────────────────────────────────┐
│                      响应式系统架构                           │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────┐         ┌─────────────┐                   │
│   │   effect    │         │   reactive  │                   │
│   │  (副作用)    │◄────────│  (响应式)    │                   │
│   └──────┬──────┘         └──────┬──────┘                   │
│          │                        │                         │
│          │    ┌───────────────────┘                         │
│          │    │                                             │
│          ▼    ▼                                             │
│   ┌─────────────────┐                                       │
│   │     track       │  ◄─── 读取时收集依赖                   │
│   │   (依赖收集)     │                                       │
│   └────────┬────────┘                                       │
│            │                                                │
│            ▼                                                │
│   ┌─────────────────┐                                       │
│   │   targetMap     │  ◄─── WeakMap 存储依赖关系             │
│   │   (依赖存储)     │                                       │
│   └────────┬────────┘                                       │
│            │                                                │
│            ▼                                                │
│   ┌─────────────────┐                                       │
│   │    trigger      │  ◄─── 写入时触发更新                   │
│   │   (触发更新)     │                                       │
│   └─────────────────┘                                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## 核心流程

### 1. 依赖收集 (Track)

```
                    访问 obj.count
                          │
                          ▼
              ┌───────────────────────┐
              │  Proxy getter 拦截    │
              └───────────┬───────────┘
                          │
                          ▼
              ┌───────────────────────┐
              │  调用 track(obj, 'count')│
              └───────────┬───────────┘
                          │
                          ▼
        ┌─────────────────────────────────────┐
        │  targetMap.get(obj) → depsMap       │
        │  depsMap.get('count') → dep (Set)   │
        │  dep.add(activeEffect)              │
        └─────────────────────────────────────┘
```

### 2. 触发更新 (Trigger)

```
                   设置 obj.count = 1
                          │
                          ▼
              ┌───────────────────────┐
              │  Proxy setter 拦截    │
              └───────────┬───────────┘
                          │
                          ▼
              ┌───────────────────────┐
              │  调用 trigger(obj, 'count')│
              └───────────┬───────────┘
                          │
                          ▼
        ┌─────────────────────────────────────┐
        │  targetMap.get(obj) → depsMap       │
        │  depsMap.get('count') → dep (Set)   │
        │  遍历 dep，执行每个 effect            │
        └─────────────────────────────────────┘
```

## 关键实现细节

### 1. 为什么使用 Proxy？

| 特性 | Object.defineProperty (Vue2) | Proxy (Vue3) |
|------|------------------------------|--------------|
| 监听新增属性 | ❌ 需要 Vue.set | ✅ 自动监听 |
| 监听数组索引 | ❌ 需要特殊处理 | ✅ 自动监听 |
| 监听 delete | ❌ 不支持 | ✅ 支持 |
| 性能 | 需要递归遍历 | 懒代理 |

### 2. 为什么使用 WeakMap？

```ts
const targetMap = new WeakMap()
```

- **键必须是对象**：正好用于存储响应式对象
- **弱引用**：当原始对象被 GC 时，依赖关系也会被清除
- **防止内存泄漏**：不会阻止垃圾回收

### 3. 嵌套 effect 的处理

```ts
effect(() => {
  console.log(obj.a)
  effect(() => {
    console.log(obj.b)
  })
  console.log(obj.c) // 应该收集外层 effect
})
```

使用 **effect 栈** 来追踪当前活跃的 effect。

### 4. 分支切换问题

```ts
effect(() => {
  document.body.innerHTML = obj.ok ? obj.text : 'not'
})
```

当 `obj.ok` 变为 `false` 后，`obj.text` 的变化不应该触发更新。

解决方案：每次执行 effect 前，清除旧的依赖关系。

### 5. 无限循环问题

```ts
effect(() => {
  obj.count++ // 先读取，再设置
})
```

解决方案：在 trigger 时，如果当前 effect 正在执行，跳过它。

## 文件结构

```
reactivity/
├── effect.ts      # 副作用函数与依赖收集
├── reactive.ts    # 响应式对象 (Proxy)
├── ref.ts         # 响应式引用 (基本类型)
├── computed.ts    # 计算属性
├── index.ts       # 统一导出
└── README.md      # 本文档
```

## 使用示例

```ts
import { reactive, effect, ref, computed } from './reactivity'

// reactive
const state = reactive({
  count: 0,
  items: []
})

// effect
effect(() => {
  console.log('count changed:', state.count)
})

state.count++ // 触发 effect

// ref
const num = ref(0)
num.value++ // 触发更新

// computed
const double = computed(() => state.count * 2)
console.log(double.value) // 访问时才计算
```
