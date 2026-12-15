import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';
import { computed, isReadonly, reactive, shallowReactive, shallowRef, watchEffect, type ComputedRef } from 'vue';
import {
  AIMarkdownStabilityPolicy as Policy,
  type AIMarkdownStabilityTable,
  sameEntries,
  useStableRecord,
  useStableValue,
} from './stable';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

type Options = { data?: { tags: string[] } | undefined; render: () => void; opaque: object };
const table: AIMarkdownStabilityTable<Options> = {
  data: Policy.DEEP_EQUAL,
  render: Policy.WARN_ONLY,
  opaque: Policy.PASS_THROUGH,
};

test('useStableValue suppresses actual downstream updates and does not invoke functions', () => {
  const callback = vi.fn();
  expect(useStableValue(callback).value).toBe(callback);
  const source = shallowRef({ nested: [{ pattern: /abc/i, callback }] });
  const stable = useStableValue(computed(() => source.value));
  expectTypeOf(stable).toEqualTypeOf<ComputedRef<typeof source.value>>();
  expect(isReadonly(stable)).toBe(true);
  const seen = vi.fn();
  const stop = watchEffect(() => seen(stable.value), { flush: 'sync' });
  const initial = source.value;
  source.value = { nested: [{ pattern: /abc/i, callback }] };
  expect(stable.value).toBe(initial);
  expect(seen).toHaveBeenCalledTimes(1);
  source.value = { nested: [{ pattern: /other/i, callback }] };
  expect(stable.value).toBe(source.value);
  expect(seen).toHaveBeenCalledTimes(2);
  stop();
  expect(callback).not.toHaveBeenCalled();
});

test('the policy table preserves record and field identities independently', () => {
  expect(Policy).toEqual({ DEEP_EQUAL: 'DEEP_EQUAL', WARN_ONLY: 'WARN_ONLY', PASS_THROUGH: 'PASS_THROUGH' });
  const first = { data: { tags: ['a'] }, render: vi.fn(), opaque: {} };
  expect(useStableRecord<Options>(first, table).value).toBe(first);
  const source = shallowRef<Options>(first);
  const stable = useStableRecord(source, table);
  expectTypeOf(stable).toEqualTypeOf<ComputedRef<Options>>();
  const seen = vi.fn();
  const stop = watchEffect(() => seen(stable.value), { flush: 'sync' });
  source.value = { ...first, data: { tags: ['a'] } };
  expect(stable.value).toBe(first);
  expect(seen).toHaveBeenCalledTimes(1);
  source.value = { ...source.value, render: vi.fn(), opaque: {} };
  expect(stable.value.data).toBe(first.data);
  expect(stable.value.render).toBe(source.value.render);
  expect(stable.value.opaque).toBe(source.value.opaque);
  expect(seen).toHaveBeenCalledTimes(2);
  source.value = { ...source.value, data: { tags: ['b'] } };
  expect(stable.value.data).toBe(source.value.data);
  expect(seen).toHaveBeenCalledTimes(3);
  stop();
});

test('useStableRecord tracks reactive fields even when the outer record is unchanged', () => {
  const source = shallowReactive<Options>({ render: vi.fn(), opaque: {} });
  const stable = useStableRecord(() => source, table);
  const empty = stable.value;
  source.data = { tags: [] };
  const populated = stable.value;
  expect(populated).not.toBe(empty);
  expect(populated.data).toBe(source.data);
  source.data = { tags: [] };
  expect(stable.value).toBe(populated);
  delete source.data;
  expect(stable.value.data).toBeUndefined();
  expect(stable.value).not.toBe(populated);
});

test.each(['development', 'production'])('warnings obey the threshold, window and cooldown in %s', (env) => {
  vi.stubEnv('NODE_ENV', env);
  vi.useFakeTimers();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const source = shallowRef(0);
  const stable = useStableRecord<Options>(
    () => ({
      data: { tags: [source.value ? 'b' : 'a'] },
      render: vi.fn(),
      opaque: {},
    }),
    table
  );
  const initial = stable.value;
  const flip = () => {
    source.value++;
    expect(stable.value.data).not.toBe(initial.data);
  };
  flip();
  flip();
  vi.advanceTimersByTime(10_001);
  flip();
  flip();
  expect(warn).not.toHaveBeenCalled();
  flip();
  if (env === 'development') {
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('`render` reference is changing'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('`data` is re-created'));
  }
  vi.advanceTimersByTime(4999);
  flip();
  expect(warn).toHaveBeenCalledTimes(env === 'development' ? 2 : 0);
  vi.advanceTimersByTime(1);
  flip();
  expect(warn).toHaveBeenCalledTimes(env === 'development' ? 4 : 0);
});

test.each([true, false])('a restored field observes nested edits (reactive parent: %s)', (reactiveParent) => {
  const data = () => (reactiveParent ? reactive({ tags: ['a'] }) : { tags: reactive(['a']) });
  const source = shallowReactive({ data: data() });
  const stable = useStableRecord(source, { data: Policy.DEEP_EQUAL });
  const first = stable.value;
  source.data = data();
  expect(stable.value).toBe(first);
  source.data.tags.push('b');
  expect(stable.value.data).toBe(source.data);
  expect(stable.value.data.tags).toEqual(['a', 'b']);
});

test('a record with a live getter snapshots the selected values', () => {
  const data = shallowRef({ id: 1 });
  const stable = useStableRecord(
    {
      get data() {
        return data.value;
      },
    },
    { data: Policy.DEEP_EQUAL }
  );
  const first = stable.value;
  data.value = { id: 1 };
  expect(stable.value).toBe(first);
  data.value = { id: 2 };
  expect(stable.value.data).toBe(data.value);
  expect(first.data.id).toBe(1);
});

test('component tables still compare each component by identity', () => {
  const component = { name: 'Code' };
  expect(sameEntries({ pre: component }, { pre: component })).toBe(true);
  expect(sameEntries({ pre: component }, { pre: { ...component } })).toBe(false);
});

test('the policy roster is fixed when the composable is created, including optional fields', () => {
  expectTypeOf<Omit<typeof table, 'data'>>().not.toExtend<typeof table>();
  const policies = { ...table };
  const source = shallowRef<Options>({ data: { tags: [] }, render: vi.fn(), opaque: {} });
  const stable = useStableRecord(source, policies);
  const first = stable.value;
  policies.data = Policy.PASS_THROUGH;
  source.value = { ...source.value, data: { tags: [] } };
  expect(stable.value).toBe(first);
});

test('equal cyclic inputs and nested collections keep their references', () => {
  const makeData = (id: number) => {
    const self: { next?: object } = {};
    self.next = self;
    return { self, entries: new Map([['ids', new Set([id])]]), at: new Date(100) };
  };
  const source = shallowRef(makeData(1));
  const stable = useStableValue(source);
  const record = useStableRecord(() => ({ data: source.value }), { data: Policy.DEEP_EQUAL });
  const first = stable.value;
  const options = record.value;
  source.value = makeData(1);
  expect(stable.value).toBe(first);
  expect(record.value).toBe(options);
  source.value = makeData(2);
  expect(stable.value).toBe(source.value);
  expect(record.value.data).toBe(source.value);
});
