import { COPY } from './copy.js';
import { letterOf, historyOf } from './keys.js';
import { PIVOT_OFF_MM, WIRE_PIVOT_OFF_MM, CORNER_STUB_MM, PIPE_AXIS_SNAP, PIPE_RADIUS_MM } from '../config.js';
import { lineInFront } from '../core/pointer.js';
import { FAMILIES } from '../core/catalog.js';
import { stringTypeOf, orient, withConnection, withCut, cutLine, pairKey, endKey, drawnRoute, drawnStart, pickUpEnd, samePart } from '../core/wiring.js';
import { attachFx } from '../core/fx.js';
import { checkSegment, lineTotals, pipeRuns, readout, segmentTilt, cornerPivot, stemLine, pivotOnWall, solidAt, pullAt } from '../core/drawn.js';
import { STATE_HIGHLIGHT } from '../render/materials.js';
import { portStates, settledHover, playablePort, portSkin } from '../core/portview.js';
import { portCard } from '../core/portcard.js';

const PORT_HIT_PX = 12; // press and hover reach around a port
const STRING_HIT_PX = 16; // click reach around a line, wide for trackpads
const DEPTH_SLACK_MM = 2.5; // a port this close behind the surface still counts as seen
const LINE_RADIUS_MM = PIPE_RADIUS_MM; // thickest line; its centre may sit this far behind a drawn surface and still show
const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead
const STRING_TYPES = { pipes: 'water', wires: 'power', lines: 'line', lights: 'line' }; // service lists a player can cut, by string type
const PEEK_OFFSET_PX = [16, 18]; // readout offset from the cursor
const REFUSED_MS = 1600; // a refused click's reason stays this long
const HOVER_SHOW_MS = 220; // hover settles this long before ports change
const CARD_OFFSET_PX = [18, -14]; // port card offset from the port on screen
const CARD_TAP_MS = 2400; // a tapped port's card stays this long on touch
const REAL_PROBE_MM = 0.6; // depth under a hit checked for real geometry

// Drawing lines by hand: press a port, click pivots, click a lit port to finish
// hooks: canvas, project(point), picker, marks, flows(), modules(), wiring(), setWiring(next) -> Promise,
// hooks from the app: context, stems, line flags
export function setupLines(app, hooks) {
  const query = (selector) => document.querySelector(selector);
  const bar = query('#wireBar');
  const text = query('#wireText');
  const cutButton = query('#wireCut');
  const peek = query('#wirePeek');
  const card = query('#portCard');
  let cardUntil = 0;
  let drawing = null;
  const hover = settledHover(HOVER_SHOW_MS);
  let hoverTimer = 0;
  let hoveredPort = null;
  let selected = null;
  let refusedUntil = 0;
  let refusedText = '';
  let lastEvent = null;
  // A guided run may refuse a step of drawing and hears of bends
  const allowed = (action) => !hooks.allow || hooks.allow(action);
  const told = (action) => hooks.did && hooks.did(action);
  const endOf = (port) => ({ module: port.module, index: port.index });

  // Carrying a resident: ports and lines take no hover or click
  const blocked = () => !!(hooks.blocked && hooks.blocked());
  const enabled = () => !!app.structure && (app.mode === 'generate' || app.mode === 'puzzle' || app.mode === 'arcology') && !blocked();
  const portsNow = () => {
    const flows = hooks.flows();
    return flows ? flows.ports.filter(playablePort) : [];
  };
  // Ports to see and press: always while drawing, else when the mode shows them
  const shownPorts = () => (drawing || hooks.portsShown() ? portsNow() : []);
  // The worker sends active ports only, without the flag
  // Modules with the open world's perk effects on copies, so budgets match the checks
  const modulesNow = () => {
    const effects = hooks.effects ? hooks.effects() : null;
    return effects ? attachFx(hooks.modules().map((instance) => ({ ...instance })), effects) : hooks.modules();
  };
  const baseNow = () => ({ modules: modulesNow(), mounts: portsNow().map((port) => ({ ...port, active: true })), context: hooks.context() });

  function screen(point) {
    const rect = hooks.canvas.getBoundingClientRect();
    const projected = hooks.project(point);
    return [rect.left + ((projected[0] + 1) / 2) * rect.width, rect.top + ((1 - projected[1]) / 2) * rect.height];
  }

  // Where a port's line meets it: the end of its stem
  const tipOf = (port) => hooks.stemOf(port).tip;

  // First surface under the pointer that is real geometry; decor is looked through
  function wallSurface(event) {
    const context = hooks.context();
    const real = (surface) => surface.module === null || solidAt(context, surface.point.map((value, axis) => value - surface.normal[axis] * REAL_PROBE_MM));
    return hooks.picker.surfacesAt(event).find(real) || null;
  }

  // A point the camera can see under the pointer: nothing solid sits nearer
  function inView(point, event, surface = wallSurface(event)) {
    if (!surface) return true;
    const eye = hooks.eye();
    const toPoint = Math.hypot(...point.map((value, axis) => value - eye[axis]));
    const toSurface = Math.hypot(...surface.point.map((value, axis) => value - eye[axis]));
    return toPoint <= toSurface + DEPTH_SLACK_MM;
  }

  // Eye distance to a point
  const fromEye = (point) => Math.hypot(...point.map((value, axis) => value - hooks.eye()[axis]));
  // First drawn surface along the ray through a point's screen spot, decor included (Run M13)
  const drawnHit = (point) => {
    const [clientX, clientY] = screen(point);
    return hooks.picker.surfaceAt({ clientX, clientY });
  };

  // A port the camera can see: nothing nearer sits on the ray to it, and no other module's drawn surface covers it
  const seen = (port, event) => {
    if (!inView(tipOf(port), event)) return false;
    const hit = drawnHit(tipOf(port));
    return !hit || hit.module === null || hit.module === port.module || fromEye(tipOf(port)) <= fromEye(hit.point) + DEPTH_SLACK_MM;
  };

  function nearestPort(event, list) {
    let best = null;
    for (const port of list) {
      const [x, y] = screen(tipOf(port));
      const gap = Math.hypot(x - event.clientX, y - event.clientY);
      if (gap <= PORT_HIT_PX && (!best || gap < best.gap)) best = { port, gap };
    }
    return best && seen(best.port, event) ? best.port : null;
  }

  // Ends already on each port, from the current lines
  function portLoad() {
    const flows = hooks.flows();
    const load = new Map();
    if (!flows) return load;
    for (const list of Object.keys(STRING_TYPES)) for (const string of flows.services[list] || []) for (const end of [string.from, string.to]) load.set(endKey(end), (load.get(endKey(end)) || 0) + 1);
    return load;
  }

  // Ports the line being drawn may finish on
  function finishPorts() {
    if (!drawing) return [];
    const load = portLoad();
    return portsNow().filter((port) => !samePart(port, drawing.start) && orient(drawing.start, port).ok && (load.get(endKey(port)) || 0) < port.capacity);
  }

  // Show lines shows lines only; ports follow hover and selection
  const viewNow = () => ({ hovered: hover.current(), selection: app.selection, hoverPort: hoveredPort });

  // Hover changes wait a moment, so ports never blink
  function hoverModule(id) {
    const before = hover.current();
    hover.update(id, performance.now());
    clearTimeout(hoverTimer);
    const left = hover.waiting(performance.now());
    if (left !== null) hoverTimer = setTimeout(() => hoverModule(id), left);
    if (hover.current() === before) return;
    render();
  }

  function render() {
    const byId = new Map(hooks.modules().map((instance) => [instance.id, instance]));
    const ports = portStates(shownPorts(), { ...viewNow(), drawing }).map((port) => ({ ...port, stem: hooks.stemOf(port), skin: portSkin(port, byId.get(port.module)) }));
    // Sandbox rings only on hovered or selected modules; puzzles keep every ring, plain lines none
    const plain = !!hooks.plainLines && hooks.plainLines();
    if (hooks.marks.setPlain) hooks.marks.setPlain(plain);
    hooks.marks.setPorts(ports, { idleRings: (app.mode === 'puzzle' || app.mode === 'arcology') && !plain });
  }

  function say(message) {
    text.textContent = message;
    bar.hidden = !drawing && !selected;
    cutButton.hidden = !selected;
  }

  function hint() {
    if (performance.now() < refusedUntil) return;
    if (drawing) say(COPY.lineHintDrawing);
    else if (selected) say(selected.string.manual ? COPY.lineHintDrawn : COPY.lineHintAuto);
    else say('');
  }

  function reasonText(result) {
    const blocker = result.blocker !== null && result.blocker !== undefined ? hooks.modules().find((instance) => instance.id === result.blocker) : null;
    if (blocker && result.reason === 'blocked') return COPY.lineBlockedBy.replace('{name}', FAMILIES[blocker.family].label.toLowerCase());
    const reason = COPY.wireReasons[result.reason] || result.reason;
    return blocker ? `${reason}: ${FAMILIES[blocker.family].label}` : reason;
  }

  // Budget start for the line: head at its outlet, or wire spent upstream
  function startOf(start) {
    const base = baseNow();
    if (drawing.type === 'water' && start.type === 'water-in') {
      const starts = drawing.finish.map((port) => drawnStart(base, hooks.wiring(), { type: 'water' }, port, start));
      return { head: starts.length > 0 ? Math.max(...starts.map((entry) => entry.head)) : 0, bends: Math.max(0, ...starts.map((entry) => entry.bends || 0)), reversed: true };
    }
    return drawnStart(base, hooks.wiring(), { type: drawing.type }, start, start);
  }

  // Points in the direction the budget is counted: outlet first for water
  const counted = (points) => (drawing.budget.reversed ? [...points].reverse() : points);

  function begin(port, { pivots = [], pickedUp = false } = {}) {
    clearSelection();
    drawing = { start: port, type: stringTypeOf(port.type), points: [port.position, ...pivots], redo: [], target: null, ghost: null, ok: false, finish: [], pickedUp };
    drawing.finish = finishPorts();
    drawing.budget = startOf(port);
    hooks.onDrawing(true);
    placedChanged();
    render();
    hint();
  }

  // A picked up line that never landed goes back where it was
  function end() {
    if (drawing && drawing.pickedUp) hooks.releaseWiring();
    drawing = null;
    peek.hidden = true;
    hooks.marks.setPreview(null);
    hooks.marks.setPlaced([]);
    hooks.setStates(null);
    hooks.onDrawing(false);
    render();
    hint();
  }

  function placedChanged() {
    const points = drawing ? drawing.points : [];
    const shown = points.map((point, index) => (index === 0 ? tipOf(drawing.start) : point));
    hooks.marks.setPlaced(points.slice(1).map((point, index) => ({ from: shown[index], to: point, type: drawing.type, tilt: segmentTilt(...(drawing.budget && drawing.budget.reversed ? [point, points[index]] : [points[index], point])), key: `${index}:${points[index].join(',')}:${point.join(',')}` })));
  }

  // Ghost pivot under the cursor, or the lit port it would finish on
  function ghostAt(event) {
    const target = nearestPort(event, drawing.finish);
    if (target) return { point: target.position, port: target };
    const surface = wallSurface(event);
    if (!surface) return null;
    const context = hooks.context();
    const last = drawing.points[drawing.points.length - 1];
    const ends = startEnds();
    // A pipe pivot must pass the segment rule and sit on a wall
    const pipeOk = (point) => checkSegment(context, 'water', last, point, ends).ok && pivotOnWall(context, point, [stemLine(drawing.start)]);
    // Near a wall edge the pivot wraps it as a corner bend
    const corner = cornerPivot(context, surface.point, surface.normal);
    if (corner && (drawing.type !== 'water' || pipeOk(corner.point))) {
      return { point: corner.point, port: null, wrap: corner.point.map((value, axis) => value + corner.round[axis] * CORNER_STUB_MM) };
    }
    // Wires lie close on the wall; pipes keep their standoff
    const raw = surface.point.map((value, axis) => value + surface.normal[axis] * (drawing.type === 'water' ? PIVOT_OFF_MM : WIRE_PIVOT_OFF_MM));
    if (drawing.type !== 'water') return { point: raw, port: null };
    // Straight runs when the cursor is close to one, else a slant along the wall
    const runs = pipeRuns(last, raw);
    const span = Math.hypot(...raw.map((value, axis) => value - last[axis]));
    const snapped = runs.find((run) => Math.hypot(...run.map((value, axis) => value - raw[axis])) <= PIPE_AXIS_SNAP * span && pipeOk(run));
    if (snapped) return { point: snapped, port: null };
    if (pipeOk(raw)) return { point: raw, port: null };
    for (const run of runs) if (pipeOk(run)) return { point: run, port: null };
    return { point: raw, port: null };
  }

  // The start port's stem, while the next segment leaves it
  const startEnds = () => (drawing.points.length === 1 ? [stemLine(drawing.start)] : []);

  // Whether the segment to the ghost may be placed, with the readout numbers
  function judge(ghost) {
    const last = drawing.points[drawing.points.length - 1];
    const stems = [...startEnds(), ...(ghost.port ? [stemLine(ghost.port)] : [])];
    const checked = checkSegment(hooks.context(), drawing.type, last, ghost.point, stems);
    // The finish check refuses a pivot off the wall, so the preview does too
    const segment = checked.ok && !ghost.port && !pivotOnWall(hooks.context(), ghost.point, [stemLine(drawing.start)]) ? { ok: false, reason: 'off-surface', blocker: null } : checked;
    // A pivot adds a bend before the line can end; a port ends it here
    const points = ghost.port ? [...drawing.points, ghost.point] : [...drawing.points, ghost.point, ghost.point];
    // Ending on a pump's inlet lets the pump pull the climb
    const budget = ghost.port && drawing.type === 'water' && !drawing.budget.reversed ? { ...drawing.budget, pull: pullAt(modulesNow(), ghost.port) } : drawing.budget;
    const totals = lineTotals(drawing.type, counted(points), budget);
    const ok = segment.ok && (totals.ok || (!ghost.port && totals.reason === 'out-of-head' && drawing.budget.reversed));
    return { ok, result: !segment.ok ? segment : totals, numbers: readout(drawing.type, counted([...drawing.points, ghost.point]), budget) };
  }

  function readoutText(numbers) {
    const limit = numbers.limit === null ? COPY.lineNoLimit : numbers.limit;
    const template = numbers.kind === 'head' ? COPY.lineReadoutHead : COPY.lineReadoutLength;
    return template.replace('{used}', numbers.used).replace('{limit}', limit).replace('{bends}', numbers.bends).replace('{bendLimit}', numbers.bendLimit);
  }

  // Value text of one card fact
  function factText(fact) {
    if (fact.key === 'status') return COPY.portCardStatus[fact.value] || fact.value;
    if (fact.key === 'head') return fact.gravity ? `${fact.value} (${COPY.portCardGravity})` : String(fact.value);
    const of = fact.of === undefined ? '' : ` ${COPY.powerOf} ${fact.of}`;
    return `${fact.value}${of} ${COPY.portCardUnits[fact.unit] || ''}`.trim();
  }

  // Card beside a port: kind, module, lines and its numbers; null hides it
  function showCard(port) {
    if (!port) {
      if (performance.now() >= cardUntil) card.hidden = true;
      return;
    }
    const flows = hooks.flows();
    const data = portCard(port, { modules: hooks.modules(), services: flows ? flows.services : null, arcology: app.mode === 'arcology', scale: hooks.units ? hooks.units() : undefined });
    const line = (className, text) => {
      const element = document.createElement('p');
      element.className = className;
      element.textContent = text;
      return element;
    };
    const names = [...new Set(data.to)];
    const facts = document.createElement('dl');
    for (const fact of data.facts) {
      const term = document.createElement('dt');
      term.textContent = COPY.portCardFacts[fact.key] || fact.key;
      const value = document.createElement('dd');
      value.textContent = factText(fact);
      facts.append(term, value);
    }
    card.replaceChildren(
      line('port-card-kind', data.pumped ? COPY.portPumpedSource : COPY.portCardKinds[data.skin] || port.type),
      line('port-card-module', data.module),
      line('port-card-lines', COPY.portCardLines.replace('{used}', data.used).replace('{capacity}', data.capacity)),
      line('port-card-to', names.length > 0 ? COPY.portCardTo.replace('{names}', names.join(', ')) : COPY.portCardNone),
      ...(data.facts.length > 0 ? [facts] : []),
    );
    placeCard(port);
    card.hidden = false;
  }

  function placeCard(port) {
    const [x, y] = screen(tipOf(port));
    card.style.transform = `translate(${x + CARD_OFFSET_PX[0]}px, ${y + CARD_OFFSET_PX[1]}px)`;
  }

  // note: a smaller second line, such as what head means
  function showPeek(event, message, note = '') {
    peek.textContent = message;
    if (note) peek.append(Object.assign(document.createElement('span'), { className: 'wire-peek-note', textContent: note }));
    peek.hidden = false;
    peek.style.transform = `translate(${event.clientX + PEEK_OFFSET_PX[0]}px, ${event.clientY + PEEK_OFFSET_PX[1]}px)`;
  }

  function move(event) {
    lastEvent = event;
    if (!enabled()) {
      if (blocked() && !drawing) quiet();
      return;
    }
    if (!drawing) {
      hoverModule(hooks.picker.idAt(event));
      const port = nearestPort(event, shownPorts());
      const changed = (port ? endKey(port) : null) !== (hoveredPort ? endKey(hoveredPort) : null);
      hoveredPort = port;
      if (changed) render();
      if (changed) showCard(port);
      else if (port) placeCard(port);
      return;
    }
    const ghost = ghostAt(event);
    drawing.ghost = ghost;
    const target = ghost && ghost.port ? ghost.port : null;
    const retarget = (target ? endKey(target) : null) !== (drawing.target ? endKey(drawing.target) : null);
    drawing.target = target;
    if (retarget) render();
    if (!ghost) {
      hooks.marks.setPreview(null);
      peek.hidden = true;
      return;
    }
    const verdict = judge(ghost);
    drawing.ok = verdict.ok;
    drawing.verdict = verdict;
    const last = drawing.points[drawing.points.length - 1];
    hooks.marks.setPreview({ from: drawing.points.length === 1 ? tipOf(drawing.start) : last, to: ghost.port ? tipOf(ghost.port) : ghost.point, ok: verdict.ok, type: drawing.type, tilt: drawing.budget.reversed ? segmentTilt(ghost.point, last) : segmentTilt(last, ghost.point), showGhost: !ghost.port, wrap: ghost.wrap || null });
    const refusal = performance.now() < refusedUntil ? refusedText : verdict.ok ? '' : reasonText(verdict.result);
    showPeek(event, refusal ? `${readoutText(verdict.numbers)} · ${refusal}` : readoutText(verdict.numbers), verdict.numbers.kind === 'head' ? COPY.headExplain : '');
  }

  function refuse(result) {
    hooks.marks.shake();
    refusedUntil = performance.now() + REFUSED_MS;
    refusedText = reasonText(result);
    say(`${COPY.lineRefused} ${refusedText}.`);
    // The reason also stands by the cursor
    if (lastEvent) showPeek(lastEvent, refusedText);
    if (result.blocker !== null && result.blocker !== undefined) hooks.setStates(new Map([[result.blocker, STATE_HIGHLIGHT]]));
  }

  async function finish(port) {
    if (!allowed({ kind: 'line', type: drawing.type, ends: [drawing.start.module, port.module] })) return;
    const oriented = orient(drawing.start, port);
    const forward = oriented.connection.a.module === drawing.start.module && oriented.connection.a.index === drawing.start.index;
    const pivots = drawing.points.slice(1).map((point) => [...point]);
    const connection = { ...oriented.connection, pivots: forward ? pivots : pivots.reverse() };
    const result = drawnRoute(baseNow(), connection, hooks.wiring());
    if (!result.ok) {
      refuse(result);
      return;
    }
    const wiring = withConnection(hooks.wiring(), connection);
    drawing.pickedUp = false;
    end();
    say(COPY.wireWorking);
    await hooks.setWiring(wiring);
    const manual = (hooks.flows() && hooks.flows().services.manual) || [];
    const status = manual[manual.length - 1];
    if (!status || status.ok) {
      say(COPY.lineDone);
      return;
    }
    say(`${COPY.lineRefused} ${reasonText(status)}.`);
    // Refused after landing: the reason stands by the cursor a moment
    if (lastEvent) showPeek(lastEvent, reasonText(status));
    setTimeout(() => {
      if (!drawing) peek.hidden = true;
    }, REFUSED_MS);
  }

  function addPivot() {
    if (!allowed({ kind: 'bend', type: drawing.type })) return;
    drawing.points.push(drawing.ghost.point);
    drawing.redo = [];
    placedChanged();
    hooks.setStates(null);
    told({ kind: 'bend', type: drawing.type, bends: drawing.points.length - 1 });
  }

  function back() {
    if (!drawing) return false;
    if (drawing.points.length <= 1) {
      end();
      return true;
    }
    if (!allowed({ kind: 'unbend', type: drawing.type })) return true;
    drawing.redo.push(drawing.points.pop());
    placedChanged();
    if (lastEvent) move(lastEvent);
    told({ kind: 'unbend', type: drawing.type, bends: drawing.points.length - 1 });
    return true;
  }

  function forward() {
    if (!drawing || drawing.redo.length === 0) return false;
    drawing.points.push(drawing.redo.pop());
    placedChanged();
    if (lastEvent) move(lastEvent);
    return true;
  }

  // Lines a player can select and cut
  function stringsNow() {
    const flows = hooks.flows();
    if (!flows || !hooks.linesShown()) return [];
    const out = [];
    for (const [list, type] of Object.entries(STRING_TYPES)) for (const string of flows.services[list] || []) out.push({ type, string });
    return out;
  }

  // Nearest line on screen that nothing drawn hides: a module in front, or the line inside one, takes the click (Run M13)
  function nearestString(event) {
    let best = null;
    const under = hooks.picker.surfaceAt(event);
    const underDepth = under ? fromEye(under.point) : null;
    const cursor = [event.clientX, event.clientY];
    for (const entry of stringsNow()) {
      const points = entry.string.points;
      const spots = points.map(screen);
      for (let index = 1; index < spots.length; index++) {
        const gap = segmentGap(cursor, spots[index - 1], spots[index]);
        if (gap > STRING_HIT_PX || (best && gap >= best.gap)) continue;
        const share = segmentShare(cursor, spots[index - 1], spots[index]);
        const point = points[index - 1].map((value, axis) => value + (points[index][axis] - value) * share);
        const own = drawnHit(point);
        if (lineInFront(fromEye(point), LINE_RADIUS_MM, underDepth, own ? fromEye(own.point) : null)) best = { entry, gap };
      }
    }
    return best ? best.entry : null;
  }

  function clearSelection() {
    selected = null;
    hooks.marks.setSelected(null);
  }

  async function cut() {
    if (!selected || !allowed({ kind: 'cut', type: selected.type })) return;
    const { from, to, manual } = selected.string;
    // With automatic lines on, the two ports also stay unwired
    const wiring = hooks.autoLines() ? cutLine(hooks.wiring(), from, to, selected.type, !!manual) : withCut(hooks.wiring(), from, to, selected.type, !!manual);
    clearSelection();
    say(COPY.wireWorking);
    await hooks.setWiring(wiring);
    say(manual ? COPY.wireRemoved : COPY.wireCutDone);
  }

  // Right-click a port to redraw its line
  function pickUp(event) {
    if (drawing || !enabled() || app.tool) return false;
    const port = nearestPort(event, portsNow());
    const picked = port ? pickUpEnd(hooks.wiring(), port) : null;
    if (picked && !allowed({ kind: 'pickup-line', port: endOf(port) })) return true;
    const from = picked ? portsNow().find((entry) => endKey(entry) === endKey(picked.from)) : null;
    if (!from || !hooks.holdWiring(picked.wiring)) return false;
    showCard(null);
    begin(from, { pivots: picked.pivots, pickedUp: true });
    say(COPY.linePickedUp);
    return true;
  }

  // Pressing on a seen port starts a line
  function press(event) {
    if (event.button !== 0 || event.target !== hooks.canvas || drawing || !enabled() || app.tool) return;
    const port = nearestPort(event, shownPorts());
    if (!port) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!allowed({ kind: 'line-start', port: endOf(port), module: port.module, type: stringTypeOf(port.type) })) return;
    // Touch has no hover: a tap shows the card for a moment
    if (event.pointerType === 'touch') {
      cardUntil = performance.now() + CARD_TAP_MS;
      showCard(port);
      setTimeout(() => showCard(hoveredPort), CARD_TAP_MS);
    } else showCard(null);
    begin(port);
  }

  // A click on the scene: place a pivot, finish, or select a line
  function click(event) {
    if (!enabled()) return false;
    if (drawing) {
      move(event);
      if (!drawing.ghost) return true;
      if (!drawing.ok) refuse(drawing.verdict ? drawing.verdict.result : { reason: 'blocked', blocker: null });
      else if (drawing.ghost.port) finish(drawing.ghost.port);
      else addPivot();
      return true;
    }
    const string = nearestString(event);
    if (!string) {
      if (!selected) return false;
      clearSelection();
      hint();
      return false;
    }
    selected = string;
    hooks.marks.setSelected(string.string.points);
    hint();
    return true;
  }

  // No port hovered, no card, no line selected
  function quiet() {
    peek.hidden = true;
    showCard(null);
    hoverModule(null);
    if (selected) {
      clearSelection();
      hint();
    }
    if (hoveredPort) {
      hoveredPort = null;
      render();
    }
  }

  window.addEventListener('pointerdown', press, true);
  hooks.canvas.addEventListener('pointermove', move);
  hooks.canvas.addEventListener('pointerleave', () => {
    peek.hidden = true;
    showCard(null);
    if (drawing) return;
    hoverModule(null);
    if (hoveredPort) {
      hoveredPort = null;
      render();
    }
  });
  cutButton.addEventListener('click', cut);
  window.addEventListener('keydown', (event) => {
    if (TYPING_TAGS.includes(event.target.tagName) || event.altKey) return;
    const key = letterOf(event);
    const command = event.ctrlKey || event.metaKey;
    const history = historyOf(event);
    let used = false;
    if (drawing) {
      if (history === 'undo') used = back();
      else if (history === 'redo') used = forward();
      else if (command) return;
      else if (key === 'escape') {
        end();
        used = true;
      } else if (key === 'backspace' || key === 'delete') used = back();
    } else if (selected && !command) {
      if (key === 'delete' || key === 'backspace') {
        cut();
        used = true;
      } else if (key === 'escape') {
        clearSelection();
        hint();
        used = true;
      }
    }
    if (!used) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // A new structure or another mode drops a half-drawn line
  app.modeListeners.push(() => {
    if (drawing && !enabled()) end();
    clearSelection();
    hint();
    render();
  });
  app.analysisListeners.push(() => {
    if (drawing) {
      drawing.finish = finishPorts();
      drawing.budget = startOf(drawing.start);
    }
    if (selected && !stringsNow().some((entry) => pairKey(entry.string.from, entry.string.to) === pairKey(selected.string.from, selected.string.to))) clearSelection();
    render();
    hint();
  });
  app.structureListeners.push((result, phase) => {
    if (phase !== 'start') return;
    if (drawing) end();
    clearSelection();
    hint();
  });

  return {
    drawing: () => !!drawing,
    click,
    pickUp,
    // Right-click undoes a pivot or puts back
    rightClick() {
      if (!drawing) return false;
      if (drawing.pickedUp) end();
      else back();
      return true;
    },
    // Inspector's Connect from here starts a line at that port
    startFrom(endPoint) {
      if (!enabled()) return;
      const port = portsNow().find((entry) => endKey(entry) === endKey(endPoint));
      if (port && allowed({ kind: 'line-start', port: endOf(port), module: port.module, type: stringTypeOf(port.type) })) begin(port);
    },
    // Port under the pointer among those shown, for hover help
    portAt: (event) => (enabled() ? nearestPort(event, shownPorts()) : null),
    // Line under the pointer, for hover help
    lineAt: (event) => {
      const entry = nearestString(event);
      return entry ? { type: entry.type } : null;
    },
    // Ports of one module with their tip points, for tutorial marks
    portsOf: (module) => portsNow().filter((port) => port.module === module).map((port) => ({ ...port, tip: tipOf(port) })),
    // Ends a line being drawn
    cancel: () => {
      if (drawing) end();
    },
    render,
  };
}

// Pixel distance from a point to a segment
// Share along a screen segment nearest a point
function segmentShare(point, from, to) {
  const along = [to[0] - from[0], to[1] - from[1]];
  const length = along[0] * along[0] + along[1] * along[1];
  return length === 0 ? 0 : Math.max(0, Math.min(1, ((point[0] - from[0]) * along[0] + (point[1] - from[1]) * along[1]) / length));
}

function segmentGap(point, from, to) {
  const share = segmentShare(point, from, to);
  return Math.hypot(point[0] - (from[0] + (to[0] - from[0]) * share), point[1] - (from[1] + (to[1] - from[1]) * share));
}
