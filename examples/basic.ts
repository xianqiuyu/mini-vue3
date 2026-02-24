import { reactive } from "../src/reactivity/reactive";
import { effect } from "../src/reactivity/effect";
import { h } from "../src/runtime-core/vnode";
import { renderer } from "../src/runtime-core/renderer";

/**
 * mini-vue3 使用示例：
 * - 创建一个响应式 state
 * - 使用 effect 做依赖收集
 * - 使用极简渲染器把虚拟 DOM 渲染到页面
 */

const state = reactive({ count: 0 });

// 打印日志，证明响应式生效
effect(() => {
  console.log("count changed:", state.count);
});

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

// 每秒自增一次
setInterval(() => {
  state.count++;
}, 1000);

