import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';

installFakeDom();
const { renderActivePerks, perkGroups, combinedValues } = await import('../js/ui/perkpanel.js');
const { perkName } = await import('../js/ui/perktext.js');
const { PREFERENCE_PERK } = await import('../js/core/perkeffects.js');

const NAMES = { o1: 'Emily Harrison', o2: 'Alexander Bell', o3: 'Ada Vance', o4: 'Jonas Hall', o5: 'Mia Ionescu' };
const RARITY = { o1: 'common', o2: 'rare', o3: 'landmark', o4: 'exotic', o5: 'common' };
const effects = {
  perks: [
    { key: 'o1', id: 'engineer', values: { head: 0.5 }, active: true, notice: false },
    { key: 'o2', id: 'engineer', values: { head: 0.5 }, active: true, notice: false },
    { key: 'o3', id: 'plumber', values: { head: 1 }, active: true, notice: false },
    { key: 'o4', id: 'plumber', values: { head: 0.5 }, active: true, notice: false },
    { key: 'o5', id: 'host', values: { serves: 1 }, active: true, notice: false },
    { key: 'o5', id: PREFERENCE_PERK, values: { happy: 0.5 }, active: true, notice: false },
    { key: 'o2', id: 'lucky', values: {}, active: false, reason: 'x', notice: false },
  ],
  amenities: {},
  specials: {},
};
const options = (extra = {}) => ({ nameOfKey: (key) => NAMES[key], rarityOfKey: (key) => RARITY[key], moduleOf: () => null, filed: new Set(Object.keys(NAMES)), ...extra });
const texts = (root) => root.querySelectorAll('.perk-line').map((line) => line.querySelector('.perk-line-text').textContent);

// Ken, Run M8: identical perks share one row with every resident and the combined effect
test('identical perks group into one row: names by commas, then the combined effect; no Housing preference', () => {
  const groups = perkGroups(effects.perks, { nameOfKey: (key) => NAMES[key], rarityOfKey: (key) => RARITY[key] });
  assert.deepEqual(groups.map((group) => [group.id, group.members.length]), [['engineer', 2], ['plumber', 2], ['host', 1]]);
  assert.deepEqual(combinedValues([{ head: 0.5 }, { head: 0.5, note: 'a' }, { note: 'b' }]), { head: 1, note: 'a' });
  const panel = document.createElement('div');
  renderActivePerks(panel, effects, options());
  assert.deepEqual(texts(panel), [`${perkName('engineer')}: Emily Harrison, Alexander Bell, +1 head`, `${perkName('plumber')}: Ada Vance, Jonas Hall, +1.5 head`, `${perkName('host')}: Mia Ionescu`]);
});

test('a group row takes the colour of its highest rarity: common and rare is rare, landmark and exotic is exotic', () => {
  const panel = document.createElement('div');
  renderActivePerks(panel, effects, options());
  assert.deepEqual(panel.querySelectorAll('.perk-group').map((row) => row.dataset.tier), ['rare', 'exotic', 'common']);
});

test('+ at the right of a grouped row opens one indented line per resident in their own colour and effect; minus closes it', () => {
  const panel = document.createElement('div');
  renderActivePerks(panel, effects, options());
  const toggles = () => panel.querySelectorAll('.perk-group-toggle');
  assert.equal(toggles().length, 2, 'a single resident has no +');
  assert.deepEqual(toggles().map((item) => item.textContent), ['+', '+']);
  toggles()[0].click();
  const rows = panel.querySelectorAll('.perk-line');
  assert.equal(rows[0].querySelector('.perk-line-text').textContent, `${perkName('engineer')}: Emily Harrison, Alexander Bell, +1 head`, 'the group row stays as it is');
  const members = panel.querySelectorAll('.perk-member');
  assert.deepEqual(members.map((line) => line.textContent), ['Emily Harrison, +0.5 head', 'Alexander Bell, +0.5 head']);
  assert.deepEqual(members.map((line) => line.dataset.tier), ['common', 'rare']);
  assert.equal(toggles()[0].textContent, '\u2212');
  assert.equal(toggles()[0].getAttribute('aria-expanded'), 'true');
  toggles()[0].click();
  assert.equal(panel.querySelectorAll('.perk-member').length, 0, 'closed again');
  assert.equal(toggles()[0].textContent, '+');
});

test('a resident line still picks that resident; a grouped row is not one resident', () => {
  const panel = document.createElement('div');
  const picked = [];
  renderActivePerks(panel, effects, options({ pickResident: (key) => picked.push(key) }));
  panel.querySelectorAll('.perk-group')[2].click();
  panel.querySelectorAll('.perk-group')[0].click();
  panel.querySelectorAll('.perk-group-toggle')[1].click();
  panel.querySelectorAll('.perk-member')[1].click();
  assert.deepEqual(picked, ['o5', 'o4']);
  panel.querySelectorAll('.perk-group-toggle')[1].click();
});

test('the All active perks panel searches resident and perk names, keeps the How button, and groups the same way', () => {
  const panel = document.createElement('div');
  let helped = 0;
  renderActivePerks(panel, effects, options({ onHelp: () => helped++ }));
  const buttons = panel.querySelector('.perk-panel-head').querySelectorAll('button');
  assert.deepEqual(buttons.map((item) => item.textContent), ['?', '\u2212'], 'only ? and the toggle');
  buttons[0].click();
  const sheet = document.body.querySelector('.perk-sheet');
  const search = sheet.querySelector('.perk-sheet-search');
  assert.equal(search.getAttribute('aria-label'), COPY.perksSearch);
  assert.equal(sheet.querySelectorAll('.perk-group').length, 3);
  const find = (text) => {
    search.value = text;
    search.dispatch('input');
    return texts(sheet);
  };
  assert.deepEqual(find('plumb'), [`${perkName('plumber')}: Ada Vance, Jonas Hall, +1.5 head`], 'by perk name');
  assert.deepEqual(find('bell'), [`${perkName('engineer')}: Emily Harrison, Alexander Bell, +1 head`, 'Emily Harrison, +0.5 head', 'Alexander Bell, +0.5 head'], 'by resident name, opened to show them');
  assert.deepEqual(find('nobody'), []);
  assert.equal(sheet.querySelector('.perk-sheet-lines').hidden, true);
  find('');
  sheet.querySelector('.perk-sheet-how').click();
  assert.equal(helped, 1);
  assert.equal(document.body.querySelector('.perk-sheet'), null);
});
