import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { makeFigure } from '../js/core/figure.js';
import { residentRecord } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';

installFakeDom();
const { setupResidentPanel } = await import('../js/ui/residentpanel.js');

const IDS = ['residentsDrawer', 'residentCards', 'residentsCount', 'residentPanel', 'residentDetail', 'residentNav', 'residentPage', 'residentMove', 'residentBack', 'residentStatus', 'residentTools', 'residentsStatus', 'newResident', 'residentSave', 'residentPrev', 'residentNext', 'residentsClear', 'residentFilters'];

// The panel's elements, a home with one resident in it, and the calls the panel makes
function setup() {
  document.body.replaceChildren();
  const element = {};
  for (const id of IDS) {
    element[id] = document.createElement(['residentMove', 'residentBack', 'newResident', 'residentSave', 'residentPrev', 'residentNext'].includes(id) ? 'button' : 'div');
    element[id].id = id;
  }
  element.residentsDrawer.append(element.residentsClear, element.residentFilters, element.residentCards, element.residentsCount, element.residentsStatus, element.newResident);
  element.residentPanel.append(element.residentDetail, element.residentNav, element.residentPage, element.residentMove, element.residentBack, element.residentStatus, element.residentTools, element.residentSave);
  element.residentNav.append(element.residentPrev, element.residentNext);
  document.body.append(element.residentsDrawer, element.residentPanel);
  const home = { id: 4, family: 'housing', fp: '1x1', h: 1, x: 0, y: 0, z: 0, rot: 0, seed: 1, mask: 15, roof: false };
  const record = { ...residentRecord(rollResident(11, 'carry', { amenities: [], others: [], names: [], start: null }), null), home: 4 };
  let selected = record.id;
  const residents = {
    list: () => [record],
    select: (id) => { selected = id; },
    selected: () => selected,
    evaluation: () => null,
    figureOf: (entry) => makeFigure(entry.looks),
    preview: () => Promise.resolve(null),
    assign: () => true,
    homeOf: () => home,
    onChange: () => {},
  };
  const app = { structure: { modules: [home] }, selection: [], mode: 'puzzle', modeListeners: [], structureListeners: [], selectListeners: [] };
  const calls = { carry: 0, drop: 0 };
  const hooks = { select() {}, face() {}, idAt: () => null, setState() {}, canvas: document.createElement('canvas'), carry: () => calls.carry++, drop: () => calls.drop++, save: () => '' };
  const panel = setupResidentPanel(app, residents, hooks);
  return { element, panel, record, calls };
}

test('a moved resident goes back home on a press in the Resident drawer or the residents box, and that click does nothing else', () => {
  for (const area of ['residentPanel', 'residentsDrawer']) {
    const { element, panel, record, calls } = setup();
    assert.equal(panel.move(record.id), true);
    assert.equal(panel.placing(), record.id);
    assert.equal(calls.carry, 1);
    const inner = document.createElement('span');
    element[area].append(inner);
    let clicks = 0;
    inner.addEventListener('click', () => clicks++);
    inner.dispatch('pointerdown');
    assert.equal(panel.placing(), null, `${area}: put back`);
    assert.equal(calls.drop, 1, `${area}: the figure leaves the cursor`);
    inner.click();
    assert.equal(clicks, 0, `${area}: the click that put them back is used up`);
    inner.dispatch('pointerdown');
    inner.click();
    assert.equal(clicks, 1, `${area}: later clicks work as before`);
  }
});

test('a press elsewhere, or a right button press, does not put a moved resident back', () => {
  const { element, panel, record } = setup();
  panel.move(record.id);
  const outside = document.createElement('div');
  document.body.append(outside);
  outside.dispatch('pointerdown');
  assert.equal(panel.placing(), record.id);
  element.residentPanel.dispatch('pointerdown', { button: 2 });
  assert.equal(panel.placing(), record.id);
});
