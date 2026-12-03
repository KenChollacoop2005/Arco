import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DAILY_RARITY_ODDS, DAILY_RARITY_HARD_FACTOR, PUZZLE_WEEK, RARITY_EXTRAS, DEMANDING_DREAM_FLOORS } from '../js/config.js';
import { residentRarity, dailyRarityOdds, rarityOf } from '../js/core/rarity.js';
import { rollResident } from '../js/core/residents.js';
import { dailyId, datesFrom, parsePuzzle } from '../js/core/daily.js';
import { weekIndex } from '../js/core/puzzlecaps.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const LAST_FIXED = '2026-12-03'; // today when the 0.4 rarity rule came in: this and earlier keep their files
const SAMPLE_DAYS = 14000; // days sampled, 2000 of each weekday
const IDS = ['r1', 'r2', 'r3', 'r4']; // resident ids a Daily can have
const SIGMAS = 4; // allowed spread around the expected count

// Rarity counts per weekday over many future dates, by the Daily seeds
function sample() {
  const days = Array.from({ length: PUZZLE_WEEK.length }, () => ({ rolls: 0, rare: 0, landmark: 0, exotic: 0 }));
  for (const date of datesFrom('2027-03-01', SAMPLE_DAYS)) {
    const week = weekIndex(date);
    for (const id of IDS) {
      const rarity = residentRarity(dailyId(date), id, week);
      days[week].rolls += 1;
      if (rarity !== 'common') days[week][rarity] += 1;
    }
  }
  return days;
}
const days = sample();
const within = (count, rolls, odds, label) => {
  const expected = rolls * odds;
  const spread = SIGMAS * Math.sqrt(rolls * odds * (1 - odds));
  assert.ok(Math.abs(count - expected) <= spread, `${label}: ${count} against ${expected.toFixed(1)} plus or minus ${spread.toFixed(1)}`);
};

test('Daily rarity odds: the easiest day matches the config, the hardest is the hard factor times them, smooth between', () => {
  assert.deepEqual(dailyRarityOdds(0), DAILY_RARITY_ODDS);
  const hardest = dailyRarityOdds(PUZZLE_WEEK.length - 1);
  for (const [rarity, odds] of Object.entries(DAILY_RARITY_ODDS)) assert.ok(Math.abs(hardest[rarity] - odds * DAILY_RARITY_HARD_FACTOR) < 1e-12, rarity);
  for (let week = 1; week < PUZZLE_WEEK.length; week++) assert.ok(dailyRarityOdds(week).rare > dailyRarityOdds(week - 1).rare, `weekday ${week} rises`);
});

test('sampled Daily seeds hit the odds on every weekday, and the rise from Monday to Sunday is the hard factor', () => {
  for (const [week, day] of days.entries()) {
    const odds = dailyRarityOdds(week);
    within(day.rare, day.rolls, odds.rare, `weekday ${week} rare`);
    within(day.landmark, day.rolls, odds.landmark, `weekday ${week} landmark`);
  }
  const all = days.reduce((sum, day) => sum + day.rolls, 0);
  const exotic = days.reduce((sum, day) => sum + day.exotic, 0);
  const meanExotic = days.reduce((sum, day, week) => sum + day.rolls * dailyRarityOdds(week).exotic, 0) / all;
  within(exotic, all, meanExotic, 'exotic over all days');
  const share = (day) => (day.rare + day.landmark + day.exotic) / day.rolls;
  const rise = share(days[PUZZLE_WEEK.length - 1]) / share(days[0]);
  assert.ok(Math.abs(rise - DAILY_RARITY_HARD_FACTOR) < 0.12, `Sunday over Monday ${rise.toFixed(3)}`);
});

test('rarity adds to the base roll on its own stream: a Common rolls exactly as before', () => {
  const setup = { amenities: ['clinic', 'gym'], others: ['r2', 'r3'], names: [], start: null, hates: [0, 1], dream: 0.3 };
  let exact = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const plain = rollResident(seed, 'r1', setup);
    assert.deepEqual(rollResident(seed, 'r1', { ...setup, rarity: 'common' }), plain);
    for (const rarity of ['rare', 'landmark', 'exotic']) {
      const rare = rollResident(seed, 'r1', { ...setup, rarity });
      const extra = RARITY_EXTRAS[rarity];
      assert.equal(rare.rarity, rarity);
      assert.deepEqual([rare.name, rare.looks], [plain.name, plain.looks]);
      assert.deepEqual(rare.wants.slice(0, plain.wants.length), plain.wants, 'base wants kept');
      assert.deepEqual(rare.hates.slice(0, plain.hates.length), plain.hates, 'base hates kept');
      assert.ok(rare.wants.length <= plain.wants.length + extra.wants && rare.hates.length <= plain.hates.length + extra.hates);
      if (rare.wants.length === plain.wants.length + extra.wants && rare.hates.length === plain.hates.length + extra.hates) exact += 1;
      if (extra.dream) {
        assert.equal(rare.dream.id, 'tall');
        assert.ok(rare.dream.floors >= DEMANDING_DREAM_FLOORS[0] && rare.dream.floors <= DEMANDING_DREAM_FLOORS[1]);
      } else assert.deepEqual(rare.dream, plain.dream);
    }
  }
  assert.ok(exact >= 170, `${exact} of 180 rolls got every extra trait`);
});

test('regenerated dailies carry their seed\'s rarity; today\'s and past files have none and read as Common', () => {
  const files = readdirSync(PUZZLES).filter((file) => file.endsWith('.json')).sort();
  let future = 0;
  for (const file of files) {
    const puzzle = parsePuzzle(readFileSync(new URL(file, PUZZLES), 'utf8'));
    const date = file.slice(0, 10);
    if (date <= LAST_FIXED) {
      assert.ok(puzzle.residents.every((resident) => resident.rarity === undefined && rarityOf(resident) === 'common'), file);
      continue;
    }
    future += 1;
    for (const resident of puzzle.residents) assert.equal(rarityOf(resident), residentRarity(puzzle.seed, resident.id, puzzle.week), `${file} ${resident.id}`);
  }
  assert.ok(future > 0);
});
