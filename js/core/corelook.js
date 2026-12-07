import { box } from './kit.js';

const SINK_MM = 0.25; // parts sunk into what holds them
const CUT_PAST_MM = 1; // cuts run past the face they open
const INLET_MM = { from: 0.26, to: 0.74, high: 4.6, deep: 2 }; // east inlet recess: share along the face, height, depth
const INLET_BACK_MM = 0.4; // dark plate at the back of the inlet
const SIGN_TEXT = 'ARCO'; // lettered across the east face
const SIGN_UNIT_MM = 0.82; // one letter grid unit
const SIGN_LOW_MM = 15.2; // sign bottom height
const SIGN_DEEP_MM = [0.75, 0.45]; // letters cut this deep, dark fill this far back from the face
const LETTER_UNITS = [5, 7, 1]; // letter width, height and gap in units
const SOUTH_SETBACK_MM = 1.8; // south wall set back so the office bay stands proud inside the footprint
const DOOR_MM = { from: 3.5, to: 9.5, high: 11.5, deep: 1.4 }; // door along the south face and its recess
const DOOR_LEAF_MM = 0.35; // door leaf thickness at the recess back
const BAY_MM = { from: 12.5, to: 21.5, low: 6, high: 12.8 }; // office window bay on the south face
const BAY_PANE_MM = [0.8, 0.15]; // pane border and how far it stands off the bay
const LINTEL_MM = [0.9, 0.6]; // door lintel height and projection

// Block letters on a 5 by 7 grid: [x0, y0, x1, y1] strokes
const LETTERS = {
  A: [[0, 0, 1, 6], [4, 0, 5, 6], [0, 6, 5, 7], [1, 3, 4, 4]],
  R: [[0, 0, 1, 7], [1, 6, 4, 7], [4, 4, 5, 6], [1, 3, 4, 4], [3, 2, 4, 3], [4, 0, 5, 2]],
  C: [[0, 0, 1, 7], [1, 6, 5, 7], [1, 0, 5, 1]],
  O: [[0, 0, 1, 7], [4, 0, 5, 7], [1, 6, 4, 7], [1, 0, 4, 1]],
};

// Letter strokes of a word in face units, left to right
export function signStrokes(text = SIGN_TEXT) {
  const [wide, , gap] = LETTER_UNITS;
  return [...text].flatMap((letter, index) => (LETTERS[letter] || []).map(([x0, y0, x1, y1]) => [x0 + index * (wide + gap), y0, x1 + index * (wide + gap), y1]));
}

// Word width in units
export const signWidth = (text = SIGN_TEXT) => text.length * LETTER_UNITS[0] + (text.length - 1) * LETTER_UNITS[2];

// Sign start along the east face: centred on the face left showing past the south setback
export function signStart(depth, inset, text = SIGN_TEXT) {
  const faceFrom = inset + SOUTH_SETBACK_MM;
  const faceTo = depth - inset;
  return (faceFrom + faceTo - signWidth(text) * SIGN_UNIT_MM) / 2;
}

// The Arcology Core: plain mass, an inlet where the buried lines come in and ARCO on the east face, a door and office bay on the south
// Ports and routing read the plain mass; the features are mesh builds only
export function coreLook(kit) {
  const east = kit.W - kit.inset;
  const south = kit.inset;
  kit.slab('concrete', kit.inset, 0, kit.H);
  if (!kit.forms) return;
  // Inlet recess at the foot of the east face
  const [inletFrom, inletTo] = [kit.D * INLET_MM.from, kit.D * INLET_MM.to];
  kit.cut(box(east - INLET_MM.deep, inletFrom, -CUT_PAST_MM, east + CUT_PAST_MM, inletTo, INLET_MM.high));
  kit.add('darkStub', box(east - INLET_MM.deep - SINK_MM, inletFrom, 0, east - INLET_MM.deep + INLET_BACK_MM, inletTo, INLET_MM.high));
  // ARCO cut into the east face above the ports, dark at the back
  if (kit.H >= SIGN_LOW_MM + LETTER_UNITS[1] * SIGN_UNIT_MM) {
    const start = signStart(kit.D, kit.inset);
    for (const [x0, y0, x1, y1] of signStrokes()) {
      const [along0, along1, low, high] = [start + x0 * SIGN_UNIT_MM, start + x1 * SIGN_UNIT_MM, SIGN_LOW_MM + y0 * SIGN_UNIT_MM, SIGN_LOW_MM + y1 * SIGN_UNIT_MM];
      kit.cut(box(east - SIGN_DEEP_MM[0], along0, low, east + CUT_PAST_MM, along1, high));
      kit.add('soot', box(east - SIGN_DEEP_MM[0] - SINK_MM, along0, low, east - SIGN_DEEP_MM[1], along1, high));
    }
  }
  // South wall set back, leaving the office bay proud
  const back = south + SOUTH_SETBACK_MM;
  kit.cut(box(kit.inset - CUT_PAST_MM, south - CUT_PAST_MM, -CUT_PAST_MM, BAY_MM.from, back, kit.H + CUT_PAST_MM));
  kit.cut(box(BAY_MM.to, south - CUT_PAST_MM, -CUT_PAST_MM, kit.W - kit.inset + CUT_PAST_MM, back, kit.H + CUT_PAST_MM));
  kit.cut(box(BAY_MM.from - SINK_MM, south - CUT_PAST_MM, -CUT_PAST_MM, BAY_MM.to + SINK_MM, back, BAY_MM.low));
  kit.cut(box(BAY_MM.from - SINK_MM, south - CUT_PAST_MM, BAY_MM.high, BAY_MM.to + SINK_MM, back, kit.H + CUT_PAST_MM));
  kit.add('glass', box(BAY_MM.from + BAY_PANE_MM[0], south - BAY_PANE_MM[1], BAY_MM.low + BAY_PANE_MM[0], BAY_MM.to - BAY_PANE_MM[0], south + SINK_MM, BAY_MM.high - BAY_PANE_MM[0]));
  // Door: a recess with a steel leaf and a small lintel
  kit.cut(box(DOOR_MM.from, south - CUT_PAST_MM, -CUT_PAST_MM, DOOR_MM.to, back + DOOR_MM.deep, DOOR_MM.high));
  kit.add('steel', box(DOOR_MM.from, back + DOOR_MM.deep - DOOR_LEAF_MM, 0, DOOR_MM.to, back + DOOR_MM.deep + SINK_MM, DOOR_MM.high));
  kit.add('concrete', box(DOOR_MM.from - LINTEL_MM[1], back - LINTEL_MM[1], DOOR_MM.high, DOOR_MM.to + LINTEL_MM[1], back + SINK_MM, DOOR_MM.high + LINTEL_MM[0]));
}
