import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { revealBeats, ladderOdds, chanceOf, stampTilt, BEAT_MS, PACE_SPREAD, STAMP_TILT_DEG, CONFETTI, REVEAL_ACTS, BUILD_STAGES } from '../js/core/reveal.js';
import { portCounts, needsOf, pieceExtras } from '../js/core/piecefacts.js';
import { pieceVariant } from '../js/core/owned.js';
import { RESIDENT_RARITIES, DELIVERY_RARITY_ODDS } from '../js/config.js';
import { installFakeDom } from './fakedom.js';

const phases = (beats) => beats.map((beat) => beat.phase);
const SEEDS = [1, 2, 3, 77, 1234];
const TARGET_S = { common: 4, rare: 5.5, landmark: 7, exotic: 9 }; // Ken, Run F4G: length per rarity
const TARGET_SLACK_S = 0.5; // about: within half a second

// Ken, Run F4G: the rarity checks are upgrades inside the build stages, never stages of their own
test('the build stages run in order and every check sits inside its stage', () => {
  for (const [index, rarity] of RESIDENT_RARITIES.entries()) {
    for (const seed of SEEDS) {
      const beats = revealBeats(rarity, seed);
      assert.deepEqual(phases(beats).slice(0, 6), BUILD_STAGES, rarity);
      assert.deepEqual(phases(beats).slice(-4), ['stamp', 'chance', 'drawer', 'done']);
      assert.ok(beats.slice(-4).every((beat) => beat.tier === rarity));
      const checks = beats.filter((beat) => beat.check);
      assert.deepEqual(checks.map((beat) => beat.check), RESIDENT_RARITIES.slice(1, Math.min(index + 2, RESIDENT_RARITIES.length)), rarity);
      assert.equal(checks.find((beat) => beat.check === 'rare').phase, 'walls');
      if (index >= 1) assert.equal(checks.find((beat) => beat.check === 'landmark').phase, 'top');
      for (const check of checks) assert.ok(check.pulse > 0 && check.pulse < check.ms, 'the pulse fits inside its stage');
    }
  }
  assert.deepEqual(phases(revealBeats('common', 4)), [...BUILD_STAGES, 'stamp', 'chance', 'drawer', 'done']);
  assert.deepEqual(phases(revealBeats('exotic', 4)), [...BUILD_STAGES, 'unveil', 'stamp', 'chance', 'drawer', 'done']);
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

test('beats follow each other with no gap, pacing varies with the seed and replays the same for one seed', () => {
  for (const seed of SEEDS) {
    const beats = revealBeats('exotic', seed);
    assert.equal(beats[0].at, 0);
    for (let index = 1; index < beats.length; index++) assert.equal(beats[index].at, beats[index - 1].at + beats[index - 1].ms);
    for (const beat of beats) {
      const base = BEAT_MS[beat.phase];
      if (beat.phase === 'done') continue;
      const [low, high] = Array.isArray(base) ? [Math.min(...base), Math.max(...base)] : [base, base];
      assert.ok(beat.ms >= Math.floor(low * (1 - PACE_SPREAD)) && beat.ms <= Math.ceil(high * (1 + PACE_SPREAD)), `${beat.phase} ${beat.ms}`);
    }
  }
  assert.deepEqual(revealBeats('landmark', 9), revealBeats('landmark', 9));
  assert.notDeepEqual(revealBeats('landmark', 9).map((beat) => beat.ms), revealBeats('landmark', 10).map((beat) => beat.ms));
});

// Ken, Run F4G: Common about 4 s, Rare 5.5, Landmark 7, Exotic 9, up to the stamp
test('each rarity builds for about its target length before the stamp lands', () => {
  for (const rarity of RESIDENT_RARITIES) {
    for (const seed of SEEDS) {
      const stamp = revealBeats(rarity, seed).find((beat) => beat.phase === 'stamp').at / 1000;
      assert.ok(Math.abs(stamp - TARGET_S[rarity]) <= TARGET_SLACK_S, `${rarity} ${stamp}`);
    }
  }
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

test('the played reveal runs each build stage, the passed upgrades and the stamp, ending on the real rarity', async () => {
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
    assert.deepEqual(played, ['begin', ...BUILD_STAGES, 'check', 'stamp', 'chance', 'drawer']);
    assert.equal(page.dataset.phase, 'done');
    assert.equal(page.dataset.tier, 'landmark');
    assert.equal(page.style['--level'], '2');
    assert.deepEqual(glows.map((glow) => glow.replace('-again', '')), ['hold', 'pulse', 'flare', 'pulse', 'flare', 'pulse', 'fade', 'hold']);
    assert.ok(page.querySelector('.reveal-confetti').children.length === CONFETTI.landmark);
  } finally {
    mock.timers.reset();
  }
});
