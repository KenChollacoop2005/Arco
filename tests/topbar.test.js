import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('top bar: the right group sits in the third column, the centre is left to the score tab', () => {
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  assert.match(css, /\.topbar \{[^}]*grid-template-columns: 1fr auto 1fr;/);
  assert.match(css, /\.topbar-right \{[^}]*grid-column: 3;/);
  assert.match(css, /\.score-tab \{[^}]*position: absolute;[^}]*left: 50%;/);
});

test('top bar: Sandbox, Puzzle, Drawing on the left; Collection, Arcology, the time button and the profile on the right', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const left = html.slice(html.indexOf('class="topbar-left"'), html.indexOf('id="scoreTab"'));
  const right = html.slice(html.indexOf('class="topbar-right"'), html.indexOf('id="accountPanel"'));
  assert.deepEqual([...left.matchAll(/data-mode="(\w+)"/g)].map((match) => match[1]), ['generate', 'puzzle', 'drawing']);
  assert.deepEqual([...right.matchAll(/data-mode="(\w+)"/g)].map((match) => match[1]), ['collection', 'arcology']);
  const order = ['data-mode="arcology"', 'id="timeButton"', 'id="timeOfDay"', 'id="profileButton"'].map((part) => right.indexOf(part));
  assert.ok(order.every((spot, index) => spot > 0 && (index === 0 || spot > order[index - 1])), String(order));
  // The slider sits in the popover the button opens
  assert.ok(right.indexOf('id="timePopover"') < right.indexOf('id="timeOfDay"'));
});
