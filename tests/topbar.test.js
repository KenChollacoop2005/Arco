import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('top bar: the right group sits in the third column, the centre is left to the score tab', () => {
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  assert.match(css, /\.topbar \{[^}]*grid-template-columns: 1fr auto 1fr;/);
  assert.match(css, /\.topbar-right \{[^}]*grid-column: 3;/);
  assert.match(css, /\.score-tab \{[^}]*position: absolute;[^}]*left: 50%;/);
});
