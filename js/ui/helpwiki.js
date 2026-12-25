import { COPY } from './copy.js';
import { HELP_PAGES, helpValues } from './helppages.js';
import { withArticles } from './plural.js';

// Help: a paper book of pages with contents, search and links between pages; the pages are data in helppages.js
const SNIPPET_CHARS = 90; // search result text around the match
const SEARCH_MIN = 2; // fewest letters before search runs
const LINK = /\[\[([a-z]+)(?:#([a-z]+))?\|([^\]]+)\]\]/g;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// A page by id, or the first page
export const helpPage = (id) => HELP_PAGES.find((page) => page.id === id) || HELP_PAGES[0];

// Numbers filled in, links left as markers
export const helpFill = (text, values = helpValues()) => withArticles(text.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name]))));

// Text and link pieces of one paragraph
export function helpPieces(text) {
  const pieces = [];
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > at) pieces.push({ text: text.slice(at, match.index) });
    pieces.push({ text: match[3], page: match[1], section: match[2] || null });
    at = match.index + match[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });
  return pieces;
}

// Plain words of a paragraph, links as their label
const plainOf = (text) => helpPieces(helpFill(text)).map((piece) => piece.text).join('');

// Every link target in the pages, for checks
export const helpLinks = () => HELP_PAGES.flatMap((page) => page.sections.flatMap((section) => section.text.flatMap((text) => helpPieces(text).filter((piece) => piece.page).map((piece) => ({ from: page.id, page: piece.page, section: piece.section })))));

// Sections matching every word of the query, best first: heading and page words count more
export function searchHelp(query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.join('').length < SEARCH_MIN) return [];
  const found = [];
  for (const page of HELP_PAGES) {
    for (const section of page.sections) {
      const body = section.text.map(plainOf).join(' ');
      const head = `${page.title} ${section.heading} ${page.words || ''}`.toLowerCase();
      const lower = body.toLowerCase();
      if (!words.every((word) => head.includes(word) || lower.includes(word))) continue;
      const rank = words.reduce((sum, word) => sum + (head.includes(word) ? 2 : 0) + (lower.includes(word) ? 1 : 0), 0);
      const at = Math.max(0, lower.indexOf(words[0]));
      const start = Math.max(0, at - SNIPPET_CHARS / 3);
      const snippet = `${start > 0 ? '...' : ''}${body.slice(start, start + SNIPPET_CHARS).trim()}${start + SNIPPET_CHARS < body.length ? '...' : ''}`;
      found.push({ page: page.id, section: section.id, title: page.title, heading: section.heading, snippet, rank });
    }
  }
  return found.sort((first, second) => second.rank - first.rank);
}

let open = null;

// Opens Help at "page" or "page#section"; Esc, the shade or Close shut it
export function openHelp(target = 'start', { opener = null } = {}) {
  if (open) open.close();
  const values = helpValues();
  const history = [];
  let current = null;
  const sheet = node('div', 'help-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', COPY.helpTitle);
  const book = node('div', 'help-book');
  const head = node('header', 'help-head');
  const kicker = node('h2', 'help-kicker', COPY.helpTitle);
  const search = node('input', 'search help-search');
  search.type = 'search';
  search.placeholder = COPY.helpSearch;
  search.setAttribute('aria-label', COPY.helpSearch);
  search.autocomplete = 'off';
  search.spellcheck = false;
  const back = node('button', 'plain help-back', COPY.helpBack);
  back.type = 'button';
  const closer = node('button', 'plain help-close', COPY.helpClose);
  closer.type = 'button';
  head.append(kicker, search, back, closer);
  const contents = node('nav', 'help-contents');
  contents.setAttribute('aria-label', COPY.helpContents);
  const list = node('ol', 'help-contents-list');
  const tabs = new Map();
  for (const page of HELP_PAGES) {
    const item = node('li');
    const button = node('button', 'plain help-contents-item', page.title);
    button.type = 'button';
    button.addEventListener('click', () => go(page.id));
    tabs.set(page.id, button);
    item.append(button);
    list.append(item);
  }
  contents.append(list);
  const article = node('article', 'help-page');
  article.tabIndex = -1;
  const body = node('div', 'help-body');
  body.append(contents, article);
  book.append(head, body);
  sheet.append(book);

  // A paragraph with its links as buttons
  function paragraph(text) {
    const element = node('p', 'help-text');
    for (const piece of helpPieces(helpFill(text, values))) {
      if (!piece.page) {
        element.append(piece.text);
        continue;
      }
      const link = node('button', 'plain help-link', piece.text);
      link.type = 'button';
      link.addEventListener('click', () => go(piece.page, piece.section));
      element.append(link);
    }
    return element;
  }

  function show(id, section = null) {
    const page = helpPage(id);
    current = { id: page.id, section };
    search.value = '';
    for (const [key, button] of tabs) button.setAttribute('aria-current', String(key === page.id));
    const parts = [node('h3', 'help-page-title', page.title)];
    for (const entry of page.sections) {
      const block = node('section', 'help-section');
      block.id = `help-${page.id}-${entry.id}`;
      block.append(node('h4', 'help-section-title', entry.heading), ...entry.text.map(paragraph));
      parts.push(block);
    }
    article.replaceChildren(...parts);
    back.hidden = history.length === 0;
    const spot = section ? article.querySelector(`#help-${page.id}-${section}`) : null;
    if (spot) {
      spot.classList.add('is-target');
      spot.scrollIntoView({ block: 'start' });
    } else article.scrollTop = 0;
  }

  // A link or a contents entry: the page left goes on the back list
  function go(id, section = null) {
    if (current) history.push(current);
    show(id, section);
    article.focus({ preventScroll: true });
  }

  function results() {
    const found = searchHelp(search.value);
    if (!search.value.trim()) return current && show(current.id, current.section);
    const parts = [node('h3', 'help-page-title', COPY.helpResults)];
    if (found.length === 0) parts.push(node('p', 'help-text help-empty', COPY.helpNoResults));
    for (const hit of found) {
      const button = node('button', 'plain help-result');
      button.type = 'button';
      button.append(node('span', 'help-result-title', `${hit.title}: ${hit.heading}`), node('span', 'help-result-text', hit.snippet));
      button.addEventListener('click', () => go(hit.page, hit.section));
      parts.push(button);
    }
    article.replaceChildren(...parts);
    article.scrollTop = 0;
  }

  const close = () => {
    sheet.remove();
    document.removeEventListener('keydown', onKey, true);
    open = null;
    if (opener && opener.focus) opener.focus();
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (search.value) {
      search.value = '';
      results();
      return;
    }
    close();
  };
  search.addEventListener('input', results);
  back.addEventListener('click', () => {
    const last = history.pop();
    if (last) show(last.id, last.section);
  });
  closer.addEventListener('click', close);
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet) close();
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(sheet);
  const [id, section] = String(target).split('#');
  show(id, section || null);
  search.focus();
  open = { close, element: sheet };
  return open;
}

// "?" buttons anywhere: data-help names the page they open
export function setupHelpButtons(root = document) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest && event.target.closest('[data-help]');
    if (!button) return;
    event.preventDefault();
    openHelp(button.dataset.help, { opener: button });
  });
}
