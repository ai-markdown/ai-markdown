# Language detection rules

[`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) scores syntax patterns and returns `language: null` when the evidence is weak.

## How it works

1. Valid JSON objects and arrays up to 2,000,000 characters return `json` with a confidence of 0.98.
2. Otherwise the detector masks the contents of nested code fences, keeping the fence lines.
3. Matching rules add or subtract points. For code longer than 20,000 characters, they inspect the first and last 10,000.
4. The best language is returned if its confidence is at least 0.8.

### Scoring

- **Confidence** - score (55%), lead over the next language (30%) and variety of evidence (15%). A single match caps confidence at 0.72. Snippets under 30 characters reduce it by 20%.
- **Definitive rules** - set a floor of 0.95 after these adjustments if exactly one remaining language has a definitive match and it leads.
- **Impossible languages** - three rules exclude languages by how the code starts: `<script>`, `<?php` or a triple-quoted docstring.
- **Ties** - decided by the amount of evidence, then by popularity (TIOBE, September 2026, with estimates for 18 unranked languages).
- **Close relatives** - if the top two share the JavaScript, C or CSS family and confidence falls below 0.8, the detector compares the leader with the strongest result outside that family. If confidence reaches 0.8, it returns the leader at 0.8.
- **Candidates** - need at least 3 points and 40% of the best score.

### Streaming strategies

The language families are JavaScript/TypeScript/JSX/TSX, C/C++/Objective-C, HTML/XML/Vue/Svelte, CSS/SCSS/Less, JSON/YAML/TOML/INI, Bash/PowerShell, Java/Kotlin/Groovy/Scala and MATLAB/Julia. Other languages each form their own family.

- `update` ignores lower confidence on appends. By default it checks again when the text has grown by at least 80 characters **and** 50% since the last check. A confidence of 0.9 or higher locks the result.
- `finalize` checks the full block even when locked. It accepts a result in the same family even at lower confidence, and keeps the previous language if no language is detected.
- Both methods require a confidence gain of at least `familySwitchMargin` (default 0.1) to change families.
- Call `reset()` on replacement. Between full prefix checks the detector compares the last 64 characters of the previous input only after growth of 256 characters or 1/32 of its length, whichever is greater.

## Benchmarks

Run both commands from the repository root. The download **deletes and recreates** the listed `<split>/<language>` directories under `code-language-detector-corpus` in the system temporary directory.

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs
pnpm --filter @ai-markdown/code-language-detector evidence
```

- To use a dedicated directory elsewhere, export its absolute path as `CORPUS_DIR` before both commands and append `"$CORPUS_DIR"` to the `node` command. The benchmark reads the environment variable.
- `CORPUS_FILES_PER_LANGUAGE` limits the streaming sample per language (default 25). Files with the same first three non-empty lines count once per language.
- Under `packages/code-language-detector/`, `scripts/github-tune.tsv` lists the files used to design rules. `scripts/github-holdout.tsv` lists the files used only for measurement.
- Once a holdout file has shaped a rule, move the list to the tuning set and choose new files without running the detector on them.
- Every file is pinned to a commit. The files keep their own licenses, so do not commit them.

See [Accuracy](../../../../packages/code-language-detector/README.md#accuracy) for the holdout results and metric definitions. On the tuning set, 78.9% of snippets got a result, of which 94.1% matched exactly and 99.6% matched the language family. No file showed a cross-family misdetection during streaming.

The test suite also requires no false positives and 100% precision on 78 synthetic samples. It currently detects 59 of them, and 19 must stay undetected.

## Adding rules

1. Add the rule to `src/rules/<language>.ts`. Register a new file in `src/rules/index.ts`.
2. Add a sample to `src/__tests__/fixtures.ts`, and one of the language it is most easily confused with.
3. Run `pnpm --filter @ai-markdown/code-language-detector test`.
4. Run the [benchmarks](#benchmarks). The share of files with any cross-family misdetection during streaming must not rise on either set. Check that one-shot same-family precision (`loose`) holds for the affected languages on the holdout set.

A new language also needs:

- a member in `CodeLanguage`, names in `src/aliases.ts` and a value in `src/popularity.ts`
- a group in `src/families.ts` if it has close relatives
- files from different repositories in both lists

<span id="design-principles"></span>

## Rule design

- Do not use keywords that many languages share, such as `if` or `class`.
- Give equal points to languages that share the syntax. `int main()` is as common in C as in C++.
- Subtract points for unlikely languages. `interface Foo` counts for TypeScript and against JavaScript.
- Mark a rule `definitive` only if the pattern cannot appear in the strings, comments or imports of another language.
- Use `excludes` only for rules anchored at the start of the code.
- Ignore code in comments and strings, and shell commands inside YAML or Dockerfiles.
- Be careful with the `i` flag. `FROM node:20` is a Dockerfile, and `from os` is Python.
- Two optimizations did not pay off: checking for literals before each regular expression (1.2 times faster), and a 6 KB input limit (2 points less coverage).
