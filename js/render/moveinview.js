import * as THREE from '../../vendor/three/three.module.min.js';
import { figureBones } from './figure.js';
import { figureJoints } from '../core/figure.js';

export const MOVE_IN_MS = 3250; // whole moment, slide, walk, wind-up, dap and hold
const SLIDE_END_MS = 700; // both glide in from the screen edges
const WALK_END_MS = 1500; // the last few steps, then both have arrived
const TURN_END_MS = 1800; // turned to face each other
const WINDUP_END_MS = 2200; // hands pulled back and up
const REACH_END_MS = 2400; // hands swing in and meet
const BUMP_MS = 2500; // the dap lands
const PULL_END_MS = 2800; // hands settle after the bump
const NEUTRAL_END_MS = 700; // both hands ease to the default pose while gliding in
const SETTLE_SHARE = 0.12; // how far hands ease back after the bump
const STEP_MS = 260; // one stride of the walk
const BOB_MM_SHARE = 0.035; // walk bounce, share of height
const EDGE_IN_SHARE = 0.32; // walkers start this many heights inside the screen edge
const WALK_SHARE = 0.75; // the walked part, in heights, after the glide
const STAND_SHARE = 0.42; // each stands this far from the middle
const FIGURE_PX = 368; // figure height on screen, twice the old card's
const FIGURE_VIEW_SHARE = 0.46; // short windows: figure height share of the window
const REACH_UP_SHARE = 0.12; // hands meet this much above hand height
const BUMP_SHARE = 0.03; // hands push past the meeting point
const WINDUP_BACK_SHARE = 0.16; // wind-up: hand pulled back, in heights
const WINDUP_UP_SHARE = 0.2; // wind-up: hand raised, in heights
const VIEW_LIFT_SHARE = 0.5; // framed centre above the floor, in heights
const WALK_TURN = Math.PI / 5; // three-quarter turn while walking
const FACE_TURN = Math.PI * 0.3; // three-quarter view: facing the other, turned a little toward the camera
const KEY_INTENSITY = 2.6; // key light
const FILL_INTENSITY = 1.5; // sky fill
const MAX_PIXEL_RATIO = 2; // render scale cap

const span = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const ease = (share) => share * share * (3 - 2 * share);

const RIGHT_HAND = 'handL'; // the figure's own right hand (it faces -y)

// One figure as bone groups under a root; rest: each hand as built, neutral: the default pose with nothing held
function walker(figure) {
  const root = new THREE.Group();
  const bones = figureBones(figure);
  for (const group of Object.values(bones)) root.add(group);
  const toMm = figure.heightMm / figure.params.height;
  const plain = figureJoints({ ...figure.params, accessory: null, hold: null });
  const hands = ['handL', 'handR'].map((name) => ({ name, rest: new THREE.Vector3(...figure.joints[name]), neutral: new THREE.Vector3(...plain[name]).multiplyScalar(toMm) }));
  const dap = hands.find((entry) => entry.name === RIGHT_HAND);
  return { root, bones, hands, hand: RIGHT_HAND, rest: dap.rest, neutral: dap.neutral, height: figure.heightMm };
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
  // Player from the left, resident from the right; both dap with the right hand
  const people = [walker(left), walker(right)];
  const height = Math.max(people[0].height, people[1].height);
  for (const person of people) scene.add(person.root);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, height * 40);
  camera.up.set(0, 0, 1);
  camera.position.set(0, -height * 20, height * VIEW_LIFT_SHARE);
  camera.lookAt(0, 0, height * VIEW_LIFT_SHARE);

  // Whole window: the figure's height on screen is fixed, the edges are where the walkers start
  let edge = height * 3;
  let figurePx = FIGURE_PX;
  function fit() {
    const width = canvas.clientWidth;
    const tall = canvas.clientHeight;
    if (!width || !tall) return;
    renderer.setSize(width, tall, false);
    figurePx = Math.min(FIGURE_PX, tall * FIGURE_VIEW_SHARE);
    const reach = (height * tall) / (2 * figurePx);
    camera.left = (-reach * width) / tall;
    camera.right = (reach * width) / tall;
    camera.top = reach;
    camera.bottom = -reach;
    camera.updateProjectionMatrix();
    edge = Math.max(height * (STAND_SHARE + WALK_SHARE), camera.right - height * EDGE_IN_SHARE);
  }

  const local = new THREE.Vector3();
  function draw(t) {
    fit();
    // A fast glide most of the way in, then the last few steps
    const glide = 1 - (1 - span(t, 0, SLIDE_END_MS)) ** 3;
    const walk = span(t, SLIDE_END_MS, WALK_END_MS);
    const turn = ease(span(t, WALK_END_MS, TURN_END_MS));
    // Wind up, swing in, bump, ease back
    const wind = ease(span(t, TURN_END_MS, WINDUP_END_MS));
    const swing = span(t, WINDUP_END_MS, REACH_END_MS) ** 2;
    const settle = SETTLE_SHARE * ease(span(t, BUMP_MS, PULL_END_MS));
    const bump = Math.sin(Math.PI * span(t, REACH_END_MS, BUMP_MS));
    const meet = new THREE.Vector3(0, -height * 0.05, 0);
    people.forEach((person, index) => {
      const side = index === 0 ? -1 : 1;
      const walkFrom = height * (STAND_SHARE + WALK_SHARE);
      const x = side * (t < SLIDE_END_MS ? edge + (walkFrom - edge) * glide : walkFrom + (height * STAND_SHARE - walkFrom) * walk);
      const stepping = t >= SLIDE_END_MS && t < WALK_END_MS ? Math.abs(Math.sin((Math.PI * (t - SLIDE_END_MS)) / STEP_MS)) : 0;
      person.root.position.set(x, 0, stepping * height * BOB_MM_SHARE);
      person.root.rotation.z = -side * (WALK_TURN + (FACE_TURN - WALK_TURN) * turn);
      person.root.updateMatrixWorld(true);
      // Both hands ease from how the figure stands to the same default pose, so every dap starts alike
      const calm = ease(span(t, 0, NEUTRAL_END_MS));
      for (const entry of person.hands) if (entry.name !== person.hand) person.bones[entry.name].position.copy(entry.rest.clone().lerp(entry.neutral, calm).sub(entry.rest));
      meet.z = person.neutral.z + height * REACH_UP_SHARE;
      // Hand at its default pose, wound up and at the meeting point
      const rest = person.root.localToWorld(person.rest.clone().lerp(person.neutral, calm));
      const wound = rest.clone().add(new THREE.Vector3(side * height * WINDUP_BACK_SHARE, 0, height * WINDUP_UP_SHARE));
      const met = meet.clone().add(new THREE.Vector3(-side * height * BUMP_SHARE * bump, 0, 0));
      local.copy(rest).lerp(wound, wind).lerp(met, swing).lerp(rest, settle);
      person.root.worldToLocal(local);
      const hand = person.bones[person.hand];
      hand.position.copy(local.sub(person.rest));
    });
    renderer.render(scene, camera);
    lastMeet.copy(meet);
  }

  // Where the hands meet on the canvas, px, and the figure's height on screen
  const lastMeet = new THREE.Vector3(0, 0, height);
  function hands() {
    const point = lastMeet.clone().project(camera);
    return { x: ((point.x + 1) / 2) * canvas.clientWidth, y: ((1 - point.y) / 2) * canvas.clientHeight, figurePx };
  }

  return {
    draw,
    hands,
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
