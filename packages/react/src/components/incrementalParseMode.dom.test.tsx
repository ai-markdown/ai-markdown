// @vitest-environment jsdom
/**
 * `incrementalParse` reaches the pipeline session as given on the client:
 * `'conservative'` must arrive as `'conservative'` (the session maps it to
 * the engine's L4 reference rule), not collapse to a boolean on the way.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { IncrementalParseMode } from '@ai-markdown/core';
import AIMarkdown from '..';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const modes: IncrementalParseMode[] = [];
vi.mock('@ai-markdown/core', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@ai-markdown/core')>();
  return {
    ...mod,
    createPipelineSession: () => {
      const session = mod.createPipelineSession();
      const parse = session.parse.bind(session);
      session.parse = (input) => {
        modes.push(input.incrementalParse);
        return parse(input);
      };
      return session;
    },
  };
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  modes.length = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

test.each([true, 'conservative', false] as const)('incrementalParse=%s reaches the session', async (mode) => {
  await act(async () => root.render(<AIMarkdown content={'Cites [1].\n\nMore.'} incrementalParse={mode} />));
  expect(modes.length).toBeGreaterThan(0);
  expect(new Set(modes)).toEqual(new Set([mode]));
  expect(container.textContent).toContain('Cites [1].');
});

test.each([false, true])('renders indented commands verbatim (streaming=%s)', async (streaming) => {
  const command = 'export PATH="$HOME/bin:$PATH"';
  await act(async () => root.render(<AIMarkdown content={'    ' + command} streaming={streaming} />));
  expect(container.querySelector('pre code')?.textContent).toBe(command + '\n');
});
