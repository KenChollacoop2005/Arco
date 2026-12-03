import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, settle } from './fakedom.js';
import { OVER_PAR_MULTIPLIER, OFFER_BASE, OFFER_HAPPY_BONUS, DELIVERY_CHANCE, DELIVERY_FAMILIES, PIECE_QUIRK_CHANCE, HAPPY_SEGMENTS } from '../js/config.js';
import { FAMILIES, normalizeVariant, sideType } from '../js/core/catalog.js';
import { designOf, acceptingFaces, applySkin, pieceVariant, rollQuirk, quirkOf, cleanPerk, perkSize, pieceRarity } from '../js/core/owned.js';
import { overParMultiplier, offerChance, deliveryChance, rollRewards, rewardView, rollDeliveryContents, DELIVERY_CHOICE } from '../js/core/rewards.js';
import { makeRng } from '../js/core/rng.js';
import { noticeCover, noticeSpot, NOTICE_TURN_DEG, NOTICE_RISE } from '../js/core/residentid.js';
import { residentRecord } from '../js/core/roster.js';
import { happinessOf } from '../js/ui/board.js';

installFakeDom();
const { COPY } = await import('../js/ui/copy.js');
const { renderReward, offerMaths } = await import('../js/ui/rewardsheet.js');
const { renderResidentCard } = await import('../js/ui/residentcard.js');
const { renderResidentCards } = await import('../js/ui/residentview.js');
const { visitorsOf } = await import('../js/ui/residentarchive.js');
const { pieceCard } = await import('../js/ui/ownedarchive.js');

const railed = normalizeVariant({ family: 'housing', fp: '1x2', h: 2, seed: 99, mask: 0b0101, roof: false, xp: 1 });

test('a saved design records family, footprint, look seed and which faces accept neighbours, never a quirk', () => {
  const design = designOf(railed);
  assert.deepEqual([design.family, design.fp, design.seed], ['housing', '1x2', 99]);
  for (let side = 0; side < 4; side++) assert.equal(((design.faces >> side) & 1) === 1, sideType({ ...railed, rot: 0 }, side) === 'connector', `side ${side}`);
  assert.equal('quirk' in design, false);
  assert.equal(acceptingFaces({ ...railed, mask: 15 }), 0, 'all facade, nothing joins');
});

test('a skin fits only the same family and footprint; ports and function stay the piece\'s, the faces may change', () => {
  const design = { ...designOf(normalizeVariant({ family: 'housing', fp: '1x2', h: 1, seed: 7, mask: 0b1111, roof: false })) };
  const skinned = applySkin(railed, design);
  assert.equal(skinned.seed, 7, 'the look comes from the design');
  assert.equal(skinned.xp, railed.xp, 'extra ports stay the piece\'s');
  assert.deepEqual([skinned.family, skinned.fp, skinned.h], [railed.family, railed.fp, railed.h]);
  assert.equal(acceptingFaces(skinned), design.faces, 'the skin sets which faces accept neighbours');
  assert.equal(applySkin(railed, { ...design, fp: '2x2' }), null);
  assert.equal(applySkin(railed, { ...design, family: 'studio' }), null);
});

test('owned pieces: a plain variant to show, quirks off while the chance is 0, perks with sizes', () => {
  const variant = pieceVariant({ family: 'clinic', fp: '1x1', seed: 5 });
  assert.deepEqual([variant.family, variant.fp, variant.h, variant.seed], ['clinic', '1x1', FAMILIES.clinic.minStories, 5]);
  assert.equal(pieceVariant({ family: 'nope', fp: '1x1' }), null);
  assert.equal(PIECE_QUIRK_CHANCE, 0);
  const rng = makeRng(3);
  for (let index = 0; index < 50; index++) assert.equal(rollQuirk(rng), null);
  assert.equal(quirkOf({ quirk: 'patched' }), 'patched');
  assert.equal(quirkOf({ quirk: 'made-up' }), null);
  assert.deepEqual(cleanPerk({ type: 'rent', size: 2, extra: 1 }), { type: 'rent', size: 2 });
  assert.equal(cleanPerk({ type: 'rent', size: 0 }), null);
  assert.equal(perkSize({ type: 'rent', size: 3 }, 'rent'), 3);
  assert.equal(perkSize({ type: 'rent', size: 3 }, 'upkeep'), 0);
  assert.equal(pieceRarity({ rarity: 'gold' }), 'common');
});

test('offer maths: base by rarity plus the happiness bonus, times the over-par step', () => {
  for (const [from, value] of OVER_PAR_MULTIPLIER) assert.equal(overParMultiplier(from), value, `${from}%`);
  assert.equal(overParMultiplier(99), OVER_PAR_MULTIPLIER.find(([from]) => from === 75)[1]);
  const maths = offerChance('landmark', HAPPY_SEGMENTS, 100);
  assert.deepEqual([maths.base, maths.bonus, maths.multiplier], [OFFER_BASE.landmark, OFFER_HAPPY_BONUS[HAPPY_SEGMENTS], 1]);
  assert.equal(maths.chance, OFFER_BASE.landmark + OFFER_HAPPY_BONUS[HAPPY_SEGMENTS]);
  assert.equal(offerChance('rare', 99, 500).chance <= 1, true);
  assert.equal(deliveryChance(100).chance, DELIVERY_CHANCE);
});

test('Delivery contents: any listed family, a footprint it has, one of the four rarities', () => {
  const rng = makeRng(11);
  for (let index = 0; index < 300; index++) {
    const contents = rollDeliveryContents(rng);
    assert.ok(DELIVERY_FAMILIES.includes(contents.family));
    assert.ok(FAMILIES[contents.family].footprints.includes(contents.fp));
    assert.ok(['common', 'rare', 'landmark', 'exotic'].includes(contents.rarity));
  }
  for (const family of DELIVERY_FAMILIES) assert.ok(FAMILIES[family], family);
});

const residents = [{ id: 'r1', name: 'Ada Vance', looks: 1, rarity: 'rare' }, { id: 'r2', name: 'Bo Lind', looks: 2 }];

test('the browser view hides temperaments and Delivery contents, and an expired reward says so', () => {
  const rolls = rollRewards({ residents, happiness: { r1: 5, r2: 0 }, percent: 110, seed: 4 });
  const view = rewardView(rolls, { date: '2026-12-04', expires: 1000, now: 999 });
  assert.equal(view.residents.some((row) => 'temperament' in row), false);
  assert.equal('contents' in view.delivery, false);
  assert.equal(view.expired, false);
  assert.equal(rewardView(rolls, { date: '2026-12-04', expires: 1000, now: 1000 }).expired, true);
  assert.equal(rewardView(rolls, { date: '2026-12-04', expires: 1000, picked: 'r1', now: 5000 }).expired, false, 'a made pick never reads as expired');
});

test('the results reward shows each resident\'s maths and roll, then one pick among the wins', async () => {
  const reward = { date: '2026-12-04', expires: 1, picked: null, expired: false, residents: [
    { id: 'r1', name: 'Ada Vance', rarity: 'rare', base: 0.07, bonus: 0.1, multiplier: 1.25, chance: 0.2125, roll: 0.1, offered: true },
    { id: 'r2', name: 'Bo Lind', rarity: 'common', base: 0.1, bonus: 0, multiplier: 1.25, chance: 0.125, roll: 0.9, offered: false },
  ], delivery: { base: 0.2, multiplier: 1.25, chance: 0.25, roll: 0.01, won: true }, choices: ['r1', DELIVERY_CHOICE] };
  const section = document.createElement('section');
  const picks = [];
  renderReward(section, reward, { nameOf: (id) => reward.residents.find((row) => row.id === id).name, onPick: async (choice) => (picks.push(choice), { ok: true }) });
  const rows = section.querySelectorAll('.reward-row');
  assert.equal(rows.length, 3, 'two residents and the Delivery');
  assert.equal(rows[0].querySelector('.reward-maths').textContent, offerMaths(reward.residents[0]));
  assert.equal(offerMaths(reward.residents[0]), 'Base 7% + happiness 10%, times x1.25 = 21.3%');
  assert.equal(rows[0].querySelector('.reward-verdict').textContent, COPY.rewardOffer);
  assert.equal(rows[1].querySelector('.reward-verdict').textContent, COPY.rewardNoOffer);
  const buttons = section.querySelectorAll('.reward-take');
  assert.deepEqual(buttons.map((button) => button.dataset.choice), ['r1', DELIVERY_CHOICE]);
  buttons[1].click();
  await settle();
  assert.deepEqual(picks, [DELIVERY_CHOICE]);
  assert.equal(section.querySelector('.reward-status').textContent, COPY.rewardTakenDelivery);
  assert.equal(buttons[0].hidden, true, 'the other choice is gone');
  renderReward(section, { ...reward, choices: [] }, { nameOf: () => '', onPick: async () => ({ ok: true }) });
  assert.equal(section.querySelector('.reward-status').textContent, COPY.rewardNone);
});

test('the Delivery name lives in one place in the copy', () => {
  const source = readFileSync(new URL('../js/ui/copy.js', import.meta.url), 'utf8');
  // The word inside a string, not in a key or the constant's name
  const lines = source.split('\n').filter((line) => /(['"`])[^'"`]*\bDeliver(y|ies)\b[^'"`]*\1/.test(line));
  assert.equal(lines.length, 2, lines.join('\n'));
  assert.equal(COPY.deliveryName, COPY.deliveryCard);
  assert.ok(COPY.rewardTakeDelivery.includes(COPY.deliveryName));
});

test('notice to vacate: a test card can carry it, and it covers at most 30% of the office stamp', () => {
  for (let turn = NOTICE_TURN_DEG[0]; turn <= NOTICE_TURN_DEG[1]; turn++) {
    for (const rise of NOTICE_RISE) assert.ok(noticeCover(turn, rise) <= 0.3, `turn ${turn} rise ${rise}: ${noticeCover(turn, rise)}`);
  }
  assert.ok(noticeCover() > 0, 'it does overlap');
  const spot = noticeSpot(77);
  assert.ok(spot.splats.length >= 6 && spot.blots.length > 0, 'ink drops and pools');
  assert.deepEqual(noticeSpot(77), spot, 'the same on every load');
  const record = { v: 1, id: 'p1', name: 'Ada Vance', sex: 'F', looks: 77, needs: ['water'], wants: [], hates: [], dream: null, start: null, home: null };
  const body = document.createElement('div');
  renderResidentCard(body, record, { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }), notice: true, perk: { type: 'rent', size: 2 } });
  const card = body.querySelector('.resident-id');
  assert.equal(card.dataset.notice, 'true');
  const [office, notice] = [...card.children].slice(-2);
  assert.equal(office.getAttribute('class'), 'rid-stamp', 'the office stamp stays under it');
  assert.equal(notice.getAttribute('class'), 'rid-notice');
  const text = (element) => [element, ...element.children.flatMap((child) => [child, ...child.children])].find((entry) => entry.getAttribute && entry.getAttribute('class') === 'rid-notice-text');
  assert.equal(text(notice).textContent, COPY.noticeStamp);
  assert.equal(body.querySelector('.id-card-perk').textContent, 'Rent +2');
  const plain = document.createElement('div');
  renderResidentCard(plain, record, { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }) });
  assert.equal([...plain.querySelector('.resident-id').children].some((child) => child.getAttribute && child.getAttribute('class') === 'rid-notice'), false, 'nothing gives notice by default');
});

test('puzzle resident cards show rarity in its colour, Commons plain', () => {
  const list = document.createElement('ul');
  const records = [residentRecord({ ...residents[0], needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null }, null), residentRecord({ ...residents[1], needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null }, null)];
  renderResidentCards(list, records, { evaluationOf: () => null, portrait: () => '', nameOf: (id) => id, onPress: () => {} });
  const [rare, common] = list.children;
  assert.equal(rare.dataset.rarity, 'rare');
  assert.equal(rare.querySelector('.rarity-tag').textContent, COPY.rarityNames.rare);
  assert.equal(common.dataset.rarity, 'common');
  assert.equal(common.querySelector('.rarity-tag'), null);
});

test('Daily copies on a device are not visitors; owned pieces show family, rarity and footprint', () => {
  const base = { v: 1, id: 'r1', name: 'A', looks: 1, needs: [], wants: [], hates: [], dream: null, start: null, home: null };
  const kept = visitorsOf([{ ...base, source: 'daily' }, { ...base, looks: 2 }, { ...base, looks: 3, source: 'infinite' }, { ...base, looks: 4, source: 'sandbox' }]);
  assert.deepEqual(kept.map((record) => record.looks), [3, 4]);
  const card = pieceCard({ id: 3, family: 'clinic', fp: '1x2', rarity: 'landmark', seed: 1, quirk: null }, () => {});
  assert.equal(card.dataset.rarity, 'landmark');
  assert.equal(card.querySelector('.card-name').textContent, FAMILIES.clinic.label);
});

test('the submit sends each resident\'s meter segments', () => {
  const report = { evaluations: [{ id: 'r1', home: null, wants: [], hates: [], dream: null, happy: false }, { id: 'r2', home: 3, wants: [{ met: true }], hates: [], dream: null, happy: true }] };
  assert.deepEqual(happinessOf(report), { r1: 0, r2: HAPPY_SEGMENTS });
});
