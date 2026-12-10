// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MantineProvider } from '@mantine/core';
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '../../MantineAIMarkdown';
import MantineTypography from './MantineTypography';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const render = (children: ReactNode) =>
  act(async () => root.render(<MantineProvider forceColorScheme="light">{children}</MantineProvider>));

test('forwards its ref to the Mantine typography root', async () => {
  const ref = vi.fn();
  await render(
    <MantineTypography ref={ref} fontSize="14px" variant="default" colorScheme="light">
      <span>Body</span>
    </MantineTypography>
  );
  const element = container.querySelector('span')!.parentElement!;
  expect(element.classList.contains('mantine-Typography-root')).toBe(true);
  expect(ref).toHaveBeenCalledWith(element);
});

test('a late-mounted Mantine chunk gets its page position without a typography warning', async () => {
  const warn = vi.spyOn(console, 'warn');
  const chunks = (first: boolean) => (
    <AIMarkdownDocuments>
      {first && <MantineAIMarkdown documentId="doc" content={'First[^a].\n\n[^a]: First note'} />}
      <div data-last>
        <MantineAIMarkdown documentId="doc" content={'Last[^b].\n\n[^b]: Last note'} />
      </div>
    </AIMarkdownDocuments>
  );
  await render(chunks(false));
  await render(chunks(true));
  expect(Array.from(container.querySelectorAll('[data-footnote-ref]'), (el) => el.textContent)).toEqual(['1', '2']);
  expect(container.querySelectorAll('section[data-footnotes]')).toHaveLength(1);
  expect(container.querySelector('[data-last] section[data-footnotes]')).not.toBeNull();
  expect(warn).not.toHaveBeenCalled();
});
