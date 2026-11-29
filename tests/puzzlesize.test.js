import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLE_SITE, PUZZLE_TRAY_PIECES, PUZZLE_DECOYS, PUZZLE_WEEK, PUZZLE_RESIDENTS, PUZZLE_CAPS, BRIDGE_FAMILIES } from '../js/config.js';
import { generatePuzzle, scorePuzzleLayout } from '../js/core/puzzle.js';
import { overCaps, capCounts, capLimit, puzzleParts, weekIndex, capKinds } from '../js/core/puzzlecaps.js';
import { datesFrom } from '../js/core/daily.js';
import { traitsOf } from '../js/core/residents.js';
import { FAMILIES } from '../js/core/catalog.js';

const PUZZLES = 200; // generated puzzles checked, one per day
const FIRST_DAY = '2027-01-04'; // a Monday, so every weekday comes up evenly

test('the weekly ramp: Monday 2 residents, no hates or dream; Sunday 4, more hates and a dream', () => {
  assert.equal(PUZZLE_WEEK.length, 7);
  assert.deepEqual(PUZZLE_WEEK[0], { residents: 2, hates: [0, 0], dream: 0 });
  assert.equal(PUZZLE_WEEK[6].residents, 4);
  assert.equal(PUZZLE_WEEK[6].dream, 1);
  for (let day = 1; day < 7; day++) {
    assert.ok(PUZZLE_WEEK[day].residents >= PUZZLE_WEEK[day - 1].residents, `residents rise by day ${day}`);
    assert.ok(PUZZLE_WEEK[day].hates[1] >= PUZZLE_WEEK[day - 1].hates[1], `hates rise by day ${day}`);
    assert.ok(PUZZLE_WEEK[day].dream >= PUZZLE_WEEK[day - 1].dream, `dreams rise by day ${day}`);
  }
  assert.deepEqual(['2027-01-04', '2027-01-09', '2027-01-10'].map(weekIndex), [0, 5, 6]);
});

test('cap kinds and limits by hand', () => {
  assert.deepEqual(capKinds({ family: 'pumproom' }), ['pump', 'pumproom']);
  assert.deepEqual(capKinds({ family: 'generator' }), ['power', 'generator', 'industrial']);
  assert.deepEqual(capKinds({ family: 'housing', jb: 1 }), ['relay']);
  assert.deepEqual(capKinds({ family: 'antenna', bc: 1 }), ['light']);
  assert.deepEqual([2, 3, 4].map((residents) => capLimit('water', residents)), [3, 4, 4]);
  assert.deepEqual([2, 4].map((residents) => capLimit('utility', residents)), [6, 8]);
  assert.deepEqual(overCaps([{ family: 'pumproom' }, { family: 'pumproom' }], 2), ['pumproom']);
  assert.equal(PUZZLE_CAPS.amenity.max, 2);
});

test(`${PUZZLES} generated puzzles keep every cap, size and the ramp, and par meets every need`, () => {
  for (const date of datesFrom(FIRST_DAY, PUZZLES)) {
    const puzzle = generatePuzzle(`size-${date}`, { date });
    const name = `${date} ${puzzle.seed}`;
    const week = PUZZLE_WEEK[weekIndex(date)];
    const residents = puzzle.residents.length;
    // Sizes
    assert.equal(puzzle.week, weekIndex(date), name);
    assert.equal(residents, week.residents, `${name} residents`);
    assert.ok(residents >= PUZZLE_RESIDENTS[0] && residents <= PUZZLE_RESIDENTS[1], `${name} residents`);
    assert.ok(puzzle.site.length >= PUZZLE_SITE[0] && puzzle.site.length <= PUZZLE_SITE[1], `${name} site ${puzzle.site.length}`);
    const trayPieces = puzzle.tray.reduce((sum, entry) => sum + entry.count, 0);
    assert.ok(trayPieces >= PUZZLE_TRAY_PIECES[0] && trayPieces <= PUZZLE_TRAY_PIECES[1], `${name} tray ${trayPieces}`);
    assert.ok(puzzle.decoys >= PUZZLE_DECOYS[0] && puzzle.decoys <= PUZZLE_DECOYS[1], `${name} decoys ${puzzle.decoys}`);
    // Caps over site and tray
    const parts = puzzleParts(puzzle);
    assert.deepEqual(overCaps(parts, residents), [], `${name} caps ${JSON.stringify(capCounts(parts))}`);
    // The ramp: hates in the week's range, no dream when its chance is 0, at least one when it is 1
    for (const resident of puzzle.residents) assert.ok(resident.hates.length >= week.hates[0] && resident.hates.length <= week.hates[1], `${name} ${resident.id} hates`);
    if (week.dream === 0) assert.ok(puzzle.residents.every((resident) => !resident.dream), `${name} no dream`);
    if (week.dream === 1) assert.ok(puzzle.residents.some((resident) => resident.dream), `${name} a dream`);
    // Everything a trait names is there, and amenities only where a trait names them
    const families = new Set(parts.map((instance) => instance.family));
    const named = new Set();
    for (const resident of puzzle.residents) {
      for (const trait of traitsOf(resident)) {
        const tagText = `${trait.kind}:${trait.id}`;
        if (tagText === 'want:amenity') {
          named.add(trait.type);
          assert.ok([...families].some((id) => FAMILIES[id].amenity === trait.type), `${name} ${trait.type}`);
        }
        if (tagText === 'dream:market') named.add('market');
        if (tagText === 'want:lit' || tagText === 'hate:dark') assert.ok(families.has('lamppost') || families.has('floodlight'), `${name} light`);
        if (tagText === 'dream:market' || tagText === 'dream:garden') assert.ok(families.has(trait.id), `${name} ${trait.id}`);
        if (tagText === 'dream:bridge') assert.ok(BRIDGE_FAMILIES.some((id) => families.has(id)), `${name} bridge`);
      }
    }
    for (const id of families) if (FAMILIES[id].amenity) assert.ok(named.has(FAMILIES[id].amenity), `${name} unnamed amenity ${id}`);
    // Par scores as stated and meets every need
    const par = scorePuzzleLayout(puzzle, puzzle.par.layout);
    assert.equal(par.score.points, puzzle.par.points, `${name} par`);
    for (const result of par.evaluations) assert.ok(result.home !== null && result.needs.every((need) => need.met), `${name} ${result.id} needs`);
  }
});
