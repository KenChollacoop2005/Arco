import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { renderResidentCards, renderResidentDetail } = await import('../js/ui/residentview.js');
const { renderResidentCard } = await import('../js/ui/residentcard.js');
const { createInspector } = await import('../js/ui/inspector.js');
const { perkName } = await import('../js/ui/perktext.js');
const { normalizeVariant } = await import('../js/core/catalog.js');

const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
const record = (id, rarity, home = null) => ({ v: 1, id, name: 'Ada Vance', sex: 'F', looks: 77, rarity, needs: ['water'], wants: [], hates: [], dream: null, start: null, home });
const cardsOf = (records, extraOf) => {
  const list = document.createElement('ul');
  renderResidentCards(list, records, { evaluationOf: () => null, portrait: () => '', nameOf: (id) => id, onPress() {}, onDrag: null, extraOf });
  return list.children;
};

// Ken, Run F4C: deployed residents show rent; perks show at a glance as name tags
test('Arcology tray cards show a perk tag each and the rent of deployed residents only', () => {
  const extraOf = (entry) => ({ rent: entry.home !== null ? '+8 Bricks' : null, perks: ['steady'] });
  const [housed, waiting] = cardsOf([record('o1', 'common', 1001), record('o2', 'common')], extraOf);
  assert.equal(housed.querySelector('.perk-tag').textContent, perkName('steady'));
  assert.equal(housed.querySelector('.card-rent').textContent, 'Rent +8 Bricks');
  assert.equal(waiting.querySelector('.card-rent'), null, 'no rent before deploying');
  assert.ok(waiting.querySelector('.perk-tag'));
  const [daily] = cardsOf([record('r1', 'rare', 1001)], null);
  assert.equal(daily.querySelector('.perk-tag'), null, 'Daily residents have no perks yet');
  assert.equal(daily.querySelector('.card-rent'), null);
});

test('the resident drawer shows rent and perk tags in the Arcology', () => {
  const body = document.createElement('div');
  renderResidentDetail(body, record('o1', 'rare', 1001), null, { portrait: () => '', nameOf: (id) => id, extra: { rent: '+12 Bricks', perks: ['steady', 'plumber'] } });
  assert.equal(body.querySelector('.resident-rent').textContent, 'Rent +12 Bricks');
  assert.equal(body.querySelectorAll('.perk-tag').length, 2);
});

test('the ID card front carries a perk tag per perk; none without perks', () => {
  const body = document.createElement('div');
  renderResidentCard(body, record('p1', 'rare'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }), perks: { perks: [{ id: 'steady', values: { rent: 4 } }], prefers: null } });
  const front = body.querySelector('.resident-id');
  assert.deepEqual(front.querySelectorAll('.perk-tag').map((tag) => tag.textContent), [perkName('steady')]);
  const plain = document.createElement('div');
  renderResidentCard(plain, record('p2', 'common'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }) });
  assert.equal(plain.querySelector('.resident-id .perk-tag'), null);
});

test('an owned Arcology piece shows a Skin button in the inspector that opens the drawer', () => {
  const body = document.createElement('div');
  const inspector = createInspector(body, 'test.inspector', { fresh: () => true });
  const variant = { ...normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 5, mask: 15, roof: false }), id: 1000, x: 0, y: 0, z: 0, rot: 0 };
  let opened = 0;
  inspector.render({ structure: { modules: [variant], seed: 's' }, bricks: 9, printOf: () => null, socketsOf: () => null, skin: () => { opened += 1; } }, variant);
  const button = body.querySelector('.inspector-skin');
  assert.equal(button.textContent, COPY.arcologySkinButton);
  button.click();
  assert.equal(opened, 1);
  const plain = document.createElement('div');
  createInspector(plain, 'test.inspector', { fresh: () => true }).render({ structure: { modules: [variant], seed: 's' }, bricks: 9, printOf: () => null, socketsOf: () => null }, variant);
  assert.equal(plain.querySelector('.inspector-skin'), null, 'basic pieces have no Skin button');
});

test('rare and up resident cards get a thin edge all round in their rarity colour', () => {
  assert.match(css, /\.resident-card\[data-rarity='rare'\], \.resident-card\[data-rarity='landmark'\], \.resident-card\[data-rarity='exotic'\] \{ outline: 1\.5px solid var\(--rarity-edge\)/);
  const [rare] = cardsOf([record('r1', 'rare')], null);
  assert.equal(rare.dataset.rarity, 'rare');
});
