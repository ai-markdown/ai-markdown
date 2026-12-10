import { useMemo, useRef, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { AIMarkdown } from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code';
import { openDiagramStage, type CodeBlockOptions } from '@ai-markdown/core/components';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import '@ai-markdown/styles/components.css';
import { PUBLIC_DOCS_EXPORT } from '@ai-markdown/storybook-kit/common/publicExport';

const FLOW = '```mermaid\nflowchart LR\n  A[Prompt] --> B[Stream]\n  B --> C[Render]\n```\n';
const GANTT =
  '```mermaid\ngantt\n  dateFormat YYYY-MM-DD\n  section Release\n  Build :a1, 2026-01-01, 3d\n  Ship :after a1, 2d\n```\n';
const BASE_FLOW = '```mermaid\n---\nconfig:\n  theme: base\n---\nflowchart LR\n  A[Base] --> B[After]\n```\n';
const BAD_FRONTMATTER =
  '```mermaid\n---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "var(--x)"\n---\nflowchart LR\n  A --> B\n```\n';
const FOREST_FLOW = '```mermaid\n---\nconfig:\n  theme: forest\n---\nflowchart LR\n  A[Frontmatter] --> B[Wins]\n```\n';

type Appearance = 'paired' | 'mermaid-11' | 'neo';
const APPEARANCES: Record<Appearance, Pick<CodeBlockOptions, 'mermaidTheme' | 'mermaidLook'>> = {
  paired: {},
  'mermaid-11': { mermaidTheme: { light: 'default', dark: 'dark' }, mermaidLook: 'classic' },
  neo: { mermaidTheme: 'neo' },
};

/**
 * Mermaid's theme and look options, the color scheme, and where mermaid
 * measures. `Fill page` grows a spacer until the page ends 24px above the
 * bottom of the viewport: without a measurement layer, every render (a scheme
 * toggle re-renders both diagrams) pushed the page past the viewport for a few
 * frames, and the scrollbar that came and went shifted the content sideways.
 */
function Demo() {
  const [appearance, setAppearance] = useState<Appearance>('paired');
  const [dark, setDark] = useState(false);
  const [spacer, setSpacer] = useState(0);
  const content = useRef<HTMLDivElement>(null);
  const pre = useMemo(() => createMarkdownCodeBlock(APPEARANCES[appearance]), [appearance]);
  return (
    <div>
      <label>
        Appearance{' '}
        <select value={appearance} onChange={(event) => setAppearance(event.target.value as Appearance)}>
          {Object.keys(APPEARANCES).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      </label>{' '}
      <button type="button" onClick={() => setDark((value) => !value)}>
        Toggle scheme
      </button>{' '}
      <button
        type="button"
        onClick={() => {
          // The page's own height (not `scrollHeight`, which never drops below the viewport).
          const page = document.documentElement.getBoundingClientRect().height;
          setSpacer((height) => Math.max(0, height + window.innerHeight - 24 - page));
        }}
      >
        Fill page
      </button>
      <div data-testid="spacer" style={{ height: spacer }} />
      <div ref={content} data-testid="content" style={{ maxWidth: 640 }}>
        <AIMarkdown content={FLOW + GANTT} colorScheme={dark ? 'dark' : 'light'} customComponents={{ pre }} />
      </div>
    </div>
  );
}

const paired = createMarkdownCodeBlock({});
const neo = createMarkdownCodeBlock({ mermaidTheme: 'neo' });
const custom = createMarkdownCodeBlock({
  mermaidTheme: { light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } }, dark: 'dark' },
});
// Valid for `default`, which keeps the color as is; `base` derives colors from it and would reject it.
const branded = createMarkdownCodeBlock({
  mermaidTheme: { light: { theme: 'default', themeVariables: { lineColor: 'var(--brand)' } }, dark: 'dark' },
});
const invalid = createMarkdownCodeBlock({
  mermaidTheme: { light: { theme: 'base', themeVariables: { primaryColor: 'var(--not-a-color)' } }, dark: 'dark' },
});

/** Several blocks on one page, each with its own options, sharing one mermaid. */
function Mixed() {
  return (
    <div style={{ maxWidth: 640 }}>
      <section data-testid="paired">
        <AIMarkdown content={GANTT} colorScheme="light" customComponents={{ pre: paired }} />
      </section>
      <section data-testid="neo">
        <AIMarkdown content={GANTT + FOREST_FLOW} colorScheme="light" customComponents={{ pre: neo }} />
      </section>
      <section data-testid="invalid">
        <AIMarkdown content={FLOW} colorScheme="light" customComponents={{ pre: invalid }} />
      </section>
      <section data-testid="after">
        <AIMarkdown content={FLOW} colorScheme="light" customComponents={{ pre: paired }} />
      </section>
      <section data-testid="custom">
        <AIMarkdown content={FLOW} colorScheme="light" customComponents={{ pre: custom }} />
      </section>
      <section data-testid="branded-after-base">
        <AIMarkdown content={BASE_FLOW} colorScheme="light" customComponents={{ pre: paired }} />
        <AIMarkdown content={FLOW} colorScheme="light" customComponents={{ pre: branded }} />
      </section>
      <section data-testid="bad-frontmatter">
        <AIMarkdown content={BAD_FRONTMATTER} colorScheme="light" customComponents={{ pre: paired }} />
      </section>
      <section data-testid="after-bad-frontmatter">
        <AIMarkdown content={FLOW} colorScheme="dark" customComponents={{ pre: paired }} />
      </section>
      <section data-testid="branded">
        <AIMarkdown content={FLOW} colorScheme="light" customComponents={{ pre: branded }} />
      </section>
      <section data-testid="base-after-branded">
        <AIMarkdown content={BASE_FLOW} colorScheme="light" customComponents={{ pre: paired }} />
      </section>
    </div>
  );
}

export default { title: 'Customization/Mermaid Appearance', component: Demo } satisfies Meta<typeof Demo>;
type Story = StoryObj<typeof Demo>;

const svgs = (root: Element) => [...root.querySelectorAll<SVGSVGElement>('.aimd-diagram-viewport svg')];
const fillOf = (svg: SVGSVGElement | undefined, selector: string) => {
  const node = svg?.querySelector(selector);
  return node ? getComputedStyle(node).fill : undefined;
};
const NODE = '.node rect, .node path, .node polygon';
const flowFill = (root: Element) => fillOf(svgs(root)[0], NODE);
const ganttFill = (root: Element) => fillOf(svgs(root)[1], 'rect.task');
const rendered = async (root: Element, count: number) =>
  waitFor(() => expect(svgs(root)).toHaveLength(count), { timeout: 20000 });
const slow = { timeout: 20000 };

export const ThemesFollowTheScheme: Story = {
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    await rendered(canvasElement, 2);
    // Paired light: the flowchart keeps mermaid 12's per-type redux-color, gantt the global default.
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(255, 255, 255)'), slow);
    expect(ganttFill(canvasElement)).toBe('rgb(138, 144, 221)');
    await userEvent.click(canvas.getByText('Toggle scheme'));
    // Paired dark: redux-dark-color for the flowchart, dark for the gantt chart.
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(17, 17, 19)'), slow);
    await waitFor(() => expect(ganttFill(canvasElement)).toBe('rgb(89, 92, 92)'), slow);
    await userEvent.click(canvas.getByText('Toggle scheme'));
    // Back to light writes no theme: the per-type default comes back, not `default`.
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(255, 255, 255)'), slow);
    // Mermaid 11's look: the explicit default theme on every type, then back to paired.
    await userEvent.selectOptions(canvas.getByLabelText('Appearance'), 'mermaid-11');
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(236, 236, 255)'), slow);
    await userEvent.selectOptions(canvas.getByLabelText('Appearance'), 'paired');
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(255, 255, 255)'), slow);
  },
};

export const MeasuresWithoutShiftingThePage: Story = {
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    await rendered(canvasElement, 2);
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(255, 255, 255)'), slow);
    await userEvent.click(canvas.getByText('Fill page'));
    const root = document.documentElement;
    const content = canvas.getByTestId('content');
    // The precondition: the page ends just above the bottom of the viewport.
    await waitFor(() => {
      const room = window.innerHeight - root.getBoundingClientRect().height;
      expect(room).toBeGreaterThanOrEqual(0);
      expect(room).toBeLessThanOrEqual(30);
    });
    expect(root.scrollHeight).toBeLessThanOrEqual(window.innerHeight);
    const before = { width: root.clientWidth, left: content.getBoundingClientRect().left };
    const samples: { width: number; height: number; left: number }[] = [];
    const strays: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.id.startsWith('dmermaid')) strays.push(node.id);
    });
    observer.observe(document.body, { childList: true });
    let sampling = true;
    const sample = () => {
      if (!sampling) return;
      samples.push({ width: root.clientWidth, height: root.scrollHeight, left: content.getBoundingClientRect().left });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    // Both diagrams render again; the ones on screen stay up while mermaid measures the new ones.
    await userEvent.click(canvas.getByText('Toggle scheme'));
    await waitFor(() => expect(flowFill(canvasElement)).toBe('rgb(17, 17, 19)'), slow);
    await waitFor(() => expect(ganttFill(canvasElement)).toBe('rgb(89, 92, 92)'), slow);
    sampling = false;
    observer.disconnect();
    expect(strays).toEqual([]);
    expect(samples.length).toBeGreaterThan(0);
    // The page never overflowed: no scrollbar came and went, nothing moved sideways.
    for (const sampled of samples) {
      expect(sampled.width).toBe(before.width);
      expect(sampled.left).toBe(before.left);
      expect(sampled.height).toBeLessThanOrEqual(window.innerHeight);
    }
  },
};

export const GanttUsesTheColumnWidth: Story = {
  play: async ({ canvasElement }) => {
    await rendered(canvasElement, 2);
    const gantt = svgs(canvasElement)[1]!;
    const column = gantt.closest('.aimd-diagram') as HTMLElement;
    const style = getComputedStyle(column);
    const content = column.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    expect(Math.abs(gantt.viewBox.baseVal.width - content)).toBeLessThan(2);
  },
};

export const OptionsPerBlockFrontmatterAndRecovery: StoryObj<typeof Mixed> = {
  render: () => <Mixed />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = (id: string) => canvas.getByTestId(id);
    await rendered(section('paired'), 1);
    await rendered(section('neo'), 2);
    await rendered(section('after'), 1);
    // Each block keeps its own options although mermaid is shared.
    expect(fillOf(svgs(section('paired'))[0], 'rect.task')).toBe('rgb(138, 144, 221)');
    expect(fillOf(svgs(section('neo'))[0], 'rect.task')).toBe('rgb(236, 236, 254)');
    // A diagram's own frontmatter outranks the theme option.
    expect(fillOf(svgs(section('neo'))[1], NODE)).toBe('rgb(205, 228, 152)');
    // An invalid explicit color is this block's error; the next block still renders.
    await waitFor(() => expect(section('invalid').querySelector('[role="alert"]')).not.toBeNull(), slow);
    expect(fillOf(svgs(section('after'))[0], NODE)).toBe('rgb(255, 255, 255)');
    // Explicit theme variables reach the drawing.
    await rendered(section('custom'), 1);
    expect(fillOf(svgs(section('custom'))[0], NODE)).toBe('rgb(232, 240, 254)');
    // The previous block's colors do not reach the next block's parse.
    await rendered(section('branded'), 1);
    await rendered(section('base-after-branded'), 1);
    // Nor do the previous diagram's frontmatter colors reach the next write.
    await rendered(section('branded-after-base'), 2);
    // An invalid frontmatter color fails its own diagram only.
    await waitFor(() => expect(section('bad-frontmatter').querySelector('[role="alert"]')).not.toBeNull(), slow);
    await rendered(section('after-bad-frontmatter'), 1);
  },
};

/**
 * Where the measurement layer opens for each kind of anchor. A check without a
 * picture: it builds its anchors in the play function, so it stays out of the
 * public sidebar.
 */
export const MeasurementLayerFallsBackToTheBody: StoryObj<typeof Mixed> = {
  tags: ['qa'],
  render: () => <div data-testid="host" style={{ width: 400, padding: 8 }} />,
  play: async ({ canvasElement }) => {
    const host = within(canvasElement).getByTestId('host');
    const parentOf = (anchor: HTMLElement | null) => {
      const stage = openDiagramStage(anchor)!;
      const parent = (stage.element as HTMLElement).parentNode;
      stage.close();
      return parent;
    };
    const make = (style: string, parent: Node = host) => {
      const element = document.createElement('div');
      element.style.cssText = style;
      parent.appendChild(element);
      return element;
    };
    const usable = make('width:300px');
    expect(parentOf(usable)).toBe(usable);
    expect(parentOf(null)).toBe(document.body);
    expect(parentOf(document.createElement('div'))).toBe(document.body); // detached
    expect(parentOf(make('display:none'))).toBe(document.body);
    expect(parentOf(make('width:20px;padding:0 10px;box-sizing:border-box'))).toBe(document.body); // no content width
    const shadow = make('').attachShadow({ mode: 'open' });
    expect(parentOf(make('width:300px', shadow))).toBe(document.body);
    const frame = document.createElement('iframe');
    frame.title = 'Another document';
    host.appendChild(frame);
    const other = frame.contentDocument!.body.appendChild(frame.contentDocument!.createElement('div'));
    expect(parentOf(other)).toBe(document.body);
    // A body layer is the fallback: it never reports a lost measurement.
    const stage = openDiagramStage(null)!;
    (stage.element as HTMLElement).remove();
    expect(stage.close()).toBe(false);
  },
};
