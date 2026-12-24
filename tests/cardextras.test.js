import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { renderResidentCards, renderResidentDetail } = await import('../js/ui/residentview.js');
const { renderResidentCard } = await import('../js/ui/residentcard.js');
const { createInspector } = await import('../js/ui/inspector.js');
const { perkName, perkLine } = await import('../js/ui/perktext.js');
const { normalizeVariant } = await import('../js/core/catalog.js');

const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
const record = (id, rarity, home = null) => ({ v: 1, id, name: 'Ada Vance', sex: 'F', looks: 77, rarity, needs: ['water'], wants: [], hates: [], dream: null, start: null, home });
const cardsOf = (records, extraOf) => {
  const list = document.createElement('ul');
  renderResidentCards(list, records, { evaluationOf: () => null, portrait: () => '', nameOf: (id) => id, onPress() {}, onDrag: null, extraOf });
  return list.children;
};

// Ken, Run M4: in the Arcology an unhoused resident's rent line reads Unhoused, muted
test('Arcology cards show Unhoused in the rent line of a resident with no home', () => {
  const list = document.createElement('ul');
  const extraOf = (entry) => ({ rent: entry.home !== null ? '+8 Bricks' : null, perks: [] });
  renderResidentCards(list, [record('o1', 'common', 1001), record('o2', 'common')], { evaluationOf: () => null, portrait: () => '', nameOf: (id) => id, onPress() {}, onDrag: null, extraOf, meterShown: false });
  const [housed, unhoused] = list.children;
  assert.equal(housed.querySelector('.card-rent').textContent, 'Rent +8 Bricks');
  assert.ok(!housed.querySelector('.card-rent').className.includes('is-unhoused'));
  assert.equal(unhoused.querySelector('.card-rent').textContent, COPY.residentUnhoused);
  assert.ok(unhoused.querySelector('.card-rent').className.includes('is-unhoused'));
  assert.match(css, /\.card-rent\.is-unhoused \{ opacity: 0\.7; \}/);
});

// Ken, Run F4E: no perk row on tray cards; a perk symbol ends the wants and hates icons, filled when active
test('Arcology tray cards end their icon row with a perk symbol, filled when active, and show the rent of deployed residents only', () => {
  const extraOf = (entry) => ({ rent: entry.home !== null ? '+8 Bricks' : null, perks: [{ id: 'steady', values: { rent: 4 }, active: entry.home !== null, reason: entry.home !== null ? null : 'not-deployed' }] });
  const [housed, waiting] = cardsOf([record('o1', 'common', 1001), record('o2', 'common')], extraOf);
  assert.equal(housed.querySelector('.perk-tags'), null, 'no extra perk row');
  const row = housed.querySelector('.trait-icons');
  const last = row.children[row.children.length - 1];
  assert.ok(last.getAttribute('class').includes('trait-perk'), 'the perk symbol comes last in the row');
  assert.ok(last.getAttribute('class').includes('is-solid'), 'filled while active');
  assert.ok(last.getAttribute('aria-label').startsWith(perkName('steady')));
  assert.equal(housed.querySelector('.card-rent').textContent, 'Rent +8 Bricks');
  assert.equal(waiting.querySelector('.card-rent'), null, 'no rent before deploying');
  const waitingRow = waiting.querySelector('.trait-icons').children;
  const outline = waitingRow[waitingRow.length - 1];
  assert.ok(outline.getAttribute('class').includes('trait-perk') && !outline.getAttribute('class').includes('is-solid'), 'outlined while not active');
  const [daily] = cardsOf([record('r1', 'rare', 1001)], null);
  assert.equal(daily.querySelector('.trait-perk'), null, 'Daily residents have no perks yet');
  assert.equal(daily.querySelector('.card-rent'), null);
});

test('the resident inspector shows rent and a Perk section: name, what it gives with its value, what it needs, and whether it is active and why not', () => {
  const body = document.createElement('div');
  const perks = [
    { id: 'steady', values: { rent: 4 }, active: true, reason: null },
    { id: 'nightowl', values: { rent: 7 }, active: false, reason: 'something-above' },
  ];
  renderResidentDetail(body, record('o1', 'rare', 1001), null, { portrait: () => '', nameOf: (id) => id, extra: { rent: '+12 Bricks', perks } });
  assert.equal(body.querySelector('.resident-rent').textContent, 'Rent +12 Bricks');
  const items = body.querySelectorAll('.perk-detail-item');
  assert.equal(items.length, 2);
  assert.equal(items[0].querySelector('.trait-label').textContent, perkName('steady'));
  assert.equal(items[0].querySelector('.perk-detail-gives').textContent, '+4% rent, at least +1 Brick.', 'Steady line names its floor (Ken, Run M5)');
  assert.equal(items[0].querySelector('.chip').textContent, COPY.perkActive);
  assert.equal(items[0].querySelector('.perk-detail-reason'), null);
  assert.equal(items[1].querySelector('.perk-detail-gives').textContent, '+7% rent.');
  assert.equal(items[1].querySelector('.perk-detail-costs').textContent, COPY.perkDown.nightowl);
  assert.equal(items[1].querySelector('.chip').textContent, COPY.perkOff);
  assert.equal(items[1].querySelector('.perk-detail-reason').textContent, COPY.perkReasons['something-above']);
});

test('the ID card front carries a perk tag per perk; none without perks', () => {
  const body = document.createElement('div');
  renderResidentCard(body, record('p1', 'rare'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }), perks: { perks: [{ id: 'steady', values: { rent: 4 } }], prefers: null } });
  const front = body.querySelector('.resident-id');
  assert.deepEqual(front.querySelectorAll('.perk-tag').map((tag) => tag.textContent), [perkName('steady')]);
  const plain = document.createElement('div');
  renderResidentCard(plain, record('p2', 'common'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }) });
  assert.equal(plain.querySelector('.resident-id .perk-tag'), null);
});

// Ken, round 3: the Skin drawer is the way in, so the action row is Rotate and Return to tray again (was: a Change skin button)
test('the action row has no Change skin button and the inspector head has no skin button', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!html.includes('id="changeSkin"'));
  assert.equal(COPY.arcologySkinButton, undefined);
  assert.ok(!css.includes('#changeSkin'));
  const body = document.createElement('div');
  const variant = { ...normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 5, mask: 15, roof: false }), id: 1000, x: 0, y: 0, z: 0, rot: 0 };
  createInspector(body, 'test.inspector', { fresh: () => true }).render({ structure: { modules: [variant], seed: 's' }, bricks: 9, printOf: () => null, socketsOf: () => null }, variant);
  assert.equal(body.querySelector('.inspector-skin'), null);
});

// Ken, Run F4F: one thick left strip at every tier and no edge all round (was: Rare and up outlined)
test('resident cards: a thick left strip in the rarity colour at every tier, no outline, the tag top left', () => {
  assert.ok(css.includes('.resident-card, .owned-card { --card-strip: var(--rarity-strip);'));
  assert.ok(css.includes(".resident-card[data-rarity='common'] { --rarity-edge: var(--resident-common); }"));
  assert.ok(!/\.resident-card\[data-rarity[^{]*\{[^}]*outline:/.test(css), 'no rarity outline round a resident card');
  assert.ok(css.includes('.resident-card .rarity-tag { position: absolute; z-index: 1; top: 5px;'));
  assert.ok(css.includes('border-left: var(--rarity-strip) solid var(--card-edge);'), 'the File too');
  assert.ok(css.includes('.rid-band { position: absolute; z-index: 1; left: 0; top: 0; bottom: 0; width: var(--rarity-strip);'), 'and the ID');
  const [rare] = cardsOf([record('r1', 'rare')], null);
  assert.equal(rare.dataset.rarity, 'rare');
});

test('the ID card photo is the resident\'s real rarity look, not the plain figure', async () => {
  const { idPhotoFigure } = await import('../js/ui/residentcard.js');
  const { makeResidentFigure } = await import('../js/core/figure.js');
  const { avatarFigure } = await import('../js/core/avatar.js');
  for (const rarity of ['rare', 'landmark', 'exotic']) {
    const photo = idPhotoFigure(record('t1', rarity), rarity);
    assert.deepEqual(photo.figure.parts, makeResidentFigure({ ...record('t1', rarity), rarity }).parts, rarity);
    assert.notDeepEqual(photo.figure.parts, avatarFigure({ looks: 77 }).figure.parts, `${rarity} differs from the plain look`);
  }
  assert.notEqual(idPhotoFigure(record('t1', 'rare'), 'rare').key, idPhotoFigure(record('t1', 'landmark'), 'landmark').key);
});

test('a board row of a Rare and up avatar carries its frame and colour; a Common row stays plain', async () => {
  const { boardRow } = await import('../js/ui/boardspage.js');
  const row = (avatar) => boardRow('daily', { rank: 1, username: 'p1', playerId: '#000-001', avatar, value: 10, you: false });
  const rare = row({ looks: 5, name: 'Bo', rarity: 'landmark' });
  assert.equal(rare.dataset.frame, 'landmark');
  assert.equal(rare.style['--row-accent'], 'var(--resident-landmark)');
  assert.equal(row({ looks: 5, name: 'Bo' }).dataset.frame, 'none', 'a plain Common has no frame (Run F4E)');
  assert.match(css, /\.board-row:not\(\[data-frame='common'\]\):not\(\[data-frame='none'\]\) \.board-avatar \{ box-shadow: 0 0 0 2px var\(--row-accent\); \}/);
});

// Ken, Run M8: rows read "<Perk>: <Residents>, <effect>" so a grouped row and a single row match
test('the Active perks panel is one tidy line per active perk: "<Perk>: <Resident>", plus its value', async () => {
  const { renderActivePerks } = await import('../js/ui/perkpanel.js');
  const panel = document.createElement('div');
  const effects = {
    perks: [
      { key: 'o1', id: 'pipefitter', values: { bends: 1 }, active: true, notice: false },
      { key: 'o2', id: 'nightowl', values: { rent: 6 }, active: false, reason: 'something-above', notice: false },
      { key: 'o3', id: 'host', values: { serves: 1 }, active: true, notice: false },
    ],
    amenities: {},
    specials: {},
  };
  const names = { o1: 'Kate Harris', o2: 'Jonas Hall', o3: 'Ada Vance' };
  renderActivePerks(panel, effects, { nameOfKey: (key) => names[key], moduleOf: () => null, filed: new Set(['o1', 'o2', 'o3']) });
  const lines = panel.querySelectorAll('.perk-line-text').map((line) => line.textContent);
  assert.deepEqual(lines, [`${perkName('pipefitter')}: Kate Harris, +1 bend`, `${perkName('host')}: Ada Vance`]);
  assert.equal(panel.querySelector('.perk-kind'), null, 'no kind headings');
  assert.equal(panel.querySelector('.perk-row-down'), null, 'details live in the inspector');
});

// Ken, Dec 8, restated for Run M8: the Active perks panel opens by default; one toggle shows minus while open and plus while closed
test('Active perks: open by default with one minus and plus toggle; each line has its perk name in bold and its tier for the rule colour', async () => {
  const { renderActivePerks } = await import('../js/ui/perkpanel.js');
  const store = new Map();
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
  const panel = document.createElement('div');
  const effects = { perks: [{ key: 'o1', id: 'siphon', values: { farms: 2 }, active: true, notice: false }, { key: 'o2', id: 'hermit', values: {}, active: true, notice: false }], amenities: {}, specials: {} };
  const draw = () => renderActivePerks(panel, effects, { nameOfKey: (key) => ({ o1: 'Finn Brown', o2: 'Petra Berg' })[key], moduleOf: () => null, filed: new Set(['o1', 'o2']) });
  draw();
  const minus = panel.querySelector('.perk-panel-toggle');
  assert.equal(minus.textContent, '\u2212');
  assert.equal(minus.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(panel.querySelectorAll('.perk-line-name').map((name) => name.textContent), [perkName('siphon'), perkName('hermit')]);
  assert.ok(panel.querySelectorAll('.perk-line').every((line) => line.dataset.tier));
  minus.click();
  assert.equal(panel.querySelector('.perk-lines'), null, 'closed');
  assert.equal(panel.querySelector('.perk-panel-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(panel.querySelector('.perk-panel-toggle').textContent, '+');
  draw();
  assert.equal(panel.querySelector('.perk-lines'), null, 'stays closed');
  panel.querySelector('.perk-panel-toggle').click();
  assert.ok(panel.querySelector('.perk-lines'));
  assert.ok(css.includes('.perk-line + .perk-line { border-top: 1px solid var(--hairline); }'));
  globalThis.localStorage = saved;
});

// Ken, Run T6C: a resident's perk line selects them as their drawer card does; the list scrolls past its cap (5 since Run F1)
test('Active perks: a resident line picks that resident by click or Enter; the list scrolls past its cap', async () => {
  const { renderActivePerks } = await import('../js/ui/perkpanel.js');
  const panel = document.createElement('div');
  const ids = ['siphon', 'hermit', 'pipefitter', 'host', 'lucky'];
  const effects = { perks: ids.map((id, index) => ({ key: `o${index + 1}`, id, values: {}, active: true, notice: false })), amenities: { 77: { kind: 'clinic', rarity: 'strong' } }, specials: {} };
  const picked = [];
  renderActivePerks(panel, effects, { nameOfKey: (key) => key, moduleOf: () => null, filed: new Set(), pickResident: (key) => picked.push(key) });
  const lines = panel.querySelectorAll('.perk-line');
  assert.equal(lines.length, 6);
  assert.deepEqual(lines.map((line) => line.classList.contains('is-pickable')), [true, true, true, true, true, false], 'piece lines pick no one');
  lines[1].click();
  lines[3].dispatch('keydown', { key: 'Enter', preventDefault() {} });
  lines[5].click();
  assert.deepEqual(picked, ['o2', 'o4']);
  assert.equal(lines[0].getAttribute('role'), 'button');
  assert.ok(css.includes('.perk-lines.is-capped { overflow-y: auto;'), 'the capped list scrolls inside itself');
  assert.ok(!/\.arcology-perks \{[^}]*overflow-y/.test(css), 'the panel itself does not scroll');
});

// Ken, Run F1: five perk lines show, the sixth starts the inner scroll
test('Active perks: the list shows at most five lines', async () => {
  const { capLines } = await import('../js/ui/perkpanel.js');
  const listOf = (count) => {
    const list = document.createElement('ul');
    for (let index = 0; index < count; index++) {
      const line = document.createElement('li');
      line.offsetTop = index * 24;
      list.append(line);
    }
    return list;
  };
  const five = listOf(5);
  capLines(five);
  assert.equal(five.style.maxHeight, '');
  assert.equal(five.classList.contains('is-capped'), false);
  const seven = listOf(7);
  capLines(seven);
  assert.equal(seven.style.maxHeight, '120px');
  assert.equal(seven.classList.contains('is-capped'), true);
});

// Ken, Run F4F: the perk symbol takes the colour of its perk's tier
test('each perk symbol carries its perk tier, and every tier has its rarity colour in the styles', async () => {
  const { PERKS, PERK_TIERS } = await import('../js/config.js');
  const ids = PERK_TIERS.map((tier) => Object.keys(PERKS).find((id) => PERKS[id].tier === tier));
  const extraOf = () => ({ rent: null, perks: ids.map((id) => ({ id, values: {}, active: true, reason: null })) });
  const [card] = cardsOf([record('o9', 'exotic', 1001)], extraOf);
  const symbols = card.querySelector('.trait-icons').children.filter((icon) => icon.getAttribute('class').includes('trait-perk'));
  assert.deepEqual(symbols.map((icon) => icon.dataset.tier), PERK_TIERS);
  for (const tier of ['rare', 'landmark', 'exotic']) assert.ok(css.includes(`.trait-perk[data-tier='${tier}'] { --icon: var(--resident-${tier}); }`), tier);
  assert.ok(css.includes('.trait-perk { --icon: var(--resident-common); }'), 'general perks in the Common grey');
});

// Ken, round 2: perks move out of the File onto a works permit card under the ID; Equip comes last
test('a resident with perks gets a works permit card between the ID and Equip, with the full perk text; none without perks', () => {
  const body = document.createElement('div');
  const perks = { perks: [{ id: 'steady', values: { rent: 4 } }], prefers: null };
  renderResidentCard(body, record('p1', 'rare'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }), perks });
  const column = body.querySelector('.resident-id-col');
  assert.deepEqual([...column.children].map((child) => child.className.split(' ')[0]), ['resident-id', 'resident-permit', 'id-card-actions']);
  const permit = column.querySelector('.resident-permit');
  assert.equal(permit.querySelector('.permit-perk-name').textContent, perkName('steady'));
  assert.equal(permit.querySelector('.permit-perk-up').textContent, perkLine('steady', { rent: 4 }));
  assert.equal(body.querySelector('.resident-file .id-card-perk-list'), null, 'the File no longer lists perks');
  const plain = document.createElement('div');
  renderResidentCard(plain, record('p2', 'common'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }) });
  assert.equal(plain.querySelector('.resident-permit'), null);
  assert.deepEqual([...plain.querySelector('.resident-id-col').children].map((child) => child.className.split(' ')[0]), ['resident-id', 'id-card-actions']);
});

// Ken, round 3: the photo leads the permit's side column and the chip sits top right beside the facts
test('the works permit puts the photo at the top of its side and the chip after the facts', () => {
  const body = document.createElement('div');
  renderResidentCard(body, record('p3', 'rare'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: true }), perks: { perks: [{ id: 'steady', values: { rent: 4 } }], prefers: null } });
  const permit = body.querySelector('.resident-permit');
  assert.deepEqual([...permit.querySelector('.permit-side').children].map((child) => child.className), ['permit-photo', 'permit-seal']);
  assert.deepEqual([...permit.querySelector('.permit-top').children].map((child) => child.className), ['permit-facts', 'permit-chip']);
});

// Ken, round 3: the action box sits above the Skin drawer
test('the action box comes before the Skin drawer in the side panel', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('class="panel action-panel"') < html.indexOf('id="skinPanel"'));
  assert.ok(html.indexOf('id="skinPanel"') < html.indexOf('id="residentPanel"'));
});

// Ken, Run T6C: puzzle residents read covered, never a per-slot figure; the Arcology keeps its figures
test('puzzle resident cards show needs as covered while the Arcology shows supply figures', () => {
  const evaluation = { home: 1001, points: 70, needs: [{ id: 'water', met: true, reason: 'full', got: 0.05, need: 0.05 }], wants: [], hates: [], dream: null };
  const body = document.createElement('div');
  renderResidentDetail(body, record('r1', 'common', 1001), evaluation, { portrait: () => '', nameOf: (id) => id });
  const chip = body.querySelector('.need-chips .chip');
  assert.equal(chip.textContent, `${COPY.needWater} ${COPY.needMet}`);
  const arcology = document.createElement('div');
  renderResidentDetail(arcology, record('o1', 'common', 1001), { ...evaluation, needs: [{ id: 'water', met: true, reason: 'full', got: 1, need: 1 }] }, { portrait: () => '', nameOf: (id) => id, extra: { rent: '+8 Bricks', perks: [], supply: { water: { got: '1', need: '1' } } } });
  assert.equal(arcology.querySelector('.need-chips .chip').textContent, `${COPY.needWater} 1 of 1`);
});

// Ken, Run T6C step 1: a condition shows its description only; one line more when it holds
test('condition text: the description alone, plus "The highlighted piece counts." when the condition holds', () => {
  const resident = { ...record('r1', 'common', 1001), wants: [{ id: 'lit' }, { id: 'alone' }], hates: [{ id: 'noise' }], dream: { id: 'bridge' } };
  const evaluation = { home: 1001, points: 50, needs: [{ id: 'water', met: false, reason: 'no-water' }], wants: [{ id: 'lit', met: true, reason: 'lit-outside' }, { id: 'alone', met: false, reason: 'not-alone' }], hates: [{ id: 'noise', triggered: true, reason: 'noisy-room-adjacent' }], dream: { id: 'bridge', met: false, reason: 'no-bridge' } };
  const body = document.createElement('div');
  renderResidentDetail(body, resident, evaluation, { portrait: () => '', nameOf: (id) => id });
  const lines = body.querySelectorAll('.trait-line');
  const textOf = (line) => line.querySelectorAll('.line-reason').map((reason) => reason.textContent);
  const byKind = (kind, index = 0) => lines.filter((line) => line.dataset.kind === kind)[index];
  assert.deepEqual(textOf(byKind('want', 0)), [COPY.traitDetails['want:lit'], COPY.conditionCounts], 'met: description and the counts line');
  assert.deepEqual(textOf(byKind('want', 1)), [COPY.traitDetails['want:alone']], 'not met: description only');
  assert.deepEqual(textOf(byKind('hate')), [COPY.traitDetails['hate:noise'], COPY.conditionCounts], 'a triggered hate holds');
  assert.deepEqual(textOf(byKind('dream')), [COPY.traitDetails['dream:bridge']], 'no "No bridge yet" sentence');
  assert.ok(!body.textContent.includes(COPY.reasons['no-bridge']));
  const needs = body.querySelector('.need-chips').querySelectorAll('.line-reason').map((reason) => reason.textContent);
  assert.deepEqual(needs, [`${COPY.needWater}: ${COPY.traitDetails['need:water']}`]);
});

// Ken, Run T6C step 3, restated for Run M6 and Run M7: rarity under the name; rent below full in the warning colour; the happiness lines behind a "?" right of the rent line, on the panel and the drawer card
test('resident panel: a rarity tag, rent below full in the warning colour, the happiness lines behind a ? beside the rent; the drawer card shows only the figure', async () => {
  const { happinessScore } = await import('../js/core/happyscore.js');
  const { happyLines } = await import('../js/ui/happylines.js');
  const ada = { ...record('o1', 'rare', 1001), wants: [{ id: 'roommate' }] };
  const evaluation = { id: 'o1', home: 1001, needs: [{ id: 'water', met: true }], wants: [{ id: 'roommate', met: false }], hates: [], dream: null, happy: false, boost: 0.75, boosts: [{ source: 'storyteller', by: 'o20', value: 0.75 }] };
  const graded = happinessScore(evaluation);
  const lines = happyLines(graded, 85, { nameOf: (id) => (id === 'o20' ? 'Mia' : id) });
  assert.deepEqual(lines, ['Wants a roommate: -1', 'Storyteller (Mia): +0.75', 'Happiness: 4.75', 'Rent: 96%', 'Paying 85% until the next filing']);
  const body = document.createElement('div');
  renderResidentDetail(body, ada, evaluation, { portrait: () => '', nameOf: (id) => id, extra: { rent: '+10 Bricks', cut: true, happiness: { graded, paid: 85, lines }, perks: [], supply: null } });
  const tag = body.querySelector('.resident-title .rarity-tag');
  assert.equal(tag.dataset.rarity, 'rare');
  assert.equal(tag.textContent, COPY.rarityNames.rare);
  assert.ok(body.querySelector('.resident-rent').classList.contains('is-cut'));
  assert.equal(body.querySelector('.happy-lines'), null, 'no list under the rent');
  const help = body.querySelector('.rent-row .happy-help');
  assert.ok(help, 'a ? right of the rent line');
  assert.equal(help.parentNode.children[0], body.querySelector('.resident-rent'));
  assert.equal(help.textContent, '?');
  assert.equal(help.getAttribute('aria-label'), COPY.happyHelp);
  // Hover shows the lines; leaving hides them; a tap pins them, a second tap closes
  const popLines = () => (document.body.querySelector('.happy-pop') ? document.body.querySelector('.happy-pop').querySelectorAll('li').map((item) => item.textContent) : null);
  help.dispatch('mouseenter');
  assert.deepEqual(popLines(), lines);
  help.dispatch('mouseleave');
  assert.equal(popLines(), null);
  help.click();
  assert.deepEqual(popLines(), lines, 'a tap opens it');
  help.dispatch('mouseleave');
  assert.deepEqual(popLines(), lines, 'pinned by the tap');
  help.click();
  assert.equal(popLines(), null, 'a second tap closes it');
  help.click();
  for (const handler of document.listeners.keydown) handler({ key: 'Escape' });
  assert.equal(popLines(), null, 'Esc closes it');
  assert.ok(!body.querySelector('.meter').title, 'no second copy on the meter');
  const full = document.createElement('div');
  renderResidentDetail(full, record('o2', 'common', 1001), null, { portrait: () => '', nameOf: (id) => id, extra: { rent: '+8 Bricks', cut: false, happiness: null, perks: [], supply: null } });
  assert.ok(!full.querySelector('.resident-rent').classList.contains('is-cut'));
  assert.equal(full.querySelector('.happy-help'), null, 'no ? without a score');
  const card = cardsOf([record('o1', 'rare', 1001)], () => ({ rent: '+10 Bricks', cut: true, perks: [] }))[0];
  assert.equal(card.querySelector('.card-rent').textContent, COPY.residentRent.replace('{rent}', '+10 Bricks'), 'the actual rent, no percent on the card');
  const scored = cardsOf([record('o1', 'rare', 1001)], () => ({ rent: '+10 Bricks', cut: true, perks: [], happiness: { graded, paid: 85, lines } }))[0];
  assert.equal(scored.querySelector('.card-rent').textContent, COPY.residentRent.replace('{rent}', '+10 Bricks'));
  const cardHelp = scored.querySelector('.rent-row .happy-help');
  assert.ok(cardHelp, 'the card has the ? too');
  let pressed = 0;
  scored.addEventListener('click', () => pressed++);
  cardHelp.click();
  assert.deepEqual(popLines(), lines);
  assert.equal(pressed, 0, 'the ? never presses the card');
  cardHelp.click();
});

// Ken, Run T6C: an equipped resident keeps the clothing their card shows (the Rare finish, an Exotic's design)
test('an avatar is drawn in the same full look as its resident, finish and pattern included', async () => {
  const { avatarFigure } = await import('../js/core/avatar.js');
  const { makeResidentFigure, figureParams } = await import('../js/core/figure.js');
  const patterned = Array.from({ length: 400 }, (_, index) => index + 1).find((looks) => figureParams(looks).pattern);
  for (const avatar of [{ looks: 769216133, rarity: 'rare' }, { looks: 77, rarity: 'landmark' }, { looks: 77, rarity: 'exotic', exotic: Object.keys((await import('../js/config.js')).EXOTICS)[0] }, { looks: patterned }, { looks: patterned, event: 'winter' }]) {
    const { figure } = avatarFigure({ ...avatar, name: 'Nathan Fraser' });
    assert.deepEqual(figure.parts, makeResidentFigure(avatar).parts, JSON.stringify(avatar));
  }
  assert.ok(avatarFigure({ looks: 769216133, rarity: 'rare' }).figure.parts.some((part) => part.finish), 'the Rare finish shows');
  assert.ok(avatarFigure({ looks: patterned }).figure.parts.some((part) => part.pattern), 'a plain pattern shows');
  assert.notEqual(avatarFigure({ looks: 77, rarity: 'rare' }).key, avatarFigure({ looks: 77 }).key, 'cached apart');
});

// Ken, Run T8 step 3: a met dream the last filing did not count shows Done in yellow with "Plan file pending"
test('a met dream waiting for filing: Done in the game yellow, "Plan file pending" in its description and hover text; green once filed', () => {
  const resident = { ...record('r1', 'common', 1001), dream: { id: 'bridge' } };
  const evaluation = { home: 1001, points: 50, needs: [{ id: 'water', met: true, reason: 'full' }], wants: [], hates: [], dream: { id: 'bridge', met: true, reason: 'bridged' } };
  const dreamLine = (extra) => {
    const body = document.createElement('div');
    renderResidentDetail(body, resident, evaluation, { portrait: () => '', nameOf: (id) => id, extra });
    return body.querySelectorAll('.trait-line').find((line) => line.dataset.kind === 'dream');
  };
  const pending = dreamLine({ rent: '+5', perks: [], dreamPending: true });
  assert.equal(pending.querySelector('.chip').textContent, COPY.traitMet);
  assert.ok(pending.querySelector('.chip').className.includes('chip-pending'), 'yellow chip');
  assert.equal(pending.querySelector('.line-pending').textContent, COPY.planFilePending);
  assert.ok(pending.title.endsWith(COPY.planFilePending), 'hover text');
  const filed = dreamLine({ rent: '+5', perks: [], dreamPending: false });
  assert.ok(filed.querySelector('.chip').className.includes('chip-full'), 'green chip');
  assert.equal(filed.querySelector('.line-pending'), null);
  assert.match(css, /\.line-pending\s*\{\s*color:\s*var\(--power\)/);
  assert.match(css, /\.chip-pending\s*\{\s*border-color:\s*var\(--power\);\s*color:\s*var\(--power\)/);
});

// Ken, Run M7: gold pips only as the score needs them, never empty extras
test('the score meter shows gold pips only as far as the score reaches', async () => {
  const { meter, bonusPips } = await import('../js/ui/residentview.js');
  assert.deepEqual([4, 5, 5.5, 6, 7, 7.25, 8, 9.5].map(bonusPips), [0, 0, 1, 1, 2, 3, 3, 3]);
  const pips = (score) => meter({ id: 'o1', home: 1001, needs: [], wants: [], hates: [], dream: null, happy: true }, { score }).children;
  const half = pips(5.5);
  assert.equal(half.length, 6, '5.5: one gold pip');
  assert.ok(half[5].className.includes('is-bonus'));
  assert.equal(half[5].style.getPropertyValue ? half[5].style.getPropertyValue('--fill') : half[5].style['--fill'], '50%', 'half filled');
  assert.equal(pips(7).length, 7, '7: two gold pips');
  assert.equal(pips(8).length, 8, '8: three');
  assert.equal(pips(9.5).length, 8, 'never more than three');
  assert.equal(pips(4.5).length, 5);
  assert.match(css, /\.meter\.has-bonus \{ grid-template-columns: repeat\(var\(--pips\), 1fr\);/);
  assert.match(css, /\.resident-card \.rent-row \.card-rent \{ min-width: 0; overflow: hidden; white-space: nowrap;/, 'the ? never wraps the rent line');
});

// Ken, Run M7 restated for Run M8: two header buttons in one style, ? and the toggle; ? opens every active perk in one scrolling list
test('Active perks: ? opens a larger panel with every active perk in one scrolling list, closed by its button or Esc', async () => {
  const { renderActivePerks } = await import('../js/ui/perkpanel.js');
  const panel = document.createElement('div');
  const ids = ['siphon', 'hermit', 'pipefitter', 'host', 'lucky', 'steady', 'foreman'];
  const effects = { perks: ids.map((id, index) => ({ key: `o${index + 1}`, id, values: {}, active: true, notice: false })), amenities: { 77: { kind: 'clinic', rarity: 'strong' } }, specials: {} };
  const picked = [];
  let helped = 0;
  renderActivePerks(panel, effects, { nameOfKey: (key) => key, moduleOf: () => null, filed: new Set(), pickResident: (key) => picked.push(key), onHelp: () => helped++ });
  const buttons = panel.querySelector('.perk-panel-head').querySelectorAll('button');
  assert.deepEqual(buttons.map((item) => item.textContent), ['?', '\u2212']);
  assert.ok(buttons.every((item) => item.className.includes('perk-panel-button')), 'one style');
  assert.equal(buttons[0].getAttribute('aria-label'), COPY.perksAll);
  buttons[0].click();
  const sheet = document.body.querySelector('.perk-sheet');
  assert.ok(sheet, 'the larger panel opens');
  assert.equal(sheet.getAttribute('role'), 'dialog');
  const lines = sheet.querySelector('.perk-sheet-lines');
  assert.equal(lines.querySelectorAll('.perk-line').length, 8, 'every line, none capped');
  assert.ok(!lines.classList.contains('is-capped'));
  assert.match(css, /\.perk-sheet-lines \{ min-height: 0; overflow-y: auto;/, 'one scrolling list');
  sheet.querySelector('.perk-sheet-close').click();
  assert.equal(document.body.querySelector('.perk-sheet'), null, 'the close button closes it');
  buttons[0].click();
  for (const handler of document.listeners.keydown) handler({ key: 'Escape', stopPropagation() {} });
  assert.equal(document.body.querySelector('.perk-sheet'), null, 'Esc closes it');
  buttons[0].click();
  document.body.querySelector('.perk-sheet').querySelectorAll('.perk-line')[2].click();
  assert.deepEqual(picked, ['o3'], 'a resident line picks them');
  assert.equal(document.body.querySelector('.perk-sheet'), null, 'and closes the panel');
  buttons[0].click();
  document.body.querySelector('.perk-sheet-how').click();
  assert.equal(helped, 1, 'How the Arcology works is inside the panel');
  assert.equal(document.body.querySelector('.perk-sheet'), null);
});

// Ken, Run M7: Housing preference leaves the Active perks list; it stays in the happiness breakdown
test('Active perks: no Housing preference line, in the drawer or the larger panel', async () => {
  const { renderActivePerks } = await import('../js/ui/perkpanel.js');
  const { PREFERENCE_PERK } = await import('../js/core/perkeffects.js');
  const panel = document.createElement('div');
  const effects = { perks: [{ key: 'o1', id: PREFERENCE_PERK, values: { happy: 0.5, boost: 5 }, active: true, notice: false }, { key: 'o2', id: 'host', values: { serves: 1 }, active: true, notice: false }], amenities: {}, specials: {} };
  renderActivePerks(panel, effects, { nameOfKey: (key) => key, moduleOf: () => null, filed: new Set(['o1', 'o2']) });
  assert.deepEqual(panel.querySelectorAll('.perk-line-name').map((name) => name.textContent), [perkName('host')]);
  panel.querySelector('.perk-panel-all').click();
  assert.deepEqual(document.body.querySelector('.perk-sheet').querySelectorAll('.perk-line-name').map((name) => name.textContent), [perkName('host')]);
  document.body.querySelector('.perk-sheet-close').click();
  const { happyLines } = await import('../js/ui/happylines.js');
  const { happinessScore } = await import('../js/core/happyscore.js');
  const graded = happinessScore({ id: 'o1', home: 1001, needs: [], wants: [], hates: [], dream: null, happy: true, boost: 0.5, boosts: [{ source: PREFERENCE_PERK, by: 'o1', value: 0.5 }] });
  assert.ok(happyLines(graded, 100).some((line) => line.startsWith('Housing preference')), 'still in the breakdown');
});
