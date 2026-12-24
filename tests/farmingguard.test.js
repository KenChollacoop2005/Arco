import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { generate, openingOptions } from '../js/core/generator.js';
import { buildRecipe } from '../js/core/recipes.js';
import { parsePuzzle } from '../js/core/daily.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';

// Farming stays in the Arcology: Sandbox output and Daily scores are pinned to before Run G1 (commit e09b0b6)
const SEEDS = ['arco', 'habitat', 'nakagin', 'k7m2qp', 'barbican', 'trellick', 'x9', 'blacksburg'];
const PAST_DAILY = '2026-12-18'; // a past Daily, never changed again, with no home spanning floors (Run M9)
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const pinned = (result) => [result.hash, digest(result.modules), digest(result.modules.map((instance) => buildRecipe(instance, 0.2).ops))];
// Structure hash, modules and recipe ops per run, taken at e09b0b6; runs with arches re-measured in Run H1, drawn ops again in Run H3 (round pipes, arch looks, approved)
const BEFORE = {
  'arco:unit': ['4ac42032a690ee71', '9adedded5bb0e773', '7550598c80446653'],
  'arco:block': ['23c9680f4b5af7f8', 'df292b16bdd52681', '268ba0d263f1edb0'],
  'arco:mega': ['9c179b482d9735ff', '5acf9756b3ce2bf8', '8757cf58e4f96bb5'],
  'arco:opening': ['1482ac03d6873983', 'adc84c794ab191a0', '8f27763837af900b'],
  'habitat:unit': ['b6dddc3f139c9ec2', 'e7cd08012e332165', 'cf00accac78b5323'],
  'habitat:block': ['1777c43f5b800bc6', '182fd82498cc8f1c', 'd7d78f0192981c3c'],
  'habitat:mega': ['6141582a94316952', '879c8186abf4d679', 'ed48df7081ef8de7'],
  'habitat:opening': ['e6034510dfe97fd5', '44c4cc5cb9f8f6ac', '44c02f9dd0944757'],
  'nakagin:unit': ['40d8a1ff78db4212', 'e93e37f869983068', 'b895a25035f414c9'],
  'nakagin:block': ['bfe35e762a23ced8', '08121f1b04e176b2', '88ebf8b35842e0dc'],
  'nakagin:mega': ['70d9bbecf93c8bd4', 'a20d412c4592c243', 'acc2016f2d312f42'],
  'nakagin:opening': ['2122de1cd91e3210', '478f258d1fac7c5a', 'bae4dc32e982f01f'],
  'k7m2qp:unit': ['9523552856326e15', 'b64f44723398e299', '3442837e296a6648'],
  'k7m2qp:block': ['0acdd06908ae70c2', '1de343ead4a1c27d', '8b345f218815d5aa'],
  'k7m2qp:mega': ['151ff3b7a48434e1', '286803d484ae6bf0', '2d1e6cdce0dc84e6'],
  'k7m2qp:opening': ['af06352038b93756', '3a79d85985f5d4a3', '28bda9ac893a7a7b'],
  'barbican:unit': ['a9cf88760da69c59', 'dfed419a56ac6b3e', '9b4aeabd24bb31e8'],
  'barbican:block': ['921a2aaef0a2f0e8', '52ab8ff25f978c1b', '2dea93d18b90d380'],
  'barbican:mega': ['c64100f7b9cc0b21', '28363d6937890e25', '3650fc566113a35b'],
  'barbican:opening': ['91bdf11d2cd14b76', 'bb066be4dd40a31f', '7cf5e79b6481caf8'],
  'trellick:unit': ['65edd8c147092f84', '8e44b75777c848a9', 'dbfcb29099355ffb'],
  'trellick:block': ['0f4a2b0c60cd0a40', '6f388a011066c334', '576c650d7d247620'],
  'trellick:mega': ['391b1d2fc120684a', '447c9d1e00c3e542', 'b7c36374909ba892'],
  'trellick:opening': ['087cebfc2771ad34', '81ac44e5867f9156', '9fb026d9255d1a62'],
  'x9:unit': ['6be15297f2347ab2', 'e9565e553b435187', '2cd256e89bf88597'],
  'x9:block': ['633709e313282fff', 'c44c19769569c86a', '31668e27e7c17549'],
  'x9:mega': ['86fe5c74cbaff009', 'cee71c809b6956d5', '14aef3a3a269b8e4'],
  'x9:opening': ['e9f2be1da3ad5210', '35a55fc092feab8e', 'f89181060a340feb'],
  'blacksburg:unit': ['129d451ac9d0d82d', 'd39e48bf971f046a', '7fc369d50f2fae37'],
  'blacksburg:block': ['64c41e9a59ece9a3', '7c7eb7324f95792b', '112b1edb83c2f3e8'],
  'blacksburg:mega': ['1ea91916a1cc23b8', 'f46f6013f1c3a650', '50f5842e8213376b'],
  'blacksburg:opening': ['1484585d1dbf5939', 'c86db811660f22eb', '8ef12c946c89c607'],
};

test('Sandbox generation and its geometry are exactly as before farming', () => {
  for (const [index, seed] of SEEDS.entries()) {
    for (const scale of ['unit', 'block', 'mega']) {
      const result = generate({ seed, scale, density: index % 3, height: (index + 1) % 3, daring: (index + 2) % 3, theme: index % 3 });
      assert.deepEqual(pinned(result), BEFORE[`${seed}:${scale}`], `${seed} ${scale}`);
    }
    assert.deepEqual(pinned(generate(openingOptions(seed))), BEFORE[`${seed}:opening`], `${seed} opening`);
  }
});

test('a past Daily par scores the same points', () => {
  const puzzle = parsePuzzle(readFileSync(new URL(`../puzzles/${PAST_DAILY}.json`, import.meta.url), 'utf8'));
  const scored = scorePuzzleLayout(puzzle, puzzle.par.layout);
  assert.equal(scored.valid, true);
  assert.equal(scored.score.points, puzzle.par.points);
});
