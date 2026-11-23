import { dailyFor, infinitePuzzle } from '../core/daily.js';

// Daily files sit two folders up from this worker
const readText = async (path) => {
  const response = await fetch(new URL('../../' + path, self.location.href));
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.text();
};

self.onmessage = async (event) => {
  const { id, kind, seed } = event.data;
  try {
    // Each failed try is reported, so the loading card shows real work
    const onTry = (tries) => self.postMessage({ id, tries });
    const result = kind === 'infinite' ? infinitePuzzle(seed, onTry) : await dailyFor(readText, seed, new Date(), onTry);
    self.postMessage({ id, done: true, result });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message ? error.message : error) });
  }
};
