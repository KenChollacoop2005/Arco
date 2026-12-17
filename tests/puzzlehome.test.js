import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PIECE_ID_BASE, PUZZLE_HOME_FALLBACK } from '../js/config.js';
import { layoutHomeFamily, fallbackHome, puzzleHomeOf } from '../js/core/puzzlehome.js';
import { normalizeVariant, residentCapacity } from '../js/core/catalog.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork } from '../js/core/walking.js';
import { evaluateResidents, rollResident } from '../js/core/residents.js';
import { residentRecord } from '../js/core/roster.js';
import { starterPlan, starterSeed, arcologyPuzzle, planLayout, residentKey } from '../js/core/arcology.js';
import { scorePuzzleLayout, layoutModules } from '../js/core/puzzle.js';
import { parsePuzzle } from '../js/core/daily.js';
import { offerRecords, offerRow, ownedResidentView, INSERT_RESIDENT_SQL } from '../server/src/owned.js';
import { homeRows, fillSql } from '../tools/backfill-homes.js';

// Ken, Run T8: residents keep the kind of home they lived in in their Daily
const FAMILY_AT = 10; // bound position of home_family in INSERT_RESIDENT_SQL
const PUZZLE = {
  site: [{ id: 1, family: 'housing' }, { id: 2, family: 'studio' }, { id: 3, family: 'generator' }],
  residents: [{ id: 'r1', start: 1 }, { id: 'r2', start: 2 }, { id: 'r3', start: null }, { id: 'r4', start: 3 }],
};
const LAYOUT = { pieces: [{ key: 'studio:1x1:1:9:15:0', cell: [0, 0, 0], rot: 0 }, { key: 'block:1x1:1:9:15:0', cell: [1, 0, 0], rot: 0 }], residents: { r1: PIECE_ID_BASE, r2: 1, r3: null, r4: PIECE_ID_BASE + 1 }, site: {} };

test('puzzle home: the filed home, else the start home, else unknown', () => {
  assert.equal(layoutHomeFamily(PUZZLE, LAYOUT, 'r1'), 'studio', 'a placed tray home');
  assert.equal(layoutHomeFamily(PUZZLE, LAYOUT, 'r2'), 'housing', 'a site home');
  assert.equal(layoutHomeFamily(PUZZLE, LAYOUT, 'r3'), null, 'never housed, no start');
  assert.equal(layoutHomeFamily(PUZZLE, LAYOUT, 'r4'), null, 'not a home, start not a home');
  assert.equal(layoutHomeFamily(PUZZLE, { ...LAYOUT, residents: { r2: 1 }, site: { 1: null } }, 'r2'), 'studio', 'a returned site home falls back to the start home');
  assert.equal(layoutHomeFamily(PUZZLE, null, 'r1'), 'housing', 'no layout: the start home');
  assert.equal(layoutHomeFamily(PUZZLE, LAYOUT, 'zz'), null);
});

test('puzzle home: the coin flip is seeded, even and only Housing unit or Studio', () => {
  assert.deepEqual(PUZZLE_HOME_FALLBACK, ['housing', 'studio']);
  const counts = {};
  for (let seed = 1; seed <= 2000; seed++) counts[fallbackHome(seed)] = (counts[fallbackHome(seed)] || 0) + 1;
  assert.deepEqual(Object.keys(counts).sort(), ['housing', 'studio']);
  assert.ok(Math.abs(counts.housing - counts.studio) < 200, JSON.stringify(counts));
  assert.equal(fallbackHome(77), fallbackHome(77));
  assert.equal(puzzleHomeOf('studio', 1), 'studio');
  assert.equal(puzzleHomeOf(null, 77), fallbackHome(77));
  assert.equal(puzzleHomeOf('generator', 77), fallbackHome(77), 'a stored non-home is not trusted');
});

// Hand-built structures through the real analysis and walking passes
const part = (id, family, x) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3, mask: 15, roof: false }), id, x, y: 0, z: 0, rot: 0 });
const ROW = [part(1, 'housing', 0), part(2, 'studio', 2)];
function wantOf(id, home, extra) {
  const resident = { id: 'a', name: 'Test', looks: 1, needs: [], wants: [{ id }], hates: [], dream: null, ...extra };
  const results = { services: {}, analysis: analyze(ROW), walking: walkingNetwork(ROW), lights: { sources: [], cells: [] } };
  return evaluateResidents(ROW, results, [resident], { a: home })[0].wants[0];
}

test('stay and move: by kind of home in the Arcology, by the start home in a puzzle', () => {
  assert.deepEqual(wantOf('stay', 2, { start: null, homeFamily: 'studio' }), { id: 'stay', met: true, reason: 'same-kind' });
  assert.deepEqual(wantOf('stay', 1, { start: null, homeFamily: 'studio' }), { id: 'stay', met: false, reason: 'other-kind' });
  assert.deepEqual(wantOf('move', 1, { start: null, homeFamily: 'studio' }), { id: 'move', met: true, reason: 'other-kind' });
  assert.deepEqual(wantOf('move', 2, { start: null, homeFamily: 'studio' }), { id: 'move', met: false, reason: 'same-kind' });
  assert.equal(wantOf('stay', 2, { start: 1, homeFamily: 'studio' }).reason, 'moved', 'a puzzle start wins');
  assert.equal(wantOf('stay', 1, { start: 1 }).met, true);
  assert.equal(wantOf('stay', 2, { start: null }).met, false, 'no puzzle home known: as before');
});

test('the record keeps a puzzle home only when it names a home', () => {
  const base = rollResident(5, 'r1', { amenities: [], others: [], names: [] });
  assert.equal(residentRecord({ ...base, homeFamily: 'studio' }, null).homeFamily, 'studio');
  assert.equal(residentRecord({ ...base, homeFamily: 'smokestack' }, null).homeFamily, undefined);
});

test('the Arcology scores stay by the puzzle home through the live puzzle path', () => {
  const seed = starterSeed(2, '2026-12-03');
  const plan = starterPlan(seed);
  const base = residentRecord(rollResident(seed + 3, residentKey(21), { amenities: [], others: [], names: [] }), null);
  const probe = arcologyPuzzle({ seed, groups: [], residents: [] });
  const homes = layoutModules(probe, planLayout(plan)).filter((instance) => residentCapacity(instance) > 0);
  assert.ok(homes.length > 0);
  const scoreIn = (family) => {
    const record = { ...base, wants: [{ id: 'stay' }], start: null, homeFamily: family };
    const puzzle = arcologyPuzzle({ seed, groups: [], residents: [record] });
    return scorePuzzleLayout(puzzle, planLayout({ ...plan, residents: { [record.id]: homes[0].id } })).evaluations[0].wants.find((want) => want.id === 'stay');
  };
  assert.equal(scoreIn(homes[0].family).met, true, `lives in a ${homes[0].family} again`);
  assert.equal(scoreIn(homes[0].family === 'studio' ? 'housing' : 'studio').met, false);
});

test('signing stores the puzzle home in its own column, never in the record', () => {
  const rolls = { residents: [{ id: 'r1', offered: true, rarity: 'common', perk: null, temperament: 'threshold' }, { id: 'r2', offered: true, rarity: 'common', perk: null, temperament: 'threshold' }] };
  const puzzle = { ...PUZZLE, residents: [{ ...rollResident(8, 'r1', { amenities: [], others: [], names: [] }), start: 1 }, { ...rollResident(9, 'r2', { amenities: [], others: [], names: [] }), start: null }] };
  const offers = offerRecords(puzzle, rolls, { ...LAYOUT, residents: { r1: PIECE_ID_BASE, r2: null } });
  assert.equal(offers.r1.homeFamily, 'studio');
  assert.equal(offers.r2.homeFamily, null);
  const bound = offerRow(4, rolls, offers, 'r1', 10, 'daily:2026-12-17');
  assert.equal(INSERT_RESIDENT_SQL.match(/\?\d+/g).length, bound.length);
  assert.match(INSERT_RESIDENT_SQL, /perks, home_family, likes\)/);
  assert.equal(bound[FAMILY_AT], 'studio');
  assert.equal(JSON.parse(bound[1]).homeFamily, undefined);
  assert.equal(offerRow(4, rolls, offers, 'r2', 10, 'daily:2026-12-17')[FAMILY_AT], fallbackHome(puzzle.residents[1].looks), 'unknown: the coin flip, stored');
  const { homeFamily, ...older } = offers.r1;
  assert.equal(offerRow(4, rolls, { r1: older }, 'r1', 10, 'daily:2026-12-17', 'housing')[FAMILY_AT], 'housing', 'an older offer takes the looked-up home');
  const row = { id: 1, data: bound[1], seed: bound[2], rarity: 'common', source: 'daily', perk: null, perks: null, status: 'collection', acquired: 10, likes: null, temperament: 'threshold' };
  assert.equal(ownedResidentView({ ...row, home_family: 'studio' }).record.homeFamily, 'studio');
  assert.equal(ownedResidentView({ ...row, home_family: null }).record.homeFamily, fallbackHome(bound[2]), 'not backfilled yet: the same coin flip');
});

test('backfill: the Daily file and filed layout where known, else the coin flip', () => {
  const date = readdirSync(new URL('../puzzles/', import.meta.url)).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort()[0].slice(0, 10);
  const daily = parsePuzzle(readFileSync(new URL(`../puzzles/${date}.json`, import.meta.url), 'utf8'));
  const started = daily.residents.find((resident) => Number.isInteger(resident.start));
  const startFamily = daily.site.find((instance) => instance.id === started.start).family;
  const rows = [
    { id: 1, user_id: 7, seed: 41, origin: `daily:${date}`, data: JSON.stringify({ id: started.id, name: 'A' }) },
    { id: 2, user_id: 7, seed: 42, origin: 'legacy:1', data: JSON.stringify({ id: 'r1', name: 'B' }) },
    { id: 3, user_id: 7, seed: 43, origin: 'daily:2020-01-01', data: JSON.stringify({ id: 'r1', name: 'C' }) },
  ];
  const homes = homeRows(rows, () => null);
  assert.deepEqual(homes.map((row) => row.how), ['puzzle', 'coin flip', 'coin flip']);
  assert.equal(homes[0].family, startFamily, 'no filed layout: their start home');
  assert.equal(homes[1].family, fallbackHome(42));
  assert.equal(fillSql([homes[1]]), `UPDATE owned_residents SET home_family = '${fallbackHome(42)}' WHERE id = 2 AND home_family IS NULL;`);
});
