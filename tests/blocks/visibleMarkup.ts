/** The declarations that apply, in one order: an update appends what a fresh
 * element starts with. The style object splits shorthands and lets the last win. */
const styleOf = (element: Element, value: string) => {
  const style = element.ownerDocument.createElement('i').style;
  style.cssText = value;
  return Array.from(style, (name) =>
    `${name}: ${style.getPropertyValue(name)} ${style.getPropertyPriority(name)}`.trimEnd()
  )
    .sort()
    .join('; ');
};

const printer = (styles: boolean) =>
  function print(node: Node): string {
    if (node.nodeType === 3) return (node.textContent ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    if (node.nodeType !== 1) return '';
    const element = node as Element;
    const attributes = Array.from(element.attributes)
      .map(({ name, value }) => [name, name === 'style' ? (styles ? styleOf(element, value) : '') : value])
      .filter(([name, value]) => name !== 'style' || value)
      .map(([name, value]) => ` ${name}=${JSON.stringify(value)}`)
      .sort()
      .join('');
    const tag = element.tagName.toLowerCase();
    // What a checkbox shows is a property; the attribute only sets it at first.
    const checked = tag === 'input' && (element as HTMLInputElement).checked ? ' (checked)' : '';
    return `<${tag}${attributes}${checked}>${Array.from(element.childNodes, print).join('')}</${tag}>`;
  };

/** What the reader gets, without the differences between DOM writers: comment
 * anchors, attribute order and inline styles. */
export const visibleMarkup = printer(false);
/** The same with inline styles, to compare two pages of one DOM writer. */
export const styledMarkup = printer(true);
