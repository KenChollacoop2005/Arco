import * as THREE from '../../vendor/three/three.module.min.js';
import { plinthReachMm } from '../core/grid.js';

const TONE_COLORS = { want: 0x2a8a4c, hate: 0xcc2a2a, dream: 0xc08a00, water: 0x12b0e0, power: 0xd9a400 }; // wants green, hates red, dreams gold, needs by service
const FILL_OPACITY = 0.12; // range fill, light enough to see pieces through
const EDGE_OPACITY = 0.6; // outline at the plinth and the edge
const ROUTE_OPACITY = 0.9; // routes and blocked cables
const SPHERE_SEGMENTS = [48, 25]; // around and up; odd rows keep the equator off a seam
const RING_STEPS = 64; // points around a circle
const PLINTH_LIFT_MM = 0.3; // plinth outlines sit just above the top
const FOCUS_ORDER = 3; // drawn after the modules
const noRaycast = () => {}; // previews never take clicks

// Rounded box outline at height z: the core's rectangle grown by radius
function roundedRect(core, radius, z) {
  const [x0, y0] = core.min;
  const [x1, y1] = core.max;
  return Array.from({ length: RING_STEPS + 1 }, (unused, index) => {
    const angle = (index / RING_STEPS) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    return new THREE.Vector3((dx >= 0 ? x1 : x0) + dx * radius, (dy >= 0 ? y1 : y0) + dy * radius, z);
  });
}

// Trait focus in the scene: range shapes in the condition's colour, plus routes
export function createHighlight(view) {
  const group = new THREE.Group();
  group.renderOrder = FOCUS_ORDER;
  view.scene.add(group);
  const fills = {};
  const edges = {};
  const fillOf = (tone, side) => {
    const key = `${tone}:${side}`;
    if (!fills[key]) fills[key] = new THREE.MeshBasicMaterial({ color: TONE_COLORS[tone], transparent: true, opacity: FILL_OPACITY, depthWrite: false, side });
    return fills[key];
  };
  const edgeOf = (tone, opacity = EDGE_OPACITY) => {
    const key = `${tone}:${opacity}`;
    if (!edges[key]) edges[key] = new THREE.LineBasicMaterial({ color: TONE_COLORS[tone], transparent: true, opacity, depthWrite: false });
    return edges[key];
  };
  const keep = (object) => {
    object.renderOrder = FOCUS_ORDER;
    object.raycast = noRaycast;
    group.add(object);
  };
  const line = (points, material) => keep(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));

  function sphere(shape, tone) {
    const geometry = new THREE.SphereGeometry(shape.radius, SPHERE_SEGMENTS[0], SPHERE_SEGMENTS[1], Math.PI / SPHERE_SEGMENTS[0]);
    geometry.rotateX(Math.PI / 2);
    const centre = shape.core.min.map((value, axis) => (value + shape.core.max[axis]) / 2);
    const half = shape.core.min.map((value, axis) => (shape.core.max[axis] - value) / 2);
    const position = geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      for (let axis = 0; axis < 3; axis++) {
        const value = position.getComponent(index, axis);
        position.setComponent(index, axis, centre[axis] + value + Math.sign(value) * half[axis]);
      }
    }
    geometry.computeVertexNormals();
    keep(new THREE.Mesh(geometry, fillOf(tone, THREE.FrontSide)));
    line(roundedRect(shape.core, shape.radius, centre[2]), edgeOf(tone));
    const below = Math.max(0, shape.core.min[2]);
    if (below < shape.radius) line(roundedRect(shape.core, Math.sqrt(shape.radius ** 2 - below ** 2), PLINTH_LIFT_MM), edgeOf(tone));
  }

  function box(shape, tone) {
    const size = shape.max.map((value, axis) => value - shape.min[axis]);
    const geometry = new THREE.BoxGeometry(...size);
    geometry.translate(...shape.min.map((value, axis) => value + size[axis] / 2));
    keep(new THREE.Mesh(geometry, fillOf(tone, THREE.FrontSide)));
    keep(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeOf(tone)));
  }

  function plane(shape, tone) {
    const radius = plinthReachMm();
    const geometry = new THREE.CircleGeometry(radius, RING_STEPS);
    geometry.translate(0, 0, shape.z);
    keep(new THREE.Mesh(geometry, fillOf(tone, THREE.DoubleSide)));
    line(roundedRect({ min: [0, 0], max: [0, 0] }, radius, shape.z), edgeOf(tone));
  }

  function clear() {
    for (const child of [...group.children]) {
      child.geometry.dispose();
      group.remove(child);
    }
  }

  return {
    // focus from traitFocus, or null to clear
    set(focus) {
      clear();
      if (focus) {
        const tone = TONE_COLORS[focus.tone] ? focus.tone : 'want';
        for (const shape of focus.shapes || []) {
          if (shape.type === 'sphere') sphere(shape, tone);
          else if (shape.type === 'box') box(shape, tone);
          else if (shape.type === 'plane' && shape.z !== null) plane(shape, tone);
        }
        for (const route of focus.lines) line(route.map((point) => new THREE.Vector3(...point)), edgeOf(tone, ROUTE_OPACITY));
      }
      view.requestRender();
    },
  };
}
