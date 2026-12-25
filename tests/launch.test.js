import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SITE_URL, FEEDBACK_URL } from '../js/config.js';
import { addressesIn, withAddress } from '../tools/site-address.js';
import { icoOf, ICONS } from '../tools/make-icons.js';
import { firstDailyDue, FIRST_DAILY_KEY } from '../js/ui/firstdaily.js';
import { COPY } from '../js/ui/copy.js';

const ROOT = new URL('../', import.meta.url); // repo root
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const html = read('index.html');
const head = html.slice(0, html.indexOf('</head>'));
const pngSize = (path) => { const data = readFileSync(new URL(path, ROOT)); return [data.readUInt32BE(16), data.readUInt32BE(20)]; };

test('the page has a title, a description and share tags; only the share tags hold the address, and they follow SITE_URL', () => {
  assert.match(head, /<title>Arco: [^<]+<\/title>/);
  assert.match(head, /<meta name="description" content="[^"]{60,160}">/);
  for (const tag of ['og:title', 'og:description', 'og:image', 'og:url', 'og:image:alt']) assert.match(head, new RegExp(`property="${tag}" content="[^"]+"`), tag);
  assert.match(head, /name="twitter:card" content="summary_large_image"/);
  assert.deepEqual([...new Set(addressesIn(html))], [SITE_URL]);
  assert.equal(html.match(/https?:\/\//g).length, addressesIn(html).length, 'no other absolute address');
  const moved = withAddress(html, 'https://arco.example/');
  assert.deepEqual([...new Set(addressesIn(moved))], ['https://arco.example/']);
  assert.equal(withAddress(moved), html, 'and back');
  assert.ok(!/[\u2013\u2014]/.test(head), 'no dashes');
});

test('icons, manifest and share image: every file exists at a relative path and has its size', () => {
  const local = [...head.matchAll(/(?:href|content)="([^"]+\.(?:png|ico|svg|webmanifest))"/g)].map((match) => match[1]).filter((path) => !path.startsWith('http'));
  assert.ok(local.length >= 6);
  for (const path of local) {
    assert.ok(!path.startsWith('/'), `${path} is relative`);
    assert.ok(existsSync(new URL(path, ROOT)), `${path} exists`);
  }
  for (const [file, size] of ICONS) assert.deepEqual(pngSize(file), [size, size], file);
  assert.deepEqual(pngSize('og-image.png'), [1200, 630]);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('/') && existsSync(new URL(icon.src, ROOT)), icon.src);
    assert.deepEqual(pngSize(icon.src), icon.sizes.split('x').map(Number));
  }
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
  const ico = readFileSync(new URL('favicon.ico', ROOT));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  const built = icoOf([{ size: 16, data: Buffer.from('a') }, { size: 256, data: Buffer.from('bc') }]);
  assert.deepEqual([built.readUInt8(6), built.readUInt8(22), built.readUInt32LE(18), built.readUInt32LE(34)], [16, 0, 38, 39]);
});

test('About and feedback: the menu link and draft text; an empty feedback address shows a placeholder', () => {
  const title = read('js/ui/titlescreen.js');
  assert.match(title, /COPY\.titleAbout/);
  assert.equal(typeof FEEDBACK_URL, 'string');
  for (const key of ['titleAbout', 'aboutTitle', 'aboutLine1', 'aboutLine2', 'aboutLine3', 'aboutFeedback', 'aboutFeedbackSoon', 'noteClose']) {
    assert.ok(COPY[key] && !/[\u2013\u2014]/.test(COPY[key]), key);
  }
});

test('first Daily explainer: due once per account, only after a first result', () => {
  const store = () => { const items = new Map(); return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) }; };
  const user = { playerId: '#000-009', settings: {} };
  assert.equal(firstDailyDue(user, 0, store()), true, 'before the first result is counted');
  assert.equal(firstDailyDue(user, 1, store()), true, 'or just after');
  assert.equal(firstDailyDue(user, 2, store()), false, 'not a later result');
  assert.equal(firstDailyDue(user, null, store()), false, 'not before the account stats load');
  assert.equal(firstDailyDue(null, 0, store()), false, 'not signed out');
  assert.equal(firstDailyDue({ ...user, settings: { firstDailySeen: true } }, 0, store()), false, 'seen on the account');
  const seen = store();
  seen.setItem(FIRST_DAILY_KEY, JSON.stringify(['#000-009']));
  assert.equal(firstDailyDue(user, 0, seen), false, 'seen on this device');
  assert.equal(firstDailyDue({ ...user, playerId: '#000-010' }, 0, seen), true, 'another account on the device');
  for (const key of ['firstDailyTitle', 'firstDailyLine1', 'firstDailyLine2', 'firstDailyLine3', 'firstDailyClose']) assert.ok(COPY[key] && !/[\u2013\u2014]/.test(COPY[key]), key);
});
