import test from 'node:test';
import assert from 'node:assert/strict';
import { basicPieces, bricksOfKey } from '../js/core/arcology.js';
import { withLooks, stampLook, lookParts } from '../js/core/basiclooks.js';
import { variantKey } from '../js/core/grid.js';
import { variantMounts } from '../js/core/mounts.js';
import { buildRecipe } from '../js/core/recipes.js';
import { meshKey } from '../js/core/amenityfit.js';

const CELLS = Array.from({ length: 24 }, (_, index) => [index % 6 - 3, Math.floor(index / 6) - 2, index % 3]);
const placed = (entry) => CELLS.map(([x, y, z], index) => ({ ...entry.variant, id: 1000 + index, x, y, z, rot: 0 }));

// Ken, Run F4C: basic pieces get seeded visuals, never any ports of their own, at the same price
test('basic pieces get a look seed where they stand; key, price and ports stay the plain piece\'s', () => {
  for (const entry of basicPieces()) {
    const looked = withLooks(placed(entry));
    const plainPorts = JSON.stringify(variantMounts(entry.variant));
    for (const instance of looked) {
      assert.ok(Number.isInteger(instance.lk), entry.id);
      assert.equal(variantKey(instance), entry.key, `${entry.id}: same plan key`);
      assert.equal(bricksOfKey(variantKey(instance), []), entry.bricks, `${entry.id}: same price`);
      // Runs T8 and T9 (Ken): a rain cistern's and a solar array's second outlet follows its look; the first and every other piece's ports stay
      const looksMove = ['cistern', 'solararray'].includes(entry.id);
      const ports = looksMove ? variantMounts(instance).slice(0, 1) : variantMounts(instance);
      const plain = looksMove ? JSON.stringify(JSON.parse(plainPorts).slice(0, 1)) : plainPorts;
      assert.equal(JSON.stringify(ports), plain, `${entry.id}: same ports`);
      assert.equal(variantMounts(instance).length, JSON.parse(plainPorts).length, `${entry.id}: same port count`);
      assert.ok(variantMounts(instance).every((port) => !port.extra), `${entry.id}: no extra ports`);
    }
    assert.ok(new Set(looked.map(meshKey)).size > 1, `${entry.id}: its own mesh per look`);
  }
});

test('the looks really vary: housing and studio bodies differ across cells', () => {
  for (const id of ['home', 'studio']) {
    const entry = basicPieces().find((item) => item.id === id);
    const bodies = new Set(withLooks(placed(entry)).map((instance) => JSON.stringify(buildRecipe(instance).ops)));
    assert.ok(bodies.size >= 3, `${id}: ${bodies.size} looks`);
  }
});

test('modules that are not basic Arcology pieces are left as they are', () => {
  const owned = { ...basicPieces()[0].variant, seed: 77, id: 5, x: 0, y: 0, z: 0, rot: 0 };
  const [kept] = withLooks([owned]);
  assert.equal(kept, owned);
});

// Ken, Dec 8: a basic piece locks its look where it is first placed; moving it keeps that look
test('a placed basic piece keeps the look of its first cell when moved, and a fresh copy can bring another', async () => {
  const { createBuild } = await import('../js/core/build.js');
  const { stampLook, lookSeed } = await import('../js/core/basiclooks.js');
  const farm = basicPieces().find((entry) => entry.id === 'farm');
  const build = createBuild([], { cap: Infinity });
  build.setRules({ idBase: 1000, keepMasks: true, arcology: true, stamp: stampLook });
  const first = build.place({ ...farm.variant, x: 1, y: 1, z: 0, rot: 0 });
  assert.ok(first.ok);
  const at11 = build.modules.find((instance) => instance.id === first.id);
  // Run T6C: the stored look is today's look era over the seed of its first cell
  assert.deepEqual(lookParts(at11.look), { lk: lookSeed({ ...farm.variant, x: 1, y: 1, z: 0 }), le: (await import('../js/config.js')).LOOK_ERA });
  const second = build.place({ ...farm.variant, x: 1, y: 2, z: 0, rot: 0 });
  const look12 = build.modules.find((instance) => instance.id === second.id).look;
  assert.notEqual(look12, at11.look, 'another cell, another look');
  build.remove([first.id]);
  assert.ok(build.move(second.id, { x: 1, y: 1, z: 0, rot: 0 }).ok);
  const moved = build.modules.find((instance) => instance.id === second.id);
  assert.equal(moved.look, look12, 'the look from 1,2 stays on at 1,1');
  const shown = withLooks([moved])[0];
  assert.deepEqual({ lk: shown.lk, le: shown.le }, lookParts(look12));
  assert.equal(withLooks([{ ...moved, skin: 'd', ws: 99 }])[0].lk, 99, 'a worn design still wins');
});

test('plans keep a locked piece look and drop a bad one', async () => {
  const { cleanPlan } = await import('../js/core/arcology.js');
  const key = basicPieces()[0].key;
  const plan = cleanPlan({ pieces: [{ key, cell: [1, 1, 0], rot: 0, look: 123 }, { key, cell: [2, 1, 0], rot: 0, look: -4 }, { key, cell: [3, 1, 0], rot: 0, look: 1.5 }], residents: {} });
  assert.deepEqual(plan.pieces.map((piece) => piece.look), [123, undefined, undefined]);
});

// Ken, Dec 8: the basic stair tower varies by look; a stair without a look keeps the classic slits
test('stair towers vary by look; the plain stair body is unchanged', () => {
  const stair = basicPieces().find((entry) => entry.id === 'stair');
  const bodies = new Set(withLooks(placed(stair)).map((instance) => JSON.stringify(buildRecipe(instance).ops)));
  assert.ok(bodies.size >= 3, `${bodies.size} looks`);
  assert.equal(JSON.stringify(buildRecipe(stair.variant).ops), JSON.stringify(buildRecipe({ ...stair.variant }).ops));
});

// Ken, Dec 8: Basic is the first tab and open by default; its order puts the scrappy sources after the stair
test('the Arcology tray opens on Basic, and the Basic tab follows the set order', async () => {
  const { readFileSync } = await import('node:fs');
  const { ARCOLOGY_TRAY_ORDER, ARCOLOGY_BASIC } = await import('../js/config.js');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('value="basic" checked') > 0 && html.indexOf('value="basic"') < html.indexOf('value="owned"'));
  // Run G1F (Ken): home, studio, plots small to large, then supply small to large
  // Run H1 (Ken): the mid tier solar array and rain cistern sit between the Scrappy pieces and the pump
  // Run M5 (Ken): the basic version first, Studio then Home
  assert.deepEqual(ARCOLOGY_TRAY_ORDER.slice(0, 14), ['studio', 'home', 'farm', 'plot', 'hydro', 'hydrofull', 'scrapsolar', 'scrapwater', 'solararray', 'cistern', 'pump', 'relay', 'power', 'water']);
  assert.deepEqual([...ARCOLOGY_TRAY_ORDER].sort(), ARCOLOGY_BASIC.map((entry) => entry.id).sort(), 'every basic piece once');
});

// Ken, Run T4: the Solar array and Rain cistern vary per placed piece, tidy, with the same ports, footprint, supply and price
test('the Solar array and Rain cistern get seeded looks that change nothing else', async () => {
  const { isMidSource } = await import('../js/core/fx.js');
  const { bricksOfKey: price } = await import('../js/core/arcology.js');
  for (const id of ['solararray', 'cistern']) {
    const entry = basicPieces().find((item) => item.id === id);
    const looked = withLooks(placed(entry));
    const bodies = new Set(looked.map((instance) => JSON.stringify(buildRecipe(instance).ops)));
    assert.ok(bodies.size >= 6, `${id}: ${bodies.size} looks`);
    const again = withLooks(placed(entry));
    assert.deepEqual(again.map((instance) => instance.lk), looked.map((instance) => instance.lk), `${id}: same look on a reload`);
    for (const instance of looked) {
      assert.equal(variantKey(instance), entry.key, `${id}: same footprint and key`);
      assert.equal(price(variantKey(instance), []), entry.bricks, `${id}: same price`);
      assert.ok(isMidSource(instance), `${id}: still a mid-tier source, same supply`);
    }
  }
});

// Ken, Run T5: three more open-top cisterns; about half of all cisterns are open, every top keeps the port clear
test('Rain cistern tops: twin tanks, settling basin and square tank join the funnel as open tops, ports clear', async () => {
  const { CISTERN_OPEN } = await import('../js/core/salvage.js');
  const { shapeBounds } = await import('../js/core/wires.js');
  const { isMidSource } = await import('../js/core/fx.js');
  const entry = basicPieces().find((item) => item.id === 'cistern');
  const plainPorts = JSON.stringify(variantMounts(entry.variant));
  const tray = buildRecipe(entry.variant);
  assert.equal(tray.kit.cisternTop, 'funnel', 'the tray body is the open funnel');
  // Run T6C: the new tops belong to pieces placed from that era on, so the cells are stamped as placed today
  const cells = Array.from({ length: 400 }, (_, index) => ({ ...entry.variant, id: 1, x: index % 20, y: Math.floor(index / 20), z: 0, rot: 0 })).map((cell) => ({ ...cell, ...stampLook(cell) }));
  const looked = withLooks(cells);
  const seen = new Map();
  for (const instance of looked) {
    const { ops, kit } = buildRecipe(instance);
    const top = kit.cisternTop;
    seen.set(top, (seen.get(top) || 0) + 1);
    assert.equal(variantKey(instance), entry.key, `${top}: same footprint and key`);
    assert.equal(bricksOfKey(variantKey(instance), []), entry.bricks, `${top}: same price`);
    assert.ok(isMidSource(instance), `${top}: same supply`);
    // Run T8 (Ken): the second outlet follows the look; the first stays
    assert.equal(JSON.stringify(variantMounts(instance).slice(0, 1)), JSON.stringify(JSON.parse(plainPorts).slice(0, 1)), `${top}: same first port`);
    assert.equal(variantMounts(instance).length, 2, `${top}: two outlets`);
    const [port] = variantMounts(instance);
    const edge = kit.W - kit.clear;
    const spot = { min: [edge - 1.2, port.position[1] - 2, 5.8], max: [edge + 2, port.position[1] + 2, 8.2] };
    const blocking = ops.filter((op) => !op.cut).filter((op) => {
      const bounds = shapeBounds(op.shape);
      return [0, 1, 2].every((axis) => bounds.max[axis] > spot.min[axis] && bounds.min[axis] < spot.max[axis]);
    });
    assert.ok(blocking.every((op) => op.shape.kind === 'prism' && op.shape.axes[2][0] === 1), `${top}: only the spout at the port`);
    if (!CISTERN_OPEN.includes(top)) continue;
    assert.ok(ops.some((op) => op.group === 'water' && !op.cut), `${top}: water shows`);
    if (top === 'funnel') continue;
    for (const op of ops.filter((item) => !item.cut)) {
      const bounds = shapeBounds(op.shape);
      assert.ok(bounds.min[0] >= kit.clear - 0.01 && bounds.min[1] >= kit.clear - 0.01 && bounds.max[1] <= kit.D - kit.clear + 0.01 && bounds.max[0] <= edge + 0.06, `${top}: inside its cell`);
    }
  }
  for (const top of [...CISTERN_OPEN, 'flat', 'cone']) assert.ok(seen.get(top) > 0, `${top} comes up`);
  const open = CISTERN_OPEN.reduce((sum, top) => sum + (seen.get(top) || 0), 0) / looked.length;
  assert.ok(open > 0.4 && open < 0.6, `open tops ${open}`);
});

// Ken, Run T6C: a look depends only on its stored seed and a look list that only grows at the end
test('appending a look never changes an existing look; cisterns placed before the new tops keep their old top', async () => {
  const { makeRng, pickGrown } = await import('../js/core/rng.js');
  const { CISTERN_TOPS, CISTERN_TOP_SIZES } = await import('../js/core/salvage.js');
  const { LOOK_ERA, LOOK_SPAN } = await import('../js/config.js');
  const { cleanPlan } = await import('../js/core/arcology.js');
  const grown = [...CISTERN_TOPS, 'new-top'];
  const sizes = [...CISTERN_TOP_SIZES, grown.length];
  for (let seed = 0; seed < 3000; seed++) {
    const look = seed * 2654435761 >>> 0;
    for (let era = 0; era <= LOOK_ERA; era++) assert.equal(pickGrown(makeRng(look), grown, sizes, era), pickGrown(makeRng(look), CISTERN_TOPS, CISTERN_TOP_SIZES, era), `seed ${look} era ${era}`);
  }
  // Looks stored before eras are era 0: only the tops the cistern had then
  const entry = basicPieces().find((item) => item.id === 'cistern');
  const old = Array.from({ length: 200 }, (_, index) => ({ ...entry.variant, id: 1, x: index % 20, y: Math.floor(index / 20), z: 0, rot: 0 })).map((cell) => ({ ...cell, ...stampLook(cell, 0) }));
  const tops = new Set(withLooks(old).map((instance) => buildRecipe(instance).kit.cisternTop));
  assert.deepEqual([...tops].sort(), [...new Set(CISTERN_TOPS.slice(0, CISTERN_TOP_SIZES[0]))].sort());
  assert.deepEqual(lookParts(LOOK_ERA * LOOK_SPAN + 12345), { lk: 12345, le: LOOK_ERA });
  // A plan keeps a stamped look through cleaning
  const placed = { ...entry.variant, x: 0, y: 0, z: 0 };
  const look = stampLook(placed).look;
  assert.ok(look >= LOOK_SPAN);
  const plan = cleanPlan({ pieces: [{ key: entry.key, cell: [0, 0, 0], rot: 0, look }], residents: {}, wires: null });
  assert.equal(plan.pieces[0].look, look);
});

// Ken, Run M5: on every look the Home reads as the bigger Studio; drawn only, so prints, ports and price stay
test('every Home look adds a floor line, a parapet cap and a door with a canopy, drawn only; the Studio stays plain', async () => {
  const { GROUPS } = await import('../js/core/palette.js');
  const home = basicPieces().find((entry) => entry.id === 'home');
  const studio = basicPieces().find((entry) => entry.id === 'studio');
  const drawnOnly = (ops) => ops.filter((op) => !op.cut && GROUPS[op.group] && !GROUPS[op.group][2]);
  const printed = (ops) => JSON.stringify(ops.filter((op) => op.cut || (GROUPS[op.group] && GROUPS[op.group][2])));
  for (const instance of withLooks(placed(home))) {
    const looked = buildRecipe(instance).ops;
    const plain = buildRecipe({ ...instance, lk: undefined, seed: instance.lk }).ops;
    assert.equal(printed(looked), printed(plain), 'prints unchanged');
    assert.equal(drawnOnly(looked).length - drawnOnly(plain).length, 4 * 2 + 2, 'two bands per face and the door with its canopy');
  }
  for (const instance of withLooks(placed(studio))) {
    const looked = buildRecipe(instance).ops;
    assert.equal(drawnOnly(looked).length, drawnOnly(buildRecipe({ ...instance, lk: undefined, seed: instance.lk }).ops).length, 'Studio unchanged');
  }
});
