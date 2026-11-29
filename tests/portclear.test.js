import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, PASS_FAMILIES, PT_POWER, PT_WATER, XP_POWER, XP_WATER, normalizeVariant } from '../js/core/catalog.js';
import { variantMounts, groupAt, carvedAt } from '../js/core/mounts.js';
import { inShape } from '../js/core/kit.js';
import { buildRecipe } from '../js/core/recipes.js';
import { bodyPieces } from '../js/core/pipes.js';
import { portStem } from '../js/core/portview.js';
import { variantKey } from '../js/core/grid.js';
import { PORT_STEM_MM, PORT_SKIN_MM, PORT_SKIN_DEPTH_MM, PORT_SEAT_MM } from '../js/config.js';

const SEEDS = [11]; // shape seeds per variant
const MASKS = [15, 0]; // full facade and none
const ANGLES = 16; // samples round each ring
const STEP_MM = 0.25; // sample spacing along a stem
const FOOT_MM = 0.5; // stem foot that may sit into a curved wall
const FACE_MM = 0.05; // first sample off the wall for openings
const SEAT_FIRST_MM = 0.1; // first seat sample under the face
const NO_SEAT = new Set(['glass', 'pane', 'plant', 'plantDark', 'plantLight', 'soil', 'rotor', 'blade', 'wheel', 'tarpTerracotta', 'tarpMustard', 'tarpTeal']); // never a wall

// Unit vectors across a normal
function frame(normal) {
  const side = Math.abs(normal[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const across = cross(normal, side);
  return [across, cross(normal, across)];
}

// Ring samples between two distances out
function rings(port, radii, from, to) {
  const [across, up] = frame(port.normal);
  const points = [];
  for (let distance = from; distance <= to + 1e-9; distance += STEP_MM) {
    for (const radius of radii) {
      for (let step = 0; step < (radius > 0 ? ANGLES : 1); step++) {
        const angle = (step / ANGLES) * Math.PI * 2;
        points.push({ distance, radius, point: [0, 1, 2].map((axis) => port.position[axis] + port.normal[axis] * distance + (across[axis] * Math.cos(angle) + up[axis] * Math.sin(angle)) * radius) });
      }
    }
  }
  return points;
}

// Shortest distance between two segments
function segmentGap(a0, a1, b0, b1) {
  let best = Infinity;
  const SPLIT = 40; // samples per segment
  for (let i = 0; i <= SPLIT; i++) {
    const p = a0.map((value, axis) => value + ((a1[axis] - value) * i) / SPLIT);
    for (let j = 0; j <= SPLIT; j++) {
      const q = b0.map((value, axis) => value + ((b1[axis] - value) * j) / SPLIT);
      best = Math.min(best, Math.hypot(...p.map((value, axis) => value - q[axis])));
    }
  }
  return best;
}

// Catalog variants with every optional port switched on
function variantsOf(family) {
  const spec = FAMILIES[family];
  const flags = PASS_FAMILIES.includes(family) ? [{ pt: PT_POWER }, { pt: PT_WATER }] : [{ xp: XP_POWER | XP_WATER, jb: 1 }];
  const out = [];
  for (const fp of spec.footprints) for (const h of new Set([spec.minStories, spec.maxStories])) for (const seed of SEEDS) for (const mask of MASKS) for (const flag of flags) {
    out.push(normalizeVariant({ family, fp, h, seed, mask, roof: false, ...flag }));
  }
  return out;
}

test('no port stem or skin meets an opening, a recess, a fitting or another port', () => {
  const problems = [];
  let checked = 0;
  for (const family of Object.keys(FAMILIES)) {
    if (FAMILIES[family].disabled) continue;
    for (const variant of variantsOf(family)) {
      const ports = variantMounts(variant).filter((port) => port.type !== 'line');
      if (ports.length === 0) continue;
      const { ops } = buildRecipe(variant);
      const bodies = bodyPieces(ops).map((piece) => ({ ...piece, module: 0 }));
      const label = variantKey(variant);
      const ends = [];
      for (const port of ports) {
        checked++;
        const placed = { ...port, module: 0 };
        const stem = portStem(placed, bodies);
        const [foot] = rings(placed, [0], -SEAT_FIRST_MM, -SEAT_FIRST_MM);
        const openings = ops.filter((op) => op.cut && !inShape(op.shape, foot.point));
        const inOpening = (point) => carvedAt(ops, openings, point);
        // Solid wall under the whole stem foot
        const [across, up] = frame(placed.normal);
        for (let step = 0; step <= ANGLES; step++) {
          const angle = (step / ANGLES) * Math.PI * 2;
          const radius = step === ANGLES ? 0 : PORT_STEM_MM;
          let seated = false;
          for (let depth = SEAT_FIRST_MM; depth < PORT_SEAT_MM + STEP_MM / 2 && !seated; depth += STEP_MM / 2) {
            depth = Math.min(depth, PORT_SEAT_MM);
            const point = [0, 1, 2].map((axis) => placed.position[axis] - placed.normal[axis] * depth + (across[axis] * Math.cos(angle) + up[axis] * Math.sin(angle)) * radius);
            const group = groupAt(ops, point);
            seated = !!group && !NO_SEAT.has(group);
          }
          if (!seated) { problems.push(`${label} #${port.index} ${port.type} not on solid wall`); break; }
        }
        // Stem and skin clear of solid parts and of openings and recesses
        const stemPoints = rings(placed, [0, PORT_STEM_MM], FACE_MM, stem.length);
        const skinPoints = rings(placed, [0, PORT_STEM_MM, PORT_SKIN_MM / 2, PORT_SKIN_MM], stem.length, stem.length + PORT_SKIN_DEPTH_MM);
        const stemHit = stemPoints.find(({ distance, point }) => inOpening(point) || (distance >= FOOT_MM && groupAt(ops, point)));
        if (stemHit) problems.push(`${label} #${port.index} ${port.type} stem meets ${groupAt(ops, stemHit.point) || 'an opening'} at ${stemHit.distance.toFixed(2)} mm`);
        const skinHit = skinPoints.find(({ point }) => inOpening(point) || groupAt(ops, point));
        if (skinHit) problems.push(`${label} #${port.index} ${port.type} skin meets ${groupAt(ops, skinHit.point) || 'an opening'}`);
        ends.push({ port, from: placed.position, tip: stem.tip, out: stem.tip.map((value, axis) => value + stem.out[axis] * PORT_SKIN_DEPTH_MM) });
      }
      // Ports keep clear of each other's stems and skins
      for (let a = 0; a < ends.length; a++) {
        for (let b = a + 1; b < ends.length; b++) {
          const tipGap = Math.hypot(...ends[a].tip.map((value, axis) => value - ends[b].tip[axis]));
          const stemGap = segmentGap(ends[a].from, ends[a].out, ends[b].from, ends[b].out);
          if (tipGap < 2 * PORT_SKIN_MM || stemGap < PORT_STEM_MM + PORT_SKIN_MM) problems.push(`${label} #${ends[a].port.index} and #${ends[b].port.index} overlap`);
        }
      }
    }
  }
  assert.ok(checked > 1000, `ports checked ${checked}`);
  assert.deepEqual(problems, []);
});
