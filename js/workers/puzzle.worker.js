import { loadDaily, infinitePuzzle } from '../core/daily.js';
import { starterPlan } from '../core/arcology.js';

// Daily files sit two folders up from this worker
const readText = async (path) => {
  const response = await fetch(new URL('../../' + path, self.location.href));
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.text();
};

self.onmessage = async (event) => {
  const { id, kind, seed, week } = event.data;
  try {
    // Each failed try is reported, so the loading card shows real work
    const onTry = (tries) => self.postMessage({ id, tries });
    // An Arcology starter is made here too, once per player
    const result = kind === 'starter' ? starterPlan(seed) : kind === 'infinite' ? infinitePuzzle(seed, onTry, Number.isInteger(week) ? week : null) : await loadDaily(readText, new Date());
    self.postMessage({ id, done: true, result });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message ? error.message : error) });
  }
};
