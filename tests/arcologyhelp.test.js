import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { COPY } = await import('../js/ui/copy.js');
const { openArcologyHelp, ARCOLOGY_HELP_CARDS, stepFor } = await import('../js/ui/arcologyhelp.js');

const show = (pop, id) => {
  const at = ARCOLOGY_HELP_CARDS.indexOf(id);
  pop.body.querySelectorAll('.tutorial-dot')[at].click();
  return pop.body;
};

test('How the Arcology works: the perks card follows filing; graded rent line; no price table on pieces', () => {
  assert.deepEqual(ARCOLOGY_HELP_CARDS, ['residents', 'bricks', 'pieces', 'supply', 'filing', 'perks', 'skins']);
  // Ken, Run M6: the graded rule replaces the half rent line
  assert.ok(COPY.arcologyHelpCards.residents.text.includes('each point under 5 takes 15% off (never below half)'));
  assert.ok(!COPY.arcologyHelpCards.residents.text.includes('half rent'));
  const pop = openArcologyHelp();
  assert.equal(show(pop, 'pieces').querySelector('.arcology-help-table'), null, 'no price table');
  assert.ok(COPY.arcologyHelpCards.pieces.text.includes('Every tray card shows its price.'));
  const bricks = show(pop, 'bricks');
  assert.equal(bricks.querySelectorAll('.help-spend').length, 2, 'on the bar and by the module');
  assert.ok(bricks.querySelectorAll('.help-spend').every((tag) => tag.textContent === '-3 Bricks'));
  const perks = show(pop, 'perks');
  assert.ok(perks.querySelector('.help-card'));
  assert.ok(perks.textContent.includes(COPY.activePerksTitle));
  const skins = show(pop, 'skins');
  assert.ok(skins.querySelector('.help-drawer'));
  assert.equal(skins.querySelectorAll('.help-swatch').length, 3);
  pop.close();
});

test('help copy has no dashes', () => {
  for (const card of Object.values(COPY.arcologyHelpCards)) assert.doesNotMatch(card.title + card.text, /[\u2013\u2014]/);
});

test('How the Arcology works: the Core and supply card names the draft numbers from config', async () => {
  const { ARCOLOGY_CORE_SUPPLY, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_WATER_SUPPLY } = await import('../js/config.js');
  const pop = openArcologyHelp();
  const card = show(pop, 'supply');
  assert.ok(card.textContent.includes(COPY.arcologyHelpCards.supply.title));
  assert.ok(card.textContent.includes(`enough water and power for ${ARCOLOGY_CORE_SUPPLY.water} residents`));
  assert.ok(card.textContent.includes(`(${ARCOLOGY_SOURCE_BRICKS.water} Bricks, enough for ${ARCOLOGY_WATER_SUPPLY.tank} residents each)`));
  assert.doesNotMatch(card.textContent, /\{\w+\}/, 'every number filled in');
  pop.close();
});

test('arrow keys step the cards and stop at the ends', () => {
  assert.equal(stepFor('ArrowRight', 0, 8), 1);
  assert.equal(stepFor('ArrowRight', 7, 8), 7);
  assert.equal(stepFor('ArrowLeft', 0, 8), 0);
  assert.equal(stepFor('x', 3, 8), null);
});
