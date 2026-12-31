# AI Markdown documentation workspace

This Astro Starlight app builds the [English](https://ai-markdown.github.io/docs/) and [Simplified Chinese](https://ai-markdown.github.io/zh-cn/docs/) documentation.

## Run locally

From the repository root, run `pnpm install` and `pnpm dev:docs`. You can edit the docs without building the renderer packages.

## Homepage

Both homepage routes use [Home.astro](./src/components/Home.astro). The [homepage components](./src/components/home/) own the bilingual markup, demos, and artwork. The demos use the published React and Vue adapters. To update them, change the five matching `@ai-markdown/*` versions in this app's `package.json` together and refresh the pnpm lockfile. The version link reads the React dependency directly.

The moon study compares each incremental parse with a full parse during the Astro build. For a browser check, open the production preview at `/` and `/zh-cn/`. Check that the initial answer needs no Mermaid requests. Then open `#try`, `#report`, and `#start` directly, switch frameworks, and verify that the setup code and guide links follow the selection.

## Find the source

| Page                               | Edit                                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Introduction                       | [`content/index.md`](./content/index.md)                                                                                                                                                                      |
| Task guides and API pages          | [`content/guides/`](./content/guides/)                                                                                                                                                                        |
| React, Vue and Mantine references  | [`content/reference/`](./content/reference/). Their npm READMEs have separate quick starts.                                                                                                                   |
| Styles, Core and Engine references | [Styles](../../packages/styles/README.md), [Core](../../packages/core/README.md) and [Engine](../../packages/engine/README.md) package READMEs                                                                |
| Standalone tools                   | [KaTeX](../../packages/rehype-katex/README.md), [text highlighting](../../packages/remark-mark-highlight/README.md) and [language detection](../../packages/code-language-detector/README.md) package READMEs |
| Navigation in both languages       | [`scripts/navigation.mjs`](./scripts/navigation.mjs)                                                                                                                                                          |

For each English page, mirror its repository path under [`content/translations/zh-cn/`](./content/translations/zh-cn/). For example, [the Core translation](./content/translations/zh-cn/packages/core/README.md) follows `packages/core/README.md`. Keep existing anchor IDs so links work in both languages.

Astro generates `src/content/docs/` from these sources. Edit the originals listed above.

## Check a change

```bash
pnpm check:docs
pnpm build:docs
pnpm test:docs
```

Rebuild after each edit. The tests check links and anchors against `apps/docs/dist/`, including links from the root and package READMEs. Use `pnpm preview:docs` to try the production build and search.

See the [documentation site guide](https://ai-markdown.github.io/docs/guides/documentation-site/) for new pages, redirects and deployment settings.
