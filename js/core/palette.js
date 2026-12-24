import { AMENITY_COLOURS } from '../config.js';
import { AMENITY_TONE_COLOURS } from './amenitystyle.js';

// Vertex kinds
export const KIND_CONCRETE = 0;
export const KIND_DETAIL = 1;
export const KIND_GLASS = 2;
export const KIND_SWAY = 3;
export const KIND_SPIN = 4;
export const KIND_SPIN_X = 5; // turns about a local x axle
export const KIND_SPIN_Y = 6; // turns about a local y axle
export const KIND_SPIN_Y_BACK = 7; // turns about a local y axle the other way

// Detail groups whose faces show a cell grid, as vertex meta y
export const PANEL_GROUPS = ['solar', 'solarFaded'];
export const PANEL_MARK = 1; // meta y of a panel vertex

// Group fields: color, kind, printed, print only (never drawn)
export const GROUPS = {
  concrete: [0xb7b3aa, KIND_CONCRETE, true],
  dark: [0x8d8982, KIND_CONCRETE, true],
  concreteStub: [0xb7b3aa, KIND_CONCRETE, false], // concrete drawn but not printed
  glass: [0x2a3038, KIND_GLASS, false],
  steel: [0x7b8087, KIND_DETAIL, true],
  rust: [0x9c4b2a, KIND_DETAIL, true],
  steelStub: [0x7b8087, KIND_DETAIL, false],
  linePipe: [0x737d82, KIND_DETAIL, true], // a bed's own pipes, the plain water line colour
  linePipeStub: [0x737d82, KIND_DETAIL, false], // a link pipe between hydroponics, drawn only (Run M8)
  pvc: [0xe4e1d8, KIND_DETAIL, true], // white plastic pipe and fittings (Run M8)
  growLamp: [0xe9c4e6, KIND_DETAIL, false], // a grow light's lit face, drawn only (Run M8)
  rustStub: [0x9c4b2a, KIND_DETAIL, false],
  holeStub: [0x2b2a27, KIND_DETAIL, false], // dark back of a pipe's open end, drawn only
  printConcrete: [0xb7b3aa, KIND_CONCRETE, true, true], // the water wheel's printed body, never drawn
  printSteel: [0x7b8087, KIND_CONCRETE, true, true],
  printWheel: [0x7a5a3c, KIND_CONCRETE, true, true],
  wheelTimber: [0x7a5a3c, KIND_SPIN_Y, false], // drawn water wheel, turning with the flow along local +x
  wheelTimberBack: [0x7a5a3c, KIND_SPIN_Y_BACK, false], // the same, turning the other way
  timberStub: [0x6b5139, KIND_DETAIL, false], // drawn wheel supports
  churn: [0xf4f6f4, KIND_DETAIL, false], // white water where paddles dip in
  moss: [0x5d6b3a, KIND_DETAIL, false], // damp growth near water, drawn only
  mossDeep: [0x3f5a2a, KIND_DETAIL, false], // moss patches, drawn only
  mossYellow: [0x8c9a3c, KIND_DETAIL, false],
  mossOlive: [0x6b6a35, KIND_DETAIL, false],
  mossGrey: [0x7b8a70, KIND_DETAIL, false],
  mossBrown: [0x6a5536, KIND_DETAIL, false],
  damp3: [0xaca89f, KIND_CONCRETE, false], // damp stain bands, faint to darker, drawn only
  damp2: [0xa29e94, KIND_CONCRETE, false],
  damp1: [0x97928a, KIND_CONCRETE, false],
  stain: [0x8a857b, KIND_CONCRETE, false], // water streaks on concrete, drawn only
  soot: [0x2d2b2a, KIND_DETAIL, true],
  hazard: [0xe0ae1a, KIND_DETAIL, true],
  solar: [0x1a2540, KIND_DETAIL, true],
  soil: [0x5b4737, KIND_DETAIL, true],
  plant: [0x4e7a3a, KIND_DETAIL, true],
  plantDark: [0x375c2d, KIND_DETAIL, true],
  plantLight: [0x86a44b, KIND_DETAIL, true],
  wood: [0x8c6c4a, KIND_DETAIL, true],
  woodPale: [0xa88a62, KIND_DETAIL, true],
  woodDark: [0x6b5139, KIND_DETAIL, true],
  woodGrey: [0x8b8172, KIND_DETAIL, true],
  water: [0x6c94a6, KIND_DETAIL, true],
  pane: [0xa6c7c1, KIND_DETAIL, true],
  tarpTerracotta: [0xb86040, KIND_SWAY, true],
  tarpMustard: [0xc8982c, KIND_SWAY, true],
  tarpTeal: [0x4b8985, KIND_SWAY, true],
  rotor: [0xd9d6cf, KIND_SPIN, true],
  paintTeal: [0x7f9e98, KIND_DETAIL, true],
  signSocial: [0xc4553b, KIND_DETAIL, false],
  paintRose: [0xb8897d, KIND_DETAIL, true],
  paintOchre: [0xc4ae7c, KIND_DETAIL, true],
  tinGrey: [0x8e9297, KIND_DETAIL, true],
  tinBlue: [0x6f8296, KIND_DETAIL, true],
  blade: [0xe4e1da, KIND_SPIN_X, false],
  wheel: [0x7a5a3c, KIND_SPIN_Y, true],
  lamp: [0xf1dcae, KIND_DETAIL, false],
  beacon: [0xc23a2c, KIND_DETAIL, false],
  trim: [0xe4dfd3, KIND_DETAIL, false],
  clothOchre: [0xc8982c, KIND_DETAIL, false],
  clothTeal: [0x4b8985, KIND_DETAIL, false],
  accentRed: [0xa84a35, KIND_DETAIL, false],
  signGreen: [0x4f8a5c, KIND_DETAIL, false],
  glow: [0xf0cf8c, KIND_DETAIL, false],
  woodStub: [0x8c6c4a, KIND_DETAIL, false],
  hazardStub: [0xe0ae1a, KIND_DETAIL, false],
  darkStub: [0x3a3734, KIND_DETAIL, false],
  waterStub: [0x6c94a6, KIND_DETAIL, false], // water drawn but not printed
  solarStub: [0x1a2540, KIND_DETAIL, false], // solar panel drawn but not printed
  solarFaded: [0x4a5d7a, KIND_DETAIL, true], // sun-faded old panel cells
  // Amenity life layer by category, render only
  ...Object.fromEntries(Object.entries(AMENITY_COLOURS).map(([name, colour]) => [name, [colour, KIND_DETAIL, false]])),
  // Seeded tone shifts of the same colours
  ...Object.fromEntries(Object.entries(AMENITY_TONE_COLOURS).map(([name, colour]) => [name, [colour, KIND_DETAIL, false]])),
};
