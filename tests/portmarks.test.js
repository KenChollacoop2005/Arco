import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { createPortMarks } from '../js/render/portmarks.js';
import { PORT_SKINS } from '../js/core/portview.js';

const fakeView = () => ({ scene: new THREE.Scene(), onFrame() {}, requestRender() {} });
const port = (index, skin, state) => ({ module: 1, index, type: skin.startsWith('power') ? 'power' : skin === 'water-in' ? 'water-in' : 'water-out', skin, state, position: [index * 5, 0, 0], normal: [0, -1, 0], stem: { length: 2 } });
const counted = (scene) => {
  const meshes = [];
  scene.traverse((object) => object.isInstancedMesh && meshes.push(object));
  return meshes;
};

test('every skin has its own full glyph and idle hint', () => {
  const view = fakeView();
  const marks = createPortMarks(view);
  const meshes = counted(view.scene);
  // Idle: stems and one hint each, no full glyphs
  marks.setPorts(PORT_SKINS.map((skin, index) => port(index, skin, 'idle')));
  const shownIdle = meshes.filter((mesh) => mesh.count > 0);
  assert.equal(shownIdle.length, 1 + PORT_SKINS.length, 'stems plus six hint meshes');
  const hintGeometries = new Set(shownIdle.map((mesh) => mesh.geometry.uuid));
  assert.equal(hintGeometries.size, 1 + PORT_SKINS.length, 'each hint has its own shape');
  for (const mesh of shownIdle) assert.ok(mesh.geometry.attributes.position.count > 0);
  // Hovered: each skin adds its own glyph meshes
  marks.setPorts(PORT_SKINS.map((skin, index) => port(index, skin, 'hover')));
  const glyphs = meshes.filter((mesh) => mesh.count > 0 && !shownIdle.includes(mesh));
  assert.ok(glyphs.length >= PORT_SKINS.length, `${glyphs.length} glyph meshes`);
  const firstColors = new Set(glyphs.map((mesh) => mesh.material.color.getHex()));
  assert.ok(firstColors.size >= 3, 'power, water and sign colours');
});

// Ken, Run E5: in the sandbox idle ports show stems only; rings come with hover or selection
test('without idle rings an idle port is a bare stem, a shown one gets its ring', () => {
  const view = fakeView();
  const marks = createPortMarks(view);
  const meshes = counted(view.scene);
  marks.setPorts(PORT_SKINS.map((skin, index) => port(index, skin, 'idle')), { idleRings: false });
  assert.equal(meshes.filter((mesh) => mesh.count > 0).length, 1, 'stems only');
  marks.setPorts([port(0, PORT_SKINS[0], 'shown'), port(1, PORT_SKINS[1], 'idle')], { idleRings: false });
  const drawn = meshes.filter((mesh) => mesh.count > 0);
  assert.ok(drawn.length > 2, 'stems, one ring and its glyph');
  assert.ok(drawn.every((mesh) => mesh.count === 1 || mesh.count === 2), 'only the shown port has a ring');
});

// Ken, Dec 8: Plain lines in the Arcology drop cost tints, climb stripes and flow arrows; idle ports lose their rings
test('plain lines: pipes draw in one colour with no stripes or arrows, and the drawing overlay drops its stripes', async () => {
  const { createStrings } = await import('../js/render/strings.js');
  const view = fakeView();
  const strings = createStrings(view);
  const pipe = { points: [[0, 0, 0], [0, 0, 20], [30, 0, 20], [30, 0, 5]] };
  const meshesNow = () => counted(view.scene).filter((mesh) => mesh.count > 0);
  strings.set({ pipes: [pipe] }, false, false);
  const normal = meshesNow();
  const cones = (list) => list.filter((mesh) => mesh.geometry.type === 'ConeGeometry');
  assert.ok(cones(normal).length > 0, 'flow arrows normally');
  strings.set({ pipes: [pipe] }, false, true);
  const plain = meshesNow();
  assert.equal(cones(plain).length, 0, 'no arrows');
  assert.ok(plain.length < normal.length, 'climbs fold into the one plain mesh');
  const tubes = plain.filter((mesh) => mesh.geometry.type === 'CylinderGeometry' && mesh.count === 3);
  assert.equal(tubes.length, 1, 'all three pipe pieces in one mesh');
  const colors = new Set([0, 1, 2].map((index) => { const color = new THREE.Color(); tubes[0].getColorAt(index, color); return color.getHex(); }));
  assert.equal(colors.size, 1, 'one colour');
  // The overlay takes the switch too and still draws a climbing segment
  const marks = createPortMarks(view);
  marks.setPlain(true);
  assert.doesNotThrow(() => marks.setPlaced([{ from: [0, 0, 0], to: [0, 0, 10], type: 'water', tilt: 'up', key: 'a' }]));
  marks.setPlain(false);
});
