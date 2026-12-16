// Stickers shaken about inside the sticker bag badge: light 2D physics in the bag box units
const BAG_INNER = { left: 36, right: 220, top: 111, bottom: 274 }; // inside the walls, below the label
const BAG_GRAVITY = 900; // pull in units per second squared
const BAG_TILT_GAIN = 1.6; // gravity turns this many degrees per degree the bag turns sideways
const BAG_DAMPING = 2.6; // speed lost per second, so a shake settles in about 1.5 s
const BAG_SPIN_DAMPING = 4; // turning speed lost per second
const BAG_BOUNCE = 0.3; // soft bounce off walls and each other
const BAG_REST_SPEED = 40; // slower hits than this do not bounce
const BAG_WALL_GRIP = 0.6; // wall friction: most sliding a hit can stop, share of its push
const BAG_PAIR_SPIN = 0.1; // share of a glancing bump that turns the stickers
const BAG_REST_SPIN_KEEP = 0.85; // turning kept per step while resting on a wall
const BAG_STICK = [8, 0.2]; // a resting sticker slower than this (units a second, turn a second) sticks
const BAG_TURN_MAX = 15; // a sticker turns at most this far from where it lay, degrees
const BAG_CONTACT_SHARE = 0.7; // sticker contact circle, share of its inner radius; stickers may lie partly on each other
const BAG_INERTIA_SHARE = 0.35; // turning inertia, share of radius squared
const BAG_STEP_S = 1 / 120; // physics step
const BAG_MAX_FRAME_S = 0.05; // longest frame stepped at once
const BAG_CALM_S = [0.9, 1.5]; // after the last shake: damping rises from the first, all still at the second
const BAG_CALM_DAMPING = 14; // most extra speed lost per second while calming
const BAG_SHAKE = 26; // sticker speed kicked per degree the bag turns in one move

export const BAG_BOX = BAG_INNER;

const turnBy = ([x, y], degrees) => {
  const angle = (degrees * Math.PI) / 180;
  return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
};

// Bodies at the default layout: centre, turn, speeds, hull around the centre, contact radius
export function bagBodies(stickers) {
  return stickers.map((sticker) => {
    const centre = sticker.hull.reduce((sum, point) => [sum[0] + point[0] / sticker.hull.length, sum[1] + point[1] / sticker.hull.length], [0, 0]);
    const hull = sticker.hull.map((point) => [point[0] - centre[0], point[1] - centre[1]]);
    const inner = Math.min(...hull.map((point) => Math.hypot(...point)));
    const outer = Math.max(...hull.map((point) => Math.hypot(...point)));
    const offset = turnBy(centre, sticker.turn);
    return { x: sticker.x + offset[0], y: sticker.y + offset[1], turn: sticker.turn, rest: sticker.turn, vx: 0, vy: 0, spin: 0, hull, centre, radius: inner * BAG_CONTACT_SHARE, inertia: BAG_INERTIA_SHARE * outer * outer };
  });
}

// Where a body's leaf base sits and its turn, for drawing
export const stickerPose = (body) => {
  const offset = turnBy(body.centre, body.turn);
  return { x: body.x - offset[0], y: body.y - offset[1], turn: body.turn };
};

// Gravity in the bag's plane for a turn of the bag, degrees about its upright axis
export function bagGravity(rotateY) {
  const angle = (rotateY * BAG_TILT_GAIN * Math.PI) / 180;
  return [Math.sin(angle) * BAG_GRAVITY, Math.cos(angle) * BAG_GRAVITY];
}

// A move of the bag: the stickers lag behind it
export function shakeBag(bodies, turnX, turnY) {
  for (const body of bodies) {
    body.vx -= turnY * BAG_SHAKE;
    body.vy += turnX * BAG_SHAKE;
  }
}

// Push a body back inside the walls at its deepest hull point, bouncing and turning it
function wallHit(body) {
  const walls = [[1, 0, BAG_INNER.left], [-1, 0, -BAG_INNER.right], [0, 1, BAG_INNER.top], [0, -1, -BAG_INNER.bottom]];
  for (let pass = 0; pass < 2; pass++) {
    for (const [nx, ny, edge] of walls) {
      let deepest = null;
      for (const local of body.hull) {
        const [px, py] = turnBy(local, body.turn);
        const depth = edge - ((body.x + px) * nx + (body.y + py) * ny);
        if (depth > 0 && (!deepest || depth > deepest.depth)) deepest = { depth, r: [px, py] };
      }
      if (!deepest) continue;
      body.x += nx * deepest.depth;
      body.y += ny * deepest.depth;
      const [rx, ry] = deepest.r;
      const pointVx = body.vx - body.spin * ry;
      const pointVy = body.vy + body.spin * rx;
      const into = pointVx * nx + pointVy * ny;
      if (into >= 0) continue;
      const bounce = -into > BAG_REST_SPEED ? BAG_BOUNCE : 0;
      const arm = rx * ny - ry * nx;
      const impulse = (-(1 + bounce) * into) / (1 + (arm * arm) / body.inertia);
      body.vx += impulse * nx;
      body.vy += impulse * ny;
      body.spin += (impulse * arm) / body.inertia;
      // Friction along the wall: sliding slows, and the sticker turns a little
      const [tx, ty] = [-ny, nx];
      const slide = (body.vx - body.spin * ry) * tx + (body.vy + body.spin * rx) * ty;
      const armAlong = rx * ty - ry * tx;
      const grip = Math.max(-BAG_WALL_GRIP * impulse, Math.min(BAG_WALL_GRIP * impulse, -slide / (1 + (armAlong * armAlong) / body.inertia)));
      body.vx += grip * tx;
      body.vy += grip * ty;
      body.spin += (grip * armAlong) / body.inertia;
      if (bounce) continue;
      body.spin *= BAG_REST_SPIN_KEEP;
      // Resting and nearly still: it sticks where it is
      const along = body.vx * tx + body.vy * ty;
      if (Math.abs(along) < BAG_STICK[0] && Math.abs(body.spin) < BAG_STICK[1]) {
        body.vx -= along * tx;
        body.vy -= along * ty;
        body.spin = 0;
      }
    }
  }
}

// Two stickers touching: push apart and bounce
function pairHit(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const gap = Math.hypot(dx, dy) || 1e-6;
  const overlap = a.radius + b.radius - gap;
  if (overlap <= 0) return;
  const [nx, ny] = [dx / gap, dy / gap];
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;
  const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (closing >= 0) return;
  const bounce = -closing > BAG_REST_SPEED ? BAG_BOUNCE : 0;
  const impulse = (-(1 + bounce) * closing) / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  // Friction between the stickers; a glancing bump turns both a little
  const [tx, ty] = [-ny, nx];
  const glance = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
  const grip = Math.max(-BAG_WALL_GRIP * impulse, Math.min(BAG_WALL_GRIP * impulse, glance / 2));
  a.vx += grip * tx;
  a.vy += grip * ty;
  b.vx -= grip * tx;
  b.vy -= grip * ty;
  a.spin += (glance * a.radius * BAG_PAIR_SPIN) / a.inertia;
  b.spin -= (glance * b.radius * BAG_PAIR_SPIN) / b.inertia;
}

function step(bodies, gravity, seconds, calm) {
  const calming = Math.max(0, Math.min(1, (calm - BAG_CALM_S[0]) / (BAG_CALM_S[1] - BAG_CALM_S[0])));
  const keep = Math.exp(-(BAG_DAMPING + calming * BAG_CALM_DAMPING) * seconds);
  const keepSpin = Math.exp(-BAG_SPIN_DAMPING * seconds);
  for (const body of bodies) {
    body.vx = (body.vx + gravity[0] * seconds) * keep;
    body.vy = (body.vy + gravity[1] * seconds) * keep;
    body.spin *= keepSpin;
    body.x += body.vx * seconds;
    body.y += body.vy * seconds;
    body.turn += (body.spin * seconds * 180) / Math.PI;
    // Turning stays small: stop at the limit
    const from = body.turn - body.rest;
    if (Math.abs(from) > BAG_TURN_MAX) {
      body.turn = body.rest + Math.sign(from) * BAG_TURN_MAX;
      body.spin = 0;
    }
  }
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) pairHit(bodies[i], bodies[j]);
  // Walls last, so nothing ever ends a step outside them
  for (const body of bodies) wallHit(body);
}

// Advance by a frame; calm: seconds since the last shake. False once all is still
export function stepBag(bodies, gravity, seconds, calm = 0) {
  if (calm >= BAG_CALM_S[1]) {
    for (const body of bodies) Object.assign(body, { vx: 0, vy: 0, spin: 0 });
    return false;
  }
  const span = Math.min(seconds, BAG_MAX_FRAME_S);
  const steps = Math.max(1, Math.round(span / BAG_STEP_S));
  for (let index = 0; index < steps; index++) step(bodies, gravity, span / steps, calm + (index * span) / steps);
  return true;
}

// Hull points of a body in bag units, for checks
export const bodyOutline = (body) => body.hull.map((local) => {
  const [px, py] = turnBy(local, body.turn);
  return [body.x + px, body.y + py];
});
