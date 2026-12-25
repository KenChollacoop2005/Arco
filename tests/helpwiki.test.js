import test from 'node:test';
import assert from 'node:assert/strict';
import { HELP_PAGES, helpValues } from '../js/ui/helppages.js';
import { helpFill, helpPieces, helpLinks, searchHelp, helpPage } from '../js/ui/helpwiki.js';

const ids = new Set(HELP_PAGES.map((page) => page.id));
const allText = () => HELP_PAGES.flatMap((page) => [page.title, ...page.sections.flatMap((section) => [section.heading, ...section.text])]);

test('help: the pages Ken listed, each with sections and unique ids', () => {
  assert.deepEqual([...ids], ['start', 'daily', 'residents', 'building', 'arcology', 'collection', 'farming', 'sandbox', 'faq']);
  for (const page of HELP_PAGES) {
    assert.ok(page.sections.length > 0, page.id);
    assert.equal(new Set(page.sections.map((section) => section.id)).size, page.sections.length, page.id);
  }
});

test('help: every link lands on a page and section that exist', () => {
  const links = helpLinks();
  assert.ok(links.length > 10);
  for (const link of links) {
    assert.ok(ids.has(link.page), `${link.from} links ${link.page}`);
    if (link.section) assert.ok(helpPage(link.page).sections.some((section) => section.id === link.section), `${link.from} links ${link.page}#${link.section}`);
  }
});

test('help: every number fills from config and no dash or placeholder is left', () => {
  const values = helpValues();
  for (const text of allText()) {
    const filled = helpFill(text, values);
    assert.equal(/\{\w+\}/.test(filled), false, filled);
    assert.equal(/[\u2013\u2014]/.test(filled), false, filled);
    assert.equal(/undefined|NaN/.test(filled), false, filled);
  }
  assert.equal(helpFill('lifts up to {mainLift} floors'), `lifts up to ${values.mainLift} floors`);
});

test('help: links split out of a paragraph and search finds sections by any word', () => {
  assert.deepEqual(helpPieces('See [[daily#signing|signing]] now.'), [{ text: 'See ' }, { text: 'signing', page: 'daily', section: 'signing' }, { text: ' now.' }]);
  const pump = searchHelp('pump');
  assert.ok(pump.some((hit) => hit.page === 'building' && hit.section === 'water'));
  assert.ok(searchHelp('field journal').some((hit) => hit.page === 'farming'));
  assert.deepEqual(searchHelp('x'), []);
  assert.deepEqual(searchHelp('zzzzqq'), []);
});
