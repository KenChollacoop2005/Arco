import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY } from '../js/ui/copy.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
const between = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
const tagOf = (id) => page.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`))[0];

test('Reset puzzle sits right under Submit, the same size, in red', () => {
  const panel = between('id="puzzlePanel"', '</section>');
  assert.ok(panel.indexOf('id="puzzleSubmit"') < panel.indexOf('id="puzzleReset"'), 'Reset below Submit');
  assert.ok(!panel.slice(panel.indexOf('id="puzzleSubmit"'), panel.indexOf('id="puzzleReset"')).includes('<fieldset'), 'nothing between them but the tooltip');
  assert.match(tagOf('puzzleReset'), /class="primary danger"/);
  assert.match(css, /#puzzleSubmit, \.puzzle-panel #puzzleReset \{ width: 100%; \}/);
});

test('Submit has a tooltip, not a status line', () => {
  assert.doesNotMatch(page, /<p class="status" id="puzzleCheck"/);
  assert.match(page, /<span class="tip" id="puzzleCheck" role="tooltip"><\/span>/);
  assert.equal(COPY.puzzleReady, 'Ready to submit');
});

test('Show lines sits in the Build row next to Clear, and left the action box', () => {
  const row = between('id="buildDrawer"', 'class="field-row"');
  const clear = row.indexOf('id="buildClear"');
  const lines = row.indexOf('id="showLines"');
  assert.ok(clear >= 0 && lines > clear, 'after Clear in the Build row');
  assert.ok(!row.slice(clear, lines).includes('<button type="button" class="plain" id'), 'next to Clear, apart from mode-only buttons');
  assert.ok(!between('class="panel action-panel"', '</section>').includes('id="showLines"'));
  assert.equal((page.match(/id="showLines"/g) || []).length, 1);
});

test('Clear asks with the locked pieces note', () => {
  assert.equal(COPY.confirmClear, 'Clear everything you placed? Locked pieces stay.');
});

// Ken's playtest (Run F4C): a locked Submit says why on the button, naming the failing check
test('a locked Submit names its first failing check in plain words', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { submitLabel } = await import('../js/ui/puzzle.js');
  const { COPY } = await import('../js/ui/copy.js');
  assert.deepEqual(submitLabel({ valid: false, problems: ['unstable'] }), { text: "Can't submit: the structure does not stand", blocked: true });
  assert.equal(submitLabel({ valid: false, problems: ['home-full', 'unstable'] }).text, "Can't submit: the structure does not stand", 'the first check in order is named');
  assert.deepEqual(submitLabel({ valid: true, problems: [] }), { text: COPY.puzzleSubmit, blocked: false });
  assert.deepEqual(submitLabel(null), { text: COPY.puzzleSubmit, blocked: false }, 'still scoring');
  assert.equal(submitLabel({ valid: false, problems: ['unstable'] }, true).blocked, false, 'par shown');
  assert.match(css, /#puzzleSubmit\.is-blocked \{ white-space: normal;/);
});
