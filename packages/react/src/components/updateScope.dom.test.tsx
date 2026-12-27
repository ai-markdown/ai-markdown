// @vitest-environment jsdom
import { act, memo, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { updateScopeTests, type Chunk } from '../../../../tests/blocks/updateScope';
import AIMarkdown, { AIMarkdownDocuments, type AIMarkdownCustomComponents } from '../index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const counter = { renders: 0, mounts: 0 };
const count = (key: keyof typeof counter) => {
  counter[key]++;
};
function Paragraph({ children }: { children?: ReactNode }) {
  count('renders');
  useEffect(() => count('mounts'), []);
  return <p>{children}</p>;
}
function Mark({ id, children }: { id?: string | undefined; children?: ReactNode }) {
  count('renders');
  useEffect(() => count('mounts'), []);
  return <sup id={id}>{children}</sup>;
}
const components: AIMarkdownCustomComponents = { p: Paragraph, h2: Paragraph, sup: Mark };
const pick = (fresh?: boolean, define?: boolean) =>
  define ? { ...components, p: memo(Paragraph) } : fresh ? { ...components } : components;

updateScopeTests((documents) => {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const chunk = ({ key, freshComponents, freshDefinitions, ...props }: Chunk) => (
    <AIMarkdown key={key} customComponents={pick(freshComponents, freshDefinitions)} {...props} />
  );
  return {
    container,
    render: (chunks) =>
      act(async () => {
        const children = chunks.map(chunk);
        root.render(documents ? <AIMarkdownDocuments>{children}</AIMarkdownDocuments> : children);
      }),
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}, counter);
