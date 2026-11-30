import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const MIGRATIONS = new URL('../migrations/', import.meta.url); // the real schema

export const MIGRATION_FILES = readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort(); // in apply order
export const applyMigration = (db, name) => db.exec(readFileSync(new URL(name, MIGRATIONS), 'utf8'));

// In-memory D1 stand-in on node:sqlite; spent counts ms inside SQLite, which a real Worker waits on
export function createD1({ before = null } = {}) {
  const db = new DatabaseSync(':memory:');
  for (const name of MIGRATION_FILES.filter((file) => before === null || file < before)) applyMigration(db, name);
  const shim = { db, spent: 0, statements: 0 };
  const timed = (work) => {
    const started = performance.now();
    try {
      return work();
    } finally {
      shim.spent += performance.now() - started;
      shim.statements += 1;
    }
  };
  const statement = (sql, params = []) => ({
    sql,
    params,
    bind: (...values) => statement(sql, values),
    first: async () => timed(() => db.prepare(sql).get(...params) ?? null),
    all: async () => ({ results: timed(() => db.prepare(sql).all(...params)) }),
    run: async () => timed(() => db.prepare(sql).run(...params)),
  });
  shim.prepare = (sql) => statement(sql);
  // A batch is one transaction, as in D1
  shim.batch = async (list) => timed(() => {
    db.exec('BEGIN');
    try {
      const out = list.map((entry) => ({ results: db.prepare(entry.sql).all(...entry.params) }));
      db.exec('COMMIT');
      return out;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
  return shim;
}
