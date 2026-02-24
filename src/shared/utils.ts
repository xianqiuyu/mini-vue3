/**
 * @file shared/utils.ts - 共享工具函数
 * @description
 * Vue3 内部使用的通用工具函数
 */

// ==================== 类型判断 ====================

/**
 * 判断是否是字符串
 */
export function isString(val: unknown): val is string {
  return typeof val === 'string';
}

/**
 * 判断是否是数字
 */
export function isNumber(val: unknown): val is number {
  return typeof val === 'number';
}

/**
 * 判断是否是布尔值
 */
export function isBoolean(val: unknown): val is boolean {
  return typeof val === 'boolean';
}

/**
 * 判断是否是函数
 */
export function isFunction(val: unknown): val is Function {
  return typeof val === 'function';
}

/**
 * 判断是否是数组
 */
export const isArray = Array.isArray;

/**
 * 判断是否是对象（不包括 null）
 */
export function isObject(val: unknown): val is Record<any, any> {
  return val !== null && typeof val === 'object';
}

/**
 * 判断是否是纯对象
 */
export function isPlainObject(val: unknown): val is object {
  return Object.prototype.toString.call(val) === '[object Object]';
}

/**
 * 判断是否是 Symbol
 */
export function isSymbol(val: unknown): val is symbol {
  return typeof val === 'symbol';
}

/**
 * 判断是否是 Promise
 */
export function isPromise<T = any>(val: unknown): val is Promise<T> {
  return (
    isObject(val) &&
    isFunction((val as any).then) &&
    isFunction((val as any).catch)
  );
}

// ==================== 字符串处理 ====================

/**
 * 将连字符命名转为驼峰命名
 * 
 * @example
 * ```ts
 * camelize('my-component') // 'myComponent'
 * ```
 */
export function camelize(str: string): string {
  return str.replace(/-(\w)/g, (_, c: string) => (c ? c.toUpperCase() : ''));
}

/**
 * 将驼峰命名转为连字符命名
 * 
 * @example
 * ```ts
 * hyphenate('myComponent') // 'my-component'
 * ```
 */
export function hyphenate(str: string): string {
  return str.replace(/\B([A-Z])/g, '-$1').toLowerCase();
}

/**
 * 首字母大写
 * 
 * @example
 * ```ts
 * capitalize('hello') // 'Hello'
 * ```
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * 将事件名转为 handler key
 * 
 * @example
 * ```ts
 * toHandlerKey('click') // 'onClick'
 * toHandlerKey('update') // 'onUpdate'
 * ```
 */
export function toHandlerKey(str: string): string {
  return str ? `on${capitalize(str)}` : '';
}

// ==================== 对象操作 ====================

/**
 * 判断对象是否有指定的自有属性
 */
export function hasOwn(
  obj: object,
  key: string | symbol
): key is keyof typeof obj {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * 判断两个值是否相同
 * 使用 Object.is 比较，可以正确处理 NaN
 */
export function isSame(a: unknown, b: unknown): boolean {
  return Object.is(a, b);
}

/**
 * 判断两个值是否变化
 */
export function hasChanged(value: unknown, oldValue: unknown): boolean {
  return !Object.is(value, oldValue);
}

/**
 * 合并对象
 */
export function extend<T extends object, U extends object>(
  a: T,
  b: U
): T & U {
  return Object.assign({}, a, b);
}

// ==================== 数组操作 ====================

/**
 * 从数组中移除元素
 */
export function remove<T>(arr: T[], el: T): void {
  const i = arr.indexOf(el);
  if (i > -1) {
    arr.splice(i, 1);
  }
}

/**
 * 执行数组中的所有函数
 */
export function invokeArrayFns(fns: Function[], arg?: any): void {
  for (let i = 0; i < fns.length; i++) {
    fns[i](arg);
  }
}

// ==================== 空对象与空数组 ====================

export const EMPTY_OBJ: { readonly [key: string]: any } = Object.freeze({});
export const EMPTY_ARR: readonly never[] = Object.freeze([]);

// ==================== NO 操作 ====================

export const NOOP = (): void => {};

export const NO = (): false => false;

// ==================== 开发模式 ====================

export const isDef = <T>(val: T): val is NonNullable<T> =>
  val !== undefined && val !== null;

// ==================== 原始值包装 ====================

const onRE = /^on[^a-z]/;

/**
 * 判断是否是事件监听器属性名
 */
export function isOn(key: string): boolean {
  return onRE.test(key);
}

/**
 * 判断是否是 model 监听器
 */
export function isModelListener(key: string): boolean {
  return key.startsWith('onUpdate:');
}
