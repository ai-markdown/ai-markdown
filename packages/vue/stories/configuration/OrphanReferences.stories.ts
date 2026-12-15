import { defineBehaviors } from '../../src';
import { ThemedMarkdown } from '../_shared/themed';
import { ComparisonPanel } from '@ai-markdown/storybook-kit/vue/layouts';
import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, userEvent, within, waitFor } from 'storybook/test';

import { REFERENCE_SCENARIO } from '@ai-markdown/storybook-kit/common/scenarios';
import { PUBLIC_DOCS_EXPORT } from '@ai-markdown/storybook-kit/common/publicExport';

const hideOrphans = defineBehaviors({ preserveOrphanReferences: false });

const meta: Meta = {
  title: 'Customization/Orphan References',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Both adapters show uncited footnotes by default. Compare the default with preserveOrphanReferences set to false, then add and remove a citation. Inside AIMarkdownDocuments, the wrapper sets the policy for every chunk.',
      },
    },
  },
};
export default meta;
export const PausedStreamComparison: StoryObj = {
  render: () => ({
    setup() {
      const cited = ref(false);
      return () =>
        h('section', [
          h(
            'button',
            {
              onClick: () => {
                cited.value = !cited.value;
              },
            },
            cited.value ? 'Remove citation' : 'Add citation'
          ),
          h(
            'div',
            { class: 'aimd-comparison' },
            [true, false].map((preserveOrphanReferences) =>
              h(
                ComparisonPanel,
                {
                  label: preserveOrphanReferences ? 'Preserve orphan definitions (default)' : 'Hide orphan definitions',
                },
                {
                  default: () =>
                    h(ThemedMarkdown, {
                      content: `${REFERENCE_SCENARIO.definition}${cited.value ? '\n\n' + REFERENCE_SCENARIO.reader : ''}`,
                      ...(preserveOrphanReferences ? {} : hideOrphans),
                      'data-preserve': String(preserveOrphanReferences),
                    }),
                }
              )
            )
          ),
        ]);
    },
  }),
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const preserved = () => canvasElement.querySelector('[data-preserve="true"]')!;
    const hidden = () => canvasElement.querySelector('[data-preserve="false"]')!;
    await waitFor(() => expect(preserved().querySelector('[data-footnotes]')).not.toBeNull());
    expect(hidden().querySelector('[data-footnotes]')).toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add citation' }));
    await waitFor(() => expect(hidden().querySelector('[data-footnote-ref]')).not.toBeNull());
    expect(hidden().querySelector('[data-footnotes]')).not.toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove citation' }));
    await waitFor(() => expect(hidden().querySelector('[data-footnotes]')).toBeNull());
    expect(preserved().querySelector('[data-footnotes]')).not.toBeNull();
  },
};
