import test from 'node:test';
import assert from 'node:assert/strict';
import { getSolids } from './helpers.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { GROUPS, PANEL_MARK } from '../js/core/palette.js';
import { formOf } from '../js/core/pieces.js';

const SOLAR_RGB = [(GROUPS.solar[0] >> 16) & 255, (GROUPS.solar[0] >> 8) & 255, GROUPS.solar[0] & 255];

test('every solar panel form marks its panel faces for the cell grid; other parts are not marked and the panel still prints', async () => {
  const solids = await getSolids();
  const forms = new Set();
  for (let seed = 1; seed <= 40 && forms.size < 4; seed++) {
    const variant = normalizeVariant({ family: 'solar', fp: '1x1', h: 1, seed, mask: 15, roof: false });
    const form = formOf(variant);
    if (forms.has(form)) continue;
    forms.add(form);
    const built = solids.buildVariant(variant, { connectors: true });
    const { colors, meta } = built.render;
    let panels = 0;
    for (let vertex = 0; vertex < meta.length / 3; vertex++) {
      const solar = [0, 1, 2].every((channel) => colors[vertex * 3 + channel] === SOLAR_RGB[channel]);
      assert.equal(meta[vertex * 3 + 1] === PANEL_MARK, solar, `${form} vertex ${vertex}`);
      if (solar) panels += 1;
    }
    assert.ok(panels > 0, `${form} has panel faces`);
    assert.ok(built.solid && built.solid.positions.length > 0, `${form} still prints`);
  }
  assert.equal(forms.size, 4, 'rack, tracker, wall and awning');
});
