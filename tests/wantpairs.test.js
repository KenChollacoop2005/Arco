import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { impossiblePair, impossiblePairs, isWeirdo, forgivenOf } from '../js/core/wantpairs.js';
import { conflicting, rollResident } from '../js/core/residents.js';
import { residentFacts, cleanFacts, staysOn } from '../js/core/arcology.js';

const want = (id, extra = {}) => ({ kind: 'want', id, ...extra });
const hate = (id, extra = {}) => ({ kind: 'hate', id, ...extra });
const dream = (id, extra = {}) => ({ kind: 'dream', id, ...extra });

test('impossible pairs: power against cables, social wants against a hermit dream, narrow ones by floor and reach', () => {
  assert.equal(impossiblePair(want('power'), hate('cables')), true);
  assert.equal(impossiblePair(hate('cables'), want('power')), true);
  assert.equal(conflicting(want('power'), hate('cables')), true);
  assert.equal(impossiblePair(want('roommate'), dream('hermitretreat')), true);
  assert.equal(impossiblePair(want('low', { floor: 1 }), dream('hermitretreat')), true);
  assert.equal(impossiblePair(want('low', { floor: 4 }), dream('hermitretreat')), false);
  // A tension pair (view and glare) is not on the list
  assert.equal(impossiblePair(want('view'), hate('glare')), false);
  assert.equal(impossiblePair(want('water'), hate('cables')), false);
});

test('rolls never give power with a cables hate', () => {
  for (let seed = 1; seed <= 4000; seed += 1) {
    const resident = rollResident(seed, `r${seed}`);
    assert.deepEqual(impossiblePairs(resident), [], `seed ${seed}`);
  }
});

test('Weirdo: an old record with an impossible pair; the failing half is forgiven once', () => {
  const record = { wants: [{ id: 'power' }, { id: 'view' }], hates: [{ id: 'cables' }], dream: null };
  assert.equal(isWeirdo(record), true);
  assert.equal(isWeirdo({ wants: [{ id: 'view' }], hates: [{ id: 'glare' }] }), false);
  const evaluation = { home: 'm1', needs: [{ id: 'water', met: true }], wants: [{ id: 'power', met: true }, { id: 'view', met: true }], hates: [{ id: 'cables', met: true, triggered: true }], dream: null, happy: false };
  assert.deepEqual(forgivenOf(evaluation), { wants: 0, hates: 1, dream: false });
  const facts = residentFacts(evaluation, 3);
  assert.equal(facts.hates, 0);
  assert.equal(facts.happy, false, 'happy and rent stay as they are');
  assert.equal(facts.calm, true);
  assert.equal(staysOn('perfectly-happy', facts), true);
  assert.equal(staysOn('no-hates', facts), true);
  // Power missed instead: the want is forgiven, met counts it
  const unpowered = { ...evaluation, wants: [{ id: 'power', met: false }, { id: 'view', met: true }], hates: [{ id: 'cables', met: false, triggered: false }] };
  const other = residentFacts(unpowered, 3);
  assert.equal(other.met, other.asked);
  assert.equal(other.calm, true);
  // A miss outside the pair still counts
  const missed = residentFacts({ ...evaluation, wants: [{ id: 'power', met: true }, { id: 'view', met: false }] }, 3);
  assert.equal(missed.calm, undefined);
  assert.equal(staysOn('perfectly-happy', missed), false);
});

test('a resident with no impossible pair gets the same facts as before', () => {
  const evaluation = { home: 'm1', needs: [], wants: [{ id: 'view', met: false }], hates: [{ id: 'glare', met: true, triggered: true }], dream: null, happy: false };
  assert.deepEqual(residentFacts(evaluation, 2), { asked: 1, met: 0, hates: 1, happy: false, segments: 2, score: 3 });
});

test('cleanFacts keeps calm only as true', () => {
  const base = { asked: 2, met: 2, hates: 0, happy: false, segments: 3 };
  assert.equal(cleanFacts({ ...base, calm: true }).calm, true);
  assert.equal(cleanFacts(base).calm, undefined);
  assert.equal(cleanFacts({ ...base, calm: false }), null);
  assert.equal(cleanFacts({ ...base, calm: 'yes' }), null);
});

test('the ID card carries the Weirdo stamp with its hover text', async () => {
  installFakeDom();
  const { weirdoStamp } = await import('../js/ui/residentcard.js');
  const { COPY } = await import('../js/ui/copy.js');
  const stamp = weirdoStamp();
  assert.equal(stamp.className, 'rid-weirdo');
  assert.equal(stamp.textContent, COPY.weirdoStamp);
  assert.equal(stamp.title, COPY.weirdoTip);
});
