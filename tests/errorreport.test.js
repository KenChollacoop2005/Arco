import test from 'node:test';
import assert from 'node:assert/strict';
import { browserOf, errorText, trimStack, createErrorReporter, ERROR_REPORTS_MAX, ERROR_STACK_LINES } from '../js/core/errorreport.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.86 Safari/537.36';
const EDGE = CHROME + ' Edg/131.0.2903.70';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

test('the browser is named with its major version only', () => {
  assert.equal(browserOf(CHROME), 'Chrome 131');
  assert.equal(browserOf(EDGE), 'Edge 131');
  assert.equal(browserOf(FIREFOX), 'Firefox 133');
  assert.equal(browserOf(SAFARI), 'Safari 18');
  assert.equal(browserOf(''), 'Unknown browser');
});

test('a report holds the message, a trimmed stack without the site address, and the browser', () => {
  const error = new TypeError('drawing.ghost is null');
  error.stack = ['TypeError: drawing.ghost is null', ...Array.from({ length: 20 }, (unused, index) => `    at step${index} (https://arco.example/js/ui/lines.js:${index}:4)`)].join('\n');
  const text = errorText(error, { browser: 'Chrome 131', origin: 'https://arco.example' });
  const lines = text.split('\n');
  assert.equal(lines[0], 'TypeError: drawing.ghost is null');
  assert.equal(lines.length, 1 + ERROR_STACK_LINES + 1);
  assert.equal(lines[1], 'at step0 (/js/ui/lines.js:0:4)');
  assert.equal(lines.at(-1), 'Browser: Chrome 131');
  assert.ok(!text.includes('arco.example'));
  assert.equal(errorText('plain rejection', { browser: 'Firefox 133' }), 'plain rejection\nBrowser: Firefox 133');
  assert.equal(trimStack(''), '');
});

test('each distinct error is sent once, and at most five per page load', async () => {
  const sent = [];
  const report = createErrorReporter({ send: async (entry) => sent.push(entry), tab: () => 'puzzle', version: '0.3.3', browser: 'Chrome 131' });
  // The same throw site twice gives the same error
  const same = () => new Error('same');
  assert.equal(report(same()), true);
  assert.equal(report(same()), false, 'repeat skipped');
  for (let index = 0; index < 10; index++) report(new Error(`other ${index}`));
  assert.equal(sent.length, ERROR_REPORTS_MAX);
  assert.deepEqual(Object.keys(sent[0]).sort(), ['kind', 'tab', 'text', 'version']);
  assert.deepEqual([sent[0].kind, sent[0].tab, sent[0].version], ['error', 'puzzle', '0.3.3']);
});

test('a failing send never throws back into the page', async () => {
  const report = createErrorReporter({ send: () => Promise.reject(new Error('offline')), tab: () => 'generate', version: '0.3.3', browser: 'Chrome 131' });
  assert.equal(report(new Error('boom')), true);
  const broken = createErrorReporter({ send: () => { throw new Error('no api'); }, tab: () => 'generate', version: '0.3.3', browser: 'Chrome 131' });
  assert.doesNotThrow(() => broken(new Error('boom')));
});

test('error reports (Ken, Run T6C): harmless browser warnings are never sent, real errors still are', () => {
  const sent = [];
  const report = createErrorReporter({ send: (entry) => sent.push(entry), tab: () => 'arcology', version: '0.4.27', browser: 'Edge 143' });
  assert.equal(report('ResizeObserver loop completed with undelivered notifications.'), false);
  assert.equal(report('ResizeObserver loop limit exceeded'), false);
  assert.equal(report(new Error('ResizeObserver loop completed with undelivered notifications.')), false);
  assert.equal(report('Script error.'), false);
  assert.equal(sent.length, 0, 'nothing sent for noise');
  assert.equal(report(new TypeError("Cannot read properties of null (reading 'points')")), true);
  assert.equal(report('Uncaught ReferenceError: resize is not defined'), true, 'an error that names a resize is still real');
  assert.equal(sent.length, 2);
});
