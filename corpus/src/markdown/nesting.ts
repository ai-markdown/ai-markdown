/**
 * Every construct directly inside every container.
 *
 * `mixed.ts` holds the combinations answers are made of. This file holds the
 * rest of the product: each inline container around each inline construct,
 * each block container around each block. The gate derives both lists from the
 * parse trees and requires every pair Markdown can express, so the sources
 * are written once and wrapped by each container instead of being copied.
 */
import type { MarkdownCase } from './constructs.ts';

const URL = 'https://example.test';
const IMAGE = 'https://loremflickr.com/80/60';

/** Every inline construct, with the marks that nest inside the container's own. */
const inline = ({ em = '*', strong = '**', link = true, hardBreak = true } = {}) =>
  [
    `text, a note[^nest], \`code\`, ${em}emphasis${em}, ${strong}strong${strong}, ~~deleted~~, ==marked==, $x^2$,`,
    ` <kbd>K</kbd>, ![image](${IMAGE}), ![reference image][nest-image]`,
    link ? `, [link](${URL}/nest), [reference link][nest-link]` : '',
    hardBreak ? ' and\\\na hard break' : ' and nothing more',
  ].join('');

const TARGETS = `[nest-link]: ${URL}/nest-reference
[nest-image]: ${IMAGE}?nest

[^nest]: The note every container below refers to.`;

/** Every block construct. Labels are document-wide, so each use names its own. */
const blocks = (id: string) => `A paragraph.

### A heading

---

> A quote.

- a list
- of two

1. and an ordered one

\`\`\`js
const x = 1;
\`\`\`

    indented code

$$
x^2
$$

| a | b |
| - | - |
| 1 | 2 |

<div>HTML</div>

Term
: Its description.

See [the definition][${id}] and the note[^${id}].

[${id}]: ${URL}/${id}

[^${id}]: A note defined here.`;

const indent = (text: string, first: string, rest: string) =>
  text
    .split('\n')
    .map((line, i) => ((i ? rest : first) + line).trimEnd())
    .join('\n');

export const MARKDOWN_NESTING: readonly MarkdownCase[] = [
  {
    id: 'nest-inline-in-blocks',
    probes: 'every inline construct in a paragraph, a heading, a table cell and a definition term',
    src: `A paragraph with ${inline()}.

A heading with ${inline()}
---

| A cell with ${inline({ hardBreak: false })} |
| --- |
| and a row |

A term with ${inline()}
: and its description

${TARGETS}`,
  },
  {
    id: 'nest-inline-in-emphasis',
    probes: 'every inline construct between the marks of emphasis, strong, strikethrough and highlight',
    src: `*Emphasis around ${inline({ em: '_' })}.*

**Strong around ${inline({ strong: '__' })}.**

~~Deleted around ${inline()}.~~

==Marked around ${inline()}.==`,
  },
  {
    id: 'nest-inline-in-links',
    probes: 'every inline construct in the text of a link, where another link cannot stand',
    src: `[A link around ${inline({ link: false })}](${URL}/around)

[A reference link around ${inline({ link: false })}][nest-link]`,
  },
  {
    id: 'nest-blocks-in-quote',
    probes: 'every block construct in a block quote, behind a marker on each line',
    src: indent(blocks('nest-in-quote'), '> ', '> '),
  },
  {
    id: 'nest-blocks-in-list-item',
    probes: 'every block construct in a list item, held there by indentation alone',
    src: indent(blocks('nest-in-item'), '- ', '  '),
  },
  {
    id: 'nest-blocks-in-footnote',
    probes: 'every block construct in a footnote definition, which is laid out at the end of the document',
    src: `A note that holds a document[^nest-blocks].

${indent(blocks('nest-in-note'), '[^nest-blocks]: ', '    ')}`,
  },
  {
    id: 'nest-blocks-in-definition',
    probes: 'every block construct in the description of a definition list',
    src: `Term
${indent(blocks('nest-in-description'), ': ', '  ')}`,
  },
];
