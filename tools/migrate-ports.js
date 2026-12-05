import { fileURLToPath } from 'node:url';
import { ARCOLOGY_PLAN_PORTS } from '../js/config.js';
import { migratePorts, needsPorts } from '../js/core/portmigrate.js';
import { d1, parsed } from './add-core.js';

const PLAN_COLUMNS = ['draft', 'filed']; // stored plans that get the new ports
const older = (column) => `IFNULL(json_extract(${column}, '$.ports'), 1) < ${ARCOLOGY_PLAN_PORTS}`; // plan at an older port version

// Arcologies with a stored plan at an older port version
export const SELECT_SQL = `SELECT user_id, seed, draft, filed FROM arcologies WHERE (draft IS NOT NULL AND ${older('draft')}) OR (filed IS NOT NULL AND ${older('filed')}) ORDER BY user_id;`;

// Each row's plans with the new ports; a plan already moved, or none, is left alone
export function portRows(rows) {
  return rows.map((row) => {
    const plans = {};
    for (const column of PLAN_COLUMNS) {
      const plan = parsed(row[column]);
      if (!plan || !needsPorts(plan)) continue;
      plans[column] = migratePorts(plan, row.seed);
    }
    return { userId: row.user_id, plans };
  });
}

// One UPDATE per migrated plan, only while it still has older ports
export const portSql = (migrated) => migrated.flatMap((row) => Object.entries(row.plans).filter(([, result]) => result).map(([column, result]) => `UPDATE arcologies SET ${column} = '${JSON.stringify(result.plan).replace(/'/g, "''")}' WHERE user_id = ${Number(row.userId)} AND ${older(column)};`)).join('\n');

// One line per plan: lines moved, redrawn, and any not rejoined
export function describe(row, column, result) {
  if (!result) return `#${row.userId} ${column}: plan unreadable, left as it was`;
  const dropped = result.dropped.length > 0 ? `; dropped: ${result.dropped.map((line) => `${line.type} ${line.a} to ${line.b}`).join(', ')}` : '; nothing dropped';
  return `#${row.userId} ${column}: ${result.moved} lines moved to the new ports, ${result.redrawn} redrawn${dropped}`;
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const [rows] = d1('ports-select.sql', SELECT_SQL, where, persistTo, true).map((part) => part.results);
  const migrated = portRows(rows);
  for (const row of migrated) for (const [column, result] of Object.entries(row.plans)) console.log(describe(row, column, result));
  console.log(`${rows.length} Arcologies with older ports`);
  const sql = portSql(migrated);
  if (!sql || flags.has('--dry')) return;
  d1('ports-update.sql', sql, where, persistTo);
  console.log('Ports updated.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
