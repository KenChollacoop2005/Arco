import test from 'node:test';
import assert from 'node:assert/strict';
import { getSolids } from './helpers.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { GROUPS, PANEL_MARK } from '../js/core/palette.js';
import { formOf } from '../js/core/pieces.js';
import { panelFaces } from '../js/core/panelfaces.js';

const SOLAR_RGB = [(GROUPS.solar[0] >> 16) & 255, (GROUPS.solar[0] >> 8) & 255, GROUPS.solar[0] & 255];

function triangleNormal(positions, index, corner) {
  const point = (at) => [0, 1, 2].map((axis) => positions[index[corner + at] * 3 + axis]);
  const [a, b, c] = [point(0), point(1), point(2)];
  const edge1 = b.map((value, axis) => value - a[axis]);
  const edge2 = c.map((value, axis) => value - a[axis]);
  const cross = [edge1[1] * edge2[2] - edge1[2] * edge2[1], edge1[2] * edge2[0] - edge1[0] * edge2[2], edge1[0] * edge2[1] - edge1[1] * edge2[0]];
  const length = Math.hypot(...cross);
  return length > 0 ? cross.map((value) => value / length) : null;
}

test('a thin slab marks only its top and bottom faces, never its sides', () => {
  const corners = [[0, 0, 0], [10, 0, 0], [10, 6, 0], [0, 6, 0], [0, 0, 0.6], [10, 0, 0.6], [10, 6, 0.6], [0, 6, 0.6]];
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const split = panelFaces({ positions: new Float32Array(corners.flat()), index: new Uint32Array(faces.flat()) });
  const marked = faces.map((unused, at) => split.broad[at * 3]);
  assert.deepEqual(marked, [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
});

// Ken, Run F4F: the cell grid shows on the top face only, never on the sides
test('every solar panel form marks its broad faces for the cell grid and never a side; other parts are not marked and the panel still prints', async () => {
  const solids = await getSolids();
  const forms = new Set();
  for (let seed = 1; seed <= 40 && forms.size < 4; seed++) {
    const variant = normalizeVariant({ family: 'solar', fp: '1x1', h: 1, seed, mask: 15, roof: false });
    const form = formOf(variant);
    if (forms.has(form)) continue;
    forms.add(form);
    const built = solids.buildVariant(variant, { connectors: true });
    const { positions, colors, meta, index } = built.render;
    let tops = 0;
    let sides = 0;
    for (let corner = 0; corner < index.length; corner += 3) {
      const vertex = index[corner];
      const solar = [0, 1, 2].every((channel) => colors[vertex * 3 + channel] === SOLAR_RGB[channel]);
      const marked = [0, 1, 2].map((at) => meta[index[corner + at] * 3 + 1] === PANEL_MARK);
      assert.ok(marked.every((mark) => mark === marked[0]), `${form} one mark per face`);
      if (!solar) {
        assert.equal(marked[0], false, `${form} only panels are marked`);
        continue;
      }
      const normal = triangleNormal(positions, index, corner);
      if (!normal) continue;
      if (form === 'wall') {
        // Upright panels: the broad faces stand, the top edge lies flat
        if (Math.abs(normal[2]) > 0.9) assert.equal(marked[0], false, `${form} top edge`);
      } else if (Math.abs(normal[2]) < 0.2) {
        assert.equal(marked[0], false, `${form} upright side`);
      }
      if (marked[0]) tops += 1;
      else sides += 1;
    }
    assert.ok(tops > 0, `${form} has marked faces`);
    assert.ok(sides > 0, `${form} has unmarked sides`);
    assert.ok(built.solid && built.solid.positions.length > 0, `${form} still prints`);
  }
  assert.equal(forms.size, 4, 'rack, tracker, wall and awning');
});
