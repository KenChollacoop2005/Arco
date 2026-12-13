import { HUMAN_MM } from '../js/config.js';
import { footprintSize } from '../js/core/grid.js';
import { CELL_MM } from '../js/config.js';

const BAND_LOW_MM = 4; // band starts above a piece's pad
const BAND_SHARE = 0.75; // band height, share of a person
const SIDE_MIDDLE = [0.15, 0.85]; // middle of each side that is measured
const SAMPLE_MM = 0.5; // sample spacing

const dot = (first, second) => first[0] * second[0] + first[1] * second[1] + first[2] * second[2];

function inPolygon(poly, x, y) {
  let inside = false;
  for (let index = 0, last = poly.length - 1; index < poly.length; last = index++) {
    const [xi, yi] = poly[index];
    const [xj, yj] = poly[last];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// True when a point lies in a recipe shape
function insideShape(shape, point) {
  if (shape.kind === 'box') return point.every((value, axis) => shape.min[axis] <= value && value <= shape.max[axis]);
  if (shape.kind === 'cyl') {
    if (point[2] < shape.from || point[2] > shape.to) return false;
    const share = (point[2] - shape.from) / (shape.to - shape.from || 1);
    return Math.hypot(point[0] - shape.center[0], point[1] - shape.center[1]) <= shape.radiusLow + (shape.radiusHigh - shape.radiusLow) * share;
  }
  const local = [0, 1, 2].map((axis) => point[axis] - shape.origin[axis]);
  const along = dot(local, shape.axes[2]);
  return along >= shape.from && along <= shape.to && inPolygon(shape.poly, dot(local, shape.axes[0]), dot(local, shape.axes[1]));
}

// Largest share of a person-height band across one side that solids block, looking through the piece
export function walledShare(ops, footprint) {
  const [cellsX, cellsY] = footprintSize(footprint);
  const size = [cellsX * CELL_MM, cellsY * CELL_MM];
  const solids = ops.filter((op) => !op.cut).map((op) => op.shape);
  const high = BAND_LOW_MM + HUMAN_MM * BAND_SHARE;
  let best = 0;
  for (const axis of [0, 1]) {
    const other = 1 - axis;
    let hit = 0;
    let all = 0;
    for (let across = SIDE_MIDDLE[0] * size[axis]; across <= SIDE_MIDDLE[1] * size[axis]; across += SAMPLE_MM) {
      for (let height = BAND_LOW_MM; height <= high; height += SAMPLE_MM) {
        all++;
        for (let depth = 0; depth <= size[other]; depth += SAMPLE_MM) {
          const point = [0, 0, height];
          point[axis] = across;
          point[other] = depth;
          if (solids.some((shape) => insideShape(shape, point))) {
            hit++;
            break;
          }
        }
      }
    }
    best = Math.max(best, hit / all);
  }
  return best;
}
