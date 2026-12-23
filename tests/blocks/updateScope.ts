import { expect, test } from 'vitest';

/** Props of one mounted renderer. `key` identifies it among its siblings. */
export interface Chunk {
  key: string;
  content: string;
  documentId?: string;
  /** Pass the same components in a new object. */
  freshComponents?: boolean;
  /** Define the components again with the same contents. */
  freshDefinitions?: boolean;
  [prop: string]: unknown;
}

export interface View {
  container: HTMLElement;
  render(chunks: Chunk[]): Promise<void>;
  unmount(): void;
}

export interface Counter {
  renders: number;
  mounts: number;
}

interface Scenario {
  name: string;
  before: Chunk[];
  after: Chunk[];
  /** Mount the chunks in one documents wrapper. */
  documents?: boolean;
}

const N = 12;
const list = (line: (i: number) => string) => Array.from({ length: N }, (_, i) => line(i)).join('\n\n');
const plain = list((i) => `Para ${i} is **bold**.`);
const cites = list((i) => (i % 6 ? `Para ${i}.` : `Para ${i} cites [k${i}].`));
const links = list((i) => `Para ${i} has [a link](/u${i}).`);
const one = (content: string, props: Record<string, unknown> = {}): Chunk[] => [
  { key: 'a', documentId: 'doc', content, streaming: true, ...props },
];
const two = (first: string, second: string): Chunk[] => [
  { key: 'a', documentId: 'doc', content: first, streaming: true },
  { key: 'b', documentId: 'doc', content: second, streaming: true },
];
const later = `${plain}\n\nsee [k] and [^m]\n\n[^m]: mine`;
const proxy = (url: string) => `https://a.test${url}`;
const otherProxy = (url: string) => `https://b.test${url}`;

const scenarios: Scenario[] = [
  { name: 'append to the last block', before: one(plain), after: one(plain + ' more') },
  { name: 'append a block', before: one(plain), after: one(plain + '\n\nNew.') },
  {
    name: 'edit a block in place',
    before: one(plain),
    after: one(plain.replace('Para 5 is', 'PARA 5 is')),
  },
  {
    name: 'edit a block and move the rest',
    before: one(plain),
    after: one(plain.replace('Para 5 is', 'Para 5 now is')),
  },
  {
    name: 'remove the last block',
    before: one(plain),
    after: one(plain.slice(0, plain.lastIndexOf('\n\n'))),
  },
  {
    // One component is mapped to both tags. It mounts again all the same.
    name: 'a paragraph becomes a heading',
    before: one(`${plain}\n\nTitle`),
    after: one(`${plain}\n\nTitle\n---`),
  },
  { name: 'define a cited link', before: one(cites), after: one(cites + '\n\n[k6]: /k') },
  { name: 'define an uncited link', before: one(cites), after: one(cites + '\n\n[zz]: /z') },
  { name: 'extend a cited url', before: one(cites + '\n\n[k6]: /k'), after: one(cites + '\n\n[k6]: /kk') },
  { name: 'add a footnote', before: one(plain), after: one(plain + '\n\nnote[^1]\n\n[^1]: body') },
  {
    name: 'append with a url transform',
    before: one(links, { urlTransform: proxy }),
    after: one(links + ' more', { urlTransform: proxy }),
  },
  {
    name: 'edit with a url transform',
    before: one(links, { urlTransform: proxy }),
    after: one(links.replace('Para 5 has', 'PARA 5 has'), { urlTransform: proxy }),
  },
  {
    name: 'replace the url transform',
    before: one(links, { urlTransform: proxy }),
    after: one(links, { urlTransform: otherProxy }),
  },
  { name: 'end the stream', before: one(plain), after: one(plain, { streaming: false }) },
  {
    name: 'equal metadata',
    before: one(plain, { metadata: { a: 1 } }),
    after: one(plain, { metadata: { a: 1 } }),
  },
  { name: 'new metadata', before: one(plain, { metadata: { a: 1 } }), after: one(plain, { metadata: { a: 2 } }) },
  { name: 'equal components', before: one(plain), after: one(plain, { freshComponents: true }) },
  {
    name: 'equal component definitions',
    before: one(plain, { freshDefinitions: true }),
    after: one(plain, { freshDefinitions: true }),
  },
  { name: 'font size', before: one(plain), after: one(plain, { fontSize: '20px' }) },
  { name: 'color scheme', before: one(plain), after: one(plain, { colorScheme: 'dark' }) },
  {
    name: 'accessibility labels',
    before: one(plain),
    after: one(plain, { accessibilityLabels: { footnotes: 'Notes' } }),
  },
  {
    name: 'documents: another chunk defines an uncited link',
    documents: true,
    before: two('x', later),
    after: two('x\n\n[zz]: /z', later),
  },
  {
    name: 'documents: an earlier chunk adds a footnote',
    documents: true,
    before: two('x', later),
    after: two('x[^q]\n\n[^q]: note', later),
  },
  {
    name: 'documents: an earlier chunk cites the same footnote',
    documents: true,
    before: two('x', later),
    after: two('x[^m]', later),
  },
  {
    name: 'documents: a later chunk cites the same footnote',
    documents: true,
    before: two(later, 'x'),
    after: two(later, 'x[^m]'),
  },
  {
    name: 'documents: another chunk defines a cited link',
    documents: true,
    before: two('x', later),
    after: two('x\n\n[k]: /k', later),
  },
  { name: 'documents: append', documents: true, before: two('x', later), after: two('x', later + ' too') },
  {
    name: 'documents: another chunk appends prose',
    documents: true,
    before: two('x', later),
    after: two('x y z', later),
  },
];

/** What the reader gets, without the differences between DOM writers: comment
 * anchors, attribute order and inline style syntax. */
export function visibleMarkup(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const attributes = Array.from(element.attributes)
    .filter(({ name }) => name !== 'style')
    .map(({ name, value }) => ` ${name}=${JSON.stringify(value)}`)
    .sort()
    .join('');
  const tag = element.tagName.toLowerCase();
  return `<${tag}${attributes}>${Array.from(element.childNodes, visibleMarkup).join('')}</${tag}>`;
}

/** How much each update renders again, and the result. Both adapters write the
 * same file: which blocks an update reaches is part of the shared contract.
 * `counter` counts the components mapped to `p`, `h2` and `sup`. */
export function updateScopeTests(mount: (documents: boolean) => View, counter: Counter) {
  test('every adapter renders the same blocks again', async () => {
    const report: string[] = [];
    for (const { name, documents = false, before, after } of scenarios) {
      const view = mount(documents);
      try {
        await view.render(before);
        counter.renders = counter.mounts = 0;
        await view.render(after);
        report.push(
          `${name}\n${counter.renders} rendered, ${counter.mounts} mounted\n` +
            `font size ${view.container.querySelector<HTMLElement>('[style*="font-size"]')?.style.fontSize}\n` +
            Array.from(view.container.childNodes, visibleMarkup).filter(Boolean).join('\n')
        );
      } finally {
        view.unmount();
      }
    }
    await expect(report.join('\n\n---\n\n') + '\n').toMatchFileSnapshot(
      `${import.meta.dirname}/updateScope.snapshot.txt`
    );
  });
}
