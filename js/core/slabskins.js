import { CELL_MM } from '../config.js';
import { box } from './kit.js';
import { hookNiche, CUT_PAST_MM } from './homelooks.js';

// Built-in skins of the basic slab (Run M8): its look pick lg 1 is Solid, 2 Panelled; 0 or none keeps the gallery look
export const SLAB_SKINS = ['solid', 'panelled']; // skin names in lg order from 1
export const SLAB_HOOKS = [[3, 17.12, 19.38, 1.12]]; // line hook of the basic slab: side, along, height, depth (pinned by a test)
const PANEL_MARGIN_MM = 3; // wall kept round the recessed panel
const PANEL_DEPTH_MM = 0.9; // recessed panel depth

// Built-in skins of the basic relay (Run M13): lg 1 Relay, 2 Relay with tower; none keeps its seeded tower
export const RELAY_SKINS = ['relay', 'tower']; // skin names in lg order from 1

// The utility look a basic relay wears by its pick: 0 plain, 1 the tower frame; null when it has no pick
export const relayLookOf = (worn) => (Number.isInteger(worn.lg) && worn.lg >= 1 && worn.lg <= RELAY_SKINS.length ? worn.lg - 1 : null);

// True for a one-cell, one-story deck: the basic slab's shape (the pergola never reaches the deck recipe)
export const isSlabPiece = (variant) => !!variant && variant.family === 'deck' && variant.fp === '1x1' && variant.h === 1;

// The built-in skin a slab wears, or null
export const slabSkinOf = (worn) => (isSlabPiece(worn) && Number.isInteger(worn.lg) && worn.lg >= 1 && worn.lg <= SLAB_SKINS.length ? SLAB_SKINS[worn.lg - 1] : null);

// A plain solid block, panelled with one large recessed panel a side when asked
export function slabBlock(kit, skin) {
  const { H, inset } = kit;
  kit.add('concrete', box(inset, inset, 0, CELL_MM - inset, CELL_MM - inset, H));
  if (skin === 'panelled') {
    for (const run of kit.walls) kit.cut(run.box(PANEL_MARGIN_MM, run.length - PANEL_MARGIN_MM, PANEL_MARGIN_MM, H - PANEL_MARGIN_MM, -CUT_PAST_MM, PANEL_DEPTH_MM));
  }
  for (const hook of SLAB_HOOKS) hookNiche(kit, hook);
}
