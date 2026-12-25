import { COPY } from './copy.js';
import { ARCOLOGY_CORE, ARCOLOGY_PLAN_PORTS, DELIVERY_FAMILIES, RESIDENT_RARITIES, MODULE_TEST_SEED, MODULE_TEST_STREAM, CELL_MM } from '../config.js';
import { FAMILIES } from '../core/catalog.js';
import { CROP_IDS, isStarter } from '../core/crops.js';
import { emptyWiring } from '../core/wiring.js';

const RARITY_SEED_STEP = 101; // seed gap between rarities, so each tier is its own piece
const TEST_PLAYER = Object.freeze({ id: -1, playerId: -1, username: 'module-test' }); // stand-in player, never sent anywhere
const KEEP_CALLS = ['onChange', 'onRecoveryTicket']; // api calls that never reach the server
const SANDBOX_TAB = 'sandbox'; // tray tab for the Sandbox families

// Storage that lives in this page only, so no saved item is read or written
export function memoryStore() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
  };
}

// Families only the Sandbox builds
export const sandboxFamilies = () => Object.keys(FAMILIES).filter((id) => !DELIVERY_FAMILIES.includes(id) && !FAMILIES[id].disabled);

// One owned piece per Delivery family at each rarity, then one per Sandbox family
export function testPieces() {
  let id = 1;
  const owned = DELIVERY_FAMILIES.flatMap((family, index) => RESIDENT_RARITIES.map((rarity, step) => ({ id: id++, family, fp: FAMILIES[family].footprints[0], seed: MODULE_TEST_SEED + index + step * RARITY_SEED_STEP, rarity })));
  const sandbox = sandboxFamilies().map((family, index) => ({ id: id++, family, fp: FAMILIES[family].footprints[0], seed: MODULE_TEST_SEED + index, rarity: 'common' }));
  return [...owned, ...sandbox];
}

// The test plinth's stream, always in the same cells, ending at the south rim
export function testStream() {
  const { line, from, to } = MODULE_TEST_STREAM;
  const cells = Array.from({ length: from - to + 1 }, (unused, step) => [line, from - step]);
  return { alongX: false, flow: -1, line, cells, path: cells.map(([cellX, cellY]) => [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM]) };
}

// An empty plinth: only the Core
export const emptyTestPlan = () => ({ pieces: [], residents: {}, wires: emptyWiring(), skins: {}, core: [...ARCOLOGY_CORE.cell], ports: ARCOLOGY_PLAN_PORTS });

// The Arcology as the server would send it: every crop known, no residents, no filing
export function testArcology(now = Date.now()) {
  return {
    arcology: { seed: MODULE_TEST_SEED, draft: emptyTestPlan(), filed: null, filedAt: null, helpSeen: true, wantsMet: [], scores: {} },
    pieces: testPieces(),
    residents: [],
    crops: { found: CROP_IDS.filter((crop) => !isStarter(crop)).map((crop) => ({ crop, at: now })), tries: {} },
    legacy: true, // the page shows the legacy Studio and Home looks
    now,
  };
}

// A local Arcology for timing, put on the page by the test driver as window.moduleTestFixture
function withFixture(data) {
  const saved = globalThis.moduleTestFixture;
  if (!saved || typeof saved !== 'object' || !saved.arcology) return data;
  return { ...data, arcology: { ...data.arcology, ...saved.arcology }, residents: Array.isArray(saved.residents) ? saved.residents : data.residents };
}

// Every server call answers offline here; the Arcology gets the test plinth and saves go nowhere
export function cutOffApi(api) {
  for (const name of Object.keys(api)) {
    if (typeof api[name] === 'function' && !KEEP_CALLS.includes(name)) api[name] = async () => ({ ok: false, status: 0, data: {}, error: 'offline' });
  }
  api.user = () => TEST_PLAYER;
  api.arcology = async () => ({ ok: true, status: 200, data: withFixture(testArcology()), error: null });
  api.saveArcologyDraft = async () => ({ ok: true, status: 200, data: { times: {}, now: Date.now() }, error: null });
  api.arcologySeen = async () => ({ ok: true, status: 200, data: {}, error: null });
  return api;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// A pressed or unpressed option button
function toggle(text, on, onChange) {
  const press = node('button', 'plain debug-button', text);
  press.type = 'button';
  press.setAttribute('aria-pressed', String(on));
  press.addEventListener('click', () => {
    const next = press.getAttribute('aria-pressed') !== 'true';
    press.setAttribute('aria-pressed', String(next));
    onChange(next);
  });
  return press;
}

// Test page options and the Sandbox tray tab; hooks: options {unlimited, instant}, reset(plan), changed(), select(id), place(instance), frame(id)
export function openModuleTest(hooks) {
  document.body.classList.add('is-module-test');
  // A plan laid out from the console, for checking shapes
  window.moduleTestLoad = (plan) => hooks.reset({ ...emptyTestPlan(), ...plan });
  // A placed piece picked from the console
  window.moduleTestSelect = (id) => hooks.select(id);
  // The camera framed on a placed piece, from the console
  window.moduleTestFrame = (id) => hooks.frame(id);
  // A module placed as a press would, from the console
  window.moduleTestPlace = (instance) => hooks.place(instance);
  const tabs = document.querySelector('input[name="arcologyTray"]');
  if (tabs && !document.querySelector(`input[name="arcologyTray"][value="${SANDBOX_TAB}"]`)) {
    const label = node('label');
    const input = node('input');
    input.type = 'radio';
    input.name = 'arcologyTray';
    input.value = SANDBOX_TAB;
    input.addEventListener('change', () => tabs.dispatchEvent(new Event('change')));
    label.append(input, node('span', '', COPY.moduleTestSandboxTab));
    tabs.closest('fieldset').append(label);
  }
  const panel = node('aside', 'debug-page module-test');
  panel.setAttribute('aria-label', COPY.moduleTestTitle);
  const reset = node('button', 'plain debug-button', COPY.moduleTestReset);
  reset.type = 'button';
  reset.addEventListener('click', () => hooks.reset());
  panel.append(
    node('h2', 'debug-title', COPY.moduleTestTitle),
    node('p', 'hint', COPY.moduleTestNote),
    reset,
    toggle(COPY.moduleTestSupply, hooks.options.unlimited, (on) => {
      hooks.options.unlimited = on;
      hooks.changed();
    }),
    toggle(COPY.moduleTestInstant, hooks.options.instant, (on) => {
      hooks.options.instant = on;
      hooks.changed();
    }),
  );
  document.body.append(panel);
  return panel;
}
