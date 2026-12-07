import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { renderResidentCards, renderPerkCards } = await import('../js/ui/residentview.js');
const { perkName, perkValue } = await import('../js/ui/perktext.js');
const { withPlaces, filterOwned } = await import('../js/ui/collectionfilter.js');

const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const record = (id, extra = {}) => ({ v: 1, id, name: `Ada ${id}`, sex: 'F', looks: 77, rarity: 'common', needs: ['water'], wants: [], hates: [], dream: null, start: null, home: null, ...extra });
const PERKS = { v: 1, perks: [{ id: 'steady', values: { rent: 4 } }], prefers: null };
// SVG icons carry their classes as an attribute
const perkIcons = (element) => element.all.filter((child) => (child.getAttribute('class') || '').split(' ').includes('trait-perk'));
const cards = (records) => {
  const list = document.createElement('ul');
  renderResidentCards(list, records, { evaluationOf: () => null, portrait: () => '', nameOf: (id) => id, onPress() {} });
  return list.children;
};

// Ken, round 3: a small green home top right while in the Arcology (was: an In Arcology text tag)
test('owned resident cards show a green home icon while in the Arcology, and only then', () => {
  const [deployed, resting] = cards([record('a', { deployed: true }), record('b')]);
  const homes = (card) => card.all.filter((child) => (child.getAttribute('class') || '').split(' ').includes('trait-home'));
  assert.equal(homes(deployed).length, 1);
  assert.equal(homes(deployed)[0].getAttribute('aria-label'), COPY.residentInArcology);
  assert.equal(homes(resting).length, 0);
  assert.equal(deployed.querySelector('.card-deployed'), null);
  assert.ok(css.includes('.trait-home { --icon: var(--pass); }'));
  assert.ok(css.includes('.resident-card > .trait-home { position: absolute; z-index: 1; top: 5px; right: 5px;'));
});

// Ken, Run F4M: Collection cards show the same perk symbol as the Arcology tray
test('a Collection resident card with perks ends its icon row with the Arcology perk symbol', () => {
  const [card] = cards([record('a', { perks: PERKS })]);
  const icons = perkIcons(card);
  assert.equal(icons.length, 1);
  assert.ok(icons[0].getAttribute('class').includes('trait-icon'));
});

test('the perks view gives a card per perk with its value and the resident who has it', () => {
  const list = document.createElement('ul');
  const owner = record('a', { perks: PERKS });
  let pressed = null;
  renderPerkCards(list, [{ perk: PERKS.perks[0], record: owner }], { onPress: (who) => (pressed = who) });
  const [card] = list.children;
  assert.equal(card.querySelector('.card-name').textContent, perkName('steady'));
  assert.equal(card.querySelector('.perk-card-value').textContent, perkValue('steady', { rent: 4 }));
  assert.ok(perkValue('steady', { rent: 4 }).length > 0);
  assert.equal(card.querySelector('.perk-card-owner').textContent, owner.name);
  assert.equal(perkIcons(card).length, 1);
  card.click();
  assert.equal(pressed, owner);
  const empty = document.createElement('ul');
  renderPerkCards(empty, [], { onPress() {} });
  assert.equal(empty.children[0].textContent, COPY.perksViewEmpty);
  assert.ok(html.includes('id="ownedPerksToggle"') && html.includes('id="ownedPerkList"'));
});

// Ken, Run F4M: sort and filter lists read on the dark Collection
test('Collection drop-downs use the dark style: dark field and options, light text', () => {
  assert.ok(css.includes('.archive { color-scheme: dark; }'));
  assert.ok(css.includes('.archive select, .archive option { background-color: var(--field-bg); color: var(--ink); }'));
});

// Ken, Run F4M: the Controls drawer opens over the side columns and stays closable
test('the Controls drawer sits over the columns, scrolls inside the window, and keeps its title in view', () => {
  const legendZ = [...css.matchAll(/\n\.legend \{[^}]*z-index: (\d+)/g)].map((match) => Number(match[1])).at(-1);
  const columnZ = Number(/\n\.column \{[^}]*z-index: (\d+)/.exec(css)[1]);
  assert.ok(legendZ > columnZ, `legend ${legendZ} over column ${columnZ}`);
  assert.ok(/\.legend \{[^}]*max-height:[^}]*overflow-y: auto/.test(css));
  assert.ok(/\.legend summary \{ position: sticky; top: 0;/.test(css));
});

// Ken, round 2: residents housed in the Arcology draft show under In Arcology before any filing
test('the In Arcology filter finds residents housed in the draft as well as filed ones', () => {
  const entries = [1, 2, 3, 4, 5].map((id) => ({ id, status: id === 5 ? 'arcology' : 'collection', rarity: 'common', acquired: id, perks: null }));
  const placed = withPlaces(entries, new Set(['o2', 'o3', 'o4']));
  const shown = filterOwned(placed, { rarity: '', perk: '', place: 'arcology', search: '', sort: 'oldest' });
  assert.deepEqual(shown.map((entry) => entry.id), [2, 3, 4, 5]);
  assert.deepEqual(filterOwned(placed, { place: 'collection', sort: 'oldest' }).map((entry) => entry.id), [1]);
});
