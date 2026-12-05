import { POWER_SUPPLY, POWER_RELAYS, WATER_SOURCES, SOURCE_FAMILIES, PUMP_KINDS, WATER_SOURCE_FAMILIES } from '../config.js';
import { hasPump, PT_POWER } from './catalog.js';
import { heightBonus, powerRole } from './power.js';
import { isBasicTank } from './fx.js';

// Power a source makes: the solved node when placed, else its role on floor 1
function powerOutput(variant, flows, placed) {
  const family = variant.family;
  if (!POWER_SUPPLY[family] && !variant.hub) return null;
  const nodes = (placed && flows && flows.services && flows.services.power && flows.services.power.nodes) || [];
  const solved = nodes.find((node) => node.module === variant.id && node.kind === 'source');
  const onPlinth = placed ? variant : { ...variant, z: 0 };
  const supply = solved ? solved.supply : family === 'wheelup' ? null : powerRole(onPlinth).supply;
  if (supply === null) return null;
  const bonus = placed && !variant.hub ? heightBonus(variant) : null;
  // Height against the standard supply in POWER_SUPPLY
  const height = bonus ? { floor: bonus.floor, delta: bonus.supply - POWER_SUPPLY[family][0] } : null;
  return { supply, height };
}

// Water a source pushes and a pump's head; a placed one reads its solved node; null for other modules
function waterOutput(variant, flows, placed) {
  const nodes = (placed && flows && flows.services && flows.services.water && flows.services.water.nodes) || [];
  const solved = nodes.find((node) => node.module === variant.id && (node.kind === 'source' || node.kind === 'pump') && !node.roof);
  if (solved && (SOURCE_FAMILIES[variant.family] || PUMP_KINDS[variant.family] || variant.hub || isBasicTank(variant))) return { supply: solved.supply, head: solved.head === undefined ? null : solved.head };
  if (SOURCE_FAMILIES[variant.family]) return { supply: WATER_SOURCES[SOURCE_FAMILIES[variant.family]][0], head: null };
  const pump = PUMP_KINDS[variant.family];
  if (!pump || !hasPump(variant)) return null;
  // Only a well makes water of its own; other pumps show their head
  const [supply, head] = WATER_SOURCES[pump];
  return { supply: WATER_SOURCE_FAMILIES.includes(variant.family) ? supply : 0, head };
}

// Relay reach and throughput: power rooms, junction boxes, power pass-throughs
function relayOutput(variant) {
  const row = POWER_RELAYS[variant.family] || (variant.jb || variant.pt === PT_POWER ? POWER_RELAYS.junction : null);
  return row ? { reach: row[0], carries: row[1] } : null;
}

// What a module gives out: power, water and relay rows, each null when none
export function serviceOutput(variant, flows = null) {
  const placed = variant.id !== undefined;
  return { power: powerOutput(variant, flows, placed), water: waterOutput(variant, flows, placed), relay: relayOutput(variant) };
}
