import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SITE_URL } from '../js/config.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)); // repo root
const SHARE_TAG = /(<meta (?:property|name)="(?:og:url|og:image|twitter:image)" content=")https?:\/\/[^"]*?\/(?=(?:og-image\.png)?")/g; // share tags holding the address

// index.html with every share tag on the given address
export const withAddress = (html, base = SITE_URL) => html.replace(SHARE_TAG, `$1${base.replace(/\/?$/, '/')}`);

// Share tag addresses found in index.html
export const addressesIn = (html) => [...html.matchAll(SHARE_TAG)].map((match) => match[0].slice(match[1].length));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = ROOT + 'index.html';
  writeFileSync(file, withAddress(readFileSync(file, 'utf8')));
  console.log(`Share tags now use ${SITE_URL}`);
}
