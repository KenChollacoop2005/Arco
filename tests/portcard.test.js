import test from 'node:test';
import assert from 'node:assert/strict';
import { POWER_SUPPLY, POWER_RELAYS, WATER_SOURCES, GRAVITY_HEAD } from '../js/config.js';
import { normalizeVariant, PT_POWER } from '../js/core/catalog.js';
import { generate } from '../js/core/generator.js';
import { planServices } from '../js/core/services.js';
import { structureMounts } from '../js/core/mounts.js';
import { portCard } from '../js/core/portcard.js';
import { portSkin, playablePort } from '../js/core/portview.js';
import { COPY } from '../js/ui/copy.js';

const part = (id, family, x, y, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false, ...extra }), id, x, y, z: 0, rot: 0 });
const fact = (card, key) => card.facts.find((entry) => entry.key === key);
const endsOn = (services, port) => ['pipes', 'wires'].flatMap((list) => services[list]).filter((string) => [string.from, string.to].some((end) => end.module === port.module && end.index === port.index)).length;

test('power cards: a source gives supply and reach, a home its demand and status, lines and their far ends', () => {
  const modules = [part(1, 'generator', 0, 0), part(2, 'housing', 3, 0)];
  const services = planServices(modules, 'card');
  const ports = structureMounts(modules).filter(playablePort);
  const source = ports.find((port) => port.module === 1 && port.type === 'power' && endsOn(services, port) > 0);
  const card = portCard(source, { modules, services });
  assert.equal(card.skin, 'power-source');
  assert.equal(card.module, 'Generator room');
  assert.deepEqual([fact(card, 'supply').value, fact(card, 'reach').value], POWER_SUPPLY.generator);
  assert.ok(card.used >= 1 && card.used <= card.capacity);
  assert.ok(card.to.includes('Housing unit'));
  const home = ports.find((port) => port.module === 2 && port.type === 'power' && endsOn(services, port) > 0);
  const homeCard = portCard(home, { modules, services });
  assert.equal(homeCard.skin, 'power');
  assert.equal(fact(homeCard, 'demand').value, services.power.consumers[2].demand);
  assert.equal(fact(homeCard, 'status').value, services.power.consumers[2].status);
  assert.ok(homeCard.to.includes('Generator room'));
});

test('a relay card gives the reach it hands on and what it carries of its throughput', () => {
  const modules = [part(1, 'generator', 0, 0), part(2, 'core', 4, 0, { pt: PT_POWER, seed: 2 }), part(3, 'housing', 8, 0)];
  const services = planServices(modules, 'card');
  const relay = structureMounts(modules).find((port) => port.module === 2 && port.pass);
  const card = portCard(relay, { modules, services });
  assert.equal(card.skin, 'power-relay');
  assert.equal(fact(card, 'reachGiven').value, POWER_RELAYS.junction[0]);
  assert.equal(fact(card, 'throughput').of, POWER_RELAYS.junction[1]);
  assert.ok(fact(card, 'throughput').value >= 0 && fact(card, 'throughput').value <= POWER_RELAYS.junction[1]);
});

test('water cards: a source gives units and head, an inlet what it received, an outlet what flows', () => {
  // Water source rule (Run F4L): a rain catcher, since a tank makes no water
  const modules = [part(1, 'raincatcher', 0, 0), part(2, 'housing', 2, 0)];
  const services = planServices(modules, 'card');
  const ports = structureMounts(modules).filter(playablePort);
  const outlet = ports.find((port) => port.module === 1 && port.type === 'water-out');
  const sourceCard = portCard(outlet, { modules, services });
  assert.equal(sourceCard.skin, 'water-source');
  assert.equal(fact(sourceCard, 'units').value, WATER_SOURCES.rain[0]);
  assert.deepEqual([fact(sourceCard, 'head').value, fact(sourceCard, 'head').gravity], [GRAVITY_HEAD, true]);
  const inlet = ports.find((port) => port.module === 2 && port.type === 'water-in');
  const inletCard = portCard(inlet, { modules, services });
  assert.equal(inletCard.skin, 'water-in');
  assert.deepEqual([fact(inletCard, 'received').value, fact(inletCard, 'received').of], [services.water.consumers[2].received, services.water.consumers[2].demand]);
  assert.equal(inletCard.to.length, endsOn(services, inlet));
});

test('every port of a generated structure gets a card that matches its skin and its lines', () => {
  const { modules } = generate({ seed: 'habitat', scale: 'mega', density: 2 });
  const services = planServices(modules, 'habitat');
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  for (const port of structureMounts(modules).filter(playablePort)) {
    const card = portCard(port, { modules, services });
    assert.equal(card.skin, portSkin(port, byId.get(port.module)));
    assert.equal(card.used, Math.min(endsOn(services, port), port.capacity));
    assert.ok(COPY.portCardKinds[card.skin], card.skin);
    for (const entry of card.facts) assert.ok(COPY.portCardFacts[entry.key], entry.key);
    if (card.skin === 'water-out') {
      const flowing = services.pipes.filter((pipe) => pipe.from.module === port.module && pipe.from.index === port.index).reduce((sum, pipe) => sum + pipe.units, 0);
      assert.ok(Math.abs(fact(card, 'flowing').value - flowing) < 0.01);
    }
  }
});
