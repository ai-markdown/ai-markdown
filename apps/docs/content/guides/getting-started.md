# Packages and compatibility

Most applications install one framework package and its peers. If you have not rendered anything yet, start with the [Quick start](quick-start.md). Use this page to add an optional part, check a version or plan an upgrade.

<span id="start-with-your-framework"></span>

## Features by framework

React 19 and Vue 3.5 have a package of their own, and you bring the interface. React applications can use the Mantine integration instead. Choose it when your application already uses Mantine 9, or when you want its typography, highlighted code and diagrams.

The [Quick start](quick-start.md) has a tab for each of the three. The table below shows what you get.

| Feature                                                                       | React                                   | Vue                                     | React + Mantine                              |
| ----------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------- | -------------------------------------------- |
| GFM, formulas, emoji, sanitized HTML                                          | Built in                                | Built in                                | Built in                                     |
| [Streaming cursor](streaming-cursor.md), [smooth output](smooth-streaming.md) | Built in                                | Built in                                | From `@ai-markdown/react`                    |
| [References across sections](documents-and-references.md)                     | Built in                                | Built in                                | From `@ai-markdown/react`                    |
| Default typography                                                            | Stylesheet from `@ai-markdown/styles`   | Stylesheet from `@ai-markdown/styles`   | Its own stylesheet                           |
| [Copy code](code-blocks.md)                                                   | Optional component                      | Optional component                      | Built in                                     |
| [Highlight code](code-blocks.md#highlighters)                                 | Optional component and your highlighter | Optional component and your highlighter | Built in, with a Mantine highlighter adapter |
| [Diagrams](diagrams.md)                                                       | Optional component                      | Optional component                      | Built in                                     |
| [Copy tables and download CSV](tables.md)                                     | Optional component                      | Optional component                      | Optional component                           |
| [Image preview](images.md)                                                    | Optional component                      | Optional component                      | Optional component                           |
| [Replace elements](custom-components.md)                                      | Components                              | Components or slots                     | Components                                   |

Optional components are part of the package. You import and register the ones you need.

<span id="choose-a-package"></span>

## Packages

Each name links to a reference that lists the import paths of that package.

| Package                                                                                        | Install it yourself to                                                                                 | Version          |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------- |
| [`@ai-markdown/react`](../reference/react.md)                                                  | Render Markdown in React                                                                               | Release train    |
| [`@ai-markdown/vue`](../reference/vue.md)                                                      | Render Markdown in Vue                                                                                 | Release train    |
| [`@ai-markdown/react-mantine`](../reference/react-mantine.md)                                  | Use Mantine typography, code blocks and diagrams, together with the React package                      | Release train    |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | Import the default typography or the stylesheets of the optional components                            | Release train    |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | Build an adapter for another framework, or reuse the logic behind the code, table and image components | Release train    |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Process Markdown strings and syntax trees without a framework                                          | Release train    |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | Render math in your own unified pipeline                                                               | Its own versions |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | Add the `==mark==` syntax to your own unified pipeline                                                 | Its own versions |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | Detect the language of unlabelled code, or translate fence names for a highlighter, in your own code   | Its own versions |

The React and Vue packages bring core and engine with them at the same version. Engine brings the KaTeX and highlight plugins. Core brings the language detector. Add one of these to your own dependencies only when your code imports it.

The legacy `@ai-react-markdown/core` was a React renderer, and `@ai-markdown/react` replaces it. The new `@ai-markdown/core` has no React or Vue components. Read the [migration guide](framework-transition.md) before renaming imports.

<span id="install-only-what-you-use"></span>

## Installation

`katex` is a required peer of every package here that renders or parses math, even when your content has none. Import its stylesheet only when you display formulas.

### Framework packages

<!-- framework-tabs -->

**React**

<span id="react-19"></span>

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

Leave out `@ai-markdown/styles` when you supply all the CSS yourself.

**Vue**

<span id="vue-35"></span>

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

Leave out `@ai-markdown/styles` when you supply all the CSS yourself. See [Published release and main](#published-release-and-main) for the Vue patch version.

**React + Mantine**

<span id="react-with-mantine-9"></span>

For a project that already has React 19 and `@mantine/core` 9:

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 mermaid@^12.4.1 katex
```

Keep the `@mantine/*` packages on one version. You can leave out `highlight.js` if you give Mantine another highlighter, and `mermaid` if you use the [independent entry](#default-and-independent-entries). This integration has its own stylesheet, so its typography does not need `@ai-markdown/styles`.

<!-- /framework-tabs -->

The [Quick start](quick-start.md) continues with the stylesheets, providers and the first render.

<span id="a-unified-pipeline"></span>

### Standalone plugins

The three tools below work without a framework package, core or engine. Run only the lines you need.

```bash
# Math, after remark-math and remark-rehype
pnpm add @ai-markdown/rehype-katex katex@^0.19

# ==mark== syntax
pnpm add @ai-markdown/remark-mark-highlight

# Language detection
pnpm add @ai-markdown/code-language-detector
```

Their references give complete pipelines: [math](../../../../packages/rehype-katex/README.md#render-markdown), [highlighted text](../../../../packages/remark-mark-highlight/README.md#use) and [language detection](../../../../packages/code-language-detector/README.md#use).

### Peer dependencies

| Peer                                       | Declared by                                     | Range                                                 | Needed                                      |
| ------------------------------------------ | ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------- |
| `react`, `react-dom`                       | React, Mantine                                  | `^19.0.0`                                             | Always                                      |
| `vue`                                      | Vue                                             | [Depends on the release](#published-release-and-main) | Always                                      |
| `katex`                                    | React, Vue, Mantine, core, engine, rehype-katex | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`      | Always                                      |
| `@ai-markdown/react`                       | Mantine                                         | The same version                                      | Always                                      |
| `@mantine/core`, `@mantine/code-highlight` | Mantine                                         | `^9.0.0`                                              | Always                                      |
| `@ai-markdown/styles`                      | React, Vue                                      | The same version                                      | When you import its CSS                     |
| `mermaid`                                  | React, Vue, Mantine                             | `^12.4.1`                                             | When you import an entry that loads Mermaid |
| `highlight.js`                             | Mantine                                         | `^11.11.2`                                            | When you use Mantine's highlight.js adapter |

## Default and independent entries

The root entry of the React and Vue packages renders tables, images and code fences as plain elements. Import a component and [register it](optional-components.md) to add copy buttons, downloads, previews or diagrams. The paths below use React. Vue has the same paths under `@ai-markdown/vue`.

| What you want                                      | Import from                                              | Mermaid needed         |
| -------------------------------------------------- | -------------------------------------------------------- | ---------------------- |
| Copy and download a table                          | `@ai-markdown/react/components/table`                    | No                     |
| Preview an image                                   | `@ai-markdown/react/components/image`                    | No                     |
| A code block without a built-in diagram engine     | `@ai-markdown/react/components/code/plain`               | No                     |
| A code block with the diagram engine you pass in   | `@ai-markdown/react/components/code/independent`         | Only if you pass it in |
| A diagram outside a code block                     | `@ai-markdown/react/components/diagram`                  | Only if you pass it in |
| A code block with Mermaid diagrams                 | `@ai-markdown/react/components/code`                     | Yes                    |
| All of these components                            | `@ai-markdown/react/components`                          | Yes                    |
| The Mantine renderer                               | `@ai-markdown/react-mantine`                             | Yes                    |
| The Mantine renderer with the engine you pass in   | `@ai-markdown/react-mantine/independent`                 | Only if you pass it in |
| The Mantine code block with the engine you pass in | `@ai-markdown/react-mantine/components/code/independent` | Only if you pass it in |
| Every Mantine component                            | `@ai-markdown/react-mantine/components`                  | Yes                    |

"Yes" refers to the build. Those entries contain a dynamic import of Mermaid, so a bundler has to find the package even if no diagram is ever shown. The component entries do not import CSS. Add the matching file from [`@ai-markdown/styles`](../../../../packages/styles/README.md#css-entries).

<span id="current-release"></span>

## Check your version

This guide targets the `3.13.2` package train. List what your project has installed, then compare it with npm:

```bash
pnpm list "@ai-markdown/*"
pnpm view @ai-markdown/vue dist-tags.latest peerDependencies
```

An install without a version follows npm’s `latest` tag. Pin exact versions and keep your lockfile for reproducible builds.

### Published release and main

These pages describe the `main` branch, which can be ahead of npm. Anything listed under [Unreleased](release-highlights.md#unreleased) is not in a published package yet.

**Vue.** Releases through `3.13.2` accept Vue `^3.5.0`. Newer versions, including the `main` branch, require `^3.5.13`. Use Vue 3.5.13 or later in both cases. On earlier 3.5 patches, unmounting `AIMarkdownSmoothStream` could throw.

**Vue projects still on `3.10.0`** import plugins from `@ai-markdown/vue` and use `typography` and `extraStyles`. Versions from `3.11.0` use the names in these guides. Read the [Vue migration guide](framework-transition.md#vue-adapter-migration) before you upgrade.

<span id="upgrade-packages-together"></span>

## Upgrading

| Versioning       | Packages                                                    | When you upgrade                                                            |
| ---------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| Release train    | styles, engine, core, react, vue, react-mantine             | Move every one that you installed yourself to the same version              |
| Its own versions | rehype-katex, remark-mark-highlight, code-language-detector | Core and engine accept a compatible range. Upgrade your own copy separately |

The release train tells you which versions belong together. It is not an install list. React with the default CSS, for example, has two train packages to upgrade: the adapter and `@ai-markdown/styles`. With Mantine, upgrade `@ai-markdown/react` in the same step.

```bash
pnpm update --latest "@ai-markdown/*"
```

Read the [release history](release-highlights.md) between your two versions first, including for minor releases. Some of them need changes in your code or your peers.

## Runtime requirements

Servers and builds need Node `>=22.12.0`. The CommonJS output loads ESM dependencies through `require(ESM)`, and earlier Node 22 releases can fail with `ERR_REQUIRE_ESM`. To work on this repository, use the versions in [`.nvmrc`](../../../../.nvmrc) and [`package.json`](../../../../package.json).

Browser requirements and hydration limits are in the [React](../reference/react.md#compatibility) and [Vue](../reference/vue.md#requirements-and-dependencies) references.

<span id="choose-your-next-task"></span>

## Next steps

<span id="react-and-vue-api-differences"></span>

**Moving between React and Vue?** See [how the two APIs differ](api-conventions.md#react-and-vue-differences).

<span id="streaming-input-and-document-boundaries"></span>

**Receiving a streamed answer?** Pass the complete text so far on every update. Your application owns decoding, cancellation and retries. Start with [reading SSE events](reading-sse.md), then [Streaming chat](chat.md). [Streaming input](streaming-input.md) explains completion, and [Split answers and shared references](documents-and-references.md) covers one answer split across several renderers.

**Still comparing libraries?** See [what has been verified and measured](verification.md).

<span id="run-the-examples-in-this-repository"></span>

## Run the repository examples

To work on this repository, see [Development commands](development-commands.md).
