export const ERROR_REPORTS_MAX = 5; // most error reports sent per page load
export const ERROR_STACK_LINES = 8; // stack lines kept in a report
export const ERROR_TEXT_MAX = 1800; // longest report text, under the server's feedback limit
export const ERROR_KIND = 'error'; // feedback type of an automatic report

// Browsers by their user agent token, most specific first
const BROWSERS = [
  ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
  ['Opera', /OPR\/([\d.]+)/],
  ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Safari', /Version\/([\d.]+).*Safari\//],
];

// Browser name and major version from a user agent, nothing else
export function browserOf(userAgent = '') {
  for (const [name, pattern] of BROWSERS) {
    const found = pattern.exec(userAgent);
    if (found) return `${name} ${found[1].split('.')[0]}`;
  }
  return 'Unknown browser';
}

// Message and stack of whatever was thrown
function partsOf(thrown) {
  if (thrown instanceof Error || (thrown && typeof thrown === 'object' && 'message' in thrown)) {
    return { message: `${thrown.name || 'Error'}: ${thrown.message}`, stack: String(thrown.stack || '') };
  }
  return { message: String(thrown), stack: '' };
}

// Stack trimmed to its first lines, page address cut to the file path
export function trimStack(stack, origin = '') {
  return stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('Error:') && !/^\w*Error: /.test(line))
    .slice(0, ERROR_STACK_LINES)
    .map((line) => (origin ? line.split(origin).join('') : line))
    .join('\n');
}

// Report text: message, trimmed stack, browser
export function errorText(thrown, { browser, origin = '' } = {}) {
  const { message, stack } = partsOf(thrown);
  const trimmed = trimStack(stack, origin);
  return [message, trimmed, `Browser: ${browser}`].filter(Boolean).join('\n').slice(0, ERROR_TEXT_MAX);
}

// Known harmless browser warnings, never sent as feedback
export const BENIGN_ERRORS = [
  /ResizeObserver loop (completed with undelivered notifications|limit exceeded)/i, // layout settles in the next frame
  /^Script error\.?$/i, // a cross-origin script hides its details, nothing to act on
  /The play\(\) request was interrupted/i, // a sound cut short by the next one
];

// True for a known harmless browser warning
export const isBenign = (thrown) => BENIGN_ERRORS.some((pattern) => pattern.test(partsOf(thrown).message.replace(/^Error: /, '')));

// Sends each distinct error once, at most ERROR_REPORTS_MAX per page load
// send(entry) posts {text, kind, tab, version}; failures are ignored
export function createErrorReporter({ send, tab, version, browser, origin = '' }) {
  const seen = new Set();
  return function report(thrown) {
    if (seen.size >= ERROR_REPORTS_MAX || isBenign(thrown)) return false;
    const text = errorText(thrown, { browser, origin });
    const key = text.split('\n').slice(0, 2).join('\n');
    if (seen.has(key)) return false;
    seen.add(key);
    try {
      Promise.resolve(send({ text, kind: ERROR_KIND, tab: tab(), version })).catch(() => {});
    } catch {
      // A failed report never throws again
    }
    return true;
  };
}
