import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateResidents, wantedSupply, unitsText } from '../js/core/residents.js';
import { analyze } from '../js/core/analysis.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { planServices } from '../js/core/services.js';
import { portCard } from '../js/core/portcard.js';
import { structureMounts } from '../js/core/mounts.js';
import { playablePort } from '../js/core/portview.js';
import { exactUnits, shownUnits } from '../js/core/units.js';
import { EXTRA_SUPPLY, PUZZLE_UNIT_SCALE } from '../js/config.js';

// One 1-slot studio, Nathan wants extra water
const home = { id: 1, family: 'studio', fp: '1x1', h: 1, x: 0, y: 0, z: 0, rot: 0, seed: 1 };
const nathan = { id: 'nathan', needs: ['water', 'power'], wants: [{ id: 'water' }], hates: [], dream: null };
const effects = { sunlit: [], residents: {}, lit: [], rarities: {}, farms: null, extra: { water: {}, power: {} } };
const report = (received, demand) => ({ received, demand, status: received >= demand ? 'full' : received > 0 ? 'partial' : 'dry' });
const judgeWith = (water) => {
  const results = { services: { wires: [], water: { consumers: { 1: water } }, power: { consumers: { 1: report(1, 1) } } }, analysis: analyze([home]), walking: null, lights: { cells: [], sources: [] } };
  const [entry] = evaluateResidents([home], results, [nathan], { nathan: 1 }, effects);
  return { need: entry.needs.find((need) => need.id === 'water'), want: entry.wants[0] };
};

test('wanted supply: basic met, want short is amber and the want is not done', () => {
  const { need, want } = judgeWith(report(1, 1 + EXTRA_SUPPLY));
  assert.equal(need.met, true);
  assert.deepEqual([need.need, need.wanted, need.wantedGot, need.tone], [1, EXTRA_SUPPLY, 0, 'wanted']);
  assert.equal(want.met, false);
  assert.equal(wantedSupply(report(1, 1.5), 0.5).tone, 'wanted');
});

test('wanted supply: the total met is green and the want is done', () => {
  const { need, want } = judgeWith(report(1 + EXTRA_SUPPLY, 1 + EXTRA_SUPPLY));
  assert.deepEqual([need.met, need.wantedGot, need.tone], [true, EXTRA_SUPPLY, 'full']);
  assert.equal(want.met, true);
});

test('wanted supply: basic not met is red, need and want both short', () => {
  const { need, want } = judgeWith(report(0.5, 1 + EXTRA_SUPPLY));
  assert.deepEqual([need.met, need.wantedGot, need.tone], [false, 0, 'short']);
  assert.equal(want.met, false);
});

test('wanted supply: a resident without the want keeps the plain need', () => {
  const plain = { ...nathan, wants: [] };
  const results = { services: { wires: [], water: { consumers: { 1: report(1, 1) } }, power: { consumers: { 1: report(1, 1) } } }, analysis: analyze([home]), walking: null, lights: { cells: [], sources: [] } };
  const [entry] = evaluateResidents([home], results, [plain], { nathan: 1 }, effects);
  assert.equal(entry.needs[0].wanted, undefined);
  assert.equal(entry.needs[0].tone, undefined);
});

const part = (id, family, x, y) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false }), id, x, y, z: 0, rot: 0 });

test('wanted supply: the solver lets a home take its basic need plus the wanted extra', () => {
  const modules = [part(1, 'generator', 0, 0), part(2, 'housing', 3, 0)];
  const plain = planServices(modules, 'want').power.consumers[2];
  const wanted = planServices(modules, 'want', { extra: { power: { 2: EXTRA_SUPPLY } } }).power.consumers[2];
  assert.equal(wanted.demand, plain.demand + EXTRA_SUPPLY);
  assert.equal(wanted.received, wanted.demand, 'the extra arrives');
});

test('exact units: a +0.5 want shows 1.5, never 1 or 2', () => {
  assert.equal(exactUnits(1 + EXTRA_SUPPLY), 1.5);
  assert.equal(String(exactUnits(shownUnits(0.375, 'water', PUZZLE_UNIT_SCALE))), '1.5');
  assert.equal(String(exactUnits(0.125)), '0.125');
  assert.equal(String(exactUnits(0.1 + 0.2)), '0.3');
  assert.equal(unitsText(1 + EXTRA_SUPPLY), '1.5');
  const { need } = judgeWith(report(1, 1 + EXTRA_SUPPLY));
  assert.equal(unitsText(need.need + need.wanted), '1.5');
});

test('exact units: a port card shows a home with a +0.5 want exactly', () => {
  const modules = [part(1, 'generator', 0, 0), part(2, 'housing', 3, 0)];
  const services = planServices(modules, 'want', { extra: { power: { 2: EXTRA_SUPPLY } } });
  const port = structureMounts(modules).filter(playablePort).find((entry) => entry.module === 2 && entry.type === 'power');
  const card = portCard(port, { modules, services, scale: PUZZLE_UNIT_SCALE });
  const demand = card.facts.find((fact) => fact.key === 'demand');
  assert.equal(demand.value, shownUnits(services.power.consumers[2].demand, 'power', PUZZLE_UNIT_SCALE));
  assert.equal(Number.isInteger(demand.value * 2), true);
});
