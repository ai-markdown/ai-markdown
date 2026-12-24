/**
 * A task marker counts only in a list item.
 *
 * The task-list tokenizer accepts `[x]` in the first paragraph after a list
 * item opened. In a description (`:   …`) an item without content can end
 * before that paragraph starts, so the marker belongs to the description.
 * `mdast-util-gfm-task-list-item` then sets `checked` on it and loses the
 * text; its development build throws. Keep the marker as text there.
 *
 * @module components/remarkTaskCheckInItem
 */
import type { Processor } from 'unified';

type Handle = (this: Context, token: unknown) => void;
interface Extension {
  enter?: Record<string, Handle | undefined>;
  exit?: Record<string, Handle | undefined>;
}
interface Context {
  /** The open nodes: the paragraph comes last, its container before it. */
  stack: { type: string }[];
  config: { enter: Record<string, Handle>; exit: Record<string, Handle> };
}

const inItem = ({ stack }: Context) => stack[stack.length - 2].type === 'listItem';

/** Register after `remark-gfm`; does nothing without it. */
export function remarkTaskCheckInItem(this: Processor): void {
  const data = this.data() as { fromMarkdownExtensions?: (Extension | Extension[])[] };
  const extensions = (data.fromMarkdownExtensions ??= []);
  // remark-gfm nests its extensions more than once.
  const tasks = (extensions.flat(Infinity) as Extension[]).find((e) => e.exit?.taskListCheckValueChecked)?.exit;
  if (!tasks) return;
  const only = (handle: Handle | undefined): Handle =>
    function (token) {
      if (inItem(this)) handle?.call(this, token);
    };
  extensions.push({
    exit: {
      taskListCheckValueChecked: only(tasks.taskListCheckValueChecked),
      taskListCheckValueUnchecked: only(tasks.taskListCheckValueUnchecked),
      taskListCheck(token) {
        if (inItem(this)) return;
        this.config.enter.data.call(this, token);
        this.config.exit.data.call(this, token);
      },
    },
  });
}
