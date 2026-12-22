import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { residentSpec, collectedText } from '../js/core/residentcard.js';
import { figureParams, HEAD_SIZES } from '../js/core/figure.js';
import { FIGURE_HEIGHT_M } from '../js/config.js';
import { signedWords, SIGN_FONTS, SIGN_FORMS, SIGN_ENDINGS } from '../js/core/signature.js';
import { residentId, residentNumber, signaturePath, signatureHand, stampSpot, machineLine, ID_MRZ_LENGTH, STAMP_TURN_DEG, STAMP_SPOT_X, STAMP_SPOT_Y, SIGN_INKS } from '../js/core/residentid.js';
import { sexOfName } from '../js/core/names.js';
import { parseResident, residentRecord } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';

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

const record = { v: 1, id: 'p1', name: 'Ada Vance', sex: 'F', looks: 77, needs: ['water'], wants: [{ id: 'view' }], hates: [], dream: null, start: null, home: null };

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
  assert.equal(card.querySelector('.rid-sex .rid-label').textContent, COPY.idSex);
  assert.equal(card.querySelector('.rid-sex dd').textContent, 'F');
  assert.ok(card.querySelector('.rid-photo .sheet-portrait img'), 'photo framed as the profile avatar');
  assert.equal(card.querySelector('.rid-photo [class="rid-stamp"]'), null, 'Ken, Run E2: the stamp left the photo');
  assert.equal([...card.children].at(-1).getAttribute('class'), 'rid-stamp', 'stamp sits in the card corner');
  assert.ok(card.querySelector('.rid-band .rid-band-holo'), 'band with the shimmer hook');
  assert.equal(card.dataset.holo, undefined, 'no shimmer on Common');
  assert.equal(card.querySelector('[class="rid-signature"] path').getAttribute('d'), signaturePath('Ada Vance', 77).d);
  assert.equal(card.querySelector('.rid-mrz').textContent, machineLine('Ada Vance', residentNumber(77)));
  const hand = signaturePath('Ada Vance', 77).hand;
  assert.equal(card.querySelector('[class="rid-signature"] path').getAttribute('stroke'), SIGN_INKS[hand.ink]);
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
  for (let looks = 1; looks < 400; looks += 3) {
    const spot = stampSpot(looks);
    assert.ok(spot.turn >= STAMP_TURN_DEG[0] && spot.turn <= STAMP_TURN_DEG[1]);
    assert.ok(spot.x >= STAMP_SPOT_X[0] && spot.x <= STAMP_SPOT_X[1], `x ${spot.x}`);
    assert.ok(spot.y >= STAMP_SPOT_Y[0] && spot.y <= STAMP_SPOT_Y[1], `inside the corner, y ${spot.y}`);
  }
  for (let looks = 1; looks < 300; looks += 11) {
    const { d, box } = signaturePath('Mia Svoboda', looks);
    const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
    for (let index = 0; index < numbers.length; index += 2) {
      assert.ok(numbers[index] >= box[0] - 3 && numbers[index] <= box[0] + box[2] + 3, `x ${numbers[index]}`);
      assert.ok(numbers[index + 1] >= box[1] - 3 && numbers[index + 1] <= box[1] + box[3] + 3, `y ${numbers[index + 1]}`);
    }
  }
});

// Ken, Dec 1: the machine line carries the same number as the card head, nothing after it
test('the machine line reads like a passport line and ends on the card number', () => {
  const line = machineLine('Kate Harris', 'RES-2612-04K7');
  assert.equal(line, '<<HARRIS<<KATE<<<<RES261204K7<<<<<<<');
  assert.equal(line.length, ID_MRZ_LENGTH);
  assert.equal(machineLine('Zoë Vanderwaal-Okonkwo', 'RES-0001-AAAA').slice(0, 21), '<<VANDERWAAL<OKONKWO<');
  const long = machineLine('Bartholomew Alexander Vanderwaal-Okonkwo', 'RES-0001-AAAA');
  assert.equal(long.length, ID_MRZ_LENGTH);
  assert.ok(long.endsWith('RES0001AAAA'), 'the number is never cut and nothing follows it');
  assert.match(long, /^[A-Z0-9<]+$/);
  for (let looks = 1; looks < 200; looks += 7) {
    const id = residentId({ name: 'Ada Vance', looks }, 'common');
    const code = id.number.replace(/-/g, '');
    assert.equal(id.machine.replace(/<+$/, '').slice(-code.length), code);
    assert.equal(code.slice(3).length, 8, 'the same 8 character id');
  }
});

// Ken, Dec 1: two residents never sign in the same hand
test('signatures vary per resident in lean, size, spacing, joins, form, ending and ink', () => {
  const names = ['Kate Harris', 'Ada Vance', 'Chen Mei', 'Omar Haddad', 'Lucy Brooks', 'Erik Dahl', 'Mia Svoboda', 'Ken', 'Sato Yui', 'John Smith'];
  const hands = [];
  for (const [index, name] of names.entries()) for (let looks = 1; looks <= 6; looks++) hands.push(signatureHand(name, looks * 97 + index));
  const seen = (key) => new Set(hands.map((hand) => hand[key]));
  for (const key of ['joined', 'angular', 'form', 'ending', 'ink']) assert.ok(seen(key).size > 1, `${key} varies`);
  assert.deepEqual([...seen('ink')].sort(), Object.keys(SIGN_INKS).sort());
  assert.ok(hands.some((hand) => hand.slant < 0) && hands.some((hand) => hand.slant > 0.3), 'back and forward leans');
  const discrete = ['joined', 'angular', 'form', 'ending', 'ink'];
  const near = (a, b) => discrete.every((key) => a[key] === b[key]) && Math.abs(a.slant - b.slant) < 0.05 && Math.abs(a.size - b.size) < 0.05 && Math.abs(a.spacing - b.spacing) < 0.05;
  for (let a = 0; a < hands.length; a++) for (let b = a + 1; b < hands.length; b++) assert.ok(!near(hands[a], hands[b]), `hands ${a} and ${b}`);
  // 200 residents show every name form, initials included
  const forms = new Set();
  for (let looks = 1; looks <= 200; looks++) forms.add(signaturePath(names[looks % names.length], looks * 31).hand.form);
  assert.deepEqual([...forms].sort(), Object.keys(SIGN_FORMS).sort(), 'every name form appears');
  assert.ok(forms.has('initials'), 'some hands sign with initials');
});

// Ken, Dec 1: sex as the name was picked; older records back-fill from the first name
test('the ID card sex comes from the name pools and back-fills older records', () => {
  assert.deepEqual(['Kate Harris', 'John Smith', 'Chen Mei', 'Sato Haruto', 'Ken', 'Martin Lopez'].map(sexOfName), ['F', 'M', 'F', 'M', 'X', 'M']);
  const saved = residentRecord(rollResident(5, 'r1'));
  assert.equal(saved.sex, sexOfName(saved.name), 'set from the picked name');
  const old = { ...saved };
  delete old.sex;
  assert.equal(parseResident(old).sex, sexOfName(saved.name));
  assert.equal(parseResident({ ...saved, sex: 'X' }).sex, 'X', 'a stored sex is kept');
});

// Ken, Run E2: real names in a seeded hand, the same every time
test('signatures write the name in a seeded form, trail off, and press harder on downstrokes', () => {
  assert.deepEqual(signedWords('Ken Chollacoop', 'full'), ['Ken', 'Chollacoop']);
  assert.deepEqual(signedWords('Ken Chollacoop', 'initialSurname'), ['K.', 'Chollacoop']);
  assert.deepEqual(signedWords('Ken Chollacoop', 'firstInitial'), ['Ken', 'C.']);
  assert.deepEqual(signedWords('Ken Chollacoop', 'initials'), ['K.C.']);
  assert.deepEqual(signedWords('Ken Chollacoop', 'first'), ['Ken']);
  assert.deepEqual(signedWords('Zoë Dahl', 'full'), ['Zoe', 'Dahl'], 'accents dropped for the pen');
  const names = ['Kate Harris', 'Ada Vance', 'Chen Mei', 'Omar Haddad', 'Lucy Brooks', 'Erik Dahl', 'Mia Svoboda', 'Sato Yui'];
  const all = [];
  for (const name of names) for (let looks = 1; looks <= 25; looks++) all.push(signaturePath(name, looks));
  assert.deepEqual(signaturePath('Kate Harris', 2612), signaturePath('Kate Harris', 2612));
  const seen = (key) => new Set(all.map((entry) => entry.hand[key]));
  for (const key of ['font', 'form', 'capital', 'ending', 'joined']) assert.ok(seen(key).size > 1, `${key} varies`);
  assert.deepEqual([...seen('font')].sort(), Object.keys(SIGN_FONTS).sort());
  assert.deepEqual([...seen('form')].sort(), Object.keys(SIGN_FORMS).sort());
  assert.deepEqual([...seen('ending')].sort(), Object.keys(SIGN_ENDINGS).sort());
  for (const entry of all) {
    assert.ok(entry.press.length > 0, 'some downstrokes press harder');
    assert.ok(entry.box[2] > 0 && entry.box[3] > 0);
  }
  const hand = signaturePath('Ada Vance', 77).hand;
  assert.ok(hand.pressure > 0 && hand.wobble > 0);
});

// Ken, Run E5: Infinite residents get a green Visitor stamp; Daily keeps Admitted
test('the stamp reads Visitor for Infinite residents and Admitted for Daily ones', () => {
  const stampOf = (source) => {
    const body = document.createElement('div');
    renderResidentCard(body, { ...record, source }, { nameOf: (id) => id, equipped: () => false, equip: () => Promise.resolve({ ok: true }) });
    return body.querySelector('[class="rid-stamp"]');
  };
  const visitor = stampOf('infinite');
  assert.equal(visitor.getAttribute('data-stamp'), 'visitor');
  assert.equal(visitor.querySelector('[class="rid-stamp-centre"]').textContent, COPY.idStampVisitor);
  const admitted = stampOf('daily');
  assert.equal(admitted.getAttribute('data-stamp'), 'admitted');
  assert.equal(admitted.querySelector('[class="rid-stamp-centre"]').textContent, COPY.idStampCentre);
});

// Ken, Run E5: the signature area is fixed, so no signature changes the card height
test('every signature fits the fixed signature area', () => {
  for (let index = 0; index < 400; index++) {
    const resident = rollResident(index * 7919 + 13, `r${index}`);
    const body = document.createElement('div');
    renderResidentCard(body, residentRecord(resident), { nameOf: (id) => id, equipped: () => false, equip: () => Promise.resolve({ ok: true }) });
    const sign = body.querySelector('.rid-sign');
    const area = parseFloat(sign.style['--rid-sign-height']);
    const svg = body.querySelector('[class="rid-signature"]');
    assert.ok(Number(svg.getAttribute('height')) <= area, `${resident.name} ${svg.getAttribute('height')} > ${area}`);
  }
});

test('signatures: print hands never trail into a scrawl, and a scrawl is looped cursive, never a flat wave', async () => {
  const { scrawl, scrawlSpan, legibleCount, SCRAWL_MIN_SPAN } = await import('../js/core/signature.js');
  const { makeRng } = await import('../js/core/rng.js');
  for (let seed = 1; seed <= 200; seed++) assert.equal(legibleCount(makeRng(seed), 'Smith', 'print'), 5, 'print keeps every letter');
  let loops = 0;
  for (let seed = 1; seed <= 300; seed++) {
    for (const [letters, angular] of [['mith', false], ['a', false], ['ona', true], ['ely', false]]) {
      const points = scrawl(makeRng(seed), letters, [0, 0], angular);
      assert.ok(scrawlSpan(points) >= SCRAWL_MIN_SPAN - 1e-9, `${letters} ${seed}: span ${scrawlSpan(points)}`);
      assert.ok(points.at(-1)[1] < 0, 'the exit rises, never a flat tail');
      const ups = points.filter((point, index) => index > 0 && point[1] < points[index - 1][1]).length;
      assert.ok(ups >= 2, 'at least two strokes up: more than one wave');
      if (points.some((point, index) => index > 0 && point[0] < points[index - 1][0])) loops++;
    }
  }
  assert.ok(loops > 300, `loops drawn back on themselves in ${loops} of 1200`);
});

test('a perk roll reads as a value on its catalogue range, with a band, and a one-value range reads fixed', async () => {
  const { perkRolls } = await import('../js/ui/perktext.js');
  const { perkRange } = await import('../js/core/perks.js');
  const [roll] = perkRolls({ id: 'appraiser', values: { odds: 16 } }, 'rare');
  assert.deepEqual([roll.low, roll.high], perkRange('appraiser', 'odds', 'rare').slice(0, 2));
  // Ken, Run F3: the range shown is the step-snapped one the roll comes from
  assert.equal(roll.text, 'Rolled 16 (range 15 to 22) · low roll');
  assert.equal(perkRolls({ id: 'appraiser', values: { odds: 22 } }, 'rare')[0].band, 'high');
  const [fixed] = perkRolls({ id: 'hydrologist', values: { climb: 1 } }, 'rare');
  assert.deepEqual([fixed.band, fixed.text], ['fixed', 'Fixed at 1']);
});
