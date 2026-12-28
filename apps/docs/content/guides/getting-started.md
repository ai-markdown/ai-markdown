# Packages

AI Markdown is published as nine packages. Most applications need one framework package, its peer dependencies and the stylesheets shown in the [Quick start](quick-start.md).

For syntax trees, HTML, CSV or a custom renderer, see [Engine and Core without a framework](engine-and-core.md).

<span id="choose-a-package"></span>
<span id="find-a-package"></span>

## Package list

| Package                                                                                        | Use it to                                                             | Version          |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------- |
| [`@ai-markdown/react`](../reference/react.md)                                                  | Render Markdown in React                                              | Release train    |
| [`@ai-markdown/vue`](../reference/vue.md)                                                      | Render Markdown in Vue                                                | Release train    |
| [`@ai-markdown/react-mantine`](../reference/react-mantine.md)                                  | Add Mantine typography, code blocks and diagrams to the React package | Release train    |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | Load the default typography and the styles of the optional components | Release train    |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | Manage parsing sessions, plan blocks or reuse component helpers       | Release train    |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Process Markdown and syntax trees without a framework                 | Release train    |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | Render math in a unified pipeline                                     | Its own versions |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | Add `==mark==` to a unified pipeline                                  | Its own versions |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | Detect the language of unlabelled code                                | Its own versions |

- **Dependencies** - React and Vue install `core` and `engine` at the same version. Add them yourself only when your code imports them.
- **Former packages** - `@ai-markdown/react` replaces `@ai-react-markdown/core`. See [Migration](framework-transition.md).

<span id="start-with-your-framework"></span>

## Features by framework

| Feature                                                                       | React                                   | Vue                                     | React + Mantine                              |
| ----------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------- | -------------------------------------------- |
| GFM, math, emoji, sanitized HTML                                              | Built in                                | Built in                                | Built in                                     |
| [Streaming cursor](streaming-cursor.md), [smooth output](smooth-streaming.md) | Built in                                | Built in                                | From `@ai-markdown/react`                    |
| [Split rendering](documents-and-references.md)                                | Built in                                | Built in                                | From `@ai-markdown/react`                    |
| Default typography                                                            | Stylesheet from `@ai-markdown/styles`   | Stylesheet from `@ai-markdown/styles`   | Its own stylesheet                           |
| [Copy code](code-blocks.md)                                                   | Optional component                      | Optional component                      | Built in                                     |
| [Code highlighting](code-blocks.md#highlighters)                              | Optional component and your highlighter | Optional component and your highlighter | Built in, with a Mantine highlighter adapter |
| [Diagrams](diagrams.md)                                                       | Optional component                      | Optional component                      | Built in                                     |
| [Copy and download tables](tables.md)                                         | Optional component                      | Optional component                      | Optional component                           |
| [Image preview](images.md)                                                    | Optional component                      | Optional component                      | Optional component                           |
| [Custom components](custom-components.md)                                     | Components                              | Components or slots                     | Components                                   |

Optional components are part of the package. Import and [register](optional-components.md) the ones you need.

<span id="install-only-what-you-use"></span>

## Installation

Start in an existing React or Vue app. If you already use AI Markdown or Mantine, add only the missing packages and [match the installed versions](#versions).

<!-- framework-tabs -->

**React**

<span id="react-19"></span>

Requires React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

`@ai-markdown/styles` is optional. Leave it out to supply all CSS yourself.

**Vue**

<span id="vue-35"></span>

Requires Vue 3.5.13 or a later 3.x release.

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles katex
```

`@ai-markdown/styles` is optional. Leave it out to supply all CSS yourself.

**React + Mantine**

<span id="react-with-mantine-9"></span>

Use Mantine 9 with compatible versions of React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  @mantine/core @mantine/hooks @mantine/code-highlight \
  highlight.js katex mermaid@^12.4.1
```

- Leave out `highlight.js` when Mantine uses another highlighter.
- Leave out `mermaid` with an [independent entry](#default-and-independent-entries).
- Add `@ai-markdown/styles` for [tables](tables.md), [images](images.md) or the toolbar for [custom language previews](code-blocks.md?framework=mantine#custom-rendering-for-a-language).

<!-- /framework-tabs -->

All three integrations require KaTeX even without math in the content.

<span id="standalone-plugins"></span>
<span id="a-unified-pipeline"></span>

### Standalone packages

These two plugins work in a unified pipeline without React or Vue:

```bash
pnpm add @ai-markdown/rehype-katex katex
pnpm add @ai-markdown/remark-mark-highlight
```

The [code block components](code-blocks.md) already detect the language of unlabelled code. For your own renderer, install the detector and call [`detectLanguage(code)`](../../../../packages/code-language-detector/README.md#usage) directly.

```bash
pnpm add @ai-markdown/code-language-detector
```

### Peer dependencies

| Peer                                       | Declared by                                     | Range                                            | Needed                                                                         |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `react`, `react-dom`                       | React, Mantine                                  | `^19.0.0`                                        | Always                                                                         |
| `vue`                                      | Vue                                             | `^3.5.13`                                        | Always                                                                         |
| `katex`                                    | React, Vue, Mantine, core, engine, rehype-katex | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0` | Always                                                                         |
| `@ai-markdown/react`                       | Mantine                                         | Same version                                     | Always                                                                         |
| `@mantine/core`, `@mantine/code-highlight` | Mantine                                         | `^9.0.0`                                         | Always                                                                         |
| `@ai-markdown/styles`                      | React, Vue                                      | Same version                                     | For default typography and optional components. Mantine has its own stylesheet |
| `mermaid`                                  | React, Vue, Mantine                             | `^12.4.1`                                        | With an entry that loads Mermaid                                               |
| `highlight.js`                             | Mantine                                         | `^11.11.2`                                       | With Mantine's highlight.js adapter                                            |

<span id="default-and-independent-entries"></span>

## Optional component entries

| Import path                                              | Contents                                        | Needs Mermaid     |
| -------------------------------------------------------- | ----------------------------------------------- | ----------------- |
| `@ai-markdown/react/components/table`                    | Table with copy and download                    | No                |
| `@ai-markdown/react/components/image`                    | Image with preview                              | No                |
| `@ai-markdown/react/components/code/plain`               | Code block without diagrams                     | No                |
| `@ai-markdown/react/components/code/independent`         | Code block with your own diagram engine         | Only if passed in |
| `@ai-markdown/react/components/diagram`                  | Parts for a custom diagram view                 | Only if passed in |
| `@ai-markdown/react/components/code`                     | Code block with Mermaid diagrams                | Yes               |
| `@ai-markdown/react/components`                          | Code block, image and table                     | Yes               |
| `@ai-markdown/react-mantine`                             | Mantine renderer                                | Yes               |
| `@ai-markdown/react-mantine/components`                  | Mantine components                              | Yes               |
| `@ai-markdown/react-mantine/independent`                 | Mantine renderer with your own diagram engine   | Only if passed in |
| `@ai-markdown/react-mantine/components/code/independent` | Mantine code block with your own diagram engine | Only if passed in |

- Vue has the same paths under `@ai-markdown/vue`.
- "Yes" means that `mermaid` must be installed. Without it, Vite still builds the application, but a diagram shows "Diagram engine could not load." Other bundlers may fail the build.
- These entries do not load CSS. For React and Vue, import the [stylesheets](../../../../packages/styles/README.md#css-entries) you need from `@ai-markdown/styles`.
- [Mantine](../../../../packages/styles/README.md#mantine-css) uses `@ai-markdown/react-mantine/styles.css`. Add the matching stylesheet from `@ai-markdown/styles` for tables, images or custom language previews.

<span id="current-release"></span>
<span id="check-your-version"></span>

## Versions

This guide targets the `3.13.4` package train. See [Unreleased](release-highlights.md#unreleased) for any changes merged after that version.

- **AI Markdown** - Under `@ai-markdown`, the packages `react`, `vue`, `react-mantine`, `styles`, `core` and `engine` share one version. When adding one, match the installed version exactly.
- **Independent packages** - `rehype-katex`, `remark-mark-highlight` and `code-language-detector` each have their own versions.
- **Mantine** - Match `@mantine/hooks`, `@mantine/code-highlight` and other `@mantine/*` packages to your installed `@mantine/core` version.

Compare your installed versions with npm. For example, the second command shows the latest Vue adapter and its peer requirements.

```bash
pnpm list "@ai-markdown/*" "@mantine/*"
pnpm view @ai-markdown/vue dist-tags.latest peerDependencies
```

For reproducible builds, pin exact versions and keep the lockfile. If an install reports a peer dependency conflict, see [Package version conflicts](troubleshooting.md#package-version-conflicts).

<span id="published-release-and-main"></span>

### Notes for Vue

- **Vue version** - releases up to `3.13.2` also accept Vue `^3.5.0`, but unmounting `AIMarkdownSmoothStream` can throw before Vue 3.5.13. Use 3.5.13 or later.
- **Package version `3.10.0`** - plugin imports and theme props differ. See [Migration](framework-transition.md#vue-adapter-migration).

<span id="upgrade-packages-together"></span>

### Upgrading

Read the [release notes](release-highlights.md) first. Even minor upgrades can require changes. Upgrade the AI Markdown packages that share a version together. The command below also updates any independent packages you use.

```bash
pnpm update --latest "@ai-markdown/*"
```

## Runtime requirements

- **Server and build** - Node `>=22.12.0`. CommonJS files load ESM dependencies, so earlier versions can fail with `ERR_REQUIRE_ESM`.
- **Browser** - see [React](../reference/react.md#compatibility) and [Vue](../reference/vue.md#compatibility).

<span id="choose-your-next-task"></span>
<span id="react-and-vue-api-differences"></span>
<span id="streaming-input-and-document-boundaries"></span>
<span id="run-the-examples-in-this-repository"></span>

## Related pages

- [Streaming chat](chat.md) and [streaming input](streaming-input.md)
- [Differences between React and Vue](api-conventions.md#react-and-vue-differences)
- [Validation and measurements](verification.md)
- [Development commands](development-commands.md) for this repository
