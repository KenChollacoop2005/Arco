import { fileURLToPath } from 'node:url';
import { ARCOLOGY_CORE } from '../js/config.js';
import { d1, parsed } from './add-core.js';

const PLAN_COLUMNS = ['draft', 'filed']; // stored plans whose Core may move
const CENTRE = ARCOLOGY_CORE.cell; // the Core's home cell at the plinth centre
const empty = (column) => `json_array_length(json_extract(${column}, '$.pieces')) = 0`; // a plan with nothing built

// Arcologies with a stored plan that has nothing built and a Core off the centre
export const SELECT_SQL = `SELECT user_id, draft, filed FROM arcologies WHERE (draft IS NOT NULL AND ${empty('draft')}) OR (filed IS NOT NULL AND ${empty('filed')}) ORDER BY user_id;`;

// A plan with no pieces, lines or residents whose Core is off the centre
export function needsCentre(plan) {
  if (!plan || !Array.isArray(plan.pieces) || plan.pieces.length > 0 || !Array.isArray(plan.core)) return false;
  const wires = plan.wires || { connections: [], cuts: [] };
  if ((wires.connections || []).length > 0 || (wires.cuts || []).length > 0) return false;
  if (plan.residents && Object.keys(plan.residents).length > 0) return false;
  return plan.core[0] !== CENTRE[0] || plan.core[1] !== CENTRE[1];
}

// Each row's empty plans with the Core moved to the centre
export function centreRows(rows) {
  return rows.map((row) => {
    const plans = {};
    for (const column of PLAN_COLUMNS) {
      const plan = parsed(row[column]);
      if (needsCentre(plan)) plans[column] = { from: plan.core, plan: { ...plan, core: [...CENTRE] } };
    }
    return { userId: row.user_id, plans };
  });
}

// One UPDATE per moved plan, only while it still has nothing built
export const centreSql = (moved) => moved.flatMap((row) => Object.entries(row.plans).map(([column, result]) => `UPDATE arcologies SET ${column} = '${JSON.stringify(result.plan).replace(/'/g, "''")}' WHERE user_id = ${Number(row.userId)} AND ${empty(column)};`)).join('\n');

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const [rows] = d1('centre-select.sql', SELECT_SQL, where, persistTo, true).map((part) => part.results);
  const moved = centreRows(rows);
  for (const row of moved) for (const [column, result] of Object.entries(row.plans)) console.log(`#${row.userId} ${column}: Core from ${result.from.join(',')} to ${CENTRE.join(',')}`);
  console.log(`${moved.filter((row) => Object.keys(row.plans).length > 0).length} empty Arcologies with the Core off the centre`);
  const sql = centreSql(moved);
  if (!sql || flags.has('--dry')) return;
  d1('centre-update.sql', sql, where, persistTo);
  console.log('Core centred.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
