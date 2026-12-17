import { PIECE_ID_BASE, PORT_ERA } from '../config.js';
import { planModules, withArcologyRules } from './arcology.js';
import { hasPortEras } from './mounts.js';
import { serviceBase, checkWiring } from './wiring.js';

export const OLD_PORT_ERA = 0; // source ports before Run T9

// Every drawn line's check result for a plan
export const lineResults = (plan, groups = []) => checkWiring(serviceBase(withArcologyRules(planModules(plan, groups))), plan.wires).connections;

// Lines on one module that pass the drawing rules
function passingOn(plan, groups, id) {
  const results = lineResults(plan, groups);
  return plan.wires.connections.filter((line, index) => (line.a.module === id || line.b.module === id) && results[index].ok).length;
}

const withEra = (plan, index, era) => ({ ...plan, pieces: plan.pieces.map((piece, at) => (at === index ? { ...piece, pe: era } : piece)) });

// Unstamped pieces with port eras: the era keeping most of their lines, the old one on a tie
// Returns {plan, stamped: [{index, id, key, era, old, now}]}; old and now count passing lines
export function stampPortEras(plan, groups = []) {
  const modules = planModules(plan, groups);
  const open = plan.pieces.map((piece, index) => index).filter((index) => plan.pieces[index].pe === undefined && modules.some((instance) => instance.id === PIECE_ID_BASE + index && hasPortEras(instance)));
  let current = plan;
  const stamped = [];
  for (const index of open) {
    const id = PIECE_ID_BASE + index;
    const old = passingOn(withEra(current, index, OLD_PORT_ERA), groups, id);
    const now = passingOn(withEra(current, index, PORT_ERA), groups, id);
    const era = now > old ? PORT_ERA : OLD_PORT_ERA;
    current = withEra(current, index, era);
    stamped.push({ index, id, key: plan.pieces[index].key, era, old, now });
  }
  return { plan: current, stamped };
}
