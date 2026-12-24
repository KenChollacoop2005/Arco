import { groupAt } from '../js/core/kit.js';
import { boundsOf } from '../js/core/facefit.js';
import { GROUPS } from '../js/core/palette.js';

const PROBE_MM = 0.1; // probe distance past a part's bounds
const PROBE_GRID = 3; // probes per edge on each bound face
const CLIP_MM = 0.3; // overlap past this on every axis is a clip
const NEAR_MM = 0.06; // bounds this close touch

const printed = (op) => {
  const look = GROUPS[op.group] || GROUPS[String(op.group).replace(/\d+$/, '')];
  return !!(look && look[2]);
};
const solidOps = (ops) => ops.filter((op) => !op.cut);

// Probe points on and just past each face of a bound box
function probes({ min, max }) {
  const points = [];
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [0, 1, 2].filter((other) => other !== axis);
    for (const [end, out] of [[min[axis], -1], [max[axis], 1]]) {
      for (let i = 0; i < PROBE_GRID; i++) {
        for (let j = 0; j < PROBE_GRID; j++) {
          for (const off of [out * PROBE_MM, -out * PROBE_MM]) {
            const point = [0, 0, 0];
            point[axis] = end + off;
            point[a] = min[a] + ((i + 0.5) / PROBE_GRID) * (max[a] - min[a]);
            point[b] = min[b] + ((j + 0.5) / PROBE_GRID) * (max[b] - min[b]);
            points.push(point);
          }
        }
      }
    }
  }
  return points;
}

// Drawn parts that touch nothing that leads to the printed body
export function floatingParts(ops) {
  const solids = solidOps(ops);
  const drawn = solids.filter((op) => !printed(op) && op.group !== 'glass');
  const held = new Set(solids.filter((op) => printed(op) || op.group === 'glass'));
  // A drawn part is held when a probe on its bounds lands in a held part, through the cuts
  let grew = true;
  while (grew) {
    grew = false;
    for (const op of drawn) {
      if (held.has(op)) continue;
      const holding = ops.filter((each) => each.cut || held.has(each));
      if (probes(boundsOf(op.shape)).some((point) => groupAt(holding, point) !== null)) {
        held.add(op);
        grew = true;
      }
    }
  }
  return drawn.filter((op) => !held.has(op));
}

// Pairs of drawn parts of different materials, or a drawn part and glass, that run into each other past a sink
export function clippingParts(ops) {
  const parts = solidOps(ops).filter((op) => !printed(op));
  const clips = [];
  for (let first = 0; first < parts.length; first++) {
    for (let second = first + 1; second < parts.length; second++) {
      const [a, b] = [boundsOf(parts[first].shape), boundsOf(parts[second].shape)];
      const depth = Math.min(...[0, 1, 2].map((axis) => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis])));
      if (depth > CLIP_MM && parts[first].group !== parts[second].group) clips.push([parts[first].group, parts[second].group, depth]);
    }
  }
  return clips;
}

export const touches = (a, b) => [0, 1, 2].every((axis) => a.min[axis] <= b.max[axis] + NEAR_MM && b.min[axis] <= a.max[axis] + NEAR_MM);
