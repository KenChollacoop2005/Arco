import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecipe } from '../js/core/recipes.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantMounts } from '../js/core/mounts.js';
import { wheelFlow, withFlow } from '../js/core/stream.js';
import { GROUPS } from '../js/core/palette.js';
import { STREAM_CHANNEL_MM, STREAM_SINK_MM } from '../js/config.js';

const wheelOf = (seed, h = 1) => normalizeVariant({ family: 'wheel', fp: '1x1', h, seed, mask: 0, roof: false });
const drawn = (variant) => buildRecipe(variant, undefined, { forms: true, ports: variantMounts(variant) });
const pointsOf = (shape) => (shape.kind === 'box' ? [shape.min, shape.max] : shape.poly.map(([a, b]) => [a, 0, b]));

test('a wheel turns with the stream under it, for both flows and every turn', () => {
  for (const flow of [1, -1]) {
    assert.equal(wheelFlow({ alongX: true, flow }, { family: 'wheel', rot: 0 }), flow);
    assert.equal(wheelFlow({ alongX: true, flow }, { family: 'wheel', rot: 2 }), -flow);
    assert.equal(wheelFlow({ alongX: false, flow }, { family: 'wheel', rot: 1 }), flow);
    assert.equal(wheelFlow({ alongX: false, flow }, { family: 'wheel', rot: 3 }), -flow);
  }
  const [marked, other] = withFlow([{ family: 'wheel', rot: 2, wf: -1 }, { family: 'housing', rot: 0 }], { alongX: true, flow: -1 });
  assert.equal(marked.wf, undefined, 'a turned wheel on a reversed stream runs forward');
  assert.equal(other.wf, undefined);
  // The drawn wheel turns the other way when marked
  const groups = (variant) => new Set(drawn(variant).ops.map((op) => op.group));
  assert.ok(groups(wheelOf(11)).has('wheelTimber') && !groups(wheelOf(11)).has('wheelTimberBack'));
  assert.ok(groups({ ...wheelOf(11), wf: -1 }).has('wheelTimberBack'));
});

test('the drawn wheel dips 15 to 20% into the water, its supports and housing stay out of the channel, and the housing holds the port', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const variant = wheelOf(seed * 7919, 1 + (seed % 2));
    const { ops, anchors, kit } = drawn(variant);
    const [axleX, axleZ] = anchors.spinY[0];
    assert.equal(axleX, kit.W / 2);
    const rim = ops.filter((op) => op.group === 'wheelTimber' && op.shape.kind === 'prism').flatMap((op) => op.shape.poly);
    const lowest = Math.min(...rim.map(([, z]) => z));
    const highest = Math.max(...rim.map(([, z]) => z));
    const share = (-STREAM_SINK_MM - lowest) / (highest - lowest);
    assert.ok(share >= 0.15 && share <= 0.2, `seed ${seed} dips ${share.toFixed(3)}`);
    for (const op of ops.filter((entry) => entry.group === 'timberStub' || entry.group === 'concreteStub')) {
      const [low, high] = [op.shape.min[1], op.shape.max[1]];
      const inside = high > kit.D / 2 - STREAM_CHANNEL_MM / 2 + 0.3 && low < kit.D / 2 + STREAM_CHANNEL_MM / 2 - 0.3;
      assert.ok(!inside, `seed ${seed} ${op.group} stands in the channel`);
    }
    const port = variantMounts(variant).find((spot) => spot.type === 'power');
    const housing = ops.find((op) => op.group === 'concreteStub').shape;
    const onFace = port.position.every((value, axis) => value >= housing.min[axis] - 1e-6 && value <= housing.max[axis] + 1e-6);
    assert.ok(onFace, `seed ${seed} port ${port.position} on the housing`);
    const across = port.normal[1] !== 0 ? 0 : 1;
    // Centred, unless an end-face port sits at the channel edge
    const atEdge = across === 1 && Math.abs(Math.abs(port.position[1] - kit.D / 2) - STREAM_CHANNEL_MM / 2) < 1.2;
    for (const axis of atEdge ? [2] : [across, 2]) assert.ok(Math.abs((housing.min[axis] + housing.max[axis]) / 2 - port.position[axis]) < 1e-6, `seed ${seed} port centred on the housing, axis ${axis}`);
    // Paddles: evenly spaced, 12 to 16 of them
    const paddles = ops.filter((op) => op.group === 'wheelTimber' && op.shape.kind === 'prism' && op.shape.poly.length === 4 && Math.abs(op.shape.to - op.shape.from) > 9);
    assert.ok(paddles.length >= 12 && paddles.length <= 16, `seed ${seed} paddles ${paddles.length}`);
  }
});

test('the wheel still prints the body it printed before; the drawn wheel is never printed', () => {
  for (const seed of [3, 17, 29]) {
    const variant = wheelOf(seed * 7919);
    const plain = buildRecipe(variant).ops.filter((op) => GROUPS[op.group][2]);
    const meshed = drawn(variant).ops.filter((op) => GROUPS[op.group][2]);
    assert.equal(meshed.length, plain.length);
    meshed.forEach((op, index) => {
      assert.deepEqual(pointsOf(op.shape), pointsOf(plain[index].shape));
      assert.ok(GROUPS[op.group][3], `${op.group} is print only`);
    });
  }
});
