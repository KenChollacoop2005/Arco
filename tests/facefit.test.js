import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTOR_CLEARANCE_MM } from '../js/config.js';
import { FAMILIES, normalizeVariant } from '../js/core/catalog.js';
import { AMENITY_KINDS, CAP_KINDS } from '../js/core/amenities.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
import { ownedGroups } from '../js/core/arcology.js';
import { faceClashes, flatSpan, faceDetails } from '../js/core/facefit.js';

const LOOKS = [3, 11, 27]; // look seeds checked per family and footprint
const BUILDING_KINDS = AMENITY_KINDS.filter((kind) => !CAP_KINDS.includes(kind));
const describe = (clash) => `${clash.kind} on side ${clash.side}: ${clash.groups.slice(0, 2).join(' / ')} (${clash.kind === 'off' ? clash.phase : clash.phases.join(' / ')})`;

// An owned amenity's display build, as the Arcology draws it
const displayBuild = (plain, ent) => buildRecipe({ ...plain, mask: 15, ent }, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(plain), display: true }).kit;

// Ken, Run M4: no two face details overlap, inside or outside the wall, and none hangs past the flat wall
test('owned amenities: every family, footprint, look and entrance face has no overlapping or overhanging face details', () => {
  let checked = 0;
  for (const kind of BUILDING_KINDS) {
    for (const fp of FAMILIES[kind].footprints) {
      for (const seed of LOOKS) {
        const plain = normalizeVariant({ family: kind, fp, h: FAMILIES[kind].minStories, seed, mask: 0, roof: false });
        for (const ent of [0, 1, 2, 3]) {
          const clashes = faceClashes(displayBuild(plain, ent));
          assert.equal(clashes.length, 0, `${kind} ${fp} look ${seed} entrance ${ent}: ${clashes.slice(0, 3).map(describe).join('; ')}`);
          checked++;
        }
      }
    }
  }
  assert.equal(checked, BUILDING_KINDS.reduce((sum, kind) => sum + FAMILIES[kind].footprints.length, 0) * LOOKS.length * 4);
});

// Sandbox pieces print their facades and forms, so only drawn details may make way
test('Sandbox amenities: no drawn face detail overlaps another or hangs past the flat wall', () => {
  for (const kind of BUILDING_KINDS) {
    for (const fp of FAMILIES[kind].footprints) {
      for (const seed of LOOKS) {
        const variant = normalizeVariant({ family: kind, fp, h: FAMILIES[kind].minStories, seed, mask: 15, roof: false });
        const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(variant) });
        const drawn = faceClashes(kit).filter((clash) => clash.kind === 'off' || !clash.printed.every(Boolean));
        assert.equal(drawn.length, 0, `${kind} ${fp} look ${seed}: ${drawn.slice(0, 3).map(describe).join('; ')}`);
      }
    }
  }
});

// Ken's clinic 12: the door, its frame and every sign stay on the flat wall, clear of the round corners and of each other
test('Ken\'s clinic 12: the entrance moves off its full face onto flat wall, and nothing overlaps', () => {
  const [clinic] = ownedGroups([{ id: 12, family: 'clinic', fp: '1x1', rarity: 'common', seed: 1461840610 }]);
  assert.equal(clinic.variant.ent, 3);
  const kit = displayBuild(clinic.variant, clinic.variant.ent);
  assert.deepEqual(faceClashes(kit), []);
  assert.ok(kit.entrance && kit.entrance.side !== 3, 'the door went to a face with room');
  const run = kit.walls.find((each) => each.side === kit.entrance.side);
  const [from, to] = flatSpan(kit, run);
  assert.ok(to - from < run.length, 'that face has a round corner');
  const door = faceDetails(kit, run).find((detail) => detail.phase === 'entrance');
  assert.ok(door && door.u[0] >= from && door.u[1] <= to, 'the door stands on the flat wall');
});

// A round corner shortens the flat wall by about its radius; a square one does not
test('the flat wall stops where a clinic corner rounds and runs to the end at a square corner', () => {
  const plain = normalizeVariant({ family: 'clinic', fp: '1x1', h: 1, seed: 3, mask: 0, roof: false });
  const kit = displayBuild(plain, 0);
  for (const run of kit.walls) {
    const [from, to] = flatSpan(kit, run);
    const rounded = kit.rounded || [];
    // A facet touches each wall, so the flat part runs a little past the curve's start
    if (rounded.includes((run.side + 3) % 4)) assert.ok(from > 4 && from < 7, `side ${run.side} start ${from}`);
    else assert.equal(from, 0);
    if (rounded.includes(run.side)) assert.ok(run.length - to > 4 && run.length - to < 7, `side ${run.side} end ${to}`);
    else assert.equal(to, run.length);
  }
});

// Ken, Run M5: printed shapes change to fix a real flaw; no two printed face details overlap either
test('Sandbox amenities: no printed face detail overlaps another printed one, by number', () => {
  let printedClashes = 0;
  let checked = 0;
  for (const kind of BUILDING_KINDS) {
    for (const fp of FAMILIES[kind].footprints) {
      for (const seed of [...LOOKS, 41, 59, 73]) {
        for (const mask of [15, 1, 3, 5, 10, 12]) {
          const variant = normalizeVariant({ family: kind, fp, h: FAMILIES[kind].minStories, seed, mask, roof: false });
          const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(variant) });
          printedClashes += faceClashes(kit).filter((clash) => clash.kind === 'overlap' && clash.printed.every(Boolean)).length;
          checked++;
        }
      }
    }
  }
  assert.equal(printedClashes, 0, `${printedClashes} printed overlaps in ${checked} builds`);
  assert.ok(checked > 600, `${checked} builds`);
});

test('the kinds whose printed windows made way still print as one watertight piece', async () => {
  const { getSolids } = await import('./helpers.js');
  const { meshStats } = await import('../js/core/meshtools.js');
  const { checkPrintability } = await import('../js/core/printability.js');
  const solids = await getSolids();
  for (const kind of ['arcade', 'canteen', 'courier', 'foodstall', 'gym', 'laundromat', 'library', 'pharmacy']) {
    for (const fp of FAMILIES[kind].footprints) {
      for (const seed of LOOKS) {
        const variant = normalizeVariant({ family: kind, fp, h: FAMILIES[kind].minStories, seed, mask: 15, roof: false });
        const built = solids.buildVariant(variant, { connectors: true });
        assert.equal(built.parts, 1, `${kind} ${fp} ${seed} parts`);
        assert.equal(meshStats({ positions: built.solid.positions, index: built.solid.index }).watertight, true, `${kind} ${fp} ${seed} watertight`);
        assert.equal(checkPrintability(built.solid, { pieces: built.parts }).status, 'pass', `${kind} ${fp} ${seed} prints`);
      }
    }
  }
});
