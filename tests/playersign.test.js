import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { signatureWords, signatureLetters, signatureChoices, signatureFromChoice, templateOdds, cleanChoice, needsSignature, playerMark, SIGN_TEMPLATES, SIGN_CHOICES } from '../js/core/playersign.js';
import { playerSignature } from '../js/core/signature.js';

installFakeDom();
const { openSignaturePicker } = await import('../js/ui/signpicker.js');
const { COPY } = await import('../js/ui/copy.js');

const NAMES = ['Ken', 'sadly', 'yamyam', 'RatKing', 'KinTheCoconut', 'Mo', 'q', 'ZZ', 'x_9_y', '1234', '__a__', 'Bob_the_builder99', 'Alexandria', 'qwerty', 'O_o', 'LongUsernameHere20', 'abc123def', 'Zoe-Lynn', 'MaryJane', 'tt']; // short, long, digits, underscores, marks
const ROLLS = 12; // rolls per name
const DOT_MAX = 1.5; // a dot's longest length, signature units
const CROSS_MAX = 8; // a t or F bar's longest length, signature units
const UNDERLINE_SHARE = 0.3; // an underline spans at least this share of the pen's width

const lengthOf = (points) => points.reduce((sum, point, index) => (index ? sum + Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) : 0), 0);
const span = (points, axis) => [Math.min(...points.map((point) => point[axis])), Math.max(...points.map((point) => point[axis]))];

test('signature letters: letters only, digits, underscores and marks split words, inner capitals start one', () => {
  assert.deepEqual(signatureWords('Bob_the_builder99'), ['Bob', 'the', 'builder']);
  assert.deepEqual(signatureWords('KinTheCoconut'), ['Kin', 'The', 'Coconut']);
  assert.deepEqual(signatureWords('abc123def'), ['abc', 'def']);
  assert.deepEqual(signatureWords('yamyam'), ['yamyam']);
  for (const name of NAMES) assert.match(signatureLetters(name), /^[A-Za-z]+( [A-Za-z]+)*$/, name);
});

test('three cards from three different templates, every roll, and the same roll gives the same cards', () => {
  for (const name of NAMES) {
    for (let roll = 0; roll < ROLLS; roll++) {
      const choices = signatureChoices(name, roll);
      assert.equal(choices.length, SIGN_CHOICES, name);
      assert.equal(new Set(choices.map((choice) => choice.t)).size, SIGN_CHOICES, `${name} roll ${roll}`);
      for (const choice of choices) assert.ok(templateOdds(name)[choice.t] > 0, `${name} ${choice.t} not offered for its length`);
    }
    assert.deepEqual(signatureChoices(name, 5), signatureChoices(name, 5));
  }
});

test('no artefacts: one pen line, dots and bars only on their letters, an underline under the writing', () => {
  for (const name of NAMES) {
    for (let roll = 0; roll < ROLLS; roll++) {
      for (const choice of signatureChoices(name, roll)) {
        const sign = signatureFromChoice(choice);
        const label = `${name} ${choice.t} ${choice.s}`;
        assert.ok(!/NaN|Infinity/.test(sign.strokes.join('')) && sign.box.every(Number.isFinite), `${label} drawable`);
        const pens = sign.parts.filter((part) => part.kind === 'pen');
        assert.equal(pens.length, 1, `${label}: one pen line`);
        assert.ok(pens[0].points.length > 20, `${label}: the pen line writes something`);
        assert.ok(sign.parts.filter((part) => part.kind === 'initial').length <= (choice.t === 'short' ? 1 : 0), `${label}: a second initial only in the short form`);
        assert.ok(sign.parts.filter((part) => part.kind === 'underline').length <= 1, label);
        const written = sign.parts.filter((part) => part.kind === 'pen' || part.kind === 'initial').flatMap((part) => part.points);
        const [left, right] = span(written, 0);
        const [top, bottom] = span(written, 1);
        for (const part of sign.parts) {
          if (part.kind === 'dot') assert.ok(lengthOf(part.points) <= DOT_MAX, `${label}: dot is a dot`);
          if (part.kind === 'dot' || part.kind === 'cross') {
            const [low, high] = span(part.points, 0);
            assert.ok(low >= left - 4 && high <= right + 6 && span(part.points, 1)[0] >= top - 6 && span(part.points, 1)[1] <= bottom + 2, `${label}: ${part.kind} sits on the writing`);
          }
          if (part.kind === 'cross') assert.ok(lengthOf(part.points) <= CROSS_MAX, `${label}: bar is short`);
          if (part.kind === 'underline') {
            const [low, high] = span(part.points, 0);
            assert.ok(high - low >= (right - left) * UNDERLINE_SHARE, `${label}: underline runs under the name`);
            assert.ok(part.points[part.points.length - 1][1] > 0, `${label}: underline ends below the line`);
          }
          assert.ok(['pen', 'initial', 'dot', 'cross', 'underline'].includes(part.kind), `${label}: ${part.kind}`);
        }
      }
    }
  }
});

test('short names lean to big flourishes, long ones to the short form and initial and tail', () => {
  const share = (name, templates) => {
    const picked = Array.from({ length: 200 }, (unused, roll) => signatureChoices(name, roll)[0].t);
    return picked.filter((template) => templates.includes(template)).length / picked.length;
  };
  assert.ok(share('Mo', ['flourish', 'monogram']) > share('KinTheCoconut', ['flourish', 'monogram']));
  assert.ok(share('KinTheCoconut', ['short', 'initialTail']) > share('Mo', ['short', 'initialTail']));
  assert.equal(templateOdds('Ken').short, 0, 'no short form for a short name');
  assert.ok(templateOdds('Alexandria').short > 0);
  const short = signatureFromChoice({ v: 1, t: 'short', s: 9, n: signatureLetters('KinTheCoconut') });
  const kinds = short.parts.map((part) => part.kind).filter((kind) => kind !== 'underline');
  assert.deepEqual(kinds.slice(0, 2), ['pen', 'initial'], '"Kin T."');
  const stop = short.parts.filter((part) => part.kind === 'dot').pop();
  assert.ok(stop.points[0][0] > span(short.parts.find((part) => part.kind === 'initial').points, 0)[1], 'the stop comes after the initial');
  assert.deepEqual(SIGN_TEMPLATES, ['full', 'initialTail', 'initialSquiggle', 'flourish', 'monogram', 'short']);
});

test('a stored choice must match the name; every account but #000-002 is asked; until then the first signature shows', () => {
  const [choice] = signatureChoices('RatKing', 1);
  assert.deepEqual(cleanChoice(choice, 'RatKing'), choice);
  assert.equal(cleanChoice({ ...choice, n: 'Ken' }, 'RatKing'), null);
  assert.equal(cleanChoice({ ...choice, t: 'scribble' }, 'RatKing'), null);
  assert.equal(cleanChoice({ ...choice, s: 1.5 }, 'RatKing'), null);
  assert.equal(needsSignature({ id: 2, signature: null }), false, '#000-002 keeps theirs');
  for (const id of [1, 3, 4, 5, 6]) assert.equal(needsSignature({ id, signature: null }), true, `#${id} is asked`);
  assert.equal(needsSignature({ id: 5, signature: JSON.stringify(choice) }), false);
  assert.deepEqual(playerMark({ name: 'Ken', playerId: '#000-002', signature: null }), playerSignature('Ken', '#000-002'), 'the first signature, unchanged');
  assert.deepEqual(playerMark({ name: 'RatKing', playerId: '#000-004', signature: choice }).strokes, signatureFromChoice(choice).strokes);
});

test('the picker: 3 cards with only the signature, Reroll replaces all 3, choosing asks to confirm, Back returns, Confirm stores it', async () => {
  const saved = [];
  const done = openSignaturePicker({ username: 'RatKing', roll: 4, save: async (choice) => (saved.push(choice), { ok: true }) });
  const cards = () => document.querySelectorAll('.sign-card');
  assert.equal(cards().length, 3);
  assert.deepEqual(cards().map((card) => card.dataset.template), signatureChoices('RatKing', 4).map((choice) => choice.t));
  for (const card of cards()) assert.deepEqual(card.children.map((child) => child.tagName), ['SVG'], 'a card shows only the signature');
  const first = cards().map((card) => card.children[0].children.map((path) => path.getAttribute('d')).join(''));
  document.querySelector('.sign-reroll').click();
  const second = cards().map((card) => card.children[0].children.map((path) => path.getAttribute('d')).join(''));
  assert.equal(cards().length, 3);
  assert.ok(second.every((mark) => !first.includes(mark)), 'all 3 replaced');
  const picked = cards()[1].dataset.template;
  cards()[1].click();
  assert.ok(document.querySelector('.sign-warning').textContent === COPY.signWarning);
  assert.equal(COPY.signWarning, "This signature is yours for good. You can't change it later.");
  document.querySelector('.sign-back').click();
  assert.equal(cards().length, 3, 'Back shows the same 3 cards');
  cards()[1].click();
  document.querySelector('.sign-confirm').click();
  await done;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].t, picked);
  assert.deepEqual(cleanChoice(saved[0], 'RatKing'), saved[0]);
  assert.equal(document.querySelectorAll('.sign-sheet').length, 0, 'closed');
});
