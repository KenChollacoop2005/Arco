import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { frameFor, FRAME_STYLES } from '../js/core/frames.js';
import { residentRecord, parseResident } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';
import { usernameProblem } from '../js/core/username.js';
import { introLines, capsDate, weekLine } from '../js/ui/puzzleintro.js';
import { datesToWrite } from '../tools/gen-dailies.js';
import { PUZZLE_WEEK, PUZZLE_DIFFICULTY } from '../js/config.js';

const person = (seed) => residentRecord(rollResident(seed, `s${seed}`, { amenities: [], others: [], names: [], start: null }), null);

// Ken, Run F4E: a plain Common gives no frame at all; an event Common keeps the old plain frame for now; Rare and up a plain frame in their colour
test('frames: no frame for a plain Common and anything unknown; the plain common frame for an event Common; Rare and up a plain frame in their colour', () => {
  assert.deepEqual(Object.keys(FRAME_STYLES), ['common', 'rare', 'landmark', 'exotic']);
  const plain = { id: 'common', rarity: 'common', colour: 'var(--hairline)', ornament: 'none', itemMotif: 'none', eventMark: 'none' };
  const none = { ...plain, id: 'none', colour: 'transparent' };
  for (const resident of [null, {}, person(2), { looks: 4 }, { rarity: 'mythic' }]) assert.deepEqual(frameFor(resident), none);
  assert.deepEqual(frameFor({ rarity: 'common', event: 'launch' }), plain, 'event Commons are decided later');
  for (const rarity of ['rare', 'landmark', 'exotic']) {
    assert.deepEqual(frameFor({ rarity, event: 'launch', heldItem: 'kettle' }), { ...plain, id: rarity, rarity, colour: `var(--resident-${rarity})` }, rarity);
  }
});

test('residents carry optional rarity, event and held item; common and blanks are left out', () => {
  const base = person(3);
  assert.equal('rarity' in base, false);
  const rare = parseResident({ ...base, rarity: 'rare', event: 'launch', heldItem: 'kettle', updated: 9 });
  assert.deepEqual([rare.rarity, rare.event, rare.heldItem, rare.updated], ['rare', 'launch', 'kettle', 9]);
  const plain = parseResident({ ...base, rarity: 'common', event: null, heldItem: '', updated: -1 });
  assert.deepEqual(plain, parseResident(base));
  assert.equal(parseResident({ ...base, rarity: 'mythic', event: 'x'.repeat(41) }).rarity, undefined);
});

test('usernames on the site follow the server rule', () => {
  for (const name of [':D', '<3', '<img>', 'Ana_B']) assert.equal(usernameProblem(name), null, name);
  for (const name of ['a', 'a b', 'a#b', 'émile', '::']) assert.equal(usernameProblem(name), 'bad-username', name);
});

test('usernames are only ever set as text: no HTML strings anywhere in the page code', () => {
  const files = (dir) => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(`${dir}${entry.name}/`) : entry.name.endsWith('.js') ? [`${dir}${entry.name}`] : []));
  for (const file of files('../js/')) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, file);
  }
  const account = readFileSync(new URL('../js/ui/account.js', import.meta.url), 'utf8');
  assert.match(account, /node\('strong', 'account-name', user\.username\)/);
  const board = readFileSync(new URL('../js/ui/board.js', import.meta.url), 'utf8');
  assert.match(board, /node\('span', 'board-name', row\.username\)/);
  assert.match(board, /element\.textContent = text/);
});

test('puzzle info card: date in caps, the seed, weekday, difficulty and residents, then a description', () => {
  assert.equal(capsDate('2026-11-29'), 'NOV 29 2026');
  assert.equal(PUZZLE_DIFFICULTY.length, PUZZLE_WEEK.length);
  const puzzle = { seed: 'arco-2026-11-29', week: 6, residents: [{}, {}, {}] };
  assert.deepEqual(introLines({ kind: 'daily', date: '2026-11-29', puzzle }), { title: 'NOV 29 2026', seed: 'Seed arco-2026-11-29', line: 'SUNDAY · HARD · 3 RESIDENTS', description: null });
  const infinite = introLines({ kind: 'infinite', seed: 'k2x9', puzzle: { ...puzzle, week: 3, residents: [{}, {}], description: '  Two towers and a stream.  ' } });
  assert.deepEqual(infinite, { title: 'INFINITE', seed: 'Seed k2x9', line: 'PLAYS AS THURSDAY · MEDIUM · 2 RESIDENTS', description: 'Two towers and a stream.' });
  assert.equal(weekLine({ week: 0, residents: [{}, {}] }), 'MONDAY · EASY · 2 RESIDENTS');
});

test('gen-dailies writes only days after today (Eastern) through the given date', () => {
  assert.deepEqual(datesToWrite('2026-12-02', '2026-11-29'), ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(datesToWrite('2026-11-29', '2026-11-29'), [], 'today is never written');
  assert.deepEqual(datesToWrite('2026-11-01', '2026-11-29'), []);
  assert.deepEqual(datesToWrite('2027-01-01', '2026-12-31'), ['2027-01-01']);
  assert.throws(() => datesToWrite('2026-13-40', '2026-11-29'), /bad --through/);
  const files = readdirSync(new URL('../puzzles/', import.meta.url)).filter((name) => name.endsWith('.json')).sort();
  // Ken, Run E1: dailies extended through Feb 28, 2027
  assert.equal(files.at(-1), '2027-02-28.json');
  assert.equal(files.length, 102, 'Nov 19 2026 through Feb 28 2027, no gaps');
  files.forEach((name, index) => assert.equal(name, `${new Date(Date.parse('2026-11-19T00:00:00Z') + index * 86400000).toISOString().slice(0, 10)}.json`));
});
