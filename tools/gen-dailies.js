import { mkdir, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { easternDate, datesFrom, dailyPath, makeDaily } from '../js/core/daily.js';

const DAY_MS = 86400000; // one day in milliseconds
const DATE_TEXT = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const dayAfter = (date) => new Date(Date.parse(date + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10);

// Dates to write: after today (Eastern) through the last, never today or earlier
export function datesToWrite(through, today = easternDate()) {
  if (!DATE_TEXT.test(through) || Number.isNaN(Date.parse(through + 'T00:00:00Z'))) throw new Error(`bad --through date: ${through}`);
  const first = dayAfter(today);
  const count = Math.round((Date.parse(through + 'T00:00:00Z') - Date.parse(first + 'T00:00:00Z')) / DAY_MS) + 1;
  return count > 0 ? datesFrom(first, count) : [];
}

const exists = (path) => access(path).then(() => true, () => false);

// node tools/gen-dailies.js --through YYYY-MM-DD [--force]; --force rewrites future days only
async function run() {
  const args = process.argv.slice(2);
  const through = args.includes('--through') ? args[args.indexOf('--through') + 1] : null;
  if (!through) throw new Error('usage: node tools/gen-dailies.js --through YYYY-MM-DD [--force]');
  const force = args.includes('--force');
  await mkdir(join(ROOT, 'puzzles'), { recursive: true });
  for (const date of datesToWrite(through)) {
    const path = join(ROOT, dailyPath(date));
    if (!force && (await exists(path))) {
      console.log(`${date} kept`);
      continue;
    }
    const started = Date.now();
    const puzzle = makeDaily(date);
    await writeFile(path, JSON.stringify(puzzle) + '\n');
    console.log(`${date} rerolls ${puzzle.rerolls} par ${puzzle.par.points} residents ${puzzle.residents.length} ${Date.now() - started} ms`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await run();
