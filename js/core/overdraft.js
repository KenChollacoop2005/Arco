// Overdraft: pick-ups always go, so Bricks may fall below 0 (Ken)

// Bricks left over; below 0 while overdrawn
export const bricksLeft = (used, total) => total - used;

// Below 0: the same test as the over-budget display
export const overdrawn = (used, total) => used > total;

// A new piece needs its cost covered; a free one always goes
export const canPlace = (cost, left) => cost <= 0 || cost <= left;

// Filing waits until Bricks are back at 0 or more
export const canFile = (used, total) => !overdrawn(used, total);
