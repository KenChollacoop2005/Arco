import { runChecks } from '../core/checks.js';
import { setPlinth } from '../core/grid.js';

self.onmessage = (event) => {
  setPlinth(event.data.plinth);
  const { id, modules } = event.data;
  try {
    self.postMessage({ id, done: true, result: runChecks(modules) });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message ? error.message : error) });
  }
};
