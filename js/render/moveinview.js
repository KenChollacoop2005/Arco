import * as THREE from '../../vendor/three/three.module.min.js';
import { figureBones } from './figure.js';

export const MOVE_IN_MS = 2500; // whole moment, walk to dap and hold
const WALK_END_MS = 1050; // both have arrived
const TURN_END_MS = 1350; // turned to face each other
const REACH_END_MS = 1650; // hands meet
const BUMP_MS = 1750; // the dap lands
const PULL_END_MS = 2050; // hands settle after the bump
const SETTLE_SHARE = 0.12; // how far hands ease back after the bump
const STEP_MS = 260; // one stride of the walk
const BOB_MM_SHARE = 0.035; // walk bounce, share of height
const START_SHARE = 2.6; // walkers start this many heights out
const STAND_SHARE = 0.42; // each stands this far from the middle
const REACH_UP_SHARE = 0.12; // hands meet this much above hand height
const BUMP_SHARE = 0.03; // hands push past the meeting point
const VIEW_REACH_SHARE = 0.95; // half the framed height, in heights
const VIEW_LIFT_SHARE = 0.48; // framed centre above the floor
const WALK_TURN = Math.PI / 5; // three-quarter turn while walking
const FACE_TURN = Math.PI / 2; // profile, facing the other
const KEY_INTENSITY = 2.6; // key light
const FILL_INTENSITY = 1.5; // sky fill
const MAX_PIXEL_RATIO = 2; // render scale cap

const span = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const ease = (share) => share * share * (3 - 2 * share);

// One figure as bone groups under a root, with its near hand's rest point
function walker(figure, side) {
  const root = new THREE.Group();
  const bones = figureBones(figure);
  for (const group of Object.values(bones)) root.add(group);
  const hand = side < 0 ? 'handL' : 'handR';
  return { root, bones, hand, rest: new THREE.Vector3(...figure.joints[hand]), height: figure.heightMm };
}

// Two figures meet and dap up; draw(t) poses them at t ms
export function createMoveInView(canvas, { left, right }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const fill = new THREE.HemisphereLight(0xffffff, 0xbdbab3, FILL_INTENSITY);
  fill.position.set(0, 0, 1);
  const key = new THREE.DirectionalLight(0xfffaf2, KEY_INTENSITY);
  key.position.set(-0.5, -0.9, 0.8);
  scene.add(fill, key);
  // Player from the left, resident from the right; near hands face the camera
  const people = [walker(left, -1), walker(right, 1)];
  const height = Math.max(people[0].height, people[1].height);
  for (const person of people) scene.add(person.root);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, height * 40);
  camera.up.set(0, 0, 1);
  camera.position.set(0, -height * 20, height * VIEW_LIFT_SHARE);
  camera.lookAt(0, 0, height * VIEW_LIFT_SHARE);

  function fit() {
    const width = canvas.clientWidth;
    const tall = canvas.clientHeight;
    if (!width || !tall) return;
    renderer.setSize(width, tall, false);
    const reach = height * VIEW_REACH_SHARE;
    camera.left = (-reach * width) / tall;
    camera.right = (reach * width) / tall;
    camera.top = reach;
    camera.bottom = -reach;
    camera.updateProjectionMatrix();
  }

  const local = new THREE.Vector3();
  function draw(t) {
    fit();
    const walk = ease(span(t, 0, WALK_END_MS));
    const turn = ease(span(t, WALK_END_MS, TURN_END_MS));
    // Hands meet, bump, ease back a little and stay together for the last frame
    const reach = ease(span(t, TURN_END_MS, REACH_END_MS)) * (1 - SETTLE_SHARE * ease(span(t, BUMP_MS, PULL_END_MS)));
    const bump = Math.sin(Math.PI * span(t, REACH_END_MS, BUMP_MS));
    const meet = new THREE.Vector3(0, -height * 0.05, 0);
    people.forEach((person, index) => {
      const side = index === 0 ? -1 : 1;
      const x = side * height * (STAND_SHARE + (START_SHARE - STAND_SHARE) * (1 - walk));
      const stepping = t < WALK_END_MS ? Math.abs(Math.sin((Math.PI * t) / STEP_MS)) : 0;
      person.root.position.set(x, 0, stepping * height * BOB_MM_SHARE);
      person.root.rotation.z = -side * (WALK_TURN + (FACE_TURN - WALK_TURN) * turn);
      person.root.updateMatrixWorld(true);
      meet.z = person.rest.z + height * REACH_UP_SHARE;
      // Near hand to the meeting point, a little past it on the bump
      local.copy(meet).add(new THREE.Vector3(-side * height * BUMP_SHARE * bump, 0, 0));
      person.root.worldToLocal(local);
      const hand = person.bones[person.hand];
      hand.position.copy(local.sub(person.rest).multiplyScalar(reach));
    });
    renderer.render(scene, camera);
  }

  return {
    draw,
    dispose() {
      for (const person of people) person.root.traverse((child) => {
        if (!child.isMesh) return;
        child.geometry.dispose();
        if (child.material.userData.own) child.material.dispose();
      });
      renderer.dispose();
    },
  };
}

export const MOVE_IN_BUMP_MS = BUMP_MS; // when the burst slams in
