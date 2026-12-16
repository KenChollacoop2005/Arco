import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { arcologyPuzzle, arcologyPlinth, basicById, planLayout, effectsSpec } from '../js/core/arcology.js';
import { setPlinth } from '../js/core/grid.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { evaluateResidents, structureResults } from '../js/core/residents.js';

// Ken, Run T6B2: a planter on the roof did not meet "A garden on the roof"
const dreamer = { id: 'o1', name: 'Ana Roof', rarity: 'common', needs: ['water', 'power'], wants: [], hates: [], dream: { id: 'garden' } };
const owned = { o1: { rarity: 'common', status: 'arcology', perks: null, notice: false } };
const piece = (id, cell, rot = 0) => ({ key: basicById(id).key, cell, rot });
const planOf = (extra) => ({ pieces: [piece('studio', [3, 3, 0]), ...extra], residents: { o1: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {}, core: [0, 0] });
const dreamIn = (plan, effects) => {
  const puzzle = arcologyPuzzle({ seed: 1, groups: [], residents: [dreamer], effects });
  const scored = scorePuzzleLayout(puzzle, planLayout(plan), { par: 0 });
  assert.equal(scored.valid, true, JSON.stringify(scored.problems));
  return scored.evaluations[0].dream;
};

test('roof garden: a planter or hydroponic on the home\'s roof meets the dream in the Arcology', () => {
  setPlinth(arcologyPlinth());
  try {
    const effects = effectsSpec([], owned, []);
    for (const id of ['farm', 'hydro', 'hydrofull']) {
      const dream = dreamIn(planOf([piece(id, [3, 3, 1])]), effects);
      assert.deepEqual([dream.met, dream.reason], [true, 'roof-garden'], `${basicById(id).id} on the roof`);
    }
    assert.equal(dreamIn(planOf([]), effects).met, false, 'no roof garden');
    // On the ground beside the home is not on a roof
    assert.equal(dreamIn(planOf([piece('plot', [4, 3, 0])]), effects).met, false, 'a farm plot on the ground');
  } finally {
    setPlinth(null);
  }
});

test('roof garden: the Daily (no effects) keeps gardens only', () => {
  setPlinth(arcologyPlinth());
  try {
    const plan = planOf([piece('farm', [3, 3, 1])]);
    assert.equal(dreamIn(plan, null).met, false, 'a planter is not a garden in the Daily');
    // The garden piece still counts with or without effects
    const home = { id: 1, family: 'studio', fp: '1x1', h: 1, x: 3, y: 3, z: 0, rot: 0, seed: 4102 };
    const garden = { id: 2, family: 'garden', fp: '1x1', h: 1, x: 3, y: 3, z: 1, rot: 0, seed: 9 };
    const results = structureResults([home, garden], 'roof', { water: {}, power: {} });
    for (const effects of [null, { sunlit: [], residents: {}, lit: [], rarities: {}, farms: null, extra: { water: {}, power: {} } }]) {
      const [evaluation] = evaluateResidents([home, garden], results, [dreamer], { o1: 1 }, effects);
      assert.equal(evaluation.dream.met, true, effects ? 'garden with effects' : 'garden in the Daily');
    }
  } finally {
    setPlinth(null);
  }
});
