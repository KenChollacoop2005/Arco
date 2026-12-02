import { makeRng, mixSeed, hashString } from './rng.js';
import { AMENITY_COLOURS, AMENITY_CAP_SHARE, AMENITY_DETAIL_CHANCE, AMENITY_TONE_STEPS, AMENITY_FIXED_TONES, AMENITY_AWNING_REACH } from '../config.js';

// Each amenity's own colour, never shifted so its category reads at once
const KEY_TONES = {
  clinic: 'careTeal', pharmacy: 'careTeal', bathhouse: 'careTeal', foodstall: 'foodRed', canteen: 'foodRed', teahouse: 'foodRed',
  school: 'learnBlue', library: 'learnBlue', arcade: 'leisurePink', gym: 'leisurePink', playground: 'leisurePink', lookout: 'leisurePink',
  laundromat: 'serviceYellow', courier: 'serviceYellow', workshop: 'serviceYellow', barber: 'serviceYellow', shrine: 'spiritRed',
};

// Seeded draw for one family, seed and question
const drawFor = (variant, question) => makeRng(mixSeed(variant.seed >>> 0, hashString(`amenity-style:${variant.family}:${question}`)));

// Group name of a tone step; step 0 is the colour itself
export const toneGroup = (group, step) => (step === 0 ? group : `${group}${step}`);

// Linear mix of a colour toward white (share above 0) or black
export function toneColour(colour, share) {
  const target = share > 0 ? 255 : 0;
  const amount = Math.abs(share);
  return [16, 8, 0].reduce((sum, shift) => {
    const channel = (colour >> shift) & 255;
    return sum | (Math.round(channel + (target - channel) * amount) << shift);
  }, 0);
}

// Shifted tones of every amenity colour that may shift
export const AMENITY_TONE_COLOURS = Object.fromEntries(Object.entries(AMENITY_COLOURS)
  .filter(([name]) => !AMENITY_FIXED_TONES.includes(name))
  .flatMap(([name, colour]) => AMENITY_TONE_STEPS.slice(1).map((share, index) => [toneGroup(name, index + 1), toneColour(colour, share)])));

// True when a lone amenity shows its roof feature rather than a flat top
export const amenityCapped = (variant) => drawFor(variant, 'cap').chance(AMENITY_CAP_SHARE);

// Everything that varies one amenity's life layer, the same for one seed
export function amenityStyle(variant) {
  const layout = drawFor(variant, 'layout');
  const face = layout.int(0, 1);
  const swap = layout.chance(0.5);
  const reach = layout.range(...AMENITY_AWNING_REACH);
  const shift = layout.range(-1, 1);
  const cell = layout.int(0, 63);
  return {
    face,
    swap,
    reach,
    shift,
    cell,
    keep: (detail) => drawFor(variant, `detail:${detail}`).chance(AMENITY_DETAIL_CHANCE),
    tone: (group) => (AMENITY_COLOURS[group] === undefined || AMENITY_FIXED_TONES.includes(group) || KEY_TONES[variant.family] === group ? 0 : drawFor(variant, `tone:${group}`).int(0, AMENITY_TONE_STEPS.length - 1)),
  };
}
