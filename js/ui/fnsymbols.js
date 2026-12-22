// Small line symbols for module functions, range modifiers and card Bricks
const SVG_NS = 'http://www.w3.org/2000/svg';

// One path per symbol, drawn on a 16 by 16 grid, stroke only
export const FUNCTION_SYMBOLS = {
  service: 'M2.5 12h11M8 4.2v1.3M3.5 12a4.5 4.5 0 0 1 9 0', // counter bell
  community: 'M5 4.5a1.6 1.6 0 1 1 0 .01M11 4.5a1.6 1.6 0 1 1 0 .01M2 13v-2.5a3 3 0 0 1 6 0V13M8 13v-2.5a3 3 0 0 1 6 0V13', // two figures
  flagship: 'M4 14.5V2M4 2.5h8.5l-2 3 2 3H4', // flag
  bargain: 'M2 8.6V3h5.6l6.4 6.4-5.6 5.6zM5.2 6.2a.6.6 0 1 1 0 .01', // price tag
  readingroom: 'M8 4.5C6.5 3.3 4.2 3 2 3.3v9.4c2.2-.3 4.5 0 6 1.2 1.5-1.2 3.8-1.5 6-1.2V3.3c-2.2-.3-4.5 0-6 1.2zM8 4.5v9.4', // open book
  shrineofcalm: 'M2 6.5c2-1.6 4-1.6 6 0s4 1.6 6 0M2 10.5c2-1.6 4-1.6 6 0s4 1.6 6 0', // calm water
  kitchengarden: 'M8 14.5V7M8 9C8 5.5 5.5 3.5 2.5 3.8 2.5 7 5 9 8 9zM8 7.5c0-2.7 2-4.4 5-4.2 0 2.6-2 4.2-5 4.2', // sprout
  bathsteam: 'M2.5 10h11v1.5a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3zM5.5 7.5c-1-1 1-2 0-3.2M8 7.5c-1-1 1-2 0-3.2M10.5 7.5c-1-1 1-2 0-3.2', // steaming bath
  nightmarket: 'M10.5 2.5a5.8 5.8 0 1 0 3 9.6 4.6 4.6 0 0 1-3-9.6z', // crescent moon
  relaycore: 'M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z', // lightning bolt
  prefab: 'M2 8.5h5.5V14H2zM8.5 8.5H14V14H8.5zM5.2 3h5.5v5.5H5.2z', // stacked blocks
  lamp: 'M6 12.5h4M6.5 14.5h3M8 2a4 4 0 0 0-2.4 7.2c.3.3.4.7.4 1.1v.7h4v-.7c0-.4.1-.8.4-1.1A4 4 0 0 0 8 2z', // bulb
  billboard: 'M1.5 2.5h13v7h-13zM5 9.5v5M11 9.5v5', // board on two posts
  landmarkview: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 1 0 0-3.6', // eye
  pumpcore: 'M8 2C6 5 4.5 7 4.5 9.5a3.5 3.5 0 0 0 7 0C11.5 7 10 5 8 2z', // drop
  greenwall: 'M3 2v12M8 2v12M13 2v12M3 5l2-1M8 8l2-1M13 4l-2-1M3 10l2-1M8 12l-2-1', // vines
};

// Range modifiers, shown beside the function symbol
export const MODIFIER_SYMBOLS = {
  wide: 'M1.5 8h13M4 5.5L1.5 8 4 10.5M12 5.5l2.5 2.5-2.5 2.5', // arrows out
  long: 'M1 8h14M3.5 5.5L1 8l2.5 2.5M12.5 5.5L15 8l-2.5 2.5M6 5.5L3.5 8 6 10.5M10 5.5l2.5 2.5-2.5 2.5', // double arrows out
  close: 'M1.5 8h4M14.5 8h-4M3.5 5.5L6 8l-2.5 2.5M12.5 5.5L10 8l2.5 2.5M8 5v6', // arrows in
};

// Brick for card costs and output
export const BRICK_SYMBOL = 'M1.5 4.5h13v7h-13zM1.5 8h13M6 4.5V8M10.5 8v3.5M4 8v3.5'; // brick courses

// A symbol as inline SVG with its words on hover; className styles it
export function symbolIcon(path, label, className = 'fn-symbol') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', className);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const title = document.createElementNS(SVG_NS, 'title');
  title.textContent = label;
  const shape = document.createElementNS(SVG_NS, 'path');
  shape.setAttribute('d', path);
  svg.append(title, shape);
  return svg;
}
