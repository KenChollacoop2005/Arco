import { basicByKey } from './arcology.js';
import { variantKey } from './grid.js';
import { mixSeed, hashString } from './rng.js';

const LOOK_SALT = 0x6c6f6f6b; // basic piece look seeds, apart from every other roll

// Look seed of a basic piece at its cell; its key, price and ports stay the plain piece's
export const lookSeed = (instance) => mixSeed(instance.seed >>> 0, LOOK_SALT + hashString(`${instance.x},${instance.y},${instance.z}`)) >>> 0;

let worn = new Map(); // basic piece key to the design seed it wears, set by the Arcology

// Arcology basic skins: {basic key: design seed}; an empty object clears them
export function wearBasic(seeds) {
  worn = new Map(Object.entries(seeds || {}));
}

// Basic Arcology pieces each get a seeded look where they stand, or the design they wear; every other module is left as is
export function withLooks(modules) {
  return modules.map((instance) => {
    if (instance.lk !== undefined) return instance;
    const key = variantKey(instance);
    if (!basicByKey(key)) return instance;
    return { ...instance, lk: worn.has(key) ? worn.get(key) : lookSeed(instance) };
  });
}
