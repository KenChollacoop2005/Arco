import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_MID_SUPPLY, ARCOLOGY_HIGH_SUPPLY, PIECE_ID_BASE, SOLAR_FLOOR_SUPPLY, TURBINE_FLOOR_SUPPLY } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { powerRole, floorSupply } from '../js/core/power.js';
import { arcologyHeightShare } from '../js/core/fx.js';

const arc = { supply: { water: ARCOLOGY_WATER_SUPPLY, power: ARCOLOGY_POWER_SUPPLY }, slot: { water: 1, power: 1 } };
const at = (variant, z, ruled = true) => ({ ...variant, id: PIECE_ID_BASE, x: 0, y: 0, z, rot: 0, ...(ruled ? { fx: { arc, power: 0, budget: 0 } } : {}) });
const owned = (family) => ({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false });
const quarterDown = (value) => Math.floor(value * 4 + 1e-9) / 4;

// Ken, Run T6B: +10% of the piece's own output per floor above the plinth, at most +50%, Arcology only
test('Arcology height bonus: a share of each solar and wind source\'s own output, capped at +50%', () => {
  const sources = [[basicById('scrapsolar').variant, ARCOLOGY_SCRAPPY_SUPPLY], [basicById('solararray').variant, ARCOLOGY_MID_SUPPLY], [owned('solar'), ARCOLOGY_POWER_SUPPLY.solar], [owned('turbine'), ARCOLOGY_POWER_SUPPLY.turbine]];
  for (const [variant, base] of sources) {
    for (let z = 0; z <= 8; z++) {
      const share = Math.min(0.5, 0.1 * z);
      assert.ok(Math.abs(arcologyHeightShare(at(variant, z)) - share) < 1e-9);
      assert.equal(powerRole(at(variant, z)).supply, quarterDown(base * (1 + share)), `${variant.family} ${base} on floor ${z + 1}`);
    }
  }
  assert.equal(powerRole(at(basicById('solararray').variant, 5)).supply, 4.5);
  assert.equal(powerRole(at(basicById('scrapsolar').variant, 5)).supply, 1.5);
  assert.ok(powerRole(at(basicById('solararray').variant, 3)).supply - ARCOLOGY_MID_SUPPLY > powerRole(at(basicById('scrapsolar').variant, 3)).supply - ARCOLOGY_SCRAPPY_SUPPLY, 'a higher tier gains more from the same height');
  assert.equal(powerRole(at(basicById('power').variant, 4)).supply, ARCOLOGY_HIGH_SUPPLY, 'the generator room has no height bonus');
});

test('puzzles keep the floor tables: solar and turbines outside the Arcology are unchanged', () => {
  for (let z = 0; z <= 8; z++) {
    assert.equal(powerRole(at(owned('solar'), z, false)).supply, floorSupply(SOLAR_FLOOR_SUPPLY, z + 1));
    assert.equal(powerRole(at(owned('turbine'), z, false)).supply, floorSupply(TURBINE_FLOOR_SUPPLY, z + 1));
  }
  assert.equal(powerRole(at(owned('solar'), 5, false)).supply, 1.5);
  assert.equal(powerRole(at(owned('turbine'), 2, false)).supply, 2);
});
