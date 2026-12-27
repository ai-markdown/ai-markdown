# AI Markdown documentation workspace

Private Astro Starlight application. See [Documentation site](https://ai-markdown.github.io/docs/guides/documentation-site/) for commands, canonical content ownership, link handling and static deployment settings.

From the repository root, run `pnpm dev:docs`. Production output is `apps/docs/dist/`.

The public website is [ai-markdown.github.io](https://ai-markdown.github.io/). Author guides in `content/guides/`; `src/content/docs/` is generated and must not be edited. Adapter references live in `content/reference/`. The Styles, Core, Engine and standalone tool references use the package READMEs. Add the matching Chinese sources under `content/translations/zh-cn/` and update `scripts/navigation.mjs` for both languages.
