import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { renderBuildCards } = await import('../js/ui/cards.js');
const { basicById } = await import('../js/core/arcology.js');

const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');

test('a locked tray card shows only a padlock in its top left corner, and the unlock condition in its tooltip', () => {
  const condition = COPY.plotLocked.replace('{count}', '15');
  const entry = { key: basicById('hydrofull').key, variant: basicById('hydrofull').variant, countLabel: '6 Bricks', locked: condition, refused: condition };
  const list = document.createElement('ul');
  renderBuildCards(list, [entry], { onPick() {} });
  const [card] = list.children;
  const lock = card.querySelector('.card-lock');
  assert.ok(lock, 'a padlock');
  assert.equal(lock.textContent, '', 'no text on the card');
  assert.equal(lock.getAttribute('aria-label'), condition, 'screen readers still hear the condition');
  assert.equal(card.title, condition, 'the tooltip says when it unlocks');
  assert.equal(card.querySelector('.card-count').textContent, '6 Bricks', 'the Brick cost stays');
  const rule = css.match(/\.card-lock \{([^}]*)\}/)[1];
  assert.match(rule, /position: absolute/);
  assert.match(rule, /left: \d+px/);
  assert.match(rule, /top: \d+px/);
});
