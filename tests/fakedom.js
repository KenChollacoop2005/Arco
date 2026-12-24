// Small stand-in DOM for rendering UI modules in Node
class FakeClassList {
  constructor(element) {
    this.element = element;
  }
  get list() {
    return this.element.className.split(/\s+/).filter(Boolean);
  }
  add(...names) {
    // Like the browser: a class token never holds a space
    if (names.some((name) => /\s/.test(name))) throw new Error(`InvalidCharacterError: ${names.join(',')}`);
    this.element.className = [...new Set([...this.list, ...names])].join(' ');
  }
  remove(...names) {
    this.element.className = this.list.filter((name) => !names.includes(name)).join(' ');
  }
  toggle(name, force) {
    const on = force === undefined ? !this.contains(name) : !!force;
    if (on) this.add(name);
    else this.remove(name);
    return on;
  }
  contains(name) {
    return this.list.includes(name);
  }
}

export class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.ownText = '';
    this.dataset = {};
    this.style = { setProperty: (name, value) => { this.style[name] = value; } };
    this.classList = new FakeClassList(this);
  }
  get id() {
    return this.attributes.id || '';
  }
  set id(value) {
    this.attributes.id = value;
  }
  get textContent() {
    return this.ownText + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    this.children = [];
    this.ownText = String(value);
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return name in this.attributes ? this.attributes[name] : null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  append(...nodes) {
    for (const child of nodes) {
      const element = typeof child === 'string' ? Object.assign(new FakeElement('#text', this.ownerDocument), { ownText: child }) : child;
      if (element.parentNode) element.remove();
      element.parentNode = this;
      this.children.push(element);
    }
  }
  prepend(...nodes) {
    const rest = this.children;
    this.children = [];
    this.append(...nodes);
    this.children.push(...rest);
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this.ownText = '';
    this.append(...nodes);
  }
  // Like the browser: a node goes in just before this one
  before(node) {
    const parent = this.parentNode;
    if (!parent) return;
    if (node.parentNode) node.remove();
    node.parentNode = parent;
    parent.children.splice(parent.children.indexOf(this), 0, node);
  }
  replaceWith(node) {
    this.before(node);
    this.remove();
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
    this.parentNode = null;
  }
  contains(other) {
    for (let node = other; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  closest(selector) {
    for (let node = this; node; node = node.parentNode) if (node.matches && node.matches(selector)) return node;
    return null;
  }
  addEventListener(type, handler, options) {
    const capture = options === true || !!(options && options.capture);
    (this.listeners[type] ||= []).push({ handler, capture });
  }
  removeEventListener(type, handler) {
    this.listeners[type] = (this.listeners[type] || []).filter((entry) => entry.handler !== handler);
  }
  // Capture from the top down, then bubble up; stopPropagation ends the walk
  dispatch(type, extra = {}) {
    let stopped = false;
    const event = { type, target: this, button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; }, ...extra };
    const path = [];
    for (let node = this; node; node = node.parentNode) path.push(node);
    for (const node of [...path].reverse()) {
      for (const entry of node.listeners[type] || []) if (entry.capture && !stopped) entry.handler(event);
      if (stopped) return event;
    }
    for (const node of path) {
      for (const entry of node.listeners[type] || []) if (!entry.capture && !stopped) entry.handler(event);
      if (stopped) return event;
    }
    return event;
  }
  click() {
    if (this.disabled) return;
    this.dispatch('click');
    const form = this.tagName === 'BUTTON' && this.type === 'submit' ? this.closest('form') : null;
    if (form) form.dispatch('submit');
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  scrollIntoView(options) {
    this.scrolledInto = options || true;
  }
  select() {}
  matches(selector) {
    return selector.split(',').some((part) => matchChain(this, part.trim().split(/\s+/)));
  }
  get all() {
    return this.children.flatMap((child) => [child, ...child.all]);
  }
  querySelectorAll(selector) {
    return this.all.filter((element) => element.tagName !== '#TEXT' && element.matches(selector));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

// Descendant chain: last part on the element, earlier ones on ancestors
function matchChain(element, parts) {
  if (!matchOne(element, parts[parts.length - 1])) return false;
  let rest = parts.length - 2;
  for (let node = element.parentNode; node && rest >= 0; node = node.parentNode) if (node.tagName && matchOne(node, parts[rest])) rest--;
  return rest < 0;
}

// Tag, .class, #id and [attr] or [attr="value"] parts
function matchOne(element, selector) {
  const parts = selector.match(/^[a-z]+|\.[\w-]+|#[\w-]+|\[[^\]]+\]|:not\(\[disabled\]\)/gi) || [];
  return parts.every((part) => {
    if (part.startsWith('.')) return element.classList.contains(part.slice(1));
    if (part.startsWith('#')) return element.id === part.slice(1);
    if (part === ':not([disabled])') return !element.disabled;
    if (part.startsWith('[')) {
      const [name, value] = part.slice(1, -1).split('=');
      const actual = element.getAttribute(name);
      return value === undefined ? actual !== null : actual === value.replace(/"/g, '');
    }
    return element.tagName === part.toUpperCase();
  });
}

// Installs document, window and location on globalThis; returns the document
export function installFakeDom({ hash = '' } = {}) {
  const listeners = {};
  const document = {
    createElement: (tag) => {
      const element = new FakeElement(tag, document);
      if (tag === 'canvas') Object.assign(element, { getContext: () => ({ putImageData() {} }), toDataURL: () => 'data:image/png;base64,' });
      return element;
    },
    createElementNS: (ns, tag) => new FakeElement(tag, document),
    addEventListener: (type, handler) => (listeners[type] ||= []).push(handler),
    removeEventListener: (type, handler) => { listeners[type] = (listeners[type] || []).filter((entry) => entry !== handler); },
    listeners,
  };
  document.body = new FakeElement('body', document);
  document.querySelectorAll = (selector) => document.body.querySelectorAll(selector);
  document.querySelector = (selector) => document.body.querySelector(selector);
  const location = { hash, pathname: '/', search: '', origin: 'http://localhost' };
  const windowListeners = {};
  const window = {
    addEventListener: (type, handler) => (windowListeners[type] ||= []).push(handler),
    removeEventListener: (type, handler) => { windowListeners[type] = (windowListeners[type] || []).filter((entry) => entry !== handler); },
    listeners: windowListeners,
    innerWidth: 1280,
    innerHeight: 800,
  };
  const history = { replaceState: (state, title, url) => { location.hash = url.includes('#') ? url.slice(url.indexOf('#')) : ''; } };
  if (!globalThis.ImageData) globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
  Object.assign(globalThis, { document, window, location, history });
  return document;
}

// Settles pending promise callbacks
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
