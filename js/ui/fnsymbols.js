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
  soupkitchen: 'M2 7.5h12a6 6 0 0 1-12 0zM8 5c-1.2-1 1.2-1.8 0-3', // steaming bowl
  latenight: 'M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2zM8 4.8V8l2.4 1.6', // clock
  nightclinic: 'M8 2.5v11M2.5 8h11', // medical cross
  dispensary: 'M3.5 12.5a2.8 2.8 0 0 1 0-4l5-5a2.8 2.8 0 0 1 4 4l-5 5a2.8 2.8 0 0 1-4 0zM6 6l4 4', // capsule
  hotspring: 'M2 12.5c2-1.5 4-1.5 6 0s4 1.5 6 0M5.5 9c-1.2-1.2 1.2-2 0-3.5M10.5 9c-1.2-1.2 1.2-2 0-3.5', // steam over water
  afterschool: 'M3 13l1-3.5L10.5 3 13 5.5 6.5 12z', // pencil
  neon: 'M2 4h12v8H2zM4.5 9.5l2-3 2 3 2-3 1 1.5', // sign tube
  rooftopcourt: 'M3 2.5h10v5H3zM5.5 9.5h5l-1 4h-3z', // backboard and hoop
  shaded: 'M8 14V9.5M8 9.5a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 1 0 0 7.6M4 14h8', // tree
  panorama: 'M1.5 13l4.5-6.5 3 4 2-2.5 3.5 5zM11.5 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3', // hills and sun
  greywater: 'M8 2C6 5 4 7.2 4 9.8a4 4 0 0 0 8 0C12 7.2 10 5 8 2zM4.4 10.5h7.2', // half full drop
  express: 'M3 4l4 4-4 4M8.5 4l4 4-4 4', // fast chevrons
  repairshop: 'M10.8 2.2a3.2 3.2 0 0 0-3 4.4L2.5 11.9l1.6 1.6 5.3-5.3a3.2 3.2 0 0 0 4.4-3l-2 2-2-2z', // wrench
  gossip: 'M1.5 2.5H10V8H5L3 10V8H1.5zM12 5.5h2.5V12H13v2l-2-2H6.5V10', // two speech bubbles
  condenser: 'M2.5 3h11M8 5.5c-1.5 2-2.8 3.6-2.8 5.2a2.8 2.8 0 0 0 5.6 0c0-1.6-1.3-3.2-2.8-5.2z', // drop under a cold plate
  growlights: 'M4.5 2.5h7L10 5.5H6zM8 14V9M8 11.5c-2.2 0-3.5-1.4-3.5-3.2 2 0 3.5 1.2 3.5 3.2', // lamp over a leaf
  selfcleaning: 'M2 8l2.5-5.5H14L11.5 8zM8 10c-1 1.3-1.8 2.2-1.8 3a1.8 1.8 0 0 0 3.6 0c0-.8-.8-1.7-1.8-3z', // panel and drop
  tracker: 'M2.5 13a5.5 5.5 0 0 1 11 0l-1.5-2.3M13.5 13l-2.6-.8M8 3.5a1.8 1.8 0 1 0 0 3.6A1.8 1.8 0 1 0 8 3.5z', // sun and a turning arc
  tallmast: 'M8 14.5V2.5M5 5.5l3-3 3 3M5 14.5h6', // mast with an up arrow
  overflow: 'M2.5 6.5h8V14h-8zM10.5 6.5c2 0 3 1.2 3 3v3', // tank spilling over
  warmlight: 'M8 2c2.5 3 4 5 4 7.8a4 4 0 0 1-8 0c0-1.8.8-3 1.8-4.3.4 1.3 1 2 2.2 2.5C8.3 6.5 8 4.5 8 2z', // flame
  searchlight: 'M2 6.5h3v3H2zM5 6.5l9-4M5 9.5l9 4', // lamp and beam
  solarlamp: 'M3 2.5h10L11.5 6h-7zM8 6v8.5M5.5 14.5h5', // panel on a post
  quietpump: 'M2 6h2.5L8 3v10L4.5 10H2zM11 6l3.5 4M14.5 6L11 10', // speaker crossed out
  booster: 'M3.5 8.5L8 4l4.5 4.5M3.5 13L8 8.5l4.5 4.5', // double chevron up
  longline: 'M1.5 8H14M11 5l3 3-3 3', // long arrow
  splitter: 'M1.5 8H7l6.5-5M7 8l6.5 5', // one line into two
  cleanburn: 'M3 13C3 7 7 3 13.5 2.5 13 9 9 13 3 13zM3 13l6.5-6.5', // leaf
  overdrive: 'M2 12.5a6 6 0 0 1 12 0M8 12.5l3.5-4.5', // gauge in the red
  teagarden: 'M2.5 9h8v2a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3zM10.5 9.5h1.5a1.5 1.5 0 0 1 0 3h-1.5M6.5 9V5M6.5 6C4.5 6 3.5 4.8 3.5 3c2 0 3 1.2 3 3zM6.5 5c0-1.6 1-2.8 3-2.8 0 1.8-1 2.8-3 2.8z', // cup with a sprout
  seedexchange: 'M2 4h11M10.5 1.5L13 4l-2.5 2.5M14 12H3M5.5 9.5L3 12l2.5 2.5M8 6.5c1.6.6 1.6 2.4 0 3-1.6-.6-1.6-2.4 0-3z', // seed between swap arrows
  planterlip: 'M2 8.5h12M3 8.5l1 5.5h8l1-5.5M8 1.5c1.8 2.2 2.2 3.1 2.2 3.8a2.2 2.2 0 0 1-4.4 0c0-.7.4-1.6 2.2-3.8z', // drop over a planter box
  twinrotor: 'M8 7.5v7M5 14.5h6M2 7.5h12M4.5 4.5v6M11.5 4.5v6', // two rotors on one bar
};

// Range modifiers, shown beside the function symbol
export const MODIFIER_SYMBOLS = {
  wide: 'M1.5 8h13M4 5.5L1.5 8 4 10.5M12 5.5l2.5 2.5-2.5 2.5', // arrows out
  long: 'M1 8h14M3.5 5.5L1 8l2.5 2.5M12.5 5.5L15 8l-2.5 2.5M6 5.5L3.5 8 6 10.5M10 5.5l2.5 2.5-2.5 2.5', // double arrows out
  close: 'M1.5 8h4M14.5 8h-4M3.5 5.5L6 8l-2.5 2.5M12.5 5.5L10 8l2.5 2.5M8 5v6', // arrows in
};

// Brick for card costs and output
export const BRICK_SYMBOL = 'M1.5 3h13v10h-13zM1.5 8h13M8 3v5M4.8 8v5M11.2 8v5'; // two brick courses, wide joints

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
