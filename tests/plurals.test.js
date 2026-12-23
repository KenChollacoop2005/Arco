import test from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../js/ui/copy.js';
import { pickCounts } from '../js/ui/plural.js';

// Trait, perk and card copy with numbers in it
const GROUPS = ['traits', 'traitDetails', 'perkUp', 'perkValues', 'moduleFunctionLines', 'serviceUnmet', 'needsWords', 'amenityLine', 'amenityShort', 'amenityRange', 'amenityFunctionLines', 'plotLikedBy'];
const NOUNS = [['seed slot', 'seed slots'], ['cell', 'cells'], ['step', 'steps'], ['home', 'homes'], ['floor', 'floors'], ['resident', 'residents'], ['Brick', 'Bricks'], ['bend', 'bends'], ['line', 'lines'], ['ward', 'wards'], ['kind', 'kinds'], ['rarity', 'rarities'], ['person', 'people'], ['parcel', 'parcels']];
const ADJECTIVES = '(?:(?:more|less|free|different|unopened|extra|Permit Delivery) )*';

const stringsOf = (value, path) => (typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, each]) => stringsOf(each, `${path}.${key}`)) : []);
const filled = (template, number) => pickCounts(template, () => number).replace(/\{(\w+)\}/g, () => String(number));

// Ken, Run M4: "1 seed slot", "2 seed slots"; "1 cell", "3 cells"
test('every trait, perk and card line with a number before a noun reads right for 1 and for 2', () => {
  let counted = 0;
  for (const [path, template] of GROUPS.flatMap((group) => stringsOf(COPY[group], group))) {
    if (!/\{\w+\}/.test(template)) continue;
    const one = filled(template, 1);
    const two = filled(template, 2);
    for (const [singular, plural] of NOUNS) {
      assert.doesNotMatch(one, new RegExp(`(^|[^\\d.])\\+?1 ${ADJECTIVES}${plural}\\b`), `${path} with 1: "${one}"`);
      assert.doesNotMatch(two, new RegExp(`(^|[^\\d.])\\+?2 ${ADJECTIVES}${singular}\\b(?!s)`), `${path} with 2: "${two}"`);
    }
    if (/\{\w+\|/.test(template)) counted++;
  }
  assert.ok(counted > 50, `${counted} lines carry a count word`);
});

test('a count word follows the number it names, whatever the text around it', () => {
  assert.equal(pickCounts('{slots} {slots|seed slot|seed slots}', () => 1), '{slots} seed slot');
  assert.equal(pickCounts('{slots} {slots|seed slot|seed slots}', () => 2), '{slots} seed slots');
  assert.equal(pickCounts('{reach} {reach|cell|cells}', () => '+1'), '{reach} cell');
  assert.equal(pickCounts('{reach} {reach|cell|cells}', () => 1.5), '{reach} cells');
  assert.equal(pickCounts('{reach} {reach|cell|cells}', () => undefined), '{reach} {reach|cell|cells}');
});
