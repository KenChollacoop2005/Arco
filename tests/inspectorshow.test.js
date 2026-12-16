import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { createInspector } = await import('../js/ui/inspector.js');
const { ARCOLOGY_BASIC } = await import('../js/config.js');
const { attachFx } = await import('../js/core/fx.js');
const { computeEffects } = await import('../js/core/perkeffects.js');

const basic = (id, pieceId, x, y, z) => {
  const entry = ARCOLOGY_BASIC.find((row) => row.id === pieceId);
  return { id, family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, x, y, z, rot: 0, mask: 15, roof: false };
};
// Two towers two floors tall, one cell apart, an arch between them on floor 2
const TOWERS = [basic(1, 'home', 0, 0, 0), basic(2, 'home', 0, 0, 1), basic(3, 'home', 2, 0, 0), basic(4, 'home', 2, 0, 1)];
const ARCH = basic(5, 'arch1', 1, 0, 1);

// Inspector body for one selected module; arcology false is the puzzle layout
function inspect(given, chosen, { arcology = true, play = true } = {}) {
  const modules = arcology ? attachFx(given.map((instance) => ({ ...instance })), computeEffects({ modules: given, arcology: true })) : given;
  const selected = modules.find((instance) => instance.id === chosen.id);
  const body = document.createElement('div');
  const state = { structure: { modules, seed: 's' }, play, arcology, bricks: arcology ? 4 : null, printOf: () => null, socketsOf: () => null, occupantsOf: () => [] };
  createInspector(body, 'test.inspector', { fresh: () => true }).render(state, selected);
  return body;
}
const sections = (body) => body.querySelectorAll('.inspector-section-title').map((title) => title.textContent);
const bridgeRow = (body) => {
  const line = body.querySelector('.bridge-line');
  if (!line) return null;
  // Run T6C: what a bridge is shows always; the reason sits on its own line, green when it counts, red when not
  const why = line.querySelector('.bridge-why');
  return { label: line.querySelector('dt').textContent, value: line.querySelector('dd').textContent, more: line.querySelector('.bridge-about').textContent, why: why ? why.textContent : null, good: why ? why.classList.contains('is-bridge') : null };
};
const tops = (body) => body.querySelector('.inspector-head').querySelectorAll('dt').map((term) => term.textContent);

test('Run T6A: an arch shows one bridge row, Yes, with what a bridge is on hover or tap, and nothing else', () => {
  const body = inspect([...TOWERS, ARCH], ARCH);
  assert.deepEqual(bridgeRow(body), { label: COPY.bridgeRow, value: COPY.yes, more: COPY.bridgeAbout, why: COPY.bridgeWorks, good: true });
  assert.equal(COPY.bridgeAbout, "An arch counts as a bridge when it's the only link between two buildings and nothing with walls is built on top. Open pieces like planters or a market are fine.");
  assert.deepEqual(sections(body), [], 'no Needs, Receiving or Residents');
  assert.deepEqual(tops(body), [COPY.bridgeRow], 'only the bridge row under the name');
  assert.ok(body.querySelector('details.drawer'), 'Advanced stays');
});

test('Run T6A: a No arch gives its reason after what a bridge is', () => {
  const built = bridgeRow(inspect([...TOWERS, ARCH, basic(6, 'home', 1, 0, 2)], ARCH));
  assert.equal(built.value, COPY.no);
  assert.equal(built.more, COPY.bridgeAbout);
  assert.deepEqual([built.why, built.good], ['A home is built on top.', false]);
  const linked = bridgeRow(inspect([...TOWERS, ARCH, basic(7, 'slab', 1, 0, 0)], ARCH));
  assert.equal(linked.value, COPY.no);
  assert.deepEqual([linked.more, linked.why, linked.good], [COPY.bridgeAbout, COPY.bridgeReasons.linked, false]);
  const loose = bridgeRow(inspect([TOWERS[0], TOWERS[1], ARCH], ARCH));
  assert.deepEqual([loose.more, loose.why, loose.good], [COPY.bridgeAbout, COPY.bridgeReasons['one-side'], false]);
});

test('Run T6A: a bridge piece always counts; other pieces have no bridge row', () => {
  const walkway = basic(8, 'bridge1', 1, 0, 2);
  assert.equal(bridgeRow(inspect([...TOWERS, walkway], walkway)).value, COPY.yes);
  assert.equal(bridgeRow(inspect(TOWERS, TOWERS[0])), null);
});

test('Run T6A: slabs, stairs and decor show only name, floor and cost; a home shows needs, receiving and residents', () => {
  for (const pieceId of ['slab', 'stair', 'fins', 'panel', 'brise']) {
    const piece = basic(9, pieceId, 4, 4, 0);
    const body = inspect([piece], piece);
    assert.deepEqual(sections(body), [], pieceId);
    assert.deepEqual(tops(body), [], `${pieceId}: no rows under the name`);
    assert.ok(body.querySelector('.inspector-sub').textContent.includes('4'), `${pieceId}: the cost line`);
  }
  const home = inspect(TOWERS, TOWERS[0]);
  assert.deepEqual(sections(home), [COPY.needs, COPY.receiving]);
  assert.ok(home.querySelectorAll('.inspector-section dt').some((term) => term.textContent === COPY.residents), 'the residents count');
});

test('Run T6A: a planter shows needs and receiving but no residents; a supply piece shows only receiving with its output', () => {
  const farm = basic(10, 'farm', 4, 4, 0);
  const planter = inspect([farm], farm);
  assert.deepEqual(sections(planter), [COPY.needs, COPY.receiving]);
  assert.ok(!planter.querySelectorAll('dt').some((term) => term.textContent === COPY.residents));
  for (const pieceId of ['scrapwater', 'cistern', 'water', 'scrapsolar', 'solararray', 'power']) {
    const source = basic(11, pieceId, 4, 4, 0);
    const body = inspect([source], source);
    assert.deepEqual(sections(body), [COPY.receiving], pieceId);
    // The water main's output is read from the solved network, checked in the live page
    if (pieceId === 'water') continue;
    assert.ok(body.querySelector('.inspector-section .output'), `${pieceId}: its output`);
    assert.equal(body.querySelector('.inspector-section .need-chips'), null, `${pieceId}: no empty need chips`);
  }
});

test('Run T6A: puzzles keep every section and no bridge row', () => {
  const slab = basic(12, 'slab', 4, 4, 0);
  assert.deepEqual(sections(inspect([slab], slab, { arcology: false })), [COPY.needs, COPY.receiving]);
  assert.equal(bridgeRow(inspect([...TOWERS, ARCH], ARCH, { arcology: false })), null);
});

test('Run T6A: the Sandbox inspector shows the bridge row too', () => {
  const body = inspect([...TOWERS, ARCH], ARCH, { arcology: false, play: false });
  assert.equal(bridgeRow(body).value, COPY.yes);
});
