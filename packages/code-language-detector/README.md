# @ai-markdown/code-language-detector

[Documentation](https://ai-markdown.github.io/docs/plugins/code-language-detector/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions)
[![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/code-language-detector)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)

Detects the language of a code block without a language tag and returns a name for Shiki or highlight.js.

- **42 languages** - about 335 rules, no runtime dependencies, synchronous.
- **Streaming** - a stable result while the code is still being written.
- **Cautious** - returns `null` and a list of candidates when the evidence is weak.
- **Name conversion** - maps names such as `objc` or `Makefile` to the name your highlighter uses.

The [code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/) of React, Vue and Mantine already use it. Install it only for your own renderer.

## Install

```bash
pnpm add @ai-markdown/code-language-detector
```

<span id="use"></span>
<span id="one-shot-detection"></span>

## Usage

Pass a complete snippet:

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const result = detectLanguage('fn main() {\n    let mut total = 0;\n}');

result.language; // 'rust', or null when the evidence is not enough
result.candidates; // ['rust']
```

`language` is a `CodeLanguage` value. The values are Shiki language IDs, so you can compare them with strings.

### Choose a function

| Input                                 | Use                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| A fence with a language name          | [`normalizeHighlightJsLanguage` or `normalizeShikiLanguage`](#normalizing-language-names) |
| A complete snippet without a name     | `detectLanguage`                                                                          |
| A snippet that is still being written | [`StreamingLanguageDetector`](#streaming)                                                 |
| The same snippets on every render     | [`DetectionCache`](#cache)                                                                |

A name on the fence is more reliable than detection. Detect only when there is none.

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

- Pass the complete code so far, not only the new part.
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

### highlight.js

Use the name on the fence, or detect the language when there is none:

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

```ts
import { bundledLanguages, codeToHtml } from 'shiki';
import { detectLanguage, normalizeShikiLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeShikiLanguage(language) : 'text';
  return codeToHtml(code, { lang: name in bundledLanguages ? name : 'text', theme: 'github-light' });
}
```

The functions return a name, not a loaded grammar. Check that your highlighter has the language, and fall back to plain text.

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

Measured on 504 files from 236 public repositories, 12 per language. The rules were never adjusted to these files.

| Complete snippet of 8 to 35 lines    | Result |
| ------------------------------------ | ------ |
| Language detected                    | 74.7%  |
| Exact language correct               | 88.5%  |
| Correct language or a close relative | 96.8%  |

| Streaming, first 40 lines         | Result                         |
| --------------------------------- | ------------------------------ |
| Detected within 40 lines          | 85.8%                          |
| Final result correct              | 90.8%                          |
| First correct result              | Line 7 (median), line 27 (p90) |
| Switched to an unrelated language | 2.4% of files                  |

502 files count for snippets and 457 for streaming, after skipping very short and duplicate files.

### Performance

| Scenario                                                | Time                                             |
| ------------------------------------------------------- | ------------------------------------------------ |
| One snippet of 8 to 35 lines                            | 0.32 ms (median), 0.6 ms (p95)                   |
| One snippet of 20,000 characters                        | 5.6 to 7.7 ms                                    |
| All detection for one streamed block, 7.9 KB on average | 3.0 ms (median), 8.4 ms (p90), 34.9 ms (maximum) |

Measured on an Apple M3 Max with Node.js 24. The second row comes from an earlier prototype.

<span id="known-limitations"></span>

## Limitations

- **TypeScript without type annotations** is reported as `javascript`. C++ that is also valid C is reported as `c`, and simple SCSS or Less as `css`.
- **HTML and XML** are easy to confuse, for example with SVG. Use the same grammar for both.
- **Code from the middle of a file** is less reliable, for example Python that contains a long SQL string.
- **`build.gradle.kts`** is detected as `groovy`.
- **Long input** is read only in part: the first and last 10,000 characters.

<span id="footguns"></span>

## FAQ

### The language is `null`

Short or generic code, such as `npm install foo`, has too little evidence. Show it as plain text. Use `candidates` only if you know more, for example the file name.

### The language stays `null` while streaming

Check that you pass the complete code so far. A detector that receives only the new part starts again on every call.

### The language changes while streaming

A change to a close relative is normal. A TSX file is `typescript` until its first JSX tag. A change to an unrelated language is rare and needs clearly stronger evidence.

### The language does not change after `finalize`

`finalize` keeps the streamed result unless another language is clearly better. Call `detectLanguage(code)` for a result that ignores the stream.

### The language of the previous block appears

The detector was reused. It notices a longer replacement only after some growth: 256 characters, or 1/32 of the text if that is more. Create a new detector or call `reset()`.

### The confidence is exactly 0.8

The group of languages is certain, but not the member: JavaScript or TypeScript, C or C++, CSS, SCSS or Less. Check `candidates` if you need the exact one.

## How it works

1. Valid JSON objects and arrays return `json` with a confidence of 0.98.
2. The content of nested code fences is removed.
3. Every rule adds points to some languages and subtracts points from others.
4. The best language is returned if its confidence is at least 0.8.

### Scoring

- **Confidence** - score (55%), lead over the next language (30%) and variety of evidence (15%). A single match is capped at 0.72, and very short code is reduced.
- **Definitive rules** - raise the confidence to 0.95 when exactly one language has such a match and it also leads.
- **Impossible languages** - three rules exclude languages by how the code starts: `<script>`, `<?php` or a triple-quoted docstring.
- **Ties** - decided by the amount of evidence, then by popularity (TIOBE, September 2026, with estimates for 18 unranked languages).
- **Close relatives** - a tie between JavaScript and TypeScript, C and C++, or CSS, SCSS and Less returns the best one at 0.8.
- **Candidates** - need at least 3 points and 40% of the best score.

### Streaming strategies

- Lower confidence never replaces a result.
- Close relatives may replace each other. The groups are JavaScript/TypeScript/JSX/TSX, C/C++/Objective-C, HTML/XML/Vue/Svelte, CSS/SCSS/Less, JSON/YAML/TOML/INI, Bash/PowerShell, Java/Kotlin/Groovy/Scala and MATLAB/Julia.
- Detection runs only after enough growth, so the total time grows linearly with the text.
- Text that does not continue the previous text resets the detector. Between full comparisons, only the last 64 checked characters are compared.

## Development

### Benchmarks

Download the corpus, then measure accuracy and streaming:

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs [corpus-dir]
pnpm --filter @ai-markdown/code-language-detector evidence
```

- `scripts/github-tune.tsv` lists the files used to design rules. `scripts/github-holdout.tsv` lists the files used only for measurement.
- Once a holdout file has shaped a rule, move the list to the tuning set and choose new files without running the detector on them.
- The default directory is `code-language-detector-corpus` in the system's temporary directory. Set `CORPUS_DIR` for another one, and `CORPUS_FILES_PER_LANGUAGE` to change the streaming sample (default 25).
- Every file is pinned to a commit. The files keep their own licenses, so do not commit them.

| Set     | Detected | Exact | Exact or related | Switched while streaming |
| ------- | -------- | ----- | ---------------- | ------------------------ |
| Holdout | 74.7%    | 88.5% | 96.8%            | 2.4%                     |
| Tuning  | 78.9%    | 94.1% | 99.6%            | 0%                       |

The test suite also requires no false positives and 100% precision on 78 synthetic samples. It currently detects 59 of them, and 19 must stay undetected.

### Adding rules

1. Add the rule to `src/rules/<language>.ts`. Register a new file in `src/rules/index.ts`.
2. Add a sample to `src/__tests__/fixtures.ts`, and one of the language it is most easily confused with.
3. Run `pnpm --filter @ai-markdown/code-language-detector test`.
4. Run the [benchmarks](#benchmarks). The streaming switch rate must not rise on either set, and "exact or related" must not drop on the holdout set.

A new language also needs:

- a member in `CodeLanguage`, names in `src/aliases.ts` and a value in `src/popularity.ts`
- a group in `src/families.ts` if it has close relatives
- files from different repositories in both lists

<span id="design-principles"></span>

### Rule design

- Do not use keywords that many languages share, such as `if` or `class`.
- Give equal points to languages that share the syntax. `int main()` is as common in C as in C++.
- Subtract points for unlikely languages. `interface Foo` counts for TypeScript and against JavaScript.
- Mark a rule `definitive` only if the pattern cannot appear in the strings, comments or imports of another language.
- Use `excludes` only for rules anchored at the start of the code.
- Ignore code in comments and strings, and shell commands inside YAML or Dockerfiles.
- Be careful with the `i` flag. `FROM node:20` is a Dockerfile, and `from os` is Python.
- Two optimizations did not pay off: checking for literals before each regular expression (1.2 times faster), and a 6 KB input limit (2 points less coverage).

## Versioning

This package has its own version number. A rule change can change the result for some code.

## License

MIT. The C, C++ and Objective-C discrimination patterns and the MATLAB `%` comment rule derive from [GitHub Linguist](https://github.com/github-linguist/linguist)'s heuristics (MIT); see [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE) for attribution.
