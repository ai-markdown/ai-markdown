// @vitest-environment jsdom
import { sanitizeSchema, type RegistryController } from '@ai-markdown/engine';
import { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import AIMarkdownProvider from '../context';
import { AIMarkdownDocuments, __internalGetContext } from './AIMarkdownDocuments';
import { CrossChunkImage, CrossChunkLink, FootnoteSupNumber } from './crossChunkPlaceholders';
import { CrossChunkUrlContext, type CrossChunkUrlPolicy } from './crossChunkUrlContext';

test('each generated URL passes through the consuming policy once before public element overrides', () => {
  const calls: string[][] = [];
  const policy: CrossChunkUrlPolicy = {
    sanitizeSchema,
    urlTransform(url, key, node) {
      calls.push([node.tagName, key, url]);
      return '/proxy' + url;
    },
    components: {
      sup: ({ node, children }) => <sup data-tag={node?.tagName}>{children}</sup>,
      a: ({ node, href, children }) => (
        <span data-tag={node?.tagName} data-href={href}>
          {children}
        </span>
      ),
      img: ({ node, src, alt }) => (
        <span data-tag={node?.tagName} data-src={src}>
          {alt}
        </span>
      ),
    },
  };
  const html = renderToStaticMarkup(
    <AIMarkdownDocuments>
      <AIMarkdownProvider documentId="doc" streaming={false} fontSize="14px" variant="default" colorScheme="light">
        <CrossChunkUrlContext.Provider value={policy}>
          <FootnoteSupNumber label="注" localNumber="2" localOccurrence="2" />
          <CrossChunkLink label="own" referenceType="full" localUrl="#section">
            <em>text</em>
          </CrossChunkLink>
          <CrossChunkImage label="pic" referenceType="full" localUrl="/pic" alt="image" />
          <CrossChunkLink label="missing" referenceType="full">
            <em>plain</em>
          </CrossChunkLink>
        </CrossChunkUrlContext.Provider>
      </AIMarkdownProvider>
    </AIMarkdownDocuments>
  );
  expect(calls).toEqual([
    ['a', 'href', '#doc-user-content-fn-%E6%B3%A8'],
    ['a', 'href', '#doc-user-content-section'],
    ['img', 'src', '/pic'],
  ]);
  expect(html).toBe(
    '<sup data-tag="sup"><span data-tag="a" data-href="/proxy#doc-user-content-fn-%E6%B3%A8">2</span></sup>' +
      '<span data-tag="a" data-href="/proxy#doc-user-content-section"><em>text</em></span>' +
      '<span data-tag="img" data-src="/proxy/pic">image</span>[plain][missing]'
  );
});

test('label updates preserve mounted link children and unrelated labels do not repeat URL work', async () => {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined };
  const previous = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  const urlTransform = vi.fn((url: string) => url);
  const mount = vi.fn();
  const unmount = vi.fn();
  function Child() {
    useLayoutEffect(() => {
      mount();
      return () => {
        unmount();
      };
    }, []);
    return <em>child</em>;
  }
  let registry: RegistryController;
  let sym: symbol;
  function Source() {
    const context = __internalGetContext()!;
    useLayoutEffect(() => {
      registry = context.getRegistry('doc');
      sym = registry.allocateSymbol('source');
      return () => registry.releaseSymbol('source');
    }, [context]);
    return null;
  }
  const publish = (url: string | null, other: string) =>
    act(async () => {
      const linkDefs = new Map([['OTHER', { identifier: 'OTHER', url: other }]]);
      if (url !== null) linkDefs.set('KEY', { identifier: 'KEY', url });
      registry.contributeChunkData(sym, {
        defs: new Map(),
        refs: [],
        linkDefs,
        ownFootnoteLabels: new Set(),
        ownLinkLabels: new Set(linkDefs.keys()),
      });
    });
  try {
    await act(async () => {
      root.render(
        <AIMarkdownDocuments>
          <Source />
          <AIMarkdownProvider documentId="doc" streaming={false} fontSize="14px" variant="default" colorScheme="light">
            <CrossChunkUrlContext.Provider value={{ sanitizeSchema, urlTransform }}>
              <CrossChunkLink label="display" identifier="key" referenceType="full" localUrl="/local">
                <Child />
              </CrossChunkLink>
            </CrossChunkUrlContext.Provider>
          </AIMarkdownProvider>
        </AIMarkdownDocuments>
      );
    });
    const child = container.querySelector('em');
    expect(child).not.toBeNull();
    const href = () => container.querySelector('a')?.getAttribute('href');
    expect(href()).toBe('/local');
    await publish('/first', '/a');
    expect(href()).toBe('/first');
    await publish('/first', '/b');
    expect(urlTransform).toHaveBeenCalledTimes(2);
    await publish('/second', '/b');
    expect(href()).toBe('/second');
    await publish(null, '/b');
    expect(href()).toBe('/local');
    expect(urlTransform.mock.calls.map(([url]) => url)).toEqual(['/local', '/first', '/second', '/local']);
    expect(container.querySelector('em')).toBe(child);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(unmount).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    environment.IS_REACT_ACT_ENVIRONMENT = previous;
  }
  expect(unmount).toHaveBeenCalledTimes(1);
});
