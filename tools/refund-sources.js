import { fileURLToPath } from 'node:url';
import { basicById, knownPart, cleanPlan } from '../js/core/arcology.js';
import { ARCOLOGY_SOURCE_BRICKS } from '../js/config.js';
import { d1, parsed } from './add-core.js';

const REMOVED = { power: 'power', water: 'water' }; // basic piece ids taken out, by their price row

// Keys of the basic generator room and water main
export const refundKeys = () => new Set(Object.keys(REMOVED).map((id) => basicById(id).key));

// A plan without the generator room and water main: lines to them go, ids after them close up
export function refundPlan(raw) {
  const plan = cleanPlan(raw);
  if (!plan) return null;
  const keys = refundKeys();
  const gone = plan.pieces.filter((piece) => keys.has(piece.key));
  const known = new Set(plan.pieces.map((piece) => piece.key).filter((key) => !keys.has(key)));
  const kept = knownPart(plan, known);
  const linesBefore = (plan.wires.connections || []).length;
  const bricks = gone.reduce((sum, piece) => sum + (piece.key === basicById('power').key ? ARCOLOGY_SOURCE_BRICKS.power : ARCOLOGY_SOURCE_BRICKS.water), 0);
  return { plan: { ...raw, ...kept }, removed: gone.length, lines: linesBefore - (kept.wires.connections || []).length, bricks };
}

const selectSql = (userId) => `SELECT user_id, draft FROM arcologies WHERE user_id = ${Number(userId)}`;
const updateSql = (userId, plan) => `UPDATE arcologies SET draft = '${JSON.stringify(plan).replace(/'/g, "''")}' WHERE user_id = ${Number(userId)};`;

// node tools/refund-sources.js --user=2 [--dry] [--local]; the draft only, the filed plan is left for the next filing
function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const userId = Number(process.argv.find((arg) => arg.startsWith('--user='))?.slice(7));
  if (!Number.isInteger(userId) || userId <= 0) throw new Error('usage: node tools/refund-sources.js --user=ID [--dry] [--local]');
  const where = flags.has('--local') ? '--local' : '--remote';
  const [rows] = d1('refund-select.sql', selectSql(userId), where, null, true).map((part) => part.results);
  const row = rows[0];
  const result = row ? refundPlan(parsed(row.draft)) : null;
  if (!result) {
    console.log(`#${userId}: no readable draft, nothing changed`);
    return;
  }
  console.log(`#${userId} draft: ${result.removed} generator rooms and water mains taken out, ${result.lines} lines to them dropped, ${result.bricks} Bricks back`);
  if (result.removed === 0 || flags.has('--dry')) return;
  d1('refund-update.sql', updateSql(userId, result.plan), where, null);
  console.log('Draft updated.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
