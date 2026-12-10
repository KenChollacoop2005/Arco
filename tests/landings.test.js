import test from 'node:test';
import assert from 'node:assert/strict';
import { overStream, intoStream } from '../js/render/landings.js';
import { pourPaths } from '../js/core/falls.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { stringContext } from '../js/core/strings.js';
import { CELL_MM, STREAM_CHANNEL_MM, STREAM_SINK_MM } from '../js/config.js';

const part = (id, family, x, y, z, h = 1, rot = 0, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h, seed: 7919 * 3, mask: 15, roof: false }), id, x, y, z, rot, ...extra });
const STREAM = { alongX: false, flow: 1, line: 1, cells: [[1, 0], [1, 1], [1, 2]], path: [] };

test('a point is over the stream only inside the channel of a stream cell', () => {
  const middle = 1.5 * CELL_MM;
  assert.ok(overStream(STREAM, [middle, 10]));
  assert.ok(overStream(STREAM, [middle + STREAM_CHANNEL_MM / 2 - 0.1, 10]));
  assert.ok(!overStream(STREAM, [middle + STREAM_CHANNEL_MM / 2 + 0.1, 10]), 'on the edging, not the water');
  assert.ok(!overStream(STREAM, [middle, -10]), 'off the stream cells');
  assert.ok(!overStream(null, [middle, 10]));
});

test('pours land on a solid top, fall on into the stream over its water, or fade out in the air', () => {
  const modules = [part(1, 'housing', 0, 0, 0, 2), part(2, 'runoff', 0, 0, 2)];
  const pours = pourPaths(modules, stringContext(modules));
  assert.ok(pours.length > 0);
  for (const pour of pours) {
    if (pour.land === 'solid') assert.ok(pour.points[1][2] >= 0);
    else assert.equal(pour.land, null);
    assert.ok(['runoff', 'disposal'].includes(pour.look));
  }
  const onPlinth = pours.find((pour) => pour.land === 'solid' && pour.points[1][2] === 0);
  assert.ok(onPlinth, 'a pour reaches the plinth');
  const foot = onPlinth.points[1];
  // A stream along x whose channel holds the foot
  const cell = [Math.floor(foot[0] / CELL_MM), Math.floor(foot[1] / CELL_MM)];
  const record = { alongX: true, flow: 1, line: cell[1], cells: [cell], path: [] };
  const middle = (cell[1] + 0.5) * CELL_MM;
  const shifted = { ...onPlinth, points: [[foot[0], middle, onPlinth.points[0][2]], [foot[0], middle, 0]] };
  assert.ok(overStream(record, shifted.points[1]));
  const wet = intoStream(shifted, record, STREAM_SINK_MM);
  assert.equal(wet.land, 'water');
  assert.equal(wet.points[1][2], -STREAM_SINK_MM);
  assert.ok(Math.abs(wet.drop - (shifted.drop + STREAM_SINK_MM)) < 1e-9);
  const edge = { ...shifted, points: [shifted.points[0], [foot[0], middle + STREAM_CHANNEL_MM / 2 + 1, 0]] };
  assert.equal(intoStream(edge, record, STREAM_SINK_MM), edge, 'off the water, it stays a puddle');
  assert.equal(intoStream(onPlinth, null, STREAM_SINK_MM), onPlinth, 'no stream, no change');
});

test('an arch pour over the stream falls all the way to the water surface', () => {
  const modules = [part(1, 'housing', 0, 0, 0), part(3, 'housing', 2, 0, 0), { ...normalizeVariant({ family: 'archway', fp: '1x1', h: 1, seed: 9, mask: 0, roof: false }), id: 2, x: 1, y: 0, z: 0, rot: 0, wet: 1 }];
  const pours = pourPaths(modules, stringContext(modules));
  assert.ok(pours.length >= 1 && pours.length <= 3);
  for (const pour of pours) {
    assert.equal(pour.land, 'water');
    assert.equal(pour.points[1][2], -STREAM_SINK_MM);
    assert.ok(pour.length >= pour.drop, 'still showing where it meets the water');
    assert.ok(['runoff', 'disposal'].includes(pour.look));
  }
});
