import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { revealBeats, revealVariant, popAt, ladderOdds, chanceOf, stampTilt, STEP_MS, CHECK_MS, PACE_SPREAD, STAMP_TILT_DEG, CONFETTI, REVEAL_ACTS, BUILD_STAGES, REVEAL_MASK } from '../js/core/reveal.js';
import { portCounts, needsOf, pieceExtras } from '../js/core/piecefacts.js';
import { pieceVariant } from '../js/core/owned.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantKey } from '../js/core/grid.js';
import { RESIDENT_RARITIES, DELIVERY_RARITY_ODDS } from '../js/config.js';
import { installFakeDom } from './fakedom.js';

const phases = (beats) => beats.map((beat) => beat.phase);
const SEEDS = [1, 2, 3, 77, 1234];
const F4G_S = { common: 4.02, rare: 5.57, landmark: 7.07, exotic: 8.96 }; // Run F4G lengths to the stamp
const ENDINGS = { common: 'finish', rare: 'finish', landmark: 'finish', exotic: 'unveil' }; // the beat before the stamp

// Ken, Run F4G and F4H: the rarity checks sit inside the build stages; the last beat shows the finished piece
test('the build stages run in order and every check sits inside its stage', () => {
  for (const [index, rarity] of RESIDENT_RARITIES.entries()) {
    for (const seed of SEEDS) {
      const beats = revealBeats(rarity, seed);
      assert.deepEqual(phases(beats).slice(0, 6), BUILD_STAGES, rarity);
      assert.deepEqual(phases(beats).slice(-5), [ENDINGS[rarity], 'stamp', 'chance', 'drawer', 'done']);
      assert.ok(beats.slice(-4).every((beat) => beat.tier === rarity));
      const checks = beats.filter((beat) => beat.check);
      assert.deepEqual(checks.map((beat) => beat.check), RESIDENT_RARITIES.slice(1, Math.min(index + 2, RESIDENT_RARITIES.length)), rarity);
      assert.equal(checks.find((beat) => beat.check === 'rare').phase, 'walls');
      if (index >= 1) assert.equal(checks.find((beat) => beat.check === 'landmark').phase, 'top');
      if (index >= 2) assert.equal(checks.find((beat) => beat.check === 'exotic').phase, 'check');
      for (const check of checks) assert.ok(check.steps.pause[0] === 0 && check.steps.pause[1] <= check.ms, 'every check opens with a pause inside its stage');
    }
  }
  assert.deepEqual(phases(revealBeats('common', 4)), [...BUILD_STAGES, 'finish', 'stamp', 'chance', 'drawer', 'done']);
  assert.deepEqual(phases(revealBeats('landmark', 4)), [...BUILD_STAGES, 'check', 'finish', 'stamp', 'chance', 'drawer', 'done']);
  assert.deepEqual(phases(revealBeats('exotic', 4)), [...BUILD_STAGES, 'check', 'unveil', 'stamp', 'chance', 'drawer', 'done']);
});

// Ken, Run F4F and F4G: never fake a step; a check that fades really is the end
test('every check passes up to the real rarity, the next one fades, and nothing checks after a fade', () => {
  for (const rarity of RESIDENT_RARITIES) {
    const top = RESIDENT_RARITIES.indexOf(rarity);
    const checks = revealBeats(rarity, 9).filter((beat) => beat.check);
    checks.forEach((beat) => {
      const tier = RESIDENT_RARITIES.indexOf(beat.check);
      assert.equal(beat.pass, tier <= top, `${rarity} ${beat.check}`);
      assert.equal(beat.act, beat.pass ? REVEAL_ACTS[beat.check] : undefined);
    });
    const failed = checks.findIndex((beat) => !beat.pass);
    if (failed >= 0) assert.equal(failed, checks.length - 1, 'a faded check is the last');
    assert.equal(failed < 0, top === RESIDENT_RARITIES.length - 1);
  }
});

// Ken, Run F4H: the first check always pops (grey or blue); a later check charges up only when it climbs, else the glow just stays
test('the first check pops at once after its pause, later climbs charge up first, a final check only holds', () => {
  for (const rarity of RESIDENT_RARITIES) {
    const checks = revealBeats(rarity, 5).filter((beat) => beat.check);
    const [first, ...later] = checks;
    assert.equal(first.steps.charge, undefined, 'the first check never charges');
    assert.equal(popAt(first), first.steps.pause[1], `${rarity} first pop right after the pause`);
    for (const beat of later) {
      if (beat.pass) {
        assert.ok(beat.steps.charge[0] === beat.steps.pause[1], 'charge follows the pause');
        assert.equal(popAt(beat), beat.steps.charge[1], 'the pop ends the charge');
      } else {
        assert.equal(beat.steps.charge, undefined);
        assert.equal(popAt(beat), null, `${rarity}: the glow simply stays`);
      }
    }
  }
});

test('beats follow each other with no gap, steps fill each beat, pacing varies with the seed and replays the same for one seed', () => {
  for (const seed of SEEDS) {
    for (const rarity of RESIDENT_RARITIES) {
      const beats = revealBeats(rarity, seed);
      assert.equal(beats[0].at, 0);
      for (let index = 1; index < beats.length; index++) assert.equal(beats[index].at, beats[index - 1].at + beats[index - 1].ms);
      for (const beat of beats) {
        if (beat.phase === 'done') continue;
        const ranges = Object.values(beat.steps);
        assert.equal(ranges[0][0], 0);
        for (let index = 1; index < ranges.length; index++) assert.equal(ranges[index][0], ranges[index - 1][1]);
        assert.equal(ranges.at(-1)[1], beat.ms, `${beat.phase} steps fill the beat`);
        for (const [name, [from, to]] of Object.entries(beat.steps)) {
          const upgrade = beat.pass && { walls: STEP_MS.delivery, top: STEP_MS.crane }[beat.phase];
          const base = name in CHECK_MS ? CHECK_MS[name] : (upgrade || STEP_MS[beat.phase])[name];
          assert.ok(to - from >= Math.floor(base * (1 - PACE_SPREAD)) - 1 && to - from <= Math.ceil(base * (1 + PACE_SPREAD)) + 1, `${beat.phase} ${name} ${to - from}`);
        }
      }
    }
  }
  assert.deepEqual(revealBeats('landmark', 9), revealBeats('landmark', 9));
  assert.notDeepEqual(revealBeats('landmark', 9).map((beat) => beat.ms), revealBeats('landmark', 10).map((beat) => beat.ms));
});

// Ken, Run F4H: slower, readable upgrades may run longer than Run F4G; Exotic stays the longest
test('each rarity runs at least its Run F4G length before the stamp, rarer runs longer', () => {
  for (const seed of SEEDS) {
    const stamps = RESIDENT_RARITIES.map((rarity) => revealBeats(rarity, seed).find((beat) => beat.phase === 'stamp').at / 1000);
    stamps.forEach((stamp, index) => assert.ok(stamp >= F4G_S[RESIDENT_RARITIES[index]], `${RESIDENT_RARITIES[index]} ${stamp}`));
    for (let index = 1; index < stamps.length; index++) assert.ok(stamps[index] > stamps[index - 1]);
  }
});

// Ken, Run F4H: the reveal builds the real module with its windows and signature form, never a plain box
test('the reveal builds the piece with full facades, the lookout as a railed deck on its column and debug heights kept', () => {
  const glass = (variant) => buildRecipe(variant, 0.2, { dress: true, forms: true }).ops.filter((op) => op.group === 'glass').length;
  for (const family of ['housing', 'studio', 'gym', 'foodstall']) {
    const fp = family === 'studio' ? '1x2' : family === 'gym' ? '2x2' : '1x1';
    const piece = { family, fp, seed: 8 };
    assert.equal(glass(pieceVariant(piece)), 0, `${family}: the stored piece has no facade`);
    assert.ok(glass(revealVariant(piece)) > 0, `${family}: the reveal shows windows`);
    assert.equal(variantKey(pieceVariant(piece)), variantKey(pieceVariant({ ...piece })), 'stored keys are unchanged');
  }
  const lookout = revealVariant({ family: 'lookout', fp: '1x1', seed: 7 });
  assert.equal(lookout.mask, REVEAL_MASK);
  const steel = buildRecipe(lookout, 0.2, { dress: true, forms: true }).ops.filter((op) => op.group === 'steel').length;
  assert.equal(steel, 4, 'rails on all four sides, standing on its own column');
  const stored = buildRecipe(pieceVariant({ family: 'lookout', fp: '1x1', seed: 7 }), 0.2, { dress: true, forms: true }).ops.filter((op) => op.group === 'steel').length;
  assert.equal(stored, 0, 'the stored lookout has no rails: a deck walled in on every side');
  assert.equal(revealVariant({ family: 'foodstall', fp: '1x1', seed: 7, h: 2 }).h, 2);
  assert.equal(revealVariant({ family: 'foodstall', fp: '1x1', seed: 7, h: 9 }).h, 1, 'a height outside the family range is ignored');
  assert.equal(revealVariant({ family: 'nothing', fp: '1x1' }), null);
});

test('the stamp tilts a degree or two either way, differently per seed; confetti grows with rarity', () => {
  const tilts = Array.from({ length: 40 }, (unused, seed) => stampTilt(seed + 1));
  for (const tilt of tilts) assert.ok(Math.abs(tilt) >= STAMP_TILT_DEG[0] - 0.05 && Math.abs(tilt) <= STAMP_TILT_DEG[1] + 0.05, String(tilt));
  assert.ok(tilts.some((tilt) => tilt < 0) && tilts.some((tilt) => tilt > 0));
  assert.ok(new Set(tilts).size > 20);
  assert.equal(CONFETTI.common, 0, 'Commons get a dust puff');
  for (let index = 1; index < RESIDENT_RARITIES.length; index++) assert.ok(CONFETTI[RESIDENT_RARITIES[index]] > CONFETTI[RESIDENT_RARITIES[index - 1]]);
});

test('the chance stamp reads each tier from the module rarity odds, Common taking the rest', () => {
  const rungs = ladderOdds(DELIVERY_RARITY_ODDS);
  assert.deepEqual(rungs.map((rung) => rung.rarity), RESIDENT_RARITIES);
  assert.ok(Math.abs(rungs.reduce((sum, rung) => sum + rung.chance, 0) - 1) < 1e-9);
  assert.equal(chanceOf(DELIVERY_RARITY_ODDS, 'landmark'), DELIVERY_RARITY_ODDS.landmark);
});

test('the drawer facts: ports by type, what a piece needs, specials and quirks', () => {
  const variant = (family) => pieceVariant({ family, fp: '1x1', seed: 7 });
  assert.deepEqual(portCounts(variant('tank')), [{ type: 'water-in', count: 1 }, { type: 'water-out', count: 1 }]);
  assert.deepEqual(needsOf(variant('housing')), ['water', 'power']);
  assert.deepEqual(needsOf(variant('generator')), []);
  assert.deepEqual(needsOf(variant('tank')), [], 'a tank holds water, it does not need it');
  assert.deepEqual(pieceExtras({ family: 'library', seed: 7, rarity: 'rare' }), { special: null, amenity: 'library', quirk: null });
  assert.equal(pieceExtras({ family: 'tank', seed: 7, quirk: 'patched' }).quirk, 'patched');
});

function fakeStage() {
  const calls = [];
  const showroom = {
    setPour: (share) => calls.push(['pour', share]),
    setTurning: (on) => calls.push(['turn', on]),
    stage: (settings) => calls.push(['stage', settings && settings.spin]),
  };
  const played = [];
  const props = { begin: () => played.push('begin'), play: (phase) => played.push(phase), clear: () => played.push('clear'), dispose: () => played.push('dispose') };
  return { calls, showroom, props, played };
}

async function openOne(options) {
  installFakeDom();
  const { openReveal } = await import('../js/ui/revealview.js');
  const holder = document.createElement('div');
  const stage = document.createElement('div');
  holder.append(stage);
  document.body.append(holder);
  const fake = fakeStage();
  const view = openReveal({ stage, showroom: fake.showroom, props: fake.props, name: 'Library', seed: 3, ready: null, ...options });
  const page = document.body.children.find((child) => child.className === 'reveal-page');
  return { ...fake, view, page, holder, stage };
}

test('reduced motion lands at the end: stamps, chance, drawer, Close and two bottom buttons, no Keep', async () => {
  let arcology = 0;
  const { page, view, calls, played, holder, stage } = await openOne({ piece: { family: 'tank', fp: '1x1', seed: 7, rarity: 'landmark' }, reducedMotion: true, onArcology: () => { arcology++; } });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(page.dataset.phase, 'done');
  assert.equal(page.dataset.tier, 'landmark');
  assert.equal(page.querySelector('.reveal-stamp').hidden, false);
  assert.equal(page.querySelector('.reveal-chance').textContent, '6%');
  assert.ok(page.querySelector('.reveal-drawer').classList.contains('is-open'));
  const facts = page.querySelector('.reveal-facts').children.map((item) => item.textContent);
  assert.deepEqual(facts, ['Rarity', 'Landmark', 'Special', 'None', 'Ports', '1 Water in, 1 Water out', 'Needs', 'Nothing']);
  const buttons = page.querySelector('.reveal-actions').children.map((button) => button.textContent);
  assert.deepEqual(buttons, ['See in Collection', 'Go to Arcology']);
  assert.ok(page.querySelector('.reveal-close'));
  assert.ok(!JSON.stringify(page.all.map((element) => element.textContent)).includes('Keep'));
  assert.ok(!page.querySelector('.reveal-ladder'), 'no rarity bar');
  assert.equal(page.querySelector('.reveal-confetti'), null, 'no confetti with reduced motion');
  assert.deepEqual(calls.slice(0, 3), [['stage', 0.75], ['turn', false], ['pour', 0]]);
  assert.deepEqual(played, ['begin', 'clear']);
  page.querySelector('.reveal-actions').children[1].click();
  assert.equal(arcology, 1);
  assert.equal(view.isOpen(), false);
  assert.equal(stage.parentNode, holder, 'stage put back');
  assert.deepEqual(calls.slice(-3), [['pour', null], ['stage', null], ['turn', true]]);
  assert.ok(played.includes('dispose'));
  assert.equal(document.body.classList.contains('has-reveal'), false);
});

test('the played reveal runs each build stage, the passed upgrades and the stamp, ending on the real rarity (Ken, Run F4H glow)', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { page, played } = await openOne({ piece: { family: 'library', fp: '2x2', seed: 3, rarity: 'landmark' }, reducedMotion: false });
    await Promise.resolve();
    await Promise.resolve();
    const glows = [];
    const last = revealBeats('landmark', 3).at(-1).at;
    for (let at = 0; at <= last; at += 50) {
      mock.timers.tick(50);
      if (glows.at(-1) !== page.dataset.glow) glows.push(page.dataset.glow);
    }
    assert.deepEqual(played, ['begin', ...BUILD_STAGES, 'check', 'finish', 'stamp', 'chance', 'drawer']);
    assert.equal(page.dataset.phase, 'done');
    assert.equal(page.dataset.tier, 'landmark');
    assert.equal(page.style['--level'], '2');
    assert.deepEqual(glows.map((glow) => glow.replace('-again', '')), ['none', 'pop', 'charge', 'pop'], 'no colour, blue pop, charge, marigold pop, then it stays');
    assert.ok(page.querySelector('.reveal-confetti').children.length === CONFETTI.landmark);
  } finally {
    mock.timers.reset();
  }
});

// Ken, Run F4H: a Common's first check pops grey and nothing more
test('a played Common pops grey once and never charges', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { page } = await openOne({ piece: { family: 'housing', fp: '1x1', seed: 3, rarity: 'common' }, reducedMotion: false });
    await Promise.resolve();
    await Promise.resolve();
    const glows = [];
    const last = revealBeats('common', 3).at(-1).at;
    for (let at = 0; at <= last; at += 50) {
      mock.timers.tick(50);
      if (glows.at(-1) !== page.dataset.glow) glows.push(page.dataset.glow);
    }
    assert.deepEqual(glows, ['none', 'pop']);
    assert.equal(page.dataset.tier, 'common');
  } finally {
    mock.timers.reset();
  }
});
