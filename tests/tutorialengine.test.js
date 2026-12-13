import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorialRun, matchAction, stepAllows, flattenChapters, DONE_PAUSE_MS, COMFY_FACTOR, stepTime } from '../js/tutorial/engine.js';
import { readTime } from '../js/tutorial/pace.js';

// A scene of named pieces; ops add or remove them
function fakeScene() {
  let pieces = [];
  const log = [];
  return {
    log,
    pieces: () => pieces.slice(),
    act: (op) => {
      if (op.op === 'add') pieces = [...pieces, op.id];
      if (op.op === 'remove') pieces = pieces.filter((id) => id !== op.id);
    },
    snapshot: () => ({ pieces: pieces.slice() }),
    restore: (snap) => {
      pieces = snap.pieces.slice();
      log.push('restore');
    },
    apply(op, { instant }) {
      log.push(`${op.op}:${op.id}:${instant ? 'instant' : 'live'}`);
      this.act(op);
    },
    leave: () => log.push('leave'),
  };
}

// A clock moved by hand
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

const CHAPTERS = [
  { id: 'one', steps: [
    { mode: 'watch', scene: [{ op: 'add', id: 'home' }], bubble: { text: 'hello' }, wait: { ms: 1000 } },
    { mode: 'do', wait: { action: { kind: 'place', key: 'roof', cell: [0, 0, 1] } }, result: [{ op: 'add', id: 'roof' }], allow: [{ kind: 'pick', key: 'roof' }] },
  ] },
  { id: 'two', steps: [
    { mode: 'watch', scene: [{ op: 'add', id: 'pump' }], wait: { ms: 500 } },
    { mode: 'do', wait: { action: { kind: 'line', type: 'water', ends: [4, 1] } }, result: [{ op: 'add', id: 'pipe' }] },
    { mode: 'watch', wait: { ms: 300 } },
  ] },
];

function setup(extra = {}) {
  const scene = fakeScene();
  const clock = fakeClock();
  const events = { refused: [], chapters: [], finished: 0 };
  const run = createTutorialRun({ chapters: CHAPTERS, scene, clock, hooks: { refused: (step, action) => events.refused.push(action.kind), chapterDone: (chapter) => events.chapters.push(chapter.id), finished: () => events.finished++ }, ...extra });
  return { scene, clock, run, events };
}

// The player's placement lands in the scene, then the engine hears of it
function doPlace(scene, run) {
  scene.act({ op: 'add', id: 'roof' });
  return run.notify({ kind: 'place', key: 'roof', cell: [0, 0, 1], rot: 0 });
}

test('steps are flattened with chapter and index', () => {
  const steps = flattenChapters(CHAPTERS);
  assert.deepEqual(steps.map((step) => [step.chapterId, step.inChapter, step.index]), [['one', 0, 0], ['one', 1, 1], ['two', 0, 2], ['two', 1, 3], ['two', 2, 4]]);
});

test('steps run in order: a timed step moves on by itself, a hands-on step waits', () => {
  const { scene, clock, run } = setup();
  run.start();
  assert.equal(run.state().index, 0);
  assert.deepEqual(scene.pieces(), ['home']);
  clock.tick(999);
  assert.equal(run.state().index, 0);
  clock.tick(1);
  assert.equal(run.state().index, 1);
  clock.tick(60000);
  assert.equal(run.state().index, 1, 'a hands-on step never times out');
});

test('a wait completes on the right action and not on wrong ones', () => {
  const { scene, clock, run } = setup();
  run.start(1);
  assert.equal(run.notify({ kind: 'place', key: 'roof', cell: [1, 0, 0], rot: 0 }), false, 'wrong spot');
  assert.equal(run.notify({ kind: 'place', key: 'deck', cell: [0, 0, 1], rot: 0 }), false, 'wrong piece');
  assert.equal(run.notify({ kind: 'rotate', key: 'roof' }), false, 'wrong kind');
  assert.equal(run.state().canNext, false);
  assert.equal(doPlace(scene, run), true);
  assert.equal(run.state().canNext, true);
  clock.tick(DONE_PAUSE_MS);
  assert.equal(run.state().index, 2);
});

test('line ends match in either order', () => {
  assert.equal(matchAction({ kind: 'line', type: 'water', ends: [4, 1] }, { kind: 'line', type: 'water', ends: [1, 4] }), true);
  assert.equal(matchAction({ kind: 'line', type: 'water', ends: [4, 1] }, { kind: 'line', type: 'power', ends: [1, 4] }), false);
  assert.equal(matchAction({ kind: 'line', type: 'water', ends: [4, 1] }, { kind: 'line', type: 'water', ends: [4, 5] }), false);
});

test('input is locked to what the step allows', () => {
  const { run, events } = setup();
  run.start(0);
  assert.equal(run.allow({ kind: 'place', key: 'roof', cell: [0, 0, 1], rot: 0 }), false, 'watch steps lock the game');
  assert.equal(run.allow({ kind: 'camera', gesture: 'rotate' }), true, 'the camera is always free');
  run.jump(0);
  run.start(1);
  assert.equal(run.allow({ kind: 'pick', key: 'roof' }), true, 'its allow list');
  assert.equal(run.allow({ kind: 'place', key: 'roof', cell: [0, 0, 1], rot: 0 }), true, 'its wait');
  assert.equal(run.allow({ kind: 'place', key: 'roof', cell: [2, 2, 0], rot: 0 }), false, 'wrong spot refused');
  assert.equal(run.allow({ kind: 'pick', key: 'deck' }), false, 'other pieces refused');
  assert.equal(run.allow({ kind: 'return', ids: [1] }), false);
  assert.deepEqual(events.refused, ['place', 'place', 'pick', 'return']);
  assert.equal(stepAllows({ mode: 'watch' }, { kind: 'identify' }), true);
});

test('next waits for a hands-on step; prev and jump stay within what was reached', () => {
  const { scene, clock, run } = setup();
  run.start();
  assert.equal(run.next(), true, 'a watch step can be skipped');
  assert.equal(run.state().index, 1);
  assert.equal(run.next(), false, 'not before the step is done');
  assert.equal(run.jump(3), false, 'not ahead of the player');
  doPlace(scene, run);
  clock.tick(DONE_PAUSE_MS);
  assert.equal(run.state().index, 2);
  assert.equal(run.prev(), true);
  assert.equal(run.state().index, 1);
  assert.equal(run.jump(2), true);
  assert.equal(run.jump(4), false);
});

test('rewind restores the exact scene of each step, and the outcome is replayed going forward', () => {
  const { scene, clock, run } = setup();
  run.start();
  clock.tick(1000);
  const atPlace = scene.pieces();
  doPlace(scene, run);
  clock.tick(DONE_PAUSE_MS);
  const atPump = scene.pieces();
  clock.tick(500);
  scene.act({ op: 'add', id: 'pipe' });
  run.notify({ kind: 'line', type: 'water', ends: [1, 4] });
  clock.tick(DONE_PAUSE_MS);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'pump', 'pipe']);
  run.jump(1);
  assert.deepEqual(scene.pieces(), atPlace);
  assert.deepEqual(atPlace, ['home']);
  run.jump(2);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'pump']);
  assert.deepEqual(atPump, ['home', 'roof', 'pump']);
  run.jump(0);
  assert.deepEqual(scene.pieces(), ['home']);
  // Next from a hands-on step done on an earlier visit brings its outcome back
  run.jump(1);
  assert.deepEqual(scene.pieces(), ['home']);
  assert.equal(run.next(), true);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'pump']);
});

test('starting at a later step plays the earlier ones forward with their outcomes', () => {
  const { scene, run } = setup();
  run.start(4);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'pump', 'pipe']);
  assert.ok(scene.log.filter((entry) => entry.endsWith(':live')).length === 0, 'nothing before the target animates');
});

test('a step redone differently drops the later snapshots', () => {
  const { scene, clock, run } = setup();
  run.start();
  clock.tick(1000);
  doPlace(scene, run);
  clock.tick(DONE_PAUSE_MS);
  clock.tick(500);
  run.jump(1);
  scene.act({ op: 'add', id: 'roof' });
  scene.act({ op: 'add', id: 'extra' });
  run.notify({ kind: 'place', key: 'roof', cell: [0, 0, 1], rot: 0 });
  clock.tick(DONE_PAUSE_MS);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'extra', 'pump']);
  run.prev();
  run.next();
  run.jump(2);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'extra', 'pump']);
});

test('pause holds timed steps; play resumes the time left', () => {
  const { clock, run } = setup();
  run.start();
  clock.tick(600);
  run.pause();
  clock.tick(5000);
  assert.equal(run.state().index, 0);
  run.play();
  clock.tick(399);
  assert.equal(run.state().index, 0);
  clock.tick(1);
  assert.equal(run.state().index, 1);
});

test('comfy reading stretches timed steps with a bubble only', () => {
  assert.equal(stepTime({ bubble: { text: 'x' } }, true), Math.round(readTime('x') * COMFY_FACTOR));
  assert.equal(stepTime({ wait: { ms: 1000 } }, true), 1000);
  assert.equal(stepTime({ bubble: { text: 'x' } }, false), readTime('x'));
});

test('chapters report when finished, and the run ends after the last step', () => {
  const { scene, clock, run, events } = setup();
  run.start();
  clock.tick(1000);
  doPlace(scene, run);
  clock.tick(DONE_PAUSE_MS);
  assert.deepEqual(events.chapters, ['one']);
  clock.tick(500);
  scene.act({ op: 'add', id: 'pipe' });
  run.notify({ kind: 'line', type: 'water', ends: [4, 1] });
  clock.tick(DONE_PAUSE_MS + 300);
  assert.deepEqual(events.chapters, ['one', 'two']);
  assert.equal(events.finished, 1);
  assert.equal(run.state().ended, true);
  assert.equal(run.allow({ kind: 'place' }), true, 'nothing is locked once it ends');
});

test('replay chapter goes back to its first step', () => {
  const { scene, clock, run } = setup();
  run.start();
  clock.tick(1000);
  doPlace(scene, run);
  clock.tick(DONE_PAUSE_MS + 500);
  assert.equal(run.state().index, 3);
  run.replayChapter();
  assert.equal(run.state().index, 2);
  assert.deepEqual(scene.pieces(), ['home', 'roof', 'pump']);
});

test('Next on a last watch step finishes its chapter, once', () => {
  const { scene, run, events } = setup();
  run.start(2);
  run.pause();
  run.next();
  scene.act({ op: 'add', id: 'pipe' });
  run.notify({ kind: 'line', type: 'water', ends: [1, 4] });
  run.next();
  assert.equal(run.state().index, 4);
  run.prev();
  run.next();
  assert.deepEqual(events.chapters, []);
  run.next();
  assert.deepEqual(events.chapters, ['two']);
  assert.equal(events.finished, 1);
});

test('a final step holds: no timer ends it and Next is refused', () => {
  const scene = fakeScene();
  const clock = fakeClock();
  const chapters = [{ id: 'end', steps: [{ mode: 'watch', wait: { ms: 100 } }, { mode: 'watch', final: true, bubble: { text: 'bye' }, wait: { ms: Infinity } }] }];
  const run = createTutorialRun({ chapters, scene, clock, comfy: true });
  run.start();
  clock.tick(100);
  assert.equal(run.state().index, 1);
  clock.tick(readTime('bye', true) * 10);
  assert.equal(run.state().index, 1);
  assert.equal(run.state().ended, false);
  assert.equal(run.state().canNext, false);
  assert.equal(run.next(), false);
  assert.equal(stepTime(chapters[0].steps[1], true), Infinity);
});

test('a prelude is played with its outcomes before the first snapshot, and a rewind keeps it', () => {
  const scene = fakeScene();
  const prelude = [{ mode: 'watch', scene: [{ op: 'add', id: 'a' }] }, { mode: 'do', wait: { action: { kind: 'x' } }, result: [{ op: 'add', id: 'b' }] }];
  const run = createTutorialRun({ chapters: [{ id: 'c', steps: [{ mode: 'watch', scene: [{ op: 'add', id: 'c' }] }, { mode: 'watch' }] }], scene, clock: fakeClock(), prelude });
  run.start(0);
  assert.deepEqual(scene.pieces(), ['a', 'b', 'c']);
  run.next();
  run.prev();
  assert.deepEqual(scene.pieces(), ['a', 'b', 'c']);
});
