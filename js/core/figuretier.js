import { EXOTICS, EVENT_COLOURS, EVENT_MARK_COLOUR, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed } from './rng.js';
import { rarityOf } from './rarity.js';

export const FINISHES = ['metal', 'woven', 'enamel']; // Rare finish kinds, one per resident by seed
export const SIGNATURES = ['telescope', 'bonsai', 'lantern', 'blueprint', 'bird']; // Landmark items, one by seed
export const EXOTIC_IDS = Object.keys(EXOTICS);
const TIER_SALT = 0x71e2; // keeps tier rolls apart from the base look
const EXOTIC_SALT = 0x3e01; // picks a look for an Exotic stored without a name

// Fixed colours of tier items
const BRASS = 0xb8913a; // telescope, goggles, compass, monocle
const WOOD = 0x6b4a2e; // cane, stands, beads, tripod legs
const IRON = 0x3a3936; // lantern frames and hat bands
const GLASS = 0xd6e2ee; // display case and lenses
const GLOW_WARM = 0xffc45a; // lantern light
const GLOW_GREEN = 0x8fe07a; // flask light
const BLUEPRINT = 0x2c5b8f; // blueprint tube
const PAPER = 0xf2efe8; // map and rolled paper
const LEAF = 0x5f8a4e; // bonsai leaves
const POT = 0x9a5a3c; // bonsai pot
const BIRD = 0x2f9e9e; // shoulder bird
const BEAK = 0xd9a400; // bird beak and feet
const RAT = 0x7a7266; // rat fur
const RAT_PINK = 0xd99a9a; // rat ears, nose and tail

// Exotic fits in head radii, clear of the head
const HOOD_AT = [0, 0.22, 0.3]; // Hermit hood centre from the head centre: back, up
const HOOD_RADII = [1.08, 1, 1.58]; // Hermit hood half sizes: wide, deep, tall; wraps crown, back and sides, face open
const HOOD_PEAK = [[0, 0.4, 1.4], [0, 0.75, 2.3], 0.45]; // hood peak base, tip and base radius
const GOGGLE_STRAP = [1.1, 0.12]; // Alchemist strap radius and forward tilt
const CROWN_RING = 0.9; // Rat King crown band radius

// Hand-made Exotic looks: base params, the part that carries the finish, how the hands hold
export const EXOTIC_LOOKS = {
  mentor: { params: { height: 1.8, profile: 'straight', build: 'slim', headSize: 1.05, headShape: [0.94, 0.94, 1.14], accent: 0x8e5aa8, bottom: 0x3b4250, item: 0xd9a400, feature: 'glasses', side: 1 }, finish: 'woven' },
  collector: { params: { height: 1.75, profile: 'shoulders', build: 'stout', width: 1.1, headSize: 1, accent: 0x2f9e9e, bottom: 0x2f3a4a, item: 0x6b5a48, feature: 'none', side: 1, hold: 'front' }, finish: 'enamel' },
  hermit: { params: { height: 1.95, profile: 'base', build: 'slim', headSize: 0.95, headShape: [0.92, 0.92, 1.1], accent: 0xa39a8a, bottom: 0xa39a8a, item: 0x7a7266, feature: 'none', side: -1 }, finish: 'woven' },
  alchemist: { params: { height: 1.65, profile: 'base', build: 'medium', headSize: 1.1, headShape: [1.12, 1.08, 0.94], accent: 0x3f8f5a, bottom: 0x5a4a5e, item: 0x8a6f5a, feature: 'none', side: 1, hold: 'raised' }, finish: 'metal' },
  nightmayor: { params: { height: 1.85, profile: 'shoulders', build: 'medium', headSize: 1, accent: 0x2f3a4a, bottom: 0x2e2d2b, item: 0xc8553d, feature: 'none', side: 1 }, finish: 'enamel' },
  ratking: { params: { height: 1.5, profile: 'base', build: 'stout', width: 1.15, headSize: 1.1, headShape: [1.06, 1.06, 0.95], accent: 0x6b5a48, bottom: 0x4f5d4a, item: 0xd97a2b, feature: 'none', side: -1, pattern: { kind: 'patches', on: 'cloak', color: 0x8a6f5a, second: 0x4f5d4a } }, finish: 'metal' },
  cartographer: { params: { height: 1.75, profile: 'straight', build: 'medium', headSize: 1, accent: 0x2a7ab0, bottom: 0x6b5a48, item: 0xd9b46a, feature: 'none', side: 1 }, finish: 'woven' },
};

// Tier of a record: rarity, finish, Landmark item, Exotic look and event mark colour; looks stay the record's own
export function tierOf(record, events = EVENT_COLOURS) {
  const rarity = rarityOf(record);
  const looks = record.looks >>> 0;
  const eventId = typeof record.event === 'string' && record.event ? record.event : null;
  const event = eventId ? (Number.isInteger(events[eventId]) ? events[eventId] : EVENT_MARK_COLOUR) : null;
  if (rarity === DEFAULT_RESIDENT_RARITY) return { rarity, finish: null, signature: null, exotic: null, event };
  const rng = makeRng(mixSeed(looks, TIER_SALT));
  const finish = rng.pick(FINISHES);
  const signature = rng.pick(SIGNATURES);
  if (rarity === 'rare') return { rarity, finish, signature: null, exotic: null, event };
  if (rarity === 'landmark') return { rarity, finish, signature, exotic: null, event };
  const exotic = EXOTIC_IDS.includes(record.exotic) ? record.exotic : makeRng(mixSeed(looks, EXOTIC_SALT)).pick(EXOTIC_IDS);
  return { rarity, finish: EXOTIC_LOOKS[exotic].finish, signature: null, exotic, event };
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// Tier parts in metres; body: {topR, waistR, baseR, radiusAt(z)}; returns parts with bone, colour and flags
export function tierParts(params, joints, body) {
  const tier = params.tier;
  const parts = [];
  if (!tier) return parts;
  const H = params.height;
  const R = joints.headR;
  const side = params.side;
  const hand = joints[side > 0 ? 'handR' : 'handL'];
  const handBone = side > 0 ? 'handR' : 'handL';
  const put = (bone, part, extra = {}) => parts.push({ ...part, bone, role: 'tier', ...extra });
  const finishOf = () => ({ finish: true, color: 'top' });
  const neck = joints.neck;
  const head = joints.head;
  // Landmark item on the side away from the everyday accessory
  const awayX = -side * 0.5;
  if (tier.signature === 'telescope') {
    const apex = [awayX, 0, 0.72];
    for (const [dx, dy] of [[-0.14, 0.1], [0.14, 0.1], [0, -0.14]]) put('hips', { kind: 'capsule', a: [awayX + dx, dy, 0.01], b: apex, r: 0.016 }, { hex: WOOD });
    put('hips', { kind: 'cone', a: [awayX, 0.16, 0.66], b: [awayX, -0.34, 1.0], r1: 0.045, r2: 0.08 }, { hex: BRASS, gloss: true });
    put('hips', { kind: 'cone', a: [awayX, 0.24, 0.61], b: [awayX, 0.15, 0.67], r1: 0.025, r2: 0.03 }, { hex: IRON });
  }
  if (tier.signature === 'bonsai') {
    put('hips', { kind: 'box', c: [awayX, 0, 0.22], size: [0.3, 0.3, 0.44] }, { hex: WOOD });
    put('hips', { kind: 'cone', a: [awayX, 0, 0.44], b: [awayX, 0, 0.56], r1: 0.14, r2: 0.18 }, { hex: POT, gloss: true });
    put('hips', { kind: 'capsule', a: [awayX, 0, 0.54], b: [awayX + 0.08, 0, 0.72], r: 0.03 }, { hex: WOOD });
    put('hips', { kind: 'capsule', a: [awayX + 0.08, 0, 0.72], b: [awayX - 0.06, 0, 0.88], r: 0.025 }, { hex: WOOD });
    for (const [x, z, r] of [[0.14, 0.78, 0.13], [-0.1, 0.9, 0.15], [0.04, 0.99, 0.12]]) put('hips', { kind: 'sphere', c: [awayX + x, 0, z], r, squash: [1.3, 1.1, 0.6] }, { hex: LEAF });
  }
  if (tier.signature === 'lantern') {
    const top = [awayX, 0, H * 1.08];
    put('hips', { kind: 'capsule', a: [awayX, 0, 0.01], b: top, r: 0.018 }, { hex: WOOD });
    const tip = [awayX + side * 0.2, 0, H * 1.08];
    put('hips', { kind: 'capsule', a: top, b: tip, r: 0.014 }, { hex: WOOD });
    put('hips', { kind: 'cone', a: add(tip, [0, 0, -0.08]), b: add(tip, [0, 0, -0.02]), r1: 0.075, r2: 0.03 }, { hex: IRON });
    put('hips', { kind: 'sphere', c: add(tip, [0, 0, -0.16]), r: 0.08, squash: [1, 1, 1.15] }, { hex: GLOW_WARM, glow: true });
    put('hips', { kind: 'cone', a: add(tip, [0, 0, -0.26]), b: add(tip, [0, 0, -0.23]), r1: 0.06, r2: 0.07 }, { hex: IRON });
  }
  if (tier.signature === 'blueprint') {
    put('hips', { kind: 'cone', a: [awayX, 0, 0.02], b: [awayX + side * 0.06, -0.02, 0.86], r1: 0.075, r2: 0.075 }, { hex: BLUEPRINT, gloss: true });
    put('hips', { kind: 'ring', c: [awayX + side * 0.053, -0.018, 0.76], r: 0.075, tube: 0.016, axis: [side * 0.07, -0.02, 1] }, { hex: IRON });
    put('hips', { kind: 'cone', a: [awayX + side * 0.06, -0.02, 0.86], b: [awayX + side * 0.068, -0.022, 0.96], r1: 0.055, r2: 0.055 }, { hex: PAPER });
  }
  if (tier.signature === 'bird') {
    const perch = [-side * (R + 0.1), 0.04, neck[2] - 0.04];
    put('torso', { kind: 'sphere', c: add(perch, [0, 0, 0.16]), r: 0.12, squash: [0.8, 1.15, 1] }, { hex: BIRD, gloss: true });
    put('torso', { kind: 'sphere', c: add(perch, [0, -0.11, 0.33]), r: 0.08 }, { hex: BIRD, gloss: true });
    put('torso', { kind: 'cone', a: add(perch, [0, -0.17, 0.33]), b: add(perch, [0, -0.29, 0.3]), r1: 0.035, r2: 0.002 }, { hex: BEAK });
    put('torso', { kind: 'capsule', a: add(perch, [0, 0.1, 0.12]), b: add(perch, [0, 0.36, -0.12]), r: 0.04 }, { hex: BIRD });
    put('torso', { kind: 'capsule', a: add(perch, [0, -0.06, 0.4]), b: add(perch, [0, 0.02, 0.48]), r: 0.018 }, { hex: BEAK });
  }
  // Exotic looks, each by hand
  const ex = tier.exotic;
  const z = (share) => neck[2] * share;
  if (ex === 'mentor') {
    const scarf = { ...finishOf(), color: 'item' };
    put('torso', { kind: 'ring', c: add(neck, [0, 0, 0.01]), r: body.topR * 0.8, tube: 0.09, axis: [0, 0, 1] }, scarf);
    put('torso', { kind: 'capsule', a: add(neck, [body.topR * 0.35, -body.topR * 0.8, -0.02]), b: [body.topR * 0.45, -body.radiusAt(z(0.3)) - 0.06, z(0.3)], r: 0.075 }, scarf);
    put('torso', { kind: 'capsule', a: add(neck, [-body.topR * 0.3, body.topR * 0.8, -0.02]), b: [-body.topR * 0.35, body.radiusAt(z(0.55)) + 0.04, z(0.55)], r: 0.05 }, scarf);
    put(handBone, { kind: 'capsule', a: add(hand, [0, -0.02, 0.06]), b: [hand[0] + side * 0.05, hand[1] - 0.06, 0.01], r: 0.018 }, { hex: WOOD, gloss: true });
    put(handBone, { kind: 'ring', c: add(hand, [-side * 0.05, -0.02, 0.06]), r: 0.05, tube: 0.018, axis: [0, 1, 0], start: 0, arc: Math.PI }, { hex: WOOD, gloss: true });
  }
  if (ex === 'collector') {
    put('hips', { kind: 'cone', a: [0, 0, 0.08], b: add(neck, [0, 0, -0.02]), r1: body.baseR * 1.3, r2: body.topR * 1.08 }, { ...finishOf(), color: 'item' });
    put('torso', { kind: 'ring', c: add(neck, [0, 0, 0]), r: body.topR * 0.85, tube: 0.04, axis: [0, 0, 1] }, { color: 'item', finish: true });
    const eye = add(head, [side * R * 0.36, -R * 0.95, R * 0.1]);
    put('head', { kind: 'ring', c: eye, r: R * 0.26, tube: R * 0.05, axis: [side * 0.36, -0.92, 0.1] }, { hex: BRASS, gloss: true });
    put('head', { kind: 'capsule', a: add(eye, [side * R * 0.2, 0, -R * 0.2]), b: add(eye, [side * R * 0.5, -R * 0.05, -R * 1.2]), r: 0.006 }, { hex: BRASS });
    const front = [0, joints.handL[1] - 0.06, joints.handL[2] + 0.06];
    put('torso', { kind: 'box', c: add(front, [0, 0, -0.04]), size: [0.46, 0.24, 0.05] }, { hex: WOOD, gloss: true });
    put('torso', { kind: 'box', c: add(front, [0, 0, 0.11]), size: [0.42, 0.2, 0.25] }, { hex: GLASS, gloss: true });
    put('torso', { kind: 'sphere', c: add(front, [-0.08, 0, 0.06]), r: 0.05 }, { hex: BRASS, gloss: true });
    put('torso', { kind: 'cone', a: add(front, [0.09, 0, 0]), b: add(front, [0.09, 0, 0.16]), r1: 0.045, r2: 0.02 }, { color: 'top', gloss: true });
  }
  if (ex === 'hermit') {
    put('hips', { kind: 'cone', a: [0, 0, 0.02], b: add(neck, [0, 0, -0.03]), r1: body.baseR * 1.35, r2: body.topR * 1.05 }, finishOf());
    const inR = (point) => point.map((value) => value * R);
    put('head', { kind: 'sphere', name: 'hood', c: add(head, inR(HOOD_AT)), r: R, squash: HOOD_RADII }, finishOf());
    put('head', { kind: 'cone', a: add(head, inR(HOOD_PEAK[0])), b: add(head, inR(HOOD_PEAK[1])), r1: R * HOOD_PEAK[2], r2: 0.01 }, finishOf());
    const loop = add(hand, [0, -0.04, -0.16]);
    for (let bead = 0; bead < 12; bead++) {
      const angle = (bead / 12) * Math.PI * 2;
      put(handBone, { kind: 'sphere', c: add(loop, [Math.cos(angle) * 0.13, 0, Math.sin(angle) * 0.13]), r: 0.03 }, { hex: WOOD, gloss: true });
    }
    put(handBone, { kind: 'sphere', c: add(loop, [0, 0, -0.2]), r: 0.045 }, { hex: BRASS, gloss: true });
  }
  if (ex === 'alchemist') {
    const ring = add(head, [0, 0, R * 0.42]);
    put('head', { kind: 'ring', c: ring, r: R * GOGGLE_STRAP[0], tube: R * 0.07, axis: [0, GOGGLE_STRAP[1], 1] }, { hex: IRON });
    for (const sign of [-1, 1]) put('head', { kind: 'cone', a: add(head, [sign * R * 0.36, -R * 0.78, R * 0.55]), b: add(head, [sign * R * 0.42, -R * 1.08, R * 0.58]), r1: R * 0.26, r2: R * 0.24 }, { hex: BRASS, gloss: true });
    const top = z(0.95);
    const low = z(0.2);
    const front = Math.max(body.radiusAt(low), body.radiusAt(top)) + 0.02;
    put('torso', { kind: 'box', c: [0, -front, (top + low) / 2], size: [body.topR * 1.4, 0.03, top - low] }, { ...finishOf(), color: 'item' });
    put(handBone, { kind: 'sphere', c: add(hand, [0, -0.02, 0.14]), r: 0.09 }, { hex: GLOW_GREEN, glow: true });
    put(handBone, { kind: 'cone', a: add(hand, [0, -0.02, 0.21]), b: add(hand, [0, -0.02, 0.33]), r1: 0.03, r2: 0.03 }, { hex: GLASS, gloss: true });
    put(handBone, { kind: 'sphere', c: add(hand, [0, -0.02, 0.35]), r: 0.032 }, { hex: WOOD });
  }
  if (ex === 'nightmayor') {
    const brim = add(head, [0, 0, R * 0.72]);
    put('head', { kind: 'cone', a: brim, b: add(brim, [0, 0, 0.025]), r1: R * 1.45, r2: R * 1.45 }, { hex: IRON, gloss: true });
    put('head', { kind: 'cone', a: brim, b: add(brim, [0, 0, R * 1.5]), r1: R * 0.82, r2: R * 0.9 }, { hex: IRON, gloss: true });
    put('head', { kind: 'cone', a: add(brim, [0, 0, 0.03]), b: add(brim, [0, 0, R * 0.35]), r1: R * 0.84, r2: R * 0.86 }, { color: 'item' });
    put('torso', { kind: 'ring', c: [0, 0, z(0.68)], r: body.radiusAt(z(0.68)) * 1.04, tube: 0.04, axis: [0.75, 0, 1] }, { color: 'item', gloss: true });
    put('torso', { kind: 'dome', c: [0, 0, neck[2]], r: body.topR * 1.02, h: body.topR * 0.64 }, finishOf());
    put('torso', { kind: 'cone', a: [0, 0, z(0.46)], b: [0, 0, neck[2]], r1: body.radiusAt(z(0.46)) + 0.008, r2: body.topR + 0.008 }, finishOf());
    put(handBone, { kind: 'ring', c: add(hand, [0, 0, -0.03]), r: 0.05, tube: 0.01, axis: [1, 0, 0], start: Math.PI, arc: Math.PI }, { hex: IRON });
    put(handBone, { kind: 'cone', a: add(hand, [0, 0, -0.1]), b: add(hand, [0, 0, -0.06]), r1: 0.08, r2: 0.03 }, { hex: IRON });
    put(handBone, { kind: 'sphere', c: add(hand, [0, 0, -0.19]), r: 0.08, squash: [1, 1, 1.15] }, { hex: GLOW_WARM, glow: true });
    put(handBone, { kind: 'cone', a: add(hand, [0, 0, -0.3]), b: add(hand, [0, 0, -0.27]), r1: 0.06, r2: 0.07 }, { hex: IRON });
  }
  if (ex === 'ratking') {
    put('hips', { kind: 'cone', a: [0, 0.02, 0.03], b: add(neck, [0, 0.02, -0.02]), r1: body.baseR * 1.4, r2: body.topR * 1.12 }, { color: 'top', pattern: true });
    const crown = add(head, [0, 0, R * 0.62]);
    const scrap = { ...finishOf(), color: 'item' };
    put('head', { kind: 'ring', c: crown, r: R * CROWN_RING, tube: R * 0.09, axis: [0.08, 0, 1] }, scrap);
    const heights = [0.5, 0.3, 0.62, 0.36, 0.55, 0.28, 0.46];
    heights.forEach((rise, index) => {
      const angle = (index / heights.length) * Math.PI * 2 + 0.3;
      const base = add(crown, [Math.cos(angle) * R * CROWN_RING, Math.sin(angle) * R * CROWN_RING, R * 0.05]);
      if (index % 2 === 0) put('head', { kind: 'cone', a: base, b: add(base, [0, 0, R * rise]), r1: R * 0.14, r2: R * 0.02 }, scrap);
      else put('head', { kind: 'box', c: add(base, [0, 0, R * rise * 0.5]), size: [R * 0.18, R * 0.08, R * rise] }, scrap);
    });
    const perch = [-side * (R + 0.07), 0.02, neck[2] - 0.02];
    put('torso', { kind: 'capsule', a: add(perch, [0, 0.08, 0.06]), b: add(perch, [0, -0.1, 0.07]), r: 0.065 }, { hex: RAT });
    put('torso', { kind: 'sphere', c: add(perch, [0, -0.17, 0.09]), r: 0.05, squash: [0.9, 1.3, 0.9] }, { hex: RAT });
    put('torso', { kind: 'sphere', c: add(perch, [0, -0.24, 0.09]), r: 0.014 }, { hex: RAT_PINK });
    for (const sign of [-1, 1]) put('torso', { kind: 'sphere', c: add(perch, [sign * 0.035, -0.14, 0.15]), r: 0.025, squash: [1, 0.4, 1] }, { hex: RAT_PINK });
    put('torso', { kind: 'ring', c: add(perch, [0, 0.16, -0.06]), r: 0.12, tube: 0.008, axis: [1, 0, 0], start: Math.PI * 0.5, arc: Math.PI }, { hex: RAT_PINK });
  }
  if (ex === 'cartographer') {
    const brim = add(head, [0, 0, R * 0.55]);
    put('head', { kind: 'cone', a: brim, b: add(brim, [0, 0, 0.03]), r1: R * 1.95, r2: R * 1.75 }, { ...finishOf(), color: 'item' });
    put('head', { kind: 'cone', a: brim, b: add(brim, [0, 0, R * 0.85]), r1: R * 0.92, r2: R * 0.75 }, { ...finishOf(), color: 'item' });
    put('head', { kind: 'ring', c: add(brim, [0, 0, R * 0.12]), r: R * 0.92, tube: R * 0.06, axis: [0, 0, 1] }, { hex: WOOD });
    const chest = [side * body.topR * 0.3, -body.radiusAt(z(0.75)) - 0.03, z(0.75)];
    put('torso', { kind: 'capsule', a: add(neck, [side * body.topR * 0.2, -body.topR * 0.6, 0]), b: add(chest, [0, 0, 0.06]), r: 0.006 }, { hex: BRASS });
    put('torso', { kind: 'cone', a: add(chest, [0, 0.01, 0]), b: add(chest, [0, -0.015, 0]), r1: 0.075, r2: 0.075 }, { hex: BRASS, gloss: true });
    put('torso', { kind: 'cone', a: add(chest, [0, -0.016, 0]), b: add(chest, [0, -0.02, 0]), r1: 0.06, r2: 0.06 }, { hex: PAPER });
    const other = joints[side > 0 ? 'handL' : 'handR'];
    put(side > 0 ? 'handL' : 'handR', { kind: 'capsule', a: add(other, [0, 0.28, 0.12]), b: add(other, [0, -0.3, -0.04]), r: 0.065 }, { hex: PAPER });
    for (const at of [0.2, -0.22]) put(side > 0 ? 'handL' : 'handR', { kind: 'ring', c: add(other, [0, at, at > 0 ? 0.09 : -0.02]), r: 0.066, tube: 0.01, axis: [0, 1, -0.27] }, { hex: BEAK });
  }
  // Event mark: a ribbon rosette on the chest
  if (tier.event !== null && tier.event !== undefined) {
    const spot = [side * body.topR * 0.4, -body.radiusAt(z(0.78)) - 0.02, z(0.78)];
    const mark = { hex: tier.event, gloss: true };
    put('torso', { kind: 'cone', a: add(spot, [0, 0.015, 0]), b: add(spot, [0, -0.025, 0]), r1: 0.1, r2: 0.095 }, mark);
    put('torso', { kind: 'cone', a: add(spot, [0, -0.025, 0]), b: add(spot, [0, -0.03, 0]), r1: 0.05, r2: 0.05 }, { hex: 0xf3efe6 });
    for (const sign of [-1, 1]) put('torso', { kind: 'capsule', a: add(spot, [sign * 0.03, -0.01, -0.06]), b: add(spot, [sign * 0.08, -0.012, -0.26]), r: 0.03 }, mark);
  }
  return parts;
}
