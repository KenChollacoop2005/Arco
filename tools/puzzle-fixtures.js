import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PUZZLE_FIXTURES, RECORD_ENV } from '../tests/puzzlefixtures.js';

// Rebuilds the saved puzzles the tests read: runs every test that uses them with recording on
// Run after a change to the puzzle generator or its rules: node tools/puzzle-fixtures.js
const ROOT = fileURLToPath(new URL('..', import.meta.url)); // repo root
const USERS = ['puzzlefixtures.js', 'puzzlesizecheck.js']; // a test file that imports one of these reads saved puzzles

const files = readdirSync(new URL('../tests/', import.meta.url)).filter((name) => name.endsWith('.test.js'))
  .filter((name) => USERS.some((user) => readFileSync(new URL(`../tests/${name}`, import.meta.url), 'utf8').includes(`./${user}`)))
  .map((name) => `tests/${name}`);
console.log(`Recording puzzles for ${files.length} test files`);
rmSync(PUZZLE_FIXTURES, { recursive: true, force: true });
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=4', '--test-reporter=dot', ...files], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, [RECORD_ENV]: '1' } });
const saved = readdirSync(PUZZLE_FIXTURES).length;
console.log(`${saved} puzzles saved in tests/fixtures/puzzles${result.status === 0 ? '' : '; some tests failed, check them before trusting the saved puzzles'}`);
process.exitCode = result.status;
