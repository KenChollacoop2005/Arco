import { fileURLToPath } from 'node:url';
import { cleanPlan, ownedGroups } from '../js/core/arcology.js';
import { stampPortEras, lineResults, OLD_PORT_ERA } from '../js/core/portera.js';
import { d1, parsed } from './add-core.js';
import { designsFrom } from './verify-arcology.js';

const PLAN_COLUMNS = ['draft', 'filed']; // stored plans checked and stamped
const ERA_NAMES = { [OLD_PORT_ERA]: 'old layout' }; // era words in the listing; others are the Run T9 layout
const NEW_NAME = 'Run T9 layout'; // the newer layout's name in the listing

// Every player's plans: each unstamped piece's era, and each drawn line that fails, with why
export function checkRows(rows, pieceRows = [], designRows = []) {
  const mine = (list, userId) => list.filter((entry) => entry.user_id === userId);
  return rows.map((row) => {
    const plans = {};
    for (const column of PLAN_COLUMNS) {
      const plan = cleanPlan(parsed(row[column]));
      if (!plan) continue;
      const groups = ownedGroups(mine(pieceRows, row.user_id), plan.skins, designsFrom(mine(designRows, row.user_id)));
      const result = stampPortEras(plan, groups);
      const results = lineResults(result.plan, groups);
      const failing = result.plan.wires.connections.map((line, index) => (results[index].ok ? null : { index, type: line.type, a: line.a, b: line.b, reason: results[index].reason })).filter(Boolean);
      plans[column] = { stamped: result.stamped, failing };
    }
    return { userId: row.user_id, plans };
  });
}

// One UPDATE per plan with stamps: only the pieces' pe fields, each while still unstamped and the same piece
export const stampSql = (checked) => checked.flatMap((row) => Object.entries(row.plans).filter(([, result]) => result.stamped.length > 0).map(([column, result]) => {
  const sets = result.stamped.map((entry) => `'$.pieces[${entry.index}].pe', ${Number(entry.era)}`).join(', ');
  const guards = result.stamped.map((entry) => `json_extract(${column}, '$.pieces[${entry.index}].pe') IS NULL AND json_extract(${column}, '$.pieces[${entry.index}].key') = '${entry.key.replace(/'/g, "''")}'`).join(' AND ');
  return `UPDATE arcologies SET ${column} = json_set(${column}, ${sets}) WHERE user_id = ${Number(row.userId)} AND ${guards};`;
})).join('\n');

const endText = (end) => `${end.module}:${end.index}`;
// Lines for one plan: each era choice, then each failing line
export function describe(row, column, result) {
  const lines = result.stamped.map((entry) => `#${row.userId} ${column}: piece ${entry.id} ${entry.key.split(':')[0]} gets the ${ERA_NAMES[entry.era] || NEW_NAME} (lines kept: old ${entry.old}, Run T9 ${entry.now})`);
  for (const line of result.failing) lines.push(`#${row.userId} ${column}: ${line.type} line ${line.index} ${endText(line.a)} to ${endText(line.b)} fails: ${line.reason}`);
  if (lines.length === 0) lines.push(`#${row.userId} ${column}: nothing to stamp, every line passes`);
  return lines;
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const filter = 'draft IS NOT NULL OR filed IS NOT NULL';
  const select = `SELECT user_id, draft, filed FROM arcologies WHERE ${filter} ORDER BY user_id;
SELECT id, user_id, family, fp, rarity, seed FROM owned_pieces WHERE user_id IN (SELECT user_id FROM arcologies WHERE ${filter});
SELECT user_id, item_id, data FROM sync_items WHERE kind = 'collection' AND deleted = 0 AND user_id IN (SELECT user_id FROM arcologies WHERE ${filter});`;
  const [rows, pieces, designs] = d1('check-ports-select.sql', select, where, persistTo, true).map((part) => part.results);
  const checked = checkRows(rows, pieces, designs);
  for (const row of checked) for (const [column, result] of Object.entries(row.plans)) for (const line of describe(row, column, result)) console.log(line);
  const stamps = checked.reduce((sum, row) => sum + Object.values(row.plans).reduce((count, result) => count + result.stamped.length, 0), 0);
  console.log(`${rows.length} Arcologies checked, ${stamps} pieces to stamp`);
  const sql = stampSql(checked);
  if (!sql || flags.has('--dry')) return;
  d1('check-ports-update.sql', sql, where, persistTo);
  console.log('Port era stamps written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
