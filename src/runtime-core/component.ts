/**
 * @file component.ts - 组件系统
 * @description
 * Vue3 组件系统的核心实现，包括：
 * 1. 组件实例的创建
 * 2. setup 函数的执行
 * 3. props 和 emit 的处理
 * 4. 组件代理（实现 this 访问）
 * 
 * 组件实例的生命周期：
 * 创建实例 -> setup -> 挂载 -> 更新 -> 卸载
 */

import { reactive, proxyRefs } from '../reactivity';
import { VNode, ShapeFlags } from './vnode';
import { emit } from './componentEmits';
import { initProps } from './componentProps';
import { initSlots } from './componentSlots';

// ==================== 类型定义 ====================

/**
 * 组件实例类型
 */
export interface ComponentInstance {
  /** 组件的唯一标识 */
  uid: number;
  /** 组件的 VNode */
  vnode: VNode;
  /** 组件类型（组件选项对象） */
  type: any;
  /** 父组件实例 */
  parent: ComponentInstance | null;
  /** 组件代理对象（用于 render 函数中的 this） */
  proxy: any;
  /** 组件属性 */
  props: Record<string, any>;
  /** 组件属性定义 */
  propsOptions: Record<string, any>;
  /** 非 props 的属性 */
  attrs: Record<string, any>;
  /** 插槽 */
  slots: Record<string, any>;
  /** setup 返回的状态 */
  setupState: Record<string, any>;
  /** 组件渲染上下文 */
  ctx: Record<string, any>;
  /** 渲染函数 */
  render: Function | null;
  /** 子树 VNode */
  subTree: VNode | null;
  /** 下一个待更新的 VNode */
  next: VNode | null;
  /** 更新函数 */
  update: Function | null;
  /** emit 函数 */
  emit: (event: string, ...args: any[]) => void;
  /** 是否已挂载 */
  isMounted: boolean;
  /** 是否已卸载 */
  isUnmounted: boolean;
  /** provides（依赖注入） */
  provides: Record<string | symbol, any>;
  /** 生命周期钩子 */
  bc: Function[] | null; // beforeCreate
  c: Function[] | null; // created
  bm: Function[] | null; // beforeMount
  m: Function[] | null; // mounted
  bu: Function[] | null; // beforeUpdate
  u: Function[] | null; // updated
  bum: Function[] | null; // beforeUnmount
  um: Function[] | null; // unmounted
}

// ==================== 全局变量 ====================

/** 组件实例计数器 */
let uid = 0;

/** 当前正在处理的组件实例 */
export let currentInstance: ComponentInstance | null = null;

/**
 * 设置当前组件实例
 * 在 setup 执行期间调用
 */
export function setCurrentInstance(instance: ComponentInstance | null): void {
  currentInstance = instance;
}

/**
 * 获取当前组件实例
 * 用于 composition API 中获取组件上下文
 */
export function getCurrentInstance(): ComponentInstance | null {
  return currentInstance;
}

// ==================== 组件实例创建 ====================

/**
 * 创建组件实例
 * 
 * @description
 * 组件实例包含了组件运行时需要的所有信息：
 * - vnode: 组件的虚拟节点
 * - type: 组件选项对象
 * - props: 组件属性
 * - slots: 插槽
 * - setupState: setup 返回的状态
 * - render: 渲染函数
 * 
 * @param vnode - 组件 VNode
 * @param parent - 父组件实例
 */
export function createComponentInstance(
  vnode: VNode,
  parent: ComponentInstance | null
): ComponentInstance {
  const type = vnode.type as any;

  const instance: ComponentInstance = {
    uid: uid++,
    vnode,
    type,
    parent,
    proxy: null,
    props: {},
    propsOptions: type.props || {},
    attrs: {},
    slots: {},
    setupState: {},
    ctx: {},
    render: null,
    subTree: null,
    next: null,
    update: null,
    emit: null as any,
    isMounted: false,
    isUnmounted: false,
    // 继承父组件的 provides
    provides: parent ? parent.provides : Object.create(null),
    // 生命周期钩子
    bc: null,
    c: null,
    bm: null,
    m: null,
    bu: null,
    u: null,
    bum: null,
    um: null,
  };

  // 创建 emit 函数，绑定当前实例
  instance.emit = emit.bind(null, instance);

  // 设置上下文
  instance.ctx = { _: instance };

  return instance;
}

// ==================== 组件设置 ====================

/**
 * 设置组件
 * 
 * @description
 * 组件设置的流程：
 * 1. 初始化 props
 * 2. 初始化 slots
 * 3. 执行 setup（如果有）
 * 4. 处理 setup 返回值
 * 5. 完成渲染函数的设置
 */
export function setupComponent(instance: ComponentInstance): void {
  const { props, children } = instance.vnode;

  // 1. 初始化 props
  initProps(instance, props);

  // 2. 初始化 slots
  initSlots(instance, children);

  // 3. 设置有状态组件
  setupStatefulComponent(instance);
}

/**
 * 设置有状态组件
 */
function setupStatefulComponent(instance: ComponentInstance): void {
  const Component = instance.type;

  // 创建组件代理
  // 这个代理允许在 render 函数中通过 this 访问各种数据
  instance.proxy = new Proxy(instance.ctx, PublicInstanceProxyHandlers);

  // 执行 setup
  const { setup } = Component;
  if (setup) {
    // 设置当前实例，以便 setup 中可以使用 composition API
    setCurrentInstance(instance);

    // 创建 setup 上下文
    const setupContext = createSetupContext(instance);

    // 执行 setup 函数
    // setup(props, context) 的两个参数
    const setupResult = setup(instance.props, setupContext);

    // 重置当前实例
    setCurrentInstance(null);

    // 处理 setup 返回值
    handleSetupResult(instance, setupResult);
  } else {
    // 没有 setup，直接完成设置
    finishComponentSetup(instance);
  }
}

/**
 * 创建 setup 上下文
 * 
 * @description
 * setup 的第二个参数，包含：
 * - attrs: 非 props 的属性
 * - slots: 插槽
 * - emit: 触发事件
 * - expose: 暴露公共属性
 */
function createSetupContext(instance: ComponentInstance) {
  return {
    attrs: instance.attrs,
    slots: instance.slots,
    emit: instance.emit,
    expose: (exposed: Record<string, any>) => {
      instance.exposed = exposed;
    },
  };
}

/**
 * 处理 setup 返回值
 * 
 * @description
 * setup 可以返回两种类型：
 * 1. 函数：作为 render 函数
 * 2. 对象：暴露给模板的数据
 */
function handleSetupResult(
  instance: ComponentInstance,
  setupResult: unknown
): void {
  if (typeof setupResult === 'function') {
    // 返回 render 函数
    instance.render = setupResult as Function;
  } else if (typeof setupResult === 'object' && setupResult !== null) {
    // 返回数据对象
    // 使用 proxyRefs 自动解包 ref
    instance.setupState = proxyRefs(setupResult as Record<string, any>);
  }

  finishComponentSetup(instance);
}

/**
 * 完成组件设置
 */
function finishComponentSetup(instance: ComponentInstance): void {
  const Component = instance.type;

  // 如果没有 render 函数，从组件选项中获取
  if (!instance.render) {
    if (Component.render) {
      instance.render = Component.render;
    } else if (Component.template) {
      // 如果有 template，需要编译
      // 这里简化处理，实际需要调用编译器
      console.warn('Template compilation is not supported in runtime-only build');
    }
  }
}

// ==================== 组件代理处理器 ====================

/**
 * 组件公共实例代理处理器
 * 
 * @description
 * 这个代理让我们可以在 render 函数中通过 this 访问：
 * - setupState: setup 返回的数据
 * - props: 组件属性
 * - $el: 根元素
 * - $slots: 插槽
 * - $emit: 触发事件
 */
const PublicInstanceProxyHandlers: ProxyHandler<any> = {
  get({ _: instance }: { _: ComponentInstance }, key: string) {
    const { setupState, props, slots } = instance;

    // 优先从 setupState 中获取
    if (key in setupState) {
      return setupState[key];
    }
    // 然后从 props 中获取
    else if (key in props) {
      return props[key];
    }

    // 处理特殊属性
    switch (key) {
      case '$el':
        return instance.vnode.el;
      case '$slots':
        return slots;
      case '$props':
        return props;
      case '$attrs':
        return instance.attrs;
      case '$emit':
        return instance.emit;
      case '$parent':
        return instance.parent?.proxy;
      case '$root':
        return getRootInstance(instance).proxy;
      case '$data':
        return instance.setupState;
    }

    // 返回 undefined
    return undefined;
  },

  set({ _: instance }: { _: ComponentInstance }, key: string, value: any): boolean {
    const { setupState, props } = instance;

    if (key in setupState) {
      setupState[key] = value;
      return true;
    } else if (key in props) {
      console.warn(`Attempting to mutate prop "${key}". Props are readonly.`);
      return false;
    }

    return true;
  },

  has({ _: instance }: { _: ComponentInstance }, key: string): boolean {
    const { setupState, props } = instance;
    return key in setupState || key in props;
  },
};

/**
 * 获取根组件实例
 */
function getRootInstance(instance: ComponentInstance): ComponentInstance {
  let root = instance;
  while (root.parent) {
    root = root.parent;
  }
  return root;
}

// ==================== 生命周期钩子 ====================

/**
 * 生命周期钩子类型
 */
type LifecycleHook = Function[] | null;

/**
 * 创建生命周期钩子注册函数
 */
function createHook(lifecycle: keyof ComponentInstance) {
  return (hook: Function, target: ComponentInstance | null = currentInstance) => {
    if (target) {
      const hooks = (target[lifecycle] as LifecycleHook) || [];
      hooks.push(hook);
      (target as any)[lifecycle] = hooks;
    } else {
      console.warn(
        `${lifecycle} is called when there is no active component instance.`
      );
    }
  };
}

// 导出生命周期钩子注册函数
export const onBeforeMount = createHook('bm');
export const onMounted = createHook('m');
export const onBeforeUpdate = createHook('bu');
export const onUpdated = createHook('u');
export const onBeforeUnmount = createHook('bum');
export const onUnmounted = createHook('um');

// 扩展实例类型
declare module './component' {
  interface ComponentInstance {
    exposed?: Record<string, any>;
  }
}
