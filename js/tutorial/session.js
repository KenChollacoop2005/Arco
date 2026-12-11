import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, STORY_MM } from '../config.js';
import { createTutorialRun } from './engine.js';
import { createTutorialScene, TUTORIAL_WORLD } from './scene.js';
import { createTutorialOverlay } from './overlay.js';
import { createTutorialChrome, showExitNote } from './chrome.js';
import { anchorIds } from '../core/puzzle.js';
import { PANEL_SELECTORS, stepPanels } from './focus.js';

const FREE_UI = ['canvas', '.tut-chrome', '.tut-overlay', '.tut-ident', 'dialog', '[role="dialog"]', '[role="alertdialog"]', '#residentsDrawer', '#buildPalette', '#buildDrawer > summary', '#buildRotate', '#buildReturn', '#inspectorBody details > summary', '.legend', '#scoreTab']; // screen parts the lock never blocks; game actions in them pass the gates
const LOCKED_EVENTS = ['pointerdown', 'click', 'dblclick', 'contextmenu']; // events the lock stops outside free parts
const SAFE_SIDE_PX = 8; // bubbles keep this far from the side columns

// Runs one tutorial in the game: scene, steps, bubbles and the input lock
// hooks: game parts (puzzleUi, builder, residents, rig, modules, canvas, lines, select, setMode) and copy
export function createTutorialSession(app, hooks) {
  let scene = null;
  let run = null;
  let overlay = null;
  let chrome = null;
  let current = null;
  let options = null;

  const viewRect = () => hooks.canvas.getBoundingClientRect();
  // Screen point of a world point in mm, or null behind the camera
  function screenOf(point) {
    const projected = point.clone().project(hooks.rig.camera);
    if (projected.z > 1) return null;
    const rect = viewRect();
    return { x: rect.left + ((projected.x + 1) / 2) * rect.width, y: rect.top + ((1 - projected.y) / 2) * rect.height };
  }
  // Screen rect around a world box
  function screenBox(box) {
    const points = [];
    for (let corner = 0; corner < 8; corner++) {
      const point = screenOf(new THREE.Vector3(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z));
      if (point) points.push(point);
    }
    if (points.length === 0) return null;
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    return { left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  }
  const elementRect = (element) => {
    if (!element || element.offsetParent === null) return null;
    const rect = element.getBoundingClientRect();
    return rect.width === 0 && rect.height === 0 ? null : { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  };

  // A step target on screen: piece, cell, port, resident card, tray card or UI element
  function resolve(target) {
    if (!target || !scene) return null;
    if (target.piece !== undefined) {
      const id = scene.idOf(target.piece);
      const box = id === null ? null : hooks.modules.boxOf(id);
      return box ? screenBox(box) : null;
    }
    if (target.cell) {
      const [x, y, z] = target.cell;
      return screenOf(new THREE.Vector3((x + 0.5) * CELL_MM, (y + 0.5) * CELL_MM, z * STORY_MM));
    }
    if (target.port) {
      const id = scene.idOf(target.port.piece);
      const port = hooks.lines.portsOf(id).find((entry) => (!target.port.type || entry.type === target.port.type) && (target.port.index === undefined || entry.index === target.port.index));
      return port ? screenOf(new THREE.Vector3(...port.tip)) : null;
    }
    if (target.resident) return elementRect(document.querySelector(`#residentCards > [data-id="${target.resident}"]`));
    if (target.tray) return elementRect(document.querySelector(`#buildPalette [data-key="${scene.trayKey(target.tray)}"]`));
    if (target.ui) return elementRect(document.querySelector(target.ui));
    return null;
  }

  // Panels a step uses stay; the rest of the game's panels fade out
  function showPanels(step) {
    const used = new Set(step ? stepPanels(step) : []);
    for (const [key, selector] of Object.entries(PANEL_SELECTORS)) {
      const element = document.querySelector(selector);
      if (element) element.classList.toggle('tut-used', used.has(key));
    }
  }
  const visibleRect = (element) => {
    if (!element || element.offsetParent === null || element.classList.contains('tut-gone')) return null;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
  };

  // Free screen between the panels in use, under the title block and over the bottom bar
  function safe() {
    const rect = viewRect();
    let left = rect.left;
    let right = rect.right;
    for (const [key, selector] of Object.entries(PANEL_SELECTORS)) {
      const element = document.querySelector(selector);
      const panel = element && element.classList.contains('tut-used') ? visibleRect(element) : null;
      if (!panel || key === 'score') continue;
      if (panel.left + panel.width / 2 < rect.left + rect.width / 2) left = Math.max(left, panel.right + SAFE_SIDE_PX);
      else right = Math.min(right, panel.left - SAFE_SIDE_PX);
    }
    const bar = document.querySelector('.tut-bar');
    const bottom = bar ? bar.getBoundingClientRect().top - SAFE_SIDE_PX : rect.bottom;
    const score = document.querySelector('#scoreTab.tut-used');
    const top = score && score.offsetParent ? score.getBoundingClientRect().bottom + SAFE_SIDE_PX : rect.top + SAFE_SIDE_PX;
    return { left, right, top, bottom };
  }

  // What the run's current step shows
  function render(state) {
    if (!overlay) return;
    const step = state.step;
    if (!step || state.ended) {
      overlay.hide();
      showPanels(null);
      return;
    }
    showPanels(step);
    if (step.final && options && !options.finished) {
      options.finished = true;
      options.onFinish();
    }
    const done = step.mode === 'do' && state.doneHere;
    const shown = done && step.doneBubble ? step.doneBubble : step.bubble;
    overlay.show({
      bubble: shown ? { text: shown.text, label: step.mode === 'do' ? (done ? hooks.copy.done : hooks.copy.yourTurn) : '', at: shown.at, actions: step.actions || null } : null,
      highlight: done ? [] : step.highlight || [],
      spotlight: !done && !!step.spotlight,
      accent: step.accent,
      done,
    });
    if (chrome) chrome.render(state);
  }

  // The lock: game actions pass through the step's allow list
  function allow(action) {
    if (!run) return true;
    const named = scene.named(action);
    if (run.allow(named)) return true;
    const step = run.state().step;
    overlay.refuse(step && step.hint ? step.hint : hooks.copy.notNow);
    return false;
  }

  // Clicks outside the free parts of the screen are held back
  function lockListener(event) {
    if (!run || !current) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (FREE_UI.some((selector) => target.closest(selector))) return;
    const step = run.state().step;
    if (step && (step.ui || []).some((selector) => target.closest(selector))) return;
    if (target.closest('#puzzleSubmit') && step && run.allow({ kind: 'check' })) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'click' || event.type === 'pointerdown') overlay.refuse(hooks.copy.notNow);
  }

  return {
    // True while a tutorial runs
    running: () => !!run,
    state: () => (run ? run.state() : null),
    run: () => run,
    scene: () => scene,
    resolve,
    // Starts a tutorial; at: step to open on; onExit gets the reason
    start(tutorial, { at = 0, comfy = false, onExit = () => {}, onChapter = () => {}, onFinish = () => {} } = {}) {
      if (run) this.stop('restart');
      options = { onExit, onChapter, onFinish };
      current = tutorial;
      app.tutorial = { allow, did: (action) => run && run.notify(scene.named(action)), check: (report) => this.check(report) };
      hooks.hideTitle();
      hooks.setMode('puzzle');
      if (!scene) scene = createTutorialScene(app, { ...hooks, notify: (action) => run && run.notify(action) }, tutorial.data);
      overlay = createTutorialOverlay({ resolve, safe, action: (id) => this.stop(id) });
      document.body.classList.add('tutorial-on');
      for (const type of LOCKED_EVENTS) document.addEventListener(type, lockListener, true);
      scene.reset();
      run = createTutorialRun({
        chapters: tutorial.chapters,
        scene,
        comfy,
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
        busy: () => hooks.builder.holding() || hooks.lines.drawing() || hooks.placing() !== null,
        exit: (reason) => this.stop(reason),
        identify: {
          idAt: hooks.idAt,
          portAt: (event) => hooks.lines.portAt(event),
          lineAt: (event) => hooks.lines.lineAt(event),
          instanceOf: (id) => hooks.builder.snapshot().modules.find((instance) => instance.id === id) || null,
          isSite: (id) => tutorial.data.puzzle.site.some((instance) => instance.id === id),
          isAnchor: (id) => anchorIds(tutorial.data.puzzle.site).has(id),
        },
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
      const took = run.notify({ kind: 'check', valid: !!fresh.valid, stable, beaten: !!fresh.valid && points > par, points });
      const step = run.state().step;
      if (!took && step && step.mode === 'do') overlay.refuse(step.hint || hooks.copy.notNow);
    },
    stop(reason = 'exit') {
      if (!run) return;
      run.stop();
      scene.leave();
      overlay.remove();
      if (chrome) chrome.remove();
      for (const type of LOCKED_EVENTS) document.removeEventListener(type, lockListener, true);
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
