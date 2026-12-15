import { createRoot } from 'react-dom/client';
import { createApp, h, ref } from 'vue';
import ReactMarkdown, { AIMarkdownDocuments as ReactDocuments } from '@ai-markdown/react';
import VueMarkdown, { AIMarkdownDocuments as VueDocuments } from '@ai-markdown/vue';
import { createMarkdownImage as reactImage } from '@ai-markdown/react/components/image';
import { createMarkdownImage as vueImage } from '@ai-markdown/vue/components/image';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/image.css';

const initial = ['A', 'B', 'C'];
// B and C deliberately share a URL. The document and selector galleries
// exercise the same move through different scopes.
const image = (id: string) => `![${id}](https://example.com/${id === 'A' ? 'a' : 'bc'}.svg)`;
const groups = { document: {}, selector: { group: '[data-album]' } };
const redraw = {};
for (const [name, options] of Object.entries(groups)) {
  const components = { img: reactImage(options) };
  const root = createRoot(document.querySelector('#react .' + name)!);
  const draw = (ids: string[]) =>
    root.render(
      <ReactDocuments>
        {ids.map((id) => (
          <ReactMarkdown key={id} documentId={name} content={image(id)} customComponents={components} />
        ))}
      </ReactDocuments>
    );
  draw(initial);
  const ids = ref(initial);
  const customComponents = { img: vueImage(options) };
  createApp({
    render: () =>
      h(VueDocuments, null, {
        default: () =>
          ids.value.map((id) => h(VueMarkdown, { key: id, documentId: name, content: image(id), customComponents })),
      }),
  }).mount('#vue .' + name);
  Object.assign(redraw, { ['react-' + name]: draw, ['vue-' + name]: (next: string[]) => (ids.value = next) });
}
Object.assign(window, { redraw });
