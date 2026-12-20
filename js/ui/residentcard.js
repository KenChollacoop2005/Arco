import { isWeirdo } from '../core/wantpairs.js';
import { COPY } from './copy.js';
import { PERKS } from '../config.js';
import { traitText, traitDetail, traitIcon, perkTier, withReason, preferenceChip } from './residentview.js';
import { residentOrigin } from '../core/roster.js';
import { residentSpec, collectedText } from '../core/residentcard.js';
import { residentId, noticeSpot, SIGN_INKS, NOTICE_OVERLAP, NOTICE_SIZE, NOTICE_VIEW } from '../core/residentid.js';
import { perkName, perkLine, perkDownside, perkRolls } from './perktext.js';
import { sexOfName } from '../core/names.js';
import { avatarFigureEl } from './profilepage.js';
import { makeResidentFigure, figureKey } from '../core/figure.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ID_PHOTO_SIZE = 112; // ID photo frame, px, framed as the profile avatar
const STAMP_VIEW = 100; // stamp view box, units
const STAMP_RINGS = [47, 41]; // stamp outer and inner ring radii, units
const STAMP_RING_WIDTHS = [3, 1.4]; // stamp ring line weights, units
const STAMP_TEXT_RADIUS = 33; // ring lettering path radius, units
const SIGN_PX = 1.25; // signature px per unit at hand size 1
const SIGN_AREA_PX = 58; // signature area height, fits the tallest hand
const VISITOR_SOURCES = ['infinite']; // sources stamped Visitor in green
const NOTICE_FRAMES = [[4, 4.5], [10, 1.4]]; // notice frame inset and line weight, units
const NOTICE_INK_SCALE = 3.2; // ragged ink edge strength, units
const two = (value) => Math.round(value * 100) / 100;
const PERMIT_PHOTO_SIZE = 58; // ghost photo on the works permit, px
const BARCODE_BARS = 46; // bars in the permit barcode
const BARCODE_VIEW = [200, 28]; // barcode view box, units
const PERMIT_SALT = 0x7065; // keeps permit numbers apart from the ID number

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const nameIn = (table, id) => table[id] || id;
const numberText = (value, digits = 2) => String(Math.round(value * 10 ** digits) / 10 ** digits);

// Rarity tag in its colour
export function rarityTag(rarity) {
  const tag = node('span', 'rarity-tag', COPY.rarityNames[rarity] || rarity);
  tag.dataset.rarity = rarity;
  return tag;
}

function metaRow(list, label, value) {
  list.append(node('dt', '', label), node('dd', '', value));
}

// Personality: wants, hates and dream with the puzzle card icons
function personality(record, nameOf) {
  const column = node('section', 'id-card-col id-card-personality');
  column.append(node('h4', 'id-card-heading', COPY.cardPersonality));
  const group = (kind, heading, traits) => {
    const block = node('div', 'id-card-traits');
    block.append(node('p', 'id-card-sub', heading));
    const list = node('ul', 'id-card-trait-list');
    if (traits.length === 0) list.append(node('li', 'id-card-trait is-none', COPY.residentNoHates));
    for (const trait of traits) {
      const label = traitText(kind, trait, nameOf);
      const item = node('li', 'id-card-trait');
      item.dataset.kind = kind;
      item.append(traitIcon(kind, true, label), node('span', '', label));
      list.append(withReason(item, traitDetail(kind, trait, nameOf)));
    }
    block.append(list);
    column.append(block);
  };
  group('want', COPY.residentWants, record.wants);
  // Housing preference: a chip in the wants list
  const prefers = record.perks && record.perks.prefers;
  if (prefers) {
    const item = node('li', 'id-card-trait is-prefer');
    item.append(preferenceChip(prefers));
    column.lastChild.querySelector('.id-card-trait-list').append(item);
  }
  group('hate', COPY.residentHates, record.hates);
  if (record.dream) group('dream', COPY.residentDream, [record.dream]);
  return column;
}

// One range bar: track, marker at the value, the value beside it
function rangeBar(entry) {
  const row = node('div', 'id-card-bar');
  row.dataset.key = entry.key;
  const label = node('span', 'id-card-bar-label', COPY.cardBars[entry.key]);
  const track = node('span', 'id-card-track');
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', COPY.cardBars[entry.key]);
  track.setAttribute('aria-valuemin', String(entry.min));
  track.setAttribute('aria-valuemax', String(entry.max));
  track.setAttribute('aria-valuenow', String(entry.value));
  const marker = node('span', 'id-card-marker');
  marker.style.setProperty('--at', String(entry.share));
  track.append(marker);
  const value = entry.key === 'height' ? fill(COPY.cardMetres, { value: numberText(entry.value) }) : entry.key === 'build' ? nameIn(COPY.cardBuilds, entry.name) : nameIn(COPY.cardHeads, String(entry.value));
  row.append(label, track, node('span', 'id-card-bar-value', value));
  return row;
}

function buildColumn(spec) {
  const column = node('section', 'id-card-col id-card-build');
  column.append(node('h4', 'id-card-heading', COPY.cardBuild));
  for (const entry of spec.bars) column.append(rangeBar(entry));
  const facts = node('dl', 'id-card-facts');
  const swatch = node('dd', 'id-card-swatch');
  const chip = node('span', 'id-card-chip');
  chip.style.setProperty('--swatch', spec.clothing);
  swatch.append(chip, node('span', 'id-card-hex', spec.clothing));
  facts.append(node('dt', '', COPY.cardClothing), swatch);
  metaRow(facts, COPY.cardAccessory, nameIn(COPY.cardFeatures, spec.accessory));
  metaRow(facts, COPY.cardHeld, nameIn(COPY.cardCarried, spec.held));
  column.append(facts);
  return column;
}

// Every number behind the bars, closed by default
function detailsDrawer(spec) {
  const drawer = node('details', 'id-card-details');
  drawer.append(node('summary', '', COPY.cardDetails));
  const list = node('dl', 'id-card-numbers');
  for (const entry of spec.bars) metaRow(list, COPY.cardBars[entry.key], fill(COPY.cardRange, { value: numberText(entry.value), min: numberText(entry.min), max: numberText(entry.max) }));
  metaRow(list, COPY.cardShape, nameIn(COPY.cardShapes, spec.profile));
  metaRow(list, COPY.cardClothing, spec.clothing);
  metaRow(list, COPY.cardBottom, spec.bottom);
  metaRow(list, COPY.cardItemColour, spec.item);
  metaRow(list, COPY.cardPattern, spec.pattern ? `${nameIn(COPY.cardPatterns, spec.pattern.kind)}, ${spec.pattern.on}, ${spec.pattern.colour}` : COPY.cardNone);
  metaRow(list, COPY.cardLooks, String(spec.looks));
  drawer.append(list);
  return drawer;
}

// Office stamp: two rings, lettering round the edge, a word in the middle
function stampSvg(spot, key, visitor) {
  const half = STAMP_VIEW / 2;
  const svg = svgNode('svg', { class: 'rid-stamp', viewBox: `0 0 ${STAMP_VIEW} ${STAMP_VIEW}`, 'aria-hidden': 'true' });
  svg.setAttribute('data-stamp', visitor ? 'visitor' : 'admitted');
  svg.style.setProperty('--stamp-turn', `${spot.turn}deg`);
  svg.style.setProperty('--stamp-x', String(spot.x));
  svg.style.setProperty('--stamp-y', String(spot.y));
  STAMP_RINGS.forEach((radius, index) => svg.append(svgNode('circle', { cx: half, cy: half, r: radius, fill: 'none', 'stroke-width': STAMP_RING_WIDTHS[index] })));
  const pathId = `rid-stamp-ring-${key}`;
  const r = STAMP_TEXT_RADIUS;
  svg.append(svgNode('path', { id: pathId, d: `M${half - r} ${half}a${r} ${r} 0 1 1 ${r * 2} 0a${r} ${r} 0 1 1 ${-r * 2} 0`, fill: 'none', stroke: 'none' }));
  const ring = svgNode('text', { class: 'rid-stamp-ring' });
  const along = svgNode('textPath', { href: `#${pathId}`, textLength: Math.round(2 * Math.PI * r - 8), lengthAdjust: 'spacing' });
  along.textContent = `${COPY.idStampRing} ·`;
  ring.append(along);
  const centre = svgNode('text', { class: 'rid-stamp-centre', x: half, y: half + 4, 'text-anchor': 'middle' });
  centre.textContent = visitor ? COPY.idStampVisitor : COPY.idStampCentre;
  svg.append(ring, centre, svgNode('path', { d: `M${half - 20} ${half - 10}h40M${half - 20} ${half + 10}h40`, fill: 'none', 'stroke-width': 1.2 }));
  return svg;
}

// Notice to vacate: a rectangular stamp slammed on beside the office stamp, ragged with excess ink
function noticeSvg(stamp, looks) {
  const spot = noticeSpot(looks);
  const [width, height] = NOTICE_VIEW;
  const svg = svgNode('svg', { class: 'rid-notice', viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
  svg.style.setProperty('--stamp-x', String(stamp.x));
  svg.style.setProperty('--stamp-y', String(stamp.y));
  svg.style.setProperty('--notice-turn', `${spot.turn}deg`);
  svg.style.setProperty('--notice-rise', String(spot.rise));
  svg.style.setProperty('--notice-overlap', String(NOTICE_OVERLAP));
  svg.style.setProperty('--notice-width', String(NOTICE_SIZE[0]));
  svg.style.setProperty('--notice-height', String(NOTICE_SIZE[1]));
  const filterId = `rid-notice-ink-${looks}`;
  const filter = svgNode('filter', { id: filterId, x: '-10%', y: '-20%', width: '120%', height: '140%' });
  filter.append(svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.85, numOctaves: 2, seed: looks % 1000, result: 'grain' }));
  filter.append(svgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'grain', scale: NOTICE_INK_SCALE }));
  const defs = svgNode('defs');
  defs.append(filter);
  const ink = svgNode('g', { filter: `url(#${filterId})` });
  for (const [inset, weight] of NOTICE_FRAMES) ink.append(svgNode('rect', { x: inset, y: inset, width: width - inset * 2, height: height - inset * 2, fill: 'none', 'stroke-width': weight }));
  const words = svgNode('text', { class: 'rid-notice-text', x: width / 2, y: height / 2 + 6, 'text-anchor': 'middle', textLength: width - 34, lengthAdjust: 'spacingAndGlyphs' });
  words.textContent = COPY.noticeStamp;
  ink.append(words);
  for (const blot of spot.blots) ink.append(svgNode('ellipse', { cx: blot.x, cy: blot.y, rx: blot.rx, ry: blot.ry }));
  svg.append(defs, ink);
  for (const splat of spot.splats) svg.append(svgNode('circle', { class: 'rid-notice-splat', cx: splat.x, cy: splat.y, r: splat.r }));
  return svg;
}

// Weirdo: a game stamp on the photo for a resident with an impossible pair
export function weirdoStamp() {
  const stamp = node('span', 'rid-weirdo', COPY.weirdoStamp);
  stamp.title = COPY.weirdoTip;
  stamp.tabIndex = 0;
  stamp.setAttribute('aria-label', `${COPY.weirdoStamp}. ${COPY.weirdoTip}`);
  return stamp;
}

// Signature in the resident's own hand over a line, its small label below
function signatureEl(signature) {
  const { box, hand } = signature;
  const wrap = node('div', 'rid-sign');
  wrap.style.setProperty('--rid-sign-height', `${SIGN_AREA_PX}px`);
  // Never taller than the fixed area
  const scale = Math.min(SIGN_PX * hand.size, SIGN_AREA_PX / box[3]);
  const svg = svgNode('svg', { class: 'rid-signature', viewBox: box.join(' '), width: Math.round(box[2] * scale), height: Math.round(box[3] * scale), 'aria-hidden': 'true' });
  svg.dataset.ink = hand.ink;
  svg.append(svgNode('path', { d: signature.d, fill: 'none', stroke: SIGN_INKS[hand.ink], 'stroke-width': hand.pen, 'stroke-linecap': 'round', 'stroke-linejoin': hand.angular ? 'miter' : 'round' }));
  // Downstrokes press harder
  if (signature.press) svg.append(svgNode('path', { class: 'rid-signature-press', d: signature.press, fill: 'none', stroke: SIGN_INKS[hand.ink], 'stroke-width': two(hand.pen * (1 + hand.pressure)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const line = node('div', 'rid-sign-line');
  line.append(svg);
  wrap.append(line, node('span', 'rid-label', COPY.idSignature));
  return wrap;
}

function field(list, label, value, className = '') {
  const holder = node('div', `rid-field ${className}`.trim());
  holder.append(node('dt', 'rid-label', label), node('dd', '', value));
  list.append(holder);
  return holder;
}

// The ID photo shows the resident's real look: finish, Landmark item, Exotic design and event mark
export function idPhotoFigure(record, rarity) {
  const shown = { ...record, rarity };
  return { key: `tier-${figureKey(shown)}`, figure: makeResidentFigure(shown) };
}

// Resident ID: photo, number, name, issue date, source, signature, machine line
function residentIdCard(record, origin, id, notice = false, perks = null) {
  const card = node('article', 'resident-id');
  card.dataset.rarity = origin.rarity;
  if (id.holo) card.dataset.holo = 'true';
  card.setAttribute('aria-label', fill(COPY.idLabel, { name: record.name }));
  const head = node('header', 'rid-head');
  const named = node('span', 'rid-title');
  named.append(rarityTag(origin.rarity), node('span', 'rid-heading', COPY.idHeading));
  head.append(named, node('span', 'rid-number', id.number));
  // Rarity strip down the left edge; .rid-band-holo is the hook for a later shimmer
  const band = node('div', 'rid-band');
  band.setAttribute('aria-hidden', 'true');
  band.append(node('span', 'rid-band-holo'));
  const photo = node('div', 'rid-photo');
  photo.append(avatarFigureEl({ ...record, rarity: origin.rarity }, `id:${record.looks}`, ID_PHOTO_SIZE, idPhotoFigure(record, origin.rarity)));
  const fields = node('dl', 'rid-fields');
  const nameField = field(fields, COPY.idName, record.name, 'rid-name');
  nameField.style.setProperty('--rid-name-chars', String(Math.max(1, String(record.name).length)));
  field(fields, COPY.idIssued, collectedText(origin.collected));
  field(fields, COPY.idSource, nameIn(COPY.residentSources, origin.source));
  field(fields, COPY.idClass, COPY.rarityNames[origin.rarity] || origin.rarity);
  field(fields, COPY.idSex, record.sex || sexOfName(record.name), 'rid-sex');
  const side = node('div', 'rid-side');
  side.append(fields);
  // Perks at a glance on the front: a small name tag each
  const perkIds = perks && Array.isArray(perks.perks) ? perks.perks.map((perk) => perk.id) : [];
  if (perkIds.length > 0) {
    const tags = node('p', 'perk-tags rid-perks');
    tags.setAttribute('aria-label', COPY.idPerks);
    for (const perkId of perkIds) tags.append(node('span', 'perk-tag', perkName(perkId)));
    side.append(tags);
  }
  side.append(signatureEl(id.signature));
  const body = node('div', 'rid-body');
  body.append(photo, side);
  const machine = node('p', 'rid-mrz', id.machine);
  machine.setAttribute('aria-hidden', 'true');
  card.append(head, band, body, machine, stampSvg(id.stamp, record.looks, VISITOR_SOURCES.includes(origin.source)));
  if (notice) {
    card.dataset.notice = 'true';
    card.append(noticeSvg(id.stamp, record.looks));
  }
  if (isWeirdo(record)) photo.append(weirdoStamp());
  return card;
}

// Equip to profile under the ID; reads Equipped while it is the avatar
function equipRow(record, equipped, equip) {
  const actions = node('div', 'id-card-actions');
  const button = node('button', 'primary id-card-equip');
  button.type = 'button';
  const status = node('span', 'id-card-status');
  status.setAttribute('role', 'status');
  const setEquipped = (on) => {
    button.textContent = on ? COPY.cardEquipped : COPY.cardEquip;
    button.disabled = on;
    button.classList.toggle('is-equipped', on);
  };
  setEquipped(equipped(record));
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = COPY.accountWorking;
    const result = await equip(record);
    status.textContent = result.ok ? COPY.cardEquipDone : COPY.accountErrors[result.error] || COPY.accountErrors.server;
    setEquipped(result.ok || equipped(record));
  });
  actions.append(button, status);
  return actions;
}

// Temperament in the File, for Rare and up
function temperamentSection(temperament) {
  const section = node('section', 'id-card-perks');
  section.append(node('h4', 'id-card-heading', COPY.temperamentTitle));
  const facts = node('dl', 'id-card-facts');
  metaRow(facts, temperament.word, temperament.rule);
  section.append(facts);
  return section;
}

// Barcode bars from a text, the same every time
function barcodeSvg(text) {
  const svg = svgNode('svg', { class: 'permit-barcode', viewBox: `0 0 ${BARCODE_VIEW[0]} ${BARCODE_VIEW[1]}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  let state = PERMIT_SALT;
  for (const char of text) state = (state * 31 + char.charCodeAt(0)) >>> 0;
  const roll = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const step = BARCODE_VIEW[0] / BARCODE_BARS;
  for (let bar = 0; bar < BARCODE_BARS; bar++) {
    const width = step * (0.25 + roll() * 0.55);
    svg.append(svgNode('rect', { x: two(bar * step), y: 0, width: two(width), height: BARCODE_VIEW[1] }));
  }
  return svg;
}

// A perk roll as a thin track from its minimum to maximum, a marker at the value and a label
function rollMeter(roll) {
  const meter = node('div', 'permit-roll');
  meter.dataset.band = roll.band;
  const track = node('span', 'permit-roll-track');
  track.setAttribute('aria-hidden', 'true');
  const mark = node('span', 'permit-roll-mark');
  mark.style.left = `${Math.round(roll.share * 1000) / 10}%`;
  track.append(mark);
  meter.append(track, node('p', 'permit-roll-text', roll.text));
  return meter;
}

// Permit number from the ID number: same digits, own order and prefix
const permitNumber = (number) => `WP ${String(number).replace(/\D/g, '').split('').reverse().join('').padStart(6, '0').slice(0, 6)}`;

// Works permit: the resident's perks in full, styled as a work licence under the ID
function permitCard(record, origin, id, perks) {
  const card = node('article', 'resident-permit');
  card.dataset.rarity = origin.rarity;
  card.setAttribute('aria-label', fill(COPY.permitLabel, { name: record.name }));
  const head = node('header', 'permit-head');
  head.append(node('span', 'permit-title', COPY.permitHeading), node('span', 'permit-class', fill(COPY.permitClass, { tier: (COPY.rarityNames[origin.rarity] || origin.rarity).charAt(0) })));
  const side = node('div', 'permit-side');
  const chip = node('span', 'permit-chip');
  chip.setAttribute('aria-hidden', 'true');
  const ghost = node('div', 'permit-photo');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.append(avatarFigureEl({ ...record, rarity: origin.rarity }, `permit:${record.looks}`, PERMIT_PHOTO_SIZE, idPhotoFigure(record, origin.rarity)));
  const seal = node('span', 'permit-seal');
  seal.setAttribute('aria-hidden', 'true');
  side.append(ghost, seal);
  const main = node('div', 'permit-main');
  const facts = node('dl', 'permit-facts');
  field(facts, COPY.permitHolder, record.name, 'permit-holder');
  field(facts, COPY.permitNumber, permitNumber(id.number));
  field(facts, COPY.permitValid, COPY.permitValidWhere);
  // Chip top right, across from the photo, like a smart card
  const top = node('div', 'permit-top');
  top.append(facts, chip);
  main.append(top);
  main.append(node('h4', 'permit-label', COPY.permitEndorsements));
  const list = node('ul', 'permit-perks');
  for (const perk of perks.perks) {
    const item = node('li', 'permit-perk');
    item.dataset.kind = PERKS[perk.id] ? PERKS[perk.id].kind : '';
    item.dataset.tier = perkTier(perk);
    const icon = traitIcon('perk', true, perkName(perk.id));
    icon.dataset.tier = perkTier(perk);
    const text = node('div', 'permit-perk-text');
    text.append(node('strong', 'permit-perk-name', perkName(perk.id)), node('p', 'permit-perk-up', perkLine(perk.id, perk.values)));
    if (perkDownside(perk.id)) text.append(node('p', 'permit-perk-down', fill(COPY.permitRestriction, { text: perkDownside(perk.id) })));
    for (const roll of perkRolls(perk, origin.rarity)) text.append(rollMeter(roll));
    item.append(icon, text);
    list.append(item);
  }
  main.append(list);
  if (perks.prefers) main.append(preferenceChip(perks.prefers));
  const body = node('div', 'permit-body');
  body.append(side, main);
  const foot = node('footer', 'permit-foot');
  foot.append(barcodeSvg(id.number), node('span', 'permit-office', COPY.permitOffice));
  card.append(head, body, foot);
  return card;
}

const hasPerks = (perks) => !!perks && Array.isArray(perks.perks) && perks.perks.length > 0;

// A saved resident's ID card and File; perk {type, size} shows under the card, notice stamps the card
// perks: rolled perks {perks, prefers}; temperament: {word, rule} for Rare and up
export function renderResidentCard(body, record, { nameOf, equipped, equip, perk = null, notice = false, perks = null, temperament = null }) {
  const origin = residentOrigin(record);
  const spec = residentSpec(record.looks);
  const id = residentId(record, origin.rarity);
  const idColumn = node('div', 'resident-id-col');
  // ID, then the works permit when the resident has perks, then Equip
  const idCard = residentIdCard(record, origin, id, notice, perks);
  idColumn.append(idCard);
  if (hasPerks(perks)) {
    // Permit shares the ID card's row size
    idColumn.classList.add('has-permit');
    idColumn.append(permitCard(record, origin, id, perks));
  }
  idColumn.append(equipRow(record, equipped, equip));
  if (perk && !perks) idColumn.append(node('p', 'id-card-perk', fill(COPY.perkLine, { type: COPY.perkNames[perk.type] || perk.type, size: perk.size })));
  const file = node('article', 'id-card resident-file');
  file.dataset.rarity = origin.rarity;
  const head = node('header', 'id-card-head');
  const title = node('div', 'id-card-title');
  title.append(rarityTag(origin.rarity), node('h3', 'id-card-name', COPY.fileHeading));
  head.append(title, node('span', 'rid-number', id.number));
  const columns = node('div', 'id-card-cols');
  columns.append(personality(record, nameOf), buildColumn(spec));
  file.append(head, columns, ...(temperament ? [temperamentSection(temperament)] : []), detailsDrawer(spec));
  const pair = node('div', 'resident-pair');
  pair.append(idColumn, file);
  body.replaceChildren(pair);
  return pair;
}
