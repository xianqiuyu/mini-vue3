# mini-vue3

从零实现一个 **迷你版 Vue3 核心**，涵盖响应式系统、虚拟 DOM 与渲染器，帮助你在短时间内向面试官展示对 Vue3 源码的理解。

## 特性

- 响应式系统：基于 `Proxy` + `WeakMap` 的依赖收集与触发
- 副作用追踪：`effect` / `track` / `trigger` 完整链路
- 虚拟 DOM：`h()` 创建 VNode、最简渲染器 `renderer`
- 计算属性：带缓存的 `computed`
- 单元测试：基于 `vitest` 的核心能力测试

## 架构图（简版）

```mermaid
flowchart TD
  state["reactive state"] --> getter["Proxy.get -> track"]
  effectFn["effect(fn)"] --> runEffect["run()"]
  runEffect --> getter
  setter["Proxy.set -> trigger"] --> runEffect
  vnode["h(type, props, children)"] --> renderer["renderer.render(vnode, container)"]
```

## 快速开始

```bash
pnpm install # 或 npm install / yarn

pnpm test    # 运行单元测试
pnpm build   # 编译 TS 源码到 dist
```

在浏览器中体验 demo（需要你用 bundler 或 Vite 引入）：

```ts
import { reactive, effect, h, renderer } from "mini-vue3";

const state = reactive({ count: 0 });

const App = {
  render() {
    return h("div", null, `count: ${state.count}`);
  },
};

effect(() => {
  const vnode = App.render();
  const container = document.getElementById("app")!;
  renderer.render(vnode, container);
});
```

## 目录结构

```bash
mini-vue3/
├── README.md
├── src/
│   ├── reactivity/
│   │   ├── reactive.ts       # 创建响应式对象（Proxy）
│   │   ├── effect.ts         # 副作用函数封装 + 依赖收集/触发
│   │   ├── computed.ts       # 计算属性（带缓存的 getter）
│   │   └── README.md         # 响应式原理说明（TODO）
│   ├── runtime-core/
│   │   ├── vnode.ts          # VNode 结构与 h() 函数
│   │   ├── renderer.ts       # 极简渲染器（mount，后续可扩展 diff）
│   │   ├── component.ts      # 组件系统（预留）
│   │   └── scheduler.ts      # 调度器（预留，用于异步更新队列）
│   ├── compiler/
│   │   ├── parse.ts          # 模板解析（预留）
│   │   └── codegen.ts        # 代码生成（预留）
│   └── index.ts              # 对外导出的公共 API
├── examples/
│   └── basic.ts              # 响应式 + 渲染示例
└── __tests__/
    └── reactivity.test.ts    # 响应式单元测试
```

## 核心实现说明

### 1. 响应式依赖收集（track）

核心数据结构：

- `targetMap: WeakMap<object, Map<key, Dep>>`
- `Dep: Set<ReactiveEffect>`

当 effect 运行时访问 `state.count`：

1. `Proxy.get` 调用 `track(target, key)`
2. 把当前 `activeEffect` 放进 `targetMap.get(target).get(key)` 对应的 `Set` 中

这样在 `Proxy.set` 时，只要找到对应的 Dep，就能把相关 effect 全部重新执行。

### 2. 触发更新（trigger）

当 `state.count++`：

1. `Proxy.set` 调用 `trigger(target, key)`
2. 查询 `targetMap` 拿到 Dep
3. 依次执行 Dep 中保存的所有 `ReactiveEffect.run()`

> 在真正的 Vue3 里，这一步会接入异步调度队列（`queueJob`），
> 本项目在 `scheduler.ts` 中预留了扩展点，后续可以继续补全。

### 3. 渲染流程

1. 使用 `h(type, props, children)` 创建 VNode
2. 调用 `renderer.render(vnode, container)`
3. 渲染器内部创建真实 DOM 元素并插入到容器中

当前实现为了简单起见，每次渲染会清空 `container.innerHTML` 再重新挂载，
后续可以在 `renderer.ts` 中实现 `patch` 函数，升级为带 diff 的高性能渲染器。

## 技术栈

- TypeScript
- Vitest

## License

MIT

# 🎯 Mini Vue3

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Vue](https://img.shields.io/badge/Vue-3.x-brightgreen?logo=vue.js)](https://vuejs.org/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

> 🚀 从零实现 Vue3 核心源码，深入理解响应式系统、虚拟DOM、组件系统、编译器等核心原理

## ✨ 特性

- 📦 **响应式系统** - 使用 Proxy + Reflect 实现，支持 reactive、ref、computed
- 🎨 **虚拟 DOM** - 完整的 VNode 创建和 diff 算法实现
- 🧩 **组件系统** - setup 函数、props、emit、slots 全支持
- 📝 **编译器** - 模板解析和代码生成
- 🔄 **调度器** - 异步批量更新机制
- 📖 **详细注释** - 每个函数都有完整的中文注释和示例

## 🏗️ 架构图

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Mini Vue3                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐          │
│   │   Compiler   │───▶│ Runtime-Core │───▶│ Runtime-DOM  │          │
│   │   编译器      │    │  运行时核心   │    │  DOM 运行时   │          │
│   └──────────────┘    └──────────────┘    └──────────────┘          │
│          │                   │                   │                   │
│          │                   │                   │                   │
│          ▼                   ▼                   ▼                   │
│   ┌──────────────────────────────────────────────────────┐          │
│   │                    Reactivity                         │          │
│   │                    响应式系统                          │          │
│   └──────────────────────────────────────────────────────┘          │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

## 📁 目录结构

```
mini-vue3/
├── src/
│   ├── reactivity/          # 响应式系统
│   │   ├── effect.ts        # 依赖收集与触发
│   │   ├── reactive.ts      # reactive/readonly 实现
│   │   ├── ref.ts           # ref/toRef/toRefs 实现
│   │   ├── computed.ts      # 计算属性
│   │   └── README.md        # 响应式原理说明
│   │
│   ├── runtime-core/        # 运行时核心
│   │   ├── vnode.ts         # 虚拟 DOM
│   │   ├── renderer.ts      # 渲染器（含 diff 算法）
│   │   ├── component.ts     # 组件系统
│   │   ├── scheduler.ts     # 调度器
│   │   ├── componentProps.ts
│   │   ├── componentEmits.ts
│   │   └── componentSlots.ts
│   │
│   ├── runtime-dom/         # DOM 运行时
│   │   └── index.ts         # DOM 操作封装
│   │
│   ├── compiler/            # 编译器
│   │   ├── parse.ts         # 模板解析
│   │   └── codegen.ts       # 代码生成
│   │
│   ├── shared/              # 共享工具
│   │   └── utils.ts
│   │
│   └── index.ts             # 主入口
│
├── __tests__/               # 单元测试
├── examples/                # 使用示例
└── README.md
```

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

### 构建

```bash
npm run build
```

### 运行测试

```bash
npm run test
```

## 📚 核心概念

### 1. 响应式系统

```typescript
import { reactive, ref, effect, computed } from 'mini-vue3'

// reactive - 创建响应式对象
const state = reactive({
  count: 0,
  user: { name: 'Vue' }
})

// ref - 创建响应式引用
const count = ref(0)

// effect - 副作用函数
effect(() => {
  console.log(`count is: ${state.count}`)
})

// computed - 计算属性
const double = computed(() => state.count * 2)

// 修改会触发 effect 重新执行
state.count++ // 打印: count is: 1
```

### 2. 虚拟 DOM

```typescript
import { h, Fragment } from 'mini-vue3'

// 创建元素 VNode
const vnode = h('div', { class: 'container' }, [
  h('h1', null, 'Hello'),
  h('p', null, 'World')
])

// 使用 Fragment
const list = h(Fragment, null, [
  h('li', null, 'Item 1'),
  h('li', null, 'Item 2')
])
```

### 3. 组件

```typescript
import { createApp, ref, h } from 'mini-vue3'

const Counter = {
  setup() {
    const count = ref(0)
    const increment = () => count.value++
    
    return { count, increment }
  },
  render(ctx) {
    return h('div', null, [
      h('span', null, `Count: ${ctx.count}`),
      h('button', { onClick: ctx.increment }, '+1')
    ])
  }
}

createApp(Counter).mount('#app')
```

### 4. 生命周期

```typescript
import { onMounted, onUpdated, onUnmounted } from 'mini-vue3'

const MyComponent = {
  setup() {
    onMounted(() => {
      console.log('组件已挂载')
    })
    
    onUpdated(() => {
      console.log('组件已更新')
    })
    
    onUnmounted(() => {
      console.log('组件已卸载')
    })
  }
}
```

## 🔬 技术亮点

### 1. Proxy 实现响应式

相比 Vue2 的 `Object.defineProperty`，Proxy 的优势：

| 特性 | Vue2 (defineProperty) | Vue3 (Proxy) |
|------|----------------------|--------------|
| 监听新增属性 | ❌ 需要 Vue.set | ✅ 自动监听 |
| 监听数组索引 | ❌ 需要特殊处理 | ✅ 自动监听 |
| 监听 delete | ❌ 不支持 | ✅ 支持 |
| 性能 | 需要递归遍历 | 懒代理，按需创建 |

### 2. 双端 Diff 算法

Vue3 使用快速 diff 算法：
1. 头部同步
2. 尾部同步
3. 新增/删除处理
4. 最长递增子序列优化移动

### 3. 组件更新优化

- **异步批量更新**：多次数据变化只触发一次更新
- **调度器**：使用微任务队列延迟执行
- **组件级别更新**：精确追踪依赖，只更新相关组件

## 📖 学习指南

建议按以下顺序学习源码：

1. **响应式系统** (`src/reactivity/`)
   - `effect.ts` - 理解依赖收集机制
   - `reactive.ts` - 理解 Proxy 代理
   - `ref.ts` - 理解值的响应式包装
   - `computed.ts` - 理解惰性计算和缓存

2. **虚拟 DOM** (`src/runtime-core/vnode.ts`)
   - VNode 结构设计
   - ShapeFlags 位运算优化

3. **渲染器** (`src/runtime-core/renderer.ts`)
   - patch 函数
   - diff 算法

4. **组件系统** (`src/runtime-core/component.ts`)
   - 组件实例创建
   - setup 执行
   - 代理机制

5. **编译器** (`src/compiler/`)
   - parse.ts - 模板解析
   - codegen.ts - 代码生成

## 🤝 参考资料

- [Vue3 官方源码](https://github.com/vuejs/core)
- [Vue Mastery - Vue 3 Reactivity](https://www.vuemastery.com/courses/vue-3-reactivity/)
- [霍春阳《Vue.js 设计与实现》](https://book.douban.com/subject/35768338/)

## 📄 License

[MIT](LICENSE)

---

⭐ 如果这个项目对你有帮助，请给一个 Star！
