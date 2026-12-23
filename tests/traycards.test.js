import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { renderBuildCards } = await import('../js/ui/cards.js');
const { pieceCard } = await import('../js/ui/ownedarchive.js');
const { ownedGroups } = await import('../js/core/arcology.js');
const { cardFacts } = await import('../js/ui/functiontext.js');
const { meshKey } = await import('../js/core/amenityfit.js');
const { variantKey } = await import('../js/core/grid.js');

const KEN = [{ id: 1, family: 'laundromat', fp: '1x1', rarity: 'common', seed: 11 }, { id: 12, family: 'clinic', fp: '1x1', rarity: 'common', seed: 13 }]; // stand-ins with Ken's ids

// Ken, Run M2: blank pictures on owned amenity tray cards
test('tray pictures look parts up by mesh key, which an owned amenity\'s entrance makes differ from its plain key', () => {
  for (const group of ownedGroups(KEN)) {
    assert.notEqual(meshKey(group.variant), variantKey(group.variant), `${group.plain.family}: the entrance face is in the mesh key`);
  }
  const source = readFileSync(new URL('../js/ui/puzzle.js', import.meta.url), 'utf8');
  const thumbOf = source.slice(source.indexOf('function thumbOf'), source.indexOf('function thumbOf') + 400);
  assert.match(thumbOf, /const key = meshKey\(variant\)/, 'the tray asks the module view by the key it stores parts under');
});

test('an owned tray card is the Collection card: same parts in the same order, copies in the tooltip', () => {
  const [group] = ownedGroups(KEN.slice(0, 1));
  const entry = { key: group.key, variant: group.variant, count: 2, module: true, rarity: group.rarity, cost: 0, output: 0, thumb: 'data:image/png;base64,AA', facts: cardFacts(group.fn, 'laundromat', 'common', null, '1x1') };
  const list = document.createElement('ul');
  renderBuildCards(list, [entry], { onPick() {} });
  const tray = list.children[0];
  const collection = pieceCard(KEN[0], () => {}, 'data:image/png;base64,AA');
  const parts = (card) => [...card.children].map((child) => `${child.tagName}.${child.className}`);
  assert.deepEqual(parts(tray), parts(collection));
  assert.equal(tray.querySelector('.card-count'), null, 'no copies badge on the card');
  assert.match(tray.title, /Copies left: 2/);
  const labels = (node) => [node.getAttribute ? node.getAttribute('aria-label') || '' : '', ...[...(node.children || [])].map(labels)].join(' ');
  assert.match(labels(tray), /Greywater/, 'the trait symbol and its words show');
});

// Ken, Run M3: the cost reads symbol, number, word
test('a tray card cost reads the Brick symbol, the number, then Brick or Bricks', () => {
  const [group] = ownedGroups(KEN.slice(0, 1));
  const foot = (cost) => {
    const list = document.createElement('ul');
    renderBuildCards(list, [{ key: group.key, variant: group.variant, count: 1, module: true, rarity: 'common', cost, output: 0, thumb: '', facts: null }], { onPick() {} });
    const item = list.children[0].querySelector('.card-cost');
    return [...item.children].map((child) => `${child.tagName.toLowerCase()}:${child.textContent || ''}`.replace(/^svg:.*/, 'svg'));
  };
  assert.deepEqual(foot(1), ['svg', 'span:1', 'span:Brick']);
  assert.deepEqual(foot(3), ['svg', 'span:3', 'span:Bricks']);
  assert.deepEqual(foot(null), [], 'no cost, no words');
  const collection = pieceCard(KEN[0], () => {}, '');
  assert.equal(collection.querySelector('.card-unit'), null, 'Collection cards keep the number alone');
});
