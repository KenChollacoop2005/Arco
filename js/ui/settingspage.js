import { withEye } from './passwordeye.js';
import { COPY } from './copy.js';
import { usernameProblem, USERNAME_MIN, USERNAME_MAX } from '../core/username.js';
import { playerHash } from '../core/route.js';
import { sketchRng, inkLine, inkRect, smoothPath } from '../core/sketch.js';
import { showRecoveryCode } from './recoverycode.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RENAME_DATE = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; // when a rename opens again
const PROTRACTOR_R = 64; // protractor radius, units
const PROTRACTOR_TICKS = 18; // ticks every 10 degrees
const DANGER_BOX = [300, 120]; // danger zone sketch box, units
const ARROW_HEAD = 9; // arrowhead side length, units

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function makeButton(className, text, type = 'button') {
  const element = node('button', className, text);
  element.type = type;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const errorText = (code) => COPY.accountErrors[code] || COPY.accountErrors.server;

function textInput(type, autocomplete, extra = {}) {
  const input = node('input');
  Object.assign(input, { type, autocomplete, required: true, spellcheck: false, ...extra });
  return input;
}

function field(label, input) {
  const wrap = node('label', 'blueprint-field');
  wrap.append(node('span', 'blueprint-label', label), input);
  return wrap;
}

// Protractor in the corner: half disc, degree ticks, centre mark
function protractorSvg() {
  const r = PROTRACTOR_R;
  const svg = svgNode('svg', { class: 'blueprint-protractor', viewBox: `${-r - 6} ${-r - 6} ${2 * r + 12} ${r + 14}`, 'aria-hidden': 'true' });
  svg.append(svgNode('path', { d: `M${-r} 0A${r} ${r} 0 0 1 ${r} 0Z`, class: 'blueprint-tool-body' }));
  svg.append(svgNode('path', { d: `M${-r * 0.42} 0A${r * 0.42} ${r * 0.42} 0 0 1 ${r * 0.42} 0`, class: 'blueprint-tool-line' }));
  for (let tick = 0; tick <= PROTRACTOR_TICKS; tick++) {
    const angle = Math.PI - (tick / PROTRACTOR_TICKS) * Math.PI;
    const inner = r - (tick % 3 === 0 ? 12 : 6);
    const [cos, sin] = [Math.cos(angle), -Math.sin(angle)];
    svg.append(svgNode('line', { x1: cos * inner, y1: sin * inner, x2: cos * r, y2: sin * r, class: 'blueprint-tool-line' }));
  }
  svg.append(svgNode('line', { x1: -6, y1: 0, x2: 6, y2: 0, class: 'blueprint-tool-line' }), svgNode('line', { x1: 0, y1: -6, x2: 0, y2: 0, class: 'blueprint-tool-line' }));
  return svg;
}

// Pencil resting near the protractor: hex body, sharpened cone, ferrule and eraser
function pencilSvg() {
  const svg = svgNode('svg', { class: 'blueprint-pencil', viewBox: '0 0 180 22', 'aria-hidden': 'true' });
  svg.append(
    svgNode('path', { d: 'M2 11L26 3H150V19H26Z', class: 'blueprint-tool-body' }),
    svgNode('path', { d: 'M2 11L26 3V19Z', class: 'blueprint-tool-tip' }),
    svgNode('path', { d: 'M26 11H150M2 11L9 8.6V13.4Z', class: 'blueprint-tool-line' }),
    svgNode('rect', { x: 150, y: 3, width: 12, height: 16, class: 'blueprint-tool-line' }),
    svgNode('path', { d: 'M162 3H174Q178 3 178 7V15Q178 19 174 19H162Z', class: 'blueprint-tool-body' }),
  );
  return svg;
}

// Danger zone: a sketched box, its label and hand drawn arrows at the button
function dangerSketch() {
  const rng = sketchRng('danger-zone');
  const [w, h] = DANGER_BOX;
  const svg = svgNode('svg', { class: 'blueprint-danger-sketch', viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  for (const d of inkRect(rng, 4, 4, w - 8, h - 8, { overshoot: [2, 7], bow: 0.01 })) svg.append(svgNode('path', { d, class: 'blueprint-ink' }));
  const arrow = (points) => {
    svg.append(svgNode('path', { d: smoothPath(points), class: 'blueprint-ink' }));
    const [[x1, y1], [x2, y2]] = points.slice(-2);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    for (const turn of [0.5, -0.5]) {
      const back = angle + Math.PI + turn;
      svg.append(svgNode('path', { d: inkLine(rng, x2, y2, x2 + Math.cos(back) * ARROW_HEAD, y2 + Math.sin(back) * ARROW_HEAD, { overshoot: [0, 1] }), class: 'blueprint-ink' }));
    }
  };
  arrow([[22, 30], [40, 50], [70, 70], [96, 78]]);
  arrow([[w - 20, 26], [w - 34, 52], [w - 62, 70], [w - 92, 78]]);
  return svg;
}

// Settings: game options for everyone, then rename, password and the danger zone when signed in
// hooks: openSignIn(); controls: the on-screen controls setting
export function setupSettingsPage(api, { page, close, openSignIn, controls = null }) {
  let shown = false;
  let deleting = false;

  function header() {
    const head = node('header', 'sheet-head');
    const shut = makeButton('plain sheet-close', COPY.pageClose);
    shut.addEventListener('click', close);
    head.append(node('span', 'sheet-kicker', COPY.settingsKicker), shut);
    return head;
  }

  // Runs a request with the form locked; the reason shows on failure
  async function busy(form, status, work, name = null) {
    const problem = name === null ? null : usernameProblem(name);
    if (problem) {
      status.textContent = errorText(problem);
      return { ok: false, error: problem };
    }
    const controls = [...form.querySelectorAll('input, button')];
    for (const control of controls) control.disabled = true;
    status.textContent = COPY.accountWorking;
    const result = await work();
    for (const control of controls) control.disabled = false;
    status.textContent = result.ok ? '' : errorText(result.error);
    return result;
  }

  function section(title, form) {
    const block = node('section', 'blueprint-section');
    block.append(node('h3', 'blueprint-heading', title), form);
    return block;
  }

  // Game options, saved on this device and on the account when signed in
  function gameSection() {
    const form = node('div', 'blueprint-form settings-game');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'settings-controls';
    box.checked = controls.on();
    box.addEventListener('change', () => controls.set(box.checked));
    const label = node('label', 'blueprint-check');
    label.append(box, node('span', 'blueprint-label', COPY.settingsControls));
    form.append(label, node('p', 'blueprint-note', COPY.settingsControlsNote));
    return section(COPY.settingsGame, form);
  }

  function renameForm(user) {
    const form = node('form', 'blueprint-form');
    const waiting = user.renameAfter > Date.now();
    const input = textInput('text', 'username', { minLength: USERNAME_MIN, maxLength: USERNAME_MAX, value: user.username, disabled: waiting });
    const status = node('p', 'blueprint-status');
    status.setAttribute('role', 'status');
    const save = makeButton('blueprint-button', COPY.accountSave, 'submit');
    save.disabled = waiting;
    const next = waiting ? fill(COPY.accountRenameWait, { when: new Date(user.renameAfter).toLocaleString('en-US', RENAME_DATE) }) : COPY.accountRenameHint;
    form.append(node('p', 'blueprint-note settings-rename-note', next), field(COPY.accountNewUsername, input), save, status);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (waiting) return;
      const name = input.value.trim();
      const result = await busy(form, status, () => api.changeUsername(name), name);
      if (result.ok) {
        render();
        page.querySelector('.settings-rename-status').textContent = COPY.accountRenamed;
      }
    });
    status.classList.add('settings-rename-status');
    return form;
  }

  function passwordForm() {
    const form = node('form', 'blueprint-form');
    const current = textInput('password', 'current-password');
    const next = textInput('password', 'new-password', { minLength: 8 });
    const status = node('p', 'blueprint-status');
    status.setAttribute('role', 'status');
    form.append(node('p', 'blueprint-note', COPY.accountPasswordHint), field(COPY.accountCurrentPassword, withEye(current)), field(COPY.accountNewPassword, withEye(next)), makeButton('blueprint-button', COPY.accountSave, 'submit'), status);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const result = await busy(form, status, () => api.changePassword(current.value, next.value));
      if (result.ok) {
        form.reset();
        status.textContent = COPY.accountPasswordChanged;
      } else current.select();
    });
    return form;
  }

  // New recovery code; the old one stops working
  function recoveryForm(user) {
    const form = node('form', 'blueprint-form settings-recovery');
    const password = textInput('password', 'current-password');
    const status = node('p', 'blueprint-status');
    status.setAttribute('role', 'status');
    form.append(node('p', 'blueprint-note', user.hasRecovery === false ? COPY.recoverySettingsNone : COPY.recoverySettingsHint), field(COPY.accountPassword, withEye(password)), makeButton('blueprint-button', COPY.recoveryMake, 'submit'), status);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const result = await busy(form, status, () => api.newRecovery(password.value));
      if (result.ok) {
        form.reset();
        await showRecoveryCode(result.data.code);
      } else password.select();
    });
    return form;
  }

  function dangerZone() {
    const zone = node('section', 'blueprint-danger');
    zone.append(dangerSketch(), node('p', 'blueprint-danger-label', COPY.settingsDanger));
    const remove = makeButton('blueprint-button is-danger settings-delete', COPY.accountDelete);
    remove.setAttribute('aria-expanded', String(deleting));
    remove.addEventListener('click', () => {
      deleting = !deleting;
      render();
      page.querySelector('.settings-delete-form input')?.focus();
    });
    zone.append(remove);
    if (deleting) {
      const form = node('form', 'blueprint-form settings-delete-form');
      const password = textInput('password', 'current-password');
      const status = node('p', 'blueprint-status');
      status.setAttribute('role', 'status');
      form.append(node('p', 'blueprint-note', COPY.accountDeleteAsk), field(COPY.accountPassword, withEye(password)), makeButton('blueprint-button is-danger', COPY.accountDeleteConfirm, 'submit'), status);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const result = await busy(form, status, () => api.deleteAccount(password.value));
        if (result.ok) status.textContent = COPY.accountDeleted;
      });
      zone.append(form);
    }
    return zone;
  }

  function render() {
    if (!shown) return;
    const user = api.user();
    const sheet = node('article', 'sheet blueprint-sheet settings-sheet');
    sheet.append(protractorSvg(), pencilSvg(), header());
    if (!user) {
      const signIn = makeButton('blueprint-button', COPY.accountSignIn);
      signIn.addEventListener('click', () => {
        close();
        openSignIn();
      });
      if (controls) sheet.append(gameSection());
      sheet.append(node('p', 'blueprint-note', COPY.settingsSignedOut), signIn);
      page.replaceChildren(sheet);
      return;
    }
    const who = node('div', 'blueprint-who');
    who.append(node('strong', 'blueprint-name', user.username), node('span', 'blueprint-id', user.playerId));
    const view = node('a', 'blueprint-link settings-view-profile', COPY.accountViewProfile);
    view.href = playerHash(user.playerId);
    who.append(view);
    sheet.append(who);
    if (controls) sheet.append(gameSection());
    sheet.append(section(COPY.accountChangeName, renameForm(user)), section(COPY.accountChangePassword, passwordForm()), section(COPY.recoverySection, recoveryForm(user)), dangerZone());
    page.replaceChildren(sheet);
  }

  function show() {
    shown = true;
    deleting = false;
    page.hidden = false;
    render();
  }

  function hide() {
    shown = false;
    deleting = false;
    page.hidden = true;
    page.replaceChildren();
  }

  page.setAttribute('aria-label', COPY.settingsKicker);
  page.addEventListener('click', (event) => {
    if (event.target === page) close();
  });
  api.onChange(() => {
    if (!shown) return;
    deleting = false;
    render();
  });
  return { show, hide };
}
