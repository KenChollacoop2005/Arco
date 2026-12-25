import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planModules, basicById } from '../js/core/arcology.js';
import { serviceBase, lineBase, drawnRoute, withoutBrokenLines } from '../js/core/wiring.js';

// The large local Arcology (tools/big-arcology.js): 259 pieces, 7 floors, 56 drawn lines
const big = JSON.parse(readFileSync(new URL('./fixtures/arcology-big.json', import.meta.url), 'utf8'));
const modules = planModules(big.arcology.draft, []);
const wiring = big.arcology.draft.wires;
const ends = new Set(wiring.connections.flatMap((connection) => [connection.a.module, connection.b.module]));

// Run M10: line checks read only the line ends' ports, with the same verdicts as every port
test('drawn lines on the big Arcology route the same with line-end ports as with every port', () => {
  assert.ok(wiring.connections.length >= 50, `${wiring.connections.length} lines`);
  const full = serviceBase(modules);
  const part = lineBase(modules, ends);
  for (const connection of wiring.connections) {
    const [whole, some] = [drawnRoute(full, connection, wiring), drawnRoute(part, connection, wiring)];
    assert.equal(some.ok, whole.ok, `${connection.a.module} to ${connection.b.module}`);
    assert.deepEqual(some.points, whole.points);
  }
});

test('a structure change keeps the same lines as a check against every port, and reuses the last base', () => {
  const home = basicById('home').variant;
  const top = Math.max(...modules.filter((instance) => instance.x === 2 && instance.y === 2).map((instance) => instance.z + instance.h));
  const next = [...modules, { ...home, id: 9999, x: 2, y: 2, z: top, rot: 0 }];
  const kept = withoutBrokenLines(wiring, next, modules, { covers: false });
  const full = [serviceBase(modules), serviceBase(next)];
  const expected = wiring.connections.filter((connection) => drawnRoute(full[1], connection, wiring).ok || !drawnRoute(full[0], connection, wiring).ok);
  assert.equal(kept.wiring.connections.length, expected.length);
  assert.equal(lineBase(modules, ends), lineBase(modules, ends), 'the same structure reuses its base');
});
