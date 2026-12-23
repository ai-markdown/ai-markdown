// @vitest-environment jsdom
/** Children drawn once can mount again: a component hides and shows its slot,
 * or changes the element around it. After hydration Vue takes a VNode that was
 * mounted before for server markup and leaves its content out of the page. */
import { expect, test } from 'vitest';
import { createSSRApp, defineComponent, h, nextTick, ref, type VNodeChild } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownCustomComponents, type MarkdownElementContext } from './index';

const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve));
};
async function hydrate(render: () => VNodeChild) {
  const host = document.body.appendChild(document.createElement('main'));
  host.innerHTML = await renderToString(createSSRApp({ render }));
  const app = createSSRApp({ render });
  app.mount(host);
  await settle();
  return {
    host,
    stop() {
      app.unmount();
      host.remove();
    },
  };
}
const tag = ref<string | null>('div');
/** Draws its content in the current tag, or not at all. */
const Box = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      tag.value ? h(tag.value, slots.default?.()) : null,
});
const strong = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      h('b', slots.default?.()),
});
const em = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      h('i', slots.default?.()),
});
const content = 'See **bold *text***, ~~struck *text*~~, [**link**][k] and[^n].\n\n[^n]: note\n\n[k]: /k';

async function check(render: () => VNodeChild) {
  tag.value = 'div';
  const { host, stop } = await hydrate(render);
  try {
    const text = host.textContent;
    const inner = () => ['b', 'i', 'a', 'sup'].map((name) => host.querySelectorAll(name).length);
    const before = inner();
    expect(Math.min(...before)).toBeGreaterThan(0);
    for (const next of ['section', null, 'div', null, 'div']) {
      tag.value = next;
      await settle();
      if (!next) continue;
      expect(inner()).toEqual(before);
      expect(host.textContent).toBe(text);
    }
  } finally {
    stop();
  }
}
const chunk = (customComponents: AIMarkdownCustomComponents, props = {}, slots = {}) =>
  h(AIMarkdown, { documentId: 'd', content, customComponents, ...props }, slots);

test('a mapped component can draw its content again', () => check(() => chunk({ p: Box, strong, em })));

test('a mapped component in a document can draw its content again', () =>
  check(() => h(AIMarkdownDocuments, null, () => chunk({ p: Box, strong, em }))));

test('a typography component can draw the message again', () =>
  check(() => chunk({ strong, em }, { Typography: Box })));

test('a slot around a document reference can change its element', async () => {
  const wrap = ref('span');
  const a = ({ children, properties }: MarkdownElementContext) => [h(wrap.value, properties, children)];
  const { host, stop } = await hydrate(() =>
    h(AIMarkdownDocuments, null, () => chunk({ strong, em }, { content: '[**link**][k]\n\n[k]: /k' }, { a }))
  );
  try {
    expect(host.querySelector('span b')?.textContent).toBe('link');
    wrap.value = 'div';
    await nextTick();
    expect(host.querySelector('div[href] b')?.textContent).toBe('link');
  } finally {
    stop();
  }
});
