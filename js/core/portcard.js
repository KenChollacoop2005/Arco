import { stillHead } from './water.js';
import { FAMILIES } from './catalog.js';
import { portSkin } from './portview.js';
import { heightBonus } from './power.js';
import { arcologyHeightShare } from './fx.js';
import { isJoinedPump, joinedMainOf } from './mainjoin.js';
import { NO_SCALE, shownUnits, exactUnits } from './units.js';

const STRING_LISTS = ['pipes', 'wires', 'lines', 'lights']; // service lists that end on ports
const round = exactUnits; // card numbers exact, never rounded to a hundredth
const sameEnd = (end, port) => end.module === port.module && end.index === port.index;
const labelOf = (modules, id) => {
  const instance = modules.find((entry) => entry.id === id);
  return instance ? FAMILIES[instance.family].label : String(id);
};

// Facts per skin: key, value and unit, read from the services plan
function facts(skin, port, services, instance, arcology = false, modules = null) {
  const power = services.power || {};
  const water = services.water || {};
  const nodeOf = (list, test) => (list || []).find((node) => node.module === port.module && test(node));
  if (skin === 'power-source') {
    const node = nodeOf(power.nodes, (entry) => entry.kind === 'source');
    if (!node) return [];
    const height = instance ? heightBonus(instance) : null;
    // The Arcology's bonus is a share of the piece's own output
    const arcShare = height && arcology ? arcologyHeightShare(instance) : null;
    const bonus = !height ? [] : [arcShare !== null ? { key: 'heightBonus', value: `+${Math.round(arcShare * 100)}%`, unit: '' } : { key: 'heightBonus', value: height.bonus, unit: 'units', plus: true }, { key: 'floor', value: height.floor }];
    return [{ key: 'supply', value: round(node.supply), unit: 'units' }, ...bonus, { key: 'reach', value: node.reach, unit: 'cells' }];
  }
  if (skin === 'power-relay') {
    const node = nodeOf(power.nodes, (entry) => entry.kind === 'relay');
    if (!node) return [];
    const state = (power.consumers || {})[node.id];
    return [{ key: 'reachGiven', value: node.reach, unit: 'cells' }, { key: 'throughput', value: round(state ? state.received : 0), of: node.throughput, unit: 'units' }];
  }
  if (skin === 'power') {
    const report = (power.consumers || {})[port.module];
    return report && !report.relay ? [{ key: 'demand', value: round(report.demand), unit: 'units' }, { key: 'status', value: report.status }] : [{ key: 'status', value: 'none' }];
  }
  if (skin === 'water-source') {
    const node = nodeOf(water.nodes, (entry) => ['source', 'pump'].includes(entry.kind));
    if (!node) return [];
    const head = node.head === null || node.head === undefined ? stillHead(node) : node.head;
    // A joined pump gives the main's water
    const main = modules && isJoinedPump(instance) ? joinedMainOf(modules, instance) : null;
    const mainNode = main ? (water.nodes || []).find((entry) => entry.module === main.id && entry.kind === 'source') : null;
    return [{ key: 'units', value: round((mainNode || node).supply), unit: 'units' }, { key: 'head', value: head, gravity: node.head === null || node.head === undefined }];
  }
  if (skin === 'water-in') {
    const report = (water.consumers || {})[port.module];
    if (report) return [{ key: 'received', value: round(report.received), of: round(report.demand), unit: 'units' }];
    const solved = water.solved && water.solved.nodes ? water.solved.nodes[String(port.module)] : null;
    return [{ key: 'received', value: round(solved ? solved.received : 0), unit: 'units' }];
  }
  if (skin === 'water-out') {
    const flowing = (services.pipes || []).filter((pipe) => sameEnd(pipe.from, port)).reduce((sum, pipe) => sum + (pipe.units || 0), 0);
    return [{ key: 'flowing', value: round(flowing), unit: 'units' }];
  }
  return [];
}

// Unit facts in shown units: power skins by the power scale, water skins by the water scale
function scaled(list, skin, scale) {
  const need = skin.startsWith('power') ? 'power' : 'water';
  return list.map((fact) => (fact.unit !== 'units' ? fact : { ...fact, value: round(shownUnits(fact.value, need, scale)), ...(fact.of !== undefined ? { of: round(shownUnits(fact.of, need, scale)) } : {}) }));
}

// What a port's hover card says: kind, module, lines on it and its numbers
// arcology: the Arcology's height rule, a share of the piece's own output; scale: shown units
export function portCard(port, { modules, services, arcology = false, scale = NO_SCALE }) {
  const instance = modules.find((entry) => entry.id === port.module) || null;
  const skin = portSkin(port, instance);
  const ends = [];
  for (const list of STRING_LISTS) {
    for (const string of (services && services[list]) || []) {
      if (sameEnd(string.from, port)) ends.push(string.to.module);
      else if (sameEnd(string.to, port)) ends.push(string.from.module);
    }
  }
  return {
    skin,
    ...(skin === 'water-source' && isJoinedPump(instance) ? { pumped: true } : {}),
    module: instance ? FAMILIES[instance.family].label : String(port.module),
    used: Math.min(ends.length, port.capacity),
    capacity: port.capacity,
    to: ends.map((id) => labelOf(modules, id)),
    facts: services ? scaled(facts(skin, port, services, instance, arcology, modules), skin, scale).map((fact) => (fact.plus ? { key: fact.key, value: `+${fact.value}`, unit: fact.unit } : fact)) : [],
  };
}
