import { createRemendPreprocessor } from '@ai-markdown/react';
import { checkGeneratingChip } from '@ai-markdown/storybook-kit/common/generatingImageChecks';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react-mantine/components';
import '@ai-markdown/styles/components.css';
import { expect, waitFor } from 'storybook/test';
import {
  RICH_COMPONENTS_EXAMPLE,
  IMAGE_GALLERY_EXAMPLE,
  GENERATING_IMAGE,
} from '@ai-markdown/storybook-kit/common/richComponents';
import { baseMantineMeta, type MantineMeta, type MantineStory } from './_shared/meta';
const richArgs = {
  content: RICH_COMPONENTS_EXAMPLE,
  customComponents: { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable },
};
const meta: MantineMeta = {
  ...baseMantineMeta,
  title: 'Integrations/Mantine/Rich Components',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Register pre/img/table directly on MantineAIMarkdown. Code keeps the Mantine highlighter; images use the same preview dialog as React. Tables and image feedback follow the resolved Mantine theme.',
      },
    },
  },
};
export default meta;
export const DirectRegistration: MantineStory = {
  args: richArgs,
  play: async ({ canvasElement }) => {
    await waitFor(
      () =>
        expect(canvasElement.querySelector('.aimd-mantine-mermaid-code .aimd-diagram-viewport > svg')).not.toBeNull(),
      {
        timeout: 15000,
      }
    );
    expect(getComputedStyle(canvasElement.querySelector('.aimd-diagram-viewport')!).alignItems).toBe('center');
    expect(canvasElement.querySelector('.aimd-image')).not.toBeNull();
    expect(canvasElement.querySelector('.aimd-table table')).not.toBeNull();
  },
};
export const Dark: MantineStory = {
  args: richArgs,
  globals: { theme: 'dark' },
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      const table = canvasElement.querySelector('.aimd-table');
      expect(table).not.toBeNull();
      expect(table?.getAttribute('data-aimd-color-scheme')).toBe('dark');
      expect(getComputedStyle(table!).color).toBe('rgb(201, 209, 217)');
    });
  },
};
export const ImageGallery: MantineStory = { args: { ...richArgs, content: IMAGE_GALLERY_EXAMPLE } };

export const DefaultGeneratingChip: MantineStory = {
  args: { content: GENERATING_IMAGE, streaming: true, contentPreprocessors: [createRemendPreprocessor()] },
  play: ({ canvasElement }) => checkGeneratingChip(canvasElement),
};
