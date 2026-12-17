import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_BASIC, CELL_MM, BRIDGE_BED_SHARE, PIPE_RADIUS_MM, SLOT_RING_REACH } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { fitModules } from '../js/core/amenityfit.js';
import { bridgeBeds } from '../js/core/archbridge.js';
import { structureMounts, variantMounts } from '../js/core/mounts.js';
import { slotLayout, slotCount, bridgeBedSpan, bridgeSoilSpan, bridgeSides } from '../js/core/plots.js';
import { frameOf } from '../js/core/plotbeds.js';

const RAIL_TOP_MM = 6; // bridge railing top over the deck
const CAN_TOP_MM = 1.3; // a tin can prop's top
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const planter = (id, x, y, z, extra = {}) => {
  const entry = ARCOLOGY_BASIC.find((row) => row.id === 'farm');
  return { id, family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, x, y, z, rot: 0, mask: 15, roof: false, ...extra };
};
// Two towers two floors tall, three cells apart, a 1x3 arch between them on floor 2
const TOWERS = [at(1, 'housing', 0, 0), at(2, 'housing', 0, 0, 1), at(3, 'housing', 4, 0), at(4, 'housing', 4, 0, 1)];
const ARCH = at(5, 'archway', 1, 0, 1, { fp: '1x3', seed: 4136 });
// The Core turns on the Arcology's port cover rule
const CORE = { id: 99, family: 'core', fp: '1x1', h: 1, seed: 4111, x: 5, y: 5, z: 0, rot: 0, mask: 15, roof: false, hub: true };

// Every op's box in local mm, from its box or prism
const boxes = (variant) => buildRecipe(variant, undefined, { forms: true }).ops.filter((op) => op.shape).map((op) => {
  if (op.shape.kind === 'box') return { group: op.group, x: [op.shape.min[0], op.shape.max[0]], y: [op.shape.min[1], op.shape.max[1]], z: [op.shape.min[2], op.shape.max[2]], cut: !!op.cut };
  const { axes, origin = [0, 0, 0] } = op.shape;
  const points = op.shape.poly.flatMap(([a, b]) => [op.shape.from, op.shape.to].map((c) => [0, 1, 2].map((k) => origin[k] + a * axes[0][k] + b * axes[1][k] + c * axes[2][k])));
  const span = (k) => [Math.min(...points.map((point) => point[k])), Math.max(...points.map((point) => point[k]))];
  return { group: op.group, x: span(0), y: span(1), z: span(2), cut: !!op.cut };
});

test('bridge beds: every part sits under the railing top (Ken, Run T7)', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const [bp, bj] of [[1, 0], [2, 0], [1, 3], [2, 1]]) {
      for (const part of boxes({ ...planter(6, 0, 0, 0), lk, bp, bj, bw: 30 })) assert.ok(part.z[1] < RAIL_TOP_MM, `look ${lk}: ${part.group} top ${part.z[1]}`);
    }
  }
});

const PLANK_TOP_MM = 0.35; // a loose plank prop's thickness
// Props on the deck and the soil: tufts, bricks, tin cans and loose planks
const isProp = (part) => ['rust', 'tinGrey', 'tinBlue', 'plant', 'plantLight'].includes(part.group) || (part.group === 'woodGrey' && part.z[0] <= 0 && part.z[1] <= PLANK_TOP_MM + 1e-6);
const WOOD = ['wood', 'woodPale', 'woodDark', 'woodGrey']; // board tones

test('bridge beds (Ken, Run T6C): each bed takes 35 to 40% of the arch, and clutter always leaves half the walkway clear', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
    for (const bw of [35, 37, 40]) {
      const [inEdge] = bridgeBedSpan(bw);
      for (const [bp, bj] of [[1, 0], [2, 0], [1, 3], [2, 1]]) {
        const parts = boxes({ ...planter(6, 0, 0, 0), lk, bp, bj, bw }).filter((part) => !part.cut && part.group !== 'linePipe');
        // Every slice along the walkway: what reaches in from each side together takes at most half its width
        for (let along = -CELL_MM / 2; along <= CELL_MM / 2; along += 0.1) {
          const reach = [0, 0];
          for (const part of parts) {
            const [alongLow, alongHigh] = (bp === 1 ? part.x : part.y).map((value) => value - CELL_MM / 2);
            if (along < alongLow || along > alongHigh) continue;
            const [low, high] = (bp === 1 ? part.y : part.x).map((value) => value - CELL_MM / 2);
            if (high <= -inEdge + 1e-6 || low >= inEdge - 1e-6) continue;
            // A part counts from the side its middle stands on
            if (low + high < 0) reach[0] = Math.max(reach[0], high + inEdge);
            else reach[1] = Math.max(reach[1], inEdge - low);
          }
          assert.ok(reach[0] + reach[1] <= inEdge + 0.05, `look ${lk}, ${bw}%, bp ${bp}: ${reach.map((value) => value.toFixed(2))} of ${(2 * inEdge).toFixed(2)} at ${along.toFixed(1)}`);
        }
      }
    }
  }
  const shares = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const entry = bridgeBeds([...TOWERS, ARCH, planter(6, 2, 0, 2, { lk: seed })]).get(6);
    assert.ok(entry.bw >= 35 && entry.bw <= 40 && BRIDGE_BED_SHARE[0] === 0.35 && BRIDGE_BED_SHARE[1] === 0.4, `${entry.bw}`);
    shares.add(entry.bw);
  }
  assert.ok(shares.size >= 4, 'widths vary with the seed');
});

test('bridge beds (Ken, Run T6B): a bed inside is wider than a slot ring, and the crop rows sit in its middle', () => {
  for (let lk = 1; lk < 200; lk++) {
    for (const bw of [35, 40]) {
      const fitted = { ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw };
      const slots = slotLayout(fitted);
      const [near, far] = bridgeSoilSpan(bw);
      assert.ok(far - near > 2 * SLOT_RING_REACH * slots[0].pitch, `look ${lk}, ${bw}%: inside ${far - near}, ring ${2 * SLOT_RING_REACH * slots[0].pitch}`);
      for (const slot of slots) assert.ok(Math.abs(Math.abs(slot.y - CELL_MM / 2) - (near + far) / 2) < 1e-9, `row centred (${slot.y})`);
    }
  }
});

test('bridge beds (Ken, Run T6C): each inlet sits centred on the end wall of its own bed, at mid-height, on wood; pipes are round water line pipes', () => {
  let checked = 0;
  for (let lk = 1; lk <= 24; lk++) {
    const scene = [...TOWERS, ARCH, planter(6, 2, 0, 2, { lk }), CORE];
    const entry = bridgeBeds(scene).get(6);
    const fitted = { ...scene[5], bp: entry.bp, bj: entry.bj, bw: entry.bw, bq: entry.bq };
    const ops = buildRecipe(fitted, undefined, { forms: true }).ops.filter((op) => op.group === 'linePipe');
    assert.ok(ops.length >= 1 && ops.every((op) => op.shape.kind !== 'box' && op.shape.poly.length >= 12), 'round pipes');
    const parts = boxes(fitted).map((part) => ({ ...part, x: part.x.map((value) => value + 2 * CELL_MM), z: part.z.map((value) => value + 2 * CELL_MM) }));
    const [inEdge, railFace] = bridgeBedSpan(entry.bw);
    const plain = new Map(variantMounts(fitted).map((port) => [port.index, port]));
    for (const port of structureMounts(scene).filter((each) => each.module === 6 && each.type === 'water-in' && (each.side & 1) === 0)) {
      if (Math.abs(plain.get(port.index).position[1] - CELL_MM / 2) < 4 - 1e-6) continue;
      checked += 1;
      const across = Math.abs(port.position[1] - CELL_MM / 2);
      // Centred across its bed, well off the walkway edge
      assert.ok(Math.abs(across - (inEdge + 0.3 + railFace) / 2) < 1e-6, `look ${lk}: across ${across}`);
      // At mid-height of its bed's wall, never up near the rim
      const height = port.position[2] - 2 * CELL_MM;
      assert.ok(height >= 2.2 && height <= 2.85, `look ${lk}: port height ${height}`);
      // Wood all round the port's middle: below, above and to both sides, on the end face
      for (const [rise, side] of [[-1, 0], [0, 0], [1, 0], [0, -1.2], [0, 1.2]]) {
        const inside = port.position.map((value, axis) => value - port.normal[axis] * 0.05 + (axis === 2 ? rise : axis === 1 ? side : 0));
        const board = parts.find((part) => WOOD.includes(part.group) && !part.cut && ['x', 'y', 'z'].every((key, axis) => inside[axis] >= part[key][0] && inside[axis] <= part[key][1]));
        assert.ok(board, `look ${lk}: port ${port.index} on wood at ${rise}, ${side}`);
      }
    }
  }
  assert.ok(checked >= 24, `${checked} inlets checked`);
});

test('bridge beds (Ken, Run T6B): props stand on the deck or the soil, never on a slot ring', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    for (const bj of [0, 1, 3]) {
      const variant = { ...planter(6, 0, 0, 0), lk, bp: 1, bj, bw: 37 };
      const slots = slotLayout(variant);
      const all = boxes(variant).filter((part) => !part.cut);
      const parts = all.filter(isProp);
      // Touching: boxes meet or overlap, so a spout or handle on its can is held up
      const touching = (one, two) => one !== two && ['x', 'y', 'z'].every((key) => one[key][0] <= two[key][1] + 0.02 && two[key][0] <= one[key][1] + 0.02);
      for (const part of parts) {
        assert.ok(part.z[0] <= 0.01 || part.z[0] >= 3 || all.some((other) => other.z[0] < part.z[0] && touching(part, other)), `look ${lk}: ${part.group} from ${part.z[0]}`);
        for (const slot of slots) {
          const gapX = Math.max(part.x[0] - slot.x, 0, slot.x - part.x[1]);
          const gapY = Math.max(part.y[0] - slot.y, 0, slot.y - part.y[1]);
          if (part.z[0] < 3) continue;
          assert.ok(Math.hypot(gapX, gapY) >= SLOT_RING_REACH * slot.pitch - 1e-6, `look ${lk}: ${part.group} on slot ${slot.index}`);
        }
      }
    }
  }
});

test('bridge beds (Ken, Run T6B): rows of 2 and 3 are one long bed a side or two beds cut on quarter cells, rims seeded per bed', () => {
  const cuts = new Set();
  const rims = new Set();
  for (const count of [2, 3]) {
    for (let seed = 1; seed < 60; seed++) {
      const row = Array.from({ length: count }, (unused, index) => planter(6 + index, 1 + index, 0, 2, { lk: seed * 7 + index }));
      const beds = bridgeBeds([...TOWERS, ARCH, ...row]);
      for (const [index, instance] of row.entries()) {
        const sides = bridgeSides(beds.get(instance.id).bq);
        for (const side of sides) {
          rims.add(side.rims.join(','));
          if (side.cut === null) continue;
          cuts.add(index + side.cut / CELL_MM + 0.5);
          assert.equal(Math.round((side.cut / CELL_MM) * 4), (side.cut / CELL_MM) * 4, 'quarter cells');
          assert.notEqual(side.rims[0], side.rims[1], 'two beds, two heights');
        }
      }
    }
  }
  assert.ok(cuts.size >= 2, `rows split in more than one place (${[...cuts]})`);
  assert.ok(rims.size >= 6, 'rims vary');
});

test('bridge beds: built from scrappy parts, not a plain box', () => {
  const groups = new Set();
  const counts = [];
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const parts = boxes({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw: 37 });
    counts.push(parts.length);
    for (const part of parts) groups.add(part.group);
  }
  assert.ok(Math.min(...counts) >= 14, `parts per bed ${counts}`);
  assert.ok(['wood', 'woodPale', 'woodDark', 'woodGrey'].filter((tone) => groups.has(tone)).length >= 3, 'mixed timber');
  assert.ok(groups.has('soil') && groups.has('linePipe'), 'soil and a water line pipe');
});

test('bridge beds: 2 or 3 planters in a row keep the bridge beds and share one inlet', () => {
  for (const count of [2, 3]) {
    const row = Array.from({ length: count }, (unused, index) => planter(6 + index, 1 + index, 0, 2, { lk: 11 + index }));
    const modules = [CORE, ...TOWERS, ARCH, ...row];
    const shown = fitModules(modules).filter((instance) => instance.id >= 6 && instance.id < CORE.id);
    assert.deepEqual(shown.map((instance) => instance.bp), row.map(() => 1), 'every planter keeps the bridge look');
    assert.equal(new Set(shown.map((instance) => instance.bw)).size, 1, 'one bed width along the row');
    assert.deepEqual(shown.map((instance) => instance.bj || 0), count === 2 ? [2, 1] : [2, 3, 1], 'joined ends face each other');
    const inlets = structureMounts(modules).filter((port) => port.module >= 6 && port.module < CORE.id && port.active);
    assert.equal(inlets.length, 1, 'one shared inlet');
    assert.equal(inlets[0].type, 'water-in');
    for (const instance of row) assert.equal(slotCount(instance), 4, 'slots stay 2x2 per planter');
    for (const instance of shown) assert.equal(slotLayout(instance).length, 4);
  }
  // A row that turns off the walkway is a normal bed again
  const turned = fitModules([...TOWERS, ARCH, planter(6, 1, 0, 2), planter(7, 2, 0, 2), planter(8, 2, 1, 2)]).filter((instance) => instance.id >= 6);
  assert.deepEqual(turned.map((instance) => instance.bp), [undefined, undefined, undefined], 'a row turning off the walkway keeps the normal bed');
});

test('bridge beds (Ken, Run T6C): the two sides roll their own soil, so a row never rises and falls the same on both', async () => {
  const { bridgeSoilTop } = await import('../js/core/plots.js');
  const pairs = Array.from({ length: 400 }, (unused, seed) => [bridgeSoilTop(seed + 1, 0), bridgeSoilTop(seed + 1, 1)]);
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const [left, right] = [pairs.map(([one]) => one), pairs.map(([, two]) => two)];
  const [meanLeft, meanRight] = [mean(left), mean(right)];
  const covariance = mean(pairs.map(([one, two]) => (one - meanLeft) * (two - meanRight)));
  const spread = (list, middle) => Math.sqrt(mean(list.map((value) => (value - middle) ** 2)));
  assert.ok(Math.abs(covariance / (spread(left, meanLeft) * spread(right, meanRight))) < 0.15, 'the sides are not correlated');
  // Along a row of 3, the steps between cells differ in direction on the two sides somewhere
  let differs = 0;
  for (let seed = 1; seed < 40; seed++) {
    const steps = [0, 1].map((side) => [0, 1].map((cell) => Math.sign(bridgeSoilTop(seed * 7 + cell + 1, side) - bridgeSoilTop(seed * 7 + cell, side))));
    if (steps[0].join() !== steps[1].join()) differs += 1;
  }
  assert.ok(differs >= 15, `${differs} rows differ`);
});

// Ken, Run T8 (replaces the T6C stacked-planks pin): walls horizontal, mixed, upright or layered, sections turned from above
const UPRIGHT_UP_MM = 4.5; // an upright runs deck to rim (5.1 mm or more); a course of two or three stays under 4.2
const WALL_WOOD = ['woodPale', 'woodDark', 'woodMid', 'woodGrey', 'paintTeal', 'paintRose', 'paintOchre'];
// Wood boards in a bed wall band, with their turn from above in degrees and their size along and up
function wallBoards(variant, sign) {
  const [inEdge] = bridgeBedSpan(37);
  return buildRecipe(variant, undefined, { forms: true }).ops.filter((op) => op.shape && op.shape.kind === 'prism' && op.shape.axes[1][2] === 1 && !op.cut).filter((op) => WOOD.includes(op.group) || WALL_WOOD.includes(op.group)).map((op) => {
    const { axes, poly, from, to } = op.shape;
    const origin = op.shape.origin || [0, 0, 0];
    const across = origin[1] + axes[2][1] * (from + to) / 2;
    const turn = (Math.atan2(axes[0][1], axes[0][0]) * 180) / Math.PI;
    const along = Math.max(...poly.map(([a]) => a)) - Math.min(...poly.map(([a]) => a));
    const up = Math.max(...poly.map(([, z]) => z)) - Math.min(...poly.map(([, z]) => z));
    return { group: op.group, turn, along, up, across: sign * (across - CELL_MM / 2), low: Math.min(...poly.map(([, z]) => z)) };
  }).filter((board) => board.across >= inEdge - 0.8 && board.across <= inEdge + 2);
}

test('bridge beds (Ken, Run T8): walls are horizontal planks, upright boards, a mix, or one layer over the other; sections turn up to 7 degrees', () => {
  const kinds = new Set();
  let turned = 0;
  let walls = 0;
  for (let lk = 1; lk <= 40; lk++) {
    for (const sign of [-1, 1]) {
      const boards = wallBoards({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw: 37 }, sign);
      if (boards.length === 0) continue;
      walls += 1;
      // Run T9: uprights are as wide as planter boards, so they are told apart by running deck to rim
      const upright = boards.filter((board) => board.up > UPRIGHT_UP_MM && board.low < 0.05);
      const level = boards.filter((board) => board.up <= UPRIGHT_UP_MM);
      kinds.add(upright.length > 0 && level.length > 0 ? 'both' : upright.length > 0 ? 'upright' : 'level');
      for (const board of boards) assert.ok(Math.abs(board.turn) <= 7 + 1.5 + 1e-6 && Math.abs(Math.abs(board.turn) - 180) > 30, `look ${lk}: board turned ${board.turn.toFixed(1)}`);
      if (boards.some((board) => Math.abs(board.turn) >= 3 && Math.abs(board.turn) <= 9)) turned += 1;
    }
  }
  assert.deepEqual([...kinds].sort(), ['both', 'level', 'upright'], 'every kind of wall shows up');
  assert.ok(turned >= walls / 3, `${turned} of ${walls} walls visibly askew`);
});

test('bridge beds (Ken, Run T6C): bigger clutter shows up on some beds and stands on the deck', () => {
  let found = 0;
  for (let lk = 1; lk <= 40; lk++) {
    const parts = boxes({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw: 37 }).filter((part) => !part.cut);
    const [inEdge] = bridgeBedSpan(37);
    // Small clutter keeps to the outer 30% of each half of the walkway; a big piece reaches further in
    const onWalk = parts.filter((part) => part.group !== 'linePipe' && part.z[0] <= 0.01 && part.y.every((value) => Math.abs(value - CELL_MM / 2) <= inEdge + 0.31) && Math.min(...part.y.map((value) => Math.abs(value - CELL_MM / 2))) < inEdge * 0.7 - 0.05 && Math.abs((part.y[0] + part.y[1]) / 2 - CELL_MM / 2) > 0.2);
    if (onWalk.length > 0) found += 1;
  }
  assert.ok(found >= 8 && found <= 32, `${found} of 40 beds have a big piece`);
});
