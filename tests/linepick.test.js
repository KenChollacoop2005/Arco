import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { PIPE_RADIUS_MM, WIRE_CUT_MM } from '../js/config.js';
import { lineInFront } from '../js/core/pointer.js';

const SIZE_MM = 25; // one module cube
const CAMERAS = [[80, -60, 50], [-70, -50, 40], [60, 70, 30], [-50, 80, 60], [10, -90, 20], [90, 10, 70], [0, 0, 120]]; // eye spots round the module
const box = new THREE.Mesh(new THREE.BoxGeometry(SIZE_MM, SIZE_MM, SIZE_MM), new THREE.MeshBasicMaterial());
box.position.set(SIZE_MM / 2, SIZE_MM / 2, SIZE_MM / 2);
box.updateMatrixWorld();
const raycaster = new THREE.Raycaster();

// Eye distance to the first drawn surface toward a point, as the picker finds it
function firstHit(eye, toward) {
  const origin = new THREE.Vector3(...eye);
  raycaster.set(origin, new THREE.Vector3(...toward).sub(origin).normalize());
  const [hit] = raycaster.intersectObject(box, false);
  return hit ? hit.distance : null;
}
const fromEye = (eye, point) => Math.hypot(...point.map((value, axis) => value - eye[axis]));
// Clicked right on the line: the pointer ray and the line's own ray are the same
const clickable = (eye, point) => lineInFront(fromEye(eye, point), PIPE_RADIUS_MM, firstHit(eye, point), firstHit(eye, point));

test('a line hidden inside a module never takes a click, from any side', () => {
  // A wire grazing a wall as deep as it may, and a pipe through the middle
  for (const point of [[SIZE_MM / 2, WIRE_CUT_MM, SIZE_MM / 2], [SIZE_MM / 2, SIZE_MM / 2, SIZE_MM / 2]]) {
    for (const eye of CAMERAS) assert.equal(clickable(eye, point), false, `inside at ${point}, eye ${eye}`);
  }
});

test('a line behind a module takes no click through it; seen from its own side it does', () => {
  const behind = [SIZE_MM / 2, SIZE_MM + PIPE_RADIUS_MM, SIZE_MM / 2]; // on the north wall
  for (const eye of CAMERAS) {
    const facing = eye[1] > SIZE_MM;
    assert.equal(clickable(eye, behind), facing, `eye ${eye}: ${facing ? 'facing the wall' : 'module in between'}`);
  }
});

test('a line in the open or on the near face takes the click; a module under the pointer in front of it wins', () => {
  const open = [-20, -20, 5];
  for (const eye of CAMERAS) {
    const hidden = firstHit(eye, open) !== null && firstHit(eye, open) < fromEye(eye, open) - PIPE_RADIUS_MM;
    assert.equal(clickable(eye, open), !hidden, `eye ${eye}`);
  }
  // Pointer on the module's near face, a line visible beside it but farther away
  const eye = CAMERAS[0];
  const under = firstHit(eye, [SIZE_MM / 2, SIZE_MM / 2, SIZE_MM / 2]);
  const far = [-40, 60, 5];
  assert.ok(fromEye(eye, far) > under);
  assert.equal(lineInFront(fromEye(eye, far), PIPE_RADIUS_MM, under, firstHit(eye, far)), false, 'the module under the pointer takes the click');
});
