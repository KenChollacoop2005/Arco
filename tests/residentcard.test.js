import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { residentSpec, collectedText } from '../js/core/residentcard.js';
import { figureParams, HEAD_SIZES } from '../js/core/figure.js';
import { FIGURE_HEIGHT_M } from '../js/config.js';
import { residentId, residentNumber, signaturePath, stampSpot, machineLine, checkDigit, ID_MRZ_LENGTH, STAMP_TURN_DEG } from '../js/core/residentid.js';

installFakeDom();
const { renderResidentCard } = await import('../js/ui/residentcard.js');

test('build bars sit inside the generator range for many looks', () => {
  for (let looks = 1; looks < 400; looks += 7) {
    const spec = residentSpec(looks);
    const params = figureParams(looks);
    const [head, height, build] = spec.bars;
    assert.deepEqual([head.min, head.max], [Math.min(...HEAD_SIZES), Math.max(...HEAD_SIZES)]);
    assert.deepEqual([height.min, height.max], FIGURE_HEIGHT_M);
    assert.equal(height.value, params.height);
    for (const entry of spec.bars) assert.ok(entry.share >= 0 && entry.share <= 1, `${entry.key} ${entry.share}`);
    assert.match(spec.clothing, /^#[0-9A-F]{6}$/);
    assert.equal(build.name, params.build);
  }
  assert.equal(collectedText(Date.UTC(2026, 10, 30, 6, 41)), 'NOV 30 2026');
});

const record = { v: 1, id: 'p1', name: 'Ada Vance', looks: 77, needs: ['water'], wants: [{ id: 'view' }], hates: [], dream: null, start: null, home: null };

// Ken, Run D2: the ID card holds who they are; the File holds traits, build and details
test('the ID card shows number, name, issue date, source, class, photo, stamp, signature and machine line; the File the rest', async () => {
  const body = document.createElement('div');
  let avatar = null;
  const equipped = (entry) => avatar === entry.looks;
  const equip = (entry) => {
    avatar = entry.looks;
    return Promise.resolve({ ok: true });
  };
  renderResidentCard(body, { ...record, source: 'infinite' }, { nameOf: (id) => id, equipped, equip });
  const [idColumn, file] = body.querySelector('.resident-pair').children;
  const card = idColumn.querySelector('.resident-id');
  assert.equal(card.querySelector('.rid-heading').textContent, COPY.idHeading);
  assert.equal(card.querySelector('.rid-number').textContent, residentNumber(77));
  assert.equal(card.querySelector('.rid-name dd').textContent, 'Ada Vance');
  assert.match(card.querySelector('.rid-fields').textContent, /NOV 30 2026/);
  assert.match(card.querySelector('.rid-fields').textContent, /Infinite/);
  assert.match(card.querySelector('.rid-fields').textContent, /Common/);
  assert.ok(card.querySelector('.rid-photo .sheet-portrait img'), 'photo framed as the profile avatar');
  assert.ok(card.querySelector('.rid-photo [class="rid-stamp"]'), 'stamp sits on the photo');
  assert.ok(card.querySelector('.rid-band .rid-band-holo'), 'band with the shimmer hook');
  assert.equal(card.dataset.holo, undefined, 'no shimmer on Common');
  assert.equal(card.querySelector('[class="rid-signature"] path').getAttribute('d'), signaturePath('Ada Vance', 77).d);
  assert.equal(card.querySelector('.rid-mrz').textContent, machineLine('Ada Vance', residentNumber(77)));
  assert.equal(card.querySelector('.id-card-bar'), null, 'the ID stays clean');
  assert.equal(file.querySelectorAll('.id-card-bar').length, 3);
  const trait = file.querySelector('.id-card-trait');
  assert.equal(trait.dataset.kind, 'want');
  assert.ok(trait.querySelector('svg'));
  assert.match(file.querySelector('.id-card-hex').textContent, /^#[0-9A-F]{6}$/);
  assert.equal(file.querySelector('.id-card-details summary').textContent, COPY.cardDetails);
  const button = idColumn.querySelector('.id-card-equip');
  assert.equal(button.textContent, COPY.cardEquip);
  button.click();
  await settle();
  assert.equal(avatar, 77);
  assert.equal(button.textContent, 'Equipped');
  assert.equal(button.disabled, true);
  const again = document.createElement('div');
  renderResidentCard(again, { ...record, rarity: 'exotic' }, { nameOf: (id) => id, equipped, equip });
  assert.equal(again.querySelector('.id-card-equip').textContent, 'Equipped', 'the current avatar reads Equipped');
  assert.equal(again.querySelector('.resident-id').dataset.holo, 'true', 'Exotic carries the shimmer hook');
});

test('a resident ID is seeded: the same number, signature, stamp and machine line every time', () => {
  const kate = { name: 'Kate Harris', looks: 2612 };
  assert.deepEqual(residentId(kate, 'common'), residentId({ ...kate }, 'common'));
  assert.match(residentNumber(2612), /^RES-\d{4}-[0-9A-HJ-NP-Z]{4}$/);
  assert.notEqual(residentNumber(2612), residentNumber(2613));
  assert.notEqual(signaturePath('Kate Harris', 2612).d, signaturePath('Kate Harris', 2613).d);
  assert.notEqual(signaturePath('Kate Harris', 2612).d, signaturePath('Kate Harrison', 2612).d);
  assert.deepEqual(stampSpot(2612), stampSpot(2612));
  const spot = stampSpot(2612);
  assert.ok(spot.turn >= STAMP_TURN_DEG[0] && spot.turn <= STAMP_TURN_DEG[1]);
  for (let looks = 1; looks < 300; looks += 11) {
    const { d, box } = signaturePath('Mia Svoboda', looks);
    const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
    for (let index = 0; index < numbers.length; index += 2) {
      assert.ok(numbers[index] >= box[0] - 3 && numbers[index] <= box[0] + box[2] + 3, `x ${numbers[index]}`);
      assert.ok(numbers[index + 1] >= box[1] - 3 && numbers[index + 1] <= box[1] + box[3] + 3, `y ${numbers[index + 1]}`);
    }
  }
});

test('the machine line reads like a passport line, with an ICAO 9303 check digit', () => {
  // ICAO 9303 part 3 worked example: document number L898902C3 has check digit 6
  assert.equal(checkDigit('L898902C3'), '6');
  assert.equal(checkDigit('740812'), '2', 'birth date in the same specimen');
  const line = machineLine('Kate Harris', 'RES-2612-04K7');
  assert.equal(line, '<<HARRIS<<KATE<<<<RES261204K7' + checkDigit('RES261204K7') + '<<<<<<');
  assert.equal(line.length, ID_MRZ_LENGTH);
  assert.equal(machineLine('Zoë Vanderwaal-Okonkwo', 'RES-0001-AAAA').slice(0, 21), '<<VANDERWAAL<OKONKWO<');
  const long = machineLine('Bartholomew Alexander Vanderwaal-Okonkwo', 'RES-0001-AAAA');
  assert.equal(long.length, ID_MRZ_LENGTH);
  assert.ok(long.endsWith('RES0001AAAA' + checkDigit('RES0001AAAA')), 'the number is never cut');
  assert.match(long, /^[A-Z0-9<]+$/);
});
