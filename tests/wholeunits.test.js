import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLE_UNIT_SCALE, DEMAND_PER_MODULE, POWER_DEMAND, POWER_SUPPLY } from '../js/config.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { planServices } from '../js/core/services.js';
import { structureMounts } from '../js/core/mounts.js';
import { portCard } from '../js/core/portcard.js';
import { playablePort } from '../js/core/portview.js';
import { unitScaleFor, NO_SCALE, shownUnits } from '../js/core/units.js';
import { BASICS_PUZZLE } from '../js/tutorial/basicspuzzle.js';

const part = (id, family, x, y) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false }), id, x, y, z: 0, rot: 0 });
const fact = (card, key) => card.facts.find((entry) => entry.key === key);

test('whole units: Infinite, the tutorial and Dailies after today; today, past Dailies and the Arcology keep solver units', () => {
  assert.equal(unitScaleFor({ date: '2026-12-16' }), NO_SCALE);
  assert.equal(unitScaleFor({ date: '2026-11-19' }), NO_SCALE);
  assert.equal(unitScaleFor({ date: '2026-12-17' }), PUZZLE_UNIT_SCALE);
  assert.equal(unitScaleFor({ seed: 'k7m2qp', effects: { residents: {} } }), PUZZLE_UNIT_SCALE);
  assert.equal(unitScaleFor({ id: 'arcology', effects: { arcology: true } }), NO_SCALE);
  assert.equal(unitScaleFor(BASICS_PUZZLE), PUZZLE_UNIT_SCALE);
  assert.equal(unitScaleFor(null), NO_SCALE);
});

test('a housing unit shows 1 water and 1 power in whole units', () => {
  assert.equal(shownUnits(DEMAND_PER_MODULE.housing, 'water', PUZZLE_UNIT_SCALE), 1);
  assert.equal(shownUnits(POWER_DEMAND.housing, 'power', PUZZLE_UNIT_SCALE), 1);
});

test('port cards scale demand and supply together, and leave reach in cells', () => {
  const modules = [part(1, 'generator', 0, 0), part(2, 'housing', 3, 0)];
  const services = planServices(modules, 'card');
  const ports = structureMounts(modules).filter(playablePort);
  const source = ports.find((port) => port.module === 1 && port.type === 'power');
  const home = ports.find((port) => port.module === 2 && port.type === 'power');
  const plain = portCard(source, { modules, services });
  const whole = portCard(source, { modules, services, scale: PUZZLE_UNIT_SCALE });
  assert.equal(fact(whole, 'supply').value, fact(plain, 'supply').value * PUZZLE_UNIT_SCALE.power);
  assert.equal(fact(whole, 'reach').value, POWER_SUPPLY.generator[1]);
  assert.equal(fact(portCard(home, { modules, services, scale: PUZZLE_UNIT_SCALE }), 'demand').value, 1);
});
