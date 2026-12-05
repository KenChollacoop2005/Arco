import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFigure, makeResidentFigure, figureKey } from '../js/core/figure.js';
import { figurePortrait, figureSurface } from '../js/core/figuremesh.js';
import { tierOf, FINISHES, SIGNATURES, EXOTIC_IDS } from '../js/core/figuretier.js';
import { residentRecord, parseResident } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';
import { EVENT_MARK_COLOUR } from '../js/config.js';

const SEEDS = Array.from({ length: 40 }, (unused, index) => index * 7919 + 13); // looks seeds
const CARD_PX = 96; // thumbnail edge
const VISIBLE_SHARE = 0.04; // average share of card pixels a tier changes at 96 px
const VISIBLE_MIN = 0.02; // least share for any one card: about a 13 by 13 px patch
const special = (figure) => figure.parts.filter((part) => part.finish || part.role === 'tier');
const partText = (part) => JSON.stringify({ ...part, finish: undefined, pattern: undefined });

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

test('every tier keeps the tier below: Rare has a finish, Landmark the same finish and an item, Exotic a finish and its own design', () => {
  const finishes = new Set();
  const items = new Set();
  for (const looks of SEEDS) {
    const rare = makeResidentFigure({ looks, rarity: 'rare' });
    const landmark = makeResidentFigure({ looks, rarity: 'landmark' });
    const exotic = makeResidentFigure({ looks, rarity: 'exotic' });
    const rareTier = tierOf({ looks, rarity: 'rare' });
    const landmarkTier = tierOf({ looks, rarity: 'landmark' });
    assert.ok(FINISHES.includes(rareTier.finish) && rareTier.signature === null);
    assert.equal(landmarkTier.finish, rareTier.finish, 'Landmark keeps the Rare finish');
    assert.ok(SIGNATURES.includes(landmarkTier.signature));
    finishes.add(rareTier.finish);
    items.add(landmarkTier.signature);
    // Landmark parts are the Rare parts plus its item
    const landmarkTexts = new Set(landmark.parts.map(partText));
    assert.ok(rare.parts.every((part) => landmarkTexts.has(partText(part))), `looks ${looks}: Landmark holds every Rare part`);
    assert.ok(rare.parts.some((part) => part.finish), 'Rare finish on the outfit');
    assert.ok(landmark.parts.some((part) => part.finish) && landmark.parts.some((part) => part.role === 'tier'), 'Landmark finish and item');
    assert.ok(exotic.parts.some((part) => part.finish) && exotic.parts.filter((part) => part.role === 'tier').length >= 3, 'Exotic finish and design');
    assert.ok(special(rare).length < special(landmark).length, 'Landmark shows more than Rare');
  }
  assert.equal(finishes.size, FINISHES.length, 'every finish shows up');
  assert.equal(items.size, SIGNATURES.length, 'every Landmark item shows up');
});

test('tiers read at thumbnail size: each tier changes a clear share of a 96 px card, and never less than the tier below', () => {
  const shares = { rare: [], landmark: [] };
  for (const looks of SEEDS.slice(0, 16)) {
    const common = card({ looks });
    const rare = changed(common, card({ looks, rarity: 'rare' }));
    const landmark = changed(common, card({ looks, rarity: 'landmark' }));
    assert.ok(rare >= VISIBLE_MIN, `looks ${looks}: Rare finish ${rare.toFixed(3)}`);
    assert.ok(landmark >= rare, `looks ${looks}: Landmark ${landmark.toFixed(3)} under Rare ${rare.toFixed(3)}`);
    shares.rare.push(rare);
    shares.landmark.push(landmark);
  }
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  assert.ok(mean(shares.rare) >= VISIBLE_SHARE, `Rare mean ${mean(shares.rare).toFixed(3)}`);
  for (const exotic of EXOTIC_IDS) {
    const share = changed(card({ looks: 5 }), card({ looks: 5, rarity: 'exotic', exotic }));
    assert.ok(share >= mean(shares.landmark), `${exotic} ${share.toFixed(3)} under the Landmark mean`);
  }
});

test('finishes mark thumbnails by sheen and sampler codes, not by new colours', () => {
  const looks = SEEDS.find((seed) => tierOf({ looks: seed, rarity: 'rare' }).finish === 'metal');
  const surface = figureSurface(makeResidentFigure({ looks, rarity: 'rare' }));
  assert.equal(surface.finish, 'metal');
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
