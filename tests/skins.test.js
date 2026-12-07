import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { instanceMounts } from '../js/core/mounts.js';
import { designOf, pieceVariant } from '../js/core/owned.js';
import { ownedGroups, skinVariant, skinRole, skinTargetsOf, basicPieces, skinsOk, basicLookSeeds } from '../js/core/arcology.js';
import { wearBasic, withLooks } from '../js/core/basiclooks.js';
import { FAMILIES } from '../js/core/catalog.js';

const placed = (variant) => ({ ...variant, id: 1000, x: 0, y: 0, z: 0, rot: 0 });
const portsOf = (variant) => instanceMounts(placed(variant)).map((port) => [port.type, port.position.map((value) => +value.toFixed(3)), port.normal.join(',')]);
// Ken's saved housing design, as synced
const KEN_HOUSING = normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 888050412, mask: 6, roof: true, jb: 1 });

// Ken, Run F4M: a skin changes the look and faces only, never the ports
test('a worn skin keeps every port of the owned piece, for every family and footprint', () => {
  let checked = 0;
  for (const family of Object.keys(FAMILIES)) {
    for (const fp of ['1x1', '1x2', '2x2']) {
      const plain = pieceVariant({ family, fp, seed: 321 });
      let design;
      try {
        design = designOf(normalizeVariant({ family, fp, h: FAMILIES[family].minStories, seed: 98765, mask: 5, roof: false }));
      } catch {
        continue;
      }
      const worn = plain && skinVariant(plain, design);
      if (!worn) continue;
      assert.deepEqual(portsOf(worn), portsOf(plain), `${family} ${fp}`);
      checked += 1;
    }
  }
  assert.ok(checked > 10, `checked ${checked}`);
});

test('Change skin: owned pieces open the drawer, basic pieces show why not, the Core shows nothing', () => {
  const groups = ownedGroups([{ id: 7, family: 'housing', fp: '1x1', seed: 55, rarity: 'rare' }]);
  assert.equal(skinRole(placed(groups[0].variant), groups), 'owned');
  const basicHome = basicPieces().find((entry) => entry.id === 'home');
  assert.equal(skinRole(placed(basicHome.variant), groups), 'basic');
  assert.equal(skinRole({ ...placed(basicHome.variant), hub: true }, groups), null);
  assert.equal(skinRole(null, groups), null);
});

// Ken's Arcology: his housing unit is the basic one (he owns no pieces yet); an owned housing unit takes his design
test('Ken\'s saved housing design fits an owned 1x1 housing piece, keeps its ports, and Apply as skin finds it', () => {
  const kenHome = basicPieces().find((entry) => entry.key === 'housing:1x1:1:4101:15:0:s3');
  assert.ok(kenHome, 'the basic housing unit in Ken\'s draft');
  assert.equal(skinRole(placed(kenHome.variant), []), 'basic');
  const design = designOf(KEN_HOUSING);
  const pieces = [{ id: 1, family: 'housing', fp: '1x1', seed: 41, rarity: 'common' }, { id: 2, family: 'shop', fp: '1x1', seed: 42, rarity: 'common' }, { id: 3, family: 'housing', fp: '1x2', seed: 43, rarity: 'common' }];
  const plainGroups = ownedGroups(pieces);
  const targets = skinTargetsOf(design, plainGroups);
  assert.deepEqual(targets.map((group) => group.ids), [[1]]);
  const worn = ownedGroups(pieces, { [targets[0].base]: 'ken' }, { ken: design }).find((group) => group.base === targets[0].base);
  assert.ok(worn.skin === 'ken' && worn.key !== worn.base);
  assert.deepEqual(portsOf(worn.variant), portsOf(worn.plain));
  assert.equal(skinRole(placed(worn.variant), [worn]), 'owned');
  assert.notEqual(variantKey(worn.variant), variantKey(kenHome.variant));
});

// Ken, round 2: his housing design goes on the basic housing units in his Arcology; ports never change
test('basic skins: the housing design Ken saved goes on every basic housing unit by look only; sources take none; the Worker check accepts it', () => {
  const kenHome = basicPieces().find((entry) => entry.key === 'housing:1x1:1:4101:15:0:s3');
  const design = designOf(KEN_HOUSING);
  const targets = skinTargetsOf(design, [], [kenHome.key, kenHome.key, 'farm:1x1:1:4103:15:1']);
  assert.equal(targets.length, 1);
  assert.ok(targets[0].basic && targets[0].base === kenHome.key);
  assert.ok(skinsOk({ [kenHome.key]: 'ken' }, [], { ken: design }));
  assert.equal(skinsOk({ [kenHome.key]: 'ken' }, [], {}), false, 'a design the player does not have is refused');
  const water = basicPieces().find((entry) => entry.id === 'water');
  assert.equal(skinsOk({ [water.key]: 'ken' }, [], { ken: { ...design, family: water.variant.family, fp: water.variant.fp } }), false, 'sources keep their own body');
  assert.equal(skinRole(placed(water.variant), []), null);
  const seeds = basicLookSeeds({ [kenHome.key]: 'ken' }, { ken: design });
  assert.deepEqual(seeds, { [kenHome.key]: design.seed >>> 0 });
  wearBasic(seeds);
  const [shown] = withLooks([placed(kenHome.variant)]);
  wearBasic({});
  assert.equal(shown.lk, design.seed >>> 0);
  assert.deepEqual(portsOf(shown), portsOf(kenHome.variant));
  assert.notEqual(withLooks([placed(kenHome.variant)])[0].lk, design.seed >>> 0, 'cleared outside the Arcology');
});
