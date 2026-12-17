import test from 'node:test';
import assert from 'node:assert/strict';
import { plantGeometry } from '../js/render/plants.js';
import { CROP_IDS, cropById } from '../js/core/crops.js';
import * as THREE from '../vendor/three/three.module.min.js';

const BUSHES = CROP_IDS.filter((id) => cropById(id).form === 'bush');
const STEM_RGB = new THREE.Color(0x6b8a3a).toArray(); // STEM_COLOR in js/render/plants.js, as stored

// Fixed (never varying) parts and stem-coloured points of one plant
function partsOf(id, stage) {
  const geometry = plantGeometry(id, stage);
  const position = geometry.getAttribute('position').array;
  const color = geometry.getAttribute('color').array;
  const stalk = geometry.getAttribute('aStalk').array;
  const fixed = [];
  const stem = [];
  for (let index = 0; index < position.length; index += 3) {
    const point = [position[index], position[index + 1], position[index + 2]];
    if (stalk[index] === -1) fixed.push(point);
    if (STEM_RGB.every((value, axis) => Math.abs(color[index + axis] - value) < 1e-3)) stem.push(point);
  }
  return { fixed, stem };
}

// Ken, Run T9: bushy plants reach the soil with a stem, branches into the leaves and a low clump
test('every bush at its middle and grown stage stands on the soil with a stem reaching into its leaves', () => {
  assert.deepEqual(BUSHES.sort(), ['eggplant', 'lentil', 'pepper', 'potato', 'strawberry', 'tea', 'tomato'].sort());
  for (const id of BUSHES) {
    for (const [stage, share] of [['middle', 0.55], ['grown', 1]]) {
      const height = cropById(id).height * share;
      const { fixed, stem } = partsOf(id, stage);
      assert.ok(Math.min(...fixed.map((point) => point[2])) <= 0, `${id} ${stage}: the stem and clump reach the soil`);
      assert.ok(Math.min(...stem.map((point) => point[2])) <= 1e-9, `${id} ${stage}: the stem starts at the soil`);
      assert.ok(Math.max(...stem.map((point) => point[2])) >= height * 0.35 - 1e-6, `${id} ${stage}: branches reach the leaf clusters`);
    }
  }
});
