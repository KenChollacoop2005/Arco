import { RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';

// Frame look per rarity: a plain colour each, no ornaments yet; common is for event Commons only
export const FRAME_STYLES = {
  common: { colour: 'var(--hairline)', ornament: 'none' },
  rare: { colour: 'var(--resident-rare)', ornament: 'none' },
  landmark: { colour: 'var(--resident-landmark)', ornament: 'none' },
  exotic: { colour: 'var(--resident-exotic)', ornament: 'none' },
};
export const ITEM_MOTIFS = {}; // held item id to its motif on the frame
export const EVENT_MARKS = {}; // event id to its mark on the frame
const NONE = 'none'; // no motif or mark, and the frame id of a plain Common
const NO_FRAME_COLOUR = 'transparent'; // a plain Common shows no frame at all

// Frame parts for an avatar or resident
export function frameFor(resident) {
  const rarity = resident && RESIDENT_RARITIES.includes(resident.rarity) ? resident.rarity : DEFAULT_RESIDENT_RARITY;
  const id = Object.hasOwn(FRAME_STYLES, rarity) ? rarity : DEFAULT_RESIDENT_RARITY;
  const style = FRAME_STYLES[id];
  const itemMotif = resident && Object.hasOwn(ITEM_MOTIFS, resident.heldItem) ? ITEM_MOTIFS[resident.heldItem] : NONE;
  const eventMark = resident && Object.hasOwn(EVENT_MARKS, resident.event) ? EVENT_MARKS[resident.event] : NONE;
  // A plain Common has no frame; an event Common keeps the plain frame until events are designed
  if (id === DEFAULT_RESIDENT_RARITY && !(resident && resident.event)) return { id: NONE, rarity, colour: NO_FRAME_COLOUR, ornament: NONE, itemMotif, eventMark };
  return { id, rarity, colour: style.colour, ornament: style.ornament, itemMotif, eventMark };
}

// Board row look from the same frame lookup, so a rare frame also styles its row
export function rowStyleFor(avatar) {
  const frame = frameFor(avatar);
  return { frame: frame.id, className: `row-frame-${frame.id}`, accent: frame.colour, ornament: frame.ornament };
}
