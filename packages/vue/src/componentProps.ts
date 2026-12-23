import {
  camelize,
  defineComponent,
  h,
  onServerPrefetch,
  type Component,
  type PropType,
  type VNode,
  type VNodeChild,
} from 'vue';

interface Bindings {
  attributes: Record<string, unknown>;
  values: Record<string, unknown>;
  children: () => VNodeChild;
}

/** `null`: the component takes every attribute as a prop (a functional
 * component with no `props` option; Vue then falls only class, style and
 * listeners through to its root). Otherwise the set of declared prop names,
 * collected across `props`, `extends` and `mixins` the way Vue normalizes
 * them. An async wrapper reports its resolved component's declaration and
 * nothing before it resolves. */
const declaredCache = new WeakMap<object, { props: unknown; declared: ReadonlySet<string> | null }>();
function collectDeclared(source: unknown, into: Set<string>, seen: Set<object>): void {
  if (!source || (typeof source !== 'object' && typeof source !== 'function') || seen.has(source)) return;
  seen.add(source);
  const options = source as {
    props?: unknown;
    extends?: unknown;
    mixins?: unknown;
    __asyncResolved?: unknown;
  };
  if (options.__asyncResolved) collectDeclared(options.__asyncResolved, into, seen);
  const props = options.props;
  if (Array.isArray(props)) {
    for (const name of props) if (typeof name === 'string') into.add(camelize(name));
  } else if (props && typeof props === 'object') {
    for (const name of Object.keys(props)) into.add(camelize(name));
  }
  collectDeclared(options.extends, into, seen);
  if (Array.isArray(options.mixins)) for (const mixin of options.mixins) collectDeclared(mixin, into, seen);
}
function declaredProps(component: object): ReadonlySet<string> | null {
  const options = component as { props?: unknown; __asyncResolved?: unknown };
  // Hot reload edits the definition in place.
  const cached = declaredCache.get(component);
  if (cached && cached.props === options.props) return cached.declared;
  let declared: ReadonlySet<string> | null;
  const functional = typeof component === 'function' && options.props === undefined;
  if (functional) declared = null;
  else {
    const set = new Set<string>();
    collectDeclared(component, set, new Set());
    declared = set;
  }
  // An unresolved async wrapper is not cached: its declaration is known
  // only once it has loaded.
  if (!('__asyncResolved' in options) || options.__asyncResolved) {
    declaredCache.set(component, { props: options.props, declared });
  }
  return declared;
}
function selectedProps(component: Component, values: Bindings['values']) {
  const declared = declaredProps(component);
  if (declared === null) return values;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(values)) if (declared.has(key)) result[key] = values[key];
  return result;
}

interface AsyncOverride {
  __asyncLoader: () => Promise<Component>;
  __asyncResolved?: Component;
}
// Patching on loader resolution would trigger a lazy wrapper before its hydration strategy.
const resolvedComponents = new WeakMap<object, Component>();
const asyncRenderers = new WeakMap<Component, Component>();

// Vue exposes no public resolution signal on a defineAsyncComponent wrapper.
// Use its shared loader and keep the original wrapper for loading and error UI.
function asyncRenderer(component: Component & AsyncOverride) {
  const existing = asyncRenderers.get(component);
  if (existing) return existing;
  const renderer = defineComponent({
    props: { bindings: { type: Object as PropType<Bindings>, required: true } },
    setup(props) {
      let pendingProps: Record<string, unknown> | undefined;
      const loaded = component.__asyncLoader().then(
        (inner) => {
          // Suspense and hydration can mount the inner component before our next render.
          // Fill the props forwarded by the pending wrapper before its loader continuation runs.
          if (pendingProps) Object.assign(pendingProps, selectedProps(inner, props.bindings.values));
          pendingProps = undefined;
          resolvedComponents.set(component, inner);
        },
        () => {} // The original wrapper handles the loader error.
      );
      // Register for warm loads too so Vue assigns the same useId prefix on hydration.
      onServerPrefetch(() => loaded);
      return () => {
        const { attributes, values, children } = props.bindings;
        const inner = resolvedComponents.get(component) ?? component.__asyncResolved;
        // What it declares is unknown until it loads. Follow every value until then.
        if (!inner) void { ...values };
        const forwarded = { ...attributes, ...(inner && selectedProps(inner, values)) };
        if (!inner) pendingProps = forwarded;
        return h(component, forwarded, { default: children });
      };
    },
  });
  asyncRenderers.set(component, renderer);
  return renderer;
}

// `streaming` and `metadata` change without the source. Read them in here, so
// only the component that declares them updates and its block keeps its nodes.
const LiveProps = defineComponent({
  props: {
    component: { type: [Object, Function] as PropType<Component>, required: true },
    bindings: { type: Object as PropType<Bindings>, required: true },
  },
  setup: (props) => () => {
    const { attributes, values, children } = props.bindings;
    return h(props.component, { ...attributes, ...selectedProps(props.component, values) }, { default: children });
  },
});
function declaresLiveProps(component: Component) {
  const declared = declaredProps(component);
  return declared === null || declared.has('streaming') || declared.has('metadata');
}

/** Only declared values should cross the component boundary. Vue passes
 * undeclared values to the component's root as HTML attributes. */
export function renderDeclaredComponent(
  component: Component,
  attributes: Bindings['attributes'],
  values: Bindings['values'],
  children: Bindings['children'],
  key?: string
): VNode {
  if ('__asyncLoader' in component && typeof component.__asyncLoader === 'function') {
    return h(asyncRenderer(component as Component & AsyncOverride), {
      bindings: { attributes, values, children },
      ...(key !== undefined && { key }),
    });
  }
  if ('streaming' in values && declaresLiveProps(component)) {
    return h(LiveProps, { component, bindings: { attributes, values, children }, ...(key !== undefined && { key }) });
  }
  const props = { ...attributes, ...selectedProps(component, values) };
  if (key !== undefined) props.key = key;
  return h(component, props, { default: children });
}
