import { fileURLToPath } from 'node:url';
import { ownedGroups } from '../js/core/arcology.js';
import { migrateGutters } from '../js/core/portmigrate.js';
import { d1, parsed } from './add-core.js';

const PLAN_COLUMNS = ['draft', 'filed']; // stored plans checked for gutter lines

// Arcologies with a stored plan, and their owned pieces
export const SELECT_SQL = `SELECT user_id, seed, draft, filed FROM arcologies WHERE draft IS NOT NULL OR filed IS NOT NULL ORDER BY user_id;
SELECT user_id, family, fp, rarity, seed FROM owned_pieces WHERE user_id IN (SELECT user_id FROM arcologies);`;

// Each row's plans with gutter lines taken out and rejoined; a plan with none is left alone
export function gutterRows(rows, pieceRows = []) {
  return rows.map((row) => {
    const plans = {};
    for (const column of PLAN_COLUMNS) {
      const plan = parsed(row[column]);
      if (!plan) continue;
      const result = migrateGutters(plan, row.seed, ownedGroups(pieceRows.filter((piece) => piece.user_id === row.user_id), plan.skins || {}));
      if (!result || result.removed.length > 0) plans[column] = result;
    }
    return { userId: row.user_id, plans };
  });
}

// One UPDATE per changed plan
export const gutterSql = (migrated) => migrated.flatMap((row) => Object.entries(row.plans).filter(([, result]) => result).map(([column, result]) => `UPDATE arcologies SET ${column} = '${JSON.stringify(result.plan).replace(/'/g, "''")}' WHERE user_id = ${Number(row.userId)};`)).join('\n');

const listed = (lines) => lines.map((line) => `${line.type} ${line.a} to ${line.b}`).join(', ');

// One line per plan: gutter lines taken out, redrawn, and any not rejoined
export function describe(row, column, result) {
  if (!result) return `#${row.userId} ${column}: plan unreadable, left as it was`;
  const dropped = result.dropped.length > 0 ? `; dropped: ${listed(result.dropped)}` : '; nothing dropped';
  return `#${row.userId} ${column}: gutter lines ${listed(result.removed)}; ${result.redrawn} redrawn${dropped}`;
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const [rows, pieceRows] = d1('gutters-select.sql', SELECT_SQL, where, persistTo, true).map((part) => part.results);
  const migrated = gutterRows(rows, pieceRows);
  for (const row of migrated) for (const [column, result] of Object.entries(row.plans)) console.log(describe(row, column, result));
  console.log(`${migrated.filter((row) => Object.keys(row.plans).length > 0).length} of ${rows.length} Arcologies had gutter lines`);
  const sql = gutterSql(migrated);
  if (!sql || flags.has('--dry')) return;
  d1('gutters-update.sql', sql, where, persistTo);
  console.log('Gutter lines updated.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
