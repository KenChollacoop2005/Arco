import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RARITY_COLOURS, RESIDENT_RARITIES } from '../js/config.js';
import { residentOrigin, createResidentStore, parseResident } from '../js/core/roster.js';
import { serverData } from '../server/src/sync.js';
import { COPY } from '../js/ui/copy.js';

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

test('rarity colours read at 3:1 on the paper and the dark Collection backgrounds', () => {
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  const paper = css.match(/--paper: (#[0-9a-f]{6})/)[1];
  const archive = css.slice(css.indexOf('.archive {'));
  const dark = [archive.match(/--paper: (#[0-9a-f]{6})/)[1], archive.match(/--paper-deep: (#[0-9a-f]{6})/)[1], archive.match(/--field-bg: (#[0-9a-f]{6})/)[1]];
  assert.deepEqual(Object.keys(RARITY_COLOURS), RESIDENT_RARITIES);
  assert.deepEqual(RESIDENT_RARITIES, ['common', 'rare', 'landmark', 'exotic']);
  for (const [rarity, colour] of Object.entries(RARITY_COLOURS)) {
    for (const background of [paper, ...dark]) assert.ok(contrast(colour, background) >= 3, `${rarity} on ${background}: ${contrast(colour, background).toFixed(2)}`);
    assert.ok(COPY.rarityNames[rarity]);
  }
});

const base = { v: 1, id: 'p1', name: 'Ada Vance', looks: 77, needs: ['water'], wants: [], hates: [], dream: null, start: null, home: null };

test('older residents read as Common, Daily puzzle, collected Nov 30 2026 01:41 Eastern', () => {
  const origin = residentOrigin(parseResident(base));
  assert.equal(origin.rarity, 'common');
  assert.equal(origin.source, 'daily');
  assert.equal(COPY.residentSources[origin.source], 'Daily puzzle');
  assert.equal(new Date(origin.collected).toLocaleString('en-US', { timeZone: 'America/New_York', hour12: false }), '11/30/2026, 01:41:00');
  const kept = parseResident({ ...base, rarity: 'landmark', source: 'event:christmas-2026', collected: 1800000000000 });
  assert.deepEqual(residentOrigin(kept), { rarity: 'landmark', source: 'event:christmas-2026', collected: 1800000000000 });
});

test('saving a resident stamps where they came from and when', () => {
  const storage = new Map();
  const store = createResidentStore({ getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) });
  assert.equal(store.add(base, 1700000000000, 'infinite').added, true);
  const [saved] = store.load();
  assert.deepEqual([saved.source, saved.collected], ['infinite', 1700000000000]);
});

// Ken, Run D2: Infinite saves read "Infinite", Daily saves "Daily puzzle"; older records keep theirs
test('the place of saving wins over any source the record carried, and reads as Ken named it', () => {
  const storage = new Map();
  const store = createResidentStore({ getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) });
  store.add({ ...base, source: 'daily' }, 1700000000000, 'infinite');
  store.add({ ...base, id: 'p2', name: 'Kate Harris', looks: 78 }, 1700000000001, 'daily');
  const [fromInfinite, fromDaily] = store.load();
  assert.equal(COPY.residentSources[fromInfinite.source], 'Infinite');
  assert.equal(COPY.residentSources[fromDaily.source], 'Daily puzzle');
  const older = createResidentStore({ getItem: () => JSON.stringify({ kind: 'arco-residents', residents: [{ ...base, source: 'sandbox', collected: 5 }] }), setItem() {} }).load();
  assert.deepEqual([older[0].source, older[0].collected], ['sandbox', 5], 'existing residents unchanged');
});

test('the server keeps browser sources and a past collected time, and drops granted ones', () => {
  const now = 1800000000000;
  assert.deepEqual(serverData('residents', { name: 'Bo', source: 'sandbox', collected: now - 5 }, now), { name: 'Bo', source: 'sandbox', collected: now - 5, rarity: 'common', event: null, heldItem: null });
  assert.deepEqual(serverData('residents', { name: 'Bo', source: 'infinite', collected: now + 99, rarity: 'exotic' }, now), { name: 'Bo', source: 'infinite', collected: now, rarity: 'common', event: null, heldItem: null });
  // Run F1: a granted or Daily source is never synced; only the server makes those residents
  assert.equal(serverData('residents', { name: 'Bo', source: 'code:instagram', collected: now + 99, rarity: 'exotic' }, now), null);
  assert.equal(serverData('residents', { name: 'Bo', source: 'daily' }, now), null);
});

test('board rows take their look from the same frame lookup as the avatar', async () => {
  const { rowStyleFor, frameFor } = await import('../js/core/frames.js');
  for (const avatar of [null, { looks: 5, name: 'Bo' }, { looks: 5, name: 'Bo', rarity: 'exotic' }]) {
    const style = rowStyleFor(avatar);
    assert.equal(style.frame, frameFor(avatar).id);
    assert.equal(style.accent, frameFor(avatar).colour);
    assert.equal(style.className, `row-frame-${frameFor(avatar).id}`);
  }
});
