import { useCopyFeedback } from './useCopyFeedback';
import { useAIMarkdownDocument, useAIMarkdownTheme } from '../context';
import { themeAttributes } from '../themeAttributes';
import { computed, defineComponent, h, type DefineComponent, type PropType, type TableHTMLAttributes } from 'vue';
import type { Element } from 'hast';
import {
  defaultTableLabels,
  projectTable,
  resolveLabels,
  serializeTable,
  type LabelsOption,
  type TableLabels,
} from '@ai-markdown/core/components';
export type { TableLabels, LabelsOption } from '@ai-markdown/core/components';
/** Native table attributes and the source node. Pass rows through the default slot. */
export type MarkdownTableProps = TableHTMLAttributes & { node?: Element | undefined };
export interface MarkdownTableOptions {
  /** Text of the toolbar, as overrides of the English defaults. A function is read on every render. */
  labels?: LabelsOption<TableLabels> | undefined;
}
/** Configure once, then register the result directly as customComponents.table. */
export function createMarkdownTable(options: MarkdownTableOptions = {}): DefineComponent<MarkdownTableProps> {
  return defineComponent({
    name: 'MarkdownTable',
    inheritAttrs: false,
    props: { node: Object as PropType<Element> },
    setup(props, { attrs, slots }) {
      const theme = useAIMarkdownTheme();
      const { documentId } = useAIMarkdownDocument();
      const projection = computed(() => projectTable(props.node));
      const tsv = computed(() => projection.value.rows && serializeTable(projection.value.rows, '\t'));
      const { feedback, copy } = useCopyFeedback(documentId, tsv);
      const download = () => {
        if (!projection.value.rows) return;
        const snapshot = serializeTable(projection.value.rows);
        const url = URL.createObjectURL(new Blob(['\uFEFF', snapshot], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'table.csv';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      };
      return () => {
        const labels = resolveLabels(defaultTableLabels, options.labels);
        const refusal = projection.value.reason && labels[projection.value.reason];
        return h('div', { class: 'aimd-table', ...themeAttributes(theme) }, [
          h('div', { class: 'aimd-toolbar', role: 'group', 'aria-label': labels.actions }, [
            h(
              'button',
              { type: 'button', disabled: !projection.value.rows, title: refusal, onClick: () => copy() },
              labels.copy
            ),
            h(
              'button',
              { type: 'button', disabled: !projection.value.rows, title: refusal, onClick: download },
              labels.download
            ),
            h('span', { role: 'status' }, refusal || (feedback.value && labels[feedback.value])),
          ]),
          h('div', { class: 'aimd-table-scroll', tabindex: 0, role: 'region', 'aria-label': labels.scrollRegion }, [
            h('table', attrs, slots.default?.()),
          ]),
        ]);
      };
    },
  }) as DefineComponent<MarkdownTableProps>;
}
export const MarkdownTable = createMarkdownTable();
