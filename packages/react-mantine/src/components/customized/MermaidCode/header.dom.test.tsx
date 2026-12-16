// @vitest-environment jsdom
//
// The mermaid block's header actions must carry their own inline SVG icons.
// An earlier version used Tailwind/iconify utility classes
// (`icon-[entypo--code]`, ...) that nothing in this package defines, so
// consumers saw empty buttons. mermaid itself is mocked: jsdom cannot lay
// out SVG text, and the header is what is under test, not the diagram.
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act } from 'react';
import { copyFeedbackTests } from '../../../../../../tests/rich/copyFeedback';
import { createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '../../../MantineAIMarkdown';
import { clickByLabel, createMountHarness, flushEffects, installMantineDomStubs } from '../domTestHarness';

vi.mock('mermaid', () => ({
  default: {
    initialize: () => {},
    parse: () => Promise.resolve(true),
    render: () => Promise.resolve({ svg: '<svg data-mock-diagram="1"></svg>', diagramType: 'flowchart' }),
    mermaidAPI: { getConfig: () => ({ securityLevel: 'strict' }) },
  },
}));

const harness = createMountHarness();
const adapter = createHighlightJsAdapter(hljs);
const writeText = vi.fn((_text: string) => Promise.resolve());
beforeAll(() => {
  installMantineDomStubs();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});
afterEach(async () => {
  await harness.cleanup();
  vi.useRealTimers();
  writeText.mockReset();
});

const MERMAID_FENCE = '```mermaid\ngraph TD;\nA-->B;\n```';

/** Every header action, by accessible name, must render a real `<svg>` icon. */
const expectSvgIcon = (container: HTMLElement, label: string) => {
  const button = container.querySelector(`[aria-label="${label}"]`);
  expect(button, `button "${label}" should render`).not.toBeNull();
  expect(button?.querySelector('svg'), `button "${label}" should contain an inline svg icon`).not.toBeNull();
};

/** No leftover iconify/Tailwind utility classes anywhere in the tree. */
const expectNoIconClasses = (container: HTMLElement) => {
  for (const el of container.querySelectorAll('[class]')) {
    expect(el.className.toString()).not.toMatch(/icon-(origin-)?\[/);
  }
};

describe('mermaid block header icons (client render)', () => {
  test('diagram header actions render inline svg icons and no icon-[...] utility classes', async () => {
    const container = await harness.mount(<MantineAIMarkdown content={MERMAID_FENCE} />, adapter);
    await flushEffects();
    await flushEffects();
    expect(container.querySelector('[data-mock-diagram]'), 'mocked diagram should be mounted').not.toBeNull();
    expectSvgIcon(container, 'Open Mermaid diagram in a new window');
    expectSvgIcon(container, 'Show Mermaid code');
    expectSvgIcon(container, 'Copy Mermaid code');
    expectNoIconClasses(container);
  });

  test('the copied state and the "Render Mermaid" way back from the source view use svg icons too', async () => {
    const container = await harness.mount(<MantineAIMarkdown content={MERMAID_FENCE} />, adapter);
    await flushEffects();
    await flushEffects();
    await clickByLabel(container, 'Copy Mermaid code');
    await flushEffects();
    expectSvgIcon(container, 'Mermaid code copied');
    expectNoIconClasses(container);

    await clickByLabel(container, 'Show Mermaid code');
    expectSvgIcon(container, 'Render Mermaid diagram');
    expectNoIconClasses(container);
    // The way back restores the diagram view.
    await clickByLabel(container, 'Render Mermaid diagram');
    await flushEffects();
    expect(container.querySelector('[aria-label="Render Mermaid diagram"]')).toBeNull();
    expect(container.querySelector('[data-mock-diagram]')).not.toBeNull();
  });
});

test('Mermaid source and preview own separate writes and confirmation timers', async () => {
  const indented = MERMAID_FENCE.replace('graph', '  graph');
  const container = await harness.mount(<MantineAIMarkdown content={indented} />, adapter, {
    theme: {
      components: {
        CopyButton: { defaultProps: { timeout: 1500 } },
        CodeHighlightTabs: { defaultProps: { withFirstLineIndentation: true } },
      },
    },
  });
  await flushEffects();
  const raw = Promise.withResolvers<void>();
  const normalized = Promise.withResolvers<void>();
  writeText.mockReturnValueOnce(raw.promise).mockReturnValueOnce(normalized.promise);
  await clickByLabel(container, 'Copy Mermaid code');
  await clickByLabel(container, 'Show Mermaid code');
  await act(async () => raw.resolve());
  expectSvgIcon(container, 'Copy code');
  await clickByLabel(container, 'Copy code');
  expect(writeText.mock.calls).toEqual([['  graph TD;\nA-->B;\n'], ['  graph TD;\nA-->B;']]);
  await clickByLabel(container, 'Render Mermaid diagram');
  await act(async () => normalized.resolve());
  expectSvgIcon(container, 'Copy Mermaid code');

  vi.useFakeTimers();
  await clickByLabel(container, 'Copy Mermaid code');
  await act(async () => vi.advanceTimersByTime(1499));
  expectSvgIcon(container, 'Mermaid code copied');
  await act(async () => vi.advanceTimersByTime(1));
  expectSvgIcon(container, 'Copy Mermaid code');
  await clickByLabel(container, 'Show Mermaid code');
  await clickByLabel(container, 'Copy code');
  await act(async () => vi.advanceTimersByTime(1999));
  expectSvgIcon(container, 'Copied');
  await act(async () => vi.advanceTimersByTime(1));
  expectSvgIcon(container, 'Copy code');
});

for (const kind of ['mantine', 'mermaid'] as const) {
  copyFeedbackTests(kind, async () => ({
    container: await harness.mount(null, adapter),
    render: (content, documentId = 'first') =>
      harness.update(<MantineAIMarkdown content={content} documentId={documentId} />),
    async flush(action) {
      await act(async () => action());
    },
  }));
}
