# Language detection rules

How [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) scores code, and how to measure and add rules.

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

## Benchmarks

Download the corpus, then measure accuracy and streaming:

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs [corpus-dir]
pnpm --filter @ai-markdown/code-language-detector evidence
```

- `scripts/github-tune.tsv` lists the files used to design rules. `scripts/github-holdout.tsv` lists the files used only for measurement.
- Once a holdout file has shaped a rule, move the list to the tuning set and choose new files without running the detector on them.
- The default directory is `code-language-detector-corpus` in the system's temporary directory. Set `CORPUS_DIR` for another one, and `CORPUS_FILES_PER_LANGUAGE` to change the streaming sample (default 25).
- Every file is pinned to a commit. The files keep their own licenses, so do not commit them.

The holdout results are in [Accuracy](../../../../packages/code-language-detector/README.md#accuracy). The tuning set reaches 78.9% detected, 94.1% exact and 99.6% exact or related, with no switch to an unrelated language while streaming.

The test suite also requires no false positives and 100% precision on 78 synthetic samples. It currently detects 59 of them, and 19 must stay undetected.

## Adding rules

1. Add the rule to `src/rules/<language>.ts`. Register a new file in `src/rules/index.ts`.
2. Add a sample to `src/__tests__/fixtures.ts`, and one of the language it is most easily confused with.
3. Run `pnpm --filter @ai-markdown/code-language-detector test`.
4. Run the [benchmarks](#benchmarks). The streaming switch rate must not rise on either set, and "exact or related" must not drop on the holdout set.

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
