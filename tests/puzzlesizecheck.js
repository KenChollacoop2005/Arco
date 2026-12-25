import assert from 'node:assert/strict';
import { PUZZLE_SITE, PUZZLE_TRAY_PIECES, PUZZLE_DECOYS, PUZZLE_WEEK, PUZZLE_RESIDENTS, BRIDGE_FAMILIES } from '../js/config.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { overCaps, capCounts, puzzleParts, weekIndex } from '../js/core/puzzlecaps.js';
import { datesFrom } from '../js/core/daily.js';
import { traitsOf, hateRange } from '../js/core/residents.js';
import { FAMILIES } from '../js/core/catalog.js';
import { savedPuzzle } from './puzzlefixtures.js';

export const FIRST_DAY = '2027-01-04'; // a Monday, so every weekday comes up evenly

// Generates one puzzle a day from first and checks caps, sizes, the ramp and par
export function checkPuzzles(count, first = FIRST_DAY) {
  for (const date of datesFrom(first, count)) {
    const puzzle = savedPuzzle(`size-${date}`, { date });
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
    // The ramp: hates in the week's range plus the rarity's extra hates (Ken, Run F4M round 2), no dream when its chance is 0, at least one when it is 1
    for (const resident of puzzle.residents) {
      const [fewest, most] = hateRange(week, resident.rarity);
      assert.ok(resident.hates.length >= fewest && resident.hates.length <= most, `${name} ${resident.id} hates`);
    }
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
}
