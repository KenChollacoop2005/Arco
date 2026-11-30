import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { residentSpec, collectedText } from '../js/core/residentcard.js';
import { figureParams, HEAD_SIZES } from '../js/core/figure.js';
import { FIGURE_HEIGHT_M } from '../js/config.js';

installFakeDom();
const { renderResidentCard } = await import('../js/ui/residentcard.js');

test('build bars sit inside the generator range for many looks', () => {
  for (let looks = 1; looks < 400; looks += 7) {
    const spec = residentSpec(looks);
    const params = figureParams(looks);
    const [head, height, build] = spec.bars;
    assert.deepEqual([head.min, head.max], [Math.min(...HEAD_SIZES), Math.max(...HEAD_SIZES)]);
    assert.deepEqual([height.min, height.max], FIGURE_HEIGHT_M);
    assert.equal(height.value, params.height);
    for (const entry of spec.bars) assert.ok(entry.share >= 0 && entry.share <= 1, `${entry.key} ${entry.share}`);
    assert.match(spec.clothing, /^#[0-9A-F]{6}$/);
    assert.equal(build.name, params.build);
  }
  assert.equal(collectedText(Date.UTC(2026, 10, 30, 6, 41)), 'NOV 30 2026');
});

const record = { v: 1, id: 'p1', name: 'Ada Vance', looks: 77, needs: ['water'], wants: [{ id: 'view' }], hates: [], dream: null, start: null, home: null };

test('the card shows name, rarity, source, date, both columns, details and equips the avatar', async () => {
  const body = document.createElement('div');
  let avatar = null;
  const equipped = (entry) => avatar === entry.looks;
  const equip = (entry) => {
    avatar = entry.looks;
    return Promise.resolve({ ok: true });
  };
  renderResidentCard(body, record, { nameOf: (id) => id, equipped, equip });
  assert.equal(body.querySelector('.id-card-name').textContent, 'Ada Vance');
  assert.equal(body.querySelector('.rarity-tag').textContent, 'Common');
  assert.match(body.querySelector('.id-card-meta').textContent, /Daily puzzle.*NOV 30 2026/);
  assert.equal(body.querySelectorAll('.id-card-bar').length, 3);
  const trait = body.querySelector('.id-card-trait');
  assert.equal(trait.dataset.kind, 'want');
  assert.ok(trait.querySelector('svg'));
  assert.match(body.querySelector('.id-card-hex').textContent, /^#[0-9A-F]{6}$/);
  assert.equal(body.querySelector('.id-card-details summary').textContent, COPY.cardDetails);
  const button = body.querySelector('.id-card-equip');
  assert.equal(button.textContent, COPY.cardEquip);
  button.click();
  await settle();
  assert.equal(avatar, 77);
  assert.equal(button.textContent, COPY.cardEquipped);
  assert.equal(button.disabled, true);
});
