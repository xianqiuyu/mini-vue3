/**
 * @file runtime.test.ts - 运行时测试
 * @description
 * 测试 VNode、渲染器等核心功能
 */

import { describe, it, expect } from 'vitest';
import {
  h,
  createVNode,
  createTextVNode,
  isVNode,
  isSameVNodeType,
  normalizeClass,
  normalizeStyle,
  Fragment,
  Text,
  ShapeFlags,
} from '../src/runtime-core/vnode';

describe('h / createVNode', () => {
  it('should create element vnode', () => {
    const vnode = h('div');

    expect(vnode.type).toBe('div');
    expect(vnode.shapeFlag & ShapeFlags.ELEMENT).toBeTruthy();
  });

  it('should create vnode with props', () => {
    const vnode = h('div', { id: 'app', class: 'container' });

    expect(vnode.props).toEqual({ id: 'app', class: 'container' });
  });

  it('should create vnode with text children', () => {
    const vnode = h('div', null, 'hello');

    expect(vnode.children).toBe('hello');
    expect(vnode.shapeFlag & ShapeFlags.TEXT_CHILDREN).toBeTruthy();
  });

  it('should create vnode with array children', () => {
    const vnode = h('div', null, [h('span'), h('span')]);

    expect(Array.isArray(vnode.children)).toBe(true);
    expect(vnode.shapeFlag & ShapeFlags.ARRAY_CHILDREN).toBeTruthy();
  });

  it('should set key from props', () => {
    const vnode = h('div', { key: 'myKey' });

    expect(vnode.key).toBe('myKey');
  });
});

describe('createTextVNode', () => {
  it('should create text vnode', () => {
    const vnode = createTextVNode('hello');

    expect(vnode.type).toBe(Text);
    expect(vnode.children).toBe('hello');
  });
});

describe('isVNode', () => {
  it('should return true for vnode', () => {
    const vnode = h('div');

    expect(isVNode(vnode)).toBe(true);
  });

  it('should return false for non-vnode', () => {
    expect(isVNode({})).toBe(false);
    expect(isVNode(null)).toBe(false);
    expect(isVNode('string')).toBe(false);
  });
});

describe('isSameVNodeType', () => {
  it('should return true for same type and key', () => {
    const n1 = h('div', { key: 'a' });
    const n2 = h('div', { key: 'a' });

    expect(isSameVNodeType(n1, n2)).toBe(true);
  });

  it('should return false for different type', () => {
    const n1 = h('div');
    const n2 = h('span');

    expect(isSameVNodeType(n1, n2)).toBe(false);
  });

  it('should return false for different key', () => {
    const n1 = h('div', { key: 'a' });
    const n2 = h('div', { key: 'b' });

    expect(isSameVNodeType(n1, n2)).toBe(false);
  });
});

describe('normalizeClass', () => {
  it('should normalize string class', () => {
    expect(normalizeClass('foo bar')).toBe('foo bar');
  });

  it('should normalize array class', () => {
    expect(normalizeClass(['foo', 'bar'])).toBe('foo bar');
  });

  it('should normalize object class', () => {
    expect(normalizeClass({ foo: true, bar: false, baz: true })).toBe(
      'foo baz'
    );
  });

  it('should normalize mixed class', () => {
    expect(normalizeClass(['foo', { bar: true, baz: false }])).toBe('foo bar');
  });
});

describe('normalizeStyle', () => {
  it('should return string style as-is', () => {
    expect(normalizeStyle('color: red')).toBe('color: red');
  });

  it('should normalize object style', () => {
    const result = normalizeStyle({ color: 'red', fontSize: '14px' });

    expect(result).toEqual({ color: 'red', fontSize: '14px' });
  });

  it('should normalize array style', () => {
    const result = normalizeStyle([{ color: 'red' }, { fontSize: '14px' }]);

    expect(result).toEqual({ color: 'red', fontSize: '14px' });
  });
});

describe('Fragment', () => {
  it('should create fragment vnode', () => {
    const vnode = h(Fragment, null, [h('span', null, '1'), h('span', null, '2')]);

    expect(vnode.type).toBe(Fragment);
  });
});
