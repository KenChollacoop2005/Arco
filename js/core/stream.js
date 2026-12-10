import { CELL_MM, PLINTH_DIAMETER_CELLS, STREAM_CHANCE, STREAM_LENGTH } from '../config.js';
import { cellInPlinth, footprintSize, instancePose, poseApply, instanceCells } from './grid.js';
import { STREAM_FAMILIES, ARCH_FAMILY } from './catalog.js';
import { hashString, mixSeed, makeRng } from './rng.js';

const STREAM_SEED = 0x57e4a; // keeps stream rolls apart from layout rolls
const LINE_RANGE = [-4, 3]; // cell row the stream runs along
const HALF = PLINTH_DIAMETER_CELLS / 2; // cells from the centre to the rim
export const STREAM_REASON = 'Only a water wheel, an arch or an arched foundation can stand on the stream';
export const STREAM_TURN_REASON = 'Turn it to run with the stream';
export const WHEEL_REASON = 'A water wheel stands only on the stream';

// Seeded stream of a plinth, or null
export function streamOf(seedText) {
  const rng = makeRng(mixSeed(hashString(String(seedText)), STREAM_SEED));
  if (!rng.chance(STREAM_CHANCE)) return null;
  const alongX = rng.chance(0.5);
  const line = rng.int(LINE_RANGE[0], LINE_RANGE[1]);
  const flow = rng.chance(0.5) ? 1 : -1;
  const at = (step) => (alongX ? [step, line] : [line, step]);
  // Every plinth cell on the line, ordered downstream
  const steps = [];
  for (let step = -HALF; step < HALF; step++) if (cellInPlinth(...at(step))) steps.push(step);
  steps.sort((first, second) => (first - second) * flow);
  const length = Math.min(steps.length, rng.int(STREAM_LENGTH[0], STREAM_LENGTH[1]));
  const cells = steps.slice(steps.length - length).map(at);
  const keys = new Set(cells.map(([cellX, cellY]) => cellX + ',' + cellY));
  const centre = ([cellX, cellY]) => [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
  return { alongX, flow, line, cells, keys, path: cells.map(centre) };
}

// True when a cell is part of the stream
export const onStream = (stream, cellX, cellY) => !!stream && stream.keys.has(cellX + ',' + cellY);

// Reason a module may not stand where it is on or off the stream, or ''
export function streamReason(stream, instance, cells) {
  if (instance.z !== 0) return instance.family === 'wheel' ? WHEEL_REASON : '';
  const wet = cells.filter(([cellX, cellY]) => onStream(stream, cellX, cellY));
  if (instance.family === 'wheel' && wet.length < cells.length) return WHEEL_REASON;
  if (wet.length === 0) return '';
  if (!STREAM_FAMILIES.includes(instance.family)) return STREAM_REASON;
  // Arched foundations and wheels run their local x along the flow; an arch spans across it
  const across = instance.family === ARCH_FAMILY;
  return (((instance.rot & 1) === 0) === stream.alongX) !== across ? '' : STREAM_TURN_REASON;
}

// True when an arch at the plinth stands over the stream
export const archOverStream = (stream, instance, cells) => instance.family === ARCH_FAMILY && instance.z === 0 && cells.some(([cellX, cellY]) => onStream(stream, cellX, cellY));

// Span cell of an arch over the stream, counted along its local x; -1 when dry
export function archWetCell(stream, instance) {
  const pose = instancePose(instance);
  for (let index = 0; index < footprintSize(instance.fp, 0)[0]; index++) {
    const [x, y] = poseApply(pose, (index + 0.5) * CELL_MM, CELL_MM / 2, 0);
    if (onStream(stream, Math.floor(x / CELL_MM), Math.floor(y / CELL_MM))) return index;
  }
  return -1;
}

// A water wheel's flow along its local x from a stream record: -1 when the water runs toward local -x
export function wheelFlow(stream, instance) {
  if (!stream || instance.family !== 'wheel') return 1;
  const along = [[1, 0], [0, 1], [-1, 0], [0, -1]][instance.rot & 3];
  return (stream.alongX ? along[0] : along[1]) * stream.flow < 0 ? -1 : 1;
}

// Wheels marked with their flow, render only; others as they are
export const withFlow = (modules, stream) => modules.map((instance) => {
  if (instance.family !== 'wheel') return instance;
  const { wf, ...plain } = instance;
  return wheelFlow(stream, instance) < 0 ? { ...plain, wf: -1 } : plain;
});

// Marks an arch wet over the stream, with the span cell the water crosses
export function markArch(stream, instance) {
  delete instance.wet;
  delete instance.wx;
  if (!archOverStream(stream, instance, instanceCells(instance))) return instance;
  instance.wet = 1;
  const cell = archWetCell(stream, instance);
  if (cell > 0) instance.wx = cell;
  return instance;
}

// Plain record for files and workers: no sets
export const streamRecord = (stream) => (stream ? { alongX: stream.alongX, flow: stream.flow, line: stream.line, cells: stream.cells, path: stream.path } : null);

// Stream back from a plain record
export function streamFrom(record) {
  if (!record || !Array.isArray(record.cells)) return null;
  return { ...record, keys: new Set(record.cells.map(([cellX, cellY]) => cellX + ',' + cellY)) };
}
