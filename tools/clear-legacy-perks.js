import { fileURLToPath } from 'node:url';
import { perksOfRow } from '../js/core/perks.js';
import { d1 } from './add-core.js';

// Legacy residents, rolled before the perk chance, that still hold a perk
export const SELECT_SQL = "SELECT id, user_id, rarity, json_extract(data, '$.name') AS name, perks FROM owned_residents WHERE legacy = 1 AND perks IS NOT NULL AND json_array_length(json_extract(perks, '$.perks')) > 0 ORDER BY id;";

// Each row's perks emptied; the housing preference stays, and NULL is never written (it means not rolled yet)
export const clearedRows = (rows) => rows.map((row) => {
  const perks = perksOfRow(row) || { v: 1, perks: [], prefers: null };
  return { id: row.id, name: row.name, removed: perks.perks.map((perk) => perk.id), perks: { ...perks, perks: [], prefers: null } };
});

// One UPDATE per row, only while it is still a legacy row with perks
export const clearSql = (cleared) => cleared.map((row) => `UPDATE owned_residents SET perks = '${JSON.stringify(row.perks).replace(/'/g, "''")}' WHERE id = ${Number(row.id)} AND legacy = 1 AND json_array_length(json_extract(perks, '$.perks')) > 0;`).join('\n');

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const [rows] = d1('legacy-perks-select.sql', SELECT_SQL, where, persistTo, true).map((part) => part.results);
  const cleared = clearedRows(rows);
  for (const row of cleared) console.log(`#${row.id} ${row.name}: removes ${row.removed.join(', ')}`);
  console.log(`${cleared.length} legacy residents with perks`);
  if (cleared.length === 0 || flags.has('--dry')) return;
  d1('legacy-perks-update.sql', clearSql(cleared), where, persistTo);
  console.log('Perks removed.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
