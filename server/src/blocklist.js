import BLOCKLIST from '../data/blocklist.json' with { type: 'json' };

const SWAPS = { 0: 'o', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g' }; // digits read as letters
const MARK_SWAPS = { '!': 'i', $: 's' }; // marks read as letters
const ONE_AS = ['i', 'l']; // 1 may stand for either
const SQUEEZE_MIN = 3; // squeezed words shorter than this are skipped

const squeeze = (text) => text.replace(/(.)\1+/g, '$1'); // repeated letters as one

const BREAK = /[^a-z0-9]+/; // punctuation splits a name into parts

// Readings after common swaps: punctuation removed, and each typed part
export function readings(name) {
  const lower = name.toLowerCase();
  const joined = new Set();
  const parts = new Set();
  for (const one of ONE_AS) {
    const swapped = lower.replace(/\d/g, (digit) => (digit === '1' ? one : SWAPS[digit])).replace(/[!$]/g, (mark) => MARK_SWAPS[mark]);
    const pieces = swapped.split(BREAK).filter(Boolean);
    joined.add(pieces.join(''));
    for (const piece of pieces) parts.add(piece);
  }
  return { joined: [...joined], parts: [...parts] };
}

// Word list in plain and squeezed form
export function compileList(list) {
  const squeezed = (words) => words.map(squeeze).filter((word) => word.length >= SQUEEZE_MIN);
  return { contains: list.contains, whole: list.whole, containsSqueezed: squeezed(list.contains), wholeSqueezed: squeezed(list.whole) };
}

const DEFAULT_LIST = compileList(BLOCKLIST);

// True when a name reads as a blocked word
export function blockedName(name, list = DEFAULT_LIST) {
  const { joined, parts } = readings(name);
  const wholes = [...joined, ...parts];
  const hit = (texts, contains, whole) => texts.some((text) => whole.includes(text) || contains.some((word) => text.includes(word)));
  return hit(wholes, list.contains, list.whole) || hit(wholes.map(squeeze), list.containsSqueezed, list.wholeSqueezed);
}
