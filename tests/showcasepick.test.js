import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, settle } from './fakedom.js';
import { initialPicks, togglePick, slotOf, pickerColumns, pickerPages, PICKER_ROWS } from '../js/ui/showcasepick.js';
import { orderBadges } from '../server/src/stats.js';
import { COPY } from '../js/ui/copy.js';

installFakeDom();
const { setupProfilePage } = await import('../js/ui/profilepage.js');

const BADGE_IDS = ['home-makeover', 'sticker-bag', 'creator', 'groundbreaker', 'high-ground', 'player-one', 'first-light'];
const newest = BADGE_IDS.map((id, index) => ({ id, name: id, description: '', art: id, colour: '#333', style: 'stamp', granted: 100 - index }));

// Ken, Run M8: earning a badge never changes the picks or their order
test('a new badge never changes the picked showcase; the newest three only when nothing is picked', () => {
  const picks = ['sticker-bag', 'groundbreaker', 'creator'];
  const before = orderBadges(newest.slice(1), picks).filter((badge) => badge.showcase).map((badge) => [badge.id, badge.pick]);
  const after = orderBadges(newest, picks).filter((badge) => badge.showcase).map((badge) => [badge.id, badge.pick]);
  assert.deepEqual(before, [['sticker-bag', 1], ['groundbreaker', 2], ['creator', 3]]);
  assert.deepEqual(after, before, 'Home Makeover is not picked');
  // Picks the account no longer shows never fall back to the newest three
  assert.deepEqual(orderBadges(newest, ['gone-badge']).filter((badge) => badge.showcase), []);
  assert.deepEqual(orderBadges(newest, ['gone-badge', 'creator']).filter((badge) => badge.showcase).map((badge) => [badge.id, badge.pick]), [['creator', 1]]);
  // None picked: the newest three, with no pick numbers
  for (const none of [null, []]) {
    const shown = orderBadges(newest, none).filter((badge) => badge.showcase);
    assert.deepEqual(shown.map((badge) => badge.id), BADGE_IDS.slice(0, 3));
    assert.ok(shown.every((badge) => badge.pick === undefined));
  }
});

test('pick order: unticking moves the later ones up, the next tick takes the next free slot, at most three', () => {
  let chosen = ['b', 'a', 'c'];
  assert.deepEqual(togglePick(chosen, 'd', 3), chosen, 'full');
  chosen = togglePick(chosen, 'b', 3);
  assert.deepEqual(chosen, ['a', 'c']);
  assert.equal(slotOf(chosen, 'c'), 2);
  chosen = togglePick(chosen, 'b', 3);
  assert.deepEqual(chosen, ['a', 'c', 'b'], 'a re-ticked badge goes to the end');
  assert.equal(slotOf(chosen, 'z'), 0);
  assert.deepEqual(initialPicks([{ id: 'x', pick: 2 }, { id: 'y' }, { id: 'z', pick: 1, showcase: true }, { id: 'w', showcase: true }]), ['z', 'x'], 'never the default three');
});

test('five badges a column, new columns to the right, pages of whole columns', () => {
  assert.equal(PICKER_ROWS, 5);
  assert.deepEqual(pickerColumns(BADGE_IDS).map((column) => column.length), [5, 2]);
  assert.deepEqual(pickerColumns(Array.from({ length: 12 })).map((column) => column.length), [5, 5, 2]);
  assert.deepEqual(pickerPages(3, 3), [[0, 1, 2]]);
  assert.deepEqual(pickerPages(3, 2), [[0, 1], [2]]);
  assert.deepEqual(pickerPages(5, 1), [[0], [1], [2], [3], [4]]);
  assert.deepEqual(pickerPages(0, 2), [[]]);
});

test('Choose showcase: columns of five, slot numbers on the picked boxes, the order sent as picked', async () => {
  const picks = ['groundbreaker', 'sticker-bag'];
  const profile = { username: 'Ken', playerId: '#000-002', joined: '2026-11-29', avatar: null, badges: orderBadges(newest, picks), stats: { streak: 0, bestStreak: 0, wins: 0, played: 0, average: null, best: null }, lastDaily: null, recent: [] };
  let sent = null;
  const reply = (data) => Promise.resolve({ ok: true, data });
  const api = { user: () => ({ playerId: '#000-002' }), onChange: () => {}, profile: () => reply(profile), setShowcase: (ids) => { sent = ids; return reply({ ok: true }); }, owned: () => reply({ residents: [] }) };
  const page = document.createElement('section');
  document.body.append(page);
  const sheet = setupProfilePage(api, { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  [...page.querySelectorAll('.sheet-own-row button')].find((button) => button.textContent === COPY.profileChooseShowcase).click();
  const columns = page.querySelectorAll('.showcase-column');
  assert.deepEqual(columns.map((column) => column.querySelectorAll('.showcase-choice').length), [5, 2]);
  const numbers = () => Object.fromEntries(page.querySelectorAll('.showcase-choice').map((label) => [label.querySelector('input').value, label.querySelector('.pick-box').textContent]));
  assert.deepEqual(numbers(), { 'groundbreaker': '1', 'sticker-bag': '2', 'home-makeover': '', 'creator': '', 'high-ground': '', 'player-one': '', 'first-light': '' });
  const box = (id) => page.querySelectorAll('.showcase-choice input').find((input) => input.value === id);
  const tick = (id) => { box(id).checked = !box(id).checked; box(id).dispatch('change'); };
  tick('creator');
  assert.equal(numbers().creator, '3');
  assert.equal(box('first-light').disabled, true, 'three picked: the rest wait');
  tick('groundbreaker');
  assert.deepEqual([numbers()['sticker-bag'], numbers().creator, numbers().groundbreaker], ['1', '2', ''], 'later picks move up');
  tick('first-light');
  assert.equal(numbers()['first-light'], '3', 'the next tick takes the next free slot');
  page.querySelectorAll('.showcase-tool button').find((button) => button.type === 'submit').click();
  await settle();
  assert.deepEqual(sent, ['sticker-bag', 'creator', 'first-light']);
  page.remove();
});

test('the picker pages columns with arrows only when they do not fit, and badges never select text when dragged', () => {
  const source = readFileSync(new URL('../js/ui/profilepage.js', import.meta.url), 'utf8');
  assert.match(source, /back\.hidden = next\.hidden = pages\.length < 2;/);
  const css = readFileSync(new URL('../css/profile.css', import.meta.url), 'utf8');
  assert.match(css, /\.badge-art \{[^}]*user-select: none;/);
  assert.match(css, /\.badge-art \*, \.badge-viewer-stage, \.badge-scrap \{ user-select: none; -webkit-user-select: none; \}/);
  assert.ok(COPY.profileShowcaseBack && COPY.profileShowcaseNext);
});
