// @vitest-environment jsdom
/**
 * Coordinated references resolve through private handlers. The same public
 * sup, a and img overrides apply to local and cross-chunk results.
 */
import { afterEach, beforeEach, expect, test } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import AIMarkdown, { AIMarkdownDocuments } from '../index';
import type { Components, ExtraProps, UrlTransform } from './markdown';

// `node` is stripped before spreading so the DOM element never receives a
// hast object as an attribute.
const customComponents: Components = {
  a: ({ node: _node, children, ...props }) => (
    <a data-custom="a" {...props}>
      {children}
    </a>
  ),
  img: ({ node: _node, ...props }) => <img data-custom="img" {...props} />,
  sup: ({ node, children }) => <sup data-custom={node?.tagName}>{children}</sup>,
};

let container: HTMLDivElement;
let root: Root;
const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined };
let previousActEnvironment: boolean | undefined;
beforeEach(() => {
  previousActEnvironment = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  environment.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
});

const definitions = [
  '[target]: https://example.com/target "Target title"',
  '[pic]: https://example.com/pic.png',
  '',
  'Local [inline](https://example.com/local) link.',
].join('\n');
const references = 'See [the **target**][target] and ![a picture][pic].';

test('customComponents a/img apply to cross-chunk references and to the local link', async () => {
  await act(async () => {
    root.render(
      <AIMarkdownDocuments>
        <div data-definition>
          <AIMarkdown documentId="custom" content={definitions} customComponents={customComponents} />
        </div>
        <div data-reference>
          <AIMarkdown documentId="custom" content={references} customComponents={customComponents} />
        </div>
      </AIMarkdownDocuments>
    );
  });

  const reference = container.querySelector('[data-reference]')!;
  const link = reference.querySelector('a');
  expect(link).not.toBeNull();
  expect(link!.getAttribute('data-custom')).toBe('a');
  expect(link!.getAttribute('href')).toBe('https://example.com/target');
  expect(link!.getAttribute('title')).toBe('Target title');
  // The already-rendered link children survive the override.
  expect(link!.innerHTML).toBe('the <strong>target</strong>');

  const image = reference.querySelector('img');
  expect(image).not.toBeNull();
  expect(image!.getAttribute('data-custom')).toBe('img');
  expect(image!.getAttribute('src')).toBe('https://example.com/pic.png');
  expect(image!.getAttribute('alt')).toBe('a picture');

  const local = container.querySelector('[data-definition] a');
  expect(local).not.toBeNull();
  expect(local!.getAttribute('data-custom')).toBe('a');
  expect(local!.getAttribute('href')).toBe('https://example.com/local');
});

test('customComponents a/img apply on the localUrl fallback (registry not yet populated)', () => {
  // A server render never runs effects, so the registry stays empty and the
  // placeholders render from the definition the chunk itself carries.
  const content = ['[own]: https://example.com/own "Own"', '', '[text][own] ![alt][own]'].join('\n');
  const html = renderToString(
    <AIMarkdownDocuments>
      <AIMarkdown documentId="fallback" content={content} customComponents={customComponents} />
    </AIMarkdownDocuments>
  );
  expect(html).toContain('data-custom="a"');
  expect(html).toContain('href="https://example.com/own"');
  expect(html).toContain('>text</a>');
  expect(html).toContain('data-custom="img"');
  expect(html).toContain('src="https://example.com/own"');
  expect(html).toContain('alt="alt"');
});

// JavaScript callers can supply keys outside JSX.IntrinsicElements.
function untypedOverrides() {
  const intercepted: string[] = [];
  function Intercept({ node }: ExtraProps) {
    intercepted.push(node!.tagName);
    return null;
  }
  const components = {
    ...customComponents,
    'footnote-sup': Intercept,
    'cross-chunk-link': Intercept,
    'cross-chunk-image': Intercept,
  };
  return { components, intercepted };
}

const documentRefs = references + ' Note[^n].';
const documentDefs = '[target]: /target\n[pic]: /pic.png\n\n[^n]: First note';

const proxy = (url: string) => (url.startsWith('#') ? url : '/proxy' + url);

function expectResolved(scope: Element, prefix = 'private-user-content-') {
  const link = scope.querySelector('a[data-custom="a"][href="/proxy/target"]');
  expect(link?.innerHTML).toBe('the <strong>target</strong>');
  const image = scope.querySelector('img[data-custom="img"][src="/proxy/pic.png"]');
  expect(image?.getAttribute('alt')).toBe('a picture');
  const mark = scope.querySelector('sup[data-custom="sup"] > a[data-custom="a"][data-footnote-ref]');
  expect(mark?.textContent).toBe('1');
  expect(mark?.id).toBe(prefix + 'fnref-n');
  expect(mark?.getAttribute('href')).toBe('#' + prefix + 'fn-n');
  expect(scope.querySelector(`li[id="${prefix}fn-n"]`)?.textContent).toContain('First note');
  expect(scope.querySelector('a[data-footnote-backref]')?.getAttribute('href')).toBe('#' + mark?.id);
}

test.each([true, false])('SSR reserves private tags and transforms each final URL once (blockMemo=%s)', (blockMemo) => {
  const { components, intercepted } = untypedOverrides();
  const calls: string[] = [];
  const urlTransform: UrlTransform = (url, key, node) => {
    calls.push([node.tagName, key, url].join(' '));
    return proxy(url);
  };
  const output = document.createElement('div');
  output.innerHTML = renderToString(
    <AIMarkdownDocuments>
      <AIMarkdown
        documentId="private"
        blockMemo={blockMemo}
        content={documentRefs + '\n\n' + documentDefs}
        customComponents={components}
        urlTransform={urlTransform}
      />
    </AIMarkdownDocuments>
  );
  expect(intercepted).toEqual([]);
  const prefix = blockMemo
    ? output.querySelector('li')?.id.match(/^(private-user-content-chunk-.+-)fn-n$/)?.[1]
    : 'private-user-content-';
  expect(prefix).toBeDefined();
  expectResolved(output, prefix);
  expect(calls.sort()).toEqual([
    `a href #${prefix}fn-n`,
    `a href #${prefix}fnref-n`,
    'a href /target',
    'img src /pic.png',
  ]);
});

test('late and withdrawn definitions still reach internal handlers with untyped overrides', async () => {
  const { components, intercepted } = untypedOverrides();
  const render = (content: string) =>
    act(async () => {
      root.render(
        <AIMarkdownDocuments>
          <AIMarkdown documentId="private" content={content} />
          <div data-reference>
            <AIMarkdown
              documentId="private"
              content={documentRefs}
              customComponents={components}
              urlTransform={proxy}
            />
          </div>
        </AIMarkdownDocuments>
      );
    });
  function expectUnresolved() {
    const scope = container.querySelector('[data-reference]')!;
    expect(scope.querySelector('a, img, sup, [data-footnotes]')).toBeNull();
    expect(scope.textContent).toContain('See [the target][target] and ![a picture][pic]. Note[^n].');
  }
  await render('');
  expectUnresolved();
  await render(documentDefs);
  expect(intercepted).toEqual([]);
  expectResolved(container.querySelector('[data-reference]')!);
  await render('');
  expectUnresolved();
  expect(intercepted).toEqual([]);
});
