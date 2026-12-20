import { CELL_MM, STORY_MM } from '../config.js';

export const SUPPORT_FAMILIES = ['support']; // families that spread what they carry
export const GROUP_REACH = 1; // cells a group reaches past its support, so at most 3 by 3
export const ARCH_FAMILIES = ['archway']; // spans carried by the modules at both ends
export const WALL_SPAN_FAMILIES = ['gantry']; // Arcology spans whose ends may hang on a wall at their level

// Both ends of a span along its long side: its end cells and the cells just past them
export function spanEnds(cells) {
  const extent = (axis) => Math.max(...cells.map((cell) => cell[axis])) - Math.min(...cells.map((cell) => cell[axis]));
  const axis = extent(0) >= extent(1) ? 0 : 1;
  const along = cells.map((cell) => cell[axis]);
  return [[Math.min(...along), -1], [Math.max(...along), 1]].map(([value, step]) => {
    const end = cells.filter((cell) => cell[axis] === value);
    return { end, past: end.map(([cellX, cellY]) => (axis === 0 ? [cellX + step, cellY] : [cellX, cellY + step])) };
  });
}

// Cells just past both ends of an arch, along its span
export function archEnds(cells, rot) {
  const axis = rot & 1;
  const along = cells.map((cell) => cell[axis]);
  const at = (value) => (axis === 0 ? [value, cells[0][1]] : [cells[0][0], value]);
  return [at(Math.min(...along) - 1), at(Math.max(...along) + 1)];
}

// Module item holding a cell at an arch's level, never another arch
const holderAt = (items, arch, [cellX, cellY]) => items.find((item) => !item.ends && item.z0 <= arch.z0 && arch.z0 < item.z1 && item.cells.some(([x, y]) => x === cellX && y === cellY));

// Arches join the modules at both ends; a group's floors must sit under all its tops
function withArches(items, groups) {
  const arches = items.filter((item) => item.ends);
  // A span end with nothing under it hangs on the module just past it
  const rests = (item, [cellX, cellY]) => items.some((other) => other.id !== item.id && other.z1 === item.z0 && other.cells.some(([x, y]) => x === cellX && y === cellY));
  const hung = items.filter((item) => item.spanEnds && item.z0 > 0).map((item) => [item, item.spanEnds.filter(({ end }) => !end.some((cell) => rests(item, cell))).map(({ past }) => past.map((cell) => holderAt(items, item, cell)).find(Boolean)).filter(Boolean)]).filter(([, held]) => held.length > 0);
  if (arches.length === 0 && hung.length === 0) return groups;
  const joined = new Set(hung.map(([item]) => item.id));
  const parent = new Map();
  const find = (id) => {
    while (parent.has(id) && parent.get(id) !== id) id = parent.get(id);
    return id;
  };
  const join = (first, second) => {
    if (!parent.has(first)) parent.set(first, first);
    if (!parent.has(second)) parent.set(second, second);
    parent.set(find(first), find(second));
  };
  for (const group of groups) for (const id of group.members) join(group.members[0], id);
  const spans = [];
  for (const arch of arches) {
    const held = arch.ends.map((cell) => holderAt(items, arch, cell));
    if (held.every(Boolean)) spans.push([arch, held]);
  }
  spans.push(...hung);
  for (const [arch, held] of spans) for (const item of held) join(arch.id, item.id);
  const byId = new Map(items.map((item) => [item.id, item]));
  const parts = new Map();
  for (const id of parent.keys()) {
    const root = find(id);
    if (!parts.has(root)) parts.set(root, []);
    parts.get(root).push(id);
  }
  const carried = new Map(groups.map((group) => [group.members[0], group.support]));
  const merged = [];
  for (const members of parts.values()) {
    members.sort((first, second) => first - second);
    const own = members.map((id) => byId.get(id));
    const floor = Math.max(...own.map((item) => item.z0));
    const roof = Math.min(...own.map((item) => item.z1));
    // A member lower than the arch's floor would load the group from below: its support groups stand alone
    if (own.some((item) => item.ends || joined.has(item.id)) && floor >= roof) {
      merged.push(...groups.filter((group) => members.includes(group.members[0])));
      continue;
    }
    const support = members.map((id) => carried.get(id)).find((id) => id !== undefined);
    merged.push({ support: support === undefined ? null : support, members, arched: own.some((item) => item.ends || joined.has(item.id)) });
  }
  return merged.sort((first, second) => first.members[0] - second.members[0]);
}

const sideBySide = (first, second) => first.cells.some(([x, y]) => second.cells.some(([otherX, otherY]) => Math.abs(otherX - x) + Math.abs(otherY - y) === 1));

// Rigid groups over supports, within a 3 by 3 window
export function rigidGroups(items) {
  const groups = [];
  const taken = new Set();
  const supports = items.filter((item) => item.support && item.cells.length === 1).sort((first, second) => first.z1 - second.z1 || first.id - second.id);
  for (const support of supports) {
    const [cellX, cellY] = support.cells[0];
    const level = items.filter((item) => !item.support && !item.ends && item.z0 === support.z1 && !taken.has(item.id));
    const above = level.find((item) => item.cells.some(([x, y]) => x === cellX && y === cellY));
    if (!above) continue;
    const inWindow = (item) => item.cells.every(([x, y]) => Math.abs(x - cellX) <= GROUP_REACH && Math.abs(y - cellY) <= GROUP_REACH);
    if (!inWindow(above)) continue;
    // Window modules joined side by side
    const members = [above];
    const pool = level.filter((item) => item !== above && inWindow(item));
    for (let grew = true; grew; ) {
      grew = false;
      for (const item of pool) {
        if (members.includes(item) || !members.some((member) => sideBySide(item, member))) continue;
        members.push(item);
        grew = true;
      }
    }
    members.sort((first, second) => first.id - second.id);
    if (members.length < 2) continue;
    for (const member of members) taken.add(member.id);
    groups.push({ support: support.id, members: members.map((member) => member.id) });
  }
  return groups;
}

// Rigid bodies for both checks: support groups, joined by arches to their end walls
export const jointGroups = (items) => withArches(items, rigidGroups(items));

// Group items from placed modules, in cells and stories
export const moduleItems = (modules, cellsOf) => modules.map((instance) => {
  const cells = cellsOf(instance);
  const item = { id: instance.id, cells, z0: instance.z, z1: instance.z + instance.h, support: SUPPORT_FAMILIES.includes(instance.family) };
  if (ARCH_FAMILIES.includes(instance.family)) item.ends = archEnds(cells, instance.rot);
  if (WALL_SPAN_FAMILIES.includes(instance.family) && !instance.dock) item.spanEnds = spanEnds(cells);
  return item;
});

// Group items from stability bodies: cell rectangles and heights in mm
export const bodyItems = (bodies) => bodies.map((body) => ({
  id: body.id,
  cells: body.rects.map(([minX, minY]) => [Math.round(minX / CELL_MM), Math.round(minY / CELL_MM)]),
  z0: Math.round(body.z0 / STORY_MM),
  z1: Math.round(body.z1 / STORY_MM),
  support: !!body.support,
  ...(body.ends ? { ends: body.ends } : {}),
  ...(body.spanEnds ? { spanEnds: body.spanEnds } : {}),
}));

// True when a module would hang as a member of a support's group
export function groupCarried(modules, instance, cellsOf) {
  const items = moduleItems([...modules.filter((other) => other.id !== instance.id), instance], cellsOf);
  return rigidGroups(items).some((group) => group.members.includes(instance.id));
}
