import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, STORY_MM, PORT_STEM_MM, PIPE_RADIUS_MM, POINTS } from '../config.js';
import { instancePose, variantKey } from '../core/grid.js';
import { makeFigure } from '../core/figure.js';
import { span, alongPath, pathUpTo, screenBetween, TUTORIAL_CURSOR_START, TUTORIAL_PORTS } from '../core/tutorial.js';
import { createModuleMaterials, createPlinthMaterial, STATE_NORMAL, STATE_GHOST } from './materials.js';
import { figureMesh } from './figure.js';
import { pathTube } from './tubes.js';
import { withCaution } from './caution.js';
import { PORT_COLORS, portModel } from './portmarks.js';

const PLINTH_RADIUS_MM = 72; // mini plinth radius
const PLINTH_DEPTH_MM = 8; // mini plinth thickness
const PLINTH_SEGMENTS = 64; // mini plinth roundness
const RIM_INSET_MM = 2.5; // rim line inside the edge
const VIEW_AZIMUTH = -Math.PI / 4; // camera turn, the same corner as the main view
const VIEW_ELEVATION = Math.PI / 6; // camera height angle
const VIEW_DISTANCE_MM = 900; // camera standoff, ortho so only clipping
const VIEW_REACH_MM = 78; // half the framed height
const VIEW_LIFT_MM = 22; // framed centre above the plinth
const KEY_INTENSITY = 2.4; // key light strength
const FILL_INTENSITY = 1.4; // sky fill strength
const KEY_DIRECTION = [-0.45, -0.62, 0.92]; // key light, as the main view
const DONE_START = -1000; // build animation already finished
const NEUTRAL_TONE = 0.5; // concrete tone of every mini piece
const MAX_PIXEL_RATIO = 2; // render scale cap
const STEM_LENGTH_MM = 2.4; // port stem out of its wall
const STEM_COLOR = 0x9a9893; // matte grey stem, as the main view
const CAP_MM = 1.7; // coloured port cap radius
const WIRE_MM = 0.6; // drawn wire radius
const WIRE_COLOR = 0x2b2a27; // drawn wire ink
const PIPE_SIDE_COLOR = 0x8b9296; // pipe run along the level
const TUBE_SIDES = 8; // facets on lines
const WATER_COLOR = 0x3f8fd6; // water in the farm
const WATER_OPACITY = 0.8; // water see-through
const LIFT_DROP_MM = 14; // a placed piece falls this far as it settles
const WATER_INSET_MM = 9; // water stays this far inside the farm's edge
const WATER_SINK_MM = 3; // water starts this far under the farm's top
const WATER_DEPTH_MM = 2.5; // water depth once full
const FIGURE_LOOKS = [0x5a17, 0x91c3, 0x2e64]; // seeded residents in the scenes
const CARRY_SCALE = 1.9; // carried resident drawn this much larger
const PICK_LIFT_MM = 16; // drag path bows up this far midway
const PICK_GROW_MS = 300; // picked piece grows to full size
const PICK_FROM_SCALE = 0.35; // picked piece starts this small
const TRAY_PICK = [0.16, 0.86]; // tray card spot until the overlay is measured
const RESIDENT_PICK = [0.12, 0.5]; // resident card spot until measured
const PORT_SCALE = 5; // port models drawn this much larger
const PORT_STEM_SHOW_MM = 1.3; // port stem length, as in play
const PORT_CHIP_MM = [12, 12, 3]; // wall chip behind each port
const PORT_CHIP_COLOR = 0xc9c5bc; // wall chip concrete
const PORT_POP_MS = [250, 380]; // first port appears, then one per step
const PORT_GROW_MS = 260; // port grows in over this long

const cell = (value) => value * CELL_MM; // cells to mm
const story = (value) => value * STORY_MM; // stories to mm

// Mini pieces as puzzle records: family, footprint, stories, seed, mask, place
const piece = (id, family, fp, h, x, y, z, seed) => ({ id, family, fp, h, seed, mask: 15, roof: false, x, y, z, rot: 0 });
const SCENES = {
  goal: { modules: [piece(1, 'podium', '2x2', 1, -1, -1, 0, 1527722567), piece(2, 'housing', '1x2', 2, -1, -1, 1, 2019894483)] },
  place: { modules: [piece(1, 'podium', '2x2', 1, -1, -1, 0, 1527722567), piece(2, 'housing', '1x2', 2, -1, -1, 1, 2019894483)] },
  move: { modules: [piece(1, 'podium', '2x2', 1, -1, -1, 0, 1527722567), piece(2, 'housing', '1x1', 2, 0, -1, 1, 2019894483), piece(3, 'shop', '1x1', 1, -1, 0, 1, 1957903787)] },
  residents: { modules: [piece(1, 'podium', '2x2', 1, -1, -1, 0, 1527722567), piece(2, 'housing', '1x2', 2, -1, -1, 1, 2019894483)] },
  ports: { modules: [], bare: true },
  power: { modules: [piece(1, 'generator', '1x1', 1, -2, -1, 0, 731), piece(2, 'housing', '1x1', 2, 1, -1, 0, 2019894483)] },
  water: { modules: [piece(1, 'well', '1x1', 1, -2, -1, 0, 412), piece(2, 'housing', '1x1', 2, 1, -1, 0, 2019894483), piece(3, 'farm', '1x1', 1, 1, -1, 2, 88)] },
};

// Rest matrix of a module record, as the main view places it
function restMatrix(instance) {
  const pose = instancePose(instance);
  return new THREE.Matrix4().makeTranslation(pose.x, pose.y, pose.z).multiply(new THREE.Matrix4().makeRotationZ((pose.turns * Math.PI) / 2));
}

// Small orthographic stage drawing one card's scene at a given loop time
// meshes: prepare(records) builds geometry, partOf(key) returns it
export function createTutorView(canvas, { prepare, partOf }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = false;
  const scene = new THREE.Scene();
  const fill = new THREE.HemisphereLight(0xffffff, 0xbdbab3, FILL_INTENSITY);
  fill.position.set(0, 0, 1);
  const key = new THREE.DirectionalLight(0xfffaf2, KEY_INTENSITY);
  key.position.set(...KEY_DIRECTION);
  scene.add(fill, key);
  const plinthShape = new THREE.CylinderGeometry(PLINTH_RADIUS_MM, PLINTH_RADIUS_MM, PLINTH_DEPTH_MM, PLINTH_SEGMENTS);
  plinthShape.rotateX(Math.PI / 2);
  plinthShape.translate(0, 0, -PLINTH_DEPTH_MM / 2);
  const plinth = new THREE.Mesh(plinthShape, createPlinthMaterial(PLINTH_RADIUS_MM - RIM_INSET_MM, CELL_MM));
  scene.add(plinth);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, VIEW_DISTANCE_MM * 3);
  camera.up.set(0, 0, 1);
  const target = new THREE.Vector3(0, 0, VIEW_LIFT_MM);
  camera.position.copy(target).add(new THREE.Vector3(Math.cos(VIEW_ELEVATION) * Math.cos(VIEW_AZIMUTH), Math.cos(VIEW_ELEVATION) * Math.sin(VIEW_AZIMUTH), Math.sin(VIEW_ELEVATION)).multiplyScalar(VIEW_DISTANCE_MM));
  camera.lookAt(target);
  const materials = createModuleMaterials();
  const lineMaterials = {
    wire: new THREE.MeshStandardMaterial({ color: WIRE_COLOR, roughness: 0.7 }),
    side: new THREE.MeshStandardMaterial({ color: PIPE_SIDE_COLOR, roughness: 0.6 }),
    up: withCaution(new THREE.MeshStandardMaterial({ roughness: 0.6 })),
    stem: new THREE.MeshStandardMaterial({ color: STEM_COLOR, roughness: 0.95 }),
    power: new THREE.MeshStandardMaterial({ color: PORT_COLORS.power, roughness: 0.6 }),
    water: new THREE.MeshStandardMaterial({ color: PORT_COLORS['water-out'], roughness: 0.6 }),
    fill: new THREE.MeshStandardMaterial({ color: WATER_COLOR, roughness: 0.2, transparent: true, opacity: WATER_OPACITY }),
  };
  let stage = null;
  let width = 0;
  let height = 0;

  function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.left = -VIEW_REACH_MM * aspect;
    camera.right = VIEW_REACH_MM * aspect;
    camera.top = VIEW_REACH_MM;
    camera.bottom = -VIEW_REACH_MM;
    camera.updateProjectionMatrix();
  }

  // A world point in canvas pixels
  const projected = new THREE.Vector3();
  function project(point) {
    projected.set(...point).project(camera);
    return [((projected.x + 1) / 2) * width, ((1 - projected.y) / 2) * height];
  }

  // Stage share point on a plane: normal and offset
  const ray = new THREE.Vector3();
  const look = new THREE.Vector3();
  function onPlane([shareX, shareY], normal, offset) {
    ray.set(shareX * 2 - 1, 1 - shareY * 2, -1).unproject(camera);
    camera.getWorldDirection(look);
    const along = (offset - ray.dot(normal)) / look.dot(normal);
    return [ray.x + look.x * along, ray.y + look.y * along, ray.z + look.z * along];
  }
  const UP = new THREE.Vector3(0, 0, 1);
  const facing = new THREE.Vector3(Math.cos(VIEW_AZIMUTH), Math.sin(VIEW_AZIMUTH), 0);
  const across = new THREE.Vector3(-Math.sin(VIEW_AZIMUTH), Math.cos(VIEW_AZIMUTH), 0);
  const level = (share, z) => onPlane(share, UP, z);
  const upright = (share) => onPlane(share, facing, 0);

  // Picked at a stage spot, carried along a bowed path to a point
  function carryPath(spot, to) {
    const from = level(spot, to[2]);
    const mid = from.map((value, axis) => (value + to[axis]) / 2 + (axis === 2 ? PICK_LIFT_MM : 0));
    return [from, mid, to];
  }

  // One module as a single instance with the game's material; geometry may arrive later
  function moduleNode(record) {
    const holder = new THREE.Group();
    const rest = restMatrix(record);
    let mesh = null;
    let state = STATE_NORMAL;
    let lit = 0;
    const attach = () => {
      const part = partOf(variantKey(record));
      if (!part || mesh) return;
      const geometry = new THREE.BufferGeometry();
      for (const name of ['position', 'color', 'aMeta', 'aWin']) if (part.geometry.getAttribute(name)) geometry.setAttribute(name, part.geometry.getAttribute(name));
      geometry.setIndex(part.geometry.getIndex());
      geometry.boundingBox = part.geometry.boundingBox;
      geometry.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array([DONE_START, state, story(record.h), NEUTRAL_TONE]), 4));
      geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array([lit, 0]), 2));
      mesh = new THREE.InstancedMesh(geometry, materials.lit, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.frustumCulled = false;
      holder.add(mesh);
    };
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(rest);
    return {
      holder,
      attach,
      // Offset from rest in mm, scale about the footprint centre
      place(offset = [0, 0, 0], scale = 1) {
        const pose = instancePose(record);
        const centre = [pose.x + cell(1) / 2, pose.y + cell(1) / 2, pose.z];
        const scaled = new THREE.Matrix4().makeTranslation(...centre).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(new THREE.Matrix4().makeTranslation(-centre[0], -centre[1], -centre[2]));
        holder.matrix.copy(new THREE.Matrix4().makeTranslation(...offset).multiply(scaled).multiply(rest));
        holder.visible = scale > 0.01;
      },
      setState(next) {
        state = next;
        if (mesh) {
          mesh.geometry.getAttribute('aAnim').setY(0, next);
          mesh.geometry.getAttribute('aAnim').needsUpdate = true;
        }
      },
      setLit(share) {
        lit = share;
        if (mesh) {
          mesh.geometry.getAttribute('aLight').setX(0, share);
          mesh.geometry.getAttribute('aLight').needsUpdate = true;
        }
      },
      // Highest point of the mesh, or the stories when it has not arrived
      top: () => (mesh && mesh.geometry.boundingBox ? story(record.z) + mesh.geometry.boundingBox.max.z : story(record.z + record.h)),
      dispose() {
        if (mesh) mesh.geometry.dispose();
      },
    };
  }

  // Port stem out of a wall facing -y, with its coloured cap
  function portNode(point, kind) {
    const group = new THREE.Group();
    const stem = new THREE.CylinderGeometry(PORT_STEM_MM, PORT_STEM_MM, STEM_LENGTH_MM, 12);
    const stemMesh = new THREE.Mesh(stem, lineMaterials.stem);
    stemMesh.position.set(0, -STEM_LENGTH_MM / 2, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(CAP_MM, CAP_MM, 0.5, 16), lineMaterials[kind]);
    cap.position.set(0, -STEM_LENGTH_MM - 0.25, 0);
    group.add(stemMesh, cap);
    group.position.set(...point);
    return group;
  }

  // Tube that redraws when its drawn share changes
  function lineNode(points, material, radius) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    let last = -1;
    return {
      mesh,
      draw(share) {
        const rounded = Math.round(share * 200) / 200;
        if (rounded === last) return;
        last = rounded;
        mesh.geometry.dispose();
        mesh.geometry = (rounded > 0 && pathTube(pathUpTo(points, rounded), radius, TUBE_SIDES)) || new THREE.BufferGeometry();
      },
      dispose: () => mesh.geometry.dispose(),
    };
  }

  function figureNode(looks) {
    const figure = makeFigure(looks);
    const mesh = figureMesh(figure);
    return { mesh, height: figure.heightMm };
  }

  // Scene parts and their update per card
  const BUILDERS = {
    goal(parts) {
      const [, home] = parts.modules;
      const people = FIGURE_LOOKS.map((looks, index) => ({ ...figureNode(looks), from: [-30 + index * 16, -56, 0], at: 500 + index * 900 }));
      for (const person of people) parts.group.add(person.mesh);
      const door = [cell(-0.5), -cell(1) - 1, story(1) + 4];
      const per = 2 * POINTS.needMet + POINTS.wantMet + POINTS.happy;
      return (t) => {
        let inside = 0;
        for (const person of people) {
          const share = span(t, person.at, person.at + 700);
          const lift = Math.sin(share * Math.PI) * 18;
          const point = person.from.map((value, axis) => value + (door[axis] - value) * share);
          person.mesh.position.set(point[0], point[1], point[2] + lift);
          person.mesh.scale.setScalar(1 - span(t, person.at + 550, person.at + 700) * 0.99);
          if (share >= 1) inside += 1;
        }
        home.setLit(inside / people.length);
        const tags = people.map((person, index) => ({ key: `goal${index}`, point: [door[0] + (index - 1) * 12, door[1], story(3) + 6 + span(t, person.at + 700, person.at + 1300) * 8], text: `+${per}`, on: t > person.at + 700 && t < person.at + 1500 }));
        return { score: inside * per, full: people.length * per, tags };
      };
    },
    place(parts) {
      const [, moving] = parts.modules;
      const rest = [-12.5, 0, story(1)];
      const hold = [0, -cell(1), story(2)];
      const grip = (at) => at.map((value, axis) => value + hold[axis]);
      const landing = grip([rest[0], rest[1], rest[2] + LIFT_DROP_MM]);
      return (t, anchors = {}) => {
        const spot = anchors.pick || TRAY_PICK;
        const fall = span(t, 2400, 2800, false);
        const settle = fall * fall;
        const held = t < 2400 ? alongPath(carryPath(spot, landing), span(t, 600, 2300)) : grip([rest[0], rest[1], rest[2] + LIFT_DROP_MM * (1 - settle)]);
        const at = held.map((value, axis) => value - hold[axis]);
        const grow = PICK_FROM_SCALE + (1 - PICK_FROM_SCALE) * span(t, 500, 500 + PICK_GROW_MS);
        moving.place([at[0] - rest[0], at[1] - rest[1], at[2] - rest[2]], t < 500 ? 0 : grow);
        moving.setState(t < 2400 ? STATE_GHOST : STATE_NORMAL);
        const cursor = t < 500 ? { screen: screenBetween(TUTORIAL_CURSOR_START, spot, span(t, 0, 450)), pressed: t > 420 } : { point: held, pressed: t < 2400 };
        return { cursor, tray: t < 500 ? 1 : 0 };
      };
    },
    move(parts) {
      const [, house, shop] = parts.modules;
      return (t) => {
        const shift = span(t, 700, 1500);
        house.place([-cell(1) * shift, 0, 0]);
        const gone = span(t, 2500, 3100);
        const back = span(t, 3900, 4250);
        const away = gone * (1 - back);
        shop.place([-40 * away, -60 * away, 30 * away], 1 - away * 0.85);
        const houseGrip = [cell(0.5) - cell(1) * shift, -cell(1), story(3)];
        const shopGrip = [cell(-0.5) - 40 * away, cell(1) - 60 * away, story(2) + 30 * away];
        let cursor = { point: houseGrip, pressed: t > 650 && t < 1550 };
        if (t >= 1550 && t < 2400) cursor = { point: alongPath([houseGrip, shopGrip], span(t, 1550, 2400)), pressed: false };
        if (t >= 2400) cursor = { point: shopGrip, pressed: t > 2450 && t < 3150 };
        return {
          cursor,
          tags: [
            { key: 'move', point: [cell(-0.5), -cell(1), story(3) + 6], text: String(POINTS.siteMove), on: t > 1500 && t < 3900 },
            { key: 'return', point: [cell(-1.5), -cell(1), story(2) + 6], text: String(POINTS.demolition), on: t > 3100, struck: t > 4000 },
          ],
          undo: t > 3800 && t < 4500,
        };
      };
    },
    residents(parts) {
      const [, home] = parts.modules;
      const person = figureNode(FIGURE_LOOKS[1]);
      parts.group.add(person.mesh);
      const door = [cell(-0.5), -cell(1) - 4, story(2) + 6 + person.height * CARRY_SCALE];
      return (t, anchors = {}) => {
        const spot = anchors.pick || RESIDENT_PICK;
        const drop = span(t, 2000, 2300);
        const at = alongPath(carryPath(spot, door), span(t, 600, 1900));
        const size = CARRY_SCALE * span(t, 450, 650) * (1 - drop * 0.99);
        person.mesh.visible = t > 450;
        person.mesh.position.set(at[0], at[1], at[2] - person.height * size - drop * 6);
        person.mesh.rotation.y = Math.sin(t / 220) * 0.12 * (1 - drop);
        person.mesh.scale.setScalar(Math.max(0.01, size));
        home.setLit(t > 2300 ? 0.6 : 0);
        const cursor = t < 500 ? { screen: screenBetween(TUTORIAL_CURSOR_START, spot, span(t, 0, 450)), pressed: t > 420 } : { point: [at[0], at[1], at[2] + 2], pressed: t < 2000 };
        return { cursor, picked: t > 450, card: t > 2300 ? Math.floor(span(t, 2400, 3600, false) * 5) : -1 };
      };
    },
    ports(parts) {
      const basis = new THREE.Matrix4().makeBasis(across, UP, facing);
      const grown = new THREE.Matrix4();
      const models = TUTORIAL_PORTS.map((skin) => {
        const holder = new THREE.Group();
        const chipShape = new THREE.BoxGeometry(...PORT_CHIP_MM).translate(0, 0, -PORT_CHIP_MM[2] / 2);
        const chip = new THREE.Mesh(chipShape, new THREE.MeshStandardMaterial({ color: PORT_CHIP_COLOR, roughness: 0.95 }));
        chip.userData.dispose = () => {
          chipShape.dispose();
          chip.material.dispose();
        };
        const model = portModel(skin, PORT_STEM_SHOW_MM);
        model.scale.setScalar(PORT_SCALE);
        holder.add(chip, model);
        holder.matrixAutoUpdate = false;
        parts.group.add(holder);
        return holder;
      });
      return (t, anchors = {}) => {
        const spots = anchors.ports || [];
        models.forEach((holder, index) => {
          const from = PORT_POP_MS[0] + index * PORT_POP_MS[1];
          const grow = span(t, from, from + PORT_GROW_MS);
          holder.visible = grow > 0 && !!spots[index];
          if (!holder.visible) return;
          holder.matrix.copy(basis).setPosition(...upright(spots[index]));
          holder.matrix.multiply(grown.makeScale(grow, grow, grow));
        });
        return { shown: models.filter((holder) => holder.visible).length };
      };
    },
    power(parts) {
      const [, home] = parts.modules;
      const from = [cell(-1.5), cell(-1), story(0.55)];
      const to = [cell(1.5), cell(-1), story(1.4)];
      const pivot = [0, cell(-1) - 8, story(1.6)];
      for (const point of [from, to]) parts.group.add(portNode(point, 'power'));
      const route = [[from[0], from[1] - STEM_LENGTH_MM, from[2]], pivot, [to[0], to[1] - STEM_LENGTH_MM, to[2]]];
      const wire = lineNode(route, lineMaterials.wire, WIRE_MM);
      parts.group.add(wire.mesh);
      parts.lines.push(wire);
      return (t) => {
        const drawn = t < 700 ? 0 : t < 1700 ? 0.5 * span(t, 700, 1700, false) : t < 1900 ? 0.5 : 0.5 + 0.5 * span(t, 1900, 2700, false);
        wire.draw(drawn);
        home.setLit(t > 2800 ? 1 : 0);
        const tip = drawn > 0 ? alongPath(route, drawn) : alongPath([[-70, -80, 70], route[0]], span(t, 0, 650));
        return { cursor: { point: tip, pressed: t > 650 && t < 2750 } };
      };
    },
    water(parts) {
      const from = [cell(-1.5), cell(-1), story(0.5)];
      const to = [cell(1.5), cell(-1), story(2.5)];
      parts.group.add(portNode(from, 'water'), portNode(to, 'water'));
      const lip = -STEM_LENGTH_MM - 1;
      const corner = [cell(1.5), cell(-1) + lip - 2, story(0.5)];
      const side = lineNode([[from[0], from[1] + lip, from[2]], corner], lineMaterials.side, PIPE_RADIUS_MM);
      const up = lineNode([corner, [to[0], to[1] + lip - 2, to[2]], [to[0], to[1] + lip, to[2]]], lineMaterials.up, PIPE_RADIUS_MM);
      parts.group.add(side.mesh, up.mesh);
      parts.lines.push(side, up);
      const farm = parts.modules[2];
      const water = new THREE.Mesh(new THREE.BoxGeometry(cell(1) - WATER_INSET_MM, cell(1) - WATER_INSET_MM, 1), lineMaterials.fill);
      water.geometry.translate(0, 0, 0.5);
      parts.group.add(water);
      return (t) => {
        const run = span(t, 600, 1800, false);
        const climb = span(t, 1900, 2900, false);
        side.draw(run);
        up.draw(climb);
        const fill = span(t, 3000, 3800);
        water.visible = fill > 0;
        water.position.set(cell(1.5), cell(-0.5), farm.top() - WATER_SINK_MM);
        water.scale.z = Math.max(0.01, fill * WATER_DEPTH_MM);
        const tip = climb > 0 ? alongPath([corner, [to[0], to[1] + lip, to[2]]], climb) : run > 0 ? alongPath([[from[0], from[1] + lip, from[2]], corner], run) : alongPath([[-70, -80, 40], [from[0], from[1] + lip, from[2]]], span(t, 0, 550));
        return { cursor: { point: tip, pressed: t > 550 && t < 2950 }, climbing: climb > 0 && climb < 1 };
      };
    },
  };

  function clear() {
    if (!stage) return;
    scene.remove(stage.group);
    for (const node of stage.modules) node.dispose();
    for (const line of stage.lines) line.dispose();
    stage.group.traverse((child) => {
      if (child.userData && child.userData.dispose) child.userData.dispose();
    });
    stage = null;
  }

  return {
    // Builds a card's scene; meshes come in when the worker has them
    show(id) {
      clear();
      if (!SCENES[id]) return false;
      fit();
      const group = new THREE.Group();
      plinth.visible = !SCENES[id].bare;
      const modules = SCENES[id].modules.map(moduleNode);
      for (const node of modules) group.add(node.holder);
      stage = { id, group, modules, lines: [] };
      stage.update = BUILDERS[id](stage);
      scene.add(group);
      const mine = stage;
      prepare(SCENES[id].modules).then(() => {
        if (stage === mine) for (const node of modules) node.attach();
      }).catch(() => {});
      for (const node of modules) node.attach();
      return true;
    },
    // Draws loop time t; anchors are overlay spots as stage shares
    frame(t, anchors = {}) {
      if (!stage) return null;
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) fit();
      const out = stage.update(t, anchors) || {};
      renderer.render(scene, camera);
      return out;
    },
    project,
    size: () => [width, height],
    clear,
    dispose() {
      clear();
      renderer.dispose();
    },
  };
}
