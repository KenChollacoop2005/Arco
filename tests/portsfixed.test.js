import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeVariant } from '../js/core/catalog.js';
import { worldFromModules } from '../js/core/grid.js';
import { checkPlacement, reopenSides } from '../js/core/placement.js';
import { structureMounts, worldColliders, coveredBy, variantMounts } from '../js/core/mounts.js';
import { inBox } from '../js/core/kit.js';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules } from '../js/core/puzzle.js';
import { PORT_FRONT_MM } from '../js/config.js';

const part = (id, family, fp, h, x, y, z, rot, mask, seed = 5) => ({ ...normalizeVariant({ family, fp, h, seed, mask, roof: false }), id, x, y, z, rot });
const key = (port) => `${port.module}:${port.index}`;
const DAYS = ['2026-12-05', '2026-12-06', '2026-12-07'];

test('ports never move: taking a module away only shows ports it covered wall to wall', () => {
  for (const day of DAYS) {
    const puzzle = parsePuzzle(readFileSync(new URL(`../puzzles/${day}.json`, import.meta.url), 'utf8'));
    const modules = layoutModules(puzzle, puzzle.par.layout);
    const before = new Map(structureMounts(modules).map((port) => [key(port), port]));
    for (const gone of modules) {
      const goneBoxes = worldColliders([gone]);
      for (const port of structureMounts(modules.filter((instance) => instance.id !== gone.id))) {
        const old = before.get(key(port));
        assert.ok(old, `${day} new port ${key(port)}`);
        assert.equal(port.type, old.type);
        assert.deepEqual(port.position, old.position, `${day} port ${key(port)} moved`);
        if (old.active || !port.active) continue;
        const front = old.position.map((value, axis) => value + old.normal[axis] * PORT_FRONT_MM);
        assert.ok(goneBoxes.some((box) => inBox(box, front)) && coveredBy(old, gone), `${day} port ${key(port)} came back without its cover leaving`);
      }
    }
  }
});

test('a module on the roof never hides a home port', () => {
  const home = part(1, 'housing', '1x1', 2, 0, 0, 0, 0, 15);
  const alone = structureMounts([home]);
  const roofed = structureMounts([home, part(2, 'housing', '1x1', 1, 0, 0, 2, 0, 15)]).filter((port) => port.module === 1);
  assert.deepEqual(roofed.map((port) => port.active), alone.map((port) => port.active));
});

test('open pieces never hide a neighbour port', () => {
  for (const family of ['farm', 'smallpump', 'playground', 'solar', 'well']) {
    for (let seed = 1; seed <= 6; seed++) {
      for (let rot = 0; rot < 4; rot++) {
        const home = part(1, 'housing', '1x1', 1, 0, 0, 0, rot, 15, seed);
        const open = part(2, family, '1x1', 1, 1, 0, 0, 0, 15, seed);
        for (const port of structureMounts([home, open]).filter((entry) => entry.module === 1)) assert.equal(port.active, true, `${family} seed ${seed} rot ${rot} hides ${key(port)}`);
      }
    }
  }
});

test('a reopened platform keeps the ports of the mask it was made with', () => {
  const patio = part(1, 'terrace', '1x1', 1, 0, 0, 0, 0, 15, 77);
  const made = variantMounts(patio);
  const [reopened] = reopenSides([patio, part(2, 'housing', '1x1', 1, 1, 0, 0, 0, 15)]);
  assert.notEqual(reopened.mask, patio.mask);
  assert.deepEqual(variantMounts(reopened), made);
  const [back] = reopenSides([reopened]);
  assert.equal(back.mask, patio.mask);
  assert.equal(back.pm, undefined);
});

test('every housing piece turns all four ways beside a neighbour', () => {
  for (const mask of [0b0001, 0b0011, 0b0101, 0b0111]) {
    for (let seed = 1; seed <= 4; seed++) {
      const neighbour = part(1, 'housing', '1x1', 1, 1, 0, 0, 0, 15, seed);
      for (let rot = 0; rot < 4; rot++) {
        const world = worldFromModules([neighbour]);
        const placed = part(2, 'housing', '1x1', 1, 0, 0, 0, rot, mask, seed);
        assert.ok(checkPlacement(world, placed, { freeSides: true }).ok, `mask ${mask} rot ${rot}`);
      }
    }
  }
});
