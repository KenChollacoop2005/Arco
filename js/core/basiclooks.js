import { basicByKey } from './arcology.js';
import { variantKey } from './grid.js';
import { mixSeed, hashString } from './rng.js';

const LOOK_SALT = 0x6c6f6f6b; // basic piece look seeds, apart from every other roll

// Look seed of a basic piece at its cell; its key, price and ports stay the plain piece's
export const lookSeed = (instance) => mixSeed(instance.seed >>> 0, LOOK_SALT + hashString(`${instance.x},${instance.y},${instance.z}`)) >>> 0;

// Basic Arcology pieces each get a seeded look where they stand; every other module is left as is
export function withLooks(modules) {
  return modules.map((instance) => (instance.lk === undefined && basicByKey(variantKey(instance)) ? { ...instance, lk: lookSeed(instance) } : instance));
}
