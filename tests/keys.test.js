import test from 'node:test';
import assert from 'node:assert/strict';
import { letterOf, isCommand, historyOf } from '../js/ui/keys.js';

const press = (key, code, extra = {}) => ({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, getModifierState: (name) => name === 'AltGraph' && !!extra.altGraph, ...extra });

test('undo and redo follow the letter on the key cap, on QWERTZ and AZERTY', () => {
  // QWERTZ: Z and Y swap places
  assert.equal(historyOf(press('z', 'KeyY', { ctrlKey: true })), 'undo');
  assert.equal(historyOf(press('y', 'KeyZ', { ctrlKey: true })), 'redo');
  assert.equal(historyOf(press('Z', 'KeyY', { ctrlKey: true, shiftKey: true })), 'redo');
  // AZERTY: Z sits where W is, W where Z is
  assert.equal(historyOf(press('z', 'KeyW', { ctrlKey: true })), 'undo');
  assert.equal(historyOf(press('w', 'KeyZ', { ctrlKey: true })), null);
  assert.equal(historyOf(press('Z', 'KeyW', { ctrlKey: true, shiftKey: true })), 'redo');
  assert.equal(historyOf(press('y', 'KeyY', { ctrlKey: true })), 'redo');
  // US and Caps Lock
  assert.equal(historyOf(press('Z', 'KeyZ', { ctrlKey: true })), 'undo');
  assert.equal(historyOf(press('Y', 'KeyY', { ctrlKey: true })), 'redo');
});

test('Cmd works like Ctrl, AltGr and plain letters are not commands', () => {
  assert.equal(historyOf(press('z', 'KeyZ', { metaKey: true })), 'undo');
  assert.equal(historyOf(press('z', 'KeyZ', { metaKey: true, shiftKey: true })), 'redo');
  assert.equal(historyOf(press('y', 'KeyY', { metaKey: true })), 'redo');
  assert.equal(historyOf(press('z', 'KeyZ')), null);
  assert.equal(isCommand(press('z', 'KeyZ', { ctrlKey: true, altKey: true, altGraph: true })), false);
  assert.equal(isCommand(press('z', 'KeyZ', { ctrlKey: true, altKey: true })), false);
});

test('a layout with no Latin letters falls back to the physical key', () => {
  assert.equal(historyOf(press('я', 'KeyZ', { ctrlKey: true })), 'undo');
  assert.equal(historyOf(press('н', 'KeyY', { ctrlKey: true })), 'redo');
  assert.equal(letterOf(press('к', 'KeyR')), 'r');
  assert.equal(letterOf(press('Escape', 'Escape')), 'escape');
  assert.equal(letterOf(press('Delete', 'Delete')), 'delete');
  assert.equal(letterOf({}), '');
});
