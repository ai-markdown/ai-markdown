// @vitest-environment jsdom
/** The `react` soak leg. The sessions and checks are shared with Vue's; see
 * tests/sessions/renderSessions.ts. Scale with FUZZ_RUNS / FUZZ_SEED. */
import { act, Activity, createElement, useEffect, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Element } from 'hast';
import {
  COUNTED_TAGS,
  drawn,
  LABELS,
  METADATA,
  positionOf,
  PREPROCESSORS,
  renderSessionTests,
  runFrames,
  SCHEMAS,
  URL_TRANSFORMS,
} from '../../../../tests/sessions/renderSessions';
import type { SessionChunk } from '../../../../tests/sessions/sessions';
import AIMarkdown, {
  AIMarkdownDocuments,
  useAIMarkdownMetadata,
  useAIMarkdownState,
  type AIMarkdownCustomComponents,
} from '../index';
import { definitionList, highlight, pangu, removeComments, smartypants } from '../plugins';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Every planner lookup reserializes and throws if a carried block changed in place.
(globalThis as { __AIM_VERIFY_BLOCK_SHAPES__?: boolean }).__AIM_VERIFY_BLOCK_SHAPES__ = true;

type Props = { node?: Element; children?: ReactNode; [name: string]: unknown };

/** An element that reports every time React draws it. */
function counted(tag: string, useContext: () => object = () => ({})) {
  return function Counted({ node, ...props }: Props) {
    const element = useRef<globalThis.Element>(null);
    const context = useContext();
    useEffect(() => {
      if (element.current) drawn.add(element.current);
    });
    return createElement(tag, { ...props, ...context, ref: element, 'data-at': positionOf(node) });
  };
}
const useReading = () => ({
  'data-live': String(useAIMarkdownState().streaming),
  'data-meta': String(useAIMarkdownMetadata()?.value),
});
const map = (tags: readonly string[], useContext?: () => object) =>
  Object.fromEntries(tags.map((tag) => [tag, counted(tag, useContext)])) as AIMarkdownCustomComponents;
const COMPONENTS = [map(COUNTED_TAGS.slice(0, 5)), map(COUNTED_TAGS), map(COUNTED_TAGS, useReading)];
const PLUGINS = { highlight, definitionList, removeComments, smartypants, pangu };

renderSessionTests(({ documents, reference }) => {
  const container = document.body.appendChild(document.createElement('main'));
  const root = createRoot(container);
  const chunk = ({ key, hidden, plugins, look, incrementalParse, ...props }: SessionChunk) => (
    <Activity key={key} mode={hidden ? 'hidden' : 'visible'}>
      <AIMarkdown
        {...props}
        enginePlugins={plugins.map((name) => PLUGINS[name])}
        incrementalParse={reference ? false : incrementalParse}
        blockMemo={!reference || documents}
        customComponents={{ ...COMPONENTS[look.components] }}
        urlTransform={URL_TRANSFORMS[look.urlTransform]}
        metadata={METADATA[look.metadata]}
        accessibilityLabels={look.labels ? LABELS : undefined}
        sanitizeSchema={SCHEMAS[Number(look.strict)]}
        contentPreprocessors={PREPROCESSORS[Number(look.preprocessed)]}
      />
    </Activity>
  );
  return {
    container,
    async render({ chunks, preserveOrphans }) {
      await act(async () => {
        const children = chunks.map(chunk);
        root.render(
          documents ? (
            <AIMarkdownDocuments preserveOrphanReferences={preserveOrphans}>{children}</AIMarkdownDocuments>
          ) : (
            children
          )
        );
      });
      await act(async () => void runFrames());
    },
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
});
