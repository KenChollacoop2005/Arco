import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, STORY_MM, TUTOR_FOCUS } from '../config.js';
import { instanceCells } from '../core/grid.js';
import { plinthEdgeMm } from '../render/scene.js';
import { createTutorialRun, flattenChapters, ALWAYS_ALLOWED } from './engine.js';
import { createTutorialScene, TUTORIAL_WORLD } from './scene.js';
import { createTutorialOverlay, DIM_MS, OUTLINE_MS, LEADER_MS, BOX_MS } from './overlay.js';
import { createDemo } from './demo.js';
import { createTutorialChrome, showExitNote } from './chrome.js';
import { anchorIds } from '../core/puzzle.js';
import { PANEL_SELECTORS, panelStates, stepPanels, stepTargets, stepFocus, clickAllowed, isSceneTarget } from './focus.js';
import { cameraEaseMs, clampDirection, orderShare, STEP_GAP_MS, CLICK_SLOP_PX } from './pace.js';
import { confettiPuff } from '../ui/confetti.js';

const TUTORIAL_UI = ['.tut-chrome', '.tut-overlay', '.tut-ident', '.tut-banner', 'dialog', '[role="dialog"]', '[role="alertdialog"]']; // the tutorial's own parts and dialogs, never locked
const LOCKED_EVENTS = ['pointerdown', 'click', 'dblclick', 'contextmenu']; // events the lock stops outside the focus
const READING = '.has-reason'; // condition lines open their description at any step
const CLICK_SKIP = 'button, a, input, select, textarea, .tut-chrome'; // controls a click-to-continue press leaves alone
const IDENTIFY_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu']; // stopped first, on the window, while Identify is on
const SAFE_SIDE_PX = 8; // boxes keep this far from the frame
const CUT_PAD_PX = 8; // a UI cut-out reaches this far past its target
const PORT_RING_PX = 14; // ring radius round a port tip
const PORT_BOX_MM = 2; // a port's world box reaches this far round its tip
const PLINTH_SAMPLES = 48; // points along the plinth rim outline
const PLINTH_DEPTH_MM = 18; // plinth depth under the deck
const SIDE_PANEL_MIN_PX = 60; // a panel this tall or taller bounds the scene at its side
const ANCHOR_KEEP_PX = 24; // a recalculated anchor moves the box only past this far
const SEEN_MARGIN_PX = 24; // a target counts as on screen this far inside the free screen
const SETTLE_FRAMES = 2; // world and camera still for this many frames before the focus shows
const SETTLE_MAX_MS = 2500; // the focus shows after this long whatever moves, once a glide or close view is done
const TURNS_DEG = [0, 45, -45, 90, -90, 135, -135, 180]; // camera turns tried to see a hidden target
const HIDE_TOLERANCE_MM = 1.5; // hits this close in front of a point still count as reaching it
const DEMO_LEAD_MS = 190; // the demo starts this long after the box is in
const WORK_PAD_PX = 36; // a demo path's area the box keeps clear
const DROP_LIFT = 0.12; // a demo drops this share up a spot's height
const DONE_PUFF = { ms: 600, white: 0 }; // the success puff: short and all green
const DONE_GREEN = '#7fd58c'; // success green, as --tut-green

// Convex hull of screen points, for outlines that follow a piece's silhouette
function hullOf(points) {
  const sorted = [...points].sort((first, second) => first.x - second.x || first.y - second.y);
  const cross = (origin, first, second) => (first.x - origin.x) * (second.y - origin.y) - (first.y - origin.y) * (second.x - origin.x);
  const half = (list) => {
    const out = [];
    for (const point of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], point) <= 0) out.pop();
      out.push(point);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}
const boundsOf = (points) => {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};
const toRect = (rect) => ({ left: rect.left, top: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top });

// Runs one tutorial in the game: scene, steps, focus, boxes and the input lock
// hooks: game parts (puzzleUi, builder, residents, rig, modules, canvas, lines, select, setMode, sceneFocus) and copy
export function createTutorialSession(app, hooks) {
  let scene = null;
  let run = null;
  let overlay = null;
  let chrome = null;
  let current = null;
  let options = null;
  let shownVisit = -1;
  let puffedVisit = -1;
  // Steps whose demo already played; only Replay plays one again
  let demoPlayed = new Set();
  let token = 0;
  let demo = null;
  // show: the demo plays and the game waits; turn: the player acts
  let phase = 'turn';

  // One world anchor point per target for the step on screen
  const anchors = new Map();
  const viewRect = () => hooks.canvas.getBoundingClientRect();
  // Screen point of a world point in mm, or null behind the camera
  function screenOf(point, camera = hooks.rig.camera) {
    const projected = point.clone().project(camera);
    if (projected.z > 1) return null;
    const rect = viewRect();
    return { x: rect.left + ((projected.x + 1) / 2) * rect.width, y: rect.top + ((1 - projected.y) / 2) * rect.height };
  }
  const elementRect = (element) => {
    if (!element || element.offsetParent === null) return null;
    const rect = element.getBoundingClientRect();
    return rect.width === 0 && rect.height === 0 ? null : { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  };
  const uiElement = (target) => {
    if (target.resident) return document.querySelector(`#residentCards > [data-id="${target.resident}"]`);
    if (target.tray) return document.querySelector(`#buildPalette [data-key="${scene.trayKey(target.tray)}"]`);
    if (target.ui) return document.querySelector(target.ui);
    return null;
  };

  // World geometry of a scene target: its box, the module it belongs to and points that may show it
  function worldOf(target) {
    if (!scene) return null;
    if (target.piece !== undefined) {
      const id = scene.idOf(target.piece);
      const box = id === null ? null : hooks.modules.boxOf(id);
      return box ? { box, id } : null;
    }
    if (target.module !== undefined) {
      const box = hooks.modules.boxOf(target.module);
      return box ? { box, id: target.module } : null;
    }
    if (target.spot) {
      const spot = scene.spotBox(target.spot);
      return { box: new THREE.Box3(new THREE.Vector3(...spot.min), new THREE.Vector3(...spot.max)), id: null };
    }
    if (target.cell) {
      const [x, y, z] = target.cell;
      return { box: new THREE.Box3(new THREE.Vector3(x * CELL_MM, y * CELL_MM, z * STORY_MM), new THREE.Vector3((x + 1) * CELL_MM, (y + 1) * CELL_MM, (z + 1) * STORY_MM)), id: null };
    }
    if (target.port) {
      const id = scene.idOf(target.port.piece);
      const port = id === null ? null : hooks.lines.portsOf(id).find((entry) => (!target.port.type || entry.type === target.port.type) && (target.port.index === undefined || entry.index === target.port.index));
      if (!port) return null;
      const tip = new THREE.Vector3(...port.tip);
      return { box: new THREE.Box3(tip.clone().subScalar(PORT_BOX_MM), tip.clone().addScalar(PORT_BOX_MM)), id, tip, keep: hooks.modules.boxOf(id) };
    }
    if (target.plinth) {
      const radius = plinthEdgeMm();
      return { box: new THREE.Box3(new THREE.Vector3(-radius, -radius, -PLINTH_DEPTH_MM), new THREE.Vector3(radius, radius, 0)), id: null, plinth: radius };
    }
    return null;
  }

  // Points on a box that could show it: top middle, then the middle of each upright face
  function samplesOf(world) {
    if (world.tip) return [world.tip];
    const { min, max } = world.box;
    const middle = world.box.getCenter(new THREE.Vector3());
    return [new THREE.Vector3(middle.x, middle.y, max.z), new THREE.Vector3(min.x, middle.y, middle.z), new THREE.Vector3(max.x, middle.y, middle.z), new THREE.Vector3(middle.x, min.y, middle.z), new THREE.Vector3(middle.x, max.y, middle.z), middle];
  }

  // A world point nothing else stands in front of, seen through a camera
  const raycaster = new THREE.Raycaster();
  function reaches(point, ownId, camera, onPiece = false) {
    const projected = point.clone().project(camera);
    raycaster.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera);
    const along = point.clone().sub(raycaster.ray.origin).dot(raycaster.ray.direction);
    const hits = hooks.modules.pickPoints(raycaster);
    if (onPiece) return hits.length > 0 && hits[0].id === ownId; // a click there lands on the piece itself
    return !hits.some((hit) => hit.id !== ownId && hit.point.distanceTo(raycaster.ray.origin) < along - HIDE_TOLERANCE_MM);
  }

  // First point of a scene target that is on screen in the free area and not hidden, or null
  function shownPoint(target, camera = hooks.rig.camera) {
    const world = worldOf(target);
    if (!world) return null;
    if (world.plinth) return { x: 0, y: 0 };
    const free = safe();
    for (const point of samplesOf(world)) {
      const screen = screenOf(point, camera);
      if (!screen || screen.x < free.left + SEEN_MARGIN_PX || screen.x > free.right - SEEN_MARGIN_PX || screen.y < free.top + SEEN_MARGIN_PX || screen.y > free.bottom - SEEN_MARGIN_PX) continue;
      if (reaches(point, world.id, camera, world.id !== null && !world.tip)) return screen;
    }
    return null;
  }

  // Where a target is on screen: outline shape, bounds, the dot's spot and the world box to keep
  function locate(target) {
    if (!target || !scene) return null;
    if (!isSceneTarget(target)) {
      const rect = elementRect(uiElement(target));
      return rect ? { kind: 'ui', rect: { left: rect.left, top: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height }, shape: 'rect', anchor: null } : null;
    }
    const world = worldOf(target);
    if (!world) return null;
    if (world.tip) {
      const tip = screenOf(world.tip);
      if (!tip) return null;
      return { kind: '3d', shape: 'circle', circle: { ...tip, r: PORT_RING_PX }, rect: { left: tip.x - PORT_RING_PX, top: tip.y - PORT_RING_PX, right: tip.x + PORT_RING_PX, bottom: tip.y + PORT_RING_PX }, anchor: tip, keep: world.keep };
    }
    if (world.plinth) {
      const rim = [];
      for (let sample = 0; sample < PLINTH_SAMPLES; sample++) {
        const turn = (sample / PLINTH_SAMPLES) * Math.PI * 2;
        const point = screenOf(new THREE.Vector3(Math.cos(turn) * world.plinth, Math.sin(turn) * world.plinth, 0));
        if (point) rim.push(point);
      }
      return rim.length > 2 ? { kind: '3d', shape: 'poly', points: hullOf(rim), rect: boundsOf(rim), anchor: null, keep: world.box } : null;
    }
    const corners = [];
    for (let corner = 0; corner < 8; corner++) {
      const point = screenOf(new THREE.Vector3(corner & 1 ? world.box.max.x : world.box.min.x, corner & 2 ? world.box.max.y : world.box.min.y, corner & 4 ? world.box.max.z : world.box.min.z));
      if (point) corners.push(point);
    }
    if (corners.length < 3) return null;
    return { kind: '3d', shape: 'poly', points: hullOf(corners), rect: boundsOf(corners), anchor: anchorOf(target, world), keep: world.box };
  }

  // A piece's anchor: the step's first unhidden sample, kept while it shows; a new one replaces it only past ANCHOR_KEEP_PX
  function anchorOf(target, world) {
    const key = JSON.stringify(target);
    const camera = hooks.rig.camera;
    const kept = anchors.get(key);
    if (kept && kept.box.equals(world.box) && reaches(kept.point, world.id, camera, world.id !== null)) return screenOf(kept.point);
    const point = samplesOf(world).find((sample) => reaches(sample, world.id, camera, world.id !== null)) || world.box.getCenter(new THREE.Vector3());
    if (kept && kept.box.equals(world.box)) {
      const was = screenOf(kept.point);
      const now = screenOf(point);
      if (was && now && Math.hypot(was.x - now.x, was.y - now.y) <= ANCHOR_KEEP_PX) return was;
    }
    anchors.set(key, { point, box: world.box.clone() });
    return screenOf(point);
  }

  // Old style lookup kept for scripts and the scene: a rect for boxes, a point for cells and ports
  function resolve(target) {
    if (!target || !scene) return null;
    if (target.cell) {
      const [x, y, z] = target.cell;
      return screenOf(new THREE.Vector3((x + 0.5) * CELL_MM, (y + 0.5) * CELL_MM, z * STORY_MM));
    }
    const found = locate(target);
    if (!found) return null;
    if (found.shape === 'circle') return { x: found.circle.x, y: found.circle.y };
    return toRect(found.rect);
  }

  // Panels the step uses are full, ones earlier steps used rest, the rest stay hidden
  function showPanels(step) {
    const earlier = step && current ? [...(current.prelude || []), ...flattenChapters(current.chapters).slice(0, step.index)] : [];
    const { used, resting } = step ? panelStates(earlier, step) : { used: [], resting: [] };
    for (const [key, selector] of Object.entries(PANEL_SELECTORS)) {
      const element = document.querySelector(selector);
      if (!element) continue;
      element.classList.toggle('tut-used', used.includes(key));
      element.classList.toggle('tut-rest', resting.includes(key));
    }
  }
  const shownRect = (selector) => {
    const element = document.querySelector(selector);
    const rect = element && element.getClientRects().length > 0 ? element.getBoundingClientRect() : null;
    return rect && rect.width > 0 ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null;
  };

  // Free screen: the stage over the bottom bar
  function safe() {
    const rect = viewRect();
    const bar = shownRect('.tut-bar');
    return { left: rect.left + SAFE_SIDE_PX, right: rect.right - SAFE_SIDE_PX, top: rect.top + SAFE_SIDE_PX, bottom: (bar ? bar.top : rect.bottom) - SAFE_SIDE_PX };
  }
  // Scene between the side columns, under the title and over the bar
  function sceneRoom() {
    const room = safe();
    const view = viewRect();
    const third = view.width / 3;
    const title = shownRect('.tut-title');
    let { left, right } = room;
    for (const rect of avoid()) {
      if (rect.bottom - rect.top < SIDE_PANEL_MIN_PX || rect.top >= room.bottom) continue;
      if (rect.right <= view.left + third) left = Math.max(left, rect.right);
      else if (rect.left >= view.right - third) right = Math.min(right, rect.left);
    }
    return { left, right, top: Math.max(room.top, title ? title.bottom + SAFE_SIDE_PX : room.top), bottom: room.bottom };
  }
  // Leaders never run into the tutorial's own frame: the bar with the timeline, the title, Comfy
  function noLeader(point) {
    return ['.tut-bar', '.tut-title', '.tut-comfy'].map(shownRect).some((rect) => rect && point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom);
  }
  // Screen a box must leave free: the frame and every game panel on screen
  function avoid() {
    const rects = ['.tut-title', '.tut-bar', '.tut-comfy'].map(shownRect);
    for (const selector of Object.values(PANEL_SELECTORS)) {
      const element = document.querySelector(selector);
      if (element && (element.classList.contains('tut-used') || element.classList.contains('tut-rest'))) rects.push(shownRect(selector));
    }
    return rects.filter(Boolean);
  }

  // Waits until the world is built and the camera still; false if the step changed meanwhile
  function settle(mine) {
    if (mine === token && !scene.busy() && !hooks.rig.gliding()) return Promise.resolve(true);
    return new Promise((resolve) => {
      let still = 0;
      const end = performance.now() + SETTLE_MAX_MS;
      const tick = () => {
        if (mine !== token) return resolve(false);
        still = scene.busy() || hooks.rig.gliding() ? 0 : still + 1;
        if (still >= SETTLE_FRAMES || (performance.now() > end && !scene.viewPending() && !hooks.rig.gliding())) return resolve(true);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // Camera turned round its target and moved onto a point, for trying views without moving
  function trialCamera(turnDeg, center) {
    const camera = hooks.rig.camera.clone();
    const pose = hooks.rig.pose();
    const pivot = new THREE.Vector3(...pose.target);
    const turned = camera.position.clone().sub(pivot).applyAxisAngle(new THREE.Vector3(0, 0, 1), (turnDeg * Math.PI) / 180);
    const offset = new THREE.Vector3(...clampDirection(turned.toArray())).multiplyScalar(turned.length());
    const goal = center || pivot;
    camera.position.copy(goal).add(offset);
    camera.up.set(0, 0, 1);
    camera.lookAt(goal);
    camera.updateMatrixWorld(true);
    return { camera, pose: { direction: offset.clone().normalize().toArray(), zoom: pose.zoom, target: goal.toArray() } };
  }

  // Eases the camera until every scene target shows, or at least the first
  // fixed: the step's close view already keeps its ports in sight, so it is never turned
  async function frameTargets(targets, mine, panelTargets = [], fixed = false) {
    if (!(await settle(mine))) return false;
    for (const target of panelTargets) {
      const element = uiElement(target);
      if (element && element.offsetParent !== null) element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const scenic = targets.filter(isSceneTarget);
    if (fixed || scenic.length === 0 || scenic.every((target) => shownPoint(target))) return true;
    const world = worldOf(scenic[0]);
    const center = world ? world.box.getCenter(new THREE.Vector3()) : null;
    const tries = [];
    for (const turn of TURNS_DEG) tries.push(trialCamera(turn, null), ...(center ? [trialCamera(turn, center)] : []));
    const pick = tries.find((trial) => scenic.every((target) => shownPoint(target, trial.camera))) || tries.find((trial) => shownPoint(scenic[0], trial.camera));
    if (!pick) return true;
    hooks.rig.glideTo(pick.pose, false, cameraEaseMs(hooks.rig.pose().direction, pick.pose.direction) / 1000);
    return settle(mine);
  }

  // Scene parts a step points at and its demo clicks: the camera turns until all show
  function stepSceneTargets(step) {
    const fromDemo = (step.demo || []).flatMap((move) => [...(move.drag || []), ...(move.line || []), move.click, move.to, move.from]).filter((target) => target && isSceneTarget(target));
    return [...stepFocus(step).targets, ...fromDemo.filter((target) => !stepFocus(step).targets.some((known) => JSON.stringify(known) === JSON.stringify(target)))];
  }

  // A hands-on step about Identify itself: Identify keeps the run going and its box up
  const identStep = (step) => !!step && step.mode === 'do' && !!step.wait && [step.wait.action, step.wait.also].some((pattern) => pattern && ['identify', 'ident-hover'].includes(pattern.kind));

  // Pieces a spot rests on: modules whose top is the spot's floor under its cells
  function underSpot(spot) {
    const instance = scene.spotInstance(spot);
    const cells = new Set(instanceCells(instance).map(([x, y]) => `${x},${y}`));
    return hooks.builder.snapshot().modules.filter((entry) => entry.z + entry.h === instance.z && instanceCells(entry).some(([x, y]) => cells.has(`${x},${y}`))).map((entry) => ({ module: entry.id }));
  }
  // What a hands-on step uses stays in full colour: its targets, the piece it moves, the spot and what is under it
  function keepTargets(step) {
    if (step.mode !== 'do') return [];
    const used = [...stepSceneTargets(step)];
    const action = step.wait && step.wait.action;
    if (action && action.piece && ['move', 'rotate', 'return', 'lift'].includes(action.kind)) used.push({ piece: action.piece });
    for (const target of [...used]) if (target.spot) used.push(...underSpot(target.spot));
    if (step.ghost && step.ghost.spot) used.push(...underSpot(step.ghost.spot));
    const seen = new Set();
    return used.filter((target) => {
      const key = JSON.stringify(target);
      return !seen.has(key) && seen.add(key);
    });
  }

  // UI parts a step points at or its demo uses, scrolled into view inside their drawer
  function stepUiTargets(step) {
    const moves = step.demo || [];
    const fromDemo = moves.flatMap((move) => [...(move.drag || []), ...(move.line || []), move.click, move.to, move.from]);
    return [...stepTargets(step), ...fromDemo].filter((target) => target && !isSceneTarget(target));
  }

  // Key caps a hands-on step uses: Identify's Q and any key its demo presses
  function keysOf(step) {
    if (step.mode !== 'do') return [];
    const keys = (step.demo || []).filter((move) => move.key).map((move) => move.key);
    if (step.wait && step.wait.action && ['identify', 'ident-hover'].includes(step.wait.action.kind)) keys.unshift('Q');
    return [...new Set(keys)];
  }

  // What the box says and points at for the run's current step
  function viewOf(state) {
    const step = state.step;
    const done = step.mode === 'do' && state.doneHere;
    const shown = step.bubble;
    const focus = stepFocus(step);
    const targets = focus.targets;
    const showing = step.mode === 'do' && !done && phase === 'show';
    const variant = done ? 'nice' : showing ? 'show' : step.mode === 'do' ? 'turn' : step.accent === 'warn' || step.accent === 'nice' ? step.accent : 'info';
    const action = step.wait && step.wait.action;
    const chapter = state.chapters[state.chapter];
    return {
      variant,
      label: step.label || hooks.copy.labels[variant] || '',
      text: shown ? shown.text : '',
      act: done ? step.done || hooks.copy.niceDefault : showing ? '' : step.act || '',
      pinned: done,
      mouse: !done && action && action.kind === 'camera' ? action.gesture : null,
      keys: done ? [] : keysOf(step),
      counter: `${step.inChapter + 1}/${chapter.steps.length}`,
      actions: step.actions || null,
      kind: targets.length === 0 ? 'none' : targets.every(isSceneTarget) ? '3d' : 'ui',
      targets,
      anchor: shown && shown.at ? shown.at : targets[0] || null,
      keep: keepTargets(step),
      chips: step.chips || null,
      ports: step.ports || null,
      note: step.note || null,
      side: step.boxSide || null,
      go: state.clickToGo ? hooks.copy.clickToGo : '',
    };
  }

  // What the run's current step shows: a new step frames its target, then focuses in order
  function render(state) {
    if (!overlay) return;
    const step = state.step;
    if (!step || state.ended) {
      overlay.hide();
      showPanels(null);
      return;
    }
    if (step.final && options && !options.finished) {
      options.finished = true;
      options.onFinish();
    }
    if (chrome) chrome.render(state);
    if (state.visit === shownVisit) {
      if (state.doneHere) {
        if (demo) demo.stop();
        phase = 'turn';
        tutorGhost(null);
        if (step.mode === 'do' && puffedVisit !== state.visit) {
          puffedVisit = state.visit;
          donePuff(step);
        }
      }
      overlay.update(viewOf(state));
      return;
    }
    shownVisit = state.visit;
    anchors.clear();
    const mine = ++token;
    // Identify left on from its own step closes when the next step is about something else
    if (chrome && chrome.identify.active() && !identStep(step)) chrome.identify.set(false);
    if (demo) demo.stop();
    tutorGhost(null);
    phase = step.mode === 'do' && step.demo && !state.doneHere && !demoPlayed.has(step.index) ? 'show' : 'turn';
    overlay.clear({ keep: true, keepMs: STEP_GAP_MS });
    showPanels(step);
    const began = performance.now();
    const closeView = (step.scene || []).some((op) => op.op === 'camera' && op.close);
    frameTargets(stepSceneTargets(step), mine, stepUiTargets(step), closeView).then((ready) => {
      if (!ready || mine !== token || !run) return;
      const share = orderShare(performance.now() - began);
      const swapped = overlay.show(viewOf(run.state()), share) === 'swap';
      const order = swapped ? 0 : (DIM_MS + OUTLINE_MS + LEADER_MS + BOX_MS) * share;
      overlay.setWork(workOf(step));
      const visit = run.state().visit;
      setTimeout(() => mine === token && run && run.shown(visit), order);
      if (phase === 'show') setTimeout(() => playDemo(step, mine), order + DEMO_LEAD_MS);
      else yourTurn(step, mine);
    });
  }

  // Green puff where the action landed: its last target, or the middle of the view
  function donePuff(step) {
    const targets = stepFocus(step).targets;
    const rect = viewRect();
    const at = (targets.length && pointOf(targets[targets.length - 1])) || { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    confettiPuff(at.x, at.y, [DONE_GREEN], DONE_PUFF);
  }

  // Screen point of a demo target: a UI centre, a scene anchor, a spot's footprint centre, a share of the free screen or an offset
  function pointOf(target) {
    if (!target) return null;
    if (target.screen) {
      const room = safe();
      return { x: room.left + (room.right - room.left) * target.screen[0], y: room.top + (room.bottom - room.top) * target.screen[1] };
    }
    if (target.ground) {
      const middles = target.ground.map((name) => hooks.modules.boxOf(scene.idOf(name))).filter(Boolean).map((box) => box.getCenter(new THREE.Vector3()));
      if (middles.length !== target.ground.length) return null;
      const middle = middles.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(middles.length);
      return screenOf(middle.setZ(0));
    }
    if (target.near) {
      const base = pointOf(target.near);
      return base ? { x: base.x + (target.dx || 0), y: base.y + (target.dy || 0) } : null;
    }
    if (target.spot) {
      const box = scene.spotBox(target.spot);
      return screenOf(new THREE.Vector3((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.min[2] + (box.max[2] - box.min[2]) * DROP_LIFT));
    }
    const found = locate(target);
    if (!found) return null;
    return found.anchor || { x: (found.rect.left + found.rect.right) / 2, y: (found.rect.top + found.rect.bottom) / 2 };
  }

  // Screen the player works in for a step: its demo path, kept free of the box
  function workOf(step) {
    if (step.mode !== 'do' || !step.demo) return [];
    const points = [];
    for (const move of step.demo) for (const target of [...(move.drag || []), ...(move.line || []), move.click, move.to, move.from]) if (target) points.push(pointOf(target));
    const known = points.filter(Boolean);
    if (known.length < 2) return [];
    const box = boundsOf(known);
    return [{ left: box.left - WORK_PAD_PX, top: box.top - WORK_PAD_PX, right: box.right + WORK_PAD_PX, bottom: box.bottom + WORK_PAD_PX }];
  }

  // What a hands-on box may never cover: its targets, and the straight path between the action's points
  function keepClear() {
    const step = run && run.state().step;
    if (!step || step.mode !== 'do') return null;
    const rects = stepFocus(step).targets.map(locate).filter(Boolean).map((found) => ({ left: found.rect.left - CUT_PAD_PX, top: found.rect.top - CUT_PAD_PX, right: found.rect.right + CUT_PAD_PX, bottom: found.rect.bottom + CUT_PAD_PX }));
    const points = [];
    for (const move of step.demo || []) for (const target of [...(move.drag || []), ...(move.line || []), move.from, move.click, move.to]) if (target) points.push(pointOf(target));
    const known = points.filter(Boolean);
    const segments = [];
    for (let index = 1; index < known.length; index++) if (Math.hypot(known[index].x - known[index - 1].x, known[index].y - known[index - 1].y) > 1) segments.push([known[index - 1], known[index]]);
    return { rects, segments };
  }

  // Show: the demo plays once, then the yellow box takes over
  async function playDemo(step, mine) {
    if (mine !== token || !run || !overlay || phase !== 'show') return;
    if (!demo) demo = createDemo(overlay.element, { point: pointOf, element: (target) => (isSceneTarget(target) ? null : uiElement(target)) });
    demoPlayed.add(step.index);
    const finished = await demo.play(step.demo);
    if (!finished || mine !== token || !run) return;
    phase = 'turn';
    overlay.update(viewOf(run.state()));
    yourTurn(step, mine);
  }

  // Your turn: a pulsing yellow ghost of the piece at its spot
  function yourTurn(step, mine) {
    if (step.mode !== 'do' || !step.ghost || run.state().doneHere) return;
    const instance = scene.spotInstance(step.ghost.spot);
    Promise.resolve(hooks.modules.prepare([instance])).then(() => {
      if (mine === token && run && phase === 'turn' && !run.state().doneHere) hooks.modules.setTutorGhost(instance);
    });
  }
  function tutorGhost(instance) {
    if (hooks.modules.setTutorGhost) hooks.modules.setTutorGhost(instance);
  }

  // Identify: the screen shape round a piece, a port or the plinth
  function identShape(outline) {
    if (outline.port) {
      const port = hooks.lines.portsOf(outline.port.module).find((entry) => entry.index === outline.port.index && entry.type === outline.port.type);
      const tip = port ? screenOf(new THREE.Vector3(...port.tip)) : null;
      return tip ? { shape: 'circle', circle: { ...tip, r: PORT_RING_PX }, rect: null } : null;
    }
    return locate(outline);
  }
  // True when the pointer is over the plinth's top
  function onPlinth(event) {
    const rect = viewRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, hooks.rig.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    return !!hit && Math.hypot(hit.x, hit.y) <= plinthEdgeMm();
  }

  // The player acts during the demo: it stops and their turn starts at once
  function takeOver() {
    if (phase !== 'show' || !run) return;
    if (demo) demo.stop();
    phase = 'turn';
    if (overlay) overlay.update(viewOf(run.state()));
    yourTurn(run.state().step, token);
  }
  // A game action the player did; it may finish the step, even mid demo
  function did(action) {
    if (!run) return false;
    const took = run.notify(action);
    if (took) takeOver();
    return took;
  }

  // The lock: game actions pass through the step's allow list
  function allow(action) {
    if (!run) return true;
    // In Identify a click names things and never acts
    if (chrome && chrome.identify.active() && !(action && ALWAYS_ALLOWED.includes(action.kind))) return false;
    const named = scene.named(action);
    if (run.allow(named)) {
      if (named && !ALWAYS_ALLOWED.includes(named.kind)) takeOver();
      return true;
    }
    if (action && action.quiet) return false;
    const step = run.state().step;
    overlay.refuse(step && step.hint ? step.hint : hooks.copy.notNow);
    return false;
  }

  // The step's focus for the click lock: its kind, cut-outs and panels
  function lockFocus() {
    const step = run.state().step;
    const focus = stepFocus(step);
    const rects = focus.kind !== 'ui' ? [] : focus.targets.map(locate).filter(Boolean).map((found) => ({ left: found.rect.left - CUT_PAD_PX, top: found.rect.top - CUT_PAD_PX, right: found.rect.right + CUT_PAD_PX, bottom: found.rect.bottom + CUT_PAD_PX }));
    return { kind: focus.kind, rects, panels: stepPanels(step) };
  }
  function zoneOf(element) {
    if (TUTORIAL_UI.some((selector) => element.closest(selector))) return { zone: 'tutorial' };
    if (element.closest('canvas')) return { zone: 'canvas' };
    const found = Object.entries(PANEL_SELECTORS).find(([, selector]) => element.closest(selector));
    return found ? { zone: 'panel', panel: found[0] } : { zone: 'other' };
  }
  // Where the last press began, so a drag never reads as a click
  let pressedAt = null;
  // Clicks outside the focus are held back; in Identify a click does nothing but on the tutorial's own controls
  function lockListener(event) {
    if (!run || !current || run.state().ended) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    // A long read-only step: a still click anywhere but a control moves on; drags stay camera moves
    if (run.state().clickToGo && !target.closest(CLICK_SKIP)) {
      if (event.type === 'pointerdown') pressedAt = [event.clientX, event.clientY];
      if (event.type === 'click' && pressedAt && Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) <= CLICK_SLOP_PX) {
        pressedAt = null;
        event.preventDefault();
        event.stopImmediatePropagation();
        run.next();
        return;
      }
      if (event.type === 'pointerdown' || event.type === 'click') return;
    }
    if (target.closest(READING) && !target.closest('button')) return;
    const spot = zoneOf(target);
    if (clickAllowed({ ...spot, point: { x: event.clientX, y: event.clientY } }, lockFocus())) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'click' || event.type === 'pointerdown') overlay.refuse(hooks.copy.notNow);
  }

  function identifyListener(event) {
    if (!run || !chrome || !chrome.identify.active() || !(event.target instanceof Element)) return;
    if (event.target.closest('.tut-chrome')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  return {
    // True while a tutorial runs
    running: () => !!run,
    state: () => (run ? run.state() : null),
    run: () => run,
    scene: () => scene,
    overlay: () => overlay,
    resolve,
    locate,
    sceneRoom,
    // Screen point where a scene target shows unhidden, or null
    seen: (target) => shownPoint(target),
    // Screen point a demo move uses
    demoPoint: (target) => pointOf(target),
    // Screen point of a world point in mm
    screenOf: (mm) => screenOf(new THREE.Vector3(...mm)),
    lockFocus: () => (run ? lockFocus() : null),
    // Replay: the chapter starts again and its demos play again
    replayChapter() {
      if (!run) return false;
      const state = run.state();
      for (const step of state.steps) if (step.chapter === state.chapter) demoPlayed.delete(step.index);
      return run.replayChapter();
    },
    // show while a demo plays, turn otherwise
    phase: () => phase,
    zoneOf,
    // Starts a tutorial; at: step to open on; onExit gets the reason
    start(tutorial, { at = 0, comfy = false, onExit = () => {}, onChapter = () => {}, onFinish = () => {} } = {}) {
      if (run) this.stop('restart');
      options = { onExit, onChapter, onFinish };
      current = tutorial;
      shownVisit = -1;
      demoPlayed = new Set();
      app.tutorial = { allow, did: (action) => did(scene.named(action)), check: (report) => this.check(report) };
      hooks.hideTitle();
      hooks.setMode('puzzle');
      if (!scene) scene = createTutorialScene(app, { ...hooks, notify: (action) => did(action), room: sceneRoom }, tutorial.data);
      overlay = createTutorialOverlay({ locate, safe, avoid, keepClear, noLeader, sceneFocus: hooks.sceneFocus, keepBoxes: TUTOR_FOCUS.boxes, action: (id) => this.stop(id) });
      document.body.classList.add('tutorial-on');
      for (const type of LOCKED_EVENTS) document.addEventListener(type, lockListener, true);
      for (const type of IDENTIFY_EVENTS) window.addEventListener(type, identifyListener, true);
      scene.reset();
      run = createTutorialRun({
        chapters: tutorial.chapters,
        scene,
        comfy,
        waitForShow: true,
        prelude: tutorial.prelude || [],
        hooks: {
          changed: render,
          refused: () => {},
          chapterDone: (chapter) => options.onChapter(chapter),
          finished: () => {
            if (options.finished) return;
            options.finished = true;
            options.onFinish();
          },
        },
      });
      chrome = createTutorialChrome(this, {
        copy: hooks.copy,
        title: tutorial.title || hooks.copy.title,
        busy: () => hooks.builder.holding() || hooks.lines.drawing() || hooks.placing() !== null,
        exit: (reason) => this.stop(reason),
        identify: {
          idAt: hooks.idAt,
          portAt: (event) => hooks.lines.portAt(event),
          lineAt: (event) => hooks.lines.lineAt(event),
          instanceOf: (id) => hooks.builder.snapshot().modules.find((instance) => instance.id === id) || null,
          isSite: (id) => tutorial.data.puzzle.site.some((instance) => instance.id === id),
          isAnchor: (id) => anchorIds(tutorial.data.puzzle.site).has(id),
          onPlinth,
          shapeOf: identShape,
        },
        onIdentify: (on) => overlay && overlay.hold(on),
        keepsRun: () => !!run && identStep(run.state().step),
        found: (found) => found && found.outline && found.outline.module !== undefined && did(scene.named({ kind: 'ident-hover', module: found.outline.module })),
      });
      run.start(at);
    },
    // Check pressed in the tutorial world: a result for the step, never a submission
    async check(report) {
      if (!run) return;
      const fresh = (await hooks.residents.scoreNow()) || report;
      if (!fresh) return;
      const par = fresh.puzzle && fresh.puzzle.par ? fresh.puzzle.par.points : 0;
      const points = fresh.score ? fresh.score.points : 0;
      const stable = !(fresh.problems || []).includes('unstable');
      const took = did({ kind: 'check', valid: !!fresh.valid, stable, beaten: !!fresh.valid && points > par, points });
      const step = run.state().step;
      if (!took && step && step.mode === 'do') overlay.refuse(step.hint || hooks.copy.notNow);
    },
    stop(reason = 'exit') {
      // A lesson that never got going still lets the game go
      if (!run) {
        app.tutorial = null;
        return;
      }
      token++;
      if (demo) demo.remove();
      demo = null;
      phase = 'turn';
      tutorGhost(null);
      run.stop();
      scene.leave();
      overlay.remove();
      if (chrome) chrome.remove();
      for (const type of LOCKED_EVENTS) document.removeEventListener(type, lockListener, true);
      for (const type of IDENTIFY_EVENTS) window.removeEventListener(type, identifyListener, true);
      document.body.classList.remove('tutorial-on');
      showPanels(null);
      run = null;
      overlay = null;
      chrome = null;
      current = null;
      app.tutorial = null;
      if (hooks.lines.cancel) hooks.lines.cancel();
      const done = options;
      options = null;
      if (reason === 'exit') showExitNote(hooks.copy.exitNote);
      if (done) done.onExit(reason);
    },
    world: TUTORIAL_WORLD,
  };
}
