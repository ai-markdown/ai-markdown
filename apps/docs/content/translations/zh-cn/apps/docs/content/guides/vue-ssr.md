# Vue 服务端渲染（SSR）与生命周期

Vue 适配器支持基于 Vue `^3.5.13` 的服务端渲染（SSR）与客户端水合（Hydration）。在服务端渲染与首次客户端渲染中，必须使用相同的初始内容与应用程序组件结构。Vue 的 `useId()` 提供了应用局部唯一的 ID，能够在跨服务端与客户端边界时保持一致匹配。

<span id="what-the-server-renders"></span>

## 服务端渲染机制

服务端采用全量解析模式并渲染出真实的 Vue VNode 树。它不会通过 `v-html` 或 `innerHTML` 注入 Markdown 解析结果。平滑流式组件在服务端会完整渲染其初始内容；组件仅在客户端挂载完成后，才开始对后续追加的新增内容进行动画播放。

服务端渲染选定的排版容器及其主题属性。水合时使用相同的 `fontSize`、`variant` 和 `colorScheme`。在服务端和客户端，后代组件均可在 setup 中读取主题。

在 SSR 渲染以及首帧水合渲染期间，文档贡献（document contributions）既不会被注册，也不会被发布。每个 chunk 在初始阶段仅包含局部的引用和脚注。跨 chunk 的引用解析仅在挂载阶段完成贡献提交（commit）后才会开始。当仅在服务端运行且需要完整解析文档内所有全局定义时，请使用单一渲染器传入完整源内容进行解析。

<span id="own-state-at-the-right-lifetime"></span>

## 在正确的生命周期内管理状态

在 setup 期间调用平滑流式的组合式函数（composables）时，应传入包裹实时状态的 getter 函数。适配器在组件挂载时创建浏览器控制器与监听器（watchers），并在组件卸载时释放它们。显式传入光标组件时，其观察器和动画帧在客户端挂载后创建，并在卸载时释放。

对于同一部分的内容请使用稳定的组件 key，而对于新的协调序列则使用新的标识。文档切换时会主动释放先前的注册状态。请将应用持有的可变文档状态限制在单次请求或持有该状态的组件内部，不要在 SSR 请求之间全局共享。

如果围绕 core 构建底层封装，请将语法树（trees）、注册表（registries）与协调器（coordinators）存放在 Vue 的浅层引用（shallow refs）中。深层响应式代理（deep reactive proxies）会改变对象引用，影响共享层对引用稳定性的判断。详细机制请参阅 [core 与 engine 契约](api/core-engine-contracts.md)。

<span id="supported-integration-evidence"></span>

## 验证范围与支持依据

代码库测试套件覆盖了在 Chromium、Firefox 与 WebKit 上的独立水合、文档引用与文档切换、自定义渲染、平滑等待/排空以及光标行为。有界的所有权与强制垃圾回收（forced-GC）检查属于 Chromium 专属测试。构建打包后的独立使用测试在工作区外部对 ESM/CJS、类型声明、CSS 和服务端渲染进行了端到端验证。

Vue 支持 `<KeepAlive>` 和 `<Suspense>`。分块被缓存时会暂时退出文档，不占用脚注编号、不渲染汇总脚注区，并让出平滑流式输出的轮次。重新激活后，分块回到页面上的对应位置。已经轮到的分块从上次显示的位置继续，仍在排队的分块则继续等待。`<Suspense>` 中的异步分块在分支就绪后按页面位置加入文档。

Nuxt 专用打包仍需单独验证。测试命令与范围见 [Vue 验证参考](../reference/vue.md#verification-and-scope)。
