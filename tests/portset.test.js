import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, normalizeVariant, hasPump, rollExtraPorts, XP_POWER, XP_WATER } from '../js/core/catalog.js';
import { variantMounts } from '../js/core/mounts.js';
import { powerRole } from '../js/core/power.js';
import { variantKey } from '../js/core/grid.js';
import { parseCollection, serializeCollection, makeEntry } from '../js/core/collection.js';
import { generate } from '../js/core/generator.js';
import { EXTRA_PORT_SHARES, SOURCE_FAMILIES, PUMP_KINDS, DEMAND_PER_CELL, DEMAND_PER_MODULE } from '../js/config.js';

const SEEDS = [11, 4099, 77777, 123457]; // a few shape seeds per variant
const MASKS = [15, 0]; // full facade and none
const TRIALS = 20000; // rolls for the share check
const SHARE_SLACK = 0.015; // allowed drift from the stated shares
const PASS_THROUGH = ['pumproom', 'smallpump', 'plant', 'pumptank', 'watermain']; // water goes in and comes out

function variantsOf(family) {
  const spec = FAMILIES[family];
  const out = [];
  for (const fp of spec.footprints) for (const h of new Set([spec.minStories, spec.maxStories])) for (const seed of SEEDS) for (const mask of MASKS) for (const xp of [0, XP_POWER | XP_WATER]) {
    out.push(normalizeVariant({ family, fp, h, seed, mask, roof: false, jb: 1, xp }));
  }
  return out;
}

test('every consumer has an input of each type it needs, every source and relay has outputs', () => {
  for (const family of Object.keys(FAMILIES)) {
    if (FAMILIES[family].disabled) continue;
    for (const variant of variantsOf(family)) {
      const ports = variantMounts(variant);
      const count = (type) => ports.filter((port) => port.type === type).length;
      const capacity = (type) => ports.filter((port) => port.type === type).reduce((sum, port) => sum + port.capacity, 0);
      const label = variantKey(variant);
      const power = powerRole(variant);
      if (power && (power.kind === 'consumer' || power.kind === 'source')) assert.ok(count('power') >= 1, `${label} power`);
      if (power && power.kind === 'relay') assert.ok(capacity('power') >= 2, `${label} relay in and out`);
      const demand = (DEMAND_PER_CELL[family] || 0) + (DEMAND_PER_MODULE[family] || 0);
      if (demand > 0) assert.ok(count('water-in') >= 1, `${label} water in`);
      if (SOURCE_FAMILIES[family]) assert.ok(count('water-out') >= 1, `${label} water out`);
      if (PUMP_KINDS[family] && hasPump(variant)) assert.ok(count('water-out') >= 1, `${label} pump out`);
      if (PASS_THROUGH.includes(family) && hasPump(variant)) assert.ok(count('water-in') >= 1, `${label} pump in`);
    }
  }
});

test('extra ports: base 60%, one extra 30%, one of each 10%, seeded', () => {
  const tally = [0, 0, 0];
  for (let seed = 1; seed <= TRIALS; seed++) {
    const xp = rollExtraPorts('housing', seed);
    assert.equal(xp, rollExtraPorts('housing', seed));
    tally[xp === 0 ? 0 : xp === (XP_POWER | XP_WATER) ? 2 : 1]++;
  }
  for (let index = 0; index < tally.length; index++) assert.ok(Math.abs(tally[index] / TRIALS - EXTRA_PORT_SHARES[index]) < SHARE_SLACK, `share ${index}: ${tally[index] / TRIALS}`);
});

test('extra ports come after the base set and keep its spots', () => {
  for (const family of ['housing', 'generator', 'pumproom', 'farm', 'solar']) {
    const base = normalizeVariant({ family, fp: FAMILIES[family].footprints[0], h: FAMILIES[family].minStories, seed: 31, mask: 15, roof: false });
    const both = { ...base, xp: XP_POWER | XP_WATER };
    const plain = variantMounts(base);
    const extra = variantMounts(both);
    assert.deepEqual(extra.slice(0, plain.length), plain, family);
    const added = extra.slice(plain.length);
    assert.ok(added.length >= 1 && added.every((port) => port.extra), `${family} extras`);
    if (plain.some((port) => port.type === 'power')) assert.ok(added.some((port) => port.type === 'power'), `${family} extra power`);
    if (plain.some((port) => port.type.startsWith('water'))) assert.ok(added.some((port) => port.type.startsWith('water')), `${family} extra water`);
  }
});

test('the extra port roll is stored in the variant record and survives saving', () => {
  const variant = normalizeVariant({ family: 'housing', fp: '1x1', h: 2, seed: 5, mask: 15, roof: false, xp: XP_WATER });
  assert.equal(variant.xp, XP_WATER);
  assert.notEqual(variantKey(variant), variantKey({ ...variant, xp: 0 }));
  const back = parseCollection(serializeCollection([makeEntry(variant, null)]));
  assert.equal(back.entries[0].variant.xp, XP_WATER);
  const structure = generate({ seed: 'ports-xp' });
  const rolled = structure.modules.filter((instance) => instance.xp);
  assert.ok(rolled.length > 0 && rolled.length < structure.modules.length, 'some generated modules have extras, not all');
});
