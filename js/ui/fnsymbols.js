// Small line symbols for module functions, range modifiers and card Bricks
const SVG_NS = 'http://www.w3.org/2000/svg';

// One path per symbol, drawn on a 16 by 16 grid, stroke only
export const FUNCTION_SYMBOLS = {
  service: 'M2.5 12h11M8 4.2v1.3M3.5 12a4.5 4.5 0 0 1 9 0', // counter bell
  community: 'M3.4 4.5a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0M9.4 4.5a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0M2 13v-2.5a3 3 0 0 1 6 0V13M8 13v-2.5a3 3 0 0 1 6 0V13', // two figures
  flagship: 'M4 14.5V2M4 2.5h8.5l-2 3 2 3H4', // flag
  bargain: 'M2 8.6V3h5.6l6.4 6.4-5.6 5.6zM4.2 5.8a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0', // price tag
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
  soupkitchen: 'M2.5 8.5h11a5.5 5.5 0 0 1-11 0zM6 6.5c-.8-.8.8-1.6 0-2.6M10 6.5c-.8-.8.8-1.6 0-2.6', // steaming bowl
  latenight: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11M8 5v3l2 1.5', // clock
  nightclinic: 'M6.5 3h3v3.5H13v3H9.5V13h-3V9.5H3v-3h3.5z', // cross
  dispensary: 'M4.5 11.5a2.5 2.5 0 0 1 0-3.5l3.5-3.5a2.5 2.5 0 0 1 3.5 3.5L8 11.5a2.5 2.5 0 0 1-3.5 0zM6.2 6.2l3.6 3.6', // capsule
  hotspring: 'M2 12c2-1.5 4-1.5 6 0s4 1.5 6 0M5 9c-1-1.2 1-2.3 0-3.5M8 9c-1-1.2 1-2.3 0-3.5M11 9c-1-1.2 1-2.3 0-3.5', // steam over water
  afterschool: 'M3 13l1-3.5 7-7 2.5 2.5-7 7zM9.5 4l2.5 2.5', // pencil
  neon: 'M2 4.5h12v7H2zM4.5 9.5l2-3 2 3 2-3 1.5 2', // sign tube
  rooftopcourt: 'M4 2.5h8v4H4zM6 6.5l.8 6h2.4l.8-6', // hoop and backboard
  shaded: 'M8 14.5V9M8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7M3 14.5h10', // tree
  panorama: 'M1.5 13l4-6 3 4 2-2.5 4 4.5zM10.3 4.5a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0', // hills and sun
  greywater: 'M8 2C6 5 4.5 7 4.5 9.5a3.5 3.5 0 0 0 7 0C11.5 7 10 5 8 2zM6.5 10.5a1.5 1.5 0 0 0 3 0', // drop with a ripple
  express: 'M2 4l4 4-4 4M7 4l4 4-4 4M12.5 4v8', // fast chevrons
  repairshop: 'M10.5 2.5a3 3 0 0 0-2.9 3.9L2.5 11.5l2 2 5.1-5.1a3 3 0 0 0 3.9-2.9l-1.8 1.8-1.7-.4-.4-1.7z', // wrench
  gossip: 'M2 3h8v5H5l-2 2V8H2zM11 6h3v5h-1v2l-2-2H8V9', // two speech bubbles
  condenser: 'M2.5 4.5h11M5 11a1 1 0 0 0 2 0c0-1-1-2-1-2s-1 1-1 2zM9.5 12.5a1 1 0 0 0 2 0c0-1-1-2-1-2s-1 1-1 2zM6 6.5v.5M10.5 6.5v1.5', // drops under a cold plate
  growlights: 'M5 2.5h6l-1 3H6zM8 14.5V10M8 11.5c-2 0-3-1.5-3-3 1.8 0 3 1.2 3 3zM8 11c0-1.8 1.2-3 3-3 0 1.6-1 3-3 3', // lamp over a sprout
  selfcleaning: 'M1.5 9l3-5h9l-3 5zM4 13h3M12.5 10.5c0 1.2-.7 2-1.5 2s-1.5-.8-1.5-2 1.5-2.5 1.5-2.5 1.5 1.3 1.5 2.5z', // panel and drop
  tracker: 'M8 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4M2.5 12.5a7 7 0 0 1 11 0M12 10.5l1.5 2-2.3.6', // sun on an arc
  tallmast: 'M8 14.5V4M5.5 6.5L8 4l2.5 2.5M4 14.5h8', // mast with an up arrow
  overflow: 'M2 5h7v3h3M12 10v1.5M12 13v1', // spout and drips
  warmlight: 'M8 2c2 2.5 3.5 4.3 3.5 7a3.5 3.5 0 0 1-7 0C4.5 7 6 5.5 6.5 4c.5 1.2 1 1.8 1.5 2z', // flame
  searchlight: 'M2 9.5l3-1.5v-2l-3-1.5zM5 6.5l9-4M5 7.5l9 4', // beam
  solarlamp: 'M3 2.5h10l-1 3H4zM8 5.5v9M6 14.5h4', // panel on a post
  quietpump: 'M2 6h3l3-3v10l-3-3H2zM11 5.5l3 5M14 5.5l-3 5', // speaker crossed out
  booster: 'M3 9l5-5 5 5M3 13l5-5 5 5', // double chevron up
  longline: 'M1.5 8h13M12 5.5l2.5 2.5-2.5 2.5M4 6v4M7 6v4', // long line with an arrow
  splitter: 'M2 8h5M7 8l6-4.5M7 8l6 4.5', // one line into two
  cleanburn: 'M3 13C3 7 7 3 13 3c0 6-4 10-10 10zM3 13l6-6', // leaf
  overdrive: 'M2.5 11a5.5 5.5 0 0 1 11 0M8 11l3-4', // gauge in the red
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
