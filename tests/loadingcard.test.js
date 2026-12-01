import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';

installFakeDom();
const { setupLoadingCard } = await import('../js/ui/loadingcard.js');

function cardDom() {
  const card = document.createElement('section');
  card.id = 'loadingCard';
  card.hidden = true;
  for (const [tag, id] of [['h2', 'loadingName'], ['p', 'loadingWhen'], ['span', 'loadingPar'], ['span', 'loadingResidents'], ['span', 'loadingFill'], ['div', 'loadingBar'], ['p', 'loadingStatus'], ['button', 'loadingStart']]) {
    const element = document.createElement(tag);
    element.id = id;
    card.append(element);
  }
  document.body.replaceChildren(card);
  return card;
}

test('the Daily card belongs to the Puzzle tab: hidden on other tabs, back on Puzzle until Start', async () => {
  const card = cardDom();
  const loading = setupLoadingCard({ warm: () => Promise.resolve() });
  loading.setTab(true);
  loading.open('daily');
  assert.equal(card.hidden, false);
  for (const tab of ['generate', 'collection', 'drawing']) {
    loading.setTab(tab === 'puzzle');
    assert.equal(card.hidden, true, `hidden over ${tab}`);
  }
  loading.setTab(true);
  assert.equal(card.hidden, false, 'back on Puzzle, not started yet');
  await settle();
  loading.arrived({ kind: 'daily', date: '2026-12-01', puzzle: { par: { points: 60 }, residents: [] } });
  loading.built(null);
  document.querySelector('#loadingStart').disabled = false;
  document.querySelector('#loadingStart').click();
  assert.equal(card.hidden, true, 'Start closes it');
  loading.setTab(false);
  loading.setTab(true);
  assert.equal(card.hidden, true, 'a started puzzle never shows it again');
});

test('a puzzle that starts loading off the Puzzle tab stays hidden until the tab is shown', () => {
  const card = cardDom();
  const loading = setupLoadingCard({ warm: () => Promise.resolve() });
  loading.setTab(false);
  loading.open('daily');
  assert.equal(card.hidden, true);
  loading.setTab(true);
  assert.equal(card.hidden, false);
});
