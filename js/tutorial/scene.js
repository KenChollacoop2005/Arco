import * as THREE from '../../vendor/three/three.module.min.js';
import { PIECE_ID_BASE, CELL_MM, STORY_MM, CAMERA_ZOOM_MAX } from '../config.js';
import { variantKey, instanceCells } from '../core/grid.js';
import { anchorIds } from '../core/puzzle.js';
import { trayLeft } from '../core/puzzleplay.js';
import { residentRecord } from '../core/roster.js';
import { serviceBase, drawnRoute, emptyWiring, endKey, pairKey } from '../core/wiring.js';
import { routeLine } from './route.js';
import { cameraEaseMs, viewDirection, clampDirection, clampPose, CAMERA_TOP_DEG } from './pace.js';

export const TUTORIAL_WORLD = 'tutorial'; // the puzzle world a tutorial plays in
const GESTURE_PX = 6; // pointer travel that makes a camera gesture count
const CONTROL_STATES = { 0: 'rotate', 1: 'zoom', 2: 'pan' }; // orbit control states by gesture
const DRAWERS = ['buildDrawer', 'residentsDrawer']; // drawers a step opens, kept in snapshots
const FIT_PORT_MM = 6; // a framed port reaches this far round its tip
const FIT_HEADINGS = 24; // headings tried so every framed port faces the camera
const FIT_KEEP = 0.05; // pull toward the current heading between near ties
const CLOSE_ICON_MM = 3.7; // smallest line-end port glyph across, at its shown size
const CLOSE_ICON_PX = 30; // a close view never shows a port glyph smaller than this
const CLOSE_WAIT_MS = 6000; // a close view waits this long for its ports to arrive
const CLOSE_HEADINGS = 72; // headings a close view tries
const TURN_STEP_DEG = 1; // a close view's turn is taken in steps this small
const CLOSE_BOX_ROOM_PX = 500; // scene width kept free on the right for the text box
const CLOSE_CLEAR_MM = 0.5; // a port counts as blocked by anything this far out from its tip
const UP = new THREE.Vector3(0, 0, 1);

const copyOf = (value) => JSON.parse(JSON.stringify(value));

// The tutorial's world in the puzzle machinery, grown by step ops; reports what the player does
// data: {puzzle, names: {site, tray}, lines}; hooks: puzzleUi, builder, residents, rig, modules, canvas, select(id), check, notify(action), allowed(action)
export function createTutorialScene(app, hooks, data) {
  const { puzzle, names, lines } = data;
  const siteNames = new Map(Object.entries(names.site).map(([name, id]) => [id, name]));
  const trayNames = new Map(Object.entries(names.tray).map(([name, key]) => [key, name]));
  const variantOfKey = new Map(puzzle.tray.map((entry) => [entry.key, entry.variant]));
  let stage = { site: [], tray: {}, residents: [] };
  let work = null;
  let flushing = false;
  let quiet = 0;
  let afterReady = [];
  let seen = { modules: [], homes: {}, wires: new Set(), selected: null, stable: null };
  let ghostOn = false;
  // Screen ops still waiting for the build, so a snapshot holds their outcome
  let pendingCard;
  let pendingCamera = null;
  // A close view still waiting for its ports
  let closeWaiting = null;

  // Stand-in puzzle for the pieces, tray and residents on stage so far
  let shownPuzzle = null;
  let shownKey = '';
  function stagePuzzle() {
    const key = JSON.stringify(stage);
    if (shownPuzzle && key === shownKey) return shownPuzzle;
    const site = stage.site.map((name) => puzzle.site.find((instance) => instance.id === names.site[name]));
    const tray = Object.entries(stage.tray).filter(([, count]) => count > 0).map(([name, count]) => ({ key: names.tray[name], variant: variantOfKey.get(names.tray[name]), count }));
    const residents = stage.residents.map((id) => puzzle.residents.find((resident) => resident.id === id));
    shownPuzzle = { ...puzzle, site, tray, residents, wires: undefined };
    shownKey = key;
    return shownPuzzle;
  }

  const live = () => {
    const build = hooks.builder.snapshot();
    return { stage: copyOf(stage), modules: copyOf(build.modules), wiring: copyOf(hooks.builder.wiring()), records: copyOf(hooks.residents.list()) };
  };

  // Name of a module: a site name, a tray name by key, or its id
  function nameOf(id) {
    if (siteNames.has(id)) return siteNames.get(id);
    const instance = (work || live()).modules.find((entry) => entry.id === id);
    return instance && trayNames.has(variantKey(instance)) ? trayNames.get(variantKey(instance)) : id;
  }
  // Module id of a name in a list of modules
  function idOf(name, modules) {
    if (typeof name === 'number') return name;
    if (names.site[name] !== undefined) return names.site[name];
    const instance = modules.find((entry) => entry.id >= PIECE_ID_BASE && variantKey(entry) === names.tray[name]);
    return instance ? instance.id : null;
  }

  function buildState(modules, wiring, shown) {
    return { modules, wiring, undoStack: [], redoStack: [], cap: Infinity, stream: null, rules: { locked: new Set(anchorIds(shown.site)), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true } };
  }

  // Puts a state on show through the puzzle machinery; only: ids that build in
  function show(state, only = null) {
    stage = copyOf(state.stage);
    const shown = stagePuzzle();
    quiet++;
    hooks.puzzleUi.openWorld(TUTORIAL_WORLD, {
      puzzle: shown,
      tray: (modules) => trayLeft(shown, modules).map((entry) => ({ ...entry, thumb: hooks.puzzleUi.thumbOf(entry.variant) })),
      build: buildState(copyOf(state.modules), copyOf(state.wiring), shown),
      records: copyOf(state.records),
      check: hooks.checkLabel,
      only: only && only.size > 0 ? only : null,
    });
    quiet--;
    remember();
  }

  // What the player has now, so the next change can be told apart from it
  function remember() {
    const build = hooks.builder.snapshot();
    seen = {
      modules: copyOf(build.modules),
      homes: Object.fromEntries(hooks.residents.list().map((record) => [record.id, record.home])),
      wires: new Set(hooks.builder.wiring().connections.map((connection) => pairKey(connection.a, connection.b) + connection.type)),
      selected: hooks.residents.selected(),
      stable: seen.stable,
    };
  }

  // Ops batch into one show at the end of the step's ops
  let added = new Set();
  function begin() {
    if (!work) {
      work = live();
      added = new Set();
    }
    if (!flushing) {
      flushing = true;
      queueMicrotask(flush);
    }
  }
  function flush() {
    flushing = false;
    if (!work) return;
    const state = work;
    const only = added;
    work = null;
    show(state, only);
  }

  // A named line, from the stored drawing or routed again on this structure
  function lineOf(name, modules, wiring) {
    const stored = lines[name];
    const map = (end) => ({ module: end.module >= PIECE_ID_BASE ? idOf('topHome', modules) : end.module, index: end.index });
    const connection = { ...stored, a: map(stored.a), b: map(stored.b) };
    const base = serviceBase(modules);
    if (drawnRoute(base, connection, wiring).ok) return connection;
    const typeOf = (end) => (base.mounts.find((port) => port.module === end.module && port.index === end.index) || {}).type;
    return routeLine(base, wiring, { module: connection.a.module, type: typeOf(stored.a) || (stored.type === 'water' ? 'water-out' : 'power') }, { module: connection.b.module, type: typeOf(stored.b) || (stored.type === 'water' ? 'water-in' : 'power') }, stored.type);
  }

  // World box in mm a piece would fill at a spot
  function spotBoxOf(spot) {
    const instance = instanceOf(spot.piece, spot.cell, spot.rot || 0, -1);
    const cells = instanceCells(instance);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    return { min: [Math.min(...xs) * CELL_MM, Math.min(...ys) * CELL_MM, instance.z * STORY_MM], max: [(Math.max(...xs) + 1) * CELL_MM, (Math.max(...ys) + 1) * CELL_MM, (instance.z + instance.h) * STORY_MM] };
  }

  // Box and heading that frame a step's pieces, ports and spots
  function fitView(op) {
    const box = new THREE.Box3();
    const outs = [];
    const modules = (work || live()).modules;
    for (const target of op.fit) {
      if (target.piece) {
        const found = hooks.modules.boxOf(idOf(target.piece, modules));
        if (found) box.union(found);
      } else if (target.port) {
        const id = idOf(target.port.piece, modules);
        const port = id === null ? null : hooks.lines.portsOf(id).find((entry) => entry.index === target.port.index);
        if (!port) continue;
        const tip = new THREE.Vector3(...port.tip);
        box.union(new THREE.Box3(tip.clone().subScalar(op.pad ?? FIT_PORT_MM), tip.clone().addScalar(op.pad ?? FIT_PORT_MM)));
        const body = hooks.modules.boxOf(id);
        if (body) {
          const out = tip.clone().sub(body.getCenter(new THREE.Vector3()));
          if (Math.hypot(out.x, out.y) > 1e-6) outs.push(new THREE.Vector2(out.x, out.y).normalize());
        }
      } else if (target.spot) {
        const spot = spotBoxOf(target.spot);
        box.union(new THREE.Box3(new THREE.Vector3(...spot.min), new THREE.Vector3(...spot.max)));
      }
    }
    if (box.isEmpty()) return null;
    const now = clampDirection(hooks.rig.pose().direction);
    let direction = now;
    if (op.azimuth !== undefined) direction = viewDirection(op.azimuth, Math.min(op.elevation ?? CAMERA_TOP_DEG, CAMERA_TOP_DEG));
    else if (outs.length > 0) {
      const flat = new THREE.Vector2(now[0], now[1]).normalize();
      let best = -Infinity;
      for (let turn = 0; turn < FIT_HEADINGS; turn++) {
        const angle = (turn / FIT_HEADINGS) * Math.PI * 2;
        const heading = new THREE.Vector2(Math.cos(angle), Math.sin(angle));
        const score = Math.min(...outs.map((out) => out.dot(heading))) + FIT_KEEP * heading.dot(flat);
        if (score > best) {
          best = score;
          direction = clampDirection([heading.x, heading.y, Math.tan((CAMERA_TOP_DEG * Math.PI) / 180)]);
        }
      }
    }
    return { box, direction };
  }

  // Close view on a step's ports: their span takes op.close of the scene's shorter side, left of the box's room
  function closeView(op) {
    const camera = hooks.rig.camera;
    if (!camera.isOrthographicCamera || !hooks.room) return null;
    const modules = (work || live()).modules;
    const ends = [];
    for (const target of op.fit) {
      if (!target.port) continue;
      const id = idOf(target.port.piece, modules);
      const port = id === null ? null : hooks.lines.portsOf(id).find((entry) => entry.index === target.port.index);
      const body = port && hooks.modules.boxOf(id);
      if (!body) continue;
      const tip = new THREE.Vector3(...port.tip);
      const out = tip.clone().sub(body.getCenter(new THREE.Vector3())).setZ(0);
      ends.push({ id, tip, out: out.lengthSq() > 1e-9 ? out.normalize() : out });
    }
    if (ends.length === 0) return null;
    const tips = ends.map((end) => end.tip);
    // Heading where every port faces the camera and nothing stands in front of one; turn: degrees to the left
    const ray = new THREE.Raycaster();
    const blocked = (direction) => ends.some((end) => {
      ray.set(end.tip.clone().addScaledVector(direction, CLOSE_CLEAR_MM), direction);
      return hooks.modules.pickPoints(ray).some((hit) => hit.id !== end.id);
    });
    const now = new THREE.Vector3(...clampDirection(hooks.rig.pose().direction)).setZ(0).normalize();
    const lift = Math.tan((CAMERA_TOP_DEG * Math.PI) / 180);
    let direction = null;
    let best = -Infinity;
    for (let turn = 0; turn < CLOSE_HEADINGS; turn++) {
      const angle = (turn / CLOSE_HEADINGS) * Math.PI * 2;
      const heading = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
      const trial = new THREE.Vector3(...clampDirection([heading.x, heading.y, lift]));
      if (blocked(trial)) continue;
      const score = Math.min(...ends.map((end) => end.out.dot(heading))) + FIT_KEEP * heading.dot(now);
      if (score > best) {
        best = score;
        direction = trial;
      }
    }
    if (!direction) return null;
    // Turn left as far as op.turn allows with every port still clear
    for (let turn = TURN_STEP_DEG; turn <= (op.turn || 0); turn += TURN_STEP_DEG) {
      const turned = direction.clone().applyAxisAngle(UP, (-TURN_STEP_DEG * Math.PI) / 180);
      if (blocked(turned)) break;
      direction = turned;
    }
    const look = direction.clone().negate();
    const right = new THREE.Vector3().crossVectors(look, UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, look);
    const across = tips.map((tip) => tip.dot(right));
    const rise = tips.map((tip) => tip.dot(up));
    const extent = Math.max(Math.max(...across) - Math.min(...across), Math.max(...rise) - Math.min(...rise)) + CLOSE_ICON_MM;
    const room = hooks.room();
    const view = hooks.canvas.getBoundingClientRect();
    const shorter = Math.min(room.right - room.left, room.bottom - room.top);
    const pxPerMm = view.height / (camera.top - camera.bottom);
    const zoom = Math.min(CAMERA_ZOOM_MAX, Math.max((op.close * shorter) / (extent * pxPerMm), CLOSE_ICON_PX / (CLOSE_ICON_MM * pxPerMm)));
    const scale = pxPerMm * zoom;
    const middle = tips.reduce((sum, tip) => sum.add(tip), new THREE.Vector3()).divideScalar(tips.length);
    middle.addScaledVector(right, (Math.max(...across) + Math.min(...across)) / 2 - middle.dot(right)).addScaledVector(up, (Math.max(...rise) + Math.min(...rise)) / 2 - middle.dot(up));
    const usable = Math.max(room.right - room.left - CLOSE_BOX_ROOM_PX, extent * scale);
    const dx = room.left + usable / 2 - (view.left + view.width / 2);
    const dy = (room.top + room.bottom) / 2 - (view.top + view.height / 2);
    const target = middle.clone().addScaledVector(right, -dx / scale).addScaledVector(up, dy / scale);
    if (Math.abs(look.z) > 1e-3) target.addScaledVector(look, (middle.z - target.z) / look.z);
    return { direction: direction.toArray(), zoom, target: target.toArray() };
  }

  // A piece by name, site or tray, standing at a cell
  const instanceOf = (name, cell, rot, id) => {
    const variant = names.site[name] !== undefined ? puzzle.site.find((entry) => entry.id === names.site[name]) : variantOfKey.get(names.tray[name]);
    return { ...variant, x: cell[0], y: cell[1], z: cell[2], rot, id };
  };

  // One step op; camera, ghosts and selection act on the screen, the rest on the world
  function apply(op, { instant = false } = {}) {
    switch (op.op) {
      case 'site': {
        begin();
        for (const name of op.add || []) {
          if (!work.stage.site.includes(name)) work.stage.site.push(name);
          const instance = puzzle.site.find((entry) => entry.id === names.site[name]);
          if (!work.modules.some((entry) => entry.id === instance.id)) {
            work.modules.push(copyOf(instance));
            if (!instant) added.add(instance.id);
          }
        }
        for (const name of op.remove || []) {
          work.stage.site = work.stage.site.filter((entry) => entry !== name);
          work.modules = work.modules.filter((entry) => entry.id !== names.site[name]);
        }
        break;
      }
      case 'tray':
        begin();
        Object.assign(work.stage.tray, op.set);
        break;
      case 'residents':
        begin();
        for (const id of op.add || []) {
          if (work.stage.residents.includes(id)) continue;
          work.stage.residents.push(id);
          const resident = puzzle.residents.find((entry) => entry.id === id);
          work.records.push(residentRecord(resident, null));
        }
        break;
      case 'place': {
        begin();
        const id = Math.max(PIECE_ID_BASE - 1, ...work.modules.map((entry) => entry.id)) + 1;
        work.modules.push(instanceOf(op.piece, op.cell, op.rot || 0, id));
        if (!instant) added.add(id);
        break;
      }
      case 'move':
      case 'rotate': {
        begin();
        const id = idOf(op.piece, work.modules);
        work.modules = work.modules.map((entry) => (entry.id === id ? { ...entry, ...(op.cell ? { x: op.cell[0], y: op.cell[1], z: op.cell[2] } : {}), rot: op.rot ?? entry.rot, ...(siteNames.has(id) ? { siteMoved: 1 } : {}) } : entry));
        work.wiring = { connections: work.wiring.connections.filter((connection) => connection.a.module !== id && connection.b.module !== id), cuts: [] };
        if (!instant) added.add(id);
        break;
      }
      case 'return': {
        begin();
        const id = idOf(op.piece, work.modules);
        work.modules = work.modules.filter((entry) => entry.id !== id);
        work.wiring = { connections: work.wiring.connections.filter((connection) => connection.a.module !== id && connection.b.module !== id), cuts: [] };
        work.records = work.records.map((record) => (record.home === id ? { ...record, home: null } : record));
        break;
      }
      case 'house': {
        begin();
        const home = op.home === null ? null : idOf(op.home, work.modules);
        work.records = work.records.map((record) => (record.id === op.resident ? { ...record, home } : record));
        break;
      }
      case 'line': {
        begin();
        const connection = lineOf(op.name, work.modules, work.wiring);
        if (connection && !work.wiring.connections.some((entry) => pairKey(entry.a, entry.b) === pairKey(connection.a, connection.b) && entry.type === connection.type)) work.wiring = { connections: [...work.wiring.connections, connection], cuts: [] };
        break;
      }
      case 'unline': {
        begin();
        work.wiring = { connections: work.wiring.connections.filter((connection) => connection.type !== lines[op.name].type || ![connection.a.module, connection.b.module].every((id) => [lines[op.name].a.module, lines[op.name].b.module].map((end) => (end >= PIECE_ID_BASE ? idOf('topHome', work.modules) : end)).includes(id))), cuts: [] };
        break;
      }
      case 'camera':
        pendingCamera = op;
        closeWaiting = null;
        whenReady(() => {
          if (pendingCamera === op) pendingCamera = null;
          const from = hooks.rig.pose().direction;
          if (op.home) hooks.rig.home(instant, cameraEaseMs(from, viewDirection()) / 1000);
          else if (op.frame) {
            const box = hooks.modules.boxOf(idOf(op.frame, (work || live()).modules));
            const to = clampDirection(from);
            if (box) hooks.rig.frame(box, cameraEaseMs(from, to) / 1000, to);
          } else if (op.fit && op.close) {
            // Ports come with the flows, a little after the build is ready
            closeWaiting = op;
            const giveUp = performance.now() + CLOSE_WAIT_MS;
            const tryClose = () => {
              if (closeWaiting !== op) return;
              if (pendingCamera && pendingCamera !== op) {
                closeWaiting = null;
                return;
              }
              const close = closeView(op);
              if (!close && performance.now() < giveUp) return requestAnimationFrame(tryClose);
              closeWaiting = null;
              if (close) hooks.rig.glideTo(clampPose(close), instant, cameraEaseMs(hooks.rig.pose().direction, close.direction) / 1000);
            };
            tryClose();
          } else if (op.fit) {
            const fit = fitView(op);
            if (fit) hooks.rig.frame(fit.box, instant ? 0.001 : cameraEaseMs(from, fit.direction) / 1000, fit.direction);
          } else {
            const pose = clampPose(op.pose);
            hooks.rig.glideTo(pose, instant, cameraEaseMs(from, pose.direction || viewDirection(pose.azimuth, pose.elevation)) / 1000);
          }
        });
        break;
      case 'ghost':
        whenReady(() => {
          const modules = live().modules;
          hooks.modules.setGhost({ ...instanceOf(op.piece, op.cell, op.rot || 0, -1) }, !!op.bad);
          ghostOn = modules.length >= 0;
        });
        break;
      case 'select':
        whenReady(() => hooks.select(op.piece === null ? null : idOf(op.piece, live().modules)));
        break;
      case 'card':
        pendingCard = op.resident;
        whenReady(() => {
          pendingCard = undefined;
          hooks.residents.select(op.resident);
        });
        break;
      case 'drawer': {
        const drawer = document.getElementById(op.id);
        if (drawer && drawer.open !== op.open) {
          quiet++;
          drawer.open = op.open;
          quiet--;
        }
        break;
      }
      default:
        break;
    }
  }

  // Screen ops wait until the world on show has built
  let building = false;
  function whenReady(callback) {
    if (work || building) afterReady.push(callback);
    else callback();
  }
  app.structureListeners.push((result, phase) => {
    if (app.world !== TUTORIAL_WORLD || !app.tutorial) return;
    if (phase === 'start') building = true;
    if (phase === 'ready') {
      building = false;
      const queued = afterReady;
      afterReady = [];
      for (const callback of queued) callback();
    }
  });

  // What the player changed in the build: placed, moved, turned or returned pieces
  app.structureListeners.push((result, phase) => {
    if (phase !== 'start' || app.world !== TUTORIAL_WORLD || !app.tutorial) return;
    if (quiet > 0) return;
    const before = new Map(seen.modules.map((instance) => [instance.id, instance]));
    const after = new Map(result.modules.map((instance) => [instance.id, instance]));
    const actions = [];
    for (const [id, instance] of after) {
      const old = before.get(id);
      const cell = [instance.x, instance.y, instance.z];
      if (!old) actions.push({ kind: 'place', piece: nameOf(id), key: variantKey(instance), cell, rot: instance.rot & 3 });
      else if (old.x !== instance.x || old.y !== instance.y || old.z !== instance.z) actions.push({ kind: 'move', piece: nameOf(id), cell, rot: instance.rot & 3 });
      else if ((old.rot & 3) !== (instance.rot & 3)) actions.push({ kind: 'rotate', piece: nameOf(id), rot: instance.rot & 3 });
    }
    for (const [id, instance] of before) if (!after.has(id)) actions.push({ kind: 'return', piece: siteNames.get(id) || (trayNames.get(variantKey(instance)) ?? id) });
    seen.modules = copyOf(result.modules);
    for (const action of actions) hooks.notify(action);
  });

  // Housing, the open card and the report
  hooks.residents.onChange(() => {
    if (app.world !== TUTORIAL_WORLD || !app.tutorial || quiet > 0) return;
    const actions = [];
    for (const record of hooks.residents.list()) {
      if (seen.homes[record.id] !== record.home) actions.push({ kind: record.home === null ? 'unhouse' : 'house', resident: record.id, home: record.home === null ? null : nameOf(record.home) });
      seen.homes[record.id] = record.home;
    }
    const selected = hooks.residents.selected();
    if (selected !== seen.selected && selected !== null) actions.push({ kind: 'card', resident: selected });
    seen.selected = selected;
    const report = hooks.residents.report();
    if (report && report.puzzle === app.puzzle) {
      const stable = !(report.problems || []).includes('unstable');
      actions.push({ kind: 'report', stable, valid: !!report.valid, points: report.score ? report.score.points : 0 });
    }
    for (const action of actions) hooks.notify(action);
  });

  // New lines once the wiring is analysed
  app.analysisListeners.push(() => {
    if (app.world !== TUTORIAL_WORLD || !app.tutorial || quiet > 0) return;
    const now = hooks.builder.wiring().connections;
    const keys = new Set(now.map((connection) => pairKey(connection.a, connection.b) + connection.type));
    const fresh = now.filter((connection) => !seen.wires.has(pairKey(connection.a, connection.b) + connection.type));
    const gone = [...seen.wires].filter((key) => !keys.has(key));
    seen.wires = keys;
    for (const connection of fresh) hooks.notify({ kind: 'line', type: connection.type, ends: [nameOf(connection.a.module), nameOf(connection.b.module)] });
    if (gone.length > 0) hooks.notify({ kind: 'unline' });
  });

  // Camera gestures: the control state at the start, real pointer travel or a wheel turn
  let gesture = null;
  hooks.rig.controls.addEventListener('start', () => {
    gesture = { kind: CONTROL_STATES[hooks.rig.controls.state] || 'zoom', wheel: hooks.rig.controls.state === -1, travel: 0 };
  });
  hooks.canvas.addEventListener('pointermove', (event) => {
    if (gesture && event.buttons) gesture.travel += Math.hypot(event.movementX || 0, event.movementY || 0);
  });
  hooks.rig.controls.addEventListener('end', () => {
    const ended = gesture;
    gesture = null;
    if (!ended || !app.tutorial || app.world !== TUTORIAL_WORLD) return;
    if (ended.wheel || ended.travel >= GESTURE_PX) hooks.notify({ kind: 'camera', gesture: ended.kind });
  });
  // Drawers opened or closed
  document.addEventListener('toggle', (event) => {
    if (!app.tutorial || quiet > 0 || !(event.target instanceof HTMLDetailsElement) || !event.target.id) return;
    hooks.notify({ kind: 'drawer', id: event.target.id, open: event.target.open });
  }, true);

  // Game actions carry ids; tutorial patterns name pieces
  function named(action) {
    const out = { ...action };
    if (action.key && trayNames.has(action.key)) out.piece = trayNames.get(action.key);
    if (action.id !== undefined) out.piece = nameOf(action.id);
    if (action.ids) out.pieces = action.ids.map(nameOf);
    if (action.ids && action.ids.length === 1) out.piece = nameOf(action.ids[0]);
    if (action.ends) out.ends = action.ends.map(nameOf);
    if (action.module !== undefined) out.piece = nameOf(action.module);
    if (action.home !== undefined && action.home !== null) out.home = nameOf(action.home);
    return out;
  }

  return {
    named,
    nameOf,
    trayKey: (name) => names.tray[name],
    idOf: (name) => idOf(name, (work || live()).modules),
    stage: () => copyOf(stage),
    // Fresh empty world on show
    reset() {
      stage = { site: [], tray: {}, residents: [] };
      shownPuzzle = null;
      show({ stage, modules: [], wiring: emptyWiring(), records: [] });
    },
    apply,
    snapshot() {
      const state = work ? copyOf(work) : live();
      const drawers = Object.fromEntries(DRAWERS.map((id) => [id, !!(document.getElementById(id) || {}).open]));
      return { ...state, pose: hooks.rig.pose(), camera: pendingCamera, selected: pendingCard !== undefined ? pendingCard : hooks.residents.selected(), drawers };
    },
    restore(snap) {
      work = null;
      afterReady = [];
      pendingCard = undefined;
      pendingCamera = null;
      closeWaiting = null;
      show(snap);
      for (const [id, open] of Object.entries(snap.drawers || {})) apply({ op: 'drawer', id, open });
      if (snap.camera) apply(snap.camera, { instant: true });
      else hooks.rig.glideTo(clampPose(snap.pose), true);
      hooks.residents.select(snap.selected);
      remember();
    },
    // A tray piece standing at a spot, for ghosts and framing
    spotInstance: (spot) => instanceOf(spot.piece, spot.cell, spot.rot || 0, -1),
    // World box in mm a piece would fill at a spot
    spotBox: spotBoxOf,
    // True while the world on show is still being built or has screen ops waiting
    busy: () => !!work || building || afterReady.length > 0 || !!closeWaiting,
    // A close view queued behind the build or waiting for its ports; it gives up by itself
    viewPending: () => !!closeWaiting || !!(pendingCamera && pendingCamera.close),
    // Transient marks of a step go when it ends
    leave() {
      if (ghostOn) hooks.modules.setGhost(null, false);
      ghostOn = false;
    },
    // Lines in the world now, by end names
    linesNow: () => hooks.builder.wiring().connections.map((connection) => ({ type: connection.type, ends: [nameOf(connection.a.module), nameOf(connection.b.module)] })),
    endKey,
  };
}
