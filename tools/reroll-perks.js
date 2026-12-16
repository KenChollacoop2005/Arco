import { writeFileSync, readFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cleanPerks, stepValues, rollValue } from '../js/core/perks.js';
import { freshRng } from '../js/core/rng.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const PLAN_FILE = 'reroll-perks-plan.json'; // the dry run's rolls, written by the real run

// A fresh value for each stat that has more than one; rng: fresh randomness unless a test gives one
// ids: only these residents, when given
export function rerollRows(rows, { rng = freshRng(), ids = null } = {}) {
  const out = [];
  for (const row of rows) {
    if (ids && !ids.has(Number(row.id))) continue;
    let stored = null;
    try {
      stored = cleanPerks(JSON.parse(row.perks));
    } catch {
      stored = null;
    }
    if (!stored) continue;
    const changes = [];
    const perks = stored.perks.map((perk) => {
      const values = { ...perk.values };
      for (const stat of Object.keys(values)) {
        const choices = stepValues(perk.id, stat, row.rarity);
        if (choices.length < 2) continue;
        values[stat] = rollValue(rng, perk.id, stat, row.rarity);
        changes.push({ perk: perk.id, stat, stored: perk.values[stat], range: choices, value: values[stat] });
      }
      return { id: perk.id, values };
    });
    if (changes.length > 0) out.push({ id: row.id, player: row.username, name: row.name, rarity: row.rarity, old: row.perks, perks: { ...stored, perks }, changes });
  }
  return out;
}

// One UPDATE per row, only while its perks are still the stored text
export const rerollSql = (rows) => rows.map((row) => `UPDATE owned_residents SET perks = '${JSON.stringify(row.perks).replace(/'/g, "''")}' WHERE id = ${Number(row.id)} AND perks = '${row.old.replace(/'/g, "''")}';`).join('\n');

// Runs SQL through wrangler, local or remote; a read goes as one command so its rows come back
function d1(name, sql, where, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql}"`] : ['--file', file];
  const output = execFileSync(command, ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source], { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

function run() {
  const args = process.argv.slice(2);
  const flags = new Set(args);
  const where = flags.has('--local') ? '--local' : '--remote';
  const idsArg = args.find((arg) => arg.startsWith('--ids='));
  const ids = idsArg ? new Set(idsArg.slice(6).split(',').map(Number).filter(Number.isInteger)) : null;
  const planPath = SQL_DIR + PLAN_FILE;
  let rerolled = null;
  // The real run writes what the dry run showed, when that plan is there
  if (!flags.has('--dry') && existsSync(planPath)) {
    const plan = JSON.parse(readFileSync(planPath, 'utf8'));
    if (plan.where === where) rerolled = plan.rows.filter((row) => !ids || ids.has(Number(row.id)));
  }
  if (!rerolled) {
    const select = "SELECT r.id, r.seed, r.rarity, r.perks, u.username, json_extract(r.data, '$.name') AS name FROM owned_residents r JOIN users u ON u.id = r.user_id WHERE r.perks IS NOT NULL ORDER BY r.id;";
    const [rows] = d1('reroll-perks-select.sql', select, where, true).map((part) => part.results);
    rerolled = rerollRows(rows, { ids });
  }
  for (const row of rerolled) for (const change of row.changes) console.log(`${row.player} #${row.id} ${row.name} (${row.rarity}): ${change.perk} ${change.stat} ${change.stored} of ${change.range.join(', ')} -> ${change.value}`);
  console.log(`${rerolled.length} residents to re-roll`);
  if (flags.has('--dry')) {
    mkdirSync(SQL_DIR, { recursive: true });
    writeFileSync(planPath, JSON.stringify({ where, rows: rerolled }));
    console.log('Dry run: nothing written. The real run writes these values.');
    return;
  }
  if (rerolled.length > 0) d1('reroll-perks-update.sql', rerollSql(rerolled), where);
  rmSync(planPath, { force: true });
  console.log(rerolled.length > 0 ? 'Perk values written.' : 'Nothing to write.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
