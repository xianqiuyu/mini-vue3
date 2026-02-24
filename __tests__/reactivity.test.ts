import { describe, it, expect } from "vitest";
import { reactive } from "../src/reactivity/reactive";
import { effect } from "../src/reactivity/effect";

describe("reactivity", () => {
  it("should track and trigger on property change", () => {
    const state = reactive({ count: 0 });
    let dummy = 0;

    effect(() => {
      dummy = state.count;
    });

    expect(dummy).toBe(0);
    state.count++;
    expect(dummy).toBe(1);
  });
});

/**
 * @file reactivity.test.ts - 响应式系统测试
 * @description
 * 测试 reactive、ref、effect、computed 等核心功能
 */

import { describe, it, expect, vi } from 'vitest';
import {
  reactive,
  ref,
  effect,
  computed,
  isReactive,
  isRef,
  toRaw,
  shallowReactive,
  readonly,
  isReadonly,
} from '../src/reactivity';

describe('reactive', () => {
  it('should make object reactive', () => {
    const original = { count: 0 };
    const observed = reactive(original);

    expect(observed).not.toBe(original);
    expect(isReactive(observed)).toBe(true);
    expect(isReactive(original)).toBe(false);
  });

  it('should trigger effect when reactive property changes', () => {
    const state = reactive({ count: 0 });
    let dummy;

    effect(() => {
      dummy = state.count;
    });

    expect(dummy).toBe(0);
    state.count++;
    expect(dummy).toBe(1);
  });

  it('should support nested objects', () => {
    const state = reactive({
      nested: {
        count: 0,
      },
    });
    let dummy;

    effect(() => {
      dummy = state.nested.count;
    });

    expect(dummy).toBe(0);
    state.nested.count++;
    expect(dummy).toBe(1);
  });

  it('should return same proxy for same object', () => {
    const original = { count: 0 };
    const observed1 = reactive(original);
    const observed2 = reactive(original);

    expect(observed1).toBe(observed2);
  });

  it('should return original object with toRaw', () => {
    const original = { count: 0 };
    const observed = reactive(original);

    expect(toRaw(observed)).toBe(original);
  });
});

describe('shallowReactive', () => {
  it('should not make nested objects reactive', () => {
    const state = shallowReactive({
      nested: {
        count: 0,
      },
    });

    expect(isReactive(state)).toBe(true);
    expect(isReactive(state.nested)).toBe(false);
  });
});

describe('readonly', () => {
  it('should make object readonly', () => {
    const original = { count: 0 };
    const observed = readonly(original);

    expect(isReadonly(observed)).toBe(true);
  });

  it('should warn when trying to set', () => {
    const original = { count: 0 };
    const observed = readonly(original);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    (observed as any).count = 1;

    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('ref', () => {
  it('should create reactive ref', () => {
    const count = ref(0);

    expect(isRef(count)).toBe(true);
    expect(count.value).toBe(0);
  });

  it('should trigger effect when ref changes', () => {
    const count = ref(0);
    let dummy;

    effect(() => {
      dummy = count.value;
    });

    expect(dummy).toBe(0);
    count.value++;
    expect(dummy).toBe(1);
  });

  it('should make nested objects reactive', () => {
    const state = ref({ count: 0 });
    let dummy;

    effect(() => {
      dummy = state.value.count;
    });

    expect(dummy).toBe(0);
    state.value.count++;
    expect(dummy).toBe(1);
  });
});

describe('effect', () => {
  it('should run effect immediately', () => {
    const fn = vi.fn();
    effect(fn);

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should support multiple effects', () => {
    const state = reactive({ count: 0 });
    let dummy1, dummy2;

    effect(() => {
      dummy1 = state.count;
    });

    effect(() => {
      dummy2 = state.count * 2;
    });

    expect(dummy1).toBe(0);
    expect(dummy2).toBe(0);

    state.count++;

    expect(dummy1).toBe(1);
    expect(dummy2).toBe(2);
  });

  it('should support scheduler', () => {
    const state = reactive({ count: 0 });
    const scheduler = vi.fn();
    let dummy;

    effect(
      () => {
        dummy = state.count;
      },
      { scheduler }
    );

    expect(dummy).toBe(0);
    expect(scheduler).not.toHaveBeenCalled();

    state.count++;

    expect(dummy).toBe(0); // effect 没有立即执行
    expect(scheduler).toHaveBeenCalledTimes(1);
  });

  it('should support lazy effect', () => {
    const state = reactive({ count: 0 });
    let dummy;

    const runner = effect(
      () => {
        dummy = state.count;
      },
      { lazy: true }
    );

    expect(dummy).toBeUndefined();

    runner();
    expect(dummy).toBe(0);
  });
});

describe('computed', () => {
  it('should compute value', () => {
    const state = reactive({ count: 1 });
    const double = computed(() => state.count * 2);

    expect(double.value).toBe(2);
  });

  it('should be lazy', () => {
    const getter = vi.fn(() => 1);
    const value = computed(getter);

    expect(getter).not.toHaveBeenCalled();

    // 访问时才计算
    value.value;
    expect(getter).toHaveBeenCalledTimes(1);

    // 再次访问，使用缓存
    value.value;
    expect(getter).toHaveBeenCalledTimes(1);
  });

  it('should update when dependency changes', () => {
    const state = reactive({ count: 1 });
    const double = computed(() => state.count * 2);

    expect(double.value).toBe(2);

    state.count = 2;
    expect(double.value).toBe(4);
  });

  it('should support setter', () => {
    const state = reactive({ count: 1 });
    const double = computed({
      get: () => state.count * 2,
      set: (val) => {
        state.count = val / 2;
      },
    });

    double.value = 10;
    expect(state.count).toBe(5);
    expect(double.value).toBe(10);
  });
});
