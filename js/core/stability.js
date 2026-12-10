import { jointGroups, bodyItems } from './supports.js';
import { STABILITY_MARGIN } from '../config.js';
import { convexHull, hullDistance, nearestInHull } from './hull.js';
import { solveFeasible } from './simplex.js';

const AREA_EPS = 1e-6; // smallest contact area
const INSIDE_EPS = 1e-7; // hull boundary tolerance
const LENGTH_EPS = 1e-6; // shortest contact edge
const SINGULAR_EPS = 1e-9; // collinear support points
const PULL_TOL = 1e-9; // tension allowed as rounding
const POINT_EPS = 1e-9; // same support point
const FORCE_EPS = 1e-12; // force treated as zero
const LP_MAX_VARIABLES = 6000; // global solve size limit
const levelKey = (height) => Math.round(height * 1000);

// Faces a body rests on and offers, default its cell rectangles
const bottomsOf = (body) => body.bottoms || [{ z: body.z0, rects: body.rects }];
const topsOf = (body) => body.tops || [{ z: body.z1, rects: body.rects }];
// An arch group ranks by its highest floor, so what holds any member comes after it
const restOf = (body) => {
  if (body.rest !== undefined) return body.rest;
  const faces = bottomsOf(body);
  return faces.length === 0 ? body.z1 : Math.min(...faces.map((face) => face.z));
};

function massOf(body) {
  if (body.mass) return body.mass;
  let area = 0;
  let momentX = 0;
  let momentY = 0;
  for (const [minX, minY, maxX, maxY] of body.rects) {
    const rectArea = (maxX - minX) * (maxY - minY);
    area += rectArea;
    momentX += rectArea * (minX + maxX) * 0.5;
    momentY += rectArea * (minY + maxY) * 0.5;
  }
  const density = body.density === undefined ? 1 : body.density;
  if (!body.lumps || body.lumps.length === 0) {
    return {
      weight: area * (body.z1 - body.z0) * density,
      x: momentX / area,
      y: momentY / area,
    };
  }
  // Protrusions and notches shift the weight
  const height = body.z1 - body.z0;
  let volume = area * height;
  momentX *= height;
  momentY *= height;
  for (const lump of body.lumps) {
    volume += lump.volume;
    momentX += lump.volume * lump.x;
    momentY += lump.volume * lump.y;
  }
  return { weight: volume * density, x: momentX / volume, y: momentY / volume };
}

// Contact patches under each body
function findContacts(bodies) {
  const tops = new Map();
  for (const body of bodies) {
    for (const face of topsOf(body)) {
      const key = levelKey(face.z);
      if (!tops.has(key)) tops.set(key, []);
      tops.get(key).push({ body, rects: face.rects });
    }
  }
  const contacts = new Map();
  for (const body of bodies) {
    const patches = [];
    for (const face of bottomsOf(body)) {
      if (levelKey(face.z) === 0) {
        for (const rect of face.rects) patches.push({ lower: 0, rect });
        continue;
      }
      for (const lower of tops.get(levelKey(face.z)) || []) {
        if (lower.body === body) continue;
        for (const upperRect of face.rects) {
          for (const lowerRect of lower.rects) {
            const minX = Math.max(upperRect[0], lowerRect[0]);
            const minY = Math.max(upperRect[1], lowerRect[1]);
            const maxX = Math.min(upperRect[2], lowerRect[2]);
            const maxY = Math.min(upperRect[3], lowerRect[3]);
            if (maxX - minX > LENGTH_EPS && maxY - minY > LENGTH_EPS && (maxX - minX) * (maxY - minY) > AREA_EPS) {
              patches.push({ lower: lower.body.id, rect: [minX, minY, maxX, maxY] });
            }
          }
        }
      }
    }
    contacts.set(body.id, patches);
  }
  return contacts;
}

function findGrounded(bodies, contacts) {
  const grounded = new Set([0]);
  const ordered = bodies.slice().sort((bodyA, bodyB) => restOf(bodyA) - restOf(bodyB));
  for (const body of ordered) {
    if (contacts.get(body.id).some((patch) => grounded.has(patch.lower))) grounded.add(body.id);
  }
  return grounded;
}

function patchCorners(rect, margin) {
  let [minX, minY, maxX, maxY] = rect;
  if (maxX - minX > 2 * margin) {
    minX += margin;
    maxX -= margin;
  } else {
    minX = maxX = (minX + maxX) * 0.5;
  }
  if (maxY - minY > 2 * margin) {
    minY += margin;
    maxY -= margin;
  } else {
    minY = maxY = (minY + maxY) * 0.5;
  }
  return [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
}

function supportPoints(patches, grounded, margin) {
  const points = [];
  for (const patch of patches) {
    if (!grounded.has(patch.lower)) continue;
    for (const corner of patchCorners(patch.rect, margin)) {
      points.push({ x: corner[0], y: corner[1], lower: patch.lower });
    }
  }
  return points;
}

// Linear pressure, dropping points that would pull
function spreadLoad(points, total, loadX, loadY) {
  let active = points.map((point, index) => index);
  while (active.length >= 3) {
    let count = 0, sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, sumYY = 0;
    for (const index of active) {
      const offsetX = points[index].x - loadX;
      const offsetY = points[index].y - loadY;
      count++;
      sumX += offsetX;
      sumY += offsetY;
      sumXX += offsetX * offsetX;
      sumXY += offsetX * offsetY;
      sumYY += offsetY * offsetY;
    }
    const determinant =
      count * (sumXX * sumYY - sumXY * sumXY) -
      sumX * (sumX * sumYY - sumXY * sumY) +
      sumY * (sumX * sumXY - sumXX * sumY);
    if (Math.abs(determinant) < SINGULAR_EPS) break;
    const base = (total * (sumXX * sumYY - sumXY * sumXY)) / determinant;
    const slopeX = (-total * (sumX * sumYY - sumXY * sumY)) / determinant;
    const slopeY = (total * (sumX * sumXY - sumXX * sumY)) / determinant;
    const forces = new Float64Array(points.length);
    let worst = -1;
    let worstForce = -PULL_TOL * total;
    for (const index of active) {
      const force = base + slopeX * (points[index].x - loadX) + slopeY * (points[index].y - loadY);
      forces[index] = force;
      if (force < worstForce) {
        worstForce = force;
        worst = index;
      }
    }
    if (worst < 0) {
      for (let index = 0; index < forces.length; index++) forces[index] = Math.max(0, forces[index]);
      return forces;
    }
    active = active.filter((index) => index !== worst);
  }
  return null;
}

// Three hull corners that carry the load
function cornerLoad(points, total, loadX, loadY) {
  const hull = convexHull(points.map((point) => [point.x, point.y]));
  const forces = new Float64Array(points.length);
  const indexOf = (corner) =>
    points.findIndex((point) => Math.abs(point.x - corner[0]) < POINT_EPS && Math.abs(point.y - corner[1]) < POINT_EPS);
  if (hull.length === 1) {
    forces[indexOf(hull[0])] = total;
    return forces;
  }
  if (hull.length === 2) {
    const span = Math.hypot(hull[1][0] - hull[0][0], hull[1][1] - hull[0][1]);
    const along = Math.hypot(loadX - hull[0][0], loadY - hull[0][1]) / span;
    forces[indexOf(hull[0])] += total * (1 - along);
    forces[indexOf(hull[1])] += total * along;
    return forces;
  }
  let bestTriangle = null;
  let bestWorst = -Infinity;
  for (let index = 1; index < hull.length - 1; index++) {
    const [cornerA, cornerB, cornerC] = [hull[0], hull[index], hull[index + 1]];
    const area =
      (cornerB[0] - cornerA[0]) * (cornerC[1] - cornerA[1]) -
      (cornerB[1] - cornerA[1]) * (cornerC[0] - cornerA[0]);
    const weightB =
      ((loadX - cornerA[0]) * (cornerC[1] - cornerA[1]) - (loadY - cornerA[1]) * (cornerC[0] - cornerA[0])) / area;
    const weightC =
      ((cornerB[0] - cornerA[0]) * (loadY - cornerA[1]) - (cornerB[1] - cornerA[1]) * (loadX - cornerA[0])) / area;
    const weights = [1 - weightB - weightC, weightB, weightC];
    const worst = Math.min(...weights);
    if (worst > bestWorst) {
      bestWorst = worst;
      bestTriangle = { corners: [cornerA, cornerB, cornerC], weights };
    }
  }
  bestTriangle.corners.forEach((corner, index) => {
    forces[indexOf(corner)] += total * Math.max(0, bestTriangle.weights[index]);
  });
  return forces;
}

function greedyPass(bodies, contacts, grounded, masses, margin) {
  const incoming = new Map();
  const failed = new Map();
  const interfaces = [];
  const resultants = new Map();
  const ordered = bodies
    .filter((body) => grounded.has(body.id))
    .sort((bodyA, bodyB) => restOf(bodyB) - restOf(bodyA));
  for (const body of ordered) {
    const mass = masses.get(body.id);
    let total = mass.weight;
    let momentX = mass.weight * mass.x;
    let momentY = mass.weight * mass.y;
    for (const load of incoming.get(body.id) || []) {
      total += load.force;
      momentX += load.force * load.x;
      momentY += load.force * load.y;
    }
    let loadX = momentX / total;
    let loadY = momentY / total;
    const points = supportPoints(contacts.get(body.id), grounded, margin);
    const hull = convexHull(points.map((point) => [point.x, point.y]));
    const inside = hullDistance(hull, loadX, loadY);
    resultants.set(body.id, { x: loadX, y: loadY, total });
    // Past the edge fails; on the edge only warns
    const tips = inside < INSIDE_EPS;
    if (inside < -INSIDE_EPS) {
      failed.set(body.id, inside);
      [loadX, loadY] = nearestInHull(hull, loadX, loadY);
    }
    const forces = spreadLoad(points, total, loadX, loadY) || cornerLoad(points, total, loadX, loadY);
    const perLower = new Map();
    points.forEach((point, index) => {
      if (forces[index] <= 0) return;
      let entry = perLower.get(point.lower);
      if (!entry) perLower.set(point.lower, (entry = { force: 0, x: 0, y: 0 }));
      entry.force += forces[index];
      entry.x += forces[index] * point.x;
      entry.y += forces[index] * point.y;
    });
    for (const [lower, entry] of perLower) {
      const load = { force: entry.force, x: entry.x / entry.force, y: entry.y / entry.force };
      interfaces.push({ upper: body.id, lower, force: load.force, x: load.x, y: load.y, z: body.z0 });
      // A body at or past its edge loads nothing below
      if (lower !== 0 && !tips) {
        if (!incoming.has(lower)) incoming.set(lower, []);
        incoming.get(lower).push(load);
      }
    }
  }
  return { failed, interfaces, resultants };
}

// Whole structure force balance as one linear program
function globalSolve(bodies, contacts, grounded, masses, margin) {
  const live = bodies.filter((body) => grounded.has(body.id));
  const rowOf = new Map();
  live.forEach((body, index) => rowOf.set(body.id, index * 3));
  const rows = Array.from({ length: live.length * 3 }, () => []);
  const rhs = new Float64Array(live.length * 3);
  const variables = [];
  let scale = 1;
  for (const body of live) {
    for (const rect of body.rects) scale = Math.max(scale, Math.abs(rect[0]), Math.abs(rect[1]), Math.abs(rect[2]), Math.abs(rect[3]));
  }
  let weightScale = 0;
  for (const body of live) weightScale = Math.max(weightScale, masses.get(body.id).weight);
  for (const body of live) {
    const mass = masses.get(body.id);
    const row = rowOf.get(body.id);
    rhs[row] = mass.weight / weightScale;
    rhs[row + 1] = (mass.weight / weightScale) * (mass.x / scale);
    rhs[row + 2] = (mass.weight / weightScale) * (mass.y / scale);
    for (const point of supportPoints(contacts.get(body.id), grounded, margin)) {
      const column = variables.length;
      variables.push({ upper: body.id, lower: point.lower, x: point.x, y: point.y, z: body.z0 });
      rows[row].push([column, 1]);
      rows[row + 1].push([column, point.x / scale]);
      rows[row + 2].push([column, point.y / scale]);
      if (point.lower !== 0) {
        const lowerRow = rowOf.get(point.lower);
        rows[lowerRow].push([column, -1]);
        rows[lowerRow + 1].push([column, -point.x / scale]);
        rows[lowerRow + 2].push([column, -point.y / scale]);
      }
    }
  }
  if (variables.length > LP_MAX_VARIABLES) return null;
  const solution = solveFeasible(rows, rhs, variables.length);
  if (!solution) return null;
  const merged = new Map();
  variables.forEach((variable, index) => {
    const force = solution[index] * weightScale;
    if (force <= FORCE_EPS) return;
    const key = variable.upper + ':' + variable.lower;
    let entry = merged.get(key);
    if (!entry) merged.set(key, (entry = { upper: variable.upper, lower: variable.lower, force: 0, x: 0, y: 0, z: variable.z }));
    entry.force += force;
    entry.x += force * variable.x;
    entry.y += force * variable.y;
  });
  return [...merged.values()].map((entry) => ({ ...entry, x: entry.x / entry.force, y: entry.y / entry.force }));
}

function interfaceMargins(interfaces, contacts) {
  for (const contact of interfaces) {
    const corners = [];
    for (const patch of contacts.get(contact.upper)) {
      if (patch.lower === contact.lower) corners.push(...patchCorners(patch.rect, 0));
    }
    contact.margin = hullDistance(convexHull(corners), contact.x, contact.y);
  }
}

// A support group as one rigid body
function mergeGroups(bodies) {
  const groups = jointGroups(bodyItems(bodies));
  if (groups.length === 0) return { merged: bodies, groups };
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const grouped = new Set(groups.flatMap((group) => group.members));
  const merged = bodies.filter((body) => !grouped.has(body.id));
  for (const group of groups) {
    const parts = group.members.map((id) => byId.get(id));
    const masses = parts.map(massOf);
    const weight = masses.reduce((sum, mass) => sum + mass.weight, 0);
    const mass = { weight, x: masses.reduce((sum, part) => sum + part.weight * part.x, 0) / weight, y: masses.reduce((sum, part) => sum + part.weight * part.y, 0) / weight };
    const bottoms = parts.flatMap(bottomsOf);
    merged.push({
      ...(group.arched ? { rest: Math.max(...bottoms.map((face) => face.z)) } : {}),
      id: group.members[0],
      rects: parts.flatMap((part) => part.rects),
      z0: Math.min(...parts.map((part) => part.z0)),
      z1: Math.max(...parts.map((part) => part.z1)),
      bottoms,
      tops: parts.flatMap(topsOf),
      mass,
      members: group.members,
    });
  }
  return { merged, groups, byId };
}

export function quickStable(given, margin = STABILITY_MARGIN) {
  const bodies = mergeGroups(given).merged;
  const contacts = findContacts(bodies);
  const grounded = findGrounded(bodies, contacts);
  if (grounded.size - 1 !== bodies.length) return false;
  const masses = new Map(bodies.map((body) => [body.id, massOf(body)]));
  return greedyPass(bodies, contacts, grounded, masses, margin).failed.size === 0;
}

export function checkStability(given, options = {}) {
  const { merged: bodies, groups, byId } = mergeGroups(given);
  const margin = options.margin === undefined ? STABILITY_MARGIN : options.margin;
  const contacts = findContacts(bodies);
  const grounded = findGrounded(bodies, contacts);
  const masses = new Map(bodies.map((body) => [body.id, massOf(body)]));
  const modules = new Map();
  for (const body of bodies) {
    modules.set(body.id, {
      status: grounded.has(body.id) ? 'pass' : 'fail',
      reason: grounded.has(body.id) ? '' : 'No load path to the plinth',
      margin: grounded.has(body.id) ? Infinity : -Infinity,
      supports: [...new Set(contacts.get(body.id).map((patch) => patch.lower))],
      com: masses.get(body.id),
    });
  }
  const strict = greedyPass(bodies, contacts, grounded, masses, margin);
  let interfaces = strict.interfaces;
  let method = 'direct';
  if (strict.failed.size > 0) {
    const loose = margin > 0 ? greedyPass(bodies, contacts, grounded, masses, 0) : strict;
    const strictGlobal = options.skipGlobal ? null : globalSolve(bodies, contacts, grounded, masses, margin);
    if (strictGlobal) {
      interfaces = strictGlobal;
      method = 'global';
    } else if (loose.failed.size === 0) {
      interfaces = loose.interfaces;
      for (const bodyId of strict.failed.keys()) {
        modules.get(bodyId).status = 'warn';
        modules.get(bodyId).reason = 'Inside the safety margin';
      }
    } else {
      const looseGlobal = options.skipGlobal || margin === 0 ? null : globalSolve(bodies, contacts, grounded, masses, 0);
      if (looseGlobal) {
        interfaces = looseGlobal;
        method = 'global';
        for (const bodyId of strict.failed.keys()) {
          modules.get(bodyId).status = 'warn';
          modules.get(bodyId).reason = 'Inside the safety margin';
        }
      } else {
        interfaces = loose.interfaces;
        for (const bodyId of strict.failed.keys()) {
          modules.get(bodyId).status = 'warn';
          modules.get(bodyId).reason = 'Inside the safety margin';
        }
        for (const bodyId of loose.failed.keys()) {
          modules.get(bodyId).status = 'fail';
          modules.get(bodyId).reason = 'Load falls outside its support';
        }
      }
    }
  }
  interfaceMargins(interfaces, contacts);
  let critical = null;
  for (const contact of interfaces) {
    const upper = modules.get(contact.upper);
    upper.margin = Math.min(upper.margin, contact.margin);
    if (!critical || contact.margin < critical.margin) critical = contact;
  }
  for (const [bodyId, overshoot] of strict.failed) {
    const entry = modules.get(bodyId);
    if (entry.status === 'fail') entry.margin = Math.min(entry.margin, overshoot);
  }
  // Members share the group verdict, carried by the lead
  for (const group of groups) {
    const lead = group.members[0];
    const shared = modules.get(lead);
    for (const id of group.members) {
      const com = massOf(byId.get(id));
      modules.set(id, { ...shared, com, group: group.members, supports: id === lead ? shared.supports : [lead] });
      if (id !== lead) interfaces.push({ upper: id, lower: lead, force: com.weight, x: com.x, y: com.y, z: byId.get(id).z0, margin: shared.margin, rigid: true });
    }
  }
  let status = 'pass';
  for (const entry of modules.values()) {
    if (entry.status === 'fail') status = 'fail';
    else if (entry.status === 'warn' && status !== 'fail') status = 'warn';
  }
  return { status, modules, interfaces, critical, method };
}
