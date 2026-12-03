import { useEffect, useState } from 'react';
import { createRemendPreprocessor, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import {
  COMPLETED_IMAGE,
  GENERATING_IMAGE,
  INLINE_GENERATING_IMAGE,
} from '@ai-markdown/storybook-kit/common/richComponents';
import {
  checkCompletedImage,
  checkGeneratingChip,
  checkImageReplay,
} from '@ai-markdown/storybook-kit/common/generatingImageChecks';
import { expect, within } from 'storybook/test';
import { baseReactMeta, type ReactMeta, type ReactStory } from '../_shared/meta';
import { ThemedAIMarkdown as AIMarkdown } from '../_shared/ThemedAIMarkdown';
import '../../src/components/typography/variants/all.scss';

const preprocessors = [createRemendPreprocessor()];
const meta: ReactMeta = {
  ...baseReactMeta,
  title: 'Streaming/Streaming Images',
  tags: ['autodocs'],
  args: { content: GENERATING_IMAGE, contentPreprocessors: preprocessors, streaming: true },
};
export default meta;

/** The two renderers receive separate unfinished messages: one block image and one inline image. */
export const DefaultChip: ReactStory = {
  render: (args) => (
    <>
      <AIMarkdown {...args} />
      <AIMarkdown {...args} content={INLINE_GENERATING_IMAGE} />
    </>
  ),
  play: ({ canvasElement }) => checkGeneratingChip(canvasElement, 'Generating…', 2),
};

function ImageReplay() {
  const [content, setContent] = useState(GENERATING_IMAGE);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setContent(COMPLETED_IMAGE), 1500);
    return () => clearTimeout(timer);
  }, [run]);
  return (
    <>
      <button
        onClick={() => {
          setContent(GENERATING_IMAGE);
          setRun((n) => n + 1);
        }}
      >
        Replay stream
      </button>
      <AIMarkdown content={content} streaming={content !== COMPLETED_IMAGE} contentPreprocessors={preprocessors} />
    </>
  );
}

export const StreamReplay: ReactStory = {
  render: () => <ImageReplay />,
  parameters: { chromatic: { disableSnapshot: true } },
  play: checkImageReplay,
};

const customComponents: AIMarkdownCustomComponents = {
  img: ({ node: _node, ...props }) =>
    props['data-status'] === 'generating' ? (
      <span
        role="status"
        style={{ display: 'inline-block', border: '1px dashed currentColor', padding: '0.4em 0.8em' }}
      >
        AI 正在画图
      </span>
    ) : (
      <img {...props} />
    ),
};
export const CustomImage: ReactStory = {
  args: { customComponents },
  play: ({ canvasElement }) => {
    expect(within(canvasElement).getByRole('status')).toHaveTextContent('AI 正在画图');
    expect(canvasElement.querySelector('img')).toBeNull();
  },
};
export const CustomImageComplete: ReactStory = {
  args: { customComponents, content: COMPLETED_IMAGE, streaming: false },
  play: ({ canvasElement }) => checkCompletedImage(canvasElement),
};
