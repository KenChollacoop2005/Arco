import { FIGURE_BODY_COLOR, FIGURE_DARK_COLOR } from '../config.js';
import { rasterThumb, viewBasis } from './thumb.js';

const LEAF_COLOR = 0x6f8f5e; // plant leaves
const PAPER_COLOR = 0xf2efe8; // cups and newspapers
const ROUND = { head: [28, 18], sphere: [14, 10], cone: 28, ring: [8, 24], capsule: [12, 6] }; // segments per shape
const SMOOTH_PARTS = ['head', 'hood']; // spheres drawn with the head's finer grid
const STRIPES = 6; // stripe bands along a patterned part
const DOTS_AROUND = 9; // dot columns around a patterned part
const DOT_ROWS = 4; // dot rows along a patterned part
const DOT_RADIUS = 0.28; // dot radius, share of a cell
const BATCHES = ['matte', 'gloss', 'pattern', 'finish', 'glow']; // material groups per bone
const PATCH_COLS = 5; // patchwork patches around a cloak
const PATCH_ROWS = 4; // patchwork patches along a cloak
const PATCH_SEAM = 0.08; // dark seam width, share of a patch
const WEAVE_COLS = 8; // woven checks around a part
const WEAVE_ROWS = 5; // woven checks along a part
const WEAVE_DARK = 0.45; // brightness of the under threads
const WEAVE_GAP = 0.12; // dark gap between threads, share of a check
const METAL_STREAKS = 9; // brushed streaks along a part
const METAL_BAND = [0.38, 0.8]; // brushed metal brightness, low and high
const METAL_TRIM = 0.16; // bright trim band at each end, share of the part
const ENAMEL_COLS = 3; // enamel panels around a part
const ENAMEL_ROWS = 2; // enamel panels along a part
const ENAMEL_LINE = 0.11; // dark cloisonne line, share of a panel
const ENAMEL_LINE_TONE = 0.12; // cloisonne line brightness
const ENAMEL_SHADE = 0.62; // every other enamel panel this bright, for a two-tone inlay
export const SHEEN = { gloss: 1, enamel: 2, metal: 3, glow: 4 }; // per vertex sheen codes for thumbnails
const FINISH_SHEEN = { metal: SHEEN.metal, enamel: SHEEN.enamel, woven: 0 }; // sheen a finish adds
const MASK = { pattern: 1, finish: 2 }; // per vertex sampler codes for thumbnails

// sRGB hex to linear rgb
export function linearColor(hex) {
  return [16, 8, 0].map((shift) => {
    const value = ((hex >> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
}

export const figureColors = (params) => ({ skin: FIGURE_BODY_COLOR, top: params.accent, bottom: params.bottom, dark: FIGURE_DARK_COLOR, leaf: LEAF_COLOR, item: params.item, paper: PAPER_COLOR });

// Brightness of a finish at a surface spot, 0 to 1, multiplied into the part's own colour
export function finishAt(kind, u, v) {
  if (kind === 'woven') {
    const col = u * WEAVE_COLS;
    const row = v * WEAVE_ROWS;
    const inCol = col - Math.floor(col);
    const inRow = row - Math.floor(row);
    if (inCol < WEAVE_GAP || inRow < WEAVE_GAP) return WEAVE_DARK * 0.7;
    return (Math.floor(col) + Math.floor(row)) % 2 === 0 ? 1 : WEAVE_DARK;
  }
  if (kind === 'metal') {
    if (v < METAL_TRIM || v > 1 - METAL_TRIM) return 1;
    const streak = Math.sin(v * METAL_STREAKS * Math.PI * 2 + Math.sin(u * 13) * 0.6) * 0.5 + 0.5;
    return METAL_BAND[0] + (METAL_BAND[1] - METAL_BAND[0]) * streak;
  }
  if (kind === 'enamel') {
    const col = u * ENAMEL_COLS + (Math.floor(v * ENAMEL_ROWS) % 2) * 0.5;
    const row = v * ENAMEL_ROWS;
    const inCol = col - Math.floor(col);
    const inRow = row - Math.floor(row);
    if (inCol < ENAMEL_LINE || inRow < ENAMEL_LINE) return ENAMEL_LINE_TONE;
    return (Math.floor(col) + Math.floor(row)) % 2 === 0 ? 1 : ENAMEL_SHADE;
  }
  return 1;
}

// Pattern colour at a surface spot: u around, v along, both 0 to 1
export function patternAt(pattern, base, u, v) {
  if (!pattern) return base;
  if (pattern.kind === 'patches') {
    const col = u * PATCH_COLS + (Math.floor(v * PATCH_ROWS) % 2) * 0.5;
    const row = v * PATCH_ROWS;
    if (col - Math.floor(col) < PATCH_SEAM || row - Math.floor(row) < PATCH_SEAM) return FIGURE_DARK_COLOR;
    const pick = (Math.floor(col) * 7 + Math.floor(row) * 3) % 3;
    return pick === 0 ? base : pick === 1 ? pattern.color : pattern.second;
  }
  if (pattern.kind === 'stripes') return Math.floor(v * STRIPES) % 2 === 1 ? pattern.color : base;
  const row = Math.floor(v * DOT_ROWS);
  const across = u * DOTS_AROUND + (row % 2) * 0.5;
  const dx = across - Math.floor(across) - 0.5;
  const dy = v * DOT_ROWS - row - 0.5;
  return Math.hypot(dx, dy) < DOT_RADIUS ? pattern.color : base;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

// Two unit vectors square to an axis
function basis(axis) {
  const along = unit(axis);
  const helper = Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const across = unit(cross(along, helper));
  return [along, across, cross(along, across)];
}

const emptyBatch = () => ({ positions: [], normals: [], colors: [], uvs: [], index: [] });

// Grid surface: point(u, v) returns [position, normal]
function grid(batch, cols, rows, point, color) {
  const start = batch.positions.length / 3;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const [position, normal] = point(col / cols, row / rows);
      batch.positions.push(...position);
      batch.normals.push(...unit(normal));
      batch.colors.push(...color);
      batch.uvs.push(col / cols, row / rows);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const first = start + row * (cols + 1) + col;
      const next = first + cols + 1;
      batch.index.push(first, first + 1, next, first + 1, next + 1, next);
    }
  }
}

// Flat disc at a cone end, facing out along normal
function disc(batch, centre, normal, across, second, radius, steps, color) {
  const start = batch.positions.length / 3;
  batch.positions.push(...centre);
  batch.normals.push(...normal);
  batch.colors.push(...color);
  batch.uvs.push(0.5, 0.5);
  for (let step = 0; step <= steps; step++) {
    const angle = (step / steps) * Math.PI * 2;
    batch.positions.push(...centre.map((value, axis) => value + (across[axis] * Math.cos(angle) + second[axis] * Math.sin(angle)) * radius));
    batch.normals.push(...normal);
    batch.colors.push(...color);
    batch.uvs.push(0.5 + Math.cos(angle) / 2, 0.5 + Math.sin(angle) / 2);
  }
  const facing = cross(across, second)[0] * normal[0] + cross(across, second)[1] * normal[1] + cross(across, second)[2] * normal[2] > 0;
  for (let step = 0; step < steps; step++) batch.index.push(...(facing ? [start, start + 1 + step, start + 2 + step] : [start, start + 2 + step, start + 1 + step]));
}

// Sphere, upper half dome or lower half bowl, optionally squashed per axis
function ellipsoid(batch, centre, radii, [cols, rows], color, fromV = 0, toV = 1) {
  grid(batch, cols, rows, (u, v) => {
    const theta = u * Math.PI * 2;
    const phi = (fromV + (toV - fromV) * v) * Math.PI;
    const dir = [Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), -Math.cos(phi)];
    return [centre.map((value, axis) => value + dir[axis] * radii[axis]), dir.map((value, axis) => value / radii[axis])];
  }, color);
}

// Frustum from a to b with end discs
function cone(batch, a, b, r1, r2, color, steps = ROUND.cone) {
  const [along, across, second] = basis(sub(b, a));
  const length = Math.hypot(...sub(b, a));
  grid(batch, steps, 1, (u, v) => {
    const theta = u * Math.PI * 2;
    const radial = across.map((value, axis) => value * Math.cos(theta) + second[axis] * Math.sin(theta));
    const radius = r1 + (r2 - r1) * v;
    return [a.map((value, axis) => value + along[axis] * length * v + radial[axis] * radius), radial.map((value, axis) => value * length + along[axis] * (r1 - r2))];
  }, color);
  disc(batch, a, along.map((value) => -value), across, second, r1, steps, color);
  if (r2 > 1e-6) disc(batch, b, along, across, second, r2, steps, color);
}

// Torus around an axis, part of a turn when arc is given
function ring(batch, part, color) {
  const [along, across, second] = basis(part.axis);
  const start = part.start || 0;
  const arc = part.arc || Math.PI * 2;
  const [tubeSteps, ringSteps] = ROUND.ring;
  grid(batch, ringSteps, tubeSteps, (u, v) => {
    const angle = start + u * arc;
    const out = across.map((value, axis) => value * Math.cos(angle) + second[axis] * Math.sin(angle));
    const tube = v * Math.PI * 2;
    const normal = out.map((value, axis) => value * Math.cos(tube) + along[axis] * Math.sin(tube));
    return [part.c.map((value, axis) => value + out[axis] * part.r + normal[axis] * part.tube), normal];
  }, color);
}

function box(batch, part, color) {
  const half = part.size.map((value) => value / 2);
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const normal = [0, 0, 0];
      normal[axis] = sign;
      const uAxis = (axis + 1) % 3;
      const vAxis = (axis + 2) % 3;
      const start = batch.positions.length / 3;
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const corner = [...part.c];
        corner[axis] += sign * half[axis];
        corner[uAxis] += du * half[uAxis];
        corner[vAxis] += dv * half[vAxis];
        batch.positions.push(...corner);
        batch.normals.push(...normal);
        batch.colors.push(...color);
        batch.uvs.push((du + 1) / 2, (dv + 1) / 2);
      }
      batch.index.push(...(sign > 0 ? [start, start + 1, start + 2, start, start + 2, start + 3] : [start, start + 2, start + 1, start, start + 3, start + 2]));
    }
  }
}

// Adds one part's triangles to a batch
function tessellate(batch, part, color) {
  if (part.kind === 'sphere') {
    const squash = part.squash || [1, 1, 1];
    ellipsoid(batch, part.c, squash.map((value) => value * part.r), SMOOTH_PARTS.includes(part.name) ? ROUND.head : ROUND.sphere, color);
  } else if (part.kind === 'dome') ellipsoid(batch, part.c, [part.r, part.r, part.h], ROUND.head, color, 0.5);
  else if (part.kind === 'bowl') ellipsoid(batch, part.c, [part.r, part.r, part.h], ROUND.head, color, 0, 0.5);
  else if (part.kind === 'cone') cone(batch, part.a, part.b, part.r1, part.r2, color);
  else if (part.kind === 'capsule') {
    cone(batch, part.a, part.b, part.r, part.r, color, ROUND.capsule[0]);
    for (const end of [part.a, part.b]) ellipsoid(batch, end, [part.r, part.r, part.r], ROUND.capsule, color);
  } else if (part.kind === 'ring') ring(batch, part, color);
  else box(batch, part, color);
}

// Batch a part belongs to
const batchOf = (part) => (part.glow ? 'glow' : part.finish ? 'finish' : part.pattern ? 'pattern' : part.gloss ? 'gloss' : 'matte');

// Triangles per bone and material: {bones: {head: {matte, gloss, pattern, finish, glow}}, pattern, finish}
export function figureBatches(figure) {
  const palette = figureColors(figure.params);
  const bones = {};
  for (const part of figure.parts) {
    const key = batchOf(part);
    bones[part.bone] = bones[part.bone] || Object.fromEntries(BATCHES.map((name) => [name, emptyBatch()]));
    const hex = part.hex !== undefined ? part.hex : palette[part.color];
    tessellate(bones[part.bone][key], part, linearColor(key === 'pattern' ? 0xffffff : hex));
  }
  const patterned = figure.parts.find((part) => part.pattern);
  const tier = figure.params.tier || null;
  return { bones, pattern: patterned ? { ...figure.params.pattern, base: palette[patterned.color] } : null, finish: tier && figure.parts.some((part) => part.finish) ? tier.finish : null };
}

// Every batch in one list with per vertex sheen and sampler codes, for thumbnails
export function figureSurface(figure, keep = () => true) {
  const { bones, pattern, finish } = figureBatches(figure);
  const sheenOf = { matte: 0, gloss: SHEEN.gloss, pattern: 0, finish: finish ? FINISH_SHEEN[finish] : 0, glow: SHEEN.glow };
  const out = { positions: [], normals: [], colors: [], uvs: [], gloss: [], mask: [], index: [] };
  for (const [bone, batches] of Object.entries(bones)) {
    if (!keep(bone)) continue;
    for (const [key, batch] of Object.entries(batches)) {
      const offset = out.positions.length / 3;
      out.positions.push(...batch.positions);
      out.normals.push(...batch.normals);
      out.colors.push(...batch.colors);
      out.uvs.push(...batch.uvs);
      for (let vertex = 0; vertex < batch.positions.length / 3; vertex++) {
        out.gloss.push(sheenOf[key]);
        out.mask.push(MASK[key] || 0);
      }
      out.index.push(...batch.index.map((corner) => corner + offset));
    }
  }
  return { ...out, pattern, finish };
}

export const FIGURE_VIEW = { azimuth: -68, elevation: 10 }; // portraits: front three-quarter, slightly above
const CARD_BELOW_NECK = 0.24; // card crop this far under the shoulders, share of height
const CARD_ABOVE_HEAD = 0.04; // card room over the head, share of height
const CARD_HALF_M = 0.8; // card portrait half height, metres, the same for every resident
const CARD_DROP_M = 0.2; // card portrait centre this far under the head centre, metres

// Head-and-shoulders crop line and top, mm
export function cardFrame(figure) {
  return { bottom: figure.joints.neck[2] - CARD_BELOW_NECK * figure.heightMm, top: figureTopOf(figure) + CARD_ABOVE_HEAD * figure.heightMm };
}

const figureTopOf = (figure) => Math.max(...figure.parts.filter((part) => part.bone === 'head').map((part) => (part.kind === 'sphere' ? part.c[2] + part.r : part.kind === 'dome' ? part.c[2] + part.h : part.c ? part.c[2] + (part.r || 0) : 0)));

// Card view window: fixed on the head for everyone, whatever they wear or carry
export function cardWindow(figure, width, height) {
  const { right, up } = viewBasis(FIGURE_VIEW);
  const mmPerM = figure.heightMm / figure.params.height;
  const centre = figure.joints.head.map((value, axis) => value - (axis === 2 ? CARD_DROP_M * mmPerM : 0));
  const half = CARD_HALF_M * mmPerM;
  const middleX = dot3(centre, right);
  const middleY = dot3(centre, up);
  return { minX: middleX - half * (width / height), maxX: middleX + half * (width / height), minY: middleY - half, maxY: middleY + half };
}

// Portrait pixels from the 3D figure with the module thumbnail renderer; frame 'card' or 'full'
export function figurePortrait(figure, { width, height, frame = 'full' }) {
  const surface = figureSurface(figure);
  const { right, up } = viewBasis(FIGURE_VIEW);
  const flat = (index) => {
    const point = surface.positions.slice(index * 3, index * 3 + 3);
    return [dot3(point, right), dot3(point, up), point[2]];
  };
  const count = surface.positions.length / 3;
  let bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let vertex = 0; vertex < count; vertex++) {
    const [x, y] = flat(vertex);
    bounds = { minX: Math.min(bounds.minX, x), maxX: Math.max(bounds.maxX, x), minY: Math.min(bounds.minY, y), maxY: Math.max(bounds.maxY, y) };
  }
  if (frame === 'card') bounds = cardWindow(figure, width, height);
  // Mask 1 paints the pattern; mask 2 shades the part's own colour by its finish
  const sample = surface.pattern || surface.finish ? (u, v, mask, base) => (mask === MASK.finish ? base.map((value) => value * finishAt(surface.finish, u, v)) : linearColor(patternAt(surface.pattern, surface.pattern.base, u, v))) : null;
  return rasterThumb(Float32Array.from(surface.positions), Uint32Array.from(surface.index), Float32Array.from(surface.colors), width, {
    height,
    view: FIGURE_VIEW,
    bounds,
    normals: Float32Array.from(surface.normals),
    gloss: Uint8Array.from(surface.gloss),
    pattern: sample ? { uvs: Float32Array.from(surface.uvs), mask: Uint8Array.from(surface.mask), sample } : null,
  });
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
