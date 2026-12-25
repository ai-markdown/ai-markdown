import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { frameworkTabs } from './framework-tabs.mjs';

const renderer = await createMarkdownProcessor({ syntaxHighlight: false, rehypePlugins: [rehypeRaw, frameworkTabs] });
const render = async (source) => (await renderer.render(source)).code;
const wrap = (body) => `Before\n\n<!-- framework-tabs -->\n\n${body}\n\n<!-- /framework-tabs -->\n\nAfter`;

test('framework tabs keep every panel and its label in the HTML', async () => {
  const html = await render(wrap('**React**\n\n```tsx\nreact()\n```\n\n**Vue**\n\nNote\n\n```vue\nvue()\n```'));
  assert.equal(html.match(/<framework-tabs>/g).length, 1);
  assert.match(html, /<div data-framework="React"><p class="framework-label"><strong>React<\/strong><\/p>/);
  assert.match(html, /<div data-framework="Vue">[\s\S]*Note[\s\S]*vue\(\)[\s\S]*<framework-tabs-ready>/);
  assert.doesNotMatch(html, /hidden|<!--/);
  assert.ok(
    html.indexOf('Before') < html.indexOf('<framework-tabs>') &&
      html.indexOf('After') > html.indexOf('</framework-tabs>')
  );
});

test('invalid framework tabs stop the build', async () => {
  const pair = '**React**\n\na\n\n**Vue**\n\nb';
  for (const [source, message] of [
    ['<!-- framework-tabs -->\n\n' + pair, /not closed/],
    ['<!-- /framework-tabs -->', /without a start/],
    [wrap('**React**\n\na'), /at least two/],
    [wrap(pair + '\n\n**Vue**\n\nc'), /twice/],
    [wrap('**Svelte**\n\na\n\n' + pair), /unknown framework/],
    [wrap('text\n\n' + pair), /must start with/],
    [wrap(pair + '\n\n### Title'), /cannot contain headings/],
  ])
    await assert.rejects(render(source), message);
});
