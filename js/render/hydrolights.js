import * as THREE from '../../vendor/three/three.module.min.js';
import { GROUPS } from '../core/palette.js';
import { instancePose, poseApply } from '../core/grid.js';
import { hydroLight } from '../core/hydrolooks.js';

// Lights over powered hydroponics, each fitted to its look; visual only (Run M8)
const LIT_GROUPS = ['lamp', 'growLamp']; // parts drawn unlit, so they glow
const LIT_BOOST = 1.15; // lit parts a touch brighter than their colour

// Corner points of a shape's faces in its own frame, as polygons
function facesOf(shape) {
  if (shape.kind === 'box') {
    const [x0, y0, z0] = shape.min;
    const [x1, y1, z1] = shape.max;
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    return [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((face) => face.map((index) => c[index]));
  }
  if (shape.kind === 'cyl') {
    const ring = (radius, z) => Array.from({ length: shape.sides }, (unused, step) => {
      const angle = (step / shape.sides) * Math.PI * 2 + ((shape.turnDeg || 0) * Math.PI) / 180;
      return [shape.center[0] + radius * Math.cos(angle), shape.center[1] + radius * Math.sin(angle), z];
    });
    const [low, high] = [ring(shape.radiusLow, shape.from), ring(shape.radiusHigh, shape.to)];
    const faces = [[...low].reverse(), high];
    for (let step = 0; step < shape.sides; step++) faces.push([low[step], low[(step + 1) % shape.sides], high[(step + 1) % shape.sides], high[step]]);
    return faces;
  }
  if (shape.kind === 'prism') {
    const [axisA, axisB, axisC] = shape.axes;
    const point = ([a, b], c) => [0, 1, 2].map((axis) => shape.origin[axis] + axisA[axis] * a + axisB[axis] * b + axisC[axis] * c);
    const [low, high] = [shape.poly.map((corner) => point(corner, shape.from)), shape.poly.map((corner) => point(corner, shape.to))];
    const faces = [[...low].reverse(), high];
    for (let step = 0; step < low.length; step++) faces.push([low[step], low[(step + 1) % low.length], high[(step + 1) % low.length], high[step]]);
    return faces;
  }
  return [];
}

// One geometry of flat coloured triangles from posed fixtures
function geometryOf(parts) {
  const positions = [];
  const colors = [];
  for (const { pose, op } of parts) {
    const color = new THREE.Color((GROUPS[op.group] || GROUPS.steelStub)[0]);
    if (LIT_GROUPS.includes(op.group)) color.multiplyScalar(LIT_BOOST);
    for (const face of facesOf(op.shape)) {
      const world = face.map((corner) => poseApply(pose, ...corner));
      for (let index = 1; index + 1 < world.length; index++) {
        for (const corner of [world[0], world[index], world[index + 1]]) {
          positions.push(...corner);
          colors.push(color.r, color.g, color.b);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createHydroLights(view) {
  const group = new THREE.Group();
  view.scene.add(group);
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  let shownKey = '';

  function clear() {
    for (const child of [...group.children]) {
      group.remove(child);
      child.geometry.dispose();
    }
  }

  return {
    group,
    // Powered hydroponics as placed instances, bridge fields included
    set(instances) {
      const key = instances.map((instance) => `${instance.id}:${instance.x},${instance.y},${instance.z},${instance.rot}:${instance.lk}:${instance.le || 0}:${instance.bp || 0}.${instance.bw || 0}`).join('|');
      if (key === shownKey) return;
      shownKey = key;
      clear();
      const plain = [];
      const glowing = [];
      for (const instance of instances) {
        const light = hydroLight(instance);
        if (!light) continue;
        const pose = instancePose(instance);
        for (const op of light.ops) (LIT_GROUPS.includes(op.group) ? glowing : plain).push({ pose, op });
      }
      if (plain.length > 0) {
        const mesh = new THREE.Mesh(geometryOf(plain), body);
        mesh.castShadow = true;
        group.add(mesh);
      }
      if (glowing.length > 0) group.add(new THREE.Mesh(geometryOf(glowing), lit));
      view.requestRender();
    },
    setShown(on) {
      group.visible = on;
      view.requestRender();
    },
  };
}
