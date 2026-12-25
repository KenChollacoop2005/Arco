import { COPY } from './copy.js';
import { happyHelp } from './happyhelp.js';
import { HAPPY_SEGMENTS, HAPPY_SCORE_START, HAPPY_BONUS_PIPS, PERKS, EXOTIC_DREAM_RULES, OUTWARD_REACH_CELLS, AMENITY_NEAR_CELLS, LIGHT_RADIUS_CELLS, CABLE_CLUTTER_CELLS, SERVICE_CATEGORIES } from '../config.js';
import { COMMUNITY_NEIGHBOURS, unitsText } from '../core/residents.js';
import { happiness } from '../core/roster.js';
import { FAMILIES } from '../core/catalog.js';
import { frameFor } from '../core/frames.js';
import { rarityOf } from '../core/rarity.js';
import { perkName, perkLine, perkDownside, perkValue, floorWords } from './perktext.js';
import { PREFERENCE_PERK } from '../core/perkeffects.js';
import { pickCounts, withArticles } from './plural.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));

// Frame data on an avatar image; the common frame looks as before
export function applyFrame(image, resident) {
  const frame = frameFor(resident);
  Object.assign(image.dataset, { frame: frame.id, ornament: frame.ornament, motif: frame.itemMotif, mark: frame.eventMark });
  image.style.setProperty('--frame-colour', frame.colour);
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// Icon outlines on a 16 unit box
const ICON_PATHS = {
  want: { shape: 'M8 1.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z', mark: 'M4.8 8.2l2.2 2.2l4.2-4.6' },
  hate: { shape: 'M8 1.8l6.8 12.2H1.2z', mark: 'M8 6.2v3.6M8 11.6v0.2' },
  dream: { shape: 'M8 1.2l2 4.3l4.7 0.6l-3.4 3.3l0.8 4.7L8 11.9l-4.1 2.2l0.8-4.7L1.3 6.1L6 5.5z', mark: '' },
  perk: { shape: 'M8 1.3l5.8 3.35v6.7L8 14.7l-5.8-3.35v-6.7z', mark: 'M8 5.4v5.2M5.4 8h5.2' },
  home: { shape: 'M8 1.6L1.4 7.4h2v7h9.2v-7h2z', mark: 'M6.5 14.4v-4.2h3v4.2' },
  prefer: { shape: 'M8 1.6L1.4 7.4h2v7h9.2v-7h2z', mark: 'M6.5 14.4v-4.2h3v4.2' },
};

// Perks of a record away from the Arcology: rolled, never at work
const restingPerks = (record) => (record.perks && Array.isArray(record.perks.perks) ? record.perks.perks.map((perk) => ({ id: perk.id, values: perk.values, active: false, reason: 'outside' })) : []);
export const perkReason = (perk) => floorWords('perkReasons')[perk.reason] || perk.reason || '';
// Short label of a perk symbol: name and whether it is at work
// Tier of a perk, for its symbol's colour
export const perkTier = (perk) => (PERKS[perk.id] && PERKS[perk.id].tier) || 'general';
const perkLabel = (perk) => `${perkName(perk.id)}: ${perk.active ? COPY.perkActive : fill(COPY.perkInactive, { reason: perkReason(perk) })}`;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Arcology: a named amenity's whole category counts, said in the trait text
let categoryStandIn = false;
export const setCategoryStandIn = (on) => {
  categoryStandIn = !!on;
};
const typeText = (type) => String(type).replace(/_/g, ' ');
// The stand-in note for a named amenity, after the line
const standInNote = (trait, template) => {
  const category = categoryStandIn && trait.id === 'amenity' ? Object.keys(SERVICE_CATEGORIES).find((key) => SERVICE_CATEGORIES[key].includes(trait.type)) : null;
  return category ? fill(template, { category: COPY.serviceCategoryNames[category].toLowerCase() }) : '';
};

const RULE_VALUES = { outward: OUTWARD_REACH_CELLS, community: COMMUNITY_NEIGHBOURS, near: AMENITY_NEAR_CELLS, floodCells: LIGHT_RADIUS_CELLS.floodlight, cableCells: CABLE_CLUTTER_CELLS }; // fixed numbers a description names
const traitKey = (kind, trait) => `${kind}:${trait.id === 'amenity' && trait.cells !== undefined ? 'amenityCells' : trait.id}`;
// A trait template with its parameters, its Exotic rule numbers and fixed rule numbers filled in
function fillTrait(template, trait, nameOf, note = COPY.standInType) {
  const rules = EXOTIC_DREAM_RULES[trait.id] || {};
  const valueOf = (field) => (trait[field] !== undefined ? trait[field] : rules[field] !== undefined ? rules[field] : RULE_VALUES[field]);
  const text = pickCounts(template, valueOf).replace(/\{(\w+)\}/g, (match, field) => {
    if (field === 'resident') return nameOf(trait.resident);
    if (field === 'type') return typeText(trait.type);
    return String(valueOf(field));
  });
  const extra = standInNote(trait, note);
  return withArticles(extra ? `${text} ${extra}` : text);
}

// Trait label with its parameters filled in
export function traitText(kind, trait, nameOf = (id) => id) {
  // Wants and hates a perk adds
  if (trait.perk && COPY.perkTraits[`${kind}:${trait.perk}`]) return COPY.perkTraits[`${kind}:${trait.perk}`];
  return fillTrait(COPY.traits[traitKey(kind, trait)] || trait.id, trait, nameOf);
}

// Longer description of a need, want, hate or dream, with no status: what counts and how it is measured
export function traitDetail(kind, trait, nameOf = (id) => id) {
  if (trait.perk) return '';
  const template = floorWords('traitDetails')[traitKey(kind, trait)];
  return template ? fillTrait(template, trait, nameOf, COPY.standInDetail) : '';
}

export const reasonText = (code) => COPY.reasons[code] || code;

// Effect hates (traits, signatures, perks) grouped by kind; triggered if any copy is, sources joined
export function effectHates(evaluation) {
  const groups = new Map();
  for (const hate of (evaluation && evaluation.hates) || []) {
    if (hate.id !== 'perk') continue;
    const group = groups.get(hate.perk) || { id: 'perk', perk: hate.perk, triggered: false, ignored: false, modules: [], residents: [], on: [] };
    if (hate.triggered) {
      group.triggered = true;
      for (const id of hate.modules || []) if (!group.modules.includes(id)) group.modules.push(id);
      for (const key of hate.residents || []) if (!group.residents.includes(key)) group.residents.push(key);
    }
    if (hate.ignored) group.ignored = true;
    for (const trait of hate.on || []) if (!group.on.some((item) => item.kind === trait.kind && item.id === trait.id)) group.on.push(trait);
    groups.set(hate.perk, group);
  }
  return [...groups.values()];
}

// The triggered effect hate that turns one own want or hate, or null
export const hateOn = (groups, kind, trait) => groups.find((group) => group.triggered && group.on.some((item) => item.kind === kind && item.id === trait.id)) || null;

// "Triggered by Laundromat's Billboard": source pieces by name and trait, source residents by name
export function triggerText(group, { nameOf = (id) => id, pieceName = (id) => String(id) } = {}) {
  const pieces = group.modules.map((id) => fill(COPY.hateSourcePiece, { piece: pieceName(id), fn: COPY.moduleFunctionNames[group.perk] || perkName(group.perk) }));
  const people = group.residents.map((key) => nameOf(key));
  return fill(COPY.hateTriggeredBy, { source: [...pieces, ...people].join(', ') });
}

// A line's trigger sources as data, for the hover highlight
function markSources(line, group) {
  line.dataset.byModules = group.modules.join(',');
  line.dataset.byResidents = group.residents.join(',');
}

// One icon: solid as a preview or when met, outline otherwise
export function traitIcon(kind, solid, label) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', `trait-icon trait-${kind}${solid ? ' is-solid' : ''}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const title = document.createElementNS(SVG_NS, 'title');
  title.textContent = label;
  const shape = document.createElementNS(SVG_NS, 'path');
  shape.setAttribute('d', ICON_PATHS[kind].shape);
  shape.setAttribute('class', 'icon-shape');
  svg.append(title, shape);
  if (ICON_PATHS[kind].mark) {
    const mark = document.createElementNS(SVG_NS, 'path');
    mark.setAttribute('d', ICON_PATHS[kind].mark);
    mark.setAttribute('class', 'icon-mark');
    svg.append(mark);
  }
  return svg;
}

// Housing preference text, "Prefers a studio"
function preferenceText(prefers) {
  return fill(COPY.perkPreferenceLine, { type: COPY.perkPreference[prefers] || prefers });
}

// Housing preference: a yellow house, outline until housed in that type, solid when active
export function preferenceIcon(prefers, active = false) {
  const text = preferenceText(prefers);
  return traitIcon('prefer', active, active ? fill(COPY.perkPreferenceActive, { line: text }) : text);
}

// Housing preference as a yellow line, for the inspector and ID card
export function preferenceLine(prefers, tag = 'p') {
  return node(tag, 'pref-line', preferenceText(prefers));
}
const prefersOf = (record) => (record.perks && record.perks.prefers ? record.perks.prefers : null);

// Marks a perk element for the range hover: the perk and whose it is (Run M13)
export function perkHover(element, id, residents) {
  element.dataset.perk = id;
  if (residents !== undefined && residents !== null) element.dataset.perkOf = String(residents);
  return element;
}

// A perk's symbol in its tier's colour
function perkIcon(perk) {
  if (perk.id === PREFERENCE_PERK) return traitIcon('prefer', perk.active, perkLabel(perk));
  const icon = traitIcon('perk', perk.active, perkLabel(perk));
  icon.dataset.tier = perkTier(perk);
  return icon;
}

// Wants, hates, the dream, then a symbol per perk, packed tight
function iconRow(record, evaluation, nameOf, perks = [], pieceName = undefined) {
  const row = node('span', 'trait-icons');
  const placed = !!evaluation && evaluation.home !== null;
  const effects = placed ? effectHates(evaluation) : [];
  // A want an effect turns into a hate shows as a solid hate, with what triggers it
  const turned = (kind, trait, label) => {
    const group = hateOn(effects, kind, trait);
    return group ? traitIcon('hate', true, `${label}: ${COPY.traitHate}. ${triggerText(group, { nameOf, pieceName })}`) : null;
  };
  record.wants.forEach((trait, index) => {
    const met = placed && evaluation.wants[index] && evaluation.wants[index].met;
    const label = traitText('want', trait, nameOf);
    row.append(turned('want', trait, label) || traitIcon('want', !placed || met, label));
  });
  record.hates.forEach((trait, index) => {
    const triggered = placed && evaluation.hates[index] && evaluation.hates[index].triggered;
    const label = traitText('hate', trait, nameOf);
    row.append(turned('hate', trait, label) || traitIcon('hate', !placed || triggered, label));
  });
  // Effect hates on no own line: solid while triggered
  for (const group of effects.filter((item) => item.triggered && !shownOn(item, record))) row.append(traitIcon('hate', true, `${traitText('hate', group, nameOf)}: ${COPY.traitHate}. ${triggerText(group, { nameOf, pieceName })}`));
  if (record.dream) row.append(traitIcon('dream', !placed || (evaluation.dream && evaluation.dream.met), traitText('dream', record.dream, nameOf)));
  for (const perk of perks.filter((item) => item.id !== PREFERENCE_PERK)) row.append(perkHover(perkIcon(perk), perk.id, record.id));
  if (prefersOf(record)) row.append(preferenceIcon(prefersOf(record), perks.some((item) => item.id === PREFERENCE_PERK && item.active)));
  return row;
}

// True when an effect hate has an own want or hate line to show on
const shownOn = (group, record) => group.on.some((item) => (item.kind === 'want' ? record.wants : record.hates).some((trait) => trait.id === item.id));

// Perks view: a card per perk with its value and who has it; rows: [{perk, record}]
export function renderPerkCards(list, rows, { onPress }) {
  list.replaceChildren();
  for (const { perk, record } of rows) {
    const card = node('li', 'card perk-card');
    card.dataset.tier = perkTier(perk);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    const icon = perkIcon({ ...perk, active: true });
    card.append(icon, node('strong', 'card-name', perkName(perk.id)), node('span', 'perk-card-value', perkValue(perk.id, perk.values)), node('small', 'perk-card-owner', record.name));
    card.addEventListener('click', () => onPress(record));
    card.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      onPress(record);
    });
    list.append(card);
  }
  if (rows.length === 0) list.append(node('li', 'hint', COPY.perksViewEmpty));
}

const PIP_FULL = 100; // a pip's fill, in percent

// A rent line with the "?" for its happiness breakdown at its right
function rentRow(rent, lines) {
  const row = node('div', 'rent-row');
  row.append(rent, happyHelp(lines));
  return row;
}

// Gold pips past 5, only as many as the score reaches (Run M7)
export const bonusPips = (score) => (score > HAPPY_SCORE_START ? Math.min(HAPPY_BONUS_PIPS, Math.ceil(score - HAPPY_SCORE_START)) : 0);

// Happiness meter; graded: score pips, part filled, gold past 5
export function meter(evaluation, graded = null) {
  const state = happiness(evaluation);
  const bonus = graded ? bonusPips(graded.score) : 0;
  const bar = node('span', `meter${state.placed ? '' : ' is-idle'}${state.happy ? ' is-happy' : ''}${graded ? ' is-score' : ''}${bonus ? ' has-bonus' : ''}`);
  bar.setAttribute('role', 'meter');
  if (bonus) bar.style.setProperty('--pips', String(HAPPY_SCORE_START + bonus));
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(graded ? HAPPY_SCORE_START + bonus : HAPPY_SEGMENTS));
  bar.setAttribute('aria-valuenow', String(graded ? graded.score : state.segments));
  if (!graded) {
    for (let index = 0; index < HAPPY_SEGMENTS; index++) bar.append(node('span', index < state.segments ? 'is-on' : ''));
    return bar;
  }
  for (let index = 0; index < HAPPY_SCORE_START + bonus; index++) {
    const pip = node('span', index < HAPPY_SCORE_START ? '' : 'is-bonus');
    pip.style.setProperty('--fill', `${Math.max(0, Math.min(1, graded.score - index)) * PIP_FULL}%`);
    bar.append(pip);
  }
  return bar;
}

// Residents box cards, shaped like module cards: never consumed, a checklist of who is placed
export function renderResidentCards(list, records, { evaluationOf, portrait, nameOf, onPress, onDrag, pressedId = null, shownId = null, accentOf = null, extraOf = null, meterShown = true, rentShown = true, pieceName = undefined }) {
  list.replaceChildren();
  for (const record of records) {
    const evaluation = evaluationOf(record.id);
    const placed = record.home !== null && !!evaluation && evaluation.home !== null;
    const card = node('li', `card resident-card${record.home === null ? ' is-unplaced' : ' is-placed'}${placed && evaluation.happy ? ' is-happy' : ''}${shownId === record.id ? ' is-shown' : ''}`);
    if (accentOf) card.style.setProperty('--resident-accent', accentOf(record));
    card.tabIndex = 0;
    card.dataset.id = record.id;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(pressedId === record.id));
    const image = node('img', 'resident-portrait');
    image.alt = '';
    image.src = portrait(record);
    applyFrame(image, record);
    // Rarity: a left strip in its colour and a small tag top left, every tier
    const rarity = rarityOf(record);
    card.dataset.rarity = rarity;
    const tag = node('span', 'rarity-tag', COPY.rarityNames[rarity] || rarity);
    tag.dataset.rarity = rarity;
    card.append(tag, image, node('strong', 'card-name resident-name', record.name));
    // An owned resident living in the Arcology: a small green home top right
    if (record.deployed) card.append(traitIcon('home', true, COPY.residentInArcology));
    const extra = extraOf ? extraOf(record) : null;
    const perks = extra ? extra.perks : restingPerks(record);
    card.append(iconRow(record, record.home === null ? null : evaluation, nameOf, perks, pieceName));
    if (meterShown) card.append(meter(record.home === null ? null : evaluation));
    // Fixed size: the rent line is always there; in the Arcology an unhoused resident's reads Unhoused, muted
    if (rentShown && (!meterShown || (extra && extra.rent))) {
      const rent = extra && extra.rent ? fill(COPY.residentRent, { rent: extra.rent }) : '';
      const unhoused = !rent && !meterShown && record.home === null;
      const row = node('span', `card-rent${unhoused ? ' is-unhoused' : ''}`, unhoused ? COPY.residentUnhoused : rent);
      // The happiness breakdown behind a small "?" on the rent line
      card.append(rent && extra.happiness ? rentRow(row, extra.happiness.lines) : row);
    }
    card.addEventListener('click', () => onPress(record));
    card.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      onPress(record);
    });
    if (onDrag) {
      card.draggable = true;
      card.addEventListener('dragstart', (event) => {
        event.dataTransfer.setData('text/plain', record.id);
        event.dataTransfer.effectAllowed = 'move';
        onDrag(record);
      });
    }
    list.append(card);
  }
}

// Reason under a line, shown on hover as a tooltip or on tap; counts: the condition holds, so its piece is lit
export function withReason(line, text, counts = false, pending = false) {
  if (!text) return line;
  line.title = [text, counts ? COPY.conditionCounts : '', pending ? COPY.planFilePending : ''].filter(Boolean).join(' ');
  line.classList.add('has-reason');
  line.append(node('p', 'need-reason line-reason', text));
  if (counts) line.append(node('p', 'need-reason line-reason line-counts', COPY.conditionCounts));
  // A met dream waits for the next filing to take effect
  if (pending) line.append(node('p', 'need-reason line-reason line-pending', COPY.planFilePending));
  line.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    line.classList.toggle('is-open');
  });
  return line;
}

const WANT_TONES = { full: 'chip-full', wanted: 'chip-partial', short: 'chip-dry' }; // wanted supply tone to chip class

// Needs as chips on one line, each with its reason; supply: amounts per need in the Arcology, or null
function needChips(record, evaluation, placed, supply = null) {
  const line = node('div', 'need-chips');
  const reasons = [];
  record.needs.forEach((need, index) => {
    const judged = placed ? evaluation.needs[index] : null;
    const label = need === 'water' ? COPY.needWater : COPY.needPower;
    // A wanted extra on top: green at the total, amber at the basic need only, red below it
    const wanted = !!judged && judged.wanted > 0;
    const tone = !placed ? '' : wanted ? WANT_TONES[judged.tone] : judged.met ? 'chip-full' : 'chip-dry';
    // Arcology only: figures from the same calculation as met or short; puzzles say Met
    const got = judged && judged.got !== undefined ? judged.got + (wanted ? judged.wantedGot : 0) : 0;
    const total = judged && judged.need !== undefined ? judged.need + (wanted ? judged.wanted : 0) : 0;
    const own = supply && judged && judged.got !== undefined ? { got: unitsText(got, wanted ? judged.tone !== 'full' : !judged.met), need: unitsText(total) } : null;
    const amounts = own || (supply && supply[need]);
    const said = wanted && judged.tone === 'wanted' ? COPY.needBasicMet : judged && judged.met ? COPY.needMet : COPY.needNotMet;
    const status = amounts ? fill(COPY.needSupplyOf, { got: amounts.got, need: amounts.need }) : !placed ? COPY.residentNotPlacedShort : said;
    const chip = node('span', `chip ${tone}`, `${label} ${status}`);
    chip.dataset.need = need;
    // Only the description; the chip already says met or not
    const detail = traitDetail('need', { id: need });
    if (detail) reasons.push(`${label}: ${detail}`);
    line.append(chip);
  });
  return withReason(line, reasons.join(' '), placed && evaluation.needs.some((judged) => judged.met));
}

// One trait line: icon, short label, status chip; the reason on hover or tap
function traitLine(kind, trait, judged, nameOf, placed, index, pending = false, hated = null) {
  if (placed && hated) return hatedLine(kind, trait, nameOf, index, hated);
  const solid = kind === 'hate' ? !placed || judged.triggered : !placed || judged.met;
  const line = node('li', 'trait-line');
  line.dataset.kind = kind;
  line.dataset.index = String(index);
  line.tabIndex = 0;
  const label = traitText(kind, trait, nameOf);
  line.append(traitIcon(kind, solid, label), node('span', 'trait-label', label));
  const detail = traitDetail(kind, trait, nameOf);
  if (!placed) return withReason(line, detail);
  const good = kind === 'hate' ? !judged.triggered : judged.met;
  const waiting = good && pending && kind !== 'hate';
  line.append(node('span', `chip ${waiting ? 'chip-pending' : good ? 'chip-full' : kind === 'hate' ? 'chip-dry' : 'chip-partial'}`, kind === 'hate' ? (judged.triggered ? COPY.traitTriggered : COPY.traitClear) : judged.met ? COPY.traitMet : COPY.traitNotMet));
  // The description alone; a perk's added trait has none, so its reason stays
  const holds = kind === 'hate' ? judged.triggered : judged.met;
  return withReason(line, detail || reasonText(judged.reason), holds, waiting);
}

// A line an effect turns into a hate: HATE in the hate style, its trigger on hover; hated: {group, text}
function hatedLine(kind, trait, nameOf, index, hated) {
  const line = node('li', 'trait-line is-hated');
  line.dataset.kind = kind;
  line.dataset.index = String(index);
  line.tabIndex = 0;
  const label = traitText(kind, trait, nameOf);
  const chip = node('span', 'chip chip-dry chip-hate', COPY.traitHate);
  chip.title = hated.text;
  line.append(traitIcon('hate', true, label), node('span', 'trait-label', label), chip);
  markSources(line, hated.group);
  return withReason(line, hated.text, true);
}

// An effect hate with no own line: its label, HATE or Clear, the trigger on hover
function effectLine(group, nameOf, pieceName) {
  const label = traitText('hate', group, nameOf);
  if (group.triggered) return hatedLine('effect', group, nameOf, 0, { group, text: triggerText(group, { nameOf, pieceName }) });
  const line = node('li', 'trait-line');
  line.dataset.kind = 'effect';
  line.tabIndex = 0;
  line.append(traitIcon('hate', false, label), node('span', 'trait-label', label), node('span', 'chip chip-full', COPY.traitClear));
  return withReason(line, group.ignored ? COPY.hateIgnored : '');
}

// A want a perk adds (Early riser, Chatterbox): its label and Done or Not done
function perkWantLine(judged, nameOf) {
  const label = traitText('want', judged, nameOf);
  const line = node('li', 'trait-line');
  line.dataset.kind = 'effect';
  line.tabIndex = 0;
  line.append(traitIcon('want', !!judged.met, label), node('span', 'trait-label', label), node('span', `chip ${judged.met ? 'chip-full' : 'chip-partial'}`, judged.met ? COPY.traitMet : COPY.traitNotMet));
  return line;
}

// Perk section: name, what it gives, what it needs or costs, and whether it is at work
export function perkDetail(perks, rarity) {
  const section = node('section', 'perk-detail');
  section.append(node('h4', 'perk-detail-title', COPY.perkTitle));
  const list = node('ul', 'trait-list');
  for (const perk of perks) {
    const item = node('li', 'trait-line perk-detail-item');
    item.dataset.kind = 'perk';
    item.dataset.perk = perk.id;
    const name = perkName(perk.id);
    item.append(perkIcon(perk), node('span', 'trait-label', name), node('span', `chip ${perk.active ? 'chip-full' : 'chip-partial'}`, perk.active ? COPY.perkActive : COPY.perkOff));
    const gives = perkLine(perk.id, perk.values, rarity);
    if (gives) item.append(node('p', 'perk-detail-gives', gives));
    const costs = perkDownside(perk.id);
    if (costs) item.append(node('p', 'perk-detail-costs', costs));
    if (!perk.active && perkReason(perk)) item.append(node('p', 'perk-detail-reason', perkReason(perk)));
    if (perk.note) item.append(node('p', 'perk-detail-reason', perk.note));
    list.append(item);
  }
  section.append(list);
  return section;
}

// Full detail of one resident, compact; evaluation may be null when unplaced or still scoring
// stored: a saved resident away from structures
export function renderResidentDetail(body, record, evaluation, { portrait, nameOf, home = null, stored = false, actions = null, extra = null, pieceName = undefined }) {
  body.replaceChildren();
  const placed = record.home !== null && !!evaluation && evaluation.home !== null;
  const head = node('div', 'resident-head');
  const image = node('img', 'resident-portrait');
  image.alt = '';
  image.src = portrait(record);
  applyFrame(image, record);
  const title = node('div', 'resident-title');
  title.append(node('h3', 'resident-big-name', record.name));
  // Rarity under the name, in the shared rarity colour
  const rarity = rarityOf(record);
  const tag = node('span', 'rarity-tag resident-rarity', COPY.rarityNames[rarity] || rarity);
  tag.dataset.rarity = rarity;
  title.append(tag);
  const where = home ? `${FAMILIES[home.family].label}, ${COPY.residentLevel.toLowerCase()} ${home.z}` : COPY.residentNotPlaced;
  if (!stored) title.append(node('p', 'resident-where', where));
  // Arcology: the score meter; its breakdown behind the "?" on the rent line
  const graded = placed && extra && extra.happiness ? extra.happiness : null;
  const bar = meter(placed ? evaluation : null, graded ? graded.graded : null);
  if (!stored) title.append(bar);
  // Rent below full in the warning colour
  if (extra && extra.rent) {
    const rent = node('p', `resident-rent${extra.cut ? ' is-cut' : ''}`, fill(COPY.residentRent, { rent: extra.rent }));
    title.append(graded ? rentRow(rent, graded.lines) : rent);
  }
  if (prefersOf(record)) title.append(preferenceLine(prefersOf(record)));
  head.append(image, title);
  body.append(head);
  if (actions) body.append(actions);
  if (!stored) body.append(needChips(record, evaluation, placed, extra && extra.supply ? extra.supply : null));
  // Arcology, Amenities on: one row of the six category chips; hover names and lights the amenity
  if (extra && extra.servedShown && extra.servedBy && extra.servedBy.length > 0) {
    const served = node('div', 'served-chips');
    // All six categories: served ones filled, with the amenity's name on hover; the rest faint
    for (const item of extra.servedBy) {
      const chip = node('span', item.id === null ? 'served-chip is-empty' : 'served-chip', item.label);
      chip.dataset.category = item.category;
      if (item.id !== null) {
        chip.title = item.name;
        chip.addEventListener('mouseenter', () => extra.hover && extra.hover(item.id));
        chip.addEventListener('mouseleave', () => extra.hover && extra.hover(null));
      }
      served.append(chip);
    }
    body.append(served);
  }
  const items = node('ul', 'trait-list');
  // Effect hates show on the own line they turn, or on a line of their own (Run M12)
  const effects = placed ? effectHates(evaluation) : [];
  const hatedOf = (kind, trait) => {
    const group = hateOn(effects, kind, trait);
    return group ? { group, text: triggerText(group, { nameOf, pieceName }) } : null;
  };
  record.wants.forEach((trait, index) => items.append(traitLine('want', trait, placed ? evaluation.wants[index] : {}, nameOf, placed, index, false, hatedOf('want', trait))));
  if (placed) for (const judged of evaluation.wants.slice(record.wants.length)) items.append(perkWantLine(judged, nameOf));
  record.hates.forEach((trait, index) => items.append(traitLine('hate', trait, placed ? evaluation.hates[index] : {}, nameOf, placed, index, false, hatedOf('hate', trait))));
  for (const group of effects.filter((item) => !(item.triggered && shownOn(item, record)))) items.append(effectLine(group, nameOf, pieceName));
  if (record.dream) items.append(traitLine('dream', record.dream, placed ? evaluation.dream : {}, nameOf, placed, 0, !!extra && !!extra.dreamPending));
  body.append(items);
  const perks = extra ? extra.perks : restingPerks(record);
  if (perks.length > 0) body.append(perkDetail(perks, rarityOf(record)));
  if (placed && evaluation.happy) body.append(node('p', 'resident-happy', COPY.residentHappy));
}
