// Skin drawer Legacy cards (Run M7): one Legacy card that opens in place into one card per legacy look

// count: legacy looks of the piece's family, 0 without the badge; open: the group is shown; chosen: the worn legacy look, 0 for none
export function legacyCards({ count, open, chosen }) {
  if (!count) return [];
  if (!open) return [{ index: chosen || 1, number: null, toggle: 'open', chosen: chosen > 0 }];
  return Array.from({ length: count }, (_, at) => ({ index: at + 1, number: at + 1, toggle: 'close', chosen: chosen === at + 1 }));
}

// Toggle mark on a Legacy card: plus opens the group, minus closes it
export const toggleMark = (toggle) => (toggle === 'open' ? '+' : '\u2212');

// What the skin drawer offers a piece (Run M8): saved designs, the slab's built-in skins, or nothing
export const drawerOffer = ({ designsFit, slab }) => (designsFit ? 'designs' : slab ? 'slab' : 'none');
