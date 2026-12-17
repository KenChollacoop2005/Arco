import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { checkRows, stampSql, describe } from '../tools/check-ports.js';
import { arcologyPlinth } from '../js/core/arcology.js';
import { setPlinth } from '../js/core/grid.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/arcology-blocked-pipe.json', import.meta.url), 'utf8')); // a live draft, Dec 17
const PLAYER = 2; // user id the fixture rows are filed under
const NEW_PIPE = 18; // the cistern pipe the old layout blocks

setPlinth(arcologyPlinth());
const draftText = JSON.stringify(FIXTURE.draft);
const rows = [{ user_id: PLAYER, draft: draftText, filed: null }];
const mine = (list) => list.map((row) => ({ ...row, user_id: PLAYER }));

test('check-ports: lists the era of each unstamped piece and each failing line', () => {
  const [row] = checkRows(rows, mine(FIXTURE.pieces), mine(FIXTURE.designs));
  assert.deepEqual(row.plans.draft.stamped.map((entry) => [entry.id, entry.era]), [[1012, 0], [1013, 0], [1017, 0]]);
  assert.deepEqual(row.plans.draft.failing.map((line) => [line.index, line.type, line.reason]), [[NEW_PIPE, 'water', 'blocked']]);
  const text = describe(row, 'draft', row.plans.draft).join('\n');
  assert.match(text, /piece 1017 raincatcher gets the old layout \(lines kept: old 2, Run T9 2\)/);
  assert.match(text, /water line 18 1017:1 to 1016:2 fails: blocked/);
});

test('check-ports: the real run writes only the stamps, once', () => {
  const checked = checkRows(rows, mine(FIXTURE.pieces), mine(FIXTURE.designs));
  const sql = stampSql(checked);
  const database = new DatabaseSync(':memory:');
  database.exec('CREATE TABLE arcologies (user_id INTEGER, draft TEXT, filed TEXT);');
  database.prepare('INSERT INTO arcologies VALUES (?, ?, NULL)').run(PLAYER, draftText);
  database.exec(sql);
  const after = JSON.parse(database.prepare('SELECT draft FROM arcologies').get().draft);
  const unstamped = { ...after, pieces: after.pieces.map(({ pe, ...piece }) => piece) };
  assert.deepEqual(unstamped, FIXTURE.draft, 'pipes, residents and everything else unchanged');
  assert.deepEqual(after.pieces.map((piece, index) => [index, piece.pe]).filter(([, pe]) => pe !== undefined), [[12, 0], [13, 0], [17, 0]]);
  // A second run finds nothing left to stamp
  const again = checkRows([{ user_id: PLAYER, draft: JSON.stringify(after), filed: null }], mine(FIXTURE.pieces), mine(FIXTURE.designs));
  assert.equal(stampSql(again), '');
  database.close();
});
