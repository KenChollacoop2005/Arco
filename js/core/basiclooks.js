import { basicByKey } from './arcology.js';
import { variantKey } from './grid.js';
import { mixSeed, hashString } from './rng.js';
import { LOOK_ERA, LOOK_SPAN } from '../config.js';
import { MAKEOVER_ERA, madeOverMark, madeOverShown } from './homelooks.js';
import { VARIED_SHAPE } from './homevariety.js';

const LOOK_SALT = 0x6c6f6f6b; // basic piece look seeds, apart from every other roll

// Look seed of a basic piece at its cell; its key, price and ports stay the plain piece's
export const lookSeed = (instance) => mixSeed(instance.seed >>> 0, LOOK_SALT + hashString(`${instance.x},${instance.y},${instance.z}`)) >>> 0;

// Look a basic piece locks in where it is first placed, with today's look era; moving it keeps this
// era 0: an older piece locking the look its cell always gave it
export const stampLook = (instance, era = LOOK_ERA) => (basicByKey(variantKey(instance)) ? { look: era * LOOK_SPAN + lookSeed(instance) } : {});

// A stored look as its seed and look era; looks stored before eras are era 0
export const lookParts = (look) => ({ lk: look % LOOK_SPAN, le: Math.floor(look / LOOK_SPAN) });

// A piece wearing a skin shows that design (ws: its seed, wm: its faces); basic pieces else their locked look, or one from their cell
export function withLooks(modules) {
  return modules.map((instance) => {
    if (instance.lk !== undefined) return instance;
    if (Number.isInteger(instance.ws)) return { ...instance, lk: instance.ws >>> 0, ...(Number.isInteger(instance.wm) ? { mask: instance.wm } : {}), ...(madeOverMark(instance.skin) ? { le: MAKEOVER_ERA, lg: 0, ms: madeOverMark(instance.skin) } : {}) };
    if (!basicByKey(variantKey(instance))) return instance;
    return Number.isInteger(instance.look) ? { ...instance, ...lookParts(instance.look) } : { ...instance, lk: lookSeed(instance) };
  });
}

// What Save skin keeps from a placed piece: the look it shows, as the design's seed
export function savedLook(instance) {
  const [shown] = withLooks([instance]);
  return shown.lk !== undefined ? { ...instance, seed: shown.lk >>> 0, mask: shown.mask, ...(madeOverShown(shown) ? { mo: shownShape(shown) } : {}) } : instance;
}

// The made-over shape a shown piece wears: a worn design's own, else the varied look
function shownShape(shown) {
  if (Array.isArray(shown.wd) && shown.wd[3]) return shown.wd[3];
  return shown.ms || VARIED_SHAPE;
}
