import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFigure, makeResidentFigure, figureKey } from '../js/core/figure.js';
import { figurePortrait, figureSurface } from '../js/core/figuremesh.js';
import { tierOf, EXOTIC_IDS, ACCENT_MATERIALS, EXOTIC_ACCENTS } from '../js/core/figuretier.js';
import { residentRecord, parseResident } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';
import { EVENT_MARK_COLOUR } from '../js/config.js';

const SEEDS = Array.from({ length: 40 }, (unused, index) => index * 7919 + 13); // looks seeds
const CARD_PX = 96; // thumbnail edge
const VISIBLE_SHARE = 0.04; // average share of card pixels a tier changes at 96 px
const VISIBLE_MIN = 0.02; // least share for any one card: about a 13 by 13 px patch
const special = (figure) => figure.parts.filter((part) => part.finish || part.role === 'tier');

// Share of pixels that differ clearly between two RGBA images
function changed(first, second) {
  let count = 0;
  for (let spot = 0; spot < first.length; spot += 4) {
    const gap = Math.abs(first[spot] - second[spot]) + Math.abs(first[spot + 1] - second[spot + 1]) + Math.abs(first[spot + 2] - second[spot + 2]) + Math.abs(first[spot + 3] - second[spot + 3]);
    if (gap > 40) count += 1;
  }
  return count / (first.length / 4);
}
const card = (record) => figurePortrait(makeResidentFigure(record), { width: CARD_PX, height: CARD_PX, frame: 'card' });

test('a Common looks exactly as before; no tier parts', () => {
  for (const looks of SEEDS) {
    const plain = makeFigure(looks);
    const resident = makeResidentFigure({ looks });
    assert.deepEqual(resident.parts, plain.parts, `looks ${looks}`);
    assert.equal(special(resident).length, 0);
  }
});

// Ken, Run F2: one accent item replaces the Rare finish and the Landmark item
test('Rare and Landmark: one accent item from their own look, enamel or gilded; the rest of the look stays', () => {
  const slots = new Set();
  const outline = (part) => JSON.stringify({ ...part, finish: undefined, hex: undefined, pattern: undefined });
  for (const looks of SEEDS) {
    const plain = makeFigure(looks);
    assert.equal(tierOf({ looks, rarity: 'rare' }).finish, 'enamel');
    assert.equal(tierOf({ looks, rarity: 'landmark' }).finish, 'gilded');
    for (const [rarity, material] of [['rare', 'enamel'], ['landmark', 'gilded']]) {
      const figure = makeResidentFigure({ looks, rarity });
      // Same shapes as the Common look: no added items
      assert.deepEqual(figure.parts.map(outline), plain.parts.map(outline), `looks ${looks} ${rarity}`);
      const marked = figure.parts.filter((part) => part.finish);
      assert.ok(marked.length > 0 && marked.every((part) => part.hex === ACCENT_MATERIALS[material].hex));
      const slot = marked.some((part) => part.name === 'torso') ? 'top' : marked.some((part) => part.role === 'feature') ? 'head' : 'held';
      assert.ok(marked.every((part) => (slot === 'top' ? ['torso', 'shoulders'].includes(part.name) : part.role === (slot === 'head' ? 'feature' : 'accessory'))), `looks ${looks}: one item only`);
      slots.add(slot);
    }
    // Rare and Landmark mark the same item
    const where = (rarity) => makeResidentFigure({ looks, rarity }).parts.map((part) => !!part.finish).join();
    assert.equal(where('rare'), where('landmark'));
    // A shirt pattern off the accent stays
    if (plain.params.pattern && plain.params.pattern.on === 'bottom') assert.ok(makeResidentFigure({ looks, rarity: 'rare' }).parts.some((part) => part.pattern));
  }
  assert.deepEqual([...slots].sort(), ['head', 'held', 'top'], 'every slot shows up');
});

test('each named Exotic wears its own hand-picked accent in its own material', () => {
  const materials = new Set();
  for (const exotic of EXOTIC_IDS) {
    const figure = makeResidentFigure({ looks: 1, rarity: 'exotic', exotic });
    const marked = figure.parts.filter((part) => part.finish);
    assert.ok(marked.length > 0, exotic);
    assert.ok(marked.every((part) => part.hex === ACCENT_MATERIALS[EXOTIC_ACCENTS[exotic]].hex), exotic);
    assert.ok(figure.parts.filter((part) => part.role === 'tier').length >= 3, `${exotic} keeps its design`);
    materials.add(EXOTIC_ACCENTS[exotic]);
  }
  assert.equal(materials.size, EXOTIC_IDS.length, 'no two Exotics share a material');
  assert.ok(!materials.has('enamel') && !materials.has('gilded'));
  assert.equal(EXOTIC_ACCENTS.ratking, 'tarnished');
});

// Run F2: Rare and Landmark mark the same item, so each must read and the two must differ
test('tiers read at thumbnail size: each tier changes a clear share of a 96 px card, and Rare and Landmark look different', () => {
  const shares = { rare: [], landmark: [] };
  for (const looks of SEEDS.slice(0, 16)) {
    const common = card({ looks });
    const rareCard = card({ looks, rarity: 'rare' });
    const landmarkCard = card({ looks, rarity: 'landmark' });
    const rare = changed(common, rareCard);
    const landmark = changed(common, landmarkCard);
    assert.ok(rare >= VISIBLE_MIN, `looks ${looks}: Rare accent ${rare.toFixed(3)}`);
    assert.ok(landmark >= VISIBLE_MIN, `looks ${looks}: Landmark accent ${landmark.toFixed(3)}`);
    assert.ok(changed(rareCard, landmarkCard) >= VISIBLE_MIN, `looks ${looks}: Rare and Landmark too alike`);
    shares.rare.push(rare);
    shares.landmark.push(landmark);
  }
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  assert.ok(mean(shares.rare) >= VISIBLE_SHARE, `Rare mean ${mean(shares.rare).toFixed(3)}`);
  assert.ok(mean(shares.landmark) >= VISIBLE_SHARE, `Landmark mean ${mean(shares.landmark).toFixed(3)}`);
  for (const exotic of EXOTIC_IDS) {
    const share = changed(card({ looks: 5 }), card({ looks: 5, rarity: 'exotic', exotic }));
    assert.ok(share >= mean(shares.landmark), `${exotic} ${share.toFixed(3)} under the Landmark mean`);
  }
});

test('accents mark thumbnails by sheen and sampler codes: enamel shines, gilded is metal', () => {
  const looks = SEEDS[0];
  const rare = figureSurface(makeResidentFigure({ looks, rarity: 'rare' }));
  assert.equal(rare.finish, 'enamel');
  assert.ok(rare.mask.includes(2) && rare.gloss.includes(2));
  const surface = figureSurface(makeResidentFigure({ looks, rarity: 'landmark' }));
  assert.equal(surface.finish, 'gilded');
  assert.ok(surface.mask.includes(2) && surface.gloss.includes(3));
  const plain = figureSurface(makeFigure(looks));
  assert.ok(!plain.mask.includes(2) && !plain.gloss.includes(3));
});

test('each named Exotic is the same character for every seed, and a nameless Exotic still gets one of the seven', () => {
  for (const exotic of EXOTIC_IDS) {
    const first = makeResidentFigure({ looks: 1, rarity: 'exotic', exotic });
    const second = makeResidentFigure({ looks: 99991, rarity: 'exotic', exotic });
    assert.deepEqual(second.parts, first.parts, exotic);
  }
  assert.ok(EXOTIC_IDS.includes(tierOf({ looks: 3, rarity: 'exotic' }).exotic));
  assert.equal(new Set(EXOTIC_IDS.map((exotic) => JSON.stringify(makeResidentFigure({ looks: 1, rarity: 'exotic', exotic }).parts))).size, EXOTIC_IDS.length);
});

test('event mark: from the resident\'s event field in the event colour; a fixture event, and none without one', () => {
  const fixture = makeResidentFigure({ looks: 17, event: 'fair' }, { events: { fair: 0x2a7ab0 } });
  assert.ok(fixture.parts.some((part) => part.hex === 0x2a7ab0));
  assert.ok(makeResidentFigure({ looks: 17, event: 'unknown' }).parts.some((part) => part.hex === EVENT_MARK_COLOUR));
  assert.equal(special(makeResidentFigure({ looks: 17 })).length, 0);
  assert.ok(changed(card({ looks: 17 }), figurePortrait(fixture, { width: CARD_PX, height: CARD_PX, frame: 'card' })) > 0.005, 'the mark shows on the card');
});

test('owned residents get their look from stored rarity, Exotic and seed; nothing else changes', () => {
  const record = residentRecord({ ...rollResident(5, 'r1'), rarity: 'exotic', exotic: 'ratking' }, null);
  const back = parseResident(JSON.parse(JSON.stringify(record)));
  assert.equal(back.exotic, 'ratking');
  assert.equal(back.looks, record.looks);
  assert.equal(figureKey(back), figureKey(record));
  assert.deepEqual(makeResidentFigure(back).parts, makeResidentFigure(record).parts);
  assert.equal(parseResident({ ...record, exotic: 'nobody' }).exotic, undefined, 'unknown Exotic names are dropped');
});

// Head ellipsoid value of a point: under 1 is inside the head
function inHead(figure, point) {
  const head = figure.parts.find((part) => part.name === 'head');
  const radii = (head.squash || [1, 1, 1]).map((value) => value * head.r);
  return point.reduce((sum, value, axis) => sum + ((value - head.c[axis]) / radii[axis]) ** 2, 0);
}

// Points on a ring's centre line
function ringLine(part, count = 48) {
  const length = Math.hypot(...part.axis);
  const along = part.axis.map((value) => value / length);
  const seed = Math.abs(along[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const dot = seed.reduce((sum, value, axis) => sum + value * along[axis], 0);
  const across = seed.map((value, axis) => value - dot * along[axis]);
  const size = Math.hypot(...across);
  const unitAcross = across.map((value) => value / size);
  const second = [along[1] * unitAcross[2] - along[2] * unitAcross[1], along[2] * unitAcross[0] - along[0] * unitAcross[2], along[0] * unitAcross[1] - along[1] * unitAcross[0]];
  const [start, arc] = [part.start || 0, part.arc || Math.PI * 2];
  return Array.from({ length: count }, (unused, index) => {
    const angle = start + (index / count) * arc;
    return part.c.map((value, axis) => value + (unitAcross[axis] * Math.cos(angle) + second[axis] * Math.sin(angle)) * part.r);
  });
}

// Ken, Run F4F: the Hermit Saint's hood wraps the head; no Exotic part cuts into the head
test('Exotic fits: head bands and crowns run outside the head, and the Hermit hood covers crown, back and sides with the face open', () => {
  for (const exotic of EXOTIC_IDS) {
    const figure = makeResidentFigure({ looks: 1, rarity: 'exotic', exotic });
    for (const part of figure.parts.filter((each) => each.bone === 'head' && each.kind === 'ring')) {
      assert.ok(Math.min(...ringLine(part).map((point) => inHead(figure, point))) > 1, `${exotic} ring stays outside the head`);
    }
  }
  const hermit = makeResidentFigure({ looks: 1, rarity: 'exotic', exotic: 'hermit' });
  const head = hermit.parts.find((part) => part.name === 'head');
  const hood = hermit.parts.find((part) => part.name === 'hood');
  assert.ok(hood, 'the hood is one closed shape round the head');
  const headRadii = (head.squash || [1, 1, 1]).map((value) => value * head.r);
  const hoodRadii = hood.squash.map((value) => value * hood.r);
  const inHood = (point) => point.reduce((sum, value, axis) => sum + ((value - hood.c[axis]) / hoodRadii[axis]) ** 2, 0);
  for (let row = 0; row <= 24; row++) {
    for (let step = 0; step < 36; step++) {
      const [phi, theta] = [(row / 24) * Math.PI, (step / 36) * Math.PI * 2];
      const unit = [Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi)];
      const point = unit.map((value, axis) => head.c[axis] + value * headRadii[axis]);
      const face = unit[1] < -0.4 && unit[2] > -0.3 && unit[2] < 0.27 && Math.abs(unit[0]) < 0.45;
      if (face) assert.ok(inHood(point) > 1, 'the face shows in front of the hood');
      else if (unit[1] > -0.1 || unit[2] > 0.64) assert.ok(inHood(point) < 1, 'crown, back and sides stay inside the hood');
    }
  }
});
