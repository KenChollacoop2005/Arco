import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { badgeSvg } = await import('../js/ui/badgeart.js');
const { STICKERS } = await import('../js/ui/stickerart.js');
const { bagBodies, bagGravity, shakeBag, stepBag, stickerPose, bodyOutline, BAG_BOX } = await import('../js/core/bagphysics.js');

const bag = { id: 'sticker-bag', name: 'Any name', art: 'sticker-bag', colour: '#3b6fd1', style: 'bag' };
const LAYOUT = JSON.parse(readFileSync(new URL('../notes/sticker-bag/sticker-bag-layout.json', import.meta.url), 'utf8'));
const LABEL_BOTTOM = 110; // label strip bottom in the bag box
const EPSILON = 1e-9; // float rounding in the wall test
const byClass = (svg, name) => svg.all.filter((element) => (element.getAttribute('class') || '').split(' ').includes(name));
const outside = (bodies) => Math.max(0, ...bodies.flatMap((body) => bodyOutline(body).map(([x, y]) => Math.max(BAG_BOX.left - x, x - BAG_BOX.right, BAG_BOX.top - y, y - BAG_BOX.bottom))));

// Ken, Run T6C: the stickers rest where the layout puts them, inside the bag and clear of the label
test('the bag badge: stickers at the layout, inside the walls and under the label, at every size', () => {
  assert.deepEqual(STICKERS.map((sticker) => [sticker.x, sticker.y, sticker.turn]), LAYOUT.stickers.map((entry) => [entry.x, entry.y, entry.rotation_deg]));
  const bodies = bagBodies(STICKERS);
  assert.ok(outside(bodies) <= EPSILON, 'the resting layout is inside');
  assert.ok(BAG_BOX.top > LABEL_BOTTOM, 'the label is above the inner area');
  for (const [index, body] of bodies.entries()) {
    const pose = stickerPose(body);
    assert.ok(Math.abs(pose.x - STICKERS[index].x) < 1e-9 && Math.abs(pose.y - STICKERS[index].y) < 1e-9 && pose.turn === STICKERS[index].turn);
  }
  for (const size of [16, 48, 96, 200]) {
    const svg = badgeSvg(bag, { size });
    assert.equal(svg.getAttribute('viewBox'), '0 0 256 300');
    assert.equal(svg.getAttribute('width'), String(size));
    const [stickers] = byClass(svg, 'bag-stickers');
    assert.match(stickers.getAttribute('clip-path'), /^url\(#bag-\d+-inside\)$/, 'stickers are clipped to the inside');
    assert.equal(byClass(svg, 'bag-sticker').length, 3);
    // Layers: back, stickers, film, then label, seal and outline last, so nothing covers them
    const order = svg.children.map((child) => child.getAttribute('class'));
    assert.deepEqual(order.slice(1), ['bag-back', 'bag-stickers', 'bag-film', 'bag-label', 'bag-seal', 'bag-outline']);
    assert.equal(svg.all.filter((element) => element.tagName.toLowerCase() === 'text').length, 0, 'the marker writing is drawn, not a font');
  }
});

// Ken, Run T6C: shaking never puts a sticker through a wall, the label or the seal; all is still within about 1.5 s
test('bag physics: hard shakes stay inside, stickers turn only a little, and everything settles by 1.5 s', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  for (let round = 0; round < 12; round++) {
    const bodies = bagBodies(STICKERS);
    let worst = 0;
    let turnY = 0;
    for (let frame = 0; frame < 40; frame++) {
      const next = Math.max(-28, Math.min(28, turnY + random() * 12));
      shakeBag(bodies, random() * 10, next - turnY);
      turnY = next;
      stepBag(bodies, bagGravity(turnY), 1 / 60, 0);
      worst = Math.max(worst, outside(bodies));
    }
    let calm = 0;
    while (stepBag(bodies, bagGravity(turnY), 1 / 60, calm)) {
      calm += 1 / 60;
      worst = Math.max(worst, outside(bodies));
    }
    assert.ok(worst <= EPSILON, `round ${round}: inside (${worst})`);
    assert.ok(calm <= 1.5 + 1 / 60 + EPSILON, `round ${round}: still after ${calm.toFixed(2)} s`); // one frame of slack: the loop counts whole frames
    for (const body of bodies) assert.ok(Math.abs(body.turn - body.rest) <= 15 + 1e-9, 'a little turn');
  }
  // Reopening starts from the layout again
  assert.deepEqual(bagBodies(STICKERS).map(stickerPose).map((pose) => [pose.x, pose.y].map(Math.round)), STICKERS.map((sticker) => [sticker.x, sticker.y]));
});

// Ken, Run T6C: the working name lives in one place, the server config
test('the bag badge name is written in exactly one place', () => {
  const files = (dir) => readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(path).isDirectory() ? files(path) : /\.(js|css|html|sql)$/.test(name) ? [path] : [];
  });
  const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const holders = ['js', 'css', 'server/src', 'server/migrations', 'tools'].flatMap((dir) => files(`${root}${dir}`)).concat([`${root}index.html`]).filter((path) => readFileSync(path, 'utf8').includes("'STASH'") || readFileSync(path, 'utf8').includes('"STASH"'));
  assert.deepEqual(holders.map((path) => path.slice(root.length)), ['server/src/config.js']);
});
