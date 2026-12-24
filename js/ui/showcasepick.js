// Showcase picker rules (Run M8): pick order, slot numbers, columns of five and paging

export const PICKER_ROWS = 5; // badges per column before a new column starts
export const PICKER_COLUMN_PX = 190; // column width used when the page cannot be measured

// Picks as the server sent them: real picks in their order, never the newest-three default
export const initialPicks = (badges) => badges.filter((badge) => Number.isInteger(badge.pick)).sort((first, second) => first.pick - second.pick).map((badge) => badge.id);

// Ticking takes the next free slot at the end; unticking moves the later ones up
export function togglePick(chosen, id, most) {
  if (chosen.includes(id)) return chosen.filter((each) => each !== id);
  return chosen.length < most ? [...chosen, id] : chosen;
}

// Slot number of a picked badge, 1 and up, or 0
export const slotOf = (chosen, id) => chosen.indexOf(id) + 1;

// Badges split into columns of five, in list order
export function pickerColumns(badges, rows = PICKER_ROWS) {
  const columns = [];
  for (let at = 0; at < badges.length; at += rows) columns.push(badges.slice(at, at + rows));
  return columns;
}

// Columns on each page, given how many fit side by side
export function pickerPages(columnCount, fit) {
  const each = Math.max(1, fit);
  const pages = [];
  for (let at = 0; at < columnCount; at += each) pages.push(Array.from({ length: Math.min(each, columnCount - at) }, (_, index) => at + index));
  return pages.length > 0 ? pages : [[]];
}
