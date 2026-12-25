# Find a guide by task

Pick the situation closest to yours. If you haven't rendered anything yet, start with [React](react-quick-start.md), [Vue](vue-quick-start.md) or [React + Mantine](react-mantine-quick-start.md).

- [I already have the text](#i-already-have-the-text)
- [I am receiving a message](#i-am-receiving-a-message)
- [I want to change how something looks](#i-want-to-change-how-something-looks)
- [I am getting ready to deploy](#i-am-getting-ready-to-deploy)
- [Something looks wrong](#find-a-symptom)
- [I know the package or API name](#find-a-package)
- [I am upgrading](#upgrade)
- [I am building an integration or contributing](#build-an-integration)

<span id="choose-your-adapter"></span>

## I already have the text

| Task                                                     | Guide                                                                                               |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Show one complete answer                                 | [React](react-quick-start.md) · [Vue](vue-quick-start.md) · [Mantine](react-mantine-quick-start.md) |
| Check whether a Markdown feature works                   | [Markdown features](markdown-features.md)                                                           |
| Let readers copy a table or download CSV                 | [Table export](rich-components.md#table-export)                                                     |
| Highlight code, preview images or draw diagrams          | [React and Vue components](rich-components.md) · [Mantine code blocks](mantine-code-blocks.md)      |
| Set spacing for Chinese, Japanese, Korean and mixed text | [CJK typography](cjk-typography.md)                                                                 |
| Clean up or convert the text before it is parsed         | [Content preprocessors](content-preprocessors.md)                                                   |
| Try a sample before writing code                         | [Interactive examples](../examples.md)                                                              |

<span id="by-scenario-start-here"></span>
<span id="streaming"></span>

## I am receiving a message

| Task                                      | React                                                                                                          | Vue                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Build a chat message over SSE             | [React chat](streaming-chat-example.md) · [with Mantine](streaming-chat-example.md#render-with-mantine)        | [Vue chat](vue-streaming.md#stream-a-chat-response-over-sse)         |
| Smooth out text that arrives in bursts    | [React smooth streaming](smooth-streaming.md) · [with Mantine](../reference/react-mantine.md#smooth-streaming) | [Vue smooth component](vue-streaming.md#smooth-the-visible-output)   |
| Show a cursor at the end of the text      | [Streaming cursor](streaming-cursor.md)                                                                        | [Customize the cursor in Vue](vue-streaming.md#customize-the-cursor) |
| Share footnotes and links across sections | [React documents](cross-chunk-coordination.md)                                                                 | [Vue documents](vue-documents.md)                                    |

These guides apply to every framework:

- [Read SSE events](reading-sse.md) when you have the bytes of a network response.
- [Tell deltas from snapshots](streaming-input.md#tell-deltas-from-snapshots) when your SDK gives you text.
- [Finish, cancel and start again](streaming-input.md#finish-cancel-and-start-again) when you handle a stop or retry button.
- [Decide whether to split an answer](documents-and-references.md) when a tool card sits in the middle of it.

<span id="content-and-styling"></span>

## I want to change how something looks

| Task                                               | Guide                                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find out which setting controls it                 | [Configure rendering](configuration.md)                                                                                                                             |
| Replace a link, heading or other element           | [React components](custom-components.md) · [Vue components and slots](vue-customization.md) · [Mantine components](../reference/react-mantine.md#custom-components) |
| Change spacing, colors or fonts                    | [CSS variables](design-tokens.md)                                                                                                                                   |
| Use your own typography wrapper                    | [Custom typography](custom-typography.md)                                                                                                                           |
| Choose which stylesheets to import                 | [Styles](../../../../packages/styles/README.md)                                                                                                                     |
| Give your custom components data about the message | [React metadata](metadata-context.md) · [Vue components and slots](../reference/vue.md#custom-vue-components-and-slots)                                             |
| Translate names read by screen readers             | [Accessible names](documents-and-references.md#accessible-names)                                                                                                    |

<span id="integrations-and-performance"></span>

## I am getting ready to deploy

| Task                                                | Guide                                                           |
| --------------------------------------------------- | --------------------------------------------------------------- |
| Render on the server and hydrate                    | [React SSR](react-ssr.md) · [Vue SSR and lifecycle](vue-ssr.md) |
| Decide which links, images and HTML to allow        | [URL and HTML policies](url-sanitization.md)                    |
| Find what makes updates expensive                   | [Rendering and performance](rendering-and-performance.md)       |
| Avoid repeated work in React while text arrives     | [React incremental rendering](streaming-and-performance.md)     |
| See what has been tested and under which conditions | [Validation and measurements](verification.md)                  |

<span id="troubleshooting-and-upgrades"></span>
<span id="find-a-symptom"></span>

## Something looks wrong

| What you see                                             | Check                                                                                                                                                                  |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The page has no typography, or a formula looks scrambled | [Missing stylesheets](troubleshooting.md#markdown-or-math-has-no-styling)                                                                                              |
| A table appears, but has no download button              | [Register the table component](rich-components.md#table-export)                                                                                                        |
| The same words appear twice                              | [A snapshot added as if it were a delta](streaming-input.md#tell-deltas-from-snapshots)                                                                                |
| Text keeps appearing after you stop or the response ends | [Smooth display is still catching up](troubleshooting.md#text-is-still-appearing-after-the-response-finished)                                                          |
| A Vue smooth message stops updating                      | [Pass a live getter](troubleshooting.md#a-vue-smooth-wrapper-stops-reacting)                                                                                           |
| The cursor is missing                                    | [When the cursor hides](troubleshooting.md#the-streaming-cursor-is-hidden)                                                                                             |
| A footnote is missing, or a reference stays as text      | [References across sections](troubleshooting.md#a-reference-stays-literal-or-a-footnote-is-missing)                                                                    |
| A link or image address disappears                       | [URL filtering](troubleshooting.md#a-link-or-image-url-disappears)                                                                                                     |
| Server HTML and the first client render differ           | [Hydration](troubleshooting.md#server-html-and-hydration-differ)                                                                                                       |
| Long answers become slow                                 | [Find the slow stage](troubleshooting.md#long-streamed-documents-slow-down)                                                                                            |
| A Vue plugin import fails after an upgrade               | [New plugin import path](framework-transition.md#vue-adapter-migration)                                                                                                |
| The build cannot find `mermaid`                          | [React and Vue imports without Mermaid](rich-components.md#imports-without-mermaid) · [Mantine without diagrams](react-mantine-quick-start.md#set-up-without-diagrams) |

For anything else, see [Troubleshooting](troubleshooting.md).

<span id="find-a-package"></span>
<span id="api-reference"></span>

## I know the package or API name

| Package                               | Use it to                                                 | Reference                                                                       |
| ------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@ai-markdown/react`                  | Show Markdown in React                                    | [React](../reference/react.md)                                                  |
| `@ai-markdown/vue`                    | Show Markdown in Vue                                      | [Vue](../reference/vue.md)                                                      |
| `@ai-markdown/react-mantine`          | Use Mantine typography and code blocks in React           | [Mantine](../reference/react-mantine.md)                                        |
| `@ai-markdown/styles`                 | Add the default typography or component styles            | [Styles](../../../../packages/styles/README.md)                                 |
| `@ai-markdown/core`                   | Manage rendering sessions in your own adapter             | [Core](../../../../packages/core/README.md)                                     |
| `@ai-markdown/engine`                 | Parse Markdown and process its syntax tree                | [Engine](../../../../packages/engine/README.md)                                 |
| `@ai-markdown/rehype-katex`           | Render math in your own unified pipeline                  | [KaTeX plugin](../../../../packages/rehype-katex/README.md)                     |
| `@ai-markdown/remark-mark-highlight`  | Support `==mark==` in your own unified pipeline           | [Highlight plugin](../../../../packages/remark-mark-highlight/README.md)        |
| `@ai-markdown/code-language-detector` | Guess a code snippet's language or convert language names | [Code language detector](../../../../packages/code-language-detector/README.md) |

The last three packages work without React, Vue or the rest of AI Markdown. To check versions and see which packages to install, use [Installation](getting-started.md).

For a particular part of the API:

- **Props and defaults:** [React](api/react-props.md) · [Vue](../reference/vue.md#component-props) · [Mantine](../reference/react-mantine.md#props-api-reference)
- **State and context:** [React Hooks](api/react-hooks.md) · [Vue composables](../reference/vue.md#composable-reference)
- **Types:** [React generics](typescript-generics.md) · [Vue slots and context](../reference/vue.md#slots-and-context-types)
- **What can change between versions:** [API conventions and stability](api-conventions.md)

## Upgrade

| Task                                                                  | Guide                                           |
| --------------------------------------------------------------------- | ----------------------------------------------- |
| See what changed in a version                                         | [Release history](release-highlights.md)        |
| Move from `@ai-react-markdown`, or update Vue imports and theme props | [Package migration](framework-transition.md)    |
| Upgrade from 1.x to 2.0                                               | [Migrating from 1.x to 2.0](migrating-to-v2.md) |

The 1.x guide covers that upgrade only. Continue with the package migration to reach a current version.

## Build an integration

| Task                                           | Guide                                                     |
| ---------------------------------------------- | --------------------------------------------------------- |
| Support another framework                      | [Build a framework adapter](building-an-adapter.md)       |
| Package AI Markdown with a React design system | [Build a React integration](extending-via-subpackage.md)  |
| Check what Core and Engine guarantee           | [Core and Engine contracts](api/core-engine-contracts.md) |

<span id="full-topic-index"></span>

## Contributing

| Task                                      | Guide                                           |
| ----------------------------------------- | ----------------------------------------------- |
| Run checks, tests and builds              | [Development commands](development-commands.md) |
| Find the package that owns a file         | [Architecture](architecture.md)                 |
| Edit or deploy this site                  | [Documentation site](documentation-site.md)     |
| Add or change an interactive example      | [Storybook](storybook.md)                       |
| Measure a code change                     | [Benchmarking](benchmarking.md)                 |
| Test Core and sequences of state changes  | [Core testing](core-testing.md)                 |
| Decide whether a change needs a soak test | [Soak coverage](soak-coverage.md)               |
| Prepare a release                         | [Releasing](releasing.md)                       |

<span id="release-maintenance"></span>

Release maintainers can also [verify published packages](releasing.md#repeatable-published-artifact-verification). The [3.0 release record](releasing-3.0.md) and [July 2026 benchmark](benchmark.md) are kept as history and don't describe the current version.

<span id="moved-sections"></span>

### Sections that moved

<span id="a-note-on-stability"></span>
<span id="conventions-used-in-this-guide"></span>
<span id="reporting-issues-with-these-docs"></span>
<span id="reading-the-implementation-alongside-the-guides"></span>

These sections used to be on this page:

- [Stability policy](api-conventions.md#stability-policy) and [shared packages](api-conventions.md#shared-packages)
- [Conventions used in the guides](api-conventions.md#conventions-used-in-the-guides)
- [Reporting issues with these docs](api-conventions.md#reporting-issues-with-these-docs)
- [Reading the implementation alongside the guides](api-conventions.md#reading-the-implementation-alongside-the-guides)
