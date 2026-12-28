// @vitest-environment jsdom
import {
  act,
  Activity,
  Component,
  Fragment,
  lazy,
  StrictMode,
  Suspense,
  use,
  useLayoutEffect,
  type ComponentType,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import AIMarkdown, {
  AIMarkdownDocuments,
  DefaultTypography,
  type AIMarkdownTypographyProps,
  type AIMarkdownTypographyComponent,
} from '..';
import { __internalGetContext } from './AIMarkdownDocuments';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const content = {
  a: 'Alpha[^a].\n\n[^a]: First note',
  b: 'Beta[^b] and shared[^shared].\n\n[^b]: Middle note\n\n[^shared]: Definition from b',
  c: 'Gamma[^c] and shared[^shared].\n\n[^c]: Last note\n\n[^shared]: Definition from c',
};
type Name = keyof typeof content;

function Chunk({
  name,
  text = content[name],
  typography,
}: {
  name: Name;
  text?: string;
  typography?: AIMarkdownTypographyComponent;
}) {
  return (
    <div data-chunk={name}>
      <AIMarkdown documentId="doc" content={text} Typography={typography} />
    </div>
  );
}

const render = (children: ReactNode) =>
  act(async () => root.render(<AIMarkdownDocuments>{children}</AIMarkdownDocuments>));
const three = (middle: ReactNode) => (
  <>
    <Chunk name="a" />
    {middle}
    <Chunk name="c" />
  </>
);
const activeMiddle = (visible: boolean) =>
  three(
    <Activity mode={visible ? 'visible' : 'hidden'}>
      <Chunk name="b" />
    </Activity>
  );

// Read marks per chunk so a back-link that lands on the wrong occurrence of "shared" fails too.
function expectDocument(...order: Name[]) {
  // Activity keeps a hidden chunk's last rendered HTML in the DOM.
  const visibleFooters = Array.from(container.querySelectorAll('section[data-footnotes]')).filter(
    (section) => section.closest<HTMLElement>('[data-chunk]')?.style.display !== 'none'
  );
  expect(visibleFooters).toHaveLength(1);
  const [footer] = visibleFooters;
  expect(footer?.closest('[data-chunk]')?.getAttribute('data-chunk')).toBe(order.at(-1));
  const labels = [...new Set(order.flatMap((name) => (name === 'a' ? [name] : [name, 'shared'])))];
  const items = Array.from(footer!.querySelectorAll('li'));
  const prefix = 'doc-user-content-';
  expect(items.map((item) => item.id)).toEqual(labels.map((label) => prefix + 'fn-' + label));
  const shared: Name[] = order.filter((name) => name !== 'a');
  for (const name of order) {
    const refs = Array.from(container.querySelectorAll(`[data-chunk="${name}"] [data-footnote-ref]`));
    const ownLabels = name === 'a' ? [name] : [name, 'shared'];
    expect(refs.map((ref) => ref.textContent)).toEqual(ownLabels.map((label) => String(labels.indexOf(label) + 1)));
    ownLabels.forEach((label, i) => {
      const item = items[labels.indexOf(label)];
      expect(refs[i].getAttribute('href')).toBe('#' + item.id);
      const occurrence = label === 'shared' ? shared.indexOf(name) : 0;
      const backrefs = item.querySelectorAll('[data-footnote-backref]');
      expect(backrefs).toHaveLength(label === 'shared' ? shared.length : 1);
      expect(refs[i].id).toBe(prefix + 'fnref-' + label + (occurrence ? '-' + (occurrence + 1) : ''));
      expect(backrefs[occurrence].getAttribute('href')).toBe('#' + refs[i].id);
    });
  }
  if (shared.length) {
    const definition = items[labels.indexOf('shared')].textContent;
    expect(definition).toContain('Definition from ' + shared[0]);
    if (shared[1]) expect(definition).not.toContain('Definition from ' + shared[1]);
  }
}

test('a hidden Activity leaves the document and returns to its page position', async () => {
  await render(activeMiddle(true));
  expectDocument('a', 'b', 'c');
  await render(activeMiddle(false));
  expectDocument('a', 'c');
  await render(activeMiddle(true));
  expectDocument('a', 'b', 'c');
});

test.each([true, false])(
  'a hidden chunk cannot capture the visible footnote target (initially visible=%s)',
  async (initiallyVisible) => {
    const page = (visible: boolean) => (
      <>
        <Activity mode={visible ? 'visible' : 'hidden'}>
          <Chunk name="b" />
        </Activity>
        <Chunk name="c" />
      </>
    );
    if (initiallyVisible) {
      await render(page(true));
      expectDocument('b', 'c');
    }
    await render(page(false));
    const visible = container.querySelector('[data-chunk="c"]')!;
    const ref = visible.querySelector('[data-footnote-ref][href$="-fn-shared"]')!;
    const id = ref.getAttribute('href')!.slice(1);
    expect(document.getElementById(id)).toBe(visible.querySelector('li[id$="-fn-shared"]'));
    expect(container.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
    expect(document.getElementById(ref.id)).toBe(ref);
    expect(container.querySelectorAll(`[id="${ref.id}"]`)).toHaveLength(1);
    await render(page(true));
    expectDocument('b', 'c');
  }
);

test('an initially hidden Activity joins the document in place', async () => {
  await render(activeMiddle(false));
  expectDocument('a', 'c');
  await render(activeMiddle(true));
  expectDocument('a', 'b', 'c');
});

test('revealing every old chunk together with a new sibling uses one document', async () => {
  const chunks = (visible: boolean, addFirst: boolean) => (
    <>
      {addFirst && <Chunk name="a" />}
      <Activity mode={visible ? 'visible' : 'hidden'}>
        <Chunk name="b" />
        <Chunk name="c" />
      </Activity>
    </>
  );
  await render(chunks(true, false));
  expectDocument('b', 'c');
  await render(chunks(false, false));
  await render(chunks(true, true));
  expectDocument('a', 'b', 'c');
});

test('conditionally remounting the middle chunk restores its footnotes', async () => {
  await render(three(<Chunk name="b" />));
  await render(three(null));
  expectDocument('a', 'c');
  await render(three(<Chunk name="b" />));
  expectDocument('a', 'b', 'c');
});

test('a regenerated middle chunk can start empty and then publish new definitions', async () => {
  await render(three(<Chunk key="original" name="b" />));
  await render(three(<Chunk key="regenerated" name="b" text="" />));
  expectDocument('a', 'c');
  await render(three(<Chunk key="regenerated" name="b" />));
  expectDocument('a', 'b', 'c');
});

function DivTypography({ children, ref }: AIMarkdownTypographyProps) {
  return <div ref={ref}>{children}</div>;
}

function ForwardTypography({ ref, ...props }: AIMarkdownTypographyProps) {
  return <DefaultTypography {...props} ref={ref} />;
}

function FragmentTypography({ children, ref }: AIMarkdownTypographyProps) {
  return (
    <>
      <header />
      <article ref={ref}>{children}</article>
    </>
  );
}

const mountLate = (middle: boolean, typography: AIMarkdownTypographyComponent) => (
  <>
    <Chunk name="a" typography={typography} />
    {middle && <Chunk name="b" typography={typography} />}
    <Chunk name="c" typography={typography} />
  </>
);

test.each([DivTypography, FragmentTypography, ForwardTypography])(
  'a custom %p anchors a late mount',
  async (typography) => {
    const warn = vi.spyOn(console, 'warn');
    await render(mountLate(false, typography));
    await render(mountLate(true, typography));
    expectDocument('a', 'b', 'c');
    expect(warn).not.toHaveBeenCalled();
  }
);

test('a typography without a ref warns once and falls back to mount order', async () => {
  const Typography = ({ children }: AIMarkdownTypographyProps) => <div>{children}</div>;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await render(mountLate(false, Typography));
  await render(mountLate(true, Typography));
  expectDocument('a', 'c', 'b');
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('registered without a DOM node'));
});

test('swapping to a ref-less typography drops the removed anchor and warns once', async () => {
  const NoRef = ({ children }: AIMarkdownTypographyProps) => <section>{children}</section>;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  let getAnchor: (() => unknown) | undefined;
  function Probe() {
    const registry = __internalGetContext()!.getRegistry('doc');
    useLayoutEffect(() => {
      const register = registry.registerChunk.bind(registry);
      vi.spyOn(registry, 'registerChunk').mockImplementation((...args) => {
        getAnchor = args[4];
        return register(...args);
      });
    }, [registry]);
    return null;
  }
  const page = (typography: AIMarkdownTypographyComponent) => (
    <>
      <Probe />
      <Chunk name="b" typography={typography} />
    </>
  );
  await render(page(DivTypography));
  const original = getAnchor;
  expect(original?.()).toBe(container.querySelector('[data-chunk]')!.firstElementChild);
  await render(page(NoRef));
  expect(getAnchor?.()).toBeNull();
  expect(original?.()).toBeNull();
  await render(page(DivTypography));
  await render(page(NoRef));
  expect(warn.mock.calls.filter(([message]) => String(message).includes('registered without a DOM node'))).toHaveLength(
    1
  );
});

test('Fragment typography warns once and falls back to mount order', async () => {
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  // React 19.3 gives Fragment a non-DOM ref. AIMarkdown passes only children
  // in this case, so keep the actual Fragment identity without its ref prop.
  const ChildrenOnlyFragment: ComponentType<PropsWithChildren> = Fragment;
  await render(mountLate(false, ChildrenOnlyFragment));
  await render(mountLate(true, ChildrenOnlyFragment));
  expect(error).not.toHaveBeenCalled();
  expectDocument('a', 'c', 'b');
  expect(warn).toHaveBeenCalledTimes(1);
});

test('a class component instance is treated as a missing DOM node', async () => {
  class Typography extends Component<AIMarkdownTypographyProps> {
    render() {
      return <div>{this.props.children}</div>;
    }
  }
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await render(mountLate(false, Typography));
  await render(mountLate(true, Typography));
  expectDocument('a', 'c', 'b');
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('registered without a DOM node'));
});

test('standalone and explicitly indexed chunks need no typography ref', async () => {
  const Typography = ({ children }: AIMarkdownTypographyProps) => <div>{children}</div>;
  const warn = vi.spyOn(console, 'warn');
  await act(async () => root.render(<Chunk name="a" typography={Typography} />));
  await render(<AIMarkdown documentId="doc" documentIndex={0} content={content.a} Typography={Typography} />);
  await render(<AIMarkdown content={content.a} Typography={Typography} />);
  expect(warn).not.toHaveBeenCalled();
});

test('StrictMode replay warns once for the same typography', async () => {
  const Typography = ({ children }: AIMarkdownTypographyProps) => <div>{children}</div>;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await act(async () =>
    root.render(
      <StrictMode>
        <AIMarkdownDocuments>
          <Chunk name="a" typography={Typography} />
        </AIMarkdownDocuments>
      </StrictMode>
    )
  );
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('registered without a DOM node'));
});

test('a middle Suspense boundary resolving last takes its page position', async () => {
  let resolve!: (module: { default: typeof Chunk }) => void;
  const pending = new Promise<{ default: typeof Chunk }>((done) => {
    resolve = done;
  });
  const LateChunk = lazy(() => pending);
  await render(
    three(
      <Suspense fallback="Waiting">
        <LateChunk name="b" />
      </Suspense>
    )
  );
  expectDocument('a', 'c');
  await act(async () => resolve({ default: Chunk }));
  expectDocument('a', 'b', 'c');
});

test('replacing a typography keeps its position when an earlier sibling mounts', async () => {
  const chunks = (middle: boolean, typography: AIMarkdownTypographyComponent) => (
    <>
      <Chunk name="a" />
      {middle && <Chunk name="b" />}
      <Chunk name="c" typography={typography} />
    </>
  );
  await render(chunks(false, DivTypography));
  await render(chunks(false, FragmentTypography));
  await render(chunks(true, FragmentTypography));
  expectDocument('a', 'b', 'c');
});

test('a displayed chunk keeps its page position when a sibling mounts during suspension', async () => {
  let pending: Promise<void> | undefined;
  let resolve!: () => void;
  function Gate() {
    if (pending) use(pending);
    return null;
  }
  const chunks = (last: boolean) => (
    <>
      <Chunk name="a" />
      <Suspense fallback="Waiting">
        <Gate />
        <Chunk name="b" />
      </Suspense>
      {last && <Chunk name="c" />}
    </>
  );
  await render(chunks(false));
  expectDocument('a', 'b');
  pending = new Promise<void>((done) => {
    resolve = done;
  });
  await render(chunks(false));
  expect(container.textContent).toContain('Waiting');
  await render(chunks(true));
  pending = undefined;
  await act(async () => resolve());
  expectDocument('a', 'b', 'c');
});

test.each([false, true])('keeps distinct footnote targets and bodies (coordinated=%s)', async (coordinated) => {
  const refs = 'A[^a%b] B[^a%25b] C[^a] D[^a-2] E[^a]';
  const defs = '[^a%b]: Alpha\n\n[^a%25b]: Beta\n\n[^a]: Gamma\n\n[^a-2]: Delta';
  if (coordinated) {
    await render(
      <>
        <Chunk name="a" text={refs} />
        <Chunk name="b" text={defs} />
      </>
    );
  } else {
    await act(async () => root.render(<AIMarkdown content={refs + '\n\n' + defs} />));
  }

  const marks = Array.from(container.querySelectorAll('a[data-footnote-ref]'));
  const items = Array.from(container.querySelectorAll('section[data-footnotes] li'));
  expect(items.map((item) => item.textContent?.trim().split(' ')[0])).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
  expect(new Set([...marks, ...items].map((node) => node.id)).size).toBe(9);
  expect(marks.map((mark) => mark.getAttribute('href'))).toEqual([0, 1, 2, 3, 2].map((i) => '#' + items[i].id));
  const backrefs = Array.from(container.querySelectorAll('a[data-footnote-backref]'));
  expect(backrefs.map((link) => link.getAttribute('href'))).toEqual([0, 1, 2, 4, 3].map((i) => '#' + marks[i].id));
});
