// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
// Imported by package name, like the component itself, so both share one React context.
import { AIMarkdown } from '@ai-markdown/react';
import { MarkdownTable } from './table';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = container = undefined;
  vi.restoreAllMocks();
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else delete (navigator as { clipboard?: Clipboard }).clipboard;
});
const mount = async (content = '| a | b |\n|---|---|\n| 1 | x,y |') => {
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  root = createRoot(scope);
  await act(async () => root!.render(<AIMarkdown content={content} customComponents={{ table: MarkdownTable }} />));
  const [copy, download] = scope.querySelectorAll<HTMLButtonElement>('.aimd-toolbar button');
  return { scope, copy: copy!, download: download! };
};

test.each([
  [true, 'Table copied'],
  [false, 'Copy failed'],
])('copy writes tab-separated text and reports the outcome (succeeds: %s)', async (succeeds, message) => {
  const writeText = vi.fn((_text: string) => (succeeds ? Promise.resolve() : Promise.reject(new Error('denied'))));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const { scope, copy } = await mount('| a | b |\n|---|---|\n| 1 | x |');
  await act(async () => copy.click());
  expect(writeText).toHaveBeenCalledOnce();
  expect(writeText.mock.calls[0]).toEqual(['a\tb\r\n1\tx']);
  expect(scope.querySelector('[role="status"]')?.textContent).toBe(message);
});

test('download saves the table as UTF-8 CSV with a byte order mark', async () => {
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => (blobs.push(blob as Blob), 'blob:table'));
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  let saved: { href: string; download: string } | undefined;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved = { href: this.href, download: this.download };
  });
  const { download } = await mount();
  await act(async () => download.click());
  expect(saved).toEqual({ href: 'blob:table', download: 'table.csv' });
  expect(blobs[0]?.type).toBe('text/csv;charset=utf-8');
  expect(new Uint8Array(await blobs[0]!.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
  expect(await blobs[0]!.text()).toContain('a,b\r\n1,"x,y"');
  // The object URL is released once the download has started.
  await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:table'));
  // Revoking before the click would cancel the download.
  expect(click.mock.invocationCallOrder[0]!).toBeLessThan(revoke.mock.invocationCallOrder[0]!);
});
