# @ai-markdown/code-language-detector

[Documentation](https://ai-markdown.github.io/docs/plugins/code-language-detector/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/plugins/code-language-detector/) · [Detection rules](https://ai-markdown.github.io/docs/guides/language-detection-rules/)

[![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions)
[![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/code-language-detector)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)

Detect the language of an unlabelled code block or convert a fence label to the name Shiki or highlight.js expects. The detector runs synchronously, recognizes [42 languages](#supported-languages) and has no runtime dependencies.

The [code block components](https://ai-markdown.github.io/docs/guides/code-blocks/) for React, Vue and Mantine already use it. Install it directly for your own highlighter or [streaming renderer](#streaming).

## Install

```bash
pnpm add @ai-markdown/code-language-detector
```

<span id="use"></span>
<span id="one-shot-detection"></span>

## Usage

Use the fence label when present. For an unlabelled snippet, save this as `detect.mjs` and run `node detect.mjs` with Node.js 22.12 or later.

```js
import { detectLanguage } from '@ai-markdown/code-language-detector';

for (const code of ['fn main() {\n    let mut total = 0;\n}', 'x = 1']) {
  const result = detectLanguage(code);
  console.log(result.language ?? 'text');
}
```

```text
rust
text
```

The first snippet has Rust's `let mut`. Several languages allow `x = 1`, so `language` is `null` and the example falls back to plain text. The [result](#detection-result) also lists candidates. A detected `CodeLanguage` uses Shiki's language ID.

### Choose a function

| Input                                 | Use                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| A fence with a language name          | [`normalizeHighlightJsLanguage` or `normalizeShikiLanguage`](#normalizing-language-names) |
| A complete snippet without a name     | `detectLanguage`                                                                          |
| A snippet that is still being written | [`StreamingLanguageDetector`](#streaming)                                                 |
| The same snippets on every render     | [`DetectionCache`](#cache)                                                                |

## Streaming

Create one detector per code block. Call `update` while the code grows and `finalize` when the fence closes:

```ts
import { StreamingLanguageDetector } from '@ai-markdown/code-language-detector';

export async function renderStream(chunks: AsyncIterable<string>, render: (code: string, language: string) => void) {
  const detector = new StreamingLanguageDetector();
  let code = '';
  for await (const chunk of chunks) {
    code += chunk;
    render(code, detector.update(code).language ?? 'text');
  }
  render(code, detector.finalize(code).language ?? 'text');
}
```

- Pass all code received so far, not only the new part.
- Most calls return the previous result without detecting again.
- Call `reset()` when you know that the block was replaced.

| Option               | Type     | Default | Description                                                |
| -------------------- | -------- | ------- | ---------------------------------------------------------- |
| `lockConfidence`     | `number` | `0.9`   | Confidence at which the result is fixed until `finalize`   |
| `growthRatio`        | `number` | `0.5`   | Relative growth before the next detection                  |
| `minGrowthChars`     | `number` | `80`    | Minimum growth in characters before the next detection     |
| `familySwitchMargin` | `number` | `0.1`   | Extra confidence needed to switch to an unrelated language |

<span id="cache-across-renders"></span>

## Cache

Reuse results across renders:

```ts
import { DetectionCache } from '@ai-markdown/code-language-detector';

const cache = new DetectionCache(500);
const { language } = cache.detect('SELECT id FROM users WHERE active = 1;');
```

- The default limit is 500 results. The least recently used one is removed first.
- `0` turns the cache off. Negative or fractional values throw `RangeError`.

## Highlighter names

Pass the language name from the fence as `info`, or an empty string to detect the language. Install the highlighter you use.

### highlight.js

```bash
pnpm add highlight.js
```

Load a theme such as `highlight.js/styles/github.css` on the page that displays the HTML.

```ts
import hljs from 'highlight.js';
import { detectLanguage, normalizeHighlightJsLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeHighlightJsLanguage(language) : 'plaintext';
  return hljs.highlight(code, { language: hljs.getLanguage(name) ? name : 'plaintext' }).value;
}
```

### Shiki

```bash
pnpm add shiki
```

```ts
import { bundledLanguages, codeToHtml } from 'shiki';
import { detectLanguage, normalizeShikiLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeShikiLanguage(language) : 'text';
  return codeToHtml(code, { lang: name in bundledLanguages ? name : 'text', theme: 'github-light' });
}
```

The normalization functions return a name. Check that your highlighter has the grammar and fall back to plain text if it is missing.

### Normalizing language names

Both functions ignore case and surrounding spaces and always return a string. An unknown name comes back in lower case.

| Fence name                     | `normalizeHighlightJsLanguage` | `normalizeShikiLanguage` |
| ------------------------------ | ------------------------------ | ------------------------ |
| `objc`                         | `objectivec`                   | `objective-c`            |
| `vue`                          | `xml`                          | `vue`                    |
| `txt`, `text`, `plain`, empty  | `plaintext`                    | `text`                   |
| `console`                      | `shell`                        | `shellsession`           |
| `batch`, `bat`, `cmd`          | `dos`                          | `bat`                    |
| `Makefile`                     | `makefile`                     | `make`                   |
| `coffee`                       | `coffeescript`                 | `coffee`                 |
| `viml`                         | `vim`                          | `viml`                   |
| `jinja2`                       | `django`                       | `jinja`                  |
| `proto`                        | `protobuf`                     | `proto`                  |
| `patch`                        | `diff`                         | `diff`                   |
| `ndjson`                       | `json`                         | `jsonl`                  |
| `mm`, `objective-c++`          | `objectivec`                   | `objective-cpp`          |
| `haskell`, `jsonc` (any other) | lower-cased only               | lower-cased only         |

The table also covers Fortran, Delphi, Mathematica, Common Lisp, Elixir and Perl.

<span id="converters"></span>

### Converting a `CodeLanguage`

`toShikiLanguage` returns the value unchanged. `toHighlightJsLanguage` changes these names:

| `CodeLanguage`          | highlight.js name          |
| ----------------------- | -------------------------- |
| `objective-c`           | `objectivec`               |
| `vb`                    | `vbnet`                    |
| `asm`                   | `x86asm`                   |
| `jsx`, `tsx`            | `javascript`, `typescript` |
| `html`, `vue`, `svelte` | `xml`                      |

`zig` stays `zig`, but highlight.js needs a third-party grammar for it.

### Checking for a supported language

`normalizeCodeLanguage` returns the `CodeLanguage` for a name, file extension or alias:

```ts
import { normalizeCodeLanguage } from '@ai-markdown/code-language-detector';

normalizeCodeLanguage('py'); // CodeLanguage.Python
normalizeCodeLanguage('x86asm'); // CodeLanguage.Assembly
normalizeCodeLanguage('haskell'); // null: not one of the 42
```

- `null` means that the name is not one of the 42 languages. The highlighter may still support it.
- Ambiguous names return `null`: `m`, `s`, `sc`, `conf`, `cfg`, `console`, `sass`, `gradle`, `jsp` and `mm`.
- `jsonc` and `json5` also return `null`, because they are not plain JSON. `h` returns C.

## API

| Export                                    | Description                                                             |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `detectLanguage(code)`                    | Detects one snippet and returns a `LanguageDetectionResult`             |
| `StreamingLanguageDetector`               | `update(code)`, `finalize(code)`, `reset()` and `current`               |
| `DetectionCache`                          | `new DetectionCache(limit = 500)`, `detect(code)`, `clear()` and `size` |
| `normalizeHighlightJsLanguage(name)`      | highlight.js name for a name on a fence                                 |
| `normalizeShikiLanguage(name)`            | Shiki name for a name on a fence                                        |
| `normalizeCodeLanguage(name)`             | `CodeLanguage` for a name, or `null`                                    |
| `toHighlightJsLanguage(language)`         | highlight.js name for a `CodeLanguage`                                  |
| `toShikiLanguage(language)`               | Shiki name for a `CodeLanguage`                                         |
| `CodeLanguage`                            | Enum of the 42 languages                                                |
| `LanguageDetectionResult` (type)          | The result                                                              |
| `StreamingLanguageDetectorOptions` (type) | The [streaming options](#streaming)                                     |

### Detection result

| Field        | Type                      | Description                                                               |
| ------------ | ------------------------- | ------------------------------------------------------------------------- |
| `language`   | `CodeLanguage \| null`    | The language, named from a confidence of 0.8                              |
| `confidence` | `number`                  | 0 to 1                                                                    |
| `candidates` | `readonly CodeLanguage[]` | Up to four languages, best first. Can be filled when `language` is `null` |
| `evidence`   | `readonly string[]`       | IDs of the matching rules, for debugging                                  |

Results are shared between callers. Do not modify them.

## Supported languages

`*` marks languages with signatures that settle the result, such as `<?php` or `let mut`.

| Group             | Languages                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C family          | `c` · `cpp`\* · `objective-c`\*                                                                                                                              |
| ECMAScript        | `javascript` · `typescript` · `jsx` · `tsx`                                                                                                                  |
| JVM / .NET        | `java`\* · `csharp`\* · `kotlin`\* · `groovy`\* · `scala`\*                                                                                                  |
| Modern C-like     | `go`\* · `rust`\* · `swift`\* · `zig`\* · `dart`\*                                                                                                           |
| Markup / docs     | `html`\* · `xml`\* · `markdown`                                                                                                                              |
| Data / config     | `json` · `yaml` · `toml`\* · `ini`                                                                                                                           |
| Stylesheets       | `css` · `scss`\* · `less`\*                                                                                                                                  |
| Single-file comps | `vue`\* · `svelte`\*                                                                                                                                         |
| Independent       | `sql`\* · `vb`\* · `python`\* · `ruby`\* · `matlab`\* · `julia`\* · `php`\* · `asm`\* · `lua` · `powershell`\* · `bash`\* · `applescript`\* · `dockerfile`\* |

<span id="accuracy-and-performance"></span>

## Accuracy

The holdout set contains 504 files from 236 public repositories, 12 per language. The rules were never tuned on these files. A family match includes the exact language and close relatives, such as JavaScript for TypeScript.

| One-shot detection, first 8 to 35 lines | Result | Counted over                      |
| --------------------------------------- | ------ | --------------------------------- |
| Language detected                       | 74.7%  | All 502 eligible snippets         |
| Exact match                             | 88.5%  | Snippets with a detected language |
| Family match                            | 96.8%  | Snippets with a detected language |

The streaming benchmark uses 457 files after filtering and deduplication. It calls `update` line by line for the first 40 lines, then `finalize` on that prefix.

| Streaming                                                           | Result                         |
| ------------------------------------------------------------------- | ------------------------------ |
| At least one family match during `update`                           | 85.8% of files                 |
| Family match after `finalize`                                       | 90.8% of files                 |
| First family match among files with a match during `update`         | Line 7 (median), line 27 (p90) |
| At least one wrong family during `update`, even on the first result | 2.4% of files                  |

### Performance

| Scenario                                                | Time                                             |
| ------------------------------------------------------- | ------------------------------------------------ |
| One snippet of 8 to 35 lines                            | 0.32 ms (median), 0.6 ms (p95)                   |
| One snippet of 20,000 characters                        | 5.6 to 7.7 ms                                    |
| All detection for one streamed block, 7.9 KB on average | 3.0 ms (median), 8.4 ms (p90), 34.9 ms (maximum) |

Measured on an Apple M3 Max with Node.js 24. The second row comes from an earlier prototype.

<span id="known-limitations"></span>

## Limitations

- **TypeScript without type annotations** can be reported as `javascript`. C++ that is also valid C can appear as `c`, and simple SCSS or Less as `css`.
- **HTML and XML** are easy to confuse, for example with SVG. Use the same grammar for both.
- **Code from the middle of a file** is less reliable, for example Python that contains a long SQL string.
- **`build.gradle.kts`** is detected as `groovy`.
- **Long input** - rules score the first and last 10,000 characters. Before scoring, the detector tries to parse JSON objects and arrays up to 2,000,000 characters in full.

<span id="footguns"></span>

## FAQ

### The language is `null`

Short or generic code, such as `npm install foo`, has too little evidence. Show it as plain text. Use `candidates` only if you know more, for example the file name.

### The language stays `null` while streaming

Pass all code received so far. Sending only the new part can reset the detector or leave a stale result.

### The language changes while streaming

A TSX file can first appear as `typescript` and change to `tsx` when JSX arrives. During appends, `update` ignores results with lower confidence.

### The language does not change after `finalize`

`finalize` keeps the previous language if the full block yields none. It accepts a same-family result even at lower confidence, but changing families still requires a gain of at least `familySwitchMargin`. Call `detectLanguage(code)` to ignore the stream history.

### The language of the previous block appears

Create a new detector or call `reset()` when replacing a block. A longer replacement can go unnoticed until the next growth checkpoint, tail check or `finalize`.

### The confidence is exactly 0.8

0.8 is the threshold for naming a language. It can be a rounded score or a choice among close relatives such as C and C++. Check `candidates` and the file extension if the distinction matters.

<span id="how-it-works"></span>
<span id="scoring"></span>
<span id="streaming-strategies"></span>
<span id="benchmarks"></span>
<span id="adding-rules"></span>
<span id="rule-design"></span>
<span id="design-principles"></span>

## Development

See [Language detection rules](https://ai-markdown.github.io/docs/guides/language-detection-rules/) for scoring, benchmarks and adding rules.

## Versioning

This package has its own version number. A rule change can change the result for some code.

## License

MIT. The C, C++ and Objective-C discrimination patterns and the MATLAB `%` comment rule derive from [GitHub Linguist](https://github.com/github-linguist/linguist)'s heuristics (MIT); see [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE) for attribution.
