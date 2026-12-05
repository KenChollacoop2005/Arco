import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { fakeReward, galleryRecords } = await import('../js/ui/debugpage.js');
const { EXOTICS, DEBUG_HASH, DEBUG_OFFLINE } = await import('../js/config.js');
const { applicationRows } = await import('../js/core/application.js');

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Ken, Run F4C: replays on fake data, a chosen APPROVED and VOID mix
test('a fake reward follows the chosen APPROVED and VOID mix, with or without the slip', () => {
  const rows = applicationRows(fakeReward([true, false, false, true]));
  assert.deepEqual(rows.residents.map((row) => row.approved), [true, false, false, true]);
  assert.equal(rows.delivery.approved, true);
  assert.equal(applicationRows(fakeReward([false], { slip: false })).delivery.approved, false);
  assert.deepEqual(fakeReward([true, false, true]).choices, ['d1', 'd3']);
});

test('the gallery has every tier at several seeds, all 7 named Exotics and the event mark fixture', () => {
  const records = galleryRecords();
  for (const rarity of ['common', 'rare', 'landmark']) assert.ok(records.filter((record) => record.rarity === rarity).length >= 3, rarity);
  assert.deepEqual(records.filter((record) => record.rarity === 'exotic').map((record) => record.exotic), Object.keys(EXOTICS));
  assert.equal(Object.keys(EXOTICS).length, 7);
  assert.ok(records.some((record) => record.event), 'event mark fixture');
});

test('the replays never reach the reward or ownership endpoints, and nothing links to them', () => {
  for (const name of ['owned', 'reward', 'pickReward', 'openDelivery']) assert.ok(DEBUG_OFFLINE.includes(name), name);
  const page = read('../js/ui/debugpage.js');
  assert.doesNotMatch(page, /\bapi\b|fetch\(/, 'the page itself has no server access');
  assert.match(read('../js/arco.js'), /if \(debugRoute\) for \(const name of DEBUG_OFFLINE\) api\[name\] = async/);
  const linked = [read('../index.html'), ...readdirSync(new URL('../js/ui/', import.meta.url)).map((file) => read(`../js/ui/${file}`))];
  assert.ok(linked.every((text) => !text.includes(DEBUG_HASH)), 'linked from nowhere');
});

// Ken, Run F4E: Replay clears the last moment first, so forms never stack
test('clearing the moments closes every open pop-up and lifts the blur', async () => {
  const { openPaperPop } = await import('../js/ui/paperpop.js');
  const { clearMoments } = await import('../js/ui/debugpage.js');
  const first = openPaperPop({ kicker: 'one' });
  const second = openPaperPop({ kicker: 'two' });
  assert.ok(document.body.classList.contains('has-pop'));
  clearMoments();
  assert.equal(first.isOpen(), false);
  assert.equal(second.isOpen(), false);
  assert.equal(document.body.classList.contains('has-pop'), false);
});

// Ken, Run F4G: the reveal picker's test modules are real Delivery pieces of the asked kinds
test('the reveal test modules are a 1x1, a 1x2, a busy amenity, a wall-less piece and an odd one', async () => {
  const { REVEAL_PIECES } = await import('../js/ui/debugpage.js');
  const { DELIVERY_FAMILIES } = await import('../js/config.js');
  const { FAMILIES } = await import('../js/core/catalog.js');
  const { AMENITY_KINDS } = await import('../js/core/amenities.js');
  for (const piece of Object.values(REVEAL_PIECES)) {
    assert.ok(DELIVERY_FAMILIES.includes(piece.family), piece.family);
    assert.ok(FAMILIES[piece.family].footprints.includes(piece.fp), `${piece.family} ${piece.fp}`);
  }
  assert.equal(REVEAL_PIECES.small.fp, '1x1');
  assert.equal(REVEAL_PIECES.long.fp, '1x2');
  assert.ok(AMENITY_KINDS.includes(REVEAL_PIECES.busy.family));
  assert.equal(REVEAL_PIECES.open.family, 'playground');
});

// Ken, Run F4H: a noodle stall and a 1x1x2 noodle stall join the reveal test modules
test('the reveal test modules include a 1x1 noodle stall and a 1x1x2 one', async () => {
  const { REVEAL_PIECES } = await import('../js/ui/debugpage.js');
  const { revealVariant } = await import('../js/core/reveal.js');
  assert.deepEqual([REVEAL_PIECES.noodle.family, REVEAL_PIECES.noodle.fp], ['foodstall', '1x1']);
  assert.deepEqual([REVEAL_PIECES.noodleTall.family, REVEAL_PIECES.noodleTall.fp], ['foodstall', '1x1']);
  assert.equal(revealVariant({ ...REVEAL_PIECES.noodleTall, seed: 7 }).h, 2);
  assert.equal(revealVariant({ ...REVEAL_PIECES.noodle, seed: 7 }).h, 1);
});
