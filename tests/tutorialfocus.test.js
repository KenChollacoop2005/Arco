import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { createTutorialRun, flattenChapters } from '../js/tutorial/engine.js';
import { READ_MAX_MS } from '../js/tutorial/pace.js';
import { stepFocus, clickAllowed, stepPanels, panelStates, PANEL_SELECTORS } from '../js/tutorial/focus.js';
import { stepPositions, nearestStep, stepEnd } from '../js/tutorial/timeline.js';
import { BASICS_TUTORIAL, BASICS_LESSONS, lessonTutorial } from '../js/tutorial/basics.js';
import { TUTOR_COPY } from '../js/ui/tutorialcopy.js';

installFakeDom();
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
const { createTutorialChrome } = await import('../js/tutorial/chrome.js');

// A scene that keeps the ops it was given, so a rewind can be compared
function fakeScene() {
  let ops = [];
  return {
    snapshot: () => ({ ops: ops.slice() }),
    restore: (snap) => {
      ops = snap.ops.slice();
    },
    apply: (op) => {
      ops.push(JSON.stringify(op));
    },
    state: () => ops.slice(),
    leave: () => {},
  };
}
function fakeClock() {
  let now = 0;
  let timers = [];
  let next = 1;
  return {
    now: () => now,
    setTimeout(callback, ms) {
      timers.push({ id: next, at: now + ms, callback });
      return next++;
    },
    clearTimeout(id) {
      timers = timers.filter((timer) => timer.id !== id);
    },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        timers.sort((first, second) => first.at - second.at);
        const due = timers[0];
        if (!due || due.at > end) break;
        timers.shift();
        now = due.at;
        due.callback();
      }
      now = end;
    },
  };
}
const STEPS = flattenChapters(BASICS_TUTORIAL.chapters);
const basicsRun = (options = {}) => createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: fakeScene(), clock: fakeClock(), ...options });
const firstDo = (kind) => STEPS.findIndex((step) => step.mode === 'do' && step.wait.action.kind === kind);

test('focus: in a focused step only the target can be clicked', () => {
  const inside = { x: 50, y: 50 };
  const outside = { x: 500, y: 500 };
  const ui = { kind: 'ui', rects: [{ left: 10, top: 10, right: 100, bottom: 100 }], panels: ['build'] };
  assert.equal(clickAllowed({ zone: 'panel', panel: 'build', point: inside }, ui), true, 'inside the cut-out');
  assert.equal(clickAllowed({ zone: 'panel', panel: 'build', point: outside }, ui), false, 'same panel, outside the cut-out');
  assert.equal(clickAllowed({ zone: 'canvas', point: inside }, ui), true, 'canvas under the cut-out');
  assert.equal(clickAllowed({ zone: 'canvas', point: outside }, ui), false, 'canvas outside the cut-out');
  assert.equal(clickAllowed({ zone: 'other', point: outside }, ui), false);
  assert.equal(clickAllowed({ zone: 'tutorial', point: outside }, ui), true, 'the tutorial controls always work');
  const scene = { kind: '3d', rects: [], panels: ['build'] };
  assert.equal(clickAllowed({ zone: 'canvas', point: outside }, scene), true, 'a 3D step acts in the scene');
  assert.equal(clickAllowed({ zone: 'panel', panel: 'build', point: outside }, scene), true, 'a panel the step uses');
  assert.equal(clickAllowed({ zone: 'panel', panel: 'residents', point: outside }, scene), false, 'a panel the step does not use');
  assert.equal(clickAllowed({ zone: 'other', point: outside }, scene), false);
  // Every step of the basics has a focus or a centred box, and only names panels that exist
  for (const step of STEPS) {
    const focus = stepFocus(step);
    if (step.focus) assert.ok(focus.targets.length > 0 && focus.kind !== 'none', `${step.chapterId} ${step.inChapter}`);
    for (const panel of stepPanels(step)) assert.ok(PANEL_SELECTORS[panel], panel);
  }
  // Every hands-on step shows first and names a target or an action to watch
  for (const step of STEPS.filter((entry) => entry.mode === 'do')) assert.ok(step.demo && step.demo.length, `${step.chapterId} ${step.inChapter} has a demo`);
});

test('wrong attempts do not advance a hands-on step', () => {
  const place = firstDo('place');
  const refused = [];
  const run = createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: fakeScene(), clock: fakeClock(), hooks: { refused: (step, action) => refused.push(action) } });
  run.start(place);
  const want = STEPS[place].wait.action;
  assert.equal(run.notify({ kind: 'place', piece: want.piece, cell: [9, 9, 0] }), false, 'wrong spot');
  assert.equal(run.notify({ kind: 'place', piece: 'market', cell: want.cell }), false, 'wrong piece');
  assert.equal(run.notify({ kind: 'house', resident: 'r1', home: 'home' }), false, 'wrong kind');
  assert.equal(run.allow({ kind: 'line-start', piece: 'catcher' }), false, 'an action the step does not allow');
  assert.equal(refused.length, 1);
  const state = run.state();
  assert.equal(state.index, place);
  assert.equal(state.doneHere, false);
  assert.equal(run.next(), false);
  assert.equal(run.state().index, place);
  assert.equal(run.notify({ ...want }), true, 'the right one');
  assert.equal(run.state().doneHere, true);
});

test('Next stays disabled until a Your turn step is done', () => {
  for (const index of STEPS.map((step, at) => (step.mode === 'do' ? at : -1)).filter((at) => at >= 0)) {
    const run = basicsRun();
    run.start(index);
    assert.equal(run.state().canNext, false, `${index} before`);
    assert.equal(run.next(), false);
    assert.equal(run.state().index, index);
    assert.equal(run.notify(STEPS[index].wait.action), true, `${index} takes its own action`);
    assert.equal(run.state().canNext, true, `${index} after`);
  }
});

// Run T5: the track ended with an empty stretch after the last box
test('each lesson\'s last box sits at the very end of its track, with nothing after it', () => {
  for (let index = 0; index < BASICS_LESSONS.length; index++) {
    const chapters = lessonTutorial(index).chapters;
    const positions = stepPositions(chapters);
    const last = positions.length - 1;
    assert.equal(chapters.at(-1).steps.at(-1).final, true);
    assert.equal(positions[last], 1, `lesson ${index + 1}`);
    assert.equal(stepEnd(positions, last), 1);
    for (let step = 1; step < positions.length; step++) assert.ok(positions[step] > positions[step - 1], `lesson ${index + 1} step ${step}`);
  }
});

test('seeking snaps to a reached step and rewinds the scene to exactly that step', () => {
  const positions = stepPositions(BASICS_TUTORIAL.chapters);
  assert.equal(positions.length, STEPS.length);
  assert.equal(positions[0], 0);
  for (let index = 1; index < positions.length; index++) assert.ok(positions[index] > positions[index - 1]);
  assert.equal(stepEnd(positions, positions.length - 1), 1);
  // Snapping: the nearest start, never past the last step reached
  assert.equal(nearestStep(positions, positions[12] + 0.001, 40), 12);
  assert.equal(nearestStep(positions, 0.99, 20), 20);
  const scene = fakeScene();
  const clock = fakeClock();
  const run = createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene, clock });
  run.start(0);
  const seen = new Map();
  for (let guard = 0; guard < 2000 && run.state().index < 30; guard++) {
    const { index, step, doneHere } = run.state();
    if (!seen.has(index)) seen.set(index, scene.state());
    if (step.mode === 'do' && !doneHere) run.notify(step.wait.action);
    // A long read-only step waits for the player's click
    if (run.state().clickToGo) run.next();
    clock.tick(100);
  }
  const reached = run.state().reached;
  for (const target of [3, 12, 18, 26]) {
    const snapped = nearestStep(positions, positions[target], reached);
    assert.equal(snapped, target);
    run.jump(snapped);
    assert.equal(run.state().index, target);
    assert.deepEqual(scene.state(), seen.get(target), `scene at step ${target}`);
  }
  // A joined step lands on the one it needs
  const joined = STEPS.findIndex((step) => step.joined);
  assert.ok(joined > 0);
  const later = basicsRun();
  later.start(joined + 2);
  later.jump(joined);
  assert.equal(later.state().index, joined - 1);
});

test('a timed step counts only once its box is shown', () => {
  const clock = fakeClock();
  const run = createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: fakeScene(), clock, waitForShow: true });
  run.start(0);
  clock.tick(READ_MAX_MS * 4);
  assert.equal(run.state().index, 0, 'not shown yet, so it waits');
  assert.equal(run.shown(run.state().visit + 1), false, 'a stale show is ignored');
  assert.equal(run.shown(run.state().visit), true);
  clock.tick(READ_MAX_MS * 4);
  assert.equal(run.state().index, 1);
});

test('Identify pauses the run and resumes it, by button or key', () => {
  const run = createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: fakeScene(), clock: fakeClock() });
  run.start(1);
  const held = [];
  const session = { run: () => run };
  const chrome = createTutorialChrome(session, {
    copy: TUTOR_COPY,
    busy: () => false,
    exit: () => {},
    onIdentify: (on) => held.push(on),
    identify: { idAt: () => null, portAt: () => null, lineAt: () => null, instanceOf: () => null, isSite: () => false, isAnchor: () => false },
  });
  chrome.render(run.state());
  assert.equal(run.state().playing, true);
  chrome.identify.set(true);
  assert.equal(run.state().playing, false, 'on: paused');
  chrome.identify.set(false);
  assert.equal(run.state().playing, true, 'off: playing again');
  // Q from the keyboard does the same; a run paused before stays paused
  const key = (name) => window.listeners.keydown.forEach((handler) => handler({ key: name, target: document.body, preventDefault() {}, stopImmediatePropagation() {} }));
  key('q');
  assert.equal(run.state().playing, false);
  key('q');
  assert.equal(run.state().playing, true);
  run.pause();
  key('q');
  key('q');
  assert.equal(run.state().playing, false, 'paused before, paused after');
  assert.deepEqual(held, [true, false, true, false, true, false], 'the tutorial box steps aside while Identify is on');
  chrome.remove();
});

test('pace: demo moves take 600 to 800 ms, camera eases take 600 to 900 ms, a new box is in within 250 ms', async () => {
  const { demoMoveMs, DEMO_FADE_IN_MS, cameraEaseMs, viewDirection, orderShare, STEP_GAP_MS } = await import('../js/tutorial/pace.js');
  const { DIM_MS, OUTLINE_MS, LEADER_MS, BOX_MS } = await import('../js/tutorial/overlay.js');
  assert.equal(demoMoveMs(0), 600);
  assert.equal(demoMoveMs(5000), 800);
  for (const px of [40, 300, 700]) assert.ok(demoMoveMs(px) >= 600 && demoMoveMs(px) <= 800, String(px));
  assert.equal(DEMO_FADE_IN_MS, 150);
  assert.equal(cameraEaseMs(viewDirection(0, 28), viewDirection(0, 28)), 600);
  assert.equal(cameraEaseMs(viewDirection(0, 28), viewDirection(180, 28)), 900);
  const half = cameraEaseMs(viewDirection(0, 28), viewDirection(50, 28));
  assert.ok(half > 600 && half < 900, String(half));
  assert.equal(DIM_MS + OUTLINE_MS + LEADER_MS + BOX_MS, STEP_GAP_MS);
  assert.equal(STEP_GAP_MS, 250);
  assert.equal(orderShare(0), 1);
  assert.equal(orderShare(125), 0.5);
  assert.equal(orderShare(400), 0, 'a long settle leaves no order time');
});

test('your turn takes the action at once: no watch-first refusal and no wait on the demo', async () => {
  const { readFileSync } = await import('node:fs');
  const session = readFileSync(new URL('../js/tutorial/session.js', import.meta.url), 'utf8');
  assert.ok(!session.includes('watchFirst'), 'no read-first refusal');
  assert.ok(!/phase !== 'show' && run\.notify/.test(session), 'actions count during the demo');
  assert.equal(TUTOR_COPY.watchFirst, undefined);
});

test('box icons take their own room: the mouse arrows are real parts, and a near next box swaps in place', async () => {
  const { mouseIcon } = await import('../js/tutorial/demo.js');
  const { SWAP_PX } = await import('../js/tutorial/overlay.js');
  assert.equal(SWAP_PX, 160);
  for (const gesture of ['rotate', 'pan', 'zoom']) {
    const icon = mouseIcon(gesture);
    assert.equal(icon.querySelectorAll('.tut-mouse-arrow').length, 2, gesture);
  }
  const css = (await import('node:fs')).readFileSync(new URL('../css/tutorial.css', import.meta.url), 'utf8');
  assert.ok(!/tut-mouse-arrows::(before|after)/.test(css), 'no drawn-on arrows that take no room');
  assert.ok(/\.tut-box-side\s*\{/.test(css) && /\.tut-box-body\s*\{[^}]*grid-template-columns/.test(css), 'text and icons sit in their own columns');
});

test('panels build up: once a step uses a panel it rests in every later step and lesson', () => {
  const lessons = BASICS_LESSONS.map((lesson, index) => lessonTutorial(index));
  let carried = [];
  for (const lesson of lessons) {
    const steps = flattenChapters(lesson.chapters);
    const first = panelStates(lesson.prelude, steps[0]);
    for (const key of carried) assert.ok(first.used.includes(key) || first.resting.includes(key), `${lesson.id} starts with ${key} shown`);
    const seen = new Set(lesson.prelude.flatMap(stepPanels));
    steps.forEach((step, index) => {
      const { used, resting } = panelStates([...lesson.prelude, ...steps.slice(0, index)], step);
      assert.deepEqual(used, stepPanels(step));
      for (const key of seen) assert.ok(used.includes(key) || resting.includes(key), `${key} stays at ${step.id || index}`);
      for (const key of resting) assert.ok(seen.has(key) && !used.includes(key));
      for (const key of used) seen.add(key);
    });
    carried = [...seen];
  }
  assert.ok(carried.length >= 5, 'the last lesson ends with most panels introduced');
  assert.deepEqual(panelStates([], null).resting, []);
});

test('scripted camera moves never look down more steeply than the game view', async () => {
  const { clampDirection, clampPose, viewDirection, CAMERA_TOP_DEG } = await import('../js/tutorial/pace.js');
  const { CAMERA_ELEVATION_DEG } = await import('../js/config.js');
  const { readFileSync } = await import('node:fs');
  assert.equal(CAMERA_TOP_DEG, CAMERA_ELEVATION_DEG);
  const pitch = (direction) => (Math.asin(direction[2] / Math.hypot(...direction)) * 180) / Math.PI;
  const steep = clampDirection(viewDirection(70, 65));
  assert.ok(Math.abs(pitch(steep) - CAMERA_ELEVATION_DEG) < 1e-6);
  const heading = (direction) => Math.atan2(direction[0], -direction[1]);
  assert.ok(Math.abs(heading(steep) - heading(viewDirection(70, 65))) < 1e-9, 'the heading stays');
  assert.deepEqual(clampDirection(viewDirection(70, 10)).map((v) => v.toFixed(9)), viewDirection(70, 10).map((v) => v.toFixed(9)), 'a lower view is left alone');
  assert.ok(Math.abs(pitch(clampDirection([0, 0, 1])) - CAMERA_ELEVATION_DEG) < 1e-6, 'straight down is brought back');
  assert.equal(clampPose({ azimuth: 90, elevation: 65 }).elevation, CAMERA_ELEVATION_DEG);
  for (const step of flattenChapters(BASICS_TUTORIAL.chapters)) {
    for (const op of step.scene || []) {
      if (op.op === 'camera' && op.pose) assert.ok((op.pose.elevation ?? CAMERA_ELEVATION_DEG) <= CAMERA_ELEVATION_DEG, 'the data asks for no steeper view');
    }
  }
  const scene = readFileSync(new URL('../js/tutorial/scene.js', import.meta.url), 'utf8');
  const session = readFileSync(new URL('../js/tutorial/session.js', import.meta.url), 'utf8');
  assert.ok(!/rig\.glideTo\((?!clampPose|pose,)/.test(scene), 'scene glides go through clampPose');
  assert.match(scene, /rig\.frame\(box, [^)]*, to\)/);
  assert.match(session, /clampDirection\(turned/);
  assert.match(session, /frameTargets\(stepSceneTargets\(step\)/, 'the camera turns until the demo\'s pieces show too');
  assert.match(session, /if \(onPiece\) return hits\.length > 0 && hits\[0\]\.id === ownId/, 'a piece counts as seen only where a click lands on it');
});

test('a box placed again far from where it was fades in again instead of jumping', async () => {
  const { readFileSync } = await import('node:fs');
  const overlay = readFileSync(new URL('../js/tutorial/overlay.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/tutorial.css', import.meta.url), 'utf8');
  assert.match(overlay, /const far = !!placed && root\.classList\.contains\('is-box'\) && Math\.hypot\(spot\.x - placed\.x, spot\.y - placed\.y\) > SWAP_PX;/);
  assert.match(overlay, /box\.classList\.add\('is-hop'\)/);
  assert.match(css, /\.tut-overlay\.is-box \.tut-box\.is-hop \{ opacity: 0; transition: none; \}/);
});

test('a carried or placement ghost never takes the tutorial fade and keeps 3 pixels in 4', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../js/render/materials.js', import.meta.url), 'utf8');
  assert.ok(/tutorCarried = step\(1\.5, vState\) \* step\(vState, 3\.5\)/.test(source), 'ghost states are exempt from the fade');
  assert.ok(/tutorRest = uTutor \* \(1\.0 - tutorIn\) \* \(1\.0 - min\(tutorCarried, 1\.0\)\)/.test(source));
  assert.ok(/vState > 1\.5 && vState < 3\.5 && mod\(floor\(gl_FragCoord\.x\), 2\.0\) < 0\.5 && mod\(floor\(gl_FragCoord\.y\), 2\.0\) < 0\.5\) discard/.test(source), 'one pixel in four discarded');
  const { TUTOR_FOCUS } = await import('../js/config.js');
  assert.ok(TUTOR_FOCUS.boxes >= 4, 'room for target, moved piece, spot and what is under it');
});

test('a box never covers what it must keep clear: the target, the other end or the path between', async () => {
  const { placeBox, coversKept } = await import('../js/tutorial/focus.js');
  const safe = { left: 0, top: 0, right: 1366, bottom: 700 };
  const size = { width: 400, height: 140 };
  const from = { x: 500, y: 350 };
  const to = { x: 900, y: 360 };
  const keep = { rects: [{ left: 486, top: 336, right: 514, bottom: 364 }, { left: 886, top: 346, right: 914, bottom: 374 }], segments: [[from, to]] };
  const spot = placeBox({ size, anchor: from, target: keep.rects[0], safe, gap: 72, keep });
  const box = { left: spot.x, top: spot.y, right: spot.x + size.width, bottom: spot.y + size.height };
  assert.equal(coversKept(box, keep), false, JSON.stringify(spot));
  assert.equal(spot.keptClear, true);
  // Without the rule the first spot sits right of the target, on the path
  const loose = placeBox({ size, anchor: from, target: keep.rects[0], safe, gap: 72 });
  assert.equal(coversKept({ left: loose.x, top: loose.y, right: loose.x + size.width, bottom: loose.y + size.height }, keep), true);
});
