// @vitest-environment jsdom
import { act, useEffect, type ReactNode } from 'react';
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
const components: AIMarkdownCustomComponents = { p: Paragraph };

updateScopeTests((documents) => {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const chunk = ({ key, freshComponents, ...props }: Chunk) => (
    <AIMarkdown key={key} customComponents={freshComponents ? { ...components } : components} {...props} />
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
