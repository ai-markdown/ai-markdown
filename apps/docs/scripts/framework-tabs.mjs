import { visit, SKIP } from 'unist-util-visit';

// Markdown sources stay readable on GitHub: the comments are invisible there and
// each bold framework name simply introduces its code.
//
//   <!-- framework-tabs -->
//   **React**  …blocks…
//   **Vue**    …blocks…
//   <!-- /framework-tabs -->
const START = 'framework-tabs';
const END = '/framework-tabs';
export const FRAMEWORKS = ['React', 'Vue', 'React + Mantine'];

const marker = (node) => (node?.type === 'comment' ? node.value.trim() : undefined);

function label(node) {
  if (node.type !== 'element' || node.tagName !== 'p' || node.children.length !== 1) return;
  const [strong] = node.children;
  if (strong.type !== 'element' || strong.tagName !== 'strong' || strong.children.length !== 1) return;
  return strong.children[0].type === 'text' ? strong.children[0].value : undefined;
}

function element(tagName, properties, children) {
  return { type: 'element', tagName, properties, children };
}

export function frameworkTabs() {
  return (tree, file) => {
    const fail = (message) => {
      throw new Error(`${file.path ?? 'Markdown'}: ${message}`);
    };
    visit(tree, 'comment', (node, index, parent) => {
      if (marker(node) === END) fail('framework tabs end without a start');
      if (marker(node) !== START) return;
      const end = parent.children.findIndex((child, i) => i > index && [START, END].includes(marker(child)));
      if (end < 0 || marker(parent.children[end]) !== END) fail('framework tabs are not closed');
      const panels = [];
      for (const child of parent.children.slice(index + 1, end)) {
        const name = label(child);
        if (name !== undefined) {
          if (!FRAMEWORKS.includes(name)) fail(`unknown framework "${name}"`);
          if (panels.some((panel) => panel.properties.dataFramework === name)) fail(`"${name}" appears twice`);
          child.properties.className = ['framework-label'];
          panels.push(element('div', { dataFramework: name }, [child]));
        } else if (panels.length) panels.at(-1).children.push(child);
        else if (child.type !== 'text' || child.value.trim()) fail('framework tabs must start with a framework name');
      }
      if (panels.length < 2) fail('framework tabs need at least two frameworks');
      // A heading would appear in the table of contents while its panel is closed.
      visit({ type: 'root', children: panels }, 'element', ({ tagName }) => {
        if (/^h[1-6]$/.test(tagName)) fail('framework tabs cannot contain headings');
      });
      // The last child tells the inline script that every panel has been parsed.
      const tabs = element('framework-tabs', {}, [...panels, element('framework-tabs-ready', {}, [])]);
      parent.children.splice(index, end - index + 1, tabs);
      return [SKIP, index + 1];
    });
  };
}
