import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { CELL_MM, STORY_MM, MAX_MODULE_STORIES, SHOWROOM_IDLE_MS, SHOWROOM_EASE_MS, SHOWROOM_SPIN } from '../config.js';
import { FOOTPRINTS, footprintSize } from '../core/grid.js';
import { createModuleMaterials, createPlinthMaterial, STATE_NORMAL, SKETCH_END, sharedUniforms } from './materials.js';
import { timeLights } from './scene.js';

const LIP_MM = 6; // showroom plinth past the largest footprint
const PLINTH_DEPTH_MM = 10; // showroom plinth thickness
const PLINTH_SEGMENTS = 64; // showroom plinth roundness
const RIM_INSET_MM = 2.5; // rim line inside the edge
const VIEW_AZIMUTH = -Math.PI / 4; // default camera turn around the model
const VIEW_ELEVATION = Math.PI / 6; // default camera height angle
const VIEW_DISTANCE_MM = 900; // camera standoff, ortho so only clipping
const FRAME_PAD = 1.15; // margin around the plinth and model
const MIN_ZOOM = 0.6; // farthest zoom out
const MAX_ZOOM = 4; // closest zoom in
const DONE_START = -1000; // build animation already finished
const KEY_INTENSITY = 2.4; // key light strength
const FILL_INTENSITY = 1.4; // sky fill strength
const KEY_DIRECTION = [-0.45, -0.62, 0.92]; // key light direction, same as the main view
const SHOW_KEY = 0xfffaf2; // key light colour by day
const SHOW_SKY = 0xffffff; // sky fill colour by day
const SHOW_GROUND = 0xbdbab3; // ground fill colour by day
const ANIM_SIZE = 4; // floats per instance: start, state, height, tone
const NEUTRAL_TONE = 0.5; // concrete tone of the showroom piece
const MAX_PIXEL_RATIO = 2; // render scale cap
const FIGURE_FILL = 0.55; // resident figure share of the view height
const HIDDEN_START = 1e9; // build animation not started: nothing shows
const TALL_SHARE = 0.6; // share of a height that must fit above the view centre
const WIDTH_PAD = 1.05; // plinth width kept on screen when staged

// Radius that fits any footprint turned any way, in mm
const largest = Math.max(...Object.keys(FOOTPRINTS).map((id) => Math.hypot(...footprintSize(id, 0)))) * CELL_MM;
export const SHOWROOM_RADIUS_MM = largest / 2 + LIP_MM;

const smooth = (share) => share * share * (3 - 2 * share);

// Small orthographic stage for one saved module, slowly turning
export function createShowroom(canvas, reducedMotion) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const fill = new THREE.HemisphereLight(SHOW_SKY, SHOW_GROUND, FILL_INTENSITY);
  fill.position.set(0, 0, 1);
  scene.add(fill);
  const key = new THREE.DirectionalLight(SHOW_KEY, KEY_INTENSITY);
  key.position.set(...KEY_DIRECTION);
  scene.add(key);

  const plinthShape = new THREE.CylinderGeometry(SHOWROOM_RADIUS_MM, SHOWROOM_RADIUS_MM, PLINTH_DEPTH_MM, PLINTH_SEGMENTS);
  plinthShape.rotateX(Math.PI / 2);
  plinthShape.translate(0, 0, -PLINTH_DEPTH_MM / 2);
  scene.add(new THREE.Mesh(plinthShape, createPlinthMaterial(SHOWROOM_RADIUS_MM - RIM_INSET_MM, CELL_MM)));

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, VIEW_DISTANCE_MM * 3);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion;
  controls.minZoom = MIN_ZOOM;
  controls.maxZoom = MAX_ZOOM;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = SHOWROOM_SPIN;
  const materials = createModuleMaterials();
  materials.lit.clippingPlanes = [];
  let turning = true;
  let staged = null;
  let pour = null;
  let frame0 = [0, 0];
  const frameCallbacks = new Set();
  let piece = null;
  let active = false;
  let idleTimer = 0;
  let ease = null;
  let height = 0;
  let homeZoom = 1;
  const reach = Math.max(SHOWROOM_RADIUS_MM, MAX_MODULE_STORIES * STORY_MM * 0.6) * FRAME_PAD;

  // Staged zoom: the asked zoom, held down so the piece, its headroom and the plinth width fit
  function stagedZoom() {
    if (!staged) return 1;
    const aspect = canvas.clientWidth && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : 1;
    const tall = reach / ((height + staged.headroom) * TALL_SHARE);
    const wide = (reach * Math.max(1, aspect)) / (SHOWROOM_RADIUS_MM * WIDTH_PAD);
    return Math.min(staged.zoom, tall, wide);
  }

  // Default angle around the model's middle
  function home() {
    const target = new THREE.Vector3(0, 0, height / 2);
    const offset = new THREE.Vector3(Math.cos(VIEW_ELEVATION) * Math.cos(VIEW_AZIMUTH), Math.cos(VIEW_ELEVATION) * Math.sin(VIEW_AZIMUTH), Math.sin(VIEW_ELEVATION)).multiplyScalar(VIEW_DISTANCE_MM);
    return { target, position: target.clone().add(offset), zoom: homeZoom };
  }

  function fit() {
    const width = canvas.clientWidth;
    const tall = canvas.clientHeight;
    if (!width || !tall) return;
    renderer.setSize(width, tall, false);
    const aspect = width / tall;
    camera.left = -reach * Math.max(1, aspect);
    camera.right = reach * Math.max(1, aspect);
    camera.top = reach / Math.min(1, aspect);
    camera.bottom = -reach / Math.min(1, aspect);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(canvas);

  function settle() {
    const view = home();
    camera.position.copy(view.position);
    controls.target.copy(view.target);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    controls.update();
  }

  // After a pause the view eases home, then turns again
  controls.addEventListener('start', () => {
    clearTimeout(idleTimer);
    ease = null;
    controls.autoRotate = false;
  });
  controls.addEventListener('end', () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const view = home();
      ease = { start: performance.now(), from: { position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom }, to: view };
    }, SHOWROOM_IDLE_MS);
  });

  function frame(now) {
    if (!active) return;
    requestAnimationFrame(frame);
    if (ease) {
      const share = Math.min(1, (now - ease.start) / SHOWROOM_EASE_MS);
      const step = smooth(share);
      camera.position.lerpVectors(ease.from.position, ease.to.position, step);
      controls.target.lerpVectors(ease.from.target, ease.to.target, step);
      camera.zoom = ease.from.zoom + (ease.to.zoom - ease.from.zoom) * step;
      camera.updateProjectionMatrix();
      if (share >= 1) {
        ease = null;
        controls.autoRotate = turning && !reducedMotion;
      }
    }
    if (piece && pour !== null) setStart(pour);
    for (const callback of frameCallbacks) callback(now);
    controls.update();
    renderer.render(scene, camera);
  }

  // Build animation start for a pour share: 0 hidden, 1 set; null for a finished piece
  function startOf(share) {
    return share === null ? DONE_START : share <= 0 ? HIDDEN_START : sharedUniforms.uTime.value - (SKETCH_END + (1 - SKETCH_END) * Math.min(1, share)) * sharedUniforms.uDuration.value;
  }
  function setStart(share) {
    const anim = piece && piece.geometry && piece.geometry.getAttribute('aAnim');
    if (!anim) return;
    anim.setX(0, startOf(share));
    anim.needsUpdate = true;
  }
  // Instanced copy of a geometry with its own pour, for the reveal
  function copyMesh(geometry, material) {
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(ANIM_SIZE), ANIM_SIZE);
    anim.setXYZW(0, DONE_START, STATE_NORMAL, height, NEUTRAL_TONE);
    geometry.setAttribute('aAnim', anim);
    const mesh = new THREE.InstancedMesh(geometry, material, 1);
    mesh.setMatrixAt(0, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.userData.setPour = (share) => {
      anim.setX(0, startOf(share));
      anim.needsUpdate = true;
    };
    return mesh;
  }

  function dropPiece() {
    if (!piece) return;
    scene.remove(piece);
    if (piece.geometry) piece.geometry.dispose();
    if (piece.dispose) piece.dispose();
    if (piece.userData.dispose) piece.userData.dispose();
    piece = null;
  }

  return {
    // part from the module view cache, null to clear
    show(part, variant) {
      dropPiece();
      height = variant ? variant.h * STORY_MM : 0;
      homeZoom = stagedZoom();
      controls.maxZoom = Math.max(MAX_ZOOM, homeZoom);
      if (part && variant) {
        const geometry = new THREE.BufferGeometry();
        for (const name of ['position', 'color', 'aMeta']) geometry.setAttribute(name, part.geometry.getAttribute(name));
        geometry.setIndex(part.geometry.getIndex());
        const anim = new THREE.InstancedBufferAttribute(new Float32Array(ANIM_SIZE), ANIM_SIZE);
        anim.setXYZW(0, DONE_START, STATE_NORMAL, height, NEUTRAL_TONE);
        geometry.setAttribute('aAnim', anim);
        piece = new THREE.InstancedMesh(geometry, materials.lit, 1);
        // Centre the footprint on the plinth
        const box = part.geometry.boundingBox;
        frame0 = [-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2];
        piece.setMatrixAt(0, new THREE.Matrix4().makeTranslation(frame0[0], frame0[1], 0));
        piece.frustumCulled = false;
        scene.add(piece);
        setStart(pour);
      }
      clearTimeout(idleTimer);
      ease = null;
      controls.autoRotate = turning && !reducedMotion;
      settle();
    },
    // Concrete pour share of the piece: 0 hidden, 1 set, null finished
    setPour(share) {
      pour = share;
      setStart(share);
    },
    // Reveal staging: zoom, spin share and headroom in mm, kept for the next piece; null ends it
    stage(settings) {
      staged = settings;
      fit();
      homeZoom = stagedZoom();
      controls.maxZoom = Math.max(MAX_ZOOM, homeZoom);
      controls.autoRotateSpeed = SHOWROOM_SPIN * (settings ? settings.spin : 1);
      settle();
    },
    // Where the piece sits: footprint offset in mm and height
    pieceFrame: () => ({ offset: frame0.slice(), height }),
    // Reveal: the piece's arrays (positions, index, kinds per vertex), null without a piece
    pieceArrays() {
      const geometry = piece && piece.geometry;
      const meta = geometry && geometry.getAttribute('aMeta');
      if (!meta) return null;
      const kinds = new Float32Array(meta.count);
      for (let at = 0; at < meta.count; at++) kinds[at] = meta.getX(at);
      const index = geometry.getIndex();
      return { positions: geometry.getAttribute('position').array, index: index ? index.array : null, kinds };
    },
    // Reveal: clip planes on the piece; null clears them
    clipPiece(planes) {
      materials.lit.clippingPlanes = planes || [];
      materials.lit.needsUpdate = true;
    },
    // Reveal: a copy of the piece, whole or picked triangles moved by -centre, own material, not in the scene
    pieceCopy(material, triangles = null, centre = [0, 0, 0]) {
      if (!piece || !piece.geometry.getAttribute('aMeta')) return null;
      const source = piece.geometry;
      const geometry = new THREE.BufferGeometry();
      if (!triangles) {
        for (const name of ['position', 'color', 'aMeta']) geometry.setAttribute(name, source.getAttribute(name));
        geometry.setIndex(source.getIndex());
      } else {
        const index = source.getIndex();
        const corner = (slot) => (index ? index.getX(slot) : slot);
        for (const name of ['position', 'color', 'aMeta']) {
          const from = source.getAttribute(name);
          const values = new Float32Array(triangles.length * 3 * from.itemSize);
          let write = 0;
          for (const first of triangles) {
            for (let offset = 0; offset < 3; offset++) {
              const vertex = corner(first + offset);
              for (let item = 0; item < from.itemSize; item++) values[write++] = from.array[vertex * from.itemSize + item] - (name === 'position' ? centre[item] : 0);
            }
          }
          geometry.setAttribute(name, new THREE.BufferAttribute(values, from.itemSize));
        }
      }
      const mesh = copyMesh(geometry, material);
      mesh.position.set(frame0[0] + centre[0], frame0[1] + centre[1], centre[2]);
      mesh.userData.dispose = () => {
        geometry.deleteAttribute('aAnim');
        if (triangles) geometry.dispose();
      };
      return mesh;
    },
    scene,
    // Called every drawn frame with the time; returns a remover
    onFrame(callback) {
      frameCallbacks.add(callback);
      return () => frameCallbacks.delete(callback);
    },
    // Slow turn on or off; off also eases the view home
    setTurning(on) {
      turning = on;
      controls.autoRotate = on && !reducedMotion;
      if (!on) settle();
    },
    // A resident figure mesh, zoomed in to fill the stage
    showFigure(mesh, figureHeight) {
      dropPiece();
      fit();
      height = figureHeight;
      homeZoom = (2 * reach * FIGURE_FILL) / figureHeight;
      controls.maxZoom = Math.max(MAX_ZOOM, homeZoom * 2);
      piece = mesh;
      scene.add(piece);
      clearTimeout(idleTimer);
      ease = null;
      controls.autoRotate = !reducedMotion;
      settle();
    },
    // Time of day lights, scaled to this stage's own day strengths
    setTime(time) {
      const day = timeLights('day');
      const [keyColor, keyStrength, direction, sky, ground, fillStrength] = time === 'day' ? [SHOW_KEY, day[1], KEY_DIRECTION, SHOW_SKY, SHOW_GROUND, day[5]] : timeLights(time);
      key.color.setHex(keyColor);
      key.intensity = KEY_INTENSITY * (keyStrength / day[1]);
      key.position.set(...direction);
      fill.color.setHex(sky);
      fill.groundColor.setHex(ground);
      fill.intensity = FILL_INTENSITY * (fillStrength / day[5]);
    },
    setActive(on) {
      if (on === active) return;
      active = on;
      if (on) {
        fit();
        requestAnimationFrame(frame);
      }
    },
  };
}
