import { basicByKey } from './arcology.js';
import { variantKey } from './grid.js';
import { mixSeed, hashString } from './rng.js';

const LOOK_SALT = 0x6c6f6f6b; // basic piece look seeds, apart from every other roll

// Look seed of a basic piece at its cell; its key, price and ports stay the plain piece's
export const lookSeed = (instance) => mixSeed(instance.seed >>> 0, LOOK_SALT + hashString(`${instance.x},${instance.y},${instance.z}`)) >>> 0;

// Look a basic piece locks in where it is first placed; moving it keeps this
export const stampLook = (instance) => (basicByKey(variantKey(instance)) ? { look: lookSeed(instance) } : {});

// A piece wearing a skin shows that design (ws: its seed); basic pieces else their locked look, or one from their cell
export function withLooks(modules) {
  return modules.map((instance) => {
    if (instance.lk !== undefined) return instance;
    if (Number.isInteger(instance.ws)) return { ...instance, lk: instance.ws >>> 0 };
    if (!basicByKey(variantKey(instance))) return instance;
    return { ...instance, lk: Number.isInteger(instance.look) ? instance.look : lookSeed(instance) };
  });
}
