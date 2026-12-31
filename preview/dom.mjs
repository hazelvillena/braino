// A very small renderer: describe the interface with h(), and mount() changes only what differs.
// It keeps elements in place between draws, so focus, typing, scrolling and transitions survive.
const SVG = 'http://www.w3.org/2000/svg';

/** Describe an element. Falsy children keep their place, so what follows them keeps its element. */
export const h = (tag, props, ...children) => ({ tag, props: props || {}, children });

function flatten(children, path, out) {
  children.forEach((child, index) => {
    if (child === null || child === undefined || child === false || child === true || child === '') return;
    if (Array.isArray(child)) flatten(child, `${path}${index}.`, out);
    else if (typeof child === 'object') out.push([path + (child.props.key ?? index), child]);
    else out.push([path + index, String(child)]);
  });
  return out;
}

const respond = (event) => event.currentTarget.handlers[event.type]?.(event);
function setProp(node, name, value, before) {
  if (name === 'key') return;
  if (name === 'value') {
    if (node.value !== value) node.value = value;
  } else if (value === before) {
    return;
  } else if (name === 'html') {
    node.innerHTML = value;
  } else if (name.startsWith('on')) {
    const type = name.slice(2);
    node.handlers ||= {};
    if (!(type in node.handlers)) node.addEventListener(type, respond);
    node.handlers[type] = value;
  } else if (name === 'style') {
    for (const key of Object.keys(before || {})) if (!(key in (value || {}))) node.style.removeProperty(key);
    for (const [key, part] of Object.entries(value || {})) {
      if (part === null || part === undefined) node.style.removeProperty(key);
      else if (before?.[key] !== part) node.style.setProperty(key, part);
    }
  } else if (value === null || value === undefined || (value === false && !/^(aria|data)-/.test(name))) {
    node.removeAttribute(name);
  } else {
    node.setAttribute(name, value === true && !/^(aria|data)-/.test(name) ? '' : value);
  }
}

function create(description, inSvg) {
  if (typeof description === 'string') return document.createTextNode(description);
  const { tag } = description;
  const node = inSvg || tag === 'svg' ? document.createElementNS(SVG, tag) : document.createElement(tag);
  node.shown = {};
  return node;
}

function update(node, description) {
  if (typeof description === 'string') {
    if (node.nodeValue !== description) node.nodeValue = description;
    return;
  }
  const { props, children } = description,
    before = node.shown;
  for (const name of Object.keys(before)) if (!(name in props)) setProp(node, name, undefined, before[name]);
  // Children first: a value can depend on them.
  if (!('html' in props)) mount(node, children);
  for (const [name, value] of Object.entries(props)) setProp(node, name, value, before[name]);
  node.shown = props;
}

export function mount(host, children) {
  const wanted = flatten(children, '', []);
  const old = new Map([...host.childNodes].map((node) => [node.slot, node]));
  const next = wanted.map(([slot, description]) => {
    let node = old.get(slot);
    const same =
      node &&
      (typeof description === 'string'
        ? node.nodeType === 3
        : node.nodeType === 1 && node.localName === description.tag);
    if (same) old.delete(slot);
    else node = create(description, host.namespaceURI === SVG);
    node.slot = slot;
    return [node, description];
  });
  for (const node of old.values()) node.remove();
  let cursor = host.firstChild;
  for (const [node, description] of next) {
    if (node === cursor) cursor = cursor.nextSibling;
    else host.insertBefore(node, cursor);
    update(node, description);
  }
}
