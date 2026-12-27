// The engine's sources need this declaration in a package without its own.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./remark-pangu.d.ts" />
/**
 * Random sessions for the `core`, `react` and `vue` soak legs.
 *
 * A session is what a page does to one document over time: chunks stream in,
 * an answer is regenerated, text above changes in place, a prop flips, a
 * chunk joins, leaves or moves to another document. Every leg replays the
 * same kind of session and checks, after every step, that what was carried
 * over from earlier steps equals what a fresh start would give.
 *
 * This module only decides what the page asks for. `core` drives its own
 * functions with it; the adapters mount their renderer with it.
 */
import fc from 'fast-check';
import { benignDocArb, hazardDocArb } from '../../packages/engine/src/components/incrementalParse/fuzzGenerators';
import { seamDocArb, soupDocArb } from '../../packages/engine/src/preprocessors/latexEntryFuzz';

/** One mounted renderer. */
export interface SessionChunk {
  key: string;
  documentId: string;
  /** Set on every chunk of a session, or on none. */
  documentIndex?: number;
  /** Kept with its state but not shown, as by React's `Activity` and Vue's
   *  `KeepAlive`. */
  hidden: boolean;
  content: string;
  streaming: boolean;
  math: boolean;
  /** Engine plugins in use, by name. */
  plugins: readonly PluginName[];
  incrementalParse: true | 'conservative';
  preserveOrphanReferences: boolean;
  /** What only an adapter knows about: components, url transform, context,
   *  sanitizer. */
  look: Look;
}

export type PluginName = 'highlight' | 'definitionList' | 'removeComments' | 'smartypants' | 'pangu';

export interface Look {
  /** Which set of custom components, or slots. */
  components: 0 | 1 | 2;
  urlTransform: 0 | 1 | 2;
  /** Values custom components can read but the default ones do not. */
  metadata: 0 | 1 | 2;
  /** Translated accessibility labels, which the footer prints. */
  labels: boolean;
  /** A stricter sanitizer than the default. */
  strict: boolean;
  /** A content preprocessor of the application. */
  preprocessed: boolean;
}

export interface Session {
  /** Chunks share documents through a registry; otherwise there is one
   *  chunk and no registry. */
  coordinated: boolean;
  /** Chunks state their position instead of having it read from the page. */
  indexed: boolean;
  first: readonly NewChunk[];
  settings: Settings;
  look: Look;
  steps: readonly Step[];
}

type Settings = Pick<SessionChunk, 'math' | 'plugins' | 'incrementalParse' | 'preserveOrphanReferences'>;

interface NewChunk {
  text: string;
  /** How much of it shows when the chunk mounts, in percent. */
  shown: number;
}

export type Step =
  /** Up to `inside` characters into the next formula, or by `length`. */
  | { kind: 'append'; chunk: number; length: number; inside: number }
  | { kind: 'rewrite'; chunk: number; keep: number; text: string; shown: number }
  | { kind: 'edit'; chunk: number; at: number; cut: number; insert: string }
  | { kind: 'swap'; chunk: number; at: number; pair: number }
  | { kind: 'cite'; chunk: number }
  | { kind: 'undo'; chunk: number }
  | { kind: 'streaming'; chunk: number; complete: boolean }
  | { kind: 'settings'; chunk: number; settings: Partial<Settings> }
  | { kind: 'look'; chunk: number; part: keyof Look; by: number }
  | { kind: 'hide'; chunk: number; briefly: boolean }
  | { kind: 'insert'; at: number; added: NewChunk }
  | { kind: 'remove'; chunk: number }
  | { kind: 'move'; chunk: number; together: boolean }
  | { kind: 'reorder'; chunk: number };
export type StepKind = Step['kind'] | 'first';
export const STEP_KINDS: ReadonlyArray<Step['kind']> = [
  'append',
  'rewrite',
  'edit',
  'swap',
  'cite',
  'undo',
  'streaming',
  'settings',
  'look',
  'hide',
  'insert',
  'remove',
  'move',
  'reorder',
];

// ── text ────────────────────────────────────────────────────────────────

/** Inline pieces whose output depends on something outside their block:
 *  definitions, footnote order, an element left open further up. The labels
 *  are the ones the engine's generators use, so chunks answer each other. */
const inlineArb = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.constantFrom(
      'w',
      'w w',
      'plain words here',
      '**bold**',
      '`c d`',
      '$m$',
      'at $5 and $x_i + y = z_i$',
      '[a link](/u)$$x_i$$',
      '**bold**$$x_i$$',
      '[a link](/u)'
    ),
  },
  {
    weight: 4,
    arbitrary: fc.constantFrom(
      '[a]',
      '[b]',
      '[spec]',
      '[a][b]',
      '![alt][a]',
      '![see [b]][a]',
      '![see [spec]](/i)',
      '![[^a][b]](/i)',
      '![alt](streamdown:incomplete-image)',
      '[^a]',
      '[^b]',
      '[^spec]'
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      '<b>',
      '</b>',
      '</p>',
      '<a href="/h">',
      '</a>',
      '<br>',
      '<select>',
      '</select>',
      '<xmp>',
      '</xmp>',
      '<td>',
      '<table>',
      '</table>',
      '<style>',
      '</style',
      '\uFEFF',
      '*e',
      '$m',
      'at $5 and $x_i'
    ),
  }
);
const lineArb = fc.array(inlineArb, { minLength: 1, maxLength: 5 }).map((parts) => parts.join(' '));
const blockArb = fc.oneof(
  { weight: 5, arbitrary: lineArb },
  { weight: 1, arbitrary: lineArb.map((line) => `> ${line}`) },
  { weight: 1, arbitrary: fc.tuple(lineArb, lineArb).map(([a, b]) => `- ${a}\n- ${b}`) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(fc.boolean(), fc.boolean(), lineArb, lineArb)
      .map(([wide, wideRule, a, b]) => `| h${wide ? ' | g' : ''} |\n| -${wideRule ? ' | -' : ''} |\n| ${a} | ${b} |`),
  },
  { weight: 1, arbitrary: fc.constant('$$\nx_i + y\n$$') },
  { weight: 3, arbitrary: fc.constant('```math\nx + y\n```') },
  {
    // A formula on the line right below its text, also inside a list item.
    weight: 3,
    arbitrary: fc
      .tuple(
        fc.constantFrom('', '', '  ', '    '),
        lineArb,
        fc.constantFrom('\n', '\n', '\\\n'),
        fc.constantFrom('\\[\nx_i + y\n\\]', '$$\nx_i\n$$', '$$x_i$$')
      )
      .map(([indent, line, end, formula]) => (indent && '- ') + (line + end + formula).replaceAll('\n', `\n${indent}`)),
  },
  { weight: 1, arbitrary: fc.constant('```js\nlet a = 1;\n```') },
  { weight: 1, arbitrary: lineArb.map((line) => `<div>\n${line}\n</div>`) },
  { weight: 1, arbitrary: lineArb.map((line) => `# ${line}`) },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      '[a]: /a',
      '[b]: /b "B"',
      '[spec]: /spec',
      '[^a]: note a',
      '[^b]: note b [a]',
      '[^spec]: note spec[^a]',
      '[a]: /other',
      '[^a]: other note'
    ),
  }
);
const citingDocArb = fc.array(blockArb, { minLength: 3, maxLength: 14 }).map((blocks) => blocks.join('\n\n') + '\n');

const textArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 6, arbitrary: citingDocArb },
  { weight: 3, arbitrary: benignDocArb.map((fuzz) => fuzz.doc) },
  { weight: 1, arbitrary: hazardDocArb.map((fuzz) => fuzz.doc) },
  { weight: 1, arbitrary: soupDocArb.map((sample) => sample.doc) },
  { weight: 1, arbitrary: seamDocArb.map((sample) => sample.doc) }
);

/** Replacements of equal length: the blocks below keep their place, so only
 *  what the text means tells an old block from a new one. */
const SWAPS: ReadonlyArray<readonly [string, string]> = [
  ['/a', '/b'],
  ['/b', '/c'],
  ['[^a]', '[^b]'],
  ['[^b]', '[^a]'],
  ['[a]', '[b]'],
  ['[b]', '[a]'],
  ['[^a]:', '[^z]:'],
  ['[a]:', '[z]:'],
  ['| g |', '| gg|'],
  ['| h |', '| hh|'],
  ['note', 'text'],
  ['w', 'v'],
  ['<b>', 'xyz'],
  ['# ', '- '],
];

// ── sessions ────────────────────────────────────────────────────────────

const PLUGINS: readonly PluginName[] = ['highlight', 'definitionList', 'removeComments', 'smartypants', 'pangu'];
const chunkArb = fc.nat(2);
const percentArb = fc.integer({ min: 0, max: 100 });
const newChunkArb: fc.Arbitrary<NewChunk> = fc.record({ text: textArb, shown: percentArb });
// One thing at a time: a second change that starts everything over would hide
// what the first one failed to refresh.
const oneOf = <T extends object>(whole: { [K in keyof T]: fc.Arbitrary<T[K]> }): fc.Arbitrary<Partial<T>> =>
  fc.oneof(
    ...Object.entries(whole).map(([key, value]) => fc.record({ [key]: value as fc.Arbitrary<unknown> }))
  ) as never;
const SETTINGS: { [K in keyof Settings]: fc.Arbitrary<Settings[K]> } = {
  math: fc.nat(4).map((roll) => roll > 0),
  plugins: fc.oneof(fc.constant(PLUGINS), fc.subarray([...PLUGINS])),
  incrementalParse: fc.nat(3).map((roll) => (roll > 0 ? true : 'conservative')),
  preserveOrphanReferences: fc.boolean(),
};
const settingsArb: fc.Arbitrary<Settings> = fc.record(SETTINGS);
const settingArb = oneOf<Settings>({ ...SETTINGS, math: fc.boolean() });
const LOOK: { [K in keyof Look]: fc.Arbitrary<Look[K]> } = {
  components: fc.constantFrom(0, 1, 2),
  urlTransform: fc.constantFrom(0, 1, 2),
  metadata: fc.constantFrom(0, 1, 2),
  labels: fc.boolean(),
  strict: fc.boolean(),
  preprocessed: fc.boolean(),
};

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 16,
    arbitrary: fc.record({
      kind: fc.constant('append' as const),
      chunk: chunkArb,
      length: fc.oneof(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 90 })),
      inside: fc.oneof(
        { weight: 3, arbitrary: fc.constant(0) },
        { weight: 1, arbitrary: fc.integer({ min: 1, max: 5 }) }
      ),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('rewrite' as const),
      chunk: chunkArb,
      keep: percentArb,
      text: textArb,
      shown: fc.integer({ min: 1, max: 400 }),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('edit' as const),
      chunk: chunkArb,
      at: percentArb,
      cut: fc.integer({ min: 0, max: 3 }),
      insert: fc.constantFrom(
        '',
        'x',
        '\n\n',
        '$$',
        '`',
        '\n```\n',
        '</div>',
        '<xmp>',
        '\n\n</xmp>\n\n',
        '\n\n[a]: /new\n\n',
        '[^a]'
      ),
    }),
  },
  {
    weight: 5,
    arbitrary: fc.record({
      kind: fc.constant('swap' as const),
      chunk: chunkArb,
      at: percentArb,
      pair: fc.nat(SWAPS.length - 1),
    }),
  },
  { weight: 6, arbitrary: fc.record({ kind: fc.constant('cite' as const), chunk: chunkArb }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('undo' as const), chunk: chunkArb }) },
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('streaming' as const), chunk: chunkArb, complete: fc.boolean() }),
  },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('settings' as const), chunk: chunkArb, settings: settingArb }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant('look' as const),
      chunk: chunkArb,
      part: fc.constantFrom(...(Object.keys(LOOK) as Array<keyof Look>)),
      by: fc.integer({ min: 1, max: 2 }),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('hide' as const), chunk: chunkArb, briefly: fc.boolean() }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('insert' as const), at: fc.nat(3), added: newChunkArb }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('remove' as const), chunk: chunkArb }) },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('move' as const), chunk: chunkArb, together: fc.boolean() }),
  },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('reorder' as const), chunk: chunkArb }) }
);

export const sessionArb: fc.Arbitrary<Session> = fc.record({
  coordinated: fc.nat(2).map((roll) => roll > 0),
  indexed: fc.boolean(),
  first: fc.array(newChunkArb, { minLength: 1, maxLength: 3 }),
  settings: settingsArb,
  look: fc.record(LOOK),
  steps: fc.array(stepArb, { minLength: 8, maxLength: 20 }),
});

/** Cut `text` at most `length` units in, never inside a surrogate pair. */
function take(text: string, length: number): string {
  const last = text.charCodeAt(length - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? length + 1 : length);
}
const share = (text: string, percent: number): string => take(text, Math.floor((text.length * percent) / 100));

/** Text that cites the note a chunk shown below this one cites first, and
 *  defines it if the document does not. */
function citeBelow(chunks: readonly SessionChunk[], chunk: SessionChunk): string | undefined {
  if (chunk.hidden) return undefined;
  const shown = chunks.filter((item) => !item.hidden && item.documentId === chunk.documentId);
  const [mark] = shown.slice(shown.indexOf(chunk) + 1).flatMap((item) => /\[\^\w+\](?!:)/.exec(item.content) ?? []);
  if (mark === undefined) return undefined;
  return shown.some((item) => item.content.includes(`${mark}:`)) ? mark : `${mark}\n\n${mark}: cited`;
}

/** Every state the page goes through, with the step that led to it. Steps
 *  that change nothing are left out. */
export function* sessionStates(session: Session): Generator<{ why: StepKind; chunks: readonly SessionChunk[] }> {
  const { coordinated, indexed, settings, look } = session;
  let mounted = 0;
  /** What has not streamed yet, and what the chunk showed before. */
  const rest = new Map<string, { pending: string; before: string }>();
  const create = ({ text, shown }: NewChunk): SessionChunk => {
    const key = `c${mounted++}`;
    const content = share(text, shown);
    rest.set(key, { pending: text.slice(content.length), before: '' });
    return {
      key,
      documentId: 'one',
      hidden: false,
      content,
      streaming: true,
      ...settings,
      look,
    };
  };
  let chunks = session.first.slice(0, coordinated ? 3 : 1).map(create);
  const state = (why: StepKind) => {
    if (indexed) chunks = chunks.map((chunk, documentIndex) => ({ ...chunk, documentIndex }));
    return { why, chunks };
  };
  yield state('first');
  for (const step of session.steps) {
    if (step.kind === 'insert') {
      if (!coordinated || chunks.length >= 3) continue;
      const at = step.at % (chunks.length + 1);
      chunks = [...chunks.slice(0, at), create(step.added), ...chunks.slice(at)];
      yield state(step.kind);
      continue;
    }
    const candidates = step.kind === 'cite' ? chunks.filter((item) => citeBelow(chunks, item)) : chunks;
    if (candidates.length === 0) continue;
    const chunk = candidates[step.chunk % candidates.length];
    const { pending, before } = rest.get(chunk.key)!;
    const change = (next: Partial<SessionChunk>) => {
      chunks = chunks.map((item) => (item.key === chunk.key ? { ...item, ...next } : item));
    };
    const write = (content: string, left = pending) => {
      rest.set(chunk.key, { pending: left, before: chunk.content });
      change({ content });
      return content !== chunk.content;
    };
    let changed = true;
    switch (step.kind) {
      case 'append': {
        const opener = step.inside > 0 ? /\$\$\n?|\\\[\n?|```math\n/.exec(pending) : null;
        const length = opener ? opener.index + opener[0].length + step.inside : step.length;
        const next = take(pending, length);
        changed = write(chunk.content + next, pending.slice(next.length));
        // A stopped answer goes on.
        if (changed) change({ streaming: true });
        break;
      }
      case 'rewrite': {
        const next = take(step.text, step.shown);
        changed = write(share(chunk.content, step.keep) + next, step.text.slice(next.length));
        break;
      }
      case 'edit': {
        const kept = share(chunk.content, step.at);
        changed = write(kept + step.insert + chunk.content.slice(kept.length + step.cut));
        break;
      }
      case 'swap': {
        const [from, to] = SWAPS[step.pair];
        const found = chunk.content.indexOf(from, Math.floor((chunk.content.length * step.at) / 100));
        changed = found >= 0 && write(chunk.content.slice(0, found) + to + chunk.content.slice(found + from.length));
        break;
      }
      case 'cite':
        // The mark further down is then no longer the first.
        write(`${chunk.content}\n\n${citeBelow(chunks, chunk)}`);
        break;
      case 'undo':
        // The page shows an earlier text again, as after a discarded render.
        changed = write(before, chunk.content.startsWith(before) ? chunk.content.slice(before.length) + pending : '');
        break;
      case 'streaming':
        // An answer ends complete, or where the reader stopped it.
        if (chunk.streaming && step.complete) write(chunk.content + pending, '');
        change({ streaming: !chunk.streaming });
        break;
      case 'settings':
        change(step.settings);
        break;
      case 'look': {
        const value = chunk.look[step.part];
        const next = typeof value === 'boolean' ? !value : (value + step.by) % 3;
        change({ look: { ...chunk.look, [step.part]: next } });
        break;
      }
      case 'hide':
        change({ hidden: !chunk.hidden });
        if (step.briefly) {
          yield state(step.kind);
          change({ hidden: chunk.hidden });
        }
        break;
      case 'remove':
        changed = coordinated;
        if (changed) chunks = chunks.filter((item) => item !== chunk);
        break;
      case 'move':
        changed = coordinated;
        if (changed) {
          // One chunk, or the whole document gets another id.
          const documentId = chunk.documentId === 'one' ? 'two' : 'one';
          chunks = chunks.map((item) =>
            item === chunk || (step.together && item.documentId === chunk.documentId) ? { ...item, documentId } : item
          );
          // What the marks follow now shows once one before them is added.
          const above = chunks.find((item) => citeBelow(chunks, item));
          if (step.together && above) {
            yield state(step.kind);
            const content = `${above.content}\n\n${citeBelow(chunks, above)}`;
            chunks = chunks.map((item) => (item === above ? { ...item, content } : item));
          }
        }
        break;
      case 'reorder':
        // Mounted chunks may only trade places when they state an index.
        changed = coordinated && indexed && chunk !== chunks.at(-1);
        if (changed) chunks = [...chunks.filter((item) => item !== chunk), chunk];
        break;
    }
    if (changed) yield state(step.kind);
  }
}
